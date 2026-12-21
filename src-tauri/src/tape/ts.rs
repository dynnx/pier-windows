//! Cuts an endless MPEG-TS broadcast into pieces that can each start a picture.
//!
//! Most channels of a TV provider are one request that never ends. Saved as it
//! comes, such a file cannot be skipped through: its clock jumps at every
//! reconnect and advert. Cut at a key frame every few seconds, with the length
//! of each piece measured from the broadcast's own clock, it can.

const PACKET: usize = 188;
const SYNC: u8 = 0x47;
const CLOCK: f64 = 90_000.0;
const WRAP: u64 = 1 << 33;

/// A piece is at least this long, and waits for a key frame...
const SHORTEST: f64 = 4.0;
/// ...but not longer than this: some channels never mark one.
const LONGEST: f64 = 20.0;
/// A clock that moved more than this between two readings was reset.
const JUMP: f64 = 5.0;
/// Held in memory for one piece at most, whatever the broadcast does.
const MOST: usize = 48 * 1024 * 1024;

#[derive(Debug, Clone, PartialEq)]
pub struct Piece {
    pub bytes: Vec<u8>,
    pub seconds: f64,
    /// The clock or the programme changed before this piece.
    pub break_before: bool,
}

#[derive(Default)]
pub struct Cutter {
    rest: Vec<u8>,
    piece: Vec<u8>,
    pat: Vec<u8>,
    pmt: Vec<u8>,
    pmt_pid: Option<u16>,
    video: Option<(u16, u8)>,
    clock_pid: Option<u16>,
    /// The broadcast clock at the last reading, and the seconds since the cut.
    clock: Option<u64>,
    seconds: f64,
    started: bool,
    break_next: bool,
}

fn pid(p: &[u8]) -> u16 {
    (u16::from(p[1] & 0x1f) << 8) | u16::from(p[2])
}

fn starts_unit(p: &[u8]) -> bool {
    p[1] & 0x40 != 0
}

fn payload(p: &[u8]) -> &[u8] {
    let start = match p[3] & 0x30 {
        0x10 => 4,
        0x30 => 5 + p[4] as usize,
        _ => PACKET,
    };
    p.get(start..).unwrap_or(&[])
}

/// The part of a table that starts in this packet.
fn table(p: &[u8]) -> &[u8] {
    let data = payload(p);
    data.first()
        .and_then(|skip| data.get(1 + *skip as usize..))
        .unwrap_or(&[])
}

fn clock(p: &[u8]) -> Option<u64> {
    if p[3] & 0x20 == 0 || p[4] < 7 || p[5] & 0x10 == 0 {
        return None;
    }
    Some(
        (u64::from(p[6]) << 25)
            | (u64::from(p[7]) << 17)
            | (u64::from(p[8]) << 9)
            | (u64::from(p[9]) << 1)
            | (u64::from(p[10]) >> 7),
    )
}

/// Whether the picture can start with this packet: the station says so, or the
/// first things in it are a key frame's.
fn key_frame(p: &[u8], kind: u8) -> bool {
    if !starts_unit(p) {
        return false;
    }
    if p[3] & 0x20 != 0 && p[4] > 0 && p[5] & 0x40 != 0 {
        return true;
    }
    let data = payload(p);
    (0..data.len().saturating_sub(3)).any(|i| {
        if data[i..i + 3] != [0, 0, 1] {
            return false;
        }
        let unit = data[i + 3];
        match kind {
            0x1b => matches!(unit & 0x1f, 5 | 7),
            0x24 => matches!((unit >> 1) & 0x3f, 16..=21 | 32 | 33),
            _ => unit == 0xb3,
        }
    })
}

impl Cutter {
    pub fn new() -> Self {
        Self::default()
    }

    /// The connection was lost: what comes next does not join up.
    pub fn reconnected(&mut self) -> Option<Piece> {
        self.rest.clear();
        let last = self.cut();
        self.started = false;
        self.clock = None;
        self.break_next = true;
        last
    }

    /// Whether the bytes are a broadcast at all.
    pub fn recognises(head: &[u8]) -> bool {
        (0..PACKET.min(head.len())).any(|at| {
            let marks: Vec<_> = (at..head.len()).step_by(PACKET).take(3).collect();
            marks.len() >= 2 && marks.iter().all(|&i| head[i] == SYNC)
        })
    }

    pub fn feed(&mut self, bytes: &[u8]) -> Vec<Piece> {
        self.rest.extend_from_slice(bytes);
        let data = std::mem::take(&mut self.rest);
        let mut out = Vec::new();
        let mut at = 0;
        while at + PACKET <= data.len() {
            let in_step = data[at] == SYNC && data.get(at + PACKET).is_none_or(|&b| b == SYNC);
            if !in_step {
                at += 1;
                continue;
            }
            self.packet(&data[at..at + PACKET], &mut out);
            at += PACKET;
        }
        self.rest = data[at..].to_vec();
        out
    }

    /// What is left when the recording stops.
    pub fn finish(&mut self) -> Option<Piece> {
        self.cut()
    }

    fn packet(&mut self, p: &[u8], out: &mut Vec<Piece>) {
        let id = pid(p);
        if id == 0 && starts_unit(p) {
            self.read_programmes(p);
        } else if Some(id) == self.pmt_pid && starts_unit(p) {
            self.read_streams(p);
        }
        if Some(id) == self.clock_pid {
            if let Some(now) = clock(p) {
                self.tick(now, out);
            }
        }
        let opens = match self.video {
            Some((video, kind)) => id == video && key_frame(p, kind),
            // Radio: any sound will do.
            None => !self.pmt.is_empty() && id != 0 && Some(id) != self.pmt_pid && starts_unit(p),
        };
        let late = self.seconds >= LONGEST || self.piece.len() >= MOST;
        let any_picture = self.video.is_some_and(|(video, _)| id == video) && starts_unit(p);
        if !self.started {
            if !opens || self.pmt.is_empty() {
                return;
            }
            self.started = true;
            self.open();
        } else if (opens && self.seconds >= SHORTEST) || (late && any_picture) {
            out.extend(self.cut());
            self.open();
        }
        self.piece.extend_from_slice(p);
    }

    /// Every piece carries the tables that say what is in it.
    fn open(&mut self) {
        self.piece.extend_from_slice(&self.pat);
        self.piece.extend_from_slice(&self.pmt);
    }

    fn cut(&mut self) -> Option<Piece> {
        let bytes = std::mem::take(&mut self.piece);
        let seconds = std::mem::take(&mut self.seconds);
        if bytes.len() <= self.pat.len() + self.pmt.len() {
            return None;
        }
        Some(Piece {
            bytes,
            seconds: seconds.max(0.04),
            break_before: std::mem::take(&mut self.break_next),
        })
    }

    fn tick(&mut self, now: u64, out: &mut Vec<Piece>) {
        let Some(last) = self.clock.replace(now) else {
            return;
        };
        let passed = ((now + WRAP - last) % WRAP) as f64 / CLOCK;
        if passed <= JUMP {
            if self.started {
                self.seconds += passed;
            }
        } else if self.started {
            out.extend(self.cut());
            self.started = false;
            self.break_next = true;
        }
    }

    fn read_programmes(&mut self, p: &[u8]) {
        let t = table(p);
        if t.first() != Some(&0) || t.len() < 12 {
            return;
        }
        let length = (usize::from(t[1] & 0x0f) << 8) | usize::from(t[2]);
        let end = (3 + length).saturating_sub(4).min(t.len());
        for entry in t[8..end.max(8)].chunks_exact(4) {
            let number = u16::from_be_bytes([entry[0], entry[1]]);
            if number != 0 {
                let found = (u16::from(entry[2] & 0x1f) << 8) | u16::from(entry[3]);
                if self.pmt_pid != Some(found) {
                    self.pmt_pid = Some(found);
                    self.pmt.clear();
                }
                self.pat = p.to_vec();
                return;
            }
        }
    }

    fn read_streams(&mut self, p: &[u8]) {
        let t = table(p);
        if t.first() != Some(&2) || t.len() < 12 {
            return;
        }
        let length = (usize::from(t[1] & 0x0f) << 8) | usize::from(t[2]);
        let end = (3 + length).saturating_sub(4).min(t.len());
        self.clock_pid = Some((u16::from(t[8] & 0x1f) << 8) | u16::from(t[9]));
        let mut at = 12 + ((usize::from(t[10] & 0x0f) << 8) | usize::from(t[11]));
        let mut video = None;
        while at + 5 <= end {
            let kind = t[at];
            let id = (u16::from(t[at + 1] & 0x1f) << 8) | u16::from(t[at + 2]);
            if video.is_none() && matches!(kind, 0x01 | 0x02 | 0x10 | 0x1b | 0x24) {
                video = Some((id, kind));
            }
            at += 5 + ((usize::from(t[at + 3] & 0x0f) << 8) | usize::from(t[at + 4]));
        }
        self.video = video;
        self.pmt = p.to_vec();
    }
}

#[cfg(test)]
pub(super) mod tests {
    use super::*;

    fn packet(id: u16, unit: bool, clock: Option<u64>, key: bool, data: &[u8]) -> Vec<u8> {
        let mut p = vec![SYNC, (id >> 8) as u8 | if unit { 0x40 } else { 0 }, id as u8];
        let room = PACKET - 4 - data.len();
        assert!(room >= 8);
        p.push(0x30);
        p.push((room - 1) as u8);
        p.push(if key { 0x40 } else { 0 } | if clock.is_some() { 0x10 } else { 0 });
        if let Some(c) = clock {
            p.extend([
                (c >> 25) as u8,
                (c >> 17) as u8,
                (c >> 9) as u8,
                (c >> 1) as u8,
                ((c & 1) << 7) as u8,
                0,
            ]);
        }
        p.resize(PACKET - data.len(), 0xff);
        p.extend_from_slice(data);
        p
    }

    fn tables() -> Vec<u8> {
        // One programme whose streams are listed on pid 0x100.
        let pat = [0, 0, 0xb0, 13, 0, 1, 0xc1, 0, 0, 0, 1, 0xe1, 0, 9, 9, 9, 9];
        // H.264 on 0x101, sound on 0x102, the clock travels with the picture.
        let pmt = [
            0, 2, 0xb0, 23, 0, 1, 0xc1, 0, 0, 0xe1, 1, 0xf0, 0, 0x1b, 0xe1, 1, 0xf0, 0, 0x0f, 0xe1,
            2, 0xf0, 0, 9, 9, 9, 9,
        ];
        [
            packet(0, true, None, false, &pat),
            packet(0x100, true, None, false, &pmt),
        ]
        .concat()
    }

    /// A broadcast with a key frame every `every` seconds, one picture a second.
    pub fn broadcast(from: u64, seconds: u64, every: u64, marked: bool) -> Vec<u8> {
        let mut out = Vec::new();
        for s in 0..seconds {
            let key = s % every == 0;
            out.extend(tables());
            let unit: &[u8] = if key {
                &[0, 0, 1, 0xe0, 0, 0, 0x80, 0, 0, 0, 0, 1, 0x67]
            } else {
                &[0, 0, 1, 0xe0, 0, 0, 0x80, 0, 0, 0, 0, 1, 0x41]
            };
            let c = (from + s * 90_000) % WRAP;
            out.extend(packet(0x101, true, Some(c), key && marked, unit));
            out.extend(packet(0x102, true, None, false, &[0, 0, 1, 0xc0]));
        }
        out
    }

    fn total(pieces: &[Piece]) -> f64 {
        pieces.iter().map(|p| p.seconds).sum()
    }

    #[test]
    fn cuts_at_key_frames_marked_or_not() {
        for marked in [true, false] {
            let mut c = Cutter::new();
            let mut pieces = c.feed(&broadcast(0, 31, 2, marked));
            assert_eq!(pieces.len(), 7);
            assert!(pieces.iter().all(|p| p.seconds == 4.0));
            pieces.extend(c.finish());
            assert_eq!(total(&pieces), 30.0);
            for p in &pieces {
                assert_eq!(pid(&p.bytes), 0, "starts with the tables");
                assert_eq!(pid(&p.bytes[PACKET..]), 0x100);
                assert!(key_frame(&p.bytes[2 * PACKET..3 * PACKET], 0x1b));
                assert!(!p.break_before);
            }
        }
    }

    #[test]
    fn the_same_whatever_size_the_network_hands_over() {
        let all = broadcast(0, 40, 5, true);
        let mut whole = Cutter::new();
        let mut want = whole.feed(&all);
        want.extend(whole.finish());
        let mut bits = Cutter::new();
        let mut got = Vec::new();
        for chunk in all.chunks(77) {
            got.extend(bits.feed(chunk));
        }
        got.extend(bits.finish());
        assert_eq!(got, want);
    }

    #[test]
    fn finds_its_place_after_rubbish() {
        let mut all = vec![1, 2, SYNC, 4, 5];
        all.extend(broadcast(0, 12, 2, true));
        assert!(Cutter::recognises(&all));
        assert!(!Cutter::recognises(b"<html>not found</html>"));
        let mut c = Cutter::new();
        let mut pieces = c.feed(&all);
        pieces.extend(c.finish());
        assert_eq!(total(&pieces), 11.0);
    }

    #[test]
    fn cuts_anyway_when_no_key_frame_is_ever_seen() {
        let mut c = Cutter::new();
        let pieces = c.feed(&broadcast(0, 100, 1000, true));
        assert!(pieces.len() >= 4 && pieces.iter().all(|p| p.seconds <= 21.0));
    }

    #[test]
    fn the_clock_may_wrap_or_jump() {
        let mut c = Cutter::new();
        let mut pieces = c.feed(&broadcast(WRAP - 450_000, 21, 2, true));
        assert!(pieces.iter().all(|p| !p.break_before));
        // The station starts over: a new clock, marked as a break.
        pieces.extend(c.feed(&broadcast(5_000_000_000 % WRAP, 11, 2, true)));
        pieces.extend(c.finish());
        assert_eq!(pieces.iter().filter(|p| p.break_before).count(), 1);
        assert!((total(&pieces) - 30.0).abs() < 0.1);
    }

    #[test]
    fn a_lost_connection_is_a_break() {
        let mut c = Cutter::new();
        let mut pieces = c.feed(&broadcast(0, 6, 2, true));
        pieces.extend(c.reconnected());
        pieces.extend(c.feed(&broadcast(900_000, 6, 2, true)));
        pieces.extend(c.finish());
        assert_eq!(pieces.len(), 4);
        assert!(pieces[2].break_before && !pieces[3].break_before);
    }
}

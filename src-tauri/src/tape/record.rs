//! Fetches a channel or a streamed film and keeps it on disk.

use std::collections::HashMap;
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

use futures_util::StreamExt;

use super::playlist::{self, Key, Media, Part, Playlist, Segment};
use super::ts::Cutter;
use super::writer::{self, beside, Track};
use crate::tv_disk;

const AGENT: &str = "VLC/3.0.20 LibVLC/3.0.20";
/// A channel that gives nothing for this long after the start is not there.
const FIRST: Duration = Duration::from_secs(45);
/// One that worked may be away this long before the recording gives up.
const AWAY: Duration = Duration::from_secs(300);
const QUIET: Duration = Duration::from_secs(20);

pub const LOCKED: &str = "copy-protected";
pub const NOT_VIDEO: &str = "not-a-video-stream";
pub const NOTHING: &str = "channel-unavailable";
/// The connection failed; what was saved stays and it can go on later.
pub const OFFLINE: &str = "network";

#[derive(Clone)]
pub struct Source {
    pub url: String,
    pub headers: HashMap<String, String>,
}

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Progress {
    pub bytes: u64,
    pub seconds: f64,
    /// The length of the whole film; a channel has none.
    pub whole: Option<f64>,
}

pub type Stop = Arc<AtomicBool>;

fn stopped(stop: &Stop) -> bool {
    stop.load(Ordering::Relaxed)
}

async fn until_stopped(stop: &Stop) {
    while !stopped(stop) {
        tokio::time::sleep(Duration::from_millis(150)).await;
    }
}

/// Waits, unless it is stopped meanwhile.
async fn rest(stop: &Stop, time: Duration) {
    tokio::select! {
        _ = until_stopped(stop) => {}
        _ = tokio::time::sleep(time) => {}
    }
}

struct Net {
    client: reqwest::Client,
    headers: HashMap<String, String>,
}

impl Net {
    fn new(source: &Source) -> Result<Self, String> {
        let agent = source
            .headers
            .iter()
            .find(|(k, _)| k.eq_ignore_ascii_case("user-agent"))
            .map_or(AGENT, |(_, v)| v.as_str());
        let client = reqwest::Client::builder()
            .user_agent(agent)
            .connect_timeout(Duration::from_secs(15))
            .build()
            .map_err(|e| format!("client: {e}"))?;
        Ok(Self {
            client,
            headers: source.headers.clone(),
        })
    }

    async fn open(&self, url: &str, range: Option<(u64, u64)>) -> Result<reqwest::Response, String> {
        let mut ask = self.client.get(url);
        for (k, v) in &self.headers {
            if !k.eq_ignore_ascii_case("user-agent") && !k.eq_ignore_ascii_case("range") {
                ask = ask.header(k.as_str(), v.as_str());
            }
        }
        if let Some((start, length)) = range {
            ask = ask.header(
                reqwest::header::RANGE,
                format!("bytes={start}-{}", start + length.max(1) - 1),
            );
        }
        let answer = tokio::time::timeout(QUIET, ask.send())
            .await
            .map_err(|_| "no answer".to_string())?
            .map_err(|e| e.without_url().to_string())?;
        if !answer.status().is_success() {
            return Err(format!("HTTP {}", answer.status().as_u16()));
        }
        Ok(answer)
    }

    async fn text(&self, url: &str) -> Result<(String, String), String> {
        let answer = self.open(url, None).await?;
        let from = answer.url().to_string();
        let text = tokio::time::timeout(QUIET, answer.text())
            .await
            .map_err(|_| "no answer".to_string())?
            .map_err(|e| e.without_url().to_string())?;
        Ok((text, from))
    }

    async fn part(&self, part: &Part) -> Result<Vec<u8>, String> {
        let answer = self.open(&part.url, part.range).await?;
        let whole = part.range.is_some() && answer.status() != reqwest::StatusCode::PARTIAL_CONTENT;
        let body = tokio::time::timeout(Duration::from_secs(60), answer.bytes())
            .await
            .map_err(|_| "too slow".to_string())?
            .map_err(|e| e.without_url().to_string())?;
        // A server that ignores ranges sent the whole file.
        if let (true, Some((start, length))) = (whole, part.range) {
            return body
                .get(start as usize..(start + length) as usize)
                .map(<[u8]>::to_vec)
                .ok_or_else(|| "short answer".to_string());
        }
        Ok(body.to_vec())
    }
}

fn unlock(mut data: Vec<u8>, key: &[u8], iv: [u8; 16]) -> Result<Vec<u8>, String> {
    use aes::cipher::{block_padding::Pkcs7, BlockDecryptMut, KeyIvInit};
    let length = cbc::Decryptor::<aes::Aes128>::new_from_slices(key, &iv)
        .map_err(|_| "bad key".to_string())?
        .decrypt_padded_mut::<Pkcs7>(&mut data)
        .map_err(|_| "wrong key".to_string())?
        .len();
    data.truncate(length);
    Ok(data)
}

/// Keys and headers are asked for once, not for every piece.
#[derive(Default)]
struct Kept {
    key: Option<(String, Vec<u8>)>,
    map: Option<(Part, Vec<u8>)>,
}

impl Kept {
    async fn key(&mut self, net: &Net, key: &Key) -> Result<Vec<u8>, String> {
        if let Some((url, bytes)) = &self.key {
            if *url == key.url {
                return Ok(bytes.clone());
            }
        }
        let bytes = net
            .part(&Part {
                url: key.url.clone(),
                range: None,
            })
            .await?;
        self.key = Some((key.url.clone(), bytes.clone()));
        Ok(bytes)
    }

    async fn segment(&mut self, net: &Net, s: &Segment) -> Result<(Vec<u8>, Option<Vec<u8>>), String> {
        let header = match &s.map {
            None => None,
            Some(part) => {
                if self.map.as_ref().is_none_or(|(had, _)| had != part) {
                    let bytes = net.part(part).await?;
                    self.map = Some((part.clone(), bytes));
                }
                self.map.as_ref().map(|(_, bytes)| bytes.clone())
            }
        };
        let mut data = net.part(&s.part).await?;
        if let Some(key) = &s.key {
            let iv = key.iv.unwrap_or(u128::from(s.sequence).to_be_bytes());
            data = unlock(data, &self.key(net, key).await?, iv)?;
        }
        Ok((data, header))
    }
}

/// What a fresh look at a channel's list adds, and whether something was missed.
fn fresh(list: &Media, next: Option<u64>) -> (&[Segment], bool) {
    let all = &list.segments[..];
    let newest = &all[all.len().saturating_sub(3)..];
    let (Some(first), Some(last)) = (all.first(), all.last()) else {
        return (all, false);
    };
    match next {
        None => (newest, false),
        // Far behind what was already seen: the channel started counting again.
        Some(n) if last.sequence + 10 < n => (newest, true),
        Some(n) if first.sequence > n => (all, true),
        Some(n) => {
            let skip = all.iter().take_while(|s| s.sequence < n).count();
            (&all[skip..], false)
        }
    }
}

struct Shared<'a> {
    stop: &'a Stop,
    bytes: AtomicU64,
    report: &'a (dyn Fn(Progress) + Send + Sync),
}

impl Shared<'_> {
    fn wrote(&self, track: &Track, more: u64, whole: Option<f64>, leads: bool) {
        let bytes = self.bytes.fetch_add(more, Ordering::Relaxed) + more;
        if leads {
            (self.report)(Progress {
                bytes,
                seconds: track.seconds,
                whole,
            });
        }
    }
}

/// Keeps up with one live list until it is stopped or the channel ends.
async fn follow(net: &Net, url: &str, track: &mut Track, on: &Shared<'_>, leads: bool) -> Result<(), String> {
    let mut kept = Kept::default();
    let mut next = None;
    // Going on with a recording the app was closed on leaves a gap.
    let mut broken = track.pieces > 0;
    let mut good = Instant::now();
    while !stopped(on.stop) {
        let patience = if track.pieces == 0 { FIRST } else { AWAY };
        let list = match net.text(url).await {
            Ok((text, from)) => match playlist::parse(&text, &from) {
                Ok(Playlist::Media(list)) => Some(list),
                _ => None,
            },
            Err(_) => None,
        };
        let Some(list) = list else {
            if good.elapsed() > patience {
                return Err(NOTHING.into());
            }
            rest(on.stop, Duration::from_secs(2)).await;
            continue;
        };
        if list.locked {
            return Err(LOCKED.into());
        }
        let (add, missed) = fresh(&list, next);
        broken |= missed;
        let found = !add.is_empty();
        for s in add {
            if stopped(on.stop) {
                return Ok(());
            }
            let mut got = Err(String::new());
            for _ in 0..3 {
                got = tokio::select! {
                    _ = until_stopped(on.stop) => return Ok(()),
                    r = kept.segment(net, s) => r,
                };
                if got.is_ok() {
                    break;
                }
                rest(on.stop, Duration::from_millis(700)).await;
            }
            next = Some(s.sequence + 1);
            let Ok((data, header)) = got else {
                broken = true;
                continue;
            };
            let _ = tv_disk::pace(data.len() as u64);
            track
                .add(&data, s.seconds, broken || s.break_before, header.as_deref())
                .await?;
            broken = false;
            good = Instant::now();
            on.wrote(track, data.len() as u64, None, leads);
        }
        if list.ended {
            return Ok(());
        }
        if good.elapsed() > patience {
            return Err(NOTHING.into());
        }
        let wait = list.target.clamp(2.0, 12.0) * if found { 0.8 } else { 0.4 };
        rest(on.stop, Duration::from_secs_f64(wait)).await;
    }
    Ok(())
}

/// Saves every piece of a film's list, slowly, and goes on where it stopped.
async fn keep(net: &Net, url: &str, track: &mut Track, on: &Shared<'_>, leads: bool) -> Result<(), String> {
    let (text, from) = net.text(url).await.map_err(|_| OFFLINE.to_string())?;
    let Playlist::Media(list) = playlist::parse(&text, &from)? else {
        return Err(NOT_VIDEO.into());
    };
    if list.locked {
        return Err(LOCKED.into());
    }
    let whole = list.segments.iter().map(|s| s.seconds).sum();
    let mut kept = Kept::default();
    for s in list.segments.iter().skip(track.pieces as usize) {
        while tv_disk::held() && !stopped(on.stop) {
            rest(on.stop, Duration::from_millis(500)).await;
        }
        if stopped(on.stop) {
            return Ok(());
        }
        let mut got = Err(String::new());
        for pause in [1, 3, 8, 0] {
            got = tokio::select! {
                _ = until_stopped(on.stop) => return Ok(()),
                r = kept.segment(net, s) => r,
            };
            if got.is_ok() {
                break;
            }
            rest(on.stop, Duration::from_secs(pause)).await;
        }
        let (data, header) = got.map_err(|_| OFFLINE.to_string())?;
        rest(on.stop, tv_disk::pace(data.len() as u64)).await;
        track
            .add(&data, s.seconds, s.break_before, header.as_deref())
            .await?;
        on.wrote(track, data.len() as u64, Some(whole), leads);
    }
    Ok(())
}

/// A channel that is one endless answer.
async fn broadcast(net: &Net, first: reqwest::Response, url: &str, main: &Path, on: &Shared<'_>) -> Result<(), String> {
    let mut track = Track::open(beside(main, writer::VIDEO), main.to_path_buf()).await?;
    let mut cutter = Cutter::new();
    if track.pieces > 0 {
        on.bytes.store(track.bytes, Ordering::Relaxed);
        cutter.reconnected();
    }
    let mut answer = Some(first);
    let mut good = Instant::now();
    let result = loop {
        if let Some(open) = answer.take() {
            let mut stream = open.bytes_stream();
            let ended = loop {
                let chunk = tokio::select! {
                    _ = until_stopped(on.stop) => break Some(Ok(())),
                    c = tokio::time::timeout(QUIET, stream.next()) => c,
                };
                let Ok(Some(Ok(bytes))) = chunk else { break None };
                let mut failed = None;
                for piece in cutter.feed(&bytes) {
                    good = Instant::now();
                    failed = save(&mut track, piece, on).await.err();
                    if failed.is_some() {
                        break;
                    }
                }
                if let Some(e) = failed {
                    break Some(Err(e));
                }
            };
            if let Some(end) = ended {
                break end;
            }
            if let Some(piece) = cutter.reconnected() {
                if let Err(e) = save(&mut track, piece, on).await {
                    break Err(e);
                }
            }
        }
        if stopped(on.stop) {
            break Ok(());
        }
        if good.elapsed() > if track.pieces == 0 { FIRST } else { AWAY } {
            break Err(NOTHING.into());
        }
        rest(on.stop, Duration::from_secs(1)).await;
        answer = net.open(url, None).await.ok();
    };
    if let Some(piece) = cutter.finish() {
        if result.is_ok() {
            let _ = save(&mut track, piece, on).await;
        }
    }
    let empty = track.pieces == 0;
    track.close().await?;
    if empty && result.is_ok() && !stopped(on.stop) {
        return Err(NOTHING.into());
    }
    result
}

async fn save(track: &mut Track, piece: super::ts::Piece, on: &Shared<'_>) -> Result<(), String> {
    let length = piece.bytes.len() as u64;
    let _ = tv_disk::pace(length);
    track
        .add(&piece.bytes, piece.seconds, piece.break_before, None)
        .await?;
    on.wrote(track, length, None, true);
    Ok(())
}

/// Records a channel, or saves a film that comes as a playlist (`film`), to
/// `main`. Ends by itself when it is stopped, when the channel is over or the
/// disk is full; whatever was written by then can be played.
pub async fn run(
    source: &Source,
    main: &Path,
    film: bool,
    stop: &Stop,
    report: &(dyn Fn(Progress) + Send + Sync),
) -> Result<(), String> {
    if !source.url.starts_with("http://") && !source.url.starts_with("https://") {
        return Err(NOT_VIDEO.into());
    }
    if let Some(folder) = main.parent() {
        tokio::fs::create_dir_all(folder)
            .await
            .map_err(|e| tv_disk::write_problem(&e))?;
    }
    let on = Shared {
        stop,
        bytes: AtomicU64::new(0),
        report,
    };
    let net = Net::new(source)?;
    let began = Instant::now();
    let mut answer = loop {
        let tried = tokio::select! {
            _ = until_stopped(stop) => return Ok(()),
            r = net.open(&source.url, None) => r,
        };
        match tried {
            Ok(a) => break a,
            Err(_) if film => return Err(OFFLINE.into()),
            Err(_) if began.elapsed() > FIRST => return Err(NOTHING.into()),
            Err(_) => rest(stop, Duration::from_secs(3)).await,
        }
    };
    let from = answer.url().to_string();
    let mut head = Vec::new();
    while head.len() < 1024 {
        match tokio::time::timeout(QUIET, answer.chunk()).await {
            Ok(Ok(Some(bytes))) => head.extend_from_slice(&bytes),
            _ => break,
        }
    }
    if !playlist::looks_like_one(&head) {
        if film || !Cutter::recognises(&head) {
            return Err(NOT_VIDEO.into());
        }
        // Asked again, so that the first second is not lost to the look above.
        drop(answer);
        let again = net.open(&source.url, None).await?;
        return broadcast(&net, again, &source.url, main, &on).await;
    }
    while let Ok(Ok(Some(bytes))) = tokio::time::timeout(QUIET, answer.chunk()).await {
        head.extend_from_slice(&bytes);
        if head.len() > 32 * 1024 * 1024 {
            return Err(NOT_VIDEO.into());
        }
    }
    let text = String::from_utf8_lossy(&head);
    let (picture, sound) = match playlist::parse(&text, &from)? {
        Playlist::Media(_) => (source.url.clone(), None),
        Playlist::Master(all) => {
            let one = playlist::best(&all).ok_or(NOT_VIDEO)?;
            (one.url.clone(), one.audio.clone())
        }
    };
    // One track is its own list. Two are named by a third.
    let list = if sound.is_some() {
        beside(main, writer::VIDEO_LIST)
    } else {
        main.to_path_buf()
    };
    let mut video = Track::open(beside(main, writer::VIDEO), list).await?;
    let mut audio = None;
    if sound.is_some() {
        audio = Some(Track::open(beside(main, writer::SOUND), beside(main, writer::SOUND_LIST)).await?);
        writer::join_tracks(main).await?;
    }
    on.bytes.store(
        video.bytes + audio.as_ref().map_or(0, |a| a.bytes),
        Ordering::Relaxed,
    );
    let picture_work = async {
        if film {
            keep(&net, &picture, &mut video, &on, true).await
        } else {
            follow(&net, &picture, &mut video, &on, true).await
        }
    };
    let sound_work = async {
        let (Some(url), Some(track)) = (&sound, &mut audio) else {
            return Ok(());
        };
        if film {
            keep(&net, url, track, &on, false).await
        } else {
            follow(&net, url, track, &on, false).await
        }
    };
    let result = tokio::try_join!(picture_work, sound_work).map(|_| ());
    let unfinished = film && (result.is_err() || stopped(stop));
    if unfinished {
        // Left open, so that the next try goes on from here.
        return result;
    }
    video.close().await?;
    if let Some(track) = audio {
        track.close().await?;
    }
    result
}

#[cfg(test)]
mod tests {
    use super::super::ts::tests::broadcast as station;
    use super::*;
    use axum::{
        extract::{Path as Asked, State},
        http::StatusCode,
        response::IntoResponse,
        routing::get,
        Router,
    };
    use std::sync::Mutex;

    type Answers = Arc<dyn Fn(&str, usize) -> Option<Vec<u8>> + Send + Sync>;

    #[derive(Clone)]
    struct Server {
        answers: Answers,
        asked: Arc<Mutex<HashMap<String, usize>>>,
    }

    async fn answer(State(s): State<Server>, Asked(name): Asked<String>) -> impl IntoResponse {
        let nth = {
            let mut asked = s.asked.lock().unwrap();
            let n = asked.entry(name.clone()).or_default();
            *n += 1;
            *n
        };
        match (s.answers)(&name, nth) {
            Some(bytes) => (StatusCode::OK, bytes),
            None => (StatusCode::NOT_FOUND, Vec::new()),
        }
    }

    async fn serve(answers: impl Fn(&str, usize) -> Option<Vec<u8>> + Send + Sync + 'static) -> String {
        let server = Server {
            answers: Arc::new(answers),
            asked: Default::default(),
        };
        let app = Router::new().route("/{*name}", get(answer)).with_state(server);
        let socket = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = socket.local_addr().unwrap();
        tokio::spawn(async move { axum::serve(socket, app).await.unwrap() });
        format!("http://{address}")
    }

    fn source(url: String) -> Source {
        Source {
            url,
            headers: HashMap::new(),
        }
    }

    fn place() -> std::path::PathBuf {
        std::env::temp_dir()
            .join(format!("pier-tape-{}", uuid::Uuid::new_v4()))
            .join("show.m3u8")
    }

    fn saved(list: &Path) -> Media {
        match playlist::parse(&std::fs::read_to_string(list).unwrap(), "file:///x/").unwrap() {
            Playlist::Media(m) => m,
            _ => panic!("not media"),
        }
    }

    fn lock(data: &[u8], key: &[u8; 16], iv: [u8; 16]) -> Vec<u8> {
        use aes::cipher::{block_padding::Pkcs7, BlockEncryptMut, KeyIvInit};
        let mut room = data.to_vec();
        room.resize(data.len() + 16, 0);
        cbc::Encryptor::<aes::Aes128>::new(key.into(), &iv.into())
            .encrypt_padded_mut::<Pkcs7>(&mut room, data.len())
            .unwrap()
            .to_vec()
    }

    fn list(from: u64, names: &[&str], end: bool) -> Vec<u8> {
        let mut t = format!("#EXTM3U\n#EXT-X-TARGETDURATION:1\n#EXT-X-MEDIA-SEQUENCE:{from}\n");
        for n in names {
            t += &format!("#EXTINF:1,\n{n}\n");
        }
        if end {
            t += "#EXT-X-ENDLIST\n";
        }
        t.into_bytes()
    }

    #[test]
    fn takes_only_what_is_new() {
        let media = |from: u64, n: usize| Media {
            segments: (0..n as u64)
                .map(|i| Segment {
                    sequence: from + i,
                    seconds: 1.0,
                    part: Part {
                        url: String::new(),
                        range: None,
                    },
                    key: None,
                    map: None,
                    break_before: false,
                })
                .collect(),
            ..Default::default()
        };
        let numbers = |list: &Media, next| {
            let (s, missed) = fresh(list, next);
            (s.iter().map(|s| s.sequence).collect::<Vec<_>>(), missed)
        };
        assert_eq!(numbers(&media(10, 6), None), (vec![13, 14, 15], false));
        assert_eq!(numbers(&media(10, 6), Some(14)), (vec![14, 15], false));
        assert_eq!(numbers(&media(10, 6), Some(16)), (vec![], false));
        assert_eq!(numbers(&media(20, 2), Some(16)), (vec![20, 21], true));
        assert_eq!(numbers(&media(1, 4), Some(900)), (vec![2, 3, 4], true));
        assert_eq!(numbers(&media(1, 0), Some(5)), (vec![], false));
    }

    #[tokio::test]
    async fn follows_a_channel_with_locked_pieces() {
        let key = [7u8; 16];
        let base = serve(move |name, nth| match name {
            "live.m3u8" => {
                // The first answer is only looked at, the second one is recorded from.
                let (from, names): (u64, &[&str]) = if nth <= 2 {
                    (4, &["s4", "s5"])
                } else {
                    (5, &["s5", "s6"])
                };
                let text = String::from_utf8(list(from, names, nth > 2)).unwrap();
                Some(
                    text.replacen(
                        "#EXTINF",
                        "#EXT-X-KEY:METHOD=AES-128,URI=\"key\"\n#EXTINF",
                        1,
                    )
                    .into_bytes(),
                )
            }
            "key" => Some(key.to_vec()),
            s => {
                let n: u128 = s.strip_prefix('s')?.parse().ok()?;
                Some(lock(format!("piece {n}").as_bytes(), &key, n.to_be_bytes()))
            }
        })
        .await;
        let main = place();
        let seen = Mutex::new(Progress::default());
        run(
            &source(format!("{base}/live.m3u8")),
            &main,
            false,
            &Stop::default(),
            &|p| *seen.lock().unwrap() = p,
        )
        .await
        .unwrap();
        let data = std::fs::read(beside(&main, writer::VIDEO)).unwrap();
        assert_eq!(data, b"piece 4piece 5piece 6");
        assert!(saved(&main).ended);
        assert_eq!(seen.lock().unwrap().seconds, 3.0);
    }

    #[tokio::test]
    async fn keeps_sound_that_comes_apart() {
        let base = serve(|name, _| match name {
            "m.m3u8" => Some(
                b"#EXTM3U\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID=\"a\",DEFAULT=YES,URI=\"a.m3u8\"\n\
                  #EXT-X-STREAM-INF:BANDWIDTH=1,RESOLUTION=1x1,AUDIO=\"a\"\nv.m3u8\n"
                    .to_vec(),
            ),
            "v.m3u8" => Some(list(0, &["v0", "v1"], true)),
            "a.m3u8" => Some(list(0, &["a0", "a1"], true)),
            n => Some(n.as_bytes().to_vec()),
        })
        .await;
        let main = place();
        run(
            &source(format!("{base}/m.m3u8")),
            &main,
            true,
            &Stop::default(),
            &|_| {},
        )
        .await
        .unwrap();
        assert_eq!(std::fs::read(beside(&main, writer::SOUND)).unwrap(), b"a0a1");
        assert!(saved(&beside(&main, writer::VIDEO_LIST)).ended);
        let text = std::fs::read_to_string(&main).unwrap();
        let Playlist::Master(all) = playlist::parse(&text, "file:///x/").unwrap() else {
            panic!("not a master")
        };
        assert_eq!(all[0].url, "file:///x/show.m3u8.v.m3u8");
        assert_eq!(all[0].audio.as_deref(), Some("file:///x/show.m3u8.a.m3u8"));
    }

    #[tokio::test]
    async fn a_film_goes_on_where_it_stopped() {
        let base = serve(|name, _| match name {
            "film.m3u8" => Some(list(0, &["a", "b", "c"], true)),
            n => Some(n.repeat(3).into_bytes()),
        })
        .await;
        let main = place();
        let from = source(format!("{base}/film.m3u8"));
        let stop = Stop::default();
        let halt = stop.clone();
        run(&from, &main, true, &stop, &move |p| {
            if p.seconds >= 2.0 {
                halt.store(true, Ordering::Relaxed);
            }
        })
        .await
        .unwrap();
        assert_eq!(saved(&main).segments.len(), 2);
        assert!(!saved(&main).ended);
        let last = Mutex::new(Progress::default());
        run(&from, &main, true, &Stop::default(), &|p| {
            *last.lock().unwrap() = p
        })
        .await
        .unwrap();
        assert_eq!(std::fs::read(beside(&main, writer::VIDEO)).unwrap(), b"aaabbbccc");
        assert!(saved(&main).ended);
        assert_eq!(
            *last.lock().unwrap(),
            Progress {
                bytes: 9,
                seconds: 3.0,
                whole: Some(3.0)
            }
        );
    }

    #[tokio::test]
    async fn records_an_endless_channel_across_a_lost_connection() {
        let base = serve(|name, nth| {
            (name == "ch").then(|| station(nth as u64 * 9_000_000, 11, 2, true))
        })
        .await;
        let main = place();
        let stop = Stop::default();
        let halt = stop.clone();
        run(&source(format!("{base}/ch")), &main, false, &stop, &move |p| {
            if p.seconds >= 18.0 {
                halt.store(true, Ordering::Relaxed);
            }
        })
        .await
        .unwrap();
        let m = saved(&main);
        assert!(m.ended);
        assert!(m.segments.iter().any(|s| s.break_before));
        let held: u64 = m.segments.iter().map(|s| s.part.range.unwrap().1).sum();
        let file = std::fs::metadata(beside(&main, writer::VIDEO)).unwrap();
        assert_eq!(held, file.len());
    }

    #[tokio::test]
    async fn says_what_is_wrong() {
        let base = serve(|name, _| match name {
            "page" => Some(b"<html>sign in</html>".to_vec()),
            "drm.m3u8" => Some(
                b"#EXTM3U\n#EXT-X-KEY:METHOD=SAMPLE-AES,URI=\"skd://1\"\n#EXTINF:1,\na\n".to_vec(),
            ),
            _ => None,
        })
        .await;
        let ask = |name: &str, film: bool| {
            let from = source(format!("{base}/{name}"));
            async move { run(&from, &place(), film, &Stop::default(), &|_| {}).await }
        };
        assert_eq!(ask("page", false).await, Err(NOT_VIDEO.into()));
        assert_eq!(ask("drm.m3u8", false).await, Err(LOCKED.into()));
        assert_eq!(ask("gone.m3u8", true).await, Err(OFFLINE.into()));
    }
}

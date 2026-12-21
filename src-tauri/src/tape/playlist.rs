//! Reads the HLS playlists channels and some video sources answer with.

use url::Url;

#[derive(Debug, Clone, PartialEq)]
pub struct Variant {
    pub url: String,
    pub bandwidth: u64,
    pub height: u32,
    /// The sound, when it comes as a stream of its own.
    pub audio: Option<String>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Part {
    pub url: String,
    /// Start and length inside `url`, when a part is a piece of a bigger file.
    pub range: Option<(u64, u64)>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Key {
    pub url: String,
    pub iv: Option<[u8; 16]>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Segment {
    pub sequence: u64,
    pub seconds: f64,
    pub part: Part,
    pub key: Option<Key>,
    /// The header fragmented MP4 needs before its first segment.
    pub map: Option<Part>,
    pub break_before: bool,
}

#[derive(Debug, Default, Clone, PartialEq)]
pub struct Media {
    pub target: f64,
    pub segments: Vec<Segment>,
    pub ended: bool,
    /// Copy protected, which nothing here can open.
    pub locked: bool,
}

#[derive(Debug, PartialEq)]
pub enum Playlist {
    Master(Vec<Variant>),
    Media(Media),
}

pub fn looks_like_one(head: &[u8]) -> bool {
    let text = String::from_utf8_lossy(&head[..head.len().min(64)]);
    text.trim_start_matches('\u{feff}')
        .trim_start()
        .starts_with("#EXTM3U")
}

/// NAME=value,NAME="a, b" of one tag.
fn attributes(text: &str) -> Vec<(String, String)> {
    let mut out = Vec::new();
    let mut rest = text;
    while let Some(eq) = rest.find('=') {
        let name = rest[..eq].trim_matches([',', ' ']).to_ascii_uppercase();
        rest = &rest[eq + 1..];
        let value;
        if let Some(quoted) = rest.strip_prefix('"') {
            let end = quoted.find('"').unwrap_or(quoted.len());
            value = quoted[..end].to_string();
            rest = quoted.get(end + 1..).unwrap_or("");
        } else {
            let end = rest.find(',').unwrap_or(rest.len());
            value = rest[..end].trim().to_string();
            rest = rest.get(end..).unwrap_or("");
        }
        out.push((name, value));
    }
    out
}

fn attribute<'a>(all: &'a [(String, String)], name: &str) -> Option<&'a str> {
    all.iter()
        .find(|(n, _)| n == name)
        .map(|(_, v)| v.as_str())
}

/// "length@start", where a missing start means right after the last one.
fn byte_range(text: &str, after: u64) -> Option<(u64, u64)> {
    let (length, start) = match text.trim().split_once('@') {
        Some((l, s)) => (l, s.trim().parse().ok()?),
        None => (text.trim(), after),
    };
    Some((start, length.trim().parse().ok()?))
}

fn initialisation_vector(text: &str) -> Option<[u8; 16]> {
    let hex = text
        .strip_prefix("0x")
        .or_else(|| text.strip_prefix("0X"))?;
    let value = u128::from_str_radix(hex, 16).ok()?;
    Some(value.to_be_bytes())
}

pub fn parse(text: &str, base: &str) -> Result<Playlist, String> {
    let base = Url::parse(base).map_err(|e| format!("playlist address: {e}"))?;
    let join = |uri: &str| {
        base.join(uri.trim())
            .map(|u| u.to_string())
            .unwrap_or_else(|_| uri.trim().to_string())
    };
    if text.contains("#EXT-X-STREAM-INF") {
        return Ok(Playlist::Master(master(text, &join)));
    }
    Ok(Playlist::Media(media(text, &join)))
}

fn master(text: &str, join: &dyn Fn(&str) -> String) -> Vec<Variant> {
    // Group, address, and whether the station marks it as the one to start with.
    let mut sounds: Vec<(String, Option<String>, bool)> = Vec::new();
    for line in text.lines() {
        if let Some(rest) = line.trim().strip_prefix("#EXT-X-MEDIA:") {
            let a = attributes(rest);
            if attribute(&a, "TYPE") == Some("AUDIO") {
                sounds.push((
                    attribute(&a, "GROUP-ID").unwrap_or("").to_string(),
                    attribute(&a, "URI").map(join),
                    attribute(&a, "DEFAULT") == Some("YES"),
                ));
            }
        }
    }
    let sound_of = |group: &str| -> Option<String> {
        let of_group = || sounds.iter().filter(|(g, _, _)| g == group);
        of_group()
            .find(|(_, _, default)| *default)
            .or_else(|| of_group().next())
            .and_then(|(_, url, _)| url.clone())
    };
    let mut out = Vec::new();
    let mut waiting: Option<Vec<(String, String)>> = None;
    for line in text.lines().map(str::trim).filter(|l| !l.is_empty()) {
        if let Some(rest) = line.strip_prefix("#EXT-X-STREAM-INF:") {
            waiting = Some(attributes(rest));
        } else if !line.starts_with('#') {
            let Some(a) = waiting.take() else { continue };
            out.push(Variant {
                url: join(line),
                bandwidth: attribute(&a, "BANDWIDTH")
                    .and_then(|b| b.parse().ok())
                    .unwrap_or(0),
                height: attribute(&a, "RESOLUTION")
                    .and_then(|r| r.split_once(['x', 'X']))
                    .and_then(|(_, h)| h.parse().ok())
                    .unwrap_or(0),
                audio: attribute(&a, "AUDIO").and_then(sound_of),
            });
        }
    }
    out
}

fn media(text: &str, join: &dyn Fn(&str) -> String) -> Media {
    let mut out = Media::default();
    let mut sequence = 0u64;
    let mut seconds = 0.0;
    let mut range: Option<String> = None;
    let mut after = 0u64;
    let mut key: Option<Key> = None;
    let mut map: Option<Part> = None;
    let mut broken = false;
    for line in text.lines().map(str::trim).filter(|l| !l.is_empty()) {
        if let Some(v) = line.strip_prefix("#EXT-X-TARGETDURATION:") {
            out.target = v.trim().parse().unwrap_or(0.0);
        } else if let Some(v) = line.strip_prefix("#EXT-X-MEDIA-SEQUENCE:") {
            sequence = v.trim().parse().unwrap_or(0);
        } else if let Some(v) = line.strip_prefix("#EXTINF:") {
            seconds = v
                .split(',')
                .next()
                .and_then(|n| n.trim().parse().ok())
                .unwrap_or(0.0);
        } else if let Some(v) = line.strip_prefix("#EXT-X-BYTERANGE:") {
            range = Some(v.to_string());
        } else if let Some(v) = line.strip_prefix("#EXT-X-KEY:") {
            let a = attributes(v);
            key = match attribute(&a, "METHOD") {
                None | Some("NONE") => None,
                Some("AES-128") => attribute(&a, "URI").map(|uri| Key {
                    url: join(uri),
                    iv: attribute(&a, "IV").and_then(initialisation_vector),
                }),
                Some(_) => {
                    out.locked = true;
                    None
                }
            };
        } else if let Some(v) = line.strip_prefix("#EXT-X-MAP:") {
            let a = attributes(v);
            map = attribute(&a, "URI").map(|uri| Part {
                url: join(uri),
                range: attribute(&a, "BYTERANGE").and_then(|r| byte_range(r, 0)),
            });
        } else if line == "#EXT-X-DISCONTINUITY" {
            broken = true;
        } else if line == "#EXT-X-ENDLIST" {
            out.ended = true;
        } else if !line.starts_with('#') {
            let place = range.take().and_then(|r| byte_range(&r, after));
            if let Some((start, length)) = place {
                after = start + length;
            }
            out.segments.push(Segment {
                sequence,
                seconds,
                part: Part {
                    url: join(line),
                    range: place,
                },
                key: key.clone(),
                map: map.clone(),
                break_before: broken,
            });
            sequence += 1;
            broken = false;
            seconds = 0.0;
        }
    }
    out
}

/// The best picture a Full HD stick can play: up to 1080 lines, then the most bits.
pub fn best(variants: &[Variant]) -> Option<&Variant> {
    let fits = |v: &&Variant| v.height <= 1080;
    variants
        .iter()
        .filter(fits)
        .max_by_key(|v| (v.height, v.bandwidth))
        .or_else(|| variants.iter().min_by_key(|v| v.height))
}

#[cfg(test)]
mod tests {
    use super::*;

    const BASE: &str = "https://tv.example/live/one/index.m3u8?token=1";

    #[test]
    fn knows_a_playlist_from_a_stream() {
        assert!(looks_like_one(b"#EXTM3U\n#EXT-X-VERSION:3"));
        assert!(looks_like_one("\u{feff}\r\n#EXTM3U\n".as_bytes()));
        assert!(!looks_like_one(&[0x47, 0x40, 0x00, 0x10]));
        assert!(!looks_like_one(b""));
    }

    #[test]
    fn picks_the_best_picture_that_plays_with_its_sound() {
        let text = "#EXTM3U\n\
            #EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID=\"a\",NAME=\"Other, quiet\",DEFAULT=NO,URI=\"quiet.m3u8\"\n\
            #EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID=\"a\",NAME=\"Main\",DEFAULT=YES,URI=\"main.m3u8\"\n\
            #EXT-X-STREAM-INF:BANDWIDTH=9000000,RESOLUTION=3840x2160,AUDIO=\"a\"\nuhd.m3u8\n\
            #EXT-X-STREAM-INF:BANDWIDTH=3000000,RESOLUTION=1920x1080,CODECS=\"avc1,mp4a\",AUDIO=\"a\"\n../hd.m3u8\n\
            #EXT-X-STREAM-INF:BANDWIDTH=1000000,RESOLUTION=640x360\nlow.m3u8\n";
        let Playlist::Master(all) = parse(text, BASE).unwrap() else {
            panic!("not a master")
        };
        assert_eq!(all.len(), 3);
        let one = best(&all).unwrap();
        assert_eq!(one.url, "https://tv.example/live/hd.m3u8");
        assert_eq!(
            one.audio.as_deref(),
            Some("https://tv.example/live/one/main.m3u8")
        );
        assert_eq!(all[2].audio, None);
    }

    #[test]
    fn plays_the_smallest_when_everything_is_too_big() {
        let v = |height: u32| Variant {
            url: height.to_string(),
            bandwidth: 1,
            height,
            audio: None,
        };
        assert_eq!(best(&[v(4320), v(2160)]).unwrap().height, 2160);
        assert_eq!(best(&[]), None);
    }

    #[test]
    fn reads_a_live_list() {
        let text = "#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXT-X-MEDIA-SEQUENCE:41\n\
            #EXT-X-KEY:METHOD=AES-128,URI=\"k?a=1,2\",IV=0x0000000000000000000000000000002A\n\
            #EXTINF:5.96,title, with comma\nseg41.ts\n\
            #EXT-X-DISCONTINUITY\n#EXT-X-KEY:METHOD=NONE\n#EXTINF:4,\nhttps://cdn.example/seg42.ts\n";
        let Playlist::Media(m) = parse(text, BASE).unwrap() else {
            panic!("not media")
        };
        assert_eq!(m.target, 6.0);
        assert!(!m.ended && !m.locked);
        assert_eq!(m.segments[0].sequence, 41);
        assert_eq!(m.segments[0].seconds, 5.96);
        let key = m.segments[0].key.as_ref().unwrap();
        assert_eq!(key.url, "https://tv.example/live/one/k?a=1,2");
        assert_eq!(key.iv.unwrap()[15], 42);
        assert!(m.segments[1].break_before && m.segments[1].key.is_none());
        assert_eq!(m.segments[1].part.url, "https://cdn.example/seg42.ts");
    }

    #[test]
    fn reads_pieces_of_one_file_and_their_header() {
        let text = "#EXTM3U\n#EXT-X-TARGETDURATION:4\n#EXT-X-MAP:URI=\"all.mp4\",BYTERANGE=\"700@0\"\n\
            #EXTINF:4,\n#EXT-X-BYTERANGE:1000@700\nall.mp4\n#EXTINF:4,\n#EXT-X-BYTERANGE:500\nall.mp4\n#EXT-X-ENDLIST\n";
        let Playlist::Media(m) = parse(text, BASE).unwrap() else {
            panic!("not media")
        };
        assert!(m.ended);
        assert_eq!(
            m.segments[0].map.as_ref().unwrap().range,
            Some((0, 700))
        );
        assert_eq!(m.segments[0].part.range, Some((700, 1000)));
        assert_eq!(m.segments[1].part.range, Some((1700, 500)));
    }

    #[test]
    fn says_when_it_is_copy_protected() {
        let text = "#EXTM3U\n#EXT-X-KEY:METHOD=SAMPLE-AES,URI=\"skd://x\"\n#EXTINF:4,\na.ts\n";
        let Playlist::Media(m) = parse(text, BASE).unwrap() else {
            panic!("not media")
        };
        assert!(m.locked);
    }
}

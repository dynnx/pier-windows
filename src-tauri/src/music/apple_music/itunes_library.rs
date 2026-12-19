//! The parts of reading iTunes that need no iTunes: its library file, its ids and its states. They
//! come out in the shape `Library::parse` takes from the Music app on a Mac.
use super::follow::Reading;
use quick_xml::events::Event;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::time::Duration;

#[derive(Debug, Clone, Default, PartialEq)]
pub struct Entry {
    pub id: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub album_artist: String,
    pub seconds: f64,
    pub added: f64,
    pub favorite: bool,
    pub disc: i32,
    pub number: i32,
    pub year: i32,
}

#[derive(Debug, Clone, Default, PartialEq)]
pub struct List {
    pub id: String,
    pub name: String,
    pub songs: Vec<String>,
}

#[derive(Default)]
pub struct Tally(u32);

impl Tally {
    pub fn skip(&mut self) {
        self.0 += 1;
    }

    pub fn report(&self) {
        if self.0 > 0 {
            crate::music::trace::log(format!("itunes: {} unreadable songs skipped", self.0));
        }
    }
}

/// iTunes hands a 64 bit id out as two halves and writes it as sixteen digits.
pub fn join_id(high: i32, low: i32) -> String {
    format!("{:08X}{:08X}", high as u32, low as u32)
}

pub fn split_id(id: &str) -> Option<(i32, i32)> {
    if id.is_empty() || id.len() > 16 {
        return None;
    }
    let value = u64::from_str_radix(id, 16).ok()?;
    Some(((value >> 32) as u32 as i32, value as u32 as i32))
}

/// Automation dates are days since 30 December 1899.
pub fn automation_date_ms(days: f64) -> f64 {
    if days > 25_569.0 {
        ((days - 25_569.0) * 86_400_000.0).round()
    } else {
        0.0
    }
}

/// iTunes has no state for paused: it is stopped, with a song still on.
pub fn reading(state: i32, track: Option<(String, f64, f64)>) -> Reading {
    let name = match (state, &track) {
        (_, None) => "stopped",
        (0, Some(_)) => "paused",
        (2, _) => "fast forwarding",
        (3, _) => "rewinding",
        _ => "playing",
    };
    let (id, position, duration) = track.unwrap_or_default();
    Reading {
        state: name.to_string(),
        id,
        position,
        duration,
        code: 0,
    }
}

pub fn told(state: &str) -> Reading {
    Reading {
        state: state.to_string(),
        ..Reading::default()
    }
}

/// iTunes has no way to play one song and stop, so the end of it has to be caught closely or the
/// next song is heard.
pub fn pause_before_next(reading: &Reading) -> Duration {
    let left = reading.duration - reading.position;
    Duration::from_millis(match reading.state.as_str() {
        "playing" if left < 2.0 => 60,
        "playing" if left < 6.0 => 200,
        _ => 500,
    })
}

pub fn to_json(name: &str, songs: Vec<Entry>, lists: Vec<List>) -> String {
    let column = |pick: &dyn Fn(&Entry) -> Value| songs.iter().map(pick).collect::<Vec<_>>();
    let playlists: Vec<Value> = lists
        .iter()
        .map(|list| json!({ "id": list.id, "name": list.name, "tracks": list.songs }))
        .collect();
    json!({
        "name": name,
        "songs": {
            "ids": column(&|song| json!(song.id)),
            "titles": column(&|song| json!(song.title)),
            "artists": column(&|song| json!(song.artist)),
            "albums": column(&|song| json!(song.album)),
            "albumArtists": column(&|song| json!(song.album_artist)),
            "durations": column(&|song| json!(song.seconds)),
            "added": column(&|song| json!(song.added)),
            "favorites": column(&|song| json!(song.favorite)),
            "discs": column(&|song| json!(song.disc)),
            "numbers": column(&|song| json!(song.number)),
            "years": column(&|song| json!(song.year)),
            "kinds": [],
            "cloud": [],
        },
        "playlists": playlists,
    })
    .to_string()
}

#[derive(Debug, Default)]
enum Plist {
    #[default]
    Nothing,
    Text(String),
    Flag(bool),
    List(Vec<Plist>),
    Map(HashMap<String, Plist>),
}

impl Plist {
    fn get(&self, key: &str) -> &Plist {
        static NOTHING: Plist = Plist::Nothing;
        match self {
            Self::Map(map) => map.get(key).unwrap_or(&NOTHING),
            _ => &NOTHING,
        }
    }

    fn text(&self, key: &str) -> String {
        match self.get(key) {
            Self::Text(text) => text.clone(),
            _ => String::new(),
        }
    }

    fn number(&self, key: &str) -> f64 {
        self.text(key).parse().unwrap_or(0.0)
    }

    fn flag(&self, key: &str) -> bool {
        matches!(self.get(key), Self::Flag(true))
    }

    fn items(&self) -> &[Plist] {
        match self {
            Self::List(items) => items,
            _ => &[],
        }
    }
}

enum Open {
    Map(HashMap<String, Plist>, String),
    List(Vec<Plist>),
}

fn plist(bytes: &[u8]) -> Result<Plist, String> {
    let mut reader = quick_xml::Reader::from_reader(bytes);
    let mut open: Vec<Open> = Vec::new();
    let mut text = String::new();
    let mut root = Plist::Nothing;
    let mut place = |open: &mut Vec<Open>, value: Plist| match open.last_mut() {
        Some(Open::Map(map, key)) => {
            map.insert(std::mem::take(key), value);
        }
        Some(Open::List(list)) => list.push(value),
        None => root = value,
    };
    loop {
        match reader.read_event().map_err(|error| error.to_string())? {
            Event::Start(tag) => {
                text.clear();
                match tag.name().as_ref() {
                    b"dict" => open.push(Open::Map(HashMap::new(), String::new())),
                    b"array" => open.push(Open::List(Vec::new())),
                    _ => {}
                }
            }
            Event::Text(part) => text.push_str(&part.decode().map_err(|error| error.to_string())?),
            Event::CData(part) => {
                text.push_str(&part.decode().map_err(|error| error.to_string())?);
            }
            Event::GeneralRef(part) => {
                if let Some(character) =
                    part.resolve_char_ref().map_err(|error| error.to_string())?
                {
                    text.push(character);
                } else {
                    let name = part.decode().map_err(|error| error.to_string())?;
                    text.push_str(
                        quick_xml::escape::resolve_predefined_entity(&name).unwrap_or_default(),
                    );
                }
            }
            Event::End(tag) => match tag.name().as_ref() {
                b"key" => {
                    if let Some(Open::Map(_, key)) = open.last_mut() {
                        *key = std::mem::take(&mut text);
                    }
                }
                b"dict" | b"array" => {
                    let value = match open.pop() {
                        Some(Open::Map(map, _)) => Plist::Map(map),
                        Some(Open::List(list)) => Plist::List(list),
                        None => return Err("unbalanced".to_string()),
                    };
                    place(&mut open, value);
                }
                b"string" | b"integer" | b"real" | b"date" => {
                    place(&mut open, Plist::Text(std::mem::take(&mut text)));
                }
                b"data" => place(&mut open, Plist::Nothing),
                _ => {}
            },
            Event::Empty(tag) => match tag.name().as_ref() {
                b"true" => place(&mut open, Plist::Flag(true)),
                b"false" => place(&mut open, Plist::Flag(false)),
                b"dict" => place(&mut open, Plist::Map(HashMap::new())),
                b"array" => place(&mut open, Plist::List(Vec::new())),
                b"string" => place(&mut open, Plist::Text(String::new())),
                _ => {}
            },
            Event::Eof if open.is_empty() => return Ok(root),
            // iTunes was in the middle of writing it.
            Event::Eof => return Err("cut short".to_string()),
            _ => {}
        }
    }
}

const NOT_SONGS: [&str; 7] = [
    "Podcast",
    "Movie",
    "TV Show",
    "Music Video",
    "Has Video",
    "Audiobook",
    "Voice Memo",
];

fn date_ms(text: &str) -> f64 {
    let mut parts = text
        .trim_end_matches('Z')
        .split(['-', 'T', ':'])
        .map(|part| part.parse::<i64>().ok());
    let mut next = || parts.next().flatten();
    let (Some(year), Some(month), Some(day)) = (next(), next(), next()) else {
        return 0.0;
    };
    let clock = (0..3).fold(0, |total, _| total * 60 + next().unwrap_or(0));
    // Days since 1970, counting years from March so that leap days come last.
    let year = if month <= 2 { year - 1 } else { year };
    let day_of_year = (153 * ((month + 9) % 12) + 2) / 5 + day - 1;
    let days = year * 365 + year.div_euclid(4) - year.div_euclid(100) + year.div_euclid(400)
        + day_of_year
        - 719_468;
    ((days * 86_400 + clock) * 1000) as f64
}

fn xml_entry(track: &Plist) -> Option<Entry> {
    let id = track.text("Persistent ID");
    if id.is_empty() || NOT_SONGS.iter().any(|kind| track.flag(kind)) {
        return None;
    }
    Some(Entry {
        id,
        title: track.text("Name"),
        artist: track.text("Artist"),
        album: track.text("Album"),
        album_artist: track.text("Album Artist"),
        seconds: track.number("Total Time") / 1000.0,
        added: date_ms(&track.text("Date Added")),
        favorite: track.flag("Loved") || track.flag("Favorited"),
        disc: track.number("Disc Number") as i32,
        number: track.number("Track Number") as i32,
        year: track.number("Year") as i32,
    })
}

/// Nothing when there is no song in it.
pub fn from_xml(bytes: &[u8]) -> Result<Option<String>, String> {
    let file = plist(bytes)?;
    let Plist::Map(tracks) = file.get("Tracks") else {
        return Err("no tracks".to_string());
    };
    let mut ids = HashMap::new();
    let mut songs = Vec::new();
    for (number, track) in tracks {
        if let Some(song) = xml_entry(track) {
            ids.insert(number.clone(), song.id.clone());
            songs.push(song);
        }
    }
    if songs.is_empty() {
        return Ok(None);
    }
    songs.sort_by(|left, right| left.id.cmp(&right.id));
    let mut name = String::new();
    let mut lists = Vec::new();
    for playlist in file.get("Playlists").items() {
        if playlist.flag("Master") {
            name = playlist.text("Name");
            continue;
        }
        // The ones iTunes keeps itself carry a number of their own.
        if playlist.flag("Folder") || !matches!(playlist.get("Distinguished Kind"), Plist::Nothing)
        {
            continue;
        }
        lists.push(List {
            id: playlist.text("Playlist Persistent ID"),
            name: playlist.text("Name"),
            songs: playlist
                .get("Playlist Items")
                .items()
                .iter()
                .filter_map(|item| ids.get(&item.text("Track ID")).cloned())
                .collect(),
        });
    }
    Ok(Some(to_json(&name, songs, lists)))
}

#[cfg(test)]
mod tests {
    use super::super::library::Library;
    use super::*;

    const FILE: &str = r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple Computer//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
 <key>Major Version</key><integer>1</integer>
 <key>Tracks</key><dict>
  <key>101</key><dict>
   <key>Track ID</key><integer>101</integer><key>Name</key><string>Rock &#38; Roll &amp; More</string>
   <key>Artist</key><string>Björk</string><key>Album</key><string>One</string>
   <key>Total Time</key><integer>215500</integer><key>Track Number</key><integer>3</integer>
   <key>Date Added</key><date>2024-01-02T03:04:05Z</date><key>Loved</key><true/>
   <key>Persistent ID</key><string>00AB34CD56EF7890</string>
  </dict>
  <key>102</key><dict><key>Name</key><string>Talk</string><key>Podcast</key><true/>
   <key>Persistent ID</key><string>1111111111111111</string></dict>
 </dict>
 <key>Playlists</key><array>
  <dict><key>Name</key><string>Library</string><key>Master</key><true/></dict>
  <dict><key>Name</key><string>Music</string><key>Distinguished Kind</key><integer>4</integer></dict>
  <dict><key>Name</key><string>Mine</string><key>Playlist Persistent ID</key><string>2222222222222222</string>
   <key>Playlist Items</key><array><dict><key>Track ID</key><integer>101</integer></dict>
    <dict><key>Track ID</key><integer>102</integer></dict></array></dict>
 </array>
</dict></plist>"#;

    #[test]
    fn the_library_file_becomes_the_same_library_a_mac_reads() {
        let library = Library::parse(&from_xml(FILE.as_bytes()).unwrap().unwrap()).unwrap();
        assert_eq!(library.name, "Library");
        assert_eq!(library.songs.len(), 1);
        let song = library.song("00AB34CD56EF7890").unwrap();
        assert_eq!(song.title, "Rock & Roll & More");
        assert_eq!(song.artist, "Björk");
        assert_eq!((song.seconds, song.number, song.favorite), (215.5, 3, true));
        assert_eq!(song.added, 1_704_164_645_000);
        assert_eq!(library.playlists.len(), 1);
        assert_eq!(library.playlists[0].name, "Mine");
        assert_eq!(library.playlists[0].songs, ["00AB34CD56EF7890"]);
    }

    #[test]
    fn a_library_file_still_being_written_is_refused() {
        assert!(from_xml(&FILE.as_bytes()[..FILE.len() / 2]).is_err());
        assert!(from_xml(b"").is_err());
    }

    #[test]
    fn ids_survive_the_trip_through_two_halves() {
        for id in ["00AB34CD56EF7890", "FFFFFFFF80000001", "0000000000000001"] {
            let (high, low) = split_id(id).unwrap();
            assert_eq!(join_id(high, low), id);
        }
        assert_eq!(split_id("not an id"), None);
        assert_eq!(split_id(""), None);
        assert_eq!(split_id("00AB34CD56EF78901"), None);
    }

    #[test]
    fn a_song_left_on_while_nothing_plays_is_paused() {
        let song = Some(("A1".to_string(), 3.0, 100.0));
        assert_eq!(reading(0, song.clone()).state, "paused");
        assert_eq!(reading(1, song).state, "playing");
        assert_eq!(reading(0, None).state, "stopped");
    }

    #[test]
    fn automation_dates_start_before_the_twentieth_century() {
        assert_eq!(automation_date_ms(25_570.0), 86_400_000.0);
        assert_eq!(automation_date_ms(0.0), 0.0);
    }

    #[test]
    fn dates_in_the_library_file_are_universal_time() {
        assert_eq!(date_ms("1970-01-01T00:00:00Z"), 0.0);
        assert_eq!(date_ms("2024-02-29T12:00:00Z"), 1_709_208_000_000.0);
        assert_eq!(date_ms(""), 0.0);
    }

    #[test]
    fn an_emptied_library_is_told_apart_from_a_broken_one() {
        let empty = "<plist><dict><key>Tracks</key><dict/></dict></plist>";
        assert_eq!(from_xml(empty.as_bytes()), Ok(None));
    }

    #[test]
    fn the_end_of_a_song_is_watched_closely() {
        let song = |position| reading(1, Some(("A1".to_string(), position, 100.0)));
        assert_eq!(pause_before_next(&song(10.0)).as_millis(), 500);
        assert_eq!(pause_before_next(&song(95.0)).as_millis(), 200);
        assert_eq!(pause_before_next(&song(99.0)).as_millis(), 60);
        assert_eq!(pause_before_next(&told("busy")).as_millis(), 500);
    }
}

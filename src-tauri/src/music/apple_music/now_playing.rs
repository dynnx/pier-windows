//! What Windows knows about the song in the Apple Music app, and the parts of it that need sorting
//! out first.
use serde::Serialize;

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Playing {
    pub key: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    /// Left out while the song is the one the interface already has a cover for.
    pub artwork: Option<String>,
    pub playing: bool,
    pub position: f64,
    pub duration: f64,
    pub can_toggle: bool,
    pub can_next: bool,
    pub can_previous: bool,
    pub can_seek: bool,
    pub volume: Option<f64>,
}

impl Playing {
    pub fn song_key(&self) -> String {
        [&self.title, &self.artist, &self.album]
            .map(String::as_str)
            .join("\u{1f}")
    }
}

pub fn is_apple_music(owner: &str) -> bool {
    owner.starts_with("AppleInc.AppleMusic") || is_apple_music_program(owner)
}

pub fn is_apple_music_program(name: &str) -> bool {
    name.eq_ignore_ascii_case("AppleMusic.exe")
}

/// `Name_1.2.3.4_x64__publisher` belongs to the family `Name_publisher`.
pub fn package_family(full_name: &str) -> Option<String> {
    let (name, rest) = full_name.split_once('_')?;
    let publisher = rest.rsplit_once('_')?.1;
    (!name.is_empty() && !publisher.is_empty()).then(|| format!("{name}_{publisher}"))
}

/// The app puts the album behind the artist and leaves the album itself empty.
pub fn artist_and_album(artist: &str, album: &str) -> (String, String) {
    if album.is_empty() {
        if let Some((artist, album)) = artist.split_once(" \u{2014} ") {
            return (artist.trim().to_string(), album.trim().to_string());
        }
    }
    (artist.to_string(), album.to_string())
}

/// Windows counts in tenths of a microsecond from 1601.
pub fn seconds_since(updated: i64, now_unix: f64) -> f64 {
    if updated <= 0 {
        return 0.0;
    }
    (now_unix - (updated as f64 / 1e7 - 11_644_473_600.0)).max(0.0)
}

/// Players report their position now and then, so a playing song has moved on since.
pub fn position(reported: f64, duration: f64, playing: bool, since: f64) -> f64 {
    let now = if playing { reported + since } else { reported };
    if duration > 0.0 {
        now.min(duration)
    } else {
        reported
    }
}

pub fn picture_type(bytes: &[u8]) -> Option<&'static str> {
    match bytes {
        [0xFF, 0xD8, ..] => Some("image/jpeg"),
        [0x89, b'P', b'N', b'G', ..] => Some("image/png"),
        [b'B', b'M', ..] => Some("image/bmp"),
        [b'G', b'I', b'F', ..] => Some("image/gif"),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_album_behind_the_artist_is_taken_apart() {
        let split = |artist, album| {
            let (artist, album) = artist_and_album(artist, album);
            format!("{artist}|{album}")
        };
        assert_eq!(split("Björk \u{2014} Post", ""), "Björk|Post");
        assert_eq!(split("Björk", ""), "Björk|");
        assert_eq!(split("A \u{2014} B", "C"), "A \u{2014} B|C");
    }

    #[test]
    fn a_package_name_leads_to_its_family() {
        assert_eq!(
            package_family("AppleInc.AppleMusicWin_1.1.2.3_x64__nzyj5cx40ttqa").as_deref(),
            Some("AppleInc.AppleMusicWin_nzyj5cx40ttqa")
        );
        assert_eq!(package_family("nothing"), None);
        assert!(is_apple_music("AppleInc.AppleMusicWin_nzyj5cx40ttqa!App"));
        assert!(!is_apple_music("Spotify.exe"));
    }

    #[test]
    fn a_playing_song_moves_on_between_reports_but_never_past_its_end() {
        assert_eq!(position(10.0, 100.0, true, 5.0), 15.0);
        assert_eq!(position(10.0, 100.0, false, 5.0), 10.0);
        assert_eq!(position(98.0, 100.0, true, 5.0), 100.0);
        assert_eq!(position(0.0, 0.0, true, 5.0), 0.0);
        assert_eq!(seconds_since(0, 1_700_000_000.0), 0.0);
        assert_eq!(seconds_since(116_444_736_000_000_000, 3.0), 3.0);
    }
}

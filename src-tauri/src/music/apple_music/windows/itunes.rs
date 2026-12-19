//! What Pier asks of iTunes: the library, one song at a time, and what is playing now.
use super::super::follow::Reading;
use super::super::itunes_library::{self, Entry, List, Tally};
use super::com::{Fault, Object};
use super::worker::leaving;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

const SOURCE: u32 = 2;
const PLAYLISTS: u32 = 3;
const PLAYLIST: u32 = 4;
const TRACKS: u32 = 5;
const ARTWORKS: u32 = 6;
const ARTWORK: u32 = 7;
pub const WINDOW: u32 = 8;
const LIBRARY_PLAYLIST: u32 = 9;
const USER_PLAYLIST: u32 = 10;
/// Tracks come in classes of their own, told apart by their kind.
const TRACK: u32 = 100;

const PLAYING: i32 = 1;
const KIND_USER_PLAYLIST: i32 = 2;
const SPECIAL_MUSIC: i32 = 6;

fn check(given_up: &AtomicBool) -> Result<(), Fault> {
    if given_up.load(Ordering::SeqCst) || leaving() {
        Err(Fault::Closed)
    } else {
        Ok(())
    }
}

fn classed(track: Object) -> Result<Object, Fault> {
    let kind = track.number_of("Kind")?;
    Ok(track.reclass(TRACK + kind.max(0) as u32))
}

fn persistent_id(app: &Object, object: &Object) -> Result<String, Fault> {
    let half = |name| {
        app.get_with(name, vec![object.as_value()])
            .map(|value| i32::try_from(&value).unwrap_or(0))
    };
    Ok(itunes_library::join_id(
        half("ITObjectPersistentIDHigh")?,
        half("ITObjectPersistentIDLow")?,
    ))
}

fn library_tracks(app: &Object) -> Result<Object, Fault> {
    app.object("LibraryPlaylist", LIBRARY_PLAYLIST)?
        .and_then(|playlist| playlist.object("Tracks", TRACKS).transpose())
        .ok_or(Fault::Gone)?
}

fn find(app: &Object, id: &str) -> Result<Object, Fault> {
    let (high, low) = itunes_library::split_id(id).ok_or(Fault::Gone)?;
    let found = library_tracks(app)?
        .get_with("ItemByPersistentID", vec![high.into(), low.into()])
        .map_err(|fault| match fault {
            // An id nobody has is refused as a bad argument.
            Fault::Failed(_) => Fault::Gone,
            other => other,
        })?;
    super::com::object_in(&found, TRACK).ok_or(Fault::Gone)
}

pub fn play(app: &Object, song: &str, percent: u8) -> Result<u8, Fault> {
    let wanted = find(app, song)?;
    let before = app.number_of("SoundVolume")?.clamp(0, 100) as u8;
    if app.number_of("PlayerState")? == PLAYING {
        app.call("Pause", Vec::new())?;
    }
    app.set("SoundVolume", i32::from(percent))?;
    if let Err(fault) = wanted.call("Play", Vec::new()) {
        let _ = app.set("SoundVolume", i32::from(before));
        return Err(fault);
    }
    Ok(before)
}

pub fn control(app: &Object, verb: &str, value: u64) -> Result<(), Fault> {
    match verb {
        "pause" => app.call("Pause", Vec::new()),
        "resume" => app.call("Play", Vec::new()),
        "seek" => app.set(
            "PlayerPositionMS",
            i32::try_from(value).unwrap_or(i32::MAX),
        ),
        "volume" => app.set("SoundVolume", value.min(100) as i32),
        "stop" => {
            if app.number_of("PlayerState")? == PLAYING {
                app.call("Pause", Vec::new())?;
            }
            app.set("SoundVolume", value.min(100) as i32)
        }
        _ => Ok(()),
    }
}

pub fn reading(app: &Object) -> Result<Reading, Fault> {
    let state = app.number_of("PlayerState")?;
    let Some(track) = app.object("CurrentTrack", TRACK)? else {
        return Ok(itunes_library::reading(state, None));
    };
    let id = persistent_id(app, &track)?;
    let position = f64::from(app.number_of("PlayerPositionMS")?) / 1000.0;
    let duration = f64::from(track.number_of("Duration")?);
    Ok(itunes_library::reading(
        state,
        Some((id, position, duration)),
    ))
}

pub fn covers(app: &Object, given_up: &AtomicBool, arguments: &[String]) -> Result<(), Fault> {
    let Some((folder, wanted)) = arguments.split_first() else {
        return Ok(());
    };
    for cover in wanted.chunks_exact(3) {
        check(given_up)?;
        let file = Path::new(folder).join(&cover[2]);
        match save_cover(app, &cover[0], &file) {
            Err(fault @ (Fault::Closed | Fault::Busy)) => return Err(fault),
            // One song without a cover must not cost the others theirs.
            _ => continue,
        }
    }
    Ok(())
}

fn save_cover(app: &Object, song: &str, file: &Path) -> Result<(), Fault> {
    let artworks = find(app, song)?
        .object("Artwork", ARTWORKS)?
        .ok_or(Fault::Gone)?;
    if artworks.number_of("Count")? < 1 {
        return Ok(());
    }
    let artwork = artworks.item(1, ARTWORK)?.ok_or(Fault::Gone)?;
    artwork.call(
        "SaveArtworkToFile",
        vec![file.to_string_lossy().as_ref().into()],
    )
}

/// iTunes only keeps the library file up to date while "Share iTunes Library XML with other
/// applications" is on. One that fell behind the real library is worse than asking for every song.
const XML_LAG: Duration = Duration::from_secs(3600);

fn library_file(app: &Object) -> Result<Option<PathBuf>, Fault> {
    let path = PathBuf::from(app.text("LibraryXMLPath")?);
    let changed = |path: &Path| std::fs::metadata(path).and_then(|file| file.modified());
    let Ok(written) = changed(&path) else {
        return Ok(None);
    };
    let behind = path
        .parent()
        .and_then(|folder| changed(&folder.join("iTunes Library.itl")).ok())
        .and_then(|library| library.duration_since(written).ok())
        .is_some_and(|lag| lag > XML_LAG);
    Ok((!behind).then_some(path))
}

/// Nothing at all is what is left in iTunes once the Apple Music app has taken the library over.
pub fn library(app: &Object, given_up: &AtomicBool) -> Result<Option<String>, Fault> {
    if let Some(path) = library_file(app)? {
        let read = std::fs::read(&path)
            .map_err(|error| error.to_string())
            .and_then(|bytes| itunes_library::from_xml(&bytes));
        match read {
            Ok(library) => return Ok(library),
            Err(error) => {
                crate::music::trace::log(format!("itunes library file: {error}"));
            }
        }
    }
    let (songs, name) = songs(app, given_up)?;
    if songs.is_empty() {
        return Ok(None);
    }
    let by_number: HashMap<i32, String> = songs
        .iter()
        .map(|(number, song)| (*number, song.id.clone()))
        .collect();
    let lists = lists(app, given_up, &by_number)?;
    Ok(Some(itunes_library::to_json(
        &name,
        songs.into_iter().map(|(_, song)| song).collect(),
        lists,
    )))
}

fn playlists(app: &Object) -> Result<Object, Fault> {
    app.object("LibrarySource", SOURCE)?
        .and_then(|source| source.object("Playlists", PLAYLISTS).transpose())
        .ok_or(Fault::Gone)?
}

/// Every playlist a person made, and iTunes' own one for Music.
fn user_playlists(
    app: &Object,
    given_up: &AtomicBool,
) -> Result<Vec<(Object, i32)>, Fault> {
    let all = playlists(app)?;
    let mut found = Vec::new();
    for index in 1..=all.number_of("Count")? {
        check(given_up)?;
        let Some(playlist) = all.item(index, PLAYLIST)? else {
            continue;
        };
        if playlist.number_of("Kind")? == KIND_USER_PLAYLIST {
            let playlist = playlist.reclass(USER_PLAYLIST);
            let special = playlist.number_of("SpecialKind").unwrap_or(0);
            found.push((playlist, special));
        }
    }
    Ok(found)
}

fn songs(app: &Object, given_up: &AtomicBool) -> Result<(Vec<(i32, Entry)>, String), Fault> {
    let library = app
        .object("LibraryPlaylist", LIBRARY_PLAYLIST)?
        .ok_or(Fault::Gone)?;
    let name = library.text("Name")?;
    let music = user_playlists(app, given_up)?
        .into_iter()
        .find(|(_, special)| *special == SPECIAL_MUSIC)
        .and_then(|(playlist, _)| playlist.object("Tracks", TRACKS).ok().flatten());
    let tracks = match music {
        Some(tracks) => tracks,
        None => library.object("Tracks", TRACKS)?.ok_or(Fault::Gone)?,
    };
    let mut songs = Vec::new();
    let mut tally = Tally::default();
    for index in 1..=tracks.number_of("Count")? {
        check(given_up)?;
        match song(app, &tracks, index) {
            Ok(Some(found)) => songs.push(found),
            Ok(None) => {}
            Err(fault @ (Fault::Closed | Fault::Busy)) => return Err(fault),
            Err(_) => tally.skip(),
        }
    }
    tally.report();
    Ok((songs, name))
}

fn song(app: &Object, tracks: &Object, index: i32) -> Result<Option<(i32, Entry)>, Fault> {
    let Some(track) = tracks.item(index, TRACK)? else {
        return Ok(None);
    };
    let track = classed(track)?;
    // Only files and the songs of the online library have these; the rest are streams and discs.
    let video = track.number_of("VideoKind").unwrap_or(0);
    let podcast = track
        .get("Podcast")
        .ok()
        .and_then(|value| bool::try_from(&value).ok())
        .unwrap_or(false);
    if video != 0 || podcast {
        return Ok(None);
    }
    Ok(Some((
        track.number_of("TrackDatabaseID")?,
        Entry {
            id: persistent_id(app, &track)?,
            title: track.text("Name")?,
            artist: track.text("Artist")?,
            album: track.text("Album")?,
            album_artist: track.text("AlbumArtist")?,
            seconds: f64::from(track.number_of("Duration")?),
            added: itunes_library::automation_date_ms(track.date("DateAdded").unwrap_or(0.0)),
            favorite: false,
            disc: track.number_of("DiscNumber")?,
            number: track.number_of("TrackNumber")?,
            year: track.number_of("Year")?,
        },
    )))
}

fn lists(
    app: &Object,
    given_up: &AtomicBool,
    by_number: &HashMap<i32, String>,
) -> Result<Vec<List>, Fault> {
    let mut lists = Vec::new();
    for (playlist, special) in user_playlists(app, given_up)? {
        if special != 0 {
            continue;
        }
        let Some(tracks) = playlist.object("Tracks", TRACKS)? else {
            continue;
        };
        let mut songs = Vec::new();
        for index in 1..=tracks.number_of("Count")? {
            check(given_up)?;
            let number = tracks
                .item(index, TRACK)?
                .map(|track| track.number_of("TrackDatabaseID"))
                .transpose()?;
            songs.extend(number.and_then(|number| by_number.get(&number).cloned()));
        }
        lists.push(List {
            id: persistent_id(app, &playlist)?,
            name: playlist.text("Name")?,
            songs,
        });
    }
    Ok(lists)
}

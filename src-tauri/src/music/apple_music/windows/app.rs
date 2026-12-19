//! The Apple Music app from the Microsoft Store. It has no library to read and no way to start a
//! song, but like every player it tells Windows what it plays and listens to its media keys.
use super::super::now_playing::{self, Playing};
use super::FAILED;
use base64::Engine;
use std::time::{SystemTime, UNIX_EPOCH};
use windows::core::{w, Interface, PCWSTR, PWSTR};
use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSession as Session,
    GlobalSystemMediaTransportControlsSessionManager as Manager,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
};
use windows::Storage::Streams::DataReader;
use windows::Win32::Media::Audio::{
    eMultimedia, eRender, IAudioSessionControl2, IAudioSessionManager2, IMMDeviceEnumerator,
    ISimpleAudioVolume, MMDeviceEnumerator,
};
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED,
};
use windows::Win32::System::Registry::{
    RegCloseKey, RegEnumKeyExW, RegOpenKeyExW, HKEY, HKEY_CURRENT_USER, KEY_READ,
};

const PACKAGE: &str = "AppleInc.AppleMusicWin_";
const PACKAGES: PCWSTR = w!(
    "Software\\Classes\\Local Settings\\Software\\Microsoft\\Windows\\CurrentVersion\\AppModel\\Repository\\Packages"
);
const MOST_ARTWORK: u32 = 4 * 1024 * 1024;

fn package() -> Option<String> {
    let mut key = HKEY::default();
    unsafe { RegOpenKeyExW(HKEY_CURRENT_USER, PACKAGES, None, KEY_READ, &mut key) }
        .ok()
        .ok()?;
    let mut found = None;
    for index in 0.. {
        let mut name = [0u16; 256];
        let mut length = name.len() as u32;
        let read = unsafe {
            RegEnumKeyExW(
                key,
                index,
                Some(PWSTR(name.as_mut_ptr())),
                &mut length,
                None,
                None,
                None,
                None,
            )
        };
        if read.is_err() {
            break;
        }
        let name = String::from_utf16_lossy(&name[..length as usize]);
        if name.starts_with(PACKAGE) {
            found = now_playing::package_family(&name);
            break;
        }
    }
    let _ = unsafe { RegCloseKey(key) };
    found
}

pub fn installed() -> bool {
    package().is_some()
}

pub fn open() -> Result<(), String> {
    let family = package().ok_or_else(|| super::MISSING.to_string())?;
    std::process::Command::new("explorer.exe")
        .arg(format!("shell:AppsFolder\\{family}!App"))
        .spawn()
        .map(|_| ())
        .map_err(|_| FAILED.to_string())
}

fn ready() {
    let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
}

fn session() -> windows::core::Result<Option<Session>> {
    ready();
    let manager = Manager::RequestAsync()?.join()?;
    for session in manager.GetSessions()? {
        let owner = session.SourceAppUserModelId()?.to_string();
        if now_playing::is_apple_music(&owner) {
            return Ok(Some(session));
        }
    }
    Ok(None)
}

fn read(session: &Session, have: &str) -> windows::core::Result<Playing> {
    let media = session.TryGetMediaPropertiesAsync()?.join()?;
    let (artist, album) = now_playing::artist_and_album(
        &media.Artist()?.to_string(),
        &media.AlbumTitle()?.to_string(),
    );
    let info = session.GetPlaybackInfo()?;
    let can = info.Controls()?;
    let playing = info.PlaybackStatus()? == Status::Playing;
    let time = session.GetTimelineProperties()?;
    let start = time.StartTime()?.Duration;
    let seconds = |ticks: i64| (ticks - start).max(0) as f64 / 1e7;
    let duration = seconds(time.EndTime()?.Duration);
    let since = now_playing::seconds_since(
        time.LastUpdatedTime()?.UniversalTime,
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|time| time.as_secs_f64())
            .unwrap_or(0.0),
    );
    let mut view = Playing {
        title: media.Title()?.to_string(),
        artist,
        album,
        playing,
        position: now_playing::position(seconds(time.Position()?.Duration), duration, playing, since),
        duration,
        can_toggle: can.IsPlayPauseToggleEnabled()?
            || can.IsPlayEnabled()?
            || can.IsPauseEnabled()?,
        can_next: can.IsNextEnabled()?,
        can_previous: can.IsPreviousEnabled()?,
        can_seek: can.IsPlaybackPositionEnabled()? && duration > 0.0,
        ..Playing::default()
    };
    view.key = view.song_key();
    if view.key != have {
        view.artwork = artwork(&media).ok().flatten();
    }
    Ok(view)
}

fn artwork(
    media: &windows::Media::Control::GlobalSystemMediaTransportControlsSessionMediaProperties,
) -> windows::core::Result<Option<String>> {
    let stream = media.Thumbnail()?.OpenReadAsync()?.join()?;
    let size = stream.Size()?.min(u64::from(MOST_ARTWORK)) as u32;
    if size == 0 {
        return Ok(None);
    }
    let reader = DataReader::CreateDataReader(&stream)?;
    let read = reader.LoadAsync(size)?.join()?;
    let mut bytes = vec![0u8; read as usize];
    reader.ReadBytes(&mut bytes)?;
    Ok(now_playing::picture_type(&bytes).map(|kind| {
        format!(
            "data:{kind};base64,{}",
            base64::engine::general_purpose::STANDARD.encode(&bytes)
        )
    }))
}

/// Apple Music's own slider in the Windows mixer, which is the only volume it lets others set.
fn volumes() -> windows::core::Result<Vec<ISimpleAudioVolume>> {
    ready();
    let owners = super::processes(now_playing::is_apple_music_program);
    let mut found = Vec::new();
    if owners.is_empty() {
        return Ok(found);
    }
    unsafe {
        let devices: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
        let speakers = devices.GetDefaultAudioEndpoint(eRender, eMultimedia)?;
        let manager: IAudioSessionManager2 = speakers.Activate(CLSCTX_ALL, None)?;
        let sessions = manager.GetSessionEnumerator()?;
        for index in 0..sessions.GetCount()? {
            let session: IAudioSessionControl2 = sessions.GetSession(index)?.cast()?;
            if owners.contains(&session.GetProcessId().unwrap_or(0)) {
                found.push(session.cast()?);
            }
        }
    }
    Ok(found)
}

pub fn now(have: &str) -> Option<Playing> {
    let mut playing = read(&session().ok()??, have).ok()?;
    playing.volume = volumes()
        .ok()
        .and_then(|volumes| unsafe { volumes.first()?.GetMasterVolume() }.ok())
        .map(f64::from);
    Some(playing)
}

pub fn control(action: &str, value: f64) -> Result<(), String> {
    let failed = |_| FAILED.to_string();
    if action == "volume" {
        for volume in volumes().map_err(failed)? {
            unsafe { volume.SetMasterVolume(value.clamp(0.0, 1.0) as f32, std::ptr::null()) }
                .map_err(failed)?;
        }
        return Ok(());
    }
    let session = session()
        .map_err(failed)?
        .ok_or_else(|| FAILED.to_string())?;
    let asked = match action {
        "play" => session.TryPlayAsync(),
        "pause" => session.TryPauseAsync(),
        "next" => session.TrySkipNextAsync(),
        "previous" => session.TrySkipPreviousAsync(),
        "seek" => {
            let start = session
                .GetTimelineProperties()
                .and_then(|time| time.StartTime())
                .map(|time| time.Duration)
                .unwrap_or(0);
            session.TryChangePlaybackPositionAsync(start + (value.max(0.0) * 1e7) as i64)
        }
        _ => return Err(FAILED.to_string()),
    };
    match asked.and_then(|answer| answer.join()).map_err(failed)? {
        true => Ok(()),
        false => Err(FAILED.to_string()),
    }
}

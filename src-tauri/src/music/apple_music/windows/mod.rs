//! Apple Music on Windows. Its own app offers no way in, but iTunes does: the library and the
//! playback of the same account. This has the same surface as the Mac's `bridge`.
pub mod app;
mod com;
mod itunes;
mod worker;

use super::follow::Reading;
use com::{Fault, Object};
use std::path::{Path, PathBuf};
use std::sync::atomic::AtomicBool;
use std::sync::{mpsc, Arc};
use std::time::Duration;
use worker::Worker;

pub const MISSING: &str = "music.appleMusic.missing";
pub const APP_ONLY: &str = "music.appleMusic.appOnly";
pub const EMPTY: &str = "music.appleMusic.itunesEmpty";
pub const PERMISSION: &str = "music.appleMusic.permission";
pub const UNREACHABLE: &str = "music.appleMusic.unreachable";
pub const TIMEOUT: &str = "music.appleMusic.timeout";
pub const FAILED: &str = "music.appleMusic.failed";
pub const GONE: &str = "music.appleMusic.gone";
pub const NOT_CONNECTED: &str = "music.appleMusic.notConnected";
pub const WONT_START: &str = "music.appleMusic.wontStart";
pub const OUTSIDE: &str = "music.appleMusic.outside";

/// Without its library file, iTunes is asked for every song on its own.
const LIBRARY_LIMIT: Duration = Duration::from_secs(900);
/// Opening iTunes is part of this.
const PLAY_LIMIT: Duration = Duration::from_secs(45);
const CONTROL_LIMIT: Duration = Duration::from_secs(8);
const COVERS_LIMIT: Duration = Duration::from_secs(90);
/// Leaving Pier must not hang on iTunes.
const GOODBYE_LIMIT: Duration = Duration::from_millis(1500);

static PLAYER: Worker = Worker::new("itunes-player");
static READER: Worker = Worker::new("itunes-library");
static ARTIST: Worker = Worker::new("itunes-covers");

pub fn installed() -> bool {
    worker::program().is_some()
}

pub fn missing() -> &'static str {
    if app::installed() {
        APP_ONLY
    } else {
        MISSING
    }
}

pub async fn running() -> bool {
    tokio::task::spawn_blocking(worker::running)
        .await
        .unwrap_or(false)
}

fn explain(fault: Fault) -> String {
    match fault {
        Fault::Busy => TIMEOUT,
        Fault::Closed => UNREACHABLE,
        Fault::Gone => GONE,
        Fault::Failed(code) => {
            crate::music::trace::log(format!("itunes refused: {:08X}", code as u32));
            FAILED
        }
    }
    .to_string()
}

async fn ask<T: Send + 'static>(
    worker: &Worker,
    limit: Duration,
    launch: bool,
    work: impl FnOnce(&Object, &AtomicBool) -> Result<T, Fault> + Send + 'static,
) -> Result<T, String> {
    if !installed() {
        return Err(missing().to_string());
    }
    worker
        .ask(limit, launch, work)
        .await
        .map_err(str::to_string)?
        .map_err(explain)
}

pub async fn library() -> Result<String, String> {
    let library = ask(&READER, LIBRARY_LIMIT, true, itunes::library).await?;
    library.ok_or_else(|| EMPTY.to_string())
}

/// Starts one song and answers with the volume iTunes had before it.
pub async fn play(song: &str, _home: &str, percent: u8) -> Result<u8, String> {
    let song = song.to_string();
    ask(&PLAYER, PLAY_LIMIT, true, move |app, _| {
        itunes::play(app, &song, percent)
    })
    .await
}

pub async fn control(verb: &str, value: Option<u64>) -> Result<(), String> {
    let verb = verb.to_string();
    let sent = PLAYER
        .ask(CONTROL_LIMIT, false, move |app, _| {
            itunes::control(app, &verb, value.unwrap_or(0))
        })
        .await?;
    match sent {
        // There is nothing to pause in an iTunes that is closed.
        Ok(()) | Err(Fault::Closed) => Ok(()),
        Err(fault) => Err(explain(fault)),
    }
}

/// For shutdown. The thread ends with Pier, so this waits for iTunes to hear it.
pub fn control_detached(verb: &str, value: u64) {
    let verb = verb.to_string();
    let (sender, heard) = mpsc::channel();
    let sent = PLAYER.post(
        false,
        Arc::default(),
        move |app, _| itunes::control(app, &verb, value),
        move |_| {
            let _ = sender.send(());
        },
    );
    if sent.is_ok() {
        let _ = heard.recv_timeout(GOODBYE_LIMIT);
    }
}

pub async fn covers(arguments: &[String]) -> Result<(), String> {
    let arguments = arguments.to_vec();
    ask(&ARTIST, COVERS_LIMIT, false, move |app, given_up| {
        itunes::covers(app, given_up, &arguments)
    })
    .await
}

/// iTunes hands out covers of several megapixels; the interface never shows more than this.
pub async fn shrink(files: &[PathBuf]) -> bool {
    let files = files.to_vec();
    tokio::task::spawn_blocking(move || files.iter().all(|file| shrink_one(file).is_some()))
        .await
        .unwrap_or(false)
}

fn shrink_one(file: &Path) -> Option<()> {
    let picture = image::load_from_memory(&std::fs::read(file).ok()?).ok()?;
    let picture = if picture.width().max(picture.height()) > 600 {
        picture.thumbnail(600, 600)
    } else {
        picture
    };
    let mut jpeg = Vec::new();
    picture
        .to_rgb8()
        .write_with_encoder(image::codecs::jpeg::JpegEncoder::new_with_quality(
            &mut jpeg, 80,
        ))
        .ok()?;
    std::fs::write(file, jpeg).ok()
}

pub struct Watch {
    wait: Duration,
    over: bool,
}

pub fn watch() -> Result<Watch, String> {
    Ok(Watch {
        wait: Duration::ZERO,
        over: false,
    })
}

impl Watch {
    pub async fn next(&mut self) -> Option<Reading> {
        if self.over {
            return None;
        }
        tokio::time::sleep(self.wait).await;
        let read = PLAYER
            .ask(CONTROL_LIMIT, false, |app, _| itunes::reading(app))
            .await;
        let reading = match read {
            Ok(Ok(reading)) => reading,
            Ok(Err(Fault::Closed)) => {
                self.over = true;
                super::itunes_library::told("closed")
            }
            _ => super::itunes_library::told("busy"),
        };
        self.wait = super::itunes_library::pause_before_next(&reading);
        Some(reading)
    }
}

/// Ids of the running programs whose file name fits.
pub(super) fn processes(fits: impl Fn(&str) -> bool) -> Vec<u32> {
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };
    let mut found = Vec::new();
    let Ok(snapshot) = (unsafe { CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) }) else {
        return found;
    };
    let mut entry = PROCESSENTRY32W {
        dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
        ..Default::default()
    };
    let mut more = unsafe { Process32FirstW(snapshot, &mut entry) }.is_ok();
    while more {
        let end = entry
            .szExeFile
            .iter()
            .position(|unit| *unit == 0)
            .unwrap_or(entry.szExeFile.len());
        if fits(&String::from_utf16_lossy(&entry.szExeFile[..end])) {
            found.push(entry.th32ProcessID);
        }
        more = unsafe { Process32NextW(snapshot, &mut entry) }.is_ok();
    }
    let _ = unsafe { CloseHandle(snapshot) };
    found
}

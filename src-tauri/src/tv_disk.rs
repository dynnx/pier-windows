//! Keeping things on a TV's own storage without hurting the TV.
//!
//! A stick has a few GB free and writes only 7 to 10 MB a second. A download
//! that takes all of that stops everything else, the picture included. So what
//! Pier saves is written slowly, put on the disk in small pieces, waits while a
//! video plays, and leaves a reserve free.

use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use serde::Serialize;

const MB: u64 = 1024 * 1024;

/// Bytes a second for everything being saved together.
const RATE: u64 = 4 * MB;
/// Written data goes to the disk this often, so it never piles up in memory and
/// then blocks every other app while Android empties it in one go.
pub const SYNC_EVERY: u64 = 2 * MB;

/// Never used for saving. The torrent player needs about 630 MB of the same
/// disk to stream at all, and Android misbehaves below 500.
const RESERVE_INSIDE: u64 = 800 * MB;
const RESERVE_USB: u64 = 64 * MB;

pub const FULL: &str = "storage-full";
pub const TOO_BIG: &str = "file-too-big";

/// Storage someone can take out again, as Android names it: /storage/1A2B-3C4D.
pub fn is_removable(path: &Path) -> bool {
    path.to_str()
        .and_then(|p| p.strip_prefix("/storage/"))
        .is_some_and(|rest| !rest.starts_with("emulated") && !rest.starts_with("self"))
}

fn reserve(path: &Path) -> u64 {
    if is_removable(path) {
        RESERVE_USB
    } else {
        RESERVE_INSIDE
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Room {
    pub free: u64,
    pub total: u64,
    /// What may still be saved: the free space less the reserve.
    pub usable: u64,
    pub removable: bool,
    /// The biggest file this storage takes, when it has such a limit.
    pub largest: Option<u64>,
}

/// FAT32, which most USB sticks come with, holds no file of 4 GB or more.
const FAT32_LARGEST: u64 = 4 * 1024 * MB - 1;

fn is_fat(mounts: &str, path: &Path) -> bool {
    let Some(id) = path
        .to_str()
        .filter(|_| is_removable(path))
        .and_then(|p| p.split('/').nth(2))
    else {
        return false;
    };
    mounts.lines().any(|line| {
        let mut words = line.split_whitespace().skip(1);
        let (at, kind) = (words.next(), words.next());
        at.is_some_and(|a| a.rsplit('/').next() == Some(id)) && kind == Some("vfat")
    })
}

fn room_from(free: u64, total: u64, path: &Path) -> Room {
    Room {
        free,
        total,
        usable: free.saturating_sub(reserve(path)),
        removable: is_removable(path),
        largest: None,
    }
}

/// The folder may not exist yet, so the nearest one that does answers for it.
/// A stick that was pulled out has no room, though the folder above it is there.
pub fn room(path: &Path) -> Option<Room> {
    if is_removable(path) && !path.iter().take(3).collect::<std::path::PathBuf>().exists() {
        return None;
    }
    let mut at = Some(path);
    while let Some(dir) = at {
        if dir.exists() {
            let (free, total) = disk(dir)?;
            let mounts = std::fs::read_to_string("/proc/self/mounts").unwrap_or_default();
            return Some(Room {
                largest: is_fat(&mounts, path).then_some(FAT32_LARGEST),
                ..room_from(free, total, path)
            });
        }
        at = dir.parent();
    }
    None
}

#[cfg(unix)]
fn disk(dir: &Path) -> Option<(u64, u64)> {
    use std::os::unix::ffi::OsStrExt;
    let name = std::ffi::CString::new(dir.as_os_str().as_bytes()).ok()?;
    let mut value = std::mem::MaybeUninit::<libc::statvfs>::uninit();
    if unsafe { libc::statvfs(name.as_ptr(), value.as_mut_ptr()) } != 0 {
        return None;
    }
    let value = unsafe { value.assume_init() };
    let block = value.f_frsize as u64;
    Some((
        (value.f_bavail as u64).checked_mul(block)?,
        (value.f_blocks as u64).checked_mul(block)?,
    ))
}

#[cfg(not(unix))]
fn disk(_dir: &Path) -> Option<(u64, u64)> {
    None
}

/// Whether `more` bytes can still be saved there. Unknown counts as yes.
pub fn fits(path: &Path, more: u64) -> bool {
    room(path).is_none_or(|r| r.usable >= more)
}

/// Why a file of this size cannot be saved there, before any of it is fetched.
pub fn refuses(path: &Path, size: u64, more: u64) -> Option<&'static str> {
    let r = room(path)?;
    if r.largest.is_some_and(|most| size > most) {
        Some(TOO_BIG)
    } else if r.usable < more {
        Some(FULL)
    } else {
        None
    }
}

/// What a failed write means to the viewer.
pub fn write_problem(error: &std::io::Error) -> String {
    match error.raw_os_error() {
        Some(28) => FULL.into(),
        // EFBIG: a stick formatted as FAT32 holds no file over 4 GB.
        Some(27) => TOO_BIG.into(),
        _ => format!("write: {error}"),
    }
}

static HELD: AtomicBool = AtomicBool::new(false);

/// True while a video plays: the disk and the Wi-Fi belong to it.
pub fn held() -> bool {
    HELD.load(Ordering::Relaxed)
}

/// A bucket that fills at `RATE` and may go below zero: whoever took more than
/// was there waits until it is level again.
struct Bucket {
    level: f64,
    at: Instant,
}

impl Bucket {
    fn take(&mut self, bytes: u64, now: Instant) -> Duration {
        let rate = RATE as f64;
        let filled = now.saturating_duration_since(self.at).as_secs_f64() * rate;
        // A quarter second of unused allowance at most, so there are no bursts.
        self.level = (self.level + filled).min(rate / 4.0) - bytes as f64;
        self.at = now;
        if self.level >= 0.0 {
            Duration::ZERO
        } else {
            Duration::from_secs_f64(-self.level / rate)
        }
    }
}

fn bucket() -> &'static Mutex<Bucket> {
    static B: OnceLock<Mutex<Bucket>> = OnceLock::new();
    B.get_or_init(|| {
        Mutex::new(Bucket {
            level: 0.0,
            at: Instant::now(),
        })
    })
}

/// Counts bytes that are about to be written and says how long to wait first.
pub fn pace(bytes: u64) -> Duration {
    bucket()
        .lock()
        .map(|mut b| b.take(bytes, Instant::now()))
        .unwrap_or_default()
}

/// The page says when a video opens and when it is closed.
pub fn hold(on: bool) {
    HELD.store(on, Ordering::Relaxed);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tells_a_usb_stick_from_the_inside() {
        assert!(is_removable(Path::new(
            "/storage/1A2B-3C4D/Android/data/app.harbor/files"
        )));
        assert!(!is_removable(Path::new(
            "/storage/emulated/0/Android/data/app.harbor/files"
        )));
        assert!(!is_removable(Path::new("/data/user/0/app.harbor/files")));
    }

    #[test]
    fn a_stick_that_is_out_has_no_room() {
        assert_eq!(room(Path::new("/storage/0000-0000/Android/data/x")), None);
        assert!(room(&std::env::temp_dir().join("not-made-yet/deeper")).is_some());
    }

    #[test]
    fn keeps_a_reserve() {
        let inside = Path::new("/data/user/0/app.harbor");
        assert_eq!(room_from(5000 * MB, 8000 * MB, inside).usable, 4200 * MB);
        assert_eq!(room_from(300 * MB, 8000 * MB, inside).usable, 0);
        let usb = Path::new("/storage/1A2B-3C4D/x");
        assert_eq!(room_from(300 * MB, 8000 * MB, usb).usable, 236 * MB);
    }

    #[test]
    fn knows_a_stick_that_takes_no_big_files() {
        let mounts = "/dev/fuse /storage/1A2B-3C4D fuse rw 0 0\n\
            /dev/block/vold/public:8,1 /mnt/media_rw/1A2B-3C4D vfat rw 0 0\n\
            /dev/block/vold/public:8,2 /mnt/media_rw/9999-0000 exfat rw 0 0\n";
        assert!(is_fat(mounts, Path::new("/storage/1A2B-3C4D/Android/data")));
        assert!(!is_fat(mounts, Path::new("/storage/9999-0000/Android/data")));
        assert!(!is_fat(mounts, Path::new("/data/user/0")));
    }

    #[test]
    fn asks_the_nearest_folder_that_exists() {
        let dir = std::env::temp_dir().join("not-there-yet/deeper");
        let r = room(&dir).expect("temp dir has a disk");
        assert!(r.total > 0 && r.free <= r.total);
    }

    #[test]
    fn holds_the_rate() {
        let start = Instant::now();
        let mut b = Bucket {
            level: 0.0,
            at: start,
        };
        // Ten seconds worth at once has to wait ten seconds.
        let wait = b.take(RATE * 10, start);
        assert_eq!(wait.as_secs(), 10);
        // After that wait it is level, and the next second costs a second.
        let wait = b.take(RATE, start + wait);
        assert!((wait.as_secs_f64() - 1.0).abs() < 0.01);
        // A long pause does not save up more than a quarter second.
        let wait = b.take(RATE, start + Duration::from_secs(600));
        assert!((wait.as_secs_f64() - 0.75).abs() < 0.01);
    }
}

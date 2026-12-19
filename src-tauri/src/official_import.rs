//! Harbor Plus has its own app id, so the system gives it its own empty folders. On its very first
//! launch it starts from a copy of the official Harbor's data (settings, themes, profiles,
//! sign-ins, history), taken before the web view opens. The official app's files are only read.

use std::path::Path;
#[cfg(target_os = "macos")]
use std::path::PathBuf;

const PLUS: &str = "io.github.dynnx.harborplus";
/// The test build (feature `check`) has folders of its own, so checks never touch real ones.
const CHECK: &str = "io.github.dynnx.harborplus.check";
const OFFICIAL: &str = "app.harbor";
/// Logs, crash reports and half-finished work belong to the app that made them.
const LEFT_BEHIND: &[&str] = &[
    "crash-recovery",
    "game-preparation",
    "game-setup",
    "game-torrents",
    "harbor-mpv.log",
    "harbor-subs",
    "settings.json.before-subling",
    "update-recovery",
];

#[cfg(target_os = "macos")]
fn copy_tree(from: &Path, to: &Path, skip: &[&str]) -> std::io::Result<()> {
    std::fs::create_dir_all(to)?;
    for entry in std::fs::read_dir(from)? {
        let entry = entry?;
        let name = entry.file_name();
        let text = name.to_string_lossy();
        // SQLite builds its shared-memory file again from the log beside the database.
        if skip.contains(&text.as_ref()) || text.ends_with("-shm") {
            continue;
        }
        let kind = entry.file_type()?;
        if kind.is_dir() {
            copy_tree(&entry.path(), &to.join(&name), &[])?;
        } else if kind.is_file() {
            // A clone on APFS: instant, and no extra space.
            std::fs::copy(entry.path(), to.join(&name))?;
        }
    }
    Ok(())
}

#[cfg(target_os = "macos")]
/// Copies into a folder beside `to` and renames it, so a copy cut short is never taken for a whole one.
fn copy_whole(from: &Path, to: &Path, skip: &[&str]) -> std::io::Result<()> {
    let half = to.with_extension("importing");
    let _ = std::fs::remove_dir_all(&half);
    copy_tree(from, &half, skip)?;
    if let Some(parent) = to.parent() {
        std::fs::create_dir_all(parent)?;
    }
    std::fs::rename(&half, to)
}

#[cfg(target_os = "macos")]
fn import(library: &Path, plus: &str) -> std::io::Result<bool> {
    let data = |id: &str| -> PathBuf { library.join("Application Support").join(id) };
    let web = |id: &str| -> PathBuf { library.join("WebKit").join(id).join("WebsiteData") };
    if data(plus).exists() || web(plus).exists() || !data(OFFICIAL).is_dir() {
        return Ok(false);
    }
    if web(OFFICIAL).is_dir() {
        std::fs::create_dir_all(library.join("WebKit").join(plus))?;
        copy_whole(&web(OFFICIAL), &web(plus), &[])?;
    }
    // Last: this folder is what says the copy is done.
    copy_whole(&data(OFFICIAL), &data(plus), LEFT_BEHIND)?;
    Ok(true)
}

#[cfg(target_os = "macos")]
pub fn run(identifier: &str) {
    if identifier != PLUS && identifier != CHECK {
        return;
    }
    let Some(home) = std::env::var_os("HOME") else {
        return;
    };
    match import(&Path::new(&home).join("Library"), identifier) {
        Ok(true) => eprintln!("[harbor::import] started from the official Harbor's data"),
        Ok(false) => {}
        Err(error) => eprintln!("[harbor::import] failed: {error}"),
    }
}

#[cfg(windows)]
pub use on_windows::run;

/// Windows keeps the app's own files in Roaming and the web view's in Local, and refuses to share
/// some of them while the official app is open. So each part is remembered on its own in
/// `import-state.json`, and a part that could not be copied is tried again at the next start.
///
/// A second try never replaces what was made in Pier since: only the page can see that, so it has
/// to say at each start that nothing was (src/lib/official-import.ts).
#[cfg(any(windows, test))]
pub(crate) mod on_windows {
    use super::*;
    use serde::{Deserialize, Serialize};
    use std::io::{Error, ErrorKind, Result};
    use std::path::PathBuf;
    use std::time::{Duration, SystemTime};

    const WEB: &str = "EBWebView";
    /// Made again by the web view, and often most of its size. The lock files belong to one
    /// running program.
    const WEB_LEFT_BEHIND: &[&str] = &[
        "AutoLaunchProtocolsComponent",
        "BrowserMetrics",
        "Cache",
        "Code Cache",
        "component_crx_cache",
        "Crashpad",
        "DawnCache",
        "DawnGraphiteCache",
        "DawnWebGPUCache",
        "extensions_crx_cache",
        "GPUCache",
        "GraphiteDawnCache",
        "GrShaderCache",
        "LOCK",
        "lockfile",
        "ShaderCache",
    ];
    /// Profiles, themes and sign-ins are in these. A database with a missing file reads as broken,
    /// so each of them is copied whole or not at all.
    const DATABASES: &[&str] = &["IndexedDB", "Local Storage"];
    const TRIES: u32 = 3;
    const STATE: &str = "import-state.json";
    /// Written by the page itself, so its word that nothing changed covers these files.
    const PAGE_FILES: &[&str] = &["settings.json", "secrets.json", "user-data.json"];
    const COOKIES: &[&str] = &["Default/Network/Cookies", "Default/Cookies"];

    /// Copies one file. The tests put a file that is in use in its place.
    type Copy<'a> = &'a dyn Fn(&Path, &Path) -> Result<u64>;

    #[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
    #[serde(rename_all = "lowercase")]
    pub(super) enum Part {
        #[default]
        Waiting,
        Done,
        /// Pier has its own by now, or there is nothing left to copy.
        Settled,
    }

    #[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
    #[serde(default)]
    pub(super) struct State {
        settings: Part,
        /// Settings files that were in use, relative to the folder.
        left: Vec<PathBuf>,
        /// Profiles and sign-ins, with the rest of the web view's folder.
        profiles: Part,
        cookies: Part,
        /// The page has looked at what was there before the user did anything.
        seen: bool,
        /// Its latest word. Good for one start only.
        untouched: bool,
        /// The last try stopped because the official app had its files open.
        busy: bool,
        told: bool,
    }

    impl State {
        fn needs_page(&self) -> bool {
            self.settings == Part::Waiting || self.profiles == Part::Waiting
        }

        fn finished(&self) -> bool {
            !self.needs_page() && self.cookies != Part::Waiting && self.left.is_empty()
        }

        fn settle(&mut self) {
            if self.settings == Part::Waiting {
                self.settings = Part::Settled;
            }
            if self.profiles == Part::Waiting {
                self.profiles = Part::Settled;
                // Locked with the key of the folder that was not taken over.
                self.cookies = Part::Settled;
            }
        }

        pub(super) fn report(&mut self, untouched: bool) {
            self.seen = true;
            self.untouched = untouched;
            if !untouched {
                self.settle();
            }
        }

        pub(super) fn notice(&self) -> Option<&'static str> {
            if !self.busy || self.told || self.finished() {
                None
            } else if self.profiles == Part::Waiting {
                Some("profiles")
            } else {
                Some("rest")
            }
        }
    }

    fn read_state(folder: &Path) -> Result<Option<State>> {
        match std::fs::read(folder.join(STATE)) {
            Ok(text) => Ok(Some(serde_json::from_slice(&text)?)),
            Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
            Err(error) => Err(error),
        }
    }

    fn write_state(folder: &Path, state: &State) -> Result<()> {
        std::fs::create_dir_all(folder)?;
        let half = folder.join("import-state.writing");
        std::fs::write(&half, serde_json::to_vec(state)?)?;
        rename(&half, &folder.join(STATE))
    }

    fn is_one_of(name: &str, list: &[&str]) -> bool {
        list.iter().any(|item| item.eq_ignore_ascii_case(name))
    }

    /// ERROR_SHARING_VIOLATION and ERROR_LOCK_VIOLATION.
    fn in_use(error: &Error) -> bool {
        error.kind() == ErrorKind::WouldBlock || matches!(error.raw_os_error(), Some(32 | 33))
    }

    fn copy_tree(
        from: &Path,
        to: &Path,
        skip_here: &[&str],
        skip_anywhere: &[&str],
        whole: bool,
        copy: Copy,
        left: &mut Vec<PathBuf>,
    ) -> Result<()> {
        std::fs::create_dir_all(to)?;
        for entry in std::fs::read_dir(from)? {
            let entry = entry?;
            let name = entry.file_name();
            let text = name.to_string_lossy();
            if is_one_of(&text, skip_here)
                || is_one_of(&text, skip_anywhere)
                || text.ends_with("-shm")
            {
                continue;
            }
            let kind = entry.file_type()?;
            if kind.is_dir() {
                let whole = whole || is_one_of(&text, DATABASES);
                let to = to.join(&name);
                copy_tree(&entry.path(), &to, &[], skip_anywhere, whole, copy, left)?;
            } else if kind.is_file() {
                match copy(&entry.path(), &to.join(&name)) {
                    Err(error) if !whole && in_use(&error) => {
                        let _ = std::fs::remove_file(to.join(&name));
                        eprintln!("[harbor::import] {text} is in use, left for the next start");
                        left.push(entry.path());
                    }
                    result => {
                        result?;
                    }
                }
            }
        }
        Ok(())
    }

    /// Every database file with its size and time, to notice the official app writing meanwhile.
    fn databases(root: &Path, inside: bool, seen: &mut Vec<(String, u64, SystemTime)>) -> Result<()> {
        for entry in std::fs::read_dir(root)? {
            let entry = entry?;
            let name = entry.file_name();
            let text = name.to_string_lossy();
            let kind = entry.file_type()?;
            if kind.is_dir() && !is_one_of(&text, WEB_LEFT_BEHIND) {
                databases(&entry.path(), inside || is_one_of(&text, DATABASES), seen)?;
            } else if inside && kind.is_file() && !is_one_of(&text, WEB_LEFT_BEHIND) {
                let about = std::fs::metadata(entry.path())?;
                seen.push((
                    entry.path().to_string_lossy().into_owned(),
                    about.len(),
                    about.modified()?,
                ));
            }
        }
        seen.sort();
        Ok(())
    }

    /// A virus scanner may hold a new file for a moment, which stops the rename.
    fn rename(from: &Path, to: &Path) -> Result<()> {
        let mut tries = 0;
        loop {
            match std::fs::rename(from, to) {
                Err(_) if tries < 20 => {
                    tries += 1;
                    std::thread::sleep(Duration::from_millis(100));
                }
                result => return result,
            }
        }
    }

    /// The settings folder. `ours` may exist by now, made by a start that could not copy; then only
    /// the page's own files are replaced, and only if it said that nothing was changed.
    fn copy_settings(from: &Path, ours: &Path, copy: Copy) -> Result<Vec<PathBuf>> {
        let half = ours.with_extension("importing");
        let _ = std::fs::remove_dir_all(&half);
        let mut left = Vec::new();
        let done = copy_tree(from, &half, LEFT_BEHIND, &[], false, copy, &mut left).and_then(|()| {
            if ours.exists() {
                fill(&half, ours, PAGE_FILES)
            } else {
                rename(&half, ours)
            }
        });
        let _ = std::fs::remove_dir_all(&half);
        done.map(|()| {
            left.iter()
                .filter_map(|path| path.strip_prefix(from).ok().map(Path::to_path_buf))
                .collect()
        })
    }

    fn fill(from: &Path, to: &Path, replace: &[&str]) -> Result<()> {
        std::fs::create_dir_all(to)?;
        for entry in std::fs::read_dir(from)? {
            let entry = entry?;
            let (name, target) = (entry.file_name(), to.join(entry.file_name()));
            if entry.file_type()?.is_dir() {
                if !target.is_file() {
                    fill(&entry.path(), &target, &[])?;
                }
            } else if !target.exists() || is_one_of(&name.to_string_lossy(), replace) {
                rename(&entry.path(), &target)?;
            }
        }
        Ok(())
    }

    /// Tries the settings files that were in use again. One that Pier has made since stays.
    fn copy_left(from: &Path, ours: &Path, left: &mut Vec<PathBuf>, copy: Copy) -> bool {
        let mut busy = false;
        left.retain(|file| {
            let (source, target) = (from.join(file), ours.join(file));
            if target.exists() || !source.is_file() {
                return false;
            }
            let half = target.with_extension("importing");
            let done = (|| {
                if let Some(parent) = target.parent() {
                    std::fs::create_dir_all(parent)?;
                }
                copy(&source, &half)?;
                rename(&half, &target)
            })();
            if let Err(error) = &done {
                let _ = std::fs::remove_file(&half);
                busy |= in_use(error);
            }
            done.is_err()
        });
        busy
    }

    fn set_aside(web: &Path) -> PathBuf {
        web.with_extension("before-import")
    }

    /// Puts a finished copy in the place of the folder Pier made, which comes back if that fails.
    fn swap(half: &Path, web: &Path) -> Result<()> {
        if !web.exists() {
            return rename(half, web);
        }
        let old = set_aside(web);
        let _ = std::fs::remove_dir_all(&old);
        rename(web, &old)?;
        if let Err(error) = rename(half, web) {
            rename(&old, web)?;
            return Err(error);
        }
        let _ = std::fs::remove_dir_all(&old);
        Ok(())
    }

    /// Returns whether the cookies came along too.
    fn copy_web(from: &Path, to: &Path, copy: Copy) -> Result<bool> {
        let half = to.with_extension("importing");
        let mut tries = 0;
        let copied = loop {
            tries += 1;
            let _ = std::fs::remove_dir_all(&half);
            let attempt = (|| {
                let (mut before, mut after, mut left) = (Vec::new(), Vec::new(), Vec::new());
                databases(from, false, &mut before)?;
                copy_tree(from, &half, &[], WEB_LEFT_BEHIND, false, copy, &mut left)?;
                databases(from, false, &mut after)?;
                if before == after {
                    Ok(left)
                } else {
                    Err(Error::new(
                        ErrorKind::WouldBlock,
                        "the official app wrote to its data meanwhile",
                    ))
                }
            })();
            match attempt {
                Err(_) if tries < TRIES => std::thread::sleep(Duration::from_millis(500)),
                result => break result,
            }
        };
        let done = copied.and_then(|left| {
            let cookies = !left.iter().any(|path| {
                path.file_name()
                    .is_some_and(|name| name.to_string_lossy().starts_with("Cookies"))
            });
            if !cookies {
                // A database without its journal would read as broken.
                for file in COOKIES {
                    let _ = std::fs::remove_file(half.join(file));
                }
            }
            swap(&half, to).map(|()| cookies)
        });
        if done.is_err() {
            let _ = std::fs::remove_dir_all(&half);
        }
        done
    }

    /// The keys that cookies are locked with.
    fn cookie_keys(web: &Path) -> Option<[serde_json::Value; 2]> {
        let state: serde_json::Value =
            serde_json::from_slice(&std::fs::read(web.join("Local State")).ok()?).ok()?;
        let keys = state.get("os_crypt")?;
        Some(["encrypted_key", "app_bound_encrypted_key"].map(|name| keys[name].clone()))
    }

    /// Adds the official app's cookies for the sites Pier has none for, so a sign-in made in Pier
    /// is never replaced.
    fn add_cookies(from: &Path, web: &Path, copy: Copy) -> Result<Part> {
        let Some(file) = COOKIES.iter().find(|file| from.join(file).is_file()) else {
            return Ok(Part::Settled);
        };
        match (cookie_keys(from), cookie_keys(web)) {
            (Some(theirs), Some(ours)) if theirs == ours => {}
            _ => return Ok(Part::Settled),
        }
        let folder = web.with_extension("cookies");
        let _ = std::fs::remove_dir_all(&folder);
        std::fs::create_dir_all(&folder)?;
        let done = (|| {
            let theirs = folder.join("Cookies");
            copy(&from.join(file), &theirs)?;
            for end in ["-journal", "-wal"] {
                let beside = from.join(format!("{file}{end}"));
                if beside.is_file() {
                    copy(&beside, &folder.join(format!("Cookies{end}")))?;
                }
            }
            merge_cookies(&theirs, &web.join(file)).map_err(Error::other)
        })();
        let _ = std::fs::remove_dir_all(&folder);
        done
    }

    fn merge_cookies(theirs: &Path, ours: &Path) -> rusqlite::Result<Part> {
        use rusqlite::{Connection, OpenFlags};
        let columns = |db: &Connection| -> rusqlite::Result<Vec<String>> {
            let mut names = db
                .prepare("SELECT name FROM pragma_table_info('cookies')")?
                .query_map([], |row| row.get::<_, String>(0))?
                .collect::<rusqlite::Result<Vec<_>>>()?;
            names.sort();
            Ok(names)
        };
        let wanted = columns(&Connection::open(theirs)?)?;
        let db = Connection::open_with_flags(ours, OpenFlags::SQLITE_OPEN_READ_WRITE)?;
        if wanted.is_empty() || columns(&db)? != wanted {
            return Ok(Part::Settled);
        }
        let list = wanted
            .iter()
            .map(|name| format!("\"{name}\""))
            .collect::<Vec<_>>()
            .join(", ");
        db.execute("ATTACH ?1 AS theirs", [theirs.to_string_lossy()])?;
        db.execute(
            &format!(
                "INSERT OR IGNORE INTO main.cookies ({list}) SELECT {list} FROM theirs.cookies \
                 WHERE host_key NOT IN (SELECT host_key FROM main.cookies)"
            ),
            [],
        )?;
        Ok(Part::Done)
    }

    /// Runs before the web view opens. Returns what is remembered, or None if there was never
    /// anything to copy.
    pub(super) fn import(
        roaming: &Path,
        local: &Path,
        plus: &str,
        copy: Copy,
    ) -> Result<Option<State>> {
        let (official, ours) = (roaming.join(OFFICIAL), roaming.join(plus));
        let folder = local.join(plus);
        let (official_web, our_web) = (local.join(OFFICIAL).join(WEB), folder.join(WEB));
        let mut state = match read_state(&folder)? {
            Some(state) => state,
            None if ours.exists() || !official.is_dir() => return Ok(None),
            None => {
                let mut state = State::default();
                if our_web.exists() {
                    state.profiles = Part::Settled;
                    state.cookies = Part::Settled;
                }
                state
            }
        };
        let old = set_aside(&our_web);
        if old.exists() {
            if our_web.exists() {
                let _ = std::fs::remove_dir_all(&old);
            } else {
                // The last start ended in the middle of the swap.
                rename(&old, &our_web)?;
            }
        }
        if state.finished() {
            return Ok(Some(state));
        }
        let untouched = std::mem::take(&mut state.untouched);
        state.busy = false;
        if !official.is_dir() {
            state.settle();
            state.cookies = Part::Settled;
            state.left.clear();
        }
        // First, so that a start that ends early is known to be unfinished.
        write_state(&folder, &state)?;

        if state.profiles == Part::Waiting {
            if !official_web.is_dir() {
                state.profiles = Part::Settled;
                state.cookies = Part::Settled;
            } else if untouched || !our_web.exists() {
                match copy_web(&official_web, &our_web, copy) {
                    Ok(cookies) => {
                        state.profiles = Part::Done;
                        state.busy |= !cookies;
                        if cookies {
                            state.cookies = Part::Done;
                        }
                    }
                    Err(error) => {
                        eprintln!("[harbor::import] profiles and sign-ins not copied: {error}");
                        state.busy |= in_use(&error);
                    }
                }
                write_state(&folder, &state)?;
            }
        } else if state.cookies == Part::Waiting {
            match add_cookies(&official_web, &our_web, copy) {
                Ok(part) => state.cookies = part,
                Err(error) => {
                    eprintln!("[harbor::import] cookies not copied: {error}");
                    state.busy |= in_use(&error);
                }
            }
        }
        if state.settings == Part::Waiting {
            if untouched || !ours.exists() {
                match copy_settings(&official, &ours, copy) {
                    Ok(left) => {
                        state.settings = Part::Done;
                        state.busy |= !left.is_empty();
                        state.left = left;
                    }
                    Err(error) => {
                        eprintln!("[harbor::import] settings not copied: {error}");
                        state.busy |= in_use(&error);
                    }
                }
            }
        } else if !state.left.is_empty() {
            state.busy |= copy_left(&official, &ours, &mut state.left, copy);
        }
        write_state(&folder, &state)?;
        Ok(Some(state))
    }

    #[cfg(windows)]
    fn change(app: &tauri::AppHandle, edit: impl FnOnce(&mut State)) -> std::result::Result<(), String> {
        static ONE_AT_A_TIME: std::sync::Mutex<()> = std::sync::Mutex::new(());
        let _turn = ONE_AT_A_TIME.lock().unwrap_or_else(|stuck| stuck.into_inner());
        let folder = folder(app)?;
        let Some(mut state) = read_state(&folder).map_err(|error| error.to_string())? else {
            return Ok(());
        };
        let before = state.clone();
        edit(&mut state);
        if state == before {
            return Ok(());
        }
        write_state(&folder, &state).map_err(|error| error.to_string())
    }

    #[cfg(windows)]
    fn folder(app: &tauri::AppHandle) -> std::result::Result<PathBuf, String> {
        let local = std::env::var_os("LOCALAPPDATA").ok_or("no LOCALAPPDATA")?;
        Ok(Path::new(&local).join(&app.config().identifier))
    }

    #[cfg(windows)]
    #[derive(Serialize)]
    pub struct Status {
        watch: bool,
        seen: bool,
        notice: Option<&'static str>,
    }

    #[cfg(windows)]
    #[tauri::command]
    pub fn official_import_status(
        app: tauri::AppHandle,
    ) -> std::result::Result<Option<Status>, String> {
        let state = read_state(&folder(&app)?).map_err(|error| error.to_string())?;
        Ok(state.map(|state| Status {
            watch: state.needs_page(),
            seen: state.seen,
            notice: state.notice(),
        }))
    }

    /// The page says whether the user has made or changed anything in Pier.
    #[cfg(windows)]
    #[tauri::command]
    pub fn official_import_report(
        app: tauri::AppHandle,
        untouched: bool,
    ) -> std::result::Result<(), String> {
        change(&app, |state| state.report(untouched))
    }

    #[cfg(windows)]
    #[tauri::command]
    pub fn official_import_told(app: tauri::AppHandle) -> std::result::Result<(), String> {
        change(&app, |state| state.told = true)
    }

    /// False if another Pier is open: its files are in use, and it has done the import already.
    /// The mark stays for as long as this program runs.
    #[cfg(windows)]
    fn only_one(identifier: &str) -> bool {
        use windows::Win32::Foundation::{GetLastError, ERROR_ALREADY_EXISTS};
        let name = windows::core::HSTRING::from(format!(r"Local\{identifier}.running"));
        unsafe {
            windows::Win32::System::Threading::CreateMutexW(None, false, &name).is_ok()
                && GetLastError() != ERROR_ALREADY_EXISTS
        }
    }

    /// A second launch waits here for the first one's copy instead of starting its own.
    #[cfg(windows)]
    struct Turn(windows::Win32::Foundation::HANDLE);

    #[cfg(windows)]
    impl Turn {
        fn take(identifier: &str) -> Option<Self> {
            use windows::Win32::System::Threading::{CreateMutexW, WaitForSingleObject};
            let name = windows::core::HSTRING::from(format!(r"Local\{identifier}.first-start"));
            unsafe {
                let turn = CreateMutexW(None, false, &name).ok()?;
                WaitForSingleObject(turn, 120_000);
                Some(Self(turn))
            }
        }
    }

    #[cfg(windows)]
    impl Drop for Turn {
        fn drop(&mut self) {
            unsafe {
                let _ = windows::Win32::System::Threading::ReleaseMutex(self.0);
                let _ = windows::Win32::Foundation::CloseHandle(self.0);
            }
        }
    }

    #[cfg(windows)]
    pub fn run(identifier: &str) {
        if identifier != PLUS && identifier != CHECK {
            return;
        }
        let (Some(roaming), Some(local)) =
            (std::env::var_os("APPDATA"), std::env::var_os("LOCALAPPDATA"))
        else {
            return;
        };
        let _turn = Turn::take(identifier);
        if !only_one(identifier) {
            return;
        }
        let copy = |from: &Path, to: &Path| std::fs::copy(from, to);
        match import(Path::new(&roaming), Path::new(&local), identifier, &copy) {
            Ok(Some(state)) if state.finished() => {}
            Ok(Some(state)) => eprintln!("[harbor::import] unfinished: {state:?}"),
            Ok(None) => {}
            Err(error) => eprintln!("[harbor::import] failed: {error}"),
        }
    }

    #[cfg(test)]
    mod tests {
        use super::*;
        use std::cell::RefCell;

        fn pc(name: &str) -> (PathBuf, PathBuf) {
            let dir = std::env::temp_dir()
                .join(format!("harbor-import-win-{}-{name}", std::process::id()));
            let _ = std::fs::remove_dir_all(&dir);
            let (roaming, local) = (dir.join("Roaming"), dir.join("Local"));
            for (path, text) in [
                (roaming.join("app.harbor/settings.json"), "{}"),
                (roaming.join("app.harbor/fonts/a.ttf"), "f"),
                (roaming.join("app.harbor/update-recovery/x"), "x"),
                (local.join("app.harbor/EBWebView/Local State"), KEY),
                (local.join("app.harbor/EBWebView/lockfile"), ""),
                (local.join("app.harbor/EBWebView/Default/Cache/big"), "b"),
                (local.join("app.harbor/EBWebView/Default/Local Storage/leveldb/LOCK"), ""),
                (local.join("app.harbor/EBWebView/Default/Local Storage/leveldb/1.log"), "p"),
                (local.join("app.harbor/engine.json"), "{}"),
            ] {
                std::fs::create_dir_all(path.parent().unwrap()).unwrap();
                std::fs::write(path, text).unwrap();
            }
            (roaming, local)
        }

        const KEY: &str = r#"{"os_crypt":{"encrypted_key":"theirs"}}"#;
        const PROFILES: &str = "Default/Local Storage/leveldb/1.log";
        const COOKIE: &str = "Default/Network/Cookies";

        /// Copies like the real one, except for files whose path ends with one of `busy`.
        fn start(roaming: &Path, local: &Path, busy: &[&str]) -> State {
            let copy = |from: &Path, to: &Path| {
                if busy.iter().any(|end| from.ends_with(end)) {
                    return Err(Error::from_raw_os_error(32));
                }
                std::fs::copy(from, to)
            };
            import(roaming, local, PLUS, &copy).unwrap().unwrap()
        }

        fn page_says(local: &Path, untouched: bool) {
            let folder = local.join(PLUS);
            let mut state = read_state(&folder).unwrap().unwrap();
            state.report(untouched);
            write_state(&folder, &state).unwrap();
        }

        fn put(path: PathBuf, text: &str) {
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, text).unwrap();
        }

        fn read(path: PathBuf) -> String {
            std::fs::read_to_string(path).unwrap()
        }

        fn cookies(web: &Path, rows: &[(&str, &str)]) {
            let file = web.join(COOKIE);
            std::fs::create_dir_all(file.parent().unwrap()).unwrap();
            let _ = std::fs::remove_file(&file);
            let db = rusqlite::Connection::open(file).unwrap();
            db.execute("CREATE TABLE cookies (host_key TEXT, name TEXT, value TEXT)", [])
                .unwrap();
            for (host, value) in rows {
                db.execute("INSERT INTO cookies VALUES (?1, 'id', ?2)", [host, value])
                    .unwrap();
            }
        }

        fn cookie_rows(web: &Path) -> Vec<(String, String)> {
            rusqlite::Connection::open(web.join(COOKIE))
                .unwrap()
                .prepare("SELECT host_key, value FROM cookies ORDER BY host_key")
                .unwrap()
                .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))
                .unwrap()
                .map(|row| row.unwrap())
                .collect()
        }

        #[test]
        fn all_done_copies_once_without_caches_and_locks() {
            let (roaming, local) = pc("once");
            cookies(&local.join("app.harbor").join(WEB), &[("a", "1")]);
            let state = start(&roaming, &local, &[]);
            assert!(state.finished() && state.notice().is_none());
            assert_eq!(
                (state.settings, state.profiles, state.cookies),
                (Part::Done, Part::Done, Part::Done)
            );
            let data = roaming.join(PLUS);
            let web = local.join(PLUS).join(WEB);
            assert!(data.join("settings.json").is_file() && data.join("fonts/a.ttf").is_file());
            assert!(!data.join("update-recovery").exists());
            assert!(web.join(PROFILES).is_file() && web.join(COOKIE).is_file());
            assert!(!web.join("Default/Local Storage/leveldb/LOCK").exists());
            assert!(!web.join("lockfile").exists() && !web.join("Default/Cache").exists());
            assert!(!local.join(PLUS).join("engine.json").exists());
            assert!(!local.join(PLUS).join("EBWebView.importing").exists());
            assert!(local.join("app.harbor/EBWebView/Default/Cache/big").is_file());

            put(data.join("settings.json"), "mine");
            put(web.join(PROFILES), "mine");
            page_says(&local, true);
            let copied = RefCell::new(0);
            let copy = |_: &Path, _: &Path| {
                *copied.borrow_mut() += 1;
                Ok(0)
            };
            import(&roaming, &local, PLUS, &copy).unwrap();
            assert_eq!(*copied.borrow(), 0);
            assert_eq!(read(data.join("settings.json")), "mine");
            assert_eq!(read(web.join(PROFILES)), "mine");
        }

        #[test]
        fn busy_then_free_brings_the_profiles_over() {
            let (roaming, local) = pc("free");
            let web = local.join(PLUS).join(WEB);
            let state = start(&roaming, &local, &["1.log"]);
            assert_eq!((state.settings, state.profiles), (Part::Done, Part::Waiting));
            assert_eq!(state.notice(), Some("profiles"));
            assert!(!web.exists());

            // Pier opens with a web view folder of its own.
            put(web.join(PROFILES), "pier's empty one");
            // Without the page's word nothing of Pier's is replaced.
            assert_eq!(start(&roaming, &local, &[]).profiles, Part::Waiting);
            assert_eq!(read(web.join(PROFILES)), "pier's empty one");

            page_says(&local, true);
            // Still open: kept as it is, and tried again later.
            assert_eq!(start(&roaming, &local, &["1.log"]).profiles, Part::Waiting);
            assert_eq!(read(web.join(PROFILES)), "pier's empty one");

            page_says(&local, true);
            let state = start(&roaming, &local, &[]);
            assert!(state.finished() && state.notice().is_none());
            assert_eq!(state.profiles, Part::Done);
            assert_eq!(read(web.join(PROFILES)), "p");
            assert_eq!(read(web.join("Local State")), KEY);
            assert!(!set_aside(&web).exists());
            assert_eq!(read(local.join("app.harbor").join(WEB).join(PROFILES)), "p");
        }

        #[test]
        fn busy_then_a_profile_made_in_pier_stays() {
            let (roaming, local) = pc("mine");
            let web = local.join(PLUS).join(WEB);
            start(&roaming, &local, &["1.log"]);
            put(web.join(PROFILES), "my profile");
            page_says(&local, true);
            page_says(&local, false);
            for _ in 0..2 {
                let state = start(&roaming, &local, &[]);
                assert_eq!((state.profiles, state.cookies), (Part::Settled, Part::Settled));
                assert!(state.finished() && state.notice().is_none());
                assert_eq!(read(web.join(PROFILES)), "my profile");
            }
        }

        #[test]
        fn locked_cookies_wait_and_never_replace_a_sign_in() {
            let (roaming, local) = pc("cookies");
            let (theirs, web) = (
                local.join("app.harbor").join(WEB),
                local.join(PLUS).join(WEB),
            );
            cookies(&theirs, &[("a", "old"), ("b", "old")]);
            let state = start(&roaming, &local, &["Cookies"]);
            assert_eq!((state.profiles, state.cookies), (Part::Done, Part::Waiting));
            assert_eq!(state.notice(), Some("rest"));
            assert!(!web.join(COOKIE).exists());

            cookies(&web, &[("a", "mine")]);
            assert_eq!(start(&roaming, &local, &["Cookies"]).cookies, Part::Waiting);
            let state = start(&roaming, &local, &[]);
            assert!(state.finished());
            assert_eq!(state.cookies, Part::Done);
            assert_eq!(
                cookie_rows(&web),
                [("a".into(), "mine".into()), ("b".into(), "old".into())]
            );
        }

        #[test]
        fn a_settings_file_in_use_comes_later_unless_pier_made_its_own() {
            let (roaming, local) = pc("left");
            put(roaming.join("app.harbor/music/b.db"), "b");
            let ours = roaming.join(PLUS);
            let state = start(&roaming, &local, &["a.ttf", "b.db"]);
            assert!(state.settings == Part::Done && !state.finished());
            put(ours.join("music/b.db"), "mine");
            assert!(start(&roaming, &local, &[]).finished());
            assert_eq!(read(ours.join("fonts/a.ttf")), "f");
            assert_eq!(read(ours.join("music/b.db")), "mine");
        }

        #[test]
        fn settings_that_failed_never_replace_other_files_of_pier() {
            let (roaming, local) = pc("settings");
            let failing = |from: &Path, to: &Path| {
                if from.ends_with("settings.json") {
                    return Err(Error::other("disk full"));
                }
                std::fs::copy(from, to)
            };
            let state = import(&roaming, &local, PLUS, &failing).unwrap().unwrap();
            assert!(state.settings == Part::Waiting && state.notice().is_none());
            let ours = roaming.join(PLUS);
            put(ours.join("settings.json"), "pier's default");
            put(ours.join("fonts/a.ttf"), "mine");
            page_says(&local, true);
            assert!(start(&roaming, &local, &[]).finished());
            assert_eq!(read(ours.join("settings.json")), "{}");
            assert_eq!(read(ours.join("fonts/a.ttf")), "mine");
        }

        #[test]
        fn a_swap_cut_short_is_undone() {
            let (roaming, local) = pc("swap");
            let web = local.join(PLUS).join(WEB);
            start(&roaming, &local, &["1.log"]);
            put(set_aside(&web).join(PROFILES), "my profile");
            page_says(&local, false);
            start(&roaming, &local, &[]);
            assert_eq!(read(web.join(PROFILES)), "my profile");
        }

        #[test]
        fn no_official_app_is_fine() {
            let (roaming, local) = pc("none");
            std::fs::remove_dir_all(roaming.join("app.harbor")).unwrap();
            let copy = |from: &Path, to: &Path| std::fs::copy(from, to);
            assert_eq!(import(&roaming, &local, PLUS, &copy).unwrap(), None);
            assert!(!local.join(PLUS).exists());
        }
    }
}

#[cfg(all(test, target_os = "macos"))]
mod tests {
    use super::*;

    fn library(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("harbor-import-{}-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("Application Support/app.harbor/harbor-subs")).unwrap();
        std::fs::create_dir_all(dir.join("WebKit/app.harbor/WebsiteData/Default")).unwrap();
        std::fs::write(
            dir.join("Application Support/app.harbor/settings.json"),
            "{}",
        )
        .unwrap();
        std::fs::write(dir.join("WebKit/app.harbor/WebsiteData/Default/salt"), "s").unwrap();
        std::fs::write(
            dir.join("WebKit/app.harbor/WebsiteData/Default/a.sqlite3-shm"),
            "x",
        )
        .unwrap();
        std::fs::write(
            dir.join("WebKit/app.harbor/WebsiteData/Default/a.sqlite3-wal"),
            "x",
        )
        .unwrap();
        dir
    }

    #[test]
    fn copies_once_and_leaves_the_original() {
        let lib = library("once");
        assert!(import(&lib, PLUS).unwrap());
        let data = lib.join("Application Support").join(PLUS);
        let web = lib.join("WebKit").join(PLUS).join("WebsiteData/Default");
        assert!(data.join("settings.json").is_file());
        assert!(!data.join("harbor-subs").exists());
        assert!(web.join("salt").is_file() && web.join("a.sqlite3-wal").is_file());
        assert!(!web.join("a.sqlite3-shm").exists());
        std::fs::write(data.join("settings.json"), "mine").unwrap();
        assert!(!import(&lib, PLUS).unwrap());
        assert_eq!(
            std::fs::read_to_string(data.join("settings.json")).unwrap(),
            "mine"
        );
        assert_eq!(
            std::fs::read_to_string(lib.join("Application Support/app.harbor/settings.json"))
                .unwrap(),
            "{}"
        );
    }

    #[test]
    fn nothing_to_copy_is_fine() {
        let lib = library("none");
        std::fs::remove_dir_all(lib.join("Application Support/app.harbor")).unwrap();
        assert!(!import(&lib, PLUS).unwrap());
    }
}

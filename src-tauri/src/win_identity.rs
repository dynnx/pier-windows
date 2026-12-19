//! What Windows knows this app by: its own taskbar group and notification name, and who owns the
//! `harbor://` and `stremio://` links. An official Harbor or Stremio on the same PC keeps its own.

/// The program a registered link command starts, without its arguments.
fn command_exe(command: &str) -> Option<&str> {
    let command = command.trim();
    if let Some(rest) = command.strip_prefix('"') {
        return rest.split('"').next().filter(|exe| !exe.is_empty());
    }
    let exe = match command.to_ascii_lowercase().find(".exe") {
        Some(at) => &command[..at + 4],
        None => command.split_whitespace().next()?,
    };
    Some(exe)
}

fn same_exe(left: &str, right: &str) -> bool {
    let plain = |path: &str| {
        path.trim_start_matches(r"\\?\")
            .replace('/', r"\")
            .to_lowercase()
    };
    plain(left) == plain(right)
}

fn is_ours(command: Option<&str>, ours: &str) -> bool {
    command
        .and_then(command_exe)
        .is_some_and(|exe| same_exe(exe, ours))
}

/// `harbor://` is taken only when nobody has it, it is ours already, or its program is gone.
fn may_take(command: Option<&str>, ours: &str, exists: impl Fn(&str) -> bool) -> bool {
    match command.and_then(command_exe) {
        None => true,
        Some(exe) => same_exe(exe, ours) || !exists(exe),
    }
}

/// What to do about the link's earlier owner before taking it.
#[derive(Debug, PartialEq)]
enum Before {
    /// Ours already; what was remembered still holds.
    Keep,
    Remember,
    Forget,
}

fn before_claim(command: Option<&str>, ours: &str) -> Before {
    if is_ours(command, ours) {
        Before::Keep
    } else if command.and_then(command_exe).is_some() {
        Before::Remember
    } else {
        Before::Forget
    }
}

#[derive(Debug, PartialEq)]
enum Release {
    /// Somebody else has it now.
    Leave,
    /// The app that had it before gets it back.
    Restore,
    Remove,
}

fn on_release(
    command: Option<&str>,
    remembered: Option<&str>,
    ours: &str,
    exists: impl Fn(&str) -> bool,
) -> Release {
    if !is_ours(command, ours) {
        return Release::Leave;
    }
    match remembered.and_then(command_exe) {
        Some(exe) if !same_exe(exe, ours) && exists(exe) => Release::Restore,
        _ => Release::Remove,
    }
}

#[cfg(windows)]
pub use windows_only::*;

#[cfg(windows)]
mod windows_only {
    use super::*;
    use std::sync::Mutex;
    use tauri::AppHandle;
    use tauri_plugin_deep_link::DeepLinkExt;
    use windows::core::{HSTRING, PCWSTR};
    use windows::Win32::Foundation::{ERROR_FILE_NOT_FOUND, ERROR_SUCCESS};
    use windows::Win32::System::Registry::{
        RegDeleteTreeW, RegGetValueW, RegSetKeyValueW, HKEY, HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE,
        REG_SZ, RRF_RT_REG_SZ,
    };
    use windows::Win32::UI::Shell::SetCurrentProcessExplicitAppUserModelID;

    const PLUS: &str = "io.github.dynnx.harborplus";
    const STREMIO: &str = r"Software\Classes\stremio";
    const COMMAND: &str = r"\shell\open\command";
    const ICON: &str = r"\DefaultIcon";

    static STREMIO_LINK: Mutex<()> = Mutex::new(());

    /// A missing value is `None`. `name` "" is the key's own value.
    fn read(root: HKEY, key: &str, name: &str) -> Option<String> {
        let (key, name) = (HSTRING::from(key), HSTRING::from(name));
        let mut text = vec![0u16; 4096];
        let mut bytes = (text.len() * 2) as u32;
        let status = unsafe {
            RegGetValueW(
                root,
                &key,
                &name,
                RRF_RT_REG_SZ,
                None,
                Some(text.as_mut_ptr().cast()),
                Some(&mut bytes),
            )
        };
        if status != ERROR_SUCCESS {
            return None;
        }
        let end = text.iter().position(|unit| *unit == 0)?;
        Some(String::from_utf16_lossy(&text[..end]))
    }

    fn write(key: &str, name: &str, value: &str) -> Result<(), String> {
        let (key, name) = (HSTRING::from(key), HSTRING::from(name));
        let text: Vec<u16> = value.encode_utf16().chain([0]).collect();
        let status = unsafe {
            RegSetKeyValueW(
                HKEY_CURRENT_USER,
                &key,
                PCWSTR(name.as_ptr()),
                REG_SZ.0,
                Some(text.as_ptr().cast()),
                (text.len() * 2) as u32,
            )
        };
        status.ok().map_err(|error| error.to_string())
    }

    /// Only ever the user's own part of the registry.
    fn remove(key: &str) -> Result<(), String> {
        let status = unsafe { RegDeleteTreeW(HKEY_CURRENT_USER, &HSTRING::from(key)) };
        if status == ERROR_FILE_NOT_FOUND {
            return Ok(());
        }
        status.ok().map_err(|error| error.to_string())
    }

    fn our_exe() -> Result<String, String> {
        tauri::utils::platform::current_exe()
            .map(|exe| exe.to_string_lossy().into_owned())
            .map_err(|error| error.to_string())
    }

    /// A program named without its folder cannot be looked up, so it counts as there.
    fn exists(exe: &str) -> bool {
        let path = std::path::Path::new(exe);
        !path.is_absolute() || path.exists()
    }

    fn remembered_key(app: &AppHandle) -> String {
        format!(r"Software\{}.stremio-before", app.config().identifier)
    }

    pub fn claim_harbor_links(app: &AppHandle) -> Result<(), String> {
        let key = format!(r"Software\Classes\harbor{COMMAND}");
        let command = read(HKEY_CURRENT_USER, &key, "").or_else(|| read(HKEY_LOCAL_MACHINE, &key, ""));
        if !may_take(command.as_deref(), &our_exe()?, exists) {
            eprintln!("[harbor::deep-link] harbor:// belongs to another app, left alone");
            return Ok(());
        }
        app.deep_link().register("harbor").map_err(|e| e.to_string())
    }

    pub fn claim_stremio_links(app: &AppHandle) -> Result<(), String> {
        let _one = STREMIO_LINK.lock().unwrap_or_else(|e| e.into_inner());
        let command = read(HKEY_CURRENT_USER, &format!("{STREMIO}{COMMAND}"), "");
        let remembered = remembered_key(app);
        match before_claim(command.as_deref(), &our_exe()?) {
            Before::Keep => {}
            Before::Forget => remove(&remembered)?,
            Before::Remember => {
                remove(&remembered)?;
                for (name, key) in [
                    ("Name", STREMIO.to_string()),
                    ("Icon", format!("{STREMIO}{ICON}")),
                    ("Command", format!("{STREMIO}{COMMAND}")),
                ] {
                    if let Some(value) = read(HKEY_CURRENT_USER, &key, "") {
                        write(&remembered, name, &value)?;
                    }
                }
            }
        }
        app.deep_link().register("stremio").map_err(|e| e.to_string())
    }

    pub fn release_stremio_links(app: &AppHandle) -> Result<(), String> {
        let _one = STREMIO_LINK.lock().unwrap_or_else(|e| e.into_inner());
        let remembered = remembered_key(app);
        let command = read(HKEY_CURRENT_USER, &format!("{STREMIO}{COMMAND}"), "");
        let before = |name: &str| read(HKEY_CURRENT_USER, &remembered, name);
        let earlier = before("Command");
        match on_release(command.as_deref(), earlier.as_deref(), &our_exe()?, exists) {
            Release::Leave => {}
            Release::Remove => remove(STREMIO)?,
            Release::Restore => {
                let name = before("Name").unwrap_or_else(|| "URL:stremio".to_string());
                let icon = before("Icon");
                remove(STREMIO)?;
                write(STREMIO, "", &name)?;
                write(STREMIO, "URL Protocol", "")?;
                if let Some(icon) = icon {
                    write(&format!("{STREMIO}{ICON}"), "", &icon)?;
                }
                if let Some(earlier) = &earlier {
                    write(&format!("{STREMIO}{COMMAND}"), "", earlier)?;
                }
            }
        }
        remove(&remembered)
    }

    /// Runs before any window opens, so the taskbar, the notifications and the system's media
    /// controls all show Pier, apart from an official Harbor even when both programs are `harbor.exe`.
    pub fn configure(identifier: &str) {
        let id = HSTRING::from(identifier);
        if let Err(error) = unsafe { SetCurrentProcessExplicitAppUserModelID(&id) } {
            eprintln!("[harbor::identity] taskbar identity not set: {error}");
        }
        // The official app's identity belongs to its own installer.
        if !identifier.starts_with(PLUS) {
            return;
        }
        if let Err(error) = name_notifications(identifier) {
            eprintln!("[harbor::identity] notification name not set: {error}");
        }
    }

    /// Lets a copy without a Start Menu shortcut show notifications under Pier's name.
    fn name_notifications(identifier: &str) -> Result<(), String> {
        let key = format!(r"Software\Classes\AppUserModelId\{identifier}");
        let name = if identifier == PLUS { "Pier" } else { "Pier Check" };
        write(&key, "DisplayName", name)?;
        let local = std::env::var_os("LOCALAPPDATA").ok_or("no local data folder")?;
        let folder = std::path::PathBuf::from(local).join(identifier);
        std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
        let icon = folder.join("notification-icon.png");
        let bytes = include_bytes!("../icons/128x128.png");
        if std::fs::metadata(&icon).map_or(true, |file| file.len() != bytes.len() as u64) {
            std::fs::write(&icon, bytes).map_err(|e| e.to_string())?;
        }
        write(&key, "IconUri", &icon.to_string_lossy())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const PIER: &str = r"C:\Users\a\AppData\Local\Pier\harbor.exe";
    const PIER_COMMAND: &str = r#""C:\Users\a\AppData\Local\Pier\harbor.exe" "%1""#;
    const OTHER: &str = r#""C:\Program Files\Harbor\harbor.exe" "%1""#;

    #[test]
    fn finds_the_program_in_a_link_command() {
        assert_eq!(command_exe(PIER_COMMAND), Some(PIER));
        assert_eq!(
            command_exe(r"C:\Program Files\Stremio\stremio.exe %1"),
            Some(r"C:\Program Files\Stremio\stremio.exe")
        );
        assert_eq!(command_exe("open %1"), Some("open"));
        assert_eq!(command_exe("  "), None);
        assert_eq!(command_exe(r#""""#), None);
    }

    #[test]
    fn harbor_links_are_taken_only_from_nobody_ourselves_or_a_program_that_is_gone() {
        assert!(may_take(None, PIER, |_| true));
        assert!(may_take(Some(""), PIER, |_| true));
        assert!(may_take(Some(PIER_COMMAND), PIER, |_| true));
        assert!(may_take(
            Some(&PIER_COMMAND.to_uppercase()),
            &format!(r"\\?\{PIER}"),
            |_| true
        ));
        assert!(!may_take(Some(OTHER), PIER, |_| true));
        assert!(may_take(Some(OTHER), PIER, |_| false));
    }

    #[test]
    fn an_earlier_stremio_owner_is_remembered_once() {
        assert_eq!(before_claim(Some(OTHER), PIER), Before::Remember);
        assert_eq!(before_claim(Some(PIER_COMMAND), PIER), Before::Keep);
        assert_eq!(before_claim(None, PIER), Before::Forget);
    }

    #[test]
    fn releasing_stremio_never_takes_it_from_another_app() {
        let there = |_: &str| true;
        assert_eq!(on_release(Some(OTHER), None, PIER, there), Release::Leave);
        assert_eq!(on_release(None, Some(OTHER), PIER, there), Release::Leave);
        assert_eq!(
            on_release(Some(PIER_COMMAND), Some(OTHER), PIER, there),
            Release::Restore
        );
        assert_eq!(
            on_release(Some(PIER_COMMAND), Some(OTHER), PIER, |_| false),
            Release::Remove
        );
        assert_eq!(
            on_release(Some(PIER_COMMAND), Some(PIER_COMMAND), PIER, there),
            Release::Remove
        );
        assert_eq!(
            on_release(Some(PIER_COMMAND), None, PIER, there),
            Release::Remove
        );
    }
}

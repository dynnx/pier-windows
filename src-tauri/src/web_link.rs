//! Opens a web page in the person's browser on Windows.
//!
//! Windows can keep Microsoft Edge as the browser for links after a clean-up tool removed it. The
//! link then goes to a missing file, or to a stand-in that opens and closes again, and Windows
//! reports no error. So the browser is looked at first, and another installed one is used when it
//! is not really there.

use tauri::Url;

/// The program in a registered command, such as `"C:\...\chrome.exe" --single-argument %1`.
fn program(command: &str) -> Option<String> {
    let command = command.trim();
    if let Some(rest) = command.strip_prefix('"') {
        return rest.split('"').next().filter(|path| !path.is_empty()).map(str::to_string);
    }
    let end = command.to_ascii_lowercase().find(".exe")? + 4;
    command.get(..end).map(str::to_string)
}

/// Stand-ins that are left behind when Edge is taken out, and Internet Explorer, which only hands over to Edge.
fn is_stand_in(path: &str) -> bool {
    let name = path.rsplit(['\\', '/']).next().unwrap_or(path).to_ascii_lowercase();
    matches!(name.as_str(), "ie_to_edge_stub.exe" | "iexplore.exe" | "openwith.exe")
}

/// Whether this program can show a page. `exists` is asked only about a full path.
fn usable(path: &str, exists: impl Fn(&str) -> bool) -> bool {
    !is_stand_in(path) && exists(path)
}

#[derive(Debug, PartialEq)]
enum Plan {
    /// The browser Windows has chosen works, or nothing is known against it.
    Normal,
    Browser(String),
    /// No browser is left on this PC.
    None,
}

/// Windows keeps the choice in two places and may follow either, so one that does not work is enough
/// to start a browser directly: the other choice if it works, else any installed one.
fn plan(chosen: Vec<String>, installed: Vec<String>, exists: impl Fn(&str) -> bool) -> Plan {
    if chosen.iter().all(|path| usable(path, &exists)) {
        return Plan::Normal;
    }
    let installed = installed.iter().filter_map(|command| program(command));
    chosen
        .into_iter()
        .chain(installed)
        .find(|path| usable(path, &exists))
        .map_or(Plan::None, Plan::Browser)
}

fn web_address(url: &str) -> Result<Url, String> {
    let url = Url::parse(url).map_err(|error| format!("parse url: {error}"))?;
    match url.scheme() {
        "http" | "https" => Ok(url),
        other => Err(format!("unsupported url scheme: {other}")),
    }
}

#[cfg(windows)]
mod registry {
    use windows::core::{HSTRING, PWSTR};
    use windows::Win32::Foundation::ERROR_SUCCESS;
    use windows::Win32::System::Registry::{
        RegCloseKey, RegEnumKeyExW, RegGetValueW, RegOpenKeyExW, HKEY, HKEY_CLASSES_ROOT,
        HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, KEY_READ, RRF_RT_REG_SZ,
    };

    const CHOICE: &str = r"Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https";
    const BROWSERS: &str = r"SOFTWARE\Clients\StartMenuInternet";

    fn read(root: HKEY, key: &str, name: &str) -> Option<String> {
        let mut text = vec![0u16; 4096];
        let mut bytes = (text.len() * 2) as u32;
        let status = unsafe {
            RegGetValueW(
                root,
                &HSTRING::from(key),
                &HSTRING::from(name),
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

    fn children(root: HKEY, key: &str) -> Vec<String> {
        let mut open = HKEY::default();
        if unsafe { RegOpenKeyExW(root, &HSTRING::from(key), None, KEY_READ, &mut open) }
            != ERROR_SUCCESS
        {
            return Vec::new();
        }
        let mut names = Vec::new();
        for index in 0..64 {
            let mut name = [0u16; 256];
            let mut length = name.len() as u32;
            let status = unsafe {
                RegEnumKeyExW(
                    open,
                    index,
                    Some(PWSTR(name.as_mut_ptr())),
                    &mut length,
                    None,
                    None,
                    None,
                    None,
                )
            };
            if status != ERROR_SUCCESS {
                break;
            }
            names.push(String::from_utf16_lossy(&name[..length as usize]));
        }
        unsafe {
            let _ = RegCloseKey(open);
        }
        names
    }

    /// The programs behind the browser chosen for links, the newer record first. A Store app has no
    /// command of its own and is left out.
    pub fn chosen() -> Vec<String> {
        [r"UserChoiceLatest\ProgId", "UserChoice"]
            .into_iter()
            .filter_map(|record| {
                let id = read(HKEY_CURRENT_USER, &format!(r"{CHOICE}\{record}"), "ProgId")?;
                let command = read(HKEY_CLASSES_ROOT, &format!(r"{id}\shell\open\command"), "")?;
                super::program(&command)
            })
            .collect()
    }

    pub fn installed() -> Vec<String> {
        [HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE]
            .into_iter()
            .flat_map(|root| {
                children(root, BROWSERS).into_iter().filter_map(move |name| {
                    read(root, &format!(r"{BROWSERS}\{name}\shell\open\command"), "")
                })
            })
            .collect()
    }
}

pub fn open(url: &str) -> Result<(), String> {
    let url = web_address(url)?;
    #[cfg(windows)]
    match plan(registry::chosen(), registry::installed(), |path| {
        std::path::Path::new(path).is_file()
    }) {
        Plan::Normal => {}
        Plan::Browser(path) => {
            return std::process::Command::new(path)
                .arg(url.as_str())
                .spawn()
                .map(|_| ())
                .map_err(|error| format!("browser: {error}"));
        }
        Plan::None => return Err("no browser on this PC".into()),
    }
    tauri_plugin_opener::open_url(url.as_str(), None::<&str>).map_err(|error| error.to_string())
}

/// When this fails, the page opens in Pier's own window instead (src/lib/open-link.ts).
#[tauri::command]
pub async fn open_web_link(url: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || open(&url))
        .await
        .map_err(|error| error.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    const CHROME: &str = r"C:\Program Files\Google\Chrome\Application\chrome.exe";
    const STUB: &str = r"C:\ProgramData\Winhance\OpenWebSearch\ie_to_edge_stub.exe";
    const IE: &str = r"C:\Program Files\Internet Explorer\iexplore.exe";

    #[test]
    fn reads_the_program_of_a_command() {
        assert_eq!(program(&format!("\"{CHROME}\" --single-argument %1")).as_deref(), Some(CHROME));
        assert_eq!(program(&format!("{CHROME} %1")).as_deref(), Some(CHROME));
        assert_eq!(program(""), None);
        assert_eq!(program("\"\""), None);
    }

    #[test]
    fn a_working_or_unknown_choice_is_left_to_windows() {
        assert_eq!(plan(vec![CHROME.into()], vec![], |_| true), Plan::Normal);
        assert_eq!(plan(vec![], vec![CHROME.into()], |_| true), Plan::Normal);
    }

    #[test]
    fn an_edge_stand_in_gives_way_to_an_installed_browser() {
        let installed = vec![IE.to_string(), format!("\"{CHROME}\"")];
        assert_eq!(plan(vec![STUB.into()], installed, |_| true), Plan::Browser(CHROME.into()));
    }

    #[test]
    fn two_choices_that_disagree_open_the_one_that_works() {
        let both = vec![CHROME.to_string(), STUB.to_string()];
        assert_eq!(plan(both.clone(), vec![], |_| true), Plan::Browser(CHROME.into()));
        let turned = both.into_iter().rev().collect();
        assert_eq!(plan(turned, vec![], |_| true), Plan::Browser(CHROME.into()));
        let same = vec![CHROME.to_string(), CHROME.to_string()];
        assert_eq!(plan(same, vec![], |_| true), Plan::Normal);
    }

    #[test]
    fn a_missing_browser_gives_way_too() {
        let gone = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe";
        let installed = vec![format!("\"{gone}\""), format!("\"{CHROME}\"")];
        let there = |path: &str| path != gone;
        assert_eq!(plan(vec![gone.into()], installed, there), Plan::Browser(CHROME.into()));
        assert_eq!(plan(vec![gone.into()], vec![IE.into()], there), Plan::None);
    }

    #[test]
    fn only_web_addresses_are_opened() {
        assert!(web_address("https://github.com/login/device").is_ok());
        for bad in ["file:///C:/Windows/win.ini", "ms-msdt:/id", "--flag", "steam://run/1"] {
            assert!(web_address(bad).is_err(), "{bad}");
        }
    }
}

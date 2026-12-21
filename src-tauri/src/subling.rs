//! Native half of Subling inside Harbor (`src/lib/subling`): its saved data, its requests to
//! dictionaries and translators, Apple's language recognizer, and the pictures and sound for cards.

use base64::Engine;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use tauri::Manager;

const STORAGE_FILE: &str = "subling-storage.json";
const MAX_RESPONSE_BYTES: usize = 64 * 1024 * 1024;
#[cfg(desktop)]
const FRAME_TIMEOUT: Duration = Duration::from_secs(25);
#[cfg(desktop)]
const AUDIO_TIMEOUT: Duration = Duration::from_secs(40);

// ---------------------------------------------------------------- storage

/// A profile that doesn't share the main words has a file of its own.
fn storage_name(profile: Option<&str>) -> Result<String, String> {
    let Some(id) = profile else {
        return Ok(STORAGE_FILE.to_string());
    };
    let plain = |c: char| c.is_ascii_alphanumeric() || c == '-' || c == '_';
    if id.is_empty() || id.len() > 80 || !id.chars().all(plain) {
        return Err("not a profile".to_string());
    }
    Ok(format!("subling-storage.profile-{id}.json"))
}

fn storage_path(app: &tauri::AppHandle, profile: Option<&str>) -> Result<PathBuf, String> {
    let name = storage_name(profile)?;
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join(name))
}

/// The Subling app for the Mac keeps the same file. Harbor starts from a copy of it, so the words,
/// cards and sync sign-in are there at once; after that each keeps its own and GitHub sync joins them.
#[cfg(target_os = "macos")]
fn subling_app_storage() -> Option<PathBuf> {
    let home = std::env::var_os("HOME")?;
    Some(
        Path::new(&home)
            .join("Library/Application Support/Subling")
            .join(STORAGE_FILE),
    )
}

/// Subling has an app of its own only for the Mac.
#[cfg(not(target_os = "macos"))]
fn subling_app_storage() -> Option<PathBuf> {
    None
}

type Stored = HashMap<String, HashMap<String, String>>;

/// The saved areas, or None when there is nothing yet. A file that cannot be decoded is kept aside
/// rather than written over.
fn read_storage(path: &Path, seed: Option<&Path>) -> Result<Option<String>, String> {
    if path.exists() {
        let text = std::fs::read_to_string(path).map_err(|e| e.to_string())?;
        if serde_json::from_str::<Stored>(&text).is_ok() {
            return Ok(Some(text));
        }
        let stamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map_or(0, |d| d.as_secs());
        let aside = path.with_file_name(format!("subling-storage.unreadable-{stamp}.json"));
        std::fs::rename(path, aside).map_err(|e| e.to_string())?;
        return Ok(None);
    }
    let Some(text) = seed.and_then(|p| std::fs::read_to_string(p).ok()) else {
        return Ok(None);
    };
    Ok(serde_json::from_str::<Stored>(&text).is_ok().then_some(text))
}

#[tauri::command]
pub fn subling_storage_load(
    app: tauri::AppHandle,
    profile: Option<String>,
) -> Result<Option<String>, String> {
    let seed = match profile {
        Some(_) => None,
        None => subling_app_storage(),
    };
    read_storage(&storage_path(&app, profile.as_deref())?, seed.as_deref())
}

#[tauri::command]
pub fn subling_storage_save(
    app: tauri::AppHandle,
    content: String,
    profile: Option<String>,
) -> Result<(), String> {
    serde_json::from_str::<Stored>(&content).map_err(|e| format!("not Subling data: {e}"))?;
    crate::settings_store::write_atomic(&storage_path(&app, profile.as_deref())?, &content)
}

// ---------------------------------------------------------------- fetch

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SublingFetchArgs {
    id: String,
    url: String,
    method: Option<String>,
    headers: Option<HashMap<String, String>>,
    /// Base64.
    body: Option<String>,
    redirect: Option<String>,
    user_agent: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SublingFetchReply {
    status: u16,
    status_text: String,
    headers: Vec<(String, String)>,
    url: String,
    redirected: bool,
    body: String,
}

/// No cookies and no cache, like an extension's `credentials: 'omit'`.
fn client(follow: bool) -> Result<reqwest::Client, String> {
    static CLIENTS: OnceLock<Mutex<HashMap<bool, reqwest::Client>>> = OnceLock::new();
    let mut clients = CLIENTS
        .get_or_init(Default::default)
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    if let Some(c) = clients.get(&follow) {
        return Ok(c.clone());
    }
    let policy = if follow {
        reqwest::redirect::Policy::limited(10)
    } else {
        reqwest::redirect::Policy::none()
    };
    let c = reqwest::Client::builder()
        .redirect(policy)
        .connect_timeout(Duration::from_secs(20))
        .timeout(Duration::from_secs(120))
        .build()
        .map_err(|e| e.to_string())?;
    clients.insert(follow, c.clone());
    Ok(c)
}

type Running = Mutex<HashMap<String, tokio::sync::oneshot::Sender<()>>>;
fn running() -> &'static Running {
    static RUNNING: OnceLock<Running> = OnceLock::new();
    RUNNING.get_or_init(Default::default)
}

async fn run_fetch(args: SublingFetchArgs) -> Result<SublingFetchReply, String> {
    let url = reqwest::Url::parse(&args.url).map_err(|_| "Bad URL".to_string())?;
    if !matches!(url.scheme(), "http" | "https") {
        return Err("Bad URL".into());
    }
    let mode = args.redirect.as_deref().unwrap_or("follow");
    let method = args.method.as_deref().unwrap_or("GET").to_uppercase();
    let method = reqwest::Method::from_bytes(method.as_bytes()).map_err(|e| e.to_string())?;
    let mut req = client(mode == "follow")?.request(method, url.clone());
    let headers = args.headers.unwrap_or_default();
    if !headers.keys().any(|k| k.eq_ignore_ascii_case("user-agent")) {
        if let Some(ua) = args.user_agent.filter(|u| !u.is_empty()) {
            req = req.header("User-Agent", ua);
        }
    }
    for (k, v) in headers {
        req = req.header(k, v);
    }
    if let Some(body) = args.body {
        let bytes = base64::engine::general_purpose::STANDARD
            .decode(body)
            .map_err(|e| e.to_string())?;
        req = req.body(bytes);
    }
    let mut res = req.send().await.map_err(|e| e.without_url().to_string())?;
    if mode == "error" && res.status().is_redirection() {
        return Err("Redirected".into());
    }
    let status = res.status();
    let headers = res
        .headers()
        .iter()
        .filter(|(k, _)| !matches!(k.as_str(), "content-encoding" | "content-length"))
        .filter_map(|(k, v)| Some((k.to_string(), v.to_str().ok()?.to_string())))
        .collect();
    let last = res.url().to_string();
    let mut bytes = Vec::new();
    while let Some(chunk) = res.chunk().await.map_err(|e| e.without_url().to_string())? {
        if bytes.len() + chunk.len() > MAX_RESPONSE_BYTES {
            return Err("The answer is too large".into());
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok(SublingFetchReply {
        status: status.as_u16(),
        status_text: status.canonical_reason().unwrap_or_default().to_string(),
        redirected: last != url.as_str() && !status.is_redirection(),
        url: last,
        headers,
        body: base64::engine::general_purpose::STANDARD.encode(bytes),
    })
}

#[tauri::command]
pub async fn subling_fetch(args: SublingFetchArgs) -> Result<SublingFetchReply, String> {
    let (stop, stopped) = tokio::sync::oneshot::channel();
    let id = args.id.clone();
    if let Ok(mut r) = running().lock() {
        r.insert(id.clone(), stop);
    }
    let out = tokio::select! {
        out = run_fetch(args) => out,
        _ = stopped => Err("Aborted".into()),
    };
    if let Ok(mut r) = running().lock() {
        r.remove(&id);
    }
    out
}

#[tauri::command]
pub fn subling_fetch_abort(id: String) {
    if let Ok(mut r) = running().lock() {
        if let Some(stop) = r.remove(&id) {
            let _ = stop.send(());
        }
    }
}

// ---------------------------------------------------------------- language

#[derive(Serialize)]
pub struct GuessedLanguage {
    language: String,
    percentage: u32,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LanguageGuess {
    is_reliable: bool,
    languages: Vec<GuessedLanguage>,
}

/// chrome.i18n.detectLanguage, answered by Apple's recognizer.
#[cfg(target_os = "macos")]
fn hypotheses(text: &str) -> Vec<(String, f64)> {
    use objc2::rc::{autoreleasepool, Retained};
    use objc2::runtime::AnyObject;
    use objc2::{class, msg_send};
    use objc2_foundation::{NSDictionary, NSNumber, NSString};

    #[link(name = "NaturalLanguage", kind = "framework")]
    extern "C" {}

    autoreleasepool(|_| {
        let text = NSString::from_str(text);
        // SAFETY: NLLanguageRecognizer is linked above; the selectors and types are its documented ones.
        let found: Retained<NSDictionary<NSString, NSNumber>> = unsafe {
            let recognizer: Retained<AnyObject> = msg_send![class!(NLLanguageRecognizer), new];
            let _: () = msg_send![&*recognizer, processString: &*text];
            msg_send![&*recognizer, languageHypothesesWithMaximum: 3usize]
        };
        let (keys, values) = found.to_vecs();
        keys.iter()
            .zip(values.iter())
            .map(|(k, v)| (k.to_string(), v.as_f64()))
            .collect()
    })
}

/// Windows gives the languages from the likeliest on, without saying how likely each is.
#[cfg(any(windows, test))]
fn ranked(names: Vec<String>, length: usize) -> Vec<(String, f64)> {
    let first = match (names.len(), length) {
        (1, _) => 0.9,
        (_, 20..) => 0.7,
        // Several for a few words: a guess.
        _ => 0.5,
    };
    names
        .into_iter()
        .take(3)
        .enumerate()
        .map(|(i, name)| {
            let mut parts = name.split('-');
            let base = parts.next().unwrap_or_default().to_ascii_lowercase();
            let traditional = parts.any(|p| ["Hant", "TW", "HK", "MO"].contains(&p));
            let name = match base.as_str() {
                "zh" if traditional => "zh-Hant".into(),
                "zh" => "zh-Hans".into(),
                _ => base,
            };
            (name, if i == 0 { first } else { (1.0 - first) / (i + 1) as f64 })
        })
        .collect()
}

/// chrome.i18n.detectLanguage, answered by Windows' own language detection.
#[cfg(windows)]
fn hypotheses(text: &str) -> Vec<(String, f64)> {
    use windows::Win32::Globalization::{
        MappingFreePropertyBag, MappingFreeServices, MappingGetServices, MappingRecognizeText,
        ELS_GUID_LANGUAGE_DETECTION, MAPPING_ENUM_OPTIONS, MAPPING_PROPERTY_BAG,
        MAPPING_SERVICE_INFO,
    };
    let wide: Vec<u16> = text.encode_utf16().collect();
    if wide.is_empty() {
        return Vec::new();
    }
    let mut names = Vec::new();
    // SAFETY: the documented calls in their documented order. Each struct has its size set, the text
    // outlives the property bag, and both are freed once the names were copied out.
    unsafe {
        let mut guid = ELS_GUID_LANGUAGE_DETECTION;
        let options = MAPPING_ENUM_OPTIONS {
            Size: std::mem::size_of::<MAPPING_ENUM_OPTIONS>(),
            pGuid: &mut guid,
            ..Default::default()
        };
        let mut services: *mut MAPPING_SERVICE_INFO = std::ptr::null_mut();
        let mut count = 0;
        if MappingGetServices(Some(&options), &mut services, &mut count).is_err()
            || services.is_null()
        {
            return Vec::new();
        }
        let mut bag = MAPPING_PROPERTY_BAG {
            Size: std::mem::size_of::<MAPPING_PROPERTY_BAG>(),
            ..Default::default()
        };
        if count > 0 && MappingRecognizeText(services, &wide, 0, None, &mut bag).is_ok() {
            if bag.dwRangesCount > 0 && !bag.prgResultRanges.is_null() {
                let range = &*bag.prgResultRanges;
                if !range.pData.is_null() {
                    // Names that each end in a zero, with an empty one after the last.
                    let data = std::slice::from_raw_parts(
                        range.pData.cast::<u16>(),
                        range.dwDataSize as usize / 2,
                    );
                    names = data
                        .split(|c| *c == 0)
                        .take_while(|name| !name.is_empty())
                        .map(String::from_utf16_lossy)
                        .collect();
                }
            }
            let _ = MappingFreePropertyBag(&bag);
        }
        let _ = MappingFreeServices(services);
    }
    ranked(names, text.chars().count())
}

#[cfg(not(any(target_os = "macos", windows)))]
fn hypotheses(_text: &str) -> Vec<(String, f64)> {
    Vec::new()
}

#[tauri::command]
pub async fn subling_detect_language(text: String) -> LanguageGuess {
    let length = text.chars().count();
    let mut found = tauri::async_runtime::spawn_blocking(move || hypotheses(&text))
        .await
        .unwrap_or_default();
    found.sort_by(|a, b| b.1.total_cmp(&a.1));
    LanguageGuess {
        is_reliable: length >= 8 && found.first().is_some_and(|(_, p)| *p >= 0.6),
        languages: found
            .into_iter()
            .map(|(language, p)| GuessedLanguage {
                language: match language.as_str() {
                    "zh-Hans" => "zh-CN".into(),
                    "zh-Hant" => "zh-TW".into(),
                    _ => language,
                },
                percentage: (p * 100.0).round() as u32,
            })
            .collect(),
    }
}

// ---------------------------------------------------------------- pictures and sound for cards

/// The file behind a path or a file:// address. On Windows those read file:///C:/My%20Films/a.mkv.
#[cfg(desktop)]
fn file_path(source: &str) -> String {
    let local = source.get(..7).is_some_and(|s| s.eq_ignore_ascii_case("file://"));
    if !local {
        return source.to_string();
    }
    let plain = &source[7..];
    if Path::new(plain).is_file() {
        return plain.to_string();
    }
    let decoded = url::Url::parse(source).ok().and_then(|url| url.to_file_path().ok());
    decoded.map_or_else(|| plain.to_string(), |path| path.to_string_lossy().into_owned())
}

#[cfg(desktop)]
pub(crate) fn input_args(
    source: &str,
    headers: &Option<HashMap<String, String>>,
) -> Result<Vec<String>, String> {
    let remote = source.starts_with("http://") || source.starts_with("https://");
    let path = file_path(source);
    // ffmpeg has protocols that read other files ("concat:", "subfile:"): only addresses and real files.
    if !remote && !Path::new(&path).is_file() {
        return Err("Nothing is playing.".into());
    }
    let mut args = Vec::new();
    if remote {
        let (ua, _) = crate::mpv::stream_http_options(headers);
        args.extend(["-user_agent".to_string(), ua]);
        if let Some(h) = headers {
            let fields = crate::subsync::url_guard::safe_header_blob(h);
            if !fields.is_empty() {
                args.extend(["-headers".to_string(), fields]);
            }
        }
        args.extend(["-rw_timeout".to_string(), "15000000".to_string()]);
    }
    args.extend(["-i".to_string(), path]);
    Ok(args)
}

#[cfg(desktop)]
async fn cut(
    start: f64,
    input: Vec<String>,
    output: Vec<String>,
    timeout: Duration,
) -> Result<Vec<u8>, String> {
    let ffmpeg = crate::transcode::locate_ffmpeg().ok_or("ffmpeg not found")?;
    let mut cmd = std::process::Command::new(ffmpeg);
    cmd.args(["-hide_banner", "-loglevel", "error", "-nostdin", "-ss"])
        .arg(format!("{:.3}", start.max(0.0)))
        .args(input)
        .args(output);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    let out = crate::process_output::output(cmd, timeout)
        .await
        .map_err(|e| format!("ffmpeg: {e}"))?;
    if !out.status.success() && out.stdout.len() < 1000 {
        let text = String::from_utf8_lossy(&out.stderr);
        return Err(text.lines().last().unwrap_or("ffmpeg failed").chars().take(200).collect());
    }
    Ok(out.stdout)
}

/// A JPEG of the picture at `time`, at most `max_w` wide, as base64.
#[cfg(desktop)]
#[tauri::command]
pub async fn subling_frame(
    source: String,
    headers: Option<HashMap<String, String>>,
    time: f64,
    max_w: u32,
) -> Result<String, String> {
    let w = max_w.clamp(160, 1920);
    let filter = format!("scale='min({w},iw)':-2");
    let output = [
        "-frames:v", "1", "-an", "-sn", "-vf", filter.as_str(), "-q:v", "3", "-f", "image2",
        "-c:v", "mjpeg", "pipe:1",
    ];
    let bytes = cut(
        time,
        input_args(&source, &headers)?,
        output.map(String::from).to_vec(),
        FRAME_TIMEOUT,
    )
    .await?;
    if bytes.len() < 500 {
        return Err("No picture at that moment.".into());
    }
    Ok(base64::engine::general_purpose::STANDARD.encode(bytes))
}

/// The sound from `start` to `end` as Ogg Opus, base64. `audio_index` counts the audio tracks.
#[cfg(desktop)]
#[tauri::command]
pub async fn subling_audio(
    source: String,
    headers: Option<HashMap<String, String>>,
    start: f64,
    end: f64,
    audio_index: Option<u32>,
) -> Result<String, String> {
    let length = format!("{:.3}", (end - start).clamp(0.3, 60.0));
    let map = format!("0:a:{}?", audio_index.unwrap_or(0));
    let output = [
        "-map", map.as_str(), "-t", length.as_str(), "-vn", "-sn", "-ac", "2", "-ar", "48000",
        "-c:a", "libopus", "-b:a", "64k", "-f", "ogg", "pipe:1",
    ];
    let bytes = cut(
        start,
        input_args(&source, &headers)?,
        output.map(String::from).to_vec(),
        AUDIO_TIMEOUT,
    )
    .await?;
    if bytes.len() < 1000 {
        return Err("No sound at that moment.".into());
    }
    Ok(base64::engine::general_purpose::STANDARD.encode(bytes))
}

#[cfg(desktop)]
#[derive(Serialize)]
pub struct EmbeddedLine {
    start: f64,
    end: f64,
    text: String,
}

/// Lines `from..from + length` seconds of a subtitle inside a remote MKV, read through the file's
/// own index, so the video itself is not downloaded. Empty when the file has no usable index.
#[cfg(desktop)]
#[tauri::command]
pub async fn subling_embedded_lines(
    source: String,
    headers: Option<HashMap<String, String>>,
    stream_index: u32,
    from: f64,
    length: f64,
) -> Result<Vec<EmbeddedLine>, String> {
    let window = [(from.max(0.0), length.clamp(1.0, 1800.0))];
    let lines = crate::indexed_mkv_subtitles::extract(
        &source,
        stream_index,
        headers.as_ref(),
        Some(&window),
    )
    .await
    .unwrap_or_default();
    Ok(lines
        .into_iter()
        .map(|line| EmbeddedLine {
            start: line.start_ms as f64 / 1000.0,
            end: line.end_ms as f64 / 1000.0,
            text: line.text,
        })
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scratch(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("subling-test-{}-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn storage_starts_from_the_subling_app_once() {
        let dir = scratch("seed");
        let (own, seed) = (dir.join("own.json"), dir.join("seed.json"));
        std::fs::write(&seed, r#"{"local":{"w:fr":"{}"},"sync":{}}"#).unwrap();
        assert!(read_storage(&own, Some(&seed)).unwrap().unwrap().contains("w:fr"));
        std::fs::write(&own, r#"{"local":{"w:es":"{}"}}"#).unwrap();
        assert!(read_storage(&own, Some(&seed)).unwrap().unwrap().contains("w:es"));
    }

    #[test]
    fn each_profile_has_its_own_storage_file() {
        assert_eq!(storage_name(None).unwrap(), STORAGE_FILE);
        assert_ne!(storage_name(Some("a-1")).unwrap(), storage_name(Some("b_2")).unwrap());
        for bad in ["", "../x", "a/b", "a.b"] {
            assert!(storage_name(Some(bad)).is_err(), "{bad}");
        }
    }

    #[test]
    fn unreadable_storage_is_kept_aside() {
        let dir = scratch("broken");
        let own = dir.join("subling-storage.json");
        std::fs::write(&own, "{oops").unwrap();
        assert!(read_storage(&own, None).unwrap().is_none());
        let kept = std::fs::read_dir(&dir).unwrap().flatten().next().unwrap();
        assert!(kept.file_name().to_string_lossy().contains("unreadable"));
        assert_eq!(std::fs::read_to_string(kept.path()).unwrap(), "{oops");
    }

    #[test]
    fn only_addresses_and_files_reach_ffmpeg() {
        assert!(input_args("concat:/etc/passwd", &None).is_err());
        assert!(input_args("-f", &None).is_err());
        let args = input_args("https://example.com/a.mkv", &None).unwrap();
        assert_eq!(args.last().unwrap(), "https://example.com/a.mkv");
    }

    #[test]
    fn file_addresses_lead_to_their_file() {
        let file = scratch("a film").join("été 1.mkv");
        std::fs::write(&file, "x").unwrap();
        let address = url::Url::from_file_path(&file).unwrap().to_string();
        assert!(address.contains("%20"));
        let wanted = file.to_string_lossy();
        assert_eq!(input_args(&address, &None).unwrap(), ["-i", &*wanted]);
        assert_eq!(input_args(&wanted, &None).unwrap(), ["-i", &*wanted]);
        #[cfg(not(windows))]
        assert_eq!(input_args(&format!("file://{wanted}"), &None).unwrap(), ["-i", &*wanted]);
        assert!(input_args("file:///nowhere/a.mkv", &None).is_err());
    }

    #[test]
    fn ranked_languages_get_a_likelihood() {
        let names = |list: &[&str]| list.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        assert_eq!(ranked(names(&["fr"]), 10), [("fr".to_string(), 0.9)]);
        let several = ranked(names(&["zh-Hant", "ja", "ko", "vi"]), 40);
        assert_eq!(several.len(), 3);
        assert_eq!(several[0], ("zh-Hant".to_string(), 0.7));
        assert!(several[1].1 > several[2].1);
        assert!(ranked(names(&["es", "pt"]), 9)[0].1 < 0.6);
        assert_eq!(ranked(names(&["sr-Latn-RS"]), 30)[0].0, "sr");
        assert!(ranked(vec![], 30).is_empty());
    }

    #[cfg(any(target_os = "macos", windows))]
    #[test]
    fn recognizes_a_language() {
        let mut found = hypotheses("Bonjour, je voudrais un café et un croissant, s'il vous plaît.");
        found.sort_by(|a, b| b.1.total_cmp(&a.1));
        assert_eq!(found[0].0, "fr");
        assert!(found[0].1 > 0.6);
    }
}

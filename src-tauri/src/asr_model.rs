#[cfg(feature = "asr-whisper")]
use futures_util::StreamExt;
#[cfg(feature = "asr-whisper")]
use sha2::{Digest, Sha256};
#[cfg(feature = "asr-whisper")]
use std::io::Write;
use std::path::{Path, PathBuf};
#[cfg(feature = "asr-whisper")]
use std::sync::atomic::{AtomicBool, Ordering};
#[cfg(feature = "asr-whisper")]
use std::time::Duration;
#[cfg(feature = "asr-whisper")]
use tauri::Emitter;
use tauri::Manager;

#[cfg(feature = "asr-whisper")]
const TINY: Model = Model {
    file: MODEL_FILE,
    urls: &[
        "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.bin",
        "https://harborcommunity.site/models/ggml-tiny.bin",
    ],
    sha256: "be07e048e1e599ad46341c8d2a135645097a538221678b7acdd1b1919c6e1b21",
    bytes: 77_691_713,
};
const MODEL_FILE: &str = "ggml-tiny.bin";
const MODEL_PART: &str = "ggml-tiny.bin.part";
const MIN_VALID_BYTES: u64 = 1_000_000;
#[cfg(feature = "asr-whisper")]
const MAX_MODEL_BYTES: u64 = 256_000_000;

/// A speech model that can be downloaded into this app's own data.
#[cfg(feature = "asr-whisper")]
pub(crate) struct Model {
    pub file: &'static str,
    pub urls: &'static [&'static str],
    pub sha256: &'static str,
    pub bytes: u64,
}

// Model installation and deletion must never race each other.
#[cfg(feature = "asr-whisper")]
static MODEL_WRITE_LOCK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AsrModelStatus {
    supported: bool,
    installed: bool,
    size_bytes: Option<u64>,
}

fn model_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let base = app.path().app_data_dir().map_err(|e| e.to_string())?;
    Ok(base.join("asr"))
}

fn is_valid_model(path: &Path) -> bool {
    std::fs::metadata(path)
        .map(|m| m.is_file() && m.len() >= MIN_VALID_BYTES)
        .unwrap_or(false)
}

fn existing(app: &tauri::AppHandle) -> Result<Option<PathBuf>, String> {
    let dest = model_dir(app)?.join(MODEL_FILE);
    Ok(is_valid_model(&dest).then_some(dest))
}

#[tauri::command]
pub fn asr_model_status(app: tauri::AppHandle) -> Result<AsrModelStatus, String> {
    let installed = existing(&app)?;
    let size_bytes = installed
        .as_ref()
        .and_then(|path| std::fs::metadata(path).ok().map(|m| m.len()));
    Ok(AsrModelStatus {
        supported: cfg!(feature = "asr-whisper"),
        installed: installed.is_some(),
        size_bytes,
    })
}

#[tauri::command]
pub fn asr_model_path(app: tauri::AppHandle) -> Result<Option<String>, String> {
    Ok(existing(&app)?.map(|p| p.to_string_lossy().into_owned()))
}

/// The whole file, if it is there. Its contents were checked when it was downloaded.
#[cfg(feature = "asr-whisper")]
pub(crate) fn installed(app: &tauri::AppHandle, model: &Model) -> Option<PathBuf> {
    let path = model_dir(app).ok()?.join(model.file);
    let whole = std::fs::metadata(&path).is_ok_and(|m| m.is_file() && m.len() == model.bytes);
    whole.then_some(path)
}

#[cfg(feature = "asr-whisper")]
fn files(dir: &Path, models: &[&Model]) -> Vec<PathBuf> {
    let part = |m: &&Model| dir.join(format!("{}.part", m.file));
    let whole = |m: &&Model| dir.join(m.file);
    models.iter().flat_map(|m| [whole(m), part(m)]).collect()
}

#[cfg(feature = "asr-whisper")]
fn size_in(dir: &Path, models: &[&Model]) -> u64 {
    let sizes = files(dir, models)
        .into_iter()
        .filter_map(|f| std::fs::metadata(f).ok());
    sizes.map(|m| m.len()).sum()
}

#[cfg(feature = "asr-whisper")]
fn remove_in(dir: &Path, models: &[&Model]) -> Result<(), String> {
    for file in files(dir, models) {
        match std::fs::remove_file(file) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => {
                return Err(format!("remove speech model: {e}"));
            }
            _ => {}
        }
    }
    Ok(())
}

/// What these models take up, with what is left of a broken-off download.
#[cfg(feature = "asr-whisper")]
pub(crate) fn size(app: &tauri::AppHandle, models: &[&Model]) -> u64 {
    model_dir(app).map_or(0, |dir| size_in(&dir, models))
}

/// Not while something is downloaded. The caller sees to it that none of them is in use.
#[cfg(feature = "asr-whisper")]
pub(crate) fn remove(app: &tauri::AppHandle, models: &[&Model]) -> Result<(), String> {
    let _guard = MODEL_WRITE_LOCK.try_lock().map_err(|_| "busy")?;
    remove_in(&model_dir(app)?, models)
}

/// Downloads a model unless it is there, checks it and puts it in place. `progress` gets the bytes
/// so far and in all; `stopped` ends it.
#[cfg(feature = "asr-whisper")]
pub(crate) async fn install(
    app: &tauri::AppHandle,
    model: &Model,
    progress: &(dyn Fn(u64, u64) + Sync),
    stopped: &AtomicBool,
) -> Result<PathBuf, String> {
    let _guard = MODEL_WRITE_LOCK.lock().await;
    if let Some(path) = installed(app, model) {
        return Ok(path);
    }
    let dir = model_dir(app)?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("create model directory: {e}"))?;
    let dest = dir.join(model.file);
    let part = dir.join(format!("{}.part", model.file));
    let client = reqwest::Client::builder()
        .user_agent("Harbor")
        .connect_timeout(Duration::from_secs(15))
        // A slow line may take long, a dead one may not.
        .read_timeout(Duration::from_secs(60))
        .build()
        .map_err(|e| e.to_string())?;
    let mut last_error = "no model download sources succeeded".to_owned();
    for source in model.urls {
        match fetch(&client, source, &part, model, progress, stopped).await {
            Ok(()) => {
                // Windows cannot rename over a stale invalid target.
                if dest.exists() {
                    std::fs::remove_file(&dest)
                        .map_err(|e| format!("replace incomplete speech model: {e}"))?;
                }
                std::fs::rename(&part, &dest).map_err(|e| {
                    let _ = std::fs::remove_file(&part);
                    format!("install speech model: {e}")
                })?;
                return Ok(dest);
            }
            Err(e) => {
                last_error = e;
                let _ = std::fs::remove_file(&part);
            }
        }
        if stopped.load(Ordering::Relaxed) {
            break;
        }
    }
    Err(format!("speech model download failed: {last_error}"))
}

#[cfg(feature = "asr-whisper")]
async fn fetch(
    client: &reqwest::Client,
    source: &str,
    part: &Path,
    model: &Model,
    progress: &(dyn Fn(u64, u64) + Sync),
    stopped: &AtomicBool,
) -> Result<(), String> {
    let resp = client
        .get(source)
        .send()
        .await
        .map_err(|e| format!("connect to model host: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("model host returned HTTP {}", resp.status()));
    }
    let total = resp.content_length().unwrap_or(model.bytes);
    if total > MAX_MODEL_BYTES {
        return Err("model download exceeds the size limit".into());
    }
    progress(0, total);
    let mut file =
        std::fs::File::create(part).map_err(|e| format!("create model download: {e}"))?;
    let mut received = 0_u64;
    let mut last_told = 0_u64;
    let mut digest = Sha256::new();
    let mut stream = resp.bytes_stream();
    while let Some(chunk) = stream.next().await {
        if stopped.load(Ordering::Relaxed) {
            return Err("stopped".into());
        }
        let chunk = chunk.map_err(|e| format!("read model download: {e}"))?;
        received = received.saturating_add(chunk.len() as u64);
        if received > MAX_MODEL_BYTES {
            return Err("model download exceeds the size limit".into());
        }
        digest.update(&chunk);
        file.write_all(&chunk)
            .map_err(|e| format!("write model download: {e}"))?;
        if received.saturating_sub(last_told) >= 1_048_576 {
            last_told = received;
            progress(received, total);
        }
    }
    file.flush()
        .map_err(|e| format!("flush model download: {e}"))?;
    drop(file);
    if format!("{:x}", digest.finalize()) != model.sha256 {
        return Err("downloaded speech model failed integrity verification".into());
    }
    progress(received, received);
    Ok(())
}

/// The player only uses a model the user has installed. In particular, a
/// playback attempt must not silently trigger a large network download.
#[tauri::command]
pub async fn asr_ensure_model(app: tauri::AppHandle) -> Result<Option<String>, String> {
    #[cfg(not(feature = "asr-whisper"))]
    {
        let _ = app;
        Err("asr-whisper is not enabled in this build".into())
    }

    #[cfg(feature = "asr-whisper")]
    {
        asr_model_path(app)
    }
}

#[tauri::command]
pub async fn asr_model_download(app: tauri::AppHandle) -> Result<String, String> {
    #[cfg(not(feature = "asr-whisper"))]
    {
        let _ = app;
        return Err("Speech recognition is not available in this build".into());
    }

    #[cfg(feature = "asr-whisper")]
    {
        if let Some(path) = existing(&app)? {
            return Ok(path.to_string_lossy().into_owned());
        }
        let progress = |received: u64, total: u64| {
            let _ = app.emit("asr-model://progress", (received, total));
        };
        let path = install(&app, &TINY, &progress, &AtomicBool::new(false)).await?;
        Ok(path.to_string_lossy().into_owned())
    }
}

#[tauri::command]
pub async fn asr_model_remove(app: tauri::AppHandle) -> Result<(), String> {
    #[cfg(feature = "asr-whisper")]
    let _guard = MODEL_WRITE_LOCK.lock().await;

    let dir = model_dir(&app)?;
    for name in [MODEL_FILE, MODEL_PART] {
        match std::fs::remove_file(dir.join(name)) {
            Ok(()) => {}
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
            Err(e) => return Err(format!("remove speech model: {e}")),
        }
    }
    Ok(())
}

#[cfg(all(test, feature = "asr-whisper"))]
mod tests {
    use super::*;

    #[test]
    fn only_the_named_models_are_removed() {
        let dir = std::env::temp_dir().join(format!("pier-asr-model-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let other = Model {
            file: "other.bin",
            urls: &[],
            sha256: "",
            bytes: 3,
        };
        for (name, bytes) in [("other.bin", 3), ("other.bin.part", 2), (MODEL_FILE, 5)] {
            std::fs::write(dir.join(name), vec![0; bytes]).unwrap();
        }
        assert_eq!(size_in(&dir, &[&other]), 5);
        remove_in(&dir, &[&other]).unwrap();
        assert_eq!(size_in(&dir, &[&other]), 0);
        assert_eq!(size_in(&dir, &[&TINY]), 5);
        // Nothing left to remove is fine too.
        remove_in(&dir, &[&other]).unwrap();
        std::fs::remove_dir_all(&dir).unwrap();
    }
}

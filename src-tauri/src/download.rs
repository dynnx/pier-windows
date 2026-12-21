use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use futures_util::StreamExt;
use serde::Serialize;
use tauri::ipc::Channel;
use tauri::State;
use tokio::io::AsyncWriteExt;

use crate::{tape, tv_disk};

pub struct DownloadState {
    tasks: Arc<Mutex<HashMap<String, Arc<AtomicBool>>>>,
}

impl DownloadState {
    pub fn new() -> Self {
        Self {
            tasks: Arc::new(Mutex::new(HashMap::new())),
        }
    }
}

#[derive(Clone, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum DownloadEvent {
    /// `path` when the file gets another name than the one asked for.
    Started {
        total: Option<u64>,
        resumed: u64,
        #[serde(skip_serializing_if = "Option::is_none")]
        path: Option<String>,
    },
    /// Nothing moves for now: "playing" or "network".
    Waiting { reason: &'static str },
    /// A film that comes in pieces: how much of its length is here.
    Length { received: u64, seconds: f64, whole: f64 },
    Progress { received: u64, total: Option<u64> },
    Done { received: u64 },
    Error { message: String },
    Canceled { received: u64 },
}

enum DownloadEnd {
    Canceled(u64),
    Failed(String),
    /// The connection broke. What is on disk stays and the rest can follow.
    Broken(String),
    /// A video is being watched: let go of the network and the disk.
    Held,
    /// Not a file but a playlist of pieces.
    Playlist,
}

/// On a TV a download goes slowly, stands aside for what is being watched,
/// tries again by itself and never fills the storage.
const ON_TV: bool = cfg!(target_os = "android");
const RETRY_AFTER: [u64; 8] = [2, 4, 8, 15, 30, 60, 60, 60];
const STALLED: Duration = Duration::from_secs(45);

const EMIT_INTERVAL_MS: u128 = 250;
const EMIT_BYTES: u64 = 4 * 1024 * 1024;
const MIN_VIDEO_BYTES: u64 = 512 * 1024;
const BROWSER_UA: &str =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

fn total_from_content_range(value: &str) -> Option<u64> {
    value
        .rsplit('/')
        .next()
        .and_then(|s| s.trim().parse::<u64>().ok())
}

#[tauri::command]
pub async fn download_start(
    state: State<'_, DownloadState>,
    id: String,
    url: String,
    dest: String,
    headers: Option<HashMap<String, String>>,
    on_event: Channel<DownloadEvent>,
    media_kind: Option<String>,
) -> Result<(), String> {
    let cancel = Arc::new(AtomicBool::new(false));
    state
        .tasks
        .lock()
        .unwrap()
        .insert(id.clone(), cancel.clone());

    let headers = headers.unwrap_or_default();
    let audio = media_kind.as_deref() == Some("audio");
    let outcome = if ON_TV {
        run_patiently(&url, &dest, &headers, &cancel, &on_event, audio).await
    } else {
        run_download(&url, &dest, &headers, &cancel, &on_event, audio, false).await
    };
    state.tasks.lock().unwrap().remove(&id);

    match outcome {
        Ok(()) => Ok(()),
        Err(DownloadEnd::Canceled(received)) => {
            let _ = on_event.send(DownloadEvent::Canceled { received });
            Ok(())
        }
        Err(DownloadEnd::Held | DownloadEnd::Playlist) => Ok(()),
        Err(DownloadEnd::Failed(message) | DownloadEnd::Broken(message)) => {
            let _ = on_event.send(DownloadEvent::Error {
                message: message.clone(),
            });
            Err(message)
        }
    }
}

#[tauri::command]
pub fn download_cancel(state: State<'_, DownloadState>, id: String) {
    if let Some(flag) = state.tasks.lock().unwrap().get(&id) {
        flag.store(true, Ordering::Relaxed);
    }
}

async fn size_of(path: &str) -> u64 {
    tokio::fs::metadata(path).await.map_or(0, |m| m.len())
}

async fn run_patiently(
    url: &str,
    dest: &str,
    headers: &HashMap<String, String>,
    cancel: &Arc<AtomicBool>,
    on_event: &Channel<DownloadEvent>,
    audio: bool,
) -> Result<(), DownloadEnd> {
    let part = format!("{dest}.part");
    let mut tries = 0;
    loop {
        if tv_disk::held() {
            let _ = on_event.send(DownloadEvent::Waiting { reason: "playing" });
            while tv_disk::held() {
                if cancel.load(Ordering::Relaxed) {
                    return Err(DownloadEnd::Canceled(size_of(&part).await));
                }
                tokio::time::sleep(Duration::from_millis(500)).await;
            }
        }
        let before = size_of(&part).await;
        let end = run_download(url, dest, headers, cancel, on_event, audio, true).await;
        let message = match end {
            Err(DownloadEnd::Held) => continue,
            Err(DownloadEnd::Playlist) => {
                return save_playlist(url, dest, headers, cancel, on_event).await
            }
            Err(DownloadEnd::Broken(message)) => message,
            other => return other,
        };
        if size_of(&part).await > before {
            tries = 0;
        }
        let Some(wait) = RETRY_AFTER.get(tries) else {
            eprintln!("[harbor::download] gave up for now: {message}");
            return Err(DownloadEnd::Failed(tape::record::OFFLINE.into()));
        };
        tries += 1;
        let _ = on_event.send(DownloadEvent::Waiting { reason: "network" });
        tokio::select! {
            _ = wait_cancelled(cancel) => return Err(DownloadEnd::Canceled(size_of(&part).await)),
            _ = tokio::time::sleep(Duration::from_secs(*wait)) => {}
        }
    }
}

/// A film served as a playlist of pieces becomes one file and its own list.
async fn save_playlist(
    url: &str,
    dest: &str,
    headers: &HashMap<String, String>,
    cancel: &Arc<AtomicBool>,
    on_event: &Channel<DownloadEvent>,
) -> Result<(), DownloadEnd> {
    let main = std::path::Path::new(dest).with_extension("m3u8");
    let _ = on_event.send(DownloadEvent::Started {
        total: None,
        resumed: 0,
        path: Some(main.to_string_lossy().into_owned()),
    });
    let source = tape::record::Source {
        url: url.to_string(),
        headers: headers.clone(),
    };
    let received = std::sync::atomic::AtomicU64::new(0);
    let report = |p: tape::record::Progress| {
        received.store(p.bytes, Ordering::Relaxed);
        let _ = on_event.send(DownloadEvent::Length {
            received: p.bytes,
            seconds: p.seconds,
            whole: p.whole.unwrap_or(0.0),
        });
    };
    let mut tries = 0;
    loop {
        let before = received.load(Ordering::Relaxed);
        let end = tape::record::run(&source, &main, true, cancel, &report).await;
        let now = received.load(Ordering::Relaxed);
        if cancel.load(Ordering::Relaxed) {
            return Err(DownloadEnd::Canceled(now));
        }
        match end {
            Ok(()) => {
                let _ = on_event.send(DownloadEvent::Done { received: now });
                return Ok(());
            }
            Err(message) if message != tape::record::OFFLINE => {
                return Err(DownloadEnd::Failed(message))
            }
            Err(message) => {
                if now > before {
                    tries = 0;
                }
                let Some(wait) = RETRY_AFTER.get(tries) else {
                    return Err(DownloadEnd::Failed(message));
                };
                tries += 1;
                let _ = on_event.send(DownloadEvent::Waiting { reason: "network" });
                tokio::select! {
                    _ = wait_cancelled(cancel) => return Err(DownloadEnd::Canceled(now)),
                    _ = tokio::time::sleep(Duration::from_secs(*wait)) => {}
                }
            }
        }
    }
}

async fn run_download(
    url: &str,
    dest: &str,
    headers: &HashMap<String, String>,
    cancel: &Arc<AtomicBool>,
    on_event: &Channel<DownloadEvent>,
    audio: bool,
    tv: bool,
) -> Result<(), DownloadEnd> {
    let part = format!("{}.part", dest);

    if let Some(parent) = std::path::Path::new(dest).parent() {
        if !parent.as_os_str().is_empty() {
            tokio::fs::create_dir_all(parent)
                .await
                .map_err(|e| DownloadEnd::Failed(format!("create folder: {}", e)))?;
        }
    }

    let start_byte = match tokio::fs::metadata(&part).await {
        Ok(meta) => meta.len(),
        Err(_) => 0,
    };

    let mut client = reqwest::Client::builder().user_agent(BROWSER_UA);
    if tv {
        client = client
            .connect_timeout(Duration::from_secs(20))
            .read_timeout(STALLED);
    }
    let client = client
        .build()
        .map_err(|e| DownloadEnd::Failed(format!("client: {}", e)))?;
    let has = |name: &str| headers.keys().any(|k| k.eq_ignore_ascii_case(name));
    let mut req = client.get(url);
    if !has("accept") {
        req = req.header(reqwest::header::ACCEPT, "*/*");
    }
    for (k, v) in headers {
        req = req.header(k.as_str(), v.as_str());
    }
    if start_byte > 0 {
        req = req.header(reqwest::header::RANGE, format!("bytes={}-", start_byte));
    } else if !has("range") {
        req = req.header(reqwest::header::RANGE, "bytes=0-");
    }
    eprintln!(
        "[harbor::download] GET {} resume-from={}",
        log_host(url),
        start_byte
    );
    let resp = tokio::select! {
        biased;
        _ = wait_cancelled(cancel) => return Err(DownloadEnd::Canceled(start_byte)),
        r = req.send() => r.map_err(|e| DownloadEnd::Broken(format!("request: {}", e.without_url())))?,
    };
    let status = resp.status();
    eprintln!(
        "[harbor::download] status={} content-length={:?}",
        status.as_u16(),
        resp.content_length()
    );

    if status == reqwest::StatusCode::RANGE_NOT_SATISFIABLE && start_byte > 0 {
        let _ = tokio::fs::rename(&part, dest).await;
        let _ = on_event.send(DownloadEvent::Done {
            received: start_byte,
        });
        return Ok(());
    }
    if !status.is_success() {
        eprintln!(
            "[harbor::download] upstream rejected: HTTP {}",
            status.as_u16()
        );
        let message = format!("HTTP {}", status.as_u16());
        let passes = status.is_server_error() || matches!(status.as_u16(), 408 | 425 | 429);
        return Err(if passes {
            DownloadEnd::Broken(message)
        } else {
            DownloadEnd::Failed(message)
        });
    }

    let content_type = resp
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_lowercase();
    let declared = resp.content_length();
    eprintln!(
        "[harbor::download] content-type={} content-length={:?}",
        content_type, declared
    );
    if tv && !audio && (content_type.contains("mpegurl") || is_playlist(url)) {
        return Err(DownloadEnd::Playlist);
    }
    let non_video = content_type.starts_with("text/")
        || content_type.contains("html")
        || content_type.contains("json")
        || content_type.contains("xml");
    if non_video || (audio && (content_type.contains("mpegurl") || content_type.contains("dash+xml"))) || declared.map(|n| n < if audio { 1024 } else { 65_536 }).unwrap_or(false) {
        let body = resp.text().await.unwrap_or_default();
        let snippet: String = body.chars().take(500).collect();
        eprintln!(
            "[harbor::download] NON-VIDEO response ({} bytes): {}",
            body.len(),
            snippet
        );
        return Err(DownloadEnd::Failed(format!(
            "source returned a {} page, not the video: {}",
            if content_type.is_empty() {
                "small"
            } else {
                content_type.as_str()
            },
            snippet.chars().take(160).collect::<String>()
        )));
    }

    let resuming = start_byte > 0 && status == reqwest::StatusCode::PARTIAL_CONTENT;
    let total = if resuming {
        resp.headers()
            .get(reqwest::header::CONTENT_RANGE)
            .and_then(|h| h.to_str().ok())
            .and_then(total_from_content_range)
    } else {
        resp.content_length()
    };

    let mut received = if resuming { start_byte } else { 0 };
    if tv {
        // Without a size there must at least be room for something.
        let place = std::path::Path::new(dest);
        let mut more = total.map_or(64 * 1024 * 1024, |t| t.saturating_sub(received));
        if url.starts_with("http://127.0.0.1:") && !tv_disk::is_removable(place) {
            // A torrent keeps up to this much of the same film beside the copy.
            more += more.min(1536 * 1024 * 1024);
        }
        if let Some(why) = tv_disk::refuses(place, total.unwrap_or(0), more) {
            return Err(DownloadEnd::Failed(why.into()));
        }
    }
    let file = if resuming {
        tokio::fs::OpenOptions::new().append(true).open(&part).await
    } else {
        tokio::fs::File::create(&part).await
    }
    .map_err(|e| DownloadEnd::Failed(format!("open: {}", e)))?;
    let mut writer = tokio::io::BufWriter::with_capacity(1 << 20, file);

    let _ = on_event.send(DownloadEvent::Started {
        total,
        resumed: received,
        path: None,
    });

    let mut stream = resp.bytes_stream();
    let mut last = Instant::now();
    let mut since: u64 = 0;
    let mut unsynced: u64 = 0;
    let again = status == reqwest::StatusCode::PARTIAL_CONTENT;
    loop {
        // A server that cannot continue in the middle keeps its connection open
        // and waits; from any other the rest is asked for later.
        while tv && tv_disk::held() {
            if again || cancel.load(Ordering::Relaxed) {
                let _ = writer.flush().await;
                return Err(DownloadEnd::Held);
            }
            tokio::time::sleep(Duration::from_millis(500)).await;
        }
        let next = tokio::select! {
            biased;
            _ = wait_cancelled(cancel) => {
                let _ = writer.flush().await;
                return Err(DownloadEnd::Canceled(received));
            }
            n = stream.next() => n,
        };
        let Some(chunk) = next else { break };
        let bytes = match chunk {
            Ok(bytes) => bytes,
            Err(e) => {
                let _ = writer.flush().await;
                return Err(DownloadEnd::Broken(format!("stream: {}", e.without_url())));
            }
        };
        if tv {
            tokio::time::sleep(tv_disk::pace(bytes.len() as u64)).await;
        }
        writer
            .write_all(&bytes)
            .await
            .map_err(|e| DownloadEnd::Failed(tv_disk::write_problem(&e)))?;
        unsynced += bytes.len() as u64;
        if tv && unsynced >= tv_disk::SYNC_EVERY {
            unsynced = 0;
            let problem = |e: std::io::Error| DownloadEnd::Failed(tv_disk::write_problem(&e));
            writer.flush().await.map_err(problem)?;
            writer.get_ref().sync_data().await.map_err(problem)?;
            if !tv_disk::fits(std::path::Path::new(dest), tv_disk::SYNC_EVERY) {
                return Err(DownloadEnd::Failed(tv_disk::FULL.into()));
            }
        }
        received += bytes.len() as u64;
        since += bytes.len() as u64;
        // The page saves its list with every report, so a TV gets fewer of them.
        let often = if tv { 1000 } else { EMIT_INTERVAL_MS };
        if last.elapsed().as_millis() >= often || (!tv && since >= EMIT_BYTES) {
            let _ = on_event.send(DownloadEvent::Progress { received, total });
            last = Instant::now();
            since = 0;
        }
    }

    writer
        .flush()
        .await
        .map_err(|e| DownloadEnd::Failed(tv_disk::write_problem(&e)))?;
    drop(writer);
    if tv && total.is_some_and(|expected| received < expected) {
        return Err(DownloadEnd::Broken("the connection ended early".into()));
    }
    if audio && total.is_some_and(|expected| expected != received) {
        return Err(DownloadEnd::Failed("audio download was incomplete".to_string()));
    }

    if received < if audio { 1024 } else { MIN_VIDEO_BYTES } {
        eprintln!(
            "[harbor::download] refusing {} bytes (not a video file)",
            received
        );
        let _ = tokio::fs::remove_file(&part).await;
        return Err(DownloadEnd::Failed(format!(
            "source returned only {} bytes, not the video (try a different source)",
            received
        )));
    }

    tokio::fs::rename(&part, dest)
        .await
        .map_err(|e| DownloadEnd::Failed(format!("rename: {}", e)))?;

    eprintln!("[harbor::download] done {} bytes -> {}", received, dest);
    let _ = on_event.send(DownloadEvent::Progress { received, total });
    let _ = on_event.send(DownloadEvent::Done { received });
    Ok(())
}

fn is_playlist(url: &str) -> bool {
    url::Url::parse(url).is_ok_and(|u| u.path().to_ascii_lowercase().ends_with(".m3u8"))
}

async fn wait_cancelled(cancel: &Arc<AtomicBool>) {
    while !cancel.load(Ordering::Relaxed) {
        tokio::time::sleep(Duration::from_millis(150)).await;
    }
}

fn log_host(url: &str) -> String {
    match url.split_once("://") {
        Some((scheme, rest)) => format!("{}://{}/…", scheme, rest.split('/').next().unwrap_or("")),
        None => url.chars().take(48).collect(),
    }
}

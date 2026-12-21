//! Hands a backup of this television to a phone and takes one back.
//!
//! It only listens while the Backup screen is open, and only to an address with a
//! long random word in it, which is the code on the television.

use std::net::SocketAddr;
use std::sync::{Arc, Mutex, OnceLock};

use axum::body::Body;
use axum::extract::{DefaultBodyLimit, Path, State};
use axum::http::{header, Response, StatusCode};
use axum::routing::get;
use axum::Router;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};
use tokio::sync::oneshot;

/// Backgrounds travel inside a backup, so one can be a few megabytes.
const MAX_FILE: usize = 24 * 1024 * 1024;
const EVENT: &str = "backup-desk://file";

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupOffer {
    /// The page the phone sees, already in the viewer's language.
    page: String,
    file: String,
    file_name: String,
}

#[derive(Serialize)]
pub struct BackupDesk {
    port: u16,
    word: String,
}

struct Desk {
    word: String,
    offer: BackupOffer,
    received: Box<dyn Fn(String) + Send + Sync>,
}

/// The desk that is open now: its word, and what closes it when dropped.
type OpenDesk = Option<(String, oneshot::Sender<()>)>;

fn open_desk() -> &'static Mutex<OpenDesk> {
    static OPEN: OnceLock<Mutex<OpenDesk>> = OnceLock::new();
    OPEN.get_or_init(Default::default)
}

fn answer(status: StatusCode, kind: &str, body: impl Into<Body>) -> Response<Body> {
    Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, kind)
        .header(header::CACHE_CONTROL, "no-store")
        .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff")
        .header(header::REFERRER_POLICY, "no-referrer")
        .body(body.into())
        .unwrap_or_default()
}

fn missing() -> Response<Body> {
    answer(StatusCode::NOT_FOUND, "text/plain", "")
}

async fn page(State(desk): State<Arc<Desk>>, Path(word): Path<String>) -> Response<Body> {
    if word != desk.word {
        return missing();
    }
    answer(StatusCode::OK, "text/html; charset=utf-8", desk.offer.page.clone())
}

async fn file(State(desk): State<Arc<Desk>>, Path(word): Path<String>) -> Response<Body> {
    if word != desk.word {
        return missing();
    }
    let mut response = answer(StatusCode::OK, "application/json", desk.offer.file.clone());
    if let Ok(value) =
        format!("attachment; filename=\"{}\"", desk.offer.file_name).parse()
    {
        response.headers_mut().insert(header::CONTENT_DISPOSITION, value);
    }
    response
}

async fn receive(
    State(desk): State<Arc<Desk>>,
    Path(word): Path<String>,
    text: String,
) -> Response<Body> {
    if word != desk.word {
        return missing();
    }
    (desk.received)(text);
    answer(StatusCode::NO_CONTENT, "text/plain", "")
}

fn router(desk: Desk) -> Router {
    Router::new()
        .route("/{word}", get(page).post(receive))
        .route("/{word}/file", get(file))
        .layer(DefaultBodyLimit::max(MAX_FILE))
        .with_state(Arc::new(desk))
}

#[tauri::command]
pub async fn backup_desk_open(app: AppHandle, offer: BackupOffer) -> Result<BackupDesk, String> {
    let plain = |c: char| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_');
    if offer.file_name.is_empty() || !offer.file_name.chars().all(plain) {
        return Err("bad file name".into());
    }
    let listener = tokio::net::TcpListener::bind(SocketAddr::from(([0, 0, 0, 0], 0)))
        .await
        .map_err(|error| error.to_string())?;
    let port = listener.local_addr().map_err(|error| error.to_string())?.port();
    let word = uuid::Uuid::new_v4().simple().to_string();
    let router = router(Desk {
        word: word.clone(),
        offer,
        received: Box::new(move |text| {
            let _ = app.emit(EVENT, text);
        }),
    });
    let (close, closed) = oneshot::channel::<()>();
    *open_desk().lock().unwrap() = Some((word.clone(), close));
    tauri::async_runtime::spawn(async move {
        // Closed for good when the screen is left, also for a phone still holding the line.
        tokio::select! {
            _ = async { axum::serve(listener, router).await } => {}
            _ = closed => {}
        }
    });
    Ok(BackupDesk { port, word })
}

/// Only its own desk, so a page that is left late cannot close the next one's.
#[tauri::command]
pub fn backup_desk_close(word: String) {
    let mut open = open_desk().lock().unwrap();
    if open.as_ref().is_some_and(|(current, _)| *current == word) {
        open.take();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    async fn desk() -> (String, Arc<Mutex<Vec<String>>>) {
        let got = Arc::new(Mutex::new(Vec::new()));
        let kept = got.clone();
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = format!("http://{}", listener.local_addr().unwrap());
        let router = router(Desk {
            word: "abc".into(),
            offer: BackupOffer {
                page: "<p>hello</p>".into(),
                file: "{\"format\":\"harbor-backup\"}".into(),
                file_name: "pier-tv.json".into(),
            },
            received: Box::new(move |text| kept.lock().unwrap().push(text)),
        });
        tokio::spawn(async move { axum::serve(listener, router).await });
        (address, got)
    }

    #[tokio::test]
    async fn only_the_right_word_opens_the_desk() {
        let (address, got) = desk().await;
        let http = reqwest::Client::new();
        for path in ["/", "/abd", "/abd/file", "/abc/other"] {
            let reply = http.get(format!("{address}{path}")).send().await.unwrap();
            assert_eq!(reply.status(), 404, "{path}");
        }
        let reply = http.post(format!("{address}/abd")).body("{}").send().await.unwrap();
        assert_eq!(reply.status(), 404);
        assert!(got.lock().unwrap().is_empty());
    }

    #[tokio::test]
    async fn a_backup_goes_out_as_a_file_and_comes_back() {
        let (address, got) = desk().await;
        let http = reqwest::Client::new();
        let page = http.get(format!("{address}/abc")).send().await.unwrap();
        assert_eq!(page.text().await.unwrap(), "<p>hello</p>");
        let file = http.get(format!("{address}/abc/file")).send().await.unwrap();
        assert_eq!(
            file.headers()["content-disposition"],
            "attachment; filename=\"pier-tv.json\""
        );
        let text = file.text().await.unwrap();
        // A backup with a background in it is larger than what axum takes on its own.
        let large = format!("{text}{}", " ".repeat(3 * 1024 * 1024));
        let sent = http.post(format!("{address}/abc")).body(large.clone()).send().await.unwrap();
        assert_eq!(sent.status(), 204);
        assert_eq!(*got.lock().unwrap(), vec![large]);
    }
}

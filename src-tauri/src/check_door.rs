//! Only in builds made with the `check` feature, never in the app itself: lets a script ask the
//! running page questions, and keeps the page drawing while other windows cover it.
//!
//! `HARBOR_CHECK_DIR/ask.js` is run as the body of an async function; what it returns is written
//! to `HARBOR_CHECK_DIR/answer.json`. On Windows a file named `HARBOR_CHECK_DIR/shoot` asks for a
//! picture of the page, written to `page.png`: no screen is needed, so it works over SSH.

use std::time::Duration;
use tauri::{AppHandle, Listener, Manager};

const ANSWER_EVENT: &str = "harbor-check-answer";

/// Windows stops drawing a page whose window is covered, or whose session has no screen.
/// The whole list of features is here because a second list replaces the first.
#[cfg(windows)]
pub fn prepare() {
    const ENV: &str = "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS";
    const FLAGS: &str = "--disable-features=HardwareMediaKeyHandling,CalculateNativeWinOcclusion \
         --disable-backgrounding-occluded-windows --disable-renderer-backgrounding \
         --disable-background-timer-throttling";
    if std::env::var_os("HARBOR_CHECK_DIR").is_none() {
        return;
    }
    let existing = std::env::var(ENV).unwrap_or_default();
    std::env::set_var(ENV, format!("{existing} {FLAGS}").trim());
}

#[cfg(windows)]
fn shoot(window: &tauri::WebviewWindow, dir: &std::path::Path) {
    use webview2_com::CapturePreviewCompletedHandler;
    use webview2_com::Microsoft::Web::WebView2::Win32::COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT_PNG;
    use windows::core::HSTRING;
    use windows::Win32::System::Com::{STGM_CREATE, STGM_SHARE_EXCLUSIVE, STGM_WRITE};
    use windows::Win32::UI::Shell::SHCreateStreamOnFileEx;
    let (half, whole) = (dir.join("page.half"), dir.join("page.png"));
    let _ = window.with_webview(move |webview| {
        let asked = (|| unsafe {
            let page = webview.controller().CoreWebView2()?;
            let mode = STGM_CREATE | STGM_WRITE | STGM_SHARE_EXCLUSIVE;
            let name = HSTRING::from(half.as_os_str());
            let file = SHCreateStreamOnFileEx(&name, mode.0, 0x80, true, None)?;
            let written = file.clone();
            page.CapturePreview(
                COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT_PNG,
                &file,
                &CapturePreviewCompletedHandler::create(Box::new(move |result| {
                    let _ = written.Commit(Default::default());
                    drop(written);
                    // The web view lets go of the file only after this returns.
                    std::thread::spawn(move || match result {
                        Ok(()) => put(&half, &whole),
                        Err(error) => eprintln!("[check] no picture: {error}"),
                    });
                    Ok(())
                })),
            )
        })();
        if let Err(error) = asked {
            let error: windows::core::Error = error;
            eprintln!("[check] no picture: {error}");
        }
    });
}

/// On Windows a script reading the last file stops the rename for a moment.
fn put(half: &std::path::Path, whole: &std::path::Path) {
    for _ in 0..40 {
        if std::fs::rename(half, whole).is_ok() {
            return;
        }
        std::thread::sleep(Duration::from_millis(50));
    }
}

pub fn install(app: &AppHandle) {
    let Some(dir) = std::env::var_os("HARBOR_CHECK_DIR").map(std::path::PathBuf::from) else {
        return;
    };
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    #[cfg(target_os = "macos")]
    let _ = window.with_webview(|webview| unsafe {
        let view = webview.inner() as *mut objc2::runtime::AnyObject;
        let _: () = objc2::msg_send![view, _setWindowOcclusionDetectionEnabled: false];
    });
    let answer = dir.join("answer.json");
    app.listen_any(ANSWER_EVENT, move |event| {
        let half = answer.with_extension("half");
        if std::fs::write(&half, event.payload()).is_ok() {
            put(&half, &answer);
        }
    });
    std::thread::spawn(move || {
        let ask = dir.join("ask.js");
        loop {
            std::thread::sleep(Duration::from_millis(150));
            #[cfg(windows)]
            if std::fs::remove_file(dir.join("shoot")).is_ok() {
                shoot(&window, &dir);
            }
            let Ok(script) = std::fs::read_to_string(&ask) else {
                continue;
            };
            // Still being written, or held by a virus scanner: the next turn reads it.
            if std::fs::remove_file(&ask).is_err() {
                continue;
            }
            let script = script.trim_start_matches('\u{feff}');
            let _ = window.eval(format!(
                "(async()=>{{let payload;try{{payload={{ok:await(async()=>{{{script}\n}})()??null}}}}\
                 catch(error){{payload={{error:String(error&&error.stack||error)}}}}\
                 window.__TAURI_INTERNALS__.invoke('plugin:event|emit',{{event:'{ANSWER_EVENT}',payload}})}})()"
            ));
        }
    });
}

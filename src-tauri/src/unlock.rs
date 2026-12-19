//! Touch ID (macos/Unlock.swift) or Windows Hello for Harbor's own locks. The PIN always works too.

#[cfg(target_os = "macos")]
mod mac {
    use std::collections::HashMap;
    use std::ffi::{c_char, CString};
    use std::sync::{Mutex, OnceLock};
    use tokio::sync::oneshot;

    extern "C" {
        fn harbor_unlock_available() -> bool;
        fn harbor_unlock_ask(reason: *const c_char, id: i64, answer: extern "C" fn(i64, bool));
    }

    fn waiting() -> &'static Mutex<HashMap<i64, oneshot::Sender<bool>>> {
        static WAITING: OnceLock<Mutex<HashMap<i64, oneshot::Sender<bool>>>> = OnceLock::new();
        WAITING.get_or_init(Default::default)
    }

    extern "C" fn answered(id: i64, ok: bool) {
        if let Some(sender) = waiting().lock().ok().and_then(|mut w| w.remove(&id)) {
            let _ = sender.send(ok);
        }
    }

    pub fn available() -> bool {
        // SAFETY: no arguments.
        unsafe { harbor_unlock_available() }
    }

    pub async fn ask(reason: String) -> bool {
        static NEXT: std::sync::atomic::AtomicI64 = std::sync::atomic::AtomicI64::new(1);
        let id = NEXT.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        let (sender, receiver) = oneshot::channel();
        {
            let Ok(reason) = CString::new(reason) else {
                return false;
            };
            if let Ok(mut w) = waiting().lock() {
                w.insert(id, sender);
            }
            // SAFETY: the string is copied before the call returns.
            unsafe { harbor_unlock_ask(reason.as_ptr(), id, answered) };
        }
        receiver.await.unwrap_or(false)
    }
}

#[cfg(windows)]
mod hello {
    use tauri::Manager;
    use windows::core::{factory, HSTRING};
    use windows::Security::Credentials::UI::{
        UserConsentVerificationResult, UserConsentVerifier, UserConsentVerifierAvailability,
    };
    use windows::Win32::Foundation::HWND;
    use windows::Win32::System::WinRT::IUserConsentVerifierInterop;
    use windows_future::IAsyncOperation;

    /// Set up and allowed. A reader that is busy right now is still there.
    pub fn ready(state: UserConsentVerifierAvailability) -> bool {
        matches!(
            state,
            UserConsentVerifierAvailability::Available
                | UserConsentVerifierAvailability::DeviceBusy
        )
    }

    /// Only a real yes opens Harbor: cancelled, busy, used up or switched off all stay shut.
    pub fn opens(answer: UserConsentVerificationResult) -> bool {
        answer == UserConsentVerificationResult::Verified
    }

    /// Blocks for a moment.
    pub fn available() -> bool {
        UserConsentVerifier::CheckAvailabilityAsync()
            .and_then(|asked| asked.join())
            .is_ok_and(ready)
    }

    fn verify(window: isize, reason: &str) -> windows::core::Result<bool> {
        let verifier = factory::<UserConsentVerifier, IUserConsentVerifierInterop>()?;
        // SAFETY: the handle is the main window's, which lives as long as Harbor does.
        let asked: IAsyncOperation<UserConsentVerificationResult> = unsafe {
            verifier.RequestVerificationForWindowAsync(
                HWND(window as *mut std::ffi::c_void),
                &HSTRING::from(reason),
            )?
        };
        asked.join().map(opens)
    }

    pub async fn ask(app: tauri::AppHandle, reason: String) -> bool {
        let Some(window) = app.get_webview_window("main") else {
            return false;
        };
        // Harbor may start in the tray: ask once its window is on the screen, not out of nowhere.
        while !window.is_visible().unwrap_or(true) || window.is_minimized().unwrap_or(false) {
            tokio::time::sleep(std::time::Duration::from_millis(250)).await;
        }
        let Ok(handle) = window.hwnd().map(|hwnd| hwnd.0 as isize) else {
            return false;
        };
        tokio::task::spawn_blocking(move || verify(handle, &reason))
            .await
            .is_ok_and(|answer| {
                answer.unwrap_or_else(|error| {
                    eprintln!("[harbor::unlock] Windows Hello failed: {error}");
                    false
                })
            })
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        #[test]
        fn offers_hello_only_when_it_is_set_up() {
            assert!(ready(UserConsentVerifierAvailability::Available));
            assert!(ready(UserConsentVerifierAvailability::DeviceBusy));
            assert!(!ready(UserConsentVerifierAvailability::DeviceNotPresent));
            assert!(!ready(UserConsentVerifierAvailability::NotConfiguredForUser));
            assert!(!ready(UserConsentVerifierAvailability::DisabledByPolicy));
        }

        #[test]
        fn only_a_verified_answer_opens() {
            assert!(opens(UserConsentVerificationResult::Verified));
            for answer in [
                UserConsentVerificationResult::Canceled,
                UserConsentVerificationResult::RetriesExhausted,
                UserConsentVerificationResult::DeviceBusy,
                UserConsentVerificationResult::DeviceNotPresent,
                UserConsentVerificationResult::NotConfiguredForUser,
                UserConsentVerificationResult::DisabledByPolicy,
            ] {
                assert!(!opens(answer));
            }
        }
    }
}

// Windows answers over COM, so there it runs off the window's thread.
#[cfg_attr(windows, tauri::command(async))]
#[cfg_attr(not(windows), tauri::command)]
pub fn unlock_available() -> bool {
    #[cfg(target_os = "macos")]
    return mac::available();
    #[cfg(windows)]
    return hello::available();
    #[cfg(not(any(target_os = "macos", windows)))]
    false
}

/// On the Mac `reason` completes "Harbor is trying to …"; Windows shows it as it is.
#[tauri::command]
pub async fn unlock_ask(app: tauri::AppHandle, reason: String) -> bool {
    #[cfg(target_os = "macos")]
    {
        let _ = app;
        mac::ask(reason).await
    }
    #[cfg(windows)]
    {
        hello::ask(app, reason).await
    }
    #[cfg(not(any(target_os = "macos", windows)))]
    {
        let _ = (app, reason);
        false
    }
}

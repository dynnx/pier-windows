//! Windows 11 opens its snap layouts menu over a window's own maximise button, and finds that
//! button by asking the window under the pointer whether it is one. The web view cannot answer, so
//! an unpainted child window lies over the button the page drew and answers for it. Windows
//! Terminal does the same. Windows 10 has no such menu and never gets the child.

use std::sync::atomic::{AtomicBool, AtomicIsize, Ordering};
use std::sync::OnceLock;

use tauri::{AppHandle, Emitter, Manager};
use windows::core::{w, PCWSTR};
use windows::Win32::Foundation::{HINSTANCE, HWND, LPARAM, LRESULT, WPARAM};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::Input::KeyboardAndMouse::{
    TrackMouseEvent, TME_LEAVE, TME_NONCLIENT, TRACKMOUSEEVENT,
};
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, GetParent, IsWindow, IsZoomed, PostMessageW, RegisterClassExW,
    SetWindowPos, ShowWindow, HTMAXBUTTON, HWND_TOP, SC_MAXIMIZE, SC_RESTORE, SWP_NOACTIVATE,
    SWP_NOOWNERZORDER, SWP_SHOWWINDOW, SW_HIDE, WINDOW_EX_STYLE, WM_ERASEBKGND, WM_NCHITTEST,
    WM_NCLBUTTONDBLCLK, WM_NCLBUTTONDOWN, WM_NCLBUTTONUP, WM_NCMOUSEMOVE, WM_NCRBUTTONDOWN,
    WM_NCRBUTTONUP, WM_SYSCOMMAND, WNDCLASSEXW, WS_CHILD, WS_CLIPSIBLINGS,
};

const CLASS: PCWSTR = w!("PierSnapButton");
const HOVER_EVENT: &str = "harbor://snap-button-hover";
const WM_NCMOUSELEAVE: u32 = 0x02A2;
const FIRST_WINDOWS_11: u32 = 22000;

static APP: OnceLock<AppHandle> = OnceLock::new();
static CHILD: AtomicIsize = AtomicIsize::new(0);
static HOVER: AtomicBool = AtomicBool::new(false);
static PRESSED: AtomicBool = AtomicBool::new(false);

/// Where the visible maximise button is, in physical pixels of the window's client area.
#[derive(Clone, Copy, serde::Deserialize)]
pub struct ButtonRect {
    x: i32,
    y: i32,
    width: i32,
    height: i32,
}

/// The page reports its maximise button here whenever it moves, and nothing while none is showing.
#[tauri::command]
pub fn snap_button_place(app: AppHandle, rect: Option<ButtonRect>) {
    if !has_snap_menu() {
        return;
    }
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || place(&handle, rect));
}

fn has_snap_menu() -> bool {
    static NEW_ENOUGH: OnceLock<bool> = OnceLock::new();
    *NEW_ENOUGH.get_or_init(|| {
        let version = tauri_plugin_os::version().to_string();
        let build = version.split('.').nth(2).and_then(|part| part.parse().ok());
        build.unwrap_or(0u32) >= FIRST_WINDOWS_11
    })
}

fn place(app: &AppHandle, rect: Option<ButtonRect>) {
    let rect = rect.filter(|r| r.width > 0 && r.height > 0);
    let existing = HWND(CHILD.load(Ordering::Relaxed) as *mut _);
    let alive = !existing.0.is_null() && unsafe { IsWindow(Some(existing)) }.as_bool();
    let Some(rect) = rect else {
        if alive {
            unsafe {
                let _ = ShowWindow(existing, SW_HIDE);
            }
        }
        set_hover(false);
        return;
    };
    let child = if alive {
        existing
    } else {
        match create(app) {
            Some(child) => child,
            None => return,
        }
    };
    unsafe {
        let _ = SetWindowPos(
            child,
            Some(HWND_TOP),
            rect.x,
            rect.y,
            rect.width,
            rect.height,
            SWP_NOACTIVATE | SWP_NOOWNERZORDER | SWP_SHOWWINDOW,
        );
    }
}

fn create(app: &AppHandle) -> Option<HWND> {
    let parent = app.get_webview_window("main")?.hwnd().ok()?;
    let _ = APP.set(app.clone());
    unsafe {
        let instance = HINSTANCE(GetModuleHandleW(None).ok()?.0);
        // Registering it a second time fails and changes nothing.
        RegisterClassExW(&WNDCLASSEXW {
            cbSize: std::mem::size_of::<WNDCLASSEXW>() as u32,
            lpfnWndProc: Some(button_proc),
            hInstance: instance,
            lpszClassName: CLASS,
            ..Default::default()
        });
        match CreateWindowExW(
            WINDOW_EX_STYLE::default(),
            CLASS,
            PCWSTR::null(),
            WS_CHILD | WS_CLIPSIBLINGS,
            0,
            0,
            0,
            0,
            Some(parent),
            None,
            Some(instance),
            None,
        ) {
            Ok(child) => {
                CHILD.store(child.0 as isize, Ordering::Relaxed);
                Some(child)
            }
            Err(error) => {
                eprintln!("[harbor::snap] button window failed: {error}");
                None
            }
        }
    }
}

/// The pointer never reaches the page here, so the page is told when to light its button up.
fn set_hover(on: bool) {
    if !on {
        PRESSED.store(false, Ordering::Relaxed);
    }
    if HOVER.swap(on, Ordering::Relaxed) != on {
        if let Some(app) = APP.get() {
            let _ = app.emit_to("main", HOVER_EVENT, on);
        }
    }
}

unsafe extern "system" fn button_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    match msg {
        WM_NCHITTEST => return LRESULT(HTMAXBUTTON as isize),
        WM_ERASEBKGND => return LRESULT(1),
        WM_NCMOUSEMOVE => {
            if !HOVER.load(Ordering::Relaxed) {
                let mut track = TRACKMOUSEEVENT {
                    cbSize: std::mem::size_of::<TRACKMOUSEEVENT>() as u32,
                    dwFlags: TME_LEAVE | TME_NONCLIENT,
                    hwndTrack: hwnd,
                    dwHoverTime: 0,
                };
                let _ = TrackMouseEvent(&mut track);
                set_hover(true);
            }
            // Windows opens the snap menu from its own handling of this one.
            return DefWindowProcW(hwnd, msg, wparam, lparam);
        }
        WM_NCMOUSELEAVE => {
            set_hover(false);
            return DefWindowProcW(hwnd, msg, wparam, lparam);
        }
        WM_NCLBUTTONDOWN | WM_NCLBUTTONDBLCLK => {
            PRESSED.store(true, Ordering::Relaxed);
            return LRESULT(0);
        }
        WM_NCLBUTTONUP => {
            if PRESSED.swap(false, Ordering::Relaxed) {
                if let Ok(parent) = GetParent(hwnd) {
                    let action = if IsZoomed(parent).as_bool() {
                        SC_RESTORE
                    } else {
                        SC_MAXIMIZE
                    };
                    let _ = PostMessageW(
                        Some(parent),
                        WM_SYSCOMMAND,
                        WPARAM(action as usize),
                        LPARAM(0),
                    );
                }
            }
            return LRESULT(0);
        }
        WM_NCRBUTTONDOWN | WM_NCRBUTTONUP => return LRESULT(0),
        _ => {}
    }
    DefWindowProcW(hwnd, msg, wparam, lparam)
}

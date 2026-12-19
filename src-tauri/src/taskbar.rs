#![cfg(target_os = "windows")]

use std::sync::atomic::{AtomicBool, AtomicIsize, AtomicU32, Ordering};
use std::sync::{Mutex, OnceLock};
use tauri::{AppHandle, Emitter, Manager};
use windows::core::PCWSTR;
use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
use windows::Win32::System::Com::{CoCreateInstance, CLSCTX_ALL};
use windows::Win32::UI::Shell::{
    DefSubclassProc, ITaskbarList3, SetWindowSubclass, TaskbarList, THUMBBUTTON, THUMBBUTTONMASK,
    THBF_DISABLED, THBF_ENABLED, THBF_HIDDEN, THBN_CLICKED, THB_FLAGS, THB_ICON, THB_TOOLTIP,
};
use windows::Win32::UI::WindowsAndMessaging::{
    CreateIconFromResourceEx, DestroyIcon, GetSystemMetrics, PostMessageW, RegisterWindowMessageW,
    SendMessageW, HICON, ICON_BIG, ICON_SMALL, LR_DEFAULTCOLOR, SM_CXICON, SM_CXSMICON, WM_APP,
    WM_COMMAND, WM_SETICON,
};

const SUBCLASS_ID: usize = 0x4842_5442;
const WM_SYNC: u32 = WM_APP + 0x42;
const WM_ART: u32 = WM_APP + 0x43;
pub const EVENT: &str = "harbor://taskbar-button";

const ID_FAV: u32 = 1;
const ID_BACK: u32 = 2;
const ID_PREV: u32 = 3;
const ID_TOGGLE: u32 = 4;
const ID_NEXT: u32 = 5;
const ID_FWD: u32 = 6;
const ID_MUTE: u32 = 7;

const ICO_FAV: &[u8] = include_bytes!("../icons/thumbbar/fav.ico");
const ICO_BACK: &[u8] = include_bytes!("../icons/thumbbar/back.ico");
const ICO_PREV: &[u8] = include_bytes!("../icons/thumbbar/prev.ico");
const ICO_PLAY: &[u8] = include_bytes!("../icons/thumbbar/play.ico");
const ICO_PAUSE: &[u8] = include_bytes!("../icons/thumbbar/pause.ico");
const ICO_NEXT: &[u8] = include_bytes!("../icons/thumbbar/next.ico");
const ICO_FWD: &[u8] = include_bytes!("../icons/thumbbar/fwd.ico");
const ICO_MUTE: &[u8] = include_bytes!("../icons/thumbbar/mute.ico");
const ICO_SOUND: &[u8] = include_bytes!("../icons/thumbbar/sound.ico");
const ICO_FAV_OFF: &[u8] = include_bytes!("../icons/thumbbar/fav-off.ico");

static HANDLE: OnceLock<AppHandle> = OnceLock::new();
static HWND_RAW: AtomicIsize = AtomicIsize::new(0);
static ADDED: AtomicBool = AtomicBool::new(false);
static BUTTON_CREATED_MSG: AtomicU32 = AtomicU32::new(0);
static WANT_PLAYING: AtomicBool = AtomicBool::new(false);
static WANT_LIKED: AtomicBool = AtomicBool::new(false);
static WANT_MUTED: AtomicBool = AtomicBool::new(false);
/// While a video is open the buttons are its own; the music's come back after it.
static VIDEO: Mutex<Option<Video>> = Mutex::new(None);
static APPLIED: Mutex<Option<Shown>> = Mutex::new(None);
static NEXT_SMALL: AtomicIsize = AtomicIsize::new(-1);
static NEXT_BIG: AtomicIsize = AtomicIsize::new(-1);
static OWNED_SMALL: AtomicIsize = AtomicIsize::new(0);
static OWNED_BIG: AtomicIsize = AtomicIsize::new(0);
static ART_REQUEST: AtomicU32 = AtomicU32::new(0);

#[derive(Clone, Copy, PartialEq)]
pub struct Video {
    pub playing: bool,
    pub previous: bool,
    pub next: bool,
    pub jumps: bool,
    pub step: u32,
}

#[derive(Clone, Copy, PartialEq)]
struct Shown {
    playing: bool,
    liked: bool,
    muted: bool,
    video: Option<Video>,
}

struct Bar(ITaskbarList3);
unsafe impl Send for Bar {}
unsafe impl Sync for Bar {}
static BAR: OnceLock<Bar> = OnceLock::new();

struct Icons([HICON; 10]);
unsafe impl Send for Icons {}
unsafe impl Sync for Icons {}
static ICONS: OnceLock<Icons> = OnceLock::new();

fn icon(bytes: &'static [u8]) -> HICON {
    if bytes.len() < 22 {
        return HICON::default();
    }
    let offset = u32::from_le_bytes([bytes[18], bytes[19], bytes[20], bytes[21]]) as usize;
    let start = if offset > 0 && offset < bytes.len() { offset } else { 22 };
    unsafe {
        CreateIconFromResourceEx(&bytes[start..], true, 0x0003_0000, 16, 16, LR_DEFAULTCOLOR)
            .unwrap_or_default()
    }
}

fn icons() -> &'static Icons {
    ICONS.get_or_init(|| {
        Icons([
            icon(ICO_FAV),
            icon(ICO_BACK),
            icon(ICO_PREV),
            icon(ICO_PLAY),
            icon(ICO_PAUSE),
            icon(ICO_NEXT),
            icon(ICO_FWD),
            icon(ICO_MUTE),
            icon(ICO_SOUND),
            icon(ICO_FAV_OFF),
        ])
    })
}

fn utf16(text: &str) -> Vec<u16> {
    text.encode_utf16().chain(std::iter::once(0)).collect()
}

fn label(text: &str) -> [u16; 260] {
    let mut buf = [0u16; 260];
    for (slot, unit) in buf.iter_mut().zip(text.encode_utf16().take(259)) {
        *slot = unit;
    }
    buf
}

fn button(id: u32, ico: HICON, tip: &str) -> THUMBBUTTON {
    THUMBBUTTON {
        dwMask: THUMBBUTTONMASK(THB_ICON.0 | THB_TOOLTIP.0 | THB_FLAGS.0),
        iId: id,
        iBitmap: 0,
        hIcon: ico,
        szTip: label(tip),
        dwFlags: THBF_ENABLED,
    }
}

fn buttons(shown: Shown) -> [THUMBBUTTON; 7] {
    let ico = icons();
    let Shown { playing, liked, muted, video } = shown;
    let step = video.map_or(30, |video| video.step);
    let mut set = [
        button(
            ID_FAV,
            if liked { ico.0[0] } else { ico.0[9] },
            if liked { "Remove from liked" } else { "Like" },
        ),
        button(ID_BACK, ico.0[1], &format!("Back {step} seconds")),
        button(ID_PREV, ico.0[2], "Previous"),
        button(
            ID_TOGGLE,
            if playing { ico.0[4] } else { ico.0[3] },
            if playing { "Pause" } else { "Play" },
        ),
        button(ID_NEXT, ico.0[5], "Next"),
        button(ID_FWD, ico.0[6], &format!("Forward {step} seconds")),
        button(
            ID_MUTE,
            if muted { ico.0[7] } else { ico.0[8] },
            if muted { "Unmute" } else { "Mute" },
        ),
    ];
    if let Some(video) = video {
        for one in &mut set {
            one.dwFlags = match one.iId {
                ID_FAV | ID_MUTE => THBF_HIDDEN,
                ID_PREV if !video.previous => THBF_DISABLED,
                ID_NEXT if !video.next => THBF_DISABLED,
                ID_BACK | ID_FWD if !video.jumps => THBF_DISABLED,
                _ => THBF_ENABLED,
            };
        }
    }
    set
}

fn apply() {
    let Some(bar) = BAR.get() else {
        return;
    };
    let raw = HWND_RAW.load(Ordering::Relaxed);
    if raw == 0 {
        return;
    }
    let hwnd = HWND(raw as *mut std::ffi::c_void);
    let video = *VIDEO.lock().unwrap_or_else(|e| e.into_inner());
    let shown = Shown {
        playing: video.map_or_else(|| WANT_PLAYING.load(Ordering::Relaxed), |video| video.playing),
        liked: WANT_LIKED.load(Ordering::Relaxed),
        muted: WANT_MUTED.load(Ordering::Relaxed),
        video,
    };
    let added = ADDED.load(Ordering::Relaxed);
    // Never held during the calls below: they may let another message in here first.
    let applied = || APPLIED.lock().unwrap_or_else(|e| e.into_inner());
    if added && *applied() == Some(shown) {
        return;
    }
    let set = buttons(shown);
    unsafe {
        if added {
            if bar.0.ThumbBarUpdateButtons(hwnd, &set).is_ok() {
                *applied() = Some(shown);
            }
        } else if bar.0.ThumbBarAddButtons(hwnd, &set).is_ok() {
            ADDED.store(true, Ordering::Relaxed);
            *applied() = Some(shown);
        }
    }
}

unsafe extern "system" fn subclass_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
    _id: usize,
    _data: usize,
) -> LRESULT {
    if msg == WM_SYNC {
        apply();
        return LRESULT(0);
    }
    if msg == WM_ART {
        apply_art(hwnd);
        return LRESULT(0);
    }
    let created = BUTTON_CREATED_MSG.load(Ordering::Relaxed);
    if created != 0 && msg == created {
        ADDED.store(false, Ordering::Relaxed);
        *APPLIED.lock().unwrap_or_else(|e| e.into_inner()) = None;
        apply();
    }
    if msg == WM_COMMAND {
        let high = ((wparam.0 >> 16) & 0xffff) as u32;
        if high == THBN_CLICKED {
            let action = match (wparam.0 & 0xffff) as u32 {
                ID_FAV => Some("like"),
                ID_BACK => Some("back"),
                ID_PREV => Some("previous"),
                ID_TOGGLE => Some("toggle"),
                ID_NEXT => Some("next"),
                ID_FWD => Some("forward"),
                ID_MUTE => Some("mute"),
                _ => None,
            };
            if let Some(action) = action {
                if let Some(app) = HANDLE.get() {
                    let _ = app.emit(EVENT, action);
                }
                return LRESULT(0);
            }
        }
    }
    DefSubclassProc(hwnd, msg, wparam, lparam)
}

pub fn init(app: &AppHandle) {
    let _ = HANDLE.set(app.clone());
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    let Ok(handle) = window.hwnd() else {
        return;
    };
    HWND_RAW.store(handle.0 as isize, Ordering::Relaxed);
    unsafe {
        let name = utf16("TaskbarButtonCreated");
        BUTTON_CREATED_MSG.store(
            RegisterWindowMessageW(PCWSTR(name.as_ptr())),
            Ordering::Relaxed,
        );
        let _ = SetWindowSubclass(handle, Some(subclass_proc), SUBCLASS_ID, 0);
        match CoCreateInstance::<_, ITaskbarList3>(&TaskbarList, None, CLSCTX_ALL) {
            Ok(bar) => {
                if bar.HrInit().is_ok() {
                    let _ = BAR.set(Bar(bar));
                    apply();
                }
            }
            Err(error) => eprintln!("[harbor::taskbar] taskbar list unavailable: {error}"),
        }
    }
}

pub fn update(playing: bool, liked: bool, muted: bool) {
    WANT_PLAYING.store(playing, Ordering::Relaxed);
    WANT_LIKED.store(liked, Ordering::Relaxed);
    WANT_MUTED.store(muted, Ordering::Relaxed);
    ask_to_apply();
}

pub fn set_video(video: Option<Video>) {
    *VIDEO.lock().unwrap_or_else(|e| e.into_inner()) = video;
    ask_to_apply();
}

fn ask_to_apply() {
    let raw = HWND_RAW.load(Ordering::Relaxed);
    if raw == 0 {
        return;
    }
    unsafe {
        let _ = PostMessageW(
            Some(HWND(raw as *mut std::ffi::c_void)),
            WM_SYNC,
            WPARAM(0),
            LPARAM(0),
        );
    }
}

pub fn set_playing(playing: bool) {
    update(
        playing,
        WANT_LIKED.load(Ordering::Relaxed),
        WANT_MUTED.load(Ordering::Relaxed),
    );
}

fn hicon_from_rgba(rgba: &[u8], size: u32) -> Option<HICON> {
    let side = size as usize;
    if rgba.len() < side * side * 4 {
        return None;
    }
    let mask_stride = size.div_ceil(32) as usize * 4;
    let mut dib = Vec::with_capacity(40 + side * side * 4 + mask_stride * side);
    dib.extend_from_slice(&40u32.to_le_bytes());
    dib.extend_from_slice(&(size as i32).to_le_bytes());
    dib.extend_from_slice(&(size as i32 * 2).to_le_bytes());
    dib.extend_from_slice(&1u16.to_le_bytes());
    dib.extend_from_slice(&32u16.to_le_bytes());
    dib.extend_from_slice(&[0u8; 24]);
    for y in (0..side).rev() {
        for x in 0..side {
            let at = (y * side + x) * 4;
            dib.extend_from_slice(&[rgba[at + 2], rgba[at + 1], rgba[at], rgba[at + 3]]);
        }
    }
    dib.resize(dib.len() + mask_stride * side, 0);
    unsafe {
        CreateIconFromResourceEx(
            &dib,
            true,
            0x0003_0000,
            size as i32,
            size as i32,
            LR_DEFAULTCOLOR,
        )
        .ok()
    }
}

fn swap(slot: &AtomicIsize, next: HICON) -> HICON {
    HICON(slot.swap(next.0 as isize, Ordering::Relaxed) as *mut std::ffi::c_void)
}

fn apply_art(hwnd: HWND) {
    for (slot, which, owned) in [
        (&NEXT_SMALL, ICON_SMALL, &OWNED_SMALL),
        (&NEXT_BIG, ICON_BIG, &OWNED_BIG),
    ] {
        let pending = slot.swap(-1, Ordering::Relaxed);
        if pending == -1 {
            continue;
        }
        let icon = HICON(pending as *mut std::ffi::c_void);
        unsafe {
            SendMessageW(
                hwnd,
                WM_SETICON,
                Some(WPARAM(which as usize)),
                Some(LPARAM(pending)),
            );
        }
        let previous = swap(owned, icon);
        if !previous.is_invalid() {
            unsafe {
                let _ = DestroyIcon(previous);
            }
        }
    }
}

fn post_art(small: Option<HICON>, big: Option<HICON>) {
    let raw = HWND_RAW.load(Ordering::Relaxed);
    if raw == 0 {
        return;
    }
    for (slot, icon) in [(&NEXT_SMALL, small), (&NEXT_BIG, big)] {
        let Some(icon) = icon else { continue };
        // One that was never shown is nobody's any more.
        let skipped = slot.swap(icon.0 as isize, Ordering::Relaxed);
        if skipped != -1 && skipped != 0 {
            unsafe {
                let _ = DestroyIcon(HICON(skipped as *mut std::ffi::c_void));
            }
        }
    }
    unsafe {
        let _ = PostMessageW(
            Some(HWND(raw as *mut std::ffi::c_void)),
            WM_ART,
            WPARAM(0),
            LPARAM(0),
        );
    }
}

fn icon_sizes() -> (u32, u32) {
    let (small, big) = unsafe {
        (
            GetSystemMetrics(SM_CXSMICON).max(16) as u32,
            GetSystemMetrics(SM_CXICON).max(32) as u32,
        )
    };
    (small.max(32), big.max(64))
}

fn show_icons(small: Option<HICON>, big: Option<HICON>) -> Result<(), String> {
    if HWND_RAW.load(Ordering::Relaxed) != 0 && small.is_some() && big.is_some() {
        post_art(small, big);
        return Ok(());
    }
    for icon in [small, big].into_iter().flatten() {
        unsafe {
            let _ = DestroyIcon(icon);
        }
    }
    Err("failed to set app icon: Windows did not take it".into())
}

/// The title bar's and the taskbar's icon, drawn by `draw` at the sizes Windows asks for.
pub fn set_icons(draw: impl Fn(u32) -> Option<image::RgbaImage>) -> Result<(), String> {
    let (small_px, big_px) = icon_sizes();
    let make = |side| draw(side).and_then(|icon| hicon_from_rgba(icon.as_raw(), side));
    show_icons(make(small_px), make(big_px))
}

/// Harbor's own icon again, from the program file (tauri-build gives it the number 32512).
pub fn reset_icons() -> Result<(), String> {
    use windows::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows::Win32::UI::WindowsAndMessaging::{LoadImageW, IMAGE_ICON};
    let (small_px, big_px) = icon_sizes();
    let load = |side: u32| unsafe {
        let module = GetModuleHandleW(None).ok()?;
        LoadImageW(
            Some(module.into()),
            PCWSTR(32512 as *const u16),
            IMAGE_ICON,
            side as i32,
            side as i32,
            LR_DEFAULTCOLOR,
        )
        .ok()
        .map(|handle| HICON(handle.0))
    };
    show_icons(load(small_px), load(big_px))
}

pub fn set_artwork(url: Option<String>, app_icon: bool) {
    // A null WM_SETICON erases Harbor's window icon. The frontend restores the
    // configured icon through set_app_icon instead when artwork is disabled.
    // Increment even when clearing, so an older download cannot restore stale art.
    let request = ART_REQUEST.fetch_add(1, Ordering::SeqCst).wrapping_add(1);
    let wanted = url.filter(|value| value.starts_with("https://")).filter(|_| app_icon);
    let Some(url) = wanted else {
        return;
    };
    let (small_px, big_px) = icon_sizes();
    tauri::async_runtime::spawn(async move {
        let Ok(response) = reqwest::get(&url).await else {
            return;
        };
        let Ok(bytes) = response.bytes().await else {
            return;
        };
        let Ok(decoded) = image::load_from_memory(&bytes) else {
            return;
        };
        let scaled = decoded.resize_exact(small_px, small_px, image::imageops::FilterType::Lanczos3);
        let small = hicon_from_rgba(scaled.to_rgba8().as_raw(), small_px);
        let big = if app_icon {
            let large = decoded.resize_exact(big_px, big_px, image::imageops::FilterType::Lanczos3);
            hicon_from_rgba(large.to_rgba8().as_raw(), big_px)
        } else {
            None
        };
        if ART_REQUEST.load(Ordering::SeqCst) == request && (small.is_some() || big.is_some()) {
            post_art(small, big);
        } else {
            for icon in [small, big].into_iter().flatten() {
                unsafe { let _ = DestroyIcon(icon); }
            }
        }
    });
}

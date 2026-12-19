//! The screen at the video's own frame rate while it plays in full screen (macos/Display.swift,
//! and `win` below).

#[cfg(target_os = "macos")]
extern "C" {
    fn harbor_display_match(x: f64, y: f64, fps: f64) -> f64;
    fn harbor_display_restore();
    #[cfg(test)]
    fn harbor_display_best(rates: *const f64, count: isize, now: f64, fps: f64) -> f64;
}

/// Which refresh rate suits a video. The same rules as macos/Display.swift.
#[cfg(any(windows, test))]
mod choose {
    /// 23.976 on a 24 Hz screen repeats one picture in 40 seconds: nobody sees that.
    const FINE: f64 = 0.0015;

    #[derive(Clone, Copy, Debug, PartialEq)]
    pub struct Mode {
        pub width: u32,
        pub height: u32,
        pub bits: u32,
        pub interlaced: bool,
        /// As Windows lists it: a whole number, cut off (59 is 59.94).
        pub hz: u32,
    }

    /// 0 when each picture stays for the same number of refreshes.
    pub fn judder(rate: f64, fps: f64) -> f64 {
        let times = (rate / fps).round();
        if times < 1.0 {
            return 1.0;
        }
        (rate / (times * fps) - 1.0).abs()
    }

    /// The real rate behind a listed one: 23, 29, 59, 119 … are the NTSC ones.
    pub fn real_rate(hz: u32) -> f64 {
        let next = hz + 1;
        if next % 24 == 0 || next % 30 == 0 {
            f64::from(next) * 1000.0 / 1001.0
        } else {
            f64::from(hz)
        }
    }

    /// The listed rate to change to, None when the one in use is right or none is better.
    /// Only the rate may differ: never the resolution, the colour depth or interlacing.
    pub fn best(modes: &[Mode], now: Mode, now_rate: f64, fps: f64) -> Option<u32> {
        if !(fps > 10.0 && now_rate > 0.0) || judder(now_rate, fps) <= FINE {
            return None;
        }
        let rank = |hz: u32| {
            let rate = real_rate(hz);
            (judder(rate, fps) > 0.0005, -rate)
        };
        modes
            .iter()
            .filter(|mode| Mode { hz: now.hz, ..**mode } == now)
            .map(|mode| mode.hz)
            .filter(|hz| *hz >= 23 && judder(real_rate(*hz), fps) <= FINE)
            .min_by(|a, b| {
                let (a, b) = (rank(*a), rank(*b));
                a.0.cmp(&b.0).then(a.1.total_cmp(&b.1))
            })
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        fn mode(hz: u32) -> Mode {
            Mode { width: 3840, height: 2160, bits: 32, interlaced: false, hz }
        }

        fn pick(rates: &[u32], now: u32, fps: f64) -> Option<u32> {
            let modes: Vec<Mode> = rates.iter().map(|hz| mode(*hz)).collect();
            best(&modes, mode(now), real_rate(now), fps)
        }

        const TV: [u32; 8] = [23, 24, 25, 29, 30, 50, 59, 60];

        #[test]
        fn a_television_gets_the_films_own_rate() {
            assert_eq!(pick(&TV, 60, 24000.0 / 1001.0), Some(23));
            assert_eq!(pick(&TV, 60, 24.0), Some(24));
            assert_eq!(pick(&TV, 60, 25.0), Some(50));
            assert_eq!(pick(&TV, 60, 50.0), Some(50));
            assert_eq!(pick(&TV, 50, 30000.0 / 1001.0), Some(59));
            assert_eq!(pick(&TV, 50, 60000.0 / 1001.0), Some(59));
            assert_eq!(pick(&TV, 24, 60.0), Some(60));
        }

        #[test]
        fn multiples_count_and_the_exact_one_wins() {
            assert_eq!(pick(&[60, 119, 120, 143, 144], 60, 24000.0 / 1001.0), Some(143));
            assert_eq!(pick(&[60, 119, 120], 60, 24.0), Some(120));
            assert_eq!(pick(&[60, 120], 60, 24000.0 / 1001.0), Some(120));
            assert_eq!(pick(&[60, 100, 144], 144, 25.0), Some(100));
        }

        #[test]
        fn leaves_a_screen_that_is_right_or_has_nothing_better() {
            assert_eq!(pick(&TV, 60, 30000.0 / 1001.0), None);
            assert_eq!(pick(&TV, 59, 60.0), None);
            assert_eq!(pick(&[60, 120], 120, 24.0), None);
            assert_eq!(pick(&[59, 60], 60, 24.0), None);
            assert_eq!(pick(&[60, 165], 165, 25.0), None);
            assert_eq!(pick(&TV, 60, 0.0), None);
            assert_eq!(pick(&TV, 60, f64::NAN), None);
        }

        #[test]
        fn never_changes_anything_but_the_rate() {
            let modes = [
                Mode { width: 1920, height: 1080, ..mode(24) },
                Mode { bits: 16, ..mode(24) },
                Mode { interlaced: true, ..mode(24) },
                mode(60),
            ];
            assert_eq!(best(&modes, mode(60), 60.0, 24.0), None);
        }

        #[test]
        fn names_the_ntsc_rates() {
            for (hz, rate) in [(23, 23.976), (29, 29.97), (47, 47.952), (59, 59.94), (119, 119.88)] {
                assert!((real_rate(hz) - rate).abs() < 0.001, "{hz}");
            }
            for hz in [24, 25, 30, 48, 50, 60, 75, 100, 120, 144, 165, 240] {
                assert_eq!(real_rate(hz), f64::from(hz));
            }
        }
    }
}

#[cfg(windows)]
mod win {
    use super::choose::{best, judder, real_rate, Mode};
    use std::path::{Path, PathBuf};
    use std::sync::{Mutex, MutexGuard};
    use windows::core::{BOOL, PCWSTR};
    use windows::Win32::Devices::Display::*;
    use windows::Win32::Foundation::{HWND, LPARAM, WIN32_ERROR, WPARAM};
    use windows::Win32::Graphics::Gdi::*;
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumChildWindows, GetClassNameW, PostMessageW, WM_DISPLAYCHANGE,
    };

    type Device = [u16; 32];

    struct Changed {
        device: Device,
        before: DEVMODEW,
        now: Mode,
        window: isize,
        note: Option<PathBuf>,
    }

    /// Held for the whole of a change, so a match and a restore never cross.
    static CHANGED: Mutex<Option<Changed>> = Mutex::new(None);

    fn changed() -> MutexGuard<'static, Option<Changed>> {
        CHANGED.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    fn name(device: &Device) -> PCWSTR {
        PCWSTR(device.as_ptr())
    }

    fn device_of(window: HWND) -> Option<Device> {
        let mut info = MONITORINFOEXW::default();
        info.monitorInfo.cbSize = std::mem::size_of::<MONITORINFOEXW>() as u32;
        // SAFETY: cbSize says it is the EX kind, which the pointer really is.
        unsafe {
            let monitor = MonitorFromWindow(window, MONITOR_DEFAULTTONEAREST);
            GetMonitorInfoW(monitor, (&raw mut info).cast())
                .as_bool()
                .then_some(info.szDevice)
        }
    }

    fn settings(device: &Device, which: ENUM_DISPLAY_SETTINGS_MODE) -> Option<DEVMODEW> {
        let mut mode = DEVMODEW {
            dmSize: std::mem::size_of::<DEVMODEW>() as u16,
            ..Default::default()
        };
        // SAFETY: the name ends in a zero and dmSize is set. Without EDS_RAWMODE only
        // rates the monitor itself takes are listed.
        unsafe { EnumDisplaySettingsExW(name(device), which, &mut mode, Default::default()) }
            .as_bool()
            .then_some(mode)
    }

    fn plain(mode: &DEVMODEW) -> Mode {
        Mode {
            width: mode.dmPelsWidth,
            height: mode.dmPelsHeight,
            bits: mode.dmBitsPerPel,
            // SAFETY: for a display both sides of this union are the same number.
            interlaced: unsafe { mode.Anonymous2.dmDisplayFlags } & DM_INTERLACED.0 != 0,
            hz: mode.dmDisplayFrequency,
        }
    }

    /// The exact rate in use, and whether HDR is on.
    fn exact(device: &Device) -> Option<(f64, bool)> {
        let (mut paths, mut modes) = (0u32, 0u32);
        // SAFETY: the arrays are as long as the counts say, and each header names its own struct.
        unsafe {
            if GetDisplayConfigBufferSizes(QDC_ONLY_ACTIVE_PATHS, &mut paths, &mut modes)
                != WIN32_ERROR(0)
            {
                return None;
            }
            let mut path_list = vec![DISPLAYCONFIG_PATH_INFO::default(); paths as usize];
            let mut mode_list = vec![DISPLAYCONFIG_MODE_INFO::default(); modes as usize];
            if QueryDisplayConfig(
                QDC_ONLY_ACTIVE_PATHS,
                &mut paths,
                path_list.as_mut_ptr(),
                &mut modes,
                mode_list.as_mut_ptr(),
                None,
            ) != WIN32_ERROR(0)
            {
                return None;
            }
            for path in path_list.iter().take(paths as usize) {
                let mut source = DISPLAYCONFIG_SOURCE_DEVICE_NAME::default();
                source.header.r#type = DISPLAYCONFIG_DEVICE_INFO_GET_SOURCE_NAME;
                source.header.size = std::mem::size_of_val(&source) as u32;
                source.header.adapterId = path.sourceInfo.adapterId;
                source.header.id = path.sourceInfo.id;
                if DisplayConfigGetDeviceInfo(&mut source.header) != 0
                    || source.viewGdiDeviceName != *device
                {
                    continue;
                }
                let mut colour = DISPLAYCONFIG_GET_ADVANCED_COLOR_INFO::default();
                colour.header.r#type = DISPLAYCONFIG_DEVICE_INFO_GET_ADVANCED_COLOR_INFO;
                colour.header.size = std::mem::size_of_val(&colour) as u32;
                colour.header.adapterId = path.targetInfo.adapterId;
                colour.header.id = path.targetInfo.id;
                // Bit 1 is advancedColorEnabled.
                let hdr = DisplayConfigGetDeviceInfo(&mut colour.header) == 0
                    && colour.Anonymous.value & 2 != 0;
                let rate = path.targetInfo.refreshRate;
                if rate.Denominator == 0 {
                    return None;
                }
                return Some((f64::from(rate.Numerator) / f64::from(rate.Denominator), hdr));
            }
        }
        None
    }

    /// CDS_FULLSCREEN: nothing is saved, and Windows undoes it itself when the process is gone.
    fn change(device: &Device, mode: Option<&DEVMODEW>) -> bool {
        // SAFETY: the name ends in a zero and the mode came from Windows with only its rate changed.
        unsafe {
            match mode {
                Some(mode) => {
                    let mode = Some(mode as *const DEVMODEW);
                    ChangeDisplaySettingsExW(name(device), mode, None, CDS_TEST, None)
                        == DISP_CHANGE_SUCCESSFUL
                        && ChangeDisplaySettingsExW(name(device), mode, None, CDS_FULLSCREEN, None)
                            == DISP_CHANGE_SUCCESSFUL
                }
                None => {
                    ChangeDisplaySettingsExW(name(device), None, None, CDS_TYPE(0), None)
                        == DISP_CHANGE_SUCCESSFUL
                }
            }
        }
    }

    /// Back to `before`. When that is what Windows has saved, asking for the saved one also
    /// ends the temporary state.
    fn put_back(device: &Device, before: &DEVMODEW) {
        let saved = settings(device, ENUM_REGISTRY_SETTINGS)
            .is_some_and(|saved| plain(&saved) == plain(before));
        if !((saved && change(device, None)) || change(device, Some(before)) || change(device, None))
        {
            eprintln!("[harbor::display] the screen's own rate could not be put back");
        }
    }

    /// Windows tells only top-level windows about a new rate; mpv's is inside Harbor's.
    fn tell_mpv(window: isize) {
        unsafe extern "system" fn each(child: HWND, _: LPARAM) -> BOOL {
            let mut class = [0u16; 16];
            let length = GetClassNameW(child, &mut class).max(0) as usize;
            if String::from_utf16_lossy(&class[..length]) == "mpv" {
                let _ = PostMessageW(Some(child), WM_DISPLAYCHANGE, WPARAM(0), LPARAM(0));
            }
            BOOL(1)
        }
        // SAFETY: a window that is gone has no children to visit.
        unsafe {
            let _ = EnumChildWindows(
                Some(HWND(window as *mut std::ffi::c_void)),
                Some(each),
                LPARAM(0),
            );
        }
    }

    pub fn match_rate(window: isize, fps: f64, note: Option<PathBuf>) -> f64 {
        let mut state = changed();
        let Some(device) = device_of(HWND(window as *mut std::ffi::c_void)) else {
            return 0.0;
        };
        // The window moved to another screen: the first one is done.
        if state.as_ref().is_some_and(|old| old.device != device) {
            restore_locked(&mut state);
        }
        let Some(current) = settings(&device, ENUM_CURRENT_SETTINGS) else {
            return 0.0;
        };
        let now = plain(&current);
        let (rate, hdr) = exact(&device).unwrap_or((real_rate(now.hz), false));
        let modes: Vec<Mode> = (0..)
            .map_while(|index| settings(&device, ENUM_DISPLAY_SETTINGS_MODE(index)))
            .map(|mode| plain(&mode))
            .collect();
        let Some(hz) = best(&modes, now, rate, fps) else {
            return 0.0;
        };
        let mut wanted = current;
        wanted.dmDisplayFrequency = hz;
        wanted.dmFields = DM_PELSWIDTH | DM_PELSHEIGHT | DM_BITSPERPEL | DM_DISPLAYFREQUENCY;
        // Written first, so a crash in the middle is put right too.
        if let Some(note) = &note {
            write_note(note, &device, hz);
        }
        if !change(&device, Some(&wanted)) {
            if state.is_none() {
                forget(note.as_deref());
            }
            return 0.0;
        }
        let (after, after_hdr) = exact(&device).unwrap_or((real_rate(hz), hdr));
        let set = settings(&device, ENUM_CURRENT_SETTINGS).map_or(Mode { hz, ..now }, |m| plain(&m));
        let before = state.take().map_or(current, |old| old.before);
        *state = Some(Changed { device, before, now: set, window, note });
        // Windows can answer "59" with 60, and a cable can be too slow for HDR at the new rate.
        if judder(after, fps) >= judder(rate, fps) || (hdr && !after_hdr) {
            restore_locked(&mut state);
            return 0.0;
        }
        if let Some(note) = state.as_ref().and_then(|s| s.note.as_deref()) {
            write_note(note, &device, set.hz);
        }
        tell_mpv(window);
        after
    }

    fn restore_locked(state: &mut Option<Changed>) {
        let Some(old) = state.take() else { return };
        // Somebody else changed the screen since (a game, the user): theirs stays.
        if settings(&old.device, ENUM_CURRENT_SETTINGS).is_some_and(|mode| plain(&mode) == old.now) {
            put_back(&old.device, &old.before);
            tell_mpv(old.window);
        }
        forget(old.note.as_deref());
    }

    pub fn restore() {
        restore_locked(&mut changed());
    }

    fn write_note(path: &Path, device: &Device, hz: u32) {
        let end = device.iter().position(|c| *c == 0).unwrap_or(device.len());
        let device = String::from_utf16_lossy(&device[..end]);
        if let Some(folder) = path.parent() {
            let _ = std::fs::create_dir_all(folder);
        }
        let _ = std::fs::write(path, format!("{hz} {device}"));
    }

    fn forget(note: Option<&Path>) {
        if let Some(path) = note {
            let _ = std::fs::remove_file(path);
        }
    }

    /// After a crash Windows should have put the screen back; this does it when it did not.
    pub fn recover(note: &Path) {
        let Ok(text) = std::fs::read_to_string(note) else { return };
        let state = changed();
        if state.is_some() {
            return;
        }
        if let Some((hz, device)) = super::read_note(&text) {
            let mut wide: Device = [0; 32];
            for (slot, unit) in wide.iter_mut().take(31).zip(device.encode_utf16()) {
                *slot = unit;
            }
            let now = settings(&wide, ENUM_CURRENT_SETTINGS).map(|mode| mode.dmDisplayFrequency);
            let saved = settings(&wide, ENUM_REGISTRY_SETTINGS).map(|mode| mode.dmDisplayFrequency);
            if now == Some(hz) && saved != now {
                change(&wide, None);
            }
        }
        forget(Some(note));
    }
}

/// `24 \\.\DISPLAY1`: the rate Harbor set, and where.
#[cfg(any(windows, test))]
fn read_note(text: &str) -> Option<(u32, &str)> {
    let (hz, device) = text.trim().split_once(' ')?;
    device.starts_with(r"\\.\").then_some((hz.parse().ok()?, device))
}

#[cfg(windows)]
fn note_path(app: &tauri::AppHandle) -> Option<std::path::PathBuf> {
    use tauri::Manager;
    Some(app.path().app_local_data_dir().ok()?.join("display-rate.txt"))
}

/// At the start: a screen that a crash left at a video's rate goes back to its own.
#[cfg(windows)]
pub fn recover(app: &tauri::AppHandle) {
    if let Some(note) = note_path(app) {
        std::thread::spawn(move || win::recover(&note));
    }
}

/// The new refresh rate, or 0 when the screen's own was right or it has no better one.
// Windows takes a second or more to change, so there it runs off the window's thread.
#[cfg_attr(windows, tauri::command(async))]
#[cfg_attr(not(windows), tauri::command)]
pub fn display_match_rate(window: tauri::WebviewWindow, fps: f64) -> Result<f64, String> {
    #[cfg(target_os = "macos")]
    {
        let scale = window.scale_factor().map_err(|e| e.to_string())?;
        let place = window.outer_position().map_err(|e| e.to_string())?;
        let size = window.outer_size().map_err(|e| e.to_string())?;
        let x = (f64::from(place.x) + f64::from(size.width) / 2.0) / scale;
        let y = (f64::from(place.y) + f64::from(size.height) / 2.0) / scale;
        // SAFETY: plain numbers in and out.
        Ok(unsafe { harbor_display_match(x, y, fps) })
    }
    #[cfg(windows)]
    {
        use tauri::Manager;
        let handle = window.hwnd().map_err(|e| e.to_string())?.0 as isize;
        Ok(win::match_rate(handle, fps, note_path(window.app_handle())))
    }
    #[cfg(not(any(target_os = "macos", windows)))]
    {
        let _ = (window, fps);
        Ok(0.0)
    }
}

#[cfg_attr(windows, tauri::command(async))]
#[cfg_attr(not(windows), tauri::command)]
pub fn display_restore_rate() {
    #[cfg(windows)]
    win::restore();
    #[cfg(target_os = "macos")]
    // SAFETY: no arguments; does nothing when nothing was changed.
    unsafe {
        harbor_display_restore()
    };
}

#[cfg(test)]
mod note_tests {
    #[test]
    fn reads_only_its_own_notes() {
        assert_eq!(super::read_note("24 \\\\.\\DISPLAY1\n"), Some((24, r"\\.\DISPLAY1")));
        assert_eq!(super::read_note("x \\\\.\\DISPLAY1"), None);
        assert_eq!(super::read_note("24 C:"), None);
        assert_eq!(super::read_note(""), None);
    }
}

#[cfg(all(test, target_os = "macos"))]
mod tests {
    fn best(rates: &[f64], now: f64, fps: f64) -> f64 {
        // SAFETY: the pointer and length are of the same slice.
        unsafe { super::harbor_display_best(rates.as_ptr(), rates.len() as isize, now, fps) }
    }

    #[test]
    fn picks_a_rate_that_shows_every_picture_equally_long() {
        let rates = [47.95, 48.0, 50.0, 59.94, 60.0];
        assert_eq!(best(&rates, 60.0, 23.976), 47.95);
        assert_eq!(best(&rates, 60.0, 24.0), 48.0);
        assert_eq!(best(&rates, 60.0, 25.0), 50.0);
        assert_eq!(best(&rates, 60.0, 30.0), 0.0);
        assert_eq!(best(&rates, 60.0, 59.94), 0.0);
        assert_eq!(best(&[60.0, 120.0], 120.0, 24.0), 0.0);
        assert_eq!(best(&[60.0], 60.0, 24.0), 0.0);
    }
}

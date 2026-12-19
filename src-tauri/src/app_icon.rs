#[cfg(not(any(target_os = "macos", windows)))]
use tauri::Manager;

/// A picture as a square icon of `side` pixels: a wide or tall one gets clear edges, not a squeeze.
#[cfg(any(windows, test))]
fn square_icon(picture: &image::DynamicImage, side: u32) -> image::RgbaImage {
    let scaled = picture
        .resize(side, side, image::imageops::FilterType::Lanczos3)
        .to_rgba8();
    let mut icon = image::RgbaImage::new(side, side);
    let left = i64::from((side - scaled.width()) / 2);
    let top = i64::from((side - scaled.height()) / 2);
    image::imageops::replace(&mut icon, &scaled, left, top);
    icon
}

#[cfg(test)]
mod tests {
    use super::square_icon;
    use image::{DynamicImage, Rgba, RgbaImage};

    #[test]
    fn a_wide_picture_keeps_its_shape() {
        let red = Rgba([255, 0, 0, 255]);
        let wide = DynamicImage::ImageRgba8(RgbaImage::from_pixel(200, 100, red));
        let icon = square_icon(&wide, 64);
        assert_eq!(icon.dimensions(), (64, 64));
        assert_eq!(icon.get_pixel(32, 4)[3], 0);
        assert_eq!(*icon.get_pixel(32, 32), red);
        assert_eq!(icon.get_pixel(32, 60)[3], 0);
    }

    #[test]
    fn a_square_picture_fills_the_icon() {
        let blue = Rgba([0, 0, 255, 255]);
        for side in [16, 256, 300] {
            let square = DynamicImage::ImageRgba8(RgbaImage::from_pixel(side, side, blue));
            assert!(square_icon(&square, 64).pixels().all(|pixel| *pixel == blue));
        }
    }
}

#[cfg(target_os = "macos")]
fn set_macos_dock_icon(image_bytes: Option<Vec<u8>>) -> Result<(), String> {
    let _mtm = objc2_foundation::MainThreadMarker::new()
        .ok_or_else(|| "set_macos_dock_icon must run on main thread".to_string())?;

    unsafe {
        use objc2::class;
        use objc2::msg_send;
        use objc2::runtime::AnyObject;

        let ns_app: *mut AnyObject = msg_send![class!(NSApplication), sharedApplication];
        if ns_app.is_null() {
            return Err("NSApplication sharedApplication returned nil".into());
        }

        match image_bytes {
            Some(bytes) if !bytes.is_empty() => {
                let data: *mut AnyObject = msg_send![
                    class!(NSData),
                    dataWithBytes: bytes.as_ptr() as *const std::ffi::c_void,
                    length: bytes.len()
                ];
                if data.is_null() {
                    return Err("Failed to create NSData from icon bytes".into());
                }
                let alloc_img: *mut AnyObject = msg_send![class!(NSImage), alloc];
                let img: *mut AnyObject = msg_send![alloc_img, initWithData: data];
                if img.is_null() {
                    return Err("Failed to create NSImage from icon data".into());
                }
                let _: () = msg_send![ns_app, setApplicationIconImage: img];
                let _: () = msg_send![img, release];
            }
            _ => {
                let nil: *mut AnyObject = std::ptr::null_mut();
                let _: () = msg_send![ns_app, setApplicationIconImage: nil];
            }
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn set_app_icon(
    app: tauri::AppHandle,
    image_bytes: Option<Vec<u8>>,
) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        let (tx, rx) = tokio::sync::oneshot::channel();
        app.run_on_main_thread(move || {
            let _ = tx.send(set_macos_dock_icon(image_bytes));
        })
        .map_err(|e| format!("run_on_main_thread failed: {e}"))?;
        rx.await
            .map_err(|e| format!("app icon result channel closed: {e}"))?
    }
    #[cfg(windows)]
    {
        // Tauri's own set_icon reaches only the title bar; the taskbar asks for the big one.
        let _ = app;
        match image_bytes {
            Some(bytes) => {
                let picture = image::load_from_memory(&bytes)
                    .map_err(|e| format!("failed to decode app icon: {e}"))?;
                crate::taskbar::set_icons(|side| Some(square_icon(&picture, side)))
            }
            None => crate::taskbar::reset_icons(),
        }
    }
    #[cfg(not(any(target_os = "macos", windows)))]
    {
        let window = app
            .get_webview_window("main")
            .ok_or_else(|| "main window is unavailable".to_string())?;
        let icon = if let Some(bytes) = image_bytes {
            tauri::image::Image::from_bytes(&bytes)
                .map_err(|e| format!("failed to decode app icon: {e}"))?
        } else {
            app.default_window_icon()
                .cloned()
                .ok_or_else(|| "default app icon is unavailable".to_string())?
        };
        window
            .set_icon(icon)
            .map_err(|e| format!("failed to set app icon: {e}"))?;
        Ok(())
    }
}

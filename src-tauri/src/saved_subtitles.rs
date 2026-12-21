//! Subtitles kept next to a saved video, so it has them without a connection:
//! "Film (2010).mkv" gets "Film (2010).en.srt". Any other player finds them too.

use std::path::{Path, PathBuf};

use serde::Serialize;

const FORMATS: [&str; 4] = ["srt", "vtt", "ass", "ssa"];
/// Longer than any film's subtitles.
const LARGEST: usize = 4 * 1024 * 1024;

#[derive(Debug, PartialEq, Serialize)]
pub struct SavedSubtitle {
    lang: String,
    format: String,
    text: String,
}

fn is_lang(lang: &str) -> bool {
    (2..=8).contains(&lang.len()) && lang.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
}

fn name_beside(video: &Path, lang: &str, format: &str) -> Option<PathBuf> {
    if !video.is_absolute() || !is_lang(lang) || !FORMATS.contains(&format) {
        return None;
    }
    let stem = video.file_stem()?.to_str()?;
    Some(video.with_file_name(format!("{stem}.{lang}.{format}")))
}

fn beside(video: &Path) -> Vec<(PathBuf, String, String)> {
    let (Some(folder), Some(stem)) = (video.parent(), video.file_stem().and_then(|s| s.to_str()))
    else {
        return Vec::new();
    };
    let Ok(entries) = std::fs::read_dir(folder) else {
        return Vec::new();
    };
    let mut found: Vec<_> = entries
        .flatten()
        .filter_map(|entry| {
            let name = entry.file_name().into_string().ok()?;
            let rest = name.strip_prefix(stem)?.strip_prefix('.')?;
            let (lang, format) = rest.split_once('.')?;
            (is_lang(lang) && FORMATS.contains(&format))
                .then(|| (entry.path(), lang.to_string(), format.to_string()))
        })
        .collect();
    found.sort();
    found
}

#[tauri::command]
pub fn subtitles_keep(
    video: String,
    lang: String,
    format: String,
    text: String,
) -> Result<(), String> {
    let video = Path::new(&video);
    let file = name_beside(video, &lang, &format).ok_or("not a subtitle")?;
    // The video may have been deleted while its subtitles were looked up.
    if text.len() > LARGEST || !video.is_file() {
        return Err("not kept".into());
    }
    std::fs::write(file, text).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn subtitles_beside(video: String) -> Vec<SavedSubtitle> {
    beside(Path::new(&video))
        .into_iter()
        .filter_map(|(file, lang, format)| {
            let text = std::fs::read_to_string(file).ok()?;
            Some(SavedSubtitle { lang, format, text })
        })
        .collect()
}

#[tauri::command]
pub fn subtitles_forget(video: String) {
    for (file, _, _) in beside(Path::new(&video)) {
        let _ = std::fs::remove_file(file);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_finds_and_forgets_only_its_own() {
        let dir = std::env::temp_dir().join(format!("pier-subs-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let video = dir.join("Film (2010) [5.1].mkv");
        let other = dir.join("Film (2010) [5.1] 2.en.srt");
        std::fs::write(&video, "v").unwrap();
        std::fs::write(&other, "other").unwrap();
        let path = || video.to_string_lossy().into_owned();
        let keep = |lang: &str, format: &str| {
            subtitles_keep(path(), lang.into(), format.into(), "hello".into())
        };
        keep("en", "srt").unwrap();
        keep("pt-br", "vtt").unwrap();
        assert!(keep("../x", "srt").is_err());
        assert!(keep("en", "exe").is_err());
        let langs: Vec<_> = subtitles_beside(path()).into_iter().map(|s| s.lang).collect();
        assert_eq!(langs, ["en", "pt-br"]);
        subtitles_forget(path());
        assert!(subtitles_beside(path()).is_empty());
        assert!(video.exists() && other.exists());
        std::fs::remove_dir_all(&dir).unwrap();
    }
}

//! Runs the bundled scripts that talk to the Music app. Values only ever travel as arguments, so
//! nothing from a song, playlist or stored library can become script text.
use std::path::Path;
use std::process::{Output, Stdio};
use std::time::Duration;
use super::follow::Reading;
use tokio::io::{AsyncBufReadExt, BufReader, Lines};
use tokio::process::{Child, Command};

pub const MISSING: &str = "music.appleMusic.missing";
pub const PERMISSION: &str = "music.appleMusic.permission";
pub const UNREACHABLE: &str = "music.appleMusic.unreachable";
pub const TIMEOUT: &str = "music.appleMusic.timeout";
pub const FAILED: &str = "music.appleMusic.failed";
pub const GONE: &str = "music.appleMusic.gone";
pub const NOT_CONNECTED: &str = "music.appleMusic.notConnected";
pub const WONT_START: &str = "music.appleMusic.wontStart";
pub const OUTSIDE: &str = "music.appleMusic.outside";

const LIBRARY: &str = include_str!("library.js");
const WATCH: &str = include_str!("watch.js");
const PLAY: &str = include_str!("play.applescript");
const CONTROL: &str = include_str!("control.applescript");
const COVERS: &str = include_str!("covers.applescript");

/// Long enough for someone to read and answer the macOS permission question.
const LIBRARY_LIMIT: Duration = Duration::from_secs(150);
const PLAY_LIMIT: Duration = Duration::from_secs(30);
const CONTROL_LIMIT: Duration = Duration::from_secs(8);
const COVERS_LIMIT: Duration = Duration::from_secs(60);

pub fn installed() -> bool {
    cfg!(target_os = "macos")
        && ["/System/Applications/Music.app", "/Applications/Music.app"]
            .iter()
            .any(|path| Path::new(path).is_dir())
}

/// Asked of the system rather than of Music, so the question never opens the app or the
/// permission prompt.
pub async fn running() -> bool {
    let mut command = Command::new("/usr/bin/pgrep");
    command.args(["-x", "Music"]).kill_on_drop(true);
    matches!(finish(command, CONTROL_LIMIT).await, Ok(output) if output.status.success())
}

pub async fn library() -> Result<String, String> {
    script(Some("JavaScript"), LIBRARY, &[], LIBRARY_LIMIT).await
}

/// Starts one song and answers with the volume Music had before it.
pub async fn play(song: &str, home: &str, percent: u8) -> Result<u8, String> {
    let before = script(None, PLAY, &[song, home, &percent.to_string()], PLAY_LIMIT).await?;
    Ok(before.trim().parse().unwrap_or(100))
}

pub async fn control(verb: &str, value: Option<u64>) -> Result<(), String> {
    let value = value.unwrap_or(0).to_string();
    script(None, CONTROL, &[verb, &value], CONTROL_LIMIT)
        .await
        .map(|_| ())
}

/// For shutdown, where nothing is left to await the answer.
pub fn control_detached(verb: &str, value: u64) {
    let mut command = std::process::Command::new("/usr/bin/osascript");
    command
        .args(["-e", CONTROL, verb, &value.to_string()])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    let _ = command.spawn();
}

pub async fn covers(arguments: &[String]) -> Result<(), String> {
    let arguments: Vec<&str> = arguments.iter().map(String::as_str).collect();
    script(None, COVERS, &arguments, COVERS_LIMIT)
        .await
        .map(|_| ())
}

/// Music hands out covers of several megapixels; the interface never shows more than this.
pub async fn shrink(files: &[std::path::PathBuf]) -> bool {
    let mut command = Command::new("/usr/bin/sips");
    command
        .args([
            "-Z",
            "600",
            "-s",
            "format",
            "jpeg",
            "-s",
            "formatOptions",
            "80",
        ])
        .args(files)
        .kill_on_drop(true);
    matches!(finish(command, COVERS_LIMIT).await, Ok(output) if output.status.success())
}

pub fn missing() -> &'static str {
    MISSING
}

pub struct Watch {
    lines: Lines<BufReader<crate::child_pipe::Reader>>,
    /// Stops the helper when the watch ends.
    _child: Child,
}

impl Watch {
    pub async fn next(&mut self) -> Option<Reading> {
        while let Ok(Some(line)) = self.lines.next_line().await {
            if let Ok(reading) = serde_json::from_str(&line) {
                return Some(reading);
            }
        }
        None
    }
}

pub fn watch() -> Result<Watch, String> {
    let mut command = osascript(Some("JavaScript"), WATCH, &[]);
    command
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped());
    crate::proc_guard::configure_command(&mut command);
    let mut child = command.spawn().map_err(|_| FAILED.to_string())?;
    crate::proc_guard::adopt(&child);
    let pipe = crate::child_pipe::take_stderr(&mut child).ok_or_else(|| FAILED.to_string())?;
    Ok(Watch {
        lines: BufReader::new(pipe).lines(),
        _child: child,
    })
}

fn osascript(language: Option<&str>, source: &str, arguments: &[&str]) -> Command {
    let mut command = Command::new("/usr/bin/osascript");
    if let Some(language) = language {
        command.args(["-l", language]);
    }
    command
        .args(["-e", source])
        .args(arguments)
        .kill_on_drop(true);
    command
}

async fn script(
    language: Option<&str>,
    source: &str,
    arguments: &[&str],
    limit: Duration,
) -> Result<String, String> {
    if !installed() {
        return Err(MISSING.to_string());
    }
    let output = finish(osascript(language, source, arguments), limit).await?;
    if output.status.success() {
        return Ok(String::from_utf8_lossy(&output.stdout).into_owned());
    }
    let message = String::from_utf8_lossy(&output.stderr);
    crate::music::trace::log(format!(
        "apple music script failed: {}",
        message.trim().chars().take(200).collect::<String>()
    ));
    Err(describe(&message).to_string())
}

async fn finish(mut command: Command, limit: Duration) -> Result<Output, String> {
    command
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    crate::proc_guard::configure_command(&mut command);
    let child = command.spawn().map_err(|_| FAILED.to_string())?;
    crate::proc_guard::adopt(&child);
    tokio::time::timeout(limit, crate::child_pipe::wait_with_output(child))
        .await
        .map_err(|_| TIMEOUT.to_string())?
        .map_err(|_| FAILED.to_string())
}

pub fn describe(message: &str) -> &'static str {
    let has = |code: &str| message.contains(&format!("({code})"));
    if has("-1743") || has("-1744") {
        PERMISSION
    } else if has("-1728") || has("-1719") {
        GONE
    } else if has("-600") || has("-609") || has("-10810") {
        UNREACHABLE
    } else if has("-1712") {
        TIMEOUT
    } else {
        FAILED
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_refusal_gets_its_own_explanation() {
        let refused = "execution error: Not authorized to send Apple events to Music. (-1743)";
        assert_eq!(describe(refused), PERMISSION);
        assert_eq!(
            describe("Music got an error: Can’t get first track. (-1728)"),
            GONE
        );
        assert_eq!(describe("Application isn’t running. (-600)"), UNREACHABLE);
        assert_eq!(describe("AppleEvent timed out. (-1712)"), TIMEOUT);
        assert_eq!(describe("something else"), FAILED);
    }
}

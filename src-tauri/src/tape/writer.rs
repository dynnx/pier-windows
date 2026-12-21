//! One saved broadcast or stream on disk: the bytes in one file that only grows,
//! and beside it a playlist that says where each piece starts. The playlist is
//! what gets played, also while the recording still runs, and what makes it
//! possible to skip through. Whatever happens, all that was written stays good.

use std::ffi::OsString;
use std::path::{Path, PathBuf};

use tokio::fs::{File, OpenOptions};
use tokio::io::AsyncWriteExt;

use super::playlist::{self, Playlist};
use crate::tv_disk::{self, SYNC_EVERY};

pub const VIDEO: &str = ".v.ts";
pub const SOUND: &str = ".a.ts";
pub const VIDEO_LIST: &str = ".v.m3u8";
pub const SOUND_LIST: &str = ".a.m3u8";
pub const ABOUT: &str = ".json";

pub fn beside(main: &Path, ending: &str) -> PathBuf {
    let mut name = OsString::from(main.as_os_str());
    name.push(ending);
    PathBuf::from(name)
}

/// Every file that belongs to a saved stream, the playlist itself first.
pub fn files_of(main: &Path) -> Vec<PathBuf> {
    let mut all = vec![main.to_path_buf()];
    if main.extension().is_some_and(|e| e == "m3u8") {
        all.extend([VIDEO, SOUND, VIDEO_LIST, SOUND_LIST, ABOUT].map(|e| beside(main, e)));
    }
    all
}

fn link(path: &Path) -> String {
    let name = path.file_name().unwrap_or_default().to_string_lossy();
    let mut out = String::new();
    for b in name.bytes() {
        if b.is_ascii_alphanumeric() || b"._-".contains(&b) {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

fn head(longest: f64) -> String {
    format!(
        "#EXTM3U\n#EXT-X-VERSION:7\n#EXT-X-TARGETDURATION:{}\n#EXT-X-MEDIA-SEQUENCE:0\n#EXT-X-PLAYLIST-TYPE:EVENT\n",
        longest.ceil().max(1.0) as u64
    )
}

const END: &str = "#EXT-X-ENDLIST\n";

pub struct Track {
    data_path: PathBuf,
    list_path: PathBuf,
    data: File,
    list: File,
    pub bytes: u64,
    pub seconds: f64,
    pub pieces: u64,
    lines: String,
    longest: f64,
    unsynced: u64,
    header: Option<Vec<u8>>,
}

impl Track {
    /// Starts a track, or goes on where a stopped one ended.
    pub async fn open(data_path: PathBuf, list_path: PathBuf) -> Result<Self, String> {
        let told = tokio::fs::read_to_string(&list_path)
            .await
            .unwrap_or_default();
        let mut lines = String::new();
        let (mut bytes, mut seconds, mut pieces) = (0u64, 0f64, 0u64);
        let mut longest = 10f64;
        if let Ok(Playlist::Media(old)) = playlist::parse(&told, "file:///x/") {
            let whole = told.rfind('\n').map_or(0, |i| i + 1);
            let start = told.find("#EXT-X-PLAYLIST-TYPE:EVENT\n").map(|i| i + 27);
            if let Some(start) = start.filter(|_| !old.segments.is_empty()) {
                lines = told[start.min(whole)..whole].replace(END, "");
                for s in &old.segments {
                    let (at, length) = s.part.range.unwrap_or_default();
                    bytes = bytes.max(at + length);
                    seconds += s.seconds;
                    longest = longest.max(s.seconds);
                    pieces += 1;
                }
            }
        }
        let problem = |e: std::io::Error| tv_disk::write_problem(&e);
        let data = OpenOptions::new()
            .create(true)
            .truncate(false)
            .write(true)
            .open(&data_path)
            .await
            .map_err(problem)?;
        let held = data.metadata().await.map_err(problem)?.len();
        if held < bytes {
            // The bytes did not survive, so the list of them says nothing.
            (bytes, seconds, pieces, longest) = (0, 0.0, 0, 10.0);
            lines.clear();
        }
        data.set_len(bytes).await.map_err(problem)?;
        let mut data = data;
        tokio::io::AsyncSeekExt::seek(&mut data, std::io::SeekFrom::Start(bytes))
            .await
            .map_err(problem)?;
        let mut list = File::create(&list_path).await.map_err(problem)?;
        list.write_all((head(longest) + &lines).as_bytes())
            .await
            .map_err(problem)?;
        list.flush().await.map_err(problem)?;
        Ok(Self {
            data_path,
            list_path,
            data,
            list,
            bytes,
            seconds,
            pieces,
            lines,
            longest,
            unsynced: 0,
            header: None,
        })
    }

    async fn write(&mut self, bytes: &[u8]) -> Result<(), String> {
        if !tv_disk::fits(&self.data_path, bytes.len() as u64) {
            return Err(tv_disk::FULL.into());
        }
        for chunk in bytes.chunks(256 * 1024) {
            self.data
                .write_all(chunk)
                .await
                .map_err(|e| tv_disk::write_problem(&e))?;
            self.unsynced += chunk.len() as u64;
            if self.unsynced >= SYNC_EVERY {
                self.unsynced = 0;
                self.data
                    .sync_data()
                    .await
                    .map_err(|e| tv_disk::write_problem(&e))?;
            }
        }
        self.data
            .flush()
            .await
            .map_err(|e| tv_disk::write_problem(&e))
    }

    /// Adds one piece. `header` is what fragmented MP4 needs in front of it.
    pub async fn add(
        &mut self,
        bytes: &[u8],
        seconds: f64,
        break_before: bool,
        header: Option<&[u8]>,
    ) -> Result<(), String> {
        let mut line = String::new();
        if break_before && self.pieces > 0 {
            line.push_str("#EXT-X-DISCONTINUITY\n");
        }
        if let Some(h) = header.filter(|h| self.header.as_deref() != Some(*h)) {
            let at = self.bytes;
            self.write(h).await?;
            self.bytes += h.len() as u64;
            self.header = Some(h.to_vec());
            line.push_str(&format!(
                "#EXT-X-MAP:URI=\"{}\",BYTERANGE=\"{}@{}\"\n",
                link(&self.data_path),
                h.len(),
                at
            ));
        }
        self.write(bytes).await?;
        line.push_str(&format!(
            "#EXTINF:{:.3},\n#EXT-X-BYTERANGE:{}@{}\n{}\n",
            seconds,
            bytes.len(),
            self.bytes,
            link(&self.data_path)
        ));
        self.list
            .write_all(line.as_bytes())
            .await
            .map_err(|e| tv_disk::write_problem(&e))?;
        self.list
            .flush()
            .await
            .map_err(|e| tv_disk::write_problem(&e))?;
        self.lines.push_str(&line);
        self.bytes += bytes.len() as u64;
        self.seconds += seconds;
        self.longest = self.longest.max(seconds);
        self.pieces += 1;
        Ok(())
    }

    /// Nothing more comes: the list gets its real longest piece and its end.
    pub async fn close(self) -> Result<(), String> {
        let problem = |e: std::io::Error| tv_disk::write_problem(&e);
        self.data.sync_data().await.map_err(problem)?;
        let text = head(self.longest) + &self.lines + END;
        let fresh = beside(&self.list_path, ".new");
        let mut file = File::create(&fresh).await.map_err(problem)?;
        file.write_all(text.as_bytes()).await.map_err(problem)?;
        file.sync_data().await.map_err(problem)?;
        drop(self.list);
        tokio::fs::rename(&fresh, &self.list_path)
            .await
            .map_err(problem)
    }
}

/// Picture and sound in two tracks are played through one list that names both.
pub async fn join_tracks(main: &Path) -> Result<(), String> {
    let text = format!(
        "#EXTM3U\n#EXT-X-VERSION:7\n\
         #EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID=\"a\",NAME=\"Audio\",DEFAULT=YES,AUTOSELECT=YES,URI=\"{}\"\n\
         #EXT-X-STREAM-INF:BANDWIDTH=5000000,AUDIO=\"a\"\n{}\n",
        link(&beside(main, SOUND_LIST)),
        link(&beside(main, VIDEO_LIST)),
    );
    tokio::fs::write(main, text)
        .await
        .map_err(|e| tv_disk::write_problem(&e))
}

/// Ends the list of a recording that was cut short by the app being closed.
pub fn mend(list: &Path) {
    let Ok(text) = std::fs::read_to_string(list) else {
        return;
    };
    if !text.contains("#EXTINF") || text.contains(END.trim_end()) {
        return;
    }
    let whole = text.rfind('\n').map_or(0, |i| i + 1);
    let _ = std::fs::write(list, format!("{}{END}", &text[..whole]));
}

#[cfg(test)]
mod tests {
    use super::*;

    fn place(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("pier-tape-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        dir.join(name)
    }

    async fn track(main: &Path) -> Track {
        Track::open(beside(main, VIDEO), main.to_path_buf())
            .await
            .unwrap()
    }

    fn read(main: &Path) -> playlist::Media {
        let text = std::fs::read_to_string(main).unwrap();
        match playlist::parse(&text, "file:///x/").unwrap() {
            Playlist::Media(m) => m,
            _ => panic!("not media"),
        }
    }

    #[tokio::test]
    async fn lists_what_it_wrote_and_ends_it() {
        let main = place("News #1 50%.m3u8");
        let mut t = track(&main).await;
        t.add(b"aaaa", 4.0, true, None).await.unwrap();
        t.add(b"bb", 12.5, true, None).await.unwrap();
        // Readable while it still runs.
        assert_eq!(read(&main).segments.len(), 2);
        assert!(!read(&main).ended);
        t.close().await.unwrap();
        let m = read(&main);
        assert!(m.ended);
        assert_eq!(m.target, 13.0);
        assert_eq!(m.segments[1].part.range, Some((4, 2)));
        assert!(m.segments[1].break_before && !m.segments[0].break_before);
        assert!(m.segments[0].part.url.contains("News%20%231%2050%25.m3u8.v.ts"));
        assert_eq!(std::fs::read(beside(&main, VIDEO)).unwrap(), b"aaaabb");
    }

    #[tokio::test]
    async fn goes_on_after_a_stop_and_drops_half_a_piece() {
        let main = place("film.m3u8");
        let mut t = track(&main).await;
        t.add(b"aaaa", 4.0, false, Some(b"HH")).await.unwrap();
        drop(t);
        // Bytes without a line in the list were only half of the next piece.
        let mut data = std::fs::read(beside(&main, VIDEO)).unwrap();
        data.extend(b"half");
        std::fs::write(beside(&main, VIDEO), data).unwrap();
        let mut t = track(&main).await;
        assert_eq!((t.pieces, t.bytes, t.seconds), (1, 6, 4.0));
        t.add(b"bbb", 5.0, false, Some(b"HH")).await.unwrap();
        t.close().await.unwrap();
        let m = read(&main);
        assert_eq!(m.segments.len(), 2);
        assert_eq!(std::fs::read(beside(&main, VIDEO)).unwrap(), b"HHaaaaHHbbb");
        assert_eq!(m.segments[1].part.range, Some((8, 3)));
    }

    #[tokio::test]
    async fn starts_over_when_the_bytes_are_gone() {
        let main = place("film.m3u8");
        let mut t = track(&main).await;
        t.add(b"aaaa", 4.0, false, None).await.unwrap();
        t.close().await.unwrap();
        std::fs::remove_file(beside(&main, VIDEO)).unwrap();
        let t = track(&main).await;
        assert_eq!((t.pieces, t.bytes), (0, 0));
    }

    #[tokio::test]
    async fn mends_a_list_that_was_cut_short() {
        let main = place("cut.m3u8");
        let mut t = track(&main).await;
        t.add(b"aaaa", 4.0, false, None).await.unwrap();
        drop(t);
        let mut text = std::fs::read_to_string(&main).unwrap();
        text.push_str("#EXTINF:4.0");
        std::fs::write(&main, text).unwrap();
        mend(&main);
        let m = read(&main);
        assert!(m.ended);
        assert_eq!(m.segments.len(), 1);
    }

    #[test]
    fn only_a_playlist_has_other_files() {
        assert_eq!(files_of(Path::new("/a/b.mkv")).len(), 1);
        assert_eq!(files_of(Path::new("/a/b.m3u8")).len(), 6);
    }
}

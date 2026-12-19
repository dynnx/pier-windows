use super::super::{engine, MusicTrack};
use super::follow::{Follower, Reading, Step};
use super::library::{source_parts, ID};
use super::{bridge, AppleMusic};
use serde_json::{json, Value};
use std::sync::atomic::Ordering;
use std::sync::Arc;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

const WATCH_RETRIES: u8 = 5;

pub struct Session {
    track: MusicTrack,
    follower: Follower,
    live: bool,
    started_at: u64,
    paused_for_video: bool,
    /// What Music's own volume was before Harbor touched it, so it can be handed back.
    volume_before: u8,
    percent: u8,
}

pub struct Playback {
    pub live: bool,
    pub paused: bool,
    pub track_id: String,
    pub position_seconds: f64,
    pub duration_seconds: f64,
}

fn percent(volume: f64) -> u8 {
    (volume.clamp(0.0, 1.0) * 100.0).round() as u8
}

impl AppleMusic {
    fn with_session<T>(&self, apply: impl FnOnce(&mut Session) -> T) -> Option<T> {
        self.session.lock().ok()?.as_mut().map(apply)
    }

    pub async fn play(
        self: &Arc<Self>,
        app: &AppHandle,
        track: MusicTrack,
        volume: f64,
        from: f64,
    ) -> Result<(), String> {
        if !self.connected() {
            return Err(bridge::NOT_CONNECTED.to_string());
        }
        let source = track.source_id.clone().unwrap_or_default();
        let (song, home) = source_parts(&source).ok_or_else(|| bridge::GONE.to_string())?;
        let generation = self.generation.fetch_add(1, Ordering::SeqCst) + 1;
        let percent = percent(volume);
        let earlier = self.with_session(|session| {
            session.live = false;
            session.volume_before
        });
        let before = bridge::play(song, home, percent).await?;
        if self.generation.load(Ordering::SeqCst) != generation {
            return Ok(());
        }
        let mut follower = Follower::new(song, self.now());
        if from > 0.0 {
            let _ = bridge::control("seek", Some((from * 1000.0) as u64)).await;
            follower.moved_to(from, self.now());
        }
        follower.duration = track.duration_seconds as f64;
        if let Ok(mut session) = self.session.lock() {
            *session = Some(Session {
                track,
                follower,
                live: true,
                started_at: std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .map(|time| time.as_secs())
                    .unwrap_or(0),
                paused_for_video: false,
                volume_before: earlier.unwrap_or(before),
                percent,
            });
        }
        let state = self.clone();
        let app = app.clone();
        tauri::async_runtime::spawn(async move { state.watch(app, generation).await });
        Ok(())
    }

    async fn watch(&self, app: AppHandle, generation: u64) {
        for _ in 0..WATCH_RETRIES {
            let Ok(mut watch) = bridge::watch() else {
                break;
            };
            while let Some(reading) = watch.next().await {
                if self.generation.load(Ordering::SeqCst) != generation {
                    return;
                }
                if self.follow(&app, &reading).await {
                    return;
                }
            }
            tokio::time::sleep(Duration::from_millis(500)).await;
            if self.generation.load(Ordering::SeqCst) != generation {
                return;
            }
        }
        self.leave(&app);
    }

    /// Answers true once this song needs no more watching.
    async fn follow(&self, app: &AppHandle, reading: &Reading) -> bool {
        let now = self.now();
        let Some((step, track_id, view)) = self.with_session(|session| {
            let step = session.follower.step(reading, now);
            if !matches!(step, Step::Wait | Step::Started | Step::Progress) {
                session.live = false;
            }
            (step, session.track.id.clone(), session.follower.clone())
        }) else {
            return true;
        };
        let property = |name: &str, data: Value| {
            emit(
                app,
                &track_id,
                json!({ "event": "property-change", "name": name, "data": data }),
            );
        };
        match step {
            Step::Wait => false,
            Step::Started | Step::Progress => {
                property("time-pos", json!(view.position));
                property("duration", json!(view.duration));
                property("pause", json!(view.paused));
                if step == Step::Started {
                    emit(app, &track_id, json!({ "event": "file-loaded" }));
                }
                false
            }
            Step::Ended { silence } => {
                if silence {
                    let _ = bridge::control("pause", None).await;
                }
                self.scrobble(app);
                emit(
                    app,
                    &track_id,
                    json!({ "event": "end-file", "reason": "eof" }),
                );
                true
            }
            Step::Left => {
                self.leave(app);
                true
            }
            Step::Refused | Step::NeverStarted => {
                let reason = if step == Step::Refused {
                    bridge::PERMISSION
                } else {
                    bridge::WONT_START
                };
                let _ = bridge::control("pause", None).await;
                emit(
                    app,
                    &track_id,
                    json!({ "event": "player-failure", "reason": reason }),
                );
                true
            }
        }
    }

    fn leave(&self, app: &AppHandle) {
        let track_id = self.with_session(|session| {
            session.live = false;
            session.follower.paused = true;
            session.track.id.clone()
        });
        if let Some(track_id) = track_id {
            emit(
                app,
                &track_id,
                json!({ "event": "property-change", "name": "pause", "data": true }),
            );
        }
    }

    fn scrobble(&self, app: &AppHandle) {
        let Some((track, started_at, listened, duration)) = self.with_session(|session| {
            (
                session.track.clone(),
                session.started_at,
                session.follower.listened,
                session.follower.duration,
            )
        }) else {
            return;
        };
        if !engine::should_scrobble(listened, duration) {
            return;
        }
        let app = app.clone();
        tauri::async_runtime::spawn(async move {
            match super::super::commands::scrobble_track(&app, &track, started_at).await {
                Ok(true) => {
                    let _ = app.emit("music://lastfm", json!({ "status": "scrobbled" }));
                }
                Ok(false) => {}
                Err(error) => {
                    let _ = app.emit(
                        "music://lastfm",
                        json!({ "status": "error", "message": error }),
                    );
                }
            }
        });
    }

    pub async fn set_paused(self: &Arc<Self>, app: &AppHandle, paused: bool) -> Result<(), String> {
        let now = self.now();
        let Some((live, track, position, percent)) = self.with_session(|session| {
            session.paused_for_video = false;
            if session.live {
                session.follower.set_paused(paused, now);
            }
            (
                session.live,
                session.track.clone(),
                session.follower.position,
                session.percent,
            )
        }) else {
            return Ok(());
        };
        if live {
            return bridge::control(if paused { "pause" } else { "resume" }, None).await;
        }
        if paused {
            return Ok(());
        }
        // Music is on something else by now, and resuming would play that instead.
        self.play(app, track, f64::from(percent) / 100.0, position)
            .await
    }

    pub async fn seek(&self, seconds: f64) -> Result<(), String> {
        let seconds = if seconds.is_finite() {
            seconds.max(0.0)
        } else {
            0.0
        };
        let now = self.now();
        let live = self.with_session(|session| {
            session.follower.moved_to(seconds, now);
            session.live
        });
        if live != Some(true) {
            return Ok(());
        }
        bridge::control("seek", Some((seconds * 1000.0) as u64)).await
    }

    pub async fn set_volume(&self, volume: f64) -> Result<(), String> {
        let percent = percent(volume);
        let live = self.with_session(|session| {
            session.percent = percent;
            session.live
        });
        if live != Some(true) {
            return Ok(());
        }
        bridge::control("volume", Some(u64::from(percent))).await
    }

    pub async fn stop(self: &Arc<Self>, app: &AppHandle, unpause: bool) -> Result<(), String> {
        if unpause {
            return self.resume_after_video(app).await;
        }
        self.generation.fetch_add(1, Ordering::SeqCst);
        match self
            .session
            .lock()
            .ok()
            .and_then(|mut session| session.take())
        {
            // A song someone started in Music themselves keeps playing.
            Some(session) => {
                let verb = if session.live { "stop" } else { "volume" };
                bridge::control(verb, Some(u64::from(session.volume_before))).await
            }
            None => Ok(()),
        }
    }

    pub fn shutdown(&self) {
        self.generation.fetch_add(1, Ordering::SeqCst);
        if let Some(session) = self
            .session
            .lock()
            .ok()
            .and_then(|mut session| session.take())
        {
            let verb = if session.live { "stop" } else { "volume" };
            bridge::control_detached(verb, u64::from(session.volume_before));
        }
    }

    pub async fn pause_for_video(self: &Arc<Self>, app: &AppHandle) -> Result<bool, String> {
        let playing = self.with_session(|session| session.live && !session.follower.paused);
        if playing != Some(true) {
            return Ok(false);
        }
        self.set_paused(app, true).await?;
        self.with_session(|session| session.paused_for_video = true);
        Ok(true)
    }

    pub fn paused_for_video(&self) -> bool {
        self.with_session(|session| session.paused_for_video)
            .unwrap_or(false)
    }

    pub async fn resume_after_video(self: &Arc<Self>, app: &AppHandle) -> Result<(), String> {
        if self.paused_for_video() {
            self.set_paused(app, false).await?;
        }
        Ok(())
    }

    pub fn playback(&self) -> Option<Playback> {
        self.with_session(|session| Playback {
            live: session.live,
            paused: session.follower.paused,
            track_id: session.track.id.clone(),
            position_seconds: session.follower.position,
            duration_seconds: session.follower.duration,
        })
    }
}

fn emit(app: &AppHandle, track_id: &str, mut payload: Value) {
    payload["trackId"] = json!(track_id);
    payload["connectorId"] = json!(ID);
    let _ = app.emit("music://event", payload);
}

#[cfg(test)]
mod tests {
    use super::percent;

    #[test]
    fn volume_stays_inside_what_music_accepts() {
        assert_eq!(percent(0.82), 82);
        assert_eq!(percent(-1.0), 0);
        assert_eq!(percent(7.0), 100);
        assert_eq!(percent(f64::NAN), 0);
    }
}

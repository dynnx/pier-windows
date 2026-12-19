//! Whisper in place of Apple's speech recognition, for Windows. It hears a stretch of sound at a
//! time, so a film is cut at its pauses, and what is being said on live TV is heard again as it
//! grows. One thread per video; nothing leaves this computer.

use super::speech::{self, Step, Word, FRAME};
use crate::asr_model::{self, Model};
use crate::subsync::vad;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::ffi::c_void;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::mpsc::{channel, Receiver, Sender};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Instant;
use whisper_rs::{
    FullParams, SamplingStrategy, WhisperContext, WhisperContextParameters, WhisperState,
};

const RATE: usize = 16_000;
/// Live sound waiting for longer than this is given up: the web side starts again at the live edge.
const BEHIND_SEC: usize = 60;

const SMALL: Model = Model {
    file: "ggml-small-q5_1.bin",
    urls: &["https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin"],
    sha256: "ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb",
    bytes: 190_085_487,
};
const BASE: Model = Model {
    file: "ggml-base-q5_1.bin",
    urls: &["https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base-q5_1.bin"],
    sha256: "422f1ae452ade6f30a004d7e5c6a43195e4433bc370bf23fac9cc591f01a8898",
    bytes: 59_707_625,
};

fn threads() -> usize {
    std::thread::available_parallelism().map_or(4, usize::from)
}

fn model() -> &'static Model {
    if speech::use_small_model(threads()) {
        &SMALL
    } else {
        &BASE
    }
}

/// whisper.cpp is built with these and would end the whole app on a processor without them.
fn able() -> bool {
    #[cfg(target_arch = "x86_64")]
    {
        is_x86_feature_detected!("avx2")
            && is_x86_feature_detected!("fma")
            && is_x86_feature_detected!("f16c")
    }
    #[cfg(not(target_arch = "x86_64"))]
    {
        true
    }
}

enum Message {
    Sound(Vec<f32>),
    End,
}

type Sessions = Mutex<HashMap<i64, (Sender<Message>, Arc<AtomicBool>)>>;
fn sessions() -> &'static Sessions {
    static SESSIONS: OnceLock<Sessions> = OnceLock::new();
    SESSIONS.get_or_init(Default::default)
}

/// Threads that may be reading a model. One that was stopped needs a moment to end.
static AT_WORK: AtomicUsize = AtomicUsize::new(0);

struct AtWork;
impl AtWork {
    fn begin() -> Self {
        AT_WORK.fetch_add(1, Ordering::SeqCst);
        Self
    }
}
impl Drop for AtWork {
    fn drop(&mut self) {
        AT_WORK.fetch_sub(1, Ordering::SeqCst);
    }
}

pub fn size(app: &tauri::AppHandle) -> u64 {
    asr_model::size(app, &[&SMALL, &BASE])
}

/// Deletes the speech files, or says "busy" while subtitles are made with them.
pub async fn remove(app: &tauri::AppHandle) -> Result<(), String> {
    remove_when_idle(|| asr_model::remove(app, &[&SMALL, &BASE])).await
}

async fn remove_when_idle(remove: impl Fn() -> Result<(), String>) -> Result<(), String> {
    for _ in 0..30 {
        {
            // Held while deleting, so nothing starts in between.
            let sessions = sessions().lock().map_err(|e| e.to_string())?;
            if !sessions.is_empty() {
                break;
            }
            if AT_WORK.load(Ordering::SeqCst) == 0 {
                return remove();
            }
        }
        tokio::time::sleep(std::time::Duration::from_millis(100)).await;
    }
    Err("busy".into())
}

fn send(id: i64, message: Message) {
    if let Ok(sessions) = sessions().lock() {
        if let Some((sender, _)) = sessions.get(&id) {
            let _ = sender.send(message);
        }
    }
}

pub async fn check(app: &tauri::AppHandle, language: &str) -> Value {
    if !able() {
        return json!({ "why": "platform" });
    }
    if speech::whisper_language(language).is_none() {
        return json!({ "why": "language" });
    }
    let model = model();
    json!({
        "ok": true,
        "engine": "whisper",
        "installed": asr_model::installed(app, model).is_some(),
        "megabytes": (model.bytes as f64 / 1e6).round(),
    })
}

pub fn start(app: &tauri::AppHandle, id: i64, language: &str, live: bool) {
    let (sender, receiver) = channel();
    let stopped = Arc::new(AtomicBool::new(false));
    if let Ok(mut sessions) = sessions().lock() {
        sessions.insert(id, (sender, stopped.clone()));
    }
    let at_work = AtWork::begin();
    let (app, language) = (app.clone(), language.to_owned());
    let worker = move || {
        let _at_work = at_work;
        let tell = |event: Value| {
            if let Some(job) = super::job(id) {
                job.heard(id, event);
            }
        };
        let result = prepare(&app, &stopped, &tell)
            .and_then(|path| listen(&path, &language, live, &receiver, &stopped, &tell));
        if !stopped.load(Ordering::Relaxed) {
            tell(match result {
                Ok(()) => json!({ "type": "done" }),
                Err(message) => json!({ "type": "failed", "message": message }),
            });
        }
        if let Ok(mut sessions) = sessions().lock() {
            sessions.remove(&id);
        }
    };
    if let Err(error) = std::thread::Builder::new()
        .name("subling-ears".into())
        .spawn(worker)
    {
        if let Some(job) = super::job(id) {
            job.heard(
                id,
                json!({ "type": "failed", "message": error.to_string() }),
            );
        }
    }
}

pub fn push(id: i64, sound: &[u8]) {
    let samples = sound
        .chunks_exact(2)
        .map(|b| f32::from(i16::from_le_bytes([b[0], b[1]])) / 32_768.0)
        .collect();
    send(id, Message::Sound(samples));
}

pub fn finish(id: i64) {
    send(id, Message::End);
}

pub fn stop(id: i64) {
    let session = sessions()
        .lock()
        .ok()
        .and_then(|mut sessions| sessions.remove(&id));
    if let Some((_, stopped)) = session {
        stopped.store(true, Ordering::Relaxed);
    }
}

/// The model's file, downloaded first when it is not there: the person was asked (made-texts.ts).
fn prepare(
    app: &tauri::AppHandle,
    stopped: &AtomicBool,
    tell: &(dyn Fn(Value) + Sync),
) -> Result<String, String> {
    let model = model();
    if let Some(path) = asr_model::installed(app, model) {
        return Ok(path.to_string_lossy().into_owned());
    }
    let progress = |got: u64, all: u64| {
        tell(json!({ "type": "loading", "progress": got as f64 / all.max(1) as f64 }));
    };
    let path = tauri::async_runtime::block_on(asr_model::install(app, model, &progress, stopped))?;
    Ok(path.to_string_lossy().into_owned())
}

fn speech_in(sound: &[f32]) -> Vec<bool> {
    match vad::speech_probs(sound) {
        Ok(likely) => likely.iter().map(|p| *p >= 0.4).collect(),
        Err(_) => speech::loud(sound),
    }
}

fn listen(
    model: &str,
    tag: &str,
    live: bool,
    receiver: &Receiver<Message>,
    stopped: &AtomicBool,
    tell: &(dyn Fn(Value) + Sync),
) -> Result<(), String> {
    let language = speech::whisper_language(tag).ok_or("unknown language")?;
    whisper_rs::install_logging_hooks();
    let mut options = WhisperContextParameters::default();
    options.use_gpu(false);
    let context = WhisperContext::new_with_params(model, options)
        .map_err(|e| format!("speech model: {e}"))?;
    let mut state = context
        .create_state()
        .map_err(|e| format!("speech model: {e}"))?;
    let mut hear = |sound: &[f32], speech: &[bool], draft: bool| {
        transcribe(
            &context,
            &mut state,
            sound,
            speech,
            language,
            speech::opening(tag),
            draft,
            stopped,
        )
    };
    if stopped.load(Ordering::Relaxed) {
        return Ok(());
    }
    tell(json!({ "type": "ready" }));

    let mut sound: Vec<f32> = Vec::new();
    let mut before = 0_usize; // samples already dealt with
    let mut ended = false;
    let mut first = true;
    let mut drafted = false;
    let mut next_look = 0_usize; // samples since the start
    loop {
        if !ended {
            match receiver.recv() {
                Ok(Message::Sound(more)) => sound.extend(more),
                Ok(Message::End) => ended = true,
                Err(_) => return Ok(()),
            }
            while let Ok(message) = receiver.try_recv() {
                match message {
                    Message::Sound(more) => sound.extend(more),
                    Message::End => ended = true,
                }
            }
        }
        // Everything that can be dealt with now, then back to waiting for more.
        loop {
            if stopped.load(Ordering::Relaxed) {
                return Ok(());
            }
            if live && sound.len() > BEHIND_SEC * RATE {
                return Err("The computer can't keep up with the sound.".into());
            }
            if live && !ended && before + sound.len() < next_look {
                break;
            }
            let enough = (speech::film_part(first) * RATE as f32) as usize + FRAME;
            if !live && !ended && sound.len() < enough {
                break;
            }
            // What is looked at is bounded, so a long wait costs no more than a short one.
            let look = &sound[..sound.len().min(40 * RATE)];
            let speech = speech_in(look);
            let step = if live && !ended {
                speech::live_step(&speech)
            } else {
                speech::film_step(&speech, first, ended && look.len() == sound.len())
            };
            let at = |seconds: f32| before as f64 / RATE as f64 + f64::from(seconds);
            let words = |words: Vec<Word>, last: bool, length: usize| {
                let words: Vec<Value> = words
                    .into_iter()
                    .map(|w| json!([w.text, at(w.start), at(w.end)]))
                    .collect();
                let to = at(length as f32 / RATE as f32);
                tell(
                    json!({ "type": "words", "final": last, "from": at(0.0), "to": to, "words": words }),
                );
            };
            match step {
                Step::Wait => {
                    next_look = before + sound.len() + RATE / 5;
                    break;
                }
                Step::Skip(count) => {
                    let count = if ended && count == speech.len() {
                        look.len()
                    } else {
                        count * FRAME
                    };
                    if drafted {
                        words(vec![], true, count);
                        drafted = false;
                    }
                    sound.drain(..count);
                    before += count;
                    if count == 0 || sound.len() < FRAME {
                        break;
                    }
                }
                Step::Final(count) => {
                    let frames = count.min(speech.len());
                    let count = if ended && frames == speech.len() {
                        look.len()
                    } else {
                        frames * FRAME
                    };
                    let found = hear(&sound[..count], &speech[..frames], false)?;
                    if stopped.load(Ordering::Relaxed) {
                        return Ok(());
                    }
                    if drafted || !found.is_empty() {
                        words(found, true, count);
                    }
                    drafted = false;
                    first = false;
                    sound.drain(..count);
                    before += count;
                    next_look = 0;
                }
                Step::Draft => {
                    let begun = Instant::now();
                    let found = hear(look, &speech, true)?;
                    if stopped.load(Ordering::Relaxed) {
                        return Ok(());
                    }
                    if !found.is_empty() {
                        words(found, false, look.len());
                        drafted = true;
                    }
                    // Half of the time at most, however slow this computer is.
                    let rest = (begun.elapsed().as_secs_f32() * 2.0).max(1.0);
                    next_look = before + sound.len() + (rest * RATE as f32) as usize;
                    break;
                }
            }
        }
        if ended {
            return Ok(());
        }
    }
}

unsafe extern "C" fn aborted(stopped: *mut c_void) -> bool {
    // SAFETY: points at the session's flag, which outlives the call that is given it.
    unsafe { &*stopped.cast::<AtomicBool>() }.load(Ordering::Relaxed)
}

#[allow(clippy::too_many_arguments)]
fn transcribe(
    context: &WhisperContext,
    state: &mut WhisperState,
    sound: &[f32],
    speech: &[bool],
    language: &str,
    opening: Option<&str>,
    draft: bool,
    stopped: &AtomicBool,
) -> Result<Vec<Word>, String> {
    let (from, to) = speech::spoken_part(speech, sound.len());
    let mut part = sound[from..to].to_vec();
    // Whisper refuses less than a second.
    part.resize(part.len().max(RATE * 5 / 4), 0.0);

    let mut params = FullParams::new(SamplingStrategy::Greedy { best_of: 1 });
    params.set_n_threads(speech::listening_threads(threads()));
    params.set_language(Some(language));
    params.set_translate(false);
    params.set_no_context(true);
    params.set_token_timestamps(true);
    params.set_suppress_blank(true);
    params.set_suppress_nst(true);
    params.set_print_special(false);
    params.set_print_progress(false);
    params.set_print_realtime(false);
    params.set_print_timestamps(false);
    if let Some(opening) = opening {
        params.set_initial_prompt(opening);
    }
    if part.len() < 14 * RATE {
        // Half of Whisper's window of 30 seconds, in half of the time.
        params.set_audio_ctx(768);
    }
    if draft {
        // No second tries: the next draft comes right after.
        params.set_temperature_inc(0.0);
    }
    // whisper-rs's own safe way to abort reads its closure through the wrong type (0.14.4).
    // SAFETY: `aborted` only reads the flag, which is borrowed until `full` below has returned.
    unsafe {
        params.set_abort_callback(Some(aborted));
        params.set_abort_callback_user_data((stopped as *const AtomicBool).cast_mut().cast());
    }
    if let Err(error) = state.full(params, &part) {
        return if stopped.load(Ordering::Relaxed) {
            Ok(vec![])
        } else {
            Err(format!("speech: {error}"))
        };
    }

    let wrong = |e: whisper_rs::WhisperError| format!("speech: {e}");
    let shift = from as f32 / RATE as f32;
    let end = context.token_eot();
    let mut pieces = Vec::new();
    for segment in 0..state.full_n_segments().map_err(wrong)? {
        for token in 0..state.full_n_tokens(segment).map_err(wrong)? {
            let data = state.full_get_token_data(segment, token).map_err(wrong)?;
            // Everything from there on is a mark, not text.
            if data.id < end {
                let bytes = state.full_get_token_bytes(segment, token).map_err(wrong)?;
                pieces.push((
                    bytes,
                    data.t0 as f32 / 100.0 + shift,
                    data.t1 as f32 / 100.0 + shift,
                ));
            }
        }
    }
    let words = speech::fit(speech::join(pieces, language), speech);
    Ok(if speech::invented(&words) {
        vec![]
    } else {
        words
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_models_are_named_whole() {
        assert!(SMALL.bytes > BASE.bytes);
        for model in [&SMALL, &BASE] {
            assert!(model.urls[0].ends_with(model.file));
            assert_eq!(model.sha256.len(), 64);
        }
    }

    #[tokio::test]
    async fn the_model_stays_while_it_is_used() {
        let removed = AtomicUsize::new(0);
        let remove = || {
            removed.fetch_add(1, Ordering::SeqCst);
            Ok(())
        };
        let (sender, _receiver) = channel();
        let stopped = Arc::new(AtomicBool::new(false));
        let at_work = AtWork::begin();
        sessions().lock().unwrap().insert(-1, (sender, stopped));
        assert_eq!(remove_when_idle(remove).await, Err("busy".into()));

        // Stopped, but its thread is still ending: waited for.
        stop(-1);
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis(300));
            drop(at_work);
        });
        let begun = Instant::now();
        assert_eq!(remove_when_idle(remove).await, Ok(()));
        assert!(begun.elapsed().as_millis() >= 200);
        assert_eq!(removed.load(Ordering::SeqCst), 1);
    }

    /// HARBOR_SPEECH_MODEL and HARBOR_SPEECH_PCM (16 kHz mono s16le, English) name the files.
    #[test]
    #[ignore = "needs a speech model"]
    fn writes_down_real_speech() {
        let model = std::env::var("HARBOR_SPEECH_MODEL").unwrap();
        let pcm = std::fs::read(std::env::var("HARBOR_SPEECH_PCM").unwrap()).unwrap();
        for live in [false, true] {
            let (sender, receiver) = channel();
            let pcm = pcm.clone();
            std::thread::spawn(move || {
                for block in pcm.chunks(6400) {
                    let samples = block
                        .chunks_exact(2)
                        .map(|b| f32::from(i16::from_le_bytes([b[0], b[1]])) / 32_768.0);
                    let _ = sender.send(Message::Sound(samples.collect()));
                    if live {
                        std::thread::sleep(std::time::Duration::from_millis(200));
                    }
                }
                let _ = sender.send(Message::End);
            });
            let heard = Mutex::new(Vec::new());
            let begun = Instant::now();
            let tell = |event: Value| heard.lock().unwrap().push(event);
            listen(
                &model,
                "en",
                live,
                &receiver,
                &AtomicBool::new(false),
                &tell,
            )
            .unwrap();
            println!("live {live}: {:?}", begun.elapsed());
            for event in heard.lock().unwrap().iter() {
                println!("{event}");
            }
            // The last thing said is settled too, not left as a draft.
            assert_eq!(heard.lock().unwrap().last().unwrap()["final"], true);
            assert!(heard
                .lock()
                .unwrap()
                .iter()
                .any(|e| e["type"] == "words" && e["final"] == true));
        }
    }
}

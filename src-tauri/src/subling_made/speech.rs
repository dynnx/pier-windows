//! The parts of making subtitles with Whisper (whisper.rs) that need no model: which language and
//! model, where the sound is cut, and how its pieces become timed words.

/// 16 kHz sound is judged in frames of this many samples (32 ms).
pub const FRAME: usize = 512;
const RATE: f32 = 16_000.0;

fn frames(seconds: f32) -> usize {
    (seconds * RATE / FRAME as f32).round() as usize
}

/// Whisper's code for a language as Subling names it, or None when it does not know it.
pub fn whisper_language(tag: &str) -> Option<&'static str> {
    // What the base and small models know. Cantonese only came with the largest one.
    const KNOWN: &[&str] = &[
        "en", "zh", "de", "es", "ru", "ko", "fr", "ja", "pt", "tr", "pl", "ca", "nl", "ar", "sv",
        "it", "id", "hi", "fi", "vi", "he", "uk", "el", "ms", "cs", "ro", "da", "hu", "ta", "no",
        "th", "ur", "hr", "bg", "lt", "la", "mi", "ml", "cy", "sk", "te", "fa", "lv", "bn", "sr",
        "az", "sl", "kn", "et", "mk", "br", "eu", "is", "hy", "ne", "mn", "bs", "kk", "sq", "sw",
        "gl", "mr", "pa", "si", "km", "sn", "yo", "so", "af", "oc", "ka", "be", "tg", "sd", "gu",
        "am", "yi", "lo", "uz", "fo", "ht", "ps", "tk", "nn", "mt", "sa", "lb", "my", "bo", "tl",
        "mg", "as", "tt", "haw", "ln", "ha", "ba", "jw", "su",
    ];
    let base = tag.split(['-', '_']).next()?.to_ascii_lowercase();
    let base = match base.as_str() {
        "nb" => "no",
        "iw" => "he",
        "in" => "id",
        "jv" => "jw",
        "fil" => "tl",
        "cmn" => "zh",
        other => other,
    };
    KNOWN.iter().find(|known| **known == base).copied()
}

/// Whisper writes both kinds of Chinese; a first sentence in the wanted one keeps it to that.
pub fn opening(tag: &str) -> Option<&'static str> {
    let tag = tag.to_ascii_lowercase();
    if whisper_language(&tag) != Some("zh") {
        return None;
    }
    let traditional = ["hant", "tw", "hk", "mo"];
    Some(
        if tag
            .split(['-', '_'])
            .any(|part| traditional.contains(&part))
        {
            "以下是普通話的句子。"
        } else {
            "以下是普通话的句子。"
        },
    )
}

/// Languages written without spaces: every piece stands for itself.
fn dense(language: &str) -> bool {
    ["zh", "ja", "th", "lo", "km", "my", "bo"].contains(&language)
}

/// The better model needs about eight threads to stay ahead of a film next to the picture.
pub fn use_small_model(threads: usize) -> bool {
    threads >= 8
}

/// Half of the threads, so that the picture keeps the rest.
pub fn listening_threads(threads: usize) -> i32 {
    (threads / 2).clamp(1, 6) as i32
}

/// Which frames are speech, judged by loudness alone.
pub fn loud(sound: &[f32]) -> Vec<bool> {
    let levels: Vec<f32> = sound
        .chunks_exact(FRAME)
        .map(|frame| (frame.iter().map(|v| v * v).sum::<f32>() / FRAME as f32).sqrt())
        .collect();
    let mut sorted = levels.clone();
    sorted.sort_by(f32::total_cmp);
    // Speech pauses even when someone talks all the time, so the quietest part shows the background.
    let quiet = sorted.get(sorted.len() / 10).copied().unwrap_or(0.0);
    let bar = (quiet * 2.5).clamp(0.004, 0.03);
    levels.iter().map(|level| *level > bar).collect()
}

/// How a stretch of sound is cut. All counts are frames.
#[derive(Debug, PartialEq, Clone, Copy)]
pub enum Step {
    Wait,
    /// Nobody speaks in this much of it.
    Skip(usize),
    /// This much is complete and can be written down for good.
    Final(usize),
    /// Still being said: write down what is there for now.
    Draft,
}

/// Seconds of a film heard in one go: a short first part, so that subtitles come soon.
pub fn film_part(first: bool) -> f32 {
    if first {
        12.0
    } else {
        28.0
    }
}

/// The runs of at least `least` frames without speech, within a range.
fn pauses(speech: &[bool], from: usize, to: usize, least: usize) -> Vec<(usize, usize)> {
    let mut found = Vec::new();
    let mut begin = None;
    for i in from..=to {
        let silent = i < to && !speech[i];
        match (silent, begin) {
            (true, None) => begin = Some(i),
            (false, Some(b)) => {
                if i - b >= least {
                    found.push((b, i));
                }
                begin = None;
            }
            _ => {}
        }
    }
    found
}

/// The middle of the longest pause between two moments, or the end when nobody breathes.
fn cut_between(speech: &[bool], from: usize, to: usize) -> usize {
    let to = to.min(speech.len());
    let from = from.min(to);
    pauses(speech, from, to, 2)
        .into_iter()
        .max_by_key(|(a, b)| b - a)
        .map_or(to, |(a, b)| (a + b) / 2)
        .max(1)
}

pub fn film_step(speech: &[bool], first: bool, ended: bool) -> Step {
    let whole = frames(film_part(first));
    if speech.len() < whole && !ended {
        return Step::Wait;
    }
    if speech.is_empty() {
        return Step::Skip(0);
    }
    if !spoken(speech) {
        // A word may just have begun.
        return Step::Skip(if ended {
            speech.len()
        } else {
            speech.len() - frames(0.5)
        });
    }
    if speech.len() <= whole && ended {
        return Step::Final(speech.len());
    }
    Step::Final(cut_between(speech, whole / 2, whole))
}

pub fn live_step(speech: &[bool]) -> Step {
    let keep = frames(0.5);
    if speech.len() < frames(1.0) {
        return Step::Wait;
    }
    if !spoken(speech) {
        return Step::Skip(speech.len() - keep);
    }
    // Far behind: longer parts are heard faster.
    let most = frames(if speech.len() > frames(20.0) {
        28.0
    } else {
        10.0
    });
    let until = speech.len().min(most);
    let begin = speech.iter().position(|s| *s).unwrap_or(0);
    let pause = pauses(speech, begin, until, frames(0.7)).pop();
    if let Some((silence, _)) = pause {
        if spoken(&speech[..silence]) {
            return Step::Final(silence + frames(0.35));
        }
    }
    if speech.len() >= most {
        return Step::Final(cut_between(speech, most * 2 / 5, most));
    }
    Step::Draft
}

/// A click or a breath is not worth listening to: Whisper makes sentences up from those.
fn spoken(speech: &[bool]) -> bool {
    speech.iter().filter(|s| **s).count() >= frames(0.2)
}

/// The samples from the first to the last speech, with a little around it.
pub fn spoken_part(speech: &[bool], samples: usize) -> (usize, usize) {
    let first = speech.iter().position(|s| *s).unwrap_or(0);
    let last = speech
        .iter()
        .rposition(|s| *s)
        .map_or(speech.len(), |i| i + 1);
    let from = first.saturating_sub(frames(0.2)) * FRAME;
    let to = (last + frames(0.3)) * FRAME;
    (from.min(samples), to.min(samples))
}

#[derive(Debug, Clone, PartialEq)]
pub struct Word {
    pub text: String,
    pub start: f32,
    pub end: f32,
}

/// Words out of Whisper's pieces, which are parts of words and at times parts of a letter. In a
/// language with spaces a piece without one belongs to the word before it; punctuation always does.
pub fn join(pieces: impl IntoIterator<Item = (Vec<u8>, f32, f32)>, language: &str) -> Vec<Word> {
    let dense = dense(language);
    let mut words: Vec<Word> = Vec::new();
    let mut letters: Vec<u8> = Vec::new();
    let mut began = 0.0;
    for (bytes, start, end) in pieces {
        if letters.is_empty() {
            began = start;
        }
        letters.extend(bytes);
        let text = match std::str::from_utf8(&letters) {
            Ok(text) => text.to_owned(),
            Err(error) => {
                if error.error_len().is_some() {
                    letters.clear();
                }
                continue;
            }
        };
        letters.clear();
        if text.is_empty() {
            continue;
        }
        let marks = !text.chars().any(char::is_alphanumeric);
        let opens = text
            .trim_start()
            .starts_with(['¿', '¡', '«', '“', '「', '『', '(']);
        let same = if dense {
            marks && !opens
        } else {
            !text.starts_with(char::is_whitespace) || (marks && !opens)
        };
        match words.last_mut() {
            Some(word) if same || !word.text.chars().any(char::is_alphanumeric) => {
                word.text.push_str(&text);
                word.end = word.end.max(end);
            }
            _ => words.push(Word {
                text,
                start: began,
                end,
            }),
        }
    }
    words.retain(|word| word.text.chars().any(char::is_alphanumeric));
    words
}

/// Whisper stretches words over the silence beside them and writes some where nobody speaks. Times
/// are pulled back to the speech; words far from any are dropped.
pub fn fit(words: Vec<Word>, speech: &[bool]) -> Vec<Word> {
    let seconds = FRAME as f32 / RATE;
    let whole = speech.len() as f32 * seconds;
    let frame = |at: f32| ((at / seconds) as usize).min(speech.len());
    let mut out: Vec<Word> = Vec::with_capacity(words.len());
    for mut word in words {
        let near = frame((word.start - 0.5).max(0.0))..frame(word.end.max(word.start) + 0.5);
        if !speech[near].iter().any(|s| *s) {
            continue;
        }
        let (from, to) = (frame(word.start.max(0.0)), frame(word.end.max(0.0)));
        if let Some(first) = speech[from.min(to)..to].iter().position(|s| *s) {
            let last = from + speech[from..to].iter().rposition(|s| *s).unwrap_or(0) + 1;
            word.start = word.start.max((from + first) as f32 * seconds - 0.1);
            word.end = word.end.min(last as f32 * seconds + 0.15);
        }
        word.start = word.start.max(out.last().map_or(0.0, |w| w.end)).min(whole);
        word.end = word.end.max(word.start + 0.05);
        out.push(word);
    }
    out
}

/// Credits Whisper learned from subtitle files and writes over music.
pub fn invented(words: &[Word]) -> bool {
    let text: String = words
        .iter()
        .map(|w| w.text.as_str())
        .collect::<String>()
        .to_lowercase();
    [
        "amara.org",
        "opensubtitles",
        "subtitles by",
        "sous-titrage st",
        "untertitel im auftrag",
    ]
    .iter()
    .any(|credit| text.contains(credit))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// `(speech, seconds)` one after another.
    fn sound(parts: &[(bool, f32)]) -> Vec<bool> {
        parts
            .iter()
            .flat_map(|(s, t)| vec![*s; frames(*t)])
            .collect()
    }

    fn near(step: Step, seconds: f32) -> bool {
        matches!(step, Step::Final(n) if n.abs_diff(frames(seconds)) <= 2)
    }

    #[test]
    fn languages_get_whispers_names() {
        assert_eq!(whisper_language("fr-CA"), Some("fr"));
        assert_eq!(whisper_language("nb"), Some("no"));
        assert_eq!(whisper_language("zh_TW"), Some("zh"));
        assert_eq!(whisper_language("yue"), None);
        assert_eq!(whisper_language(""), None);
        assert_ne!(opening("zh-TW"), opening("zh-CN"));
        assert_eq!(opening("ja"), None);
    }

    #[test]
    fn some_threads_are_left_for_the_picture() {
        assert_eq!(listening_threads(1), 1);
        assert_eq!(listening_threads(8), 4);
        assert_eq!(listening_threads(32), 6);
        assert!(!use_small_model(4) && use_small_model(8));
    }

    #[test]
    fn a_film_is_cut_at_its_longest_pause() {
        assert_eq!(film_step(&sound(&[(true, 11.0)]), true, false), Step::Wait);
        let first = sound(&[
            (true, 7.0),
            (false, 0.2),
            (true, 1.0),
            (false, 0.8),
            (true, 4.0),
        ]);
        assert!(near(film_step(&first, true, false), 8.6));
        assert!(near(film_step(&sound(&[(true, 40.0)]), false, false), 28.0));
        let end = sound(&[(true, 3.0)]);
        assert_eq!(film_step(&end, false, true), Step::Final(end.len()));
        assert_eq!(film_step(&[], false, true), Step::Skip(0));
        let silent = sound(&[(false, 30.0)]);
        assert_eq!(
            film_step(&silent, false, false),
            Step::Skip(silent.len() - frames(0.5))
        );
    }

    #[test]
    fn live_speech_is_drafted_until_a_pause() {
        assert_eq!(live_step(&sound(&[(true, 0.5)])), Step::Wait);
        assert!(matches!(live_step(&sound(&[(false, 3.0)])), Step::Skip(_)));
        assert_eq!(
            live_step(&sound(&[(false, 0.3), (true, 3.0), (false, 0.3)])),
            Step::Draft
        );
        assert!(near(live_step(&sound(&[(true, 3.0), (false, 0.8)])), 3.35));
        assert!(near(
            live_step(&sound(&[(true, 6.0), (false, 0.4), (true, 4.0)])),
            6.2
        ));
        assert!(near(live_step(&sound(&[(true, 60.0)])), 28.0));
    }

    #[test]
    fn every_cut_moves_on() {
        for length in 1..90 {
            for speech in [true, false] {
                let part = vec![speech; length * 11];
                for step in [
                    live_step(&part),
                    film_step(&part, true, true),
                    film_step(&part, false, false),
                ] {
                    if let Step::Final(n) | Step::Skip(n) = step {
                        assert!(n > 0 && n <= part.len(), "{length} {speech} {step:?}");
                    }
                }
            }
        }
    }

    #[test]
    fn pieces_become_words() {
        let piece = |text: &str, a: f32, b: f32| (text.as_bytes().to_vec(), a, b);
        let words = join(
            [
                piece(" Bon", 0.0, 0.2),
                piece("jour", 0.2, 0.5),
                piece(",", 0.5, 0.6),
                piece(" vous", 0.7, 0.9),
                piece(" !", 0.9, 1.0),
            ],
            "fr",
        );
        let texts: Vec<&str> = words.iter().map(|w| w.text.as_str()).collect();
        assert_eq!(texts, [" Bonjour,", " vous !"]);
        assert_eq!((words[0].start, words[0].end), (0.0, 0.6));
        let spanish = join(
            [
                piece(" ¿", 0.0, 0.1),
                piece("Qué", 0.1, 0.3),
                piece(" tal", 0.3, 0.5),
                piece("?", 0.5, 0.6),
            ],
            "es",
        );
        assert_eq!(
            spanish.iter().map(|w| w.text.as_str()).collect::<Vec<_>>(),
            [" ¿Qué", " tal?"]
        );
        // One letter in two pieces.
        let letter = "私".as_bytes();
        let split = join(
            [
                (letter[..2].to_vec(), 0.0, 0.1),
                (letter[2..].to_vec(), 0.1, 0.2),
                piece("は", 0.2, 0.3),
                piece("。", 0.3, 0.4),
            ],
            "ja",
        );
        assert_eq!(
            split.iter().map(|w| w.text.as_str()).collect::<Vec<_>>(),
            ["私", "は。"]
        );
        assert_eq!((split[0].start, split[0].end), (0.0, 0.2));
        assert!(join([piece(" ...", 0.0, 1.0)], "en").is_empty());
    }

    #[test]
    fn words_stay_on_the_speech() {
        let speech = sound(&[(false, 2.0), (true, 1.0), (false, 4.0)]);
        let word = |text: &str, start, end| Word {
            text: text.into(),
            start,
            end,
        };
        let words = fit(
            vec![
                word(" yes", 0.0, 2.5),
                word(" sir", 2.5, 6.0),
                word(" ghost", 5.0, 6.0),
            ],
            &speech,
        );
        assert_eq!(words.len(), 2);
        assert!((words[0].start - 1.9).abs() < 0.05 && (words[0].end - 2.5).abs() < 0.2);
        assert!((words[1].end - 3.15).abs() < 0.05);
        assert!(words[1].start >= words[0].end);
        assert!(fit(vec![word(" a", 1.0, 2.0)], &[]).is_empty());
    }

    #[test]
    fn loudness_tells_speech_from_silence() {
        let mut pcm = vec![0.001_f32; FRAME * 20];
        pcm.extend((0..FRAME * 20).map(|i| (i as f32 * 0.1).sin() * 0.2));
        let speech = loud(&pcm);
        assert!(speech[..20].iter().all(|s| !s) && speech[20..].iter().all(|s| *s));
        assert!(loud(&[]).is_empty());
    }

    #[test]
    fn learned_credits_are_not_speech() {
        let word = |text: &str| Word {
            text: text.into(),
            start: 0.0,
            end: 1.0,
        };
        assert!(invented(&[word(" Sous-titres"), word(" Amara.org")]));
        assert!(!invented(&[word(" Bonjour")]));
    }
}

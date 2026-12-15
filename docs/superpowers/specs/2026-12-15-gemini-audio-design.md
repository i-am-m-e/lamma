# Gemini audio — design (short)

Date: 2026-12-15. Approved in conversation by the owner ("That all sounds amazing").

## Intent

Remake every Lamma clip with Gemini 3.8 Flash TTS, which the owner judged clearly better than VoiceTut and
than Gemini 3.1 in side-by-side samples, so lessons written over the next two weeks get good audio without
hand work. ElevenLabs voices any line Gemini refuses or garbles.

## Goals

- Every phrase and dialogue line keeps two clips, natural (`.n`) and slow (`.s`), each recorded directly by a
  voice engine. No more software stretching for the slow clip (the owner heard it as distorted).
- Same command and the same skip-what-hasn't-changed behaviour, so a run that stops partway resumes.
- One voice per character, as today.
- Automatic fallback per line, listed in `docs/audio-report.md` so the owner can listen to those lines.
- An audition file (each character saying one line) before the full remake, for the owner to approve or swap
  voices.

## Non-goals

- Live speech in the app: Lamma is a static site, and a key must never reach the browser.
- Checking that each word is the right word (needs speech recognition, a separate decision).
- Sending several lines per request, unless Gemini's daily cap forces it later.

## Anti-goals

- Any API key in the repo, the built site, a log line or an error message.
- Real names in anything committed or sent to a voice service (the made-up cast only).

## Approaches

| Approach | Trade-off | Outcome |
|---|---|---|
| Gemini 3.8, ElevenLabs fallback | Best sound to the owner's ear; 3 requests/min free; fallback slow clip only 0.7× | **Chosen** |
| Gemini 3.1 | The voice from Google's demo, but refused short lines and is a preview model | Owner preferred 3.8 by ear |
| VoiceTut as fallback | Local, slows down properly | Owner rates ElevenLabs higher |
| ElevenLabs for everything | No Egyptian voices on the free plan's API; can't go below 0.7× | Rejected |

## Decided by the owner

- Model `gemini-3.8-flash-tts`, language `ar-EG`, pace set by the prompt:
  natural = "slowly and clearly, like a warm aunt helping a beginner" (the "65" sample);
  slow = "very slowly, a short pause after each word" (the "45" sample).
- The learner's own lines (`me`) use the voice Achernar.
- Fallback goes straight to ElevenLabs (built-in voices, an Egyptian-accent cue, speed 0.7 for both clips;
  the slow clip adds a slow cue). The owner accepts its 0.7× slow clip.
- Both clips of a line come from the same engine.
- Nothing is pushed to the public repo without the owner's OK.

## Builder's calls

- `cast.yaml`: `voice` becomes the Gemini voice name; new `fallback` (ElevenLabs voice ID) and optional
  `style` (for example, sounding like a child). The app already ignores fields it doesn't know.
- A line falls back when Gemini refuses it, or when two takes of a clip fail the checks: the natural clip
  must pass today's stray-sound check and a length range for its text; the slow clip must fit its own range
  and be at least 1.2× as long as the natural one. Exact limits are in the plan and get tuned on the audition.
- Vowel marks are removed before sending to Gemini (they tripped its filter). Risk: a word whose marks say
  who is addressed (إزيِّك to a woman, إزيَّك to a man) may be read the other way. The report says so.
- Gemini requests are spaced to stay under 3 a minute. A wait over 2 minutes (the daily cap) stops the run
  cleanly; finished clips are kept and the next run carries on. The rest are not handed to ElevenLabs.
- The manifest is written after every clip and records which engine made it; the report lists every clip
  ElevenLabs made, every time.
- Keys come from the environment, then `.env` (git-ignored), then `~/.config/lamma-voices.env`.
- Plain HTTP from Python's standard library: nothing new to install. VoiceTut code leaves the script.

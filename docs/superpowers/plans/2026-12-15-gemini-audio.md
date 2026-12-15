# Gemini Audio Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `scripts/make_audio.py` makes every clip with Gemini 3.8 Flash TTS (natural and slow recorded
directly), falling back per line to ElevenLabs, with an audition mode for approving character voices.

**Architecture:** Two engines share one signature, `Engine(clip, pace) -> (wav, rate)`. `make_clip` tries
Gemini for both paces with the existing burst checks plus new length checks, and hands the whole line to
ElevenLabs on a refusal or two failed takes. `run` keeps today's manifest-based skipping, writes the manifest
after every clip, records the engine, and stops cleanly when Gemini's daily cap is hit.

**Tech Stack:** Python 3.15 in `~/.virtualenvs/voicetut` (numpy, soundfile, librosa, PyYAML), standard-library
`urllib` for HTTP, pytest. No new packages.

**Spec:** `docs/superpowers/specs/2026-12-15-gemini-audio-design.md`

## Global Constraints

- Run Python as `~/.virtualenvs/voicetut/bin/python`; tests: `cd scripts && ~/.virtualenvs/voicetut/bin/python -m pytest -q`.
- Tests never touch the network: engines take an injected `post`.
- No API key in any file in the repo, log line, report or exception message. Keys load from the environment,
  then `.env` at the repo root (git-ignored), then `~/.config/lamma-voices.env`.
- Only the made-up cast; no real names anywhere committed or sent to a voice service.
- Commits authored as `i-am-m-e` (repo config); every commit message ends with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Gemini: model `gemini-3.8-flash-tts`, `languageCode` `ar-EG`, endpoint
  `https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`, header `x-goog-api-key`.
- Gemini prompts (verbatim):
  - natural: `Speak in an Egyptian Cairene accent, slowly and clearly, like a warm aunt helping a beginner learn:`
  - slow: `Speak in an Egyptian Cairene accent, very slowly, saying each word clearly with a small pause after it, like a warm aunt helping a complete beginner:`
- ElevenLabs: `POST https://api.elevenlabs.io/v1/text-to-speech/{voice_id}?output_format=mp3_44100_128`, header
  `xi-api-key`, body `{"text", "model_id": "eleven_v4", "language_code": "ar", "voice_settings": {"speed": 0.7}}`.
  Text cues: natural `[Egyptian Arabic accent] {text}`; slow
  `[Egyptian Arabic accent] [speaking very slowly, with a short pause after each word] {text}`.
- Nothing is pushed to GitHub without the owner's OK in chat.

## Review Focus

1. A run killed partway (Ctrl-C, crash): every finished clip must already be in the manifest, and the next run
   must skip it. Test in Task 4.
2. Gemini returns audio that is silent or nearly so: no bursts, so the take fails its checks rather than
   shipping silence. Test in Task 2.
3. An engine error must never carry the key: HTTP error text is built from status and the service's message
   only. Test in Tasks 3 and 5.
4. ElevenLabs out of characters (HTTP 401/402/429): that line is reported as failed, old files and manifest
   entry kept, the run continues. Test in Task 4.
5. Arabic with punctuation (؟ ، !) and quotes survives the JSON body unchanged except for removed vowel marks.
   Test in Task 3.

---

### Task 1: Cast fields and the new clip shape

**Files:**
- Modify: `scripts/make_audio.py` (`Clip`, `plan_clips`, `_fingerprint`, constants)
- Modify: `content/cast.yaml`
- Test: `scripts/test_make_audio.py`

**Interfaces:**
- Produces: `Clip(clip_id: str, text: str, voice: str, fallback: str, style: str = "")` (frozen dataclass);
  `Pace = Literal["n", "s"]`; `plan_clips(content_dir) -> list[Clip]` reading `voice`, `fallback`, `style`
  from the speaker's cast entry; `Engine = Callable[[Clip, Pace], tuple[np.ndarray, int]]`; `TAKES = 2`;
  `GEMINI_MODEL = "gemini-3.8-flash-tts"`; `PIPELINE: str` that includes the model name, `TAKES` and a short
  hash of the four prompt/cue strings (so changing a prompt remakes every clip).

- [ ] **Step 1: Update the test cast and write the failing test**

Test `CAST` gains `fallback` and one `style`:
`me: {..., voice: Achernar, fallback: el-me}` and `tata: {..., voice: Gacrux, fallback: el-tata, style: "an older woman"}`.

```python
def test_plan_reads_voice_fallback_and_style(content):
    assert plan_clips(content) == [
        Clip("p/u1-a", "إزيك؟", "Achernar", "el-me"),
        Clip("p/u1-b", "نوّرتي!", "Gacrux", "el-tata", "an older woman"),
        Clip("d/u1-dlg/l01", "أهلا", "Gacrux", "el-tata", "an older woman"),
    ]
```

Delete `test_plan_uses_voiceText_and_the_speakers_voice` (replaced).

- [ ] **Step 2: Run it; expect FAIL** (`TypeError` on `Clip` arguments).
- [ ] **Step 3: Implement.** `_fingerprint` hashes `text|voice|style|PIPELINE` (not `fallback`).
- [ ] **Step 4: Update `content/cast.yaml`** with these first picks (the audition in Task 6 may change them):

| id | voice | fallback (ElevenLabs) | style |
|---|---|---|---|
| me | Achernar | hpp4J3VqNfWAUOO0d1Us (Bella) | |
| tata | Gacrux | pFZP5JQG7iQjIQuC4Bku (Lily) | an Egyptian grandmother |
| samia | Sulafat | XrExE9yKIg1WjnnlVkGX (Matilda) | |
| dina | Laomedeia | EXAVITQu4vr4xnSDxMaL (Sarah) | |
| salma | Despina | FGY2WhTYpPnrIDTdsKH5 (Laura) | |
| karim | Achird | iP95p4xoKVk53GoZ742B (Chris) | |
| hany | Iapetus | cjVigY5qzO86Huf0OWal (Eric) | |
| mai | Aoede | Xb7hH8MSUJpSbSDYk0k2 (Alice) | |
| farida | Leda | cgSgspJ2msm6clMCkdW9 (Jessica) | a seven-year-old girl |
| youssef | Puck | TX3LPaxmHKxFdv7VOQHJ (Liam) | a seven-year-old boy |

- [ ] **Step 5: Run Python tests and `npm test`** (the app reads `voice` only; extra keys are ignored by
  `src/content/load.ts`). Expected: the new test passes; VoiceTut-specific tests may fail until Task 4 removes
  them, so note which ones and carry on.
- [ ] **Step 6: Commit** `scripts/make_audio.py scripts/test_make_audio.py content/cast.yaml`.

### Task 2: Length checks for a take

**Files:** Modify `scripts/make_audio.py`; Test `scripts/test_make_audio.py`

**Interfaces:**
- Produces: `letters(text: str) -> int` (Arabic letters only: no spaces, punctuation or vowel marks
  U+064B–U+0652); `span(segments) -> float` (first start to last end, 0 if none);
  `fits(segments, text: str, pace: Pace) -> bool`; `slower(natural_segments, slow_segments) -> bool`.
- Values: `MIN_SPAN = 0.25`; natural: `passes(segments, words)` and
  `MIN_SPAN <= span <= 1.0 + 0.2 * letters`; slow: `MIN_SPAN <= span <= 2.0 + 0.35 * letters` (no stray check:
  pauses make short bursts on purpose); `slower`: `span(slow) >= 1.2 * span(natural)`.

- [ ] **Step 1: Failing tests** (use `tone()`; `letters("إزيِّك؟") == 4`, `letters("سلّم على الكل") == 10`):
  `test_letters_ignores_marks_spaces_and_punctuation`; `test_natural_fits_a_normal_take`
  (`[(0.2, 0.9)]`, "إزيك؟" → True); `test_natural_rejects_rambling` (span 3.0 s for "إزيك؟" → False);
  `test_silent_take_fits_nothing` (`[]` → False for both paces); `test_slow_allows_word_pauses`
  (four bursts within 5 s for "سلّم على الكل" → True); `test_slow_rejects_rambling` (span 11 s for "إزيك؟" → False);
  `test_slower_needs_twenty_percent_more` (1.0 vs 1.15 → False; 1.0 vs 1.25 → True).
- [ ] **Step 2: Run; expect FAIL** (`ImportError`).
- [ ] **Step 3: Implement.** **Step 4: Run; expect PASS.** **Step 5: Commit.**

### Task 3: Gemini engine

**Files:** Modify `scripts/make_audio.py`; Test `scripts/test_make_audio.py`

**Interfaces:**
- Produces: `class Refused(Exception)`; `class OutOfQuota(Exception)`;
  `Post = Callable[[str, dict[str, str], bytes], tuple[int, dict[str, str], bytes]]` (url, headers, body →
  status, response headers, body; never raises for HTTP status);
  `gemini_voice(key: str, post: Post = _post, sleep=time.sleep, clock=time.monotonic) -> Engine`.
- Behaviour: text with vowel marks removed; prompt for the pace, plus ` Sound like {style}.` before the colon
  when `clip.style` is set; body
  `{"contents": [{"parts": [{"text": f"{prompt} {plain}"}]}], "generationConfig": {"responseModalities": ["AUDIO"], "speechConfig": {"languageCode": "ar-EG", "voiceConfig": {"prebuiltVoiceConfig": {"voiceName": clip.voice}}}}}`;
  waits so requests are at least `GEMINI_GAP = 20.5` s apart; decodes `inlineData` with `audio/wav` (soundfile)
  or `audio/L16;...rate=N` / `audio/pcm` (16-bit little-endian, default 24000); `promptFeedback.blockReason`
  or no audio part → `Refused(reason)`; HTTP 429 with `RetryInfo.retryDelay <= 120 s` → sleep that long and
  retry (up to 4 times); a longer delay or no delay → `OutOfQuota(message)`; any other non-200 →
  `RuntimeError(f"Gemini HTTP {status}: {service message}")`.

- [ ] **Step 1: Failing tests** with a `FakePost` that records requests and returns scripted responses:
  `test_gemini_request_body` (model in URL, key only in the `x-goog-api-key` header, voice, `ar-EG`, natural
  prompt, marks stripped from "إزيِّك؟" → "إزيك؟", punctuation kept);
  `test_gemini_slow_prompt_and_style`; `test_gemini_decodes_wav_and_pcm`;
  `test_gemini_block_is_refused`; `test_gemini_short_wait_then_success` (fake `sleep` records 7.0);
  `test_gemini_long_wait_is_out_of_quota`; `test_gemini_spaces_requests` (fake clock: second call sleeps ≈ 20.5);
  `test_gemini_error_never_contains_the_key`.
- [ ] **Step 2: Run; expect FAIL.** **Step 3: Implement** (`_post` wraps `urllib.request.urlopen`, catching
  `HTTPError` to return its status and body). **Step 4: PASS.** **Step 5: Commit.**

### Task 4: One clip, the run loop, and ElevenLabs

**Files:** Modify `scripts/make_audio.py`; Test `scripts/test_make_audio.py`

**Interfaces:**
- Consumes: `fits`, `slower`, `span`, `bursts`, `trim`, `Refused`, `OutOfQuota`, `Engine`.
- Produces:
  - `elevenlabs_voice(key: str, post: Post = _post) -> Engine` (request per Global Constraints, `clip.fallback`
    as voice ID, MP3 decoded with soundfile; non-200 → `RuntimeError(f"ElevenLabs HTTP {status}: {detail.message}")`).
  - `@dataclass Made: n: np.ndarray; s: np.ndarray; rate: int; engine: str` (`"gemini"` or `"elevenlabs"`).
  - `make_clip(clip, gemini: Engine, eleven: Engine, takes: int = TAKES, log=print) -> Made`: up to `takes`
    Gemini takes for natural until `fits`, then up to `takes` for slow until `fits` and `slower`; `Refused`, a
    `RuntimeError` take, or running out of takes → ElevenLabs for both paces (one take each, no checks);
    `OutOfQuota` propagates; ElevenLabs `RuntimeError` propagates. Both clips trimmed with `trim`.
  - `Report` gains `fallback: list[str]` and `stopped: str = ""`; loses `weak`.
  - `run(content_dir, out_dir, gemini: Engine, eleven: Engine, takes=TAKES, log=print) -> Report`: skip when
    the old entry's `n` and `s` equal the fingerprint and both files exist; otherwise `make_clip`, write both
    MP3s, set `manifest[id] = {"n": fp, "s": fp, "engine": made.engine}` and write the manifest file at once;
    on `RuntimeError` record `failed` and keep the old entry if its files exist; on `OutOfQuota` set `stopped`,
    keep old entries for this and every later clip, and stop making clips; then remove unwanted MP3s as today
    and write the manifest. `report.fallback` = every id whose manifest entry has `engine == "elevenlabs"`.
- Removes: `voicetut_synth`, `stretch`, `NATURAL`, `MARGIN`, `SLOW`, `_take`, `_badness` (if unused), and their tests.
  `main` is rewired in Task 5; until then only the tests exercise the script.

- [ ] **Step 1: Failing tests.** Replace `FakeVoice` with `FakeEngine(script)` where `script` maps
  `(clip_id, pace)` to a list of outcomes (`"clean"`, `"ramble"`, `"silent"`, `Refused`, `OutOfQuota`,
  `RuntimeError`), consumed per call; default `"clean"` (natural `[(0.2, 0.65)]`, slow `[(0.2, 1.4)]`).
  - `test_gemini_makes_both_paces_and_skips_unchanged`
  - `test_refusal_sends_the_whole_line_to_elevenlabs` (report.fallback lists it; manifest engine `elevenlabs`)
  - `test_two_rambling_takes_fall_back`; `test_slow_not_slower_falls_back`
  - `test_out_of_quota_stops_cleanly` (clips before are in the manifest; this and later clips keep their old
    entries and files; `report.stopped` set; no ElevenLabs call for them)
  - `test_crash_midway_keeps_finished_clips` (an engine raising `KeyboardInterrupt` on the third clip; the
    manifest on disk holds the first two)
  - `test_elevenlabs_failure_reports_and_keeps_old_files`
  - `test_elevenlabs_request_body` and `test_elevenlabs_error_never_contains_the_key`
  - keep: changed text remakes only that clip; removed phrase deletes its files.
- [ ] **Step 2: Run; expect FAIL.** **Step 3: Implement.** **Step 4: Run all Python tests; expect PASS.**
- [ ] **Step 5: Commit.**

### Task 5: Keys, report, audition and the command line

**Files:** Modify `scripts/make_audio.py` (docstring, `load_keys`, `write_report`, `audition`, `main`); Test `scripts/test_make_audio.py`

**Interfaces:**
- Produces: `load_keys(names, env=os.environ, files=KEY_FILES) -> dict[str, str]` (first source wins; skips
  blank lines and `#` comments; missing → `SystemExit` naming the variable, never a value);
  `KEY_FILES = (ROOT / ".env", Path.home() / ".config" / "lamma-voices.env")`;
  `audition(content_dir, out_dir, gemini, eleven, log=print) -> Path`: the first clip each character speaks
  (phrases count for `me`), made with `make_clip`, written as `out_dir/<character>.mp3` (natural, 0.6 s gap,
  slow) and `out_dir/audition.mp3` (all characters, 1 s gaps); touches neither `public/audio` nor the manifest;
  `write_report(report, clips, path)`: lists ElevenLabs lines (`- \`id\` (ElevenLabs): text`), failed lines,
  `stopped` with "run the same command again later", and the vowel-mark risk note.
- CLI: `--dry-run` prints `id, voice, fallback, text`; `--audition` writes to `.superpowers/audition/`.

- [ ] **Step 1: Failing tests:** `test_keys_env_beats_files`, `test_missing_key_names_it_without_values`,
  `test_report_lists_elevenlabs_lines_and_a_stop`, `test_audition_one_line_per_character`.
- [ ] **Step 2: FAIL. Step 3: Implement. Step 4: PASS** plus `npm test` (the app's tests, unchanged).
- [ ] **Step 5: Commit.**

### Task 5b: Free daily routine (amendment, owner-approved 15 Dec)

**Files:** Modify `scripts/make_audio.py`, `scripts/test_make_audio.py`. Spec: the design's Amendment section.

**Interfaces:**
- `ELEVEN_CUES = {"n": "[Egyptian accent]", "s": "[Egyptian accent] [slowly]"}`; `RESERVE = 1000`.
- `eleven_cost(clip) -> int`: characters ElevenLabs charges for both clips, cues included.
- `eleven_chars_left(key, get=_get) -> int`: limit minus used, from `GET /v1/user/subscription`.
- `redo_ids(text, clips) -> list[str]`: clip ids named in pasted text (clip ids, or the notes' labels).
- `Made.why`: "" for Gemini, else "refused" | "failed takes" | "quota". `class GeminiFailed(Exception)` with `.why`,
  raised by `make_clip(..., eleven_ok=...)` when Gemini fails and ElevenLabs may not be used.
- `run(..., budget=None, redo=())`: `budget` is ElevenLabs characters left (None: no limit). Order: redo, then
  new or changed, then upgrades (entries with engine elevenlabs and why quota). After OutOfQuota: changed lines go
  straight to ElevenLabs while `left - cost >= RESERVE`; the rest wait; redo and upgrades wait.
- `Report` gains `filled`, `waiting`, `upgraded`, `redo_left`, `eleven_used`.
- `audition` writes `<character>.gemini.mp3` and `<character>.elevenlabs.mp3`; a Gemini cap skips Gemini only.

**Tests (RED first):** refusal records why; cap fills changed lines with ElevenLabs (why quota); fill stops at the
reserve and keeps old files; a refusal may use the reserve; spare Gemini upgrades quota lines without ElevenLabs;
a refused upgrade keeps the ElevenLabs clips and is not retried; redo goes first and survives a cap; cost counts
cues; chars left reads the subscription; redo ids come from pasted notes; audition gives both engines and survives
a Gemini cap.

### Task 6: Audition with real voices (network; needs the owner)

- [ ] **Step 1:** `~/.virtualenvs/voicetut/bin/python scripts/make_audio.py --audition` (about 10 lines × 2
  paces at 3 requests/min ≈ 7 min). Expected: `.superpowers/audition/audition.mp3` and one file per character.
- [ ] **Step 2:** Send the files to the owner; note any line that fell back.
- [ ] **Step 3:** Apply voice swaps to `content/cast.yaml`; tune the Task 2 limits only if real takes that sound
  right were rejected (record each change as a ruling). Commit. **Stop until the owner approves the voices.**

### Task 7: Remake every clip (network, long)

- [ ] **Step 1:** Run `scripts/make_audio.py` in the background (212 requests at 3/min ≈ 75 min, plus retries).
  If it stops on the daily cap, run it again the next day; it resumes.
- [ ] **Step 2:** Read `docs/audio-report.md`; send the owner the ElevenLabs lines to listen to.
- [ ] **Step 3:** `npm test && npm run build && npm run test:build`. Expected: all pass (the manifest test
  counts files on disk).
- [ ] **Step 4:** Commit `public/audio content docs/audio-report.md`.

### Task 8: Publish (needs the owner)

- [ ] **Step 1:** Privacy grep of the branch diff for real names (names passed only in the command, never
  written to a file). Expected: no matches.
- [ ] **Step 2:** Ask the owner before pushing. On OK: push the branch, open a PR, then merge locally with
  `git merge --no-ff` as `i-am-m-e` and push `main` (not GitHub's merge button), delete the branch, and check
  the live site at iPhone size.

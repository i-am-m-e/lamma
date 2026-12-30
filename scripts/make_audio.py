"""Make Lamma's audio clips ahead of time, on the Mac, with Gemini.

    ~/.virtualenvs/voicetut/bin/python scripts/make_audio.py              # the daily run
    ~/.virtualenvs/voicetut/bin/python scripts/make_audio.py --redo "u1-dlg/l03 p/u2-thanks"
                                                                          # ...and queue lines that sound wrong
    ~/.virtualenvs/voicetut/bin/python scripts/make_audio.py --dry-run    # list what would be made
    ~/.virtualenvs/voicetut/bin/python scripts/make_audio.py --audition   # each character in both voices
    ~/.virtualenvs/voicetut/bin/python scripts/make_audio.py --elevenlabs # let ElevenLabs stand in, by hand

Each phrase and dialogue line gets two MP3s, natural (.n) and slow (.s), under
public/audio/<clip id>.<speed>.mp3. Gemini (gemini-3.8-flash-tts) records both, its pace set by the
prompt. If it refuses a line, or two takes of a clip fail the checks (too long, too short, a stray sound,
or a slow take not clearly slower), the line waits for another night. With --elevenlabs, and only then,
ElevenLabs records both clips of a line that has no usable audio yet, at 0.7x.
public/audio/manifest.json remembers what each file was made from, by which engine and why, and is saved
after every clip, so re-running only makes what is missing or changed.

Run once a day. Gemini is on its paid tier, capped at about 100 requests a day (about 40 lines; it was
10 on the free tier). Gemini takes, in order: lines queued with --redo (kept in the git-ignored
.superpowers/audio-redo.txt, so flags never enter the repo), new or changed lines, then lines ElevenLabs
made because Gemini had hit its cap, then lines whose Gemini takes failed on an earlier day (a refused
line is not asked again). Once the cap is hit, whatever is left keeps its current audio until the next
run; with --elevenlabs, ElevenLabs makes the remaining new or changed lines, keeping RESERVE characters
of its monthly allowance for lines Gemini refuses.
Keys: GEMINI_API_KEY (and ELEVENLABS_API_KEY for --elevenlabs and --audition), from the environment, .env, or ~/.config/lamma-voices.env.
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import io
import json
import os
import re
import sys
import time
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Literal

import numpy as np
import soundfile as sf
import yaml

ROOT = Path(__file__).resolve().parent.parent
TAKES = 2

GEMINI_MODEL = "gemini-3.8-flash-tts"
ELEVEN_MODEL = "eleven_v4"
ELEVEN_SPEED = 0.7  # the slowest ElevenLabs allows
GEMINI_PROMPTS = {
    "n": "Speak in an Egyptian Cairene accent, slowly and clearly, like a warm aunt helping a beginner learn:",
    "s": "Speak in an Egyptian Cairene accent, very slowly, saying each word clearly with a small pause after it, "
    "like a warm aunt helping a complete beginner:",
}
ELEVEN_CUES = {  # ElevenLabs counts these as characters; the owner preferred these short ones by ear
    "n": "[Egyptian accent]",
    "s": "[Egyptian accent] [slowly]",
}
# Gemini 3.8 TTS reads the request text word for word, so on a short line the instructions in front of it
# get spoken too (10-17 s of speech for one word). The strict request sends the line alone and puts the same
# wording in a separate style field (Google's Interactions API). Short lines start with it; other lines get it
# after a take that ran far too long. The wording is GEMINI_PROMPTS, so the fingerprint (_WORDING) is unchanged
# and no clip that is already good gets remade.
SHORT_WORDS = 3  # every take of a line this short uses the strict request; longer lines start with the usual prompt
# The strict slow take: Google's docs set pace with a short style ("speaking slowly") and <short pause> tags
# between words; the long slow prompt came back no slower than the natural take. A second attempt asks more
# firmly. Kept out of the fingerprint, like the strict request itself.
SLOW_STYLES = (  # on 2026-12-20 "speaking slowly" passed 1 of 5 one-word lines; this first one passed 3 of 4
    "speaking very slowly and deliberately, drawing out each syllable, in an Egyptian Cairene accent",
    "speaking extremely slowly and deliberately, drawing out every syllable, in an Egyptian Cairene accent",
)
SHORT_GIVE_UP = 5  # short lines failing in a row before a run leaves the rest of them for another night
RESERVE = 1000  # ElevenLabs characters kept for lines Gemini refuses or garbles
_WORDING = hashlib.sha1(json.dumps([GEMINI_PROMPTS, ELEVEN_CUES], sort_keys=True).encode("utf-8")).hexdigest()[:8]
PIPELINE = f"v3 {GEMINI_MODEL} takes={TAKES} wording={_WORDING}"

Pace = Literal["n", "s"]

@dataclass(frozen=True)
class Clip:
    clip_id: str
    text: str
    voice: str  # Gemini voice name
    fallback: str  # ElevenLabs voice ID
    style: str = ""  # extra delivery note, for example "a seven-year-old girl"


# a clip and a pace -> (waveform, sample rate)
Engine = Callable[..., "tuple[np.ndarray, int]"]  # (clip, pace, strict=False) -> (wav, rate)


@dataclass
class Report:
    made: list[str] = field(default_factory=list)
    skipped: list[str] = field(default_factory=list)
    removed: list[str] = field(default_factory=list)
    failed: list[str] = field(default_factory=list)
    fallback: list[str] = field(default_factory=list)  # clip ids ElevenLabs made
    why: dict[str, str] = field(default_factory=dict)  # ...and why: refused, failed takes, quota
    stopped: str = ""  # why Gemini stopped early (its daily cap), if it did
    filled: list[str] = field(default_factory=list)  # made by ElevenLabs because Gemini was capped
    waiting: list[str] = field(default_factory=list)  # new or changed, left for a later run
    upgraded: list[str] = field(default_factory=list)  # ElevenLabs stand-ins that Gemini has now remade
    redo_left: list[str] = field(default_factory=list)  # queued redos still to do
    eleven_used: int = 0  # ElevenLabs characters spent
    eleven_left: int | None = None  # ...and left this month, if known


# ---------------------------------------------------------------- checking and shaping a take

GAP = 0.18  # quieter stretches shorter than this are inside one burst
STRAY_LEN = 0.3  # a burst shorter than this...
STRAY_GAP = 0.25  # ...starting this long after the speech before it, is a stray sound
# Inside one word, a hush this short is a consonant, not a gap: السبت, الحد and ستة end with a pop after
# 0.2-0.31 s of silence, and the owner heard those takes as clean (2026-12-20).
WORD_GAP = 0.35
LEAD, TAIL = 0.1, 0.15  # silence kept before and after the speech


def bursts(wav: np.ndarray, rate: int) -> list[tuple[float, float]]:
    """Stretches of sound, in seconds, with short pauses inside a burst merged."""
    import librosa

    y = np.asarray(wav, dtype=np.float32)
    if not np.any(y):
        return []
    found: list[list[float]] = []
    for a, b in librosa.effects.split(y, top_db=35, frame_length=1024, hop_length=256):
        a, b = a / rate, b / rate
        if b - a < 0.04:
            continue
        if found and a - found[-1][1] < GAP:
            found[-1][1] = b
        else:
            found.append([a, b])
    return [(a, b) for a, b in found]


def _strays(segments: list[tuple[float, float]]) -> list[int]:
    return [
        i
        for i in range(1, len(segments))
        if segments[i][1] - segments[i][0] < STRAY_LEN and segments[i][0] - segments[i - 1][1] > STRAY_GAP
    ]


def passes(segments: list[tuple[float, float]], words: int) -> bool:
    """A clean take: some speech, no stray burst, and one burst for a one-word phrase."""
    if words == 1:  # join the parts of a word split by a consonant's hush
        joined: list[tuple[float, float]] = []
        for a, b in segments:
            if joined and a - joined[-1][1] <= WORD_GAP:
                joined[-1] = (joined[-1][0], b)
            else:
                joined.append((a, b))
        segments = joined
    if not segments or _strays(segments):
        return False
    return len(segments) == 1 if words == 1 else True


MIN_SPAN = 0.25  # seconds: anything shorter is a blip, not the line
NATURAL_LIMIT = (1.0, 0.2)  # a natural take may last up to 1.0 s + 0.2 s per letter
SLOW_LIMIT = (2.0, 0.35)  # a slow take may last up to 2.0 s + 0.35 s per letter
SLOWER = 1.2  # the slow take must be at least this many times as long as the natural one


def letters(text: str) -> int:
    """Arabic letters in the text: no spaces, punctuation or vowel marks."""
    return sum(1 for ch in text if unicodedata.category(ch) == "Lo")


def span(segments: list[tuple[float, float]]) -> float:
    return segments[-1][1] - segments[0][0] if segments else 0.0


def too_long(segments: list[tuple[float, float]], text: str, pace: Pace) -> bool:
    base, per = NATURAL_LIMIT if pace == "n" else SLOW_LIMIT
    return span(segments) > base + per * letters(text)


def fits(segments: list[tuple[float, float]], text: str, pace: Pace) -> bool:
    """A usable take: long enough to be speech, short enough not to be rambling.

    The natural take also gets the stray-sound check. The slow one doesn't: its pauses between words
    leave short bursts on purpose."""
    base, per = NATURAL_LIMIT if pace == "n" else SLOW_LIMIT
    if not MIN_SPAN <= span(segments) <= base + per * letters(text):
        return False
    return passes(segments, len(text.split())) if pace == "n" else True


def slower(natural: list[tuple[float, float]], slow: list[tuple[float, float]]) -> bool:
    return span(slow) >= SLOWER * span(natural)


def says_sht(wav: np.ndarray, rate: int, text: str) -> bool:
    """False if a line with "sht" in it (wa7ashtini) has no "t": a "t" is a short hush right after the hiss.

    Takes the owner heard as fine fall 45 dB or more within 80 ms of a hiss; "wa7ashini" fell 22."""
    if "شت" not in text:
        return True
    size = int(0.01 * rate)
    n = len(wav) // size
    frames = np.asarray(wav[: n * size], dtype=np.float32).reshape(n, size) * np.hanning(size)
    power = np.abs(np.fft.rfft(frames, 1024)) ** 2
    freq = np.fft.rfftfreq(1024, 1 / rate)
    db = lambda p: 10 * np.log10(p.sum(axis=1) + 1e-9)  # noqa: E731
    level = db(power)
    level = level - level.max()
    hiss = (db(power[:, (freq > 2500) & (freq < 7500)]) > db(power[:, freq < 1000]) + 6) & (level > -30)
    run = 0
    for i, on in enumerate([*hiss, False]):
        if on:
            run += 1
            continue
        if run >= 6 and i < n and level[i : i + 8].min() < -35:
            return True
        run = 0
    return False


# Said to a woman a word ends in -ek, to a man in -ak: "e" is a closed mouth (a low first resonance, F1), "a" an
# open one. In Lamma's own clips every sure "e" before a k, t, s or sh was under 565 Hz and every sure "a" over
# 475 (2026-12-27), so each limit leaves the other vowel's whole range alone.
EK_TOP, AK_BOTTOM = 600.0, 470.0
LAST_WHO = re.compile("([\u064e\u0650])[\u064b-\u0652]*ك\\W*$")
VOWEL_RATE = 11000  # formants are looked for below half of this


def says_who(wav: np.ndarray, rate: int, text: str) -> bool:
    """False if the line's last word ends in -ek or -ak and the take says the other one.

    Only the last word can be found for sure, so a line that says who it's for earlier on always passes."""
    who = LAST_WHO.search(text)
    heard = last_vowel(wav, rate) if who else None
    if heard is None:
        return True
    f1, f2 = heard
    return f1 <= EK_TOP if who[1] == "\u0650" else not (f1 < AK_BOTTOM and f2 > 1500)  # low F2 too is an "o" or "oo"


def last_vowel(wav: np.ndarray, rate: int) -> tuple[float, float] | None:
    """The first two resonances (Hz) of the last vowel, at its loudest; None if there isn't one to measure."""
    y = _lower_rate(np.asarray(wav, dtype=np.float64), rate, VOWEL_RATE)
    size, hop = int(0.03 * VOWEL_RATE), int(0.005 * VOWEL_RATE)
    whole = np.sqrt(np.mean(y**2)) if len(y) else 0.0
    if len(y) < size or whole < 1e-5:
        return None
    frames = [y[i : i + size] for i in range(0, len(y) - size, hop)]
    level = 20 * np.log10(np.array([np.sqrt(np.mean(x**2)) for x in frames]) / whole + 1e-6)
    level = np.convolve(level, np.ones(5) / 5, "same")
    voiced = [_is_voiced(x) for x in frames]
    runs: list[tuple[int, int]] = []
    start = None
    for i, on in enumerate([*((level > -20) & voiced), False]):
        if on and start is None:
            start = i
        elif not on and start is not None:
            if i - start >= 6:
                runs.append((start, i))
            start = None
    if not runs:
        return None
    a, b = runs[-1]
    # the last loud peak: the vowel itself, not an n or m beside it
    peak = next(
        (i for i in range(b - 1, a - 1, -1) if level[i] >= level[max(a, i - 6) : min(b, i + 7)].max() and level[i] > level[a:b].max() - 9),
        None,
    )
    if peak is None:
        return None
    lo = hi = peak
    while lo > a and level[lo - 1] > level[peak] - 3 and peak - lo < 10:
        lo -= 1
    while hi < b - 1 and level[hi + 1] > level[peak] - 3 and hi - peak < 10:
        hi += 1
    found = [f for f in (_resonances(x) for x in frames[lo : hi + 1]) if len(f) > 1]
    if len(found) < 3:
        return None
    return float(np.median([f[0] for f in found])), float(np.median([f[1] for f in found]))


def _lower_rate(y: np.ndarray, rate: int, to: int) -> np.ndarray:
    if rate <= to or not len(y):
        return y
    n = int(len(y) * to / rate)
    return np.fft.irfft(np.fft.rfft(y)[: n // 2 + 1], n) * n / len(y)


def _is_voiced(x: np.ndarray) -> bool:
    ac = np.correlate(x, x, "full")[len(x) - 1 :]
    return bool(ac[VOWEL_RATE // 400 : VOWEL_RATE // 80].max() > 0.45 * ac[0] > 0)


def _resonances(x: np.ndarray, order: int = 10) -> list[float]:
    """The peaks of the voice's spectrum, by linear prediction, lowest first."""
    x = np.append(x[0], x[1:] - 0.97 * x[:-1]) * np.hamming(len(x))
    ac = np.correlate(x, x, "full")[len(x) - 1 : len(x) + order]
    if ac[0] <= 0:
        return []
    grid = ac[np.abs(np.subtract.outer(np.arange(order), np.arange(order)))] + np.eye(order) * ac[0] * 1e-6
    roots = np.roots(np.append(1.0, np.linalg.solve(grid, -ac[1:])))
    roots = roots[roots.imag > 0]
    freq, width = np.angle(roots) * VOWEL_RATE / (2 * np.pi), -np.log(np.abs(roots)) * VOWEL_RATE / np.pi
    return sorted(float(f) for f in freq[(width < 600) & (freq > 200)])


def trim(wav: np.ndarray, rate: int, segments: list[tuple[float, float]], drop_strays: bool = False) -> np.ndarray:
    """Cut the silence to short margins; with drop_strays, also cut stray bursts at the end."""
    y = np.asarray(wav, dtype=np.float32)
    if not segments:
        return y
    keep = list(segments)
    if drop_strays:
        strays = set(_strays(keep))
        while len(keep) > 1 and len(keep) - 1 in strays:
            keep.pop()
            strays = set(_strays(keep))
    start = max(0, int((keep[0][0] - LEAD) * rate))
    end = min(len(y), int((keep[-1][1] + TAIL) * rate))
    out = y[start:end].copy()
    fade = min(len(out) // 4, int(0.01 * rate))
    if fade:
        out[:fade] *= np.linspace(0, 1, fade, dtype=np.float32)
        out[-fade:] *= np.linspace(1, 0, fade, dtype=np.float32)
    return out


# ---------------------------------------------------------------- voice engines

class Refused(Exception):
    """The engine won't voice this text (for example, Gemini's content filter)."""


class OutOfQuota(Exception):
    """The engine's limit resets later: stop the run and carry on next time."""


# url, headers, body -> (status, response headers, body); never raises for an HTTP status
Post = Callable[[str, "dict[str, str]", bytes], "tuple[int, dict[str, str], bytes]"]

GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
GEMINI_STRICT_URL = "https://generativelanguage.googleapis.com/v1beta/interactions"
GEMINI_GAP = 7.0  # seconds between requests: ten never fit in a minute (Tier 1 allows 10 a minute)
LONGEST_WAIT = 120  # seconds; a longer wait means the daily cap
VOWEL_MARKS = re.compile("[\u064b-\u0652]")  # a line full of them trips Gemini's content filter
# ...but one says who the line is for: the short vowel before a last ك, or on a last ت. Without it nourek and
# nourak are the same letters, and the voice guessed the man's form (heard by the owner, 2026-12-27).
WHO_MARK = re.compile("[\u064e\u0650](?=[\u064b-\u0652]*ك(?!\\w))|(?<=ت)[\u064e\u0650](?!\\w)")


def voice_line(text: str) -> str:
    """The line as Gemini gets it: no vowel marks, except the ones that say who it's for."""
    keep = {m.start() for m in WHO_MARK.finditer(text)}
    return VOWEL_MARKS.sub(lambda m: m[0] if m.start() in keep else "", text)


def who_style(text: str, attempt: int) -> str:
    """For the strict request's style, which isn't read aloud: who the line is said to, from its vowel marks.
    A second attempt also spells out the ending."""
    marks = {m[0] for m in WHO_MARK.finditer(text)}
    if len(marks) != 1:
        return ""
    who, end = ("a woman", "-ek") if marks == {"\u0650"} else ("a man", "-ak")
    return f", talking to {who}" + (f', so the last word ends in "{end}"' if attempt > 1 and LAST_WHO.search(text) else "")


def _post(url: str, headers: dict[str, str], body: bytes) -> tuple[int, dict[str, str], bytes]:
    import urllib.request

    return _send(urllib.request.Request(url, data=body, headers=headers, method="POST"))


def _get(url: str, headers: dict[str, str]) -> tuple[int, dict[str, str], bytes]:
    import urllib.request

    return _send(urllib.request.Request(url, headers=headers, method="GET"))


def _send(request) -> tuple[int, dict[str, str], bytes]:
    import urllib.error
    import urllib.request

    try:
        with urllib.request.urlopen(request, timeout=180) as r:
            return r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers or {}), e.read()
    except (urllib.error.URLError, OSError) as e:  # no connection, timeout: a failed take, not a crash
        reason = f"network: {getattr(e, 'reason', e)}"
        return 0, {}, json.dumps({"error": {"message": reason}, "detail": {"message": reason}}).encode("utf-8")


def _json(raw: bytes) -> dict:
    try:
        data = json.loads(raw.decode("utf-8"))
    except ValueError:
        return {}
    return data if isinstance(data, dict) else {}


def _decode(mime: str, data: bytes) -> tuple[np.ndarray, int]:
    if mime.startswith(("audio/L16", "audio/pcm")):
        rate = int(mime.split("rate=")[1].split(";")[0]) if "rate=" in mime else 24000
        return np.frombuffer(data, dtype="<i2").astype(np.float32) / 32768, rate
    wav, rate = sf.read(io.BytesIO(data), dtype="float32")
    return (wav.mean(axis=1) if wav.ndim > 1 else wav).astype(np.float32), rate


def _delay(error: dict) -> float | None:
    for detail in error.get("details") or []:
        if isinstance(detail, dict) and "retryDelay" in detail:
            try:
                return float(str(detail["retryDelay"]).rstrip("s"))
            except ValueError:
                return None
    # The Interactions API gives the wait only in its message: "Please retry in 55s" / "in 16h40m"
    found = re.search(r"retry in ((?:\d+h)?(?:\d+m(?!s))?(?:[\d.]+s)?)", str(error.get("message") or ""))
    if found and found.group(1):
        units = {unit: number for number, unit in re.findall(r"([\d.]+)([hms])", found.group(1))}
        return float(units.get("h", 0)) * 3600 + float(units.get("m", 0)) * 60 + float(units.get("s", 0))
    return None


def _quota_message(error: dict, delay: float | None, message: str) -> str:
    """Which limit ran out and when it comes back, instead of Google's long text."""
    for detail in error.get("details") or []:
        for v in (detail.get("violations") or []) if isinstance(detail, dict) else []:
            quota = str(v.get("quotaId") or "")
            per = "a day" if "PerDay" in quota else "a minute" if "PerMinute" in quota else "per period"
            tier = " (free tier)" if "FreeTier" in quota else ""
            when = f"; it resets in about {delay / 3600:.1f} hours" if delay else ""
            return f"Gemini's limit of {v.get('quotaValue')} requests {per}{tier} is used up{when}"
    return f"Gemini: {message[:200]}"


def gemini_voice(key: str, post: Post = _post, sleep=time.sleep, clock=time.monotonic) -> Engine:
    """Gemini TTS as an Engine. Pace comes from the prompt; most vowel marks are removed first."""
    url = GEMINI_URL.format(model=GEMINI_MODEL)
    headers = {"x-goog-api-key": key, "Content-Type": "application/json"}
    last: list[float] = []

    def ask(body: bytes, url: str = url) -> dict:
        for _ in range(5):
            if last:
                wait = GEMINI_GAP - (clock() - last[-1])
                if wait > 0:
                    sleep(wait)
            last[:] = [clock()]
            status, _, raw = post(url, headers, body)
            data = _json(raw)
            if status == 200:
                return data
            error = data.get("error") or {}
            message = str(error.get("message") or "")[:300]
            if status == 429:
                delay = _delay(error)
                if delay is None or delay > LONGEST_WAIT:
                    raise OutOfQuota(_quota_message(error, delay, message))
                sleep(delay)
                continue
            raise RuntimeError(f"Gemini HTTP {status}: {message}")
        raise OutOfQuota("Gemini: still rate-limited after 5 tries")

    def strict_engine(clip: Clip, pace: Pace, line: str, attempt: int) -> tuple[np.ndarray, int]:
        if pace == "s":
            style = SLOW_STYLES[min(attempt, len(SLOW_STYLES)) - 1] + (f", like {clip.style}" if clip.style else "")
            line = " <short pause> ".join(line.split())
        else:
            style = GEMINI_PROMPTS[pace].rstrip(":") + (f". Sound like {clip.style}" if clip.style else "")
        style += who_style(clip.text, attempt)
        text = {"type": "text", "text": line, "annotations": [{"type": "speech_metadata", "style": style}]}
        body = {
            "model": GEMINI_MODEL,
            "input": [{"type": "user_input", "content": [text]}],
            "response_format": {"type": "audio"},
            "generation_config": {"speech_config": [{"voice": clip.voice}]},
        }
        data = ask(json.dumps(body, ensure_ascii=False).encode("utf-8"), GEMINI_STRICT_URL)
        audio = [
            item
            for step in data.get("steps") or []
            if isinstance(step, dict) and step.get("type") == "model_output"
            for item in step.get("content") or []
            if isinstance(item, dict) and item.get("type") == "audio" and item.get("data")
        ]
        if not audio:  # a new request shape: count it as a failed take, so the usual prompt gets its turn
            raise RuntimeError(f"Gemini strict request sent no audio (reply keys: {', '.join(sorted(data))[:100]})")
        mime = audio[-1].get("mime_type") or audio[-1].get("mimeType") or "audio/wav"
        return _decode(mime, base64.b64decode(audio[-1]["data"]))

    def engine(clip: Clip, pace: Pace, strict: bool = False, attempt: int = 1) -> tuple[np.ndarray, int]:
        line = voice_line(clip.text)
        if strict:
            return strict_engine(clip, pace, line, attempt)
        prompt = GEMINI_PROMPTS[pace]
        if clip.style:
            prompt = prompt.rstrip(":") + f". Sound like {clip.style}:"
        text = f"{prompt} {line}"
        speech = {"languageCode": "ar-EG", "voiceConfig": {"prebuiltVoiceConfig": {"voiceName": clip.voice}}}
        body = {
            "contents": [{"parts": [{"text": text}]}],
            "generationConfig": {"responseModalities": ["AUDIO"], "speechConfig": speech},
        }
        data = ask(json.dumps(body, ensure_ascii=False).encode("utf-8"))
        blocked = (data.get("promptFeedback") or {}).get("blockReason")
        if blocked:
            raise Refused(f"Gemini refused: {blocked}")
        try:
            part = data["candidates"][0]["content"]["parts"][0]["inlineData"]
        except (KeyError, IndexError, TypeError):
            reason = ((data.get("candidates") or [{}])[0] or {}).get("finishReason", "no audio")
            raise Refused(f"Gemini sent no audio: {reason}") from None
        return _decode(part["mimeType"], base64.b64decode(part["data"]))

    return engine


ELEVEN_URL = "https://api.elevenlabs.io/v1/text-to-speech/{voice}?output_format=mp3_44100_128"


def elevenlabs_voice(key: str, post: Post = _post) -> Engine:
    """ElevenLabs as an Engine: a built-in voice (clip.fallback) with an Egyptian-accent cue, at 0.7x."""
    headers = {"xi-api-key": key, "Content-Type": "application/json"}

    def engine(clip: Clip, pace: Pace) -> tuple[np.ndarray, int]:
        body = {
            "text": f"{ELEVEN_CUES[pace]} {clip.text}",
            "model_id": ELEVEN_MODEL,
            "language_code": "ar",
            "voice_settings": {"speed": ELEVEN_SPEED},
        }
        status, _, raw = post(ELEVEN_URL.format(voice=clip.fallback), headers, json.dumps(body, ensure_ascii=False).encode("utf-8"))
        if status != 200:
            raise _eleven_error(status, raw)
        return _decode("audio/mpeg", raw)

    return engine


def _eleven_error(status: int, raw: bytes) -> RuntimeError:
    detail = _json(raw).get("detail")
    message = detail.get("message") if isinstance(detail, dict) else detail
    return RuntimeError(f"ElevenLabs HTTP {status}: {str(message or '')[:300]}")


ELEVEN_SUBSCRIPTION_URL = "https://api.elevenlabs.io/v1/user/subscription"


def eleven_chars_left(key: str, get=_get) -> int:
    """ElevenLabs characters left this month."""
    status, _, raw = get(ELEVEN_SUBSCRIPTION_URL, {"xi-api-key": key})
    if status != 200:
        raise _eleven_error(status, raw)
    data = _json(raw)
    return int(data["character_limit"]) - int(data["character_count"])


def eleven_cost(clip: Clip) -> int:
    """Characters ElevenLabs charges for both clips of a line, cues included."""
    return sum(len(f"{ELEVEN_CUES[pace]} {clip.text}") for pace in ("n", "s"))


def _yaml(path: Path) -> dict:
    return yaml.safe_load(path.read_text(encoding="utf-8")) or {}


def plan_clips(content_dir: Path) -> list[Clip]:
    """Every clip the content needs, in content order. Mirrors src/content/load.ts defaults."""
    return [clip for _, clip in _plan(content_dir)]


def _plan(content_dir: Path) -> list[tuple[str, Clip]]:
    """(character id, clip) for every clip: the fazzoura lines first (the app shows them already), then the units,
    then Tata's lines in the cooking game."""
    cast = _yaml(content_dir / "cast.yaml")

    def voice(character: str) -> dict[str, str]:
        c = cast[character]
        return {"voice": str(c["voice"]), "fallback": str(c.get("fallback") or ""), "style": str(c.get("style") or "")}

    clips: list[tuple[str, Clip]] = []
    riddles = content_dir / "fazzouras.yaml"
    for f in _yaml(riddles) if riddles.exists() else []:
        clips.append(("me", Clip(f"f/{f['id']}", str(f["say"].get("voiceText") or f["say"]["ar"]), **voice("me"))))
    for unit_file in sorted((content_dir / "units").glob("*.yaml")):
        unit = _yaml(unit_file)
        for lesson in unit.get("lessons") or []:
            for p in lesson.get("phrases") or []:
                text = str(p.get("voiceText") or p["ar"])
                who = p.get("by") or "me"
                clips.append((who, Clip(f"p/{p['id']}", text, **voice(who))))
        dialogue = unit.get("dialogue")
        if dialogue:
            for line in dialogue.get("lines") or []:
                text = str(line.get("voiceText") or line["ar"])
                clips.append((line["speaker"], Clip(f"d/{dialogue['id']}/{line['id']}", text, **voice(line["speaker"]))))
    kitchen = content_dir / "kitchen.yaml"
    for line in _yaml(kitchen)["lines"] if kitchen.exists() else []:
        clips.append(("tata", Clip(f"k/{line['id']}", str(line.get("voiceText") or line["ar"]), **voice("tata"))))
    return clips


def _fingerprint(clip: Clip) -> str:
    return hashlib.sha1(f"{clip.text}|{clip.voice}|{clip.style}|{PIPELINE}".encode("utf-8")).hexdigest()


@dataclass
class Made:
    n: tuple[np.ndarray, int]  # natural clip, trimmed, and its sample rate
    s: tuple[np.ndarray, int]  # slow clip
    engine: str  # "gemini" or "elevenlabs"
    why: str = ""  # why ElevenLabs made it: "refused", "failed takes" or "quota"


class GeminiFailed(Exception):
    """Gemini couldn't make the line and ElevenLabs wasn't to be used."""

    def __init__(self, why: str):
        super().__init__(why)
        self.why = why


def is_short(clip: Clip) -> bool:
    return len(clip.text.split()) <= SHORT_WORDS


def _gemini_take(clip: Clip, gemini: Engine, pace: Pace, takes: int, natural=None, log=print, rejected: Path | None = None):
    """The first Gemini take that passes its checks, as (wav, rate, segments); else "refused" or "failed takes".

    With rejected, each take that fails its checks is saved there to listen to (it was paid for)."""
    short = is_short(clip)
    strict = short
    for take in range(1, takes + 1):
        try:
            wav, rate = gemini(clip, pace, strict=True, attempt=take) if strict else gemini(clip, pace)
        except Refused as e:
            log(f"  {clip.clip_id}.{pace}: {e}")
            return "refused"
        except RuntimeError as e:
            log(f"  {clip.clip_id}.{pace} take {take}{' (strict)' if strict else ''}: {e}")
            strict = short
            continue
        wav = np.asarray(wav, dtype=np.float32)
        segs = bursts(wav, rate)
        t_said = says_sht(wav, rate, clip.text)
        who_said = says_who(wav, rate, clip.text)
        if t_said and who_said and fits(segs, clip.text, pace) and (natural is None or slower(natural, segs)):
            return wav, rate, segs
        why = ("" if t_said else ', no "t" after "sh"') + ("" if who_said else ", ending said for the wrong person")
        log(f"  {clip.clip_id}.{pace} take {take}{' (strict)' if strict else ''}: {span(segs):.2f}s of speech{why}, rejected")
        # after the strict request, the usual prompt; after a far-too-long usual take (likely the
        # instructions read aloud), the strict request
        # (a short line never goes back to the usual prompt: it reads the instructions aloud)
        # (and after a wrong ending, the strict request, which can say who the line is for)
        strict = short or (not strict and (too_long(segs, clip.text, pace) or not who_said))
        if rejected is not None:
            path = rejected / f"{clip.clip_id}.{pace}.take{take}.wav"
            path.parent.mkdir(parents=True, exist_ok=True)
            sf.write(str(path), wav, rate)
    return "failed takes"


def _eleven_pair(clip: Clip, eleven: Engine) -> list[tuple[np.ndarray, int]]:
    pair = []
    for pace in ("n", "s"):
        wav, rate = eleven(clip, pace)
        wav = np.asarray(wav, dtype=np.float32)
        pair.append((trim(wav, rate, bursts(wav, rate)), rate))
    return pair


def make_clip(
    clip: Clip, gemini: Engine, eleven: Engine, takes: int = TAKES, log=print, eleven_ok: bool = True, takes_dir: Path | None = None
) -> Made:
    """Both paces from Gemini if it can; otherwise both from ElevenLabs, so a line keeps one voice.

    With takes_dir, a natural take that passed waits there until its slow take does (through a cap or
    failed slow takes, for another day), and rejected takes are saved under takes_dir/rejected.
    Raises GeminiFailed instead when ElevenLabs is not to be used. OutOfQuota and ElevenLabs errors are
    left to the caller."""
    rejected = takes_dir / "rejected" if takes_dir else None
    waiting = takes_dir / f"{clip.clip_id}.{_fingerprint(clip)[:12]}.n.wav" if takes_dir else None
    if waiting is not None and waiting.exists():
        wav, rate = sf.read(str(waiting), dtype="float32")
        natural = (wav, rate, bursts(wav, rate))
        log(f"  {clip.clip_id}.n: using the natural take kept from an earlier run")
    else:
        natural = _gemini_take(clip, gemini, "n", takes, log=log, rejected=rejected)
        if waiting is not None and isinstance(natural, tuple):
            for old in waiting.parent.glob(f"{waiting.name.split('.')[0]}.*.n.wav"):
                old.unlink()
            waiting.parent.mkdir(parents=True, exist_ok=True)
            sf.write(str(waiting), natural[0], natural[1])
    slow = (
        _gemini_take(clip, gemini, "s", takes, natural=natural[2], log=log, rejected=rejected)
        if isinstance(natural, tuple)
        else natural
    )
    if isinstance(slow, tuple) and waiting is not None:
        waiting.unlink(missing_ok=True)
    if isinstance(slow, tuple):
        return Made(
            (trim(natural[0], natural[1], natural[2]), natural[1]), (trim(slow[0], slow[1], slow[2]), slow[1]), "gemini"
        )
    if not eleven_ok:
        raise GeminiFailed(slow)
    log(f"  {clip.clip_id}: handing the line to ElevenLabs")
    n, s_ = _eleven_pair(clip, eleven)
    return Made(n, s_, "elevenlabs", slow)


def run(
    content_dir: Path,
    out_dir: Path,
    gemini: Engine,
    eleven: Engine,
    takes: int = TAKES,
    log: Callable[..., None] = print,
    budget: int | None = None,
    redo: list[str] | tuple[str, ...] = (),
    takes_dir: Path | None = None,
    short_give_up: int = SHORT_GIVE_UP,
) -> Report:
    """One day's run. budget: ElevenLabs characters left this month (None: no limit). redo: clip ids to
    remake, Gemini first; any Gemini can't reach today stay in report.redo_left. After short_give_up short
    lines in a row fail their Gemini takes, the rest of the short lines wait for another night, so the
    day's requests go to longer lines instead."""
    out_dir.mkdir(parents=True, exist_ok=True)
    manifest_path = out_dir / "manifest.json"
    old = json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.exists() else {}
    clips = plan_clips(content_dir)
    by_id = {c.clip_id: c for c in clips}
    paths = {c.clip_id: {k: out_dir / f"{c.clip_id}.{k}.mp3" for k in ("n", "s")} for c in clips}
    # Start from the old entries of clips still wanted, so a stop or a crash keeps what is on disk.
    manifest: dict[str, dict[str, str]] = {c.clip_id: old[c.clip_id] for c in clips if c.clip_id in old}
    report = Report()
    left = budget

    def save() -> None:
        kept = {cid: e for cid, e in manifest.items() if all(p.exists() for p in paths[cid].values())}
        manifest_path.write_text(json.dumps(kept, ensure_ascii=False, indent=1, sort_keys=True) + "\n", encoding="utf-8")

    def current(clip: Clip) -> bool:
        entry, fp = manifest.get(clip.clip_id) or {}, _fingerprint(clip)
        return entry.get("n") == fp and entry.get("s") == fp and all(p.exists() for p in paths[clip.clip_id].values())

    fresh = {c.clip_id for c in clips if current(c)}
    redo_ids_ = [cid for cid in dict.fromkeys(redo) if cid in by_id]
    queue = [(by_id[cid], "redo") for cid in redo_ids_]
    queue += [(c, "new") for c in clips if c.clip_id not in redo_ids_ and c.clip_id not in fresh]
    for why in ("quota", "failed takes"):  # lines Gemini missed on a busy or unlucky day; never a refusal
        queue += [
            (c, "upgrade")
            for c in clips
            if c.clip_id not in redo_ids_ and c.clip_id in fresh and manifest[c.clip_id].get("why") == why
        ]
    remade: set[str] = set()
    short_fails = 0

    for i, (clip, kind) in enumerate(queue, 1):
        cid, fp, cost, tag = clip.clip_id, _fingerprint(clip), eleven_cost(clip), f"[{i}/{len(queue)}]"
        made = None
        if not report.stopped and is_short(clip) and short_fails >= short_give_up:
            if kind == "new":
                report.waiting.append(cid)
            continue
        if not report.stopped:
            # ElevenLabs only for a line with no usable audio: a flagged line that still has some waits for
            # Gemini. A refusal may use the reserve.
            eleven_ok = (kind == "new" or (kind == "redo" and cid not in fresh)) and (left is None or left >= cost)
            try:
                made = make_clip(clip, gemini, eleven, takes, log, eleven_ok=eleven_ok, takes_dir=takes_dir)
            except OutOfQuota as e:
                report.stopped = str(e)
                log(f"{tag} Gemini stopped: {e}")
            except GeminiFailed as e:
                if is_short(clip) and e.why == "failed takes":
                    short_fails += 1
                    if short_fails == short_give_up:
                        log(f"{tag} {short_fails} short lines in a row failed; the rest of them wait for another night")
                if kind == "upgrade":  # keep the ElevenLabs clips; Gemini tries again another day unless it refused
                    manifest[cid]["why"] = e.why
                    save()
                elif kind == "new":
                    report.waiting.append(cid)
                log(f"{tag} {cid}: Gemini {e.why}; not using ElevenLabs for it today")
                continue
            except RuntimeError as e:
                report.failed.append(f"{cid}: {e}")
                log(f"{tag} {cid} FAILED: {e}")
                continue
        if made is not None and is_short(clip):  # Gemini made it: start counting again; handed off: one more
            short_fails = 0 if made.engine == "gemini" else short_fails + (made.why == "failed takes")
        if made is None:  # Gemini is done for today: only new or changed lines go to ElevenLabs
            if kind != "new":
                continue
            if left is not None and left - cost < RESERVE:
                report.waiting.append(cid)
                continue
            try:
                n, s_ = _eleven_pair(clip, eleven)
            except RuntimeError as e:
                report.failed.append(f"{cid}: {e}")
                log(f"{tag} {cid} FAILED: {e}")
                continue
            made = Made(n, s_, "elevenlabs", "quota")
            report.filled.append(cid)
        for key, (audio, rate) in (("n", made.n), ("s", made.s)):
            path = paths[cid][key]
            path.parent.mkdir(parents=True, exist_ok=True)
            sf.write(str(path), audio, rate, format="MP3")
            report.made.append(f"{cid}.{key}")
        entry = {"n": fp, "s": fp, "engine": made.engine}
        if made.engine == "elevenlabs":
            entry["why"] = made.why
            report.eleven_used += cost
            left = None if left is None else left - cost
        elif kind == "upgrade":
            report.upgraded.append(cid)
        manifest[cid] = entry
        remade.add(cid)
        save()
        log(f"{tag} {cid} made by {made.engine}")

    wanted = {f"{c.clip_id}.{k}.mp3" for c in clips for k in ("n", "s")}
    for mp3 in sorted(out_dir.rglob("*.mp3")):
        rel = mp3.relative_to(out_dir).as_posix()
        if rel not in wanted:
            mp3.unlink()
            report.removed.append(rel)

    save()
    report.skipped = [f"{c.clip_id}.{k}" for c in clips if c.clip_id in fresh - remade for k in ("n", "s")]
    report.redo_left = [cid for cid in redo_ids_ if cid not in remade]
    eleven_made = {cid: e for cid, e in manifest.items() if e.get("engine") == "elevenlabs"}
    report.fallback = sorted(eleven_made)
    report.why = {cid: e.get("why", "") for cid, e in eleven_made.items()}
    report.eleven_left = left
    return report


def redo_ids(text: str, clips: list[Clip]) -> list[str]:
    """Clip ids named in text: clip ids (p/u1-hello), or the labels the app's checking-mode notes use
    (u1-hello, u1-dlg/l03). Kitchen lines need their full id (k/better), as theirs are everyday words.
    In lesson order."""
    words = set(re.findall(r"[A-Za-z0-9_/-]+", text))
    return [c.clip_id for c in clips if c.clip_id in words or (c.clip_id[:2] != "k/" and c.clip_id.split("/", 1)[1] in words)]


KEY_FILES = (ROOT / ".env", Path.home() / ".config" / "lamma-voices.env")


def load_keys(names: list[str], env=os.environ, files=KEY_FILES) -> dict[str, str]:
    """Each key from the environment, else the first file that has it. Never prints a value."""
    found: dict[str, str] = {n: env[n] for n in names if env.get(n)}
    for path in files:
        if not Path(path).exists():
            continue
        for line in Path(path).read_text(encoding="utf-8").splitlines():
            name, eq, value = line.strip().removeprefix("export ").partition("=")
            name, value = name.strip(), value.strip().strip("'\"")
            if eq and name in names and value and name not in found:
                found[name] = value
    missing = [n for n in names if n not in found]
    if missing:
        raise SystemExit(f"missing {', '.join(missing)}: set it, or add it to .env or ~/.config/lamma-voices.env")
    return found


def _resample(wav: np.ndarray, rate: int, to: int) -> np.ndarray:
    if rate == to or len(wav) == 0:
        return wav
    n = int(round(len(wav) * to / rate))
    return np.interp(np.linspace(0, len(wav) - 1, n), np.arange(len(wav)), wav).astype(np.float32)


def audition(content_dir: Path, out_dir: Path, gemini: Engine, eleven: Engine, log=print) -> Path:
    """The first line each character speaks, natural then slow, in both voices: <who>.gemini.mp3 and
    <who>.elevenlabs.mp3, plus audition.mp3 of them all. Once Gemini hits its cap the rest are ElevenLabs
    only. Leaves public/audio and the manifest alone."""
    out_dir.mkdir(parents=True, exist_ok=True)
    firsts: dict[str, Clip] = {}
    for who, clip in _plan(content_dir):
        firsts.setdefault(who, clip)
    everyone: list[np.ndarray] = []
    rate_all = 44100
    gemini_done = False
    for who, clip in firsts.items():
        takes: list[Made] = []
        if not gemini_done:
            try:
                takes.append(make_clip(clip, gemini, eleven, log=log, eleven_ok=False))
            except OutOfQuota as e:
                gemini_done = True
                log(f"Gemini stopped: {e}. ElevenLabs only from here.")
            except GeminiFailed as e:
                log(f"{who}: Gemini {e.why}")
        n, s_ = _eleven_pair(clip, eleven)
        takes.append(Made(n, s_, "elevenlabs"))
        for made in takes:
            (n, rate), (s_, s_rate) = made.n, made.s
            one = np.concatenate([n, np.zeros(int(0.6 * rate), dtype=np.float32), _resample(s_, s_rate, rate)])
            sf.write(str(out_dir / f"{who}.{made.engine}.mp3"), one, rate, format="MP3")
            everyone += [_resample(one, rate, rate_all), np.zeros(rate_all, dtype=np.float32)]
            voice = clip.voice if made.engine == "gemini" else clip.fallback
            log(f"{who}.{made.engine}.mp3: {voice} — {clip.text}")
    path = out_dir / "audition.mp3"
    sf.write(str(path), np.concatenate(everyone) if everyone else np.zeros(1, dtype=np.float32), rate_all, format="MP3")
    return path


def write_report(report: Report, clips: list[Clip], path: Path) -> None:
    texts = {c.clip_id: c.text for c in clips}
    lines = [
        "# Audio report",
        "",
        f"Made by `scripts/make_audio.py` ({PIPELINE}).",
        "",
        "Gemini records every line twice, natural and slow. A line it can't make waits for another night.",
        "ElevenLabs is off; any lines it made earlier are listed until Gemini has remade them.",
        "",
        "## Lines made by ElevenLabs",
        "",
    ]
    reasons = {"quota": "for now: Gemini's daily cap", "failed takes": "for now: Gemini's takes failed the checks"}
    lines += [
        f"- `{cid}` (ElevenLabs, {reasons.get(report.why.get(cid, ''), report.why.get(cid) or 'reason not recorded')}): "
        f"{texts.get(cid, '')}"
        for cid in report.fallback
    ] or ["None: Gemini made every line."]
    if report.failed:
        lines += ["", "## Lines neither engine could make", ""] + [f"- {f}" for f in report.failed]
    if report.waiting:
        lines += ["", "## Waiting for a later run (old audio kept)", ""]
        lines += [f"- `{cid}`: {texts.get(cid, '')}" for cid in report.waiting]
    if report.stopped:
        lines += ["", "## Gemini stopped early", "", f"{report.stopped}. Run the same command again later: it carries on."]
    if report.eleven_used or report.eleven_left is not None:
        left = "" if report.eleven_left is None else f"; {report.eleven_left} left this month"
        lines += ["", "## ElevenLabs characters", "", f"{report.eleven_used} used this run{left}."]
    lines += [
        "",
        "## Not checked",
        "",
        "- Whether each word is the right word. That needs a speech recognizer (for example Whisper), a large",
        "  download that waits for the owner's OK.",
        "- Vowel marks are removed before Gemini sees a line (they trip its filter), so a word whose marks say",
        "  who is addressed (إزيِّك to a woman, إزيَّك to a man) may be read the other way. Listen for those.",
        "",
    ]
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(lines), encoding="utf-8")


def _no_elevenlabs(clip: Clip, pace: Pace) -> tuple[np.ndarray, int]:
    raise RuntimeError("ElevenLabs is off; run with --elevenlabs to use it")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--dry-run", action="store_true", help="list the clips without making any")
    parser.add_argument("--audition", action="store_true", help="each character in both voices, into .superpowers/audition/")
    parser.add_argument("--redo", metavar="TEXT", help="clip ids, or notes pasted from the app's checking mode, to remake")
    parser.add_argument("--elevenlabs", action="store_true", help="let ElevenLabs make lines Gemini can't; off unless asked for")
    args = parser.parse_args()
    content_dir, out_dir = ROOT / "content", ROOT / "public" / "audio"
    clips = plan_clips(content_dir)

    if args.dry_run:
        for clip in clips:
            print(f"{clip.clip_id}\t{clip.voice}\t{clip.fallback}\t{clip.text}")
        return 0

    with_eleven = args.elevenlabs or args.audition
    keys = load_keys(["GEMINI_API_KEY"] + (["ELEVENLABS_API_KEY"] if with_eleven else []))
    gemini = gemini_voice(keys["GEMINI_API_KEY"])
    eleven = elevenlabs_voice(keys["ELEVENLABS_API_KEY"]) if with_eleven else _no_elevenlabs
    log = lambda m: print(m, flush=True)  # noqa: E731

    if args.audition:
        print(f"audition: {audition(content_dir, ROOT / '.superpowers' / 'audition', gemini, eleven, log=log)}")
        return 0

    queue_path = ROOT / ".superpowers" / "audio-redo.txt"
    redo = queue_path.read_text(encoding="utf-8").split() if queue_path.exists() else []
    if args.redo:
        added = redo_ids(args.redo, clips)
        print(f"queued for a redo: {' '.join(added) or 'no line ids found in that text'}")
        redo = list(dict.fromkeys(redo + added))
        queue_path.parent.mkdir(parents=True, exist_ok=True)
        queue_path.write_text("\n".join(redo) + "\n", encoding="utf-8")
    budget = 0  # no ElevenLabs characters to spend: a line Gemini can't make waits
    if args.elevenlabs:
        try:
            budget = eleven_chars_left(keys["ELEVENLABS_API_KEY"])
        except RuntimeError as e:
            print(f"ElevenLabs balance unknown ({e}); not using ElevenLabs this run")

    takes_dir = ROOT / ".superpowers" / "audio-takes"  # git-ignored: takes Gemini was paid for
    report = run(content_dir, out_dir, gemini, eleven, log=log, budget=budget, redo=redo, takes_dir=takes_dir)
    if not args.elevenlabs:
        report.eleven_left = None  # not asked
    if report.redo_left:
        queue_path.write_text("\n".join(report.redo_left) + "\n", encoding="utf-8")
    elif queue_path.exists():
        queue_path.unlink()
    if report.made or report.failed or report.stopped or report.waiting:
        write_report(report, clips, ROOT / "docs" / "audio-report.md")
    print(
        f"made {len(report.made)}, skipped {len(report.skipped)}, removed {len(report.removed)}; "
        f"ElevenLabs stand-ins {len(report.filled)}, upgraded to Gemini {len(report.upgraded)}, "
        f"waiting {len(report.waiting)}, redos left {len(report.redo_left)}, failed {len(report.failed)}; "
        f"ElevenLabs characters used {report.eleven_used}, left {report.eleven_left}"
    )
    for f in report.failed:
        print(f"  failed: {f}")
    if report.stopped:
        print(f"Gemini stopped: {report.stopped}. Run the same command tomorrow: it carries on.")
    return 1 if report.failed else 0


if __name__ == "__main__":
    sys.exit(main())

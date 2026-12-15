"""Make Lamma's audio clips with VoiceTut-TTS, on the Mac, ahead of time.

    ~/.virtualenvs/voicetut/bin/python scripts/make_audio.py            # make new or changed clips
    ~/.virtualenvs/voicetut/bin/python scripts/make_audio.py --dry-run  # list what would be made

Each phrase and dialogue line gets two MP3s: natural speed (.n) and slow (.s), under
public/audio/<clip id>.<speed>.mp3. public/audio/manifest.json remembers what text, voice and
pipeline each file was made from, so re-running only remakes what changed.

Why the clip lengths are set by hand: left alone, the voice engine stretches any phrase shorter than
about 2 seconds toward 2 seconds, and fills the extra time with a stray sound after the word. So each
natural take is given the length the engine itself would estimate without that stretch. Up to three
takes are made; the first with no stray burst wins. The slow file is that same take slowed down with
WSOLA (pitch kept), because giving the engine more time makes it pad, not slow down.
Clips whose takes all had a stray burst are listed in docs/audio-report.md for a person to check.
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import io
import json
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
ELEVEN_CUES = {
    "n": "[Egyptian Arabic accent]",
    "s": "[Egyptian Arabic accent] [speaking very slowly, with a short pause after each word]",
}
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
Engine = Callable[[Clip, Pace], "tuple[np.ndarray, int]"]


@dataclass
class Report:
    made: list[str] = field(default_factory=list)
    skipped: list[str] = field(default_factory=list)
    removed: list[str] = field(default_factory=list)
    failed: list[str] = field(default_factory=list)
    fallback: list[str] = field(default_factory=list)  # clip ids ElevenLabs made
    stopped: str = ""  # why the run stopped early (Gemini's daily cap), if it did


# ---------------------------------------------------------------- checking and shaping a take

GAP = 0.18  # quieter stretches shorter than this are inside one burst
STRAY_LEN = 0.3  # a burst shorter than this...
STRAY_GAP = 0.25  # ...starting this long after the speech before it, is a stray sound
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
GEMINI_GAP = 20.5  # seconds between requests: the free tier allows 3 a minute
LONGEST_WAIT = 120  # seconds; a longer wait means the daily cap
VOWEL_MARKS = re.compile("[\u064b-\u0652]")  # they trip Gemini's content filter


def _post(url: str, headers: dict[str, str], body: bytes) -> tuple[int, dict[str, str], bytes]:
    import urllib.error
    import urllib.request

    request = urllib.request.Request(url, data=body, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(request, timeout=180) as r:
            return r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers or {}), e.read()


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
    return None


def gemini_voice(key: str, post: Post = _post, sleep=time.sleep, clock=time.monotonic) -> Engine:
    """Gemini TTS as an Engine. Pace comes from the prompt; vowel marks are removed first."""
    url = GEMINI_URL.format(model=GEMINI_MODEL)
    headers = {"x-goog-api-key": key, "Content-Type": "application/json"}
    last: list[float] = []

    def ask(body: bytes) -> dict:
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
                    raise OutOfQuota(f"Gemini: {message}")
                sleep(delay)
                continue
            raise RuntimeError(f"Gemini HTTP {status}: {message}")
        raise OutOfQuota("Gemini: still rate-limited after 5 tries")

    def engine(clip: Clip, pace: Pace) -> tuple[np.ndarray, int]:
        prompt = GEMINI_PROMPTS[pace]
        if clip.style:
            prompt = prompt.rstrip(":") + f". Sound like {clip.style}:"
        speech = {"languageCode": "ar-EG", "voiceConfig": {"prebuiltVoiceConfig": {"voiceName": clip.voice}}}
        body = {
            "contents": [{"parts": [{"text": f"{prompt} {VOWEL_MARKS.sub('', clip.text)}"}]}],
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
            detail = _json(raw).get("detail")
            message = detail.get("message") if isinstance(detail, dict) else detail
            raise RuntimeError(f"ElevenLabs HTTP {status}: {str(message or '')[:300]}")
        return _decode("audio/mpeg", raw)

    return engine


def _yaml(path: Path) -> dict:
    return yaml.safe_load(path.read_text(encoding="utf-8")) or {}


def plan_clips(content_dir: Path) -> list[Clip]:
    """Every clip the content needs, in content order. Mirrors src/content/load.ts defaults."""
    cast = _yaml(content_dir / "cast.yaml")

    def voice(character: str) -> dict[str, str]:
        c = cast[character]
        return {"voice": str(c["voice"]), "fallback": str(c.get("fallback") or ""), "style": str(c.get("style") or "")}

    clips: list[Clip] = []
    for unit_file in sorted((content_dir / "units").glob("*.yaml")):
        unit = _yaml(unit_file)
        for lesson in unit.get("lessons") or []:
            for p in lesson.get("phrases") or []:
                text = str(p.get("voiceText") or p["ar"])
                clips.append(Clip(f"p/{p['id']}", text, **voice(p.get("by") or "me")))
        dialogue = unit.get("dialogue")
        if dialogue:
            for line in dialogue.get("lines") or []:
                text = str(line.get("voiceText") or line["ar"])
                clips.append(Clip(f"d/{dialogue['id']}/{line['id']}", text, **voice(line["speaker"])))
    return clips


def _fingerprint(clip: Clip) -> str:
    return hashlib.sha1(f"{clip.text}|{clip.voice}|{clip.style}|{PIPELINE}".encode("utf-8")).hexdigest()


@dataclass
class Made:
    n: tuple[np.ndarray, int]  # natural clip, trimmed, and its sample rate
    s: tuple[np.ndarray, int]  # slow clip
    engine: str  # "gemini" or "elevenlabs"


def _gemini_take(clip: Clip, gemini: Engine, pace: Pace, takes: int, natural=None, log=print):
    """The first Gemini take that passes its checks, as (wav, rate, segments); None to fall back."""
    for take in range(1, takes + 1):
        try:
            wav, rate = gemini(clip, pace)
        except Refused as e:
            log(f"  {clip.clip_id}.{pace}: {e}")
            return None
        except RuntimeError as e:
            log(f"  {clip.clip_id}.{pace} take {take}: {e}")
            continue
        wav = np.asarray(wav, dtype=np.float32)
        segs = bursts(wav, rate)
        if fits(segs, clip.text, pace) and (natural is None or slower(natural, segs)):
            return wav, rate, segs
        log(f"  {clip.clip_id}.{pace} take {take}: {span(segs):.2f}s of speech, rejected")
    return None


def make_clip(clip: Clip, gemini: Engine, eleven: Engine, takes: int = TAKES, log=print) -> Made:
    """Both paces from Gemini if it can; otherwise both from ElevenLabs, so a line keeps one voice.

    OutOfQuota and ElevenLabs errors are left to the caller."""
    natural = _gemini_take(clip, gemini, "n", takes, log=log)
    slow = _gemini_take(clip, gemini, "s", takes, natural=natural[2], log=log) if natural else None
    if natural and slow:
        return Made(
            (trim(natural[0], natural[1], natural[2]), natural[1]), (trim(slow[0], slow[1], slow[2]), slow[1]), "gemini"
        )
    log(f"  {clip.clip_id}: handing the line to ElevenLabs")
    pair = []
    for pace in ("n", "s"):
        wav, rate = eleven(clip, pace)
        wav = np.asarray(wav, dtype=np.float32)
        pair.append((trim(wav, rate, bursts(wav, rate)), rate))
    return Made(pair[0], pair[1], "elevenlabs")


def run(
    content_dir: Path,
    out_dir: Path,
    gemini: Engine,
    eleven: Engine,
    takes: int = TAKES,
    log: Callable[..., None] = print,
) -> Report:
    out_dir.mkdir(parents=True, exist_ok=True)
    manifest_path = out_dir / "manifest.json"
    old = json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.exists() else {}
    clips = plan_clips(content_dir)
    paths = {c.clip_id: {k: out_dir / f"{c.clip_id}.{k}.mp3" for k in ("n", "s")} for c in clips}
    # Start from the old entries of clips still wanted, so a stop or a crash keeps what is on disk.
    manifest: dict[str, dict[str, str]] = {c.clip_id: old[c.clip_id] for c in clips if c.clip_id in old}
    report = Report()

    def save() -> None:
        kept = {cid: e for cid, e in manifest.items() if all(p.exists() for p in paths[cid].values())}
        manifest_path.write_text(json.dumps(kept, ensure_ascii=False, indent=1, sort_keys=True) + "\n", encoding="utf-8")

    for i, clip in enumerate(clips, 1):
        fp = _fingerprint(clip)
        entry = old.get(clip.clip_id) or {}
        if entry.get("n") == fp and entry.get("s") == fp and all(p.exists() for p in paths[clip.clip_id].values()):
            report.skipped += [f"{clip.clip_id}.n", f"{clip.clip_id}.s"]
            continue
        if report.stopped:
            continue
        try:
            made = make_clip(clip, gemini, eleven, takes, log)
        except OutOfQuota as e:
            report.stopped = str(e)
            log(f"[{i}/{len(clips)}] stopping: {e}")
            continue
        except RuntimeError as e:
            report.failed.append(f"{clip.clip_id}: {e}")
            log(f"[{i}/{len(clips)}] {clip.clip_id} FAILED: {e}")
            continue
        for key, (audio, rate) in (("n", made.n), ("s", made.s)):
            path = paths[clip.clip_id][key]
            path.parent.mkdir(parents=True, exist_ok=True)
            sf.write(str(path), audio, rate, format="MP3")
            report.made.append(f"{clip.clip_id}.{key}")
        manifest[clip.clip_id] = {"n": fp, "s": fp, "engine": made.engine}
        save()
        log(f"[{i}/{len(clips)}] {clip.clip_id} made by {made.engine}")

    wanted = {f"{c.clip_id}.{k}.mp3" for c in clips for k in ("n", "s")}
    for mp3 in sorted(out_dir.rglob("*.mp3")):
        rel = mp3.relative_to(out_dir).as_posix()
        if rel not in wanted:
            mp3.unlink()
            report.removed.append(rel)

    save()
    report.fallback = sorted(cid for cid, e in manifest.items() if e.get("engine") == "elevenlabs")
    return report


def write_report(report: Report, clips: list[Clip], path: Path) -> None:
    texts = {c.clip_id: c.text for c in clips}
    lines = [
        "# Audio report",
        "",
        f"Made by `scripts/make_audio.py` ({PIPELINE}).",
        "",
        "Each clip gets up to three takes; the first with no stray sound after the words is kept.",
        "The clips below had a stray sound in every take. The quietest take was kept and any stray",
        "sound at its end was cut. Please listen to these in Settings → Content check.",
        "",
    ]
    if report.weak:
        lines += [f"- `{cid}`: {texts.get(cid, '')}" for cid in sorted(report.weak)]
    else:
        lines.append("None: every clip had a clean take.")
    if report.failed:
        lines += ["", "Clips the voice could not make at all:", ""] + [f"- {f}" for f in report.failed]
    lines += [
        "",
        "Not checked: whether each word is the right word. That needs a speech recognizer",
        "(for example Whisper), which is a large download and waits for the owner's OK.",
        "",
    ]
    path.write_text("\n".join(lines), encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--dry-run", action="store_true", help="list the clips without making any")
    args = parser.parse_args()
    content_dir, out_dir = ROOT / "content", ROOT / "public" / "audio"

    if args.dry_run:
        for clip in plan_clips(content_dir):
            print(f"{clip.clip_id}\t{clip.voice}\t{clip.text}")
        return 0

    report = run(content_dir, out_dir, voicetut_synth(), log=lambda m: print(m, flush=True))
    if report.made or report.failed:
        write_report(report, plan_clips(content_dir), ROOT / "docs" / "audio-report.md")
    print(
        f"made {len(report.made)}, skipped {len(report.skipped)}, removed {len(report.removed)}, "
        f"weak {len(report.weak)}, failed {len(report.failed)}"
    )
    for f in report.failed:
        print(f"  failed: {f}")
    return 1 if report.failed else 0


if __name__ == "__main__":
    sys.exit(main())

"""Make Lamma's audio clips with VoiceTut-TTS, on the Mac, ahead of time.

    ~/.virtualenvs/voicetut/bin/python scripts/make_audio.py            # make new or changed clips
    ~/.virtualenvs/voicetut/bin/python scripts/make_audio.py --dry-run  # list what would be made

Each phrase and dialogue line gets two MP3s: natural speed (.n) and slow (.s), under
public/audio/<clip id>.<speed>.mp3. public/audio/manifest.json remembers what text, voice and
speed each file was made from, so re-running only remakes what changed.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

import numpy as np
import soundfile as sf
import yaml

ROOT = Path(__file__).resolve().parent.parent
SPEEDS = {"n": 0.9, "s": 0.7}
RETRIES = 3

# text, voice name, speed -> (waveform, sample rate)
Synth = Callable[[str, str, float], "tuple[np.ndarray, int]"]


@dataclass(frozen=True)
class Clip:
    clip_id: str
    text: str
    voice: str


@dataclass
class Report:
    made: list[str] = field(default_factory=list)
    skipped: list[str] = field(default_factory=list)
    removed: list[str] = field(default_factory=list)
    failed: list[str] = field(default_factory=list)


def _yaml(path: Path) -> dict:
    return yaml.safe_load(path.read_text(encoding="utf-8")) or {}


def plan_clips(content_dir: Path) -> list[Clip]:
    """Every clip the content needs, in content order. Mirrors src/content/load.ts defaults."""
    cast = _yaml(content_dir / "cast.yaml")

    def voice(character: str) -> str:
        return str(cast[character]["voice"])

    clips: list[Clip] = []
    for unit_file in sorted((content_dir / "units").glob("*.yaml")):
        unit = _yaml(unit_file)
        for lesson in unit.get("lessons") or []:
            for p in lesson.get("phrases") or []:
                text = str(p.get("voiceText") or p["ar"])
                clips.append(Clip(f"p/{p['id']}", text, voice(p.get("by") or "me")))
        dialogue = unit.get("dialogue")
        if dialogue:
            for line in dialogue.get("lines") or []:
                text = str(line.get("voiceText") or line["ar"])
                clips.append(Clip(f"d/{dialogue['id']}/{line['id']}", text, voice(line["speaker"])))
    return clips


def _fingerprint(clip: Clip, speed: float) -> str:
    return hashlib.sha1(f"{clip.text}|{clip.voice}|{speed}".encode("utf-8")).hexdigest()


def run(
    content_dir: Path,
    out_dir: Path,
    synth: Synth,
    speeds: dict[str, float] = SPEEDS,
    retries: int = RETRIES,
    log: Callable[..., None] = print,
) -> Report:
    out_dir.mkdir(parents=True, exist_ok=True)
    manifest_path = out_dir / "manifest.json"
    old = json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.exists() else {}
    clips = plan_clips(content_dir)
    manifest: dict[str, dict[str, str]] = {}
    report = Report()
    total = len(clips) * len(speeds)
    i = 0

    for clip in clips:
        entry: dict[str, str] = {}
        for key, speed in speeds.items():
            i += 1
            name = f"{clip.clip_id}.{key}"
            path = out_dir / f"{name}.mp3"
            print_id = f"[{i}/{total}] {name}"
            fp = _fingerprint(clip, speed)
            if old.get(clip.clip_id, {}).get(key) == fp and path.exists():
                entry[key] = fp
                report.skipped.append(name)
                continue
            error: Exception | None = None
            for _ in range(retries):
                try:
                    wav, rate = synth(clip.text, clip.voice, speed)
                    path.parent.mkdir(parents=True, exist_ok=True)
                    sf.write(str(path), np.asarray(wav, dtype=np.float32), rate, format="MP3")
                    error = None
                    break
                except Exception as e:  # noqa: BLE001 - any voice failure is retried, then reported
                    error = e
            if error is None:
                entry[key] = fp
                report.made.append(name)
                log(f"{print_id} made")
            else:
                report.failed.append(f"{name}: {error}")
                log(f"{print_id} FAILED: {error}")
        if entry:
            manifest[clip.clip_id] = entry

    wanted = {f"{c.clip_id}.{k}.mp3" for c in clips for k in speeds}
    for mp3 in sorted(out_dir.rglob("*.mp3")):
        rel = mp3.relative_to(out_dir).as_posix()
        if rel not in wanted:
            mp3.unlink()
            report.removed.append(rel)

    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=1, sort_keys=True) + "\n", encoding="utf-8")
    return report


def voicetut_synth(tts=None) -> Synth:
    """VoiceTut as a Synth.

    The engine's own text clean-up strips every vowel mark and re-adds its own, which would turn
    إزيِّك (to a woman) into إزيَّك (to a man). So we keep our marks and only let its vowel table
    fill in words we left unmarked.
    """
    if tts is None:
        from voicetut_tts import VoiceTutTTS

        tts = VoiceTutTTS.from_pretrained("mohammedaly22/VoiceTut-TTS")

    def synth(text: str, voice: str, speed: float):
        marked = tts.normalizer.apply_diacritics(text)
        return tts.synthesize(marked, speaker=voice, speed=speed, normalize=False), tts.sampling_rate

    return synth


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
    print(f"made {len(report.made)}, skipped {len(report.skipped)}, removed {len(report.removed)}, failed {len(report.failed)}")
    for f in report.failed:
        print(f"  failed: {f}")
    return 1 if report.failed else 0


if __name__ == "__main__":
    sys.exit(main())

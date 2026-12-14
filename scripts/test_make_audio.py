"""Tests for the clip planner and generator. A fake voice stands in for VoiceTut."""
import json
from pathlib import Path

import numpy as np
import pytest

from make_audio import Clip, plan_clips, run

CAST = """
me: { name: You, ar: إنتي, gender: f, voice: Yasmin }
tata: { name: Tata, ar: تاتا, gender: f, voice: Hanan }
"""

UNIT = """
n: 1
title: T
titleAr: ت
lessons:
  - title: L
    phrases:
      - id: u1-a
        ar: إزيك؟
        tr: ezzayek?
        en: How are you?
        to: f
      - id: u1-b
        ar: نورتي!
        tr: nawwarti!
        en: Welcome!
        to: f
        by: tata
        voiceText: نوّرتي!
dialogue:
  id: u1-dlg
  title: D
  lines:
    - { id: l01, speaker: tata, ar: أهلا, tr: ahlan, en: Hi }
  questions: []
"""


@pytest.fixture
def content(tmp_path: Path) -> Path:
    d = tmp_path / "content"
    (d / "units").mkdir(parents=True)
    (d / "cast.yaml").write_text(CAST, encoding="utf-8")
    (d / "units" / "u1.yaml").write_text(UNIT, encoding="utf-8")
    return d


class FakeVoice:
    def __init__(self, fail_times: int = 0):
        self.calls: list[tuple[str, str, float]] = []
        self.fail_times = fail_times

    def __call__(self, text: str, voice: str, speed: float):
        self.calls.append((text, voice, speed))
        if self.fail_times > 0:
            self.fail_times -= 1
            raise RuntimeError("voice glitch")
        return np.zeros(1600, dtype=np.float32), 16000


def quiet(*_args):
    pass


def test_plan_uses_voiceText_and_the_speakers_voice(content):
    assert plan_clips(content) == [
        Clip("p/u1-a", "إزيك؟", "Yasmin"),
        Clip("p/u1-b", "نوّرتي!", "Hanan"),
        Clip("d/u1-dlg/l01", "أهلا", "Hanan"),
    ]


def test_run_makes_both_speeds_then_skips_unchanged(content, tmp_path):
    out = tmp_path / "audio"
    voice = FakeVoice()
    first = run(content, out, voice, log=quiet)
    assert sorted(first.made) == sorted(
        ["p/u1-a.n", "p/u1-a.s", "p/u1-b.n", "p/u1-b.s", "d/u1-dlg/l01.n", "d/u1-dlg/l01.s"]
    )
    assert (out / "p" / "u1-a.n.mp3").stat().st_size > 0
    assert (out / "d" / "u1-dlg" / "l01.s.mp3").exists()
    assert {c[2] for c in voice.calls} == {0.9, 0.7}

    second = run(content, out, FakeVoice(), log=quiet)
    assert second.made == []
    assert len(second.skipped) == 6


def test_changed_text_remakes_only_that_clip(content, tmp_path):
    out = tmp_path / "audio"
    run(content, out, FakeVoice(), log=quiet)
    unit = content / "units" / "u1.yaml"
    unit.write_text(unit.read_text(encoding="utf-8").replace("ar: أهلا", "ar: أهلا وسهلا"), encoding="utf-8")
    again = run(content, out, FakeVoice(), log=quiet)
    assert sorted(again.made) == ["d/u1-dlg/l01.n", "d/u1-dlg/l01.s"]


def test_removed_phrase_deletes_its_files(content, tmp_path):
    out = tmp_path / "audio"
    run(content, out, FakeVoice(), log=quiet)
    unit = content / "units" / "u1.yaml"
    text = unit.read_text(encoding="utf-8")
    start = text.index("      - id: u1-a")
    end = text.index("      - id: u1-b")
    unit.write_text(text[:start] + text[end:], encoding="utf-8")
    again = run(content, out, FakeVoice(), log=quiet)
    assert sorted(again.removed) == ["p/u1-a.n.mp3", "p/u1-a.s.mp3"]
    assert not (out / "p" / "u1-a.n.mp3").exists()
    assert "p/u1-a" not in json.loads((out / "manifest.json").read_text())


def test_a_glitch_is_retried(content, tmp_path):
    report = run(content, tmp_path / "audio", FakeVoice(fail_times=2), log=quiet)
    assert report.failed == []
    assert len(report.made) == 6


def test_a_clip_that_keeps_failing_is_reported_not_skipped(content, tmp_path):
    out = tmp_path / "audio"
    report = run(content, out, FakeVoice(fail_times=10**6), log=quiet)
    assert len(report.failed) == 6
    assert "p/u1-a.n" in report.failed[0] or any("p/u1-a.n" in f for f in report.failed)
    assert json.loads((out / "manifest.json").read_text()) == {}


class FakeNormalizer:
    def apply_diacritics(self, text: str) -> str:
        return text.replace("اهلا", "أَهْلًا")  # stands in for the engine's vowel table


class FakeTTS:
    sampling_rate = 24000

    def __init__(self):
        self.normalizer = FakeNormalizer()
        self.calls: list[tuple[str, dict]] = []

    def synthesize(self, text, **kwargs):
        self.calls.append((text, kwargs))
        return np.zeros(10, dtype=np.float32)


def test_voicetut_keeps_our_vowel_marks_and_fills_in_the_rest():
    from make_audio import voicetut_synth

    tts = FakeTTS()
    wav, rate = voicetut_synth(tts)("اهلا! إزيِّك؟", "Yasmin", 0.7)
    assert rate == 24000
    text, kwargs = tts.calls[0]
    assert text == "أَهْلًا! إزيِّك؟"  # kasra kept: "to a woman" must not become "to a man"
    assert kwargs == {"speaker": "Yasmin", "speed": 0.7, "normalize": False}

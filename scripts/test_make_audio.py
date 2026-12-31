"""Tests for the clip planner and generator. Fake engines stand in for Gemini and ElevenLabs: no network."""
import json
import sys
from pathlib import Path

import numpy as np
import pytest
import soundfile as sf

from make_audio import GEMINI_GAP, Clip, OutOfQuota, Refused, bursts, passes, plan_clips, run, trim

CAST = """
me: { name: You, ar: إنتي, gender: f, voice: Achernar, fallback: el-me }
tata: { name: Tata, ar: تاتا, gender: f, voice: Gacrux, fallback: el-tata, style: "an older woman" }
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


RATE = 16000


def tone(segments, length=1.4, rate=RATE, freq=220.0):
    """Silence with a tone in each (start, end) second range: stands in for speech bursts."""
    t = np.arange(int(length * rate)) / rate
    wav = np.zeros_like(t, dtype=np.float32)
    for a, b in segments:
        on = (t >= a) & (t < b)
        wav[on] = 0.5 * np.sin(2 * np.pi * freq * t[on])
    return wav


CLEAN = [(0.2, 0.65)]
STRAY = [(0.2, 0.65), (1.15, 1.32)]  # a short sound 0.5 s after the word (one word may hush 0.35 s inside)


SLOW_TAKE = [(0.2, 1.4)]  # 1.2 s: clearly slower than the 0.45 s natural take


class FakeEngine:
    """Scripted outcomes per (clip id, pace), used up one per call; "clean" once the script runs out.

    Outcomes: "clean", "ramble" (9 s), "same" (a slow take no slower than the natural one), "silent",
    or an exception instance to raise."""

    def __init__(self, script=None):
        self.script = {k: list(v) for k, v in (script or {}).items()}
        self.calls: list[tuple[str, str]] = []
        self.strict: list[bool] = []  # per call: was the strict request asked for?
        self.attempts: list[int] = []  # per call: which strict attempt (1 for the usual prompt)

    def __call__(self, clip, pace, strict=False, attempt=1):
        self.calls.append((clip.clip_id, pace))
        self.strict.append(strict)
        self.attempts.append(attempt)
        queue = self.script.get((clip.clip_id, pace)) or []
        outcome = queue.pop(0) if queue else "clean"
        if isinstance(outcome, BaseException):
            raise outcome
        if outcome == "silent":
            return np.zeros(int(1.4 * RATE), dtype=np.float32), RATE
        segs = {"clean": CLEAN if pace == "n" else SLOW_TAKE, "ramble": [(0.1, 9.0)], "same": CLEAN}[outcome]
        return tone(segs, length=max(1.4, segs[-1][1] + 0.3)), RATE


def quiet(*_args):
    pass


ALL = ["p/u1-a", "p/u1-b", "d/u1-dlg/l01"]


def manifest_of(out):
    return json.loads((out / "manifest.json").read_text(encoding="utf-8"))


def edit_unit(content, old, new):
    unit = content / "units" / "u1.yaml"
    unit.write_text(unit.read_text(encoding="utf-8").replace(old, new), encoding="utf-8")


def test_gemini_makes_both_paces_and_skips_unchanged(content, tmp_path):
    out = tmp_path / "audio"
    gemini, eleven = FakeEngine(), FakeEngine()
    first = run(content, out, gemini, eleven, log=quiet)
    assert sorted(first.made) == sorted(f"{c}.{k}" for c in ALL for k in "ns")
    assert eleven.calls == [] and first.fallback == []
    assert (out / "p" / "u1-a.n.mp3").stat().st_size > 0 and (out / "d" / "u1-dlg" / "l01.s.mp3").exists()
    assert {v["engine"] for v in manifest_of(out).values()} == {"gemini"}

    second = run(content, out, FakeEngine(), FakeEngine(), log=quiet)
    assert second.made == [] and len(second.skipped) == 6


def test_slow_file_is_recorded_not_stretched(content, tmp_path):
    out = tmp_path / "audio"
    run(content, out, FakeEngine(), FakeEngine(), log=quiet)
    natural, rate = sf.read(out / "p" / "u1-a.n.mp3")
    slow, _ = sf.read(out / "p" / "u1-a.s.mp3")
    assert len(natural) / rate == pytest.approx(0.45 + 0.25, abs=0.1)  # trimmed natural take
    assert len(slow) / rate == pytest.approx(1.2 + 0.25, abs=0.1)  # the slow take itself, trimmed


def test_refusal_sends_the_whole_line_to_elevenlabs(content, tmp_path):
    out = tmp_path / "audio"
    gemini = FakeEngine({("p/u1-a", "n"): [Refused("PROHIBITED_CONTENT")]})
    eleven = FakeEngine()
    report = run(content, out, gemini, eleven, log=quiet)
    assert eleven.calls == [("p/u1-a", "n"), ("p/u1-a", "s")]
    assert [c for c in gemini.calls if c[0] == "p/u1-a"] == [("p/u1-a", "n")]  # no retry after a refusal
    assert report.fallback == ["p/u1-a"] and manifest_of(out)["p/u1-a"]["engine"] == "elevenlabs"
    assert manifest_of(out)["p/u1-a"]["why"] == "refused" and "why" not in manifest_of(out)["p/u1-b"]


def test_one_rambling_take_is_retried(content, tmp_path):
    gemini = FakeEngine({("p/u1-a", "n"): ["ramble"]})
    eleven = FakeEngine()
    report = run(content, tmp_path / "audio", gemini, eleven, log=quiet)
    assert eleven.calls == [] and report.fallback == []
    assert gemini.calls.count(("p/u1-a", "n")) == 2


def test_two_rambling_takes_fall_back(content, tmp_path):
    eleven = FakeEngine()
    run(content, tmp_path / "audio", FakeEngine({("p/u1-a", "n"): ["ramble", "ramble"]}), eleven, log=quiet)
    assert eleven.calls == [("p/u1-a", "n"), ("p/u1-a", "s")]


def test_silent_takes_fall_back(content, tmp_path):
    eleven = FakeEngine()
    run(content, tmp_path / "audio", FakeEngine({("p/u1-a", "s"): ["silent", "silent"]}), eleven, log=quiet)
    assert eleven.calls == [("p/u1-a", "n"), ("p/u1-a", "s")]


def test_slow_not_slower_falls_back(content, tmp_path):
    eleven = FakeEngine()
    run(content, tmp_path / "audio", FakeEngine({("p/u1-b", "s"): ["same", "same"]}), eleven, log=quiet)
    assert eleven.calls == [("p/u1-b", "n"), ("p/u1-b", "s")]


def test_gemini_errors_count_as_failed_takes(content, tmp_path):
    eleven = FakeEngine()
    gemini = FakeEngine({("p/u1-a", "n"): [RuntimeError("Gemini HTTP 500: x"), RuntimeError("Gemini HTTP 500: x")]})
    report = run(content, tmp_path / "audio", gemini, eleven, log=quiet)
    assert report.fallback == ["p/u1-a"] and report.failed == []
    assert manifest_of(tmp_path / "audio")["p/u1-a"]["why"] == "failed takes"


def cost_of(content, clip_id):
    return next(eleven_cost(c) for c in plan_clips(content) if c.clip_id == clip_id)


def made_once(content, out):
    run(content, out, FakeEngine(), FakeEngine(), log=quiet)
    return manifest_of(out)


def test_cap_hands_changed_lines_to_elevenlabs(content, tmp_path):
    out = tmp_path / "audio"
    made_once(content, out)
    edit_unit(content, "voiceText: نوّرتي!", "voiceText: نوّرتي يا حبيبتي!")
    edit_unit(content, "ar: أهلا,", "ar: أهلا وسهلا,")
    gemini = FakeEngine({("p/u1-b", "n"): [OutOfQuota("Gemini: daily limit")]})
    eleven = FakeEngine()
    report = run(content, out, gemini, eleven, log=quiet)
    assert "daily limit" in report.stopped
    assert report.filled == ["p/u1-b", "d/u1-dlg/l01"] and report.waiting == []
    assert eleven.calls == [("p/u1-b", "n"), ("p/u1-b", "s"), ("d/u1-dlg/l01", "n"), ("d/u1-dlg/l01", "s")]
    assert not any(c[0] == "d/u1-dlg/l01" for c in gemini.calls)  # no Gemini calls after the cap
    entry = manifest_of(out)["d/u1-dlg/l01"]
    assert entry["engine"] == "elevenlabs" and entry["why"] == "quota"


def test_fill_stops_at_the_reserve_and_keeps_old_files(content, tmp_path):
    out = tmp_path / "audio"
    before = made_once(content, out)
    edit_unit(content, "voiceText: نوّرتي!", "voiceText: نوّرتي يا حبيبتي!")
    edit_unit(content, "ar: أهلا,", "ar: أهلا وسهلا,")
    budget = RESERVE + cost_of(content, "p/u1-b")  # enough for one line above the reserve
    gemini = FakeEngine({("p/u1-b", "n"): [OutOfQuota("cap")]})
    report = run(content, out, gemini, FakeEngine(), log=quiet, budget=budget)
    assert report.filled == ["p/u1-b"] and report.waiting == ["d/u1-dlg/l01"]
    assert report.eleven_used == cost_of(content, "p/u1-b")
    assert manifest_of(out)["d/u1-dlg/l01"] == before["d/u1-dlg/l01"]
    assert (out / "d" / "u1-dlg" / "l01.n.mp3").exists()


def test_refusal_may_use_the_reserve_but_not_more(content, tmp_path):
    refuse = {("p/u1-a", "n"): [Refused("PROHIBITED_CONTENT")]}
    eleven = FakeEngine()
    report = run(content, tmp_path / "a", FakeEngine(refuse), eleven, log=quiet, budget=RESERVE)
    assert report.fallback == ["p/u1-a"] and eleven.calls == [("p/u1-a", "n"), ("p/u1-a", "s")]

    eleven = FakeEngine()
    report = run(content, tmp_path / "b", FakeEngine(refuse), eleven, log=quiet, budget=10)
    assert eleven.calls == [] and report.waiting == ["p/u1-a"]
    assert "p/u1-a" not in manifest_of(tmp_path / "b")


def test_spare_gemini_upgrades_quota_lines(content, tmp_path):
    out = tmp_path / "audio"
    first = run(content, out, FakeEngine({("p/u1-a", "n"): [OutOfQuota("cap")]}), FakeEngine(), log=quiet)
    assert first.filled == ALL
    eleven = FakeEngine()
    second = run(content, out, FakeEngine(), eleven, log=quiet)
    assert second.upgraded == ALL and eleven.calls == []
    assert {e["engine"] for e in manifest_of(out).values()} == {"gemini"}
    assert not any("why" in e for e in manifest_of(out).values())


def test_refused_upgrade_keeps_elevenlabs_and_is_not_retried(content, tmp_path):
    out = tmp_path / "audio"
    run(content, out, FakeEngine({("p/u1-a", "n"): [OutOfQuota("cap")]}), FakeEngine(), log=quiet)
    kept = (out / "p" / "u1-a.n.mp3").read_bytes()
    eleven = FakeEngine()
    second = run(content, out, FakeEngine({("p/u1-a", "n"): [Refused("PROHIBITED_CONTENT")]}), eleven, log=quiet)
    assert eleven.calls == [] and "p/u1-a" not in second.upgraded
    assert (out / "p" / "u1-a.n.mp3").read_bytes() == kept
    assert manifest_of(out)["p/u1-a"]["why"] == "refused"
    gemini = FakeEngine()
    run(content, out, gemini, FakeEngine(), log=quiet)
    assert gemini.calls == []  # nothing left to do: the refused line is not tried again


def test_failed_takes_are_tried_again_after_the_cap_lines(content, tmp_path):
    out = tmp_path / "audio"
    run(content, out, FakeEngine({("p/u1-a", "n"): [OutOfQuota("cap")]}), FakeEngine(), log=quiet)
    unlucky = FakeEngine({("p/u1-a", "s"): ["same", "same"], ("p/u1-b", "n"): [OutOfQuota("cap")]})
    run(content, out, unlucky, FakeEngine(), log=quiet)
    assert manifest_of(out)["p/u1-a"]["why"] == "failed takes"
    eleven = FakeEngine()
    third = run(content, out, FakeEngine(), eleven, log=quiet)
    assert third.upgraded == ["p/u1-b", "d/u1-dlg/l01", "p/u1-a"] and eleven.calls == []
    assert {e["engine"] for e in manifest_of(out).values()} == {"gemini"}


def test_redo_goes_first_and_survives_a_cap(content, tmp_path):
    out = tmp_path / "audio"
    made_once(content, out)
    edit_unit(content, "ar: أهلا,", "ar: أهلا وسهلا,")
    gemini = FakeEngine()
    report = run(content, out, gemini, FakeEngine(), log=quiet, redo=["p/u1-b"])
    assert gemini.calls[0] == ("p/u1-b", "n") and report.redo_left == []
    assert sorted(report.made) == ["d/u1-dlg/l01.n", "d/u1-dlg/l01.s", "p/u1-b.n", "p/u1-b.s"]

    eleven = FakeEngine()
    report = run(content, out, FakeEngine({("p/u1-a", "n"): [OutOfQuota("cap")]}), eleven, log=quiet, redo=["p/u1-a"])
    assert report.redo_left == ["p/u1-a"] and eleven.calls == []  # a flagged line waits for Gemini


def test_flagged_line_keeps_its_audio_and_waits_when_gemini_fails(content, tmp_path):
    out = tmp_path / "audio"
    made_once(content, out)
    kept = (out / "p" / "u1-a.s.mp3").read_bytes()
    eleven = FakeEngine()
    report = run(content, out, FakeEngine({("p/u1-a", "s"): ["same", "same"]}), eleven, log=quiet, redo=["p/u1-a"])
    assert eleven.calls == [] and report.redo_left == ["p/u1-a"]  # tried again on a later day
    assert (out / "p" / "u1-a.s.mp3").read_bytes() == kept
    assert manifest_of(out)["p/u1-a"]["engine"] == "gemini"


def test_flagged_line_whose_text_changed_may_still_use_elevenlabs(content, tmp_path):
    out = tmp_path / "audio"
    made_once(content, out)
    edit_unit(content, "ar: إزيك؟", "ar: إزيك يا حبيبتي؟")
    eleven = FakeEngine()
    report = run(content, out, FakeEngine({("p/u1-a", "s"): ["same", "same"]}), eleven, log=quiet, redo=["p/u1-a"])
    assert eleven.calls == [("p/u1-a", "n"), ("p/u1-a", "s")] and report.redo_left == []


def test_crash_midway_keeps_finished_clips(content, tmp_path):
    out = tmp_path / "audio"
    gemini = FakeEngine({("d/u1-dlg/l01", "n"): [KeyboardInterrupt()]})
    with pytest.raises(KeyboardInterrupt):
        run(content, out, gemini, FakeEngine(), log=quiet)
    assert sorted(manifest_of(out)) == ["p/u1-a", "p/u1-b"]


def test_elevenlabs_failure_reports_and_keeps_old_files(content, tmp_path):
    out = tmp_path / "audio"
    run(content, out, FakeEngine(), FakeEngine(), log=quiet)
    before = manifest_of(out)
    edit_unit(content, "ar: إزيك؟", "ar: إزيك يا حبيبتي؟")
    gemini = FakeEngine({("p/u1-a", "n"): [Refused("PROHIBITED_CONTENT")]})
    eleven = FakeEngine({("p/u1-a", "n"): [RuntimeError("ElevenLabs HTTP 401: out of characters")]})
    report = run(content, out, gemini, eleven, log=quiet)
    assert report.failed == ["p/u1-a: ElevenLabs HTTP 401: out of characters"]
    assert manifest_of(out)["p/u1-a"] == before["p/u1-a"]
    assert (out / "p" / "u1-a.n.mp3").exists() and (out / "p" / "u1-a.s.mp3").exists()


def test_changed_text_remakes_only_that_clip(content, tmp_path):
    out = tmp_path / "audio"
    run(content, out, FakeEngine(), FakeEngine(), log=quiet)
    edit_unit(content, "ar: أهلا,", "ar: أهلا وسهلا,")
    again = run(content, out, FakeEngine(), FakeEngine(), log=quiet)
    assert sorted(again.made) == ["d/u1-dlg/l01.n", "d/u1-dlg/l01.s"]


def test_removed_phrase_deletes_its_files(content, tmp_path):
    out = tmp_path / "audio"
    run(content, out, FakeEngine(), FakeEngine(), log=quiet)
    unit = content / "units" / "u1.yaml"
    text = unit.read_text(encoding="utf-8")
    start = text.index("      - id: u1-a")
    end = text.index("      - id: u1-b")
    unit.write_text(text[:start] + text[end:], encoding="utf-8")
    again = run(content, out, FakeEngine(), FakeEngine(), log=quiet)
    assert sorted(again.removed) == ["p/u1-a.n.mp3", "p/u1-a.s.mp3"]
    assert not (out / "p" / "u1-a.n.mp3").exists()
    assert "p/u1-a" not in manifest_of(out)


def test_one_clean_burst_passes():
    segs = bursts(tone(CLEAN), RATE)
    assert len(segs) == 1
    assert passes(segs, words=1)


def test_stray_burst_fails_for_one_word_and_for_many():
    segs = bursts(tone(STRAY), RATE)
    assert len(segs) == 2
    assert not passes(segs, words=1)
    assert not passes(segs, words=3)


def test_one_word_with_a_stop_consonant_inside_passes():
    # measured from Gemini takes the owner heard as clean: السبت, الحد, ستة (the final consonant pops after a hush)
    for segs in ([(0.0, 0.5), (0.81, 0.92)], [(0.0, 0.94), (1.15, 1.24)], [(0.01, 0.33), (0.6, 0.84)]):
        assert passes(segs, words=1)


def test_one_word_with_a_longer_silence_before_a_second_sound_fails():
    assert not passes([(0.0, 0.5), (0.95, 1.05)], words=1)  # 0.45 s: more than a consonant's hush


def test_two_real_words_with_a_pause_pass():
    segs = bursts(tone([(0.1, 0.5), (0.8, 1.3)]), RATE)
    assert passes(segs, words=2)


def test_trim_keeps_short_margins():
    wav = tone(CLEAN)
    out = trim(wav, RATE, bursts(wav, RATE))
    assert len(out) / RATE == pytest.approx(0.45 + 0.1 + 0.15, abs=0.08)  # burst edges are read in 64 ms frames


def test_trim_drops_a_trailing_stray_when_asked():
    wav = tone(STRAY)
    out = trim(wav, RATE, bursts(wav, RATE), drop_strays=True)
    assert len(out) / RATE == pytest.approx(0.45 + 0.1 + 0.15, abs=0.08)  # burst edges are read in 64 ms frames


# ---------------------------------------------------------------- length checks (Gemini takes)

from make_audio import fits, letters, slower, span  # noqa: E402


def test_letters_ignores_marks_spaces_and_punctuation():
    assert letters("إزيِّك؟") == 4
    assert letters("سلّم على الكل") == 10


def test_span_runs_from_first_start_to_last_end():
    assert span([]) == 0
    assert span([(0.2, 0.5), (0.9, 1.4)]) == pytest.approx(1.2)


def test_natural_fits_a_normal_take():
    assert fits([(0.2, 0.9)], "إزيك؟", "n")


def test_natural_rejects_rambling_and_a_blip():
    assert not fits([(0.0, 3.0)], "إزيك؟", "n")  # longer than 1.0 + 0.2 × 4 letters
    assert not fits([(0.2, 0.3)], "إزيك؟", "n")  # shorter than 0.25 s


def test_natural_keeps_the_stray_sound_check():
    assert not fits([(0.2, 0.65), (1.15, 1.32)], "إزيك؟", "n")


def test_silent_take_fits_nothing():
    assert not fits([], "إزيك؟", "n")
    assert not fits([], "إزيك؟", "s")


def test_slow_allows_word_pauses():
    assert fits([(0.2, 1.0), (2.1, 2.6), (3.9, 4.3), (5.0, 5.4)], "سلّم على الكل", "s")


def test_slow_rejects_rambling():
    assert not fits([(0.0, 4.5), (4.7, 6.6), (7.0, 9.4), (10.2, 11.0)], "إزيك؟", "s")


def test_slower_needs_twenty_percent_more():
    assert not slower([(0.0, 1.0)], [(0.0, 1.15)])
    assert slower([(0.0, 1.0)], [(0.0, 1.25)])


# ---------------------------------------------------------------- Gemini engine (no network: a fake post)

import base64  # noqa: E402
import io  # noqa: E402

from make_audio import GEMINI_PROMPTS, OutOfQuota, Refused, gemini_voice  # noqa: E402

KEY = "test-key-123"
GREETING = Clip("p/x", "إزيِّك؟", "Achernar", "el-me")


def wav_bytes(rate=24000, length=0.6):
    buf = io.BytesIO()
    sf.write(buf, tone([(0.1, length - 0.1)], length=length, rate=rate), rate, format="WAV")
    return buf.getvalue()


def gemini_ok(data: bytes, mime="audio/wav"):
    part = {"inlineData": {"mimeType": mime, "data": base64.b64encode(data).decode()}}
    return 200, {}, json.dumps({"candidates": [{"content": {"parts": [part]}}]}).encode()


def gemini_error(status, message="nope", delay=None):
    details = [{"@type": "type.googleapis.com/google.rpc.RetryInfo", "retryDelay": delay}] if delay else []
    return status, {}, json.dumps({"error": {"code": status, "message": message, "details": details}}).encode()


class FakePost:
    def __init__(self, *responses):
        self.responses = list(responses)
        self.calls: list[tuple[str, dict, dict]] = []

    def __call__(self, url, headers, body):
        self.calls.append((url, headers, json.loads(body.decode("utf-8"))))
        return self.responses.pop(0)


class FakeClock:
    def __init__(self):
        self.t = 0.0
        self.sleeps: list[float] = []

    def now(self):
        return self.t

    def sleep(self, seconds):
        self.sleeps.append(seconds)
        self.t += seconds


def gemini(post, clock=None):
    clock = clock or FakeClock()
    return gemini_voice(KEY, post=post, sleep=clock.sleep, clock=clock.now)


def spoken(call):
    return call[2]["contents"][0]["parts"][0]["text"]


def test_gemini_request_body():
    post = FakePost(gemini_ok(wav_bytes()))
    wav, rate = gemini(post)(GREETING, "n")
    url, headers, body = post.calls[0]
    assert url.endswith("/models/gemini-3.8-flash-tts:generateContent") and KEY not in url
    assert headers["x-goog-api-key"] == KEY
    assert spoken(post.calls[0]) == GEMINI_PROMPTS["n"] + " إزيِك؟"  # only the mark that says who it's for
    config = body["generationConfig"]
    assert config["responseModalities"] == ["AUDIO"]
    assert config["speechConfig"]["languageCode"] == "ar-EG"
    assert config["speechConfig"]["voiceConfig"]["prebuiltVoiceConfig"]["voiceName"] == "Achernar"
    assert rate == 24000 and len(wav) == int(0.6 * 24000)


def test_gemini_keeps_punctuation_and_quotes():
    post = FakePost(gemini_ok(wav_bytes()))
    line = 'يلا يا ولاد، الأكل "جاهز"!'
    gemini(post)(Clip("d/x", line, "Gacrux", "el"), "n")
    assert spoken(post.calls[0]).endswith(" " + line)


def test_gemini_slow_prompt_and_style():
    post = FakePost(gemini_ok(wav_bytes()))
    gemini(post)(Clip("p/x", "إزيِّك؟", "Leda", "el", "a seven-year-old girl"), "s")
    assert spoken(post.calls[0]) == GEMINI_PROMPTS["s"].rstrip(":") + ". Sound like a seven-year-old girl: إزيِك؟"


def test_gemini_decodes_wav_and_pcm():
    pcm = (tone([(0.1, 0.4)], length=0.5, rate=24000) * 32767).astype("<i2").tobytes()
    post = FakePost(gemini_ok(pcm, "audio/L16;codec=pcm;rate=24000"), gemini_ok(pcm, "audio/pcm"))
    engine = gemini(post)
    for _ in range(2):
        wav, rate = engine(GREETING, "n")
        assert rate == 24000 and len(wav) == 12000 and wav.dtype == np.float32


def test_gemini_block_is_refused():
    blocked = (200, {}, json.dumps({"promptFeedback": {"blockReason": "PROHIBITED_CONTENT"}}).encode())
    with pytest.raises(Refused, match="PROHIBITED_CONTENT"):
        gemini(FakePost(blocked))(GREETING, "n")


def test_gemini_short_wait_then_success():
    clock = FakeClock()
    post = FakePost(gemini_error(429, "slow down", "7s"), gemini_ok(wav_bytes()))
    gemini(post, clock)(GREETING, "n")
    assert len(post.calls) == 2 and 7.0 in clock.sleeps


def test_gemini_long_wait_or_none_is_out_of_quota():
    with pytest.raises(OutOfQuota):
        gemini(FakePost(gemini_error(429, "daily limit", "3600s")))(GREETING, "n")
    with pytest.raises(OutOfQuota):
        gemini(FakePost(gemini_error(429, "daily limit")))(GREETING, "n")


def test_gemini_spaces_requests():
    clock = FakeClock()
    engine = gemini(FakePost(gemini_ok(wav_bytes()), gemini_ok(wav_bytes())), clock)
    engine(GREETING, "n")
    engine(GREETING, "s")
    assert clock.sleeps == [pytest.approx(GEMINI_GAP)]
    assert 9 * GEMINI_GAP > 60  # ten requests never fit in one minute (the Tier 1 limit is 10 a minute)


def test_gemini_error_never_contains_the_key():
    with pytest.raises(RuntimeError) as e:
        gemini(FakePost(gemini_error(500, "boom")))(GREETING, "n")
    assert "Gemini HTTP 500: boom" in str(e.value) and KEY not in str(e.value)



# ---------------------------------------------------------------- ElevenLabs engine (no network)

from make_audio import ELEVEN_CUES, elevenlabs_voice  # noqa: E402


def mp3_bytes(rate=44100):
    buf = io.BytesIO()
    sf.write(buf, tone([(0.1, 0.5)], length=0.6, rate=rate), rate, format="MP3")
    return buf.getvalue()


def test_elevenlabs_request_body():
    post = FakePost((200, {"content-type": "audio/mpeg"}, mp3_bytes()), (200, {}, mp3_bytes()))
    engine = elevenlabs_voice(KEY, post=post)
    wav, rate = engine(GREETING, "n")
    engine(GREETING, "s")
    url, headers, body = post.calls[0]
    assert url == "https://api.elevenlabs.io/v1/text-to-speech/el-me?output_format=mp3_44100_128"
    assert headers["xi-api-key"] == KEY
    assert body == {
        "text": f"{ELEVEN_CUES['n']} إزيِّك؟",
        "model_id": "eleven_v4",
        "language_code": "ar",
        "voice_settings": {"speed": 0.7},
    }
    assert post.calls[1][2]["text"] == f"{ELEVEN_CUES['s']} إزيِّك؟"
    assert rate == 44100 and len(wav) > 0.4 * rate


def test_elevenlabs_error_never_contains_the_key():
    refused = (401, {}, json.dumps({"detail": {"message": "quota exceeded"}}).encode())
    with pytest.raises(RuntimeError) as e:
        elevenlabs_voice(KEY, post=FakePost(refused))(GREETING, "n")
    assert "ElevenLabs HTTP 401: quota exceeded" in str(e.value) and KEY not in str(e.value)


# ---------------------------------------------------------------- keys, report, audition

from make_audio import Report, audition, load_keys, write_report  # noqa: E402

NAMES = ["GEMINI_API_KEY", "ELEVENLABS_API_KEY"]


def key_files(tmp_path):
    dotenv, config = tmp_path / ".env", tmp_path / "lamma-voices.env"
    dotenv.write_text("# keys\n\nELEVENLABS_API_KEY=from-dotenv\nGEMINI_API_KEY=from-dotenv-g\n", encoding="utf-8")
    config.write_text("GEMINI_API_KEY=from-config\n", encoding="utf-8")
    return dotenv, config


def test_keys_env_beats_files_and_files_keep_their_order(tmp_path):
    files = key_files(tmp_path)
    assert load_keys(NAMES, env={"GEMINI_API_KEY": "from-env"}, files=files) == {
        "GEMINI_API_KEY": "from-env",
        "ELEVENLABS_API_KEY": "from-dotenv",
    }
    assert load_keys(NAMES, env={}, files=files)["GEMINI_API_KEY"] == "from-dotenv-g"


def test_missing_key_names_it_without_values(tmp_path):
    config = tmp_path / "lamma-voices.env"
    config.write_text("GEMINI_API_KEY=secret-value\n", encoding="utf-8")
    with pytest.raises(SystemExit) as e:
        load_keys(NAMES, env={}, files=(tmp_path / "missing.env", config))
    assert "ELEVENLABS_API_KEY" in str(e.value) and "secret-value" not in str(e.value)


def test_report_lists_elevenlabs_lines_waiting_and_a_stop(content, tmp_path):
    report = Report(
        made=["p/u1-b.n", "p/u1-b.s"],
        fallback=["p/u1-a"],
        why={"p/u1-a": "refused"},
        failed=["d/u1-dlg/l01: ElevenLabs HTTP 401: quota"],
        waiting=["d/u1-dlg/l01"],
        redo_left=["p/u1-b"],
        eleven_used=120,
        eleven_left=8000,
        stopped="Gemini: daily limit",
    )
    path = tmp_path / "docs" / "audio-report.md"
    write_report(report, plan_clips(content), path)
    text = path.read_text(encoding="utf-8")
    assert "- `p/u1-a` (ElevenLabs, refused): إزيك؟" in text
    assert "d/u1-dlg/l01: ElevenLabs HTTP 401: quota" in text
    assert "- `d/u1-dlg/l01`: أهلا" in text
    assert "p/u1-b" not in text  # the owner's flags stay in the git-ignored queue, out of the repo
    assert "120" in text and "8000" in text
    assert "Gemini: daily limit" in text and "run the same command again" in text.lower()
    assert "إزيِّك" in text  # the vowel-mark warning


def test_audition_gives_each_character_both_engines(content, tmp_path):
    out = tmp_path / "audition"
    gemini = FakeEngine({("p/u1-b", "n"): [Refused("PROHIBITED_CONTENT")]})
    eleven = FakeEngine()
    path = audition(content, out, gemini, eleven, log=quiet)
    assert path == out / "audition.mp3" and path.stat().st_size > 0
    assert sorted(p.name for p in out.iterdir()) == [
        "audition.mp3", "me.elevenlabs.mp3", "me.gemini.mp3", "tata.elevenlabs.mp3"
    ]
    assert ("d/u1-dlg/l01", "n") not in gemini.calls  # tata's first line is her phrase
    assert eleven.calls == [("p/u1-a", "n"), ("p/u1-a", "s"), ("p/u1-b", "n"), ("p/u1-b", "s")]
    me, rate = sf.read(out / "me.gemini.mp3")
    assert len(me) / rate == pytest.approx(0.7 + 0.6 + 1.45, abs=0.2)  # natural, gap, slow


# ---------------------------------------------------------------- network trouble is a failed take, not a crash

def test_network_errors_become_status_0(monkeypatch):
    import urllib.error
    import urllib.request

    from make_audio import _post

    def down(*_a, **_k):
        raise urllib.error.URLError("network is down")

    def slow(*_a, **_k):
        raise TimeoutError("timed out")

    monkeypatch.setattr(urllib.request, "urlopen", down)
    status, _, body = _post("https://example.invalid", {}, b"{}")
    assert status == 0 and b"network is down" in body
    monkeypatch.setattr(urllib.request, "urlopen", slow)
    assert _post("https://example.invalid", {}, b"{}")[0] == 0


def test_network_error_is_an_engine_error_for_both_engines():
    down = (0, {}, json.dumps({"error": {"message": "network: down"}, "detail": {"message": "network: down"}}).encode())
    with pytest.raises(RuntimeError, match="Gemini HTTP 0: network: down"):
        gemini(FakePost(down))(GREETING, "n")
    with pytest.raises(RuntimeError, match="ElevenLabs HTTP 0: network: down"):
        elevenlabs_voice(KEY, post=FakePost(down))(GREETING, "n")


def test_daily_cap_message_names_the_limit_and_the_reset():
    details = [
        {"@type": "type.googleapis.com/google.rpc.QuotaFailure",
         "violations": [{"quotaId": "GenerateRequestsPerDayPerProjectPerModel-FreeTier", "quotaValue": "10"}]},
        {"@type": "type.googleapis.com/google.rpc.RetryInfo", "retryDelay": "41760s"},
    ]
    capped = (429, {}, json.dumps({"error": {"code": 429, "message": "long text " * 50, "details": details}}).encode())
    with pytest.raises(OutOfQuota) as e:
        gemini(FakePost(capped))(GREETING, "n")
    assert str(e.value) == "Gemini's limit of 10 requests a day (free tier) is used up; it resets in about 11.6 hours"


def fake_main(monkeypatch, tmp_path, gemini, eleven, left=5000):
    import make_audio

    monkeypatch.setattr(make_audio, "load_keys", lambda names: {n: "k" for n in names})
    monkeypatch.setattr(make_audio, "gemini_voice", lambda key: gemini)
    monkeypatch.setattr(make_audio, "elevenlabs_voice", lambda key: eleven)
    monkeypatch.setattr(make_audio, "eleven_chars_left", lambda key: left)
    monkeypatch.setattr(make_audio, "ROOT", tmp_path)
    return make_audio


def test_audition_keeps_going_on_elevenlabs_when_gemini_is_capped(content, tmp_path, capsys, monkeypatch):
    m = fake_main(monkeypatch, tmp_path, FakeEngine({("p/u1-a", "n"): [OutOfQuota("cap")]}), FakeEngine())
    monkeypatch.setattr(sys, "argv", ["make_audio.py", "--audition"])
    assert m.main() == 0
    names = sorted(p.name for p in (tmp_path / ".superpowers" / "audition").iterdir())
    assert names == ["audition.mp3", "me.elevenlabs.mp3", "tata.elevenlabs.mp3"]
    assert "cap" in capsys.readouterr().out


def test_the_nightly_run_is_gemini_only(content, tmp_path, monkeypatch, capsys):
    failing = FakeEngine({("p/u1-a", "n"): [Refused("no")] * 9})
    eleven = FakeEngine()
    m = fake_main(monkeypatch, tmp_path, failing, eleven)
    asked = []
    monkeypatch.setattr(m, "load_keys", lambda names: asked.extend(names) or {n: "k" for n in names})
    monkeypatch.setattr(m, "eleven_chars_left", lambda key: pytest.fail("asked ElevenLabs for its balance"))
    monkeypatch.setattr(sys, "argv", ["make_audio.py"])
    m.main()
    assert eleven.calls == [] and asked == ["GEMINI_API_KEY"]
    assert not (tmp_path / "public" / "audio" / "p" / "u1-a.n.mp3").exists()  # it waits for another night
    assert "waiting 1," in capsys.readouterr().out
    report = (tmp_path / "docs" / "audio-report.md").read_text(encoding="utf-8")
    assert "- `p/u1-a`" in report.split("## Waiting for a later run")[1]
    assert "ElevenLabs characters" not in report

    # By hand it can still be asked to help.
    monkeypatch.setattr(m, "eleven_chars_left", lambda key: 5000)
    fake_main(monkeypatch, tmp_path, FakeEngine({("p/u1-a", "n"): [Refused("no")] * 9}), eleven)
    monkeypatch.setattr(sys, "argv", ["make_audio.py", "--elevenlabs"])
    m.main()
    assert [c[0] for c in eleven.calls] == ["p/u1-a", "p/u1-a"]


def test_main_keeps_the_redo_queue_between_runs(content, tmp_path, monkeypatch):
    m = fake_main(monkeypatch, tmp_path, FakeEngine(), FakeEngine())
    monkeypatch.setattr(sys, "argv", ["make_audio.py"])
    assert m.main() == 0  # first run makes everything with Gemini
    queue = tmp_path / ".superpowers" / "audio-redo.txt"

    fake_main(monkeypatch, tmp_path, FakeEngine({("p/u1-a", "n"): [OutOfQuota("cap")]}), FakeEngine())
    monkeypatch.setattr(sys, "argv", ["make_audio.py", "--redo", "Flagged: u1-a sounds off"])
    assert m.main() == 0
    assert queue.read_text(encoding="utf-8").split() == ["p/u1-a"]

    gemini = FakeEngine()
    fake_main(monkeypatch, tmp_path, gemini, FakeEngine())
    monkeypatch.setattr(sys, "argv", ["make_audio.py"])
    assert m.main() == 0
    assert gemini.calls[:2] == [("p/u1-a", "n"), ("p/u1-a", "s")] and not queue.exists()


# ---------------------------------------------------------------- the daily budget

from make_audio import RESERVE, eleven_chars_left, eleven_cost, redo_ids  # noqa: E402


def test_eleven_cost_counts_cues_and_both_clips():
    clip = Clip("p/x", "أهلا", "Achernar", "el")
    assert eleven_cost(clip) == len("[Egyptian accent] أهلا") + len("[Egyptian accent] [slowly] أهلا") == 53


def test_eleven_chars_left_reads_the_subscription():
    calls = []

    def get(url, headers):
        calls.append((url, headers))
        return 200, {}, json.dumps({"character_count": 362, "character_limit": 10000}).encode()

    assert eleven_chars_left(KEY, get=get) == 9638
    assert calls == [("https://api.elevenlabs.io/v1/user/subscription", {"xi-api-key": KEY})]
    with pytest.raises(RuntimeError) as e:
        eleven_chars_left(KEY, get=lambda url, headers: (401, {}, b'{"detail": {"message": "bad key"}}'))
    assert "bad key" in str(e.value) and KEY not in str(e.value)


def test_fazzoura_lines_are_recorded_after_redos_and_before_the_units(content, tmp_path):
    (content / "fazzouras.yaml").write_text(
        "- { id: koshari, ask: Q, say: { ar: نفسي في كشري!, tr: x, en: y, to: any } }\n", encoding="utf-8"
    )
    clip = plan_clips(content)[0]
    assert (clip.clip_id, clip.text, clip.voice) == ("f/koshari", "نفسي في كشري!", plan_clips(content)[1].voice)
    gemini, out = FakeEngine(), tmp_path / "audio"
    run(content, out, gemini, FakeEngine(), log=quiet, budget=0, redo=["p/u1-b"])
    assert list(dict.fromkeys(c[0] for c in gemini.calls)) == ["p/u1-b", "f/koshari", "p/u1-a", "d/u1-dlg/l01"]
    assert (out / "f" / "koshari.n.mp3").exists() and (out / "f" / "koshari.s.mp3").exists()


def test_kitchen_lines_are_recorded_last_in_tatas_voice(content, tmp_path):
    with (content / "cast.yaml").open("a", encoding="utf-8") as f:
        f.write("\ntata: { name: Tata, ar: تاتا, gender: f, voice: Gacrux, style: an Egyptian grandmother }\n")
    (content / "kitchen.yaml").write_text(
        "lines:\n  - { id: want-tea, ar: أنا عايزة شاي., tr: ana 3ayza shai., en: I want tea. }\n", encoding="utf-8"
    )
    clip = plan_clips(content)[-1]
    assert (clip.clip_id, clip.text, clip.voice) == ("k/want-tea", "أنا عايزة شاي.", "Gacrux")
    assert clip.style == "an Egyptian grandmother"
    out = tmp_path / "audio"
    run(content, out, FakeEngine(), FakeEngine(), log=quiet, budget=0)
    assert (out / "k" / "want-tea.n.mp3").exists() and (out / "k" / "want-tea.s.mp3").exists()
    assert redo_ids("k/want-tea sounds off", plan_clips(content)) == ["k/want-tea"]
    assert redo_ids("I want-tea", plan_clips(content)) == []  # their ids are everyday words: only the full id counts


def test_redo_ids_come_from_ids_or_pasted_notes(content):
    clips = plan_clips(content)
    notes = "Flagged:\nu1-dlg/l01 wrong accent\np/u1-a, and u1-b too. u1-ab is not a line."
    assert redo_ids(notes, clips) == ["p/u1-a", "p/u1-b", "d/u1-dlg/l01"]
    assert redo_ids("u1-ab", clips) == []


# ---------------------------------------------------------------- keeping takes Gemini was paid for


def test_a_good_natural_take_waits_when_the_slow_takes_fail(content, tmp_path):
    out, kept = tmp_path / "audio", tmp_path / "takes"
    first = FakeEngine({("p/u1-a", "s"): ["same", "same"]})
    run(content, out, first, FakeEngine(), log=quiet, budget=0, takes_dir=kept)
    assert "p/u1-a" not in manifest_of(out)

    gemini = FakeEngine()
    report = run(content, out, gemini, FakeEngine(), log=quiet, budget=0, takes_dir=kept)
    assert [c for c in gemini.calls if c[0] == "p/u1-a"] == [("p/u1-a", "s")]  # the natural take is reused
    assert manifest_of(out)["p/u1-a"]["engine"] == "gemini" and "p/u1-a.n" in report.made
    assert not list(kept.rglob("*.n.wav"))  # used once, then gone


def test_a_good_natural_take_survives_the_daily_cap(content, tmp_path):
    out, kept = tmp_path / "audio", tmp_path / "takes"
    run(content, out, FakeEngine({("p/u1-a", "s"): [OutOfQuota("cap")]}), FakeEngine(), log=quiet, budget=0, takes_dir=kept)
    gemini = FakeEngine()
    run(content, out, gemini, FakeEngine(), log=quiet, budget=0, takes_dir=kept)
    assert [c for c in gemini.calls if c[0] == "p/u1-a"] == [("p/u1-a", "s")]


def test_a_kept_take_of_old_text_is_not_used(content, tmp_path):
    out, kept = tmp_path / "audio", tmp_path / "takes"
    run(content, out, FakeEngine({("p/u1-a", "s"): ["same", "same"]}), FakeEngine(), log=quiet, budget=0, takes_dir=kept)
    edit_unit(content, "ar: إزيك؟", "ar: إزيك يا حبيبتي؟")
    gemini = FakeEngine()
    run(content, out, gemini, FakeEngine(), log=quiet, budget=0, takes_dir=kept)
    assert [c for c in gemini.calls if c[0] == "p/u1-a"] == [("p/u1-a", "n"), ("p/u1-a", "s")]


def test_rejected_takes_are_kept_to_listen_to(content, tmp_path):
    kept = tmp_path / "takes"
    run(content, tmp_path / "audio", FakeEngine({("p/u1-a", "n"): ["ramble"]}), FakeEngine(), log=quiet, takes_dir=kept)
    assert [p.name for p in (kept / "rejected").rglob("*.wav")] == ["u1-a.n.take1.wav"]


def test_main_keeps_takes_in_superpowers(content, tmp_path, monkeypatch):
    m = fake_main(monkeypatch, tmp_path, FakeEngine({("p/u1-a", "s"): ["same", "same"]}), FakeEngine(), left=0)
    monkeypatch.setattr(sys, "argv", ["make_audio.py"])
    m.main()
    assert list((tmp_path / ".superpowers" / "audio-takes").rglob("*.n.wav"))


# ---------------------------------------------------------------- when Gemini reads the instructions aloud


def test_a_too_long_take_is_retried_with_the_strict_request(content, tmp_path):
    edit_unit(content, "voiceText: نوّرتي!", "voiceText: نوّرتي البيت يا حبيبتي النهارده!")  # a long line starts with the usual prompt
    gemini = FakeEngine({("p/u1-b", "n"): ["ramble"]})
    run(content, tmp_path / "audio", gemini, FakeEngine(), log=quiet)
    assert [s for c, s in zip(gemini.calls, gemini.strict) if c == ("p/u1-b", "n")] == [False, True]


def test_a_short_line_starts_with_the_strict_request(content, tmp_path):
    gemini = FakeEngine()
    run(content, tmp_path / "audio", gemini, FakeEngine(), log=quiet)
    assert [s for c, s in zip(gemini.calls, gemini.strict) if c[0] == "p/u1-a"] == [True, True]


def test_every_take_of_a_short_line_is_strict(content, tmp_path):
    gemini = FakeEngine({("p/u1-a", "n"): ["ramble"], ("p/u1-a", "s"): ["same"], ("p/u1-b", "n"): [RuntimeError("Gemini HTTP 500")]})
    run(content, tmp_path / "audio", gemini, FakeEngine(), log=quiet)
    for clip, pace in (("p/u1-a", "n"), ("p/u1-a", "s"), ("p/u1-b", "n")):
        asked = [(s, a) for c, s, a in zip(gemini.calls, gemini.strict, gemini.attempts) if c == (clip, pace)]
        assert asked == [(True, 1), (True, 2)]


def test_short_lines_wait_for_another_night_after_failing_in_a_row(content, tmp_path):
    edit_unit(content, "voiceText: نوّرتي!", "voiceText: نوّرتي البيت يا حبيبتي النهارده!")  # p/u1-b is long now
    gemini = FakeEngine({("p/u1-a", "s"): ["same", "same"]})  # the first short line fails its slow takes
    report = run(content, tmp_path / "audio", gemini, FakeEngine(), log=quiet, budget=0, short_give_up=1)
    assert {c for c, _ in gemini.calls} == {"p/u1-a", "p/u1-b"}  # the long line still gets made
    assert "p/u1-b.n" in report.made and "d/u1-dlg/l01" in report.waiting and "p/u1-a" in report.waiting


def test_a_short_line_that_works_resets_the_count(content, tmp_path):
    line = "    - { id: l01, speaker: tata, ar: أهلا, tr: ahlan, en: Hi }"
    edit_unit(content, line, line + "\n    - { id: l02, speaker: tata, ar: يلا, tr: yalla, en: Come on }")
    gemini = FakeEngine({("p/u1-a", "s"): ["same", "same"], ("d/u1-dlg/l01", "s"): ["same", "same"]})
    report = run(content, tmp_path / "audio", gemini, FakeEngine(), log=quiet, short_give_up=2)
    assert "p/u1-b.n" in report.made and "d/u1-dlg/l02.n" in report.made  # p/u1-b worked in between


def test_a_take_not_slower_is_retried_with_the_usual_prompt(content, tmp_path):
    edit_unit(content, "voiceText: نوّرتي!", "voiceText: نوّرتي البيت يا حبيبتي النهارده!")
    gemini = FakeEngine({("p/u1-b", "s"): ["same"]})
    run(content, tmp_path / "audio", gemini, FakeEngine(), log=quiet)
    assert [s for c, s in zip(gemini.calls, gemini.strict) if c == ("p/u1-b", "s")] == [False, False]


def interactions_ok(data: bytes, mime="audio/wav"):
    audio = {"type": "audio", "mime_type": mime, "data": base64.b64encode(data).decode()}
    steps = [{"type": "user_input"}, {"type": "model_output", "content": [audio]}]
    return 200, {}, json.dumps({"steps": steps}).encode()


def test_gemini_strict_request_sends_the_line_alone_with_style_on_the_side():
    post = FakePost(interactions_ok(wav_bytes()))
    wav, rate = gemini(post)(Clip("p/x", "إزيِّك؟", "Leda", "el", "a seven-year-old girl"), "n", strict=True)
    url, headers, body = post.calls[0]
    assert url == "https://generativelanguage.googleapis.com/v1beta/interactions" and KEY not in url
    assert headers["x-goog-api-key"] == KEY
    assert body["model"] == "gemini-3.8-flash-tts"
    [turn] = body["input"]
    assert turn["type"] == "user_input"
    [text] = turn["content"]
    assert text["type"] == "text" and text["text"] == "إزيِك؟"  # the line alone, with only the mark that says who it's for
    [meta] = text["annotations"]
    assert meta["type"] == "speech_metadata"
    assert meta["style"] == GEMINI_PROMPTS["n"].rstrip(":") + ". Sound like a seven-year-old girl, talking to a woman"
    assert body["response_format"] == {"type": "audio"}
    assert body["generation_config"]["speech_config"] == [{"voice": "Leda"}]
    assert rate == 24000 and len(wav) == int(0.6 * 24000)


def strict_text(call):
    return call[2]["input"][0]["content"][0]


def test_gemini_strict_slow_take_asks_plainly_for_slow_speech_with_pauses():
    from make_audio import SLOW_STYLES

    post = FakePost(*[interactions_ok(wav_bytes()) for _ in range(3)])
    engine = gemini(post)
    engine(Clip("p/x", "مين دُول؟", "Leda", "el"), "s", strict=True)
    engine(Clip("p/x", "مين دُول؟", "Leda", "el", "an older woman"), "s", strict=True, attempt=2)
    engine(Clip("p/x", "بابا", "Leda", "el"), "s", strict=True, attempt=2)
    first, second, one_word = (strict_text(c) for c in post.calls)
    assert first["text"] == "مين <short pause> دول؟" and second["text"] == "مين <short pause> دول؟"
    assert one_word["text"] == "بابا"
    assert first["annotations"][0]["style"] == SLOW_STYLES[0]
    assert second["annotations"][0]["style"] == SLOW_STYLES[1] + ", like an older woman"
    assert "very slowly" in SLOW_STYLES[0] and "extremely slowly" in SLOW_STYLES[1]  # the firmer one worked 3 of 4
    assert all("Egyptian" in style for style in SLOW_STYLES)


def interactions_error(status, message):  # the Interactions API puts the wait in the message only
    return status, {}, json.dumps({"error": {"message": message, "code": "too_many_requests"}}).encode()


def test_gemini_reads_the_wait_from_the_message_when_there_is_no_retry_info():
    clock = FakeClock()
    minute = "Rate limit exceeded (limit: 10 requests per minute on Tier 1). Please retry in 55s or upgrade."
    post = FakePost(interactions_error(429, minute), interactions_ok(wav_bytes()))
    gemini(post, clock)(GREETING, "n", strict=True)
    assert len(post.calls) == 2 and 55.0 in clock.sleeps
    day = "Rate limit exceeded (limit: 100 requests per day on Tier 1). Please retry in 16h40m or upgrade."
    with pytest.raises(OutOfQuota, match="100 requests per day"):
        gemini(FakePost(interactions_error(429, day)))(GREETING, "n", strict=True)
    for wait, seconds in (("1m30s", 90.0), ("2.5s", 2.5)):
        clock = FakeClock()
        post = FakePost(interactions_error(429, f"Please retry in {wait}."), interactions_ok(wav_bytes()))
        gemini(post, clock)(GREETING, "n", strict=True)
        assert seconds in clock.sleeps


def test_gemini_strict_reply_without_audio_is_a_failed_take_not_a_refusal():
    with pytest.raises(RuntimeError, match="no audio") as e:
        gemini(FakePost((200, {}, b'{"steps": []}')))(GREETING, "n", strict=True)
    assert not isinstance(e.value, Refused)


def test_gemini_strict_request_waits_and_runs_out_like_the_usual_one():
    clock = FakeClock()
    post = FakePost(gemini_error(429, "slow down", "7s"), interactions_ok(wav_bytes()))
    gemini(post, clock)(GREETING, "n", strict=True)
    assert len(post.calls) == 2 and 7.0 in clock.sleeps
    with pytest.raises(OutOfQuota):
        gemini(FakePost(gemini_error(429, "daily limit", "3600s")))(GREETING, "n", strict=True)


def test_prompt_wording_is_pinned_so_no_clip_is_remade_by_accident():
    import make_audio

    # Changing GEMINI_PROMPTS or ELEVEN_CUES changes every clip's fingerprint: the next run remakes all of
    # them (over 200 lines, several days of Gemini's limit). Change this pin only on purpose.
    assert make_audio.PIPELINE == "v3 gemini-3.8-flash-tts takes=2 wording=d3e10107"


# ---------------------------------------------------------------- marks the voice needs, and a dropped "t"


def test_only_the_marks_that_say_who_its_for_are_sent():
    from make_audio import voice_line

    assert voice_line("ده نورِك") == "ده نورِك"  # nourek, not nourak
    assert voice_line("إزيَّك؟") == "إزيَك؟"
    assert voice_line("وإنتَ، عامل إيه؟") == "وإنتَ، عامل إيه؟"
    assert voice_line("يسلّمِك يا سلّمي") == "يسلمِك يا سلمي"
    assert voice_line("شكراً! نوّرتي! كِتاب") == "شكرا! نورتي! كتاب"


def hiss_then(gap, rate=RATE):
    """A vowel, a "sh" (hiss), then a vowel, with this many seconds of silence before the last vowel."""
    t = lambda n: np.arange(int(n * rate)) / rate  # noqa: E731
    vowel = 0.5 * np.sin(2 * np.pi * 220 * t(0.3))
    noise = np.random.default_rng(1).normal(0, 1, int(0.15 * rate))
    hiss = np.diff(noise, prepend=0) * 0.15
    return np.concatenate([vowel, hiss, np.zeros(int(gap * rate)), vowel]).astype(np.float32)


def test_a_t_after_sh_leaves_a_gap():
    from make_audio import says_sht

    assert says_sht(hiss_then(0.07), RATE, "وحشتيني")
    assert not says_sht(hiss_then(0), RATE, "وحشتيني")
    assert says_sht(hiss_then(0), RATE, "أهلا")  # no "sht" in the line: nothing to check


def test_a_take_that_drops_the_t_is_retried():
    from make_audio import _gemini_take

    takes = [hiss_then(0), hiss_then(0.07)]
    clip = Clip("p/u1-x", "وحشتيني", "V", "F")
    wav, _, _ = _gemini_take(clip, lambda *a, **k: (takes.pop(0), RATE), "n", 2, log=quiet)
    assert takes == [] and len(wav) == len(hiss_then(0.07))


def vowel(f1, f2, rate=24000, pitch=200):
    """0.35 s of a made-up voice: a buzz at `pitch` through two resonances, which is what tells vowels apart."""
    n = int(0.35 * rate)
    y = np.zeros(n)
    y[:: rate // pitch] = 1.0
    for f, width in ((f1, 80), (f2, 120), (3400, 200)):
        r = np.exp(-np.pi * width / rate)
        a1, a2 = -2 * r * np.cos(2 * np.pi * f / rate), r * r
        out = np.zeros(n)
        for i in range(n):
            out[i] = y[i] - a1 * (out[i - 1] if i else 0) - a2 * (out[i - 2] if i > 1 else 0)
        y = out
    quiet_ = np.zeros(int(0.2 * rate))
    return np.concatenate([quiet_, 0.5 * y / np.abs(y).max(), quiet_]).astype(np.float32)


EK, AK = vowel(430, 2400), vowel(850, 1900)


def test_the_last_vowel_says_who_a_line_is_for():
    from make_audio import says_who

    assert says_who(EK, 24000, "ده نورِك") and not says_who(AK, 24000, "ده نورِك")  # nourek
    assert says_who(AK, 24000, "ده نورَك!") and not says_who(EK, 24000, "ده نورَك!")  # nourak
    assert says_who(EK, 24000, "إزيِّك؟") and not says_who(AK, 24000, "إزيِّك؟")


def test_a_line_whose_last_word_does_not_say_who_is_not_judged():
    from make_audio import says_who

    for line in ("هكلمِك تاني", "أهلا", "وإنتَ كمان", "ربنا يخليك"):
        assert says_who(AK, 24000, line) and says_who(EK, 24000, line)
    assert says_who(np.zeros(24000, dtype=np.float32), 24000, "ده نورِك")  # nothing to measure


def test_a_take_with_the_wrong_ending_is_retried_with_the_strict_request():
    from make_audio import _gemini_take

    takes, asked = [AK, EK], []

    def engine(clip, pace, strict=False, attempt=1):
        asked.append(strict)
        return takes.pop(0), 24000

    clip = Clip("p/u1-x", "كلمة وكلمة وكلمة ده نورِك", "V", "F")
    assert isinstance(_gemini_take(clip, engine, "n", 2, log=quiet), tuple)
    assert takes == [] and asked == [False, True]


def test_the_strict_request_says_who_is_spoken_to():
    from make_audio import who_style

    assert who_style("ده نورِك", 1) == ", talking to a woman"
    assert who_style("ده نورَك", 1) == ", talking to a man"
    assert who_style("وإنتَ كمان", 2) == ", talking to a man"
    assert who_style("ده نورِك", 2) == ', talking to a woman, so the last word ends in "-ek"'
    assert who_style("ده نورَك", 2) == ', talking to a man, so the last word ends in "-ak"'
    assert who_style("أهلا", 1) == ""
    assert who_style("إزيِّك؟ وإنتَ؟", 1) == ""  # both in one line: say nothing

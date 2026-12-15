"""Tests for the clip planner and generator. A fake voice stands in for VoiceTut."""
import json
from pathlib import Path

import numpy as np
import pytest
import soundfile as sf

from make_audio import SLOW, Clip, bursts, passes, plan_clips, run, stretch, trim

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
STRAY = [(0.2, 0.65), (0.98, 1.15)]


class FakeVoice:
    """Returns a stray take for the seeds in `stray_seeds`, a clean one otherwise."""

    def __init__(self, fail_times: int = 0, stray_seeds=()):
        self.calls: list[tuple[str, str, int]] = []
        self.fail_times = fail_times
        self.stray_seeds = set(stray_seeds)

    def __call__(self, text: str, voice: str, seed: int):
        self.calls.append((text, voice, seed))
        if self.fail_times > 0:
            self.fail_times -= 1
            raise RuntimeError("voice glitch")
        return tone(STRAY if seed in self.stray_seeds else CLEAN), RATE


def quiet(*_args):
    pass


def test_plan_reads_voice_fallback_and_style(content):
    assert plan_clips(content) == [
        Clip("p/u1-a", "إزيك؟", "Achernar", "el-me"),
        Clip("p/u1-b", "نوّرتي!", "Gacrux", "el-tata", "an older woman"),
        Clip("d/u1-dlg/l01", "أهلا", "Gacrux", "el-tata", "an older woman"),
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
    assert {c[2] for c in voice.calls} == {1}  # one clean natural take per clip; slow is made from it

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
    assert len(report.failed) == 3  # one line per clip; neither speed is written
    assert any(f.startswith("p/u1-a:") for f in report.failed)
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


def test_voicetut_keeps_our_vowel_marks_and_asks_for_an_exact_length():
    from make_audio import MARGIN, NATURAL, voicetut_synth

    tts = FakeTTS()
    seeds = []
    synth = voicetut_synth(tts, estimate=lambda text, voice: 0.4, seed=seeds.append)
    wav, rate = synth("اهلا! إزيِّك؟", "Yasmin", 2)
    assert rate == 24000
    text, kwargs = tts.calls[0]
    assert text == "أَهْلًا! إزيِّك؟"  # kasra kept: "to a woman" must not become "to a man"
    assert kwargs == {"speaker": "Yasmin", "normalize": False, "duration": pytest.approx(0.4 * NATURAL + MARGIN)}
    assert seeds == [2]


def test_one_clean_burst_passes():
    segs = bursts(tone(CLEAN), RATE)
    assert len(segs) == 1
    assert passes(segs, words=1)


def test_stray_burst_fails_for_one_word_and_for_many():
    segs = bursts(tone(STRAY), RATE)
    assert len(segs) == 2
    assert not passes(segs, words=1)
    assert not passes(segs, words=3)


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


def test_stretch_keeps_pitch_and_lengthens():
    wav = tone([(0.0, 1.0)], length=1.0)
    out = stretch(wav, RATE, SLOW)
    assert len(out) / RATE == pytest.approx(1 / SLOW, rel=0.05)
    spectrum = np.abs(np.fft.rfft(out[RATE // 4 : RATE // 4 + RATE // 2]))
    peak = np.argmax(spectrum) * RATE / (RATE // 2)
    assert peak == pytest.approx(220, rel=0.02)


def test_takes_retry_until_clean(content, tmp_path):
    out = tmp_path / "audio"
    voice = FakeVoice(stray_seeds={1})
    report = run(content, out, voice, log=quiet)
    assert report.weak == []
    assert {c[2] for c in voice.calls} == {1, 2}
    natural, rate = sf.read(out / "p" / "u1-a.n.mp3")
    assert len(natural) / rate < 0.9  # the clean seed-2 take, trimmed; the stray take was 1.4 s


def test_all_takes_fail_ships_the_cleanest_and_reports_it(content, tmp_path):
    out = tmp_path / "audio"
    report = run(content, out, FakeVoice(stray_seeds={1, 2, 3}), log=quiet)
    assert sorted(report.weak) == ["d/u1-dlg/l01", "p/u1-a", "p/u1-b"]
    assert (out / "p" / "u1-a.n.mp3").exists() and (out / "p" / "u1-a.s.mp3").exists()


def test_slow_file_is_the_stretched_natural_take(content, tmp_path):
    out = tmp_path / "audio"
    run(content, out, FakeVoice(), log=quiet)
    natural, rate = sf.read(out / "p" / "u1-a.n.mp3")
    slow, _ = sf.read(out / "p" / "u1-a.s.mp3")
    assert len(slow) / len(natural) == pytest.approx(1 / SLOW, rel=0.08)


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
    assert not fits([(0.2, 0.65), (0.98, 1.15)], "إزيك؟", "n")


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
    assert spoken(post.calls[0]) == GEMINI_PROMPTS["n"] + " إزيك؟"  # vowel marks removed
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
    assert spoken(post.calls[0]) == GEMINI_PROMPTS["s"].rstrip(":") + ". Sound like a seven-year-old girl: إزيك؟"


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
    assert clock.sleeps == [pytest.approx(20.5)]


def test_gemini_error_never_contains_the_key():
    with pytest.raises(RuntimeError) as e:
        gemini(FakePost(gemini_error(500, "boom")))(GREETING, "n")
    assert "Gemini HTTP 500: boom" in str(e.value) and KEY not in str(e.value)

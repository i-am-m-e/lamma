# Audio report

Made by `scripts/make_audio.py` (v3 gemini-3.8-flash-tts takes=2 wording=d3e10107).

Gemini records every line twice, natural and slow. A line goes to ElevenLabs when Gemini refuses it,
when two takes fail the checks, or when Gemini's daily cap is reached (Gemini tries those two again later);
ElevenLabs then records both clips, the slow one at 0.7x, with an Egyptian-accent cue. Please listen
to these lines in Settings → Content check.

## Lines made by ElevenLabs

- `d/u3-dlg/l03` (ElevenLabs, for now: Gemini's takes failed the checks): الساعة عشرة ونص. الغدا الساعة اتنين.
- `d/u3-dlg/l07` (ElevenLabs, for now: Gemini's takes failed the checks): لأ، ده رخيص! هناخد اتنين كيلو.
- `d/u6-dlg/l10` (ElevenLabs, for now: Gemini's takes failed the checks): أنا شفتها امبارح. كانت كويسة الحمد لله.
- `p/u3-es-sabt` (ElevenLabs, for now: Gemini's takes failed the checks): السبت
- `p/u3-et-talat` (ElevenLabs, for now: Gemini's takes failed the checks): التلات
- `p/u3-talata` (ElevenLabs, for now: Gemini's takes failed the checks): تلاتة
- `p/u9-mabrook` (ElevenLabs, for now: Gemini's takes failed the checks): مبروك!

## Gemini stopped early

Gemini: Rate limit exceeded for model gemini-3.8-flash-tts (limit: 100 requests per day on Tier 1). Please retry in 23h38m44s or upgrade your tier at https://aistudio.google.com/rate-limit.. Run the same command again later: it carries on.

## ElevenLabs characters

0 used this run; 691 left this month.

## Not checked

- Whether each word is the right word. That needs a speech recognizer (for example Whisper), a large
  download that waits for the owner's OK.
- Vowel marks are removed before Gemini sees a line (they trip its filter), so a word whose marks say
  who is addressed (إزيِّك to a woman, إزيَّك to a man) may be read the other way. Listen for those.

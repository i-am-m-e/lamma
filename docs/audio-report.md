# Audio report

Made by `scripts/make_audio.py` (v3 gemini-3.8-flash-tts takes=2 wording=d3e10107).

Gemini records every line twice, natural and slow. A line goes to ElevenLabs when Gemini refuses it,
when two takes fail the checks, or when Gemini's daily cap is reached (Gemini tries those two again later);
ElevenLabs then records both clips, the slow one at 0.7x, with an Egyptian-accent cue. Please listen
to these lines in Settings → Content check.

## Lines made by ElevenLabs

- `d/u2-dlg/l07` (ElevenLabs, for now: Gemini's takes failed the checks): دينا. سلمى الصغيرة.
- `p/u1-allah-ysallemko` (ElevenLabs, for now: Gemini's takes failed the checks): الله يسلّمكو
- `p/u1-ba3d-eznak` (ElevenLabs, for now: Gemini's takes failed the checks): بعد إذنَك
- `p/u1-ba3d-eznek` (ElevenLabs, for now: Gemini's takes failed the checks): بعد إذنِك
- `p/u1-ezzayak` (ElevenLabs, for now: Gemini's takes failed the checks): إزيَّك؟
- `p/u1-ezzayek` (ElevenLabs, for now: Gemini's takes failed the checks): إزيِّك؟
- `p/u1-ma3a-salama` (ElevenLabs, for now: Gemini's takes failed the checks): مع السلامة
- `p/u1-w-enti-men-ahlo` (ElevenLabs, for now: Gemini's takes failed the checks): وإنتي من أهله
- `p/u1-yewsal` (ElevenLabs, for now: Gemini's takes failed the checks): يوصل
- `p/u2-3ammo` (ElevenLabs, for now: Gemini's takes failed the checks): عمو
- `p/u2-7elw` (ElevenLabs, for now: Gemini's takes failed the checks): حلو
- `p/u2-7elwa` (ElevenLabs, for now: Gemini's takes failed the checks): حلوة
- `p/u2-akhooki` (ElevenLabs, for now: Gemini's takes failed the checks): أخوكي
- `p/u2-baba` (ElevenLabs, for now: Gemini's takes failed the checks): بابا
- `p/u2-bint-khalti` (ElevenLabs, for now: Gemini's takes failed the checks): بنت خالتي
- `p/u2-da-hany-akhooh` (ElevenLabs, for now: Gemini's takes failed the checks): ده هاني أخوه
- `p/u2-gedo` (ElevenLabs, for now: Gemini's takes failed the checks): جدو
- `p/u2-ibn-khalti` (ElevenLabs, for now: Gemini's takes failed the checks): ابن خالتي
- `p/u2-ismaha-eh` (ElevenLabs, for now: Gemini's takes failed the checks): اسمها إيه؟
- `p/u2-kbira` (ElevenLabs, for now: Gemini's takes failed the checks): كبيرة
- `p/u2-khalto` (ElevenLabs, for now: Gemini's takes failed the checks): خالتو
- `p/u2-mama` (ElevenLabs, for now: Gemini's takes failed the checks): ماما
- `p/u2-meen-da` (ElevenLabs, for now: Gemini's takes failed the checks): مين ده؟
- `p/u2-meen-di` (ElevenLabs, for now: Gemini's takes failed the checks): مين دي؟
- `p/u2-meen-dol` (ElevenLabs, for now: Gemini's takes failed the checks): مين دول؟
- `p/u2-mrat-akhuya` (ElevenLabs, for now: Gemini's takes failed the checks): مرات أخويا
- `p/u2-ommak` (ElevenLabs, for now: Gemini's takes failed the checks): أمَّك
- `p/u2-ommek` (ElevenLabs, for now: Gemini's takes failed the checks): أمِّك
- `p/u2-ommi` (ElevenLabs, for now: Gemini's takes failed the checks): أمي
- `p/u2-ommoko` (ElevenLabs, for now: Gemini's takes failed the checks): أمكو
- `p/u2-shabah-tata` (ElevenLabs, for now: Gemini's takes failed the checks): شبه تاتا
- `p/u2-soghayara` (ElevenLabs, for now: Gemini's takes failed the checks): صغيرة
- `p/u2-teta` (ElevenLabs, for now: Gemini's takes failed the checks): تيتة

## Gemini stopped early

Gemini's limit of 100 requests a day is used up; it resets in about 23.7 hours. Run the same command again later: it carries on.

## ElevenLabs characters

0 used this run; 3447 left this month.

## Not checked

- Whether each word is the right word. That needs a speech recognizer (for example Whisper), a large
  download that waits for the owner's OK.
- Vowel marks are removed before Gemini sees a line (they trip its filter), so a word whose marks say
  who is addressed (إزيِّك to a woman, إزيَّك to a man) may be read the other way. Listen for those.

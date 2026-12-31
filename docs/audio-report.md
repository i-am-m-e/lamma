# Audio report

Made by `scripts/make_audio.py` (v3 gemini-3.8-flash-tts takes=2 wording=d3e10107).

Gemini records every line twice, natural and slow. A line it can't make waits for another night.
ElevenLabs is off; any lines it made earlier are listed until Gemini has remade them.

## Lines made by ElevenLabs

None: Gemini made every line.

## Waiting for a later run (old audio kept)

- `d/u12-dlg/l13`: لأ يا حبيبتي، سيبيها! إنتي ضيفة!
- `k/salt-tea`: يا لهوي! ملح في الشاي؟!
- `k/smell`: ريحتها تجنن!
- `k/neighbours`: الجيران شموا الريحة!
- `k/better`: إنتي أشطر مني!

## Gemini stopped early

Gemini: Rate limit exceeded for model gemini-3.8-flash-tts (limit: 100 requests per day on Tier 1). Please retry in 23h40m31s or upgrade your tier at https://aistudio.google.com/rate-limit.. Run the same command again later: it carries on.

## Not checked

- Whether each word is the right word. That needs a speech recognizer (for example Whisper), a large
  download that waits for the owner's OK.
- Vowel marks are removed before Gemini sees a line (they trip its filter), so a word whose marks say
  who is addressed (إزيِّك to a woman, إزيَّك to a man) may be read the other way. Listen for those.

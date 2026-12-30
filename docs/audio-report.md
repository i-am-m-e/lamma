# Audio report

Made by `scripts/make_audio.py` (v3 gemini-3.8-flash-tts takes=2 wording=d3e10107).

Gemini records every line twice, natural and slow. A line it can't make waits for another night.
ElevenLabs is off; any lines it made earlier are listed until Gemini has remade them.

## Lines made by ElevenLabs

None: Gemini made every line.

## Waiting for a later run (old audio kept)

- `p/u12-haghsel-el-mawa3een`: هغسل المواعين
- `p/u12-seebeeha`: سيبيها!
- `d/u12-dlg/l01`: تعالي يا حبيبتي! النهارده هنعمل ملوخية.
- `d/u12-dlg/l02`: الله! ممكن أساعدِك يا تاتا؟
- `d/u12-dlg/l03`: يا ريت! قطعي التوم.
- `d/u12-dlg/l04`: حاضر. فين السكينة؟
- `d/u12-dlg/l05`: في الدرج. خلي بالِك!
- `d/u12-dlg/l06`: الملوخية بتتعمل إزاي؟ علميني!
- `d/u12-dlg/l07`: سهلة! شوربة وتوم وكزبرة. وحطي ملح، شوية بس.
- `d/u12-dlg/l08`: كفاية كده؟
- `d/u12-dlg/l09`: أيوه، تمام. دوقي!
- `d/u12-dlg/l10`: طعمها حلو أوي! بس ناقصة ملح.
- `d/u12-dlg/l11`: شاطرة! يلا نجهز السفرة.
- `d/u12-dlg/l12`: حاضر! وأنا هغسل المواعين.
- `d/u12-dlg/l13`: لأ يا حبيبتي، سيبيها! إنتي ضيفة!

## Gemini stopped early

Gemini: Rate limit exceeded for model gemini-3.8-flash-tts (limit: 100 requests per day on Tier 1). Please retry in 23h39m27s or upgrade your tier at https://aistudio.google.com/rate-limit.. Run the same command again later: it carries on.

## Not checked

- Whether each word is the right word. That needs a speech recognizer (for example Whisper), a large
  download that waits for the owner's OK.
- Vowel marks are removed before Gemini sees a line (they trip its filter), so a word whose marks say
  who is addressed (إزيِّك to a woman, إزيَّك to a man) may be read the other way. Listen for those.

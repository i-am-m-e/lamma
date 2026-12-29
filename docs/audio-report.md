# Audio report

Made by `scripts/make_audio.py` (v3 gemini-3.8-flash-tts takes=2 wording=d3e10107).

Gemini records every line twice, natural and slow. A line it can't make waits for another night.
ElevenLabs is off; any lines it made earlier are listed until Gemini has remade them.

## Lines made by ElevenLabs

- `d/u3-dlg/l07` (ElevenLabs, for now: Gemini's takes failed the checks): لأ، ده رخيص! هناخد اتنين كيلو.

## Waiting for a later run (old audio kept)

- `p/u11-fi-akher-esh-share3`: في آخر الشارع
- `p/u11-3ala-ganb`: على جنب، لو سمحت
- `d/u11-dlg/l02`: معلش يا كريم، أنا تهت!
- `d/u11-dlg/l03`: ولا يهمِك. شايفة إيه قدامِك؟
- `d/u11-dlg/l04`: شايفة صيدلية، جنب البنك.
- `d/u11-dlg/l05`: تمام! امشي على طول، وبعدين ادخلي يمين.
- `d/u11-dlg/l06`: يمين؟ ماشي. قريب من هنا؟
- `d/u11-dlg/l07`: أيوه، خمس دقايق. البيت في آخر الشارع.
- `d/u11-dlg/l08`: ابعتلي اللوكيشن، لو سمحت.
- `d/u11-dlg/l09`: حاضر، بعته!
- `d/u11-dlg/l10`: شكرا يا كريم! وصلت، أنا تحت!
- `d/u11-dlg/l11`: اطلعي، الأكل جاهز!
- `d/u11-dlg/l12`: حاضر، طالعة!
- `p/u12-momken-asa3dek`: ممكن أساعدِك؟
- `p/u12-momken-asa3dak`: ممكن أساعدَك؟
- `p/u12-ya-reit`: يا ريت!
- `p/u12-a3mel-eh`: أعمل إيه؟
- `p/u12-2atta3i-et-tamatem`: قطعي الطماطم
- `p/u12-2atta3-et-tamatem`: قطع الطماطم
- `p/u12-fein-es-sekkeena`: فين السكينة؟
- `p/u12-fed-dorg`: في الدرج
- `p/u12-hati-el-7alla`: هاتي الحلة
- `p/u12-hat-el-7alla`: هات الحلة
- `p/u12-el-mal7-kheles`: الملح خلص
- `p/u12-betet3emel-ezzay`: بتتعمل إزاي؟
- `p/u12-feeha-eh`: فيها إيه؟
- `p/u12-basal-w-toom`: بصل وتوم
- `p/u12-3allemeeni`: علميني!
- `p/u12-3allemni`: علمني!
- `p/u12-7otti-mal7`: حطي ملح
- `p/u12-7ott-mal7`: حط ملح
- `p/u12-shwayya-kaman`: شوية كمان
- `p/u12-kefaya-keda`: كفاية كده
- `p/u12-el-7alla-sokhna`: الحلة سخنة!
- `p/u12-doo2i`: دوقي!
- `p/u12-doo2`: دوق!
- `p/u12-ta3maha-7elw-awi`: طعمها حلو أوي
- `p/u12-na2sa-mal7`: ناقصة ملح
- `p/u12-estawet`: استوت؟
- `p/u12-lessa-shwayya`: لسه شوية
- `p/u12-negahhez-es-sofra`: نجهز السفرة؟
- `p/u12-ana-elli-3amaltaha`: أنا اللي عملتها!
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

Gemini's limit of 100 requests a day is used up; it resets in about 23.6 hours. Run the same command again later: it carries on.

## Not checked

- Whether each word is the right word. That needs a speech recognizer (for example Whisper), a large
  download that waits for the owner's OK.
- Vowel marks are removed before Gemini sees a line (they trip its filter), so a word whose marks say
  who is addressed (إزيِّك to a woman, إزيَّك to a man) may be read the other way. Listen for those.

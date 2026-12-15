# Lamma — design

*Lamma (لمّة): the Egyptian word for when the family all gets together.*

Date: 2026-12-14 · Status: draft for approval

> **Privacy rule for this repository:** it is public. No real names of the learner or the family,
> and no hometown, go in any file, clip or commit. The app uses a made-up family whose
> relationships mirror the real one.

## 1. Intent

Lamma is a free, personal app that teaches one learner Egyptian Arabic so she can hold real
conversations with her partner's Egyptian family. It is for her alone, not the public, and not
for sale.

**The made-up cast** (relationships mirror the real family):

| Character | Relationship to her partner | The learner calls them |
|---|---|---|
| Tata | his mom (the main person she'll talk to) | Tata |
| Samia | his maternal aunt | Khalto Samia |
| Dina, Salma (women), Karim (man) | his cousins | by name |
| Hany | his brother | Hany |
| Mai | Hany's wife | Mai |
| Farida, Youssef | his niece and nephew (children) | by name |

The learner's own name is never spoken in audio or written in content. Characters address her
warmly without a name ("ya habibti", "nawwarti"). The app can greet her by a name she types in
Settings, which is stored only on her phone.

**Why build it instead of using Masri Lingo or Duolingo:** generic apps teach tourist
situations and often default to masculine forms. The learner needs family conversation: the
greeting round, the dinner table, the kids, phone calls with Tata, blessings and their replies.
She needs to address men, women and groups correctly and speak about herself in the feminine.
It also has to be free and run on her iPhone.

**Where she is now:** she knows the basics (her name, "how much", counting 1–10). She reads
Arabic script slowly and is getting more comfortable.

## 2. Goals

1. She can follow and take part in everyday family conversation: greetings, food, family news,
   plans, feelings, blessings, the kids, and phone calls.
2. Every Arabic word, phrase and dialogue line has natural Egyptian audio, with a slower replay.
3. She learns each form of address (to a man, to a woman, to a group). She also learns her own
   feminine forms ("ana mabsoota", "ta'bana").
4. Short daily sessions of about 5 minutes that she wants to come back to.
5. It works on her iPhone from the home screen, offline, with no account. Hosting is free.

## 3. Non-goals

- Formal or written Arabic (MSA), handwriting, or teaching the alphabet from zero.
- Accounts, multiple learners, or syncing between devices. Instead she can export and import a
  backup file.
- An App Store app.
- Local features of the family's hometown. The app teaches standard Egyptian (Cairo-style), and
  individual words get swapped when the family says them differently.
- Pronunciation scored automatically by speech recognition.
- Push notifications. On iPhone these need a server, so we leave them out.

## 4. Anti-goals: failure even if it "works"

- Copying Masri Lingo's or Duolingo's name, characters, art, look or lesson content. We borrow
  proven *mechanics* only (section 7.6).
- Punishing mechanics: no "hearts" or "lives" that lock her out after mistakes.
- Teaching wrong Egyptian with confidence. All content is checked by her partner before she sees
  it, and anything can be flagged.
- Masculine-by-default language that teaches her to talk about herself as a man.
- Clutter: no ads, no leaderboards, no nagging.
- Real names or other identifying details in this public repository.

## 5. Constraints

- **Free:** GitHub Pages hosting on the partner's GitHub account. On the free plan, Pages needs a
  public repository, so everything in it is public. Hence the privacy rule at the top.
- **iPhone:** the app is a home-screen web app ("Add to Home Screen" in Safari). It must work
  offline after the first load. Progress lives on the phone in browser storage. WebKit does not
  apply its 7-day storage clearing to home-screen apps, but export/import is the safety net.
- **Audio is generated ahead of time on the Mac**, never on the phone:
  - It uses VoiceTut-TTS (`mohammedaly22/VoiceTut-TTS`, Apache-2.0), already installed in
    `~/.virtualenvs/voicetut`, with the model in the Hugging Face cache.
  - It takes about 5 seconds per clip on the Mac's GPU (MPS).
  - The clips are stored as MP3 in the repo.
  - VoiceTut runs only during build. The phone never runs a model.
- **Voice quality:** her partner judged VoiceTut "good". Slower clips sound a bit better, and a
  few words sound "a smidge off", which is acceptable for now. So:
  - Each item needs an optional "spelling for the voice" that differs from what she sees.
  - A way to flag clips that sound off.
- **Content is written by Claude and checked by her partner**, who knows how the family talks.
  The app must make that checking easy (section 7.8).
- **No Xcode / Apple developer account.** This is not a native app.

## 6. Approaches considered

### Platform
| Option | Trade-off | Decision |
|---|---|---|
| **Web app on GitHub Pages** | Free, home-screen icon, offline, works in any browser. Public repo on the free plan. | **Chosen** |
| Native iPhone app built in Xcode | Needs Apple's $99/year program for TestFlight. Otherwise it needs a cable install that expires every 7 days. Xcode isn't installed. | Rejected |
| Private repo on another free host (Cloudflare Pages / Netlify) | Keeps code private, but needs a new account. | Not chosen. Made-up names solve privacy instead. |
| Reuse the open-source "MASRI" app (github.com/inigoalda/MASRI) | Built around a commercial textbook. It has no license, and it bundles the publisher's CD audio, so we can't legitimately reuse it. | Rejected (we only borrowed its idea of pre-generating audio) |

### Audio
| Option | Trade-off | Decision |
|---|---|---|
| Microsoft Edge Egyptian voices (Salma, Shakir) | Free and easy. Tested: sounded "completely off". | Rejected |
| **VoiceTut-TTS, run locally** | Free and open-source, trained on Egyptian speech, 19 voices. About a 3 GB setup, done once. Tested: "good, slower is better". | **Chosen** |
| ElevenLabs Egyptian voice | Probably the most natural. Needs an account and maybe about $5 for one month. | Fallback if VoiceTut disappoints |
| Real recordings | No free library of everyday Egyptian phrases exists. Her partner doesn't want to record. | Rejected |

## 7. The design

### 7.1 Screens she sees

```
┌───────────────────────────┐
│ لمّة  Lamma         🍵 12   │  ← tea glass fills toward today's goal; 12-day streak
│                           │
│ [ Continue: Unit 2 · 3 ]  │  ← next suggested lesson
│ [ Review · 14 due     ]   │  ← spaced review of things she's learned
│ [ Listen mode         ]   │  ← hands-free audio practice
│                           │
│ 1 The greeting round  ✓✓✓○ │
│ 2 The family          ✓✓○○ │
│ 3 Numbers past 10     ○○○○ │
│ …                          │
│ [Phrasebook] [Stats] [⚙︎]   │
└───────────────────────────┘
```

- **Home:** the screen sketched above.
- **Units:** all units are open from the start, with the suggested next lesson highlighted. She
  already has basics, so she can jump to what she needs before a visit.
- **Lesson** (about 5 minutes): a few "new phrase" cards, then 8–12 practice questions, then a
  short summary (what she learned, mistakes saved for review, tea-glass progress).
- **Unit dialogue:** each unit ends with a chat-bubble conversation with the family (section 7.4).
- **Phrasebook:** a searchable list of everything she has learned, with audio. It filters by
  unit, by who you'd say it to, and by "starred". It's for a quick lookup at the dinner table.
- **Stats:** streak, calendar of days practised, phrases learned, review accuracy.
- **Settings:**
  - Her name, for on-screen greetings only and stored on the phone
  - Latin-letter helper: always / tap to show / off
  - Default audio speed: natural / slower
  - Sound effects
  - Speaking practice on/off
  - Export or import progress
  - Content check (section 7.8)
  - Reset

### 7.2 How Arabic is shown

- Arabic script leads, large. Underneath is the **Latin-letter helper** in the Franco-Arabic
  style Egyptians use when texting (3 = ع, 7 = ح, 2 = ء; kh, gh, sh). Then comes the English.
- **Tap any Arabic word** to see its meaning and helper spelling.
- Every phrase card shows **who it's for**: "to a woman / to a man / to a group", or "you about
  yourself". Where a phrase has several forms, the card shows them all side by side. For example:
  - ezzayek (to a woman)
  - ezzayak (to a man)
  - ezzayoko (to a group)
- Each clip has a **play** button and a **slow** button. Play uses the default speed from
  settings.

### 7.3 Units

Each unit has 4–5 lessons and ends with a family dialogue. Unit 1 starts above her current basics
and reuses them.

1. **The greeting round:** the long back-and-forth on arrival (ezzayek / ezzayak / ezzayoko,
   wahashtini, nawwarti, el-hamdulillah), and leaving.
2. **The family:** words for relatives and what to call each family member. "My / your / her"
   endings, and asking after people.
3. **Numbers past 10:** ages, prices, telling time, days, "today / tomorrow / yesterday".
4. **At the table:** etfaddali, kolli!, saying "I'm full" so it sticks, teslam idek, food words.
5. **Talking with the kids:** easy commands (ta'ala / ta'ali / ta'alu, yalla), praise, simple
   questions. Drills the forms for a boy, a girl, and both kids.
6. **What did you do?:** past tense for telling and asking about your day.
7. **Plans:** future with ha-, inshallah, making plans.
8. **Feelings and opinions:** mabsoota / ta'bana, "I liked it", "what do you think?"
9. **Blessings and their replies:** mabrook, alf salama, Ramadan and Eid wishes. Always both halves.
10. **Phone and video calls with Tata:** "can you hear me?", sending and passing on regards.

Grammar threads run through every unit: the three forms of "you", present tense with b-, the
negative ma-…-sh, and question words (eh, fein, emta, leh, ezzay, meen, kam).

**Rough size:** about 300–400 phrases and words, plus about 10 dialogues of 10–14 lines each.

### 7.4 Family dialogues

- They are styled as a chat, with one voice per person. Each line can be played, and each word
  tapped for its meaning.
- Then 3–4 quick comprehension questions.
- Then **"Your turn"**: the dialogue replays, and at her lines she picks her reply from 3 options.
- The scenes are light and everyday, for example: Tata welcomes her, Khalto Samia asks about
  plans, Farida and Youssef want to play, a video call with Tata. They don't invent sensitive
  personal facts.

**Voice casting.** This is the builder's call, adjusted after her partner listens:
- The learner: a clear female voice (e.g. Yasmin).
- Tata: a warm, older-sounding female voice (e.g. Hanan).
- Khalto Samia, Mai, Dina, Salma: other female voices.
- Hany and Karim: two different male voices.
- Farida and Youssef: VoiceTut has no child voices. Use the lightest-sounding female and male
  adult voices.

### 7.5 Practice question types

1. **Listen → meaning:** hear Arabic, pick the English (4 choices).
2. **Read → meaning:** see Arabic, pick the English.
3. **Meaning → Arabic:** see English, pick the Arabic (practises reading).
4. **Who are you talking to?** For example: "You're greeting Khalto Samia / Hany / Farida and
   Youssef", and she picks the right form. This is Lamma's signature practice.
5. **Match pairs:** 5 Arabic ↔ English pairs. Tapping an Arabic word plays it.
6. **Build the sentence:** English prompt, then tap Arabic word tiles in order (right-to-left).
7. **Fill the gap:** a real sentence with one word missing, pick the word.
8. **Listen and build:** audio only, then build what she heard from tiles. No Arabic keyboard is
   needed.
9. **Say it** (speaking practice):
   - The model clip plays. She taps record and says it, then hears herself right after the model.
   - She rates herself: "nailed it / close / not yet". Nothing is scored automatically, and
     nothing is saved or sent anywhere.
   - Can be turned off.
10. **Your reply:** a family member says a line (audio + text), and she picks the best reply.

**Answer rules:**
- A wrong answer shows the right one with its audio.
- The question comes back at the end of the same lesson and also goes into review.
- Lessons never lock her out.

### 7.6 Ideas borrowed from other apps (mechanics only)

| Idea | From | In Lamma |
|---|---|---|
| Bite-size lessons with mixed question types | Duolingo, Masri Lingo | Lessons and questions (7.5) |
| Missed items come back at the end of the lesson | Duolingo | Answer rules (7.5) |
| Streak + daily goal, with forgiveness | Duolingo | Tea glass fills toward the goal. One free "skip day" per week keeps the streak alive. |
| Stories with comprehension checks | Duolingo Stories, Masri Lingo | Family dialogues (7.4) |
| Pronunciation practice | Masri Lingo | "Say it" record-and-compare (7.5 #9) |
| Spaced repetition | Anki, Memrise | Review (7.7) |
| Hands-free "how would you say…?" drills | Pimsleur | **Listen mode**: an English prompt plays, then a pause for her to answer out loud, then the Arabic twice. It draws only from phrases she has learned and works with the screen on. Good for the car or cooking. |
| Sentences in context, not isolated words | Clozemaster | "Fill the gap" (7.5 #7) |
| Tap a word for its meaning | LingQ | Everywhere (7.2) |
| Starred phrases | Various | Phrasebook stars, a "for this visit" list |

Deliberately left out: hearts/lives, leaderboards, gems or shops, ads, push notifications.

### 7.7 Review (spaced repetition)

- Each phrase she has met gets a review schedule, using a simple SM-2-style system or Leitner
  boxes.
- Right answers push its next review further out; wrong answers bring it back soon.
- "Review" shows how many are due and runs a lesson-style session from them, mixing question
  types.

### 7.8 Content check and flags (for her partner)

- A **Content check** screen in Settings lists every unit's phrases and dialogue lines. Each has
  play and slow buttons and two flags: **"Arabic is wrong"** and **"sounds off"**, plus an
  optional note.
- **"Copy my notes"** puts all flags and notes on the clipboard as text, to paste back to Claude
  for fixes.
- She can also flag "sounds off" from any phrase card.
- Fixes go into the content files. Then only the changed clips are re-made and the app is
  republished.

### 7.9 Content data (what the builder must store per item)

**Per phrase:**
- a unique id; unit and lesson
- Arabic as displayed; Latin helper; English
- optional usage or culture note
- who it's for: to a man / to a woman / to a group / the learner herself / any
- links to its other forms (the masculine, feminine and plural versions of the same phrase)
- an optional **"spelling for the voice"** used instead of the displayed Arabic when making audio
- which voice says it
- the names of its audio files: natural speed and slow

**Per dialogue:**
- id, unit, title, and its lines; each line has the speaker, Arabic, helper, English and audio
- comprehension questions
- "your turn" options for her lines

Content lives as plain data files in the repo, readable without code knowledge. Automated checks
make sure:
- every item has Arabic, helper, English and both audio files
- every "forms" link points both ways
- every dialogue speaker has a voice

### 7.10 Audio pipeline (on the Mac)

- A script reads the content files and makes each clip with VoiceTut.
- Each phrase gets **two clips**: natural (speed about 0.9, since slower sounded better) and slow
  (about 0.7). The exact speeds are the builder's call after listening.
- Clips are saved as MP3. iPhone Safari plays MP3 everywhere, and the `soundfile` library can
  write MP3 without ffmpeg.
- A manifest records each clip's text + voice + speed. Re-running only makes clips that are new
  or changed.
- A failed clip is retried and then reported, never silently skipped.
- Expected size: about 1,000–1,400 clips, roughly 20–40 MB, about 1.5–2 hours to generate.
- **English prompts in Listen mode** use the iPhone's own English voice at runtime (free, offline).

### 7.11 Release in stages

1. **First release:**
   - the app shell, Units 1–2 with dialogues and audio, the core question types (1–6, 10),
     review, progress, and the content check
   - live on GitHub Pages
   - her partner checks Units 1–2 in the live app (Content check), the fixes go in, and only then
     does she get the link
2. **Second release:** Units 3–10, the remaining question types (7–9), Listen mode,
   Phrasebook, Stats.
   - Her partner asked about a **pronunciation check**. "Say it" gets a best-effort check
     through the iPhone's built-in speech recognition (Web Speech API): it transcribes what she
     says and compares it leniently with the phrase, showing "sounded right" or "try again".
     It never blocks her, and record-and-compare stays as the fallback.
   - First, a short test on her actual phone, because two things are unconfirmed: whether
     recognition works in the home-screen app, and how well it hears Egyptian (it's tuned to
     standard Arabic).
   - Egyptian-specific recognizers need a server, so they're out of scope.
3. **Ongoing:** fixes from flags and notes, and new phrases on request.

### 7.12 Learning science and the game layer

Her partner asked for the app to follow evidence-based learning methods and to be gamified like
Duolingo.

**Learning principles, and where each shows up:**

| Principle | In Lamma |
|---|---|
| **Retrieval practice** (recalling beats re-reading) | Lessons are mostly questions. The new-phrase cards are a short warm-up. |
| **Spacing** (reviews spread over growing gaps) | Review (7.7) |
| **Interleaving** (mixing old and new) | Each lesson mixes in up to 2 phrases learned earlier, and question types are shuffled. |
| **Production over recognition** (the generation effect) | Build the sentence, Your reply, Your turn |
| **Immediate, explanatory feedback** | A wrong answer shows the right one, plays it, and shows the phrase's usage note. |
| **Sound + text together** (dual coding) | Every phrase has audio and script together. |
| **Understandable input in context** | Family dialogues |
| **Shadowing** (repeat right after a model speaker) | "Say it" (release 2) |

**The game layer (Duolingo-style, original look):**

- **XP:**
  - a lesson earns 20 XP
  - **+5** for a perfect lesson (no mistakes)
  - **+2** for each 5-in-a-row run reached in a lesson
  - a review session earns 10 XP, a dialogue 15 XP
- **Daily goal and streak:** the tea glass fills at 20 XP. The streak counts days the goal was
  met, with one free skip day per week.
- **In-lesson run counter:** "5 in a row!" shows during a lesson, with a short sound for right
  and wrong answers.
- **Levels:** total XP moves her up through levels with family-themed titles. Examples:
  - ضيفة (Guest)
  - ضيفة عزيزة (Dear guest)
  - من العيلة (One of the family)

  Home shows the level and a bar to the next one.
- **Unit stars (0–3):**
  - ★ all lessons done
  - ★★ the dialogue done too
  - ★★★ every phrase in the unit has been remembered over spaced reviews (review box 3 or
    higher)
- **Lesson-complete celebration:** XP counts up with the bonuses broken out, plus accuracy and
  best run.
- **Achievements** (badges like "first week", "all greetings mastered") come in release 2.

## 8. Decided by her partner (do not change without asking)

- Name: **Lamma**.
- Web app on **GitHub Pages**, added to the iPhone home screen. Not an Xcode app.
- Audio by **VoiceTut**, slower speeds preferred. No recording by the family.
- Teach **all forms of address**, not only feminine, plus her own feminine forms.
- **Made-up names** for the family in the public app; the relationships stay real (section 1).
  His mom is "Tata", and the aunt is his **maternal** aunt (Khalto).
- Use ideas from Masri Lingo, Duolingo and similar apps. Base it on evidence-based learning methods, and make it gamified (7.12).

## 9. Claude's calls (her partner can overrule)

- The made-up names themselves (section 1).
- Keeping "Tata", since it's a common family nickname rather than a name.
- All units open from the start, rather than unlocking in order.
- Latin helper in **Franco-Arabic texting style** (3, 7, 2) rather than academic spelling.
- Adult voices standing in for the children.
- "Say it" uses the microphone for self-comparison only. It's never stored and can be switched
  off.
- Tea glass as the daily-goal symbol, and one free skip day per week.
- Two pre-made speeds per clip, rather than slowing playback on the phone.
- Release in stages, with Units 1–2 first.

## 10. Left to the builder

- Front-end tools and code structure. It must be a static site that builds to plain files for
  GitHub Pages, with offline support and an installable web-app manifest.
- The exact review algorithm and its intervals.
- Visual design (original, warm, readable Arabic font, light and dark modes), icon and sounds.
- Exact lesson-by-lesson phrase lists within the unit topics above.
- Exact voice casting and speeds, adjusted after listening.
- The deploy setup (for example a GitHub Actions workflow to Pages).

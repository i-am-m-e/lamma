# Spelling practice

**Why:** some people can speak Masri but struggle to spell it. The hard parts are letters that sound alike,
long vowels, and reading the messages in family group chats, which are written in Masri without accents.

## What it does

`#/spelling`, linked from the Lessons page, open from the start. Three practices, 10 questions a round, using the
phrases already recorded:

1. **Which letter?** Hear a phrase; one of its words has a letter missing; choose between two that sound alike:
   س/ص, ت/ط, د/ض, ه/ح, ق/أ (ق is said as a catch in the throat in Egyptian, like أ).
2. **Long or short?** Hear a phrase; choose between two spellings of one word. The words are in
   `content/spelling.yaml`, picked by hand.
3. **Family messages.** Reading the way people text: no accents, no hamzas (اشوفك), ه for ة. Half: a family
   member's line from a chat, with no sound and no English letters, and four meanings to choose from. Half: a line
   she sends that is spelled the same to a woman and a man, the name of who gets it, and which way it is said.

- The English letters stay hidden until the answer. After it: a one-line reason and the whole phrase.
- Phrases play at the chosen speed, with the Slow button beside them.
- A miss comes back once at the end of the round, as in lessons.
- Within a pair, both letters are asked equally often, though ص ط ض ق are rarer in the phrases.
- Pairs and vowels she misses are asked more often. `progress.spelling` keeps each one's count and recent miss
  rate, and it syncs like the rest.
- It does not touch lesson progress, review cards or XP.

## Not in this version

Building a word from letter tiles, typing, ز/ذ and ء (too few words yet), formal Arabic, Arabic
typed in English letters and numbers.

## Approaches

- **Its own section, sharing the lesson's question runner (chosen).** Retries, sounds and Slow come for free, and
  someone who only wants to speak never meets it.
- **Spelling questions inside lessons.** Less to find, but it slows every lesson for people who don't want it.
- **A separate screen with its own runner.** Two copies of the same behaviour to keep in step.

#!/bin/bash
# The nightly audio run, started by macOS launchd at 2:10 AM, just after Gemini's daily limit resets
# (midnight Pacific). No Claude session is involved, so nothing waits for an approval.
#
# It runs scripts/make_audio.py on main and commits only the clips and the audio report, locally.
# It never pushes: publishing waits for the owner. The script reads its keys itself.
# It ends by writing a short plain-words summary to .superpowers/nightly-summary.txt (git-ignored) and the log.
set -u
cd "$(dirname "$0")/.." || exit 2
echo "=== $(date '+%Y-%m-%d %H:%M:%S') nightly audio"

lock=.superpowers/nightly-audio.lock
if ! mkdir "$lock" 2>/dev/null; then
  echo "another run is going; nothing to do"
  exit 0
fi
out=$(mktemp -t lamma-nightly)
trap 'rm -f "$out"; rmdir "$lock"' EXIT

summary=.superpowers/nightly-summary.txt
title="Lamma audio, $(date '+%A %B %-d, %Y, %-I:%M %p')"
printf '%s\n' "$title" "The run started but hasn't finished. If this is still here hours later, it was cut off." >"$summary"

summarize() { # each argument is one line
  printf '%s\n' "$title" "$@" >"$summary"
  echo "--- summary"
  cat "$summary"
}

if [ ! -e .superpowers/voices-approved ]; then
  echo "voices not approved yet; nothing made"
  summarize "Nothing was made: the voices aren't approved yet."
  exit 0
fi
branch=$(git branch --show-current)
if [ "$branch" != "main" ]; then
  echo "not run: the checkout is on '$branch', not main"
  summarize "PROBLEM: nothing was made, because the checkout is on '$branch', not main."
  exit 3
fi

"$HOME/.virtualenvs/voicetut/bin/python" scripts/make_audio.py 2>&1 | tee "$out"
status=${PIPESTATUS[0]}
echo "make_audio.py exit $status"

if [ -n "$(git status --porcelain -- public/audio)" ]; then
  git add -- public/audio docs/audio-report.md &&
    git -c user.name=i-am-m-e -c user.email=62275217+i-am-m-e@users.noreply.github.com commit -q \
      -m "Audio: nightly run $(date +%Y-%m-%d)" \
      -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -- public/audio docs/audio-report.md &&
    echo "committed $(git log --oneline -1)"
  if [ $? -eq 0 ]; then
    commit="Commit: made on this Mac ($(git log -1 --format=%h)), not pushed."
  else
    commit="PROBLEM: the new clips could not be committed."
  fi
else
  echo "no clips changed; nothing committed"
  commit="Commit: none, because no clips changed."
fi

totals=$(grep -E '^made [0-9]+, skipped ' "$out" | tail -1)
total() { sed -nE "s/.*$1 ([0-9]+|None).*/\1/p" <<<"$totals"; }
gemini=$(grep -c ' made by gemini$' "$out")
eleven=$(grep -c ' made by elevenlabs$' "$out")
standins=$(grep -c '"engine": "elevenlabs"' public/audio/manifest.json)

if [ -z "$totals" ]; then
  waiting="Still waiting: unknown."
  left="ElevenLabs characters left: unknown."
  stopped="PROBLEM: the run broke off before finishing (exit $status). See .superpowers/nightly-audio.log."
else
  waiting="Still waiting: $(total waiting) new lines, $(total 'redos left') redos. ElevenLabs lines in the app: $standins."
  left=$(total 'characters used [0-9]+, left')
  if [ "$left" = None ]; then left="ElevenLabs is off."; else left="ElevenLabs characters left: $left."; fi
  if grep -q '^Gemini stopped: .*requests per day' "$out"; then
    stopped="How it stopped: reached Gemini's daily limit, which is normal."
  elif grep -q '^Gemini stopped: ' "$out"; then
    stopped="PROBLEM: Gemini stopped early: $(sed -n 's/^Gemini stopped: //p' "$out" | tail -1 | cut -c1-200)"
  else
    stopped="How it stopped: got to the end of its list."
  fi
  failed=$(total failed)
  [ "$failed" = 0 ] || stopped="$stopped
PROBLEM: $failed lines failed. See .superpowers/nightly-audio.log."
  [ "$status" -eq 0 ] || [ "$failed" != 0 ] || stopped="$stopped
PROBLEM: the audio script ended with an error (exit $status)."
fi
summarize "Made: $gemini lines by Gemini, $eleven by ElevenLabs." "$waiting" "$left" "$stopped" "$commit"
exit "$status"

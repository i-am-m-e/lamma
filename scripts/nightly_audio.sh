#!/bin/bash
# The nightly audio run, started by macOS launchd at 2:10 AM, just after Gemini's daily limit resets
# (midnight Pacific). No Claude session is involved, so nothing waits for an approval.
#
# It runs scripts/make_audio.py on main and commits only the clips and the audio report, locally.
# It never pushes: publishing waits for the owner. The script reads its keys itself.
set -u
cd "$(dirname "$0")/.." || exit 2
echo "=== $(date '+%Y-%m-%d %H:%M:%S') nightly audio"

lock=.superpowers/nightly-audio.lock
if ! mkdir "$lock" 2>/dev/null; then
  echo "another run is going; nothing to do"
  exit 0
fi
trap 'rmdir "$lock"' EXIT

if [ ! -e .superpowers/voices-approved ]; then
  echo "voices not approved yet; nothing made"
  exit 0
fi
branch=$(git branch --show-current)
if [ "$branch" != "main" ]; then
  echo "not run: the checkout is on '$branch', not main"
  exit 3
fi

"$HOME/.virtualenvs/voicetut/bin/python" scripts/make_audio.py
status=$?
echo "make_audio.py exit $status"

if [ -n "$(git status --porcelain -- public/audio)" ]; then
  git add -- public/audio docs/audio-report.md &&
    git -c user.name=i-am-m-e -c user.email=62275217+i-am-m-e@users.noreply.github.com commit -q \
      -m "Audio: nightly run $(date +%Y-%m-%d)" \
      -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -- public/audio docs/audio-report.md &&
    echo "committed $(git log --oneline -1)"
else
  echo "no clips changed; nothing committed"
fi
exit "$status"

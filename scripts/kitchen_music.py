"""Makes public/music/kitchen.m4a, the music in Tata's Kitchen, from Andy R. Jordan's oud piece (see public/music/CREDITS.txt).

    python scripts/kitchen_music.py Oud_music_by_Andy_R._Jordan_1V2_short.mp3

Nothing is cut: his last chord fades out just as beat 116 comes round, so the piece starts again in time.
It is made a little quieter, to sit under Tata's voice. Needs a Mac (afconvert)."""
import pathlib
import subprocess
import sys
import tempfile

import numpy as np
import soundfile as sf

BEAT = 0.5169  # seconds: 116 to the minute
LOOP = 116 * BEAT  # LENGTH in src/audio/music.ts
SPARE = 0.5  # of the loop's other end, before and after it, so no phone can let the join be heard
LOUDNESS = -20.0  # dB, on average

out = pathlib.Path(__file__).parents[1] / 'public/music/kitchen.m4a'
with tempfile.TemporaryDirectory() as tmp:
    wav, looped = f'{tmp}/in.wav', f'{tmp}/loop.wav'
    subprocess.run(['afconvert', '-f', 'WAVE', '-d', 'LEI16@44100', sys.argv[1], wav], check=True)
    x, sr = sf.read(wav, always_2d=True)
    n, spare = round(LOOP * sr), round(SPARE * sr)
    one = x[:n].copy()
    one[: len(x) - n] += x[n:]  # the very last of the chord rings on over the start
    one *= 10 ** (LOUDNESS / 20) / np.sqrt((one**2).mean())
    sf.write(looped, np.concatenate([one[-spare:], one, one[:spare]]), sr)
    subprocess.run(['afconvert', '-f', 'm4af', '-d', 'aac', '-b', '72000', looped, str(out)], check=True)
print(out.name, round(out.stat().st_size / 1000), 'KB, loop', round(LOOP, 3), 's, loudest', round(float(np.abs(one).max()), 2))

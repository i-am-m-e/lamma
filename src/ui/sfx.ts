let ctx: AudioContext | null = null;

/** A short tone for a right (rising) or wrong (falling) answer. Silent when sound effects are off; never throws. */
export function chime(ok: boolean, enabled = true): void {
  if (!enabled) return;
  try {
    const AC: typeof AudioContext | undefined =
      globalThis.AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx.state === 'suspended') void ctx.resume();
    const now = ctx.currentTime;
    const notes = ok ? [660, 880] : [330, 247];
    notes.forEach((freq, i) => {
      const t = now + i * 0.09;
      const osc = ctx!.createOscillator();
      const gain = ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.15, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      osc.connect(gain).connect(ctx!.destination);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  } catch {
    // Sound effects are a nicety; never let them break a lesson.
  }
}

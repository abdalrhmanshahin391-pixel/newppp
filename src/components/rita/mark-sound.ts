// The soft «ding» when the learner's sentence gets its green check in the free conversation
// (Dec 2026): two quiet rising notes, about a quarter second, made with Web Audio (no file).
// Unlike the game sounds (pairs-sound.ts) it never changes the phone's audio session: during a
// call that can cut the microphone. iPhone only lets a page start its audio on a tap, so the call's
// start button wakes it (warmMarkSound); if it is still asleep the check simply comes without sound.
let context: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    context ??= new Ctor();
  } catch {
    return null;
  }
  if (context.state === "suspended") void context.resume().catch(() => undefined);
  return context;
}

function note(ctx: AudioContext, freq: number, start: number, volume: number) {
  const t = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, t);
  // A soft start (no click) and a short bell-like fade.
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(volume, t + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.25);
}

/** Wakes the audio on a tap (the call's start button), so the first ding is allowed. */
export function warmMarkSound() {
  audio();
}

/** The ding for a right sentence: quiet, two notes a fifth apart, going up. */
export function playMarkSound() {
  if (typeof document !== "undefined" && document.hidden) return;
  const ctx = audio();
  if (!ctx || ctx.state !== "running") return;
  note(ctx, 880, 0, 0.04);
  note(ctx, 1318.51, 0.075, 0.032);
}

/**
 * The dot field behind the splash (the language change and the lesson entry): the home hero's
 * field of small ink marks, with two rings that open out from Uzywa's cube like a voice (and, on the
 * language change, a third from the new language as it lands). Marks a
 * ring passes over grow into short dashes that point away from the cube and are pushed outwards,
 * then settle back to faint dots. Once every ring has left the screen the field holds still, so
 * nothing draws while the page underneath is being built.
 *
 * Pure numbers here, so they can be tested; the drawing is in SplashField, whose shader lights the
 * marks with the home hero's ring light (`ringLight` in ultra-field.ts).
 */

/** The two rings: when each starts and how long it takes to open past the screen's far corner. */
export const SPLASH_RINGS = [
  { start: 0.12, duration: 1.55, strength: 1 },
  { start: 0.5, duration: 1.8, strength: 0.6 },
] as const;

/** The echo: one more ring from the new language's pill as it lands (the language splash only). */
export const ECHO_RING = { start: 1.62, duration: 1.15, strength: 0.75 } as const;

/** The field fades in over this long. */
export const FIELD_IN_S = 0.3;

/** The echo ring starting at `start` seconds (when the pill lands). */
export const echoRing = (start: number) => ({ ...ECHO_RING, start });

/** After this the field is still (every ring gone): the drawing loop stops. */
export function fieldStillAt(echoStart?: number) {
  const rings = echoStart === undefined ? SPLASH_RINGS : [...SPLASH_RINGS, echoRing(echoStart)];
  return Math.max(...rings.map((ring) => ring.start + ring.duration));
}

/** easeOutCubic: a ring leaves fast and slows as it reaches the edges. */
const easeOut = (x: number) => 1 - (1 - x) ** 3;

/**
 * Each ring's radius (pixels) and strength (0–1) at `t` seconds; `reach` is the distance from the
 * cube to the screen's farthest corner. A ring that has not started or has gone is left out.
 */
export function ringsAt(
  t: number,
  reach: number,
  rings: readonly { start: number; duration: number; strength: number }[] = SPLASH_RINGS,
): { radius: number; strength: number }[] {
  const out: { radius: number; strength: number }[] = [];
  for (const ring of rings) {
    const x = (t - ring.start) / ring.duration;
    if (x <= 0 || x >= 1) continue;
    // It starts just outside its source, ends past the corner, and grows fainter as it goes.
    const radius = 24 + easeOut(x) * (reach * 1.08);
    const strength = ring.strength * (1 - x * 0.6) * Math.min(1, x * 8);
    out.push({ radius, strength });
  }
  return out;
}

/** The call window's ringing: a ring opens from the cube every `every` seconds, like a call. */
export const RINGING = { duration: 2.4, strength: 0.85 } as const;

/**
 * The rings of the ringing at `t` seconds (at most two at a time, for the shader's two slots):
 * ring k starts at k·every and opens steadily (easing out gently, so it is seen as a circle round
 * the cube for most of its way) while it fades. `until`: no ring starts after it (answered).
 */
export function ringingAt(t: number, reach: number, every: number, until = Infinity) {
  const rings: { radius: number; strength: number }[] = [];
  const last = Math.floor(Math.min(t, until) / every);
  for (let k = last; k >= 0 && rings.length < 2; k -= 1) {
    const start = k * every;
    if (start > until) continue;
    const x = (t - start) / RINGING.duration;
    if (x >= 1) break;
    if (x <= 0) continue;
    rings.push({
      radius: 40 + (1 - (1 - x) ** 2) * reach,
      strength: RINGING.strength * (1 - x) * Math.min(1, x * 10),
    });
  }
  return rings;
}

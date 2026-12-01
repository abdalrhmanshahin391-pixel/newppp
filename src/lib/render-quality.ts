/**
 * Render quality for the site's animated canvases (the home hero's field, Emith's dashes, the
 * intro film, the page heroes' dot fields).
 *
 * The owner's rule is that Uzyra always moves, so a slow phone never gets a still page. Instead,
 * the canvases draw fewer pixels:
 * - Phones draw at a pixel ratio of at most 1.5 (tablets and computers 2). On soft dots and dashes
 *   the difference cannot be seen, and a 3x phone draws a quarter of the pixels it would at full
 *   resolution.
 * - A frame pacer watches the frame times. When frames keep being dropped, it steps the resolution
 *   down (100% → 80% → 65%), the way games scale their resolution, and steps it back up once the
 *   device keeps up again. A refresh rate the device caps itself (iOS Low Power Mode holds
 *   animations at 30 fps) is not taken for slowness: frames count as dropped only against the
 *   fastest frame interval the device has shown.
 */

/** What the pixel ratio depends on (read from the window; plain values in tests). */
export type ScreenInfo = {
  /** window.devicePixelRatio */
  dpr: number;
  /** A touch screen without a fine pointer (phones and tablets). */
  coarse: boolean;
  /** The shorter side of the screen in CSS pixels. */
  shortSide: number;
};

/** Phones (a coarse pointer and a short side under this) draw at most at PHONE_MAX_RATIO. */
export const PHONE_SHORT_SIDE = 600;
export const PHONE_MAX_RATIO = 1.5;
export const MAX_RATIO = 2;

export function readScreen(): ScreenInfo {
  if (typeof window === "undefined") return { dpr: 1, coarse: false, shortSide: 1024 };
  const coarse =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches &&
    !window.matchMedia("(any-pointer: fine)").matches;
  const shortSide = Math.min(
    window.screen?.width || window.innerWidth,
    window.screen?.height || window.innerHeight,
  );
  return { dpr: window.devicePixelRatio || 1, coarse, shortSide };
}

/** The pixel ratio an animated canvas starts at on this screen (never under 1). */
export function basePixelRatio(screen: ScreenInfo = readScreen()): number {
  const cap = screen.coarse && screen.shortSide < PHONE_SHORT_SIDE ? PHONE_MAX_RATIO : MAX_RATIO;
  return Math.max(1, Math.min(screen.dpr || 1, cap));
}

/** The resolution steps the pacer moves between (a share of the base pixel ratio). */
export const QUALITY_STEPS = [1, 0.8, 0.65] as const;

export const PACER = {
  /** Frames looked at together (about a second and a half at 60 fps). */
  window: 90,
  /** How often the frames are judged, in frames. */
  every: 30,
  /** A frame counts as dropped when it took this many times the device's own frame interval. */
  dropped: 1.5,
  /** More dropped frames than this share: one step down. */
  slow: 0.25,
  /** Fewer than this share, for `upAfterMs`: one step up. */
  smooth: 0.04,
  upAfterMs: 6000,
  /** Gaps longer than this (a paused loop, a hidden tab) are not frames. */
  gapMs: 250,
} as const;

/**
 * Watches frame times and says when the canvas should change its resolution. Call `sample` with
 * each frame's duration in milliseconds; it returns true when `scale` changed.
 */
export class FramePacer {
  private times: number[] = [];
  private step = 0;
  /** Time since the last judgement, and how long the frames have been judged smooth in a row. */
  private elapsed = 0;
  private smoothFor = 0;
  private count = 0;

  /** The share of the base pixel ratio to draw at now. */
  get scale(): number {
    return QUALITY_STEPS[this.step];
  }

  sample(ms: number): boolean {
    if (!(ms > 0) || ms > PACER.gapMs) return false;
    this.times.push(ms);
    if (this.times.length > PACER.window) this.times.shift();
    this.elapsed += ms;
    this.count += 1;
    if (this.count % PACER.every !== 0 || this.times.length < PACER.window * 0.66) return false;
    // The device's own frame interval: a low percentile of the recent frames (8.3 ms at 120 Hz,
    // 16.7 ms at 60 Hz, 33.3 ms when the system holds animations at 30 fps).
    const sorted = [...this.times].sort((a, b) => a - b);
    const interval = Math.max(6, sorted[Math.floor(sorted.length * 0.1)]);
    const dropped =
      this.times.filter((t) => t > interval * PACER.dropped).length / this.times.length;
    this.smoothFor = dropped < PACER.smooth ? this.smoothFor + this.elapsed : 0;
    this.elapsed = 0;
    if (dropped > PACER.slow && this.step < QUALITY_STEPS.length - 1) return this.change(1);
    if (this.step > 0 && this.smoothFor >= PACER.upAfterMs) return this.change(-1);
    return false;
  }

  private change(by: number): boolean {
    this.step += by;
    this.times = [];
    this.smoothFor = 0;
    return true;
  }
}

/** The pixel ratio to draw at: the base ratio times the pacer's scale, never under 1. */
export function canvasPixelRatio(base: number, scale: number): number {
  return Math.max(1, base * scale);
}

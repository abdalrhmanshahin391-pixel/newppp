// The drawings on the lesson map. Each kind of stop is a small illustrated object with Uzywa's
// eyes, drawn as inline SVG in the house style of the map's hero art (flat colour, ink outline):
// a book wearing headphones (PDF + voice lesson), two speech bubbles (conversation), a pencil
// (exercises), a light bulb (quiz), a clapperboard (films and GIFs), two word cards with a voice
// (words), a folder of papers (files),
// a flag on a hill (a level's finish) and a signpost (an admin's unit marker).
//
// The eyes tell the stop's state: asleep (locked, or nothing in it yet), awake and blinking, or
// happy arcs once done. The motion is CSS in `path-stop-art.css`, keyed on the class names below.
// Pure strings, no React and no data from users (the finish flag only shows a CEFR level), so the
// map, the tests and the design previews all draw the very same SVG.

export type ArtKind =
  | "study"
  | "classic"
  | "exercises"
  | "quiz"
  | "clips"
  | "words"
  | "resources"
  | "finish"
  | "unit";

/** asleep (locked or empty), awake (open or current), happy (done). */
export type ArtMood = "sleep" | "awake" | "happy";

type Palette = { base: string; light: string; dark: string };

/** One colour family per kind: the body, a light tint (highlights, the pad underneath), a shade. */
export const ART_PALETTE: Record<ArtKind, Palette> = {
  study: { base: "#1fa855", light: "#a9ecc4", dark: "#0e7a3a" },
  classic: { base: "#2b6df0", light: "#c7daff", dark: "#1a4fc4" },
  exercises: { base: "#f08a24", light: "#ffd0a1", dark: "#c96a10" },
  quiz: { base: "#0e8fb0", light: "#bfeaf6", dark: "#0a6c86" },
  clips: { base: "#e0457b", light: "#ffc2d6", dark: "#b0275a" },
  words: { base: "#f5a524", light: "#ffe3a6", dark: "#b45309" },
  resources: { base: "#7c5cff", light: "#d9d0ff", dark: "#5a3fe0" },
  finish: { base: "#121117", light: "#c9efd8", dark: "#3fae6c" },
  unit: { base: "#121117", light: "#e7e8ee", dark: "#121117" },
};

const INK = "#171824";
const GOLD = "#f5b82e";
const LINE = `stroke="${INK}" stroke-width="3" stroke-linejoin="round"`;
const n = (value: number) => String(Math.round(value * 100) / 100);

/** What a stop shows, from what the map knows about it. */
export function stopMood({
  state,
  empty = false,
  finished = false,
}: {
  /** A lesson's state on the road; items have none. */
  state?: "done" | "current" | "open" | "locked" | null;
  /** An item with nothing in it yet («قريباً»). */
  empty?: boolean;
  /** A level's finish once every lesson of the level is done. */
  finished?: boolean;
}): ArtMood {
  if (finished || state === "done") return "happy";
  if (state === "locked" || empty) return "sleep";
  return "awake";
}

function eyes(x1: number, x2: number, y: number, mood: ArtMood, light = false, r = 1.12) {
  if (mood === "sleep") {
    const arc = (x: number) => `M${n(x - 4.6 * r)} ${n(y)}q${n(4.6 * r)} ${n(3.8 * r)} ${n(9.2 * r)} 0`;
    return `<path class="lpa-eyes" d="${arc(x1)}${arc(x2)}" fill="none" stroke="${INK}" stroke-width="${n(2.6 * r)}" stroke-linecap="round"/>`;
  }
  if (mood === "happy") {
    const arc = (x: number) => `M${n(x - 5 * r)} ${n(y + 2 * r)}q${n(5 * r)} ${n(-7.5 * r)} ${n(10 * r)} 0`;
    const d = arc(x1) + arc(x2);
    return `<g class="lpa-eyes" fill="none" stroke-linecap="round"><path d="${d}" stroke="${INK}" stroke-width="${n(6 * r)}"/><path d="${d}" stroke="#fff" stroke-width="${n(2.8 * r)}"/></g>`;
  }
  const edge = light ? ` stroke="${INK}" stroke-width="2"` : "";
  const eye = (x: number) =>
    `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(5.4 * r)}" ry="${n(6.4 * r)}" fill="#fff"${edge}/>` +
    `<circle cx="${n(x + 0.8 * r)}" cy="${n(y + r)}" r="${n(3 * r)}" fill="${INK}"/>` +
    `<circle cx="${n(x + 1.9 * r)}" cy="${n(y - 0.5 * r)}" r="${n(1.1 * r)}" fill="#fff"/>`;
  return `<g class="lpa-eyes lpa-blink">${eye(x1)}${eye(x2)}</g>`;
}

function cheeks(x1: number, x2: number, y: number, mood: ArtMood) {
  if (mood === "sleep") return "";
  return `<g fill="#ff8fab" opacity=".55"><ellipse cx="${x1}" cy="${y}" rx="4.2" ry="2.4"/><ellipse cx="${x2}" cy="${y}" rx="4.2" ry="2.4"/></g>`;
}

/** A soft pad in the kind's tint and a contact shadow, under every object. */
const ground = (rx: number) =>
  `<ellipse class="lpa-pad" cx="60" cy="110" rx="${rx + 10}" ry="8"/><ellipse class="lpa-shadow" cx="60" cy="110" rx="${rx}" ry="4.5"/>`;

const BUBBLE =
  "M36 44h34a18 18 0 0 1 18 18v12a18 18 0 0 1-18 18H42l-14 12 3-12A18 18 0 0 1 18 74V62a18 18 0 0 1 18-18z";

const DRAW: Record<ArtKind, (mood: ArtMood, level: string) => string> = {
  study: (m) =>
    ground(32) +
    `<path d="M70 99v14l4.5-3.5 4.5 3.5V99z" fill="#ffc83d" ${LINE}/>` +
    `<rect x="38" y="24" width="52" height="72" rx="9" fill="var(--d)" ${LINE}/>` +
    `<rect x="34" y="28" width="52" height="72" rx="7" fill="#fffdf6" ${LINE}/>` +
    `<path d="M84 42h-1M84 52h-1M84 62h-1M84 72h-1M84 82h-1" stroke="#d8d0bd" stroke-width="1.6" stroke-linecap="round"/>` +
    `<rect x="28" y="32" width="54" height="72" rx="9" fill="var(--b)" ${LINE}/>` +
    `<path d="M37 36v63" stroke="var(--l)" stroke-width="3" stroke-linecap="round" opacity=".55"/>` +
    `<rect x="45" y="44" width="28" height="9" rx="4.5" fill="var(--l)"/>` +
    eyes(51, 67, 70, m) +
    cheeks(44, 74, 81, m) +
    `<path d="M22 66C20 13 92 13 90 66" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>` +
    `<path d="M24 56C26 22 86 22 88 56" fill="none" stroke="#4b5168" stroke-width="2.2" stroke-linecap="round"/>` +
    `<rect x="14" y="56" width="16" height="27" rx="8" fill="#2b2f44" ${LINE}/>` +
    `<rect x="82" y="56" width="16" height="27" rx="8" fill="#2b2f44" ${LINE}/>` +
    `<rect x="18" y="62" width="4" height="13" rx="2" fill="var(--l)"/>` +
    `<rect x="90" y="62" width="4" height="13" rx="2" fill="var(--l)"/>` +
    `<g class="lpa-waves" fill="none" stroke="var(--b)" stroke-width="3" stroke-linecap="round"><path d="M104 62q4 7.5 0 15"/><path d="M110 57q7.5 12.5 0 25"/></g>`,

  classic: (m) =>
    ground(34) +
    `<path d="M60 20h30a14 14 0 0 1 14 14v8a14 14 0 0 1-14 14h-3l2 10-12-10H60a14 14 0 0 1-14-14v-8a14 14 0 0 1 14-14z" fill="#fff" ${LINE}/>` +
    `<g class="lpa-dots" fill="var(--b)"><circle cx="66" cy="38" r="3.2"/><circle cx="75" cy="38" r="3.2"/><circle cx="84" cy="38" r="3.2"/></g>` +
    `<path transform="translate(0 5)" d="${BUBBLE}" fill="var(--d)" ${LINE}/>` +
    `<path d="${BUBBLE}" fill="var(--b)" ${LINE}/>` +
    `<path d="M27 58q2-7 9-8" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" opacity=".55"/>` +
    eyes(45, 61, 67, m) +
    cheeks(38, 68, 78, m),

  exercises: (m) =>
    ground(30) +
    `<path class="lpa-scribble" d="M22 104c6-6 10 4 16-2s10 4 16-2" fill="none" stroke="var(--d)" stroke-width="3" stroke-linecap="round"/>` +
    `<g transform="rotate(16 60 62)">` +
    `<path d="M44 84 60 110 76 84z" fill="#f6d7a7" ${LINE}/>` +
    `<path d="M55.2 102.2 60 110l4.8-7.8z" fill="${INK}"/>` +
    `<rect x="44" y="28" width="32" height="58" rx="3" fill="var(--b)" ${LINE}/>` +
    `<rect x="54" y="30" width="12" height="54" fill="var(--l)" opacity=".55"/>` +
    `<rect x="44" y="28" width="32" height="58" rx="3" fill="none" ${LINE}/>` +
    `<rect x="42" y="18" width="36" height="12" rx="3" fill="#c9cdd9" ${LINE}/>` +
    `<path d="M50 19.5v9M58 19.5v9M66 19.5v9M74 19.5v9" stroke="#9aa0b2" stroke-width="2"/>` +
    `<path d="M43 19V12a8 8 0 0 1 8-8h18a8 8 0 0 1 8 8v7z" fill="#ff8fab" ${LINE}/>` +
    eyes(53.5, 66.5, 54, m, false, 1) +
    cheeks(48, 72, 64, m) +
    `</g>`,

  quiz: (m) =>
    ground(26) +
    `<path class="lpa-rays" d="M60 8V4M30 20l-3-3M90 20l3-3M20 46h-5M100 46h5" stroke="${GOLD}" stroke-width="3.5" stroke-linecap="round"/>` +
    `<path d="M45 75C33 67 29 45 40 32c10-12 30-12 40 0 11 13 7 35-5 43l-2 8H47z" fill="${m === "happy" ? "#ffe27a" : "#c9eef8"}" ${LINE}/>` +
    `<path d="M44 40q2-8 10-11" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>` +
    eyes(52, 68, 54, m, true) +
    cheeks(45, 75, 64, m) +
    `<rect x="44" y="81" width="32" height="9" rx="3.5" fill="var(--b)" ${LINE}/>` +
    `<rect x="46.5" y="89" width="27" height="9" rx="3.5" fill="var(--d)" ${LINE}/>` +
    `<path d="M53 98h14l-2.5 7h-9z" fill="${INK}"/>`,

  clips: (m) =>
    ground(36) +
    `<rect x="22" y="55" width="76" height="50" rx="10" fill="var(--d)" ${LINE}/>` +
    `<rect x="22" y="50" width="76" height="50" rx="10" fill="var(--b)" ${LINE}/>` +
    `<path d="M23 52.5h74v6H23z" fill="#fff"/>` +
    `<path d="M34 51h7l-4 9h-7zM52 51h7l-4 9h-7zM70 51h7l-4 9h-7zM88 51h7l-4 9h-7z" fill="${INK}"/>` +
    `<path d="M23 60h74" stroke="${INK}" stroke-width="3"/>` +
    `<rect x="22" y="50" width="76" height="50" rx="10" fill="none" ${LINE}/>` +
    `<g class="lpa-arm"><rect x="20" y="35" width="78" height="13" rx="4" fill="#fff" ${LINE}/>` +
    `<path d="M30 36.5h8l-6 10h-8zM47 36.5h8l-6 10h-8zM64 36.5h8l-6 10h-8zM81 36.5h8l-6 10h-8z" fill="${INK}"/>` +
    `<rect x="20" y="35" width="78" height="13" rx="4" fill="none" ${LINE}/></g>` +
    `<circle cx="24" cy="49" r="4" fill="${INK}"/>` +
    eyes(50, 70, 78, m) +
    cheeks(42, 78, 89, m),

  words: (m) =>
    ground(32) +
    `<g transform="rotate(-11 52 66)"><rect x="24" y="30" width="52" height="68" rx="10" fill="var(--d)" ${LINE}/>` +
    `<path d="M36 46h26M36 56h20" stroke="var(--l)" stroke-width="4" stroke-linecap="round" opacity=".7"/></g>` +
    `<g class="lpa-card"><g transform="rotate(7 66 64)"><rect x="40" y="26" width="54" height="72" rx="10" fill="var(--b)" ${LINE}/>` +
    `<path d="M52 33h30" stroke="var(--l)" stroke-width="3" stroke-linecap="round" opacity=".8"/>` +
    `<text x="67" y="59" text-anchor="middle" font-family="Inter Tight, Figtree, sans-serif" font-weight="800" font-size="21" fill="#fff" stroke="${INK}" stroke-width="1.2" paint-order="stroke">Aa</text>` +
    eyes(58, 76, 76, m, false, 0.92) +
    cheeks(51, 83, 86, m) +
    `</g></g>` +
    `<g class="lpa-waves" fill="none" stroke="var(--d)" stroke-width="3" stroke-linecap="round"><path d="M102 52q4 7 0 14"/><path d="M108 47q7 12 0 24"/></g>`,

  resources: (m) =>
    ground(36) +
    `<path d="M22 44v52a6 6 0 0 0 6 6h64a6 6 0 0 0 6-6V50a6 6 0 0 0-6-6H60l-7-8H28a6 6 0 0 0-6 6z" fill="var(--d)" ${LINE}/>` +
    `<g class="lpa-paper"><g transform="rotate(-9 52 48)"><rect x="34" y="24" width="38" height="46" rx="4" fill="#fff" ${LINE}/>` +
    `<path d="M41 35h22M41 43h24M41 51h17" stroke="#c9cfdf" stroke-width="2.6" stroke-linecap="round"/></g></g>` +
    `<g transform="rotate(8 70 48)"><rect x="52" y="26" width="38" height="46" rx="4" fill="#fffdf6" ${LINE}/>` +
    `<path d="M59 37h22M59 45h24M59 53h15" stroke="#c9cfdf" stroke-width="2.6" stroke-linecap="round"/></g>` +
    `<path d="M17 57a6 6 0 0 1 6-6h74a6 6 0 0 1 6 6.6L98 98a7 7 0 0 1-7 6H29a7 7 0 0 1-7-6z" fill="var(--b)" ${LINE}/>` +
    `<path d="M27 61h58" stroke="var(--l)" stroke-width="3" stroke-linecap="round" opacity=".6"/>` +
    eyes(51, 69, 79, m) +
    cheeks(43, 77, 90, m),

  finish: (m, level) =>
    ground(42) +
    `<g class="lpa-twinkle" fill="${GOLD}"><path d="M20 28l2.4 6 6 2.4-6 2.4-2.4 6-2.4-6-6-2.4 6-2.4z"/>` +
    `<path d="M102 60l1.8 4.5 4.5 1.8-4.5 1.8-1.8 4.5-1.8-4.5-4.5-1.8 4.5-1.8z"/>` +
    `<path d="M28 62l1.4 3.4 3.4 1.4-3.4 1.4-1.4 3.4-1.4-3.4-3.4-1.4 3.4-1.4z"/></g>` +
    `<path d="M52 92V16" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>` +
    `<g class="lpa-flag"><path d="M55 19c13-6 24 7 42 2v31c-18 5-29-8-42-2z" fill="${m === "happy" ? GOLD : "var(--b)"}" ${LINE}/>` +
    (level
      ? `<text x="75.5" y="41" text-anchor="middle" font-family="Inter Tight, Figtree, sans-serif" font-weight="700" font-size="14" fill="${m === "happy" ? INK : "#fff"}">${level}</text>`
      : "") +
    `</g><circle cx="52" cy="13" r="5.5" fill="#ffc83d" ${LINE}/>` +
    `<path d="M8 108c10-28 94-28 104 0z" fill="var(--l)" ${LINE}/>` +
    `<path d="M22 96q5-7 12-9" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" opacity=".8"/>` +
    `<path d="M88 88l3-6 3 6M95 90l2-5 2 5" fill="none" stroke="var(--d)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>` +
    eyes(52, 70, 99, m, false, 0.95) +
    cheeks(44, 78, 106, m),

  unit: (m) =>
    ground(26) +
    `<rect x="56" y="50" width="8" height="56" rx="3" fill="#6b4f3a" ${LINE}/>` +
    `<path d="M24 26h58l14 14-14 14H24a6 6 0 0 1-6-6V32a6 6 0 0 1 6-6z" fill="var(--b)" ${LINE}/>` +
    eyes(44, 62, 40, m, false, 0.95),
};

/** Only a CEFR level is ever written on the flag. */
const safeLevel = (level: string | null | undefined) =>
  level && /^[ABC][12]$/.test(level) ? level : "";

/** The drawing of one stop, as an SVG string (120×120, drawn at the map's stop size). */
export function stopArtSvg(
  kind: ArtKind,
  mood: ArtMood,
  { level }: { level?: string | null } = {},
): string {
  const palette = ART_PALETTE[kind];
  const colours = `--b:${palette.base};--l:${palette.light};--d:${palette.dark}`;
  return (
    `<svg class="lpa" data-kind="${kind}" data-mood="${mood}" viewBox="0 0 120 120" style="${colours}" aria-hidden="true" focusable="false">` +
    // White under the drawing, so the road passes behind it instead of through it.
    `<circle cx="60" cy="62" r="50" fill="#fff"/>` +
    `<g class="lpa-body">${DRAW[kind](mood, safeLevel(level))}</g></svg>`
  );
}

/** Uzywa's cube, standing beside the learner's current stop and waving now and then. */
export function guideArtSvg(): string {
  return (
    `<svg class="lpa-guide" viewBox="0 0 80 92" aria-hidden="true" focusable="false">` +
    `<ellipse class="lpa-shadow" cx="40" cy="86" rx="19" ry="3.6"/>` +
    `<g class="lpa-guide-body">` +
    `<path d="M32 66v11h-6M48 66v11h6" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<g class="lpa-wave"><path d="M61 48q11-3 13-15" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>` +
    `<circle cx="74" cy="30" r="5" fill="#3c82f6" stroke="${INK}" stroke-width="2.5"/></g>` +
    `<rect x="15" y="20" width="48" height="48" rx="15" fill="#3c82f6" ${LINE}/>` +
    `<path d="M57 26q5 5 5 14v13q0 9-6 13" fill="none" stroke="#2160d8" stroke-width="4" stroke-linecap="round" opacity=".7"/>` +
    `<path d="M23 33q2-6 9-7" fill="none" stroke="#9cc0ff" stroke-width="4" stroke-linecap="round"/>` +
    `<g class="lpa-blink" fill="#fff"><ellipse cx="32" cy="44" rx="4.8" ry="6"/><ellipse cx="48" cy="44" rx="4.8" ry="6"/></g>` +
    `</g></svg>`
  );
}

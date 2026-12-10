import type { ReactNode } from "react";
import { UZYRA_MARK_PATHS, UZYRA_MARK_VIEWBOX } from "@/lib/brand";

/**
 * The drawings on the two Uzywa cards at the top of /learn. Flat shapes with a darker "lip" under
 * each one, like the white button below them; the Uzywa mark is the hero, never a character.
 * Decorative only: the card's link carries the name.
 */

const MARK_RATIO = 636 / 875;

function Mark({ x, y, h, fill }: { x: number; y: number; h: number; fill: string }) {
  return (
    <svg x={x} y={y} height={h} width={h * MARK_RATIO} viewBox={UZYRA_MARK_VIEWBOX}>
      <g fill={fill}>
        {UZYRA_MARK_PATHS.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
    </svg>
  );
}

function Shadow() {
  return <ellipse cx={180} cy={232} rx={120} ry={8} fill="#000" opacity={0.12} />;
}

function TypingBubble({
  x,
  y,
  fill,
  lip,
  dot,
}: {
  x: number;
  y: number;
  fill: string;
  lip: string;
  dot: string;
}) {
  return (
    <g>
      <rect x={x} y={y + 6} width={78} height={46} rx={23} fill={lip} />
      <rect x={x} y={y} width={78} height={46} rx={23} fill={fill} />
      {[23, 39, 55].map((dx) => (
        <circle key={dx} cx={x + dx} cy={y + 23} r={5.5} fill={dot} />
      ))}
    </g>
  );
}

/** Free talk: the Uzywa mark in a big speech bubble, with two "typing" bubbles beside it. */
export function TalkCardArt() {
  return (
    <svg
      viewBox="0 0 360 240"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
      focusable="false"
    >
      <Shadow />
      <rect x={104} y={14} width={152} height={140} rx={40} fill="#d4e3f7" />
      <path d="M138 150L118 184L172 150Z" fill="#d4e3f7" />
      <rect x={104} y={6} width={152} height={140} rx={40} fill="#fff" />
      <path d="M138 142L118 176L172 142Z" fill="#fff" />
      <Mark x={143} y={20} h={112} fill="#2b73c7" />
      <TypingBubble x={22} y={40} fill="#ffd23f" lip="#e3b800" dot="#8a5a00" />
      <TypingBubble x={262} y={82} fill="#62d27e" lip="#3fae5c" dot="#fff" />
    </svg>
  );
}

/** Lessons: a yellow book with the Uzywa mark on its cover, a pink ribbon and a green book behind. */
export function LessonsCardArt() {
  return (
    <svg
      viewBox="36 0 288 240"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
      focusable="false"
    >
      <Shadow />
      <g transform="rotate(-8 120 130)">
        <rect x={66} y={46} width={96} height={140} rx={12} fill="#3fae5c" />
        <rect x={66} y={40} width={96} height={140} rx={12} fill="#62d27e" />
        <rect x={66} y={40} width={16} height={140} rx={6} fill="#3fae5c" />
      </g>
      <rect x={132} y={20} width={134} height={200} rx={14} fill="#f4f6fb" />
      <rect x={128} y={16} width={134} height={200} rx={14} fill="#e3b800" />
      <rect x={128} y={10} width={134} height={200} rx={14} fill="#ffd23f" />
      <rect x={128} y={10} width={20} height={200} rx={8} fill="#e3b800" />
      <Mark x={162} y={30} h={104} fill="#fff" />
      <path d="M232 10V72L244 62L256 72V10Z" fill="#ff6b8a" />
    </svg>
  );
}

/** A flat card with its lip, optionally tilted around its centre. */
function Card({
  x,
  y,
  w,
  h,
  fill,
  lip,
  tilt = 0,
  children,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string;
  lip: string;
  tilt?: number;
  children?: ReactNode;
}) {
  return (
    <g transform={tilt ? `rotate(${tilt} ${x + w / 2} ${y + h / 2})` : undefined}>
      <rect x={x} y={y + 7} width={w} height={h} rx={16} fill={lip} />
      <rect x={x} y={y} width={w} height={h} rx={16} fill={fill} />
      {children}
    </g>
  );
}

/** Flashcards: a fanned stack, the front card showing the Uzywa mark. */
export function FlashcardsCardArt() {
  return (
    <svg
      viewBox="0 0 360 240"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
      focusable="false"
    >
      <Shadow />
      <Card x={110} y={30} w={140} h={150} fill="#62d27e" lip="#3fae5c" tilt={-14} />
      <Card x={110} y={24} w={140} h={150} fill="#ffd23f" lip="#e3b800" tilt={9} />
      <Card x={110} y={16} w={140} h={156} fill="#fff" lip="#d4e3f7">
        <Mark x={147} y={32} h={92} fill="#2b73c7" />
        <rect x={140} y={140} width={80} height={10} rx={5} fill="#d4e3f7" />
      </Card>
    </svg>
  );
}

/**
 * Repeat: two sentence cards, one above the other. The top one is said (dark words, a green tick);
 * the bottom one is being said: its first words dark, the rest grey, Uzywa's mark speaking beside it.
 */
export function RepeatCardArt() {
  const bars = (x: number, y: number, dark: number, widths: number[]) => {
    let at = x;
    return widths.map((w, i) => {
      const bar = (
        <rect
          key={`${y}-${i}`}
          x={at}
          y={y}
          width={w}
          height={12}
          rx={6}
          fill={i < dark ? "#1d1640" : "#c9cedb"}
        />
      );
      at += w + 8;
      return bar;
    });
  };
  return (
    <svg
      viewBox="44 0 272 240"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
      focusable="false"
    >
      <Shadow />
      <Card x={70} y={20} w={220} h={78} fill="#fff" lip="#d4e3f7">
        {bars(92, 53, 3, [30, 52, 64])}
      </Card>
      <circle cx={284} cy={24} r={20} fill="#3fae5c" />
      <circle cx={284} cy={20} r={20} fill="#62d27e" />
      <path
        d="M275 20l6 6 12-12"
        fill="none"
        stroke="#fff"
        strokeWidth={5.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Card x={70} y={116} w={220} h={78} fill="#fff" lip="#d4e3f7">
        {bars(92, 149, 2, [30, 52, 64])}
      </Card>
      <rect x={34 + 12} y={170} width={58} height={44} rx={22} fill="#ffd23f" />
      <path d="M62 210l-10 14 22-10z" fill="#ffd23f" />
      <Mark x={64} y={176} h={32} fill="#1d1640" />
    </svg>
  );
}

/** Pairs: two matching cards leaning together, a green tick above them. */
export function PairsCardArt() {
  return (
    <svg
      viewBox="44 0 272 240"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
      focusable="false"
    >
      <Shadow />
      <Card x={68} y={44} w={116} h={146} fill="#fff" lip="#d4e3f7" tilt={-10}>
        <Mark x={99} y={64} h={78} fill="#2b73c7" />
      </Card>
      <Card x={176} y={44} w={116} h={146} fill="#ffd23f" lip="#e3b800" tilt={10}>
        <Mark x={207} y={64} h={78} fill="#fff" />
      </Card>
      <circle cx={180} cy={36} r={28} fill="#3fae5c" />
      <circle cx={180} cy={30} r={28} fill="#62d27e" />
      <path
        d="M167 30l9 9 17-18"
        fill="none"
        stroke="#fff"
        strokeWidth={7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const LETTER_FONT = "Inter Tight, Figtree, Helvetica, Arial, sans-serif";

/** Wordcraft: a letter board; a found word is green, the middle tile carries the mark. */
export function WordcraftCardArt() {
  const letters = ["W", "O", "R", "K", "", "D", "S", "A", "Y"];
  const found = new Set([0, 1, 2, 5]);
  return (
    <svg
      viewBox="58 0 244 240"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
      focusable="false"
    >
      <Shadow />
      <g transform="rotate(-6 180 100)">
        <rect x={80} y={4} width={200} height={176} rx={24} fill="#f7d9a8" />
        {letters.map((letter, i) => {
          const x = 90 + (i % 3) * 62;
          const y = 14 + Math.floor(i / 3) * 54;
          const green = found.has(i);
          return (
            <Card
              key={i}
              x={x}
              y={y}
              w={56}
              h={44}
              fill={green ? "#62d27e" : "#fff"}
              lip={green ? "#3fae5c" : "#d4e3f7"}
            >
              {i === 4 ? (
                <Mark x={x + 14} y={y + 5} h={34} fill="#2b73c7" />
              ) : letter ? (
                <text
                  direction="ltr"
                  x={x + 28}
                  y={y + 31}
                  textAnchor="middle"
                  fontFamily={LETTER_FONT}
                  fontSize={26}
                  fontWeight={800}
                  fill={green ? "#fff" : "#1d1640"}
                >
                  {letter}
                </text>
              ) : null}
            </Card>
          );
        })}
      </g>
    </svg>
  );
}

/** Lecture Lab: a slide on an easel with the mark, and a yellow note of short questions. */
export function LectureCardArt() {
  return (
    <svg
      viewBox="40 0 280 240"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
      focusable="false"
    >
      <Shadow />
      <g stroke="#d4e3f7" strokeWidth={8} strokeLinecap="round">
        <line x1={170} y1={140} x2={136} y2={200} />
        <line x1={170} y1={140} x2={204} y2={200} />
      </g>
      <rect x={80} y={14} width={180} height={126} rx={16} fill="#d4e3f7" />
      <rect x={80} y={6} width={180} height={126} rx={16} fill="#fff" />
      <Mark x={102} y={26} h={86} fill="#2b73c7" />
      <rect x={178} y={34} width={64} height={10} rx={5} fill="#d4e3f7" />
      <rect x={178} y={56} width={48} height={10} rx={5} fill="#62d27e" />
      <rect x={178} y={78} width={58} height={10} rx={5} fill="#d4e3f7" />
      <rect x={178} y={100} width={40} height={10} rx={5} fill="#ffd23f" />
      <Card x={232} y={92} w={68} h={74} fill="#ffd23f" lip="#e3b800" tilt={10}>
        <text
          direction="ltr"
          x={266}
          y={124}
          textAnchor="middle"
          fontFamily={LETTER_FONT}
          fontSize={24}
          fontWeight={800}
          fill="#8a5a00"
        >
          ?
        </text>
        <rect x={246} y={138} width={40} height={7} rx={3.5} fill="#fff" opacity={0.85} />
      </Card>
    </svg>
  );
}

/** To-do list: a clipboard with the mark at the top, two tasks ticked and one to go, a pencil. */
export function TodoCardArt() {
  const row = (y: number, done: boolean, w: number) => (
    <g key={y}>
      {done ? (
        <>
          <rect x={150} y={y} width={22} height={22} rx={7} fill="#62d27e" />
          <path
            d={`M155 ${y + 11}l4 4 8-8`}
            fill="none"
            stroke="#fff"
            strokeWidth={3.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : (
        <rect
          x={151.5}
          y={y + 1.5}
          width={19}
          height={19}
          rx={6}
          fill="#fff"
          stroke="#c9d3e4"
          strokeWidth={3}
        />
      )}
      <rect x={180} y={y + 7} width={w} height={8} rx={4} fill={done ? "#c9d3e4" : "#e3ebf7"} />
    </g>
  );
  return (
    <svg
      viewBox="70 0 220 240"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
      focusable="false"
    >
      <Shadow />
      <rect x={124} y={16} width={136} height={170} rx={16} fill="#e3b800" />
      <rect x={124} y={10} width={136} height={170} rx={16} fill="#ffd23f" />
      <rect x={136} y={28} width={112} height={142} rx={10} fill="#fff" />
      <rect x={168} y={2} width={48} height={20} rx={8} fill="#d4e3f7" />
      <Mark x={177} y={34} h={40} fill="#2b73c7" />
      {row(86, true, 52)}
      {row(114, true, 40)}
      {row(142, false, 48)}
      <g transform="rotate(24 112 100)">
        <rect x={102} y={44} width={18} height={96} rx={4} fill="#3fae5c" />
        <rect x={99} y={44} width={18} height={96} rx={4} fill="#62d27e" />
        <rect x={99} y={36} width={18} height={14} rx={6} fill="#ff6b8a" />
        <path d="M99 140h18l-9 18Z" fill="#ffe7b0" />
        <path d="M105 152h6l-3 6Z" fill="#1d1640" />
      </g>
    </svg>
  );
}

/** Exam schedule: a calendar page with the mark on its band, one day circled, and an A+. */
export function ExamsCardArt() {
  const days = [];
  for (let j = 0; j < 3; j += 1)
    for (let i = 0; i < 4; i += 1)
      days.push(
        <rect
          key={`${i}-${j}`}
          x={112 + i * 32}
          y={86 + j * 26}
          width={22}
          height={17}
          rx={5}
          fill={i === 2 && j === 1 ? "#ffe1e2" : "#e3ebf7"}
        />,
      );
  return (
    <svg
      viewBox="62 0 236 240"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
      focusable="false"
    >
      <Shadow />
      <rect x={96} y={20} width={160} height={150} rx={18} fill="#d4e3f7" />
      <rect x={96} y={14} width={160} height={150} rx={18} fill="#fff" />
      <path d="M114 14H238a18 18 0 0 1 18 18V66H96V32a18 18 0 0 1 18-18Z" fill="#ff5a5f" />
      <rect x={124} y={2} width={12} height={26} rx={6} fill="#d4e3f7" />
      <rect x={216} y={2} width={12} height={26} rx={6} fill="#d4e3f7" />
      <Mark x={163} y={22} h={38} fill="#fff" />
      {days}
      <circle cx={187} cy={120} r={18} fill="none" stroke="#ff5a5f" strokeWidth={4.5} />
      <circle cx={262} cy={58} r={26} fill="#e3b800" />
      <circle cx={262} cy={53} r={26} fill="#ffd23f" />
      <text
        direction="ltr"
        x={262}
        y={61}
        textAnchor="middle"
        fontFamily={LETTER_FONT}
        fontSize={21}
        fontWeight={800}
        fill="#7a3d00"
      >
        A+
      </text>
    </svg>
  );
}

/** Shared flashcards: three cards passed around, the mark on the front one, a share arrow above. */
export function SharedCardArt() {
  return (
    <svg
      viewBox="40 0 280 240"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
      focusable="false"
    >
      <Shadow />
      <Card x={86} y={50} w={88} h={118} fill="#62d27e" lip="#3fae5c" tilt={-16}>
        <rect x={100} y={70} width={44} height={8} rx={4} fill="#fff" opacity={0.75} />
      </Card>
      <Card x={186} y={50} w={88} h={118} fill="#ffd23f" lip="#e3b800" tilt={16}>
        <rect x={200} y={70} width={44} height={8} rx={4} fill="#fff" opacity={0.8} />
      </Card>
      <Card x={134} y={40} w={92} h={128} fill="#fff" lip="#d4e3f7">
        <Mark x={151} y={56} h={78} fill="#2b73c7" />
      </Card>
      <path
        d="M100 40C130 2 230 2 260 36"
        fill="none"
        stroke="#ffd23f"
        strokeWidth={9}
        strokeLinecap="round"
      />
      <path d="M246 36L270 48L272 22Z" fill="#ffd23f" strokeLinejoin="round" />
    </svg>
  );
}

/** Classrooms and groups: a shared folder with the mark, its cards peeking out, and a members badge. */
export function SpacesCardArt() {
  return (
    <svg
      viewBox="50 0 260 240"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
      focusable="false"
    >
      <Shadow />
      <Card x={112} y={12} w={76} h={96} fill="#62d27e" lip="#3fae5c" tilt={-10} />
      <Card x={176} y={12} w={76} h={96} fill="#fff" lip="#d4e3f7" tilt={8}>
        <rect x={190} y={32} width={44} height={8} rx={4} fill="#d4e3f7" />
        <rect x={190} y={48} width={32} height={8} rx={4} fill="#d4e3f7" />
      </Card>
      <path d="M96 58h56l12 14h104a12 12 0 0 1 12 12v84H96Z" fill="#e3b800" />
      <path d="M96 72h184v90a12 12 0 0 1-12 12H108a12 12 0 0 1-12-12Z" fill="#ffd23f" />
      <Mark x={166} y={84} h={68} fill="#fff" />
      <circle cx={270} cy={64} r={24} fill="#3fae5c" />
      <circle cx={270} cy={59} r={24} fill="#62d27e" />
      {[-9, 0, 9].map((dx) => (
        <circle key={dx} cx={270 + dx} cy={59} r={3.5} fill="#fff" />
      ))}
    </svg>
  );
}

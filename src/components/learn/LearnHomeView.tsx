import { memo, useMemo, useRef, type ComponentType, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  ExamsCardArt,
  FlashcardsCardArt,
  LectureCardArt,
  LessonsCardArt,
  SharedCardArt,
  SpacesCardArt,
  TalkCardArt,
  TodoCardArt,
} from "./PlayCardArt";
import { useLearnSection } from "./useLearnSection";
import { TOOLS, type ToolDef } from "@/lib/site-tools";

type Lang = "en" | "ar";
export type Bi = { en: string; ar: string };

type Row = {
  key: string;
  name: Bi;
  line: Bi;
  to: string;
  params?: Record<string, string>;
  search?: Record<string, string>;
  ai?: boolean;
  chip?: Bi | null;
};

type SectionDef = { id: string; title: Bi; rows: Row[] };

const SECTION_IDS = ["rita", "study", "together"] as const;

function rowOf(tool: ToolDef): Row {
  return {
    key: tool.key,
    name: tool.name,
    line: tool.line,
    to: tool.to,
    params: tool.params,
    ai: tool.column === "ai",
  };
}

const tool = (key: string) => TOOLS.find((t) => t.key === key)!;

/**
 * Every destination in one list, in three sections: Uzywa, the learner's own study space (cards,
 * lectures and their plan, four equal cards) and studying with others.
 */
function buildSections(chips: { flashcards: Bi | null; lessons: Bi | null }): SectionDef[] {
  return [
    {
      id: "rita",
      title: { en: "Talk to Uzywa", ar: "تحدث مع يوزيوا" },
      rows: [
        {
          key: "rita-conversations",
          name: { en: "Free conversation", ar: "محادثة حرة" },
          line: {
            en: "Talk about anything. Uzywa answers out loud and corrects you gently.",
            ar: "تحدث عن أي شيء. يوزيوا ترد بصوتها وتصحح لك بلطف.",
          },
          to: "/rita-conversations",
        },
        {
          key: "rita-lessons",
          name: { en: "Lessons", ar: "الدروس" },
          line: {
            en: "Short lessons with clear goals. Earn stars as you reach them.",
            ar: "دروس قصيرة بأهداف واضحة. اكسب نجومًا كلما حققتها.",
          },
          to: "/rita-lessons",
          chip: chips.lessons,
        },
      ],
    },
    {
      id: "study",
      title: { en: "Study and plan with your own material", ar: "ادرس ونظّم وقتك بمادتك الخاصة" },
      rows: [
        { ...rowOf(tool("flashcards")), chip: chips.flashcards },
        rowOf(tool("lecture-lab")),
        rowOf(tool("todo")),
        rowOf(tool("exams")),
      ],
    },
    {
      id: "together",
      title: { en: "Study together", ar: "ادرس مع غيرك" },
      rows: [rowOf(tool("shared-decks")), rowOf(tool("spaces"))],
    },
  ];
}

const RAIL: { id: (typeof SECTION_IDS)[number]; label: Bi }[] = [
  { id: "rita", label: { en: "Talk to Uzywa", ar: "تحدث مع يوزيوا" } },
  { id: "study", label: { en: "My study space", ar: "مساحتي الدراسية" } },
  { id: "together", label: { en: "Together", ar: "مع غيري" } },
];

function SideList({
  lang,
  rail,
  active,
  onChoose,
}: {
  lang: Lang;
  rail: typeof RAIL;
  active: string;
  onChoose: (id: string) => void;
}) {
  return (
    <nav aria-label={lang === "ar" ? "أقسام التعلم" : "Learning sections"} className="uz-rail">
      {rail.map(({ id, label }) => (
        <a
          key={id}
          href={`#${id}`}
          onClick={(event) => {
            event.preventDefault();
            onChoose(id);
          }}
          aria-current={active === id ? "page" : undefined}
          aria-controls={`learn-panel-${id}`}
          className="uz-rail-item"
        >
          {label[lang]}
        </a>
      ))}
    </nav>
  );
}

type Play = { Art: ComponentType; go: Bi; line?: Bi };

/**
 * Destinations already redesigned as game cards (two or three at a time). The rest keep the
 * monochrome tile until their turn.
 */
/** A destination added later, before its own drawing is made. */
const FALLBACK: Play = { Art: FlashcardsCardArt, go: { en: "Open", ar: "افتح" } };

const PLAY: Record<string, Play> = {
  "rita-conversations": {
    Art: TalkCardArt,
    go: { en: "Start talking", ar: "ابدأ الحديث" },
  },
  "rita-lessons": {
    Art: LessonsCardArt,
    go: { en: "Start", ar: "ابدأ" },
    line: { en: "Short lessons with clear goals.", ar: "دروس قصيرة بأهداف واضحة." },
  },
  flashcards: { Art: FlashcardsCardArt, go: { en: "Study", ar: "ادرس" } },
  "lecture-lab": { Art: LectureCardArt, go: { en: "Start", ar: "ابدأ" } },
  todo: { Art: TodoCardArt, go: { en: "Plan", ar: "خطّط" } },
  exams: { Art: ExamsCardArt, go: { en: "Open", ar: "افتح" } },
  "shared-decks": { Art: SharedCardArt, go: { en: "Browse", ar: "تصفّح" } },
  spaces: { Art: SpacesCardArt, go: { en: "Open", ar: "افتح" } },
};

/**
 * A game card: one solid colour, a big centred title, one line, the drawing at the bottom and a
 * white button with a lip over the bottom of the drawing.
 */
function PlayCard({
  row,
  play,
  lang,
  lead = false,
  title,
}: {
  row: Row;
  play: Play;
  lang: Lang;
  lead?: boolean;
  title?: ReactNode;
}) {
  return (
    <Link
      to={row.to}
      params={row.params as never}
      search={row.search as never}
      data-learn-row={row.key}
      data-lead={lead || undefined}
      className="uz-play"
    >
      {title ?? <span className="uz-play-title">{row.name[lang]}</span>}
      <span className="uz-play-line">{(play.line ?? row.line)[lang]}</span>
      {row.ai || row.chip ? (
        <span className="uz-play-pills">
          {row.ai ? <span className="uz-play-pill">AI</span> : null}
          {row.chip ? <span className="uz-play-pill">{row.chip[lang]}</span> : null}
        </span>
      ) : null}
      <span className="uz-play-art" aria-hidden="true">
        <play.Art />
      </span>
      <span className="uz-play-btn">{play.go[lang]}</span>
    </Link>
  );
}

/** One destination, as its game card (the first of a section is wider). */
function ToolTile({ row, lang, lead }: { row: Row; lang: Lang; lead: boolean }) {
  return <PlayCard row={row} play={PLAY[row.key] ?? FALLBACK} lang={lang} lead={lead} />;
}

/** Uzywa's two cards: free talk (the section's heading) and lessons. */
function RitaStage({ section, lang }: { section: SectionDef; lang: Lang }) {
  const talk = section.rows.find((row) => row.key === "rita-conversations");
  const lessons = section.rows.find((row) => row.key === "rita-lessons");
  return (
    <section aria-labelledby="rita-title" className="uz-pane uz-rita">
      {talk ? (
        <PlayCard
          row={talk}
          play={PLAY[talk.key]}
          lang={lang}
          title={
            <h2 id="rita-title" className="uz-play-title">
              {lang === "ar" ? "محادثة حرة مع يوزيوا" : "Free talk with Uzywa"}
            </h2>
          }
        />
      ) : null}
      {lessons ? <ToolTile row={lessons} lang={lang} lead={false} /> : null}
    </section>
  );
}

const Section = memo(function Section({ section, lang }: { section: SectionDef; lang: Lang }) {
  if (section.id === "rita") return <RitaStage section={section} lang={lang} />;
  return (
    <section aria-labelledby={`${section.id}-title`} className="uz-pane">
      <h2 id={`${section.id}-title`} className="uz-section-title">
        {section.title[lang]}
      </h2>
      {/* Equal cards, two to a row: no wide first card, so the grid stays even. */}
      <ul className="uz-tiles" data-count={section.rows.length} data-even="">
        {section.rows.map((row) => (
          <li key={row.key}>
            <ToolTile row={row} lang={lang} lead={false} />
          </li>
        ))}
      </ul>
    </section>
  );
});

// Keep visited panels mounted: returning to a section reuses its decoded images and DOM.
// Only the current panel is visible or keyboard reachable.
export function LearnSections({
  lang,
  chips,
}: {
  lang: Lang;
  chips: { flashcards: Bi | null; lessons: Bi | null };
}) {
  const sections = useMemo(() => buildSections(chips), [chips]);
  const rail = RAIL;
  const ids: readonly string[] = SECTION_IDS;
  const { active, visited, choose } = useLearnSection(ids);
  const content = useRef<HTMLDivElement>(null);

  function select(id: string) {
    if (id === active) return;
    // A shorter section must not leave a scrolled page looking at its footer.
    // Read once before changing the panel; no animated height or competing smooth scroll.
    const top = content.current?.getBoundingClientRect().top;
    const header = content.current?.closest(".uz-learn")?.querySelector("header");
    const offset = (header?.getBoundingClientRect().height ?? 64) + 24;
    if (top != null && top < offset) {
      window.scrollTo({ top: Math.max(0, window.scrollY + top - offset), behavior: "instant" });
    }
    choose(id);
  }

  return (
    <div className="uz-learn-grid" ref={content} dir={lang === "ar" ? "rtl" : "ltr"}>
      <SideList lang={lang} rail={rail} active={active} onChoose={select} />
      <div className="uz-panels">
        {sections
          .filter((section) => ids.includes(section.id))
          .map((section) => {
            const current = section.id === active;
            return (
              <div
                key={section.id}
                id={`learn-panel-${section.id}`}
                className="uz-panel"
                hidden={!current}
                inert={!current}
                aria-hidden={!current}
              >
                {visited.has(section.id) || current ? (
                  <Section section={section} lang={lang} />
                ) : null}
              </div>
            );
          })}
      </div>
    </div>
  );
}

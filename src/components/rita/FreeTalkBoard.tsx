// The free conversation's grammar board (Dec 2026). A grammar rule Uzyra explains is written here,
// beside the chat on a wide screen and in a sheet from below on a phone, laid out by the lessons'
// own guide template (GuideFrame, free-talk-board.ts). Empty when the call starts, with a few rules
// to ask for. The study circle (Emith) works on it as in the lessons, without the whiteboard: the
// word window, flashcards and exercises on the page, and the slices Uzyra answers aloud in the call
// (in the whiteboard's place on the wheel, «جرّبها بصوتك»).
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Download, Mic, PenLine } from "lucide-react";
import { GuideFrame, type GuideFrameHandle } from "@/components/rita-study/GuideFrame";
import { FloatingOrb, type OrbState } from "@/components/rita-study/FloatingOrb";
import { RadialMenu, type RadialHandle } from "@/components/rita-study/RadialMenu";
import { FloatingWindow, WindowDots } from "@/components/rita-study/FloatingWindow";
import { StudyPracticeBody, type PracticeView } from "@/components/rita-study/StudyPracticePanel";
import {
  actionItem,
  KIND_LABEL,
  LANGUAGE_NAMES,
  languageFromId,
  languageItems,
  RING_ACTIONS,
  RULE_NO_CARDS,
  WHEEL_COLORS,
  WHEEL_REASONS,
  type RadialItem,
} from "@/components/rita-study/radial-items";
import {
  markSelection,
  readSelection,
  type PageSelection,
} from "@/components/rita-study/selection";
import { attachTechSelect, drawSelectionFx } from "@/components/rita-study/tech-select";
import { installSoundUnlock, setSoundOn, soundOn } from "@/components/rita-study/tech-sound";
import { snapToEdge, type OrbPosition } from "@/components/rita-study/orb-position";
import { useEmithServerFn } from "@/hooks/useEmithServerFn";
import { useExplanationLanguage } from "@/hooks/useExplanationLanguage";
import { toast } from "@/lib/toast";
import { boardMakeCards, boardMakeMcq } from "@/lib/free-talk-board.functions";
import {
  BOARD_SIDE_MIN,
  boardSuggestions,
  circleLine,
  VOICE_SLICES,
  type FreeBoard,
  type VoiceSlice,
} from "@/lib/free-talk-board";
import { guideSegmentMap, normalizeStudyText, type GuideSegment } from "@/lib/guides/guide-blocks";
import { renderGuideHtml } from "@/lib/guides/guide-html";
import type { LearningItem } from "@/lib/rita-learning";
import { MAX_PHRASE_CHARS } from "@/lib/rita-phrase";
import {
  availableActions,
  classifySelection,
  type PracticeAction,
  type StudyAction,
} from "@/lib/study/study-actions";
import { resolveSelection } from "@/lib/study/study-resolve";
import {
  cardStylesFor,
  PRACTICE_NOTE,
  practiceTitle,
  type CardStyle,
  type StudyCard,
} from "@/lib/study/study-practice";
import { UzyraWordmark } from "@/components/brand/UzyraWordmark";
import { PhraseDialog } from "./PhraseDialog";
import { RitaSheet } from "./RitaSheet";
import "./free-talk-board.css";

/** Where the board is: beside the chat (a wide screen) or in a sheet that slides up (a phone). */
export type BoardSide = "side" | "sheet";

/** Wide screens get the board beside the chat. False until measured, so a phone never flashes it. */
export function useBoardSide(): BoardSide {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const query = window.matchMedia(`(min-width: ${BOARD_SIDE_MIN}px)`);
    const update = () => setWide(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return wide ? "side" : "sheet";
}

const ORB_KEY = "uzyra-board-orb";
/** Bottom left of the board, away from where a line starts. */
const BOARD_ORB: OrbPosition = { x: 0.04, y: 0.9 };

function readOrb(): OrbPosition {
  try {
    const raw = JSON.parse(window.localStorage.getItem(ORB_KEY) ?? "null") as unknown;
    if (raw && typeof raw === "object") {
      const { x, y } = raw as Record<string, unknown>;
      if (typeof x === "number" && typeof y === "number") return { x, y };
    }
  } catch {
    /* the default place */
  }
  return BOARD_ORB;
}

const VOICE_REASON = "ابدأ المكالمة، ويوزرا بتجاوبك بالصوت";
const BUSY_REASON = "استنّى لحد ما يخلص تجهيز التدريب الحالي";

/**
 * The board's wheel: the lessons' eight places and colours. The lessons' whiteboard place (on top)
 * says it aloud in the call instead; the slices Uzyra answers aloud need the call.
 */
function boardRing(options: {
  actions: StudyAction[];
  kind?: string;
  live: boolean;
  making: boolean;
}): RadialItem[] {
  const { actions, live, making } = options;
  const usable = actions.some((action) => action !== "report");
  const ruleLike = options.kind === "rule" || options.kind === "arabic_only";
  return RING_ACTIONS.map((action) => {
    if (action === "explain")
      return {
        id: "try_aloud",
        label: VOICE_SLICES.try_aloud,
        Icon: Mic,
        color: WHEEL_COLORS.explain,
        disabled: !live || !usable,
        disabledReason: live ? "حدّد كلمة أو جملة أو قاعدة من اللوح" : VOICE_REASON,
      };
    const voice = action in VOICE_SLICES;
    const practice = action === "make_cards" || action === "make_mcq";
    const fits = actions.includes(action);
    return {
      ...actionItem(action),
      disabled: !fits || (voice && !live) || (practice && making),
      disabledReason:
        fits && voice && !live
          ? VOICE_REASON
          : fits && practice && making
            ? BUSY_REASON
            : action === "make_cards" && ruleLike
              ? RULE_NO_CARDS
              : (WHEEL_REASONS[action] ?? "حدّد كلمة أو جملة"),
    };
  });
}

/** Prints the board with the lessons' print layout (the browser saves it as a PDF). */
function printBoard(board: FreeBoard) {
  if (!board.content) return;
  const html = renderGuideHtml(board.content, {
    draft: false,
    fontBase: `${window.location.origin}/fonts/guides/`,
  });
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0;opacity:0;pointer-events:none";
  document.body.appendChild(frame);
  const done = () => window.setTimeout(() => frame.remove(), 1000);
  frame.onload = () => {
    try {
      const win = frame.contentWindow;
      if (!win) throw new Error("no frame");
      win.addEventListener("afterprint", done, { once: true });
      // Fonts first, so the page prints in the guide's own type.
      void Promise.resolve(win.document.fonts?.ready).then(() => {
        win.focus();
        win.print();
      });
    } catch {
      done();
      toast.message("ما قدرت أفتح الطباعة هون.");
    }
  };
  frame.srcdoc = html;
}

export type BoardProps = {
  boards: FreeBoard[];
  /** Uzyra is writing a new board right now. */
  writing: boolean;
  activeId: string | null;
  onActive: (id: string) => void;
  side: BoardSide;
  /** The call is on: the slices Uzyra answers aloud and the rules to ask for work. */
  live: boolean;
  /** Sends a line to Uzyra in the call, as if the learner had typed it. */
  onAsk: (text: string) => void;
  /** The language being learned ("en", "de"…), for the rules to ask for. */
  learning: string | null;
  /** The sheet's way back to the chat (phones). */
  onClose?: () => void;
  /** The word window plays a voice: the page keeps the microphone from hearing it. */
  phrasePlaying?: (playing: boolean) => void;
  /** A word from the word window goes to the learner's list. */
  onWord?: (item: LearningItem) => void;
  /** Shown at the foot of the sheet (the call's state, the way back). */
  footer?: ReactNode;
};

/** The board itself: its tabs, the sheet, and the circle on it. */
export function FreeTalkBoard({
  boards,
  writing,
  activeId,
  onActive,
  side,
  live,
  onAsk,
  learning,
  onClose,
  phrasePlaying,
  onWord,
  footer,
}: BoardProps) {
  const active = boards.find((board) => board.id === activeId) ?? boards[boards.length - 1] ?? null;
  // While a new board is written, the tab for it waits at the end and the writing shows.
  const showing = writing ? null : active;
  const content = showing?.content ?? null;

  const frame = useRef<GuideFrameHandle | null>(null);
  const work = useRef<HTMLDivElement | null>(null);
  const orbButton = useRef<HTMLButtonElement | null>(null);
  const radial = useRef<RadialHandle | null>(null);
  const stopSelect = useRef<(() => void) | null>(null);
  const [selection, setSelection] = useState<PageSelection | null>(null);
  const selectionRef = useRef<PageSelection | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuOpenRef = useRef(false);
  menuOpenRef.current = menuOpen;
  const [ringMode, setRingMode] = useState<"main" | "language">("main");
  const explanation = useExplanationLanguage();
  const [orb, setOrb] = useState<OrbPosition>(BOARD_ORB);
  const [movingOrb, setMovingOrb] = useState(false);
  const [openedByKey, setOpenedByKey] = useState(false);
  const [sound, setSound] = useState(true);
  const [phrase, setPhrase] = useState<{ text: string; context: string } | null>(null);

  useEffect(() => {
    setOrb(readOrb());
    setSound(soundOn());
    return installSoundUnlock();
  }, []);
  useEffect(() => {
    if (!menuOpen) setRingMode("main");
  }, [menuOpen]);
  useEffect(() => () => stopSelect.current?.(), []);

  const keepSelection = useCallback((next: PageSelection | null) => {
    selectionRef.current = next;
    setSelection(next);
    markSelection(frame.current?.window() ?? null, next?.range ?? null);
    drawSelectionFx(frame.current?.document() ?? null, next?.range ?? null);
  }, []);
  const clearSelection = useCallback(() => {
    frame.current?.document()?.getSelection()?.removeAllRanges();
    keepSelection(null);
  }, [keepSelection]);

  // Another board (or the writing) on screen: the old selection and menu go.
  const shownId = showing?.id ?? "";
  useEffect(() => {
    selectionRef.current = null;
    setSelection(null);
    setMenuOpen(false);
    setPhrase(null);
  }, [shownId]);

  const segments = useMemo(
    () => (content ? guideSegmentMap(content) : new Map<string, GuideSegment>()),
    [content],
  );
  const selected = useMemo(() => {
    if (!selection) return null;
    const pieces = selection.segIds
      .map((id) => segments.get(id))
      .filter((piece): piece is NonNullable<typeof piece> => Boolean(piece));
    const kind = classifySelection({ exact: selection.exact, segments: pieces });
    const section = pieces.find((piece) => piece.section)?.section ?? "";
    return { kind, section };
  }, [segments, selection]);
  const actions: StudyAction[] =
    selected && selection
      ? availableActions(selected.kind).filter(
          (action) =>
            action !== "meaning" ||
            (/[A-Za-zÀ-ÿ]/.test(selection.exact) &&
              selection.exact.length <= MAX_PHRASE_CHARS &&
              selected.kind !== "table_cells"),
        )
      : [];

  // The board is drawn: selecting on it works as on a lesson (pen, finger and mouse land on the
  // page's layer over the sheet; the finished selection comes back here).
  const onGuideLoad = useCallback(
    (doc: Document) => {
      stopSelect.current?.();
      stopSelect.current = null;
      const handle = frame.current;
      const layer = handle?.layer();
      if (handle && layer) {
        stopSelect.current = attachTechSelect({
          doc,
          layer,
          toSheet: (x, y) => handle.toSheet(x, y),
          onChange: (range) => {
            if (!range) {
              if (!menuOpenRef.current) keepSelection(null);
              return;
            }
            const next = readSelection(doc);
            if (next) keepSelection(next);
          },
        });
      }
      let picking = 0;
      doc.addEventListener("selectionchange", () => {
        window.clearTimeout(picking);
        picking = window.setTimeout(() => {
          const next = readSelection(doc);
          if (next) {
            keepSelection(next);
            return;
          }
          if (!menuOpenRef.current && doc.getSelection()?.isCollapsed) keepSelection(null);
        }, 120);
      });
    },
    [keepSelection],
  );

  const moveOrb = useCallback((next: OrbPosition) => {
    setOrb(next);
    try {
      window.localStorage.setItem(ORB_KEY, JSON.stringify(next));
    } catch {
      /* this visit only */
    }
  }, []);

  // ---- flashcards and exercises, in the floating window (one Emith request each) ----
  const cardsFn = useEmithServerFn(boardMakeCards);
  const mcqFn = useEmithServerFn(boardMakeMcq);
  const [making, setMaking] = useState<PracticeAction | null>(null);
  const [practiceView, setPracticeView] = useState<PracticeView | null>(null);
  const practiceVersion = useRef(0);
  const lastPractice = useRef<{
    quote: string;
    context: string;
    title: string;
    cards: Partial<Record<CardStyle, StudyCard[]>>;
  } | null>(null);
  const [win, setWin] = useState<{
    at: { x: number; y: number };
    shown: boolean;
    reveal: number;
  } | null>(null);
  useEffect(
    () => () => {
      practiceVersion.current += 1;
    },
    [],
  );

  function openWindow() {
    const box = work.current;
    const at = box ? { x: orb.x * box.clientWidth, y: orb.y * box.clientHeight } : { x: 0, y: 0 };
    setWin((current) =>
      current
        ? {
            ...current,
            at: current.shown ? current.at : at,
            shown: true,
            reveal: current.reveal + 1,
          }
        : { at, shown: true, reveal: 0 },
    );
  }

  async function practice(action: PracticeAction, retry = false, wanted?: CardStyle) {
    if (making) return;
    let source = retry ? lastPractice.current : null;
    if (!source) {
      const sel = selectionRef.current;
      if (!sel || !content || !showing) return;
      const resolved = resolveSelection(content, sel, action);
      if (!resolved.ok) {
        toast.message("حدّد جزء من اللوح مرة ثانية.");
        return;
      }
      source = {
        quote: resolved.quote,
        context: resolved.context,
        title: showing.title,
        cards: {},
      };
    }
    lastPractice.current = source;
    const made = source.cards;
    const styles = action === "make_cards" ? cardStylesFor(source.quote) : undefined;
    const style = styles ? (wanted && styles.includes(wanted) ? wanted : styles[0]) : undefined;
    const counts = () =>
      Object.fromEntries(Object.entries(made).map(([key, list]) => [key, list?.length ?? 0]));
    const base = {
      action,
      cards: [] as StudyCard[],
      questions: [],
      message: "",
      source: { title: source.title, quote: source.quote },
      style,
      styles,
    };
    if (style && made[style]) {
      setPracticeView({
        ...base,
        id: crypto.randomUUID(),
        status: "ready",
        cards: made[style]!,
        counts: counts(),
      });
      openWindow();
      return;
    }
    const version = ++practiceVersion.current;
    setMenuOpen(false);
    setPhrase(null);
    openWindow();
    setMaking(action);
    setPracticeView({ ...base, id: crypto.randomUUID(), status: "loading", counts: counts() });
    const data = {
      quote: source.quote,
      context: source.context,
      ...(style ? { style } : {}),
    };
    try {
      if (action === "make_cards") {
        const result = await cardsFn({ data });
        if (version !== practiceVersion.current) return;
        if (result.ok && style) made[style] = result.cards;
        setPracticeView(
          (view) =>
            view &&
            (result.ok
              ? { ...view, status: "ready", cards: result.cards, counts: counts() }
              : { ...view, status: "error", message: result.message, code: result.code }),
        );
      } else {
        const result = await mcqFn({ data });
        if (version !== practiceVersion.current) return;
        setPracticeView(
          (view) =>
            view &&
            (result.ok
              ? { ...view, status: "ready", questions: result.questions }
              : { ...view, status: "error", message: result.message, code: result.code }),
        );
      }
    } catch {
      if (version === practiceVersion.current)
        setPracticeView(
          (view) =>
            view && {
              ...view,
              status: "error",
              message: "ما زبطت هالمرة. جرّب مرة ثانية.",
              code: "failed",
            },
        );
    } finally {
      if (version === practiceVersion.current) setMaking(null);
    }
  }

  function ringPick(id: string) {
    if (id === "lang") return setRingMode("language");
    if (id === "lang:back") return setRingMode("main");
    const language = languageFromId(id);
    if (language) {
      explanation.setValue(language);
      setRingMode("main");
      return;
    }
    const sel = selectionRef.current;
    if (!sel || !content) return;
    if (id in VOICE_SLICES) {
      // Uzyra answers aloud in the call; the request shows in the chat as the learner's line.
      if (!live || (id !== "try_aloud" && !actions.includes(id as StudyAction))) return;
      setMenuOpen(false);
      onAsk(circleLine(id as VoiceSlice, normalizeStudyText(sel.exact), explanation.value));
      clearSelection();
      return;
    }
    const action = id as StudyAction;
    if (!actions.includes(action)) {
      if (
        action === "make_cards" &&
        (selected?.kind === "rule" || selected?.kind === "arabic_only")
      )
        toast.message(RULE_NO_CARDS);
      return;
    }
    if (action === "make_cards" || action === "make_mcq") return void practice(action);
    if (action === "meaning") {
      const resolved = resolveSelection(content, sel, "meaning");
      if (!resolved.ok) {
        toast.message("حدّد كلمة أو عبارة قصيرة من اللوح مرة ثانية.");
        return;
      }
      setMenuOpen(false);
      setPhrase({ text: resolved.quote, context: resolved.context });
    }
  }

  const orbState: OrbState = making ? "busy" : selection ? "armed" : "idle";
  const sectionLabel = selected?.section ? `القسم ${selected.section.replace(/^s/, "")}` : "";
  const windowTitle = practiceView ? practiceTitle(practiceView) : "اللوح";
  const suggestions = boardSuggestions(learning);

  return (
    <div className="edith-premium ft-board-inner" dir="rtl">
      <header className="ft-board-head">
        <span className="ft-board-name">
          <span className="ft-board-pen" aria-hidden="true">
            <PenLine size={15} strokeWidth={2.2} />
          </span>
          <span className="ft-board-name-text">اللوح</span>
        </span>
        {(boards.length > 0 || writing) && (
          <div className="ft-board-tabs" role="tablist" aria-label="القواعد على اللوح">
            {boards.map((board) => (
              <button
                key={board.id}
                type="button"
                role="tab"
                aria-selected={!writing && board.id === active?.id}
                className="ft-board-tab"
                dir="auto"
                onClick={() => onActive(board.id)}
              >
                {board.title}
              </button>
            ))}
            {writing && (
              <span className="ft-board-tab is-writing" role="tab" aria-selected="true">
                <i aria-hidden="true" />
                عم تكتب…
              </span>
            )}
          </div>
        )}
        <span className="ft-board-gap" />
        {showing?.content && (
          <button
            type="button"
            className="ft-board-tool"
            onClick={() => printBoard(showing)}
            aria-label="نزّل القاعدة PDF"
          >
            <Download size={14} aria-hidden="true" />
            <span className="ft-board-tool-text">PDF</span>
          </button>
        )}
        {side === "sheet" && onClose && (
          <button
            type="button"
            className="ft-board-close"
            onClick={onClose}
            aria-label="سكّر اللوح"
          >
            {/* A sheet closes downwards. */}
            <ChevronDown size={18} aria-hidden="true" />
          </button>
        )}
      </header>

      <div ref={work} className="ft-board-work">
        {writing ? (
          <div className="ft-board-writing" role="status">
            <div className="ft-board-paper" aria-hidden="true">
              <i className="is-title" />
              <i />
              <i className="is-short" />
              <span className="ft-board-rows">
                <i />
                <i />
                <i />
              </span>
              <i />
              <i className="is-short" />
            </div>
            <p>
              <PenLine size={15} aria-hidden="true" /> يوزرا عم تكتب على اللوح…
            </p>
          </div>
        ) : showing?.content ? (
          <GuideFrame
            key={showing.id}
            ref={frame}
            content={showing.content}
            title={showing.title}
            reveal
            onLoad={onGuideLoad}
          />
        ) : showing ? (
          // Written in a way the guide template cannot lay out: Uzyra's sheet as it is.
          <div className="ft-board-plain">
            <RitaSheet sheet={showing.sheet} />
          </div>
        ) : (
          <div className="ft-board-empty">
            <div className="ft-board-sheet">
              <div className="ft-board-sheet-head" aria-hidden="true">
                <i />
                <UzyraWordmark size={11} />
              </div>
              <div className="ft-board-empty-body">
                <span className="ft-board-empty-icon" aria-hidden="true">
                  <PenLine size={28} strokeWidth={1.8} />
                </span>
                <h2>هون بتنكتب القواعد</h2>
                <p>
                  اطلب من يوزرا تشرحلك أي قاعدة، وبتكتبها هون مرتبة زي الدروس. بعدها حدّد أي جزء
                  منها واكبس على إيمث.
                </p>
                <div className="ft-board-asks">
                  {suggestions.map((text) => (
                    <button
                      key={text}
                      type="button"
                      className="ft-board-ask"
                      disabled={!live}
                      onClick={() => onAsk(text)}
                    >
                      <bdi>{text}</bdi>
                    </button>
                  ))}
                </div>
                {!live && <p className="ft-board-later">ابدأ المكالمة واطلبها بصوتك.</p>}
              </div>
            </div>
          </div>
        )}

        {win && practiceView && (
          <FloatingWindow
            title={windowTitle}
            variant="practice"
            origin={win.at}
            shown={win.shown}
            revealSignal={win.reveal}
            tabLabel="أظهر نافذة التدريب"
            onHidden={() => {
              setWin((current) => current && { ...current, shown: false });
              orbButton.current?.focus({ preventScroll: true });
            }}
          >
            <div className="edith-premium st-practice-window" dir="rtl">
              <p className="st-practice-window-note">{PRACTICE_NOTE}</p>
              <StudyPracticeBody
                key={practiceView.id}
                view={practiceView}
                onRetry={() => void practice(practiceView.action, true)}
                onSwitch={(action) => void practice(action, true)}
                onStyle={(style) => void practice("make_cards", true, style)}
                onClose={() => {
                  setWin(null);
                  orbButton.current?.focus({ preventScroll: true });
                }}
              />
            </div>
          </FloatingWindow>
        )}
        {win && !win.shown && (
          <WindowDots
            title={windowTitle}
            onShow={() => setWin((current) => current && { ...current, shown: true })}
            onClose={() => setWin(null)}
          />
        )}

        {showing?.content && (
          <>
            <FloatingOrb
              ref={orbButton}
              state={orbState}
              position={orb}
              onMove={moveOrb}
              open={menuOpen}
              onPress={(viaKey) => {
                setPhrase(null);
                setOpenedByKey(viaKey);
                setMenuOpen((open) => !open);
              }}
              onHoldStart={() => {
                setPhrase(null);
                setOpenedByKey(false);
                setMenuOpen(true);
              }}
              onHoldMove={(x, y, from) => radial.current?.hover(x, y, from)}
              onHoldEnd={(x, y, from) => radial.current?.release(x, y, from)}
              moving={movingOrb}
              onStopMoving={() => setMovingOrb(false)}
              label={selection ? "شو بدك نعمل بالتحديد؟" : "حدّد جزء من اللوح"}
            />
            <RadialMenu
              ref={radial}
              open={menuOpen}
              containerRef={work}
              orbRef={orbButton}
              orbKey={`${orb.x.toFixed(3)},${orb.y.toFixed(3)},${side},${showing.id}`}
              items={
                ringMode === "language"
                  ? languageItems(explanation.value)
                  : boardRing({ actions, kind: selected?.kind, live, making: Boolean(making) })
              }
              quote={selection?.exact ?? ""}
              meta={[sectionLabel, selected?.kind ? KIND_LABEL[selected.kind] : ""]
                .filter(Boolean)
                .join(" · ")}
              hasSelection={Boolean(selection) && ringMode === "main"}
              selectionHint={
                ringMode !== "main" || !selected
                  ? undefined
                  : selected.kind === "word"
                    ? "لتفكيك التركيب، حدّد جملة أو عبارة."
                    : selected.kind === "sentence"
                      ? "للمعنى أو سبب الصيغة، حدّد كلمة أو عبارة داخل الجملة."
                      : undefined
              }
              hint={
                ringMode === "language"
                  ? `يوزرا بتشرح بـ: ${LANGUAGE_NAMES[explanation.value]}`
                  : "حدّد كلمة أو جملة من اللوح، وبعدين اكبس على الدائرة."
              }
              canReport={false}
              onLanguage={ringMode === "main" ? () => setRingMode("language") : undefined}
              busy={false}
              sound={sound}
              autoFocus={openedByKey}
              onToggleSound={() => {
                setSoundOn(!sound);
                setSound(!sound);
              }}
              onPick={ringPick}
              onReport={() => undefined}
              onClear={clearSelection}
              onMoveOrb={() => {
                setMenuOpen(false);
                setMovingOrb(true);
              }}
              onPinOrb={() => moveOrb(snapToEdge(orb))}
              onResetOrb={() => moveOrb(BOARD_ORB)}
              onClose={() => setMenuOpen(false)}
            />
          </>
        )}
        {movingOrb && (
          <p role="status" className="ft-board-moving">
            حرّك الدائرة بالأسهم، وEnter أو Esc لما تخلص.
          </p>
        )}
        {phrase && (
          <PhraseDialog
            key={`${phrase.text}\n${phrase.context}`}
            phrase={phrase.text}
            context={phrase.context}
            compact
            onPlayingChange={phrasePlaying}
            onWord={onWord}
            onClose={() => {
              setPhrase(null);
              orbButton.current?.focus({ preventScroll: true });
            }}
          />
        )}
      </div>
      {footer}
    </div>
  );
}

/** The card in the chat where a rule would have been: what is on the board, one tap away. */
export function BoardCard({
  board,
  writing,
  side,
  onOpen,
}: {
  board: FreeBoard | undefined;
  writing: boolean;
  side: BoardSide;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      className="ft-board-card"
      data-writing={writing || undefined}
      onClick={onOpen}
      aria-label={
        writing ? "يوزرا عم تكتب على اللوح" : `افتح ${board?.title ?? "القاعدة"} على اللوح`
      }
    >
      <span className="ft-board-card-thumb" aria-hidden="true">
        <b />
        <i />
        <s>
          <u />
          <u />
        </s>
        <i />
        <i className="is-short" />
      </span>
      <span className="ft-board-card-text">
        <span className="ft-board-card-title" dir="auto">
          {writing ? "يوزرا عم تكتب…" : (board?.title ?? "القاعدة")}
        </span>
        <span className="ft-board-card-sub">
          {writing || !board?.parts
            ? "على اللوح"
            : board.parts === 1
              ? "جزء واحد"
              : board.parts === 2
                ? "جزئين"
                : `${board.parts.toLocaleString("ar-JO")} أجزاء`}
        </span>
      </span>
      {!writing && (
        <span className="ft-board-card-go">{side === "side" ? "على اللوح ←" : "افتح اللوح"}</span>
      )}
    </button>
  );
}

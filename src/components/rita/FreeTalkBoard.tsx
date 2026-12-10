// The free conversation's grammar board (Dec 2026). A grammar rule Uzywa explains, or a set of words
// she gives, is written here, beside the chat on a wide screen and in a sheet from below on a phone,
// laid out by the lessons' own guide template (GuideFrame, free-talk-board.ts). Empty when the call
// starts, with a few things to ask for. Selecting on it works as on a lesson; the selection goes to
// the study circle (Emith, FreeTalkEmith.tsx), which floats over the whole call and works on the
// chat too.
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from "react";
import { ChevronDown, Download, PenLine } from "lucide-react";
import { GuideFrame, type GuideFrameHandle } from "@/components/rita-study/GuideFrame";
import { markSelection, readSelection } from "@/components/rita-study/selection";
import { attachTechSelect, drawSelectionFx } from "@/components/rita-study/tech-select";
import { toast } from "@/lib/toast";
import { BOARD_SIDE_MIN, boardSuggestions, type FreeBoard } from "@/lib/free-talk-board";
import { BOARD_MAX_PIECES } from "@/lib/free-talk-emith";
import { renderGuideHtml } from "@/lib/guides/guide-html";
import { UzyraWordmark } from "@/components/brand/UzyraWordmark";
import type { BoardPick } from "./FreeTalkEmith";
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
  /** Uzywa is writing a new board right now. */
  writing: boolean;
  activeId: string | null;
  onActive: (id: string) => void;
  side: BoardSide;
  /** The call is on: the things to ask for work. */
  live: boolean;
  /** Sends a line to Uzywa in the call, as if the learner had typed it. */
  onAsk: (text: string) => void;
  /** The language being learned ("en", "de"…), for the things to ask for. */
  learning: string | null;
  /** The sheet's way back to the chat (phones). */
  onClose?: () => void;
  /** Shown at the foot of the sheet (the call's state, the way back). */
  footer?: ReactNode;
  /** Shown above the board's paper (Emith requests used up: no new boards in this call). */
  notice?: ReactNode;
  /** The selection on the board (or null), for the study circle. */
  onSelection?: (pick: BoardPick | null) => void;
  /** True while the circle's wheel is using the selection: it stays if the page loses it. */
  holdRef?: MutableRefObject<boolean>;
  /** The board's work area, where the circle floats while the sheet is open (phones). */
  workRef?: (node: HTMLDivElement | null) => void;
};

/** What the page can do to the board: clear its selection (a newer one was made in the chat). */
export type BoardHandle = { clearSelection: () => void };

/** The board itself: its tabs and the sheet. */
export const FreeTalkBoard = forwardRef<BoardHandle, BoardProps>(function FreeTalkBoard(
  {
    boards,
    writing,
    activeId,
    onActive,
    side,
    live,
    onAsk,
    learning,
    onClose,
    footer,
    notice,
    onSelection,
    holdRef,
    workRef,
  },
  ref,
) {
  const active = boards.find((board) => board.id === activeId) ?? boards[boards.length - 1] ?? null;
  // While a new board is written, the tab for it waits at the end and the writing shows.
  const showing = writing ? null : active;
  const showingRef = useRef(showing);
  showingRef.current = showing;

  const frame = useRef<GuideFrameHandle | null>(null);
  const stopSelect = useRef<(() => void) | null>(null);
  const report = useRef(onSelection);
  report.current = onSelection;
  // The circle's wheel is open on the selection: a tap that clears the frame's leaves it (iPhone).
  const hold = useRef(holdRef);
  hold.current = holdRef;

  useEffect(() => () => stopSelect.current?.(), []);

  const keepSelection = useCallback((next: ReturnType<typeof readSelection>) => {
    markSelection(frame.current?.window() ?? null, next?.range ?? null);
    drawSelectionFx(frame.current?.document() ?? null, next?.range ?? null);
    const board = showingRef.current;
    report.current?.(next && board ? { board, selection: next } : null);
  }, []);
  const clearSelection = useCallback(() => {
    frame.current?.document()?.getSelection()?.removeAllRanges();
    keepSelection(null);
  }, [keepSelection]);
  useImperativeHandle(ref, () => ({ clearSelection }), [clearSelection]);

  // Another board (or the writing) on screen, or the board gone: its selection goes.
  const shownId = showing?.id ?? "";
  useEffect(() => {
    report.current?.(null);
  }, [shownId]);
  useEffect(() => () => report.current?.(null), []);

  // The board is drawn: selecting on it works as on a lesson (pen, finger and mouse land on the
  // page's layer over the sheet; the finished selection comes back here). A whole table can be
  // selected (free-talk-emith.ts).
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
              if (!hold.current?.current) keepSelection(null);
              return;
            }
            const next = readSelection(doc, BOARD_MAX_PIECES);
            if (next) keepSelection(next);
          },
        });
      }
      let picking = 0;
      doc.addEventListener("selectionchange", () => {
        window.clearTimeout(picking);
        picking = window.setTimeout(() => {
          const next = readSelection(doc, BOARD_MAX_PIECES);
          if (next) {
            keepSelection(next);
            return;
          }
          if (!hold.current?.current && doc.getSelection()?.isCollapsed) keepSelection(null);
        }, 120);
      });
    },
    [keepSelection],
  );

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
          <div className="ft-board-tabs" role="tablist" aria-label="اللي على اللوح">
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
            aria-label="نزّل اللوح PDF"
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
      {notice}

      <div ref={workRef} className="ft-board-work">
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
              <PenLine size={15} aria-hidden="true" /> يوزيوا عم تكتب على اللوح…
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
          // Written in a way the guide template cannot lay out: Uzywa's sheet as it is.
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
                <h2>هون بتنكتب القواعد والكلمات</h2>
                <p>
                  اطلب من يوزيوا تشرحلك قاعدة أو تعطيك كلمات عن أي موضوع، وبتكتبها هون مرتبة زي
                  الدروس. حدّد أي جزء منها، أو من المحادثة، واكبس على إيمث.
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
      </div>
      {footer}
    </div>
  );
});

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
        writing ? "يوزيوا عم تكتب على اللوح" : `افتح ${board?.title ?? "القاعدة"} على اللوح`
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
          {writing ? "يوزيوا عم تكتب…" : (board?.title ?? "القاعدة")}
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

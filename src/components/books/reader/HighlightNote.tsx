// A highlight's note: a sheet from the bottom (on a phone the width of the screen, on an iPad or a
// computer a card above the bar), with the highlighted words, the note, the four colours, «حفظ»
// and, for a saved highlight, «امسح التظليل».
import { useEffect, useRef, useState, type CSSProperties } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Trash2 } from "lucide-react";
import {
  HIGHLIGHT_COLORS,
  HIGHLIGHT_COLOR_NAMES as COLOR_NAMES,
  HIGHLIGHT_LIMITS,
  type HighlightColor,
} from "@/lib/book-highlights";

export function HighlightNote({
  quote,
  color: startColor,
  note: startNote,
  saved,
  onSave,
  onDelete,
  onClose,
}: {
  quote: string;
  color: HighlightColor;
  note: string;
  /** A highlight already saved (it can be removed from here). */
  saved: boolean;
  onSave: (note: string, color: HighlightColor) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const [note, setNote] = useState(startNote);
  const [color, setColor] = useState<HighlightColor>(startColor);
  const anchor = useRef<HTMLSpanElement | null>(null);
  const field = useRef<HTMLTextAreaElement | null>(null);
  // Rendered inside the reader (not at the end of <body>), so the site's colour tokens apply.
  const [host, setHost] = useState<HTMLElement | null>(null);
  // On an iPad or a computer the card sits over the book's pane (not across Uzyra's column).
  const [place, setPlace] = useState<CSSProperties | undefined>(undefined);
  useEffect(() => {
    setHost(anchor.current?.closest<HTMLElement>(".edith-premium") ?? null);
    const measure = () => {
      const pane = document.querySelector(".bkr-pane")?.getBoundingClientRect();
      if (!pane || window.innerWidth < 600) return setPlace(undefined);
      const width = Math.min(480, pane.width - 32);
      setPlace({ left: pane.left + (pane.width - width) / 2, right: "auto", width, margin: 0 });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  return (
    <>
      <span ref={anchor} hidden />
      <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
        <Dialog.Portal container={host ?? undefined}>
          <Dialog.Overlay className="bkr-hn-veil" />
          <Dialog.Content
            className="bkr-hn"
            style={place}
            dir="rtl"
            aria-describedby={undefined}
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              const el = field.current;
              if (!el) return;
              el.focus({ preventScroll: true });
              el.setSelectionRange(el.value.length, el.value.length);
            }}
            onKeyDown={(event) => {
              // Keys typed in the note never turn the page.
              event.stopPropagation();
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                event.preventDefault();
                onSave(note, color);
              }
            }}
          >
            <span className="bkr-hn-grab" aria-hidden="true" />
            <Dialog.Title className="sr-only">الملاحظة</Dialog.Title>
            <blockquote className="bkr-hn-quote" data-color={color} dir="auto">
              {quote}
            </blockquote>
            <label className="sr-only" htmlFor="bkr-hn-text">
              الملاحظة
            </label>
            <textarea
              ref={field}
              id="bkr-hn-text"
              className="bkr-hn-text"
              dir="auto"
              rows={4}
              maxLength={HIGHLIGHT_LIMITS.note}
              placeholder="اكتب فكرتك عن هالجملة…"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
            <div className="bkr-hn-foot">
              <div className="bkr-hn-colors" role="radiogroup" aria-label="لون التظليل">
                {HIGHLIGHT_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={color === c}
                    aria-label={COLOR_NAMES[c]}
                    title={COLOR_NAMES[c]}
                    className="bkr-hn-dot"
                    data-color={c}
                    onClick={() => setColor(c)}
                  />
                ))}
              </div>
              <div className="bkr-hn-actions">
                {saved && (
                  <button
                    type="button"
                    className="bkr-icon"
                    aria-label="امسح التظليل"
                    title="امسح التظليل"
                    onClick={onDelete}
                  >
                    <Trash2 size={17} aria-hidden="true" />
                  </button>
                )}
                <button type="button" className="bkr-hn-save" onClick={() => onSave(note, color)}>
                  حفظ
                </button>
              </div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

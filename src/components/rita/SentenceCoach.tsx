// The free conversation's sentence panel (Dec 2026): a tap on the learner's own sentence. On the
// first open it shows the correction (when there is a mistake) and the casual way to say it; the
// slang and professional ways come only when their tab is tapped. An Arabic or mixed line («say»)
// shows how it is said in the language being learned. A line Uzywa did not mark is judged here,
// and that judgement becomes its mark (onVerdict). Each answer is one Emith
// request and is kept on the device (src/lib/sentence-coach.ts), so opening it again is free.
// Every way can be heard with the site's phrase voice. «احفظ» saves the correction and every way
// opened as flashcards into the conversation's sub-subject (CardPlacePicker, free-talk-cards.ts).
import { useEmithServerFn } from "@/hooks/useEmithServerFn";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, FolderPlus, Loader2, Square, Volume2, X } from "lucide-react";
import { CardPlacePicker } from "@/components/rita/CardPlacePicker";
import { cardsCountText, coachCards, type CardPlace } from "@/lib/free-talk-cards";
import { useStudySubjects } from "@/lib/use-study-subjects";
import { CARD_LIMIT, readCards, useCardsVersion, writeCards } from "@/lib/use-flashcards";
import { newCards, same } from "@/lib/study/practice-save";
import { coachSentence } from "@/lib/sentence-coach.functions";
import {
  COACH_STYLES,
  COACH_STYLE_LABELS,
  KEEP_COACH_ANSWERS,
  coachKey,
  type CoachAnswer,
  type CoachStyle,
} from "@/lib/sentence-coach";
import { verdictOf, type GrammarMark } from "@/lib/rita-grammar-mark";
import { guessPhraseLang } from "@/lib/rita-phrase";
import { LANGUAGE_CODE_PATTERN } from "@/lib/learning-language";
import { getPhraseAudio, playPhraseUrl, stopPhraseAudio } from "@/lib/phrase-cache";
import { Link } from "@tanstack/react-router";
import { useGroqRequests } from "@/hooks/useGroqRequests";
import { groqRequestLevel } from "@/lib/groq-requests";
import { ttsHeaders } from "@/lib/tts-auth";
import "./sentence-coach.css";

type Slot =
  | { state: "loading" }
  | { state: "ready"; answer: CoachAnswer }
  | { state: "failed"; message: string };

function readKept(key: string): CoachAnswer | null {
  try {
    const raw = window.localStorage.getItem(key);
    const value = raw ? (JSON.parse(raw) as { answer?: CoachAnswer }) : null;
    return value?.answer?.version ? value.answer : null;
  } catch {
    return null;
  }
}

function keep(key: string, answer: CoachAnswer) {
  try {
    window.localStorage.setItem(key, JSON.stringify({ at: Date.now(), answer }));
    const kept: [string, number][] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k?.startsWith("uzyra-coach:")) continue;
      try {
        kept.push([k, Number(JSON.parse(window.localStorage.getItem(k) ?? "{}").at) || 0]);
      } catch {
        kept.push([k, 0]);
      }
    }
    kept.sort((a, b) => a[1] - b[1]);
    for (const [k] of kept.slice(0, Math.max(0, kept.length - KEEP_COACH_ANSWERS)))
      window.localStorage.removeItem(k);
  } catch {
    /* kept for this visit only */
  }
}

export function SentenceCoach({
  messageId,
  sentence,
  mark,
  say = false,
  explanation,
  learning,
  onClose,
  onVerdict,
  onPlayingChange,
  place = null,
  onPlace,
}: {
  messageId: string;
  /** The learner's sentence, as Uzywa heard it. */
  sentence: string;
  mark: GrammarMark | null;
  /** Said in Arabic (or mixing Arabic in): shown in the language being learned. */
  say?: boolean;
  /** A line with no mark: the first answer's judgement, to show and save under the line. */
  onVerdict?: (mark: GrammarMark) => void;
  explanation: "ar" | "en";
  /** The language being learned ("en", "de"…), for the voice. */
  learning: string | null;
  onClose: () => void;
  onPlayingChange?: (playing: boolean) => void;
  /** Where this conversation's cards go; null asks for it on the first «احفظ». */
  place?: CardPlace | null;
  /** The learner chose a place here (an older conversation that had none). */
  onPlace?: (place: CardPlace) => void;
}) {
  const coachFn = useEmithServerFn(coachSentence);
  const [style, setStyle] = useState<CoachStyle>("casual");
  const [slots, setSlots] = useState<Partial<Record<CoachStyle, Slot>>>(() => {
    const kept: Partial<Record<CoachStyle, Slot>> = {};
    for (const s of COACH_STYLES) {
      const answer = readKept(coachKey(messageId, s, learning, sentence));
      if (answer) kept[s] = { state: "ready", answer };
    }
    return kept;
  });
  const asked = useRef(new Set<CoachStyle>());

  const ask = useCallback(
    (wanted: CoachStyle) => {
      if (asked.current.has(wanted)) return;
      asked.current.add(wanted);
      setSlots((was) => ({ ...was, [wanted]: { state: "loading" } }));
      coachFn({
        data: {
          sentence,
          style: wanted,
          first: wanted === "casual",
          mark: say ? "say" : mark,
          explanation,
          learning: learning && LANGUAGE_CODE_PATTERN.test(learning) ? learning : null,
        },
      }).then(
        (result) => {
          if (result.ok) keep(coachKey(messageId, wanted, learning, sentence), result.answer);
          else asked.current.delete(wanted);
          setSlots((was) => ({
            ...was,
            [wanted]: result.ok
              ? { state: "ready", answer: result.answer }
              : { state: "failed", message: result.message },
          }));
        },
        () => {
          asked.current.delete(wanted);
          setSlots((was) => ({
            ...was,
            [wanted]: { state: "failed", message: "ما زبطت. تأكد من النت وجرّب مرة ثانية." },
          }));
        },
      );
    },
    [coachFn, explanation, learning, mark, messageId, say, sentence],
  );

  // The first open asks for the correction and the casual way (once; kept answers cost nothing).
  useEffect(() => {
    if (!slots.casual) ask("casual");
    // Once per panel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // ---- hearing a sentence ----------------------------------------------------------------------
  const lang: "de" | "en" =
    learning === "de" || learning === "en"
      ? learning
      : ((guessPhraseLang(sentence) ?? "en") as "de" | "en");
  const [playing, setPlaying] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const token = useRef(0);
  const stop = useCallback(() => {
    token.current += 1;
    stopPhraseAudio();
    setPlaying(null);
    setBusy(null);
    onPlayingChange?.(false);
  }, [onPlayingChange]);
  useEffect(() => () => stop(), [stop]);
  const hear = useCallback(
    async (text: string) => {
      if (playing === text) {
        stop();
        return;
      }
      const mine = ++token.current;
      stopPhraseAudio();
      setPlaying(null);
      setBusy(text);
      const url = await getPhraseAudio(text, lang, "fast", async () => {
        const headers = await ttsHeaders();
        if (!headers) return null;
        const response = await fetch("/api/german/tts", {
          method: "POST",
          signal: AbortSignal.timeout(15_000),
          headers,
          body: JSON.stringify({ text, lang, style: "fast" }),
        });
        return response.ok ? response.blob() : null;
      });
      if (mine !== token.current) return;
      setBusy(null);
      if (!url) return;
      setPlaying(text);
      onPlayingChange?.(true);
      await playPhraseUrl(url);
      if (mine !== token.current) return;
      setPlaying(null);
      onPlayingChange?.(false);
    },
    [lang, onPlayingChange, playing, stop],
  );

  // The learner's Emith requests, read again after every answer (useEmithServerFn).
  const requests = useGroqRequests().data;
  const counted =
    !!requests && !requests.unlimited && requests.limit !== null && requests.left !== null;
  const left = counted ? Math.max(0, requests.left ?? 0) : null;
  const out = groqRequestLevel(requests) === "out";
  const leftText = (n: number) => {
    if (n <= 0) return "ما ضل ولا طلب";
    if (n === 1) return "باقيلك طلب واحد";
    if (n === 2) return "باقيلك طلبين";
    const number = n.toLocaleString("ar-JO");
    return n <= 10 ? `باقيلك ${number} طلبات` : `باقيلك ${number} طلب`;
  };

  const casual = slots.casual;
  const first = casual?.state === "ready" ? casual.answer : null;
  const current = slots[style];

  // A line Uzywa left unmarked takes the panel's judgement (once; a kept answer counts too).
  const judged = useRef(false);
  const verdict = !say && !mark && first ? verdictOf(first.corrected) : null;
  useEffect(() => {
    if (!verdict || judged.current) return;
    judged.current = true;
    onVerdict?.(verdict);
  }, [onVerdict, verdict]);
  const shown = say ? null : (mark ?? verdict);
  const target =
    learning === "en" ? "بالإنجليزي" : learning === "de" ? "بالألماني" : "باللغة اللي بتتعلمها";

  // ---- saving as flashcards -------------------------------------------------------------------
  const board = useStudySubjects();
  const cardsVersion = useCardsVersion();
  const answers: Partial<Record<CoachStyle, CoachAnswer>> = {};
  for (const s of COACH_STYLES) {
    const slot = slots[s];
    if (slot?.state === "ready") answers[s] = slot.answer;
  }
  const faces = coachCards({ sentence, say, answers });
  // Read from the board itself, so «انحفظت» is shown only for cards that are really there.
  const onBoard = new Set(
    place ? readCards(place.subject, place.sub).map((card) => same(card.front)) : [],
  );
  void cardsVersion;
  const unsaved = faces.filter((face) => !onBoard.has(same(face.front)));
  const [picking, setPicking] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [savedNow, setSavedNow] = useState(0);
  const saveCards = (where: CardPlace | null) => {
    setSaveError("");
    if (!where) {
      setPicking(true);
      return;
    }
    // The subject or sub-subject may have been deleted on the flashcards page since: made again.
    board.ensureDestination(where.subject, where.sub);
    const existing = readCards(where.subject, where.sub);
    const { add } = newCards(existing, faces);
    const room = Math.max(0, CARD_LIMIT - existing.length);
    if (add.length && !room) {
      setSaveError(`«${where.sub}» فيه ${CARD_LIMIT} بطاقة، وهاد الحد. اختار موضوع فرعي ثاني.`);
      return;
    }
    const kept = add.slice(0, room);
    const written =
      !kept.length ||
      writeCards(where.subject, where.sub, [
        ...existing,
        ...kept.map((card) => ({
          id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
          ...card,
        })),
      ]);
    const there = new Set(readCards(where.subject, where.sub).map((card) => same(card.front)));
    if (!written || kept.some((card) => !there.has(same(card.front)))) {
      setSaveError("ما انحفظت البطاقات. ممكن مساحة المتصفح مليانة، جرّب مرة ثانية.");
      return;
    }
    setSavedNow(kept.length);
  };

  const sayButton = (text: string) => (
    <button
      type="button"
      className="sc-say"
      data-on={playing === text ? "" : undefined}
      aria-label={playing === text ? "وقّف" : "اسمع النطق"}
      onClick={() => void hear(text)}
    >
      {busy === text ? (
        <Loader2 size={16} className="animate-spin" aria-hidden="true" />
      ) : playing === text ? (
        <Square size={13} fill="currentColor" aria-hidden="true" />
      ) : (
        <Volume2 size={17} aria-hidden="true" />
      )}
    </button>
  );

  return (
    <div className="sc-backdrop" onClick={onClose}>
      <section
        className="sc-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="جملتك"
        dir="rtl"
        onClick={(event) => event.stopPropagation()}
      >
        <span className="sc-grip" aria-hidden="true" />
        <header className="sc-head">
          <p className="sc-kicker">
            {shown === "ok" ? (
              <span className="sc-chip" data-mark="ok">
                <Check size={12} strokeWidth={3} aria-hidden="true" /> جملتك صح
              </span>
            ) : shown === "fix" ? (
              <span className="sc-chip" data-mark="fix">
                ✕ فيها غلطة
              </span>
            ) : say ? (
              <span className="sc-chip" data-mark="say">
                كيف بتنقال {target}
              </span>
            ) : (
              "جملتك"
            )}
          </p>
          <button type="button" className="sc-close" aria-label="سكّر" onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="sc-heard" dir="auto">
          <p>{sentence}</p>
          {/* The phrase voice speaks the language being learned, not Arabic. */}
          {!say && sayButton(sentence)}
        </div>
        <p className="sc-hint">هيك سمعتك يوزيوا.</p>

        {/* The correction, from the first answer. */}
        {first?.corrected && (
          <div className="sc-fix">
            <p className="sc-label">الصح</p>
            <div className="sc-line" dir="auto">
              <p>{first.corrected}</p>
              {sayButton(first.corrected)}
            </div>
            {first.why && <p className="sc-why">{first.why}</p>}
          </div>
        )}

        <p className="sc-label sc-ways-title">كيف بتنحكى</p>
        <div className="sc-tabs" role="tablist" aria-label="طريقة الحكي">
          {COACH_STYLES.map((s) => (
            <button
              key={s}
              type="button"
              role="tab"
              aria-selected={style === s}
              className="sc-tab"
              onClick={() => setStyle(s)}
            >
              {COACH_STYLE_LABELS[s]}
            </button>
          ))}
          <span
            className="sc-tab-thumb"
            aria-hidden="true"
            style={{ transform: `translateX(${-100 * COACH_STYLES.indexOf(style)}%)` }}
          />
        </div>

        <div className="sc-way" role="tabpanel" aria-busy={current?.state === "loading"}>
          {!current ? (
            out ? (
              <div className="sc-ask is-out" role="note">
                خلصت طلبات إيمث لهالشهر
                <Link to="/pricing" className="sc-ask-link">
                  كبّر باقتك
                </Link>
              </div>
            ) : (
              <button type="button" className="sc-ask" onClick={() => ask(style)}>
                اطلع الطريقة {COACH_STYLE_LABELS[style] === "رسمي" ? "الرسمية" : "العامّية"}
                <small>طلب واحد من إيمث{left !== null ? ` · ${leftText(left)}` : ""}</small>
              </button>
            )
          ) : current.state === "loading" ? (
            <div className="sc-wait" role="status">
              <i />
              <i />
              <span className="sr-only">يوزيوا عم تكتب…</span>
            </div>
          ) : current.state === "failed" ? (
            <div className="sc-failed">
              <p>{current.message}</p>
              <button type="button" onClick={() => ask(style)}>
                جرّب مرة ثانية
              </button>
            </div>
          ) : (
            <div className="sc-answer" key={style}>
              <div className="sc-line" dir="auto">
                <p>{current.answer.version}</p>
                {sayButton(current.answer.version)}
              </div>
              {current.answer.note && <p className="sc-note">{current.answer.note}</p>}
            </div>
          )}
        </div>
        {faces.length > 0 && (
          <div className="sc-save" aria-live="polite">
            {picking ? (
              <CardPlacePicker
                value={null}
                title="وين تنحفظ بطاقات هالمحادثة؟"
                hint="بتنطبّق على كل جمل هالمحادثة."
                onChange={(chosen) => {
                  onPlace?.(chosen);
                  setPicking(false);
                  saveCards(chosen);
                }}
              />
            ) : unsaved.length > 0 ? (
              <>
                <button type="button" className="sc-save-btn" onClick={() => saveCards(place)}>
                  <FolderPlus size={17} aria-hidden="true" />
                  {onBoard.size && faces.length > unsaved.length ? "احفظ الجديدة" : "احفظ"}{" "}
                  {cardsCountText(unsaved.length)} بالفلاش كاردز
                </button>
                <p className="sc-save-where">
                  {place ? (
                    <>
                      في{" "}
                      <b dir="auto">
                        {place.subject} / {place.sub}
                      </b>
                    </>
                  ) : (
                    "رح تختار وين تنحفظ"
                  )}
                </p>
              </>
            ) : (
              place && (
                <p className="sc-saved" role="status">
                  <Check size={15} strokeWidth={3} aria-hidden="true" />
                  <span>
                    {savedNow ? `انحفظت ${cardsCountText(savedNow)}` : "انحفظت"} في{" "}
                    <b dir="auto">
                      {place.subject} / {place.sub}
                    </b>
                  </span>
                  <Link to="/study" className="sc-saved-link">
                    افتح البطاقات
                  </Link>
                </p>
              )
            )}
            {saveError && (
              <p className="sc-save-error" role="alert">
                {saveError}
              </p>
            )}
          </div>
        )}
        {left !== null && (
          <p className="sc-left" aria-live="polite">
            {leftText(left)} من إيمث هالشهر
          </p>
        )}
      </section>
    </div>
  );
}

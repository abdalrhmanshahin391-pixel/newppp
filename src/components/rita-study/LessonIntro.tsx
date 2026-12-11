import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { SplashMark } from "@/components/language/LanguageSplash";
import { SplashField } from "@/components/language/SplashField";
import { introSound } from "@/components/rita-study/tech-sound";

/** How long the word takes to come in; the lesson's lines and the heavy study page wait for it. */
const DRAWN_MS = 1100;
/** When a lesson known in advance shows its title (while the word is still coming in). */
const INFO_AT_MS = 450;
/** The least time the lesson's title stays before the intro leaves. */
const HOLD_MS = 700;
/** The most time the intro waits for the page underneath once the lesson's data is here. */
const MAX_WAIT_MS = 2600;
/** A wait longer than this shows the loading bar (shorter waits would only flash it). */
const BAR_AFTER_MS = 450;
/** The intro's own exit: its words fade first, then the navy. */
const LEAVE_MS = 420;
const REDUCED_HOLD_MS = 500;
/** A second intro mounting this soon after the first (another page of the same entry) continues it. */
const CONTINUE_MS = 6000;

/** When the current entry's intro started (shared across the pages one entry passes through). */
let startedAt: number | null = null;

export type IntroLesson = { title: string; titleAr: string; sections: number };

/**
 * Entering a lesson: the same picture as the language change (the home page's dot field on white
 * rippling out from Uzywa's cube, «Uzywa» rising in, a hairline opening under it), then the lesson
 * itself rolls in (its title in English and
 * Arabic, and one small dot per section of its guide lighting up in turn), with a soft sound as the
 * word starts. Only transforms, opacity and the field's canvas move (the field holds still once its
 * rings are gone), and the page underneath is not built until the word is in (`onDrawn`), so
 * the opening never stalls. The intro leaves once the page says it is ready (`pageReady`), or
 * after MAX_WAIT_MS at most. An admin's sample page shows the same intro first; when the lesson page
 * takes over it carries on from the same moment instead of drawing again.
 */
export function LessonIntro({
  lesson,
  error,
  loaded,
  pageReady = false,
  onDrawn,
  onRetry,
  onDone,
  backTo = "/rita-lessons",
  backLabel = "رجوع للدروس",
}: {
  /** What is known of the lesson (from the lessons list, then from its data); null if nothing yet. */
  lesson: IntroLesson | null;
  /** The lesson's data has arrived (the page underneath can be built). Defaults to `lesson` given. */
  loaded?: boolean;
  /** A message when the lesson cannot open: shown on the intro with a way back. */
  error: string;
  /** The page underneath has drawn its guide. */
  pageReady?: boolean;
  /** The word is drawn and the lesson shown on it: the page underneath may be built now. */
  onDrawn?: () => void;
  /** Offered with the error: asks for the lesson again. */
  onRetry?: () => void;
  onDone?: () => void;
  backTo?: "/rita-lessons" | "/admin";
  backLabel?: string;
}) {
  const [reduced] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  // How far into an entry this intro starts (0 for a new one; the server always renders 0).
  const [elapsed] = useState(() => {
    if (typeof window === "undefined") return 0;
    const now = Date.now();
    // (Within 50ms it is the same mount run twice by React's development checks.)
    if (startedAt !== null && now - startedAt < 50) return 0;
    if (startedAt !== null && now - startedAt < CONTINUE_MS) return now - startedAt;
    startedAt = now;
    return 0;
  });
  const [drawn, setDrawn] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [shownAt, setShownAt] = useState(0);
  const cube = useRef<HTMLSpanElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const drawnRef = useRef(onDrawn);
  const doneRef = useRef(onDone);
  useEffect(() => {
    drawnRef.current = onDrawn;
    doneRef.current = onDone;
  });

  useEffect(() => {
    if (elapsed === 0) introSound();
  }, [elapsed]);

  useEffect(() => {
    const wait = reduced ? 0 : Math.max(0, DRAWN_MS - elapsed);
    const timer = window.setTimeout(() => setDrawn(true), wait);
    return () => window.clearTimeout(timer);
  }, [elapsed, reduced]);

  const hasData = loaded ?? Boolean(lesson);
  const showLesson = drawn && Boolean(lesson) && !error;
  // A lesson already known (from the tap in the lessons list) shows with the word, while its letters
  // are still drawing; one only known later rolls in when it arrives.
  const [early, setEarly] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(
      () => setEarly(true),
      reduced ? 0 : Math.max(0, INFO_AT_MS - elapsed),
    );
    return () => window.clearTimeout(timer);
  }, [elapsed, reduced]);
  const infoShown = (drawn || early) && Boolean(lesson) && !error;
  useEffect(() => {
    if (!showLesson) return;
    setShownAt(Date.now());
    // Two frames later the title's roll-in is already running on its own, so building the heavy
    // page underneath does not hold up its first frame.
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => drawnRef.current?.());
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [showLesson]);

  const [loadedAt, setLoadedAt] = useState(0);
  useEffect(() => {
    if (hasData) setLoadedAt(Date.now());
  }, [hasData]);

  // Ready (data here, page drawn, title seen a moment): leave. Data here but the page slow to draw:
  // leave after MAX_WAIT_MS anyway rather than hold the learner.
  useEffect(() => {
    if (!showLesson || !shownAt || !hasData || !loadedAt || leaving) return;
    const hold = reduced ? REDUCED_HOLD_MS : HOLD_MS;
    const wait = pageReady
      ? Math.max(0, hold - (Date.now() - shownAt))
      : Math.max(0, MAX_WAIT_MS - (Date.now() - loadedAt));
    const timer = window.setTimeout(() => setLeaving(true), wait);
    return () => window.clearTimeout(timer);
  }, [hasData, leaving, loadedAt, pageReady, reduced, showLesson, shownAt]);

  // Still waiting once the word is drawn: a clear loading bar (not shown for a short wait).
  const waiting = drawn && !error && !leaving && !(hasData && pageReady);
  const [barShown, setBarShown] = useState(false);
  useEffect(() => {
    if (!waiting) {
      setBarShown(false);
      return;
    }
    const timer = window.setTimeout(() => setBarShown(true), BAR_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [waiting]);

  useEffect(() => {
    if (!leaving) return;
    const done = window.setTimeout(
      () => {
        startedAt = null;
        doneRef.current?.();
      },
      reduced ? 150 : LEAVE_MS,
    );
    return () => window.clearTimeout(done);
  }, [leaving, reduced]);

  return (
    <div
      className="uz-splash uz-lintro"
      data-leaving={leaving ? "" : undefined}
      style={elapsed > 0 ? { ["--sp-t" as string]: `${elapsed}ms` } : undefined}
      role="status"
      aria-live="polite"
      aria-label={error ? error : lesson ? `الدرس: ${lesson.title}` : "جاري فتح الدرس"}
    >
      <SplashField origin={cube} quiet={words} offsetMs={elapsed} />
      <div ref={words} className="uz-splash-body">
        <SplashMark cubeRef={cube} />
        <span className="uz-splash-rule" aria-hidden="true" />

        {error ? (
          <div className="uz-lintro-info is-shown" dir="rtl">
            <p className="uz-lintro-error">{error}</p>
            <div className="uz-lintro-actions">
              {onRetry && (
                <button type="button" className="uz-lintro-back is-primary" onClick={onRetry}>
                  جرّب كمان مرة
                </button>
              )}
              <Link to={backTo} className="uz-lintro-back">
                {backLabel}
              </Link>
            </div>
          </div>
        ) : (
          lesson && (
            <div className={`uz-lintro-info${infoShown ? " is-shown" : ""}`} aria-hidden="true">
              <p className="uz-lintro-label">الدرس</p>
              <p className="uz-lintro-title" dir="auto">
                {lesson.title}
              </p>
              {lesson.titleAr && lesson.titleAr !== lesson.title && (
                <p className="uz-lintro-ar" dir="rtl" lang="ar">
                  {lesson.titleAr}
                </p>
              )}
              {lesson.sections > 0 && (
                <div className="uz-lintro-dots">
                  {Array.from({ length: lesson.sections }, (_, index) => (
                    <span key={index} style={{ ["--i" as string]: index }} />
                  ))}
                </div>
              )}
            </div>
          )
        )}

        {!error && (
          <div className="uz-lintro-load" data-shown={barShown ? "" : undefined} aria-hidden="true">
            <span className="uz-lintro-bar">
              <span />
            </span>
            <span className="uz-lintro-load-text" dir="rtl">
              جاري تجهيز الدرس…
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

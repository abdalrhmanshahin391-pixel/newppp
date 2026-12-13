// The page of a «كلمات» (words) stop: meet each word on its own card (its voice, its article and
// plural for German, the Arabic meaning, an example), understand them (pick the meaning, listen
// and pick, pick the word for a meaning), practise them (match, build from letters, fill the gap,
// say it), then a result with the words learnt and the ones to go over. It shares the quiz page's
// shell and look (path-quiz-page.css) and the film page's stages and match board.
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FolderPlus,
  RotateCcw,
  Turtle,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/legacy-client";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { RitaCube } from "@/components/rita-study/RitaCube";
import {
  cardSound,
  installSoundUnlock,
  pairSound,
  quizDoneSound,
  rightAnswerSound,
  setSoundOn,
  soundOn,
  tileSound,
  unlockSound,
  wrongAnswerSound,
} from "@/components/rita-study/tech-sound";
import { useStudySubjects } from "@/lib/use-study-subjects";
import { CardPlacePicker } from "@/components/rita/CardPlacePicker";
import {
  lastLessonSubject,
  lessonCardFaces,
  rememberLessonSubject,
  saveLessonCards,
  suggestedPlace,
  type LessonCardPlace,
  type SaveResult,
} from "@/lib/lesson-cards";
import {
  buildWordSteps,
  cleanStopSentences,
  cleanStopWords,
  gapIn,
  sameSentence,
  sentencePool,
  stepSentences,
  sameWord,
  shuffle,
  spokenWord,
  stepWords,
  roundHistory,
  roundStars,
  wordExerciseList,
  wordRoundResult,
  wordStageOf,
  type PoolSentence,
  type RoundTargets,
  type StopSentence,
  type StopWord,
  type WordExercise,
  type WordStage,
  type WordStep,
} from "@/lib/path-words";
import { FilmSpeaking } from "../FilmSpeaking";
import { prepareWordAudio, sayWord, stopWordVoice } from "./word-voice";
import "../quiz-page/path-quiz-page.css";
import "../clips-page/path-clips-page.css";
import "./path-words-page.css";

type Copy = (en: string, ar: string) => string;
type Graded = { right: boolean; missed?: number[] };
type Mark = "right" | "wrong";
type Stop = { title: string; language: string };
type Saved = {
  words: StopWord[];
  sentences: StopSentence[];
  exercises: WordExercise[];
  version: string;
};

const STAGES: { id: WordStage; en: string; ar: string }[] = [
  { id: "learn", en: "Meet", ar: "تعرّف" },
  { id: "understand", en: "Understand", ar: "افهم" },
  { id: "practise", en: "Practise", ar: "تمرّن" },
];
const KEYS = "ABCD";

function useCopy(): Copy {
  const ar = useUiLanguage() === "ar";
  return (en, arabic) => (ar ? arabic : en);
}

function message(error: unknown) {
  return error && typeof error === "object" && "message" in error
    ? String((error as { message: unknown }).message)
    : String(error);
}

function reducedMotion() {
  return (
    typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
}

/** «der Hund» for a German noun, the word itself otherwise. */
function shown(word: StopWord) {
  return spokenWord(word);
}

export function PathWordsPage({ itemId }: { itemId: string }) {
  const t = useCopy();
  const ar = useUiLanguage() === "ar";
  const navigate = useNavigate();
  const [sound, setSound] = useState(true);
  const leaveCheck = useRef<() => boolean>(() => true);

  useEffect(() => {
    setSound(soundOn());
    const stopUnlock = installSoundUnlock();
    return () => {
      stopUnlock();
      stopWordVoice();
    };
  }, []);

  const stop = useQuery({
    queryKey: ["path-words-stop", itemId],
    queryFn: async (): Promise<Stop> => {
      const r = await supabase
        .from("rita_path_items")
        .select("title, language")
        .eq("id", itemId)
        .maybeSingle();
      if (r.error) throw r.error;
      const row = r.data as { title: string; language: string | null } | null;
      return { title: row?.title ?? "", language: row?.language ?? "en" };
    },
    refetchOnWindowFocus: false,
  });
  const saved = useQuery({
    queryKey: ["path-words", itemId, stop.data?.language],
    enabled: !!stop.data,
    queryFn: async (): Promise<Saved | null> => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const r = await (supabase as any)
        .from("rita_path_words")
        .select("*")
        .eq("item_id", itemId)
        .maybeSingle();
      if (r.error) throw r.error;
      const row = r.data as {
        words: unknown;
        sentences?: unknown;
        exercises: string[] | null;
        version: string;
      } | null;
      if (!row) return null;
      return {
        words: cleanStopWords(row.words, stop.data?.language ?? "en"),
        sentences: cleanStopSentences(row.sentences ?? []),
        exercises: wordExerciseList(row.exercises),
        version: row.version,
      };
    },
    refetchOnWindowFocus: false,
    staleTime: 0,
  });

  const back = useCallback(() => {
    if (!leaveCheck.current()) return;
    stopWordVoice();
    void navigate({ to: "/rita-lessons" });
  }, [navigate]);

  function toggleSound() {
    const next = !sound;
    setSoundOn(next);
    setSound(next);
    if (next) unlockSound();
    else stopWordVoice();
  }

  const BackIcon = ar ? ArrowRight : ArrowLeft;
  const loading = stop.isPending || saved.isPending;
  const failed = stop.error ?? saved.error;

  return (
    <main className="edith-premium pqp pcp pwp" dir={ar ? "rtl" : "ltr"}>
      <div className="pqp-dots" aria-hidden="true" />
      <header className="pqp-top">
        <button
          type="button"
          className="pqp-icon"
          onClick={back}
          aria-label={t("Back to the path", "ارجع للمسار")}
        >
          <BackIcon size={20} />
        </button>
        <p className="pqp-name" dir="auto">
          {stop.data?.title || t("Words", "كلمات")}
        </p>
        <button
          type="button"
          className="pqp-icon"
          onClick={toggleSound}
          aria-pressed={sound}
          aria-label={sound ? t("Turn sound off", "اطفِ الصوت") : t("Turn sound on", "شغّل الصوت")}
        >
          {sound ? <Volume2 size={20} /> : <VolumeX size={20} />}
        </button>
      </header>

      {loading && !failed ? (
        <section className="pqp-body" aria-busy="true">
          <p className="sr-only" role="status">
            {t("Loading the words…", "عم نحمّل الكلمات…")}
          </p>
          <div className="pqp-skel pqp-skel-bar" />
          <div className="pqp-skel pwp-skel-card" />
        </section>
      ) : failed ? (
        <Notice
          title={t("The words didn't load", "ما قدرنا نحمّل الكلمات")}
          body={message(failed)}
          action={t("Try again", "أعد المحاولة")}
          onAction={() => void (stop.error ? stop.refetch() : saved.refetch())}
          onBack={back}
          t={t}
        />
      ) : !saved.data || saved.data.words.length < 2 ? (
        <Notice
          title={t("No words here yet", "لسا ما في كلمات هون")}
          body={t("This stop's words haven't been added yet.", "كلمات هاي المحطة لسا ما انضافت.")}
          onBack={back}
          t={t}
        />
      ) : (
        <Session
          key={saved.data.version}
          words={saved.data.words}
          sentences={saved.data.sentences}
          exercises={saved.data.exercises}
          language={stop.data?.language ?? "en"}
          title={stop.data?.title ?? ""}
          t={t}
          setLeaveCheck={(check) => (leaveCheck.current = check)}
          onBack={back}
        />
      )}
    </main>
  );
}

function Notice({
  title,
  body,
  action,
  onAction,
  onBack,
  t,
}: {
  title: string;
  body: string;
  action?: string;
  onAction?: () => void;
  onBack: () => void;
  t: Copy;
}) {
  return (
    <section className="pqp-body pqp-notice" role="alert">
      <h1>{title}</h1>
      <p dir="auto">{body}</p>
      <div className="pqp-row">
        {action && onAction && (
          <button type="button" className="pqp-btn pqp-btn-dark" onClick={onAction}>
            {action}
          </button>
        )}
        <button type="button" className="pqp-btn pqp-btn-line" onClick={onBack}>
          {t("Back to the path", "ارجع للمسار")}
        </button>
      </div>
    </section>
  );
}

function Session({
  words,
  sentences,
  exercises,
  language,
  title,
  t,
  setLeaveCheck,
  onBack,
}: {
  words: StopWord[];
  sentences: StopSentence[];
  exercises: WordExercise[];
  language: string;
  title: string;
  t: Copy;
  setLeaveCheck: (check: () => boolean) => void;
  onBack: () => void;
}) {
  const pool = useMemo(() => sentencePool(words, sentences), [sentences, words]);
  const [round, setRound] = useState(() => ({
    run: 0,
    steps: buildWordSteps(words, exercises, { sentences }),
  }));
  const restart = useCallback(
    (only?: RoundTargets) => {
      setRound((old) => ({
        run: old.run + 1,
        steps: buildWordSteps(words, exercises, { sentences, only }),
      }));
      window.scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" });
    },
    [exercises, sentences, words],
  );
  return (
    <Round
      key={round.run}
      steps={round.steps}
      pool={pool}
      words={words}
      language={language}
      title={title}
      t={t}
      setLeaveCheck={setLeaveCheck}
      onBack={onBack}
      onRestart={restart}
    />
  );
}

function Round({
  steps,
  pool,
  words,
  language,
  title,
  t,
  setLeaveCheck,
  onBack,
  onRestart,
}: {
  steps: WordStep[];
  pool: PoolSentence[];
  words: StopWord[];
  language: string;
  title: string;
  t: Copy;
  setLeaveCheck: (check: () => boolean) => void;
  onBack: () => void;
  onRestart: (only?: RoundTargets) => void;
}) {
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<Record<number, Graded>>({});
  const [reaction, setReaction] = useState<"" | Mark>("");
  const levels = useRef({ input: 0, output: 0 });
  const foot = useRef<HTMLElement>(null);
  const done = index >= steps.length;
  const step = steps[index];
  const stage = step ? wordStageOf(step) : "practise";
  const stages = STAGES.filter((item) => steps.some((s) => wordStageOf(s) === item.id));
  const graded = Object.values(results);

  useEffect(() => {
    setLeaveCheck(() =>
      done || index === 0
        ? true
        : window.confirm(
            t("Leave? Your progress here will be lost.", "بدك تطلع؟ رح يضيع تقدّمك بهاي المحطة."),
          ),
    );
  }, [done, index, setLeaveCheck, t]);

  // The voices of this step and the next two are fetched and decoded ahead.
  useEffect(() => {
    for (const next of steps.slice(index, index + 3)) {
      for (const word of stepWords(next)) {
        void prepareWordAudio(words[word].audio);
        if (next.type === "learn") void prepareWordAudio(words[word].example_audio);
      }
      for (const sentence of stepSentences(next)) void prepareWordAudio(pool[sentence].audio);
    }
  }, [index, pool, steps, words]);

  // Room under the content for the fixed action bar, however tall it grows.
  useEffect(() => {
    const bar = foot.current;
    const page = bar?.closest<HTMLElement>(".pqp");
    if (!bar || !page || typeof ResizeObserver === "undefined") return;
    const sizer = new ResizeObserver(() =>
      page.style.setProperty("--pqp-foot", `${Math.ceil(bar.offsetHeight)}px`),
    );
    sizer.observe(bar);
    return () => {
      sizer.disconnect();
      page.style.removeProperty("--pqp-foot");
    };
  }, [done, index]);

  const grade = useCallback(
    (result: Graded) => {
      unlockSound();
      setResults((old) => ({ ...old, [index]: result }));
      if (result.right) rightAnswerSound();
      else wrongAnswerSound();
      setReaction(result.right ? "right" : "wrong");
      window.setTimeout(() => setReaction(""), 700);
    },
    [index],
  );

  const go = useCallback((to: number) => {
    stopWordVoice();
    setIndex(to);
    window.scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" });
  }, []);

  if (done)
    return (
      <Finish
        steps={steps}
        results={results}
        pool={pool}
        words={words}
        language={language}
        title={title}
        t={t}
        onBack={onBack}
        onRestart={onRestart}
      />
    );

  const learnCount = steps.filter((s) => s.type === "learn").length;
  const sentenceCount = steps.filter((s) => s.type === "learn_sentence").length;
  const next = () => go(index + 1);
  const common = { words, language, t, footRef: foot, onGrade: grade, onNext: next };
  const sentenceProps = { language, t, footRef: foot, onGrade: grade, onNext: next };
  return (
    <section className="pqp-body pcp-body">
      <div className="pcp-head">
        <ol className="pcp-stages" aria-label={t("Stages", "المراحل")}>
          {stages.map((item, i) => {
            const at = stages.findIndex((s) => s.id === stage);
            return (
              <li key={item.id} data-state={i < at ? "done" : i === at ? "now" : "todo"}>
                {i < at ? <Check size={14} aria-hidden="true" /> : <b>{i + 1}</b>}
                {t(item.en, item.ar)}
              </li>
            );
          })}
        </ol>
        <div
          className="pcp-bar pwp-bar"
          data-glint={reaction === "right" ? "" : undefined}
          role="progressbar"
          aria-label={t("Progress", "التقدّم")}
          aria-valuemin={0}
          aria-valuemax={steps.length}
          aria-valuenow={index}
        >
          <span style={{ transform: `scaleX(${index / steps.length})` }} />
        </div>
        <div className="pqp-ask pcp-ask">
          <span className="pqp-cube" data-reaction={reaction || undefined} aria-hidden="true">
            <RitaCube levelsRef={levels} mode="idle" label="" />
          </span>
          <p className="pqp-count">
            {step.type === "learn"
              ? `${t("Word", "كلمة")} ${index + 1} ${t("of", "من")} ${learnCount}`
              : step.type === "learn_sentence"
                ? `${t("Sentence", "جملة")} ${index - learnCount + 1} ${t("of", "من")} ${sentenceCount}`
                : `${t("Step", "خطوة")} ${index + 1} ${t("of", "من")} ${steps.length}`}
            {graded.length > 0 && (
              <span className="pcp-tally">
                <Check size={14} aria-hidden="true" />{" "}
                <b className="pwp-bump" key={`r${graded.filter((r) => r.right).length}`}>
                  {graded.filter((r) => r.right).length}
                </b>
                <X size={14} aria-hidden="true" />{" "}
                <b className="pwp-bump" key={`w${graded.filter((r) => !r.right).length}`}>
                  {graded.filter((r) => !r.right).length}
                </b>
              </span>
            )}
          </p>
        </div>
      </div>

      {step.type === "learn_sentence" ? (
        <SentenceCard
          key={index}
          item={pool[step.sentence]}
          language={language}
          t={t}
          footRef={foot}
          onBack={() => go(index - 1)}
          onNext={next}
        />
      ) : step.type === "sentence_meaning" || step.type === "sentence_gap" ? (
        <SentenceChoice key={index} step={step} pool={pool} {...sentenceProps} />
      ) : step.type === "sentence_order" ? (
        <SentenceOrder key={index} step={step} pool={pool} {...sentenceProps} />
      ) : step.type === "learn" ? (
        <LearnCard
          key={index}
          word={words[step.word]}
          language={language}
          t={t}
          footRef={foot}
          canGoBack={index > 0}
          onBack={() => go(index - 1)}
          onNext={next}
        />
      ) : step.type === "match" ? (
        <Match key={index} step={step} {...common} />
      ) : step.type === "letters" ? (
        <Letters key={index} step={step} {...common} />
      ) : step.type === "speak" ? (
        <Speak
          key={index}
          word={words[step.word]}
          language={language}
          t={t}
          footRef={foot}
          onNext={next}
        />
      ) : (
        <Choice key={index} step={step} {...common} />
      )}
    </section>
  );
}

function Foot({
  footRef,
  state,
  children,
}: {
  footRef: RefObject<HTMLElement | null>;
  state?: Mark;
  children: ReactNode;
}) {
  return (
    <footer ref={footRef} className="pqp-foot" data-state={state}>
      <div className="pqp-foot-in">{children}</div>
    </footer>
  );
}

function Feedback({
  mark,
  answer,
  extra,
  t,
  onNext,
}: {
  mark: Mark;
  answer?: ReactNode;
  extra?: ReactNode;
  t: Copy;
  onNext: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  return (
    <div
      className="pqp-feedback"
      ref={box}
      tabIndex={-1}
      role="status"
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target === event.currentTarget) {
          event.preventDefault();
          onNext();
        }
      }}
    >
      <div className="pqp-feedback-text">
        <strong>{mark === "right" ? t("Right!", "صح!") : t("Not this time", "مش هالمرة")}</strong>
        {mark === "wrong" && answer && (
          <p>
            {t("The answer:", "الجواب الصح:")} {answer}
          </p>
        )}
        {extra}
      </div>
      <button type="button" className="pqp-btn pqp-btn-dark" onClick={onNext}>
        {t("Next", "التالي")}
      </button>
    </div>
  );
}

/** A round speaker button for a recording (`path`), with the browser's voice as a fallback. */
function VoiceButton({
  path,
  text,
  language,
  label,
  t,
  slow = false,
  big = false,
}: {
  path: string;
  text: string;
  language: string;
  label: string;
  t: Copy;
  slow?: boolean;
  big?: boolean;
}) {
  const [on, setOn] = useState(false);
  return (
    <button
      type="button"
      className={`pwp-say${big ? " pwp-say-big" : ""}${slow ? " pwp-say-slow" : ""}`}
      data-on={on ? "" : undefined}
      aria-label={label}
      title={label}
      onClick={() => {
        unlockSound();
        setOn(true);
        window.setTimeout(() => setOn(false), 900);
        void sayWord(path, text, language, { asked: true, slow });
      }}
    >
      {slow ? (
        <Turtle size={big ? 26 : 18} aria-hidden="true" />
      ) : (
        <Volume2 size={big ? 30 : 18} aria-hidden="true" />
      )}
      {slow && !big && <span>{t("Slow", "ببطء")}</span>}
    </button>
  );
}

/** A word's voice (or its example's): normal, or slow with `slow`. */
function SayButton({
  word,
  language,
  t,
  slow = false,
  example = false,
  big = false,
}: {
  word: StopWord;
  language: string;
  t: Copy;
  slow?: boolean;
  example?: boolean;
  big?: boolean;
}) {
  return (
    <VoiceButton
      path={
        example
          ? slow
            ? word.example_audio_slow
            : word.example_audio
          : slow
            ? word.audio_slow
            : word.audio
      }
      text={example ? word.example : shown(word)}
      language={language}
      label={
        example
          ? slow
            ? t("Hear the sentence slowly", "اسمع الجملة ببطء")
            : t("Hear the sentence", "اسمع الجملة")
          : slow
            ? t("Hear it slowly", "اسمعها ببطء")
            : t("Hear the word", "اسمع الكلمة")
      }
      t={t}
      slow={slow}
      big={big}
    />
  );
}

/** A sentence's voice: normal, or slow with `slow`. */
function SentenceVoice({
  item,
  language,
  t,
  slow = false,
  big = false,
}: {
  item: PoolSentence;
  language: string;
  t: Copy;
  slow?: boolean;
  big?: boolean;
}) {
  return (
    <VoiceButton
      path={slow ? item.audio_slow : item.audio}
      text={item.text}
      language={language}
      label={
        slow
          ? t("Hear the sentence slowly", "اسمع الجملة ببطء")
          : t("Hear the sentence", "اسمع الجملة")
      }
      t={t}
      slow={slow}
      big={big}
    />
  );
}

/** A sentence with its focus word marked. */
function Marked({ text, focus }: { text: string; focus: string }) {
  const gap = focus ? gapIn(text, focus) : null;
  if (!gap) return <>{text}</>;
  return (
    <>
      {gap.before}
      <mark>{gap.found}</mark>
      {gap.after}
    </>
  );
}

function ArticleChip({ word }: { word: StopWord }) {
  if (!word.article) return null;
  return (
    <span className="pwp-article" data-article={word.article} lang="de">
      {word.article}
    </span>
  );
}

function LearnCard({
  word,
  language,
  t,
  footRef,
  canGoBack,
  onBack,
  onNext,
}: {
  word: StopWord;
  language: string;
  t: Copy;
  footRef: RefObject<HTMLElement | null>;
  canGoBack: boolean;
  onBack: () => void;
  onNext: () => void;
}) {
  useEffect(() => {
    cardSound();
    const timer = window.setTimeout(() => void sayWord(word.audio, shown(word), language), 320);
    return () => window.clearTimeout(timer);
  }, [language, word]);

  return (
    <>
      <article className="pwp-card" data-article={word.article ?? undefined}>
        {word.emoji && (
          <span className="pwp-emoji" aria-hidden="true">
            {word.emoji}
          </span>
        )}
        <div className="pwp-head" dir="ltr" lang={language}>
          <ArticleChip word={word} />
          <h1 className="pwp-word">{word.word}</h1>
        </div>
        {word.plural && (
          <p className="pwp-plural" dir="ltr" lang="de">
            <span>{t("Plural", "الجمع")}</span> die {word.plural}
          </p>
        )}
        <div className="pwp-says">
          <SayButton word={word} language={language} t={t} />
          <SayButton word={word} language={language} t={t} slow />
        </div>
        <p className="pwp-meaning" dir="rtl" lang="ar">
          {word.meaning}
        </p>
        {word.example && (
          <div className="pwp-example">
            <span className="pwp-example-says">
              <SayButton word={word} language={language} t={t} example />
              <SayButton word={word} language={language} t={t} example slow />
            </span>
            <div>
              <p dir="ltr" lang={language}>
                <Marked text={word.example} focus={word.word} />
              </p>
              {word.example_ar && (
                <p dir="rtl" lang="ar">
                  {word.example_ar}
                </p>
              )}
            </div>
          </div>
        )}
      </article>
      <Foot footRef={footRef}>
        <div className="pcp-foot-row">
          {canGoBack && (
            <button type="button" className="pqp-btn pqp-btn-line" onClick={onBack}>
              {t("Back", "رجوع")}
            </button>
          )}
          <button type="button" className="pqp-btn pqp-btn-dark pcp-grow" onClick={onNext}>
            {t("Got it", "فهمتها، كمّل")}
          </button>
        </div>
      </Foot>
    </>
  );
}

type ChoiceOption = { key: string | number; text: string; lang: string; dir: "ltr" | "rtl" };

/** Keys 1–4 or A–D choose, Enter checks. */
function useChoiceKeys(
  count: number,
  locked: boolean,
  pick: (index: number) => void,
  check: () => void,
) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      const key = event.key.toUpperCase();
      const at = /^[1-4]$/.test(key) ? Number(key) - 1 : KEYS.indexOf(key);
      if (key.length === 1 && at >= 0 && at < count && !locked) {
        event.preventDefault();
        pick(at);
      } else if (event.key === "Enter" && !locked && !(target instanceof HTMLButtonElement)) {
        event.preventDefault();
        check();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [check, count, locked, pick]);
}

/** The answer cards: picked, then right (✓), wrong (✗) or faded once checked. */
function OptionList({
  options,
  choice,
  right,
  mark,
  t,
  onPick,
}: {
  options: ChoiceOption[];
  choice: number | null;
  right: number;
  mark?: Mark;
  t: Copy;
  onPick: (index: number) => void;
}) {
  return (
    <div
      className="pqp-options pcp-options pwp-options"
      role="radiogroup"
      aria-label={t("Answers", "الإجابات")}
      data-shake={mark === "wrong" ? "" : undefined}
    >
      {options.map((option, i) => {
        const state = mark
          ? i === right
            ? "right"
            : i === choice
              ? "wrong"
              : "off"
          : choice === i
            ? "picked"
            : "idle";
        return (
          <button
            key={option.key}
            type="button"
            role="radio"
            aria-checked={choice === i}
            className="pqp-option"
            data-state={state}
            disabled={!!mark}
            onClick={() => {
              unlockSound();
              onPick(i);
            }}
          >
            <span className="pqp-key">{KEYS[i]}</span>
            <span className="pqp-text" dir={option.dir} lang={option.lang}>
              {option.text}
            </span>
            {state === "right" && <Check className="pqp-mark" size={22} aria-hidden="true" />}
            {state === "wrong" && <X className="pqp-mark" size={22} aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}

/**
 * A tapped tile flies from the bank to its place on the line (measured once on tap and once when
 * it lands, then a 260ms transform), instead of vanishing and reappearing.
 */
function useTileFlight(placed: number[]) {
  const from = useRef<{ at: number; rect: DOMRect } | null>(null);
  const line = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const start = from.current;
    from.current = null;
    if (!start || reducedMotion()) return;
    const tile = line.current?.querySelector<HTMLElement>(`[data-tile="${start.at}"]`);
    if (!tile?.animate) return;
    const end = tile.getBoundingClientRect();
    tile.animate(
      [
        {
          transform: `translate(${start.rect.left - end.left}px, ${start.rect.top - end.top}px) scale(1.06)`,
        },
        { transform: "none" },
      ],
      { duration: 260, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
    );
  }, [placed]);
  return {
    line,
    launch(at: number, element: HTMLElement) {
      from.current = { at, rect: element.getBoundingClientRect() };
    },
  };
}

type StepProps = {
  words: StopWord[];
  language: string;
  t: Copy;
  footRef: RefObject<HTMLElement | null>;
  onGrade: (result: Graded) => void;
  onNext: () => void;
};

function Choice({
  step,
  words,
  language,
  t,
  footRef,
  onGrade,
  onNext,
}: StepProps & {
  step: Extract<WordStep, { word: number; options: number[] }>;
}) {
  const word = words[step.word];
  const [choice, setChoice] = useState<number | null>(null);
  const [mark, setMark] = useState<Mark>();

  useEffect(() => {
    if (step.type !== "listen") return;
    const timer = window.setTimeout(() => void sayWord(word.audio, shown(word), language), 300);
    return () => window.clearTimeout(timer);
  }, [language, step.type, word]);

  const check = useCallback(() => {
    if (choice === null || mark) return;
    const right = step.options[choice] === step.word;
    setMark(right ? "right" : "wrong");
    onGrade({ right });
    // The word is heard once more after the bell, so the sound goes with the answer.
    window.setTimeout(
      () =>
        void sayWord(
          step.type === "blank" ? word.example_audio : word.audio,
          step.type === "blank" ? word.example : shown(word),
          language,
        ),
      420,
    );
  }, [choice, language, mark, onGrade, step, word]);

  const pick = useCallback(
    (i: number) => {
      setChoice(i);
      const option = step.options[i];
      if (step.type === "listen" || step.type === "reverse")
        void sayWord(words[option].audio, shown(words[option]), language, { asked: true });
    },
    [language, step, words],
  );
  useChoiceKeys(step.options.length, !!mark, setChoice, check);

  const meaningOptions = step.type === "meaning";
  const optionText = (i: number) =>
    meaningOptions ? words[i].meaning : step.type === "blank" ? words[i].word : shown(words[i]);
  const right = words[step.word];

  return (
    <>
      {step.type === "meaning" && (
        <>
          <h1 className="pcp-title pwp-title">{t("What does it mean?", "شو معنى هالكلمة؟")}</h1>
          <div className="pwp-prompt">
            <div className="pwp-head" dir="ltr" lang={language}>
              <ArticleChip word={word} />
              <span className="pwp-word">{word.word}</span>
            </div>
            <SayButton word={word} language={language} t={t} />
          </div>
        </>
      )}
      {step.type === "listen" && (
        <>
          <h1 className="pcp-title pwp-title">
            {t("Listen and choose the word", "اسمع واختار الكلمة")}
          </h1>
          <div className="pwp-prompt pwp-prompt-listen">
            <SayButton word={word} language={language} t={t} big />
            <SayButton word={word} language={language} t={t} slow big />
          </div>
        </>
      )}
      {step.type === "reverse" && (
        <>
          <h1 className="pcp-title pwp-title">{t("Which word means…", "أي كلمة معناها…")}</h1>
          <div className="pwp-prompt">
            {word.emoji && (
              <span className="pwp-emoji pwp-emoji-small" aria-hidden="true">
                {word.emoji}
              </span>
            )}
            <span className="pwp-meaning-big" dir="rtl" lang="ar">
              {word.meaning}
            </span>
          </div>
        </>
      )}
      {step.type === "blank" && (
        <>
          <h1 className="pcp-title pwp-title">{t("Fill the gap", "كمّل الجملة")}</h1>
          <div className="pwp-prompt pwp-prompt-blank">
            <p className="pwp-sentence" dir="ltr" lang={language}>
              {step.before}
              <span className="pwp-gap" data-state={mark}>
                {mark ? right.word : " "}
              </span>
              {step.after}
            </p>
            {word.example_ar && (
              <p className="pwp-sentence-ar" dir="rtl" lang="ar">
                {word.example_ar}
              </p>
            )}
          </div>
        </>
      )}

      <OptionList
        options={step.options.map(
          (option): ChoiceOption => ({
            key: option,
            text: optionText(option),
            dir: meaningOptions ? "rtl" : "ltr",
            lang: meaningOptions ? "ar" : language,
          }),
        )}
        choice={choice}
        right={step.options.indexOf(step.word)}
        mark={mark}
        t={t}
        onPick={pick}
      />

      <Foot footRef={footRef} state={mark}>
        {mark ? (
          <Feedback
            mark={mark}
            t={t}
            onNext={onNext}
            answer={
              <span dir="auto">
                {meaningOptions ? right.meaning : step.type === "blank" ? right.word : shown(right)}
              </span>
            }
            extra={
              <p className="pwp-feedback-word">
                {right.emoji && <span aria-hidden="true">{right.emoji} </span>}
                <bdi lang={language}>{shown(right)}</bdi> · <bdi lang="ar">{right.meaning}</bdi>
              </p>
            }
          />
        ) : (
          <button
            type="button"
            className="pqp-btn pqp-btn-dark pqp-check"
            disabled={choice === null}
            onClick={check}
          >
            {t("Check", "تحقّق")}
          </button>
        )}
      </Foot>
    </>
  );
}

/** A sentence of the stop on its own card: the sentence, its voices and its meaning. */
function SentenceCard({
  item,
  language,
  t,
  footRef,
  onBack,
  onNext,
}: {
  item: PoolSentence;
  language: string;
  t: Copy;
  footRef: RefObject<HTMLElement | null>;
  onBack: () => void;
  onNext: () => void;
}) {
  useEffect(() => {
    cardSound();
    const timer = window.setTimeout(() => void sayWord(item.audio, item.text, language), 320);
    return () => window.clearTimeout(timer);
  }, [item, language]);
  return (
    <>
      <article className="pwp-card pwp-card-sentence">
        <p className="pwp-kicker">{t("A whole sentence", "جملة كاملة")}</p>
        <h1 className="pwp-sentence-big" dir="ltr" lang={language}>
          <Marked text={item.text} focus={item.focus} />
        </h1>
        <div className="pwp-says">
          <SentenceVoice item={item} language={language} t={t} />
          <SentenceVoice item={item} language={language} t={t} slow />
        </div>
        <p className="pwp-meaning pwp-meaning-sentence" dir="rtl" lang="ar">
          {item.meaning}
        </p>
      </article>
      <Foot footRef={footRef}>
        <div className="pcp-foot-row">
          <button type="button" className="pqp-btn pqp-btn-line" onClick={onBack}>
            {t("Back", "رجوع")}
          </button>
          <button type="button" className="pqp-btn pqp-btn-dark pcp-grow" onClick={onNext}>
            {t("Got it", "فهمتها، كمّل")}
          </button>
        </div>
      </Foot>
    </>
  );
}

type SentenceProps = {
  pool: PoolSentence[];
  language: string;
  t: Copy;
  footRef: RefObject<HTMLElement | null>;
  onGrade: (result: Graded) => void;
  onNext: () => void;
};

/** «شو معنى الجملة؟» and «كمّل الجملة» for a sentence: four choices, then the sentence is heard. */
function SentenceChoice({
  step,
  pool,
  language,
  t,
  footRef,
  onGrade,
  onNext,
}: SentenceProps & {
  step: Extract<WordStep, { type: "sentence_meaning" | "sentence_gap" }>;
}) {
  const item = pool[step.sentence];
  const [choice, setChoice] = useState<number | null>(null);
  const [mark, setMark] = useState<Mark>();
  const meaning = step.type === "sentence_meaning";
  const right =
    step.type === "sentence_meaning"
      ? step.options.indexOf(step.sentence)
      : step.options.findIndex((option) => option === item.focus);

  useEffect(() => {
    if (!meaning) return;
    const timer = window.setTimeout(() => void sayWord(item.audio, item.text, language), 300);
    return () => window.clearTimeout(timer);
  }, [item, language, meaning]);

  const check = useCallback(() => {
    if (choice === null || mark) return;
    const ok = choice === right;
    setMark(ok ? "right" : "wrong");
    onGrade({ right: ok });
    window.setTimeout(() => void sayWord(item.audio, item.text, language), 420);
  }, [choice, item, language, mark, onGrade, right]);
  useChoiceKeys(step.options.length, !!mark, setChoice, check);

  const options: ChoiceOption[] =
    step.type === "sentence_meaning"
      ? step.options.map(
          (index): ChoiceOption => ({
            key: index,
            text: pool[index].meaning,
            dir: "rtl",
            lang: "ar",
          }),
        )
      : step.options.map(
          (option): ChoiceOption => ({ key: option, text: option, dir: "ltr", lang: language }),
        );

  return (
    <>
      {step.type === "sentence_meaning" ? (
        <>
          <h1 className="pcp-title pwp-title">
            {t("What does the sentence mean?", "شو معنى الجملة؟")}
          </h1>
          <div className="pwp-prompt pwp-prompt-sentence">
            <p className="pwp-sentence" dir="ltr" lang={language}>
              <Marked text={item.text} focus={item.focus} />
            </p>
            <div className="pwp-says">
              <SentenceVoice item={item} language={language} t={t} />
              <SentenceVoice item={item} language={language} t={t} slow />
            </div>
          </div>
        </>
      ) : (
        <>
          <h1 className="pcp-title pwp-title">{t("Fill the gap", "كمّل الجملة")}</h1>
          <div className="pwp-prompt pwp-prompt-blank">
            <p className="pwp-sentence" dir="ltr" lang={language}>
              {step.before}
              <span className="pwp-gap" data-state={mark}>
                {mark ? item.focus : " "}
              </span>
              {step.after}
            </p>
            <p className="pwp-sentence-ar" dir="rtl" lang="ar">
              {item.meaning}
            </p>
          </div>
        </>
      )}

      <OptionList
        options={options}
        choice={choice}
        right={right}
        mark={mark}
        t={t}
        onPick={setChoice}
      />

      <Foot footRef={footRef} state={mark}>
        {mark ? (
          <Feedback
            mark={mark}
            t={t}
            onNext={onNext}
            answer={
              meaning ? (
                <bdi lang="ar">{item.meaning}</bdi>
              ) : (
                <bdi lang={language}>{item.focus}</bdi>
              )
            }
            extra={
              <p className="pwp-feedback-word">
                <bdi lang={language}>{item.text}</bdi>
              </p>
            }
          />
        ) : (
          <button
            type="button"
            className="pqp-btn pqp-btn-dark pqp-check"
            disabled={choice === null}
            onClick={check}
          >
            {t("Check", "تحقّق")}
          </button>
        )}
      </Foot>
    </>
  );
}

/** «رتّب الجملة»: the sentence's words as tiles, tapped in order; the meaning is the hint. */
function SentenceOrder({
  step,
  pool,
  language,
  t,
  footRef,
  onGrade,
  onNext,
}: SentenceProps & { step: Extract<WordStep, { type: "sentence_order" }> }) {
  const item = pool[step.sentence];
  const [placed, setPlaced] = useState<number[]>([]);
  const [mark, setMark] = useState<Mark>();
  const flight = useTileFlight(placed);

  function place(i: number) {
    if (mark || placed.includes(i)) return;
    unlockSound();
    const next = [...placed, i];
    tileSound(next.length - 1);
    setPlaced(next);
    if (next.length === step.tiles.length) {
      const right = sameSentence(
        next.map((at) => step.tiles[at]),
        item.text,
      );
      setMark(right ? "right" : "wrong");
      onGrade({ right });
      window.setTimeout(() => void sayWord(item.audio, item.text, language), 420);
    }
  }

  return (
    <>
      <h1 className="pcp-title pwp-title">{t("Order the sentence", "رتّب الجملة")}</h1>
      <div className="pwp-prompt pwp-prompt-order">
        <span className="pwp-meaning-big pwp-meaning-sentence" dir="rtl" lang="ar">
          {item.meaning}
        </span>
      </div>
      <div
        ref={flight.line}
        className="pwp-line"
        dir="ltr"
        lang={language}
        data-state={mark}
        data-shake={mark === "wrong" ? "" : undefined}
        aria-label={t("Your sentence", "جملتك")}
      >
        {placed.length === 0 && (
          <span className="pwp-line-hint" dir="auto">
            {t("Tap the words in order", "اكبس على الكلمات بالترتيب")}
          </span>
        )}
        {placed.map((at, slot) => (
          <button
            key={`word-${at}`}
            type="button"
            data-tile={at}
            className="pwp-tile pwp-tile-word pwp-tile-placed"
            style={{ ["--i" as string]: slot }}
            disabled={!!mark}
            aria-label={`${t("Remove", "شيل")} ${step.tiles[at]}`}
            onClick={() => setPlaced(placed.filter((value) => value !== at))}
          >
            {step.tiles[at]}
          </button>
        ))}
      </div>
      <div className="pwp-bank" dir="ltr" lang={language}>
        {step.tiles.map((word, i) => (
          <button
            key={i}
            type="button"
            className="pwp-tile pwp-tile-word"
            data-used={placed.includes(i) ? "" : undefined}
            disabled={placed.includes(i) || !!mark}
            onClick={(event) => {
              flight.launch(i, event.currentTarget);
              place(i);
            }}
          >
            {word}
          </button>
        ))}
      </div>
      <Foot footRef={footRef} state={mark}>
        {mark ? (
          <Feedback
            mark={mark}
            t={t}
            onNext={onNext}
            answer={<bdi lang={language}>{item.text}</bdi>}
          />
        ) : (
          <div className="pcp-foot-row">
            <button
              type="button"
              className="pqp-btn pqp-btn-line pcp-grow"
              disabled={!placed.length}
              onClick={() => setPlaced([])}
            >
              <RotateCcw size={17} aria-hidden="true" />
              {t("Clear", "امسح")}
            </button>
          </div>
        )}
      </Foot>
    </>
  );
}

function Match({
  step,
  words,
  language,
  t,
  footRef,
  onGrade,
  onNext,
}: StepProps & { step: Extract<WordStep, { type: "match" }> }) {
  const [left] = useState(() => shuffle(step.words));
  const [right] = useState(() => shuffle(step.words));
  const [picked, setPicked] = useState<number | null>(null);
  const [matched, setMatched] = useState<number[]>([]);
  const [miss, setMiss] = useState<number | null>(null);
  const [missed, setMissed] = useState<number[]>([]);
  const [mark, setMark] = useState<Mark>();
  const board = useRef<HTMLDivElement>(null);
  const [link, setLink] = useState<{
    id: number;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  }>();

  /** A short green line drawn from the word to its meaning once they are matched (read once). */
  function drawLink(i: number) {
    const box = board.current;
    const a = box?.querySelector<HTMLElement>(`[data-word="${i}"]`);
    const b = box?.querySelector<HTMLElement>(`[data-meaning="${i}"]`);
    if (!box || !a || !b || reducedMotion()) return;
    const root = box.getBoundingClientRect();
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    const leftOf = ra.left < rb.left;
    setLink({
      id: Date.now(),
      x1: (leftOf ? ra.right : ra.left) - root.left,
      y1: ra.top + ra.height / 2 - root.top,
      x2: (leftOf ? rb.left : rb.right) - root.left,
      y2: rb.top + rb.height / 2 - root.top,
    });
  }

  function pickWord(i: number) {
    unlockSound();
    setPicked(i);
    void sayWord(words[i].audio, shown(words[i]), language);
  }

  function pickMeaning(i: number) {
    if (picked === null || matched.includes(i)) return;
    unlockSound();
    if (picked === i) {
      const next = [...matched, i];
      drawLink(i);
      setMatched(next);
      setPicked(null);
      if (next.length === step.words.length) {
        const result = { right: missed.length === 0, missed };
        setMark(result.right ? "right" : "wrong");
        onGrade(result);
      } else pairSound(next.length);
    } else {
      wrongAnswerSound();
      setMissed((old) => (old.includes(picked) ? old : [...old, picked]));
      setMiss(i);
      window.setTimeout(() => setMiss(null), 450);
    }
  }

  return (
    <>
      <h1 className="pcp-title pwp-title">{t("Match the words", "وصّل كل كلمة بمعناها")}</h1>
      <p className="pcp-hint">
        {t("Tap a word, then its meaning.", "اكبس على الكلمة، وبعدين على معناها.")}
      </p>
      <div className="pcp-match pwp-match" ref={board}>
        {link && (
          <svg className="pwp-link" aria-hidden="true" key={link.id}>
            <line x1={link.x1} y1={link.y1} x2={link.x2} y2={link.y2} pathLength={1} />
          </svg>
        )}
        <div className="pcp-match-col" dir="ltr" lang={language}>
          {left.map((i) => (
            <button
              key={i}
              type="button"
              data-word={i}
              aria-pressed={picked === i}
              data-state={matched.includes(i) ? "right" : picked === i ? "picked" : undefined}
              disabled={matched.includes(i) || !!mark}
              onClick={() => pickWord(i)}
            >
              {shown(words[i])}
            </button>
          ))}
        </div>
        <div className="pcp-match-col" dir="rtl" lang="ar">
          {right.map((i) => (
            <button
              key={i}
              type="button"
              data-meaning={i}
              data-state={matched.includes(i) ? "right" : miss === i ? "wrong" : undefined}
              data-shake={miss === i ? "" : undefined}
              disabled={matched.includes(i) || picked === null || !!mark}
              onClick={() => pickMeaning(i)}
            >
              {words[i].emoji && <span aria-hidden="true">{words[i].emoji} </span>}
              {words[i].meaning}
            </button>
          ))}
        </div>
      </div>
      <Foot footRef={footRef} state={mark}>
        {mark ? (
          <Feedback
            mark={mark}
            t={t}
            onNext={onNext}
            extra={
              mark === "wrong" ? (
                <p>
                  {t("Go over:", "راجع:")}{" "}
                  <span dir="ltr" lang={language}>
                    {missed.map((i) => shown(words[i])).join(" · ")}
                  </span>
                </p>
              ) : undefined
            }
          />
        ) : (
          <p className="pcp-foot-note">
            {matched.length} {t("of", "من")} {step.words.length}
          </p>
        )}
      </Foot>
    </>
  );
}

function Letters({
  step,
  words,
  language,
  t,
  footRef,
  onGrade,
  onNext,
}: StepProps & { step: Extract<WordStep, { type: "letters" }> }) {
  const word = words[step.word];
  const [placed, setPlaced] = useState<number[]>([]);
  const [mark, setMark] = useState<Mark>();
  const target = word.word.toLocaleLowerCase();
  const flight = useTileFlight(placed);

  function place(i: number) {
    if (mark || placed.includes(i)) return;
    unlockSound();
    const next = [...placed, i];
    tileSound(next.length - 1);
    setPlaced(next);
    if (next.length === step.tiles.length) {
      const right = sameWord(next.map((at) => step.tiles[at]).join(""), target);
      setMark(right ? "right" : "wrong");
      onGrade({ right });
      window.setTimeout(() => void sayWord(word.audio, shown(word), language), 420);
    }
  }

  return (
    <>
      <h1 className="pcp-title pwp-title">{t("Build the word", "رتّب الحروف وركّب الكلمة")}</h1>
      <div className="pwp-prompt">
        {word.emoji && (
          <span className="pwp-emoji pwp-emoji-small" aria-hidden="true">
            {word.emoji}
          </span>
        )}
        <span className="pwp-meaning-big" dir="rtl" lang="ar">
          {word.meaning}
        </span>
        <SayButton word={word} language={language} t={t} />
      </div>
      <div
        ref={flight.line}
        className="pwp-slots"
        dir="ltr"
        lang={language}
        data-state={mark}
        data-shake={mark === "wrong" ? "" : undefined}
        aria-label={t("Your word", "كلمتك")}
      >
        {step.tiles.map((_, slot) => {
          const at = placed[slot];
          return at === undefined ? (
            <span key={`empty-${slot}`} className="pwp-slot" />
          ) : (
            <button
              key={`tile-${at}`}
              type="button"
              data-tile={at}
              className="pwp-tile pwp-tile-placed"
              style={{ ["--i" as string]: slot }}
              disabled={!!mark}
              aria-label={`${t("Remove", "شيل")} ${step.tiles[at]}`}
              onClick={() => setPlaced(placed.filter((value) => value !== at))}
            >
              {step.tiles[at]}
            </button>
          );
        })}
      </div>
      <div className="pwp-bank" dir="ltr" lang={language}>
        {step.tiles.map((letter, i) => (
          <button
            key={i}
            type="button"
            className="pwp-tile"
            data-used={placed.includes(i) ? "" : undefined}
            disabled={placed.includes(i) || !!mark}
            onClick={(event) => {
              flight.launch(i, event.currentTarget);
              place(i);
            }}
          >
            {letter}
          </button>
        ))}
      </div>
      <Foot footRef={footRef} state={mark}>
        {mark ? (
          <Feedback
            mark={mark}
            t={t}
            onNext={onNext}
            answer={
              <span dir="ltr" lang={language}>
                {shown(word)}
              </span>
            }
          />
        ) : (
          <div className="pcp-foot-row">
            <button
              type="button"
              className="pqp-btn pqp-btn-line pcp-grow"
              disabled={!placed.length}
              onClick={() => setPlaced([])}
            >
              <RotateCcw size={17} aria-hidden="true" />
              {t("Clear", "امسح")}
            </button>
          </div>
        )}
      </Foot>
    </>
  );
}

function Speak({
  word,
  language,
  t,
  footRef,
  onNext,
}: {
  word: StopWord;
  language: string;
  t: Copy;
  footRef: RefObject<HTMLElement | null>;
  onNext: () => void;
}) {
  const [stream, setStream] = useState<MediaStream | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => void sayWord(word.audio, shown(word), language), 300);
    return () => window.clearTimeout(timer);
  }, [language, word]);
  return (
    <>
      <h1 className="pcp-title pwp-title">{t("Say it", "قولها بصوتك")}</h1>
      <p className="pcp-hint">
        {t(
          "Listen, record yourself, then play both and compare.",
          "اسمع، سجّل صوتك، وبعدين قارن بين الثنين.",
        )}
      </p>
      <div className="pwp-card pwp-card-say" data-article={word.article ?? undefined}>
        {word.emoji && (
          <span className="pwp-emoji pwp-emoji-small" aria-hidden="true">
            {word.emoji}
          </span>
        )}
        <div className="pwp-head" dir="ltr" lang={language}>
          <ArticleChip word={word} />
          <span className="pwp-word">{word.word}</span>
        </div>
        <p className="pwp-meaning" dir="rtl" lang="ar">
          {word.meaning}
        </p>
        <div className="pwp-says">
          <SayButton word={word} language={language} t={t} />
          <SayButton word={word} language={language} t={t} slow />
        </div>
      </div>
      <div className="pwp-record">
        <VoiceRings stream={stream} />
        <FilmSpeaking t={t} stopVideo={stopWordVoice} onDone={onNext} onStream={setStream} />
      </div>
      <Foot footRef={footRef}>
        <button type="button" className="pqp-btn pqp-btn-dark pqp-check" onClick={onNext}>
          {t("Continue", "كمّل")}
        </button>
      </Foot>
    </>
  );
}

/**
 * Rings around the microphone that grow with the learner's voice while recording, and the time
 * recorded. The level is read each frame but the ring is restyled only when it changes visibly.
 */
function VoiceRings({ stream }: { stream: MediaStream | null }) {
  const ring = useRef<HTMLSpanElement>(null);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    setSeconds(0);
    if (!stream) return;
    const started = performance.now();
    const clock = window.setInterval(
      () => setSeconds(Math.floor((performance.now() - started) / 1000)),
      250,
    );
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor || reducedMotion()) return () => window.clearInterval(clock);
    let context: AudioContext | null = null;
    let frame = 0;
    try {
      context = new Ctor();
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      context.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      let shown = -1;
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let peak = 0;
        for (const value of data) peak = Math.max(peak, Math.abs(value - 128));
        const level = Math.min(1, peak / 64);
        const scale = Math.round((1 + level * 0.55) * 50) / 50;
        if (scale !== shown && ring.current) {
          ring.current.style.transform = `scale(${scale})`;
          shown = scale;
        }
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    } catch {
      /* the rings are a nicety; the recording works without them */
    }
    return () => {
      window.clearInterval(clock);
      cancelAnimationFrame(frame);
      void context?.close().catch(() => undefined);
    };
  }, [stream]);
  if (!stream) return null;
  return (
    <>
      <span className="pwp-rings" aria-hidden="true">
        <span ref={ring} className="pwp-ring-live" />
        <span className="pwp-ring-pulse" />
      </span>
      <p className="pwp-rec-time" role="timer">
        <span aria-hidden="true" />
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
      </p>
    </>
  );
}

function Finish({
  steps,
  results,
  pool,
  words,
  language,
  title,
  t,
  onBack,
  onRestart,
}: {
  steps: WordStep[];
  results: Record<number, Graded>;
  pool: PoolSentence[];
  words: StopWord[];
  language: string;
  title: string;
  t: Copy;
  onBack: () => void;
  onRestart: (only?: RoundTargets) => void;
}) {
  const summary = useMemo(() => wordRoundResult(steps, results), [results, steps]);
  const total = summary.graded;
  const score = summary.right;
  const share = total ? score / total : 1;
  const board = useStudySubjects();
  // After the exercises: the whole lesson (every word and its own sentences) into the learner's
  // flashcards, in a subject and sub-subject they pick (see lesson-cards.ts).
  const [place, setPlace] = useState<LessonCardPlace>(() =>
    suggestedPlace(lastLessonSubject(), title),
  );
  const faces = useMemo(() => lessonCardFaces(words, pool), [pool, words]);
  const [saved, setSaved] = useState<(SaveResult & LessonCardPlace) | null>(null);
  const [saveError, setSaveError] = useState("");
  const tested = useMemo(() => {
    const seen = new Set<number>();
    for (const step of steps) for (const word of stepWords(step)) seen.add(word);
    return [...seen].sort((a, b) => a - b);
  }, [steps]);
  const missed = summary.review.length + summary.reviewSentences.length;
  const percent = Math.round(share * 100);
  const stars = roundStars(score, total);
  const history = useMemo(() => roundHistory(steps, results), [results, steps]);
  const testedSentences = useMemo(() => {
    const seen = new Set<number>();
    for (const step of steps) for (const sentence of stepSentences(step)) seen.add(sentence);
    return [...seen].sort((a, b) => a - b);
  }, [steps]);
  const learntSentences = testedSentences.filter((i) => !summary.reviewSentences.includes(i));
  const [count, setCount] = useState(reducedMotion() ? percent : 0);
  const [filled, setFilled] = useState(reducedMotion());

  // The ring fills, the percentage counts up, then the stars light one by one with a bell each.
  useEffect(() => {
    quizDoneSound(share);
    const timers = Array.from({ length: stars }, (_, i) =>
      window.setTimeout(() => pairSound(i + 2), 700 + i * 240),
    );
    if (reducedMotion()) return () => timers.forEach((timer) => window.clearTimeout(timer));
    const start = performance.now();
    const length = 950;
    let frame = requestAnimationFrame(() => setFilled(true));
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / length);
      setCount(Math.round(percent * (1 - Math.pow(1 - p, 3))));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    if (percent > 0) frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [percent, share, stars]);

  const verdict = !total
    ? t("Nice work. These words are yours now.", "شغل حلو. هالكلمات صارت إلك.")
    : share >= 0.8
      ? t("Excellent work.", "ممتاز!")
      : share >= 0.5
        ? t("Good. Redo your mistakes to lock them in.", "شغل حلو. أعد الغلطات عشان تثبت.")
        : t(
            "Keep going. Meet the words again and retry.",
            "ولا يهمك. تعرّف عالكلمات مرة ثانية وجرّب.",
          );

  function saveCards() {
    setSaveError("");
    board.ensureDestination(place.subject, place.sub);
    const result = saveLessonCards(place, faces);
    if (!result.ok) {
      setSaveError(
        t(
          "The cards weren't saved. The browser may be out of space.",
          "ما انحفظت البطاقات. ممكن مساحة المتصفح مليانة، جرّب مرة ثانية.",
        ),
      );
      return;
    }
    rememberLessonSubject(place.subject);
    setSaved({ ...result, ...place });
  }

  const dots = (answers: boolean[] | undefined) =>
    answers?.length ? (
      <span className="pwp-dots" aria-label={answers.map((a) => (a ? "✓" : "✗")).join(" ")}>
        {answers.map((right, i) => (
          <i key={i} data-right={right ? "" : undefined} />
        ))}
      </span>
    ) : null;

  const wordRow = (i: number, order: number) => (
    <li key={`w-${i}`} style={{ ["--i" as string]: order }}>
      <button
        type="button"
        className="pwp-item"
        onClick={() => {
          unlockSound();
          void sayWord(words[i].audio, shown(words[i]), language, { asked: true });
        }}
      >
        <span className="pwp-item-emoji" aria-hidden="true">
          {words[i].emoji || "•"}
        </span>
        <span className="pwp-item-text">
          <bdi className="pwp-item-main" lang={language}>
            {shown(words[i])}
          </bdi>
          <bdi className="pwp-item-sub" lang="ar">
            {words[i].meaning}
          </bdi>
        </span>
        {dots(history.words.get(i))}
        <Volume2 className="pwp-item-say" size={18} aria-label={t("Hear it", "اسمعها")} />
      </button>
    </li>
  );

  const sentenceRow = (i: number, order: number) => (
    <li key={`s-${i}`} style={{ ["--i" as string]: order }}>
      <button
        type="button"
        className="pwp-item pwp-item-sentence"
        onClick={() => {
          unlockSound();
          void sayWord(pool[i].audio, pool[i].text, language, { asked: true });
        }}
      >
        <span className="pwp-item-emoji" aria-hidden="true">
          💬
        </span>
        <span className="pwp-item-text">
          <bdi className="pwp-item-main" lang={language}>
            {pool[i].text}
          </bdi>
          <bdi className="pwp-item-sub" lang="ar">
            {pool[i].meaning}
          </bdi>
        </span>
        {dots(history.sentences.get(i))}
        <Volume2 className="pwp-item-say" size={18} aria-label={t("Hear it", "اسمعها")} />
      </button>
    </li>
  );

  const RING = 2 * Math.PI * 52;
  const stats = [
    {
      value: `${summary.learnt.length}/${tested.length}`,
      label: t("Words learnt", "كلمات تعلمتها"),
    },
    ...(testedSentences.length
      ? [
          {
            value: `${learntSentences.length}/${testedSentences.length}`,
            label: t("Sentences understood", "جمل فهمتها"),
          },
        ]
      : []),
    ...(total
      ? [{ value: `${score}/${total}`, label: t("Right first time", "صح من أول مرة") }]
      : []),
  ];

  return (
    <section className="pqp-body pwp-result">
      {total > 0 && share >= 0.8 && <Confetti />}
      <div className="pwp-score">
        <div
          className="pwp-ring"
          data-tone={share >= 0.8 ? "high" : share >= 0.5 ? "mid" : "low"}
          data-filled={filled ? "" : undefined}
        >
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle className="pwp-ring-track" cx="60" cy="60" r="52" />
            <circle
              className="pwp-ring-fill"
              cx="60"
              cy="60"
              r="52"
              style={{
                strokeDasharray: RING,
                strokeDashoffset: filled ? RING * (1 - share) : RING,
              }}
            />
          </svg>
          <p className="pwp-ring-value" aria-label={`${percent}%`}>
            <b>{count}%</b>
            <small>{t("right", "صح")}</small>
          </p>
        </div>
        <div className="pwp-score-side">
          <p className="pqp-count">{t("Your result", "نتيجتك")}</p>
          <div
            className="pwp-stars"
            role="img"
            aria-label={t(`${stars} of 3 stars`, `${stars} من 3 نجوم`)}
          >
            {[0, 1, 2].map((i) => (
              <svg
                key={i}
                viewBox="0 0 24 24"
                data-on={i < stars ? "" : undefined}
                style={{ ["--i" as string]: i }}
                aria-hidden="true"
              >
                <path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z" />
              </svg>
            ))}
          </div>
          <p className="pwp-verdict">{verdict}</p>
        </div>
      </div>

      <ul className="pwp-stats">
        {stats.map((stat, i) => (
          <li key={stat.label} style={{ ["--i" as string]: i }}>
            <b dir="ltr">{stat.value}</b>
            <span>{stat.label}</span>
          </li>
        ))}
      </ul>

      <div className="pwp-actions">
        {missed > 0 ? (
          <button
            type="button"
            className="pqp-btn pqp-btn-dark"
            onClick={() => onRestart({ words: summary.review, sentences: summary.reviewSentences })}
          >
            <RotateCcw size={17} aria-hidden="true" />
            {t("Redo my mistakes", "أعد غلطاتي بس")}
          </button>
        ) : (
          <button type="button" className="pqp-btn pqp-btn-dark" onClick={onBack}>
            {t("Back to the path", "ارجع للمسار")}
          </button>
        )}
        {saved === null ? (
          <div className="pwp-save">
            <CardPlacePicker
              value={place}
              onChange={(next) => setPlace(next)}
              title={t("Keep this lesson in your flashcards", "خزّن كلمات الدرس بالفلاش كاردز")}
              hint={t(
                "Pick a subject and a sub-subject from your flashcards.",
                "اختار موضوع وموضوع فرعي من الفلاش كاردز تبعتك.",
              )}
              chosenLabel={t("They go to", "بتنحفظ في")}
            />
            <button type="button" className="pqp-btn pqp-btn-line" onClick={saveCards}>
              <FolderPlus size={17} aria-hidden="true" />
              {t(`Save all ${faces.length} cards`, `احفظ ${faces.length} بطاقة`)}
            </button>
          </div>
        ) : (
          <p role="status" className="pwp-saved">
            <Check size={16} aria-hidden="true" />{" "}
            {saved.added
              ? t(
                  `Saved ${saved.added} cards in ${saved.subject} / ${saved.sub}.`,
                  `انحفظت ${saved.added} بطاقة في «${saved.subject} / ${saved.sub}».`,
                )
              : t(
                  `They were all already in ${saved.subject} / ${saved.sub}.`,
                  `كلهم محفوظين من قبل في «${saved.subject} / ${saved.sub}».`,
                )}
            {saved.added > 0 && saved.already > 0
              ? t(` ${saved.already} were already there.`, ` و${saved.already} كانوا موجودين.`)
              : ""}
            {saved.full
              ? t(" The topic is full, so some were left out.", " الموضوع امتلأ، فما انحفظوا كلهم.")
              : ""}{" "}
            <Link to="/study">{t("Open flashcards", "افتح الفلاش كاردز")}</Link>
          </p>
        )}
        <div className="pwp-actions-row">
          <button type="button" className="pqp-btn pqp-btn-line" onClick={() => onRestart()}>
            {t("Start over", "من الأول")}
          </button>
          {missed > 0 && (
            <button type="button" className="pqp-btn pqp-btn-line" onClick={onBack}>
              {t("Back to the path", "ارجع للمسار")}
            </button>
          )}
        </div>
        {saveError && (
          <p role="alert" className="pqp-error">
            {saveError}
          </p>
        )}
      </div>

      {missed > 0 && (
        <section className="pwp-list" data-tone="review">
          <h2>
            {t("Go over these", "راجع هدول")}
            <span>{missed}</span>
          </h2>
          <ul>
            {summary.review.map(wordRow)}
            {summary.reviewSentences.map((i, n) => sentenceRow(i, summary.review.length + n))}
          </ul>
        </section>
      )}
      {summary.learnt.length + learntSentences.length > 0 && (
        <section className="pwp-list" data-tone="learnt">
          <h2>
            {t("You've got these", "تعلّمتها")}
            <span>{summary.learnt.length + learntSentences.length}</span>
          </h2>
          <ul>
            {summary.learnt.map(wordRow)}
            {learntSentences.map((i, n) => sentenceRow(i, summary.learnt.length + n))}
          </ul>
        </section>
      )}
    </section>
  );
}

const CONFETTI_COLORS = ["#f5a524", "#15803d", "#2563eb", "#dc2626", "#7c5cff", "#d6336c"];

/** A single burst of paper from behind the score (a good round only; none with reduced motion). */
function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => {
        const angle = (i / 26) * Math.PI * 2 + ((i * 37) % 10) / 20;
        const distance = 110 + ((i * 53) % 90);
        return {
          x: Math.round(Math.cos(angle) * distance),
          y: Math.round(Math.sin(angle) * distance * 0.75 - 30),
          r: (i * 97) % 360,
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          delay: (i % 5) * 30,
        };
      }),
    [],
  );
  return (
    <span className="pwp-confetti" aria-hidden="true">
      {pieces.map((piece, i) => (
        <i
          key={i}
          style={{
            ["--x" as string]: `${piece.x}px`,
            ["--y" as string]: `${piece.y}px`,
            ["--r" as string]: `${piece.r}deg`,
            ["--d" as string]: `${piece.delay}ms`,
            background: piece.color,
          }}
        />
      ))}
    </span>
  );
}

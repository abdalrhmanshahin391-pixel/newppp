import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Eye,
  Loader2,
  Plus,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/legacy-client";
import { ttsHeaders } from "@/lib/tts-auth";
import {
  adminDraftStopWords,
  adminSaveStopWords,
  adminWordBooks,
} from "@/lib/path-words.functions";
import {
  ARTICLES,
  MAX_STOP_WORDS,
  MIN_STOP_WORDS,
  WORDS_AUDIO_BUCKET,
  WORD_EXERCISES,
  WORD_EXERCISE_LABEL,
  cleanStopWord,
  cleanStopWords,
  hasStudioVoice,
  missingAudio,
  spokenWord,
  unusedAudio,
  wordExerciseList,
  type Article,
  type StopWord,
  type WordExercise,
} from "@/lib/path-words";
import { moveEntry } from "@/lib/film-clips";
import { useWorkspaceDraft, useWorkspaceGuard, useWorkspaceTask } from "../admin/WorkspaceGuard";
import { sayWord } from "../words-page/word-voice";

const BLANK: Omit<StopWord, "id"> = {
  word: "",
  article: null,
  plural: "",
  meaning: "",
  example: "",
  example_ar: "",
  emoji: "",
  audio: "",
  audio_slow: "",
  example_audio: "",
};

const message = (cause: unknown) =>
  cause instanceof Error ? cause.message : "ما زبطت. جرّب مرة ثانية.";

const newId = () => crypto.randomUUID();

/**
 * The words of one «كلمات» stop: draft them from a book's pages with the AI, add or edit them by
 * hand, choose the exercises, and publish. Publishing records each word's voice once (normal and
 * slow, and its example) into the public word-audio bucket, then saves the list.
 */
export function WordStopEditor({
  stop,
  onSaved,
  onClose,
}: {
  stop: { id: string; title: string };
  onSaved: () => Promise<void> | void;
  onClose: () => void;
}) {
  const saveFn = useServerFn(adminSaveStopWords);
  const draftFn = useServerFn(adminDraftStopWords);
  const booksFn = useServerFn(adminWordBooks);
  const current = useQuery({
    queryKey: ["path-words-admin", stop.id],
    queryFn: async () => {
      const item = await supabase
        .from("rita_path_items")
        .select("language")
        .eq("id", stop.id)
        .maybeSingle();
      if (item.error) throw item.error;
      const language = (item.data as { language: string | null } | null)?.language || "en";
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const r = await (supabase as any)
        .from("rita_path_words")
        .select("words, exercises")
        .eq("item_id", stop.id)
        .maybeSingle();
      if (r.error) {
        if (
          /could not find|does not exist|schema cache|PGRST20[0-9]|42P01/i.test(
            `${r.error.code ?? ""} ${r.error.message ?? ""}`,
          )
        )
          throw new Error(
            "محطات الكلمات بحاجة لتحديث قاعدة البيانات: طبّق ملف SQL «محطة الكلمات» أولاً.",
          );
        throw r.error;
      }
      const row = r.data as { words: unknown; exercises: string[] | null } | null;
      return {
        language,
        words: cleanStopWords(row?.words ?? [], language),
        exercises: wordExerciseList(row?.exercises),
        saved: !!row,
      };
    },
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const language = current.data?.language ?? "en";
  const german = language === "de";
  const books = useQuery({
    queryKey: ["word-books", language],
    queryFn: () => booksFn({ data: { language } }),
    enabled: !!current.data,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });

  const [words, setWords] = useState<StopWord[] | null>(null);
  const [exercises, setExercises] = useState<WordExercise[]>([...WORD_EXERCISES]);
  const [open, setOpen] = useState<string | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [book, setBook] = useState("");
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(2);
  const [count, setCount] = useState(10);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [saved, setSaved] = useState(false);
  const finish = useWorkspaceTask(busy);
  const guard = useWorkspaceGuard();
  useWorkspaceDraft(words ? { words, exercises } : null);

  useEffect(() => {
    if (!current.data || words) return;
    setWords(current.data.words);
    setExercises(current.data.exercises);
    setSaved(current.data.saved && current.data.words.length >= MIN_STOP_WORDS);
  }, [current.data, words]);

  useEffect(() => {
    if (!book && books.data?.length) setBook(books.data[0].id);
  }, [book, books.data]);

  const chosenBook = books.data?.find((row) => row.id === book);
  const list = words ?? [];
  const ready = useMemo(() => cleanStopWords(list, language), [list, language]);
  const incomplete = list.length - ready.length;

  function edit(id: string, change: Partial<StopWord>) {
    setSaved(false);
    setWords((old) => (old ?? []).map((word) => (word.id === id ? { ...word, ...change } : word)));
  }

  function addBlank() {
    const id = newId();
    setSaved(false);
    setWords((old) => [...(old ?? []), { id, ...BLANK }]);
    setOpen(id);
  }

  async function draft() {
    if (!book) return;
    setBusy(true);
    setError("");
    setNote("");
    try {
      const room = MAX_STOP_WORDS - ready.length;
      if (room <= 0) throw new Error(`المحطة فيها ${MAX_STOP_WORDS} كلمة، وهاد الحد.`);
      const drafted = await draftFn({
        data: {
          curriculumId: book,
          from: Math.min(from, to),
          to: Math.max(from, to),
          count: Math.max(4, Math.min(count, room)),
          avoid: ready.map((word) => word.word),
        },
      });
      const merged = cleanStopWords([...list, ...drafted], language);
      const before = new Set(list.map((word) => word.id));
      const added = merged.filter((word) => !before.has(word.id));
      setWords(merged);
      setFresh(new Set(added.map((word) => word.id)));
      setSaved(false);
      setNote(
        added.length
          ? `انضافت ${added.length} كلمة. راجعها وعدّل اللي بدك قبل النشر.`
          : "ما في كلمات جديدة بهاي الصفحات.",
      );
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }

  /** Records the voices still missing. Returns the words with their files and how many failed. */
  async function recordVoices(clean: StopWord[]) {
    if (!hasStudioVoice(language)) return { words: clean, failed: 0 };
    const jobs = missingAudio(stop.id, clean, language);
    const next = clean.map((word) => ({ ...word }));
    let done = 0;
    let failed = 0;
    const signedIn = await ttsHeaders();
    if (!signedIn) throw new Error("سجّل دخولك من جديد عشان نقدر نسجّل النطق.");
    const headers: Record<string, string> = signedIn;
    setProgress(jobs.length ? `عم نسجّل النطق… 0 / ${jobs.length}` : "");
    const queue = [...jobs];
    async function worker() {
      for (let job = queue.shift(); job; job = queue.shift()) {
        try {
          const response = await fetch("/api/german/tts", {
            method: "POST",
            headers,
            body: JSON.stringify({
              text: job.text,
              lang: language,
              style: job.field === "audio_slow" ? "slow" : "fast",
            }),
          });
          if (!response.ok) throw new Error(String(response.status));
          const blob = await response.blob();
          if (blob.size < 512) throw new Error("empty");
          const uploaded = await supabase.storage
            .from(WORDS_AUDIO_BUCKET)
            .upload(job.path, blob, { contentType: "audio/mpeg", upsert: true });
          if (uploaded.error) throw new Error(uploaded.error.message);
          next[job.index][job.field] = job.path;
        } catch {
          next[job.index][job.field] = "";
          failed += 1;
        }
        done += 1;
        setProgress(`عم نسجّل النطق… ${done} / ${jobs.length}`);
      }
    }
    await Promise.all([worker(), worker(), worker()]);
    return { words: next, failed };
  }

  async function publish() {
    setBusy(true);
    setError("");
    setNote("");
    try {
      if (ready.length < MIN_STOP_WORDS)
        throw new Error(`المحطة بدها ${MIN_STOP_WORDS} كلمات على الأقل (كلمة ومعناها).`);
      const voiced = await recordVoices(ready);
      setProgress("عم ننشر…");
      const result = await saveFn({
        data: { itemId: stop.id, words: voiced.words, exercises },
      });
      setWords(result.words);
      setFresh(new Set());
      // Files no word uses any more (a word changed or was removed) are cleared away.
      const folder = `words/${stop.id}`;
      const listed = await supabase.storage.from(WORDS_AUDIO_BUCKET).list(folder, { limit: 1000 });
      const stale = unusedAudio(
        (listed.data ?? []).map((file) => `${folder}/${file.name}`),
        result.words,
      );
      if (stale.length) await supabase.storage.from(WORDS_AUDIO_BUCKET).remove(stale);
      finish();
      guard?.saved();
      setSaved(true);
      setNote(
        voiced.failed
          ? `انحفظت المحطة. ${voiced.failed} تسجيل ما زبط، فبتحكي الكلمة بصوت المتصفح لحد ما تنشر مرة ثانية.`
          : "انحفظت المحطة وصارت جاهزة للطلاب.",
      );
      await onSaved();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
      setProgress("");
    }
  }

  if (current.isPending || !words)
    return current.error ? (
      <p role="alert" className="text-[15px] text-[#8c1a31]">
        {message(current.error)}
      </p>
    ) : (
      <p role="status" className="flex items-center gap-2 text-[15px]">
        <Loader2 size={16} className="animate-spin" aria-hidden="true" /> جاري تحميل الكلمات…
      </p>
    );

  return (
    <fieldset
      dir="rtl"
      disabled={busy}
      className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 text-start"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="me-auto text-[17px] font-bold">
          كلمات المحطة · {ready.length}
          <span className="ms-2 text-[13px] font-normal text-[var(--pp-muted)]">
            {language.toUpperCase()}
          </span>
        </h3>
        {saved && (
          <Link
            to="/path-words/$itemId"
            params={{ itemId: stop.id }}
            className="rita-btn rita-btn-quiet rita-btn-sm"
          >
            <Eye size={16} aria-hidden="true" /> جرّب المحطة
          </Link>
        )}
      </div>

      <fieldset className="grid gap-3 rounded-xl border border-[var(--pp-line)] bg-[#fffaf0] p-3">
        <legend className="px-1 text-[15px] font-bold">اسحب كلمات من صفحات كتاب</legend>
        {books.isPending ? (
          <p role="status" className="flex items-center gap-2 text-[14px]">
            <Loader2 size={15} className="animate-spin" aria-hidden="true" /> جاري تحميل الكتب…
          </p>
        ) : !books.data?.length ? (
          <p className="text-[14px] text-[var(--pp-muted)]">
            ما في كتب {language.toUpperCase()} إلها صفحات مقروءة. أضف كتاب واقرأ صفحاته أولاً، أو
            أضف الكلمات بإيدك من تحت.
          </p>
        ) : (
          <>
            <label className="grid gap-1 text-[14px] font-semibold">
              الكتاب
              <select
                value={book}
                onChange={(event) => setBook(event.target.value)}
                className="min-h-11 rounded-xl border border-[var(--pp-line)] bg-white px-3 font-normal"
              >
                {books.data.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.title} · {row.level} · {row.page_count} صفحة
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-3 gap-2">
              <label className="grid gap-1 text-[14px] font-semibold">
                من صفحة
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={chosenBook?.page_count}
                  value={from}
                  onChange={(event) => setFrom(Math.max(1, Number(event.target.value) || 1))}
                  className="min-h-11 rounded-xl border border-[var(--pp-line)] bg-white px-3 font-normal"
                />
              </label>
              <label className="grid gap-1 text-[14px] font-semibold">
                لصفحة
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={chosenBook?.page_count}
                  value={to}
                  onChange={(event) => setTo(Math.max(1, Number(event.target.value) || 1))}
                  className="min-h-11 rounded-xl border border-[var(--pp-line)] bg-white px-3 font-normal"
                />
              </label>
              <label className="grid gap-1 text-[14px] font-semibold">
                كم كلمة
                <select
                  value={count}
                  onChange={(event) => setCount(Number(event.target.value))}
                  className="min-h-11 rounded-xl border border-[var(--pp-line)] bg-white px-3 font-normal"
                >
                  {[6, 8, 10, 12, 15].map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {Math.abs(to - from) >= 10 && (
              <p className="text-[13px] text-[#8c1a31]">أقصى شي 10 صفحات بالمرة.</p>
            )}
            <button
              type="button"
              className="rita-btn rita-btn-soft justify-self-start"
              disabled={!book || Math.abs(to - from) >= 10 || ready.length >= MAX_STOP_WORDS}
              onClick={() => void draft()}
            >
              {busy && !progress ? (
                <Loader2 size={16} className="animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles size={16} aria-hidden="true" />
              )}
              جهّز الكلمات من الصفحات
            </button>
          </>
        )}
      </fieldset>

      {list.length === 0 ? (
        <p className="rounded-xl border-2 border-dashed border-[var(--pp-line)] p-4 text-center text-[14px] text-[var(--pp-muted)]">
          ما في كلمات بالمحطة. اسحبها من كتاب فوق أو أضفها بإيدك.
        </p>
      ) : (
        <ol className="grid gap-2">
          {list.map((word, index) => {
            const valid = !!cleanStopWord(word, language);
            const expanded = open === word.id;
            return (
              <li
                key={word.id}
                className={`grid min-w-0 gap-2 rounded-xl border bg-white p-2 ${
                  fresh.has(word.id)
                    ? "border-[#f5a524]"
                    : valid
                      ? "border-[var(--pp-line)]"
                      : "border-[#e8a3a3]"
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="w-5 text-center text-[13px] tabular-nums text-[var(--pp-muted)]">
                    {index + 1}
                  </span>
                  <span className="w-7 text-center text-[22px]" aria-hidden="true">
                    {word.emoji}
                  </span>
                  <button
                    type="button"
                    className="grid min-w-0 flex-1 text-start"
                    aria-expanded={expanded}
                    onClick={() => setOpen(expanded ? null : word.id)}
                  >
                    <span className="truncate text-[15px] font-bold" dir="ltr" lang={language}>
                      {word.word ? spokenWord(word) : "كلمة جديدة"}
                    </span>
                    <span className="truncate text-[13px] text-[var(--pp-muted)]" dir="rtl">
                      {word.meaning || "بدون معنى"}
                      {word.audio ? " · 🔊" : ""}
                    </span>
                  </button>
                  <span className="ms-auto flex shrink-0 gap-1">
                    <button
                      type="button"
                      className="rita-btn rita-btn-quiet rita-btn-sm !px-2"
                      aria-label={`اسمع ${word.word}`}
                      disabled={!word.word}
                      onClick={() =>
                        void sayWord(word.audio, spokenWord(word), language, { asked: true })
                      }
                    >
                      <Volume2 size={16} />
                    </button>
                    <button
                      type="button"
                      className="rita-btn rita-btn-quiet rita-btn-sm !px-2"
                      aria-label="لفوق"
                      disabled={index === 0}
                      onClick={() => {
                        setSaved(false);
                        setWords(moveEntry(list, index, -1));
                      }}
                    >
                      <ArrowUp size={16} />
                    </button>
                    <button
                      type="button"
                      className="rita-btn rita-btn-quiet rita-btn-sm !px-2"
                      aria-label="لتحت"
                      disabled={index === list.length - 1}
                      onClick={() => {
                        setSaved(false);
                        setWords(moveEntry(list, index, 1));
                      }}
                    >
                      <ArrowDown size={16} />
                    </button>
                    <button
                      type="button"
                      className="rita-btn rita-btn-quiet rita-btn-sm !px-2"
                      aria-label={`عدّل ${word.word || "الكلمة"}`}
                      aria-expanded={expanded}
                      onClick={() => setOpen(expanded ? null : word.id)}
                    >
                      <ChevronDown
                        size={16}
                        className={
                          expanded ? "rotate-180 transition-transform" : "transition-transform"
                        }
                      />
                    </button>
                    <button
                      type="button"
                      className="rita-btn rita-btn-quiet rita-btn-sm !px-2"
                      aria-label={`شيل ${word.word || "الكلمة"}`}
                      onClick={() => {
                        setSaved(false);
                        setWords(list.filter((value) => value.id !== word.id));
                      }}
                    >
                      <X size={16} />
                    </button>
                  </span>
                </div>
                {expanded && (
                  <div className="grid gap-2 border-t border-[var(--pp-line)] pt-2 sm:grid-cols-2">
                    <Field label="الكلمة" dir="ltr" lang={language}>
                      <input
                        value={word.word}
                        maxLength={60}
                        onChange={(event) => edit(word.id, { word: event.target.value })}
                      />
                    </Field>
                    <Field label="المعنى بالعربي" dir="rtl" lang="ar">
                      <input
                        value={word.meaning}
                        maxLength={80}
                        onChange={(event) => edit(word.id, { meaning: event.target.value })}
                      />
                    </Field>
                    {german && (
                      <>
                        <Field label="الأداة (للأسماء)">
                          <select
                            value={word.article ?? ""}
                            onChange={(event) =>
                              edit(word.id, {
                                article: (event.target.value || null) as Article | null,
                              })
                            }
                          >
                            <option value="">بدون</option>
                            {ARTICLES.map((article) => (
                              <option key={article} value={article}>
                                {article}
                              </option>
                            ))}
                          </select>
                        </Field>
                        <Field label="الجمع (للأسماء)" dir="ltr" lang="de">
                          <input
                            value={word.plural}
                            maxLength={60}
                            onChange={(event) => edit(word.id, { plural: event.target.value })}
                          />
                        </Field>
                      </>
                    )}
                    <Field label="جملة مثال (فيها الكلمة نفسها)" dir="ltr" lang={language}>
                      <input
                        value={word.example}
                        maxLength={200}
                        onChange={(event) => edit(word.id, { example: event.target.value })}
                      />
                    </Field>
                    <Field label="ترجمة المثال" dir="rtl" lang="ar">
                      <input
                        value={word.example_ar}
                        maxLength={240}
                        onChange={(event) => edit(word.id, { example_ar: event.target.value })}
                      />
                    </Field>
                    <Field label="إيموجي">
                      <input
                        value={word.emoji}
                        maxLength={16}
                        onChange={(event) => edit(word.id, { emoji: event.target.value })}
                      />
                    </Field>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
      <button
        type="button"
        className="rita-btn rita-btn-quiet justify-self-start"
        disabled={list.length >= MAX_STOP_WORDS}
        onClick={addBlank}
      >
        <Plus size={16} aria-hidden="true" /> أضف كلمة بإيدك
      </button>
      {incomplete > 0 && (
        <p className="text-[13px] text-[#8c1a31]">
          {incomplete} كلمة ناقصة (بدها الكلمة ومعناها) أو مكرّرة، وما رح تنحفظ.
        </p>
      )}

      <fieldset className="grid gap-2 rounded-xl border border-[var(--pp-line)] p-3">
        <legend className="px-1 text-[15px] font-bold">التمارين بهاي المحطة</legend>
        <p className="text-[13px] text-[var(--pp-muted)]">
          المتعلم بيتعرّف على كل كلمة أول (صوت، معنى، مثال)، وبعدين بيحل التمارين اللي بتختارها هون.
        </p>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {WORD_EXERCISES.map((exercise) => {
            const on = exercises.includes(exercise);
            return (
              <label
                key={exercise}
                className="flex min-h-11 cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--pp-grey)]"
              >
                <input
                  type="checkbox"
                  className="mt-1 size-4 accent-[var(--pp-ink)]"
                  checked={on}
                  disabled={on && exercises.length === 1}
                  onChange={() => {
                    setSaved(false);
                    setExercises(
                      WORD_EXERCISES.filter((value) =>
                        value === exercise ? !on : exercises.includes(value),
                      ),
                    );
                  }}
                />
                <span className="grid">
                  <span className="text-[14px] font-semibold">
                    {WORD_EXERCISE_LABEL[exercise].ar}
                  </span>
                  <span className="text-[12px] text-[var(--pp-muted)]">
                    {WORD_EXERCISE_LABEL[exercise].hint}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {!hasStudioVoice(language) && (
        <p className="rounded-xl bg-[#fff6e5] p-3 text-[13px] text-[#6b4100]">
          النطق المسجّل متاح للإنجليزي والألماني. بهاي اللغة بتحكي الكلمات بصوت المتصفح.
        </p>
      )}
      {progress && (
        <p role="status" className="flex items-center gap-2 text-[14px]">
          <Loader2 size={15} className="animate-spin" aria-hidden="true" /> {progress}
        </p>
      )}
      {note && (
        <p role="status" className="text-[14px] text-[#14632f]">
          {note}
        </p>
      )}
      {error && (
        <p role="alert" className="text-[14px] text-[#8c1a31]">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="rita-btn rita-btn-primary"
          disabled={ready.length < MIN_STOP_WORDS}
          onClick={() => void publish()}
        >
          {busy && progress ? "جاري النشر…" : `انشر المحطة (${ready.length} كلمة)`}
        </button>
        <button type="button" className="rita-btn rita-btn-quiet" onClick={onClose}>
          سكّر
        </button>
      </div>
    </fieldset>
  );
}

function Field({
  label,
  dir,
  lang,
  children,
}: {
  label: string;
  dir?: "ltr" | "rtl";
  lang?: string;
  children: ReactNode;
}) {
  return (
    <label className="grid min-w-0 gap-1 text-[13px] font-semibold">
      {label}
      <span
        dir={dir}
        lang={lang}
        className="grid [&>*]:min-h-10 [&>*]:rounded-lg [&>*]:border [&>*]:border-[var(--pp-line)] [&>*]:bg-white [&>*]:px-3 [&>*]:text-[15px] [&>*]:font-normal"
      >
        {children}
      </span>
    </label>
  );
}

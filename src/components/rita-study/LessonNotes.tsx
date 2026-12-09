// Uzyra's column beside a lesson's guide (Dec 2026): written answers only. The lesson page has no
// call any more (no microphone, no hold to start, no voice from Uzyra): the study circle and the
// message field ask, and Uzyra answers in writing. The look is the free conversation's
// (free-talk.css): her mark beside each answer, the learner's black bubbles, a white field with a
// black send, «كلماتي» on a black island, and before anything is asked the same start screen with
// the lesson's name and her cube.
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowUp, Layers, Loader2 } from "lucide-react";
import { toast } from "@/lib/toast";
import { useEmithServerFn } from "@/hooks/useEmithServerFn";
import { useAuth } from "@/hooks/useAuth";
import { useExplanationLanguage } from "@/hooks/useExplanationLanguage";
import { studyAskText } from "@/lib/study/study-request.functions";
import { cleanQuestion, MAX_QUESTION_CHARS, type ChatLine } from "@/lib/study/lesson-question";
import { UzyraMark } from "@/components/brand/UzyraMark";
import { ChatText } from "@/components/rita/ChatText";
import { FreeTalkIntro } from "@/components/rita/FreeTalk";
import { LearningTray } from "@/components/rita/LearningTray";
import { useLearningTray } from "@/components/rita/useLearningTray";
import type { OrbLevels } from "@/components/rita-live/VoiceOrb";
import { RitaCube } from "./RitaCube";
import { FlyingCube, StickyScroll } from "./RitaColumn";

/** A request from the circle is posted as "[label] «quote»"; this is its label. */
const REQUEST_LINE = /^\[([^\]]{1,40})\]\s*«([\s\S]*)»$/;

export type NoteLine = ChatLine & { id: string };

function requestLabel(line: NoteLine | undefined): string {
  return line?.role === "you" ? (REQUEST_LINE.exec(line.text)?.[1] ?? "") : "";
}

export function LessonNotes({
  lessonId,
  preview,
  lessonTitle,
  lines,
  onLine,
  status,
  onPhrase,
}: {
  lessonId: string;
  preview: boolean;
  lessonTitle: string;
  lines: NoteLine[];
  /** Adds a line to the column (the page keeps them; they are not saved after the visit). */
  onLine: (role: ChatLine["role"], text: string) => void;
  /** The circle's request in progress or failed (the page's card). */
  status?: ReactNode;
  /** A word in Uzyra's answer: meaning and pronunciation. */
  onPhrase?: (phrase: string) => void;
}) {
  const { user } = useAuth();
  const tray = useLearningTray(user?.id);
  const askFn = useEmithServerFn(studyAskText);
  const { value: language } = useExplanationLanguage();
  const [draft, setDraft] = useState("");
  const [asking, setAsking] = useState(false);
  const levels = useRef<OrbLevels>({ input: 0, output: 0 });
  const latest = useRef(lines);
  latest.current = lines;
  const started = lines.length > 0 || Boolean(status);

  // A new lesson starts with an empty field.
  useEffect(() => setDraft(""), [lessonId]);

  async function ask(event: FormEvent) {
    event.preventDefault();
    const question = cleanQuestion(draft);
    if (!question || asking) return;
    const recent = latest.current.map(({ role, text }) => ({ role, text }));
    setDraft("");
    setAsking(true);
    onLine("you", question);
    try {
      const result = await askFn({
        data: {
          lessonId,
          preview,
          requestId: crypto.randomUUID(),
          question,
          recent,
          language,
        },
      });
      if (!result.ok) {
        toast.message(result.message);
        setDraft(question);
        return;
      }
      onLine("rita", result.text);
    } catch {
      toast.message("ما وصل سؤالك. جرّب مرة ثانية.");
      setDraft(question);
    } finally {
      setAsking(false);
    }
  }

  const words = (
    <button
      type="button"
      onClick={() => void tray.openTray()}
      className="uz-rc-chip-tag is-button"
      aria-label={`كلماتي (${tray.entries.length})`}
    >
      <Layers size={15} aria-hidden="true" />
      كلماتي
      {tray.entries.length > 0 && <span className="uz-rc-count">{tray.entries.length}</span>}
    </button>
  );

  return (
    <main
      className="edith-premium uz-rc uz-rc-page uz-rc-study uz-rc-notes text-[var(--pp-ink)]"
      data-phase={started ? "chat" : "intro"}
      dir="rtl"
      style={{ fontFamily: "var(--font-grotesk)" }}
    >
      {started ? (
        <StickyScroll
          follow={`${lines.length}:${lines[lines.length - 1]?.text.length ?? 0}:${asking}:${Boolean(status)}`}
        >
          <div className="uz-rc-chat">
            {lines.map((line, index) => {
              if (line.role === "you") {
                const request = REQUEST_LINE.exec(line.text);
                return (
                  <div key={line.id} className="uz-rc-you uz-msg-in">
                    {request && <span className="uz-rc-tag">{request[1]}</span>}
                    <ChatText text={request ? request[2]! : line.text} />
                  </div>
                );
              }
              const tag = requestLabel(lines[index - 1]);
              return (
                <div key={line.id} className="uz-rc-rita uz-msg-in ft-reply">
                  <span className="ft-reply-mark" aria-hidden="true">
                    <UzyraMark />
                  </span>
                  <div className="ft-reply-body">
                    <span className="sr-only">يوزرا: </span>
                    {tag && <span className="ft-reply-tag">{tag}</span>}
                    {/* A part of it can be selected and explained simply (StudyPage). */}
                    <div data-reply-text="">
                      <ChatText text={line.text} onPhrase={onPhrase} />
                    </div>
                  </div>
                </div>
              );
            })}
            {asking && (
              <div className="uz-rc-rita uz-msg-in ft-reply" role="status">
                <span className="ft-reply-mark" aria-hidden="true">
                  <UzyraMark />
                </span>
                <p className="ft-reply-body uz-rc-notes-wait">
                  <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                  يوزرا بتكتب…
                </p>
              </div>
            )}
            {status}
          </div>
        </StickyScroll>
      ) : (
        <FreeTalkIntro
          words={{
            kicker: "درس مع يوزرا",
            headline: lessonTitle || "الدرس قدّامك",
            lead: "حدّد أي جزء من الملف واكبس على الدائرة، أو اكتب سؤالك تحت.",
          }}
        />
      )}

      <div className="uz-rc-dock">
        <form onSubmit={ask} className="uz-rc-bar ft-bar uz-rc-notes-bar">
          <div className="ft-field">
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="اكتب سؤالك عن الدرس…"
              aria-label="اكتب سؤالك عن الدرس"
              maxLength={MAX_QUESTION_CHARS}
              dir="auto"
              className="uz-rc-input"
            />
            <button
              type="submit"
              disabled={asking || !draft.trim()}
              className="uz-rc-send"
              aria-label="إرسال"
              title="إرسال"
            >
              {asking ? (
                <Loader2 size={18} className="animate-spin" aria-hidden="true" />
              ) : (
                <ArrowUp size={18} strokeWidth={2.4} aria-hidden="true" />
              )}
            </button>
          </div>
          <div className="ft-island" role="group" aria-label="أدوات">
            {words}
          </div>
        </form>
        {tray.latest && (
          <p role="status" className="uz-rc-word is-small">
            {tray.latest}
          </p>
        )}
      </div>

      {!started && (
        <FlyingCube chatting={false}>
          <RitaCube levelsRef={levels} mode={asking ? "thinking" : "idle"} label="يوزرا" />
        </FlyingCube>
      )}
      <LearningTray tray={tray} />
    </main>
  );
}

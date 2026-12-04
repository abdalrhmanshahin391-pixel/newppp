import {type VoiceTimeSnapshot} from "@/lib/free-talk-time";
import {VoiceTimeOver} from "@/components/rita/VoiceTimeOver";
import { useServerFn } from "@tanstack/react-start";
import { myFreeTalkBudget } from "@/lib/free-talk.functions";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  FormEvent,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { QueryClientContext } from "@tanstack/react-query";
import { useGroqRequests } from "@/hooks/useGroqRequests";
import { useEmithPack } from "@/hooks/useEmithPack";
import { latestStatus } from "@/hooks/useEmithServerFn";
import { groqRequestLevel } from "@/lib/groq-requests";
import { packPrice } from "@/lib/emith-packs";
import {
  ArrowUp,
  AudioLines,
  Check,
  Layers,
  Loader2,
  Mic,
  MicOff,
  PenLine,
  PhoneOff,
  Send,
  Sparkles,
  Square,
  X,
  ArrowLeft,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { isGermanItem, type LearningItem, type SaveTarget } from "@/lib/rita-learning";
import { hasRitaLanguageLearningIntent } from "@/lib/rita-learning-intent";
import { stripModelNotes } from "@/lib/rita-model-notes";
import {
  asGrammarMark,
  readGrammarMark,
  shownMark,
  type GrammarMark,
  type ShownMark,
} from "@/lib/rita-grammar-mark";
import { playMarkSound, warmMarkSound } from "./mark-sound";
import { BoardCard, FreeTalkBoard, useBoardSide, type BoardHandle } from "./FreeTalkBoard";
import { FreeTalkEmith, type BoardPick } from "./FreeTalkEmith";
import { boardsFrom, hasBoardMarker } from "@/lib/free-talk-board";
import { splitSheet } from "@/lib/rita-sheet";
import { SentenceCoach } from "@/components/rita/SentenceCoach";
import { matchSubject, subjectOptions } from "@/lib/rita-learning-tree";
import {
  LearnerTurn,
  RitaReplyAccumulator,
  settleDraftReply,
  upsertDraftReply,
  wasRitaInterrupted,
} from "@/lib/rita-v3-heard";
import { orbModeFor, type RitaMood } from "@/components/rita-live/RitaStage";
import { ChatText } from "./ChatText";
import { PhraseDialog } from "./PhraseDialog";
import { stopPhraseAudio } from "@/lib/phrase-cache";
import { groupTurns, showCaption } from "./chat-text";
import { skipsFiller } from "./short-turn";
import { LearningTray } from "./LearningTray";
import { useLearningTray } from "./useLearningTray";
import { ProHeader } from "@/components/home/procreate/ProHeader";
import { VoiceOrb } from "@/components/rita-live/VoiceOrb";
import { RitaCube } from "@/components/rita-study/RitaCube";
import { FlyingCube, StickyScroll } from "@/components/rita-study/RitaColumn";
import { UzyraWordmark } from "@/components/brand/UzyraWordmark";
import { UzyraMark } from "@/components/brand/UzyraMark";
import { HoldToStart } from "@/components/rita/HoldToStart";
import type { OrbLevels } from "@/components/rita-live/VoiceOrb";
import { useRitaLesson } from "@/components/rita-lessons/useRitaLesson";
import { useLessonRun } from "@/components/rita-lessons/useLessonRun";
import { LessonFlow } from "@/components/rita-lessons/LessonFlow";
import { EngineCheck } from "@/components/rita-lessons/admin/EngineCheck";
import { ExerciseWindow } from "@/components/rita-lessons/ExerciseWindow";
import { useLessonVoice, type LessonSignal } from "@/components/rita-lessons/useLessonVoice";
import type { SampleKey } from "@/lib/rita-lesson-run";
import {
  LessonObjectivesPanel,
  LessonResourcesPanel,
  LessonResultCard,
  LessonResultChip,
} from "@/components/rita-lessons/LessonPanels";
import { dbLanguage, getActiveLanguage, setVoiceSessionActive } from "@/lib/language-scope";
import { useExplanationLanguage } from "@/hooks/useExplanationLanguage";
import type { ExplanationLanguage } from "@/lib/explanation-language";
import { ledgerMetadata } from "@/lib/rita-turn-ledger";
import { issueReportRow, type IssueCategory } from "@/lib/rita-issue-report";
import { ReplyReport } from "@/components/rita/ReplyReport";
import {
  VoiceAttempt,
  guardVoiceCallbacks,
  failureCode,
  isRecoverableVoiceError,
  voiceErrorMessage,
  voiceStateWord,
  type VoicePhase,
} from "@/lib/rita-voice-connection";
import { MetricQueue } from "@/lib/metric-queue";
import { ExplanationLanguageControl } from "@/components/rita/ExplanationLanguageControl";
import { CallStage, FreeTalkIntro } from "@/components/rita/FreeTalk";
import type { RitaConversationDelivery, RitaConversationSource } from "@/lib/rita-conversation";
import { ASSISTANT_NAME_AR, BRAND_NAME, FREE_CONVERSATION_OPENER } from "@/lib/brand";

type Persona = "kind" | "direct" | "playful" | "strict";
/** In a lesson Uzyra opens the lesson herself as soon as the call starts, so nobody has to say hello. */
/** A request from the study circle is posted as "[label] «quote»"; this is its label. */
const REQUEST_LINE = /^\[([^\]]{1,40})\]\s*([\s\S]*)$/;
// How long a learner line waits for the reply that carries its mark before it shows «?».
const MARK_WAIT_MS = 12_000;
// The grammar board beside the chat: its share of the width by default, the limits of the
// divider, and where the learner's choice is kept.
const BOARD_SHARE = 42;
const BOARD_SHARE_MIN = 28;
const BOARD_SHARE_MAX = 62;
const BOARD_SHARE_KEY = "uzyra-board-share";

function requestLabel(message: { role: string; text: string } | undefined): string {
  return message?.role === "you" ? (REQUEST_LINE.exec(message.text)?.[1] ?? "") : "";
}

/** The learner's words in a soft grey bubble; a circle request shows its label as a small tag. */
function YouBubble({
  text,
  mark,
  fresh = false,
  onOpen,
  line = false,
}: {
  text: string;
  /** The free conversation's badge: a green check, or «?» (rita-grammar-mark.ts). */
  mark?: ShownMark | null;
  /** The check has just arrived: it pops in with its ring (sentence-coach.css). */
  fresh?: boolean;
  /** The free conversation: a tap opens the sentence panel (SentenceCoach.tsx). */
  onOpen?: () => void;
  /** The free conversation: the words can be selected for the study circle (FreeTalkEmith.tsx). */
  line?: boolean;
}) {
  const request = REQUEST_LINE.exec(text);
  const words = <ChatText text={request ? request[2]! : text} />;
  const body = (
    <>
      {request && <span className="uz-rc-tag">{request[1]}</span>}
      {line ? <div data-chat-line="you">{words}</div> : words}
    </>
  );
  if (!onOpen) return <div className="uz-rc-you uz-msg-in">{body}</div>;
  return (
    <div
      className="uz-rc-you uz-msg-in is-coachable"
      role="button"
      tabIndex={0}
      aria-label={
        mark === "ok"
          ? "جملتك صح. اكبس لتشوف طرق ثانية تحكيها"
          : mark === "fix"
            ? "جملتك فيها غلطة. اكبس لتشوف الصح"
            : mark === "say"
              ? "اكبس لتشوف كيف بتنقال جملتك باللغة اللي بتتعلمها"
              : mark === "check"
                ? "اكبس لتتأكد من جملتك"
                : "اكبس لتشوف طرق ثانية تحكي جملتك"
      }
      onClick={(event) => {
        if (document.getSelection()?.toString()) return; // a selection, not a tap
        event.preventDefault();
        onOpen();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen();
        }
      }}
    >
      {body}
      {(mark === "ok" || mark === "fix") && (
        <span
          className="sc-mark"
          data-mark={mark}
          data-fresh={fresh && mark === "ok" ? "" : undefined}
          aria-hidden="true"
        >
          {mark === "ok" ? <Check size={13} strokeWidth={3.2} /> : <X size={13} strokeWidth={3.2} />}
        </span>
      )}
    </div>
  );
}

function welcomeText(lessonId: string | undefined, study?: boolean) {
  if (study)
    return `أنا ${ASSISTANT_NAME_AR}. اكبس «ابدأ مع ${ASSISTANT_NAME_AR}»، وحدّد أي جزء من الدرس بدك نشتغل عليه.`;
  return lessonId
    ? `Hi, I’m ${BRAND_NAME}. Press start and I’ll open today’s lesson.`
    : FREE_CONVERSATION_OPENER;
}

/**
 * How the study page talks to Uzyra's call (see src/components/rita-study). Uzyra fills `send` while
 * the call is ready and clears it when it ends; the page receives the worker's "rita-study-*"
 * messages and the speaking state.
 */
export type StudyBridge = {
  /** Study pronunciation uses the same mic guard as words tapped in the chat. */
  phrasePlaying?: (playing: boolean) => void;
  send: ((type: string, data: Record<string, unknown>) => boolean) | null;
  onMessage?: (message: Record<string, unknown>) => void;
  onEvent?: (event: "ready" | "ended" | "speaking" | "quiet") => void;
  /** Set by Uzyra: adds a line to the chat (the learner's request, or a written answer). */
  post?: (role: "you" | "rita", text: string) => void;
};

/** An interactive study lesson: Uzyra sits beside the guide, in a column, without the page chrome. */
export type StudyEmbed = {
  lessonId: string;
  preview?: boolean;
  title: string;
  bridge: StudyBridge;
  /** Shown under the conversation (the study page's action cards). */
  children?: React.ReactNode;
};

type LessonMode = "free_conversation" | "guided_lesson" | "pronunciation_drill";
type Message = {
  id: string;
  role: "you" | "rita";
  text: string;
  interruptedAt?: number | null;
  /** The free conversation's mark on the learner's sentence (rita-grammar-mark.ts). */
  grammar?: GrammarMark | null;
};
type ConversationWrite = {
  client_message_id: string;
  role: "user" | "assistant";
  content: string;
  generated_content: string | null;
  spoken_content: string | null;
  source: RitaConversationSource;
  delivery_status: RitaConversationDelivery;
  created_at: string;
  grammar?: GrammarMark | null;
};
type ClientHandle = {
  disconnect(): Promise<void>;
  enableMic(enabled: boolean): void;
  sendText(text: string): Promise<unknown>;
  sendClientMessage(msgType: string, data?: unknown): void;
  readonly connected: boolean;
};
type ExtractionResult = {
  learningItems?: LearningItem[];
  saveRequest?: "none" | SaveTarget;
  destinationName?: string;
  rememberDestination?: boolean;
};
type PendingMetric = {
  name: string;
  valueMs?: number;
  metadata: Record<string, unknown>;
};

/** The microphone is already allowed for this site (a question would not be asked again). */
async function microphoneAllowed(): Promise<boolean> {
  try {
    const status = await navigator.permissions?.query({ name: "microphone" as PermissionName });
    return status?.state === "granted";
  } catch {
    return false; // a browser that cannot say: the safe, one-after-the-other start
  }
}

async function authHeaders() {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Please sign in before starting Uzyra.");
  return new Headers({ Authorization: `Bearer ${token}`, "Content-Type": "application/json" });
}

function humanError(error: unknown) {
  if (error instanceof Error && error.message.trim()) return error.message.trim();
  if (error && typeof error === "object") {
    const candidate = error as { info?: unknown; detail?: unknown; message?: unknown };
    const text = String(candidate.info ?? candidate.detail ?? candidate.message ?? "").trim();
    if (text) return text;
  }
  return "Uzyra v3 could not start. No old voice system was used.";
}

export function RitaRealtimeV3({
  lessonId,
  conversationId,
  preview,
  sample,
  study,
}: {
  lessonId?: string;
  conversationId?: string;
  preview?: boolean;
  /** Admin preview of a built-in lesson with exercises. */
  sample?: SampleKey;
  /** The study page's column. Without it Uzyra behaves exactly as before. */
  study?: StudyEmbed;
} = {}) {
  const studyLessonId = study?.lessonId;
  const studyRef = useRef(study);
  studyRef.current = study;
  const navigate = useNavigate();
  const lesson = useRitaLesson(lessonId, preview);
  // A lesson with exercises (content version 2) runs on the lesson engine; without it the spoken
  // lesson below carries on exactly as before.
  const lessonRun = useLessonRun({ lessonId, sample, preview }, Boolean(lessonId || sample));
  const exercises = lessonRun.available === true;
  const lastCheckedMessage = useRef("");
  const [resultDismissed, setResultDismissed] = useState(false);
  const { user, loading, isAdmin } = useAuth();
  const client = useRef<ClientHandle | null>(null);
  const activeRef = useRef(false);
  const mutedRef = useRef(false);
  const sessionId = useRef("");
  const providerSessionId = useRef("");
  const activeConversationId = useRef(conversationId ?? "");
  const pendingWrites = useRef(new Set<Promise<void>>());
  const failedWrites = useRef(new Map<string, ConversationWrite>());
  const traceId = useRef("");
  const pendingMetrics = useRef<PendingMetric[]>([]);
  const lastUserText = useRef("");
  // The learner message Uzyra is answering and her latest reply, so a turn record from the worker
  // can be tied to the two bubbles it belongs to (best effort; the turn reference is the real key).
  const answeredUserMessageId = useRef("");
  // The free conversation's grammar mark: the learner's newest message (spoken or typed), the one
  // the reply being written answers, and whether this reply's mark was read already.
  const lastLearnerMessageId = useRef("");
  const markTarget = useRef("");
  const markRead = useRef(false);
  // Each learner message as saved, so its mark can be saved with it once the reply gives it.
  const learnerWrites = useRef(new Map<string, ConversationWrite>());
  // A database without the grammar column (its migration not run yet): saved without the mark.
  const grammarUnsaved = useRef(false);
  // The sentence panel (SentenceCoach.tsx) for one learner message.
  const [coachFor, setCoachFor] = useState<string | null>(null);
  // The learner line whose reply (and so its mark) has not started yet: no badge until it does,
  // or until MARK_WAIT_MS pass without one (an interrupted reply); then it shows «?».
  const [markWaiting, setMarkWaiting] = useState<string | null>(null);
  const markWaitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Checks that arrived during this visit: they popped in with the soft ding. The set only grows,
  // so a badge never loses its animation and plays it again.
  const [freshChecks, setFreshChecks] = useState<ReadonlySet<string>>(() => new Set());
  // The grammar board (FreeTalkBoard.tsx): the reply Uzyra is writing a board in right now, the
  // board on screen, and on a phone whether its sheet is open.
  const [writingBoard, setWritingBoard] = useState<string | null>(null);
  const writingBoardRef = useRef<string | null>(null);
  const writingBoardTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [activeBoard, setActiveBoard] = useState<string | null>(null);
  const [boardOpen, setBoardOpen] = useState(false);
  // Each board in a free conversation takes Emith requests (5, emith_boards.py); with none left
  // the worker writes no new boards in this call and the board says how to top up.
  const queryClient = useContext(QueryClientContext);
  const emithStatus = useGroqRequests().data;
  const { pack: emithPack } = useEmithPack();
  const [emithBoardsOff, setEmithBoardsOff] = useState(false);
  const boardSide = useBoardSide();
  const boardSideRef = useRef(boardSide);
  boardSideRef.current = boardSide;
  // The board's share of the width beside the chat, as the learner left the divider (percent).
  const [boardShare, setBoardShare] = useState(BOARD_SHARE);
  const stageRow = useRef<HTMLDivElement | null>(null);
  // The study circle (FreeTalkEmith.tsx): the board's selection, the board (to clear it), whether
  // the circle's wheel is using a selection, and the places the circle floats over: the whole call
  // (a wide screen), the chat, or the board's open sheet (a phone).
  const [boardPick, setBoardPick] = useState<BoardPick | null>(null);
  const boardHandle = useRef<BoardHandle | null>(null);
  const emithHold = useRef(false);
  const [stageEl, setStageEl] = useState<HTMLDivElement | null>(null);
  const [chatArea, setChatArea] = useState<HTMLDivElement | null>(null);
  const [drawerWork, setDrawerWork] = useState<HTMLDivElement | null>(null);
  const placeStage = useCallback((node: HTMLDivElement | null) => {
    stageRow.current = node;
    setStageEl(node);
  }, []);
  // A reply whose line was said while its board was still being written: kept whole until the
  // model's text ends (finishBoard), so the rest of the board never becomes a reply of its own.
  const boardCommit = useRef<{ interrupted: boolean } | null>(null);
  const commitReplyRef = useRef<((interrupted?: boolean) => void) | null>(null);
  const lastReplyMessageId = useRef("");
  // The worker's turn record for each reply, kept so a report carries it (newest ~60 replies).
  const ledgerByReply = useRef(new Map<string, Record<string, unknown>>());
  const [ledgerReplies, setLedgerReplies] = useState<ReadonlySet<string>>(new Set());
  const replyAccumulator = useRef(new RitaReplyAccumulator());
  const pendingScriptedReply = useRef("");
  const botSpeaking = useRef(false);
  // Some of the current reply has been heard. Until then the learner's turn stays open: if they
  // go on (they had only taken a breath), the worker drops the unheard reply and their words stay
  // in the same bubble.
  const replyHeard = useRef(false);
  const speechEndedAt = useRef(0);
  const sessionStartedAt = useRef(0);
  const transportConnectedAt = useRef(0);
  const transportMetricRecorded = useRef(false);
  const botReady = useRef(false);
  const botReadyAt = useRef(0);
  const botReadyMetricRecorded = useRef(false);
  const llmStartedAt = useRef(0);
  const firstLlmTokenRecorded = useRef(false);
  const firstPartialRecorded = useRef(false);
  const firstRemoteAudioRecorded = useRef(false);
  // Uzyra's first sound in this call (in a free conversation, her welcome) has been timed.
  const firstBotAudioRecorded = useRef(false);
  const interruptCandidateAt = useRef(0);
  const turnId = useRef("");
  const botReadyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fillerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fillerAbort = useRef<AbortController | null>(null);
  const fillerSource = useRef<AudioBufferSourceNode | null>(null);
  const fillerAudioContext = useRef<AudioContext | null>(null);
  const fillerSequence = useRef(0);
  const currentTurnHasFinalTranscript = useRef(false);
  const learnerTurn = useRef(new LearnerTurn());
  // Counts the events of one conversation in the order the page saw them. Timestamps alone cannot
  // say which of two events that arrive in the same millisecond came first, and that order is what
  // shows whether a late piece of an old reply was glued onto a new one.
  const metricSeq = useRef(0);
  const skipExtraction = useRef(false);
  const currentReplySource = useRef<RitaConversationSource>("voice");

  const attemptRef = useRef<VoiceAttempt | null>(null);
  // A failed call's cleanup (at most five seconds): a reconnect pressed meanwhile waits for it.
  const retiringCleanup = useRef<Promise<void> | null>(null);
  const [connectionPhase, setConnectionPhase] = useState<VoicePhase>("idle");
  const [status, setStatus] = useState("Ready to start");
  const [mood, setMood] = useState<RitaMood>("ready");
  // Live audio levels for the orb. A ref, not state: they change dozens of times per second.
  const orbLevels = useRef<OrbLevels>({ input: 0, output: 0 });
  // Uzyra's voice arrives as a remote WebRTC track that the page itself must play.
  const botAudio = useRef<HTMLAudioElement | null>(null);
  const botAudioPlaying = useRef(false);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const [active, setActive] = useState(false);
  const [voiceDeadline, setVoiceDeadline] = useState<{ snapshot: VoiceTimeSnapshot; receivedAt: number } | null>(null);
  // When this call's time runs out (performance.now() clock); 0 when unknown. The voice server cuts
  // the call at that moment, so a disconnect near it is the time running out, not a failure.
  const voiceDeadlineAt = useRef(0);
  // The call stopped because the voice time ran out: the «خلص وقتك» window.
  const [timeOver, setTimeOver] = useState(false);
  // At the call's start: nothing was left beyond what this call holds, so its deadline is the end
  // of the learner's time (not just the one-hour limit of a single call).
  const voiceTimeEnds = useRef(false);
  const readVoiceTime = useServerFn(myFreeTalkBudget);
  const markVoiceDeadline = (snapshot: VoiceTimeSnapshot & { availableSeconds?: number | null }) => {
    if (!snapshot.activeDeadline) return;
    voiceDeadlineAt.current =
      performance.now() + Date.parse(snapshot.activeDeadline) - Date.parse(snapshot.serverNow);
    voiceTimeEnds.current = !snapshot.unlimited && !(Number(snapshot.availableSeconds) > 0);
  };
  // The call reached its deadline. If the learner's time is spent, the «خلص وقتك» window;
  // otherwise it was the one-hour limit of a single call and a new call can start.
  const deadlineReached = async (arabic: boolean) => {
    voiceDeadlineAt.current = 0;
    let spent = voiceTimeEnds.current;
    if (!spent) {
      try {
        const now = await readVoiceTime();
        spent = !now.unlimited && !(Number(now.availableSeconds) > 0);
      } catch {
        spent = false;
      }
    }
    if (spent) {
      setStatus(arabic ? "خلص وقتك." : "Your time is up.");
      setTimeOver(true);
    } else {
      setStatus(
        arabic
          ? "وصلت المكالمة لحدها (ساعة). تقدر تبدأ مكالمة جديدة."
          : "This call reached its one-hour limit. You can start a new one.",
      );
    }
  };

  // Tell the language switcher a conversation is running, so it waits until it is over.
  useEffect(() => {
    setVoiceSessionActive(active);
    return () => setVoiceSessionActive(false);
  }, [active]);
  const [readyForSpeech, setReadyForSpeech] = useState(false);
  // Goes up each time the learner starts speaking (a lesson's silence nudges start again).
  const [learnerActivity, setLearnerActivity] = useState(0);
  const [starting, setStarting] = useState(false);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState("");
  const [caption, setCaption] = useState("");
  const [draft, setDraft] = useState("");
  const [historyLoading, setHistoryLoading] = useState(Boolean(conversationId && !lessonId));
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      role: "rita",
      text: welcomeText(lessonId, Boolean(studyLessonId)),
    },
  ]);
  // The natural defaults. The page no longer asks the learner to pick these.
  const personality: Persona = "kind";
  const mode: LessonMode = "free_conversation";
  // How Uzyra is asked to explain (Arabic, English or like the learner speaks); a ref, so a change
  // during a conversation never rebuilds the callbacks that talk to the call.
  const explanation = useExplanationLanguage();
  // A lesson with exercises during a call: steps go to Uzyra, and what she hears comes back as
  // lesson signals (answers are graded by the server, never by her).
  const sendToRita = useCallback((type: string, data?: unknown) => {
    client.current?.sendClientMessage(type, data);
  }, []);
  const lessonVoice = useLessonVoice({
    run: lessonRun,
    connected: exercises && active && readyForSpeech,
    send: sendToRita,
    language: explanation.value === "en" ? "en" : "ar",
    ritaTalking: mood === "talking",
    learnerActivity,
  });
  const lessonSignal = useRef(lessonVoice.onSignal);
  lessonSignal.current = lessonVoice.onSignal;
  const languageRef = useRef<string>(explanation.value);
  languageRef.current = explanation.value;
  const dialect: string = "ar-JO";
  // The "tap a word" window. While one of its clips plays, the microphone is
  // muted so the clip is not heard as the learner's own speech.
  const [phrase, setPhrase] = useState<string | null>(null);
  const phraseMuted = useRef(false);
  const openPhrase = useCallback((text: string) => setPhrase(text), []);
  const closePhrase = useCallback(() => setPhrase(null), []);
  const phrasePlaying = useCallback((playing: boolean) => {
    if (playing) {
      if (activeRef.current && !mutedRef.current && !phraseMuted.current) {
        client.current?.enableMic(false);
        phraseMuted.current = true;
      }
    } else if (phraseMuted.current) {
      phraseMuted.current = false;
      // On from the moment the call connects: the worker drops what it hears before it listens.
      if (activeRef.current && !mutedRef.current) client.current?.enableMic(true);
    }
  }, []);
  useEffect(() => {
    if (mood === "talking") stopPhraseAudio();
  }, [mood]);
  const tray = useLearningTray(user?.id);

  useEffect(() => {
    if (!loading && !user) void navigate({ to: "/login" });
  }, [loading, navigate, user]);

  // The study page sends its requests through this while Uzyra is ready, and hears when she is not.
  const studyBridge = study?.bridge;
  useEffect(() => {
    if (!studyBridge) return;
    studyBridge.post = (role, text) =>
      setMessages((current) => [...current, { id: crypto.randomUUID(), role, text }]);
    return () => {
      studyBridge.post = undefined;
    };
  }, [studyBridge]);
  useEffect(() => {
    if (!studyBridge) return;
    if (readyForSpeech) {
      studyBridge.send = (type, data) => {
        const pc = client.current;
        if (!pc?.connected || !botReady.current) return false;
        try {
          pc.sendClientMessage(type, data);
          return true;
        } catch {
          return false;
        }
      };
      studyBridge.onEvent?.("ready");
    } else {
      studyBridge.send = null;
      studyBridge.onEvent?.("ended");
    }
  }, [readyForSpeech, studyBridge]);

  const persistConversationMessage = useCallback(
    (write: ConversationWrite) => {
      if (lessonId || studyLessonId || !user || !activeConversationId.current)
        return Promise.resolve();
      setSaveState("saving");
      if (write.role === "user") learnerWrites.current.set(write.client_message_id, write);
      const task = (async () => {
        const save = (row: ConversationWrite) =>
          supabase.from("rita_free_conversation_messages").upsert(
            {
              ...row,
              conversation_id: activeConversationId.current,
              user_id: user.id,
              session_id: sessionId.current || null,
            },
            { onConflict: "client_message_id" },
          );
        const { grammar, ...plain } = write;
        let { error: saveError } = await save(grammar && !grammarUnsaved.current ? write : plain);
        if (saveError && grammar && /grammar/i.test(saveError.message ?? "")) {
          // Its migration has not been run: the message is kept without its mark.
          grammarUnsaved.current = true;
          ({ error: saveError } = await save(plain));
        }
        if (saveError) throw saveError;
        failedWrites.current.delete(write.client_message_id);
      })().catch(() => {
        failedWrites.current.set(write.client_message_id, write);
      });
      pendingWrites.current.add(task);
      void task.finally(() => {
        pendingWrites.current.delete(task);
        if (pendingWrites.current.size) return;
        setSaveState(failedWrites.current.size ? "failed" : "saved");
      });
      return task;
    },
    [lessonId, studyLessonId, user],
  );

  // The learner's newest line waits for the reply that carries its mark (no badge meanwhile).
  const waitForMark = useCallback((id: string) => {
    setMarkWaiting(id);
    if (markWaitTimer.current) clearTimeout(markWaitTimer.current);
    markWaitTimer.current = setTimeout(
      () => setMarkWaiting((was) => (was === id ? null : was)),
      MARK_WAIT_MS,
    );
  }, []);
  useEffect(
    () => () => {
      if (markWaitTimer.current) clearTimeout(markWaitTimer.current);
    },
    [],
  );

  // A mark on a learner line: shown, and saved with it (a line from before this visit is updated).
  const saveMark = useCallback(
    (id: string, mark: GrammarMark) => {
      setMessages((current) =>
        current.map((message) =>
          message.id === id && message.role === "you" ? { ...message, grammar: mark } : message,
        ),
      );
      const write = learnerWrites.current.get(id);
      if (write) {
        void persistConversationMessage({ ...write, grammar: mark });
        return;
      }
      if (!user || grammarUnsaved.current || lessonId || studyLessonId) return;
      void supabase
        .from("rita_free_conversation_messages")
        .update({ grammar: mark })
        .eq("client_message_id", id)
        .eq("user_id", user.id)
        .eq("role", "user")
        .then(
          () => undefined,
          () => undefined, // the mark shows for this visit; the next tap judges it again
        );
    },
    [lessonId, persistConversationMessage, studyLessonId, user],
  );

  // The reply's [[OK]] / [[FIX]] mark, read once from the start of the model's text: it goes under
  // the learner's sentence it answers and is saved with that sentence. A right one gets the check
  // with its little pop and the soft ding; a reply without a mark leaves «?» on the line.
  const readReplyMark = useCallback((reported?: GrammarMark) => {
    if (markRead.current) return;
    const text = replyAccumulator.current.generatedText;
    const mark = reported ?? readGrammarMark(text).mark;
    const id = markTarget.current;
    if (!mark || !id || lessonId || studyLessonId) return;
    markRead.current = true;
    setMarkWaiting((was) => (was === id ? null : was));
    saveMark(id, mark);
    if (mark === "ok" && !sample) {
      setFreshChecks((was) => new Set(was).add(id));
      playMarkSound();
    }
  }, [lessonId, sample, saveMark, studyLessonId]);

  // The grammar board: a reply that reaches its [[SHEET]] line is writing one; when the model's text
  // ends it is done and shown (on a phone its sheet is already open). A reply that never says it
  // ended still gives its board back after a while.
  const finishBoard = useCallback(() => {
    if (writingBoardTimer.current) clearTimeout(writingBoardTimer.current);
    writingBoardTimer.current = null;
    const id = writingBoardRef.current;
    writingBoardRef.current = null;
    if (id) {
      setWritingBoard(null);
      setActiveBoard(id);
    }
    const pending = boardCommit.current;
    boardCommit.current = null;
    if (pending) commitReplyRef.current?.(pending.interrupted);
  }, []);
  const startBoard = useCallback(
    (id: string) => {
      if (writingBoardRef.current === id) return;
      writingBoardRef.current = id;
      setWritingBoard(id);
      setActiveBoard(id);
      if (boardSideRef.current === "sheet") setBoardOpen(true);
      if (writingBoardTimer.current) clearTimeout(writingBoardTimer.current);
      writingBoardTimer.current = setTimeout(finishBoard, 30_000);
    },
    [finishBoard],
  );
  useEffect(
    () => () => {
      if (writingBoardTimer.current) clearTimeout(writingBoardTimer.current);
    },
    [],
  );
  useEffect(() => {
    try {
      const saved = Number(window.localStorage.getItem(BOARD_SHARE_KEY));
      if (saved >= BOARD_SHARE_MIN && saved <= BOARD_SHARE_MAX) setBoardShare(saved);
    } catch {
      /* the default width */
    }
  }, []);

  const retryFailedWrites = useCallback(async () => {
    const writes = [...failedWrites.current.values()];
    if (!writes.length) return;
    failedWrites.current.clear();
    await Promise.all(writes.map((write) => persistConversationMessage(write)));
  }, [persistConversationMessage]);

  useEffect(() => {
    activeConversationId.current = conversationId ?? "";
    if (lessonId || studyLessonId || !conversationId || !user) {
      setHistoryLoading(false);
      return;
    }
    let cancelled = false;
    setHistoryLoading(true);
    setError("");
    void Promise.all([
      supabase
        .from("rita_free_conversations")
        .select("id")
        .eq("id", conversationId)
        .eq("user_id", user.id)
        .is("archived_at", null)
        .maybeSingle(),
      supabase
        .from("rita_free_conversation_messages")
        .select(
          "id,client_message_id,role,content,generated_content,spoken_content,delivery_status,created_at,grammar",
        )
        .eq("conversation_id", conversationId)
        .eq("user_id", user.id)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .then(async (result) => {
          if (!result.error || !/grammar/i.test(result.error.message ?? "")) return result;
          // A database without the grammar column yet: the messages without their marks.
          grammarUnsaved.current = true;
          return supabase
            .from("rita_free_conversation_messages")
            .select(
              "id,client_message_id,role,content,generated_content,spoken_content,delivery_status,created_at",
            )
            .eq("conversation_id", conversationId)
            .eq("user_id", user.id)
            .order("created_at", { ascending: true })
            .order("id", { ascending: true });
        }),
    ])
      .then(([conversationResult, messageResult]) => {
        if (cancelled) return;
        if (conversationResult.error || !conversationResult.data) {
          throw conversationResult.error ?? new Error("This conversation is not available.");
        }
        if (messageResult.error) throw messageResult.error;
        const savedMessages = (messageResult.data ?? []) as Array<{
          client_message_id: string;
          role: "user" | "assistant";
          content: string;
          generated_content: string | null;
          spoken_content: string | null;
          delivery_status: RitaConversationDelivery;
          grammar?: string | null;
        }>;
        const restored = savedMessages.map((message) => ({
          grammar: message.role === "user" ? asGrammarMark(message.grammar) : null,
          id: message.client_message_id,
          role: message.role === "user" ? ("you" as const) : ("rita" as const),
          text:
            message.role === "assistant" && message.delivery_status === "interrupted"
              ? message.generated_content || message.content
              : message.content,
          interruptedAt:
            message.role === "assistant" && message.delivery_status === "interrupted"
              ? (message.spoken_content ?? "").length
              : null,
        }));
        setMessages(
          restored.length
            ? restored
            : [
                {
                  id: "welcome",
                  role: "rita",
                  text: FREE_CONVERSATION_OPENER,
                },
              ],
        );
      })
      .catch((cause) => {
        if (!cancelled)
          setError(cause instanceof Error ? cause.message : "Could not load this conversation.");
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [conversationId, lessonId, studyLessonId, user]);

  // Curriculum lessons: after each learner turn, check the lesson objectives.
  const { enabled: lessonEnabled, checkTurns } = lesson;
  useEffect(() => {
    // Lessons with exercises are checked by the lesson engine, not by reading the conversation.
    if (!lessonEnabled || lessonRun.available !== false) return;
    let lastYou = -1;
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      if (messages[index].role === "you") {
        lastYou = index;
        break;
      }
    }
    if (lastYou < 0 || messages[lastYou].id === lastCheckedMessage.current) return;
    lastCheckedMessage.current = messages[lastYou].id;
    checkTurns(
      messages
        .slice(0, lastYou + 1)
        .filter((message) => message.id !== "welcome")
        .map((message) => ({
          role: message.role === "you" ? "user" : "assistant",
          text: message.text,
        })),
    );
  }, [checkTurns, lessonEnabled, lessonRun.available, messages]);

  // Diagnostic events wait in a bounded queue and leave in batches (every 5 s, or as soon as a batch
  // is ready, or when the page is hidden), instead of one request per event during a conversation.
  const metricQueue = useRef(new MetricQueue());
  const metricAuth = useRef<HeadersInit | null>(null);
  const metricSession = useRef("");
  const metricFlushing = useRef(false);

  const flushMetrics = useCallback(async (options: { keepalive?: boolean } = {}) => {
    if (metricFlushing.current) return;
    metricFlushing.current = true;
    try {
      const queue = metricQueue.current;
      // Events lost to a full queue or to repeated failures are reported, never silent.
      const lost = queue.takeDroppedCount();
      if (lost > 0 && metricSession.current) {
        queue.push(
          { sessionId: metricSession.current, name: "metrics_dropped", metadata: { count: lost } },
          crypto.randomUUID(),
        );
      }
      for (let guard = 0; guard < 20; guard += 1) {
        const batch = queue.takeBatch();
        if (batch.length === 0) break;
        try {
          // The page is closing: use the headers already fetched, there is no time to ask again.
          const headers =
            options.keepalive && metricAuth.current ? metricAuth.current : await authHeaders();
          metricAuth.current = headers;
          const response = await fetch("/api/rita-v3/session/metrics-batch", {
            method: "POST",
            headers,
            keepalive: true,
            body: JSON.stringify({
              sessionId: batch[0].sessionId,
              events: batch.map((item) => ({
                eventId: item.eventId,
                name: item.name,
                valueMs: item.valueMs,
                metadata: item.metadata,
              })),
            }),
          });
          if (!response.ok) throw new Error("metric batch rejected");
        } catch {
          // Metrics never interrupt a lesson; the batch is tried again later.
          queue.requeue(batch);
          break;
        }
      }
    } finally {
      metricFlushing.current = false;
    }
  }, []);

  const sendMetric = useCallback(
    async (currentSessionId: string, event: PendingMetric) => {
      metricSession.current = currentSessionId;
      metricQueue.current.push(
        {
          sessionId: currentSessionId,
          name: event.name,
          valueMs: event.valueMs,
          metadata: event.metadata,
        },
        crypto.randomUUID(),
      );
      if (metricQueue.current.full) void flushMetrics();
    },
    [flushMetrics],
  );

  useEffect(() => {
    const timer = window.setInterval(() => void flushMetrics(), 5000);
    const onHide = () => {
      if (document.visibilityState === "hidden") void flushMetrics({ keepalive: true });
    };
    const onPageHide = () => void flushMetrics({ keepalive: true });
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPageHide);
      void flushMetrics({ keepalive: true });
    };
  }, [flushMetrics]);

  const metric = useCallback(
    async (name: string, valueMs?: number, metadata?: Record<string, unknown>) => {
      const connection = navigator as Navigator & {
        connection?: {
          effectiveType?: string;
          rtt?: number;
          downlink?: number;
          saveData?: boolean;
        };
      };
      const event: PendingMetric = {
        name,
        valueMs,
        metadata: {
          ...metadata,
          traceId: traceId.current || undefined,
          turnId: turnId.current || undefined,
          seq: (metricSeq.current += 1),
          source: "browser",
          device: /ipad|iphone/i.test(navigator.userAgent)
            ? "ios"
            : /android/i.test(navigator.userAgent)
              ? "android"
              : "desktop",
          network: connection.connection?.effectiveType ?? "unknown",
          networkRttMs: connection.connection?.rtt,
          networkDownlinkMbps: connection.connection?.downlink,
          networkSaveData: connection.connection?.saveData,
          language: languageRef.current,
          dialect,
          mode,
        },
      };
      const currentSessionId = sessionId.current;
      if (!currentSessionId) {
        // Start events happen before Pipecat returns the application session ID.
        // Queue them once, then persist them after onBotStarted supplies that ID.
        pendingMetrics.current.push(event);
        return;
      }
      await sendMetric(currentSessionId, event);
    },
    [dialect, mode, sendMetric],
  );

  const reportReply = useCallback(
    async (replyMessageId: string, category: IssueCategory, note: string) => {
      const row = issueReportRow({
        userId: user?.id ?? "",
        conversationId: activeConversationId.current,
        sessionId: sessionId.current,
        replyMessageId,
        category,
        note,
        ledger: ledgerByReply.current.get(replyMessageId),
      });
      if (!row) throw new Error("Report is not valid");
      // The table arrives with a migration; it is not in the generated types yet.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error: saveError } = await (supabase as any).from("rita_issue_reports").insert(row);
      if (saveError) throw saveError;
      void metric("issue_report", undefined, { category, hasNote: Boolean(row.note) });
    },
    [metric, user],
  );

  const flushPendingMetrics = useCallback(
    (currentSessionId: string) => {
      const pending = pendingMetrics.current;
      pendingMetrics.current = [];
      void Promise.all(pending.map((event) => sendMetric(currentSessionId, event)));
    },
    [sendMetric],
  );

  // Callbacks created once read the latest tray through this ref.
  const trayRef = useRef(tray);
  trayRef.current = tray;

  /**
   * After a finished reply: if the learner asked what a word means or how to say it, note
   * exactly that word in their list. A failure is shown, never swallowed.
   */
  const runExtraction = useCallback(async (spoken: string, reply: string) => {
    if (!spoken.trim() || !reply.trim()) return;
    if (!hasRitaLanguageLearningIntent(spoken)) return;
    const current = () => trayRef.current;
    try {
      const response = await fetch("/api/rita/extract", {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({ spoken, reply }),
      });
      if (!response.ok) throw new Error("extract failed");
      const data = (await response.json()) as ExtractionResult;
      const items = data.learningItems ?? [];
      if (!items.length) return;

      const requestedTarget =
        data.saveRequest && data.saveRequest !== "none" ? data.saveRequest : null;
      if (!requestedTarget) {
        current().add(items, spoken);
        return;
      }

      // The learner asked to save straight into a subject.
      const payload = await current().loadDestinations();
      const options =
        requestedTarget === "flashcards"
          ? current().flashOptions
          : payload.germanSubtopics.map((item) => ({
              id: item.id,
              depth: 0,
              label: `${payload.germanSubjects.find((parent) => parent.id === item.subject_id)?.name ?? "German"} / ${item.name}`,
            }));
      const wanted = String(data.destinationName ?? "").trim();
      const remembered = current().remembered;
      const chosen =
        (wanted ? matchSubject(options, wanted) : null) ??
        (remembered && remembered.target === requestedTarget
          ? { id: remembered.id, label: remembered.label }
          : null);
      if (!chosen) {
        current().add(items, spoken);
        current().setTarget(requestedTarget);
        await current().openTray();
        return;
      }
      if (data.rememberDestination)
        current().setRemembered({ target: requestedTarget, id: chosen.id, label: chosen.label });
      const germanOnly = requestedTarget === "german_lab";
      const direct = germanOnly ? items.filter(isGermanItem) : items;
      const rest = germanOnly ? items.filter((item) => !isGermanItem(item)) : [];
      if (rest.length) current().add(rest, spoken);
      if (direct.length)
        await current().saveNamed(requestedTarget, chosen.id, chosen.label, direct);
      await current().openTray();
    } catch {
      trayRef.current.flash("Could not note that word. Ask again in a moment.");
    }
  }, []);

  const cancelFiller = useCallback(() => {
    if (fillerTimer.current) clearTimeout(fillerTimer.current);
    fillerTimer.current = null;
    fillerAbort.current?.abort();
    fillerAbort.current = null;
    try {
      fillerSource.current?.stop();
    } catch {
      /* Already stopped. */
    }
    fillerSource.current = null;
  }, []);

  const scheduleFiller = useCallback(() => {
    cancelFiller();
    fillerTimer.current = setTimeout(async () => {
      if (!activeRef.current || botSpeaking.current || mutedRef.current) return;
      const spoken = lastUserText.current;
      // No "mm…" after a command, a thinking sound or a one-word answer: it would sound off.
      if (skipsFiller(spoken)) return;
      const detected = /[\u0600-\u06ff]/u.test(spoken)
        ? "ar"
        : /[äöüß]|\b(?:ich|du|der|die|das|nicht|bitte|danke|guten|morgen)\b/iu.test(spoken)
          ? "de"
          : languageRef.current === "en" || languageRef.current === "ar"
            ? languageRef.current
            : dialect.startsWith("ar")
              ? "ar"
              : "en";
      const confident = currentTurnHasFinalTranscript.current && spoken.trim().length >= 3;
      const index = confident ? fillerSequence.current++ % 3 : 0;
      const controller = new AbortController();
      fillerAbort.current = controller;
      try {
        const response = await fetch(`/api/rita-v3/filler?language=${detected}&index=${index}`, {
          headers: await authHeaders(),
          signal: controller.signal,
        });
        if (!response.ok || controller.signal.aborted || botSpeaking.current) return;
        const pcm = await response.arrayBuffer();
        if (controller.signal.aborted || botSpeaking.current) return;
        const context = fillerAudioContext.current ?? new AudioContext({ sampleRate: 24_000 });
        fillerAudioContext.current = context;
        await context.resume();
        const view = new DataView(pcm);
        const buffer = context.createBuffer(1, Math.floor(view.byteLength / 2), 24_000);
        const samples = buffer.getChannelData(0);
        for (let offset = 0; offset + 1 < view.byteLength; offset += 2) {
          samples[offset / 2] = view.getInt16(offset, true) / 32_768;
        }
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(context.destination);
        source.onended = () => {
          if (fillerSource.current === source) fillerSource.current = null;
        };
        fillerSource.current = source;
        source.start();
        void metric("backchannel", undefined, { language: detected, index });
      } catch (cause) {
        if (!(cause instanceof DOMException && cause.name === "AbortError")) {
          // A filler is optional and never blocks the actual response.
        }
      }
    }, 675);
  }, [cancelFiller, dialect, metric]);

  // The free conversation's voice libraries load while the page is read, not after the tap (no
  // microphone is asked for here); not when the browser asks to save data, nor beside a lesson.
  useEffect(() => {
    if (lessonId || studyLessonId) return;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } })
      .connection;
    if (connection?.saveData) return;
    const load = () => {
      void import("@pipecat-ai/client-js").catch(() => undefined);
      void import("@pipecat-ai/daily-transport").catch(() => undefined);
    };
    const idle = window as Window & {
      requestIdleCallback?: (run: () => void, options?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (idle.requestIdleCallback) {
      const id = idle.requestIdleCallback(load, { timeout: 3000 });
      return () => idle.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(load, 1500);
    return () => window.clearTimeout(timer);
  }, [lessonId, studyLessonId]);

  // The conversation row being made: halfway through the start circle's hold it is begun
  // (HoldToStart's onWarm) and the call's start waits for the same one, so it is never made twice.
  const conversationCreating = useRef<Promise<string> | null>(null);
  const ensureFreeConversation = useCallback(async () => {
    if (lessonId || studyLessonId) return "";
    if (activeConversationId.current) return activeConversationId.current;
    if (!user) throw new Error("Please sign in before starting Uzyra.");
    if (conversationCreating.current) return conversationCreating.current;
    const creating = (async () => {
      const { data, error: createError } = await supabase
        .from("rita_free_conversations")
        .insert({
          user_id: user.id,
          title: "New conversation",
          // The conversation belongs to the language being learned now (on a migrated database).
          ...(dbLanguage() ? { learning_language: dbLanguage() } : {}),
        })
        .select("id")
        .single();
      if (createError || !data?.id) throw new Error("conversation_create_failed");
      activeConversationId.current = String(data.id);
      return activeConversationId.current;
    })();
    conversationCreating.current = creating;
    try {
      return await creating;
    } finally {
      conversationCreating.current = null;
    }
  }, [lessonId, studyLessonId, user]);

  const endLesson = useCallback(
    async (preserveMessages = false) => {
      setVoiceDeadline(null);
      const retiring = attemptRef.current;
      retiring?.close();
      cancelFiller();
      if (botReadyTimer.current) {
        clearTimeout(botReadyTimer.current);
        botReadyTimer.current = null;
      }
      const unfinishedGenerated = replyAccumulator.current.generatedText.trim();
      const unfinishedSpoken = replyAccumulator.current.spokenText.trim();
      const unfinishedId = replyAccumulator.current.draftId;
      if (unfinishedId && (unfinishedGenerated || unfinishedSpoken)) {
        void persistConversationMessage({
          client_message_id: unfinishedId,
          role: "assistant",
          content: unfinishedSpoken || unfinishedGenerated,
          generated_content: unfinishedGenerated || null,
          spoken_content: unfinishedSpoken || null,
          source: currentReplySource.current,
          delivery_status: "incomplete",
          created_at: new Date().toISOString(),
        });
      }
      const current = client.current;
      client.current = null;
      const retiringSessionId = sessionId.current;
      const retiringProviderId = providerSessionId.current;
      try {
        current?.enableMic(false);
      } catch {
        /* Already disconnected. */
      }
      const closeClient = current?.disconnect().catch(() => undefined);
      const closeWorker = retiringSessionId
        ? (async () => {
            return fetch("/api/rita-v3/session/end", {
              method: "POST",
              headers: await authHeaders().catch(
                () => new Headers({ "Content-Type": "application/json" }),
              ),
              body: JSON.stringify({
                sessionId: retiringSessionId,
                providerSessionId: retiringProviderId,
              }),
              keepalive: true,
              signal: AbortSignal.timeout(5000),
            }).catch(() => undefined);
          })()
        : Promise.resolve();
      void flushMetrics({ keepalive: true });
      sessionId.current = "";
      providerSessionId.current = "";
      traceId.current = "";
      pendingMetrics.current = [];
      const audio = botAudio.current;
      if (audio) {
        audio.pause();
        audio.srcObject = null;
      }
      botAudioPlaying.current = false;
      replyAccumulator.current.clear();
      pendingScriptedReply.current = "";
      // A board still being written stays as far as it got (the reply above saved it).
      boardCommit.current = null;
      if (writingBoardTimer.current) clearTimeout(writingBoardTimer.current);
      writingBoardTimer.current = null;
      writingBoardRef.current = null;
      setWritingBoard(null);
      setSoundBlocked(false);
      activeRef.current = false;
      mutedRef.current = false;
      botReady.current = false;
      setActive(false);
      setReadyForSpeech(false);
      setMuted(false);
      setMood("ready");
      setStatus("Lesson ended");
      setConnectionPhase("ended");
      orbLevels.current = { input: 0, output: 0 };
      botSpeaking.current = false;
      if (studyRef.current) {
        studyRef.current.bridge.send = null;
        studyRef.current.bridge.onEvent?.("ended");
      }
      setCaption("");
      if (!preserveMessages && !activeConversationId.current) {
        setMessages([
          {
            // The same id as the first welcome, so it is never taken for one of Uzyra's replies.
            id: "welcome",
            role: "rita",
            text: welcomeText(lessonId, Boolean(studyLessonId)),
          },
        ]);
      }
      learnerTurn.current = new LearnerTurn();
      skipExtraction.current = false;
      trayRef.current.closeTray();
      void Promise.allSettled([...pendingWrites.current]);
      let cleanupTimer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          Promise.allSettled([closeClient, closeWorker]),
          new Promise<void>((resolve) => {
            cleanupTimer = setTimeout(resolve, 5000);
          }),
        ]);
      } finally {
        clearTimeout(cleanupTimer);
        if (attemptRef.current === retiring) {
          attemptRef.current = null;
          setStarting(false);
        }
      }
    },
    [cancelFiller, flushMetrics, lessonId, studyLessonId, persistConversationMessage],
  );

  const finishConversation = useCallback(async () => {
    await endLesson();
    if (!lessonId && !studyLessonId) void navigate({ to: "/rita-conversations" });
  }, [endLesson, lessonId, studyLessonId, navigate]);

  useEffect(() => {
    if (!active || !voiceDeadline?.snapshot.activeDeadline) return;
    const remaining = Date.parse(voiceDeadline.snapshot.activeDeadline) - Date.parse(voiceDeadline.snapshot.serverNow) - (performance.now() - voiceDeadline.receivedAt);
    const timer = window.setTimeout(() => {
      if (sessionId.current !== voiceDeadline.snapshot.activeSessionId) return;
      void endLesson(true).finally(() =>
        deadlineReached(languageRef.current !== "en" || Boolean(studyLessonId)),
      );
    }, Math.max(0, remaining));
    return () => window.clearTimeout(timer);
  }, [active, voiceDeadline, endLesson]);

  useEffect(() => () => void endLesson(), [endLesson]);

  // Uzyra's worker answers "open the list" / "turn them into flashcards" by voice, so it
  // needs to know whether there is anything in the list.
  const wordCount = tray.entries.length;
  useEffect(() => {
    if (!active) return;
    try {
      client.current?.sendClientMessage("rita-learning-count", { count: wordCount });
    } catch {
      // The count is a convenience for the voice commands only.
    }
  }, [active, wordCount]);

  useEffect(() => {
    // The voice client bundles are large; fetch them while the page is idle so Start is not delayed.
    const preload = () => {
      void import("@pipecat-ai/client-js");
      void import("@pipecat-ai/daily-transport");
    };
    const idle = (
      window as unknown as {
        requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
      }
    ).requestIdleCallback;
    const handle = idle ? idle(preload, { timeout: 3000 }) : window.setTimeout(preload, 1200);
    return () => {
      const cancel = (window as unknown as { cancelIdleCallback?: (id: number) => void })
        .cancelIdleCallback;
      if (idle && cancel) cancel(handle as number);
      else window.clearTimeout(handle as number);
    };
  }, []);

  // A silent clip: playing it inside the Start tap lets Safari play Uzyra's stream later.
  const SILENT_WAV =
    "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

  function unlockBotAudio() {
    const audio = botAudio.current;
    if (!audio) return;
    audio.muted = false;
    audio.volume = 1;
    void fillerAudioContext.current?.resume().catch(() => undefined);
    if (audio.srcObject) return;
    audio.src = SILENT_WAV;
    void audio
      .play()
      .then(() => {
        if (audio.srcObject) return;
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
      })
      .catch(() => undefined);
  }

  function attachBotAudio(track: MediaStreamTrack) {
    const owner = attemptRef.current;
    const audio = botAudio.current;
    if (!audio) return;
    const existing = audio.srcObject instanceof MediaStream ? audio.srcObject : null;
    if (existing?.getAudioTracks().some((candidate) => candidate.id === track.id)) return;
    audio.removeAttribute("src");
    audio.srcObject = new MediaStream([track]);
    audio.muted = false;
    audio.volume = 1;
    const calledAt = performance.now();
    void metric("audio_element_attached");
    void metric("audio_play_called");
    audio
      .play()
      .then(() => {
        if (!owner?.current || attemptRef.current !== owner) return;
        setSoundBlocked(false);
        void metric("audio_play_resolved", performance.now() - calledAt);
      })
      .catch((error: unknown) => {
        if (!owner?.current || attemptRef.current !== owner) return;
        setSoundBlocked(true);
        void metric("audio_play_blocked", undefined, {
          errorName: error instanceof Error ? error.name : "unknown",
        });
      });
  }

  function enableSound() {
    const audio = botAudio.current;
    if (!audio) return;
    audio.muted = false;
    void audio
      .play()
      .then(() => {
        setSoundBlocked(false);
        void metric("audio_play_resolved", undefined, { recoveredByTap: true });
      })
      .catch(() => undefined);
  }

  async function startLesson() {
    if (starting || active) return;
    // A new call: the worker reads the learner's requests again (boards on if any are left).
    setEmithBoardsOff(false);
    // The reconnect button shows as soon as a call fails; pressed while that call is still being
    // closed, it waits for the close and then starts the new call.
    const closing = retiringCleanup.current;
    if (closing && attemptRef.current && !attemptRef.current.current) {
      setStarting(true);
      await closing;
      setStarting(false);
    }
    if (attemptRef.current) return;
    const attempt = new VoiceAttempt();
    attemptRef.current = attempt;
    const isCurrent = () => attempt.current && attemptRef.current === attempt;
    const failConnection = (cause: unknown, stage: string) => {
      if (!isCurrent()) return;
      // No time left to start, or the voice server cut the call at its deadline: that is the time
      // running out, so say so instead of offering to reconnect.
      const exhausted = /free_talk_exhausted/i.test(
        cause instanceof Error ? cause.message : String(cause ?? ""),
      );
      const atDeadline =
        voiceDeadlineAt.current > 0 && performance.now() >= voiceDeadlineAt.current - 5000;
      const message = voiceErrorMessage(
        cause,
        Boolean(studyLessonId) || languageRef.current !== "en",
      );
      void metric("voice_connection_failed", undefined, {
        stage,
        errorKind: cause instanceof Error ? cause.name : "provider",
        // The start route's refusal code ("voice_not_available_for_language: …"), never free text.
        reason: failureCode(cause),
      });
      const cleanup = endLesson(true).finally(() => {
        if (retiringCleanup.current === cleanup) retiringCleanup.current = null;
      });
      retiringCleanup.current = cleanup;
      // The reconnect button shows at once instead of a spinner while the old call closes.
      setStarting(false);
      if (exhausted || atDeadline) {
        const arabic = Boolean(studyLessonId) || languageRef.current !== "en";
        setConnectionPhase("ended");
        setError("");
        if (exhausted) {
          voiceDeadlineAt.current = 0;
          setStatus(arabic ? "خلص وقتك." : "Your time is up.");
          setTimeOver(true);
        } else {
          // Ask about the time only once the call is closed and charged.
          voiceDeadlineAt.current = 0;
          void cleanup.then(() => deadlineReached(arabic));
        }
        return;
      }
      setConnectionPhase("failed");
      setError(message);
      setStatus(message);
    };
    // First thing inside the tap: unlock audio and start the real click-to-ready timer.
    unlockBotAudio();
    if (!study && !lessonId && !sample) warmMarkSound(); // the ding under a right sentence
    sessionStartedAt.current = performance.now();
    voiceDeadlineAt.current = 0;
    voiceTimeEnds.current = false;
    traceId.current = crypto.randomUUID();
    pendingMetrics.current = [];
    botAudioPlaying.current = false;
    replyAccumulator.current.clear();
    pendingScriptedReply.current = "";
    setSoundBlocked(false);
    setStarting(true);
    setError("");
    setConnectionPhase("connecting");
    setStatus("Connecting Uzyra…");
    try {
      // The conversation row and the voice libraries at the same time. The row is usually
      // already made, or being made, from halfway through the hold (HoldToStart's onWarm).
      const conversationWas = activeConversationId.current
        ? "ready"
        : conversationCreating.current
          ? "during_hold"
          : "at_start";
      const [currentConversationId, [{ PipecatClient }, { DailyTransport }]] = await Promise.all([
        ensureFreeConversation().then((id) => {
          if (id && isCurrent())
            void metric("conversation_ready", performance.now() - sessionStartedAt.current, {
              made: conversationWas,
            });
          return id;
        }),
        Promise.all([import("@pipecat-ai/client-js"), import("@pipecat-ai/daily-transport")]),
      ]);
      if (!isCurrent()) return;
      void metric("imports_ready", performance.now() - sessionStartedAt.current);
      replyAccumulator.current.clear();
      botSpeaking.current = false;
      replyHeard.current = false;
      sessionId.current = "";
      metricSeq.current = 0;
      providerSessionId.current = "";
      transportConnectedAt.current = 0;
      transportMetricRecorded.current = false;
      botReady.current = false;
      botReadyAt.current = 0;
      botReadyMetricRecorded.current = false;
      firstBotAudioRecorded.current = false;
      // A new call starts from nothing the learner said: Uzyra's welcome is not an answer to the
      // last call's question (no word extraction for it).
      lastUserText.current = "";
      void metric("start_clicked");
      const commitHeardReply = (interrupted = false) => {
        // Generated/TTS text is not evidence that interrupted audio was heard.
        const generated = stripModelNotes(replyAccumulator.current.generatedText).trim();
        const spoken = stripModelNotes(replyAccumulator.current.spokenText).trim();
        const settled = replyAccumulator.current.settle(interrupted);
        const reply = stripModelNotes(settled.reply).trim();
        const visibleReply = interrupted ? generated || spoken : reply;
        const interruptedAt = interrupted ? spoken.length : null;
        const replyId = settled.draftId ?? crypto.randomUUID();
        lastReplyMessageId.current = replyId;
        setMessages((current) =>
          settleDraftReply(
            current,
            settled.draftId,
            visibleReply,
            visibleReply ? { id: replyId, role: "rita", text: visibleReply } : null,
            interruptedAt,
          ),
        );
        const asked = learnerTurn.current.take();
        const wasCommand = skipExtraction.current;
        skipExtraction.current = false;
        if (!visibleReply) return;
        void persistConversationMessage({
          client_message_id: replyId,
          role: "assistant",
          content: generated || reply,
          generated_content: generated || null,
          spoken_content: spoken || (interrupted ? null : reply),
          source: currentReplySource.current,
          delivery_status: interrupted ? "interrupted" : "completed",
          created_at: new Date().toISOString(),
        });
        // A word the learner asked about counts even if they cut Uzyra off; only a spoken
        // command to the list itself ("open the list", "turn them into flashcards") does not.
        if (!wasCommand && reply) void runExtraction(asked || lastUserText.current, reply);
        if (interrupted) void metric("interrupted");
      };
      commitReplyRef.current = commitHeardReply;
      // A reply none of which was heard: the learner went on, so the worker dropped it. Its draft
      // (and a board it had started) leave the chat; nothing of it is saved.
      const dropUnheardReply = () => {
        const draftId = replyAccumulator.current.draftId;
        replyAccumulator.current.clear();
        if (draftId && writingBoardRef.current === draftId) {
          if (writingBoardTimer.current) clearTimeout(writingBoardTimer.current);
          writingBoardTimer.current = null;
          writingBoardRef.current = null;
          boardCommit.current = null;
          setWritingBoard(null);
          setActiveBoard((current) => (current === draftId ? null : current));
        }
        if (draftId) setMessages((current) => settleDraftReply(current, draftId, "", null));
      };
      const beginScriptedReply = (text: string) => {
        const clean = stripModelNotes(text).trim();
        if (!clean) return;
        currentReplySource.current = "scripted";
        answeredUserMessageId.current = learnerTurn.current.id;
        replyHeard.current = false;
        learnerTurn.current.replyStarted();
        replyAccumulator.current.clear();
        replyAccumulator.current.beginTts();
        // Intended text is safe to show, but only botOutput is recorded as heard.
        // If playback is interrupted, settle() will keep spoken progress only.
        replyAccumulator.current.appendGenerated(clean);
        const id = crypto.randomUUID();
        replyAccumulator.current.draftId = id;
        setMessages((current) => upsertDraftReply(current, { id, role: "rita", text: clean }));
      };
      const transport = new DailyTransport({
        // The microphone streams from the moment the call connects; the worker counts that audio
        // to know it can hear, and drops it until it says it is listening (rita_listen_gate.py).
        // Buffering it here would send it all at once at bot-ready, as if just said.
        bufferLocalAudioUntilBotReady: false,
        inputSettings: {
          audio: {
            settings: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
              channelCount: 1,
            },
          },
        },
      });
      const networkSnapshotPhases = new Set<string>();
      const snapshotNetwork = (phase: string) => {
        if (networkSnapshotPhases.has(phase)) return;
        networkSnapshotPhases.add(phase);
        void transport.dailyCallClient
          .getNetworkStats()
          .then((networkStats: unknown) => {
            if (!isCurrent()) return;
            const stats = networkStats as {
              networkState?: unknown;
              networkStateReasons?: unknown;
              stats?: { latest?: Record<string, unknown> };
            };
            const latest = stats.stats?.latest ?? {};
            const numberOrUndefined = (value: unknown) =>
              Number.isFinite(Number(value)) ? Number(value) : undefined;
            return metric("network_snapshot", undefined, {
              phase,
              dailyNetworkState:
                typeof stats.networkState === "string" ? stats.networkState : "unknown",
              dailyNetworkReasons: Array.isArray(stats.networkStateReasons)
                ? stats.networkStateReasons.slice(0, 4)
                : [],
              roundTripTimeMs: numberOrUndefined(latest.networkRoundTripTime),
              audioReceivePacketLoss: numberOrUndefined(latest.audioRecvPacketLoss),
              audioSendPacketLoss: numberOrUndefined(latest.audioSendPacketLoss),
              audioReceiveJitter: numberOrUndefined(latest.audioRecvJitter),
              audioSendJitter: numberOrUndefined(latest.audioSendJitter),
            });
          })
          .catch(() => void metric("network_stats_unavailable", undefined, { phase }));
      };
      const pc = new PipecatClient({
        transport,
        enableMic: true,
        enableCam: false,
        disconnectOnBotDisconnect: true,
        callbacks: guardVoiceCallbacks<
          NonNullable<ConstructorParameters<typeof PipecatClient>[0]["callbacks"]>
        >(
          {
            onConnected: () => {
              transportConnectedAt.current = performance.now();
              activeRef.current = true;
              botReady.current = false;
              setReadyForSpeech(false);
              // The microphone stays on from here. Turning it on only at bot-ready took a second
              // or two to reach Uzyra while the page already said «بسمعك…», and its first noise
              // was sometimes read as a word. The worker drops this audio until it listens.
              client.current?.enableMic(!mutedRef.current && !phraseMuted.current);
              setActive(true);
              setConnectionPhase("waiting");
              setStatus("Audio connected; waiting for Uzyra…");
              setMood("ready");
              if (botReadyTimer.current) clearTimeout(botReadyTimer.current);
              botReadyTimer.current = setTimeout(() => {
                botReadyTimer.current = null;
                if (!isCurrent() || botReady.current) return;
                failConnection(new Error("Voice readiness timeout"), "bot_ready_timeout");
                void metric("bot_ready_timeout", 90_000);
                snapshotNetwork("bot_ready_timeout");
              }, 90_000);
              snapshotNetwork("transport_connected");
              if (!transportMetricRecorded.current) {
                transportMetricRecorded.current = true;
                void metric(
                  "transport_connected",
                  transportConnectedAt.current - sessionStartedAt.current,
                );
              }
            },
            onBotStarted: (botResponse) => {
              const started = botResponse as {
                sessionId?: string;
                providerSessionId?: string | null;
              };
              sessionId.current = String(started.sessionId ?? "");
              if((started as {freeTalk?:VoiceTimeSnapshot}).freeTalk) {
                const snapshot = (started as {freeTalk:VoiceTimeSnapshot}).freeTalk;
                markVoiceDeadline(snapshot);
                setVoiceDeadline({snapshot,receivedAt:performance.now()});
              }
              providerSessionId.current = String(started.providerSessionId ?? "");
              if (sessionId.current) flushPendingMetrics(sessionId.current);
              if (transportConnectedAt.current && !transportMetricRecorded.current) {
                transportMetricRecorded.current = true;
                void metric(
                  "transport_connected",
                  transportConnectedAt.current - sessionStartedAt.current,
                );
              }
              if (botReadyAt.current && !botReadyMetricRecorded.current) {
                botReadyMetricRecorded.current = true;
                void metric("bot_ready", botReadyAt.current - sessionStartedAt.current);
              }
            },
            onBotReady: () => {
              if (botReadyTimer.current) {
                clearTimeout(botReadyTimer.current);
                botReadyTimer.current = null;
              }
              botReady.current = true;
              botReadyAt.current = performance.now();
              setReadyForSpeech(true);
              setActive(true);
              activeRef.current = true;
              setConnectionPhase("ready");
              if (!mutedRef.current && !phraseMuted.current) client.current?.enableMic(true);
              setStatus("Uzyra is listening");
              setMood("listening");
              if (!botReadyMetricRecorded.current) {
                botReadyMetricRecorded.current = true;
                void metric("bot_ready", botReadyAt.current - sessionStartedAt.current);
              }
            },
            onDisconnected: () => {
              failConnection(new Error("Voice transport disconnected"), "transport_disconnected");
            },
            onError: (event) => {
              const eventData = (event?.data ?? {}) as { error?: unknown; message?: unknown };
              const detail = String(eventData.error ?? eventData.message ?? "Provider error");
              // A provider hiccup the worker survives (fatal: false) must not end the call.
              if (isRecoverableVoiceError(eventData)) {
                void metric("voice_error_recovered", undefined, { reason: failureCode(detail) });
                return;
              }
              snapshotNetwork("transport_error");
              failConnection(new Error(detail), "transport_or_pipeline");
            },
            onDeviceError: () => {
              failConnection(new Error("Microphone permission denied"), "microphone");
            },
            onUserStartedSpeaking: () => {
              setLearnerActivity((count) => count + 1);
              cancelFiller();
              currentTurnHasFinalTranscript.current = false;
              firstPartialRecorded.current = false;
              // The learner went on before any of Uzyra's reply was heard: it was only a pause.
              // The worker drops that reply, so its draft goes too and the bubble stays theirs.
              if (!botSpeaking.current && !replyHeard.current) dropUnheardReply();
              learnerTurn.current.speechStarted(crypto.randomUUID(), new Date().toISOString());
              if (botSpeaking.current) interruptCandidateAt.current = performance.now();
              turnId.current = crypto.randomUUID();
              if (!botSpeaking.current) {
                setStatus("I’m listening…");
                setMood("listening");
              }
              void metric("speech_start");
            },
            onServerMessage: (data: unknown) => {
              const studyMessage = data as { type?: unknown } | null;
              if (
                typeof studyMessage?.type === "string" &&
                studyMessage.type.startsWith("rita-study-")
              ) {
                studyRef.current?.bridge.onMessage?.(studyMessage as Record<string, unknown>);
                return;
              }
              const message = data as {
                type?: string;
                action?: string;
                target?: SaveTarget;
                hint?: string;
                text?: string;
                act?: string;
                wordCount?: number;
                mark?: unknown;
              } | null;
              if (message?.type === "rita-grammar-mark") {
                const mark = asGrammarMark(message.mark);
                if (mark) readReplyMark(mark);
                return;
              }
              if (message?.type === "rita-emith-board") {
                // A board was charged: the counter is read again (and warns at a fifth left); with
                // nothing left, no new boards in this call.
                const off = (data as { boardsOff?: unknown }).boardsOff === true;
                if (off) setEmithBoardsOff(true);
                void import("@/lib/emith-alerts").then(async (alerts) => {
                  if (off) alerts.alertEmithUsedUp();
                  await queryClient?.invalidateQueries({
                    queryKey: ["groq-requests"],
                    refetchType: "all",
                  });
                  if (!off) alerts.alertEmithLow(latestStatus(queryClient));
                });
                return;
              }
              if (message?.type === "rita-spoken-text") {
                const text = String(message.text ?? "").trim();
                if (!text) return;
                if (botSpeaking.current) pendingScriptedReply.current = text;
                else beginScriptedReply(text);
                return;
              }
              if (message?.type === "rita-lesson-signal") {
                lessonSignal.current(message as LessonSignal);
                return;
              }
              if (message?.type === "rita-turn-ledger") {
                const metadata = ledgerMetadata(message, {
                  conversationId: activeConversationId.current,
                  userMessageId: answeredUserMessageId.current,
                  replyMessageId: replyAccumulator.current.draftId || lastReplyMessageId.current,
                });
                if (metadata) {
                  void metric("turn_ledger", undefined, metadata);
                  const replyId =
                    typeof metadata.replyMessageId === "string" ? metadata.replyMessageId : "";
                  if (replyId) {
                    const kept = ledgerByReply.current;
                    kept.set(replyId, metadata);
                    while (kept.size > 60) kept.delete(kept.keys().next().value as string);
                    setLedgerReplies(new Set(kept.keys()));
                  }
                }
                return;
              }
              if (message?.type === "rita-dialogue-act") {
                void metric("dialogue_act", undefined, {
                  act: String(message.act ?? "unknown").slice(0, 32),
                  wordCount: Math.max(0, Math.min(Number(message.wordCount ?? 0), 100)),
                });
                return;
              }
              if (message?.type !== "rita-ui") return;
              skipExtraction.current = true;
              if (message.action === "open_list") void trayRef.current.openTray();
              if (message.action === "convert_list")
                void trayRef.current.convertByVoice(
                  message.target === "german_lab" ? "german_lab" : "flashcards",
                  String(message.hint ?? ""),
                );
            },
            onUserStoppedSpeaking: () => {
              speechEndedAt.current = performance.now();
              void metric("speech_end");
              if (botSpeaking.current) return;
              setStatus("Uzyra is thinking…");
              setMood("thinking");
              scheduleFiller();
            },
            onUserTranscript: (data) => {
              setCaption(data.text);
              if (!data.final && data.text.trim() && !firstPartialRecorded.current) {
                firstPartialRecorded.current = true;
                void metric("transcript_partial");
              }
              if (!data.final || !data.text.trim()) return;
              lastUserText.current = data.text.trim();
              // A request can arrive in several finished pieces; keep the whole turn, once.
              const turn = learnerTurn.current;
              const turnText = turn.addFinal(
                data.text,
                crypto.randomUUID(),
                new Date().toISOString(),
              );
              skipExtraction.current = false;
              currentTurnHasFinalTranscript.current = true;
              const message = { id: turn.id, role: "you" as const, text: turnText };
              lastLearnerMessageId.current = message.id;
              waitForMark(message.id);
              const createdAt = turn.createdAt;
              setMessages((current) => upsertDraftReply(current, message));
              void persistConversationMessage({
                client_message_id: message.id,
                role: "user",
                content: message.text,
                generated_content: null,
                spoken_content: null,
                source: "voice",
                delivery_status: "completed",
                created_at: createdAt,
              });
              void metric("transcript_final");
            },
            onBotLlmStarted: () => {
              // A board reply still waiting for its end is kept before the next reply starts.
              if (boardCommit.current || writingBoardRef.current) finishBoard();
              markTarget.current = lastLearnerMessageId.current;
              lastLearnerMessageId.current = "";
              markRead.current = false;
              currentReplySource.current = "voice";
              answeredUserMessageId.current = learnerTurn.current.id;
              // The learner's turn closes when the reply is first heard (onBotStartedSpeaking).
              replyHeard.current = false;
              pendingScriptedReply.current = "";
              replyAccumulator.current.beginLlm();
              llmStartedAt.current = performance.now();
              firstLlmTokenRecorded.current = false;
              firstRemoteAudioRecorded.current = false;
              interruptCandidateAt.current = 0;
              setStatus("Uzyra is answering…");
              void metric("llm_start");
            },
            onBotLlmText: ({ text }) => {
              if (text && !firstLlmTokenRecorded.current) {
                firstLlmTokenRecorded.current = true;
                void metric("llm_first_token", performance.now() - llmStartedAt.current);
              }
              replyAccumulator.current.appendGenerated(text);
              if (!markRead.current) readReplyMark();
              // Show the reply as it streams; playback accounting settles it later.
              const draftText = stripModelNotes(replyAccumulator.current.visibleText()).trim();
              if (draftText) {
                const id = replyAccumulator.current.draftId ?? crypto.randomUUID();
                replyAccumulator.current.draftId = id;
                setMessages((current) =>
                  upsertDraftReply(current, { id, role: "rita", text: draftText }),
                );
                // The free conversation: the reply has reached its board (FreeTalkBoard.tsx).
                if (
                  !study &&
                  !lessonId &&
                  !sample &&
                  hasBoardMarker(replyAccumulator.current.generatedText)
                )
                  startBoard(id);
              }
            },
            onBotLlmStopped: () => {
              if (writingBoardRef.current || boardCommit.current) finishBoard();
              // A reply with nothing to say: the line was cut off, so Uzyra waits for the rest.
              if (
                !botSpeaking.current &&
                !pendingScriptedReply.current &&
                !replyAccumulator.current.visibleText().trim()
              ) {
                setStatus("I’m listening…");
                setMood("listening");
              }
            },
            onBotOutput: (data) => {
              if (data.will_be_spoken === false) return;
              replyAccumulator.current.beginTts();
              if (data.spoken_status === "new") return;
              const audible = data.spoken_progress?.accumulated_text?.trim();
              if (!audible) return;
              replyAccumulator.current.reportSpoken(audible);
              // Router replies such as "تمام." use TTSSpeakFrame and emit no LLM
              // text. Spoken progress is therefore the authoritative chat source.
              const draftText = stripModelNotes(replyAccumulator.current.visibleText()).trim();
              if (!draftText) return;
              const id = replyAccumulator.current.draftId ?? crypto.randomUUID();
              replyAccumulator.current.draftId = id;
              setMessages((current) =>
                upsertDraftReply(current, { id, role: "rita", text: draftText }),
              );
            },
            onBotStartedSpeaking: () => {
              cancelFiller();
              botSpeaking.current = true;
              // She is heard: whatever the learner says next is a new turn.
              replyHeard.current = true;
              learnerTurn.current.replyStarted();
              void metric("bot_speaking_signal");
              setStatus("Uzyra is speaking — say stop or tap Stop");
              setMood("talking");
            },
            onTrackStarted: (track, participant) => {
              if (track.kind !== "audio" || participant?.local) return;
              void metric("remote_track_started");
              attachBotAudio(track);
            },
            onTrackStopped: (track, participant) => {
              if (track.kind !== "audio" || participant?.local) return;
              const audio = botAudio.current;
              const current = audio?.srcObject instanceof MediaStream ? audio.srcObject : null;
              if (
                audio &&
                current?.getAudioTracks().some((candidate) => candidate.id === track.id)
              ) {
                audio.srcObject = null;
              }
              void metric("remote_track_stopped");
            },
            onLocalAudioLevel: (level) => {
              orbLevels.current.input = level;
            },
            onRemoteAudioLevel: (level, participant) => {
              if (!participant.local) orbLevels.current.output = level;
              if (participant.local || !botSpeaking.current || level < 0.02) return;
              if (!firstBotAudioRecorded.current) {
                // From the end of the hold to Uzyra's first sound: the whole wait the learner had.
                firstBotAudioRecorded.current = true;
                const now = performance.now();
                void metric("first_bot_audio", now - sessionStartedAt.current, {
                  afterBotReadyMs: botReadyAt.current
                    ? Math.round(now - botReadyAt.current)
                    : undefined,
                });
              }
              if (firstRemoteAudioRecorded.current) return;
              firstRemoteAudioRecorded.current = true;
              if (speechEndedAt.current) {
                void metric("first_remote_audio_level", performance.now() - speechEndedAt.current, {
                  measurement: "remote_audio_level_proxy",
                  generatedCharacters: replyAccumulator.current.generatedText.length,
                });
                snapshotNetwork("first_remote_audio_level");
                speechEndedAt.current = 0;
              }
            },
            onBotStoppedSpeaking: () => {
              botSpeaking.current = false;
              const interrupted = wasRitaInterrupted(
                interruptCandidateAt.current,
                performance.now(),
              );
              if (writingBoardRef.current && !interrupted) {
                // Her line is said, the board is still being written: the reply is kept whole
                // when the model's text ends (finishBoard).
                boardCommit.current = { interrupted };
              } else {
                if (writingBoardRef.current) finishBoard();
                commitHeardReply(interrupted);
              }
              const scripted = pendingScriptedReply.current;
              pendingScriptedReply.current = "";
              if (scripted) beginScriptedReply(scripted);
              interruptCandidateAt.current = 0;
              void metric("playback_stop");
            },
            onBotTtsStarted: () => {
              if (!botSpeaking.current && pendingScriptedReply.current) {
                const scripted = pendingScriptedReply.current;
                pendingScriptedReply.current = "";
                beginScriptedReply(scripted);
              }
              replyAccumulator.current.beginTts();
              studyRef.current?.bridge.onEvent?.("speaking");
              void metric("tts_start");
            },
            onBotTtsStopped: () => {
              studyRef.current?.bridge.onEvent?.("quiet");
              const microphoneMuted = mutedRef.current || !botReady.current;
              setStatus(
                !botReady.current
                  ? "Uzyra is getting ready…"
                  : microphoneMuted
                    ? "Microphone muted"
                    : "Uzyra is listening",
              );
              setMood(microphoneMuted ? "ready" : "listening");
            },
            onMetrics: (data) => {
              void metric("provider_metrics", undefined, {
                payload: JSON.parse(JSON.stringify(data)),
              });
            },
          },
          isCurrent,
        ),
      });
      if (!isCurrent()) {
        void pc.disconnect().catch(() => undefined);
        return;
      }
      client.current = pc;
      // With the microphone already allowed, it and Daily get ready while the start request is on
      // its way. The first time, the browser's question comes first (as before), so no voice time
      // is reserved while it is open.
      const earlyDevices = (await microphoneAllowed()) ? pc.initDevices() : null;
      earlyDevices?.catch(() => undefined); // settled below, with the start request
      const headers = await authHeaders();
      if (!isCurrent()) return;
      setStatus("Waking Uzyra's voice worker…");
      // A started session this call will not use is ended at once (its time is given back).
      const endUnusedSession = (result: unknown) => {
        const started = result as { sessionId?: unknown; providerSessionId?: unknown } | undefined;
        if (typeof started?.sessionId !== "string") return;
        void fetch("/api/rita-v3/session/end", {
          method: "POST",
          headers,
          body: JSON.stringify({
            sessionId: started.sessionId,
            providerSessionId: started.providerSessionId,
          }),
          keepalive: true,
          signal: AbortSignal.timeout(5000),
        }).catch(() => undefined);
      };
      // The free conversation page (no lesson, no book, no sample): same test as freeTalkPage.
      const freeTalkCall = !study && !lessonId && !sample;
      const startParams = {
        endpoint: "/api/rita-v3/session/start",
        headers,
        // traceId is intentionally content-free and lets server-side diagnostics
        // be correlated with browser events before a Daily bot response exists.
        requestData: {
          personality,
          // A free conversation answers in the language the learner speaks; the choice is for
          // lessons and books.
          language: freeTalkCall ? "automatic" : languageRef.current,
          dialect,
          mode: studyLessonId ? "study_lesson" : lessonId ? "guided_lesson" : mode,
          ...(studyLessonId ? { studyLessonId } : {}),
          ...(studyLessonId && study?.preview ? { preview: true } : {}),
          traceId: traceId.current,
          ...(currentConversationId ? { conversationId: currentConversationId } : {}),
          ...(lessonId ? { lessonId } : {}),
          // A lesson with exercises: the worker follows the lesson engine's steps.
          ...(exercises ? { lessonEngine: true } : {}),
          ...(exercises && sample ? { sample } : {}),
          // Preview mode: the worker's brief is built fresh, and nothing is saved.
          ...(lessonId && preview ? { preview: true } : {}),
          // The free conversation's grammar board: beside the chat, or in a sheet (phones).
          ...(freeTalkCall ? { board: boardSideRef.current } : {}),
        },
        // A cold agent has taken 88s to join Daily. This prevents a false
        // failure while startup and turn latency remain separately measured.
        timeout: 125_000,
      };
      let connectionParams: unknown;
      if (earlyDevices) {
        const [started, devices] = await Promise.allSettled([
          pc.startBot(startParams),
          earlyDevices,
        ]);
        if (devices.status === "rejected") {
          if (started.status === "fulfilled") endUnusedSession(started.value);
          throw devices.reason;
        }
        if (started.status === "rejected") throw started.reason;
        connectionParams = started.value;
      } else {
        // startBot asks for the microphone first, then sends the start request.
        connectionParams = await pc.startBot(startParams);
      }
      // The call failed (the microphone, the learner ending it) while the start request was out:
      // the session it started is ended now instead of holding voice time until its deadline.
      if (!isCurrent()) {
        endUnusedSession(connectionParams);
        return;
      }
      const ready = await pc.connect(connectionParams as Parameters<typeof pc.connect>[0]);
      // Normally onBotStarted supplies these IDs. Retain this fallback because a
      // transport may resolve before it invokes that callback; otherwise the early
      // trace would remain queued and the run would look falsely incomplete.
      const startResult = ready as { sessionId?: unknown; providerSessionId?: unknown } | undefined;
      if (!isCurrent()) {
        endUnusedSession(startResult);
        return;
      }
      if (!sessionId.current && typeof startResult?.sessionId === "string") {
        sessionId.current = startResult.sessionId;
        providerSessionId.current = String(startResult.providerSessionId ?? "");
        const snapshot = (startResult as {freeTalk?:VoiceTimeSnapshot}).freeTalk;
        if (snapshot) {
          markVoiceDeadline(snapshot);
          setVoiceDeadline({snapshot,receivedAt:performance.now()});
        }
        flushPendingMetrics(sessionId.current);
      }
      if (!isCurrent()) return;
      void metric("start_call_returned", performance.now() - sessionStartedAt.current);
      setActive(true);
      activeRef.current = true;
      if (!botReady.current) setStatus("Connected; waiting for Uzyra…");
    } catch (cause) {
      failConnection(cause, "client_start");
    } finally {
      if (isCurrent()) setStarting(false);
    }
  }

  // A sure way to interrupt: it does not depend on the microphone or on what was heard.
  // The learner changed "Uzyra explains in" while talking: tell the worker, which applies it from
  // Uzyra's next answer. Before a conversation starts the value is simply sent with the start.
  const explanationChanged = useCallback(
    (value: ExplanationLanguage) => {
      if (!activeRef.current) return;
      try {
        client.current?.sendClientMessage("rita-settings", { explanationLanguage: value });
      } catch {
        // The next conversation starts with the new choice anyway.
      }
      void metric("explanation_language", undefined, { value });
    },
    [metric],
  );
  // On the study page the language is chosen from the circle (the shared setting): tell a running
  // call when it changes there.
  const lastExplanation = useRef(explanation.value);
  useEffect(() => {
    if (!studyLessonId || lastExplanation.current === explanation.value) return;
    lastExplanation.current = explanation.value;
    explanationChanged(explanation.value);
  }, [explanation.value, explanationChanged, studyLessonId]);

  const stopRita = useCallback(() => {
    cancelFiller();
    try {
      client.current?.sendClientMessage("rita-stop");
    } catch {
      /* the voice command still works */
    }
    void metric("stop_button");
  }, [cancelFiller, metric]);

  useEffect(() => {
    if (!studyBridge) return;
    studyBridge.phrasePlaying = (playing) => {
      if (playing) stopRita();
      phrasePlaying(playing);
    };
    return () => {
      studyBridge.phrasePlaying = undefined;
      phrasePlaying(false);
    };
  }, [studyBridge, stopRita, phrasePlaying]);

  function toggleMute() {
    if (!readyForSpeech) return;
    const next = !muted;
    client.current?.enableMic(!next);
    mutedRef.current = next;
    setMuted(next);
    if (next) cancelFiller();
    setStatus(next ? "Microphone muted" : "Uzyra is listening");
    setMood(next ? "ready" : "listening");
  }

  async function sendText(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !readyForSpeech || !client.current?.connected) return;
    setDraft("");
    await sendLine(text);
  }

  /** The learner's typed words : shown, saved, and sent to Uzyra. */
  async function sendLine(text: string) {
    if (!client.current?.connected) return;
    lastUserText.current = text;
    const message = { id: crypto.randomUUID(), role: "you" as const, text };
    lastLearnerMessageId.current = message.id;
    waitForMark(message.id);
    setMessages((current) => [...current, message]);
    void persistConversationMessage({
      client_message_id: message.id,
      role: "user",
      content: text,
      generated_content: null,
      spoken_content: null,
      source: "text",
      delivery_status: "completed",
      created_at: new Date().toISOString(),
    });
    await client.current.sendText(text);
  }

  const freeTalkPage = !study && !lessonId && !sample;
  // The grammar board: every reply of Uzyra's with a board, oldest first (the one being written
  // shows as writing until its text ends).
  const boards = useMemo(
    () =>
      freeTalkPage ? boardsFrom(messages.filter((message) => message.id !== writingBoard)) : [],
    [freeTalkPage, messages, writingBoard],
  );
  const boardById = useMemo(() => new Map(boards.map((board) => [board.id, board])), [boards]);

  /** Drags the divider between the chat and the board (the board is on the right). */
  function dragBoard(event: ReactPointerEvent<HTMLDivElement>) {
    const row = stageRow.current;
    if (!row || event.button > 0) return;
    event.preventDefault();
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    handle.dataset.dragging = "";
    const rect = row.getBoundingClientRect();
    let share = boardShare;
    const move = (next: PointerEvent) => {
      share = Math.round(
        Math.min(
          BOARD_SHARE_MAX,
          Math.max(BOARD_SHARE_MIN, ((rect.right - next.clientX) / rect.width) * 100),
        ),
      );
      setBoardShare(share);
    };
    const up = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      handle.removeEventListener("pointercancel", up);
      delete handle.dataset.dragging;
      try {
        window.localStorage.setItem(BOARD_SHARE_KEY, String(share));
      } catch {
        /* this visit only */
      }
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
    handle.addEventListener("pointercancel", up);
  }
  function nudgeBoard(step: number) {
    const share = Math.min(BOARD_SHARE_MAX, Math.max(BOARD_SHARE_MIN, boardShare + step));
    setBoardShare(share);
    try {
      window.localStorage.setItem(BOARD_SHARE_KEY, String(share));
    } catch {
      /* this visit only */
    }
  }

  if (loading || !user) {
    return (
      <div
        className={
          study ? "grid h-full place-items-center" : "grid min-h-screen place-items-center"
        }
      >
        <Loader2 className="animate-spin" />
      </div>
    );
  }

  // Not on the welcome line; and not on the newest reply while she is still talking (her turn
  // record arrives when the answer ends).
  const newestReplyId = [...messages].reverse().find((m) => m.role === "rita")?.id;
  const canReport = (message: Message) =>
    message.role === "rita" &&
    message.id !== "welcome" &&
    (!active || message.id !== newestReplyId || ledgerReplies.has(message.id));

  // Free conversation (no lesson) uses the same chat as the lessons and books, in its own look
  // (FreeTalk.tsx): the start screen in the home page's language, the learner's words in black
  // bubbles, Uzyra's cube with her voice beside it and the call's tools on a black island. The big
  // voice orb is only for spoken lessons now.
  const freeTalk = freeTalkPage;
  // The language being learned: an Arabic line is shown in it, and the panel speaks it.
  const learningCode = getActiveLanguage();

  if (study || freeTalk) {
    const turns = (freeTalk ? messages : groupTurns(messages)).filter((message) => message.id !== "welcome");
    // The free conversation opens only when Uzyra can hear (the worker's bot-ready comes once the
    // learner's audio reaches it): until then the start screen stays, its circle turning.
    const callOpen = active && readyForSpeech;
    const chatting = freeTalk
      ? callOpen || turns.length > 0
      : active || starting || turns.length > 0;
    const stateWord = voiceStateWord(historyLoading ? "connecting" : connectionPhase, mood, muted);
    const lastTurn = turns[turns.length - 1];
    // The composer's pieces: the study column lays them out in one grey field, the free
    // conversation in a white field and a black island.
    const composerInput = (
      <input
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        placeholder="اكتب ليوزرا…"
        aria-label="اكتب ليوزرا"
        dir="auto"
        className="uz-rc-input"
      />
    );
    const wordsButton = (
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
    const stopButton = mood === "talking" && (
      <button
        type="button"
        onClick={stopRita}
        className="uz-rc-icon"
        aria-label="وقّف يوزرا"
        title="وقّف يوزرا"
      >
        <Square size={12} fill="currentColor" aria-hidden="true" />
      </button>
    );
    const endButton = (
      <button
        type="button"
        onClick={() => void finishConversation()}
        className="uz-rc-icon is-end"
        aria-label="إنهاء المكالمة"
        title="إنهاء المكالمة"
      >
        <PhoneOff size={16} aria-hidden="true" />
      </button>
    );
    const micButton = (
      <button
        type="button"
        onClick={toggleMute}
        disabled={!readyForSpeech}
        className="uz-rc-icon"
        aria-pressed={muted}
        aria-label={muted ? "شغّل المايك" : "سكّر المايك"}
        title={muted ? "شغّل المايك" : "سكّر المايك"}
      >
        {muted ? (
          <MicOff size={17} aria-hidden="true" />
        ) : (
          <AudioLines size={17} aria-hidden="true" />
        )}
      </button>
    );
    const sendButton = (
      <button
        type="submit"
        disabled={!readyForSpeech || !draft.trim()}
        className="uz-rc-send"
        aria-label="إرسال"
        title="إرسال"
      >
        <ArrowUp size={18} strokeWidth={2.4} aria-hidden="true" />
      </button>
    );
    const Column = study ? "main" : "div";
    const column = (
      <Column
        className={`edith-premium uz-rc text-[var(--pp-ink)]${freeTalk ? " uz-rc-page" : ""}`}
        data-phase={chatting ? "chat" : "intro"}
        dir={freeTalk ? "rtl" : undefined}
        style={{ fontFamily: "var(--font-grotesk)" }}
      >
        <audio
          ref={botAudio}
          autoPlay
          playsInline
          className="hidden"
          onPlaying={() => {
            if (botAudioPlaying.current) return;
            botAudioPlaying.current = true;
            void metric("audio_playing");
          }}
          onStalled={() => void metric("audio_stalled")}
          onEnded={() => void metric("audio_ended")}
        />
        <p className="sr-only" role="status" aria-live="polite">
          {stateWord}
        </p>

        {chatting ? (
          <StickyScroll
            follow={`${turns.length}:${lastTurn?.text.length ?? 0}:${caption.length}:${error}`}
            // The free conversation's study circle draws a chat selection's glow over the area
            // around the scroll, and on a phone floats in it above the message field.
            area={freeTalk ? setChatArea : undefined}
          >
            <div className="uz-rc-chat">
              {active && soundBlocked && (
                <button type="button" onClick={enableSound} className="uz-rc-chip">
                  اكبس لتشغيل الصوت
                </button>
              )}
              {/* Uzyra opens the call with her welcome. Only if it has not come after a few
                  seconds does the empty page invite the first line (the line fades in late). */}
              {freeTalk && turns.length === 0 && !caption && callOpen && (
                <div className="ft-empty is-late">
                  <p className="ft-empty-title">يوزرا بتستنّاك تحكي.</p>
                  <p className="ft-empty-text">احكي أول جملة بصوتك، أو اكتبها تحت.</p>
                </div>
              )}
              {turns.map((message, index) =>
                message.role === "you" ? (
                  <YouBubble
                    key={message.id}
                    text={message.text}
                    mark={
                      // A request from the board's circle ("[ليش هيك؟] «…»") is not their sentence.
                      freeTalk && !REQUEST_LINE.test(message.text)
                        ? shownMark(
                            message.grammar,
                            REQUEST_LINE.exec(message.text)?.[2] ?? message.text,
                            learningCode,
                            markWaiting === message.id,
                          )
                        : null
                    }
                    fresh={freshChecks.has(message.id)}
                    line={freeTalk}
                    onOpen={
                      freeTalk && message.id !== "welcome" && !REQUEST_LINE.test(message.text)
                        ? () => setCoachFor(message.id)
                        : undefined
                    }
                  />
                ) : freeTalk ? (
                  // The free conversation: her small mark beside the first line, no name repeated
                  // on every answer; reporting stays quiet until it is wanted (hover / focus).
                  <div key={message.id} className="uz-rc-rita uz-msg-in ft-reply">
                    <span className="ft-reply-mark" aria-hidden="true">
                      <UzyraMark />
                    </span>
                    <div className="ft-reply-body">
                      <span className="sr-only">يوزرا: </span>
                      {requestLabel(turns[index - 1]) && (
                        <span className="ft-reply-tag">{requestLabel(turns[index - 1])}</span>
                      )}
                      {(() => {
                        // A grammar rule is written on the board: here only her line and a card.
                        const board = splitSheet(message.text);
                        const onBoard = Boolean(board.sheet) || writingBoard === message.id;
                        return (
                          <>
                            <div data-reply-text="" data-chat-line="rita">
                              <ChatText
                                text={onBoard ? board.speech.trim() : message.text}
                                onPhrase={openPhrase}
                                interruptedAt={message.interruptedAt}
                              />
                            </div>
                            {onBoard && (
                              <BoardCard
                                board={boardById.get(message.id)}
                                writing={writingBoard === message.id}
                                side={boardSide}
                                onOpen={() => {
                                  setActiveBoard(message.id);
                                  if (boardSide === "sheet") setBoardOpen(true);
                                }}
                              />
                            )}
                          </>
                        );
                      })()}
                      {canReport(message) && (
                        <div className="ft-reply-tools">
                          <ReplyReport
                            compact
                            onSubmit={(category, note) => reportReply(message.id, category, note)}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div key={message.id} className="uz-rc-rita uz-msg-in">
                    {/* Uzyra's mark and a quiet line: her name, the request it answers, and
                        what she is doing now on the newest answer. */}
                    <div className="uz-rc-meta">
                      <span className="uz-rc-avatar" aria-hidden="true">
                        <UzyraMark />
                      </span>
                      <span className="uz-rc-meta-text">
                        {[
                          "يوزرا",
                          requestLabel(turns[index - 1]),
                          // In a free conversation what she is doing shows under her cube.
                          active && !freeTalk && message.id === lastTurn?.id ? stateWord : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </div>
                    {/* Marked so a part of the answer can be selected and explained simply. */}
                    <div data-reply-text="">
                      <ChatText
                        text={message.text}
                        onPhrase={openPhrase}
                        interruptedAt={message.interruptedAt}
                      />
                    </div>
                    {canReport(message) && (
                      <ReplyReport
                        compact
                        onSubmit={(category, note) => reportReply(message.id, category, note)}
                      />
                    )}
                  </div>
                ),
              )}
              {showCaption(
                caption,
                [...messages].reverse().find((m) => m.role === "you")?.text,
              ) && <ChatText text={caption} className="uz-rc-you is-live" />}
              {study?.children}
              {error && (
                <p className="uz-rc-error" role="alert" dir="auto">
                  {error}
                </p>
              )}
            </div>
          </StickyScroll>
        ) : freeTalk ? (
          <FreeTalkIntro />
        ) : (
          <div className="uz-rc-hero">
            <UzyraWordmark size={12} withMark={false} className="uz-rc-brand" />
            <div className="uz-rc-spot is-hero" data-cube-spot="hero" />
            {/* "Ended" before anything was said is noise (the page also ends any leftover call
                when it loads), so the intro shows only a call that is starting or failed. */}
            {connectionPhase !== "idle" && connectionPhase !== "ended" && (
              <p className="uz-rc-word">{stateWord}</p>
            )}
            {error && <p className="uz-rc-error">{error}</p>}
          </div>
        )}

        <div className="uz-rc-dock">
          {freeTalk && chatting ? (
            // While the call runs, the cube and what she is doing sit inside the card with the
            // message field (below); before it opens and after it, they stay here over the circle.
            !callOpen && (
              <div className="ft-console-status">
                <CallStage levelsRef={orbLevels} live={connectionPhase === "ready"} />
                <p className="uz-rc-word is-small">{stateWord}</p>
              </div>
            )
          ) : (
            <>
              <div className="uz-rc-spot is-dock" data-cube-spot="dock" />
              {/* Once Uzyra has answered, what she is doing shows beside her newest answer
                  instead. */}
              {chatting && !turns.some((turn) => turn.role === "rita") && (
                <p className="uz-rc-word is-small">{stateWord}</p>
              )}
              {/* The free conversation's start screen says a failed call right above the circle
                  that tries again, where it is always in view. ("Ended" before anything was said
                  is noise: the page also ends any leftover call when it loads.) */}
              {freeTalk &&
                !chatting &&
                connectionPhase !== "idle" &&
                connectionPhase !== "ended" && (
                  <p className="uz-rc-word ft-dock-note">{stateWord}</p>
                )}
              {freeTalk && !chatting && error && (
                <p className="uz-rc-error ft-dock-note" role="alert">
                  {error}
                </p>
              )}
            </>
          )}
          {!(freeTalk ? callOpen : active) ? (
            starting || active ? (
              // The circle has filled: a thin ring turns while the call connects (in a free
              // conversation, until Uzyra can hear).
              <div className="uz-rc-connecting" role="status" aria-label="جاري الاتصال">
                <span className="uz-rc-spinner" aria-hidden="true" />
              </div>
            ) : (
              // Before the call there is no message field: the call starts by holding the circle.
              <HoldToStart
                onStart={() => void startLesson()}
                // Halfway through the hold the learner means it: the conversation row (a database
                // round trip the start waits for) is made while the circle fills. No voice time
                // is taken before the hold is complete.
                onWarm={
                  freeTalk ? () => void ensureFreeConversation().catch(() => undefined) : undefined
                }
                disabled={historyLoading}
                rings={freeTalk}
                label={
                  connectionPhase === "failed" ? "اضغط مطوّلاً لتعيد الاتصال" : "اضغط مطوّلاً لتبدأ"
                }
              />
            )
          ) : freeTalk ? (
            // The free conversation: a white field with a black send, and the call's tools on a
            // black island under it (the microphone first, ending the call last, in red).
            <form onSubmit={sendText} className="uz-rc-bar ft-bar uz-rc-rise">
              {saveState === "failed" && (
                <p className="ft-save-failed" role="alert">
                  ما انحفظت آخر رسالة.
                  <button type="button" onClick={() => void retryFailedWrites()}>
                    أعد المحاولة
                  </button>
                </p>
              )}
              <div className="ft-console">
                <div className="ft-console-status">
                  <CallStage levelsRef={orbLevels} live={connectionPhase === "ready"} />
                  <p className="uz-rc-word is-small">{stateWord}</p>
                </div>
                <div className="ft-field">
                  {composerInput}
                  {sendButton}
                </div>
              </div>
              <div className="ft-island" role="group" aria-label="أدوات المكالمة">
                {micButton}
                {stopButton}
                {wordsButton}
                {boardSide === "sheet" && (
                  <button
                    type="button"
                    onClick={() => setBoardOpen(true)}
                    className="uz-rc-icon ft-island-board"
                    data-new={writingBoard ? "" : undefined}
                    aria-label="افتح اللوح"
                    title="اللوح"
                  >
                    <PenLine size={16} aria-hidden="true" />
                  </button>
                )}
                {endButton}
              </div>
            </form>
          ) : (
            <form onSubmit={sendText} className="uz-rc-bar uz-rc-rise">
              {composerInput}
              <div className="uz-rc-row">
                {wordsButton}
                <span className="uz-rc-row-gap" />
                {stopButton}
                {endButton}
                {micButton}
                {sendButton}
              </div>
            </form>
          )}
          {tray.latest && (
            <p role="status" className="uz-rc-word is-small">
              {tray.latest}
            </p>
          )}
        </div>

        <FlyingCube chatting={chatting}>
          <RitaCube
            levelsRef={orbLevels}
            mode={
              connectionPhase === "ready"
                ? orbModeFor(active, mood)
                : starting
                  ? "thinking"
                  : "idle"
            }
            label={active ? "يوزرا معك" : "يوزرا"}
          />
        </FlyingCube>

        {phrase && (
          <PhraseDialog
            phrase={phrase}
            onClose={closePhrase}
            onPlayingChange={phrasePlaying}
            onWord={(item) => tray.add([item], item.term)}
          />
        )}
        {freeTalk &&
          coachFor &&
          (() => {
            const message = messages.find((m) => m.id === coachFor && m.role === "you");
            if (!message) return null;
            const line = REQUEST_LINE.exec(message.text)?.[2] ?? message.text;
            return (
              <SentenceCoach
                key={message.id}
                messageId={message.id}
                sentence={message.text}
                mark={message.grammar ?? null}
                say={shownMark(null, line, learningCode, false) === "say"}
                explanation={!learningCode || learningCode === "en" || explanation.value === "en" ? "en" : "ar"}
                learning={learningCode ?? "en"}
                onClose={() => setCoachFor(null)}
                onVerdict={(mark) => saveMark(message.id, mark)}
                onPlayingChange={phrasePlaying}
              />
            );
          })()}
        <VoiceTimeOver
          open={timeOver}
          arabic={Boolean(studyLessonId) || languageRef.current !== "en"}
          onPlans={() => setTimeOver(false)}
          onDone={() => {
            setTimeOver(false);
            // Out of a free conversation; a lesson stays open without the call.
            if (freeTalk) void navigate({ to: "/rita-conversations" });
          }}
        />
        <LearningTray tray={tray} />
      </Column>
    );
    if (study) return column;
    // The grammar board (FreeTalkBoard.tsx): beside the chat on a wide screen once the call starts
    // (or when the conversation has boards), in a sheet from below on a phone.
    const sideBoard = boardSide === "side" && (callOpen || boards.length > 0);
    const board = (
      <FreeTalkBoard
        ref={boardHandle}
        boards={boards}
        writing={Boolean(writingBoard)}
        activeId={activeBoard}
        onActive={setActiveBoard}
        side={boardSide}
        live={active && readyForSpeech}
        onAsk={(text) => void sendLine(text)}
        learning={learningCode}
        onSelection={setBoardPick}
        holdRef={emithHold}
        workRef={boardSide === "sheet" ? setDrawerWork : undefined}
        onClose={boardSide === "sheet" ? () => setBoardOpen(false) : undefined}
        notice={
          emithPack && (emithBoardsOff || groqRequestLevel(emithStatus) === "out") ? (
            <div className="ft-board-topup" role="status">
              <p>
                <b>خلصت طلبات Emith تبعتك</b>
                {emithBoardsOff
                  ? "المكالمة مكمّلة، بس بدون ألواح جديدة لهالمكالمة. كل لوح بـ5 طلبات."
                  : "المكالمة بتشتغل عادي، بس بدون ألواح جديدة. كل لوح بـ5 طلبات."}
              </p>
              {/* A new tab: the call goes on here. */}
              <a href={`/checkout?pack=${emithPack.slug}`} target="_blank" rel="noopener">
                اشحن {emithPack.requests} طلب بـ<bdi dir="ltr">{packPrice(emithPack)}</bdi>
              </a>
            </div>
          ) : null
        }
        footer={
          boardSide === "sheet" && active ? (
            <div className="ft-board-call">
              <i aria-hidden="true" />
              {stateWord}
              <button type="button" onClick={() => setBoardOpen(false)}>
                رجوع للمحادثة
              </button>
            </div>
          ) : null
        }
      />
    );
    // The free conversation fills the page under the site's top bar: a quiet row with the way back,
    // then the chat column (the board beside it). Whether it is live shows under Uzyra's cube;
    // saving shows only when it fails (above the message field). The chat keeps its place in the
    // page whether the board shows or not, so the call's audio is never mounted again.
    return (
      <main className="edith-premium uz-rc-shell">
        <div className="rita-cream edith-light edith-premium">
          <ProHeader variant="solid" tone="light" />
        </div>
        <div
          ref={placeStage}
          className="ft-stage-row"
          style={{ ["--ft-board-width" as string]: `${boardShare}%` }}
        >
          <div className="ft-chat-side">
            <div className="uz-rc-top" dir="rtl">
              <Link to="/rita-conversations" className="uz-rc-back">
                <ArrowLeft size={16} aria-hidden="true" />
                محادثاتي
              </Link>
            </div>
            {column}
          </div>
          {sideBoard && (
            <>
              <div
                className="ft-board-divider"
                role="separator"
                aria-orientation="vertical"
                aria-label="غيّر عرض اللوح"
                aria-valuemin={BOARD_SHARE_MIN}
                aria-valuemax={BOARD_SHARE_MAX}
                aria-valuenow={boardShare}
                tabIndex={0}
                onPointerDown={dragBoard}
                onKeyDown={(event) => {
                  // The board is on the right: left makes it wider.
                  if (event.key === "ArrowLeft") nudgeBoard(3);
                  else if (event.key === "ArrowRight") nudgeBoard(-3);
                  else return;
                  event.preventDefault();
                }}
              >
                <span aria-hidden="true" />
              </div>
              <aside className="ft-board-side" aria-label="اللوح">
                {board}
              </aside>
            </>
          )}
        </div>
        {boardSide === "sheet" && boardOpen && (
          <>
            <div className="ft-board-scrim" onClick={() => setBoardOpen(false)} />
            <section className="ft-board-drawer" role="dialog" aria-modal="true" aria-label="اللوح">
              <span className="ft-board-grip" aria-hidden="true" />
              {board}
            </section>
          </>
        )}
        {/* The study circle, from the moment the call opens (and on a saved conversation): over the
            chat and the board on a wide screen; over the chat alone (a phone, or no board yet), or
            on the board's open sheet. */}
        {chatting && (
          <FreeTalkEmith
            host={sideBoard ? stageEl : boardOpen && drawerWork ? drawerWork : chatArea}
            place={sideBoard ? "stage" : boardOpen && drawerWork ? "sheet" : "chat"}
            chat={chatArea}
            boardPick={boardPick}
            onClearBoard={() => boardHandle.current?.clearSelection()}
            holdRef={emithHold}
            live={callOpen}
            onAsk={(text) => void sendLine(text)}
            phrasePlaying={phrasePlaying}
            onWord={(item) => tray.add([item], item.term)}
          />
        )}
      </main>
    );
  }

  return (
    <main
      className="edith-premium min-h-screen bg-white text-[var(--pp-ink)]"
      style={{ fontFamily: "var(--font-grotesk)" }}
    >
      <audio
        ref={botAudio}
        autoPlay
        playsInline
        className="hidden"
        onPlaying={() => {
          if (botAudioPlaying.current) return;
          botAudioPlaying.current = true;
          void metric("audio_playing");
        }}
        onStalled={() => void metric("audio_stalled")}
        onEnded={() => void metric("audio_ended")}
      />
      <div className="rita-cream edith-light edith-premium">
        <ProHeader variant="solid" tone="light" />
      </div>

      <div className="mx-auto flex w-full max-w-2xl flex-col px-5 sm:px-8">
        <div className="pt-6">
          <Link
            to={lessonId ? "/rita-lessons" : "/rita-conversations"}
            className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-[var(--pp-muted)] hover:text-[var(--pp-ink)]"
          >
            <ArrowLeft size={16} />
            {lessonId ? "Lessons" : "Back"}
          </Link>
        </div>

        <aside className="flex flex-col items-center pt-2 text-center">
          <VoiceOrb
            levelsRef={orbLevels}
            mode={orbModeFor(active, mood)}
            label={active ? "Uzyra is with you" : "Uzyra, your language tutor"}
            className="h-[min(70vw,360px)] w-[min(70vw,360px)]"
          />
          <h2 className="-mt-4 text-[32px] leading-[36px] text-[var(--pp-ink)]">
            {exercises && lessonRun.view
              ? lessonRun.view.title_ar || lessonRun.view.title
              : lessonId
                ? lesson.session?.lesson.title || lesson.session?.lesson.title_ar || "Lesson"
                : "Talk with Uzyra"}
          </h2>
          <p className="mt-2 flex items-center gap-2 text-[16px] font-medium text-[var(--pp-muted)]">
            <span
              aria-hidden="true"
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                mood === "talking"
                  ? "animate-pulse bg-[var(--pp-accent)]"
                  : mood === "listening"
                    ? "bg-[var(--pp-accent-text)]"
                    : "bg-[var(--pp-line)]"
              }`}
            />
            {status}
          </p>
          {!lessonId && saveState !== "idle" ? (
            <p
              role="status"
              className={`mt-1 text-xs font-semibold ${saveState === "failed" ? "text-red-600" : "text-[var(--pp-muted)]"}`}
            >
              {saveState === "saving" ? "Saving conversation…" : null}
              {saveState === "saved" ? "Conversation saved" : null}
              {saveState === "failed" ? (
                <button
                  type="button"
                  className="underline"
                  onClick={() => void retryFailedWrites()}
                >
                  Not saved — retry
                </button>
              ) : null}
            </p>
          ) : null}
          <ExplanationLanguageControl live={active} onChange={explanationChanged} />
          {active && mood === "talking" && (
            <button
              type="button"
              onClick={stopRita}
              className="rita-btn rita-btn-secondary rita-btn-sm mt-3 gap-1.5"
            >
              <Square size={14} fill="currentColor" /> Stop
            </button>
          )}
        </aside>

        <section className="flex min-h-[calc(100vh-72px)] w-full flex-col">
          {active && soundBlocked && (
            <div className="flex justify-center pt-4">
              <button type="button" onClick={enableSound} className="rita-btn rita-btn-primary">
                Tap to enable sound
              </button>
            </div>
          )}

          <div className="flex-1 py-6">
            <div className="space-y-6">
              {exercises && (
                <LessonFlow
                  run={lessonRun}
                  callActive={active}
                  nextLessonId={lesson.session?.nextLessonId ?? null}
                />
              )}
              {sample && lessonRun.error && (
                <div
                  role="alert"
                  className="rounded-2xl bg-[var(--pp-accent-soft)] px-4 py-3 text-[15px] font-semibold text-[var(--pp-accent-text)]"
                >
                  {lessonRun.error}
                </div>
              )}
              {lesson.session && lessonRun.available === false && (
                <LessonObjectivesPanel
                  session={lesson.session}
                  objectives={lesson.objectives}
                  score={lesson.score}
                  checking={lesson.checking}
                  justMet={lesson.justMet}
                />
              )}
              {isAdmin && lessonId && !sample && lessonRun.available === false && (
                // Only admins see this: why this lesson came without exercises.
                <EngineCheck lessonId={lessonId} title="للأدمن: ليش هالدرس بدون تمارين؟" />
              )}
              {lesson.result && resultDismissed && (
                <LessonResultChip
                  score={lesson.result.score}
                  stars={lesson.result.stars}
                  onOpen={() => setResultDismissed(false)}
                />
              )}
              {lesson.session && <LessonResourcesPanel session={lesson.session} />}
              {lesson.error && (
                <div className="rounded-2xl bg-[var(--pp-accent-soft)] px-4 py-3 text-[15px] font-semibold text-[var(--pp-accent-text)]">
                  {lesson.error}{" "}
                  <Link to="/rita-lessons" className="underline">
                    العودة إلى المسار
                  </Link>
                </div>
              )}
              {groupTurns(messages).map((message) =>
                message.role === "you" ? (
                  <ChatText
                    key={message.id}
                    text={message.text}
                    className="ml-auto w-fit max-w-[80%] rounded-2xl rounded-br-md bg-[var(--pp-accent-soft)] px-4 py-2 text-[17px] leading-8"
                  />
                ) : (
                  <div key={message.id}>
                    <ChatText
                      text={message.text}
                      onPhrase={openPhrase}
                      interruptedAt={message.interruptedAt}
                      className={
                        !active && messages.length === 1
                          ? "mx-auto text-center text-[20px] leading-8"
                          : "max-w-[94%] text-[18px] leading-9"
                      }
                    />
                    {canReport(message) && (
                      <ReplyReport
                        onSubmit={(category, note) => reportReply(message.id, category, note)}
                      />
                    )}
                  </div>
                ),
              )}
              {showCaption(
                caption,
                [...messages].reverse().find((m) => m.role === "you")?.text,
              ) && (
                <ChatText
                  text={caption}
                  className="ml-auto w-fit max-w-[80%] px-2 text-[15px] leading-6 text-[var(--pp-muted)]"
                />
              )}
              {error && (
                <div className="rounded-2xl bg-[var(--pp-accent-soft)] px-4 py-3 text-[15px] font-semibold text-[var(--pp-accent-text)]">
                  {error}
                </div>
              )}
            </div>
          </div>

          <div className="sticky bottom-0 bg-white pb-6 pt-3">
            {!active ? (
              <div className="flex justify-center">
                <button
                  onClick={startLesson}
                  disabled={historyLoading || starting || (Boolean(lessonId) && !lesson.session)}
                  className="rita-btn rita-btn-primary gap-2 disabled:opacity-60"
                >
                  {historyLoading || starting ? (
                    <Loader2 className="animate-spin" size={18} />
                  ) : (
                    <Mic size={18} />
                  )}{" "}
                  {historyLoading
                    ? "Loading conversation…"
                    : lessonId
                      ? "ابدأ الدرس مع يوزرا"
                      : "Start talking"}
                </button>
              </div>
            ) : (
              <form onSubmit={sendText} className="rounded-2xl bg-[var(--pp-grey)] p-3">
                <input
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder="Ask Uzyra anything…"
                  className="w-full border-0 bg-transparent px-3 py-3 text-[18px] text-[var(--pp-ink)] outline-none placeholder:text-[var(--pp-muted)]"
                />
                <div className="flex flex-wrap items-center gap-2 border-t border-[var(--pp-line)] pt-3">
                  <button
                    type="button"
                    onClick={toggleMute}
                    disabled={!readyForSpeech}
                    className="rita-btn rita-btn-secondary rita-btn-sm gap-1.5 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {muted ? <MicOff size={16} /> : <Mic size={16} />}
                    {muted ? "Unmute" : "Mute"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void tray.openTray()}
                    className="rita-btn rita-btn-secondary rita-btn-sm gap-1.5"
                  >
                    <Layers size={16} /> My words ({tray.entries.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => void finishConversation()}
                    className="rita-btn rita-btn-secondary rita-btn-sm ml-auto gap-1.5 !text-[var(--pp-accent-text)]"
                  >
                    <PhoneOff size={16} /> End
                  </button>
                  <button
                    type="submit"
                    aria-label="Send"
                    disabled={!readyForSpeech}
                    className="rita-btn rita-btn-primary rita-btn-sm !w-10 !px-0 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Send size={16} />
                  </button>
                </div>
                {tray.latest && (
                  <p role="status" className="text-xs font-semibold text-[var(--pp-muted)]">
                    {tray.latest}
                  </p>
                )}
              </form>
            )}
          </div>
        </section>
      </div>

      {exercises && <ExerciseWindow run={lessonRun} />}

      {phrase && (
        <PhraseDialog
          phrase={phrase}
          onClose={closePhrase}
          onPlayingChange={phrasePlaying}
          onWord={(item) => tray.add([item], item.term)}
        />
      )}

      {lesson.result && !resultDismissed && (
        <LessonResultCard
          score={lesson.result.score}
          stars={lesson.result.stars}
          nextLessonId={lesson.session?.nextLessonId ?? null}
          onRetry={() => {
            setResultDismissed(false);
            void lesson.restart();
          }}
          onClose={() => setResultDismissed(true)}
        />
      )}

      <VoiceTimeOver
        open={timeOver}
        arabic={Boolean(studyLessonId) || languageRef.current !== "en"}
        onPlans={() => setTimeOver(false)}
        onDone={() => setTimeOver(false)}
      />
      <LearningTray tray={tray} />
    </main>
  );
}

import {
  endFreeTalk,
  FreeTalkError,
  releaseEarlierCalls,
  reserveFreeTalk,
  voiceControlUrl,
  type FreeTalkGrant,
} from "@/lib/free-talk.server";
import { voiceSnapshotFromReservation } from "@/lib/free-talk-time";
import { createFileRoute } from "@tanstack/react-router";
import {
  RITA_V3_MODELS,
  persistRitaV3Session,
  loadOwnedRitaConversation,
  loadTargetLanguage,
  recordRitaV3Event,
  requireRitaV3Access,
  ritaV3UserClient,
  updateRitaV3Session,
} from "@/lib/rita-v3.server";
import { cleanLanguage, normalizePersonality } from "@/lib/rita-voice.server";
import { classifyModalStartFailure } from "@/lib/rita-v3-diagnostics";
import {
  normalizeRitaDiagnosticTraceId,
  readModalTimingEvidence,
} from "@/lib/rita-v3-diagnostics-trace";
import { fetchPipecatStartWithDeadline as fetchStartWithDeadline } from "@/lib/rita-v3-startup";
import { getServerRuntimeSecret } from "@/lib/config.server";
import { loadVoiceLesson } from "@/lib/rita-curriculum.server";
import { withRefusalInfo } from "@/lib/rita-v3-start-refusal";

const DEFAULT_MODAL_START_URL =
  "https://abdalrhmanshahin391--ritajet-voice-start-session.modal.run";

export const Route = createFileRoute("/api/rita-v3/session/start")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          return await withRefusalInfo(await startSession(request));
        } catch (error) {
          console.error("Uzyra voice start failed before a response", {
            errorName: error instanceof Error ? error.name : "unknown",
          });
          return withRefusalInfo(
            Response.json(
              { ok: false, code: "voice_start_unavailable", message: "Could not start voice." },
              { status: 503 },
            ),
          );
        }
      },
    },
  },
});

async function startSession(request: Request): Promise<Response> {
  const access = await requireRitaV3Access(request);
  if (!access.ok) return access.response;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const personality = normalizePersonality(body.personality);
  const language = cleanLanguage(body.language);
  const dialect = String(body.dialect ?? "ar-JO").slice(0, 32) || "ar-JO";
  const requestedLessonId = typeof body.lessonId === "string" ? body.lessonId : "";
  const lessonPreview = body.preview === true;
  const lesson = requestedLessonId
    ? await loadVoiceLesson(
        access.auth.token,
        access.auth.userId,
        requestedLessonId,
        lessonPreview,
      ).catch((error) => {
        console.warn("Uzyra lesson could not be loaded", error);
        return null;
      })
    : null;
  if (requestedLessonId && !lesson) {
    return Response.json(
      { ok: false, code: "lesson_unavailable", message: "This lesson is not available." },
      { status: 404 },
    );
  }
  // An interactive study lesson: the guide is on the learner's screen, so the worker gets its
  // outline (headings, taught terms) and the goals, never the whole guide.
  const studyLessonId =
    !requestedLessonId && body.mode === "study_lesson" && typeof body.studyLessonId === "string"
      ? body.studyLessonId
      : "";
  const study = studyLessonId
    ? await (async () => {
        const [{ loadStudyLesson }, { studyVoiceBrief }] = await Promise.all([
          import("@/lib/study/study-lesson.server"),
          import("@/lib/study/study-voice-brief"),
        ]);
        const loaded = await loadStudyLesson(
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          ritaV3UserClient(access.auth.token) as any,
          access.auth.userId,
          studyLessonId,
          lessonPreview,
        );
        return loaded.ok ? studyVoiceBrief(loaded.data) : null;
      })().catch((error) => {
        console.warn("Uzyra study lesson could not be loaded", error);
        return null;
      })
    : null;
  if (studyLessonId && !study) {
    return Response.json(
      { ok: false, code: "lesson_unavailable", message: "This lesson is not available." },
      { status: 404 },
    );
  }
  // A lesson with exercises: the page's lesson engine sends the steps during the call, so the
  // worker gets the lesson's name and the engine flag instead of the spoken-lesson brief.
  const sampleTitle =
    body.sample === "to_be"
      ? "Sample: am / is / are"
      : body.sample === "property"
        ? "Sample: property"
        : "";
  const engineLesson =
    body.lessonEngine === true && (lesson || sampleTitle)
      ? {
          engine: true,
          id: lesson?.id ?? `sample:${String(body.sample)}`,
          title: lesson?.title ?? sampleTitle,
        }
      : null;
  // Only a server-loaded lesson counts as one. Client mode flags are not proof. Every mode takes
  // from the same voice budget; only free conversation also needs free talk switched on.
  const mode = study ? "study_lesson" : lesson ? "guided_lesson" : "free_conversation";
  const rawConversationId = String(body.conversationId ?? "").trim();
  const conversationId =
    mode === "free_conversation" && /^[0-9a-f-]{36}$/i.test(rawConversationId)
      ? rawConversationId
      : "";
  if (mode === "free_conversation" && rawConversationId && !conversationId) {
    return Response.json(
      { ok: false, code: "invalid_conversation", message: "Invalid conversation id." },
      { status: 400 },
    );
  }
  // The conversation's history and the language taught are read at the same time (each is a
  // database round trip before the voice worker can be asked for).
  const [savedConversation, target] = await Promise.all([
    conversationId
      ? loadOwnedRitaConversation({
          conversationId,
          userId: access.auth.userId,
          accessToken: access.auth.token,
        }).catch((error) => {
          console.warn("Uzyra conversation history could not be loaded", error);
          return null;
        })
      : null,
    // The language Uzyra teaches: the conversation's own, else the learner's active language.
    loadTargetLanguage({
      userId: access.auth.userId,
      accessToken: access.auth.token,
      conversationId: conversationId || null,
    }),
  ]);
  if (conversationId && !savedConversation) {
    return Response.json(
      {
        ok: false,
        code: "conversation_unavailable",
        message: "This conversation is not available.",
      },
      { status: 404 },
    );
  }
  if (target && !target.voiceEnabled) {
    return Response.json(
      {
        ok: false,
        code: "voice_not_available_for_language",
        message: `Uzyra's voice is not available for ${target.name} yet.`,
      },
      { status: 409 },
    );
  }
  const traceId = normalizeRitaDiagnosticTraceId(body.traceId);
  const modalUrl = (await getServerRuntimeSecret("MODAL_START_URL")) || DEFAULT_MODAL_START_URL;
  const modalToken = await getServerRuntimeSecret("MODAL_START_TOKEN");

  console.info("Uzyra v3 runtime configuration", {
    backend: "modal",
    hasModalUrl: Boolean(modalUrl),
    hasModalToken: Boolean(modalToken),
  });

  if (!modalToken) {
    return Response.json(
      {
        ok: false,
        code: "modal_not_configured",
        message: "Uzyra v3 needs MODAL_START_TOKEN in the Lovable server runtime.",
        models: RITA_V3_MODELS,
      },
      { status: 503 },
    );
  }

  // Read alongside the rest of the start: a board in the call takes Emith requests.
  const emithPending =
    mode === "free_conversation"
      ? import("@/lib/free-talk.server").then(({ emithForCall }) =>
          emithForCall(access.auth.userId),
        )
      : Promise.resolve(null);

  let sessionId: string;
  try {
    sessionId = await persistRitaV3Session({
      userId: access.auth.userId,
      accessToken: access.auth.token,
      personality,
      language,
      dialect,
      traceId,
      ...(conversationId ? { conversationId } : {}),
    });
  } catch (error) {
    console.error("Uzyra v3 session persistence failed", error);
    return Response.json(
      {
        ok: false,
        code: "session_storage_failed",
        message: "Uzyra session storage is not ready.",
      },
      { status: 503 },
    );
  }

  let freeTalk: FreeTalkGrant;
  // Every call takes from the learner's daily voice time: free conversation, lessons and books.
  try {
    const reserve = () =>
      reserveFreeTalk(access.auth.userId, sessionId, mode === "free_conversation");
    freeTalk = await reserve().catch(async (error) => {
      // An earlier call of this learner was never closed: the newest call wins. Release it
      // (its room stopped, its time counted) and try once more.
      if (!(error instanceof FreeTalkError && error.code === "free_talk_already_active"))
        throw error;
      const released = await releaseEarlierCalls(access.auth.userId).catch(() => false);
      console.info("Uzyra voice: an earlier call was still open", { traceId, released });
      if (!released) throw error;
      return reserve();
    });
  } catch (error) {
    const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
    await supabaseAdmin
      .from("rita_v3_sessions")
      .delete()
      .eq("id", sessionId)
      .eq("user_id", access.auth.userId);
    const code = error instanceof FreeTalkError ? error.code : "free_talk_unavailable";
    console.warn("Uzyra voice reservation refused", { traceId, code });
    return Response.json(
      { ok: false, code, message: "Could not reserve voice time." },
      { status: code === "free_talk_unavailable" ? 503 : 429 },
    );
  }
  const startedAt = performance.now();
  const emith = await emithPending.catch(() => null);
  const startBody = {
    appSessionId: sessionId,
    quotaProtocol: 1,
    freeTalk: { sessionId, controlUrl: voiceControlUrl() },
    traceId,
    personality,
    language,
    dialect,
    mode,
    userId: access.auth.userId,
    ...(target
      ? {
          targetLanguage: {
            code: target.code,
            name: target.name,
            speechCode: target.speechCode,
          },
        }
      : {}),
    ...(conversationId ? { conversationId } : {}),
    // The free conversation's grammar board: beside the chat ("side") or in a sheet from below.
    ...(mode === "free_conversation" && (body.board === "side" || body.board === "sheet")
      ? { board: body.board }
      : {}),
    // Emith requests left (month and bought): with none, Uzyra writes no boards in this call.
    ...(emith ? { emith } : {}),
    ...(savedConversation?.history?.length
      ? { conversationHistory: savedConversation.history }
      : {}),
    ...(engineLesson ? { lesson: engineLesson } : lesson ? { lesson } : {}),
    ...(study ? { study } : {}),
  };
  const diagnosticBase = {
    traceId,
    source: "lovable-server",
    backend: "modal",
  };
  const recordStartMetric = (name: string, valueMs?: number, metadata?: Record<string, unknown>) =>
    recordRitaV3Event({
      sessionId,
      userId: access.auth.userId,
      accessToken: access.auth.token,
      name,
      valueMs,
      metadata: { ...diagnosticBase, ...metadata },
    }).catch((error) => console.warn("Uzyra diagnostic metric failed", { name, error }));
  // Diagnostics are written alongside the start, never in front of it (each is a database round
  // trip); all of them have finished before the response goes back.
  const pendingMetrics: Promise<unknown>[] = [
    recordStartMetric("start_request_received"),
    recordStartMetric("start_upstream_requested"),
  ];
  const metricsWritten = () => Promise.all(pendingMetrics);
  try {
    const upstream = await fetchStartWithDeadline(
      fetch,
      modalUrl,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: modalToken, body: startBody }),
      },
      10_000,
    );
    console.info("Uzyra Modal start request", {
      elapsedMs: Math.round(performance.now() - startedAt),
      upstreamStatus: upstream.status,
    });
    const payload = (await upstream.json().catch(() => ({}))) as Record<string, unknown>;
    const upstreamElapsedMs = Math.round(performance.now() - startedAt);
    pendingMetrics.push(
      recordStartMetric("start_upstream_response", upstreamElapsedMs, {
        upstreamStatus: upstream.status,
      }),
    );
    if (!upstream.ok || !payload.dailyRoom || !payload.dailyToken) {
      const failure = classifyModalStartFailure(upstream.status, payload, upstream.headers);
      await endFreeTalk(access.auth.userId, sessionId).catch(() => undefined);
      await updateRitaV3Session(sessionId, access.auth.userId, access.auth.token, {
        status: "failed",
        error_code: failure.code,
        model_proof: {
          ...RITA_V3_MODELS,
          startDiagnostic: {
            code: failure.code,
            upstreamStatus: failure.upstreamStatus,
            requestId: failure.requestId,
          },
        },
      });
      await recordStartMetric("start_upstream_failed", upstreamElapsedMs, {
        code: failure.code,
        upstreamStatus: failure.upstreamStatus,
        requestId: failure.requestId,
      });
      await metricsWritten();
      return Response.json(
        {
          ok: false,
          ...failure,
          info: failure.message,
          detail: failure.message,
          fallbackUsed: false,
          models: RITA_V3_MODELS,
        },
        { status: upstream.status >= 400 ? upstream.status : 502 },
      );
    }
    if (payload.quotaProtocol !== 1 || payload.quotaEnforced !== true) {
      throw new FreeTalkError("free_talk_worker_not_enforcing");
    }
    const currentBudget = voiceSnapshotFromReservation(freeTalk);
    const modalTimings = readModalTimingEvidence(payload.diagnostics);
    // The session row and the last diagnostics are written together, not one after the other.
    await Promise.all([
      updateRitaV3Session(sessionId, access.auth.userId, access.auth.token, {
        status: "connected",
        provider_session_id: String(payload.sessionId ?? payload.id ?? ""),
        connected_at: new Date().toISOString(),
      }),
      recordStartMetric("start_credentials_ready", upstreamElapsedMs, {
        upstreamStatus: upstream.status,
        modalTimings,
      }),
      metricsWritten(),
    ]);
    return Response.json(
      {
        freeTalk: currentBudget,
        dailyRoom: payload.dailyRoom,
        dailyToken: payload.dailyToken,
        sessionId,
        providerSessionId: payload.sessionId ?? payload.id ?? null,
        traceId,
        conversationId: conversationId || null,
        models: RITA_V3_MODELS,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    await endFreeTalk(access.auth.userId, sessionId).catch(() => undefined);
    console.error("Uzyra Modal start request failed", {
      elapsedMs: Math.round(performance.now() - startedAt),
      errorName: error instanceof Error ? error.name : "unknown",
    });
    const timedOut = error instanceof DOMException && error.name === "AbortError";
    const protocolError =
      error instanceof FreeTalkError && error.code === "free_talk_worker_not_enforcing";
    const code = protocolError
      ? error.code
      : timedOut
        ? "modal_start_timeout"
        : "modal_network_error";
    const message = protocolError
      ? "The voice worker did not confirm voice time enforcement."
      : timedOut
        ? "Uzyra's voice worker did not respond in time. Check its deployment health and logs."
        : "The Uzyra website could not reach the Modal voice worker. Check its deployment and network status.";
    await updateRitaV3Session(sessionId, access.auth.userId, access.auth.token, {
      status: "failed",
      error_code: code,
      model_proof: {
        ...RITA_V3_MODELS,
        startDiagnostic: { code },
      },
    }).catch(() => undefined);
    await recordStartMetric("start_upstream_failed", Math.round(performance.now() - startedAt), {
      code,
      errorName: error instanceof Error ? error.name : "unknown",
    });
    await metricsWritten();
    return Response.json(
      {
        ok: false,
        code,
        message,
        info: message,
        detail: message,
        retryable: true,
        fallbackUsed: false,
        models: RITA_V3_MODELS,
      },
      { status: timedOut ? 504 : 502 },
    );
  }
}

import { getServerRuntimeSecret } from "@/lib/config.server";
import { voiceRpc } from "@/lib/free-talk.server";
import { EMITH_BOARD_REQUESTS } from "@/lib/groq-requests";
import { timingSafeEqual } from "node:crypto";

/** A board's name from the worker: the call's own words, once per board. */
const BOARD_REF = /^[A-Za-z0-9:_-]{8,120}$/;

/** Trusted worker lifecycle, shared endpoint; a learner JWT never authorizes this branch. */
export async function handleFreeTalkControl(request: Request): Promise<Response> {
  const expected = Buffer.from((await getServerRuntimeSecret("MODAL_START_TOKEN")) || "");
  const supplied = Buffer.from(
    (request.headers.get("authorization") ?? "").replace(/^Bearer /, ""),
  );
  if (
    !expected.length ||
    supplied.length !== expected.length ||
    !timingSafeEqual(supplied, expected)
  )
    return new Response("Unauthorized", { status: 401 });
  const body = await request.json().catch(() => null);
  if (
    !body ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(body.sessionId))
  )
    return new Response("Bad request", { status: 400 });
  try {
    const args = { p_session: body.sessionId };
    const reply = (data: object) =>
      Response.json({ quotaProtocol: 1, ...data }, { headers: { "Cache-Control": "no-store" } });
    if (body.action === "claim") return reply({ grant: await voiceRpc("free_talk_claim", args) });
    if (
      body.action === "bind" &&
      typeof body.callId === "string" &&
      body.callId.length > 0 &&
      body.callId.length < 200
    )
      return reply({ bound: await voiceRpc("free_talk_bind", { ...args, p_call: body.callId }) });
    if (body.action === "settle")
      return reply({ settled: await voiceRpc("free_talk_settle", args) });
    // A board written in a free conversation: its Emith requests, taken once (the worker names it).
    if (body.action === "board" && typeof body.ref === "string" && BOARD_REF.test(body.ref))
      return reply({
        board: await voiceRpc("emith_board_take", {
          ...args,
          p_ref: body.ref,
          p_amount: EMITH_BOARD_REQUESTS,
        }),
      });
    return new Response("Bad request", { status: 400 });
  } catch {
    return Response.json({ code: "free_talk_control_rejected" }, { status: 409 });
  }
}

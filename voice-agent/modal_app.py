"""Modal deployment for the Uzywa realtime voice worker.

A warm, memory-snapshotted container removes the multi-second cold start of the
Pipecat Cloud worker. The website calls `start_session`; it creates the Daily room,
spawns the bot in the background and returns the room credentials immediately, so the
learner joins the room while Uzywa is still connecting.

Deploy: `modal deploy voice-agent/modal_app.py` (from the repository root), or let
`.github/workflows/rita-modal-deploy.yml` do it when the code reaches main.
Every module in this folder is shipped automatically (see WORKER_MODULES).
Secret `ritajet-voice` must contain SONIOX_API_KEY, GROQ_API_KEY, CARTESIA_API_KEY,
DAILY_API_KEY and RITA_MODAL_TOKEN (shared with the website as MODAL_START_TOKEN).
"""

from __future__ import annotations

import asyncio
import hmac
import json
import os
import time
import uuid
from pathlib import Path
from typing import Any

import modal

from uzyra_voice import VOICE_ID as UZYRA_VOICE_ID

# Every top-level module in this folder ships to Modal, so a new file can never be
# forgotten. Only the deploy script itself stays behind.
_HERE = Path(__file__).resolve().parent
WORKER_MODULES = sorted(
    path.stem
    for path in _HERE.glob("*.py")
    if path.stem != "modal_app" and not path.stem.startswith("_")
)

APP_NAME = "ritajet-voice"
SECRET_NAME = "ritajet-voice"
ROOM_LIFETIME_SECS = 60 * 60
DAILY_API = "https://api.daily.co/v1"

image = (
    modal.Image.debian_slim(python_version="3.12")
    .pip_install(
        "pipecat-ai[cartesia,daily,groq,runner,silero,soniox]==0.0.105",
        "google-genai[aiohttp]==2.25.0",
        "python-dotenv>=1.1.0,<2",
        "fastapi[standard]",
    )
    # The deploy workflow sets RITA_GIT_SHA; the worker puts it in every turn record, so a
    # conversation can be tied to the exact build that handled it. Set before the local files so
    # the (slow) pip layer stays cached.
    .env({"RITA_GIT_SHA": os.environ.get("RITA_GIT_SHA", "")})
    .add_local_python_source(*WORKER_MODULES)
)

app = modal.App(APP_NAME, image=image)
secrets = [modal.Secret.from_name(SECRET_NAME)]


@app.cls(
    secrets=secrets,
    # The measured warm Cartesia path was ~30 ms faster in EU than US East,
    # and Uzywa's Soniox endpoint is EU as well. Broad EU keeps the lower 1.15x
    # regional multiplier and a larger capacity pool than a narrow region.
    region="eu",
    min_containers=1,
    scaledown_window=300,
    timeout=ROOM_LIFETIME_SECS + 300,
    enable_memory_snapshot=True,
)
@modal.concurrent(max_inputs=6)
class RitaWorker:
    @modal.enter(snap=True)
    def preload(self) -> None:
        """Runs once before the snapshot: heavy imports and model files, no sockets."""
        from pipecat.audio.turn.smart_turn.local_smart_turn_v3 import LocalSmartTurnAnalyzerV3
        from pipecat.audio.vad.silero import SileroVADAnalyzer

        import bot  # noqa: F401  (imports pipecat, google-genai and every provider module)

        SileroVADAnalyzer()
        LocalSmartTurnAnalyzerV3()

    @modal.method()
    async def run_session(
        self, room_url: str, token: str, session_id: str, body: dict[str, Any]
    ) -> None:
        import bot

        await bot.run_bot(room_url=room_url, token=token, session_id=session_id, body=body)


@app.function(secrets=secrets, min_containers=1, scaledown_window=300)
async def diagnose_gemini_auth() -> dict[str, Any]:
    """Run a bounded, private Gemini credential check from the deployed Modal environment."""

    from rita_gemini_auth import run_gemini_auth_probe

    api_key = os.environ.get("GOOGLE_API_KEY", "").strip()
    if not api_key:
        return {"outcome": "secret_missing"}
    result = await run_gemini_auth_probe(api_key)
    return result.public_dict()


@app.function(secrets=secrets, timeout=90)
async def diagnose_gemini_latency() -> dict[str, Any]:
    """Compare bounded SDK and REST first-audio timing without user content or secrets."""

    from rita_gemini_auth import run_gemini_latency_probe

    api_key = os.environ.get("GOOGLE_API_KEY", "").strip()
    if not api_key:
        return {"outcome": "secret_missing"}
    result = await run_gemini_latency_probe(api_key)
    return result.public_dict()


@app.function(secrets=secrets, timeout=300, region="eu")
async def diagnose_content_probe() -> dict[str, Any]:
    """Ask the production LLM the fixed content corpus using Modal's private secret."""

    from rita_content_probe import run_probe

    return await run_probe()


@app.function(secrets=secrets, timeout=600, region="eu")
async def diagnose_talk_probe(runs: int = 2) -> dict[str, Any]:
    """Hold the fixed free conversations with the production LLM using Modal's private secret."""

    from rita_talk_probe import run_probe

    return await run_probe(runs)


@app.function(secrets=secrets, timeout=3600, region="eu")
async def diagnose_talk_eval(
    model: str = "",
    effort: str = "",
    split: str = "dev",
    runs: int = 1,
    reference: dict[str, Any] | None = None,
    history: str = "reference",
    judge: str = "",
) -> dict[str, Any]:
    """Grade the free conversations on Jordanian learners' questions, or on another app's chat
    (`reference`, the JSON itself), text only, no voice."""

    from rita_talk_eval import run_eval

    return await run_eval(model, effort, split, runs, reference, history, judge)


@app.function(secrets=secrets, timeout=300, region="eu")
async def diagnose_study_helpers(cases: list[dict[str, Any]]) -> dict[str, Any]:
    """Ask Groq the lesson wheel's quick helpers with the site's own requests (study_helpers_probe)."""

    from study_helpers_probe import run

    return await run(cases)


@app.function(secrets=secrets, timeout=300)
async def make_voice_lines(only: str = "") -> dict[str, Any]:
    """Record the study circle's short lines with Uzywa's call voice (see uzyra_voice_lines)."""

    from uzyra_voice_lines import render_lines

    api_key = os.environ.get("CARTESIA_API_KEY", "").strip()
    if not api_key:
        return {"files": {}, "problems": ["secret_missing"]}
    return await render_lines(api_key, only)


@app.function(secrets=secrets, timeout=45)
async def diagnose_cartesia_tts() -> dict[str, Any]:
    """Privately verify Uzywa's voice produces Arabic and German PCM; never return audio or secrets."""
    import aiohttp

    api_key = os.environ.get("CARTESIA_API_KEY", "").strip()
    if not api_key:
        return {"outcome": "secret_missing"}

    requests = (
        ("ar", "يسعدني أساعدك."),
        ("de", "Guten Morgen, wie geht es dir?"),
    )
    results: list[dict[str, Any]] = []
    headers = {
        "Cartesia-Version": "2026-08-14",
        "X-API-Key": api_key,
        "Content-Type": "application/json",
    }
    async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=20)) as http:
        for language, transcript in requests:
            started_at = time.perf_counter()
            async with http.post(
                "https://api.cartesia.ai/tts/bytes",
                headers=headers,
                json={
                    "model_id": "sonic-3.6",
                    "transcript": transcript,
                    "voice": UZYRA_VOICE_ID,
                    "output_format": {
                        "container": "raw",
                        "encoding": "pcm_s16le",
                        "sample_rate": 24000,
                    },
                    "generation_config": {"speed": 1, "volume": 1},
                    "language": language,
                },
            ) as response:
                audio = await response.read()
                results.append(
                    {
                        "language": language,
                        "http_status": response.status,
                        # This endpoint buffers the entire body. It is deliberately
                        # not labelled TTFA because it cannot measure first audio.
                        "full_response_ms": round(
                            (time.perf_counter() - started_at) * 1000, 2
                        ),
                        "pcm_bytes": len(audio) if response.status < 400 else 0,
                    }
                )
    return {
        "outcome": "ok" if all(item["http_status"] == 200 and item["pcm_bytes"] > 0 for item in results) else "failed",
        "model": "sonic-3.6",
        "voice_id": UZYRA_VOICE_ID,
        "results": results,
    }


async def _run_cartesia_ws_benchmark() -> dict[str, Any]:
    """Run the privacy-safe WebSocket matrix with the existing Modal secret."""

    from rita_cartesia_benchmark import run_cartesia_ws_benchmark

    api_key = os.environ.get("CARTESIA_API_KEY", "").strip()
    if not api_key:
        return {"outcome": "secret_missing"}
    return await run_cartesia_ws_benchmark(api_key)


@app.function(secrets=secrets, timeout=180, region="eu")
async def benchmark_cartesia_eu() -> dict[str, Any]:
    """Measure Cartesia over one warm socket from Modal's broad EU region."""

    return await _run_cartesia_ws_benchmark()


@app.function(secrets=secrets, timeout=180, region="us-east")
async def benchmark_cartesia_us_east() -> dict[str, Any]:
    """Measure Cartesia over one warm socket from Modal US East."""

    return await _run_cartesia_ws_benchmark()


@app.function(secrets=secrets, timeout=300, region="eu")
async def benchmark_cartesia_trim_safety_eu() -> dict[str, Any]:
    """Validate that trimming remains before Cartesia's first phoneme."""

    from rita_cartesia_benchmark import run_cartesia_trim_safety_benchmark

    api_key = os.environ.get("CARTESIA_API_KEY", "").strip()
    if not api_key:
        return {"outcome": "secret_missing"}
    return await run_cartesia_trim_safety_benchmark(api_key)


@app.function(secrets=secrets, timeout=120, region="eu")
async def benchmark_cartesia_trim_safety_batch(
    category: str, repetition: int
) -> dict[str, Any]:
    """Run one isolated safety batch to contain provider context stalls."""

    from rita_cartesia_benchmark import run_cartesia_trim_safety_batch

    api_key = os.environ.get("CARTESIA_API_KEY", "").strip()
    if not api_key:
        return {"outcome": "secret_missing"}
    return await run_cartesia_trim_safety_batch(
        api_key, category=category, repetition=repetition
    )


@app.function(secrets=secrets, timeout=300, region="eu")
async def validate_cartesia_trim_with_soniox(category: str) -> dict[str, Any]:
    """Compare synthetic raw/trimmed speech through Soniox without exposing text."""

    from rita_cartesia_benchmark import run_cartesia_trim_safety_batch

    cartesia_api_key = os.environ.get("CARTESIA_API_KEY", "").strip()
    soniox_api_key = os.environ.get("SONIOX_API_KEY", "").strip()
    if not cartesia_api_key or not soniox_api_key:
        return {"outcome": "secret_missing"}
    result = await run_cartesia_trim_safety_batch(
        cartesia_api_key,
        category=category,
        repetition=0,
        soniox_api_key=soniox_api_key,
    )
    # The per-sample objects are intentionally withheld from CLI output. Only
    # aggregate equivalence and byte-safety counters leave the container.
    return {
        "category": category,
        "successful_samples": result.get("successful_samples"),
        "failed_samples": result.get("failed_samples"),
        "error_types": result.get("error_types", {}),
        "soniox_validation": result.get("soniox_validation", {}),
    }


@app.function(secrets=secrets, timeout=45)
async def diagnose_cartesia_worker_import() -> dict[str, Any]:
    """Verify the production Pipecat Cartesia adapter can be constructed without a call."""
    from rita_cartesia_tts import RitaCartesiaTTSService

    service = RitaCartesiaTTSService(
        api_key=os.environ.get("CARTESIA_API_KEY", ""),
        voice_id=UZYRA_VOICE_ID,
    )
    return {
        "outcome": "ok",
        "service": type(service).__name__,
        "model": service.MODEL,
        "sample_rate": service.SAMPLE_RATE,
        "aggregation": "token",
    }


@app.local_entrypoint()
def latency_probe() -> None:
    """Run one paid, four-request diagnostic and print only its safe timing result."""

    print(json.dumps(diagnose_gemini_latency.remote(), ensure_ascii=False, indent=2))


@app.local_entrypoint()
def content_probe() -> None:
    """Run the content corpus in Modal and fail the command when any case fails."""

    from rita_content_probe import print_result

    failed = print_result(diagnose_content_probe.remote())
    if failed:
        raise SystemExit(min(failed, 125))


@app.local_entrypoint()
def talk_probe(runs: int = 2) -> None:
    """Play the free conversations in Modal and fail the command when any reply is too long."""

    from rita_talk_probe import print_result

    failed = print_result(diagnose_talk_probe.remote(runs))
    if failed:
        raise SystemExit(min(failed, 125))


@app.local_entrypoint()
def talk_eval(
    model: str = "",
    effort: str = "",
    split: str = "dev",
    runs: int = 1,
    reference: str = "",
    history: str = "reference",
    judge: str = "",
    out: str = "",
    report: str = "",
) -> None:
    """Play the learners' conversations (or a reference chat from evals/references) with any Groq
    model; print every reply, keep the JSON, write a readable report."""

    from rita_eval_report import report as render
    from rita_talk_eval import print_eval

    ref = None
    if reference:
        from rita_eval_reference import load_reference

        ref = load_reference(reference)
    result = diagnose_talk_eval.remote(model, effort, split, runs, ref, history, judge)
    if out:
        Path(out).write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
    if report and result.get("outcome") == "ok":
        Path(report).write_text(render(result), encoding="utf-8")
    print_eval(result)
    if result.get("outcome") != "ok":
        raise SystemExit(1)


@app.local_entrypoint()
def study_helpers(cases: str = "../study-helpers-cases.json", report: str = "") -> None:
    """Send the site's quick-helper requests once each and print every answer with its cost."""

    from study_helpers_probe import report as render

    result = diagnose_study_helpers.remote(json.loads(Path(cases).read_text(encoding="utf-8")))
    text = render(result)
    if report:
        Path(report).write_text(text, encoding="utf-8")
    print(text)
    if result.get("outcome") != "ok":
        raise SystemExit(1)


@app.local_entrypoint()
def voice_lines(out: str = "../public/sounds/uzyra", only: str = "") -> None:
    """Write the study circle's lines into the site and fail when any is missing."""

    import base64

    from uzyra_voice_lines import line_files

    result = make_voice_lines.remote(only)
    folder = Path(out)
    folder.mkdir(parents=True, exist_ok=True)
    for name, data in sorted(result.get("files", {}).items()):
        (folder / name).write_bytes(base64.b64decode(data))
        print(f"{name}: {len(base64.b64decode(data))} bytes")
    missing = [name for name, _ in line_files(only) if name not in result.get("files", {})]
    for problem in result.get("problems", []):
        print("problem:", problem)
    if missing:
        raise SystemExit(f"{len(missing)} lines missing: {', '.join(missing)}")


@app.local_entrypoint()
def cartesia_probe() -> None:
    """Run two tiny private Cartesia checks and print only their safe summary."""

    print(json.dumps(diagnose_cartesia_tts.remote(), ensure_ascii=False, indent=2))


@app.local_entrypoint()
def cartesia_worker_import_probe() -> None:
    """Print a safe construction check for the production TTS adapter."""

    print(json.dumps(diagnose_cartesia_worker_import.remote(), ensure_ascii=False, indent=2))


@app.local_entrypoint()
def cartesia_ws_benchmark() -> None:
    """Compare the same bounded warm-WebSocket matrix in EU and US East."""

    results = {
        "eu": benchmark_cartesia_eu.remote(),
        "us_east": benchmark_cartesia_us_east.remote(),
    }
    print(json.dumps(results, ensure_ascii=False, indent=2))


@app.local_entrypoint()
def cartesia_trim_safety_benchmark() -> None:
    """Run the bounded private onset-safety corpus in Modal EU."""

    from concurrent.futures import ThreadPoolExecutor

    from rita_cartesia_benchmark import summarize_trim_safety

    jobs = [
        (category, repetition)
        for repetition in range(2)
        for category in ("ar", "de", "en", "mixed")
    ]
    # Keep provider load conservative. The four-way run produced intermittent
    # context errors that were unrelated to the trim detector.
    with ThreadPoolExecutor(max_workers=1) as executor:
        batches = list(
            executor.map(
                lambda job: benchmark_cartesia_trim_safety_batch.remote(*job),
                jobs,
            )
        )
    samples = [sample for batch in batches for sample in batch.get("samples", [])]
    successful = [sample for sample in samples if "error_type" not in sample]
    summary = summarize_trim_safety(successful)
    if len(successful) != len(samples):
        # A passing subset must never authorize production trimming when any
        # requested language could not be validated.
        summary["safe_to_enable"] = False
        summary["selected_preroll_ms"] = None
    result = {
        "outcome": "ok" if len(successful) == len(samples) else "partial",
        "successful_samples": len(successful),
        "failed_samples": len(samples) - len(successful),
        "summary": summary,
        "batches": [
            {
                "category": batch.get("category"),
                "repetition": batch.get("repetition"),
                "successful_samples": batch.get("successful_samples"),
                "failed_samples": batch.get("failed_samples"),
                "error_types": batch.get("error_types", {}),
            }
            for batch in batches
        ],
    }
    print(json.dumps(result, ensure_ascii=False, indent=2))


@app.local_entrypoint()
def cartesia_trim_batch_probe(category: str = "ar", repetition: int = 0) -> None:
    """Print one language batch while diagnosing a provider capability gap."""

    batch = benchmark_cartesia_trim_safety_batch.remote(category, repetition)
    public = {
        "category": batch.get("category"),
        "repetition": batch.get("repetition"),
        "successful_samples": batch.get("successful_samples"),
        "failed_samples": batch.get("failed_samples"),
        "error_types": batch.get("error_types", {}),
    }
    print(json.dumps(public, ensure_ascii=False, indent=2))


@app.local_entrypoint()
def cartesia_trim_soniox_validation() -> None:
    """Validate the shortlisted detector against Soniox in four languages."""

    results = {
        category: validate_cartesia_trim_with_soniox.remote(category)
        for category in ("ar", "de", "en", "mixed")
    }
    totals = {
        "samples": sum(
            item.get("soniox_validation", {}).get("samples", 0)
            for item in results.values()
        ),
        "raw_has_text": sum(
            item.get("soniox_validation", {}).get("raw_has_text", 0)
            for item in results.values()
        ),
        "trimmed_has_text": sum(
            item.get("soniox_validation", {}).get("trimmed_has_text", 0)
            for item in results.values()
        ),
        "first_token_equal": sum(
            item.get("soniox_validation", {}).get("first_token_equal", 0)
            for item in results.values()
        ),
        "full_text_equal": sum(
            item.get("soniox_validation", {}).get("full_text_equal", 0)
            for item in results.values()
        ),
        "exact_suffix": sum(
            item.get("soniox_validation", {}).get("exact_suffix", 0)
            for item in results.values()
        ),
    }
    totals["safe_to_canary"] = bool(totals["samples"]) and all(
        totals[key] == totals["samples"]
        for key in ("raw_has_text", "trimmed_has_text", "first_token_equal", "exact_suffix")
    )
    print(json.dumps({"totals": totals, "categories": results}, ensure_ascii=False, indent=2))


async def _daily_post(session, path: str, payload: dict[str, Any]) -> dict[str, Any]:
    api_key = os.environ["DAILY_API_KEY"].strip()
    async with session.post(
        f"{DAILY_API}{path}",
        json=payload,
        headers={"Authorization": f"Bearer {api_key}"},
    ) as response:
        data = await response.json()
        if response.status >= 400:
            raise RuntimeError(f"Daily {path} failed with HTTP {response.status}")
        return data


async def _create_session(body: dict[str, Any]) -> dict[str, Any]:
    """Create one production-equivalent Daily room and start the deployed worker."""
    import aiohttp

    session_id = str(body.get("appSessionId") or uuid.uuid4())
    trace_id = str(body.get("traceId") or "")[:64]
    from free_talk_guard import control, deadline_seconds
    quota = None
    if body.get("freeTalk"):
        source = body["freeTalk"]
        claimed = await control(source,"claim")
        quota = {**claimed["grant"],"controlUrl":source["controlUrl"]}
        deadline_seconds(quota)
        body = {**body,"freeTalk":quota}
    elif body.get("mode") == "free_conversation" and not body.get("quotaExempt"):
        raise RuntimeError("free_talk_lease_required")
    expires = int(__import__("datetime").datetime.fromisoformat(quota["deadline"].replace("Z","+00:00")).timestamp()) if quota else int(time.time()) + ROOM_LIFETIME_SECS
    started_at = time.perf_counter()

    call = None
    try:
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=8)) as http:
            room_started_at = time.perf_counter()
            room = await _daily_post(
                http,
                "/rooms",
                {
                    **({"name":quota["roomName"]} if quota else {}),
                    "privacy": "private",
                    "properties": {"exp": expires, "eject_at_room_exp": True, "max_participants": 2},
                },
            )
            room_ms = round((time.perf_counter() - room_started_at) * 1000, 2)
            # The learner's and the bot's tokens are independent: both are asked for at once.
            async def timed_token(is_owner: bool) -> tuple[dict[str, Any], float]:
                token_started_at = time.perf_counter()
                token = await _daily_post(
                    http,
                    "/meeting-tokens",
                    {"properties": {"room_name": room["name"], "exp": expires, "eject_at_token_exp": True, "is_owner": is_owner}},
                )
                return token, round((time.perf_counter() - token_started_at) * 1000, 2)

            (learner, learner_token_ms), (bot_token, bot_token_ms) = await asyncio.gather(
                timed_token(False), timed_token(True)
            )

        spawn_started_at = time.perf_counter()
        call = await RitaWorker().run_session.spawn.aio(
            room["url"], bot_token["token"], session_id, body
        )
        if quota:
            bound = await control(quota,"bind",callId=call.object_id)
            if not bound.get("bound"):
                raise RuntimeError("free_talk_start_cancelled")
    except BaseException:
        if quota:
            # No refund unless both worker cancellation and provider ejection are confirmed.
            try:
                await _stop_quota_session({"roomName":quota["roomName"],"providerCallId":call.object_id if call else None})
                await control(quota,"settle")
            except Exception:
                pass
        raise
    spawn_ms = round((time.perf_counter() - spawn_started_at) * 1000, 2)
    return {
        "quotaProtocol": 1,
        "quotaEnforced": bool(quota),
        "dailyRoom": room["url"],
        "dailyToken": learner["token"],
        "sessionId": call.object_id,
        "diagnostics": {
            "traceId": trace_id or None,
            "dailyRoomMs": room_ms,
            "dailyLearnerTokenMs": learner_token_ms,
            "dailyBotTokenMs": bot_token_ms,
            "workerSpawnRequestMs": spawn_ms,
            "modalTotalMs": round((time.perf_counter() - started_at) * 1000, 2),
        },
    }


@app.function(secrets=secrets, timeout=30)
def quota_readiness() -> dict[str, Any]:
    """Private deployment attestation; no calls, provider requests or secret values."""
    import free_talk_guard

    return {
        "quotaProtocol": 1,
        "build": os.environ.get("RITA_GIT_SHA", ""),
        "configured": all(os.environ.get(name) for name in ("RITA_MODAL_TOKEN", "DAILY_API_KEY")),
        "controlUrl": free_talk_guard.control_url("https://ritajet.com/api/rita-v3/session/end"),
    }


@app.function(secrets=secrets, timeout=30)
async def prepare_voice_probe() -> dict[str, Any]:
    """Start the fixed synthetic canary through authenticated Modal RPC."""
    return await _create_session(
        {
            "appSessionId": str(uuid.uuid4()),
            "traceId": str(uuid.uuid4()),
            "language": "automatic",
            "dialect": "ar-JO",
            "mode": "free_conversation",
            "quotaExempt": True,
            "personality": "kind",
            "trimLeadingSilence": True,
        }
    )


@app.function(secrets=secrets, min_containers=1, scaledown_window=300)
@modal.fastapi_endpoint(method="POST", docs=False)
async def start_session(payload: dict[str, Any]):
    """Create a Daily room, start Uzywa in the background and return the learner's token."""
    from fastapi import HTTPException

    expected = os.environ.get("RITA_MODAL_TOKEN", "").strip()
    supplied = str(payload.get("token") or "").strip()
    if not expected or not hmac.compare_digest(expected, supplied):
        raise HTTPException(status_code=401, detail="unauthorized")

    body = payload.get("body") if isinstance(payload.get("body"), dict) else {}
    action = payload.get("action", "start")
    if action == "whiteboard-narration":
        from uzyra_voice_lines import narrate_board_step
        text, language = body.get("text"), body.get("language")
        if not isinstance(text, str) or not 1 <= len(text.strip()) <= 440 or language not in ("ar", "en"):
            raise HTTPException(status_code=400, detail="invalid_whiteboard_step")
        audio = await narrate_board_step(text, language)
        return {"quotaProtocol": 1, "audio": audio}
    if action == "stop":
        return await _stop_quota_session(body)
    if action == "capabilities":
        return {"quotaProtocol":1,"build":os.environ.get("RITA_GIT_SHA","")}
    body.pop("quotaExempt",None)
    if body.get("quotaProtocol") != 1:
        raise HTTPException(status_code=409,detail="voice_update_required")
    return await _create_session(body)


@app.function(secrets=secrets, timeout=240, region="eu")
@modal.fastapi_endpoint(method="POST", docs=False)
async def replay_turns(payload: dict[str, Any]):
    """Answer past learner turns with the current build (used to test a fix). Text only, no audio."""
    from fastapi import HTTPException

    expected = os.environ.get("RITA_MODAL_TOKEN", "").strip()
    supplied = str(payload.get("token") or "").strip()
    if not expected or not hmac.compare_digest(expected, supplied):
        raise HTTPException(status_code=401, detail="unauthorized")

    from rita_replay import run_replay

    return await run_replay(payload)



async def _stop_quota_session(body: dict[str, Any]):
    from free_talk_guard import delete_room
    call_id = body.get("providerCallId")
    # Removing the room blocks access even if the worker control plane is unavailable.
    await delete_room(str(body.get("roomName", "")))
    if call_id:
        await modal.FunctionCall.from_id(call_id).cancel.aio()
    return {"quotaProtocol":1,"stopped":True}

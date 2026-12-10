# Uzywa v3 diagnostic runbook

This runbook is for one bounded acceptance probe. It diagnoses speed and
reliability; it is not a human voice-quality evaluation.

## Evidence collected

The browser emits a content-free `traceId` before the start request. Lovable
stores start-request timing against the application session. Modal returns its
Daily provisioning and worker-spawn durations. The worker writes monotonic
milestones for Soniox, Smart Turn, Groq, Gemini PCM, and pipeline errors. The
browser stores its own transport and audio-level timestamps. Do not subtract
worker wall time from browser wall time: compare only durations within each
source, joined by trace ID.

`first_remote_audio_level` is an audio-level proxy, not proof a person heard a
speaker. `tts_first_non_silent_pcm` proves only that Gemini emitted non-silent
PCM to the worker. The synthetic probe records received Daily PCM and is also
not an iPad hearing test.

## One-run procedure

1. Confirm the deployment is Modal, its secrets are present, and no legacy
   fallback is enabled.
2. Run worker/frontend tests and build. Do not deploy if any fails.
3. Run `Uzywa v3 short voice probe` once. If `RITA_PROBE_START_URL` and
   `RITA_PROBE_START_TOKEN` repository secrets exist, it tests Modal; otherwise
   it explicitly reports `start_backend: pipecat` and is not evidence for Modal.
4. Review `metrics.json`, captured response audio, application-session events,
   and worker logs using the same trace ID. Pipecat agent logs can also be
   filtered by session ID when that backend is used.
5. Perform one human device check only after the synthetic run is clean:
   Arabic with `Guten Morgen`, an explicit German switch, one general question,
   then interrupt Uzywa during speech.

## Diagnosis rules

- Slow `start_upstream_response` with slow Modal `daily*Ms`: Daily provisioning.
- Fast credentials but slow `bot_ready`/worker startup: Modal container or
  worker initialization. Since Dec 2026 `bot_ready` is held until the whole
  pipeline has started (Soniox's socket is open) and 0.25 s of the learner's
  microphone audio has reached the worker (`voice-agent/rita_ready_gate.py`,
  counted by `rita_listen_gate.py`, which drops that audio until the gate
  opens; at most 10 s); the worker logs `bot_ready_released` with `waited_ms`,
  and a warning naming what was still missing when the wait ran out. The page
  turns the microphone on at transport connect, so a long wait here means its
  audio is slow to reach Daily (permission, device, network). In a free
  conversation the worker then marks `greeting_queued` and speaks the welcome.
- Slow `stt_first_final`: Soniox/STT or user-network input.
- Slow `turn_committed` after STT final: VAD/Smart Turn policy. Since Dec 2026
  a turn whose words stop mid-sentence ("People are free to.", "um") waits up to
  3.5 s (`stop=patience`), any other turn Smart Turn hears as unfinished waits
  1.5 s (`stop=net`), and the learner's own rhythm in the call can add up to
  1.5 s (`extra_ms`). The turn ledger also carries `end` (hanging, thinking or
  open), `eot` (Smart Turn's "done" probability, 0–100), `waited` (the
  free-talk model answered `[[WAIT]]`: the line read cut off, Uzywa stayed
  quiet), `continued` (the learner went on before her answer was heard) and
  `repeated` (they said the same line again because no answer came: the line
  is kept once and the learned extra wait shrinks). Stretched thinking sounds
  («آآ», "hmmm") count as thinking. A question or a greeting is never sent
  with the "may be unfinished" note, and if the model still answers it with
  `[[WAIT]]` it is asked once more at once (log: "Uzywa answers a finished
  line she had waited on").
  A complaint that she is "too slow" with `stop=patience` points at the word
  lists in `voice-agent/rita_completeness.py`; "she cut me off" with
  `stop=smart` or `stop=period` points at Smart Turn or the period wait.
  `RITA_TURN_PATIENCE=off` restores the old 1.5 s behaviour on the next worker
  start; `RITA_PATIENCE_SECS`, `RITA_THINKING_HOLD_SECS` and
  `RITA_WAIT_HELP_SECS` tune the waits.
- Slow `llm_first_answer_text`: Groq/context generation.
- Slow `tts_first_bytes` or `tts_first_non_silent_pcm`: Gemini TTS.
- Fast worker PCM but slow browser audio-level event: Daily/WebRTC/browser
  playback path.
- Any `provider_error` is classified by provider name and exception type only;
  no transcript or secret belongs in the log.

## Guardrails

The probe has no retry, requires all four scripted turns and a real barge-in,
and stops on an empty/late audio response. Keep it to one run during a
diagnostic round. It must never publish provider keys, raw tokens, transcripts,
or user audio outside the short-lived CI artifact.

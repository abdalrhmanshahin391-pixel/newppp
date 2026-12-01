import test from "node:test";
import assert from "node:assert/strict";
import {
  voiceSecondsLeft,
  voiceSnapshotFromReservation,
  voiceTimeLabel,
  type VoiceTimeSnapshot,
} from "./free-talk-time.ts";
const snapshot: VoiceTimeSnapshot = {
  remainingSeconds: 600,
  unlimited: false,
  activeSessionId: null,
  activeDeadline: null,
  serverNow: "2026-11-18T00:00:00Z",
  enabled: true,
  limitSeconds: 600,
  period: "lifetime",
  resetsAt: null,
};
test("finite idle balance does not tick", () =>
  assert.equal(voiceSecondsLeft(snapshot, 900000), 600));
test("active balance counts monotonic elapsed time and never goes negative", () => {
  assert.equal(
    voiceSecondsLeft(
      { ...snapshot, activeSessionId: "session", activeDeadline: "2026-11-18T00:10:00Z" },
      2500,
    ),
    597,
  );
  assert.equal(
    voiceSecondsLeft(
      { ...snapshot, activeSessionId: "session", activeDeadline: "2026-11-18T00:10:00Z" },
      900000,
    ),
    0,
  );
});
test("only an explicit server admin flag displays unlimited", () => {
  assert.equal(voiceSecondsLeft({ ...snapshot, remainingSeconds: null }, 0), 0);
  assert.equal(voiceSecondsLeft({ ...snapshot, unlimited: true, remainingSeconds: null }, 0), null);
});
test("clock display preserves hours and zero", () => {
  assert.equal(voiceTimeLabel(36000), "10:00:00");
  assert.equal(voiceTimeLabel(0), "00:00:00");
  assert.equal(voiceTimeLabel(null), "∞");
});

test("an accepted reservation supplies the live countdown without reading the balance again", () => {
  const reserved = {
    ...snapshot,
    sessionId: "session",
    deadline: "2026-11-18T00:10:00Z",
    reservedSeconds: 600,
    availableSeconds: 600,
    roomName: "worker-only",
  };
  const current = voiceSnapshotFromReservation(reserved, Date.parse("2026-11-18T00:00:07Z"));
  assert.equal(current.activeSessionId, "session");
  assert.equal(current.activeDeadline, reserved.deadline);
  assert.equal(current.availableSeconds, 0);
  assert.equal(voiceSecondsLeft(current, 2000), 591);
  assert.equal("roomName" in current, false);
  const unlimited = voiceSnapshotFromReservation({
    ...reserved,
    unlimited: true,
    availableSeconds: null,
  });
  assert.equal(voiceSecondsLeft(unlimited, 0), null);
});

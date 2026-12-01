import assert from "node:assert/strict";
import test from "node:test";
import { STALE_START_MS, releaseOpenCalls, type OpenCall } from "./free-talk-release.ts";

const NOW = Date.parse("2026-12-01T12:00:00Z");
const ago = (ms: number) => new Date(NOW - ms).toISOString();

function steps(calls: OpenCall[], failEnd: string[] = []) {
  const log: string[] = [];
  return {
    log,
    steps: {
      openCalls: async () => calls,
      end: async (id: string) => {
        log.push(`end ${id}`);
        if (failEnd.includes(id)) throw new Error("free_talk_stop_unconfirmed");
      },
      settle: async (id: string) => {
        log.push(`settle ${id}`);
      },
    },
  };
}

test("nothing open: the new call goes ahead", async () => {
  const { steps: s, log } = steps([]);
  assert.equal(await releaseOpenCalls(s, NOW), true);
  assert.deepEqual(log, []);
});

test("a call left open (tab closed, iPad asleep) is stopped and counted", async () => {
  const { steps: s, log } = steps([
    { id: "a", state: "active", createdAt: ago(20 * 60_000), activeAt: ago(19 * 60_000) },
    { id: "b", state: "closing", createdAt: ago(40 * 60_000), activeAt: ago(39 * 60_000) },
  ]);
  assert.equal(await releaseOpenCalls(s, NOW), true);
  assert.deepEqual(log, ["end a", "end b"]);
});

test("a start that never got its room is closed once it is stale, with nothing charged", async () => {
  const { steps: s, log } = steps([
    { id: "c", state: "claimed", createdAt: ago(STALE_START_MS + 1), activeAt: null },
  ]);
  assert.equal(await releaseOpenCalls(s, NOW), true);
  assert.deepEqual(log, ["end c", "settle c"]);
});

test("a start still in progress elsewhere is not closed under it", async () => {
  const { steps: s, log } = steps([
    { id: "d", state: "claimed", createdAt: ago(20_000), activeAt: null },
  ]);
  assert.equal(await releaseOpenCalls(s, NOW), false);
  assert.deepEqual(log, ["end d"]);
});

test("a reserved call is closed by end itself", async () => {
  const { steps: s, log } = steps([
    { id: "e", state: "reserved", createdAt: ago(5_000), activeAt: null },
  ]);
  assert.equal(await releaseOpenCalls(s, NOW), true);
  assert.deepEqual(log, ["end e"]);
});

test("a room that cannot be confirmed stopped keeps its hold; the others are still released", async () => {
  const { steps: s, log } = steps(
    [
      { id: "f", state: "active", createdAt: ago(60_000), activeAt: ago(50_000) },
      { id: "g", state: "active", createdAt: ago(90_000), activeAt: ago(80_000) },
    ],
    ["f"],
  );
  assert.equal(await releaseOpenCalls(s, NOW), false);
  assert.deepEqual(log, ["end f", "end g"]);
});

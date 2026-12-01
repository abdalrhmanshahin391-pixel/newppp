// A new call releases the learner's earlier calls that were never closed (Dec 2026). The database
// allows one open call per learner (free_talk_reserve refuses with free_talk_already_active). A
// call whose tab was closed, whose iPad slept or whose network dropped can stay open until its
// deadline: an hour for an admin. The newest call wins: the earlier ones are closed the safe way
// (their voice room stopped, then their time counted), and the start is tried once more.
// Pure, with its database steps passed in, so every case is tested (free-talk-release.test.ts).

/** A start still being set up has this long to bind its room before it counts as abandoned. */
export const STALE_START_MS = 2 * 60_000;

export type OpenCall = { id: string; state: string; createdAt: string; activeAt: string | null };

export type ReleaseSteps = {
  /** The learner's calls that are not closed. */
  openCalls: () => Promise<OpenCall[]>;
  /** Close one the trusted way (endFreeTalk): stops its room if it has one; throws if unconfirmed. */
  end: (id: string) => Promise<unknown>;
  /** Count and close one that never had a room (free_talk_settle: nothing is charged). */
  settle: (id: string) => Promise<unknown>;
};

/** True when every earlier call is closed or released, false when one could not be stopped. */
export async function releaseOpenCalls(steps: ReleaseSteps, now = Date.now()): Promise<boolean> {
  const calls = await steps.openCalls();
  let released = true;
  for (const call of calls) {
    try {
      await steps.end(call.id);
    } catch {
      released = false; // its room could not be confirmed stopped: it keeps its hold
      continue;
    }
    // Never bound to a room: endFreeTalk leaves it for its own start to clean up. Past the
    // stale time that start is gone, so it is closed here (with nothing charged).
    const age = now - Date.parse(call.createdAt);
    if (!call.activeAt && call.state !== "reserved" && age >= STALE_START_MS) {
      try {
        await steps.settle(call.id);
      } catch {
        released = false;
      }
    } else if (!call.activeAt && call.state !== "reserved") {
      released = false; // a start still in progress elsewhere: try again in a moment
    }
  }
  return released;
}

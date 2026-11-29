import assert from "node:assert/strict";
import test from "node:test";
import { toast as sonner } from "sonner";
import { toast, toasterReady } from "./toast.ts";

const shown = () => sonner.getHistory().map((t) => ("title" in t ? t.title : undefined));
const settle = () => new Promise((done) => setTimeout(done, 20));

test("toasts made before the toaster is on the page wait, then show in order", async () => {
  const id = toast.error("first");
  toast("second", { description: "kept" });
  toast.success("third");
  assert.equal(typeof id, "string", "the id comes back straight away");
  await settle();
  assert.deepEqual(shown(), [], "nothing is shown before the toaster listens");

  const leave = toasterReady();
  await settle();
  assert.deepEqual(shown(), ["first", "second", "third"]);
  const second = sonner.getHistory()[1] as { description?: unknown; type?: unknown };
  assert.equal(second.description, "kept", "options are passed on");
  assert.equal((sonner.getHistory()[0] as { type?: unknown }).type, "error");

  // Once it is ready, a toast goes straight through.
  toast.info("fourth", { id: "mine" });
  assert.equal(shown().at(-1), "fourth");
  assert.equal(sonner.getHistory().at(-1)?.id, "mine", "a given id is kept");

  // If the toaster leaves the page, toasts wait again.
  leave();
  toast.warning("fifth");
  await settle();
  assert.equal(shown().at(-1), "fourth");
  toasterReady();
  await settle();
  assert.equal(shown().at(-1), "fifth");
});

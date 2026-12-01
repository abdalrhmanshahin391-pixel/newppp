import assert from "node:assert/strict";
import test from "node:test";

import {
  getServerRuntimeSecret,
  readServerRuntimeSecret,
  resolveServerRuntimeValue,
  withServerRuntimeBindings,
} from "./config.server.ts";

test("server runtime values prefer process.env when it is available", () => {
  assert.equal(
    resolveServerRuntimeValue(
      "MODAL_START_TOKEN",
      { MODAL_START_TOKEN: " process-token " },
      { MODAL_START_TOKEN: "binding-token" },
    ),
    "process-token",
  );
});

test("server runtime values fall back to Cloudflare bindings", () => {
  assert.equal(
    resolveServerRuntimeValue("MODAL_START_TOKEN", {}, { MODAL_START_TOKEN: " binding-token " }),
    "binding-token",
  );
});

test("server runtime values never stringify non-string bindings", () => {
  assert.equal(resolveServerRuntimeValue("MODAL_START_TOKEN", {}, { MODAL_START_TOKEN: {} }), "");
});


test("the server client can resolve a request-only service key", async () => {
  const name = "SUPABASE_SERVICE_ROLE_KEY";
  await withServerRuntimeBindings({ [name]: " fixture-service-key " }, async () => {
    await Promise.resolve();
    assert.ok(readServerRuntimeSecret(name) === "fixture-service-key");
    assert.ok((await getServerRuntimeSecret(name)) === "fixture-service-key");
  });
});

test("concurrent Worker requests cannot share a binding", async () => {
  const name = "TEST_REQUEST_ONLY_SECRET";
  let release;
  const wait = new Promise((resolve) => {
    release = resolve;
  });
  const first = withServerRuntimeBindings({ [name]: "first" }, async () => {
    await wait;
    assert.equal(readServerRuntimeSecret(name), "first");
  });
  await withServerRuntimeBindings({ [name]: "second" }, async () => {
    await Promise.resolve();
    assert.equal(readServerRuntimeSecret(name), "second");
    release();
  });
  await first;
  assert.equal(readServerRuntimeSecret(name), "");
});

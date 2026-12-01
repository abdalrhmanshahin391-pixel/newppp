import { AsyncLocalStorage } from "node:async_hooks";
import process from "node:process";

type RuntimeEnvironment = Record<string, unknown>;

export function resolveServerRuntimeValue(
  name: string,
  processEnvironment: NodeJS.ProcessEnv,
  runtimeEnvironment?: RuntimeEnvironment,
) {
  const processValue = processEnvironment[name]?.trim();
  if (processValue) return processValue;

  const runtimeValue = runtimeEnvironment?.[name];
  return typeof runtimeValue === "string" ? runtimeValue.trim() : "";
}

type RuntimeBindings = {
  request?: RuntimeEnvironment;
  platform?: RuntimeEnvironment;
};

const runtimeBindings = new AsyncLocalStorage<RuntimeBindings>();
let cloudflareRuntime: Promise<RuntimeEnvironment | undefined> | undefined;

function cloudflareBindings() {
  // Cache the runtime module lookup, not any individual secret value.
  cloudflareRuntime ??= import("cloudflare:workers")
    .then(({ env }) => env as RuntimeEnvironment)
    .catch(() => undefined); // Local Node does not provide this module.
  return cloudflareRuntime;
}

export async function withServerRuntimeBindings<T>(env: unknown, handler: () => T) {
  const request = env && typeof env === "object" ? (env as RuntimeEnvironment) : undefined;
  const platform = await cloudflareBindings();
  return runtimeBindings.run({ request, platform }, handler);
}

/** Synchronous lookup for lazy server clients initialized within a Worker request. */
export function readServerRuntimeSecret(name: string) {
  const bindings = runtimeBindings.getStore();
  return (
    resolveServerRuntimeValue(name, process.env, bindings?.request) ||
    resolveServerRuntimeValue(name, {}, bindings?.platform)
  );
}

export async function getServerRuntimeSecret(name: string) {
  const configured = readServerRuntimeSecret(name);
  if (configured || runtimeBindings.getStore()) return configured;
  // Server helpers also run outside the request entry point in scripts and tests.
  return resolveServerRuntimeValue(name, {}, await cloudflareBindings());
}

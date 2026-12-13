// Paddle.js in the browser: which environment the checkout opens in, loading the script once, and
// one event bus every checkout listens to. Only the public client tokens are here; API keys stay on
// the server (paddle.server.ts).
import type { PayEnv } from "@/lib/paddle-checkout";

export type { PayEnv };

const liveClientToken = import.meta.env.VITE_PAYMENTS_CLIENT_TOKEN as string | undefined;
const testClientToken = import.meta.env.VITE_PAYMENTS_TEST_CLIENT_TOKEN as string | undefined;
/** While the live account is still being reviewed every checkout runs in test mode. */
const forceTest = String(import.meta.env.VITE_PAYMENTS_FORCE_TEST ?? "") === "1";

export type PaddleEventCallback = (event: { name: string; data?: any }) => void;

declare global {
  interface Window {
    Paddle: any;
  }
}

/**
 * The environment every payment form opens in. Read from build-time settings, so the browser and
 * the server agree (the server's catalog sync uses the same answer).
 */
export function getPaddleEnvironment(): PayEnv {
  if (forceTest) return "sandbox";
  if (testClientToken && !liveClientToken?.startsWith("live_")) return "sandbox";
  return liveClientToken?.startsWith("live_") ? "live" : "sandbox";
}

function tokenFor(env: PayEnv): string | undefined {
  if (env === "sandbox")
    return testClientToken || (liveClientToken?.startsWith("test_") ? liveClientToken : undefined);
  return liveClientToken?.startsWith("live_") ? liveClientToken : undefined;
}

const SCRIPT_SRC = "https://cdn.paddle.com/paddle/v2/paddle.js";
let scriptPromise: Promise<void> | null = null;
let initializedEnv: PayEnv | null = null;
const listeners = new Set<PaddleEventCallback>();

function broadcast(event: any) {
  if (!event?.name) return;
  for (const listener of listeners) {
    try {
      listener(event);
    } catch (err) {
      console.error("Payment event listener failed:", err);
    }
  }
}

/** Listen to every Paddle.js event; returns the function that stops listening. */
export function onPaddleEvent(listener: PaddleEventCallback): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function loadScript(timeoutMs = 12_000): Promise<void> {
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<void>((resolve, reject) => {
    if (typeof window === "undefined") {
      reject(new Error("The payment form can only open in your browser."));
      return;
    }
    if (window.Paddle) {
      resolve();
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_SRC}"]`);
    const script = existing ?? document.createElement("script");
    const fail = (message: string) => {
      clearTimeout(timer);
      scriptPromise = null;
      reject(new Error(message));
    };
    const timer = setTimeout(
      () =>
        fail("The secure payment form took too long to load. Check your connection and try again."),
      timeoutMs,
    );
    script.addEventListener(
      "load",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
    script.addEventListener(
      "error",
      () =>
        fail(
          "The secure payment form could not load. Check your connection or any ad blocker and try again.",
        ),
      { once: true },
    );
    if (!existing) {
      script.src = SCRIPT_SRC;
      script.async = true;
      document.head.appendChild(script);
    }
  });
  return scriptPromise;
}

/** Loads Paddle.js and initializes it once for `env`. */
export async function initializePaddle(env: PayEnv): Promise<void> {
  const token = tokenFor(env);
  if (!token) throw new Error("Card payments are being set up. Please try again shortly.");
  await loadScript();
  if (initializedEnv === env) return;
  if (initializedEnv && initializedEnv !== env) {
    // Paddle.js cannot switch environments on one page.
    throw new Error("Please refresh the page to open the payment form.");
  }
  window.Paddle.Environment.set(env === "sandbox" ? "sandbox" : "production");
  window.Paddle.Initialize({ token, eventCallback: broadcast });
  initializedEnv = env;
}

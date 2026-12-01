
const liveClientToken = import.meta.env.VITE_PAYMENTS_CLIENT_TOKEN as string | undefined;
const testClientToken = import.meta.env.VITE_PAYMENTS_TEST_CLIENT_TOKEN as string | undefined;
/** While the live account is still being reviewed every checkout runs in test mode. */
const forceTest = String(import.meta.env.VITE_PAYMENTS_FORCE_TEST ?? "") === "1";

export type PayEnv = "sandbox" | "live";

export type PaddleEventCallback = (event: { name: string; data?: any }) => void;

declare global {
  interface Window {
    Paddle: any;
  }
}

/** The environment every payment form must open in. */
export function getPaddleEnvironment(): PayEnv {
  if (forceTest) return "sandbox";
  if (testClientToken && !liveClientToken?.startsWith("live_")) return "sandbox";
  return liveClientToken?.startsWith("live_") ? "live" : "sandbox";
}

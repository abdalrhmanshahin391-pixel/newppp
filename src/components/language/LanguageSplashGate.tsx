import { lazy, Suspense, useEffect, useSyncExternalStore } from "react";
import { getSplash, subscribeSplash } from "@/lib/language-splash";

const loadSplash = () => import("@/components/language/LanguageSplash");
const LanguageSplash = lazy(() => loadSplash().then((m) => ({ default: m.LanguageSplash })));

/**
 * The language-change splash (`LanguageSplash`) is not part of the first download of every page:
 * with its field and Uzywa's cube it was about 50 KB of the script every page waits for. This gate
 * watches the splash state and mounts the splash only while one is showing. Its code is fetched
 * quietly once the page has settled, so a change shows it at once; a change made before that
 * shows it as soon as it arrives.
 */
export function LanguageSplashGate() {
  const splash = useSyncExternalStore(subscribeSplash, getSplash, () => null);

  useEffect(() => {
    const idle = (
      window as unknown as {
        requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
        cancelIdleCallback?: (id: number) => void;
      }
    ).requestIdleCallback;
    const prefetch = () => void loadSplash().catch(() => {});
    const id = idle ? idle(prefetch, { timeout: 4000 }) : window.setTimeout(prefetch, 2500);
    return () => {
      const cancelIdle = (window as unknown as { cancelIdleCallback?: (id: number) => void })
        .cancelIdleCallback;
      if (idle && cancelIdle) cancelIdle(id);
      else window.clearTimeout(id);
    };
  }, []);

  if (!splash) return null;
  return (
    <Suspense fallback={null}>
      <LanguageSplash />
    </Suspense>
  );
}

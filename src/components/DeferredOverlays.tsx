import { useEffect, useState, type ComponentType } from "react";
import { toasterReady } from "@/lib/toast";

/**
 * Floating extras (announcements, sign-in sheet, toasts)
 * are not part of the first painted page. Loading them after the page is
 * interactive keeps the very first download small, so pages open fast.
 */
export function DeferredOverlays() {
  const [parts, setParts] = useState<ComponentType[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const [banner, ritax, auth, toaster] = await Promise.all([
        import("@/components/PaymentTestModeBanner"),
        import("@/components/RitaXAnnouncements"),
        import("@/components/auth/AuthReturn"),
        import("@/components/ui/sonner"),
      ]).catch((error) => {
        console.warn("Optional tools could not be loaded", error);
        return [];
      });
      if (!banner || !ritax || !auth || !toaster) return;
      if (cancelled) return;
      // Toasts made before the toaster was on the page wait in src/lib/toast.ts; this effect
      // runs after the toaster's own (children first), so they are shown once it listens.
      const Toasts = () => {
        useEffect(() => toasterReady(), []);
        return <toaster.Toaster richColors position="top-right" />;
      };
      const activeParts = [
        banner.PaymentTestModeBanner,
        ritax.RitaXAnnouncements,
        auth.AuthReturn,
        Toasts,
      ];
      setParts(activeParts);
    };

    const idle = (
      window as unknown as {
        requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
      }
    ).requestIdleCallback;
    const id = idle
      ? idle(() => void load(), { timeout: 1200 })
      : window.setTimeout(() => void load(), 200);
    return () => {
      cancelled = true;
      const cancelIdle = (window as unknown as { cancelIdleCallback?: (id: number) => void })
        .cancelIdleCallback;
      if (idle && cancelIdle) cancelIdle(id as number);
      else window.clearTimeout(id as number);
    };
  }, []);

  if (!parts) return null;
  return (
    <>
      {parts.map((Part, i) => (
        <Part key={i} />
      ))}
    </>
  );
}

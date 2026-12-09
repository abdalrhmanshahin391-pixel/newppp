import { useEffect, useSyncExternalStore } from "react";
import { ShieldCheck } from "lucide-react";
import { setViewAsLearner, useAuth } from "@/hooks/useAuth";

// Pages with a message bar at the bottom (a lesson's chat, the free conversation) put the pill in
// their own top row instead (LearnerViewChip): in the corner it covered the bar's buttons
// (Dec 2026). While such a chip is on the page, the corner pill stays away.
let inPage = 0;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const changed = () => {
  for (const listener of listeners) listener();
};

function Pill({ inline }: { inline?: boolean }) {
  return (
    <div className={`uz-learner-view${inline ? " is-inline" : ""}`} role="status" dir="rtl">
      <span>{inline ? "كمتعلّم" : "بتشوف الموقع كمتعلّم"}</span>
      <button type="button" onClick={() => setViewAsLearner(false)}>
        <ShieldCheck size={15} aria-hidden="true" />
        ارجع أدمن
      </button>
    </div>
  );
}

/**
 * While an admin looks at the site as a learner («شوف الموقع كمتعلّم»), a small pill in the corner
 * says so and takes them back in one tap. Nobody else ever sees it.
 */
export function LearnerViewBar() {
  const { viewAsLearner } = useAuth();
  const cornerFree = useSyncExternalStore(
    subscribe,
    () => inPage === 0,
    () => true,
  );
  if (!viewAsLearner || !cornerFree) return null;
  return <Pill />;
}

/** The same pill in a page's own top row. */
export function LearnerViewChip() {
  const { viewAsLearner } = useAuth();
  useEffect(() => {
    inPage += 1;
    changed();
    return () => {
      inPage -= 1;
      changed();
    };
  }, []);
  if (!viewAsLearner) return null;
  return <Pill inline />;
}

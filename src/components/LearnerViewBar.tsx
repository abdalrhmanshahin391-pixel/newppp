import { ShieldCheck } from "lucide-react";
import { setViewAsLearner, useAuth } from "@/hooks/useAuth";

/**
 * While an admin looks at the site as a learner («شوف الموقع كمتعلّم»), a small pill in the corner
 * says so and takes them back in one tap. Nobody else ever sees it.
 */
export function LearnerViewBar() {
  const { viewAsLearner } = useAuth();
  if (!viewAsLearner) return null;
  return (
    <div className="uz-learner-view" role="status" dir="rtl">
      <span>بتشوف الموقع كمتعلّم</span>
      <button type="button" onClick={() => setViewAsLearner(false)}>
        <ShieldCheck size={15} aria-hidden="true" />
        ارجع أدمن
      </button>
    </div>
  );
}

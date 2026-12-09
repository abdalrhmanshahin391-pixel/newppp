import { useSyncExternalStore } from "react";
import {
  subscribeAuth,
  getAuthSnapshot,
  getAuthServerSnapshot,
  refreshAuthProfile,
  setViewAsLearner,
  type Profile,
} from "@/lib/auth-store";

export { refreshAuthProfile, setViewAsLearner };
export type { Profile };

export function useAuth() {
  const auth = useSyncExternalStore(subscribeAuth, getAuthSnapshot, getAuthServerSnapshot);

  return {
    session: auth.session,
    user: auth.user,
    profile: auth.profile,
    // «شوف الموقع كمتعلّم» hides every admin tool; isRealAdmin keeps the switch back.
    isAdmin: auth.isRealAdmin && !auth.viewAsLearner,
    isRealAdmin: auth.isRealAdmin,
    viewAsLearner: auth.isRealAdmin && auth.viewAsLearner,
    isGolden: auth.isGolden,
    isCommittee: auth.isCommittee,
    isCommitteeHead: auth.isCommitteeHead,
    loading: auth.loading,
  };
}

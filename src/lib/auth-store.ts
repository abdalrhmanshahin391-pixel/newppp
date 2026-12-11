import type { Session, User } from "@supabase/supabase-js";
import { getLegacySupabase, preloadSupabase } from "@/integrations/supabase/lazy";

// The client is fetched as soon as this module runs in the browser (in parallel with the page's
// other files), not as part of the first script: see integrations/supabase/lazy.ts.
preloadSupabase();

export type Profile = {
  id: string;
  full_name: string;
  username: string;
  email: string;
  phone: string | null;
  /** The language being learned; null until chosen. Absent on a database without the column. */
  learning_language?: string | null;
  /** The language that received the learner's content from before languages existed. */
  legacy_language?: string | null;
};

export type AuthSnapshot = {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  isRealAdmin: boolean;
  isCommittee: boolean;
  isCommitteeHead: boolean;
  isGolden: boolean;
  /**
   * An admin chose «شوف الموقع كمتعلّم»: the site shows them what a learner sees. Display only:
   * it can only take admin tools away, and the server still knows who they are.
   */
  viewAsLearner: boolean;
  /** true until the very first session check resolves */
  loading: boolean;
};

const EMPTY: AuthSnapshot = {
  session: null,
  user: null,
  profile: null,
  isRealAdmin: false,
  isCommittee: false,
  isCommitteeHead: false,
  isGolden: false,
  viewAsLearner: false,
  loading: true,
};

const VIEW_AS_LEARNER_KEY = "uzyraViewAsLearner";

function readViewAsLearner(): boolean {
  try {
    return window.localStorage.getItem(VIEW_AS_LEARNER_KEY) === "1";
  } catch {
    return false;
  }
}

/** Turn «شوف الموقع كمتعلّم» on or off; it stays on this device until turned off. */
export function setViewAsLearner(on: boolean) {
  try {
    if (on) window.localStorage.setItem(VIEW_AS_LEARNER_KEY, "1");
    else window.localStorage.removeItem(VIEW_AS_LEARNER_KEY);
  } catch {
    /* private mode: lasts until the page closes */
  }
  emit({ viewAsLearner: on });
}

// One shared snapshot for the entire app. Previously every component that
// called useAuth() opened its own auth listener and ran its own profile/roles
// queries — with 70+ call sites that meant dozens of duplicate requests per
// page load, which is what made navigation feel slow and made the header
// flash "signed out" before settling.
let snapshot: AuthSnapshot = EMPTY;
const serverSnapshot: AuthSnapshot = EMPTY;
const listeners = new Set<() => void>();
let started = false;
let extrasFor: string | null = null;
// Users whose profile/roles have actually finished loading. `extrasFor` only
// says a fetch has *started*, so it must never be used to clear `loading` —
// doing so let admin pages read isRealAdmin=false and redirect home.
const extrasLoaded = new Set<string>();

function emit(next: Partial<AuthSnapshot>) {
  snapshot = { ...snapshot, ...next };
  for (const l of listeners) l();
}

async function loadExtras(uid: string) {
  if (extrasFor === uid) return;
  extrasFor = uid;
  let prof: unknown = null;
  let roles: unknown[] | null = null;
  let supabase: Awaited<ReturnType<typeof getLegacySupabase>>;
  try {
    supabase = await getLegacySupabase();
  } catch {
    // The client could not be loaded: never keep the page waiting on the account's extras.
    extrasFor = null;
    if (snapshot.user?.id === uid) emit({ loading: false });
    return;
  }
  try {
    const results = await Promise.all([
      supabase.from("profiles").select("*").eq("id", uid).maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", uid),
    ]);
    prof = results[0].data;
    roles = results[1].data;
  } catch {
    // An account request must never prevent the public page from painting.
  }
  // When the roles table gives nothing (its read rule or rights can differ between databases),
  // ask the database itself: has_role() checks the same table on the server's side.
  if (!roles || roles.length === 0) {
    try {
      const asked = await Promise.all(
        (["admin", "committee", "committee_head", "golden"] as const).map(async (role) => {
          const { data } = await (
            supabase.rpc as unknown as (
              fn: string,
              args: Record<string, unknown>,
            ) => PromiseLike<{ data: unknown }>
          )("has_role", { _user_id: uid, _role: role });
          return data === true ? { role } : null;
        }),
      );
      roles = asked.filter(Boolean) as { role: string }[];
    } catch {
      // Same as above: never block the page on this.
    }
  }
  // A newer auth event may have landed while we were fetching.
  if (snapshot.user?.id !== uid) return;

  // Self-heal profile row if user_metadata contains fields (like phone) missing from profiles table
  if (prof && snapshot.user?.user_metadata) {
    const meta = snapshot.user.user_metadata as Record<string, any>;
    const currentProf = prof as Record<string, any>;
    const missingPhone = !currentProf.phone && meta.phone;
    const missingName = !currentProf.full_name && (meta.full_name || meta.name);
    const missingUsername =
      (!currentProf.username || currentProf.username === uid) && meta.username;
    if (missingPhone || missingName || missingUsername) {
      const updates: Record<string, any> = {};
      if (missingPhone) updates.phone = meta.phone;
      if (missingName) updates.full_name = meta.full_name || meta.name;
      if (missingUsername) updates.username = meta.username;
      prof = { ...currentProf, ...updates };
      void supabase.from("profiles").update(updates).eq("id", uid);
    }
  }

  extrasLoaded.add(uid);
  const list = (roles ?? []) as { role: string }[];
  emit({
    profile: (prof as Profile | null) ?? null,
    isRealAdmin: list.some((r) => r.role === "admin"),
    // A head is a committee member with extra powers.
    isCommittee: list.some((r) => r.role === "committee" || r.role === "committee_head"),
    isCommitteeHead: list.some((r) => r.role === "committee_head"),
    isGolden: list.some((r) => r.role === "golden"),
    // Roles are part of "who is this user" — admin pages redirect on
    // !isAdmin, so loading must not clear before the roles are known.
    loading: false,
  });
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  if (readViewAsLearner()) emit({ viewAsLearner: true });

  void (async () => {
    let supabase: Awaited<ReturnType<typeof getLegacySupabase>>;
    try {
      supabase = await getLegacySupabase();
    } catch {
      emit({ loading: false });
      return;
    }
    listen(supabase);
    await readSession(supabase);
  })();
}

function listen(supabase: Awaited<ReturnType<typeof getLegacySupabase>>) {
  try {
    supabase.auth.onAuthStateChange((event, s) => {
      // TOKEN_REFRESHED / INITIAL_SESSION carry the same identity; re-emitting
      // on those churns every subscriber for no reason.
      if (event === "TOKEN_REFRESHED") return;
      const uid = s?.user?.id ?? null;
      const changed = uid !== (snapshot.user?.id ?? null);
      if (!uid) {
        extrasFor = null;
        extrasLoaded.clear();
        emit({
          session: null,
          user: null,
          profile: null,
          isRealAdmin: false,
          isCommittee: false,
          isCommitteeHead: false,
          isGolden: false,
          loading: false,
        });
        return;
      }
      emit({ session: s, user: s?.user ?? null, loading: !extrasLoaded.has(uid) });
      if (changed || event === "USER_UPDATED") {
        if (event === "USER_UPDATED") {
          extrasFor = null;
          extrasLoaded.delete(uid);
        }
        void loadExtras(uid);
      }
    });
  } catch {
    emit({ loading: false });
  }
}

async function readSession(supabase: Awaited<ReturnType<typeof getLegacySupabase>>) {
  try {
    const { data } = await supabase.auth.getSession();
    let s = data.session ?? null;
    // A stored session whose access token expired while the app was closed must
    // be renewed, not treated as "signed out". But a visitor who was never
    // signed in has nothing to renew — asking anyway used to cost every
    // first-time visitor a network round trip plus an 800ms sleep before the
    // app could settle. So only attempt the renew when a stored token exists.
    if (!s?.user && hasStoredSession()) {
      try {
        const { data: r } = await supabase.auth.refreshSession();
        s = r.session ?? null;
      } catch {
        /* offline / transient — the auth listener will pick it up later */
      }
    }
    if (!s?.user) {
      emit({ session: null, user: null, loading: false });
      return;
    }
    emit({ session: s, user: s.user, loading: !extrasLoaded.has(s.user.id) });
    await loadExtras(s.user.id);
  } catch {
    emit({ session: null, user: null, loading: false });
  }
}

/** True when this browser has a Supabase auth token stored from a past visit. */
function hasStoredSession(): boolean {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith("sb-") && key.endsWith("-auth-token")) return true;
    }
  } catch {
    /* storage blocked */
  }
  return false;
}

export function subscribeAuth(cb: () => void) {
  start();
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function getAuthSnapshot() {
  return snapshot;
}

export function getAuthServerSnapshot() {
  return serverSnapshot;
}

/** Force a refresh of the cached profile/roles (e.g. after editing a profile). */
export async function refreshAuthProfile() {
  const uid = snapshot.user?.id;
  if (!uid) return;
  extrasFor = null;
  extrasLoaded.delete(uid);
  await loadExtras(uid);
}

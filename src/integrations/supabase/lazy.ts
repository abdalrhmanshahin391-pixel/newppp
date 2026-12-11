// The browser's Supabase client, loaded on first use. supabase-js was about a third of the script
// every page downloads and runs before it works (see DESIGN.md, "Speed: second pass"); code on that
// path (the auth store, presence, site settings, announcements, the language, the home header)
// asks for the client here instead of importing it, so it arrives as its own file right after the
// page starts. Elsewhere, importing "@/integrations/supabase/client" stays fine: it is the same
// client (one instance), shared through this module's import.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type LegacySupabase = SupabaseClient<any, "public", any>;
export type TypedSupabase = SupabaseClient<Database>;

let loading: Promise<typeof import("./legacy-client")> | null = null;
// A failed download (a stale deployment, a dropped connection) is tried again on the next use.
const load = () =>
  (loading ??= import("./legacy-client").catch((error) => {
    loading = null;
    throw error;
  }));

/** The untyped client, as `@/integrations/supabase/legacy-client` exports it. */
export function getLegacySupabase(): Promise<LegacySupabase> {
  return load().then((m) => m.supabase);
}

/** The typed client, as `@/integrations/supabase/client` exports it. */
export function getSupabase(): Promise<TypedSupabase> {
  return load().then((m) => m.supabase as unknown as TypedSupabase);
}

/** Starts fetching the client now (in the browser), without waiting for it. */
export function preloadSupabase(): void {
  if (typeof window === "undefined") return;
  void load().catch(() => {});
}

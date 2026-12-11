import { createMiddleware } from "@tanstack/react-start";
import { getLegacySupabase } from "./lazy";

/**
 * Attaches the signed-in learner's token to every server function call, like the generated
 * `attachSupabaseAuth` (auth-attacher.ts), but loads the Supabase client on first use instead of
 * importing it, so supabase-js is not part of every page's first script. Registered in
 * `src/start.ts` in its place.
 */
export const attachSupabaseAuthLazily = createMiddleware({ type: "function" }).client(
  async ({ next }) => {
    const supabase = await getLegacySupabase();
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    return next({
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  },
);

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import { z } from "zod";
import { loadModelLimits, resetModelBuckets } from "@/lib/gemini-pool";


const KeyInput = z.object({
  provider: z.enum(["gemini", "openai", "anthropic", "deepgram"]),
  apiKey: z.string().min(8).max(500),
  slot: z.number().int().min(1).max(5).default(1),
});

export const saveAiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => KeyInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
    if (!isAdmin) throw new Error("Forbidden");
    const { error } = await supabase
      .from("admin_ai_keys")
      .upsert({
        provider: data.provider,
        purpose: "shared",
        slot: data.slot,
        api_key: data.apiKey,
        updated_by: userId,
        updated_at: new Date().toISOString(),
      } as any);
    if (error) throw error;
    return { ok: true };
  });

export const deleteAiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        provider: z.enum(["gemini", "openai", "anthropic", "deepgram"]),
        slot: z.number().int().min(1).max(5).default(1),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
    if (!isAdmin) throw new Error("Forbidden");
    const { error } = await supabase
      .from("admin_ai_keys")
      .delete()
      .eq("provider", data.provider)
      .eq("purpose", "shared")
      .eq("slot", data.slot);
    if (error) throw error;
    return { ok: true };
  });

export const savePreferredGeminiModel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ model: z.string().min(2).max(64) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
    if (!isAdmin) throw new Error("Forbidden");
    const limits = await loadModelLimits(supabase);
    if (!limits[data.model]) throw new Error("Unknown model");
    const { error } = await supabase
      .from("admin_ai_keys")
      .update({ preferred_model: data.model } as any)
      .eq("provider", "gemini")
      .eq("purpose", "shared");
    if (error) throw error;
    return { ok: true };
  });

export const listAiKeyStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context as any;
    const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
    if (!isAdmin) throw new Error("Forbidden");
    const { data, error } = await supabase
      .from("admin_ai_keys")
      .select("provider, slot, updated_at, preferred_model")
      .eq("purpose", "shared")
      .order("slot", { ascending: true });
    if (error) throw error;
    const rows = (data ?? []) as {
      provider: string;
      slot: number;
      updated_at: string;
      preferred_model: string | null;
    }[];
    const limits = await loadModelLimits(supabase);
    const enabled = Object.entries(limits).filter(([, l]) => l.enabled).sort((a, b) => a[1].sortOrder - b[1].sortOrder);
    const models = enabled.map(([id, l]) => ({
      id,
      label: `${l.label} — ${l.rpm}/min · ${l.rpd}/day${l.supportsVision ? "" : " (text-only)"}`,
    }));
    const preferredModel =
      rows.find((r) => r.provider === "gemini" && r.preferred_model)?.preferred_model ||
      (enabled[0]?.[0] ?? "gemini-2.5-flash-lite");
    return { keys: rows, preferredModel, models };
  });

export const listGeminiModelLimits = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context as any;
    const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
    if (!isAdmin) throw new Error("Forbidden");
    const sel = "model_id,label,rpm,rpd,supports_vision,enabled,smooth_pacing,cooldown_seconds,sort_order,max_concurrent,api_model_id,use_json_mime,last_error,last_error_at";
    let { data, error } = await (supabase.from as any)("admin_ai_model_limits")
      .select(sel)
      .order("sort_order", { ascending: true });
    if (error) throw error;
    // Self-heal: if the Flash-Lite row is missing (fresh remix / empty table),
    // seed it so the admin UI always has an editable row.
    const hasLite = (data ?? []).some((r: any) => r.model_id === "gemini-2.5-flash-lite");
    if (!hasLite) {
      await (supabase.from as any)("admin_ai_model_limits").upsert({
        model_id: "gemini-2.5-flash-lite",
        label: "Gemini 2.5 Flash-Lite",
        rpm: 15, rpd: 1000,
        supports_vision: true, enabled: true,
        smooth_pacing: false, cooldown_seconds: 30,
        sort_order: 10, max_concurrent: 4,
        api_model_id: "gemini-flash-lite-latest",
        use_json_mime: true,
      }, { onConflict: "model_id" });
      const r2 = await (supabase.from as any)("admin_ai_model_limits")
        .select(sel).order("sort_order", { ascending: true });
      data = r2.data ?? [];
    }
    return { rows: data ?? [] };
  });

const ModelLimitUpdate = z.object({
  model_id: z.string().min(2).max(64),
  rpm: z.number().int().min(1).max(10000).optional(),
  rpd: z.number().int().min(1).max(1_000_000).optional(),
  enabled: z.boolean().optional(),
  smooth_pacing: z.boolean().optional(),
  cooldown_seconds: z.number().int().min(0).max(3600).optional(),
  supports_vision: z.boolean().optional(),
  label: z.string().min(1).max(200).optional(),
  max_concurrent: z.number().int().min(1).max(32).optional(),
  api_model_id: z.string().min(2).max(128).optional(),
  use_json_mime: z.boolean().optional(),
});

export const updateGeminiModelLimit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => ModelLimitUpdate.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
    if (!isAdmin) throw new Error("Forbidden");
    const { model_id, ...patch } = data;
    // Upsert so a missing row (fresh remix / wiped table) is created, not
    // silently no-op'd. We provide safe defaults for required NOT NULL cols.
    const defaults = {
      model_id,
      label: "Gemini 2.5 Flash-Lite",
      rpm: 15, rpd: 1000,
      supports_vision: true, enabled: true,
      smooth_pacing: false, cooldown_seconds: 30,
      sort_order: 10, max_concurrent: 4,
      api_model_id: model_id,
      use_json_mime: true,
    };
    const { error } = await (supabase.from as any)("admin_ai_model_limits")
      .upsert({ ...defaults, ...patch, model_id, updated_by: userId }, { onConflict: "model_id" });
    if (error) throw error;
    // Clear any in-memory cooldowns/error state for this model so the new
    // limits (esp. lowered cooldown_seconds) take effect immediately.
    resetModelBuckets(model_id);
    return { ok: true };
  });

export const resetGeminiModelStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ model_id: z.string().min(2).max(64) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as any;
    const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
    if (!isAdmin) throw new Error("Forbidden");
    resetModelBuckets(data.model_id);
    await (supabase.from as any)("admin_ai_model_limits")
      .update({ last_error: null, last_error_at: null })
      .eq("model_id", data.model_id);
    return { ok: true };
  });

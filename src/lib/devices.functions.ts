import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader, getRequestIP } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";

function parsePlatform(ua: string | null | undefined): string {
  if (!ua) return "Unknown";
  const s = ua.toLowerCase();
  if (s.includes("iphone")) return "iPhone";
  if (s.includes("ipad")) return "iPad";
  if (s.includes("android")) return "Android";
  if (s.includes("mac os") || s.includes("macintosh")) return "Mac";
  if (s.includes("windows")) return "Windows";
  if (s.includes("linux")) return "Linux";
  return "Unknown";
}

export type DeviceCheck =
  | { ok: true; status: "ok"; limit: number; count: number }
  | { ok: false; status: "limit" | "locked"; limit: number; count: number };

type DeviceRowLite = { id: string; device_id: string; first_seen_at: string };

async function isAdminUser(supabase: any, userId: string) {
  const { data } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  return !!data;
}

/** Site-wide fallback device limit (used when a profile has no personal override). */
async function globalDeviceLimit(client: any): Promise<number> {
  try {
    const { data } = await client
      .from("device_security_settings")
      .select("default_device_limit")
      .eq("id", true)
      .maybeSingle();
    const n = (data as { default_device_limit?: number } | null)?.default_device_limit;
    return typeof n === "number" && n > 0 ? n : 50;
  } catch {
    return 50;
  }
}

/**
 * Records the current device and enforces the device slot limit.
 *
 * Devices are ordered by first_seen_at; only the first `limit` devices hold an
 * active slot. Any device outside those slots (new OR already recorded) locks
 * the account. Admins bypass everything.
 */
export const recordDevice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { deviceId: string }) => {
    if (!d?.deviceId || typeof d.deviceId !== "string" || d.deviceId.length > 128) {
      throw new Error("Invalid deviceId");
    }
    return { deviceId: d.deviceId };
  })
  .handler(async ({ data, context }): Promise<DeviceCheck> => {
    const { supabase, userId } = context;
    const ua = getRequestHeader("user-agent") ?? null;
    const ip = getRequestIP({ xForwardedFor: true }) ?? null;
    const platform = parsePlatform(ua);
    const now = new Date().toISOString();

    let adminClient: any = null;
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
      adminClient = supabaseAdmin;
    } catch {
      /* fallback to authenticated client */
    }
    const db = adminClient || supabase;

    // Use context.supabase for user's own data to leverage RLS safely
    const [{ data: prof }, { data: existing }, admin, globalLimit] = await Promise.all([
      supabase
        .from("profiles")
        .select("device_limit, locked_at")
        .eq("id", userId)
        .maybeSingle(),
      supabase
        .from("user_devices")
        .select("id, device_id, first_seen_at")
        .eq("user_id", userId)
        .order("first_seen_at", { ascending: true }),
      isAdminUser(supabase, userId),
      globalDeviceLimit(db),
    ]);

    const userLimit = (prof as { device_limit?: number | null } | null)?.device_limit;
    const limit = Math.max(userLimit ?? globalLimit, 50);
    const list = (existing ?? []) as DeviceRowLite[];

    // Admins: unlimited devices, never locked.
    if (admin) {
      await db.from("user_devices").upsert(
        { user_id: userId, device_id: data.deviceId, user_agent: ua, platform, ip, last_seen_at: now },
        { onConflict: "user_id,device_id" },
      );
      return { ok: true, status: "ok", limit: 999, count: list.length };
    }

    const lockedAt = (prof as { locked_at?: string | null } | null)?.locked_at ?? null;
    const index = list.findIndex((d) => d.device_id === data.deviceId);
    const hasSlot = index > -1 ? index < limit : list.length < limit;

    if (lockedAt || !hasSlot) {
      if (!lockedAt) {
        await db
          .from("profiles")
          .update({ locked_at: now, lock_reason: "device_limit" })
          .eq("id", userId);
      }
      return { ok: false, status: "locked", limit, count: list.length };
    }

    const { error: upErr } = await supabase.from("user_devices").upsert(
      { user_id: userId, device_id: data.deviceId, user_agent: ua, platform, ip, last_seen_at: now },
      { onConflict: "user_id,device_id" },
    );
    if (upErr) {
      console.warn("Could not upsert user device:", upErr.message);
    }

    return { ok: true, status: "ok", limit, count: index > -1 ? list.length : list.length + 1 };
  });

/** Public info for the locked screen: contact links only, never the code. */
export const getLockInfo = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    let adminClient: any = null;
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
      adminClient = supabaseAdmin;
    } catch {}
    const db = adminClient || context.supabase;

    const [{ data: prof }, { count }, { data: settings }, globalLimit] = await Promise.all([
      context.supabase
        .from("profiles")
        .select("device_limit, locked_at, lock_reason, username, full_name")
        .eq("id", context.userId)
        .maybeSingle(),
      context.supabase
        .from("user_devices")
        .select("id", { count: "exact", head: true })
        .eq("user_id", context.userId),
      db
        .from("device_security_settings")
        .select("telegram_url, support_url")
        .eq("id", true)
        .maybeSingle()
        .catch(() => ({ data: null })),
      globalDeviceLimit(db),
    ]);
    const p = (prof ?? {}) as any;
    return {
      locked: !!p.locked_at,
      lockedAt: (p.locked_at as string | null) ?? null,
      limit: (p.device_limit as number | null) ?? globalLimit,
      deviceCount: count ?? 0,
      name: (p.full_name || p.username || "") as string,
      telegramUrl: ((settings as any)?.telegram_url as string) ?? "",
      supportUrl: ((settings as any)?.support_url as string) ?? "",
    };
  });

/** Redeem the unlock code: wipes devices, unlocks, claims the current device. */
export const redeemUnlockCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { code: string; deviceId: string }) => ({
    code: String(d?.code ?? "").trim().slice(0, 200),
    deviceId: String(d?.deviceId ?? "").slice(0, 128),
  }))
  .handler(async ({ data, context }) => {
    const { userId } = context;
    let adminClient: any = null;
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
      adminClient = supabaseAdmin;
    } catch {}
    const db = adminClient || context.supabase;

    const ua = getRequestHeader("user-agent") ?? null;
    const ip = getRequestIP({ xForwardedFor: true }) ?? null;
    const now = new Date().toISOString();

    // Rate limit: max 5 failed attempts per 15 minutes.
    const since = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const { count: recentFails } = await db
      .from("device_unlock_attempts")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("success", false)
      .gte("created_at", since);
    if ((recentFails ?? 0) >= 5) {
      return { ok: false as const, reason: "rate_limited" as const };
    }

    const { data: settings } = await db
      .from("device_security_settings")
      .select("unlock_code")
      .eq("id", true)
      .maybeSingle();
    const expected = ((settings as any)?.unlock_code ?? "").trim();
    const good = expected.length > 0 && data.code === expected;

    await db.from("device_unlock_attempts").insert({
      user_id: userId,
      success: good,
      code_used: good ? null : data.code.slice(0, 40),
      ip,
      user_agent: ua,
    });

    if (!good) return { ok: false as const, reason: "invalid" as const };

    await db.from("user_devices").delete().eq("user_id", userId);
    await db
      .from("profiles")
      .update({ locked_at: null, lock_reason: null })
      .eq("id", userId);

    if (data.deviceId) {
      await db.from("user_devices").upsert(
        {
          user_id: userId,
          device_id: data.deviceId,
          user_agent: ua,
          platform: parsePlatform(ua),
          ip,
          last_seen_at: now,
        },
        { onConflict: "user_id,device_id" },
      );
    }
    return { ok: true as const };
  });

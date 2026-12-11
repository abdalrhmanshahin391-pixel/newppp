import { useQuery } from "@tanstack/react-query";
import { getLegacySupabase } from "@/integrations/supabase/lazy";
import { useAuth } from "@/hooks/useAuth";
import { productCopyFields } from "./brand";
import snapshot from "./public-site-snapshot.json";
import { ANNOUNCEMENT_STALE_MS } from "./idle-activity";

export type AnnouncementStyle =
  "ribbon" | "floating" | "spotlight" | "modal" | "marquee" | "toast" | "strip" | "inline";

export type PopupTrigger = "open" | "delay" | "scroll" | "exit";
export type PopupFrequency = "always" | "once" | "session" | "daily";

export type Announcement = {
  id: string;
  title: string;
  body: string;
  href: string | null;
  href_label: string | null;
  style: AnnouncementStyle;
  accent: string;
  urgent: boolean;
  active: boolean;
  pinned: boolean;
  starts_at: string | null;
  ends_at: string | null;
  sort: number;
  image_url?: string | null;
  button_label?: string | null;
  button_href?: string | null;
  secondary_label?: string | null;
  secondary_href?: string | null;
  trigger?: PopupTrigger | null;
  delay_seconds?: number | null;
  frequency?: PopupFrequency | null;
  paths?: string[] | null;
};

export function matchesPath(a: Announcement, pathname: string) {
  const list = (a.paths ?? []).filter(Boolean);
  if (!list.length) return true;
  return list.some((p) => {
    const clean = p.trim();
    if (!clean) return false;
    if (clean.endsWith("*")) return pathname.startsWith(clean.slice(0, -1));
    return pathname === clean;
  });
}

export async function markAnnouncementSeen(id: string, clicked = false) {
  try {
    const supabase = await getLegacySupabase();
    await (supabase.rpc as any)("mark_announcement_seen", { _id: id, _clicked: clicked });
  } catch {
    /* ignore */
  }
}

export const ACCENTS = ["#e11d48", "#58cc02", "#1cb0f6", "#f59e0b", "#8b5cf6", "#0f172a"];

export function isLive(a: Announcement, now = Date.now()) {
  if (!a.active) return false;
  if (a.starts_at && new Date(a.starts_at).getTime() > now) return false;
  if (a.ends_at && new Date(a.ends_at).getTime() < now) return false;
  return true;
}

export function useAnnouncements() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["site-announcements", user?.id ?? "anon"],
    staleTime: user ? ANNOUNCEMENT_STALE_MS : Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
    queryFn: async () => {
      if (!user) return (snapshot.announcements as Announcement[]).map((row) =>
        productCopyFields(row, ["title", "body", "href_label"]),
      );
      const supabase = await getLegacySupabase();
      if (user) {
        try {
          const { data, error } = await (supabase.rpc as any)("my_announcements");
          if (!error && Array.isArray(data) && data.length > 0) {
            return (data as Announcement[]).map((row) =>
              productCopyFields(row, ["title", "body", "href_label"]),
            );
          }
        } catch {
          // fallback to direct table query below
        }
      }

      const { data, error } = await (supabase.from as any)("site_announcements")
        .select("*")
        .eq("active", true)
        .order("sort", { ascending: true })
        .order("created_at", { ascending: false });

      if (error) return [];
      return ((data ?? []) as Announcement[]).map((row) =>
        productCopyFields(row, ["title", "body", "href_label"]),
      );
    },
  });
}

const KEY = "ysmu-dismissed-announcements";

export function readDismissed(): string[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
}

export function dismiss(id: string) {
  try {
    const next = Array.from(new Set([...readDismissed(), id]));
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

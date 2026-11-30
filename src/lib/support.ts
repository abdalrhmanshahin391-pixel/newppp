import { supabase } from "@/integrations/supabase/legacy-client";

export type SupportCategory = { key: string; en: string; ar: string };

export type SupportSettings = {
  page_enabled: boolean;
  form_enabled: boolean;
  channels_enabled: boolean;
  intro_title_en: string;
  intro_title_ar: string;
  intro_text_en: string;
  intro_text_ar: string;
  response_note_en: string;
  response_note_ar: string;
  categories: SupportCategory[];
  notify_enabled: boolean;
  notify_email: string;
};

export type SupportChannel = {
  id: string;
  kind: string;
  icon: string;
  label_en: string;
  label_ar: string;
  value: string;
  href: string;
  visible: boolean;
  sort_order: number;
};

export type SupportRequest = {
  id: string;
  ticket_no: number;
  user_id: string | null;
  name: string;
  email: string;
  category: string;
  subject: string;
  message: string;
  status: string;
  admin_notes: string;
  created_at: string;
};


export const SUPPORT_DEFAULTS: SupportSettings = {
  page_enabled: true,
  form_enabled: true,
  channels_enabled: true,
  intro_title_en: "Need a hand?",
  intro_title_ar: "تحتاج مساعدة؟",
  intro_text_en: "Tell us what is going on and our team will get back to you.",
  intro_text_ar: "أخبرنا بما يحدث وسيتواصل معك فريقنا.",
  response_note_en: "We usually reply within 24 hours.",
  response_note_ar: "نرد عادة خلال 24 ساعة.",
  categories: [
    { key: "payment", en: "Payment", ar: "الدفع" },
    { key: "access", en: "Course access", ar: "الوصول للدورات" },
    { key: "technical", en: "Technical", ar: "مشكلة تقنية" },
    { key: "other", en: "Other", ar: "أخرى" },
  ],
  notify_enabled: false,
  notify_email: "",
};

export const SUPPORT_STATUSES = ["new", "in_progress", "resolved", "closed"] as const;

export const CHANNEL_ICONS = [
  "telegram",
  "whatsapp",
  "mail",
  "phone",
  "instagram",
  "link",
] as const;

export function pick(lang: string, en: string, ar: string) {
  return (lang === "ar" ? ar : en) || en || ar || "";
}

export async function fetchSupportSettings(): Promise<SupportSettings> {
  const { data } = await (supabase.from as any)("support_settings_public")
    // notify_* are admin-only columns; fetch them separately via fetchSupportNotify()
    .select(
      "id,page_enabled,form_enabled,channels_enabled,intro_title_en,intro_title_ar,intro_text_en,intro_text_ar,response_note_en,response_note_ar,categories,created_at,updated_at",
    )
    .eq("id", true)
    .maybeSingle();
  if (!data) return SUPPORT_DEFAULTS;
  return {
    ...SUPPORT_DEFAULTS,
    ...data,
    categories: Array.isArray(data.categories) ? data.categories : SUPPORT_DEFAULTS.categories,
  } as SupportSettings;
}

/** Admin-only: the internal notification email is hidden from everyone else. */
export async function fetchSupportNotify(): Promise<{ notify_enabled: boolean; notify_email: string }> {
  const { data } = await (supabase.rpc as any)("admin_support_notify");
  const row = Array.isArray(data) ? data[0] : data;
  return { notify_enabled: !!row?.notify_enabled, notify_email: row?.notify_email ?? "" };
}

export async function fetchSupportChannels(): Promise<SupportChannel[]> {
  const { data } = await (supabase.from as any)("support_channels")
    .select("*")
    .order("sort_order", { ascending: true });
  return (data ?? []) as SupportChannel[];
}

export type SupportDraft = {
  name: string;
  email: string;
  category: string;
  subject: string;
  message: string;
  userId: string | null;
};

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import { z } from "zod";

export type CardRef = { id: string; subject: string; sub: string };

export type ReviewRow = {
  card_id: string;
  subject: string;
  sub_subject: string;
  ease: number;
  difficulty: number | null;
  stability: number | null;
  interval_days: number;
  reps: number;
  lapses: number;
  step: number;
  state: string;
  suspended?: boolean;
  last_review_at?: string | null;
  due_at: string;
  leech?: boolean;
  flagged?: boolean;
  /** Days until the card returns for Again / Hard / Good / Easy. */
  previews?: number[];
};

export type StudyPrefs = {
  daily_goal: number;
  retention: number;
  new_per_day: number;
  review_cap: number;
};

export type Overview = {
  due: number;
  new: number;
  streak: number;
  /** Days in a row with any learning activity (a card, a lesson or a talk with Uzywa). */
  activeStreak: number;
  /** Whether anything was done today. */
  activeToday: boolean;
  goal: number;
  today: { cards: number; correct: number; minutes: number; goal_met: boolean };
  week: { day: string; cards: number; goal_met: boolean }[];
  forecast: { day: string; cards: number }[];
  retention: { recalled: number; total: number; percent: number };
  prefs: StudyPrefs;
};

const todayKey = () => new Date().toISOString().slice(0, 10);

const DEFAULT_PREFS: StudyPrefs = {
  daily_goal: 20,
  retention: 0.9,
  new_per_day: 12,
  review_cap: 150,
};

function readPrefs(row: any): StudyPrefs {
  return {
    daily_goal: row?.daily_goal ?? DEFAULT_PREFS.daily_goal,
    retention: Number(row?.retention ?? DEFAULT_PREFS.retention),
    new_per_day: row?.new_per_day ?? DEFAULT_PREFS.new_per_day,
    review_cap: row?.review_cap ?? DEFAULT_PREFS.review_cap,
  };
}

function forecastFrom(rows: { due_at: string; state: string }[], days = 30) {
  const out: { day: string; cards: number }[] = [];
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const buckets = new Map<string, number>();
  for (const r of rows) {
    if (r.state === "new") continue;
    const d = new Date(r.due_at);
    const key = (d.getTime() < start.getTime() ? start : d).toISOString().slice(0, 10);
    buckets.set(key, (buckets.get(key) ?? 0) + 1);
  }
  for (let i = 0; i < days; i++) {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    const key = d.toISOString().slice(0, 10);
    out.push({ day: key, cards: buckets.get(key) ?? 0 });
  }
  return out;
}

/** Header / workspace summary: due count, streak, forecast, true retention. */
export const studyOverview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ cardIds: z.array(z.string().max(120)).max(4000).default([]) }).parse(d),
  )
  .handler(async ({ data, context }): Promise<Overview> => {
    const supabase = (context as any).supabase;
    const userId = (context as any).userId as string;
    const { streakFrom } = await import("@/lib/review.server");

    const since = new Date(Date.now() - 30 * 86_400_000).toISOString();

    const [{ data: rows }, { data: prefRow }, { data: days }, { data: events }] = await Promise.all([
      supabase.from("card_reviews").select("card_id, due_at, state, suspended").eq("user_id", userId),
      supabase
        .from("study_prefs")
        .select("daily_goal, retention, new_per_day, review_cap")
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("study_days")
        .select("day, cards, correct, ms, goal_met, frozen")
        .eq("user_id", userId)
        .order("day", { ascending: false })
        .limit(400),
      supabase
        .from("review_events")
        .select("grade, elapsed_days")
        .eq("user_id", userId)
        .gte("created_at", since),
    ]);

    const prefs = readPrefs(prefRow);
    const live = data.cardIds.length ? new Set(data.cardIds) : null;
    const now = Date.now();
    const visible = (rows ?? []).filter(
      (r: any) => !r.suspended && (!live || live.has(r.card_id)),
    );
    const due = visible.filter(
      (r: any) => r.state !== "new" && new Date(r.due_at).getTime() <= now,
    ).length;
    const fresh = visible.filter((r: any) => r.state === "new").length;

    // True retention: of the cards that had actually gone to sleep (a day or
    // more since the last look), how many came back?
    const mature = (events ?? []).filter((e: any) => Number(e.elapsed_days ?? 0) >= 1);
    const recalled = mature.filter((e: any) => e.grade >= 1).length;

    const day = todayKey();
    const today = (days ?? []).find((d: any) => d.day === day);
    const week = (days ?? [])
      .slice(0, 7)
      .map((d: any) => ({ day: d.day, cards: d.cards, goal_met: d.goal_met }))
      .reverse();

    // Any learning activity counts for "days in a row": a reviewed card, lesson work, or a Uzywa
    // talk. Each source is optional: if one cannot be read the others still count.
    const activityStamps: unknown[] = (days ?? [])
      .filter((d: any) => Number(d.cards) > 0)
      .map((d: any) => d.day);
    try {
      const longAgo = new Date(Date.now() - 400 * 86_400_000).toISOString();
      const [progress, sessions] = await Promise.all([
        supabase
          .from("rita_lesson_progress")
          .select("started_at, updated_at, completed_at")
          .eq("user_id", userId)
          .gte("updated_at", longAgo)
          .limit(1000),
        supabase
          .from("rita_v3_sessions")
          .select("started_at")
          .eq("user_id", userId)
          .neq("status", "failed")
          .gte("started_at", longAgo)
          .order("started_at", { ascending: false })
          .limit(1000),
      ]);
      for (const row of (progress.data ?? []) as any[]) {
        activityStamps.push(row.started_at, row.updated_at, row.completed_at);
      }
      for (const row of (sessions.data ?? []) as any[]) activityStamps.push(row.started_at);
    } catch {
      /* the card days above still count */
    }
    const { activeDays, activitySummary } = await import("@/lib/activity-streak");
    const activity = activitySummary(activeDays(activityStamps));

    return {
      due,
      new: fresh,
      streak: streakFrom(days ?? []),
      activeStreak: activity.streak,
      activeToday: activity.activeToday,
      goal: prefs.daily_goal,
      today: {
        cards: today?.cards ?? 0,
        correct: today?.correct ?? 0,
        minutes: Math.round((today?.ms ?? 0) / 60000),
        goal_met: today?.goal_met ?? false,
      },
      week,
      forecast: forecastFrom(visible as any),
      retention: {
        recalled,
        total: mature.length,
        percent: mature.length ? Math.round((recalled / mature.length) * 100) : 0,
      },
      prefs,
    };
  });

export type Dashboard = {
  totals: {
    new: number;
    learning: number;
    mastered: number;
    hard: number;
    wrong: number;
    total: number;
  };
  grades: {
    again: number;
    hard: number;
    good: number;
    easy: number;
    total: number;
  };
  stats: {
    avgEase: number;
    totalReviews: number;
    totalMinutes: number;
    totalHours: string;
    goalMetDays: number;
    totalActiveDays: number;
  };
  subjects: { subject: string; reviews: number; accuracy: number; mastered: number }[];
  daily: { day: string; cards: number; correct: number; minutes: number }[];
  heat: { day: string; cards: number }[];
  forecast: { day: string; cards: number }[];
  retention: { recalled: number; total: number; percent: number };
  streak: number;
  goal: number;
};

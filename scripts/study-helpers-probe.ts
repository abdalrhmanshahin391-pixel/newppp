// Builds the requests for a real check of the lesson wheel's quick helpers (the gist, a real-life
// dialogue, a pattern to say about yourself, the section's summary): real selections from real
// lessons, through the site's own selection check and context, with the site's own prompts.
// The model is asked inside Modal (voice-agent/study_helpers_probe.py), where GROQ_API_KEY lives.
//
//   node scripts/study-helpers-probe.ts > study-helpers-cases.json
//
// Run by the "study-helpers" task of .github/workflows/rita-content-probe.yml.
import { readFileSync } from "node:fs";
import { GuideContentSchema } from "../src/lib/guides/guide-content.ts";
import { guideSegments } from "../src/lib/guides/guide-blocks.ts";
import { availableActions, type StudyAction } from "../src/lib/study/study-actions.ts";
import { resolveSelection } from "../src/lib/study/study-resolve.ts";
import { textRequest } from "../src/lib/study/study-text-prompt.ts";

const MIGRATION = new URL(
  "../supabase/migrations/20261212200000_german_a1_lessons_stops_study.sql",
  import.meta.url,
);

/** The JSON list after `name jsonb := $json$` in the migration. */
function jsonList(sql: string, name: string): Array<Record<string, unknown>> {
  const start = sql.indexOf(`${name} jsonb := $json$`);
  if (start < 0) throw new Error(`${name} is not in the migration`);
  const from = start + `${name} jsonb := $json$`.length;
  return JSON.parse(sql.slice(from, sql.indexOf("$json$", from)));
}

type Pick = {
  /** The lesson's title starts with this code. */
  lesson: string;
  /** The text the learner selects (inside one piece of the guide), or the section for a summary. */
  text?: string;
  section?: number;
  actions: StudyAction[];
};

const HELPERS: StudyAction[] = ["gist", "real_use", "make_mine"];

const PICKS: Pick[] = [
  { lesson: "A1-U01-S1", text: "Ich heiße Sara und ich komme aus Jordanien.", actions: HELPERS },
  { lesson: "A1-U01-S1", text: "Woher kommst du?", actions: HELPERS },
  { lesson: "A1-U01-S1", text: "Wie geht es Ihnen?", actions: HELPERS },
  {
    lesson: "A1-U01-S1",
    text: "مع شخص لا نعرفه، أو في العمل، أو مع من هو أكبر منا، نستعمل Sie (بحرف كبير دائمًا) ونقول اسم العائلة: Herr Müller, Frau Weber.",
    actions: HELPERS,
  },
  { lesson: "A1-U01-S1", text: "heiße", actions: HELPERS },
  { lesson: "A1-U01-S1", section: 1, actions: ["summarize_section"] },
  { lesson: "A1-U01-S1", section: 4, actions: ["summarize_section"] },
];

const sql = readFileSync(MIGRATION, "utf8");
const guides = jsonList(sql, "v_guides");
const lessons = jsonList(sql, "v_lessons");

const cases: unknown[] = [];
for (const pick of PICKS) {
  const guide = guides.find((item) => String(item.title).startsWith(pick.lesson));
  if (!guide) throw new Error(`No guide for ${pick.lesson}`);
  const content = GuideContentSchema.parse(guide.content);
  const lesson = lessons.find((item) =>
    String((item.lesson as Record<string, unknown>).title).startsWith(pick.lesson),
  )?.lesson as { objectives?: Array<{ text?: string; text_ar?: string }> } | undefined;
  const objectives = (lesson?.objectives ?? [])
    .map((item) => item.text || item.text_ar || "")
    .filter(Boolean);
  const all = guideSegments(content);
  const selection = pick.section
    ? { segIds: [`s${pick.section}.h`], exact: "" }
    : (() => {
        const piece = all.find((segment) => segment.text.includes(pick.text as string));
        if (!piece) throw new Error(`«${pick.text}» is not in ${pick.lesson}`);
        return { segIds: [piece.seg], exact: pick.text as string };
      })();
  for (const action of pick.actions) {
    const resolved = resolveSelection(content, selection, action, objectives);
    if (!resolved.ok) throw new Error(`${pick.lesson} «${pick.text}» ${action}: ${resolved.code}`);
    // The site refuses an action that does not suit the selection; so does the probe.
    if (action !== "summarize_section" && !availableActions(resolved.kind).includes(action)) {
      cases.push({ id: `${pick.lesson} ${action} «${resolved.quote}»`, skipped: resolved.kind });
      continue;
    }
    cases.push({
      id: `${pick.lesson} ${action} «${resolved.quote.slice(0, 60)}»`,
      action,
      kind: resolved.kind,
      quote: resolved.quote,
      request: textRequest({
        action,
        language: "automatic",
        quote: resolved.quote,
        context: resolved.context,
        kind: resolved.kind,
      }),
    });
  }
}
process.stdout.write(JSON.stringify(cases, null, 1));

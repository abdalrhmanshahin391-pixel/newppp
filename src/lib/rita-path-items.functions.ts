import { CEFR } from "./rita-path-levels";
import filmLines from "./sintel-lines.json";
import { mergePath, placeLessonAtGap } from "./rita-path-layout";
// The admin's editing of the lesson path (move stops, add exercise / resources stops, their files
// and links) and the learner's view of a resources stop. Runs with the user's own session: the
// tables' row-level security lets only admins write, and the layout is saved by one database
// function so a move is applied whole or not at all.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import { layoutOrders, type PathItem, type PathRef } from "./rita-path-layout";
import { MAX_STOP_CLIPS, cleanClipIds } from "./film-clips";
import {
  MAX_RESOURCES,
  NewResourceSchema,
  RESOURCES_BUCKET,
  hostLabel,
  type LearnerResource,
} from "./rita-resources";

const uuid = z.string().uuid();
const language = z
  .string()
  .trim()
  .regex(/^[a-z]{2,3}(-[a-z0-9]{2,8})?$/)
  .nullable()
  .default(null);
const ref = z.object({ type: z.enum(["lesson", "item"]), id: uuid });

const MISSING = "حدّث قاعدة البيانات أولاً (ملف rita_path_items) عشان تقدر تعدّل المسار.";
const WORDS_MISSING =
  "محطات الكلمات بحاجة لتحديث قاعدة البيانات: طبّق ملف SQL «محطة الكلمات» أولاً.";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Ctx = { supabase: any; userId: string };

function parse<S extends z.ZodTypeAny>(schema: S, data: unknown): z.infer<S> {
  const result = schema.safeParse(data);
  if (!result.success) throw new Error("Bad request.");
  return result.data;
}

function fail(error: { message?: string; code?: string } | null, label: string) {
  if (!error) return;
  if (
    /could not find|does not exist|schema cache|PGRST20[0-9]|42P01|42883/i.test(
      `${error.code ?? ""} ${error.message ?? ""}`,
    )
  )
    throw new Error(MISSING);
  throw new Error(`${label}: ${error.message ?? "database error"}`);
}

async function assertAdmin(ctx: Ctx) {
  const { data, error } = await ctx.supabase.rpc("has_role", {
    _user_id: ctx.userId,
    _role: "admin",
  });
  if (error || !data) throw new Error("Forbidden: admin only");
}

/** Saves a whole path order: lessons keep their own slots, stops go between them. */
async function saveLayout(ctx: Ctx, list: PathRef[]) {
  const lessonIds = list.filter((entry) => entry.type === "lesson").map((entry) => entry.id);
  const slots: Record<string, number> = {};
  if (lessonIds.length) {
    const { data, error } = await ctx.supabase
      .from("rita_lessons")
      .select("id, path_order")
      .in("id", lessonIds);
    fail(error, "lessons");
    for (const row of (data ?? []) as { id: string; path_order: number | null }[])
      if (row.path_order != null) slots[row.id] = Number(row.path_order);
  }
  const orders = layoutOrders(list, slots);
  const { error } = await ctx.supabase.rpc("rita_set_path_layout", {
    p_lessons: orders.lessons,
    p_items: orders.items,
  });
  fail(error, "save path");
}

/**
 * Inserts a stop. Before the exercise_mode migration is applied the column is missing: the stop
 * is then added without it (it takes its kind from what it holds once filled).
 */
async function insertStop(ctx: Ctx, row: Record<string, unknown>) {
  const insert = (values: Record<string, unknown>) =>
    ctx.supabase
      .from("rita_path_items")
      .insert(values)
      .select("id, kind, title, path_order")
      .single();
  const first = await insert(row);
  // A words stop needs its own migration: without it the stop would lose its kind.
  if (
    first.error &&
    row.exercise_mode === "words" &&
    /exercise_mode/i.test(first.error.message ?? "")
  )
    throw new Error(WORDS_MISSING);
  if (first.error && "exercise_mode" in row && /exercise_mode/i.test(first.error.message ?? "")) {
    const rest = { ...row };
    delete rest.exercise_mode;
    return insert(rest);
  }
  return first;
}

/** A new order of the path (an admin swapped two stops). */
export const adminSavePathLayout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => parse(z.object({ list: z.array(ref).min(1).max(500) }), data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    await saveLayout(context, data.list);
    return { ok: true };
  });

/** Adds an exercises, resources, finish-line or unit stop at `index` of the path the admin sees. */
export const adminAddPathItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    parse(
      z.object({
        language,
        level: z.enum(CEFR).optional(),
        kind: z.enum(["exercises", "resources", "finish", "unit"]),
        mode: z.enum(["quiz", "clips", "words"]).optional(),
        title: z.string().trim().min(1).max(120),
        list: z.array(ref).max(500),
        index: z.number().int().min(0).max(500),
      }),
      data,
    ),
  )
  .handler(async ({ data, context }): Promise<PathItem> => {
    await assertAdmin(context);
    const mode = data.kind === "exercises" ? (data.mode ?? null) : null;
    const { data: created, error } = await insertStop(context, {
      language: data.language ?? "en",
      kind: data.kind,
      title: data.title,
      path_order: 0,
      ...(data.level && { map_level: data.level }),
      ...(mode && { exercise_mode: mode }),
      created_by: context.userId,
    });
    fail(error, "add stop");
    if (!created) throw new Error("ما انضافت المحطة. جرّب مرة ثانية.");
    const at = Math.min(data.index, data.list.length);
    const list: PathRef[] = [
      ...data.list.slice(0, at),
      { type: "item", id: created.id },
      ...data.list.slice(at),
    ];
    try {
      await saveLayout(context, list);
    } catch (cause) {
      await context.supabase.from("rita_path_items").delete().eq("id", created.id);
      throw cause;
    }
    const { data: placed } = await context.supabase
      .from("rita_path_items")
      .select("path_order")
      .eq("id", created.id)
      .maybeSingle();
    return {
      id: created.id,
      kind: created.kind,
      title: created.title,
      path_order: Number(placed?.path_order ?? 0),
      map_level: data.level,
      resource_count: 0,
      ...(data.kind === "exercises"
        ? { clip_ids: [], quiz_count: 0, word_count: 0, exercise_mode: mode }
        : {}),
    };
  });

export const adminRenamePathItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    parse(z.object({ id: uuid, title: z.string().trim().min(1).max(120) }), data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { error } = await context.supabase
      .from("rita_path_items")
      .update({ title: data.title })
      .eq("id", data.id);
    fail(error, "rename stop");
    return { ok: true };
  });

export const adminDeletePathItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => parse(z.object({ id: uuid }), data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { data: files } = await context.supabase
      .from("rita_path_item_resources")
      .select("file_path")
      .eq("item_id", data.id);
    const { error } = await context.supabase.from("rita_path_items").delete().eq("id", data.id);
    fail(error, "delete stop");
    const paths = ((files ?? []) as { file_path: string | null }[])
      .map((row) => row.file_path)
      .filter((path): path is string => Boolean(path));
    if (paths.length) await context.supabase.storage.from(RESOURCES_BUCKET).remove(paths);
    return { ok: true };
  });

/** The files and links of a resources stop, PDFs as links that work for an hour. */
export const getPathItemResources = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => parse(z.object({ id: uuid }), data))
  .handler(async ({ data, context }): Promise<LearnerResource[]> => {
    const { data: rows, error } = await context.supabase
      .from("rita_path_item_resources")
      .select("id, kind, title, url, file_path, file_size, position")
      .eq("item_id", data.id)
      .order("position");
    fail(error, "resources");
    const out: LearnerResource[] = [];
    for (const row of (rows ?? []) as {
      id: string;
      kind: "pdf" | "link" | "video";
      title: string;
      url: string | null;
      file_path: string | null;
      file_size: number | null;
    }[]) {
      let href = row.url ?? "";
      if (row.file_path) {
        const signed = await context.supabase.storage
          .from(RESOURCES_BUCKET)
          .createSignedUrl(row.file_path, 60 * 60);
        if (signed.error || !signed.data?.signedUrl) continue;
        href = signed.data.signedUrl;
      }
      out.push({
        id: row.id,
        kind: row.kind,
        title: row.title,
        note: "",
        href,
        host: row.url ? hostLabel(row.url) : "PDF",
        size: row.file_size,
      });
    }
    return out;
  });

/** Adds a PDF (already uploaded by the browser) or a link to a resources stop. */
export const adminAddPathItemResource = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    parse(z.object({ itemId: uuid, resource: NewResourceSchema }), data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { data: existing, error: listError } = await context.supabase
      .from("rita_path_item_resources")
      .select("position")
      .eq("item_id", data.itemId);
    fail(listError, "resources");
    const current = (existing ?? []) as { position: number }[];
    if (current.length >= MAX_RESOURCES)
      throw new Error(`المحطة بتحمل ${MAX_RESOURCES} ملفات وروابط بالأكثر.`);
    const resource = data.resource;
    const position = current.reduce((max, row) => Math.max(max, row.position + 1), 0);
    let row: Record<string, unknown>;
    if (resource.kind === "pdf") {
      if (
        !new RegExp(`^path-items/${data.itemId}/[0-9a-f-]{36}\\.pdf$`, "i").test(resource.file_path)
      )
        throw new Error("The file path does not belong to this stop.");
      row = {
        kind: "pdf",
        title: resource.title,
        file_path: resource.file_path,
        file_name: resource.file_name,
        file_size: resource.file_size,
      };
    } else {
      row = { kind: resource.kind, title: resource.title, url: resource.url };
    }
    const { error } = await context.supabase
      .from("rita_path_item_resources")
      .insert({ ...row, item_id: data.itemId, position, created_by: context.userId });
    fail(error, "add resource");
    return { ok: true };
  });

export const adminDeletePathItemResource = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => parse(z.object({ id: uuid }), data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { data: row } = await context.supabase
      .from("rita_path_item_resources")
      .select("file_path")
      .eq("id", data.id)
      .maybeSingle();
    const { error } = await context.supabase
      .from("rita_path_item_resources")
      .delete()
      .eq("id", data.id);
    fail(error, "delete resource");
    if (row?.file_path)
      await context.supabase.storage.from(RESOURCES_BUCKET).remove([row.file_path]);
    return { ok: true };
  });

/** Re-read placements on the server, retaining draft lessons absent from the learner map. */
export const adminPlacePathLesson = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    parse(
      z.object({
        lessonId: uuid,
        language: z.string().min(2).max(20),
        level: z.string().optional(),
        before: uuid.optional(),
        after: uuid.optional(),
      }),
      input,
    ),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const [lessonResult, itemResult] = await Promise.all([
      context.supabase
        .from("rita_lessons")
        .select("id, path_order, curriculum:rita_curricula!inner(target_language, level)")
        .neq("status", "archived")
        .eq("curriculum.target_language", data.language)
        .order("path_order"),
      context.supabase
        .from("rita_path_items")
        .select("id, kind, title, path_order")
        .eq("language", data.language)
        .order("path_order"),
    ]);
    fail(lessonResult.error, "lessons");
    fail(itemResult.error, "stops");
    const rows = (lessonResult.data ?? []) as unknown as {
      id: string;
      path_order: number | null;
      curriculum: { level: string };
    }[];
    const lesson = rows.find((row) => row.id === data.lessonId);
    if (!lesson) throw new Error("الدرس مش متاح بهاللغة.");
    if (data.level && lesson.curriculum.level !== data.level)
      throw new Error("اختار درس من نفس مستوى مكان الإضافة.");
    const ordered = mergePath(
      rows.filter((row) => row.path_order != null),
      (itemResult.data ?? []).map((row) => ({ ...row, resource_count: 0 })),
    );
    const refs = ordered.map((node) => ({
      type: node.type,
      id: node.type === "lesson" ? node.lesson.id : node.item.id,
    }));
    await saveLayout(context, placeLessonAtGap(refs, lesson.id, data));
    return { ok: true };
  });

const validFilmIds = new Set(filmLines.map((line) => line.id));
const filmSelection = z
  .array(
    z
      .number()
      .int()
      .refine((id) => validFilmIds.has(id)),
  )
  .max(filmLines.length)
  .refine((ids) => new Set(ids).size === ids.length);

export const savePathFilmLines = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    parse(
      z.object({
        id: uuid,
        previous: filmSelection,
        lines: filmSelection,
        previousGifs: filmSelection,
      }),
      input,
    ),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { data: saved, error } = await context.supabase
      .from("rita_path_items")
      .update({ film_lines: data.lines, gif_lines: [] })
      .eq("id", data.id)
      .eq("kind", "exercises")
      .eq("gif_lines", `{${data.previousGifs.join(",")}}`)
      .eq("film_lines", `{${data.previous.join(",")}}`)
      .select("id")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!saved) throw new Error("تغيّرت المحطة. افتحها من جديد قبل الحفظ.");
    return { ok: true };
  });

const clipIdList = z
  .array(uuid)
  .max(MAX_STOP_CLIPS)
  .refine((ids) => new Set(ids).size === ids.length);

/** The ids among `ids` that are clips in the library, in the given order. */
async function knownClipIds(ctx: Ctx, ids: string[]) {
  if (!ids.length) return [];
  const { data, error } = await ctx.supabase.from("rita_film_clips").select("id").in("id", ids);
  fail(error, "clips");
  return cleanClipIds(ids, new Set(((data ?? []) as { id: string }[]).map((row) => row.id)));
}

/** The clips of an exercises stop, in order. Refused when someone saved the stop meanwhile. */
export const adminSaveStopClips = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    parse(z.object({ id: uuid, previous: clipIdList, clipIds: clipIdList }), input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const clipIds = await knownClipIds(context, data.clipIds);
    const { data: saved, error } = await context.supabase
      .from("rita_path_items")
      .update({ clip_ids: clipIds })
      .eq("id", data.id)
      .eq("kind", "exercises")
      .eq("clip_ids", `{${data.previous.join(",")}}`)
      .select("id")
      .maybeSingle();
    fail(error, "save stop");
    if (!saved) throw new Error("تغيّرت المحطة. افتحها من جديد قبل الحفظ.");
    return { ok: true, clipIds };
  });

/** Which exercises a film & GIF stop uses. An empty list means all of them. */
export const adminSaveStopExercises = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    parse(
      z.object({
        id: uuid,
        exercises: z
          .array(z.enum(["meaning", "listen", "sentence", "blank", "order", "speak", "match"]))
          .max(7),
      }),
      input,
    ),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const exercises = [...new Set(data.exercises)];
    const { error } = await context.supabase
      .from("rita_path_items")
      .update({ clip_exercises: exercises.length ? exercises : null })
      .eq("id", data.id)
      .eq("kind", "exercises");
    if (error && /clip_exercises/i.test(error.message ?? ""))
      throw new Error("طبّق ملف قاعدة البيانات path_clip_exercises.sql عشان تقدر تختار التمارين.");
    fail(error, "save exercises");
    return { ok: true };
  });

/** A new exercises stop with these clips, after a lesson or stop of the path (or at its end). */
export const adminAddClipStop = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    parse(
      z.object({
        language: z
          .string()
          .trim()
          .regex(/^[a-z]{2,3}(-[a-z0-9]{2,8})?$/),
        title: z.string().trim().min(1).max(120),
        clipIds: clipIdList.min(1),
        after: uuid.nullable(),
      }),
      input,
    ),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const clipIds = await knownClipIds(context, data.clipIds);
    if (!clipIds.length) throw new Error("المقاطع المختارة انحذفت. اختار من جديد.");
    const { adminPathNodes } = await import("./rita-path-items.server");
    const { nodes, error: pathError } = await adminPathNodes(context.supabase, data.language);
    fail(pathError, "path");
    const at = data.after ? nodes.findIndex((node) => node.id === data.after) + 1 : nodes.length;
    if (at <= 0) throw new Error("مكان الإضافة تغيّر. اختاره من جديد.");
    const { data: created, error } = await insertStop(context, {
      language: data.language,
      kind: "exercises",
      title: data.title,
      path_order: 0,
      clip_ids: clipIds,
      exercise_mode: "clips",
      created_by: context.userId,
    });
    fail(error, "add stop");
    if (!created) throw new Error("ما انضافت المحطة. جرّب مرة ثانية.");
    const refs: PathRef[] = nodes.map((node) => ({ type: node.type, id: node.id }));
    try {
      await saveLayout(context, [
        ...refs.slice(0, at),
        { type: "item", id: created.id },
        ...refs.slice(at),
      ]);
    } catch (cause) {
      await context.supabase.from("rita_path_items").delete().eq("id", created.id);
      throw cause;
    }
    return { ok: true, id: created.id as string };
  });

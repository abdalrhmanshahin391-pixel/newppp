/**
 * The site's toasts, with the toast library loaded only when it is needed.
 *
 * Sonner is about 33 KB of script. Every page used to download it before it could show anything,
 * because a hundred components import `toast`, while the toaster itself mounts later (see
 * DeferredOverlays). This module keeps the same calls (`toast.error(...)`, `toast(...)`) without
 * loading Sonner: a call is held until Sonner has loaded and the toaster is on the page, then
 * shown. Sonner's toaster only shows toasts made after it mounted, so this also keeps a toast made
 * in the first second of a visit from being lost.
 */
import type { ExternalToast } from "sonner";
import type { ReactNode } from "react";

type Message = (() => ReactNode) | ReactNode;
type Kind = "default" | "success" | "info" | "warning" | "error" | "message";
type Call = { kind: Kind; message: Message; data: ExternalToast & { id: string | number } };
type Sonner = typeof import("sonner");

let sonner: Sonner | null = null;
let loading: Promise<void> | null = null;
let ready = false;
let count = 0;
const waiting: Call[] = [];

function load() {
  loading ??= import("sonner").then(
    (module) => {
      sonner = module;
      flush();
    },
    (error) => {
      loading = null;
      console.warn("Toasts could not be loaded", error);
    },
  );
  return loading;
}

function run({ kind, message, data }: Call) {
  const toast = sonner!.toast;
  if (kind === "default") toast(message, data);
  else toast[kind](message, data);
}

function flush() {
  if (!sonner || !ready) return;
  for (const call of waiting.splice(0)) run(call);
}

function show(kind: Kind, message: Message, data?: ExternalToast) {
  // The id is chosen here, so a call returns it straight away (as Sonner's own calls do).
  const id = data?.id ?? `uz-toast-${++count}`;
  const call: Call = { kind, message, data: { ...data, id } };
  if (sonner && ready) run(call);
  else {
    waiting.push(call);
    void load();
  }
  return id;
}

type Show = (message: Message, data?: ExternalToast) => string | number;
const kind =
  (k: Kind): Show =>
  (message, data) =>
    show(k, message, data);

export const toast: Show & Record<Exclude<Kind, "default">, Show> = Object.assign(kind("default"), {
  success: kind("success"),
  info: kind("info"),
  warning: kind("warning"),
  error: kind("error"),
  message: kind("message"),
});

/**
 * Called by the toaster once it is on the page; toasts made before then are shown now. Returns
 * a function to call when the toaster leaves the page.
 */
export function toasterReady() {
  ready = true;
  void load();
  flush();
  return () => {
    ready = false;
  };
}

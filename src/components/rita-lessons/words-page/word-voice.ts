// The voice of a words stop: each word's recorded MP3 (made once by the admin, in the public
// word-audio bucket) decoded into the page's sound and played at once on a tap or when a card
// shows. Before a file is ready, or for a language without a studio voice, the browser speaks.
import { getSupabasePublicConfig } from "@/integrations/supabase/config";
import { decodeClip, leadingSilence, playClip, soundOn } from "@/components/rita-study/tech-sound";
import { WORDS_AUDIO_BUCKET } from "@/lib/path-words";

const decoded = new Map<string, Promise<AudioBuffer | null>>();
const ready = new Map<string, { buffer: AudioBuffer; from: number }>();

export function wordAudioUrl(path: string): string {
  const { url } = getSupabasePublicConfig();
  return `${url}/storage/v1/object/public/${WORDS_AUDIO_BUCKET}/${path
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
}

/** Starts fetching and decoding a file (call for the next words while this one shows). */
export function prepareWordAudio(path: string): Promise<AudioBuffer | null> {
  if (!path) return Promise.resolve(null);
  let job = decoded.get(path);
  if (!job) {
    job = fetch(wordAudioUrl(path))
      .then((response) => (response.ok ? response.arrayBuffer() : null))
      .then((data) => (data ? decodeClip(data) : null))
      .then((buffer) => {
        if (buffer) ready.set(path, { buffer, from: leadingSilence(buffer) });
        else decoded.delete(path);
        return buffer;
      })
      .catch(() => {
        decoded.delete(path);
        return null;
      });
    decoded.set(path, job);
  }
  return job;
}

const SPEECH_TAG: Record<string, string> = { en: "en-US", de: "de-DE" };

function browserSay(text: string, language: string, slow: boolean) {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || !text) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const tag = SPEECH_TAG[language] ?? language;
  utterance.lang = tag;
  utterance.rate = slow ? 0.7 : 0.95;
  const voice = synth
    .getVoices()
    .find((v) => v.lang?.toLowerCase().replace("_", "-").startsWith(tag.toLowerCase()));
  if (voice) utterance.voice = voice;
  synth.speak(utterance);
}

let element: HTMLAudioElement | null = null;

/**
 * Says a word or sentence. `asked`: the learner tapped the speaker, so it plays even with the
 * page's sounds off (through an audio element, which the tap allows). A card showing by itself
 * plays only with sounds on, and only if the file is already decoded or comes within a moment.
 */
export async function sayWord(
  path: string,
  text: string,
  language: string,
  { asked = false, slow = false }: { asked?: boolean; slow?: boolean } = {},
): Promise<void> {
  if (!asked && !soundOn()) return;
  if (asked && !soundOn()) {
    if (path) {
      element?.pause();
      element = new Audio(wordAudioUrl(path));
      try {
        await element.play();
        return;
      } catch {
        /* fall back to the browser voice */
      }
    }
    browserSay(text, language, slow);
    return;
  }
  const kept = path ? ready.get(path) : undefined;
  if (kept) {
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    playClip(kept.buffer, 0.95, kept.from);
    return;
  }
  if (path) {
    const asked_at = performance.now();
    const buffer = await prepareWordAudio(path);
    const late = performance.now() - asked_at > (asked ? 4_000 : 900);
    if (buffer && !late) {
      playClip(buffer, 0.95, ready.get(path)?.from ?? 0);
      return;
    }
    if (buffer) return;
  }
  browserSay(text, language, slow);
}

export function stopWordVoice() {
  element?.pause();
  if (typeof window !== "undefined") window.speechSynthesis?.cancel();
}

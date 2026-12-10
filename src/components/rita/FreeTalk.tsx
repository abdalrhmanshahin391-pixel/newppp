// The free conversation's own look (free-talk.css): its start screen in the home page's language
// (the field of marks gathered around Uzywa's cube, a headline that comes in word by word) and,
// during the call, Uzywa's cube with a halo and two small bars of voice beside it. The chat beside
// a lesson's guide has the same look (Dec 2026), its start screen naming the lesson.
import { useEffect, useRef, useState, type CSSProperties, type MutableRefObject } from "react";
import { useDotField } from "@/components/page-hero/useDotField";
import type { OrbLevels } from "@/components/rita-live/VoiceOrb";
import "./free-talk.css";

const HEADLINE = "احكي، ويوزيوا بتسمعك.";

/** What the start screen says; a lesson gives its own (StudyPage.tsx through RitaRealtimeV3). */
export type IntroWords = { kicker: string; headline: string; lead: string };

const FREE_TALK_WORDS: IntroWords = {
  kicker: "محادثة حرة",
  headline: HEADLINE,
  lead: "احكي بأي لغة وعن أي إشي. يوزيوا بترد بلغتك وبتصحّحلك بلطف.",
};

// No language to choose (Dec 2026): Uzywa answers in the language the learner speaks, like a person.
export function FreeTalkIntro({ words: said = FREE_TALK_WORDS }: { words?: IntroWords }) {
  const hero = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const spot = useRef<HTMLDivElement>(null);
  // The marks gather around the cube; the headline's words come in once it is on screen.
  useDotField(hero, canvas, undefined, spot);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  const words = said.headline.split(" ");

  return (
    <div ref={hero} className="uz-rc-hero ft-hero">
      <canvas ref={canvas} className="ft-marks" aria-hidden="true" />
      <div ref={spot} className="uz-rc-spot is-hero ft-spot" data-cube-spot="hero">
        <span className="ft-orbit" aria-hidden="true">
          <span className="ft-orbit-dot" />
        </span>
        <span className="ft-floor" aria-hidden="true" />
      </div>
      <p className="ft-kicker">
        <span className="ft-kicker-mark" aria-hidden="true" />
        {said.kicker}
      </p>
      {/* A lesson's name can be English: its words keep their own order. */}
      <h1 className="ft-title" dir="auto" data-shown={shown ? "on" : undefined}>
        <span className="sr-only">{said.headline}</span>
        <span aria-hidden="true">
          {words.map((word, i) => (
            <span key={i} className="ft-word" style={{ "--i": i } as CSSProperties}>
              {word}
              {i < words.length - 1 ? " " : ""}
            </span>
          ))}
        </span>
      </h1>
      <p className="ft-lead">{said.lead}</p>
    </div>
  );
}

/** Bars on each side of the cube: how many, and the nearest is `0`. */
const BARS = 9;

/**
 * Uzywa's cube during the call: its spot (the cube flies here), a soft halo behind it that grows
 * with the voice, and two short rows of bars beside it that move with whoever is speaking: blue
 * for Uzywa, ink for the learner. One animation-frame loop writes the bars' transforms and the
 * `--lvl` level (0 to 1) straight to the page, so nothing re-renders.
 */
export function CallStage({
  levelsRef,
  live,
}: {
  levelsRef: MutableRefObject<OrbLevels>;
  /** Connected: the bars follow the voices; otherwise they rest. */
  live: boolean;
}) {
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const bars = Array.from(el.querySelectorAll<HTMLElement>("[data-k]"));
    let frame = 0;
    let level = 0;
    let voice = "";
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const { input, output } = levelsRef.current;
      const target = live ? Math.min(1, Math.max(input, output) * 2.4) : 0;
      // Up quickly with a voice, down slowly after it.
      level += (target - level) * (target > level ? 0.4 : 0.1);
      const next = !live
        ? "off"
        : output >= 0.03 && output >= input
          ? "uzyra"
          : input >= 0.03
            ? "you"
            : "quiet";
      if (next !== voice) {
        voice = next;
        el.dataset.voice = next;
      }
      el.style.setProperty("--lvl", level.toFixed(3));
      for (const bar of bars) {
        const k = Number(bar.dataset.k);
        const reach = 1 - (k / BARS) * 0.72;
        const wave = 0.5 + 0.5 * Math.sin(now / 150 - k * 0.8);
        const rest = 0.16 + 0.07 * Math.sin(now / 900 + k * 0.9);
        const height = Math.max(rest, level * reach * (0.35 + 0.65 * wave));
        bar.style.transform = `scaleY(${height.toFixed(3)})`;
      }
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [levelsRef, live]);

  const side = (end: boolean) => (
    <span className={`ft-wave${end ? " is-end" : ""}`} aria-hidden="true">
      {Array.from({ length: BARS }, (_, k) => (
        <i key={k} data-k={k} />
      ))}
    </span>
  );
  return (
    <div ref={stage} className="ft-stage" data-voice="off">
      {side(false)}
      <div className="uz-rc-spot is-dock ft-dock-spot" data-cube-spot="dock" />
      {side(true)}
    </div>
  );
}

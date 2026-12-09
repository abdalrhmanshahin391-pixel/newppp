import { useMemo } from "react";
import "./path-stop-art.css";
import { guideArtSvg, stopArtSvg, type ArtKind, type ArtMood } from "@/lib/rita-path-art";

/**
 * A stop of the lesson map drawn as a small object with Uzyra's eyes (the drawings and the moods
 * are in `src/lib/rita-path-art.ts`). The SVG comes only from that module's own strings, and the
 * finish flag only ever shows a CEFR level, so it is set as markup.
 */
export function PathStopArt({
  kind,
  mood,
  level,
}: {
  kind: ArtKind;
  mood: ArtMood;
  level?: string | null;
}) {
  const svg = useMemo(() => stopArtSvg(kind, mood, { level }), [kind, mood, level]);
  return <span className="lp-art" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />;
}

const GUIDE = guideArtSvg();

/** Uzyra's cube standing beside the learner's current stop. */
export function PathBuddy({ left, top }: { left: number; top: number }) {
  return (
    <span
      className="lp-buddy"
      aria-hidden="true"
      style={{ left, top }}
      dangerouslySetInnerHTML={{ __html: GUIDE }}
    />
  );
}

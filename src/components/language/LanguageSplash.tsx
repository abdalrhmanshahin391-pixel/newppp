import { useEffect, useRef, useSyncExternalStore, type CSSProperties, type RefObject } from "react";
import { LanguageFlag } from "@/components/language/LanguageFlag";
import { SplashField } from "@/components/language/SplashField";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { RitaCube } from "@/components/rita-study/RitaCube";
import { useLanguageRegistry } from "@/hooks/useLearningLanguage";
import { BRAND_NAME } from "@/lib/brand";
import {
  SPLASH_MS,
  SPLASH_REDUCED_MS,
  dismissLanguageSplash,
  getSplash,
  subscribeSplash,
} from "@/lib/language-splash";

export type SplashLanguage = { code: string; name_native: string };

/** The words over the new language, in the language the site is shown in. */
export const NOW_LEARNING = { en: "Now learning", ar: "تتعلّم الآن" } as const;

/**
 * Uzywa's cube and name, the heart of both splashes (the language change and the lesson entry):
 * the cube pops in and lives (blinking, looking round), and the name rises letter by letter.
 * `cubeRef` is where the field's rings start.
 */
export function SplashMark({ cubeRef }: { cubeRef: RefObject<HTMLSpanElement | null> }) {
  const levels = useRef({ input: 0, output: 0 });
  const letters = [...BRAND_NAME];
  return (
    <div className="uz-splash-mark" dir="ltr" aria-hidden="true">
      <span ref={cubeRef} className="uz-splash-cube">
        <RitaCube levelsRef={levels} mode="idle" label="" />
      </span>
      <span className="uz-splash-name">
        {letters.map((ch, i) => (
          <span key={i} className="uz-splash-ch" style={{ "--i": i } as CSSProperties}>
            {ch}
          </span>
        ))}
      </span>
    </div>
  );
}

/**
 * The picture itself, shared by the live splash and the preview so what is reviewed is what
 * ships: the home hero's dot field on white with two rings opening out from Uzywa's cube, the cube
 * popping in, «Uzywa» rising letter by letter, a hairline, then the language being left (a grey pill) rolls up and
 * the new one (an ink pill, like the home page's buttons) rolls in under «Now learning»; as it lands
 * the cube hops and one more ring opens out from the pill.
 */
export function SplashStage({
  from,
  to,
  label,
  flag,
}: {
  from?: SplashLanguage;
  to: SplashLanguage;
  label: string;
  /** The flag for a language; `dark` when it sits on the ink pill. */
  flag: (language: SplashLanguage, dark: boolean) => React.ReactNode;
}) {
  const cube = useRef<HTMLSpanElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const landing = useRef<HTMLDivElement>(null);
  return (
    <>
      <SplashField origin={cube} quiet={words} echo={landing} echoAt={from ? 1.62 : 1.12} />
      <div ref={words} className="uz-splash-body" data-hop={from ? "" : "first"}>
        <SplashMark cubeRef={cube} />
        <span className="uz-splash-rule" />
        <p className="uz-splash-label" dir="auto">
          {label}
        </p>
        <div className="uz-splash-lang" data-first={from ? "false" : "true"}>
          {from && (
            <div className="uz-splash-pill uz-splash-old">
              {flag(from, false)}
              <b dir="auto">{from.name_native}</b>
            </div>
          )}
          <div ref={landing} className="uz-splash-pill uz-splash-new">
            {flag(to, true)}
            <b dir="auto">{to.name_native}</b>
          </div>
        </div>
      </div>
    </>
  );
}

const swallow = (event: React.SyntheticEvent) => {
  event.preventDefault();
  event.stopPropagation();
};

/**
 * About three seconds on the home page's white: the field ripples out from Uzywa's cube, her name
 * rises in, then the new language. It is only a picture: the change itself has already
 * happened, it always plays to its end (with reduced motion it is a one-second still), and the
 * screen reader announcement stays with the switcher that made the change.
 */
export function LanguageSplash() {
  const splash = useSyncExternalStore(subscribeSplash, getSplash, () => null);
  const { all } = useLanguageRegistry();
  const ui = useUiLanguage();
  const id = splash?.id;

  useEffect(() => {
    if (id === undefined) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(
      () => dismissLanguageSplash(id),
      reduced ? SPLASH_REDUCED_MS : SPLASH_MS,
    );
    return () => window.clearTimeout(timer);
  }, [id]);

  if (!splash) return null;
  const to = all.find((language) => language.code === splash.to);
  const from = splash.from ? all.find((language) => language.code === splash.from) : undefined;
  if (!to) return null;

  return (
    <div
      key={splash.id}
      className="uz-splash"
      aria-hidden="true"
      // It plays to the end: a tap is caught here so it never reaches the page underneath
      // (a tap on the logo below used to open the home page).
      onPointerDown={swallow}
      onClick={swallow}
    >
      <SplashStage
        from={from}
        to={to}
        label={NOW_LEARNING[ui]}
        flag={(language, dark) => {
          const full = all.find((item) => item.code === language.code);
          return full ? <LanguageFlag language={full} size={26} onDark={dark} /> : null;
        }}
      />
    </div>
  );
}

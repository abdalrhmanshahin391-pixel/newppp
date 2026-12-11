import { useVoiceTime } from "@/hooks/useVoiceTime";
import { voiceTimeLabel } from "@/lib/free-talk-time";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { VoiceTime } from "./VoiceTime";
import { EmithRequests } from "./EmithRequests";
import { useCallback, useId, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Clock3 } from "lucide-react";
import { usePlan } from "@/hooks/usePlan";
import { useDismiss } from "@/components/header/useDismiss";
import { MenuPanel, useInMenuGroup, useMenuTrigger } from "@/components/header/MenuGroup";

/**
 * "Credits" chip in the top bar: what the learner has left this month of the two things the site
 * counts, call time and Emith requests, straight from the plan the admin configured (Dec 2026: the
 * old study tools' lines, flashcards, PDF summaries, tasks, calendar and classrooms, are gone; the
 * owner wants only what the site really offers). The details open as a white card with an ink
 * border (the same card as the home page). `inline` shows the card in the flow (phone menu).
 */
export function CreditsMeter({
  open: controlled,
  onOpenChange,
  inline,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  inline?: boolean;
}) {
  const ar = useUiLanguage() === "ar";
  const credits = ar ? "الرصيد" : "Credits";
  const plan = usePlan();
  const voice = useVoiceTime();
  const [own, setOwn] = useState(false);
  const open = controlled ?? own;
  const setOpen = useCallback(
    (next: boolean) => (onOpenChange ? onOpenChange(next) : setOwn(next)),
    [onOpenChange],
  );
  const box = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const inGroup = useInMenuGroup();
  useDismiss(open && !inline && !inGroup, () => setOpen(false), box);
  const trigger = useMenuTrigger({ id: "credits", open, onOpenChange: setOpen });

  const data = plan.data;

  const offer = data as { offer_name?: string | null; offer_expires_at?: string | null };
  const offerName = offer?.offer_name;
  const offerEnds = offer?.offer_expires_at;
  const daysLeft = offerEnds
    ? Math.max(0, Math.ceil((new Date(offerEnds).getTime() - Date.now()) / 86_400_000))
    : null;

  // A plan with no call time shows no clock (nothing to run out of).
  const noTime = !!voice.data && !voice.data.unlimited && !voice.data.limitSeconds;
  // The chip's colour follows the call time only (Emith requests have their own warnings).
  const level: "ok" | "low" | "out" =
    voice.seconds !== undefined && voice.seconds !== null && !noTime
      ? voice.seconds === 0
        ? "out"
        : voice.seconds <= 300
          ? "low"
          : "ok"
      : "ok";
  const short =
    voice.isError || noTime
      ? "—"
      : voice.seconds === undefined
        ? "…"
        : voiceTimeLabel(voice.seconds);

  const body = (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="rh-card-title">
          {!data ? "Credits" : plan.isAdmin ? "Admin" : `${plan.planName} plan`}
        </p>
        {plan.isAdmin && <span className="rh-badge">All tools open</span>}
      </div>

      <VoiceTime />
      <EmithRequests />
      {offerName && (
        <div className="rh-offer">
          <p className="font-bold">{offerName} is active</p>
          {daysLeft !== null && (
            <p>
              {daysLeft} {daysLeft === 1 ? "day" : "days"} left on this offer
            </p>
          )}
        </div>
      )}

      <Link to="/pricing" onClick={() => setOpen(false)} className="rh-btn rh-wide">
        See plans
      </Link>
    </>
  );

  const card = (
    <div
      id={panelId}
      className={`rh-card rh-credits ${inline ? "rh-card-inline" : ""}`}
      aria-label="Your credits"
    >
      {body}
    </div>
  );

  if (inline) {
    return (
      <div ref={box}>
        <button
          type="button"
          data-rh-trigger
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls={panelId}
          className="rh-item"
        >
          <Clock3 size={17} aria-hidden="true" />
          {credits} <span className="rh-item-dim">· {short}</span>
        </button>
        {open && card}
      </div>
    );
  }

  return (
    <div className="relative" ref={box}>
      <button
        ref={trigger.ref}
        type="button"
        data-rh-trigger
        onClick={trigger.onClick}
        onPointerEnter={trigger.onPointerEnter}
        onKeyDown={trigger.onKeyDown}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        data-open={open ? "true" : "false"}
        aria-label={`${credits} · ${voice.isError ? (ar ? "الوقت غير متاح" : "Time unavailable") : short}`}
        className="rh-credits-chip"
      >
        <Clock3 size={17} aria-hidden="true" />
        <span dir="ltr" className="rh-chip-time" data-level={level}>
          {short}
        </span>
      </button>
      <MenuPanel
        id="credits"
        open={open}
        panelId={panelId}
        width={320}
        label="Your credits"
        fallbackClassName="rh-card"
      >
        <div className="rh-credits">{body}</div>
      </MenuPanel>
    </div>
  );
}

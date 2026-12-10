// Emith top-ups on the pricing page (Dec 2026): Emith requests bought on top of a plan's monthly
// ones, for subscribers, in any amount and as often as the learner likes. A grey card in the plans'
// colour: Emith (the home page's pixel-art study partner) stands at the start, the text in the
// middle, and a white builder at the end: − / + around the amount, a meter of steps (250 requests
// each; tap, drag or use the keys), the price that follows it, and the ink pill. Emith cheers on
// hover and when the amount changes. Tablets: Emith peeks over the top end corner; phones: the
// builder drops under the text.
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowRight, Check, Minus, Plus, Zap } from "lucide-react";
import { clampSteps, maxSteps, packPrice, stepsTotal, type EmithPack } from "@/lib/emith-packs";
import "./emith-top-up-card.css";

const count = (n: number) => n.toLocaleString("en-US");

export function EmithTopUpCard({
  pack,
  boardRequests,
  cta,
  note,
  onBuy,
}: {
  pack: EmithPack;
  /** Requests one board in a call takes (5). */
  boardRequests: number;
  cta: string;
  /** A short line for who cannot buy yet (a free plan). */
  note?: string;
  /** Buy this many steps of the pack. */
  onBuy: (steps: number) => void;
}) {
  const most = maxSteps(pack);
  const [steps, setSteps] = useState(1);
  const [cheer, setCheer] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const total = stepsTotal(pack, steps);
  const price = packPrice(total);
  const boards = Math.floor(total.requests / Math.max(1, boardRequests));

  // A function of the current amount, so quick taps each count.
  const choose = (next: (current: number) => number) => {
    setSteps((current) => clampSteps(pack, next(current)));
    setCheer(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCheer(false), 900);
  };

  return (
    <section className="et" aria-labelledby="et-name" data-cheer={cheer}>
      <span className="et-emith" aria-hidden="true">
        <img
          className="et-emith-idea"
          src="/media/home/emith/emith-idea.webp"
          alt=""
          width={568}
          height={694}
          loading="lazy"
          decoding="async"
        />
        <img
          className="et-emith-cheer"
          src="/media/home/emith/emith-cheer.webp"
          alt=""
          width={568}
          height={694}
          loading="lazy"
          decoding="async"
        />
      </span>

      <div className="et-text">
        <p className="et-kicker">
          <span className="et-pill">
            <Zap size={14} strokeWidth={1.75} aria-hidden="true" />
            Add-on
          </span>
          <span className="et-quiet">For subscribers</span>
        </p>
        <h2 id="et-name" className="et-name">
          Emith top-up
        </h2>
        <p className="et-line" dir="auto">
          Ran out before the 1st? Add as many Emith requests as you need, and come back for more
          whenever you like.
        </p>
        <ul className="et-facts">
          <li dir="auto">
            <Check strokeWidth={2.4} aria-hidden="true" />
            Used after your monthly requests
          </li>
          <li dir="auto">
            <Check strokeWidth={2.4} aria-hidden="true" />
            Kept while you're subscribed
          </li>
          <li dir="auto">
            <Check strokeWidth={2.4} aria-hidden="true" />
            Buy again any time
          </li>
        </ul>
        {note && <p className="et-note">{note}</p>}
      </div>

      <div className="et-panel">
        <p className="et-panel-head">
          <span id="et-how" dir="auto">
            How many?
          </span>
          <span dir="auto">
            <b>{packPrice(pack)}</b> for every {count(pack.requests)}
          </span>
        </p>
        <div className="et-step">
          <button
            type="button"
            className="et-step-btn"
            aria-label={`${count(pack.requests)} fewer`}
            disabled={steps <= 1}
            onClick={() => choose((n) => n - 1)}
          >
            <Minus size={18} strokeWidth={2} aria-hidden="true" />
          </button>
          <p className="et-amount" aria-live="polite">
            <b>{count(total.requests)}</b>
            <span dir="auto">Emith requests</span>
          </p>
          <button
            type="button"
            className="et-step-btn"
            aria-label={`${count(pack.requests)} more`}
            disabled={steps >= most}
            onClick={() => choose((n) => n + 1)}
          >
            <Plus size={18} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
        <div className="et-meter">
          <input
            className="et-range"
            type="range"
            min={1}
            max={most}
            step={1}
            value={steps}
            aria-labelledby="et-how"
            aria-valuetext={`${count(total.requests)} Emith requests, ${price}`}
            onChange={(e) => {
              const value = Number(e.currentTarget.value);
              choose(() => value);
            }}
          />
          <div className="et-bars" style={{ "--et-steps": most } as CSSProperties}>
            {Array.from({ length: most }, (_, i) => (
              <i key={i} data-on={i < steps} />
            ))}
          </div>
        </div>
        <p className="et-scale" aria-hidden="true">
          <span>{count(pack.requests)}</span>
          <span>{count(pack.requests * most)}</span>
        </p>
        <div className="et-foot">
          <p className="et-price">
            <b>{price}</b>
            <span dir="auto">{count(boards)} boards in calls</span>
          </p>
          <button type="button" className="et-buy" onClick={() => onBuy(steps)}>
            {cta}
            <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}

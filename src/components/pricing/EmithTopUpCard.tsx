// Emith top-ups on the pricing page (Dec 2026): Emith requests bought once, on top of a plan's
// monthly ones, for subscribers. A wide card under the plans, like Books Reader's, in the page's
// language (24px corners, 16px figure tiles, the pill, the grotesk) but in Uzyra's soft blue with
// a faint blue dot field, so it reads as an add-on, not a plan. Emith (the home page's pixel-art
// study partner) stands on the side with her idea and cheers on hover. A bar shows the top-up
// landing on top of a month's requests; it fills in once, when the card comes into view.
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowRight, Zap } from "lucide-react";
import "./emith-top-up-card.css";

const count = (n: number) => n.toLocaleString("en-US");

export function EmithTopUpCard({
  requests,
  price,
  perRequest,
  boards,
  base,
  cta,
  note,
  onBuy,
}: {
  /** Requests in the top-up. */
  requests: number;
  /** "$3". */
  price: string;
  /** "1.2¢". */
  perRequest: string;
  /** Boards in calls the top-up pays for (5 requests each). */
  boards: number;
  /** The plan the bar compares with: the learner's own, or the first paid plan. */
  base: { name: string; requests: number } | null;
  cta: string;
  /** A short line under the button (who can buy). */
  note?: string;
  onBuy: () => void;
}) {
  const meter = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const node = meter.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setInView(true);
        watch.disconnect();
      },
      { threshold: 0.6 },
    );
    watch.observe(node);
    return () => watch.disconnect();
  }, []);
  // The top-up's share of the bar: against the plan's month when there is one.
  const share = base && base.requests > 0 ? requests / (base.requests + requests) : 1 / 3;

  return (
    <section className="et" aria-labelledby="et-name">
      <div className="et-main">
        <p className="et-kicker">
          <span className="et-pill">
            <Zap size={14} strokeWidth={1.75} aria-hidden="true" />
            Add-on
          </span>
          <span className="et-pill et-pill-quiet">For subscribers</span>
        </p>
        <h2 id="et-name" className="et-name">
          Top up Emith
        </h2>
        <p className="et-tagline" dir="auto">
          Ran out before the 1st? Add {count(requests)} Emith requests in one go. They are used
          after your monthly ones and don't expire while you're subscribed.
        </p>
        <div className="et-tiles">
          <div className="et-tile">
            <b>{count(requests)}</b>
            <span>Emith requests</span>
          </div>
          <div className="et-tile">
            <b>{perRequest}</b>
            <span>a request</span>
          </div>
          <div className="et-tile">
            <b>{count(boards)}</b>
            <span>boards in calls</span>
          </div>
        </div>
        <div
          ref={meter}
          className="et-meter"
          data-in={inView ? "on" : undefined}
          style={{ "--et-share": share } as CSSProperties}
        >
          <div className="et-bar" aria-hidden="true">
            <i className="et-bar-month" />
            <i className="et-bar-top" />
          </div>
          <p className="et-legend">
            <span dir="auto">
              {base ? `${base.name}: ${count(base.requests)} a month` : "Your monthly requests"}
            </span>
            <span className="et-legend-top" dir="auto">
              +{count(requests)} top-up
            </span>
          </p>
        </div>
      </div>

      <div className="et-side">
        <div className="et-emith" aria-hidden="true">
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
        </div>
        <p className="et-price">
          <span>{price}</span>
          <small>once</small>
        </p>
        <button type="button" className="et-buy" onClick={onBuy}>
          {cta}
          <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
        </button>
        {note && <p className="et-note">{note}</p>}
      </div>
    </section>
  );
}

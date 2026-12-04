// Emith top-ups on the pricing page (Dec 2026): Emith requests bought once, on top of a plan's
// monthly ones, for subscribers. Drawn as a ticket under the plans: a grey body in the plans' own
// card colour (Emith, the title, one line, three short facts) and a blue stub with the price and a
// white pill, torn along a dashed seam with two notches. Emith (the home page's pixel-art study
// partner) stands on the body's bottom edge with her idea, her bulb above the card, and cheers on
// hover. On phones the stub drops under the body and Emith peeks over the top corner.
import { ArrowRight, Check, Zap } from "lucide-react";
import "./emith-top-up-card.css";

const count = (n: number) => n.toLocaleString("en-US");

export function EmithTopUpCard({
  requests,
  price,
  boards,
  cta,
  note,
  onBuy,
}: {
  /** Requests in the top-up. */
  requests: number;
  /** "$3". */
  price: string;
  /** Boards in calls the top-up pays for (5 requests each). */
  boards: number;
  cta: string;
  /** A short line for who cannot buy yet (a free plan). */
  note?: string;
  onBuy: () => void;
}) {
  return (
    <section className="et" aria-labelledby="et-name">
      <div className="et-ticket">
        <div className="et-body">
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
            Used up your Emith requests before the 1st? Add {count(requests)} more in one go.
          </p>
          <ul className="et-facts">
            <li dir="auto">
              <Check size={14} strokeWidth={2} aria-hidden="true" />
              {count(requests)} Emith requests
            </li>
            <li dir="auto">
              <Check size={14} strokeWidth={2} aria-hidden="true" />
              {count(boards)} boards in calls
            </li>
            <li dir="auto">
              <Check size={14} strokeWidth={2} aria-hidden="true" />
              Kept while you're subscribed
            </li>
          </ul>
          {note && <p className="et-note">{note}</p>}
        </div>
        <div className="et-stub">
          <p className="et-price">
            <span>{price}</span>
            <small>once</small>
          </p>
          <button type="button" className="et-buy" onClick={onBuy}>
            {cta}
            <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>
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
    </section>
  );
}

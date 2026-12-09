/**
 * How the study page fills its guide pane (Dec 2026). The guide's writer splits a lesson into
 * slides, and the page used to show one slide at a time: a short slide (one small table) left half
 * the pane empty. Now the pane is filled like a page of a book: as many of the guide's parts as fit
 * the pane's height, in order, then the next page. A list or a table may go on over the next page
 * between two of its lines (its heading shown again over the rest); a line, a section without
 * lines, the intro or the closing notes is never cut. A slide's title goes with its first part on
 * a page.
 *
 * Pure, so it is tested on its own (guide-pages.test.ts); GuideFrame.tsx measures the parts.
 */

/**
 * One part of the guide: the slide it belongs to, its height with its margins and, for a line of a
 * list or a table, the section (`group`) it belongs to.
 */
export type GuidePart = { slide: number; height: number; group?: number };

/**
 * Packs the parts into pages that fit `room` (the height for parts on a page, under the guide's
 * own title). `titles[n]` is the height of slide n's title, counted once on every page that shows
 * a part of that slide; `heads[g]` the height of section g around its lines (its heading, a
 * table's head), counted once on every page that shows a line of it. A part taller than a whole
 * page gets a page of its own (that page scrolls). Returns the parts' indices for each page; never
 * an empty page.
 */
export function packPages(
  parts: GuidePart[],
  titles: number[],
  room: number,
  heads: number[] = [],
): number[][] {
  if (!parts.length) return [];
  if (!Number.isFinite(room) || room <= 0) {
    // Nothing to measure against: one page per slide, as before.
    const bySlide = new Map<number, number[]>();
    parts.forEach((part, index) => {
      bySlide.set(part.slide, [...(bySlide.get(part.slide) ?? []), index]);
    });
    return [...bySlide.values()];
  }
  const pages: number[][] = [];
  let page: number[] = [];
  let used = 0;
  let slideOnPage = -1;
  let groupOnPage: number | undefined;
  /** The part's height with the titles it brings onto the page. */
  const cost = (part: GuidePart) =>
    (part.slide === slideOnPage ? 0 : (titles[part.slide] ?? 0)) +
    (part.group === undefined || part.group === groupOnPage ? 0 : (heads[part.group] ?? 0)) +
    part.height;
  parts.forEach((part, index) => {
    if (page.length && used + cost(part) > room) {
      pages.push(page);
      page = [];
      used = 0;
      slideOnPage = -1;
      groupOnPage = undefined;
    }
    used += cost(part);
    slideOnPage = part.slide;
    groupOnPage = part.group;
    page.push(index);
  });
  if (page.length) pages.push(page);
  return pages;
}

/** The slides a page shows, in order, each once (for the page switcher's label). */
export function pageSlides(parts: GuidePart[], page: number[]): number[] {
  const out: number[] = [];
  for (const index of page) {
    const slide = parts[index]?.slide;
    if (slide !== undefined && !out.includes(slide)) out.push(slide);
  }
  return out;
}

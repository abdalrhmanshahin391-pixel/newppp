// Between a place in the page's layer text (start/end, see src/lib/book-highlights.ts) and the
// words on screen: the text layer's pieces, one after another, are exactly that text.

/** Where a selection starts and ends in the layer's text (null when it is not in the layer). */
export function rangeOffsets(
  layer: HTMLElement,
  range: Range,
): { start: number; end: number } | null {
  if (!layer.contains(range.commonAncestorContainer)) return null;
  const before = layer.ownerDocument.createRange();
  before.selectNodeContents(layer);
  before.setEnd(range.startContainer, range.startOffset);
  const start = before.toString().length;
  const end = start + range.toString().length;
  return end > start ? { start, end } : null;
}

/** The words of [start, end) in the layer, as a range (null when the layer is shorter). */
export function layerRange(layer: HTMLElement, start: number, end: number): Range | null {
  const doc = layer.ownerDocument;
  const walker = doc.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
  const range = doc.createRange();
  let at = 0;
  let begun = false;
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const length = node.data.length;
    if (!begun && start < at + length) {
      range.setStart(node, start - at);
      begun = true;
    }
    if (begun && end <= at + length) {
      range.setEnd(node, end - at);
      return range;
    }
    at += length;
  }
  return null;
}

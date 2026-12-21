// Bold and highlight for the coach's announcements and messages. The text is stored as plain
// words with two marks: **bold** and ==highlight==. A mark with no partner shows as typed, so
// nothing a coach writes is ever lost or hidden.

export type Span = { text: string; bold: boolean; highlight: boolean };
export type Mark = 'bold' | 'highlight';

const TOKEN: Record<Mark, string> = { bold: '**', highlight: '==' };

/** Splits text into runs of plain, bold and highlighted words. */
export function parseRichText(text: string): Span[] {
  // Find which marks have a partner, so a lone ** or == stays as typed.
  const open: { bold: number[]; highlight: number[] } = { bold: [], highlight: [] };
  const paired = new Set<number>();
  for (let i = 0; i < text.length - 1; i++) {
    const two = text.slice(i, i + 2);
    const mark: Mark | null = two === '**' ? 'bold' : two === '==' ? 'highlight' : null;
    if (!mark) continue;
    const stack = open[mark];
    if (stack.length) {
      paired.add(stack.pop() as number);
      paired.add(i);
    } else {
      stack.push(i);
    }
    i++;
  }

  const spans: Span[] = [];
  let bold = false;
  let highlight = false;
  let run = '';
  const flush = () => {
    if (!run) return;
    const last = spans[spans.length - 1];
    if (last && last.bold === bold && last.highlight === highlight) last.text += run;
    else spans.push({ text: run, bold, highlight });
    run = '';
  };
  for (let i = 0; i < text.length; i++) {
    if (paired.has(i)) {
      flush();
      if (text[i] === '*') bold = !bold;
      else highlight = !highlight;
      i++;
      continue;
    }
    run += text[i];
  }
  flush();
  return spans;
}

/** The words without any marks, for previews, pushes and screen readers. */
export const plainText = (text: string) => parseRichText(text).map((s) => s.text).join('');

export type Selection = { start: number; end: number };

/**
 * Puts a mark around the selected words, or takes it off if they already have it.
 * Spaces at the edges of the selection stay outside the mark. With nothing selected, it adds
 * an empty pair and puts the cursor between them.
 */
export function toggleMark(text: string, selection: Selection, mark: Mark): { text: string; selection: Selection } {
  const token = TOKEN[mark];
  let start = Math.max(0, Math.min(selection.start, selection.end, text.length));
  let end = Math.min(text.length, Math.max(selection.start, selection.end));
  while (start < end && /\s/.test(text[start])) start++;
  while (end > start && /\s/.test(text[end - 1])) end--;

  // Already marked: the token sits just outside the selection, or the selection includes it.
  if (text.slice(start - token.length, start) === token && text.slice(end, end + token.length) === token) {
    const next = text.slice(0, start - token.length) + text.slice(start, end) + text.slice(end + token.length);
    return { text: next, selection: { start: start - token.length, end: end - token.length } };
  }
  const inner = text.slice(start, end);
  if (inner.length >= token.length * 2 && inner.startsWith(token) && inner.endsWith(token)) {
    const next = text.slice(0, start) + inner.slice(token.length, -token.length) + text.slice(end);
    return { text: next, selection: { start, end: end - token.length * 2 } };
  }

  const next = text.slice(0, start) + token + inner + token + text.slice(end);
  return { text: next, selection: { start: start + token.length, end: end + token.length } };
}

/** True when the text uses bold or highlight anywhere. */
export const hasMarks = (text: string) => parseRichText(text).some((s) => s.bold || s.highlight);

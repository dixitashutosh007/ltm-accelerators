/**
 * Shared PDF renderer: a bar group (a subheading and its score bars) moves to the next page whole (CQ12) and is never dropped.
 *
 * pdfmake reports every position inside an unbreakable block as the place where the block starts, and it cannot split such a
 * block: when a page break falls inside one, it keeps only the block's first page. The heading rule (M7 D7) saw the group's
 * subheading "start" in the last inch of a page and put a page break before it, inside the block, so the subheading and its
 * bars disappeared and a blank page took their place. Found by the Cost IQ WP2 B-1 regression comparison (13 Dec 2026), where
 * a measured-licence report lost its value-management scores; reproduced on main at bc66c26 by the renderer alone.
 *
 * Each sweep moves the group down a page one line at a time, across the bottom of the page, so some layouts start it in the
 * last inch; the test checks the sweep did reach that condition.
 */
import { describe, expect, it } from 'vitest';
import { renderPdf } from '../src/report/pdf';
import type { Block, ReportDocument } from '../src/report/model';

const BARS = ['Business alignment', 'Investment effectiveness', 'Benefits realisation', 'Technology productivity', 'Strategic agility', 'Business satisfaction'];
const CONTENT = /^(Filler line|Scores by dimension|Value management|After the bars\.|40 \/ 100)/;
/** The page's bottom margin (pdf.ts pageMargins) and the heading rule's last inch, in points from the foot of the page. */
const BOTTOM_MARGIN = 56, LAST_INCH = 72;

/** One section: `fillers` one-line paragraphs, a bar group under its subheading, and a closing paragraph. */
function doc(fillers: number, layout: 'brief' | undefined): ReportDocument {
  const blocks: Block[] = [
    ...Array.from({ length: fillers }, (_, k): Block => ({ kind: 'paragraph', segs: ['Filler line ', { text: String(k + 1), ref: true }, '.'] })),
    { kind: 'subheading', text: 'Value management' },
    { kind: 'bars', max: 100, items: BARS.map(label => ({ label, value: 40, tone: 'weak', shown: [{ text: '40 / 100', ref: true }] })) },
    { kind: 'paragraph', segs: ['After the bars.'] }
  ];
  return {
    meta: {
      platform: 'LTM Vantage · Responsible Advisory', product: 'Renderer test', title: 'Bar groups at a page boundary', subtitle: 'Kept whole, never dropped',
      client: 'Example Client', preparedBy: 'LTM', dataProvidedBy: 'Example Client', date: '2026-12-13', version: 'test', view: 'client', footer: 'Renderer test · Confidential',
      ...(layout ? { layout } : {})
    },
    sections: [{ id: 'scores', title: 'Scores by dimension', blocks }]
  };
}

interface Line { page: number; y: number; text: string }

/** Every non-blank text run in the rendered PDF, with its page and its height above the foot of the page. */
async function render(d: ReportDocument): Promise<{ pages: number; lines: Line[] }> {
  const pdfjs: any = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await renderPdf(d)), verbosity: 0 }).promise;
  const lines: Line[] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    for (const item of (await (await pdf.getPage(n)).getTextContent()).items as Array<{ str: string; transform: number[] }>) {
      if (item.str.trim()) lines.push({ page: n, y: item.transform[5], text: item.str.trim() });
    }
  }
  return { pages: pdf.numPages, lines };
}

describe.each([
  // The 27 brief layouts of the original reproduction (2 of them lost the group on main at bc66c26), then a page of full-report layouts.
  { name: 'CIO brief layout', layout: 'brief' as const, from: 30, to: 56 },
  { name: 'full report layout', layout: undefined, from: 30, to: 76 }
])('shared PDF renderer, $name: a bar group at a page boundary', ({ layout, from, to }) => {
  it('is kept whole with its subheading, is never dropped, and leaves no blank page in its place', async () => {
    let reachedLastInch = 0;
    for (let n = from; n <= to; n++) {
      const { pages, lines } = await render(doc(n, layout));
      const where = (t: string) => lines.filter(l => l.text === t).map(l => l.page);
      // The subheading, every bar and the paragraph after the group are all there, once each.
      expect(where('Value management'), `fillers ${n}`).toHaveLength(1);
      for (const label of BARS) expect(where(label), `fillers ${n}: ${label}`).toEqual(where('Value management'));
      expect(where('After the bars.'), `fillers ${n}`).toHaveLength(1);
      // No blank page inside the content: every page from the section's first to its last carries some of it. (An empty page
      // after the closing paragraph, when that paragraph ends right at the bottom margin, is a separate pdfmake behaviour that
      // also happens with paragraphs alone; it is not this defect and this fix does not change it.)
      const withContent = [...new Set(lines.filter(l => CONTENT.test(l.text) || BARS.includes(l.text)).map(l => l.page))];
      for (let p = Math.min(...withContent); p <= Math.max(...withContent); p++) expect(withContent.includes(p), `fillers ${n}: page ${p} of ${pages} is blank`).toBe(true);
      // Did this layout start the group in the last inch of a page, the condition that dropped it? Then it moved whole.
      const fillers = lines.filter(l => l.text.startsWith('Filler line'));
      const lastFiller = fillers[fillers.length - 1];
      if (lastFiller.y < BOTTOM_MARGIN + LAST_INCH && where('Value management')[0] === lastFiller.page + 1) reachedLastInch++;
    }
    expect(reachedLastInch, 'the sweep must start the group in the last inch of a page at least once').toBeGreaterThan(0);
  }, 120_000);
});

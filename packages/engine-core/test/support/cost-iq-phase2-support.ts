/** Shared helpers for the Phase 2 tests: build a report, run the shared report checks and return its text. */
import { costIqReport, indicativeFor, type CostIqReportInput, type CostIqResult } from '../../src/accelerators/cost-iq/report';
import { checkCostIqReport } from '../../src/report-checks/accelerators';
import { walkSegments, type ReportDocument } from '../../src/report/model';

export { costIqReport, indicativeFor, type CostIqReportInput, type CostIqResult };

const textOf = (doc: ReportDocument) => {
  const out: string[] = [];
  walkSegments(doc, s => out.push(typeof s === 'string' ? s : s.text));
  for (const s of doc.sections) { out.push(s.title); for (const b of s.blocks) if (b.kind === 'subheading') out.push(b.text); }
  return out.join(' ');
};

export function checkReportInput(i: CostIqReportInput, view: 'client' | 'consultant') {
  const doc = costIqReport(i, { client: 'Example Client', preparedBy: 'LTM consultant', dataProvidedBy: 'Example Client', view });
  return { doc, failures: checkCostIqReport(doc, i, view, '2026-11-30').failures, text: textOf(doc) };
}

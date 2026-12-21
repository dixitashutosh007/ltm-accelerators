/**
 * What the consultant page needs to ask the questions, built from the catalogue with no scoring data: no weights,
 * maturity levels, applicability rules or targets. Written to Accelerators/assets/well-architected-iq/questions.json
 * by scripts/build-well-architected-iq-questions.ts; a test keeps the asset in step with the catalogue. Which
 * questions a set-up asks comes from the server-side plan, exported here as plain lists per mode and scope.
 */
import { catalogue, OPTION_RULE } from './catalogue';
import { AI_USES, INDUSTRIES, REGIONS, questionPlan, ENGINE_VERSION, type Mode, type Scope } from './evaluate';

const CONTROL = new Map(catalogue.controls.map(c => [c.id, c]));

export function pageSchema() {
  const ai = catalogue.pillars.find(p => p.applicability)!;
  const plans: Record<string, Record<string, string[]>> = {};
  for (const mode of ['executive', 'workshop'] as Mode[]) for (const scope of ['estate', 'workload'] as Scope[]) {
    plans[`${mode}/${scope}`] = Object.fromEntries(AI_USES.map(aiUse => [aiUse, questionPlan({ mode, scope, aiUse }).questions.map(q => q.id)]));
  }
  return {
    catalogueVersion: catalogue.version,
    catalogueStatus: catalogue.status,
    engineVersion: ENGINE_VERSION,
    optionRule: OPTION_RULE,
    industries: INDUSTRIES,
    regions: REGIONS,
    aiProfile: { question: ai.applicability!.question, options: ai.applicability!.options.map(o => ({ id: o.id, label: o.label, effect: o.effect })), unknownEffect: ai.applicability!.unknownEffect },
    pillars: catalogue.pillars.map(p => ({ id: p.id, name: p.name, cioQuestion: p.cioQuestion })),
    controls: catalogue.controls.map(c => ({ id: c.id, pillar: c.pillar, area: c.area, title: c.title, statement: c.statement })),
    questions: catalogue.questions.map(q => ({
      id: q.id, control: q.control, type: q.type, text: q.text,
      ...(q.help ? { help: q.help } : {}),
      ...(q.type === 'objective' ? { options: q.options.map(o => ({ id: o.id, label: o.label })) }
        // A rating is given against the control's level descriptions, 0 to 4 in order.
        : { levels: CONTROL.get(q.control)!.maturity.map(m => m.anchor) }),
      ...(q.notApplicable ? { naHint: q.notApplicable.when, ...(q.notApplicable.perCloudOnly ? { naPerCloudOnly: true } : {}) } : {}),
      ...(q.followUps ? {
        followUps: q.followUps.map(f => ({
          id: f.id, text: f.text, askWhen: f.askWhen, options: f.options.map(o => ({ id: o.id, label: o.label }))
        }))
      } : {})
    })),
    plans
  };
}

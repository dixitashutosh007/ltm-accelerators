/**
 * Cost IQ AI narrative worker (CQ8, CQ10 finding F1): runs the model call that the API function started, outside the API's
 * 30-second limit, and stores the outcome on the assessment. Invoked only by the narrative API function (asynchronous
 * invocation); it has no HTTP route and no caller identity, so the API function has already checked who asked.
 * WP3 review: it reads the assessment and sets its narrativeJson, nothing more (outcome-store.ts; enforced in IAM), and only
 * while the job's generation token is still the assessment's (finding 5); otherwise it exits without writing.
 */
import { aiConfig, bedrockNarrativeModel } from '../_shared/bedrock-narrative';
import { deployedNarrativeWorkerStore } from '../cost-iq-narrative/outcome-store';
import { runGeneration, type NarrativeJob } from '../cost-iq-narrative/handler';

export const handler = async (job: NarrativeJob) => {
  const cfg = aiConfig();
  if (!cfg.enabled) { console.warn('[CostIqNarrative] worker started while the service is off', { requestId: job?.requestId }); return; }
  if (!job || typeof job.assessmentId !== 'string' || typeof job.generationId !== 'string') { console.error('[CostIqNarrative] worker started without a job'); return; }
  await runGeneration(deployedNarrativeWorkerStore(), { model: () => bedrockNarrativeModel(cfg) }, job);
};

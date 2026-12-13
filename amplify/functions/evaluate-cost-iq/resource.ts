import { defineFunction } from '@aws-amplify/backend';
import { ALLOWED_ORIGINS } from '../../config';

// Scoring only. The AI narrative is the shared Bedrock service (cost-iq-narrative), not this function (CQ8).
export const evaluateCostIqFunction = defineFunction({
  name: 'evaluate-cost-iq',
  entry: './handler.ts',
  // Logs are kept for one year, as in every other Cost IQ service (the AI narrative's prompt and output log, S9 item 5,
  // included) and the API access logs. Without this, Lambda's default log group keeps them forever.
  // scripts/check-backend-synth.cjs checks every Cost IQ function.
  logging: { retention: '1 year' },
  environment: {
    ALLOWED_ORIGINS: ALLOWED_ORIGINS.join(',')
  }
});

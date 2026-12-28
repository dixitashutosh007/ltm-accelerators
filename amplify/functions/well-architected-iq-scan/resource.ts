import { defineFunction } from '@aws-amplify/backend';
import { ALLOWED_ORIGINS } from '../../config';

// The live connector's API (Well-Architected IQ W6a). Deployed only when live scans are switched on (amplify/backend.ts).
export const wellArchitectedIqScanFunction = defineFunction({
  name: 'well-architected-iq-scan',
  entry: './handler.ts',
  timeoutSeconds: 15,
  logging: { retention: '1 year' },
  environment: {
    ALLOWED_ORIGINS: ALLOWED_ORIGINS.join(',')
  }
});

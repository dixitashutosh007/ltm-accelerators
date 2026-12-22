import { defineFunction } from '@aws-amplify/backend';
import { ALLOWED_ORIGINS } from '../../config';

/** The Well-Architected IQ report PDF and backlog CSV (W4). Rendering the PDF needs more memory and time than scoring. */
export const wellArchitectedIqReportFunction = defineFunction({
  name: 'well-architected-iq-report',
  entry: './handler.ts',
  timeoutSeconds: 30,
  memoryMB: 1024,
  logging: { retention: '1 year' },
  environment: {
    ALLOWED_ORIGINS: ALLOWED_ORIGINS.join(',')
  }
});

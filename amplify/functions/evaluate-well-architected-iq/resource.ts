import { defineFunction } from '@aws-amplify/backend';
import { ALLOWED_ORIGINS } from '../../config';

export const evaluateWellArchitectedIqFunction = defineFunction({
  name: 'evaluate-well-architected-iq',
  entry: './handler.ts',
  logging: { retention: '1 year' },
  environment: {
    ALLOWED_ORIGINS: ALLOWED_ORIGINS.join(',')
  }
});

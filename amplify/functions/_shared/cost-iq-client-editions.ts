/**
 * Cost IQ client editions, held for counsel review (owner decision of 14 Dec 2026, Sales Preview condition 3).
 *
 * The client edition of the report, the CIO brief and the client backlog CSV are documents meant to be handed to a client.
 * Their data notice and disclaimer have not been read by counsel, so the report service refuses them unless the deployment
 * says otherwise: COST_IQ_CLIENT_EDITIONS (set from LTM_COST_IQ_CLIENT_EDITIONS in amplify/config.ts) must be exactly
 * "enabled". Anything else, including a missing or misspelt value, keeps them off. Consultant editions are not affected.
 *
 * Server-side only: nothing in the request (body, query, headers or claimed roles) is read here. The page reflects the
 * refusal, but the refusal is this check.
 */
export const CLIENT_EDITION_REFUSAL = {
  error: 'client_edition_pending_counsel_review',
  message: 'Client editions (the client report, the CIO brief and the client backlog) are not issued yet: they are pending counsel review. The consultant edition is available to LTM consultants.'
} as const;

export const clientEditionsEnabled = (): boolean => String(process.env.COST_IQ_CLIENT_EDITIONS ?? '').trim().toLowerCase() === 'enabled';

/**
 * Cost IQ release control (Phase 2, increment 1: D4). The release manifest declares `failClosedBeforeApprovedBundle`; this
 * enforces it on every Cost IQ service (scoring and questions, save and complete, evidence and links, report, narrative).
 *
 *   - An approved release serves every caller the accelerator access check let through.
 *   - A draft release serves everyone only where the deployment says it is a development environment
 *     (COST_IQ_RELEASE_ENVIRONMENT=development). Anywhere else it serves only the addresses on the server-side pilot
 *     allow-list (COST_IQ_DRAFT_RELEASE_USERS, comma-separated), matched against the address in the caller's verified token.
 *   - A missing or unrecognised environment counts as production; a missing allow-list is empty; a manifest that is missing,
 *     malformed or does not match the configuration the engine loads refuses everyone (release.cjs).
 *
 * Nothing in the request (body, query, headers other than the verified token) can widen this: browser flags and roles are
 * never read. The settings are deployment environment variables (amplify/config.ts), so they are not in the repository.
 */
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { caller } from './access';
import { validateRelease, type CostIqReleaseCheck } from '../../../packages/engine-core/src/accelerators/cost-iq/release.cjs';

export type ReleaseDecision =
  | { ok: true; check: Extract<CostIqReleaseCheck, { ok: true }>; via: 'approved' | 'development' | 'pilot' }
  | { ok: false; status: number; error: 'release_configuration_invalid' | 'release_not_approved'; message: string };

type ManifestSource = () => { manifest: unknown; bankStatus?: string | null } | undefined;
let manifestSource: ManifestSource = () => undefined;
/** Tests replace the manifest the gate validates, and may state the bank's status (null restores the bundled ones). */
export function setCostIqManifestSource(fn: ManifestSource | null) { manifestSource = fn ?? (() => undefined); }

const environment = () => (String(process.env.COST_IQ_RELEASE_ENVIRONMENT || '').trim().toLowerCase() === 'development' ? 'development' : 'production');
const pilotUsers = () => new Set(String(process.env.COST_IQ_DRAFT_RELEASE_USERS || '').split(',').map(e => e.trim().toLowerCase()).filter(e => e && e !== 'none'));

/** Whether this caller may use the Cost IQ release this build carries, and the release and versions if so. */
export function costIqRelease(event: APIGatewayProxyEventV2): ReleaseDecision {
  const src = manifestSource();
  const check = src === undefined ? validateRelease() : validateRelease(src.manifest, { bankStatus: src.bankStatus });
  if (!check.ok) {
    console.error('[cost-iq-release] release configuration invalid', { error: check.error });
    return { ok: false, status: 503, error: 'release_configuration_invalid', message: 'Cost IQ is unavailable: its release configuration could not be verified.' };
  }
  if (check.release.approved) return { ok: true, check, via: 'approved' };
  // The manifest itself says a draft may not run outside a permitted context; a draft that does not say so is refused too.
  if (environment() === 'development') return { ok: true, check, via: 'development' };
  const who = caller(event);
  if (who && pilotUsers().has(who.email)) return { ok: true, check, via: 'pilot' };
  console.warn('[cost-iq-release] draft release refused', { releaseId: check.release.releaseId, email: who?.email ?? null });
  return { ok: false, status: 403, error: 'release_not_approved', message: `Cost IQ ${check.release.releaseId} is a draft release, available only to pilot users. Contact the Cost IQ practice lead.` };
}

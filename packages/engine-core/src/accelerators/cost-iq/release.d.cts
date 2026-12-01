export interface CostIqComponentVersions {
  releaseId: string;
  methodologyVersion: string;
  engineVersion: string;
  findingCatalogueVersion: string;
  findingCalibrationVersion: string;
  opportunityGateVersion: string;
  indicativeLibraryVersion: string;
  consultantInputsVersion: string;
  nonCloudLibraryVersion: string;
  cioContextVersion: string;
  deliveryLibraryVersion: string;
  publishedReferencesVersion: string;
}
export interface CostIqRelease { releaseId: string; status: string; approved: boolean; failClosedBeforeApprovedBundle: boolean }
export type CostIqReleaseCheck = { ok: true; release: CostIqRelease; versions: CostIqComponentVersions } | { ok: false; error: string };
export const ENGINE_VERSION: string;
export const APPROVED: string;
export const RELEASE_MANIFEST: any;
export function componentVersions(): CostIqComponentVersions;
export function validateRelease(manifest?: unknown, opts?: { bankStatus?: string | null }): CostIqReleaseCheck;

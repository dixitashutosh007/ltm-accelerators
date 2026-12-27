/**
 * The public key of LTM's live connector (Well-Architected IQ W6a), for the services that score and report an assessment.
 * A bundle from the connector is accepted only with a signature that verifies against this key (engine: collector.ts,
 * checkBundle). The key is read from KMS once per container, and only for a request that carries a connector bundle
 * (GetPublicKey returns the key as DER SubjectPublicKeyInfo, so the signature is checked here, outside KMS: CLM-WAF-323).
 * With live scans off, WAIQ_SIGNING_KEY_ARN is not set, and a connector bundle is refused.
 */
import { KMSClient, GetPublicKeyCommand } from '@aws-sdk/client-kms';
import type { ConnectorKey } from '../../../packages/engine-core/src/accelerators/well-architected-iq';

export interface PublicKeyRead { keyId: string; spki: Uint8Array; keySpec?: string; keyUsage?: string; signingAlgorithms?: string[] }
export type PublicKeyReader = (keyArn: string) => Promise<PublicKeyRead>;

const kmsReader: PublicKeyReader = async keyArn => {
  const out = await new KMSClient({}).send(new GetPublicKeyCommand({ KeyId: keyArn }));
  if (!out.KeyId || !out.PublicKey) throw new Error('GetPublicKey returned no key');
  return { keyId: out.KeyId, spki: out.PublicKey, keySpec: out.KeySpec, keyUsage: out.KeyUsage, signingAlgorithms: out.SigningAlgorithms };
};
let reader: PublicKeyReader = kmsReader;
let cached: Promise<ConnectorKey[]> | null = null;
/** Tests replace the KMS read. */
export function setPublicKeyReader(r: PublicKeyReader | null) { reader = r ?? kmsReader; cached = null; }

export const carriesConnectorBundle = (body: unknown): boolean =>
  !!body && typeof body === 'object' && Array.isArray((body as any).bundles) && (body as any).bundles.some((b: any) => b && typeof b === 'object' && b.collectedBy === 'connector');

/**
 * The keys a connector bundle in this request may be signed with: none when live scans are off or no connector bundle is
 * present. Throws when the key cannot be read; the caller answers 503 rather than refuse a bundle it could not check.
 */
export async function connectorKeysFor(body: unknown): Promise<ConnectorKey[]> {
  const keyArn = process.env.WAIQ_SIGNING_KEY_ARN;
  if (!keyArn || !carriesConnectorBundle(body)) return [];
  cached ??= reader(keyArn).then(k => {
    if (k.keySpec !== 'ECC_NIST_P256' || k.keyUsage !== 'SIGN_VERIFY' || !(k.signingAlgorithms ?? []).includes('ECDSA_SHA_256'))
      throw new Error('the connector key is not an ECC_NIST_P256 signing key');
    return [{ keyId: k.keyId, spki: Buffer.from(k.spki).toString('base64') }];
  });
  try { return await cached; }
  catch (err) { cached = null; throw err; }
}

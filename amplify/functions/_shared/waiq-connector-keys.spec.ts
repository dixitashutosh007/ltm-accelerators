/** The connector's public key for scoring and reports (W6a): read once, only when needed, and only if it is the right kind. */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { generateKeyPairSync } from 'node:crypto';
import { connectorKeysFor, setPublicKeyReader, carriesConnectorBundle } from './waiq-connector-keys';

const ARN = 'arn:aws:kms:ap-south-1:000000000000:key/k1';
const pair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const spki = pair.publicKey.export({ format: 'der', type: 'spki' });
let reads = 0;
const good = async (keyArn: string) => { reads++; return { keyId: keyArn, spki: new Uint8Array(spki), keySpec: 'ECC_NIST_P256', keyUsage: 'SIGN_VERIFY', signingAlgorithms: ['ECDSA_SHA_256'] }; };
const connector = { bundles: [{ collectedBy: 'client' }, { collectedBy: 'connector' }] };
beforeEach(() => { reads = 0; process.env.WAIQ_SIGNING_KEY_ARN = ARN; setPublicKeyReader(good); });
afterEach(() => { delete process.env.WAIQ_SIGNING_KEY_ARN; setPublicKeyReader(null); });

describe('connectorKeysFor', () => {
  it('reads nothing for a request without a connector bundle, or with live scans off', async () => {
    expect(carriesConnectorBundle({ bundles: [{ collectedBy: 'client' }] })).toBe(false);
    expect(await connectorKeysFor({ bundles: [{ collectedBy: 'client' }] })).toEqual([]);
    expect(await connectorKeysFor(null)).toEqual([]);
    delete process.env.WAIQ_SIGNING_KEY_ARN;
    expect(await connectorKeysFor(connector)).toEqual([]);
    expect(reads).toBe(0);
  });
  it('reads the key once per container, as base64 DER', async () => {
    expect(await connectorKeysFor(connector)).toEqual([{ keyId: ARN, spki: Buffer.from(spki).toString('base64') }]);
    await connectorKeysFor(connector);
    expect(reads).toBe(1);
  });
  it('refuses a key that is not an ECC_NIST_P256 signing key, and retries after a failure', async () => {
    setPublicKeyReader(async k => ({ ...(await good(k)), keySpec: 'RSA_2048' }));
    await expect(connectorKeysFor(connector)).rejects.toThrow(/not an ECC_NIST_P256 signing key/);
    let fail = true;
    setPublicKeyReader(async k => { if (fail) throw new Error('throttled'); return good(k); });
    await expect(connectorKeysFor(connector)).rejects.toThrow('throttled');
    fail = false;
    expect((await connectorKeysFor(connector))[0].keyId).toBe(ARN);
  });
});

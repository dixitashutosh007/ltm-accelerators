/**
 * Writes the Well-Architected IQ page's question file (Accelerators/assets/well-architected-iq/questions.json) from the
 * catalogue. Run after changing the catalogue: npm run build:well-architected-iq-questions. CI fails when the file is
 * out of date. The file carries no scoring data (no weights, maturity levels, applicability rules or targets).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pageSchema } from '../packages/engine-core/src/accelerators/well-architected-iq/page-schema';

const out = fileURLToPath(new URL('../Accelerators/assets/well-architected-iq/questions.json', import.meta.url));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(pageSchema(), null, 2) + '\n');
console.log(`Wrote ${out}`);

// The AWS collector's read-only policy, offered for download beside the script (W3a).
import { awsReadPolicy, awsBillingPolicy, azureReadAccess, gcpReadAccess, ociReadPolicy } from '../packages/engine-core/src/accelerators/well-architected-iq/collector';
const policy = fileURLToPath(new URL('../Accelerators/assets/well-architected-iq/collectors/aws-read-policy.json', import.meta.url));
writeFileSync(policy, JSON.stringify(awsReadPolicy(), null, 2) + '\n');
console.log(`Wrote ${policy}`);
const azure = fileURLToPath(new URL('../Accelerators/assets/well-architected-iq/collectors/azure-read-access.json', import.meta.url));
writeFileSync(azure, JSON.stringify(azureReadAccess(), null, 2) + '\n');
console.log(`Wrote ${azure}`);
for (const [name, body] of [['aws-billing-policy.json', awsBillingPolicy()], ['gcp-read-access.json', gcpReadAccess()], ['oci-read-policy.json', ociReadPolicy()]] as const) {
  const file = fileURLToPath(new URL(`../Accelerators/assets/well-architected-iq/collectors/${name}`, import.meta.url));
  writeFileSync(file, JSON.stringify(body, null, 2) + '\n');
  console.log(`Wrote ${file}`);
}

'use strict';
const fs=require('fs');
const path=require('path');

const root=path.resolve(__dirname,'../packages/engine-core/src/accelerators/cost-iq');
const files=['canon/costiq-engine-v10.cjs','canon/config/master-v6.6.json','canon/config/finding-activation-calibration-v7.1.1.json','canon/config/opportunity-recommendation-gates-v7.1.0.json','canon/RELEASE_MANIFEST.json','evaluate.cjs','cio-context.cjs','cio-context.json'];
for(const f of files){if(!fs.existsSync(path.join(root,f)))throw new Error('Missing Cost IQ release artifact: '+f);}
const adapter=require(path.join(root,'evaluate.cjs'));
const m=adapter.metadata();
const q=adapter.questions();
const checks=[
 // One count, derived from the bank: the API, the metadata and the release manifest must agree (CQ3b).
 ['questions',q.questions.length===m.baseline.questions&&m.baseline.questions===adapter.RELEASE_MANIFEST.baseline.questions],
 ['dimensions',q.dimensions.length===18&&m.baseline.dimensions===adapter.RELEASE_MANIFEST.baseline.dimensions],
 ['findings',m.baseline.findings===40&&m.baseline.findings===adapter.RELEASE_MANIFEST.baseline.findings],
 ['recommendations',m.baseline.recommendations===20&&m.baseline.recommendations===adapter.RELEASE_MANIFEST.baseline.recommendations],
 ['no-finops-questions',!q.questions.some(x=>/^FIN-/.test(x.id))]
];
// WP2.1: the browser checks input with the same contract the server enforces; the served copy must be byte-identical and loaded.
const site=path.resolve(__dirname,'../Accelerators');
checks.push(['input-contract-browser-copy',fs.readFileSync(path.join(root,'input-contract.cjs')).equals(fs.readFileSync(path.join(site,'assets/cost-iq-input-contract.js')))]);
checks.push(['input-contract-loaded',fs.readFileSync(path.join(site,'cost-iq-v10.html'),'utf8').includes('<script src="/assets/cost-iq-input-contract.js"></script>')]);
// Phase 2 increment 1 (D1, D5): the manifest agrees with what the engine loads, and no component changed without a version.
const rel=require(path.join(root,'release.cjs')).validateRelease();
checks.push(['release-consistent',rel.ok===true]);
const lockCheck=require(path.join(root,'component-versions.cjs')).compare();
checks.push(['version-lock',!lockCheck.stale.length&&!lockCheck.unversioned.length&&!lockCheck.missing.length&&!lockCheck.extra.length]);
if(!rel.ok)console.error('Release invalid: '+rel.error);
if(lockCheck.unversioned.length)console.error('Changed without a version bump: '+lockCheck.unversioned.join(', '));
else if(lockCheck.stale.length)console.error('Version lock out of date (run node scripts/update-cost-iq-version-lock.cjs): '+lockCheck.stale.join(', '));
for(const [name,ok] of checks){if(!ok)throw new Error('Cost IQ validation failed: '+name);}
const empty=adapter.evaluateCostIq({answers:{}});
if(!empty || !empty.headlines || empty.headlines.costIQ!==null || empty.headlines.valueIQ!==null)throw new Error('Empty-assessment contract failed');
const neutral={};
for(const x of q.questions){if(x.required!==false && x.active!==false && x.interaction==='true-false')neutral[x.id]=false;}
console.log(JSON.stringify({status:'PASS',checks:checks.length,metadata:m.baseline,emptyHeadlines:empty.headlines,release:rel.release,versions:rel.versions},null,2));

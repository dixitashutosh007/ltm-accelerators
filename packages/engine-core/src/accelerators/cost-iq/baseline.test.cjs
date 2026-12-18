'use strict';

const assert = require('node:assert/strict');
const adapter = require('./evaluate.cjs');

// Phase 1 baseline contract: these assertions deliberately lock the current
// deterministic Cost IQ release surface before production hardening begins.
const metadata = adapter.metadata();
const questionSet = adapter.questions();

assert.equal(metadata.product, 'Cost IQ');
assert.equal(metadata.baseline.questions, 143);
// One count: the API, the metadata and the release manifest all come from the bank (CQ3b).
assert.equal(metadata.baseline.questions, adapter.RELEASE_MANIFEST.baseline.questions);
assert.equal(metadata.baseline.dimensions, 18);
assert.equal(metadata.baseline.findings, 40);
assert.equal(metadata.baseline.recommendations, 20);
assert.equal(metadata.baseline.rules, 38);
assert.equal(metadata.finops, undefined, 'FinOps content moved to FinOps IQ (CQ3a)');
assert.ok(!questionSet.questions.some(q => /^FIN-/.test(q.id)));
assert.equal(questionSet.questions.length, 143);
assert.equal(questionSet.dimensions.length, 18);

const empty = adapter.evaluateCostIq({ answers: {} });
assert.equal(empty.headlines.costIQ, null);
assert.equal(empty.headlines.valueIQ, null);
assert.equal(empty.evidence.assessmentCompleteness, 0);
assert.equal(empty.evidence.confidence, 'low');
assert.equal(empty.findings.length, 0);
assert.equal(empty.recommendations.length, 0);
assert.equal(empty.safeguards.signalOnlyExcluded, true);
assert.equal(empty.safeguards.hypothesisExcluded, true);
assert.equal(empty.safeguards.genericThresholdFindingActivation, false);
assert.equal(empty.safeguards.economicPracticalSeparated, true);

// Determinism contract: identical input must produce identical output.
const sample = { answers: {}};
assert.deepEqual(adapter.evaluateCostIq(sample), adapter.evaluateCostIq(sample));

// 9.0.0: a dimension needs answered weight of 3, so the supporting CORE-06 (weight 1) is paired with the critical CORE-12 (weight 3).
const alone = adapter.evaluateCostIq({ answers: { 'CORE-06': 5 } });
assert.equal(alone.dimensions.find(d => d.id === 'COST-01').score, null);
const high = adapter.evaluateCostIq({ answers: { 'CORE-06': 5, 'CORE-12': 'A' } });
assert.equal(high.headlines.costIQ, 100);
assert.equal(high.headlines.valueIQ, null);
assert.equal(high.dimensions.find(d => d.id === 'COST-01').score, 100);
assert.deepEqual(high.findings, []);

const low = adapter.evaluateCostIq({ answers: { 'CORE-06': 1, 'CORE-12': 'E' } });
assert.equal(low.headlines.costIQ, 0);
assert.equal(low.headlines.valueIQ, null);
assert.equal(low.dimensions.find(d => d.id === 'COST-01').score, 0);
// CQ12 slice 3: the lowest confidence in the spend baseline (1 or 2 of 5) raises the spend-baseline finding.
assert.deepEqual(low.findings.map(f => f.id), ['F-001']);

const calibrated = adapter.evaluateCostIq({ answers: { 'CORE-17': 49 } });
assert.ok(calibrated.findings.some(f => f.id === 'F-002'));

console.log('Cost IQ Phase 1 baseline contract: PASS');
console.log(JSON.stringify({
  questions: questionSet.questions.length,
  dimensions: questionSet.dimensions.length,
  findings: metadata.baseline.findings,
  recommendations: metadata.baseline.recommendations
}, null, 2));

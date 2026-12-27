/**
 * Well-Architected IQ W4a (W4-DESIGN.md sections 4, 6 and 7; decisions H6 to H8): the delivery library, the offering
 * catalogue and the platform playbook against the shared checks and the module's own rules.
 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { catalogue } from '../src/accelerators/well-architected-iq/catalogue';
import { WAIQ_DELIVERY, WAIQ_OFFERINGS, WAIQ_PLAYBOOK, validateDelivery, deliveryOf, playbookControl } from '../src/accelerators/well-architected-iq/delivery';
import rules from '../src/accelerators/well-architected-iq/collector-rules.json' with { type: 'json' };
import { validateOfferings } from '../src/offerings/catalogue';
import { BFSI, overlayControlIds } from '../src/accelerators/well-architected-iq/overlay';
import { validateCatalogue, selectActions, type Platform } from '../src/playbook/catalogue';
import register from '../src/claims/claims-register.json' with { type: 'json' };

const require = createRequire(import.meta.url);
const { BANNED } = require('../../../scripts/check-claims.cjs') as { BANNED: RegExp[] };
const SALES = [/\bbest\b/i, /\bleading\b/i, /\bpremier\b/i, /\bunmatched\b/i, /partner of choice/i, /\bcheapest\b/i, /\bdiscount/i, /\bexclusive offer/i, /€\s?\d|\$\s?\d|EUR\s?\d|USD\s?\d/];
const CLAIM = new Map<string, any>((register as any).claims.map((c: any) => [c.id, c]));
const CLAIMS = new Set(CLAIM.keys());
const CONTROL_IDS = catalogue.controls.map(c => c.id);
const EXECUTIVE = catalogue.controls.filter(c => (c.executive ?? []).length).map(c => c.id);
const CLOUDS: Platform[] = ['aws', 'azure', 'gcp', 'oci'];
const RULE_OF = new Set((rules as any).rules.map((r: any) => `${r.control}.${r.cloud}`));

describe('W4a delivery library', () => {
  it('passes its checks: one record per control, known offerings, no dependency cycle, contiguous waves', () =>
    expect(validateDelivery(WAIQ_DELIVERY, CONTROL_IDS, WAIQ_OFFERINGS, CLAIMS)).toEqual([]));

  it('catches the failures it is meant to catch', () => {
    const broken = structuredClone(WAIQ_DELIVERY);
    broken.records.find(r => r.control === 'OPS-01')!.dependsOn = ['COST-01'];
    broken.records.find(r => r.control === 'SEC-02')!.offering = 'REF.FINOPS_IQ';
    broken.records = broken.records.filter(r => r.control !== 'AIR-09');
    broken.waves[1].months = [5, 9];
    const out = validateDelivery(broken, CONTROL_IDS, WAIQ_OFFERINGS, CLAIMS);
    expect(out.some(f => f.startsWith('dependency cycle'))).toBe(true);
    expect(out).toContain('SEC-02: maps to a route (REF.FINOPS_IQ); routes are condition-based');
    expect(out).toContain('AIR-09: no delivery record');
    expect(out).toContain('wave next: months must continue from 4');
  });

  it('has a covering record for every control, with the effort scale and waves of decision H4', () => {
    for (const id of CONTROL_IDS) expect(deliveryOf(id), id).toBeDefined();
    expect(WAIQ_DELIVERY.waves.map(w => [w.id, w.months])).toEqual([['now', [1, 3]], ['next', [4, 9]], ['later', [10, 18]]]);
    expect(WAIQ_DELIVERY.effortScale).toEqual({ S: { durationMonths: [1, 2] }, M: { durationMonths: [2, 4] }, L: { durationMonths: [4, 9] } });
  });

  it('starts each Unknown action with finding out, and names a decision for the CIO', () => {
    for (const r of WAIQ_DELIVERY.records) {
      expect(r.unknownAction, r.control).toMatch(/^(Find out|List|Collect|Map|Establish)\b/);
      expect(r.decision, r.control).not.toMatch(/\?$/);
    }
  });

  it('cites a sourced, client-visible claim for its estimates', () => {
    for (const id of WAIQ_DELIVERY.claimIds) {
      expect(CLAIM.get(id)?.verification, id).toBe('V');
      expect(CLAIM.get(id)?.clientVisible, id).toBe(true);
    }
  });
});

describe('W4a offering catalogue', () => {
  it('passes the shared catalogue checks', () => expect(validateOfferings(WAIQ_OFFERINGS, CLAIMS)).toEqual([]));

  it('uses every offering, and has the routes of decisions H8 and J12', () => {
    // Evidence and discovery serves Unknown answers (W4c G1), so no library record names it.
    const used = new Set([...WAIQ_DELIVERY.records.map(r => r.offering), 'OFF.CLOUD.DISCOVERY']);
    for (const o of WAIQ_OFFERINGS.offerings.filter(o => o.type !== 'Route')) expect(used.has(o.id), o.id).toBe(true);
    expect(WAIQ_OFFERINGS.offerings.filter(o => o.type === 'Route').map(o => o.id)).toEqual(['REF.FINOPS_IQ', 'REF.RESILIENCE_IQ', 'REF.SOVEREIGN_IQ', 'REF.MODERNIZATION_IQ']);
  });

  it('gives every record a gap title and an action, and an interim action exactly where it has a prerequisite (W4c B1, B2, J2)', () => {
    for (const r of WAIQ_DELIVERY.records) {
      expect(r.gap.length, r.control).toBeGreaterThan(10);
      expect(r.action.length, r.control).toBeGreaterThan(10);
      expect(!!r.interimAction, r.control).toBe(r.dependsOn.length > 0);
    }
  });

  it('scopes outline items only to catalogue controls the offering serves', () => {
    for (const o of WAIQ_OFFERINGS.offerings) for (const item of o.outline) {
      if (typeof item === 'string') continue;
      for (const s of item.scopes) {
        // W5d R11: the resilience assessment offering also serves the overlay's BFSI-02, and evidence and discovery BFSI-03.
        expect([...CONTROL_IDS, ...overlayControlIds(BFSI)], `${o.id}: ${s}`).toContain(s);
        expect(deliveryOf(s)!.offering, `${o.id} outline names ${s}, which maps elsewhere`).toBe(o.id);
      }
    }
  });

  it('reads as advice: no banned or sales phrase in the client-visible text', () => {
    const text = JSON.stringify(WAIQ_OFFERINGS.offerings.map(({ indicativeScope, ...o }) => o));
    for (const re of [...BANNED, ...SALES]) expect(text, String(re)).not.toMatch(re);
  });
});

describe('W4a platform playbook', () => {
  it('passes the shared catalogue checks', () => expect(validateCatalogue(WAIQ_PLAYBOOK, CLAIMS)).toEqual([]));

  it('covers every executive control on all four clouds (decision H7)', () => {
    const selected = selectActions(WAIQ_PLAYBOOK, EXECUTIVE.map(playbookControl), CLOUDS);
    expect(selected.map(s => s.control).sort()).toEqual(EXECUTIVE.map(playbookControl).sort());
    for (const s of selected) expect(s.missingPlatforms, s.control).toEqual([]);
  });

  it('covers all 73 controls on all four clouds after W4d (decision H7, W4-DESIGN section 9)', () => {
    const selected = selectActions(WAIQ_PLAYBOOK, CONTROL_IDS.map(playbookControl), CLOUDS);
    expect(selected.map(s => s.control).sort()).toEqual(CONTROL_IDS.map(playbookControl).sort());
    for (const s of selected) expect(s.missingPlatforms, s.control).toEqual([]);
  });

  it('gives technical controls one entry per cloud, and process controls one any entry', () => {
    const technical = new Set(WAIQ_PLAYBOOK.technicalControls);
    for (const id of CONTROL_IDS.map(playbookControl)) {
      const platforms = WAIQ_PLAYBOOK.entries.filter(e => e.control === id).map(e => e.platform).sort();
      expect(platforms, id).toEqual(technical.has(id) ? [...CLOUDS].sort() : ['any']);
    }
  });

  it('sources every cloud option in a verified provider claim with a review within 90 days', () => {
    for (const e of WAIQ_PLAYBOOK.entries.filter(e => e.platform !== 'any')) {
      const provider = e.claimIds.map(id => CLAIM.get(id)).filter(c => c.kind === 'provider');
      expect(provider.length, e.id).toBeGreaterThan(0);
      for (const c of provider) {
        expect(c.verification, `${e.id} ${c.id}`).toBe('V');
        expect(c.clientVisible, `${e.id} ${c.id}`).toBe(true);
      }
    }
  });

  it('names the collector in a verification step only where a collector rule reads that control on that cloud', () => {
    for (const e of WAIQ_PLAYBOOK.entries.filter(e => /collector/i.test(e.verification)))
      expect(RULE_OF.has(`${e.control.slice(4)}.${e.platform}`), e.id).toBe(true);
  });

  it('agrees with the delivery library on owner role and effort for process controls', () => {
    for (const e of WAIQ_PLAYBOOK.entries.filter(e => e.platform === 'any')) {
      const d = deliveryOf(e.control.slice(4))!;
      expect(e.ownerRole, e.id).toBe(d.ownerRole);
      expect(e.effort, e.id).toBe(d.effort);
    }
  });

  it('names an open-source option, with a sourced claim, for security checks, logging, backup and infrastructure as code (J11)', () => {
    const OSS = { 'WAF.SEC-01': /Prowler/, 'WAF.SEC-09': /Wazuh/, 'WAF.REL-03': /Velero/, 'WAF.AUTO-01': /OpenTofu/ } as Record<string, RegExp>;
    for (const e of WAIQ_PLAYBOOK.entries.filter(e => OSS[e.control])) {
      expect(e.options.some(o => o.kind === 'open_source' && OSS[e.control].test(o.name)), e.id).toBe(true);
      expect(e.claimIds.some(id => /\(open source, GitHub\)/.test(CLAIM.get(id)?.source.title ?? '')), e.id).toBe(true);
    }
  });

  it('names no commercial third-party product, so no option reads as a partner claim (J11)', () =>
    expect(WAIQ_PLAYBOOK.entries.flatMap(e => e.options).filter(o => o.kind === 'third_party')).toEqual([]));

  it('has no banned phrase in its text', () => {
    const text = JSON.stringify(WAIQ_PLAYBOOK.entries.map(e => [e.action, e.approach, e.verification, e.options]));
    for (const re of [...BANNED, /\bnon-?compliant\b/i, /\bcompliant\b/i]) expect(text, String(re)).not.toMatch(re);
  });
});

// W4d review fixes (W4D-REVIEW.md, decisions P2 to P5 and P8, accepted 23 Dec 2026).
import finops from '../src/playbook/finops-iq.json' with { type: 'json' };

const RULES = new Map<string, any>((rules as any).rules.map((r: any) => [`${r.control}.${r.cloud}`, r]));
const FIN = (finops as any).entries as Array<{ id: string; control: string; platform: string; effort: string; options: Array<{ name: string; lifecycle?: { status: string } }> }>;
/** Well-Architected IQ cost controls and the FinOps IQ entries for the same capability (decision P5). */
const FINOPS_MAP: Record<string, string> = { 'COST-02': 'ANOMALY_MANAGEMENT', 'COST-05': 'LEV-04', 'COST-06': 'LEV-05', 'COST-07': 'UNIT_ECONOMICS', 'COST-09': 'GOVERNANCE_POLICY_RISK', 'AIR-08': 'LEV-10' };
/** What no collector rule reads, so a collector clause must not claim it (decision P4). */
const NOT_READ = [/\bcritical\b/i, /\bevery owner\b/i, /\bproduction\b/i, /\bdeny effect\b/i, /\bfailback\b/i, /\bclosed within\b/i, /\bused by a workload\b/i, /\bran\b|\brun in\b/i, /\banother region\b/i, /\beligible\b/i, /\bentitlement/i];

describe('W4d review fixes', () => {
  it('names the collector only in a first clause, resting on metrics its rule reads, and claims nothing the rule cannot see (P4)', () => {
    const naming = WAIQ_PLAYBOOK.entries.filter(e => /collector/i.test(e.verification));
    expect(naming.length).toBeGreaterThan(50);
    for (const e of naming) {
      const rule = RULES.get(`${e.control.slice(4)}.${e.platform}`);
      expect(e.collectorMetrics?.length, e.id).toBeGreaterThan(0);
      for (const m of e.collectorMetrics!) expect(Object.keys(rule.metrics), `${e.id} ${m}`).toContain(m);
      const clause = e.verification.split(';')[0];
      expect(clause, e.id).toMatch(/collector/i);
      expect(e.verification.slice(clause.length), `${e.id}: collector named after the first clause`).not.toMatch(/collector (shows|reads)/i);
      for (const re of NOT_READ) expect(clause, `${e.id}: ${re}`).not.toMatch(re);
    }
    for (const e of WAIQ_PLAYBOOK.entries.filter(e => e.collectorMetrics)) expect(e.verification, e.id).toMatch(/collector/i);
  });

  it('names a preview service only labelled, below High confidence, and never as the only route (P2)', () => {
    for (const e of WAIQ_PLAYBOOK.entries) for (const o of e.options) {
      const preview = o.lifecycle?.status === 'preview';
      expect(/\(preview\b/i.test(o.name), `${e.id} ${o.name}`).toBe(preview);
      if (!preview) continue;
      expect(e.confidence, e.id).not.toBe('High');
      expect(e.options.some(x => !x.lifecycle), `${e.id}: preview is the only route`).toBe(true);
      expect(e.claimIds, e.id).toContain(o.lifecycle!.claimId);
    }
  });

  it('names a retiring or closed service only for existing deployments, never first, with the notice recorded on its claim (P3)', () => {
    for (const e of WAIQ_PLAYBOOK.entries) e.options.forEach((o, i) => {
      if (!o.lifecycle || o.lifecycle.status === 'preview') return;
      expect(o.note, `${e.id} ${o.name}`).toMatch(/^Existing deployments only/);
      expect(i, `${e.id}: a retiring option is listed first`).toBeGreaterThan(0);
      expect(e.options.some(x => x.kind === 'native' && !x.lifecycle), e.id).toBe(true);
      expect(CLAIM.get(o.lifecycle.claimId).noticeCheck?.outcome, o.lifecycle.claimId).toBe('recorded');
    });
  });

  it('has every cited provider claim scanned for retirement, preview and rename notices, with each finding reviewed (P3)', () => {
    const cited = new Set(WAIQ_PLAYBOOK.entries.flatMap(e => e.claimIds));
    for (const id of cited) {
      const c = CLAIM.get(id);
      if (c.kind !== 'provider' || !c.source?.url) continue;
      const n = c.noticeCheck;
      expect(n, `${id}: run scripts/check-claim-notices.cjs --record`).toBeTruthy();
      expect(n.outcome, id).not.toBe('to_review');
      expect(n.checkedOn >= c.checkedOn || n.checkedOn >= '2026-12-23', id).toBe(true);
      if (n.outcome === 'none') expect(n.found, id).toEqual([]);
      else expect(n.note, `${id}: say why`).toBeTruthy();
      if (n.outcome === 'recorded' && n.found.some((k: string) => ['preview', 'retiring', 'end of support', 'closed to new customers'].includes(k)))
        expect(`${c.statement} ${n.note}`, id).toMatch(/preview|retir|end of support|new customers|maintenance mode|archive|deprecat|historical|shut down/i);
    }
  });

  it('fails when a recommended option is closed to new customers or retiring (P3): the services found in the W4d review', () => {
    const named = WAIQ_PLAYBOOK.entries.flatMap(e => e.options.filter(o => !o.lifecycle).map(o => o.name)).join('\n');
    for (const re of [/DevOps Guru/, /Azure Cache for Redis/, /Purview sensitivity labels in the Data Map/, /Purview Unified Catalog/, /Start\/Stop VMs/, /SageMaker Model Monitor/, /(?<!formerly )Dataplex Universal Catalog/])
      expect(named, String(re)).not.toMatch(re);
    expect(JSON.stringify(WAIQ_PLAYBOOK.entries).replace(/\(formerly Vertex AI\)/g, ''), 'Google naming (P6)').not.toMatch(/Vertex AI/);
  });

  it('pins every open-source option to a verified release or digest (P8)', () => {
    const oss = WAIQ_PLAYBOOK.entries.flatMap(e => e.options.filter(o => o.kind === 'open_source'));
    expect(oss.length).toBeGreaterThan(40);
    for (const o of oss) expect(o.note, o.name).toMatch(/verified release or image digest/);
  });

  it('agrees with FinOps IQ on effort for the same capability, and neither recommends an option the other marks retiring (P5)', () => {
    for (const [waf, fin] of Object.entries(FINOPS_MAP)) for (const cloud of CLOUDS) {
      const w = WAIQ_PLAYBOOK.entries.find(e => e.control === `WAF.${waf}` && (e.platform === cloud || e.platform === 'any'))!;
      const f = FIN.filter(e => e.control === `FIN.${fin}` && e.platform === cloud);
      if (!f.length) continue;
      if (waf !== 'AIR-08') expect(w.effort, `${w.id} vs ${f[0].id}`).toBe(f[0].effort === 'S' ? 'S' : 'M');
      const status = (opts: Array<{ name: string; lifecycle?: { status: string } }>) => new Map(opts.map(o => [o.name, o.lifecycle?.status ?? 'ga']));
      const a = status(w.options), b = status(f.flatMap(e => e.options));
      for (const [name, s] of a) if (b.has(name)) expect(s, `${w.id} ${name}`).toBe(b.get(name));
    }
    for (const c of ['COST-05', 'COST-06', 'COST-09', 'SUS-02']) expect(deliveryOf(c)!.ownerRole, c).toBe('FinOps lead with the cloud platform team');
  });
});

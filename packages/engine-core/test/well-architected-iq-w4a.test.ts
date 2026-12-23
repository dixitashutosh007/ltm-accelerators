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
        expect(CONTROL_IDS, `${o.id}: ${s}`).toContain(s);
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

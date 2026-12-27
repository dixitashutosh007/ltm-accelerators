/**
 * Well-Architected IQ W1: the control catalogue is coherent, its executive set fits the time box, every reused LTM
 * question still exists in the bank version it names, and the catalogue cannot be marked released while provider
 * references are unverified or the practice-lead review is missing.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  BEYOND_PROVIDER_PILLARS, DISGUISED_UNKNOWN, OPTION_RULE, PILLAR_IDS, SCOPES, catalogue, checkCatalogue, parseCatalogue, releaseBlockers, summarise
} from '../src/accelerators/well-architected-iq/catalogue';
import banned from '../src/report-checks/banned-phrases.json' with { type: 'json' };

const root = path.resolve(__dirname, '../../..');
const dir = 'packages/engine-core/src/accelerators/well-architected-iq/catalogue';
const read = (f: string) => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
const raw = () => ({
  pillars: read(`${dir}/pillars.json`), controls: read(`${dir}/controls.json`),
  questions: read(`${dir}/questions.json`), mappings: read(`${dir}/mappings.json`)
});

describe('Well-Architected IQ catalogue: structure', () => {
  it('parses and has no cross-file problems', () => {
    expect(checkCatalogue(catalogue)).toEqual([]);
  });

  it('has all eight pillars, each with controls', () => {
    expect(catalogue.pillars.map(p => p.id)).toEqual([...PILLAR_IDS]);
    for (const p of catalogue.pillars) expect(p.controls.length, p.id).toBeGreaterThanOrEqual(5);
  });

  it('gives every control exactly one question, asked in workshop mode', () => {
    for (const c of catalogue.controls) {
      const qs = catalogue.questions.filter(q => q.control === c.id);
      expect(qs.length, c.id).toBe(1);
      expect(qs[0].modes).toContain('workshop');
    }
  });

  it('keeps each scope\'s executive set to a 15 to 20 minute conversation, covering every pillar (CLM-WAF-003)', () => {
    const s = summarise(catalogue);
    for (const scope of SCOPES) {
      expect(s.executiveQuestions[scope], scope).toBeGreaterThanOrEqual(16);
      expect(s.executiveQuestions[scope], scope).toBeLessThanOrEqual(24);
      for (const id of PILLAR_IDS) expect(s.byPillar[id].executive[scope], `${id} ${scope}`).toBeGreaterThanOrEqual(2);
    }
  });

  it('asks executive questions only where the control applies to that scope', () => {
    for (const c of catalogue.controls) for (const scope of c.executive) expect(['both', scope], c.id).toContain(c.scope);
  });

  it('gives the engine one rule for choosing between cumulative options', () => {
    expect(OPTION_RULE).toMatch(/highest option where every part is true/);
  });

  it('prefills only objective questions, and only from signals marked prefill', () => {
    for (const q of catalogue.questions) {
      const c = catalogue.controls.find(x => x.id === q.control)!;
      expect(q.prefill, q.id).toBe(c.evidence.use === 'prefill');
      if (q.prefill) expect(q.type, q.id).toBe('objective');
    }
  });

  it('allows Not applicable only on the questions the reviewers named', () => {
    const whole = catalogue.questions.filter(q => q.notApplicable && !q.notApplicable.perCloudOnly).map(q => q.control).sort();
    expect(whole).toEqual(['AUTO-08', 'COST-03', 'COST-05', 'PERF-04', 'PERF-05', 'SUS-01']);
    // AI readiness: Not applicable for one cloud of several only, where AI runs on another cloud (calibration K10, CAL-STL-11).
    const perCloud = catalogue.questions.filter(q => q.notApplicable?.perCloudOnly).map(q => q.control).sort();
    expect(perCloud).toEqual(catalogue.pillars.find(p => p.id === 'AIR')!.controls.slice().sort());
  });

  it('marks the controls that cap their pillar separately from weight (calibration K3, CLM-WAF-007)', () => {
    expect(summarise(catalogue).capsPillar.sort()).toEqual(['AIR-03', 'AIR-07', 'COST-01', 'OPS-04', 'OPS-07', 'REL-01', 'REL-03', 'REL-04', 'REL-11', 'SEC-02', 'SEC-03', 'SEC-04', 'SEC-05', 'SEC-07', 'SEC-09', 'SEC-12']);
    for (const c of catalogue.controls) if (c.weight === 3) expect(c.capsPillar, c.id).toBe(true);
    const bad = raw();
    delete bad.controls.controls.find((c: any) => c.id === 'SEC-02').capsPillar;
    expect(checkCatalogue(parseCatalogue(bad))).toContain('SEC-02: every weight-3 control caps its pillar');
  });

  it('carries the calibration data changes of catalogue 0.5.0 (K10)', () => {
    const c = (id: string) => catalogue.controls.find(x => x.id === id)!;
    expect(c('COST-02').weight).toBe(2);
    expect(c('SEC-12').executive).toEqual(['estate', 'workload']);
    for (const id of ['REL-01', 'REL-03', 'REL-04', 'REL-11']) expect(c(id).evidence.documents.length, id).toBeGreaterThan(0);
    const auto08: any = catalogue.questions.find(q => q.control === 'AUTO-08');
    expect(auto08.options.find((o: any) => o.id === 'o5')).toMatchObject({ maturity: 1, label: expect.stringMatching(/not blocked or checked/) });
  });

  it('scores AI readiness only when AI is in scope (applicability profile)', () => {
    const air = catalogue.pillars.find(p => p.id === 'AIR')!;
    const byId = Object.fromEntries(air.applicability!.options.map(o => [o.id, o.scored]));
    expect(byId.none).toBe('none');
    expect(byId.production).toBe('all');
    expect(byId.pilots).toEqual(['AIR-01', 'AIR-02', 'AIR-03', 'AIR-07']);
  });

  it('offers objective options from worst to best and never lists Unknown as an option', () => {
    for (const q of catalogue.questions) {
      expect(q.unknown).toBe(true);
      if (q.type === 'objective') {
        expect(q.options[0].maturity, q.id).toBe(0);
        expect(q.options[q.options.length - 1].maturity, q.id).toBe(4);
        for (const o of q.options) expect(o.label, q.id).not.toMatch(DISGUISED_UNKNOWN);
      }
    }
  });

  it('links every control outside the AI and automation pillars to at least one provider framework item', () => {
    for (const c of catalogue.controls) {
      if (BEYOND_PROVIDER_PILLARS.includes(c.pillar)) continue;
      expect(catalogue.mappings[c.id].baseline.length, c.id).toBeGreaterThan(0);
    }
  });

  it('uses well-formed provider references that point at the providers\' own pages', () => {
    const awsPage = (ref: string) => { const [p, n] = ref.split(' '); return `https://docs.aws.amazon.com/wellarchitected/latest/framework/${p.toLowerCase()}${n.padStart(2, '0')}.html`; };
    const pattern = {
      aws: /^(FND|OPS|SEC|REL|PERF|COST|SUS) \d{1,2}$|^(GEN|ML)[A-Z]+\d{2}(-BP\d{2})?$/, azure: /^(RE|SE|CO|OE|PE):\d{2}$|^(ai|sustainability)\/[a-z-]+$/,
      gcp: /^(operational-excellence|security|reliability|cost-optimization|performance-optimization|sustainability|perspectives\/ai-ml)(\/[a-z0-9-]+)?$/,
      oci: /^[A-Z][A-Za-z ,-]+$/
    };
    for (const [id, m] of Object.entries(catalogue.mappings)) for (const r of m.baseline) {
      expect(r.ref, `${id} ${r.framework}`).toMatch(pattern[r.framework]);
      if (r.framework === 'aws' && !r.lens) expect(r.url, `${id} ${r.ref}`).toBe(awsPage(r.ref));
      if (r.lens) expect(r.url, `${id} ${r.ref}`).toBe(`${catalogue.lenses[r.lens].url.replace(/[^/]+$/, '')}${r.ref.toLowerCase()}.html`);
      if (r.framework === 'azure' && r.ref.includes('/')) expect(r.url, `${id} ${r.ref}`).toBe(`https://learn.microsoft.com/en-us/azure/well-architected/${r.ref}`);
      if (r.framework === 'gcp') expect(r.url, `${id} ${r.ref}`).toBe(`https://docs.cloud.google.com/architecture/framework/${r.ref}`);
    }
  });

  it('records which edition of each provider framework the links were checked against', () => {
    for (const f of [...Object.values(catalogue.frameworks), ...Object.values(catalogue.lenses)]) expect(f.readOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('Well-Architected IQ catalogue: checks catch broken data', () => {
  it('rejects a question pointing at an unknown control', () => {
    const r = raw();
    r.questions.questions[0].control = 'OPS-99';
    expect(checkCatalogue(parseCatalogue(r)).join('\n')).toMatch(/unknown control OPS-99/);
  });

  it('rejects options that are not ordered worst to best', () => {
    const r = raw();
    const q = r.questions.questions.find((x: { type: string }) => x.type === 'objective');
    q.options.reverse();
    expect(checkCatalogue(parseCatalogue(r)).join('\n')).toMatch(/worst to best/);
  });

  it('rejects files that disagree on version or status', () => {
    const r = raw();
    r.pillars.catalogueVersion = '9.9.9';
    expect(checkCatalogue(parseCatalogue(r)).join('\n')).toMatch(/disagree/);
  });

  it('rejects a control with no question', () => {
    const r = raw();
    r.questions.questions = r.questions.questions.filter((q: { control: string }) => q.control !== 'SEC-02');
    expect(checkCatalogue(parseCatalogue(r))).toContain('SEC-02 has no question');
  });

  it('rejects an option that is Unknown in other words', () => {
    const r = raw();
    const q = r.questions.questions.find((x: { control: string }) => x.control === 'COST-01');
    q.options[0].label = 'Not allocated or not known';
    expect(checkCatalogue(parseCatalogue(r)).join('\n')).toMatch(/COST-01-Q1: Unknown is added by the engine/);
  });

  it('rejects an executive scope the control does not cover', () => {
    const r = raw();
    r.controls.controls.find((c: { id: string }) => c.id === 'OPS-07').executive = ['workload'];
    expect(checkCatalogue(parseCatalogue(r)).join('\n')).toMatch(/OPS-07: executive in workload scope but the control is estate-only/);
  });

  it('rejects a rating question marked for prefill', () => {
    const r = raw();
    const c = r.controls.controls.find((x: { id: string }) => x.id === 'SEC-03');
    c.evidence.use = 'prefill';
    r.questions.questions.find((x: { control: string }) => x.control === 'SEC-03').prefill = true;
    expect(checkCatalogue(parseCatalogue(r)).join('\n')).toMatch(/SEC-03-Q1: only objective questions can be prefilled/);
  });

  it('rejects automated signals without a stated use', () => {
    const r = raw();
    delete r.controls.controls.find((x: { id: string }) => x.id === 'OPS-01').evidence.use;
    expect(checkCatalogue(parseCatalogue(r)).join('\n')).toMatch(/OPS-01: evidence.use is required/);
  });

  it('rejects an applicability profile that scores another pillar\'s control', () => {
    const r = raw();
    r.pillars.pillars.find((p: { id: string }) => p.id === 'AIR').applicability.options[1].scored = ['AIR-01', 'SEC-01'];
    expect(checkCatalogue(parseCatalogue(r)).join('\n')).toMatch(/scores SEC-01, which is not one of its controls/);
  });

  it('rejects fields the schema does not know', () => {
    const r = raw();
    r.controls.controls[0].score = 5;
    expect(() => parseCatalogue(r)).toThrow();
  });
});

describe('Well-Architected IQ catalogue: provenance of reused LTM questions', () => {
  const htmlIds = (f: string) => {
    const m = fs.readFileSync(path.join(root, f), 'utf8').match(/const QUESTIONS = (\[.*?\]);/s);
    return new Set((JSON.parse(m![1]) as { id: string }[]).map(q => q.id));
  };
  const collectIds = (o: unknown, out = new Set<string>()): Set<string> => {
    if (Array.isArray(o)) o.forEach(v => collectIds(v, out));
    else if (o && typeof o === 'object') {
      const r = o as Record<string, unknown>;
      if (typeof r.id === 'string' && ('text' in r || 'q' in r || 'question' in r)) out.add(r.id);
      Object.values(r).forEach(v => collectIds(v, out));
    }
    return out;
  };
  const banks: Record<string, { ids: Set<string>; version: string }> = {};
  for (const [key, b] of Object.entries(catalogue.ltmBanks)) {
    if (b.path.endsWith('.html')) {
      const version = fs.readFileSync(path.join(root, b.path), 'utf8').match(/ACCEL_VERSION\s*=\s*["']([^"']+)["']/)?.[1] ?? 'unversioned';
      banks[key] = { ids: htmlIds(b.path), version };
      continue;
    }
    const d = read(b.path);
    const version = d.questionSetVersion ?? d.meta?.version ?? d.schema_version;
    banks[key] = { ids: collectIds(d), version: String(version) };
  }

  it('names the bank version each source accelerator states today', () => {
    for (const [key, b] of Object.entries(catalogue.ltmBanks)) expect(b.bankVersion, key).toBe(banks[key].version);
  });

  it('points only at questions that exist in those banks', () => {
    for (const [id, m] of Object.entries(catalogue.mappings)) {
      for (const s of m.ltmSources) expect(banks[s.accelerator].ids.has(s.question), `${id} → ${s.accelerator} ${s.question}`).toBe(true);
    }
  });
});

describe('Well-Architected IQ catalogue: release gate', () => {
  it('stays draft while anything blocks release', () => {
    const blockers = releaseBlockers(catalogue);
    if (blockers.length) expect(catalogue.status).toBe('draft');
  });

  it('has every provider reference checked against the published frameworks', () => {
    expect(releaseBlockers(catalogue).join('\n')).not.toMatch(/provider framework references are not verified/);
  });

  it('counts an unverified provider reference as a blocker', () => {
    const r = raw();
    const first = Object.values(r.mappings.controls as Record<string, { baseline: { verified: boolean }[] }>)[0];
    first.baseline[0].verified = false;
    expect(releaseBlockers(parseCatalogue(r)).join('\n')).toMatch(/1 provider framework references are not verified/);
  });

  it('makes no unsourced superlative or comparative claims in catalogue prose (CML-09)', () => {
    const superlatives = /most common|one of the (largest|most)|than any other|no amount of|increasingly expect/i;
    for (const c of catalogue.controls) for (const t of [c.statement, c.whyItMatters]) expect(t, c.id).not.toMatch(superlatives);
  });

  it('contains no banned overclaiming phrases', () => {
    const patterns = banned.phrases.map(p => new RegExp(p.pattern, p.flags));
    for (const f of ['pillars.json', 'controls.json', 'questions.json', 'mappings.json']) {
      const text = fs.readFileSync(path.join(root, dir, f), 'utf8');
      for (const re of patterns) expect(text.match(re)?.[0], `${f}: ${re}`).toBeUndefined();
    }
  });
});

describe('Well-Architected IQ catalogue: sign-off', () => {
  it('0.5.1 is released with the owner sign-off recorded, and nothing blocks release', () => {
    expect(catalogue.version).toBe('0.5.1');
    expect(catalogue.signOff).toMatchObject({ version: '0.5.1', by: 'product owner', on: '2026-12-22' });
    expect(releaseBlockers(catalogue)).toEqual([]);
    expect(catalogue.status).toBe('released');
  });

  it('a sign-off for an earlier version blocks release of a later one', () => {
    expect(releaseBlockers({ ...catalogue, version: '0.6.0' }).join('\n')).toMatch(/sign-off is not recorded for catalogue 0.6.0/);
  });
});

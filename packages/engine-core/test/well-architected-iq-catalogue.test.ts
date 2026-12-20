/**
 * Well-Architected IQ W1: the control catalogue is coherent, its executive set fits the time box, every reused LTM
 * question still exists in the bank version it names, and the catalogue cannot be marked released while provider
 * references are unverified or the practice-lead review is missing.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  BEYOND_PROVIDER_PILLARS, PILLAR_IDS, catalogue, checkCatalogue, parseCatalogue, releaseBlockers, summarise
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

  it('keeps the executive set to a 15 to 20 minute conversation, covering every pillar (CLM-WAF-003)', () => {
    const s = summarise(catalogue);
    expect(s.executiveQuestions).toBeGreaterThanOrEqual(16);
    expect(s.executiveQuestions).toBeLessThanOrEqual(24);
    for (const id of PILLAR_IDS) expect(s.byPillar[id].executive, id).toBeGreaterThanOrEqual(2);
  });

  it('offers objective options from worst to best and never lists Unknown as an option', () => {
    for (const q of catalogue.questions) {
      expect(q.unknown).toBe(true);
      if (q.type === 'objective') {
        expect(q.options[0].maturity, q.id).toBe(0);
        expect(q.options[q.options.length - 1].maturity, q.id).toBe(4);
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
      aws: /^(FND|OPS|SEC|REL|PERF|COST|SUS) \d{1,2}$/, azure: /^(RE|SE|CO|OE|PE):\d{2}$/,
      gcp: /^(operational-excellence|security|reliability|cost-optimization|performance-optimization|sustainability|perspectives\/ai-ml)(\/[a-z0-9-]+)?$/,
      oci: /^[A-Z][A-Za-z ,-]+$/
    };
    for (const [id, m] of Object.entries(catalogue.mappings)) for (const r of m.baseline) {
      expect(r.ref, `${id} ${r.framework}`).toMatch(pattern[r.framework]);
      if (r.framework === 'aws') expect(r.url, `${id} ${r.ref}`).toBe(awsPage(r.ref));
      if (r.framework === 'gcp') expect(r.url, `${id} ${r.ref}`).toBe(`https://docs.cloud.google.com/architecture/framework/${r.ref}`);
    }
  });

  it('records which edition of each provider framework the links were checked against', () => {
    for (const f of Object.values(catalogue.frameworks)) expect(f.readOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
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
    if (b.path.endsWith('.html')) { banks[key] = { ids: htmlIds(b.path), version: 'page' }; continue; }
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

  it('still needs the practice-lead review before release', () => {
    expect(releaseBlockers(catalogue).join('\n')).toMatch(/practice-lead review/);
  });

  it('contains no banned overclaiming phrases', () => {
    const patterns = banned.phrases.map(p => new RegExp(p.pattern, p.flags));
    for (const f of ['pillars.json', 'controls.json', 'questions.json', 'mappings.json']) {
      const text = fs.readFileSync(path.join(root, dir, f), 'utf8');
      for (const re of patterns) expect(text.match(re)?.[0], `${f}: ${re}`).toBeUndefined();
    }
  });
});

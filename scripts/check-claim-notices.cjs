#!/usr/bin/env node
'use strict';
/**
 * Source notice check (Well-Architected IQ W4d review, decision P3). Run by hand when claims are verified or
 * re-verified; it needs the network, so CI does not run it. CI runs the offline half instead (the playbook tests):
 * every provider claim the Well-Architected IQ playbook cites carries a `noticeCheck` that is reviewed.
 *
 * For each provider claim cited by the playbook, fetch its source page and look for wording that says the service is
 * in preview, retiring, closed to new customers, deprecated, renamed, archived or kept for historical reference.
 * Fails when a page carries a kind of notice the claim's `noticeCheck.found` does not list, or a claim has no
 * `noticeCheck`. A key-term check alone missed five such notices on 23 Dec 2026 (W4d review A16).
 *
 *   node scripts/check-claim-notices.cjs            check, print findings, exit 1 on any unrecorded notice
 *   node scripts/check-claim-notices.cjs --record   also write what was found to claims as outcome "to_review"
 *   node scripts/check-claim-notices.cjs CLM-WAF-213 ...   only these claims; a provider claim named here is checked
 *                                                           even if only another playbook cites it (e.g. FinOps IQ)
 *
 * A reviewer then sets each `to_review` outcome to "recorded" (the claim statement now states the notice), or
 * "not_applicable" (the wording is about something else on the page, explained in `note`), or
 * "unreachable" (the page cannot be fetched from here; checked by hand, explained in `note`). Fetching uses curl so
 * that it goes through the environment's proxy.
 */
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const root = path.resolve(__dirname, '..');
const REGISTER = path.join(root, 'packages/engine-core/src/claims/claims-register.json');
const PLAYBOOK = path.join(root, 'packages/engine-core/src/playbook/well-architected-iq.json');

/** Kinds of notice and the wording that signals each. Kept in step with the test in well-architected-iq-w4a.test.ts. */
const NOTICES = [
  ['preview', /\b(in|is|are|currently|public|private) preview\b|\(preview\)|\bpreview (feature|offering|release)\b|\bpre-ga\b/i],
  ['end of support', /\bend[- ]of[- ](support|life)\b/i],
  ['closed to new customers', /\b(no longer|stop(ped)?|not) (be )?(accept|open|available)[a-z]* (to |from )?new customers\b|\bnew customers (can no longer|cannot)\b/i],
  ['retiring', /\bretir(e|ed|es|ing|ement)\b/i],
  ['deprecated', /\bdeprecat(ed|ion|es)\b/i],
  ['renamed', /\b(has evolved to|formerly( known as)?|renamed|is now called)\b/i],
  ['maintenance mode', /\bmaintenance mode\b/i],
  ['historical', /\bhistorical reference\b/i],
];

function text(html) {
  return html.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ');
}

function fetchPage(url) {
  return new Promise(resolve => {
    execFile('curl', ['-sL', '--max-time', '40', '-A', 'Mozilla/5.0 (docs check)', '-w', '\n%{http_code}', url], { maxBuffer: 64 << 20 }, (err, out) => {
      const i = (out || '').lastIndexOf('\n');
      resolve({ code: i < 0 ? '000' : out.slice(i + 1).trim(), body: i < 0 ? '' : out.slice(0, i) });
    });
  });
}

/** The kinds of notice in a page's text, with a short excerpt of the first match of each. */
function scan(t, url) {
  const found = {};
  for (const [kind, re] of NOTICES) {
    const m = re.exec(t);
    if (m) found[kind] = t.slice(Math.max(0, m.index - 90), m.index + m[0].length + 90);
  }
  if (/previous-versions/.test(url)) found.archived = url;
  return found;
}

async function main() {
  const args = process.argv.slice(2);
  const record = args.includes('--record');
  const only = new Set(args.filter(a => a.startsWith('CLM-')));
  const reg = JSON.parse(fs.readFileSync(REGISTER, 'utf8'));
  const cited = new Set(JSON.parse(fs.readFileSync(PLAYBOOK, 'utf8')).entries.flatMap(e => e.claimIds));
  const claims = reg.claims.filter(c => (cited.has(c.id) || only.has(c.id)) && c.kind === 'provider' && c.source?.url && (!only.size || only.has(c.id)));
  const today = new Date().toISOString().slice(0, 10);
  const problems = [];
  let i = 0;
  const worker = async () => {
    while (i < claims.length) {
      const c = claims[i++];
      const { code, body } = await fetchPage(c.source.url);
      if (code !== '200') {
        // A source this session cannot reach is recorded as "unreachable" with a note, and checked by hand.
        if (c.noticeCheck?.outcome !== 'unreachable') problems.push(`${c.id}: source returned HTTP ${code}`);
        continue;
      }
      const found = scan(text(body), c.source.url);
      const kinds = Object.keys(found).sort();
      const known = new Set(c.noticeCheck?.found ?? []);
      const fresh = kinds.filter(k => !known.has(k));
      if (!c.noticeCheck) problems.push(`${c.id}: no noticeCheck recorded`);
      for (const k of fresh) problems.push(`${c.id}: unrecorded ${k} notice: "…${found[k]}…"`);
      if (record && (!c.noticeCheck || fresh.length)) {
        c.noticeCheck = { checkedOn: today, found: kinds, outcome: kinds.length ? 'to_review' : 'none' };
        if (kinds.length) console.log(`${c.id} excerpts:`, JSON.stringify(found));
      }
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  if (record) fs.writeFileSync(REGISTER, JSON.stringify(reg, null, 2) + '\n');
  problems.sort();
  for (const p of problems) console.log(p);
  console.log(`${claims.length} claims checked, ${problems.length} problems${record ? ' (findings recorded for review)' : ''}.`);
  process.exit(problems.length ? 1 : 0);
}

main();

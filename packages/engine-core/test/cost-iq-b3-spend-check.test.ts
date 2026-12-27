/**
 * WP2 B-3 Part 1 (engine 10.9.0): the spend check. An exact spend (BASE:SPEND) is compared with the spend band (CORE-04) in
 * the currency the client saw the band in; both edges are inside the band, "Above X" starts at X, and nothing is converted
 * between currencies. A confirmation is bound to the amount, currency, band and result.
 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import {
  confirmationMatches, confirmationValid, parseConfirmationReason, readSpendConfirmation, spendCheck, spendCheckSummary, spendConfirmation,
  MAX_CONFIRMATION_REASON, SPEND_CONFIRMATION_SCHEMA
} from '../src/accelerators/cost-iq/spend-check';
import { currencyOf } from '../src/accelerators/cost-iq/calculation';

const require = createRequire(import.meta.url);
const release = require('../src/accelerators/cost-iq/release.cjs');

const a = (band: string | undefined, spend: unknown, extra: Record<string, unknown> = {}) => ({ ...(band ? { 'CORE-04': band } : {}), ...(spend !== undefined ? { 'BASE:SPEND': spend } : {}), ...extra });
const status = (band: string | undefined, spend: unknown, cur: string | null) => spendCheck(a(band, spend), cur).status;

describe('B-3: the spend band, in US dollars', () => {
  it('inside the band, at both edges, and outside it on either side', () => {
    expect(status('25M_50M', 30_000_000, 'USD')).toBe('in_band');
    expect(status('25M_50M', 25_000_000, 'USD')).toBe('in_band');
    expect(status('25M_50M', 50_000_000, 'USD')).toBe('in_band');
    expect(status('25M_50M', 24_999_999, 'USD')).toBe('out_of_band');
    expect(status('25M_50M', 50_000_001, 'USD')).toBe('out_of_band');
    expect(status('25M_50M', 50_000_000.01, 'USD')).toBe('out_of_band');
  });
  it('the lowest band starts above zero and ends at its edge', () => {
    expect(status('LT5M', 1, 'USD')).toBe('in_band');
    expect(status('LT5M', 5_000_000, 'USD')).toBe('in_band');
    expect(status('LT5M', 5_000_001, 'USD')).toBe('out_of_band');
  });
  it('an open-ended band ("Above USD 1bn") starts at its lower edge and has no upper edge', () => {
    expect(status('GT1B', 1_000_000_000, 'USD')).toBe('in_band');
    expect(status('GT1B', 999_999_999, 'USD')).toBe('out_of_band');
    expect(status('GT1B', 1e15, 'USD')).toBe('in_band');
    expect(spendCheck(a('GT1B', 2e9), 'USD').band).toEqual({ id: 'GT1B', currency: 'USD', low: 1_000_000_000, high: null });
  });
  it('a spend on the edge two adjacent bands share is inside both', () => {
    expect([status('5M_25M', 25_000_000, 'USD'), status('25M_50M', 25_000_000, 'USD')]).toEqual(['in_band', 'in_band']);
  });
});

describe('B-3: a band in the currency the client saw it in', () => {
  it('GBP edges come from the GBP labels ("GBP 19M to 37M"), both inside', () => {
    expect(spendCheck(a('25M_50M', 30_000_000), 'GBP').band).toEqual({ id: '25M_50M', currency: 'GBP', low: 19_000_000, high: 37_000_000 });
    expect(status('25M_50M', 19_000_000, 'GBP')).toBe('in_band');
    expect(status('25M_50M', 37_000_000, 'GBP')).toBe('in_band');
    expect(status('25M_50M', 18_999_999, 'GBP')).toBe('out_of_band');
    expect(status('25M_50M', 40_000_000, 'GBP')).toBe('out_of_band');
  });
  it('"Above GBP 750M" starts at GBP 750M', () => {
    expect([status('GT1B', 750_000_000, 'GBP'), status('GT1B', 749_999_999, 'GBP'), status('GT1B', 5e9, 'GBP')]).toEqual(['in_band', 'out_of_band', 'in_band']);
  });
  it('"Below GBP 3.7M" ends at GBP 3.7M', () => {
    expect([status('LT5M', 3_700_000, 'GBP'), status('LT5M', 3_700_001, 'GBP')]).toEqual(['in_band', 'out_of_band']);
  });
  it('an edge such as CHF 4.1M is the whole amount the client read, not 4,099,999.9999999995', () => {
    expect(spendCheck(a('LT5M', 4_100_000), 'CHF').band).toEqual({ id: 'LT5M', currency: 'CHF', low: 0, high: 4_100_000 });
    expect(status('LT5M', 4_100_000, 'CHF')).toBe('in_band');
    expect(status('5M_25M', 4_100_000, 'CHF')).toBe('in_band');
    expect(status('500M_1B', 8_300_000_000, 'ZAR')).toBe('in_band');
    expect(status('100M_500M', 8_300_000_000, 'ZAR')).toBe('in_band');
  });
  it('every currency with its own labels is compared in that currency', () => {
    for (const cur of ['EUR', 'GBP', 'CHF', 'CAD', 'AUD', 'JPY', 'CNY', 'INR', 'SGD', 'BRL', 'ZAR']) {
      const c = spendCheck(a('GT1B', 1), cur);
      expect([c.band?.currency, c.status], cur).toEqual([cur, 'out_of_band']);
    }
  });
});

describe('B-3: currencies that cannot be compared are never converted', () => {
  it('a spend in a currency without its own band labels is not comparable with the US dollar band', () => {
    for (const cur of ['AED', 'SAR', 'OTHER']) {
      // 30M would be inside the US dollar band; it is not compared, whatever the figure.
      const c = spendCheck(a('25M_50M', 30_000_000), cur);
      expect([c.status, c.needsConfirmation, c.band?.currency, c.currency], cur).toEqual(['currency_not_comparable', true, 'USD', cur]);
    }
  });
  it('a spend with no reporting currency is not comparable', () => {
    expect(spendCheck(a('25M_50M', 30_000_000), null)).toMatchObject({ status: 'currency_not_comparable', needsConfirmation: true, currency: null });
    expect(spendCheck(a('25M_50M', 30_000_000), '')).toMatchObject({ status: 'currency_not_comparable', currency: null });
  });
  it('the same currency is comparable: USD against the USD band, EUR against EUR labels', () => {
    expect(spendCheck(a('25M_50M', 30_000_000), 'USD')).toMatchObject({ status: 'in_band', needsConfirmation: false });
    expect(spendCheck(a('25M_50M', 30_000_000), 'EUR').band?.currency).toBe('EUR');
  });
  it('the check uses the calculation\'s currency: the record\'s, else the CTX-01 answer', () => {
    const answers = a('25M_50M', 30_000_000, { 'CTX-01': 'AED' });
    expect(spendCheck(answers, currencyOf({ clientCurrency: 'USD' } as any, answers)).status).toBe('in_band');
    expect(spendCheck(answers, currencyOf({ clientCurrency: null } as any, answers)).status).toBe('currency_not_comparable');
    expect(currencyOf({ clientCurrency: null } as any, {})).toBeNull();
  });
});

describe('B-3: nothing to compare', () => {
  it('no exact spend: no check (B-1: the band alone gives shares, never amounts)', () => {
    for (const v of [undefined, null, 0, -5, '', 'abc', Number.NaN, Infinity]) expect(spendCheck(a('25M_50M', v), 'USD')).toMatchObject({ status: 'no_exact_spend', needsConfirmation: false, amount: null });
  });
  it('no band, or an unknown band: no check', () => {
    expect(spendCheck(a(undefined, 30_000_000), 'USD')).toMatchObject({ status: 'no_band', needsConfirmation: false, band: null });
    expect(spendCheck(a('UNKNOWN', 30_000_000), 'USD')).toMatchObject({ status: 'no_band', needsConfirmation: false });
    expect(spendCheck(a('NOT_A_BAND', 30_000_000), 'USD').status).toBe('no_band');
  });
  it('only out-of-band and not-comparable need a confirmation', () => {
    expect(spendCheck(a('25M_50M', 30_000_000), 'USD').needsConfirmation).toBe(false);
    expect(spendCheck(a('25M_50M', 60_000_000), 'USD').needsConfirmation).toBe(true);
  });
});

describe('B-3: a confirmation is bound to the amount, currency, band and result', () => {
  const check = spendCheck(a('25M_50M', 60_000_000), 'USD');
  const stored = JSON.stringify(spendConfirmation(check, 'Client finance confirmed the figure', 'c@example.com', '2026-12-14T10:00:00.000Z'));
  it('records the bound values, the reason, the consultant and the time it is given', () => {
    expect(JSON.parse(stored)).toEqual({ schema: SPEND_CONFIRMATION_SCHEMA, amount: 60_000_000, currency: 'USD', band: { id: '25M_50M', currency: 'USD', low: 25_000_000, high: 50_000_000 }, status: 'out_of_band', reason: 'Client finance confirmed the figure', confirmedBy: 'c@example.com', confirmedAt: '2026-12-14T10:00:00.000Z' });
    expect(confirmationValid(check, stored)).toBe(true);
  });
  it('a changed amount, currency or band makes it invalid', () => {
    expect(confirmationValid(spendCheck(a('25M_50M', 60_000_001), 'USD'), stored)).toBe(false);
    expect(confirmationValid(spendCheck(a('25M_50M', 60_000_000), 'AED'), stored)).toBe(false);
    expect(confirmationValid(spendCheck(a('50M_100M', 60_000_000), 'USD'), stored)).toBe(true); // now in band: nothing to confirm
    expect(confirmationMatches(spendCheck(a('50M_100M', 60_000_000), 'USD'), readSpendConfirmation(stored))).toBe(false);
    expect(confirmationValid(spendCheck(a('5M_25M', 60_000_000), 'USD'), stored)).toBe(false);
    expect(confirmationValid(spendCheck(a('25M_50M', 60_000_000), 'EUR'), stored)).toBe(false);
  });
  it('a missing, unreadable or incomplete confirmation is invalid (fail closed)', () => {
    for (const bad of [null, undefined, '', 'not json', '[]', '{}', JSON.stringify({ ...JSON.parse(stored), schema: 'other' }),
      JSON.stringify({ ...JSON.parse(stored), reason: '' }), JSON.stringify({ ...JSON.parse(stored), confirmedBy: '' }), JSON.stringify({ ...JSON.parse(stored), amount: '60000000' })]) {
      expect(confirmationValid(check, bad as any), String(bad)).toBe(false);
    }
  });
  it('a confirmation cannot be made when there is nothing to confirm', () => {
    expect(() => spendConfirmation(spendCheck(a('25M_50M', 30_000_000), 'USD'), 'x', 'c@example.com', 't')).toThrow();
    expect(() => spendConfirmation(spendCheck(a('25M_50M', undefined), 'USD'), 'x', 'c@example.com', 't')).toThrow();
  });
  it('the page summary has no amount or reason', () => {
    expect(spendCheckSummary(check, stored)).toEqual({ status: 'out_of_band', needsConfirmation: true, confirmed: true, outstanding: false });
    expect(spendCheckSummary(check, null)).toEqual({ status: 'out_of_band', needsConfirmation: true, confirmed: false, outstanding: true });
    expect(JSON.stringify(spendCheckSummary(check, stored))).not.toMatch(/60000000|reason|example/);
  });
});

describe('B-3: the confirmation reason', () => {
  it('is required: missing, empty, whitespace-only, control characters only, or not text', () => {
    for (const v of [undefined, null, '', '   ', '\n\t ', '\u0000\u0007', 42, {}, []]) expect(parseConfirmationReason(v), JSON.stringify(v)).toEqual({ ok: false, error: 'confirmation_reason_required' });
  });
  it('is at most 2,000 characters after normalisation', () => {
    expect(MAX_CONFIRMATION_REASON).toBe(2000);
    expect(parseConfirmationReason('x'.repeat(2000))).toEqual({ ok: true, reason: 'x'.repeat(2000) });
    expect(parseConfirmationReason('x'.repeat(2001))).toEqual({ ok: false, error: 'confirmation_reason_too_long' });
    // Surrounding space and runs of space do not count.
    expect(parseConfirmationReason(`  ${'x'.repeat(2000)}  `)).toEqual({ ok: true, reason: 'x'.repeat(2000) });
  });
  it('a one-character reason is enough; control characters become spaces', () => {
    expect(parseConfirmationReason('y')).toEqual({ ok: true, reason: 'y' });
    expect(parseConfirmationReason(' Client\nfinance\t\tconfirmed ')).toEqual({ ok: true, reason: 'Client finance confirmed' });
  });
});

describe('B-3: engine version', () => {
  // Methodology 8.0.0 moved the engine to 10.10.0 (retired-question codes, archived bank for earlier reports); the spend check is unchanged.
  // Methodology 9.0.0 moved it to 11.0.0 (weighted scoring), 9.1.0 to 11.1.0 (named scoring methods) step 4 to 11.2.0 (bank archive) 9.3.0 to 11.3.0 (Fulcrum) 9.4.0 to 11.4.0 (Meridians) 9.5.0 to 11.5.0 (method choice) and the report model's 'maturity' unit to 11.5.1; the spend check is unchanged.
  it('is 11.5.1 (10.9.0 introduced the spend check)', () => expect(release.ENGINE_VERSION).toBe('11.5.1'));
});

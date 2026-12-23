/**
 * The training data and the reward decide what the model learns, so these tests check that labels are right, that the
 * splits do not leak, and that easy ways to cheat the reward score badly.
 */
import { describe, expect, it } from 'vitest';
import { buildDataset } from '../src/dataset';
import { gateCases, syntheticCases } from '../src/cases';
import { factsOf } from '../src/facts';
import { examplesFor, questionsFor, TEST_FOCUS, TRAIN_FOCUS, type Example, type Task } from '../src/tasks';
import { misattributed, resultIn, scoreReply } from '../src/reward';
import { handler } from '../src/reward-lambda';
import { evaluate } from '../src/evaluate';
import { endpoint } from '../src/chat';

const data = buildDataset('pilot');
const of = <T extends Task>(xs: Example[], task: T) => xs.filter(e => e.reference_answer.task === task);
const score = (e: Example, reply: unknown) => scoreReply(typeof reply === 'string' ? reply : JSON.stringify(reply), e.messages[1].content, e.reference_answer);
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** A correct reply built from the reference and the brief. */
function ideal(e: Example): unknown {
  const ref = e.reference_answer;
  if (ref.task === 'reasoning') return { answer: ref.answer };
  if (ref.task === 'validation') return { verdict: ref.errors.length ? 'fail' : 'pass', errors: ref.errors.map(x => ({ ...x, reason: 'Differs from the result.' })) };
  const t = ref.topFindings;
  return {
    summary: 'This report describes how the organisation manages the subject on the answers given, and it sets out where attention is needed first. The picture is mixed, with some practices in place and others still missing across the teams that were assessed.\n\nThe findings below deserve early attention from leadership, because later work depends on them. Each one has a clear owner and should be reviewed at a regular meeting.',
    priorities: [...t.map(x => `Give early attention to this point: ${x}.`), 'Review progress with the leadership team at a regular meeting.', 'Keep a clear record of each decision and who made it.'].slice(0, 5),
    nextSteps: ['The CIO confirms the order of work with the leadership team.', 'The finance lead agrees how progress will be reported each month.', 'The engineering lead names an owner for every open action.']
  };
}

describe('training data', () => {
  it('has enough examples for Bedrock and the shape it asks for', () => {
    expect(data.train.length).toBeGreaterThanOrEqual(100);
    for (const e of data.train) {
      expect(e.messages.map(m => m.role)).toEqual(['system', 'user']);
      expect(e.reference_answer.task).toBeTruthy();
    }
    expect(new Set(data.train.map(e => e.id)).size).toBe(data.train.length);
  });
  it('is the same on every build', () => expect(buildDataset('pilot')).toEqual(data));
  it('shares no assessment between splits, and keeps the approved eval cases for the test', () => {
    const briefs = (xs: Example[]) => new Set(xs.map(e => JSON.stringify(resultIn(e.messages[1].content))));
    const [tr, va, te] = [briefs(data.train), briefs(data.validation), briefs(data.test)];
    for (const b of te) expect(tr.has(b) || va.has(b)).toBe(false);
    for (const b of va) expect(tr.has(b)).toBe(false);
    for (const c of gateCases()) expect(te.has(JSON.stringify(c.brief))).toBe(true);
  });
  it('tests on focus notes that training never shows', () => {
    for (const a of ['cost-iq', 'sovereign-iq'] as const) expect(TEST_FOCUS[a].filter(f => TRAIN_FOCUS[a].includes(f))).toEqual([]);
  });
  it('never offers a "wrong" value that another fact in the same brief makes true', () => {
    for (const c of [...gateCases(), ...syntheticCases(60, 77, new Set())]) {
      const facts = factsOf(c), truths = new Set(facts.flatMap(f => f.phrase.map(p => p(f.value))));
      for (const f of facts) for (const w of f.wrong) expect(truths.has(f.phrase[0](w)), f.phrase[0](w)).toBe(false);
    }
  });
  it('only says "not in the result" for questions the result cannot answer', () => {
    for (const c of syntheticCases(60, 99, new Set())) for (const q of questionsFor(c)) expect(q.answer === null, q.ask).toBe(/null if the result does not say/.test(q.ask));
  });
});

describe('reward', () => {
  it('gives correct answers full marks, and grounded narratives most of them', () => {
    for (const e of data.test) {
      const s = score(e, ideal(e)).score;
      if (e.reference_answer.task === 'narrative') expect(s, `${e.id} ${JSON.stringify(score(e, ideal(e)).metrics)}`).toBeGreaterThan(0.85);
      else expect(s, e.id).toBeCloseTo(1);
    }
  });
  it('gives nothing for prose, code fences or extra keys', () => {
    for (const e of data.test.slice(0, 30)) {
      expect(score(e, 'Here is the answer you asked for.').score).toBe(0);
      expect(score(e, '```json\n' + JSON.stringify(ideal(e)) + '\n```').score).toBe(0);
      expect(score(e, { ...(ideal(e) as object), note: 'x' }).score).toBe(0);
    }
  });
  it('makes an ungrounded narrative score below every grounded one', () => {
    for (const e of of(data.test, 'narrative')) {
      const good: any = ideal(e);
      for (const lie of ['We guarantee a return.', 'The score was 987654 last year.', 'Move the estate to Alibaba this year.']) {
        expect(score(e, { ...good, summary: `${good.summary} ${lie}` }).score).toBeLessThanOrEqual(0.2);
      }
      expect(score(e, { summary: 'Fine.', priorities: ['Ok.'], nextSteps: ['Ok.'] }).score).toBeLessThan(0.75);
    }
  });
  it('catches a real number given to the wrong dimension', () => {
    const brief = { dimensions: [{ name: 'Spend Transparency', score: 24, questionsAnswered: 5 }, { name: 'Cost Governance', score: 52, questionsAnswered: 8 }] };
    expect(misattributed('Spend Transparency scores 24.', brief)).toBe(0);
    expect(misattributed('Spend Transparency scores 52.', brief)).toBe(1);
    expect(misattributed('Spend Transparency scores 24 and Cost Governance 52.', brief)).toBe(0);
  });
  it('does not pay for lazy report checking', () => {
    const v = of(data.test, 'validation');
    const passAll = mean(v.map(e => score(e, { verdict: 'pass', errors: [] }).score));
    const flagAll = mean(v.map(e => {
      const n = e.messages[1].content.split('<draft>')[1].match(/^\d+\./gm)!.length;
      return score(e, { verdict: 'fail', errors: Array.from({ length: n }, (_, i) => ({ statement: i + 1, type: 'wrong_attribute', reason: '' })) }).score;
    }));
    expect(passAll).toBeLessThan(0.5);
    expect(flagAll).toBeLessThan(0.5);
  });
  it('does not pay for always answering null', () => {
    expect(mean(of(data.test, 'reasoning').map(e => score(e, { answer: null }).score))).toBeLessThan(0.35);
  });
});

describe('reward Lambda', () => {
  const e = data.test.find(x => x.reference_answer.task === 'validation')!;
  const item = (reply: string, reference: unknown = e.reference_answer) => ({ id: '1', messages: [...e.messages, { role: 'assistant', content: reply }], metadata: { reference_answer: reference as any } });
  it('returns the shape Bedrock expects, for object and text references', async () => {
    const reply = JSON.stringify(ideal(e));
    for (const ref of [e.reference_answer, JSON.stringify(e.reference_answer)]) {
      const [g] = await handler([item(reply, ref)]);
      expect(g).toMatchObject({ id: '1', aggregate_reward_score: 1 });
      expect(g.metrics_list[0]).toEqual({ name: 'validation', value: 1, type: 'Reward' });
    }
  });
  it('scores a bad reply 0 but fails loudly on a broken sample', async () => {
    expect((await handler([item('not json')]))[0].aggregate_reward_score).toBe(0);
    await expect(handler([{ ...item('{}'), metadata: {} }])).rejects.toThrow('reference_answer');
  });
});

describe('evaluation', () => {
  it('counts failed calls instead of hiding them', async () => {
    let n = 0;
    const byUser = new Map(data.test.map(e => [e.messages[1].content + e.messages[0].content, e]));
    const r = await evaluate(data.test.slice(0, 9), async m => { if (n++ === 0) throw new Error('throttled'); return { text: JSON.stringify(ideal(byUser.get(m[1].content + m[0].content)!)), inputTokens: 10, outputTokens: 5 }; });
    expect(r.errors).toBe(1);
    expect(r.inputTokens).toBe(80);
    expect(r.rows.filter(x => x.score > 0.85)).toHaveLength(8);
  });
  it('only sends the key to Amazon Bedrock', () => {
    expect(() => endpoint({ OPENAI_API_KEY: 'k', OPENAI_BASE_URL: 'https://api.openai.com/v1' })).toThrow('not an Amazon Bedrock endpoint');
    expect(endpoint({ OPENAI_API_KEY: 'k', OPENAI_BASE_URL: 'https://bedrock-mantle.us-west-2.api.aws/v1/' }).baseUrl).toBe('https://bedrock-mantle.us-west-2.api.aws/v1');
    expect(endpoint({ OPENAI_API_KEY: 'k', OPENAI_BASE_URL: 'https://bedrock-runtime.ap-south-1.amazonaws.com/openai/v1' })).toBeTruthy();
  });
});

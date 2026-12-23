/** The three splits. They never share an assessment, and the approved eval cases are only in the test split. */
import { gateCases, syntheticCases } from './cases';
import { examplesFor, type Example, type Split } from './tasks';

export const SIZES = { pilot: { train: 70, validation: 20, test: 25 }, full: { train: 1000, validation: 60, test: 75 } } as const;
export type Size = keyof typeof SIZES;
/** Test cases do not depend on the size, so a pilot and a full run are compared on the same leading cases. */
const FIRST_SEED: Record<Split, number> = { test: 11, validation: 500_000_011, train: 1_000_000_011 };

export function buildDataset(size: Size): Record<Split, Example[]> {
  const gate = gateCases();
  const seen = new Set(gate.map(c => c.hash));
  const make = (split: Split) => syntheticCases(SIZES[size][split], FIRST_SEED[split], seen);
  const test = [...gate, ...make('test')], validation = make('validation'), train = make('train');
  return {
    train: train.flatMap(c => examplesFor(c, 'train')),
    validation: validation.flatMap(c => examplesFor(c, 'validation')),
    test: test.flatMap(c => examplesFor(c, 'test'))
  };
}

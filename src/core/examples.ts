import examplesJson from '../data/examples.json';
import type { Category, DishExample } from './types';

/** 料理例シード（docs/spec.md §5 / 付録 A-2）。整合性は examples.test.ts で検証する。 */
export const EXAMPLES = examplesJson as DishExample[];

/** category × sv に対応する料理例の候補を返す（入力補完用）。 */
export function examplesFor(category: Category, sv: number): string[] {
  return EXAMPLES.filter((example) => example.category === category && example.sv === sv).flatMap(
    (example) => example.examples,
  );
}

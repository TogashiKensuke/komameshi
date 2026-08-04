import examplesJson from '../data/examples.json';
import type { Category, CategoryExample } from './types';

/** 料理例シード（docs/spec.md §5 / 付録 A-2）。整合性は examples.test.ts で検証する。 */
export const EXAMPLES = examplesJson as CategoryExample[];

/** category × sv に対応する料理例の候補を返す（入力補完用）。 */
export function examplesFor(category: Category, sv: number): string[] {
  return EXAMPLES.filter((example) => example.category === category && example.sv === sv).flatMap(
    (example) => example.examples,
  );
}

/** ある区分の料理例を SV 昇順で返す（読み物の料理例一覧・/app の抜粋で共用）。 */
export function examplesByCategory(category: Category): CategoryExample[] {
  return EXAMPLES.filter((example) => example.category === category).sort((a, b) => a.sv - b.sv);
}

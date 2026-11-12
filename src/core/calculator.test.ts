import { describe, expect, it } from 'vitest';
import {
  CALCULATOR_ITEMS,
  calculatorDay,
  calculatorSuggestionPool,
  EXAMPLES,
  categoryTotals,
  DISHES,
  dishCategories,
  dishSv,
  findCalculatorItem,
} from './index';

describe('CALCULATOR_ITEMS（SV計算ページの選択肢 #29）', () => {
  const all = CALCULATOR_ITEMS.flatMap((group) => group.items);

  it('早見表の全品を含む', () => {
    for (const dish of DISHES) expect(findCalculatorItem(dish.name), dish.name).toBeDefined();
  });

  it('料理名が重複しない（名前で選ぶので、重複すると選んだのと違う料理が入る）', () => {
    const names = all.map((item) => item.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('早見表に無い日常の料理を料理例で補う（ごはん中盛り・焼き魚・果物・牛乳）', () => {
    expect(findCalculatorItem('ごはん中盛り1杯')?.sv).toEqual({ shushoku: 1.5 });
    expect(findCalculatorItem('焼き魚')?.sv).toEqual({ shusai: 2 });
    expect(findCalculatorItem('みかん1個')?.sv).toEqual({ fruit: 1 });
    expect(findCalculatorItem('牛乳瓶1本')?.sv).toEqual({ milk: 2 });
  });

  it('早見表と同じ料理を別の値で持つ料理例は出さない（同じ料理で合計が変わる計算機にしない）', () => {
    for (const name of ['スパゲッティ', 'ハンバーグステーキ']) {
      // 前提: 料理例には実在する（リストが空振りしていない）
      expect(EXAMPLES.some((e) => e.examples.includes(name)), name).toBe(true);
      expect(findCalculatorItem(name), name).toBeUndefined();
    }
  });

  it('早見表と別名に見える料理例は、値が同じか、除外済みのどちらか（データ追加時に黙って食い違わせない）', () => {
    // 括弧書き・個数・盛り量を外して前方一致する組を「別名の疑い」とする。区分が違う組
    // （ぶどう半房／ぶどうパン）は別の料理なので見ない。完全には防げないが、黙ってすり抜けるのは防ぐ。
    const base = (name: string) =>
      name
        .replace(/[（(].*?[)）]/g, '')
        .replace(/[0-9０-９]+(個|杯|枚|本|切れ|パック|かけ)$/, '')
        .replace(/(小盛り|中盛り|一皿|半分|半房)$/, '');
    for (const example of EXAMPLES) {
      for (const name of example.examples) {
        for (const dish of DISHES) {
          const [a, b] = [base(name), base(dish.name)];
          if (!(a.startsWith(b) || b.startsWith(a)) || dishSv(dish, example.category) === 0) continue;
          const sameValue =
            JSON.stringify(dish.sv) === JSON.stringify({ [example.category]: example.sv });
          const excluded = findCalculatorItem(name) === undefined || name === dish.name;
          expect(sameValue || excluded, `${name} と ${dish.name} の値が違うのに両方選べる`).toBe(true);
        }
      }
    }
  });

  it('同名の料理は早見表の値を使う', () => {
    const natto = DISHES.find((dish) => dish.name === '納豆')!;
    expect(findCalculatorItem('納豆')?.sv).toEqual(natto.sv);
  });
});

describe('calculatorDay', () => {
  it('複合料理を区分ごとに分けて合計する', () => {
    const curry = findCalculatorItem('カレーライス')!;
    const apple = findCalculatorItem('りんご半分')!;
    const totals = categoryTotals(calculatorDay([curry, curry, apple]));
    expect(totals.shushoku).toBe(2 * dishSv(curry, 'shushoku'));
    expect(totals.fukusai).toBe(2 * dishSv(curry, 'fukusai'));
    expect(totals.fruit).toBe(1);
  });

  it('何も選んでいなければ料理なし', () => {
    expect(calculatorDay([]).entries).toEqual([]);
  });

  it('同じ料理を2回選んでも id が衝突しない', () => {
    const rice = findCalculatorItem('おにぎり')!;
    const ids = calculatorDay([rice, rice]).entries.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('calculatorSuggestionPool（計算ページの一品提案の元）', () => {
  it('選択肢のうち1区分だけの料理から作り、複合料理は含めない', () => {
    const names = calculatorSuggestionPool().flatMap((row) => row.examples);
    for (const name of names) {
      const item = findCalculatorItem(name);
      expect(item, name).toBeDefined();
      expect(dishCategories(item!)).toHaveLength(1);
    }
    expect(names).not.toContain('カレーライス');
  });

  it('区分・SV が料理の値と一致する', () => {
    for (const row of calculatorSuggestionPool()) {
      for (const name of row.examples) {
        expect(findCalculatorItem(name)!.sv[row.category], name).toBe(row.sv);
      }
    }
  });
});

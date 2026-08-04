import { describe, expect, it } from 'vitest';
import { EXAMPLES, examplesByCategory, examplesFor } from './examples';
import { CATEGORIES } from './types';

// 読み物本文が examples.json（公式の拡大図）を引用している主張のピン留め。
// dishes.json 側は dishes.test.ts が留めているが、**比較のもう一方が固定されていなかった**ため、
// 拡大図の値を書き換えても全テストが緑のまま本文だけが誤りになる状態だった（reviewer 指摘 2026-08-04）。
// とくに「公式は野菜サラダを副菜1つとして例示している」は、記事が自説より公式を先に置く形へ
// 直したときの根拠そのもの（devil 指摘 2026-08-04）なので、消えたら本文の立て付けごと崩れる。
describe('読み物本文が引用している拡大図の値', () => {
  it('副菜1つの例に、side-dishes が名指しする4品が含まれる', () => {
    const fukusai1 = examplesFor('fukusai', 1);
    for (const name of ['野菜サラダ', 'ほうれん草のお浸し', 'ひじきの煮物', '具だくさん味噌汁']) {
      expect(fukusai1, `pages/side-dishes.astro が「${name}」を副菜1つの例として挙げている`).toContain(
        name,
      );
    }
  });

  it('早見表との食い違い2件の「拡大図側」の値（dishes.test.ts と対で1組）', () => {
    // /dishes と /examples の両方が「出典が違うので数値が違う」と本文で明示している2件。
    // 早見表側は dishes.test.ts がピン留め済み（ハンバーグ 副菜1・主菜3 / スパゲッティ 主食2・副菜1）。
    expect(examplesFor('shusai', 3)).toContain('ハンバーグステーキ');
    expect(examplesFor('shushoku', 2)).toContain('スパゲッティ');
  });

  it('果物1つの例（/dishes が「早見表に果物が無い理由」の節で名指し）', () => {
    const fruit1 = examplesFor('fruit', 1);
    expect(fruit1).toContain('みかん1個');
    expect(fruit1).toContain('りんご半分');
  });
});

describe('EXAMPLES シード', () => {
  it('5区分すべてに料理例がある', () => {
    for (const category of CATEGORIES) {
      expect(EXAMPLES.some((example) => example.category === category)).toBe(true);
    }
  });

  it('未知の category が混入していない（不正データ早期検知）', () => {
    for (const example of EXAMPLES) {
      expect(CATEGORIES).toContain(example.category);
    }
  });

  it('sv は正の数で examples は空でない', () => {
    for (const example of EXAMPLES) {
      expect(example.sv).toBeGreaterThan(0);
      expect(example.examples.length).toBeGreaterThan(0);
    }
  });
});

describe('examplesFor', () => {
  it('category × sv に一致する候補を返す', () => {
    expect(examplesFor('shushoku', 1)).toContain('おにぎり1個');
    expect(examplesFor('shushoku', 1.5)).toEqual(['ごはん中盛り1杯']);
  });

  it('該当が無ければ空配列', () => {
    expect(examplesFor('milk', 99)).toEqual([]);
  });
});

describe('examplesByCategory', () => {
  it('指定区分のみを SV 昇順で返す', () => {
    const rows = examplesByCategory('shushoku');
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.category === 'shushoku')).toBe(true);
    const svs = rows.map((row) => row.sv);
    expect(svs).toEqual([...svs].sort((a, b) => a - b));
  });

  it('全区分で非空（/app 抜粋・料理例一覧の前提）', () => {
    for (const category of CATEGORIES) {
      expect(examplesByCategory(category).length).toBeGreaterThan(0);
    }
  });
});

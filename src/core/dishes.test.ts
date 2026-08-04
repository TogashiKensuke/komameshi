import { describe, expect, it } from 'vitest';
import { DISHES, averageSv, dishCategories, dishesByGenre, isCompositeDish } from './dishes';
import { CATEGORIES, DISH_GENRES } from './types';
import { TARGETS as TARGET_TABLE } from './balance';
import type { Dish } from './types';

/** テスト内で組み立てる最小の料理（データ由来でない、関数の振る舞いだけを見たいケース用）。 */
const dish = (sv: Dish['sv']): Dish => ({ name: 'テスト料理', genre: 'washoku', sv });

const byName = (name: string) => DISHES.find((d) => d.name === name);

describe('DISHES シード（公式 つ（SV）早見表）', () => {
  it('原典の全100品を保持している', () => {
    expect(DISHES).toHaveLength(100);
  });

  it('未知の genre / category が混入していない（不正データ早期検知）', () => {
    for (const d of DISHES) {
      expect(DISH_GENRES).toContain(d.genre);
      for (const key of Object.keys(d.sv)) {
        expect(CATEGORIES).toContain(key);
      }
    }
  });

  it('0 の区分はキーを持たない（空欄はキー不在で表す規約）', () => {
    for (const d of DISHES) {
      for (const value of Object.values(d.sv)) {
        expect(value).toBeGreaterThan(0);
      }
    }
  });

  it('すべての料理が最低1区分の SV を持つ', () => {
    for (const d of DISHES) {
      expect(dishCategories(d).length).toBeGreaterThan(0);
    }
  });

  it('料理名が重複していない（逆引きの一意性）', () => {
    const names = DISHES.map((d) => d.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('果物は全件で不在（早見表は料理の表で、果物は料理として載らない）', () => {
    expect(DISHES.some((d) => d.sv.fruit !== undefined)).toBe(false);
  });
});

// **読み物ページ全体**が数値を名指ししている料理は、ここで全件ピン留めする（当初は dishes.astro
// だけの規約だったが、side-dishes.astro が同じデータを引き始めたので対象をページ横断に広げた）。
// データだけ直して本文が古くなる（＝表と本文が矛盾する）事故を、テストで落とすのが目的。
// 集計値のピン（下の averageSv）では個々の料理の値の変化を検知できない——例えば「切り干し大根の煮物」が
// 1→2 になっても平均はほぼ動かないので、本文の「副菜1つ」だけが黙って誤りになる（reviewer 指摘 2026-08-04）。
// **本文に料理を書き足したら、この一覧にも足すこと**（reviewer / craftsman 指摘 2026-08-03）。
describe('記事本文が根拠にしている値（本文とデータの同期を固定する）', () => {
  it('カレーライス（分解の代表例）', () => {
    expect(byName('カレーライス')?.sv).toEqual({ shushoku: 2, fukusai: 2, shusai: 2 });
  });

  it('ラーメン / チャーシューメン（麺類は具で主菜が付いたり付かなかったりする）', () => {
    expect(byName('ラーメン')?.sv).toEqual({ shushoku: 2 });
    expect(byName('チャーシューメン')?.sv).toEqual({ shushoku: 2, fukusai: 1, shusai: 1 });
  });

  it('肉じゃが（いもは主食でなく副菜）', () => {
    expect(byName('肉じゃが')?.sv).toEqual({ fukusai: 3, shusai: 1 });
  });

  it('マカロニグラタン / ドリア（牛乳・乳製品が料理から入る）', () => {
    expect(byName('マカロニグラタン')?.sv).toEqual({ shushoku: 1, milk: 2 });
    expect(byName('ドリア')?.sv).toEqual({ shushoku: 1, shusai: 1, milk: 2 });
  });

  // ここから下は pages/side-dishes.astro が名指ししている料理。
  it('主菜の定番3品は副菜が付かない（「メインを決めても副菜は増えない」の実例）', () => {
    expect(byName('豚肉のしょうが焼き')?.sv).toEqual({ shusai: 3 });
    expect(byName('鮭の塩焼き')?.sv).toEqual({ shusai: 2 });
    expect(byName('鶏肉の唐揚げ')?.sv).toEqual({ shusai: 3 });
  });

  it('汁物・乾物・常備品で副菜1つになる料理（「今ある物で足せる」の実例）', () => {
    expect(byName('ひじきの煮物')?.sv).toEqual({ fukusai: 1 });
    expect(byName('じゃがいものみそ汁')?.sv).toEqual({ fukusai: 1 });
    expect(byName('野菜スープ')?.sv).toEqual({ fukusai: 1 });
    expect(byName('コーンスープ')?.sv).toEqual({ fukusai: 1 });
    expect(byName('切り干し大根の煮物')?.sv).toEqual({ fukusai: 1 });
  });

  it('量のある副菜は2つと数える（本文が「2つ」と書いている2品）', () => {
    expect(byName('野菜炒め')?.sv).toEqual({ fukusai: 2 });
    expect(byName('野菜の煮しめ')?.sv).toEqual({ fukusai: 2 });
  });

  it('量のある料理は副菜2〜3つ（本文の「数え落としているかも」の実例）', () => {
    expect(byName('ロールキャベツ')?.sv.fukusai).toBe(3);
    expect(byName('おでん')?.sv.fukusai).toBe(3);
    expect(byName('クリームシチュー')?.sv.fukusai).toBe(3);
    expect(byName('里芋の煮物')?.sv.fukusai).toBe(2);
  });

  it('公式が副菜1つとして挙げるサラダ（本文が examples.json との整合で言及）', () => {
    expect(byName('海藻とツナのサラダ')?.sv).toEqual({ fukusai: 1 });
    expect(byName('ゆでブロッコリーのサラダ')?.sv).toEqual({ fukusai: 1 });
  });

  it('牛乳・乳製品を含むのは5品だけ（本文の「料理から入ることがある」の前提）', () => {
    const withMilk = DISHES.filter((d) => d.sv.milk !== undefined).map((d) => d.name);
    expect(withMilk).toEqual([
      'ドリア',
      'マカロニグラタン',
      'ピザトースト',
      'ミックスサンドイッチ',
      'クリームシチュー',
    ]);
  });
});

// pages/side-dishes.astro は「主菜は1皿で足りるが副菜は4品要る」という非対称を主根拠にする。
// 本文の数字がデータと乖離すると、独自価値のはずの主張がそのまま誤りになるのでピン留めする。
// 小数第2位まで固定する（第1位だけだと 1.94→1.90 のような値の動きを取り逃す）。
describe('副菜が不足する構造（pages/side-dishes.astro の根拠）', () => {
  it('1皿あたりの平均SV: 主菜 1.95 / 副菜 1.37 / 主食 1.53', () => {
    expect(averageSv('shusai')).toBeCloseTo(1.95, 2);
    expect(averageSv('fukusai')).toBeCloseTo(1.37, 2);
    expect(averageSv('shushoku')).toBeCloseTo(1.53, 2);
  });

  it('主菜料理が連れてくる副菜は平均0.60つだけ', () => {
    expect(averageSv('shusai', 'fukusai')).toBeCloseTo(0.6, 2);
  });

  it('主菜のほうが1皿で多く稼げる（本文の非対称の向きが逆転していないか）', () => {
    // 数値ピンだけだと「両方同じ向きにずれた」場合に主張の崩壊を見逃す。向き自体も固定する。
    expect(averageSv('shusai')).toBeGreaterThan(averageSv('fukusai'));
    // 主菜に付いてくる副菜は、副菜料理そのものより明らかに少ない（「付いてこない」の根拠）。
    expect(averageSv('shusai', 'fukusai')).toBeLessThan(averageSv('fukusai'));
  });
});

describe('averageSv', () => {
  it('alongside 省略時は base と同じ区分（同一指定と一致する）', () => {
    expect(averageSv('fukusai')).toBe(averageSv('fukusai', 'fukusai'));
  });

  it('分母は base を持つ料理だけ（全100品で割っていない）', () => {
    // 全件で割っていれば 67/100 = 0.67 になる。49品で割った 1.37 と明確に違う。
    expect(averageSv('fukusai')).toBeGreaterThan(1);
  });

  it('空のスライスは throw（算術がデータの実在に依存しないことの確認）', () => {
    expect(() => averageSv('fukusai', 'fukusai', [])).toThrow(/1件も無い/);
  });

  it('合成データで算術を固定する（実データの現在値に依存しない）', () => {
    const rows: Dish[] = [
      { name: 'a', genre: 'washoku', sv: { fukusai: 1, shusai: 2 } },
      { name: 'b', genre: 'washoku', sv: { fukusai: 3 } },
      { name: 'c', genre: 'washoku', sv: { shusai: 1 } }, // 分母に入らない
    ];
    expect(averageSv('fukusai', 'fukusai', rows)).toBe(2); // (1+3)/2
    expect(averageSv('fukusai', 'shusai', rows)).toBe(1); // (2+0)/2
  });
});

// averageSv の doc は「行の切り方に原理的に免疫」ではなく「主菜 vs 副菜については検算済み」と
// 主張を弱めた（devil 指摘 2026-08-04）。その検算をテストとして固定する。値のピン留めだけでは
// 「両方が同じ向きにずれた」ときに主張の崩壊を見逃す。
describe('averageSv のスライス不変性（記事の主張の骨格）', () => {
  const single = DISHES.filter((d) => dishCategories(d).length === 1);
  const composite = DISHES.filter(isCompositeDish);

  it('単品行だけでも複合行だけでも、主菜のほうが1品で多く稼げる', () => {
    for (const [label, rows] of [
      ['全件', DISHES],
      ['単品のみ', single],
      ['複合のみ', composite],
    ] as const) {
      expect(
        averageSv('shusai', 'shusai', rows),
        `${label}: 主菜 > 副菜 が逆転した（記事の非対称の主張が崩れる）`,
      ).toBeGreaterThan(averageSv('fukusai', 'fukusai', rows));
    }
  });

  it('値の大きさはスライスで3割前後動く（＝順位以外は当てにできない）', () => {
    // 副菜の1品あたり平均: 全件1.37 / 単品のみ1.19 / 複合のみ1.57。
    // 「主菜 vs 副菜の向き」だけがスライスに耐えるのであって、値そのものは切り方に強く依存する。
    // doc が「他の区分・他の組み合わせに同じ保証は無い」と書いている根拠（消すと doc が裏付けを失う）。
    const all = averageSv('fukusai');
    expect(averageSv('fukusai', 'fukusai', single)).toBeLessThan(all * 0.95);
    expect(averageSv('fukusai', 'fukusai', composite)).toBeGreaterThan(all * 1.05);
  });

  it('主食と副菜は、どのスライスでも必要品数の範囲が重なる（順位を断定できない）', () => {
    // 記事が「主食と副菜のどちらがより不足するか」を断定していない根拠。
    // 全件: 主食3.3〜4.6 / 副菜3.7〜4.4、単品のみ: 主食4.1〜5.7 / 副菜4.2〜5.0 でいずれも重なる。
    const needed = (category: 'shushoku' | 'fukusai', rows: Dish[]) => {
      const perDish = averageSv(category, category, rows);
      const target = TARGET_TABLE.basic[category];
      return { min: target.min / perDish, max: target.max / perDish };
    };
    for (const rows of [DISHES, single, composite]) {
      const shushoku = needed('shushoku', rows);
      const fukusai = needed('fukusai', rows);
      expect(shushoku.min).toBeLessThan(fukusai.max);
      expect(fukusai.min).toBeLessThan(shushoku.max);
    }
  });
});

// examples.json（拡大図）との食い違い。読み物で「出典が違うので数値が違う」と明示している2件を固定し、
// 将来どちらかのデータが動いたときに、説明文だけ残って実態が変わる事故を防ぐ。
describe('examples.json との既知の食い違い（読み物で明示している2件）', () => {
  it('ハンバーグは早見表では付け合わせぶんの副菜1が付く（拡大図は主菜3のみ）', () => {
    expect(byName('ハンバーグ')?.sv).toEqual({ fukusai: 1, shusai: 3 });
  });

  it('スパゲッティ（ナポリタン）は早見表では副菜1が付く（拡大図は主食2のみ）', () => {
    expect(byName('スパゲッティ（ナポリタン）')?.sv).toEqual({ shushoku: 2, fukusai: 1 });
  });
});

describe('dishCategories', () => {
  it('CATEGORIES の正準順で返す（データの記述順に依らない）', () => {
    expect(dishCategories(dish({ shusai: 2, shushoku: 1, fukusai: 3 }))).toEqual([
      'shushoku',
      'fukusai',
      'shusai',
    ]);
  });

  it('SV を持たない区分は含めない', () => {
    expect(dishCategories(dish({ shushoku: 1 }))).toEqual(['shushoku']);
  });

  it('SV が空なら空配列（防御的な境界）', () => {
    expect(dishCategories(dish({}))).toEqual([]);
  });
});

describe('isCompositeDish', () => {
  it('2区分以上なら複合料理', () => {
    expect(isCompositeDish(dish({ shushoku: 2, shusai: 2 }))).toBe(true);
  });

  it('1区分だけなら複合料理ではない', () => {
    expect(isCompositeDish(dish({ fukusai: 1 }))).toBe(false);
  });

  it('SV が空なら複合料理ではない', () => {
    expect(isCompositeDish(dish({}))).toBe(false);
  });
});

describe('dishesByGenre', () => {
  it('指定ジャンルのみを返し、全ジャンルが非空', () => {
    for (const genre of DISH_GENRES) {
      const rows = dishesByGenre(genre);
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every((d) => d.genre === genre)).toBe(true);
    }
  });

  it('ジャンル別の合計が全件と一致する（取りこぼし・重複の検知）', () => {
    const total = DISH_GENRES.reduce((sum, genre) => sum + dishesByGenre(genre).length, 0);
    expect(total).toBe(DISHES.length);
  });

  it('元データを破壊しない（filter の新配列を返す）', () => {
    const before = DISHES.map((d) => d.name);
    dishesByGenre('washoku');
    expect(DISHES.map((d) => d.name)).toEqual(before);
  });
});

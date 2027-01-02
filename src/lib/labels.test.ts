import { describe, expect, it } from 'vitest';
import {
  DISH_GENRE_LABELS,
  archivedDayLabel,
  daySummary,
  dishPageText,
  dishSvText,
  formatDayDate,
  formatSvRange,
} from './labels';
import { CATEGORIES, DISHES, DISH_GENRES, createEntry, dishSv, featuredDishes } from '../core';
import type { Category } from '../core';

// 曜日はネイティブ Date（UTC）と同じ基準で出す（date.ts weekdayOf と一致）。
function expectedWeekday(iso: string): string {
  return ['日', '月', '火', '水', '木', '金', '土'][new Date(`${iso}T00:00:00Z`).getUTCDay()];
}

describe('formatDayDate', () => {
  it('「M/D（曜）」形式にする（ゼロ埋めしない）', () => {
    expect(formatDayDate('2026-07-01')).toBe(`7/1（${expectedWeekday('2026-07-01')}）`);
    expect(formatDayDate('2026-12-25')).toBe(`12/25（${expectedWeekday('2026-12-25')}）`);
  });
});

describe('daySummary', () => {
  it('品数と区分内訳を「 / 」でつなぐ', () => {
    const entries = [
      createEntry('e1', { category: 'shushoku', sv: 2, dishName: 'ごはん' }),
      createEntry('e2', { category: 'fukusai', sv: 1, dishName: 'サラダ' }),
    ];
    expect(daySummary(entries)).toBe('2品 / 主食2、副菜1');
  });

  it('料理が無い日は品数だけ（区切り記号を残さない）', () => {
    expect(daySummary([])).toBe('0品');
  });

  it('区分名の中黒（牛乳・乳製品）と区切りが混ざらない', () => {
    const entries = [
      createEntry('e1', { category: 'shusai', sv: 2, dishName: '生姜焼き' }),
      createEntry('e2', { category: 'milk', sv: 1, dishName: 'ヨーグルト' }),
    ];
    // 「主菜2・牛乳・乳製品1」だと2区分か3区分か読めないので、区切りは「、」にしてある。
    expect(daySummary(entries)).toBe('2品 / 主菜2、牛乳・乳製品1');
  });
});

describe('formatSvRange', () => {
  it('既定は全角「〜」区切りで畳まない（単一値でも min〜max。BalanceBars の aria 用）', () => {
    expect(formatSvRange({ min: 5, max: 7 })).toBe('5〜7');
    expect(formatSvRange({ min: 2, max: 2 })).toBe('2〜2');
  });
  it('separator で区切りを差し替える（ツールの可視ゲージは半角「–」）', () => {
    expect(formatSvRange({ min: 5, max: 7 }, { separator: '–' })).toBe('5–7');
  });
  it('collapseSingle で min===max を1値に畳む（目標SV表用）。幅ありは畳まない', () => {
    expect(formatSvRange({ min: 2, max: 2 }, { collapseSingle: true })).toBe('2');
    expect(formatSvRange({ min: 5, max: 7 }, { collapseSingle: true })).toBe('5〜7');
  });
});

describe('archivedDayLabel', () => {
  it('日付があれば整形した日付を優先、無ければ label、label 空なら既定文言', () => {
    expect(archivedDayLabel({ label: '1日目', date: '2026-07-01' })).toBe(formatDayDate('2026-07-01'));
    expect(archivedDayLabel({ label: '買い出し日' })).toBe('買い出し日');
    expect(archivedDayLabel({ label: '' })).toBe('（無題の日）');
  });
});

describe('dishSvText', () => {
  const dishNamed = (name: string) => DISHES.find((d) => d.name === name)!;

  it('区分内訳を CATEGORIES の正準順で並べる', () => {
    expect(dishSvText(dishNamed('カレーライス'))).toBe('主食2、副菜2、主菜2');
  });

  it('SV を持たない区分は出さない', () => {
    expect(dishSvText(dishNamed('ラーメン'))).toBe('主食2');
  });

  // 「・」区切りだと「主食1・牛乳・乳製品2」となり2区分か3区分か読めなくなる。
  // categorySummary が読点を選んだ理由と同じで、ここを取り違えると表の意味が壊れる。
  it('区分名に中黒を含む「牛乳・乳製品」があっても区切りが曖昧にならない', () => {
    expect(dishSvText(dishNamed('マカロニグラタン'))).toBe('主食1、牛乳・乳製品2');
    expect(dishSvText(dishNamed('ドリア'))).toBe('主食1、主菜1、牛乳・乳製品2');
  });
});

// 料理別ページの題・説明文・導入文（#94）。区分と数は、文から読み取って早見表のデータと照合する。
describe('dishPageText', () => {
  const pageTextOf = (name: string) => dishPageText(DISHES.find((d) => d.name === name)!);
  // 実装の CATEGORY_LABELS を使わず、ここに書いた区分名と照合する。
  const LABELS: Record<Category, string> = {
    shushoku: '主食',
    fukusai: '副菜',
    shusai: '主菜',
    milk: '牛乳・乳製品',
    fruit: '果物',
  };
  const ANSWER = /^(.+?)は、食事バランスガイドの数え方では(.+?)(です|の両方に入ります|の(\d)区分に入ります)（(.+?)）。/;

  it('個別ページのある全料理で、答えの区分と数が早見表のデータと一致する', () => {
    const dishes = featuredDishes();
    expect(dishes.length).toBeGreaterThanOrEqual(15);
    for (const dish of dishes) {
      const expected = CATEGORIES.map((category) => ({ label: LABELS[category], sv: dishSv(dish, category) })).filter(
        ({ sv }) => sv > 0,
      );
      const { description, lead } = dishPageText(dish);
      for (const text of [description, lead]) {
        const [, name, categories, ending, count, breakdown] = ANSWER.exec(text) ?? [];
        expect(name, text).toBe(dish.name);
        expect(categories.split(/と|、/), text).toEqual(expected.map(({ label }) => label));
        expect(breakdown, text).toBe(expected.map(({ label, sv }) => `${label}${sv}つ`).join('、'));
        if (expected.length === 1) expect(ending, text).toBe('です');
        else if (expected.length === 2) expect(ending, text).toBe('の両方に入ります');
        else expect(Number(count), text).toBe(expected.length);
      }
    }
  });

  it('題の問いは、主食を含む料理は「主食？主菜？」、含まない料理は「主菜？副菜？」', () => {
    expect(pageTextOf('オムライス').title).toBe('オムライスは主食？主菜？何つかの内訳も');
    expect(pageTextOf('肉じゃが').title).toBe('肉じゃがは主菜？副菜？何つかの内訳も');
    for (const dish of featuredDishes()) {
      const question = dish.sv.shushoku ? '主食？主菜？' : '主菜？副菜？';
      expect(dishPageText(dish).title).toBe(`${dish.name}は${question}何つかの内訳も`);
    }
  });

  it('区分が1つ・2つ・3つの料理で、導入文が自然につながる', () => {
    expect(pageTextOf('ラーメン').lead).toBe(
      'ラーメンは、食事バランスガイドの数え方では主食です（主食2つ）。（本サイトは非公式の解説です）',
    );
    expect(pageTextOf('オムライス').lead).toBe(
      'オムライスは、食事バランスガイドの数え方では主食と主菜の両方に入ります（主食2つ、主菜2つ）。複数の区分にまたがる複合料理なので、区分ごとに分けて数えます。（本サイトは非公式の解説です）',
    );
    expect(pageTextOf('カレーライス').lead).toBe(
      'カレーライスは、食事バランスガイドの数え方では主食、副菜、主菜の3区分に入ります（主食2つ、副菜2つ、主菜2つ）。複数の区分にまたがる複合料理なので、区分ごとに分けて数えます。（本サイトは非公式の解説です）',
    );
  });
});

describe('DISH_GENRE_LABELS', () => {
  it('全ジャンルに日本語名がある（表の見出しが欠けない）', () => {
    for (const genre of DISH_GENRES) {
      expect(DISH_GENRE_LABELS[genre]).toBeTruthy();
    }
  });
});

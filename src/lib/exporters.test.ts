import { describe, expect, it } from 'vitest';
import type { Plan, ShoppingItem } from '../core';
import { formatDayDate } from './labels';
import { archiveRows, planIcsEvents, planRows, shoppingRows } from './exporters';

function samplePlan(): Plan {
  return {
    version: 2,
    targetTier: 'basic',
    days: [
      {
        id: 'd1',
        label: '1日目',
        date: '2026-07-01',
        entries: [
          { id: 'e1', meal: 'breakfast', category: 'shushoku', sv: 1, dishName: 'ごはん', recipeUrl: 'https://ex.com/r' },
          { id: 'e2', category: 'fruit', sv: 1, dishName: 'みかん' }, // meal 未指定 → その他
        ],
      },
      { id: 'd2', label: '2日目', date: '2026-07-02', entries: [] }, // 空の日
      {
        id: 'u1',
        label: '買い出し日', // 日付なしの日
        entries: [{ id: 'e3', meal: 'dinner', category: 'shusai', sv: 2, dishName: 'カレー' }],
      },
    ],
  };
}

describe('shoppingRows', () => {
  it('ヘッダ＋品目行を返す', () => {
    const items: ShoppingItem[] = [{ name: '米', amount: 1.5, unit: '合' }];
    expect(shoppingRows(items)).toEqual([
      ['品目', '数量', '単位'],
      ['米', '1.5', '合'],
    ]);
  });
});

describe('planRows', () => {
  it('ヘッダ＋エントリ行（食事順・日本語ラベル・参考URL）。空の日は行なし、日付なしの日は位置の通し番号', () => {
    expect(planRows(samplePlan())).toEqual([
      ['日付', '食事', '区分', '料理', 'SV(つ)', '参考URL'],
      ['2026-07-01', '朝食', '主食', 'ごはん', '1', 'https://ex.com/r'],
      ['2026-07-01', 'その他', '果物', 'みかん', '1', ''], // recipeUrl 無しは空
      // 日付なしの u1 は配列3番目(index 2) → "3日目"。保存 label('買い出し日') ではなく位置で識別する。
      ['3日目', '夕食', '主菜', 'カレー', '2', ''],
    ]);
  });
});

describe('archiveRows', () => {
  function planWithArchive(): Plan {
    return {
      ...samplePlan(),
      archive: [
        // 先に退避した方（＝上限超過で先に消える方）を配列先頭に置く。
        { id: 'a1', label: '先週', date: '2026-06-20', entries: [{ id: 'x1', meal: 'dinner', category: 'shusai', sv: 2, dishName: 'カレー' }] },
        { id: 'a2', label: '買い出し日', entries: [{ id: 'x2', category: 'fukusai', sv: 1, dishName: 'サラダ' }] }, // 日付なし
      ],
    };
  }

  it('新しい順で書き出し、日付なしの日は保存 label で識別する', () => {
    expect(archiveRows(planWithArchive())).toEqual([
      ['日付', '食事', '区分', '料理', 'SV(つ)', '参考URL'],
      // 末尾が新しい → a2 が先。位置の通し番号ではなく保存 label を使う（凍結スナップショットのため）。
      ['買い出し日', 'その他', '副菜', 'サラダ', '1', ''],
      ['2026-06-20', '夕食', '主菜', 'カレー', '2', ''],
    ]);
  });

  it('plan.archive を破壊しない（表示の並びを壊さない）', () => {
    const plan = planWithArchive();
    archiveRows(plan);
    expect(plan.archive?.map((d) => d.id)).toEqual(['a1', 'a2']); // 呼び出し後も元の順
  });

  it('アクティブな日は混ざらない（履歴だけを書き出す）', () => {
    const rows = archiveRows(planWithArchive()).flat();
    expect(rows).not.toContain('ごはん'); // days 側の料理
    expect(rows).not.toContain('2026-07-01');
  });

  it('archive が無い/空ならヘッダだけ返す（呼び出し側が「中身なし」を判定できる）', () => {
    expect(archiveRows(samplePlan())).toEqual([['日付', '食事', '区分', '料理', 'SV(つ)', '参考URL']]);
    expect(archiveRows({ ...samplePlan(), archive: [] })).toHaveLength(1);
  });
});

describe('planIcsEvents', () => {
  it('日付があり、かつエントリのある日だけを終日予定にする（日付なし・空は除外）', () => {
    const events = planIcsEvents(samplePlan());
    expect(events).toHaveLength(1); // d2 は空、u1 は日付なしなので出さない
    expect(events[0].uid).toBe('komameshi-2026-07-01@komameshi.gatowostudio.com');
    expect(events[0].start).toBe('2026-07-01');
    expect(events[0].summary).toBe(`献立 ${formatDayDate('2026-07-01')}`);
    expect(events[0].description).toContain('朝食: ごはん(主食1)');
    expect(events[0].description).toContain('その他: みかん(果物1)');
  });
});

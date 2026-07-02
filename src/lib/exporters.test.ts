import { describe, expect, it } from 'vitest';
import type { Plan, ShoppingItem } from '../core';
import { formatDayDate } from './labels';
import { planIcsEvents, planRows, shoppingRows } from './exporters';

function samplePlan(): Plan {
  return {
    version: 2,
    targetTier: 'basic',
    days: [
      {
        id: 'd1',
        date: '2026-07-01',
        entries: [
          { id: 'e1', meal: 'breakfast', category: 'shushoku', sv: 1, dishName: 'ごはん' },
          { id: 'e2', category: 'fruit', sv: 1, dishName: 'みかん' }, // meal 未指定 → その他
        ],
      },
      { id: 'd2', date: '2026-07-02', entries: [] }, // 空の日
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
  it('ヘッダ＋エントリ行（食事順・日本語ラベル）を返す。空の日は行を作らない', () => {
    expect(planRows(samplePlan())).toEqual([
      ['日付', '食事', '区分', '料理', 'SV(つ)'],
      ['2026-07-01', '朝食', '主食', 'ごはん', '1'],
      ['2026-07-01', 'その他', '果物', 'みかん', '1'],
    ]);
  });
});

describe('planIcsEvents', () => {
  it('エントリのある日だけを終日予定にする', () => {
    const events = planIcsEvents(samplePlan());
    expect(events).toHaveLength(1); // d2 は空なので出さない
    expect(events[0].uid).toBe('komameshi-2026-07-01@komameshi.gatowostudio.com');
    expect(events[0].start).toBe('2026-07-01');
    expect(events[0].summary).toBe(`献立 ${formatDayDate('2026-07-01')}`);
    expect(events[0].description).toContain('朝食: ごはん(主食1)');
    expect(events[0].description).toContain('その他: みかん(果物1)');
  });
});

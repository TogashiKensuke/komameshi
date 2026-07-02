// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { createDay, createEmptyPlan, PLAN_VERSION } from '../core';
import type { Plan } from '../core';
import { loadPlan, resolveInitialPlan, savePlan } from './persistence';

const KEY = 'komameshi:plan';

afterEach(() => localStorage.clear());

function samplePlan(): Plan {
  return { ...createEmptyPlan('high'), days: [createDay('d1', { label: '1日目', date: '2026-07-01' })] };
}

describe('persistence（localStorage 保存/復元）', () => {
  it('savePlan → loadPlan で往復復元できる', () => {
    const plan = samplePlan();
    savePlan(plan);
    expect(loadPlan()).toEqual(plan);
  });

  it('未保存なら null', () => {
    expect(loadPlan()).toBeNull();
  });

  it('壊れた JSON は null（握りつぶす）', () => {
    localStorage.setItem(KEY, '{not json');
    expect(loadPlan()).toBeNull();
  });

  it('未知の版（v3 より新しい）は null（移行対象外は破棄）', () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 999, targetTier: 'basic', days: [] }));
    expect(loadPlan()).toBeNull();
  });

  it('不正な targetTier は null', () => {
    localStorage.setItem(KEY, JSON.stringify({ version: PLAN_VERSION, targetTier: 'xxx', days: [] }));
    expect(loadPlan()).toBeNull();
  });

  it('壊れた day/entry を含む plan は復元しない（poison ループ防止）', () => {
    localStorage.setItem(KEY, JSON.stringify({ version: PLAN_VERSION, targetTier: 'basic', days: [null] }));
    expect(loadPlan()).toBeNull();
    localStorage.setItem(
      KEY,
      JSON.stringify({
        version: PLAN_VERSION,
        targetTier: 'basic',
        days: [{ id: 'd', label: '1日目', date: '2026-07-01', entries: [{ id: 'e', category: 'xxx', sv: 'nope', dishName: 1 }] }],
      }),
    );
    expect(loadPlan()).toBeNull();
  });

  it('v1→v3 移行: 旧 label 日は label を保ったまま「日付なしの日」にする（日付は捏造しない）', () => {
    const v1 = {
      version: 1,
      targetTier: 'basic',
      days: [
        { id: 'a', label: '旅行前', entries: [] },
        { id: 'b', label: '2日目', entries: [] },
      ],
    };
    localStorage.setItem(KEY, JSON.stringify(v1));
    expect(loadPlan()).toEqual({
      version: PLAN_VERSION,
      targetTier: 'basic',
      days: [
        { id: 'a', label: '旅行前', entries: [] },
        { id: 'b', label: '2日目', entries: [] },
      ],
    });
  });

  it('v2→v3 移行: date は保ち、ベース label "N日目" を補う', () => {
    const v2 = {
      version: 2,
      targetTier: 'basic',
      days: [
        { id: 'a', date: '2026-07-01', entries: [] },
        { id: 'b', date: '2026-07-02', entries: [] },
      ],
    };
    localStorage.setItem(KEY, JSON.stringify(v2));
    expect(loadPlan()).toEqual({
      version: PLAN_VERSION,
      targetTier: 'basic',
      days: [
        { id: 'a', label: '1日目', date: '2026-07-01', entries: [] },
        { id: 'b', label: '2日目', date: '2026-07-02', entries: [] },
      ],
    });
  });

  it('移行時に MAX_DAYS 超過は先頭 MAX_DAYS 日へ切る（untrusted 対策）', () => {
    const days = Array.from({ length: 10 }, (_, i) => ({
      id: `d${i}`,
      date: `2026-07-${String(i + 1).padStart(2, '0')}`,
      entries: [],
    }));
    localStorage.setItem(KEY, JSON.stringify({ version: 2, targetTier: 'basic', days }));
    expect(loadPlan()?.days.length).toBe(7);
  });

  it('v1 に壊れた entry があれば、移行しても復元しない（移行×poison の交差）', () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        version: 1,
        targetTier: 'basic',
        days: [{ id: 'd', label: '1日目', entries: [{ id: 'e', category: 'xxx', sv: 'nope', dishName: 1 }] }],
      }),
    );
    expect(loadPlan()).toBeNull();
  });

  it('recipeUrl 付きエントリを往復復元し、非文字列 recipeUrl は復元しない（#14）', () => {
    const withUrl: Plan = {
      ...createEmptyPlan('basic'),
      days: [
        {
          id: 'd1',
          label: '1日目',
          entries: [{ id: 'e1', category: 'shusai', sv: 2, dishName: '生姜焼き', recipeUrl: 'https://ex.com/r' }],
        },
      ],
    };
    savePlan(withUrl);
    expect(loadPlan()).toEqual(withUrl);

    localStorage.setItem(
      KEY,
      JSON.stringify({
        version: PLAN_VERSION,
        targetTier: 'basic',
        days: [{ id: 'd', label: '1日目', entries: [{ id: 'e', category: 'shusai', sv: 2, dishName: 'x', recipeUrl: 123 }] }],
      }),
    );
    expect(loadPlan()).toBeNull(); // recipeUrl が非文字列 → poison として弾く
  });

  it('archive 付き plan を往復復元し、壊れた archive の日は復元しない（#13）', () => {
    const withArchive: Plan = {
      ...createEmptyPlan('basic'),
      days: [createDay('d1', { label: '1日目' })],
      archive: [createDay('a1', { label: '先週', date: '2026-06-30' })],
    };
    savePlan(withArchive);
    expect(loadPlan()).toEqual(withArchive);

    // 壊れた archive 日は「落として本体は活かす」（アクティブ日まで巻き添えに null 化しない）。
    localStorage.setItem(
      KEY,
      JSON.stringify({
        version: PLAN_VERSION,
        targetTier: 'basic',
        days: [{ id: 'd', label: '1日目', entries: [] }],
        archive: [
          { id: 'bad', date: '2026-02-30', entries: [] }, // 実在しない日付＋label 欠落 → 落とす
          { id: 'ok', label: '先週', entries: [] }, // 健全 → 残す
        ],
      }),
    );
    const loaded = loadPlan();
    expect(loaded?.days.map((d) => d.id)).toEqual(['d']);
    expect(loaded?.archive?.map((d) => d.id)).toEqual(['ok']);
  });

  it('日付なしの日（label のみ・date 無し）も往復復元できる', () => {
    const plan: Plan = {
      ...createEmptyPlan('basic'),
      days: [createDay('d1', { label: '1日目', date: '2026-07-01' }), createDay('u1', { label: '買い出し日' })],
    };
    savePlan(plan);
    expect(loadPlan()).toEqual(plan);
  });

  it('実在しない日付（2026-02-30）を持つ日は復元しない', () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        version: PLAN_VERSION,
        targetTier: 'basic',
        days: [{ id: 'd', label: '1日目', date: '2026-02-30', entries: [] }],
      }),
    );
    expect(loadPlan()).toBeNull();
  });
});

describe('resolveInitialPlan（起動時の初期 plan 決定・純粋）', () => {
  it('保存が無ければ まっさらな1日("1日目")の plan を返す', () => {
    const plan = resolveInitialPlan(null, 'fresh1');
    expect(plan.days.map((d) => d.id)).toEqual(['fresh1']);
    expect(plan.days[0].label).toBe('1日目');
    expect(plan.targetTier).toBe('basic');
    expect(plan.archive).toBeUndefined();
  });

  it('保存に日が1つ以上あればそのまま復元する（同一参照）', () => {
    const saved = samplePlan();
    expect(resolveInitialPlan(saved, 'fresh1')).toBe(saved);
  });

  it('日が空でも targetTier・archive は捨てず、archive 横断で一意 label の1日を補充する', () => {
    const saved: Plan = {
      ...createEmptyPlan('high'),
      days: [],
      archive: [createDay('r1', { label: '1日目' })],
    };
    const plan = resolveInitialPlan(saved, 'fresh1');
    expect(plan.days.map((d) => d.id)).toEqual(['fresh1']);
    expect(plan.days[0].label).toBe('2日目'); // archive の "1日目" と衝突しない
    expect(plan.targetTier).toBe('high'); // 目標SV を握り潰さない
    expect(plan.archive?.map((d) => d.id)).toEqual(['r1']); // 履歴を守る
  });
});

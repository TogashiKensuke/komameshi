// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { archiveSnapshot, createDay, createEmptyPlan, normalizePlan, PLAN_VERSION } from '../core';
import type { Plan } from '../core';
import {
  isValidPlan,
  loadPlan,
  loadPlanBackup,
  migrateToV3,
  readSavedPlanText,
  resolveInitialPlan,
  savePlan,
  savePlanBackup,
} from './persistence';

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

  it('日の id が重なった保存データを読み込んでも、記録は減らない（#92）', () => {
    const date = '2026-07-01';
    savePlan({
      ...createEmptyPlan('basic'),
      // 編集中に同じ id の日が2つ並ぶと、片方の日付の変更が両方に入り、日付まで同じになっていた。
      days: [createDay('d1', { label: '編集中A', date }), createDay('d1', { label: '編集中B', date })],
      archive: [createDay('d1', { label: '退避A', date }), createDay('d1', { label: '退避B', date })],
    });
    const loaded = loadPlan()!;
    expect(loaded.days.map((d) => d.label)).toEqual(['編集中A', '編集中B']);
    expect(loaded.archive?.map((d) => d.label)).toEqual(['退避A', '退避B']);
    const ids = [...loaded.days, ...loaded.archive!].map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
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

describe('保存失敗の通知（容量超過・localStorage 無効）', () => {
  it('savePlan は書けたら true、失敗したら false を返す（App が利用者に伝える）', () => {
    const plan = samplePlan();
    expect(savePlan(plan)).toBe(true);

    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota', 'QuotaExceededError');
    });
    expect(savePlan(plan)).toBe(false);
    setItem.mockRestore();
  });

  it('保存に失敗しても throw しない（描画中に落ちて復帰不能にならない）', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('disabled');
    });
    expect(() => savePlan(samplePlan())).not.toThrow();
    setItem.mockRestore();
  });

  it('savePlanBackup も成否を返す（false なら「元に戻す」を出さない）', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(savePlanBackup(samplePlan())).toBe(false);
    setItem.mockRestore();
    expect(savePlanBackup(samplePlan())).toBe(true);
  });
});

describe('readSavedPlanText（消去前の控え用の抜け道）', () => {
  it('loadPlan が null にする壊れたデータでも、生の文字列は取り出せる', () => {
    localStorage.setItem(KEY, '{壊れたJSON');
    expect(loadPlan()).toBeNull();
    expect(readSavedPlanText()).toBe('{壊れたJSON');
  });

  it('保存が無ければ null', () => {
    expect(readSavedPlanText()).toBeNull();
  });
});

describe('archiveSnapshot の控えが将来そのまま取り込める形であること', () => {
  it('JSON 直列化を往復しても検証・移行・正規化を通る', () => {
    const plan: Plan = {
      ...createEmptyPlan('high'),
      days: [createDay('d1', { label: '1日目', date: '2026-07-01' })],
      archive: [createDay('a1', { label: '先週', date: '2026-06-30' })],
    };
    // 書き出し → ファイル → 読み込み、と同じ経路を通す。
    const roundTripped: unknown = JSON.parse(JSON.stringify(archiveSnapshot(plan)));
    expect(isValidPlan(migrateToV3(roundTripped))).toBe(true);
    const restored = normalizePlan(migrateToV3(roundTripped) as Plan);
    expect(restored.archive?.map((d) => d.id)).toEqual(['a1']);
    expect(restored.targetTier).toBe('high');
  });
});

describe('savePlanBackup（同期取り込みの1世代退避）', () => {
  it('archive は退避しない（元に戻す時に使われないので容量だけ食う）', () => {
    const plan: Plan = {
      ...createEmptyPlan('basic'),
      days: [createDay('d1', { label: '1日目', date: '2026-07-01' })],
      archive: [createDay('a1', { label: '先週', date: '2026-06-30' })],
    };
    savePlanBackup(plan);
    const restored = loadPlanBackup();
    expect(restored?.days.map((d) => d.id)).toEqual(['d1']);
    expect(restored?.archive).toBeUndefined();
  });
});

describe('resolveInitialPlan（起動時の初期 plan 決定・純粋）', () => {
  it('初期日に今日の日付を入れられる（最初からカレンダーに載る）', () => {
    expect(resolveInitialPlan(null, { freshId: 'f1', today: '2026-07-19' }).days[0].date).toBe('2026-07-19');
  });

  it('保存に日があれば日付は触らない（既存データを書き換えない）', () => {
    const saved: Plan = {
      ...createEmptyPlan('low'),
      days: [createDay('d1', { label: '1日目' })], // 日付なしのまま保存されている
    };
    expect(resolveInitialPlan(saved, { freshId: 'f1', today: '2026-07-19' }).days[0].date).toBeUndefined();
  });

  it('保存が無ければ まっさらな1日("1日目")の plan を返す', () => {
    const plan = resolveInitialPlan(null, { freshId: 'fresh1' });
    expect(plan.days.map((d) => d.id)).toEqual(['fresh1']);
    expect(plan.days[0].label).toBe('1日目');
    expect(plan.targetTier).toBe('basic');
    expect(plan.archive).toBeUndefined();
  });

  it('保存に日が1つ以上あればそのまま復元する（同一参照）', () => {
    const saved = samplePlan();
    expect(resolveInitialPlan(saved, { freshId: 'fresh1' })).toBe(saved);
  });

  it('日が空でも targetTier・archive は捨てず、archive 横断で一意 label の1日を補充する', () => {
    const saved: Plan = {
      ...createEmptyPlan('high'),
      days: [],
      archive: [createDay('r1', { label: '1日目' })],
    };
    const plan = resolveInitialPlan(saved, { freshId: 'fresh1' });
    expect(plan.days.map((d) => d.id)).toEqual(['fresh1']);
    expect(plan.days[0].label).toBe('2日目'); // archive の "1日目" と衝突しない
    expect(plan.targetTier).toBe('high'); // 目標SV を握り潰さない
    expect(plan.archive?.map((d) => d.id)).toEqual(['r1']); // 履歴を守る
  });
});

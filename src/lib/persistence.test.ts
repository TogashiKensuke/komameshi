// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { addDaysIso, createDay, createEmptyPlan, PLAN_VERSION } from '../core';
import type { Plan } from '../core';
import { todayIso } from './clock';
import { loadPlan, savePlan } from './persistence';

const KEY = 'komameshi:plan';

afterEach(() => localStorage.clear());

function samplePlan(): Plan {
  return { ...createEmptyPlan('high'), days: [createDay('d1', '2026-07-01')] };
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

  it('未知の版は null（移行対象外は破棄）', () => {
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
        days: [{ id: 'd', date: '2026-07-01', entries: [{ id: 'e', category: 'xxx', sv: 'nope', dishName: 1 }] }],
      }),
    );
    expect(loadPlan()).toBeNull();
  });

  it('v1→v2 移行: 旧 label 日は today からの連番日付へ移行し、label を破棄する（殿判断①）', () => {
    const v1 = {
      version: 1,
      targetTier: 'basic',
      days: [
        { id: 'a', label: '1日目', entries: [] },
        { id: 'b', label: '2日目', entries: [] },
      ],
    };
    localStorage.setItem(KEY, JSON.stringify(v1));
    const today = todayIso();
    expect(loadPlan()).toEqual({
      version: PLAN_VERSION,
      targetTier: 'basic',
      days: [
        { id: 'a', date: today, entries: [] },
        { id: 'b', date: addDaysIso(today, 1), entries: [] },
      ],
    });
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

  it('実在しない日付（2026-02-30）を持つ v2 の日は復元しない', () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ version: PLAN_VERSION, targetTier: 'basic', days: [{ id: 'd', date: '2026-02-30', entries: [] }] }),
    );
    expect(loadPlan()).toBeNull();
  });
});

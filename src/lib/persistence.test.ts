// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { createDay, createEmptyPlan } from '../core';
import type { Plan } from '../core';
import { loadPlan, savePlan } from './persistence';

const KEY = 'komameshi:plan';

afterEach(() => localStorage.clear());

function samplePlan(): Plan {
  return { ...createEmptyPlan('high'), days: [createDay('d1', '1日目')] };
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

  it('版違いは null（#6 の移行前は破棄）', () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 999, targetTier: 'basic', days: [] }));
    expect(loadPlan()).toBeNull();
  });

  it('不正な targetTier は null', () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 1, targetTier: 'xxx', days: [] }));
    expect(loadPlan()).toBeNull();
  });

  it('壊れた day/entry を含む plan は復元しない（poison ループ防止）', () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 1, targetTier: 'basic', days: [null] }));
    expect(loadPlan()).toBeNull();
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
});

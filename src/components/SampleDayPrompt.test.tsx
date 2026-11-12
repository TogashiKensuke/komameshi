// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SampleDayPrompt } from './SampleDayPrompt';
import { createDay, createEmptyPlan, createEntry, SAMPLE_DAY } from '../core';
import type { Plan } from '../core';

afterEach(cleanup);

function emptyPlan(): Plan {
  return { ...createEmptyPlan('basic'), days: [createDay('d1', { label: '1日目' })] };
}

describe('SampleDayPrompt（サンプルの1日 #36）', () => {
  it('記録が空なら開けて、サンプルの料理とゲージ・提案を見せる（plan には書き込まない）', () => {
    const plan = emptyPlan();
    const before = JSON.stringify(plan);
    const { container } = render(<SampleDayPrompt plan={plan} />);
    fireEvent.click(screen.getByRole('button', { name: 'サンプルの1日を見てみる' }));

    expect(container.querySelectorAll('.sample-entries li')).toHaveLength(SAMPLE_DAY.length);
    expect(container.querySelector('.balance')).toBeTruthy();
    // サンプルは副菜だけが不足（sample.test.ts）→ 提案が出る
    expect(screen.getByText(/副菜 ?/, { selector: '.suggest-category' })).toBeTruthy();
    // 書き込みは dispatch を受け取らない作りで担保されるが、plan を変えていないことも確かめる
    expect(JSON.stringify(plan)).toBe(before);
  });

  it('提案を押すとお試しの計算に加わり、閉じると消える', () => {
    const { container } = render(<SampleDayPrompt plan={emptyPlan()} />);
    fireEvent.click(screen.getByRole('button', { name: 'サンプルの1日を見てみる' }));
    fireEvent.click(screen.getAllByRole('button', { name: /^＋/ })[0]);
    expect(container.querySelectorAll('.sample-entries li')).toHaveLength(SAMPLE_DAY.length + 1);

    fireEvent.click(screen.getByRole('button', { name: '閉じて自分の記録をはじめる' }));
    fireEvent.click(screen.getByRole('button', { name: 'サンプルの1日を見てみる' }));
    expect(container.querySelectorAll('.sample-entries li')).toHaveLength(SAMPLE_DAY.length);
  });

  it('記録が1件でもあれば出さない', () => {
    const plan = emptyPlan();
    plan.days[0].entries = [createEntry('e', { category: 'shushoku', sv: 1, dishName: 'ごはん' })];
    const { container } = render(<SampleDayPrompt plan={plan} />);
    expect(container.innerHTML).toBe('');
  });

  it('アーカイブにだけ記録がある人にも出さない（初回ではない）', () => {
    const plan = emptyPlan();
    const archived = createDay('a', { label: '1日目', date: '2026-11-01' });
    archived.entries = [createEntry('e', { category: 'shushoku', sv: 1, dishName: 'ごはん' })];
    plan.archive = [archived];
    const { container } = render(<SampleDayPrompt plan={plan} />);
    expect(container.innerHTML).toBe('');
  });
});

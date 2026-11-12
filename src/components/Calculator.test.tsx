// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Calculator } from './Calculator';
import { findCalculatorItem } from '../core';

afterEach(cleanup);

function pick(name: string) {
  fireEvent.change(screen.getByRole('combobox'), { target: { value: name } });
  fireEvent.click(screen.getByRole('button', { name: '追加' }));
}

describe('Calculator（SV計算ページ #29・smoke）', () => {
  it('料理を選ぶと区分ごとの合計に反映され、外すと戻る', () => {
    const { container } = render(<Calculator />);
    // 先頭のゲージ行は主食（CATEGORIES 順）。
    const shushoku = () => container.querySelector('.balance-now')?.textContent;
    pick('カレーライス');
    expect(shushoku()).toBe(String(findCalculatorItem('カレーライス')!.sv.shushoku));
    fireEvent.click(screen.getByRole('button', { name: 'カレーライスを外す' }));
    expect(shushoku()).toBe('0');
  });

  it('提案の料理を押すと計算に加わる', () => {
    const { container } = render(<Calculator />);
    pick('カレーライス');
    const before = container.querySelectorAll('.calc-item').length;
    fireEvent.click(screen.getAllByRole('button', { name: /^＋/ })[0]);
    expect(container.querySelectorAll('.calc-item').length).toBe(before + 1);
  });
});

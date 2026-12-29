// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { Day } from '../core';
import { renderShareCard } from '../lib/share-card';
import { ShareBalanceButton } from './ShareBalanceButton';

// 画像の描画（canvas）は jsdom に無いので差し替える。
vi.mock('../lib/share-card', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/share-card')>()),
  renderShareCard: vi.fn(),
}));

const day: Day = {
  id: 'd1',
  label: '1日目',
  entries: [{ id: 'e1', category: 'shushoku', sv: 1, dishName: 'ごはん' }],
};

afterEach(cleanup);

describe('ShareBalanceButton', () => {
  it('画像を作っている間だけ、処理中の印を付けて押せなくする', async () => {
    let fail!: (reason: Error) => void;
    vi.mocked(renderShareCard).mockReturnValue(
      new Promise<Blob>((_resolve, reject) => {
        fail = reject;
      }),
    );
    render(<ShareBalanceButton day={day} index={0} tier="basic" />);
    fireEvent.click(screen.getByRole('button', { name: 'バランスを画像にする' }));

    const busyButton = screen.getByRole<HTMLButtonElement>('button', { name: '画像を作成中…' });
    expect(busyButton.disabled).toBe(true);
    expect(busyButton.getAttribute('data-busy')).toBe('true');

    fail(new Error('描画できない'));
    const idleButton = await screen.findByRole<HTMLButtonElement>('button', {
      name: 'バランスを画像にする',
    });
    expect(idleButton.disabled).toBe(false);
    expect(idleButton.getAttribute('data-busy')).toBe('false');
  });
});

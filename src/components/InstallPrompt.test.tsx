// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { InstallPrompt } from './InstallPrompt';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

/** Android/Chrome の beforeinstallprompt を偽装して発火する。 */
function fireBeforeInstallPrompt() {
  const e = new Event('beforeinstallprompt') as Event & {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: string; platform: string }>;
  };
  e.prompt = vi.fn().mockResolvedValue(undefined);
  e.userChoice = Promise.resolve({ outcome: 'accepted', platform: '' });
  act(() => {
    window.dispatchEvent(e);
  });
  return e;
}

describe('InstallPrompt', () => {
  it('未 engaged なら prompt が来ても出さない（価値体験前は誘導しない）', () => {
    const { container } = render(<InstallPrompt engaged={false} />);
    fireBeforeInstallPrompt();
    expect(container.querySelector('.install-banner')).toBeNull();
  });

  it('デスクトップ相当（engaged・iOS でない・prompt 無し）では出さない', () => {
    const { container } = render(<InstallPrompt engaged={true} />);
    expect(container.querySelector('.install-banner')).toBeNull();
  });

  it('engaged かつ beforeinstallprompt 発火で Android バナーを出し、追加で prompt を呼ぶ', async () => {
    const { container, getByText } = render(<InstallPrompt engaged={true} />);
    const e = fireBeforeInstallPrompt();
    expect(container.querySelector('.install-banner')).not.toBeNull();
    fireEvent.click(getByText('追加'));
    expect(e.prompt).toHaveBeenCalledTimes(1);
    await act(async () => {}); // userChoice の解決を流す
  });

  it('閉じるで誘導を消し、localStorage に記憶する（再表示しない）', () => {
    const { container, getByText } = render(<InstallPrompt engaged={true} />);
    fireBeforeInstallPrompt();
    fireEvent.click(getByText('閉じる'));
    expect(container.querySelector('.install-banner')).toBeNull();
    expect(localStorage.getItem('komameshi:install-dismissed')).toBe('1');
  });
});

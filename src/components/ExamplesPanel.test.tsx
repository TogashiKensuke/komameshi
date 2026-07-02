// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { ExamplesPanel } from './ExamplesPanel';

// jsdom は matchMedia を実装しないので、初期開閉の判定用にスタブする（本コンポーネントが
// PC 既定オープン・スマホ既定クローズを matchMedia('(min-width:1080px)') で決めるため）。
function stubMatchMedia(matches: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('ExamplesPanel（料理例の開閉。details+CSS強制開きの破綻を React 制御に置換）', () => {
  it('PC幅(matchMedia=true)では既定で本文を表示する', () => {
    stubMatchMedia(true);
    const { container } = render(<ExamplesPanel />);
    expect(container.querySelector('.examples-body')).not.toBeNull();
    expect(container.querySelector('.examples-toggle')?.getAttribute('aria-expanded')).toBe('true');
  });

  it('スマホ幅(matchMedia=false)では既定で畳み、トグルで開く', () => {
    stubMatchMedia(false);
    const { container } = render(<ExamplesPanel />);
    expect(container.querySelector('.examples-body')).toBeNull();
    const toggle = container.querySelector<HTMLButtonElement>('.examples-toggle')!;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    expect(container.querySelector('.examples-body')).not.toBeNull();
    expect(container.querySelector('.examples-toggle')?.getAttribute('aria-expanded')).toBe('true');
  });

  it('matchMedia 非対応環境でも落ちず、畳んだ状態で描画する（存在ガード）', () => {
    // matchMedia をスタブしない＝jsdom 既定で未定義。落ちずに閉じた状態で描ければ OK。
    const { container } = render(<ExamplesPanel />);
    expect(container.querySelector('.examples-toggle')).not.toBeNull();
    expect(container.querySelector('.examples-body')).toBeNull();
  });
});

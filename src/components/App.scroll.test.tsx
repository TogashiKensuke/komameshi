// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import App from './App';

// jsdom は配置を計算しないので、画面の高さ・中身の高さ・スクロール位置だけを持つ偽のページで確かめる。
// 実際の見え方（固定されたタブ・ブラウザの自動の位置調整）はここでは確かめられない。
const VIEWPORT = 640;
const AREA_TOP = 280; // ページ先頭からタブの帯まで
const OTHER_TABS = ['特売から献立', '買い物リスト', 'カレンダー', 'アーカイブ', '同期'];

let scrollY = 0;
let areaTop = AREA_TOP;
let planHeight = 3000;

beforeEach(() => {
  localStorage.clear();
  scrollY = 0;
  areaTop = AREA_TOP;
  planHeight = 3000;
  vi.stubGlobal('innerHeight', VIEWPORT);
  vi.stubGlobal('scrollBy', (_x: number, y: number) => {
    scrollY = Math.max(0, scrollY + y);
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    // タブの帯と中身を包む要素だけに、配置を持たせる。
    if (!this.querySelector(':scope > .views')) return { top: 0, height: 0 } as DOMRect;
    const height = this.querySelector('.plan-layout') ? planHeight : 500;
    return { top: areaTop - scrollY, height } as DOMRect;
  });
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function openApp() {
  const app = render(<App />);
  return (tab: string) => fireEvent.click(app.getByText(tab, { selector: '.view-tab' }));
}

describe('App（タブを切り替えたときの画面の位置・#85）', () => {
  it.each(OTHER_TABS)('下の方から「%s」を開くと、タブの帯が画面の上に来る', (tab) => {
    const press = openApp();
    scrollY = 1500;
    press(tab);
    expect(scrollY).toBe(AREA_TOP);
  });

  it.each(OTHER_TABS)('タブの帯より上を見ているときに「%s」を開いても、動かさない', (tab) => {
    const press = openApp();
    scrollY = 100;
    press(tab);
    expect(scrollY).toBe(100);
  });

  it.each([1500, 100])('献立に戻ると、離れたときの位置（%dpx）へ戻る', (position) => {
    const press = openApp();
    scrollY = position;
    press('買い物リスト');
    scrollY = 400;
    press('カレンダー');
    press('献立');
    expect(scrollY).toBe(position);
  });

  it('ブラウザの自動の位置調整は、切り替えの間だけ止め、描画が済んだら元に戻す', async () => {
    const anchoring = () => document.documentElement.style.getPropertyValue('overflow-anchor');
    const press = openApp();
    expect(anchoring()).toBe('');
    press('アーカイブ');
    expect(anchoring()).toBe('none');
    await waitFor(() => expect(anchoring()).toBe(''));
  });

  it('献立に戻るときは、ページの先頭を見ていても、離れたときの位置へ戻る', () => {
    const press = openApp();
    scrollY = 1500;
    press('買い物リスト');
    scrollY = 0;
    press('献立');
    expect(scrollY).toBe(1500);
  });

  it('献立が短くなっていなければ、献立の終わりより下まで見ていた位置にもそのまま戻る', () => {
    const press = openApp();
    scrollY = 2900;
    press('買い物リスト');
    press('献立');
    expect(scrollY).toBe(2900);
  });

  it('開いている献立のタブを押し直しても、動かさない', () => {
    const press = openApp();
    scrollY = 1500;
    press('買い物リスト');
    press('献立');
    scrollY = 900;
    press('献立');
    expect(scrollY).toBe(900);
  });

  it('離れている間にタブより上の知らせが増減しても、献立の同じところへ戻る', () => {
    const press = openApp();
    scrollY = 1500;
    press('買い物リスト');
    areaTop += 60;
    press('献立');
    expect(scrollY).toBe(1560);
  });

  it('離れている間に献立が短くなり、前の位置が献立の終わりを過ぎるときは、終わりが見える位置に留める', () => {
    const press = openApp();
    scrollY = 3000;
    press('カレンダー');
    planHeight = 1000;
    press('献立');
    expect(scrollY).toBe(AREA_TOP + 1000 - VIEWPORT);
  });

  it('献立が画面に収まるほど短くなったら、タブの帯が画面の上に来る位置に留める', () => {
    const press = openApp();
    scrollY = 3000;
    press('カレンダー');
    planHeight = 400;
    press('献立');
    expect(scrollY).toBe(AREA_TOP);
  });

  it('献立が短くなっても、前の位置がまだ献立の中なら、そこへ戻る', () => {
    const press = openApp();
    scrollY = 900;
    press('カレンダー');
    planHeight = 2000;
    press('献立');
    expect(scrollY).toBe(900);
  });
});

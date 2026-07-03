import { describe, expect, it } from 'vitest';
import { PAGES, READING_PAGES, SITE_NAV, isNavActive } from './nav';

describe('isNavActive', () => {
  it('ホームは完全一致のみ（配下や他ルートで active にしない）', () => {
    expect(isNavActive('/', '/')).toBe(true);
    expect(isNavActive('/', '/guide')).toBe(false);
    expect(isNavActive('/', '/guide/')).toBe(false);
  });

  it('directory ビルドの末尾スラッシュ（/guide/）でも自身を active にする', () => {
    expect(isNavActive('/guide', '/guide')).toBe(true); // dev サーバ
    expect(isNavActive('/guide', '/guide/')).toBe(true); // 本番 directory ビルド
  });

  it('ツールは自身と配下（/app/...）を active にする', () => {
    expect(isNavActive('/app', '/app')).toBe(true);
    expect(isNavActive('/app', '/app/')).toBe(true);
    expect(isNavActive('/app', '/app/settings')).toBe(true);
  });

  it('前方一致の取りこぼし事故を防ぐ（/app が /apps を誤ヒットしない）', () => {
    expect(isNavActive('/app', '/apps')).toBe(false);
    expect(isNavActive('/app', '/apps/')).toBe(false);
    expect(isNavActive('/guide', '/guidelines')).toBe(false);
  });

  it('どのルートでも active になる項目はちょうど1つ（複数 active・取りこぼしが起きない）', () => {
    for (const current of [PAGES.home, PAGES.guide, PAGES.examples, PAGES.kitchen, PAGES.app]) {
      // 本番 directory ビルドの pathname を模す（末尾スラッシュ付き。ホームは '/'）。
      const path = current.href === '/' ? '/' : `${current.href}/`;
      const activeCount = SITE_NAV.filter((item) => isNavActive(item.href, path)).length;
      expect(activeCount).toBe(1);
    }
  });

  it('ArticleLayout の自己除外に使える（読み物ページで自身だけが除外される）', () => {
    for (const current of READING_PAGES) {
      const path = `${current.href}/`;
      const others = READING_PAGES.filter((page) => !isNavActive(page.href, path));
      expect(others).toHaveLength(READING_PAGES.length - 1);
      expect(others.some((page) => page.href === current.href)).toBe(false);
    }
  });
});

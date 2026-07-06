import { describe, expect, it } from 'vitest';
import { PAGES, READING_PAGES, SITE_NAV, isNavActive } from './nav';

// 本番 directory ビルドの pathname を模す（末尾スラッシュ付き。ホームは '/'）。
// href が既に末尾スラッシュ付き（読み物）でも二重にしない。
function toDirectoryPath(href: string): string {
  if (href === '/') return '/';
  return href.endsWith('/') ? href : `${href}/`;
}

// 末尾スラッシュを付けない例外ルート。/app は netlify.toml が 200 rewrite し PWA start_url と同一に保つため
// スラッシュを付けない（詳細は nav.ts 冒頭）。ルート '/' はそれ自体が末尾スラッシュなのでこの規則を自然に満たし、
// 例外に挙げる必要はない。ここに無い内部ページは末尾スラッシュ付きでなければ 301 1ホップする。
const SLASHLESS_EXCEPTIONS = new Set(['/app']);

describe('PAGES の末尾スラッシュ方針（#18: 内部リンクを実 URL に揃え 301 1ホップを避ける）', () => {
  it('例外(/app)以外の内部ページは全て末尾スラッシュ付き・// 無し（読み物も将来の法的/フッターページも）', () => {
    // READING_PAGES 限定にすると #18 の元凶だったフッター法的リンク(privacy)や将来の /terms 等を取りこぼす。
    // PAGES 全体に張り、例外集合だけ除外することで、slashless な内部ページ追加を機械的に落とす。
    for (const page of Object.values(PAGES)) {
      if (SLASHLESS_EXCEPTIONS.has(page.href)) continue;
      expect(page.href.endsWith('/'), `${page.href} は末尾スラッシュ必須`).toBe(true);
      expect(page.href.includes('//'), `${page.href} に // は不可`).toBe(false);
    }
  });

  it('末尾スラッシュ無しの内部ページは例外集合(/app)とちょうど一致する（例外の付け忘れ・取り残しの両方向を検知）', () => {
    const slashless = new Set(
      Object.values(PAGES)
        .map((page) => page.href)
        .filter((href) => !href.endsWith('/')),
    );
    expect(slashless).toEqual(SLASHLESS_EXCEPTIONS);
    expect(PAGES.home.href).toBe('/');
    expect(PAGES.app.href).toBe('/app');
  });
});

describe('isNavActive', () => {
  it('ホームは完全一致のみ（配下や他ルートで active にしない）', () => {
    expect(isNavActive('/', '/')).toBe(true);
    expect(isNavActive('/', '/guide')).toBe(false);
    expect(isNavActive('/', '/guide/')).toBe(false);
  });

  it('末尾スラッシュの有無を正規化して吸収する（href・path のどちら側でも）', () => {
    expect(isNavActive('/guide/', '/guide/')).toBe(true); // 本番: href も path も末尾スラッシュ付き
    expect(isNavActive('/guide/', '/guide')).toBe(true); // dev サーバ: path はスラッシュ無し
    expect(isNavActive('/guide', '/guide/')).toBe(true); // 旧表記の href でも一致する
    expect(isNavActive('/guide', '/guide')).toBe(true);
  });

  it('ツールは自身と配下（/app/...）を active にする', () => {
    expect(isNavActive('/app', '/app')).toBe(true);
    expect(isNavActive('/app', '/app/')).toBe(true);
    expect(isNavActive('/app', '/app/settings')).toBe(true);
  });

  it('前方一致の取りこぼし事故を防ぐ（/app が /apps を誤ヒットしない）', () => {
    expect(isNavActive('/app', '/apps')).toBe(false);
    expect(isNavActive('/app', '/apps/')).toBe(false);
    expect(isNavActive('/guide/', '/guidelines')).toBe(false);
  });

  it('どのルートでも active になる項目はちょうど1つ（複数 active・取りこぼしが起きない）', () => {
    const paths = [
      // 本番 directory ビルドの pathname（末尾スラッシュ付き）。
      ...SITE_NAV.map((item) => toDirectoryPath(item.href)),
      // ツールは netlify の 200 rewrite で slashless の /app として配信される（末尾スラッシュ化しない設計）。
      // その実 URL でも他ナビが誤 active しないことを確かめる。
      '/app',
    ];
    for (const path of paths) {
      const activeCount = SITE_NAV.filter((item) => isNavActive(item.href, path)).length;
      expect(activeCount, `path=${path}`).toBe(1);
    }
  });

  it('ArticleLayout の自己除外に使える（読み物ページで自身だけが除外される）', () => {
    for (const current of READING_PAGES) {
      const path = toDirectoryPath(current.href);
      const others = READING_PAGES.filter((page) => !isNavActive(page.href, path));
      expect(others).toHaveLength(READING_PAGES.length - 1);
      expect(others.some((page) => page.href === current.href)).toBe(false);
    }
  });
});

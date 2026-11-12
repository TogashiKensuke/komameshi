import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PAGES, READING_PAGES, SITE_NAV, isNavActive, isSamePath, relatedPages } from './nav';
import { CATEGORY_LABELS } from './labels';
import { CONTENT_UPDATED } from './seo';
import { readRepoSource } from './test-support';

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

// 読み物を足したときに「別の場所の手作業」が取り残される事故を機械的に落とす。
// 実際 /side-dishes の追加で docs/deploy.md の公開前チェックの列挙を取りこぼした
// （craftsman・devil 指摘 2026-08-04）。腐ると分かっている同期先はテストで縛る。
describe('READING_PAGES と、手で同期している参照先の対応', () => {
  const slugOf = (href: string) => href.replace(/^\/|\/$/g, '');

  it('全読み物の href に対応する src/pages/<slug>.astro が実在する（リンク切れの検知）', () => {
    for (const page of READING_PAGES) {
      const slug = slugOf(page.href);
      const path = fileURLToPath(new URL(`../pages/${slug}.astro`, import.meta.url));
      expect(existsSync(path), `${page.href} に対応する src/pages/${slug}.astro が無い`).toBe(true);
    }
  });

  it('docs/deploy.md の公開前チェックが全読み物を列挙している', () => {
    // 公開前チェックの「配信されるページ」の網羅がここで担保される。漏れると新記事だけ
    // 未確認のまま一般公開する経路が開く（deploy.md 側の該当行にもこのテストを明記してある）。
    const deployDoc = readFileSync(
      fileURLToPath(new URL('../../docs/deploy.md', import.meta.url)),
      'utf8',
    );
    for (const page of READING_PAGES) {
      expect(deployDoc.includes(`/${slugOf(page.href)}`), `docs/deploy.md に ${page.href} が無い`).toBe(
        true,
      );
    }
  });
});

// ナビラベルは区分名（主食・副菜…）と衝突させない。衝突すると「区分の一覧ページ」に見え、
// 隣が「区分から」なのでなおさら紛らわしい（craftsman・devil 指摘 2026-08-04）。
describe('ナビラベルとドメイン用語の衝突', () => {
  it('どのナビラベルも5区分の名称と一致しない', () => {
    const categoryNames = new Set<string>(Object.values(CATEGORY_LABELS));
    for (const item of SITE_NAV) {
      expect(categoryNames.has(item.nav), `ナビラベル「${item.nav}」が区分名と衝突`).toBe(false);
    }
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

  it('ヘッダの項目のページでは、active になる項目がちょうど1つ', () => {
    const paths = [
      // 本番 directory ビルドの pathname（末尾スラッシュ付き）。
      ...SITE_NAV.map((item) => toDirectoryPath(item.href)),
      // ツールは netlify の 200 rewrite で slashless の /app として配信される（末尾スラッシュ化しない設計）。
      '/app',
      // 料理別ページ（#31）は早見表の配下なので「料理から」が active になる。
      '/dishes/curry-rice/',
    ];
    for (const path of paths) {
      const activeCount = SITE_NAV.filter((item) => isNavActive(item.href, path)).length;
      expect(activeCount, `path=${path}`).toBe(1);
    }
  });

  it('ヘッダに無い読み物・一覧のページでは、どの項目も active にならない（#21 でヘッダを固定5項目にした）', () => {
    const inHeader = new Set(SITE_NAV.map((item) => item.href));
    const outside = [...READING_PAGES.map((page) => page.href), PAGES.articles.href].filter(
      (href) => !inHeader.has(href),
    );
    expect(outside.length).toBeGreaterThan(0);
    for (const href of outside) {
      const path = toDirectoryPath(href);
      expect(SITE_NAV.filter((item) => isNavActive(item.href, path)), path).toHaveLength(0);
    }
  });
});

// 公開日は「一度決めたら動かない」値なので、既知ページの値を固定して不変にする。
// 以前は lib/seo の CONTENT_UPDATED を datePublished の既定にしていたため、更新日を上げるたびに
// 既存記事の公開日が前へずれていた（reviewer 指摘 2026-08-03）。同じ壊れ方を二度させない。
describe('ReadingPage.published（Article JSON-LD の datePublished）', () => {
  it('全読み物が ISO 日付の公開日を持つ', () => {
    for (const page of READING_PAGES) {
      expect(page.published, `${page.href} に published が必要`).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('既知ページの公開日が動かない（更新日の変更に引きずられない）', () => {
    expect(PAGES.guide.published).toBe('2026-07-03');
    expect(PAGES.examples.published).toBe('2026-07-03');
    expect(PAGES.kitchen.published).toBe('2026-07-03');
    expect(PAGES.dishes.published).toBe('2026-08-03');
    expect(PAGES.sideDishes.published).toBe('2026-08-04');
    expect(PAGES.juice.published).toBe('2026-08-04');
  });

  it('公開日は更新日以前（未来に公開されたことにしない）', () => {
    for (const page of READING_PAGES) {
      expect(page.published <= CONTENT_UPDATED, `${page.href} の公開日が更新日より後`).toBe(true);
    }
  });
});

// ナビの折り返し対策（#21）は CSS 側にあり、TypeScript からは見えない。
// flex-wrap: wrap に戻すと**項目数に比例して行数が増える状態**へ静かに退行するので、
// 契約としてここで固定する（390px 幅で8項目＝3行、320px 端末で4行になっていた）。
describe('ヘッダのナビが折り返さない（#21）', () => {
  const css = readRepoSource('src/styles/global.css');
  const block = css.slice(css.indexOf('.site-nav {'), css.indexOf('.site-nav-link {'));

  it('.site-nav が折り返さず横スクロールする', () => {
    expect(block, '.site-nav の定義を取り出せていない').toContain('display: flex');
    expect(block, 'flex-wrap が nowrap でない（項目数だけ行が増える）').toContain(
      'flex-wrap: nowrap',
    );
    expect(block, 'overflow-x が auto でない（あふれた項目に到達できない）').toContain(
      'overflow-x: auto',
    );
  });

  it('flex item として内容幅より縮められる（ヘッダごと横に溢れない）', () => {
    expect(block, 'min-width: 0 が無いと flex item は縮まない').toContain('min-width: 0');
  });

  it('右寄せを justify-content で行わない（あふれた先頭に到達できなくなるため）', () => {
    expect(block, 'flex-end だと先頭側がスクロールで出せない').not.toContain(
      'justify-content: flex-end',
    );
  });

  it('ナビ項目がラベルを折り返さない', () => {
    const linkBlock = css.slice(css.indexOf('.site-nav-link {'), css.indexOf('.pill-tab:hover'));
    expect(linkBlock).toContain('white-space: nowrap');
    expect(linkBlock, '縮むとピルが潰れる').toContain('flex: 0 0 auto');
  });

  it('現在地を見える位置へ寄せる配線が BaseLayout にある', () => {
    // 7番目の「道具」などは初期表示で画面外に出る。スクロールで見せないと現在地が分からない。
    const layout = readRepoSource('src/layouts/BaseLayout.astro');
    expect(layout).toContain('.site-nav-link.is-active');
    expect(layout).toContain('scrollIntoView');
    expect(layout, 'block:nearest が無いとページごと縦に動く').toContain("block: 'nearest'");
  });
});

describe('ヘッダと関連記事（#21）', () => {
  it('ヘッダは固定5項目（記事を足しても増えない）', () => {
    expect(SITE_NAV.map((item) => item.href)).toEqual([
      PAGES.home.href,
      PAGES.guide.href,
      PAGES.dishes.href,
      PAGES.calculator.href,
      PAGES.app.href,
    ]);
  });

  it('全読み物に関連記事があり、自分自身を含まない', () => {
    for (const page of READING_PAGES) {
      const related = relatedPages(page.href);
      expect(related.length, page.href).toBeGreaterThan(0);
      expect(related.some((r) => r.href === page.href), page.href).toBe(false);
    }
  });

  it('どの読み物も、ほかの1本以上から関連記事として参照される（孤立した記事を作らない）', () => {
    const referenced = new Set(READING_PAGES.flatMap((page) => relatedPages(page.href).map((r) => r.href)));
    for (const page of READING_PAGES) {
      expect(referenced.has(page.href), `${page.href} がどこからも参照されない`).toBe(true);
    }
  });

  it('読み物以外は関連記事を持たない', () => {
    expect(relatedPages(PAGES.calculator.href)).toEqual([]);
    expect(relatedPages('/unknown/')).toEqual([]);
  });

  it('isSamePath は配下を含まない（料理別ページを早見表と同一視しない）', () => {
    expect(isSamePath('/dishes/', '/dishes')).toBe(true);
    expect(isSamePath('/dishes/', '/dishes/curry-rice/')).toBe(false);
  });
});

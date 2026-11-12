// OGP 画像（#32）の対象と、ページ → 画像パスの対応の正本。
// 画像は `pnpm og`（scripts/generate-og.mjs）が開発機で生成して public/og/ にコミットする（`pnpm icons` と同じ方式）。
// ビルド時に生成しないのは、Netlify のビルド環境に日本語フォントが無く、sharp で文字を描くと豆腐になるため。
//
// **このファイルは Node（scripts/generate-og.mjs）からも直接 import する**。Node の型除去は拡張子の無い
// 相対 import を解決できないので、ここの import には `.ts` を付ける（nav.ts を import の無いファイルに
// 保つ理由は nav.ts 冒頭）。
import { PAGES, READING_PAGES } from './nav.ts';

export interface OgTarget {
  /** 画像ファイル名（拡張子なし）。public/og/<slug>.png。 */
  slug: string;
  /** 対象ページの内部ルート（nav.ts の PAGES.*.href）。 */
  href: string;
  /** 画像に描く見出し。記事・計算ページはページの title と同じ文言にする。 */
  title: string;
}

const slugOf = (href: string) => href.replace(/^\/|\/$/g, '') || 'home';

/**
 * 画像を作るページ。ここに無いページ（プラポリ・運営者情報）はトップの画像を使う。
 * 見出しが変わったら `pnpm og` で作り直す（og.test.ts が public/og/manifest.json との食い違いを落とす）。
 */
export const OG_TARGETS: readonly OgTarget[] = [
  { href: PAGES.home.href, title: 'その日の食事バランスを、5区分の「つ」で。' },
  ...READING_PAGES.map((page) => ({ href: page.href, title: page.title })),
  { href: PAGES.calculator.href, title: PAGES.calculator.title },
  { href: PAGES.articles.href, title: PAGES.articles.title },
  { href: PAGES.app.href, title: '献立を記録して、過不足と買い物リストを。' },
].map((target) => ({ ...target, slug: slugOf(target.href) }));

/** 画像の寸法（BaseLayout の og:image:width/height と生成スクリプトが共有する）。 */
export const OG_SIZE = { width: 1200, height: 630 } as const;

/**
 * そのページの OGP 画像のパス（サイト内ルート）。配下のページは最も近い親の画像を使う
 * （料理別ページ /dishes/<slug>/ は早見表の画像）。どれにも当たらなければトップの画像。
 */
export function ogImagePath(pathname: string): string {
  const path = `/${slugOf(pathname)}/`;
  const target =
    OG_TARGETS.filter((t) => t.slug !== 'home' && path.startsWith(`/${t.slug}/`)).sort(
      (a, b) => b.slug.length - a.slug.length,
    )[0] ?? OG_TARGETS[0];
  return `/og/${target.slug}.png`;
}

// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import AstroPWA from '@vite-pwa/astro';

// ADR-0002: 読み物(Astro 静的) と ツール(React island) を単一プロジェクトに同居させる。
// ツールは /app に client:only の React island として載せ、PWA(SW/オフライン)を @vite-pwa/astro で生成する。
// docs/decisions/0002-astro-react-integration.md 参照。
//
// このファイルの PWA 配線は #2 スパイクで「shell に対して」検証したもの。実コンテンツ(P1/P2)に対する
// precache 調整・キャッシュ戦略・iOS/Android の実機インストール/オフライン検証は #5(P3) で本実施する。
export default defineConfig({
  site: 'https://komameshi.gatowostudio.com',
  integrations: [
    react(),
    // 読み物の SEO 土台（#1）。site 基準で sitemap-index.xml を自動生成し、public/robots.txt から参照する。
    // ツール(/app)は client:only の空シェルで本文が無い。検索対象ではないので sitemap から外す
    // （空シェルを「インデックス対象コンテンツ」と申告しない。devil 指摘 2026-07-03）。読み物/トップ/プラポリは残す。
    sitemap({ filter: (page) => !page.startsWith('https://komameshi.gatowostudio.com/app') }),
    AstroPWA({
      registerType: 'autoUpdate',
      // manifest はビルド出力（dist/manifest.webmanifest）に生成させる（ソースの public/ には書かない）。
      manifest: {
        // start_url を将来変えても PWA 同一性を保てるよう id を固定する。
        id: '/app',
        name: 'komameshi 献立バランス',
        short_name: 'komameshi',
        description:
          '食事バランスガイドの5区分SVで献立を記録し、その日の過不足と買い物リストを可視化する非公式ツール。',
        lang: 'ja',
        // ブランド色。global.css の --color-brand / BaseLayout の theme-color meta /
        // public/favicon.svg と同期させること（Web プラットフォーム制約で一元参照できない）。
        theme_color: '#3f7a52',
        background_color: '#ffffff',
        display: 'standalone',
        // インストール後はツール画面を開く。読み物(/)ではなくツールが主動線。
        start_url: '/app',
        scope: '/',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // **HTML はトップとツールのシェルだけ** precache する（2026-08-04 に `**/*.html` から変更）。
        //
        // 以前は全ページの HTML を precache していたが、読み物については二重に無駄だった:
        // 1. **配信に使われない**。directory ビルドの実 URL は `/guide/` だが precache キーは `guide`
        //    （末尾スラッシュ無し）で、workbox の照合候補（`/guide/`・`/guide/index.html`）のどれとも
        //    一致しない。DL はされるがヒットせず、オフラインでも開けていなかった（reviewer 指摘 2026-08-04）。
        //    トップ（キー `/`）とツール（キー `app`＝netlify が 200 rewrite する実 URL と同形）だけが正しく効く。
        // 2. **更新のたび全部落とし直す**。ナビは全ページに焼き込まれ、lib/seo の CONTENT_UPDATED は
        //    全記事の JSON-LD dateModified に入る。記事1本の推敲で全 HTML のハッシュが変わり、
        //    registerType='autoUpdate' の全クライアントが全ページを再取得していた（devil 指摘 2026-08-04）。
        //    読み物を増やす方針とは真っ向から衝突する。
        //
        // 読み物はオフライン要件が無い（検索から来るオンラインの導線で、PWA の目的は台所・買い物先での
        // ツール利用）。precache から外しても失う機能は無く、runtimeCaching も足さない（SW が素通しし、
        // 通常のネットワーク取得になる）。オフラインで読ませたくなったらここに NetworkFirst を足す。
        //
        // **`_astro/*.css` を名前で判断して precache から外さないこと**。名前はビルドが付けるもので、用途を表さない。
        // 例えば dishes.*.css は（2026-12-26 時点）読み物専用ではなく、global.css などをまとめた全ページ共通の CSS で、/app も使う。
        // 外してよいのは、precache する HTML（トップと /app）がどちらも使わない CSS だけ。
        // 誤って外すとオフラインの表示が崩れるが、check-sw は CSS を見ないのでビルドは通ってしまう。
        //
        // manifest.webmanifest はプラグインが別途 precache に足すため、ここでは含めない（二重登録回避）。
        globPatterns: ['**/*.{js,css,svg,png,ico,woff2}', 'index.html', 'app/index.html'],
        // OGP 画像（#32・public/og/）は SNS のクローラが取りに来るもので、オフラインのツールには要らない。
        // png の glob に拾われて全利用者の端末へ数百 KB を配らないよう外す。
        globIgnores: ['og/**'],
        // ツール(/app)は client:only の単一島で、内部ビュー状態やクエリ(?d=2 等)で URL が変種化する。
        // 末尾スラッシュ・クエリ付き・内部パスの navigation を precache 済みの /app にフォールバックさせ、
        // オフラインで無音失敗しないようにする（読み物 / は precache 直配信のまま）。
        // 境界を固定し、将来の読み物ルート（/app-guide, /apps 等）を誤って横取りしないようにする。
        navigateFallback: '/app',
        navigateFallbackAllowlist: [/^\/app(\/|\?|$)/],
        cleanupOutdatedCaches: true,
      },
      // 開発サーバでの SW 検証は無効（build + preview で検証する）。台所/買い物先オフラインは本番ビルドで担保。
      devOptions: {
        enabled: false,
      },
    }),
  ],
});

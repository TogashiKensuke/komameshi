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
        // MPA なので各ルートの HTML を precache すればオフラインで開ける。
        // manifest.webmanifest はプラグインが別途 precache に足すため、ここでは含めない（二重登録回避）。
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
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

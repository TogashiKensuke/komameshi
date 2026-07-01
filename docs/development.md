# 開発ガイド（development.md）

ローカル開発の手順。ツールチェーン未初期化のため、確定したら各セクションを埋める。

## 前提環境
- OS: Windows 11（開発機）
- Node.js: 20 LTS 以上（開発機は v24 系で動作確認）
- パッケージマネージャ: pnpm 9（`packageManager` にピン止め）

## セットアップ
`pnpm install`

## 開発サーバ / ビルド（ADR-0002 = Astro に統合 / React islands で確定）
- `pnpm dev` … Astro 開発サーバ（既定 http://localhost:4321 、読み物 `/` とツール `/app`）
- `pnpm build` … 本番ビルド（`dist/`）。@vite-pwa/astro が SW（`dist/sw.js`）と manifest を生成
- `pnpm preview` … ビルド成果物をローカル配信（PWA / SW の挙動確認はこの preview で行う。
  `pnpm dev` では SW は無効＝`devOptions.enabled: false`）
- `pnpm icons` … `public/favicon.svg` から PWA アイコン(PNG)を再生成（出力は `public/icons/` にコミット）

## テスト / 型チェック
計算ロジック（SV合計・過不足判定・買い物リスト合算）は単体テスト必須。
- `pnpm test`（vitest, 1回実行）/ `pnpm test:watch`（監視）
- `pnpm typecheck`（`astro check` … `.astro` / `.tsx` / `src/core` の `.ts` をまとめて型検査）
`src/core/*.test.ts` の単体テストは常時 green を維持する（件数はテスト増減で変わるので明記しない）。

## ビルド / デプロイ
- ホスティング: Netlify（サブドメイン komameshi.gatowostudio.com、従来無料枠）。設定は #7 参照
- build コマンド `pnpm build` / publish ディレクトリ `dist`
- 本番デプロイはユーザー承認のもとで行う（自動デプロイ設定は別途）

## ディレクトリ構成
ADR-0002 で「単一 Astro プロジェクト（React islands）」に確定:
- `src/pages/` … Astro ルート（`index.astro` 読み物トップ / `app.astro` ツールをホスト）
- `src/layouts/` … 共通レイアウト（`BaseLayout.astro` … head / PWA manifest link / SW 登録）
- `src/components/` … 描画部品のみ（React: `App`/`DayEditor`/`BalanceBars`/`EntryForm`/`TargetTierSelector`/`ErrorBoundary`、Astro: `Disclaimer.astro`）
- `src/lib/` … ツールUI層の非描画モジュール（`planReducer` 状態遷移 / `persistence` localStorage / `id` 採番 / `labels` 表示名の正準）
- `src/styles/` … 共通 CSS（`global.css` デザイントークン / `app.css` ツール）
- `src/core/` … ドメイン型と純粋ロジック（`types` / `balance` 過不足判定 / `shopping` 買い物リスト / `examples` 補完 / `index` 集約）。フレームワーク非依存
- `src/data/` … 静的データ（`targets.json` 目標SV §4・A-1 / `examples.json` 料理例 §5・A-2）
- `src/env.d.ts` … Astro / PWA 仮想モジュールの型
- `public/` … 静的配信物（`favicon.svg` / `icons/`）
- `scripts/generate-icons.mjs` … アイコン生成（`pnpm icons`）
- `astro.config.mjs` … Astro + React + PWA(@vite-pwa/astro) 設定
- `src/core/*.test.ts` … vitest 単体テスト

## 参照
- 仕様 → `docs/spec.md`
- 設計判断 → `docs/decisions/`
- 用語 → `docs/glossary.md`

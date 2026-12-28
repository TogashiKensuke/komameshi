# 開発ガイド（development.md）

ローカル開発の手順。公開中のサイト（https://komameshi.gatowostudio.com ）と同じものを手元で動かし、確かめるために使う。

## 前提環境
- OS: Windows 11（開発機）
- Node.js: `package.json` の `engines` の範囲（開発機は v24 系）。本番ビルドの系列は `netlify.toml` の `NODE_VERSION`。
  22 系の下限は `sitemap`（`@astrojs/sitemap` の依存）の要求に合わせ、23 系は対象外とする依存があるため除いている。部品を更新したら見直す
- パッケージマネージャ: pnpm（版は `package.json` の `packageManager` だけで決める。CI と Netlify もこれを読む）。
  部品を入れるときに動く処理の可否は `pnpm-workspace.yaml` で決める

## セットアップ
`pnpm install`

## 開発サーバ / ビルド（ADR-0002 = Astro に統合 / React islands で確定）
- `pnpm dev` … Astro 開発サーバ（既定 http://localhost:4321 、読み物 `/` とツール `/app`）
- `pnpm build` … 本番ビルド（`dist/`）。@vite-pwa/astro が SW（`dist/sw.js`）と manifest を生成
- `pnpm preview` … ビルド成果物をローカル配信（PWA / SW の挙動確認はこの preview で行う。
  `pnpm dev` では SW は無効＝`devOptions.enabled: false`）
- `pnpm icons` … `public/favicon.svg` から PWA アイコン(PNG, `public/icons/`) と raster フォールバック favicon(`public/favicon.ico`) を再生成（いずれもコミット）
- `pnpm og` … `src/lib/og.ts` の対象ページごとに OGP 画像（`public/og/*.png` ＋ `manifest.json`）を再生成（コミット）。ページの見出し・`global.css` の色・`scripts/og-template.mjs` を変えたら再実行（`src/lib/og.test.ts` が作り直し忘れを落とす）。開発機の日本語フォントで描く

### 広告・計測の配線を触ったときのローカル検証
`scripts/check-dist.mjs` の広告／GA 系の検査は **env が設定されているときだけ走る**。素の `pnpm build` や
Deploy Preview では走らないので、`src/lib/ads.ts` / `src/lib/analytics.ts` / `BaseLayout` / `ArticleLayout` を
触ったらダミー値で本番相当のビルドを1回通すこと（捨て値でよい。実際の送信は起きない）。

```powershell
# PowerShell（開発機の主シェル）
$env:PUBLIC_GA4_MEASUREMENT_ID='G-TEST123'; $env:PUBLIC_ADSENSE_SLOT_ARTICLE='dummy'; $env:PUBLIC_ADSENSE_SLOT_APP='dummy'; pnpm build
```

```bash
# Git Bash
PUBLIC_GA4_MEASUREMENT_ID=G-TEST123 PUBLIC_ADSENSE_SLOT_ARTICLE=dummy PUBLIC_ADSENSE_SLOT_APP=dummy pnpm build
```

PowerShell は `$env:` がセッションに残るので、続けて素のビルドを回すときは
`Remove-Item Env:PUBLIC_GA4_MEASUREMENT_ID,Env:PUBLIC_ADSENSE_SLOT_ARTICLE,Env:PUBLIC_ADSENSE_SLOT_APP` で消す。

## テスト / 型チェック
計算ロジック（SV合計・過不足判定・買い物リスト合算）は単体テスト必須。
- `pnpm test`（vitest, 1回実行）/ `pnpm test:watch`（監視）。本番監視のテストは PATH 上の `bash` を使う（Windows で見つからなければ、Git Bash から実行するか `Git\bin` を PATH に足す）
- `pnpm typecheck`（`astro check` … `.astro` / `.tsx` / `src/core` の `.ts` をまとめて型検査）
`src/core/*.test.ts` の単体テストは常時 green を維持する（件数はテスト増減で変わるので明記しない）。

## ビルド / デプロイ
- ホスティング: Netlify（サブドメイン komameshi.gatowostudio.com、従来無料枠）。設定と公開後の確認は `docs/deploy.md`
- build コマンド `pnpm build` / publish ディレクトリ `dist`
- main に入った変更は、Netlify が自動で本番に公開する。main への入れ方は `CLAUDE.md`「作業の決まり」

## ディレクトリ構成
ADR-0002 で「単一 Astro プロジェクト（React islands）」に確定:
- `src/pages/` … Astro ルート（`index.astro` 読み物トップ / `app.astro` ツールをホスト）
- `src/layouts/` … 共通レイアウト（`BaseLayout.astro` … head / PWA manifest link / SW 登録）
- `src/components/` … 描画部品のみ（React: `App`/`PlanView`/`DayEditor`/`BalanceBars`/`EntryForm`/`ShoppingList`/`CalendarView`/`ArchiveView`/`SyncView`/`TargetTierSelector`/`ErrorBoundary`、Astro: `Disclaimer.astro` / `AdSlot.astro` / `AffiliateLink.astro`・`AffiliateNotice.astro`）
- `src/lib/` … ツールUI層の非描画モジュール（`planReducer` 状態遷移 / `persistence` localStorage / `storage` localStorage ラッパ / `id` 採番 / `labels` 表示名の正準 / `clock` 現在日時 / `download`・`exporters` 書き出し / `install` PWA 誘導 / `sync`・`sync-contract` 同期コード / `legal`・`links`・`seo`・`ads`・`nav`・`affiliate`（リンクの仕組み）・`affiliate-programs`（案件素材の正本） 読み物側）
  - リポジトリ横断の検査は `src/lib/` に置く（`page-rules.test.ts` ＝ページ間の組み合わせ規約、
    `charset.test.ts` ＝ソースの文字種）。対応するモジュールが無いので `foo.ts`/`foo.test.ts` の対にならない
- `netlify/functions/` … Netlify Functions（`sync.mts` 同期コードの保存/取得/削除。Blobs 使用）。`netlify.toml` で設定
- `src/styles/` … 共通 CSS（`global.css` デザイントークン / `app.css` ツール）
- `src/core/` … ドメイン型と純粋ロジック（`types` / `plan` 不変更新 / `date` ISO日付 / `balance` 過不足判定 / `shopping` 買い物リスト / `calendar` 月グリッド表示 / `export` CSV・.ics 書き出し / `examples` 補完 / `dishes` 料理別SV早見表 / `eating-out` 外食・中食の目印 / `dish-ingredients` 料理ごとの食材 / `dried-foods` 乾物の戻し量 / `import-days` 献立のまとめ取り込み / `weekly-menu` 特売からの1週間献立 / `url` / `index` 集約）。フレームワーク非依存
- `src/data/` … 静的データ（`targets.json` 目標SV §4・A-1 / `examples.json` 料理例 §5・A-2 / `dishes.json` 公式つ(SV)早見表100品・ADR-0005 / `eating-out-dishes.json` 外食・中食の目印＝本サイト独自の分類 / `dish-ingredients.json` 料理ごとの主な食材と1人分の量＝本サイト独自の目安）
- `src/env.d.ts` … Astro / PWA 仮想モジュールの型
- `public/` … 静的配信物（`favicon.svg` / `favicon.ico` raster フォールバック / `icons/`）
- `scripts/generate-icons.mjs` … アイコン生成（`pnpm icons`）
- `scripts/generate-og.mjs` ＋ `scripts/og-template.mjs` … OGP 画像生成（`pnpm og`）
- `scripts/extract-dishes.mjs` … 公式PDFから `src/data/dishes.json` を再生成（`pnpm dishes:extract <PDF>`・ADR-0005）
- `astro.config.mjs` … Astro + React + PWA(@vite-pwa/astro) 設定
- `src/**/*.test.ts(x)` … vitest 単体テスト（`core` は純ロジック、`lib`・`components` は結線・描画）

## 同期コード（#6 P4）の実往復テスト
クライアント側ロジック（コード生成/検証・push/pull・LWW・poison 拒否）は vitest で検証済み。
ただし Netlify Function + Blobs の**実往復**はヘッドレスの単体テストでは検証できないため、
次の手順で実走して確認する（済んだかどうかは `docs/deploy.md`「同期コード」のチェック欄で管理する）:

1. `pnpm dlx netlify-cli dev`（初回は netlify-cli の取得。Astro dev ＋ Functions ＋ Blobs ローカルサンドボックスが起動）
2. ブラウザで `http://localhost:8888/app` →「同期」タブ →「同期を始める」でコード発行（自動アップロード）
3. 別ブラウザ/シークレットウィンドウで同じコードを入力 →「このコードを使う」で取り込み → 内容一致を確認
4. 一方で編集→アップロード、他方でダウンロード→**後勝ち（LWW）**になることを確認

> ⚠ **運用の前提**: 同期は無認証の書き込み口。Netlify 枠超過は同一アカウントの
> 全サイト一時停止を招く（spec §9）。備えは (a) 本文サイズ上限（実装済 64KB）と使用量アラート、
> (b) 必要なら本サイトを別 Netlify アカウントへ分離。手順は `docs/deploy.md`「使用量アラート・巻き添え対策」。
> 秘密鍵は不要（Blobs は Netlify 実行環境が自動構成）。`.env` はリポジトリ外（`.gitignore` 済）。

## 参照
- 仕様 → `docs/spec.md`
- 設計判断 → `docs/decisions/`
- 用語 → `docs/glossary.md`

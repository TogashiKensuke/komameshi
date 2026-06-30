# 開発ガイド（development.md）

ローカル開発の手順。ツールチェーン未初期化のため、確定したら各セクションを埋める。

## 前提環境
- OS: Windows 11（開発機）
- Node.js: （未確定。推奨: Node 20 LTS）
- パッケージマネージャ: （未確定。推奨: pnpm 9）

## セットアップ
`pnpm install`（ドメインコアの devDependencies: typescript, vitest）

## 開発サーバ
（未確定）アプリ shell の起動コマンドは同居方式 ADR-0002 の確定後に記載する。
> ⚠ 構成（islands 統合 / モノレポ分割）が未確定の間は、構造を含意するコマンド例は置かない
> （単一パッケージ / workspaces のどちらにも倒せるよう中立を保つ）。

## テスト
計算ロジック（SV合計・過不足判定・買い物リスト合算）は単体テスト必須。
- `pnpm test`（vitest, 1回実行）/ `pnpm test:watch`（監視）
- `pnpm typecheck`（`tsc --noEmit`）
現状 `src/core/*.test.ts` で 20 ケース green。

## ビルド / デプロイ
- ホスティング: Netlify（サブドメイン komameshi.gatowostudio.com、従来無料枠）
- 本番デプロイはユーザー承認のもとで行う（自動デプロイ設定は別途）

## ディレクトリ構成
アプリ shell（Astro/React）の構成は同居方式 ADR-0002 の決定後に確定。現状はフレームワーク非依存のコアのみ:
- `src/core/` … ドメイン型と純粋ロジック（`types` / `balance` 過不足判定 / `shopping` 買い物リスト / `examples` 補完 / `index` 集約）
- `src/data/` … 静的データ（`targets.json` 目標SV §4・A-1 / `examples.json` 料理例 §5・A-2）
- `src/core/*.test.ts` … vitest 単体テスト

## 参照
- 仕様 → `docs/spec.md`
- 設計判断 → `docs/decisions/`
- 用語 → `docs/glossary.md`

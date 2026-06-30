# 開発ガイド（development.md）

ローカル開発の手順。ツールチェーン未初期化のため、確定したら各セクションを埋める。

## 前提環境
- OS: Windows 11（開発機）
- Node.js: （未確定。推奨: Node 20 LTS）
- パッケージマネージャ: （未確定。推奨: pnpm 9）

## セットアップ
（未確定。例: `pnpm install`）

## 開発サーバ
- 読み物(Astro): （未確定。例: `pnpm --filter site dev`）
- ツール(React): （未確定。例: `pnpm --filter app dev`）
> ⚠ Astro / React の同居方式が **未決**（ADR-0002 で決める予定）のため、確定後に更新する

## テスト
（未確定）計算ロジック（SV合計・過不足判定・買い物リスト合算）は単体テスト必須。
例: `pnpm test`（vitest 想定）。

## ビルド / デプロイ
- ホスティング: Netlify（サブドメイン komameshi.gatowostudio.com、従来無料枠）
- 本番デプロイはユーザー承認のもとで行う（自動デプロイ設定は別途）

## ディレクトリ構成
（未確定。同居方式 ADR-0002 の決定後に確定）
- データ暫定配置: `src/data/examples.json`（料理例シード。`docs/spec.md` §5 / 付録 A-2）

## 参照
- 仕様 → `docs/spec.md`
- 設計判断 → `docs/decisions/`
- 用語 → `docs/glossary.md`

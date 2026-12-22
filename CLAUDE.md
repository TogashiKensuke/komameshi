# komameshi

## What this is
食事バランスガイドの「SV（つ）」の5区分（主食・副菜・主菜・牛乳乳製品・果物）に沿って、
日単位で献立を記録し、各区分の過不足を独自UIで色分け可視化し、指定日数ぶんの必要食材を
合算した買い物リストを生成するツール。栄養素計算ではなく「5区分SVの過不足」に特化する。
形態は React 製の **PWA**（Web 兼スマホを1コードで提供）＋ SEO/アフィリの土台となる
**Astro 製の読み物サイト**。

## Why it exists
- ターゲット: 健康な一般成人（自炊する個人）
- 提供価値: その日のバランス過不足が即わかる／指定日数の買い物リストが自動でまとまる
- 収益: gatowostudio.com のサブドメイン（https://komameshi.gatowostudio.com）で
  AdSense ＋ Amazonアソシエイト（調理器具）。収益の主軸は読み物ページ（Amazonアフィリは読み物主導）。
  AdSense は読み物ページ中心だが、読み物以外（ツール画面）にも控えめに配置する（殿判断 2026-07-02）
- 判断に迷ったら `docs/spec.md`（仕様の正本ミラー）を最初に読む

## Links
- リポジトリ: https://github.com/TogashiKensuke/komameshi
- 本番: https://komameshi.gatowostudio.com
- 実装バックログ（フェーズ別 Issue）: #2 基盤 → #3 P1 → #4 P2 → #5 P3 → #6 P4
  / 横断: #7 デプロイ・ホスティング, #8 法的・コンプラ, #1 読み物サイト
- コンテンツ作業の追跡 Issue: #1 （https://github.com/TogashiKensuke/komameshi/issues/1）

## Project Type
- **ソフトウェア開発（PWA ツール）を優先**
- コンテンツ制作（Astro 読み物・SEO/アフィリ）は後続。GitHub Issue #1 で追跡

## Stack
- ツール: React → PWA化（manifest / Service Worker / iOS・Android インストール誘導）
- 読み物: Astro 静的（SEO・アフィリの土台）
- データ: 静的JSON（料理例 examples.json）＋ ローカル保存（localStorage / IndexedDB）
- 同期(任意): 「同期コード」方式。Netlify Functions ＋ Netlify Blobs（PIIなし・last-write-wins）
- ホスティング: Netlify（サブドメイン、**従来無料枠**アカウント）
- 動作環境: Windows 11 開発機。配布は PWA のみ（App Store / Google Play 配布はしない）
- Astro と React の同居方式は **islands 統合が有力**（PWA 配布の実証を条件に確定）
  → `docs/decisions/0002-astro-react-integration.md`

## Definition of Done
仕様§12 の実装フェーズで段階定義（詳細は `docs/spec.md`）:
- P0 シードデータ（examples.json ＋ 目標SVテーブル）
- P1 目標SV設定 ＋ 日単位入力UI ＋ その日の過不足バー
- P2 食材入力（任意）＋ 指定日数の買い物リスト合算 ＋ Markdown書き出し
- P3 PWA化（manifest・SW・インストール誘導）
- P4 ローカル保存 ＋ 同期コード（Netlify Functions / Blobs）
- P5 読み物ページ・調理器具特集・AdSense / アフィリ設置
- **v1 完成 = P0〜P5 が本番ドメインで動作し、法的表記が揃った状態**
- 各フェーズの客観的な受け入れ基準は `docs/spec.md` 付録 A-6 を参照（project-init レビューで追加・要確認）

### テスト方針
SV合計・過不足判定（under/ok/over）・買い物リスト合算など「計算ロジック」は単体テスト必須。
UI テストは smoke 程度。テスト枠（vitest 想定）は **P1 着手前に導入**する
（P1 から計算ロジックの単体テストが必須になるため。原本 §12 もこの順序で読む）。

### 成功指標
- 自分が日常的に使える（主観指標）
- 読み物ページ経由の AdSense / アフィリ収益が立ち上がる

## Don't
- 公式コマのイラスト・名称を **ツール内で使わない**（著作権）→ 独自UIで可視化
- 「政府公認・公式」と誤認させる表記をしない
- 効能・効果（痩せる/治る等）の断定表現をしない
- 栄養素（カロリー・塩分・PFC）の詳細計算は v1 ではやらない
- アカウント（メール/パスワード）は v1 で作らない（同期コードのみ。v2で昇格）
- ストア配布しない（PWA のみ）
- API キー・同期サーバの秘密情報をリポジトリに書かない（`.env` はリポジトリ外）

## External Services
- Netlify → ホスティング＋ Functions / Blobs（同期コード保存）。従来無料枠アカウント。
  認証情報は Netlify ダッシュボード管理、ローカルは `.env`（リポジトリ外）
- Google AdSense → 読み物ページ中心の広告。読み物以外（ツール画面）にも控えめに配置する
  （核心動線＝過不足確認は邪魔しない・殿判断 2026-07-02）。親ドメイン（gatowostudio.com）の承認を継承し
  個別審査不要、パブリッシャーコードは親と共通
- Amazonアソシエイト → 調理器具アフィリ。記事ページ主導（ツールは料理名自由入力で紐付け弱い）
- 農林水産省 食事バランスガイド → SV数値・区分・料理例の出典（事実は利用可）

## Stakeholders
- 開発・運営: 本人（個人開発）
- 利用者: 自炊する健康な一般成人
- 公開・収益化前提のため、法的表記と AdSense / アフィリ規約の遵守が品質ゲート

## When working on...
- 仕様の正本ミラー → `docs/spec.md`（原本は手元の `meal-balance-spec.md`）
- ドメイン用語（SV / 区分 / 目標SV 等）に迷ったら → `docs/glossary.md`
- 設計判断の履歴（技術選定理由など）→ `docs/decisions/`
- ローカル開発手順 → `docs/development.md`
- データモデル（plan JSON）→ `docs/spec.md` §3
- 目標SVの数値・料理例 → `docs/spec.md` §4・§5（実装時に公式で最終確認）
- 読み物 / コンテンツ作業 → GitHub Issue #1（後続フェーズ）

## 最初の一手（次セッション向け）
実装着手の順序。**1〜3 は完了済み**（下の進捗ノート参照）。次は 4 の P1(#3):
1. ~~ADR-0002 の PWA 実証スパイク（#2）~~ → **採用確定**（Astro 統合 / React islands）。`docs/decisions/0002` 参照
2. ~~ツールチェーン初期化（pnpm / Astro / vitest）＋ `docs/development.md`・`## Commands` を記載~~ → 完了
3. ~~**P0**: 目標SVテーブルと `examples.json`~~ → 完了（`src/data/`・`src/core/`）
4. **P1(#3)**: 過不足判定関数（`src/core/balance.ts` 実装済）→ 入力UI → 過不足バー（次はここ）

> 進捗（2026-07-01）: **#2 完了**。ADR-0002 を PWA スパイクで「採用（Astro 統合 / React islands）」に確定し、
> アプリ shell を初期化（`astro` + `@astrojs/react` + `@vite-pwa/astro`）。`pnpm build`/`preview` で
> SW/manifest 生成・オフライン precache・`src/core` を島から呼ぶ雛形を実測確認。型 0 エラー・単体テスト green。
>
> 進捗（2026-07-01・続き）: **#2〜#6・#8 まで実装完了**（コミット済み・各 Issue Close）。P1 入力UI/過不足バー、
> P2 食材/買い物リスト（日選択）/Markdown、P3 PWA インストール誘導、P4 localStorage/同期コード（Netlify
> Functions/Blobs・LWW）、法的表記の足場（ディスクレーマ/プラポリ/非ブロッキング初回バナー）。型 0・テスト 117 green。
> 残: **#7 デプロイ（ダッシュボード操作は殿）** ＋ 各フェーズの**公開前ゲート**（実機 PWA・同期実往復・
> 運営者情報/CMP 等）→ すべて `docs/deploy.md` のチェックリストに集約。読み物サイト #1（P5）は後続。

## Commands
ADR-0002 = 単一 Astro プロジェクト（React islands）で確定（#2 完了）。詳細は `docs/development.md`。
- セットアップ: `pnpm install`
- 開発サーバ: `pnpm dev`（http://localhost:4321 、読み物 `/` / ツール `/app`）
- ビルド: `pnpm build`（`dist/`、SW/manifest 生成）/ 配信確認: `pnpm preview`（SW は preview のみ有効）
- テスト: `pnpm test`（vitest）/ 監視: `pnpm test:watch`
- 型チェック: `pnpm typecheck`（`astro check`）
- アイコン再生成: `pnpm icons`（`public/favicon.svg` → `public/icons/` PNG ＋ `public/favicon.ico`）
- OGP 画像再生成: `pnpm og`（`src/lib/og.ts` の対象 → `public/og/`。見出し・色を変えたら再実行。Node 22.6+）

## Notes
- **Netlify 運用注意**（→ #7）: 1プロジェクト超過で同一アカウント全サイトが一時停止する。
  使用量アラートを設定し、バズ時は本サイトを別アカウントへ分離して巻き添えを断つ
- 数値・区分は実装時に公式ソース（農水省）で最終確認すること
- **ディスクレーマ必須**（→ #8。フッター＋初回表示）: 非公式ツール／医師・管理栄養士の指導優先／
  SV・エネルギーは目安／妊娠授乳・成長期は適量が異なる

## GitHub Actions実行時の調整（開発自動化・経路A、2026-12-22追加）

- 実装は3ステップ分離で回る：Step1 実装+ゲート+ブランチpush → Step2 参謀レビュー → Step3 修正+再レビュー+PR作成。差し戻し対応は claude-fix ワークフロー
- ブランチへのpushとPR作成は許可される。mainへの直接push・マージは禁止（マージは人間の承認のみ）
- 最終報告はPR本文に書く（必須欄は後述）。このリポジトリに RESULT.md の記録運用は無いので新規に作らない
- 機械ゲートは `pnpm test` と `pnpm run typecheck` と `pnpm run build`（build は check-sw と check-dist を含むが型チェックを含まない）。ゲートを通すためのテスト期待値変更・スキップ・削除・判定緩和は禁止
- `auto-monitor` ラベルのIssueは本番監視（monitor.yml、毎日06:17 JST）の自動起票。証拠（ステータス・時刻・実行URL）を起点に原因を特定する。修正が本番に反映され監視が2回連続正常になると自動クローズするので、クローズ操作は不要
- 同じゲート失敗で3回直らなければ止めてIssueに報告する
- 仕様の曖昧点、お金・権利・公開方針に関わる判断、外部条件待ちは実装せず、Issueに「何で止まったか・何が決まれば進めるか」をコメントして止める。docs/decisions/ の既決事項（ADR）と範囲が衝突する場合も同じ
- 健康・食事指導の断定はしない。診断・指導をしない旨の注意書きを消さない。食事バランスガイドの公式イラスト等の権利素材は使わず、図は自作する
- 秘密情報（APIキー・トークン）をコード・PR本文・コメントに書かない。環境変数から読む形にする
- 参謀システムのagentsは `.claude/agents/`（reviewer・craftsman・devil）

## 参謀システム（W / R / C / D）— GitHub Actions実行時

実装担当はWorker（W）。Wは実装を終えたら、push前に参謀レビューを回す。
参謀は `.claude/agents/` の3件で、役割を混ぜない。観点の詳細は各定義ファイルが正本。

- **reviewer（軍師）**：正しく動くか。設計の一貫性・境界条件・エラーハンドリング・テスト可能性・テストの実効性。重要度は [CRITICAL] / [MAJOR] / [MINOR]
- **craftsman（職人）**：人間が長く保守できるか。可読性・DRY（既存の再発明検出）・コメント衛生・配置。重要度は [CRITICAL] / [MAJOR] / [MINOR]
- **devil（悪魔）**：方針は妥当か。前提・代替案・暗黙の仮定・YAGNI。重要度は [FUNDAMENTAL] / [STRUCTURAL] / [OBSERVATIONAL]。賛成意見は出さない

### 起動トリガ（diffの客観属性で決める。主観的な大小で省略しない）

- **reviewer**：ロジックを含むコードを1行でも追加/変更したら起動
- **craftsman**：上に加え、既存コードへの追記・既存名/既存ファイルの参照を伴うなら起動
- **devil**：新規ファイル作成・公開IF/シグネチャ変更・新規依存・データ構造変更・アーキテクチャ/モジュール構成に触れる変更のいずれかがあれば起動
- reviewer と craftsman は分離が前提。両方起動するときは必ず別々に回す
- **省略してよい**：純粋にコメント/ドキュメント文字列のみの編集、自動生成物の再生成など、コードロジックにも名前空間にも触れない変更に限る。省略した場合はPR本文にその事実と理由を必ず明記する
- ロジックか非ロジックかの判定に迷う場合は、必ず起動する側に倒す

### 回し方と収束条件

GitHub Actionsでは3ステップ分離で回す（Step1 実装+ゲート+ブランチpush → Step2 参謀レビュー → Step3 修正+再レビュー+PR作成）。

1. Step2で、起動トリガで決まった参謀を順に実行する。各参謀の定義ファイル（`.claude/agents/`）を読み、その役割でレビューする。サブエージェントのバックグラウンド起動は禁止（ヘッドレス実行では完了通知が届かず、ターン終了でセッションが終わるため。2026-12-21の検証で確認）
2. Step3で指摘を仕分ける。[CRITICAL] / [MAJOR] / [FUNDAMENTAL] は直す。[STRUCTURAL] はコストと効果を天秤にかけ合理的なら直す。[MINOR] / [OBSERVATIONAL] は直すか、残す理由をPR本文に書く
3. 修正後は起動した参謀の観点で再レビューする。往復は最大3回
4. **収束**：[CRITICAL] / [MAJOR] / [FUNDAMENTAL] がゼロになったらPRを作る。部分起動時は起動した者のラベルだけで判定する
5. **止める**：3回で収束しない場合、またはdevilの [FUNDAMENTAL] が方針そのものの再考を求める場合は、PRを作らずIssueに「何で止まったか・何が決まれば進めるか」をコメントして止める。人間の判断が要る点はWが勝手に決めない

### ゲートとの順序

- 参謀レビューの前に機械ゲート（`pnpm test` と `pnpm run typecheck` と `pnpm run build`）を通す。ゲートが赤い状態で参謀を回さない
- ゲートを通すためのテスト期待値変更・スキップ・削除・判定緩和は禁止。テスト自体が間違っている疑いがあれば直さず、Issueに理由をコメントして止める
- 同じゲート失敗で3回直らなければ止めてIssueに報告する

### PR本文の必須欄

PR本文には次を必ず書く。参謀の記録が無いPRは未完成とみなす。

```
## やったこと
（Issueの範囲で何を変えたか）

## 参謀レビュー記録
- 起動した参謀：（トリガ判定の根拠を1行）
- reviewer：[CRITICAL] n件 / [MAJOR] n件 / [MINOR] n件（直したもの・残した理由）
- craftsman：同上
- devil：[FUNDAMENTAL] n件 / [STRUCTURAL] n件 / [OBSERVATIONAL] n件（同上。未起動なら「トリガ外のため未起動」）
- 往復回数：n回
（全省略の場合は「参謀レビュー省略：理由」をここに1行）

## ゲート結果
- `pnpm test`：pass / fail（件数）
- `pnpm run typecheck`：成功 / 失敗
- `pnpm run build`：成功 / 失敗

## 未確認事項
（なければ「なし」）
```

### 厳守事項（Actions実行時）

- ブランチへのpushとPR作成は許可される。mainへの直接push・マージは禁止（マージは人間の承認のみ）
- Issueに書かれた範囲だけを実装する。範囲外の改善・ついでの修正を混ぜない
- 仕様の曖昧点は実装せず、Issueに質問を残して止める
- 既に完了基準を満たしている場合は、重複する説明や節を増やさず、その旨をIssueにコメントして止める
- 健康・食事指導の断定をしない。公式イラスト等の権利素材を使わない
- 秘密情報（APIキー・トークン）をコード・PR本文・コメントに書かない

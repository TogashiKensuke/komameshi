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
- 残る作業: open の Issue（https://github.com/TogashiKensuke/komameshi/issues ）。
  公開まわりで確認が残っている項目は `docs/deploy.md` のチェックリスト

## Project Type
- **ソフトウェア開発（PWA ツール）を優先**
- コンテンツ制作（Astro 読み物・SEO/アフィリ）はその次。同じリポジトリで行う

## Stack
- ツール: React → PWA化（manifest / Service Worker / iOS・Android インストール誘導）
- 読み物: Astro 静的（SEO・アフィリの土台）
- データ: 静的JSON（料理例 examples.json）＋ ローカル保存（localStorage / IndexedDB）
- 同期(任意): 「同期コード」方式。Netlify Functions ＋ Netlify Blobs（PIIなし・last-write-wins）
- ホスティング: Netlify（サブドメイン、**従来無料枠**アカウント）
- 動作環境: Windows 11 開発機。配布は PWA のみ（App Store / Google Play 配布はしない）
- Astro と React の同居方式は **単一 Astro プロジェクト（React islands）**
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
UI テストは smoke 程度。テストは vitest で書く。

### 成功指標
- 自分が日常的に使える（主観指標）
- 読み物ページ経由の AdSense / アフィリ収益が立ち上がる

## Don't
- 公式コマのイラスト・名称を **ツール内で使わない**（著作権）→ 独自UIで可視化
- 食事バランスガイドの公式イラスト等の権利素材は、読み物でも使わない（`docs/spec.md` §11 より厳しくしている）。図は自作する
- 「政府公認・公式」と誤認させる表記をしない
- 効能・効果（痩せる/治る等）の断定表現をしない。健康・食事指導の断定もしない
- 診断・指導をしない旨の注意書きを消さない
- 栄養素（カロリー・塩分・PFC）の詳細計算は v1 ではやらない
- アカウント（メール/パスワード）は v1 で作らない（同期コードのみ。v2で昇格）
- ストア配布しない（PWA のみ）
- API キー・トークン・同期サーバの秘密情報を、リポジトリ（コード）・PR本文・コメントに書かない。
  環境変数から読む形にする（`.env` はリポジトリ外）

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

## Commands
詳細は `docs/development.md`。
- セットアップ: `pnpm install`
- 開発サーバ: `pnpm dev`（http://localhost:4321 、読み物 `/` / ツール `/app`）
- ビルド: `pnpm build`（`dist/`、SW/manifest 生成）/ 配信確認: `pnpm preview`（SW は preview のみ有効）
- テスト: `pnpm test`（vitest）/ 監視: `pnpm test:watch`
- 型チェック: `pnpm typecheck`（`astro check`）
- アイコン再生成: `pnpm icons`（`public/favicon.svg` → `public/icons/` PNG ＋ `public/favicon.ico`）
- OGP 画像再生成: `pnpm og`（`src/lib/og.ts` の対象 → `public/og/`。見出し・色を変えたら再実行）

## Notes
- **Netlify 運用注意**（→ `docs/deploy.md`）: 1プロジェクト超過で同一アカウント全サイトが一時停止する。
  使用量アラートを設定し、バズ時は本サイトを別アカウントへ分離して巻き添えを断つ
- 数値・区分は実装時に公式ソース（農水省）で最終確認すること
- **ディスクレーマ必須**（→ `docs/spec.md` §11。フッター＋初回表示）: 非公式ツール／医師・管理栄養士の指導優先／
  SV・エネルギーは目安／妊娠授乳・成長期は適量が異なる

## 作業の決まり

すべての作業に当てはまる。健康の表現・権利素材・秘密情報の決まりは、上の「Don't」が正本。

- **main へ直接入れない**：作業ブランチとPRを使う。main への直接pushは禁止。マージはオーナーの承認があるときだけ行う（main に入った変更は、そのまま本番に公開される）
- **コミット・push・PR作成**は、その作業で指示されているときだけ行い、指示が無ければ手前で止めて報告する
- **ゲートを通すためにテストを緩めない**：期待値の変更・スキップ・削除・判定の緩和は禁止。テスト自体が間違っている疑いがあれば直さず、Issueに理由をコメントして止める。例外は、公式の出典か、オーナーが決めた仕様が変わった場合だけ。そのときは変わった内容に合わせて期待値を直し、根拠を必ずPR本文に書く
- **参謀レビューを通す**：その記録とゲートの結果をPR本文に書く（下の「参謀システム」「PR本文の必須欄」）。最終報告もPR本文に書く（PRを作る前に止まるときは、同じ内容をその場で報告する）。このリポジトリに RESULT.md の記録運用は無いので新規に作らない
- 機械ゲートは `pnpm test` と `pnpm run typecheck` と `pnpm run build`（build は check-sw と check-dist を含むが型チェックを含まない）。同じゲート失敗で3回直らなければ止めてIssueに報告する
- Issueに書かれた範囲だけを実装する。範囲外の改善・ついでの修正を混ぜない
- 仕様から答えが出ない曖昧点、お金・権利・公開方針に関わる判断、外部条件待ちは実装せず、Issueに「何で止まったか・何が決まれば進めるか」をコメントして止める。`docs/decisions/` の既決事項（ADR）と範囲が衝突する場合も同じ。見た目の細部など軽微なものは仮決めして進めてよい（仮決めした点はPR本文に書く）
- 止めてIssueに書く決まり（コメント・報告）は、オーナーにその場で聞けるときは先に聞き、聞けないときにIssueに書く
- 既に完了基準を満たしている場合は、重複する説明や節を増やさず、その旨をIssueにコメントして止める
- `auto-monitor` ラベルのIssueは本番監視（monitor.yml、毎日06:17 JST）の自動起票。証拠（ステータス・時刻・実行URL）を起点に原因を特定する。修正が本番に反映され監視が2回連続正常になると自動クローズするので、クローズ操作は不要

## 参謀システム（W / R / C / D）

役割・起動トリガ・重要度・収束条件は `~/.claude/CLAUDE.md`、各参謀の観点は `~/.claude/agents/` が正本。
ここにはこのプロジェクトだけの決まりを書く（共通側の内容を写さない）。

- **push前に回す**：実装を終えたら、push前に参謀レビューを回す
- **先に機械ゲートを通す**：`pnpm test` と `pnpm run typecheck` と `pnpm run build`。ゲートが赤い状態で参謀を回さない。指摘を直した後も、ゲートを通し直してから再レビューする
- **[FUNDAMENTAL] は直す前に必ずオーナーに聞く**：判断に従って処理し（直すなら反映と再レビューまで）、判断をPR本文に書く
- **[MINOR] / [OBSERVATIONAL]** は直すか、残す理由をPR本文に書く
- **止める**：往復3回で収束しない場合、またはオーナーの判断が出ていない [FUNDAMENTAL] がある場合は、PRを作らずIssueに「何で止まったか・何が決まれば進めるか」をコメントして止める。人間の判断が要る点はWが勝手に決めない
- **省略したとき**：参謀を省略した事実と理由を、PR本文に必ず書く
- 収束しても、PR作成には指示が要る（「作業の決まり」）

### PR本文の必須欄

PR本文には次を必ず書く。参謀の記録が無いPRは未完成とみなす。

```
## やったこと
（Issueの範囲で何を変えたか。仮決めした点と、期待値を直した根拠もここに書く）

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

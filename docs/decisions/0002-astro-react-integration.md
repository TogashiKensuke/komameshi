# ADR-0002: Astro(読み物) と React(ツール) の同居方式

- ステータス: **採用（選択肢1 / Astro に統合・React islands）。2026-07-01 の PWA スパイクで確定**
- 日付: 2026-06-30（提案） / 2026-07-01（採用）
- 決定者: 本人（個人開発）
- 関連 Issue: #2（PWA 実証スパイク → 本 ADR 確定 → アプリ shell 初期化）

## コンテキスト

読み物（Astro 静的・SEO/アフィリの土台）と動的ツール（React・PWA）を1プロダクトとして
komameshi.gatowostudio.com に同居させる。この同居方式がディレクトリ構成・開発サーバ
コマンド・ビルド/デプロイ・scaffold の出発点をすべて規定するため、実装着手前に決める必要がある。
ユーザーは project-init 時点で「まだ決めない」と保留。本 ADR は**論点を先に固定するスタブ**。

## 検討した選択肢

1. **Astro に統合（React を islands として埋め込む）**
   - 長所: 単一プロジェクト・単一デプロイ。読み物とツールを同一ドメイン直下で完結。
     Astro の SSG で SEO に強いまま、ツール部分だけ React island でハイドレート
   - 短所: ツールが大きくなると Astro のビルド/ルーティングに React を載せる制約が出る。
     PWA(Service Worker)化を Astro 構成上で行う手間
2. **モノレポ分割（workspaces で astro サイトと React/Vite アプリを別パッケージ）**
   - 長所: ツールを純 SPA / PWA として独立開発・ビルドできる。関心分離が明確
   - 短所: 2 ビルド・ルーティング/デプロイの結線（/ は Astro、/app は React 等）を自前設計。
     構成が重くなる
3. **別リポジトリに完全分割**
   - 長所: それぞれ最小構成
   - 短所: 共有（型・examples.json・デザイン）が分断。個人開発には過剰

## 決定

**選択肢1（Astro に統合 / React islands）が有力**。ユーザー意向（2026-06-30）は
「PWA 配布に問題がなければ islands 統合で進める」。確定の条件は、Astro 構成で PWA
（Service Worker・オフライン・iOS/Android インストール誘導）が要件どおり動くことの実証。
選択肢2（モノレポ分割）は実証で問題が出た場合のフォールバック。選択肢3（別リポジトリ）は不採用。

## 理由 / 結果と影響

islands 統合は単一プロジェクト・単一デプロイで、読み物 SEO とツールを同一ドメイン直下に置けるのが主因。
唯一の懸念は PWA(Service Worker)化で、Astro は `@vite-pwa/astro` 等で SW 生成に対応するため実現可能と
見込むが、**着手時にスパイクで検証**する（オフライン動作・SW のスコープ・iOS のホーム画面追加挙動）。
検証 NG ならモノレポ分割（選択肢2）へ切り替える。

## スパイク結果（2026-07-01・採用の根拠）

`astro@5` + `@astrojs/react@4`（React 19 island）+ `@vite-pwa/astro@1`（`generateSW` / Workbox）で
最小アプリ shell を組み、`pnpm build` + `pnpm preview` で以下を実測して要件充足を確認した:

- **SW / manifest 生成**: `dist/sw.js` `dist/workbox-*.js` `dist/manifest.webmanifest` を生成。
  precache 12 entries（読み物 `/`・ツール `app` の HTML と React island JS を含む）→ **オフラインで両ページが開ける**。
- **manifest 配線**: `@vite-pwa/astro` は Astro の HTML へ自動注入しないため、`virtual:pwa-info` の
  `pwaInfo.webManifest.linkTag` を BaseLayout の `<head>` に手動配線。両ページに `<link rel="manifest">` を確認。
- **SW 登録**: `autoUpdate` 前提で `virtual:pwa-register` の `registerSW({ immediate: true })` を
  BaseLayout の bundled `<script>` から呼ぶ。`workbox-window` は pnpm 非ホイストで Rollup 解決に
  失敗するため **direct devDep として明示追加**して解決（`virtual:pwa-info` の手書き型宣言と同じ
  「pnpm ネスト回避」の系統を register 側にも一貫適用）。dev では no-op になり `/registerSW.js` 404 を出さない。
- **オフライン navigation**: MPA precache（`/`・`app`）に加え、ツールの URL 変種（`/app/`・`/app?d=2`・
  内部パス）を precache 済み `/app` に `navigateFallback`（allowlist `^/app`）でフォールバック。
  末尾スラッシュ/クエリでの無音オフライン失敗を塞ぐ。読み物 `/` は precache 直配信。
- **ツール結線**: ツールは `/app` に `client:only="react"` の単一 island として搭載。
  `src/core`（`dayBalance` 等）を island から呼べることをビルド成果物で確認（ローカル先行・SSR 不要）。
- **バージョン整合**: `@vite-pwa/astro@1.2.0` の peer は astro `^5` が上限。**astro 6 以降は peer 範囲外**のため
  **astro 5 系に固定**（インストール時の最新は astro 7 系だが採用しない）。再検討トリガは下記参照。

### 確定条件（#2 で実態に合わせて改訂・2026-07-01 殿承認）
当初「コンテキスト/決定」節は確定条件に **iOS/Android インストール誘導の実証**を含めていた。しかしこれは
manifest/SW を HTTPS 配信すれば選択肢1（統合）でも選択肢2（モノレポ）でも**同一に決まる**ブラウザ挙動で、
**同居方式の選択には効かない**。よって確定条件を次に絞り込む:

> Astro 統合下で (a) SW/manifest/precache がビルド生成でき、(b) `preview` でオフライン開通し、
> (c) React island から `src/core` を呼べること。

上記は #2 スパイクで実測済みのため **採用を確定**する。実機インストール/オフラインの体感検証は #5 に置くが、
仮に NG でもそれは **install/offline の実装パリティに限れば**選択肢1/2 共通の PWA 実装課題であり、
同居方式の再選択には至らない（＝退路を閉じてよい）。

なお選択肢1 は `scope:'/'` かつ globPatterns に html を含むため、**収益主軸の読み物 `/` も単一 SW の
precache 傘下に入る**（選択肢2なら読み物を SW 無しの純静的にできた）。これは意図した設計として受容する:
`autoUpdate` なので更新は最大1訪問 stale で自動反映、Googlebot は SW を実行しないため SEO 影響なし。
読み物が肥大化して SW 傘下が重くなった場合は #5 で読み物ルートを precache から除外することで対処する。

### バージョン結合のリスクと再検討トリガ（2026-07-01 殿承認: 固定を許容）
`@vite-pwa/astro` の peer が astro ^5 までのため astro を 5 系に固定している。これは収益主軸の読み物サイト(#1)の
Astro メジャーを、ツール用 SW プラグインが縛る構図（devil [FUNDAMENTAL] 指摘）。現時点で #1 は未着手のため実害はなく、
SW 生成をプラグインに委ねる方が自前 `workbox-build` パイプラインを持つより保守が軽いため、**当面は固定を許容**する。
**再検討トリガ**（いずれか成立で「SW 生成のプラグイン切り離し（`workbox-build` を postbuild 化し manifest を
静的定義）」を再評価）:
1. 読み物サイト(#1)が astro 6+ 固有機能（Content Layer 等）を必要とし、かつ `@vite-pwa/astro` が未追従。
2. astro 5 系が EOL / セキュリティ更新終了。

### ツールの内部ナビゲーション/状態モデル（P1〜P4 に効く決定）
ツールは `client:only`（SSR 不要）で、P1 入力UI → P2 買い物リスト → P4 保存/同期設定と複数ビューへ育つ。
方式は **(a) 単一 island + 内部ビュー状態（ビュー切替を React state で行い、Astro のページ遷移を挟まない）**
を採る。Astro のファイルルーティングでツールを複数ページに割るとページ遷移=リロードで `client:only` の
in-memory 状態が飛ぶため、それを避ける。ルータは v1 では導入しない（ビュー数が少なく、URL への状態反映はクエリで足りる）。
**再検討トリガ**: ツールのビューが概ね5枚を超える／ディープリンク（各ビューを個別 URL で共有）が要件化した
場合は、`/app` 配下でのクライアントルータ導入、または選択肢2（独立 Vite SPA）への切替を再評価する。

### SW 更新方針（#5 P3 確定・2026-07-01 殿承認）
`registerType: 'autoUpdate'` を採る（#2 では「更新プロンプト UI を #5 で」と想定したが、下記理由で
自動更新に倒す）。理由: plan は変更ごとに localStorage 保存されるためリロードしてもデータは残り、
手動プロンプト UI（トースト＋状態管理）を持たずに済む。
**依存する不変条件**: 「アプリは post-load で dynamic import（`import()`/`React.lazy`）をしない」。
ツールを単一 island として初期ロードで全量読む限り、precache は世代単位で atomic なので
HTML と `_astro/*.[hash].js` は常に同一世代で整合し、stale チャンク 404 は起きない。
**再検討トリガ**: P4 の同期設定や将来のビュー増でコード分割/遅延ロードを入れる時は、この不変条件が
崩れるため `registerType: 'prompt'` ＋非ブロッキングな更新トーストへの切替を再評価する。

### 未検証・後続で担保する点（達成度を過大表示しないための明記）
- iOS「共有→ホーム画面追加」/ Android `beforeinstallprompt` の**実機挙動**は #5（P3）で検証。
  ただしこれらは manifest/SW を HTTPS 配信するだけで決まり、**選択肢1（統合）と選択肢2（モノレポ）を
  区別しない**ため、本 ADR の意思決定には影響しない（下の「確定条件」参照）。
- **オフラインの現時点の証拠はデスクトップ preview 限定**。iOS Safari standalone / Android Chrome の
  実機オフライン（SW ストレージのエビクション・standalone スコープ・容量制限）は #5 で実機検証する。
  #5 の受け入れ基準（spec 付録 A-6 P3）に「iOS/Android 実機でのオフライン開通」を具体項目として起票すること。
- PWA 配線（precache 一覧・キャッシュ戦略）は **shell に対して**検証したもの。P1/P2 の実コンテンツに対する
  precache 調整と「オフラインで P1/P2 が動く」保証は #5 で再検証する（#2 と #5 の責務境界）。

### 影響
- ディレクトリ構成: 単一 Astro プロジェクト。読み物=`src/pages/*.astro`、ツール=`src/components/*.tsx`（island）、
  ドメインコア=`src/core`。開発サーバ `pnpm dev` / ビルド `pnpm build` / 型 `astro check`。
- フォールバック（モノレポ分割）は発動せず。

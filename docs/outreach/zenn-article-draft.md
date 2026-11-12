---
title: "Astro + React islands で「読み物サイト兼PWA」を1プロジェクトに同居させた話"
emoji: "🍱"
type: "tech"
topics: ["astro", "react", "pwa", "netlify", "typescript"]
published: false
---

<!--
  下書き（筆者が Zenn / Qiita に投稿する前提）。
  - 投稿前に、コード抜粋がリポジトリの現行版と一致しているか確認すること
  - 公開リポジトリなら URL を入れる
-->

## はじめに

個人開発で **komameshi** という Web アプリを作っています。

https://komameshi.gatowostudio.com

農林水産省などが示している「食事バランスガイド」の5区分（主食・副菜・主菜・牛乳・乳製品・果物）と、その数え方である「つ（SV）」を使って、

- その日の献立を記録すると、区分ごとに **足りない / ちょうどいい / 多い** を色分けで表示する
- 指定した日数ぶんの食材をまとめて **買い物リスト** にする

という、記録と可視化だけの小さなツールです。カロリーや塩分などの栄養素計算はしません。「5区分のつ（SV）の過不足」を見ることに絞っています。

なお、**komameshi は個人が作っている非公式のツールです**。食事バランスガイドの公式ツールではありませんし、行政から認定や推奨を受けたものでもありません。表示する数値は目安で、医師や管理栄養士の指導がある方はそちらを優先してください（アプリ内にも同じ趣旨の表記を出しています）。

登録なしで料理を選ぶだけの計算ページもあります。

https://komameshi.gatowostudio.com/calculator/

この記事では、技術的な作りについて書きます。主な話題は次のとおりです。

- 読み物サイト（SEO）とツール（PWA）を **単一の Astro プロジェクト** に同居させた理由
- `@vite-pwa/astro` の precache で **何を入れて何を外したか**
- フレームワークに依存しないドメインコアと vitest
- アカウントを作らない「同期コード」方式（Netlify Functions + Blobs）
- ビルド成果物そのものを検査するスクリプト

## 構成の全体像

```
src/
  pages/        Astro のルート（読み物・/calculator/・/app）
  components/   React（ツール本体の island）と Astro の部品
  core/         ドメイン型と純粋ロジック（フレームワーク非依存）
  lib/          UI 層の非描画モジュール（保存・同期・ナビ・SEO など）
  data/         静的 JSON（目標SV・料理例・早見表）
netlify/functions/
  sync.mts      同期コードの保存/取得/削除
scripts/        ビルド後検査・OGP 画像生成など
```

スタックは Astro 5 + React 19 + `@vite-pwa/astro`（Workbox の generateSW）、ホスティングは Netlify です。データは静的 JSON とブラウザの localStorage で、サーバに置くのは任意の同期データだけです。

## なぜ Astro に React を islands で載せたのか

作りたかったのは性格の違う2つです。

- **読み物**: 「食事バランスガイドとは」「この料理は何つ？」のような解説ページ。検索から来てもらう入口で、静的 HTML がいちばん向いています
- **ツール**: 献立を入力して過不足を見るアプリ。クライアント状態がすべてで、台所や買い物先でオフラインでも開きたいので PWA にしたい

最初に検討した選択肢は3つでした（設計判断は ADR として残しています）。

1. Astro に統合し、ツールを React island として埋め込む
2. モノレポで Astro サイトと React/Vite SPA を別パッケージにする
3. リポジトリごと分ける

3 は型や料理データの共有が分断されるので、個人開発には重すぎると判断しました。1 と 2 の分かれ目は **「Astro の構成で PWA が要件どおり動くか」** だけだったので、先に小さなスパイクで確かめました。確認した条件は次の3つです。

> Astro 統合下で (a) SW/manifest/precache がビルドで生成でき、(b) `preview` でオフラインで開け、(c) React island から `src/core` を呼べること。

3つとも満たせたので 1 を採用しました。iOS / Android のインストール挙動も当初は条件に入れていましたが、これは manifest と SW を HTTPS で配信すればどちらの構成でも同じように決まるブラウザ側の挙動です。同居方式を選ぶ判断には効かないので、条件から外しました。

### ツールは `client:only` の単一 island

ツール本体は `/app` に **単一の island** として載せています。

```astro
<App client:only="react">
  <p slot="fallback" class="container">読み込み中…</p>
</App>
```

画面は「献立」「買い物リスト」「同期」などと増えていきますが、Astro のページを分けるとページ遷移がフルリロードになり、`client:only` のメモリ上の状態が消えてしまいます。そのため、画面の切り替えは React の state で行い、ルータは入れていません。画面が5枚程度を超えるか、画面ごとに URL で共有したくなったら見直す、と ADR に条件を書いてあります。

一方、計算ページ（`/calculator/`）は検索から来てもらうページなので、`client:load` で SSR してから水和させ、料理名の選択肢も初期 HTML に出しています。`/app` は中身が空のシェルなので sitemap からも外しています。

```js
sitemap({ filter: (page) => !page.startsWith('https://komameshi.gatowostudio.com/app') }),
```

### 引き換えにしたもの: Astro のメジャーバージョン固定

採用時点の `@vite-pwa/astro@1.2.0` は peer が astro `^5` までだったので、Astro を 5 系に固定しています。読み物サイトのフレームワークのバージョンを、ツール用の SW プラグインが縛る形です。SW 生成を自前の `workbox-build` パイプラインで持つよりは保守が軽いので、当面はこれを受け入れています。「読み物側が Astro 6 以降の機能を必要とし、プラグインが追従していない」「Astro 5 系のセキュリティ更新が終わる」のどちらかが起きたら、SW 生成をプラグインから切り離す、と決めてあります。

## PWA: precache に「入れないもの」を決める

`@vite-pwa/astro` の設定で、いちばん考えたのは `globPatterns` です。現在はこうなっています。

```js
workbox: {
  globPatterns: ['**/*.{js,css,svg,png,ico,woff2}', 'index.html', 'app/index.html'],
  globIgnores: ['og/**'],
  navigateFallback: '/app',
  navigateFallbackAllowlist: [/^\/app(\/|\?|$)/],
  cleanupOutdatedCaches: true,
},
```

### 読み物の HTML は precache しない

最初は `**/*.html` で全ページの HTML を precache していましたが、読み物については二重に無駄でした。

1. **配信に使われていなかった**。directory 形式のビルドでは実際の URL は `/guide/` ですが、precache のキーは `guide`（末尾スラッシュなし）になっていました。Workbox が照合する候補（`/guide/`・`/guide/index.html`）のどれとも一致しないので、ダウンロードはされるのに一度もヒットせず、オフラインでも開けていませんでした
2. **更新のたびに全部ダウンロードし直していた**。ナビゲーションは全ページに埋め込まれていて、記事の更新日も構造化データに入ります。記事を1本直すだけで全 HTML のハッシュが変わり、`autoUpdate` の全クライアントが全ページを取り直していました

読み物は検索から来るオンライン前提の導線で、PWA でオフライン対応したいのは台所や買い物先で使うツールの方です。なので HTML はトップ（`index.html`）とツールのシェル（`app/index.html`）だけを precache し、読み物には runtimeCaching も足していません。SW は素通しし、通常のネットワーク取得になります。

### OGP 画像も外す

`public/og/` の OGP 画像は SNS のクローラが取りに来るもので、オフラインのツールには要りません。`png` の glob に拾われて全利用者の端末へ数百 KB を配ってしまわないよう、`globIgnores` で外しています。

### `/app` の URL の揺れは navigateFallback で吸収

ツールは `/app/` や `/app?d=2` のように URL が揺れます。これらのナビゲーションは precache 済みの `/app` にフォールバックさせ、オフラインで何も表示されない失敗を防いでいます。allowlist を `^/app(\/|\?|$)` と境界まで書いているのは、将来 `/app-guide` のような読み物を作ったときに横取りしないためです。

### 自動更新を選んだ前提条件

更新方式は `registerType: 'autoUpdate'` です。献立は変更のたびに localStorage へ保存されるので、勝手にリロードされてもデータは残ります。そのため「更新があります」のプロンプト UI は作っていません。

ただしこれは **「読み込み後に動的 import をしない」** という前提があって成り立っています。ツールを単一 island として最初に全部読み込む限り、precache は世代単位でまとめて入れ替わるので、HTML と `_astro/*.[hash].js` の世代がずれません。将来コード分割を入れたら、古いチャンクが 404 になる可能性があるので `prompt` 方式への切り替えを検討する、と ADR に書いてあります。

## ドメインコアは `src/core` に、フレームワークなしで

SV の合計や過不足の判定、買い物リストの合算といった計算は、React にも Astro にも依存しない純粋関数として `src/core` にまとめています。過不足の判定はこれだけです。

```ts
export function judge(sv: number, range: SvRange): BalanceStatus {
  if (sv < range.min) return 'under';
  if (sv > range.max) return 'over';
  return 'ok';
}
```

これを5区分ぶん回すのが `dayBalance` です。

```ts
export function dayBalance(
  day: Day,
  tier: TargetTier,
  targets: TargetTable = TARGETS,
): CategoryBalance[] {
  const totals = categoryTotals(day);
  return CATEGORIES.map((category) => {
    const range = targets[tier][category];
    const total = totals[category];
    return { category, total, range, status: judge(total, range) };
  });
}
```

純粋関数なので、vitest のテストも素直に書けます。境界値（下限・上限ちょうどは `ok`）と、目標が単一値の区分（`min === max`）を押さえています。

```ts
it('単一値区分（min === max）でも超過は over（付録 A-3 ユーザー確定）', () => {
  const range = { min: 2, max: 2 };
  expect(judge(1, range)).toBe('under');
  expect(judge(2, range)).toBe('ok');
  expect(judge(3, range)).toBe('over');
});
```

この分け方がいちばん役に立ったのは、後から計算ページを足したときです。計算ページは「料理を選ぶ → 区分ごとに合計 → 過不足を出す」だけなので、選んだ料理を `Day` の形に詰め替えて既存の `dayBalance` に渡しています。判定規則を2か所に持たずに済みました。

## アカウントを作らない「同期コード」

スマホと PC で同じ献立を見たい、という要望には **同期コード** で応えています。メールアドレスもパスワードも使いません。

- 端末でランダムな10文字のコードを作る
- サーバはそのコードをキーにして献立を保存する
- 別の端末で同じコードを入力すると取り込める

コードは合言葉、つまりベアラートークンのようなものです。個人情報は受け取らず、その代わりにコードを失くすと復旧の手段はありません。

### 契約はクライアントとサーバで1ファイルを共有

コードの文字種や長さ、エンドポイント、本文の上限は `src/lib/sync-contract.ts` に置き、ブラウザ側と Netlify Function の両方から import しています。

```ts
export const SYNC_ENDPOINT = '/api/sync';
export const SYNC_CODE_HEADER = 'x-sync-code';
// 紛らわしい 0/O/1/I/L を含まない31字
export const SYNC_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const SYNC_CODE_LENGTH = 10;
export const SYNC_CODE_PATTERN = new RegExp(`^[${SYNC_CODE_ALPHABET}]{${SYNC_CODE_LENGTH}}$`);
export const MAX_SYNC_BODY_BYTES = 64 * 1024;
```

コードは URL のパスではなくヘッダで送ります。CDN のアクセスログやブラウザの履歴にコードを残さないためです。

### Netlify Functions + Blobs で last-write-wins

サーバ側は1ファイルの Function で、Netlify Blobs に JSON を置くだけです。PUT は上書き（last-write-wins）で、`updatedAt` はクライアントではなくサーバの時刻で付けます。

```ts
if (req.method === 'PUT') {
  const raw = await req.text();
  // バイト長で上限判定（日本語は UTF-8 で1文字最大3バイト）
  if (new TextEncoder().encode(raw).length > MAX_SYNC_BODY_BYTES) {
    return new Response('payload too large', { status: 413 });
  }
  // ...JSON パースと最小限の形の検証...
  await store.setJSON(code, { plan, updatedAt: Date.now() });
  return new Response(null, { status: 204 });
}
```

本文の上限を文字数ではなくバイト長で見ているのは、日本語だと文字数で比べると上限が最大3倍まで緩んでしまうからです。無認証の書き込み口なので、巨大な書き込みで無料枠を使い切られないための最低限の防御です（あわせて使用量アラートの設定も公開前のチェック項目にしています）。

同期は端末単位の **全置換** で、日ごとのマージはしません。2台で別々に編集すると、後から保存した方が残ります。シンプルさを優先して、この挙動を UI で説明する方を選びました。

### 取り込むデータは信用しない

サーバ側では「`plan` がオブジェクトで、`days` が配列か」程度しか見ていません。詳しい検証は取り込む側のクライアントで行います。localStorage から復元するときと **同じ移行・同じ検証** を通し、新しいバージョンのアプリで保存されたデータなら「アプリを更新してください」と伝えます。

壊れたデータを復元すると、描画中に例外 → ErrorBoundary → 再読み込み → また同じデータを復元、という抜け出せないループになります。なので「壊れていたら最初から復元しない」と決めています。

### アーカイブは端末にだけ置く

過去の献立を消さずに退避しておく「アーカイブ」は、同期の対象から外しています。

```ts
// plan から archive を外す（同期は archive を扱わない＝ローカル専用のため、push/pull 両方で除外する）。
function withoutArchive(value: unknown): unknown {
  if (typeof value !== 'object' || value === null) return value;
  const { archive: _archive, ...rest } = value as Record<string, unknown>;
  return rest;
}
```

送らないのは 64KB の上限を圧迫しないためで、取り込み時にも外すのは、別の端末からの last-write-wins で手元の履歴が消えないようにするためです。

## ビルド成果物を検査する

`package.json` のビルドはこうなっています。

```json
"build": "astro build && node scripts/check-sw.mjs && node scripts/check-dist.mjs"
```

ソースのテストだけでは捕まえられない種類の壊れ方があったので、**実際に配信される `dist/` を検査する** スクリプトを2本、ビルドの最後に走らせています。どちらかが失敗するとビルドが失敗します。

### check-sw: precache のキーが実際の URL と一致するか

前述の「読み物の HTML がキーの不一致で一度も使われていなかった」問題は、誰も気づかないまま続いていました。precache のキーは glob から機械的に決まるので、実際の URL とずれてもエラーにならないからです。

さらに、ツールのシェルが precache から外れると、`navigateFallback` の解決先が見つからず、**SW スクリプトの評価時に例外** が出て install ごと失敗します。Astro の `build.format` を `'file'` に変える（`app.html` になる）、ルート名を変える、のどちらでも起きうるので、`dist/sw.js` から precache のキーを読み出して検査しています。

```js
const REQUIRED_KEYS = {
  '/': 'トップ（読み物の入口）',
  app: 'ツールのシェル（navigateFallback の解決先。欠けると SW install が失敗する）',
};
/** precache してはいけないキー（読み物 HTML）。DL されるだけで配信に使われない死荷重になる。 */
const FORBIDDEN_KEY = /^(guide|examples|dishes|side-dishes|kitchen-tools|privacy)$/;
```

### check-dist: 配信される HTML で不変条件を確かめる

読み物にはアフィリエイトリンクがあり、PR 表記（ステルスマーケティング規制への対応）や `rel="sponsored nofollow"` が必須です。最初はソース側のテストで見ていましたが、`.astro` を文字列として読むテストには限界がありました。たとえば次のような変更をしてもテストは通ってしまいます。

- 開示表記のコンポーネントを `<!-- -->` でコメントアウトする
- 案件の配列を `.slice(0, 0)` で空にする（識別子はコード上に残る）

そこで、`dist/` 配下の全 `index.html` を走査して、

- アフィリエイトリンクがあるページには PR 表記が出ているか
- リンクの本数と、`rel`・`href` を拾えた数が一致するか（属性の順序が変わって正規表現が0件になり、検査が黙って空振りするのを防ぐ）
- アクセス解析のタグが出ているなら、プライバシーポリシーに開示があるか

などを、**実際に配信される HTML** で数えています。

### OGP 画像の作り直し忘れをハッシュで検出する

OGP 画像は `pnpm og` で SVG テンプレートから sharp で PNG にし、コミットしています。生成時にページの見出しと SVG のハッシュを `public/og/manifest.json` に書き出します。

```js
manifest[target.slug] = { title: target.title, hash: ogSvgHash(target.title) };
```

テスト側では同じテンプレートでハッシュを計算し直して manifest と突き合わせます。見出し・色・文言・配置のどれかを変えたのに画像を作り直していなければ、テストが落ちます。

```ts
const expected = Object.fromEntries(
  OG_TARGETS.map((t) => [t.slug, { title: t.title, hash: ogSvgHash(t.title) }]),
);
expect(manifest).toEqual(expected);
```

色はテンプレートに直接書かず、`global.css` のデザイントークンを読んで使うので、サイトの配色を変えたときも検出できます（フォントの描画結果だけは開発機に依存するので検査できません）。

## 学んだこと

- **方式選びは、判断を分ける条件だけでスパイクする**。どちらの構成でも同じ結果になる項目（今回はインストール挙動）は、選択の条件から外した方が早く決まる
- **precache は「何を入れるか」より「何を外すか」**。オフラインで必要なのはツールだけ、と目的から逆算すると設定が小さくなった
- **黙って効いていない設定は、成果物を検査しないと見つからない**。precache のキーの不一致は、エラーも警告も出さずに1か月ほど残っていた
- **ドメインロジックを UI から切り離しておくと、後から入口を増やしやすい**。計算ページは判定ロジックを1行も書き足さずに作れた
- **アカウントを作らない同期は、割り切りを先に決める**。個人情報を取らない代わりに復旧はできない、マージはしない。決めたことを UI で正直に伝える

## おわりに

komameshi は、食事バランスガイドの考え方を借りて献立を記録するための **非公式** の個人開発ツールです。気になった方は触ってみてください。

- トップ: https://komameshi.gatowostudio.com
- 料理を選ぶだけの SV 計算: https://komameshi.gatowostudio.com/calculator/
- 献立の記録ツール（PWA）: https://komameshi.gatowostudio.com/app

<!-- 公開リポジトリなら URL を入れる -->

SV の数値や区分は、農林水産省の公開資料をもとにしています。表示はあくまで目安です。

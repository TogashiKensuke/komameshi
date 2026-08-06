# デプロイ・ホスティング手順（#7）

本番 `https://komameshi.gatowostudio.com` を Netlify（**従来無料枠**アカウント＝2025-09-04 以前作成）で公開する。
コード側の設定（`netlify.toml` / Functions / SW / 法的表記）は用意済み。以下の★はダッシュボード操作・
ドメイン所有権が必要で、**開発者（人間）の作業**。実デプロイ後に「公開前チェック」を必ず消化してから一般公開する。

## 1. Netlify サイト作成（★）
- Netlify で新規サイト → リポジトリ `TogashiKensuke/komameshi` を連携。
- ビルド設定は `netlify.toml` が持つ（`command = pnpm build` / `publish = dist` / `NODE_VERSION = 20` /
  `functions = netlify/functions`）。ダッシュボード側は空でよい。
- 出力は静的（Astro `output: static`）＋ Netlify Functions（同期コード）。SSR アダプタは不要。
- Netlify Blobs は Netlify 実行環境が自動構成（秘密鍵不要）。`.env` はコミットしない。

## 2. デプロイ（★）
- main へ push → 自動ビルド → 公開。PR には Deploy Preview が付く（自動デプロイ可否は運用方針で判断）。
- 初回はまず Netlify の仮 URL（`*.netlify.app`）で「公開前チェック」を通す。

## 3. サブドメイン / DNS / HTTPS（★）
- `gatowostudio.com` の DNS に `komameshi` の CNAME（Netlify のサイトを指す）を追加。
- Netlify のドメイン設定で `komameshi.gatowostudio.com` を割当。HTTPS（Let's Encrypt）を有効化。
- 公開後 `https://komameshi.gatowostudio.com/app` が **200 で開く**こと（後述の PWA 前提）。

## 4. 使用量アラート・巻き添え対策（★・重要）
- 帯域 / ビルド時間 / **関数呼び出し回数** の使用量アラートを設定（spec §9 / CLAUDE.md）。
- **1プロジェクトの枠超過は同一アカウントの全サイトを一時停止**する。同期(#6)は無認証の書き込み口の
  ため、バズ・悪用時のリスクが高い。必要なら本サイトを**別 Netlify アカウントへ分離**して巻き添えを断つ。

---

## 公開前チェック（一般公開の前に必ず消化）

### PWA（#5 の残・実機）
- [ ] iOS Safari で「共有 → ホーム画面に追加」→ standalone 起動・オフラインで `/app` が開く。
- [ ] Android Chrome で `beforeinstallprompt` 由来のバナー表示・追加・オフライン動作。
- [ ] `/app` が本番で **200**（`/app/` へ 301 しない）。301 する場合は navigateFallback の precache が
      redirect を掴むため、`netlify.toml` にリライトを追加して 200 配信にする。
      （ローカル preview では `/app`・`/app/` とも 200・301なしを確認：2026-07-03。本番 Netlify で要再確認。）

### 読み物・SEO（#1・2026-07-03 追加）
- [x] 読み物ページ（`/guide`・`/examples`・`/dishes`・`/side-dishes`・`/juice`・`/kitchen-tools`）＋トップ＋`/privacy` がビルド・配信される（ローカル preview で全 200）。
      **読み物を足したらこの列挙も更新すること**（`src/layouts/ArticleLayout.astro` の手順注記と対）。
      この列挙は手で同期するため必ず腐る（実際 `/side-dishes` 追加時に取りこぼした。craftsman・devil 指摘 2026-08-04）。
      `src/lib/nav.test.ts` が `READING_PAGES` の各 `href` に対応する `src/pages/*.astro` の存在を検証するので、
      **新ページの取りこぼし自体はテストが落とす**。ここは「配信の確認欄」として残す。
- [x] `public/robots.txt` と `sitemap-index.xml` が配信。sitemap は読み物＋トップ＋`/privacy` を列挙し、空シェルの `/app` を除外。
- [ ] 本番デプロイ後、canonical（`https://komameshi.gatowostudio.com/<path>/`）・OGP・JSON-LD が実 URL で正しいか確認し、Google Search Console に sitemap を登録。
- [ ] `/favicon.ico` が本番で **200**（`public/favicon.ico` をコミットし損ねると 404 のまま。build は `pnpm icons` を呼ばないので生成物のコミットが唯一の配信経路）。あわせて GSC でトップページの再クロールを依頼する。検索結果の favicon はサイト再クロール後に反映され、新規サブドメインでは数日〜数週間かかる（コード側の設定だけでは即時に出ない）。
- [ ] AdSense / Amazon アフィリの実設置は #12（CMP・近傍主文）完了後（下記「法的」参照）。

### 同期コード（#6 の残・実往復）
- [ ] `pnpm dlx netlify-cli dev`（または本番）で「発行 → 別ブラウザで取得 → 編集 → LWW（後勝ち）」を実走
      （手順は `docs/development.md`）。DELETE で削除できることも確認。
- [ ] 上記「使用量アラート＋必要ならアカウント分離」を**同期公開のハードゲート**として先に済ませる。

### 法的（#8 の残・公開前ゲート。方式は ADR-0003・追跡は #12）
- [x] `src/pages/privacy.astro` の**実運営者名・連絡先**を実値化（gatowostudio / 問い合わせ窓口。commit 4937794）。
- [x] **特商法**の要否を判定（直接販売が無いため原則不要。判定は #12 に記録）。
- [ ] AdSense を設置する P5 で **Google 認定 CMP** を導入 → **Google 純正「プライバシーとメッセージ」**を採用（ADR-0003）。
      読み物＋ツール画面（/app）の両方に適用。AdSense 有効化と同時に有効化する（未対応は EEA 配信停止）。
      - コード側の足場は用意済み: 広告枠は読み物・/app 共通の `src/components/AdSlot.astro`（slot を props で受ける・設定は
        `src/lib/ads.ts`）。**読み物（#17）** はレイアウトが loader を head に、各ページの最初のまとまり直後に in-content 枠。
        **ツール画面 /app（#15）** は `app.astro` が loader を head に、**島の外**（ツールの下・静的な「使い方」テキストの後・
        免責の上）に静的な枠を 1 つ。/app の「使い方」テキストも静的に追加済み（client:only 島は初期 HTML に本文が出ず薄いため）。
        **pub は固定・公開値のため定数直書き**、env に置くのは変動する **slot 2 種**（読み物 `PUBLIC_ADSENSE_SLOT_ARTICLE`・
        /app `PUBLIC_ADSENSE_SLOT_APP`）**のみ**。未設定の側は loader も広告枠も出ない（両者独立に on/off できる）。
      - ★殿（ダッシュボード・**この順序で**）: (1)「プライバシーとメッセージ」で European regulations message を作成・**公開**
        （＝先に CMP を用意。slot 反映が先行すると EEA で同意ゲート無し配信になり得る。CMP は Google 純正でドメイン全体に効くため
        読み物・/app 共通）、(2) 広告ユニットを**読み物用・/app 用の 2 つ**発行して slot を取得。
      - slot の本番設定は **`netlify.toml` の `[context.production.environment]`**（`PUBLIC_ADSENSE_SLOT_ARTICLE` / `PUBLIC_ADSENSE_SLOT_APP`）に
        git 管理で置き、main へ push すると Netlify の自動デプロイで本番反映される（2026-07-04 設定: article=9243017466 / app=7338873464）。
        dormant に戻すときは値を空にして再デプロイ。
      - [ ] **/app の実質性ゲート（低価値判定の回避・#15。`PUBLIC_ADSENSE_SLOT_APP` を入れる直前の必須確認）**:
            /app は client:only の空シェルで、初期 HTML にアプリ本文が出ない（h1 も島の中でハイドレート後にのみ出る）。
            現状の静的コンテンツは「使い方」3 項目（うち 2 項目は読み物への外部リンク）のみで、AdSense の低価値/doorway 判定には**弱い**。
            **pub `ca-pub-3511287061760981` は本家/ikezu/solotask と共有**のため、/app の薄コンテンツ配信が措置対象になると**共有アカウント全体**に波及する（devil FUNDAMENTAL 2026-07-03）。
            → 実質性を満たす静的コンテンツを実装済み（殿判断 2026-07-03「実質本文を足してから解禁」）:
        - [x] /app の**初期 HTML に h1 が静的（SSR）で 1 本**出る（`app.astro` の `.app-intro`。島の外）。
        - [x] /app の初期 HTML に**独自本文**（使い方＋「1つの目安」の料理例抜粋＝`core` の EXAMPLES から静的描画）。
        - [ ] それでも配信後は、本番 /app の初期 HTML（View source）に h1 と本文・料理例が出ていること、広告が本文を割らないことを実機確認。
              薄いままだと共有 pub 全体に波及するため、内容が痩せていないかは配信前に一度目視する。
      - [ ] `ads.txt`: 同一 pub のため subdomain 宣言は原則不要（ikezu ADR-0001）。ただし**親 `gatowostudio.com/ads.txt` が
            当該 pub（ca-pub-3511287061760981）を宣言済み**であることを確認（欠けると「未認証」で配信停止）。
      - [ ] **Auto ads（自動広告）を無効化し、手動 ins のみで配信する**（devil FUNDAMENTAL 2026-07-03）。Auto ads が on だと
            Google が in-content の手動配置を無視して anchor/vignette を任意挿入し、今回の配置制御（viewability・ナビ非隣接）が
            無効化される。**親アカウント側で on だと loader を出していない `/app` にも vignette が差し込まれ**「核心動線を邪魔しない」
            （殿判断 2026-07-02）に抵触するため、親 `gatowostudio.com`（本家/ikezu/solotask 共通 pub）の Auto ads 設定も確認する。
      - [ ] **正の検証**（「静かに無広告」の検知。slot 綴りミス・`PUBLIC_` 接頭辞漏れ・Netlify の deploy context 取り違えは
            すべて無音で無広告に落ちる）: 本番の読み物ページを View source し `data-ad-slot` が実値で入り、広告が実際に配信されること。
      - [ ] **（ダッシュボードを触るたび再確認）** EEA で同意前は（パーソナライズ）広告が出ないこと。CMP は後から無効化・
            誤設定され得るがコード側にシグナルは出ないため、一度きりにしない。確認手段（EEA 外＝日本から）: AdSense「プライバシーと
            メッセージ」のプレビュー、または Chrome DevTools > Sensors の地域オーバーライドで EEA を擬似し同意ゲート発火を見る。
      - [ ] 自作の初回バナー `DisclaimerNotice` と Google の同意モーダルが**重ならない**こと・広告枠が本文を割らないことを実機確認。
      - スコープ注記: 読み物は #17、/app は #15 の担当だが、**両者ともコードの loader/枠は配線済み**（loader は読み物=ArticleLayout・
        /app=app.astro がそれぞれ head に出す）。CMP は Google 純正でドメイン全体に効くため 1 度の公開で両方に適用される。
        残りの #15 要件（/app の「使い方」テキストによる実質性）は上のチェック項目のとおり、/app 配信を有効化する前に満たす。
- [ ] Amazon アフィリンクを載せる P5 ページで、規約の指定文言をリンク近傍に主文で置く＋ステマ規制の PR 明示（文言は ADR-0003・#1/P5）。
- [x] 出典の外部リンク（`src/lib/links.ts` の `MAFF_BALANCE_GUIDE_URL`）の生存確認（2026-07-03 WebFetch で 200・公式ページ在存を確認）。MAFF は URL 再編歴があり、切れると出典の信頼性が落ちる。
- [ ] `src/lib/links.ts` の残り3本（`MAFF_SV_TABLE_URL` / `MAFF_SV_CRITERIA_URL` / `MAFF_TERMS_URL`）の生存確認。
      とくに `MAFF_SV_TABLE_URL` は **ADR-0005 の「出典明示」と「再現性（PDF から再抽出できる）」を単独で支えている**ため、
      切れると条件2つが同時に空文になる。切れた場合は ADR-0005 に退避先（PDF のローカル保管所在）を記録する。

### 計測 GA4（2026-08-03 追加・**loader 未実装**／有効化は未）
> **重要**: 現時点で実装されているのは「クリックを dataLayer へ積む側」だけで、**gtag.js の loader は
> リポジトリに存在しない**。`PUBLIC_GA4_MEASUREMENT_ID` をセットしても**計測は 0 件のまま**なので、
> env セットだけで済ませないこと。`src/lib/affiliate.ts` の `analyticsEnabled` が false のあいだは
> dataLayer にも積まないので、順序を守れば同意前のクリックが溜まることはない。

- [ ] **gtag.js の loader を実装する**（`ArticleLayout.astro` の AdSense loader と同型に、
      `analyticsEnabled` で出し分け）。あわせて Consent Mode の default denied を配線する。
      **これを飛ばすと以降のチェックが全部素通りする。**
- [ ] GA4 プロパティ作成・測定 ID 発行（殿ダッシュボード）。
- [ ] **先に** `src/pages/privacy.astro` へアクセス解析（GA4・Cookie・オプトアウト手段）の記載を追加する。
      現状のプラポリは AdSense の Cookie にしか触れていない。記載前に計測を始めない。
- [ ] Consent Mode と Google 純正 CMP の関係を確認（同意前に解析タグが発火しないこと）。ADR-0003 は
      AdSense を前提に書かれており GA4 の項が無いので、確認結果を ADR-0003 に追記する。
- [ ] 自 IP を GA4 から除外。
- [ ] env セット後、本番で `affiliate_click` が実際に届くことを確認。

### アフィリエイトの実設置（#16 と同時。コード側の足場は済み）
`AffiliateLink.astro` / `AffiliateNotice.astro` は 2026-08-04 に `/side-dishes`・`/kitchen-tools` へ実設置済み
（A8・レントラックスの9本）。配信物に対する不変条件は `scripts/check-affiliate.mjs` が `pnpm build` の
最後に検査する（開示表記の実配信・placement とルートの一致・rel・「向かない条件」の同数・計測リスナの単一性・
プラポリの ASP 開示）。**ソース上のテストでは届かない**ため、この経路の検証はビルドに委ねている。
- [ ] 初マウント後、生成 HTML で `rel="sponsored nofollow noopener"` が全アフィリンクに付いていることを確認。
- [ ] 実機でクリック計測（`affiliate_click`）が発火することを確認（ミドルクリック＝別タブ含む）。
- [ ] 開示表記: ページ冒頭に `<AffiliateNotice />`、Amazon 商品リンクの節に `<AffiliateNotice variant="amazon" />`。
      Amazon の規約指定主文も `AffiliateNotice` の `variant="amazon"` で出す
      （専用の `AmazonNotice.astro` は開示が二重に出る事故を避けるため 2026-08-04 に削除済み）。
- [ ] **`AdSlot` と `AffiliateLink` を同じ `<section>` に置かない**（殿判断 2026-08-04・このルールの正本）。
      `src/lib/page-rules.test.ts` が全ページを走査して自動で落とすので、人の注意力に預けない。
      あわせて `AffiliateLink` を使うページは `AffiliateNotice`（PR 表記）をページ冒頭に置く（同テストで担保）。
      **ルールが 2 度変わっているので経緯を残す**:
      1. 当初「**購買意図のあるページ**で同居させない」→ 購買意図はページの構成比で測れず（「7 項目のうち
         商用は 1 つだから薄い」は無限に希釈でき、どんな商用ページも通る）、裁量が入って事後監査もできない
      2. 次に「アフィリを 1 本でも含む**ページ全体**で `AdSlot` 禁止」→ 機械判定はできるようになったが、
         AdSense が実際に禁じているのは「広告と本文/リンクの誤認を招く配置」であってアフィリとの同居自体では
         なく、**最も流入が見込める読み物の広告収益を丸ごと捨てる**代償が大きすぎた（`CLAUDE.md` の収益設計は
         「収益の主軸は読み物ページ」）
      3. 現行「同一 `<section>` 内で同居させない」→ 機械判定でき、裁量が入らず、誤認防止という規約の目的に
         直接対応し、収益も残る（devil 指摘 2026-08-04）
      なお `AdSlot` を手段リストや商品比較の**途中**には置かないこと（節の切れ目に置く）。ここは自動判定していない。
- [ ] **Amazon トラッキング ID の命名規則をリンク投入前に決める**。GA4 が記録するのは「クリック」だけで
      売上ではないため、導線別の成果を見るには ASP 側の ID を導線ごとに分けるしかない。`AffiliateLink` の
      `affiliatePlacement()` が組み立てる placement（`<ページのslug>:<案件のslug>`）と 1 対 1 に対応させる。
      後から気づくと全リンクの URL を書き直すことになる。現状 A8・レントラックスの9本は導線別 ID を
      分けていない（同じ案件を2ページ目に置く前に決めること）。

## 収益化の前提（P5・#1 で実施）
- AdSense: 親ドメイン `gatowostudio.com` の承認を継承（個別審査不要・同一パブリッシャーコード）。
  読み物ページを充実させ低価値判定を避ける。ツール画面にも控えめに広告を置く（核心動線を邪魔しない範囲で・殿判断 2026-07-02）。

## 参照
- `netlify.toml` / `netlify/functions/sync.mts` / `docs/development.md` / `docs/spec.md` §7・§8・§9・§10

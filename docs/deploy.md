# デプロイ・ホスティング手順（#7）

本番 `https://komameshi.gatowostudio.com` を Netlify（**従来無料枠**アカウント＝2025-09-04 以前作成）で公開する。
コード側の設定（`netlify.toml` / Functions / SW / 法的表記）は用意済み。以下の★はダッシュボード操作・
ドメイン所有権が必要で、**開発者（人間）の作業**。実デプロイ後に「公開前チェック」を必ず消化してから一般公開する。

## 1. Netlify サイト作成（★）
- Netlify で新規サイト → リポジトリ `TogashiKensuke/komameshi` を連携。
- ビルド設定は `netlify.toml` が持つ（`command = pnpm build` / `publish = dist` / `NODE_VERSION` /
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
- [ ] 読み物以外の追加ページ（#29 SV計算 `/calculator`・#34 運営者情報 `/about`）が本番で 200 で開き、sitemap に載る。
      `/calculator` は計算機（React island）が SSR された状態で初期 HTML に料理の選択肢が出ること（View source）、
      ヘッダには出さずトップと記事末尾「ほかのページ」から辿れることを確認する（ヘッダ追加は #28・#21 の結論待ち）。
- [ ] OGP 画像（#32・`public/og/`）: 本番で X・LINE にトップ・記事・`/calculator` の URL を貼り、ページごとの画像付きカードが出る。
      画像は `pnpm og` で開発機が生成してコミットしたもの。見出しを変えたら作り直す（`src/lib/og.test.ts` が落とす）。
- [ ] 構造化データ（#40）: 記事と `/calculator` のパンくず（BreadcrumbList）、トップの WebSite を、本番 URL で
      リッチリザルト テストにかけてエラーが無いこと。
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
- [x] AdSense を設置する P5 で **Google 認定 CMP** を導入 → **Google 純正「プライバシーとメッセージ」**を採用（ADR-0003）。
      （下の★殿 (1)(2) は完了: 「欧州の規制」メッセージを作成・公開済み／広告ユニット2つ発行・slot 設定 2026-07-04）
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
      - [x] `ads.txt`: 同一 pub のため subdomain 宣言は原則不要（ikezu ADR-0001）。親
            `gatowostudio.com/ads.txt` に当該 pub の宣言があることを確認済み（殿確認 2026-08-06）:
            `google.com, pub-3511287061760981, DIRECT, f08c47fec0942fa0`。
            欠けると「未認証」で配信停止になるので、親ドメイン側を触ったときは再確認する。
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
        /app=app.astro がそれぞれ head に出す）。CMP のメッセージはダッシュボードで1度公開すれば足りるが、
        **配信されるのは AdSense タグが載っているページだけ**で、loader の無い `/` と `/privacy` には出ない
        （2026-08-07 実測。「ドメイン全体に効く」と書いていたのは誤り）。この2ページを対象外とすることは
        #26 で判断済み（EEA 流入の期待値がほぼゼロ・denied でも Cookie 無し ping は届く・広告タグの露出を
        広げる代償が見合わない）。
        残りの #15 要件（/app の「使い方」テキストによる実質性）は上のチェック項目のとおり、/app 配信を有効化する前に満たす。
- [ ] Amazon アフィリンクを載せる P5 ページで、規約の指定文言をリンク近傍に主文で置く＋ステマ規制の PR 明示（文言は ADR-0003・#1/P5）。
- [x] 出典の外部リンク（`src/lib/links.ts` の `MAFF_BALANCE_GUIDE_URL`）の生存確認（2026-07-03 WebFetch で 200・公式ページ在存を確認）。MAFF は URL 再編歴があり、切れると出典の信頼性が落ちる。
- [ ] `src/lib/links.ts` の残り3本（`MAFF_SV_TABLE_URL` / `MAFF_SV_CRITERIA_URL` / `MAFF_TERMS_URL`）の生存確認。
      とくに `MAFF_SV_TABLE_URL` は **ADR-0005 の「出典明示」と「再現性（PDF から再抽出できる）」を単独で支えている**ため、
      切れると条件2つが同時に空文になる。切れた場合は ADR-0005 に退避先（PDF のローカル保管所在）を記録する。

### 計測 GA4（2026-08-03 追加 / 2026-08-07 設定・#24）
> **状態**: コード側は #20（2026-08-06）で実装済み。ダッシュボード作業と測定 ID の設定は 2026-08-07 に完了。
> **計測が実際に始まるのは main へ push して Netlify が本番デプロイした時点**で、それ以降が実データ。
>
> 運用ルール: AdSense を dormant（slot を空）に戻すなら、**GA4 の env も同時に空にする**
> （ADR-0003「壊れる条件」2）。配信物の機械検査は `scripts/check-dist.mjs` が持ち、
> **守備範囲と既知の穴もそのスクリプトのコメントが正本**（ここに再掲しない）。

- [x] **コード側は実装済み**（#20・2026-08-06）: loader（`BaseLayout.astro`）／ Consent Mode
      （`analytics_storage` のみ・EU27＋IS/LI/NO＋英国・スイスは denied）／ `/privacy` の記載／ `.env.example`。
      **配置と地域の決定理由・広告 signal に触れない理由は ADR-0003 の追記節が正本**（ここに再掲しない）。
- [x] GA4 プロパティ作成・測定 ID 発行（★殿ダッシュボード・2026-08-07）。値は AdSense slot と同じく
      `netlify.toml` の `[context.production.environment]` が正本（上の「法的」節の slot 項と同じ扱い）。
- [x] 純正 CMP の対象地域を確認（2026-08-07）。「欧州の規制」メッセージが公開済みで、対象は
      EEA・英国・スイス＝`CONSENT_DENIED_REGIONS` と一致。全世界表示に変えるなら
      `CONSENT_DENIED_REGIONS` の設計ごと見直しが要る（ADR-0003）。ただし登録先は
      **親ドメイン `gatowostudio.com`**。サブドメインに配信されるかは Google のヘルプに明記が無く、
      効いているかは下の EEA 実機確認でしか判定できない。
- [x] `affiliate_click` のパラメータをカスタムディメンション（イベントスコープ）に登録
      （★殿ダッシュボード・2026-08-07）。対象は `src/lib/affiliate.ts` の `AffiliateClickParams` の各キーで、
      **キーの正本はコード側**（ここに写すと増やしたとき腐る）。GA4 は**登録前のデータを遡って埋めない**ので、
      デプロイより前に登録しておくこと。抜けるとイベントは届くのにレポートで導線別に分解できず、
      「ASP トラッキング ID」節の突き合わせの片側が欠ける（ASP 側の成果レポートは独立して残る）。
- ~~自 IP を GA4 から除外~~ → **見送り**（殿判断 2026-08-07）。流入が立つまでは自分のアクセスが支配的で、
      除外しても意味のある数字にならないため。**遡及除外はできない**ので、設定した時点で「この日以降が
      実データ」と割り切る。手順は GA4 ヘルプ（内部トラフィックの定義とデータフィルタの2段で、片方だけでは
      効かない）。
- [ ] 本番デプロイ後、`affiliate_click` が実際に届くことを確認（ミドルクリック＝別タブ含む）。
- [ ] 本番デプロイ後、ツールの操作イベント（`src/lib/tool-events.ts` の `ToolEventName`・#70）が4つとも届くことを確認。
      パラメータは無いので、カスタムディメンションの登録は要らない。
- [ ] EEA からのアクセスで、**同意バナーが実際に出ること**と、同意前に解析 Cookie が保存されないことを
      実機で確認（VPN 等。`_ga` の有無で判定できる）。バナーが出なければ親ドメインの CMP がサブドメインに
      配信されていないということで、EEA は永久に denied（＝EEA のデータが取れない）。開示文
      「同意が得られるまで使用しない」は真のままなので法令違反側には倒れないが、ADR-0003「壊れる条件」2 と
      同じ状態なので #26 で対応を決める。

数字を読むときの注意（機械検査に載らない運用側の事実）:
- **Netlify UI に同名 env があると Deploy Preview にも配られる。** context 未スコープの UI 変数は
  `netlify.toml` の production 定義では打ち消せず、プレビューの流量が本番プロパティに混入する。
- **デプロイのたびに `/` と `/app` の `page_view` が二重に立つ。** この2つは precache 対象で、SW は
  `skipWaiting` + `clientsClaim`、更新検知で自動リロードする。既存クライアントは旧 HTML が1発撃った
  直後にリロードされ、新 HTML がもう1発撃つ。自 IP 除外を見送っているぶん初期はこれも混ざる。
- **ツールの操作イベントは、件数ではなくイベント別の総ユーザー数で見る。** `entry_add` は1品ごとに立ち、
  自 IP 除外を見送っているので、件数は運営者自身の記録が大半になりうる。`entry_add` が少なくても
  使われていないとは限らない（カレンダーのコピーや特売の取り込みで記録する人は数に出ない）。
  オフラインで使って閉じた分も届かない。
- 測定 ID が**どのプロパティのものか**は検査できない（他サイトの ID を貼っても全部緑）。CMP の対象地域や
  カスタムディメンションの登録状態など、ダッシュボード側の状態も同様に検査の外側。

### アフィリエイトの実設置（#16 と同時。コード側の足場は済み）
`AffiliateLink.astro` / `AffiliateNotice.astro` は 2026-08-04 に `/side-dishes`・`/kitchen-tools` へ実設置済み
（A8・レントラックスの9本）。配信物に対する不変条件は `scripts/check-dist.mjs` が `pnpm build` の
最後に検査する（開示表記の実配信・placement とルートの一致・rel・「向かない条件」の同数・計測リスナの単一性・
プラポリの ASP 開示）。**ソース上のテストでは届かない**ため、この経路の検証はビルドに委ねている。
- [ ] 初マウント後、生成 HTML で `rel="sponsored nofollow noopener"` が全アフィリンクに付いていることを確認。
- 実機でのクリック計測（`affiliate_click`）の発火確認は上の「計測 GA4」節が持つ（同じ確認を2箇所でチェックしない）。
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
### ASP トラッキング ID（導線別の成果計測）

GA4 が記録するのは「クリック」だけで**売上ではない**。どの記事が稼いだかを知るには ASP 側の ID を
導線ごとに分けるしかなく、後から気づくと全リンクの URL を書き直すことになる。

**命名規則（2026-08-06 決定）**: GA4 の placement と**同じ意味の鍵**を ASP にも渡す。
`affiliatePlacement()` の `<ページのslug>:<案件のslug>` を camelCase に畳んだものを使う
（`side-dishes:kit-oisix` ⇔ `sideDishesKitOisix`）。変換は `lib/affiliate` の `aspTrackingId()` が正本で、
A8 の制約（**半角英数字のみ・50byte**）を外れる値はビルドで落とす。
これで「クリック（GA4）」と「成果（ASP）」を同じ粒度で突き合わせられる。

- [x] **A8（6本）**: リンク URL に `id1` を付与済み。管理画面の「パラメータ計測レポート」で
      導線別に見える。付け忘れ・別ページの値の焼き込みは `scripts/check-dist.mjs` が落とす。
      ※ A8 のパラメータ計測は **Amazon・楽天のプログラムは非対応**（公式ヘルプ）。
- [ ] **レントラックス（3本）★殿**: 媒体向けのパラメータ仕様が**公開されていない**（クローズド ASP で
      ヘルプがログイン必須）。推測でパラメータを足すとリンクを壊すか成果が消えるため、素材のまま出している。
      管理画面で次のどちらが使えるかを確認してほしい:
      (a) リンク URL に付けられる任意パラメータ枠があるか（A8 の id1 相当）
      (b) 無ければ、**掲載場所ごとに別リンクを発行**できるか（サイト/枠の登録単位を分ける）
      どちらか分かれば `affiliateHref()` に1分岐足すだけで揃う。
- [ ] **Amazon（#16）**: アソシエイトのトラッキング ID（`xxxx-22`）を導線ごとに発行し、同じ規則で対応させる。
      Amazon は URL パラメータではなく**トラッキング ID 自体を分ける**方式なので、ID の発行が先。

## 収益化の前提（P5・#1 で実施）
- AdSense: 親ドメイン `gatowostudio.com` の承認を継承（個別審査不要・同一パブリッシャーコード）。
  読み物ページを充実させ低価値判定を避ける。ツール画面にも控えめに広告を置く（核心動線を邪魔しない範囲で・殿判断 2026-07-02）。

## 参照
- `netlify.toml` / `netlify/functions/sync.mts` / `docs/development.md` / `docs/spec.md` §7・§8・§9・§10

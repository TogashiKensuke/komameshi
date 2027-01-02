// ビルド出力（dist/）に対して、配信物の不変条件を検査する。
// 対象はアフィリエイト表示（開示・rel・計測属性）と、アクセス解析（開示と実態の一致・同意の順序）、
// 早見表の絞り込み（#39）、副菜の記事の乾物の量（#80）、「基本形」と副菜の必要量の説明（#79・#83）、
// 料理別ページの題と導入文（#94）。
// `pnpm build` の最後に走る（失敗するとビルドが失敗する）。
//
// なぜソース上のテストでなくビルド出力なのか: `src/lib/*.test.ts` は .astro を**文字列として**しか
// 読めないため、次のような変異が緑で通ってしまう（reviewer が変異注入で実証 2026-08-04）:
// - `<!-- <AffiliateNotice /> -->` でコメントアウト → 開示表記が消えるのにテストは緑
// - `Object.values(...).slice(0, 0)` で案件配列を空に → リンクが消えるのに識別子は書かれたままなので緑
// - プラポリの列挙を手書き <li> に戻す → import 行が残るのでシンボル検査は緑
// - `page={PAGES.kitchen.href}` を別ページに渡す → placement が別ページ名で焼かれるのに緑
// ここでは**実際に配信される HTML とそこから読み込まれるスクリプト**を数えるので、上記が全て落ちる。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadedScripts } from './page-scripts.mjs';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const problems = [];
const fail = (message) => problems.push(message);

/** dist 配下の全 index.html を { route, html } で返す（route はトップが '/'）。 */
function pages() {
  const found = [];
  // route は配信される実 URL に合わせる（先頭スラッシュ付き・トップは '/'）。
  const walk = (dir, route) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full, `${route}${entry.name}/`);
      else if (entry.name === 'index.html')
        found.push({ route, html: fs.readFileSync(full, 'utf8') });
    }
  };
  walk(DIST, '/');
  return found;
}

const all = pages();
if (all.length === 0) {
  console.error('check-dist: dist に index.html が無い（astro build より後に実行すること）');
  process.exit(1);
}
if (!all.some((page) => page.route === '/')) {
  console.error('check-dist: トップの index.html を拾えていない（走査パスの誤り）');
  process.exit(1);
}

const readDistScript = (sitePath) => fs.readFileSync(path.join(DIST, sitePath), 'utf8');
const matchAll = (html, re) => [...html.matchAll(re)].map((m) => m[1]);

let totalLinks = 0;
// === ここから: 配信された各ページに対して走る検査 ===
for (const { route, html } of all) {
  const placements = matchAll(html, /data-affiliate-placement="([^"]+)"/g);
  const programs = matchAll(html, /data-affiliate-program="([^"]+)"/g);
  totalLinks += placements.length;
  if (placements.length === 0) continue;

  // 開示表記（ステマ規制）。リンクがあるページには必ず出ていること。
  if (!html.includes('アフィリエイトリンク')) {
    fail(`${route}: アフィリリンクが ${placements.length} 本あるのに PR 表記が配信されていない`);
  }

  // placement の接頭辞が、実際に配信されているルートと一致すること。
  // 呼び出し側が page を手渡しするので、コピペで別ページの名前が焼き込まれても型では落ちない。
  const expected = route.replace(/^\/|\/$/g, '') || 'home';
  for (const placement of placements) {
    const prefix = placement.split(':')[0];
    if (prefix !== expected) {
      fail(`${route}: placement "${placement}" の接頭辞が実ルート "${expected}" と違う`);
    }
  }

  // リンク1本につき program 属性が1つ（計測対象の定義そのもの）。
  if (programs.length !== placements.length) {
    fail(`${route}: program 属性 ${programs.length} 件 / placement ${placements.length} 件で不一致`);
  }

  // 全リンクが https で rel を持つこと。**件数を placement と突き合わせる**——
  // class 名や属性順が変わるとマッチが 0 件になり、検査が黙って消えるため（reviewer 指摘 2026-08-06）。
  const hrefs = matchAll(html, /class="affiliate-link"[^>]*href="([^"]+)"/g);
  if (hrefs.length !== placements.length) {
    fail(`${route}: href を拾えたのが ${hrefs.length} 本 / リンク ${placements.length} 本（検査が空振り）`);
  }
  for (const href of hrefs) {
    if (!href.startsWith('https://')) fail(`${route}: アフィリリンクが https でない（${href}）`);
  }
  const rels = matchAll(html, /class="affiliate-link"[^>]*rel="([^"]+)"/g);
  if (rels.length !== placements.length) {
    fail(`${route}: rel を拾えたのが ${rels.length} 本 / リンク ${placements.length} 本（検査が空振り）`);
  }
  for (const rel of rels) {
    if (!rel.includes('sponsored') || !rel.includes('nofollow')) {
      fail(`${route}: rel に sponsored/nofollow が無い（${rel}）`);
    }
  }

  // A8 のリンクには ASP 側のトラッキング ID（id1）が載っていること。これが欠けると
  // 「どの記事から売れたか」が ASP レポートで分からなくなる——**成果は出るので静かに失われる**。
  // 値は GA4 の placement と対（`side-dishes:kit-oisix` ⇔ `sideDishesKitOisix`）なので、
  // placement 側から期待値を組み立てて突き合わせる（lib/affiliate の aspTrackingId と同じ変換）。
  const a8Links = matchAll(html, /class="affiliate-link"[^>]*href="(https:\/\/px\.a8\.net[^"]*)"/g);
  for (const link of a8Links) {
    const id1 = /[?&]id1=([^&"]+)/.exec(link)?.[1];
    if (!id1) {
      fail(`${route}: A8 のリンクに id1 が無い（成果を導線別に割れない）: ${link}`);
      continue;
    }
    const expectedIds = placements.map((placement) =>
      placement
        .split(/[:-]/)
        .filter(Boolean)
        .map((part, index) => (index === 0 ? part : part[0].toUpperCase() + part.slice(1)))
        .join(''),
    );
    if (!expectedIds.includes(id1)) {
      fail(`${route}: id1="${id1}" が placement のどれとも対応しない（${expectedIds.join(', ')}）`);
    }
  }

  // 「向かない条件」がリンクと同数出ていること（欠点の有無をリンクの有無と無相関に保つ）。
  const notFor = (html.match(/向かないのは：/g) ?? []).length;
  if (notFor !== placements.length) {
    fail(`${route}: 「向かないのは：」が ${notFor} 件 / リンク ${placements.length} 本で不一致`);
  }

  // 計測の委譲リスナがページに1組だけ（2本出ると全クリックが2倍に計上される）。
  // Astro は、計測モジュールを他と共用しているスクリプトを HTML に埋め込まず外部ファイルに出す（#70）。
  // そのため、このページが読み込むファイルも数える。委譲リスナはページ全体に張るので、ファイル側は
  // ページ全体への登録だけを数える（ボタンなど個別の要素に張る、別用途のリスナと区別するため）。
  // HTML 側は従来どおり、登録先を問わず数える（狭めると検査が緩む）。
  const inlineListeners = html.match(/addEventListener\("click"/g) ?? [];
  const loadedListeners = loadedScripts(html, readDistScript).flatMap(
    (source) => source.match(/\b(?:document|window|body)\.addEventListener\("click"/g) ?? [],
  );
  const listeners = inlineListeners.length + loadedListeners.length;
  if (listeners !== 1) {
    fail(`${route}: クリック計測リスナの登録が ${listeners} 箇所（1箇所であること）`);
  }
}

if (totalLinks === 0) {
  fail('アフィリリンクが1本も配信されていない（案件データはあるのにページから消えている可能性）');
}

// === ここから: サイト全体に対して走る検査 ===

// アクセス解析（#20）の在否を測る目印。**生成側（src/lib/analytics.ts）の出力と対になる契約文字列**で、
// 向こうの綴りを1文字変えると検査が黙って空振りする。対であることが分かるよう名前を付けて集める。
const GA_LOADER_MARK = 'googletagmanager.com/gtag/js';
const GA_CONSENT_MARK = "gtag('consent','default'";
const GA_DISCLOSURE_MARK = 'tools.google.com/dlpage/gaoptout';
const gaPages = all.filter((page) => page.html.includes(GA_LOADER_MARK));
const measuring = gaPages.length > 0;

// プライバシーポリシーが、実際に使っている ASP を**配信される本文で**開示していること。
const privacy = all.find((page) => page.route === '/privacy/');
if (!privacy) fail('/privacy/ が配信されていない');
else {
  const source = fs.readFileSync(new URL('../src/lib/affiliate-programs.ts', import.meta.url), 'utf8');
  const merchants = [...source.matchAll(/^\s{2}(\w+): '([^']+)',$/gm)]
    .filter(([, key]) => key === 'a8' || key === 'rentracks')
    .map(([, , label]) => label);
  if (merchants.length === 0) fail('MERCHANT_LABELS を読み取れなかった（形式が変わった可能性）');
  for (const label of merchants) {
    if (!privacy.html.includes(label)) {
      fail(`/privacy/: ASP「${label}」が開示本文に出ていない`);
    }
  }
  // 掲載していないプログラムを開示しない（文字列そのもので検査する。変数名の grep では
  // 素の文章で書き足した場合に素通りする。reviewer 実証 2026-08-04）。
  if (!source.includes("advertiser: 'amazon'") && privacy.html.includes('Amazonアソシエイト')) {
    fail('/privacy/: Amazon リンクが1本も無いのに Amazon の参加表明が出ている');
  }

  // アクセス解析（#20）の開示と実態の一致を、**両方向**で検査する。
  // どちらも env で出し分かるので、ソースの目視では担保できない（ビルド出力でしか分からない）。
  // 計測しているのに開示が無い状態は、日本の外部送信規律・EEA の同意要件の両方に触れる。
  // 開示の在否は散文ではなく**オプトアウト URL** で判定する。文言の推敲で緑/赤が変わると、
  // 検査が「文章を消していないこと」ではなく「特定の言い回しを保つこと」を強制してしまう。
  const disclosed = privacy.html.includes(GA_DISCLOSURE_MARK);
  if (measuring && !disclosed) {
    fail('/privacy/: GA4 を読み込んでいるのにアクセス解析の開示が本文に出ていない');
  }
  if (!measuring && disclosed) {
    fail('/privacy/: GA4 を読み込んでいないのにアクセス解析の開示が出ている');
  }
}

// **GA4 だけが有効で AdSense が無い状態**を落とす（殿判断 2026-08-06・ADR-0003「壊れる条件」2）。
// 純正 CMP は AdSense タグ経由で配信されるので、AdSense を dormant（slot を空）にすると CMP も消える。
// GA4 は別 env なので動き続け、EEA では**同意する手段が無いまま denied** のままになる。
// /privacy の「同意管理ツールでの同意が得られるまで」という記述とも食い違う。
//
// 意図的に「広告なしで解析だけ」をやるなら、この検査を外す判断を明示的にすること。
//
// **判定はサイト全体の some() で、ページ単位では見ていない**（2026-08-07 実測・#26）。次は緑で通る:
// 1. `/` と `/privacy` は GA4 だけが載る。AdSense loader は ArticleLayout と pages/app.astro が
//    slot 判定つきで出すので、BaseLayout 直下のこの2ページには無い。EEA では他ページで同意済みでも
//    consent の update を呼ぶ主体が居ないため denied 固定になる。
// 2. slot を片側だけ空にすると、残った側に loader が1つでもあれば真になる。_ARTICLE を空にした場合は
//    9ページ中8ページが CMP 無しの GA4 になるが、この検査は通る。
// per-page 検査（measuring なページには CMP 供給元があること）へ変えるかは #26 で判断する。
const ADS_LOADER_MARK = 'adsbygoogle.js';
if (measuring && !all.some((page) => page.html.includes(ADS_LOADER_MARK))) {
  fail(
    'GA4 を配信しているのに AdSense loader がどのページにも無い（純正 CMP の供給元が消えている）。' +
      'PUBLIC_GA4_MEASUREMENT_ID は PUBLIC_ADSENSE_SLOT_* と同じ環境に置くこと',
  );
}

// 同意の既定値は gtag.js より前に積まれていなければ意味がない（後から積んでも既に送信済み）。
// **/privacy の有無とは無関係な検査なので else の外に出してある**（ネストに入れると /privacy が
// 配信されなくなった瞬間に黙って走らなくなる。craftsman 指摘 2026-08-06）。
// 該当する全ページを回す（先頭1ページだけ見ると、別経路で loader が入ったページを見逃す）。
for (const page of gaPages) {
  const consentAt = page.html.indexOf(GA_CONSENT_MARK);
  const loaderAt = page.html.indexOf(GA_LOADER_MARK);
  if (consentAt < 0) {
    fail(`${page.route}: Consent Mode の既定値が出力されていない`);
  } else if (consentAt > loaderAt) {
    fail(`${page.route}: Consent Mode の既定値が gtag.js の loader より後に出ている`);
  }
}

// 早見表（/dishes/）の外食・中食の絞り込み（#39）。CSS だけで動くので、規則が消えても見た目では気づけない。
// 下の目印は pages/dishes.astro の出力と対になる契約文字列。
const EATING_OUT_ROW_MARK = /class="dish-row is-eating-out"/g;
const EATING_OUT_INPUT_MARK = 'id="eating-out-only"';
const EATING_OUT_RULE_MARK =
  /#dish-table[^{}]*:has\(\.dish-filter-input[^{}]*:checked\)[^{}]*\.dish-row[^{}]*:not\(\.is-eating-out\)[^{}]*\{display:none\}/;
const dishesPage = all.find((page) => page.route === '/dishes/');
if (!dishesPage) fail('/dishes/ が配信されていない');
else {
  const marked = JSON.parse(
    fs.readFileSync(new URL('../src/data/eating-out-dishes.json', import.meta.url), 'utf8'),
  );
  const rows = (dishesPage.html.match(EATING_OUT_ROW_MARK) ?? []).length;
  if (rows !== marked.length) {
    fail(`/dishes/: 外食・中食の目印が付いた行が ${rows} 件 / データ ${marked.length} 件で不一致`);
  }
  if (!dishesPage.html.includes(EATING_OUT_INPUT_MARK)) {
    fail('/dishes/: 外食・中食の絞り込みの切り替えが出ていない');
  }
  // CSS は HTML に埋め込まれることも、外部ファイルになることもある。
  const stylesheets = matchAll(dishesPage.html, /href="(\/[^"]+\.css)"/g).map((href) =>
    fs.readFileSync(path.join(DIST, href), 'utf8'),
  );
  if (![dishesPage.html, ...stylesheets].some((css) => EATING_OUT_RULE_MARK.test(css))) {
    fail('/dishes/: 外食・中食の絞り込みの CSS 規則が配信されていない');
  }
}

// 副菜の記事（/side-dishes/）の「乾物を戻す」（#80）。増え方は乾物ごとに違うのに、1つの倍率と量でまとめていた。
// 言い回しは縛らず、項目の中の数字だけを見る: 乾物ごとの量があり、それ以外の量（g）が無いこと。倍率は正しい値でも書かず、量で案内する。
// 量の期待値は src/core/dried-foods.test.ts と同じ。
const DRIED_FOOD_GRAMS = { 切り干し大根: 13, 素干しのわかめ: 12, カットわかめ: 6, きくらげ: 7 };
const SERVING_GRAMS = 70;
const sideDishesPage = all.find((page) => page.route === '/side-dishes/');
const driedFoodCard = /乾物を戻す<\/dt>([\s\S]*?)<\/dd>/.exec(sideDishesPage?.html ?? '')?.[1];
if (!driedFoodCard) fail('/side-dishes/: 「乾物を戻す」の項目を拾えない');
else {
  for (const [name, grams] of Object.entries(DRIED_FOOD_GRAMS)) {
    if (!new RegExp(`${name}[^、。]*約${grams}g`).test(driedFoodCard)) {
      fail(`/side-dishes/: 乾物の量が出ていない（${name} 約${grams}g）`);
    }
  }
  // 種類だけでなく回数も見る（正しい4つを残したまま「どれも12g」と足した文を落とす）。
  const sorted = (grams) => grams.map(Number).sort((a, b) => a - b).join(', ');
  const shown = sorted(matchAll(driedFoodCard, /(\d[\d.]*)\s*g/g));
  const expected = sorted([SERVING_GRAMS, ...Object.values(DRIED_FOOD_GRAMS)]);
  if (shown !== expected) {
    fail(`/side-dishes/: 乾物の項目の量（g）が想定と違う（配信 ${shown} / 想定 ${expected}）`);
  }
  if (driedFoodCard.includes('倍')) fail('/side-dishes/: 乾物の項目に倍率の表記がある（乾物ごとの g で案内する）');
  if (!driedFoodCard.includes('href="https://www.mext.go.jp/')) {
    fail('/side-dishes/: 乾物の量の出典リンクが出ていない');
  }
}

// 「基本形」が誰の目安かの説明（#79）。活動量がふつう以上でも18〜69歳の男性は「多め」なので、
// 「基本形」の値を載せるページでは活動量だけで対象者を語らず、自分の目安が分かる1週間シートへ送る。
// 見るのは本文だけ（meta の説明文と JSON-LD は対象外）。
const WEEKLY_SHEET_LINK_MARK = 'href="/weekly-sheet/"';
const textOf = (html) => html.replace(/<(script|style)\b[\s\S]*?<\/\1>|<[^>]+>|\s+/g, '');
const dishDetailPages = all.filter((page) => /^\/dishes\/[^/]+\/$/.test(page.route));
if (dishDetailPages.length === 0) fail('料理別ページを1枚も拾えていない（「基本形」の説明の検査が空振り）');
for (const { route, html } of [...dishDetailPages, ...(sideDishesPage ? [sideDishesPage] : [])]) {
  if (/活動量[^。]{0,10}(ふつう|普通)/.test(textOf(html))) {
    fail(`${route}: 「基本形」の対象者を活動量で説明している（性別・年齢でも変わるので、本文では説明せず1週間シートへ案内する。#79）`);
  }
  if (!html.includes(WEEKLY_SHEET_LINK_MARK)) fail(`${route}: 1週間シートへのリンクが無い`);
}
// 料理別ページの題・見出し・説明文・導入文（#94）。言い回しと数の正しさは src/lib/labels.test.ts が確かめるので、
// ここでは区分の問いと内訳が4か所に配信されていることだけを見る。
const CATEGORY_QUESTION = /(主食|主菜|副菜)？/;
const SV_BREAKDOWN = /(主食|主菜|副菜)\d+つ/;
for (const { route, html } of dishDetailPages) {
  for (const [place, element, expected] of [
    ['題', /<title>([^<]*)<\/title>/, CATEGORY_QUESTION],
    ['見出し', /<h1[^>]*>([^<]*)<\/h1>/, CATEGORY_QUESTION],
    ['説明文', /<meta name="description" content="([^"]*)"/, SV_BREAKDOWN],
    ['導入文', /<p class="article-lead"[^>]*>([^<]*)<\/p>/, SV_BREAKDOWN],
  ]) {
    const text = element.exec(html)?.[1] ?? '';
    if (!expected.test(text)) fail(`${route}: ${place}に区分の問いか内訳が無い（${text}）`);
  }
}
// 副菜がいちばん多いのは「少なめ」だけ。ほかの目安では主食の上限のほうが多い。
const examplesPage = all.find((page) => page.route === '/examples/');
if (!examplesPage) fail('/examples/ が配信されていない');
else if (/(いちばん|一番|最も)多く必要なのが副菜/.test(textOf(examplesPage.html))) {
  fail('/examples/: 副菜をいちばん多く必要な区分としている');
}
// 3つの目安を表で並べるページ（#83）。性別・年齢・活動量に触れた段落の中で、1週間シートへ送る。
// リンクをページ全体で探さないのは、計算ページには別の用途（紙で記録する）のリンクもあるため。
for (const route of ['/calculator/', '/guide/']) {
  const page = all.find((p) => p.route === route);
  if (!page) {
    fail(`${route} が配信されていない`);
    continue;
  }
  const guided = matchAll(page.html, /<p\b[^>]*>([\s\S]*?)<\/p>/g).some(
    (paragraph) => ['性別', '年齢', '活動量', WEEKLY_SHEET_LINK_MARK].every((part) => paragraph.includes(part)),
  );
  if (!guided) fail(`${route}: 性別・年齢・活動量に触れて1週間シートへ送る段落が無い`);
  // 「少なめ」「多め」の人にも基本形を勧めることになり、1週間シートと食い違う。
  if (/迷ったら「?基本形/.test(textOf(page.html))) fail(`${route}: 迷った人に「基本形」を勧めている`);
}
// 解説ページ（#83）。1週間シートへの案内とは別に、量が何で変わるかの文そのものも見る。
const guidePage = all.find((page) => page.route === '/guide/');
const amountReasons = textOf(guidePage?.html ?? '').split('。').filter((s) => /食べるとよいか.*変わ/.test(s));
if (guidePage && amountReasons.length === 0) fail('/guide/: 食べる量が何で変わるかの文を拾えない（文を言い換えたなら、この検査の正規表現も直す）');
for (const sentence of amountReasons) {
  if (!['性別', '年齢', '活動量'].every((factor) => sentence.includes(factor))) {
    fail(`/guide/: 食べる量が変わる理由に、性別・年齢・活動量がそろっていない（${sentence.slice(-60)}）`);
  }
}
// ジュースの記事（#83）。副菜の目安（◯〜◯つ）を書いた文ごとに「基本形」の値だと示す。
const juicePage = all.find((page) => page.route === '/juice/');
if (!juicePage) fail('/juice/ が配信されていない');
const juiceTargets = textOf(juicePage?.html ?? '').split('。').filter((s) => /副菜.*\d〜\dつ/.test(s));
if (juicePage && juiceTargets.length === 0) fail('/juice/: 副菜の目安を拾えない');
for (const sentence of juiceTargets) {
  if (!sentence.includes('基本形')) fail(`/juice/: 目安が「基本形」の値だと書いていない（${sentence.slice(-60)}）`);
}

if (problems.length > 0) {
  console.error('check-dist: 配信物の検査に失敗\n' + problems.map((p) => `  - ${p}`).join('\n'));
  process.exit(1);
}
// 解析の在否もログに出す。出力に現れないと、CI ログを見た人は検査されたことが分からない
// （measuring が false のとき順序検査はスキップされるので、なおさら明示が要る）。
console.log(
  `check-dist: OK（アフィリリンク ${totalLinks} 本 / ${all.length} ページを検査` +
    ` / 解析 ${measuring ? `有効 ${gaPages.length} ページ` : '無効'}）`,
);

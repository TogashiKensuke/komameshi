// ビルド出力（dist/）に対して、アフィリエイト表示の不変条件を検査する。
// `pnpm build` の最後に走る（失敗するとビルドが失敗する）。
//
// なぜソース上のテストでなくビルド出力なのか: `src/lib/*.test.ts` は .astro を**文字列として**しか
// 読めないため、次のような変異が緑で通ってしまう（reviewer が変異注入で実証 2026-08-04）:
// - `<!-- <AffiliateNotice /> -->` でコメントアウト → 開示表記が消えるのにテストは緑
// - `Object.values(...).slice(0, 0)` で案件配列を空に → リンクが消えるのに識別子は書かれたままなので緑
// - プラポリの列挙を手書き <li> に戻す → import 行が残るのでシンボル検査は緑
// - `page={PAGES.kitchen.href}` を別ページに渡す → placement が別ページ名で焼かれるのに緑
// ここでは**実際に配信される HTML**を数えるので、上記が全て落ちる。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
  console.error('check-affiliate: dist に index.html が無い（astro build より後に実行すること）');
  process.exit(1);
}
if (!all.some((page) => page.route === '/')) {
  console.error('check-affiliate: トップの index.html を拾えていない（走査パスの誤り）');
  process.exit(1);
}

const matchAll = (html, re) => [...html.matchAll(re)].map((m) => m[1]);

let totalLinks = 0;
for (const { route, html } of all) {
  const placements = matchAll(html, /data-affiliate-placement="([^"]+)"/g);
  const programs = matchAll(html, /data-affiliate-program="([^"]+)"/g);
  totalLinks += placements.length;
  if (placements.length === 0) continue;

  // 1) 開示表記（ステマ規制）。リンクがあるページには必ず出ていること。
  if (!html.includes('アフィリエイトリンク')) {
    fail(`${route}: アフィリリンクが ${placements.length} 本あるのに PR 表記が配信されていない`);
  }

  // 2) placement の接頭辞が、実際に配信されているルートと一致すること。
  //    呼び出し側が page を手渡しするので、コピペで別ページの名前が焼き込まれても型では落ちない。
  const expected = route.replace(/^\/|\/$/g, '') || 'home';
  for (const placement of placements) {
    const prefix = placement.split(':')[0];
    if (prefix !== expected) {
      fail(`${route}: placement "${placement}" の接頭辞が実ルート "${expected}" と違う`);
    }
  }

  // 3) リンク1本につき program 属性が1つ（計測対象の定義そのもの）。
  if (programs.length !== placements.length) {
    fail(`${route}: program 属性 ${programs.length} 件 / placement ${placements.length} 件で不一致`);
  }

  // 4) 全リンクが https で rel を持つこと。
  for (const href of matchAll(html, /class="affiliate-link" href="([^"]+)"/g)) {
    if (!href.startsWith('https://')) fail(`${route}: アフィリリンクが https でない（${href}）`);
  }
  const rels = matchAll(html, /class="affiliate-link"[^>]*rel="([^"]+)"/g);
  for (const rel of rels) {
    if (!rel.includes('sponsored') || !rel.includes('nofollow')) {
      fail(`${route}: rel に sponsored/nofollow が無い（${rel}）`);
    }
  }

  // 5) 「向かない条件」がリンクと同数出ていること（欠点の有無をリンクの有無と無相関に保つ）。
  const notFor = (html.match(/向かないのは：/g) ?? []).length;
  if (notFor !== placements.length) {
    fail(`${route}: 「向かないのは：」が ${notFor} 件 / リンク ${placements.length} 本で不一致`);
  }

  // 6) 計測の委譲リスナがページに1組だけ（2本出ると全クリックが2倍に計上される）。
  const listeners = (html.match(/addEventListener\("click"/g) ?? []).length;
  if (listeners !== 1) {
    fail(`${route}: クリック計測リスナの登録が ${listeners} 箇所（1箇所であること）`);
  }
}

if (totalLinks === 0) {
  fail('アフィリリンクが1本も配信されていない（案件データはあるのにページから消えている可能性）');
}

// 7) プライバシーポリシーが、実際に使っている ASP を**配信される本文で**開示していること。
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
}

if (problems.length > 0) {
  console.error('check-affiliate: 配信物の検査に失敗\n' + problems.map((p) => `  - ${p}`).join('\n'));
  process.exit(1);
}
console.log(`check-affiliate: OK（アフィリリンク ${totalLinks} 本 / ${all.length} ページを検査）`);

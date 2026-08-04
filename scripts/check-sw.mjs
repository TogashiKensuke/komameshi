// ビルド出力の Service Worker が「実 URL と一致する precache キー」を持っているか検査する。
// `pnpm build` の最後に走る（失敗するとビルドが失敗する）。
//
// なぜ要るか: precache キーは globPatterns から機械的に決まるので、**実 URL とずれても誰も気づかない**。
// 実際 2026-08-04 まで読み物の HTML は `guide`（末尾スラッシュ無し）というキーで precache されており、
// 実 URL `/guide/` と一致せず、DL はされるのに一度も配信に使われていなかった（reviewer 指摘）。
//
// さらに現在の構成では失敗の重さが上がっている。workbox の createHandlerBoundToURL は
// キーが引けないと **SW スクリプト評価時に throw** するため、`app/index.html` がグロブから外れると
// install ごと失敗してオフライン機能が丸ごと死ぬ。発火条件は現実的で、astro の build.format を
// 'file' にする（`app.html` になる）／`/app` のルート名を変える、のどちらでも起きる。
import fs from 'node:fs';

const SW_PATH = new URL('../dist/sw.js', import.meta.url);
/** 実 URL → precache キー。ここが astro.config.mjs の globPatterns と対になる契約。 */
const REQUIRED_KEYS = {
  '/': 'トップ（読み物の入口）',
  app: 'ツールのシェル（navigateFallback の解決先。欠けると SW install が失敗する）',
};
/** precache してはいけないキー（読み物 HTML）。DL されるだけで配信に使われない死荷重になる。 */
const FORBIDDEN_KEY = /^(guide|examples|dishes|side-dishes|kitchen-tools|privacy)$/;

if (!fs.existsSync(SW_PATH)) {
  console.error('check-sw: dist/sw.js が無い（astro build より後に実行すること）');
  process.exit(1);
}

const sw = fs.readFileSync(SW_PATH, 'utf8');
const keys = [...sw.matchAll(/\{url:"([^"]+)",revision:/g)].map((match) => match[1]);
if (keys.length === 0) {
  console.error('check-sw: precache マニフェストを読み取れなかった（workbox の出力形式が変わった可能性）');
  process.exit(1);
}

const problems = [];
for (const [key, why] of Object.entries(REQUIRED_KEYS)) {
  if (!keys.includes(key)) problems.push(`precache キー "${key}" が無い（${why}）`);
}
for (const key of keys) {
  if (FORBIDDEN_KEY.test(key)) {
    problems.push(
      `読み物 HTML "${key}" が precache されている。実 URL は "/${key}/" でキーと一致しないため配信に使われず、` +
        'DL されるだけの死荷重になる（astro.config.mjs の globPatterns を確認）',
    );
  }
}

// navigateFallback の解決先が precache に居ること（居ないと SW の評価時に throw する）。
const fallback = sw.match(/createHandlerBoundToURL\("([^"]+)"\)/)?.[1];
if (fallback && !keys.includes(fallback.replace(/^\//, ''))) {
  problems.push(`navigateFallback "${fallback}" に対応する precache キーが無い（SW install が失敗する）`);
}

if (problems.length > 0) {
  console.error('check-sw: precache の整合性チェックに失敗\n' + problems.map((p) => `  - ${p}`).join('\n'));
  process.exit(1);
}

console.log(`check-sw: OK（precache ${keys.length} 件 / HTML キー ${Object.keys(REQUIRED_KEYS).join(', ')}）`);

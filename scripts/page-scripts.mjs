// ページの HTML が読み込む自サイトのスクリプトを、import をたどって集める（check-dist 用）。

// 通常の <script src> と、React の島（astro-island）が読む2属性。`//` で始まる外部サイトは対象外。
const SCRIPT_REF = /\s(?:src|component-url|renderer-url)=["'](\/(?!\/)[^"'?#]+\.js)[^"']*["']/g;
const IMPORT_REF = /\b(?:from|import)\s*\(?\s*["']((?:\.{1,2})?\/(?!\/)[^"'?#]+\.js)[^"']*["']/g;

/**
 * 読み込まれるスクリプトの中身を返す。ブラウザと同じく、同じファイルは何度参照されても1回だけ数える。
 * @param {string} html
 * @param {(path: string) => string} readScript サイト絶対パス（例 `/_astro/a.js`）の中身を返す。無ければ throw する。
 * @returns {string[]}
 */
export function loadedScripts(html, readScript) {
  const withoutComments = html.replace(/<!--[\s\S]*?-->/g, '');
  // 埋め込みスクリプトの中の import も、ページが読み込むものに含める。
  const refs = [...withoutComments.matchAll(SCRIPT_REF), ...withoutComments.matchAll(IMPORT_REF)];
  const paths = new Set(refs.map(([, ref]) => ref));
  const sources = [];
  // Set は走査中に足した要素も続けて回るので、import 先もここで順にたどれる。
  for (const path of paths) {
    const source = readScript(path);
    sources.push(source);
    for (const [, ref] of source.matchAll(IMPORT_REF)) {
      paths.add(new URL(ref, `https://site.invalid${path}`).pathname);
    }
  }
  return sources;
}

import { describe, expect, it } from 'vitest';
import { loadedScripts } from '../../scripts/page-scripts.mjs';

// check-dist が「1ページに計測リスナが1組」を数える範囲。広すぎても狭すぎても、検査が黙って空振りする。
const files: Record<string, string> = {
  '/_astro/a.js': 'import{x}from"./shared.js";A',
  '/_astro/b.js': 'import"./shared.js";const l=()=>import("./lazy.js");B',
  '/_astro/shared.js': 'import"./a.js";SHARED',
  '/_astro/lazy.js': 'LAZY',
  '/_astro/unused.js': 'UNUSED',
};

function load(html: string): string[] {
  return loadedScripts(html, (path: string) => {
    if (!(path in files)) throw new Error(`無い: ${path}`);
    return files[path];
  });
}

const script = (src: string) => `<script type="module" src="${src}"></script>`;

describe('loadedScripts（ページが読み込むスクリプト）', () => {
  it('import 先までたどり、共有・循環していても1回ずつ返す', () => {
    const loaded = load(script('/_astro/a.js') + script('/_astro/a.js') + script('/_astro/b.js'));
    expect(loaded.sort()).toEqual(
      ['/_astro/a.js', '/_astro/b.js', '/_astro/shared.js', '/_astro/lazy.js'].map((p) => files[p]).sort(),
    );
  });

  it('島（astro-island）が読むスクリプトも含める', () => {
    expect(load('<astro-island component-url="/_astro/lazy.js" props="{}"></astro-island>')).toEqual(['LAZY']);
  });

  it.each([
    `<script type="module" src='/_astro/lazy.js'></script>`,
    script('/_astro/lazy.js?v=1'),
    '<script type="module">import"/_astro/lazy.js"</script>',
  ])('書き方が違っても拾う: %s', (html) => {
    expect(load(html)).toEqual(['LAZY']);
  });

  it('コメントアウトされたもの・外部サイトのものは含めない', () => {
    expect(load(`<!-- ${script('/_astro/a.js')} -->${script('https://example.com/x.js')}${script('//example.com/x.js')}`)).toEqual([]);
  });

  it('読み込む先のファイルが無ければ失敗する', () => {
    expect(() => load(script('/_astro/missing.js'))).toThrow('無い');
  });
});

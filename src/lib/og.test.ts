import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { OG_TARGETS, ogImagePath } from './og';
import { PAGES } from './nav';
// 生成スクリプトと同じテンプレート（scripts/og-template.mjs）。
import { ogSvgHash } from '../../scripts/og-template.mjs';

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const ogFile = (name: string) => fileURLToPath(new URL(`../../public/og/${name}`, import.meta.url));

describe('OGP 画像（#32）', () => {
  it('全対象の画像が public/og/ にある（`pnpm og` の実行忘れを落とす）', () => {
    for (const target of OG_TARGETS) {
      expect(existsSync(ogFile(`${target.slug}.png`)), `${target.slug}.png が無い`).toBe(true);
    }
  });

  it('画像が今の見出し・デザインで作られている（見出し・色・文言・配置を変えたら `pnpm og` で作り直す）', () => {
    const manifest = JSON.parse(readFileSync(ogFile('manifest.json'), 'utf8')) as Record<
      string,
      { title: string; hash: string }
    >;
    const expected = Object.fromEntries(
      OG_TARGETS.map((t) => [t.slug, { title: t.title, hash: ogSvgHash(t.title) }]),
    );
    expect(manifest).toEqual(expected);
  });

  // 型除去の無い Node（22.6 未満。netlify.toml のビルド用 Node 20 など）では走らせない。
  const [major, minor] = process.versions.node.split('.').map(Number);
  const nodeCanStripTypes = major > 22 || (major === 22 && minor >= 6);

  it.skipIf(!nodeCanStripTypes)('生成スクリプトが Node から og.ts を直接読める（nav.ts に値の import を足すと壊れる経路の検査）', () => {
    // vitest は拡張子なしの import を解決してしまうので、この経路は Node 本体で確かめるしかない。
    // 型除去は Node 22.6 以上で、23.6 未満はフラグが要る（`pnpm og` も同じフラグで起動する）。
    const out = execFileSync(
      process.execPath,
      ['--experimental-strip-types', '--input-type=module', '-e', "const m = await import('./src/lib/og.ts'); console.log(m.OG_TARGETS.length)"],
      { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    );
    expect(Number(out.trim())).toBe(OG_TARGETS.length);
  });

  it('ページの画像パス: 対象ページは自分の画像、末尾スラッシュの有無を問わない', () => {
    expect(ogImagePath('/')).toBe('/og/home.png');
    expect(ogImagePath('/guide/')).toBe('/og/guide.png');
    expect(ogImagePath('/guide')).toBe('/og/guide.png');
    expect(ogImagePath('/app')).toBe('/og/app.png');
  });

  it('配下のページは最も近い親の画像（料理別ページ → 早見表）。名前が前方一致するだけの別ページは対象外', () => {
    expect(ogImagePath('/dishes/curry-rice/')).toBe('/og/dishes.png');
    expect(ogImagePath('/dishes-foo/')).toBe('/og/home.png');
  });

  it('対象外のページ（プラポリ等）はトップの画像', () => {
    expect(ogImagePath(PAGES.privacy.href)).toBe('/og/home.png');
    expect(ogImagePath(PAGES.about.href)).toBe('/og/home.png');
  });

  it('slug が重複しない（別ページが同じ画像を上書きしない）', () => {
    const slugs = OG_TARGETS.map((t) => t.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});

// OGP 画像（#32）を public/og/ に生成する。実行: `pnpm og`。出力はコミットする（理由は src/lib/og.ts の冒頭）。
// 対象と見出しの正本は src/lib/og.ts の OG_TARGETS、画像のデザインは scripts/og-template.mjs。
// public/og/manifest.json に見出しと SVG のハッシュを残し、src/lib/og.test.ts が作り直し忘れを落とす。
// 文字は SVG に書いて sharp（librsvg）で PNG にするので、開発機の日本語フォントで描かれる。
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { OG_TARGETS } from '../src/lib/og.ts';
import { ogSvg, ogSvgHash } from './og-template.mjs';

const root = process.cwd();
const outDir = path.join(root, 'public', 'og');
await mkdir(outDir, { recursive: true });

const manifest = {};
for (const target of OG_TARGETS) {
  const file = path.join(outDir, `${target.slug}.png`);
  await sharp(Buffer.from(ogSvg(target.title))).png().toFile(file);
  manifest[target.slug] = { title: target.title, hash: ogSvgHash(target.title) };
  console.log('wrote', path.relative(root, file));
}
await writeFile(path.join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
console.log('wrote', path.relative(root, path.join(outDir, 'manifest.json')));

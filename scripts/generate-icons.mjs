// public/favicon.svg を元に、PWA アイコン(PNG, public/icons/) と
// 検索/旧ブラウザ向け raster フォールバックの favicon.ico(public/ 直下) を生成する。
// 実行: `pnpm icons`。出力はいずれもコミットする（build 時生成・実行時依存にはしない）。
// #5 でブランドアイコンを差し替える場合も favicon.svg を更新して再実行すれば揃う。
//
// sharp は astro の画像最適化(astro:assets)が既に依存する推移的パッケージなので、
// devDep への明示追加による追加コストはほぼ無い（明示化して解決経路を安定させる目的）。
// maskable(icon-maskable-512): favicon.svg のおにぎりは中心から半径 ~151px（512px 画像の
// maskable セーフゾーン=半径 204.8px 内）に収まる設計なので、素の resize でも切れない。
import sharp from 'sharp';
import pngToIco from 'png-to-ico';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const svgPath = path.join(root, 'public', 'favicon.svg');
const outDir = path.join(root, 'public', 'icons');
await mkdir(outDir, { recursive: true });

/** manifest(astro.config.mjs) と BaseLayout の apple-touch-icon が参照する一式。 */
const targets = [
  { name: 'icon-192.png', size: 192 },
  { name: 'icon-512.png', size: 512 },
  { name: 'icon-maskable-512.png', size: 512 },
  { name: 'apple-touch-icon-180.png', size: 180 },
];

for (const t of targets) {
  await sharp(svgPath).resize(t.size, t.size).png().toFile(path.join(outDir, t.name));
  console.log('wrote', path.relative(root, path.join(outDir, t.name)));
}

// 検索結果・旧ブラウザ・リンクプレビュー bot 向けの raster フォールバック favicon.ico。
// head の SVG(`<link rel="icon" type="image/svg+xml">`)を拾えない consumer や、`/favicon.ico` を
// 直接取りに来る旧来挙動のために public 直下へ複数解像度で出す。
// sharp は .ico 出力に非対応なので、各サイズの PNG バッファを png-to-ico で1ファイルに束ねる。
// icoSizes は BaseLayout の <link sizes> と対応させる（片方だけ変えると申告と実体が drift する）。
const icoSizes = [16, 32, 48];
const icoBuffers = await Promise.all(
  icoSizes.map((size) => sharp(svgPath).resize(size, size).png().toBuffer()),
);
const icoPath = path.join(root, 'public', 'favicon.ico');
await writeFile(icoPath, await pngToIco(icoBuffers));
console.log('wrote', path.relative(root, icoPath));

console.log('done');

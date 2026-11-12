// OGP 画像（#32）の SVG テンプレート。生成（generate-og.mjs）とテスト（src/lib/og.test.ts）が共有する。
// テストはここで作った SVG のハッシュを public/og/manifest.json と突き合わせ、見出し・色・文言・配置の
// どれを変えても `pnpm og` の作り直し忘れを落とす（フォントの描画結果だけは開発機依存で検査できない）。
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../src/core/types.ts';
import { OG_SIZE } from '../src/lib/og.ts';
import { SITE_NAME } from '../src/lib/site.ts';

// 色は global.css のデザイントークンから読む（値をここに写さない）。
const css = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');
function cssToken(name) {
  const match = css.match(new RegExp(`--${name}:[ \\t]*(#[0-9a-fA-F]{3,8})`));
  if (!match) throw new Error(`global.css に --${name} が無い（og-template.mjs）`);
  return match[1];
}
const COLORS = {
  page: cssToken('color-page'),
  card: cssToken('color-bg'),
  brand: cssToken('color-brand'),
  text: cssToken('color-text'),
  muted: cssToken('color-muted-strong'),
  categories: CATEGORIES.map((c) => cssToken(`cat-${c}`)),
};

/** 開発機（Windows）にある日本語フォントを先頭から使う。Zen Maru Gothic が入っていればそれ。 */
const FONT = "'Zen Maru Gothic', 'Yu Gothic UI', 'Yu Gothic', 'Meiryo', 'Hiragino Sans', sans-serif";

// 配置（px）
const CARD_INSET = 48; // 地色の縁からカードまで
const CONTENT_X = 80; // 文字・色帯の左端
const LOGO_BASELINE = 128;
const SUBCOPY_FROM_BOTTOM = 136;
const BAND_FROM_BOTTOM = 112;
const BAND_HEIGHT = 16;
const TITLE_PX = 60;
const TITLE_LINE_HEIGHT = TITLE_PX * 1.35;

/** 見出しの1行に入れる全角相当の文字数（カード内幅 ÷ 文字サイズ。半角は 0.5 として数える）。 */
const LINE_UNITS = 16.5;
/** 見出しの最大行数。超える見出しは画像からはみ出すので、生成を止めて見出しを短くさせる。 */
const MAX_TITLE_LINES = 4;
/** この文字の直後なら折ってよい（なるべくここで折る）。 */
const BREAK_AFTER = ['、', '。', '」', '：', '？', ' '];
/** 行頭に置かない文字（ここで幅を超えても前の行に入れる）。 */
const NO_LINE_START = /[、。」）：？]/;

const SUBCOPY = '食事バランスガイドの5区分「つ（SV）」で献立を記録（非公式）';

const escapeXml = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const units = (ch) => (/[\x20-\x7e]/.test(ch) ? 0.5 : 1);
const widthOf = (s) => [...s].reduce((sum, ch) => sum + units(ch), 0);

/** 見出しを行に折る。BREAK_AFTER の直後を優先し、NO_LINE_START を行頭に置かない。 */
export function wrapTitle(title) {
  const lines = [];
  let line = '';
  for (const ch of title) {
    if (widthOf(line) + units(ch) > LINE_UNITS && !NO_LINE_START.test(ch)) {
      const cut = Math.max(...BREAK_AFTER.map((p) => line.lastIndexOf(p)));
      if (cut > line.length / 2) {
        lines.push(line.slice(0, cut + 1));
        line = line.slice(cut + 1);
      } else {
        lines.push(line);
        line = '';
      }
    }
    line += ch;
  }
  if (line) lines.push(line);
  if (lines.length > MAX_TITLE_LINES) {
    throw new Error(`見出しが ${MAX_TITLE_LINES} 行に収まらない: ${title}`);
  }
  return lines;
}

/** 見出し1つぶんの OGP 画像の SVG。 */
export function ogSvg(title) {
  const { width, height } = OG_SIZE;
  const lines = wrapTitle(title);
  const blockTop = height / 2 - (lines.length * TITLE_LINE_HEIGHT) / 2 + TITLE_PX * 0.35;
  const bandW = (width - CONTENT_X * 2) / COLORS.categories.length;
  const text = (x, y, px, weight, fill, body) =>
    `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${px}" font-weight="${weight}" fill="${fill}">${escapeXml(body)}</text>`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">`,
    `<rect width="100%" height="100%" fill="${COLORS.page}"/>`,
    `<rect x="${CARD_INSET}" y="${CARD_INSET}" width="${width - CARD_INSET * 2}" height="${height - CARD_INSET * 2}" rx="36" fill="${COLORS.card}"/>`,
    ...COLORS.categories.map(
      (color, i) =>
        `<rect x="${CONTENT_X + i * bandW}" y="${height - BAND_FROM_BOTTOM}" width="${bandW - 8}" height="${BAND_HEIGHT}" rx="${BAND_HEIGHT / 2}" fill="${color}"/>`,
    ),
    text(CONTENT_X, LOGO_BASELINE, 40, 700, COLORS.brand, SITE_NAME),
    ...lines.map((l, i) => text(CONTENT_X, blockTop + i * TITLE_LINE_HEIGHT, TITLE_PX, 700, COLORS.text, l)),
    text(CONTENT_X, height - SUBCOPY_FROM_BOTTOM, 26, 400, COLORS.muted, SUBCOPY),
    '</svg>',
  ].join('\n');
}

/** SVG のハッシュ（manifest に記録し、テストで作り直し忘れを検出する）。 */
export function ogSvgHash(title) {
  return createHash('sha256').update(ogSvg(title)).digest('hex').slice(0, 16);
}

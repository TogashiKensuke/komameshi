import type { CategoryBalance } from '../core';
import { gaugeGeometry } from './gauge';
import { CATEGORY_LABELS, STATUS_LABELS, formatSvRange } from './labels';
import { OG_SIZE } from './og';
import { SITE_HOST, SITE_NAME } from './site';

// 「今日のバランス」の共有画像（#37）。端末内の canvas で描いて、Web Share（無ければ保存）で渡す。
// サーバには何も送らない。料理名は載せない（献立は私的な記録なので、既定では過不足だけを共有する）。
// 公式コマのイラストは使わず、画面の過不足ゲージと同じ独自デザインを画像にする。
// 寸法はリンクカードと同じ 1.91:1（OGP 画像と共通の OG_SIZE）。

const { width: WIDTH, height: HEIGHT } = OG_SIZE;
const PAD = 64;

/** 見出しまわりのベースライン（上端からの距離）。 */
const LOGO_BASELINE = PAD + 34;
const HEADING_BASELINE = PAD + 92;

/** 区分の行。行の上端 y からの相対位置で描く。 */
const ROWS_TOP = PAD + 140;
const ROW_HEIGHT = 70;
const ROW_TEXT_BASELINE = 37; // 行内の文字のベースライン
const ROW_TINT_INSET = 6; // 行ティントを行の上下にはみ出させる量
const LABEL_WIDTH = 210;
const VALUE_WIDTH = 230;
const TRACK_TOP = 16;
const TRACK_HEIGHT = 24;
const STATUS_GAP = 16; // 数値と状態ラベルの間

/** フォントの読込を待つ上限（ミリ秒）。 */
const FONT_WAIT_MS = 2500;

const FOOTER_TEXT = `${SITE_HOST} ／ 食事バランスガイドの5区分で記録（非公式）`;

/** CSS のデザイントークンを読む（色の正本は global.css。ここに色値を二重に書かない）。 */
function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** 見出し用の丸ゴシック（global.css の --font-display。BaseLayout が Zen Maru Gothic を読み込む）。 */
function font(weight: number, px: number): string {
  return `${weight} ${px}px ${token('--font-display')}`;
}

/** 角丸の塗り。ctx.roundRect は Safari 16 未満などに無いので arcTo で描く。 */
function fillRoundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
  ctx.fill();
}

function drawHeader(ctx: CanvasRenderingContext2D, heading: string) {
  ctx.fillStyle = token('--color-brand');
  ctx.font = font(700, 40);
  ctx.fillText(SITE_NAME, PAD, LOGO_BASELINE);
  ctx.fillStyle = token('--color-text');
  ctx.font = font(700, 36);
  ctx.fillText(heading, PAD, HEADING_BASELINE);
}

function drawRow(ctx: CanvasRenderingContext2D, row: CategoryBalance, y: number) {
  const gauge = gaugeGeometry(row);
  const trackX = PAD + LABEL_WIDTH;
  const trackW = WIDTH - PAD * 2 - LABEL_WIDTH - VALUE_WIDTH;
  const textY = y + ROW_TEXT_BASELINE;

  ctx.fillStyle = token(`--status-${row.status}-bg`);
  fillRoundRect(ctx, PAD - 16, y - ROW_TINT_INSET, WIDTH - PAD * 2 + 32, ROW_HEIGHT - ROW_TINT_INSET * 2, 16);

  ctx.fillStyle = token(`--cat-${row.category}`);
  fillRoundRect(ctx, PAD, y + 18, 18, 18, 4);
  ctx.fillStyle = token('--color-text');
  ctx.font = font(700, 28);
  ctx.fillText(CATEGORY_LABELS[row.category], PAD + 30, textY);

  const trackY = y + TRACK_TOP;
  ctx.fillStyle = token('--color-bg');
  fillRoundRect(ctx, trackX, trackY, trackW, TRACK_HEIGHT, TRACK_HEIGHT / 2);
  // 目標帯（幅ゼロの単一値区分も見えるよう最小 4px）
  ctx.fillStyle = token('--color-border');
  const bandW = Math.max(4, trackW * (gauge.bandEnd - gauge.bandStart));
  ctx.fillRect(trackX + trackW * gauge.bandStart, trackY - 6, bandW, TRACK_HEIGHT + 12);
  if (gauge.fill > 0) {
    ctx.fillStyle = token(`--cat-${row.category}`);
    fillRoundRect(ctx, trackX, trackY, Math.max(TRACK_HEIGHT, trackW * gauge.fill), TRACK_HEIGHT, TRACK_HEIGHT / 2);
  }

  // 数値の幅は合計の桁で変わる（10.5 など）ので、状態ラベルは実測した幅の後ろに置く。
  const valueX = trackX + trackW + 24;
  const valueText = `${row.total}/${formatSvRange(row.range, { separator: '–' })}`;
  ctx.fillStyle = token('--color-text');
  ctx.font = font(700, 28);
  ctx.fillText(valueText, valueX, textY);
  const statusX = valueX + ctx.measureText(valueText).width + STATUS_GAP;
  ctx.fillStyle = token(`--status-${row.status}`);
  ctx.font = font(700, 24);
  ctx.fillText(STATUS_LABELS[row.status], statusX, textY);
}

function drawFooter(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = token('--color-muted-strong');
  ctx.font = font(500, 22);
  ctx.fillText(FOOTER_TEXT, PAD, HEIGHT - PAD + 20);
}

/** 過不足を描いた PNG を作る。heading は日付など（例「11/12（木）のバランス」）。 */
export async function renderShareCard(rows: CategoryBalance[], heading: string): Promise<Blob> {
  // 描く文字のフォントを先に読み込む。日本語の Web フォントは字の範囲ごとに分割配信され、ページに
  // 出ていない字（フッターの文言など）は未読込のままなので、ready を待つだけでは足りない。
  const text = [SITE_NAME, heading, FOOTER_TEXT, ...rows.map((r) => CATEGORY_LABELS[r.category] + STATUS_LABELS[r.status])].join('');
  // 回線が遅いときに「作成中」のまま止まらないよう、待つのは FONT_WAIT_MS まで（以降は system フォントで描く）。
  const fontsLoaded = Promise.all([700, 500].map((weight) => document.fonts?.load(font(weight, 32), text)));
  await Promise.race([fontsLoaded, new Promise((resolve) => setTimeout(resolve, FONT_WAIT_MS))]).catch(() => {});
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas 2d が使えない');

  ctx.fillStyle = token('--color-page');
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  drawHeader(ctx, heading);
  rows.forEach((row, i) => drawRow(ctx, row, ROWS_TOP + i * ROW_HEIGHT));
  drawFooter(ctx);

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('画像を作れなかった'))), 'image/png'),
  );
}

/** この端末が画像ファイルの Web Share に対応しているか（PC の多くは非対応 → 保存で渡す）。 */
export function canShareFile(file: File): boolean {
  return navigator.canShare?.({ files: [file] }) ?? false;
}

/** 共有の結果。canceled は共有シートを利用者が閉じた（失敗ではない）。 */
export type ShareOutcome = 'shared' | 'canceled' | 'failed';

/**
 * 画像を Web Share で渡す。**クリックの直後に、間に await を挟まず呼ぶこと**: iOS Safari は
 * 利用者の操作から時間が経った share を NotAllowedError で拒む（画像の生成はクリックの前に済ませておく）。
 */
export async function shareFile(file: File, text: string): Promise<ShareOutcome> {
  try {
    await navigator.share({ files: [file], text });
    return 'shared';
  } catch (error) {
    return error instanceof DOMException && error.name === 'AbortError' ? 'canceled' : 'failed';
  }
}

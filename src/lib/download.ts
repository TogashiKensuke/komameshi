import { toCsv, toTsv } from '../core';

// テキストをファイルとしてダウンロードさせる導線（#11）。Blob + 一時 <a> クリックのブラウザ副作用。
// 形式ごとの mime・BOM 方針は下の downloadCsv/Tsv/Ics に一元化する（呼び出し側に散らさない）。

// UTF-8 BOM。Excel は BOM が無いと CSV を Shift_JIS 扱いして日本語が文字化けするため、CSV 出力時に付ける。
const UTF8_BOM = '﻿';

/** filename でテキストをダウンロードする。withBom=true なら先頭に UTF-8 BOM を付ける（Excel の文字化け対策）。 */
export function downloadText(filename: string, text: string, mime: string, withBom = false): void {
  const parts = withBom ? [UTF8_BOM, text] : [text];
  const blob = new Blob(parts, { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // revoke はダウンロード開始前に URL を失効させないよう次のイベントループへ遅延する（大容量/一部ブラウザ対策）。
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** 表を CSV（BOM 付き UTF-8）でダウンロード。Excel/スプレッドシートが文字化けせず開ける。 */
export function downloadCsv(filename: string, rows: string[][]): void {
  downloadText(filename, toCsv(rows), 'text/csv', true);
}

/** 表を TSV でダウンロード（貼り付け用途。BOM なし）。 */
export function downloadTsv(filename: string, rows: string[][]): void {
  downloadText(filename, toTsv(rows), 'text/tab-separated-values');
}

/** できあがった iCalendar 文字列を .ics でダウンロード。 */
export function downloadIcs(filename: string, ics: string): void {
  downloadText(filename, ics, 'text/calendar');
}

import { addDaysIso } from './date';

// 外部出力の変換ロジック（#11）。フレームワーク非依存・副作用なしの純粋関数（toMarkdown と同じ方針）。
// 「表形式（CSV/TSV）」と「カレンダー（.ics）」の“形式の正しさ”をここに閉じ込めてテスト可能にする。
// 日本語ラベルを要する行/イベントの組み立ては lib/exporters.ts が担う（core はコード名を持たないため）。

// --- 区切り形式（CSV / TSV） ---

// CSV フィールドのエスケープ（RFC 4180）: " , 改行 を含む値は " で囲み、内部の " は "" にする。
function escapeCsvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** 2次元配列を CSV 文字列にする（RFC 4180・行区切りは CRLF）。Excel/スプレッドシートが取り込める。 */
export function toCsv(rows: string[][]): string {
  return rows.map((row) => row.map(escapeCsvField).join(',')).join('\r\n');
}

/**
 * 2次元配列を TSV 文字列にする（行区切りは LF）。TSV はフィールド内エスケープを持たないため、
 * セル内のタブ・改行は空白へ潰して区切りの破綻を防ぐ（表計算貼り付け用途で十分）。
 */
export function toTsv(rows: string[][]): string {
  return rows.map((row) => row.map((cell) => cell.replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n');
}

// --- カレンダー（iCalendar / .ics）。外部カレンダーアプリへ渡す書き出しで、
//     アプリ内の月グリッド表示（core/calendar.ts）とは別系統・依存関係なし。 ---

/** .ics の1予定（終日）。start は ISO 日付（YYYY-MM-DD）。 */
export interface IcsEvent {
  uid: string;
  start: string;
  summary: string;
  description: string;
}

// iCalendar テキストのエスケープ（RFC 5545 3.3.11）: \ ; , と改行をエスケープする。
function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/** ISO 日付（YYYY-MM-DD）を .ics の DATE 値（YYYYMMDD）へ。 */
function toIcsDate(iso: string): string {
  return iso.replace(/-/g, '');
}

// RFC 5545 3.1: content line は75オクテットを超えないよう、超える手前で CRLF+空白へ折る
// （長い日本語 DESCRIPTION でも厳格なパーサ＝Apple/Outlook 等が壊れないように）。UTF-8 の文字境界は割らない。
function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  let folded = '';
  let octets = 0;
  for (const char of line) {
    const charOctets = encoder.encode(char).length;
    if (octets + charOctets > 75) {
      folded += '\r\n ';
      octets = 1; // 継続行の先頭空白ぶん
    }
    folded += char;
    octets += charOctets;
  }
  return folded;
}

/**
 * 終日予定の集合を iCalendar（.ics）文字列にする。行区切りは CRLF（RFC 5545）。
 * 各予定は終日（DTSTART;VALUE=DATE 〜 翌日 DTEND）。dtstamp は生成時刻（YYYYMMDDTHHMMSSZ）を注入する
 * （現在時刻依存を UI 層に留め、この関数を純粋・決定的に保つため）。
 */
export function toIcs(events: IcsEvent[], dtstamp: string): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//komameshi//meal-plan//JP', 'CALSCALE:GREGORIAN'];
  for (const event of events) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${event.uid}`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;VALUE=DATE:${toIcsDate(event.start)}`,
      `DTEND;VALUE=DATE:${toIcsDate(addDaysIso(event.start, 1))}`,
      `SUMMARY:${escapeIcsText(event.summary)}`,
      `DESCRIPTION:${escapeIcsText(event.description)}`,
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldIcsLine).join('\r\n');
}

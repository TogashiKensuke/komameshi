import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// ソースに**日本語・英数字以外の文字**が紛れ込んでいないか検査する。
//
// なぜ要るか（2つあり、後者のほうが重い）:
// 1. 日本語入力で書いていると、キリル文字やハングルが1文字だけ混ざることがある
//    （2026-08-04 の作業中に4件出した。実例をここに書くとこのテスト自身が検出対象になるので書かない）。
//    見た目が似ているので目視レビューを通り抜け、型検査もテストも通り、
//    **本番の記事本文に出て初めて読者が気づく**という壊れ方をする
// 2. **不可視文字**（ゼロ幅スペース・双方向制御など）は、見た目が無いぶん目視で絶対に見つからない。
//    とくに U+202E（RIGHT-TO-LEFT OVERRIDE）はソースの見え方と実際の解釈を食い違わせられるので
//    （Trojan Source）、対価リンクを扱うこのリポジトリでは通してはならない
//
// 当初 U+00A0-U+00FF と U+2000-U+206F を丸ごと許していたため、NBSP・SOFT HYPHEN・ZWSP・
// WORD JOINER・双方向制御が全て素通りしていた（reviewer が変異注入で実証 2026-08-04）。

const SRC = fileURLToPath(new URL('..', import.meta.url));
// src/ に加えて scripts/ も走査する（記事本文と同じくビルドスクリプトにも混入する）。
const EXTRA_DIRS = [fileURLToPath(new URL('../../scripts', import.meta.url))];
const EXTENSIONS = ['.ts', '.tsx', '.astro', '.css', '.json', '.mjs'];

/**
 * 許可する文字の範囲。**コードポイントの数値で書く**——境界に生の文字を使うと、不可視文字が
 * 境界そのものに紛れても diff で判読できない（craftsman 指摘 2026-08-04）。
 * 用途を1行で説明できない範囲は足さないこと。
 */
const ALLOWED_RANGES: readonly (readonly [number, number, string])[] = [
  [0x09, 0x0a, 'タブ・改行'],
  [0x0d, 0x0d, '復帰'],
  [0x20, 0x7e, 'ASCII 印字可能'],
  // Latin-1 補助は範囲で許さず、実際に使っている記号だけを個別に通す
  // （NBSP U+00A0 や SOFT HYPHEN U+00AD を巻き込まないため）。
  [0x00a7, 0x00a7, '節記号（spec の節参照で多用）'],
  [0x00d7, 0x00d7, '乗算記号（UI の削除ボタン・寸法表記）'],
  [0x00f7, 0x00f7, '除算記号（計算式の説明）'],
  [0x2010, 0x2027, '約物（ダッシュ・引用符・三点リーダ）'],
  [0x2030, 0x205e, '約物（‰ † ※ など）'],
  [0x2190, 0x21ff, '矢印'],
  [0x2264, 0x2265, '不等号（境界条件の説明）'],
  [0x2282, 0x2282, '部分集合（テスト名の集合関係）'],
  [0x2460, 0x24ff, '囲み英数'],
  [0x25a0, 0x25ff, '幾何学記号'],
  [0x2600, 0x27bf, '記号・装飾'],
  [0x3000, 0x303f, '全角空白・句読点・括弧'],
  [0x3040, 0x309f, 'ひらがな'],
  [0x30a0, 0x30ff, 'カタカナ'],
  [0x4e00, 0x9fff, '漢字'],
  [0xfeff, 0xfeff, 'BOM（lib/download.ts が CSV 出力用に持つ定数）'],
  [0xff00, 0xffef, '全角英数・全角記号・半角カナ'],
];

const hex = (code: number) => `\\u{${code.toString(16)}}`;
const ALLOWED = new RegExp(
  `[${ALLOWED_RANGES.map(([from, to]) => `${hex(from)}-${hex(to)}`).join('')}]`,
  'u',
);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = `${dir}/${entry}`;
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return EXTENSIONS.some((ext) => entry.endsWith(ext)) ? [full] : [];
  });
}

describe('ソースの文字種', () => {
  const files = [SRC, ...EXTRA_DIRS].flatMap(sourceFiles);

  it('走査対象が十分にある（パスの取り違えで空振りしていない）', () => {
    expect(files.length).toBeGreaterThan(30);
  });

  it('日本語・英数字以外の文字（キリル文字・ハングル等）が混ざっていない', () => {
    const found: string[] = [];
    for (const file of files) {
      const lines = readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, index) => {
        for (const char of line) {
          if (!ALLOWED.test(char)) {
            const code = char.codePointAt(0)?.toString(16).padStart(4, '0');
            found.push(`${file.replace(SRC, 'src/')}:${index + 1} (U+${code})`);
          }
        }
      });
    }
    expect(found).toEqual([]);
  });

  // 検出器が空振りしていないことの確認。上のテストは「見つからない」を assert するので、
  // 正規表現が壊れて何も弾かなくなっても緑になる。
  it('検出すべき文字を実際に弾く', () => {
    for (const [label, code] of [
      ['キリル小文字', 0x0430],
      ['ハングル', 0xbb3c],
      ['ギリシャ小文字', 0x03b1],
      ['NBSP', 0x00a0],
      ['SOFT HYPHEN', 0x00ad],
      ['ZERO WIDTH SPACE', 0x200b],
      ['WORD JOINER', 0x2060],
      ['RIGHT-TO-LEFT OVERRIDE', 0x202e],
      ['LEFT-TO-RIGHT ISOLATE', 0x2066],
    ] as const) {
      expect(ALLOWED.test(String.fromCodePoint(code)), `${label} を弾けていない`).toBe(false);
    }
  });

  it('許可すべき文字は通す（厳しすぎて実用に耐えないことがない）', () => {
    for (const char of ['a', '1', '＝', 'あ', 'ア', '漢', '。', '「', '↗', '※', '—', '﻿']) {
      expect(ALLOWED.test(char), `${char} を弾いている`).toBe(true);
    }
  });
});

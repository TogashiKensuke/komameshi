// 農林水産省「食事バランスガイド つ（SV）早見表」PDF から src/data/dishes.json を生成する。
//
//   pnpm dishes:extract <PDFのパス>
//   （PDF: https://www.maff.go.jp/j/balance_guide/pdf/sv_table.pdf ／リポジトリには置かない）
//
// なぜ手入力でなくスクリプトなのか: 100行の数値を手で写すと転記事故が起き、しかも起きたことに
// 気づけない。機械抽出にして「再生成して差分が出ないこと」を検証手段にする（generate-icons.mjs と同じ方針）。
// 抽出結果の値そのものは src/core/dishes.test.ts のピン留めが継続的な防波堤になる。
//
// 抽出方法: PDF の Flate 圧縮ストリームを展開し、フォントの ToUnicode CMap で本文を復号したうえで、
// 「連番・料理名・4区分の整数・kcal」の並びを厳密パースする。連番が 1..N で欠けないこと、各行が
// ちょうど5整数を持つことを検証し、ひとつでも崩れたら異常終了する（黙って一部だけ書き出さない）。
//
// kcal は原典にあるが **JSON には書き出さない**（「栄養素計算をしない」がツールの差別化。殿判断 2026-08-03）。
// --with-kcal を付けると含められる。判断を変えるときはこのフラグで入れ直せる。
import fs from 'node:fs';
import zlib from 'node:zlib';

/** 原典の節見出し → データ上のジャンル。genre はここだけが出所で、実装者が料理を主観分類していない。 */
const GENRE_HEADINGS = { '和　食': 'washoku', '洋　食': 'yoshoku', '中　華': 'chuka' };
/** 原典の列順。表の左から 主食、副菜、主菜、牛乳・乳製品 が並び、最後が kcal。 */
const COLUMNS = ['shushoku', 'fukusai', 'shusai', 'milk'];
const VALUES_PER_ROW = COLUMNS.length + 1;

/** PDF 内の「N 0 obj ... stream ... endstream」を走査し、展開できたストリームを返す。 */
function inflateStreams(buf) {
  const streams = [];
  const text = buf.toString('latin1');
  for (const match of text.matchAll(/\d+\s+0\s+obj/g)) {
    const start = buf.indexOf('stream', match.index);
    if (start === -1) continue;
    const endObj = buf.indexOf('endobj', match.index);
    if (endObj !== -1 && start > endObj) continue;
    let from = start + 'stream'.length;
    if (buf[from] === 0x0d) from++;
    if (buf[from] === 0x0a) from++;
    const to = buf.indexOf('endstream', from);
    if (to === -1) continue;
    try {
      streams.push(zlib.inflateSync(buf.subarray(from, to)).toString('latin1'));
    } catch {
      // 画像など Flate でないストリームは本文に関係しないので読み飛ばす。
    }
  }
  return streams;
}

/**
 * 全フォントの ToUnicode CMap を1つに畳んで、グリフコード → 文字 の対応を作る。
 *
 * **同じコードに別の文字が来たら throw する**。サブセットフォントは低位コードを再利用するので、
 * 先勝ちで畳むと後続フォントの文字が黙って別字に化ける。例外にならず「もっともらしいが違う」
 * データが出るのが最悪なので、衝突は失敗として扱う（reviewer 指摘 2026-08-03）。
 */
function buildCMap(streams) {
  const cmap = new Map();
  for (const stream of streams) {
    if (!stream.includes('beginbfchar')) continue;
    for (const block of stream.split('beginbfchar').slice(1)) {
      const body = block.split('endbfchar')[0];
      for (const pair of body.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) {
        const code = parseInt(pair[1], 16);
        let unicode = '';
        for (let i = 0; i < pair[2].length; i += 4) {
          unicode += String.fromCharCode(parseInt(pair[2].slice(i, i + 4), 16));
        }
        const existing = cmap.get(code);
        if (existing !== undefined && existing !== unicode) {
          throw new Error(
            `グリフコード 0x${code.toString(16)} が「${existing}」と「${unicode}」に二重定義されている` +
              '（フォントごとに CMap を分けて復号する必要がある）',
          );
        }
        cmap.set(code, unicode);
      }
    }
  }
  if (cmap.size === 0) throw new Error('ToUnicode CMap が1件も取れなかった（PDF の構造が変わった可能性）');
  return cmap;
}

/** 本文ストリームを、描画位置の変化を改行とみなして行の配列へ復号する。 */
function toLines(streams, cmap) {
  // 未マップのコードは黙って落とさず throw する。脱落すると料理名の欠字・数字の桁落ちになり、
  // それでも「もっともらしい」データが出てしまうため（reviewer 指摘 2026-08-03）。
  const decode = (hex) => {
    let out = '';
    for (let i = 0; i + 3 < hex.length; i += 4) {
      const code = parseInt(hex.slice(i, i + 4), 16);
      const char = cmap.get(code);
      if (char === undefined) {
        throw new Error(`グリフコード 0x${code.toString(16)} が CMap に無い（復号すると文字が欠ける）`);
      }
      out += char;
    }
    return out;
  };
  const lines = [];
  for (const stream of streams) {
    if (!/Tj|TJ/.test(stream)) continue;
    let current = '';
    const tokens =
      stream.match(/<[0-9A-Fa-f]+>|\[[^\]]*\]\s*TJ|T\*|-?[\d.]+\s+-?[\d.]+\s+Td|Tj|ET/g) ?? [];
    for (const token of tokens) {
      if (token.endsWith('TJ')) {
        for (const hex of token.match(/<[0-9A-Fa-f]+>/g) ?? []) current += decode(hex.slice(1, -1));
      } else if (token.startsWith('<')) {
        current += decode(token.slice(1, -1));
      } else if (token === 'T*' || token.endsWith('Td') || token === 'ET') {
        if (current.trim()) lines.push(current.trim());
        current = '';
      }
    }
    if (current.trim()) lines.push(current.trim());
  }
  return lines;
}

/** SV の妥当範囲。原典の実測は 1〜5。外れたら列ズレを疑う（原典改訂ならこの上限を見直す）。 */
const SV_MAX = 5;
/** kcal の妥当範囲。原典の実測は 20〜870。SV 列と取り違えると必ずここを外れる。 */
const KCAL_MIN = 20;
const KCAL_MAX = 2000;

/**
 * 行の並びを料理レコードへ。連番が期待値どおり続くことを唯一の同期点にする。
 *
 * **崩れたら即座に throw する**のが要点。連番を見つけたのに続く値が読めないとき黙って読み飛ばすと、
 * 以降の行が全て捨てられたまま「途中まで」のデータで正常終了し、正しい JSON を上書きしてしまう
 * （reviewer 指摘 2026-08-03。実際にこの経路があった）。部分的な成功は失敗として扱う。
 */
function parseRows(lines) {
  const isInt = (value) => /^\d+$/.test(value);
  const rows = [];
  let genre = null;
  let expected = 1;
  for (let i = 0; i < lines.length; i++) {
    const heading = GENRE_HEADINGS[lines[i]];
    if (heading) {
      genre = heading;
      continue;
    }
    // 連番以外の行（見出し・ページ番号など）は同期点でないので読み飛ばす。
    if (!isInt(lines[i]) || Number(lines[i]) !== expected) continue;

    // ここから先は「連番 expected の行が始まった」と確定した位置。以降の不整合は throw する。
    const at = `連番 ${expected}`;
    if (i + VALUES_PER_ROW + 1 >= lines.length) throw new Error(`${at}: 行の途中でデータが尽きた`);
    if (isInt(lines[i + 1])) throw new Error(`${at}: 料理名の位置が数値（列構成の変化を疑う）`);
    if (!genre) throw new Error(`${at}: ジャンル見出しより前に料理が現れた`);

    const values = lines.slice(i + 2, i + 2 + VALUES_PER_ROW);
    if (!values.every(isInt)) throw new Error(`${at}「${lines[i + 1]}」: 数値でない値 ${JSON.stringify(values)}`);

    const sv = {};
    COLUMNS.forEach((category, index) => {
      const value = Number(values[index]);
      if (value > SV_MAX) throw new Error(`${at}「${lines[i + 1]}」: ${category} の SV が ${value}（上限 ${SV_MAX}）`);
      if (value > 0) sv[category] = value;
    });
    if (Object.keys(sv).length === 0) throw new Error(`${at}「${lines[i + 1]}」: 全区分が 0`);

    const kcal = Number(values[COLUMNS.length]);
    if (kcal < KCAL_MIN || kcal > KCAL_MAX) {
      throw new Error(`${at}「${lines[i + 1]}」: kcal が ${kcal}（想定 ${KCAL_MIN}〜${KCAL_MAX}。列ズレを疑う）`);
    }

    rows.push({ name: lines[i + 1], genre, sv, kcal });
    expected++;
    i += VALUES_PER_ROW + 1;
  }

  // 取りこぼしの検出: 連番の一致とは**独立に**、行の形（整数・料理名・整数×5）だけでデータ行を数え直し、
  // 拾えた件数と突き合わせる。連番の行そのものが復号できずループが途中で終わっても、ここで気づける。
  // （最大値で数えると kcal を連番と誤認するので、形で数える。）
  const shaped = lines.filter(
    (line, i) =>
      isInt(line) &&
      i + VALUES_PER_ROW + 1 < lines.length &&
      !isInt(lines[i + 1]) &&
      lines.slice(i + 2, i + 2 + VALUES_PER_ROW).every(isInt),
  ).length;
  if (shaped !== rows.length) {
    throw new Error(`データ行の形をした並びが ${shaped} 件あるのに ${rows.length} 件しか拾えていない`);
  }
  return rows;
}

const [pdfPath, ...flags] = process.argv.slice(2);
if (!pdfPath) {
  console.error('使い方: pnpm dishes:extract <PDFのパス> [--with-kcal]');
  process.exit(1);
}

const streams = inflateStreams(fs.readFileSync(pdfPath));
const rows = parseRows(toLines(streams, buildCMap(streams)));

if (rows.length === 0) throw new Error('1件も抽出できなかった（PDF の構造が変わった可能性）');
const names = new Set(rows.map((row) => row.name));
if (names.size !== rows.length) throw new Error('料理名が重複している');

const withKcal = flags.includes('--with-kcal');
const out = rows.map(({ name, genre, sv, kcal }) => (withKcal ? { name, genre, sv, kcal } : { name, genre, sv }));
const json = `[\n${out.map((row) => `  ${JSON.stringify(row)}`).join(',\n')}\n]\n`;
fs.writeFileSync(new URL('../src/data/dishes.json', import.meta.url), json, 'utf8');
console.log(`src/data/dishes.json を更新: ${rows.length}品${withKcal ? '（kcal 込み）' : ''}`);

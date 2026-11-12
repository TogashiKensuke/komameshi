import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as programsModule from './affiliate-programs';
import {
  ALL_PROGRAMS,
  KITCHEN_TOOL_PROGRAMS,
  MEAL_DELIVERY_PROGRAMS,
  MERCHANT_LABELS,
  PROGRAM_GROUPS,
  USED_MERCHANTS,
} from './affiliate-programs';
import { affiliatePlacement } from './affiliate';

// アフィリリンクは**壊れても画面上は普通に見える**（リンクは開くが成果が計上されない）。
// 気づく経路が ASP のレポートしかなく、しかも「0件」は「売れていない」と区別がつかない。
// だから機械的に検査できる不変条件はすべてここで固定する。

/**
 * トラッキング識別子を取り出す。A8 は a8mat、レントラックスは idx+dna。
 * **取れなければ throw する**のが要点。以前は null を文字列化して返していたため、
 * href からパラメータを丸ごと落とす（＝報酬が1円も発生しない最悪ケース）と両辺が "null/null" で
 * 一致してテストが通っていた（reviewer 指摘 2026-08-04・変異注入で実証済み）。
 */
function trackingIdOf(url: string): string {
  const params = new URL(url).searchParams;
  const a8mat = params.get('a8mat');
  if (a8mat) return `a8mat=${a8mat}`;
  const idx = params.get('idx');
  const dna = params.get('dna');
  if (idx && dna) return `idx=${idx}&dna=${dna}`;
  throw new Error(`トラッキング識別子が見つからない URL: ${url}`);
}

describe('アフィリエイト案件の素材', () => {
  it('案件が1件以上ある（走査対象を取り違えていないことの確認）', () => {
    expect(ALL_PROGRAMS.length).toBeGreaterThan(0);
  });

  it('href が https（http だと混在コンテンツで遷移がブラウザ依存になる）', () => {
    for (const entry of ALL_PROGRAMS) {
      expect(entry.href.startsWith('https://'), `${entry.slug} の href が https でない`).toBe(true);
    }
  });

  it('href にトラッキング識別子が必ず入っている（欠けると成果が1円も発生しない）', () => {
    for (const entry of ALL_PROGRAMS) {
      expect(() => trackingIdOf(entry.href), `${entry.slug}`).not.toThrow();
    }
  });

  it('ASP のホストが merchant と一致する（貼り間違いの検知）', () => {
    // 前方一致でなくドット付きの後方一致にする。'a8.net' だと 'pxa8.net'（ドット落ちのタイプミスで、
    // 第三者が取得しうるドメイン）を通してしまう（reviewer 指摘 2026-08-04）。
    const expectedHost = { a8: '.a8.net', rentracks: '.rentracks.jp' } as const;
    for (const entry of ALL_PROGRAMS) {
      const host = new URL(entry.href).hostname;
      expect(host.endsWith(expectedHost[entry.merchant]), `${entry.slug}: ${host}`).toBe(true);
    }
  });

  it('slug は ascii の小文字・数字・ハイフンのみ（GA4 の集計キーと placement に使う）', () => {
    for (const entry of ALL_PROGRAMS) {
      expect(entry.slug, `${entry.name} の slug`).toMatch(/^[a-z0-9-]+$/);
    }
  });

  it('slug・href・トラッキング識別子が重複しない（同一素材の二重掲載は成果の帰属を壊す）', () => {
    const slugs = ALL_PROGRAMS.map((entry) => entry.slug);
    expect(new Set(slugs).size, 'slug の重複').toBe(slugs.length);
    const hrefs = ALL_PROGRAMS.map((entry) => entry.href);
    expect(new Set(hrefs).size, 'href の重複').toBe(hrefs.length);
    // URL 全体の一致だけでは「別 URL だが a8mat が同一」（素材コピペの典型）を拾えない。
    const ids = ALL_PROGRAMS.map((entry) => trackingIdOf(entry.href));
    expect(new Set(ids).size, `トラッキング識別子の重複: ${ids}`).toBe(ids.length);
  });

  it('同じ広告主を2本同時に掲載しない（単価の高い側へ寄せる）', () => {
    // コープデリはレントラックス（資料請求）と A8（お試し）の両方に案件がある。両方貼ると
    // 読者には同じサービスが2回出て、成果も分散する。A8 側は 2026-08-07 に審査落ちで現在は1本だけだが、
    // 再申請が通ればここが落ちて判断を強制する。
    const advertisers = ALL_PROGRAMS.map((entry) => entry.advertiser);
    expect(new Set(advertisers).size, `重複: ${advertisers}`).toBe(advertisers.length);
  });

  it('全案件に「向かない条件」がある（リンク先だけ欠点が無い状態を作らない）', () => {
    for (const entry of ALL_PROGRAMS) {
      expect(entry.notFor.trim().length, `${entry.slug} の notFor が空`).toBeGreaterThan(10);
    }
  });

  it('「向かない条件」が全案件で同一文言になっていない（識別力がある）', () => {
    // 「通販なので試し持ちができません」は全10件に等しく当てはまり、その案件固有の欠点を1つも
    // 述べていなかった（devil 指摘 2026-08-04）。欠点欄が埋まっているのに、いちばん重い欠点を
    // 回避している状態を落とす。
    const texts = ALL_PROGRAMS.map((entry) => entry.notFor);
    expect(new Set(texts).size, '同じ notFor を複数案件が使っている').toBe(texts.length);
  });

  it('価格に触れた「向かない条件」が1件以上ある', () => {
    // 本文が「費用は確実に上がり」と書いているのに、リンクに添える notFor からは全件で価格が
    // 消えていた。欠点の「有無」ではなく「軸」が本文とリンク近傍で入れ替わっていた（devil 指摘）。
    const withPrice = ALL_PROGRAMS.filter((entry) => /価格|単価|費用|高価/.test(entry.notFor));
    expect(withPrice.length, '価格軸の notFor が1件も無い').toBeGreaterThan(0);
  });

  it('表示名と説明が空でない', () => {
    for (const entry of ALL_PROGRAMS) {
      expect(entry.name.trim().length, `${entry.slug} の name`).toBeGreaterThan(0);
      expect(entry.gloss.trim().length, `${entry.slug} の gloss`).toBeGreaterThan(0);
    }
  });

  it('全案件が placement を組み立てられる（使えない文字が混ざっていない）', () => {
    for (const entry of ALL_PROGRAMS) {
      expect(affiliatePlacement('/side-dishes/', entry.slug)).toMatch(/^[a-z0-9-]+:[a-z0-9-]+$/);
    }
  });
});

// 記事が前提にしている案件の顔ぶれ。**掲載場所ごとに1件以上あること**だけを固定し、
// 個々の顔ぶれは pin しない（審査中の案件が順次入るたびにテストを書き換えることになるため）。
describe('掲載場所と案件の対応', () => {
  it('各掲載場所に案件がある（記事に節だけあって中身が空、を防ぐ）', () => {
    expect(MEAL_DELIVERY_PROGRAMS.length, '/side-dishes の宅配・キット').toBeGreaterThan(0);
    expect(KITCHEN_TOOL_PROGRAMS.length, '/kitchen-tools の道具').toBeGreaterThan(0);
  });

  it('案件グループが漏れなく PROGRAM_GROUPS に登録されている', () => {
    // 手で連結していたときは、登録し忘れたグループが https 検査も notFor 必須も advertiser 一意も
    // すり抜け、しかも USED_MERCHANTS に出ないのでプラポリに未開示のまま公開される経路があった
    // （reviewer が変異注入で実証 2026-08-04）。module の export を走査して登録漏れを落とす。
    const isProgramArray = (value: unknown): boolean =>
      Array.isArray(value) &&
      value.length > 0 &&
      value.every((entry) => typeof entry === 'object' && entry !== null && 'slug' in entry);
    const exported = Object.entries(programsModule)
      .filter(([name, value]) => name !== 'ALL_PROGRAMS' && isProgramArray(value))
      .map(([name]) => name);
    const registered = Object.values(PROGRAM_GROUPS);
    for (const name of exported) {
      const value = (programsModule as Record<string, unknown>)[name];
      expect(
        registered.some((group) => group === value),
        `${name} が PROGRAM_GROUPS に登録されていない（プラポリの ASP 開示から漏れる）`,
      ).toBe(true);
    }
  });

  it('宅配・キットに全国対応の受け皿がある（エリア限定案件だけにしない）', () => {
    // 生協・コープ系は対象エリア外の読者が必ず出る。全国対応の選択肢が無いと、
    // その読者に出せる出口がゼロになる。
    const nationwide = MEAL_DELIVERY_PROGRAMS.filter((entry) => !entry.areaLimited);
    expect(nationwide.length).toBeGreaterThan(0);
  });

  it('エリア限定は areaLimited フラグで表す（本文の文言に依存しない）', () => {
    // 以前は「生協の label に『エリア』が含まれる」を pin していたが、これは「エリア制限があるのは
    // 生協だけ」という**未検証の仮定をテスト化**したもので、他社に制限があっても緑だった
    // （devil 指摘 2026-08-04）。フラグにすると案件追加時に判断が強制される。
    const limited = ALL_PROGRAMS.filter((entry) => entry.areaLimited);
    expect(limited.map((entry) => entry.slug)).toEqual(['coop-takuhai']);
  });
});

describe('affiliatePlacement', () => {
  it('ページ href と案件 slug から組む', () => {
    expect(affiliatePlacement('/kitchen-tools/', 'ziptop')).toBe('kitchen-tools:ziptop');
    expect(affiliatePlacement('/side-dishes/', 'kit-oisix')).toBe('side-dishes:kit-oisix');
  });

  it('ルートは home に落とす', () => {
    expect(affiliatePlacement('/', 'ziptop')).toBe('home:ziptop');
  });

  it('日本語やコロンを含む値は throw（GA4 の次元値を壊さない）', () => {
    // 当初 side-dishes 側が日本語の表示名から placement を組んでいた。表示名を推敲で直すと
    // GA4 上は別の枠になり時系列が切れる（craftsman [CRITICAL] 2026-08-04）。
    expect(() => affiliatePlacement('/side-dishes/', 'シェフの無添つくりおき')).toThrow(/使えない文字/);
    expect(() => affiliatePlacement('/side-dishes/', 'KISEKI:')).toThrow(/使えない文字/);
  });
});

// プライバシーポリシーは「誰に何のリクエストが飛ぶか」を述べる唯一の文書。ページ冒頭の PR 表記は
// 景表法上の判別可能性しか担わないので、ここが実態と違うのは記載漏れではなく虚偽記載になる。
// 実際、A8・レントラックスへのリンクを8本置いた状態で、開示されているのは Amazon（リンク0本）だけ
// という状態になっていた（devil [FUNDAMENTAL] 2026-08-04）。ASP を足したら必ずここが落ちる。
describe('プライバシーポリシーの第三者開示', () => {
  const privacySource = readFileSync(
    fileURLToPath(new URL('../pages/privacy.astro', import.meta.url)),
    'utf8',
  );

  it('使っている ASP すべてに表示名がある', () => {
    expect(USED_MERCHANTS.length).toBeGreaterThan(0);
    for (const merchant of USED_MERCHANTS) {
      expect(MERCHANT_LABELS[merchant], `${merchant} の表示名が無い`).toBeTruthy();
    }
  });

  it('プラポリがデータから列挙している（手書きに戻すと落ちる）', () => {
    // **これはソース上の検査にすぎない**。import 行だけで満たせてしまうので、
    // 「実際に開示されているか」は scripts/check-dist.mjs がビルド出力で確かめる
    // （手書き <li> に戻す変異が緑で通った。reviewer 実証 2026-08-04）。
    expect(privacySource).toMatch(/USED_MERCHANTS\.map/);
  });
});

import { readFileSync, readdirSync } from 'node:fs';
import { sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// ページ（.astro）どうしの組み合わせ規約を、ソースを読んで機械的に確かめる。
// 個々の .astro には単体テストが無いので、「複数コンポーネントの同居」のような
// ファイル内では表現できない制約はここでしか守れない。
//
// **src/pages/ に置かないこと**: Astro は src/pages/ 配下の全ファイルをルートとして扱うため、
// テストファイルを置くとビルドがそれをエンドポイントとして評価しようとして失敗する（実際に踏んだ）。

const PAGES_DIR = fileURLToPath(new URL('../pages/', import.meta.url));
// 配下のディレクトリ（pages/dishes/[slug].astro など）も含めて走査する。直下だけだと、料理別ページが
// 規約の対象から黙って外れていた（reviewer 指摘 2026-11-12）。区切りは OS によらず '/' に揃える。
const pageFiles = (readdirSync(PAGES_DIR, { recursive: true }) as string[])
  .map((name) => name.split(sep).join('/'))
  .filter((name) => name.endsWith('.astro'));
const sourceOf = (name: string) => readFileSync(new URL(`../pages/${name}`, import.meta.url), 'utf8');

/**
 * frontmatter と Astro のテンプレートコメントを落とす。
 * これをしないと「提携したら AffiliateLink を差す」のような**手順を書いたコメント**を
 * 実際の使用と誤認する（実際に踏んだ）。
 */
function stripNonMarkup(source: string): string {
  return source.replace(/^---[\s\S]*?\n---/, '').replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, '');
}

/** ページ本文の section 要素を列挙する（このリポジトリは section を入れ子にしていない）。 */
function sectionsOf(source: string): string[] {
  return [...stripNonMarkup(source).matchAll(/<section\b[\s\S]*?<\/section>/g)].map(
    (match) => match[0],
  );
}

describe('読み物ページの構成規約', () => {
  it('.astro が1枚以上ある（走査対象を取り違えていないことの確認）', () => {
    expect(pageFiles.length).toBeGreaterThan(0);
    expect(pageFiles).toContain('dishes/[slug].astro');
  });

  // docs/deploy.md「アフィリエイトの実設置」が正本のルール（殿判断 2026-08-04）。
  // ルールは2度変わっている（購買意図で判断 → ページ全体禁止 → 同一 section 内禁止）。経緯は正本を参照。
  // 現行が section 粒度なのは、AdSense が禁じているのが「広告と本文/リンクの誤認を招く配置」であって
  // アフィリとの同居自体ではないため。裁量を入れずに誤認防止の目的へ直接対応させ、読み物の広告収益も残す。
  // 破ったときのコストが非対称（最悪で AdSense アカウント側の措置）なので、人の注意力に預けない。
  it('AdSlot と AffiliateLink が同じ section に同居しない', () => {
    for (const name of pageFiles) {
      for (const [index, section] of sectionsOf(sourceOf(name)).entries()) {
        const hasAd = /<AdSlot[\s/>]/.test(section);
        const hasAffiliate = /<(AffiliateLink|AffiliateProgramList)[\s/>]/.test(section);
        expect(
          hasAd && hasAffiliate,
          `${name} の ${index + 1} 番目の section に AdSlot と AffiliateLink が同居している` +
            '（docs/deploy.md のルール。広告枠は節の切れ目へ動かすこと）',
        ).toBe(false);
      }
    }
  });

  // ステマ規制（景表法）の PR 明示。ADR-0003 が正本で、リンクが1本も無いうちは開示を出さないが、
  // **差した瞬間から必須**になる。忘れやすいので機械で縛る。
  //
  // **import ではなくマークアップで判定する**。import 行だけを見ていたときは、
  // <AffiliateNotice /> のレンダリング行を消しても import が残るので緑のままだった
  // （reviewer 指摘 2026-08-04・変異注入で実証済み）。落ちる先が景表法の開示表記なので、
  // 静かに壊れる経路としてリンクの欠落より重い。
  it('アフィリ案件を出すページは AffiliateNotice（PR 表記）をマークアップに持つ', () => {
    for (const name of pageFiles) {
      const markup = stripNonMarkup(sourceOf(name));
      const showsPrograms = /<(AffiliateLink|AffiliateProgramList)[\s/>]/.test(markup);
      if (!showsPrograms) continue;
      expect(
        /<AffiliateNotice[\s/>]/.test(markup),
        `${name}: アフィリリンクがあるのに PR 表記が無い（ADR-0003）`,
      ).toBe(true);
    }
  });

  // 案件データにあるのにページから消えた（またはその逆）を落とす。
  // **これはソース上の文字列検査にすぎない**（識別子が書かれているかだけを見る）。
  // 実際に何本描画されたかは scripts/check-dist.mjs がビルド出力で数える。
  it('案件データの掲載先が、実際にページへ描画されている', () => {
    const rendered = pageFiles.map((name) => stripNonMarkup(sourceOf(name))).join('');
    for (const [label, symbol] of [
      ['宅配・キット', 'MEAL_DELIVERY_PROGRAMS'],
      ['調理器具', 'KITCHEN_TOOL_PROGRAMS'],
    ] as const) {
      expect(rendered.includes(`programs={${symbol}}`), `${label}（${symbol}）を描画するページが無い`).toBe(
        true,
      );
    }
  });

  // Amazon の規約指定主文は AffiliateNotice の variant='amazon' で出す。
  // 専用の AmazonNotice.astro は 2026-08-04 に削除済み（開示が二重に出る事故を構造的に消した）。
  // ここでは「開示コンポーネントが AffiliateNotice に一本化されている」ことを確かめる。
  it('開示表記は AffiliateNotice に一本化されている', () => {
    for (const name of pageFiles) {
      const markup = stripNonMarkup(sourceOf(name));
      const notices = [...markup.matchAll(/<(\w*Notice)[\s/>]/g)].map((m) => m[1]);
      for (const notice of notices) {
        expect(notice, `${name}: 開示は AffiliateNotice を使う（${notice} は不可）`).toBe(
          'AffiliateNotice',
        );
      }
    }
  });
});

// 上のルールは「同居していない」を assert するので、走査が空振りしていても緑になる。
// 検出器そのものが働くことを、合成ソースで別に固定する。
describe('sectionsOf（検出器が空振りしないことの確認）', () => {
  const sample = [
    '---',
    "import AdSlot from '../components/AdSlot.astro';",
    '---',
    '<section>',
    '  {/* 提携したら <AffiliateLink> をここへ差す */}',
    '  <p>本文</p>',
    '</section>',
    '<AdSlot unit={X} />',
    '<section>',
    '  <AffiliateLink href="https://example.com" />',
    '</section>',
  ].join('\n');

  it('section を過不足なく拾う', () => {
    expect(sectionsOf(sample)).toHaveLength(2);
  });

  it('コメント内のタグ言及は使用と見なさない', () => {
    expect(/<AffiliateLink[\s/>]/.test(sectionsOf(sample)[0])).toBe(false);
  });

  it('section の外にある AdSlot は、どの section にも属さない', () => {
    for (const section of sectionsOf(sample)) {
      expect(/<AdSlot[\s/>]/.test(section)).toBe(false);
    }
  });

  it('実タグは拾う（常に false を返す壊れた検出器でない）', () => {
    expect(/<AffiliateLink[\s/>]/.test(sectionsOf(sample)[1])).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { CONTENT_UPDATED, articleJsonLd, breadcrumbJsonLd, jsonLdGraph, websiteJsonLd } from './seo';

// このファイルが存在する理由: 2026-08-03 に「更新日を上げると既存記事の公開日まで前へずれる」事故が
// あり、原因は articleJsonLd が datePublished の既定値に CONTENT_UPDATED を使っていたこと。修正時に
// nav.test.ts へ「PAGES.*.published が動かない」ピンを足したが、あれは**入力値**を固定しただけで、
// articleJsonLd がその値を実際に出力するかは誰も見ていなかった。実際 `datePublished` を
// `CONTENT_UPDATED` に差し戻すミューテーションは 389 テストを全て通過した（reviewer 指摘 2026-08-04）。
// ガードを事故現場そのものに置く。
describe('articleJsonLd', () => {
  const jsonLd = (published: string) =>
    articleJsonLd('見出し', '説明', published) as Record<string, unknown>;

  it('渡した公開日をそのまま datePublished に出す（既定値に流されない）', () => {
    expect(jsonLd('2026-01-01').datePublished).toBe('2026-01-01');
    expect(jsonLd('2026-07-03').datePublished).toBe('2026-07-03');
  });

  it('dateModified は共通の更新日（CONTENT_UPDATED）', () => {
    expect(jsonLd('2026-01-01').dateModified).toBe(CONTENT_UPDATED);
  });

  it('公開日と更新日は独立に動く（片方がもう片方を上書きしない）', () => {
    // 事故そのものの形。CONTENT_UPDATED と必ず違う日付を**計算で**作る
    // （リテラル固定だと CONTENT_UPDATED がその日付になった瞬間にコードが正しいまま落ちる。
    //  reviewer 指摘 2026-08-04）。
    const otherYear = `${Number(CONTENT_UPDATED.slice(0, 4)) - 1}${CONTENT_UPDATED.slice(4)}`;
    const result = jsonLd(otherYear);
    expect(result.datePublished).toBe(otherYear);
    expect(result.datePublished).not.toBe(result.dateModified);
  });

  it('datePublished は必須引数（既定値を復活させない）', () => {
    // 2026-08-03 の事故の実体は「返す値」ではなく**既定値のある署名**だった。テストは常に
    // 第3引数を渡すので、既定値を戻すミューテーションは値のアサートでは生存する（reviewer 実測）。
    // 引数個数を固定して署名そのものを縛る。
    expect(articleJsonLd.length).toBe(3);
  });

  it('リッチリザルトに要る骨組みを欠かさない（author・publisher・言語・型）', () => {
    const result = jsonLd('2026-01-01');
    expect(result['@type']).toBe('Article');
    expect(result.inLanguage).toBe('ja');
    expect(result.headline).toBe('見出し');
    expect(result.description).toBe('説明');
    // author / publisher が無い Article はリッチリザルトを生まない（seo.ts の doc 参照）。
    expect(result.author).toMatchObject({ '@type': 'Organization', name: 'gatowostudio' });
    expect(result.publisher).toMatchObject({ '@type': 'Organization', name: 'gatowostudio' });
  });

  it('CONTENT_UPDATED は ISO 日付', () => {
    expect(CONTENT_UPDATED).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('articleJsonLd の更新日（料理別ページなど CONTENT_UPDATED より後に公開したページ）', () => {
  it('公開日が CONTENT_UPDATED より後なら、更新日は公開日（更新日が公開日より前にならない）', () => {
    const later = `${Number(CONTENT_UPDATED.slice(0, 4)) + 1}${CONTENT_UPDATED.slice(4)}`;
    const result = articleJsonLd('見出し', '説明', later) as Record<string, string>;
    expect(result.dateModified).toBe(later);
  });
});

describe('breadcrumbJsonLd / websiteJsonLd / jsonLdGraph（#40）', () => {
  const site = new URL('https://example.test');

  it('パンくずは 1 始まりの position と絶対 URL を持つ', () => {
    const result = breadcrumbJsonLd(
      [
        { name: 'ホーム', href: '/' },
        { name: '記事', href: '/guide/' },
      ],
      site,
    ) as { itemListElement: { position: number; item: string; name: string }[] };
    expect(result.itemListElement).toEqual([
      { '@type': 'ListItem', position: 1, name: 'ホーム', item: 'https://example.test/' },
      { '@type': 'ListItem', position: 2, name: '記事', item: 'https://example.test/guide/' },
    ]);
  });

  it('WebSite はトップの絶対 URL とサイト名を持つ', () => {
    const result = websiteJsonLd(site) as Record<string, unknown>;
    expect(result['@type']).toBe('WebSite');
    expect(result.url).toBe('https://example.test/');
    expect(result.name).toBe('komameshi');
  });

  it('@graph は各ノードの @context を外側の1つに寄せ、中身は保つ', () => {
    const graph = jsonLdGraph(articleJsonLd('見出し', '説明', '2026-01-01'), websiteJsonLd(site)) as {
      '@context': string;
      '@graph': Record<string, unknown>[];
    };
    expect(graph['@context']).toBe('https://schema.org');
    expect(graph['@graph'].map((node) => node['@type'])).toEqual(['Article', 'WebSite']);
    expect(graph['@graph'].every((node) => !('@context' in node))).toBe(true);
    expect(graph['@graph'][0].headline).toBe('見出し');
  });
});

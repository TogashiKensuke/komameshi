import { describe, expect, it } from 'vitest';
import { isValidMeasurementId } from './analytics';
import { readRepoSource } from './test-support';

// netlify.toml の本番 env（#27）。キーを打ち間違えると env が読めず、広告も計測も出ないまま
// check-dist は「計測していない・開示もしていない」で整合して緑になる（完全に無音の計測ゼロ）。
// `assertMeasurementIdShape` はキーが読めた場合しか働かないので、キー名そのものをここで縛る。
//
// 正本は src/env.d.ts の ImportMetaEnv（PUBLIC_ な env を足したら必ず書く約束の場所）。
// .env.example は手元の開発用で本番の取りこぼしには関係しないので突き合わせない。

/** TOML の1セクション（`[name]` から次の `[` まで）の `KEY = "value"` を読む。値の型は文字列のみ想定。 */
function tomlSection(source: string, name: string): Map<string, string> {
  // 見出しは行頭から探す（コメントに同じ文字列が書かれていても、そこを読み始めにしない）。
  const escaped = name.replace(/[.[\]]/g, (ch) => `\\${ch}`);
  const header = new RegExp(`^\\[${escaped}\\][ \\t]*\\r?$`, 'm').exec(source);
  if (!header) throw new Error(`netlify.toml に [${name}] が無い`);
  const body = source.slice(header.index + header[0].length).split(/^\s*\[/m)[0];
  const entries = new Map<string, string>();
  for (const line of body.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*"([^"]*)"\s*(#.*)?$/);
    if (match) entries.set(match[1], match[2]);
  }
  return entries;
}

/** src/env.d.ts の ImportMetaEnv が宣言する PUBLIC_ キー。 */
function declaredPublicEnvKeys(): Set<string> {
  const source = readRepoSource('src/env.d.ts');
  const block = source.slice(source.indexOf('interface ImportMetaEnv'), source.indexOf('interface ImportMeta {'));
  return new Set([...block.matchAll(/readonly\s+(PUBLIC_[A-Z0-9_]+)\??:/g)].map((m) => m[1]));
}

const production = tomlSection(readRepoSource('netlify.toml'), 'context.production.environment');
const declared = declaredPublicEnvKeys();

describe('netlify.toml の本番 env（#27）', () => {
  it('読み取りの前提: どちらにもキーがある（パーサの空振りで全テストが素通りしない）', () => {
    expect(production.size).toBeGreaterThan(0);
    expect(declared.size).toBeGreaterThan(0);
  });

  it('本番のキーはすべて env.d.ts に宣言されている（打ち間違い・未知のキーを落とす）', () => {
    for (const key of production.keys()) {
      expect(declared.has(key), `${key} は env.d.ts に無い（打ち間違い？）`).toBe(true);
    }
  });

  it('env.d.ts の公開 env はすべて本番に置かれている（止めるときもキーは残して値を空にする）', () => {
    for (const key of declared) {
      expect(production.has(key), `${key} が netlify.toml の本番 env に無い`).toBe(true);
    }
  });

  it('GA4 測定 ID は空（停止中）か、正しい形', () => {
    const id = production.get('PUBLIC_GA4_MEASUREMENT_ID') ?? '';
    expect(id === '' || isValidMeasurementId(id), `測定 ID の形が違う: ${id}`).toBe(true);
  });

  it('AdSense の slot は空（停止中）か、数字だけ', () => {
    for (const key of ['PUBLIC_ADSENSE_SLOT_ARTICLE', 'PUBLIC_ADSENSE_SLOT_APP']) {
      const slot = production.get(key) ?? '';
      expect(slot === '' || /^\d+$/.test(slot), `${key} が数字列でない: ${slot}`).toBe(true);
    }
  });
});

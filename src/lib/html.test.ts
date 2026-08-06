import { describe, expect, it } from 'vitest';
import { jsonForScript } from './html';

// 切り出した経緯は html.ts の冒頭。ここでは埋め込みが破れないことだけを固定する。

describe('jsonForScript', () => {
  it('通常の値は JSON.stringify と同じ', () => {
    expect(jsonForScript({ a: 1 })).toBe('{"a":1}');
    expect(jsonForScript('G-ABC123')).toBe('"G-ABC123"');
  });

  it('</script を含む値でも script 要素を閉じさせない', () => {
    const escaped = jsonForScript('</script><script>alert(1)</script>');
    expect(escaped).not.toContain('</script');
    expect(escaped).not.toContain('<');
    expect(escaped).not.toContain('>');
  });

  it('< > & を \\uXXXX へ逃がす', () => {
    expect(jsonForScript('<')).toBe('"\\u003c"');
    expect(jsonForScript('>')).toBe('"\\u003e"');
    expect(jsonForScript('&')).toBe('"\\u0026"');
  });

  it('逃がしても JSON としては同じ値のまま（表示が変わらない）', () => {
    const original = { name: 'a<b>c&d', nested: ['</script>'] };
    expect(JSON.parse(jsonForScript(original))).toEqual(original);
  });

  it('入れ子の値・配列の中まで効く', () => {
    expect(jsonForScript({ deep: { list: ['</script>'] } })).not.toContain('<');
  });

  it('JSON.stringify が string を返さない値でも落ちない', () => {
    // undefined / 関数 / symbol は stringify が undefined を返すため、素で replace すると TypeError。
    expect(jsonForScript(undefined)).toBe('null');
    expect(jsonForScript(() => 1)).toBe('null');
  });
});

// HTML へ値を埋め込むときのエスケープの正本。
//
// なぜ切り出したか: 同じ3連 replace を複数のモジュールがそれぞれ持っていた。片方だけ直すと、
// もう片方は**HTML が壊れるのではなく埋め込みが破れる**という気づきにくい形で残る。

/**
 * 値を `<script>` の raw text へ安全に埋める。
 *
 * `JSON.stringify` は HTML をエスケープしないので、データに `</script` が紛れると script 要素が
 * そこで閉じてしまう。`< > &` を `\uXXXX` へ逃がす（JSON/JS の文字列としては同じ値のまま）。
 * `set:html` も同様にエスケープしないため、Astro 側では防げない。
 */
export function jsonForScript(value: unknown): string {
  // JSON.stringify は undefined・関数・symbol に対して string ではなく undefined を返すため、
  // そのまま .replace すると TypeError になる。埋め込み先は JS なので null へ畳む。
  const json = JSON.stringify(value) ?? 'null';
  return json.replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

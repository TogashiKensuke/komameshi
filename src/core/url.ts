// URL の妥当性ユーティリティ（#14 レシピ参考URL）。フレームワーク非依存・副作用なし。
// リンク化は http/https のみ許可し、javascript: 等の危険なスキームを表示リンクから排除する。

/**
 * http/https の絶対URLか（表示リンクにしてよいか）。パース不能・別スキームは false。
 * 認証情報埋め込み（https://user:pass@host）はフィッシング・誤認の表面なのでリンク化しない。
 */
export function isValidHttpUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return (
    (url.protocol === 'http:' || url.protocol === 'https:') && url.username === '' && url.password === ''
  );
}

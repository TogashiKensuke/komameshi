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

/** レシピ参考URL入力の最大長。EntryForm（追加）と EntryRow（編集）の maxLength で共有する。 */
export const RECIPE_URL_MAX_LENGTH = 2000;

/** レシピURL入力を保存値へ正規化: trim して空なら undefined（'' を残さず「未設定=undefined」に統一）。 */
export function normalizeRecipeUrl(raw: string): string | undefined {
  return raw.trim() || undefined;
}

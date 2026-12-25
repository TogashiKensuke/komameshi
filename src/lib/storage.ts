// localStorage の薄いラッパ。プライベートモード/無効環境で throw する保証を一箇所に集約し、
// 各利用者が try/catch を再実装しないようにする。
// 利用者: persistence（plan・退避）／sync（同期コード・読み取れなかった保存の記録）／install（誘導の既読）／DisclaimerNotice.astro（免責の既読）。
// 書き込みの成否を見る/見ないは用途で分かれる。**見ない側は `void writeLocal(...)` と書き、
// 「意図して捨てた」ことをコードに残すこと**（見落としと区別できないため）。
export function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * 書けたら true、容量超過・localStorage 無効（プライベートモード等）なら false。
 * ここで握り潰さず成否を返すのは、失敗を「知らせるかどうか」を呼び出し側に選ばせるため。
 * 保存が黙って失敗し続けると、利用者は入力できているつもりのままリロードで全て失う。
 * 用途で重みが違う: plan・同期コードは失われると復旧不能なので伝える／既読フラグの類は再表示されるだけなので捨ててよい。
 * 注意: true は setItem が例外を投げなかったことしか保証しない（書けたように見えて後で退避される環境はある）。
 */
export function writeLocal(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function removeLocal(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // 無効環境では消す対象も無いので無視。
  }
}

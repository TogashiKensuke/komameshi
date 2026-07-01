// localStorage の薄いラッパ。プライベートモード/無効環境で throw する保証を一箇所に集約し、
// persistence / install / （#6 P4 の同期コード）が各自 try/catch を再実装しないようにする。
export function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeLocal(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 容量超過・localStorage 無効時の保存失敗は致命的でないので黙って無視する。
  }
}

export function removeLocal(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // 無効環境では消す対象も無いので無視。
  }
}

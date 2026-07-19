import { readLocal, writeLocal } from './storage';

// PWA インストール誘導の判定（#5 P3）。判定は純粋関数に切り出してテスト可能にする。
export type InstallHint = 'none' | 'android' | 'ios';

export interface InstallEnv {
  /** 既にインストール済み（standalone 起動）。 */
  isStandalone: boolean;
  /** iOS（Safari は beforeinstallprompt が出ないので共有からの追加を案内する）。 */
  isIos: boolean;
  /** Android/Chrome が beforeinstallprompt を渡してきたか。 */
  hasDeferredPrompt: boolean;
  /** ユーザーが「あとで/閉じる」で誘導を消したか。 */
  dismissed: boolean;
}

/**
 * どのインストール誘導を出すか。
 * 既にインストール済み / 誘導を消した場合は出さない。Android は自前バナー、iOS は共有手順を案内。
 */
export function decideInstallHint(env: InstallEnv): InstallHint {
  if (env.dismissed || env.isStandalone) return 'none';
  if (env.hasDeferredPrompt) return 'android';
  if (env.isIos) return 'ios';
  return 'none';
}

const DISMISS_KEY = 'komameshi:install-dismissed';

export function isInstallDismissed(): boolean {
  return readLocal(DISMISS_KEY) === '1';
}

export function dismissInstall(): void {
  // 保存できなくても誘導バナーがまた出るだけなので、成否は意図して捨てる。
  void writeLocal(DISMISS_KEY, '1');
}

// --- 環境判定（ブラウザ API を読む）。純関数 decideInstallHint に渡す InstallEnv を組み立てる材料。 ---

/**
 * 「共有→ホーム画面に追加」で真に PWA 化できる iOS Safari か。
 * iOS Chrome(CriOS)/Firefox(FxiOS)/Edge(EdgiOS) や SNS の in-app webview では当該手順が使えない/
 * 信頼できないので除外する（案内文が「不可能な手順」にならないように）。
 * iPadOS 13+ は UA が Mac 化するのでタッチ点数で iOS デバイスを補正する。
 */
export function isIosSafari(): boolean {
  const ua = navigator.userAgent;
  const isIosDevice =
    /iphone|ipad|ipod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!isIosDevice) return false;
  return !/crios|fxios|edgios|fban|fbav|instagram|line|micromessenger/i.test(ua);
}

/** standalone（ホーム画面から起動＝インストール済み）判定。matchMedia 不在環境でも落ちないよう守る。 */
export function isStandalone(): boolean {
  const byDisplayMode =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  return byDisplayMode || (navigator as { standalone?: boolean }).standalone === true;
}

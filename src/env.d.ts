/// <reference path="../.astro/types.d.ts" />
/// <reference types="astro/client" />

// ビルド時に埋め込む公開 env の一覧。**PUBLIC_ な env を足したら必ずここにも書く**
// （Vite の index signature で型は通ってしまうため、書かないとこの一覧が実態と食い違う）。
// 未設定を許すため optional。固定・公開の定数（AdSense の pub 等）は env に置かず lib 側で定数化する。
interface ImportMetaEnv {
  /** 読み物本文の広告ユニット slot ID（#17）。ダッシュボードで発行。未設定なら広告を出さない。 */
  readonly PUBLIC_ADSENSE_SLOT_ARTICLE?: string;
  /** ツール画面(/app)の広告ユニット slot ID（#15）。読み物とは別ユニット。未設定なら広告を出さない。 */
  readonly PUBLIC_ADSENSE_SLOT_APP?: string;
  /** GA4 測定 ID（lib/affiliate）。未設定ならクリック計測をしない。**loader は未実装**（docs/deploy.md）。 */
  readonly PUBLIC_GA4_MEASUREMENT_ID?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}

// Android/Chrome の「ホーム画面に追加」イベント。標準 lib には無いので宣言する（#5 P3）。
interface BeforeInstallPromptEvent extends Event {
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}
interface WindowEventMap {
  beforeinstallprompt: BeforeInstallPromptEvent;
}

// @vite-pwa/astro の仮想モジュールの型。vite-plugin-pwa は pnpm でネストされ
// トリプルスラッシュ参照が解決できないため、使う分だけ自己完結で宣言する。
// 注意: これは手書きの影(shadow)宣言。@vite-pwa/astro をメジャー更新したら、
// 上流の実契約（pwaInfo.webManifest.linkTag / registerSW シグネチャ）と乖離していないか目視確認すること
// （型は通ってしまい drift を検出できないため）。
declare module 'virtual:pwa-info' {
  export interface PwaInfo {
    pwaInDevEnvironment: boolean;
    webManifest: {
      href: string;
      useCredentials: boolean;
      /** 例: `<link rel="manifest" href="/manifest.webmanifest">` */
      linkTag: string;
    };
  }
  export const pwaInfo: PwaInfo | undefined;
}

declare module 'virtual:pwa-register' {
  export interface RegisterSWOptions {
    immediate?: boolean;
    onNeedRefresh?: () => void;
    onOfflineReady?: () => void;
    onRegisteredSW?: (
      swScriptUrl: string,
      registration: ServiceWorkerRegistration | undefined,
    ) => void;
    onRegisterError?: (error: unknown) => void;
  }
  export function registerSW(
    options?: RegisterSWOptions,
  ): (reloadPage?: boolean) => Promise<void>;
}

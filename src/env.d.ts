/// <reference path="../.astro/types.d.ts" />
/// <reference types="astro/client" />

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

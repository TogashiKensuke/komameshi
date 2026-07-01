import { useEffect, useState } from 'react';
import {
  decideInstallHint,
  dismissInstall,
  isInstallDismissed,
  isIosSafari,
  isStandalone,
} from '../lib/install';

// ホーム画面追加の誘導バナー（#5 P3）。Android は beforeinstallprompt を捕まえて自前ボタンで prompt、
// iOS(Safari) は共有→ホーム画面追加の手順を案内する（spec §8）。
// 表示は engaged（1件でも入力済み＝価値を体験した後）に限る。閉じたら localStorage に記憶して再表示しない。
export function InstallPrompt({ engaged }: { engaged: boolean }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(true); // 初期は非表示、マウント後に判定
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    setDismissed(isInstallDismissed());
    const onBeforeInstall = (e: BeforeInstallPromptEvent) => {
      e.preventDefault(); // 自動ミニインフォバーを抑止し、自前バナーで誘導する
      setDeferredPrompt(e);
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const hint = decideInstallHint({
    isStandalone: installed || isStandalone(),
    isIos: isIosSafari(),
    hasDeferredPrompt: deferredPrompt !== null,
    dismissed,
  });

  if (!engaged || hint === 'none') return null;

  function close() {
    dismissInstall();
    setDismissed(true);
  }

  async function install() {
    const promptEvent = deferredPrompt;
    if (!promptEvent) return;
    setDeferredPrompt(null); // prompt は一度しか呼べないので、await 前に消して二度押しを防ぐ
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === 'accepted') setInstalled(true);
    } catch {
      // prompt が既に消費済み等で失敗しても致命的でないので無視。
    }
  }

  return (
    <div className="install-banner" role="region" aria-label="ホーム画面に追加">
      {hint === 'android' ? (
        <>
          <span>ホーム画面に追加すると、台所や買い物先でもオフラインで使えます。</span>
          <span className="install-actions">
            <button type="button" className="btn-add" onClick={install}>
              追加
            </button>
            <button type="button" className="btn-quiet" onClick={close}>
              閉じる
            </button>
          </span>
        </>
      ) : (
        <>
          <span>
            ホーム画面に追加すると、オフラインでも使えます。共有ボタンから「ホーム画面に追加」を選んでください。
          </span>
          <button type="button" className="btn-quiet" onClick={close}>
            閉じる
          </button>
        </>
      )}
    </div>
  );
}

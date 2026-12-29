import { useEffect, useMemo, useRef, useState } from 'react';
import { dayBalance } from '../core';
import type { Day, TargetTier } from '../core';
import { downloadBlob } from '../lib/download';
import { activeDayLabel } from '../lib/labels';
import { canShareFile, renderShareCard, shareFile } from '../lib/share-card';

/** できあがった画像。プレビュー用の object URL は差し替え・破棄のときに revoke する。 */
interface Card {
  file: File;
  url: string;
}

// 「この日のバランスを画像で共有」（#37）。画像は端末内で作り、料理名は載せない（lib/share-card 参照）。
// 2段階にしているのは iOS の制約のため: 画像の生成（フォント待ち・toBlob）を挟むと共有の呼び出しが
// 利用者の操作から遅れて拒否される。先に「画像にする」で作ってプレビューし、「共有する」の
// クリックで直ちに share を呼ぶ。
export function ShareBalanceButton({ day, index, tier }: { day: Day; index: number; tier: TargetTier }) {
  const [card, setCard] = useState<Card | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const balance = useMemo(() => dayBalance(day, tier), [day, tier]);
  const label = activeDayLabel(day, index);
  // 画像に描く内容の鍵。食材やレシピ URL の編集では変わらない（画像に出ない変更で作り直させない）。
  const contentKey = `${label}|${balance.map((row) => `${row.total}/${row.status}`).join(',')}`;
  // 生成中（await 中）に内容が変わったり日カードが消えたりしたら、出来上がった画像を捨てるための参照。
  const latestKey = useRef(contentKey);
  latestKey.current = contentKey;
  const mounted = useRef(true);
  useEffect(() => {
    return () => {
      mounted.current = false;
    };
  }, []);

  // 内容が変わったら古い画像は捨てる（違う内容の画像を共有させない）。
  useEffect(() => {
    setCard(null);
    setNotice(null);
  }, [contentKey]);
  useEffect(() => {
    if (!card) return;
    return () => URL.revokeObjectURL(card.url);
  }, [card]);

  if (day.entries.length === 0) return null;

  async function makeCard() {
    setBusy(true);
    setNotice(null);
    const startedWith = contentKey;
    const stillCurrent = () => mounted.current && latestKey.current === startedWith;
    try {
      const blob = await renderShareCard(balance, `${label}のバランス`);
      if (!stillCurrent()) return;
      const file = new File([blob], `komameshi-${day.date ?? 'balance'}.png`, { type: blob.type });
      setCard({ file, url: URL.createObjectURL(blob) });
    } catch {
      if (stillCurrent()) setNotice('画像を作れませんでした');
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  async function share(file: File) {
    const outcome = await shareFile(file, `${label}の食事バランス #komameshi`);
    if (outcome === 'failed') setNotice('共有できませんでした。「保存する」をお使いください');
  }

  const noticeEl = notice && (
    <span className="share-balance-note" role="status">
      {notice}
    </span>
  );

  if (!card) {
    return (
      <div className="share-balance">
        <button type="button" className="btn-quiet" disabled={busy} data-busy={busy} onClick={makeCard}>
          {busy ? '画像を作成中…' : 'バランスを画像にする'}
        </button>
        <span className="share-balance-note">料理名は入りません</span>
        {noticeEl}
      </div>
    );
  }

  return (
    <div className="share-balance">
      <img className="share-balance-preview" src={card.url} alt={`${label}のバランスの画像`} />
      {canShareFile(card.file) && (
        <button type="button" className="btn-add" onClick={() => share(card.file)}>
          共有する
        </button>
      )}
      <button type="button" className="btn-quiet" onClick={() => downloadBlob(card.file.name, card.file)}>
        保存する
      </button>
      <button type="button" className="btn-quiet" onClick={() => setCard(null)}>
        閉じる
      </button>
      {noticeEl}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { todayIso } from '../lib/clock';

/**
 * 今日の日付。描画のたびに現在時刻を読むと表示が揺れるので state に固定する。ただし PWA は
 * ホーム画面から起動したまま日付を跨ぐので、画面に戻ってきたタイミングで取り直す。
 */
export function useToday(): string {
  const [today, setToday] = useState(todayIso);
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) setToday(todayIso());
    };
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, []);
  return today;
}

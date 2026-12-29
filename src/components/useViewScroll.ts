import { useLayoutEffect, useRef } from 'react';

interface PositionOnLeave {
  /** ページ全体ではなく areaRef の上端からの距離（タブより上の知らせが増減してもずれない）。 */
  offsetFromAreaTop: number;
  areaHeight: number;
}

// 離れている間に短くなっていたら、areaRef の終わりを通り過ぎない（その下の使い方やフッターだけが見える状態にしない）。
// 短くなっていなければ、終わりより下まで見ていた位置にもそのまま戻す。
function restoredOffset({ offsetFromAreaTop, areaHeight }: PositionOnLeave, currentHeight: number): number {
  if (currentHeight >= areaHeight) return offsetFromAreaTop;
  return Math.min(offsetFromAreaTop, Math.max(0, currentHeight - window.innerHeight));
}

// ブラウザは中身の高さが変わると、残っている要素（下の説明文など）が動かないように位置を自動でずらす。
// 切り替えではそれが余計な動きになるので、入れ替えが画面に出るまで止める。ふだんは入力中のずれを防ぐので止めない。
// 2フレーム後に自動で戻る。戻り値は、それより早く片付けるとき（次の切り替え・画面を外すとき）に呼ぶ。
function pauseScrollAnchoring(): () => void {
  const { style } = document.documentElement;
  style.setProperty('overflow-anchor', 'none');
  const resume = () => style.removeProperty('overflow-anchor');
  // 1回目のコールバックは入れ替えの描画より前に呼ばれるので、2回目で戻す。
  let frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(resume);
  });
  return () => {
    cancelAnimationFrame(frame);
    resume();
  };
}

/**
 * タブを切り替えたときの画面の位置（#85）。開いた画面はタブの帯と先頭が見える位置へ動かし（帯より上を見ているときは
 * 動かさない）、restoredView だけは離れたときの位置へ戻す。
 * areaRef は、タブの帯から始まって中身を含む要素に付ける（帯そのものは sticky で動くため、本来の位置を測れない）。
 */
export function useViewScroll<V extends string>(view: V, restoredView: V) {
  const areaRef = useRef<HTMLDivElement>(null);
  const positionOnLeave = useRef<PositionOnLeave | null>(null);

  /** 画面を切り替える直前（中身が入れ替わる前）に呼ぶ。 */
  function rememberPosition() {
    if (view !== restoredView) return;
    const area = areaRef.current!.getBoundingClientRect();
    positionOnLeave.current = { offsetFromAreaTop: -area.top, areaHeight: area.height };
  }

  useLayoutEffect(() => {
    const saved = view === restoredView ? positionOnLeave.current : null;
    if (view === restoredView && !saved) return; // ページを開いた直後。位置はブラウザに任せる
    const cancelPause = pauseScrollAnchoring();
    const area = areaRef.current!.getBoundingClientRect();
    const distance = saved ? area.top + restoredOffset(saved, area.height) : Math.min(0, area.top);
    if (distance !== 0) window.scrollBy(0, distance);
    return cancelPause;
  }, [view, restoredView]);

  return { areaRef, rememberPosition };
}

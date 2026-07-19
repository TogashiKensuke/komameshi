import type { ReactNode } from 'react';

// 書き出しブロックの共通の枠（見出し＋ボタン列＋注記）。献立・買い物リスト・アーカイブの3画面で共有する（#11 #19）。
// 3画面とも「何を書き出すか」だけが違い、骨格・クラス名は同じなので、マークアップはここ1箇所に置く。
export function ExportGroup({
  title,
  note,
  children,
}: {
  title: string;
  /** ボタンの下に出す説明（形式の注意・控えとしての性質など）。装飾は持たせない前提で文字列に限る。 */
  note: string;
  /** 書き出しボタン（形式ごとに1つ）。 */
  children: ReactNode;
}) {
  return (
    <div className="export-group">
      <h3 className="export-title">{title}</h3>
      <div className="export-actions">{children}</div>
      <p className="export-note">{note}</p>
    </div>
  );
}

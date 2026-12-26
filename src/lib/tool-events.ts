import { analyticsEnabled, pushGa4Event } from './analytics';

// 献立ツール（/app）の操作を GA4 で数えるイベントの正本（#70）。
//
// 送るのは「操作したこと」だけ。料理名・食材・日付・同期コードを載せないよう、値を受け取る引数を持たない。
// 呼ぶのは利用者の操作を受けた場所から。reducer に置くと、同期の取り込みなど操作以外の更新まで数えてしまう。

/**
 * - entry_add: 料理を1品足した（入力フォーム・一品提案）。まとめて入る操作（特売の取り込み・
 *   カレンダーのコピー・アーカイブの復元・同期の取り込み）と、記録に残らないサンプル内の追加は数えない。
 * - sale_import: 「特売から献立」の結果を取り込んだ。
 * - sample_open: サンプルの1日を開いた。
 * - plan_export: 献立タブから書き出した（CSV・.ics）。アーカイブ・買い物リスト・画像は数えない。
 *
 * 増減したら、/privacy §3 の操作の列挙と最終更新日も直すこと（ずれても機械検査には掛からない）。
 */
export type ToolEventName = 'entry_add' | 'sale_import' | 'sample_open' | 'plan_export';

/** 操作を1件送る。計測が無効なら何もしない。 */
export function trackToolEvent(name: ToolEventName): void {
  if (!analyticsEnabled) return;
  pushGa4Event(name, {});
}

import { clearPlan, clearPlanBackup, readSavedPlanText, readUnreadableCopy } from './persistence';
import { downloadRawJson } from './download';
import { todayIso } from './clock';

// 壊れた保存データからの脱出（ErrorBoundary の「保存データを消して開き直す」導線・#19）。
// 描画を持たない副作用手続きなので components ではなく lib に置く（install.ts と同格）。
//
// この経路は「島がクラッシュしている＝環境が異常」な場面でしか動かない。したがって
// 「控えを取る」より「脱出できること」が優先で、控えの失敗で脱出を止めない設計にする。

/** resetSavedData が触る外界。既定は本物で、テストは差し替えて順序と副作用を確かめる。 */
export interface RecoveryDeps {
  confirm: (message: string) => boolean;
  readSaved: () => string | null;
  hasUnreadableCopy: () => boolean;
  saveFile: (filename: string, text: string) => void;
  clear: () => void;
  clearBackup: () => void;
  reload: () => void;
  today: () => string;
}

const defaultDeps: RecoveryDeps = {
  confirm: (message) => window.confirm(message),
  readSaved: readSavedPlanText,
  hasUnreadableCopy: () => readUnreadableCopy() !== null,
  saveFile: downloadRawJson,
  clear: clearPlan,
  clearBackup: clearPlanBackup,
  reload: () => location.reload(),
  today: todayIso,
};

/**
 * 保存データを消して開き直す。消えるのはアクティブな献立だけでなく**アーカイブ（履歴）も全部**。
 * この画面は島がクラッシュしている状態なので、通常の書き出し導線（アーカイブタブ）には到達できない。
 * そこで、消す前に生の保存文字列をそのまま .json で落とす（壊れて読めない plan でも、
 * 生 JSON が手元に残れば後から拾える可能性がある。消してしまえばゼロ）。
 * 破壊の重さに合わせて確認も取る（退避の押し出し1件に確認があるのに、全消しに無いのは不揃い）。
 */
export function resetSavedData(deps: RecoveryDeps = defaultDeps): void {
  const raw = deps.readSaved();
  // 控えが取れないときに「ダウンロードします」と言わない（保存が無い・localStorage 無効の場合）。
  const backupNote = raw
    ? '消す前に、保存データのファイル（.json）をダウンロードします。'
    : '控えとして取り出せる保存データはありませんでした。';
  const copyNote = deps.hasUnreadableCopy() ? '以前に読み込めなかったデータの控えは、消さずに残ります。' : '';
  if (
    !deps.confirm(
      `この端末に保存された献立とアーカイブ（履歴）をすべて消して開き直します。元に戻せません。\n${backupNote}${copyNote}よろしいですか？`,
    )
  ) {
    return;
  }

  if (raw) {
    try {
      deps.saveFile(`komameshi-backup-${deps.today()}.json`, raw);
    } catch {
      // Blob/ObjectURL が使えない環境でも脱出は止めない（控えより復帰を優先する）。
    }
  }

  // 同期の退避も消す。残すと、消したはずの plan が「元に戻す」（SyncView）で復活してしまい、
  // 確認で約束した「すべて消す」が嘘になるうえ、クラッシュ原因の除去にもならない。
  // 読めなかったデータの控え（#56）は消さない。画面は中身を解釈しないので原因にならず、
  // 消すのは利用者が知らせの「控えを消す」を押したときだけと決まっている。
  deps.clear();
  deps.clearBackup();
  // reload は次のタスクへ回す。同一タスクで再読込するとダウンロードが始まる前に
  // ドキュメントが破棄され、控えが落ちないことがある（download.ts の revoke も次周回）。
  setTimeout(deps.reload, 0);
}

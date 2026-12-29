import { useRef, useState } from 'react';
import { hasAnyEntries } from '../core';
import type { Plan } from '../core';
import { clearPlanBackup, loadPlanBackup, readUnreadableCopy, savePlanBackup } from '../lib/persistence';
import {
  clearSyncCode,
  deletePlan,
  generateSyncCode,
  getSyncCode,
  isServerPlanUnreadable,
  isValidSyncCode,
  normalizeSyncCode,
  pullEnvelope,
  pushPlan,
  SERVER_PLAN_UNREADABLE_MESSAGE,
  setSyncCode,
  UnreadableServerPlanError,
} from '../lib/sync';
import type { SyncEnvelope } from '../lib/sync';
import type { PlanAction } from '../lib/planReducer';

type Status = { kind: 'idle' | 'busy' | 'ok' | 'error'; message?: string };

function formatDate(ms: number): string {
  return new Date(ms).toLocaleString('ja-JP');
}

// 「同期」ビュー（#6 P4）: 同期コードで別端末とデータを往復する（last-write-wins・端末単位の全置換）。
// 自動同期ではなく手動のアップロード/ダウンロード。取り込みは置換前を1世代退避して「元に戻す」できる。
export function SyncView({
  plan,
  dispatch,
  canSave,
  onBusyChange,
}: {
  plan: Plan;
  dispatch: (action: PlanAction) => void;
  /**
   * false になるのは、読めなかった元データを控えにできていない間（#56）。置き換えた献立が端末に残らないので、
   * 取り込みと「元に戻す」を止める（退避だけが消えるため）。アップロードの確認は uploadWarning を参照。
   */
  canSave: boolean;
  /** 通信の開始と終了を伝える。通信中に別のタブへ移っても、この画面を残してもらうため（#62）。 */
  onBusyChange: (busy: boolean) => void;
}) {
  const [code, setCode] = useState<string | null>(() => getSyncCode());
  const [input, setInput] = useState('');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  // 退避があればリロード後も「元に戻す」を出せる（undo が取り込み直後だけに閉じないように）。
  const [canUndo, setCanUndo] = useState(() => loadPlanBackup() !== null);
  const busy = status.kind === 'busy';
  // data-busy は処理中の見た目（app.css）の印。押せない理由が canSave のときは付けず、ただ押せない見た目にする。
  const busyButtonState = { disabled: busy, 'data-busy': busy };
  const replaceButtonState = canSave ? busyButtonState : { disabled: true };
  // 通信中も献立は編集できる。取り込みの確認と退避は、押した時点ではなく通信が終わった時点の献立で行う（#62）。
  const latestPlan = useRef(plan);
  latestPlan.current = plan;

  // 取り込み（全置換）の確認。ローカルに実データが無ければ初回セットアップとみなし確認を省く。
  function confirmReplace(savedAt: number): boolean {
    if (!hasAnyEntries(latestPlan.current.days)) return true;
    return confirm(
      `サーバの内容（保存日時: ${formatDate(savedAt)}）でこの端末を置き換えます。` +
        `現在の内容は失われます（「元に戻す」で1回だけ戻せます）。よろしいですか？`,
    );
  }

  // errorNote は、失敗したときの文言の後ろに必ず添える注意。
  async function run(fn: () => Promise<string>, errorNote = '') {
    setStatus({ kind: 'busy' });
    onBusyChange(true);
    try {
      setStatus({ kind: 'ok', message: await fn() });
    } catch (e) {
      // HTTP エラーは sync.ts が日本語で throw する。fetch 自体の失敗（オフライン等）は日本語に寄せる。
      const message =
        e instanceof UnreadableServerPlanError || (e instanceof Error && e.message.startsWith('同期'))
          ? e.message
          : '通信に失敗しました。ネットワーク環境をご確認ください。';
      setStatus({ kind: 'error', message: `${message}${errorNote}` });
    } finally {
      onBusyChange(false);
    }
  }

  // サーバ内容でローカルを置き換える（置換前を退避して元に戻せるようにする）。
  // 退避できた時だけ「元に戻す」を出す。失敗したら、戻せると思わせないよう戻り値で伝える。
  function adopt(envelope: SyncEnvelope): { backedUp: boolean } {
    const backedUp = savePlanBackup(latestPlan.current);
    dispatch({ type: 'replacePlan', plan: envelope.plan });
    setCanUndo(backedUp);
    return { backedUp };
  }

  // 取り込み結果の文言。confirmReplace で「元に戻せます」と約束した以上、
  // 退避に失敗して約束を果たせないことは黙って済ませない。
  function adoptedMessage(backedUp: boolean): string {
    return backedUp
      ? '別端末の内容を取り込みました。'
      : '別端末の内容を取り込みました。ただしこの端末に退避できなかったため、「元に戻す」はご利用いただけません。';
  }

  // コードを端末に保持できなかったときの注意（保持できないとサーバ上のデータへ二度と到達できない）。
  const CODE_NOT_SAVED_NOTE =
    ' なお、このコードをこの端末に保存できませんでした。画面を閉じる前に必ずお控えください。';

  // 送った後（通信中）に献立が変わっていたら、「保存しました」が足した分まで含むと誤解させない（#62）。
  function unsentChangesNote(sent: Plan): string {
    const { days, targetTier } = latestPlan.current;
    return days === sent.days && targetTier === sent.targetTier ? '' : '通信中の変更は含まれていません。';
  }

  function start() {
    const newCode = generateSyncCode();
    const codeSaved = setSyncCode(newCode);
    setCode(newCode);
    void run(async () => {
      await pushPlan(newCode, plan);
      return `コードを発行し、この端末の内容を保存しました。${unsentChangesNote(plan)}${codeSaved ? '' : CODE_NOT_SAVED_NOTE}`;
    });
  }

  function useExisting() {
    const normalized = normalizeSyncCode(input);
    if (!isValidSyncCode(normalized)) {
      setStatus({ kind: 'error', message: 'コードの形式が正しくありません（英数字10桁）。' });
      return;
    }
    const codeSaved = setSyncCode(normalized);
    setCode(normalized);
    setInput('');
    const codeNote = codeSaved ? '' : CODE_NOT_SAVED_NOTE;
    void run(async () => {
      const env = await pullEnvelope(normalized);
      if (!env) return `このコードにはまだ保存がありません。アップロードで保存できます。${codeNote}`;
      if (!confirmReplace(env.updatedAt)) return `取り込みをキャンセルしました。${codeNote}`;
      const { backedUp } = adopt(env);
      return `${adoptedMessage(backedUp)}（保存日時: ${formatDate(env.updatedAt)}）${codeNote}`;
    }, codeNote);
  }

  // サーバの献立を黙って上書きしてはいけない理由。無ければ null（ふだんのアップロード）。
  function uploadWarning(target: string): string | null {
    // 保存データを読めなかった端末では、画面の献立がほぼ空のことが多い（#56）。
    if (!canSave) return 'この端末の保存データを読み込めていません。';
    // 控えの有無は押した時点の端末の中身で見る（別のタブで消えたり、できたりするため・#60）。
    if (readUnreadableCopy() !== null) return 'この端末には、読み込めなかった保存データの控えが残っています。';
    // 読み取れなくても、サーバにはデータが残っている（#62）。
    if (isServerPlanUnreadable(target)) return SERVER_PLAN_UNREADABLE_MESSAGE;
    return null;
  }

  function confirmUpload(target: string): boolean {
    const warning = uploadWarning(target);
    if (warning === null) return true;
    return confirm(
      `${warning}サーバの内容を、いま画面にある献立で上書きします。サーバの前の内容は元に戻せません。よろしいですか？`,
    );
  }

  function upload() {
    if (!code || !confirmUpload(code)) return;
    void run(async () => {
      await pushPlan(code, plan);
      return `この端末の内容を保存しました（アップロード）。${unsentChangesNote(plan)}`;
    });
  }

  function download() {
    if (!code) return;
    void run(async () => {
      const env = await pullEnvelope(code);
      if (!env) return 'まだ保存がありません。';
      if (!confirmReplace(env.updatedAt)) return '取り込みをキャンセルしました。';
      const { backedUp } = adopt(env);
      return `${adoptedMessage(backedUp)}（保存日時: ${formatDate(env.updatedAt)}）`;
    });
  }

  function undo() {
    const backup = loadPlanBackup();
    if (!backup) return;
    dispatch({ type: 'replacePlan', plan: backup });
    clearPlanBackup();
    setCanUndo(false);
    setStatus({ kind: 'ok', message: '取り込み前の内容に戻しました。' });
  }

  function stopLocal() {
    clearSyncCode();
    setCode(null);
    setStatus({ kind: 'idle' });
  }

  function deleteServer() {
    if (!code) return;
    if (!confirm('サーバに保存したこのコードのデータを削除します。よろしいですか？')) return;
    const target = code;
    void run(async () => {
      await deletePlan(target);
      clearSyncCode();
      setCode(null);
      return 'サーバのデータを削除し、この端末の同期を解除しました。';
    });
  }

  return (
    <section className="sync">
      <p className="app-note sync-caution">
        同期コードは「合言葉」です。これを知っている人は誰でも内容を読み書きできます。
        メール・パスワードは登録しません（コードをなくすと復旧できません）。
        <br />
        これは<strong>自動同期ではありません</strong>。アップロードを押すまでサーバは更新されず、
        取り込みは端末単位の全置換です（日ごとの部分マージはしません）。
      </p>

      {code ? (
        <>
          <div className="sync-code">
            <span className="sync-code-label">あなたの同期コード</span>
            <code className="sync-code-value">{code}</code>
          </div>
          <div className="sync-actions">
            <button type="button" className="btn-add" onClick={upload} {...busyButtonState}>
              アップロード（保存）
            </button>
            <button type="button" className="btn-quiet" onClick={download} {...replaceButtonState}>
              ダウンロード（取り込む）
            </button>
            {canUndo && (
              <button type="button" className="btn-quiet" onClick={undo} {...replaceButtonState}>
                取り込みを元に戻す
              </button>
            )}
            <button type="button" className="btn-quiet" onClick={stopLocal} {...busyButtonState}>
              この端末の同期をやめる
            </button>
            <button type="button" className="btn-danger" onClick={deleteServer} {...busyButtonState}>
              サーバのデータを削除
            </button>
          </div>
        </>
      ) : (
        <>
          <button type="button" className="btn-add" onClick={start} {...busyButtonState}>
            同期を始める（コードを発行）
          </button>
          <div className="sync-existing">
            <label className="field">
              <span>すでにコードをお持ちの方</span>
              <input
                type="text"
                value={input}
                placeholder="同期コード"
                onChange={(e) => setInput(e.target.value)}
              />
            </label>
            <button type="button" className="btn-quiet" onClick={useExisting} {...replaceButtonState}>
              このコードを使う
            </button>
          </div>
        </>
      )}

      {!canSave && (
        <p className="app-note">この端末に保存できない間は、取り込みと「元に戻す」は使えません。</p>
      )}
      {busy && <p className="app-note">通信中…</p>}
      {status.message && (
        <p className={status.kind === 'error' ? 'sync-status is-error' : 'sync-status'}>
          {status.message}
        </p>
      )}
    </section>
  );
}

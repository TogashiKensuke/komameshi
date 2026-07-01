import { useState } from 'react';
import type { Plan } from '../core';
import { clearPlanBackup, loadPlanBackup, savePlanBackup } from '../lib/persistence';
import {
  clearSyncCode,
  deletePlan,
  generateSyncCode,
  getSyncCode,
  isValidSyncCode,
  normalizeSyncCode,
  pullEnvelope,
  pushPlan,
  setSyncCode,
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
}: {
  plan: Plan;
  dispatch: (action: PlanAction) => void;
}) {
  const [code, setCode] = useState<string | null>(() => getSyncCode());
  const [input, setInput] = useState('');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  // 退避があればリロード後も「元に戻す」を出せる（undo が取り込み直後だけに閉じないように）。
  const [canUndo, setCanUndo] = useState(() => loadPlanBackup() !== null);
  const busy = status.kind === 'busy';

  // 取り込み（全置換）の確認。ローカルに実データが無ければ初回セットアップとみなし確認を省く。
  function confirmReplace(savedAt: number): boolean {
    if (!plan.days.some((day) => day.entries.length > 0)) return true;
    return confirm(
      `サーバの内容（保存日時: ${formatDate(savedAt)}）でこの端末を置き換えます。` +
        `現在の内容は失われます（「元に戻す」で1回だけ戻せます）。よろしいですか？`,
    );
  }

  async function run(fn: () => Promise<string>) {
    setStatus({ kind: 'busy' });
    try {
      setStatus({ kind: 'ok', message: await fn() });
    } catch (e) {
      // HTTP エラーは sync.ts が日本語で throw する。fetch 自体の失敗（オフライン等）は日本語に寄せる。
      const message =
        e instanceof Error && e.message.startsWith('同期')
          ? e.message
          : '通信に失敗しました。ネットワーク環境をご確認ください。';
      setStatus({ kind: 'error', message });
    }
  }

  // サーバ内容でローカルを置き換える（置換前を退避して元に戻せるようにする）。
  function adopt(envelope: SyncEnvelope) {
    savePlanBackup(plan);
    dispatch({ type: 'replacePlan', plan: envelope.plan });
    setCanUndo(true);
  }

  function start() {
    const newCode = generateSyncCode();
    setSyncCode(newCode);
    setCode(newCode);
    void run(async () => {
      await pushPlan(newCode, plan);
      return 'コードを発行し、この端末の内容を保存しました。';
    });
  }

  function useExisting() {
    const normalized = normalizeSyncCode(input);
    if (!isValidSyncCode(normalized)) {
      setStatus({ kind: 'error', message: 'コードの形式が正しくありません（英数字10桁）。' });
      return;
    }
    setSyncCode(normalized);
    setCode(normalized);
    setInput('');
    void run(async () => {
      const env = await pullEnvelope(normalized);
      if (!env) return 'このコードにはまだ保存がありません。アップロードで保存できます。';
      if (!confirmReplace(env.updatedAt)) return '取り込みをキャンセルしました。';
      adopt(env);
      return `別端末の内容を取り込みました（保存日時: ${formatDate(env.updatedAt)}）。`;
    });
  }

  function upload() {
    if (!code) return;
    void run(async () => {
      await pushPlan(code, plan);
      return 'この端末の内容を保存しました（アップロード）。';
    });
  }

  function download() {
    if (!code) return;
    void run(async () => {
      const env = await pullEnvelope(code);
      if (!env) return 'まだ保存がありません。';
      if (!confirmReplace(env.updatedAt)) return '取り込みをキャンセルしました。';
      adopt(env);
      return `保存済みの内容を取り込みました（保存日時: ${formatDate(env.updatedAt)}）。`;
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
            <button type="button" className="btn-add" onClick={upload} disabled={busy}>
              アップロード（保存）
            </button>
            <button type="button" className="btn-quiet" onClick={download} disabled={busy}>
              ダウンロード（取り込む）
            </button>
            {canUndo && (
              <button type="button" className="btn-quiet" onClick={undo}>
                取り込みを元に戻す
              </button>
            )}
            <button type="button" className="btn-quiet" onClick={stopLocal} disabled={busy}>
              この端末の同期をやめる
            </button>
            <button type="button" className="btn-danger" onClick={deleteServer} disabled={busy}>
              サーバのデータを削除
            </button>
          </div>
        </>
      ) : (
        <>
          <button type="button" className="btn-add" onClick={start} disabled={busy}>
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
            <button type="button" className="btn-quiet" onClick={useExisting} disabled={busy}>
              このコードを使う
            </button>
          </div>
        </>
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

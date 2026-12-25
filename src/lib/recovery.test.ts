import { describe, expect, it, vi } from 'vitest';
import { resetSavedData } from './recovery';
import type { RecoveryDeps } from './recovery';

// 全データ削除という最も破壊的な経路なので、順序（控え → 消去）と拒否時の無害さを固定する。
function deps(overrides: Partial<RecoveryDeps> = {}) {
  const calls: string[] = [];
  const base: RecoveryDeps = {
    confirm: () => {
      calls.push('confirm');
      return true;
    },
    readSaved: () => '{"version":3}',
    hasUnreadableCopy: () => false,
    saveFile: () => calls.push('saveFile'),
    clear: () => calls.push('clear'),
    clearBackup: () => calls.push('clearBackup'),
    reload: () => calls.push('reload'),
    today: () => '2026-07-19',
  };
  return { deps: { ...base, ...overrides }, calls };
}

describe('resetSavedData', () => {
  it('承諾したら「控えを落としてから」消して再読込する', () => {
    vi.useFakeTimers();
    const { deps: d, calls } = deps();
    resetSavedData(d);
    // reload は次のタスクへ回す（同一タスクだとダウンロード開始前に文書が破棄され得る）。
    expect(calls).toEqual(['confirm', 'saveFile', 'clear', 'clearBackup']);
    vi.runAllTimers();
    expect(calls).toEqual(['confirm', 'saveFile', 'clear', 'clearBackup', 'reload']);
    vi.useRealTimers();
  });

  it('控えのファイル名に日付を入れ、保存されていた生文字列をそのまま渡す', () => {
    const saveFile = vi.fn();
    const { deps: d } = deps({ saveFile, readSaved: () => '{壊れたJSON' });
    resetSavedData(d);
    // 壊れて parse できない保存データでも、生のまま控えられることが要点。
    expect(saveFile).toHaveBeenCalledWith('komameshi-backup-2026-07-19.json', '{壊れたJSON');
  });

  it('断ったら何も消さない', () => {
    const { deps: d, calls } = deps({ confirm: () => false });
    resetSavedData(d);
    expect(calls).toEqual([]);
  });

  it('保存データが無ければ控えは取らず、その旨を確認文で述べる', () => {
    const confirm = vi.fn().mockReturnValue(true);
    const { deps: d, calls } = deps({ readSaved: () => null, confirm });
    resetSavedData(d);
    expect(confirm.mock.calls[0][0]).toContain('取り出せる保存データはありませんでした');
    expect(calls).not.toContain('saveFile');
    expect(calls).toContain('clear');
  });

  it('読めなかったデータの控えが残るなら、「すべて消して」と矛盾しないよう確認文で述べる', () => {
    const confirm = vi.fn().mockReturnValue(false);
    resetSavedData(deps({ confirm }).deps);
    expect(confirm.mock.calls[0][0]).not.toContain('消さずに残ります');
    resetSavedData(deps({ confirm, hasUnreadableCopy: () => true }).deps);
    expect(confirm.mock.calls[1][0]).toContain('消さずに残ります');
  });

  it('控えのダウンロードに失敗しても消去まで進む（脱出を止めない）', () => {
    vi.useFakeTimers();
    const { deps: d, calls } = deps({
      saveFile: () => {
        throw new Error('Blob unavailable');
      },
    });
    expect(() => resetSavedData(d)).not.toThrow();
    vi.runAllTimers();
    expect(calls).toEqual(['confirm', 'clear', 'clearBackup', 'reload']);
    vi.useRealTimers();
  });

  it('同期の退避も消す（消したはずの plan が「元に戻す」で復活しないように）', () => {
    const clearBackup = vi.fn();
    const { deps: d } = deps({ clearBackup });
    resetSavedData(d);
    expect(clearBackup).toHaveBeenCalled();
  });
});

import { todayIso } from '../lib/clock';
import { downloadRawJson } from '../lib/download';
import type { UnreadableData } from '../lib/persistence';

function saveToFile(text: string) {
  downloadRawJson(`komameshi-unreadable-${todayIso()}.json`, text);
}

// 読めなかった保存データの知らせ（#56）。中身は解釈せず、生の文字列をファイルに渡すだけにする
//（ここで parse すると、壊れたデータで画面が落ち続ける状態に戻ってしまう）。
export function UnreadableDataNotice({
  unreadable: { copy, original },
  onDiscardCopy,
  onReplaceOriginal,
}: {
  unreadable: UnreadableData;
  onDiscardCopy: () => void;
  onReplaceOriginal: () => void;
}) {
  function confirmDiscardCopy() {
    if (window.confirm('この端末に残してある控えを消しますか？元に戻せません。')) onDiscardCopy();
  }

  function confirmReplaceOriginal() {
    if (
      window.confirm(
        '読み込めなかったデータを消して、いま画面にある献立の保存を始めます。消したデータは元に戻せません。よろしいですか？',
      )
    ) {
      onReplaceOriginal();
    }
  }

  return (
    <>
      {copy !== null && (
        <div className="unreadable-notice" role="status">
          <p>前に保存した献立を読み込めませんでした。元のデータはこの端末に残してあります。</p>
          <div className="unreadable-actions">
            <button type="button" className="btn-quiet" onClick={() => saveToFile(copy)}>
              ファイルに保存
            </button>
            <button type="button" className="btn-danger" onClick={confirmDiscardCopy}>
              控えを消す
            </button>
          </div>
        </div>
      )}

      {original !== null && (
        <div className="unreadable-notice" role="alert">
          <p>
            {copy !== null
              ? '読み込めないデータがもう1つ見つかりました。端末に残せる控えは1つなので、このデータは上書きせず、元の場所に置いてあります。'
              : '前に保存した献立を読み込めず、控えも残せませんでした。元のデータは上書きせず、元の場所に置いてあります。'}
            <strong>いま入力する内容はこの端末に保存されず、閉じると失われます。</strong>
            {copy !== null
              ? '保存を始めるには、上の「控えを消す」を押すか（このデータが次の控えになります）、このデータを消してください。'
              : '保存を始めるには、「ファイルに保存」で控えを取ってから、このデータを消してください。'}
          </p>
          <div className="unreadable-actions">
            <button type="button" className="btn-quiet" onClick={() => saveToFile(original)}>
              ファイルに保存
            </button>
            <button type="button" className="btn-danger" onClick={confirmReplaceOriginal}>
              このデータを消して保存を始める
            </button>
          </div>
        </div>
      )}
    </>
  );
}

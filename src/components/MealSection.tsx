import { useEffect, useRef, useState } from 'react';
import type { Entry, Meal } from '../core';
import { EntryRow } from './EntryRow';
import { EntryForm } from './EntryForm';
import { categorySummary, dishNameOrDefault, mealLabel } from '../lib/labels';
import { newId } from '../lib/id';
import type { PlanAction } from '../lib/planReducer';
import { trackToolEvent } from '../lib/tool-events';

// 削除・元に戻すの後のフォーカス移動。押したボタンは画面から消えるので、放っておくとフォーカスがページの先頭へ戻る。
// 予約した行（消した後は、同じ位置に詰まってきた次の料理）→「料理を追加」→「元に戻す」の順に、いま画面にあるものへ移す。
function useFocusAfterRemoval(entries: Entry[]) {
  const listRef = useRef<HTMLUListElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const undoButtonRef = useRef<HTMLButtonElement>(null);
  // 消した行は位置で、戻した行は id で指す。
  const pending = useRef<{ index: number } | { entryId: string } | null>(null);

  useEffect(() => {
    const to = pending.current;
    if (!to) return;
    pending.current = null;
    const index = 'index' in to ? to.index : entries.findIndex((e) => e.id === to.entryId);
    // 行の先頭の操作部品。折りたたみ中は要約ボタン、編集中は区分の select に当たる。
    const rowControl = listRef.current?.children[index]?.querySelector<HTMLElement>('button, select');
    (rowControl ?? addButtonRef.current ?? undoButtonRef.current)?.focus();
  }, [entries]);

  return {
    listRef,
    addButtonRef,
    undoButtonRef,
    focusRowAtNext: (index: number) => void (pending.current = { index }),
    focusEntryNext: (entryId: string) => void (pending.current = { entryId }),
  };
}

// 1食事ぶんのセクション: 見出し＋SV小計＋エントリ＋削除直後の「元に戻す」＋「＋料理を追加」。追加した食事は所属セクションで
// 確定するので誤入力が起きない。「その他」は既存（食事未指定）エントリと、その削除の「元に戻す」の表示のみで、追加は朝/昼/夜から行う。
export function MealSection({
  dayId,
  meal,
  entries,
  dispatch,
  removedEntry,
  onBeforeRemoveEntry,
  onUndoRemove,
}: {
  dayId: string;
  meal: Meal | undefined;
  entries: Entry[];
  dispatch: (action: PlanAction) => void;
  /** この食事で最後に消した、まだ元に戻せる料理（無ければ null）。 */
  removedEntry: Entry | null;
  /** 消える前に呼ぶ（控えを残すため。削除の dispatch は EntryRow が行う）。mealIndex はこの食事の中での位置。 */
  onBeforeRemoveEntry: (entry: Entry, mealIndex: number) => void;
  onUndoRemove: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const { listRef, addButtonRef, undoButtonRef, focusRowAtNext, focusEntryNext } = useFocusAfterRemoval(entries);
  const canAdd = meal !== undefined;
  // 過不足グラフは日単位で1つのまま、食事ごとの内訳をテキストで補う（殿確定）。
  const subtotal = categorySummary(entries);

  return (
    <div className="meal-section">
      <div className="meal-heading-row">
        <h4 className="meal-heading subheading">{mealLabel(meal)}</h4>
        {subtotal && <span className="meal-subtotal">{subtotal}</span>}
      </div>

      {entries.length > 0 && (
        <ul className="entries" ref={listRef}>
          {entries.map((entry, index) => (
            <EntryRow
              key={entry.id}
              dayId={dayId}
              entry={entry}
              dispatch={dispatch}
              onBeforeRemove={() => {
                focusRowAtNext(index);
                onBeforeRemoveEntry(entry, index);
              }}
            />
          ))}
        </ul>
      )}

      {/* 読み上げの対象（role="status"）は、文が入る前から置いておかないと読まれないことがある。 */}
      <div className={removedEntry ? 'entry-undo' : undefined}>
        <span role="status">
          {/* key: 同じ名前の料理を続けて消しても、文を差し替えて読み上げさせる。 */}
          {removedEntry && <span key={removedEntry.id}>{dishNameOrDefault(removedEntry)}を削除しました</span>}
        </span>
        {removedEntry && (
          <button
            type="button"
            className="btn-quiet"
            ref={undoButtonRef}
            onClick={() => {
              focusEntryNext(removedEntry.id);
              onUndoRemove();
            }}
          >
            元に戻す
          </button>
        )}
      </div>

      {canAdd &&
        (adding ? (
          <EntryForm
            meal={meal}
            onAdd={(draft) => {
              dispatch({ type: 'addEntry', dayId, id: newId(), ...draft });
              trackToolEvent('entry_add');
            }}
            onCancel={() => setAdding(false)}
          />
        ) : (
          <button
            type="button"
            className="btn-quiet meal-add"
            ref={addButtonRef}
            onClick={() => setAdding(true)}
          >
            ＋ 料理を追加
          </button>
        ))}
    </div>
  );
}

import { fireEvent } from '@testing-library/react';

// App を丸ごと描画するテスト（App.test.tsx / App.sync.test.tsx）で共有する操作。

/** 献立を1品入れて「失うものがある」状態にする（最初の食事セクションで追加フォームを開いて送信）。 */
export function addOneDish(container: HTMLElement, dishName: string) {
  fireEvent.click(container.querySelector('.meal-add')!); // フォームは「＋ 料理を追加」で開く
  const form = container.querySelector('form')!;
  fireEvent.change(form.querySelector('.field-dish input')!, { target: { value: dishName } });
  fireEvent.submit(form);
}

import { vi } from 'vitest';
import { fireEvent } from '@testing-library/react';

// App を丸ごと描画するテストで共有する操作。

/** 献立を1品入れて「失うものがある」状態にする（最初の食事セクションで追加フォームを開いて送信）。 */
export function addOneDish(container: HTMLElement, dishName: string) {
  fireEvent.click(container.querySelector('.meal-add')!); // フォームは「＋ 料理を追加」で開く
  const form = container.querySelector('form')!;
  fireEvent.change(form.querySelector('.field-dish input')!, { target: { value: dishName } });
  fireEvent.submit(form);
}

/** ダウンロードされた Blob とファイル名を集める（jsdom は createObjectURL を持たない）。後始末は呼び出し側の afterEach で行う。 */
export function captureDownloads() {
  const files: { name: string; blob: Blob }[] = [];
  let latest: Blob;
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL(blob: Blob) {
        latest = blob;
        return 'blob:test';
      }
      static revokeObjectURL() {}
    },
  );
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    files.push({ name: this.download, blob: latest });
  });
  return files;
}

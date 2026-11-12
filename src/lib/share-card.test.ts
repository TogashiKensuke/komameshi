// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { canShareFile, shareFile } from './share-card';

// 画像の描画（canvas）は jsdom に無いので、ここでは「どう渡すか」の分岐だけを見る。
afterEach(() => vi.restoreAllMocks());

const file = new File(['x'], 'a.png', { type: 'image/png' });

function stubNavigator(share: Partial<Navigator>) {
  Object.assign(navigator, { canShare: undefined, share: undefined, ...share });
}

describe('canShareFile（#37）', () => {
  it('ファイル共有の可否を canShare で判定し、API が無ければ false（PC など → 保存で渡す）', () => {
    stubNavigator({ canShare: () => true });
    expect(canShareFile(file)).toBe(true);
    stubNavigator({});
    expect(canShareFile(file)).toBe(false);
  });
});

describe('shareFile（#37）', () => {
  it('共有できたら shared', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    stubNavigator({ share });
    expect(await shareFile(file, 't')).toBe('shared');
    expect(share).toHaveBeenCalledWith({ files: [file], text: 't' });
  });

  it('共有シートを閉じただけなら canceled（失敗として扱わない）', async () => {
    stubNavigator({ share: vi.fn().mockRejectedValue(new DOMException('x', 'AbortError')) });
    expect(await shareFile(file, 't')).toBe('canceled');
  });

  it('操作から時間が経って拒否された（NotAllowedError）などは failed', async () => {
    stubNavigator({ share: vi.fn().mockRejectedValue(new DOMException('x', 'NotAllowedError')) });
    expect(await shareFile(file, 't')).toBe('failed');
  });
});

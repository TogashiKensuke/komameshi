// @vitest-environment jsdom
// dataLayer への push を実際の window で確かめるため jsdom を使う（純関数部分は環境に依らない）。
import { afterEach, describe, expect, it } from 'vitest';
import {
  AFFILIATE_CLICK_EVENT,
  AFFILIATE_LINK_SELECTOR,
  AFFILIATE_REL,
  PR_NOTICE,
  affiliateClickFrom,
  affiliateClickParams,
  affiliateLinkAttrs,
  analyticsEnabled,
  createAffiliateClickHandler,
  handleAffiliateClick,
  hasMeasurementId,
  trackAffiliateClick,
} from './affiliate';

/** AffiliateLink.astro と同じ手順（affiliateLinkAttrs を展開）で <a> を組む。 */
function mountLink(
  params = { program: 'oisix', merchant: 'a8', placement: 'dishes:fukusai' },
): HTMLAnchorElement {
  // href は付けない（計測は href を読まないうえ、jsdom が click で遷移を試みて警告を出すため）。
  const link = document.createElement('a');
  for (const [name, value] of Object.entries(affiliateLinkAttrs(params))) {
    link.setAttribute(name, value);
  }
  link.innerHTML = '<span>詳しく見る</span>';
  document.body.append(link);
  return link;
}

describe('AFFILIATE_REL', () => {
  it('sponsored / nofollow / noopener をすべて含む（規約と安全性の要件）', () => {
    const tokens = AFFILIATE_REL.split(' ');
    expect(tokens).toContain('sponsored');
    expect(tokens).toContain('nofollow');
    expect(tokens).toContain('noopener');
  });
});

describe('PR_NOTICE', () => {
  it('広告であることが分かる語を含む（ステマ規制の明瞭性）', () => {
    expect(PR_NOTICE).toContain('広告');
  });
});

describe('affiliateClickParams', () => {
  it('data 属性から集計用パラメータを組む', () => {
    expect(
      affiliateClickParams({ program: 'oisix', merchant: 'a8', placement: 'dishes:fukusai' }),
    ).toEqual({ program: 'oisix', merchant: 'a8', placement: 'dishes:fukusai' });
  });

  it('program が無ければ計測しない（属性の付け忘れを「不明」で数えない）', () => {
    expect(affiliateClickParams({})).toBeNull();
    expect(affiliateClickParams({ program: '   ', merchant: 'a8' })).toBeNull();
  });

  it('program 以外の欠落は unknown で埋める（計測自体は落とさない）', () => {
    expect(affiliateClickParams({ program: 'oisix' })).toEqual({
      program: 'oisix',
      merchant: 'unknown',
      placement: 'unknown',
    });
  });

  it('前後の空白は落とす', () => {
    expect(affiliateClickParams({ program: ' oisix ', merchant: ' a8 ', placement: ' x ' })).toEqual(
      { program: 'oisix', merchant: 'a8', placement: 'x' },
    );
  });
});

// 属性を「書く側」(affiliateLinkAttrs) と「読む側」(affiliateClickFrom) の綴りが一致していることを
// 固定する。片側だけ変えると型検査もビルドも通ってしまい、計測だけが静かに死ぬため（reviewer MAJOR）。
describe('計測用 data 属性の書き／読みの往復', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('affiliateLinkAttrs で付けた属性を affiliateClickFrom が読み戻せる', () => {
    const link = mountLink();
    expect(affiliateClickFrom({ target: link } as unknown as Event)).toEqual({
      program: 'oisix',
      merchant: 'a8',
      placement: 'dishes:fukusai',
    });
  });

  it('付与した属性が AFFILIATE_LINK_SELECTOR に必ずマッチする', () => {
    expect(mountLink().matches(AFFILIATE_LINK_SELECTOR)).toBe(true);
  });

  it('リンクの子要素をクリックしても祖先のリンクを辿って計測する', () => {
    const child = mountLink().querySelector('span')!;
    expect(affiliateClickFrom({ target: child } as unknown as Event)?.program).toBe('oisix');
  });

  it('アフィリンク以外のクリックは計測対象外', () => {
    const plain = document.createElement('a');
    document.body.append(plain);
    expect(affiliateClickFrom({ target: plain } as unknown as Event)).toBeNull();
  });

  it('要素でない target（document など）でも落ちない', () => {
    expect(affiliateClickFrom({ target: document } as unknown as Event)).toBeNull();
    expect(affiliateClickFrom({ target: null } as unknown as Event)).toBeNull();
  });
});

describe('hasMeasurementId', () => {
  it('実値なら true、未設定・空白のみなら false（env の揺れを吸収する）', () => {
    expect(hasMeasurementId('G-XXXXXXX')).toBe(true);
    expect(hasMeasurementId('')).toBe(false);
    expect(hasMeasurementId('   ')).toBe(false);
  });
});

// ゲートは有効・無効の**両分岐**を固定する。無効側だけを見ると、判定を反転させてもテストが
// 素通りしてしまう（環境の事実を述べているだけになる）。そのためフラグを注入して確かめる。
describe('createAffiliateClickHandler', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    delete window.dataLayer;
  });

  /**
   * リンクの子要素でイベントを起こし、積まれた件数を返す。
   * **button を明示できる**のが要点。省略すると button=0 になり、「primary の auxclick」という
   * 現実に存在しないイベントを流すことになるので、ミドルクリック採用も右クリック除外も検証できない
   * （reviewer が変異注入で実証 2026-08-04。ガードを消しても `> 0` に改変しても全緑だった）。
   */
  function clickThrough(
    handler: (event: Event) => void,
    events: readonly { type: 'click' | 'auxclick'; button: number }[] = [
      { type: 'click', button: 0 },
      { type: 'auxclick', button: 1 },
    ],
  ): number {
    const child = mountLink().querySelector('span')!;
    document.addEventListener('click', handler);
    document.addEventListener('auxclick', handler);
    for (const { type, button } of events) {
      child.dispatchEvent(new MouseEvent(type, { bubbles: true, button }));
    }
    document.removeEventListener('click', handler);
    document.removeEventListener('auxclick', handler);
    return (window.dataLayer ?? []).length;
  }

  it('有効なら click / auxclick の両方を積む（ミドルクリックも拾う）', () => {
    expect(clickThrough(createAffiliateClickHandler(true))).toBe(2);
  });

  it('左クリック（button=0）を積む', () => {
    expect(clickThrough(createAffiliateClickHandler(true), [{ type: 'click', button: 0 }])).toBe(1);
  });

  it('ミドルクリック（button=1）を積む——auxclick を張った理由そのもの', () => {
    // 別タブで開くリンクではミドルクリックの比率が無視できず、click だけだと実測が系統的に過小になる。
    expect(clickThrough(createAffiliateClickHandler(true), [{ type: 'auxclick', button: 1 }])).toBe(1);
  });

  it('右クリック（button=2）は積まない——遷移しないので過大計上になる', () => {
    // コンテキストメニューを開いただけ／URL をコピーしただけの操作をクリック数に入れない。
    expect(clickThrough(createAffiliateClickHandler(true), [{ type: 'auxclick', button: 2 }])).toBe(0);
  });

  it('無効なら何も積まない（同意前のクリックを溜めない）', () => {
    expect(clickThrough(createAffiliateClickHandler(false))).toBe(0);
  });

  it('有効でも対象外のクリックは積まない', () => {
    const handler = createAffiliateClickHandler(true);
    document.addEventListener('click', handler);
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    document.removeEventListener('click', handler);
    expect(window.dataLayer ?? []).toHaveLength(0);
  });

  it('有効時に積まれる中身が gtag の形になっている（handler → track の結線確認）', () => {
    clickThrough(createAffiliateClickHandler(true));
    const args = Array.from(window.dataLayer![0] as IArguments);
    expect(args[0]).toBe('event');
    expect(args[1]).toBe(AFFILIATE_CLICK_EVENT);
    expect(args[2]).toEqual({ program: 'oisix', merchant: 'a8', placement: 'dishes:fukusai' });
  });
});

describe('handleAffiliateClick（本番配線）', () => {
  it('測定 ID 未設定の環境では無効側に配線されている', () => {
    expect(analyticsEnabled).toBe(false);
    expect(typeof handleAffiliateClick).toBe('function');
  });
});

describe('trackAffiliateClick', () => {
  afterEach(() => {
    delete window.dataLayer;
  });

  it('GA4 未導入でも例外を投げず dataLayer に積む', () => {
    expect(window.dataLayer).toBeUndefined();
    trackAffiliateClick({ program: 'oisix', merchant: 'a8', placement: 'dishes:fukusai' });
    expect(window.dataLayer).toHaveLength(1);
  });

  it('gtag.js が読める形（event 名とパラメータの並び）で積む', () => {
    trackAffiliateClick({ program: 'oisix', merchant: 'a8', placement: 'dishes:fukusai' });
    const args = Array.from(window.dataLayer![0] as IArguments);
    expect(args[0]).toBe('event');
    expect(args[1]).toBe(AFFILIATE_CLICK_EVENT);
    expect(args[2]).toEqual({ program: 'oisix', merchant: 'a8', placement: 'dishes:fukusai' });
  });

  it('既存の dataLayer を壊さず追記する（GA4 の loader が先に積んだ分を消さない）', () => {
    window.dataLayer = ['existing'];
    trackAffiliateClick({ program: 'oisix', merchant: 'a8', placement: 'x' });
    expect(window.dataLayer).toHaveLength(2);
    expect(window.dataLayer[0]).toBe('existing');
  });
});

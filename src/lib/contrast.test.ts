import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// 文字色と地色の明るさの比（WCAG 2 のコントラスト比）を、CSS のソースを読んで確かめる（#87）。

const SRC_DIR = new URL('../', import.meta.url);
const readSource = (path: string) => readFileSync(new URL(path, SRC_DIR), 'utf8');
const globalCss = readSource('styles/global.css');

/** 通常の大きさの文字に要る比（WCAG AA）。 */
const AA_TEXT = 4.5;

function tokenHex(name: string): string {
  const match = globalCss.match(new RegExp(`${name}:\\s*(#[0-9a-f]{6});`, 'i'));
  if (!match) throw new Error(`global.css に ${name} が無い`);
  return match[1];
}

/** 相対輝度（WCAG 2 の定義式）。 */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(hexA: string, hexB: string): number {
  const [darker, lighter] = [luminance(hexA), luminance(hexB)].sort((a, b) => a - b);
  return (lighter + 0.05) / (darker + 0.05);
}

interface Rule {
  selector: string;
  body: string;
}

/** 入れ子の無い宣言ブロックを列挙する（@media の中のルールも、中身の側だけが取れる）。 */
function rulesOf(source: string): Rule[] {
  return [...source.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(
    ([, selector, body]) => ({ selector: selector.trim(), body }),
  );
}

const textColorOf = ({ body }: Rule) => body.match(/(?:^|[;\s])color:\s*var\((--[\w-]+)\)/)?.[1];

/** 末尾一致で探すのは、.astro では style の前にある文字列も最初のルールのセレクタに入るため。 */
function ruleOf(path: string, selector: string): Rule {
  const rule = rulesOf(readSource(path)).find((candidate) => candidate.selector.endsWith(selector));
  if (!rule) throw new Error(`${path} に ${selector} が無い`);
  return rule;
}

function textHexOf(rule: Rule): string {
  const token = textColorOf(rule);
  if (!token) throw new Error(`${rule.selector} の文字色が読めない`);
  return tokenHex(token);
}

function backgroundHexOf({ selector, body }: Rule): string {
  const token = body.match(/background:\s*var\((--[\w-]+)\)/)?.[1];
  if (!token) throw new Error(`${selector} の地色が読めない`);
  return tokenHex(token);
}

describe('文字のコントラスト', () => {
  it('比の計算が既知の値と合う', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
  });

  it.each([
    '--color-page',
    '--color-bg',
    '--color-surface',
    '--color-brand-soft',
    '--status-under-bg',
    '--status-ok-bg',
    '--status-over-bg',
  ])('控えめな文字色は %s の上で 4.5 以上', (background) => {
    expect(contrast(tokenHex('--color-muted-strong'), tokenHex(background))).toBeGreaterThanOrEqual(
      AA_TEXT,
    );
  });

  it.each([
    ['選ばれているタブ・メニュー', 'styles/global.css', '.pill-tab.is-active'],
    ['処理中のボタン', 'styles/app.css', "button[data-busy='true']:disabled"],
    ['料理一覧の「複合」の印', 'pages/dishes.astro', '.dish-badge'],
    ['副菜ページの段階の番号', 'pages/side-dishes.astro', '.sd-stage-num'],
  ])('%s の文字は、その地色の上で 4.5 以上', (_name, path, selector) => {
    const rule = ruleOf(path, selector);
    expect(contrast(textHexOf(rule), backgroundHexOf(rule))).toBeGreaterThanOrEqual(AA_TEXT);
  });

  // 品数は文字色と地色が別のルールに分かれている（記録のある日のセルにだけ出る）。
  it('カレンダーの品数の文字は、記録のある日の地色の上で 4.5 以上', () => {
    const count = ruleOf('styles/app.css', '.calendar-count');
    const cell = ruleOf('styles/app.css', '.calendar-cell.has-record');
    expect(contrast(textHexOf(count), backgroundHexOf(cell))).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it('処理中のボタンは薄くしない', () => {
    expect(ruleOf('styles/app.css', "button[data-busy='true']:disabled").body).toMatch(
      /opacity:\s*1;/,
    );
  });

  it('--color-muted を文字色に使わない（読み上げない飾り記号だけは可）', () => {
    const decorations = ['.entry-summary-chevron', '.examples-caret'];
    const offenders = (readdirSync(SRC_DIR, { recursive: true }) as string[])
      .filter((path) => /\.(css|astro)$/.test(path))
      .flatMap((path) => rulesOf(readSource(path.replaceAll('\\', '/'))))
      .filter((rule) => textColorOf(rule) === '--color-muted')
      .map(({ selector }) => selector);
    expect(offenders.sort()).toEqual(decorations);
  });

  it.each(['.btn-add', '.btn-add-day', '.btn-quiet', '.btn-danger'])(
    '%s は押せないとき opacity を下げる',
    (button) => {
      const disabled = rulesOf(readSource('styles/app.css')).find(({ selector }) =>
        selector.split(/,\s*/).includes(`${button}:disabled`),
      );
      expect(disabled?.body).toMatch(/opacity:\s*0\.\d+/);
    },
  );
});

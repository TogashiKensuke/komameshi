import { describe, expect, it } from 'vitest';
import {
  CONSENT_DENIED_REGIONS,
  CONSENT_DENIED_REGIONS_LABEL,
  CONSENT_WAIT_FOR_UPDATE_MS,
  ga4BootstrapScript,
  ga4LoaderSrc,
  isValidMeasurementId,
} from './analytics';
import { readRepoSource } from './test-support';

// 「設定済みか」の判定は lib/env の isConfigured 側（env.test.ts）で固定している。

describe('isValidMeasurementId', () => {
  it('GA4 の測定 ID を通す', () => {
    expect(isValidMeasurementId('G-ABC123')).toBe(true);
    expect(isValidMeasurementId('G-1')).toBe(true);
  });

  it('GA4 以外・書きかけ・余計な文字を弾く', () => {
    for (const id of ['UA-12345', 'GTM-XYZ', 'G-', 'g-abc', 'G-AB C', 'G-AB!', ' G-AB', 'AW-1']) {
      expect(isValidMeasurementId(id), `${id} を通している`).toBe(false);
    }
  });
});

describe('ga4LoaderSrc', () => {
  it('gtag.js の公式 URL に測定 ID を載せる', () => {
    expect(ga4LoaderSrc('G-ABC123')).toBe('https://www.googletagmanager.com/gtag/js?id=G-ABC123');
  });

  it('測定 ID を encode してクエリ構造を壊させない', () => {
    // env の打ち間違いで & や = が入っても、別パラメータとして解釈される形にはしない。
    expect(ga4LoaderSrc('G-A&foo=bar')).toBe(
      'https://www.googletagmanager.com/gtag/js?id=G-A%26foo%3Dbar',
    );
  });
});

describe('CONSENT_DENIED_REGIONS', () => {
  // 期待値を集合で持つ。件数だけ見ると失敗時に「32 → 33」としか出ず、**どの国が増減したか**が
  // 分からない（craftsman 指摘 2026-08-06）。法的な線引きなので差分が国コードで出る形にする。
  const EXPECTED = [
    'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU',
    'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',
    'IS', 'LI', 'NO',
    'GB', 'CH',
  ];

  it('EU27＋IS/LI/NO＋GB/CH と完全に一致する', () => {
    expect([...CONSENT_DENIED_REGIONS].sort()).toEqual([...EXPECTED].sort());
  });

  // 日本・米国を含めない一線を固定する（理由は ADR-0003 追記節）。
  it('日本・米国を含まない', () => {
    expect(CONSENT_DENIED_REGIONS).not.toContain('JP');
    expect(CONSENT_DENIED_REGIONS).not.toContain('US');
  });

  it('ISO 3166-1 の2文字大文字コードで、重複が無い', () => {
    for (const code of CONSENT_DENIED_REGIONS) {
      expect(code, `${code} がコード形式でない`).toMatch(/^[A-Z]{2}$/);
    }
    expect(new Set(CONSENT_DENIED_REGIONS).size).toBe(CONSENT_DENIED_REGIONS.length);
  });

  it('人間向け表記が配列の中身と食い違っていない', () => {
    // /privacy はこのラベルを描くので、配列だけ変えるとページの記述が古いまま残る。
    expect(CONSENT_DENIED_REGIONS_LABEL).toContain('EEA');
    expect(CONSENT_DENIED_REGIONS_LABEL).toContain('英国');
    expect(CONSENT_DENIED_REGIONS_LABEL).toContain('スイス');
    expect(CONSENT_DENIED_REGIONS).toContain('GB');
    expect(CONSENT_DENIED_REGIONS).toContain('CH');
  });
});

describe('ga4BootstrapScript', () => {
  const script = ga4BootstrapScript('G-ABC123');
  // 生成物を1行に詰め直すと3箇所が同時に undefined で落ちて原因に辿り着けないので、
  // 行の取り出しを1箇所に寄せてメッセージを付ける（craftsman 指摘 2026-08-06）。
  const lineWith = (kind: 'denied' | 'granted') =>
    script.split('\n').find((line) => line.includes(`"${kind}"`));
  const lineIndexOf = (kind: 'denied' | 'granted') =>
    script.split('\n').findIndex((line) => line.includes(`"${kind}"`));

  it('dataLayer と gtag shim を用意してから設定する', () => {
    expect(script).toContain('window.dataLayer = window.dataLayer || [];');
    expect(script).toContain('function gtag(){window.dataLayer.push(arguments);}');
    expect(script).toContain("gtag('config',\"G-ABC123\");");
  });

  it('同意の既定値は config より前に出す（gtag.js が動く前に積む必要があるため）', () => {
    const firstConsent = script.indexOf("gtag('consent'");
    const config = script.indexOf("gtag('config'");
    expect(firstConsent).toBeGreaterThanOrEqual(0);
    expect(firstConsent).toBeLessThan(config);
  });

  it('EEA 向けは analytics_storage を denied にし、地域と待ち時間を伴う', () => {
    const denied = lineWith('denied');
    expect(denied, 'denied の consent 行が1行に収まっていない').toBeDefined();
    expect(denied).toContain('"analytics_storage":"denied"');
    expect(denied).toContain('"GB"');
    expect(denied).toContain(`"wait_for_update":${CONSENT_WAIT_FOR_UPDATE_MS}`);
  });

  // 広告 signal を書かないことを固定する（理由は ADR-0003 追記節）。
  it('広告の signal には一切触れない', () => {
    for (const key of ['ad_storage', 'ad_user_data', 'ad_personalization']) {
      expect(script, `${key} を書いている（広告の既定は殿判断の別件）`).not.toContain(key);
    }
  });

  it('EEA 以外向けの granted 既定には region を付けない（付けると全世界に効かない）', () => {
    const granted = lineWith('granted');
    expect(granted, 'granted の consent 行が1行に収まっていない').toBeDefined();
    expect(granted).toContain('"analytics_storage":"granted"');
    expect(granted).not.toContain('"region"');
  });

  it('denied（地域限定）を granted（全世界）より先に出す', () => {
    // Consent Mode は後勝ちではなく「region 指定のほうが具体的で優先」なので、どちらが先でも
    // 挙動は同じ。公式スニペットの並びに揃えておく（順序を入れ替えた実装との差を検出する）。
    expect(lineIndexOf('denied'), 'denied の consent 行が無い').toBeGreaterThanOrEqual(0);
    expect(lineIndexOf('denied')).toBeLessThan(lineIndexOf('granted'));
  });

  it('測定 ID に </script が紛れても script を閉じさせない', () => {
    const evil = ga4BootstrapScript('G-A</script><script>alert(1)</script>');
    expect(evil).not.toContain('</script');
    expect(evil).toContain('\\u003c');
  });

  it('地域リストと待ち時間は差し替えられる（既定値に固定されていない）', () => {
    const custom = ga4BootstrapScript('G-X', ['DE'], 123);
    expect(custom).toContain('"region":["DE"]');
    expect(custom).toContain('"wait_for_update":123');
    expect(custom).not.toContain('"GB"');
  });
});

// 上の describe が守るのは**生成される文字列の中の順序**だけで、BaseLayout がその文字列と loader を
// どう並べるかは見ていない。2つの <script> を入れ替える変異は、GA4 の env を入れずにビルドすると
// check-dist も素通りする（measuring が false で検査ごとスキップされる）ため、
// env に依存しないソース検査でここに固定する（reviewer 指摘 2026-08-06）。
describe('BaseLayout の GA4 配線', () => {
  const source = readRepoSource('src/layouts/BaseLayout.astro');

  // **タグの形で測る**。裸の識別子を indexOf すると、コメントに名前を書いただけで
  // 位置関係が変わり false green になる（reviewer 指摘 2026-08-06）。
  const BOOTSTRAP_TAG = 'set:html={GA4_BOOTSTRAP_SCRIPT}';
  const LOADER_TAG = 'src={GA4_LOADER_SRC}';

  it('同意の既定値を gtag.js の loader より前に置く', () => {
    const bootstrap = source.indexOf(BOOTSTRAP_TAG);
    const loader = source.indexOf(LOADER_TAG);
    expect(bootstrap, 'bootstrap の <script> が無い').toBeGreaterThanOrEqual(0);
    expect(loader, 'loader の <script> が無い').toBeGreaterThanOrEqual(0);
    expect(bootstrap, '同意の既定値が loader より後ろにある').toBeLessThan(loader);
  });

  it('両方とも analyticsEnabled の内側にある（env 未設定で出てしまわない）', () => {
    // ゲートの開き括弧から対応する閉じ括弧までを取り、その中に2つとも入っていることを見る。
    // 位置の大小だけだと、loader をゲートの外へ出す変異を拾えない（reviewer 指摘 2026-08-06）。
    const gate = source.indexOf('analyticsEnabled && (');
    expect(gate, 'analyticsEnabled のゲートが無い').toBeGreaterThanOrEqual(0);
    const gated = source.slice(gate, source.indexOf('<slot name="head" />', gate));
    expect(gated, 'bootstrap がゲートの外にある').toContain(BOOTSTRAP_TAG);
    expect(gated, 'loader がゲートの外にある').toContain(LOADER_TAG);
  });

  it('bootstrap は同期スクリプトである（async/defer を付けると順序保証が崩れる）', () => {
    const line = source.split('\n').find((l) => l.includes('set:html={GA4_BOOTSTRAP_SCRIPT}'));
    expect(line, 'bootstrap の <script> が見つからない').toBeDefined();
    expect(line, 'bootstrap に async/defer が付いている').not.toMatch(/\basync\b|\bdefer\b/);
  });
});

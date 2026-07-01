import { dayBalance } from '../core';
import type { Category, Day } from '../core';

// #2 スパイクの雛形。src/core の純粋ロジックが React 画面から呼べることを実証する最小 UI。
// P1(#3) でこのコンポーネントを実際の入力 UI / 過不足バーに置き換える。
// 注: 区分コード→日本語ラベルの対応表は P1 で本 UI に持たせる（core はフレームワーク非依存で表示名を持たない）。
const CATEGORY_LABELS: Record<Category, string> = {
  shushoku: '主食',
  fukusai: '副菜',
  shusai: '主菜',
  milk: '牛乳・乳製品',
  fruit: '果物',
};

// 動作確認用のサンプル献立（主食は基本形レンジ内の 5、他は未入力=0）。
const sampleDay: Day = {
  id: 'day-1',
  label: '1日目',
  entries: [
    { id: 'e1', category: 'shushoku', sv: 3, dishName: 'ごはん中盛り' },
    { id: 'e2', category: 'shushoku', sv: 2, dishName: 'うどん' },
  ],
};

export default function App() {
  const balance = dayBalance(sampleDay, 'basic');

  return (
    <main className="container">
      <h1>komameshi ツール</h1>
      <p style={{ color: 'var(--color-muted)' }}>
        基盤スパイク（#2）: src/core の <code>dayBalance()</code> を React から呼んだ結果です。
        P1 で入力 UI と過不足バーに置き換えます。
      </p>

      <h2>サンプル: {sampleDay.label}（目標=基本形）</h2>
      <table>
        <thead>
          <tr>
            <th style={{ textAlign: 'left' }}>区分</th>
            <th>合計SV</th>
            <th>目標</th>
            <th>判定</th>
          </tr>
        </thead>
        <tbody>
          {balance.map((b) => (
            <tr key={b.category}>
              <td>{CATEGORY_LABELS[b.category]}</td>
              <td style={{ textAlign: 'center' }}>{b.total}</td>
              <td style={{ textAlign: 'center' }}>
                {b.range.min}〜{b.range.max}
              </td>
              <td style={{ textAlign: 'center' }}>{b.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}

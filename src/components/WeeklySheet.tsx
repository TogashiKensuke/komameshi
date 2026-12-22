import { useState } from 'react';
import { ACTIVITIES, CATEGORIES, DOSAGE_MIN_AGE, SEXES, dosageTier, TARGETS } from '../core';
import type { Activity, Category, Sex } from '../core';
import { CATEGORY_LABELS, TIER_LABELS, formatSvRange } from '../lib/labels';
import '../styles/app.css';

// 印刷用1週間シート（#42）。性別・年齢・活動量から適量（つ）を引き、朝昼夕間食×7日の記入欄と
// 区分ごとの週合計を出す。入力は保存しない（印刷・手書き前提）。適量の判定は core/dosage に集約。

const DAYS = [1, 2, 3, 4, 5, 6, 7] as const;
const SHEET_MEALS = [
  { key: 'breakfast', label: '朝' },
  { key: 'lunch', label: '昼' },
  { key: 'dinner', label: '夕' },
  { key: 'snack', label: '間食' },
] as const;

const SEX_LABELS: Record<Sex, string> = { female: '女性', male: '男性' };
const ACTIVITY_LABELS: Record<Activity, string> = {
  low: '低い（1日中座っていることがほとんど）',
  normal: 'ふつう以上（それ以外）',
};

const ACTIVITY_SHORT_LABELS: Record<Activity, string> = { low: '低い', normal: 'ふつう以上' };

type Cells = Record<string, number>;
const cellKey = (category: Category, meal: string, day: number) => `${category}:${meal}:${day}`;

export function WeeklySheet() {
  const [sex, setSex] = useState<Sex>('female');
  const [ageText, setAgeText] = useState('30');
  const [activity, setActivity] = useState<Activity>('normal');
  const [cells, setCells] = useState<Cells>({});

  const age = ageText.trim() === '' ? NaN : Number(ageText);
  const tier = dosageTier(sex, age, activity);
  const target = tier && TARGETS[tier];

  const weekTotal = (category: Category) =>
    SHEET_MEALS.reduce(
      (sum, meal) => sum + DAYS.reduce((s, day) => s + (cells[cellKey(category, meal.key, day)] ?? 0), 0),
      0,
    );

  function setCell(key: string, text: string) {
    const value = Number(text);
    setCells((prev) => ({ ...prev, [key]: text === '' || !Number.isFinite(value) || value < 0 ? 0 : value }));
  }

  return (
    <div className="weekly">
      <form className="weekly-form no-print" onSubmit={(e) => e.preventDefault()}>
        <label className="field">
          <span>性別</span>
          <select value={sex} onChange={(e) => setSex(e.target.value as Sex)}>
            {SEXES.map((s) => (
              <option key={s} value={s}>
                {SEX_LABELS[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>年齢（18歳以上）</span>
          <input
            type="number"
            inputMode="numeric"
            min={DOSAGE_MIN_AGE}
            value={ageText}
            onChange={(e) => setAgeText(e.target.value)}
          />
        </label>
        <label className="field">
          <span>活動量</span>
          <select value={activity} onChange={(e) => setActivity(e.target.value as Activity)}>
            {ACTIVITIES.map((a) => (
              <option key={a} value={a}>
                {ACTIVITY_LABELS[a]}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="btn-add" onClick={() => window.print()} disabled={!target}>
          印刷する
        </button>
      </form>

      {!target ? (
        <p role="alert" className="weekly-unsupported">
          18歳以上の整数の年齢を入れてください。18歳未満は適量の表の対象外のため、この画面では算出しません。
        </p>
      ) : (
        <div className="weekly-sheet">
          <h2 className="weekly-title">1週間の食事記録シート（つ＝SV）</h2>
          <p className="weekly-meta">
            {SEX_LABELS[sex]}・{age}歳・活動量{ACTIVITY_SHORT_LABELS[activity]} → 目安は「{TIER_LABELS[tier!]}」
            ／ 記録期間：　　月　　日 〜　　月　　日
          </p>
          <table className="weekly-table">
            <thead>
              <tr>
                <th scope="col">区分</th>
                <th scope="col">食事</th>
                {DAYS.map((day) => (
                  <th key={day} scope="col">
                    {day}日目
                  </th>
                ))}
              </tr>
            </thead>
            {CATEGORIES.map((category) => (
              <tbody key={category}>
                {SHEET_MEALS.map((meal, i) => (
                  <tr key={meal.key}>
                    {i === 0 && (
                      <th scope="rowgroup" rowSpan={SHEET_MEALS.length}>
                        {CATEGORY_LABELS[category]}
                      </th>
                    )}
                    <th scope="row">{meal.label}</th>
                    {DAYS.map((day) => (
                      <td key={day}>
                        <input
                          type="number"
                          min={0}
                          step={0.5}
                          inputMode="decimal"
                          aria-label={`${day}日目 ${meal.label} ${CATEGORY_LABELS[category]}（つ）`}
                          value={cells[cellKey(category, meal.key, day)] || ''}
                          onChange={(e) => setCell(cellKey(category, meal.key, day), e.target.value)}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>

          <table className="weekly-summary">
            <caption>区分ごとの週合計</caption>
            <thead>
              <tr>
                <th scope="col">区分</th>
                <th scope="col">1日の適量</th>
                <th scope="col">1週間の適量</th>
                <th scope="col">記入の合計</th>
              </tr>
            </thead>
            <tbody>
              {CATEGORIES.map((category) => {
                const range = target[category];
                return (
                  <tr key={category}>
                    <th scope="row">{CATEGORY_LABELS[category]}</th>
                    <td>{formatSvRange(range, { collapseSingle: true })}つ</td>
                    <td>
                      {formatSvRange(
                        { min: range.min * DAYS.length, max: range.max * DAYS.length },
                        { collapseSingle: true },
                      )}
                      つ
                    </td>
                    <td data-testid={`week-total-${category}`}>{weekTotal(category)}つ</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

import { describe, expect, it } from 'vitest';
import { createDay, createEntry, dayBalance, EXAMPLES, SAMPLE_DAY } from './index';

describe('SAMPLE_DAY（サンプルの1日 #36）', () => {
  it('料理名と SV は料理例に実在する組み合わせだけ', () => {
    for (const entry of SAMPLE_DAY) {
      const found = EXAMPLES.some(
        (example) =>
          example.category === entry.category &&
          example.sv === entry.sv &&
          example.examples.includes(entry.dishName),
      );
      expect(found, `${entry.dishName}（${entry.category} ${entry.sv}）が料理例に無い`).toBe(true);
    }
  });

  it('基本形の目標で副菜だけが不足し、他は適量', () => {
    const day = createDay('d', { label: '1日目' });
    day.entries = SAMPLE_DAY.map((entry, i) => createEntry(`e${i}`, entry));
    const statuses = Object.fromEntries(dayBalance(day, 'basic').map((row) => [row.category, row.status]));
    expect(statuses).toEqual({ shushoku: 'ok', fukusai: 'under', shusai: 'ok', milk: 'ok', fruit: 'ok' });
  });
});

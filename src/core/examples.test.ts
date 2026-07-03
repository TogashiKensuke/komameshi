import { describe, expect, it } from 'vitest';
import { EXAMPLES, examplesByCategory, examplesFor } from './examples';
import { CATEGORIES } from './types';

describe('EXAMPLES シード', () => {
  it('5区分すべてに料理例がある', () => {
    for (const category of CATEGORIES) {
      expect(EXAMPLES.some((example) => example.category === category)).toBe(true);
    }
  });

  it('未知の category が混入していない（不正データ早期検知）', () => {
    for (const example of EXAMPLES) {
      expect(CATEGORIES).toContain(example.category);
    }
  });

  it('sv は正の数で examples は空でない', () => {
    for (const example of EXAMPLES) {
      expect(example.sv).toBeGreaterThan(0);
      expect(example.examples.length).toBeGreaterThan(0);
    }
  });
});

describe('examplesFor', () => {
  it('category × sv に一致する候補を返す', () => {
    expect(examplesFor('shushoku', 1)).toContain('おにぎり1個');
    expect(examplesFor('shushoku', 1.5)).toEqual(['ごはん中盛り1杯']);
  });

  it('該当が無ければ空配列', () => {
    expect(examplesFor('milk', 99)).toEqual([]);
  });
});

describe('examplesByCategory', () => {
  it('指定区分のみを SV 昇順で返す', () => {
    const rows = examplesByCategory('shushoku');
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.category === 'shushoku')).toBe(true);
    const svs = rows.map((row) => row.sv);
    expect(svs).toEqual([...svs].sort((a, b) => a - b));
  });

  it('全区分で非空（/app 抜粋・料理例一覧の前提）', () => {
    for (const category of CATEGORIES) {
      expect(examplesByCategory(category).length).toBeGreaterThan(0);
    }
  });
});

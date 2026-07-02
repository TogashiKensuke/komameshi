import { describe, expect, it } from 'vitest';
import { toCsv, toIcs, toTsv } from './export';

describe('toCsv（RFC 4180）', () => {
  it('行を CRLF、セルをカンマで繋ぐ', () => {
    expect(toCsv([['a', 'b'], ['1', '2']])).toBe('a,b\r\n1,2');
  });

  it('カンマ・引用符・改行を含むセルは " で囲み、内部の " は "" にする', () => {
    expect(toCsv([['a,b', 'c"d', 'e\nf']])).toBe('"a,b","c""d","e\nf"');
  });

  it('境界: 空セル・前後空白・CR単独・"のみ', () => {
    expect(toCsv([['', ' a ', '\r', '"']])).toBe(', a ,"\r",""""');
  });
});

describe('toTsv', () => {
  it('行を LF、セルをタブで繋ぐ', () => {
    expect(toTsv([['a', 'b'], ['1', '2']])).toBe('a\tb\n1\t2');
  });

  it('セル内のタブ・改行は空白へ潰す（区切りの破綻を防ぐ）', () => {
    expect(toTsv([['a\tb', 'c\nd']])).toBe('a b\tc d');
  });
});

describe('toIcs（iCalendar・終日予定）', () => {
  const ics = toIcs(
    [{ uid: 'u1', start: '2026-07-01', summary: 'S;1', description: '朝食: ごはん\n夕食: カレー' }],
    '20260701T000000Z',
  );

  it('VCALENDAR/VEVENT の骨格と CRLF 区切り', () => {
    const lines = ics.split('\r\n');
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines).toContain('BEGIN:VEVENT');
    expect(lines).toContain('END:VEVENT');
    expect(lines[lines.length - 1]).toBe('END:VCALENDAR');
  });

  it('終日は DTSTART=当日 / DTEND=翌日、DTSTAMP は注入値', () => {
    expect(ics).toContain('DTSTART;VALUE=DATE:20260701');
    expect(ics).toContain('DTEND;VALUE=DATE:20260702');
    expect(ics).toContain('DTSTAMP:20260701T000000Z');
    expect(ics).toContain('UID:u1');
  });

  it('セミコロン・改行をエスケープする', () => {
    expect(ics).toContain('SUMMARY:S\\;1');
    expect(ics).toContain('DESCRIPTION:朝食: ごはん\\n夕食: カレー');
  });

  it('予定0件でも VCALENDAR の骨格は返す（VEVENT は無し）', () => {
    const empty = toIcs([], '20260101T000000Z');
    expect(empty).toContain('BEGIN:VCALENDAR');
    expect(empty).toContain('END:VCALENDAR');
    expect(empty).not.toContain('BEGIN:VEVENT');
  });

  it('長い行は75オクテット以下に折り畳む（RFC 5545 3.1・マルチバイト境界を割らない）', () => {
    const longIcs = toIcs(
      [{ uid: 'u1', start: '2026-07-01', summary: 'あ'.repeat(100), description: 'い'.repeat(200) }],
      '20260701T000000Z',
    );
    const encoder = new TextEncoder();
    for (const line of longIcs.split('\r\n')) {
      expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
    }
  });
});

import { describe, it, expect } from 'vitest';
import { findClashes } from '../src/features/timetable/timetableUtils';

const row = (id, o = {}) => ({ id, selected: true, date: '2026-12-21', startTime: '10:00', endTime: '12:00', group: null, ...o });

describe('findClashes', () => {
  it('flags selected rows with overlapping times on the same date', () => {
    const c = findClashes([row(1), row(2, { startTime: '11:00', endTime: '13:00' })]);
    expect(c.get(1)).toBe(1);
    expect(c.get(2)).toBe(1);
  });
  it('treats a morning and an afternoon session on one day as no clash', () => {
    expect(findClashes([row(1), row(2, { startTime: '14:00', endTime: '16:00' })]).size).toBe(0);
  });
  it('touching end and start is not a clash', () => {
    expect(findClashes([row(1), row(2, { startTime: '12:00', endTime: '14:00' })]).size).toBe(0);
  });
  it('different groups never clash', () => {
    expect(findClashes([row(1, { group: 'CSE' }), row(2, { group: 'ECE' })]).size).toBe(0);
  });
  it('same group does clash', () => {
    expect(findClashes([row(1, { group: 'CSE' }), row(2, { group: 'CSE' })]).size).toBe(2);
  });
  it('ignores unselected rows and different dates', () => {
    expect(findClashes([row(1), row(2, { selected: false })]).size).toBe(0);
    expect(findClashes([row(1), row(2, { date: '2026-12-22' })]).size).toBe(0);
  });
  it('many rows sharing a date in separate slots do not clash', () => {
    const rows = [1, 2, 3, 4].map((i) => row(i, { startTime: i < 3 ? '10:00' : '14:00', endTime: i < 3 ? '12:00' : '16:00', group: `G${i}` }));
    expect(findClashes(rows).size).toBe(0);
  });
});

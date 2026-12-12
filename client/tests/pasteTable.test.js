import { describe, expect, it } from 'vitest';
import { parsePastedTable } from '../src/features/timetable/local';

describe('parsePastedTable', () => {
  it('reads tab, comma and multi-space separated rows with the shared date/time parser', () => {
    const text = [
      '21.12.2026\t10:00 AM to 12:00 PM\tBEFMK506\tEconomics and Financial Management',
      '21/12/2026, 2:00 PM - 4:00 PM, BDRSA501, Design of Reinforced Concrete Structures',
      '22-12-2026   14:00-16:00   BGTEA502   Geotechnical Engineering',
    ].join('\n');
    const rows = parsePastedTable(text, { dateOrder: 'DMY', today: '2026-12-12' });
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ date: '2026-12-21', startTime: '10:00', endTime: '12:00', subjectCode: 'BEFMK506' });
    expect(rows[1]).toMatchObject({ date: '2026-12-21', startTime: '14:00', endTime: '16:00', subjectCode: 'BDRSA501' });
    expect(rows[2]).toMatchObject({ date: '2026-12-22', subjectCode: 'BGTEA502' });
  });

  it('returns nothing for text with no exam rows', () => {
    expect(parsePastedTable('hello world', { today: '2026-12-12' })).toEqual([]);
  });
});

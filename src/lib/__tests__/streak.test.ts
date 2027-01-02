import { describe, it, expect } from 'vitest';
import { perfectStreak } from '../agenda';
import { defaultAppData } from '../defaults';
import { addDays, sameFlat } from '../utils';

const today = '2027-01-02';
const ok = { habits: { a: true, b: true } };
const withDays = (days: Record<string, { habits: Record<string, boolean> }>) => ({
  ...defaultAppData(),
  habits: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
  days,
});
const past = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [addDays(today, -1 - i), ok]));

describe('perfectStreak', () => {
  it('traverse le 1er janvier', () => {
    expect(perfectStreak(withDays({ ...past(39), [today]: ok }), today)).toBe(40);
  });
  it('journée en cours incomplète : la série tient', () => {
    expect(perfectStreak(withDays(past(39)), today)).toBe(39);
    expect(perfectStreak(withDays({ ...past(39), [today]: { habits: { a: true } } }), today)).toBe(39);
  });
  it('un jour raté casse la série', () => {
    const days = past(10);
    days[addDays(today, -3)] = { habits: { a: true, b: false } };
    expect(perfectStreak(withDays(days), today)).toBe(2);
    expect(perfectStreak(withDays({}), today)).toBe(0);
  });
});

describe('sameFlat', () => {
  it('compare valeurs et tableaux simples', () => {
    expect(sameFlat({ a: 1, l: ['x'] }, { a: 1, l: ['x'] })).toBe(true);
    expect(sameFlat({ a: 1, l: ['x'] }, { a: 1, l: ['y'] })).toBe(false);
    expect(sameFlat({ a: 1, l: ['x'] }, { a: 1, l: ['x', 'y'] })).toBe(false);
  });
});

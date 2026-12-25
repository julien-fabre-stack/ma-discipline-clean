import { describe, it, expect } from 'vitest';
import { mergeRing, parseCount, parseRing, parseWhen } from '../ringParse';

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime();
const p2 = (n: number) => String(n).padStart(2, '0');
const fr = (t: number) => {
  const d = new Date(t);
  return `${d.getDate()} déc. ${d.getFullYear()} à ${p2(d.getHours())}:${p2(d.getMinutes())}`;
};

function payload(): string {
  // Nuit 25→26 : 23:00-02:00 profond, 02:00-02:30 éveillé, 02:30-06:30 paradoxal.
  const seg: [number, number, string][] = [
    [at(25, 23), at(26, 2), 'Profond'],
    [at(26, 2), at(26, 2, 30), 'Éveillé'],
    [at(26, 2, 30), at(26, 6, 30), 'Paradoxal'],
    [at(25, 22, 30), at(26, 7), 'Au lit'],
  ];
  const hr: [number, string][] = [];
  for (let i = 0; i < 20; i++) hr.push([at(25, 23) + i * 9 * 60000, `${50 + i} bpm`]);
  hr.push([at(25, 18), '41 bpm']); // hors sommeil : ignoré
  return [
    'PASDATE', '25 déc. 2026 à 00:00', '26 déc. 2026 à 00:00', 'PAS', '11 240', '300',
    'DÉBUT', ...seg.map((s) => fr(s[0])), 'FIN', ...seg.map((s) => fr(s[1])), 'PHASE', ...seg.map((s) => s[2]),
    'CŒURDATE', ...hr.map((x) => fr(x[0])), 'Cœur', ...hr.map((x) => x[1]),
  ].join('\n');
}

describe('parseWhen / parseCount', () => {
  it('lit les formats de date de Raccourcis', () => {
    const t = at(25, 23, 14);
    for (const s of ['25 déc. 2026 à 23:14', '25 décembre 2026 à 23:14:00', '25/12/2026 23:14', 'ven. 25 déc. 2026, 23:14', '2026-12-25 23:14', '25 déc. 2026 à 23:14']) {
      expect(parseWhen(s)).toBe(t);
    }
    expect(parseWhen('2026-12-25T23:14:00+01:00')).toBe(Date.UTC(2026, 11, 25, 22, 14));
    expect(parseWhen('2026-12-25T23:14:00+0100')).toBe(Date.UTC(2026, 11, 25, 22, 14));
    expect(parseWhen('1er juil. 2026 à 8:05')).toBe(new Date(2026, 6, 1, 8, 5).getTime());
    expect(parseWhen('1 juin 2026')).toBe(new Date(2026, 5, 1).getTime());
    expect(parseWhen('hier')).toBeNull();
  });
  it('lit les nombres avec unité et espaces fines', () => {
    expect(parseCount('11\u202f240 pas')).toBe(11240);
    expect(parseCount('54,5 bpm')).toBe(54.5);
    expect(parseCount('abc')).toBeNull();
  });
});

describe('parseRing', () => {
  it('calcule sommeil, pouls et pas au bon jour', () => {
    const r = parseRing(payload(), '2026-12-26');
    expect(r.problems).toEqual([]);
    expect(r.days).toEqual({
      '2026-12-25': { steps: 11240 },
      '2026-12-26': { sleep: 420, rhr: 51 },
    });
  });
  it('ne compte pas deux fois un sommeil vu par deux sources', () => {
    const a = fr(at(25, 23)), b = fr(at(26, 5));
    const r = parseRing(`DEBUT\n${a}\n${a}\nFIN\n${b}\n${b}\nPHASE\nEndormi\nEndormi`, '2026-12-26');
    expect(r.days['2026-12-26'].sleep).toBe(360);
  });
  it('refuse des pas non groupés au lieu de les additionner', () => {
    const r = parseRing('PASDATE\n25/12/2026 10:00\n25/12/2026 11:00\nPAS\n500\n600', '2026-12-26');
    expect(r.days).toEqual({});
    expect(r.problems[0]).toContain('grouper par jour');
  });
  it('signale les listes incohérentes et le texte vide sans planter', () => {
    expect(parseRing('DEBUT\n25/12/2026 23:00\nFIN\nPHASE\nProfond', '2026-12-26').problems).toHaveLength(3);
    expect(parseRing('', '2026-12-26').days).toEqual({});
  });
});

describe('mergeRing', () => {
  const T = '2026-12-26';
  it('remplit, puis ne change rien au second passage', () => {
    const one = mergeRing({ [T]: { note: 'x' } }, { [T]: { sleep: 420 } }, T)!;
    expect(one[T]).toEqual({ note: 'x', measures: { sleep: 420 }, measuresAuto: { sleep: 420 } });
    expect(mergeRing(one, { [T]: { sleep: 420 } }, T)).toBeNull();
  });
  it('met à jour une valeur importée, jamais une valeur touchée à la main', () => {
    const auto = { [T]: { measures: { sleep: 400, steps: 9 }, measuresAuto: { sleep: 400, steps: 7 } } };
    const r = mergeRing(auto, { [T]: { sleep: 420, steps: 8 } }, T)!;
    expect(r[T].measures).toEqual({ sleep: 420, steps: 9 });
    expect(mergeRing({ [T]: { measures: { sleep: 380 } } }, { [T]: { sleep: 420 } }, T)).toBeNull();
    expect(mergeRing({ [T]: { measures: { sleep: null }, measuresAuto: { sleep: 400 } } }, { [T]: { sleep: 420 } }, T)).toBeNull();
  });
});

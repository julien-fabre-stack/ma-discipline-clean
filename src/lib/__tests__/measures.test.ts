import { describe, it, expect } from 'vitest';
import { formatMeasure, measuresLine, measuresSummary, parseMeasure } from '../measures';
import { defaultAppData } from '../defaults';
import { exportForClaude } from '@/features/nutrition/exportPdf';

describe('parseMeasure', () => {
  it('accepte les formats de sommeil courants', () => {
    for (const s of ['7h30', '7:30', '7,5', '7.5', ' 7 h 30 ', '7h30min']) {
      expect(parseMeasure('sleep', s)).toEqual({ ok: true, value: 450 });
    }
    expect(parseMeasure('sleep', '7h')).toEqual({ ok: true, value: 420 });
  });
  it('accepte virgule et espaces', () => {
    expect(parseMeasure('weight', '77,9')).toEqual({ ok: true, value: 77.9 });
    expect(parseMeasure('steps', '11 240')).toEqual({ ok: true, value: 11240 });
  });
  it('vide = effacer, pas 0', () => {
    expect(parseMeasure('steps', '  ')).toEqual({ ok: true, value: undefined });
  });
  it('rejette les valeurs invalides ou hors plage', () => {
    expect(parseMeasure('sleep', '7h75').ok).toBe(false);
    expect(parseMeasure('sleep', '450').ok).toBe(false);
    expect(parseMeasure('weight', '779').ok).toBe(false);
    expect(parseMeasure('rhr', '5').ok).toBe(false);
    expect(parseMeasure('steps', 'abc').ok).toBe(false);
  });
  it('aller-retour saisie → affichage', () => {
    expect(formatMeasure('sleep', 405)).toBe('6h45');
    expect(formatMeasure('weight', 77.9)).toBe('77,9');
    expect(formatMeasure('steps', undefined)).toBe('');
  });
});

describe('résumés', () => {
  it('ne moyenne que les jours renseignés', () => {
    const s = measuresSummary([{ steps: 10000, sleep: 420 }, undefined, { steps: 8000 }]);
    expect(s).toEqual(['Pas moy : 9000/jour · 2 jours', 'Sommeil moy : 7h00 · 1 jour']);
  });
  it('aucune mesure → rien', () => {
    expect(measuresLine({})).toBeNull();
    expect(measuresSummary([undefined, {}])).toEqual([]);
  });
});

describe('exportForClaude', () => {
  it('inclut eau, mesures, habitudes et notes quand elles existent', () => {
    const data = defaultAppData();
    data.days = {
      '2026-01-05': {
        water: 2.5,
        habits: { sport: true, medit: true },
        note: 'Nuit courte\nmal au genou',
        measures: { weight: 77.9, steps: 11240, sleep: 405, rhr: 54 },
      },
    };
    const out = exportForClaude(data, '2026-01-05', '2026-01-06');
    expect(out).toContain('Eau : 2.5 L');
    expect(out).toContain('Mesures : poids 77,9 kg | 11240 pas | sommeil 6h45 | pouls repos 54 bpm');
    expect(out).toContain('faites : Sport, Méditation');
    expect(out).toContain('Note : Nuit courte / mal au genou');
    expect(out).toContain('Pas moy : 11240/jour · 1 jour');
    expect(out.match(/^Mesures :/gm)).toHaveLength(1);
  });
  it('fonctionne sur un ancien jour sans aucune de ces données', () => {
    const out = exportForClaude(defaultAppData(), '2026-01-05', '2026-01-05');
    expect(out).toContain('Nutrition : non renseignée');
    expect(out).not.toContain('undefined');
    expect(out).not.toMatch(/^(Eau|Mesures|Habitudes|Note) :/m);
  });
  it('suit la frise : jour off, statut et période', () => {
    const data = defaultAppData();
    const status = data.agenda.statuses[0];
    data.agenda.activities = [{ id: 'vac', label: 'Vacances test', color: '#fff' }];
    data.agenda.periods = [
      { id: '1', kind: 'cycle', catId: 'off', start: '2026-01-05', end: '2026-01-06' },
      { id: '2', kind: 'status', catId: status.id, start: '2026-01-05', end: '2026-01-05' },
      { id: '3', kind: 'activity', catId: 'vac', start: '2026-01-05', end: '2026-01-05' },
    ];
    data.days = { '2026-01-06': { habits: { sport: true } } };
    const out = exportForClaude(data, '2026-01-05', '2026-01-08');
    expect(out).toContain(`lun. 5 janv. | Semaine off ---\nContexte : ${status.label}, Vacances test\nNutrition`);
    expect(out).toContain('Sport : repos prévu (off)');
    // Off mais sport fait : compté. Off sans sport : exclu du total.
    expect(out).toContain('Sport : 1/3 jours (+ 1 off, non comptés)');
    expect(out).toContain('jeu. 8 janv. | Séance ---');
  });
});

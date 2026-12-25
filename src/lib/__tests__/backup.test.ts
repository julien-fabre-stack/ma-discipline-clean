import { describe, it, expect } from 'vitest';
import { backupJson, restoreBackup } from '../backup';
import { defaultAppData } from '../defaults';
import { workoutIdsForDay } from '../workouts';

const access = { uid: 'u', email: 'b@example.com', password: 'motdepasse-secret' };

describe('sauvegarde JSON', () => {
  it("n'exporte jamais l'accès de la bague, sans modifier l'état", () => {
    const data = { ...defaultAppData(), ringAccess: access };
    expect(backupJson(data)).not.toContain('motdepasse-secret');
    expect(data.ringAccess).toEqual(access);
  });
  it('aller-retour : restaure les données et garde la bague active', () => {
    const saved = defaultAppData();
    saved.days = { '2026-01-05': { note: 'ok', water: 2 } };
    const r = restoreBackup(backupJson(saved), { ...defaultAppData(), ringAccess: access });
    expect(r?.days).toEqual(saved.days);
    expect(r?.ringAccess).toEqual(access);
  });
  it('refuse ce qui n\'est pas une sauvegarde', () => {
    const cur = defaultAppData();
    for (const t of ['', 'pas du json', 'null', '[]', '{}', '{"days":"x","workouts":[]}', '{"days":{}}']) {
      expect(restoreBackup(t, cur)).toBeNull();
    }
  });
});

describe('semaine type', () => {
  it('un jour vidé est un jour sans séance', () => {
    const data = defaultAppData();
    data.weekTemplate = { ...data.weekTemplate, 1: [] };
    expect(workoutIdsForDay(data, '2026-01-05')).toEqual([]);
  });
});

import { describe, it, expect } from 'vitest';
import { TSSR_DEFS, drawFromBag, shuffleIds, type TssrBag } from '../tssrDefs';

/** Générateur déterministe (LCG) pour des tests reproductibles. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const drawMany = (count: number, ids: number[], rng: () => number, start: TssrBag | null = null) => {
  const out: number[] = [];
  let bag = start;
  for (let i = 0; i < count; i++) {
    const r = drawFromBag(bag, ids, rng);
    if (!r) break;
    out.push(r.id);
    bag = r.bag;
  }
  return { out, bag };
};

describe('définitions TSSR', () => {
  it('le fichier embarqué est complet et sans doublon d’id', () => {
    expect(TSSR_DEFS.length).toBeGreaterThan(0);
    expect(new Set(TSSR_DEFS.map((d) => d.id)).size).toBe(TSSR_DEFS.length);
    expect(TSSR_DEFS.every((d) => d.terme.length > 0 && d.def.length > 0)).toBe(true);
  });

  it('shuffleIds conserve tous les éléments sans modifier l’entrée', () => {
    const ids = [1, 2, 3, 4, 5, 6];
    const sh = shuffleIds(ids, seeded(7));
    expect(ids).toEqual([1, 2, 3, 4, 5, 6]);
    expect(sh.slice().sort((a, b) => a - b)).toEqual(ids);
  });

  it('aucune répétition avant d’avoir tout vu', () => {
    const ids = TSSR_DEFS.map((d) => d.id);
    const { out, bag } = drawMany(ids.length, ids, seeded(42));
    expect(new Set(out).size).toBe(ids.length);
    expect(bag?.queue.length).toBe(0);
  });

  it('remélange ensuite, sans doublon à la jonction des cycles', () => {
    const ids = [1, 2, 3];
    for (let seed = 1; seed <= 50; seed++) {
      const { out } = drawMany(12, ids, seeded(seed));
      for (let c = 0; c < 4; c++) {
        expect(new Set(out.slice(c * 3, c * 3 + 3)).size).toBe(3);
      }
      for (let i = 1; i < out.length; i++) expect(out[i]).not.toBe(out[i - 1]);
    }
  });

  it('repart d’un mélange complet si le sac est invalide ou le fichier a changé', () => {
    const ids = [1, 2, 3, 4];
    const stale: TssrBag = { queue: [9, 2], last: 2, n: 4 };
    const resized: TssrBag = { queue: [2], last: 1, n: 3 };
    expect(drawFromBag(stale, ids, seeded(1))?.bag.queue.length).toBe(3);
    expect(drawFromBag(resized, ids, seeded(1))?.bag.queue.length).toBe(3);
    expect(drawFromBag(null, [], seeded(1))).toBeNull();
  });
});

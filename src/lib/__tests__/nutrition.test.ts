import { describe, it, expect } from 'vitest';
import { addToLibrary, dayTotals, isFoodUsed, libraryFoods, removeFromLibrary } from '../nutrition';
import { defaultAppData } from '../defaults';
import type { Food } from '@/types';

const riz: Food = { id: 'f1', name: 'Riz', unit: 'g', kcal: 350, p: 7, c: 78, f: 1 };
const lait: Food = { id: 'f2', name: 'Lait', unit: 'g', kcal: 46, p: 3, c: 5, f: 2 };
const data = {
  ...defaultAppData(),
  customFoods: [riz, lait],
  days: { '2027-01-01': { meals: { petitdej: [{ id: 'f1', qty: 200 }], dej: [], diner: [], snack: [] } } },
};

describe('retrait d\'un aliment', () => {
  it('aliment déjà mangé : masqué, et l\'historique garde ses calories', () => {
    const customFoods = removeFromLibrary(data, 'f1');
    expect(libraryFoods(customFoods).map((f) => f.id)).toEqual(['f2']);
    expect(dayTotals({ ...data, customFoods }, '2027-01-01').grand.kcal).toBe(700);
  });
  it('aliment jamais utilisé : réellement supprimé', () => {
    expect(removeFromLibrary(data, 'f2')).toEqual([riz]);
  });
  it('utilisé seulement dans un repas enregistré : masqué', () => {
    const d = { ...data, combos: [{ id: 'c', name: 'x', items: [{ id: 'f2', qty: 1 }] }] };
    expect(isFoodUsed(d, 'f2')).toBe(true);
    expect(removeFromLibrary(d, 'f2')).toHaveLength(2);
  });
});

describe('addToLibrary', () => {
  it('nouveau → ajouté ; déjà présent → même tableau', () => {
    expect(addToLibrary([riz], lait)).toEqual([riz, lait]);
    const foods = [riz];
    expect(addToLibrary(foods, riz)).toBe(foods);
  });
  it('retiré puis repris → de retour, sans doublon', () => {
    const back = addToLibrary(removeFromLibrary(data, 'f1'), riz);
    expect(back).toHaveLength(2);
    expect(libraryFoods(back)).toHaveLength(2);
  });
});

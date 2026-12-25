import { describe, it, expect } from 'vitest';
import { ringRecipe } from '../ringRecipe';

describe('ringRecipe', () => {
  it('contient les 4 valeurs et tous les titres attendus par parseRing', () => {
    const v = { login: 'https://a.test/x?key=1', email: 'b@example.com', password: 'pw123', send: 'https://c.test/(default)/d' };
    const out = ringRecipe(v);
    for (const s of [...Object.values(v), 'PASDATE', 'PAS', 'DEBUT', 'FIN', 'PHASE', 'COEURDATE', 'COEUR']) {
      expect(out).toContain(s);
    }
    expect(out).not.toContain('undefined');
  });
});

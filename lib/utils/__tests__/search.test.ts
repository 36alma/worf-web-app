import {describe, expect, it} from 'vitest';
import {matchesSearch, normalizeSearchText} from '../search';

describe('search', () => {
  it('ékezet- és kis-nagybetű-független', () => {
    expect(normalizeSearchText('Jegyzőkönyv ŰRLAP')).toBe('jegyzokonyv urlap');
    expect(matchesSearch(['Jegyzőkönyv'], 'jegyzokonyv')).toBe(true);
    expect(matchesSearch(['Jegyzokonyv'], 'JEGYZŐKÖNYV')).toBe(true);
    expect(matchesSearch(['Tűzoltó gyűlés'], 'tuzolto gyules')).toBe(true);
  });

  it('több szó esetén mindegyiknek szerepelnie kell, több mezőben is', () => {
    expect(matchesSearch(['Éves terv', 'Budapest'], 'eves budapest')).toBe(true);
    expect(matchesSearch(['Éves terv'], 'eves szeged')).toBe(false);
  });

  it('üres keresés mindent talál, üres mező nem hiba', () => {
    expect(matchesSearch([null, undefined], '   ')).toBe(true);
    expect(matchesSearch([null], 'x')).toBe(false);
  });
});

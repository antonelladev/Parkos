import { expect, it } from 'vitest';
import { liveText } from './live';
it('dice cuántas plazas quedan libres', () => {
  expect(liveText({ free: 7, total: 12 })).toBe('7 de 12 libres ahora');
  expect(liveText({ free: 1, total: 12 })).toBe('1 de 12 libre ahora');
  expect(liveText({ free: 0, total: 12 })).toBe('sin plazas libres ahora');
});

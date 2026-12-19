import { expect, it } from 'vitest';
import { backoff, errorLabel } from './worker.js';
it('duplica segundos con límite de quince minutos', () => {
  expect([1, 2, 3, 10, 11, 50].map(backoff)).toEqual([1, 2, 4, 512, 900, 900]);
});
it('omite mensajes y metadatos arbitrarios', () => {
  expect(errorLabel(Object.assign(Error('secret'), { code: '23514' }))).toBe(
    'Error 23514',
  );
  expect(
    errorLabel(Object.assign(Error(), { name: 'secret', code: 'secret' })),
  ).toBe('Error UNKNOWN');
});

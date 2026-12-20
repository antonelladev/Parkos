import { expect, it } from 'vitest';
import { freeCells, localDay, metrics } from './index.js';
it('reutiliza huecos y llena los seis bloques sin repetir', () => {
  const cells = freeCells([], 3601);
  expect(cells).toHaveLength(3600);
  expect(cells[10]).toEqual({ x: 0, y: 1 });
  expect(freeCells(cells.slice(1), 2)).toEqual([{ x: 0, y: 0 }]);
});
it('redondea ocupación y suma cobros sin perder centavos', () => {
  expect(metrics(3, 2, '9007199254740993', '2')).toMatchObject({
    percent: 67,
    total: '9007199254740995',
  });
  expect(metrics(0, 0, '0', '0').percent).toBeNull();
});
it('corta el día a medianoche de la instalación', () => {
  expect(localDay(new Date('2026-01-01T03:59Z'), 'America/La_Paz')).toBe(
    '2025-12-31',
  );
  expect(localDay(new Date('2026-01-01T04:00Z'), 'America/La_Paz')).toBe(
    '2026-01-01',
  );
});

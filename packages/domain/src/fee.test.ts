import { test, expect } from 'vitest';
import { calculateFee } from './index.js';
const fee = (minutes: number, ms = 0) =>
  calculateFee(
    {
      freeMinutes: 5,
      fractionMinutes: 15,
      fractionCents: 30n,
      hourCents: 100n,
      dayCents: 250n,
    },
    new Date(0),
    new Date(minutes * 60000 + ms),
  );
test('gratuidad, fracciones iniciadas y topes', () => {
  expect(() => fee(0, -1)).toThrow();
  expect([
    fee(5),
    fee(5, 1),
    fee(15),
    fee(15, 1),
    fee(46),
    fee(60),
    fee(60, 1),
    fee(136),
    fee(1440),
    fee(1440, 1),
  ]).toEqual([0n, 30n, 30n, 60n, 100n, 100n, 130n, 250n, 250n, 280n]);
});
test('el importe nunca baja', () => {
  for (let i = 1; i <= 3000; i++)
    expect(fee(i)).toBeGreaterThanOrEqual(fee(i - 1));
});

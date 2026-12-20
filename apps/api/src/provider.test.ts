import { test, expect } from 'vitest';
import { balance, SimulatedProvider } from './provider.js';
test('firma el cuerpo exacto y exige el secreto correcto', () => {
  const p = new SimulatedProvider('a');
  const event = { eventId: '1', reference: 'r', status: 'succeeded' };
  const raw = Buffer.from(JSON.stringify(event)),
    signature = p.sign(raw);
  expect(p.verifyWebhook(raw, signature)).toEqual(event);
  expect(() => p.verifyWebhook(Buffer.from(raw + ' '), signature)).toThrow();
  expect(() =>
    new SimulatedProvider('b').verifyWebhook(raw, signature),
  ).toThrow();
});
test('vuelto exacto y faltante', () => {
  expect(balance('9007199254740993', '9007199254740990')).toBe('3');
  expect(balance('100', '125')).toBe('-25');
});

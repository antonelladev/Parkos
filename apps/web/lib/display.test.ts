import { test, expect } from 'vitest';
import { roleLabel, zoneLabel } from './display';
test.each([
  ['owner', 'Propietario'],
  ['admin', 'Administrador'],
  ['operator', 'Operador'],
  ['cashier', 'Cajero'],
  ['auditor', 'Auditor'],
  ['other', 'Rol desconocido'],
])('rol %s', (key, label) => expect(roleLabel(key)).toBe(label));
test('zona de La Paz', () =>
  expect(zoneLabel('America/La_Paz')).toBe('La Paz, GMT-4'));

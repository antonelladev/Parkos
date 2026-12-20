import { test, expect } from 'vitest';
import { next, steps, type GuideState } from './guide';
const admin: GuideState = {
  role: 'owner',
  facility: true,
  spaces: false,
  rates: false,
  shift: false,
};
test('sigue el orden instalación, plazas, tarifas, caja y consola', () => {
  expect(next('instalaciones', { ...admin, facility: false })).toMatchObject({
    section: 'instalaciones',
    here: true,
  });
  expect(next('instalaciones', admin)).toMatchObject({
    section: 'plazas',
    here: false,
  });
  expect(next('plazas', { ...admin, spaces: true }).section).toBe('tarifas');
  expect(next('tarifas', { ...admin, rates: true })).toMatchObject({
    section: 'caja',
    here: false,
  });
  expect(next('caja', { ...admin, rates: true, shift: true })).toMatchObject({
    section: 'consola',
    here: false,
  });
  expect(
    next('consola', { ...admin, rates: true, shift: true, unpaid: 2 }).text,
  ).toContain('2 salidas');
});
test('las plazas son opcionales una vez hay tarifas', () => {
  expect(next('plazas', { ...admin, rates: true }).section).toBe('caja');
});
test('quien no administra ni cobra recibe indicaciones sin acciones', () => {
  const auditor = { ...admin, role: 'auditor', shift: null };
  expect(next('tarifas', auditor)).toMatchObject({ action: undefined });
  expect(
    steps({ ...auditor, rates: true }).map((s) => s.section),
  ).not.toContain('caja');
  expect(next('consola', { ...auditor, rates: true }).text).toContain(
    'consultar',
  );
});

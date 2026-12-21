import { it, expect, vi } from 'vitest';
import { profile, earningsQuery, listingWindows } from '@parkos/contracts';
import { price, windows, slug, inbox, type Visit } from './owner';
import { translate } from './client';
it('valida perfil, periodo y mensajes', () => {
  expect(profile.parse({ displayName: ' Ana ' }).displayName).toBe('Ana');
  for (const p of [
    { phone: '123' },
    { vehiclePlate: 'abc' },
    { displayName: 'A' },
    { userId: 'x' },
  ])
    expect(profile.safeParse({ displayName: 'Ana', ...p }).success).toBe(false);
  expect(
    earningsQuery.safeParse({
      from: '2024-01-01T00:00Z',
      to: '2025-01-02T00:00Z',
    }).success,
  ).toBe(false);
  expect(translate('profile_required')).toContain('placa');
  expect(translate('payment_state')).toContain('decidió');
});
it('fracciones, tope, noches y slug', () => {
  const real = new Intl.NumberFormat('es-BO');
  vi.stubGlobal('Intl', {
    NumberFormat: class {
      format(n: number) {
        if (typeof n === 'bigint') throw TypeError('Hermes');
        return real.format(n);
      }
    },
  });
  try {
    expect(price('5,01', '', 'car').tariff.fractionCents).toBe('251');
    expect(price('5', '', 'car').preview).toBe(
      '2 h = Bs 10,00 · 1 día = Bs 40,00',
    );
  } finally {
    vi.unstubAllGlobals();
  }
  expect(() => price('5', '4', 'car')).toThrow();
  expect(slug('Garaje Ñu', '123')).toBe('garaje-nu-123');
  for (const i of [0, 1, 2])
    expect(listingWindows.parse({ windows: windows(i) }).windows).toHaveLength(
      [7, 5, 14][i],
    );
});
it('prioriza solicitudes vigentes y exceso enviado', () => {
  const rows = [3, 1, 2].map((n) => ({
    status: 'requested',
    expiresAt: new Date(n),
    payments: n === 1 ? [{ kind: 'overtime', status: 'submitted' }] : [],
  })) as Visit[];
  const g = inbox(rows, 1);
  expect(g.active).toEqual([rows[2], rows[0]]);
  expect(g.proofs).toHaveLength(1);
});

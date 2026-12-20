import { it, expect } from 'vitest';
import { bookingQuery, bookingPage } from '@parkos/contracts';
import { entryReason, progress, type Detail } from './pass';
import { translate } from './client';
import { theme } from '../theme';
import { tokens } from '../../../../packages/ui/src/tokens';
const from = new Date(2026, 11, 21, 14),
  to = new Date(+from + 3600000);
const quote = { amountCents: '1250', currency: 'BOB' };
const d: Detail = {
  id: crypto.randomUUID(),
  listingId: crypto.randomUUID(),
  spaceId: crypto.randomUUID(),
  title: 'Garaje',
  demo: true,
  from,
  to,
  expiresAt: from,
  status: 'confirmed',
  checkedInAt: null,
  checkedOutAt: null,
  finalCents: null,
  quote,
  payments: [{ ...quote, kind: 'booking', status: 'accepted', demo: true }],
};
it('mantiene ambos temas y la paleta fija de D7', () =>
  expect(theme).toEqual(tokens));
it('abre quince minutos antes y excluye el fin', () => {
  expect(entryReason(d, +from - 900001)).toBe('Disponible desde las 13:45');
  expect(entryReason(d, +from - 900000)).toBe('');
  expect(entryReason(d, +to - 1)).toBe('');
  expect(entryReason(d, +to)).toBe('Terminó el período');
});
it('vence sin esperar otra reserva', () => {
  const pending = { ...d, status: 'requested' as const, payments: [] };
  expect(progress(pending, +from - 1)).toEqual({
    step: 0,
    message: 'Esperando al dueño',
    action: '',
  });
  expect(progress(pending, +from).message).toBe('Vencida');
});
it.each([
  ['pending', 1, 'Subir comprobante'],
  ['submitted', 2, ''],
  ['rejected', 2, 'Subir otro comprobante'],
  ['accepted', 2, 'Llegué, marcar entrada'],
] as const)('pago %s determina paso y acción', (status, step, action) => {
  expect(
    progress({ ...d, payments: [{ ...d.payments[0], status }] }, +from),
  ).toMatchObject({ step, action });
});
it('separa salida, exceso y liquidación', () => {
  const inside = { ...d, checkedInAt: from };
  expect(progress(inside, +to)).toMatchObject({
    step: 3,
    action: 'Salir, marcar salida',
  });
  const done = { ...inside, checkedOutAt: to, finalCents: '1550' };
  const overtime = {
    ...d.payments[0],
    kind: 'overtime' as const,
    amountCents: '300',
  };
  expect(
    progress({ ...done, overtime: { ...overtime, status: 'pending' } }, +to)
      .action,
  ).toBe('Subir comprobante del exceso');
  expect(progress({ ...done, overtime }, +to)).toEqual({
    step: 4,
    message: 'Total final',
    action: '',
  });
});
it('muestra la hora local y las salidas de error', () => {
  expect(translate('too_early', from)).toBe(
    'Puedes marcar la entrada desde las 13:45.',
  );
  expect(translate('payment_qr_missing')).toContain(
    'Vuelve a revisar en unos minutos.',
  );
  expect(translate('offline')).toBe('Sin conexión. Revisa tus datos o Wi-Fi.');
  expect(translate('booking_unavailable')).toBe(
    'Ese horario ya no está libre. Elige otra hora.',
  );
  expect(translate('low_accuracy')).toContain('Sal al aire libre');
});
it('conserva la precisión del cursor y valida límites y páginas', () => {
  const before = '2026-12-21T14:00:00.123456Z|' + d.id;
  expect(bookingQuery.parse({ before, limit: '50' })).toEqual({
    before,
    limit: 50,
  });
  expect(
    bookingPage.parse({
      items: [{ ...d, paymentKind: 'booking', paymentStatus: 'accepted' }],
      nextBefore: before,
    }).nextBefore,
  ).toBe(before);
  for (const q of [{ before: 'x' }, { limit: '51' }, { limit: 0 }])
    expect(bookingQuery.safeParse(q).success).toBe(false);
});

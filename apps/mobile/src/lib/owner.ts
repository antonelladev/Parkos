import * as c from '@parkos/contracts';
import { calculateFee } from '@parkos/domain';
import type { z } from 'zod';
import { money } from './client';
export type Listing = z.infer<typeof c.ownerListings>[number];
export type Visit = z.infer<typeof c.ownerPage>['items'][number];
export const slug = (name: string, suffix: string) =>
  (name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'espacios') +
  '-' +
  suffix;
export const templates = [
  'Todos los días, 24 h',
  'Lun a vie, 08:00 – 18:00',
  'Noches, 19:00 – 07:00',
  'Personalizado',
];
export function windows(
  i: number,
  days: number[] = [],
  start = '08:00',
  end = '18:00',
) {
  const week = [0, 1, 2, 3, 4, 5, 6];
  return (i === 3 ? days : i === 1 ? week.slice(1, 6) : week).flatMap(
    (weekday) =>
      i === 2
        ? [
            { weekday, startsAt: '00:00', endsAt: '07:00' },
            { weekday, startsAt: '19:00', endsAt: '24:00' },
          ]
        : [
            {
              weekday,
              startsAt: i === 0 ? '00:00' : start,
              endsAt: i === 0 ? '24:00' : end,
            },
          ],
  );
}
export function hours(rows: Listing['windows']) {
  const template = templates
    .slice(0, 3)
    .find((_, i) => JSON.stringify(windows(i)) === JSON.stringify(rows));
  return (
    template ??
    rows
      .map(
        (w) =>
          ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'][w.weekday] +
          ' ' +
          w.startsAt +
          ' – ' +
          w.endsAt,
      )
      .join(' · ')
  );
}
function cents(input: string) {
  if (!/^\d+([.,]\d{1,2})?$/.test(input))
    throw Error('Revisa el precio en Bs.');
  const [n, d = ''] = input.split(/[.,]/);
  return BigInt(n + d.padEnd(2, '0'));
}
export function price(
  hour: string,
  day: string,
  vehicleType: Listing['vehicleType'],
) {
  const h = cents(hour),
    d = day ? cents(day) : 8n * h;
  const rate = {
    freeMinutes: 0,
    fractionMinutes: 30,
    fractionCents: (h + 1n) / 2n,
    hourCents: h,
    dayCents: d,
  };
  const tariff = c.newTariff.safeParse({
    ...rate,
    vehicleType,
    fractionCents: String(rate.fractionCents),
    hourCents: String(h),
    dayCents: String(d),
  });
  if (!tariff.success || !h)
    throw Error(
      'El precio debe ser positivo y el día debe costar al menos una hora.',
    );
  const fee = (n: number) =>
    money(String(calculateFee(rate, new Date(0), new Date(n * 3600000))));
  return {
    tariff: tariff.data,
    preview: '2 h = ' + fee(2) + ' · 1 día = ' + fee(24),
  };
}
export function inbox(rows: Visit[], now: number) {
  const active = rows
    .filter((v) => v.status === 'requested' && +v.expiresAt > now)
    .sort((a, b) => +a.expiresAt - +b.expiresAt);
  const upcoming = rows.filter(
    (v) =>
      v.status === 'confirmed' &&
      !v.checkedOutAt &&
      (+v.to > now || v.checkedInAt),
  );
  const proofs = rows.flatMap((v) =>
    v.payments.filter((p) => p.status === 'submitted').map((p) => ({ v, p })),
  );
  return {
    active,
    upcoming,
    proofs,
    past: rows.filter((v) => !active.includes(v) && !upcoming.includes(v)),
  };
}

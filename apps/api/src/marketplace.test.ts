import { test, expect } from 'vitest';
import {
  marketSearch,
  requestBooking,
  listingWindows,
  newListing,
  editListing,
} from '@parkos/contracts';
import { calculateFee } from '@parkos/domain';
import { price } from './marketplace.js';
const future = Date.now() + 86400000;
const period = {
  from: new Date(future).toISOString(),
  to: new Date(future + 1800000).toISOString(),
};
test('límites de duración, radio y datos administrados por servidor', () => {
  const query = {
    ...period,
    vehicleType: 'car',
    lat: '-16',
    lng: '-68',
    radiusKm: '10',
  };
  expect(marketSearch.parse(query).radiusKm).toBe(10);
  expect(marketSearch.safeParse({ ...query, radiusKm: '10.1' }).success).toBe(
    false,
  );
  const input = { ...period, listingId: crypto.randomUUID() };
  expect(requestBooking.safeParse(input).success).toBe(true);
  for (const ms of [1799999, 604800001])
    expect(
      requestBooking.safeParse({
        ...input,
        to: new Date(future + ms).toISOString(),
      }).success,
    ).toBe(false);
  expect(
    requestBooking.safeParse({ ...input, driverId: crypto.randomUUID() })
      .success,
  ).toBe(false);
  expect(
    newListing.safeParse({
      title: 'Garage',
      vehicleType: 'car',
      address: 'Calle',
      lat: 91,
      lng: 0,
    }).success,
  ).toBe(false);
  expect(editListing.safeParse({ isDemo: true }).success).toBe(false);
});
test('rechaza medianoche y solapes pero admite horarios contiguos', () => {
  const w = { weekday: 1, startsAt: '10:00', endsAt: '12:00' };
  for (const startsAt of ['09:00', '11:59', '12:00']) {
    expect(
      listingWindows.safeParse({
        windows: [w, { ...w, startsAt, endsAt: '13:00' }],
      }).success,
    ).toBe(startsAt === '12:00');
  }
  expect(
    listingWindows.safeParse({ windows: [{ ...w, endsAt: '02:00' }] }).success,
  ).toBe(false);
});
test('cotiza con la tarifa del dominio y conserva centavos como texto', () => {
  const expected = calculateFee(
    {
      freeMinutes: 0,
      fractionMinutes: 15,
      fractionCents: 125n,
      hourCents: 450n,
      dayCents: 1500n,
    },
    new Date(period.from),
    new Date(period.to),
  );
  expect(
    price(
      {
        currency: 'BOB',
        free_minutes: 0,
        fraction_minutes: 15,
        fraction_cents: '125',
        hour_cents: '450',
        day_cents: '1500',
      },
      period,
    ),
  ).toEqual({ amountCents: String(expected), currency: 'BOB' });
});

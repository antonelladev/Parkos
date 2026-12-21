import { expect, it } from 'vitest';
import { listingWindows } from '@parkos/contracts';
import { parseLocation, toDays, toWindows, type Day } from './publish';
const week = (day: Partial<Day>) =>
  Array.from({ length: 7 }, () => ({
    open: true,
    from: '08:00',
    to: '20:00',
    ...day,
  }));
it('lee la ubicación copiada de Google Maps', () => {
  expect(parseLocation(' -16.5103, -68.1299 ')).toEqual({
    lat: -16.5103,
    lng: -68.1299,
  });
  for (const bad of ['', '-16,5', '-91.1, 0.1', '0.1, 181.1', 'La Paz'])
    expect(parseLocation(bad)).toBeNull();
});
it('convierte horarios de ida y vuelta, también de madrugada y 24 horas', () => {
  for (const day of [
    {},
    { from: '00:00', to: '00:00' },
    { from: '18:00', to: '02:00' },
    { from: '08:00', to: '00:00' },
  ]) {
    const windows = toWindows(week(day));
    expect(listingWindows.safeParse({ windows }).success).toBe(true);
    expect(toDays(windows)).toEqual(week(day));
  }
  const weekend = week({}).map((d, i) => ({ ...d, open: i === 6 }));
  expect(toWindows(weekend)).toHaveLength(1);
  expect(toDays(toWindows(weekend))).toEqual(weekend);
});
it('no simplifica un horario partido', () => {
  expect(
    toDays([
      { weekday: 1, startsAt: '08:00', endsAt: '12:00' },
      { weekday: 1, startsAt: '14:00', endsAt: '18:00' },
    ]),
  ).toBeNull();
});

import type { listingWindows } from '@parkos/contracts';
import type { z } from 'zod';

export type Window = z.infer<typeof listingWindows>['windows'][number];
export type Day = { open: boolean; from: string; to: string };
export const weekdays = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
];
/** Acepta lo que copia Google Maps: «-17.7833, -63.1821». */
export function parseLocation(value: string) {
  const match = /^\s*(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\s*$/.exec(value);
  if (!match) return null;
  const lat = Number(match[1]),
    lng = Number(match[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}
/** Un cierre a las 00:00 es el final del día. Si cierra de madrugada, el resto pasa al día siguiente. */
export function toWindows(days: Day[]): Window[] {
  return days.flatMap((day, weekday) => {
    if (!day.open) return [];
    if (day.to === '00:00' || day.to > day.from)
      return [
        {
          weekday,
          startsAt: day.from,
          endsAt: day.to === '00:00' ? '24:00' : day.to,
        },
      ];
    return [
      { weekday, startsAt: day.from, endsAt: '24:00' },
      { weekday: (weekday + 1) % 7, startsAt: '00:00', endsAt: day.to },
    ];
  });
}
const order = (rows: Window[]) =>
  JSON.stringify(
    rows.map((w) => [w.weekday, w.startsAt, w.endsAt].join(' ')).sort(),
  );
/** Devuelve null si el horario tiene más de un turno por día: ese se edita en la app. */
export function toDays(rows: Window[]): Day[] | null {
  const late = (weekday: number) =>
    rows.some(
      (w) =>
        w.weekday === weekday && w.endsAt === '24:00' && w.startsAt !== '00:00',
    );
  const days = weekdays.map((_, weekday) => {
    const own = rows.find(
      (w) =>
        w.weekday === weekday &&
        !(
          w.startsAt === '00:00' &&
          w.endsAt !== '24:00' &&
          late((weekday + 6) % 7)
        ),
    );
    if (!own) return { open: false, from: '08:00', to: '20:00' };
    const rest =
      own.endsAt === '24:00' && own.startsAt !== '00:00'
        ? rows.find(
            (w) =>
              w.weekday === (weekday + 1) % 7 &&
              w.startsAt === '00:00' &&
              w.endsAt !== '24:00',
          )
        : undefined;
    return {
      open: true,
      from: own.startsAt,
      to: rest?.endsAt ?? (own.endsAt === '24:00' ? '00:00' : own.endsAt),
    };
  });
  return order(toWindows(days)) === order(rows) ? days : null;
}

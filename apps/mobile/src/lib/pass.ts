import type { booking, bookingDetail } from '@parkos/contracts';
import type { z } from 'zod';
import { localTime } from './client';
export type Booking = z.infer<typeof booking>;
export type Detail = z.infer<typeof bookingDetail>;
export const steps = [
  'Solicitada',
  'Confirmada',
  'Pago',
  'Estacionado',
  'Finalizada',
];
export function status(d: Booking, now: number) {
  if (d.checkedOutAt) return 'Finalizada';
  if (d.checkedInAt) return 'Estacionado';
  if (d.status === 'requested' && now >= +d.expiresAt) return 'Vencida';
  return {
    requested: 'Solicitada',
    confirmed: 'Confirmada',
    cancelled: 'Cancelada',
    expired: 'Vencida',
    rejected: 'Rechazada',
  }[d.status];
}
export function schedule(d: Booking) {
  const day = (v: Date) =>
    v.toLocaleDateString('es-BO', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }) + ' ';
  return (
    day(d.from) +
    localTime(d.from).slice(11) +
    ' – ' +
    (d.to.toDateString() === d.from.toDateString() ? '' : day(d.to)) +
    localTime(d.to).slice(11)
  );
}
export function entryReason(d: Booking, now: number) {
  if (now < +d.from - 900000)
    return (
      'Disponible desde las ' + localTime(new Date(+d.from - 900000)).slice(11)
    );
  return now >= +d.to ? 'Terminó el período' : '';
}
export function progress(d: Detail, now: number) {
  const state = status(d, now);
  if (d.status !== 'confirmed')
    return {
      step: 0,
      message: state === 'Solicitada' ? 'Esperando al dueño' : state,
      action: '',
    };
  const p = d.checkedOutAt
    ? d.overtime
    : d.payments.find((p) => p.kind === 'booking');
  if (d.checkedOutAt && (!p || p.status === 'accepted'))
    return { step: 4, message: 'Total final', action: '' };
  if (!d.checkedOutAt && d.checkedInAt)
    return {
      step: 3,
      message: Math.max(0, Math.floor((now - +d.checkedInAt) / 60000)) + ' min',
      action: 'Salir, marcar salida',
    };
  if (p?.status === 'accepted')
    return {
      step: 2,
      message: 'Pago aceptado',
      action: 'Llegué, marcar entrada',
    };
  const step = d.checkedOutAt ? 4 : p?.status === 'pending' ? 1 : 2;
  if (p?.status === 'submitted')
    return { step, message: 'Comprobante en revisión', action: '' };
  if (p?.status === 'rejected')
    return {
      step,
      message:
        'El dueño no reconoció el pago. Revisa el monto y sube otro comprobante.',
      action: 'Subir otro comprobante',
    };
  return {
    step,
    message: 'Pago pendiente',
    action: d.checkedOutAt
      ? 'Subir comprobante del exceso'
      : 'Subir comprobante',
  };
}

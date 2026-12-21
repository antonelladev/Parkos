import * as c from '@parkos/contracts';
import type { z } from 'zod';
export function period(local: string, minutes: string) {
  const start = new Date(local.replace(' ', 'T')),
    n = Number(minutes);
  if (
    !/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(local) ||
    !Number.isInteger(n) ||
    n < 30 ||
    n > 10080 ||
    !(+start > Date.now()) ||
    localTime(start) !== local
  )
    throw Error('Revisa el inicio futuro y la duración de 30 a 10080 minutos.');
  return {
    from: start.toISOString(),
    to: new Date(+start + n * 60000).toISOString(),
  };
}
export function localTime(d: Date) {
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16)
    .replace('T', ' ');
}
export function money(value: string) {
  const n = BigInt(value);
  return (
    'Bs ' +
    // Hermes (Android) no acepta BigInt en Intl.
    new Intl.NumberFormat('es-BO').format(Number(n / 100n)) +
    ',' +
    String(n % 100n).padStart(2, '0')
  );
}
export function affordable(value: string, max: string) {
  if (!max) return true;
  if (!/^\d+([.,]\d{1,2})?$/.test(max)) throw Error('Precio máximo inválido');
  const [whole, part = ''] = max.split(/[.,]/);
  return BigInt(value) <= BigInt(whole + part.padEnd(2, '0'));
}
const errors: Record<string, string> = {
  ...c.driverErrors,
  profile_required:
    'Antes de reservar, dinos tu nombre y tu placa. El dueño los ve para saber quién llega.',
  listing_incomplete: 'Falta completar: horarios, plazas o precio.',
  payment_state: 'Ese pago ya se decidió.',
  too_far: 'Estás a más de 200 m del lugar. Acércate y vuelve a intentar.',
  low_accuracy:
    'El GPS no es preciso todavía. Sal al aire libre y espera unos segundos.',
  payment_not_accepted: 'El dueño aún no aceptó tu pago.',
  payment_qr_missing:
    'El dueño todavía no cargó su QR. Vuelve a revisar en unos minutos.',
  offline: 'Sin conexión. Revisa tus datos o Wi-Fi.',
  booking_state: 'La reserva cambió. Actualiza el detalle.',
  own_listing: 'No puedes reservar tu propia publicación.',
  booking_unavailable: 'Ese horario ya no está libre. Elige otra hora.',
  request_in_progress: 'Solicitud en curso. Reintenta.',
  conflict: 'Conflicto al guardar.',
  unauthorized: 'Vuelve a iniciar sesión.',
  validation_failed: 'Revisa los datos enviados.',
  not_found: 'No encontramos el recurso.',
};
export function translate(code: string, from?: Date) {
  if (code === 'too_early' && from)
    return (
      'Puedes marcar la entrada desde las ' +
      localTime(new Date(+from - 900000)).slice(11) +
      '.'
    );
  return errors[code] ?? 'No se pudo completar la operación.';
}
export const attempt = () =>
  Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
export async function request<T>(
  token: string,
  path: string,
  schema: z.ZodType<T>,
  body?: unknown,
  method = 'POST',
  key = attempt(),
  from?: Date,
) {
  const res = await fetch(
    process.env.EXPO_PUBLIC_API_URL +
      '/v1/' +
      (path.startsWith('/') ? path.slice(1) : 'marketplace/' + path),
    {
      method: body === undefined ? 'GET' : method,
      headers: {
        Authorization: 'Bearer ' + token,
        ...(body === undefined
          ? {}
          : { 'Content-Type': 'application/json', 'Idempotency-Key': key }),
      },
      body: JSON.stringify(body),
    },
  ).catch(() => {
    throw Error(translate('offline'));
  });
  const data = await res.json();
  if (!res.ok)
    throw Object.assign(
      Error(
        res.status === 413
          ? 'La imagen es demasiado grande.'
          : path.startsWith('/') && data.error?.code === 'booking_state'
            ? 'Esa solicitud ya no está vigente.'
            : translate(c.apiError.parse(data).error.code, from),
      ),
      { code: data.error?.code },
    );
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw Error('Respuesta inesperada del servidor.');
  return parsed.data;
}

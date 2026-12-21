'use client';
import { useRef, useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Button, Card, Field } from '@parkos/ui';
import type * as c from '@parkos/contracts';
import type { z } from 'zod';
import { parseLocation, toDays, toWindows, weekdays } from '../lib/publish';
import { publish } from './publish-action';

const vehicles = { car: 'Autos', motorcycle: 'Motos', truck: 'Camiones' };
type Vehicle = keyof typeof vehicles;
const states = {
  draft: 'borrador',
  published: 'visible en la app',
  paused: 'pausado',
};
const errors: Record<string, string> = {
  listing_incomplete: 'Falta una plaza activa, la tarifa o el horario.',
  forbidden: 'Sin permiso.',
  unavailable: 'No se pudo confirmar. Reintenta con los mismos datos.',
};
const hint = 'text-sm text-muted';
const box = 'size-5 flex-none';
const time =
  'min-h-11 min-w-0 rounded-lg border border-border-strong bg-bg px-2 text-text';
async function readQr(file: File) {
  if (!['image/png', 'image/jpeg'].includes(file.type))
    throw Error('El QR debe ser una imagen PNG o JPG.');
  if (file.size > 1048576) throw Error('El QR pesa más de 1 MB.');
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(Error('No se pudo leer el QR.'));
    reader.readAsDataURL(file);
  });
  return {
    mime: file.type as 'image/png' | 'image/jpeg',
    base64: url.slice(url.indexOf(',') + 1),
  };
}
export function Publish({
  facility,
  facilities,
  spaces,
  rates,
  listings,
}: {
  facility: z.infer<typeof c.facility>;
  facilities: z.infer<typeof c.facilities>;
  spaces: z.infer<typeof c.space>[];
  rates: z.infer<typeof c.tariff>[];
  listings: z.infer<typeof c.ownerListings>;
}) {
  const first = listings[0];
  const [busy, start] = useTransition();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [days, setDays] = useState(() =>
    first?.windows.length
      ? toDays(first.windows)
      : weekdays.map(() => ({ open: true, from: '08:00', to: '20:00' })),
  );
  const last = useRef<{ value: string; key: string } | null>(null);
  const router = useRouter();
  const base = '/app/' + facility.organizationId + '/';
  const missing = (type: Vehicle) =>
    !spaces.some((s) => s.vehicleType === type && s.status === 'active')
      ? 'faltan plazas activas'
      : !rates.some((r) => r.vehicleType === type)
        ? 'falta la tarifa'
        : '';
  const visible = listings.some((l) => l.status === 'published');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const text = (k: string) => String(data.get(k) ?? '').trim();
    setError('');
    setNotice('');
    start(async () => {
      try {
        const place = parseLocation(text('location'));
        if (!place)
          throw Error(
            'Escribe la ubicación como la copia Google Maps, por ejemplo -17.7833, -63.1821.',
          );
        const chosen = data.getAll('vehicle') as Vehicle[];
        if (!chosen.length && !visible)
          throw Error('Elige al menos un tipo de vehículo.');
        const windows = days && toWindows(days);
        if (windows && !windows.length)
          throw Error('Marca al menos un día abierto.');
        const file = data.get('qr');
        const body = {
          listing: {
            title: text('title'),
            description: text('description'),
            address: text('address'),
            ...place,
          },
          vehicles: chosen,
          windows,
          qr: file instanceof File && file.size ? await readQr(file) : null,
        };
        const value = JSON.stringify(body);
        if (last.current?.value !== value)
          last.current = { value, key: crypto.randomUUID() };
        const result = await publish(
          facility.organizationId,
          facility.id,
          body,
          last.current.key,
        ).catch(() => ({ error: 'unavailable' }));
        if (result.error)
          throw Error(
            errors[result.error] ??
              'Revisa los datos. Los horarios de un día no pueden cruzarse con los del siguiente.',
          );
        last.current = null;
        setNotice(
          chosen.length
            ? 'Listo. Tu estacionamiento ya aparece en la app.'
            : 'Listo. Tu estacionamiento ya no aparece en la app.',
        );
        router.refresh();
      } catch (e) {
        setError((e as Error).message);
      }
    });
  }
  return (
    <div className="grid min-w-0 grid-cols-1 gap-5">
      {facilities.length > 1 ? (
        <label>
          Instalación
          <select
            className="block w-full min-w-0 rounded-lg border border-border bg-surface p-3"
            value={facility.id}
            onChange={(e) => router.push('?facility=' + e.target.value)}
          >
            {facilities.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
                {f.isDemo ? ' · DEMO' : ''}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="text-muted">
          {facility.name}
          {facility.isDemo ? ' · DEMO' : ''}
        </p>
      )}
      <h1>Publicar</h1>
      <p className="max-w-prose text-muted">
        Muestra este estacionamiento a los conductores que buscan lugar en la
        app Parkos. Verán el precio de tu tarifa y cuántas plazas tienes libres
        en ese momento, según las entradas y salidas de la Consola.
      </p>
      {error && <Alert>{error}</Alert>}
      <div role="status">{notice}</div>
      <Card className="p-5">
        <form className="grid min-w-0 gap-5" onSubmit={submit}>
          <Field
            label="Nombre que verán los conductores"
            name="title"
            minLength={3}
            maxLength={80}
            defaultValue={first?.title ?? facility.name}
            required
          />
          <Field
            label="Dirección"
            name="address"
            defaultValue={first?.address}
            help="Se muestra solo a quien tenga una reserva confirmada. Antes se ve la zona aproximada."
            required
          />
          <Field
            label="Ubicación"
            name="location"
            defaultValue={first && first.lat + ', ' + first.lng}
            placeholder="-17.7833, -63.1821"
            help="En Google Maps, haz clic derecho sobre la entrada y copia los dos números."
            required
          />
          <Field
            label="Descripción (opcional)"
            name="description"
            maxLength={1000}
            defaultValue={first?.description}
            help="Por ejemplo: techado, con vigilancia, altura máxima 2,10 m."
          />
          <fieldset className="grid gap-2">
            <legend className="font-semibold">Vehículos que publicas</legend>
            {(Object.keys(vehicles) as Vehicle[]).map((type) => {
              const why = missing(type);
              const listing = listings.find((l) => l.vehicleType === type);
              return (
                <label key={type} className="flex min-h-11 items-center gap-3">
                  <input
                    className={box}
                    type="checkbox"
                    name="vehicle"
                    value={type}
                    disabled={!!why}
                    defaultChecked={
                      !why && (!first || listing?.status === 'published')
                    }
                  />
                  <span>
                    {vehicles[type]}
                    <small className="text-muted">
                      {why
                        ? ' · ' + why
                        : listing
                          ? ' · ' + states[listing.status]
                          : ''}
                    </small>
                  </span>
                </label>
              );
            })}
            <p className={hint}>
              Desmarca un tipo para dejar de mostrarlo. Prepara lo que falte en{' '}
              <a
                className="font-semibold underline"
                href={base + 'plazas?facility=' + facility.id}
              >
                Plazas
              </a>{' '}
              y{' '}
              <a
                className="font-semibold underline"
                href={base + 'tarifas?facility=' + facility.id}
              >
                Tarifas
              </a>
              .
            </p>
          </fieldset>
          <fieldset className="grid gap-2">
            <legend className="font-semibold">Horario</legend>
            {days ? (
              <>
                {[1, 2, 3, 4, 5, 6, 0].map((i) => {
                  const day = days[i]!,
                    name = weekdays[i]!;
                  const set = (change: Partial<typeof day>) =>
                    setDays(
                      days.map((d, n) => (n === i ? { ...d, ...change } : d)),
                    );
                  return (
                    <div
                      key={name}
                      className="flex min-h-11 flex-wrap items-center gap-3"
                    >
                      <label className="flex w-32 items-center gap-3">
                        <input
                          className={box}
                          type="checkbox"
                          checked={day.open}
                          onChange={(e) => set({ open: e.target.checked })}
                        />
                        {name}
                      </label>
                      {day.open ? (
                        <>
                          <input
                            className={time}
                            type="time"
                            required
                            aria-label={name + ', abre'}
                            value={day.from}
                            onChange={(e) => set({ from: e.target.value })}
                          />
                          <span aria-hidden>a</span>
                          <input
                            className={time}
                            type="time"
                            required
                            aria-label={name + ', cierra'}
                            value={day.to}
                            onChange={(e) => set({ to: e.target.value })}
                          />
                        </>
                      ) : (
                        <span className="text-muted">Cerrado</span>
                      )}
                    </div>
                  );
                })}
                <p className={hint}>
                  Para 24 horas pon de 00:00 a 00:00. Si cierras de madrugada,
                  escribe esa hora: de 18:00 a 02:00.
                </p>
              </>
            ) : (
              <p className={hint}>
                Este horario tiene varios turnos por día y se conserva como
                está. Cámbialo en la app, en «Espacios».
              </p>
            )}
          </fieldset>
          <Field
            label={
              first?.hasPaymentQr
                ? 'Cambiar el QR de cobro (opcional)'
                : 'QR de cobro de tu banco'
            }
            name="qr"
            type="file"
            className="py-2.5"
            accept="image/png,image/jpeg"
            required={!first?.hasPaymentQr}
            help="El conductor te paga directo con este QR. Parkos no recibe el dinero. PNG o JPG de hasta 1 MB."
          />
          <p className={hint}>
            Las reservas y los comprobantes se aceptan en la app Parkos con esta
            misma cuenta: Cuenta, «Soy dueño», «Solicitudes».
          </p>
          <Button type="submit" disabled={busy}>
            {busy
              ? 'Guardando…'
              : visible
                ? 'Guardar cambios'
                : 'Publicar en la app'}
          </Button>
        </form>
      </Card>
    </div>
  );
}

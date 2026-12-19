'use client';
import { useRef, useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Card, Field, Alert } from '@parkos/ui';
import type { z } from 'zod';
import type * as c from '@parkos/contracts';
import { saveParking } from './parking-action';
const vehicles = { car: 'Auto', motorcycle: 'Moto', truck: 'Camión' };
type Vehicle = keyof typeof vehicles;
const titles = { consola: 'Consola', tarifas: 'Tarifas', plazas: 'Plazas' };
const errors: Record<string, string> = {
  conflict: 'Ya existe una plaza con esa etiqueta.',
  space_occupied: 'La plaza está ocupada.',
  space_unavailable: 'La plaza no está disponible.',
  plate_inside: 'La placa ya está dentro.',
  missing_tariff: 'Falta configurar la tarifa.',
  already_closed: 'La salida ya fue registrada.',
  unavailable: 'No se pudo confirmar. Reintenta con los mismos datos.',
  forbidden: 'Sin permiso.',
};
function money(value: string, currency: string) {
  const digits = value.padStart(3, '0');
  return currency + ' ' + digits.slice(0, -2) + ',' + digits.slice(-2);
}
function cents(value: string) {
  if (!/^\d{1,17}([.,]\d{1,2})?$/.test(value)) throw Error('Importe inválido');
  const [whole, decimal = ''] = value.split(/[.,]/);
  return BigInt(whole + decimal.padEnd(2, '0')).toString();
}
const select =
  'block w-full min-w-0 rounded-lg border border-border bg-surface p-3';
const grid = 'grid min-w-0 gap-4 sm:grid-cols-2 items-end';
export function Parking({
  section,
  facility,
  facilities,
  role,
  spaces,
  rates,
  sessions,
  plate,
}: {
  section: keyof typeof titles;
  facility: z.infer<typeof c.facility>;
  facilities: z.infer<typeof c.facilities>;
  role: string;
  spaces: z.infer<typeof c.space>[];
  rates: z.infer<typeof c.tariff>[];
  sessions: z.infer<typeof c.parkingSession>[];
  plate: string;
}) {
  const manage = ['owner', 'admin'].includes(role);
  const operate = manage || ['operator', 'cashier'].includes(role);
  const [vehicleType, choose] = useState<Vehicle>('car');
  const [busy, start] = useTransition();
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const last = useRef<{ value: string; key: string } | null>(null);
  const router = useRouter();
  const rate = rates.find((t) => t.vehicleType === vehicleType);
  const base = '/app/' + facility.organizationId + '/';
  function send(
    path: string,
    body: object,
    message: string,
    form?: HTMLFormElement,
  ) {
    if (busy) return;
    setError('');
    setNotice('');
    const value = JSON.stringify([path, body]);
    if (last.current?.value !== value)
      last.current = { value, key: crypto.randomUUID() };
    const key = last.current.key;
    start(async () => {
      const response = await saveParking(
        facility.organizationId,
        facility.id,
        path,
        body,
        key,
      ).catch(() => ({ error: 'unavailable' }));
      if ('error' in response) {
        setError(
          errors[response.error ?? ''] ??
            'Revisa los datos e inténtalo otra vez.',
        );
        return;
      }
      last.current = null;
      setNotice(
        response.total
          ? 'Total calculado ' +
              money(response.total.amount, response.total.currency) +
              '. El cobro todavía no se registra en Parkos.'
          : message,
      );
      if (form) {
        form.reset();
        form.querySelector('input')?.focus();
      }
      if (path === 'sessions' && plate)
        router.replace('?facility=' + facility.id);
      else router.refresh();
    });
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget,
      data = new FormData(form);
    const field = (k: string) => String(data.get(k) ?? '').trim();
    if (section === 'plazas')
      send(
        'spaces',
        {
          vehicleType,
          zone: field('zone'),
          prefix: field('prefix'),
          from: Number(field('from')),
          count: Number(field('count')),
        },
        'Plazas creadas.',
      );
    else if (section === 'consola')
      send(
        'sessions',
        {
          vehicleType,
          plate: field('plate'),
          spaceId: field('space') || undefined,
        },
        'Entrada registrada.',
        form,
      );
    else {
      try {
        const fractionCents = cents(field('fraction')),
          hourCents = cents(field('hour')),
          dayCents = cents(field('day'));
        if (
          BigInt(fractionCents) > BigInt(hourCents) ||
          BigInt(hourCents) > BigInt(dayCents)
        )
          throw Error();
        send(
          'tariffs',
          {
            vehicleType,
            fractionCents,
            hourCents,
            dayCents,
            freeMinutes: Number(field('free')),
            fractionMinutes: Number(field('minutes')),
          },
          'Tarifa guardada.',
        );
      } catch {
        setError(
          'Usa hasta dos decimales y respeta el orden fracción ≤ hora ≤ día.',
        );
      }
    }
  }
  const types = (
    <label>
      Tipo de vehículo
      <select
        className={select}
        value={vehicleType}
        onChange={(e) => choose(e.target.value as Vehicle)}
      >
        {Object.entries(vehicles).map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
  const missing = !rate && (
    <p>
      Falta la tarifa para {vehicles[vehicleType].toLowerCase()}.{' '}
      {manage ? (
        <a className="link" href={base + 'tarifas?facility=' + facility.id}>
          Configurar en Tarifas
        </a>
      ) : (
        'Pide al administrador que la configure.'
      )}
    </p>
  );
  return (
    <div className="grid min-w-0 grid-cols-1 gap-5">
      {facilities.length > 1 ? (
        <label>
          Instalación
          <select
            className={select}
            value={facility.id}
            onChange={(e) => router.push('?facility=' + e.target.value)}
          >
            {facilities.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="text-muted">{facility.name}</p>
      )}
      <h1>{titles[section]}</h1>
      {error && <Alert>{error}</Alert>}
      <div role="status">{notice}</div>
      {section === 'plazas' && (
        <>
          {manage && (
            <Card className="p-5">
              <form className={grid} onSubmit={submit}>
                <Field
                  label="Zona"
                  name="zone"
                  defaultValue="General"
                  required
                />
                <Field
                  label="Prefijo"
                  name="prefix"
                  defaultValue="A-"
                  maxLength={60}
                />
                <Field
                  label="Desde"
                  name="from"
                  type="number"
                  min={0}
                  defaultValue={1}
                  required
                />
                <Field
                  label="Cantidad"
                  name="count"
                  type="number"
                  min={1}
                  max={200}
                  defaultValue={1}
                  required
                />
                {types}
                <Button type="submit" disabled={busy}>
                  Crear plazas
                </Button>
              </form>
            </Card>
          )}
          {!spaces.length && <p>Aún no hay plazas.</p>}
          {spaces.map((s, i) => (
            <div key={s.id}>
              {spaces[i - 1]?.zone !== s.zone && (
                <h2 className="mb-3 text-xl font-bold">{s.zone}</h2>
              )}
              <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
                <p>
                  {s.label} · {vehicles[s.vehicleType]} ·{' '}
                  {s.occupied
                    ? 'Ocupada'
                    : s.status === 'active'
                      ? 'Libre'
                      : 'Fuera de servicio'}
                </p>
                {manage && (
                  <Button
                    variant="secondary"
                    disabled={busy || s.occupied}
                    onClick={() =>
                      send(
                        'spaces/' + s.id,
                        {
                          status:
                            s.status === 'active' ? 'out_of_service' : 'active',
                        },
                        'Plaza actualizada.',
                      )
                    }
                  >
                    {s.status === 'active' ? 'Desactivar' : 'Activar'}
                  </Button>
                )}
              </Card>
            </div>
          ))}
        </>
      )}
      {section === 'tarifas' && (
        <>
          <p>
            Los cambios solo afectan a entradas nuevas. Importes en{' '}
            {facility.currency}.
          </p>
          {manage && (
            <Card className="p-5">
              <form className={grid} onSubmit={submit}>
                {types}
                <Field
                  label="Minutos gratis"
                  name="free"
                  type="number"
                  min={0}
                  defaultValue={0}
                  required
                />
                <label>
                  Minutos por fracción
                  <select className={select} name="minutes" defaultValue="15">
                    {[1, 2, 3, 4, 5, 6, 10, 12, 15, 20, 30, 60].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
                <Field
                  label="Por fracción"
                  name="fraction"
                  inputMode="decimal"
                  required
                />
                <Field
                  label="Por hora"
                  name="hour"
                  inputMode="decimal"
                  required
                />
                <Field
                  label="Por día"
                  name="day"
                  inputMode="decimal"
                  required
                />
                <Button type="submit" disabled={busy}>
                  Guardar tarifa
                </Button>
              </form>
            </Card>
          )}
          {Object.entries(vehicles).map(([type, label]) => {
            const t = rates.find((r) => r.vehicleType === type);
            return (
              <Card key={type} className="grid gap-2 p-5">
                <h2 className="text-xl font-bold">{label}</h2>
                {t ? (
                  <p>
                    Versión {t.version} · {t.freeMinutes} min gratis ·{' '}
                    {money(t.fractionCents, t.currency)} cada{' '}
                    {t.fractionMinutes} min · {money(t.hourCents, t.currency)}{' '}
                    por hora · {money(t.dayCents, t.currency)} por día
                  </p>
                ) : (
                  <p>Sin configurar</p>
                )}
              </Card>
            );
          })}
        </>
      )}
      {section === 'consola' && (
        <>
          {operate && (
            <Card className="p-5">
              <form className={grid} onSubmit={submit}>
                <Field
                  label="Placa"
                  name="plate"
                  required
                  minLength={3}
                  autoComplete="off"
                />
                {types}
                <label>
                  Plaza opcional
                  <select key={vehicleType} className={select} name="space">
                    <option value="">Sin asignar</option>
                    {spaces
                      .filter(
                        (s) =>
                          s.vehicleType === vehicleType &&
                          !s.occupied &&
                          s.status === 'active',
                      )
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.zone} · {s.label}
                        </option>
                      ))}
                  </select>
                </label>
                <Button type="submit" disabled={busy || !rate}>
                  Registrar entrada
                </Button>
                {missing}
              </form>
            </Card>
          )}
          <h2 className="text-xl font-bold">Vehículos dentro</h2>
          <form className={grid}>
            <input type="hidden" name="facility" value={facility.id} />
            <Field
              label="Buscar por placa"
              name="plate"
              defaultValue={plate}
              pattern="[a-zA-Z0-9 \-]*"
              maxLength={10}
            />
            <Button type="submit" variant="secondary">
              Buscar
            </Button>
          </form>
          <p className="text-muted">
            Hasta 100 entradas recientes · {facility.timezone}. El cobro todavía
            no se registra en Parkos.
          </p>
          {!sessions.length && <p>No hay vehículos para mostrar.</p>}
          {sessions.map((s) => (
            <Card key={s.id} className="grid gap-3 p-5 sm:grid-cols-2">
              <div>
                <strong>{s.plate}</strong> ·{' '}
                {spaces.find((p) => p.id === s.spaceId)?.label ?? 'Sin plaza'}
                <p>
                  {new Date(s.enteredAt).toLocaleString('es-BO', {
                    timeZone: facility.timezone,
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })}
                </p>
                <p>Estimado {money(s.amountCents, s.currency)}</p>
              </div>
              {operate && (
                <Button
                  disabled={busy}
                  onClick={() => {
                    if (
                      window.confirm(
                        '¿Registrar la salida de ' +
                          s.plate +
                          '? El total se calculará al cerrar.',
                      )
                    )
                      send('sessions/' + s.id + '/exit', {}, '');
                  }}
                >
                  Registrar salida
                </Button>
              )}
            </Card>
          ))}
        </>
      )}
    </div>
  );
}

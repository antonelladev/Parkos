'use client';
import {
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type ReactNode,
} from 'react';
import { useRouter } from 'next/navigation';
import { Button, Card, Field, Alert } from '@parkos/ui';
import type { z } from 'zod';
import type * as c from '@parkos/contracts';
import { cashAction, saveParking } from './parking-action';
import { LivePage } from './live';
const vehicles = { car: 'Auto', motorcycle: 'Moto', truck: 'Camión' };
type Vehicle = keyof typeof vehicles;
const titles = {
  caja: 'Caja',
  consola: 'Consola',
  tarifas: 'Tarifas',
  plazas: 'Plazas',
};
const errors: Record<string, string> = {
  grid_full: 'No hay suficientes celdas libres.',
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
const grid = 'grid min-w-0 gap-4 sm:grid-cols-2 items-start';
const hint = 'text-sm text-muted';
export function Parking({
  guide,
  shift,
  unpaid,
  closures,
  section,
  facility,
  facilities,
  role,
  spaces,
  rates,
  sessions,
  plate,
}: {
  guide: ReactNode;
  shift: z.infer<typeof c.currentShift> | null;
  unpaid: z.infer<typeof c.unpaid>[];
  closures: Closure[];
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
  const [draft, setDraft] = useState({ prefix: 'A-', from: 1, count: 1 });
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
              '.'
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
          'Usa hasta dos decimales. El precio de un tramo no puede superar al de la hora, ni la hora al del día.',
        );
      }
    }
  }
  const types = (
    <div className="grid min-w-0 gap-2">
      <label>
        Tipo de vehículo
        <select
          className={select}
          aria-describedby="vehicle-hint"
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
      <span id="vehicle-hint" className={hint}>
        {section === 'tarifas'
          ? 'Cada tipo de vehículo tiene su propia tarifa.'
          : section === 'plazas'
            ? 'Qué vehículos caben en estas plazas.'
            : 'Define qué tarifa se cobra.'}
      </span>
    </div>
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
        <div className="grid gap-2">
          <label>
            Instalación
            <select
              className={select}
              value={facility.id}
              aria-describedby="facility-hint"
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
          <span id="facility-hint" className={hint}>
            Lo que ves y registras abajo es solo de esta instalación.
          </span>
        </div>
      ) : (
        <p className="text-muted">
          {facility.name}
          {facility.isDemo ? ' · DEMO' : ''}
        </p>
      )}
      <h1>{titles[section]}</h1>
      {guide}
      {error && <Alert>{error}</Alert>}
      <div role="status">{notice}</div>
      {operate && section === 'caja' && (
        <Cash {...{ shift, unpaid, closures, facility }} desk />
      )}
      {section === 'plazas' && (
        <>
          {manage && (
            <Card className="grid gap-4 p-5">
              <h2 className="text-lg font-bold">Crear plazas</h2>
              <form
                className={grid}
                onSubmit={submit}
                onChange={(e) => {
                  const data = new FormData(e.currentTarget);
                  setDraft({
                    prefix: String(data.get('prefix') ?? ''),
                    from: Number(data.get('from')),
                    count: Number(data.get('count')),
                  });
                }}
              >
                <Field
                  label="Zona"
                  name="zone"
                  defaultValue="General"
                  help="Agrupa plazas, por ejemplo «Planta baja» o «Techada»."
                  required
                />
                <Field
                  label="Prefijo"
                  name="prefix"
                  defaultValue="A-"
                  help="Texto que va antes del número de cada plaza."
                  maxLength={60}
                />
                <Field
                  label="Desde"
                  name="from"
                  type="number"
                  min={0}
                  defaultValue={1}
                  help="Número de la primera plaza."
                  required
                />
                <Field
                  label="Cantidad"
                  name="count"
                  type="number"
                  min={1}
                  max={200}
                  defaultValue={1}
                  help="Cuántas plazas crear de una vez (hasta 200)."
                  required
                />
                {types}
                <div className="grid gap-2 self-end">
                  <p className={hint} aria-live="polite">
                    {Number.isInteger(draft.from) &&
                    Number.isInteger(draft.count) &&
                    draft.count > 0
                      ? draft.count === 1
                        ? 'Se creará la plaza ' +
                          draft.prefix +
                          draft.from +
                          '.'
                        : 'Se crearán ' +
                          draft.count +
                          ' plazas: de ' +
                          draft.prefix +
                          draft.from +
                          ' hasta ' +
                          draft.prefix +
                          (draft.from + draft.count - 1) +
                          '.'
                      : ''}
                  </p>
                  <Button type="submit" disabled={busy}>
                    Crear plazas
                  </Button>
                </div>
              </form>
            </Card>
          )}
          <h2 className="text-xl font-bold">Plazas creadas</h2>
          {manage && (
            <LivePage
              facility={facility}
              role={role}
              editor
              add={() =>
                send(
                  'spaces',
                  {
                    prefix: draft.prefix,
                    zone: 'General',
                    from: draft.from,
                    count: 1,
                    vehicleType,
                  },
                  'Plaza creada.',
                )
              }
            />
          )}
          {!spaces.length && <p>Aún no hay plazas.</p>}
          {spaces.length > 0 && manage && (
            <p className={hint}>
              «Desactivar» deja una plaza fuera de servicio (por ejemplo, en
              reparación): no se podrá asignar a entradas nuevas. Una plaza
              ocupada no se puede desactivar. «Activar» la vuelve a habilitar.
            </p>
          )}
          {spaces.map((s, i) => (
            <div key={s.id}>
              {spaces[i - 1]?.zone !== s.zone && (
                <h3 className="mb-3 text-lg font-bold">{s.zone}</h3>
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
          {manage && (
            <Card className="grid gap-4 p-5">
              <h2 className="text-lg font-bold">Guardar una tarifa</h2>
              <p className={hint}>
                Importes en {facility.currency}, con coma o punto para los
                centavos. Cómo se calcula: cada hora completa cuesta el precio
                «Por hora»; lo que sobra de la última hora se cobra por tramos,
                sin pasar del precio de una hora. Un día nunca cuesta más que el
                precio «Por día». Ejemplo con tramos de 15 minutos a 1,25 y la
                hora a 4: 40 minutos son 3 tramos = 3,75.
              </p>
              <form className={grid} onSubmit={submit}>
                {types}
                <Field
                  label="Minutos gratis"
                  name="free"
                  type="number"
                  min={0}
                  defaultValue={0}
                  help="Si el vehículo sale antes de estos minutos, no paga."
                  required
                />
                <div className="grid min-w-0 gap-2">
                  <label>
                    Cobrar por tramos de (minutos)
                    <select
                      className={select}
                      name="minutes"
                      defaultValue="15"
                      aria-describedby="minutes-hint"
                    >
                      {[1, 2, 3, 4, 5, 6, 10, 12, 15, 20, 30, 60].map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                  <span id="minutes-hint" className={hint}>
                    Cada cuántos minutos sube el precio dentro de una hora.
                  </span>
                </div>
                <Field
                  label="Precio de cada tramo"
                  name="fraction"
                  inputMode="decimal"
                  help="Lo que se suma por cada tramo empezado."
                  required
                />
                <Field
                  label="Por hora"
                  name="hour"
                  inputMode="decimal"
                  help="Precio de una hora completa. Igual o mayor que un tramo."
                  required
                />
                <Field
                  label="Por día"
                  name="day"
                  inputMode="decimal"
                  help="Máximo por cada 24 horas. Igual o mayor que una hora."
                  required
                />
                <div className="grid gap-2 self-end">
                  <p className={hint}>
                    Guardar crea una versión nueva. Los vehículos que ya están
                    dentro siguen con la tarifa con la que entraron.
                  </p>
                  <Button type="submit" disabled={busy}>
                    Guardar tarifa
                  </Button>
                </div>
              </form>
            </Card>
          )}
          <h2 className="text-xl font-bold">Tarifas vigentes</h2>
          {Object.entries(vehicles).map(([type, label]) => {
            const t = rates.find((r) => r.vehicleType === type);
            return (
              <Card key={type} className="grid gap-2 p-5">
                <h3 className="text-lg font-bold">{label}</h3>
                {t ? (
                  <p>
                    Versión {t.version} · {t.freeMinutes} min gratis ·{' '}
                    {money(t.fractionCents, t.currency)} cada{' '}
                    {t.fractionMinutes} min · {money(t.hourCents, t.currency)}{' '}
                    por hora · {money(t.dayCents, t.currency)} por día
                  </p>
                ) : (
                  <p>
                    Sin configurar: aún no se pueden registrar entradas de este
                    tipo.
                  </p>
                )}
              </Card>
            );
          })}
        </>
      )}
      {section === 'consola' && (
        <>
          {operate && (
            <Card className="grid gap-4 p-5">
              <h2 className="text-lg font-bold">Llega un vehículo</h2>
              <form className={grid} onSubmit={submit}>
                <Field
                  label="Placa"
                  name="plate"
                  required
                  minLength={3}
                  autoComplete="off"
                  help="Letras y números. Los espacios y guiones se quitan y se guarda en mayúsculas."
                />
                {types}
                <div className="grid min-w-0 gap-2">
                  <label>
                    Plaza opcional
                    <select
                      key={vehicleType}
                      className={select}
                      name="space"
                      aria-describedby="space-hint"
                    >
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
                  <span id="space-hint" className={hint}>
                    Solo aparecen plazas libres de este tipo de vehículo.
                  </span>
                </div>
                <div className="grid gap-2 self-end">
                  <Button type="submit" disabled={busy || !rate}>
                    Registrar entrada
                  </Button>
                  <p className={hint}>
                    Empieza a contar el tiempo desde ahora.
                  </p>
                </div>
                {missing}
              </form>
            </Card>
          )}
          <h2 className="text-xl font-bold">Vehículos dentro</h2>
          <p className={hint}>
            Cuando un vehículo se va, pulsa «Registrar salida»: se detiene el
            tiempo, se calcula el total y pasa a «Pendientes de cobro».
          </p>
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
            Se muestran hasta 100 entradas recientes; usa la búsqueda para
            encontrar otras. Horas en {facility.timezone}.
          </p>
          {!sessions.length && <p>No hay vehículos para mostrar.</p>}
          {sessions.map((s) => (
            <Card key={s.id} className="grid gap-3 p-5 sm:grid-cols-2">
              <div>
                <strong>
                  {s.simulated ? 'SIM · ' : ''}
                  {s.plate}
                </strong>{' '}
                · {spaces.find((p) => p.id === s.spaceId)?.label ?? 'Sin plaza'}
                <p>
                  {new Date(s.enteredAt).toLocaleString('es-BO', {
                    timeZone: facility.timezone,
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })}
                </p>
                <p>Estimado hasta ahora {money(s.amountCents, s.currency)}</p>
              </div>
              {operate && !s.simulated && (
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
          {operate && (
            <Cash {...{ shift, unpaid, closures, facility }} desk={false} />
          )}
        </>
      )}
    </div>
  );
}

type Closure = z.infer<typeof c.closure>;
function difference(row: Closure) {
  return row.difference === '0'
    ? 'Cuadra'
    : (row.difference.startsWith('-') ? 'Faltante ' : 'Sobrante ') +
        money(row.difference.replace('-', ''), row.currency);
}
function Cash({
  facility,
  desk,
  shift,
  closures,
  unpaid,
}: {
  facility: z.infer<typeof c.facility>;
  desk: boolean;
  shift: z.infer<typeof c.currentShift> | null;
  closures: Closure[];
  unpaid: z.infer<typeof c.unpaid>[];
}) {
  const [busy, start] = useTransition();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [closing, setClosing] = useState(false);
  const router = useRouter();
  const last = useRef<{ value: string; key: string } | null>(null);
  const format = (v: string) => money(v, facility.currency);
  function send(path: string, body: object = {}) {
    if (busy) return;
    setError('');
    setMessage('');
    const value = JSON.stringify([path, body]);
    if (last.current?.value !== value)
      last.current = { value, key: crypto.randomUUID() };
    const key = last.current.key;
    start(async () => {
      const r = await cashAction(
        facility.organizationId,
        facility.id,
        path,
        body,
        key,
      );
      if (!r.ok) {
        setError(
          'code' in r && r.code === 'pending_qr'
            ? 'Confirma o cancela los QR pendientes.'
            : 'No se pudo completar. Revisa los datos y el estado de la caja.',
        );
        router.refresh();
        return;
      }
      last.current = null;
      const data = r.data;
      if ('difference' in data) {
        setClosing(false);
        setMessage(
          'Esperado ' +
            format(data.expected) +
            ' · Contado ' +
            format(data.counted) +
            ' · ' +
            difference(data),
        );
      } else if ('status' in data)
        setMessage(
          data.status === 'succeeded'
            ? 'Pagado · ' + format(data.amount)
            : data.status === 'cancelled'
              ? 'QR cancelado'
              : 'QR pendiente',
        );
      else setMessage('Caja abierta');
      router.refresh();
    });
  }
  return (
    <section className="grid min-w-0 gap-4 [overflow-wrap:anywhere]">
      {error && <Alert>{error}</Alert>}
      <div role="status">{message}</div>
      {desk ? (
        <Card className="grid gap-4 p-5">
          <h2 className="text-lg font-bold">
            {shift ? 'Caja abierta' : 'Caja cerrada'}
          </h2>
          {shift && (
            <p>
              Cobros en efectivo: {shift.cashCount} · QR simulados:{' '}
              {shift.qrCount}
            </p>
          )}
          <p className="text-sm text-muted">
            {!shift
              ? 'Fondo inicial: el efectivo que tienes en la caja al empezar el turno (por ejemplo, monedas para dar vuelto). Puede ser 0.'
              : closing
                ? 'Cuenta todo el efectivo que hay en la caja y escríbelo. Parkos lo compara con lo que debería haber (fondo inicial más cobros en efectivo) y te muestra si cuadra, falta o sobra.'
                : 'Mientras la caja está abierta puedes cobrar en la Consola. Pulsa «Cerrar caja» al terminar tu turno.'}
          </p>
          {shift && !closing ? (
            <Button disabled={busy} onClick={() => setClosing(true)}>
              Cerrar caja
            </Button>
          ) : (
            <form
              key={shift?.id ?? 'open'}
              className="grid gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                try {
                  const amount = cents(String(data.get('amount')));
                  if (shift)
                    send('shifts/current/close', {
                      counted: amount,
                      note: String(data.get('note')),
                    });
                  else send('shifts', { openingFloat: amount });
                } catch {
                  setError(
                    'Usa un importe positivo o cero con hasta dos decimales.',
                  );
                }
              }}
            >
              <Field
                label={
                  (shift ? 'Efectivo contado' : 'Fondo inicial') +
                  ' (' +
                  facility.currency +
                  ')'
                }
                name="amount"
                inputMode="decimal"
                required
              />
              {shift && (
                <Field label="Nota opcional" name="note" maxLength={500} />
              )}
              <Button type="submit" disabled={busy}>
                {shift ? 'Confirmar cierre' : 'Abrir caja'}
              </Button>
              {shift && (
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => setClosing(false)}
                >
                  Volver sin cerrar
                </Button>
              )}
            </form>
          )}
        </Card>
      ) : (
        <>
          <h2 className="text-xl font-bold">Pendientes de cobro</h2>
          <p className="text-sm text-muted">
            Vehículos que ya salieron y falta cobrar. En efectivo: escribe
            cuánto te entregó el cliente y Parkos calcula el vuelto. Con QR: se
            genera un código de prueba (simulado, no mueve dinero).
          </p>
          {!shift && (
            <p>
              Para cobrar debes{' '}
              <a
                className="link"
                href={
                  '/app/' +
                  facility.organizationId +
                  '/caja?facility=' +
                  facility.id
                }
              >
                abrir la caja
              </a>
              .
            </p>
          )}
          {!unpaid.length && <p>No hay salidas pendientes de cobro.</p>}
          {unpaid.map((s) => (
            <Bill
              key={s.id}
              session={s}
              currency={facility.currency}
              enabled={!!shift && !busy}
              send={send}
            />
          ))}
        </>
      )}
      {shift?.pending.map((p) => (
        <Card className="grid min-w-0 gap-3 p-5" key={p.id}>
          <strong>SIMULADO: no se mueve dinero real</strong>
          <p className="text-sm text-muted">
            «Simular pago del cliente» hace como si el cliente pagara.
            «Actualizar» consulta si ya se pagó. «Cancelar» anula este QR para
            cobrar de otra forma.
          </p>
          <p>
            QR pendiente · {format(p.amount)}{' '}
            {unpaid.find((s) => s.id === p.sessionId)?.plate}
          </p>
          <code className="break-all">{p.qrPayload}</code>
          {p.canSimulate && (
            <Button
              disabled={busy}
              onClick={() =>
                send('payments/' + p.id + '/simulate-confirmation')
              }
            >
              Simular pago del cliente
            </Button>
          )}
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => send('payments/' + p.id)}
          >
            Actualizar
          </Button>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => send('payments/' + p.id + '/cancel')}
          >
            Cancelar
          </Button>
        </Card>
      ))}
      {closures.length > 0 && (
        <>
          <h2 className="text-xl font-bold">Últimos cierres</h2>
          <p className="text-sm text-muted">
            Resultado de cada cierre de caja: si el efectivo contado cuadró,
            faltó o sobró.
          </p>
          {closures.map((r) => (
            <Card key={r.id} className="grid gap-2 p-5">
              <p>
                {r.mine
                  ? 'Tu caja'
                  : `Otro cajero (código ${r.cashierId.slice(0, 8)})`}
              </p>
              <p>
                {new Date(r.closedAt).toLocaleString('es-BO', {
                  timeZone: facility.timezone,
                })}{' '}
                · {facility.timezone}
              </p>
              <strong>{difference(r)}</strong>
            </Card>
          ))}
        </>
      )}
    </section>
  );
}
function Bill({
  session: s,
  currency,
  enabled,
  send,
}: {
  session: z.infer<typeof c.unpaid>;
  currency: string;
  enabled: boolean;
  send: (path: string, body: object) => void;
}) {
  const [value, setValue] = useState('');
  const path = 'sessions/' + s.id + '/payments';
  const received = /^\d{1,17}([.,]\d{1,2})?$/.test(value) ? cents(value) : null;
  const change = received === null ? null : BigInt(received) - BigInt(s.amount);
  return (
    <Card className="grid min-w-0 gap-3 p-5">
      <strong>
        {s.plate} · {money(s.amount, currency)}
      </strong>
      {s.pending ? (
        <p>QR simulado pendiente</p>
      ) : (
        <>
          <Field
            label="Efectivo recibido"
            inputMode="decimal"
            disabled={!enabled}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <p aria-live="polite">
            {change !== null && change >= 0n
              ? 'Vuelto ' + money(String(change), currency)
              : value
                ? 'Revisa el importe recibido'
                : ''}
          </p>
          <Button
            disabled={!enabled || change === null || change < 0n}
            onClick={() => send(path, { method: 'cash', received })}
          >
            Cobrar en efectivo
          </Button>
          <Button
            variant="secondary"
            disabled={!enabled}
            onClick={() => send(path, { method: 'qr_simulated' })}
          >
            QR · SIMULADO: no se mueve dinero real
          </Button>
        </>
      )}
    </Card>
  );
}

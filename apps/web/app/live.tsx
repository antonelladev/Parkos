'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { z } from 'zod';
import type * as c from '@parkos/contracts';
import { Button, Card, Alert } from '@parkos/ui';
import { snapshot, changeMap } from './parking-action';
type Facility = z.infer<typeof c.facility>;
type Board = z.infer<typeof c.dashboard>;
type MapData = z.infer<typeof c.liveMap>;
const steps = {
  enter: 'Simular entrada',
  exit: 'Simular salida',
  fault: 'Simular falla',
  repair: 'Reparar',
};
const directions = [
  ['ArrowLeft', '←', -1, 0, 'izquierda'],
  ['ArrowUp', '↑', 0, -1, 'arriba'],
  ['ArrowDown', '↓', 0, 1, 'abajo'],
  ['ArrowRight', '→', 1, 0, 'derecha'],
] as const;
const states = {
  free: 'Libre',
  occupied: 'Ocupada',
  out_of_service: 'Fuera de servicio',
};
const messages: Record<string, string> = {
  space_history: 'Esta plaza tiene historial; márcala fuera de servicio',
  cell_taken: 'Otra plaza ocupa esa celda.',
  missing_tariff: 'Configura la tarifa del vehículo en Tarifas.',
  no_candidate: 'No hay plazas o sesiones simuladas disponibles para ese paso.',
};
const row = 'flex flex-wrap items-center gap-2';
export function LivePage({
  facility,
  list,
  role,
  add,
  panel = false,
  editor = false,
}: {
  facility: Facility;
  add?: () => void;
  list?: Facility[];
  role: string;
  panel?: boolean;
  editor?: boolean;
}) {
  const { organizationId: org, id } = facility;
  const router = useRouter();
  const [data, setData] = useState<MapData | Board>();
  const [editing, toggle] = useState(false);
  const [auto, automatic] = useState(false);
  const [selected, select] = useState('');
  const [asking, ask] = useState(false);
  const [offline, fail] = useState(false);
  const [error, setError] = useState('');
  const [age, tick] = useState(0);
  const [busy, setBusy] = useState(false);
  const writing = useRef(false);
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    const current = ++generation.current;
    try {
      const result = await snapshot(org, id, panel);
      if (current !== generation.current) return;
      if (!result.ok) {
        setData(undefined);
        fail(true);
        return;
      }
      setData(result.data);
      fail(false);
      tick(
        'generatedAt' in result.data
          ? Math.max(
              0,
              Math.floor(
                (Date.now() - Date.parse(result.data.generatedAt)) / 1000,
              ),
            )
          : 0,
      );
    } catch {
      if (current === generation.current) fail(true);
    }
  }, [org, id, panel]);
  useEffect(() => {
    if (editor && !editing) return;
    let timer: ReturnType<typeof setInterval>;
    function listen() {
      clearInterval(timer);
      if (document.hidden) return;
      void refresh();
      timer = setInterval(refresh, panel ? 10000 : 2000);
    }
    listen();
    const seconds = setInterval(() => tick((n) => n + 1), 1000);
    document.addEventListener('visibilitychange', listen);
    return () => {
      clearInterval(timer);
      clearInterval(seconds);
      document.removeEventListener('visibilitychange', listen);
      generation.current++;
    };
  }, [editor, editing, refresh, panel]);
  const save = useCallback(
    async (space: string | null, body: object | null) => {
      if (writing.current) return;
      writing.current = true;
      setBusy(true);
      setError('');
      ask(false);
      try {
        const result = await changeMap(
          org,
          id,
          crypto.randomUUID(),
          space,
          body,
        );
        if (!result.ok)
          setError(
            messages['code' in result ? result.code : ''] ??
              'No se pudo guardar el cambio.',
          );
        else if (!body) {
          select('');
          router.refresh();
        }
        await refresh();
      } catch {
        setError('No se pudo confirmar el cambio. Revisa el mapa.');
      } finally {
        writing.current = false;
        setBusy(false);
      }
    },
    [org, id, router, refresh],
  );
  useEffect(() => {
    if (!auto) return;
    const timer = setInterval(() => {
      if (!document.hidden)
        void save(null, {
          action: Object.keys(steps)[Math.floor(Math.random() * 4)],
        });
    }, 3000);
    return () => clearInterval(timer);
  }, [auto, save]);
  const spaces = data && 'spaces' in data ? data.spaces : [];
  const chosen = spaces.find((s) => s.id === selected);
  function move(dx: number, dy: number, turn = 0) {
    if (!chosen) return;
    const x = chosen.x + dx,
      y = chosen.y + dy;
    if (Math.min(x, y) < 0 || Math.max(x, y) > 59) {
      setError('Llegaste al borde del plano.');
      return;
    }
    void save(chosen.id, { x, y, rotation: (chosen.rotation + turn) % 360 });
  }
  const count = (state: keyof typeof states) =>
    spaces.filter((s) => s.state === state).length;
  const width = 100 * Math.max(3, ...spaces.map((s) => s.x + 1)),
    height = 100 * Math.max(1, ...spaces.map((s) => s.y + 1));
  const simulate =
    facility.isDemo && !editor && !panel && ['admin', 'owner'].includes(role);
  return (
    <div className="grid min-w-0 grid-cols-1 gap-4">
      {list && (
        <label>
          Instalación
          <select
            className="block w-full rounded-lg border border-border bg-surface p-3"
            value={id}
            onChange={(e) => router.push('?facility=' + e.target.value)}
          >
            {list.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
                {f.isDemo ? ' · DEMO' : ''}
              </option>
            ))}
          </select>
        </label>
      )}
      {editor && (
        <Button
          variant="secondary"
          aria-pressed={editing}
          onClick={() => toggle(!editing)}
        >
          {editing ? 'Terminar de acomodar' : 'Acomodar'}
        </Button>
      )}
      {(!editor || editing) && (
        <>
          {simulate && (
            <Card className="grid gap-3 p-4">
              <strong>SIMULADO: datos de prueba, no son autos reales</strong>
              <div className={row}>
                {Object.entries(steps).map(([action, title]) => (
                  <Button
                    key={action}
                    variant="secondary"
                    disabled={busy}
                    onClick={() => save(null, { action })}
                  >
                    {title}
                  </Button>
                ))}
              </div>
              <label>
                <input
                  type="checkbox"
                  role="switch"
                  checked={auto}
                  onChange={(e) => automatic(e.target.checked)}
                />{' '}
                Simulación automática
              </label>
            </Card>
          )}
          {offline && (
            <Alert>Sin conexión. Reintentando actualizar los datos.</Alert>
          )}
          {error && <Alert>{error}</Alert>}
          {data ? (
            <p className="text-sm text-muted">Actualizado hace {age} s</p>
          ) : (
            !offline && <p>Cargando…</p>
          )}
          {data &&
            ('incidents' in data ? (
              <Dashboard board={data} facility={facility} role={role} />
            ) : (
              <>
                <p role="status">
                  {count('free')} libres, {count('occupied')} ocupadas,{' '}
                  {count('out_of_service')} fuera de servicio
                </p>
                <p>□ Libre · ■ Ocupada · × Fuera de servicio · SIM Simulada</p>
                {editor && (
                  <>
                    <p>
                      Selecciona una plaza y usa las flechas. Para agregar una
                      plaza en General, elige el tipo, prefijo y número inicial
                      arriba.
                    </p>
                    <Button variant="secondary" onClick={add}>
                      Agregar una plaza
                    </Button>
                    {chosen && (
                      <div className={row}>
                        <strong>
                          {chosen.label} · {chosen.rotation}°
                        </strong>
                        {directions.map(([key, arrow, x, y, name]) => (
                          <Button
                            key={key}
                            variant="secondary"
                            disabled={busy}
                            aria-label={'Mover hacia ' + name}
                            onClick={() => move(x, y)}
                          >
                            {arrow}
                          </Button>
                        ))}
                        <Button disabled={busy} onClick={() => move(0, 0, 90)}>
                          Girar 90°
                        </Button>
                        {asking ? (
                          <>
                            <span>¿Borrar {chosen.label}?</span>
                            <Button
                              variant="danger"
                              disabled={busy}
                              onClick={() => save(chosen.id, null)}
                            >
                              Confirmar borrado
                            </Button>
                            <Button
                              variant="secondary"
                              onClick={() => ask(false)}
                            >
                              Cancelar
                            </Button>
                          </>
                        ) : (
                          <Button variant="danger" onClick={() => ask(true)}>
                            Borrar
                          </Button>
                        )}
                      </div>
                    )}
                  </>
                )}
                {spaces.length ? (
                  <div
                    className="max-h-120 overflow-auto rounded-lg border border-border"
                    tabIndex={0}
                    role="region"
                    aria-label="Plano de plazas"
                  >
                    <svg
                      width={width}
                      height={height}
                      aria-hidden={!editor}
                      className="block"
                    >
                      <defs>
                        <pattern
                          id="grid"
                          width="100"
                          height="100"
                          patternUnits="userSpaceOnUse"
                        >
                          <path
                            d="M100 0H0V100"
                            fill="none"
                            className="stroke-border"
                          />
                        </pattern>
                        <pattern
                          id="stripe"
                          width="8"
                          height="8"
                          patternUnits="userSpaceOnUse"
                        >
                          <path
                            d="M0 8L8 0"
                            stroke="currentColor"
                            opacity=".3"
                          />
                        </pattern>
                      </defs>
                      <rect width="100%" height="100%" fill="url(#grid)" />
                      {spaces.map((s) => {
                        const occupied = s.state === 'occupied';
                        const choose = () => {
                          select(s.id);
                          ask(false);
                          setError('');
                        };
                        return (
                          <g
                            key={s.id}
                            transform={
                              'translate(' +
                              (100 * s.x + 50) +
                              ' ' +
                              (100 * s.y + 50) +
                              ')'
                            }
                            {...(editor
                              ? {
                                  role: 'button',
                                  tabIndex: 0,
                                  'aria-pressed': selected === s.id,
                                  'aria-label': s.label + ' ' + states[s.state],
                                  className: 'cursor-pointer focus:outline-2',
                                  onClick: choose,
                                  onKeyDown: (e: React.KeyboardEvent) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      choose();
                                    }
                                    const dir = directions.find(
                                      (d) => d[0] === e.key,
                                    );
                                    if (dir && selected === s.id) {
                                      e.preventDefault();
                                      move(dir[2], dir[3]);
                                    }
                                  },
                                }
                              : {})}
                          >
                            <rect
                              transform={'rotate(' + s.rotation + ')'}
                              x="-44"
                              y="-35"
                              width="88"
                              height="70"
                              rx="7"
                              stroke="currentColor"
                              strokeWidth={selected === s.id ? 5 : 1.5}
                              fill={
                                occupied
                                  ? 'currentColor'
                                  : s.state === 'free'
                                    ? 'transparent'
                                    : 'url(#stripe)'
                              }
                            />
                            <g
                              textAnchor="middle"
                              fontSize="14"
                              className={
                                occupied ? 'fill-surface' : 'fill-text'
                              }
                            >
                              <text y="-2">
                                {s.label.length > 7
                                  ? s.label.slice(0, 6) + '…'
                                  : s.label}
                              </text>
                              <text y="18">
                                {s.simulated
                                  ? 'SIM'
                                  : occupied
                                    ? 'Auto'
                                    : s.state === 'free'
                                      ? 'Libre'
                                      : '×'}
                              </text>
                            </g>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                ) : (
                  <p>Aún no hay plazas.</p>
                )}
                <details>
                  <summary>Lista de plazas</summary>
                  <ul>
                    {spaces.map((s) => (
                      <li key={s.id}>
                        {s.zone} · {s.label} · {states[s.state]}{' '}
                        {s.simulated && 'SIM'}{' '}
                        {s.since &&
                          new Date(s.since).toLocaleString('es-BO', {
                            timeZone: facility.timezone,
                          })}
                      </li>
                    ))}
                  </ul>
                </details>
              </>
            ))}
        </>
      )}
    </div>
  );
}
function Dashboard({
  board: b,
  facility,
  role,
}: {
  board: Board;
  facility: Facility;
  role: string;
}) {
  const amount = (n: string) =>
    b.currency + ' ' + n.padStart(3, '0').replace(/(..)$/, ',$1');
  const links = {
    space: ['Plaza fuera de servicio', 'plazas'],
    session: ['Sesión de más de 24 h', 'consola'],
    shift: ['Cierre con diferencia', 'caja'],
    qr: ['QR pendiente más de 15 min', 'consola'],
  } as const;
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Card className="p-5">
        <h2>Ocupación</h2>
        <strong className="text-2xl">
          {b.percent === null ? 'Sin plazas' : b.percent + ' %'}
        </strong>
        <p>
          {b.occupied} de {b.active} activas · {b.unassigned} sesiones sin plaza
        </p>
      </Card>
      <Card className="p-5">
        <h2>Ingresos de hoy</h2>
        <strong className="text-2xl">{amount(b.total)}</strong>
        <p>
          Efectivo {amount(b.cash)} · QR (proveedor simulado) {amount(b.qr)}
        </p>
        <p>Simulado aparte {amount(b.simulation.amount)}</p>
      </Card>
      <Card className="p-5">
        <h2>Sesiones activas</h2>
        <strong>
          {b.open} reales · {b.simulation.open} simuladas
        </strong>
        {b.oldest && (
          <p>
            Más antigua desde{' '}
            {new Date(b.oldest).toLocaleString('es-BO', {
              timeZone: facility.timezone,
            })}
          </p>
        )}
      </Card>
      <Card className="p-5">
        <h2>Incidencias ({b.incidents.length})</h2>
        <ul>
          {b.incidents.map((i) => {
            const [title, path] = links[i.kind];
            const text =
              title +
              ' · ' +
              (i.label ?? i.id.slice(0, 8)) +
              (i.simulated ? ' · SIM' : '');
            return (
              <li key={i.kind + i.id}>
                {role === 'auditor' && path === 'caja' ? (
                  text
                ) : (
                  <a
                    className="link"
                    href={
                      '/app/' +
                      facility.organizationId +
                      '/' +
                      path +
                      '?facility=' +
                      facility.id
                    }
                  >
                    {text}
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}

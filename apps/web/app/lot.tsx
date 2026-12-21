'use client';
import { useEffect, useRef, useState } from 'react';

// Demostración con datos inventados: 3 filas de 14 plazas (6 visibles en el teléfono).
const rows = ['A', 'B', 'C'] as const;
const columns = 14;
const taken = new Set([0, 3, 4, 5, 9, 12, 16, 17, 20, 22, 27, 29, 32, 36, 39]);
const paint = [
  '#1d2836',
  '#c9ced6',
  '#7d1f24',
  '#23262b',
  '#5b6672',
  '#e3b341',
];
const times = [
  ['1 hora', 5],
  ['3 horas', 15],
  ['Todo el día', 30],
] as const;
const name = (i: number) =>
  rows[Math.floor(i / columns)]! + (1 + (i % columns));

function Car({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 60 124" aria-hidden="true" style={{ color }}>
      <ellipse cx="31" cy="66" rx="28" ry="58" fill="#000" opacity=".45" />
      <path
        fill="currentColor"
        d="M30 3c12 0 19 3 21 11 2 9 2 21 2 34v38c0 12 0 21-2 27-2 7-9 8-21 8s-19-1-21-8c-2-6-2-15-2-27V48c0-13 0-25 2-34C11 6 18 3 30 3Z"
      />
      <path
        fill="url(#shine)"
        d="M30 3c12 0 19 3 21 11 2 9 2 21 2 34v38c0 12 0 21-2 27-2 7-9 8-21 8s-19-1-21-8c-2-6-2-15-2-27V48c0-13 0-25 2-34C11 6 18 3 30 3Z"
      />
      <path fill="#0a0d12" d="M12 44c5-6 31-6 36 0l-4 14c-7-3-21-3-28 0Z" />
      <path fill="#0a0d12" d="M14 101c6 4 26 4 32 0l-3-11c-6 2-20 2-26 0Z" />
      <path fill="#0a0d12" d="m11 50 3 11v25l-3 9Zm38 0-3 11v25l3 9Z" />
      <path
        stroke="#fff"
        strokeOpacity=".16"
        d="M18 9c-2 9-3 19-3 28M42 9c2 9 3 19 3 28"
        fill="none"
      />
      <path fill="currentColor" d="M7 47 2 51v4l5-1Zm46 0 5 4v4l-5-1Z" />
      <path
        fill="#f4efdc"
        opacity=".8"
        d="M12 9c2-3 5-4 8-4l-1 4-8 4Zm36 0c-2-3-5-4-8-4l1 4 8 4Z"
      />
      <path fill="#b3202a" d="M10 113h9v4h-7Zm40 0h-9v4h7Z" />
    </svg>
  );
}

export function Lot() {
  const [busy, setBusy] = useState(taken);
  const [picked, pick] = useState<number>();
  const [time, choose] = useState(0);
  const [visible, show] = useState(columns);
  const [playing, play] = useState(false);
  const panel = useRef<HTMLDialogElement>(null);
  const shown = useRef(0);
  const area = useRef<HTMLElement>(null);
  const chosen = useRef<number>(undefined);
  chosen.current = picked;

  useEffect(() => {
    const narrow = matchMedia('(max-width: 47.99rem)');
    const fit = () => show(narrow.matches ? 6 : columns);
    fit();
    narrow.addEventListener('change', fit);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) play(true);
    return () => narrow.removeEventListener('change', fit);
  }, []);
  useEffect(() => {
    if (!playing) return;
    let seen = false;
    const observer = new IntersectionObserver(([entry]) => {
      seen = !!entry?.isIntersecting;
    });
    observer.observe(area.current!);
    const timer = setInterval(() => {
      if (!seen || document.hidden) return;
      const spot =
        Math.floor(Math.random() * rows.length) * columns +
        Math.floor(Math.random() * visible);
      if (spot === chosen.current) return;
      setBusy((old) => {
        const next = new Set(old);
        if (!next.delete(spot)) next.add(spot);
        return next;
      });
    }, 2600);
    return () => {
      observer.disconnect();
      clearInterval(timer);
    };
  }, [playing, visible]);

  let free = 0;
  for (let i = 0; i < rows.length * columns; i++)
    if (i % columns < visible && !busy.has(i)) free++;
  // Al cerrar se conserva la última plaza para que el texto no salte.
  const last = picked ?? shown.current;
  const open = !busy.has(last);
  let near: number | undefined;
  const far = (i: number) =>
    Math.abs((i % columns) - (last % columns)) +
    3 * Math.abs(Math.floor(i / columns) - Math.floor(last / columns));
  for (let i = 0; i < rows.length * columns; i++)
    if (
      i % columns < visible &&
      !busy.has(i) &&
      (near === undefined || far(i) < far(near))
    )
      near = i;
  function select(i: number) {
    shown.current = i;
    pick(i);
    if (!panel.current?.open) panel.current?.showModal();
  }

  return (
    <section className="lot" aria-labelledby="lot-title" ref={area}>
      <svg width="0" height="0" aria-hidden="true">
        <linearGradient id="shine">
          <stop stopColor="#000" stopOpacity=".45" />
          <stop offset=".3" stopColor="#fff" stopOpacity=".2" />
          <stop offset=".6" stopColor="#fff" stopOpacity=".04" />
          <stop offset="1" stopColor="#000" stopOpacity=".55" />
        </linearGradient>
      </svg>
      <div className="ground">
        <p className="count">
          Libres ahora <strong>{String(free).padStart(2, '0')}</strong>
        </p>
        {rows.map((row, r) => (
          <div
            className={'bays ' + row}
            key={row}
            role="group"
            aria-label={'Fila ' + row}
          >
            {Array.from({ length: columns }, (_, c) => {
              const i = r * columns + c;
              const full = busy.has(i);
              return (
                <button
                  key={c}
                  type="button"
                  className={full ? 'bay full' : 'bay'}
                  aria-pressed={picked === i}
                  aria-label={`Plaza ${name(i)}, ${full ? 'ocupada' : 'libre'}`}
                  onClick={() => select(i)}
                >
                  <i className="led" />
                  <Car color={paint[(i * 7) % paint.length]!} />
                  <b>{name(i)}</b>
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className="over">
        <div>
          <h2 id="lot-title">Elige tu lugar</h2>
          <p>
            Verde está libre, rojo está ocupado. Toca una plaza para ver cómo se
            reserva.
          </p>
          <p className="note">
            Ejemplo con datos simulados.{' '}
            <button type="button" onClick={() => play(!playing)}>
              {playing ? 'Pausar movimiento' : 'Activar movimiento'}
            </button>
          </p>
        </div>
      </div>
      <dialog
        ref={panel}
        className="pick"
        aria-labelledby="pick-title"
        onClose={() => pick(undefined)}
        onClick={(e) => e.target === e.currentTarget && panel.current?.close()}
      >
        <div>
          <header aria-live="polite">
            <h3 id="pick-title">
              Plaza {name(last)}
              <span className={open ? 'state' : 'state full'}>
                {open ? 'Libre' : 'Ocupada'}
              </span>
            </h3>
            <button
              type="button"
              className="close"
              aria-label="Cerrar"
              onClick={() => panel.current?.close()}
            >
              <svg
                viewBox="0 0 24 24"
                width="20"
                height="20"
                aria-hidden="true"
              >
                <path
                  d="m6 6 12 12M18 6 6 18"
                  stroke="currentColor"
                  strokeWidth="2"
                />
              </svg>
            </button>
          </header>
          {open ? (
            <>
              <p>¿Cuánto tiempo la necesitas?</p>
              <div className="times" role="group" aria-label="Tiempo">
                {times.map(([label, price], i) => (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={time === i}
                    onClick={() => choose(i)}
                  >
                    {label}
                    <strong>Bs {price}</strong>
                  </button>
                ))}
              </div>
              <ol>
                <li>Eliges el tiempo y envías la reserva.</li>
                <li>El dueño confirma y recibes la dirección exacta.</li>
                <li>Pagas con su QR y marcas tu entrada y salida.</li>
              </ol>
              <a className="cta" href="/registro">
                Crear cuenta y reservar · Bs {times[time]![1]}
              </a>
            </>
          ) : (
            <>
              <p>
                Hay un auto en esta plaza, así que no se puede reservar ahora.
              </p>
              {near !== undefined && (
                <button
                  type="button"
                  className="cta"
                  onClick={() => select(near)}
                >
                  Ver la {name(near)}, que está libre
                </button>
              )}
            </>
          )}
          <p className="note">Ejemplo con plazas y precios simulados.</p>
        </div>
      </dialog>
    </section>
  );
}

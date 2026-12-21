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
  const [visible, show] = useState(columns);
  const [playing, play] = useState(false);
  const area = useRef<HTMLElement>(null);
  const chosen = useRef<number>(undefined);

  function toggle(i: number) {
    setBusy((old) => {
      const next = new Set(old);
      if (!next.delete(i)) next.add(i);
      return next;
    });
  }
  /** El auto llega por el pasillo desde la izquierda y dobla hacia la plaza. */
  function drive(i: number) {
    const bay = area.current?.querySelector<HTMLElement>(`[data-spot="${i}"]`);
    if (!bay || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const row = Math.floor(i / columns);
    if (row === 2) return; // La fila C entra de frente, por la transición de CSS.
    const lane = bay.parentElement!.parentElement!.querySelector('.count')!;
    const box = bay.getBoundingClientRect();
    const aisle = lane.getBoundingClientRect();
    const y = Math.abs(
      aisle.top + aisle.height / 2 - (box.top + box.height / 2),
    );
    const side = row === 0 ? 1 : -1; // La fila B está girada 180 grados.
    const at = (x: number, down: number, turn: number) =>
      `translate(${-side * x}px, ${down}px) rotate(${side * turn}deg)`;
    const start = box.right + box.height / 2;
    bay.querySelector('svg')!.animate(
      [
        { transform: at(start, y, 90), easing: 'linear' },
        { transform: at(box.width * 0.9, y, 90), offset: 0.5 },
        { transform: at(box.width * 0.22, y * 0.82, 48), offset: 0.66 },
        { transform: at(0, y * 0.5, 6), offset: 0.8 },
        { transform: 'none', easing: 'ease-out' },
      ],
      { duration: 1500 + start * 0.9, easing: 'linear' },
    );
  }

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
      toggle(spot);
    }, 2600);
    return () => {
      observer.disconnect();
      clearInterval(timer);
    };
  }, [playing, visible]);

  let free = 0;
  for (let i = 0; i < rows.length * columns; i++)
    if (i % columns < visible && !busy.has(i)) free++;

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
                  data-spot={i}
                  aria-label={`Plaza ${name(i)}, ${full ? 'ocupada' : 'libre'}`}
                  onClick={() => {
                    chosen.current = i;
                    if (!full) drive(i);
                    toggle(i);
                  }}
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
            Verde está libre, rojo está ocupado. Toca una plaza verde y un auto
            irá a estacionarse ahí.
          </p>
          <p className="note">
            Ejemplo con datos simulados.{' '}
            <button type="button" onClick={() => play(!playing)}>
              {playing ? 'Pausar movimiento' : 'Activar movimiento'}
            </button>
          </p>
        </div>
      </div>
    </section>
  );
}

'use client';
import { Suspense } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

type Item = { label: string; slug: string; hint: string };
const groups: { title: string; items: Item[] }[] = [
  {
    title: 'Preparar (una vez)',
    items: [
      {
        label: 'Instalaciones',
        slug: 'instalaciones',
        hint: 'Tus estacionamientos',
      },
      { label: 'Plazas', slug: 'plazas', hint: 'Lugares (opcional)' },
      { label: 'Tarifas', slug: 'tarifas', hint: 'Cuánto se cobra' },
      {
        label: 'Publicar',
        slug: 'publicar',
        hint: 'Aparecer en la app (opcional)',
      },
    ],
  },
  {
    title: 'Operar (cada día)',
    items: [
      { label: 'Mapa en vivo', slug: 'mapa', hint: 'Estado de las plazas' },
      { label: 'Panel', slug: 'panel', hint: 'Resumen del día' },
      { label: 'Caja', slug: 'caja', hint: 'Abrir y cerrar el turno' },
      { label: 'Consola', slug: 'consola', hint: 'Entradas, salidas y cobros' },
    ],
  },
];

function Links({
  orgId,
  cash,
  panel,
  publish,
}: {
  orgId: string;
  cash: boolean;
  panel: boolean;
  publish: boolean;
}) {
  const path = usePathname();
  const facility = useSearchParams().get('facility');
  let n = 0;
  return groups.map((group) => (
    <div key={group.title} className="grid gap-1">
      <p className="px-2.5 pt-2 text-xs font-semibold uppercase tracking-wide text-muted">
        {group.title}
      </p>
      {group.items
        .filter((item) => panel || item.slug !== 'panel')
        .filter((item) => publish || item.slug !== 'publicar')
        .filter((item) => cash || item.slug !== 'caja')
        .map((item) => {
          const href = '/app/' + orgId + '/' + item.slug;
          n += 1;
          return (
            <a
              key={item.slug}
              className="link grid! py-2!"
              aria-current={path === href ? 'page' : undefined}
              aria-describedby={'nav-' + item.slug}
              href={
                href +
                (facility && item.slug !== 'instalaciones'
                  ? '?facility=' + encodeURIComponent(facility)
                  : '')
              }
            >
              <span>
                <span aria-hidden className="text-muted">
                  {n}.{' '}
                </span>
                {item.label}
              </span>
              <small
                aria-hidden
                id={'nav-' + item.slug}
                className="font-normal text-muted"
              >
                {item.hint}
              </small>
            </a>
          );
        })}
    </div>
  ));
}

export function Nav(props: {
  orgId: string;
  cash: boolean;
  panel: boolean;
  publish: boolean;
}) {
  return (
    <Suspense>
      <Links {...props} />
    </Suspense>
  );
}

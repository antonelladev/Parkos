import * as c from '@parkos/contracts';
import { Card, EmptyState, Alert } from '@parkos/ui';
import { organization, facilityPath, apiFetch } from '../../../../lib/api';
import { Editor } from '../../../editor';
import { zoneLabel } from '../../../../lib/display';
import { Guide } from '../../../guide';
import { collects } from '../../../../lib/guide';
export const metadata = { title: 'Instalaciones' };
export default async function Page({
  params,
}: PageProps<'/app/[orgId]/instalaciones'>) {
  const result = await organization((await params).orgId);
  if (!result) return null;
  const { current } = result;
  const list = await apiFetch(facilityPath(current.id), c.facilities);
  // La guía mira la primera instalación; solo lectura.
  const first = list.ok ? list.data[0] : undefined;
  const path = first && facilityPath(current.id) + '/' + first.id;
  const [spaces, rates, shift] = path
    ? await Promise.all([
        apiFetch(path + '/spaces', c.space.array()),
        apiFetch(path + '/tariffs', c.tariff.array()),
        collects(current.role)
          ? apiFetch(path + '/shifts/current', c.currentShift.nullable())
          : null,
      ])
    : [null, null, null];
  const base = '/app/' + current.id + '/';
  return (
    <>
      <p className="text-muted">{current.name}</p>
      <h1>Instalaciones</h1>
      {list.ok && (
        <Guide
          section="instalaciones"
          orgId={current.id}
          facilityId={first?.id}
          state={{
            role: current.role,
            facility: !!first,
            spaces: !!(spaces?.ok && spaces.data.length),
            rates: !!(rates?.ok && rates.data.length),
            shift: shift ? shift.ok && shift.data !== null : null,
          }}
        />
      )}
      {!list.ok ? (
        <Alert>Sin permiso</Alert>
      ) : (
        <div className="grid items-start gap-6 xl:grid-cols-[1fr_22rem]">
          <div className="grid gap-4">
            {list.data.length ? (
              list.data.map((item) => (
                <Card key={item.id} className="p-6">
                  <h2 className="font-display text-xl font-bold">
                    {item.name}
                    {item.isDemo ? ' · DEMO' : ''}
                  </h2>
                  <dl className="mt-4 grid gap-3">
                    <div>
                      <dt className="text-sm text-muted">Zona horaria</dt>
                      <dd>
                        {zoneLabel(item.timezone)}
                        <small className="block text-muted">
                          {item.timezone}
                        </small>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-sm text-muted">Moneda</dt>
                      <dd>{item.currency}</dd>
                    </div>
                  </dl>
                  <div className="mt-4 flex flex-wrap gap-x-4 border-t border-border pt-2">
                    {[
                      ['mapa', 'Mapa en vivo'],
                      ['plazas', 'Plazas'],
                      ['tarifas', 'Tarifas'],
                      ...(collects(current.role) ? [['caja', 'Caja']] : []),
                      ['consola', 'Consola'],
                    ].map(([slug, label]) => (
                      <a
                        key={slug}
                        className="link"
                        href={base + slug + '?facility=' + item.id}
                      >
                        {label}
                        <span className="sr-only"> de {item.name}</span>
                      </a>
                    ))}
                  </div>
                </Card>
              ))
            ) : (
              <EmptyState
                title="Aún no hay instalaciones"
                description="Aquí aparecerán las instalaciones de tu organización."
              />
            )}
          </div>
          {['owner', 'admin'].includes(current.role) && (
            <Card className="min-w-0 p-5">
              <Editor
                initialKey={crypto.randomUUID()}
                orgId={current.id}
                zones={Intl.supportedValuesOf('timeZone')}
              />
            </Card>
          )}
        </div>
      )}
    </>
  );
}

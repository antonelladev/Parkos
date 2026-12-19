import { facilities } from '@parkos/contracts';
import { Card, EmptyState, Alert } from '@parkos/ui';
import { organization, facilityPath, apiFetch } from '../../../../lib/api';
import { Editor } from '../../../editor';
import { zoneLabel } from '../../../../lib/display';
export const metadata = { title: 'Instalaciones' };
export default async function Page({
  params,
}: PageProps<'/app/[orgId]/instalaciones'>) {
  const result = await organization((await params).orgId);
  if (!result) return null;
  const { current } = result;
  const list = await apiFetch(facilityPath(current.id), facilities);
  return (
    <>
      <p className="text-muted">{current.name}</p>
      <h1>Instalaciones</h1>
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

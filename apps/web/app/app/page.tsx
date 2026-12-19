import { Card, Alert, EmptyState } from '@parkos/ui';
import { redirect } from 'next/navigation';
import { profile } from '../../lib/api';
import { Editor } from '../editor';
import { Menu } from '../menu';
export const metadata = { title: 'Organizaciones' };
import { roleLabel } from '../../lib/display';
export default async function Page() {
  const result = await profile();
  const items = result.ok ? result.data.organizations : [];
  if (items.length === 1) redirect('/app/' + items[0]!.id + '/instalaciones');
  return (
    <main className="entry">
      <Card className="panel">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <span className="brand">Parkos</span>
          <Menu />
        </div>
        <h1>Organizaciones</h1>
        {!result.ok ? (
          <Alert>Sin permiso</Alert>
        ) : items.length ? (
          items.map((item) => (
            <a
              className="link"
              key={item.id}
              href={'/app/' + item.id + '/instalaciones'}
            >
              {item.name} · {roleLabel(item.role)}
            </a>
          ))
        ) : (
          <>
            <EmptyState
              title="Aún no tienes organizaciones"
              description="Crea la primera para gestionar tus instalaciones."
            />
            <Editor initialKey={crypto.randomUUID()} />
          </>
        )}
      </Card>
    </main>
  );
}

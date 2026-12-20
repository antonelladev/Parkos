import { Drawer } from '../../drawer';
import { Alert } from '@parkos/ui';
import { organization } from '../../../lib/api';
import { Menu } from '../../menu';
import { roleLabel } from '../../../lib/display';
export default async function Layout({
  params,
  children,
}: LayoutProps<'/app/[orgId]'>) {
  const result = await organization((await params).orgId);
  if (!result)
    return (
      <main className="entry">
        <Alert>
          <h1>Sin permiso</h1>
        </Alert>
      </main>
    );
  const { current, organizations } = result;
  const identity = (
    <span className="grid min-w-0 font-semibold">
      {current.name}
      <span className="text-sm font-normal text-muted">
        {roleLabel(current.role)}
      </span>
    </span>
  );
  return (
    <div className="workspace">
      <aside className="border-border border-b bg-surface p-4 md:border-b-0 md:border-r">
        <Drawer>
          <div className="grid gap-6 pt-6">
            {organizations.length === 1 ? (
              identity
            ) : (
              <details>
                <summary>{identity}</summary>
                {organizations.map((item) => (
                  <a
                    className="link"
                    href={'/app/' + item.id + '/instalaciones'}
                    key={item.id}
                  >
                    {item.name} · {roleLabel(item.role)}
                  </a>
                ))}
              </details>
            )}
            <nav className="grid gap-2">
              <a
                className="link"

                href={'/app/' + current.id + '/instalaciones'}
              >
                Instalaciones
              </a>
              {[
                'Consola',
                'Plazas',
                'Tarifas',
                ...(['owner', 'admin', 'cashier', 'operator'].includes(
                  current.role,
                )
                  ? ['Caja']
                  : []),
              ].map((label) => (
                <a
                  key={label}
                  className="link"
                  href={'/app/' + current.id + '/' + label.toLowerCase()}
                >
                  {label}
                </a>
              ))}
              {['Mapa en vivo', 'Configuración'].map((label) => (
                <span
                  className="flex min-h-11 items-center justify-between text-muted"
                  aria-disabled="true"
                  key={label}
                >
                  {label}
                  <small>Próximamente</small>
                </span>
              ))}
            </nav>
            <Menu />
          </div>
        </Drawer>
      </aside>
      <main className="min-w-0 p-6 lg:p-12">{children}</main>
    </div>
  );
}

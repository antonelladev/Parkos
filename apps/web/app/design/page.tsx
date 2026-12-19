import { SimulatedBadge } from '@parkos/ui';
import { Samples } from './samples';
export const metadata = {
  robots: { index: false },
  title: { absolute: 'Catálogo de componentes · uso interno' },
};
export default function Design() {
  return (
    <main className="mx-auto max-w-7xl px-4 py-12 sm:px-8">
      <header className="mb-8 grid gap-4">
        <p className="font-mono text-accent-text">Parkos / Sistema visual</p>
        <h1 className="font-display text-3xl font-bold">
          Catálogo de componentes · uso interno
        </h1>
      </header>
      <div className="grid gap-6 lg:grid-cols-2">
        {(['dark', 'light'] as const).map((theme) => (
          <section
            key={theme}
            data-theme={theme}
            className="min-w-0 rounded-xl border border-border p-4 sm:p-6"
          >
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-3xl font-semibold">
                {theme === 'dark' ? 'Oscuro' : 'Claro'}
              </h2>
              <SimulatedBadge label="DATOS SIMULADOS" />
            </div>
            <Samples />
          </section>
        ))}
      </div>
    </main>
  );
}

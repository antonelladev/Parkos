import { Card } from '@parkos/ui';
import {
  next,
  purpose,
  steps,
  type GuideState,
  type Section,
} from '../lib/guide';

// Explica la pantalla, muestra el avance de la puesta en marcha y el siguiente paso.
export function Guide({
  section,
  orgId,
  facilityId,
  state,
}: {
  section: Section;
  orgId: string;
  facilityId?: string;
  state: GuideState;
}) {
  const href = (target: Section) =>
    '/app/' +
    orgId +
    '/' +
    target +
    (facilityId && target !== 'instalaciones' ? '?facility=' + facilityId : '');
  const list = steps(state);
  const ready = list.filter((s) => s.done || s.optional).length;
  const setup = list.length - 1;
  const done = list.slice(0, -1).every((s) => s.done || s.optional);
  const step = next(section, state);
  return (
    <div className="grid min-w-0 gap-4">
      <p className="max-w-prose text-muted">{purpose[section]}</p>
      <Card className="grid min-w-0 gap-3 border-l-4 border-l-primary p-5">
        <h2 className="text-lg font-bold">Siguiente paso</h2>
        <p>{step.text}</p>
        {!step.here && step.action && (
          <a className="cta justify-self-start px-5" href={href(step.section)}>
            {step.action}
          </a>
        )}
      </Card>
      <details open={!done}>
        <summary>
          Cómo empezar a operar ·{' '}
          {done
            ? 'listo'
            : Math.min(ready, setup) + ' de ' + setup + ' pasos listos'}
        </summary>
        <ol className="grid gap-1 pt-2">
          {list.map((item, i) => (
            <li key={item.section}>
              <a
                className="flex min-h-11 items-center gap-3 rounded-lg px-3 hover:bg-surface-raised aria-[current=step]:bg-surface-raised aria-[current=step]:font-semibold"
                href={href(item.section)}
                aria-current={item.section === section ? 'step' : undefined}
              >
                <span
                  aria-hidden
                  className={
                    'grid size-7 flex-none place-items-center rounded-full border text-sm ' +
                    (item.done
                      ? 'border-primary bg-primary text-paper'
                      : 'border-border-strong')
                  }
                >
                  {item.done ? '✓' : i + 1}
                </span>
                <span>
                  {item.label}
                  {item.optional && !item.done && (
                    <small className="text-muted"> (opcional)</small>
                  )}
                  <span className="sr-only">
                    {item.done ? ', hecho' : ', pendiente'}
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
}

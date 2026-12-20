'use client';
import { startTransition, useActionState, useEffect, useRef } from 'react';
import { Alert, Button, Field } from '@parkos/ui';
import { submission, type EditorState } from '../lib/submission';
import { slugify } from '../lib/slug';
import { createFacility, createOrganization } from './actions';

export function Editor({
  orgId,
  zones,
  initialKey,
}: {
  orgId?: string;
  zones?: string[];
  initialKey: string;
}) {
  const [state, action, busy] = useActionState<EditorState, FormData>(
    orgId ? createFacility : createOrganization,
    { key: initialKey },
  );
  const form = useRef<HTMLFormElement>(null);
  const slug = useRef<HTMLInputElement>(null);
  const customSlug = useRef(false);
  const last = useRef<{ value: string; key: string } | null>(null);
  useEffect(() => {
    // El servidor devuelve la clave del último envío, también si fue nativo.
    last.current = state.values
      ? { value: JSON.stringify([orgId, state.values]), key: state.key }
      : null;
    if (state.done) form.current?.reset();
  }, [state, orgId]);
  const { error, done, values } = state;
  const title = orgId ? 'Nueva instalación' : 'Crear organización';
  // Si los scripts no han cargado, la Server Action se envía de forma nativa.
  return (
    <form
      ref={form}
      action={action}
      className="grid min-w-0 gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (busy) return;
        const data = new FormData(event.currentTarget);
        const fields = orgId
          ? ['name', 'timezone', 'currency', 'isDemo']
          : ['name', 'slug'];
        last.current = submission(
          last.current,
          orgId,
          Object.fromEntries(
            fields.map((field) => [field, data.get(field) ?? '']),
          ),
        );
        data.set('key', last.current.key);
        startTransition(() => action(data));
      }}
    >
      <input type="hidden" name="key" value={state.key} readOnly />
      {orgId && <input type="hidden" name="orgId" value={orgId} readOnly />}
      <h2 className="font-display text-xl font-semibold">{title}</h2>
      <Field
        name="name"
        label="Nombre"
        defaultValue={values?.name}
        onChange={(event) => {
          if (slug.current && !customSlug.current)
            slug.current.value = slugify(event.target.value);
        }}
        required
      />
      {zones ? (
        <>
          <label className="grid min-w-0 gap-2 text-sm font-semibold">
            Zona horaria
            <span className="zone grid min-w-0">
              <select
                className="min-h-11 min-w-0 rounded-md border border-border-strong bg-bg pl-3 pr-10 text-base font-normal text-text appearance-none"
                name="timezone"
                defaultValue={values?.timezone ?? 'America/La_Paz'}
              >
                {zones.map((zone) => (
                  <option key={zone}>{zone}</option>
                ))}
              </select>
            </span>
          </label>
          <Field
            label="Moneda"
            name="currency"
            defaultValue={values?.currency ?? 'BOB'}
            required
          />
          <label>
            <input
              type="checkbox"
              name="isDemo"
              defaultChecked={values?.isDemo === 'on'}
            />{' '}
            Instalación de demostración (permite el simulador)
          </label>
          <p className="text-sm text-muted">
            Esta opción no se puede cambiar después de crear la instalación.
          </p>
        </>
      ) : (
        <Field
          ref={slug}
          label="Identificador"
          name="slug"
          defaultValue={values?.slug}
          onChange={(event) => {
            customSlug.current = event.target.value !== '';
          }}
          help="Usa minúsculas, números y guiones entre palabras. Si lo dejas vacío, se crea a partir del nombre."
        />
      )}
      <div role="status">{done && !busy && 'Instalación creada.'}</div>
      <div aria-live="polite">
        {error && <Alert variant="danger">{error}</Alert>}
      </div>
      <Button type="submit" loading={busy}>
        {orgId ? 'Crear instalación' : title}
      </Button>
    </form>
  );
}

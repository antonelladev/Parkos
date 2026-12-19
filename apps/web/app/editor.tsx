'use client';
import { submission } from '../lib/submission';
import { useRef, useEffect, useState, useTransition } from 'react';
import { Alert, Button, Field } from '@parkos/ui';
import { createFacility, createOrganization } from './actions';
export function Editor({ orgId, zones }: { orgId?: string; zones?: string[] }) {
  const last = useRef<{ value: string; key: string } | null>(null);
  const [busy, start] = useTransition();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [slug, setSlug] = useState<string>();
  const [name, setName] = useState('');
  const title = orgId ? 'Nueva instalación' : 'Crear organización';
  return (
    <form
      method="post"
      className="grid min-w-0 gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready || busy) return;
        const form = event.currentTarget;
        const data = Object.fromEntries(new FormData(form));
        last.current = submission(last.current, orgId, data);
        const key = last.current.key;
        setSuccess(false);
        start(async () => {
          const message = orgId
            ? await createFacility(orgId, data, key)
            : await createOrganization(data, key);
          setError(message);
          if (!message) {
            last.current = null;
            setSuccess(Boolean(orgId));
            setName('');
            form.reset();
          }
        });
      }}
    >
      <noscript>Activa JavaScript para usar este formulario.</noscript>
      <fieldset disabled={!ready} className="contents">
        <h2 className="font-display text-xl font-semibold">{title}</h2>
        <Field
          name="name"
          label="Nombre"
          value={name}
          onChange={(e) => setName(e.target.value)}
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
                  defaultValue="America/La_Paz"
                >
                  {zones.map((zone) => (
                    <option key={zone}>{zone}</option>
                  ))}
                </select>
              </span>
            </label>
            <Field label="Moneda" name="currency" defaultValue="BOB" required />
          </>
        ) : (
          <Field
            label="Identificador"
            name="slug"
            required
            value={
              slug ??
              name
                .normalize('NFD')
                .replace(/\p{M}/gu, '')
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-|-$/g, '')
            }
            onChange={(e) => setSlug(e.target.value)}
            help="Usa minúsculas, números y guiones entre palabras."
          />
        )}
        <div role="status">{success && 'Instalación creada.'}</div>
        <div aria-live="polite">
          {error && <Alert variant="danger">{error}</Alert>}
        </div>
        <Button type="submit" loading={busy}>
          {orgId ? 'Crear instalación' : title}
        </Button>
      </fieldset>
    </form>
  );
}

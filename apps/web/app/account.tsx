'use client';
import { createBrowserClient } from '@supabase/ssr';
import { Alert, Button, Field } from '@parkos/ui';
import { useEffect, useState } from 'react';
import { destination } from '../lib/destination';
export function Account({
  config,
  mode,
  next,
}: {
  config: { url: string; key: string };
  mode: 'login' | 'registro' | 'salir';
  next?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [error, setError] = useState('');
  const login = mode === 'login',
    exit = mode === 'salir';
  return (
    <form
      method="post"
      className="grid gap-4"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!ready || busy) return;
        setBusy(true);
        setError('');
        const form = event.currentTarget;
        const data = new FormData(form);
        const credentials = {
          email: String(data.get('email')).trim(),
          password: String(data.get('password')),
        };
        if (!exit)
          form.querySelector<HTMLInputElement>('input[type=password]')!.value =
            '';
        try {
          const { auth } = createBrowserClient(config.url, config.key, {
            auth: { detectSessionInUrl: false },
          });
          if (exit) {
            const { error } = await auth.signOut({ scope: 'local' });
            if (error) throw Error();
            location.replace('/login');
            return;
          }
          const result = login
            ? await auth.signInWithPassword(credentials)
            : await auth.signUp(credentials);
          if (result.data.session) {
            location.replace(destination(next));
            return;
          }
          setError(
            login
              ? 'No pudimos iniciar sesión. Revisa el correo y la contraseña.'
              : result.error?.code === 'weak_password'
                ? 'Elige una contraseña más segura.'
                : result.error
                  ? 'No pudimos crear la cuenta. Revisa los datos e inténtalo más tarde.'
                  : 'Revisa tu correo para confirmar la cuenta.',
          );
        } catch {
          setError('No pudimos conectar. Vuelve a intentarlo.');
        }
        setBusy(false);
      }}
    >
      <noscript>Activa JavaScript para usar este formulario.</noscript>
      <fieldset disabled={!ready} className="contents">
        {!exit && (
          <>
            <Field
              label="Correo"
              name="email"
              type="email"
              autoComplete="email"
              required
            />
            <Field
              label="Contraseña"
              name="password"
              type="password"
              autoComplete={login ? 'current-password' : 'new-password'}
              required
              help={login ? undefined : 'Mínimo 6 caracteres.'}
              minLength={login ? 1 : 6}
            />
          </>
        )}
        <div aria-live="polite">
          {error && <Alert variant="danger">{error}</Alert>}
        </div>
        <Button
          loading={busy}
          type="submit"
          variant={exit ? 'secondary' : 'primary'}
        >
          {exit ? 'Cerrar sesión' : login ? 'Iniciar sesión' : 'Crear cuenta'}
        </Button>
      </fieldset>
    </form>
  );
}

import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

function unavailable() {
  return new NextResponse(
    '<!doctype html><html lang="es"><meta charset="utf-8"><title>Servicio no disponible</title><main><h1>No pudimos comprobar tu sesión</h1><a href="">Reintentar</a></main></html>',
    {
      status: 503,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-store',
      },
    },
  );
}
export async function session(
  request: NextRequest,
  url: string,
  key: string,
  timeout = 5000,
) {
  const signal = AbortSignal.timeout(timeout);
  let failed = false;
  const pending = new NextResponse();
  const client = createServerClient(url, key, {
    global: {
      fetch: async (input, init) => {
        try {
          const response = await fetch(input, {
            ...init,
            cache: 'no-store',
            signal,
          });
          if (response.status >= 500 || [408, 429].includes(response.status)) {
            failed = true;
            await response.body?.cancel();
            return new Response('{}', { status: 500 });
          }
          return response;
        } catch {
          failed = true;
          return new Response('{}', { status: 500 });
        }
      },
    },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(changes, headers) {
        for (const { name, value, options } of changes) {
          request.cookies.set(name, value);
          pending.cookies.set(name, value, options);
        }
        for (const [name, value] of Object.entries(headers))
          pending.headers.set(name, value);
      },
    },
  });
  async function verify() {
    const { data, error } = await client.auth.getClaims();
    if (failed) return unavailable();
    if (!data) {
      if (
        error &&
        !['AuthSessionMissingError', 'AuthInvalidJwtError'].includes(
          error.name,
        ) &&
        ![400, 401, 403].includes(error.status ?? 0)
      )
        return unavailable();
      return null;
    }
    const result = await client.auth.getSession();
    if (failed || result.error) return unavailable();
    return result.data.session?.access_token ?? null;
  }
  const token = await Promise.race([
    verify().catch(unavailable),
    new Promise<NextResponse>((resolve) =>
      signal.addEventListener('abort', () => resolve(unavailable()), {
        once: true,
      }),
    ),
  ]);
  if (token instanceof NextResponse) return token;
  if (!token) return null;
  const headers = new Headers(request.headers);
  headers.set('x-parkos-access', token);
  const response = NextResponse.next({ request: { headers } });
  for (const header of ['expires', 'pragma']) {
    const value = pending.headers.get(header);
    if (value) response.headers.set(header, value);
  }
  for (const cookie of pending.cookies.getAll()) response.cookies.set(cookie);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

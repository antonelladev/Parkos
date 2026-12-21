import 'server-only';
import { createHmac } from 'node:crypto';
import { createApp } from '@parkos/api';
import { apiUrl } from './config';

type Init = {
  method: string;
  headers: Record<string, string>;
  body?: string | Buffer;
};
let app: ReturnType<typeof createApp> | undefined;
function embedded() {
  const { DATABASE_URL = '', SUPABASE_URL = '' } = process.env;
  return (app ??= createApp({
    DATABASE_URL,
    SUPABASE_URL,
    PORT: 1,
    // Demo: deja activo el proveedor de pagos simulado, rotulado en la interfaz.
    NODE_ENV: 'demo',
    // Propio de cada despliegue y sin otro secreto que administrar.
    SIMULATED_PROVIDER_SECRET: createHmac('sha256', DATABASE_URL)
      .update('parkos-proveedor-simulado')
      .digest('hex'),
  }));
}
/** Llama al API: por red si hay PARKOS_API_URL; si no, dentro de este mismo proceso. */
export async function callApi(path: string, init: Init) {
  const base = apiUrl();
  if (base)
    return fetch(new URL(path, base), {
      ...init,
      body: init.body as BodyInit | undefined,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
  const res = await embedded().inject({
    method: init.method as 'GET',
    url: path,
    headers: init.headers,
    payload: init.body,
  });
  const headers = new Headers();
  for (const [name, value] of Object.entries(res.headers))
    if (value !== undefined && !/^(connection|content-length|date)$/.test(name))
      headers.set(name, String(value));
  return new Response(
    [204, 304].includes(res.statusCode) ? null : new Uint8Array(res.rawPayload),
    { status: res.statusCode, headers },
  );
}

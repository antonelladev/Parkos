import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { apiError, me, orgParams } from '@parkos/contracts';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import type { z } from 'zod';
import { apiUrl, authConfig } from './config';
const token = cache(async () => {
  const jar = await cookies();
  const { url, key } = authConfig();
  const client = createServerClient(url, key, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll() {
        /* El proxy persiste el refresco. */
      },
    },
  });
  const { data } = await client.auth.getClaims();
  if (!data) redirect('/login');
  const {
    data: { session },
  } = await client.auth.getSession();
  if (!session) redirect('/login');
  return session.access_token;
});
export async function requireSession() {
  await token();
}
function unavailable(body?: object) {
  if (body) return { ok: false, status: 503 } as const;
  throw Error('API no disponible');
}
export async function apiFetch<T>(
  path: string,
  schema: z.ZodType<T>,
  body?: object,
) {
  const access = await token();
  const base = apiUrl();
  let response, payload: unknown;
  try {
    response = await fetch(new URL('/v1/' + path, base), {
      method: body ? 'POST' : 'GET',
      headers: {
        Authorization: 'Bearer ' + access,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    payload = await response.json().catch(() => null);
  } catch {
    return unavailable(body);
  }
  if (response.status === 401) redirect('/login');
  if (response.status === 404) notFound();
  if (!response.ok) {
    if (response.status >= 500) return unavailable(body);
    if (!apiError.safeParse(payload).success) throw Error('Error del API');
    return { ok: false, status: response.status } as const;
  }
  const parsed = schema.safeParse(payload);
  if (!parsed.success) throw Error('Respuesta inválida');
  return { ok: true, data: parsed.data } as const;
}
export const profile = cache(() => apiFetch('me', me));
export const organization = cache(async (orgId: string) => {
  if (!orgParams.safeParse({ orgId }).success) notFound();
  const result = await profile();
  if (!result.ok) return null;
  const current = result.data.organizations.find((item) => item.id === orgId);
  if (!current) notFound();
  return { current, organizations: result.data.organizations };
});
export function facilityPath(id: string) {
  return 'organizations/' + encodeURIComponent(id) + '/facilities';
}

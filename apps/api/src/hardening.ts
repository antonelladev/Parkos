import { createHash } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Transaction } from '@parkos/db';
import { Failure } from './auth.js';

export type Route = { method: string; url: string };
const registry = new WeakMap<FastifyInstance, Route[]>();
export function observe(app: FastifyInstance) {
  const routes: Route[] = [];
  registry.set(app, routes);
  app.addHook('onRoute', ({ method, url }) => {
    for (const verb of [method].flat()) routes.push({ method: verb, url });
  });
}
export function registeredRoutes(app: FastifyInstance) {
  return [...(registry.get(app) ?? [])];
}
export function checkIsolation(routes: Route[], cases: Route[]) {
  for (const { method, url } of routes)
    if (
      url.startsWith('/v1/') &&
      !cases.some((c) => c.method === method && c.url === url)
    )
      throw Error('Ruta sin prueba de aislamiento: ' + method + ' ' + url);
}
declare module 'fastify' {
  interface FastifyRequest {
    mutationKey?: string;
  }
}
export async function requireKey(req: FastifyRequest) {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return;
  const key = req.headers['idempotency-key'];
  if (
    typeof key !== 'string' ||
    !/^[\x20-\x7e]{8,128}$/.test(key) ||
    key.includes(',') ||
    req.raw.rawHeaders.filter(
      (v, i) => i % 2 === 0 && v.toLowerCase() === 'idempotency-key',
    ).length !== 1
  )
    throw new Failure(400);
  req.mutationKey = key;
}
function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object')
    return (
      '{' +
      Object.keys(value)
        .sort()
        .map(
          (k) =>
            JSON.stringify(k) +
            ':' +
            canonical((value as Record<string, unknown>)[k]),
        )
        .join(',') +
      '}'
    );
  return JSON.stringify(value);
}
export class InProgress extends Failure {
  constructor() {
    super(409);
  }
}
export async function createOnce(
  req: FastifyRequest,
  sql: Transaction,
  effect: () => Promise<unknown>,
) {
  const user = req.auth.userId,
    key = req.mutationKey!;
  const hash = createHash('sha256')
    .update(canonical([req.method, req.url, req.body]))
    .digest('hex');
  await sql`set local lock_timeout='3s'`;
  const inserted =
    await sql`insert into idempotency_keys(user_id,key,request_hash) values(${user},${key},${hash}) on conflict do nothing returning key`;
  if (!inserted.length) {
    const [row] =
      await sql`select *,created_at<=statement_timestamp()-interval '24 hours' as expired from idempotency_keys where user_id=${user} and key=${key} for update`;
    if (!row) throw new InProgress();
    if (!row.expired) {
      if (row.request_hash !== hash) throw new Failure(422);
      if (row.status_code == null || row.response == null)
        throw new InProgress();
      if (req.routeOptions.url === '/v1/organizations') {
        const [access] =
          await sql`select app.is_member(${row.response.id}) as member`;
        if (!access?.member) throw new Failure(404);
      }
      return { status: row.status_code as number, body: row.response };
    }
    await sql`update idempotency_keys set created_at=clock_timestamp(),request_hash=${hash},response=null,status_code=null where user_id=${user} and key=${key}`;
  }
  await sql`select set_config('app.request_id',${req.id},true)`;
  const body = await effect();
  const status =
    req.method === 'DELETE' &&
    !req.routeOptions.url?.endsWith('/photos/:position')
      ? 204
      : 201;
  await sql`update idempotency_keys set status_code=${status},response=${JSON.stringify(body)}::text::jsonb where user_id=${user} and key=${key}`;
  return { status, body };
}

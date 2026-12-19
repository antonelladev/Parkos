import Fastify, { type FastifyRequest, type FastifyInstance } from 'fastify';
import { userDatabase, type Transaction } from '@parkos/db';
import * as schema from '@parkos/contracts';
import { auth, config, Failure, type Config } from './auth.js';
import type { z } from 'zod';
import type { Writable } from 'node:stream';

const messages = {
  400: ['validation_failed', 'Solicitud inválida'],
  401: ['unauthorized', 'Autenticación requerida'],
  403: ['forbidden', 'Permiso insuficiente'],
  404: ['not_found', 'Recurso no encontrado'],
  409: ['conflict', 'Registro duplicado'],
  413: ['validation_failed', 'Cuerpo demasiado grande'],
  500: ['internal_error', 'Error interno'],
  503: ['unavailable', 'Servicio no disponible'],
} as const;
function input<T>(schema: z.ZodType<T>, value: unknown) {
  const result = schema.safeParse(value);
  if (!result.success) throw new Failure(400);
  return result.data;
}
function routes(app: FastifyInstance, db: ReturnType<typeof userDatabase>) {
  function run<T>(req: FastifyRequest, fn: (tx: Transaction) => Promise<T>) {
    return db.withUser({ sub: req.auth.userId, role: 'authenticated' }, fn);
  }
  app.get('/v1/me', async (req) =>
    run(req, async (sql) => {
      const userId = req.auth.userId;
      const organizations =
        await sql`select o.id,o.name,o.slug,r.key as role from memberships m
 join organizations o on o.id=m.organization_id
 join roles r on r.organization_id=m.organization_id and r.id=m.role_id
 where m.user_id=${userId}`;
      return schema.me.parse({ userId, organizations });
    }),
  );
  app.post('/v1/organizations', async (req, reply) => {
    const { name, slug } = input(schema.newOrganization, req.body);
    const result = await run(req, async (sql) =>
      schema.createdOrganization.parse(
        (await sql`select app.create_organization(${name},${slug}) as id`)[0],
      ),
    );
    return reply.code(201).send(result);
  });
  const path = '/v1/organizations/:orgId/facilities';
  // El hook completa la transacción antes de entregar el resultado al handler.
  function requirePermission<T>(
    permission: string,
    prepare: (
      req: FastifyRequest,
    ) => (sql: Transaction, id: string) => Promise<T>,
  ) {
    return async (req: FastifyRequest) => {
      const { orgId } = input(schema.orgParams, req.params);
      const query = prepare(req);
      req.result = await run(req, async (sql) => {
        const [access] =
          await sql`select app.is_member(${orgId}) as member,app.has_permission(${orgId},${permission}) as allowed`;
        if (!access?.member) throw new Failure(404);
        if (!access.allowed) throw new Failure(403);
        return query(sql, orgId);
      });
    };
  }
  app.decorateRequest('result', null);
  app.get(
    path,
    {
      preHandler: requirePermission(
        'facilities.read',
        () => async (sql, id) =>
          schema.facilities.parse(
            await sql`select id,organization_id as "organizationId",name,timezone,currency from facilities where organization_id=${id}`,
          ),
      ),
    },
    async (req) => req.result,
  );
  app.post(
    path,
    {
      preHandler: requirePermission('facilities.manage', (req) => {
        const { name, timezone, currency } = input(
          schema.newFacility,
          req.body,
        );
        return async (sql, id) =>
          schema.facility.parse(
            (
              await sql`insert into facilities(organization_id,name,timezone,currency) values(${id},${name},${timezone},${currency}) returning id,organization_id as "organizationId",name,timezone,currency`
            )[0],
          );
      }),
    },
    async (req, reply) => reply.code(201).send(req.result),
  );
}
declare module 'fastify' {
  interface FastifyRequest {
    result: unknown;
  }
}
export function createApp(options: Config, stream?: Writable) {
  const c = config.parse(options);
  const db = userDatabase(c.DATABASE_URL);
  const app = Fastify({
    logger: {
      stream,
      redact: ['req.headers.authorization', 'headers.authorization'],
    },
    logController: new Fastify.LogController({ disableRequestLogging: true }),
  });
  app.addHook('onClose', async () => {
    await db.client.end({ timeout: 5 });
  });
  if (c.NODE_ENV === 'development')
    app.addHook('onRequest', async (req, reply) => {
      if (req.headers.origin === 'http://localhost:3000') {
        reply.header('Access-Control-Allow-Origin', req.headers.origin);
        if (req.method === 'OPTIONS')
          return reply
            .header(
              'Access-Control-Allow-Headers',
              'Authorization, Content-Type',
            )
            .header('Access-Control-Allow-Methods', 'GET, POST')
            .code(204)
            .send();
      }
    });
  app.setNotFoundHandler(async () => {
    throw new Failure(404);
  });
  app.setErrorHandler((error, req, reply) => {
    const e = error as { code?: string; statusCode?: number };
    const status =
      error instanceof Failure
        ? error.status
        : e.code === '23505'
          ? 409
          : e.code === '23514'
            ? 400
            : e.code === '42501'
              ? 403
              : e.statusCode === 413
                ? 413
                : e.statusCode === 400 || e.statusCode === 415
                  ? 400
                  : 500;
    const [code, message] = messages[status as keyof typeof messages];
    if (status === 401) reply.header('WWW-Authenticate', 'Bearer');
    if (status >= 500) {
      const source = error instanceof Failure ? error.cause : error;
      const errorName =
        source instanceof Error &&
        /^[A-Za-z]{1,48}Error$|^Error$/.test(source.name)
          ? source.name
          : 'Error';
      const id =
        source instanceof Error && 'code' in source ? source.code : undefined;
      const errorCode =
        typeof id === 'string' && /^(?:[0-9A-Z]{5}|E[A-Z0-9_]{2,48})$/.test(id)
          ? id
          : undefined;
      req.log.error({ status, errorName, errorCode }, 'Solicitud fallida');
    }
    reply
      .code(status)
      .send(schema.apiError.parse({ error: { code, message } }));
  });
  app.get('/health', async () => ({ status: 'ok' }));
  app.register(async (scope) => {
    await auth(scope, c);
    routes(scope, db);
  });
  return app;
}

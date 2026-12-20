import { createRemoteJWKSet, jwtVerify, errors } from 'jose';
import { z } from 'zod';
import type { FastifyInstance } from 'fastify';

export const config = z
  .object({
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }).refine((s) => {
      if (!URL.canParse(s)) return false;
      const u = new URL(s);
      // Supavisor (pooler de Supabase) exige el usuario parkos_api.<ref del proyecto>.
      return /^parkos_api(\.[a-z0-9]{20})?$/.test(u.username) && !u.search;
    }),
    SUPABASE_URL: z
      .url({ protocol: /^https?$/ })
      .transform((s) => s.replace(/\/$/, '')),
    PORT: z.coerce.number().int().min(1).max(65535),
    SIMULATED_PROVIDER_SECRET: z.string().optional(),
    NODE_ENV: z.string().optional(),
  })
  .refine(
    (c) => c.NODE_ENV !== 'production' || c.SUPABASE_URL.startsWith('https://'),
  );
export type Config = z.infer<typeof config>;
export class Failure extends Error {
  status: number;
  constructor(status: number, cause?: unknown) {
    super(undefined, { cause });
    this.status = status;
  }
}
declare module 'fastify' {
  interface FastifyRequest {
    auth: { userId: string };
  }
}
export async function auth(app: FastifyInstance, c: Config) {
  const issuer = c.SUPABASE_URL + '/auth/v1';
  const remote = createRemoteJWKSet(new URL(issuer + '/.well-known/jwks.json'));
  const opts = {
    issuer,
    audience: 'authenticated',
    requiredClaims: ['exp'],
    clockTolerance: 30,
  };
  app.decorateRequest('auth');
  app.addHook('onRequest', async (req) => {
    const token = /^Bearer ([^\s]+)$/i.exec(
      req.headers.authorization ?? '',
    )?.[1];
    if (!token) throw new Failure(401);
    try {
      const { payload } = await jwtVerify(token, remote, {
        ...opts,
        algorithms: ['ES256', 'RS256'],
      });
      const claims = z
        .object({ sub: z.uuid(), role: z.literal('authenticated') })
        .parse(payload);
      req.auth = { userId: claims.sub };
    } catch (e) {
      if (
        e instanceof z.ZodError ||
        e instanceof errors.JWTExpired ||
        e instanceof errors.JWTInvalid ||
        e instanceof errors.JWTClaimValidationFailed ||
        e instanceof errors.JWSInvalid ||
        e instanceof errors.JWSSignatureVerificationFailed ||
        e instanceof errors.JOSEAlgNotAllowed ||
        e instanceof errors.JWKSNoMatchingKey ||
        e instanceof errors.JOSENotSupported
      )
        throw new Failure(401);
      throw new Failure(503, e);
    }
  });
}

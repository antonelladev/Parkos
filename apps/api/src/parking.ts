import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Transaction } from '@parkos/db';
import { calculateFee } from '@parkos/domain';
import * as c from '@parkos/contracts';
import { z } from 'zod';
import { Failure } from './auth.js';

import { cash } from './cash.js';
import type { SimulatedProvider } from './provider.js';
const conflicts = {
  shift_open: 'Ya hay una caja abierta',
  shift_required: 'Abre tu caja',
  pending_qr: 'Hay un QR pendiente',
  payment_conflict: 'No se puede cobrar o modificar el pago',
  plate_inside: 'La placa ya está dentro',
  space_occupied: 'La plaza está ocupada',
  space_unavailable: 'Plaza fuera de servicio o incompatible',
  missing_tariff: 'Falta configurar la tarifa',
  already_closed: 'La salida ya fue registrada',
};
export class Conflict extends Failure {
  constructor(readonly reason: keyof typeof conflicts) {
    super(409);
    this.message = conflicts[reason];
  }
}
export function parse<S extends z.ZodType>(schema: S, value: unknown) {
  const result = schema.safeParse(value);
  if (!result.success) throw new Failure(400);
  return result.data;
}
type Permission = (
  permission: string,
  prepare: (
    req: FastifyRequest,
  ) => (sql: Transaction, id: string) => Promise<unknown>,
) => (req: FastifyRequest) => Promise<void>;
const entities = {
  'spaces.created': 'facility',
  'space.updated': 'space',
  'tariff.created': 'tariffVersion',
  'session.opened': 'session',
  'session.closed': 'session',
};
export function parkingRoutes(
  app: FastifyInstance,
  path: string,
  permit: Permission,
  provider: SimulatedProvider | undefined,
  dev: boolean,
) {
  function route(
    method: 'GET' | 'POST' | 'PATCH',
    suffix: string,
    permission: string,
  ) {
    app.route({
      method,
      url: path + '/:facilityId/' + suffix,
      preHandler: permit(permission, (req) => async (sql, org) => {
        const { facilityId: f } = parse(
          z.object({ facilityId: z.uuid() }),
          req.params,
        );
        const [facility] =
          await sql`select currency from facilities where organization_id=${org} and id=${f}`;
        if (!facility) throw new Failure(404);
        // Una sección crítica por instalación, también para operadores sin UPDATE de plazas.
        if (method !== 'GET')
          await sql`select pg_advisory_xact_lock(hashtextextended(${f}::uuid::text,0))`;
        if (permission === 'payments.collect')
          return cash(
            sql,
            org,
            f,
            facility.currency,
            req,
            suffix,
            method,
            provider,
            dev,
          );
        async function record(action: keyof typeof entities, id: string) {
          const entity = entities[action];
          await sql`select app.audit(${org},${action},${entity},${id},'{}',${req.id})`;
          await sql`select app.emit(${org},${action},jsonb_build_object(${entity + 'Id'}::text,${id}::uuid))`;
        }
        const scope = sql`organization_id=${org} and facility_id=${f}`;
        async function listSpaces(id?: string) {
          return c.space
            .array()
            .parse(
              await sql`select s.id,label,zone,s.vehicle_type as "vehicleType",s.status,p.id is not null as occupied from spaces s left join parking_sessions p on p.organization_id=s.organization_id and p.facility_id=s.facility_id and p.space_id=s.id and p.status='open' where s.organization_id=${org} and s.facility_id=${f} ${id ? sql`and s.id=${id}` : sql``} order by zone,length(label),label`,
            );
        }
        async function getSpace(id: string) {
          const [row] = await listSpaces(id);
          if (!row) throw new Failure(404);
          return row;
        }
        if (suffix === 'spaces') {
          if (method === 'GET') return listSpaces();
          const t = parse(c.newSpaces, req.body);
          const rows =
            await sql`insert into spaces(organization_id,facility_id,label,zone,vehicle_type)
 select ${org},${f},${t.prefix}::text||n::text,${t.zone},${t.vehicleType} from generate_series(${t.from}::int,${t.from + t.count - 1}::int) n returning id,label,zone,vehicle_type as "vehicleType",status,false as occupied`;
          await record('spaces.created', f);
          return c.space.array().parse(rows);
        }
        if (method === 'PATCH') {
          const { spaceId } = parse(
            z.object({ spaceId: z.uuid() }),
            req.params,
          );
          const { status } = parse(c.spaceUpdate, req.body);
          const row = await getSpace(spaceId);
          if (row.occupied && status === 'out_of_service')
            throw new Conflict('space_occupied');
          await sql`update spaces set status=${status} where ${scope} and id=${spaceId}`;
          await record('space.updated', spaceId);
          return { ...row, status };
        }
        const fields = sql`id,vehicle_type as "vehicleType",version,free_minutes as "freeMinutes",fraction_minutes as "fractionMinutes",fraction_cents::text as "fractionCents",hour_cents::text as "hourCents",day_cents::text as "dayCents",currency`;
        if (suffix === 'tariffs') {
          if (method === 'GET')
            return c.tariff
              .array()
              .parse(
                await sql`select distinct on(vehicle_type) ${fields} from tariff_versions where ${scope} order by vehicle_type,version desc`,
              );
          const t = parse(c.newTariff, req.body);
          const [row] =
            await sql`insert into tariff_versions(organization_id,facility_id,vehicle_type,version,free_minutes,fraction_minutes,fraction_cents,hour_cents,day_cents,currency)
 select ${org},${f},${t.vehicleType},coalesce(max(version),0)+1,${t.freeMinutes},${t.fractionMinutes},${t.fractionCents},${t.hourCents},${t.dayCents},${facility.currency} from tariff_versions where ${scope} and vehicle_type=${t.vehicleType} returning ${fields}`;
          const tariff = c.tariff.parse(row);
          await record('tariff.created', tariff.id);
          return tariff;
        }
        const sessions = sql`select p.*,t.currency,t.free_minutes,t.fraction_minutes,t.fraction_cents,t.hour_cents,t.day_cents,clock_timestamp() as observed from parking_sessions p join tariff_versions t on t.organization_id=p.organization_id and t.facility_id=p.facility_id and t.id=p.tariff_version_id where p.organization_id=${org} and p.facility_id=${f}`;
        function present(r: Record<string, unknown>) {
          const entered = r.entered_at as Date;
          const amount =
            r.amount_cents ??
            calculateFee(
              {
                freeMinutes: Number(r.free_minutes),
                fractionMinutes: Number(r.fraction_minutes),
                fractionCents: BigInt(String(r.fraction_cents)),
                hourCents: BigInt(String(r.hour_cents)),
                dayCents: BigInt(String(r.day_cents)),
              },
              entered,
              r.observed as Date,
            );
          return c.parkingSession.parse({
            id: r.id,
            plate: r.plate,
            vehicleType: r.vehicle_type,
            spaceId: r.space_id,
            tariffVersionId: r.tariff_version_id,
            enteredAt: entered.toISOString(),
            exitedAt: (r.exited_at as Date | null)?.toISOString() ?? null,
            status: r.status,
            amountCents: String(amount),
            currency: r.currency,
          });
        }
        if (method === 'GET') {
          const { plate, status } = parse(c.search, req.query);
          return (
            await sql`${sessions} and p.status=${status} and p.plate like ${plate + '%'} order by p.entered_at desc,p.id limit 100`
          ).map(present);
        }
        if (suffix === 'sessions') {
          const t = parse(c.entry, req.body);
          if (t.spaceId) {
            const space = await getSpace(t.spaceId);
            if (
              space.status !== 'active' ||
              space.vehicleType !== t.vehicleType
            )
              throw new Conflict('space_unavailable');
            if (space.occupied) throw new Conflict('space_occupied');
          }
          const [rate] =
            await sql`select id from tariff_versions where ${scope} and vehicle_type=${t.vehicleType} order by version desc limit 1`;
          if (!rate) throw new Conflict('missing_tariff');
          const [opened] =
            await sql`insert into parking_sessions(organization_id,facility_id,plate,vehicle_type,space_id,tariff_version_id) values(${org},${f},${t.plate},${t.vehicleType},${t.spaceId ?? null},${rate.id}) on conflict(facility_id,plate) where status='open' do nothing returning id`;
          if (!opened) throw new Conflict('plate_inside');
          await record('session.opened', opened.id);
          return present((await sql`${sessions} and p.id=${opened.id}`)[0]!);
        }
        parse(z.strictObject({}), req.body ?? {});
        const { sessionId } = parse(
          z.object({ sessionId: z.uuid() }),
          req.params,
        );
        const [row] =
          await sql`${sessions} and p.id=${sessionId} for update of p`;
        // FOR UPDATE aplica también la política de escritura, que oculta las cerradas.
        if (!row) {
          const [closed] =
            await sql`select id from parking_sessions where ${scope} and id=${sessionId} and status='closed'`;
          if (closed) throw new Conflict('already_closed');
          throw new Failure(404);
        }
        if (row.status !== 'open') throw new Conflict('already_closed');
        const session = present(row);
        await sql`update parking_sessions set status='closed',exited_at=${row.observed},exited_by=auth.uid(),amount_cents=${session.amountCents} where ${scope} and id=${sessionId}`;
        await record('session.closed', sessionId);
        return {
          ...session,
          status: 'closed',
          exitedAt: row.observed.toISOString(),
        };
      }),
      handler: async (req, reply) =>
        reply.code(req.savedStatus ?? 200).send(req.result),
    });
  }
  for (const suffix of [
    'shifts/current',
    'shifts',
    'sessions/unpaid',
    'payments/:paymentId',
  ])
    route('GET', suffix, 'payments.collect');
  for (const suffix of [
    'shifts',
    'shifts/current/close',
    'sessions/:sessionId/payments',
    'payments/:paymentId/cancel',
    ...(dev ? ['payments/:paymentId/simulate-confirmation'] : []),
  ])
    route('POST', suffix, 'payments.collect');
  route('GET', 'spaces', 'facilities.read');
  route('POST', 'spaces', 'spaces.manage');
  route('PATCH', 'spaces/:spaceId', 'spaces.manage');
  route('GET', 'tariffs', 'facilities.read');
  route('POST', 'tariffs', 'tariffs.manage');
  route('GET', 'sessions', 'sessions.read');
  route('POST', 'sessions', 'sessions.operate');
  route('POST', 'sessions/:sessionId/exit', 'sessions.operate');
}

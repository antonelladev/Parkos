import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Transaction } from '@parkos/db';
import { readMap, readDashboard } from './map.js';
import { calculateFee, freeCells } from '@parkos/domain';
import * as c from '@parkos/contracts';
import { z } from 'zod';
import { Failure } from './auth.js';

import { cash } from './cash.js';
import type { SimulatedProvider } from './provider.js';
const conflicts = {
  ...c.driverErrors,
  profile_required: 'Completa tu perfil',
  listing_incomplete: 'Faltan horarios, plaza activa o tarifa',
  booking_unavailable: 'No hay plaza disponible para ese horario',
  own_listing: 'No puedes reservar tu publicación',
  booking_state: 'La reserva ya no admite esa operación',
  demo_required: 'Solo se puede simular en una instalación de demostración',
  space_history: 'Esta plaza tiene historial; márcala fuera de servicio',
  cell_taken: 'Otra plaza ocupa esa celda',
  grid_full: 'No hay suficientes celdas libres',
  no_candidate: 'No hay plazas o sesiones simuladas disponibles para este paso',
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
    super(reason === 'demo_required' ? 403 : 409);
    this.message = conflicts[reason];
  }
}
export function parse<S extends z.ZodType>(schema: S, value: unknown) {
  const result = schema.safeParse(value);
  if (!result.success) throw new Failure(400);
  return result.data;
}
export type Permission = (
  permission: string,
  prepare: (
    req: FastifyRequest,
  ) => (sql: Transaction, id: string) => Promise<unknown>,
) => (req: FastifyRequest) => Promise<void>;
const entities = {
  'space.moved': 'space',
  'space.deleted': 'space',
  'simulation.step': 'facility',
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
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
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
        if (suffix === 'map') return readMap(sql, org, f);
        const [facility] =
          await sql`select currency,is_demo,timezone,now() observed from facilities where organization_id=${org} and id=${f}`;
        if (!facility) throw new Failure(404);
        if (suffix === 'dashboard')
          return readDashboard(
            sql,
            org,
            f,
            facility.timezone,
            facility.currency,
            facility.observed,
          );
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
          await sql`select app.emit(${org},${action},jsonb_build_object(${entity + 'Id'}::text,${id}::uuid) || ${action === 'simulation.step' ? sql`jsonb_build_object('simulated',true)` : sql`'{}'::jsonb`})`;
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
          const used = await sql<
            { x: number; y: number }[]
          >`select pos_x x,pos_y y from spaces where ${scope}`;
          const cells = freeCells(used, t.count);
          if (cells.length < t.count) throw new Conflict('grid_full');
          const rows =
            await sql`insert into spaces(organization_id,facility_id,label,zone,vehicle_type,pos_x,pos_y)
 select ${org},${f},${t.prefix}::text||(${t.from}::int+n-1)::text,${t.zone},${t.vehicleType},x,y from jsonb_to_recordset(${JSON.stringify(cells.map((p, n) => ({ ...p, n: n + 1 })))}::text::jsonb) as coords(x smallint,y smallint,n int) returning id,label,zone,vehicle_type as "vehicleType",status,false as occupied`;
          await record('spaces.created', f);
          return c.space.array().parse(rows);
        }
        if (method === 'PATCH' || method === 'DELETE') {
          const { spaceId } = parse(
            z.object({ spaceId: z.uuid() }),
            req.params,
          );
          const row = await getSpace(spaceId);
          if (method === 'DELETE') {
            await record('space.deleted', spaceId);
            try {
              await sql`delete from spaces where ${scope} and id=${spaceId}`;
            } catch (error) {
              if ((error as { code?: string }).code === '23503')
                throw new Conflict('space_history');
              throw error;
            }
            return {};
          }
          if (suffix.endsWith('/layout')) {
            const pos = parse(c.layout, req.body);
            try {
              await sql`update spaces set pos_x=${pos.x},pos_y=${pos.y},rotation=${pos.rotation} where ${scope} and id=${spaceId}`;
            } catch (error) {
              if ((error as { code?: string }).code === '23505')
                throw new Conflict('cell_taken');
              throw error;
            }
            await record('space.moved', spaceId);
            return pos;
          }
          const { status } = parse(c.spaceUpdate, req.body);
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
            simulated: r.is_simulated,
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
        if (suffix === 'simulation/step') {
          if (!facility.is_demo) throw new Conflict('demo_required');
          const { action } = parse(c.step, req.body);
          let spaceId: string;
          if (action === 'exit') {
            const [row] =
              await sql`${sessions} and p.status='open' and p.is_simulated order by random() limit 1 for update of p`;
            if (!row) throw new Conflict('no_candidate');
            spaceId = row.space_id;
            await sql`update parking_sessions set status='closed',exited_at=${row.observed},exited_by=auth.uid(),amount_cents=${present(row).amountCents} where ${scope} and id=${row.id} and is_simulated and status='open'`;
          } else {
            const [spot] =
              await sql`select s.id,s.vehicle_type,t.id tariff from spaces s left join lateral
 (select id from tariff_versions where ${scope} and vehicle_type=s.vehicle_type order by version desc limit 1)t on true
 where s.organization_id=${org} and s.facility_id=${f} and s.status=${action === 'repair' ? 'out_of_service' : 'active'}
 and not app.space_reserved(${org},s.id) and not exists(select from parking_sessions where ${scope} and space_id=s.id and status='open')
 order by ${action === 'enter' ? sql`t.id is null,` : sql``} random() limit 1`;
            if (!spot) throw new Conflict('no_candidate');
            spaceId = spot.id;
            if (action === 'enter') {
              if (!spot.tariff) throw new Conflict('missing_tariff');
              await sql`insert into parking_sessions(organization_id,facility_id,vehicle_type,space_id,tariff_version_id,plate,is_simulated)
 select ${org},${f},${spot.vehicle_type},${spaceId},${spot.tariff},plate,true from
 (select 'SIM-'||lpad(i::text,4,'0') plate from generate_series(0,9999)i) candidates
 where not exists(select from parking_sessions p where ${scope} and status='open' and p.plate=candidates.plate) order by random() limit 1`;
            } else
              await sql`update spaces set status=${action === 'fault' ? 'out_of_service' : 'active'} where ${scope} and id=${spaceId}`;
          }
          await record('simulation.step', f);
          return c.simulation.parse({ action, spaceId, simulated: true });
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
            if (
              (
                await sql`select app.space_reserved(${org},${t.spaceId}) reserved`
              )[0]?.reserved
            )
              throw new Conflict('space_reserved');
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
        if (row.is_simulated) throw new Failure(404);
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
  route('GET', 'map', 'sessions.read');
  route('GET', 'dashboard', 'dashboard.read');
  route('PATCH', 'spaces/:spaceId/layout', 'spaces.manage');
  route('DELETE', 'spaces/:spaceId', 'spaces.manage');
  route('POST', 'simulation/step', 'spaces.manage');
  route('GET', 'spaces', 'facilities.read');
  route('POST', 'spaces', 'spaces.manage');
  route('PATCH', 'spaces/:spaceId', 'spaces.manage');
  route('GET', 'tariffs', 'facilities.read');
  route('POST', 'tariffs', 'tariffs.manage');
  route('GET', 'sessions', 'sessions.read');
  route('POST', 'sessions', 'sessions.operate');
  route('POST', 'sessions/:sessionId/exit', 'sessions.operate');
}

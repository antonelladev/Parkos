import type { Transaction } from '@parkos/db';
import { liveMap, dashboard } from '@parkos/contracts';
import { localDay, metrics } from '@parkos/domain';
import { Failure } from './auth.js';

export async function readMap(sql: Transaction, org: string, f: string) {
  const rows =
    await sql`select f.is_demo,statement_timestamp() generated,s.id,s.label,s.zone,s.vehicle_type as "vehicleType",s.pos_x x,s.pos_y y,s.rotation,
 case when s.status='out_of_service' then 'out_of_service' when p.id is null then 'free' else 'occupied' end state,p.entered_at,p.is_simulated
 from facilities f left join spaces s on s.organization_id=f.organization_id and s.facility_id=f.id
 left join parking_sessions p on p.organization_id=s.organization_id and p.facility_id=s.facility_id and p.space_id=s.id and p.status='open'
 where f.organization_id=${org} and f.id=${f} order by s.zone,s.label`;
  const first = rows[0];
  if (!first) throw new Failure(404);
  return liveMap.parse({
    isDemo: first.is_demo,
    generatedAt: first.generated.toISOString(),
    spaces: rows
      .filter((r) => r.id)
      .map((r) => ({
        ...r,
        ...(r.entered_at
          ? { since: r.entered_at.toISOString(), simulated: r.is_simulated }
          : {}),
      })),
  });
}

export async function readDashboard(
  sql: Transaction,
  org: string,
  f: string,
  zone: string,
  currency: string,
  now: Date,
) {
  const scope = sql`organization_id=${org} and facility_id=${f}`;
  const [r] =
    await sql`with opened as (select id,space_id,is_simulated,entered_at from parking_sessions where ${scope} and status='open'),
 spots as (select id,status,label from spaces where ${scope})
 select c.*,
 (select count(*) from spots where status='active') active,
 (select count(*) from spots join opened on opened.space_id=spots.id where spots.status='active') occupied,
 (select count(*) from opened where space_id is null) unassigned,
 (select count(*) from opened where not is_simulated) real_count,
 (select count(*) from opened where is_simulated) sim_count,
 (select min(entered_at) from opened) oldest,
 (select coalesce(sum(amount_cents),0)::text from parking_sessions where ${scope} and is_simulated and status='closed' and (exited_at at time zone ${zone})::date=${localDay(now, zone)}::date) amount,
 (select jsonb_agg(jsonb_build_object('kind','space','id',id,'label',label,'simulated',false)) from spots where status='out_of_service') faults,
 (select jsonb_agg(jsonb_build_object('kind','session','id',id,'simulated',is_simulated)) from opened where entered_at<now()-interval '24 hours') stale
 from app.dashboard_cash(${org},${f}) c`;
  if (!r) throw new Failure(403);
  return dashboard.parse({
    ...metrics(Number(r.active), Number(r.occupied), r.cash, r.qr),
    currency,
    unassigned: Number(r.unassigned),
    open: Number(r.real_count),
    oldest: r.oldest?.toISOString() ?? null,
    simulation: {
      simulated: true,
      open: Number(r.sim_count),
      amount: r.amount,
    },
    incidents: [
      ...(r.faults ?? []),
      ...(r.stale ?? []),
      ...r.pending.map((id: string) => ({ id, kind: 'qr', simulated: true })),
      ...r.differences.map((id: string) => ({
        id,
        kind: 'shift',
        simulated: false,
      })),
    ],
  });
}

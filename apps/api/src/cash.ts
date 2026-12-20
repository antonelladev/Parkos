import type { Transaction } from '@parkos/db';
import type { FastifyRequest } from 'fastify';
import * as c from '@parkos/contracts';
import { z } from 'zod';
import { Failure } from './auth.js';
import { Conflict, parse } from './parking.js';
import { payload, balance, type SimulatedProvider } from './provider.js';

export async function confirm(
  sql: Transaction,
  event: { reference: string; eventId: string },
) {
  const [r] =
    await sql`select app.confirm_simulated_payment(${event.reference},${event.eventId}) as result`;
  if (r?.result === 'missing') throw new Failure(404);
  if (r?.result === 'cancelled') throw new Conflict('payment_conflict');
  return { simulated: true };
}

export async function cash(
  sql: Transaction,
  org: string,
  f: string,
  currency: string,
  req: FastifyRequest,
  path: string,
  method: string,
  provider: SimulatedProvider | undefined,
  dev: boolean,
) {
  const scope = sql`organization_id=${org} and facility_id=${f}`;
  const mine = sql`${scope} and cashier_id=auth.uid() and status='open'`;
  const closedFields = sql`id,cashier_id as "cashierId",cashier_id=auth.uid() as mine,closed_at as "closedAt",expected_cash_cents::text as expected,counted_cents::text as counted,difference_cents::text as difference,currency`;
  const paymentFields = sql`id,session_id as "sessionId",method,status,amount_cents::text as amount,received_cents::text as received,change_cents::text as change,provider_reference as reference,is_simulated as simulated`;
  function show(row: Record<string, unknown>) {
    return c.payment.parse({
      ...row,
      canSimulate: dev && !!row.simulated,
      qrPayload: row.reference ? payload(String(row.reference)) : undefined,
    });
  }
  function showClosure(row: Record<string, unknown>) {
    return c.closure.parse({
      ...row,
      closedAt: (row.closedAt as Date).toISOString(),
    });
  }
  async function record(action: string, id: string, extra: object = {}) {
    const entity = action.split('.')[0]!;
    await sql`select app.audit(${org},${action},${entity},${id},'{}',${req.id})`;
    await sql`select app.emit(${org},${action},${JSON.stringify({ [entity + 'Id']: id, ...extra })}::text::jsonb)`;
  }
  if (path === 'shifts' && method === 'GET') {
    parse(z.strictObject({ status: z.literal('closed') }), req.query);
    const closures =
      await sql`select ${closedFields} from cash_shifts where ${scope} and status='closed' and (cashier_id=auth.uid() or app.has_permission(${org},'shifts.read_all')) order by closed_at desc limit 50`;
    return closures.map(showClosure);
  }
  if (path === 'sessions/unpaid')
    return c.unpaid
      .array()
      .parse(
        await sql`select s.id,s.plate,s.amount_cents::text as amount,p.id is not null as pending from parking_sessions s left join payments p on p.organization_id=s.organization_id and p.facility_id=s.facility_id and p.session_id=s.id and p.status in ('pending','succeeded') where s.organization_id=${org} and s.facility_id=${f} and not s.is_simulated and s.status='closed' and s.amount_cents>0 and p.status is distinct from 'succeeded' order by s.exited_at desc limit 100`,
      );
  if (path.startsWith('payments/')) {
    const { paymentId: id } = parse(
      z.object({ paymentId: z.uuid() }),
      req.params,
    );
    const [row] =
      await sql`select ${paymentFields},shift_id from payments where ${scope} and id=${id}`;
    if (!row) throw new Failure(404);
    if (method === 'GET') return show(row);
    parse(z.strictObject({}), req.body ?? {});
    const [own] =
      await sql`select id from cash_shifts where ${mine} and id=${row.shift_id} for update`;
    if (!own || row.status !== 'pending')
      throw new Conflict('payment_conflict');
    if (path.endsWith('/cancel')) {
      const [updated] =
        await sql`update payments set status='cancelled' where ${scope} and id=${id} and status='pending' returning ${paymentFields}`;
      if (!updated) throw new Conflict('payment_conflict');
      await record('payment.cancelled', id, { simulated: true });
      return show(updated);
    }
    if (!dev || !provider) throw new Failure(404);
    const raw = Buffer.from(
      JSON.stringify({
        eventId: crypto.randomUUID(),
        reference: row.reference,
        status: 'succeeded',
      }),
    );
    const event = provider.verifyWebhook(raw, provider.sign(raw));
    await sql`reset role`;
    await confirm(sql, event);
    await sql`set local role authenticated`;
    return show(
      (
        await sql`select ${paymentFields} from payments where ${scope} and id=${id}`
      )[0]!,
    );
  }
  const [shift] =
    await sql`select id,opening_float_cents::text as opening from cash_shifts where ${mine} ${method === 'POST' ? sql`for update` : sql``}`;
  if (path === 'shifts') {
    const { openingFloat } = parse(c.openShift, req.body);
    if (shift) throw new Conflict('shift_open');
    const [opened] =
      await sql`insert into cash_shifts(organization_id,facility_id,opening_float_cents,currency) values(${org},${f},${openingFloat},${currency}) returning id`;
    await record('shift.opened', opened!.id);
    return c.currentShift.parse({
      id: opened!.id,
      cashCount: 0,
      qrCount: 0,
      pending: [],
    });
  }
  if (path.startsWith('shifts/')) {
    if (!shift) {
      if (method === 'GET') return null;
      throw new Conflict('shift_required');
    }
    const rows =
      await sql`select ${paymentFields} from payments where ${scope} and shift_id=${shift.id} and status<>'cancelled'`;
    const pending = rows.filter((r) => r.status === 'pending').map(show);
    const bills = rows.filter((r) => r.method === 'cash');
    if (method === 'GET')
      return c.currentShift.parse({
        id: shift.id,
        cashCount: bills.length,
        qrCount: rows.length - bills.length - pending.length,
        pending,
      });
    const { counted, note } = parse(c.closeShift, req.body);
    if (pending.length) throw new Conflict('pending_qr');
    const expected = String(
      bills.reduce((sum, r) => sum + BigInt(r.amount), BigInt(shift.opening)),
    );
    if (BigInt(expected) > 9223372036854775807n)
      throw new Conflict('payment_conflict');
    const difference = balance(counted, expected);
    await sql`update cash_shifts set status='closed',closed_at=clock_timestamp(),counted_cents=${counted},expected_cash_cents=${expected},difference_cents=${difference},closing_note=${note ?? null} where ${mine} and id=${shift.id}`;
    await record('shift.closed', shift.id, { expected, counted, difference });
    return showClosure(
      (
        await sql`select ${closedFields} from cash_shifts where ${scope} and id=${shift.id}`
      )[0]!,
    );
  }
  const { sessionId } = parse(z.object({ sessionId: z.uuid() }), req.params);
  const input = parse(c.collect, req.body);
  const [session] =
    await sql`select status,amount_cents::text as amount from parking_sessions where not is_simulated and ${scope} and id=${sessionId}`;
  if (!session) throw new Failure(404);
  if (!shift) throw new Conflict('shift_required');
  const amount: string = session.amount;
  if (
    session.status !== 'closed' ||
    BigInt(amount) <= 0n ||
    BigInt(amount) > 9223372036854775807n
  )
    throw new Conflict('payment_conflict');
  const simulated = input.method === 'qr_simulated';
  if (simulated && !provider) throw new Failure(503);
  const intent = simulated
    ? provider?.createIntent({ sessionId, amount })
    : null;
  const received = input.method === 'cash' ? input.received : null;
  const change = received ? balance(received, amount) : null;
  if (change?.startsWith('-')) throw new Failure(400);
  if (!simulated) {
    const [total] =
      await sql`select coalesce(sum(amount_cents),0)::text as paid from payments where ${scope} and shift_id=${shift.id} and method='cash' and status='succeeded'`;
    if (
      BigInt(total!.paid) + BigInt(shift.opening) + BigInt(amount) >
      9223372036854775807n
    )
      throw new Conflict('payment_conflict');
  }
  const [payment] =
    await sql`insert into payments(organization_id,facility_id,session_id,shift_id,method,is_simulated,status,amount_cents,received_cents,change_cents,provider_reference,confirmed_at)
values(${org},${f},${sessionId},${shift.id},${input.method},${simulated},${simulated ? 'pending' : 'succeeded'},${amount},${received},${change},${intent?.reference ?? null},${simulated ? sql`null` : sql`clock_timestamp()`}) on conflict do nothing returning ${paymentFields}`;
  if (!payment) throw new Conflict('payment_conflict');
  await record(
    simulated ? 'payment.intent_created' : 'payment.succeeded',
    payment.id,
    { simulated },
  );
  return show(payment);
}

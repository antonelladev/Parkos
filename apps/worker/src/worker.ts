import postgres from 'postgres';
import { setTimeout as wait } from 'node:timers/promises';

type Event = {
  id: string;
  type: string;
  organization_id: string;
  payload: unknown;
  attempts: number;
  xid: string;
};
export type Consumer = {
  name: string;
  run: (tx: postgres.TransactionSql, event: Readonly<Event>) => Promise<void>;
};
export const mirror: Consumer = {
  name: 'audit-mirror',
  async run(_tx, { type, id }) {
    console.log(JSON.stringify({ type, id }));
  },
};

export function backoff(attempt: number) {
  return Math.min(900, 2 ** (attempt - 1));
}
export function errorLabel(error: unknown) {
  const name =
    error instanceof Error &&
    ['Error', 'TypeError', 'RangeError', 'PostgresError'].includes(error.name)
      ? error.name
      : 'Error';
  const code =
    error instanceof Error &&
    'code' in error &&
    typeof error.code === 'string' &&
    /^(?:[0-9A-Z]{5}|ECONNRESET|ECONNREFUSED|ETIMEDOUT)$/.test(error.code)
      ? error.code
      : 'UNKNOWN';
  return name + ' ' + code;
}

export function createWorker(
  url: string,
  consumers: Consumer[] = [mirror],
  organizations?: string[],
  tls = false,
) {
  if (
    !consumers.length ||
    new Set(consumers.map((c) => c.name)).size !== consumers.length
  )
    throw Error('Registro de consumidores inválido');
  const connect = () =>
    postgres(url, {
      max: 1,
      connect_timeout: 5,
      ssl: tls ? { rejectUnauthorized: true } : false,
      onnotice: () => {},
      connection: {
        lock_timeout: 2000,
        statement_timeout: 5000,
        idle_in_transaction_session_timeout: 30000,
      },
    });
  const reservations = connect(),
    effects = connect();
  async function deliver(event: Event, consumer: Consumer) {
    await effects.begin(async (tx) => {
      const receipt =
        await tx`insert into public.processed_events(consumer,event_id) values(${consumer.name},${event.id}) on conflict do nothing returning event_id`;
      if (receipt.count) await consumer.run(tx, event);
    });
  }
  async function one(signal?: AbortSignal) {
    return reservations.begin(async (tx) => {
      if (signal?.aborted) return false;
      const scope =
        organizations === undefined
          ? tx``
          : organizations.length
            ? tx`and organization_id in ${tx(organizations)}`
            : tx`and false`;
      // La FK del recibo necesita KEY SHARE desde la conexión de efectos.
      const [event] = await tx<Event[]>`
        select id, type, organization_id, payload, attempts, pg_current_xact_id()::text xid
        from public.outbox_events
        where processed_at is null and attempts < 10
          and available_at <= clock_timestamp() ${scope}
        order by available_at, id
        limit 1 for no key update skip locked
      `;
      if (!event || signal?.aborted) return false;
      let failure: string | undefined;
      for (const consumer of consumers) {
        try {
          await deliver(event, consumer);
        } catch (error) {
          failure = errorLabel(error);
        }
      }
      const change =
        failure === undefined
          ? tx`processed_at=clock_timestamp(),last_error=null`
          : tx`attempts=attempts+1,last_error=${failure},available_at=clock_timestamp()+${backoff(event.attempts + 1)}::int * interval '1 second'`;
      const result = await tx`
        update public.outbox_events set ${change}
        where id = ${event.id} and organization_id = ${event.organization_id}
          and processed_at is null and attempts = ${event.attempts}
          and pg_current_xact_id()::text = ${event.xid}
      `;
      if (result.count !== 1) throw Error('Reserva perdida');
      return true;
    });
  }
  async function run(signal: AbortSignal) {
    while (!signal.aborted) {
      try {
        if (await one(signal)) continue;
      } catch (error) {
        console.error(errorLabel(error));
      }
      await wait(1000, undefined, { signal }).catch(() => {});
    }
  }
  async function close() {
    await Promise.all([
      reservations.end({ timeout: 2 }),
      effects.end({ timeout: 2 }),
    ]);
  }
  return { one, run, close };
}

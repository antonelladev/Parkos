import { fork } from 'node:child_process';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { localUrls } from '@parkos/db';
import postgres from 'postgres';
import { afterAll, expect, it } from 'vitest';
import { createWorker, mirror, type Consumer } from '../src/worker.js';
const urls = localUrls();
const sql = postgres(urls.admin, { connect_timeout: 5 });
afterAll(() => sql.end({ timeout: 2 }));
async function scenario(
  size: number,
  test: (
    org: string,
    make: (...consumers: Consumer[]) => ReturnType<typeof createWorker>,
  ) => Promise<void>,
) {
  const org = randomUUID();
  const workers: ReturnType<typeof createWorker>[] = [];
  function make(...consumers: Consumer[]) {
    const instance = createWorker(urls.worker, consumers, [org]);
    workers.push(instance);
    return instance;
  }
  await sql.begin(async (tx) => {
    await tx`insert into organizations(id,name,slug) values(${org},'Worker',${org})`;
    await tx`insert into outbox_events(organization_id,type,payload) select ${org},'organization.created',jsonb_build_object('organizationId',${org}::uuid) from generate_series(1,${size}::int)`;
  });
  try {
    await test(org, make);
  } finally {
    await Promise.all(workers.map((w) => w.close()));
    await sql.begin(async (tx) => {
      await tx`delete from outbox_events where organization_id=${org}`;
      await tx`delete from organizations where id=${org}`;
      expect(
        await tx`select 1 from pg_trigger where tgrelid='public.audit_log'::regclass and tgname='audit_change' and tgenabled='O'`,
      ).toHaveLength(1);
    });
  }
}
it(
  'dos pools independientes procesan 200 eventos',
  () =>
    scenario(200, async (org, make) => {
      const ids: string[] = [];
      const record: Consumer = {
        name: 'record',
        async run(_, event) {
          ids.push(event.id);
        },
      };
      const workers = [make(record), make(record)];
      expect(await Promise.all(workers.map((w) => w.one()))).toEqual([
        true,
        true,
      ]);
      await Promise.all(
        workers.map(async (w) => {
          while (await w.one()) {
            /* hasta agotar */
          }
        }),
      );
      expect(ids).toHaveLength(200);
      expect(new Set(ids).size).toBe(200);
      expect(
        await sql`select e.id from outbox_events e join processed_events p on p.event_id=e.id where e.organization_id=${org} and e.processed_at is not null and p.consumer='record'`,
      ).toHaveLength(200);
    }),
  60000,
);
it(
  'SIGKILL después del commit conserva el recibo y evita repetir el efecto',
  () =>
    scenario(1, async (org, make) => {
      const child = fork(new URL('./crash.mjs', import.meta.url), [org], {
        execArgv: [],
        silent: true,
      });
      const exit = once(child, 'exit');
      let output = '';
      child.stdout!.on('data', (chunk) => {
        output += chunk;
      });
      try {
        const [message] = await Promise.race([
          once(child, 'message', { signal: AbortSignal.timeout(10000) }),
          exit,
        ]);
        expect(message).toBe('committed');
        expect(
          await sql`select e.id from outbox_events e join processed_events p on p.event_id=e.id where e.organization_id=${org} and e.processed_at is null and p.consumer='audit-mirror'`,
        ).toHaveLength(1);
      } finally {
        child.kill('SIGKILL');
        await exit;
      }
      expect(child.signalCode).toBe('SIGKILL');
      expect(output.trim().split('\n')).toHaveLength(1);
      expect(JSON.parse(output)).toEqual({
        type: 'organization.created',
        id: expect.any(String),
      });
      let repeats = 0;
      const restarted = make(
        {
          ...mirror,
          async run() {
            repeats++;
          },
        },
        { name: 'pause', async run() {} },
      );
      await expect.poll(() => restarted.one(), { timeout: 3000 }).toBe(true);
      expect(repeats).toBe(0);
      expect(
        await sql`select id from outbox_events where organization_id=${org} and processed_at is not null`,
      ).toHaveLength(1);
    }),
  20000,
);
it(
  'revierte el efecto fallido y deja de reservar al décimo intento',
  () =>
    scenario(1, async (org, make) => {
      let success = 0,
        failures = 0;
      const worker = make(
        {
          name: 'bad',
          async run(tx, event) {
            failures++;
            await tx`insert into processed_events(consumer,event_id) values('effect',${event.id})`;
            throw Error('secret');
          },
        },
        {
          name: 'good',
          async run() {
            success++;
          },
        },
      );
      for (let i = 1; i <= 10; i++) {
        const [before] = await sql`select clock_timestamp()::text as start`;
        expect(await worker.one()).toBe(true);
        expect(
          await sql`select attempts,last_error from outbox_events where organization_id=${org} and processed_at is null and available_at>=${before!.start}::timestamptz+${2 ** (i - 1)}::int*interval '1 second'`,
        ).toMatchObject([{ attempts: i, last_error: 'Error UNKNOWN' }]);
        await sql`update outbox_events set available_at=clock_timestamp() where organization_id=${org}`;
      }
      expect(await worker.one()).toBe(false);
      expect([success, failures]).toEqual([1, 10]);
      expect(
        await sql`select consumer from processed_events join outbox_events on event_id=id where organization_id=${org}`,
      ).toMatchObject([{ consumer: 'good' }]);
    }),
  30000,
);
it('limita al login worker', async () => {
  const worker = postgres(urls.worker, { max: 1 });
  try {
    for (const table of [
      'organizations',
      'facilities',
      'memberships',
      'audit_log',
      'idempotency_keys',
      'roles',
      'role_permissions',
      'permissions',
    ])
      await expect(
        worker`select * from public.${worker(table)} limit 0`,
      ).rejects.toMatchObject({ code: '42501' });
    await expect(worker`set role authenticated`).rejects.toMatchObject({
      code: '42501',
    });
    await expect(
      worker`select app.is_member(null::uuid)`,
    ).rejects.toMatchObject({ code: '42501' });
    expect(
      (
        await worker`select column_name from information_schema.column_privileges where table_schema='public' and table_name='outbox_events' and privilege_type='UPDATE' and grantee=current_user order by column_name`
      ).map((r) => r.column_name),
    ).toEqual(['attempts', 'available_at', 'last_error', 'processed_at']);
  } finally {
    await worker.end({ timeout: 1 });
  }
});

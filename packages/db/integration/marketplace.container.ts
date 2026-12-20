// Ejecutar con node --test y Testcontainers disponible en NODE_PATH (ver HANDOFF).
import { createRequire } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import postgres from 'postgres';

const { PostgreSqlContainer } = createRequire(import.meta.url)(
  '@testcontainers/postgresql',
);
test('M-L1 sobre un tenant poblado, con dos conexiones y RLS real', async (t) => {
  const container = await new PostgreSqlContainer('postgres:17-alpine')
    .withUsername('postgres')
    .start();
  t.after(() => container.stop());
  const sql = postgres(container.getConnectionUri(), { onnotice: () => {} });
  // Las migraciones abren su propia transacción y exigen una conexión única.
  const admin = postgres(container.getConnectionUri(), {
    max: 1,
    onnotice: () => {},
  });
  try {
    await sql.unsafe(`
 create role anon;
 create role service_role;
 create role authenticated;
 create schema auth;
 grant usage on schema auth to authenticated;
 create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$
 select (current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid
 $$;`);
    const migrations = new URL(
      '../../../supabase/migrations/',
      import.meta.url,
    );
    const files = (await readdir(migrations))
      .filter((f) => f.endsWith('.sql'))
      .sort();
    const migrate = async (file: string) =>
      admin.unsafe(await readFile(new URL(file, migrations), 'utf8'));
    const market = '20261224000000_marketplace.sql';
    for (const file of files.filter((f) => f < market)) await migrate(file);
    const owner = crypto.randomUUID(),
      first = crypto.randomUUID(),
      second = crypto.randomUUID();
    await sql`insert into auth.users values (${owner}),(${first}),(${second})`;
    const asUser = <T>(
      sub: string,
      work: (tx: postgres.TransactionSql) => Promise<T>,
    ) =>
      sql.begin(async (tx) => {
        await tx`set local role authenticated`;
        await tx`select set_config('request.jwt.claims',${JSON.stringify({ sub })},true)`;
        return work(tx);
      });
    const org = await asUser(
      owner,
      async (tx) =>
        (await tx`select app.create_organization('Prueba','prueba') id`)[0]!
          .id as string,
    );
    const [facility] =
      await sql`insert into facilities(organization_id,name,currency,timezone) values(${org},'Garaje','BOB','America/La_Paz') returning id`;
    const site = facility!.id;
    await sql`insert into spaces(organization_id,facility_id,vehicle_type,label,pos_x,pos_y) values(${org},${site},'car','A',0,0)`;
    await sql`insert into tariff_versions(organization_id,facility_id,vehicle_type,version,free_minutes,fraction_minutes,fraction_cents,hour_cents,day_cents,currency,created_by) values(${org},${site},'car',1,0,15,125,450,1500,'BOB',${owner})`;
    await migrate(market);
    await t.test(
      'convierte la fecha local de La Paz incluso si cambia el día UTC',
      async () => {
        const [window] =
          await sql`select app.local_window('2030-01-01','21:00','22:00','America/La_Paz') =
     tstzrange('2030-01-02 01:00+00','2030-01-02 02:00+00') as correct`;
        assert.equal(window!.correct, true);
      },
    );
    assert.equal(
      (
        await sql`select * from pg_policies where tablename in ('bookings','listings','listing_windows') and policyname='api_only' and permissive='RESTRICTIVE'`
      ).length,
      3,
    );
    const lid = await asUser(owner, async (tx) => {
      const [row] =
        await tx`insert into listings(organization_id,facility_id,vehicle_type,title,address,lat,lng,status,is_demo) values(${org},${site},'car','Garaje','Privada',-16.123456,-68.123456,'published',false) returning id`;
      await tx`insert into listing_windows(organization_id,listing_id,weekday,starts_at,ends_at) select ${org},${row!.id},n,'10:00','11:00' from generate_series(0,6)n`;
      return row!.id as string;
    });
    const take = (sub: string) =>
      asUser(sub, async (tx) => {
        await tx`select app.lock_listing(${lid})`;
        const rows =
          await tx`insert into bookings(organization_id,facility_id,listing_id,space_id,vehicle_type,period,quoted_cents,currency,tariff_version_id,is_demo)
 select organization_id,facility_id,id,space_id,vehicle_type,tstzrange((current_date+2+time '14:00') at time zone 'UTC',(current_date+2+time '15:00') at time zone 'UTC'),450,currency,tariff_id,is_demo
 from app.market_options(${lid},(current_date+2+time '14:00') at time zone 'UTC',(current_date+2+time '15:00') at time zone 'UTC',-16,-68,null,'car') returning id,driver_id`;
        return rows[0];
      });
    const winners = (await Promise.all([take(first), take(second)])).filter(
      Boolean,
    );
    assert.equal(winners.length, 1);
    const winner = winners[0]!,
      other = winner.driver_id === first ? second : first;
    await asUser(other, async (tx) => {
      assert.equal((await tx`select id from bookings`).length, 0);
      assert.equal(
        (await tx`update bookings set status='cancelled' returning id`).length,
        0,
      );
    });
    await assert.rejects(
      sql`insert into bookings(organization_id,facility_id,listing_id,space_id,vehicle_type,period,quoted_cents,currency,tariff_version_id,is_demo,driver_id)
 select organization_id,facility_id,listing_id,space_id,vehicle_type,period,quoted_cents,currency,tariff_version_id,is_demo,${other} from bookings`,
      { code: '23P01' },
    );
    await sql`update bookings set expires_at=now()-interval '1 minute'`;
    const next = await take(other);
    assert.ok(next);
    assert.equal(
      (await sql`select status from bookings where id=${winner.id}`)[0]!.status,
      'expired',
    );
    const location = (sub: string) =>
      asUser(
        sub,
        async (tx) =>
          (await tx`select app.booking_location(${next.id}) loc`)[0]!.loc,
      );
    assert.equal(await location(other), null);
    await asUser(owner, async (tx) => {
      await tx`update bookings set status='confirmed' where id=${next.id}`;
    });
    await migrate('20261225000000_driver.sql');
    assert.equal(
      (
        await sql`select status from booking_payments where booking_id=${next.id} and kind='booking'`
      )[0]?.status,
      'pending',
    );
    assert.equal(await location(winner.driver_id), null);
    assert.equal((await location(other)).address, 'Privada');
  } finally {
    await admin.end();
    await sql.end();
  }
});

import { test, expect } from 'vitest';
import { userDatabase, localUrls } from '../src/index.js';
test('una conexión restaura rol y claims incluso tras rollback', async () => {
  const { client, withUser } = userDatabase(localUrls().api, 1);
  async function clean() {
    const [row] =
      await client`select current_user as name,nullif(current_setting('request.jwt.claims',true),'') as claims`;
    expect(row).toEqual({ name: 'parkos_api', claims: null });
    try {
      expect(await client`select id from facilities`).toHaveLength(0);
    } catch (e) {
      expect(e).toMatchObject({ code: '42501' });
    }
  }
  try {
    await clean();
    for (const rollback of [false, true, false]) {
      const sub = crypto.randomUUID();
      const operation = withUser(
        { sub, role: 'authenticated' },
        async (sql) => {
          const [row] = await sql`select current_user as name,auth.uid() as id`;
          expect(row).toEqual({ name: 'authenticated', id: sub });
          if (rollback) throw Error('rollback intencional');
        },
      );
      if (rollback)
        await expect(operation).rejects.toThrow('rollback intencional');
      else await operation;
      await clean();
    }
  } finally {
    await client.end();
  }
}, 15000);

import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.js';
export { schema };
export function connect(url: string) {
  const client = postgres(url, { connect_timeout: 5 });
  return drizzle(client, { schema });
}

export { localUrls } from './local.js';
export type Transaction = postgres.TransactionSql;
// Fuera de la máquina local la conexión exige TLS.
function tls(url: string) {
  const host = new URL(url).hostname;
  return ['127.0.0.1', 'localhost', '[::1]'].includes(host)
    ? false
    : ('require' as const);
}
export function userDatabase(
  url: string,
  max = new URL(url).port === '6543' ? 3 : 10,
) {
  const client = postgres(url, {
    max,
    connect_timeout: 5,
    onnotice: () => {},
    ssl: tls(url),
    // El pooler de Supabase en modo transacción (6543) no admite sentencias preparadas.
    ...(new URL(url).port === '6543'
      ? { prepare: false, idle_timeout: 20 }
      : {}),
  });
  function withUser<T>(
    claims: { sub: string; role: 'authenticated' },
    fn: (tx: Transaction) => Promise<T>,
  ) {
    return client.begin(async (tx) => {
      await tx`set local role authenticated`;
      await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: claims.sub, role: claims.role })}, true)`;
      return fn(tx);
    });
  }
  return { client, withUser };
}

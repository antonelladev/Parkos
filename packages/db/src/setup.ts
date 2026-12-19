import postgres from 'postgres';
import { localUrls } from './local.js';
const { admin, password } = localUrls();
const sql = postgres(admin, { connect_timeout: 5, onnotice: () => {} });
try {
  const [row] =
    await sql`select format('alter role parkos_api password %L', ${password}::text) as statement`;
  await sql.unsafe(row!.statement);
} catch {
  console.error('No se pudo configurar parkos_api en PostgreSQL local');
  process.exitCode = 1;
} finally {
  await sql.end();
}

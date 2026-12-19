import postgres from 'postgres';
import { localUrls } from './local.js';
const { admin, password, workerPassword } = localUrls();
const sql = postgres(admin, { connect_timeout: 5, onnotice: () => {} });
try {
  const [row] =
    await sql`select format('alter role parkos_api password %L', ${password}::text) as statement`;
  await sql.unsafe(row!.statement);
  const [worker] =
    await sql`select format('alter role parkos_worker password %L', ${workerPassword}::text) as statement`;
  await sql.unsafe(worker!.statement);
} catch {
  console.error('No se pudo configurar los roles en PostgreSQL local');
  process.exitCode = 1;
} finally {
  await sql.end();
}

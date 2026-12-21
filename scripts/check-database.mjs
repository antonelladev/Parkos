// Prueba la conexión de DATABASE_URL. No imprime la dirección ni la contraseña.
import { createRequire } from 'node:module';
const postgres = createRequire(
  new URL('../packages/db/package.json', import.meta.url),
)('postgres');
const sql = postgres(process.env.DATABASE_URL, {
  ssl: 'require',
  prepare: false,
  max: 1,
  connect_timeout: 10,
});
let ok = false;
for (let i = 0; i < 4 && !ok; i++) {
  if (i) await new Promise((r) => setTimeout(r, 3000));
  ok = await sql`select 1`.then(
    () => true,
    () => false,
  );
}
await sql.end({ timeout: 1 });
process.exit(ok ? 0 : 1);

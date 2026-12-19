import { z } from 'zod';
import { createWorker } from './worker.js';
const config = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('production'),
    WORKER_DATABASE_URL: z
      .string()
      .url()
      .refine((value) => {
        try {
          const u = new URL(value);
          return (
            ['postgresql:', 'postgres:'].includes(u.protocol) &&
            !!u.hostname &&
            u.username === 'parkos_worker' &&
            !!u.password &&
            !u.search &&
            !u.hash
          );
        } catch {
          return false;
        }
      }),
  })
  .safeParse(process.env);
if (!config.success) {
  console.error('Configuración del worker inválida');
  process.exit(1);
}
function start(url: string, tls: boolean) {
  try {
    return createWorker(url, undefined, undefined, tls);
  } catch {
    console.error('Error al configurar el worker');
    process.exit(1);
  }
}
const worker = start(
  config.data.WORKER_DATABASE_URL,
  config.data.NODE_ENV === 'production',
);
const stop = new AbortController();
function shutdown() {
  if (stop.signal.aborted) return;
  stop.abort();
  setTimeout(() => process.exit(0), 35000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
try {
  await worker.run(stop.signal);
} finally {
  await worker.close().catch(() => console.error('Error de cierre'));
}

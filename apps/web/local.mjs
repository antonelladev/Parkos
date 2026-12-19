import { spawnSync, spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { parseEnv } from 'node:util';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('../../', import.meta.url));
const local = 'http://127.0.0.1:54321';
function fail(message) {
  console.error(message);
  process.exit(1);
}
function port(number) {
  return new Promise((resolve) => {
    const server = createServer();
    server.on('error', () =>
      fail(
        'No se puede abrir el puerto ' +
          number +
          '. Cierra la aplicación que lo ocupa.',
      ),
    );
    server.listen(number, '127.0.0.1', () => server.close(resolve));
  });
}
const mode = process.argv[2];
if (!mode) {
  await port(3001);
  await port(3000);
}
const result = spawnSync('supabase', ['status', '-o', 'env'], {
  cwd,
  encoding: 'utf8',
});
if (result.status !== 0)
  fail('Base local apagada o inaccesible. Ejecuta pnpm db:start.');
const { ANON_KEY, PUBLISHABLE_KEY } = parseEnv(result.stdout);
const key = ANON_KEY || PUBLISHABLE_KEY;
if (!key) fail('Falta la clave pública de Auth local.');
if (
  !(await fetch(local + '/auth/v1/health', {
    headers: { apikey: key },
    signal: AbortSignal.timeout(5000),
  }).then(
    (r) => r.ok,
    () => false,
  ))
)
  fail('Auth local no responde. Revisa pnpm db:start.');
const children = new Set();
function stop(code) {
  for (const child of children) {
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      /* Ya terminó */
    }
  }
  process.exitCode = code;
}
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => stop(0));
function run(args, env = {}, build = false) {
  return new Promise((resolve) => {
    const child = spawn('pnpm', args, {
      cwd,
      env: { ...process.env, ...env },
      stdio: 'inherit',
      detached: true,
    });
    children.add(child);
    child.on('exit', (code) => {
      children.delete(child);
      if (process.exitCode === undefined && (!build || code !== 0))
        stop(code ?? 1);
      resolve();
    });
  });
}
if (!mode)
  await run(
    [
      'exec',
      'turbo',
      'run',
      'build',
      '--filter=@parkos/api...',
      '--filter=@parkos/web^...',
    ],
    {},
    true,
  );
if (process.exitCode === undefined) {
  if (mode !== 'web')
    run(
      ['--filter', '@parkos/api', 'start'],
      parseEnv(readFileSync(cwd + '.env.example', 'utf8')),
    );
  if (mode !== 'api') {
    console.log('Abre http://localhost:3000 cuando termine el arranque.');
    run(['--filter', '@parkos/web', mode ? 'start' : 'dev'], {
      NEXT_PUBLIC_SUPABASE_URL: local,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: key,
      PARKOS_API_URL: 'http://127.0.0.1:3001',
    });
  }
}

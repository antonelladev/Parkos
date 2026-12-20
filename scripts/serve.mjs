// Arranque de la demo en un solo servicio (Render): el API escucha solo en 127.0.0.1:3001
// y la web en el puerto público. Si uno de los dos termina, se detiene todo.
// NODE_ENV=demo deja activo el proveedor de pagos simulado (rotulado en la interfaz).
import { spawn } from 'node:child_process';

if (!process.env.SIMULATED_PROVIDER_SECRET)
  throw Error('Falta SIMULATED_PROVIDER_SECRET');
const children = [
  spawn('node', ['apps/api/dist/server.js'], {
    stdio: 'inherit',
    env: { ...process.env, PORT: '3001', NODE_ENV: 'demo' },
  }),
  spawn(
    'node_modules/.bin/next',
    ['start', '-H', '0.0.0.0', '-p', process.env.PORT ?? '3000'],
    {
      cwd: 'apps/web',
      stdio: 'inherit',
      env: {
        ...process.env,
        NODE_ENV: 'production',
        PARKOS_API_URL: 'http://127.0.0.1:3001',
      },
    },
  ),
];
function stop(code) {
  for (const child of children) child.kill('SIGTERM');
  process.exitCode = code;
}
for (const child of children) child.on('exit', (code) => stop(code ?? 1));
process.once('SIGTERM', () => stop(0));

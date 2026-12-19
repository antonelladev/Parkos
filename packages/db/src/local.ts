export function localUrls() {
  const admin = new URL(
    process.env.PARKOS_TEST_DATABASE_URL ??
      'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
  );
  if (
    !['postgres:', 'postgresql:'].includes(admin.protocol) ||
    !['127.0.0.1', 'localhost', '[::1]'].includes(admin.hostname) ||
    admin.search ||
    admin.hash ||
    admin.username !== 'postgres'
  )
    throw Error('Se requiere postgres local sin parámetros');
  if (admin.hostname === 'localhost') admin.hostname = '127.0.0.1';
  const api = new URL(admin);
  api.username = 'parkos_api';
  const password =
    process.env.PARKOS_API_DB_PASSWORD ?? 'development-only-parkos';
  if (!password) throw Error('Contraseña local vacía');
  api.password = encodeURIComponent(password);
  const worker = new URL(admin);
  worker.username = 'parkos_worker';
  const workerPassword =
    process.env.PARKOS_WORKER_DB_PASSWORD ?? 'development-only-worker';
  if (!workerPassword) throw Error('Contraseña local vacía');
  worker.password = encodeURIComponent(workerPassword);
  return {
    worker: worker.href,
    workerPassword,
    admin: admin.href,
    api: api.href,
    password,
  };
}

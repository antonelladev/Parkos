import { test, expect } from 'vitest';
import Fastify from 'fastify';
import { observe, registeredRoutes, checkIsolation } from './hardening.js';
test('detecta una ruta nueva y registra HEAD', async () => {
  const app = Fastify();
  observe(app);
  app.get('/v1/nueva', async () => null);
  await app.ready();
  const routes = registeredRoutes(app);
  expect(routes).toContainEqual({ method: 'HEAD', url: '/v1/nueva' });
  expect(() => checkIsolation(routes, [])).toThrow(
    'Ruta sin prueba de aislamiento: GET /v1/nueva',
  );
  await app.close();
});

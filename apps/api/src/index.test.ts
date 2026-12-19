import { test, expect } from 'vitest';
import { createApp } from './index.js';
test('GET /health', async ({ onTestFinished }) => {
  const app = createApp();
  onTestFinished(async () => {
    await app.close();
  });
  const response = await app.inject({ method: 'GET', url: '/health' });
  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({ status: 'ok' });
});

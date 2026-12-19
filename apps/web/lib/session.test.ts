import { createServer } from 'node:http';
import { NextRequest } from 'next/server';
import { expect, test } from 'vitest';
import { session } from './session';
test.each(['timeout', '500'])('Auth %s conserva cookies', async (mode) => {
  let calls = 0;
  const server = createServer((_, res) => {
    calls++;
    if (mode === '500') res.writeHead(500).end('{}');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw Error();
    const url = 'http://127.0.0.1:' + address.port;
    const request = new NextRequest(url + '/app');
    request.cookies.set(
      'sb-127-auth-token',
      JSON.stringify({
        access_token: 'old',
        refresh_token: 'refresh',
        expires_at: 1,
      }),
    );
    const response = await session(request, url, 'fake', 500);
    expect(calls).toBeGreaterThan(0);
    expect(response?.status).toBe(503);
    expect(response?.headers.has('set-cookie')).toBe(false);
    expect(await response?.text()).toContain('Reintentar');
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
test('sin cookies no se acepta un token aportado por el cliente', async () => {
  const url = 'http://127.0.0.1:1';
  const request = new NextRequest(url + '/app', {
    headers: { 'x-parkos-access': 'client' },
  });
  expect(await session(request, url, 'fake')).toBeNull();
});

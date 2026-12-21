import { callApi } from '../../../lib/backend';

// La app móvil usa el API por la misma dirección pública que la web.
const forwarded = [
  'authorization',
  'content-type',
  'idempotency-key',
  'x-signature',
];
async function handler(request: Request) {
  const { pathname, search } = new URL(request.url);
  const headers: Record<string, string> = {};
  for (const name of forwarded) {
    const value = request.headers.get(name);
    if (value) headers[name] = value;
  }
  const body = Buffer.from(await request.arrayBuffer());
  try {
    const response = await callApi(pathname + search, {
      method: request.method,
      headers,
      body: body.length ? body : undefined,
    });
    const out = new Headers();
    for (const name of ['content-type', 'x-request-id', 'cache-control']) {
      const value = response.headers.get(name);
      if (value) out.set(name, value);
    }
    if (!out.has('cache-control'))
      out.set('cache-control', 'private, no-store');
    return new Response(response.body, {
      status: response.status,
      headers: out,
    });
  } catch {
    return Response.json(
      { error: { code: 'unavailable', message: 'Servicio no disponible' } },
      { status: 503 },
    );
  }
}
export {
  handler as GET,
  handler as POST,
  handler as PUT,
  handler as PATCH,
  handler as DELETE,
};

import { type NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { authConfig } from './lib/config';
import { destination } from './lib/destination';
export async function proxy(request: NextRequest) {
  const { url, key } = authConfig();
  let response = NextResponse.next({ request });
  const client = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(changes, headers) {
        for (const { name, value } of changes) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of changes)
          response.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers))
          response.headers.set(name, value);
      },
    },
  });
  const { data } = await client.auth.getClaims();
  if (!data) {
    const login = new URL('/login', request.url);
    login.searchParams.set(
      'next',
      destination(request.nextUrl.pathname + request.nextUrl.search),
    );
    const redirect = NextResponse.redirect(login, 303);
    for (const cookie of response.cookies.getAll())
      redirect.cookies.set(cookie);
    response = redirect;
  }
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
export const config = { matcher: ['/app/:path*'] };

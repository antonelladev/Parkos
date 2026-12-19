import { type NextRequest, NextResponse } from 'next/server';
import { session } from './lib/session';
import { authConfig } from './lib/config';
import { destination } from './lib/destination';
export async function proxy(request: NextRequest) {
  const { url, key } = authConfig();
  const response = await session(request, url, key);
  if (response) return response;
  const login = new URL('/login', request.url);
  login.searchParams.set(
    'next',
    destination(request.nextUrl.pathname + request.nextUrl.search),
  );
  const redirect = NextResponse.redirect(login, 303);
  redirect.headers.set('Cache-Control', 'private, no-store');
  return redirect;
}
export const config = { matcher: ['/app/:path*'] };

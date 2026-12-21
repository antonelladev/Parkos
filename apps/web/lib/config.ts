import 'server-only';
import { z } from 'zod';
export function authConfig() {
  const env = process.env;
  const config = z
    .object({
      url: z.url({ protocol: /^https?$/ }),
      key: z.string().trim().min(1),
    })
    .safeParse({
      url: env.NEXT_PUBLIC_SUPABASE_URL,
      key: env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    });
  if (!config.success)
    throw Error(
      'Revisa NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY.',
    );
  return config.data;
}
/** Sin PARKOS_API_URL, el API corre dentro de la web (ver lib/backend.ts). */
export function apiUrl() {
  if (!process.env.PARKOS_API_URL) return null;
  const url = z
    .url({ protocol: /^https?$/ })
    .safeParse(process.env.PARKOS_API_URL);
  if (!url.success) throw Error('Revisa PARKOS_API_URL.');
  return url.data;
}

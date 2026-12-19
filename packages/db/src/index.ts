import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.js';
export { schema };
export function connect(url: string) {
  const client = postgres(url, { connect_timeout: 5 });
  return drizzle(client, { schema });
}

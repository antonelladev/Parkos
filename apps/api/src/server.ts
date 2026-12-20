import { createApp } from './index.js';
import { config } from './auth.js';
const settings = config.safeParse(process.env);
if (!settings.success) throw Error('Configuración de API inválida');
const app = createApp(settings.data);
process.once('SIGTERM', async () => {
  await app.close();
});
await app.listen({
  port: settings.data.PORT,
  host: process.env.HOST || '127.0.0.1',
});

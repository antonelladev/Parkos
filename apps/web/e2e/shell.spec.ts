import { test, expect, type Route } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import postgres from 'postgres';
import { randomUUID } from 'node:crypto';

function database() {
  const url = new URL(
    process.env.PARKOS_TEST_DATABASE_URL ??
      'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
  );
  if (
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
    url.search ||
    url.hash ||
    url.username !== 'postgres'
  )
    throw Error('Se requiere PostgreSQL local sin parámetros');
  if (url.hostname === 'localhost') url.hostname = '127.0.0.1';
  return postgres(url.href, { connect_timeout: 5 });
}
test('Registro, instalaciones, aislamiento, operador y salida', async ({
  page,
  request,
}) => {
  const sql = database();
  const id = randomUUID();
  const a = 'a-' + id + '@example.com',
    b = 'b-' + id + '@example.com';
  const password = randomUUID() + 'Z9!';
  const slugs = ['central-' + id, 'privada-' + id];
  let apiCalls = 0;
  page.on('request', (req) => {
    if (new URL(req.url()).port === '3001') apiCalls++;
  });
  const tokens: string[] = [];
  async function safe() {
    const html = await page.content();
    expect(tokens.length).toBeGreaterThan(0);
    expect(
      tokens.some(
        (token) => html.includes(token) || page.url().includes(token),
      ),
    ).toBe(false);
    expect(apiCalls).toBe(0);
  }
  async function audit() {
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      const report = await new AxeBuilder({ page }).analyze();
      expect(
        report.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
      ).toEqual([]);
    }
  }
  async function enter(email: string, register = true) {
    await page.goto(register ? '/registro' : '/login?next=//evil.example');
    await page.getByLabel('Correo').fill(email);
    await page.getByLabel('Contraseña').fill(password);
    // Lee el token antes de entregar la respuesta: la página navega al recibirla.
    const path = register ? '**/auth/v1/signup*' : '**/auth/v1/token*';
    let token: unknown;
    await page.route(path, async (route) => {
      const response = await route.fetch();
      if (route.request().method() === 'POST' && response.ok())
        token = (await response.json()).access_token;
      await route.fulfill({ response });
    });
    await page
      .getByRole('button', {
        name: register ? 'Crear cuenta' : 'Iniciar sesión',
      })
      .click();
    await expect
      .poll(() => typeof token, { message: 'Auth local rechazó el acceso' })
      .toBe('string');
    await page.unroute(path);
    tokens.push(String(token));
    await page
      .waitForURL('http://localhost:3000/app**', {
        waitUntil: 'commit',
        timeout: 15000,
      })
      .catch(() => {
        throw Error(
          'No llegó a /app. URL final: ' + new URL(page.url()).pathname,
        );
      });
  }
  async function create(name: string) {
    await page.getByLabel('Nombre').fill(name);
    await page.getByRole('button', { name: 'Crear organización' }).click();
    await expect(page.getByText('Aún no hay instalaciones')).toBeVisible();
    await safe();
    return new URL(page.url()).pathname;
  }
  async function logout() {
    await page.getByText('Mi cuenta').click();
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await page.waitForURL('**/login');
    await page.goto('/app');
    await expect(page).toHaveURL(/\/login\?next=/);
  }
  try {
    await sql`select 1`.catch(() => {
      throw Error('Base local inaccesible');
    });
    expect(
      (await request.get('http://127.0.0.1:3001/health')).ok(),
      'API local inaccesible',
    ).toBe(true);
    await page.goto('/login');
    await expect(page).toHaveTitle('Iniciar sesión · Parkos');
    await audit();
    await enter(a);
    await expect(
      page.getByRole('heading', { name: 'Organizaciones' }),
    ).toBeVisible();
    await audit();
    await safe();
    const own = await create(slugs[0]!);
    await audit();
    await page.setViewportSize({ width: 390, height: 900 });
    const menu = page.getByRole('button', { name: 'Menú' });
    const nav = page.getByRole('navigation');
    await expect(nav).toBeHidden();
    await menu.click();
    await expect(nav).toBeVisible();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await nav.getByRole('link', { name: 'Instalaciones' }).focus();
    await page.keyboard.press('Escape');
    await expect(nav).toBeHidden();
    await expect(menu).toBeFocused();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByLabel('Nombre').fill('Centro');
    await page.getByRole('button', { name: 'Crear instalación' }).click();
    await expect(page.getByText('Centro', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('status').filter({ hasText: 'Instalación creada.' }),
    ).toBeVisible();
    for (const value of ['La Paz, GMT-4', 'America/La_Paz', 'BOB'])
      await expect(page.locator('dd').filter({ hasText: value })).toBeVisible();

    await nav.getByRole('link', { name: 'Plazas' }).click();
    await page.getByLabel('Cantidad').fill('2');
    await page.getByRole('button', { name: 'Crear plazas' }).click();
    await expect(page.getByText('A-2 · Auto · Libre')).toBeVisible();
    await audit();
    await nav.getByRole('link', { name: 'Tarifas' }).click();
    await page.getByLabel('Precio de cada tramo', { exact: true }).fill('1,25');
    await page.getByLabel('Por hora').fill('4');
    await page.getByLabel('Por día').fill('25');
    await page.getByRole('button', { name: 'Guardar tarifa' }).click();
    await expect(page.getByText(/Versión 1/)).toBeVisible();
    await audit();
    await nav.getByRole('link', { name: 'Caja' }).click();
    await page.getByLabel('Fondo inicial').fill('10');
    await page.getByRole('button', { name: 'Abrir caja' }).click();
    await expect(
      page.getByRole('button', { name: 'Cerrar caja' }),
    ).toBeVisible();
    await audit();
    await nav.getByRole('link', { name: 'Consola' }).click();
    await page.getByLabel('Placa', { exact: true }).fill('ab-123');
    await page
      .getByLabel('Plaza opcional')
      .selectOption({ label: 'General · A-1' });
    await page.getByRole('button', { name: 'Registrar entrada' }).click();
    await expect(page.getByText('AB123', { exact: true })).toBeVisible();
    await page.getByLabel('Buscar por placa').fill('ab');
    await page.getByRole('button', { name: 'Buscar' }).click();
    await expect(page).toHaveURL(/plate=ab/);
    await expect(page.getByText('AB123', { exact: true })).toBeVisible();
    await audit();
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'Registrar salida' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Total calculado BOB 1,25' }),
    ).toBeVisible();
    await expect(
      page.getByText('No hay vehículos para mostrar.'),
    ).toBeVisible();
    await page.getByLabel('Efectivo recibido').fill('2');
    await expect(page.getByText('Vuelto BOB 0,75')).toBeVisible();
    await audit();
    await page.getByRole('button', { name: 'Cobrar en efectivo' }).click();
    await expect(page.getByText('Pagado · BOB 1,25')).toBeVisible();
    await nav.getByRole('link', { name: 'Caja' }).click();
    await page.getByRole('button', { name: 'Cerrar caja' }).click();
    await page.getByLabel('Efectivo contado').fill('11');
    await expect(page.getByText(/Esperado/)).toHaveCount(0);
    await page.getByRole('button', { name: 'Confirmar cierre' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Faltante BOB 0,25' }),
    ).toBeVisible();
    await audit();
    await test.step('Demostración en mapa y panel', async () => {
      await nav.getByRole('link', { name: 'Instalaciones' }).click();
      await page.getByLabel('Nombre').fill('Patio');
      await page.getByLabel(/Instalación de demostración/).check();
      await page.getByRole('button', { name: 'Crear instalación' }).click();
      await page.getByRole('link', { name: 'Plazas de Patio' }).click();
      await page.getByRole('button', { name: 'Crear plazas' }).click();
      await expect(page.getByText('A-1 · Auto · Libre')).toBeVisible();
      await nav.getByRole('link', { name: 'Tarifas' }).click();
      await page
        .getByLabel('Precio de cada tramo', { exact: true })
        .fill('1,25');
      await page.getByLabel('Por hora').fill('4');
      await page.getByLabel('Por día').fill('25');
      await page.getByRole('button', { name: 'Guardar tarifa' }).click();
      await expect(page.getByText(/Versión 1/)).toBeVisible();
      await nav.getByRole('link', { name: 'Mapa en vivo' }).click();
      await page.getByRole('button', { name: 'Simular entrada' }).click();
      await expect(
        page.locator('svg text').filter({ hasText: /^SIM$/ }),
      ).toBeVisible();
      await audit();
      await nav.getByRole('link', { name: 'Panel' }).click();
      await expect(page.getByText('0 reales · 1 simuladas')).toBeVisible();
      await audit();
    });
    await safe();
    await logout();
    await enter(b);
    // Las altas no dependen de que cargue el JavaScript de la página.
    const scripts = (route: Route) =>
      route.request().resourceType() === 'script'
        ? route.abort()
        : route.fallback();
    await page.route('**/*', scripts);
    await page.reload();
    const other = await create(slugs[1]!);
    await page.getByLabel('Nombre').fill('Norte');
    await page.getByRole('button', { name: 'Crear instalación' }).click();
    await expect(page.getByText('Norte', { exact: true })).toBeVisible();
    await expect(page.getByText('Instalación creada.')).toBeVisible();
    await page.unroute('**/*', scripts);
    await page.reload();
    await logout();
    await enter(a, false);
    await expect(page).toHaveURL('http://localhost:3000' + own);
    await page.goto(other.replace('/instalaciones', ''));
    await expect(page.getByText('No encontrado')).toBeVisible();
    expect((await page.content()).includes(slugs[1]!)).toBe(false);
    await safe();
    await sql`insert into memberships(organization_id,user_id,role_id) select r.organization_id,u.id,r.id from roles r cross join auth.users u where r.organization_id=${own.split('/')[2]!} and r.key='operator' and u.email=${b}`;
    await page.context().clearCookies();
    await enter(b, false);
    await page.getByText(slugs[0]! + ' · Operador').click();
    await expect(page.getByText('Centro', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Crear instalación' }),
    ).toHaveCount(0);
    const denied = await request.post(
      'http://127.0.0.1:3001/v1/organizations/' +
        own.split('/')[2] +
        '/facilities',
      {
        headers: {
          'Idempotency-Key': randomUUID(),
          Authorization: 'Bearer ' + tokens.at(-1),
        },
        data: {
          name: 'Alta sin permiso',
          timezone: 'America/La_Paz',
          currency: 'BOB',
        },
        maxRedirects: 0,
      },
    );
    expect(denied.status()).toBe(403);
    await safe();
  } finally {
    try {
      await sql.begin(async (tx) => {
        await tx`alter table public.audit_log disable trigger audit_change`;
        for (const {
          id,
        } of await tx`select id from organizations where slug in ${tx(slugs)} and id in (select organization_id from audit_log where action='organization.created' and actor_user_id in (select id from auth.users where email in (${a},${b})))`) {
          await tx`delete from outbox_events where organization_id=${id}`;
          await tx`delete from audit_log where organization_id=${id}`;
          await tx`delete from provider_events where organization_id=${id}`;
          await tx`delete from payments where organization_id=${id}`;
          await tx`delete from cash_shifts where organization_id=${id}`;
          await tx`delete from parking_sessions where organization_id=${id}`;
          await tx`delete from tariff_versions where organization_id=${id}`;
          await tx`delete from spaces where organization_id=${id}`;
          await tx`delete from facilities where organization_id=${id}`;
          await tx`delete from memberships where organization_id=${id}`;
          await tx`delete from role_permissions where role_id in (select id from roles where organization_id=${id})`;
          await tx`delete from roles where organization_id=${id}`;
          await tx`delete from organizations where id=${id}`;
        }
        await tx`alter table public.audit_log enable trigger audit_change`;
        const active =
          await tx`select 1 from pg_trigger where tgrelid='public.audit_log'::regclass and tgname='audit_change' and tgenabled='O'`;
        if (!active.length) throw Error('Trigger de auditoría inactivo');
        await tx`delete from auth.users where email in (${a},${b})`;
      });
    } finally {
      await sql.end({ timeout: 1 });
    }
  }
});
test.describe('sin JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  for (const path of ['/login', '/registro'])
    test(path, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('form')).toHaveAttribute('method', 'post');
      await expect(page.getByLabel('Correo')).toBeDisabled();
      await expect(page.locator('input[type=password]')).toBeDisabled();
      await expect(page.locator('button[type=submit]')).toBeDisabled();
      await expect(page).toHaveURL(path);
    });
});

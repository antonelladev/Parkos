import { expect, it, vi, afterEach } from 'vitest';
import {
  money,
  period,
  localTime,
  request,
  translate,
  affordable,
} from './client';
import { driverResult } from '@parkos/contracts';
afterEach(() => vi.unstubAllGlobals());
it('forma intervalos locales y respeta límites', () => {
  const start = localTime(new Date(2099, 0, 12, 10, 30));
  for (const n of [30, 10080]) {
    const p = period(start, String(n));
    expect(Date.parse(p.to) - Date.parse(p.from)).toBe(n * 60000);
  }
  for (const n of ['29', '10081', 'NaN'])
    expect(() => period(start, n)).toThrow();
  expect(() => period('2099-02-31 10:30', '60')).toThrow();
});
it('filtra centavos sin redondeo', () => {
  expect(money('1250')).toBe('Bs 12,50');
  expect(affordable('1250', '12,50')).toBe(true);
  expect(affordable('1251', '12.5')).toBe(false);
  expect(affordable('9007199254740993', '90071992547409.92')).toBe(false);
  expect(() => affordable('1', '0.001')).toThrow();
});
it('da formato al dinero sin pasar BigInt a Intl, como exige Hermes', () => {
  const real = new Intl.NumberFormat('es-BO');
  const format = vi.fn((value: number | bigint) => {
    if (typeof value === 'bigint')
      throw TypeError('Cannot convert BigInt to number');
    return real.format(value);
  });
  vi.stubGlobal('Intl', {
    NumberFormat: class {
      format = format;
    },
  });
  expect(money('600')).toBe('Bs 6,00');
  expect(money('1234567890')).toBe('Bs 12.345.678,90');
  expect(format).toHaveBeenCalledTimes(2);
});
it('usa la misma clave al reintentar y valida respuesta y error', async () => {
  const result = { id: crypto.randomUUID(), demo: true };
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json(
        { error: { code: 'too_far', message: 'x' } },
        { status: 409 },
      ),
    )
    .mockResolvedValueOnce(Response.json(result))
    .mockResolvedValueOnce(Response.json({}));
  vi.stubGlobal('fetch', fetcher);
  const send = () =>
    request('abc', 'bookings', driverResult, {}, 'POST', 'same-key');
  await expect(send()).rejects.toThrow(translate('too_far'));
  expect(translate('too_far')).toContain('200');
  await expect(send()).resolves.toEqual(result);
  await expect(send()).rejects.toThrow('Respuesta inesperada');
  for (const [, opts] of fetcher.mock.calls)
    expect(opts.headers).toMatchObject({
      Authorization: 'Bearer abc',
      'Idempotency-Key': 'same-key',
    });
});

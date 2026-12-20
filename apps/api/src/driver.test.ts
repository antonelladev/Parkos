import { it, expect } from 'vitest';
import { arrival, bookingPayment, paymentImage } from '@parkos/contracts';
import { decodeImage, settlement } from './marketplace.js';
it('valida coordenadas, precisión y pagos sin números de coma flotante', () => {
  const point = { lat: -16, lng: -68, accuracyM: 101 };
  expect(arrival.parse(point)).toEqual(point);
  for (const change of [
    { accuracyM: -1 },
    { lat: 91 },
    { lng: -181 },
    { plate: 'ABC' },
  ])
    expect(arrival.safeParse({ ...point, ...change }).success).toBe(false);
  const payment = {
    kind: 'overtime',
    status: 'submitted',
    amountCents: '120',
    currency: 'BOB',
    demo: true,
  };
  expect(bookingPayment.parse(payment)).toEqual(payment);
  for (const change of [
    { amountCents: 120 },
    { proof: 'secret' },
    { kind: 'other' },
  ])
    expect(bookingPayment.safeParse({ ...payment, ...change }).success).toBe(
      false,
    );
});
it('detecta firmas y rechaza la suplantación de MIME y el exceso de tamaño', () => {
  const png = { mime: 'image/png', base64: 'iVBORw0KGgo=' };
  expect(decodeImage(png, true).bytes.length).toBe(8);
  expect(decodeImage({ mime: 'image/jpeg', base64: '/9j/' }).bytes.length).toBe(
    3,
  );
  expect(paymentImage.safeParse({ ...png, base64: '***' }).success).toBe(false);
  expect(() => decodeImage({ ...png, mime: 'image/jpeg' })).toThrow(
    expect.objectContaining({ status: 400 }),
  );
  for (const qr of [true, false])
    expect(() =>
      decodeImage(
        {
          ...png,
          base64: Buffer.alloc((qr ? 1048576 : 1572864) + 1).toString('base64'),
        },
        qr,
      ),
    ).toThrow(expect.objectContaining({ status: 413 }));
});
it('no descuenta salida anticipada y aplica fracciones y tope al exceso', () => {
  const rate = {
    currency: 'BOB',
    free_minutes: 0,
    fraction_minutes: 15,
    fraction_cents: '125',
    hour_cents: '450',
    day_cents: '1500',
  };
  const close = (minutes: number) =>
    settlement(
      rate,
      new Date(0),
      new Date(3600000),
      new Date(minutes * 60000),
      '450',
    );
  expect(close(30)).toEqual({ finalCents: '450', excess: '0' });
  expect(close(61)).toEqual({ finalCents: '575', excess: '125' });
  expect(close(500)).toEqual({ finalCents: '1500', excess: '1050' });
});

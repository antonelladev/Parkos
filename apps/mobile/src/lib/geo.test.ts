import { expect, it } from 'vitest';
import { circle, zoomFor } from './geo';
it('dibuja un círculo cerrado del radio pedido', () => {
  const at = { latitude: -17.75, longitude: -63.167 };
  const ring = circle(at, 180).geometry.coordinates[0]!;
  expect(ring[0]).toEqual(ring.at(-1));
  for (const [lng, lat] of ring) {
    const y = (lat! - at.latitude) * 111320,
      x =
        (lng! - at.longitude) *
        111320 *
        Math.cos((at.latitude * Math.PI) / 180);
    expect(Math.hypot(x, y)).toBeCloseTo(180, 0);
  }
});
it('acerca más cuanto menor es la zona', () => {
  expect(zoomFor(0.007)).toBeCloseTo(15.1, 1);
  expect(zoomFor(0.06)).toBeCloseTo(12, 1);
});

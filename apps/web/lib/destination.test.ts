import { test, expect } from 'vitest';
import { destination } from './destination';
test.each([
  '//evil',
  '/\\evil',
  '/%2Fevil',
  '/%5cevil',
  '/%252Ffoo',
  '/a/..//evil',
  '/\nevil',
  '/%09evil',
  'https://evil',
  'javascript:alert(1)',
  undefined,
])('rechaza %j', (value) => expect(destination(value)).toBe('/app'));
test('conserva ruta interna', () =>
  expect(destination('/app/a?x=1')).toBe('/app/a?x=1'));

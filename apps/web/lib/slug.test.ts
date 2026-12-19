import { expect, test } from 'vitest';
import { slugify } from './slug';
test.each([
  ['Estación Ñuñoa 2', 'estacion-nunoa-2'],
  ['  --Centro / Sur--  ', 'centro-sur'],
  ['駐車場', ''],
])('%s', (name, slug) => expect(slugify(name)).toBe(slug));

import { test, expect } from 'vitest';
import { assertNever } from './index.js';
test('assertNever rechaza valores inesperados', () => {
  expect(() => assertNever('otro' as never)).toThrow('Valor inesperado: otro');
});

import { test, expect } from 'vitest';
import { submission } from './submission';
import { z } from 'zod';
test('solo conserva la clave al repetir el mismo envío', () => {
  const data = { name: 'Centro' };
  const first = submission(null, 'A', data);
  expect(z.uuidv4().safeParse(first.key).success).toBe(true);
  expect(submission(first, 'A', { ...data }).key).toBe(first.key);
  expect(submission(first, 'A', { name: 'Sur' }).key).not.toBe(first.key);
  expect(submission(first, 'B', data).key).not.toBe(first.key);
  expect(submission(null, 'A', data).key).not.toBe(first.key);
});

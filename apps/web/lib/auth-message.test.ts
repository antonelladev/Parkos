import { authMessage } from '@parkos/contracts';
import { expect, it } from 'vitest';

it('explica cada rechazo sin culpar a los datos cuando el acceso está apagado', () => {
  expect(authMessage('invalid_credentials', false)).toContain('no coinciden');
  expect(authMessage('email_not_confirmed', false)).toContain('confirmar');
  expect(authMessage('email_provider_disabled', true)).toContain(
    'desactivadas',
  );
  expect(authMessage('otro', true)).toContain('crear la cuenta');
  expect(authMessage(undefined, false)).toContain('iniciar sesión');
});

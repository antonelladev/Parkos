/** Explica en palabras simples por qué Supabase Auth rechazó el ingreso o el alta. */
export function authMessage(code: string | undefined, creating: boolean) {
  switch (code) {
    case 'invalid_credentials':
      return 'El correo o la contraseña no coinciden.';
    case 'email_not_confirmed':
      return 'Falta confirmar tu correo. Abre el enlace que te enviamos y vuelve a entrar.';
    case 'user_already_exists':
    case 'email_exists':
      return 'Ya existe una cuenta con ese correo. Inicia sesión.';
    case 'weak_password':
      return 'Elige una contraseña más segura.';
    case 'email_address_invalid':
    case 'validation_failed':
      return 'Ese correo no es válido. Revísalo.';
    case 'email_provider_disabled':
    case 'signup_disabled':
      return 'Las cuentas están desactivadas por el momento. No es un problema con tus datos.';
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return 'Hubo demasiados intentos. Espera unos minutos y vuelve a probar.';
  }
  return creating
    ? 'No pudimos crear la cuenta. Vuelve a intentarlo en unos minutos.'
    : 'No pudimos iniciar sesión. Vuelve a intentarlo en unos minutos.';
}

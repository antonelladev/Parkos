import { authMessage } from '@parkos/contracts';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { auth } from './auth';
import { Button, Field, Page, T, row, useColors, useTask } from './ui';

/** Formulario de una sola tarea: entrar o crear la cuenta. */
export function Access({ create = false }: { create?: boolean }) {
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [sent, setSent] = useState(false),
    task = useTask(),
    t = useColors();
  async function submit() {
    const credentials = { email: email.trim(), password };
    if (!credentials.email.includes('@')) throw Error('Escribe tu correo.');
    if (!password) throw Error('Escribe tu contraseña.');
    if (create && password.length < 6)
      throw Error('La contraseña necesita al menos 6 caracteres.');
    const { data, error } = await (create
      ? auth.signUp(credentials)
      : auth.signInWithPassword(credentials));
    if (error?.name === 'AuthRetryableFetchError')
      throw Error('Sin conexión. Revisa tus datos o Wi-Fi.');
    if (error) throw Error(authMessage(error.code, create));
    // Con sesión, la navegación protegida abre la app sola.
    if (!data.session) setSent(true);
  }
  if (sent)
    return (
      <Page>
        <T size={30}>Revisa tu correo</T>
        <T>
          {'Enviamos un enlace a ' +
            email.trim() +
            '. Ábrelo para confirmar tu cuenta y después inicia sesión. Si no lo ves, mira en spam.'}
        </T>
        <Button
          primary
          label="Iniciar sesión"
          on={() => router.replace('/login')}
        />
      </Page>
    );
  return (
    <Page>
      <View style={row}>
        <Button
          label="‹ Volver"
          on={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
      </View>
      <T size={30}>{create ? 'Crear cuenta' : 'Iniciar sesión'}</T>
      <Field label="Correo" value={email} set={setEmail} email />
      <Field label="Contraseña" value={password} set={setPassword} secret />
      {create && (
        <T size={14} color={t['text-muted']}>
          Mínimo 6 caracteres.
        </T>
      )}
      {!!task.error && (
        <View accessibilityLiveRegion="polite">
          <T color={t.danger}>{task.error}</T>
        </View>
      )}
      <Button
        primary
        disabled={task.busy}
        label={
          task.busy ? 'Un momento…' : create ? 'Crear cuenta' : 'Iniciar sesión'
        }
        on={() => task.run(submit)}
      />
      <Button
        disabled={task.busy}
        label={create ? 'Ya tengo cuenta' : 'No tengo cuenta'}
        on={() => router.replace(create ? '/login' : '/registro')}
      />
    </Page>
  );
}

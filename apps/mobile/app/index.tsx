import { authMessage } from '@parkos/contracts';
import { useState } from 'react';
import { auth } from '../src/auth';
import { Page, T, Field, Button, useTask } from '../src/ui';
export default function Access() {
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [notice, setNotice] = useState(''),
    task = useTask();
  async function login(create = false) {
    const { data, error } = await (create
      ? auth.signUp({ email: email.trim(), password })
      : auth.signInWithPassword({ email: email.trim(), password }));
    if (error?.name === 'AuthRetryableFetchError')
      throw Error('Sin conexión. Revisa tus datos o Wi-Fi.');
    if (error) throw Error(authMessage(error.code, create));
    setPassword('');
    if (!data.session) setNotice('Confirma tu correo para ingresar.');
  }
  return (
    <Page>
      <T size={30}>Parkos</T>
      <Field label="Correo" value={email} set={setEmail} />
      <Field label="Contraseña" value={password} set={setPassword} secret />
      {task.feedback}
      {!!notice && <T>{notice}</T>}
      <Button
        primary
        disabled={task.busy}
        label="Iniciar sesión"
        on={() => task.run(() => login())}
      />
      <Button
        disabled={task.busy}
        label="Crear cuenta"
        on={() => task.run(() => login(true))}
      />
    </Page>
  );
}

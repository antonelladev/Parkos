import { ModeCard, ProfileButton } from '../../src/Mode';
import Constants from 'expo-constants';
import { auth } from '../../src/auth';
import { Page, T, Button, useTask, useSession } from '../../src/ui';
export default function Account() {
  const task = useTask(),
    { email } = useSession();
  return (
    <Page>
      <T size={30}>Cuenta</T>
      <T>{email}</T>
      <T>
        Parkos conecta conductores con dueños de espacios. Los pagos van directo
        al dueño.
      </T>
      <T size={14}>Versión {Constants.expoConfig?.version ?? '1.0.0'}</T>
      <ProfileButton />
      <ModeCard />
      {task.feedback}
      <Button
        label="Cerrar sesión"
        disabled={task.busy}
        on={() =>
          task.run(async () => {
            if ((await auth.signOut({ scope: 'local' })).error)
              throw Error('No se pudo cerrar sesión.');
          })
        }
      />
    </Page>
  );
}

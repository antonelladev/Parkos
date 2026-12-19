import { Card } from '@parkos/ui';
import { Account } from './account';
import { authConfig } from '../lib/config';
import { destination } from '../lib/destination';
export type Query = { searchParams: Promise<{ next?: string | string[] }> };
export async function Auth({
  searchParams,
  register = false,
}: Query & { register?: boolean }) {
  const next = destination((await searchParams).next);
  return (
    <main className="entry">
      <Card className="panel">
        <a className="brand" href="/">
          Parkos
        </a>
        <h1>{register ? 'Crear cuenta' : 'Iniciar sesión'}</h1>
        <Account
          config={authConfig()}
          mode={register ? 'registro' : 'login'}
          next={next}
        />
        <p className="text-center">
          {register ? '¿Ya tienes cuenta?' : '¿No tienes cuenta?'}{' '}
          <a
            className="link inline-block"
            href={
              (register ? '/login' : '/registro') +
              '?next=' +
              encodeURIComponent(next)
            }
          >
            {register ? 'Iniciar sesión' : 'Crear cuenta'}
          </a>
        </p>
      </Card>
    </main>
  );
}

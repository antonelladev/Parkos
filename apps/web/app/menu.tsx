import { Account } from './account';
import { authConfig } from '../lib/config';
export function Menu() {
  return (
    <details>
      <summary>Mi cuenta</summary>
      <Account mode="salir" config={authConfig()} />
    </details>
  );
}

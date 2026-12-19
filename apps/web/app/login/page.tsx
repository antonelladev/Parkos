import { Auth, type Query } from '../auth';
export const metadata = { title: 'Iniciar sesión' };
export default function Page(props: Query) {
  return <Auth {...props} register={false} />;
}

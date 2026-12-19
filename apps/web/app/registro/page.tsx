import { Auth, type Query } from '../auth';
export const metadata = { title: 'Crear cuenta' };
export default function Page(props: Query) {
  return <Auth {...props} register={true} />;
}

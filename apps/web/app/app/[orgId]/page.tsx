import { redirect } from 'next/navigation';
import { organization } from '../../../lib/api';
export default async function Page({ params }: PageProps<'/app/[orgId]'>) {
  const result = await organization((await params).orgId);
  if (!result) return null;
  redirect('/app/' + result.current.id + '/instalaciones');
}

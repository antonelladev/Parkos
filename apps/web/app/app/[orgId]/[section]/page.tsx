import { notFound } from 'next/navigation';
import * as c from '@parkos/contracts';
import { apiFetch, organization, facilityPath } from '../../../../lib/api';
import { Parking } from '../../../parking';
import { Alert } from '@parkos/ui';
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ orgId: string; section: string }>;
  searchParams: Promise<{ facility?: string; plate?: string }>;
}) {
  const { orgId, section } = await params;
  if (
    section !== 'caja' &&
    section !== 'plazas' &&
    section !== 'tarifas' &&
    section !== 'consola'
  )
    notFound();
  const org = await organization(orgId);
  if (!org) return null;
  const list = await apiFetch(facilityPath(orgId), c.facilities);
  if (!list.ok) return <Alert>Sin permiso</Alert>;
  const q = await searchParams;
  const facility = q.facility
    ? list.data.find((f) => f.id === q.facility)
    : list.data[0];
  if (!facility) {
    if (q.facility) notFound();
    return (
      <>
        <h1>Sin instalaciones</h1>
        <a className="link" href={'/app/' + orgId + '/instalaciones'}>
          Ver instalaciones
        </a>
      </>
    );
  }
  const query = c.search.safeParse({ plate: q.plate });
  const plate = query.success ? query.data.plate : '';
  const path = facilityPath(orgId) + '/' + facility.id;
  const collect = ['owner', 'admin', 'cashier', 'operator'].includes(
    org.current.role,
  );
  if (section === 'caja' && !collect) return <Alert>Sin permiso</Alert>;
  const [shift, unpaid, closures] = await Promise.all([
    collect && (section === 'caja' || section === 'consola')
      ? apiFetch(path + '/shifts/current', c.currentShift.nullable())
      : null,
    collect && section === 'consola'
      ? apiFetch(path + '/sessions/unpaid', c.unpaid.array())
      : null,
    section === 'caja' && ['owner', 'admin'].includes(org.current.role)
      ? apiFetch(path + '/shifts?status=closed', c.closure.array())
      : null,
  ]);
  if (
    (shift && !shift.ok) ||
    (unpaid && !unpaid.ok) ||
    (closures && !closures.ok)
  )
    return <Alert>Sin permiso</Alert>;
  const spaces =
    section === 'caja' || section === 'tarifas'
      ? null
      : await apiFetch(path + '/spaces', c.space.array());
  const rates =
    section === 'caja' || section === 'plazas'
      ? null
      : await apiFetch(path + '/tariffs', c.tariff.array());
  const sessions =
    section === 'consola'
      ? await apiFetch(
          path + '/sessions?status=open&plate=' + plate,
          c.parkingSession.array(),
        )
      : null;
  if (
    (spaces && !spaces.ok) ||
    (rates && !rates.ok) ||
    (sessions && !sessions.ok)
  )
    return <Alert>Sin permiso</Alert>;
  return (
    <Parking
      key={facility.id + section + plate}
      {...{ section, facility, plate }}
      facilities={list.data}
      shift={shift?.data ?? null}
      unpaid={unpaid?.data ?? []}
      closures={closures?.data ?? []}
      role={org.current.role}
      spaces={spaces?.data ?? []}
      rates={rates?.data ?? []}
      sessions={sessions?.data ?? []}
    />
  );
}

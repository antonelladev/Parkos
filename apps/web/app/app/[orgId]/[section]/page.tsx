import { notFound } from 'next/navigation';
import * as c from '@parkos/contracts';
import { apiFetch, organization, facilityPath } from '../../../../lib/api';
import { Parking } from '../../../parking';
import { Alert } from '@parkos/ui';
import { Guide } from '../../../guide';
import { LivePage } from '../../../live';
import { Publish } from '../../../publish';
const titles = {
  mapa: 'Mapa en vivo',
  panel: 'Panel',
  caja: 'Caja',
  consola: 'Consola',
  tarifas: 'Tarifas',
  plazas: 'Plazas',
  publicar: 'Publicar',
};
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ orgId: string; section: string }>;
  searchParams: Promise<{ facility?: string; plate?: string }>;
}) {
  const { orgId, section } = await params;
  if (
    section !== 'publicar' &&
    section !== 'mapa' &&
    section !== 'panel' &&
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
  if (section === 'publicar') {
    if (!['owner', 'admin'].includes(org.current.role))
      return <Alert>Sin permiso</Alert>;
    if (!facility) {
      if (q.facility) notFound();
      return (
        <>
          <h1>{titles[section]}</h1>
          <a className="link" href={'/app/' + orgId + '/instalaciones'}>
            Primero crea una instalación
          </a>
        </>
      );
    }
    const path = facilityPath(orgId) + '/' + facility.id;
    const [spaces, rates, listings] = await Promise.all([
      apiFetch(path + '/spaces', c.space.array()),
      apiFetch(path + '/tariffs', c.tariff.array()),
      apiFetch('organizations/' + orgId + '/listings', c.ownerListings),
    ]);
    if (!spaces.ok || !rates.ok || !listings.ok)
      return <Alert>Sin permiso</Alert>;
    return (
      <Publish
        key={facility.id}
        facility={facility}
        facilities={list.data}
        spaces={spaces.data}
        rates={rates.data}
        listings={listings.data.filter((l) => l.facilityId === facility.id)}
      />
    );
  }
  if (section === 'mapa' || section === 'panel') {
    if (
      section === 'panel' &&
      !['owner', 'admin', 'auditor'].includes(org.current.role)
    )
      return <Alert>Sin permiso</Alert>;
    if (!facility && q.facility) notFound();
    return (
      <>
        <h1>{titles[section]}</h1>
        {facility ? (
          <LivePage
            key={facility.id + section}
            facility={facility}
            list={list.data}
            role={org.current.role}
            panel={section === 'panel'}
          />
        ) : (
          <a className="link" href={'/app/' + orgId + '/instalaciones'}>
            Ir a Instalaciones
          </a>
        )}
      </>
    );
  }
  if (!facility) {
    if (q.facility) notFound();
    return (
      <>
        <h1>{titles[section]}</h1>
        <Guide
          section={section}
          orgId={orgId}
          state={{
            role: org.current.role,
            facility: false,
            spaces: false,
            rates: false,
            shift: null,
          }}
        />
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
    collect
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
  // Plazas y tarifas se leen en todas las secciones para la guía de pasos.
  const [spaces, rates] = await Promise.all([
    apiFetch(path + '/spaces', c.space.array()),
    apiFetch(path + '/tariffs', c.tariff.array()),
  ]);
  const sessions =
    section === 'consola'
      ? await apiFetch(
          path + '/sessions?status=open&plate=' + plate,
          c.parkingSession.array(),
        )
      : null;
  if (!spaces.ok || !rates.ok || (sessions && !sessions.ok))
    return <Alert>Sin permiso</Alert>;
  return (
    <Parking
      guide={
        <Guide
          section={section}
          orgId={orgId}
          facilityId={facility.id}
          state={{
            role: org.current.role,
            facility: true,
            spaces: spaces.data.length > 0,
            rates: rates.data.length > 0,
            shift: shift ? shift.data !== null : null,
            unpaid: unpaid?.data.length,
          }}
        />
      }
      key={facility.id + section + plate}
      {...{ section, facility, plate }}
      facilities={list.data}
      shift={shift?.data ?? null}
      unpaid={unpaid?.data ?? []}
      closures={closures?.data ?? []}
      role={org.current.role}
      spaces={spaces.data}
      rates={rates.data}
      sessions={sessions?.data ?? []}
    />
  );
}

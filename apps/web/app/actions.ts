'use server';
import {
  createdOrganization,
  facility,
  newOrganization,
  newFacility,
  orgParams,
} from '@parkos/contracts';
import { revalidatePath } from 'next/cache';
import { redirect, notFound } from 'next/navigation';
import { apiFetch, facilityPath, requireSession } from '../lib/api';
export async function createOrganization(input: unknown) {
  await requireSession();
  const parsed = newOrganization.safeParse(input);
  if (!parsed.success)
    return 'Indica un nombre y un identificador con letras minúsculas, números y guiones entre palabras.';
  const result = await apiFetch(
    'organizations',
    createdOrganization,
    parsed.data,
  );
  if (!result.ok && result.status === 503)
    return 'No pudimos confirmar el alta. Comprueba la lista antes de reintentar.';
  if (!result.ok)
    return result.status === 409
      ? 'Ese identificador ya está en uso.'
      : result.status === 403
        ? 'Sin permiso'
        : 'Revisa los datos.';
  redirect('/app/' + result.data.id + '/instalaciones');
}
export async function createFacility(orgId: unknown, input: unknown) {
  await requireSession();
  const params = orgParams.safeParse({ orgId });
  if (!params.success) notFound();
  const parsed = newFacility.safeParse(input);
  if (!parsed.success)
    return 'Revisa el nombre, la zona horaria y la moneda (tres mayúsculas).';
  const id = params.data.orgId;
  const result = await apiFetch(facilityPath(id), facility, parsed.data);
  if (!result.ok && result.status === 503)
    return 'No pudimos confirmar el alta. Comprueba la lista antes de reintentar.';
  if (!result.ok)
    return result.status === 403
      ? 'Tu rol no permite crear instalaciones'
      : 'Revisa los datos.';
  revalidatePath('/app/' + id + '/instalaciones');
  return '';
}

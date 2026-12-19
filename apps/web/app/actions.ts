'use server';
import { z } from 'zod';
function retry(result: { status: number; code?: string }) {
  if (result.code === 'request_in_progress')
    return 'Solicitud en curso. Vuelve a intentarlo en unos segundos.';
  if (result.code === 'idempotency_mismatch')
    return 'La clave ya se usó con otros datos. Inicia un nuevo envío.';
  if (result.status === 503)
    return 'No pudimos confirmar el alta. Puedes reintentar con los mismos datos.';
}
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
export async function createOrganization(input: unknown, key: unknown) {
  if (!z.uuidv4().safeParse(key).success) return 'Clave de envío inválida.';
  await requireSession();
  const parsed = newOrganization.safeParse(input);
  if (!parsed.success)
    return 'Indica un nombre y un identificador con letras minúsculas, números y guiones entre palabras.';
  const result = await apiFetch(
    'organizations',
    createdOrganization,
    parsed.data,
    key as string,
  );
  if (!result.ok) {
    const message = retry(result);
    if (message) return message;
  }
  if (!result.ok)
    return result.status === 409
      ? 'Ese identificador ya está en uso.'
      : result.status === 403
        ? 'Sin permiso'
        : 'Revisa los datos.';
  redirect('/app/' + result.data.id + '/instalaciones');
}
export async function createFacility(
  orgId: unknown,
  input: unknown,
  key: unknown,
) {
  if (!z.uuidv4().safeParse(key).success) return 'Clave de envío inválida.';
  await requireSession();
  const params = orgParams.safeParse({ orgId });
  if (!params.success) notFound();
  const parsed = newFacility.safeParse(input);
  if (!parsed.success)
    return 'Revisa el nombre, la zona horaria y la moneda (tres mayúsculas).';
  const id = params.data.orgId;
  const result = await apiFetch(
    facilityPath(id),
    facility,
    parsed.data,
    key as string,
  );
  if (!result.ok) {
    const message = retry(result);
    if (message) return message;
  }
  if (!result.ok)
    return result.status === 403
      ? 'Tu rol no permite crear instalaciones'
      : 'Revisa los datos.';
  revalidatePath('/app/' + id + '/instalaciones');
  return '';
}

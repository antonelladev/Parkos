'use server';
import { z } from 'zod';
import {
  createdOrganization,
  facility,
  newFacility,
  newOrganization,
  orgParams,
} from '@parkos/contracts';
import { revalidatePath } from 'next/cache';
import { redirect, notFound } from 'next/navigation';
import { apiFetch, facilityPath, requireSession } from '../lib/api';
import { slugify } from '../lib/slug';
import type { EditorState } from '../lib/submission';

function retry(result: { status: number; code?: string }) {
  if (result.code === 'request_in_progress')
    return 'Solicitud en curso. Vuelve a intentarlo en unos segundos.';
  if (result.code === 'idempotency_mismatch')
    return 'Esta solicitud ya se envió con otros datos. Revisa la lista antes de enviarla de nuevo.';
  if (result.status === 503)
    return 'No pudimos confirmar el alta. Puedes reintentar con los mismos datos.';
}
function read(form: FormData, fields: string[]) {
  return Object.fromEntries(
    fields.map((field) => [field, String(form.get(field) ?? '')]),
  );
}
// Conserva clave y datos para que el reintento funcione también en un envío nativo.
function failure(
  error: string,
  key: string,
  values: Record<string, string>,
  code?: string,
): EditorState {
  return {
    error,
    values,
    key: code === 'idempotency_mismatch' ? crypto.randomUUID() : key,
  };
}
export async function createOrganization(
  _previous: EditorState,
  form: FormData,
): Promise<EditorState> {
  await requireSession();
  const values = read(form, ['name', 'slug']);
  const key = z.uuidv4().safeParse(form.get('key'));
  if (!key.success)
    return failure('Clave de envío inválida.', crypto.randomUUID(), values);
  const parsed = newOrganization.safeParse({
    name: values.name,
    slug: values.slug || slugify(values.name ?? ''),
  });
  if (!parsed.success)
    return failure(
      'Indica un nombre y un identificador con letras minúsculas, números y guiones entre palabras.',
      key.data,
      values,
    );
  const result = await apiFetch(
    'organizations',
    createdOrganization,
    parsed.data,
    key.data,
  );
  if (!result.ok)
    return failure(
      retry(result) ??
        (result.status === 409
          ? 'Ese identificador ya está en uso.'
          : result.status === 403
            ? 'Sin permiso'
            : 'Revisa los datos.'),
      key.data,
      values,
      'code' in result ? result.code : undefined,
    );
  redirect('/app/' + result.data.id + '/instalaciones');
}
export async function createFacility(
  _previous: EditorState,
  form: FormData,
): Promise<EditorState> {
  await requireSession();
  const params = orgParams.safeParse({ orgId: form.get('orgId') });
  if (!params.success) notFound();
  const values = read(form, ['name', 'timezone', 'currency', 'isDemo']);
  const key = z.uuidv4().safeParse(form.get('key'));
  if (!key.success)
    return failure('Clave de envío inválida.', crypto.randomUUID(), values);
  const parsed = newFacility.safeParse({
    ...values,
    isDemo: form.get('isDemo') === 'on',
  });
  if (!parsed.success)
    return failure(
      'Revisa el nombre, la zona horaria y la moneda (tres mayúsculas).',
      key.data,
      values,
    );
  const id = params.data.orgId;
  const result = await apiFetch(
    facilityPath(id),
    facility,
    parsed.data,
    key.data,
  );
  if (!result.ok)
    return failure(
      retry(result) ??
        (result.status === 403
          ? 'Tu rol no permite crear instalaciones'
          : 'Revisa los datos.'),
      key.data,
      values,
      'code' in result ? result.code : undefined,
    );
  revalidatePath('/app/' + id + '/instalaciones');
  return { done: true, key: crypto.randomUUID() };
}

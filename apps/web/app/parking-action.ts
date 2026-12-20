'use server';
import { z } from 'zod';
import * as c from '@parkos/contracts';
import { facilityPath, apiFetch } from '../lib/api';
export async function saveParking(
  org: string,
  facility: string,
  path: string,
  body: object,
  key: string,
) {
  const uuid = z.uuid();
  const base = facilityPath(uuid.parse(org)) + '/' + uuid.parse(facility) + '/';
  const [resource, id, suffix] = path.split('/');
  const result =
    path === 'spaces'
      ? await apiFetch(base + path, c.space.array(), body, key)
      : path === 'tariffs'
        ? await apiFetch(base + path, c.tariff, body, key)
        : path === 'sessions'
          ? await apiFetch(base + path, c.parkingSession, body, key)
          : resource === 'spaces'
            ? await apiFetch(
                base + 'spaces/' + uuid.parse(id),
                c.space,
                body,
                key,
                'PATCH',
              )
            : resource === 'sessions' && suffix === 'exit'
              ? await apiFetch(
                  base + 'sessions/' + uuid.parse(id) + '/exit',
                  c.parkingSession,
                  body,
                  key,
                )
              : null;
  if (!result?.ok)
    return { error: result && 'code' in result ? result.code : 'unavailable' };
  return {
    total:
      'exitedAt' in result.data && result.data.exitedAt
        ? { amount: result.data.amountCents, currency: result.data.currency }
        : null,
  };
}
export async function cashAction(
  org: string,
  facility: string,
  path: string,
  body: object,
  key: string,
) {
  const base =
    facilityPath(z.uuid().parse(org)) + '/' + z.uuid().parse(facility) + '/';
  const [kind, id, action] = path.split('/');
  if (path === 'shifts')
    return apiFetch(base + path, c.currentShift, body, key);
  if (path === 'shifts/current/close')
    return apiFetch(base + path, c.closure, body, key);
  const resource = z.uuid().parse(id);
  if (kind === 'sessions' && action === 'payments')
    return apiFetch(
      base + 'sessions/' + resource + '/payments',
      c.payment,
      body,
      key,
    );
  if (kind === 'payments') {
    const url = base + 'payments/' + resource;
    if (!action) return apiFetch(url, c.payment);
    if (action === 'cancel' || action === 'simulate-confirmation')
      return apiFetch(url + '/' + action, c.payment, body, key);
  }
  throw Error('Ruta inválida');
}

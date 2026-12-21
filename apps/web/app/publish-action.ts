'use server';
import { z } from 'zod';
import * as c from '@parkos/contracts';
import { apiFetch, facilityPath } from '../lib/api';

const input = z.strictObject({
  listing: c.newListing.pick({
    title: true,
    description: true,
    address: true,
    lat: true,
    lng: true,
  }),
  vehicles: c.newListing.shape.vehicleType.array(),
  windows: c.listingWindows.shape.windows.nullable(),
  qr: c.paymentImage.nullable(),
});
const saved = z.object({ id: z.uuid() });
// Pasos separados con clave propia: repetir el envío retoma sin duplicar.
export async function publish(
  orgId: string,
  facilityId: string,
  body: z.input<typeof input>,
  key: string,
): Promise<{ error?: string }> {
  const org = z.uuid().parse(orgId),
    base = facilityPath(org) + '/' + z.uuid().parse(facilityId);
  const parsed = input.safeParse(body);
  if (!parsed.success) return { error: 'bad_request' };
  const { listing, vehicles, windows, qr } = parsed.data;
  const failed = (r: { ok: boolean; code?: string }) => ({
    error: r.code ?? 'unavailable',
  });
  const all = await apiFetch(
    'organizations/' + org + '/listings',
    c.ownerListings,
  );
  if (!all.ok) return failed(all);
  const current = all.data.filter((l) => l.facilityId === facilityId);
  if (qr) {
    const r = await apiFetch(
      base + '/payment-qr',
      saved,
      qr,
      key + '-qr',
      'PUT',
    );
    if (!r.ok) return failed(r);
  }
  for (const vehicleType of vehicles) {
    const step = key + '-' + vehicleType;
    const old = current.find((l) => l.vehicleType === vehicleType);
    const row = old
      ? await apiFetch(
          base + '/listings/' + old.id,
          saved,
          listing,
          step + '-edit',
          'PATCH',
        )
      : await apiFetch(
          base + '/listings',
          saved,
          { ...listing, vehicleType, kind: 'commercial' },
          step + '-new',
        );
    if (!row.ok) return failed(row);
    const path = base + '/listings/' + row.data.id;
    if (windows) {
      const r = await apiFetch(
        path + '/windows',
        saved,
        { windows },
        step + '-hours',
        'PUT',
      );
      if (!r.ok) return failed(r);
    }
    const r = await apiFetch(
      path,
      saved,
      { status: 'published' },
      step + '-on',
      'PATCH',
    );
    if (!r.ok) return failed(r);
  }
  for (const old of current)
    if (old.status === 'published' && !vehicles.includes(old.vehicleType)) {
      const r = await apiFetch(
        base + '/listings/' + old.id,
        saved,
        { status: 'paused' },
        key + '-' + old.vehicleType + '-off',
        'PATCH',
      );
      if (!r.ok) return failed(r);
    }
  return {};
}

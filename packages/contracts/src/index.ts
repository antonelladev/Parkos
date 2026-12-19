import { z } from 'zod';
const name = z.string().trim().min(1);
export const orgParams = z.object({ orgId: z.uuid() });
export const newOrganization = z.strictObject({
  name,
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
});
export const createdOrganization = z.object({ id: z.uuid() });
export const me = z.object({
  userId: z.uuid(),
  organizations: z.array(
    z.object({
      name: z.string(),
      slug: z.string(),
      id: z.uuid(),
      role: z.string(),
    }),
  ),
});
export const newFacility = z.strictObject({
  name,
  timezone: z.string().refine((zone) => {
    if (!/^[A-Za-z][A-Za-z0-9_+/-]*$/.test(zone)) return false;
    try {
      new Intl.DateTimeFormat('en', { timeZone: zone });
      return true;
    } catch {
      return false;
    }
  }),
  currency: z.string().regex(/^[A-Z]{3}$/),
});
export const facility = z.object({
  name: z.string(),
  timezone: z.string(),
  currency: z.string(),
  id: z.uuid(),
  organizationId: z.uuid(),
});
export const facilities = z.array(facility);
export const apiError = z.object({
  error: z.object({
    code: z.enum([
      'unauthorized',
      'forbidden',
      'not_found',
      'validation_failed',
      'conflict',
      'request_in_progress',
      'idempotency_mismatch',
      'internal_error',
      'unavailable',
    ]),
    message: z.string(),
  }),
});

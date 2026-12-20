import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { providerEvent } from '@parkos/contracts';
import { Failure } from './auth.js';
export interface PaymentProvider {
  createIntent(payment: { sessionId: string; amount: string }): {
    reference: string;
    qrPayload: string;
  };
  verifyWebhook(
    rawBody: Buffer,
    signatureHeader: unknown,
  ): ReturnType<typeof providerEvent.parse>;
}
export function payload(reference: string) {
  return 'SIMULADO:' + reference;
}
export class SimulatedProvider implements PaymentProvider {
  constructor(private readonly secret: string) {}
  createIntent(payment: { sessionId: string; amount: string }) {
    const reference = payment.sessionId + '-' + randomUUID();
    return { reference, qrPayload: payload(reference) };
  }
  sign(raw: Buffer) {
    return createHmac('sha256', this.secret).update(raw).digest('hex');
  }
  verifyWebhook(raw: Buffer, signature: unknown) {
    if (
      typeof signature !== 'string' ||
      !/^[a-f0-9]{64}$/.test(signature) ||
      !timingSafeEqual(Buffer.from(signature), Buffer.from(this.sign(raw)))
    )
      throw new Failure(401);
    try {
      return providerEvent.parse(JSON.parse(raw.toString()));
    } catch {
      throw new Failure(400);
    }
  }
}
export function balance(actual: string, due: string) {
  return String(BigInt(actual) - BigInt(due));
}

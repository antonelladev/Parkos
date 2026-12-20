export function assertNever(x: never): never {
  throw new Error('Valor inesperado: ' + String(x));
}

export function calculateFee(
  t: {
    freeMinutes: number;
    fractionMinutes: number;
    fractionCents: bigint;
    hourCents: bigint;
    dayCents: bigint;
  },
  enteredAt: Date,
  exitedAt: Date,
) {
  const elapsed = exitedAt.getTime() - enteredAt.getTime();
  if (!Number.isFinite(elapsed) || elapsed < 0)
    throw RangeError('Intervalo inválido');
  const minutes = Math.ceil(elapsed / 60000);
  if (minutes <= t.freeMinutes) return 0n;
  const partial =
    BigInt(Math.ceil((minutes % 60) / t.fractionMinutes)) * t.fractionCents;
  const rest =
    BigInt(Math.floor((minutes % 1440) / 60)) * t.hourCents +
    (partial < t.hourCents ? partial : t.hourCents);
  return (
    BigInt(Math.floor(minutes / 1440)) * t.dayCents +
    (rest < t.dayCents ? rest : t.dayCents)
  );
}

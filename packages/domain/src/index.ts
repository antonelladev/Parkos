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

export function freeCells(used: { x: number; y: number }[], count: number) {
  const taken = new Set(used.map((p) => p.y * 60 + p.x));
  const cells = [];
  for (let i = 0; i < 3600 && cells.length < count; i++) {
    const x = (i % 10) + 10 * Math.floor(i / 600),
      y = Math.floor(i / 10) % 60;
    if (!taken.has(y * 60 + x)) cells.push({ x, y });
  }
  return cells;
}
export function localDay(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}
export function metrics(
  active: number,
  occupied: number,
  cash: string,
  qr: string,
) {
  return {
    active,
    occupied,
    percent: active ? Math.round((100 * occupied) / active) : null,
    cash,
    qr,
    total: String(BigInt(cash) + BigInt(qr)),
  };
}

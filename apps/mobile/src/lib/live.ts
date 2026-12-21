export function liveText({ free, total }: { free: number; total: number }) {
  return free === 0
    ? 'sin plazas libres ahora'
    : free + ' de ' + total + (free === 1 ? ' libre ahora' : ' libres ahora');
}

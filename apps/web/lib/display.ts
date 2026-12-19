const roles = new Map([
  ['owner', 'Propietario'],
  ['admin', 'Administrador'],
  ['operator', 'Operador'],
  ['cashier', 'Cajero'],
  ['auditor', 'Auditor'],
]);
export function roleLabel(key: string) {
  return roles.get(key) ?? 'Rol desconocido';
}
export function zoneLabel(timeZone: string) {
  try {
    const offset = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'shortOffset',
    })
      .formatToParts()
      .find((p) => p.type === 'timeZoneName')?.value;
    return [timeZone.split('/').pop()?.replaceAll('_', ' '), offset]
      .filter(Boolean)
      .join(', ');
  } catch {
    return timeZone;
  }
}

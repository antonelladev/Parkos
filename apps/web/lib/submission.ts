export function submission(
  previous: { value: string; key: string } | null,
  orgId: string | undefined,
  data: Record<string, FormDataEntryValue>,
) {
  const value = JSON.stringify([orgId, data]);
  return previous?.value === value
    ? previous
    : { value, key: crypto.randomUUID() };
}

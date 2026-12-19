export function destination(value: unknown) {
  if (
    typeof value !== 'string' ||
    !/^\/(?!\/)/.test(value) ||
    /[\\\p{Cc}]|%(?:2f|5c|25|0[\da-f]|1[\da-f]|7f)/iu.test(value)
  )
    return '/app';
  try {
    const url = new URL(value, 'https://parkos.invalid');
    if (
      url.pathname.startsWith('//') ||
      url.origin !== 'https://parkos.invalid'
    )
      return '/app';
    return url.pathname + url.search + url.hash;
  } catch {
    return '/app';
  }
}

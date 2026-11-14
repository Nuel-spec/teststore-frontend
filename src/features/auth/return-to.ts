export function safeReturnTo(value: string | null) {
  if (
    !value ||
    !/^\/(?!\/)/.test(value) ||
    Array.from(value).some(
      (character) => character.charCodeAt(0) <= 32 || character === '\\',
    )
  )
    return '/';
  const origin = 'https://teststore.invalid';
  const url = new URL(value, origin);
  if (url.origin !== origin) return '/';
  const path = url.pathname.toLowerCase().replace(/\/$/, '');
  if (
    [
      '/login',
      '/signup',
      '/forgot-password',
      '/reset-password',
      '/verify-email',
      '/request-verification',
    ].includes(path)
  )
    return '/';
  return url.pathname + url.search + url.hash;
}

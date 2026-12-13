import { APIError } from './server-ai';
export function isAdministrator(email: string | null, userId: string | null) {
  const allowed = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean);
  return !!userId && !!email && allowed.includes(email.trim().toLowerCase());
}
export function requireAdministrator(request: Request) {
  // These identity headers are supplied by Sites dispatch after ChatGPT sign-in.
  if (
    !isAdministrator(
      request.headers.get('oai-authenticated-user-email'),
      request.headers.get('oai-authenticated-user-id'),
    )
  )
    throw new APIError('Administrator access is required.', 403, 'admin');
}

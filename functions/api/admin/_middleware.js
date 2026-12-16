import { fail, sameOrigin } from '../../../lib/http.js';
import { isAdmin } from '../../../lib/auth.js';

const PUBLIC_PATHS = new Set(['/api/admin/login', '/api/admin/session']);

export async function onRequest({ request, env, next }) {
  if (request.method !== 'GET' && request.method !== 'HEAD' && !sameOrigin(request)) {
    return fail(403, '來源不符');
  }
  const path = new URL(request.url).pathname;
  if (PUBLIC_PATHS.has(path)) return next();
  if (!(await isAdmin(request, env))) return fail(401, '請先登入');
  return next();
}

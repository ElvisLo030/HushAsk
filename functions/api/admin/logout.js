import { json } from '../../../lib/http.js';
import { clearSessionCookie } from '../../../lib/auth.js';

export function onRequestPost({ request }) {
  return json({ ok: true }, 200, { 'set-cookie': clearSessionCookie(request) });
}

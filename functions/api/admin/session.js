import { json } from '../../../lib/http.js';
import { isAdmin, configError } from '../../../lib/auth.js';

export async function onRequestGet({ request, env }) {
  return json({ loggedIn: await isAdmin(request, env), configError: configError(env) });
}

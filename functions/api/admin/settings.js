import { fail, HttpError, json, readJson } from '../../../lib/http.js';
import { readSiteSettings, saveSiteSettings } from '../../../lib/site-settings.js';

const MAX_TITLE_LENGTH = 80;

export async function onRequestGet({ env }) {
  return json(await readSiteSettings(env));
}

export async function onRequestPut({ request, env }) {
  let data;
  try { data = await readJson(request); } catch (err) {
    if (err instanceof HttpError) return fail(err.status, err.message);
    throw err;
  }

  if (typeof data?.prompt !== 'string' || typeof data?.shareTitle !== 'string') {
    return fail(400, '請提供網頁標題與分享標題');
  }
  const prompt = data.prompt.trim();
  const shareTitle = data.shareTitle.trim();
  if ([...prompt].length > MAX_TITLE_LENGTH || [...shareTitle].length > MAX_TITLE_LENGTH) {
    return fail(400, `標題最多 ${MAX_TITLE_LENGTH} 字`);
  }

  return json(await saveSiteSettings(env, { prompt, shareTitle }));
}

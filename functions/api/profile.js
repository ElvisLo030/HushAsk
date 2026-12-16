import { json } from '../../lib/http.js';
import { readSiteSettings } from '../../lib/site-settings.js';
import { normalizeStyle } from '../../lib/styles.js';

export async function onRequestGet({ env }) {
  const { prompt, defaultPrompt } = await readSiteSettings(env);
  return json({
    ownerName: env.OWNER_NAME || '我',
    prompt: prompt || defaultPrompt,
    siteLabel: env.SITE_LABEL || '',
    defaultStyle: normalizeStyle(env.DEFAULT_STYLE) || 'xmas-red',
    // Turnstile 的 sitekey 本來就是公開的（會出現在網頁上），secret 只在伺服器端
    turnstileSiteKey: env.TURNSTILE_SITE_KEY || '',
  });
}

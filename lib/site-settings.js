const defaultPrompt = (env) => env.PROMPT || '匿名問我任何事吧';

export async function readSiteSettings(env) {
  const row = await env.DB.prepare('SELECT prompt, share_title FROM site_settings WHERE id = 1').first();
  return {
    prompt: row?.prompt ?? '',
    shareTitle: row?.share_title ?? '',
    defaultPrompt: defaultPrompt(env),
  };
}

export async function saveSiteSettings(env, { prompt, shareTitle }) {
  await env.DB.prepare(`
    INSERT INTO site_settings (id, prompt, share_title) VALUES (1, ?, ?)
    ON CONFLICT (id) DO UPDATE SET prompt = excluded.prompt, share_title = excluded.share_title
  `).bind(prompt, shareTitle).run();
  return { prompt, shareTitle, defaultPrompt: defaultPrompt(env) };
}

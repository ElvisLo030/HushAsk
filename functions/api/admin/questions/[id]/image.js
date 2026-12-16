import { json, fail } from '../../../../../lib/http.js';

const MAX_BYTES = 6 * 1024 * 1024;
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

// PUT：把瀏覽器產生的限動 PNG 存進 R2；GET：取回最近一次存的圖
export async function onRequestPut({ request, env, params }) {
  const row = await env.DB.prepare('SELECT id FROM questions WHERE id = ?').bind(params.id).first();
  if (!row) return fail(404, '找不到這題');
  if ((request.headers.get('content-type') || '') !== 'image/png') return fail(415, '只接受 PNG');
  const buf = await request.arrayBuffer();
  if (buf.byteLength > MAX_BYTES) return fail(413, '圖片太大');
  const head = new Uint8Array(buf.slice(0, 8));
  if (!PNG_MAGIC.every((b, i) => head[i] === b)) return fail(400, '不是有效的 PNG');

  const key = `stories/${row.id}/${Date.now()}.png`;
  await env.STORIES.put(key, buf, { httpMetadata: { contentType: 'image/png' } });
  await env.DB.prepare('UPDATE questions SET image_key = ?, updated_at = ? WHERE id = ?')
    .bind(key, new Date().toISOString(), row.id).run();
  return json({ ok: true, key, bytes: buf.byteLength });
}

export async function onRequestGet({ env, params }) {
  const row = await env.DB.prepare('SELECT image_key FROM questions WHERE id = ?').bind(params.id).first();
  if (!row || !row.image_key) return fail(404, '這題還沒有存過圖片');
  const obj = await env.STORIES.get(row.image_key);
  if (!obj) return fail(404, '圖片不見了');
  return new Response(obj.body, {
    headers: {
      'content-type': 'image/png',
      'cache-control': 'private, no-store',
      'content-disposition': `attachment; filename="story-${params.id}.png"`,
    },
  });
}

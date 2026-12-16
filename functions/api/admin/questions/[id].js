import { json, fail, readJson, HttpError, cleanText } from '../../../../lib/http.js';

// PATCH /api/admin/questions/:id  { action: 'answer'|'unanswer'|'archive'|'restore', answer? }
// 沒有真刪除：封存只是把 status 改成 archived，隨時可以還原。
export async function onRequestPatch({ request, env, params }) {
  let data;
  try { data = await readJson(request, 4096); } catch (e) {
    if (e instanceof HttpError) return fail(e.status, e.message);
    throw e;
  }
  const row = await env.DB.prepare('SELECT * FROM questions WHERE id = ?').bind(params.id).first();
  if (!row) return fail(404, '找不到這題');

  const now = new Date().toISOString();
  let sql, args;
  switch (data.action) {
    case 'answer': {
      const answer = data.answer === undefined ? row.answer : cleanText(data.answer) || null;
      if (answer && [...answer].length > 500) return fail(400, '回覆最多 500 字');
      sql = "UPDATE questions SET status = 'answered', answer = ?, updated_at = ? WHERE id = ?";
      args = [answer, now, row.id];
      break;
    }
    case 'unanswer':
      sql = "UPDATE questions SET status = 'new', updated_at = ? WHERE id = ?";
      args = [now, row.id];
      break;
    case 'archive':
      sql = "UPDATE questions SET status = 'archived', archived_at = ?, updated_at = ? WHERE id = ?";
      args = [now, now, row.id];
      break;
    case 'restore': {
      const back = row.answer ? 'answered' : 'new';
      sql = 'UPDATE questions SET status = ?, archived_at = NULL, updated_at = ? WHERE id = ?';
      args = [back, now, row.id];
      break;
    }
    default:
      return fail(400, '不支援的動作');
  }
  await env.DB.prepare(sql).bind(...args).run();
  const updated = await env.DB.prepare('SELECT * FROM questions WHERE id = ?').bind(row.id).first();
  return json({ ok: true, item: updated });
}

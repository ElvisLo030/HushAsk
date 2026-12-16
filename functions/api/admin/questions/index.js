import { json, fail } from '../../../../lib/http.js';
import { SOURCE_KEYS } from '../../../../lib/sources.js';

const STATUSES = ['new', 'answered', 'archived', 'active', 'all'];
const PAGE = 30;

// GET /api/admin/questions?source=ig&status=new&before=<created_at>|<id>
export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const source = url.searchParams.get('source') || 'all';
  const status = url.searchParams.get('status') || 'active';
  if (source !== 'all' && !SOURCE_KEYS.includes(source)) return fail(400, '來源參數錯誤');
  if (!STATUSES.includes(status)) return fail(400, '狀態參數錯誤');

  const where = [];
  const args = [];
  if (source !== 'all') { where.push('source = ?'); args.push(source); }
  if (status === 'active') where.push("status != 'archived'");
  else if (status !== 'all') { where.push('status = ?'); args.push(status); }

  const before = url.searchParams.get('before');
  if (before && before.includes('|')) {
    const [t, id] = before.split('|');
    where.push('(created_at < ? OR (created_at = ? AND id < ?))');
    args.push(t, t, id);
  }

  const sql = `SELECT id, body, source, source_raw, source_via, style, status, answer, image_key, created_at, updated_at, archived_at
    FROM questions ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY created_at DESC, id DESC LIMIT ${PAGE + 1}`;
  const { results } = await env.DB.prepare(sql).bind(...args).all();
  const hasMore = results.length > PAGE;
  const items = results.slice(0, PAGE);
  const last = items[items.length - 1];
  return json({ ok: true, items, next: hasMore && last ? `${last.created_at}|${last.id}` : null });
}

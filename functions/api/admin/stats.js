import { json } from '../../../lib/http.js';
import { SOURCES, SOURCE_KEYS } from '../../../lib/sources.js';

// 各來源題數（全部 / 未處理 / 已回覆 / 封存）
export async function onRequestGet({ env }) {
  const { results } = await env.DB.prepare(
    "SELECT source, status, COUNT(*) AS n, SUM(source_via IN ('referrer','app')) AS guessed FROM questions GROUP BY source, status"
  ).all();
  const stats = {};
  for (const key of SOURCE_KEYS) {
    stats[key] = { label: SOURCES[key].label, total: 0, new: 0, answered: 0, archived: 0, guessed: 0 };
  }
  for (const r of results) {
    stats[r.source][r.status] += r.n;
    stats[r.source].total += r.n;
    stats[r.source].guessed += r.guessed || 0; // 沒帶 ?src=、靠跳轉來源推測的題數
  }
  const { results: others } = await env.DB.prepare(
    "SELECT source_raw AS raw, COUNT(*) AS n FROM questions WHERE source = 'other' GROUP BY source_raw ORDER BY n DESC LIMIT 10"
  ).all();
  return json({ ok: true, sources: stats, order: SOURCE_KEYS, otherValues: others });
}

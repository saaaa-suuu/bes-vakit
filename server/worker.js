// The sync server (Cloudflare Worker + D1 database). It keeps one locked text per pairing code and cannot read it:
// the app encrypts the records before sending them, and the code itself never comes here.
//   GET  /<id>?rev=5  -> 200 {rev, body}, 204 when 5 is still the newest, 404 when there is nothing
//   POST /<id> {rev, body} -> 200 {rev}; 409 {rev, body} when another device was first
const MAX = 400000, DAY = 864e5;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' };
const reply = (status, data) => new Response(data ? JSON.stringify(data) : null, { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

export default {
  async fetch(request, env) {
    const url = new URL(request.url), id = url.pathname.slice(1);
    if (!/^[0-9a-f]{64}$/.test(id)) return reply(404);
    if (env.LIMIT && !(await env.LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') || '' })).success) return reply(429);
    const find = () => env.DB.prepare('SELECT rev, body FROM records WHERE id = ?').bind(id).first();

    if (request.method === 'GET') {
      const row = await find();
      return !row ? reply(404) : String(row.rev) === url.searchParams.get('rev') ? reply(204) : reply(200, row);
    }
    if (request.method !== 'POST') return reply(405);
    if (Number(request.headers.get('Content-Length')) > MAX) return reply(413);
    const text = await request.text();
    if (text.length > MAX) return reply(413);
    let rev, body;
    try { ({ rev, body } = JSON.parse(text)); } catch { return reply(400); }
    if (!Number.isInteger(rev) || rev < 0 || typeof body !== 'string' || !/^1\.[A-Za-z0-9+/=]+$/.test(body)) return reply(400);

    // Only saved when nobody else saved since this device last looked
    const saved = rev === 0
      ? await env.DB.prepare('INSERT INTO records (id, rev, body, used) VALUES (?, 1, ?, ?) ON CONFLICT DO NOTHING').bind(id, body, Date.now()).run()
      : await env.DB.prepare('UPDATE records SET rev = rev + 1, body = ?, used = ? WHERE id = ? AND rev = ?').bind(body, Date.now(), id, rev).run();
    return saved.meta.changes ? reply(200, { rev: rev + 1 }) : reply(409, (await find()) || { rev: 0, body: null });
  },
  // Once a day: forget what nobody has changed for more than a year. The devices keep their own records.
  async scheduled(event, env) {
    await env.DB.prepare('DELETE FROM records WHERE used < ?').bind(Date.now() - 400 * DAY).run();
  },
};

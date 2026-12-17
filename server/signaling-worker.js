// Optional Track B WebRTC SDP signaling relay for Cloudflare Workers / Deno Deploy (NOT bundled into index.html).
// Deploy as a Cloudflare Worker, then paste its https://...workers.dev URL into Settings -> Signaling URL.
const rooms = new Map();
const TTL_MS = 10 * 60 * 1000;
const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

function purgeExpired(now) {
  for (const [code, room] of rooms) {
    if (now - room.updated > TTL_MS) rooms.delete(code);
  }
}

function genCode() {
  for (let t = 0; t < 16; t++) {
    let c = '';
    for (let i = 0; i < 6; i++) c += CHARS[Math.floor(Math.random() * CHARS.length)];
    if (!rooms.has(c)) return c;
  }
  return Date.now().toString(36).slice(-6).toUpperCase();
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const now = Date.now();
    purgeExpired(now);
    const url = new URL(request.url);
    const parts = url.pathname.replace(/^\/+|\/+$/g, '').split('/');

    if (request.method === 'POST' && parts[0] === 'room' && parts.length === 1) {
      const code = genCode();
      rooms.set(code, { updated: now, joins: [], answers: new Map() });
      return json({ code });
    }

    if (parts[0] === 'room' && parts[1]) {
      const code = parts[1].toUpperCase();
      const room = rooms.get(code);
      if (!room) return json({ error: 'room_not_found' }, 404);
      room.updated = now;

      if (request.method === 'DELETE' && parts.length === 2) {
        rooms.delete(code);
        return json({ ok: true });
      }
      if (request.method === 'POST' && parts[2] === 'join') {
        const body = await request.json().catch(() => null);
        if (!body?.guestId || !body?.offer || room.joins.length >= 8) return json({ error: 'bad_join' }, 400);
        room.joins.push({ guestId: String(body.guestId).slice(0, 40), offer: String(body.offer) });
        return json({ ok: true });
      }
      if (request.method === 'GET' && parts[2] === 'joins') {
        const joins = room.joins.splice(0, room.joins.length);
        return json({ joins });
      }
      if (request.method === 'POST' && parts[2] === 'answer' && parts[3]) {
        const body = await request.json().catch(() => null);
        if (!body?.answer) return json({ error: 'missing_answer' }, 400);
        room.answers.set(parts[3], String(body.answer));
        return json({ ok: true });
      }
      if (request.method === 'GET' && parts[2] === 'answer' && parts[3]) {
        const ans = room.answers.get(parts[3]);
        if (!ans) return new Response(null, { status: 204, headers: cors });
        room.answers.delete(msgId(parts[3]));
        return json({ answer: ans });
      }
    }
    return json({ error: 'not_found' }, 404);
  },
};

function msgId(v) { return String(v); }

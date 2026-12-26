// Optional Track B WebRTC SDP signaling relay for Cloudflare Workers / Deno Deploy (NOT bundled into index.html).
const rooms = new Map();
const TTL_MS = 10 * 60 * 1000, MAX_ROOMS = 200, MAX_SDP = 32768;
const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Host-Token',
};
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

function purgeExpired(now) {
  for (const [code, room] of rooms) if (now - room.updated > TTL_MS) rooms.delete(code);
}
function genCode() {
  for (let t = 0; t < 16; t++) {
    let c = '';
    for (let i = 0; i < 6; i++) c += CHARS[Math.floor(Math.random() * CHARS.length)];
    if (!rooms.has(c)) return c;
  }
  return Date.now().toString(36).slice(-6).toUpperCase();
}
function genToken() {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const now = Date.now();
    purgeExpired(now);
    const parts = new URL(request.url).pathname.replace(/^\/+|\/+$/g, '').split('/');
    if (request.method === 'POST' && parts[0] === 'room' && parts.length === 1) {
      if (rooms.size >= MAX_ROOMS) return json({ error: 'too_many_rooms' }, 503);
      const code = genCode(), hostToken = genToken();
      rooms.set(code, { updated: now, hostToken, joins: [], answers: new Map() });
      return json({ code, hostToken });
    }
    if (parts[0] === 'room' && parts[1]) {
      const code = parts[1].toUpperCase(), room = rooms.get(code);
      if (!room) return json({ error: 'room_not_found' }, 404);
      const auth = request.headers.get('X-Host-Token') === room.hostToken;
      if (request.method === 'DELETE' && parts.length === 2) {
        if (!auth) return json({ error: 'unauthorized' }, 401);
        rooms.delete(code);
        return json({ ok: true });
      }
      if (request.method === 'POST' && parts[2] === 'join') {
        const body = await request.json().catch(() => null);
        const offer = typeof body?.offer === 'string' ? body.offer : '';
        if (!body?.guestId || !offer || offer.length > MAX_SDP || room.joins.length >= 8) return json({ error: 'bad_join' }, 400);
        room.updated = now;
        room.joins.push({ guestId: String(body.guestId).slice(0, 40), offer });
        return json({ ok: true });
      }
      if (request.method === 'GET' && parts[2] === 'joins') {
        if (!auth) return json({ error: 'unauthorized' }, 401);
        room.updated = now;
        return json({ joins: room.joins.splice(0, room.joins.length) });
      }
      if (request.method === 'POST' && parts[2] === 'answer' && parts[3]) {
        if (!auth) return json({ error: 'unauthorized' }, 401);
        const body = await request.json().catch(() => null);
        const answer = typeof body?.answer === 'string' ? body.answer : '';
        if (!answer || answer.length > MAX_SDP) return json({ error: 'bad_answer' }, 400);
        room.updated = now;
        room.answers.set(String(parts[3]).slice(0, 40), answer);
        return json({ ok: true });
      }
      if (request.method === 'GET' && parts[2] === 'answer' && parts[3]) {
        const id = String(parts[3]).slice(0, 40), ans = room.answers.get(id);
        if (!ans) return new Response(null, { status: 204, headers: cors });
        room.answers.delete(id);
        return json({ answer: ans });
      }
    }
    return json({ error: 'not_found' }, 404);
  },
};

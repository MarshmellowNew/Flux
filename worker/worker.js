// Общий плейлист на Cloudflare Workers. Нужны: KV-привязка PLAYLIST, секрет SECRET, переменная ORIGIN.
export default {
  async fetch(req, env) {
    const headers = {
      'Access-Control-Allow-Origin': env.ORIGIN || '*',
      'Access-Control-Allow-Headers': 'Content-Type, X-Secret',
      'Access-Control-Allow-Methods': 'GET, POST',
      'Content-Type': 'application/json',
    };
    const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers });
    if (req.method === 'OPTIONS') return new Response(null, { headers });
    const data = (await env.PLAYLIST.get('list', 'json')) || { tracks: [], updatedAt: 0 };
    if (req.method === 'GET') return reply(data);
    if (req.method !== 'POST') return reply({ error: 'method' }, 405);
    if (!env.SECRET || req.headers.get('X-Secret') !== env.SECRET) return reply({ error: 'forbidden' }, 403);
    const raw = await req.text();
    if (raw.length > 2000) return reply({ error: 'too large' }, 413);
    let b; try { b = JSON.parse(raw); } catch { return reply({ error: 'json' }, 400); }
    const s = v => String(v ?? '').slice(0, 300);
    const t = { title: s(b.title), artist: s(b.artist), album: s(b.album), coverUrl: /^https:\/\//.test(b.coverUrl) ? s(b.coverUrl) : '', duration: Number(b.duration) || 0 };
    if (!t.title || !t.artist) return reply({ error: 'empty' }, 400);
    data.tracks = [t, ...data.tracks.filter(x => x.title !== t.title || x.artist !== t.artist)].slice(0, 500);
    data.updatedAt = Date.now();
    await env.PLAYLIST.put('list', JSON.stringify(data)); // last write wins
    return reply(data);
  },
};

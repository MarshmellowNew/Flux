// Все внешние сервисы. CORS-прокси не нужен: iTunes и Deezer отвечают по JSONP.
// + JioSaavn (полные треки до 320kbps) и Piped/YouTube Music (полные треки)
export const cfg = { 
  audiusKey: '', 
  lastfmKey: '', 
  ytKey: '', 
  corsKey: '', 
  navUrl: '', 
  navUser: '', 
  navPass: '', 
  sharedUrl: '', 
  sharedSecret: '',
  scClientId: '' // SoundCloud client_id — вводится в настройках
};
export const slug = (a, t) => `${a}-${t}`.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
const norm = s => (s || '').toLowerCase().replace(/(.?)|[.?]|feat..*$/g, '').replace(/[^\p{L}\p{N}]+/gu, '');
import { nameScore } from './rank.js';

async function json(url, opts) {
  const r = await fetch(url, { signal: AbortSignal.timeout(9000), ...opts });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

let n = 0;
function jsonp(url, ms = 9000) {
  return new Promise((res, rej) => {
    const name = `__flux${Date.now()}_${n++}`, s = document.createElement('script');
    const done = () => { clearTimeout(timer); s.remove(); delete window[name]; };
    const timer = setTimeout(() => { done(); window[name] = () => {}; rej(new Error('timeout')); }, ms);
    window[name] = d => { done(); res(d); };
    s.onerror = () => { done(); rej(new Error('network')); };
    s.src = `${url}${url.includes('?') ? '&' : '?'}callback=${name}`;
    document.head.append(s);
  });
}

const q = encodeURIComponent;
const bigCover = url => {
  if (!url) return '';
  if (url.includes('mzstatic.com')) return url.replace(/\d+x\d+bb\.(png|jpg)/, '600x600bb.$1');
  if (url.includes('dzcdn.net')) return url.replace(/\d+x\d+-/, '600x600-');
  return url;
};
const make = o => ({ album: '', genre: '', duration: 0, coverUrl: '', ...o, id: slug(o.artist, o.title) });

// каталог Apple: на части iPhone и сетей он не отвечает, поэтому всегда есть запасной путь через Deezer
let appleDownUntil = 0;
async function apple(path) {
  if (Date.now() < appleDownUntil) throw new Error('apple down');
  const url = `https://itunes.apple.com/${path}`;
  try { return await jsonp(url, 4500); } catch {}
  if (cfg.corsKey) try { return await json(corsUrl(url)); } catch {}
  appleDownUntil = Date.now() + 6e5;
  throw new Error('apple down');
}

// названия по-русски, как в российском каталоге
export async function itunes(term, extra = '') {
  try {
    const d = await apple(`search?term=${q(term)}&country=ru&media=music&entity=song&limit=25${extra}`);
    const list = d.results.map(r => make({
      title: r.trackName, artist: r.artistName, album: r.collectionName, genre: r.primaryGenreName,
      coverUrl: bigCover(r.artworkUrl100), duration: Math.round(r.trackTimeMillis / 1000),
      source: 'preview', audioUrl: r.previewUrl,
    }));
    if (list.length) return list;
  } catch {}
  if (extra.includes('artistTerm')) {
    const a = await sameArtist(term);
    if (a) return artistTop(a.id, 50);
  }
  return deezerSearch(term, 40);
}

async function sameArtist(name) {
  return (await findArtists(name)).find(a => nameScore(name, a.name) === 100);
}

// альбомы и синглы артиста, свежие первыми
export async function itunesAlbums(name) {
  try {
    const d = await apple(`search?term=${q(name)}&country=ru&media=music&entity=album&attribute=artistTerm&limit=60`);
    const list = d.results.map(r => ({
      id: r.collectionId, artist: r.artistName, date: r.releaseDate || '', count: r.trackCount || 0,
      title: String(r.collectionName).replace(/ - (Single|EP)$/i, ''),
      kind: / - Single$/i.test(r.collectionName) || r.trackCount < 3 ? 'сингл' : / - EP$/i.test(r.collectionName) ? 'мини-альбом' : 'альбом',
      cover: bigCover(r.artworkUrl100),
    }));
    if (list.length) return list.sort((a, b) => b.date.localeCompare(a.date));
  } catch {}
  const a = await sameArtist(name);
  if (!a) return [];
  return ((await deezer(`/artist/${a.id}/albums?limit=100`)).data || []).map(r => ({
    id: r.id, dz: true, artist: name, date: r.release_date || '', title: r.title, cover: r.cover_big || '',
    kind: r.record_type === 'single' ? 'сингл' : r.record_type === 'ep' ? 'мини-альбом' : 'альбом',
  })).sort((x, y) => y.date.localeCompare(x.date));
}

export async function albumTracks(album) {
  if (album.dz) return ((await deezer(`/album/${+album.id}/tracks?limit=100`)).data || [])
    .map(r => dz({ ...r, album: { title: album.title, cover_big: album.cover } }));
  const d = await apple(`lookup?id=${+album.id}&country=ru&entity=song&limit=100`);
  return d.results.filter(r => r.wrapperType === 'track').map(r => make({
    title: r.trackName, artist: r.artistName, album: r.collectionName, genre: r.primaryGenreName,
    coverUrl: bigCover(r.artworkUrl100), duration: Math.round(r.trackTimeMillis / 1000),
    source: 'preview', audioUrl: r.previewUrl,
  })).filter(t => t.audioUrl);
}

export const corsUrl = url => `https://corsproxy.io/?key=${q(cfg.corsKey)}&url=${q(url)}`;

// с ключом corsproxy Deezer идёт через прокси, без ключа или при отказе — напрямую по JSONP
async function deezer(path) {
  const url = `https://api.deezer.com${path}`;
  if (cfg.corsKey) try {
    const d = await json(corsUrl(url));
    if (!d.error) return d;
  } catch {}
  return jsonp(`${url}${url.includes('?') ? '&' : '?'}output=jsonp`);
}

const dz = r => make({
  title: r.title, artist: r.artist.name, album: r.album?.title, coverUrl: r.album?.cover_big || '',
  duration: r.duration, source: 'preview', audioUrl: r.preview, deezerId: r.id,
});

export const deezerSearch = async (s, limit = 10) => ((await deezer(`/search?q=${q(s)}&limit=${limit}`)).data || []).map(dz);
export const deezerChart = async () => (await deezer('/chart/0/tracks?limit=25')).data.map(dz);

// артисты: поиск, похожие и их популярные треки
const low = s => String(s).toLowerCase().replace(/ё/g, 'е').trim();
export async function findArtists(name) {
  const d = (await deezer(`/search/artist?q=${q(name)}&limit=12`)).data || [];
  return d.map(a => ({ id: a.id, name: a.name, picture: a.picture_medium || '', fans: a.nb_fan || 0 }))
    .sort((a, b) => (low(b.name) === low(name)) - (low(a.name) === low(name)) || b.fans - a.fans);
}
export const relatedArtists = async id => ((await deezer(`/artist/${id}/related?limit=12`)).data || []).map(a => ({ id: a.id, name: a.name, picture: a.picture_medium || '' }));
export const artistTop = async (id, limit = 25) => ((await deezer(`/artist/${id}/top?limit=${limit}`)).data || []).map(dz);

// популярные треки артиста; кэш на сутки, потому что у iTunes жёсткий лимит запросов
const topCache = new Map();
export async function artistSongs(name) {
  const hit = topCache.get(name);
  if (hit && Date.now() - hit.at < 864e5) return hit.list;
  const all = await itunes(name, '&attribute=artistTerm');
  const own = all.filter(t => low(t.artist).includes(low(name)));
  const list = own.length ? own : all; // имя латиницей, а в каталоге кириллицей
  topCache.set(name, { at: Date.now(), list });
  return list;
}

export async function chart() {
  try {
    const d = await json('https://itunes.apple.com/ru/rss/topsongs/limit=25/json');
    const list = d.feed.entry.map(e => make({
      title: e['im:name'].label, artist: e['im:artist'].label, album: e['im:collection']?.['im:name']?.label || '',
      coverUrl: bigCover(e['im:image']?.at(-1)?.label || ''), source: 'preview',
      audioUrl: [e.link].flat().find(l => l.attributes.rel === 'enclosure')?.attributes.href,
    })).filter(t => t.audioUrl);
    if (list.length) return list;
  } catch {}
  return deezerChart();
}

// ссылки превью Deezer живут недолго — обновляем перед игрой
export async function deezerPreview(id) { return (await deezer(`/track/${id}`)).preview; }

const AUDIUS = 'https://api.audius.co/v1';
const akey = () => `app_name=Flux${cfg.audiusKey ? `&api_key=${q(cfg.audiusKey)}` : ''}`;
const au = r => make({
  title: r.title, artist: r.user.name, genre: r.genre, mood: r.mood, duration: r.duration,
  coverUrl: r.artwork?.['480x480'] || '', source: 'audius', audiusId: r.id,
  audioUrl: `${AUDIUS}/tracks/${r.id}/stream?${akey()}`,
});
const auList = async path => (await json(`${AUDIUS}${path}${path.includes('?') ? '&' : '?'}${akey()}`)).data
  .filter(r => r.is_streamable !== false && !r.is_stream_gated).map(au);
export const audiusSearch = term => auList(`/tracks/search?query=${q(term)}`);
export const audiusTrending = genre => auList(`/tracks/trending?limit=25${genre ? `&genre=${q(genre)}` : ''}`);

// ========== SoundCloud API (полные треки) ==========
const SC = 'https://api-v2.soundcloud.com';

const sc = r => make({
  title: r.title,
  artist: r.user?.username || 'Неизвестный исполнитель',
  album: '',
  genre: r.genre || '',
  duration: Math.round(r.duration / 1000),
  coverUrl: r.artwork_url?.replace('-large', '-t500x500') || '',
  source: 'soundcloud',
  soundcloudId: r.id,
  audioUrl: `${SC}/tracks/${r.id}/stream?client_id=${cfg.scClientId}`,
});

export async function soundcloudSearch(term) {
  if (!cfg.scClientId) {
    console.warn('[SoundCloud] Нет client_id — пропуск');
    return [];
  }
  try {
    const url = `${SC}/search?q=${q(term)}&client_id=${cfg.scClientId}&limit=20`;
    const d = await json(url);
    return (d.collection || [])
      .filter(r => r.streamable && r.policy !== 'BLOCK' && r.duration > 30000)
      .map(sc);
  } catch (e) {
    console.warn('SoundCloud failed:', e);
    return [];
  }
}

// ========== JioSaavn API (полные треки до 320kbps, без CORS) ==========
const SAAVN_INSTANCES = [
  'https://saavn.dev/api',
  'https://saavn.me/api',
];

const saavn = r => {
  // Формат ответа мог измениться — пробуем разные поля
  const title = r.name || r.title || '';
  const artists = r.artists?.primary?.[0]?.name 
    || r.primaryArtists 
    || r.singers 
    || 'Неизвестный исполнитель';
  const image = r.image?.[2]?.url || r.image?.[1]?.url || r.image?.[0]?.url || '';
  // downloadUrl может быть массивом объектов {quality, url} или просто массивом URL
  const urls = r.downloadUrl || [];
  const audioUrl = Array.isArray(urls) 
    ? (urls[4]?.url || urls[3]?.url || urls[2]?.url || urls[1]?.url || urls[0]?.url || '')
    : (typeof urls === 'string' ? urls : '');
  
  return make({
    title,
    artist: artists,
    album: r.album?.name || '',
    genre: '',
    duration: r.duration || 0,
    coverUrl: image,
    source: 'saavn',
    saavnId: r.id,
    audioUrl,
  });
};

// Saavn через corsproxy
export async function saavnSearch(term) {
  const targetUrl = `https://saavn.dev/api/search/songs?query=${q(term)}&limit=15`;
  
  // Если есть ключ corsproxy — через прокси
  if (cfg.corsKey) {
    try {
      const url = corsUrl(targetUrl);
      const d = await json(url, { signal: AbortSignal.timeout(7000) });
      const results = d.data?.results || d.data || [];
      return results.map(saavn).filter(t => t.audioUrl);
    } catch (e) {
      console.warn('Saavn via proxy failed:', e);
    }
  }
  
  // Пробуем прямой запрос
  try {
    const d = await json(targetUrl, { signal: AbortSignal.timeout(7000) });
    const results = d.data?.results || d.data || [];
    return results.map(saavn).filter(t => t.audioUrl);
  } catch (e) {
    console.warn('Saavn direct failed:', e);
  }
  
  return [];
}

// ========== Invidious API (YouTube, полные треки) ==========
const INVIDIOUS_INSTANCES = [
  'https://vid.puffyan.us',
  'https://invidious.snopyta.org',
  'https://yewtu.be',
  'https://inv.riverside.rocks',
];

async function invidiousFetch(path) {
  for (const base of INVIDIOUS_INSTANCES) {
    try {
      const url = cfg.corsKey ? corsUrl(`${base}${path}`) : `${base}${path}`;
      const r = await fetch(url, { signal: AbortSignal.timeout(7000) });
      if (r.ok) return await r.json();
    } catch {}
  }
  throw new Error('invidious down');
}

export async function invidiousSearch(term) {
  try {
    const d = await invidiousFetch(`/api/v1/search?q=${q(term)}&type=video`);
    return (d || []).filter(r => r.type === 'video' && r.lengthSeconds < 600).map(r => ({
      title: r.title,
      artist: r.author,
      duration: r.lengthSeconds,
      coverUrl: r.videoThumbnails?.[0]?.url || '',
      source: 'invidious',
      invidiousVideoId: r.videoId,
      audioUrl: '', // заполнится после invidiousAudio
    }));
  } catch { return []; }
}

export async function invidiousAudio(videoId) {
  try {
    const d = await invidiousFetch(`/api/v1/videos/${videoId}`);
    const streams = d.adaptiveFormats?.filter(f => f.type?.includes('audio')) || [];
    const best = streams.find(s => s.bitrate > 120000) || streams[0];
    return best?.url || null;
  } catch { return null; }
}

// ========== Поиск полных версий: Saavn → Invidious → Audius ==========
// полная версия трека из каталога: только точное совпадение, чтобы не подсунуть чужой кавер
export async function findFull(t) {
  const query = `${t.artist} ${t.title}`;
  const norm = s => (s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, '');

  // 1. SoundCloud — много русской музыки, полные треки
  console.log(`[findFull] Ищу SoundCloud: "${query}"`);
  try {
    const list = await soundcloudSearch(query);
    console.log(`[findFull] SoundCloud: найдено ${list.length} треков`);
    if (list.length) {
      const hit = list.find(x => norm(x.title) === norm(t.title) && norm(x.artist) === norm(t.artist));
      if (hit) { console.log('[findFull] SoundCloud: точное совпадение ✓'); return hit; }
      const close = list.find(x => norm(x.title).includes(norm(t.title)) || norm(t.title).includes(norm(x.title)));
      if (close) { console.log('[findFull] SoundCloud: близкое совпадение'); return close; }
    }
  } catch (e) {
    console.warn('[findFull] SoundCloud ошибка:', e);
  }

  // 2. JioSaavn
  console.log(`[findFull] Ищу Saavn: "${query}"`);
  try {
    const list = await saavnSearch(query);
    console.log(`[findFull] Saavn: найдено ${list.length} треков`);
    if (list.length) {
      const hit = list.find(x => norm(x.title) === norm(t.title) && norm(x.artist) === norm(t.artist));
      if (hit && hit.audioUrl) { console.log('[findFull] Saavn: точное совпадение ✓'); return hit; }
      const close = list.find(x => norm(x.title).includes(norm(t.title)) || norm(t.title).includes(norm(x.title)));
      if (close && close.audioUrl) { console.log('[findFull] Saavn: близкое совпадение'); return close; }
    }
  } catch (e) {
    console.warn('[findFull] Saavn ошибка:', e);
  }

  // 3. Invidious (YouTube)
  console.log(`[findFull] Ищу Invidious: "${query}"`);
  try {
    const list = await invidiousSearch(query);
    console.log(`[findFull] Invidious: найдено ${list.length} треков`);
    if (list.length) {
      const hit = list.find(x => norm(x.title) === norm(t.title) && norm(x.artist) === norm(t.artist));
      if (hit) {
        const url = await invidiousAudio(hit.invidiousVideoId);
        if (url) { console.log('[findFull] Invidious: точное совпадение ✓'); return { ...hit, audioUrl: url, duration: hit.duration || t.duration }; }
      }
      const close = list.find(x => norm(x.title).includes(norm(t.title)));
      if (close) {
        const url = await invidiousAudio(close.invidiousVideoId);
        if (url) { console.log('[findFull] Invidious: близкое совпадение'); return { ...close, audioUrl: url, duration: close.duration || t.duration }; }
      }
      console.log('[findFull] Invidious: нет совпадений');
    } else {
      console.log('[findFull] Invidious: пусто');
    }
  } catch (e) {
    console.warn('[findFull] Invidious ошибка:', e);
  }

  // 4. Audius
  console.log(`[findFull] Ищу Audius: "${query}"`);
  try {
    const list = await audiusSearch(query);
    console.log(`[findFull] Audius: найдено ${list.length} треков`);
    if (list.length) {
      const hit = list.find(x => norm(x.title) === norm(t.title) && norm(x.artist) === norm(t.artist));
      if (hit) { console.log('[findFull] Audius: точное совпадение ✓'); return hit; }
    }
  } catch (e) {
    console.warn('[findFull] Audius ошибка:', e);
  }

  console.log('[findFull] Ничего не найдено');
  return null;
}

export function parseLRC(text) {
  const out = [];
  for (const line of text.split('\n')) {
    const tags = [...line.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    const body = line.replace(/\[.*?\]/g, '').trim();
    for (const m of tags) out.push({ time: +m[1] * 60 + +m[2], text: body || '♪' });
  }
  return out.sort((a, b) => a.time - b.time);
}

export async function lyrics(t) {
  // 1. LRCLIB (синхронизированные тексты)
  try {
    const list = await json(`https://lrclib.net/api/search?artist_name=${q(t.artist)}&track_name=${q(t.title)}`);
    const close = x => !t.duration || Math.abs(x.duration - t.duration) < 4;
    const best = list.find(x => x.syncedLyrics && close(x)) || list.find(x => x.plainLyrics);
    if (best) {
      if (best.syncedLyrics && close(best)) return { synced: parseLRC(best.syncedLyrics) };
      return { plain: best.plainLyrics };
    }
  } catch {}

  // 2. Musixmatch (неофициальный API, без CORS)
  try {
    const searchUrl = `https://apic-desktop.musixmatch.com/ws/1.1/macros.search?q_artist=${q(t.artist)}&q_track=${q(t.title)}&format=json`;
    const d = await json(searchUrl);
    const trackId = d?.message?.body?.macro_calls?.['track.search']?.message?.body?.track_list?.[0]?.track?.track_id;
    if (trackId) {
      const lyricsUrl = `https://apic-desktop.musixmatch.com/ws/1.1/track.lyrics.get?track_id=${trackId}&format=json`;
      const l = await json(lyricsUrl);
      const text = l?.message?.body?.lyrics?.lyrics_body;
      if (text) return { plain: text.replace(/\n\*\*\*\*\*\*/g, '') };
    }
  } catch {}

  // 3. Lyrics.ovh (простой API, часто падает)
  try {
    const d = await json(`https://api.lyrics.ovh/v1/${q(t.artist)}/${q(t.title)}`);
    if (d.lyrics) return { plain: d.lyrics };
  } catch {}

  return null;
}

export async function similar(t, limit = 10) {
  if (!cfg.lastfmKey) return [];
  const d = await json(`https://ws.audioscrobbler.com/2.0/?method=track.getSimilar&artist=${q(t.artist)}&track=${q(t.title)}&autocorrect=1&limit=${limit}&api_key=${q(cfg.lastfmKey)}&format=json`);
  return (d.similartracks?.track || []).map(x => ({ artist: x.artist.name, title: x.name }));
}

export const parseYouTube = s => String(s || '').match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/)([\w-]{11})/)?.[1] || null;
export async function youtubeId(t) {
  // без ключа: ссылка на клип из открытой базы TheAudioDB (есть не для всех песен)
  if (!cfg.ytKey) {
    const d = await json(`https://www.theaudiodb.com/api/v1/json/123/searchtrack.php?s=${q(t.artist)}&t=${q(t.title)}`);
    return parseYouTube(d.track?.[0]?.strMusicVid);
  }
  const d = await json(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=1&q=${q(`${t.artist} ${t.title}`)}&key=${q(cfg.ytKey)}`);
  return d.items[0]?.id.videoId || null;
}

export const shared = {
  list: async () => (await json(cfg.sharedUrl)).tracks || [],
  add: async t => json(cfg.sharedUrl, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Secret': cfg.sharedSecret },
    body: JSON.stringify({ title: t.title, artist: t.artist, album: t.album, coverUrl: t.coverUrl, duration: t.duration }),
  }),
};
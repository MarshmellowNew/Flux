// Ваш сервер Navidrome (протокол Subsonic)
import { md5 } from './md5.js';
import { cfg, slug } from './api.js';

export const enabled = () => /^https?:\/\//.test(cfg.navUrl) && !!cfg.navUser && !!cfg.navPass;
let cached = {};
function auth() {
  const key = `${cfg.navUser}\n${cfg.navPass}`;
  if (cached.key !== key) {
    const salt = crypto.randomUUID().slice(0, 12);
    cached = { key, q: `u=${encodeURIComponent(cfg.navUser)}&t=${md5(cfg.navPass + salt)}&s=${salt}&v=1.16.1&c=Flux&f=json` };
  }
  return cached.q;
}
export const url = (method, params = {}) => `${cfg.navUrl.replace(/\/+$/, '')}/rest/${method}?${auth()}&${new URLSearchParams(params)}`;
async function call(method, params) {
  const r = await fetch(url(method, params), { signal: AbortSignal.timeout(9000) });
  const d = (await r.json())['subsonic-response'];
  if (d?.status !== 'ok') throw new Error(d?.error?.message || 'Navidrome');
  return d;
}
export const coverUrl = id => enabled() ? url('getCoverArt', { id, size: 600 }) : '';
// форматы, которые iPhone не играет, просим сервер перекодировать в mp3
export const streamUrl = t => url('stream', { id: t.navId, ...(/^(ogg|opus|wma|ape)$/.test(t.suffix) ? { format: 'mp3' } : {}) });
const make = s => ({
  id: slug(s.artist || '', s.title), title: s.title, artist: s.artist || 'Неизвестный исполнитель', album: s.album || '', genre: s.genre || '',
  duration: s.duration || 0, source: 'navidrome', navId: String(s.id), suffix: s.suffix || '', coverUrl: coverUrl(s.coverArt || s.id), audioUrl: '',
});
export const ping = () => call('ping');
export const search = async (query, count = 25) => enabled() ? ((await call('search3', { query, songCount: count, artistCount: 0, albumCount: 0 })).searchResult3?.song || []).map(make) : [];
export const random = async (size = 20) => enabled() ? ((await call('getRandomSongs', { size })).randomSongs?.song || []).map(make) : [];

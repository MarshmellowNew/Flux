// данные для страницы артиста: каждая часть грузится отдельно и может не прийти
import * as api from './api.js';
import * as nav from './navidrome.js';
import { unique, songKey } from './wave.js';

const low = s => String(s).toLowerCase().replace(/ё/g, 'е').trim();
export const artistNames = a => String(a).split(/\s*(?:,|&|\sfeat\.?\s|\sft\.?\s)\s*/i).filter(Boolean);
const by = (name, t) => low(t.artist) === low(name) || artistNames(t.artist).some(n => low(n) === low(name));
// если имя в каталоге написано иначе (латиницей или кириллицей), берём то, что нашлось
const own = (name, list) => { const l = list.filter(t => by(name, t)); return l.length ? l : list.filter(t => low(t.artist).includes(low(name))); };

const cache = new Map();
export function loadArtist(name, mine, onPart) {
  const key = low(name);
  let d = cache.get(key);
  if (d && Date.now() - d.at > 36e5) d = null;
  if (d) return d;
  d = { name, at: Date.now() };
  cache.set(key, d);
  const part = (k, promise) => promise.then(v => { d[k] = v; }, () => { d[k] = null; }).then(() => {
    if (d.top === null) cache.delete(key); // без сети не запоминаем пустую страницу
    onPart(d);
  });
  const info = api.findArtists(name).then(l => l.find(a => low(a.name) === low(name)) || { picture: '' });
  part('info', info);
  part('top', api.artistSongs(name).then(l => unique(own(name, l))));
  part('albums', api.itunesAlbums(name).then(l => [...new Map(own(name, l).map(a => [low(a.title), a])).values()]));
  part('similar', info.then(a => a.id ? api.relatedArtists(a.id) : []));
  // полные версии: свои файлы, свой сервер, Audius (только точное совпадение имени)
  part('full', Promise.all([mine(), nav.search(name, 40).catch(() => []), api.audiusSearch(name).catch(() => [])])
    .then(lists => unique(lists.reverse().flat().filter(t => by(name, t))).slice(0, 30)));
  return d;
}

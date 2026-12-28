// Волна по выбранным артистам и тем, кого слушают вместе с ними (похожие по Deezer)
import * as api from './api.js';

export const SUGGESTED = ['Кино', 'Земфира', 'Мумий Тролль', 'Сплин', 'Би-2', 'Король и Шут', 'Баста', 'Скриптонит', 'Miyagi & Эндшпиль', 'Макс Корж',
  'ANNA ASTI', 'Zivert', 'JONY', 'МакSим', 'Нервы', 'Три дня дождя', 'Пошлая Молли', 'кис-кис', 'Молчат Дома', 'Anacondaz',
  'Каста', 'ЛСП', 'Дайте танк (!)', 'Сергей Лазарев', 'Ария', 'Алёна Швец', 'Женя Трофимов', 'Мот', 'Звери', 'Сектор Газа'];

const mix = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const ok = async p => { try { return await p; } catch { return []; } };
// одна и та же песня в разных изданиях (ремастер, live, сингл) считается одной
export const songKey = t => `${String(t.artist).split(/\s*(?:,|&|\sfeat\.?\s)\s*/i)[0]}|${String(t.title)
  .replace(/[([][^)\]]*(remaster|remix|live|version|edit|feat|ft\.|ремастер|концерт|версия)[^)\]]*[)\]]/gi, '')
  .replace(/\s[-–—]\s.*(remaster|live|version|edit).*$/i, '')}`.toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}|]+/gu, '');
export const unique = list => [...new Map(list.map(t => [songKey(t), t])).values()];
// артист не повторяется раньше чем через два трека, если есть из чего выбирать
export function spread(list, gap = 2) {
  const left = [...list], out = [];
  while (left.length) {
    let i = -1;
    for (let g = gap; g >= 0 && i < 0; g--) { const last = new Set(out.slice(out.length - g).map(t => t.artist)); i = left.findIndex(t => !g || !last.has(t.artist)); }
    out.push(...left.splice(i, 1));
  }
  return out;
}
// на два знакомых трека — один от похожего артиста
export function blend(known, fresh) {
  const a = [...known], b = [...fresh], out = [];
  while (a.length || b.length) out.push(...a.splice(0, 2), ...b.splice(0, 1));
  return out;
}
// вставляем extra в список равномерно: по одному после каждых every треков
export function sprinkle(list, extra, every = 6) {
  const out = [...list];
  extra.forEach((t, i) => out.splice(Math.min(out.length, (i + 1) * every + i), 0, t));
  return out;
}
export const forgotten = (liked, skip, now = Date.now()) => liked.filter(t => now - (t.lastPlayed || 0) > 6048e5 && !skip.has(t.id) && !skip.has(songKey(t)));
const relatedCache = new Map();
async function related(id) {
  if (!relatedCache.has(id)) { const l = await ok(api.relatedArtists(id)); if (l.length) relatedCache.set(id, l); return l; }
  return relatedCache.get(id);
}
// сначала каталог Apple (названия по-русски), если он не ответил — Deezer
async function songs(name, deezerId) {
  const list = await ok(api.artistSongs(name));
  return list.length || !deezerId ? list : ok(api.artistTop(deezerId));
}
// случайный выбор, где любимые артисты выпадают чаще
const weighted = (list, n, weight) => list.map(a => [Math.random() ** (1 / weight(a)), a]).sort((x, y) => y[0] - x[0]).slice(0, n).map(x => x[1]);
export async function artistWave(selected, played, { onlyNew = false, weight = () => 1, banned = () => false } = {}) {
  const picks = weighted(selected, 5, weight), own = new Set(selected.map(a => a.id));
  const fit = t => !played.has(t.id) && !played.has(songKey(t)) && !banned(t.artist);
  const parts = await Promise.all(picks.map(async a => {
    const id = a.id || (await ok(api.findArtists(a.name)))[0]?.id;
    const [top, near] = await Promise.all([onlyNew ? [] : songs(a.name, id), id ? related(id) : []]);
    const others = await Promise.all(mix(near.filter(r => !own.has(r.id))).slice(0, 2).map(r => songs(r.name, r.id)));
    return { known: mix(top.filter(fit)).slice(0, 4), fresh: others.flatMap(l => mix(l.filter(fit)).slice(0, 2)) };
  }));
  const known = unique(mix(parts.flatMap(p => p.known)));
  const have = new Set(known.map(songKey));
  return spread(blend(known, unique(mix(parts.flatMap(p => p.fresh))).filter(t => !have.has(songKey(t)))));
}

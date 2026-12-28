// Вкусы: у каждого артиста счёт. Дослушали или лайкнули — плюс, пропустили или «не нравится» — минус.
import { pref } from './db.js';
let data = {};
const key = n => n.toLowerCase().replace(/ё/g, 'е').trim();
export const load = async () => { data = await pref.get('taste', {}); };
// вкусы меняются: за 45 дней старая оценка слабеет вдвое
const decayed = e => e ? e.score * 0.5 ** ((Date.now() - (e.at || Date.now())) / 3888e6) : 0;
export async function bump(name, delta) {
  const e = data[key(name)] ||= { name, score: 0 };
  e.score = Math.max(-8, Math.min(12, decayed(e) + delta));
  e.at = Date.now();
  await pref.set('taste', data);
}
export const score = name => decayed(data[key(name)]);
export const loved = () => Object.values(data).filter(e => decayed(e) >= 2.5).sort((a, b) => decayed(b) - decayed(a)).slice(0, 10).map(e => ({ name: e.name }));
export const banned = name => score(name) <= -3.5;
export const reset = async () => { data = {}; await pref.set('taste', data); await pref.set('skipped', {}); };
const SKIP_FOR = 12096e5;
export async function skipTrack(id) {
  const all = await pref.get('skipped', {});
  all[id] = Date.now();
  await pref.set('skipped', Object.fromEntries(Object.entries(all).filter(([, at]) => Date.now() - at < SKIP_FOR).slice(-500)));
}
export const skippedTracks = async () => Object.entries(await pref.get('skipped', {})).filter(([, at]) => Date.now() - at < SKIP_FOR).map(x => x[0]);

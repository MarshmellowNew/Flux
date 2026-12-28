// Перенос списка треков из другого сервиса: разбор текста/CSV и поиск совпадений
import { db } from './db.js';
import { findFull, deezerSearch, itunes, slug } from './api.js';
import * as nav from './navidrome.js';

const base = s => String(s || '').toLowerCase().replace(/ё/g, 'е')
  .replace(/[([]\s*(feat|ft)\b[^)\]]*[)\]]/g, '').replace(/\s(feat|ft)\.?\s.*$/, '')
  .replace(/[^\p{L}\p{N}]+/gu, '');
const TR = { а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'kh',ц:'ts',ч:'ch',ш:'sh',щ:'sch',ъ:'',ы:'y',ь:'',э:'e',ю:'yu',я:'ya' };
const lat = s => s.replace(/[а-я]/g, c => TR[c]);
const artists = s => String(s).split(/\s*(?:,|;|&|\sfeat\.?\s|\sft\.?\s)\s*/i).map(base).filter(Boolean).map(lat);
const sameArtist = (a, b) => lat(base(a)) === lat(base(b)) || artists(a).some(x => artists(b).includes(x));
export const same = (entry, t) => base(entry.title) === base(t.title) && sameArtist(entry.artist, t.artist);
// в файлах и списках порядок бывает «Название - Артист»
export const matches = (entry, t) => same(entry, t) || same({ artist: entry.title, title: entry.artist }, t);
export const fileMatches = (entry, name) => {
  const n = base(name.replace(/\.[^.]+$/, '')), t = base(entry.title), a = base(String(entry.artist).split(/[,;&]/)[0]);
  return !!t && !!a && n.includes(t) && n.includes(a);
};

function cells(line, d) {
  const out = ['']; let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') { if (quoted && line[i + 1] === '"') { out[out.length - 1] += '"'; i++; } else quoted = !quoted; }
    else if (c === d && !quoted) out.push('');
    else out[out.length - 1] += c;
  }
  return out.map(x => x.trim());
}
export function parseList(text) {
  const lines = String(text).replace(/^\uFEFF/, '').split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  if (!lines.length) return { entries: [], skipped: 0 };
  let pairs;
  const d = [';', '\t', ','].find(x => {
    const h = cells(lines[0], x).map(c => c.toLowerCase());
    return h.length > 1 && h.some(c => /artist|исполнител/.test(c)) && h.some(c => /title|track|name|трек|назван/.test(c));
  });
  if (d) {
    const h = cells(lines[0], d).map(c => c.toLowerCase());
    const a = h.findIndex(c => /artist|исполнител/.test(c));
    let t = h.findIndex(c => /title|track.?name|^track$|трек|назван/.test(c));
    if (t < 0) t = h.findIndex((c, i) => i !== a && /name/.test(c));
    pairs = lines.slice(1).map(l => { const c = cells(l, d); return { artist: c[a], title: c[t] }; });
  } else {
    pairs = lines.map(l => {
      const [artist, ...rest] = l.replace(/^\d{1,4}[.)]\s+/, '').split(/\s+[-—–]\s+/);
      return { artist, title: rest.join(' - ') };
    });
  }
  const seen = new Set(), entries = [];
  let skipped = 0;
  for (const p of pairs) {
    if (!p.artist || !p.title) { skipped++; continue; }
    const k = slug(p.artist, p.title);
    if (!seen.has(k)) { seen.add(k); entries.push(p); }
  }
  return { entries: entries.slice(0, 1000), skipped };
}

// у iTunes жёсткий лимит запросов, поэтому спрашиваем его не чаще раза в 3 секунды
let lastApple = 0;
async function findOne(e, files) {
  const file = files.find(f => matches(e, f.meta) || fileMatches(e, f.blob.name || ''));
  if (file) return { track: file.meta };
  let failed = 0, tried = 0;
  const attempt = async load => { tried++; try { return await load(); } catch { failed++; return null; } };
  if (nav.enabled()) {
    const t = await attempt(async () => (await nav.search(e.title)).find(x => matches(e, x)));
    if (t) return { track: t };
  }
  const full = await attempt(() => findFull(e));
  if (full) return { track: full };
  const dz = await attempt(async () => (await deezerSearch(`${e.artist} ${e.title}`)).find(x => x.audioUrl && matches(e, x)));
  if (dz) return { track: dz };
  await new Promise(r => setTimeout(r, Math.max(0, lastApple + 3100 - Date.now())));
  lastApple = Date.now();
  const ap = await attempt(async () => (await itunes(`${e.artist} ${e.title}`)).find(x => x.audioUrl && matches(e, x)));
  return { track: ap || null, offline: failed === tried };
}

export async function matchList(entries, onStep, stopped) {
  const files = await db.all('files');
  const found = [], missing = [];
  let offline = 0;
  for (let i = 0; i < entries.length; i++) {
    if (stopped()) { missing.push(...entries.slice(i)); break; }
    const r = await findOne(entries[i], files);
    if (r.track) { found.push(r.track); offline = 0; } else { missing.push(entries[i]); offline = r.offline ? offline + 1 : 0; }
    onStep(i + 1, found.length);
    if (offline >= 3) throw new Error('offline');
  }
  return { found, missing };
}

import { icon, animate, names } from './icons.js';
import { db, pref } from './db.js';
import * as api from './api.js';
import { artistWave, SUGGESTED, songKey, unique, spread, sprinkle, forgotten } from './wave.js';
import * as nav from './navidrome.js';
import * as taste from './taste.js';
import { AudioEngine } from './player.js';

import { parseList, matchList, matches, fileMatches } from './importer.js';
import { rank, nameScore } from './rank.js';
import { loadArtist, artistNames } from './artist.js';
import { readTags, smallCover } from './tags.js';
import { output, watchOutput, pickOutput } from './output.js';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const yandex = (a, t) => `https://music.yandex.ru/search?text=${encodeURIComponent(`${a} ${t}`)}`;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const fmt = s => isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00';
const engine = new AudioEngine();
const audio = engine.audio;
const screen = $('#screen'), player = $('#player'), mini = $('#mini'), sheet = $('#sheet');
const NOCOVER = 'icons/icon.svg';
const cover = t => esc(t?.coverUrl || (t?.navId && nav.coverUrl(t.navId)) || NOCOVER);
let tab = 'home', mode = 'cover', likedIds = new Set(), lines = null, activeLine = -1, lists = new Map(), listN = 0;

let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2800); }

/* ---------- общие куски разметки ---------- */
function rows(tracks, { drag = false, offset = 0, ctx = '' } = {}) {
  const id = ++listN; lists.set(id, tracks);
  return `<div data-list="${id}">${tracks.map((t, i) => `
    <div class="track ${engine.track?.id === t.id ? 'cur' : ''}" data-id="${esc(t.id)}" data-i="${i + offset}">
      ${drag ? `<button class="drag-h" aria-label="Переместить">${icon('drag')}</button>` : ''}
      <button class="main" data-act="playrow" data-i="${i}" data-ctx="${esc(ctx)}">
        <img class="thumb" loading="lazy" src="${cover(t)}" alt="">
        <span><span class="t clip">${esc(t.title)}</span><span class="s clip small dim">${t.source === 'preview' ? '<span class="tag">30 с</span>' : ''}${esc(t.artist)}</span></span>
      </button>
      <button class="ibtn" data-act="menu" data-i="${i}" aria-label="Действия">${icon('more')}</button>
    </div>`).join('')}</div>`;
}
const cards = tracks => { const id = ++listN; lists.set(id, tracks); return `<div class="hscroll" data-list="${id}">${tracks.map((t, i) => `
  <button class="card" data-act="playrow" data-i="${i}"><span class="pic"><img loading="lazy" src="${cover(t)}" alt=""><span class="go-play">${icon('play')}</span></span><span class="clip">${esc(t.title)}</span><span class="clip small dim">${esc(t.artist)}</span></button>`).join('')}</div>`; };
const MIXES = [['Electronic', 'Электроника', '#2563eb,#7c3aed', 'wave'], ['Hip-Hop/Rap', 'Хип-хоп', '#ea580c,#be123c', 'visual'], ['Pop', 'Поп', '#db2777,#f59e0b', 'note'],
  ['Lo-Fi', 'Lo-Fi', '#0f766e,#1e3a8a', 'history'], ['Rock', 'Рок', '#b91c1c,#4c1d95', 'library'], ['Ambient', 'Эмбиент', '#0891b2,#4338ca', 'people']];
const mixes = () => MIXES.map(([g, name, colors, ic]) => `<button class="mix" data-act="mix" data-g="${g}" style="--g:${colors}"><b>${name}</b>${icon(ic)}</button>`).join('');
const skeleton = '<div class="hscroll">' + '<i class="skel"></i>'.repeat(4) + '</div>';
const empty = text => `<p class="dim">${text}</p>`;
const byIds = async ids => (await Promise.all(ids.map(id => db.get('tracks', id)))).filter(Boolean);
async function recent(limit) {
  const h = (await db.all('history')).sort((a, b) => b.playedAt - a.playedAt);
  return byIds([...new Set(h.map(x => x.trackId))].slice(0, limit));
}
const likedTracks = async () => byIds((await db.all('liked')).sort((a, b) => b.addedAt - a.addedAt).map(x => x.trackId));

/* ---------- экраны ---------- */
const views = {
  async home() {
    const h = new Date().getHours();
    const hello = h < 5 ? 'Доброй ночи' : h < 12 ? 'Доброе утро' : h < 18 ? 'Добрый день' : 'Добрый вечер';
    const rec = await recent(12);
    const tile = (s, i, label, g) => `<button class="tile" data-act="sec" data-s="${s}"><span class="art" style="--g:${g}">${icon(i)}</span><b>${label}</b></button>`;
    const w = await pref.get('waveCfg', {});
    const picked = Object.values(w).filter(Boolean).map(v => WAVE_NAMES[v]).join(' · ');
    const live = engine.wave && !audio.paused;
    const top = engine.track ? heroHTML() : `<section class="vibe ${live ? 'live' : ''}"><div class="orb"><i></i><i></i><i></i></div>
        <img class="logo" src="icons/app-192.png" alt="Flux">
        <p class="dim">${hello}</p>
        <button class="vibe-play" data-act="${engine.wave ? 'toggle' : 'wave'}">${live ? `<span data-pp>${icon('pause')}</span>` : icon('play')}<b>Моя волна</b></button>
        <button class="pill" data-act="tune">${icon('tune')}${picked || 'Настроить'}</button></section>`;
    return `${top}
      <div class="head"><h2>Мои артисты</h2><button class="btn" data-act="pick">${chosen.size ? 'Изменить' : 'Выбрать'}</button></div>
      <div class="hscroll">${[...chosen.values()].map(a => `<button class="abubble" data-act="artist" data-name="${esc(a.name)}"><span class="ava">${a.picture ? `<img src="${esc(a.picture)}" alt="">` : esc(a.name[0])}</span><span class="clip">${esc(a.name)}</span></button>`).join('')}</div>
      ${rec.length ? `<h2>Недавно слушали</h2>${cards(rec)}` : ''}
      ${nav.enabled() ? `<h2>С вашего сервера</h2><div id="mine">${skeleton}</div>` : ''}
      <h2>Миксы для вас</h2><div class="hscroll">${mixes()}</div>
      <h2>Чарт</h2><div id="chart" class="chart">${skeleton}</div>
      <h2>Сейчас в тренде</h2><div id="trend">${skeleton}</div>`;
  },
  async search() {
    const past = await pref.get('searches', []);
    return `<h1>Поиск</h1><div class="searchbox">${icon('search')}<input id="q" class="field" type="search" placeholder="Трек, артист или альбом" autocomplete="off" value="${esc(query)}"><button class="qx" id="qx" aria-label="Очистить поиск" ${query ? '' : 'hidden'}>${icon('close')}</button></div>
      <div class="chips">${[['all', 'Треки'], ['artists', 'Исполнители'], ['albums', 'Альбомы'], ['playlists', 'Плейлисты']].map(([k, v]) => `<button data-act="cat" data-c="${k}" class="${cat === k ? 'on' : ''}">${v}</button>`).join('')}</div>
      <div id="results">${past.length ? `<h2>Вы искали</h2><div class="row">${past.map(p => `<button class="btn" data-act="q" data-q="${esc(p)}">${icon('history')}${esc(p)}</button>`).join('')}</div>` : ''}
      <h2>Жанры</h2><div class="grid genres">${mixes()}</div></div>`;
  },
  async library() {
    const chips = [['liked', 'heart', 'Мне нравится'], ['playlists', 'playlist', 'Плейлисты'], ['shared', 'people', 'Общий'], ['history', 'history', 'История'], ['files', 'folder', 'Загруженные']];
    let body = '';
    if (section === 'liked') { const l = await likedTracks(); body = l.length ? `<div class="banner" style="--g:#7c3aed,#ec4899">${icon('heart')}<div><b>Любимое</b><span>Треков: ${l.length}</span></div><button class="fab" data-act="playliked" aria-label="Слушать всё">${icon('play')}</button></div>${rows(l)}` : empty('Нажмите сердечко у трека, и он появится здесь.'); }
    if (section === 'history') { const l = await recent(100); body = l.length ? rows(l) : empty('Здесь будет то, что вы слушали.'); }
    if (section === 'files') {
      const all = await db.all('files'), l = all.map(f => f.meta), mb = Math.round(all.reduce((n, f) => n + f.blob.size, 0) / 1048576);
      body = `${l.length ? `<p class="dim small">Файлов: ${l.length}, занимают ${mb} МБ.</p>` : ''}<button class="btn primary" data-act="import">${icon('plus')}Добавить файлы</button><p class="dim small">Играют без интернета и в фоне.</p>${rows(l)}`;
    }
    if (section === 'playlists') {
      const pls = (await db.all('playlists')).sort((a, b) => b.createdAt - a.createdAt);
      if (openPl) {
        const p = pls.find(x => x.id === openPl);
        if (p) {
          plName = p.name;
          let l = await byIds(p.trackIds);
          if (sort !== 'added') l.sort((a, b) => a[sort].localeCompare(b[sort]));
          body = `<div class="row"><button class="ibtn" data-act="plback" aria-label="Назад">${icon('back')}</button><h2 style="margin:8px 0;flex:1">${esc(p.name)}</h2>
            <button class="ibtn" data-act="plrename" aria-label="Переименовать">${icon('settings')}</button><button class="ibtn" data-act="pldel" aria-label="Удалить">${icon('trash')}</button></div>
            <div class="chips">${[['added', 'По порядку'], ['title', 'По названию'], ['artist', 'По исполнителю']].map(([k, v]) => `<button data-act="sort" data-k="${k}" class="${sort === k ? 'on' : ''}">${v}</button>`).join('')}</div>
            ${l.length ? rows(l, { drag: sort === 'added', ctx: 'pl' }) : p.missing?.length ? '' : empty('Добавьте треки через меню «…».')}${missingBlock(p, l)}`;
        } else openPl = null;
      }
      if (!openPl) {
        const items = await Promise.all(pls.map(async p => {
          const l = await byIds(p.trackIds.slice(0, 4));
          return `<div class="track"><button class="main" data-act="plopen" data-id="${p.id}"><span class="collage" style="flex:none">${l.map(t => `<img src="${cover(t)}" alt="">`).join('')}</span><span><span class="t">${esc(p.name)}</span><span class="s small dim">Треков: ${p.trackIds.length}</span></span></button></div>`;
        }));
        body = `<button class="btn primary" data-act="plnew">${icon('plus')}Новый плейлист</button>${items.join('')}`;
      }
    }
    if (section === 'shared') body = api.cfg.sharedUrl ? `<div id="shared">${empty('Загружаю…')}</div>` : empty('Общему плейлисту нужен маленький сервер. Как поднять его бесплатно, описано в README; адрес вставьте в настройках.');
    if (!section) {
      const liked = await likedTracks(), n = liked.length;
      return `<h1>Коллекция</h1>
        <button class="cwave" data-act="likedwave"><small>Моя волна по коллекции</small><b>${icon('play')}Коллекция</b></button>
        <button class="likedbox" data-act="sec" data-s="liked"><span class="heartbox">${icon('heart')}</span><span><b>Мне нравится</b><span class="dim">Треков: ${n}</span></span>${icon('chev')}</button>
        ${n ? rows(liked.slice(0, 3)) : ''}
        ${chips.slice(1).map(([k, i, v]) => `<button class="line" data-act="sec" data-s="${k}">${icon(i)}<span>${v}</span>${icon('chev')}</button>`).join('')}
        <button class="line" data-act="importlist">${icon('share')}<span>Перенести из Яндекс Музыки</span>${icon('chev')}</button>
        <button class="line" data-act="settings">${icon('settings')}<span>Настройки и ключи</span>${icon('chev')}</button>`;
    }
    const title = chips.find(x => x[0] === section)[2];
    return `<div class="row titlebar"><button class="ibtn" data-act="secback" aria-label="Назад">${icon('back')}</button><h1>${title}</h1></div>${body}`;
  },
};
views.settings = async () => ` <h1>Настройки</h1>
  <p class="dim small">Ключи хранятся только на этом устройстве и сохраняются сразу после ввода.</p>
  ${KEYS.map(([k, label, hint, link]) => {
    if (k === 'sources') {
      return `<div class="glass keybox">
        <label><b>${label}</b></label>
        <p class="small dim">${hint}</p>
        <div class="row" style="flex-wrap:wrap;gap:8px">
          <span class="pill ${api.cfg.scClientId ? 'on' : ''}">✓ SoundCloud</span>
          <span class="pill ${api.cfg.corsKey ? 'on' : ''}">✓ JioSaavn (через прокси)</span>
          <span class="pill on">✓ Invidious (YouTube)</span>
          <span class="pill on">✓ Audius</span>
        </div>
        <p class="small dim">Зелёная галочка = ключ введён. Piped и Audius работают без ключа.</p>
      </div>`;
    }
    return `<div class="glass keybox">
      <label for="s-${k}"><b>${label}</b></label>
      <p class="small dim">${hint}</p>
      <div class="row" style="flex-wrap:nowrap">
        <input class="field" id="s-${k}" data-k="${k}" type="${/Url$/.test(k) ? 'url' : k === 'navUser' ? 'text' : 'password'}" value="${esc(api.cfg[k])}" autocomplete="off" autocapitalize="off" spellcheck="false">
        ${/Url$|navUser/.test(k) ? '' : `<button class="ibtn" data-act="reveal" data-k="${k}" aria-label="Показать">${icon('eye')}</button>`}
      </div>
      <div class="row">
        <button class="btn" data-act="check" data-k="${k}">${icon('check')}Проверить</button>
        ${link ? `<a class="btn" href="${link}" target="_blank" rel="noopener">Получить ключ</a>` : ''}
      </div>
      <p class="small" id="st-${k}" role="status"></p>
    </div>`;
  }).join('')}
  <h2>Резервная копия</h2><p class="small dim">Лайки и плейлисты. Ключи и аудиофайлы в копию не входят.</p>
  <div class="row"><button class="btn" data-act="backup">${icon('share')}Сохранить</button><button class="btn" data-act="restore">${icon('folder')}Восстановить</button></div><br>
  <h2>Рекомендации</h2><p class="small dim">Волна запоминает, что вы дослушиваете и что пропускаете.</p>
  <button class="btn" data-act="resettaste">${icon('trash')}Забыть вкусы</button><br><br>
  <button class="btn" data-act="gallery">${icon('visual')}Все иконки</button>
  <p class="dim small" style="text-align:center">Версия 22</p>`;
let chosen = new Map(), found = null, pickQ = '';
const akeyOf = n => n.toLowerCase();
const bubble = a => `<button class="abubble ${chosen.has(akeyOf(a.name)) ? 'on' : ''}" data-act="pickone" data-name="${esc(a.name)}" data-id="${esc(a.id || '')}" data-pic="${esc(a.picture || '')}">
  <span class="ava">${a.picture ? `<img src="${esc(a.picture)}" alt="" loading="lazy">` : esc(a.name[0])}<i>${icon('check')}</i></span><span class="clip">${esc(a.name)}</span></button>`;
function pickList() {
  if (found) return found.length ? found.map(bubble).join('') : empty('Никого не нашлось.');
  const extra = [...chosen.values()].filter(a => !SUGGESTED.some(n => akeyOf(n) === akeyOf(a.name)));
  return [...extra, ...SUGGESTED.map(name => chosen.get(akeyOf(name)) || { name, ...pics[name] })].map(bubble).join('');
}
const pickButton = () => chosen.size < 3 ? `Выберите ещё ${3 - chosen.size}` : `Запустить волну · ${chosen.size}`;
let pics = {};
views.pick = async () => `<div class="head"><h1>Кого вы слушаете?</h1><button class="btn" data-act="skip">Позже</button></div>
  <p class="dim">Отметьте от трёх артистов. Волна соберётся из их треков и похожих исполнителей.</p>
  <div class="searchbox">${icon('search')}<input id="aq" class="field" type="search" placeholder="Найти другого артиста" autocomplete="off" value="${esc(pickQ)}"></div>
  <div class="bubbles" id="bubbles">${pickList()}</div>
  <button class="btn primary pickgo" data-act="pickgo" ${chosen.size < 3 ? 'disabled' : ''}>${pickButton()}</button>`;
// фото подгружаем понемногу, чтобы не упереться в лимит запросов Deezer
let picsBusy = false;
async function loadPics() {
  if (picsBusy) return;
  picsBusy = true;
  const need = SUGGESTED.filter(n => !pics[n]);
  for (let i = 0; i < need.length && tab === 'pick'; i += 5) {
    await Promise.all(need.slice(i, i + 5).map(async n => { try { const a = (await api.findArtists(n))[0]; if (a) pics[n] = { id: a.id, picture: a.picture }; } catch {} }));
    await pref.set('pics', pics);
    if (tab === 'pick' && !found && $('#bubbles')) $('#bubbles').innerHTML = pickList();
    if (i + 5 < need.length) await new Promise(r => setTimeout(r, 700));
  }
  picsBusy = false;
}
let aqT, aqN = 0;
function onArtistQuery(e) {
  pickQ = e.target.value.trim(); clearTimeout(aqT);
  aqT = setTimeout(async () => {
    const my = ++aqN;
    let res = null;
    if (pickQ) try {
      const songs = await api.itunes(pickQ, '&attribute=artistTerm');
      res = [...new Map(songs.map(t => [akeyOf(t.artist), { name: t.artist, picture: t.coverUrl }])).values()];
    } catch { toast('Поиск артистов не отвечает'); }
    if (my !== aqN || !$('#bubbles')) return;
    found = res; $('#bubbles').innerHTML = pickList();
  }, 400);
}
const saveChosen = () => pref.set('artists', [...chosen.values()]);
/* ---------- страница артиста ---------- */
let artist = '', artistData = null, artistSeen = false, trail = [];
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const ruDate = s => { const d = new Date(s); return isNaN(d) ? '' : `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
const big = url => String(url).replace(/\/\d+x\d+-/, '/1000x1000-');
const localBy = async () => (await db.all('files')).map(f => f.meta).filter(Boolean);
const wait = '<div class="hscroll">' + '<i class="skel"></i>'.repeat(3) + '</div>';
const round = (act, ic, label, cls = '') => `<button class="act ${cls}" data-act="${act}"><i>${icon(ic)}</i><span>${label}</span></button>`;
const albumCard = a => `<button class="album" data-act="album" data-id="${a.id}"><img loading="lazy" src="${esc(a.cover)}" alt=""><span class="clip">${esc(a.title)}</span><small class="clip dim">${a.date.slice(0, 4)} · ${a.kind}</small></button>`;
const shelf = (title, list) => list.length ? `<h2>${title}</h2><div class="hscroll albums">${list.map(albumCard).join('')}</div>` : '';
const parts = {
  photo: d => { const u = d.info?.picture ? big(d.info.picture) : d.albums?.[0]?.cover || d.top?.[0]?.coverUrl; return u ? `<img src="${esc(u)}" alt="">` : `<b>${esc(d.name[0] || '?')}</b>`; },
  fans: d => d.info?.fans ? `${icon('people')}${d.info.fans.toLocaleString('ru-RU')} поклонников на Deezer` : '',
  release: d => { const a = d.albums?.[0]; return a ? `<h2>${Date.now() - new Date(a.date) < 45 * 864e5 ? 'Новый релиз' : 'Последний релиз'}</h2>
    <button class="release" data-act="album" data-id="${a.id}"><img src="${esc(a.cover)}" alt=""><span><b class="clip">${esc(a.title)}</b><span class="dim">${ruDate(a.date)}</span><small class="dim">${a.kind}</small></span>${icon('chev')}</button>` : ''; },
  top: d => d.top === undefined ? `<h2>Популярные треки</h2>${wait}`
    : d.top?.length ? `<h2>Популярные треки</h2><div class="cols">${rows(d.top.slice(0, 15), { ctx: 'artist' })}</div>`
    : d.full?.length ? '' : empty(d.top === null ? 'Каталог не отвечает. Проверьте сеть и откройте страницу ещё раз.' : 'В каталоге треков не нашлось.'),
  full: d => d.full?.length ? `<h2>Слушать целиком</h2>${rows(d.full.slice(0, 6), { ctx: 'artist' })}` : '',
  wave: d => `<h2>Моя волна по артисту</h2><button class="trackwave" data-act="artistwave"><small>Моя волна по артисту</small><b class="clip">${icon('play')}${esc(d.name)}</b></button>`,
  albums: d => shelf('Альбомы', (d.albums || []).filter(a => a.kind !== 'сингл')),
  singles: d => shelf('Синглы', (d.albums || []).filter(a => a.kind === 'сингл').slice(0, 20)),
  similar: d => d.similar?.length ? `<h2>Похожие исполнители</h2><div class="hscroll similar">${d.similar.map(a => `<button class="sim" data-act="artist" data-name="${esc(a.name)}">${a.picture ? `<img loading="lazy" src="${esc(a.picture)}" alt="">` : ava(a.name)}<span class="clip">${esc(a.name)}</span></button>`).join('')}</div>` : '',
  links: d => `<a class="outlink" href="https://music.yandex.ru/search?text=${encodeURIComponent(d.name)}" target="_blank" rel="noopener">${icon('headphones')}<span>Открыть в Яндекс Музыке</span>${icon('chev')}</a>`,
};
const part = (k, d) => `<div data-part="${k}">${parts[k](d)}</div>`;
const likeArtist = () => round('likeartist', 'heart', chosen.has(akeyOf(artist)) ? 'В волне' : 'Нравится', chosen.has(akeyOf(artist)) ? 'on' : '');
views.artist = async () => {
  const name = artist;
  const d = artistData = loadArtist(name, localBy, fillArtist);
  return `<article class="apage">
    <header class="abar"><button class="ibtn" data-act="artistback" aria-label="Назад">${icon('back')}</button><b class="clip">${esc(name)}</b>
      <button class="ibtn" data-act="tab" data-t="search" aria-label="Поиск">${icon('search')}</button>
      <button class="ibtn" data-act="shareartist" aria-label="Поделиться">${icon('share')}</button></header>
    <div class="ahero"><div class="aphoto" data-part="photo">${parts.photo(d)}</div>
      <h1 class="${name.length > 14 ? 'long' : ''}">${esc(name)}</h1><p class="fans" data-part="fans">${parts.fans(d)}</p>
      <div class="acts"><span id="alike">${likeArtist()}</span>${round('artistmix', 'shuffle', 'Вразброс')}${round('artistwave', 'wave', 'Волна')}${round('playartist', 'play', 'Слушать', 'go')}</div></div>
    ${['release', 'top', 'full', 'wave', 'albums', 'singles', 'similar', 'links'].map(k => part(k, d)).join('')}</article>`;
};
// дорисовываем только те блоки, чьи данные пришли, чтобы прокрутка не прыгала
const USES = { photo: ['info', 'albums', 'top'], fans: ['info'], release: ['albums'], top: ['top', 'full'], full: ['full'], albums: ['albums'], singles: ['albums'], similar: ['similar'] };
function fillArtist(d) {
  if (tab !== 'artist' || d !== artistData) return;
  for (const el of $$('.apage [data-part]')) {
    const keys = USES[el.dataset.part];
    if (!keys) continue;
    const sig = keys.map(k => d[k]);
    if (el.sig && sig.every((v, i) => v === el.sig[i])) continue;
    el.sig = sig; el.innerHTML = parts[el.dataset.part](d);
  }
}
const artistList = () => unique([...(artistData?.top || []), ...(artistData?.full || [])]);
function goArtist(name) {
  closeSheet(); closePlayer();
  if (tab === 'artist' && akeyOf(name) === akeyOf(artist)) return;
  trail.push({ tab, artist, top: screen.scrollTop });
  if (trail.length > 30) trail.shift();
  artist = name; tab = 'artist'; render(true);
}
async function backArtist() {
  const p = trail.pop() || { tab: 'home', top: 0 };
  tab = p.tab; artist = p.artist || '';
  await render(true); screen.scrollTop = p.top;
}
async function albumSheet(id) {
  const a = artistData?.albums?.find(x => x.id === +id);
  if (!a) return;
  const head = `<div class="grab"></div><div class="alhead"><img src="${esc(a.cover)}" alt=""><h2>${esc(a.title)}</h2><p class="dim">${esc(a.artist)} · ${a.kind} · ${ruDate(a.date)}</p></div>`;
  openSheet(`${head}${wait}`);
  const mark = sheet.firstElementChild;
  const list = await api.albumTracks(a).catch(() => null);
  if (sheet.firstElementChild !== mark || !sheet.classList.contains('open')) return;
  openSheet(`${head}${list?.length ? rows(list, { ctx: `album:${a.title}` }) : empty(list ? 'Треки альбома недоступны.' : 'Каталог не отвечает.')}`);
}
// свайп от левого края — назад, как в обычных приложениях iPhone
let edge = null;
screen.addEventListener('touchstart', e => { const t = e.touches[0]; edge = tab === 'artist' && t.clientX < 28 ? [t.clientX, t.clientY] : null; }, { passive: true });
screen.addEventListener('touchend', e => {
  if (!edge) return;
  const t = e.changedTouches[0];
  if (t.clientX - edge[0] > 80 && Math.abs(t.clientY - edge[1]) < 60) backArtist();
  edge = null;
}, { passive: true });
const barState = () => $('.abar')?.classList.toggle('solid', screen.scrollTop > 230);
screen.addEventListener('scroll', barState, { passive: true });
function missingBlock(p, l) {
  const miss = p.missing || [], short = l.filter(t => t.source === 'preview').length;
  if (!p.imported) return '';
  return `<p class="dim small">Отрывков по 30 секунд: ${short}. Не найдено: ${miss.length}.</p>
    ${short || miss.length ? `<button class="btn" data-act="import">${icon('plus')}Добавить свои файлы</button>` : ''}
    ${miss.map(m => `<div class="missing"><span><span class="clip">${esc(m.title)}</span><span class="clip small dim">${esc(m.artist)}</span></span><a class="ya" href="${esc(yandex(m.artist, m.title))}" target="_blank" rel="noopener">В Яндексе</a></div>`).join('')}`;
}
let section = '', openPl = null, sort = 'added', query = '', cat = 'all';

async function render(anim = false) {
  lists.clear();
  const top = screen.scrollTop;
  screen.innerHTML = await views[tab]();
  screen.scrollTop = anim ? 0 : top;
  if (anim) { screen.classList.remove('enter'); void screen.offsetWidth; screen.classList.add('enter'); }
  $('#nav').innerHTML = [['home', 'home', 'Главная'], ['search', 'search', 'Поиск'], ['library', 'library', 'Коллекция']]
    .map(([k, i, v]) => `<button data-act="tab" data-t="${k}" class="${(tab === 'artist' ? trail[0]?.tab : tab) === k || (k === 'library' && tab === 'settings') ? 'on' : ''}">${icon(i)}${v}</button>`).join('');
  if (tab === 'home') {
    fill('#trend', () => api.audiusTrending(), cards);
    if (nav.enabled()) fill('#mine', () => nav.random(16), cards);
    fill('#chart', () => api.chart(), l => rows(l.slice(0, 10)));
  }
  $('#nav').classList.toggle('hidden', tab === 'pick');
  heroState();
  if (tab === 'pick') { $('#aq').addEventListener('input', onArtistQuery); loadPics(); }
  if (tab === 'artist') barState();
  if (tab === 'search') {
    $('#q').addEventListener('input', onQuery);
    searchIdle = $('#results').innerHTML;
    $('#qx').addEventListener('click', () => { const q = $('#q'); q.value = ''; onQuery({ target: q }); q.focus(); });
    if (query) search();
  }
  if (tab === 'library' && section === 'shared' && api.cfg.sharedUrl)
    fill('#shared', async () => (await api.shared.list()).map(t => ({ ...t, id: api.slug(t.artist, t.title), source: 'preview' })), rows);
}
const cache = new Map();
async function fill(sel, load, view) {
  let el = $(sel);
  try {
    const hit = cache.get(sel);
    const data = hit && Date.now() - hit.at < 6e5 && sel !== '#shared' ? hit.data : await load();
    cache.set(sel, { at: Date.now(), data });
    if ((el = $(sel))) el.innerHTML = data.length ? view(data) : empty('Пока пусто.');
  } catch { if ((el = $(sel))) el.innerHTML = empty('Сервис не отвечает. Проверьте сеть и откройте экран снова.'); }
}

let qT, qN = 0;
let searchIdle = '';
function onQuery(e) {
  query = e.target.value.trim(); clearTimeout(qT);
  $('#qx').hidden = !e.target.value;
  if (query) qT = setTimeout(search, 400); else search();
}
async function search() {
  const my = ++qN, el = $('#results');
  if (!el) return;
  // пустое поле — возвращаем историю и жанры, а не крутим «Ищу…»
  if (!query) return void (el.innerHTML = searchIdle);
  if (cat === 'playlists') {
    const p = (await db.all('playlists')).filter(x => x.name.toLowerCase().includes(query.toLowerCase()));
    el.innerHTML = p.length ? p.map(x => `<div class="track"><button class="main" data-act="plopen" data-id="${x.id}">${icon('playlist')}<span>${esc(x.name)}</span></button></div>`).join('') : empty('Таких плейлистов нет.');
    return;
  }
  el.innerHTML = empty('Ищу…');
  const [a, i, n, p] = await Promise.allSettled([api.audiusSearch(query), api.itunes(query), nav.search(query), api.findArtists(query)]);
  if (my !== qN || !el.isConnected) return;
  const mine = rank(query, unique(n.value || [])), have = new Set(mine.map(songKey));
  // Audius ищет по созвучию — оставляем только то, где есть набранные слова
  const full = rank(query, unique(a.value || []), true).filter(t => !have.has(songKey(t)));
  full.forEach(t => have.add(songKey(t)));
  const catalog = rank(query, unique(i.value || [])).filter(t => !have.has(songKey(t))), all = [...mine, ...catalog, ...full];
  const found = (p.value || []).filter(x => nameScore(query, x.name) >= 70)
    .sort((x, y) => nameScore(query, y.name) - nameScore(query, x.name) || y.fans - x.fans).slice(0, cat === 'artists' ? 12 : 3);
  const people = found.map(x => `<div class="track"><button class="main" data-act="artist" data-name="${esc(x.name)}"><img class="thumb round-thumb" src="${esc(x.picture || NOCOVER)}" alt=""><span><span class="t clip">${esc(x.name)}</span><span class="s clip small dim">Исполнитель</span></span></button>${icon('chev')}</div>`).join('');
  if (!all.length && !found.length) { el.innerHTML = empty([a, i, p].every(r => r.status === 'rejected') ? 'Сервисы поиска не отвечают.' : 'Ничего не найдено.'); return; }
  if (cat === 'all') el.innerHTML = `${people}${mine.length ? `<h2>На вашем сервере</h2>${rows(mine)}` : ''}${catalog.length ? `<h2>Каталог</h2>${rows(catalog.slice(0, 30))}` : ''}${full.length ? `<h2>Полные треки</h2>${rows(full.slice(0, 15))}` : ''}`;
  else if (cat === 'artists') el.innerHTML = people || empty('Такого исполнителя не нашлось.');
  else {
    const albums = [...new Map(all.filter(t => t.album).map(t => [t.album, t])).values()];
    el.innerHTML = albums.map(t => `<div class="track"><button class="main" data-act="q" data-cat="all" data-q="${esc(`${t.artist} ${t.album}`)}"><img class="thumb" src="${cover(t)}" alt=""><span><span class="t clip">${esc(t.album)}</span><span class="s clip small dim">${esc(t.artist)}</span></span></button></div>`).join('') || empty('Ничего не найдено.');
  }
  const past = await pref.get('searches', []);
  pref.set('searches', [query, ...past.filter(p => p !== query)].slice(0, 8));
}

/* ---------- моя волна ---------- */
const WAVE = [
  ['act', 'Занятие', [['wake', 'Просыпаюсь', 'Pop'], ['work', 'Работаю', 'Lo-Fi'], ['sport', 'Тренируюсь', 'Electronic'], ['road', 'В дороге', 'Rock'], ['sleep', 'Засыпаю', 'Ambient']]],
  ['mood', 'Настроение', [['fun', 'Бодрое', 'Upbeat|Energizing|Fiery'], ['calm', 'Спокойное', 'Peaceful|Easygoing|Tender'], ['sad', 'Грустное', 'Melancholy|Sentimental'], ['love', 'Романтичное', 'Romantic']]],
  ['kind', 'Характер', [['fav', 'Любимое', ''], ['new', 'Незнакомое', ''], ['pop', 'Популярное', '']]],
];
const WAVE_NAMES = Object.fromEntries(WAVE.flatMap(g => g[2].map(x => [x[0], x[1]])));
const waveExtra = (k, v) => WAVE.find(g => g[0] === k)[2].find(x => x[0] === v)?.[2];
async function tuneSheet() {
  const w = await pref.get('waveCfg', {});
  openSheet(`<h2 style="margin-top:0">Настроить волну</h2>${WAVE.map(([k, name, list]) => `<h3 class="small dim">${name}</h3><div class="row wrapchips">${list.map(([v, label]) => `<button class="pill ${w[k] === v ? 'on' : ''}" data-act="wset" data-k="${k}" data-v="${v}">${label}</button>`).join('')}</div>`).join('')}
    <button class="btn primary wide" data-act="wgo">${icon('play')}Запустить волну</button>`);
}
// подборка по настройкам: жанр от занятия, настроение — по меткам Audius
async function tunedTracks(w) {
  let list = await api.audiusTrending(w.act ? waveExtra('act', w.act) : '').catch(() => []);
  if (w.mood) {
    const re = new RegExp(waveExtra('mood', w.mood));
    const exact = list.filter(t => re.test(t.mood || ''));
    if (exact.length >= 5) list = exact;
  }
  return list.sort(() => Math.random() - .5);
}
let waveBusy = false;
async function waveTracks(seed) {
  const prefs = await pref.get('disliked', []);
  const heard = [...await recent(80), ...engine.queue.slice(-60)];
  const played = new Set([...heard.map(t => t.id), ...heard.map(songKey), ...prefs, ...await taste.skippedTracks()]);
  const liked = await likedTracks();
  const s = seed || liked[Math.floor(Math.random() * Math.min(liked.length, 10))];
  const w = seed ? {} : await pref.get('waveCfg', {});
  const mine = [...chosen.values()];
  if (!w.act && !w.mood && !['fav', 'pop'].includes(w.kind)) {
    const base = seed && !api.cfg.lastfmKey ? [{ name: seed.artist }] : !seed ? mine : [];
    if (base.length) {
      const seeds = seed ? base : [...new Map([...base, ...taste.loved()].map(a => [akeyOf(a.name), a])).values()];
      let list = await artistWave(seeds, played, { onlyNew: w.kind === 'new', weight: a => Math.max(.3, 1 + taste.score(a.name) / 2), banned: taste.banned });
      // треки этих артистов с вашего сервера играют целиком — подмешиваем их
      const own = (await Promise.all([...seeds].sort(() => Math.random() - .5).slice(0, 4).map(a => nav.search(a.name, 20).catch(() => []))))
        .flatMap(l => l.sort(() => Math.random() - .5).slice(0, 3)).filter(t => !played.has(t.id) && !taste.banned(t.artist));
      for (const t of own) list.splice(Math.floor(Math.random() * (list.length + 1)), 0, t);
      list = spread(unique(list));
      // пара любимых песен, которые не звучали больше недели
      if (!seed && w.kind !== 'new') {
        const queued = new Set([...prefs, ...await taste.skippedTracks(), ...engine.queue.slice(-60).flatMap(t => [t.id, songKey(t)])]);
        const old = forgotten(liked, queued).filter(t => !taste.banned(t.artist)).sort(() => Math.random() - .5).slice(0, 2);
        list = unique(sprinkle(list, old));
      }
      if (list.length < 5) list = await artistWave(base, new Set(prefs)); // всё уже слушали — повторяем, кроме «не нравится»
      if (list.length) return list;
    }
  }
  if (w.act || w.mood || w.kind === 'pop') {
    const list = await tunedTracks(w);
    if (w.kind === 'fav') list.unshift(...[...liked].sort(() => Math.random() - .5).slice(0, 6));
    return [...new Map(list.map(t => [t.id, t])).values()].filter(t => w.kind === 'fav' || !played.has(t.id));
  }
  if (w.kind === 'fav' && liked.length) return [...liked].sort(() => Math.random() - .5).filter(t => !engine.queue.slice(-5).some(q => q.id === t.id));
  if (w.kind === 'new') for (const t of await recent(1000)) played.add(t.id);
  let found = [];
  if (s && api.cfg.lastfmKey) {
    const sim = await api.similar(s, 16).catch(() => []);
    const res = await Promise.allSettled(sim.slice(0, 10).map(async x => (await api.findFull(x)) || (await api.itunes(`${x.artist} ${x.title}`))[0]));
    found = res.map(r => r.value).filter(Boolean);
  }
  // жанровый вес: чаще лайкаемый жанр выпадает чаще
  const genres = [...liked, s].filter(t => t?.genre).map(t => t.genre);
  const genre = s?.genre && seed ? s.genre : genres[Math.floor(Math.random() * genres.length)];
  if (found.length < 8) {
    const byGenre = await api.audiusTrending(genre).catch(() => []);
    found.push(...(byGenre.length ? byGenre : await api.audiusTrending().catch(() => [])).sort(() => Math.random() - .5).slice(0, 8));
  }
  const fresh = await api.chart().catch(() => []);
  found.push(...fresh.sort(() => Math.random() - .5).slice(0, Math.ceil(found.length / 4)));
  return [...new Map(found.map(t => [t.id, t])).values()].filter(t => !played.has(t.id));
}
async function startWave(seed) {
  if (!seed && !chosen.size && !likedIds.size && !Object.values(await pref.get('waveCfg', {})).some(Boolean)) return actions.pick();
  toast('Собираю волну…');
  const list = await waveTracks(seed);
  if (!list.length) return toast('Не получилось собрать волну. Проверьте сеть.');
  await engine.setQueue(seed ? [seed, ...list.filter(t => songKey(t) !== songKey(seed))] : list, 0, { seed });
  if (tab === 'home') render();
}
engine.addEventListener('needmore', async e => {
  if (waveBusy || !engine.wave) return;
  waveBusy = true;
  const atEnd = e.detail && engine.index === engine.queue.length - 1;
  try {
    const last = (await likedTracks())[0];
    const list = await waveTracks(engine.wave.seed ? engine.track : last);
    engine.append(list);
    if (atEnd && list.length) engine.next();
  } finally { waveBusy = false; }
});

/* ---------- мини-плеер и полный плеер ---------- */
function drawMini() {
  const t = engine.track;
  mini.classList.toggle('hidden', !t);
  if (!t) return;
  mini.innerHTML = `<button class="main" data-act="open"><img class="thumb" src="${cover(t)}" alt=""><span><div class="clip">${esc(t.title)}</div><div class="clip small dim">${esc(t.artist)}</div></span></button>
    <button class="ibtn" data-act="toggle" data-pp aria-label="Пауза или воспроизведение">${icon(audio.paused ? 'play' : 'pause')}</button>
    <button class="ibtn" data-act="like" aria-label="Лайк">${icon('heart', likedIds.has(t.id) ? 'filled' : '')}</button><i class="bar"></i>`;
}
const picOf = name => chosen.get(akeyOf(name))?.picture || pics[name]?.picture || '';
const ava = name => `<span class="mava" data-pic="${esc(name)}">${picOf(name) ? `<img src="${esc(picOf(name))}" alt="">` : esc(name[0] || '?')}</span>`;
// фото артистов подгружаем по мере надобности и запоминаем
async function needPics(list, done) {
  const need = list.filter(n => !picOf(n) && !pics[n]);
  if (!need.length) return;
  await Promise.all(need.map(async n => {
    try {
      const a = (await api.findArtists(n))[0];
      pics[n] = a && a.name.toLowerCase() === n.toLowerCase() ? { id: a.id, picture: a.picture } : { picture: '' };
    } catch {}
  }));
  await pref.set('pics', pics); done();
}
const fillAvas = () => $$('[data-pic]').forEach(el => { const u = picOf(el.dataset.pic); if (u) el.innerHTML = `<img src="${esc(u)}" alt="">`; });
const sourceName = t => engine.wave ? 'Моя волна' : engine.context || (t.source === 'preview' ? 'Превью 30 секунд' : 'Сейчас играет');
// название показываем, только если его сообщает сама система
const outButton = () => `<button class="ibtn ${output.name ? 'on' : ''}" data-act="output" aria-label="Наушники и колонки">${icon(output.name ? 'btphones' : 'headphones')}</button>`;
function refreshOutput() {
  const b = $('[data-act=output]', player);
  if (b) b.outerHTML = outButton();
  const s = $('#onbuds', player);
  if (s) { s.hidden = !output.name; s.textContent = output.name ? `играет ${output.name}` : ''; }
}
const sourcePill = t => `<span class="source"><b class="clip">${esc(sourceName(t))}</b>${engine.wave ? `<button data-act="stopwave" aria-label="Выключить волну">${icon('close')}</button>` : ''}</span>`;
const waveBanner = t => `<button class="trackwave" data-act="trackwave"><small>Моя волна по треку</small><b class="clip">${icon('play')}${esc(t.title)}</b></button>`;
const heart = t => icon('heart', likedIds.has(t.id) ? 'filled' : '');

function heroHTML() {
  const t = engine.track, names = artistNames(t.artist), photo = names.map(picOf).find(Boolean) || '';
  needPics(names.slice(0, 1), () => { if (tab === 'home' && engine.track === t) redrawHero(); });
  const bubbles = [...chosen.values()].filter(a => !names.some(n => akeyOf(n) === akeyOf(a.name)));
  return `<section class="nowhero" id="hero">
    ${photo ? `<img class="face" src="${esc(photo.replace(/\/\d+x\d+-/, '/1000x1000-'))}" alt="">` : ''}
    <div class="head"><i></i>${sourcePill(t)}<button class="ibtn" data-act="tab" data-t="search" aria-label="Поиск">${icon('search')}</button></div>
    <h1 class="bigname ${t.artist.length > 18 ? 'long scrollable' : ''} link" data-act="artist" data-name="${esc(names[0])}">${esc(t.artist)}</h1>
    <div class="photo ${photo ? '' : 'none'}"><img class="mini-cover" data-act="open" src="${cover(t)}" alt="Обложка"></div>
    <div class="trow">
      <button class="round" data-act="toggle" data-pp aria-label="Пауза или воспроизведение">${icon(audio.paused ? 'play' : 'pause')}</button>
      <button class="seek scrollable" data-act="open"><i class="pos" id="hpos"></i><span class="clip">${esc(t.title)}</span></button>
      <button class="round" data-act="like" aria-label="Лайк">${heart(t)}</button>
    </div>
    <button class="backwave" data-act="usual">${icon('history')}<span>Назад к привычному</span></button>
    <div class="hscroll orbs">${bubbles.map(a => `<button class="abubble" data-act="artist" data-name="${esc(a.name)}">${ava(a.name)}<small class="dim">Артист</small><span class="clip">${esc(a.name)}</span></button>`).join('')}</div>
  </section>`;
}
function redrawHero() {
  const el = $('#hero');
  if (el) el.outerHTML = heroHTML();
  else if (tab === 'home') return render().then(() => { screen.scrollTop = 0; heroState(); tick(); });
  heroState(); tick();
}
const heroState = () => document.body.classList.toggle('hero-on', tab === 'home' && !!$('#hero') && screen.scrollTop < 320);

function drawPlayer() {
  const t = engine.track;
  if (!t) return;
  const names = artistNames(t.artist);
  player.innerHTML = `<div class="pwrap">
    <div class="head"><button class="ibtn" data-act="closeplayer" aria-label="Свернуть">${icon('down')}</button>
      <div class="srcbox">${sourcePill(t)}<small class="onbuds clip" id="onbuds" ${output.name ? '' : 'hidden'}>${output.name ? `играет ${esc(output.name)}` : ''}</small></div>
      ${outButton()}
      <button class="ibtn" data-act="queue" aria-label="Очередь">${icon('queue')}</button></div>
    <div class="stage" id="stage"></div>
    <div class="meta">
      <button class="avas" data-act="artist" data-name="${esc(names[0])}" aria-label="Об исполнителе">${names.slice(0, 2).map(ava).join('')}${names.length > 2 ? `<i>+${names.length - 2}</i>` : ''}</button>
      <div class="names"><h3 class="clip">${esc(t.title)}</h3><div class="clip dim link" data-act="artist" data-name="${esc(names[0])}">${esc(t.artist)}</div></div>
      <button class="ibtn" data-act="sharecur" aria-label="Поделиться">${icon('share')}</button>
      <button class="ibtn" data-act="curmenu" aria-label="Действия">${icon('more')}</button></div>
    <div class="seek line-seek" id="seek" role="slider" aria-label="Позиция"><i class="buf"></i><i class="pos"></i></div>
    <div class="times small dim"><span id="tc">0:00</span><span>${t.source === 'preview' ? `<a class="ya" href="${esc(yandex(t.artist, t.title))}" target="_blank" rel="noopener">отрывок · целиком в Яндексе</a>` : ''}</span><span id="td">${fmt(t.duration)}</span></div>
    <div class="controls">
      <button class="ibtn" data-act="dislike" aria-label="Не нравится">${icon('noheart')}</button>
      <button class="ibtn" data-act="prev" aria-label="Предыдущий">${icon('prev')}</button>
      <button class="big" data-act="toggle" data-pp aria-label="Пауза или воспроизведение">${icon(audio.paused ? 'play' : 'pause')}</button>
      <button class="ibtn" data-act="next" aria-label="Следующий">${icon('next')}</button>
      <button class="ibtn" data-act="like" aria-label="Лайк">${heart(t)}</button></div>
    <div class="pills">
      <button class="pbtn ${engine.repeat !== 'off' ? 'on' : ''}" data-act="repeat" aria-label="Повтор">${icon(engine.repeat === 'one' ? 'repeat1' : 'repeat')}</button>
      <button class="pbtn ${mode === 'lyrics' ? 'on' : ''}" data-act="mode" data-m="lyrics" aria-label="Текст">${icon('lyrics')}</button>
      <button class="pbtn ${engine.shuffle ? 'on' : ''}" data-act="shuffle" aria-label="Перемешать">${icon('shuffle')}</button></div>
    ${waveBanner(t)}</div>`;
  needPics(names.slice(0, 3), fillAvas);
  drawStage();
  tick();
}

let clips = {}, clipFor = '', yt = null, ytReady, vizRaf, vizCtx;
function leaveStage() {
  cancelAnimationFrame(vizRaf);
  if (yt) {
    const at = yt.getCurrentTime?.() || 0;
    yt.destroy?.(); yt = null;
    return at;
  }
}
async function drawStage() {
  const stage = $('#stage'), t = engine.track;
  if (!stage) return;
  leaveStage(); lines = null; activeLine = -1;
  if (mode === 'cover') {
    stage.innerHTML = `<img id="art" class="swap" src="${cover(t)}" alt="Обложка" draggable="false">`;
    gestures($('#art'));
  }
  if (mode === 'lyrics') {
    stage.innerHTML = empty('Ищу текст…');
    const l = await api.lyrics(t).catch(() => null);
    if (engine.track !== t || mode !== 'lyrics' || !stage.isConnected) return;
    if (l?.synced) { lines = l.synced; stage.innerHTML = `<div class="lyrics">${lines.map((x, i) => `<p data-act="line" data-i="${i}">${esc(x.text)}</p>`).join('')}</div>`; tick(); }
    else if (l?.plain) stage.innerHTML = `<div class="lyrics plain">${l.plain.split('\n').map(x => `<p>${esc(x)}</p>`).join('')}</div>`;
    else stage.innerHTML = `<div style="text-align:center"><p class="dim">Текст недоступен</p><br><a class="btn" style="color:#fff;text-decoration:none" target="_blank" rel="noopener" href="https://genius.com/search?q=${encodeURIComponent(`${t.artist} ${t.title}`)}">Открыть в Genius</a></div>`;
  }
  if (mode === 'video') {
    stage.innerHTML = empty('Ищу клип…');
    let id = clips[t.id];
    const manual = `<button class="btn" data-act="pastelink">${icon('plus')}Вставить ссылку</button>`;
    try { id ||= await api.youtubeId(t); } catch { id = null; }
    if (engine.track !== t || mode !== 'video' || !stage.isConnected) return;
    if (!id) {
      stage.innerHTML = `<div style="text-align:center"><p class="dim">Клип не нашёлся. Найдите его на YouTube и вставьте ссылку: она запомнится.</p><br><a class="btn" style="color:#fff;text-decoration:none" target="_blank" rel="noopener" href="https://www.youtube.com/results?search_query=${encodeURIComponent(`${t.artist} ${t.title}`)}">Искать на YouTube</a> ${manual}</div>`;
      return;
    }
    clipFor = t.id;
    ytReady ||= new Promise((res, rej) => {
      window.onYouTubeIframeAPIReady = res;
      const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api';
      s.onerror = () => { ytReady = null; rej(); }; document.head.append(s);
    });
    try { await ytReady; } catch { stage.innerHTML = empty('YouTube недоступен. Слушайте в режиме аудио.'); return; }
    if (engine.track !== t || mode !== 'video' || !stage.isConnected) return;
    const at = t.source === 'preview' ? 0 : audio.currentTime;
    engine.pause();
    stage.innerHTML = '<div class="video"><div id="yt"></div></div>';
    yt = new YT.Player('yt', { videoId: id, playerVars: { start: Math.floor(at), autoplay: 1, playsinline: 1 },
      events: { onStateChange: e => { if (e.data === 0) clipNext(); }, onError: () => { stage.innerHTML = empty('Клип недоступен в вашем регионе. Вернитесь к аудио.'); yt = null; } } });
  }
  if (mode === 'visual') visual(stage);
}
// Настоящий анализ звука только для локальных файлов и не на iOS: иначе звук в фоне или с чужих серверов пропадает.
let analyser, vizEl;
function visual(stage) {
  stage.innerHTML = '<canvas id="viz" width="600" height="240"></canvas>';
  const c = $('#viz').getContext('2d');
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!ios && !analyser && audio.captureStream && engine.track.source === 'local') {
    try {
      vizCtx = new AudioContext(); analyser = vizCtx.createAnalyser(); analyser.fftSize = 128;
    } catch {}
  }
  let srcFor = null, data = new Uint8Array(64);
  const loop = t => {
    if (analyser && engine.track?.source === 'local' && !audio.paused && srcFor !== audio.src) {
      try { vizEl?.disconnect(); vizEl = vizCtx.createMediaStreamSource(audio.captureStream()); vizEl.connect(analyser); vizCtx.resume(); srcFor = audio.src; } catch { analyser = null; }
    }
    const real = analyser && srcFor;
    if (real) analyser.getByteFrequencyData(data);
    c.clearRect(0, 0, 600, 240); c.fillStyle = '#fff';
    for (let i = 0; i < 40; i++) {
      const v = real ? data[i] / 255 : audio.paused ? .03 : .2 + .5 * Math.abs(Math.sin(t / 260 + i * .55) * Math.sin(t / 610 + i * .2));
      const h = Math.max(4, v * 220);
      c.globalAlpha = .35 + v * .65;
      c.beginPath(); c.roundRect(i * 15 + 3, 120 - h / 2, 8, h, 4); c.fill();
    }
    vizRaf = requestAnimationFrame(loop);
  };
  vizRaf = requestAnimationFrame(loop);
}
// свайп по обложке ±10 с, двойной тап слева/справа
function gestures(el) {
  let x0 = null, lastTap = 0;
  el.addEventListener('pointerdown', e => x0 = e.clientX);
  el.addEventListener('pointerup', e => {
    if (x0 === null) return;
    const dx = e.clientX - x0; x0 = null;
    if (Math.abs(dx) > 50) return jumpBy(dx > 0 ? 10 : -10);
    if (Date.now() - lastTap < 300) { const r = el.getBoundingClientRect(); jumpBy(e.clientX < r.left + r.width / 2 ? -10 : 10); lastTap = 0; }
    else lastTap = Date.now();
  });
}
const jumpBy = s => { engine.seek(audio.currentTime + s); toast(`${s > 0 ? '+' : '−'}10 сек`); };

function tick() {
  const d = engine.duration, c = audio.currentTime, pct = d ? Math.min(100, c / d * 100) : 0;
  const bar = $('.bar', mini); if (bar) bar.style.width = `${pct}%`;
  const hp = $('#hpos'); if (hp) hp.style.width = `${pct}%`;
  if (!player.classList.contains('open')) return;
  const pos = $('#seek .pos'); if (pos && !seeking) pos.style.width = `${pct}%`;
  const b = audio.buffered, buf = $('#seek .buf'); if (buf && b.length && d) buf.style.width = `${b.end(b.length - 1) / d * 100}%`;
  const tc = $('#tc'); if (tc) { if (!seeking) tc.textContent = fmt(c); if (d) $('#td').textContent = fmt(d); }
  if (lines && mode === 'lyrics') {
    let i = lines.findIndex(l => l.time > c + .2); i = (i < 0 ? lines.length : i) - 1;
    if (i !== activeLine) {
      activeLine = i;
      const ps = $$('.lyrics p');
      ps.forEach((p, k) => p.className = k === i ? 'now' : Math.abs(k - i) === 1 || (i < 0 && k < 3) ? 'near' : '');
      const box = $('.lyrics'), p = ps[i];
      if (box && p) box.scrollTo({ top: p.offsetTop - box.clientHeight / 2 + p.clientHeight / 2, behavior: 'smooth' });
    }
  }
}
let seeking = false;
player.addEventListener('pointerdown', e => {
  const bar = e.target.closest('#seek');
  if (!bar) return;
  seeking = true; bar.setPointerCapture(e.pointerId);
  const at = ev => { const r = bar.getBoundingClientRect(); return Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)); };
  const move = ev => {
    $('.pos', bar).style.width = `${at(ev) * 100}%`;
    if (engine.duration) $('#tc').textContent = fmt(at(ev) * engine.duration);
  };
  // шторка уведомлений или блокировка отменяют касание (pointercancel) — ползунок не должен застревать
  const stop = () => { bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up); bar.removeEventListener('pointercancel', stop); seeking = false; tick(); };
  const up = ev => { const to = at(ev) * engine.duration; if (engine.duration) engine.seek(to); stop(); };
  move(e); bar.addEventListener('pointermove', move); bar.addEventListener('pointerup', up); bar.addEventListener('pointercancel', stop);
});
// свайп по карточке: влево — следующий трек, вправо — предыдущий, вверх (мини-плеер) — открыть
let swiped = 0;
function skipTo(step) {
  if (step > 0) return engine.next();
  if (engine.index > 0) return engine.jump(engine.index - 1);
  engine.seek(0); toast('Это первый трек в очереди');
}
function swipeTrack(root, pick, up) {
  let x0 = null, y0 = 0, el = null, side = false;
  root.addEventListener('pointerdown', e => { el = pick(e.target); if (!el) return; x0 = e.clientX; y0 = e.clientY; side = false; });
  root.addEventListener('pointermove', e => {
    if (x0 === null) return;
    const dx = e.clientX - x0;
    if (!side && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(e.clientY - y0)) side = true;
    if (side) { el.style.transition = 'none'; el.style.transform = `translateX(${dx * .6}px)`; el.style.opacity = 1 - Math.min(Math.abs(dx) / 400, .5); }
  });
  const end = e => {
    if (x0 === null) return;
    const dx = e.clientX - x0, dy = e.clientY - y0; x0 = null;
    el.style.transition = 'transform .25s, opacity .25s'; el.style.transform = ''; el.style.opacity = '';
    if (side) {
      swiped = Date.now();
      if (e.type === 'pointerup' && Math.abs(dx) > 60) skipTo(dx < 0 ? 1 : -1);
    } else if (up && e.type === 'pointerup' && dy < -30) up();
  };
  root.addEventListener('pointerup', end); root.addEventListener('pointercancel', end);
  // после свайпа не считаем это нажатием
  root.addEventListener('click', e => { if (Date.now() - swiped < 350) { e.stopPropagation(); e.preventDefault(); } }, true);
}
swipeTrack(mini, () => mini, () => openPlayer());
swipeTrack(screen, t => t.closest('.nowhero .trow'));
// после возвращения из фона сразу выравниваем полоску и кнопки
const resync = () => { if (document.hidden) return; seeking = false; tick(); };
document.addEventListener('visibilitychange', resync);
addEventListener('pageshow', resync);
addEventListener('focus', resync);
// timeupdate приходит редко (а на iPhone после фона может молчать) — пока играет, двигаем полоску сами
let frame = 0, drawnAt = 0;
function run(now) {
  frame = audio.paused ? 0 : requestAnimationFrame(run);
  if (now - drawnAt > 100) { drawnAt = now; tick(); }
}
const startRun = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(run); };
for (const ev of ['play', 'playing']) engine.addEventListener(ev, startRun);
document.addEventListener('visibilitychange', () => { if (!document.hidden) startRun(); });
// ведём себя как приложение: без увеличения, выделения и меню по долгому нажатию
for (const n of ['gesturestart', 'gesturechange', 'contextmenu', 'selectstart', 'dragstart'])
  document.addEventListener(n, e => { if (!e.target.closest?.('input,textarea')) e.preventDefault(); }, { passive: false });
function openPlayer() { drawPlayer(); player.classList.add('open'); tick(); }
// клип закончился — следующий трек в том же плеере; звук приложения молчит, пока идёт видео
function clipNext() {
  if (engine.index >= engine.queue.length - 1 && engine.repeat !== 'all') return;
  engine.hold = true; engine.next();
}
async function clipContinue(t) {
  if (t.id === clipFor) return;
  clipFor = t.id;
  $('.names h3', player).textContent = t.title; $('.names div', player).textContent = t.artist; $('.names div', player).dataset.name = artistNames(t.artist)[0];
  const id = clips[t.id] || await api.youtubeId(t).catch(() => null);
  if (engine.track !== t || !yt) return;
  if (id) return yt.loadVideoById(id);
  // клипа нет — продолжаем обычным звуком
  engine.hold = false; leaveStage(); mode = 'cover'; drawPlayer(); engine.play();
}
function closePlayer() { closeVideo(); player.classList.remove('open'); cancelAnimationFrame(vizRaf); }
function closeVideo() {
  if (mode !== 'video') return;
  const held = engine.hold, at = leaveStage(); mode = 'cover'; engine.hold = false;
  if (at !== undefined || held) { if (engine.track?.source !== 'preview' && at !== undefined) engine.seek(at); engine.play(); }
}

/* ---------- живой фон ---------- */
let bgN = 0;
function ambient(t) {
  const layers = $$('#bg i'), el = layers[++bgN % 2], other = layers[(bgN + 1) % 2];
  const tint = c => document.documentElement.style.setProperty('--tint', c);
  tint('#24243a');
  const set = css => { el.style.backgroundImage = css; el.classList.add('show'); other.classList.remove('show'); };
  if (!t.coverUrl) return set('linear-gradient(135deg,#334,#000)');
  const url = `url("${t.coverUrl.replace(/["\\\n]/g, '')}")`;
  const img = new Image(); img.crossOrigin = 'anonymous';
  img.onload = () => {
    try {
      const c = document.createElement('canvas'); c.width = c.height = 3;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0, 3, 3);
      const col = i => { const [r, g, b] = x.getImageData(i, i, 1, 1).data; return `rgb(${r},${g},${b})`; };
      set(`linear-gradient(150deg,${col(0)},${col(1)},${col(2)})`); tint(col(1));
    } catch { set(url); }
  };
  img.onerror = () => set(url);
  img.src = t.coverUrl;
}

/* ---------- шторки ---------- */
function openSheet(html) { sheet.innerHTML = `<div class="glass menu">${html}</div>`; sheet.classList.add('open'); }
const closeSheet = () => sheet.classList.remove('open');
let menuTrack = null, menuCtx = '';
const item = (act, ic, text, extra = '') => `<button class="item" data-act="${act}" ${extra}>${icon(ic)}${text}</button>`;
const circle = (act, ic, text, extra = '') => `<button class="circle" data-act="${act}" ${extra}><i>${icon(ic)}</i>${text}</button>`;
function trackMenu() {
  const t = menuTrack, names = artistNames(t.artist);
  openSheet(`<div class="grab"></div>
    <button class="mhead" data-act="artist" data-name="${esc(names[0])}"><img src="${cover(t)}" alt=""><span><b>${esc(t.title)}</b><span class="dim">${t.duration ? fmt(t.duration) : ''}</span></span>${icon('chev')}</button>
    <div class="hscroll chipsrow">${names.map(n => `<button class="achip" data-act="artist" data-name="${esc(n)}">${ava(n)}<span>${esc(n)}</span></button>`).join('')}</div>
    <button class="trackwave" data-act="similar"><small>Моя волна по треку</small><b class="clip">${icon('play')}${esc(t.title)}</b></button>
    <div class="circles">${circle('like', 'heart', likedIds.has(t.id) ? 'Убрать' : 'Нравится')}${t.source === 'navidrome' ? circle('download', 'download', 'Скачать') : circle('lyricsfor', 'lyrics', 'Текст')}${circle('clip', 'video', 'Клип')}</div>
    ${item('share', 'share', 'Поделиться')}${item('addpl', 'plus', 'Добавить в плейлист')}${item('playnext', 'next', 'Играть следующим')}${item('enqueue', 'queue', 'Добавить в очередь')}
    ${item('about', 'info', 'О треке')}${item('nope', 'noheart', 'Не нравится')}
    ${item('genre', 'note', 'Больше такого жанра')}${item('visualfor', 'visual', 'Визуализация')}${item('timer', 'moon', 'Таймер сна')}
    ${item('yandex', 'headphones', 'Открыть в Яндекс Музыке')}${api.cfg.sharedUrl ? item('toshared', 'people', 'В общий плейлист') : ''}
    ${menuCtx === 'pl' ? item('plremove', 'trash', 'Убрать из плейлиста') : ''}${t.source === 'local' ? item('delfile', 'trash', 'Удалить файл') : ''}`);
  needPics(names.slice(0, 4), fillAvas);
}
const SOURCES = {
  preview: 'Отрывок 30 секунд (Deezer или iTunes)',
  soundcloud: 'SoundCloud, полный трек',
  audius: 'Audius, полный трек',
  saavn: 'JioSaavn, полный трек (до 320kbps)',
  invidious: 'YouTube через Invidious, полный трек',
  navidrome: 'Ваш сервер Navidrome',
  local: 'Файл на этом устройстве',
};
// открыть плеер в нужном режиме для трека из меню
async function showMode(m) {
  closeSheet();
  if (engine.track?.id !== menuTrack.id) await engine.setQueue([menuTrack]);
  if (mode === 'video') closeVideo();
  mode = m;
  if (player.classList.contains('open')) drawPlayer(); else openPlayer();
}
async function queueSheet() {
  const hist = await recent(20);
  openSheet(`<div class="head"><h2 style="margin:0">Очередь</h2><button class="btn" data-act="qclear">${icon('trash')}Очистить</button></div>
    ${engine.track ? `<h2>Сейчас играет</h2>${rows([engine.track])}` : ''}
    <h2>Дальше</h2>${rows(engine.queue.slice(engine.index + 1), { drag: true, offset: engine.index + 1, ctx: 'queue' }) }
    <h2>История</h2>${rows(hist)}`);
}
let job = null;
const progress = () => `<h2 style="margin-top:0">Ищу треки</h2><p id="iprog">${job.done} из ${job.total} · найдено ${job.hit}</p>
  <p class="dim small">Не закрывайте приложение. Длинный список ищется несколько минут.</p><button class="btn" data-act="stopimport">Остановить</button>`;
function importSheet() {
  if (job) return openSheet(progress());
  openSheet(`<h2 style="margin-top:0">Перенести из Яндекс Музыки</h2>
    <p class="dim small">Вставьте список, по треку в строке: «Артист - Название». Или выберите файл CSV или TXT, выгруженный через TuneMyMusic или Soundiiz.</p>
    <input id="iname" class="sheetarea" style="min-height:0" placeholder="Название плейлиста" value="Из Яндекса">
    <textarea id="itext" class="sheetarea" placeholder="Кино - Группа крови"></textarea>
    <div class="row"><button class="btn" data-act="pickfile">${icon('folder')}Выбрать файл</button><button class="btn primary" data-act="runimport">${icon('search')}Найти треки</button></div>`);
}
async function runImport() {
  if (job) return;
  const { entries, skipped } = parseList($('#itext').value);
  if (!entries.length) return toast('Не вижу строк вида «Артист - Название»');
  const name = $('#iname').value.trim() || 'Из Яндекса';
  job = { done: 0, hit: 0, total: entries.length, stop: false };
  openSheet(progress());
  try {
    const { found, missing } = await matchList(entries, (done, hit) => {
      Object.assign(job, { done, hit });
      const el = $('#iprog'); if (el) el.textContent = `${done} из ${job.total} · найдено ${hit}`;
    }, () => job.stop);
    for (const t of found) await keep(t);
    const p = { id: crypto.randomUUID(), name, trackIds: [...new Set(found.map(t => t.id))], missing, imported: true, createdAt: Date.now() };
    await db.put('playlists', p);
    job = null; closeSheet();
    tab = 'library'; section = 'playlists'; openPl = p.id; sort = 'added'; await render(true);
    toast(`Найдено ${found.length} из ${entries.length}${skipped ? `, непонятных строк: ${skipped}` : ''}`);
  } catch (e) {
    job = null; closeSheet();
    toast(e.message === 'offline' ? 'Сервисы не отвечают. Проверьте сеть и попробуйте снова.' : 'Не удалось перенести список');
  }
}
// добавленные файлы встают на место отрывков и ненайденных треков
async function relink(local) {
  for (const p of await db.all('playlists')) {
    let changed = false;
    const ids = [];
    for (const id of p.trackIds) {
      const t = await db.get('tracks', id);
      const f = t?.source === 'preview' && local.find(x => matches(t, x));
      ids.push(f ? f.id : id); changed ||= !!f && f.id !== id;
    }
    const left = [];
    for (const m of p.missing || []) {
      const f = local.find(x => matches(m, x));
      if (f) { ids.push(f.id); changed = true; } else left.push(m);
    }
    if (changed) await db.put('playlists', { ...p, trackIds: [...new Set(ids)], ...(p.missing ? { missing: left } : {}) });
  }
}
async function wantedTracks() {
  const out = [];
  for (const p of await db.all('playlists')) {
    out.push(...(p.missing || []));
    for (const t of await byIds(p.trackIds)) if (t.source === 'preview') out.push(t);
  }
  return out;
}
const KEYS = [
  ['sources', 'Источники полных треков', 'SoundCloud, JioSaavn, Piped (YouTube Music), Audius работают автоматически', '', null],
  ['scClientId', 'SoundCloud client_id', 'Ключ для доступа к полным трекам SoundCloud. Как получить — см. README.', '', null],
  ['lastfmKey', 'Last.fm API key', 'Похожие треки в «Моей волне». 32 символа.', 'https://www.last.fm/api/account/create', /^[0-9a-f]{32}$/i],
  ['ytKey', 'YouTube Data API key', 'Клипы. Начинается с AIza.', 'https://console.cloud.google.com/apis/library/youtube.googleapis.com', /^AIza[\w-]{35}$/],
  ['corsKey', 'corsproxy.io key', 'Необязательно: запросы к Deezer пойдут через прокси. Добавьте домен сайта в кабинете corsproxy.', 'https://corsproxy.io/docs/get-api-key/', null],
  ['navUrl', 'Navidrome: адрес', 'Ваш сервер с музыкой, обязательно https://', 'https://www.navidrome.org/docs/installation/', /^https?:\/\/.+/],
  ['navUser', 'Navidrome: логин', '', '', null],
  ['navPass', 'Navidrome: пароль', 'Хранится только на этом устройстве.', '', null],
  ['audiusKey', 'Audius API key', 'Необязательно.', 'https://api.audius.co/plans', null],
  ['sharedUrl', 'Адрес общего плейлиста', 'Ссылка на ваш Cloudflare Worker (см. README).', '', /^https:\/\/.+/],
  ['sharedSecret', 'Пароль общего плейлиста', 'Тот же, что SECRET в воркере.', '', null],
];
async function saveKeys() {
  for (const i of $$('input[data-k]', screen)) api.cfg[i.dataset.k] = i.value.trim();
  await pref.set('cfg', { ...api.cfg }); cache.clear();
}
async function checkKey(k) {
  const v = api.cfg[k], f = KEYS.find(x => x[0] === k);
  if (!v) return 'Поле пустое';
  if (f[4] && !f[4].test(v)) return `Не похоже на этот ключ: в нём ${v.length} симв. ${f[2]}`;
  if (k.startsWith('nav')) {
    if (!nav.enabled()) return 'Заполните адрес, логин и пароль';
    try { await nav.ping(); return '✓ Сервер отвечает'; }
    catch (e) { return e.name === 'TypeError' ? 'Нет связи. Нужен адрес https://, доступный с этого устройства' : `Ошибка: ${e.message}`; }
  }
  try {
    let url;
    if (k === 'lastfmKey') url = `https://ws.audioscrobbler.com/2.0/?method=chart.getTopTracks&limit=1&format=json&api_key=${encodeURIComponent(v)}`;
    else if (k === 'ytKey') url = `https://www.googleapis.com/youtube/v3/videos?part=id&id=dQw4w9WgXcQ&key=${encodeURIComponent(v)}`;
    else if (k === 'sharedUrl') url = v;
    else if (k === 'corsKey') url = api.corsUrl('https://api.deezer.com/chart/0/tracks?limit=1');
    else return 'Сохранено. Этот ключ приложение проверить не может';
    const r = await fetch(url, { signal: AbortSignal.timeout(9000) });
    const d = await r.json();
    return r.ok && !d.error ? '✓ Работает' : 'Сервис отклонил. Проверьте значение и ограничения ключа';
  } catch { return 'Нет ответа от сервиса. Проверьте сеть'; }
}
function addToPlaylist() {
  db.all('playlists').then(pls => openSheet(`<h2 style="margin-top:0">В плейлист</h2>${item('plcreateadd', 'plus', 'Новый плейлист')}${pls.map(p => item('pladd', 'playlist', esc(p.name), `data-id="${p.id}"`)).join('')}`));
}
async function createPlaylist(trackIds = []) {
  const name = prompt('Название плейлиста')?.trim();
  if (!name) return;
  await db.put('playlists', { id: crypto.randomUUID(), name, description: '', trackIds, createdAt: Date.now(), isShared: false });
  toast('Плейлист создан');
}
const keep = async t => db.put('tracks', { ...(await db.get('tracks', t.id)), ...t });
async function toggleLike(t) {
  if (likedIds.has(t.id)) { taste.bump(t.artist, -3); likedIds.delete(t.id); await db.del('liked', t.id); }
  else { taste.bump(t.artist, 3); await keep(t); likedIds.add(t.id); await db.put('liked', { trackId: t.id, addedAt: Date.now() }); }
}

/* ---------- таймер сна ---------- */
let sleepAt = 0, sleepEnd = false;
function checkSleep() {
  if (sleepAt && Date.now() >= sleepAt) { sleepAt = 0; engine.pause(); toast('Таймер сна: пауза'); }
  // «до конца трека»: останавливаемся за долю секунды до конца, чтобы не начался следующий
  if (sleepEnd && audio.duration - audio.currentTime < .6) { sleepEnd = false; engine.pause(); toast('Таймер сна: пауза'); }
}
setInterval(checkSleep, 5000);
function sleepSheet() {
  const left = sleepAt ? `Осталось ${Math.ceil((sleepAt - Date.now()) / 60000)} мин` : sleepEnd ? 'До конца трека' : 'Выключен';
  openSheet(`<h2 style="margin-top:0">Таймер сна</h2><p class="dim">${left}</p>${[15, 30, 45, 60].map(m => item('sleep', 'history', `${m} минут`, `data-m="${m}"`)).join('')}${item('sleep', 'note', 'До конца трека', 'data-m="end"')}${item('sleep', 'close', 'Выключить', 'data-m="0"')}`);
}

/* ---------- резервная копия (без ключей и без аудиофайлов) ---------- */
async function exportData() {
  const [tracks, liked, playlists] = await Promise.all(['tracks', 'liked', 'playlists'].map(s => db.all(s)));
  const file = new File([JSON.stringify({ app: 'flux', artists: [...chosen.values()], tracks: tracks.filter(t => t.source !== 'local').map(t => t.source === 'navidrome' ? { ...t, coverUrl: '', audioUrl: '' } : t), liked: liked.filter(l => !l.trackId.startsWith('local-')), playlists: playlists.map(p => ({ ...p, trackIds: p.trackIds.filter(id => !id.startsWith('local-')) })) })], 'flux-backup.json', { type: 'application/json' });
  try {
    if (navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file] });
  } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
async function importData(file) {
  const d = JSON.parse(await file.text());
  if (d.app !== 'flux') throw new Error('format');
  const okId = v => typeof v === 'string' && v.length < 300 && !/["<>&]/.test(v);
  const https = v => typeof v === 'string' && v.startsWith('https://') ? v : '';
  for (const t of d.tracks || []) if (okId(t.id) && typeof t.title === 'string' && typeof t.artist === 'string')
    await db.put('tracks', { ...t, album: String(t.album || ''), coverUrl: https(t.coverUrl), audioUrl: https(t.audioUrl) });
  for (const l of d.liked || []) if (okId(l.trackId)) await db.put('liked', { trackId: l.trackId, addedAt: +l.addedAt || Date.now() });
  for (const p of d.playlists || []) if (okId(p.id) && Array.isArray(p.trackIds))
    await db.put('playlists', { id: p.id, name: String(p.name || 'Плейлист'), description: '', trackIds: p.trackIds.filter(okId), createdAt: +p.createdAt || Date.now(), isShared: false,
      ...(p.imported ? { imported: true, missing: (Array.isArray(p.missing) ? p.missing : []).filter(m => typeof m?.artist === 'string' && typeof m.title === 'string') } : {}) });
  likedIds = new Set((await db.all('liked')).map(x => x.trackId));
  for (const a of d.artists || []) if (typeof a.name === 'string' && a.name) chosen.set(akeyOf(a.name), { name: a.name, id: +a.id || 0, picture: https(a.picture) });
  await saveChosen();
}

/* ---------- перетаскивание ---------- */
document.addEventListener('pointerdown', e => {
  const h = e.target.closest('.drag-h');
  if (!h) return;
  const row = h.closest('.track'), box = row.parentElement, from = [...box.children].indexOf(row);
  row.classList.add('dragging'); e.preventDefault();
  const move = ev => {
    const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.track');
    if (over && over !== row && over.parentElement === box) over[over.offsetTop > row.offsetTop ? 'after' : 'before'](row);
  };
  const up = async () => {
    removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
    row.classList.remove('dragging');
    const to = [...box.children].indexOf(row);
    if (to === from) return;
    if (sheet.contains(box)) { engine.move(engine.index + 1 + from, engine.index + 1 + to); queueSheet(); }
    else if (openPl) {
      const p = await db.get('playlists', openPl);
      const [x] = p.trackIds.splice(from, 1); p.trackIds.splice(to, 0, x);
      await db.put('playlists', p); render();
    }
  };
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
});

/* ---------- смахивание вниз ---------- */
function swipeDown(root, box, close) {
  let y0 = null, dy = 0;
  root.addEventListener('touchstart', e => {
    const b = box();
    y0 = b && b.scrollTop <= 0 && !e.target.closest('#seek,.lyrics,.drag-h,input,textarea') ? e.touches[0].clientY : null; dy = 0;
  }, { passive: true });
  root.addEventListener('touchmove', e => {
    if (y0 === null) return;
    dy = e.touches[0].clientY - y0;
    if (dy > 0) { box().style.transform = `translateY(${dy}px)`; box().style.transition = 'none'; e.preventDefault(); }
  }, { passive: false });
  const end = () => {
    if (y0 === null) return;
    const b = box(); y0 = null;
    if (b) { b.style.transform = ''; b.style.transition = ''; }
    if (dy > 110) close();
  };
  root.addEventListener('touchend', end); root.addEventListener('touchcancel', end);
}
swipeDown(sheet, () => sheet.firstElementChild, () => closeSheet());
swipeDown(player, () => player, () => closePlayer());
screen.addEventListener('scroll', heroState, { passive: true });

/* ---------- действия ---------- */
let plName = '';
function contextName() {
  if (tab === 'library' && section === 'liked') return 'Плейлист «Мне нравится»';
  if (tab === 'library' && openPl) return `Плейлист «${plName}»`;
  if (tab === 'artist') return artist;
  return '';
}
const actions = {
  tab: el => { tab = el.dataset.t; trail = []; openPl = null; section = ''; render(true); },
  secback: () => { section = ''; openPl = null; render(true); },
  settings: () => { tab = 'settings'; render(true); },
  tune: () => tuneSheet(),
  wset: async el => {
    const w = await pref.get('waveCfg', {}), { k, v } = el.dataset;
    w[k] = w[k] === v ? '' : v;
    await pref.set('waveCfg', w); tuneSheet();
  },
  artist: el => goArtist(el.dataset.name),
  artistback: () => backArtist(),
  playartist: () => { const l = artistList(); l.length ? engine.setQueue(l, 0, null, artist) : toast('Треки ещё загружаются'); },
  artistmix: () => { const l = artistList().sort(() => Math.random() - .5); l.length ? engine.setQueue(l, 0, null, artist) : toast('Треки ещё загружаются'); },
  artistwave: async () => {
    const l = artistList();
    if (!l.length) return toast('Треки ещё загружаются');
    await startWave(l[Math.floor(Math.random() * Math.min(l.length, 5))]);
  },
  likeartist: async () => {
    const k = akeyOf(artist);
    if (chosen.has(k)) { chosen.delete(k); toast('Убрано из волны'); }
    else { chosen.set(k, { name: artist, id: artistData?.info?.id || 0, picture: artistData?.info?.picture || '' }); toast('Добавлено: волна будет учитывать этого артиста'); }
    await saveChosen(); $('#alike').innerHTML = likeArtist();
  },
  album: el => albumSheet(el.dataset.id),
  shareartist: async () => {
    const text = `${artist} — https://music.yandex.ru/search?text=${encodeURIComponent(artist)}`;
    try { navigator.share ? await navigator.share({ text }) : (await navigator.clipboard.writeText(text), toast('Скопировано')); } catch {}
  },
  timer: () => sleepSheet(),
  sleep: el => {
    const m = el.dataset.m;
    sleepEnd = m === 'end'; sleepAt = +m ? Date.now() + m * 60000 : 0;
    closeSheet(); toast(m === '0' ? 'Таймер выключен' : 'Таймер включён');
  },
  backup: () => exportData(),
  restore: () => $('#backup').click(),
  pick: () => { tab = 'pick'; found = null; pickQ = ''; render(true); },
  skip: async () => { await saveChosen(); await pref.set('onboarded', true); tab = 'home'; render(true); },
  pickone: el => {
    const { name, id, pic } = el.dataset, k = akeyOf(name);
    chosen.has(k) ? chosen.delete(k) : chosen.set(k, { name, id: +id || 0, picture: pic });
    el.classList.toggle('on', chosen.has(k)); saveChosen();
    const go = $('.pickgo'); go.disabled = chosen.size < 3; go.textContent = pickButton();
  },
  pickgo: async () => { await saveChosen(); await pref.set('onboarded', true); await pref.set('waveCfg', {}); tab = 'home'; await render(true); startWave(); },
  stopwave: () => { engine.wave = null; engine.queue = engine.queue.slice(0, engine.index + 1); drawPlayer(); render(); toast('Волна выключена'); },
  likedwave: async () => {
    if (!(await likedTracks()).length) return toast('Сначала отметьте несколько треков сердечком');
    await pref.set('waveCfg', { kind: 'fav' }); startWave();
  },
  resettaste: async () => { await taste.reset(); await pref.set('disliked', []); skips.clear(); toast('Вкусы сброшены'); },
  pastelink: async () => {
    const id = api.parseYouTube(prompt('Вставьте ссылку на клип YouTube'));
    if (!id) return toast('Это не ссылка на YouTube');
    clips[engine.track.id] = id; await pref.set('clips', clips); drawStage();
  },
  wgo: () => { closeSheet(); render(); startWave(); },
  sec: el => { tab = 'library'; section = el.dataset.s; openPl = null; render(true); },
  cat: el => { cat = el.dataset.c; $$('[data-act=cat]').forEach(b => b.classList.toggle('on', b === el)); search(); },
  q: el => { query = el.dataset.q; if (el.dataset.cat) cat = el.dataset.cat; render(); },
  sort: el => { sort = el.dataset.k; render(); },
  playrow: el => {
    const box = el.closest('[data-list]'), list = lists.get(+box.dataset.list);
    if (sheet.contains(box)) {
      const ctx = el.dataset.ctx;
      if (ctx.startsWith('album:')) { closeSheet(); return engine.setQueue(list, +el.dataset.i, null, `Альбом «${ctx.slice(6)}»`); }
      const t = list[+el.dataset.i], i = engine.queue.findIndex(x => x.id === t.id);
      closeSheet(); return i >= 0 ? engine.jump(i) : engine.setQueue([t]);
    }
    engine.setQueue(list, +el.dataset.i, null, contextName());
  },
  menu: el => { menuTrack = lists.get(+el.closest('[data-list]').dataset.list)[+el.dataset.i]; menuCtx = el.closest('.track').querySelector('.main').dataset.ctx; trackMenu(); },
  open: openPlayer, closeplayer: closePlayer, queue: queueSheet,
  reveal: el => { const i = $(`#s-${el.dataset.k}`); i.type = i.type === 'password' ? 'text' : 'password'; },
  check: async el => {
    const k = el.dataset.k; await saveKeys();
    $(`#st-${k}`).textContent = 'Проверяю…';
    const msg = await checkKey(k), out = $(`#st-${k}`);
    if (out) out.textContent = msg;
  },
  toggle: () => engine.toggle(), next: () => engine.next(), prev: () => engine.previous(),
  shuffle: el => { engine.toggleShuffle(); el.classList.toggle('on', engine.shuffle); },
  repeat: el => {
    engine.cycleRepeat(); el.classList.toggle('on', engine.repeat !== 'off');
    el.innerHTML = icon(engine.repeat === 'one' ? 'repeat1' : 'repeat'); animate(el);
    toast({ off: 'Без повтора', all: 'Повтор очереди', one: 'Повтор трека' }[engine.repeat]);
  },
  mode: el => {
    const m = el.dataset.m;
    if (mode === 'video') closeVideo(); else mode = 'cover';
    mode = el.classList.contains('on') ? 'cover' : m;
    $$('[data-act=mode]').forEach(b => b.classList.toggle('on', b.dataset.m === mode));
    drawStage();
  },
  line: el => engine.seek(lines[+el.dataset.i].time),
  like: async el => {
    const inSheet = sheet.contains(el), t = inSheet ? menuTrack : engine.track;
    await toggleLike(t);
    if (inSheet) { closeSheet(); drawMini(); } else {
      $$('[data-act=like] .ic').forEach(i => i.classList.toggle('filled', likedIds.has(t.id))); animate(el);
      if (likedIds.has(t.id)) { el.classList.add('burst'); setTimeout(() => el.classList.remove('burst'), 650); }
    }
    if (tab === 'library') render();
  },
  dislike: async () => {
    const t = engine.track, d = await pref.get('disliked', []);
    await pref.set('disliked', [...new Set([...d, t.id])]); taste.bump(t.artist, -4); toast('Больше не предложу в волне'); engine.next();
  },
  addpl: el => { if (!sheet.contains(el)) menuTrack = engine.track; addToPlaylist(); },
  pladd: async el => {
    const p = await db.get('playlists', el.dataset.id); await keep(menuTrack);
    if (!p.trackIds.includes(menuTrack.id)) p.trackIds.push(menuTrack.id);
    await db.put('playlists', p); closeSheet(); toast('Добавлено'); render();
  },
  plcreateadd: async () => { await keep(menuTrack); await createPlaylist([menuTrack.id]); closeSheet(); render(); },
  plnew: async () => { await createPlaylist(); render(); },
  plopen: el => { tab = 'library'; section = 'playlists'; openPl = el.dataset.id; sort = 'added'; render(true); },
  plback: () => { openPl = null; render(true); },
  plrename: async () => { const p = await db.get('playlists', openPl), n = prompt('Название', p.name)?.trim(); if (n) { p.name = n; await db.put('playlists', p); render(); } },
  pldel: async () => { if (confirm('Удалить плейлист?')) { await db.del('playlists', openPl); openPl = null; render(); } },
  plremove: async () => { const p = await db.get('playlists', openPl); p.trackIds = p.trackIds.filter(x => x !== menuTrack.id); await db.put('playlists', p); closeSheet(); render(); },
  playnext: () => {
    closeSheet();
    if (!engine.track) return engine.setQueue([menuTrack]);
    engine.queue.splice(engine.index + 1, 0, menuTrack); toast('Сыграет следующим');
  },
  wave: () => startWave(),
  playliked: async () => engine.setQueue(await likedTracks(), 0, null, 'Плейлист «Мне нравится»'),
  mix: async el => {
    toast('Включаю микс…');
    const l = await api.audiusTrending(el.dataset.g).catch(() => []);
    l.length ? engine.setQueue(l) : toast('Микс сейчас недоступен. Проверьте сеть.');
  },
  similar: () => { closeSheet(); startWave(menuTrack); },
  genre: async () => {
    closeSheet();
    if (!menuTrack.genre) return toast('У этого трека не указан жанр');
    const l = await api.audiusTrending(menuTrack.genre).catch(() => []);
    l.length ? engine.setQueue(l) : toast('В этом жанре ничего не нашлось');
  },
  toshared: async () => { closeSheet(); try { await api.shared.add(menuTrack.source === 'navidrome' ? { ...menuTrack, coverUrl: '' } : menuTrack); toast('Добавлено в общий плейлист'); } catch { toast('Не удалось. Проверьте адрес и пароль.'); } },
  share: async () => {
    const text = `${menuTrack.artist} — ${menuTrack.title}`; closeSheet();
    try { navigator.share ? await navigator.share({ text }) : (await navigator.clipboard.writeText(text), toast('Скопировано')); } catch {}
  },
  delfile: async () => { await Promise.all([db.del('files', menuTrack.id), db.del('liked', menuTrack.id), db.del('tracks', menuTrack.id)]); likedIds.delete(menuTrack.id); closeSheet(); render(); },
  qclear: () => { engine.queue = engine.track ? [engine.track] : []; engine.index = 0; engine.wave = null; queueSheet(); },
  import: () => $('#file').click(),
  gallery: () => openSheet(`<h2 style="margin-top:0">Иконки — нажмите</h2><div class="grid" style="grid-template-columns:repeat(4,1fr)">${names.map(n => `<button class="btn" data-act="noop" style="flex-direction:column;padding:14px 2px">${icon(n)}<span class="small dim">${n}</span></button>`).join('')}</div>`),
  yandex: () => { closeSheet(); window.open(yandex(menuTrack.artist, menuTrack.title), '_blank', 'noopener'); },
  output: async () => {
    if (await pickOutput(audio) === 'none') toast('Выберите наушники в Пункте управления iPhone');
  },
  importlist: () => importSheet(),
  pickfile: () => $('#listfile').click(),
  runimport: () => runImport(),
  stopimport: () => { if (job) job.stop = true; },
  curmenu: () => { menuTrack = engine.track; menuCtx = ''; trackMenu(); },
  sharecur: () => { menuTrack = engine.track; actions.share(); },
  trackwave: () => { closePlayer(); startWave(engine.track); },
  usual: async () => { await pref.set('waveCfg', {}); startWave(); },
  lyricsfor: () => showMode('lyrics'),
  clip: () => showMode('video'),
  visualfor: () => showMode('visual'),
  enqueue: () => { closeSheet(); if (!engine.track) return engine.setQueue([menuTrack]); engine.append([menuTrack]); toast('Добавлено в очередь'); },
  about: () => openSheet(`<div class="grab"></div><h2 style="margin-top:0">${esc(menuTrack.title)}</h2>${[['Исполнитель', menuTrack.artist], ['Альбом', menuTrack.album], ['Жанр', menuTrack.genre], ['Длительность', menuTrack.duration ? fmt(menuTrack.duration) : ''], ['Источник', SOURCES[menuTrack.source]]]
    .filter(x => x[1]).map(([k, v]) => `<p><span class="dim small">${k}</span><br>${esc(v)}</p>`).join('')}`),
  nope: async () => {
    closeSheet();
    const d = await pref.get('disliked', []);
    await pref.set('disliked', [...new Set([...d, menuTrack.id])]); taste.bump(menuTrack.artist, -4); toast('Больше не предложу в волне');
    if (engine.track?.id === menuTrack.id) engine.next();
  },
  download: async () => {
    const t = menuTrack; closeSheet(); toast('Скачиваю…');
    try {
      const r = await fetch(nav.streamUrl(t)), blob = await r.blob();
      if (!r.ok || /json|xml/.test(blob.type)) throw new Error('server');
      const meta = { ...t, id: `local-${t.id}`, source: 'local', coverUrl: '', audioUrl: '' };
      delete meta.navId;
      await db.put('files', { id: meta.id, meta, blob }); await keep(meta); toast('Скачано: играет без интернета');
    } catch { toast('Не удалось скачать с сервера'); }
  },
  noop: () => {},
};
document.addEventListener('click', e => {
  if (e.target.closest('[data-act]')) engine.unlock();
  if (e.target === sheet) return closeSheet();
  const el = e.target.closest('[data-act]');
  if (!el) return;
  animate(el);
  // даём анимации стартовать перед перерисовкой
  const act = el.dataset.act;
  if (['tab', 'sec', 'secback', 'settings', 'artistback', 'plopen', 'plback', 'closeplayer'].includes(act)) setTimeout(() => actions[act](el), 120);
  else actions[act]?.(el);
});
document.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') { const b = e.target.closest('button'); if (b && !b.contains(e.relatedTarget)) animate(b); } });

screen.addEventListener('change', async e => { if (e.target.matches('input[data-k]')) { await saveKeys(); toast('Сохранено'); } });
$('#backup').addEventListener('change', async e => {
  try { await importData(e.target.files[0]); toast('Коллекция восстановлена'); render(); }
  catch { toast('Это не копия Flux'); }
  e.target.value = '';
});
$('#file').addEventListener('change', async e => {
  const wanted = await wantedTracks(), added = [];
  for (const f of e.target.files) {
    const [a, ...rest] = f.name.replace(/\.[^.]+$/, '').split(' - ');
    const tags = await readTags(f);
    let artist = tags.artist || (rest.length ? a.trim() : 'Неизвестный исполнитель'), title = tags.title || (rest.length ? rest.join(' - ') : a).trim();
    // если файл есть в перенесённом списке, берём подписи оттуда
    const hit = wanted.find(w => matches(w, { artist, title }) || fileMatches(w, f.name));
    if (hit) ({ artist, title } = hit);
    const meta = { id: `local-${api.slug(artist, title)}`, title, artist, album: tags.album || '', genre: tags.genre || '', duration: 0, coverUrl: tags.picture ? await smallCover(tags.picture) : '', source: 'local' };
    try { await db.put('files', { id: meta.id, meta, blob: f }); await keep(meta); added.push(meta); }
    catch { toast('Не хватило места на устройстве'); break; }
  }
  e.target.value = '';
  await relink(added);
  if (!(tab === 'library' && openPl)) { tab = 'library'; section = 'files'; }
  render(true); toast(`Добавлено файлов: ${added.length}`);
});
$('#listfile').addEventListener('change', async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f || !$('#itext')) return;
  const buf = await f.arrayBuffer();
  let text = new TextDecoder().decode(buf);
  if (text.includes('\uFFFD')) text = new TextDecoder('windows-1251').decode(buf); // файл из Excel
  $('#itext').value = text;
});

engine.addEventListener('track', e => {
  if (mode === 'video' && engine.hold && yt) { drawMini(); ambient(e.detail); return void clipContinue(e.detail); }
  if (mode === 'video') { leaveStage(); mode = 'cover'; }
  engine.hold = false;
  drawMini(); ambient(e.detail);
  if (player.classList.contains('open')) drawPlayer();
  if (tab === 'home') redrawHero();
  $$('.track[data-id]').forEach(r => r.classList.toggle('cur', r.dataset.id === e.detail.id));
});
engine.addEventListener('queue', () => { if (sheet.classList.contains('open') && $('[data-act=qclear]', sheet)) queueSheet(); });
engine.addEventListener('fail', e => toast(e.detail));
const skips = new Map();
engine.addEventListener('leave', e => {
  const { track, ratio } = e.detail;
  if (!isFinite(ratio)) return;
  if (ratio > .8) taste.bump(track.artist, 1);
  else if (ratio < .3) {
    taste.skipTrack(track.id);
    taste.bump(track.artist, -1);
    const n = (skips.get(track.artist) || 0) + 1; skips.set(track.artist, n);
    // два быстрых пропуска подряд — убираем артиста из того, что ещё впереди
    if (n >= 2 && engine.wave) setTimeout(() => { engine.queue = engine.queue.filter((t, i) => i <= engine.index || t.artist !== track.artist); });
  }
});
engine.addEventListener('timeupdate', () => { tick(); checkSleep(); });
for (const ev of ['loadstart', 'waiting']) engine.addEventListener(ev, () => document.body.classList.toggle('loading', !audio.paused));
for (const ev of ['playing', 'canplay', 'pause']) engine.addEventListener(ev, () => document.body.classList.remove('loading'));
engine.addEventListener('progress', tick);
for (const ev of ['play', 'pause']) engine.addEventListener(ev, () => {
  document.body.classList.toggle('playing', !audio.paused);
  $('.vibe')?.classList.toggle('live', !!engine.wave && !audio.paused);
  $$('[data-pp]').forEach(b => { b.innerHTML = icon(audio.paused ? 'play' : 'pause'); animate(b); });
});
addEventListener('keydown', e => {
  if (e.target.matches('input')) return;
  if (e.code === 'Space' && engine.track) { e.preventDefault(); engine.toggle(); }
  if (e.key === 'Escape') sheet.classList.contains('open') ? closeSheet() : closePlayer();
});

let savedAt = 0;
function saveSession() {
  if (!engine.track) return;
  savedAt = Date.now();
  const from = Math.max(0, engine.index - 20), clean = t => ['navidrome', 'local'].includes(t.source) ? { ...t, coverUrl: '', audioUrl: '' } : t;
  pref.set('session', { queue: engine.queue.slice(from, engine.index + 40).map(clean), index: engine.index - from, position: audio.currentTime || 0, wave: engine.wave && { seed: engine.wave.seed }, context: engine.context });
}
engine.addEventListener('timeupdate', () => { if (!audio.paused && Date.now() - savedAt > 5000) saveSession(); });
engine.addEventListener('pause', saveSession);
engine.addEventListener('track', saveSession);
addEventListener('pagehide', saveSession);

(async () => {
  Object.assign(api.cfg, await pref.get('cfg', {}));
  likedIds = new Set((await db.all('liked')).map(x => x.trackId));
  chosen = new Map((await pref.get('artists', [])).map(a => [akeyOf(a.name), a]));
  pics = await pref.get('pics', {});
  clips = await pref.get('clips', {});
  await taste.load();
  watchOutput(audio, refreshOutput);
  if (!chosen.size && !(await pref.get('onboarded', false))) tab = 'pick';
  await render(true);
  const last = await pref.get('session');
  if (last?.queue?.length && !engine.queue.length) engine.restore(last);
  navigator.serviceWorker?.register('sw.js').catch(() => {});
  navigator.storage?.persist?.();
})();

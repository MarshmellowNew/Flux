import { db } from './db.js';
import { deezerPreview, findFull } from './api.js';
import * as nav from './navidrome.js';

export function shuffleQueue(queue, currentIndex) {
  const s = [...queue];
  const cur = s.splice(currentIndex, 1)[0];
  for (let i = s.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [s[i], s[j]] = [s[j], s[i]];
  }
  if (cur) s.unshift(cur);
  return s;
}

export class AudioEngine extends EventTarget {
  audio = new Audio();
  queue = []; index = 0; repeat = 'off'; shuffle = false; wave = null;
  #original = null; #playing = null; hold = false; #blobUrl = null; #token = 0; #fails = 0; #hist = null;

  constructor() {
    super();
    const a = this.audio;
    a.preload = 'auto';
    for (const e of ['play', 'pause', 'timeupdate', 'progress', 'loadedmetadata', 'waiting', 'playing', 'canplay', 'loadstart'])
      a.addEventListener(e, () => { this.#emit(e); if (e !== 'timeupdate' && e !== 'progress') this.#position(); });
    a.addEventListener('playing', () => { this.#fails = 0; if (this.#pending && !a.src.startsWith('data:')) { this.#remember(this.#pending); this.#pending = null; } });
    a.addEventListener('ended', () => {
      if (a.src.startsWith('data:')) return;
      if (this.#hist) db.put('history', { ...this.#hist, completed: true });
      if (this.repeat === 'one') { a.currentTime = 0; a.play(); } else this.next(true);
    });
    a.addEventListener('error', () => {
      if (!a.src || a.src.startsWith('data:')) return;
      this.#emit('fail', 'Не удалось воспроизвести трек');
      if (++this.#fails < 3) this.next(true);
    });
    // iPhone забывает или не замечает кнопки треков, назначенные до начала игры, и ставит «±10 секунд».
    // Поэтому назначаем их только после старта звука и повторяем, когда система могла их сбросить
    for (const e of ['play', 'playing', 'loadedmetadata']) a.addEventListener(e, () => this.#controls());
    a.addEventListener('playing', () => { clearTimeout(this.#late); this.#late = setTimeout(() => this.#controls(), 800); });
    const back = () => this.#controls();
    document.addEventListener('visibilitychange', back);
    addEventListener('pageshow', back);
  }
  #late = 0;
  #controls() {
    const ms = navigator.mediaSession, a = this.audio;
    if (!ms || !a.src || a.src.startsWith('data:')) return;
    const set = (k, f) => { try { ms.setActionHandler(k, f); } catch {} };
    set('seekbackward', null); set('seekforward', null);
    // снять и назначить заново: так система получает уведомление о смене набора кнопок
    for (const [k, f] of [['previoustrack', () => this.previous()], ['nexttrack', () => this.next()]]) { set(k, null); set(k, f); }
    set('play', () => this.play()); set('pause', () => this.pause());
    set('seekto', e => this.seek(e.seekTime));
    ms.playbackState = a.paused ? 'paused' : 'playing';
  }
  // iOS разрешает звук только из обработчика касания; после одной «тихой» игры можно запускать и после ожидания сети
  #unlocked = false;
  unlock() {
    if (this.#unlocked || this.audio.src) return;
    this.#unlocked = true;
    const a = this.audio;
    a.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
    a.play().then(() => { if (a.src.startsWith('data:')) a.pause(); }).catch(() => {});
  }
  async #resolve(t) {
    if (t?.source !== 'preview') return;
    const same = s => s.toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, '');

    // 1. Navidrome
    const mine = (await nav.search(t.title).catch(() => []))
      .find(x => same(x.title) === same(t.title) && same(x.artist) === same(t.artist));
    if (mine) {
      Object.assign(t, { source: 'navidrome', navId: mine.navId, suffix: mine.suffix, duration: mine.duration });
      return;
    }

    // 2. Ищем полный трек
    const full = await findFull(t).catch(() => null);
    if (!full || !full.audioUrl) return;

    // Применяем найденный источник
    if (full.source === 'soundcloud') {
      Object.assign(t, {
        source: 'soundcloud',
        soundcloudId: full.soundcloudId,
        audioUrl: full.audioUrl,
        duration: full.duration || t.duration,
      });
    } else if (full.source === 'saavn') {
      Object.assign(t, {
        source: 'saavn',
        saavnId: full.saavnId,
        audioUrl: full.audioUrl,
        duration: full.duration || t.duration,
      });    
    } else if (full.source === 'invidious') {
      Object.assign(t, {
        source: 'invidious',
        invidiousVideoId: full.invidiousVideoId,
        audioUrl: full.audioUrl,
        duration: full.duration || t.duration,
      });    
    } else if (full.source === 'audius') {
      Object.assign(t, {
        source: 'audius',
        audiusId: full.audiusId,
        audioUrl: full.audioUrl,
        duration: full.duration,
      });
    }
  }
  get track() { return this.queue[this.index]; }
  // у некоторых потоков iPhone не знает длину — тогда берём её из описания трека
  get duration() {
    const d = this.audio.duration;
    return isFinite(d) && d > 0 ? d : this.track?.duration || 0;
  }
  #emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }

  context = ''; #pending = null;
  setQueue(list, i = 0, wave = null, context = '') {
    this.queue = [...list]; this.index = i; this.wave = wave; this.context = context; this.#original = null;
    if (this.shuffle) { this.#original = [...this.queue]; this.queue = shuffleQueue(this.queue, i); this.index = 0; }
    return this.load();
  }

  // возвращаем то, что играло до закрытия приложения: на паузе и с того же места
  restore({ queue, index, position, wave, context }) {
    this.queue = queue; this.index = Math.min(index, queue.length - 1); this.wave = wave; this.context = context || '';
    return this.load(position || 0);
  }

  async load(resumeAt = null) {
    const t = this.track;
    if (!t) return;
    const token = ++this.#token;
    if (this.#playing && !this.hold) this.#emit('leave', { track: this.#playing, ratio: this.audio.currentTime / this.audio.duration });
    this.#playing = null;
    this.audio.pause();
    this.#emit('track', t);
    this.#metadata(t);
    let url = t.audioUrl;
    try {
      if (t.source === 'navidrome') {
        url = nav.enabled() ? nav.streamUrl(t) : null;
        t.coverUrl ||= nav.coverUrl(t.navId);
      } else if (t.source === 'local') {
        const f = await db.get('files', t.id);
        url = f ? URL.createObjectURL(f.blob) : null;
        t.coverUrl ||= f?.meta.coverUrl || '';
      } else if (t.source === 'preview') {
        // Сначала ищем полный трек, потом показываем
        await this.#resolve(t);
        
        if (t.source !== 'preview') {
          // Нашли полный трек — используем его
          url = t.audioUrl;
        } else {
          // Не нашли — показываем превью
          const fresh = +(t.audioUrl?.match(/exp=(\d+)/)?.[1] || 0) > Date.now() / 1000 + 90;
          url = t.deezerId && !fresh ? await deezerPreview(t.deezerId) : t.audioUrl;
        }
      }
    } catch {}
    if (token !== this.#token) return;
    if (this.#blobUrl) URL.revokeObjectURL(this.#blobUrl);
    this.#blobUrl = url?.startsWith('blob:') ? url : null;
    if (!url && resumeAt !== null) return;
    if (!url) { this.#emit('fail', 'Для этого трека нет аудио'); if (++this.#fails < 3) this.next(true); return; }
    this.audio.src = url;
    this.#playing = t;
    this.#metadata(t);
    this.#emit('track', t);
    if (resumeAt !== null) {
      this.#pending = t;
      this.audio.addEventListener('loadedmetadata', () => { if (token === this.#token && resumeAt < this.audio.duration - 2) this.audio.currentTime = resumeAt; }, { once: true });
      return;
    }
    this.#pending = null;
    if (!this.hold) await this.play();
    this.#remember(t);
    this.#resolve(this.queue[this.index + 1]); // чтобы в фоне переход был без ожидания сети
    if (this.wave && this.queue.length - this.index < 4) this.#emit('needmore');
  }

  async #remember(t) {
    const old = await db.get('tracks', t.id);
    await db.put('tracks', { ...old, ...t, lastPlayed: Date.now(), playCount: (old?.playCount || 0) + 1 });
    this.#hist = { key: `${Date.now()}-${t.id}`, trackId: t.id, playedAt: Date.now(), completed: false };
    await db.put('history', this.#hist);
  }

  #metadata(t) {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: t.title, artist: t.artist, album: t.album,
      artwork: [{ src: t.coverUrl || new URL('icons/app-512.png', location.href).href, sizes: '512x512' }],
    });
  }
  #position() {
    const a = this.audio, d = this.duration;
    if (!('mediaSession' in navigator) || !d || a.src.startsWith('data:')) return;
    try { navigator.mediaSession.setPositionState({ duration: d, position: Math.min(a.currentTime, d) }); } catch {}
  }

  play() { return this.audio.play().catch(e => { if (e.name === 'NotAllowedError') this.#emit('fail', 'Нажмите ▶, чтобы начать'); }); }
  pause() { this.audio.pause(); if (navigator.mediaSession) navigator.mediaSession.playbackState = 'paused'; }
  toggle() { this.audio.paused ? this.play() : this.pause(); }
  seek(t) { if (this.duration && isFinite(t)) this.audio.currentTime = Math.max(0, Math.min(t, this.duration)); this.#position(); }
  jump(i) { this.index = i; return this.load(); }

  next(auto = false) {
    if (this.index < this.queue.length - 1) return this.jump(this.index + 1);
    if (this.repeat === 'all' || (!auto && !this.wave)) return this.jump(0);
    if (this.wave) this.#emit('needmore', true);
  }
  previous() {
    if (this.audio.currentTime > 3) return this.seek(0);
    return this.jump(this.index ? this.index - 1 : this.repeat === 'all' ? this.queue.length - 1 : 0);
  }
  toggleShuffle() {
    this.shuffle = !this.shuffle;
    const cur = this.track;
    if (this.shuffle) { this.#original = [...this.queue]; this.queue = shuffleQueue(this.queue, this.index); this.index = 0; }
    else if (this.#original) {
      const added = this.queue.filter(t => !this.#original.includes(t));
      this.queue = [...this.#original, ...added].filter(t => this.queue.includes(t));
      this.index = Math.max(0, this.queue.indexOf(cur)); this.#original = null;
    }
    this.#emit('queue');
  }
  cycleRepeat() { this.repeat = { off: 'all', all: 'one', one: 'off' }[this.repeat]; }
  move(from, to) {
    const cur = this.track, [x] = this.queue.splice(from, 1);
    this.queue.splice(to, 0, x); this.index = this.queue.indexOf(cur);
  }
  append(list) { this.queue.push(...list); this.#emit('queue'); }
}

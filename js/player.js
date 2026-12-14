import { store } from './store.js';

const audio = document.getElementById('audio');
const subs = new Set();

export const player = {
  current: null,
  queue: [],
  index: -1,
  sleepEndsAt: 0,
  lastError: '',
  _objUrl: null,
  _sleepT: null,
  _baseVolume: 1,
  _handlersReady: false,

  on(fn) { subs.add(fn); return () => subs.delete(fn); },

  emit(evt = 'state') {
    subs.forEach((fn) => { try { fn(this, evt); } catch (e) { console.warn(e); } });
  },

  get playing() { return !audio.paused && !audio.ended; },
  get position() { return audio.currentTime || 0; },
  get duration() { const d = audio.duration; return isFinite(d) && d > 0 ? d : 0; },
  get buffering() { return this.playing && audio.readyState < 3; },

  async resolveUrl(ref) {
    if (this._objUrl) { URL.revokeObjectURL(this._objUrl); this._objUrl = null; }
    if (ref.kind !== 'station') {
      const dl = await store.getDownloadBlob(ref.id).catch(() => null);
      if (dl) { this._objUrl = URL.createObjectURL(dl); return this._objUrl; }
    }
    if (ref.kind === 'local') {
      const file = await store.getLocalBlob(ref.id);
      if (!file) throw new Error('الملف مش موجود على الجهاز');
      this._objUrl = URL.createObjectURL(file);
      return this._objUrl;
    }
    if (!ref.url) throw new Error('مفيش رابط للتشغيل');
    return ref.url;
  },

  async play(ref, queue) {
    if (!ref) return;
    if (Array.isArray(queue) && queue.length) {
      this.queue = queue.slice();
      this.index = queue.findIndex((q) => q.id === ref.id);
      if (this.index < 0) { this.queue = [ref]; this.index = 0; }
    } else if (!this.queue.some((q) => q.id === ref.id)) {
      this.queue = [ref];
      this.index = 0;
    } else {
      this.index = this.queue.findIndex((q) => q.id === ref.id);
    }
    this.current = ref;
    this.lastError = '';
    this.emit('loading');
    let url;
    try {
      url = await this.resolveUrl(ref);
    } catch (e) {
      this.lastError = e.message || 'مش قادر أشغّل ده';
      this.emit('error');
      return;
    }
    audio.pause();
    audio.src = url;
    audio.load();
    try {
      await audio.play();
    } catch (e) {
      this.lastError = ref.live ? 'المحطة مش متاحة دلوقتي' : 'مش قادر أشغّل ده';
      this.emit('error');
    }
    store.addRecent(ref);
    this.setMedia(ref);
    this.emit('track');
  },

  toggle() {
    if (!this.current) return;
    if (audio.paused) {
      audio.play().catch((e) => { this.lastError = 'مش قادر أكمل التشغيل'; this.emit('error'); });
    } else {
      audio.pause();
    }
  },

  async next(auto = false) {
    if (!this.queue.length) return;
    let i = this.index + 1;
    if (i >= this.queue.length) {
      if (auto && this.queue.length === 1) { audio.pause(); return; }
      i = 0;
    }
    await this.play(this.queue[i], this.queue);
  },

  async prev() {
    if (!this.queue.length) return;
    if (this.position > 4 && !this.current?.live) { this.seek(0); return; }
    let i = this.index - 1;
    if (i < 0) i = this.queue.length - 1;
    await this.play(this.queue[i], this.queue);
  },

  seek(t) {
    if (!this.current || this.current.live) return;
    const d = this.duration;
    if (!d) return;
    audio.currentTime = Math.max(0, Math.min(d - 0.25, t));
    this.emit('time');
  },

  stop() {
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    this.current = null;
    this.queue = [];
    this.index = -1;
    this.setSleep(0);
    this.emit('track');
  },

  setVolume(v) {
    audio.volume = Math.max(0, Math.min(1, v));
    this._baseVolume = audio.volume;
    this.emit('volume');
  },

  setSleep(minutes) {
    clearTimeout(this._sleepT);
    this._sleepT = null;
    audio.volume = this._baseVolume;
    if (!minutes) {
      this.sleepEndsAt = 0;
      this.emit('sleep');
      return;
    }
    this.sleepEndsAt = Date.now() + minutes * 60000;
    const tick = () => {
      const left = this.sleepEndsAt - Date.now();
      if (left <= 0) {
        this.sleepEndsAt = 0;
        this._sleepT = null;
        audio.volume = this._baseVolume;
        audio.pause();
        this.emit('sleep');
        this.emit('state');
        return;
      }
      if (left < 12000) audio.volume = Math.max(0.04, this._baseVolume * (left / 12000));
      this._sleepT = setTimeout(tick, 1000);
      this.emit('sleep');
    };
    tick();
  },

  setMedia(ref) {
    if (!('mediaSession' in navigator) || !window.MediaMetadata) return;
    const art = [];
    const cover = ref.cover || './icons/icon-512.png';
    try { art.push({ src: new URL(cover, location.href).href }); } catch (e) { /* ignore */ }
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: ref.title || 'نغم',
        artist: ref.artist || 'نغم',
        album: ref.album || '',
        artwork: art,
      });
    } catch (e) { /* ignore */ }
  },

  setupMediaSession() {
    if (this._handlersReady || !('mediaSession' in navigator)) return;
    this._handlersReady = true;
    const ms = navigator.mediaSession;
    const guard = (fn) => { try { ms.setActionHandler(fn[0], fn[1]); } catch (e) { /* unsupported */ } };
    guard(['play', () => audio.play().catch(() => {})]);
    guard(['pause', () => audio.pause()]);
    guard(['stop', () => audio.pause()]);
    guard(['previoustrack', () => this.prev()]);
    guard(['nexttrack', () => this.next()]);
    guard(['seekbackward', (d) => this.seek(this.position - (d && d.seekOffset ? d.seekOffset : 10))]);
    guard(['seekforward', (d) => this.seek(this.position + (d && d.seekOffset ? d.seekOffset : 10))]);
    guard(['seekto', (d) => { if (d && typeof d.seekTime === 'number') this.seek(d.seekTime); }]);
  },
};

audio.addEventListener('play', () => {
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
  player.emit('state');
});
audio.addEventListener('pause', () => {
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
  player.emit('state');
});
audio.addEventListener('timeupdate', () => player.emit('time'));
audio.addEventListener('durationchange', () => player.emit('time'));
audio.addEventListener('ended', () => player.next(true));
audio.addEventListener('error', () => {
  if (!player.current) return;
  player.lastError = player.current.live ? 'المحطة مش متاحة دلوقتي' : 'مش قادر أشغّل الملف ده';
  player.emit('error');
});

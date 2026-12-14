const DB_NAME = 'nagham';
const DB_VER = 1;
let dbp = null;

function openDB() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      if (!db.objectStoreNames.contains('blobs')) db.createObjectStore('blobs');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

async function idbGet(storeName, key) {
  const db = await openDB();
  return new Promise((res, rej) => {
    const t = db.transaction(storeName, 'readonly');
    const r = t.objectStore(storeName).get(key);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function idbPut(storeName, key, val) {
  const db = await openDB();
  return new Promise((res, rej) => {
    const t = db.transaction(storeName, 'readwrite');
    t.objectStore(storeName).put(val, key);
    t.oncomplete = () => res(true);
    t.onerror = () => rej(t.error);
  });
}
async function idbDel(storeName, key) {
  const db = await openDB();
  return new Promise((res, rej) => {
    const t = db.transaction(storeName, 'readwrite');
    t.objectStore(storeName).delete(key);
    t.oncomplete = () => res(true);
    t.onerror = () => rej(t.error);
  });
}

const DEFAULTS = {
  favorites: { tracks: [], stations: [] },
  playlists: [],
  locals: [],
  downloads: [],
  recents: [],
  positions: {},
  settings: { sleepDefault: 30, rate: 1 },
};

function uid(prefix) {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export const store = {
  data: structuredClone(DEFAULTS),

  async init() {
    try {
      const saved = await idbGet('kv', 'state');
      if (saved && typeof saved === 'object') {
        this.data = Object.assign(structuredClone(DEFAULTS), saved);
      }
    } catch (e) {
      console.warn('store: load failed', e);
    }
    const d = this.data;
    if (!d.favorites || typeof d.favorites !== 'object') d.favorites = { tracks: [], stations: [] };
    if (!Array.isArray(d.favorites.tracks)) d.favorites.tracks = [];
    if (!Array.isArray(d.favorites.stations)) d.favorites.stations = [];
    if (!d.positions || typeof d.positions !== 'object') d.positions = {};
    for (const k of ['playlists', 'locals', 'downloads', 'recents']) {
      if (!Array.isArray(d[k])) d[k] = [];
    }
    if (!d.settings || typeof d.settings !== 'object') d.settings = { sleepDefault: 30 };
    return d;
  },

  save() {
    clearTimeout(this._t);
    this._t = setTimeout(() => {
      idbPut('kv', 'state', this.data).catch((e) => console.warn('store: save failed', e));
    }, 120);
  },

  /* ---------- favorites ---------- */
  isFavTrack(id) { return this.data.favorites.tracks.some((t) => t.id === id); },
  isFavStation(id) { return this.data.favorites.stations.some((s) => s.id === id); },
  toggleTrack(ref) {
    const list = this.data.favorites.tracks;
    const i = list.findIndex((t) => t.id === ref.id);
    if (i >= 0) list.splice(i, 1); else list.unshift(ref);
    this.save();
    return i < 0;
  },
  toggleStation(ref) {
    const list = this.data.favorites.stations;
    const i = list.findIndex((t) => t.id === ref.id);
    if (i >= 0) list.splice(i, 1); else list.unshift(ref);
    this.save();
    return i < 0;
  },

  /* ---------- playlists ---------- */
  createPlaylist(name) {
    const pl = { id: uid('pl_'), name: name || 'قائمة جديدة', tracks: [], at: Date.now() };
    this.data.playlists.unshift(pl);
    this.save();
    return pl;
  },
  getPlaylist(id) { return this.data.playlists.find((p) => p.id === id); },
  addToPlaylist(id, ref) {
    const pl = this.getPlaylist(id);
    if (!pl) return false;
    if (pl.tracks.some((t) => t.id === ref.id)) return false;
    pl.tracks.push(ref);
    this.save();
    return true;
  },
  removeFromPlaylist(id, refId) {
    const pl = this.getPlaylist(id);
    if (!pl) return;
    pl.tracks = pl.tracks.filter((t) => t.id !== refId);
    this.save();
  },
  deletePlaylist(id) {
    this.data.playlists = this.data.playlists.filter((p) => p.id !== id);
    this.save();
  },

  /* ---------- local files ---------- */
  async addLocalFile(file) {
    const id = uid('loc_');
    await idbPut('blobs', id, file);
    this.data.locals.unshift({
      id,
      name: file.name,
      size: file.size,
      type: file.type || 'audio/*',
      at: Date.now(),
    });
    this.save();
    return id;
  },
  getLocalBlob(id) { return idbGet('blobs', id); },
  async removeLocal(id) {
    await idbDel('blobs', id).catch(() => {});
    this.data.locals = this.data.locals.filter((f) => f.id !== id);
    this.data.playlists.forEach((p) => { p.tracks = p.tracks.filter((t) => t.id !== id); });
    this.data.favorites.tracks = this.data.favorites.tracks.filter((t) => t.id !== id);
    this.data.recents = this.data.recents.filter((t) => t.id !== id);
    this.save();
  },

  /* ---------- offline downloads ---------- */
  isDownloaded(id) { return this.data.downloads.some((d) => d.id === id); },
  async putDownload(ref, blob) {
    await idbPut('blobs', 'dl:' + ref.id, blob);
    if (!this.isDownloaded(ref.id)) {
      this.data.downloads.unshift({ ...ref, size: blob.size, at: Date.now() });
      this.save();
    }
  },
  getDownloadBlob(id) { return idbGet('blobs', 'dl:' + id); },
  async removeDownload(id) {
    await idbDel('blobs', 'dl:' + id).catch(() => {});
    this.data.downloads = this.data.downloads.filter((d) => d.id !== id);
    this.save();
  },

  /* ---------- resume positions ---------- */
  getPosition(id) {
    const v = this.data.positions[id];
    return typeof v === 'number' && isFinite(v) ? v : 0;
  },
  setPosition(id, sec) {
    if (!id || !isFinite(sec) || sec < 1) return;
    this.data.positions[id] = Math.round(sec);
    const keys = Object.keys(this.data.positions);
    if (keys.length > 300) {
      keys.sort((a, b) => this.data.positions[a] - this.data.positions[b]);
      keys.slice(0, keys.length - 300).forEach((k) => delete this.data.positions[k]);
    }
    this.save();
  },
  clearPosition(id) { delete this.data.positions[id]; this.save(); },

  getRate() {
    const r = this.data.settings && this.data.settings.rate;
    return typeof r === 'number' && r > 0 ? r : 1;
  },
  setRate(r) { this.data.settings.rate = r; this.save(); },

  /* ---------- recents ---------- */
  addRecent(ref) {
    const list = this.data.recents.filter((r) => r.id !== ref.id);
    list.unshift({ ...ref, playedAt: Date.now() });
    this.data.recents = list.slice(0, 40);
    this.save();
  },
};

export async function requestPersistentStorage() {
  try {
    if (navigator.storage && navigator.storage.persist) {
      const already = await navigator.storage.persisted();
      if (!already) await navigator.storage.persist();
    }
  } catch (e) { /* ignore */ }
}

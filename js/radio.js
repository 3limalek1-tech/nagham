import { h, icon, clear, stationRow } from './ui.js';
import { player } from './player.js';
import { loadCatalog, catalog } from './data.js';

const MIRRORS = ['https://de1.api.radio-browser.info', 'https://all.api.radio-browser.info'];

async function api(path, params = {}) {
  const qs = new URLSearchParams(params).toString();
  let lastErr = null;
  for (const m of MIRRORS) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 12000);
      const r = await fetch(m + path + (qs ? '?' + qs : ''), { signal: ctrl.signal });
      clearTimeout(t);
      if (!r.ok) { lastErr = new Error('HTTP ' + r.status); continue; }
      return await r.json();
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('offline');
}

export const ARAB = ['EG', 'SA', 'AE', 'KW', 'QA', 'BH', 'OM', 'JO', 'LB', 'SY', 'IQ', 'PS', 'YE', 'SD', 'LY', 'TN', 'DZ', 'MA'];

export const COUNTRIES = [
  { c: 'AR', n: 'العالم العربي' }, { c: 'EG', n: 'مصر' }, { c: 'SA', n: 'السعودية' },
  { c: 'AE', n: 'الإمارات' }, { c: 'KW', n: 'الكويت' }, { c: 'QA', n: 'قطر' },
  { c: 'BH', n: 'البحرين' }, { c: 'OM', n: 'عمان' }, { c: 'JO', n: 'الأردن' },
  { c: 'LB', n: 'لبنان' }, { c: 'SY', n: 'سوريا' }, { c: 'IQ', n: 'العراق' },
  { c: 'PS', n: 'فلسطين' }, { c: 'YE', n: 'اليمن' }, { c: 'SD', n: 'السودان' },
  { c: 'LY', n: 'ليبيا' }, { c: 'TN', n: 'تونس' }, { c: 'DZ', n: 'الجزائر' },
  { c: 'MA', n: 'المغرب' }, { c: 'TR', n: 'تركيا' }, { c: 'US', n: 'أمريكا' },
  { c: 'GB', n: 'بريطانيا' }, { c: 'FR', n: 'فرنسا' }, { c: 'DE', n: 'ألمانيا' },
  { c: 'IN', n: 'الهند' }, { c: 'PK', n: 'باكستان' }, { c: 'ID', n: 'إندونيسيا' },
  { c: 'MY', n: 'ماليزيا' }, { c: '', n: 'كل العالم' },
];

export const GENRES = [
  { t: '', n: 'كل الأنواع' }, { t: 'quran', n: 'قرآن' }, { t: 'arabic', n: 'عربي' },
  { t: 'tarab', n: 'طرب' }, { t: 'shaabi', n: 'شعبي' }, { t: 'islamic', n: 'إسلامي' },
  { t: 'pop', n: 'بوب' }, { t: 'rock', n: 'روك' }, { t: 'jazz', n: 'جاز' },
  { t: 'classical', n: 'كلاسيك' }, { t: 'electronic', n: 'إلكتروني' },
  { t: 'hip hop', n: 'هيب هوب' }, { t: 'chillout', n: 'هادي' },
  { t: 'news', n: 'أخبار' }, { t: 'sport', n: 'رياضة' }, { t: 'kids', n: 'أطفال' },
];

export function norm(s) {
  return {
    id: s.stationuuid,
    name: (s.name || '').replace(/\s+/g, ' ').trim(),
    url: s.url_resolved || s.url || '',
    favicon: s.favicon || '',
    tags: (s.tags || '').split(',').filter(Boolean).slice(0, 3).join(' · '),
    country: s.country || '',
    codec: s.codec || '',
    bitrate: s.bitrate || 0,
    clicks: s.clickcount || 0,
  };
}

export function stationRef(st) {
  return {
    kind: 'station', id: st.id, title: st.name, artist: 'راديو مباشر',
    cover: /^https:/i.test(st.favicon || '') ? st.favicon : '', url: st.url, live: true,
    country: st.country, bitrate: st.bitrate, tags: st.tags,
  };
}

const state = { country: 'AR', tag: '', offset: 0, items: [], busy: false, done: false };

function chip(label, active, onClick) {
  return h('button', { class: 'chip' + (active ? ' is-active' : ''), onclick: onClick }, label);
}

function renderChips() {
  const cWrap = document.getElementById('radio-countries');
  clear(cWrap);
  COUNTRIES.forEach((c) => {
    cWrap.append(chip(c.n, state.country === c.c, () => {
      if (state.country === c.c) return;
      state.country = c.c;
      renderChips();
      load(true);
    }));
  });
  const gWrap = document.getElementById('radio-genres');
  clear(gWrap);
  GENRES.forEach((g) => {
    gWrap.append(chip(g.n, state.tag === g.t, () => {
      state.tag = g.t;
      renderChips();
      load(true);
    }));
  });
}

function featuredCard(st) {
  const cover = h('span', { class: 'album-cover logo' });
  const img = h('img', { src: st.favicon, alt: '', loading: 'lazy' });
  img.addEventListener('error', () => { img.remove(); cover.append(icon('radio', 'ph')); });
  if (/^https:/i.test(st.favicon || '')) cover.append(img); else cover.append(icon('radio', 'ph'));
  const ref = stationRef(st);
  return h('button', { class: 'album-card', onclick: () => player.play(ref, [ref]) },
    cover,
    h('div', { class: 'album-title' }, st.name),
    h('div', { class: 'album-sub' }, st.bitrate ? st.bitrate + ' kbps' : 'راديو مباشر'));
}

function renderFeatured() {
  const rail = document.getElementById('radio-featured');
  clear(rail);
  const seen = new Set();
  const items = [...(catalog.pinned || []), ...(catalog.featured || [])]
    .filter((s) => { if (seen.has(s.id)) return false; seen.add(s.id); return true; })
    .slice(0, 14);
  items.forEach((s) => rail.append(featuredCard(s)));
  if (!items.length) rail.append(h('p', { class: 'empty' }, 'المحطات المميزة هتظهر أول ما النت يشتغل.'));
}

function paint(items) {
  const list = document.getElementById('radio-list');
  clear(list);
  const refs = items.map(stationRef);
  items.forEach((s) => list.append(stationRow(s, { queue: refs })));
  document.getElementById('radio-count').textContent = items.length + ' محطة';
}

async function loadArabic() {
  const params = { limit: 45, hidebroken: 'true', order: 'clickcount', reverse: 'true' };
  if (state.tag) { params.tag = state.tag; params.tagExact = 'true'; }
  const out = [];
  for (let i = 0; i < ARAB.length; i += 6) {
    const chunk = ARAB.slice(i, i + 6);
    const res = await Promise.all(chunk.map((c) => api('/json/stations/search', { ...params, countrycode: c }).catch(() => [])));
    res.forEach((r) => { if (Array.isArray(r)) out.push(...r); });
  }
  const seen = new Set();
  return out
    .map(norm)
    .filter((s) => /^https:/i.test(s.url) && s.name && !seen.has(s.id) && seen.add(s.id))
    .sort((a, b) => b.clicks - a.clicks);
}

async function load(reset) {
  const status = document.getElementById('radio-status');
  const moreBtn = document.getElementById('radio-more');
  if (reset) { state.offset = 0; state.items = []; state.done = false; clear(document.getElementById('radio-list')); }
  if (state.busy) return;
  state.busy = true;
  moreBtn.hidden = true;
  clear(status);
  status.append(h('span', { class: 'spin' }), h('span', {}, state.country === 'AR' ? 'بيجمع محطات من كل العالم العربي…' : 'بيدوّر على محطات…'));

  try {
    let items;
    if (state.country === 'AR') {
      const all = await loadArabic();
      items = all.slice(0, 160);
      state.done = true;
    } else {
      const params = { limit: 100, offset: state.offset, hidebroken: 'true', order: 'clickcount', reverse: 'true' };
      if (state.country) params.countrycode = state.country;
      if (state.tag) { params.tag = state.tag; params.tagExact = 'true'; }
      const res = await api('/json/stations/search', params);
      items = (res || []).map(norm).filter((s) => /^https:/i.test(s.url));
      state.offset += 100;
      state.done = items.length < 30;
    }
    const known = new Set(state.items.map((s) => s.id));
    items.forEach((s) => { if (!known.has(s.id)) { known.add(s.id); state.items.push(s); } });
    state.items.sort((a, b) => (b.clicks || 0) - (a.clicks || 0));
    clear(status);
    if (!state.items.length) {
      status.append(h('span', {}, 'مفيش محطات بالفلتر ده. جرّب نوع أو بلد تاني.'));
      document.getElementById('radio-count').textContent = '';
    } else {
      paint(state.items);
      moreBtn.hidden = state.done;
    }
  } catch (e) {
    clear(status);
    status.append(h('span', {}, 'مش قادر أوصل لخدمة الراديو. اتأكد من النت وجرّب تاني.'));
  } finally {
    state.busy = false;
  }
}

export function initRadio() {
  renderChips();
  loadCatalog().then(renderFeatured);
  document.getElementById('radio-more').addEventListener('click', () => load(false));
  // first paint fast with Egypt, then merge the whole Arab world in the background
  const wanted = state.country;
  state.country = 'EG';
  load(true).then(() => {
    state.country = wanted;
    renderChips();
    load(false);
  });
}

export async function searchByName(q) {
  const seen = new Set();
  const out = [];
  const add = (arr) => (arr || []).forEach((s) => {
    const n = norm(s);
    if (/^https:/i.test(n.url) && n.name && !seen.has(n.id)) { seen.add(n.id); out.push(n); }
  });
  try { add(await api('/json/stations/search', { name: q, limit: 40, hidebroken: 'true', order: 'clickcount', reverse: 'true' })); } catch (e) { /* ignore */ }
  if (out.length < 6) {
    try { add(await api('/json/stations/search', { tag: q, tagExact: 'true', limit: 30, hidebroken: 'true', order: 'clickcount', reverse: 'true' })); } catch (e) { /* ignore */ }
  }
  if (out.length < 6 && /[\u0600-\u06FF]/.test(q)) {
    try { add(await api('/json/stations/search', { language: 'arabic', limit: 40, hidebroken: 'true', order: 'clickcount', reverse: 'true' })); } catch (e) { /* ignore */ }
  }
  return out.sort((a, b) => b.clicks - a.clicks);
}

import { h, icon, clear, stationRow, albumCard, toast } from './ui.js';
import { player } from './player.js';
import { loadCatalog, catalog } from './data.js';

const MIRRORS = ['https://de1.api.radio-browser.info', 'https://all.api.radio-browser.info'];

async function api(path, params = {}) {
  const qs = new URLSearchParams(params).toString();
  let lastErr = null;
  for (const m of MIRRORS) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 11000);
      const r = await fetch(m + path + (qs ? '?' + qs : ''), { signal: ctrl.signal });
      clearTimeout(t);
      if (!r.ok) { lastErr = new Error('HTTP ' + r.status); continue; }
      return await r.json();
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('offline');
}

export const COUNTRIES = [
  { c: 'EG', n: 'مصر' }, { c: 'SA', n: 'السعودية' }, { c: 'AE', n: 'الإمارات' },
  { c: 'MA', n: 'المغرب' }, { c: 'DZ', n: 'الجزائر' }, { c: 'TN', n: 'تونس' },
  { c: 'JO', n: 'الأردن' }, { c: 'LB', n: 'لبنان' }, { c: 'KW', n: 'الكويت' },
  { c: 'QA', n: 'قطر' }, { c: 'IQ', n: 'العراق' }, { c: 'SY', n: 'سوريا' },
  { c: 'PS', n: 'فلسطين' }, { c: 'SD', n: 'السودان' }, { c: 'LY', n: 'ليبيا' },
  { c: 'YE', n: 'اليمن' }, { c: 'TR', n: 'تركيا' }, { c: 'US', n: 'أمريكا' },
  { c: 'GB', n: 'بريطانيا' }, { c: 'FR', n: 'فرنسا' }, { c: 'DE', n: 'ألمانيا' },
  { c: 'IN', n: 'الهند' }, { c: 'PK', n: 'باكستان' }, { c: 'ID', n: 'إندونيسيا' },
  { c: 'MY', n: 'ماليزيا' }, { c: '', n: 'كل العالم' },
];

export const GENRES = [
  { t: '', n: 'كل الأنواع' }, { t: 'quran', n: 'قرآن' }, { t: 'arabic', n: 'عربي' },
  { t: 'pop', n: 'بوب' }, { t: 'rock', n: 'روك' }, { t: 'jazz', n: 'جاز' },
  { t: 'classical', n: 'كلاسيك' }, { t: 'electronic', n: 'إلكتروني' },
  { t: 'hip hop', n: 'هيب هوب' }, { t: 'chillout', n: 'هادي' },
  { t: 'news', n: 'أخبار' }, { t: 'sport', n: 'رياضة' },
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
  };
}

export function stationRef(st) {
  return {
    kind: 'station', id: st.id, title: st.name, artist: 'راديو مباشر',
    cover: /^https:/i.test(st.favicon || '') ? st.favicon : '', url: st.url, live: true,
    country: st.country, bitrate: st.bitrate, tags: st.tags,
  };
}

const state = { country: 'EG', tag: '', offset: 0, items: [], busy: false, done: false };

function chip(label, active, onClick) {
  return h('button', { class: 'chip' + (active ? ' is-active' : ''), onclick: onClick }, label);
}

function renderChips() {
  const cWrap = document.getElementById('radio-countries');
  clear(cWrap);
  COUNTRIES.forEach((c) => {
    cWrap.append(chip(c.n, state.country === c.c, () => {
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

async function load(reset) {
  const list = document.getElementById('radio-list');
  const status = document.getElementById('radio-status');
  const moreBtn = document.getElementById('radio-more');
  const countEl = document.getElementById('radio-count');
  if (reset) { state.offset = 0; state.items = []; state.done = false; clear(list); }
  if (state.busy) return;
  state.busy = true;
  moreBtn.hidden = true;
  clear(status);
  status.append(h('span', { class: 'spin' }), h('span', {}, 'بيدوّر على محطات…'));

  const params = { limit: 60, offset: state.offset, hidebroken: 'true', order: 'clickcount', reverse: 'true' };
  if (state.country) params.countrycode = state.country;
  if (state.tag) { params.tag = state.tag; params.tagExact = 'true'; }

  try {
    const res = await api('/json/stations/search', params);
    const batch = (res || []).map(norm).filter((s) => /^https:/i.test(s.url));
    const known = new Set(state.items.map((s) => s.id));
    batch.forEach((s) => { if (!known.has(s.id)) { known.add(s.id); state.items.push(s); } });
    state.offset += 60;
    state.done = batch.length < 10;
    clear(list);
    const refs = state.items.map(stationRef);
    state.items.forEach((s) => list.append(stationRow(s, { queue: refs })));
    clear(status);
    if (!state.items.length) {
      status.append(h('span', {}, 'مفيش محطات بالفلتر ده. جرّب نوع أو بلد تاني.'));
    } else {
      countEl.textContent = state.items.length + ' محطة';
    }
    moreBtn.hidden = state.done || !state.items.length;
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
  load(true);
  document.getElementById('radio-more').addEventListener('click', () => load(false));
}

export async function searchByName(q) {
  try {
    const res = await api('/json/stations/search', {
      name: q, limit: 30, hidebroken: 'true', order: 'clickcount', reverse: 'true',
    });
    return (res || []).map(norm).filter((s) => /^https:/i.test(s.url));
  } catch (e) {
    return [];
  }
}

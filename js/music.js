import { h, icon, clear, albumCard, trackRow, toast, openModal, closeModal } from './ui.js';
import { player } from './player.js';
import { loadCatalog, catalog, albumFromStub, trackRef } from './data.js';

let activeGenre = 'top';

export function licenseName(url) {
  if (!url) return '';
  const m = String(url).match(/licenses\/([a-z-]+)\/([\d.]+)/i);
  if (m) return 'CC ' + m[1].toUpperCase() + ' ' + m[2];
  if (/publicdomain\/zero/i.test(url)) return 'Public Domain (CC0)';
  if (/publicdomain/i.test(url)) return 'Public Domain';
  return 'ترخيص مفتوح';
}

function parseLen(v) {
  if (v === null || v === undefined) return 0;
  const s = String(v);
  if (s.includes(':')) return s.split(':').reduce((a, p) => a * 60 + parseFloat(p || 0), 0);
  const n = parseFloat(s);
  return isFinite(n) ? Math.round(n) : 0;
}

function fmtDur(sec) {
  const s = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(s / 60);
  return m + ':' + String(s % 60).padStart(2, '0');
}

const MOODS = [
  ['#7c5cff', '#3b1e8f'], ['#21d4a8', '#0b6b57'], ['#ff7a59', '#8f2d14'],
  ['#ffd166', '#a06a00'], ['#4f8cff', '#123a8f'], ['#ff5f9e', '#7a1b48'],
  ['#5ce1e6', '#0b5f66'], ['#b06cff', '#4b1a8f'], ['#ffb457', '#8a4d00'], ['#6ee7b7', '#0d6b4e'],
];

function renderGenres() {
  const wrap = document.getElementById('music-genres');
  clear(wrap);
  wrap.className = 'moods';
  catalog.genres.forEach((g, i) => {
    const c = MOODS[i % MOODS.length];
    wrap.append(h('button', {
      class: 'mood' + (g.id === activeGenre ? ' is-active' : ''),
      style: '--c1:' + c[0] + ';--c2:' + c[1],
      onclick: () => { activeGenre = g.id; renderGenres(); renderAlbums(); },
    },
    h('span', { class: 'mood-name' }, g.label),
    h('span', { class: 'mood-sub' }, g.albums.length + ' ألبوم')));
  });
}

function renderAlbums() {
  const grid = document.getElementById('music-albums');
  const status = document.getElementById('music-status');
  clear(grid);
  clear(status);
  const g = catalog.genres.find((x) => x.id === activeGenre) || catalog.genres[0];
  if (!g) {
    status.append(h('span', {}, 'مكتبة الموسيقى مش محمّلة. اتأكد من النت وجرّب تاني.'));
    return;
  }
  g.albums.forEach((a) => grid.append(albumCard(a, openAlbum)));
  const n = g.albums.reduce((sum, a) => sum + (a.tracks ? a.tracks.length : 0), 0);
  status.append(h('span', {}, g.albums.length + ' ألبوم · ' + n + ' مقطوعة · كلها بترخيص مفتوح'));
}

export async function openAlbum(album) {
  const body = h('div', {});
  const head = h('div', { class: 'modal-album' });
  const cover = h('span', { class: 'album-cover' });
  const img = h('img', { src: 'https://archive.org/services/img/' + encodeURIComponent(album.id), alt: '' });
  img.addEventListener('error', () => { img.remove(); cover.append(icon('music', 'ph')); });
  cover.append(img);
  const info = h('div', { class: 'm-info' });
  head.append(cover, info);
  body.append(head);
  const listWrap = h('div', { class: 'list' });
  body.append(listWrap);
  openModal(album.title || 'ألبوم', body);

  const paint = () => {
    clear(info);
    info.append(h('h3', {}, album.title || ''));
    info.append(h('p', {}, [album.artist, album.year].filter(Boolean).join(' · ') || 'Various'));
    if (album.license) {
      info.append(h('a', { class: 'license', href: album.license, target: '_blank', rel: 'noopener' },
        'الترخيص: ' + licenseName(album.license)));
    }
    const refs = album.tracks.map((t) => trackRef(album, t));
    info.append(h('button', {
      class: 'btn-small', onclick: () => { if (refs.length) player.play(refs[0], refs); },
    }, icon('play'), 'شغّل الكل'));
    clear(listWrap);
    album.tracks.forEach((t, i) => {
      listWrap.append(trackRow(refs[i], { queue: refs, sub: (i + 1) + '. ' + (t.d ? fmtDur(t.d) : '') }));
    });
    if (!album.tracks.length) listWrap.append(h('p', { class: 'empty' }, 'مفيش ملفات صوت في الألبوم ده.'));
  };

  if (album.tracks && album.tracks.length) { paint(); return; }

  clear(listWrap);
  listWrap.append(h('div', { class: 'status' }, h('span', { class: 'spin' }), h('span', {}, 'بيجيب قائمة الأغاني…')));
  try {
    await fetchTracks(album);
    paint();
  } catch (e) {
    clear(listWrap);
    listWrap.append(h('p', { class: 'empty' }, 'مش قادر أجيب تفاصيل الألبوم. جرّب تاني والنت شغال.'));
  }
}

export async function fetchTracks(album) {
  const r = await fetch('https://archive.org/metadata/' + encodeURIComponent(album.id));
  if (!r.ok) throw new Error('metadata ' + r.status);
  const m = await r.json();
  const md = m.metadata || {};
  const tracks = (m.files || [])
    .filter((f) => /\.mp3$/i.test(f.name || '') && f.private !== 'true')
    .map((f) => ({
      t: f.title || String(f.name).replace(/\.mp3$/i, ''),
      f: f.name,
      d: parseLen(f.length),
      n: String(f.track || ''),
    }))
    .sort((a, b) => (parseInt(a.n, 10) || 999) - (parseInt(b.n, 10) || 999))
    .slice(0, 40);
  album.tracks = tracks;
  if (!album.artist || album.artist === 'Various') {
    const c = md.creator;
    album.artist = Array.isArray(c) ? c.join(', ') : (c || 'Various');
  }
  album.year = album.year || String(md.year || '');
  album.license = album.license || md.licenseurl || '';
  album.title = album.title || md.title || album.id;
  return album;
}

export function initMusic() {
  loadCatalog().then(() => {
    if (catalog.genres.length && !catalog.genres.some((g) => g.id === activeGenre)) {
      activeGenre = catalog.genres[0].id;
    }
    renderGenres();
    renderAlbums();
  });
}

export async function searchArchive(q, rows = 16) {
  const params = [
    ['q', '(' + q + ') AND mediatype:(audio) AND (collection:(netlabels) OR collection:(musopen))'],
    ['rows', String(rows)],
    ['output', 'json'],
    ['sort[]', 'downloads desc'],
    ['fl[]', 'identifier'], ['fl[]', 'title'], ['fl[]', 'creator'], ['fl[]', 'year'], ['fl[]', 'licenseurl'],
  ];
  const url = 'https://archive.org/advancedsearch.php?' + params.map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&');
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 20000);
  const r = await fetch(url, { signal: ctrl.signal });
  clearTimeout(t);
  if (!r.ok) throw new Error('search ' + r.status);
  const d = await r.json();
  const docs = (d.response && d.response.docs) || [];
  return docs.map(albumFromStub);
}

import { h, icon, clear, trackRow, albumCard } from './ui.js';
import { searchByName, stationRef } from './radio.js';
import { searchArchive, openAlbum } from './music.js';

let timer = null;
let seq = 0;

function box() { return document.getElementById('search-results'); }

export async function runSearch(q) {
  const el = box();
  const my = ++seq;
  clear(el);
  el.append(h('div', { class: 'status' }, h('span', { class: 'spin' }), h('span', {}, 'بيدوّر…')));
  const [stations, albums] = await Promise.all([
    searchByName(q).catch(() => []),
    searchArchive(q).catch(() => []),
  ]);
  if (my !== seq) return;
  clear(el);
  if (!stations.length && !albums.length) {
    el.append(h('p', { class: 'empty' }, 'مفيش نتائج لـ «' + q + '». جرّب كلمة تانية أو بالإنجليزي.'));
    return;
  }
  if (stations.length) {
    el.append(h('div', { class: 'section-head' }, h('h3', {}, 'محطات'), h('span', { class: 'muted' }, stations.length + ' نتيجة')));
    const refs = stations.map(stationRef);
    const list = h('div', { class: 'list' });
    stations.slice(0, 12).forEach((s, i) => list.append(trackRow(refs[i], { queue: refs.slice(0, 12) })));
    el.append(list);
  }
  if (albums.length) {
    el.append(h('div', { class: 'section-head' }, h('h3', {}, 'ألبومات'), h('span', { class: 'muted' }, albums.length + ' نتيجة')));
    const grid = h('div', { class: 'grid' });
    albums.slice(0, 12).forEach((a) => grid.append(albumCard(a, openAlbum)));
    el.append(grid);
  }
}

export function initSearch() {
  const input = document.getElementById('search-input');
  const clearBtn = document.getElementById('search-clear');
  input.addEventListener('input', () => {
    const q = input.value.trim();
    clearBtn.hidden = !q;
    clearTimeout(timer);
    if (q.length < 2) { clear(box()); seq++; return; }
    timer = setTimeout(() => runSearch(q), 450);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const q = input.value.trim();
      if (q) { clearTimeout(timer); runSearch(q); input.blur(); }
    }
  });
  clearBtn.addEventListener('click', () => {
    input.value = '';
    clearBtn.hidden = true;
    clear(box());
    seq++;
    input.focus();
  });
}

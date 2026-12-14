import { h, icon, clear, trackRow, toast, promptText, openModal, closeModal } from './ui.js';
import { player } from './player.js';
import { store } from './store.js';

function localRef(f) {
  return {
    kind: 'local', id: f.id, title: String(f.name || '').replace(/\.[^.]+$/, ''),
    artist: 'من جهازك', cover: '', url: '', dur: 0, live: false,
  };
}

function fmtSize(bytes) {
  if (!bytes) return 'من جهازك';
  const mb = bytes / 1048576;
  return mb >= 1 ? mb.toFixed(1) + ' ميجا' : Math.round(bytes / 1024) + ' كيلو';
}

function emptyBox(text) { return h('p', { class: 'empty' }, text); }

function renderLocals() {
  const box = document.getElementById('lib-local');
  clear(box);
  const locals = store.data.locals || [];
  if (!locals.length) {
    box.append(emptyBox('لسه مفيش ملفات. دوس «إضافة» واختار أغاني من موبايلك — بتتخزن على الجهاز وتشتغل من غير نت.'));
    return;
  }
  const refs = locals.map(localRef);
  locals.forEach((f, i) => box.append(trackRow(refs[i], { queue: refs, sub: fmtSize(f.size) })));
}

function renderDownloads() {
  const box = document.getElementById('lib-downloads');
  clear(box);
  const dls = store.data.downloads || [];
  if (!dls.length) {
    box.append(emptyBox('مفيش حاجة محفوظة أوفلاين. من «خيارات» جنب أي أغنية اختار «حفظ أوفلاين».'));
    return;
  }
  dls.forEach((r) => box.append(trackRow(r, { queue: dls, sub: 'أوفلاين · ' + fmtSize(r.size) })));
}

function renderPlaylists() {
  const box = document.getElementById('lib-playlists');
  clear(box);
  const pls = store.data.playlists || [];
  if (!pls.length) {
    box.append(emptyBox('مفيش قوائم تشغيل. دوس «جديدة» وسمّيها زي ما تحب.'));
    return;
  }
  pls.forEach((pl) => {
    box.append(h('div', { class: 'row' },
      h('span', { class: 'row-cover' }, icon('list', 'ph')),
      h('span', { class: 'row-text' },
        h('span', { class: 'row-title' }, pl.name),
        h('span', { class: 'row-sub' }, pl.tracks.length + ' عنصر')),
      h('span', { class: 'row-actions' },
        h('button', {
          class: 'icon-btn', 'aria-label': 'افتح',
          onclick: () => openPlaylist(pl.id),
        }, icon('chevron')))));
    box.lastChild.addEventListener('click', () => openPlaylist(pl.id));
  });
}

function renderFavorites() {
  const box = document.getElementById('lib-favorites');
  clear(box);
  const tracks = (store.data.favorites && store.data.favorites.tracks) || [];
  const stations = (store.data.favorites && store.data.favorites.stations) || [];
  if (!tracks.length && !stations.length) {
    box.append(emptyBox('مفيش مفضلة لسه. دوس القلب جنب أي حاجة تعجبك.'));
    return;
  }
  if (stations.length) {
    box.append(h('div', { class: 'section-head' }, h('h3', {}, 'محطات')));
    stations.forEach((s) => box.append(trackRow(s, { queue: stations })));
  }
  if (tracks.length) {
    box.append(h('div', { class: 'section-head' }, h('h3', {}, 'أغاني')));
    tracks.forEach((t) => box.append(trackRow(t, { queue: tracks })));
  }
}

function renderRecents() {
  const box = document.getElementById('lib-recents');
  clear(box);
  const rec = store.data.recents || [];
  if (!rec.length) { box.append(emptyBox('لسه محلتش حاجة.')); return; }
  rec.slice(0, 15).forEach((r) => box.append(trackRow(r, { queue: rec.slice(0, 15) })));
}

export function renderLibrary() {
  try { renderLocals(); } catch (e) { console.warn(e); }
  try { renderDownloads(); } catch (e) { console.warn(e); }
  try { renderPlaylists(); } catch (e) { console.warn(e); }
  try { renderFavorites(); } catch (e) { console.warn(e); }
  try { renderRecents(); } catch (e) { console.warn(e); }
}

export function openPlaylist(id) {
  const pl = store.getPlaylist(id);
  if (!pl) return;
  const body = h('div', {});
  const refs = pl.tracks.slice();
  if (!refs.length) {
    body.append(h('p', { class: 'empty' }, 'القائمة فاضية. ضيف أغاني من «خيارات» جنب أي حاجة.'));
  } else {
    body.append(h('button', { class: 'btn-ghost', onclick: () => player.play(refs[0], refs) }, icon('play'), 'شغّل الكل'));
    const list = h('div', { class: 'list' });
    refs.forEach((r) => list.append(trackRow(r, { queue: refs })));
    body.append(list);
  }
  body.append(h('button', {
    class: 'btn-ghost',
    onclick: () => { store.deletePlaylist(id); closeModal(); toast('اتشالت القائمة'); renderLibrary(); },
  }, icon('trash'), 'امسح القائمة'));
  openModal(pl.name, body);
}

export function initLibrary() {
  const input = document.getElementById('file-input');
  document.getElementById('btn-add-files').addEventListener('click', () => input.click());
  input.addEventListener('change', async () => {
    const files = Array.from(input.files || []);
    if (!files.length) return;
    let added = 0;
    for (const f of files) {
      try { await store.addLocalFile(f); added++; } catch (e) { console.warn('add file failed', e); }
    }
    input.value = '';
    renderLibrary();
    toast(added ? 'اتضافت ' + added + ' ملف في مكتبتك' : 'مفيش ملفات اتضافت');
  });
  document.getElementById('btn-new-playlist').addEventListener('click', () => {
    promptText('قائمة تشغيل جديدة', 'مثال: سهرة', (name) => {
      store.createPlaylist(name);
      renderLibrary();
      toast('اتعملت القائمة');
    });
  });
  document.addEventListener('library-changed', renderLibrary);
  document.addEventListener('view-changed', (e) => { if (e.detail === 'library') renderLibrary(); });
  renderLibrary();
}

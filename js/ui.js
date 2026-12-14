import { store } from './store.js';
import { player } from './player.js';
import { saveOffline, removeOffline, isOffline } from './offline.js';

export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const c of kids.flat(4)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

const NS = 'http://www.w3.org/2000/svg';
export function icon(name, cls = 'ic') {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('class', cls);
  s.setAttribute('aria-hidden', 'true');
  const u = document.createElementNS(NS, 'use');
  u.setAttribute('href', '#i-' + name);
  s.append(u);
  return s;
}

let toastTimer = null;
export function toast(msg, ms = 2600) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

export function fmtTime(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m + ':' + String(r).padStart(2, '0');
}

export function fmtDur(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const hr = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (hr) return hr + ':' + String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  return m + ':' + String(r).padStart(2, '0');
}

export function clear(el) { while (el && el.firstChild) el.removeChild(el.firstChild); }

export function setView(name) {
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('is-active', v.id === 'view-' + name));
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('is-active', b.dataset.view === name));
  const views = document.getElementById('views');
  if (views) views.scrollTop = 0;
  document.dispatchEvent(new CustomEvent('view-changed', { detail: name }));
}

export function openModal(title, body) {
  const m = document.getElementById('modal');
  document.getElementById('modal-title').textContent = title || '';
  const b = document.getElementById('modal-body');
  clear(b);
  b.append(body);
  m.hidden = false;
  requestAnimationFrame(() => m.classList.add('open'));
}

export function closeModal() {
  const m = document.getElementById('modal');
  m.classList.remove('open');
  setTimeout(() => { m.hidden = true; }, 200);
}

export function promptText(title, placeholder, cb) {
  const input = h('input', { type: 'text', placeholder: placeholder || '', class: 'text-input' });
  const body = h('div', {},
    h('div', { class: 'prompt-row' }, input),
    h('button', { class: 'btn-primary', onclick: () => {
      const v = input.value.trim();
      if (!v) { input.focus(); return; }
      closeModal();
      cb(v);
    } }, 'تمام'));
  openModal(title, body);
  setTimeout(() => input.focus(), 80);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const v = input.value.trim(); if (v) { closeModal(); cb(v); } } });
}

export function refCover(ref, cls = 'row-cover art') {
  const box = h('span', { class: cls });
  const src = ref && ref.cover && /^https:/i.test(ref.cover) ? ref.cover : '';
  const ph = () => box.append(icon(ref && ref.kind === 'station' ? 'radio' : 'music', 'ph'));
  if (src) {
    const img = h('img', { src, alt: '', loading: 'lazy' });
    img.addEventListener('error', () => { img.remove(); ph(); });
    box.append(img);
  } else ph();
  return box;
}

export function subtitle(ref) {
  if (!ref) return '';
  if (ref.kind === 'station') {
    const bits = [ref.country || 'راديو مباشر'];
    if (ref.bitrate) bits.push(ref.bitrate + ' kbps');
    return bits.join(' · ');
  }
  if (ref.kind === 'local') return 'من جهازك' + (isOffline(ref) ? '' : '');
  const bits = [ref.artist || 'Various'];
  if (ref.album && ref.album !== ref.title) bits.push(ref.album);
  if (isOffline(ref)) bits.push('أوفلاين');
  return bits.join(' · ');
}

export function trackRow(ref, opts = {}) {
  const isCurrent = player.current && player.current.id === ref.id;
  const row = h('div', { class: 'row' + (isCurrent ? ' is-playing' : '') });
  row.append(refCover(ref, ref.kind === 'station' ? 'row-cover' : 'row-cover art'));
  row.append(h('div', { class: 'row-text' },
    h('div', { class: 'row-title' }, ref.title || ''),
    h('div', { class: 'row-sub' }, subtitle(ref))));
  const actions = h('div', { class: 'row-actions' });
  const fav = h('button', { class: 'icon-btn' + ((ref.kind === 'station' ? store.isFavStation(ref.id) : store.isFavTrack(ref.id)) ? ' on' : ''), 'aria-label': 'مفضلة' });
  fav.append(icon('heart'));
  fav.addEventListener('click', (e) => {
    e.stopPropagation();
    const on = ref.kind === 'station' ? store.toggleStation(ref) : store.toggleTrack(ref);
    fav.classList.toggle('on', on);
    toast(on ? 'اتحفظت في المفضلة' : 'اتشالت من المفضلة');
  });
  actions.append(fav);
  const more = h('button', { class: 'icon-btn', 'aria-label': 'خيارات' });
  more.append(icon('list'));
  more.addEventListener('click', (e) => { e.stopPropagation(); openTrackMenu(ref); });
  actions.append(more);
  row.append(actions);
  row.addEventListener('click', () => {
    const q = opts.queue && opts.queue.length ? opts.queue : [ref];
    player.play(ref, q);
  });
  return row;
}

export function stationRow(st, opts = {}) {
  const ref = st.kind ? st : {
    kind: 'station', id: st.id, title: st.name, artist: 'راديو مباشر',
    cover: st.favicon || '', url: st.url, live: true,
    country: st.country || '', bitrate: st.bitrate || 0, tags: st.tags || '',
  };
  const row = trackRow(ref, opts);
  const badge = h('span', { class: 'badge live' }, 'مباشر');
  row.querySelector('.row-sub').append(' ');
  row.querySelector('.row-sub').append(badge);
  return row;
}

export function albumCard(album, onOpen) {
  const cover = h('span', { class: 'album-cover' });
  const img = h('img', { src: 'https://archive.org/services/img/' + encodeURIComponent(album.id), alt: '', loading: 'lazy' });
  img.addEventListener('error', () => { img.remove(); cover.append(icon('music', 'ph')); });
  cover.append(img);
  return h('button', { class: 'album-card', onclick: () => onOpen(album) },
    cover,
    h('div', { class: 'album-title' }, album.title || ''),
    h('div', { class: 'album-sub' }, album.artist || ''));
}

export function openTrackMenu(ref) {
  const body = h('div', {});
  body.append(h('div', { class: 'section-head' }, h('h3', {}, 'أضف إلى قائمة تشغيل')));
  const pls = store.data.playlists;
  if (!pls.length) body.append(h('p', { class: 'empty' }, 'مفيش قوائم تشغيل لسه. اعمل واحدة من «مكتبتي».'));
  pls.forEach((pl) => {
    body.append(h('button', { class: 'row', onclick: () => {
      const added = store.addToPlaylist(pl.id, ref);
      toast(added ? 'اتضافت في ' + pl.name : 'موجودة في القائمة بالفعل');
      closeModal();
    } },
    h('span', { class: 'row-cover' }, icon('list', 'ph')),
    h('span', { class: 'row-text' },
      h('span', { class: 'row-title' }, pl.name),
      h('span', { class: 'row-sub' }, pl.tracks.length + ' عنصر'))));
  });
  body.append(h('button', { class: 'btn-ghost', onclick: () => {
    promptText('اسم القائمة', 'مثال: رايق', (name) => {
      const pl = store.createPlaylist(name);
      store.addToPlaylist(pl.id, ref);
      toast('اتعملت القائمة واتضاف فيها');
      document.dispatchEvent(new CustomEvent('library-changed'));
    });
  } }, icon('plus'), 'قائمة تشغيل جديدة'));

  if (ref.kind !== 'station') {
    body.append(h('div', { class: 'section-head' }, h('h3', {}, 'أوفلاين')));
    const off = isOffline(ref);
    body.append(h('button', { class: 'btn-ghost', onclick: async (e) => {
      const btn = e.currentTarget;
      if (off) {
        await removeOffline(ref);
        toast('اتشال من الأوفلاين');
        closeModal();
        document.dispatchEvent(new CustomEvent('library-changed'));
        return;
      }
      btn.disabled = true;
      clear(btn);
      btn.append(icon('download'), document.createTextNode(' بيتحمّل…'));
      try {
        const size = await saveOffline(ref);
        toast('متاح أوفلاين (' + (size / 1048576).toFixed(1) + ' ميجا)');
        closeModal();
        document.dispatchEvent(new CustomEvent('library-changed'));
      } catch (err) {
        toast(err.message || 'التحميل فشل');
        btn.disabled = false;
        clear(btn);
        btn.append(icon('download'), document.createTextNode(' حفظ أوفلاين'));
      }
    } }, icon(off ? 'check' : 'download'), off ? 'متاح أوفلاين — شيله' : 'حفظ أوفلاين'));
  }

  if (ref.kind === 'local') {
    body.append(h('div', { class: 'section-head' }, h('h3', {}, 'على الجهاز')));
    body.append(h('button', { class: 'btn-ghost', onclick: async () => {
      await store.removeLocal(ref.id);
      toast('اتشال من مكتبتك');
      closeModal();
      document.dispatchEvent(new CustomEvent('library-changed'));
    } }, icon('trash'), 'شيل الملف من مكتبتي'));
  }

  openModal(ref.title || 'خيارات', body);
}

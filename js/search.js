import { h, icon, clear, trackRow, albumCard } from './ui.js';
import { searchByName, stationRef } from './radio.js';
import { searchArchive, openAlbum } from './music.js';

let timer = null;
let seq = 0;
const box = () => document.getElementById('search-results');

const svcUrl = {
  spotify: (q) => 'https://open.spotify.com/search/' + encodeURIComponent(q),
  anghami: (q) => 'https://play.anghami.com/search/' + encodeURIComponent(q),
  ytm: (q) => 'https://music.youtube.com/search?q=' + encodeURIComponent(q),
};

function syncServices(q) {
  const row = document.getElementById('svc-row');
  if (!row) return;
  const on = q && q.trim().length > 1;
  row.hidden = !on;
  if (!on) return;
  document.getElementById('svc-spotify').setAttribute('href', svcUrl.spotify(q));
  document.getElementById('svc-anghami').setAttribute('href', svcUrl.anghami(q));
  document.getElementById('svc-ytm').setAttribute('href', svcUrl.ytm(q));
}

function ytId(v) {
  const m = String(v).match(/(?:youtu\.be\/|v=|\/embed\/|\/shorts\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : '';
}

function embedCard(q) {
  const wrap = h('div', { class: 'embed-card' });
  wrap.append(h('div', { class: 'embed-head' }, h('h3', {}, 'شغّلها هنا'), h('span', { class: 'muted' }, 'مشغّل يوتيوب الرسمي')));
  const input = h('input', { class: 'text-input', type: 'url', placeholder: 'الصق لينك الأغنية من يوتيوب' });
  const frameBox = h('div', { class: 'embed-frame', style: 'display:none' });
  const go = () => {
    const id = ytId(input.value.trim());
    if (!id) { input.classList.add('bad'); return; }
    input.classList.remove('bad');
    clear(frameBox);
    frameBox.append(h('iframe', {
      src: 'https://www.youtube.com/embed/' + id + '?rel=0',
      title: 'YouTube', allow: 'encrypted-media; picture-in-picture; fullscreen',
      allowfullscreen: 'true', referrerpolicy: 'strict-origin-when-cross-origin',
    }));
    frameBox.style.display = 'block';
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  wrap.append(input);
  wrap.append(h('button', { class: 'btn-small', onclick: go }, icon('play'), 'شغّلها هنا'));
  const srch = h('a', { class: 'btn-small', style: 'margin-inline-start:8px;text-decoration:none', target: '_blank', rel: 'noopener', href: 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q) }, 'دوّر على يوتيوب');
  wrap.append(srch);
  wrap.append(frameBox);
  wrap.append(h('p', { class: 'svc-hint' }, 'المشغّل ده بتاع يوتيوب نفسه: ممكن يظهر إعلان، والصوت بيقف لو الشاشة اتقفلت. عشان تسمع وأنت بتعمل حاجة تانية، استخدم الراديو أو المكتبة.'));
  return wrap;
}

function soundcloudCard() {
  const wrap = h('div', { class: 'embed-card' });
  wrap.append(h('div', { class: 'embed-head' }, h('h3', {}, 'ساوندكلاود'), h('span', { class: 'muted' }, 'الصق لينك تراك')));
  const input = h('input', { class: 'text-input', type: 'url', placeholder: 'https://soundcloud.com/...' });
  const frameBox = h('div', { class: 'embed-frame', style: 'display:none' });
  const go = () => {
    const v = input.value.trim();
    if (!/^https?:\/\/(www\.)?(m\.)?soundcloud\.com\//i.test(v)) {
      input.classList.add('bad');
      return;
    }
    input.classList.remove('bad');
    clear(frameBox);
    frameBox.append(h('iframe', {
      src: 'https://w.soundcloud.com/player/?url=' + encodeURIComponent(v) + '&color=%2321d4a8&hide_related=true&show_comments=false&show_teaser=false&visual=false',
      title: 'SoundCloud', allow: 'autoplay', loading: 'lazy',
    }));
    frameBox.style.display = 'block';
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  wrap.append(input);
  wrap.append(h('button', { class: 'btn-small', onclick: go }, icon('play'), 'شغّل التراكم'));
  wrap.append(frameBox);
  wrap.append(h('p', { class: 'svc-hint' }, 'مشغّل ساوندكلاود الرسمي. ساوندكلاود فيه ريمكسات وأغاني عربية مرفوعة قانونيًا، بس الجودة والكمال بيرجعوا لصاحب الرفع.'));
  return wrap;
}

export async function runSearch(q) {
  const el = box();
  const my = ++seq;
  syncServices(q);
  clear(el);
  el.append(h('div', { class: 'status' }, h('span', { class: 'spin' }), h('span', {}, 'بيدوّر…')));
  const [stations, albums] = await Promise.all([
    searchByName(q).catch(() => []),
    searchArchive(q).catch(() => []),
  ]);
  if (my !== seq) return;
  clear(el);
  el.append(embedCard(q));
  el.append(soundcloudCard());

  if (stations.length) {
    el.append(h('div', { class: 'section-head' }, h('h3', {}, 'محطات'), h('span', { class: 'muted' }, stations.length + ' نتيجة')));
    const refs = stations.slice(0, 12).map(stationRef);
    const list = h('div', { class: 'list' });
    stations.slice(0, 12).forEach((s, i) => list.append(trackRow(refs[i], { queue: refs })));
    el.append(list);
  }
  if (albums.length) {
    el.append(h('div', { class: 'section-head' }, h('h3', {}, 'ألبومات مرخّصة'), h('span', { class: 'muted' }, albums.length + ' نتيجة')));
    const grid = h('div', { class: 'grid' });
    albums.slice(0, 12).forEach((a) => grid.append(albumCard(a, openAlbum)));
    el.append(grid);
  }
  if (!stations.length && !albums.length) {
    el.append(h('p', { class: 'empty' }, 'مفيش نتائج جوه نغم لـ «' + q + '». الأغاني المشهورة مش موجودة هنا لأنها محتاجة ترخيص — استخدم الأزرار فوق تفتحها في التطبيق اللي عندك، أو شغّلها من يوتيوب فوق.'));
  }
}

export function initSearch() {
  const input = document.getElementById('search-input');
  const clearBtn = document.getElementById('search-clear');
  input.addEventListener('input', () => {
    const q = input.value.trim();
    clearBtn.hidden = !q;
    syncServices(q);
    clearTimeout(timer);
    if (q.length < 2) { clear(box()); seq++; return; }
    timer = setTimeout(() => runSearch(q), 500);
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
    syncServices('');
    seq++;
    input.focus();
  });
  syncServices('');
}

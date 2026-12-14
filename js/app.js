import { store, requestPersistentStorage } from './store.js';
import { player } from './player.js';
import { h, icon, clear, toast, setView, fmtTime, openModal, closeModal, subtitle, trackRow } from './ui.js';
import { initRadio } from './radio.js';
import { initMusic } from './music.js';
import { initLibrary } from './library.js';
import { initSearch } from './search.js';
import { saveOffline, removeOffline, isOffline } from './offline.js';

const $ = (id) => document.getElementById(id);
let dragging = false;

function setIcon(btn, name) {
  const u = btn && btn.querySelector('use');
  if (u) u.setAttribute('href', '#i-' + name);
}

function setCover(box, src, kind) {
  if (box.dataset.src === src) return;
  box.dataset.src = src;
  clear(box);
  if (src) {
    const im = h('img', { src, alt: '' });
    im.addEventListener('error', () => { im.remove(); box.append(icon(kind === 'station' ? 'radio' : 'music', 'ph')); });
    box.append(im);
  } else {
    box.append(icon(kind === 'station' ? 'radio' : 'music', 'ph'));
  }
}

function renderQueueList() {
  const box = $('sh-queue');
  clear(box);
  const cur = player.current;
  if (!cur || !player.queue.length) { box.append(h('p', { class: 'empty' }, 'مفيش حاجة في الطابور.')); return; }
  const upcoming = [];
  for (let i = player.index + 1; i < player.queue.length && upcoming.length < 12; i++) upcoming.push(player.queue[i]);
  if (!upcoming.length) { box.append(h('p', { class: 'empty' }, 'دي آخر حاجة في الطابور.')); return; }
  upcoming.forEach((r) => box.append(trackRow(r, { queue: player.queue })));
}

function renderPlayer(p, evt) {
  if (evt === 'error' && p.lastError) toast(p.lastError);
  const cur = p.current;
  const mini = $('mini');
  const sheet = $('sheet');
  if (!cur) {
    mini.hidden = true;
    sheet.classList.remove('open');
    return;
  }
  mini.hidden = false;
  const src = cur.cover && /^https:/i.test(cur.cover) ? cur.cover : '';
  $('mini-title').textContent = cur.title || '—';
  $('mini-sub').textContent = cur.live ? 'بث مباشر' : (cur.artist || '');
  setCover($('mini-cover'), src, cur.kind);
  setIcon($('mini-play'), p.playing ? 'pause' : 'play');
  setIcon($('sh-play'), p.playing ? 'pause' : 'play');

  const d = p.duration;
  const pct = !cur.live && d ? Math.min(100, (p.position / d) * 100) : 0;
  $('mini-progress').style.width = pct + '%';

  $('sh-title').textContent = cur.title || '—';
  $('sh-sub').textContent = subtitle(cur);
  const shCover = $('sh-cover');
  const wantSrc = src || './icons/icon-512.png';
  if (shCover.getAttribute('src') !== wantSrc) shCover.setAttribute('src', wantSrc);

  const seek = $('sh-seek');
  if (cur.live) {
    seek.disabled = true;
    seek.value = 0;
    $('sh-cur').textContent = 'مباشر';
    $('sh-dur').textContent = '';
  } else {
    seek.disabled = false;
    if (!dragging) seek.value = d ? Math.round((p.position / d) * 1000) : 0;
    $('sh-cur').textContent = fmtTime(p.position);
    $('sh-dur').textContent = d ? fmtTime(d) : '—';
  }

  const fav = cur.kind === 'station' ? store.isFavStation(cur.id) : store.isFavTrack(cur.id);
  $('sh-fav').classList.toggle('on', fav);
  $('sh-fav').style.color = fav ? 'var(--accent)' : '';

  if (p.sleepEndsAt) {
    const left = Math.max(0, Math.round((p.sleepEndsAt - Date.now()) / 1000));
    $('sh-sleep-label').textContent = 'مؤقت النوم · ' + fmtTime(left);
  } else {
    $('sh-sleep-label').textContent = 'مؤقت النوم';
  }

  if (cur.kind === 'station') {
    $('sh-dl').style.display = 'none';
  } else {
    $('sh-dl').style.display = '';
    const off = isOffline(cur);
    $('sh-dl-label').textContent = off ? 'محفوظ أوفلاين' : 'أوفلاين';
    setIcon($('sh-dl'), off ? 'check' : 'download');
  }

  if (evt === 'track' || evt === 'queue' || evt === 'init') renderQueueList();
}

function openSheet() {
  const s = $('sheet');
  s.hidden = false;
  requestAnimationFrame(() => s.classList.add('open'));
}

function closeSheet() {
  const s = $('sheet');
  s.classList.remove('open');
  setTimeout(() => { s.hidden = true; }, 280);
}

function sleepModal() {
  const body = h('div', {});
  const wrap = h('div', { class: 'chips', style: 'flex-wrap:wrap' });
  [10, 15, 30, 45, 60, 90].forEach((m) => {
    wrap.append(h('button', {
      class: 'chip', onclick: () => { player.setSleep(m); closeModal(); toast('هيوقف بعد ' + m + ' دقيقة'); },
    }, m + ' دقيقة'));
  });
  body.append(wrap);
  body.append(h('button', {
    class: 'btn-ghost', onclick: () => { player.setSleep(0); closeModal(); toast('اتلغى مؤقت النوم'); },
  }, icon('close'), 'إلغاء المؤقت'));
  openModal('مؤقت النوم', body);
}

async function toggleOfflineFor(cur) {
  if (!cur) return;
  if (cur.kind === 'station') { toast('الراديو المباشر مش بيتحفظ أوفلاين'); return; }
  const btn = $('sh-dl');
  if (isOffline(cur)) {
    await removeOffline(cur);
    toast('اتشال من الأوفلاين');
    renderPlayer(player, 'state');
    document.dispatchEvent(new CustomEvent('library-changed'));
    return;
  }
  btn.disabled = true;
  $('sh-dl-label').textContent = 'بيتحمّل…';
  try {
    const size = await saveOffline(cur);
    toast('متاح أوفلاين (' + (size / 1048576).toFixed(1) + ' ميجا)');
  } catch (e) {
    toast(e.message || 'التحميل فشل');
  }
  btn.disabled = false;
  renderPlayer(player, 'state');
  document.dispatchEvent(new CustomEvent('library-changed'));
}

function wireTabs() {
  document.querySelectorAll('.tab').forEach((b) => {
    b.addEventListener('click', () => {
      setView(b.dataset.view);
      if (b.dataset.view === 'search') setTimeout(() => { const i = $('search-input'); if (i) i.focus(); }, 180);
    });
  });
}

function wirePlayer() {
  $('mini-open').addEventListener('click', openSheet);
  $('mini-play').addEventListener('click', () => player.toggle());
  $('mini-next').addEventListener('click', () => player.next());
  $('sh-play').addEventListener('click', () => player.toggle());
  $('sh-prev').addEventListener('click', () => player.prev());
  $('sh-next').addEventListener('click', () => player.next());
  $('sh-close').addEventListener('click', closeSheet);
  $('sh-sleep').addEventListener('click', sleepModal);
  $('sh-dl').addEventListener('click', () => toggleOfflineFor(player.current));
  $('sh-fav').addEventListener('click', () => {
    const cur = player.current;
    if (!cur) return;
    const on = cur.kind === 'station' ? store.toggleStation(cur) : store.toggleTrack(cur);
    toast(on ? 'اتحفظت في المفضلة' : 'اتشالت من المفضلة');
    renderPlayer(player, 'state');
    document.dispatchEvent(new CustomEvent('library-changed'));
  });
  const seek = $('sh-seek');
  seek.addEventListener('input', () => { dragging = true; });
  seek.addEventListener('change', () => {
    dragging = false;
    const d = player.duration;
    if (d) player.seek((Number(seek.value) / 1000) * d);
  });
  $('modal-close').addEventListener('click', closeModal);
  $('modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });
  $('sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') closeSheet(); });
}

function aboutModal() {
  const body = h('div', { class: 'about' },
    h('p', {}, 'نغم بيجمع تلات حاجات في مكان واحد:'),
    h('ul', {},
      h('li', {}, 'راديو مباشر من خدمة Radio Browser — محطات عامة من مصر والعالم.'),
      h('li', {}, 'موسيقى بترخيص مفتوح (Creative Commons أو ملك عام) من أرشيف الإنترنت، واسم الترخيص مكتوب على كل ألبوم.'),
      h('li', {}, 'ملفاتك انت: بتتخزن على جهازك بس، ومش بتترفع لأي مكان.')),
    h('p', {}, 'مفيش حساب، مفيش إعلانات، ومفيش اشتراك.'),
    h('p', { class: 'muted' }, 'الأغاني المدفوعة زي مكتبة سبوتيفاي أو أنغامي مش موجودة هنا، لأن نشرها محتاج ترخيص من أصحاب الحقوق. اللي موجود بدالها: راديو حقيقي، وموسيقى مرخّصة، ومكتبتك الخاصة.'));
  openModal('عن نغم', body);
}

function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('sw failed', e));
}

async function boot() {
  try { await store.init(); } catch (e) { console.warn(e); }
  initRadio();
  initMusic();
  initLibrary();
  initSearch();
  wireTabs();
  wirePlayer();
  $('btn-about').addEventListener('click', aboutModal);
  registerSW();
  player.setupMediaSession();
  player.on(renderPlayer);
  renderPlayer(player, 'init');
  requestPersistentStorage();
}

window.__nagham = { player, store, setView };

boot();

import { store } from './store.js';

export function isOffline(ref) {
  return !!ref && store.isDownloaded(ref.id);
}

export async function saveOffline(ref) {
  if (!ref) throw new Error('مفيش حاجة مختارة');
  if (ref.kind === 'station') throw new Error('الراديو المباشر مش بيتحفظ أوفلاين');
  const r = await fetch(ref.url, { mode: 'cors' });
  if (!r.ok) throw new Error('السيرفر رفض التحميل (' + r.status + ')');
  const blob = await r.blob();
  if (blob.size < 2048) throw new Error('الملف مش سليم');
  await store.putDownload(ref, blob);
  return blob.size;
}

export async function removeOffline(ref) {
  if (!ref) return;
  await store.removeDownload(ref.id);
}

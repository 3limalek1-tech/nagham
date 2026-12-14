export const catalog = { genres: [], featured: [], pinned: [] };
let promise = null;

export function loadCatalog() {
  if (!promise) {
    promise = fetch('./catalog.json')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('catalog ' + r.status))))
      .then((d) => {
        catalog.genres = Array.isArray(d.genres) ? d.genres : [];
        catalog.featured = Array.isArray(d.featured) ? d.featured : [];
        catalog.pinned = Array.isArray(d.pinned) ? d.pinned : [];
        return catalog;
      })
      .catch((e) => {
        console.warn('catalog failed', e);
        return catalog;
      });
  }
  return promise;
}

export function albumFromStub(doc) {
  return {
    id: doc.identifier,
    title: doc.title || doc.identifier,
    artist: Array.isArray(doc.creator) ? doc.creator.join(', ') : (doc.creator || 'Various'),
    year: doc.year || '',
    license: doc.licenseurl || '',
    tracks: [],
  };
}

export function trackUrl(albumId, file) {
  const path = String(file).split('/').map(encodeURIComponent).join('/');
  return 'https://archive.org/download/' + encodeURIComponent(albumId) + '/' + path;
}

export function trackRef(album, t) {
  return {
    kind: 'archive',
    id: album.id + '/' + t.f,
    title: t.t,
    artist: album.artist || 'Various',
    album: album.title || '',
    cover: 'https://archive.org/services/img/' + encodeURIComponent(album.id),
    dur: t.d || 0,
    url: trackUrl(album.id, t.f),
    live: false,
  };
}

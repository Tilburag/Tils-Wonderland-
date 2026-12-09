// Service Worker: macht die Seite installierbar und startet sie schnell.
// 4.95: Die Programmteile kommen sofort aus dem Speicher; im Hintergrund fragt er bei GitHub nach,
// ob es Neues gibt (vorher wartete jeder der 20 Teile auf GitHub - das kostete auf dem Handy 5 s und mehr).
// Ist etwas neu, sagt er der Seite Bescheid; die lädt dann einmal neu.
// Die Seite selbst (index.html) wird zuerst im Netz gesucht, nach 2,5 s aus dem Speicher genommen.
// Fremde Adressen (KI, Stimmen, Gerät) werden nie angefasst.
const CACHE = 'notizen-v4';
// Die Programmteile (müssen zu js/ passen - tests/pruefen.js prüft das)
const APP_FILES = [
  'css/app.css',
  'js/01-grundlagen.js',
  'js/02-schluessel-sicherung-verbindung.js',
  'js/03-sprache-eingabe.js',
  'js/04-geraet-ki-musik-puls.js',
  'js/05-antwortzeit-ablauf.js',
  'js/06-figuren.js',
  'js/07-ensemble-hoerspiel.js',
  'js/08-gedaechtnis-geschichte.js',
  'js/09-tagebuch-merkmale.js',
  'js/10-buehne-navigation.js',
  'js/11-huelle.js',
  'js/12-zu-zweit-sprache.js',
  'js/13-spiele.js',
  'js/14-hilfe-werkzeuge.js',
  'js/15-3d-ansicht.js',
  'js/16-3d-baukasten.js',
  'js/17-3d-editor.js',
  'js/18-3d-foto-live.js',
  'js/19-start.js',
];
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', ...APP_FILES])).catch(() => {}));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
const sig = (r) => r ? (r.headers.get('etag') || '') + '|' + (r.headers.get('last-modified') || '') + '|' + (r.headers.get('content-length') || '') : '';
let notifyTimer = null;
function notifyUpdate() {
  clearTimeout(notifyTimer);
  notifyTimer = setTimeout(() => self.clients.matchAll({ type: 'window' }).then((cs) => cs.forEach((c) => c.postMessage({ type: 'notizen-updated' }))), 1500);
}
// Im Hintergrund nachfragen; bei Änderung neu speichern und Bescheid sagen
function refresh(req, cache, old) {
  return fetch(req, { cache: 'no-cache' }).then((res) => {
    if (res && res.ok) { const changed = old && sig(old) !== sig(res); cache.put(req, res.clone()).catch(() => {}); if (changed) notifyUpdate(); }
    return res;
  });
}
const isAppFile = (url) => APP_FILES.some((f) => url.pathname.endsWith('/' + f));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (isAppFile(url)) {
    // Sofort aus dem Speicher, im Hintergrund auffrischen
    e.respondWith(caches.open(CACHE).then((cache) => cache.match(req).then((hit) => {
      const net = refresh(req, cache, hit);
      if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
      return net.catch(() => Response.error());
    })));
    return;
  }
  if (req.mode === 'navigate') {
    // Seite: Netz zuerst, aber höchstens 2,5 s warten
    e.respondWith(caches.open(CACHE).then((cache) => cache.match('./').then((hit) => {
      const net = fetch(req, { cache: 'no-cache' }).then((res) => { if (res && res.ok) { if (hit && sig(hit) !== sig(res)) notifyUpdate(); cache.put('./', res.clone()).catch(() => {}); } return res; });
      if (!hit) return net.catch(() => Response.error());
      e.waitUntil(net.catch(() => {}));
      return Promise.race([net.catch(() => hit), new Promise((r) => setTimeout(() => r(hit), 2500))]);
    })));
    return;
  }
  e.respondWith(
    fetch(req, { cache: 'no-cache' }).then((res) => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {}); }
      return res;
    }).catch(() => caches.match(req).then((r) => r || Response.error()))
  );
});

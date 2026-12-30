// Service Worker: macht die Seite installierbar und hält eine Kopie für den Fall ohne Netz.
// Immer beim Server nachfragen (no-cache), damit jede neue Version sofort ankommt - unveränderte Dateien
// kommen dabei als kurze 304-Antwort. 5.01: zurück zu diesem Weg - der Schnellstart aus 4.95 lud bei neuer
// Version ein zweites Mal, dann kam die PIN-Abfrage doppelt. Lieber etwas länger laden, dafür nur einmal.
// Fremde Adressen (KI, Stimmen, Gerät) werden nie angefasst.
const CACHE = 'notizen-v5';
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
  'js/07b-welle.js',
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
  'js/18-koerper.js',
  'js/19-start.js',
];
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', ...APP_FILES])).catch(() => {}));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(req, { cache: 'no-cache' }).then((res) => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {}); }
      return res;
    }).catch(() => caches.match(req).then((r) => r || (req.mode === 'navigate' ? caches.match('./') : Response.error())))
  );
});

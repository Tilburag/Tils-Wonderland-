// ---------- Reading keys and model names ----------
// Settings only reach storage when the save button is pressed, but a key typed
// into a field is plainly meant to be used right away. Half the app already
// fell back to the field and half did not, which showed up as "no key" errors
// while other features using the very same key worked fine. One place now
// decides, and it always prefers what is saved over what is merely typed.
const KEY_FIELDS = {
  companion_apiKey_venice: 'apiKeyVenice',
  companion_elevenKey: 'elevenKey',
};
const MODEL_FIELDS = {
  companion_model_venice: 'modelVenice',
  companion_imageModel: 'imageModel',
};

// localStorage has a hard ceiling of a few megabytes and throws when it is
// reached. A throw in the middle of the save routine means every setting after
// that line is silently skipped - which looks exactly like "the button does
// nothing". So writes go through here, and a failure is reported rather than
// swallowed.
function localStorageBytes() {
  let total = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    total += key.length + (localStorage.getItem(key) || '').length;
  }
  return total;
}


function settingValue(storageKey, fieldMap) {
  const stored = (localStorage.getItem(storageKey) || '').trim();
  if (stored) return stored;
  const field = els[fieldMap[storageKey]];
  return field ? (field.value || '').trim() : '';
}

const apiKeyFor = (storageKey) => settingValue(storageKey, KEY_FIELDS);
const modelFor = (storageKey) => settingValue(storageKey, MODEL_FIELDS);

// ---------- Local database (audio cache and saved stories) ----------
// Synthesised audio is the one thing in this app that costs real money per use,
// and a story played twice is byte-for-byte the same audio. Keeping it in
// IndexedDB rather than memory means a story stays free to replay tomorrow,
// not just for the rest of the session. Blobs can be megabytes, which is also
// why this isn't localStorage.
const DB_NAME = 'companion';
const STORE_AUDIO = 'audio';
const STORE_STORIES = 'stories';
const STORE_IMAGES = 'images';
let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_AUDIO)) db.createObjectStore(STORE_AUDIO);
      if (!db.objectStoreNames.contains(STORE_STORIES)) db.createObjectStore(STORE_STORIES);
      if (!db.objectStoreNames.contains(STORE_IMAGES)) db.createObjectStore(STORE_IMAGES);
    };
    request.onsuccess = () => {
      const db = request.result;
      // Schließt der Browser die Verbindung (Hintergrund, Speicherdruck, anderer
      // Tab mit neuer Version), lieferte jede spätere Abfrage nichts - Galerie
      // schwarz, Porträts nur noch als Vorschau. Dann neu öffnen statt aufgeben.
      db.onclose = () => { dbPromise = null; };
      db.onversionchange = () => { try { db.close(); } catch (e) { quietErr(e); } dbPromise = null; };
      resolve(db);
    };
    request.onerror = () => { dbPromise = null; reject(request.error); };
    request.onblocked = () => { logEvent('msg', { role: 'system', text: 'Datenbank blockiert - ein anderer Tab mit der App ist noch offen. Bitte die anderen Tabs schließen.' }); };
  });
  return dbPromise;
}

function dbRun(store, mode, action, retried) {
  return openDb().then(db => new Promise((resolve, reject) => {
    let tx;
    try { tx = db.transaction(store, mode); }
    catch (e) {
      // Verbindung inzwischen geschlossen: einmal neu öffnen und wiederholen
      if (!retried && /InvalidState|closing|closed/i.test(String(e && (e.name + ' ' + e.message)))) { dbPromise = null; dbRun(store, mode, action, true).then(resolve, reject); return; }
      reject(e); return;
    }
    const request = action(tx.objectStore(store));
    if (mode === 'readwrite') {
      // 5.40: Erst wenn der Vorgang ganz abgeschlossen ist, gilt es als gespeichert - bei vollem Speicher bricht er noch danach ab
      tx.oncomplete = () => resolve(request ? request.result : undefined);
      tx.onabort = () => reject(tx.error || (request && request.error) || new Error('Speichern abgebrochen'));
      tx.onerror = () => reject(tx.error || (request && request.error) || new Error('Speichern ging nicht'));
    } else if (request) {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    } else {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    }
  }));
}

const dbGet = (store, key) => dbRun(store, 'readonly', s => s.get(key));
const dbPut = (store, key, value) => { if (store === STORE_IMAGES && !window.__syncApplying) { try { const m = JSON.parse(localStorage.getItem('syncmeta_img') || '{}'); m[key] = Date.now(); localStorage.setItem('syncmeta_img', JSON.stringify(m)); window.__syncDirtyAt = Date.now(); } catch (e) { quietErr(e); } } syncGoneMark(store, key, false); return dbRun(store, 'readwrite', s => s.put(value, key)); };
const dbDelete = (store, key) => { syncGoneMark(store, key, true); return dbRun(store, 'readwrite', s => s.delete(key)); };
// 5.40: Gelöschte Geschichten und Bilder merken - sonst holte der Geräte-Abgleich sie vom anderen Gerät wieder zurück.
// Wert = Zeitpunkt, positiv: gelöscht, negativ: danach wieder angelegt. Der spätere Vermerk gewinnt.
function syncGone() { try { return JSON.parse(localStorage.getItem('syncmeta_gone') || '{}') || {}; } catch (e) { return {}; } }
function syncGoneSave(g) { try { localStorage.setItem('syncmeta_gone', JSON.stringify(Object.fromEntries(Object.entries(g).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 800)))); } catch (e) { quietErr(e); } }
function syncGoneMark(store, key, gone) {
  if (window.__syncApplying || (store !== STORE_STORIES && store !== STORE_IMAGES)) return;
  const g = syncGone(), k = (store === STORE_STORIES ? 'S|' : 'I|') + key; if (!gone && !(g[k] > 0)) return;
  g[k] = gone ? Date.now() : -Date.now(); syncGoneSave(g); window.__syncDirtyAt = Date.now();
}
function syncGoneMerge(a, b) { const o = Object.assign({}, a); Object.entries(b || {}).forEach(([k, t]) => { if (!o[k] || Math.abs(t) > Math.abs(o[k])) o[k] = t; }); return o; }
const dbKeys = (store) => dbRun(store, 'readonly', s => s.getAllKeys());
const dbAll = (store) => dbRun(store, 'readonly', s => s.getAll());

// Identical text spoken by the same voice with the same model is identical
// audio, so those three things are the key. Nothing else affects the result.
function audioKey(voiceId, modelId, text) {
  const raw = voiceId + '|' + modelId + '|' + text;
  let hash = 5381;
  for (let i = 0; i < raw.length; i++) hash = ((hash * 33) ^ raw.charCodeAt(i)) >>> 0;
  return hash.toString(36) + '_' + raw.length + '_' + voiceId.slice(0, 8);
}

// ---------- Speicher-Pflege ----------
// 1) Den Browser bitten, die Daten nicht bei Platzmangel zu löschen.
// 2) Stimmen-Zwischenspeicher: über 300 MB werden gesprochene Sätze gelöscht,
//    bis wieder unter 200 MB - Musik, Kulisse, Laute und Vorstellungen bleiben.
// 3) Ist der kleine Speicher (localStorage) fast voll, werden die Porträt-
//    Vorschaubilder im Figurenarchiv verkleinert - das Original liegt in der
//    Bild-Datenbank und bleibt unberührt.
const SPEECH_KEY_RE = /^[0-9a-z]+_\d+_[^|]{1,8}(\|ts)?(\|L\d+)?$/;
async function storageHousekeeping() {
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) { quietErr(e); }
  try {
    const est = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : null;
    if (est && est.usage > 350 * 1048576) {
      const keys = await dbKeys(STORE_AUDIO).catch(() => []);
      const meta = audioMeta();
      const speech = keys.filter(k => SPEECH_KEY_RE.test(String(k)) && !meta[k] && !String(k).startsWith(INTRO_PREFIX));
      let freed = 0, n = 0;
      const target = est.usage - 200 * 1048576;
      for (const k of speech) {
        if (freed >= target) break;
        const v = await dbGet(STORE_AUDIO, k).catch(() => null);
        freed += v ? (v.size || (v.blob && v.blob.size) || 0) : 0;
        await dbDelete(STORE_AUDIO, k).catch(quietErr); n++;
      }
      if (n) logEvent('msg', { role: 'system', text: `Speicher: ${n} alte gesprochene Sätze gelöscht (${(freed / 1048576).toFixed(0)} MB).` });
    }
  } catch (e) { quietErr(e); }
  await storageShrink();
}
// 5.59: Vorschaubilder in Stufen verkleinern, bis wieder Luft ist: erst alte Fassungen, dann alle Figuren auf 320, zuletzt auf 256
// Punkte Breite. Nur wo das Original in der Bild-Datenbank liegt - Karten und Galerie zeigen ohnehin das Original.
const LS_WARN = 4.0 * 1048576, LS_GOAL = 3.5 * 1048576;
let thumbSafe = null, shrinking = false;
async function storageShrink() {
  if (shrinking || localStorageBytes() <= LS_WARN) return 0;
  shrinking = true; let n = 0; const before = localStorageBytes(); let total = before;
  try {
    const keys = new Set((await dbKeys(STORE_IMAGES)).map(String)); thumbSafe = keys;
    const stufen = [[160, 0.65, 9000, false], [320, 0.75, 24000, true], [256, 0.7, 15000, true]];
    for (const [w, q, min, aktuell] of stufen) for (const f of figureArchive) for (const v of f.versions) {
      if (total <= LS_GOAL) break;
      if ((v === latestVersion(f)) !== aktuell || !v.image || !v.imageKey || v.image.length < min || !/^data:/.test(v.image) || !keys.has(String(v.imageKey))) continue;
      const full = await dbGet(STORE_IMAGES, v.imageKey).catch(() => null); if (!full || !(full.size > 20000)) continue;
      const alt = v.image, small = await shrinkDataUrl(alt, w, q, 'image/webp').catch(() => null);
      if (small && small.length < alt.length * 0.9 && v.image === alt) { v.image = small; characters.forEach(c => { if (c.image === alt) c.image = small; }); total -= alt.length - small.length; n++; }
    }
    if (n) { saveArchive(); try { saveCharacters(); } catch (e) { quietErr(e); } logEvent('msg', { role: 'system', text: `Speicher: ${n} Vorschaubilder verkleinert, ${(before / 1024).toFixed(0)} → ${(localStorageBytes() / 1024).toFixed(0)} KB (Originale bleiben in der Galerie).` }); }
    if (localStorageBytes() > 4.6 * 1048576) logEvent('msg', { role: 'system', text: 'Speicher weiterhin fast voll - größte Einträge: ' + storageTop() });
  } catch (e) { quietErr(e); } finally { shrinking = false; }
  return n;
}
function storageTop(n) { return Object.keys(localStorage).map(k => [k, (localStorage.getItem(k) || '').length]).sort((a, b) => b[1] - a[1]).slice(0, n || 6).map(([k, l]) => `${k.replace('companion_', '')} ${Math.round(l / 1024)} KB`).join(', '); }
// Notfall, sofort: Bilder alter Fassungen loslassen (nur mit Original in der Datenbank), der Rest wird im Hintergrund verkleinert
function storageRescue(key) {
  if (storageRescue.busy) return false; storageRescue.busy = true;
  try {
    setTimeout(storageShrink, 200);
    let n = 0;
    if (thumbSafe) figureArchive.forEach(f => { const l = latestVersion(f); f.versions.forEach(v => { if (v !== l && v.image && v.imageKey && thumbSafe.has(String(v.imageKey))) { v.image = ''; n++; } }); });
    if (n) localStorage.setItem('companion_figureArchive', JSON.stringify(figureArchive));
    ['live', 'story'].forEach(m => { const raw = localStorage.getItem(castKey(m)); if (raw && /"image":"data:/.test(raw)) { localStorage.setItem(castKey(m), castJson(JSON.parse(raw))); n++; } });
    logEvent('msg', { role: 'system', text: `Speicher war voll beim Sichern von ${key.replace('companion_', '')} - Platz geschaffen (größte Einträge: ${storageTop()}).` });
    return n > 0;
  } catch (e) { quietErr(e); return false; } finally { storageRescue.busy = false; }
}
function shrinkDataUrl(dataUrl, maxW, q, type) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => {
      const sc = Math.min(1, maxW / im.naturalWidth);
      const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * sc); c.height = Math.round(im.naturalHeight * sc);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      resolve(c.toDataURL(type || 'image/jpeg', q));
    };
    im.onerror = reject; im.src = dataUrl;
  });
}
setTimeout(() => { storageHousekeeping(); }, localStorageBytes() > 4.5 * 1048576 ? 2500 : 20000);
function audioCacheEnabled() {
  return (localStorage.getItem('companion_audioCache') ?? 'true') === 'true';
}

async function audioCacheStats() {
  try {
    const all = await dbAll(STORE_AUDIO);
    const bytes = all.reduce((sum, blob) => sum + (blob && blob.size ? blob.size : 0), 0);
    return { count: all.length, mb: (bytes / 1048576).toFixed(1) };
  } catch (e) {
    return { count: 0, mb: '0.0' };
  }
}

// Browsers grant a shared quota per site rather than per store, so audio and
// images compete for the same space - worth showing together.
async function storageStats() {
  try {
    const estimate = navigator.storage && navigator.storage.estimate
      ? await navigator.storage.estimate()
      : null;
    const images = await dbAll(STORE_IMAGES).catch(() => []);
    const imageBytes = images.reduce((sum, b) => sum + (b && b.size ? b.size : 0), 0);
    return {
      images: images.length,
      imageMb: (imageBytes / 1048576).toFixed(1),
      usedMb: estimate && estimate.usage ? (estimate.usage / 1048576).toFixed(0) : null,
      quotaMb: estimate && estimate.quota ? (estimate.quota / 1048576).toFixed(0) : null,
    };
  } catch (e) {
    return { images: 0, imageMb: '0.0', usedMb: null, quotaMb: null };
  }
}

// ---------- Session log ----------
// Everything that happens gets a timestamp on one shared timeline: what was
// said, what motion was asked for, and the raw lines that went to the device.
// Interleaved like that, a transcript actually shows whether the movement
// followed the text or drifted away from it - which is impossible to tell from
// the chat bubbles alone.
const sessionLog = [];
// Genug für mehrere Stunden. Bei schnellen Bewegungen entstehen bis zu 20
// TCODE-Zeilen pro Sekunde - ist der Speicher voll, fallen deshalb zuerst die
// ältesten TCODE-Zeilen weg, nicht Text und Bewegungswerte. Vorher verdrängten
// sie nach 40 Minuten den gesamten Gesprächsanfang.
const SESSION_LOG_MAX = 20000;
const sessionStart = Date.now();

let sessionLogTrimmed = false;
function logEvent(kind, data) {
  try { if (kind === 'msg' && data && data.role && data.role !== 'system' && typeof cpPrivate === 'function' && cpPrivate()) data = Object.assign({}, data, { text: '(privat)' }); } catch (e) { quietErr(e); }
  if (sessionLog.length >= SESSION_LOG_MAX) {
    const i = sessionLog.findIndex(e => e.kind === 'tcode');
    sessionLog.splice(i >= 0 ? i : 0, 1);
    sessionLogTrimmed = true;
  }
  sessionLog.push(Object.assign({ t: Date.now() - sessionStart, kind }, data));
}

function formatOffset(ms) {
  const total = Math.round(ms / 100) / 10;
  const m = Math.floor(total / 60);
  const sec = (total - m * 60).toFixed(1).padStart(4, '0');
  return `${String(m).padStart(2, '0')}:${sec}`;
}

// Speicherstand fürs Protokoll (wird im Hintergrund aktualisiert)
let storageDiag = 'wird geprüft';
async function refreshStorageDiag() {
  try {
    const [ik, ak] = await Promise.all([dbKeys(STORE_IMAGES), dbKeys(STORE_AUDIO)]);
    const keys = new Set(ik);
    const gal = galleryIndex();
    const miss = gal.filter(g => !keys.has(g.key)).length, missT = gal.filter(g => !keys.has(g.key + '_t')).length;
    const portraits = figureArchive.flatMap(f => f.versions.filter(v => v.imageKey)).length;
    const portMiss = figureArchive.flatMap(f => f.versions.filter(v => v.imageKey && !keys.has(v.imageKey))).length;
    const est = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : null;
    const pers = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : null;
    storageDiag = `Bild-Datenbank ${ik.length} Einträge · Galerie ${gal.length} (Original fehlt ${miss}, Vorschau fehlt ${missT}) · Porträts mit Original ${portraits} (fehlt ${portMiss}) · Töne ${ak.length}`
      + (est ? ` · belegt ${(est.usage / 1048576).toFixed(0)} von ${(est.quota / 1048576).toFixed(0)} MB` : '') + ` · dauerhaft ${pers === null ? '?' : pers ? 'ja' : 'nein'} · kleiner Speicher ${(localStorageBytes() / 1024).toFixed(0)} KB (${storageTop(5)})`;
  } catch (e) { storageDiag = 'Datenbank nicht lesbar: ' + (e && e.message); }
}
setTimeout(refreshStorageDiag, 4000); setInterval(refreshStorageDiag, 60000);
function buildSessionExport(full) {   // 4.94: full = ungekürzt (Datei, Berichte für Claude)
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  // Same fallback as everywhere else: a model typed but not yet saved is still
  // the one in use, and the protocol has to name it or it misleads diagnosis.
  const model = modelFor('companion_model_' + provider) || '(Standard)';
  const tts = localStorage.getItem('companion_ttsSource') || 'browser';
  // Steht bei der Figur, nicht mehr global: fürs Protokoll zählt, ob irgendeine
  // mitspielende Figur emotional spricht - danach richtet sich das Sprachmodell.
  const emotional = characters.some(c => !c.isUser && c.emotional);
  const narrator = localStorage.getItem('companion_narratorEnabled') === 'true';

  const deviceInfo = (num) => {
    const pre = 'd' + num;
    const min = localStorage.getItem(`companion_${pre}_minPos`) || '50';
    const max = localStorage.getItem(`companion_${pre}_maxPos`) || '950';
    const cap = localStorage.getItem(`companion_${pre}_speedCap`) || '1';
    const dev = num === 1 ? device1 : device2;
    const desc = (localStorage.getItem(`companion_device${num}Desc`) || '').trim();
    const sl = { eigenbau: 'Eigenbau (TPU-Kern)', 'handy-truegrip2': 'The Handy TrueGrip Gen 2', anderer: 'anderer' }[localStorage.getItem(`companion_${pre}_sleeve`) || ''] || '';
    return `Gerät ${num}: ${dev.isConnected() ? 'verbunden' : 'getrennt'}${handyKeyFrom(localStorage.getItem(`companion_${pre}_ip`)) ? ' (The Handy über Cloud)' : ''}, Grenzen ${min}-${max}, Tempolimit ${cap}${sl ? ', Aufsatz: ' + sl : ''}`
      + (desc ? `\n  Beschreibung: ${desc.slice(0, 300)}` : ' (keine Beschreibung)');
  };

  const head = [
    '# Sitzungsprotokoll ' + new Date().toLocaleString('de-DE'),
    'App-Version: ' + APP_VERSION,
    'Speicher: ' + storageDiag,
    '',
    '## Einstellungen',
    `Modus: ${MODE_LABELS[currentMode] || currentMode}`,
    `KI-Anbieter: ${provider}`,
    `Modell: ${model}`,
    `Sprachausgabe: ${tts}${tts === 'elevenlabs' ? ` (Modellwahl ${elevenModelChoice()}${brokenModels.size ? ', abgelehnt: ' + [...brokenModels].map(m => MODEL_NAMES[m] || m).join(', ') : ''})` : ''}; Stimme folgt Bewegung: ${voiceFollowsMotion() ? 'ja' : 'nein'}; Füll-Laute: ${fillersEnabled() ? 'ja' : 'nein'}`,
    `Erzählerstimme: ${narrator ? 'an' : 'aus'}`,
    `Aufbau: Live ${pace('live')}, Geschichte ${pace('story')}; Figuren wissen vom Gerät: ${deviceAware() ? 'ja' : 'nein'}; Bescheid vor erster Bewegung: ${readyCheckEnabled() ? 'ja' : 'nein'} (Stand: ${readyGate})`,
    `Musik: ${musicEnabled() ? (music.mood ? (MUSIC_STYLES[music.style] ? MUSIC_STYLES[music.style].label + ', ' : '') + MUSIC_MOODS[music.mood].label : 'an, noch nichts') + ', Lautstärke ' + Math.round(musicVolume() * 100) + ' %' : 'aus'}`,
    welleProtokoll(),
    `Pulsgurt: ${hr.connected ? 'verbunden, ' + hr.bpm + ' (Ruhe ' + (hrRest() || '?') + '), bremst ab ' + (hrEdgeAt() || 'nie') : 'nicht verbunden'}`,
    `Raumklang: ${spatialEnabled() ? 'an (Raum ' + (spatial.roomKey || 'room') + ', Audio ' + (spatial.ctx ? spatial.ctx.state : 'noch nicht gestartet') + ')' : 'aus'}`,
    `Geräusche zur Handlung: ${sfxEnabled() ? 'an' : 'aus'}; Steuerfläche: ${motionWish.active ? wishWords().sp + ', ' + wishWords().st : 'nicht benutzt'}`,
    `Geräuschkulisse: ${ambienceEnabled() ? (amb.key ? AMBIENCES[amb.key].label : 'an, noch kein Ort') + ', Lautstärke ' + Math.round(ambVolume() * 100) + ' %' : 'aus'}`,
    `ElevenLabs-Guthaben: ${elevenBalanceLine()}`,
    `Gerät folgt den Worten: ${wordAnchorsOn() ? 'ja' : 'nein'}; Abgleich Gerät ↔ Stimme: ${motionLeadMs() === 0 ? 'gleichzeitig' : (Math.abs(motionLeadMs()) / 1000).toFixed(1).replace('.', ',') + ' s ' + (motionLeadMs() > 0 ? 'früher' : 'später')} (${localStorage.getItem('companion_motionLead') || 'auto'})`,
    `Nähe-Regler: ${arousalEnabled() ? `an (jetzt ${arousal}, Höchstwert ${arousalPeak}, ${edgeCount}x kurz davor)` : 'aus'}; Hinhalten: ${edgingEnabled() ? `an, Ziel ${edgeGoal()}` : 'aus'}`,
    `Modelle eingestellt: Gespräch ${taskModelName('chat') || modelFor('companion_model_venice') || '?'} · Bewegung ${taskModelName('motion') || '(wie Gespräch)'} · Entwurf ${taskModelName('draft') || '(wie Gespräch)'} · Bilder verstehen ${taskModelName('vision') || '?'} · Bilder ${modelFor('companion_imageModel') || '?'} · Video ${(localStorage.getItem('companion_videoModel') || '').trim() || '(Standard)'} · Stimme normal ${elevenModelFor(false)}, emotional ${elevenModelFor(true)}${Object.keys(veniceSwapped).length ? ' · ersetzt: ' + Object.entries(veniceSwapped).map(([a, b]) => a + ' → ' + b).join(', ') : ''}`,
    `Modelle tatsächlich benutzt (diese Sitzung): ${modelUseLine()}`,
    `Anruf/Mikrofon: ${micStateLine()}`,
    `Mikrofon-Zähler (diese Sitzung): ${micStatsLine()}`,
    `Figuren: ${characters.map(c => c.name + (c.isUser ? ' [ich]' : '')).join(', ')}`,
    // 4.50: Die Übersicht aller Figuren steht nicht mehr im Protokoll (zu lang) - dafür gibt es bei den Figuren „📤 Figuren exportieren"
    deviceInfo(1),
    deviceInfo(2),
    '',
    '## Szene',
    (localStorage.getItem('companion_sceneDesc') || '(leer)').slice(0, 1500),
    '',
    '## Verlauf',
    'Legende: TEXT = gesprochen/angezeigt, BEWEGUNG = von der KI gewählte Werte, TCODE = an das Gerät gesendete Zeile, WARUM = was die App entschieden hat und weshalb (Anweisung, Modell, Stimme, Einstellungen).',
    '',
  ];

  // TCODE-Zeilen kommen bis zu zehnmal pro Sekunde. Einzeln aufgeführt machten
  // sie das Protokoll so lang, dass es beim Einfügen in einen Chat abgeschnitten
  // wurde - und zwar das Ende, also genau der neueste Teil. Deshalb: Folgen von
  // TCODE-Zeilen zusammenfassen (die ersten zwei bleiben wörtlich stehen).
  const lines = [];
  let run = null;
  const flushRun = () => {
    if (!run) return;
    const r = run; run = null;
    if (r.items.length <= 3) { r.items.forEach(e => lines.push(`[${formatOffset(e.t)}] TCODE ${e.device}: ${e.line}`)); return; }
    const pos = r.items.map(e => parseInt((e.line.match(/^L0(\d+)/) || [])[1], 10)).filter(Number.isFinite);
    const ms = r.items.map(e => parseInt((e.line.match(/I(\d+)/) || [])[1], 10)).filter(Number.isFinite);
    const ends = [...new Set(r.items.map(e => (e.line.match(/(G-?\d+|<>|<|>)$/) || ['linear'])[0]))].join('/');
    lines.push(`[${formatOffset(r.items[0].t)}] TCODE ${r.device}: ${r.items[0].line}, ${r.items[1].line} … (${r.items.length} Befehle in ${((r.items[r.items.length - 1].t - r.items[0].t) / 1000).toFixed(1)} s, Lage ${Math.min(...pos)}-${Math.max(...pos)}, Dauer ${Math.min(...ms)}-${Math.max(...ms)} ms, Form ${ends})`);
  };
  sessionLog.forEach(e => {
    if (e.kind === 'tcode') {
      if (run && run.device === e.device && e.t - run.items[run.items.length - 1].t < 3000) { run.items.push(e); return; }
      flushRun();
      run = { device: e.device, items: [e] };
      return;
    }
    flushRun();
    const at = '[' + formatOffset(e.t) + ']';
    if (e.kind === 'msg') lines.push(`${at} TEXT ${e.role}: ${e.text}`);
    else if (e.kind === 'why') lines.push(`${at} WARUM: ${e.text}`);
    else if (e.kind === 'motion') lines.push(`${at} BEWEGUNG ${e.device}: ${e.low}-${e.high} @ ${e.bpm} (${e.texture})`);
    else lines.push(`${at} ${e.kind}: ${JSON.stringify(e)}`);
  });
  flushRun();
  // Obergrenze: Wird es trotzdem zu lang, fällt der ÄLTESTE Teil weg - der
  // neueste ist fast immer der, um den es gerade geht.
  const EXPORT_MAX_CHARS = 45000;
  let total = lines.reduce((n, l) => n + l.length + 1, 0), dropped = 0;
  while (!full && total > EXPORT_MAX_CHARS && lines.length > 50) { total -= lines.shift().length + 1; dropped++; }
  if (dropped) lines.unshift(`(… ${dropped} ältere Zeilen ausgelassen, damit das Protokoll beim Einfügen nicht abgeschnitten wird)`);

  const counts = sessionLog.reduce((acc, e) => { acc[e.kind] = (acc[e.kind] || 0) + 1; return acc; }, {});
  const tail = [
    '',
    '## Zusammenfassung',
    `Dauer: ${formatOffset(Date.now() - sessionStart)}`,
    `Einträge: ${Object.entries(counts).map(([k, v]) => `${k}=${v}`).join(', ') || 'keine'}`,
    sessionLogTrimmed ? 'Hinweis: Das Protokoll hat seine Höchstlänge erreicht - die ältesten TCODE-Zeilen wurden entfernt, Text und Bewegungswerte sind vollständig.' : '',
  ];

  return head.concat(lines).concat(tail).join('\n');
}

els.copyLogBtn.onclick = async () => {
  const text = buildSessionExport();
  try {
    await navigator.clipboard.writeText(text);
    addMsg('system', `Protokoll kopiert (${sessionLog.length} Einträge, ${Math.round(text.length / 1024)} KB).`);
  } catch (err) {
    // Clipboard access needs a secure context; if it's refused, fall back to a
    // selectable field so the transcript isn't simply lost.
    const area = document.createElement('textarea');
    area.value = text;
    area.style.cssText = 'position:fixed;left:0;right:0;bottom:0;height:40vh;z-index:999;font-size:12px;';
    document.body.appendChild(area);
    area.select();
    addMsg('system', 'Automatisches Kopieren nicht möglich - der Text steht unten zum Markieren bereit. Zum Schließen erneut auf den Knopf tippen.');
    els.copyLogBtn.onclick = () => { area.remove(); location.reload(); };
  }
};

// ---------- Backup / restore ----------
// Everything this app knows lives under one prefix in browser storage, which
// makes a backup a straight copy of those entries. The point is that the keys
// never have to be typed into the source file: storage is per origin, so
// switching address or clearing site data is what actually loses them, and a
// pasted backup fixes that in one step.
// ======================= 🔄 GERÄTE-ABGLEICH ÜBER GITHUB =======================
// Alle Daten (Einstellungen, Figuren, Beziehungen, Gedächtnis, Geschichten, Werkstattbuch, Bilder) laufen zwischen
// deinen Geräten von selbst gleich - über ein privates GitHub-Repository. Vor dem Hochladen wird alles mit deinem
// Abgleich-Kennwort verschlüsselt (AES-256-GCM, Schlüssel per PBKDF2 aus dem Kennwort): wer das Repository sieht,
// sieht nur Zufallsbytes. Das Kennwort verlässt das Gerät nie. Zusammengeführt wird je Eintrag - das Neuere gewinnt.
const SYNC_SKIP_RE = /^companion_(sync|liveView|refreshProg|quietErrors|pinFails|newFigs)/;   // 5.47: PIN-Fehlversuche gelten nur für dieses Gerät
const sync = { busy: false, key: null, keyFor: '', lastAt: 0, shas: {}, status: '', pendingReload: false, imgQueue: 0 };
function syncCfg() { return { repo: (localStorage.getItem('companion_syncRepo') || '').trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, ''), token: (localStorage.getItem('companion_syncToken') || '').trim(), pass: localStorage.getItem('companion_syncPass') || '', images: localStorage.getItem('companion_syncImages') !== '0' }; }
function syncOn() { const c = syncCfg(); return localStorage.getItem('companion_syncOn') === '1' && /^[\w.-]+\/[\w.-]+$/.test(c.repo) && c.token && c.pass.length >= 8; }
function syncTimes() { try { return JSON.parse(localStorage.getItem('syncmeta_times') || '{}'); } catch (e) { return {}; } }
function syncDels() { try { return JSON.parse(localStorage.getItem('syncmeta_dels') || '{}'); } catch (e) { return {}; } }
function syncImgSkip(k) { let o = {}; try { o = JSON.parse(localStorage.getItem('syncmeta_imgskip') || '{}'); } catch (e) { quietErr(e); } if (k !== undefined) { o[k] = Date.now(); try { localStorage.setItem('syncmeta_imgskip', JSON.stringify(o)); } catch (e) { quietErr(e); } } return o; }
function syncImgTimes() { try { return JSON.parse(localStorage.getItem('syncmeta_img') || '{}'); } catch (e) { return {}; } }
// Ablaufdatum des Tokens (GitHub schickt es bei jeder Antwort mit): rechtzeitig warnen, statt plötzlich 401
function syncTokenExpNote() {
  const ex = localStorage.getItem('companion_syncTokenExp'); const el = document.getElementById('syncTokenExp'); if (!ex) { if (el) el.textContent = ''; return; }
  const d = new Date(ex.replace(' UTC', 'Z').replace(' ', 'T')); if (isNaN(d)) return; const days = Math.round((d - Date.now()) / 86400000);
  if (el) { el.textContent = `Token gültig bis ${d.toLocaleDateString('de-DE')}${days < 14 ? ` - noch ${Math.max(0, days)} Tag${days === 1 ? '' : 'e'}! Rechtzeitig auf GitHub einen neuen erzeugen und auf beiden Geräten eintragen.` : ''}`; el.style.color = days < 14 ? 'var(--danger, #ff7a7a)' : ''; }
  if (days < 14 && localStorage.getItem('companion_syncExpWarned') !== String(days)) { safeSet('companion_syncExpWarned', String(days)); setTimeout(() => showToast(`🔄 Dein GitHub-Token für den Abgleich läuft in ${Math.max(0, days)} Tag${days === 1 ? '' : 'en'} ab - unter Einstellungen → Geräte-Abgleich erneuern`, true), 3000); }
}
function syncSetStatus(t, bad) { sync.status = t; const el = document.getElementById('syncStatus'); if (el) { el.textContent = t; el.style.color = bad ? 'var(--danger, #ff7a7a)' : ''; } }
async function ghApi(path, opts) {
  const c = syncCfg(); opts = opts || {};
  const res = await fetch(`https://api.github.com/repos/${c.repo}/contents/${path}`, { method: opts.method || 'GET', headers: Object.assign({ Authorization: 'Bearer ' + c.token, Accept: opts.accept || 'application/vnd.github.object', 'X-GitHub-Api-Version': '2022-11-28' }, opts.body ? { 'Content-Type': 'application/json' } : {}), body: opts.body ? JSON.stringify(opts.body) : undefined, cache: 'no-store' });
  try { const ex = res.headers.get('github-authentication-token-expiration'); if (ex && ex !== localStorage.getItem('companion_syncTokenExp')) { safeSet('companion_syncTokenExp', ex); syncTokenExpNote(); } } catch (e) { quietErr(e); }
  if (res.status === 404) return null;
  if (res.status === 401 || res.status === 403) throw new Error('GitHub lehnt den Token ab (' + res.status + ') - abgelaufen, neu erzeugt oder ohne Contents-Recht? Neuen Token erzeugen und auf BEIDEN Geräten eintragen');
  if (!res.ok) { const e = new Error('GitHub ' + res.status + ': ' + (await res.text()).slice(0, 120)); e.status = res.status; if (res.status === 409 || res.status === 422) e.conflict = true; throw e; }
  return res;
}
function b64ToBytes(b64) { const bin = atob(String(b64 || '').replace(/\s/g, '')); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }
async function ghGet(path) {   // → ArrayBuffer oder null; merkt sich die sha. Ohne „raw"-Abruf: Inhalt kommt base64 im JSON, große Dateien über die Blob-Schnittstelle
  const meta = await ghApi(path); if (!meta) return null; const j = await meta.json();
  if (!j || Array.isArray(j) || !j.sha) throw new Error('GitHub lieferte für ' + path + ' keine Datei');
  sync.shas[path] = j.sha;
  if (j.encoding === 'base64' && j.content) return b64ToBytes(j.content).buffer;
  if (!j.size) return new ArrayBuffer(0);
  const c = syncCfg();
  const res = await fetch(`https://api.github.com/repos/${c.repo}/git/blobs/${j.sha}`, { headers: { Authorization: 'Bearer ' + c.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, cache: 'no-store' });
  if (!res.ok) throw new Error('GitHub ' + res.status + ' beim Laden von ' + path);
  const b = await res.json(); return b64ToBytes(b.content).buffer;
}
async function ghPut(path, bytes, msg) {
  const b64 = await blobToBase64(new Blob([bytes]));
  if (sync.shas[path] === undefined) { try { const m = await ghApi(path); if (m) sync.shas[path] = (await m.json()).sha; } catch (e) { quietErr(e); } }
  const res = await ghApi(path, { method: 'PUT', body: Object.assign({ message: msg || 'Abgleich', content: b64 }, sync.shas[path] ? { sha: sync.shas[path] } : {}) });
  const j = await res.json(); sync.shas[path] = j.content && j.content.sha;
}
const SYNC_CHECK = 'notizen-abgleich-ok';
function syncNormPass(p) { return String(p || '').normalize('NFC').trim(); }
async function syncPassPrint() { const p = syncCfg().pass; if (!p) return 'kein Kennwort'; const n = syncNormPass(p); const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(n)); const hex = [...new Uint8Array(h).slice(0, 3)].map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase(); return 'Fingerabdruck ' + hex + ' · ' + [...n].length + ' Zeichen' + (n !== p ? ' (Leerzeichen am Rand ignoriert)' : '') + (/[^\x20-\x7e]/.test(n) ? ' · enthält Sonderzeichen' : ''); }
async function syncShowPrint() { const el = document.getElementById('syncPassPrint'); if (el) el.textContent = await syncPassPrint(); }
// Dateiformat 2: "NZ2\0" + eigenes Salz (16) + IV (12) + Daten. Jede Datei trägt ihr Salz selbst - so können
// sich zwei Geräte nie mehr über ein gemeinsames Salz „verheddern" (gleichzeitiges Einrichten, verzögertes GitHub).
const SYNC_MAGIC = [0x4e, 0x5a, 0x32, 0x00];
const syncKeys = { pass: null, map: new Map(), legacy: null };
const syncHex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
function syncLocalSalt() {
  let h = localStorage.getItem('syncmeta_salt') || '';
  if (!/^[0-9a-f]{32}$/.test(h)) { h = syncHex(crypto.getRandomValues(new Uint8Array(16))); try { localStorage.setItem('syncmeta_salt', h); } catch (e) { quietErr(e); } }
  return new Uint8Array(h.match(/../g).map(x => parseInt(x, 16)));
}
async function syncKeyFor(salt, raw) {
  const c = syncCfg(); if (syncKeys.pass !== c.pass) { syncKeys.pass = c.pass; syncKeys.map.clear(); syncKeys.legacy = null; }
  const id = syncHex(salt) + (raw ? 'r' : ''); if (!syncKeys.map.has(id)) syncKeys.map.set(id, deriveBackupKey(raw ? c.pass : syncNormPass(c.pass), salt));
  return syncKeys.map.get(id);
}
async function syncLegacyKeys() {   // alte Dateien (vor 3.58): gemeinsames salt.bin
  if (syncKeys.legacy) return syncKeys.legacy;
  const sb = await ghGet('salt.bin'); if (!sb) return (syncKeys.legacy = []);
  const salt = new Uint8Array(sb), c = syncCfg();
  syncKeys.legacy = [await syncKeyFor(salt)].concat(syncNormPass(c.pass) !== c.pass ? [await syncKeyFor(salt, true)] : []);
  return syncKeys.legacy;
}
const isV2 = b => b.length > 32 && SYNC_MAGIC.every((x, i) => b[i] === x);
async function syncDecRaw(buf) {
  const b = new Uint8Array(buf); if (b.length < 29) throw new Error('kurz');
  if (isV2(b)) { const key = await syncKeyFor(b.slice(4, 20)); return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(20, 32) }, key, b.slice(32))); }
  for (const key of await syncLegacyKeys()) { try { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12))); } catch (e) { quietErr(e); } }
  throw new Error('passt nicht');
}
async function syncEncRaw(bytes) {
  const salt = syncLocalSalt(), iv = crypto.getRandomValues(new Uint8Array(12)), key = await syncKeyFor(salt);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes));
  const out = new Uint8Array(32 + ct.length); out.set(SYNC_MAGIC, 0); out.set(salt, 4); out.set(iv, 20); out.set(ct, 32); return out;
}
// Einmal je Sitzung: passt das Kennwort zu den Daten auf GitHub?
// 4.65: Nie in ein öffentliches Repository abgleichen - auch verschlüsselt soll dort nichts von dir liegen.
async function syncRepoPrivate() {
  const c = syncCfg(); if (sync.privOk === c.repo) return;
  let j = null;
  try { const res = await fetch(`https://api.github.com/repos/${c.repo}`, { headers: { Authorization: 'Bearer ' + c.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' } }); if (res.ok) j = await res.json(); } catch (e) { quietErr(e); }
  if (j && j.private === false) { const e = new Error(`Das Repository ${c.repo} ist ÖFFENTLICH - der Abgleich ist angehalten, damit dort nichts von dir landet. Auf GitHub unter Settings → Danger Zone auf „Private" stellen (oder ein privates Repository eintragen).`); e.publicRepo = true; throw e; }
  if (j && j.private === true) sync.privOk = c.repo;
}
async function syncKey() {
  await syncRepoPrivate();
  const c = syncCfg(); if (sync.key && sync.keyFor === c.repo + c.pass) return sync.key;
  sync.saltHex = syncHex(syncLocalSalt().slice(0, 3));
  const chk = await ghGet('check.bin');
  let ok = !chk;
  if (chk) { try { ok = new TextDecoder().decode(await syncDecRaw(chk)) === SYNC_CHECK; } catch (e) { ok = false; } }
  if (chk && !ok) {   // Prüfdatei kaputt oder aus einem halben Versuch? Wenn die Hauptdatei sich öffnen lässt, passt das Kennwort trotzdem
    const core = await ghGet('core.bin'); if (core) { try { await syncDecRaw(core); ok = true; } catch (e) { quietErr(e); } }
  }
  if (!ok) { sync.key = null; const e = new Error('Das Abgleich-Kennwort passt nicht zu den Daten auf GitHub (hier: ' + await syncPassPrint() + '). Vergleich das mit dem anderen Gerät. Ist es auf beiden gleich, tipp auf EINEM Gerät auf „♻️ Neu anlegen" und danach auf dem anderen auf „Jetzt abgleichen".'); e.wrongPass = true; throw e; }
  if (!chk || !isV2(new Uint8Array(chk))) await ghPut('check.bin', await syncEncRaw(new TextEncoder().encode(SYNC_CHECK)), 'Abgleich-Prüfung');
  sync.key = true; sync.keyFor = c.repo + c.pass; return sync.key;
}
async function syncEnc(bytes) { await syncKey(); return syncEncRaw(bytes); }
async function syncDec(buf, path) {
  try { return await syncDecRaw(buf); } catch (e) {
    if (e.wrongPass) throw e;
    // GitHub liefert direkt nach dem Schreiben manchmal kurz noch einen alten Stand - einmal neu holen
    if (path) { await new Promise(r => setTimeout(r, 2500)); const again = await ghGet(path); if (again) { try { return await syncDecRaw(again); } catch (e2) { if (e2.wrongPass) throw e2; } } else return null; }
    const er = new Error('Datei „' + (path || '?') + '" ließ sich nicht entschlüsseln (' + new Uint8Array(buf).length + ' Byte). Das Kennwort selbst passt - die Datei stammt wohl noch aus einem älteren Versuch. Tipp einmal auf „♻️ Neu anlegen".'); er.badFile = path; throw er;
  }
}
const syncJson = async (path) => { const b = await ghGet(path); if (!b) return null; const d = await syncDec(b, path); return d ? JSON.parse(new TextDecoder().decode(d)) : null; };
const syncPutJson = async (path, obj, msg) => ghPut(path, await syncEnc(new TextEncoder().encode(JSON.stringify(obj))), msg);
async function sha256hex(s) { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join(''); }
async function syncNow(reason) {
  if (!syncOn() || sync.busy) return; if (navigator.onLine === false) { syncSetStatus('Offline - Abgleich, sobald Netz da ist'); return; }
  sync.busy = true; const t0 = Date.now(); let applied = 0, pushed = 0;
  try {
    syncSetStatus('Abgleich läuft …'); sync.stage = 'Prüfung';
    await syncKey();
    // 1. Einstellungen und Figuren: je Schlüssel das Neuere
    sync.stage = 'Daten holen'; const remote = await syncJson('core.bin');
    const times = syncTimes(), dels = syncDels(), firstHere = !localStorage.getItem('companion_syncDone');
    // Erster Abgleich auf einem (z. B. frisch geleerten) Gerät: der Stand auf GitHub gewinnt, Startwerte überschreiben ihn nicht
    const local = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('companion_') && !SYNC_SKIP_RE.test(k)) local[k] = [localStorage.getItem(k), firstHere && !remote ? Date.now() : firstHere && remote ? 0 : (times[k] || 0)]; }
    const merged = { keys: {}, dels: Object.assign({}, remote ? remote.dels || {} : {}) };
    Object.entries(dels).forEach(([k, t]) => { if (!merged.dels[k] || merged.dels[k] < t) merged.dels[k] = t; });
    const rk = remote ? remote.keys || {} : {};
    new Set(Object.keys(local).concat(Object.keys(rk))).forEach(k => {
      const L = local[k], R = rk[k], D = merged.dels[k] || 0;
      let win = !R ? L : !L ? R : (R[1] > L[1] ? R : L);
      if (win && D > win[1]) win = null;   // gelöscht, nachdem es zuletzt geändert wurde
      if (win) merged.keys[k] = win;
      if (win && win === R && (!L || L[0] !== R[0])) { window.__syncApplying = true; try { localStorage.setItem(k, R[0]); times[k] = R[1]; applied++; } catch (e) { quietErr(e); } window.__syncApplying = false; }
      if (!win && L) { window.__syncApplying = true; try { localStorage.removeItem(k); } catch (e) { quietErr(e); } window.__syncApplying = false; applied++; }
      if (win && win === L && (!R || R[0] !== L[0] || R[1] !== L[1])) pushed++;
    });
    // 2. Geschichten und Werkstattbuch: Vereinigung (nichts geht verloren)
    let stories = [], ws = [];
    try { const ks = await dbKeys(STORE_STORIES), vs = await dbAll(STORE_STORIES); stories = ks.map((k, i) => ({ k, v: vs[i] })); } catch (e) { quietErr(e); }
    try { ws = await wbAllSessions(); } catch (e) { quietErr(e); }
    const rGone = remote ? remote.gone || {} : {}, gone = syncGoneMerge(syncGone(), rGone); syncGoneSave(gone);
    if (Object.keys(gone).some(k => gone[k] !== rGone[k]) && Object.keys(gone).length <= 800) pushed++;
    for (const x of stories.filter(x => gone['S|' + x.k] > 0)) { window.__syncApplying = true; try { await dbDelete(STORE_STORIES, x.k); applied++; } catch (e) { quietErr(e); } finally { window.__syncApplying = false; } }
    stories = stories.filter(x => !(gone['S|' + x.k] > 0));
    const rStories = (remote ? remote.stories || [] : []).filter(x => !(gone['S|' + x.k] > 0)), rWs = remote ? remote.ws || [] : [];
    for (const e of rStories) if (!stories.some(x => x.k === e.k)) { try { await dbPut(STORE_STORIES, e.k, e.v); stories.push(e); applied++; } catch (er) { quietErr(er); } }
    for (const r of rWs) if (!ws.some(x => x.id === r.id)) { try { await wbPutSession(r); ws.push(r); } catch (er) { quietErr(er); } }
    if (stories.length > rStories.length || ws.length > rWs.length) pushed++;
    try { window.__syncReloadTimes && window.__syncReloadTimes(); } catch (e) { quietErr(e); }
    localStorage.setItem('syncmeta_times', JSON.stringify(times));
    sync.stage = 'Daten hochladen'; if (pushed || !remote) { await syncPutJson('core.bin', Object.assign(merged, { stories, ws, gone, t: Date.now() }), 'Abgleich ' + new Date().toISOString().slice(0, 16)); }
    localStorage.setItem('companion_syncDone', '1');
    // 3. Bilder: jedes einzeln, verschlüsselt, nur was fehlt oder neuer ist (höchstens 30 je Durchgang)
    let imgUp = 0, imgDown = 0, imgLeft = 0, imgBad = 0, imgFail = 0, failRun = 0;
    if (syncCfg().images) {
      sync.stage = 'Bilderliste'; const man = (await syncJson('images.bin')) || {}; const it = syncImgTimes(); let manChanged = false, budget = 30;
      const keys = await dbKeys(STORE_IMAGES).catch(() => []);
      const localSet = new Set(keys);
      for (const [hk, m] of Object.entries(man)) {
        if ((gone['I|' + m.k] || 0) >= (m.t || 1)) {   // auf einem der Geräte gelöscht
          if (budget <= 0) { imgLeft++; continue; }
          if (localSet.has(m.k)) { window.__syncApplying = true; try { await dbDelete(STORE_IMAGES, m.k); localSet.delete(m.k); } catch (e) { quietErr(e); } finally { window.__syncApplying = false; } }
          try { const p = 'img/' + hk + '.bin', f = await ghApi(p); if (f) await ghApi(p, { method: 'DELETE', body: { message: 'Bild gelöscht', sha: (await f.json()).sha } }); } catch (e) { quietErr(e); }
          delete man[hk]; delete it[m.k]; manChanged = true; budget--; continue;
        }
        if (budget <= 0) { imgLeft++; continue; }
        if (failRun >= 3) { imgLeft++; continue; }
        if (!localSet.has(m.k) || (m.t > (it[m.k] || 0) && m.t > 1)) { sync.stage = 'Bild holen'; let b = null; try { b = await ghGet('img/' + hk + '.bin'); failRun = 0; } catch (er) { if (er.conflict || er.status === 401 || er.status === 403) throw er; imgFail++; failRun++; continue; } if (b) { let dec = null; try { dec = await syncDec(b, 'img/' + hk + '.bin'); } catch (er) { if (er.wrongPass) throw er; imgBad++; continue; } if (!dec) continue; window.__syncApplying = true; await dbPut(STORE_IMAGES, m.k, new Blob([dec], { type: m.type || 'image/jpeg' })); window.__syncApplying = false; it[m.k] = m.t; imgDown++; budget--; } }
      }
      for (const k of keys) {
        if (!localSet.has(k)) continue;
        const lt = it[k] || 1;
        if ((gone['I|' + k] || 0) >= lt) {   // woanders gelöscht und schon aus der Liste - hier auch weg; hier neuer angelegt: behalten
          window.__syncApplying = true; try { await dbDelete(STORE_IMAGES, k); delete it[k]; } catch (e) { quietErr(e); } finally { window.__syncApplying = false; }
          continue;
        }
        const hk = await sha256hex(String(k)), m = man[hk];
        if (m && m.t >= lt) continue;
        if (budget <= 0) { imgLeft++; continue; }
        const skip = syncImgSkip(); if (skip[k] && Date.now() - skip[k] < 6 * 3600000) continue;   // ging zuletzt nicht - später nochmal
        if (failRun >= 3) { imgLeft++; continue; }
        const v = await dbGet(STORE_IMAGES, k).catch(() => null), b = await asBlob(v); if (!b) continue;
        if (b.size > 30 * 1024 * 1024) { syncImgSkip(k); imgFail++; continue; }   // zu groß für GitHub
        sync.stage = 'Bild hochladen';
        try { await ghPut('img/' + hk + '.bin', await syncEnc(new Uint8Array(await b.arrayBuffer())), 'Bild'); failRun = 0; }
        catch (er) { if (er.conflict || er.status === 401 || er.status === 403) throw er; syncImgSkip(k); imgFail++; failRun++; continue; }
        man[hk] = { k, t: lt, type: b.type }; manChanged = true; imgUp++; budget--;
        if (imgUp % 10 === 0) { sync.stage = 'Bilderliste'; await syncPutJson('images.bin', man, 'Bilder'); manChanged = false; }   // Zwischenstand sichern
      }
      if (manChanged) await syncPutJson('images.bin', man, 'Bilder');
      localStorage.setItem('syncmeta_img', JSON.stringify(it));
      if (imgLeft) setTimeout(() => syncNow('Bilder'), failRun >= 3 ? 60000 : 4000);
    }
    sync.conflicts = 0; syncShowPrint().catch(quietErr); sync.lastAt = Date.now(); safeSet('companion_syncLastAt', String(sync.lastAt)); sync.dirty = false;
    syncSetStatus(`Abgeglichen ${new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}: ${applied ? applied + ' vom anderen Gerät übernommen, ' : ''}${pushed ? 'eigene Änderungen hochgeladen, ' : ''}${imgUp || imgDown ? `Bilder ↑${imgUp} ↓${imgDown}${imgLeft ? ' (weitere folgen)' : ''}, ` : ''}${((Date.now() - t0) / 1000).toFixed(1)} s`.replace(/, ([\d.]+ s)$/, ' · $1'));
    logEvent('msg', { role: 'system', text: `🔄 Abgleich (${reason || 'auto'}): ${applied} übernommen, ${pushed ? 'hochgeladen' : 'nichts hochzuladen'}, Bilder ↑${imgUp} ↓${imgDown}${imgBad ? ' (' + imgBad + ' kaputt übersprungen)' : ''}${imgFail ? ' (' + imgFail + ' gingen gerade nicht - später nochmal)' : ''}` });
    if (sync.pendingApplied) { applied = applied || 1; sync.pendingApplied = false; }
    if (applied) { if (!inSession()) { showToast('🔄 Neue Daten vom anderen Gerät - die App lädt kurz neu'); setTimeout(() => location.reload(), 1500); } else { sync.pendingReload = true; showToast('🔄 Neue Daten vom anderen Gerät - werden nach der Sitzung geladen'); } }
  } catch (e) {
    if (e.conflict && (sync.conflicts = (sync.conflicts || 0) + 1) <= 4) {   // das andere Gerät hat gerade gleichzeitig geschrieben (oder GitHub war noch nicht nachgezogen): neu zusammenführen
      if (applied) sync.pendingApplied = true; sync.shas = {}; syncSetStatus('Das andere Gerät war gleichzeitig dran - gleiche gleich nochmal ab …');
      setTimeout(() => { try { syncNow('nochmal'); } catch (er) { quietErr(er); } }, 2500 + Math.random() * 3000); return;
    }
    sync.conflicts = 0; syncShowPrint().catch(quietErr); const stg = sync.stage ? ' (bei: ' + sync.stage + ')' : ''; e.message = e.message + stg; syncSetStatus('Abgleich ging nicht: ' + e.message + (/Failed to fetch|NetworkError|Load failed/.test(e.message) ? ' - keine Verbindung zu GitHub; versucht es gleich wieder' : ''), true); logEvent('msg', { role: 'system', text: '🔄 Abgleich: ' + e.message }); }
  finally { sync.busy = false; }
}
// wann abgleichen: beim Öffnen, beim Zurückkommen, beim Verlassen, und jede Minute, wenn sich etwas geändert hat
setTimeout(() => { try { syncNow('Start'); } catch (e) { quietErr(e); } }, 4000);
document.addEventListener('visibilitychange', () => { try { if (syncOn()) syncNow(document.hidden ? 'verlassen' : 'zurück'); } catch (e) { quietErr(e); } });
setInterval(() => { try { if (!syncOn()) return; if (sync.pendingReload && !inSession()) { sync.pendingReload = false; location.reload(); return; } if ((window.__syncDirtyAt || 0) > sync.lastAt || Date.now() - sync.lastAt > 300000) syncNow('laufend'); } catch (e) { quietErr(e); } }, 60000);
window.addEventListener('online', () => { try { syncNow('Netz zurück'); } catch (e) { quietErr(e); } });
function syncUiInit() {
  setTimeout(() => { syncShowPrint().catch(quietErr); try { syncTokenExpNote(); } catch (e) { quietErr(e); } }, 0);
  syncUiInit.mask = () => { syncShowPrint().catch(quietErr); const c = syncCfg(), g = id => document.getElementById(id); g('syncToken').value = c.token ? '••••••••' + c.token.slice(-4) : ''; g('syncPass').value = c.pass ? '••••••••' : ''; };
  const g = id => document.getElementById(id); if (!g('syncRepo')) return;
  const c = syncCfg(); g('syncRepo').value = c.repo; g('syncToken').value = c.token ? '••••••••' + c.token.slice(-4) : ''; g('syncPass').value = c.pass ? '••••••••' : ''; g('syncImages').checked = c.images; g('syncOnBox').checked = localStorage.getItem('companion_syncOn') === '1';
  const last = +localStorage.getItem('companion_syncLastAt') || 0; syncSetStatus(sync.status || (last ? 'Zuletzt abgeglichen: ' + new Date(last).toLocaleString('de-DE') : 'Noch nicht eingerichtet'));
  g('syncRepo').onchange = () => safeSet('companion_syncRepo', g('syncRepo').value.trim());
  // Nur übernehmen, was du selbst getippt oder eingefügt hast - kein automatisches Ausfüllen durch den Browser
  ['syncToken', 'syncPass'].forEach(id => { const el = g(id); el.dataset.typed = ''; ['keydown', 'paste', 'beforeinput'].forEach(ev => el.addEventListener(ev, (e) => { if (e.isTrusted && !(e.type === 'beforeinput' && /^insertReplacementText$/.test(e.inputType || ''))) el.dataset.typed = '1'; })); el.addEventListener('focus', () => { if (el.value.startsWith('••')) el.select(); }); });
  g('syncToken').onchange = () => { const el = g('syncToken'), v = el.value.trim(); if (!el.dataset.typed) { syncUiInit.mask(); return; } el.dataset.typed = ''; if (v && !v.startsWith('••')) { safeSet('companion_syncToken', v); localStorage.removeItem('companion_syncTokenExp'); showToast('Token gespeichert'); } syncUiInit.mask(); };
  g('syncPass').onchange = () => { const el = g('syncPass'), v = el.value; if (!el.dataset.typed) { syncUiInit.mask(); return; } el.dataset.typed = ''; if (v && !v.startsWith('••')) { if (v.length < 8) { showToast('Kennwort: mindestens 8 Zeichen', true); return; } safeSet('companion_syncPass', v); sync.key = null; showToast('Abgleich-Kennwort gespeichert'); } syncUiInit.mask(); };
  g('syncPassEye').onclick = () => { const el = g('syncPass'); if (el.value.startsWith('••')) { const p = syncCfg().pass; el.value = p; el.dataset.typed = ''; } const hidden = el.style.webkitTextSecurity !== 'none'; el.style.webkitTextSecurity = hidden ? 'none' : 'disc'; if (!hidden) syncUiInit.mask(); };
  g('syncResetBtn').onclick = async () => {
    if (!syncOn()) { showToast('Erst Repository, Token und Kennwort eintragen und „Abgleich an" setzen', true); return; }
    if (!confirm('Die Abgleich-Daten auf GitHub werden verworfen und mit dem Stand DIESES Geräts und dem jetzigen Kennwort neu angelegt. Auf dem anderen Gerät danach dasselbe Kennwort eintragen. Weiter?')) return;
    if (sync.busy) { showToast('Abgleich läuft gerade - gleich nochmal', true); return; }
    sync.busy = true; syncSetStatus('Lege neu an …');
    try {
      const c = syncCfg();
      for (const path of ['check.bin', 'core.bin', 'images.bin', 'salt.bin']) {
        const m = await ghApi(path); if (!m) continue; const j = await m.json();
        await ghApi(path, { method: 'DELETE', body: { message: 'Abgleich neu angelegt', sha: j.sha } });
      }
      sync.key = null; sync.keyFor = ''; sync.shas = {}; syncKeys.legacy = null;
      localStorage.removeItem('companion_syncDone'); localStorage.removeItem('syncmeta_img');
    } catch (e) { sync.busy = false; syncSetStatus('Neu anlegen ging nicht: ' + e.message, true); return; }
    sync.busy = false; await syncNow('neu angelegt');
    // Gegenprobe: frisch hochgeladene Datei sofort wieder holen und entschlüsseln
    try { const back = await ghGet('core.bin'); if (back) { await syncDecRaw(back); syncSetStatus(sync.status + ' · Gegenprobe ok'); logEvent('msg', { role: 'system', text: '🔄 Gegenprobe ok (' + new Uint8Array(back).length + ' Byte)' }); } }
    catch (e) { const b = new Uint8Array(await ghGet('core.bin').catch(() => new ArrayBuffer(0))); const msg = 'Gegenprobe ging nicht: ' + b.length + ' Byte, Anfang ' + [...b.slice(0, 8)].map(x => x.toString(16).padStart(2, '0')).join(' ') + ' - ' + e.message; syncSetStatus(msg, true); logEvent('msg', { role: 'system', text: '🔄 ' + msg }); }
  };
  g('syncImages').onchange = () => safeSet('companion_syncImages', g('syncImages').checked ? '1' : '0');
  g('syncOnBox').onchange = () => { safeSet('companion_syncOn', g('syncOnBox').checked ? '1' : '0'); if (g('syncOnBox').checked) syncNow('eingeschaltet'); };
  g('syncNowBtn').onclick = () => { if (!syncOn()) { showToast('Erst Repository, Token und Kennwort eintragen und „Abgleich an" setzen', true); return; } syncNow('von Hand'); };
}
setTimeout(() => { try { syncUiInit(); } catch (e) { quietErr(e); } }, 500);

function collectSettings() {
  const data = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith('companion_') && key !== 'companion_pinFails') data[key] = localStorage.getItem(key);
  }
  return data;
}

// Was in der Datenbank liegt, ist nicht immer ein Blob (alte Einträge,
// Datenadressen, Objekte mit .blob). Für die Sicherung alles vereinheitlichen.
async function asBlob(v) {
  if (!v) return null;
  if (v instanceof Blob) return v;
  if (v.blob instanceof Blob) return v.blob;
  if (typeof v === 'string' && v.startsWith('data:')) { try { return await (await fetch(v)).blob(); } catch (e) { return null; } }
  if (v instanceof ArrayBuffer || ArrayBuffer.isView(v)) return new Blob([v]);
  return null;
}
function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(new Error('Datei nicht lesbar.'));
    reader.readAsDataURL(blob);
  });
}

function base64ToBlob(base64, type) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: type || 'application/octet-stream' });
}

// The password is stretched before it becomes a key. Without that step a short
// password could be guessed at millions of tries per second; with it, each
// attempt costs real work.
async function deriveBackupKey(password, salt) {
  const base = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

// The file is salt, then nonce, then ciphertext - and nothing else. No header,
// no format marker, no name of this app. Anyone who finds it sees random bytes,
// which is the point: a file that announces what it is has already given away
// more than the contents would.
async function buildEncryptedBackup(password, parts, onProgress) {
  const bundle = { v: 1, at: new Date().toISOString() };

  if (parts.settings) {
    bundle.settings = collectSettings();
    // Werkstattbuch-Sitzungen liegen in einer eigenen Datenbank - früher fehlten sie in der Sicherung
    try { bundle.workshop = await wbAllSessions(); } catch (e) { quietErr(e); }
  }
  if (parts.models) {
    onProgress('3D-Modelle...');
    try {
      const keys = await avTx('readonly', st => st.getAllKeys());
      bundle.models = [];
      for (const k of keys || []) {
        const v = await avGet(k), b = await asBlob(v);
        if (b) bundle.models.push({ k, t: b.type, b: await blobToBase64(b), raw: v instanceof Blob ? 'blob' : v && v.blob instanceof Blob ? 'obj' : 'buf', meta: v && !(v instanceof Blob) && typeof v === 'object' && !(v instanceof ArrayBuffer) ? Object.fromEntries(Object.entries(v).filter(([kk, x]) => !(x instanceof Blob) && !(x instanceof ArrayBuffer))) : null });
        else if (v != null) bundle.models.push({ k, json: v });
      }
    } catch (e) { logEvent('msg', { role: 'system', text: 'Sicherung: 3D-Modelle nicht lesbar - ' + e.message }); }
  }

  if (parts.stories) {
    onProgress('Geschichten...');
    const keys = await dbKeys(STORE_STORIES).catch(() => []);
    const values = await dbAll(STORE_STORIES).catch(() => []);
    bundle.stories = keys.map((k, i) => ({ k, v: values[i] }));
  }

  if (parts.images) {
    onProgress('Bilder...');
    const keys = await dbKeys(STORE_IMAGES).catch(() => []);
    const values = await dbAll(STORE_IMAGES).catch(() => []);
    bundle.images = [];
    let skipped = 0;
    for (let i = 0; i < keys.length; i++) {
      const b = await asBlob(values[i]);
      if (!b) { skipped++; continue; }
      bundle.images.push({ k: keys[i], t: b.type, b: await blobToBase64(b) });
    }
    if (skipped) logEvent('msg', { role: 'system', text: `Sicherung: ${skipped} unlesbare Bildeinträge übersprungen.` });
  }

  if (parts.audio) {
    const keys = await dbKeys(STORE_AUDIO).catch(() => []);
    const values = await dbAll(STORE_AUDIO).catch(() => []);
    bundle.audio = [];
    for (let i = 0; i < keys.length; i++) {
      if (i % 20 === 0) onProgress(`Vertonung ${i} von ${keys.length}...`);
      { const ab = await asBlob(values[i]); if (ab) bundle.audio.push({ k: keys[i], t: ab.type, b: await blobToBase64(ab) }); }
    }
  }

  onProgress('Verschlüssele...');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveBackupKey(password, salt);
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(JSON.stringify(bundle))
  );

  const out = new Uint8Array(16 + 12 + cipher.byteLength);
  out.set(salt, 0);
  out.set(iv, 16);
  out.set(new Uint8Array(cipher), 28);
  return out;
}

async function readEncryptedBackup(buffer, password) {
  if (buffer.byteLength < 40) throw new Error('Die Datei ist zu klein, um eine Sicherung zu sein.');
  const bytes = new Uint8Array(buffer);
  const key = await deriveBackupKey(password, bytes.slice(0, 16));
  let plain;
  try {
    plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bytes.slice(16, 28) },
      key,
      bytes.slice(28)
    );
  } catch (e) {
    // AES-GCM verifies the contents, so a failure here means a wrong password
    // or a damaged file - there is no way to tell which apart, and no need to.
    throw new Error('Falsches Kennwort oder beschädigte Datei.');
  }
  return JSON.parse(new TextDecoder().decode(plain));
}

// Nur Porträts (und fehlende Figuren) aus einer Sicherung übernehmen - nichts
// anderes wird angefasst, es entstehen keine neuen Versionen.
// Nur die Bilder zurück: Galerie und Porträt-Originale in die Bild-Datenbank,
// ohne Figuren, Einstellungen oder Messdaten anzufassen. Die Schlüssel in der
// Sicherung sind dieselben, unter denen Galerie und Figuren sie suchen.
async function mergeImagesFromBackup(bundle) {
  const list = bundle.images || [];
  if (!list.length) throw new Error('In dieser Sicherung sind keine Bilder - beim Erstellen war „Bilder" wohl nicht angehakt.');
  const have = new Set(await dbKeys(STORE_IMAGES).catch(() => []));
  let put = 0, skipped = 0;
  for (const e of list) {
    if (have.has(e.k)) { skipped++; continue; }
    try { await dbPut(STORE_IMAGES, e.k, base64ToBlob(e.b, e.t)); put++; } catch (err) { quietErr(err); }
  }
  hiResCache.clear();
  // Vorschaubilder der Figuren aus den Originalen wieder scharf machen
  // Nur die aktuelle Version je Figur, und nur so groß, dass der kleine
  // Speicher nicht überläuft - die Karten laden ohnehin das Original nach.
  let sharpened = 0; const undo = [];
  for (const f of figureArchive) {
    const v = latestVersion(f);
    if (!v || !v.imageKey) continue;
    const full = await dbGet(STORE_IMAGES, v.imageKey).catch(() => null);
    if (!full) continue;
    try {
      const url = URL.createObjectURL(full);
      const thumb = await shrinkDataUrl(url, 384, 0.84).catch(() => null);
      URL.revokeObjectURL(url);
      if (thumb && (!v.image || thumb.length > v.image.length * 1.15)) { undo.push([v, v.image]); v.image = thumb; sharpened++; }
    } catch (e) { quietErr(e); }
  }
  if (sharpened) { try { saveArchive(); } catch (e) { undo.forEach(([v, img]) => { v.image = img; }); sharpened = 0; } }
  characters = characters.map(x => x.figureId && getFigure(x.figureId) ? characterFromVersion(getFigure(x.figureId), x.version, x.isUser) : x);
  try { saveCharacters(); } catch (e) { quietErr(e); }
  const keys = new Set(await dbKeys(STORE_IMAGES).catch(() => []));
  const gal = galleryIndex(); const galOk = gal.filter(g => keys.has(g.key)).length;
  const port = figureArchive.flatMap(f => f.versions.filter(v => v.imageKey)); const portOk = port.filter(v => keys.has(v.imageKey)).length;
  try { refreshStorageDiag(); } catch (e) { quietErr(e); }
  return `${put} Bilder zurückgeholt${skipped ? `, ${skipped} waren schon da` : ''}. Galerie: ${galOk} von ${gal.length} Bildern vorhanden. Porträts in voller Größe: ${portOk} von ${port.length}.${sharpened ? ` ${sharpened} Vorschaubilder neu erzeugt.` : ''}${galOk < gal.length ? ' Was jetzt noch fehlt, ist nach dieser Sicherung entstanden - „Fehlende Bilder aus der Galerie entfernen" räumt die leeren Kacheln weg.' : ''}`;
}
async function mergePortraitsFromBackup(bundle) {
  let oldArchive = [];
  try { oldArchive = JSON.parse((bundle.settings || {}).companion_figureArchive || '[]'); } catch (e) { quietErr(e); }
  if (!oldArchive.length) throw new Error('In dieser Sicherung sind keine Figuren.');
  const imgs = new Map((bundle.images || []).map(e => [e.k, e]));
  const latestOf = f => f.versions.slice().sort((a, b) => b.v - a.v)[0];
  let swapped = 0, added = 0, thumbOnly = 0, matched = 0, same = 0, fullAdded = 0, noImage = 0; const touched = [];
  for (const of of oldArchive) {
    const ov = latestOf(of); if (!ov) continue;
    const cur = figureArchive.find(f => f.id === of.id) || figureArchive.find(f => (latestVersion(f) || {}).name === ov.name);
    if (!cur) {
      // Figur gibt es hier nicht mehr: komplett zurückholen (mit ihren Bildern)
      for (const v of of.versions) { if (v.imageKey && imgs.has(v.imageKey)) { const e = imgs.get(v.imageKey); await dbPut(STORE_IMAGES, v.imageKey, base64ToBlob(e.b, e.t)); } }
      figureArchive.push(of); added++; touched.push(of.id); continue;
    }
    const cv = latestVersion(cur);
    matched++;
    if (!ov.image) { noImage++; continue; }
    const hasFull = ov.imageKey && imgs.has(ov.imageKey);
    if (ov.image === cv.image) {
      // Gleiches Bild - aber fehlt hier das Original in voller Größe? Dann ergänzen.
      const curFull = cv.imageKey ? await loadFullImage(cv.imageKey).catch(() => null) : null;
      if (!curFull && hasFull) { const e = imgs.get(ov.imageKey); const key = 'img_' + cur.id + '_bk' + Date.now(); await dbPut(STORE_IMAGES, key, base64ToBlob(e.b, e.t)); cv.imageKey = key; cv.lookTag = ''; cv.lookTagSrc = ''; fullAdded++; touched.push(cur.id); }
      else same++;
      continue;
    }
    let key = '';
    if (hasFull) { const e = imgs.get(ov.imageKey); key = 'img_' + cur.id + '_bk' + Date.now(); await dbPut(STORE_IMAGES, key, base64ToBlob(e.b, e.t)); }
    else thumbOnly++;
    cv.image = ov.image; cv.imageKey = key;
    cv.lookTag = ''; cv.lookTagSrc = ''; cv.phantom = {};
    swapped++; touched.push(cur.id);
  }
  saveArchive(); hiResCache.clear();
  characters = characters.map(x => x.figureId && touched.includes(x.figureId) ? characterFromVersion(getFigure(x.figureId)) : x);
  saveCharacters();
  // Merkmale aus den zurückgeholten Porträts neu erkennen (im Hintergrund)
  (async () => { for (const id of touched) { try { await autoPhantom(id, 'Porträt aus Sicherung'); } catch (e) { quietErr(e); } } })();
  const parts = [`${swapped} Porträts getauscht`];
  if (fullAdded) parts.push(`${fullAdded} Porträts in voller Größe ergänzt (Bild war schon da, nur nicht scharf)`);
  if (added) parts.push(`${added} fehlende Figuren zurückgeholt`);
  if (same) parts.push(`${same} waren schon gleich`);
  if (thumbOnly) parts.push(`${thumbOnly} nur als Vorschau - Bilder fehlen in der Sicherung`);
  if (noImage) parts.push(`${noImage} ohne Porträt in der Sicherung`);
  return parts.join(', ') + `. (Sicherung: ${oldArchive.length} Figuren, ${imgs.size} Bilddateien, ${matched} zugeordnet.) Alles andere ist unverändert.`;
}

async function restoreBackup(bundle) {
  const report = [];
  if (bundle.settings) {
    // Läuft der Speicher mitten in der Schleife voll, bliebe ein halb
    // wiederhergestellter Zustand stehen - halb alt, halb neu, und nicht
    // erkennbar welcher Teil welcher ist. Deshalb erst prüfen, dann schreiben.
    const keys = Object.keys(bundle.settings).filter(k => k.startsWith('companion_') && k !== 'companion_pinFails');
    const incoming = keys.reduce((sum, k) => sum + k.length + String(bundle.settings[k]).length, 0);
    const replaced = keys.reduce((sum, k) => sum + k.length + (localStorage.getItem(k) || '').length, 0);
    if (localStorageBytes() - replaced + incoming > 4_500_000) {
      throw new Error('Die Sicherung passt nicht in den Speicher des Browsers. '
        + 'Bitte zuerst Figurenbilder oder aufbewahrte Vertonung löschen.');
    }
    keys.forEach(k => safeSet(k, bundle.settings[k]));
    report.push(`${keys.length} Einstellungen`);
  }
  if (Array.isArray(bundle.workshop)) {
    for (const r of bundle.workshop) { try { await wbPutSession(r); } catch (e) { quietErr(e); } }
    report.push(`${bundle.workshop.length} Werkstattbuch-Sitzungen`);
  }
  if (Array.isArray(bundle.models)) {
    let n = 0;
    for (const e of bundle.models) { try {
      let v; if (e.json !== undefined) v = e.json; else { const bl = base64ToBlob(e.b, e.t); v = e.raw === 'blob' ? bl : e.raw === 'obj' ? Object.assign({}, e.meta || {}, { blob: bl }) : await bl.arrayBuffer(); }
      await avPut(e.k, v); n++; } catch (err) { quietErr(err); } }
    report.push(`${n} 3D-Modelle`);
  }
  if (Array.isArray(bundle.stories)) {
    for (const e of bundle.stories) await dbPut(STORE_STORIES, e.k, e.v);
    report.push(`${bundle.stories.length} Geschichten`);
  }
  if (Array.isArray(bundle.images)) {
    for (const e of bundle.images) await dbPut(STORE_IMAGES, e.k, base64ToBlob(e.b, e.t));
    report.push(`${bundle.images.length} Bilder`);
  }
  if (Array.isArray(bundle.audio)) {
    let ok = 0, failed = 0;
    for (let i = 0; i < bundle.audio.length; i++) {
      const e = bundle.audio[i];
      try { await dbPut(STORE_AUDIO, e.k, base64ToBlob(e.b, e.t)); ok++; }
      catch (err) { failed++; if (/quota/i.test(String(err && (err.name || err.message)))) { failed += bundle.audio.length - i - 1; break; } }
      bundle.audio[i] = null;   // Speicher gleich wieder freigeben
      if (i % 25 === 0) els.bkInfo.textContent = `Stelle Töne wieder her … ${i} von ${bundle.audio.length}`;
    }
    report.push(`${ok} Tonstücke` + (failed ? ` (${failed} passten nicht mehr in den Speicher)` : ''));
  }
  return report.join(', ') || 'nichts';
}

// Went missing when a later rewrite replaced the block it lived in - which is
// exactly why the save button appeared to do nothing: the call threw, and every
// setting after it was skipped without a word.
function updateTrackVisibility() {
  const hasTwo = (localStorage.getItem('companion_device2Desc') || '').trim().length > 0;
  document.body.classList.toggle('two-devices', hasTwo);
}

// Five identical error lines say nothing more than one does, and they push the
// conversation off the screen. A repeat is counted on the existing line instead.
let lastMsg = null;

// Das Transcript ist nur im Live-Modus sichtbar. Rückmeldungen aus den
// Einstellungen oder der Figurenseite landeten dort trotzdem - und damit
// nirgends. Sie gehen jetzt zusätzlich in einen Streifen am unteren Rand.
function showToast(text, isWarning) {
  if (!els.toastHost) return;
  // 4.13: Vorhang (dunkle Fläche „Augen zu") - keine Hinweise, nur Warnungen (die stehen im Protokoll ohnehin)
  try { if (!isWarning && els.padOverlay && els.padOverlay.style.display !== 'none') { logEvent('msg', { role: 'system', text: 'Hinweis (im Vorhang nicht gezeigt): ' + text }); return; } } catch (e) { quietErr(e); }
  const node = document.createElement('div');
  node.className = 'toast' + (isWarning ? ' warn' : '');
  node.textContent = text;
  els.toastHost.appendChild(node);
  requestAnimationFrame(() => node.classList.add('shown'));
  // Antippen blendet sofort aus; sonst nach ein paar Sekunden von selbst.
  const dismiss = () => {
    node.classList.remove('shown');
    setTimeout(() => node.remove(), 220);
  };
  node.onclick = dismiss;
  setTimeout(dismiss, isWarning ? Math.min(6000, 3000 + text.length * 25) : Math.min(3500, 2000 + text.length * 15));
  // Höchstens zwei auf einmal (drei verdeckten im Gespräch das halbe Bild); gleiche Meldung nicht doppelt
  [...els.toastHost.children].forEach(c => { if (c !== node && c.textContent === text) c.remove(); });
  while (els.toastHost.children.length > 2) els.toastHost.firstChild.remove();
}

// 4.12: Ruhiger Gesprächsverlauf - im Live-Gespräch nur wichtige Systemzeilen zeigen (Protokoll bekommt alles)
const IMPORTANT_SYS = /fehl|fehler|konnte nicht|nicht (geladen|verbunden|erreichbar|möglich|übernommen)|keine verbindung|internet|verbunden|getrennt|bitte|angehalten|wartet|bereit|schlüssel|guthaben|abgebrochen|braucht|mindestens|niemand|gekommen|geschafft|gewonnen|sieg|punktlandung|zu früh|zu spät|🏆|⚠|❗|💾|📷|wähle|stimm ab|abstimm/i;
function quietSysOn() { return localStorage.getItem('companion_quietSys') !== '0'; }
function quietSysHides(text) {
  try { return quietSysOn() && currentMode === 'live' && inSession() && !IMPORTANT_SYS.test(String(text || '')); } catch (e) { return false; }
}
function addMsg(role, text) {
  logEvent('msg', { role, text });
  if (role === 'system' && quietSysHides(text)) return;

  // Fehlgeschlagen/konnte nicht: als Warnung einfärben, damit ein Problem nicht
  // wie eine Bestätigung aussieht.
  if (role === 'system' && els.transcript.style.display === 'none') {
    showToast(text, /fehlgeschlagen|konnte nicht|nicht geladen|Bitte |voll|fehler/i.test(text));
  }

  if (lastMsg && lastMsg.role === role && lastMsg.text === text
      && Date.now() - lastMsg.at < 60000 && lastMsg.node.isConnected) {
    lastMsg.count += 1;
    lastMsg.at = Date.now();
    lastMsg.node.textContent = text + ' (' + lastMsg.count + '\u00d7)';
    els.transcript.scrollTop = els.transcript.scrollHeight;
    return;
  }

  const div = document.createElement('div');
  div.className = 'msg ' + role;
  div.textContent = text;
  els.transcript.appendChild(div);
  lastMsg = { role, text, node: div, count: 1, at: Date.now() };
  els.transcript.scrollTop = els.transcript.scrollHeight;
}

// ---------- Connection (WebSocket to the TCodeESP32 firmware) ----------
// BLE is not an option with this firmware: it disables Bluetooth as soon as it
// joins a WLAN, so the two can never be active at the same time. Raw UDP (the
// firmware's native TCode transport on port 8000) isn't reachable from browser
// JavaScript either. What does work is the firmware's own WebSocket handler,
// which accepts plain TCode lines terminated by a newline - verified against
// the device rather than guessed.
//
// How this page is served matters, and not in the way one might expect: Chrome
// only permits local network access from a secure context, and asks the user
// for permission when it happens. A hosted HTTPS page qualifies (as does
// http://localhost); a page opened as a file:// does NOT, and is blocked
// without any prompt at all. So hosting this file is the working setup -
// verified against the device, not assumed.
const WS_PATH = '/ws';
const WS_MAX_BUFFER = 96; // höchstens ~4 Zeilen unterwegs - 4096 Byte waren ~200 Befehle Rückstau, das Gerät hinkte dann sekundenlang hinterher

// The ESP32's websocket server has a small internal message queue and simply
// drops the client when it overflows. The browser can't see that queue at all
// (bufferedAmount only covers the local side), so the only reliable protection
// is to not send faster than the device can drain. These numbers are the
// ceiling; the gap adapts upward on its own if drops still happen.
const WS_SEND_GAP_START_MS = 110;
const WS_SEND_GAP_MAX_MS = 260;
const WS_SEND_GAP_STEP_MS = 40;

// Retrying every 3s forever floods the transcript when a device is simply off.
// Back off instead, and only say something on the first drop and on recovery.
const WS_RECONNECT_MIN_MS = 1500;
const WS_RECONNECT_MAX_MS = 5000;   // früher 20 s - nach einem Aussetzer dauerte es bis zu zwei Minuten
// Lebenszeichen: nach dieser Stille eine Statusabfrage ("D0" - fragt nur die
// Gerätekennung ab, bewegt nichts), damit Handy und ESP32 die Verbindung in
// Pausen nicht schlafen legen.
const WS_KEEPALIVE_MS = 8000;

// 4.49: Wellenhub - eine Welle auf der Welle. Der Grundhub läuft als Sinus über den Bereich (phB = Phase 0-1),
// darauf liegt eine zweite, schnellere Sinuswelle (phR) mit eigener Weite amp. Weil beide Takte nicht im festen
// Verhältnis stehen, sitzen die kleinen Wellen bei jedem Hub an einer anderen Stelle. side 'up'/'down': nur auf dem
// Weg nach oben bzw. unten, zu den Umkehrpunkten hin weich ausgeblendet. Ist amp groß, werden aus den Wellen kleine
// Gegenhübe mitten im Hub - eine Bewegung, die so kein Mensch macht.
function wellenAt(phB, phR, lo, hi, amp, side) {
  const base = lo + (hi - lo) * (0.5 - 0.5 * Math.cos(2 * Math.PI * phB));
  const dir = Math.sin(2 * Math.PI * phB);   // > 0: auf dem Weg nach oben
  const gate = side === 'up' ? Math.max(0, dir) : side === 'down' ? Math.max(0, -dir) : 1;
  return base + amp * gate * Math.sin(2 * Math.PI * phR);
}
const MOTION_LIMITS = {
  minIntervalMs: 130,        // fastest command cadence the websocket link sustains
  // Früher 160. Die eigentliche Grenze liegt woanders: Ein Halbhub dauert
  // mindestens minIntervalMs, das ergibt höchstens rund 230 Hübe pro Minute,
  // und lange Hübe bremst maxUnitsPerSec ohnehin von selbst. Was darunter
  // liegt, darf die KI jetzt nutzen - schnell geht vor allem kurz.
  maxBpm: 230,               // full strokes per minute
  maxUnitsPerSec: 5000,      // fastest carriage travel at speed cap 1.0, on the 0-999 scale
  minSeparation: 0.05,       // shortest usable stroke (früher 0.12 - kurze Hübe wurden aufgeweitet)
  tremorMinAmp: 12,          // Zittern: kleinste Weite auf der 0-999-Skala (etwa 1,5 mm)
  tremorMaxAmp: 90,          // Zittern: größte Weite - darüber ist es kein Zittern mehr
  rampMs: 700,               // how long a change of pace takes to blend in
  jitter: 0.12,              // slight timing irregularity so long stretches don't feel machine-made
};

// TCode v0.3 and later read the digits after the axis letter as a decimal
// fraction, so "L050" means 0.50 - mid travel - rather than 5%. Without padding,
// a low position silently turns into a middle one whenever the number happens to
// be short, which is exactly the kind of thing that reads as "random".
// 4.85: Antwort auf D1 auswerten. v0.3 + weiche Bewegung an = die Zusätze G0/<> würden falsch
// gelesen -> weiche Bewegung aus. v0.4 + aus = einmal darauf hinweisen.
let tcodeHintShown = false;
function tcodeVersionFound(label, v) {
  try {
    whyLog(`${label}: Firmware spricht TCode v${v}; weiche Bewegung ist ${smoothMotionEnabled() ? 'an' : 'aus'}.`);
    if (v === '0.3' && smoothMotionEnabled()) {
      safeSet('companion_smoothMotion', 'false');
      try { if (els.smoothMotion) els.smoothMotion.checked = false; } catch (e) { quietErr(e); }
      addMsg('system', label + ' spricht TCode v0.3 - „Weiche Bewegung“ braucht v0.4 und ist deshalb ausgeschaltet. In der Firmware-Weboberfläche lässt sich „TCode version“ auf v0.4 stellen.');
    } else if (v === '0.4' && !smoothMotionEnabled() && !tcodeHintShown) {
      tcodeHintShown = true;
      addMsg('system', label + ' kann TCode v0.4 - unter Einstellungen → Gerät lässt sich „Weiche Bewegung“ einschalten (runde Umkehrpunkte, fließende Übergänge).');
    }
  } catch (e) { quietErr(e); }
}
function tcodePos(pos) {
  return String(Math.max(0, Math.min(999, Math.round(pos)))).padStart(3, '0');
}

// 5.15: The Handy über die Handy-Cloud (API v2, HDSP-Direktmodus) - Versuch, ohne echtes Gerät getestet.
// Grundlage: offener Quellcode von MultiFunPlayer (TheHandyOutputTarget.cs) und defucilis/thehandy (Handy.ts):
// Basis https://www.handyfeeling.com/api/handy/v2/, Kopfzeile X-Connection-Key, GET connected / info,
// PUT mode {mode:2} (HDSP), PUT slide {min,max}, PUT hdsp/xpt {position 0-100, duration ms, stopOnTarget, immediateResponse}.
// Verhält sich nach außen wie ein WebSocket: die App schickt weiter TCode-Zeilen („L0500I300"), hier werden sie übersetzt.
const HANDY_API = 'https://www.handyfeeling.com/api/handy/v2/';
function handyKeyFrom(ip) { const m = String(ip || '').trim().match(/^handy:\s*([A-Za-z0-9_-]{4,64})$/i); return m ? m[1] : ''; }
class HandySocket {
  constructor(key, label) {
    this.key = key; this.label = label; this.readyState = 0; this.busy = false; this.next = null; this.lastAt = 0; this.timer = null;
    this.onopen = null; this.onclose = null; this.onmessage = null; this.onerror = null;
    this.start();
  }
  async api(method, path, body) {
    const res = await fetch(HANDY_API + path, { method, cache: 'no-store', headers: Object.assign({ 'X-Connection-Key': this.key, 'Accept': 'application/json' }, body ? { 'Content-Type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined });
    let j = null; try { j = await res.json(); } catch (e) { j = null; }
    if (!res.ok) throw new Error(res.status === 502 ? 'Gerät nicht online (502)' : res.status === 504 ? 'Gerät antwortet nicht (504)' : 'Handy-Cloud ' + res.status + (j && j.error ? ': ' + (j.error.message || j.error.name || '') : ''));
    if (j && j.error) throw new Error('Handy-Cloud: ' + (j.error.message || j.error.name || j.error.code));
    return j || {};
  }
  async start() {
    try {
      const c = await this.api('GET', 'connected');
      if (!c.connected) throw new Error('The Handy ist nicht mit der Cloud verbunden - WLAN-Verbindung am Gerät prüfen');
      try { const info = await this.api('GET', 'info'); if (info.fwStatus === 1) addMsg('system', this.label + ': Firmware-Update für The Handy nötig (in der Handy-App).'); if (info.fwVersion) whyLog(this.label + ': The Handy, Firmware ' + info.fwVersion); } catch (e) { quietErr(e); }
      await this.api('PUT', 'mode', { mode: 2 });                 // 2 = HDSP (direkte Position)
      try { await this.api('PUT', 'slide', { min: 0, max: 100 }); } catch (e) { quietErr(e); }   // Grenzen regelt die App selbst
      if (this.readyState === 3) return;
      this.readyState = 1; if (this.onopen) this.onopen();
      this.timer = setInterval(async () => { try { const k = await this.api('GET', 'connected'); if (!k.connected) this.close(); } catch (e) { quietErr(e); } }, 20000);
    } catch (e) {
      addMsg('system', this.label + ' (The Handy): ' + (e && e.message && /Failed to fetch|NetworkError/i.test(e.message) ? 'Handy-Cloud nicht erreichbar (Netz oder Browser blockiert)' : e.message));
      this.close();
    }
  }
  // TCode-Zeilen übersetzen. Nur die Längsachse (L0); bei vielen Zeilen zählt die jeweils neueste - die Cloud ist langsamer als WLAN.
  send(text) {
    if (this.readyState !== 1) return;
    String(text || '').split(/\n+/).forEach(line => {
      const s = line.trim(); if (!s) return;
      if (/^D1$/i.test(s)) { setTimeout(() => { if (this.onmessage) this.onmessage({ data: 'TCode v0.3 (The Handy über Cloud)' }); }, 50); return; }
      const m = s.match(/L0(\d{1,5})(?:I(\d{1,6}))?/i); if (!m) return;
      const pos = Math.max(0, Math.min(100, parseInt(m[1], 10) / Math.pow(10, m[1].length) * 100));
      const dur = m[2] ? Math.max(20, Math.min(20000, parseInt(m[2], 10))) : 150;
      this.next = { position: Math.round(pos * 10) / 10, duration: dur };
    });
    this.pump();
  }
  async pump() {
    if (this.busy || !this.next || this.readyState !== 1) return;
    const p = this.next; this.next = null; this.busy = true;
    try { await this.api('PUT', 'hdsp/xpt', { position: p.position, duration: Math.round(p.duration), stopOnTarget: true, immediateResponse: true }); }
    catch (e) { quietErr(e); if (/nicht online|antwortet nicht/.test(e.message)) { addMsg('system', this.label + ' (The Handy): ' + e.message); this.close(); } }
    finally { this.busy = false; if (this.next) this.pump(); }
  }
  close() {
    if (this.readyState === 3) return;
    const wasOpen = this.readyState === 1; this.readyState = 3; clearInterval(this.timer);
    if (wasOpen) { this.api('PUT', 'mode', { mode: 0 }).then(() => this.api('PUT', 'hamp/stop')).catch(quietErr); }   // sicher anhalten
    if (this.onclose) this.onclose({ code: 1000 });
  }
}
// 5.28/5.38: „Natürlich" - menschlichere Hübe (Standard an). Werte aus 11 FapTap-Mitschnitten (rund 5500 Züge):
// Echte Bewegung würfelt nicht jeden Hub neu. Sie besteht aus Serien fast gleicher Hübe (über die Hälfte aller Hübe
// liegt in Serien ab 3), dazwischen ein deutlicher Wechsel: Tiefe, Tempo oder beides. Oft bleibt dabei ein Ende stehen.
// Kurze Hübe gehen schneller (Zeit ~ Hub^0,73), schnelle Hübe sind gleichmäßiger als langsame, Pausen sind selten (1-2 %).
const NATURAL_TEXTURES = ['smooth', 'sine', 'accel'];
function naturalOn() { try { return localStorage.getItem('companion_natural') !== '0'; } catch (e) { return true; } }
// Neue Serie. v = 0 (schnell) bis 1 (langsam), wide = 0 bis 1 (in sehr kleinen Bereichen kaum Abweichung)
// B = Steckbrief der Stellung (js/18-koerper.js) oder nichts
function naturalPhrase(prev, v, wide, r, B) {
  const x = r(), n = r(), short = B ? B.short : 0.28, rest = 0.9 - short, len = B ? B.len : 1, one = 0.56 / Math.max(0.8, len);
  let d = x < rest * 0.61 ? 0.92 + r() * 0.08 : x < rest ? 0.68 + r() * 0.24 : x < 0.9 ? 0.32 + r() * 0.3 : prev.depth;
  d = 1 - (1 - d) * (0.65 + 0.5 * v) * wide;
  const drift = Math.log(prev.f) * 0.45 + (r() + r() - 1) * 0.6;
  return {
    left: n < one ? 1 : n < one + (1 - one) / 2 ? 2 + Math.floor(r() * 2 * len) : 4 + Math.floor(r() * 8 * len),
    depth: Math.max(0.3, Math.min(1, d)),
    top: d > 0.9 || r() < (B ? 1 - B.bottom : 0.6),   // kürzere Hübe: 60 % am oberen Ende, sonst am unteren (je Stellung anders)
    f: Math.exp(Math.max(-0.42, Math.min(0.42, drift))),
  };
}
// 5.39: Ermüdung - wer lange nah an seiner Grenze arbeitet, wird für ein paar Hübe langsamer und zieht dann wieder an
function naturalTired(m, B, ms, span, r) {
  if (!B || B.free) { m.tired = 0; m.rest = 0; return 1; }
  if (m.rest > 0) { m.rest--; return 1.35; }
  const load = (30000 / Math.max(1, ms)) / bodyMaxBpm(B, span);
  m.tired = Math.max(0, (m.tired || 0) + (load > 0.7 ? load - 0.6 : -0.5) * ms / 30000);
  if (m.tired < 1) return 1;
  m.tired = 0.35; m.rest = 5 + Math.floor(r() * 5); return 1.2;
}
// Liefert für einen halben Hub Ziel, Fahrzeit und Verweilzeit. m merkt sich die laufende Serie.
function naturalStroke(m, low, high, goingUp, ms, rnd) {
  const r = rnd || Math.random;
  const span = Math.max(0, high - low);
  const t = m.target, key = t ? [Math.round(t.low), Math.round(t.high), Math.round(t.bpm), t.texture].join('|') : '-';
  const v = Math.max(0, Math.min(1, (ms - 150) / 650)), wide = Math.max(0, Math.min(1, span / 250));
  const B = m.body || null;
  let p = m.nPhrase;
  if (!p || m.nKey !== key) {
    // Neue Vorgabe: die erste Serie genau so, wie verlangt - sonst passt es nicht zu den Worten
    m.nKey = key; m.nBack = null;
    p = m.nPhrase = { left: 3 + Math.floor(r() * 2), depth: 1, top: true, f: 1 };
  } else if (!goingUp && --p.left <= 0) {      // gewechselt wird oben, vor dem Weg nach unten
    const back = m.nBack; m.nBack = null;
    if (back && r() < 0.6) p = Object.assign({}, back, { left: 1 + Math.floor(r() * 4) });   // nach einem einzelnen Ausreißer zurück in den alten Zug
    else { const old = p; p = naturalPhrase(old, v, wide, r, B); if (p.left === 1) m.nBack = old; }
    m.nPhrase = p;
  }
  const lo = p.top ? high - span * p.depth : low, hi = p.top ? high : low + span * p.depth;
  const jitter = span * 0.03 * (0.5 + v), ratio = B ? B.ratio : 1.1;
  const pos = goingUp ? hi - r() * jitter : lo + r() * jitter;
  // 5.45: Zählt der Weg, der wirklich ansteht. Beginnt eine Serie kurzer Hübe am anderen Ende, geht der erste Weg noch über die
  // ganze Strecke - vorher in der Zeit eines kurzen Hubs, also mitten im Langsamen ein Ruck mit gut zweieinhalbfachem Tempo.
  const way = span > 0 && Number.isFinite(m.lastPos) ? Math.min(2.6, Math.abs(m.lastPos - pos) / span) : 0;
  const f = p.f * Math.pow(Math.max(p.depth, way), 0.73) * 1.13 * (goingUp ? 2 * ratio : 2) / (1 + ratio) * (1 + (r() - 0.5) * 0.2) * naturalTired(m, B, ms, span, r);
  const dwell = goingUp && r() < 0.01 + 0.03 * v ? Math.round(250 + r() * 500) : 0;
  return { pos: Math.max(low, Math.min(high, pos)), ms: Math.max(MOTION_LIMITS.minIntervalMs, Math.round(ms * f)), dwell };
}

// 5.45: Stöße wiederholten sich hundertfach auf den Punkt genau gleich. Die ersten zwölf Halbhübe bleiben wie verlangt, danach
// wechseln Serien von 4 bis 11 Stößen leicht in Tiefe (bis 18 %) und Tempo (±10 %). Der harte Anschlag bleibt immer am selben Ende.
function pulseVary(m, low, high, goingUp, ms, rnd) {
  const r = rnd || Math.random, t = m.target || {}, key = [t.low, t.high, t.bpm].join('|');
  if (m.pKey !== key || !m.pVar) { m.pKey = key; m.pVar = { left: 7, depth: 1, f: 1 }; }
  else if (!goingUp && --m.pVar.left <= 0) m.pVar = { left: 4 + Math.floor(r() * 8), depth: r() < 0.5 ? 1 : 0.82 + r() * 0.18, f: 0.9 + r() * 0.2 };
  const p = m.pVar;
  return { pos: goingUp ? high : high - (high - low) * p.depth, ms: Math.max(MOTION_LIMITS.minIntervalMs, Math.round(ms * p.f)) };
}
// 5.45: Zittern und Wellen beginnen an einer festen Stelle. Steht das Gerät weit weg, fährt es erst weich dorthin (höchstens dreiviertel
// Sekunde) - vorher riss es die Strecke in einer Zehntelsekunde ab, auch bei „langsam" und „zart". Liefert die Fahrzeit oder 0.
function approachMs(from, to, bpm) {
  const d = Math.abs(to - from); if (!(d > 130)) return 0;
  const v = 700 + Math.max(0, Math.min(230, bpm || 0)) / 230 * 1800;   // Einheiten je Sekunde: ruhig 700, treibend bis 2500
  return Math.round(Math.max(140, Math.min(750, d / v * 1000)));
}

function createDevice(connectBtn, bleStatusEl, motionStatusEl, trackFillEl, label, settingsPrefix) {
  const state = {
    socket: null,
    wantConnected: false, // set by the user; drives whether we retry after a drop
    reconnectTimer: null,
    reconnectDelay: WS_RECONNECT_MIN_MS,
    dropAnnounced: false,
    everConnected: false,
    // outbound throttle
    pending: null, lastSendAt: 0, flushTimer: null,
    // Zuletzt tatsächlich gesendete Fahrt (von, nach, Start, Dauer). Daraus wird
    // geschätzt, wo das Gerät gerade steht - die Grundlage für das Tempolimit.
    // null heißt: Lage unbekannt (nach dem Verbinden), dann gilt der ungünstigste Fall.
    sent: null,
    connecting: false,
    sendGapMs: WS_SEND_GAP_START_MS,
    // Motion is held as a *target* the device continuously eases toward, rather
    // than as a pattern that gets torn down and rebuilt on every new sentence.
    motion: {
      target: { low: 400, high: 600, bpm: 0, texture: 'stop' },
      current: { low: 400, high: 600, bpm: 0 },
      requested: { low: 400, high: 600, bpm: 0, texture: 'stop' }, // as the model asked for it, 0-999
      texture: 'stop',
      goingUp: true,
      lastPos: 500, // needed to work out the distance of the next move, and thus its speed
      timer: null,
      lastTickAt: 0,
    },
  };

  function getSettings() {
    return {
      // "|| 50" machte aus einer eingestellten 0 stillschweigend 50.
      // Staucht das Gerät selbst in deine Grenzen (getestet und übertragen), schickt die App den vollen Bereich
      minPos: settingsPrefix === 'd1' && typeof fwScaleActive === 'function' && fwScaleActive() ? 0 : numSetting(`companion_${settingsPrefix}_minPos`, 50),
      maxPos: settingsPrefix === 'd1' && typeof fwScaleActive === 'function' && fwScaleActive() ? 999 : numSetting(`companion_${settingsPrefix}_maxPos`, 950),
      speedCap: parseFloat(localStorage.getItem(`companion_${settingsPrefix}_speedCap`)) || 1,
      // Kürzester Abstand zwischen zwei Befehlen beim Zittern. Der erste Test am
      // Gerät lief mit 130 ms über hundert Sekunden ohne einen einzigen Abbruch.
      fastGap: Math.max(30, Math.min(140, parseInt(localStorage.getItem(`companion_${settingsPrefix}_fastGap`), 10) || 70)),
    };
  }

  function isOpen() {
    return !!state.socket && state.socket.readyState === WebSocket.OPEN;
  }

  async function connect(announce) {
    const ip = (localStorage.getItem(`companion_${settingsPrefix}_ip`) || '').trim();
    if (!ip) {
      addMsg('system', label + ': bitte zuerst die IP-Adresse eintragen und speichern.');
      return;
    }
    // Auch während des HTTP-Anklopfens gilt die Verbindung als "im Aufbau" - vorher
    // konnte ein zweiter Aufruf (Aufwachen des Handys, Wiederverbindungs-Timer)
    // in dieser Lücke einen zweiten Socket öffnen.
    if (state.connecting) return;
    if (state.socket && state.socket.readyState <= WebSocket.OPEN) return; // already connecting or connected
    state.connecting = true;

    // Chrome gates access to devices on the local network behind a permission
    // prompt. Opening a WebSocket alone does not reliably surface that prompt -
    // a plain HTTP request does. Without the permission the socket is blocked
    // or closed again right away, which is indistinguishable from a flaky
    // device, so we always knock on the HTTP door first.
    const handyKey = handyKeyFrom(ip);
    try {
      // Frist, damit ein ausgeschaltetes Gerät den Aufbau nicht lange blockiert.
      if (!handyKey) await fetch('http://' + ip + '/', { mode: 'no-cors', cache: 'no-store', signal: AbortSignal.timeout(3000) });
    } catch (e) {
      // Not fatal on its own - the device may simply not answer the way we
      // expect. The websocket attempt below decides whether it really worked.
    } finally {
      state.connecting = false;
    }
    // The user may have pressed disconnect while the request was in flight.
    if (!state.wantConnected) return;
    if (state.socket && state.socket.readyState <= WebSocket.OPEN) return;

    const url = handyKey ? 'The Handy (Cloud)' : 'ws://' + ip + WS_PATH;
    let ws;
    try {
      ws = handyKey ? new HandySocket(handyKey, label) : new WebSocket(url);
    } catch (err) {
      addMsg('system', label + ' - ungültige Adresse: ' + err.message);
      return;
    }
    state.socket = ws;
    // 5.40: Kommt in 9 s keine Verbindung zustande (Gerät schläft, WLAN weg), abbrechen und neu versuchen - der Browser wartet sonst bis zu 2 Minuten
    if (!handyKey) setTimeout(() => { if (state.socket === ws && ws.readyState === 0) dropSocket(ws); }, 9000);

    ws.onopen = () => {
      // Ein überholter Socket darf den Zustand nicht mehr anfassen.
      if (state.socket !== ws) { try { ws.close(); } catch (e) { quietErr(e); } return; }
      state.sent = null; // Lage des Geräts ist nach dem Verbinden unbekannt
      state.openAt = Date.now();
      setConnStatus(true);
      // 4.85: Welche TCode-Version spricht die Firmware? (jcfain v0.57b lässt v0.3 oder v0.4 einstellen.)
      // „D1“ fragt nur nach, bewegt nichts. Weiche Bewegung (G0 / <>) versteht nur v0.4.
      try {
        state.tcodeVersion = '';
        const done = (v) => { state.fwHooks = (state.fwHooks || []).filter(x => x !== hook); if (v) tcodeVersionFound(label, v); };
        const hook = (t) => { const m = String(t).match(/TCode v0\.(\d+)/i); if (m) { state.tcodeVersion = '0.' + m[1]; done(state.tcodeVersion); } };
        state.fwHooks = (state.fwHooks || []).concat([hook]);
        setTimeout(() => { if (ws.readyState === 1) { try { ws.send('D1\n'); } catch (e) { quietErr(e); } } }, 300);
        setTimeout(() => { if (!state.tcodeVersion) { done(''); whyLog(label + ': TCode-Version nicht gemeldet (keine Antwort auf D1).'); } }, 4000);
      } catch (e) { quietErr(e); }
      state.reconnectDelay = WS_RECONNECT_MIN_MS;
      if (announce) addMsg('system', label + ' verbunden (' + url + ').');
      else if (state.dropAnnounced) addMsg('system', label + ' wieder verbunden.');
      state.dropAnnounced = false;
      state.everConnected = true;
    };
    // Antworten des Geräts (z. B. auf #help oder #motion-…): nur kurz nach einem Firmware-Befehl ins Protokoll, sonst wäre es Rauschen
    ws.onmessage = (ev) => {
      let t = String(ev.data || '').trim(); if (!t) return;
      try { const j = JSON.parse(t); if (j && typeof j.message === 'string') t = j.message.trim(); } catch (e) { quietErr(e); }
      if (!t) return;
      (state.fwHooks || []).slice().forEach(h => { try { h(t); } catch (e) { quietErr(e); } });
      if (!(state.fwListenUntil > Date.now())) return;
      logEvent('msg', { role: 'system', text: label + ' antwortet: ' + t.slice(0, 600) });
      try { const el = document.getElementById('fwOut'); if (el) { el.textContent = (el.textContent + '\n' + t).slice(-3000); el.scrollTop = el.scrollHeight; } } catch (e) { quietErr(e); }
    };
    ws.onclose = () => {
      // Das Schließen eines alten Sockets setzte vorher den neuen, offenen auf
      // null und meldete "getrennt", obwohl die Verbindung stand.
      if (state.socket !== ws) return;
      state.socket = null;
      state.pending = null;
      state.sent = null;
      clearTimeout(state.flushTimer);
      state.flushTimer = null;
      setConnStatus(false);

      // A drop is usually the device's websocket queue overflowing, so widen the
      // gap between commands before reconnecting - otherwise we'd reconnect and
      // immediately overrun it again, which is what produces an endless retry loop.
      // Nur wenn gerade gesendet wurde, war es ein Überlauf. Eine Verbindung,
      // die in einer Pause einschläft, soll das Gerät nicht dauerhaft bremsen.
      if (state.everConnected && Date.now() - (state.lastMotionAt || 0) < 3000 && state.sendGapMs < WS_SEND_GAP_MAX_MS) {
        state.sendGapMs = Math.min(WS_SEND_GAP_MAX_MS, state.sendGapMs + WS_SEND_GAP_STEP_MS);
      }

      // A dropped connection leaves the device wherever its last command put it,
      // so there's nothing unsafe to undo - we just stop feeding a dead socket
      // and quietly retry as long as the user still wants to be connected.
      if (state.wantConnected) {
        if (!state.dropAnnounced) {
          addMsg('system', label + ' - Verbindung unterbrochen, versuche im Hintergrund erneut...');
          state.dropAnnounced = true;
        }
        clearTimeout(state.reconnectTimer);
        state.reconnectTimer = setTimeout(() => connect(false), state.reconnectDelay);
        state.reconnectDelay = Math.min(WS_RECONNECT_MAX_MS, Math.round(state.reconnectDelay * 1.8));
      }
    };
    ws.onerror = () => { /* onclose handles the retry; avoids a duplicate message */ };
  }

  // Eine tote Verbindung sofort als getrennt behandeln, statt auf das Ende-Signal zu warten
  function dropSocket(ws) {
    const h = ws.onclose; ws.onclose = null;
    try { ws.close(); } catch (e) { quietErr(e); }
    if (h) h({ code: 0 });
  }

  function disconnect() {
    state.wantConnected = false;
    clearTimeout(state.reconnectTimer);
    clearTimeout(state.flushTimer);
    state.flushTimer = null;
    state.pending = null;
    state.sent = null;
    state.dropAnnounced = false;
    state.reconnectDelay = WS_RECONNECT_MIN_MS;
    if (state.socket) { try { state.socket.close(); } catch (e) { quietErr(e); } }
    state.socket = null;
    setConnStatus(false);
    addMsg('system', label + ' getrennt.');
  }

  // Verbunden: trennen. Sucht die App gerade im Hintergrund (Gerät schläft, WLAN weg): sofort neu verbinden statt
  // „trennen" - vorher stand dann „trennen" auf dem Knopf, obwohl nichts verbunden war.
  connectBtn.onclick = () => {
    if (isOpen()) disconnect();
    else connectNow();
  };

  function setConnStatus(connected) {
    bleStatusEl.textContent = label + ': ' + (connected ? 'verbunden' : 'getrennt');
    bleStatusEl.className = 'pill ' + (connected ? 'on' : 'off');
    connectBtn.textContent = connected ? label + ' trennen'
      : state.wantConnected ? label + ' jetzt verbinden (sucht …)'
      : 'Mit ' + label + ' verbinden';
    if (!connected && state.wantConnected) bleStatusEl.textContent = label + ': sucht …';
  }
  setConnStatus(false);

  function updateMotionVisual(line) {
    const match = line.match(/^L0(\d+)I(\d+)/);
    if (!match) return;
    const pos = parseInt(match[1], 10);
    const stepMs = parseInt(match[2], 10);
    try { if (typeof window.motionHook === 'function') window.motionHook(label, pos, stepMs); } catch (e) { quietErr(e); }
    const trackHeight = trackFillEl.parentElement.clientHeight;
    const fillHeight = 40;
    const pct = Math.max(0, Math.min(1, pos / 999));
    const bottomPx = pct * (trackHeight - fillHeight);
    trackFillEl.style.transitionDuration = stepMs + 'ms';
    trackFillEl.style.bottom = bottomPx + 'px';
  }

  // The firmware expects one plain TCode line per message, newline-terminated.
  // The visual is updated regardless of connection state, so the bar keeps
  // showing what *would* be sent even while the device is disconnected.
  //
  // Commands are coalesced rather than queued: only the most recent target
  // position is ever sent. Dropping a superseded command costs nothing - the
  // device was on its way to that position anyway and now simply heads to the
  // newer one - while queueing them would make the motion lag behind the story.
  // Lebenszeichen und sofortiges Wiederverbinden, wenn das Handy aufwacht.
  setInterval(() => {
    if (!isOpen() || !state.socket) return;
    // 5.40: Stauen sich Befehle über 6 s, ist die Verbindung tot, auch wenn sie noch als offen gilt (WLAN weg)
    const buf = state.socket.bufferedAmount, less = buf < (state.lastBuf || 0); state.lastBuf = buf;
    if (buf > 0 && !less) { state.stuckAt = state.stuckAt || Date.now(); if (Date.now() - state.stuckAt > 6000) { state.stuckAt = 0; logEvent('msg', { role: 'system', text: label + ': Befehle kommen nicht mehr an - verbinde neu.' }); dropSocket(state.socket); return; } }
    else state.stuckAt = 0;
    // nach einem Abbruch verbreiterter Befehlsabstand: bei stabiler Verbindung langsam wieder zurück (vorher blieb er für immer breit)
    if (state.sendGapMs > WS_SEND_GAP_START_MS && Date.now() - (state.openAt || 0) > 60000 && Date.now() - (state.gapEasedAt || 0) > 30000) { state.sendGapMs = Math.max(WS_SEND_GAP_START_MS, state.sendGapMs - 20); state.gapEasedAt = Date.now(); }
    if (Date.now() - (state.lastSendAt || 0) < WS_KEEPALIVE_MS) return;
    try { state.socket.send('D0\n'); state.lastSendAt = Date.now(); } catch (e) { quietErr(e); }
  }, 2000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !state.wantConnected || isOpen()) return;
    clearTimeout(state.reconnectTimer);
    state.reconnectDelay = WS_RECONNECT_MIN_MS;
    connect(false);
  });

  // Übergeben wird Ziel und gewünschte Dauer, nicht die fertige Zeile: Die
  // endgültige Dauer steht erst beim Senden fest (siehe flushTCode).
  function sendTCode(pos, ms) {
    state.lastMotionAt = Date.now();
    updateMotionVisual('L0' + tcodePos(pos) + 'I' + ms);
    if (!isOpen()) return;
    state.pending = { pos, ms };
    scheduleFlush();
  }

  // Wo das Gerät vermutlich gerade ist: TCode fährt gleichförmig vom aktuellen
  // Ort zum Ziel, also genügt die zuletzt gesendete Fahrt. null = unbekannt.
  function estimatedPos(now) {
    const st = segmentState(state.sent, now);
    return st ? st.pos : null;
  }

  // Beim Zittern darf der Abstand bis auf den eingestellten schnellsten Takt
  // sinken - sonst würden Befehle zusammengefasst und die Hin-und-her-Bewegung
  // bekäme Lücken. Die Rücknahme nach einem Abbruch wirkt weiterhin: sie
  // addiert sich auf den jeweiligen Grundabstand.
  function currentGap() {
    const backoff = Math.max(0, state.sendGapMs - WS_SEND_GAP_START_MS);
    const base = (state.motion.texture === 'tremor' || state.motion.texture === 'zitterhub' || state.motion.texture === 'wellenhub') ? getSettings().fastGap : WS_SEND_GAP_START_MS;
    return base + backoff;
  }

  function scheduleFlush() {
    if (state.flushTimer) return;
    const wait = Math.max(0, state.lastSendAt + currentGap() - Date.now());
    state.flushTimer = setTimeout(flushTCode, wait);
  }

  // Weiche Bewegung: siehe planSmoothMove. Sonst gerade Fahrt wie bisher.
  function buildLine(job, now, settings) {
    const { speedCap, minPos, maxPos } = settings;
    const ups = Math.max(80, MOTION_LIMITS.maxUnitsPerSec * speedCap);
    const cur = segmentState(state.sent, now);
    // Unbekannte Lage: vom ungünstigeren Ende des erlaubten Bereichs aus rechnen.
    const from = cur ? cur.pos : (Math.abs(job.pos - minPos) > Math.abs(maxPos - job.pos) ? minPos : maxPos);
    if (smoothMotionEnabled()) {
      const plan = planSmoothMove(from, cur ? cur.vel : 0, job.pos, job.ms, ups / 1000, minPos, maxPos);
      return { line: 'L0' + tcodePos(job.pos) + 'I' + plan.ms + plan.suffix, sent: { from, to: job.pos, at: now, ms: plan.ms, v0: plan.v0, kind: 'herm' } };
    }
    const ms = Math.max(job.ms, Math.round((Math.abs(job.pos - from) / ups) * 1000));
    return { line: 'L0' + tcodePos(job.pos) + 'I' + ms, sent: { from, to: job.pos, at: now, ms, v0: 0, kind: 'lin' } };
  }

  // Vibrationskanal (TCode V0-V3): Stärke aus der laufenden Bewegung - Zittern/Zitterhub stark, Pulse im Takt, sonst je Tempo
  function vibeOut() { const v = localStorage.getItem(`companion_${settingsPrefix}_vibe`) || 'off'; return /^V[0-3]$/.test(v) ? v : null; }
  function vibeLevel(now) {
    const m = state.motion; if (!m || !m.timer || !m.target) return 0;
    const t = m.texture, maxB = MOTION_LIMITS.maxBpm, bpm = (m.current && m.current.bpm) || 0;
    if (t === 'tremor' || t === 'zitterhub') return 0.55 + 0.45 * Math.min(1, (m.target.tremorBpm || 120) / maxB);
    if (t === 'pulse') return m.goingUp ? 0.25 : 0.85;
    if (t === 'hold') return 0.2;
    return Math.min(0.7, 0.12 + 0.55 * bpm / maxB);
  }
  function vibeCmd(now) {
    const ch = vibeOut(); if (!ch) return '';
    const lv = Math.round(Math.max(0, Math.min(1, vibeLevel(now))) * 9999);
    // nur bei Änderung oder spätestens alle 1,2 s (die Firmware schaltet nach ~2 s ohne Befehl ab)
    if (state.vibeLast != null && Math.abs(lv - state.vibeLast) < 600 && now - (state.vibeAt || 0) < 1200) return '';
    state.vibeLast = lv; state.vibeAt = now;
    return ch + String(lv).padStart(4, '0');
  }
  function flushTCode() {
    state.flushTimer = null;
    const job = state.pending;
    state.pending = null;
    if (!job || !isOpen()) return;
    // Local backpressure as a second line of defence, e.g. on a weak WLAN.
    // Die Fahrt wird zurückgelegt statt verworfen - sonst ging z. B. ein Stopp
    // verloren und das Gerät blieb, wo es war.
    if (state.socket.bufferedAmount > WS_MAX_BUFFER) {
      state.pending = job;
      state.flushTimer = setTimeout(flushTCode, 50);
      return;
    }
    // Das Tempolimit wird HIER geprüft, gegen die geschätzte tatsächliche Lage.
    // Vorher rechnete sendMove ab dem Ziel des vorigen Befehls - auch wenn der
    // beim Zusammenfassen nie gesendet wurde. Nach Abbrüchen (Abstand bis 260 ms)
    // fiel so etwa jeder zweite Befehl weg, und das Gerät fuhr bis zum Doppelten
    // des eingestellten Limits.
    const now = Date.now();
    const built = buildLine(job, now, getSettings());
    let line = built.line;
    // Vibration an V0/V1 (Ausgang am Board, z. B. kleiner Vibrationsmotor über MOSFET): in derselben Zeile mitsenden
    try { const vb = vibeCmd(now); if (vb) line += ' ' + vb; } catch (e) { quietErr(e); }
    try {
      state.socket.send(line + '\n');
      logEvent('tcode', { device: label, line });
      state.lastSendAt = now;
      state.sent = built.sent;
      if (settingsPrefix === 'd1') { try { const g = getSettings(); welleStroke(built.sent.from, built.sent.to, built.sent.ms, g.minPos, g.maxPos); } catch (e) { quietErr(e); } }   // 5.58: der Puls der Welle fährt mit
    } catch (e) {
      // onclose handles the retry
    }
  }

  function setMotionStatus(on) {
    motionStatusEl.textContent = label + ': ' + (on ? 'aktiv' : 'aus');
    motionStatusEl.className = 'pill ' + (on ? 'on' : 'off');
  }

  function clampPos(p) {
    const { minPos, maxPos } = getSettings();
    return Math.max(minPos, Math.min(maxPos, p));
  }

  // The model describes motion physically - two turning points and a rate - and
  // this maps that onto the user's configured travel. Previously it had to pick
  // an abstract pattern name and an intensity, and invent the mapping from words
  // to values itself; that invented mapping was inconsistent from call to call,
  // which is where most of the randomness came from.
  // ---------- Bewegungsfolgen ----------
  // Bisher kannte das Gerät nur Zustände: "pendle so lange, bis etwas anderes
  // kommt". Eine einmalige Geste - einmal ganz hoch, oben zittern, in der Mitte
  // verharren - war nicht darstellbar. Eine Folge spielt solche Schritte genau
  // einmal nacheinander ab; der letzte Schritt gilt weiter, bis Neues kommt.
  // Tempolimit, Wegbegrenzung und Befehlstakt gelten für jeden Schritt, weil
  // alles durch sendMove bzw. applyState läuft.
  let seq = null;
  // Eine Fahrt mit Beschleunigung: gleiche Zeitstücke, quadratisch wachsender
  // Weg. Jedes Stück mindestens 140 ms, damit die Verbindung keinen Befehl
  // verschluckt.
  let easeToken = null;
  // Profile: true/'in' = immer schneller, 'sine' = weich wie eine Sinuskurve (langsam an den Enden), 'out' = abbremsend
  function easedMove(targetDevicePos, totalMs, prof) {
    const token = {};
    easeToken = token;
    const start = state.motion.lastPos;
    const sine = prof === 'sine';
    const segs = Math.max(1, Math.min(sine ? 10 : 8, Math.floor(totalMs / (sine ? 115 : 140))));
    const slice = Math.round(totalMs / segs);
    let k = 1;
    const step = () => {
      if (easeToken !== token) return;
      const x = k / segs, f = sine ? 0.5 - 0.5 * Math.cos(Math.PI * x) : prof === 'out' ? 1 - Math.pow(1 - x, 2) : Math.pow(x, 2);
      sendMove(start + (targetDevicePos - start) * f, slice);
      k++;
      if (k <= segs) setTimeout(step, slice);
    };
    step();
  }
  function stopEase() { easeToken = null; }

  function cancelSequence() {
    if (seq) { clearTimeout(seq.timer); seq = null; }
  }
  // Übernimmt gerade der Bewegungsgenerator der Firmware, wird er beim Wechsel zu etwas anderem abgeschaltet
  function fwRelease() { if (state.fwActive) { state.fwActive = false; try { return fwGen.stop(true) || 0; } catch (e) { quietErr(e); } } return 0; }   // liefert, wie lange der Generator noch bis zum Umkehrpunkt läuft
  function haltLoop() {
    stopEase(); const w = fwRelease();
    const m = state.motion;
    clearTimeout(m.timer);
    m.timer = null;
    m.current.bpm = 0;
    return w;
  }
  function runSequence(steps) {
    cancelSequence();
    if (!Array.isArray(steps) || !steps.length) return;
    const token = {};
    seq = { token, timer: null };
    let k = 0;
    // Was vorher lief - und die letzte Pendelbewegung der Folge. Endet eine
    // Folge ohne ausdrückliches Stopp, geht es damit weiter. Vorher blieb das
    // Gerät nach "zittern ... 1s" oder "zu 100 in 1.5s" einfach stehen - einmal
    // dreieinhalb Minuten lang. Ein kurzes "halten 2s" bleibt eine echte Pause,
    // danach geht es weiter.
    const r = state.motion.requested || {};
    let resume = r.bpm > 0 && ['smooth', 'pulse', 'accel', 'tremor', 'zitterhub', 'sine', 'wellenhub'].includes(r.texture)
      ? { low: r.low, high: r.high, bpm: r.bpm, texture: r.texture, vib: r.vib, amp: r.amp, side: r.side } : null;
    let endPos = null;
    const next = () => {
      if (!seq || seq.token !== token) return;
      const step = steps[k++];
      if (!step) {
        seq = null;
        if (resume) {
          // Nach einer Fahrt oder einem Halten geht es DORT weiter, wo die Folge
          // geendet hat - nicht an der alten Stelle. Vorher sprang das Gerät
          // nach "zu 400" zurück zum Zittern ganz oben.
          if (endPos !== null && (endPos < resume.low || endPos > resume.high)) {
            const half = Math.max(20, Math.round((resume.high - resume.low) / 2));
            const lo = Math.max(0, Math.min(999 - 2 * half, endPos - half));
            resume = Object.assign({}, resume, { low: lo, high: lo + 2 * half });
          }
          applyState(resume, true);
          logEvent('msg', { role: 'system', text: `${label}: Folge beendet - weiter mit ${resume.low}-${resume.high}@${resume.bpm} ${resume.texture}` });
        }
        return;
      }
      if (step.fx) { try { gestaltFx(step.fx); } catch (e) { quietErr(e); } }
      if (step.type === 'osc') { resume = { low: step.low, high: step.high, bpm: step.bpm, texture: step.texture, vib: step.vib, amp: step.amp, side: step.side }; endPos = null; }
      if (step.type === 'move') endPos = step.to;
      const m = state.motion;
      const { minPos, maxPos } = getSettings();
      const span = Math.max(1, maxPos - minPos);
      const toDevice = (v) => minPos + (Math.max(0, Math.min(999, v)) / 999) * span;
      const later = (ms) => { if (seq && seq.token === token) seq.timer = setTimeout(next, Math.max(0, ms)); };
      if (step.type === 'move') {
        // Lief der Generator, hält er erst am nächsten Umkehrpunkt an - die Fahrt startet kurz danach (sonst ignoriert das Gerät sie)
        const gw = haltLoop();
        let actual = step.ms;
        const goMove = () => { if (step.ease) easedMove(toDevice(step.to), step.ms, step.ease); else actual = sendMove(toDevice(step.to), step.ms); };
        if (gw > 0) { actual = step.ms + gw + 150; setTimeout(() => { if (seq && seq.token === token) goMove(); }, gw + 150); } else goMove();
        m.texture = 'hold';
        m.requested = { low: step.to, high: step.to, bpm: 0, texture: 'hold' };
        setMotionStatus(true);
        logEvent('motion', { device: label, low: step.to, high: step.to, bpm: 0, texture: `Fahrt ${(step.ms / 1000).toFixed(1)} s` });
        later(Math.max(step.ms, actual));
      } else if (step.type === 'hold') {
        haltLoop();
        m.texture = 'hold';
        m.requested = Object.assign({}, m.requested, { bpm: 0, texture: 'hold' });
        logEvent('motion', { device: label, low: m.requested.low, high: m.requested.high, bpm: 0, texture: `halten ${(step.ms / 1000).toFixed(1)} s` });
        later(step.ms);
      } else if (step.type === 'stop') {
        seq = null;
        applyState({ texture: 'stop' });
      } else {
        // Innerhalb einer Folge ohne sanftes Anlaufen: die KI hat genau
        // diesen Schritt gewählt, er soll sofort in seinem Tempo laufen.
        applyState({ low: step.low, high: step.high, bpm: step.bpm, texture: step.texture, vib: step.vib, amp: step.amp, side: step.side }, true);
        if (step.ms) later(step.ms); else seq = null;
      }
    };
    next();
  }

  // Von außen: ein neuer Zustand beendet eine laufende Folge.
  function setMotion(req) {
    // Handwechsel-Pause: was in der Pause ankommt, gilt erst danach (ein Stopp sofort)
    if (state.pauseUntil && Date.now() < state.pauseUntil && !(req && req.texture === 'stop')) { state.pausedReq = { fn: () => setMotion(req) }; return; }
    cancelSequence();
    stopEase();
    applyState(req);
  }
  // kurze Pause ohne Bewegung (z. B. eine Figur hört auf, die andere fängt an) - danach weiter mit dem Letzten
  function pauseFor(ms) {
    if (!state.motion || (!state.motion.timer && !seq)) { state.pauseUntil = 0; return; }   // steht ohnehin - keine Pause nötig
    const resumeReq = state.lastRawReq; cancelSequence(); stopEase();
    clearTimeout(state.motion.timer); state.motion.timer = null; setMotionStatus(false);
    state.pauseUntil = Date.now() + ms; state.pausedReq = resumeReq ? { fn: () => setMotion(resumeReq) } : null;
    logEvent('msg', { role: 'system', text: `${label}: Handwechsel - ${(ms / 1000).toFixed(1)} s Pause` });
    clearTimeout(state.pauseTimer);
    state.pauseTimer = setTimeout(() => { state.pauseUntil = 0; const r = state.pausedReq; state.pausedReq = null; if (r) r.fn(); }, ms);
  }

  function applyState(req, instant) {
    // Den ungedeckelten Wunsch merken - nach dem Hinhalten wird er wiederhergestellt.
    // Ein Stopp ist endgültig: Danach darf nichts (Kante überstanden, Steuerfläche,
    // Spiel-Stufe) die alte Bewegung von selbst wieder anwerfen.
    if (req && req.texture !== 'stop') state.lastRawReq = Object.assign({}, req);
    else if (req && req.texture === 'stop') {
      state.lastRawReq = null;
      // 5.40: Ein Stopp während der Handwechsel-Pause gilt auch danach - vorher lief die alte Bewegung nach der Pause wieder an
      clearTimeout(state.pauseTimer); state.pauseUntil = 0; state.pausedReq = null;
    }
    req = edgeCapRequest(wishRequest(gameRequest(req), getSettings()));
    const m = state.motion;
    // 5.39: Körpermodell - passt die Vorgabe zur Stellung aus dem Text (Trägheit, Hublänge)?
    m.body = null;
    if (settingsPrefix === 'd1' && typeof bodyShape === 'function') { try { const b = bodyShape(req); req = b.req; m.body = b.body; } catch (e) { quietErr(e); } }
    const { minPos, maxPos, speedCap } = getSettings();
    const span = Math.max(1, maxPos - minPos);
    const toDevice = (v) => minPos + (Math.max(0, Math.min(999, v)) / 999) * span;

    let texture = (req && req.texture) || 'smooth';
    const allowed = allowedTexturesFor(settingsPrefix);
    if (texture !== 'stop' && texture !== 'hold' && !allowed.includes(texture)) texture = 'smooth';

    let low = toDevice(req && req.low != null ? req.low : 350);
    let high = toDevice(req && req.high != null ? req.high : 650);
    if (high < low) { const t = low; low = high; high = t; }

    if (texture === 'tremor') {
      // Zittern: klein und schnell um die gewünschte Stelle. Eine Weite von 1
      // (etwa "800-801") ist mechanisch nicht darstellbar, 300 kein Zittern mehr.
      const mid = (low + high) / 2;
      const amp = Math.max(MOTION_LIMITS.tremorMinAmp, Math.min(MOTION_LIMITS.tremorMaxAmp, high - low));
      low = Math.max(minPos, mid - amp / 2);
      high = Math.min(maxPos, mid + amp / 2);
    } else {
      // Too short a stroke reads as a stutter rather than a movement, so widen it
      // around its own midpoint instead of letting it collapse.
      const minSep = span * MOTION_LIMITS.minSeparation;
      if (high - low < minSep) {
        const mid = (low + high) / 2;
        low = Math.max(minPos, mid - minSep / 2);
        high = Math.min(maxPos, mid + minSep / 2);
      }
    }

    // The user's speed ceiling now limits an actual rate rather than an abstract
    // 0-1 number, so the setting means the same thing in every situation.
    // Zittern läuft immer im schnellsten Takt - ein bpm von 0 würde es sonst
    // unten als "Stillstand" abfangen.
    const bpm = texture === 'tremor'
      ? MOTION_LIMITS.maxBpm * speedCap
      : Math.max(0, Math.min(MOTION_LIMITS.maxBpm, (req && req.bpm) || 0)) * speedCap;

    // Store what was actually accepted, not what was asked for - otherwise the
    // log shows values the device never ran, which makes it useless for tracing.
    m.requested = {
      low: Math.max(0, Math.min(999, Math.round(req && req.low != null ? req.low : 350))),
      high: Math.max(0, Math.min(999, Math.round(req && req.high != null ? req.high : 650))),
      bpm: Math.max(0, Math.min(MOTION_LIMITS.maxBpm, Math.round((req && req.bpm) || 0))),
      texture,
    };
    if (texture === 'wellenhub') { m.requested.vib = req && req.vib; m.requested.amp = req && req.amp; m.requested.side = req && req.side; }
    m.target = { low, high, bpm, texture, tremorBpm: Math.round((req && (req.vib != null ? req.vib : req.bpm)) || 0), amp: req && Number(req.amp) > 0 ? Number(req.amp) : 0, side: req && (req.side === 'up' || req.side === 'down') ? req.side : null };
    m.texture = texture;
    // 4.89: Ein Stopp direkt nach einem Stopp wird weiter ausgeführt (Sicherheit), aber nur einmal ins Protokoll geschrieben
    const isStop = texture === 'stop' || (bpm === 0 && texture !== 'hold');
    if (!(isStop && m.lastLogStop && Date.now() - m.lastLogStop < 5000)) logEvent('motion', { device: label, low: m.requested.low, high: m.requested.high, bpm: m.requested.bpm, texture });
    m.lastLogStop = isStop ? Date.now() : 0;

    if (texture === 'stop' || (bpm === 0 && texture !== 'hold')) {
      stopMotion();
      return;
    }

    setMotionStatus(true);
    // Firmware-Generator: Wellen und Zittern rechnet das Gerät selbst - übers WLAN geht nur „Profil N an"
    if (settingsPrefix === 'd1' && typeof fwGen !== 'undefined' && fwGen.wants(texture, bpm)) {
      stopEase(); clearTimeout(m.timer); m.timer = null;
      const period = texture === 'tremor' ? fwGen.tremorPeriod(m.target.tremorBpm) : Math.round(60000 / Math.max(4, bpm));
      state.fwActive = true;
      fwGen.play({ period, low, high, tremor: texture === 'tremor', lively: !!(state.lastRawReq && state.lastRawReq.lively) }, () => { state.fwActive = false; m.current = { low, high, bpm }; m.lastTickAt = Date.now(); tick(); });
      return;
    }
    const genWait = fwRelease();
    if (!m.timer && genWait > 0) {
      // Vom Generator zur App: erst am Umkehrpunkt anhalten lassen, kurz ruhen, dann übernimmt die App (sonst ignoriert das Gerät die ersten Befehle)
      m.timer = setTimeout(() => { m.timer = null; m.current = { low: m.target.low, high: m.target.high, bpm: m.target.bpm }; m.lastTickAt = Date.now(); tick(); }, genWait + 150);
    } else if (!m.timer) {
      // Start from the current target's shape but at a standstill, so the first
      // strokes ease in rather than snapping to full pace.
      // Früher begann die Bewegung hier mit Tempo 0 und regelte sich hoch - der
      // allererste Hub wurde aber schon mit diesem Null-Tempo berechnet und
      // dauerte vier Sekunden (L0558I4071). Jetzt gilt das Zieltempo sofort;
      // weich überblendet wird nur die Lage.
      m.current = { low, high, bpm };
      m.lastTickAt = Date.now();
      tick();
    }
  }

  // Every movement goes through here, which is what makes the user's speed
  // ceiling actually mean something. Capping strokes per minute was not enough:
  // the same rate over a long stroke is far faster than over a short one, and a
  // "pulse" covers its distance in a fraction of the beat. What matters
  // physically is distance over time, so that is what gets limited - by
  // stretching the movement's duration until it fits under the ceiling.
  function sendMove(pos, desiredMs, floorMs) {
    const m = state.motion;
    const { speedCap } = getSettings();
    const p = clampPos(Math.round(pos));
    const distance = Math.abs(p - m.lastPos);
    const unitsPerSec = Math.max(80, MOTION_LIMITS.maxUnitsPerSec * speedCap);
    const minMsForSpeed = Math.round((distance / unitsPerSec) * 1000);
    // Bisher galt für jede Bewegung mindestens minIntervalMs (130 ms) - auch
    // fürs Zittern. Deshalb lief es im ersten Test immer gleich schnell, egal
    // was die KI verlangte.
    const ms = Math.max(floorMs || MOTION_LIMITS.minIntervalMs, Math.round(desiredMs), minMsForSpeed);
    m.lastPos = p; m.moveEndsAt = Date.now() + ms;
    sendTCode(p, ms);
    return ms;
  }

  function stopMotion() {
    const m = state.motion; const gw = fwRelease();
    stopEase();   // 5.40: Teilstücke eines weichen Hubs nicht mehr nachlaufen lassen
    clearTimeout(m.timer);
    m.timer = null;
    state.vibeLast = null;   // nächste Zeile schaltet die Vibration sofort aus
    m.current.bpm = 0;
    const { minPos, maxPos } = getSettings();
    if (gw > 0) setTimeout(() => { if (!m.timer && !state.fwActive && !seq) sendMove(Math.round((minPos + maxPos) / 2), 700); }, gw + 150);
    else sendMove(Math.round((minPos + maxPos) / 2), 600);
    setMotionStatus(false);
  }

  function tick() {
    const m = state.motion;
    const now = Date.now();
    const dt = Math.max(1, now - m.lastTickAt);
    m.lastTickAt = now;

    // Ease toward the new target instead of jumping to it: a change of pace then
    // reads as the same movement speeding up, not as a fresh start each sentence.
    const k = Math.min(1, dt / MOTION_LIMITS.rampMs);
    const c = m.current, t = m.target;
    c.low += (t.low - c.low) * k;
    c.high += (t.high - c.high) * k;
    c.bpm += (t.bpm - c.bpm) * k;

    const mid = (c.low + c.high) / 2;

    if (m.texture === 'hold') {
      const ms = sendMove(mid, 500);
      m.timer = setTimeout(tick, Math.max(400, ms));
      return;
    }

    const bpm = Math.max(2, c.bpm);
    // Beim Zittern bestimmt bpm, WIE schnell es zittert: 0 ist ein ruhiges
    // Flattern (200 ms je Richtung), 230 der schnellste eingestellte Takt.
    // Vorher lief es fest im 130-ms-Takt - "noch schneller" änderte nichts,
    // während die Figur behauptete, schneller zu werden.
    const fastGap = getSettings().fastGap;
    const tremorBpm = Math.max(0, Math.min(MOTION_LIMITS.maxBpm, m.target.tremorBpm || 0));
    const halfMs = m.texture === 'tremor'
      ? Math.round(200 - (tremorBpm / MOTION_LIMITS.maxBpm) * (200 - fastGap))
      : Math.max(MOTION_LIMITS.minIntervalMs, Math.min(4000, 30000 / bpm));
    // Beim Zittern keine Unregelmäßigkeit nach unten - schneller als der
    // Takt der Verbindung geht es nicht, und genau der ist gemeint.
    // 5.05: Statt jedes Mal neu zu würfeln (zufälliges Zittern im Takt) driften Tempo und Tiefe langsam - wie bei
    // einer Hand, die mal etwas schneller, mal etwas tiefer wird (Forschung: menschlicher Rhythmus schwankt
    // „rosa", nicht zufällig). Das echte Zittern (tremor, zitterhub) bleibt unverändert - es ist ein eigener Akzent.
    m.dT = (m.dT || 0) * 0.85 + (Math.random() - 0.5) * 0.06;   // Zeit: langsam wandernd, etwa ±10 %
    m.dD = (m.dD || 0) * 0.88 + (Math.random() - 0.5) * 0.05;   // Tiefe: langsam wandernd, etwa ±7 %
    let stepMs = m.texture === 'tremor'
      ? Math.round(halfMs * (1 + Math.random() * 0.05))
      : Math.round(halfMs * (1 + Math.max(-0.15, Math.min(0.15, m.dT)) + (Math.random() - 0.5) * 0.03));

    const span = Math.max(0, c.high - c.low);
    const dd = m.texture === 'tremor' || m.texture === 'pulse' ? 0 : Math.max(-0.1, Math.min(0.1, m.dD)) * span;
    let pos = m.goingUp ? c.high - Math.max(0, dd) : c.low + Math.max(0, -dd);
    // 5.28/5.38: „Natürlich" - Serien fast gleicher Hübe mit Wechseln dazwischen (siehe naturalStroke).
    // Nur für die normalen Hübe - Zittern, Stöße und Wellen bleiben, wie sie sind.
    m.natDwell = 0;
    // „Ohne Worte - wie bisher" läuft bewusst ohne: so, wie es am 20.12. gut war (App 5.25)
    if (naturalOn() && NATURAL_TEXTURES.includes(m.texture) && !(typeof owState !== 'undefined' && owState.on && !owState.art)) {
      const n = naturalStroke(m, c.low, c.high, m.goingUp, stepMs);
      pos = n.pos; stepMs = n.ms; m.natDwell = n.dwell;
    } else if (m.texture === 'pulse' && naturalOn() && !(typeof owState !== 'undefined' && owState.on && !owState.art)) {
      const n = pulseVary(m, c.low, c.high, m.goingUp, stepMs); pos = n.pos; stepMs = n.ms;
    }
    // 5.45: weiter Weg bis zum Zittern oder zur Welle: erst weich hinfahren
    if (['tremor', 'zitterhub', 'wellenhub'].includes(m.texture)) {
      const to = m.texture === 'tremor' ? mid : m.texture === 'zitterhub'
        ? c.low + (c.high - c.low) * ((m.zhPhase || 0) < 0.5 ? (m.zhPhase || 0) * 2 : 2 - (m.zhPhase || 0) * 2)
        : wellenAt(m.whB || 0, m.whR || 0, c.low, c.high, 0);
      const far = m.apFor === m.target ? 0 : approachMs(m.lastPos, to, m.texture === 'tremor' ? m.target.tremorBpm : c.bpm);
      m.apFor = m.target;
      if (far) { easedMove(to, far, 'sine'); m.timer = setTimeout(tick, far); return; }
    }
    m.goingUp = !m.goingUp;

    // Zitterhub: der Hub läuft über den ganzen Bereich, darauf ein schnelles Zittern (z. B. Zunge während ihrer Hand).
    // In kurzen Schritten im Verbindungstakt: Grundlage wandert dreieckig von unten nach oben und zurück, ± Zitterweite.
    if (m.texture === 'zitterhub') {
      const strokeMs = Math.max(400, Math.min(6000, 60000 / Math.max(6, c.bpm)));   // ganzer Hub (hin und zurück)
      m.zhPhase = ((m.zhPhase || 0) + dt / strokeMs) % 1;
      const tri = m.zhPhase < 0.5 ? m.zhPhase * 2 : 2 - m.zhPhase * 2;
      const amp = Math.max(MOTION_LIMITS.tremorMinAmp, Math.min(MOTION_LIMITS.tremorMaxAmp, 25 + (m.target.tremorBpm || 120) * 0.25));
      m.zhSign = -(m.zhSign || 1);
      const p2 = c.low + (c.high - c.low) * tri + m.zhSign * amp / 2;
      const ms = sendMove(Math.max(c.low - amp / 2, Math.min(c.high + amp / 2, p2)), fastGap, fastGap);
      m.timer = setTimeout(tick, Math.max(fastGap, ms));
      return;
    }
    // 4.49: Wellenhub - Grundhub als Sinus, darauf eine zweite Welle (siehe wellenAt)
    if (m.texture === 'wellenhub') {
      const strokeMs = Math.max(600, Math.min(8000, 60000 / Math.max(6, c.bpm)));
      const rate = Math.max(40, Math.min(320, m.target.tremorBpm || 150));   // kleine Wellen je Minute
      const rippleMs = 60000 / rate;
      const stepMs2 = Math.max(fastGap, Math.min(170, Math.round(rippleMs / 5)));
      const { minPos: mn, maxPos: mx } = getSettings();
      const ampDev = (m.target.amp || 70) * Math.max(1, mx - mn) / 999;
      m.whB = ((m.whB || 0) + stepMs2 / strokeMs) % 1;
      m.whR = ((m.whR || 0) + stepMs2 / rippleMs) % 1;
      const p2 = wellenAt(m.whB, m.whR, c.low, c.high, ampDev, m.target.side);
      const ms = sendMove(Math.max(mn, Math.min(mx, p2)), stepMs2, fastGap);
      m.timer = setTimeout(tick, Math.max(stepMs2, ms));
      return;
    }
    // Rampe: jeder Hub beginnt langsam und wird bis zum Umkehrpunkt immer
    // schneller. TCode kennt nur gleichförmige Fahrten - also wird der Hub in
    // gleich lange Zeitstücke zerlegt, deren Weg quadratisch wächst.
    // Weich: jeder Hub als Sinusbogen - an den Umkehrpunkten langsam, in der Mitte am schnellsten
    if (m.texture === 'sine') {
      easedMove(pos, stepMs, 'sine');
      m.timer = setTimeout(tick, stepMs + m.natDwell);
      return;
    }
    if (m.texture === 'accel') {
      easedMove(pos, stepMs);
      m.timer = setTimeout(tick, stepMs + m.natDwell);
      return;
    }

    // "pulse" reaches its turning point faster than the beat and then waits
    // there, which is what makes it read as a distinct thrust rather than a glide.
    const travelMs = m.texture === 'pulse' ? Math.round(stepMs * 0.45) : stepMs;
    const actualMs = sendMove(pos, travelMs, m.texture === 'tremor' ? fastGap : undefined);

    // If the speed ceiling stretched the movement, the beat has to stretch with
    // it - otherwise the next command would arrive before this one finished.
    m.timer = setTimeout(tick, Math.max(stepMs, actualMs) + (m.natDwell || 0));
  }

  // Nach dem Hinhalten oder einer Änderung auf der Steuerfläche die letzte
  // eigentliche Bewegung erneut anwenden (jetzt ohne Deckel bzw. mit neuem Wunsch).
  function reapply() { if (state.lastRawReq) setMotion(state.lastRawReq); }
  // Verbinden von außen (Schnelleinstellungen): immer „jetzt verbinden" - nie versehentlich trennen.
  // Vorher schaltete der Knopf nur um: lief im Hintergrund noch ein Wiederverbindungsversuch,
  // bedeutete „Verbinden" in Wahrheit „Trennen".
  function connectNow() {
    if (isOpen()) return;
    state.wantConnected = true;
    clearTimeout(state.reconnectTimer);
    state.reconnectDelay = WS_RECONNECT_MIN_MS;
    // hängender Aufbau (Handy war im Ruhezustand): verwerfen und neu
    if (state.socket && state.socket.readyState !== WebSocket.OPEN) { const old = state.socket; state.socket = null; try { old.onclose = null; old.close(); } catch (e) { quietErr(e); } }
    state.connecting = false;
    setConnStatus(false);
    connect(true);
  }
  const motionInfo = () => { const m = state.motion || {}; return { level: vibeLevel(Date.now()), running: !!m.timer || !!state.fwActive, texture: m.texture || 'stop', bpm: (m.current && m.current.bpm) || (m.requested && m.requested.bpm) || 0, req: m.requested || null }; };
  // Firmware-Befehl direkt senden ("#motion-enable" usw.) - für den eingebauten Bewegungsgenerator
  function sendRaw(line) { if (!isOpen()) return false; try { state.socket.send(String(line).trim() + '\n'); state.lastSendAt = Date.now(); state.fwListenUntil = Date.now() + 8000; logEvent('msg', { role: 'system', text: label + ' Firmware-Befehl: ' + String(line).trim() }); return true; } catch (e) { return false; } }
  function onReply(fn) { state.fwHooks = (state.fwHooks || []).concat([fn]); return () => { state.fwHooks = (state.fwHooks || []).filter(x => x !== fn); }; }
  const limits = () => { const g = getSettings(); return { minPos: g.minPos, maxPos: g.maxPos, speedCap: g.speedCap }; };
  const bridge = (pos, ms) => { try { return sendMove(pos, ms); } catch (e) { return ms; } };   // Übergangsfahrt zwischen zwei Generator-Profilen
  // Weiche Übergangsfahrt (anfahren und abbremsen wie eine Sinuskurve) - kommt ohne Stoß an und steht am Ziel still
  const bridgeSoft = (pos, ms) => { try { ms = Math.max(350, Math.round(ms)); const d = Math.abs(clampPos(Math.round(pos)) - state.motion.lastPos); if (d < 15) return bridge(pos, Math.min(ms, 300)); easedMove(pos, ms, 'sine'); return ms; } catch (e) { return ms; } };
  const moveLeft = () => Math.max(0, (state.motion.moveEndsAt || 0) - Date.now());   // wie lange die zuletzt geschickte Fahrt noch läuft
  const setPos = (p) => { state.motion.lastPos = clampPos(Math.round(p)); };          // Lage nach dem Generator (Umkehrpunkt) übernehmen
  const passMove = (pos, ms) => { try { if (settingsPrefix === 'd1' && typeof welle !== 'undefined') welle.passAt = Date.now(); return sendMove(pos, ms, 1); } catch (e) { return ms; } };   // 4.44: FapTap-Brücke - Fahrten 1:1 durchreichen
  const tcodeVersion = () => state.tcodeVersion || '';   // 4.86: was die Firmware auf D1 gemeldet hat
  return { bridge, bridgeSoft, moveLeft, setPos, limits, sendRaw, onReply, motionInfo, setMotion, passMove, tcodeVersion, runSequence: (steps) => { if (state.pauseUntil && Date.now() < state.pauseUntil && !(steps && steps[0] && steps[0].type === 'stop')) { state.pausedReq = { fn: () => runSequence(steps) }; return; } return runSequence(steps); }, pauseFor, reapply, isConnected: isOpen, connectNow, disconnect, getState: () => state.motion.requested };
}

try { const ef = document.getElementById('edgeFollow'); if (ef) ef.value = localStorage.getItem('companion_edgeFollow') || 'takt'; } catch (e) { quietErr(e); }
try { const es = document.getElementById('edgeStrength'); if (es) es.value = localStorage.getItem('companion_edgeStrength') || '70'; const ew = document.getElementById('edgeSwap'); if (ew) ew.checked = localStorage.getItem('companion_edgeSwap') === '1'; } catch (e) { quietErr(e); }
try { const rm = document.getElementById('roomMapOn'); if (rm) rm.checked = localStorage.getItem('companion_roomMap') !== '0'; } catch (e) { quietErr(e); }
try { const tp = document.getElementById('toyPrefsOn'); if (tp) tp.checked = localStorage.getItem('companion_toyPrefs') === '1'; } catch (e) { quietErr(e); }
try { const ba = document.getElementById('bgAudioOn'); if (ba) ba.checked = bgAudioWanted(); } catch (e) { quietErr(e); }
try { const go = document.getElementById('guidedOn'); if (go) go.checked = localStorage.getItem('companion_guided') === '1'; const gm = document.getElementById('guidedMin'); if (gm) gm.value = localStorage.getItem('companion_guidedMin') || '60'; } catch (e) { quietErr(e); }
try { const co = document.getElementById('conductorOn'); if (co) co.checked = conductorOn(); const cm = document.getElementById('conductorMax'); if (cm) cm.value = String(conductorMax()); } catch (e) { quietErr(e); }
try { const ts = document.getElementById('twistSel'); if (ts) ts.value = twistSetting(); const lv = document.getElementById('lively'); if (lv) lv.checked = localStorage.getItem('companion_lively') !== '0'; } catch (e) { quietErr(e); }
try { const sw = document.getElementById('d1swsig'); if (sw) sw.checked = localStorage.getItem('companion_swipeSig') !== '0'; } catch (e) { quietErr(e); }
try { const ti = document.getElementById('d1tint'); if (ti) ti.checked = localStorage.getItem('companion_tint') !== '0'; } catch (e) { quietErr(e); }
try { const va = document.getElementById('d1accents'); if (va) va.checked = voiceAccentsOn(); } catch (e) { quietErr(e); }
try { const wa = document.getElementById('d1words'); if (wa) wa.checked = localStorage.getItem('companion_wordAnchors') !== '0'; const ld = document.getElementById('d1lead'); if (ld) ld.value = localStorage.getItem('companion_motionLead') || 'auto'; } catch (e) { quietErr(e); }
try { const vs = document.getElementById('d1vibe'); if (vs) vs.value = localStorage.getItem('companion_d1_vibe') || 'off'; } catch (e) { quietErr(e); }
const device1 = createDevice(els.connectBtn, els.bleStatus, els.motionStatus, els.motionTrackFill, 'Gerät 1', 'd1');
const device2 = createDevice(els.connectBtn2, els.bleStatus2, els.motionStatus2, els.motionTrackFill2, 'Gerät 2', 'd2');

// 4.37: Tempo-Boden. Im Protokoll sagte Til „härter" - die Sofortreaktion ging auf @195, aber 4 s später setzte
// die Figur ihren eigenen Marker auf @121, und bei „rasende Züge, schneller und schneller" auf @141. Das Gerät wurde
// also langsamer, während Stimme und Text härter wurden. Nach einem Wunsch „schneller"/„härter" gilt deshalb
// 90 Sekunden lang eine Untergrenze für Tempo und Hublänge - egal ob Marker, Bewegungs-KI, Muster oder
// „Lebendige Bewegung". Halten, Zittern und Fahrten bleiben frei. „Langsamer", „Stopp" und jeder Stopp heben sie auf.
const tempoFloor = { bpm: 0, len: 0, until: 0, logAt: 0 };
function tempoFloorSet(bpm, len) { tempoFloor.bpm = bpm; tempoFloor.len = len; tempoFloor.until = Date.now() + 90000; }
function tempoFloorClear() { tempoFloor.until = 0; }
function tempoFloorActive() { return tempoFloor.until > Date.now() && tempoFloor.bpm > 0; }
// ---------- 4.44: FapTap-Brücke über Intiface Central ----------
// FapTap (im Browser) spricht mit Intiface Central (App auf demselben Android-Gerät). Diese App meldet sich bei
// Intiface als „Websocket-Gerät" an (ws://127.0.0.1:54817, erste Nachricht {"identifier","address","version"}),
// bekommt von dort TCode-Zeilen wie „L0500I1000" und reicht sie per WLAN an Gerät 1 weiter - mit deinen Grenzen
// und deinem Tempolimit. In Intiface muss dafür einmal ein Websocket-Gerät mit Protokoll „TCode v0.3" und
// demselben Namen angelegt sein.
const ftb = { ws: null, on: false, status: 'aus', lastAt: 0, n: 0, timer: null, shownAt: 0, warnAt: 0, rec: [] };
// 4.45: Intiface darf auch auf einem anderen Gerät laufen (z. B. FapTap + Intiface auf dem Tablet, diese App auf dem Handy)
function ftbHost() { const h = (localStorage.getItem('companion_ftbHost') || '').trim().replace(/^wss?:\/\//, '').replace(/\/.*$/, ''); return h || '127.0.0.1'; }
// 5.02: Läuft Intiface auf demselben Gerät, abwechselnd 127.0.0.1 und localhost probieren (Chrome behandelt beide manchmal verschieden)
function ftbUrl() { let h = ftbHost(); if (h === '127.0.0.1' && (ftb.tries || 0) % 2 === 1) h = 'localhost'; return 'ws://' + (/:\d+$/.test(h) ? h : h + ':54817'); }
function ftbName() { return (localStorage.getItem('companion_ftbName') || 'notizen-ssr1').trim() || 'notizen-ssr1'; }
function ftbSetStatus(t) { ftb.status = t; document.querySelectorAll('.ftb-status').forEach(el => { el.textContent = t; }); }
function ftbStart() { ftb.on = true; ftb.held = false; safeSet('companion_ftbOn', '1'); ftbConnect(); }
function ftbStop() { try { ftbFullFinish('Brücke aus'); } catch (e) { quietErr(e); } ftb.on = false; safeSet('companion_ftbOn', '0'); clearTimeout(ftb.timer); try { if (ftb.ws) ftb.ws.close(); } catch (e) { quietErr(e); } ftb.ws = null; ftb.lastAt = 0; ftbSetStatus('aus'); logEvent('msg', { role: 'system', text: '📺 FapTap-Brücke aus.' }); }
function ftbConnect() {
  if (!ftb.on || (ftb.ws && ftb.ws.readyState <= 1)) return; clearTimeout(ftb.timer);
  let ws;
  ftb.tries = (ftb.tries || 0) + 1; const url = ftbUrl(), t0 = Date.now(); let opened = false;
  try { ws = new WebSocket(url); } catch (e) { ftbSetStatus('Fehler: ' + e.message); ftb.timer = setTimeout(ftbConnect, 4000); return; }
  ws.binaryType = 'arraybuffer'; ftb.ws = ws; ftbSetStatus('suche Intiface Central …');
  ws.onopen = () => {
    if (ftb.ws !== ws) { try { ws.close(); } catch (e) { quietErr(e); } return; }
    opened = true;
    try { ws.send(JSON.stringify({ identifier: ftbName(), address: ftbName(), version: 0 })); /* 5.00: Name und Adresse gleich - Intiface fragt im Formular nur nach der „Device Address“ */ } catch (e) { quietErr(e); }
    ftbSetStatus('mit Intiface verbunden - in FapTap jetzt „Intiface" verbinden');
    logEvent('msg', { role: 'system', text: `📺 FapTap-Brücke: mit Intiface Central verbunden (Gerätename „${ftbName()}").` });
  };
  ws.onmessage = (ev) => { if (ftb.ws !== ws) return; try { ftbHandle(typeof ev.data === 'string' ? ev.data : new TextDecoder().decode(ev.data)); } catch (e) { quietErr(e); } };
  ws.onclose = (ev) => {
    if (ftb.ws !== ws) return;   // 5.40: überholte Verbindung (schnell aus/an) - sonst entstand eine zweite
    ftb.ws = null;
    if (!ftb.on) return;
    if (opened) ftb.tries = 1;
    const why = opened ? `Verbindung stand, dann von Intiface getrennt (Code ${ev.code}${ev.reason ? ', ' + ev.reason : ''})` : `keine Verbindung nach ${Math.round((Date.now() - t0) / 100) / 10} s (Code ${ev.code})`;
    if (ftb.tries % 5 === 1) logEvent('msg', { role: 'system', text: `📺 FapTap-Brücke: ${url} - ${why}` });
    ftbSetStatus(`Intiface nicht erreichbar (${url.slice(5)}, ${why}) - läuft Intiface Central mit eingeschaltetem Websocket-Geräteserver${ftbHost() !== '127.0.0.1' ? ' und „auf allen Netzwerk-Schnittstellen lauschen"' : ''}? Neuer Versuch …`);
    ftb.timer = setTimeout(ftbConnect, 4000);
  };
  ws.onerror = () => {};
}
function ftbHandle(txt) {
  const lines = String(txt || '').split(/[\n\r]+/);
  for (const ln of lines) {
    const m = ln.trim().match(/^L0(\d{1,5})(?:I(\d{1,6}))?/i); if (!m) continue;   // nur die Längsachse - R0 & Co. kann das SSR1 nicht
    const frac = parseInt(m[1], 10) / Math.pow(10, m[1].length);
    const ms = m[2] ? Math.max(1, Math.min(20000, parseInt(m[2], 10))) : 60;
    // 4.64: Erst anzeigen und mitschreiben - auch ohne Gerät (zum Ausprobieren und zum Lernen)
    const freshStart = Date.now() - ftb.lastAt > 3000;
    ftbVizMove(Math.round(frac * 999), ms);
    ftb.lastAt = Date.now(); ftb.n++; if (ftb.n === 1) safeSet('companion_ftbSeen', '1');
    ftb.rec.push({ t: Date.now(), p: Math.round(frac * 999), ms }); if (ftb.rec.length > 1500) ftb.rec.splice(0, ftb.rec.length - 1500);   // 4.46: zum Lernen
    ftbFullAdd(Math.round(frac * 999), ms);   // 5.03: vollständiger Mitschnitt
    // 5.40: Nach „Stopp" bleibt das Gerät stehen, bis FapTap selbst pausiert oder die Brücke neu eingeschaltet wird
    if (ftb.held && freshStart) ftb.held = false;
    if (ftb.held) { if (Date.now() - ftb.warnAt > 5000) { ftb.warnAt = Date.now(); ftbSetStatus('Gestoppt - zum Weitermachen das Video kurz anhalten oder die Brücke aus- und einschalten'); } continue; }
    if (!device1.isConnected()) { if (Date.now() - ftb.warnAt > 5000) { ftb.warnAt = Date.now(); ftbSetStatus(`FapTap sendet (${ftb.n} Befehle) - ohne Gerät 1, nur Anzeige`); } continue; }
    if (freshStart) { try { device1.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); } if (Date.now() - (ftb.saidAt || 0) > 300000) { ftb.saidAt = Date.now(); logEvent('msg', { role: 'system', text: '📺 FapTap steuert jetzt Gerät 1.' }); } }
    const L = device1.limits();
    device1.passMove(Math.round(L.minPos + frac * (L.maxPos - L.minPos)), ms);
  }
  if (!ftb.held && Date.now() - ftb.shownAt > 1000) { ftb.shownAt = Date.now(); ftbSetStatus(device1.isConnected() ? `FapTap steuert - ${ftb.n} Befehle angekommen` : `FapTap sendet (${ftb.n} Befehle) - ohne Gerät 1, nur Anzeige`); }
}
// ---------- 5.03: Vollständiger Mitschnitt jedes FapTap-Videos ----------
// Jeder Befehl wird mit Zeit, Position (0-999) und Dauer aufgezeichnet. Pausiert FapTap länger als 20 s oder geht die
// Brücke aus, ist ein Mitschnitt fertig und geht (mit „Berichte für Claude“) als CSV in dein privates Berichte-Repo
// unter faptap/. Zum Auswerten durch Claude - in der App wird daraus nichts automatisch gewichtet.
// Mit „⭐ Ganzes Video gut“ markierst du den laufenden (oder gerade beendeten) Mitschnitt als gutes Video.
const ftbFull = { cur: null, last: null, queue: [] };
function ftbFullAdd(p, ms) {
  const now = Date.now();
  if (ftbFull.cur && now - ftbFull.cur.lastAt > 20000) ftbFullFinish('Pause über 20 s');
  if (!ftbFull.cur) ftbFull.cur = { start: now, lastAt: now, rows: [], marks: [], good: false, dev: !!(typeof device1 !== 'undefined' && device1.isConnected()) };
  const c = ftbFull.cur; c.lastAt = now;
  // 5.09: mit Puls, wenn der Gurt verbunden ist (leer sonst)
  const bpm = (typeof hr !== 'undefined' && hr.connected && hr.bpm) ? hr.bpm : '';
  if (bpm) c.hr = true;
  // 5.11: dazu Atmung/Laute aus dem Mikrofon (Körpergeräusche, 0-100), wenn die Auswertung läuft
  const ar = (typeof micSense !== 'undefined' && micSense.analyser && typeof micSense.score === 'number') ? Math.round(micSense.score) : '';
  if (ar !== '') c.ar = true;
  if (c.rows.length < 200000) c.rows.push([now - c.start, p, ms, bpm, ar]);
}
function ftbFullMark(kind) { const c = ftbFull.cur || ftbFull.last; if (c) c.marks.push([Date.now() - c.start, kind]); }
function ftbFullCsv(c) {
  const d = new Date(c.start), p = n => String(n).padStart(2, '0');
  const dur = c.rows.length ? c.rows[c.rows.length - 1][0] : 0;
  return [`# FapTap-Mitschnitt ${d.toLocaleString('de-DE')} · App ${APP_VERSION}`,
    `# Dauer ${Math.round(dur / 1000)} s · ${c.rows.length} Befehle · Gerät 1 ${c.dev ? 'verbunden' : 'nicht verbunden (nur Anzeige)'} · ganzes Video gut: ${c.good ? 'ja' : 'nein'}`,
    `# Markierungen (ms ab Start): ${c.marks.length ? c.marks.map(m => m[0] + ' ' + m[1]).join(' | ') : 'keine'}`,
    `# Vermutlich vorgespult/Pause (ms ab Start): ${ftbFullCuts(c).slice(0, 200).join(' | ') || 'keine'}`,
    '# Spalten: t_ms = Zeit ab Start, pos = Ziel 0 (ganz unten) bis 999 (ganz oben), dauer_ms = so lange soll die Fahrt dauern',
    `# Aufsatz: ${({ eigenbau: 'Eigenbau (TPU-Kern)', 'handy-truegrip2': 'The Handy TrueGrip Gen 2', anderer: 'anderer' })[localStorage.getItem('companion_d1_sleeve') || ''] || 'nicht angegeben'}`,
    `# Puls: ${c.hr ? 'ja (Spalte puls, Schläge pro Minute)' : 'kein Pulsgurt verbunden'} · Atmung/Laute: ${c.ar ? 'ja (Spalte atmung, 0-100 aus den Körpergeräuschen)' : 'nicht gemessen'}`,
    `# Kommentar von Til: ${c.comment ? c.comment.replace(/\s+/g, ' ') : '-'}`,
    't_ms,pos,dauer_ms,puls,atmung', ...c.rows.map(r => r.join(','))].join('\n') + '\n';
}
function ftbFullName(c) { const d = new Date(c.start), p = n => String(n).padStart(2, '0'); return `faptap/${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}${c.good ? '_gut' : ''}.csv`; }
function ftbFullFinish(why) {
  const c = ftbFull.cur; ftbFull.cur = null; if (!c) return;
  if (c.rows.length < 50) return;   // zu kurz (Testbewegung, kurzes Antippen)
  ftbFull.last = c; c.done = Date.now();
  const dur = Math.round(c.rows[c.rows.length - 1][0] / 1000);
  logEvent('msg', { role: 'system', text: `📺 Mitschnitt fertig (${why}): ${Math.floor(dur / 60)}:${String(dur % 60).padStart(2, '0')} min, ${c.rows.length} Befehle${c.marks.length ? ', ' + c.marks.length + ' Markierung(en)' : ''}${c.good ? ', ganzes Video gut' : ''}.` });
  // 5.27: sofort sicher ablegen - ging sonst verloren, wenn die App in der Wartezeit neu lud (20.12., 4. Mitschnitt samt Kommentaren)
  ftbPendingSave(c);
  // kurz warten, damit „⭐ Ganzes Video gut“ nach dem Ende noch mit hinein kann
  const go = () => { if (c.commentOpen && Date.now() - Math.max(c.commentOpen, c.done || 0) < 15 * 60000) { setTimeout(go, 5000); return; } if (!ftbFull.queue.includes(c)) { ftbFull.queue.push(c); ftbFullUpload(); } };
  // 5.37: Schon bewertet und kommentiert: gleich hochladen. Vorher wurde immer 60 s gewartet - wer die App vorher schloss, dessen Mitschnitt kam erst beim nächsten Start
  c.go = go;
  setTimeout(go, c.good && !c.commentOpen ? 300 : 60000);
}
// 5.37: Beim Wechsel in den Hintergrund einen fertigen Mitschnitt nicht länger zurückhalten (außer der Kommentar ist noch offen)
document.addEventListener('visibilitychange', () => { try { const c = ftbFull.last; if (document.hidden && c && c.go && !c.uploaded && !c.commentOpen) c.go(); } catch (e) { quietErr(e); } });
// 5.37: Vorspulen und Pausen erkennen: Stillstand über 0,7 s oder eine Fahrt, die mittendrin von der nächsten abgelöst wird
function ftbFullCuts(c) {
  const out = [];
  for (let i = 1; i < c.rows.length; i++) {
    const a = c.rows[i - 1], gap = c.rows[i][0] - a[0], rest = gap - a[2];
    if (rest > 700) out.push(`${a[0]} pause ${rest}`); else if (rest < -150 && gap < a[2] * 0.5) out.push(`${c.rows[i][0]} sprung`);
  }
  return out;
}
async function ftbFullUpload() {
  if (!ftbFull.queue.length || ftbFull.busy) return;
  if (typeof rpOn !== 'function' || !rpOn()) { if (!ftbFull.warned) { ftbFull.warned = true; showToast('Mitschnitt fertig - zum Auswerten durch Claude unter Geräte-Abgleich „Berichte für Claude“ einschalten', true); } return; }
  ftbFull.busy = true;
  try {
    await rpCheckPrivate();
    while (ftbFull.queue.length) { const c = ftbFull.queue[0]; await rpPut(ftbFullName(c), ftbFullCsv(c), 'FapTap-Mitschnitt'); c.uploaded = true; ftbFull.tries = 0; ftbPendingDrop(ftbFullName(c)); ftbFull.queue.shift(); logEvent('msg', { role: 'system', text: '📤 Mitschnitt an Claude geschickt: ' + ftbFullName(c) }); }
  } catch (e) { quietErr(e); logEvent('msg', { role: 'system', text: '📤 Mitschnitt konnte nicht hochgeladen werden: ' + e.message });
    // 5.47 (W-59): von selbst noch einmal nach 1, 3 und 10 Minuten; gesichert ist er ohnehin (ftbPendingSave)
    const wait = [60000, 180000, 600000][ftbFull.tries || 0]; clearTimeout(ftbFull.retry);
    if (wait) { ftbFull.tries = (ftbFull.tries || 0) + 1; ftbFull.retry = setTimeout(ftbFullUpload, wait); } }
  finally { ftbFull.busy = false; }
}
setInterval(() => { try { if (ftbFull.cur && Date.now() - ftbFull.cur.lastAt > 20000) ftbFullFinish('Pause über 20 s'); } catch (e) { quietErr(e); } }, 5000);
window.addEventListener('pagehide', () => { try { const c = ftbFull.cur; if (c) { ftbFullFinish('App geschlossen'); if (ftbFull.last === c && !ftbFull.queue.includes(c)) { ftbFull.queue.push(c); ftbFullUpload(); } } [ftbFull.last].concat(ftbFull.queue).forEach(x => { if (x && !x.uploaded) ftbPendingSave(x); }); } catch (e) { quietErr(e); } });
// 5.27: fertige, noch nicht hochgeladene Mitschnitte überstehen Neuladen und Schließen - beim nächsten Start nachgereicht
function ftbPendingList() { try { const a = JSON.parse(localStorage.getItem('companion_ftbPending') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function ftbPendingSave(c) { try { const name = ftbFullName(c), L = ftbPendingList().filter(x => x.name !== name); L.push({ name, csv: ftbFullCsv(c), at: Date.now() }); safeSet('companion_ftbPending', JSON.stringify(L.slice(-5))); } catch (e) { quietErr(e); } }
function ftbPendingDrop(name) { try { safeSet('companion_ftbPending', JSON.stringify(ftbPendingList().filter(x => x.name !== name))); } catch (e) { quietErr(e); } }
async function ftbPendingFlush() {
  const L = ftbPendingList(); if (!L.length) return;
  const live = new Set([ftbFull.last].concat(ftbFull.queue).filter(Boolean).map(ftbFullName));
  if (typeof rpOn !== 'function' || !rpOn()) return;
  try {
    await rpCheckPrivate();
    for (const x of L) { if (live.has(x.name)) continue; await rpPut(x.name, x.csv, 'FapTap-Mitschnitt (nachgereicht)'); ftbPendingDrop(x.name); logEvent('msg', { role: 'system', text: '📤 Mitschnitt nachgereicht: ' + x.name }); }
  } catch (e) { quietErr(e); logEvent('msg', { role: 'system', text: '📤 Mitschnitt nachreichen ging nicht: ' + e.message }); }
}
setTimeout(() => { try { ftbPendingFlush(); } catch (e) { quietErr(e); } }, 9000);
window.addEventListener('online', () => { try { if (ftbFull.queue.length) { ftbFull.tries = 0; ftbFullUpload(); } } catch (e) { quietErr(e); } });   // Netz wieder da

// 5.09: Diktieren für den Video-Kommentar (Android/Chrome-Spracherkennung, hängt an das Feld an)
const ftbDict = { rec: null };
function ftbDictStart(m) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition, st = m.querySelector('.ftb-cstat'), ta = m.querySelector('.ftb-comment'), btn = m.querySelector('.ftb-dict');
  if (!SR) { st.textContent = 'Dieser Browser kann nicht diktieren - nimm das Mikrofon der Tastatur.'; return; }
  const rec = new SR(); rec.lang = 'de-DE'; rec.continuous = true; rec.interimResults = false;
  rec.onresult = (e) => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) { const t = e.results[i][0].transcript.trim(); if (t) ta.value = (ta.value ? ta.value.replace(/\s*$/, ' ') : '') + t.charAt(0).toUpperCase() + t.slice(1) + '.'; } };
  rec.onend = () => { if (ftbDict.rec === rec) { ftbDict.rec = null; btn.textContent = '🎤 Diktieren'; st.textContent = 'Diktat beendet.'; } };
  rec.onerror = (e) => { st.textContent = 'Diktieren ging nicht: ' + (e.error || 'Fehler'); };
  try { rec.start(); ftbDict.rec = rec; btn.textContent = '⏹ Diktat stoppen'; st.textContent = '🎤 Ich höre zu - sprich einfach.'; } catch (e) { st.textContent = 'Diktieren ging nicht: ' + e.message; }
}
function ftbDictStop() { const r = ftbDict.rec; ftbDict.rec = null; if (r) { try { r.stop(); } catch (e) { quietErr(e); } } }

// ---------- 4.46: Bewegungsgefühl aus FapTap ----------
// Aus den letzten Sekunden werden die Wendepunkte gezogen: wohin jeder Zug geht und wie lange er dauert. Abgespielt
// wird jeder Zug als weiche Kurve (anfahren - Schwung - abbremsen), nicht als Zickzack. So bleiben Rhythmus,
// wechselnde Hublängen und das unterschiedliche Tempo hoch und runter erhalten.
const LM_KEY = 'companion_learnedMoves';
function lmLoad() { try { const L = JSON.parse(localStorage.getItem(LM_KEY) || '[]'); return Array.isArray(L) ? L : []; } catch (e) { return []; } }
// 5.59: Höchstens 30. Benannte bleiben immer, sonst fällt die älteste heraus
function lmSave(L) { L = L.slice(); while (L.length > 30) { const i = L.findIndex(x => !x.name); L.splice(i < 0 ? 0 : i, 1); } safeSet(LM_KEY, JSON.stringify(L)); lmSyncInfo(); }
// Ein Name macht daraus ein eigenes Muster, das die Figuren gezielt abrufen: „Sanfter Anfang" -> gelernt_sanfter_anfang
function lmSlug(name) { return String(name || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24).replace(/_+$/, ''); }
function lmByKey(key) { const k = String(key || '').replace(/^gelernt_/, ''); return lmLoad().find(x => x.name && lmSlug(x.name) === k) || null; }
function lmWords(x) { const s = x.stats || lmStats(x.strokes); return `${s.bpm || '?'} Hübe pro Minute, Hub um ${s.len}, Bereich ${s.lo}-${s.hi}`; }
function lmSyncInfo() { try { Object.keys(PATTERN_INFO).forEach(k => { if (/^gelernt_/.test(k)) delete PATTERN_INFO[k]; });
  lmLoad().forEach(x => { if (x.name && lmSlug(x.name)) PATTERN_INFO['gelernt_' + lmSlug(x.name)] = `von Til markiert, „${x.name}": ${lmWords(x)}`; });
  if (lmLoad().length) PATTERN_INFO.gelernt = 'eine echte, menschliche Bewegung, die Til selbst (bei FapTap) mit 🔥/👍 markiert hat - weiche Kurven, wechselnde Hublängen, natürlicher Rhythmus. Wähle sie, wenn es sich besonders echt anfühlen soll'; else delete PATTERN_INFO.gelernt; } catch (e) { quietErr(e); } }
function lmStrokes(windowMs) {
  const now = Date.now();
  const pts = ftb.rec.filter(r => r.t >= now - windowMs).map(r => ({ at: r.t + r.ms, p: r.p }));
  if (pts.length < 3) return [];
  const turns = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = turns[turns.length - 1], b = pts[i], c = pts[i + 1];
    const d1 = Math.sign(b.p - a.p), d2 = Math.sign(c.p - b.p);
    if (d1 && d2 && d1 !== d2 && Math.abs(b.p - a.p) >= 25) turns.push(b);
  }
  turns.push(pts[pts.length - 1]);
  const strokes = [];
  for (let i = 1; i < turns.length; i++) { const ms = Math.round(turns[i].at - turns[i - 1].at); if (ms >= 60) strokes.push([turns[i].p, Math.min(8000, ms)]); }
  return strokes;
}
function lmStats(strokes) {
  const lens = [], up = [], down = []; let prev = null;
  strokes.forEach(([p, ms]) => { if (prev != null) { lens.push(Math.abs(p - prev)); (p > prev ? up : down).push(ms); } prev = p; });
  const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
  const full = avg(up) + avg(down);
  return { strokes: strokes.length, len: Math.round(avg(lens)), bpm: full ? Math.round(60000 / full) : 0, lo: Math.min(...strokes.map(s => s[0])), hi: Math.max(...strokes.map(s => s[0])), asym: avg(down) ? +(avg(up) / avg(down)).toFixed(2) : 1 };
}
// 4.47: Puls-Anstieg in den letzten Sekunden (Mittel der letzten 8 s gegen 20-35 s davor)
function lmHrRise() {
  if (typeof hr === 'undefined' || !hr.connected || hr.history.length < 10) return null;
  const now = Date.now(); const m = (a, b) => hrMean(now - a, now - b);
  const recent = m(8000, 0), before = m(35000, 20000);
  return recent == null || before == null ? null : Math.round(recent - before);
}
const LM_KIND = { fire: '🔥', up: '👍', puls: '❤️' };
// kind: fire / up / puls - src: tap / voice / puls
function lmCapture(kind, src) {
  src = src || 'tap';
  try { ftbFullMark(kind); } catch (e) { quietErr(e); }
  const L = lmLoad(); const last = L[L.length - 1];
  const rise = lmHrRise();
  // Kurz hintereinander (z. B. Puls steigt, dann „das war gut"): denselben Moment aufwerten statt doppelt speichern
  if (last && Date.now() - last.t < 8000) {
    const rank = { puls: 1, up: 2, fire: 3 };
    if (rank[kind] > rank[last.kind]) last.kind = kind;
    last.src = Array.from(new Set(String(last.src || 'tap').split('+').concat(src))).join('+');
    last.weight = lmWeight(last, rise); lmSave(L);
    logEvent('msg', { role: 'system', text: `📺 Derselbe Moment bestätigt (${src === 'voice' ? 'Stimme' : src === 'puls' ? 'Puls' : 'Knopf'}) - jetzt ${LM_KIND[last.kind]}, Gewicht ${last.weight}.` });
    if (src !== 'puls') showToast(`Bestätigt ${LM_KIND[last.kind]}`);
    return true;
  }
  const strokes = lmStrokes(14000);
  if (strokes.length < 4) { if (src !== 'puls') showToast('Noch zu wenig Bewegung von FapTap - kurz laufen lassen und dann noch einmal', true); return false; }
  const st = lmStats(strokes);
  const item = { t: Date.now(), kind, src, strokes: strokes.slice(-40), stats: st };
  if (typeof hr !== 'undefined' && hr.connected && hr.bpm) { item.hr = hr.bpm; if (rise != null) item.hrRise = rise; }
  item.weight = lmWeight(item, rise);
  L.push(item); lmSave(L);
  const how = src === 'voice' ? ' per Stimme' : src === 'puls' ? ' - der Puls ist gestiegen' : '';
  logEvent('msg', { role: 'system', text: `📺 Bewegung gemerkt (${LM_KIND[kind]}${how}): ${st.strokes} Züge, Hub ${st.len}, etwa ${st.bpm}/min, Bereich ${st.lo}-${st.hi}${st.asym !== 1 ? `, hoch ${st.asym > 1 ? 'langsamer' : 'schneller'} als runter` : ''}${item.hr ? `, Puls ${item.hr}${rise != null ? ` (${rise >= 0 ? '+' : ''}${rise})` : ''}` : ''}, Gewicht ${item.weight}.` });
  showToast(`Gemerkt ${LM_KIND[kind]}${how} - die Figuren können das jetzt als „gelernt" einsetzen (${L.length} gesammelt)`);
  document.querySelectorAll('.ftb-lmCount').forEach(el => { el.textContent = String(lmLoad().length); });
  return true;
}
// Wie oft eine Bewegung später drankommt: 🔥 2, 👍 1, nur Puls 1 - und +1, wenn der Puls dabei deutlich gestiegen ist
function lmWeight(x, rise) { return ({ fire: 2, up: 1, puls: 1 }[x.kind] || 1) + (x.kind !== 'puls' && ((rise != null && rise >= 6) || /puls/.test(x.src || '')) ? 1 : 0); }

// ---------- 4.47: Stimme und Puls werten mit aus ----------
// Mikrofon: eigene, dauerhafte Spracherkennung nur für dieses Spiel. Sätze wie „das hat mir gefallen", „genau so",
// „geil", „merken" speichern die letzten Sekunden - ohne dass du etwas antippen musst.
const ftbMic = { on: false, rec: null, heard: '', heardAt: 0 };
const LM_VOICE_FIRE = /(geil|wahnsinn|perfekt|genau so|genauso|richtig gut|mega|unglaublich|oh ja|ja genau|hammer|merken)/i;
const LM_VOICE_UP = /(gefallen|gefällt|gut so|schön|nicht schlecht|weiter so|das war gut|das ist gut|super|toll|\bja\b)/i;
const LM_VOICE_NO = /(nicht gut|gefällt mir nicht|hat mir nicht|mag ich nicht|zu schnell|zu langsam|nein)/i;
function ftbVoice(text) {
  const t = String(text || '').trim(); if (!t) return;
  ftbMic.heard = t; ftbMic.heardAt = Date.now(); ftbUiTick();
  // 5.11: Alles Gesagte steht mit Zeitstempel im Mitschnitt („das hat mir gut gefallen", „gerade langweilig") - für Claude
  try { if (t.split(/\s+/).length >= 2 && (ftbFull.cur || (ftbFull.last && Date.now() - (ftbFull.last.done || 0) < 60000))) { ftbFullMark('sagt: ' + t.replace(/[|\n\r]+/g, ' ').slice(0, 200)); logEvent('msg', { role: 'system', text: '📺 Kommentar im Mitschnitt: ' + t }); } } catch (e) { quietErr(e); }
  if (LM_VOICE_NO.test(t)) { logEvent('msg', { role: 'system', text: `📺 Gehört: „${t}" - nicht gemerkt.` }); return; }
  if (LM_VOICE_FIRE.test(t)) lmCapture('fire', 'voice');
  else if (LM_VOICE_UP.test(t)) lmCapture('up', 'voice');
  else logEvent('msg', { role: 'system', text: `📺 Gehört: „${t}" - kein Merk-Wort erkannt.` });
}
function ftbMicStart() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { showToast('Dieser Browser kann keine Sprache erkennen - bitte Chrome nutzen', true); return; }
  if (typeof callActive !== 'undefined' && callActive) { showToast('Erst den Anruf beenden - das Mikrofon wird dort schon benutzt', true); return; }
  if (!ftbMic.rec) {
    const r = new SR(); r.lang = (localStorage.getItem('companion_lang') === 'en') ? 'en-US' : 'de-DE';
    r.continuous = true; r.interimResults = false; r.maxAlternatives = 1;
    r.onresult = (ev) => { for (let i = ev.resultIndex || 0; i < ev.results.length; i++) { const x = ev.results[i]; if (x.isFinal !== false && x[0]) ftbVoice(x[0].transcript); } };
    r.onerror = (e) => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { if (!document.hidden) { ftbMic.on = false; showToast('Mikrofon nicht erlaubt', true); ftbUiTick(); } } };
    // Die Erkennung beendet sich nach jeder Pause von selbst - solange es an ist, gleich wieder zuhören
    r.onend = () => { if (ftbMic.on && !document.hidden) setTimeout(() => { if (ftbMic.on) { try { r.start(); } catch (e) { quietErr(e); } } }, 250); };
    ftbMic.rec = r;
  }
  ftbMic.on = true; try { ftbMic.rec.start(); } catch (e) { quietErr(e); }
  logEvent('msg', { role: 'system', text: '📺 Mikrofon wertet mit aus („das hat mir gefallen", „genau so", „merken" …) - alles Gesagte steht mit Zeitstempel im Mitschnitt' });
  ftbUiTick();
}
function ftbMicStop() { ftbMic.on = false; try { ftbMic.rec && ftbMic.rec.stop(); } catch (e) { quietErr(e); } ftbUiTick(); }
document.addEventListener('visibilitychange', () => { if (!document.hidden && ftbMic.on && ftbMic.rec) { try { ftbMic.rec.start(); } catch (e) { quietErr(e); } } });
// Puls: steigt er deutlich, während FapTap läuft, merkt sich die App den Moment selbst (höchstens alle 45 s)
const ftbHr = { lastAt: 0 };
function ftbHrCheck() {
  if (!ftb.on || Date.now() - ftb.lastAt > 3000) return;
  const rise = lmHrRise();
  if (rise != null && rise >= 8 && Date.now() - ftbHr.lastAt > 45000) { ftbHr.lastAt = Date.now(); lmCapture('puls', 'puls'); }
}
// 4.64: Bewegungs-Anzeige im FapTap-Fenster - ein Balken wie das Gerät (unten = ganz tief, oben = Spitze),
// dazu Tempo und Hub der letzten Sekunden. Läuft auch ohne verbundenes Gerät.
const ftbViz = { from: 500, to: 500, t0: 0, ms: 1, raf: 0, demo: 0, demoRec: [] };
function ftbVizPos(now) { const k = Math.max(0, Math.min(1, (now - ftbViz.t0) / ftbViz.ms)); return ftbViz.from + (ftbViz.to - ftbViz.from) * k; }
function ftbVizMove(p, ms) { const now = performance.now(); ftbViz.from = ftbVizPos(now); ftbViz.to = p; ftbViz.t0 = now; ftbViz.ms = Math.max(1, ms); ftbVizStart(); }
function ftbVizStats() {
  const now = Date.now(), r = (ftbViz.demo ? ftbViz.demoRec : ftb.rec).filter(x => now - x.t < 10000);
  if (r.length < 3) return null;
  let turns = 0, dir = 0, lo = 999, hi = 0;
  for (let i = 1; i < r.length; i++) { const d = Math.sign(r[i].p - r[i - 1].p); if (d && dir && d !== dir) turns++; if (d) dir = d; }
  r.forEach(x => { lo = Math.min(lo, x.p); hi = Math.max(hi, x.p); });
  const span = Math.max(1, (now - r[0].t) / 1000);
  return { bpm: Math.round(turns / 2 / span * 60), lo, hi };
}
function ftbVizStart() {
  if (ftbViz.raf) return;
  const step = () => {
    ftbViz.raf = 0;
    const m = document.getElementById('ftbSheet'); if (!m || m.style.display === 'none') return;
    const now = performance.now(), p = ftbVizPos(now);
    const fill = m.querySelector('.ftb-viz-fill'), dot = m.querySelector('.ftb-viz-dot');
    if (fill) fill.style.height = (p / 9.99) + '%';
    if (dot) dot.style.bottom = `calc(${p / 9.99}% - 5px)`;
    const st = m.querySelector('.ftb-viz-stats');
    if (st && (!ftbViz.statAt || now - ftbViz.statAt > 500)) {
      ftbViz.statAt = now; const s = ftbVizStats();
      st.innerHTML = s ? `Tempo <b>~${s.bpm}/min</b><br>Bereich <b>${Math.round(s.lo / 10)}-${Math.round(s.hi / 10)} %</b><br>Position <b>${Math.round(p / 10)} %</b>` : 'Noch keine Bewegung.<br>Starte ein Video in FapTap - oder tippe auf „Testbewegung".';
    }
    // weiterlaufen, solange sich etwas bewegt oder gerade etwas ankam
    if (now - ftbViz.t0 < ftbViz.ms + 600 || Date.now() - ftb.lastAt < 3000 || ftbViz.demo) ftbViz.raf = requestAnimationFrame(step);
  };
  ftbViz.raf = requestAnimationFrame(step);
}
// Testbewegung: 15 Sekunden ein wechselndes Muster nur auf dem Balken - das Gerät bewegt sich dabei nicht
function ftbVizDemo() {
  clearInterval(ftbViz.demo); ftbViz.demoRec = []; let up = true, k = 0; const t0 = Date.now();
  const tick = () => {
    if (Date.now() - t0 > 15000) { clearInterval(ftbViz.demo); ftbViz.demo = 0; ftbViz.demoRec = []; ftbVizMove(500, 600); return; }
    const ms = k < 6 ? 700 : k < 14 ? 420 : 260, lo = k < 14 ? 150 : 400, hi = k % 5 === 4 ? 650 : 900;
    ftbVizMove(up ? hi : lo, ms); ftbViz.demoRec.push({ t: Date.now(), p: up ? hi : lo, ms }); up = !up; k++;   // nicht in ftb.rec - die Testbewegung wird nie gelernt
    clearInterval(ftbViz.demo); ftbViz.demo = setInterval(tick, ms);
  };
  tick();
}
function ftbUiTick() {
  const m = document.getElementById('ftbSheet'); if (!m) return;
  const mb = m.querySelector('.ftb-mic'); if (mb) { mb.textContent = ftbMic.on ? '🎤 Stimme wertet aus - an' : '🎤 Stimme auswerten'; mb.style.borderColor = ftbMic.on ? 'var(--gold)' : ''; }
  const hd = m.querySelector('.ftb-heard'); if (hd) hd.textContent = ftbMic.on ? (ftbMic.heard && Date.now() - ftbMic.heardAt < 20000 ? `Gehört: „${ftbMic.heard}"` : 'Sag z. B. „das hat mir gefallen" oder „genau so"') : '';
  const hp = m.querySelector('.ftb-hr');
  if (hp) {
    const on = typeof hr !== 'undefined' && hr.connected && hr.bpm;
    const rise = on ? lmHrRise() : null;
    hp.textContent = on ? `❤️ ${hr.bpm} · Pulsgurt wertet mit aus${rise != null ? ` (${rise >= 0 ? '+' : ''}${rise})` : ''}` : '❤️ Pulsgurt nicht verbunden - wertet nicht mit aus';
    hp.style.opacity = on ? '1' : '0.55';
  }
  const lc = m.querySelector('.ftb-live'); if (lc) lc.textContent = ftb.on && Date.now() - ftb.lastAt < 3000 ? '● Bewegung kommt an' : ftb.on ? '○ wartet auf FapTap' : '○ Brücke aus';
}
setInterval(() => { try { ftbHrCheck(); const m = document.getElementById('ftbSheet'); if (m && m.style.display !== 'none') ftbUiTick(); } catch (e) { quietErr(e); } }, 2000);
// Als Muster: eine gemerkte Bewegung (nach Gewicht: 🔥 öfter als 👍, Puls-Bestätigung zählt mit), zweimal durchlaufen, dann im gleichen Gefühl weiter
function lmPatternSteps(tempoIdx) {
  const L = lmLoad(); if (!L.length) return null;
  const bag = []; L.forEach(x => { const w = x.weight || (x.kind === 'fire' ? 2 : 1); for (let i = 0; i < w; i++) bag.push(x); });
  return lmSteps(bag[Math.floor(Math.random() * bag.length)], tempoIdx);
}
function lmSteps(pick, tempoIdx) {
  const f = [1.3, 1, 0.8][tempoIdx == null ? 1 : tempoIdx];
  const steps = [];
  for (let r = 0; r < 2; r++) pick.strokes.forEach(([p, ms]) => { const d = Math.max(90, Math.round(ms * f)); steps.push({ type: 'move', to: p, ms: d, ease: d >= 230 ? 'sine' : false }); });
  const s = pick.stats || lmStats(pick.strokes);
  steps.push({ type: 'osc', low: Math.max(0, s.lo), high: Math.min(999, s.hi), bpm: Math.max(10, Math.min(230, Math.round((s.bpm || 40) / f))), texture: 'sine', ms: 0 });
  return steps;
}
setTimeout(lmSyncInfo, 0);
function openFapTapBridge() {
  try { if (!ftb.on && localStorage.getItem('companion_ftbOn') === '1') ftbStart(); } catch (e) { quietErr(e); }
  let m = document.getElementById('ftbSheet');
  if (!m) {
    m = document.createElement('div'); m.id = 'ftbSheet';
    m.style.cssText = 'position:fixed; inset:0; z-index:3000; background:rgba(0,0,0,0.75); display:flex; align-items:flex-end; justify-content:center;';
    m.innerHTML = `<div style="background:var(--bg-panel); border:1px solid var(--gold); border-radius:20px 20px 0 0; padding:18px 16px calc(env(safe-area-inset-bottom,0px) + 18px); width:100%; max-width:560px; max-height:88vh; overflow:auto;">
      <div style="display:flex; justify-content:space-between; align-items:center;"><b style="font-size:18px;">📺 FapTap auf deinem Gerät</b><button type="button" class="btn-secondary ftb-close" style="width:auto; height:36px; padding:0 12px;">✕</button></div>
      <div class="ftb-status" style="margin:10px 0 6px; font-size:13.5px; padding:8px 10px; border-radius:10px; background:rgba(255,255,255,0.06);"></div>
      <div style="display:flex; justify-content:space-between; font-size:13px; opacity:0.85;"><span class="ftb-live"></span><span class="ftb-hr"></span></div>
      <div style="display:flex; gap:14px; align-items:stretch; margin-top:10px;">
        <div style="position:relative; width:44px; height:150px; border-radius:22px; background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.18); overflow:hidden; flex:none;">
          <div class="ftb-viz-fill" style="position:absolute; left:0; right:0; bottom:0; height:50%; background:linear-gradient(to top, rgba(212,175,55,0.15), rgba(212,175,55,0.45));"></div>
          <div class="ftb-viz-dot" style="position:absolute; left:4px; right:4px; bottom:calc(50% - 5px); height:10px; border-radius:5px; background:var(--gold); box-shadow:0 0 10px var(--gold);"></div>
        </div>
        <div style="flex:1; display:flex; flex-direction:column; justify-content:space-between; font-size:13.5px;">
          <div style="opacity:0.7; font-size:12px;">↑ Spitze</div>
          <div class="ftb-viz-stats" style="line-height:1.5;"></div>
          <div style="display:flex; justify-content:space-between; align-items:flex-end;"><span style="opacity:0.7; font-size:12px;">↓ ganz tief</span><button type="button" class="btn-secondary ftb-demo" style="width:auto; height:34px; padding:0 10px; font-size:13px;">Testbewegung</button></div>
        </div>
      </div>
      <p class="hint" style="margin:6px 0 0;">Der Balken zeigt, was FapTap gerade schickt - auch ohne verbundenes Gerät. Auf einem Handy siehst du ihn nur, wenn diese App sichtbar ist (geteilter Bildschirm, oder FapTap auf dem Tablet).</p>
      <div style="display:flex; gap:8px; margin-top:10px;"><button type="button" class="btn-secondary ftb-toggle" style="flex:1;"></button><button type="button" class="btn-secondary ftb-open" style="flex:1;">FapTap öffnen ↗</button></div>
      <div style="margin-top:14px; font-size:14px;"><b>Fühlt sich gerade richtig gut an?</b> Antippen oder einfach sagen - die App merkt sich die letzten Sekunden, und die Figuren setzen es später selbst ein.</div>
      <div style="display:flex; gap:8px; margin-top:8px;"><button type="button" class="btn-secondary ftb-fire" style="flex:1; height:64px; font-size:22px;">🔥 Merken</button><button type="button" class="btn-secondary ftb-up" style="flex:1; height:64px; font-size:22px;">👍 Gut</button></div>
      <button type="button" class="btn-secondary ftb-good" style="width:100%; margin-top:8px;">⭐ Ganzes Video gut - vollständig für Claude</button>
      <div class="ftb-cbox" style="display:none; margin-top:8px;">
        <label style="margin:0 0 4px;">Dein Kommentar zum Video (was war gut, was nicht?) - geht mit dem Mitschnitt an Claude</label>
        <textarea class="ftb-comment" rows="3" style="width:100%;" placeholder="z. B. Anfang zu schnell, ab der Mitte perfekt, die Pausen oben fand ich stark …"></textarea>
        <div style="display:flex; gap:8px; margin-top:6px;"><button type="button" class="btn-secondary ftb-dict" style="flex:1;">🎤 Diktieren</button><button type="button" class="btn-primary ftb-csave" style="flex:1;">Speichern</button></div>
        <p class="hint ftb-cstat" style="margin:4px 0 0;"></p>
      </div>
      <button type="button" class="btn-secondary ftb-mic" style="width:100%; margin-top:8px; height:48px;"></button>
      <div class="hint ftb-heard" style="margin-top:4px; min-height:1em;"></div>
      <div class="hint" style="margin-top:6px;">Gesammelt: <span class="ftb-lmCount">0</span> · <a href="#" class="ftb-lmClear" style="color:inherit;">alle löschen</a></div>
      <details class="ftb-guide" style="margin-top:14px; border-top:1px solid rgba(255,255,255,0.12); padding-top:10px;"><summary style="cursor:pointer; font-weight:bold;">📖 Anleitung & Verbindung</summary>
      <p class="hint" style="margin:10px 0;">FapTap schickt die Bewegungen an <b>Intiface Central</b>, diese App reicht sie per WLAN an dein Gerät 1 weiter - mit deinen Grenzen und deinem Tempolimit. Kein Kabel, kein Download.</p>
      <div style="font-size:14px; line-height:1.55;"><b>Einmal einrichten:</b><br>
        1. <b>Intiface Central</b> aus dem Play Store installieren und öffnen.<br>
        2. Dort unter <b>Settings</b> den <b>Device Websocket Server</b> einschalten (Port 54817).<br>
        3. Unter <b>Devices</b> → „Add New Websocket Device“: Protocol Type <b>tcode-v03</b>, Device Address <b class="ftb-name"></b> (ohne Zusatz).<br>
        4. In Intiface oben <b>Start Server</b> drücken.<br>
        <b>Jedes Mal:</b> Gerät 1 hier verbinden → oben „Brücke an" → FapTap öffnen → dort oben rechts <b>Intiface</b> verbinden → Video starten. Diese App dabei offen lassen.<br>
        <b>Pulsgurt:</b> vorher im Menü unter Pulsgurt verbinden - dann zählt ein deutlicher Pulsanstieg automatisch mit.</div>
      <label style="margin-top:12px;">Gerätename für Intiface</label>
      <input type="text" class="ftb-nameIn" style="width:100%;">
      <label style="margin-top:10px;">Wo läuft Intiface?</label>
      <input type="text" class="ftb-hostIn" placeholder="127.0.0.1 = auf diesem Gerät" style="width:100%;">
      <p class="hint" style="margin:4px 0 0;"><b>Zwei Geräte</b> (z. B. FapTap + Intiface auf dem Tablet, diese App auf dem Handy): hier die WLAN-Adresse des Tablets eintragen, etwa 192.168.178.40 - und in Intiface unter Settings einschalten, dass es auf allen Netzwerk-Schnittstellen lauscht (sonst nimmt es nur Verbindungen vom eigenen Gerät an). Leer lassen, wenn alles auf einem Gerät läuft.</p>
      </details>
    </div>`;
    document.body.appendChild(m);
    // Beim Schließen hört auch das Mikrofon auf - die Brücke selbst läuft weiter
    m.querySelector('.ftb-close').onclick = () => { m.style.display = 'none'; ftbMicStop(); };
    m.addEventListener('click', e => { if (e.target === m) { m.style.display = 'none'; ftbMicStop(); } });
    m.querySelector('.ftb-nameIn').onchange = (e) => { safeSet('companion_ftbName', e.target.value.trim()); m.querySelector('.ftb-name').textContent = ftbName(); if (ftb.on) { try { ftb.ws && ftb.ws.close(); } catch (er) { quietErr(er); } } };
    m.querySelector('.ftb-demo').onclick = () => ftbVizDemo();
    m.querySelector('.ftb-fire').onclick = () => lmCapture('fire', 'tap');
    m.querySelector('.ftb-up').onclick = () => lmCapture('up', 'tap');
    m.querySelector('.ftb-good').onclick = () => { const c = ftbFull.cur || (ftbFull.last && Date.now() - ftbFull.last.done < 60000 ? ftbFull.last : null); if (!c) { showToast('Gerade läuft kein Mitschnitt - erst ein Video in FapTap starten', true); return; } if (c.done) ftbPendingDrop(ftbFullName(c)); c.good = true; c.commentOpen = Date.now(); ftbFull.commentFor = c; if (c.done && !c.uploaded) ftbPendingSave(c); showToast('⭐ Gemerkt: Dieses Video wird vollständig als „gut“ an Claude geschickt'); logEvent('msg', { role: 'system', text: '📺 ⭐ Ganzes Video als gut markiert.' });
      // 5.09: gleich die Kommentarzeile öffnen
      const box = m.querySelector('.ftb-cbox'); box.style.display = ''; m.querySelector('.ftb-comment').value = c.comment || ''; m.querySelector('.ftb-cstat').textContent = 'Schreib oder diktier ein paar Sätze - der Mitschnitt wartet, bis du gespeichert hast (höchstens 15 min).'; };
    m.querySelector('.ftb-csave').onclick = () => { const c = ftbFull.commentFor; const v = m.querySelector('.ftb-comment').value.trim(); if (c) { c.comment = v; c.commentOpen = 0; if (c.done && !c.uploaded) { ftbPendingSave(c); if (c.go) c.go(); } } try { ftbDictStop(); } catch (e) { quietErr(e); } m.querySelector('.ftb-cbox').style.display = 'none'; showToast(v ? 'Kommentar gespeichert - geht mit dem Mitschnitt an Claude' : 'Ohne Kommentar gespeichert'); if (v) logEvent('msg', { role: 'system', text: '📺 Kommentar zum Video: ' + v.slice(0, 300) }); };
    m.querySelector('.ftb-dict').onclick = () => { if (ftbDict.rec) ftbDictStop(); else ftbDictStart(m); };
    m.querySelector('.ftb-mic').onclick = () => { if (ftbMic.on) ftbMicStop(); else ftbMicStart(); };
    m.querySelector('.ftb-lmClear').onclick = (e) => { e.preventDefault(); if (confirm('Alle gemerkten Bewegungen löschen?')) { lmSave([]); m.querySelector('.ftb-lmCount').textContent = '0'; } };
    m.querySelector('.ftb-hostIn').onchange = (e) => { safeSet('companion_ftbHost', e.target.value.trim()); if (ftb.on) { try { ftb.ws && ftb.ws.close(); } catch (er) { quietErr(er); } } };
    m.querySelector('.ftb-toggle').onclick = () => { if (ftb.on) ftbStop(); else ftbStart(); m.querySelector('.ftb-toggle').textContent = ftb.on ? 'Brücke aus' : 'Brücke an'; };
    m.querySelector('.ftb-open').onclick = () => { if (!ftb.on) { ftbStart(); m.querySelector('.ftb-toggle').textContent = 'Brücke aus'; } window.open('https://faptap.net', '_blank', 'noopener'); };
  }
  m.style.display = 'flex';
  ftbViz.statAt = 0; ftbVizStart();
  m.querySelector('.ftb-nameIn').value = ftbName(); m.querySelector('.ftb-name').textContent = ftbName();
  m.querySelector('.ftb-hostIn').value = localStorage.getItem('companion_ftbHost') || '';
  m.querySelector('.ftb-lmCount').textContent = String(lmLoad().length);
  m.querySelector('.ftb-guide').open = localStorage.getItem('companion_ftbSeen') !== '1';
  ftbUiTick();
  m.querySelector('.ftb-toggle').textContent = ftb.on ? 'Brücke aus' : 'Brücke an';
  ftbSetStatus(ftb.status + (device1.isConnected() ? '' : ' · Gerät 1 ist noch nicht verbunden'));
}
// 5.17: Die Brücke startet nicht mehr beim App-Start (sonst alle paar Sekunden vergebliche Versuche, wenn FapTap gar nicht läuft),
// sondern erst, wenn du den FapTap-Bildschirm öffnest - dann wie zuletzt eingestellt.
// Damit Text und Gerät zusammenpassen: die Figur erfährt die Untergrenze vorab
function tempoFloorHint() {
  if (!tempoFloorActive()) return '';
  return `\n\nTIL HAT GERADE AUSDRÜCKLICH SCHNELLER/HÄRTER VERLANGT: Das Gerät läuft schon bei etwa ${tempoFloor.bpm} Hüben pro Minute mit ${tempoFloor.len} Einheiten Hublänge. Geh in deinen Werten NICHT darunter - nur gleich oder höher, bis er etwas anderes sagt. Sagst du „schneller" oder „härter", muss der Wert auch wirklich steigen.`;
}
function tempoFloorReq(req) {
  if (!req || req.muster || !tempoFloorActive()) return req;
  const tex = req.texture || 'smooth';
  if (tex === 'hold' || tex === 'tremor' || tex === 'stop' || !Number.isFinite(req.low) || !Number.isFinite(req.high)) return req;
  const minBpm = Math.round(tempoFloor.bpm * 0.92), minLen = Math.round(tempoFloor.len * 0.85);
  let { low, high } = req, bpm = req.bpm || 0, changed = false;
  if (bpm < minBpm) { bpm = minBpm; changed = true; }
  if (high - low < minLen) {
    const mid = (low + high) / 2, half = minLen / 2;
    low = Math.round(Math.max(0, Math.min(999 - minLen, mid - half))); high = Math.round(low + minLen); changed = true;
  }
  if (!changed) return req;
  if (Date.now() - tempoFloor.logAt > 8000) {
    tempoFloor.logAt = Date.now();
    try { logEvent('msg', { role: 'system', text: `Tempo-Boden (dein Wunsch gilt noch ${Math.round((tempoFloor.until - Date.now()) / 1000)} s): ${req.low}-${req.high}@${req.bpm || 0} → ${low}-${high}@${bpm}` }); } catch (e) { quietErr(e); }
  }
  return Object.assign({}, req, { low, high, bpm });
}
[device1].forEach((dev) => {   // nur Gerät 1 - die Wünsche gelten dort
  const sm = dev.setMotion, rs = dev.runSequence;
  dev.setMotion = function (req) {
    if (req && req.texture !== 'stop' && typeof ftb !== 'undefined' && Date.now() - ftb.lastAt < 3000) return;   // 4.44: FapTap steuert gerade
    if (req && req.texture === 'stop') tempoFloorClear();
    return sm.call(this, tempoFloorReq(req));
  };
  dev.runSequence = function (steps) {
    if (Date.now() - ftb.lastAt < 3000 && !ftb.held && !(steps && steps[0] && steps[0].type === 'stop')) return;   // 5.40: wie bei setMotion - FapTap steuert gerade
    if (Array.isArray(steps) && tempoFloorActive()) {
      steps = steps.map(st => (st && st.type === 'osc') ? Object.assign({}, st, (({ low, high, bpm }) => ({ low, high, bpm }))(tempoFloorReq({ low: st.low, high: st.high, bpm: st.bpm, texture: st.texture || 'smooth' }))) : st);
    }
    return rs.apply(this, arguments.length > 1 ? [steps].concat([].slice.call(arguments, 1)) : [steps]);
  };
});

// 5.40: Stopp hält wirklich alles an - auch Vibrator (Edge/Welle), FapTap und die Spiele ohne Gespräch
function stopEverythingElse() {
  try { if (Date.now() - ftb.lastAt < 3000) ftb.held = true; } catch (e) { quietErr(e); }
  try { edge.override = null; if (edgeConnected()) edgeSend(0, 0, true); } catch (e) { quietErr(e); }
  try { if (owState.on) owStop('Stopp'); } catch (e) { quietErr(e); }
  try { if (wr.on) wrStop(); } catch (e) { quietErr(e); }
  try { if (br.on) brStop(); } catch (e) { quietErr(e); }
  try { sigShowStop(); } catch (e) { quietErr(e); }
}
els.stopBtn.onclick = () => {
  stopEverythingElse();
  try { clearTimeout(edgeReleaseTimer); inDanger = false; } catch (e) { quietErr(e); }
  if (game.running) endGame('Stopp');
  // In der Geschichte sauber über die Geschichte stoppen - sonst brachen die
  // abgewürgten Audio-Anfragen sie mittendrin ab, ohne dass sie richtig endete.
  if (typeof currentMode !== 'undefined' && currentMode === 'story' && (story.playing || story.paused)) {
    stopStory();
    setStoryStatus('Gestoppt. "Abspielen" beginnt von vorn.');
    device1.setMotion({ texture: 'stop' });
    device2.setMotion({ texture: 'stop' });
    return;
  }
  // Stopp beendet auch den Selbstlauf - vorher erzeugte er nach dem Stopp
  // einfach die nächste Fortsetzung.
  if (typeof autoPlaying !== 'undefined' && autoPlaying) { autoPlaying = false; setAutoStatus(false); }
  try { guided.userStopped = true; hsp.userStopped = true; } catch (e) { quietErr(e); }
  chainEpoch += 1;
  if (typeof abortAllRequests === 'function') abortAllRequests();
  playbackGeneration += 1;
  clearCueTimers();
  device1.setMotion({ texture: 'stop' });
  device2.setMotion({ texture: 'stop' });
  stopFillers(true);
  setAmbience(null);
  music.suspended = true;   // bis zur nächsten Antwort bzw. Geschichte
  setMusic(null);
  speechSynthesis.cancel();
  if (currentElevenAudio) {
    currentElevenAudio.pause();
    if (currentElevenResolve) { currentElevenResolve(); currentElevenResolve = null; }
  }
  addMsg('system', 'Gestoppt.');
};

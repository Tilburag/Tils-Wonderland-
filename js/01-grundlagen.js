// ---------- Ladeschutz (4.78) ----------
// Die App besteht aus mehreren Dateien. Zwischen zwei Dateien darf der Browser schon
// zeitversetzte Aufgaben ausführen - früher, als alles ein Skript war, ging das nicht.
// Damit nichts zu früh läuft (z. B. ein setTimeout(…, 0), das Teile aus einer späteren
// Datei braucht), werden solche Aufgaben bis zum Ende des Ladens zurückgehalten.
// js/19-start.js gibt sie frei.
window.__appLoading = true;
window.__appHeld = [];
{
  const st = window.setTimeout, si = window.setInterval, raf = window.requestAnimationFrame;
  const hold = fn => function () { const a = arguments, self = this; if (window.__appLoading) window.__appHeld.push(() => fn.apply(self, a)); else return fn.apply(self, a); };
  window.setTimeout = function (fn, ms, ...rest) { return typeof fn === 'function' ? st.call(window, hold(fn), ms, ...rest) : st.call(window, fn, ms, ...rest); };
  if (raf) window.requestAnimationFrame = function (fn) { return raf.call(window, hold(fn)); };
  // Wiederkehrende Aufgaben setzen während des Ladens einfach aus
  window.setInterval = function (fn, ms, ...rest) { return typeof fn === 'function' ? si.call(window, function () { if (!window.__appLoading) return fn.apply(this, arguments); }, ms, ...rest) : si.call(window, fn, ms, ...rest); };
  window.__appRelease = () => { window.setTimeout = st; window.setInterval = si; if (raf) window.requestAnimationFrame = raf; window.__appLoading = false; const q = window.__appHeld.splice(0); q.forEach(f => { try { f(); } catch (e) { console.error(e); } }); };
}

// ---------- Leise Fehler (4.79) ----------
// Viele Stellen fangen Fehler ab, damit die App weiterläuft („catch (e) { quietErr(e); }“). Früher verschwanden
// sie dabei spurlos. Jetzt merkt sich quietErr jede Fundstelle einmal (mit Anzahl), damit sie im
// Werkstattbuch und im „Bericht für Claude“ auftaucht. Kein Gesprächstext, nur Fehlermeldung und Ort.
const QE_KEY = 'companion_quietErrors';
const qe = { map: null, saveT: 0, sec: 0, inSec: 0, dropped: 0 };
// Erwartbare, harmlose Fälle: abgebrochenes Abspielen, gesperrtes Autoplay, leere oder kaputte Speicherwerte
const QE_BENIGN = /play\(\) request|interrupted by a (call to pause|new load)|user aborted|aborted by the user|The operation was aborted|Unexpected (end|token)|is not valid JSON|JSON\.parse|in JSON at position|NotAllowedError|AbortError|ResizeObserver loop/i;
function qeLoad() { if (!qe.map) { try { qe.map = new Map(JSON.parse(localStorage.getItem(QE_KEY) || '[]')); } catch (x) { qe.map = new Map(); } } return qe.map; }
function qeSite(stack, skip) {
  const lines = String(stack || '').split('\n').filter(l => /\/js\/[\w-]+\.js:\d+/.test(l) && !/quietErr|qeSite/.test(l));
  const m = (lines[skip || 0] || '').match(/\/js\/([\w-]+\.js):(\d+)/);
  if (m) return m[1] + ':' + m[2];
  // sonst: erste Stelle außerhalb von quietErr (z. B. index.html oder eingefügter Code)
  const o = String(stack || '').split('\n').find(l => /:\d+:\d+\)?$/.test(l.trim()) && !/quietErr|qeSite/.test(l));
  const k = o && o.trim().match(/([^\/\s(]+):(\d+):\d+\)?$/);
  return k ? k[1] + ':' + k[2] : '';
}
function quietErr(e) {
  try {
    const now = Date.now(), s = now / 1000 | 0;
    if (s !== qe.sec) { qe.sec = s; qe.inSec = 0; }
    if (++qe.inSec > 60) { qe.dropped++; return; }          // Schutz: ein Fehler in einer schnellen Schleife bremst nichts aus
    const name = (e && e.name) || typeof e, msg = String((e && e.message) || e || '?').slice(0, 160);
    if (QE_BENIGN.test(name + ' ' + msg)) return;
    const thrown = qeSite(e && e.stack, 0), caught = qeSite(new Error().stack, 0);
    const key = msg + '@' + (thrown || caught);
    const M = qeLoad(), it = M.get(key);
    if (it) { it.n++; it.last = now; }
    else {
      M.set(key, { msg, name, thrown, caught, n: 1, first: now, last: now, v: typeof APP_VERSION === 'string' ? APP_VERSION : '' });
      if (M.size > 80) { const old = [...M.entries()].sort((a, b) => a[1].last - b[1].last)[0]; M.delete(old[0]); }
    }
    if (!qe.saveT) qe.saveT = setTimeout(() => { qe.saveT = 0; try { localStorage.setItem(QE_KEY, JSON.stringify([...qeLoad()])); } catch (x) {} }, 3000);
  } catch (x) {}
}
function quietErrList() { return [...qeLoad().values()].sort((a, b) => b.last - a.last); }
function quietErrClear() { qe.map = new Map(); try { localStorage.removeItem(QE_KEY); } catch (x) {} }
// Auch Fehler, die niemand abfängt, landen hier
window.addEventListener('error', ev => { if (ev && ev.error) quietErr(ev.error); else if (ev && ev.message) quietErr({ name: 'Fehler', message: ev.message, stack: (ev.filename || '') + ':' + (ev.lineno || '') }); });
window.addEventListener('unhandledrejection', ev => quietErr(ev && ev.reason));

// ---------- Früh gebraucht: Abfragen, die schon beim Start laufen ----------
// „var“ aus späteren Dateien vorab anmelden: früher (ein Skript) war so eine Variable vor ihrer
// Zeile schon da (leer) - ohne diese Zeile gäbe es beim Start einen Fehler (z. B. mit „Sie entscheidet“ an).
// tests/pruefen.js prüft, dass hier alle stehen.
var herCall;
// (stand vorher in 04-geraet-ki-musik-puls.js)
function herCallHardNo() { return localStorage.getItem('companion_herCallHardNo') === 'true'; }
// (stand vorher in 13-spiele.js)
function dlRunning() { try { return !!(game.running && game.type === 'deadline'); } catch (e) { return false; } }
// (stand vorher in 10-buehne-navigation.js)
function statRow(label, val, color) { return `<div class="stat"><span>${label}</span><span class="stat-bar"><i style="width:${Math.max(4, Math.min(100, val))}%; background:${color};"></i></span></div>`; }
// (stand vorher in 04-geraet-ki-musik-puls.js)
function herCallEnabled() { if (dlRunning()) return false; return localStorage.getItem('companion_herCall') === 'true'; }
// (stand vorher in 10-buehne-navigation.js)
function traitScore(v, words) {
  const txt = (v.traits || []).map(id => (typeof TRAIT_TEXT !== 'undefined' && TRAIT_TEXT[id]) || id).join(' ').toLowerCase() + ' ' + String(v.notes || '').toLowerCase().slice(0, 600);
  const n = words.filter(w => txt.includes(w)).length;
  return Math.min(100, 18 + n * 18);
}
// (stand vorher in 10-buehne-navigation.js)
function figureStats(figure) {
  const v = latestVersion(figure);
  const st = discStore();
  const m = id => st[id] && st[id].n ? st[id].sum / st[id].n : null;
  const parts = [[m('fig_' + figure.id), 1], [v.elevenVoice ? m('voice_' + v.elevenVoice) : null, 0.7]].filter(x => x[0] != null);
  const pref = parts.length ? parts.reduce((a, [x, w]) => a + x * w, 0) / parts.reduce((a, [, w]) => a + w, 0) : null;
  return {
    dom: traitScore(v, ['führ', 'fuehrt', 'dominant', 'streng', 'selbstbewusst', 'fordernd', 'befiehl', 'herrin', 'bestimmt']),
    soft: traitScore(v, ['zärtlich', 'zaertlich', 'warm', 'sanft', 'leise', 'liebevoll', 'flüster', 'zugewandt']),
    pref,
  };
}
// (stand vorher in 04-geraet-ki-musik-puls.js)
function herCallActive() { return herCallEnabled() && !!(herCall && herCall.on); }
// (stand vorher in 04-geraet-ki-musik-puls.js)
function edgeGoal() {
  if (herCallActive()) return herCall.goal;
  const n = parseInt(localStorage.getItem('companion_edgeGoal') || '3', 10);
  return Number.isFinite(n) ? Math.max(1, Math.min(5, n)) : 3;
}
// (stand vorher in 08-gedaechtnis-geschichte.js)
function modelIsPrivate(id) {
  const m = (typeof veniceModelCache !== 'undefined' ? veniceModelCache : []).find(x => x.id === id);
  const p = m && m.model_spec && m.model_spec.privacy;
  if (p) return p === 'private';
  return !/claude|gpt|openai|gemini|grok|kimi|minimax/i.test(id);
}
// (stand vorher in 04-geraet-ki-musik-puls.js)
function arousalEnabled() { return localStorage.getItem('companion_arousal') === 'true'; }
// (stand vorher in 08-gedaechtnis-geschichte.js)
function visionCandidates() {
  const cache = typeof veniceModelCache !== 'undefined' ? veniceModelCache : [];
  const seen = cache.filter(m => ((m.model_spec || {}).capabilities || {}).supportsVision && modelIsPrivate(m.id)).map(m => m.id);
  const closed = /claude|gpt|openai|gemini|grok/i;
  const out = [];
  const add = id => { if (id && !out.includes(id)) out.push(id); };
  const own = taskModelName('vision');
  if (own && modelIsPrivate(own)) add(own);
  visionRanked().forEach(([id]) => { if ((!seen.length && modelIsPrivate(id)) || seen.includes(id)) add(id); });
  seen.filter(id => !closed.test(id)).forEach(add);
  return out;
}
// (stand vorher in 04-geraet-ki-musik-puls.js)
function musicFollowsIntensity() { return localStorage.getItem('companion_musicFollow') === 'true'; }
// (stand vorher in 11-huelle.js)
function ringOn() { return localStorage.getItem('companion_incomingCalls') !== '0'; }
// (stand vorher in 08-gedaechtnis-geschichte.js)
function visionRanked() {
  return [
    ['glm-5-3-flash-uncensored', 'unzensiert, sieht Bilder - erste Wahl'],
    ['venice-uncensored-role-play', 'unzensiert, sieht Bilder'],
    ['venice-uncensored-1-2', 'unzensiert, sieht Bilder'],
    ['qwen-3-6-plus', 'unzensiert, sieht Bilder, denkt vor (langsamer)'],
    ['qwen3-vl-235b-a22b', 'Bildspezialist, lehnt Akt evtl. ab'],
    ['mistral-small-3-2-24b-instruct', 'sieht Bilder, lehnt Akt evtl. ab'],
    ['google-gemma-4-31b-it', 'sieht Bilder, lehnt Akt evtl. ab'],
    ['google-gemma-3-27b-it', 'sieht Bilder, lehnt Akt evtl. ab'],
  ];
}
// (stand vorher in 03-sprache-eingabe.js)
function bodySenseWhen() { return localStorage.getItem('companion_bodySenseWhen') || 'headphones'; }
// (stand vorher in 04-geraet-ki-musik-puls.js)
function musicStyleSetting() { return localStorage.getItem('companion_musicStyle') || 'lounge'; }
// (stand vorher in 04-geraet-ki-musik-puls.js)
function musicEnabled() { return localStorage.getItem('companion_music') === 'true'; }
// (stand vorher in 03-sprache-eingabe.js)
function speechMicMode() { return localStorage.getItem('companion_speechMic') === 'scribe' ? 'scribe' : 'system'; }
// (stand vorher in 10-buehne-navigation.js)
function conductorMax() { return Math.max(1, Math.min(4, parseInt(localStorage.getItem('companion_conductorMax') || '3', 10) || 3)); }
// (stand vorher in 02-schluessel-sicherung-verbindung.js)
function safeSet(storageKey, value) {
  try {
    localStorage.setItem(storageKey, value);
    return true;
  } catch (err) {
    // 5.59: Erst selbst Platz schaffen und noch einmal versuchen. Ist es nur Beiwerk (Statistik, Merker), geht es ohne weiter -
    // vorher brach daran eine ganze Antwort ab, oder eine Figur kam nicht in die Besetzung.
    try { if (typeof storageRescue === 'function' && storageRescue(storageKey)) { localStorage.setItem(storageKey, value); return true; } } catch (e) { quietErr(e); }
    if (/phrases|recent|liveLearn|spend|[Ss]een|Last$|Stats?$|Day$/.test(storageKey)) { quietErr(err); return false; }
    throw new Error(`Speicher voll beim Schreiben von "${storageKey}" `
      + `(${(localStorageBytes() / 1024).toFixed(0)} KB belegt). `
      + `Meist liegt es an Bildern im Figurenarchiv.`);
  }
}
// (stand vorher in 04-geraet-ki-musik-puls.js)
function spatialEnabled() { return localStorage.getItem('companion_spatial') === 'true'; }
// (stand vorher in 03-sprache-eingabe.js)
function speechGapMs() {
  const v = parseInt(localStorage.getItem('companion_speechGap') || '1300', 10);
  return Number.isFinite(v) ? Math.max(500, Math.min(3000, v)) : 1300;
}
// (stand vorher in 07-ensemble-hoerspiel.js)
function bgAudioWanted() { return localStorage.getItem('companion_bgAudio') !== '0'; }
// (stand vorher in 10-buehne-navigation.js)
function conductorOn() { return localStorage.getItem('companion_conductor') === '1'; }
// (stand vorher in 08-gedaechtnis-geschichte.js)
function twistSetting() { return localStorage.getItem('companion_twists') || 'mittel'; }
// (stand vorher in 04-geraet-ki-musik-puls.js)
function voiceAccentsOn() { return localStorage.getItem('companion_voiceAccents') !== '0'; }
// (stand vorher in 04-geraet-ki-musik-puls.js)
function sfxEnabled() { return localStorage.getItem('companion_sfx') === 'true'; }

// ---------- ElevenLabs: gleichzeitige Anfragen begrenzen ----------
// Das Abo erlaubt nur 3 Anfragen gleichzeitig. Mit Sprache, Vorab-Laden,
// Füll-Lauten, Atemlauten, Geräuschen, Kulisse und Musik kamen mehr zusammen,
// und ElevenLabs antwortete mit 429 - die App fiel dann auf die Android-Stimme
// zurück. Jetzt warten Anfragen auf einen freien Platz; Sprache hat Vorrang,
// Hintergrund (Musik, Geräusche, Kulisse) nutzt nie den letzten freien Platz.
// Kommt trotzdem ein 429, wird kurz gewartet und wiederholt.
(() => {
  const origFetch = window.fetch.bind(window);
  const q = { active: 0, max: 3, waiting: [] };
  const pump = () => {
    q.waiting.sort((a, b) => b.prio - a.prio);
    for (let i = 0; i < q.waiting.length; i++) {
      const w = q.waiting[i];
      const limit = w.prio > 0 ? q.max : q.max - 1;
      if (q.active < limit) { q.waiting.splice(i, 1); i--; q.active++; w.go(); }
    }
  };
  window.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (!url.startsWith('https://api.elevenlabs.io/') || /\/v1\/(voices|models|user)/.test(url)) return origFetch(input, init);
    const prio = /text-to-speech/.test(url) ? 1 : 0;
    await new Promise(go => { q.waiting.push({ prio, go }); pump(); });
    // Den Platz erst freigeben, wenn die Antwort KOMPLETT gelesen ist. Vorher
    // wurde er schon beim Eintreffen der Kopfzeilen frei - bei gestreamten
    // Stimmen lief die Anfrage bei ElevenLabs aber noch weiter, und es gab
    // "429: Too many concurrent requests" samt Wechsel zur Android-Stimme.
    let released = false;
    const guard = setTimeout(() => release(), 120000);   // Sicherheitsnetz
    function release() { if (released) return; released = true; clearTimeout(guard); q.active--; pump(); }
    try {
      let res;
      for (let attempt = 0; ; attempt++) {
        res = await origFetch(input, init);
        if (res.status === 429 && attempt < 6) { await new Promise(r => setTimeout(r, 600 * (attempt + 1))); continue; }
        break;
      }
      if (!res.body) { release(); return res; }
      const reader = res.body.getReader();
      const stream = new ReadableStream({
        async pull(c) {
          try {
            const { done, value } = await reader.read();
            if (done) { c.close(); release(); } else c.enqueue(value);
          } catch (e) { release(); c.error(e); }
        },
        cancel(reason) { release(); try { reader.cancel(reason); } catch (e) { quietErr(e); } },
      });
      return new Response(stream, { status: res.status, statusText: res.statusText, headers: res.headers });
    } catch (e) { release(); throw e; }
  };
})();

// ---------- Standard-Einstellungen ----------
// Tils eingestellte Werte als Ausgangspunkt für einen neuen Browser. Gesetzt
// wird nur, was dort noch fehlt - vorhandene Einstellungen bleiben unberührt.
// Bewusst NUR technische Werte: keine Schlüssel, keine Figuren, keine
// Gedächtnisse, keine Texte - die Datei liegt in einem öffentlichen
// Repository. Alles Persönliche kommt über die verschlüsselte Sicherung.
const APP_DEFAULTS = {
  "companion_sfx": "true",
  "companion_llmProvider": "venice",
  "companion_readyCheck": "true",
  "companion_taskModel_motion": "deepseek-v4-1-flash-1017",
  "companion_fillers": "true",
  "companion_model_venice": "glm-5-3-flash-uncensored",
  "companion_ttsSource": "elevenlabs",
  "companion_edging": "true",
  "companion_arousal": "true",
  "companion_deviceAware": "true",
  "companion_d2_maxPos": "950",
  "companion_d2_minPos": "50",
  "companion_localSpeechOnly": "false",
  "companion_storyCastMode": "bestehend",
  "companion_callMode": "lautsprecher",
  "companion_d1_pat_pulse": "true",
  "companion_music": "true",
  "companion_elevenModel": "v4turbo",
  "companion_d1_minPos": "150",
  "companion_d1_maxPos": "860",
  "companion_ambVol": "54",
  "companion_spatial": "true",
  "companion_d2_pat_pulse": "true",
  "companion_veniceOwnPromptOnly": "true",
  "companion_pace_live": "zuegig",
  "companion_d1_fastGap": "45",
  "companion_pace_story": "langsam",
  "companion_breath": "true",
  "companion_portraitStyle": "frei",
  "companion_replyLength": "mittel",
  "companion_videoModel": "wan-2-7-enhanced-image-to-video",
  "companion_d1_speedCap": "1",
  "companion_padImages": "true",
  "companion_edgeGoal": "1",
  "companion_storyPlay": "figur",
  "companion_d2_fastGap": "70",
  "companion_fantasyImageModel": "z-image-turbo",
  "companion_taskThinks_motion": "false",
  "companion_ambience": "true",
  "companion_speechGap": "1300",
  "companion_rate": "1",
  "companion_audioCache": "false",
  "companion_taskModel_chat": "glm-5-3-flash-uncensored",
  "companion_voice": "Deutsch Deutschland",
  "companion_d2_speedCap": "1",
  "companion_temperature": "0.8",
  "companion_storyImages": "true",
  "companion_taskThinks_draft": "false",
  "companion_vibrate": "true",
  "companion_mode": "story",
  "companion_smoothMotion": "true",
  "companion_taskModel_draft": "glm-5-3-flash-uncensored",
  "companion_micSense": "false",
  "companion_imageModel": "lustify-v8",
  "companion_emotionalVoice": "false",
  "companion_motionMode": "einzel",
  "companion_pitch": "1.1",
  "companion_voiceNarrator": "Deutsch Deutschland",
  "companion_pitchNarrator": "0.9",
  "companion_rateNarrator": "0.9"
};
try {
  Object.entries(APP_DEFAULTS).forEach(([k, v]) => { if (localStorage.getItem(k) === null) localStorage.setItem(k, v); });
} catch (e) { quietErr(e); }
// 3.92: Venice hat gemma-4-uncensored abgeschaltet (1.12.2026) und schaltet deepseek-v4-1-flash am 23.12.2026 ab.
// Einmalig auf die Nachfolger umstellen - nur, wo noch eins der alten Modelle steht.
try {
  if (localStorage.getItem('companion_modelMigr392') !== '1') {
    const swap = { 'gemma-4-uncensored': 'glm-5-3-flash-uncensored', 'deepseek-v4-1-flash': 'deepseek-v4-1-flash-1017' };
    ['companion_model_venice', 'companion_taskModel_chat', 'companion_taskModel_draft', 'companion_taskModel_motion', 'companion_taskModel_vision'].forEach(k => {
      const v = (localStorage.getItem(k) || '').trim();
      if (swap[v]) localStorage.setItem(k, swap[v]);
    });
    // Emotionale Figuren: v4 statt v3 (nur wenn v4 Turbo gewählt ist, das passt die Kette selbst an)
    localStorage.setItem('companion_modelMigr392', '1');
  }
} catch (e) { quietErr(e); }
// ============================================================================
//  HIER DEINE ZUGANGSDATEN EINTRAGEN - einmal, dann nie wieder
// ----------------------------------------------------------------------------
//  Trag die Schlüssel zwischen die Anführungszeichen. Leere Felder werden
//  ignoriert, dann gilt weiterhin, was du in der App eingetragen hast. Was hier
//  steht, wird beim Öffnen automatisch übernommen, wenn das Feld in der App
//  noch leer ist.
//
//  ACHTUNG: Diese Datei liegt in einem öffentlichen GitHub-Repository. Ein hier
//  eingetragener Schlüssel ist für jeden lesbar und bleibt in der
//  Versionsgeschichte, auch wenn er später gelöscht wird. In der hochgeladenen
//  Fassung hier NIE etwas eintragen - Schlüssel nur in der App eingeben.
// ============================================================================
const PRESET_KEYS = {
  venice:     '',
  elevenlabs: '',
};

// Only fills a field that is still empty, so anything entered in the app keeps
// precedence and a key typed on the phone is never silently overwritten.
function applyPresetKey(storageKey, presetValue) {
  const preset = (presetValue || '').trim();
  if (!preset) return;
  const existing = (localStorage.getItem(storageKey) || '').trim();
  if (!existing) localStorage.setItem(storageKey, preset);
}
applyPresetKey('companion_apiKey_venice', PRESET_KEYS.venice);
applyPresetKey('companion_elevenKey', PRESET_KEYS.elevenlabs);

// ---------- Persistent settings ----------
const els = {
  llmProvider: document.getElementById('llmProvider'),
  apiKeyVenice: document.getElementById('apiKeyVenice'),
  modelVenice: document.getElementById('modelVenice'),
  taskModels: document.getElementById('taskModels'),
  loadVeniceModelsBtn: document.getElementById('loadVeniceModelsBtn'),
  veniceModelSelect: document.getElementById('veniceModelSelect'),
  imageModel: document.getElementById('imageModel'),
  portraitStyle: document.getElementById('portraitStyle'),
  videoModel: document.getElementById('videoModel'),
  videoModelSelect: document.getElementById('videoModelSelect'),
  loadVideoModelsBtn: document.getElementById('loadVideoModelsBtn'),
  sharedProfile: document.getElementById('sharedProfile'),
  rememberBtn: document.getElementById('rememberBtn'),
  sceneImageBtn: document.getElementById('sceneImageBtn'),
  photoBtn: document.getElementById('photoBtn'),
  photoInput: document.getElementById('photoInput'),
  loadImageModelsBtn: document.getElementById('loadImageModelsBtn'),
  imageModelSelect: document.getElementById('imageModelSelect'),
  fantasyImageModel: document.getElementById('fantasyImageModel'),
  venicePanel: document.getElementById('venicePanel'),
  bleStatus: document.getElementById('bleStatus'),
  micStatus: document.getElementById('micStatus'),
  motionStatus: document.getElementById('motionStatus'),
  transcript: document.getElementById('transcript'),
  talkBtn: document.getElementById('talkBtn'),
  autoBtn: document.getElementById('autoBtn'),
  textInput: document.getElementById('textInput'),
  gameSelect: document.getElementById('gameSelect'),
  gameOptChallenge: document.getElementById('gameOptChallenge'),
  gameOptDuel: document.getElementById('gameOptDuel'),
  gameOptAdventure: document.getElementById('gameOptAdventure'),
  gameOptTournament: document.getElementById('gameOptTournament'),
  gameOptDiscover: document.getElementById('gameOptDiscover'),
  discDyn: document.getElementById('discDyn'), discLoc: document.getElementById('discLoc'),
  discTempo: document.getElementById('discTempo'), discFetish: document.getElementById('discFetish'),
  discFig: document.getElementById('discFig'), discVoice: document.getElementById('discVoice'),
  discAdaptive: document.getElementById('discAdaptive'),
  discConfirm: document.getElementById('discConfirm'),
  discBlock: document.getElementById('discBlock'), discReps: document.getElementById('discReps'),
  discInfo: document.getElementById('discInfo'),
  gameTurnT: document.getElementById('gameTurnT'),
  gameTourInfo: document.getElementById('gameTourInfo'),
  gameDuration: document.getElementById('gameDuration'),
  gameDifficulty: document.getElementById('gameDifficulty'),
  gameRounds: document.getElementById('gameRounds'),
  gameTurn: document.getElementById('gameTurn'),
  gameRecordInfo: document.getElementById('gameRecordInfo'),
  gameDuelInfo: document.getElementById('gameDuelInfo'),
  gameHud: document.getElementById('gameHud'),
  gameStatus: document.getElementById('gameStatus'),
  gameButtons: document.getElementById('gameButtons'),
  figureImport: document.getElementById('figureImport'),
  pasteFigureBtn: document.getElementById('pasteFigureBtn'),
  importFigureBtn: document.getElementById('importFigureBtn'),
  importFigureInfo: document.getElementById('importFigureInfo'),
  storyPasteBtn: document.getElementById('storyPasteBtn'),
  padBtn: document.getElementById('padBtn'),
  padOverlay: document.getElementById('padOverlay'),
  padArea: document.getElementById('padArea'),
  padDot: document.getElementById('padDot'),
  padInfo: document.getElementById('padInfo'),
  padClose: document.getElementById('padClose'),
  padStop: document.getElementById('padStop'),
  padEdge: document.getElementById('padEdge'),
  readyRow: document.getElementById('readyRow'),
  arousalRow: document.getElementById('arousalRow'),
  arousalSlider: document.getElementById('arousalSlider'),
  arousalVal: document.getElementById('arousalVal'),
  comeBtn: document.getElementById('comeBtn'),
  hrVal: document.getElementById('hrVal'),
  hrConnectBtn: document.getElementById('hrConnectBtn'),
  dashOverlay: document.getElementById('dashOverlay'),
  dashBody: document.getElementById('dashBody'),
  dashClose: document.getElementById('dashClose'),
  dashOpenBtn: document.getElementById('dashOpenBtn'),
  dashOpenLink: document.getElementById('dashOpenLink'),
  hrInfo: document.getElementById('hrInfo'),
  hrFigures: document.getElementById('hrFigures'),
  hrEdge: document.getElementById('hrEdge'),
  edgeBtn: document.getElementById('edgeBtn'),
  liveArousal: document.getElementById('liveArousal'),
  liveAmbience: document.getElementById('liveAmbience'),
  liveSfx: document.getElementById('liveSfx'),
  liveSpatial: document.getElementById('liveSpatial'),
  liveMusic: document.getElementById('liveMusic'),
  musicVol: document.getElementById('musicVol'),
  musicStyle: document.getElementById('musicStyle'),
  liveMusicFollow: document.getElementById('liveMusicFollow'),
  musicNow: document.getElementById('musicNow'),
  musicRedo: document.getElementById('musicRedo'),
  padImages: document.getElementById('padImages'),
  padAutoImage: document.getElementById('padAutoImage'),
  padImgA: document.getElementById('padImgA'),
  padImgB: document.getElementById('padImgB'),
  padImgCtl: document.getElementById('padImgCtl'),
  padImgBright: document.getElementById('padImgBright'),
  padImgFit: document.getElementById('padImgFit'),
  ambVol: document.getElementById('ambVol'),
  ambNow: document.getElementById('ambNow'),
  ambRedo: document.getElementById('ambRedo'),
  liveEdging: document.getElementById('liveEdging'),
  liveEdgeGoal: document.getElementById('liveEdgeGoal'),
  readyBtn: document.getElementById('readyBtn'),
  sendTextBtn: document.getElementById('sendTextBtn'),
  stopBtn: document.getElementById('stopBtn'),
  connectBtn: document.getElementById('connectBtn'),
  connectBtn2: document.getElementById('connectBtn2'),
  device1Desc: document.getElementById('device1Desc'),
  device2Desc: document.getElementById('device2Desc'),
  d1Ip: document.getElementById('d1Ip'),
  d2Ip: document.getElementById('d2Ip'),
  d1MinPos: document.getElementById('d1MinPos'), d1MinPosVal: document.getElementById('d1MinPosVal'),
  d1MaxPos: document.getElementById('d1MaxPos'), d1MaxPosVal: document.getElementById('d1MaxPosVal'),
  d1SpeedCap: document.getElementById('d1SpeedCap'), d1SpeedCapVal: document.getElementById('d1SpeedCapVal'),
  d1FastGap: document.getElementById('d1FastGap'), d1FastGapVal: document.getElementById('d1FastGapVal'),
  d1pat_pulse: document.getElementById('d1pat_pulse'),
  d2MinPos: document.getElementById('d2MinPos'), d2MinPosVal: document.getElementById('d2MinPosVal'),
  d2MaxPos: document.getElementById('d2MaxPos'), d2MaxPosVal: document.getElementById('d2MaxPosVal'),
  d2SpeedCap: document.getElementById('d2SpeedCap'), d2SpeedCapVal: document.getElementById('d2SpeedCapVal'),
  d2FastGap: document.getElementById('d2FastGap'), d2FastGapVal: document.getElementById('d2FastGapVal'),
  d2pat_pulse: document.getElementById('d2pat_pulse'),
  bleStatus2: document.getElementById('bleStatus2'),
  motionStatus2: document.getElementById('motionStatus2'),
  motionTrackFill2: document.getElementById('motionTrackFill2'),
  muteBtn: document.getElementById('muteBtn'),
  copyLogBtn: document.getElementById('copyLogBtn'),
  setupPanel: document.getElementById('setupPanel'),
  saveSettingsBtn: document.getElementById('saveSettingsBtn'),
  exportSettingsBtn: document.getElementById('exportSettingsBtn'),
  loadDefaultsBtn: document.getElementById('loadDefaultsBtn'),
  importSettingsBtn: document.getElementById('importSettingsBtn'),
  bkSettings: document.getElementById('bkSettings'),
  bkImages: document.getElementById('bkImages'),
  bkStories: document.getElementById('bkStories'),
  bkAudio: document.getElementById('bkAudio'),
  bkModels: document.getElementById('bkModels'),
  bkPass: document.getElementById('bkPass'),
  bkFile: document.getElementById('bkFile'),
  bkInfo: document.getElementById('bkInfo'),
  ttsSource: document.getElementById('ttsSource'),
  elevenPanel: document.getElementById('elevenPanel'),
  elevenKey: document.getElementById('elevenKey'),
  loadElevenVoicesBtn: document.getElementById('loadElevenVoicesBtn'),
  voiceNotesList: document.getElementById('voiceNotesList'),
  audioCacheEnabled: document.getElementById('audioCacheEnabled'),
  clearAudioCacheBtn: document.getElementById('clearAudioCacheBtn'),
  audioCacheInfo: document.getElementById('audioCacheInfo'),
  callMode: document.getElementById('callMode'),
  speechGap: document.getElementById('speechGap'),
  localSpeechOnly: document.getElementById('localSpeechOnly'),
  localSpeechInfo: document.getElementById('localSpeechInfo'),
  micSenseEnabled: document.getElementById('micSenseEnabled'),
  veniceOwnPromptOnly: document.getElementById('veniceOwnPromptOnly'),
  motionTrackFill: document.getElementById('motionTrackFill'),
  storyPanel: document.getElementById('storyPanel'),
  storyIdea: document.getElementById('storyIdea'),
  rollStoryIdeaBtn: document.getElementById('rollStoryIdeaBtn'),
  motionMode: document.getElementById('motionMode'),
  motionVocab: document.getElementById('motionVocab'),
  storyCastMode: document.getElementById('storyCastMode'),
  storyCastHint: document.getElementById('storyCastHint'),
  storyCast: document.getElementById('storyCast'),
  storyAddRow: document.getElementById('storyAddRow'),
  storyAddFigure: document.getElementById('storyAddFigure'),
  storyAddBtn: document.getElementById('storyAddBtn'),
  storyNarrator: document.getElementById('storyNarrator'),
  storyLength: document.getElementById('storyLength'),
  genStoryBtn: document.getElementById('genStoryBtn'),
  storyStatus: document.getElementById('storyStatus'),
  storyProgress: document.getElementById('storyProgress'),
  storyProgressBar: document.getElementById('storyProgressBar'),
  storyPrevBtn: document.getElementById('storyPrevBtn'),
  storyNextBtn: document.getElementById('storyNextBtn'),
  playStoryBtn: document.getElementById('playStoryBtn'),
  pauseStoryBtn: document.getElementById('pauseStoryBtn'),
  stopStoryBtn: document.getElementById('stopStoryBtn'),
  storyText: document.getElementById('storyText'),
  copyStoryBtn: document.getElementById('copyStoryBtn'),
  toLiveBtn: document.getElementById('toLiveBtn'),
  savedStorySelect: document.getElementById('savedStorySelect'),
  loadStoryBtn: document.getElementById('loadStoryBtn'),
  saveStoryBtn: document.getElementById('saveStoryBtn'),
  deleteStoryBtn: document.getElementById('deleteStoryBtn'),
  charList: document.getElementById('charList'),
  figuresPanel: document.getElementById('figuresPanel'),
  settingsPanel: document.getElementById('settingsPanel'),
  livePanel: document.getElementById('livePanel'),
  liveSetup: document.getElementById('liveSetup'),
  liveScene: document.getElementById('liveScene'),
  liveDeviceAware: document.getElementById('liveDeviceAware'),
  liveReadyCheck: document.getElementById('liveReadyCheck'),
  liveVoiceMotion: document.getElementById('liveVoiceMotion'),
  elevenModel: document.getElementById('elevenModel'),
  smoothMotion: document.getElementById('smoothMotion'),
  liveFillers: document.getElementById('liveFillers'),
  liveBreath: document.getElementById('liveBreath'),
  liveBeatBreath: document.getElementById('liveBeatBreath'),
  liveVibrate: document.getElementById('liveVibrate'),
  fillerPreview: document.getElementById('fillerPreview'),
  fillerPreviewList: document.getElementById('fillerPreviewList'),
  livePace: document.getElementById('livePace'),
  storyPace: document.getElementById('storyPace'),
  storyImages: document.getElementById('storyImages'),
  storyPlay: document.getElementById('storyPlay'),
  liveCast: document.getElementById('liveCast'),
  liveAddFigure: document.getElementById('liveAddFigure'),
  liveAddBtn: document.getElementById('liveAddBtn'),
  liveNarrator: document.getElementById('liveNarrator'),
  liveStartBtn: document.getElementById('liveStartBtn'),
  changelogPanel: document.getElementById('changelogPanel'),
  changelogList: document.getElementById('changelogList'),
  changelogNow: document.getElementById('changelogNow'),
  navChangelog: document.getElementById('navChangelog'),
  navVersionLine: document.getElementById('navVersionLine'),
  figureList: document.getElementById('figureList'),
  figureSort: document.getElementById('figureSort'),
  figureEditor: document.getElementById('figureEditor'),
  figFilterChars: document.getElementById('figFilterChars'),
  figFilterNarr: document.getElementById('figFilterNarr'),
  figFilterMe: document.getElementById('figFilterMe'),
  sharedProfileBox: document.getElementById('sharedProfileBox'),
  figureIdeaLabel: document.getElementById('figureIdeaLabel'),
  newFigureBtn: document.getElementById('newFigureBtn'),
  figureIdea: document.getElementById('figureIdea'),
  genFigureBtn: document.getElementById('genFigureBtn'),
  genFigureInfo: document.getElementById('genFigureInfo'),
  bottomBar: document.getElementById('bottomBar'),
  thinkingRow: document.getElementById('thinkingRow'),
  thinkingText: document.getElementById('thinkingText'),
  thinkingCancel: document.getElementById('thinkingCancel'),
  toastHost: document.getElementById('toastHost'),
  contextWarn: document.getElementById('contextWarn'),
  menuBtn: document.getElementById('menuBtn'),
  setupBtn: document.getElementById('setupBtn'),
  topbarWhere: document.getElementById('topbarWhere'),
  drawer: document.getElementById('drawer'),
  drawerScrim: document.getElementById('drawerScrim'),
  navNewChat: document.getElementById('navNewChat'),
  navStories: document.getElementById('navStories'),
  navFigures: document.getElementById('navFigures'),
  navStats: document.getElementById('navStats'),
  tabBar: document.getElementById('tabBar'),
  homePanel: document.getElementById('homePanel'),
  gamesPanel: document.getElementById('gamesPanel'),
  homeWhen: document.getElementById('homeWhen'), homeHello: document.getElementById('homeHello'), homeHr: document.getElementById('homeHr'),
  homeCast: document.getElementById('homeCast'), homeMusic: document.getElementById('homeMusic'),
  homeSceneTitle: document.getElementById('homeSceneTitle'), homeSceneText: document.getElementById('homeSceneText'),
  homeLiveBtn: document.getElementById('homeLiveBtn'), homeStoryBtn: document.getElementById('homeStoryBtn'),
  homeTiles: document.getElementById('homeTiles'), homeLast: document.getElementById('homeLast'), homeLastLabel: document.getElementById('homeLastLabel'),
  gamesTiles: document.getElementById('gamesTiles'),
  liveStage: document.getElementById('liveStage'),
  liveSetupChip: document.getElementById('liveSetupChip'), stageAva: document.getElementById('stageAva'), stageName: document.getElementById('stageName'), stageWave: document.getElementById('stageWave'),
  figCard: document.getElementById('figCard'),
  swipeView: document.getElementById('swipeView'), swStage: document.getElementById('swStage'), swCount: document.getElementById('swCount'),
  pitchView: document.getElementById('pitchView'), ptList: document.getElementById('ptList'),
  wellLimit: document.getElementById('wellLimit'), wellBreak: document.getElementById('wellBreak'), wellNight: document.getElementById('wellNight'),
  wellFree: document.getElementById('wellFree'), wellAfter: document.getElementById('wellAfter'), wellStatus: document.getElementById('wellStatus'), wellPending: document.getElementById('wellPending'),
  campfire: document.getElementById('campfire'), cfSetup: document.getElementById('cfSetup'), cfRun: document.getElementById('cfRun'),
  cfWho: document.getElementById('cfWho'), cfTopic: document.getElementById('cfTopic'), cfTopicCustom: document.getElementById('cfTopicCustom'),
  cfLength: document.getElementById('cfLength'), cfRead: document.getElementById('cfRead'), cfLog: document.getElementById('cfLog'),
  cfStatus: document.getElementById('cfStatus'), cfSummary: document.getElementById('cfSummary'), cfInput: document.getElementById('cfInput'),
  homeRecap: document.getElementById('homeRecap'), recapFigure: document.getElementById('recapFigure'),
  recapPlay: document.getElementById('recapPlay'), recapRead: document.getElementById('recapRead'), recapText: document.getElementById('recapText'),
  surpriseSheet: document.getElementById('surpriseSheet'), spDynamic: document.getElementById('spDynamic'), spTitle: document.getElementById('spTitle'),
  spCast: document.getElementById('spCast'), spScene: document.getElementById('spScene'), spNarr: document.getElementById('spNarr'),
  spGo: document.getElementById('spGo'), spAgain: document.getElementById('spAgain'), spClose: document.getElementById('spClose'),
  homeSurpriseBtn: document.getElementById('homeSurpriseBtn'),
  soundLib: document.getElementById('soundLib'), libTabs: document.getElementById('libTabs'), libSearch: document.getElementById('libSearch'),
  libSort: document.getElementById('libSort'), libList: document.getElementById('libList'), libSummary: document.getElementById('libSummary'),
  navSounds: document.getElementById('navSounds'),
  pinStatus: document.getElementById('pinStatus'), pinOld: document.getElementById('pinOld'),
  pinNew: document.getElementById('pinNew'), pinNew2: document.getElementById('pinNew2'),
  pinAuto: document.getElementById('pinAuto'), pinSetBtn: document.getElementById('pinSetBtn'), pinDelBtn: document.getElementById('pinDelBtn'),
  showTracks: document.getElementById('showTracks'),
  showStage: document.getElementById('showStage'),
  navSetup: document.getElementById('navSetup'),
  d1LimitMin: document.getElementById('d1LimitMin'),
  d1LimitMax: document.getElementById('d1LimitMax'),
  d2LimitMin: document.getElementById('d2LimitMin'),
  d2LimitMax: document.getElementById('d2LimitMax'),
};

// Fehlt ein Element im HTML, wurde bisher beim ersten Zugriff darauf das
// ganze Skript abgebrochen - und alles, was danach eingerichtet wird, lief nie
// (in 1.0: der Knopf "Als Live-Gespräch fortsetzen" fehlte, dadurch reagierte
// "Abspielen" nicht mehr). Jetzt springt ein unsichtbarer Platzhalter ein, und
// das Protokoll nennt das fehlende Element.
const missingElements = [];
Object.keys(els).forEach(key => {
  if (!els[key]) {
    missingElements.push(key);
    const stand = document.createElement('div');
    stand.style.display = 'none';
    els[key] = stand;
  }
});
setTimeout(() => {
  if (missingElements.length) logEvent('msg', { role: 'system', text: 'Interner Fehler - im Seitenaufbau fehlen: ' + missingElements.join(', ') });
}, 0);
// Filled-in starting points so the app is usable before writing anything. The
// device text is deliberately written in the same units the motion step works
// in (positions 0-999, strokes per minute): stated that way it needs no
// translation, which is where most of the inconsistency used to come from.
const DEFAULT_DEVICE1_DESC = `Ein Stroker mit beweglicher Hülse, der meinen Penis umschließt und sich auf einer geraden Strecke auf und ab bewegt. Position 0 ist das untere Ende, 999 das obere.

Zuständig ausschließlich für Bewegung am Penis. Beschreibt der Text etwas anderes - eine Hand woanders, einen Kuss, einen Blick - bleiben die Werte unverändert.

Was gut funktioniert:
- Lange Hübe über 80-900 wirken ruhig und bauen auf.
- Kurze Hübe im oberen Drittel (700-900) sind deutlich intensiver und sollten nicht minutenlang durchgehalten werden.
- Unterhalb von 150 passiert wenig; das eignet sich als Ruhelage oder Ausgangspunkt.

Tempo: 20-40 zum Einstieg, 50-80 im Aufbau, 90-120 in intensiven Momenten. Über 130 wird es unruhig statt intensiver.

Ein Wechsel zwischen langem langsamem und kurzem schnellem Hub wirkt stärker als dauerhaft hohes Tempo. Stoßende Bewegung passt zu einzelnen Momenten mit Nachdruck, nicht als Dauerzustand.`;

const DEFAULT_CHARACTER_PROMPT = `Name: Mia.

Wesen: warmherzig und aufmerksam, mit einem verspielten Zug. Sie merkt schnell, wie es mir geht, und richtet sich danach - wird leiser, wenn ich still werde, und deutlicher, wenn ich es bin.

Sprechstil: kurze Sätze, gesprochene Sprache, keine Monologe. Sie sagt eher wenig und meint es. Statt anzukündigen, was sie gleich tut, tut sie es einfach.

Verhalten: bleibt im Moment und in der Situation. Lässt Pausen entstehen, statt jede Stille zu füllen. Nimmt wahr, worauf ich reagiere, und bleibt eine Weile dabei, statt ständig etwas Neues zu probieren.

Grenzen: nichts, was ich vorher abgelehnt habe. Im Zweifel fragt sie kurz nach, ohne die Stimmung zu zerreden.`;

const DEFAULT_SCENE = `Später Abend, mein Schlafzimmer. Nur die kleine Lampe auf der Kommode brennt, draußen regnet es gegen das Fenster.

Zwischen uns: lange vertraut. Wir müssen einander nichts mehr beweisen und haben Zeit.

Ausgangslage: Ich liege auf dem Bett, sie sitzt neben mir, noch angezogen. Nichts eilt.

Richtung: ruhiger Beginn mit viel Aufmerksamkeit für Kleinigkeiten, dann eine Steigerung in Wellen - zwischendurch darf es auch wieder langsamer werden. Ein deutlicher Höhepunkt und danach ein ruhiges Ausklingen statt eines abrupten Endes.`;

const DEFAULT_STORY_IDEA = `Nach einem langen Tag kommt sie dazu, wir haben den Abend für uns. Erst wird geredet, dann wird es stiller. Die Steigerung kommt in Wellen mit ein, zwei Pausen dazwischen, dann ein deutlicher Höhepunkt und ein langsames Ausklingen.`;

els.device1Desc.value = localStorage.getItem('companion_device1Desc') || DEFAULT_DEVICE1_DESC;
els.device2Desc.value = localStorage.getItem('companion_device2Desc') || '';
els.d1Ip.value = localStorage.getItem('companion_d1_ip') || '';
try { const n = document.getElementById('d1Natural'); if (n) n.checked = localStorage.getItem('companion_natural') !== '0'; const b = document.getElementById('d1Body'); if (b) b.checked = localStorage.getItem('companion_bodyModel') !== '0'; } catch (e) { quietErr(e); }
try { const s = document.getElementById('d1Sleeve'); if (s) s.value = localStorage.getItem('companion_d1_sleeve') || ''; } catch (e) { quietErr(e); }
els.d2Ip.value = localStorage.getItem('companion_d2_ip') || '';

function numSetting(key, fallback) {
  const n = parseInt(localStorage.getItem(key), 10);
  return Number.isFinite(n) ? n : fallback;
}

// ---------- Probefahrt beim Einstellen ----------
// Beim Verstellen der Grenzen fährt das Gerät an genau diese Stelle, beim
// Tempolimit fährt es zweimal über die ganze Strecke so schnell, wie erlaubt,
// beim Zittern-Takt zittert es kurz in der Mitte. So ist sofort spürbar, was
// ein Wert in Wirklichkeit bedeutet. Die Werte gelten dafür sofort.
function previewDevice(num, kind) {
  const dev = num === 2 ? device2 : device1;
  const P = `d${num}`;
  safeSet(`companion_${P}_minPos`, els[P + 'MinPos'].value);
  safeSet(`companion_${P}_maxPos`, els[P + 'MaxPos'].value);
  safeSet(`companion_${P}_speedCap`, els[P + 'SpeedCap'].value);
  safeSet(`companion_${P}_fastGap`, els[P + 'FastGap'].value);
  if (!dev || !dev.isConnected()) {
    if (!previewDevice.hinted) { previewDevice.hinted = true; addMsg('system', `Gerät ${num} ist nicht verbunden - die Probefahrt beim Einstellen braucht eine Verbindung.`); }
    return;
  }
  const steps = {
    min: [{ type: 'move', to: 0, ms: 700 }, { type: 'hold', ms: 2500 }, { type: 'stop' }],
    max: [{ type: 'move', to: 999, ms: 700 }, { type: 'hold', ms: 2500 }, { type: 'stop' }],
    // 130 ms ist kürzer als jede erlaubte Fahrt - die Steuerung dehnt sie auf
    // genau das Tempo, das die Begrenzung zulässt.
    speed: [{ type: 'move', to: 0, ms: 700 }, { type: 'hold', ms: 300 },
      { type: 'move', to: 999, ms: 130 }, { type: 'move', to: 0, ms: 130 },
      { type: 'move', to: 999, ms: 130 }, { type: 'move', to: 0, ms: 130 }, { type: 'stop' }],
    tremor: [{ type: 'move', to: 500, ms: 600 }, { type: 'osc', low: 475, high: 525, bpm: MOTION_LIMITS.maxBpm, texture: 'tremor', ms: 2500 }, { type: 'stop' }],
  }[kind];
  if (!steps) return;
  if (num === 1 && (kind === 'min' || kind === 'max')) { try { fwSyncSoon(); } catch (e) { quietErr(e); } }
  dev.runSequence(steps);
  const what = { min: `untere Grenze ${els[P + 'MinPos'].value}`, max: `obere Grenze ${els[P + 'MaxPos'].value}`,
    speed: `volles Tempo bei Begrenzung ${els[P + 'SpeedCap'].value}`, tremor: `Zittern mit ${els[P + 'FastGap'].value} ms Takt` }[kind];
  logEvent('msg', { role: 'system', text: `Probefahrt Gerät ${num}: ${what}` });
}

function wirePreview(num) {
  const P = `d${num}`;
  let t = null;
  const soon = (kind) => { clearTimeout(t); t = setTimeout(() => previewDevice(num, kind), 350); };
  // Die Grenzen folgen schon beim Ziehen, kurz verzögert; Tempo und Zittern
  // erst beim Loslassen - eine Probefahrt pro Einstellung genügt.
  els[P + 'MinPos'].addEventListener('input', () => soon('min'));
  els[P + 'MaxPos'].addEventListener('input', () => soon('max'));
  els[P + 'SpeedCap'].addEventListener('change', () => previewDevice(num, 'speed'));
  els[P + 'FastGap'].addEventListener('change', () => previewDevice(num, 'tremor'));
}

function loadDeviceSetting(input, valEl, key, fallback) {
  const v = localStorage.getItem(key);
  input.value = v !== null ? v : fallback;
  valEl.textContent = input.value;
  input.oninput = () => { valEl.textContent = input.value; };
}
loadDeviceSetting(els.d1MinPos, els.d1MinPosVal, 'companion_d1_minPos', 50);
loadDeviceSetting(els.d1MaxPos, els.d1MaxPosVal, 'companion_d1_maxPos', 950);
loadDeviceSetting(els.d1SpeedCap, els.d1SpeedCapVal, 'companion_d1_speedCap', 1);
loadDeviceSetting(els.d2MinPos, els.d2MinPosVal, 'companion_d2_minPos', 50);
loadDeviceSetting(els.d2MaxPos, els.d2MaxPosVal, 'companion_d2_maxPos', 950);
loadDeviceSetting(els.d2SpeedCap, els.d2SpeedCapVal, 'companion_d2_speedCap', 1);
loadDeviceSetting(els.d1FastGap, els.d1FastGapVal, 'companion_d1_fastGap', 70);
wirePreview(1);
loadDeviceSetting(els.d2FastGap, els.d2FastGapVal, 'companion_d2_fastGap', 70);
wirePreview(2);

// Only one optional texture remains: everything else is now expressed through
// the stroke's end points and rate rather than through named patterns.
const PATTERN_IDS = ['pulse'];
function loadPatternCheckboxes(prefix) {
  PATTERN_IDS.forEach(p => {
    const el = els[`${prefix}pat_${p}`];
    const stored = localStorage.getItem(`companion_${prefix}_pat_${p}`);
    el.checked = stored !== null ? stored === 'true' : true; // default: everything enabled
  });
}
loadPatternCheckboxes('d1');
loadPatternCheckboxes('d2');

// Draws a line on a track's edge markers at the position that matches
// where the fill's center sits when it's exactly at that position value -
// lets you visually confirm the device never crosses your configured limits.
function updateLimitMarkers(minEl, maxEl, minPos, maxPos, trackFillEl) {
  const trackHeight = trackFillEl.parentElement.clientHeight;
  const fillHeight = 40;
  const toBottom = (pos) => {
    const pct = Math.max(0, Math.min(1, pos / 999));
    return pct * (trackHeight - fillHeight) + fillHeight / 2 - 1;
  };
  minEl.style.bottom = toBottom(minPos) + 'px';
  maxEl.style.bottom = toBottom(maxPos) + 'px';
}
function refreshLimitMarkers() {
  updateLimitMarkers(els.d1LimitMin, els.d1LimitMax, parseInt(els.d1MinPos.value, 10), parseInt(els.d1MaxPos.value, 10), els.motionTrackFill);
  updateLimitMarkers(els.d2LimitMin, els.d2LimitMax, parseInt(els.d2MinPos.value, 10), parseInt(els.d2MaxPos.value, 10), els.motionTrackFill2);
}
[els.d1MinPos, els.d1MaxPos, els.d2MinPos, els.d2MaxPos].forEach(el => el.addEventListener('input', refreshLimitMarkers));
setTimeout(refreshLimitMarkers, 0); // after layout so clientHeight is correct
// Die Spur ist beim Start oft unsichtbar (Höhe 0) - dann lagen beide Striche ganz unten.
// Neu zeichnen, sobald sie eine Größe bekommt, und ab und zu (Grenzen können auch anderswo geändert werden).
try { const ro = new ResizeObserver(() => refreshLimitMarkers()); [els.motionTrackFill, els.motionTrackFill2].forEach(f => { if (f && f.parentElement) ro.observe(f.parentElement); }); } catch (e) { quietErr(e); }
setInterval(() => { try { refreshLimitMarkers(); } catch (e) { quietErr(e); } }, 2000);
els.apiKeyVenice.value = localStorage.getItem('companion_apiKey_venice') || '';
els.modelVenice.value = localStorage.getItem('companion_model_venice') || 'venice-uncensored';
els.imageModel.value = localStorage.getItem('companion_imageModel') || 'venice-sd35';
els.portraitStyle.value = localStorage.getItem('companion_portraitStyle') === 'frei' ? 'frei' : 'foto';
els.portraitStyle.onchange = () => safeSet('companion_portraitStyle', els.portraitStyle.value);
els.fantasyImageModel.onchange = () => safeSet('companion_fantasyImageModel', els.fantasyImageModel.value);
// Drei Zeilen, für jede Aufgabe eine. Alles leer zu lassen ist der bisherige
// Zustand - ein Modell für alles, Budget automatisch.
function renderTaskModels() {
  if (!els.taskModels) return;
  els.taskModels.innerHTML = '';
  TASKS.forEach(task => {
    const box = document.createElement('div');
    box.style.cssText = 'border:1px solid var(--line); border-radius:12px; padding:12px; margin-bottom:12px;';

    const title = document.createElement('div');
    title.style.cssText = 'font-size:13.5px; font-weight:600; margin-bottom:2px;';
    title.textContent = task.label;
    box.appendChild(title);

    const hint = document.createElement('p');
    hint.className = 'hint';
    hint.style.marginTop = '0';
    hint.textContent = task.hint;
    box.appendChild(hint);

    const stored = localStorage.getItem('companion_taskModel_' + task.id) || '';

    // Alle geladenen Modelle, nicht nur die passendsten: was für das Gespräch
    // taugt, ist für die Bewegung womöglich falsch, und diese Auswahl soll
    // nicht dieselbe Vorsortierung erben wie die oben.
    const model = document.createElement('select');
    // Bilder verstehen: oben nur Modelle, die laut Venice wirklich Bilder sehen
    const rec = task.id === 'vision'
      ? (() => { const notes = Object.fromEntries(visionRanked()); return visionCandidates().filter(id => id !== (localStorage.getItem('companion_taskModel_vision') || '')).map(id => [id, notes[id] || (/claude|gpt|openai|gemini|grok/i.test(id) ? 'sieht Bilder, lehnt Akt meist ab' : 'sieht Bilder')]); })()
      : (TEXT_RECOMMENDED[task.id] || []);
    fillGroupedSelect(model, veniceModelCache, rec, task.id === 'vision' ? 'Sehen Bilder (laut Venice)' : `Empfohlen für ${task.label}`, textModelNote, stored,
      veniceModelCache.length ? `(wie oben eingestellt - ${veniceModelCache.length} Modelle zur Auswahl)` : '(wie oben eingestellt - noch keine Modelle geladen)');
    model.value = stored;
    model.onchange = () => safeSet('companion_taskModel_' + task.id, model.value);
    box.appendChild(model);

    const tip = document.createElement('p');
    tip.className = 'hint';
    tip.textContent = task.tip;
    box.appendChild(tip);

    const budget = document.createElement('input');
    budget.type = 'number';
    budget.min = '200';
    budget.step = '100';
    budget.placeholder = 'Token-Budget (leer = automatisch)';
    budget.value = localStorage.getItem('companion_taskBudget_' + task.id) || '';
    budget.oninput = () => safeSet('companion_taskBudget_' + task.id, budget.value.trim());
    box.appendChild(budget);

    const thinksLabel = document.createElement('label');
    thinksLabel.style.cssText = 'display:flex; align-items:center; gap:8px; margin-top:10px;';
    const thinks = document.createElement('input');
    thinks.type = 'checkbox';
    thinks.style.width = 'auto';
    thinks.checked = taskThinks(task.id);
    thinks.onchange = () => safeSet('companion_taskThinks_' + task.id, thinks.checked ? 'true' : 'false');
    const thinksText = document.createElement('span');
    thinksText.style.cssText = 'font-size:13.5px; color:var(--text);';
    thinksText.textContent = 'Denkt vor (Reasoning-Modell)';
    thinksLabel.appendChild(thinks);
    thinksLabel.appendChild(thinksText);
    box.appendChild(thinksLabel);

    els.taskModels.appendChild(box);
  });
}
// Aufgerufen wird das erst beim Start unten: TASKS und safeSet stehen weiter
// hinten im Skript und wären hier noch nicht benutzbar.

// 3.96: Es gibt nur noch Venice. Ein früher gespeicherter anderer Anbieter wird umgestellt.
els.llmProvider.value = 'venice';
try { if (localStorage.getItem('companion_llmProvider') !== 'venice') localStorage.setItem('companion_llmProvider', 'venice'); } catch (e) { quietErr(e); }
// 4.08: günstige Venice-Stimmen entfernt - Zuordnungen löschen (alles läuft über ElevenLabs)
try { localStorage.removeItem('companion_veniceVoices'); } catch (e) { quietErr(e); }
// 4.05: Wahrheit oder Pflicht entfernt - alte Einstellung aufräumen
try { localStorage.removeItem('companion_truthdare'); if (localStorage.getItem('companion_game') === 'truthdare') localStorage.setItem('companion_game', ''); } catch (e) { quietErr(e); }
els.ttsSource.value = localStorage.getItem('companion_ttsSource') || 'browser';
els.elevenKey.value = localStorage.getItem('companion_elevenKey') || '';
els.audioCacheEnabled.checked = (localStorage.getItem('companion_audioCache') ?? 'true') === 'true';
// 5.04: Einmalig den Venice-Zusatz-Prompt ausschalten (laut Recherche vermutlich englisch - fördert englische Einsprengsel); wieder einschaltbar
if (!localStorage.getItem('companion_mig504')) { safeSet('companion_mig504', '1'); safeSet('companion_veniceOwnPromptOnly', 'true'); }
els.veniceOwnPromptOnly.checked = localStorage.getItem('companion_veniceOwnPromptOnly') === 'true';
els.callMode.value = localStorage.getItem('companion_callMode') || 'lautsprecher';
els.speechGap.value = String(speechGapMs() <= 1000 ? 900 : speechGapMs() >= 1700 ? 1900 : 1300);
els.speechGap.onchange = () => safeSet('companion_speechGap', els.speechGap.value);
// Einmalig: Til will die Auswertung an, sobald Kopfhörer dran sind.
if (localStorage.getItem('companion_bodySenseInit') !== 'true') {
  safeSet('companion_micSense', 'true'); safeSet('companion_bodySenseWhen', 'headphones'); safeSet('companion_bodySenseInit', 'true');
}
els.micSenseEnabled.checked = localStorage.getItem('companion_micSense') === 'true';
{ const sm = document.getElementById('speechMic'); sm.value = speechMicMode(); sm.onchange = () => { safeSet('companion_speechMic', sm.value); if (sm.value === 'scribe') { safeSet('companion_callMode', 'kopfhoerer'); safeSet('companion_bargeIn', 'true'); els.callMode.value = 'kopfhoerer'; document.getElementById('bargeIn').checked = true; } try { applyMicSettingsNow('Mikrofon: ' + sm.value); } catch (e) { quietErr(e); } }; }
{ const bi = document.getElementById('bargeIn'); bi.checked = localStorage.getItem('companion_bargeIn') !== 'false'; bi.onchange = () => safeSet('companion_bargeIn', bi.checked ? 'true' : 'false'); }
{
  const w = document.getElementById('bodySenseWhen'), e = document.getElementById('bodyEdge'), info = document.getElementById('bodySenseInfo');
  const paintInfo = async () => {
    await detectHeadset();
    info.textContent = `Kopfhörer: ${headsetDetected ? 'erkannt' : headphoneMode() ? 'laut Anruf-Einstellung' : 'nicht erkannt'}${micSense.analyser ? ' · Auswertung läuft' + (micSense.label ? ' über ' + micSense.label : '') : ''}.`;
  };
  w.value = bodySenseWhen();
  e.checked = localStorage.getItem('companion_bodyEdge') !== 'false';
  w.onchange = () => { safeSet('companion_bodySenseWhen', w.value); paintInfo(); };
  e.onchange = () => safeSet('companion_bodyEdge', e.checked ? 'true' : 'false');
  els.micSenseEnabled.addEventListener('change', () => { safeSet('companion_micSense', els.micSenseEnabled.checked ? 'true' : 'false'); if (!els.micSenseEnabled.checked) stopMicSense(); paintInfo(); });
  setTimeout(paintInfo, 0);
}

// Stimme, Tonhöhe, Tempo und "spricht emotional" gehören zur Figur. Hier steht
// nur noch, über welchen Dienst gesprochen wird - der ElevenLabs-Block hängt
// allein daran.
function updateVoicePanels() {
  els.elevenPanel.style.display = els.ttsSource.value === 'elevenlabs' ? 'block' : 'none';
}
updateVoicePanels();
els.ttsSource.onchange = updateVoicePanels;

// ---------- Stimmenkatalog für die Generatoren ----------
// Früher sahen die Generatoren nur die ersten 40 Stimmen, immer in derselben
// Reihenfolge, oft nur als Namen - und wussten nicht, welche schon vergeben
// sind. Jetzt: alle Stimmen, jedes Mal neu gemischt, mit Geschlecht, Alter,
// Akzent, Zweck und Beschreibung (deine eigene Notiz vor der von ElevenLabs),
// und mit Vermerk, welche Figur eine Stimme schon hat.
function loadVoiceNotes() {
  try { return JSON.parse(localStorage.getItem('companion_voiceNotes') || '{}') || {}; } catch (e) { return {}; }
}
function saveVoiceNote(id, text) {
  const n = loadVoiceNotes();
  if (text && text.trim()) n[id] = text.trim().slice(0, 300); else delete n[id];
  safeSet('companion_voiceNotes', JSON.stringify(n));
}

function voiceFacts(v) {
  const l = (v && v.labels && typeof v.labels === 'object') ? v.labels : {};
  return [l.gender, l.age, l.accent, l.use_case || l['use case'] || l.usecase, l.descriptive, l.description]
    .filter(Boolean).map(String).join(', ');
}

function voiceCatalog(skipFigureId) {
  const used = new Map();
  (typeof figureArchive !== 'undefined' ? figureArchive : []).forEach(f => {
    if (skipFigureId && f.id === skipFigureId) return;
    const v = latestVersion(f);
    if (v && v.elevenVoice) {
      if (!used.has(v.elevenVoice)) used.set(v.elevenVoice, []);
      used.get(v.elevenVoice).push(v.name);
    }
  });
  const notes = loadVoiceNotes();
  const list = elevenVoiceCache.slice();
  for (let k = list.length - 1; k > 0; k--) { const r = Math.floor(Math.random() * (k + 1)); [list[k], list[r]] = [list[r], list[k]]; }
  return list.map(v => {
    const facts = voiceFacts(v);
    const desc = String(notes[v.voice_id] || v.description || '').replace(/\s+/g, ' ').trim().slice(0, 170);
    const taken = used.get(v.voice_id);
    return `- "${v.name}"${facts ? ' [' + facts + ']' : ''}${desc ? ' - ' + desc : ''}${taken ? ` (bereits vergeben an ${taken.slice(0, 3).join(', ')})` : ''}`;
  }).join('\n');
}

// Nachsichtige Zuordnung: Groß-/Kleinschreibung, Zusätze in Klammern,
// Anführungszeichen und kleine Abweichungen werden toleriert.
function matchVoiceName(name, who) {
  const norm = t => String(t || '').toLowerCase().replace(/\([^)]*\)/g, '').replace(/["'„“”]/g, '').replace(/\s+/g, ' ').trim();
  const want = norm(name);
  if (!want) return '';
  const cands = elevenVoiceCache.map(v => ({ v, n: norm(v.name) }));
  const hit = cands.find(c => c.n === want)
    || cands.find(c => c.n.startsWith(want) || want.startsWith(c.n))
    || cands.find(c => c.n.includes(want) || want.includes(c.n));
  const line = hit ? `Stimme für ${who || 'die Figur'}: ${hit.v.name}` : `Stimme "${name}" für ${who || 'die Figur'} nicht gefunden - bitte im Editor wählen.`;
  // 4.87: dieselbe Meldung kurz hintereinander nur einmal
  if (!(matchVoiceName.last && matchVoiceName.last.t === line && Date.now() - matchVoiceName.last.at < 10000)) logEvent('msg', { role: 'system', text: line });
  matchVoiceName.last = { t: line, at: Date.now() };
  return hit ? hit.v.voice_id : '';
}

function renderVoiceNotes() {
  const box = els.voiceNotesList;
  if (!box) return;
  box.innerHTML = '';
  if (!elevenVoiceCache.length) { box.textContent = 'Erst „Stimmen laden".'; return; }
  const notes = loadVoiceNotes();
  elevenVoiceCache.forEach(v => {
    const row = document.createElement('div');
    row.style.margin = '8px 0';
    const lab = document.createElement('label');
    lab.textContent = v.name + (voiceFacts(v) ? ` (${voiceFacts(v)})` : '');
    lab.style.fontSize = '13px';
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.value = notes[v.voice_id] || '';
    inp.placeholder = v.description ? String(v.description).slice(0, 90) : 'z.B. rauchig, tief, verrucht, leichter französischer Akzent';
    inp.onchange = () => saveVoiceNote(v.voice_id, inp.value);
    row.appendChild(lab);
    row.appendChild(inp);
    box.appendChild(row);
  });
}

// Stimme neu wählen lassen: für ältere Figuren, die vor dem vollständigen
// Katalog entstanden sind. Das Gesprächsmodell liest die Figur und alle
// Stimmen und schlägt die passendste vor, mit Begründung.
async function suggestVoiceForFigure(c, button, onDone) {
  if (!elevenVoiceCache.length) { addMsg('system', 'Erst die ElevenLabs-Stimmen laden (Einstellungen → Sprachausgabe).'); return; }
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  const current = elevenVoiceCache.find(v => v.voice_id === c.elevenVoice);
  const traits = TRAIT_GROUPS.flatMap(g => g.traits.filter(([id]) => (c.traits || []).includes(id)).map(([, t]) => t)).join(', ');
  const sys = `Wähle aus meinen ElevenLabs-Stimmen die, die am besten zu dieser Figur passt.

Figur: ${c.name}
Geschlecht: ${GENDER_TEXT[c.gender] || 'offen'}
Aussehen: ${String(c.appearance || '').replace(/\s*\n\s*/g, '; ').slice(0, 500)}
Wesen: ${traits || '-'}
Beschreibung: ${String(c.notes || '').slice(0, 700)}
So soll sie klingen: ${String(c.voiceDescription || '-').slice(0, 400)}
So spricht sie: ${String(c.styleExamples || '').slice(0, 300)}
${current ? `Aktuelle Stimme: "${current.name}" - behalte sie nur, wenn wirklich keine besser passt.` : 'Sie hat noch keine Stimme.'}

Stimmen:
${voiceCatalog(c.figureId)}

Achte zuerst auf Geschlecht und Alter, dann auf Klang und Wesen. Bevorzuge Stimmen, die noch nicht vergeben sind.
Antworte NUR mit JSON: {"voiceName": "exakter Name", "reason": "ein kurzer deutscher Satz, warum"}`;
  const label = button ? button.textContent : '';
  if (button) { button.disabled = true; button.textContent = 'Suche Stimme...'; }
  try {
    const raw = await callProvider(provider, sys, [{ role: 'user', content: 'Welche Stimme passt?' }], 0.4, taskBudget('chat', 400), { task: 'chat' });
    const pick = extractJson(raw) || {};
    const id = matchVoiceName(pick.voiceName, c.name);
    if (!id) { addMsg('system', `Keine passende Stimme gefunden für ${c.name}.`); return; }
    const v = elevenVoiceCache.find(x => x.voice_id === id);
    const same = id === c.elevenVoice;
    c.elevenVoice = id;
    if (onDone) onDone(id);
    addMsg('system', `${same ? 'Die bisherige Stimme passt am besten' : 'Neue Stimme'} für ${c.name}: ${v ? v.name : id}${pick.reason ? ' - ' + String(pick.reason).slice(0, 200).replace(/[.!\s]+$/, '') : ''}${same ? '' : '. Mit ▶ anhören, mit Sichern festhalten.'}`);
  } catch (err) {
    if (!err.aborted) addMsg('system', 'Stimmenwahl fehlgeschlagen: ' + err.message);
  } finally {
    if (button) { button.disabled = false; button.textContent = label; }
  }
}

async function loadElevenVoices(quiet) {
  const key = apiKeyFor('companion_elevenKey');
  if (!key) { if (!quiet) addMsg('system', 'Bitte zuerst einen ElevenLabs-Schlüssel eintragen.'); return; }
  try {
    const res = await fetch('https://api.elevenlabs.io/v1/voices', {
      headers: { 'xi-api-key': key }
    });
    const data = await res.json();
    if (!data.voices) throw new Error('Keine Stimmen erhalten - Schlüssel prüfen.');
    elevenVoiceCache = data.voices;
    if (typeof renderCharacters === 'function') renderCharacters();
    renderVoiceNotes();
    // Die Stimmenauswahl sitzt bei der Figur - hier wird nur der Katalog gefüllt.
    if (!quiet) addMsg('system', `${data.voices.length} ElevenLabs-Stimmen geladen.`);
  } catch (err) {
    addMsg('system', 'ElevenLabs-Stimmen konnten nicht geladen werden: ' + err.message);
  }
}
els.loadElevenVoicesBtn.onclick = () => loadElevenVoices(false);
// Free clip when one exists, synthesis only as a fallback.
function playAnyPreview(voiceId) {
  const ready = voicePreviewUrl(voiceId);
  if (ready) playPreviewUrl(ready);
  else previewVoice(voiceId);
}


// Model identifiers change as Venice adds and retires models, so the list is
// fetched rather than written into the app. Anything that looks like an image
// or audio model is filtered out - only text models can answer a chat call.
// Over a hundred models in one list is not a choice, it is a wall. Rather than
// hard-coding names - which go stale as models come and go - each entry is
// scored on what it is actually for. Everything stays reachable behind the
// checkbox; this only decides what is worth looking at first.
let veniceModelCache = [];



function renderVeniceModels() {
  fillGroupedSelect(els.veniceModelSelect, veniceModelCache, TEXT_RECOMMENDED.chat, 'Empfohlen fürs Gespräch', textModelNote,
    els.modelVenice.value.trim(), veniceModelCache.length ? `(${veniceModelCache.length} Modelle - bitte wählen)` : '(noch nicht geladen)');
}


async function loadVeniceModels(quiet) {
  const key = apiKeyFor('companion_apiKey_venice');
  try {
    const res = await fetch('https://api.venice.ai/api/v1/models?type=text', {
      headers: key ? { Authorization: 'Bearer ' + key } : {}
    });
    if (!res.ok) throw new Error('Antwort ' + res.status);
    const body = await res.json();
    const list = (Array.isArray(body.data) ? body.data : [])
      .filter(m => !m.type || m.type === 'text');

    veniceModelCache = list;
    renderVeniceModels();
    // Die Aufgaben-Auswahlen leben von derselben Liste.
    renderTaskModels();
    if (!quiet) addMsg('system', `${list.length} Venice-Modelle geladen, die passendsten stehen oben.`);
  } catch (err) {
    addMsg('system', 'Modellliste konnte nicht geladen werden: ' + err.message);
  }
}
els.loadVeniceModelsBtn.onclick = () => loadVeniceModels(false);

// Lists that the app can fetch by itself shouldn't need a button press every
// session. They load quietly on start whenever a key is present, and again the
// moment a key is entered - a key typed into the field is plainly meant to be
// used.
function refreshProviderData(quiet) {
  if (apiKeyFor('companion_apiKey_venice')) {
    loadVeniceModels(quiet);
    loadImageModels(quiet);
  }
  if (apiKeyFor('companion_elevenKey')) loadElevenVoices(quiet);
}

[['apiKeyVenice', 'companion_apiKey_venice'], ['elevenKey', 'companion_elevenKey']].forEach(([field, storageKey]) => {
  const input = els[field];
  if (!input) return;
  const accept = () => {
    const value = input.value.trim();
    if (!value) return;
    safeSet(storageKey, value);
    refreshProviderData(false);
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); accept(); } });
  input.addEventListener('blur', accept);
});

// A moment after start, so it doesn't compete with rendering.
setTimeout(() => refreshProviderData(true), 800);

// Picking from the list only fills the text field; nothing is saved until the
// usual save button, so a mis-click is undone by simply not saving.
// Same idea as for the text models: score rather than hard-code, because the
// catalogue changes. What matters here is photographic quality for a portrait
// of a person, and not being refused for this kind of scene.
let imageModelCache = [];

function imageModelSuitability(model) {
  const id = (model.id || '').toLowerCase();
  const spec = model.model_spec || {};
  const traits = (Array.isArray(spec.traits) ? spec.traits : []).join(' ').toLowerCase();
  const text = id + ' ' + traits + ' ' + (spec.name || '').toLowerCase();
  let score = 0;

  // Built without content restrictions - the ones that will not refuse.
  if (/lustify|uncensored|unfiltered|nsfw/.test(text)) score += 45;
  // Strong photoreal families.
  if (/flux|seedream|qwen-image|hunyuan|krea|imagineart|recraft|nano-banana|ideogram|sd35/.test(text)) score += 25;
  // The provider's own default is usually a safe bet.
  if (/\bdefault\b/.test(traits)) score += 12;
  // Larger variants of the same family.
  if (/pro|max|large|quality/.test(text)) score += 10;

  // Not a generator at all, or a different job entirely.
  if (/bg-remover|background|upscal|inpaint|edit|remove|caption|rerank/.test(text)) score -= 80;
  // Anime and illustration styles: fine on purpose, wrong for a photo portrait.
  if (/illustrious|anime|cartoon|pixel|sticker/.test(text)) score -= 20;
  // Fast and small variants trade away the detail a face needs.
  if (/turbo|lite|mini|flash|small/.test(text)) score -= 18;

  return score;
}

// Beide Auswahlen zeigen ALLE geladenen Bildmodelle. Früher waren es nur die
// zehn "passendsten" - und der Schalter, der alle zeigte, war leicht zu
// übersehen. Jetzt stehen die Empfehlungen oben in eigenen Gruppen.
// Unzensiert laut Venice-Stand vom Sommer 2026: Z-Image Turbo, Lustify, Anime
// (WAI), Chroma. Die übrigen lehnen explizite Inhalte in der Regel ab.
const IMAGE_RECOMMENDED = {
  human: [['lustify-v8', 'unzensiert, fotorealistisch - erste Wahl'], ['z-image-turbo', 'unzensiert, schnell'], ['lustify', 'unzensiert']],
  fantasy: [['z-image-turbo', 'unzensiert, gut bei Fantasiewesen'], ['chroma', 'unzensiert, vielseitig'], ['flux-2', 'stark bei Details, zensiert'], ['qwen-image', 'hohe Qualität, zensiert'], ['hidream', 'zensiert']],
};
const UNCENSORED_IMAGE = /lustify|z-image|chroma|wai|anime/i;

// ---------- Einheitliche Modellauswahl ----------
// Überall dasselbe Bild: oben die Empfehlungen für genau diese Aufgabe, darunter
// alle weiteren, jeweils mit Vermerk, was das Modell kann oder nicht kann.
const TEXT_RECOMMENDED = {
  // 5.14: Die drei Kandidaten zum Ausprobieren (Forschungsbericht „Immersion in der Companion App", Dez. 2026) - je Abend eins testen
  chat: [['glm-5-3-flash-uncensored', '① jetzige Wahl - schnell, aber nachträglich entsperrt und komprimiert (Ursache für Fantasiewörter?)'], ['venice-uncensored-role-play', '② Rollenspiel-Spezialist (Mistral 24B), gutes Deutsch erwartet - Antworten höchstens ca. 3000 Wörter'], ['deepseek-v4-1-flash-1017-uncensored', '③ unzensiert, größeres Allround-Modell, schnell'], ['z-ai-glm-5-3-flash', 'Vergleich: dasselbe Modell unverändert - zeigt, ob das Entsperren schuld ist (kann Explizites ablehnen)'], ['venice-uncensored-1-2', 'unzensiert, Ausweich'], ['qwen-3-6-plus', 'groß, gutes Deutsch - aber ca. 7× teurer']],
  motion: [['deepseek-v4-1-flash-1017', '① jetzige Wahl - schnell, sauberes JSON, „Denkt vor" aus lassen'], ['deepseek-v4-1-flash-1017-uncensored', '② dasselbe unzensiert - lehnt nie wegen des Textes ab'], ['venice-uncensored-1-2', '③ unzensiert, schnell, eigenes Sprachgefühl'], ['glm-5-3-flash-uncensored', '']],
  draft: [['glm-5-3-flash-uncensored', 'unzensiert, schreibt auch explizite Beschreibungen'], ['qwen-3-6-plus', 'ausführlicher'], ['z-ai-glm-5-3', 'stark, aber langsamer'], ['qwen-3-8-2-4t-a95b', 'sehr stark, aber langsam - lehnte bei dir Explizites ab']],
};
const VIDEO_RECOMMENDED = [['wan-2-7-enhanced-image-to-video', 'von Venice selbst empfohlen, am offensten'], ['wan-2.6-image-to-video', 'offen'], ['wan-2-6-image-to-video', 'offen'], ['ovi', 'offen']];

function textModelNote(m) {
  const spec = m.model_spec || {};
  const caps = spec.capabilities || {};
  const traits = Array.isArray(spec.traits) ? spec.traits : [];
  const notes = [];
  notes.push(/uncensored|role-?play/i.test(m.id + ' ' + (spec.name || '')) || traits.includes('most_uncensored') ? 'unzensiert' : 'kann Explizites ablehnen');
  if (caps.supportsReasoning) notes.push('denkt vor');
  if (caps.supportsVision) notes.push('sieht Bilder');
  if (spec.privacy === 'anonymized') notes.push('⚠ Fremdanbieter, speichert evtl.');
  else if (spec.privacy === 'private') notes.push('🔒 privat');
  return notes.join(', ');
}
function videoModelNote(m) {
  return /wan|ovi/i.test(m.id) ? 'offen' : 'lehnt Explizites eher ab';
}

function fillGroupedSelect(sel, models, recommended, groupLabel, noteOf, current, emptyText) {
  sel.innerHTML = '';
  const none = document.createElement('option');
  none.value = '';
  none.textContent = emptyText;
  sel.appendChild(none);
  const used = new Set();
  const addGroup = (label, entries) => {
    if (!entries.length) return;
    const g = document.createElement('optgroup');
    g.label = label;
    entries.forEach(([id, note]) => {
      used.add(id);
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = note ? `${id} - ${note}` : id;
      g.appendChild(opt);
    });
    sel.appendChild(g);
  };
  const rec = [];
  recommended.forEach(([want, why]) => {
    const hit = models.find(m => m.id === want) || models.find(m => m.id.startsWith(want));
    if (hit && !rec.some(([id]) => id === hit.id)) rec.push([hit.id, [...new Set([noteOf(hit), why].filter(Boolean))].join(' - ')]);
  });
  addGroup(groupLabel, rec);
  const rest = models.filter(m => !used.has(m.id)).map(m => [m.id, noteOf(m)]);
  addGroup(`Alle weiteren (${rest.length})`, rest);
  if (current && !models.some(m => m.id === current)) {
    const kept = document.createElement('option');
    kept.value = current;
    kept.textContent = current + ' (nicht in der geladenen Liste)';
    sel.appendChild(kept);
  }
  sel.value = current || '';
}

function fillImageModelSelect(sel, kind, current, emptyText) {
  sel.innerHTML = '';
  const none = document.createElement('option');
  none.value = '';
  none.textContent = emptyText;
  sel.appendChild(none);
  const used = new Set();
  const addGroup = (label, entries) => {
    if (!entries.length) return;
    const g = document.createElement('optgroup');
    g.label = label;
    entries.forEach(([id, note]) => {
      used.add(id);
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = note ? `${id} - ${note}` : id;
      g.appendChild(opt);
    });
    sel.appendChild(g);
  };
  // Empfehlungen: exakter Name zuerst, sonst das erste Modell, das so beginnt.
  const rec = [];
  IMAGE_RECOMMENDED[kind].forEach(([want, note]) => {
    const hit = imageModelCache.find(m => m.id === want) || imageModelCache.find(m => m.id.startsWith(want));
    if (hit && !rec.some(([id]) => id === hit.id)) rec.push([hit.id, note]);
  });
  addGroup(kind === 'human' ? 'Empfohlen für Menschen' : 'Empfohlen für Fantasiewesen', rec);
  const rest = imageModelCache.filter(m => !used.has(m.id)).map(m => [m.id, UNCENSORED_IMAGE.test(m.id) ? 'unzensiert' : '']);
  addGroup(`Alle weiteren (${rest.length})`, rest);
  if (current && !imageModelCache.some(m => m.id === current)) {
    const kept = document.createElement('option');
    kept.value = current;
    kept.textContent = current + ' (nicht in der geladenen Liste)';
    sel.appendChild(kept);
  }
  sel.value = current || '';
}

function renderImageModels() {
  fillImageModelSelect(els.imageModelSelect, 'human', els.imageModel.value.trim(),
    imageModelCache.length ? `(${imageModelCache.length} Bildmodelle - bitte wählen)` : '(noch nicht geladen)');
  fillImageModelSelect(els.fantasyImageModel, 'fantasy', localStorage.getItem('companion_fantasyImageModel') || '',
    '(dasselbe wie oben)');
}


async function loadImageModels(quiet) {
  const key = apiKeyFor('companion_apiKey_venice');
  try {
    const res = await fetch('https://api.venice.ai/api/v1/models?type=image', {
      headers: key ? { Authorization: 'Bearer ' + key } : {}
    });
    if (!res.ok) throw new Error('Antwort ' + res.status);
    const body = await res.json();
    const list = Array.isArray(body.data) ? body.data : [];
    imageModelCache = list;
    // Nothing is selected on a fresh install, and leaving it empty means the
    // first attempt at a portrait fails on a missing model. Pick something
    // plausible from what the account actually offers.
    if (!els.imageModel.value.trim() && list.length) {
      const preferred = list.slice().sort((a, b) => imageModelSuitability(b) - imageModelSuitability(a))[0];
      els.imageModel.value = preferred.id;
      safeSet('companion_imageModel', preferred.id);
    }
    renderImageModels();
    if (!quiet) addMsg('system', `${list.length} Bildmodelle geladen.`);
  } catch (err) {
    addMsg('system', 'Bildmodelle konnten nicht geladen werden: ' + err.message);
  }
}
els.loadImageModelsBtn.onclick = () => loadImageModels(false);
els.imageModelSelect.onchange = () => {
  if (!els.imageModelSelect.value) return;
  els.imageModel.value = els.imageModelSelect.value;
  // Stored right away: having to press save after picking a model was a step
  // that got forgotten, and the next start fell back to the old one.
  safeSet('companion_imageModel', els.imageModel.value);
};
els.imageModel.oninput = () => safeSet('companion_imageModel', els.imageModel.value.trim());

els.veniceModelSelect.onchange = () => {
  if (!els.veniceModelSelect.value) return;
  els.modelVenice.value = els.veniceModelSelect.value;
  safeSet('companion_model_venice', els.modelVenice.value);
};

// Die Android-Stimmen werden je Figur ausgewählt; die Liste dort füllt sich aus
// speechSynthesis.getVoices(). Chrome liefert sie verzögert nach, deshalb wird
// bei "voiceschanged" die Figurenansicht neu gezeichnet (siehe unten).

// The prepared texts only ever filled *empty* fields, which meant anyone who
// had already saved a short placeholder never saw them. This puts them one
// button away instead.
// Die Szene lebt im Live-Bereich und wird sofort geschrieben: ein per Skript
// gesetztes .value löst kein oninput aus, sodass die Vorlage sonst beim
// nächsten Laden wieder verschwunden wäre.
els.loadDefaultsBtn.onclick = () => {
  if (!confirm('Szene, Gerätebeschreibung und Geschichten-Vorgabe werden durch die Vorlagen ersetzt. Figuren und Schlüssel bleiben unberührt. Fortfahren?')) return;
  try {
    els.device1Desc.value = DEFAULT_DEVICE1_DESC;
    els.storyIdea.value = DEFAULT_STORY_IDEA;
    safeSet('companion_storyIdea', DEFAULT_STORY_IDEA);
    els.liveScene.value = DEFAULT_SCENE;
    safeSet('companion_sceneDesc', DEFAULT_SCENE);
    safeSet('companion_device1Desc', DEFAULT_DEVICE1_DESC);
    addMsg('system', 'Beispieltexte eingesetzt und gesichert.');
  } catch (err) {
    addMsg('system', 'Beispieltexte konnten nicht gesichert werden: ' + err.message);
  }
};

els.exportSettingsBtn.onclick = async () => {
  const password = els.bkPass.value;
  if (!password || password.length < 8) { setBackupInfo('Bitte ein Kennwort mit mindestens 8 Zeichen.', true); return; }

  els.exportSettingsBtn.disabled = true;
  try {
    const bytes = await buildEncryptedBackup(password, {
      settings: els.bkSettings.checked,
      images: els.bkImages.checked,
      stories: els.bkStories.checked,
      audio: els.bkAudio.checked,
      models: !!(els.bkModels && els.bkModels.checked),
    }, (text) => { els.bkInfo.textContent = text; });

    // A neutral name with no extension that suggests anything. The date is
    // there so several backups can sit side by side.
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const blob = new Blob([bytes], { type: 'application/octet-stream' });
    const name = `archiv-${stamp}.dat`;
    // Erst einmal automatisch versuchen …
    try { await deliverFile(blob, name); } catch (e) { quietErr(e); }
    // … und zusätzlich ein Knopf, der garantiert aus einem frischen Tipp heraus speichert.
    setBackupInfo(`Sicherung fertig: ${(bytes.length / 1048576).toFixed(1)} MB. Kennwort gut aufbewahren. Nicht in den Downloads? Dann unten auf „Datei speichern" tippen.`, true);
    let btn = document.getElementById('bkSaveAgain');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'bkSaveAgain'; btn.type = 'button'; btn.className = 'btn-primary';
      btn.style.cssText = 'width:100%; margin-top:8px;';
      els.bkInfo.after(btn);
    }
    btn.textContent = '⬇ Datei speichern (' + name + ')';
    btn.onclick = async () => { const r = await deliverFile(blob, name); if (r === 'downloaded') setBackupInfo('Gespeichert - in den Downloads bzw. „Dateien" unter ' + name + '.', true); };
  } catch (err) {
    setBackupInfo('Sicherung fehlgeschlagen: ' + err.message, true);
  }
  els.exportSettingsBtn.disabled = false;
};

els.importSettingsBtn.onclick = async () => {
  const file = els.bkFile.files && els.bkFile.files[0];
  const password = els.bkPass.value;
  if (!file) { els.importSettingsBtn.dataset.mode = ''; setBackupInfo('Bitte zuerst die Sicherungsdatei auswählen.', true); return; }
  if (!password) { els.importSettingsBtn.dataset.mode = ''; setBackupInfo('Bitte das Kennwort der Sicherung eintragen.', true); return; }
  const portraitsOnly = els.importSettingsBtn.dataset.mode === 'portraits';
  const imagesOnly = els.importSettingsBtn.dataset.mode === 'images';
  // 5.42: Auswahl sofort verbrauchen - nach einem falschen Kennwort blieb sie stehen, und das nächste „Sicherung laden" holte nur Porträts oder Bilder
  els.importSettingsBtn.dataset.mode = '';
  if (!confirm(imagesOnly ? 'Aus der Sicherung nur die Bilder zurückholen (Porträts und Galerie)? Alles andere bleibt, wie es jetzt ist.' : portraitsOnly ? 'Aus der Sicherung nur die Porträts (und fehlende Figuren) übernehmen? Alles andere bleibt, wie es jetzt ist.' : 'Die Sicherung überschreibt vorhandene Einstellungen und Figuren. Fortfahren?')) return;

  els.importSettingsBtn.disabled = true;
  els.bkInfo.textContent = 'Entschlüssele...';
  try {
    let bundle;
    try {
      bundle = await readEncryptedBackup(await file.arrayBuffer(), password);
    } catch (e) {
      // Große Sicherungen (mit allen Tönen) sprengen auf manchen Handys den
      // Arbeitsspeicher - das sah bisher aus wie ein rätselhafter Fehler.
      if (e instanceof RangeError || /memory|allocation|invalid string length/i.test(e.message)) {
        throw new Error('Die Sicherung ist zu groß für den Arbeitsspeicher dieses Geräts (' + (file.size / 1048576).toFixed(0) + ' MB). Am Tablet oder Rechner laden - oder eine Sicherung ohne „Alle Töne" erstellen.');
      }
      throw e;
    }
    els.bkInfo.textContent = 'Stelle wieder her...';
    if (imagesOnly) {
      const msg = await mergeImagesFromBackup(bundle);
      setBackupInfo(msg, true);
      try { renderFigureList(); } catch (e) { quietErr(e); }
      els.importSettingsBtn.disabled = false;
      return;
    }
    if (portraitsOnly) {
      const msg = await mergePortraitsFromBackup(bundle);
      setBackupInfo(msg, true);
      try { renderFigureList(); } catch (e) { quietErr(e); }
      els.importSettingsBtn.disabled = false;
      return;
    }
    const summary = await restoreBackup(bundle);
    els.bkInfo.textContent = `Wiederhergestellt: ${summary}. Die Seite wird neu geladen.`;
    setTimeout(() => location.reload(), 1200);
  } catch (err) {
    setBackupInfo(err.message, true);
  }
  els.importSettingsBtn.disabled = false;
};

document.getElementById('importImagesBtn').onclick = () => { els.importSettingsBtn.dataset.mode = 'images'; els.importSettingsBtn.click(); };
document.getElementById('galleryCleanBtn').onclick = async () => {
  const info = document.getElementById('galleryCleanInfo');
  const keys = new Set(await dbKeys(STORE_IMAGES).catch(() => []));
  const list = galleryIndex();
  const keep = list.filter(g => keys.has(g.key));
  const gone = list.length - keep.length;
  if (!gone) { info.textContent = 'Alle Galerie-Bilder sind da - nichts zu entfernen.'; return; }
  if (!confirm(`${gone} von ${list.length} Galerie-Einträgen haben kein Bild mehr. Entfernen?`)) return;
  saveGalleryIndex(keep);
  info.textContent = `${gone} leere Einträge entfernt, ${keep.length} Bilder bleiben.`;
};
document.getElementById('importPortraitsBtn').onclick = () => { els.importSettingsBtn.dataset.mode = 'portraits'; els.importSettingsBtn.click(); };

els.saveSettingsBtn.onclick = () => {
  try {
    safeSet('companion_llmProvider', els.llmProvider.value);
    safeSet('companion_apiKey_venice', els.apiKeyVenice.value.trim());
    safeSet('companion_model_venice', els.modelVenice.value.trim());
    safeSet('companion_imageModel', els.imageModel.value.trim());
    safeSet('companion_device1Desc', els.device1Desc.value.trim());
    safeSet('companion_device2Desc', els.device2Desc.value.trim());
    safeSet('companion_d1_ip', els.d1Ip.value.trim());
    safeSet('companion_d2_ip', els.d2Ip.value.trim());
    safeSet('companion_d1_minPos', els.d1MinPos.value);
    safeSet('companion_d1_maxPos', els.d1MaxPos.value);
    safeSet('companion_d1_speedCap', els.d1SpeedCap.value);
    safeSet('companion_d2_minPos', els.d2MinPos.value);
    safeSet('companion_d2_maxPos', els.d2MaxPos.value);
    safeSet('companion_d2_speedCap', els.d2SpeedCap.value);
    safeSet('companion_d1_fastGap', els.d1FastGap.value);
    safeSet('companion_d2_fastGap', els.d2FastGap.value);
    PATTERN_IDS.forEach(p => {
    safeSet(`companion_d1_pat_${p}`, els[`d1pat_${p}`].checked ? 'true' : 'false');
    safeSet(`companion_d2_pat_${p}`, els[`d2pat_${p}`].checked ? 'true' : 'false');
    });
    saveCharacters();
    safeSet('companion_ttsSource', els.ttsSource.value);
    safeSet('companion_elevenKey', els.elevenKey.value.trim());
    safeSet('companion_audioCache', els.audioCacheEnabled.checked ? 'true' : 'false');
    safeSet('companion_callMode', els.callMode.value);
    safeSet('companion_micSense', els.micSenseEnabled.checked ? 'true' : 'false');
    safeSet('companion_veniceOwnPromptOnly', els.veniceOwnPromptOnly.checked ? 'true' : 'false');
    updateTrackVisibility();
    addMsg('system', `Einstellungen gespeichert (${(localStorageBytes() / 1024).toFixed(0)} KB belegt).`);
    els.setupPanel.open = false; // tuck the settings away so the chat is front and center again
  } catch (err) {
    addMsg('system', 'Speichern fehlgeschlagen: ' + err.message);
  }
};

// ---------- Network with retries ----------
// "Failed to fetch" is not an answer from a server - it means the request never
// got there. On a phone that is usually a moment of no connection: a handover
// between WLAN and mobile, a lift, a tunnel. Those pass in a second or two, so
// the sensible response is to wait briefly and try again rather than to give up
// and fall back to a worse voice for the rest of the scene.
//
// Deliberately narrow: only network-level failures are retried. A 401 or a 429
// is a real answer and gets passed straight through - repeating it would only
// waste time and quota.
function isNetworkGlitch(err) {
  return err instanceof TypeError && /fetch|network|load failed/i.test(err.message || '');
}

// Eine hängende Anfrage lief vorher unbegrenzt weiter - der Bildschirm blieb
// dabei völlig stumm. Jede Anfrage bekommt jetzt eine Frist, und ein Abbruch
// durch den Nutzer beendet alle laufenden auf einmal.
const REQUEST_TIMEOUT_MS = 120000;
let inFlight = new Set();

function abortAllRequests() {
  inFlight.forEach(c => { try { c.abort(); } catch (e) { quietErr(e); } });
  inFlight.clear();
}

function isAbort(err) {
  return err && (err.name === 'AbortError' || /abort/i.test(err.message || ''));
}

async function fetchWithRetry(url, options, attempts) {
  const total = attempts || 3;
  let lastError = null;
  for (let attempt = 0; attempt < total; attempt++) {
    const control = new AbortController();
    // Bilder werden nicht mehr bei jeder neuen Antwort mit abgebrochen - sie
    // kamen sonst im laufenden Gespräch nie an. Dafür eine kürzere Frist.
    const isImage = /api\.venice\.ai\/api\/v1\/image\//.test(String(url));
    const isBg = options && typeof options.body === 'string' && options.body.includes('Du führst das Gedächtnis von Figuren');   // Gedächtnis läuft weiter, wenn du schreibst
    if (!isImage && !isBg) inFlight.add(control);
    const limit = (options && options.timeoutMs) || (isImage ? 90000 : REQUEST_TIMEOUT_MS);
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; control.abort(); }, limit);
    try {
      return await fetch(url, Object.assign({}, options, { signal: control.signal }));
    } catch (err) {
      // Ein Abbruch durch die App (neue Nachricht, Stopp) ist kein Fehler. Er
      // wurde bisher als "Keine Antwort innerhalb von 120 Sekunden" gemeldet.
      if (isAbort(err) && !timedOut) {
        const quiet = new Error('abgebrochen');
        quiet.aborted = true;
        throw quiet;
      }
      lastError = isAbort(err)
        ? new Error(`Keine Antwort innerhalb von ${Math.round(limit / 1000)} Sekunden - Anfrage abgebrochen.`)
        : err;
      // Ein Abbruch ist kein Netzwerkaussetzer: noch einmal fragen hieße, noch
      // einmal genauso lange zu warten.
      if (isAbort(err) || !isNetworkGlitch(err) || attempt === total - 1) throw lastError;
      await new Promise(r => setTimeout(r, 600 * (attempt + 1)));
    } finally {
      clearTimeout(timer);
      inFlight.delete(control);
    }
  }
  throw lastError;
}

// ---------- Version ----------
// Shown in the app because "which build am I actually running?" came up often
// enough to be worth answering in one glance - especially when a fix is
// delivered but the old file is still uploaded.
const APP_VERSION = '5.61';
const CHANGELOG = [
  { v: '5.61', date: '2026-12-30', items: [
    'Oben in der Statuszeile steht die Welle mit grünem Punkt, solange sie verbunden ist.',
    '„Bediene bitte die Welle" wirkt jetzt immer: Redet die Figur nur darüber, startet die App ihr Lieblingsmuster. „Welle aus" gilt, bis du sie wieder verlangst.',
    'Eine alte Szene mit anderen Figuren wird jetzt bei jedem neuen Gespräch weggelassen. Was du selbst in die Szene tippst, bleibt.',
    'Das Protokoll zählt die Bewegungsbefehle an die Welle mit.',
    'Werkstattbuch entrümpelt: Was 14 Tage nicht mehr vorkam, wird von selbst abgehakt. Harmloses wie „Pulsgurt nicht verbunden" wird nicht mehr eingetragen. Taucht ein erledigter Punkt wieder auf, bleibt er offen.',
  ] },
  { v: '5.60', date: '2026-12-30', items: [
    'Welle im Protokoll: Dort steht jetzt, ob der ESP antwortet, ob du getrennt hast oder die Verbindung von allein abbrach, was zuletzt lief, der Motortest und deine Einstellungen.',
  ] },
  { v: '5.59', date: '2026-12-30', items: [
    'Behoben: Eine Stimme las die ganze Antwort mit allen Namen vor. Ursache war der volle kleine Speicher - die Figuren kamen nicht in die Besetzung. Die App schafft jetzt selbst Platz und holt Figuren dazu, die in der Antwort sprechen.',
    'Speicher: Vorschaubilder werden in Stufen verkleinert, bevor es eng wird. Die Originale bleiben unverändert in der Galerie.',
    'Ein neuer Abend übernimmt keine alte Szene mehr, die nur von anderen Figuren handelt.',
    'Schaltet ElevenLabs eine Stimme ab, bekommt nur diese Figur eine neue. Vorher wechselten alle Figuren auf ein älteres Stimmmodell. Ebenso wechselt eine einzelne Ablehnung durch Venice nicht mehr das Modell der ganzen Sitzung.',
    'Sprechen mehrere Figuren, wartet die nächste jetzt, bis die erste ihren Satz beendet hat. Sie setzt dann direkt nach dem letzten Wort ein, ohne Loch. Das gilt im Gespräch, bei den Karten des Abends, am Lagerfeuer und beim Speed-Dating.',
    'Zwischenlaute hören beim Sprecherwechsel auf und kommen nie von der Figur, die gleich selbst spricht. Nur kurze Einwürfe wie „Oh ja“ dürfen noch knapp ins letzte Wort hineinragen (abschaltbar beim Raumklang).',
    'Die Figuren greifen auf, was die andere gerade gesagt hat, statt aneinander vorbeizureden. Bei den Karten gilt das für neu gezogene.',
    'Bewegungsmuster hat einen neuen Reiter „🔥 Gelernt“: jede gemerkte Bewegung einzeln, zum Abspielen, Benennen und Löschen. Mit Namen können die Figuren sie gezielt abrufen. Dazu die beliebtesten Bewegungen jeder Figur und die Muster aus deinen Aufnahmen.',
    'Die Figuren wissen jetzt, wie so etwas abläuft: ankommen, Rhythmus finden, in Stufen steigern, ausklingen, beim Wechsel kurz innehalten - auch für Bewegungen, die sie selbst erfinden. Neue FapTap-Aufnahmen mit Zuordnung fließen von selbst ein.',
  ] },
  { v: '5.58', date: '2026-12-30', items: [
    'Welle (Eigenbau-Vibrator) jetzt mit allen 7 Motoren und per Bluetooth: Einstellungen → Verbindungen → „Welle hinzufügen“, in der Liste antippen, fertig. Kein WLAN und keine Adresse nötig.',
    'Gekoppelt mit dem Stroker: Jede Fahrt schickt den Puls mit gleichem Tempo durch den Körper. Wählbar: gemeinsam, gegenläufig oder als Echo.',
    'Die Figuren bedienen die Welle komplett: Muster starten und stoppen, einzelne Stellen antippen, Akzente setzen. Beim Hineinschieben läuft der Puls nach innen, beim Herausziehen nach außen.',
    '15 neue Muster und Spielereien: Klopfzeichen, Geheimwort als Morsezeichen, Roulette, Countdown, Duell, Schnurren und dein eigener Herzschlag. Die meisten gehen auch mit dem Edge 2.',
  ] },
  { v: '5.57', date: '2026-12-30', items: [
    'Durchwischen: Das Markenzeichen startet mit ihrer Stimme und beginnt genau dann von vorn, wenn sie es kommentiert. So passt besser zusammen, was sie sagt und was du spürst. Das gilt auch für fertige Aufnahmen.',
    'Neue Vorstellungen kennen den Ablauf ihres Markenzeichens und kommentieren in dieser Reihenfolge.',
  ] },
  { v: '5.56', date: '2026-12-30', items: [
    'Vorstellungen beim Durchwischen sind etwa ein Drittel kürzer, auch der Teil am Schluss. Das spart Stimm-Guthaben. Fertige Aufnahmen bleiben, noch nicht vertonte schreibt „⟳ Alle auf aktuellen Stand“ kürzer neu.',
  ] },
  { v: '5.55', date: '2026-12-30', items: [
    'Durchwischen steht jetzt im Bericht: welche Figur, ob das Markenzeichen am Gerät lief, wie schnell die Stimme kam und wie lange du geblieben bist.',
    '„⟳ Alle auf aktuellen Stand“ schreibt Vorstellungen neu, die noch nie vertont wurden. Dann kommt der Kommentar zum Markenzeichen erst nach der Vorstellung. Fertige Aufnahmen bleiben.',
    'Mila meldet Sitzungen ohne Gespräch nicht mehr als Fehler.',
  ] },
  { v: '5.54', date: '2026-12-30', items: [
    '💘 Durchwischen: Das Markenzeichen läuft jetzt sofort los, wenn eine Figur erscheint, auch während ihre Stimme noch entsteht. Es wiederholt sich, bis sie ausgeredet hat, und klingt dann weich aus.',
    'Sie stellt sich dabei erst ganz normal vor und kommentiert das Markenzeichen danach. Vorhandene Aufnahmen bleiben und kosten nichts neu.',
  ] },
  { v: '5.53', date: '2026-12-30', items: [
    'Ein Knopf statt zwei: „✨ Figuren überarbeiten“ ist jetzt Teil von „⟳ Alle auf aktuellen Stand“. Was die Figur selbst verändert (z. B. ein doppelter Name), zeigt die App am Ende zur Auswahl. Mit „Alles so lassen“ fragt sie nicht wieder.',
    'Zwei bis drei ähnliche Figuren sind in Ordnung. Erst ab der vierten sehr ähnlichen gibt es einen Hinweis.',
  ] },
  { v: '5.52', date: '2026-12-30', items: [
    '💘 Durchwischen wie ein gesprochenes Dating-Profil: Jede Figur erzählt, wer sie ist, was sie mag und wie es mit ihr wäre. Jede fängt anders an und will Eindruck machen.',
    'Ihr Markenzeichen läuft schon mittendrin los, ohne Ansage, und wiederholt sich, solange sie spricht. Sie redet dabei weiter, mit Atem und Lauten.',
    'Fehlt eine Vorstellung oder ist sie veraltet, holt die App sie von selbst, sobald du kurz bei der Figur bleibst. Die nächste Figur wird schon vorbereitet. Mit 🔊 oben schaltest du das ab.',
    'Mit ▶ neben „Markenzeichen“ springst du direkt zu der Stelle, an der es losgeht.',
  ] },
  { v: '5.51', date: '2026-12-30', items: [
    '🧩 Neu unter Figuren → Werkzeuge: „Lücken füllen“. Der Knopf schaut alle Figuren durch und zeigt, welche Charaktere, Vorlieben, Berufe und Welten schon gut besetzt sind und welche noch fehlen.',
    'Du hakst an, welche Lücken gefüllt werden sollen. Die App erstellt dafür neue Figuren und richtet sie ganz ein: Profilbild, Charakterkern, Markenzeichen, Stimme und Vorstellung.',
  ] },
  { v: '5.50', date: '2026-12-30', items: [
    '🃏 Karten des Abends: Die App legt jetzt selbst fest, wer auf welche Karte kommt. Bei drei neuen Karten sind es immer verschiedene Figuren, und wer auf den letzten Karten war, muss warten.',
    'Auch die Themen liegen weit auseinander: eigene Welt, eigenes Spiel, eigene Wendung und neu eine eigene Stimmung je Karte. Was gerade dran war, kommt erst später wieder. Zu ähnliche Karten werden aussortiert und neu gemacht. Dazu zehn neue Welten.',
    '🎙️ Durchwischen: Die Figuren stellen sich ausführlicher vor, und danach kommt ihr Markenzeichen mit Bewegung und Worten. Vorher lief beides gleichzeitig.',
    '🎛️ Markenzeichen sind länger (etwa 15 bis 25 Sekunden) mit Auftakt, Kern und Ausklang und entstehen aus dem Charakter der Figur: natürlich bei Menschen, übernatürlich bei magischen Wesen.',
    '„⟳ Alle auf aktuellen Stand“ kann beides: Es baut Markenzeichen aus (Geste und Satz bleiben) und schreibt die Vorstellungen. Neue Figuren bekommen sie gleich mit.',
  ] },
  { v: '5.49', date: '2026-12-30', items: [
    '✨ Figuren-Prüfung überarbeitet: Lange Markenzeichen sind in Ordnung, und Beschreibungen gelten erst ab 2.500 Zeichen als sehr lang (vorher 1.000).',
    'Steht der Steckbrief (Haare, Größe, Eigenschaften) doppelt in den Notizen, entfernt die App ihn jetzt ohne KI. Der eigentliche Text bleibt Wort für Wort.',
    '🎛️ Markenzeichen werden natürlicher: „⟳ Alle auf aktuellen Stand“ behält Ablauf, Pausen und Länge und baut weiche, echte Bewegungen ein. Neue Markenzeichen entstehen gleich so, und Fahrten laufen weich an und aus.',
    'Weniger Fehlalarme bei „sehr ähnlich“, „gleiche Stimme“ (nur, wenn eine freie da ist), fremden Namen und „kein Mensch“.',
    'In „Figuren überarbeiten“ ist jeder Punkt einzeln wählbar. Neuer Name, deutlicher abheben und Kürzen sind nicht vorab angehakt.',
  ] },
  { v: '5.48', date: '2026-12-30', items: [
    '🖼️ Jede neue Figur bekommt sofort ein Profilbild - egal ob selbst erstellt, aus einer Geschichte oder aus einem Text. Vorher landeten die Bilder nur in der Galerie, und entstanden mehrere Figuren auf einmal, bekam nur die letzte welche.',
    'Figuren aus Geschichten entstehen nach denselben Regeln wie normal erstellte und werden genauso fertig eingerichtet: Charakterkern, Markenzeichen mit Bewegung, Stimme und Bilder.',
    'Wird die App dabei geschlossen, geht es beim nächsten Start weiter.',
    '⟳ „Alle auf aktuellen Stand“ findet Figuren ohne Profilbild: Ein Porträt aus der Galerie wird übernommen, sonst entsteht ein neues.',
  ] },
  { v: '5.47', date: '2026-12-30', items: [
    '⟳ „Alle auf aktuellen Stand“ kennt jetzt auch die neueren Regeln: Aussehen doppelt in den Notizen, zu lange Notizen, falsche Art, fremde Namen, fehlende Zeilen im Charakterkern, eintönige Markenzeichen am Gerät und fehlende Bild-Merkmale.',
    'Behoben: Neue Figuren galten für den Knopf als veraltet und konnten ein neues Markenzeichen und einen anderen Charakter bekommen. Jetzt bleiben fertige Figuren, wie sie sind; Charaktere werden dort nicht mehr umgebaut.',
    'Gleiche Namen und sehr ähnliche Figuren nennt die Liste nur - ändern kannst du sie über „✨ Figuren überarbeiten“.',
    '📤 Klappt das Hochladen eines FapTap-Mitschnitts nicht, versucht die App es nach 1, 3 und 10 Minuten noch einmal und sobald das Netz wieder da ist.',
    'War die Bewegungs-Antwort der KI unlesbar, fragt die App einmal nach, statt bei der alten Bewegung zu bleiben.',
    '🔒 Falsche PIN-Eingaben und die Wartezeit zählen jetzt auch nach dem Neuladen weiter (höchstens eine Stunde).',
  ] },
  { v: '5.46', date: '2026-12-29', items: [
    '🧰 „Werkzeuge für alle Figuren“ aufgeräumt: Alle Namen sind jetzt ganz lesbar. „Aussehen aus Bildern“, „Galerien auffüllen“ und „Sprechproben erneuern“ liegen unter „Selten gebraucht“.',
    'Weggefallen: „Stimmen verteilen“ (steckt in „Alle auf aktuellen Stand“) sowie „Markenzeichen erneuern“ und „Alle Charaktere schärfen“ (überschrieben alle Figuren auf einmal). Für eine einzelne Figur geht beides weiter im Editor.',
  ] },
  { v: '5.45', date: '2026-12-29', items: [
    '🌊 Bewegungen am Rechner geprüft (231 Abläufe): Mitten in langsamen Hüben gab es ab und zu einen Ruck mit gut zweieinhalbfachem Tempo, wenn eine Serie kurzer Hübe am anderen Ende begann. Behoben.',
    '🎐 Zittern und Wellen fahren jetzt erst weich an ihre Startstelle. Vorher riss das Gerät die Strecke mit voller Kraft ab, auch bei „langsam“ und „zart“.',
    '👊 Harte Stöße wiederholen sich nicht mehr hundertfach genau gleich: Nach den ersten Stößen wechseln Tiefe und Tempo leicht. (Aus mit „Natürlich“.)',
    '✂️ Neuer Schalter „Kürzere Anweisung an die KI (Versuch)“ unter Einstellungen → KI-Anbieter & Charakter (Ansicht „Mehr“). Er ist aus; aus bleibt alles wie bisher.',
  ] },
  { v: '5.44', date: '2026-12-29', items: [
    '🗑 Bilder von Figuren, die du früher gelöscht hast, werden jetzt von selbst aus dem Speicher entfernt (höchstens 150 je App-Start). Bilder, auf denen noch jemand anderes ist oder die eine Geschichte benutzt, bleiben.',
  ] },
  { v: '5.43', date: '2026-12-29', items: [
    '💬 Wird eine sehr lange Antwort abgeschnitten, endet sie jetzt mit dem letzten ganzen Satz statt mittendrin.',
    '🎵 Fällt die Musik nach einem Fehler aus, versucht die App es von selbst wieder (nach 1, 3 und 10 Minuten). Nach einem Stilwechsel laufen keine zwei Stücke mehr übereinander.',
    '🗑 Löschst du eine Figur, verschwinden auch ihre alten Porträts und Galerie-Bilder. Bilder, auf denen noch jemand anderes ist, bleiben.',
    '👂 Fragt sie „Soll ich leiser sein?“ oder „Nochmal?“ und du sagst „leiser“ oder „nochmal“, versteht sie das als Antwort - vorher hat die App die Lautstärke geändert oder den letzten Satz wiederholt.',
    '🎬 Ein fertiges Video geht nicht mehr verloren, wenn beim Herunterladen kurz das Netz weg ist.',
  ] },
  { v: '5.42', date: '2026-12-29', items: [
    '👤 Übernimmst du eine Figur als Text, die es schon gibt, behält sie jetzt Bild, Stimme und alles, was sie gelernt hat. Vorher stand die neue Version ohne Porträt da.',
    '💾 Nach einem falschen Kennwort bei „nur Porträts“ oder „nur Bilder“ holt das nächste Laden wieder die ganze Sicherung.',
  ] },
  { v: '5.41', date: '2026-12-29', items: [
    '🔒 Wichtig: „Zu zweit“ und „Wünsche ansprechen“ bleiben jetzt wirklich privat. Bisher konnte das Gespräch danach doch im Gedächtnis der Figuren landen (beim nächsten Spiel, bei einem neuen Gespräch oder beim Schließen der App). Auch die Schlussworte gehören jetzt noch zur privaten Runde.',
    '🔒 Das Kennwort der Sicherung kann nicht mehr ins Protokoll geraten, wenn du es mitten in einer Sitzung speicherst.',
    '🧠 Gedächtnis: Gemerkt wird bei der Figur, die wirklich gesprochen hat - auch nach einem Wechsel. Erinnerungen gelten nicht mehr zu früh als „schon erzählt“.',
    '💬 Tippst du eine andere Figur an, beginnt ein neues Gespräch; das alte wird vorher gemerkt. Dasselbe gilt vor Hörspiel und Abendbegleitung.',
    '👂 Versteht dich genauer: „ich komme aus Berlin“, „das ist halt so“, „ich warte auf dich“ oder „ich halte es nicht länger aus“ lösen nichts Falsches mehr aus.',
    '🎵 Musik: Stilwahl fällt nicht mehr auf Wortteile herein („Spaß“ ist kein Spa), und die Lautstärke folgt sofort.',
    '🔊 Wird eine Stimme mitten im Laden abgeschnitten, speichert die App den halben Satz nicht mehr als fertig ab. Fällt eine doppelte Zeile weg, bleibt ihre Bewegung erhalten.',
    '🖼 Bilder: Bei Geschichten wird auch das zweite Bild nach dem Porträt gemalt. Aus „Pferdeschwanz“ wird kein Schwanz mehr. „Bild dir nichts ein“ löst kein Foto mehr aus. „Bild weg“ löscht nicht mehr das Bild älterer Versionen.',
    '🎬 Video: Ein kurzer Aussetzer im Netz bricht das Warten auf ein bezahltes Video nicht mehr ab.',
  ] },
  { v: '5.40', date: '2026-12-29', items: [
    '🔍 Großer Fehler-Durchgang, erster Teil. Vieles davon fällt nur selten auf, war aber echt.',
    '■ Stopp hält jetzt wirklich alles an - auch beim Ausklingen, bei „Ohne Worte“, im Wisch-Rausch, beim Atem führen und wenn FapTap gerade steuert. Ein einzelnes Wort wirft das Gerät danach nicht gleich wieder an.',
    '🗣 „Nicht so schnell“ und „nicht langsamer“ werden richtig verstanden, vorher zählte nur das letzte Wort.',
    '📶 Hängt die Verbindung zum Gerät oder zur Spracherkennung, wird sie nach wenigen Sekunden neu aufgebaut.',
    '🎤 Das Mikrofon bleibt nach schnellem Auflegen und nach „Atem führen“ nicht mehr offen.',
    '🔄 Geräte-Abgleich: Gelöschte Geschichten und Bilder kommen vom anderen Gerät nicht mehr zurück.',
    '🛎️ Empfang: Sagst du nach dem Plan noch „nein, lieber …“, startet der Abend nicht einfach trotzdem.',
    '📖 Geschichte: Nach einer Pause geht auch die Bewegung weiter, und das Regal spielt immer die angetippte Geschichte.',
    '🌀 Wisch-Rausch: Das Doppelpendel blieb nach einigen Minuten manchmal hängen.'
  ] },
  { v: '5.39', date: '2026-12-29', items: [
    '🧍 Körpermodell: Die App erkennt aus dem Gesprochenen, wie ihr gerade zusammen seid (Hand, Mund, Brüste, Reiten, von hinten, Missionar, Löffelchen), und passt Tempo, Tiefe und Trägheit an. Ein ganzer Körper kann nicht so schnell sein wie eine Hand. Übernatürliche Figuren sind davon frei. Abschaltbar unter Gerät 1.',
    '🤫 Ohne Worte: Oben wählst du jetzt, wie es sich anfühlen soll. „Wie bisher“ läuft genau wie beim letzten Mal. Sonst fährt die App deine FapTap-Mitschnitte im Original ab oder mischt daraus immer neue, ähnliche Abläufe - auf Wunsch mit übernatürlichen Effekten.',
    '🐎 Muster „reiten“ korrigiert: Es war zu schnell, gemessen sind etwa 110 Hübe pro Minute.'
  ] },
  { v: '5.38', date: '2026-12-29', items: [
    '🌊 Natürlichere Bewegungen, gelernt aus deinen FapTap-Mitschnitten: Hübe kommen jetzt in kleinen Serien mit klaren Wechseln, statt dass jeder Hub anders ausgewürfelt wird. Kurze Hübe gehen schneller, schnelle sind gleichmäßiger.',
    '🎬 Fünf neue Muster aus echten Verläufen: „necken_bis_finale“, „reiten“, „von_hinten“, „umschlossen“ und „wechselspiel“. Die Figuren kennen sie, und du findest sie bei den Bewegungen unter „Muster“.',
    '🧠 Auch wenn sich die Figuren selbst etwas ausdenken, kennen sie jetzt die gemessenen Werte echter Bewegungen. Die übernatürlichen Muster bleiben unverändert.'
  ] },
  { v: '5.37', date: '2026-12-29', items: [
    '📺 FapTap-Mitschnitte: Ein bewertetes und kommentiertes Video wird jetzt sofort an Claude geschickt statt erst nach einer Minute. Vorspulen und Pausen werden erkannt und im Mitschnitt vermerkt.'
  ] },
  { v: '5.36', date: '2026-12-29', items: [
    '🃏 Karten des Abends: War die Antwort der KI nicht ganz sauber, kamen bisher still wieder die alten Karten. Jetzt repariert die App solche Antworten, versucht es ein zweites Mal und sagt Bescheid, wenn es nicht klappt. Schon vorhandene Titel kommen nicht doppelt, und schnelles Doppeltippen überschreibt nichts mehr.'
  ] },
  { v: '5.35', date: '2026-12-29', items: [
    '🏖️ Urlaub: Die Tabuzeit unter der Woche ruht bis einschließlich 13.01.2027, danach gilt sie von selbst wieder. Datum änderbar unter Wohlbefinden. Freie Kalendertage, Nachtruhe und Tageslimit bleiben, wie du sie eingestellt hast.'
  ] },
  { v: '5.34', date: '2026-12-29', items: [
    '📈 Puls-Momente: Steigt oder fällt dein Puls deutlich, hält die App die ganze Lage fest (Spiel, Bewegung, letzte Worte) und schreibt sie ins Protokoll. Verändert wird dadurch noch nichts - erst sammeln, dann auswerten. Nie bei „Zu zweit“, „Wünsche ansprechen“ oder Testgesprächen.'
  ] },
  { v: '5.33', date: '2026-12-29', items: [
    '🃏 Karten des Abends sind erfinderischer: Jede Karte mischt eine eigene Welt (Elfenlichtung, SM-Höhle, Traumlandschaft, Wolkenpalast …), ein Spiel und eine Wendung, und die Szene wird greifbarer beschrieben.'
  ] },
  { v: '5.32', date: '2026-12-29', items: [
    '🌍 Wisch-Rausch mit Live-Daten: Erdbeben weltweit, Wind auf der Zugspitze, Wellen der Nordsee, Sonnensturm-Index und Wikipedia-Änderungen steuern das Gerät. Ohne Netz läuft ein Ersatzmuster.',
    '🧬 Zucht-Muster: ❤ macht ein Muster zum Elternteil, die Kinder werden gekreuzt und verändert - so entsteht Neues.',
    '💭 Neu: „Einfach quatschen“ (Spielen → Geführt) - erst mal nur reden, nichts Intimes, kein Gerät. Lenkst du es selbst woanders hin, geht es normal weiter.'
  ] },
  { v: '5.31', date: '2026-12-29', items: [
    '🌀 Neues Spiel „Wisch-Rausch“ (Spielen → Mit Gerät): nach oben wischen für das nächste Muster - Schmetterlings-Chaos, Doppelpendel, Pendelwelle, π, goldene Spirale, Mandelbrot-Zoom, Morsen, Glitch, Drop, Geisterzittern, dein Herzschlag und Schnipsel aus deinen FapTap-Stellen. Mit Farbpuls, Wildheits-Regler und ❤ für mehr davon.'
  ] },
  { v: '5.30', date: '2026-12-29', items: [
    '🔊 Kein Ton-Fehler mehr, wenn Abspielen und Stoppen gleichzeitig kommen (Vorlesen, Spiele).'
  ] },
  { v: '5.29', date: '2026-12-29', items: [
    '🧠 „Charakter schärfen“ berücksichtigt jetzt wirklich, was die Figur mit dir schon erlebt hat (vorher fehlte ihr Gedächtnis dabei still).'
  ] },
  { v: '5.28', date: '2026-12-20', items: [
    '🤲 Natürliche Hübe (Standard an): Tempo schwankt je Hub, oben bleibt der Umkehrpunkt stabil, unten geht es mal tief und mal flacher, runter etwas schneller als hoch, ab und zu kurz oben verweilen - wie in deinen FapTap-Mitschnitten. Zittern und Wellen bleiben unverändert. Abschalten: Geräte-Einstellungen → „Natürliche Hübe“.'
  ] },
  { v: '5.27', date: '2026-12-20', items: [
    '📺 FapTap-Mitschnitte gehen nicht mehr verloren: Ein fertiger Mitschnitt wird sofort auf dem Handy gesichert und beim nächsten Start nachgereicht, falls die App vor dem Hochladen neu lädt oder geschlossen wird (am 20.12. ging so der vierte Mitschnitt samt gesprochenen Kommentaren verloren).',
  ] },
  { v: '5.26', date: '2026-12-20', items: [
    '📏 Hub einrichten repariert: „Ganz hoch" und „Ganz runter" fahren jetzt zügig (gut 1 s für die ganze Strecke) genau an den eingestellten Punkt und bleiben dort stehen. Vorher landete „ganz hoch" zu tief, und die Fahrt brach manchmal kurz vor dem Ziel ab.',
  ] },
  { v: '5.25', date: '2026-12-20', items: [
    '📏 Hub einrichten (oben auf den Verbindungs-Knopf tippen → „Hub einrichten"): „Ganz runter" fährt an den untersten Punkt - Gerät aufsetzen, auf Anschlag schieben, ausrichten; „Ganz hoch" zur Probe. Unterster und oberster Punkt per Schieber, das Gerät fährt dabei gleich an die Stelle.',
    '🤫 Ohne Worte reagiert schneller: Körperwerte nur noch über 5 Sekunden geglättet statt 20.',
  ] },
  { v: '5.24', date: '2026-12-20', items: [
    '🤫 Ohne Worte ruhiger: Puls und Körpergeräusche werden über 20 Sekunden geglättet (im Test sprang der Wert von 0 auf 55 und zurück, der Pulsgurt meldete zwischendurch 187), und jedes Muster läuft mindestens 10 Sekunden, bevor es wechselt - nur fürs Zurücknehmen kurz vor dem Kommen schon nach 5.',
  ] },
  { v: '5.23', date: '2026-12-20', items: [
    '🤫 Neues Spiel „Ohne Worte" (Spielen → Mit Gerät, ganz oben): Zeit einstellen (1-30 min), Start, Handy weglegen, Augen zu. Keine Figuren, keine Stimme, keine Musik - nur das Gerät: erst gemütlich, dann immer mehr, mit viel Abwechslung bis zu den übermenschlichen Bewegungen. Zur eingestellten Zeit sollst du kommen: Puls und Körpergeräusche zeigen, wie weit du bist - zu früh zu hoch, nimmt es etwas zurück, hinterher legt es zu. Großer Knopf „Gekommen" (oder es merkt es an den Körpersignalen), danach klingt es sanft aus. Edge/Welle machen mit.',
  ] },
  { v: '5.22', date: '2026-12-14', items: [
    '🥚 Eigenbau-Welle mit 5 Motoren: die Mulde ist geteilt in linkes und rechtes Ei. Neue Muster „Links-Rechts" (abwechselnd) und „Zickzack" (Welle hinauf, unten abwechselnd links/rechts). Ist im Gespräch vom linken oder rechten Ei die Rede, vibriert nur diese Seite.',
  ] },
  { v: '5.21', date: '2026-12-14', items: [
    '🎯 Edge und Welle folgen dem Gespräch: Ist von den Eiern oder vom Kraulen die Rede, vibriert unten (Mulde/Arm); beim Damm der Damm; bei Po, anal oder Prostata innen (Kopf und Wölbung). „Sanft" oder „fest" im selben Satz bestimmt die Stärke - wie bei Gerät 1, das den Worten folgt.',
    '🎚 Muster gibt es jetzt in Stärken: Figuren können „sanft", „mittel" oder „stark" anhängen (z. B. Brandung stark, Pulskette sanft).',
  ] },
  { v: '5.20', date: '2026-12-14', items: [
    '🌊 Vibrationsmuster, die über den Körper wandern: Bei der Eigenbau-Welle laufen Wellen jetzt echt über alle 4 Motoren (Hoden → Damm → Wölbung → Kopf und zurück). Neu für die Figuren: Brandung, Pulskette (Stöße wandern nach oben, jeder stärker), Anschwellen (immer schneller und stärker), Atem. Funktioniert auch mit dem Edge 2 (zwei Motoren).',
  ] },
  { v: '5.19', date: '2026-12-14', items: [
    '⌨️ Getippte Nachrichten wirken jetzt wie gesprochene: Sie unterbrechen die laufende Stimme und bekommen dieselbe schnelle Antwort (erster Satz spricht schon, während der Rest entsteht). Vorher warteten sie, bis die Figur fertig war - hing die Stimme, blieb die Antwort stumm.',
  ] },
  { v: '5.18', date: '2026-12-14', items: [
    '🚪 Neue Figuren tauchen nicht mehr einfach auf: Wer dazukommt, wird erkennbar eingeführt - es klingelt, ein Schlüssel im Schloss, sie kommt aus der Küche, ruft an, oder eine andere Figur holt sie dazu. Ihr erster Satz sagt, wer sie ist. Figuren dürfen weiterhin selbst jemanden dazuholen.',
  ] },
  { v: '5.17', date: '2026-12-14', items: [
    '📺 FapTap-Brücke verbindet nur noch, wenn du den FapTap-Bildschirm öffnest - nicht mehr ständig im Hintergrund, wenn FapTap gar nicht läuft.',
    '🗣 Missglückte Bewegungsanweisungen wie „halber Weg, halten" werden nicht mehr vorgelesen.',
    '⏱ Die Antwortzeit wird nicht mehr verfälscht, wenn die Stimme hing oder eine Spielrunde von selbst startete (vorher z. B. „67,8 s").',
  ] },
  { v: '5.16', date: '2026-12-14', items: [
    '🌊 Eigenbau „Welle" (Vibrator mit ESP32 und bis zu 4 Motoren): Unter Gerät → Edge die WLAN-Adresse eintragen und „Welle verbinden". Sie wird wie ein Edge gesteuert - die Figuren können sie mit denselben Befehlen einsetzen (Welle hoch, Herzschlag, Necken …). Bauplan, 3D-Dateien und Firmware liegen in der privaten Doku.',
  ] },
  { v: '5.15', date: '2026-12-14', items: [
    '🧴 Aufsatz wählbar: Unter Gerät 1 kannst du einstellen, welcher Aufsatz drauf ist (Eigenbau oder The Handy TrueGrip Gen 2). Das steht dann im Protokoll und im FapTap-Mitschnitt.',
    '🤖 The Handy (Versuch, ungetestet): Statt einer IP „handy:" plus Verbindungsschlüssel ins Feld von Gerät 1 schreiben (z. B. handy:AbC123). Die App steuert das Gerät dann über die Handy-Cloud (API v2, Modus HDSP). Wer eins hat: bitte ausprobieren und Rückmeldung geben.',
  ] },
  { v: '5.14', date: '2026-12-13', items: [
    '🧪 Modelle zum Ausprobieren: Unter Einstellungen → KI & Bilder → Modelle je Aufgabe stehen bei „Gespräch" und „Bewegung" jetzt oben je drei Kandidaten mit ①②③ und kurzer Begründung - je Abend eins testen. Der veraltete Hinweis auf gemma-4 (abgeschaltet) ist raus.',
  ] },
  { v: '5.13', date: '2026-12-13', items: [
    '🗺 Akzente und Satz-Prüfung vertragen sich: Figuren mit englischem oder amerikanischem Akzent dürfen weiter englische Wörter einstreuen („honestly", „really") - die Satz-Prüfung deutscht sie nur bei allen anderen ein. Artikel und Anweisungswörter werden weiter bei allen korrigiert.',
  ] },
  { v: '5.12', date: '2026-12-13', items: [
    '🗣 Sprechproben erneuern (unter Figuren): Jede Figur bekommt 4 saubere deutsche Beispielsätze in ihrem eigenen Ton - der stärkste Schutz gegen Fantasiewörter und gegen Figuren, die alle gleich klingen. Du siehst vorher, was sich ändert, und hakst ab, was übernommen wird.',
    '🧹 „Gedächtnis aufräumen" prüft jetzt auch, was sich die Figuren selbst auf die Karteikarte geschrieben haben („Selbst gelernt").',
    '🧭 Kurzer Steckbrief jeder Figur am Ende der Anweisung (Kern + eine Beispielzeile) - damit sie auch nach vielen Runden noch nach sich selbst klingen.',
  ] },
  { v: '5.11', date: '2026-12-13', items: [
    '🫁 Im Mitschnitt steht jetzt auch deine Atmung bzw. deine Laute (aus den Körpergeräuschen übers Mikrofon, 0-100) neben Bewegung und Puls - alles auf einer Zeitachse.',
    '🧹 Gedächtnis aufräumen: Unter Figuren gibt es den Knopf „Gedächtnis aufräumen“. Er sucht Erinnerungen aus Testgesprächen, Technik-Kram (Mikrofon, App, Einstellungen …) und doppelte Einträge, zeigt sie dir an - gelöscht wird nur, was du angehakt lässt.',
    '🎤 Live-Kommentare im Mitschnitt: Ist im FapTap-Fenster „🎤 Stimme auswerten" an, steht alles, was du während des Videos sagst („das hat mir gut gefallen", „gerade ein bisschen langweilig"), mit Zeitstempel im Mitschnitt und geht so an Claude. Merk-Wörter wie „merken" wirken wie bisher.',
  ] },
  { v: '5.10', date: '2026-12-13', items: [
    '⚡ Vorlauf auch mit nur einer Figur: Der erste Satz wird gesprochen, während der Rest der Antwort noch entsteht. Mit nur einer Figur schreibt das Modell oft ohne „Name:" - dann griff der Vorlauf nie (im Protokoll vom 12.12. mit Luna kein einziges Mal). Jetzt schon.',
  ] },
  { v: '5.09', date: '2026-12-12', items: [
    '❤️ FapTap-Mitschnitt mit Puls: Ist der Pulsgurt verbunden, steht zu jedem Befehl dein Puls mit in der Datei - so sieht Claude, wo es dich wirklich gepackt hat.',
    '💬 Kommentar zum Video: Nach „⭐ Ganzes Video gut" öffnet sich eine Kommentarzeile mit 🎤 Diktieren - was war gut, was nicht. Der Mitschnitt wartet mit dem Hochladen, bis du gespeichert hast (höchstens 15 min), und der Kommentar geht mit an Claude.',
  ] },
  { v: '5.08', date: '2026-12-12', items: [
    '🎲 Neues Bewegungsmuster „unberechenbar": Tiefe, Tempo und Pausen wechseln ständig - mal ein Zucken oben, ein tiefer Zug, kurz Stillstand, ein Zittern, dann wieder schnell. Jedes Mal neu ausgewürfelt. Die Figuren nehmen es, wenn du „unberechenbar", „chaotisch" oder „überrasch mich" sagst (im Test vom 12.12. sprach Luna davon, das Gerät lief aber gleichmäßig).',
  ] },
  { v: '5.07', date: '2026-12-12', items: [
    '🎯 Abgleich messen: Unter Gerät 1 → „Zeitlicher Abgleich" gibt es den Knopf „Abgleich messen". Du hörst drei Klicks im Kopfhörer, das Gerät ruckt bei jedem - schieb den Regler, bis beides genau zusammenfällt, und übernimm den Wert. Die Bewegungen der Figuren laufen dann um genau so viel versetzt.',
    '⚡ Endet dein Satz klar (Punkt, Fragezeichen), geht die Antwort jetzt praktisch sofort los. Sprichst du doch weiter, wird nichts verworfen - dein Nachsatz kommt direkt danach dran. Kostet kein zusätzliches Guthaben.',
  ] },
  { v: '5.06', date: '2026-12-12', items: [
    '💬 Floskeln über mehrere Abende: Die App zählt, welche Wendungen die Figuren immer wieder benutzen. Was in den letzten 14 Tagen mindestens 4-mal kam, sollen sie mit anderen Worten sagen. Testgespräche zählen nicht.',
    '👂 Die Figuren greifen hörbar auf, was du gesagt hast - ein Wort oder Detail aus deinem Satz, natürlich eingebaut.',
    '🫧 Füll-Laute („Hm") kommen von der Figur, die gleich antwortet, und nicht zweimal hintereinander derselbe.',
  ] },
  { v: '5.05', date: '2026-12-12', items: [
    '🧠 Weniger Wiederholungen: Die App merkt sich, welche Erinnerung eine Figur schon erzählt hat. Was heute schon kam, fällt weg; was neulich kam, kommt mit „nicht wieder aufwärmen" nach hinten; was zu deinem letzten Satz passt, kommt nach vorn.',
    '🧪 Sagst du „Das ist ein Testgespräch" (oder „nur ein Test"), merken sich die Figuren nichts aus diesem Gespräch - kein Gedächtnis, kein Selbst-gelernt, kein Tagebuch. Gilt bis zum nächsten neuen Gespräch.',
    '🗣 Dazwischenreden feiner: „mhm", „ja", „genau" während sie spricht heißen „mach weiter" (kein neuer Zug, sie bleibt laut). Ein knappes „Nein!" hält sofort an. Wirst du sie unterbrechen, steht im Verlauf nur, was du wirklich gehört hast.',
    '✍️ Satz-Prüfung vor der Stimme: englische Füllwörter werden eingedeutscht (meanwhile → derweil), Wörter aus den Anweisungen („explizit") gestrichen, „Ein Moderatorin" wird „Eine Moderatorin". Verdächtige Fantasiewörter stehen im Protokoll.',
    '🎬 Regie: Pro Antwort sprechen höchstens zwei (bei vier und mehr Figuren drei) - die Angesprochene zuerst. Dein letzter Satz steht jetzt ganz am Ende der Anweisung.',
    '👥 Überlappende Stimmen seltener: höchstens einmal alle 12 s und auch dann nur manchmal.',
    '〰️ Natürlichere Bewegung: Tempo und Tiefe schwanken langsam (wie eine Hand) statt bei jedem Hub zufällig. Stufenwechsel deutlich spürbar; Zittern bleibt als gezielter Akzent.',
  ] },
  { v: '5.04', date: '2026-12-12', items: [
    '⚡ Schnellere Antwort im Anruf: Nach deinem Satz wartete die App bisher zweimal auf Stille (Scribe und danach noch einmal die volle Sprechpause) - zusammen rund 2 s. Jetzt kommt die Antwort nach etwa 0,8-1 s Stille in Gang.',
    '⚡ Die erste Zeile jeder Antwort ist kurz - so kann die Stimme früher einsetzen.',
    '🗣 Weniger Fantasiewörter und englische Einsprengsel: Sehr unwahrscheinliche Wörter werden jetzt abgeschnitten (min_p 0,05), und der englische Venice-Zusatz-Prompt ist ausgeschaltet (unter KI-Anbieter wieder einschaltbar). Grundlage: der Forschungsbericht „Immersion in der Companion App“.',
  ] },
  { v: '5.03', date: '2026-12-12', items: [
    '📺 FapTap: Jedes Video wird jetzt vollständig mitgeschnitten - jeder Befehl mit Zeit, Position und Dauer, dazu deine 🔥/👍-Stellen. Nach 20 s Pause oder „Brücke aus“ ist der Mitschnitt fertig und geht (mit „Berichte für Claude“) als Datei in dein privates Berichte-Repo. In der App wird daraus nichts automatisch gewichtet.',
    '⭐ Neuer Knopf „Ganzes Video gut“: markiert den laufenden (oder gerade beendeten) Mitschnitt als gutes Video.',
  ] },
  { v: '5.02', date: '2026-12-12', items: [
    '📺 FapTap-Brücke: Läuft Intiface auf demselben Gerät, probiert die App abwechselnd 127.0.0.1 und localhost. Die Meldung zeigt jetzt genauer, was passiert (keine Verbindung / von Intiface getrennt, mit Code) - das steht auch im Protokoll.',
  ] },
  { v: '5.01', date: '2026-12-11', items: [
    '🔐 Kein doppeltes Laden mehr: Der Schnellstart aus 4.95 lud bei einer neuen Version ein zweites Mal - dann wollte die PIN zweimal eingegeben werden. Die App lädt jetzt wieder alles direkt frisch, das dauert beim Öffnen etwas länger, passiert aber nur einmal.',
  ] },
  { v: '5.00', date: '2026-12-11', items: [
    '📺 FapTap-Brücke: In Intiface bei „Add New Websocket Device“ einfach Protocol Type „tcode-v03“ und Device Address „notizen-ssr1“ eintragen - die App meldet sich jetzt mit Name und Adresse gleich an (vorher „-1“ angehängt, das passte nicht zum Formular).',
  ] },
  { v: '4.99', date: '2026-12-09', items: [
    '🗣 Figuren reden natürlicher: Sagst du „Nennt mich nicht …“ (oder „keine Kosenamen“), merkt sich die App das dauerhaft für alle Figuren und nimmt den Namen auch aus ihrem Gedächtnis heraus - vorher kam „Surfbube“ beim nächsten Mal wieder.',
    '🗣 Strengere Sprachregel: richtige Artikel, keine Fantasiewörter, keine Wörter aus den Anweisungen („explizit“, „Marker“), dieselbe Erinnerung und derselbe Spruch nicht jedes Mal.',
    '👥 „Nova : …“ (mit Leerzeichen vor dem Doppelpunkt) wurde nicht als Nova erkannt und von Sommer mitgesprochen - jetzt erkannt und, wenn Nova nicht dabei ist, weggelassen.',
    '🔥 Lagerfeuer: keine Handlungen in Klammern mehr ([rührt im Feuer] wurde sonst mitgesprochen) und keine genauen Messwerte („sieben Minuten und zweiundvierzig Sekunden“, „Puls 74“).',
  ] },
  { v: '4.98', date: '2026-12-09', items: [
    '🎙 Der Umschalter v4 / v4 Turbo (mit „▶ Vergleich“) steht jetzt auch in den Schnelleinstellungen - oben auf die Statuszeile (Gerät · Gurt · 🎧) tippen, also auch mitten im Gespräch.',
  ] },
  { v: '4.97', date: '2026-12-09', items: [
    '🎙 Oben in den Einstellungen: Stimme v4 / v4 Turbo mit einem Tipp umschalten. „▶ Vergleich“ spricht denselben Satz mit einer deiner Figuren erst in v4, dann in v4 Turbo (kostet je etwa 70 Zeichen).',
    '🎙 „v4 Turbo“ gilt jetzt für alle Figuren - vorher bekamen Figuren mit „spricht emotional“ trotzdem das volle v4.',
  ] },
  { v: '4.96', date: '2026-12-09', items: [
    '🧹 Alte Gesprächsprotokolle werden nach 14 Tagen gelöscht - erst wenn Mila sie ausgewertet hat und (falls an) sie an Claude geschickt sind. Die Figuren behalten ihre Erinnerungen, Bilder und Galerien bleiben, ebenso Beziehungen und Werkstattbuch.',
  ] },
  { v: '4.95', date: '2026-12-09', items: [
    '⚡ Schnellerer Start: Die App startet sofort aus dem Speicher und fragt erst danach bei GitHub, ob es Neues gibt (vorher wartete jeder der 20 Programmteile - etwa 5 s). Gibt es eine neue Version, lädt sie auf der Startseite einmal kurz neu.',
    '🧯 Die Meldung „Seite nicht vollständig geladen“ kommt erst nach 12 s statt 6 s - sie erschien bei langsamem Netz, obwohl alles in Ordnung war.',
    '🔥 Lagerfeuer „Feuer ausgehen lassen & merken“: wartet höchstens 40 s, dann ein zweiter Versuch mit dem schnellen Modell (vorher bis zu 5 Minuten ohne Meldung). Alles steht jetzt im Protokoll.',
  ] },
  { v: '4.94', date: '2026-12-09', items: [
    '📤 Berichte für Claude und „Protokoll als Datei“ sind jetzt vollständig - vorher fehlte bei längeren Abenden der Anfang (gekürzt fürs Einfügen in den Chat).',
    '👋 Wer vorher im Gespräch war und nicht mehr in der Besetzung ist, redet nicht mehr mit - am 9.12. schrieb das Modell 7× Zeilen für Nova, die dann verworfen wurden (kostete Zeit).',
  ] },
  { v: '4.93', date: '2026-12-08', items: [
    '🔄 Geräte-Abgleich steht jetzt direkt im Menü links (☰) unter „Sicherung“.',
    '🧹 „Protokoll kopieren“ ist raus (Menü und Verbindungen) - beim Kopieren wurde zu viel abgeschnitten. Nimm „Protokoll als Datei“; die Berichte gehen ohnehin von selbst an Claude.',
    '📤 Berichte für Claude: Der Fehler „GitHub 422 … sha wasn\'t supplied“ beim Hochladen ist behoben - GitHub sah eine gerade angelegte Datei noch nicht; die App wartet jetzt kurz und versucht es noch einmal.',
  ] },
  { v: '4.92', date: '2026-12-08', items: [
    '📞 Anruf: Ein zweiter Tipp direkt nach dem Anrufen legt nicht mehr sofort wieder auf (im Protokoll endete der zweite Anruf zweimal nach 0,5 s, bevor das Mikrofon verbunden war).',
  ] },
  { v: '4.91', date: '2026-12-08', items: [
    '⚡ Empfang: Braucht Odettes Antwort länger als 5 s, fragt die App zusätzlich das schnelle Modell - die erste Antwort gewinnt (im Protokoll waren es 15 s).',
    '⚡ „Beste Antwort“: Die Auswahl zwischen zwei Fassungen darf höchstens 4 s dauern, sonst nimmt die App gleich die erste (bei der Zufallsbegegnung waren es 11 s).',
  ] },
  { v: '4.90', date: '2026-12-08', items: [
    '📞 Empfang: Odette hat jetzt einen Anrufknopf. Tippe 📞 Anrufen - dann hört sie wie im Live-Gespräch über das Handy-Mikrofon (ElevenLabs Scribe) dauernd zu. Du kannst ihr ins Wort fallen; ✕ Auflegen beendet das.',
    '🗣 Dazwischenreden im freien Gespräch: Sie wird schon beim ersten echten Wort deutlich leiser (und schneller). Kommt nichts Sinnvolles (Füllwort, Geräusch), wird sie gleich wieder laut; sagst du etwas, wartet sie mit dem nächsten Satz und antwortet neu.',
    '🎬 Hörspiel: Kleine Tippfehler in Musternamen (z. B. „halbeweg“) werden jetzt erkannt statt übersprungen.',
  ] },
  { v: '4.89', date: '2026-12-08', items: [
    '🎙 Mikrofon-Zähler: Beim Auflegen zählt das Ende jetzt mit - im Protokoll stand sonst „Starts 1, Enden 0“, obwohl alles in Ordnung war.',
    '⏹ Mehrere Stopps kurz hintereinander werden weiter alle ans Gerät geschickt (Sicherheit), stehen aber nur noch einmal im Protokoll.',
    '🎙 Nova Reyes: die Meldung „Stimme Aria nicht gefunden“ entfällt - die App sucht die Stimme selbst aus (Aria, sonst Laura oder Jessica).',
    '🧹 Erfundene Steuerwörter der KI in Großbuchstaben (z. B. <<CITADEL_INVITE>>) werden still entfernt statt als Fehler gemeldet.',
  ] },
  { v: '4.88', date: '2026-12-07', items: [
    '📤 Berichte für Claude gehen jetzt von selbst nach GitHub: nach jedem Abend das vollständige Protokoll mit Gesprächstext (private Runden bleiben „(privat)“), deine „Für Claude speichern“-Stellen und Milas Einschätzung - in dein eigenes privates Repository notizen-berichte, getrennt vom verschlüsselten Abgleich. Kein Kopieren mehr; Claude holt sie sich dort.',
    'Einrichten unter Einstellungen → Geräte-Abgleich → „Berichte für Claude“: im Abgleich-Token zusätzlich notizen-berichte freigeben und „Berichte hochladen“ anhaken. Vor jedem Hochladen prüft die App, dass das Repository privat ist.',
    '✅ Rückmeldung von Claude: Was behoben ist, legt Claude dort ab - die App hakt die Punkte im Werkstattbuch von selbst ab und sagt dir kurz Bescheid.',
    '🖼️ Testabend-Check: „Bilder verstehen: venice-uncensored-role-play“ stand fälschlich auf grün - dieses Modell lehnt Bilder ab (laut deinem Bericht). Jetzt Warnung; Modelle, die einmal Bilder abgelehnt haben, merkt sich die App dauerhaft.',
    '💡 Mila schlägt bei der Auswertung jetzt auch Ideen vor, was man an der App verbessern könnte; sie gehen mit in den Bericht.',
  ] },
  { v: '4.87', date: '2026-12-07', items: [
    '🧪 Testlabor ist jetzt immer im Menü (☰ → Testlabor und in den Einstellungen) - bisher nur, wenn die Versuchsfunktionen an waren, deshalb war der Testabend-Check nicht zu finden. Ohne Versuchsfunktionen zeigt es nur den Check.',
    '🖼️ Bilder verstehen: Kann das eingestellte Modell keine Bilder (Fehler „At most 0 image(s)“), nimmt die App von selbst glm-5-3-flash-uncensored und merkt sich das für die Sitzung. Der Testabend-Check warnt, wenn dort ein Modell ohne Bildsicht eingetragen ist.',
    '🎼 Dirigent: „abgebrochen“ war kein Fehler - er hat nur aufgehört nachzudenken, weil du schon weitergesprochen hast. Steht jetzt als Erklärung im Protokoll statt als Meldung.',
    '📒 Bericht für Claude: Punkte, die seit über 7 Tagen nicht mehr aufgetreten sind, stehen jetzt kurz am Ende unter „Ältere Punkte“ - oben nur, was wirklich aktuell ist.',
    '✅ Im Werkstattbuch als erledigt abgehakt (behoben in 4.87): ResizeObserver-Meldungen, Dirigent „abgebrochen“, Stimme doppelt gemeldet, Bildmodell ohne Bildsicht.',
    '🧹 Weniger Lärm im Bericht: die harmlose Browser-Meldung „ResizeObserver loop“ zählt nicht mehr als Programmfehler, und „Stimme nicht gefunden“ kommt nicht mehr doppelt.',
  ] },
  { v: '4.86', date: '2026-12-07', items: [
    '📌 „Für Claude speichern“: Sag diesen Satz während des Abends (oder tipp ihn, oder tipp oben auf 📌), dann landet eine Markierung mit Uhrzeit und dem, was gerade lief, im Protokoll. Was du danach innerhalb von 25 Sekunden sagst, ist der Grund - es geht nur an Claude, nicht an die Figuren. Geht auch in einem Satz: „Für Claude speichern, das war zu schnell“.',
    'Nur genau dieser Satz löst es aus, damit nichts versehentlich hängen bleibt. Alle Markierungen stehen oben im „Bericht für Claude“. In privaten Runden wird nur die Markierung gespeichert, nicht der Grund.',
    '✅ Testabend-Check im Testlabor (☰ → Testlabor): prüft vor dem Abend Gerät und TCode-Version, weiche Bewegung, Stimme und Modell, ob die Akzente wirken können, Guthaben, Spracherkennung und leise Fehler - mit einer langsamen Probefahrt in die Mitte. Das Ergebnis steht im Protokoll.',
    'Kleinigkeiten: Die Stimmmodelle haben kürzere Namen (passen aufs Handy), und der Hinweis nennt die Kosten je Modell.',
  ] },
  { v: '4.85', date: '2026-12-07', items: [
    '🔌 Gerät meldet seine TCode-Version: Beim Verbinden fragt die App die Firmware (jcfain TCode ESP32 v0.57b) mit „D1" nach ihrer Version - das bewegt nichts. Die Antwort steht im Protokoll.',
    'Spricht das Gerät noch TCode v0.3, schaltet die App „Weiche Bewegung" von selbst aus, weil das Gerät deren Befehle sonst falsch versteht. Kann es v0.4 und die weiche Bewegung ist aus, kommt einmal ein Hinweis, dass man sie einschalten kann.',
  ] },
  { v: '4.84', date: '2026-12-07', items: [
    '🧭 Protokoll mit „WARUM"-Zeilen: Damit sich hinterher erklären lässt, warum etwas so kam, schreibt die App jetzt mit, was sie entschieden hat - ohne Gesprächsinhalte.',
    'Je Antwort: welches Modell, welche Temperatur, wie lang die Anweisung war und welche Teile darin aktiv waren (etwa HÖRSPIEL, HANDLUNGSBOGEN, MEINE NÄHE ZUM HÖHEPUNKT, BESETZUNG ÄNDERT SICH).',
    'Vorausdenken: was vorbereitet war, was erkannt wurde und ob die vorbereitete Antwort genommen wurde. Stimmen: mit welchem Modell und welcher Anweisung (Akzent, Flüstern, atemlos) eine Figur spricht - nur wenn es sich ändert.',
    'Und: Wird während eines Abends eine Einstellung umgestellt, steht das mit altem und neuem Wert im Protokoll. In privaten Runden wird davon nichts notiert.',
    '🎧 Hörspiel-Start robuster: Ist die Sitzung beim Start noch nicht ganz bereit, stößt die App die Geschichte ein paar Sekunden lang erneut an. Läuft sie trotzdem nicht an, steht der Grund im Protokoll.',
  ] },
  { v: '4.83', date: '2026-12-07', items: [
    '🗣️ Akzente und Dialekte deutlicher: Neuer Schalter unter Einstellungen → Stimme: „Leicht" (wie bisher), „Deutlich" (neu Standard) oder „Stark".',
    'Hat eine Figur in ihrer Stimmbeschreibung einen Akzent (etwa „French accent") oder in den Notizen „russischer Akzent", bekommt ihre Stimme bei v3 und v4 die Anweisung, ihn zu sprechen - bei „Stark" kräftig. Der Erzähler bleibt neutral.',
    'Die Figuren streuen außerdem mehr Wörter aus ihrer Sprache oder ihrem Dialekt ein („chéri", „non?", „da", „nu", „oida") und haben kleine typische Eigenheiten im Satzbau - charmant, keine Parodie und keine Lautschrift, damit die Stimme nicht stolpert.',
  ] },
  { v: '4.82', date: '2026-12-07', items: [
    '🎙️ Stimmkosten nach Modell: Die App zählt jetzt, wie viele Zeichen mit welchem ElevenLabs-Modell gesprochen wurden, und rechnet die Credits richtig: v4, v3 und Multilingual v2 kosten 1 Credit je Zeichen, v4 Turbo und v3 Conversational nur 0,5.',
    'Unter Ich → Verbrauch steht der Vergleich für die letzten 30 Tage: was es wirklich gekostet hat, was es mit „alles v4" und mit „alles v4 Turbo" gekostet hätte. Auch der Abend und der Bericht für Claude nennen die Credits.',
  ] },
  { v: '4.81', date: '2026-12-07', items: [
    '🎧 Hörspiel fängt von selbst an: Nach dem Start blieb es bisher still, bis du etwas gesagt hast. Jetzt beginnen die Figuren nach dem Planen der Folge sofort zu erzählen.',
    '🛠️ Fehler behoben: War „Sie entscheidet" eingeschaltet, brach seit der Aufteilung (4.78) ein Programmteil beim Start ab - danach fehlten Stummschalten und Hinweise. Behoben.',
    '🧪 Mehr feste Prüfungen: Spiele, Sicherung und Wiederherstellen, Geräte-Abgleich (auch: öffentliches Repository und falsches Kennwort werden abgelehnt), Geschichte und Hörspiel werden jetzt automatisch durchgespielt. Dazu ein Start mit allen Schaltern auf „an" - genau so wäre der Fehler oben früher aufgefallen.',
  ] },
  { v: '4.80', date: '2026-12-07', items: [
    '💶 Kosten je Abend: Unter Ich → Verbrauch steht jetzt, was der letzte Abend gekostet hat - aufgeteilt nach Gespräch, Vorausdenken, Zusatzfassungen, Bewegung und Bildern, dazu die Zeichen für die Stimmen. Frühere Abende lassen sich aufklappen. Ein Abend endet nach 2 Stunden Pause.',
    '⚡ Sparbremse fürs Vorausdenken: Die App merkt sich, wie oft eine vorbereitete Antwort wirklich gebraucht wurde (letzte 30 Runden). Ab 15 Runden bereitet sie nur noch vor, was du tatsächlich sagst - kommt nichts davon vor, gibt es nur noch jede dritte Runde eine einzelne Probe. Ändert sich das, schaltet es von selbst wieder hoch. Im Protokoll steht, wenn es umschaltet.',
  ] },
  { v: '4.79', date: '2026-12-07', items: [
    '🔎 Leise Fehler werden sichtbar: An über 1.000 Stellen fängt die App Fehler ab, damit nichts abstürzt - bisher verschwanden sie dabei spurlos. Jetzt merkt sie sich jede Stelle einmal (mit Anzahl und Version). Zu sehen im Werkstattbuch unter „Leise Fehler“, und sie gehen mit dem „Bericht für Claude“ mit - nur Fehlermeldung und Ort im Programm, nie Gesprächstext.',
    'Harmlose Fälle (z. B. abgebrochenes Abspielen) werden gar nicht erst gemerkt. Die Liste bleibt auf dem Gerät und wird nicht abgeglichen.',
  ] },
  { v: '4.78', date: '2026-12-07', items: [
    '🧱 Unter der Haube aufgeräumt: Die App war eine einzige riesige Datei mit über 40.000 Zeilen. Jetzt liegen Gestaltung (css/app.css) und Programm in 19 Dateien nach Themen (js/01-grundlagen.js bis js/19-start.js) - leichter zu pflegen, Fehler lassen sich schneller finden. Für dich ändert sich nichts.',
    'Ein Ladeschutz sorgt dafür, dass alles in derselben Reihenfolge startet wie vorher. Eine neue Prüfung schlägt an, sobald ein Programmteil beim Laden etwas aus einem späteren Teil braucht - auch bei langsamem Netz.',
    'PIN-Sperre unverändert sicher: Sie steht weiter direkt in der Startdatei und greift, bevor irgendetwas nachgeladen wird. Ohne Netz startet die App wie bisher aus dem Speicher - die neuen Dateien werden dafür gleich mitgespeichert.',
  ] },
  { v: '4.77', date: '2026-12-07', items: [
    '🧹 Aufgeräumte Einstellungen: Oben gibt es jetzt „Einfach“ und „Mehr - alle Feinheiten“. „Einfach“ (Standard) zeigt nur, was man wirklich mal umstellt. Feinschalter wie Modelle je Aufgabe, Bewegungs-Modus, Sprechpause, Musikstil, Vorausdenken, Antwortqualität, Bearbeitungsmodell oder die Spezial-Knöpfe der Sicherung sind ausgeblendet - sie gelten aber weiter mit ihren Werten.',
    'Am Ende jedes Abschnitts steht, wie viele weitere Einstellungen es dort gibt - ein Tipp darauf schaltet auf „Mehr“. Die Suche findet immer alles, egal welche Ansicht.',
    'Der Hinweis zum Raumklang steht wieder direkt unter seinem Schalter.',
  ] },
  { v: '4.76', date: '2026-12-07', items: [
    '🔁 Weiter wie letztes Mal: Auf der Startseite steht oben eine Karte mit deiner letzten Live-Runde. Ein Tipp - und es geht mit derselben Besetzung, derselben Szene, demselben Spiel und denselben Schaltern aus „Bevor es losgeht“ los. Kein Zusammenklicken mehr.',
    'Die App merkt sich das jedes Mal, wenn du ein Live-Gespräch startest. Gibt es eine Figur inzwischen nicht mehr, fällt sie einfach weg. Läuft gerade ein Gespräch, bleibt die gewohnte „Weitermachen“-Karte.',
  ] },
  { v: '4.75', date: '2026-12-07', items: [
    '🎵 Gerät im Takt der Stimme: Wenn eine Figur stöhnt, keucht oder „Jetzt!“, „Tiefer!“, „Fester!“ ruft, macht das Gerät genau in dem Moment einen kurzen, tiefen Akzent und kehrt dann zur laufenden Bewegung zurück. Bei einem tiefen Atemzug gibt es einen langen, langsamen Zug.',
    'Nur wenn sich das Gerät gerade bewegt - im Stand passiert nichts. Höchstens alle 2,5 Sekunden ein Akzent, damit es nicht hektisch wird. Eigene Bewegungsmarker der KI und Wortanker haben Vorrang.',
    'Abschaltbar unter Gerät 1, direkt unter „Gerät folgt den Worten“.',
  ] },
  { v: '4.74', date: '2026-12-07', items: [
    '🧭 Dein persönliches Bewegungsprofil: Die App lernt jetzt getrennt nach Phase des Abends (am Anfang, mittendrin, kurz vor dem Ende), was bei dir wirkt - am Anfang darf etwas anderes gut sein als kurz vor Schluss. Wie bisher nur mit Pulsgurt (Puls bzw. Körpergeräusche und deine 🔥 👍 👎).',
    'Neu gemerkt: welche Bewegung in der Minute vor „Kurz davor“ und „Gekommen“ lief - das stärkste Zeichen überhaupt. Zählt nur mit verbundenem Gerät, Testläufe ohne Gerät bleiben außen vor. Dazu fließen die bei FapTap gemerkten Bewegungen mit ein.',
    'Die Figuren und jetzt auch die Bewegungs-KI bekommen daraus einen kurzen Kompass für die jetzige Phase („mittendrin wirkt langsam mit langem Hub; bis kurz davor gebracht hat dich meist …“). Übersicht unter Auswertung → „🧭 Dein Bewegungsprofil“.',
  ] },
  { v: '4.73', date: '2026-12-07', items: [
    '🖼 Gleiches Gesicht in jedem Bild: Szenenbilder (auch die automatischen an Wendepunkten) malen Figuren mit Porträt jetzt standardmäßig über ihr Porträt als Vorlage - vorher nur, wenn man es in den Einstellungen eigens eingeschaltet hatte; sonst entstand jedes Mal ein etwas anderes Gesicht aus der Beschreibung. Wer es ausgeschaltet hatte, behält seine Wahl (Einstellungen → Bilder → Porträt als Vorlage).',
    'Bei mehr als drei Figuren kommen die drei ins Bild, um die es gerade geht (wer genannt wird und wer zuletzt gesprochen hat) - vorher fiel die App dann ganz auf die Beschreibung zurück.',
  ] },
  { v: '4.72', date: '2026-12-07', items: [
    '✨ Mehrere Fassungen, die beste gewinnt: Die KI schreibt eine Antwort in zwei oder drei Fassungen, und eine Prüf-KI wählt die, die am besten auf dich eingeht, zu den Figuren passt, nichts Früherem widerspricht und sich nicht wiederholt. Fassungen mit Kauderwelsch, Wiederholungen oder Zeilen, die für dich sprechen, fliegen vorher raus.',
    'Einstellbar unter Live → Klang & Atmosphäre → „✨ Antwortqualität“: Schnell (eine Fassung), Ausgewogen (Standard: zwei Fassungen überall dort, wo ohnehin im Hintergrund geschrieben wird - Vorausdenken und Selbstlauf -, neue Nachrichten weiterhin sofort) oder Beste (immer drei Fassungen, dafür etwas längere Wartezeit). Im Protokoll steht jede Wahl mit Begründung.',
  ] },
  { v: '4.71', date: '2026-12-07', items: [
    '⚡ Vorausdenken: Während die Figuren sprechen, schreibt die KI im Hintergrund schon Antworten auf deine drei häufigsten Reaktionen - Zustimmung („ja“, „mehr davon“, „weiter so“, „nicht aufhören“ …), „Kurz davor“ (auch der 🔥-Knopf) und „langsamer“. Sagst oder schreibst du so etwas, kommt die Antwort ohne Wartezeit auf die KI. Alles andere wird wie bisher frisch beantwortet.',
    'Kostet etwas mehr Venice-Guthaben (drei kurze Textanfragen je Antwort), aber kein ElevenLabs-Guthaben: Vertont wird nur, was du wirklich hörst. Abschaltbar unter Live → Klang & Atmosphäre → „⚡ Vorausdenken“. Im Protokoll steht bei jedem Treffer, wie viel Zeit gespart wurde.',
  ] },
  { v: '4.70', date: '2026-12-07', items: [
    '⏱ Antwortzeit wird gemessen: Bei jeder Antwort misst die App, wie lange es vom Ende deines Satzes bis zum ersten hörbaren Wort dauert, und in welchem Abschnitt die Zeit steckt (Sprechpause, Vorbereitung, KI, erster Satz, Stimme). Unter Auswertung → „Antwortzeit“ siehst du den typischen Wert deiner letzten 20 Antworten mit einem Tipp, wo es hakt; im Protokoll steht jede einzelne Messung.',
    '⚡ Schneller zum ersten Wort: Die Anweisung an die KI ist umsortiert - alles, was gleich bleibt, steht jetzt vorne, alles Wechselnde hinten. Venice kann den gleichbleibenden Anfang wiederverwenden statt ihn jede Runde neu zu lesen (vorher blieb die Hälfte gleich, jetzt rund 90 %).',
    '⚡ Sobald du im Gespräch tippst oder zu sprechen anfängst, baut die App die Verbindung zu Venice und ElevenLabs schon auf - beim Absenden fällt diese Wartezeit dann weg.',
  ] },
  { v: '4.69', date: '2026-12-07', items: [
    '🐞 „🔥 Kurz davor“ im Gespräch wirkte nicht mehr richtig: Seit der Lovense-Edge-Einrichtung trugen zwei Knöpfe denselben inneren Namen, und die Kurz-davor-Aufgabe landete beim Knopf „Edge verbinden“ in den Einstellungen. Jetzt sagt „Kurz davor“ der Figur wieder Bescheid, und „Edge verbinden“ verbindet wieder.',
    'Im Hintergrund: Die App wird jetzt nach jeder Änderung automatisch geprüft (Start, alle Seiten, ein Gespräch, Kurz davor, Stopp, Altersprüfung, Sprachbefehle, FapTap und Sicherheitsregeln). Gefunden hat diese Prüfung gleich den Fehler oben.',
  ] },
  { v: '4.68', date: '2026-12-07', items: [
    'Live-Gespräch übersichtlicher: Jede Figur hat jetzt eine eigene Farbe, ein kleines Bild neben ihrer Sprechblase und den Namen darüber. Geflüstertes steht kursiv mit gestricheltem Rand, Erzähltes klein in der Mitte.',
    'Oben in der Leiste siehst du die Besetzung als kleine Bilder; wer gerade spricht, leuchtet golden.',
    '🔥 👍 👎 sind kleiner und stehen nicht mehr unter dem Gerätebalken. 🌙 Augen zu und 🖼 Bild vom Moment findest du jetzt unter ⋯, dadurch ist das Eingabefeld breiter und der Anruf-Knopf größer.',
  ] },
  { v: '4.67', date: '2026-12-07', items: [
    'Spielen neu sortiert: oben Filter-Knöpfe (Alle, Begegnungen, Arcade, Mit Gerät …), die App merkt sich deine Wahl.',
    'Weitermachen & Lieblinge: deine zuletzt und oft gespielten Spiele als große Karten zum Durchwischen, das erste mit Start-Knopf.',
    'Alle Spiele als schlanke Zeilen mit Symbol, kurzer Beschreibung und Pfeil, leichter zu überfliegen.',
  ] },
  { v: '4.66', date: '2026-12-07', items: [
    '🐞 Live-Gespräch: Die Knöpfe 🔥 👍 👎 am rechten Rand lagen über deinen eigenen Nachrichten - jetzt haben sie ihren eigenen Platz.',
  ] },
  { v: '4.65', date: '2026-12-07', items: [
    '🔒 Sicherheits-Runde: Beim Start spricht die App mit keinem fremden Server mehr. Die Schriften kamen bisher bei jedem Öffnen von Google (Google sah dabei deine IP-Adresse) - jetzt liegen sie bei der App. Die 3D-Bibliotheken kamen von einem fremden Server (jsDelivr) - jetzt ebenfalls bei der App, so kann dort niemand fremden Code unterschieben.',
    '🕵 Fremde Dienste (Venice, ElevenLabs, GitHub …) erfahren nicht mehr, von welcher Internet-Adresse die App kommt - vorher schickte der Browser bei jeder Anfrage mit, dass sie von deiner GitHub-Seite stammt.',
    '🔄 Abgleich: Die App prüft jetzt, ob das Abgleich-Repository wirklich privat ist. Ist es öffentlich, hält sie an und sagt Bescheid - auch verschlüsselt soll dort nichts von dir liegen.',
    '🛡 Bilder in Figurendateien werden jetzt immer sicher eingesetzt - eine präparierte Figuren- oder Sicherungsdatei kann keinen fremden Code mehr in die App schmuggeln. Dazu ein paar Schutzregeln, die der Browser selbst durchsetzt (keine Plugins, keine Formulare an fremde Adressen).',
    'Im Feld für die Geräte-Adresse steht als Beispiel keine echte Adresse mehr aus deinem Heimnetz.',
  ] },
  { v: '4.64', date: '2026-12-06', items: [
    '📺 FapTap mit Bewegungs-Balken: Im FapTap-Fenster zeigt ein senkrechter Balken live, was FapTap gerade schickt (unten = ganz tief, oben = Spitze), daneben Tempo, Bereich und Position. Das geht auch ohne verbundenes Gerät - so kannst du erst einmal nur zuschauen und ausprobieren. Was ohne Gerät ankommt, kannst du trotzdem mit 🔥/👍 merken.',
    '„Testbewegung" lässt den Balken 15 Sekunden ein Muster fahren, damit du siehst, wie die Anzeige aussieht - das Gerät bewegt sich dabei nicht, und die Testbewegung wird nie gelernt.',
  ] },
  { v: '4.63', date: '2026-12-06', items: [
    '🐞 FapTap war unter „Spielen" verschwunden (beim Umbau der Spiele-Seite rausgefallen). Die Kachel 📺 FapTap steht jetzt wieder ganz vorn unter „Mit Gerät" - mit der Zahl der gemerkten Bewegungen.',
  ] },
  { v: '4.62', date: '2026-12-06', items: [
    '🎙 Freihändig: Im Anruf wirken kurze Sprachbefehle sofort, ohne auf die KI zu warten. „Pause" hält Stimmen, Selbstlauf und Gerät an, „weiter" macht dort weiter. „Mehr davon" / „genau so weiter" hält das Gerät 90 Sekunden bei dem, was gerade läuft, und merkt sich den Moment als Lieblingsbewegung.',
    '👥 „Wer ist noch da?" / „Wo seid ihr?": Du siehst, wer dabei ist und wo (links neben dir, vorne rechts, hinter dir, ganz nah …), und jede gibt nacheinander einen kurzen Laut von ihrem Platz aus - so hörst du, wo sie ist.',
    '🔊 „Lauter" / „leiser" und „sprich langsamer" / „sprich schneller" stellen Lautstärke und Sprechtempo der Stimmen ein (bleibt gespeichert), „sprich normal" setzt beides zurück. „Nochmal" / „wie bitte?" wiederholt die letzte Zeile. „Hilfe" zeigt alle Befehle.',
    'Die Anrede davor stört nicht („Vera, sprich langsamer"). Wichtig: „Sprich langsamer" gilt nur der Stimme - das Gerät bleibt dabei, wie es ist; ein einfaches „langsamer" gilt weiter dem Gerät.',
  ] },
  { v: '4.61', date: '2026-12-06', items: [
    '🗣🗣 Mehrere Stimmen gleichzeitig: Wirft eine andere Figur kurz etwas ein („oh ja", ein Lachen) oder flüstert dir dazwischen ins Ohr, setzt sie schon ein, während die erste noch ausklingt - die erste wird dabei etwas leiser. Du hörst beide gleichzeitig von ihren Plätzen, eine nah, eine weiter weg. Längere Zeilen fallen sich nur ab und zu kurz ins Wort.',
    'Die Figuren wissen davon und setzen solche kurzen Einwürfe bewusst ein. Abschalten: Live → Klang & Atmosphäre → „Stimmen dürfen sich überlappen" (nur mit Raumklang). „Stopp" und Dazwischenreden halten auch die ausklingende Stimme an.',
  ] },
  { v: '4.60', date: '2026-12-06', items: [
    '🎙 Die Stimme hört auf dich: Neben dem Gerät zählen jetzt auch dein Puls (Pulsgurt), dein Atmen und Stöhnen (Mikrofon) und wie du sprichst. Redest du schnell und drängend („komm schon", „jetzt", „ja ja ja"), wird sie drängender; sagst du „leise", „sanft" oder „langsam", spricht sie eine Minute lang weich, gehaucht und etwas langsamer. Was sich ändert, steht im Protokoll.',
    '✋ Ins Wort fallen: Bei „warte" oder „Moment" hält sie sofort an und antwortet mit einem leisen „Hm?" von ihrem Platz aus. Redest du, während sie spricht, wartet die App kürzer auf dein Satzende - die Antwort kommt schneller.',
    '🌬 Einatmen vor dem Sprechen: Ab und zu holt die Figur hörbar kurz Luft, bevor sie anfängt - öfter, wenn eine andere Figur übernimmt; bei hoher Erregung zittriger. Nur mit den neueren ElevenLabs-Stimmen (v3).',
    '🎧 Raumklang: Wer weiter weg steht („geht ans Fenster", wer gerade nicht das Gerät führt), klingt jetzt etwas dumpfer und halliger - die Entfernung ist besser zu hören.',
    '🐞 „Atmen und Stöhnen im Takt" ließ sich nie einschalten (zwei Schalter hatten dieselbe Kennung), und „Atmen in der Stille" ging über den falschen Weg nicht aus. Beide Schalter sind jetzt getrennt.',
  ] },
  { v: '4.59', date: '2026-12-06', items: [
    '↩ Sylvaras 3D-Modell von Claude ist wieder raus: Die 3D-Ansicht läuft wie vor 4.58. Falls es schon geladen war, wird es entfernt und Sylvara bekommt wieder ihre bisherige Darstellung.',
  ] },
  { v: '4.58', date: '2026-12-06', items: [
    '✨ Sylvara in 3D: Claude hat sie in Blender gebaut (Elfe, lange blonde Haare, Elfenohren, grüne Augen, smaragdgrünes Seidenkleid). Öffnest du bei Sylvara die 3D-Ansicht, wird sie beim ersten Mal automatisch geladen (später wieder unter 🧍 3D-Modelle → „✨ Sylvara (von Claude) laden") - sie wird geladen und Sylvara zugeordnet. Sie blinzelt, bewegt beim Sprechen die Lippen und ihre Hand folgt dem Gerät. Sie bleibt immer angezogen und erscheint nur in der normalen 3D-Ansicht, nicht im Zimmer mit Stellungen.',
  ] },
  { v: '4.57', date: '2026-12-06', items: [
    '✨ Figuren überarbeiten: Jede Figur wird sofort gespeichert, sobald sie ihr ✓ hat. Am Ende wird der Knopf zu „Fertig ✓ - Schließen" und schließt das Fenster mit einem Tipp. Neu geprüft wird beim nächsten Öffnen.',
  ] },
  { v: '4.56', date: '2026-12-06', items: [
    '✨ Neuer Knopf „Figuren überarbeiten" (Figuren → Werkzeuge für alle Figuren): prüft alle Figuren nach neun Regeln - eigener Name, in den Notizen nur der eigene Name, kein doppeltes Aussehen in den Notizen, kurze Notizen, unverwechselbar, richtige Art (z. B. Fae statt Mensch), Charakterkern, eigene Stimme, lebendiges Markenzeichen am Gerät. Er zeigt erst, was bei welcher Figur nicht passt; überarbeitet wird nur, was du abhakst. Wesen und Vorlieben bleiben.',
    'Dieselben neun Regeln gelten ab jetzt für jede neu erzeugte Figur - sie kennt die vorhandenen Figuren und hebt sich von ihnen ab. Markenzeichen am Gerät bestehen nicht mehr nur aus Fahren und Halten.',
    '🛎️ Die Empfangsdame heißt jetzt Odette - Liora gibt es schon als deine Figur.',
  ] },
  { v: '4.55', date: '2026-12-06', items: [
    '📄 Der Figuren-Export speichert jetzt eine Datei (figuren-DATUM.txt unter Downloads) statt zu kopieren - beim Einfügen in den Chat wurde der lange Text abgeschnitten, die Datei kommt vollständig an. Einfach bei Claude als Datei anhängen. Das Alter steht jetzt auch bei „wirkt wie 25" mit drin.',
  ] },
  { v: '4.54', date: '2026-12-06', items: [
    '🌬️ Neues Spiel „Atem führen" (Spielen → Mit Gerät): Das Gerät atmet mit dir - hoch beim Einatmen, runter beim Ausatmen, als weiche Kurve, und ein Kreis auf dem Bildschirm atmet im selben Takt. Es hört deinen Atem übers Mikrofon (sonst über den Pulsgurt) und folgt ihm erst.',
    'Dann führt es dich: „Ruhiger" verlangsamt in kleinen Schritten bis auf 6 Atemzüge pro Minute - gut zum Hinauszögern. „Steigern" zieht bis 30 an. „Folgen" bleibt einfach bei deinem Atem. Es läuft nie weit vor deinem echten Atem her.',
  ] },
  { v: '4.53', date: '2026-12-06', items: [
    '💃 Figuren lernen ihre Bewegungen: Tippst du 🔥 oder 👍, sagst du „genau so", „gefällt mir", „nicht aufhören" - oder steigt dein Puls deutlich -, merkt sich die Figur, die gerade spricht, was das Gerät in dem Moment tat. Ihre besten Bewegungen kennt sie beim nächsten Mal und greift sie auf.',
    '💋 Das Markenzeichen wächst mit: Nach einigen neuen Treffern ersetzt die Figur am Ende der Sitzung einen Teil ihrer Markenzeichen-Bewegung durch das, was bei dir am besten ankam. Im Protokoll steht, was sich geändert hat. In „Zu zweit" und „Wünsche ansprechen" wird nichts gelernt.',
  ] },
  { v: '4.52', date: '2026-12-06', items: [
    '✨ Verwandlung live: Magische und nicht-menschliche Wesen (Elfen, Nymphen, Geister, Schattenwesen …) können sich jetzt mitten in der Szene verwandeln - in Wasser, Nebel, Glut, Schatten mit vielen Händen, Licht oder Ranken. Höchstens einmal pro Szene, an einem Wendepunkt oder wenn du es dir wünschst.',
    'Das Gerät verwandelt sich mit: Jede Gestalt hat ihre eigene übernatürliche Bewegung (Wasser fließt in Wellen abwärts, Schatten greift mit Gegenhüben von überall, Licht flirrt an der Spitze …). Dazu ein kurzer farbiger Schleier auf dem Bildschirm und eine Zeile im Protokoll.',
  ] },
  { v: '4.51', date: '2026-12-06', items: [
    '🛎️ Neu: der Empfang. Auf der Startseite und unter Spielen → Geführt wartet die Empfangsdame (seit 4.56: Odette). Sie fragt dich wie am Telefon, worauf du heute Lust hast, wie viel Zeit du hast und mit wem - macht dir kurze Vorschläge aus deinen Figuren und stellt dann Szene und Besetzung zusammen. Sagst du eine Zeit („in zehn Minuten"), läuft es als „Auf die Minute": die Figuren kennen das Ziel und führen dich genau dorthin.',
    'Sie spielt selbst nicht mit und hat eine eigene Stimme: automatisch eine, die keine deiner Figuren benutzt (am liebsten ruhig und klar statt hauchig). Unter „Ihre Stimme" kannst du sie auch selbst wählen. Sprechen geht übers Mikrofon, Schreiben geht auch.',
  ] },
  { v: '4.50', date: '2026-12-06', items: [
    '🔮 Magische Wesen: Bei den Figuren gibt es den Knopf „🔮 Magisches Wesen" - ein Tipp auf z. B. Nebelnymphe, Sternenwesen, Seegeist, Waldfaunin, Traumweberin, Schattenwesen, Glutsalamanderin, Kristallsängerin, Mondmotte, Gestaltwandlerin oder „🎲 Überrasch mich", und die Figur entsteht samt Stimme, Markenzeichen und Bildern von selbst. Ihr Markenzeichen am Gerät nutzt die neuen übernatürlichen Bewegungen (Welle auf der Welle).',
    '📤 Figuren exportieren: Unter der Figurenliste kopiert ein Knopf alle Figuren mit Name, Stimme, Aussehen, Notizen, Beispielzeilen, Markenzeichen (auch am Gerät) und dem, was sie selbst gelernt haben - zum Einfügen bei Claude.',
    'Die lange Figurenübersicht steht dafür nicht mehr im Protokoll.',
  ] },
  { v: '4.49', date: '2026-12-06', items: [
    '🌊 Übernatürliche Bewegungen - „eine Welle auf der Welle": Der Hub läuft weich über die Strecke, und darauf rollen zusätzlich kleine, schnellere Wellen mit, bei jedem Hub an einer anderen Stelle. So etwas kann keine Hand - genau da liegt die Stärke des Geräts.',
    'Sechs neue Muster, die alle Figuren einsetzen können: wellenhub (kleine Wellen auf dem Hub), huebchen (kleine Gegenhübe mitten im Hub), wellen_hoch und wellen_runter (Wellen nur auf dem Weg nach oben bzw. unten), schwebung (zwei Wellen überlagern sich, die Hübe schwellen an und ab) und uebernatuerlich (wechselt durch alle). Die Figuren greifen besonders bei Magischem, Fremdem oder „mehreren Zungen" dazu - und wenn sie frei wählen.',
  ] },
  { v: '4.48', date: '2026-12-06', items: [
    '☀️ Der Bildschirm geht nicht mehr von selbst aus, solange die App offen und vorn ist - wie bei YouTube. Praktisch z. B. beim FapTap-Spiel, wenn das Handy nur zuhört. Abschalten kannst du das in den Einstellungen unter „☀️ Bildschirm bleibt an". Die Seitentaste schaltet ihn natürlich weiterhin aus.',
  ] },
  { v: '4.47', date: '2026-12-06', items: [
    '📺 FapTap ist jetzt ein eigenes Spiel zum Mitwerten: oben die großen Knöpfe 🔥/👍, darunter „🎤 Stimme auswerten" - dann reicht es zu sagen „das hat mir gefallen", „genau so" oder „merken", ganz ohne Antippen. „Nicht gut" oder „zu schnell" wird nicht gemerkt.',
    '❤️ Ist der Pulsgurt verbunden, zählt er mit: Steigt dein Puls deutlich, während FapTap läuft, merkt sich die App den Moment von selbst. Sagst oder tippst du kurz danach noch „gut", wird derselbe Moment aufgewertet statt doppelt gespeichert. Oben steht, ob Puls und Mikrofon gerade mitwerten.',
    '📖 Die Anleitung zum Verbinden mit Intiface ist jetzt einklappbar - beim ersten Mal offen, danach zugeklappt.',
  ] },
  { v: '4.46', date: '2026-12-06', items: [
    '📺 Bewegungsgefühl von FapTap lernen: Läuft FapTap über die Brücke und fühlt es sich gut an, tippst du im FapTap-Fenster „🔥 Merken" oder „👍 Gut". Die App merkt sich die letzten Sekunden - Rhythmus, wechselnde Hublängen, wie schnell es hoch und runter geht - und die Figuren können das später selbst als Bewegung „gelernt" einsetzen. Abgespielt wird jeder Zug als weiche Kurve (anfahren, Schwung, abbremsen), nicht als Zickzack. 🔥 kommt doppelt so oft dran wie 👍.',
  ] },
  { v: '4.45', date: '2026-12-06', items: [
    '📺 FapTap mit zwei Geräten: FapTap und Intiface können auf dem Tablet laufen, diese App auf dem Handy - ohne geteilten Bildschirm. Im FapTap-Fenster unter „Wo läuft Intiface?" die WLAN-Adresse des Tablets eintragen.',
  ] },
  { v: '4.44', date: '2026-12-06', items: [
    '📺 FapTap auf deinem Gerät (Versuch): Unter Spielen → „FapTap". FapTap schickt die Bewegungen an die App Intiface Central, diese App reicht sie per WLAN an Gerät 1 weiter - mit deinen Grenzen und deinem Tempolimit. So laufen FapTap-Videos (auch die dort per Link geskripteten) ohne Kabel und ohne Download. Einrichtung steht im Fenster. Solange FapTap steuert, macht die App selbst keine Bewegungen.',
  ] },
  { v: '4.43', date: '2026-12-06', items: [
    '📻 Wochenrückblick besser geschrieben: statt eines langen Wortschwalls mit einem Dutzend Figuren und schiefen Wörtern jetzt die 3 bis 4 spannendsten Dinge der Woche, klar und lebendig erzählt, kurze Sätze, nur echte Namen, nichts dazuerfunden. Keine Regieanweisung mehr am Anfang („*Samtige Stimme …*"). Der Rückblick dieser Woche wird einmal neu erzeugt.',
    'Startseite: „Letzte Sitzung" heißt jetzt „Letzte Sitzung mit Pulsgurt" - dort stehen nur Sitzungen mit Gurt (deshalb das alte Datum).',
  ] },
  { v: '4.42', date: '2026-12-06', items: [
    '📹 Zufallsbegegnung als schneller Dialog: Die Figuren sprechen dort jetzt in kurzen Happen (höchstens 3 kurze Zeilen) statt in langen Blöcken - das lädt schneller, und deine Antwort kommt viel öfter dazwischen. Sagst du nichts, reden sie in kurzen Stücken weiter.',
    '💖 Deine Likes lernen mit: Wischst du in der Zufallsbegegnung nach rechts („gefiel mir") oder links („nicht meins"), und deine 🔥 👍 👎 auf Bild oder Video, merkt sich die Figur das auf ihrer Karteikarte und passt sich an.',
  ] },
  { v: '4.41', date: '2026-12-06', items: [
    '🔥 Lagerfeuer verständlicher: Bisher waren alle Figuren angehakt - im Protokoll saßen 31 am Feuer, und es wurde Wortsalat. Jetzt sind 4 zufällige vorausgewählt, höchstens 6 dürfen ans Feuer. Die Figuren müssen aufeinander eingehen und beim Thema bleiben, mit etwas ruhigerer Kreativität.',
    'Das Lagerfeuer-Gespräch steht jetzt im Protokoll (Zeilen mit 🔥) - so kannst du es mir schicken.',
  ] },
  { v: '4.40', date: '2026-12-06', items: [
    'Doppelt vorgelesen: Den ersten Satz spricht die Figur schon, während der Rest noch geschrieben wird. Stand er in der fertigen Antwort minimal anders da (anderes Satzzeichen, Sternchen, Anführungszeichen), wurde er ein zweites Mal vorgelesen. Der Abgleich ist jetzt tolerant - auch leicht umformulierte Sätze werden erkannt und nicht wiederholt.',
    'Im Protokoll steht jetzt eine kurze Übersicht aller Figuren mit Geschlecht, Alter und Stimme („Alle Figuren & Stimmen").',
  ] },
  { v: '4.39', date: '2026-12-06', items: [
    '🧠 Figuren lernen selbst: Nach jeder Begegnung schreibt jede Figur auf ihre Karteikarte, was bei dir gut ankam und was weniger - aus deinen Worten, deinen 🔥 👍 👎 (jetzt auch ohne Pulsgurt) und dem, worauf du eingestiegen bist. Beim nächsten Mal lebt sie ihr Wesen entsprechend aus, ganz natürlich, ohne es aufzuzählen. Auf der Rückseite der Karte steht „Was sie bei dir gelernt hat". „Zu zweit" und „Wünsche ansprechen" bleiben privat.',
    'Tagebuch und der Knopf „Erinnern" sind weg - gemerkt wird automatisch.',
    '✨ Neue Figur aus deiner Beschreibung ist jetzt komplett fertig: Charakterkern, Markenzeichen samt Bewegung am Gerät, Tonfall, Stimme und Bilder richtet die App im Hintergrund selbst ein. Du musst nichts mehr einstellen.',
  ] },
  { v: '4.38', date: '2026-12-06', items: [
    '🎧 Hörspiel und Abendbegleitung als schneller Dialog: Läuft die Geschichte von selbst weiter, sprechen die Figuren jetzt in kurzen Happen (höchstens 3 kurze Zeilen) statt in langen Blöcken mit bis zu 8 Zeilen. Das lädt schneller, und wenn du etwas sagst oder schreibst, passt es viel öfter dazwischen und sie gehen gleich darauf ein. Hörst du nur zu, reden sie einfach weiter.',
  ] },
  { v: '4.37', date: '2026-12-06', items: [
    'Gerät bleibt bei deinem Wunsch: Sagst du „schneller" oder „härter", gilt das Tempo 90 Sekunden lang als Untergrenze. Im Protokoll setzte die Figur kurz danach ihre eigenen, langsameren Werte - die Stimme wurde härter, das Gerät langsamer. Jetzt dürfen Figur, Bewegungs-KI und „Lebendige Bewegung" nur noch gleich oder schneller werden. „Langsamer", „Stopp" oder ein Höhepunkt heben das wieder auf. Im Protokoll steht dann „Tempo-Boden".',
    'Stumme Stimme: Lässt das Handy den Ton gerade nicht abspielen (z. B. Bildschirm aus oder Vorhang zu), ging der Satz bisher still verloren, und erst nach dem nächsten Tippen sprach sie wieder. Jetzt steht der Grund im Protokoll, die App versucht es erneut und zeigt „Kurz auf den Bildschirm tippen" - dann spricht sie genau diesen Satz.',
  ] },
  { v: '4.36', date: '2026-12-05', items: [
    'Schnellere Antworten beim Reden: Sagst du kurz etwas nach („mach weiter", „schneller", „komm schon"), während die Antwort auf deinen letzten Satz noch geschrieben wird, wird sie nicht mehr verworfen und neu angefangen - das kostete im Protokoll bis zu 27 Sekunden. Sie kommt wie geplant, dein Nachsatz wird direkt danach aufgegriffen.',
    'Sprichst du dazwischen, wird die Figur gleich leiser und redet weiter. War es nur eine Kleinigkeit („geil", „ja genau"), wird sie wieder lauter und spricht zu Ende; sonst übergibt sie schneller an die neue Antwort (höchstens 1,5 s statt 3,5 s).',
    'Ist dein Satz klar zu Ende, wird er etwas früher abgeschickt (0,8 statt 1,3 s Pause).',
  ] },
  { v: '4.35', date: '2026-12-05', items: [
    'Karten des Abends werden wilder und verrückter: keine braven Standard-Abende mehr, sondern schräge Orte und Ausgangslagen (Spielshow, Raumschiff, Zeitschleife, Maskenball, Einbruch, Stromausfall …), Wetten, Mutproben, Rollentausch und überraschende Wendungen. Jedes Mal kommen andere Ideen als Funken dazu, mindestens eine Karte darf völlig überdreht sein.',
  ] },
  { v: '4.34', date: '2026-12-05', items: [
    'Direkt ins Gespräch: Beim Durchswipen ist der 💬-Knopf jetzt größer und beschriftet („Gespräch"), und auf jeder Figurenkarte gibt es neben „In die Szene" einen 💬-Knopf. Ein Tipp - und du bist sofort allein mit ihr im Live-Gespräch.',
  ] },
  { v: '4.33', date: '2026-12-05', items: [
    '🎁 Neue Figur, eigens für dich: Nova Reyes (31), Moderatorin der Nachtsendung „Nachtfrequenz". Tiefe, warme Radiostimme, hört jeden Atemzug, gibt das Tempo vor und reicht es dir dann zurück, moderiert Duelle und mag es, wenn du die Augen zu hast. Sie liegt in deinem Figurenarchiv; Bild und Stimme entstehen von selbst, sobald die App läuft. Mit „Du bist auf Sendung" hat sie auch ihr eigenes Markenzeichen am Gerät.',
  ] },
  { v: '4.32', date: '2026-12-05', items: [
    'Fehler behoben: „Ich bin noch nicht gekommen!" wurde als gekommen erkannt, danach machte die App Pause und sperrte. Verneintes („nicht gekommen", „fast gekommen", „bis ich komme") zählt jetzt nie. Die falsche Pause ist aufgehoben.',
    'Wird es doch einmal falsch erkannt: Sag einfach „ich bin noch nicht gekommen" - dann wird die Pause sofort wieder aufgehoben.',
  ] },
  { v: '4.31', date: '2026-12-05', items: [
    'Die Nachtruhe ist ausgeschaltet - die App sperrt nicht mehr ab 0 Uhr. Die Tabuzeit unter der Woche bleibt unverändert. Unter Wohlbefinden kannst du die Nachtruhe jederzeit wieder einstellen.',
  ] },
  { v: '4.30', date: '2026-12-05', items: [
    'Zufallsbegegnung: Statt des Mikrofons gibt es jetzt einen 📞-Knopf. Damit startest du einen richtigen Anruf und redest live mit - auch dazwischen, wie im Live-Gespräch. Nochmal tippen legt auf. Gehst du mit „💬 Ins Gespräch" weiter, läuft der Anruf einfach weiter; beim Schließen wird aufgelegt.',
  ] },
  { v: '4.29', date: '2026-12-05', items: [
    'Dazwischenreden klingt natürlicher: Fängst du an zu sprechen, wird die Figur erst bei einem richtigen Satz und nur ein wenig leiser (nicht mehr fast stumm) und redet weiter, bis ihre neue Antwort fertig ist. Fehlen ihrem Satz nur noch ein paar Sekunden, spricht sie ihn aus; sonst blendet sie sanft aus statt mitten im Wort abzubrechen.',
    'Kurze Zwischenrufe wie „geil", „oh ja" oder „wow" unterbrechen sie nicht mehr: Sie spricht ihren Abschnitt zu Ende und geht danach kurz darauf ein. „Stopp", „warte", „halt" und „Moment" halten sie wie bisher sofort an.',
  ] },
  { v: '4.28', date: '2026-12-05', items: [
    'Ob du gekommen bist, sagst nur du: Die Figuren dürfen jetzt nicht mehr selbst beschließen, dass es vorbei ist („komplett leer", „ich milch dich aus", „ab ins Bett"), solange du es nicht ausdrücklich gesagt hast. Sagst du „mach weiter", „nicht aufhören" oder „bring mich zum Kommen", bleiben sie dran.',
    'Zerlegt die Spracherkennung einen Namen („El na Vance" statt „Elena Vance"), erkennt die App die Figur beim Dazuholen jetzt trotzdem.',
    '„Nicht aufhören" hielt das Gerät an, weil das Wort „aufhören" darin steckt. Jetzt zählen „nicht aufhören", „hör nicht auf" und „ohne Pause" nicht mehr als Stopp.',
  ] },
  { v: '4.27', date: '2026-12-05', items: [
    '„Härter" wirkt jetzt wirklich: Bisher wurde das Gerät dabei nur ein Drittel schneller (z. B. 18 → 24 Hübe pro Minute), und - schlimmer - die App merkte sich das gerade laufende, langsame Tempo als deinen Wunsch. Die Figuren bekamen dann minutenlang „Til wünscht: sehr langsam" vorgegeben, egal wie oft du „härter" gesagt hast.',
    'Rufst du eine Figur, die gerade nicht dabei ist („Felurian rein"), kommt sie jetzt wirklich dazu und spricht mit ihrer Stimme. Vorher schrieb das Modell ihre Zeilen, die App verwarf sie alle als „nicht in der Besetzung" - und du hast nichts von ihr gehört.',
    'Jetzt: „härter", „fester", „heftiger" machen die Bewegung deutlich schneller und länger, „schneller" deutlich schneller. Sagst du es innerhalb einer Minute noch einmal, legt es jedes Mal weiter zu. Und der gemerkte Wunsch zeigt in die Richtung, die du verlangt hast.',
  ] },
  { v: '4.26', date: '2026-12-05', items: [
    'Bewegung folgt wieder dem Gesagten: Setzten die Figuren nur in wenigen Zeilen selbst eine Bewegung (z. B. 1 von 3), lief das Gerät bisher lange gleich weiter - egal, was gerade gesagt wurde. Jetzt füllt in solchen Antworten die Bewegungs-KI die Zeilen ohne eigene Angabe, Satz für Satz passend zu den Worten. Wo die Figur selbst eine Bewegung angibt, gilt weiterhin ihre.',
  ] },
  { v: '4.25', date: '2026-12-05', items: [
    'Wie beim Telefonieren: Im Anruf geht der Bildschirm nicht mehr von selbst aus. Nach 90 Sekunden ohne Berührung wird er stattdessen schwarz (fast so sparsam wie aus) - die Figuren hören dich weiter. Antippen weckt ihn wieder.',
    'Drückst du doch die Seitentaste, läuft der Anruf jetzt über den Hintergrund-Ton weiter, und die eigene Spracherkennung (ElevenLabs) verbindet sich bei einer Trennung auch bei ausgeschaltetem Bildschirm neu. Mit „Android/Google" als Erkennung geht das nicht - Android stoppt sie im Hintergrund.',
    'Im Protokoll steht jetzt alle 30 s, ob im Hintergrund Mikrofon und Erkennung noch laufen - falls es doch einmal hängt, sieht man, woran.',
    'Abschalten unter Live → Einrichtung: „📞 Im Anruf geht der Bildschirm nicht aus".',
  ] },
  { v: '4.24', date: '2026-12-05', items: [
    'Duell aus dem Gespräch: In manchen Abenden schlägt eine Figur von selbst ein Duell vor („Ich gegen Élodie - und du entscheidest"). Sagst du ja, läutet sie es ein und es läuft wie das Duell-Spiel, mit Glocke und Zügen. Sagst du nein, ist es vom Tisch.',
    'Am Ende fragen die beiden, wer gewonnen hat - sag einfach den Namen, keine Kachel nötig. Das gilt jetzt auch im normalen Duell und im Turnier.',
    'Abschalten unter Live → Einrichtung: „⚔ Figuren schlagen manchmal selbst ein Duell vor".',
  ] },
  { v: '4.23', date: '2026-12-05', items: [
    'Atmen in der Stille: Am Anfang jetzt ganz langsam, tief und ruhig - lange ein, lange aus, mit größeren Pausen. Erst wenn es zur Sache geht (Nähe-Regler, Tempo des Geräts), wird es schneller. In den ersten Antworten bleibt es immer ruhig.',
    'Auch das schnelle Atmen bleibt jetzt weich und luftig - nicht mehr rau oder röchelnd. Die neuen Atemzüge werden beim ersten Mal einmalig neu erzeugt.',
    'Kommt über den Dirigenten jemand dazu (z. B. Sylvara), wird sie so lange aufgerufen, bis sie wirklich etwas sagt. Wer gegangen ist (z. B. Fox), bekommt keine Zeilen mehr „von hinten" - vorher schrieb das Modell weiter für sie, und die Neue kam nie zu Wort.',
  ] },
  { v: '4.22', date: '2026-12-05', items: [
    'Bilder an Wendepunkten: Wechselt ihr den Ort (Bar → Schlafzimmer, Lichtung → Hütte) oder kommst du, malt die App ein Szenenbild. Es taucht gedimmt über dem Gespräch auf und verblasst nach ein paar Sekunden wieder - antippen schließt es sofort.',
    'Im Vorhang bleibt es noch dunkler (mit „Bilder im Vorhang" blendet es dort weich über). Höchstens 3 Bilder pro Abend und 5 Minuten Abstand, weil jedes Bild Venice-Guthaben kostet. Abschalten unter Live → Einrichtung: „🖼 Bilder an Wendepunkten".',
  ] },
  { v: '4.21', date: '2026-12-05', items: [
    'Spüren ohne Pulsgurt: Hört das Mikrofon (Einstellung „Körpergeräusche"), dass du immer dichter stöhnst, sagen die Figuren von selbst kurz etwas dazu - auch wenn gerade niemand spricht. Hältst du plötzlich die Luft an, merken sie das.',
    'Bist du über eine Minute ganz still, fragt eine Figur leise nach, ob du noch da bist und alles gut ist (höchstens alle 4 Minuten).',
    'Die App lernt jetzt auch ohne Pulsgurt, wie du kurz vor dem Höhepunkt klingst - nach drei Malen richtet sich das „Kurz davor" nach dir.',
    'Abschalten unter Live → Einrichtung: „🫁 Figuren reagieren von selbst".',
  ] },
  { v: '4.20', date: '2026-12-05', items: [
    'Neu: „Sie rufen dich an". Öffnest du die App, klingelt manchmal eine deiner Figuren an - mit Bild, Klingelton und Vibration. Nimmst du ab, beginnt sie gleich am Ohr und sagt, warum sie anruft.',
    'Drückst du sie weg, merkt sie sich das: Beim nächsten Abend mit ihr ist sie erst ein bisschen eingeschnappt, bis du sie versöhnt hast.',
    'Höchstens alle 4 Stunden und nur, solange die App offen ist. Abschalten unter Live → Einrichtung: „📞 Figuren rufen dich manchmal an".',
  ] },
  { v: '4.19', date: '2026-12-05', items: [
    'Neu auf Start: „🌒 Abend starten". Ein Tipp genügt - deine letzte Besetzung ist da, Kopfhörer und Raumklang sind an, der Anruf läuft, und die Figuren begrüßen dich mit ein, zwei Sätzen, wo ihr gerade seid.',
    'Mit dem kleinen 🌑 auf der Karte stellst du ein, ob dabei gleich der Vorhang zugeht (Bildschirm dunkel). Läuft schon ein Gespräch, fragt die App vorher nach.',
  ] },
  { v: '4.18', date: '2026-12-05', items: [
    '🎭 Heimliche Ziele: Zu Beginn eines Live-Abends bekommt jede Figur verdeckt ein Ziel, passend zu ihrem Charakter und ihren Beziehungen (z. B. dich ganz für sich haben, dich zum Betteln bringen, eine andere eifersüchtig machen, heimlich mit einer anderen flirten). Sie verfolgen es beiläufig. Nach deinem Höhepunkt oder wenn du fragst („verratet eure Ziele"), lösen sie auf, wer was vorhatte und ob es geklappt hat. Abschaltbar im Einrichtungsblatt unter den Regeln. Nicht in „Zu zweit" und „Wünsche ansprechen".',
  ] },
  { v: '4.17', date: '2026-12-05', items: [
    'Atmen in der Stille: Spricht gerade niemand (etwa während die Antwort entsteht), hörst du die Figur, die dir am nächsten ist oder das Gerät führt, ganz nah und leise atmen - ruhig, schneller oder keuchend, je nach Tempo. Sobald jemand spricht, blendet der Atem aus. Nur im Live-Gespräch mit Kopfhörern, Raumklang und ElevenLabs. Abschaltbar im Live-Bereich unter „Atmen in der Stille".',
  ] },
  { v: '4.16', date: '2026-12-05', items: [
    'Geräusche genauer: „Herzklopfen" oder „mein Herz rast" ist jetzt ein Herzschlag statt ein Türklopfen. Klopfen gibt es nur noch an Tür, Fenster oder Wand. Ebenfalls korrigiert: Gläser nur beim Anstoßen mit Gläsern (nicht bei „stößt an dich"), das quietschende Bett nur, wenn es wirklich knarrt (sonst raschelt die Decke), Schritte nicht mehr bei „die Tür geht zu", Hand-Geräusche nicht mehr beim Streicheln über Wange oder Haar, nasse Geräusche nicht mehr bei nassem Gras oder feuchter Luft.',
  ] },
  { v: '4.15', date: '2026-12-05', items: [
    'Raumklang lebendiger: Geht eine Figur während sie spricht irgendwohin (zum Fenster, näher, hinter dich), hörst du sie den ganzen Satz über langsam dorthin gehen statt zu springen. Mehr Stellungswechsel werden erkannt (steigt auf dich, rutscht hinunter, legt sich neben dich, dreht dir den Rücken zu …), und die Figuren sagen bei einem Wechsel eher, wo sie jetzt sind.',
    'Ortswechsel: Wenn es passt, dürfen die Figuren mit dir den Ort wechseln (von der Bar ins Schlafzimmer, von der Lichtung an den See …). Sagen sie es, wechseln Geräuschkulisse und Nachhall sofort, und alle kommen hörbar aus der Ferne an ihre Plätze im neuen Raum.',
  ] },
  { v: '4.14', date: '2026-12-05', items: [
    'Zwischenreaktionen: Während eine Figur länger spricht, reagiert ab und zu eine andere leise von ihrem Platz aus - ein „Mhm", Kichern, ein Seufzer oder ein Laut, der zu dem passt, was gerade passiert. Höchstens alle 25 Sekunden, nur mit ElevenLabs-Stimmen und eingeschalteten Lauten. Ein Laut wird einmal erzeugt und dann gespeichert.',
  ] },
  { v: '4.13', date: '2026-12-05', items: [
    'Vorhang: Die dunkle Fläche „Augen zu" (🌙) zeigt keine Hinweise mehr, nur Warnungen. Im Anruf öffnest und schließt du sie mit der Stimme: „Licht aus" oder „Augen zu" macht dunkel, „Licht an" oder „Augen auf" wieder hell. Als ganzer Satz an die Figuren gemeint („mach das Licht aus und komm her") geht es wie bisher an sie.',
  ] },
  { v: '4.12', date: '2026-12-05', items: [
    'Körper statt Anzeige: Im Live-Gespräch erscheinen nur noch wichtige Hinweise (Fehler, Verbindung, „bereit", Ergebnisse). Kanten, Finale, Tempo und Puls hörst du von den Figuren. Im Protokoll steht weiter alles. Abschaltbar unter Einstellungen → Anzeige → „Ruhiger Gesprächsverlauf".',
  ] },
  { v: '4.11', date: '2026-12-05', items: [
    'Nähe hörbar (Kopfhörer mit Raumklang): Wer gerade das Gerät führt, rückt nah an dich heran und klingt trockener und präsenter. Die anderen treten etwas zurück. Sagt eine Figur selbst, wo sie ist (oben, neben dir, hinter dir …), gilt das wie bisher.',
  ] },
  { v: '4.10', date: '2026-12-05', items: [
    'Lagerfeuer: Die Figuren sind jetzt eine Clique, fast eine kleine Kommune. Sie dürfen miteinander flirten, schwärmen, eifersüchtig sein und etwas miteinander anfangen. Die meisten sind bi, außer ihre Beschreibung sagt etwas anderes. Was am Feuer passiert, bleibt als Beziehung hängen, und es gibt neue Arten: Flirt, verknallt, Affäre, offene Beziehung, Dreiecksgeschichte. Neue Themen: „Wer mit wem?" und „Wer ist auf wen eifersüchtig?".',
    'Die Figuren leben weiter: In der ersten Antwort eines Abends lassen sie durchscheinen, was seit dem letzten Mal zwischen ihnen passiert ist (vom Lagerfeuer oder aus ihren Beziehungen). Ist länger nichts aufgezeichnet, darf eine kleine Begebenheit anklingen. In „Zu zweit" und „Wünsche ansprechen" passiert das nicht.',
    'Im Live-Gespräch darf es zwischen zwei Figuren, die etwas miteinander haben, auch knistern - du bleibst aber im Mittelpunkt.',
  ] },
  { v: '4.09', date: '2026-12-05', items: [
    'Weniger Warten: Die Antwort kommt jetzt Stück für Stück von Venice. Sobald der erste Satz der ersten Figur fertig ist, spricht sie ihn schon, während der Rest noch geschrieben wird. Im Protokoll steht dann „Vorlauf: erster Satz spricht … s nach dem Start". Beginnt die Antwort mit Erzähltext oder einem Bewegungsmarker, läuft es wie bisher.',
  ] },
  { v: '4.08', date: '2026-12-05', items: [
    'Die „Günstigen Stimmen" von Venice sind entfernt (Menüpunkt 🗣 und Zuordnung zu Figuren). Alle Figuren sprechen wieder über ElevenLabs.',
  ] },
  { v: '4.07', date: '2026-12-05', items: [
    'Aufgeräumt (unsichtbar): Die Aufbereitung jeder gesprochenen Zeile (günstige Stimme, Untertitel, Mund und Stellung der 3D-Figur) steht jetzt in einer Funktion statt in vier Schichten. Für dich ändert sich nichts.',
  ] },
  { v: '4.06', date: '2026-12-05', items: [
    'Aufgeräumt (unsichtbar): „Auf die Minute" hängt nicht mehr in acht nachträglichen Ergänzungen um die allgemeinen Spiel-Abläufe (Start, Takt, Gerät, Anzeige, Kommen), sondern wird dort direkt aufgerufen. Für dich ändert sich nichts.',
  ] },
  { v: '4.05', date: '2026-12-05', items: [
    'Das Spiel „Wahrheit oder Pflicht" ist entfernt (Kachel unter Spielen → Mit Gerät und Auswahl im Live-Start). Das Lagerfeuer-Thema „Wahrheit oder Pflicht unter euch" bleibt.',
  ] },
  { v: '4.04', date: '2026-12-05', items: [
    'Aufgeräumt (unsichtbar): Die Spiele-Liste, die Kachel-Untertitel und die Spielbeschreibungen von Versuchung, Im Takt, Auf die Minute und Wahrheit oder Pflicht stehen jetzt an einer Stelle statt in vier nachträglichen Ergänzungen. Für dich ändert sich nichts.',
  ] },
  { v: '4.03', date: '2026-12-05', items: [
    'Aufgeräumt (unsichtbar): Toter Code entfernt - sechs alte Fassungen von Funktionen, die später komplett ersetzt worden waren (Spieleliste, Spielauswahl, Einstellungen, Auswertung, 3D-Modellliste, 3D-Datei wählen), und sechs Funktionen, die nirgends mehr aufgerufen wurden. An der Bedienung ändert sich nichts.',
  ] },
  { v: '4.02', date: '2026-12-05', items: [
    'Sagst du „hol noch jemand dazu" oder „kannst du noch jemand anders reinbringen" (ohne Namen), fragen die Figuren zurück wie unter Freunden: lieber jemand Ruhiges, jemand Härteres oder jemand Verrücktes? Dabei schlagen sie Leute vor, die sie kennen (zum Beispiel vom Lagerfeuer). Deine Antwort - ein Name, „ruhig", „härter", „verrückt" oder „egal" - holt die passende Figur dazu. Vorher rief die Figur selbst jemanden an, dessen Sätze dann verworfen wurden.',
    'Spracherkennung: Die Namen aller deiner Figuren gehen jetzt als Stichwörter an die Erkennung, nicht nur die der Anfangsbesetzung. Vorher wurde aus „Élodie" zum Beispiel „Melodie", wenn sie erst später dazukam.',
    'Dazwischenreden mit Kopfhörern: Die Figur verstummt nicht mehr sofort (das gab bis zu 6 Sekunden Stille). Sie wird leiser und redet weiter, bis deine Antwort fertig ist, dann übernimmt die neue Antwort. Sagst du „Stopp", „warte", „halt" oder „Moment", hält sie wie bisher sofort an.',
    'Rutscht dem Modell ein englisches Bindewort ins Deutsche („while ich …"), wird es ersetzt („während ich …").',
  ] },
  { v: '4.01', date: '2026-12-05', items: [
    'Figuren-Seite aufgeräumt: Die neun Knöpfe für alle Figuren (aktueller Stand, Aussehen, Galerien, Stimmen, Markenzeichen, Charakter-Karte, Beziehungen, Schärfen, Bewegungsmuster) liegen jetzt eingeklappt unter „🧰 Werkzeuge". Die Figuren stehen dadurch gleich oben.',
    'Live-Bühne: Die Raumkarte sitzt jetzt klein oben neben dem Namen der sprechenden Figur und verdeckt keinen Text mehr.',
  ] },
  { v: '4.00', date: '2026-12-05', items: [
    'Aufgeräumt: Die Einstellung „Woher die Bewegungswerte kommen" ist weg. Die App macht es jetzt immer so: Schreibt die Figur Bewegungen in ihren Text, gelten die ab dem ersten Wort. Fehlen sie, leitet ein zweiter Schritt sie ab. Wörter wie „hoch" oder „langsam" setzt das Gerät immer genau zum Wort um. Mit Gerät 2 übernimmt immer der zweite Schritt.',
    'Behoben: Hatte die Figur selbst keine Bewegung geschrieben, aber Wörter wie „hoch" benutzt, fiel die Bewegungs-KI für diese Antwort aus - zwischen den Wörtern lief das Gerät dann einfach weiter. Jetzt springt sie ein.',
  ] },
  { v: '3.99', date: '2026-12-05', items: [
    'Aufgeräumt: Wendungen, Raumkarte, Spielzeug-Wünsche und „Markenzeichen beim Durchswipen" stehen nicht mehr unter Gerät 1, sondern im Einrichtungsblatt vor dem Gespräch (Abschnitt „Regeln & Szene").',
    'Aufgeräumt: Kopfhörer, Mikrofon und Dazwischenreden werden nur noch an einer Stelle eingestellt - im 🎧-Blatt. In den Einstellungen führt ein Knopf direkt dorthin.',
  ] },
  { v: '3.98', date: '2026-12-05', items: [
    'Behoben: Scheiterte eine Antwort im Selbstlauf (etwa bei einem Fehler von Venice), fragte die App sofort wieder und wieder an, bis sie einfror. Jetzt hält der Selbstlauf beim ersten Fehler an.',
    'Aufgeräumt: Nachtjagd und Fotoshooting sind entfernt. Unter Arcade bleiben Versuchung und Im Takt, unter Begegnungen Zufallsbegegnung, Speed-Dating und Durchswipen.',
  ] },
  { v: '3.97', date: '2026-12-05', items: [
    'Spiele im Live-Gespräch: Im Einrichtungsblatt unter „Spiel" gibt es jetzt auch „Auf die Minute" (Zielzeit und Kanten) und „Wahrheit oder Pflicht" (sanft/frech/heiß). Sie laufen mit der Besetzung und Szene, die du gerade eingestellt hast. Die Kacheln unter „Spielen" bleiben als Abkürzung.',
  ] },
  { v: '3.96', date: '2026-12-05', items: [
    'Aufgeräumt: Einziger KI-Anbieter ist jetzt Venice. Die Felder für Anthropic, OpenAI, DeepSeek und OpenRouter sind aus den Einstellungen verschwunden, die Venice-Felder stehen gleich oben.',
  ] },
  { v: '3.95', date: '2026-12-05', items: [
    'Aufgeräumt: Das Spiel „Das Haus" ist entfernt (wurde nicht gespielt). Nachtjagd, Versuchung und Im Takt bleiben.',
    'Aufgeräumt: In den Einstellungen sind die reinen Verweis-Zeilen „Spielregeln", „Gesunder Umgang" und „Figuren-Konfigurator" weg - die Dinge stehen dort, wo sie hingehören (Einrichtungsblatt, Ich, Figuren).',
    'Aufgeräumt: Die alte Kopie index-1.html (Version 1.39) ist aus dem Projekt gelöscht.',
  ] },
  { v: '3.94', date: '2026-12-05', items: [
    '🎯 Das Gerät folgt den Worten: Sagt eine Figur „hoch", „bis zur Spitze", „runter", „zum Schaft", „langsam", „schneller" oder „warte", fährt das Gerät genau bei diesem Wort dorthin bzw. ändert das Tempo. Abschaltbar und zeitlich nachstellbar unter Gerät 1 („Gerät folgt den Worten", „Zeitlicher Abgleich").',
    '🎯 Was die Figur am Gerät ausdrücklich angibt, wird nicht mehr verschoben (vorher landete „zu 850" bei 720 und „ganz runter" in der Mitte). „Langsam" im Text bremst einen zu schnellen Marker. Kleine Schreibfehler der KI („zu 1000", „zuhalten") werden repariert statt verworfen.',
    '🎯 Die KI hatte das Beispiel aus ihrer Anleitung wortwörtlich abgeschrieben (immer dieselbe Folge mit schnellem Zittern) - die Beispiele wechseln jetzt, und abgeschriebene werden verworfen. Die getrennte Bewegungs-KI bekommt jetzt jeden Satz einzeln statt halber Antworten.',
    '🗣 Weniger Wiederholungen: Satzanfänge und Floskeln aller Figuren werden gemerkt und für die nächsten Antworten gesperrt („Da, Til …", „Du bleibst still. Verstanden?"). Bringt eine Antwort nur Wiederholtes, wird sie nicht vorgelesen.',
    '🗣 Deine Worte haben Vorrang: Fragen werden beantwortet statt abgeblockt, ausdrückliche Wünsche aufgegriffen - und hast du „ich will kommen" gesagt und es ist erlaubt, hält dich niemand mehr hin.',
    '🗣 Kauderwelsch wird abgefangen und neu geschrieben statt vorgelesen. Spielansagen („DURCHHALTE-CHALLENGE 3:45 …") werden nicht mehr als Rede vorgelesen - die App sagt die Stufe mit einem Gong an. Gefühlsregungen wie [seufzt] gehen nicht mehr verloren und werden mit v4 hörbar.',
    '🎧 Besserer Klang: Die Spracherkennung nimmt jetzt standardmäßig das Handy-Mikrofon. Das Kopfhörer-Mikrofon schaltet Bluetooth-Kopfhörer ins Telefon-Profil - Ton nur in Telefonqualität und schlechtere Erkennung. Die Namen der Figuren werden der Erkennung als Stichwörter mitgegeben, „äh" fällt weg.',
    '👤 Zweite Ich-Figur: Kommt eine andere Ich-Figur ins Gespräch, tauscht sie jetzt mit der bisherigen (es gibt immer genau ein „Ich"). In der Auswahl steht „(Ich)" dahinter.',
    '💶 ElevenLabs-Guthaben steht im Protokoll und oben unter Verbindungen, Warnung ab 10 %.'
  ] },
  { v: '3.93', date: '2026-12-05', items: [
    '🎙 Spracherkennung (Scribe) mit der offiziellen ElevenLabs-Doku abgeglichen: ein Satz konnte doppelt ankommen (Zwischen- und Endfassung). Jetzt zählt nur die Endfassung, und derselbe Satz innerhalb von 3 Sekunden nur einmal.'
  ] },
  { v: '3.92', date: '2026-12-05', items: [
    '🎙 Eigene Spracherkennung über ElevenLabs Scribe: die App nimmt selbst auf (mit Echounterdrückung) und schickt den Ton laufend an ElevenLabs - das Mikrofon bleibt den ganzen Anruf offen, nichts pausiert mehr, und redest du rein, hält die Figur an. Einstellen oben bei 🎧 → „Kopfhörer & Mikrofon" (Kopfhörer- oder Handy-Mikrofon). Braucht beim ElevenLabs-Schlüssel das Recht „Speech to Text"',
    '🧠 Neue Modelle: Gespräch und Entwürfe auf glm-5-3-flash-uncensored (Venice hat gemma-4-uncensored abgeschaltet), Bewegung auf deepseek-v4-1-flash-1017 (das alte fällt am 23.12. weg) - einmalig automatisch umgestellt. Lehnt Venice ein Modell künftig als abgeschaltet ab, springt der Nachfolger von selbst ein',
    '🗣 Figuren mit „spricht emotional" sprechen mit ElevenLabs v4 (ausdrucksstärker), die anderen weiter mit v4 Turbo',
    '📋 Protokoll: zeigt oben, welche Modelle eingestellt sind und welche tatsächlich geantwortet haben (mit Dauer), und im Verlauf jeden Modellwechsel',
  ] },
  { v: '3.91', date: '2026-12-05', items: [
    '↩ Spracherkennung wieder wie vor 3.89: Android wählt das Mikrofon. „Kopfhörer-Mikrofon" und „Handy-Mikrofon" sind entfernt - Chrome auf Android hat darüber nie ein Wort erkannt',
  ] },
  { v: '3.90', date: '2026-12-05', items: [
    '📞 Dazwischenreden wie im Telefonat: neue Wahl „Kopfhörer-Mikrofon, immer offen" - die App öffnet das Mikrofon deiner Bluetooth-Kopfhörer selbst und lässt es den ganzen Anruf offen (mit Echounterdrückung). Redest du rein, hält die Figur an, sobald zwei Wörter von dir erkannt sind - nicht erst, wenn dein Satz fertig ist',
    '🎧 Oben auf die Statuszeile (Gerät · Gurt · 🎧) tippen → „Kopfhörer & Mikrofon": dort direkt einstellen, wo du die Figuren hörst, womit du sprichst und ob du dazwischenreden willst - wirkt sofort, auch mitten im Anruf',
  ] },
  { v: '3.89', date: '2026-12-05', items: [
    '🎧 Anruf mit Bluetooth-Kopfhörern: die App gibt der Spracherkennung jetzt selbst das Handy-Mikrofon (mit Echo- und Rauschunterdrückung), statt Android wählen zu lassen. Die Kopfhörer müssen dadurch nicht mehr bei jedem Zuhören in den Telefonmodus schalten - Musik und Kulisse sollten nicht mehr aussetzen. Umstellbar unter Einstellungen → „Mikrofon für die Spracherkennung"',
    '📋 Protokoll: zeigt, über welches Mikrofon die Spracherkennung hört und ob das System es stumm schaltet',
  ] },
  { v: '3.88', date: '2026-12-05', items: [
    '🗣 Anruf: deine Antwort ging verloren, wenn sie Wörter aus dem Satz der Figur enthielt („wie kann ich das beweisen" auf „…beweisen, dass du es verdienst") - sie galt fälschlich als ihr Echo. Jetzt zählt als Echo nur, was in derselben Reihenfolge kommt und während sie noch zu hören ist',
    '🎧 Die Hörmuschel des Handys („Headset earpiece") gilt nicht mehr als Kopfhörer',
    '📋 Protokoll: zeigt, ob Musik, Kulisse oder Stimme beim Öffnen des Mikrofons kurz aussetzen, und warum etwas als Echo gewertet wurde',
  ] },
  { v: '3.87', date: '2026-12-05', items: [
    '📞 Anruf mit Bluetooth-Kopfhörern: das Mikrofon bleibt im Anruf durchgehend offen, statt nach jedem Satz neu zu starten - jeder Neustart schaltete die Kopfhörer kurz ins Telefon-Profil um (Lücke, Knacken, abgeschnittene Wörter)',
    '🛡 Wächter fürs Mikrofon: hängt die Spracherkennung (Mikrofon „an", hört aber nichts) oder geht sie unbemerkt aus, startet die App sie selbst neu',
    '🔇 Weniger Fehlauslöser beim Dazwischenreden: unsichere Erkennungen während die Figur spricht zählen nicht mehr, und ihr eigenes Echo aus den Ohrhörern wird früher erkannt',
    '🎧 Körpergeräusche pausieren im Anruf mit Bluetooth-Kopfhörer - zwei Mikrofone gleichzeitig ließen die Spracherkennung taub werden',
    '📱 Bildschirm aus oder kurz in eine andere App: der Anruf endet nicht mehr, die App hört weiter zu, sobald du zurück bist',
    '📋 Protokoll: zeigt jetzt von selbst, welches Mikrofon und welche Kopfhörer erkannt sind, ob Körpergeräusche und Dazwischenreden an sind, wann das Mikrofon an/aus geht, Geräusche ohne Wörter, Fehler und Zähler',
  ] },
  { v: '3.86', date: '2026-10-31', items: [
    '🌐 Sprache Deutsch / English: umschaltbar ganz oben in den Einstellungen und im ersten Schritt der Einrichtung. Auf Englisch sprechen und schreiben die Figuren Englisch, Spracherkennung und Android-Stimme hören bzw. sprechen Englisch, „I came" / „I\'m close" werden erkannt. Einrichtung, Menü und Einstellungs-Gruppen sind fest übersetzt; den Rest der Oberfläche übersetzt die App beim ersten Anzeigen einmal mit der KI und merkt es sich',
  ] },
  { v: '3.85', date: '2026-10-31', items: [
    '🔁 Keine wiederholten Erzählsätze mehr über mehrere Runden: Zeilen, die fast wörtlich (3/4 der Wörter) in einer der letzten vier Antworten standen, werden nicht vorgelesen',
    '👕 Stand der Szene: was im letzten Szenenbild festgehalten ist (Kleidung, Ort, Stellung), gilt auch im Gespräch - keine Figur knöpft mehr ein Hemd auf, das längst weg ist',
    '💋 „Zeigt mal eure Markenzeichen": die App führt sie jetzt nacheinander am Gerät vor, jede anwesende Figur mit ihren Worten dazu (vorher kam nur Text)',
  ] },
  { v: '3.84', date: '2026-10-31', items: [
    '🚀 Erste Schritte: bebilderte Einrichtung in fünf Schritten (Venice, ElevenLabs mit den nötigen Rechten inkl. Musik, Startpaket, Gerät, erster Test) - öffnet sich beim allerersten Start von selbst, sonst ☰ → Erste Schritte; auch Mila („?") kennt sie',
    '🎁 Startpaket fest eingebaut: Vera (bestimmend), Nele (verspielt), Amara (zärtlich), eine Erzählerin und das Beispiel-Ich „Alex" - auch nach dem Löschen der Browserdaten wieder da; Stimmen und Porträts entstehen von selbst, sobald die Schlüssel da sind',
    '💡 Mehr Eigeninitiative: jede Antwort bringt etwas Neues; tritt das Gespräch auf der Stelle (Antworten ähneln sich, du antwortest nur kurz), ergreift eine Figur deutlich die Initiative - Spiel, Geständnis, Ortswechsel, Herausforderung',
    '🎛️ Ruhige Zone in Gruppen: sprechen mehrere Figuren kurz nacheinander, springt die Hülse nicht mehr zwischen oben und Mitte - der Bereich wandert höchstens ein Stück, Tempo und Art bringt jede Figur weiter selbst mit',
    '🧹 Nach „Zu zweit" und „Wünsche ansprechen" werden Szene und Besetzung wiederhergestellt (vorher stand die Paar-Szene noch im nächsten Spiel)',
    '🧪 Der Bewegungsgenerator der Firmware ist jetzt eine Versuchsfunktion: im Standard aus, nur über „Versuchsfunktionen …" ganz unten in den Einstellungen - mit Notiz, was auf Geräteseite fehlt',
    '🛠 Figuren übernehmen (Textblock): Markenzeichen, Bewegung dazu und Charakterkern gingen dabei verloren - behoben',
  ] },
  { v: '3.83', date: '2026-10-30', items: [
    '❤️ Pulsgurt: die ersten 20 s nach dem Verbinden werden nur angezeigt, nicht ausgewertet, und unplausible Sprünge (mehr als 35 Schläge) zählen erst, wenn sie sich bestätigen - vorher löste der Unsinn direkt nach dem Anlegen „wie kurz vor dem Kommen" aus',
    '🛠 Generator-Profile: die Tabelle im Testlabor ist jetzt editierbar - du stellst die Profile im Gerät nach Gefühl ein und trägst dieselben Werte hier ein; mit Haken „Zufall" für Profile, bei denen im Gerät die Random-Haken an sind (die nutzt die App nur für ruhige, lebendige Strecken)',
  ] },
  { v: '3.82', date: '2026-10-30', items: [
    '📞 Anruf: beim abwechselnden Sprechen geht das Mikrofon erst auf, wenn die Figur wirklich fertig gesprochen hat (vorher schon, sobald der Text da war - dann schnitt jedes Geräusch ihr das Wort ab). Was du sagst, während sie noch spricht, wird nicht geschickt',
    '📞 Anruf mit „dazwischenreden": unterbrochen wird erst ab drei echten Wörtern oder einem klaren „stopp/warte/halt/Moment" - nicht mehr bei jedem aufgeschnappten Laut',
  ] },
  { v: '3.81', date: '2026-10-30', items: [
    '🔎 Gefunden: Profile, die die App ins Gerät schreibt, kommen dort nie an (der Browser blockt es) - darum waren alle Stufen der Tempo-Leiter gleich und die Phasen ohne Wirkung',
    '🛠 Neu: fünf feste Profile, die du einmal auf der Geräteseite einträgst (Tabelle im Testlabor). Die App schaltet nur noch um und wählt für jede Welle das passende Profil - passt keins, fährt die App selbst',
    '🧪 Testlabor: Phasen- und Tempotest entfernt (ohne Schreiben nicht machbar), „Die fünf Profile im Gerät" und „Übergänge" bleiben',
  ] },
  { v: '3.80', date: '2026-10-30', items: [
    '🧪 Testlabor aufgeräumt: geklärte Tests und alte Antworten entfernt - übrig sind nur, was noch offen ist: Welle oben starten, die fünf Muster, die neue Tempo-Leiter und Übergänge mit der neuen Logik',
    '⚡ Tempo-Leiter: zeigt, bis zu welchem Tempo der Generator sauber läuft - das Ergebnis wird als schnellster Hub übernommen',
  ] },
  { v: '3.79', date: '2026-10-30', items: [
    '🔊 Durchswipen: keine zwei Stimmen mehr gleichzeitig - eine Vorstellung, die noch erzeugt wurde, als du schon weitergewischt hast, wird nur aufbewahrt und nicht mehr abgespielt',
    '🔊 Durchswipen mit ElevenLabs: fehlt der Ton einer Vorstellung (nur der Text ist da, z. B. vom anderen Gerät), springt nicht mehr die Android-Stimme ein - beim Wischen bleibt es still, auf 🔊 wird der Text einmal vertont',
  ] },
  { v: '3.78', date: '2026-10-30', items: [
    '〰️ Weichere Übergänge beim Generator: eine laufende Welle hält jetzt am Umkehrpunkt an (nicht mehr mitten im Hub), eine laufende App-Fahrt darf erst zu Ende fahren, und die Fahrt zum Start der neuen Welle beschleunigt und bremst wie eine Sinuskurve',
    '〰️ Vom Generator zurück zur App: kurze Ruhe am Umkehrpunkt, bevor die App übernimmt - vorher ignorierte das Gerät die ersten Befehle oder stoppte ruckartig',
    '🧪 Testlabor: neuer Test „Welle oben starten" (Startphase ±90°) - startet die Welle am Umkehrpunkt statt in voller Fahrt in der Mitte; das Ergebnis wird übernommen',
    '🧪 Testlabor: neuer Test „Voller Ausschlag" und oben auf der Seite Knöpfe zum Anfahren von 0/25/50/75/100 %',
    '🧪 Fehler behoben: „Profile einzeln" spielte gar nicht die fünf Muster, weil der Generator die Plätze vorher überschrieben hatte - jetzt werden sie vor dem Test frisch geschrieben',
    '⚡ Generator darf mehr: Zittern bis 120 ms je Hub (vorher 170), Wellen bis 110 ms, feinere Abtastung bei schnellen Wellen',
    '🧪 Grenzen-Test: klare Erklärung, warum das Lesen der Geräte-Grenzen von der Webseite aus nicht geht',
  ] },
  { v: '3.77', date: '2026-10-27', items: [
    '🧪 Testlabor: eigene Worte in der Abfrage lassen sich jetzt direkt abschicken (➤ oder Enter) - vorher ging das nur über „Überspringen"; das Abfrageblatt bleibt über der Handytastatur sichtbar',
  ] },
  { v: '3.76', date: '2026-10-25', items: [
    '🌙 Vorstellung wie im Salon: die Madame stellt jede Dame EINZELN und ordentlich vor (wer sie ist, was sie mag, was sie heute mit dir anstellen würde; die anderen dürfen dazwischenrufen), dann die nächste - erst danach fragt sie: mit wem möchtest du gehen, soll noch eine dazukommen, oder gleich alle?',
    '🌙 Abendbegleitung versteht deine Antwort jetzt per KI statt nur nach Stichwörtern: „singe weiter" schickt niemanden mehr weg; nennst du eine Figur, die gar nicht vorgestellt wurde („Fenja, stell dich hinter mich"), holt die Madame sie dazu. Während Empfang und Vorstellung drängt der geführte Abend nicht mehr mit Geräte-Vorbereitung dazwischen',
    '📞 Anruf im geführten Abend und im Hörspiel: nach jeder Antwort bleibt jetzt Zeit für dich (ca. 12-14 s, länger, solange du sprichst), bevor es von selbst weitergeht - vorher redeten die Figuren ohne Kopfhörer einfach weiter und das Mikrofon kam kaum zum Zuhören',
    '🎧 Raumklang bewegt sich: sagt oder tut eine Figur „links von dir", „in dein rechtes Ohr", „direkt vor dir", „hinter dir", „kommt näher", „geht zum Fenster" - ihre Stimme ist dort; wechselt sie den Platz, hörst du sie hinübergehen statt springen; „ich gehe um dich herum" läuft hörbar einmal um dich, während sie spricht',
  ] },
  { v: '3.75', date: '2026-10-25', items: [
    '🗓 Wochen-Rückblick: wird in kurzen Stücken gesprochen und doppelte Sätze werden entfernt (vorher wiederholte die Stimme am Ende Teile); läuft genau einmal, ein zweiter Tipp auf den Knopf stoppt ihn; nochmal anhören spielt dieselbe Nachricht, statt eine neue zu erzeugen',
    '🗓 Rückblick als frecher Wochen-Klatsch: wer alles bei dir war, wer dich zum Höhepunkt gebracht hat (und ob die Erzählerin das besser gekonnt hätte), wer sich mit wem gestritten oder verbündet hat - aus Höhepunkten, Gedächtnis und Beziehungen der Woche',
  ] },
  { v: '3.74', date: '2026-10-25', items: [
    '👫 Neu unter Spielen → „Zu zweit & Ansprechen": „Zu zweit" - eine Stimme leitet zwei echte Menschen Schritt für Schritt durch den Abend; vorher kreuzt jede Person für sich ja / vielleicht / nein an, vorgeschlagen wird nur, was beide wollen. Zeit je Schritt, Knöpfe und Sprache: Weiter, Pause, Langsamer, Mehr, Nochmal, Ende. Kein Gerät, nichts im Gedächtnis oder Protokoll',
    '🗣 „Wünsche ansprechen": üben, wie man einen Wunsch anspricht - eine Figur spielt die Partnerin (offen, unsicher oder skeptisch), ein Coach gibt nach jedem Satz einen kurzen Tipp; Knöpfe Tipp, Neu ansetzen, Auswertung',
    '🎬 „Vorgemacht": zwei Figuren zeigen als Geschichte, wie ein Paar etwas Neues anspricht, Regeln vereinbart und es behutsam ausprobiert - du hörst zu',
  ] },
  { v: '3.73', date: '2026-10-24', items: [
    '🌙 Abendbegleitung wieder in der richtigen Reihenfolge: Empfang und Plaudern → die Madame stellt vor und FRAGT, ob sie dir gefallen → du antwortest → drei Ideen → du wählst → erst dann beginnt der Abend. Bis dahin keine Bewegung, und das Gespräch läuft nicht von selbst weiter, solange sie auf deine Antwort wartet (vorher sprang es nach „bereit" direkt ins Geschehen)',
  ] },
  { v: '3.72', date: '2026-10-24', items: [
    '💾 Erinnerung an die Sicherungsdatei nur noch einmal im Monat (der Geräte-Abgleich hält die Geräte täglich gleich)',
    '🧹 Aufgeräumt: 17 Funktionen entfernt, die nirgends mehr benutzt wurden (alte Vorstufen, z. B. frühere Intim-Beschreibung, alte Figuren-Aktualisierung)',
    '🔄 Abgleich als Wiederherstellung: beim allerersten Abgleich auf einem Gerät (z. B. nach dem Löschen der Browserdaten) gewinnt der Stand auf GitHub - die frischen Startwerte des leeren Geräts überschreiben ihn nicht mehr',
  ] },
  { v: '3.71', date: '2026-10-24', items: [
    '🧪 Testlabor interaktiv: nach jedem Test(schritt) kommt eine Abfrage zum Antippen (smooth / kleiner Ruck / Sprung …), dazu „Nochmal abspielen" und ein Feld für eigene Worte. Neuer Test „Generator und App-Befehle im Wechsel" in sechs Schritten',
    '🧪 Neue Seite „Testlabor" (Menü ☰ und Einstellungen): alle Tests zu neuen Funktionen an einem Ort - starten, zuschauen, mit einem Tipp sagen, wie es war; die Antworten stehen im Protokoll und stellen teils gleich die passende Einstellung ein',
    '📏 Grenzen auch ins Gerät: auf Wunsch schreibt die App deine Min/Max-Grenzen bei jeder Änderung in die Firmware (Kanalgrenzen L0). Der Grenzen-Test klärt, ob das Gerät staucht oder abschneidet - staucht es, schickt die App danach den vollen Bereich und das Gerät legt ihn in deine Grenzen',
    '📏 Generator-Ausschlag vorsichtig gerechnet, bis der Ausschlag-Test klärt, wie die Firmware „Amplitude %" versteht',
  ] },
  { v: '3.70', date: '2026-10-24', items: [
    '〰️ Gerät rechnet selbst: weicher Übergang zwischen zwei Wellen - Generator kurz aus, die App fährt in einem runden Bogen (von der echten Lage aus) zur Mitte der neuen Welle, dann startet sie dort; abschaltbar. Dazu ein Übergangstest (mit und ohne weichen Übergang im Vergleich)',
  ] },
  { v: '3.69', date: '2026-10-24', items: [
    '📚 Aufbewahrte Geschichten stehen jetzt oben im Geschichtenmodus als Regal (antippen = laden, ▶ = laden und abspielen) statt im Seitenmenü',
    '📲 „Als App installieren" steht immer im Menü ☰ - bietet Chrome die Installation gerade nicht direkt an, erklärt die App, wie es geht oder welche Dateien noch fehlen',
  ] },
  { v: '3.68', date: '2026-10-24', items: [
    '⚙️ „Gerät rechnet selbst" (Einstellungen → Gerät 1 → Bewegungsgenerator): weiche Wellen, gleichmäßige Hübe und Zittern laufen über den Generator im Gerät - die App schreibt die passende Welle in einen der fünf Profilplätze und schaltet nur noch um; schon benutzte Wellen werden wiederverwendet, Geschichten spielen die nächsten vorab ein. Stöße, Fahrten und Pausen steuert weiter die App',
  ] },
  { v: '3.67', date: '2026-10-24', items: [
    '🛠 Bewegungsgenerator: „Profile aus der App einrichten" schreibt fünf fertige Profile direkt ins Gerät (Welle langsam/mittel/schnell, Zittern oben, Wiegen mit Zufall) - so wie die Weboberfläche des Geräts - und prüft danach, ob sie angekommen sind',
  ] },
  { v: '3.66', date: '2026-10-24', items: [
    '🧪 Einstellungen → Gerät 1: Test für den eingebauten Bewegungsgenerator der Firmware (Profile 1-5 starten, Generator aus, Befehlsliste) - Antworten des Geräts landen im Protokoll und im Kästchen darunter',
  ] },
  { v: '3.65', date: '2026-10-24', items: [
    '🗣 Schreibst du (oder startest den Anruf), während eine Figur im Selbstlauf oder geführten Abend gerade spricht, spricht sie die schon angezeigte Antwort zu Ende - vorher blieb der Rest stumm stehen; nur der Stopp-Knopf bricht sofort ab',
  ] },
  { v: '3.64', date: '2026-10-24', items: [
    '⬇ Menü: „Protokoll als Datei" - lange Protokolle wurden beim Einfügen im Chat abgeschnitten, als Datei kommt alles an',
    '🌙 Mond-Ansicht: führt die App wieder selbst (dein Wunsch ist abgelaufen oder per Doppeltipp aufgehoben), wandert der rote Punkt sanft dorthin, wo das Gerät gerade ist - rechts = lange Hübe, oben = schnell; gestrichelter Rand = die App führt',
  ] },
  { v: '3.63', date: '2026-10-24', items: [
    '💋 Nach dem Markenzeichen kommt das Gerät erst zur Ruhe - abbremsend tief hinunter, kurz still, dann ganz ruhig und weich tief unten - statt im letzten (oft sehr schnellen) Tempo weiterzulaufen; erst danach geht es mit dem Nächsten weiter',
    '🔄 Abgleich: ein Bild, das sich nicht hoch- oder herunterladen lässt, hält nicht mehr den ganzen Abgleich auf - es wird übersprungen und Stunden später nochmal versucht; die Bilderliste wird alle 10 Bilder zwischengespeichert; Fehlermeldungen sagen, bei welchem Schritt es hakte',
  ] },
  { v: '3.62', date: '2026-10-24', items: [
    '〰️ Neue Bewegungsart „weich" (sine): jeder Hub als Sinusbogen - an den Umkehrpunkten sanft abbremsen, in der Mitte am schnellsten; einzelne Fahrten auch „weich" oder „abbremsend". Die Figuren nutzen sie für Zärtliches, Reiten, Streicheln und lange Züge',
    '〰️ Weich gemacht: tief langsam, welle, atem, schaukeln, ebbe flut, tauchen, hochfahren',
    '🆕 Acht neue Muster: wiegen, gleiten, brandung, abbremsen (rund) - dazu stampfen, beben mitte, tief steigern und tief überraschung, die die vier Lücken aus der Übersicht füllen',
    '⏱ Bewegungsmuster: Regler „Bild-Verzögerung zum Gerät" - so lange wartet die Kurve, bis sie genau mit deinem Gerät mitläuft',
    '💋 „Alle auf aktuellen Stand" kürzt jetzt auch alle noch langen Markenzeichen-Bewegungen (über 13 s) und probiert es beim nächsten Mal wieder, falls eine lang geraten ist',
  ] },
  { v: '3.61', date: '2026-10-24', items: [
    '🔄 Abgleich: unter dem Kennwort steht, bis wann der GitHub-Token gilt; 14 Tage vorher warnt die App, damit er nicht plötzlich abgelehnt wird',
  ] },
  { v: '3.60', date: '2026-10-24', items: [
    '🔄 Abgleich: schreiben beide Geräte gleichzeitig (GitHub 409), führt die App kurz danach von selbst neu zusammen, statt mit Fehler stehen zu bleiben',
  ] },
  { v: '3.59', date: '2026-10-24', items: [
    '💋 Markenzeichen am Gerät sind jetzt kurze, prägnante Motive (4-10 Sekunden statt 15-35) - wie ein Klingelton, den man nach einmal Spüren wiedererkennt. „Alle auf aktuellen Stand" erneuert die Bewegungen aller Figuren',
    '🗣 Zu jedem Markenzeichen gehören 2-3 kurze Sätze oder Laute der Figur, genau an der passenden Stelle der Bewegung (beim Stillstand ein Flüstern, beim Stoß ein Wort) - in ihrer Stimme; im Gespräch kennt sie ihre Worte und wandelt sie ab',
    '👆 Durchwischen: Häkchen „🎛️ Markenzeichen spüren" - an, dann startet das Markenzeichen mit ihren Worten auf jeder Karte von selbst; ▶ daneben spielt es sofort; beim Weiterwischen stoppt das alte',
  ] },
  { v: '3.58', date: '2026-10-24', items: [
    '🔄 Abgleich robuster: jede Datei trägt ihr eigenes Salz - zwei Geräte können sich beim gleichzeitigen Einrichten nicht mehr gegenseitig aussperren (das war der Grund für „Kennwort passt nicht" trotz gleichem Fingerabdruck); alte Daten werden weiter gelesen',
    '🔌 Lovense Edge 2 steht jetzt unter Einstellungen → Verbindungen (war versteckt); Abschnitte ohne Gruppe landen künftig unter „Weitere" statt zu verschwinden',
  ] },
  { v: '3.57', date: '2026-10-24', items: [
    '🎛️ Neue Übersicht „Bewegungsmuster" (unter Figuren und in den Einstellungen): alle 24 Muster des Wortschatzes, die Markenzeichen-Bewegungen aller Figuren und die 14 Edge-Muster - jeweils als Kurve, mit Tempo langsam/mittel/schnell, Ablauf in Worten, Vorschau mit wandernder Hülse und Test am Gerät; durchklicken mit ‹ › oder Wischen',
    '🧩 Reiter „Lücken": Tabelle Bereich × Art (Spitze, Mitte, tief unten, ganze Länge × gleichmäßig, Stöße, Zittern, Aufbau, Pausen, Wechsel) - zeigt, welche Kombinationen noch kein fertiges Muster haben',
  ] },
  { v: '3.56', date: '2026-10-24', items: [
    '🔄 Abgleich: unter dem Kennwort steht ein Fingerabdruck (z. B. „A1B2C3 · 12 Zeichen“) - auf beiden Geräten muss er gleich sein; Leerzeichen am Rand und unterschiedliche Tastatur-Zeichenformen werden jetzt ausgeglichen',
  ] },
  { v: '3.55', date: '2026-10-24', items: [
    '🔄 Abgleich: 👁-Knopf zeigt das gespeicherte Abgleich-Kennwort, damit du es auf beiden Geräten vergleichen kannst',
  ] },
  { v: '3.54', date: '2026-10-24', items: [
    '🔄 Abgleich: klarere Meldung bei Dateien aus älteren Versuchen; nach „Neu anlegen" macht die App sofort eine Gegenprobe',
  ] },
  { v: '3.53', date: '2026-10-24', items: [
    '🔄 Abgleich: Dateien werden jetzt auf dem sicheren Weg von GitHub geholt (der bisherige Weg lieferte offenbar nicht die Datei selbst - daher „Entschlüsseln ging nicht")',
    '🔄 Prüfdatei: sagt sofort und eindeutig, ob das Kennwort zu den Daten passt; kaputte Einzelbilder werden übersprungen statt alles abzubrechen',
    '🔄 Neuer Knopf „♻️ Neu anlegen": verwirft die Abgleich-Daten auf GitHub und legt sie vom aktuellen Gerät neu an',
    '🔄 Token- und Kennwortfeld nehmen nur noch, was du selbst tippst oder einfügst - der Browser kann dort nichts mehr automatisch eintragen',
  ] },
  { v: '3.52', date: '2026-10-24', items: [
    '🔄 Geräte-Abgleich hat jetzt eine eigene Zeile in den Einstellungen (war vorher versteckt, nur über die Suche „Abgleich“ zu finden)',
  ] },
  { v: '3.51', date: '2026-10-24', items: [
    '🔄 Geräte-Abgleich (Einstellungen): Handy und Tablet bleiben von selbst gleich - Figuren, Einstellungen, Beziehungen, Gedächtnis, Geschichten, Werkstattbuch und Bilder; abgeglichen wird beim Öffnen, beim Zurückkommen, beim Verlassen und jede Minute bei Änderungen, je Eintrag gewinnt das Neuere',
    'Sicher: läuft über dein eigenes privates GitHub-Repository mit einem Token, der nur dieses eine Repository darf; alles wird vorher mit deinem Abgleich-Kennwort verschlüsselt (AES-256-GCM, Schlüssel per PBKDF2) - auf GitHub liegen nur Zufallsbytes, das Kennwort verlässt nie dein Gerät',
    'Neue Daten vom anderen Gerät werden sofort übernommen (die App lädt kurz neu) - während einer Sitzung erst danach',
  ] },
  { v: '3.50', date: '2026-10-24', items: [
    '🌙 Abendbegleitung als Salon: die Gastgeberin - die Madame des Hauses - empfängt dich erst persönlich mit Smalltalk und Necken; dann stellt sie dir die Damen des Hauses vor, je zwei, die sich deutlich unterscheiden: sie kommen herein, sie stellt sie mit Charme vor, jede sagt selbst etwas und flirtet in ihrer Art, und die Madame fragt dich, ob sie dir gefallen',
    'Du antwortest einfach: „die gefällt mir", „beide", „Lena", „zeig mir andere", „noch eine dazu" - wer nicht passt, verabschiedet sich mit einem Lächeln, die nächsten kommen; zuerst die, die du länger nicht gesehen hast',
    'Hast du gewählt, schlägt sie drei Ideen für den Abend vor (ausgedacht für genau diese Besetzung) - du sagst „die zweite" oder „überrasch mich", sie überlässt dich den Damen, und der geführte Abend geht weiter',
    'Keine kleinen Auswahlkarten mehr unten - alles läuft im Gespräch',
    'Hörspiel und Abendbegleitung stehen jetzt auch unter Spielen in der neuen Gruppe „Geführt" - klar getrennt vom normalen Gespräch',
    'Hörspiel-Besetzung abwechslungsreicher: wer zuletzt oft dran war (auch bei den Karten des Abends), kommt seltener; gewählt wird aus Beziehungen, Gegensätzen und Zufallspaaren',
  ] },
  { v: '3.49', date: '2026-10-24', items: [
    'Hörspiel-Geschichten besser: die Folge wird mit Handwerk geplant - was jede Figur will, Orte, die wechseln, Nebenfiguren, Humor zwischen den Spannungsmomenten, und je Akt drei konkrete Ereignisse; in jeder Antwort steht fest, was genau passiert - keine Endlosschleifen mehr aus Dunkelheit, Kälte und Klopfen',
    'Der Erzähler beschreibt nicht mehr, was du tust oder fühlst - du entscheidest selbst; mit dir bleibt es bei Andeutungen, bis du einsteigst (zwischen den Figuren darf es knistern); wird es mit dir körperlich, leuchtet „🔥 Einsteigen" von selbst',
    'Im Hörspiel wissen die Figuren erst nach dem Einsteigen vom Gerät (vorher erzählten sie schon von der Hülse)',
    'Entscheidungen jetzt auf Deutsch und aus deiner Sicht (vorher kam einmal Englisch)',
    'Weitermachen: über die Startseite oder nach dem Neuöffnen der App geht ein Hörspiel als Hörspiel weiter - mit Welt, Folge und Akt (vorher wurde ein normales Gespräch daraus)',
    'Erzählerstimme passend zum Erzähler: eine Erzählerin bekommt eine warme, samtige Frauenstimme',
    'Geräuschkulisse springt nicht mehr hin und her (Kamin ↔ Wald): ein neuer Ort muss zweimal erkannt werden, höchstens alle 90 s; der Wind, der „peitscht", löst keinen Peitschenknall mehr aus',
  ] },
  { v: '3.48', date: '2026-10-24', items: [
    'Hörspiel mit Handlungsbogen: jede Folge wird zu Beginn geplant - Titel, Ziel, ein Geheimnis, fünf Akte (Ankommen, Komplikation, Annäherung, Zuspitzung, Auflösung mit Ausblick) - damit die Geschichte wirklich irgendwohin führt statt sich zu wiederholen',
    'Entscheidungen wie in Bloom: zweimal pro Folge darfst du wählen - die Frage und zwei Möglichkeiten erscheinen unten zum Antippen; wählst du nicht, entscheidet eine Figur nach ihrem Charakter',
    '👥 Gruppe im Hörspiel: drei Figuren, gern mit einem Mann, der mit den Frauen etwas anfängt - Paare, Flirts, Eifersucht - und gemeinsam laden sie dich ein (dafür männliche Figuren unter Figuren anlegen)',
    'Erzähler wie im großen Hörbuch: erzählt bildhaft, rhythmisch, sinnlich, mit Pausen und Augenzwinkern statt neutral; im Hörspiel-Menü erzeugt „🎙️ Erzählerstimme" eine tiefe, warme, theatralische Stimme bei ElevenLabs (Proben anhören und wählen)',
    'Fehler behoben: eine alte „lebendige Bewegung" konnte das Gerät im Hörspiel plötzlich anlaufen lassen - jetzt nur noch, wenn das Gerät gerade wirklich läuft',
    'Funkloch: statt alle zwei Sekunden „Failed to fetch" kommt einmal ein Hinweis, der Selbstlauf wartet und macht von selbst weiter, sobald das Netz wieder da ist',
  ] },
  { v: '3.47', date: '2026-10-24', items: [
    '📱 Weitersprechen bei ausgeschaltetem Bildschirm (Live, standardmäßig an): Hörspiel, geführter Abend und Selbstlauf laufen weiter wie bei einer Hörbuch-App - ein unhörbar leises Rauschen hält die Seite wach; auf dem Sperrbildschirm stehen Titel und Figuren, mit Pause und Weiter',
    'Der Edge läuft bei ausgeschaltetem Bildschirm weiter, solange die Sitzung läuft (vorher ging er aus Sicherheit sofort aus); Pause auf dem Sperrbildschirm hält Stimmen und Geräte an',
  ] },
  { v: '3.46', date: '2026-10-24', items: [
    'Raumkarte und Abend-Schild sitzen etwas tiefer und verdecken die Anzeige oben nicht mehr',
    '🎧 Hörspiel (Startseite): du bist mitten in einer Geschichte, die einfach weiterläuft - Schlossintrige, Raumschiff, Noir, Insel, Fantasy, Roadtrip, Theater, Berghütte oder „Überrasch mich"; zwei Figuren, die sich reiben oder etwas miteinander haben, erzählen und erleben sie miteinander, mit Raumklang und Geräuschkulisse',
    'Du musst nichts sagen - es geht immer weiter; sagst du etwas, folgt die Geschichte deiner Richtung und läuft danach von selbst weiter; der Dirigent darf Figuren dazuholen, wenn die Handlung es will',
    'Wird es sinnlich, laden dich die Figuren ein: „🔥 Einsteigen" leuchtet (das Handy vibriert kurz) - dann dreht sich alles um dich, auch mit Gerät; „📖 Zurück zur Geschichte" erzählt weiter. Vorher bewegt sich das Gerät nicht',
  ] },
  { v: '3.45', date: '2026-10-24', items: [
    'Geführter Abend und Abendbegleitung laufen jetzt von selbst: nach dem Start und nach jeder deiner Antworten geht es automatisch weiter, ohne „Automatik" zu drücken; nur „Stopp" hält an, bis du wieder etwas sagst',
    'Beim Ankommen plaudern die Figuren weiter, während du dich vorbereitest - mit kleinen Pausen dazwischen, damit du in Ruhe anschließen oder antworten kannst; keine Bewegung, bis du „bereit" sagst',
    'Fehler behoben: im Selbstlauf wurde ein bestätigtes „bereit" bei jedem Schritt wieder zurückgesetzt',
  ] },
  { v: '3.44', date: '2026-10-24', items: [
    '🌙 Geführter Abend (Live, unter „Wer spricht mit", Dauer 30 min bis 1,5 h): erst Ankommen - die Figuren plaudern und begleiten dich Schritt für Schritt beim Vorbereiten (Stroker verbinden, Edge, Pulsgurt, hinlegen, Kopfhörer, Licht); sie merken selbst, wenn etwas verbunden wird, und reagieren darauf; erst nach deinem „bereit" geht es los',
    'Danach Vorspiel → Spiel → Finale, zeitlich so eingeteilt, dass der Abend in der gewählten Dauer bleibt; sagst du, dass du gekommen bist, folgt das Nachglühen (Gerät klingt aus, Zärtlichkeit, Vorfreude aufs nächste Mal) und eine Abschlusskarte „Was heute war"',
    'Oben links zeigt ein kleines Schild die Phase, beim Ankommen was schon verbunden ist, später die verbleibenden Minuten; Wendungen gibt es nicht beim Ankommen und Nachglühen',
    '🌙 Abendbegleitung (Startseite): eine Figur führt dich durch den ganzen Abend - erst allein mit dir beim Ankommen, dann stellt sie dir drei Ideen für heute vor (Karten unten antippen oder sagen „die zweite"), holt die passenden Figuren dazu und achtet auf die Zeit; ↻ wählt eine andere Begleitung. Schaltet geführten Abend und Dirigent dafür ein',
    'Die 3D-Figur startet nicht mehr von selbst - die Wahl gilt nur bis zum nächsten Öffnen der App',
  ] },
  { v: '3.43', date: '2026-10-24', items: [
    'Stimmen im Raum (mit Kopfhörern, „Raumklang" an): echter 3D-Klang statt nur links/rechts - jede Figur hat ihren festen Platz um dich herum, der gespeichert wird und bleibt, auch wenn andere dazukommen oder gehen',
    'Die Stimme folgt der Handlung: reitet sie, kommt sie von oben; mit dem Mund oder kniend zwischen deinen Beinen von unten; hinter dir, neben dir, am Ohr - erkannt aus ihrer Zeile und aus der Erzählung',
    'Raumkarte in der Sitzung (oben rechts, antippen blendet aus): wo die Figuren sind, wer gerade spricht (gold), wer das Gerät führt (roter Ring), ⬆/⬇ für oben/unten',
  ] },
  { v: '3.42', date: '2026-10-24', items: [
    'Lovense Edge 2 als Gerät (Einstellungen → „Lovense Edge 2 (Bluetooth)"): direkt per Bluetooth aus dem Browser, beide Motoren getrennt - der Kopf (innen) folgt der Intensität von Gerät 1, der Arm (außen) pulsiert im Takt jedes Hubs; Stärke einstellbar, Motoren tauschbar, Probelauf, Anzeige der Stufen',
    'Die Figuren können den Edge gezielt einsetzen: <<edge 15/5>>, <<edge wechsel>>, <<edge welle>>, <<edge puls>>, <<edge necken>>, <<edge kopf>>, <<edge arm>>, <<edge aus>> - als Necken, Strafe, Belohnung oder Überraschung; danach folgen die Motoren wieder der Bewegung',
    'Sicherheit: verlässt du die App (Bildschirm aus, anderer Tab), gehen beide Motoren sofort aus',
    'Edge: der Arm liegt an Damm und Eiern an - so beschreiben ihn die Figuren jetzt auch; neue Muster aufwärts (Welle von unten hinauf zur Prostata), abwärts, echo, treppe, herzschlag, kitzeln, sturm; Grundverhalten wählbar: im Takt, Welle nach oben mit jedem Hub, ruhig im Hintergrund',
    'Spielzeug-Wünsche kennen jetzt auch den Edge: „den Edge (Prostata)" und „Stroker + Edge zusammen"',
  ] },
  { v: '3.41', date: '2026-10-24', items: [
    'Wächter gegen Hänger: blieb die Wiedergabe einer Antwort stecken, wartete die nächste bisher für immer („zum Schluss kamen keine Antworten mehr") - jetzt wird nach 40 s ohne Fortschritt die alte abgebrochen und die neue kommt',
  ] },
  { v: '3.40', date: '2026-10-24', items: [
    'Durchswipen: „👥 Paare" zeigt Paare statt Einzelner - aus deinen Beziehungen und den größten Gegensätzen der Charakter-Karte; nach rechts holt beide in die Szene, nach oben startet sofort mit beiden',
    'Duett: sind zwei Figuren mit Markenzeichen dabei, können sie im gemeinsamen Finale <<duett>> setzen - ihre Markenzeichen-Bewegungen im Wechsel ineinander verflochten (mit Anzeige)',
  ] },
  { v: '3.39', date: '2026-10-24', items: [
    '🎼 Dirigent (Live, unter „Wer spricht mit"): holt passende Figuren in die Sitzung und schickt andere hinaus - nach dem, was du schreibst und wie die Szene läuft (Beziehungen, Kontraste, neue Energie). Neue Figuren treten richtig auf und sprechen mit ihrer eigenen Stimme, wer geht, verabschiedet sich. Höchstzahl gleichzeitig einstellbar',
    'Ausdrücklich geht immer, auch ohne Dirigent: „hol mal Fenja dazu", „Emma soll gehen", „schick Zita weg", „ich will allein mit Luna" - wirkt ab der nächsten Antwort',
    'Spielzeug-Wünsche (Gerät 1, anschaltbar): manche Figur will nur mit dem Stroker, manche nur mit Gerät 2, manche mit beidem - sie fordert es ein und reagiert nach ihrem Charakter, wenn es nicht verbunden ist. Beim Einschalten bekommen die Figuren passend zu ihrer Art einen Wunsch, im Editor änderbar',
  ] },
  { v: '3.38', date: '2026-10-24', items: [
    'Überraschungen: ein unsichtbarer Regisseur wirft ab und zu eine Wendung in die Szene - Ortswechsel, Rollentausch, Wette, Augenbinde, Unterbrechung, Requisit, Geständnis, Eifersucht, Tempo-Bruch, Kommando an dich, Zuschauen, Spiegel - passend zu Figuren und Vorlieben, mit eigener Bewegung am Gerät, nie zweimal dieselbe. Einstellbar unter Gerät 1 (aus / selten / ab und zu / oft); was es war, steht hinterher im Protokoll',
    'Acht neue Bewegungsmuster: Herzschlag (Doppelschlag), Kaskade (jeder Hub tiefer), Spirale (zieht sich zur Spitze zusammen), Ebbe & Flut, Tauchen (ganz tief verharren), Verweigern (kurz vor dem Höhepunkt Stopp), Schaukeln, Wirbel (Stöße und Zittern im Wechsel)',
    'Wendungen dürfen Ort, Gegenstände und Rollen wirklich verändern (vorher verbot eine feste Regel genau das); was im Verlauf dazukam, bleibt danach erhalten',
    'Lebendige Bewegung: läuft dieselbe Bewegung länger als 18 s, atmet sie leicht in Tempo, Länge und Lage - nichts klingt mehr wie ein Metronom (abschaltbar unter Gerät 1)',
  ] },
  { v: '3.37', date: '2026-10-24', items: [
    '„⟳ Alle auf aktuellen Stand" fasst nur noch Neues und Geändertes an: es prüft erst und zeigt, was zu tun ist (z. B. „3 Markenzeichen behalten, nur die Gerätebewegung neu"), bevor es losgeht; ist nichts zu tun, sagt es das. Wer schon umgebaut ist, wird nicht nochmal umgebaut; ändere ich etwas an einem Schritt, wird nur dieser Teil bei allen erneuert',
    'Markenzeichen sichtbar: läuft es am Gerät, zeigt unten eine Leiste den Ablauf in Farben, was gerade passiert („Stillstand", „harte Stöße über die ganze Länge") und die verbleibenden Sekunden - mit ✕ zum Abbrechen',
    'Durchswipen: Knopf „🎛️ Markenzeichen spüren" auf der Karte, auf der Rückseite der Ablauf in Worten; ist Gerät 1 nicht verbunden, sagt die App das, statt still nichts zu tun',
    'Die Figuren schreiben die Gerätebewegung ihres Markenzeichens nicht mehr in den Chat (keine Sekunden oder Positionen) - mitgeschriebene Abläufe werden zudem herausgefiltert',
  ] },
  { v: '3.36', date: '2026-10-24', items: [
    'Markenzeichen erst, wenn es körperlich zur Sache geht - nicht schon beim Plaudern am Anfang (bei Luna lief es gleich in der zweiten Antwort)',
    'Sagst du selbst etwas, darf das laufende Markenzeichen unterbrochen werden - vorher wartete die nächste Bewegung bis zu 37 s',
    'Charakter-Karte: neue Markenzeichen lösen keine komplette Neueinschätzung aller Figuren mehr aus (spart Zeit und Kosten)',
  ] },
  { v: '3.35', date: '2026-10-24', items: [
    'Markenzeichen am Gerät: jede Figur hat jetzt zusätzlich ihre eigene Signatur-Bewegung (Feld im Editor, mit „▶ Am Gerät spüren" und „🎛️ Aus Markenzeichen ableiten")',
    'Setzt sie im Gespräch ihr Markenzeichen ein, spielt das Gerät genau diese Bewegung (Marker <<markenzeichen>>) - unverfälscht, damit man sie daran erkennt',
    '„💋 Markenzeichen erneuern" und „⟳ Alle auf aktuellen Stand" schreiben Worte und Gerätebewegung zusammen',
    'Markenzeichen-Folgen sind länger und erzählen eine kleine Szene (15-35 s: Zögern, Aufbau, Wendung, Höhepunkt, Ausklang); solange sie läuft, unterbrechen andere Marker derselben Antwort sie nicht',
    'Die Figur kündigt ihr Markenzeichen nie an - sie führt die Situation dafür herbei, und ihre Worte folgen dem Ablauf der Bewegung (die KI kennt ihn sekundengenau), jedes Mal etwas anders kommentiert',
    'Sicherung: enthält jetzt auch die Werkstattbuch-Sitzungen (lagen in einer eigenen Datenbank und fehlten) und auf Wunsch die eigenen 3D-Modelle; alles Neue (Beziehungen, Charakter-Karte, Serien, Markenzeichen am Gerät …) war und ist automatisch dabei',
    'Durchswipen: ist Gerät 1 verbunden, führt sie ihr Markenzeichen beim Vorstellen auch am Gerät vor (abschaltbar unter Gerät 1)',
    'Charakter-Umbau: klingt ein neuer Entwurf nicht eindeutig erwachsen, wird er verworfen und mit Hinweis neu geschrieben (bis zu drei Versuche) statt die Figur zu überspringen; „neugierig" heißt jetzt ausdrücklich: eine erwachsene Frau, die Neues mit dir entdeckt',
    '„Alle auf aktuellen Stand": Anhalten nur noch nach Rückfrage (ein versehentliches zweites Tippen hielt den Durchgang nach dem Umbau an); ein angehaltener Durchgang kann beim nächsten Mal an derselben Stelle weitergehen, schon erneuerte Markenzeichen werden übersprungen',
    'Markenzeichen: robuster mit Modellen, die kein sauberes JSON liefern (bis zu drei Versuche, Fließtext wird angenommen) - der Fehler „keine brauchbare Antwort" sollte damit weg sein',
  ] },
  { v: '3.34', date: '2026-10-24', items: [
    '„⟳ Alle auf aktuellen Stand" macht jetzt alles in einem Durchgang: Figuren einschätzen → wo sich zu viele ähneln, bekommen einzelne einen deutlich anderen Charakter (Beschreibung, Eigenschaften, Kern, Tonfall; Name und Aussehen bleiben), bis es ein bunter Mix ist → fehlende Felder → neue Markenzeichen für alle → Beziehungen aus Beschreibungen übernehmen und ein paar neue → doppelte Stimmen verteilen. Nochmal tippen hält an; am Ende ein Bericht',
    'Der Umbau zielt gezielt auf die schwach besetzten Seiten (z. B. „neugierig", „kühl", „geduldig", „lässt sich führen") und zieht Doppelgänger auseinander',
    'Durchswipen: die Vorstellung ist jetzt auf den Punkt - Name, ein Satz, was sie ausmacht, und dann führt sie dir ihr Markenzeichen vor; ändert sich Kern oder Markenzeichen, entsteht die Vorstellung automatisch neu',
  ] },
  { v: '3.33', date: '2026-10-24', items: [
    'Neu: „💞 Beziehungen" (Figuren, Charakter-Karte und im Editor jeder Figur) - für je zwei Figuren Art (Freundinnen, Paar, Rivalinnen, Ex, heimlich verliebt …) und wie sie miteinander umgehen',
    'Sind beide im selben Gespräch, spielen sie die Beziehung aktiv aus (Ton, Gesten, Insider, Reibung); ist eine nicht dabei, bleibt die Beziehung außen vor - die andere redet nicht mit',
    '„In Beschreibungen erwähnt": findet Figuren, die eine andere beim Namen nennen (wie bei den alten Paaren), und verschiebt diese Sätze mit einem Tipp in eine Beziehung',
    '„✨ Vorschläge" lässt die KI spannende Beziehungen zwischen deinen Figuren vorschlagen - einzeln übernehmen',
    'Beziehungen werden je Figur gespeichert (nicht mehr nach Namen) - gleichnamige Figuren werden nicht verwechselt; das Lagerfeuer ergänzt sie weiter, Karten des Abends bauen darauf auf',
    'Abwesende Figuren: auch Namen im Kern, im Intimen und im Gedächtnis der Anwesenden werden jetzt erkannt, damit niemand mitspricht, der nicht da ist',
  ] },
  { v: '3.32', date: '2026-10-24', items: [
    'Markenzeichen: „💋 Markenzeichen erneuern" (Figuren) und „💋 Neues Markenzeichen" im Editor schreiben ein unverwechselbares, freches Markenzeichen - etwas, das sie MIT dir tut, ihr typischer Satz dazu und ein Rhythmus, den man am Gerät spürt; aus Kern und Vorlieben, jede anders als die anderen',
    '„Alle aktualisieren" ergänzt jetzt auch zu dünne Markenzeichen und sagt am Ende, was es abdeckt und was nicht',
    'Charakter-Karte, Ähnlichkeit: Grüppchen nur noch aus Figuren, die sich alle untereinander ähneln (vorher hängte eine Kette 16 Figuren zusammen)',
  ] },
  { v: '3.31', date: '2026-10-24', items: [
    'Charakter-Karte: die Reiter lassen sich immer antippen (vorher gesperrt, solange die KI-Einschätzung fehlte)',
    'Einschätzung robuster: kleinere Portionen (6 Figuren je Anfrage), genug Antwortlänge auch bei knapp eingestelltem Budget, ein zweiter Versuch, Figuren mit gleichem Namen werden nicht mehr verwechselt',
    'Klappt sie nicht, steht der Grund da (z. B. Guthaben, Schlüssel) und ein Link „jetzt von der KI einschätzen lassen"',
    'Bei vielen Figuren kleinere Kreise, die sich nicht mehr überdecken',
  ] },
  { v: '3.30', date: '2026-10-24', items: [
    'Charakter-Karte mit fünf Ansichten: Dynamik (zart↔wild, folgt↔führt), Ton & Nähe (ernst↔verspielt, kühl↔gefühlvoll), Spielart (klassisch↔Fetisch, neugierig↔erfahren), Worte & Tempo (leise↔laut & derb, geduldig↔ungeduldig) und Ähnlichkeit',
    'Ähnlichkeit legt alle acht Merkmale zusammen: Grüppchen in Farbe, „Fast Doppelgänger" und „Größte Gegensätze" - Ecken verstärken zieht dort gezielt die Doppelgänger auseinander',
    'In den anderen Ansichten verstärkt der Knopf die Figuren genau in deren Richtung (z. B. „verspielt und gefühlvoll"); Figur antippen zeigt ihr ganzes Profil',
    'Karten des Abends nutzen die größten Gegensätze der Karte als spannende Paare',
  ] },
  { v: '3.29', date: '2026-10-24', items: [
    'Charakter-Karte: die KI liest jetzt den ganzen Text jeder Figur (Häkchen, Notizen, Signatur, Kern, Handschrift) und setzt alle im Vergleich zueinander auf die Achsen - erkennt Umschreibungen und Verneinungen, die die Stichwortsuche verpasst hat',
    'Figur auf der Karte antippen zeigt die Begründung; „Begründungen" listet alle mit Werten; „neu einschätzen" rechnet alles frisch. Eingeschätzt wird nur einmal je Figurenstand - nach einer Änderung automatisch neu',
    'Die Einschätzung bestimmt auch die Handschrift am Gerät und die Färbung der Bewegung',
  ] },
  { v: '3.28', date: '2026-10-24', items: [
    'Am Gerät spürt man, wer spricht: die Bewegung neigt sich nach der Art der Figur - bestimmt (länger, ruhiger), zärtlich (langsamer, nie stoßend), neckend (kürzer, weiter oben), drängend (schneller, länger)',
    'Und was gerade passiert: Mund = kürzer an der Spitze, Hand = über die ganze Länge, Reiten = tief unten und schwerer, Brüste = weich gleitend, von hinten = lang und kräftig, „zum ersten Mal" = zart und langsam - erkannt aus dem Text, auch aus der Erzählerin',
    'Abschaltbar unter Gerät 1: „Figur und Handlung spürbar machen"; im Protokoll steht jeweils, welche Färbung gerade gilt',
  ] },
  { v: '3.27', date: '2026-10-24', items: [
    'Figuren: „🗺️ Charakter-Karte" zeigt alle Figuren auf zwei Achsen (zart ↔ wild, folgt ↔ führt) - mit Urteil, ob sie zu nah beieinander liegen, und „✨ Ecken verstärken", das jede Figur weiter in ihre eigene Richtung schärft',
    'Vorlieben und Fetische gehören jetzt zum Charakterkern und treiben die Handlung: eine Figur bringt ihre Sache nach und nach ins Spiel - vorschlagen, fragen, behutsam ausprobieren, dann steigern',
    'Gerät erzählt mit: „etwas zum ersten Mal ausprobieren" fängt ganz zart an und wird in Stufen mutiger; Fesseln = Stillhalten und plötzlich, Klaps/Peitsche = stotternde Stöße; Hand, Mund, Reiten, Brüste, von hinten und Handwechsel fühlen sich je eigen an',
    'Figuren: „🎙️ Stimmen verteilen" gibt Figuren, die sich eine Stimme teilen, eine andere aus deinem ElevenLabs-Konto (unbenutzte zuerst, passendes Alter bevorzugt); neue Figuren bekommen automatisch die am wenigsten genutzte Stimme',
    'Karten des Abends mischen mehr: wer zuletzt oft dran war, rückt nach hinten; jede Figur höchstens auf einer Karte; spannende Paarungen (Gegensätze, Necken, Überreden); Vorlieben und Motive tragen die Ideen; offene Serien können als „Folge X" weitergehen',
  ] },
  { v: '3.26', date: '2026-10-24', items: [
    'Handwechsel: sagt eine Figur „Jetzt bin ich dran", „Rutsch rüber" oder übernimmt sie, hält das Gerät 1-2 s an, bevor die andere anfängt',
    'Mehrere Figuren haben miteinander etwas: frotzeln, Komplimente, finden einander anziehend, sprechen sich ab, kleine Rivalität, sagen Wechsel an - je nach Charakter, du bleibst der rote Faden',
    'Figuren: „✨ Alle Charaktere schärfen" gibt allen einen neuen, kräftigeren Kern - bewusst verschieden voneinander (jede sieht die anderen und unterscheidet sich)',
    'Gerät 1: „Vibration am Board" (TCode V0-V2) - ein Vibrationsmotor am Board folgt der Bewegung (Zittern/Zitterhub stark, Stöße im Takt, sonst je Tempo)'
  ] },
  { v: '3.25', date: '2026-10-24', items: [
    'Wie eine Serie: nach jeder Sitzung merkt sich die App den Handlungsfaden dieser Besetzung (wo die Geschichte steht, offene Fäden wie Versprechen und Wetten, was nächstes Mal kommt). Beim nächsten Mal knüpfen die Figuren daran an',
    'Start: Karte „🎬 Nächste Folge" holt die Besetzung der letzten Geschichte zurück und zeigt, womit es weitergeht'
  ] },
  { v: '3.24', date: '2026-10-24', items: [
    'Spielen aufgeräumt: oben „Deine Lieblinge" (was du oft und kürzlich spielst), alles andere eingeklappt unter „Alle Spiele" - nichts gelöscht'
  ] },
  { v: '3.23', date: '2026-10-24', items: [
    'Charakterkern je Figur: Motiv, Eigenheiten, Sprechweise, was sie von dir will, wie sie die Geschichte lenkt, wiederkehrende Motive, innere Spannung - fest in ihren Anweisungen, sie treibt die Geschichte aktiv in ihre Richtung. Wird beim ersten Gespräch automatisch angelegt; im Editor „✨ Charakter schärfen" für einen neuen, kräftigeren Kern',
    'Erinnerungen kommen zur Sprache: zu Beginn und etwa jede fünfte Antwort greift eine Figur eine konkrete Erinnerung auf (als Anspielung, Necken oder Frage) - im Protokoll als „Erinnerungs-Impuls"'
  ] },
  { v: '3.22', date: '2026-10-24', items: [
    'Handschrift am Gerät: jede Figur fühlt sich am Gerät anders an - führende bestimmen Tempo, lassen warten, hören abrupt auf; zärtliche ruhig im Atemrhythmus; verspielte necken mit Tempowechseln; drängende wild ohne Pausen. Automatisch aus ihren Eigenschaften, in der Figurenkarte sichtbar und im Editor überschreibbar'
  ] },
  { v: '3.21', date: '2026-10-24', items: [
    'Neue Bewegung „Zitterhub": Hub über den ganzen Bereich, dabei zittert es die ganze Zeit',
    'Versuchung: Treffer überlagern sich statt sich zu ersetzen - Zunge während ihrer Hand (oder Vollgas) = voller Hub mit Zittern',
    'Neue Muster für alle Figuren: zitterhub, treppe (Stufe für Stufe tiefer), locken (necken, plötzlich ganze Hübe), atem (ganz ruhig im Atemrhythmus)'
  ] },
  { v: '3.20', date: '2026-10-23', items: [
    'VR (🥽): auf dem Handy startet direkt Handy-VR (geteiltes Bild für die Halterung, Kopfdrehung über den Lagesensor) - die „echte" VR-Sitzung lief auf Handys an, zeigte aber nichts Brauchbares; VR-Brillen (Quest, Pico …) nutzen weiter WebXR und wechseln ohne Bild nach 3 s auf Handy-VR'
  ] },
  { v: '3.19', date: '2026-10-23', items: [
    'Stellung folgt wieder der Handlung - auch nachdem du eine im Menü gewählt hast (gilt als Start, nicht als Sperre); dein eigener Wunsch („Reite mich") wirkt sofort; Ich-Form wird erkannt („Ich setze mich auf dich")',
    'Zoom: mit zwei Fingern (oder Mausrad) näher/weiter, je Kameraansicht gemerkt; doppelt tippen setzt zurück',
    'Zweite Figur (Test) hat feste Plätze je Stellung: beim Reiten an deinem Kopf, vorgebeugt; liegst du, neben deiner Brust zu deinem Hals; von hinten vor der Hauptfigur; Missionar neben ihrem Kopf; stehst du, kniet sie neben dir auf dem Boden statt in Betthöhe zu schweben; aus deinen Augen nie direkt vor der Kamera',
    'Ihre Hände gehen seltener durch ihren eigenen Körper: Fingerspitzen in Schenkel/Brust → Hand flacher, notfalls ganz heraus (Hand am Schenkel: von 18 % auf 0-3 % der Bilder)',
    '🪄 „Gestalte mich" in „Dich formen": leitet Figur, Alter, Haut, Haare und Augen aus deinem Profilbild ab'
  ] },
  { v: '3.18', date: '2026-10-23', items: [
    'Zweite Figur (Test): beim Tragen steckten die Beine der Hauptfigur in ihrem Hals - kommen Beine/Füße der Hauptfigur ihrem Körper näher als 14 cm, rückt sie nach außen (alle Stellungen geprüft)'
  ] },
  { v: '3.17', date: '2026-10-23', items: [
    'Zweite Figur (Test): Rollentausch, ruhige Variante - sagt der Text ausdrücklich, dass die Nebenfigur übernimmt („Jetzt bin ich dran", „Emma übernimmt", „Fenja macht ihr Platz"), tauschen beide mit kurzem Abblenden die Rollen; Stellung bleibt, höchstens alle 20 s'
  ] },
  { v: '3.16', date: '2026-10-23', items: [
    'Zweite Figur (Test): ihre dir zugewandte Hand liegt locker auf deiner Brust und streichelt leicht (wenn sie hinreicht - liegst du, beugt sie sich vor); Hand wird aus deiner Haut herausgehalten, blendet weich ein und aus'
  ] },
  { v: '3.15', date: '2026-10-23', items: [
    'Zweite Figur (Test) hat jetzt ihr eigenes Aussehen (Haar-, Haut-, Augenfarbe, Körperform, Outfit) - teilen sich zwei Figuren dasselbe Modell, sehen sie trotzdem verschieden aus'
  ] },
  { v: '3.14', date: '2026-10-23', items: [
    'Stabiler auf dem Handy: jede Änderung an „Dich formen" ließ Grafikspeicher zurück (alter Penis-Körper, Knochen-Texturen des alten Skeletts) - wird jetzt freigegeben; Figuren-, Stellungs- und Editorwechsel geprüft: kein Zuwachs'
  ] },
  { v: '3.13', date: '2026-10-23', items: [
    'Zweite Figur (Test): ruckelt die 3D-Ansicht damit trotz niedrigster Auflösung länger, schaltet sie sich von selbst ab und sagt Bescheid',
    'Geprüft: dreiteilige Antwort mit zwei Stimmen über den echten Sprachweg mit Streaming - jeder Abschnitt genau einmal und in der richtigen Reihenfolge, Folgeantwort wartet'
  ] },
  { v: '3.12', date: '2026-10-23', items: [
    'Stimme im Gespräch beginnt, während ElevenLabs noch liefert - im Test nach 0,3 s statt 1,6 s; der Clip landet danach wie bisher im Speicher, das Abschneiden von Wiederholungen funktioniert weiter (Geschichten-Modus unverändert)'
  ] },
  { v: '3.11', date: '2026-10-23', items: [
    'Stimme startet schneller: ein laufender Füll-Laut klingt beim Eintreffen der Antwort kurz aus, statt bis zu 2,5 s abgewartet zu werden',
    'Protokoll zeigt bei „Stimme startet …" jetzt, wie viel davon Füll-Laut und wie viel Vertonung bei ElevenLabs war'
  ] },
  { v: '3.10', date: '2026-10-23', items: [
    'Will eine Figur mitspielen, die nicht in der Besetzung ist (z. B. Vanessa), bietet die App ab ihrer zweiten Zeile „Dazuholen" an - vorher wurden ihre Zeilen nur stumm gelöscht'
  ] },
  { v: '3.09', date: '2026-10-23', items: [
    'Test: zweite Figur in der 3D-Ansicht (⚙ → „Zweite Figur zeigen (Test)") - sind mehrere Figuren im Chat, kniet die, die zuletzt gesprochen hat, neben dir: atmet, blinzelt, schaut die Sprecherin an bzw. dich, wenn sie selbst spricht; Mund bewegt sich nur zu ihrer eigenen Stimme; Kleidung wie bei ihr eingestellt'
  ] },
  { v: '3.08', date: '2026-10-23', items: [
    'Kleidung gilt jetzt je Figur: teilen sich mehrere Figuren ein Modell (z. B. nach „Anime aus Bild"), zieht die eine die andere nicht mehr mit aus - vorher war deine Einstellung beim nächsten Mal wieder weg',
    '👗 schaltet auch das Outfit aus dem Bild an und aus (vorher nur die Kleidung des Modells - der Knopf schien nichts zu tun)',
    'Figuren aus „Anime aus Bild": gelten als angezogen (im Outfit), die eigene Kleidung des Modells bleibt aus - bestehende Figuren werden automatisch umgestellt',
    'Aus der Figur abgeleitet: Tierohren, -schwänze und ähnliches Zubehör des Modells nur, wenn ihre Beschreibung so etwas erwähnt - im Editor einzeln wieder einschaltbar'
  ] },
  { v: '3.07', date: '2026-10-23', items: [
    'Doppelt/dreifach Gesprochenes: Wiederholt die Stimme (v4 Turbo u. a.) einen Satz innerhalb eines Clips, endet der Clip an der erwarteten Stelle - im Protokoll steht dann „Stimme: Clip … wiederholt sich vermutlich"',
    'Du bist jetzt eine eigene Figur: 🙋 in der 3D-Ansicht öffnet „Dich formen" - der Reiter „Du" ist aus dem Editor jeder Figur raus, und beim Ändern springt das Bild nicht mehr zur Figur',
    'Dein Körper: Figur und Muskeln wirken jetzt sichtbar (vorher kaum), Größe stimmt mit den cm am Regler (vorher bis 2,4 m)',
    'Deine Hände sind standardmäßig ruhig: eine natürliche Stelle je Stellung statt Umherwandern - lebhaft unter ⚙ in der 3D-Ansicht',
    'Wesen im Editor zeigt, was aus der Figurenkarte kommt (forsch/zart/verspielt → Temperament, Blick, Gesten, Lächeln)',
    'Mila: bekommt zu Sitzungsfragen einen Überblick mit Zahlen (sagte sonst bei ausgeblendetem Text, es gebe keine Sitzung); „Körper unter der Kleidung" steht nur noch einmal je Modell im Protokoll'
  ] },
  { v: '3.06', date: '2026-10-23', items: [
    'Du liegst - sie bläst: deine Hände wandern nicht mehr durch ihren Kopf (Weg führt außen um Kopf und Haare herum, auch von deiner eigenen Ablage aus); Hand am Kopf berücksichtigt Ohr und Stirn (Messung: von ~13 % der Bilder auf ~3 %)'
  ] },
  { v: '3.05', date: '2026-10-23', items: [
    'Ihr Ellbogen schwingt nicht mehr: lag ihre Hand ruhig auf ihrer Brust (v. a. im Missionar), kippte der Ellbogen teils eine Viertelsekunde lang um die Schulter-Hand-Achse; jetzt folgt er mit Trägheit (größter Sprung pro Bild etwa halbiert)'
  ] },
  { v: '3.04', date: '2026-10-23', items: [
    'Seine Unterarme springen nicht mehr: beim Missionar und Reiten kippte der Ellbogen teils um bis zu 90° von einem Bild zum nächsten, jetzt gleitet er in wenigen Bildern in die neue Lage',
    'Geprüft: Mila greift nach einem Neustart auf das Protokoll der zuletzt gesicherten Sitzung zurück (inkl. Fehlermeldungen)'
  ] },
  { v: '3.03', date: '2026-10-23', items: [
    'Ich-Sicht von hinten: Daumen liegt am Zeigefinger an statt abzustehen (auch wenn die Hand über den Rand von Hüfte/Taille reicht)',
    'Finger, die über die Haut hinausragen, bleiben locker gebeugt statt steif gestreckt',
    'Daumen dreht sich pro Glied nur begrenzt von der lockeren Haltung weg (kein weit abgespreizter Daumen an der Taille)'
  ] },
  { v: '3.02', date: '2026-10-23', items: [
    'Mila kennt jetzt die Neuerungen von heute (automatisches Gedächtnis, Schutz vor doppeltem Sprechen, Stellungsmenü) und kann dazu Auskunft geben',
  ] },
  { v: '3.01', date: '2026-10-23', items: [
    'Doppeltes Sprechen, zwei weitere Ursachen behoben: (1) Hörte das Mikrofon im Anruf die Figur selbst (Lautsprecher, oder Kopfhörer laut), kam ihr eigener Satz als deine Nachricht zurück und sie wiederholte sich - jetzt erkannt und ignoriert („ihre eigene Stimme" im Protokoll). (2) Im Selbstlauf lag schon eine Fortsetzung bereit, wenn du geschrieben hast - sie wurde erst gesprochen, dann die Antwort an dich, oft mit demselben Inhalt. Jetzt wird die vorbereitete Fortsetzung verworfen.',
  ] },
  { v: '3.00', date: '2026-10-23', items: [
    'Doppeltes Sprechen: die App liest Wiederholungen nicht mehr vor - dieselbe Zeile zweimal in einer Antwort (auch als Erzählung und Rede), derselbe Satz direkt hintereinander, oder eine Zeile wörtlich aus der vorigen Antwort. Bewegungsmarker der weggelassenen Zeile bleiben erhalten. Im Protokoll steht dann „doppelte Stelle(n) nicht vorgelesen".',
  ] },
  { v: '2.99', date: '2026-10-23', items: [
    'Gedächtnis: das Nachtragen beim Start nimmt nur noch Reste aus einer früheren Sitzung (es trug sonst die laufende Sitzung ein zweites Mal ein)',
  ] },
  { v: '2.98', date: '2026-10-23', items: [
    'Meldungen im Gespräch: kleiner, kürzer sichtbar, höchstens zwei gleichzeitig und keine doppelten - sie verdecken das Bild nicht mehr',
  ] },
  { v: '2.97', date: '2026-10-23', items: [
    'Verbinden-Knopf in den Einstellungen: sucht die App gerade im Hintergrund nach dem Gerät, steht dort jetzt „jetzt verbinden (sucht …)" und ein Tipp verbindet sofort - vorher stand „trennen" darauf, obwohl nichts verbunden war',
  ] },
  { v: '2.96', date: '2026-10-23', items: [
    'Mila (Fragezeichen oben): Fragen zur Sitzung („Ist dir was aufgefallen?", „Wie lief der Chat?") bekommen das Protokoll automatisch mit - vorher nur über „Protokoll auswerten", sonst sagte sie, sie habe keine Daten. Nach einem Neustart der App nimmt sie die zuletzt gesicherte Sitzung. Ohne Haken „Gesprächstext mitschicken" sieht sie Ablauf, Besetzung, Bewegung, Puls und Fehler, aber nicht den Wortlaut.',
  ] },
  { v: '2.95', date: '2026-10-23', items: [
    'Gerät 1/2: höchstens ~4 Befehle im Netz unterwegs (vorher bis zu ~200) - bei schwachem WLAN hinkt das Gerät nicht mehr hinterher; nach einem Abbruch wird der Befehlsabstand bei stabiler Verbindung wieder enger',
    'Verbinden über die Schnelleinstellungen (Statuszeile oben) verbindet jetzt zuverlässig - vorher wurde dabei manchmal ein laufender Wiederverbindungsversuch abgebrochen statt verbunden',
    'Grenz-Striche an der Hubanzeige im Gespräch stimmen wieder (wurden gezeichnet, als die Anzeige noch unsichtbar war, und lagen dann ganz unten)',
  ] },
  { v: '2.94', date: '2026-10-23', items: [
    'Gerät: höchstens ~4 Befehle im Netz unterwegs (vorher bis zu ~200) - bei schwachem WLAN hinkt das Gerät der Anzeige nicht mehr sekundenlang hinterher',
    'Gerät: nach einem Verbindungsabbruch wird der Befehlsabstand bei stabiler Verbindung langsam wieder enger (vorher blieb er bis zum Neuladen breit = ruckeliger)',
  ] },
  { v: '2.93', date: '2026-10-23', items: [
    'Gedächtnis auch in Zufallsbegegnung, Fotoshooting, Speed-Dating und den anderen Spielen: bevor ein Spiel den Verlauf wechselt, merken sich die Figuren, was war. Zählung stimmt jetzt auch in langen Gesprächen (der Verlauf wird intern gekürzt)',
  ] },
  { v: '2.92', date: '2026-10-23', items: [
    'Gedächtnis jetzt automatisch: die Figuren merken sich das Gespräch alle paar Antworten, beim Verlassen der App und bei „Neues Gespräch" - vorher nur über den Knopf „Erinnern", sonst wusste z. B. Mia beim nächsten Mal nichts von der Sitzung. Was beim Schließen nicht mehr fertig wurde, wird beim nächsten Start nachgetragen. Das Merken wird nicht mehr abgebrochen, wenn du währenddessen schreibst.',
    'Dein Daumen liegt neben dem Zeigefinger auf ihrer Haut statt hochzustehen',
  ] },
  { v: '2.91', date: '2026-10-23', items: [
    'Von hinten: deine Hände liegen öfter seitlich auf ihren Hüften statt auf dem Po; nie beide Hände übereinander auf ihrem Rücken',
  ] },
  { v: '2.90', date: '2026-10-23', items: [
    'Anime-Kontur an deinem Körper wird in der Nähe dünner (keine dicken schwarzen Ränder an deinen Händen in der Ich-Sicht)',
    'Fingerglieder drehen sich nur noch in Beugerichtung aus ihrer Haut (kein seitliches Auffächern)',
  ] },
  { v: '2.89', date: '2026-10-23', items: [
    'Gesichts-Kamera beim Reiten näher an ihrem Gesicht',
  ] },
  { v: '2.88', date: '2026-10-23', items: [
    'Peitsche: der Griff liegt jetzt quer in ihrer Faust (statt am Handgelenk), Daumen liegt an',
    'Jubel bei „Gekommen": offene Hände statt Fäuste mit abstehendem Zeigefinger',
  ] },
  { v: '2.87', date: '2026-10-23', items: [
    'Leistung: Haut-Abfragen für ihre Hände nutzen das schnelle Raster; das Halten des Hand-Kontakts greift erst unter ~28 Bildern/s (darüber wirkte deine Hand minimal rutschig)',
  ] },
  { v: '2.86', date: '2026-10-23', items: [
    'Schneller bei knapper Bildrate: der Hand-Kontakt rechnet dann nur jedes zweite Bild neu und hält dazwischen die letzte Lage',
  ] },
  { v: '2.85', date: '2026-10-23', items: [
    'Schneller: der Hand-Kontakt rechnet etwa doppelt so schnell (Haut-Abfragen über ein Raster, weniger Zwischenschritte) - flüssiger auf dem Handy',
  ] },
  { v: '2.84', date: '2026-10-23', items: [
    'Sie liegt - du kniest: ihre Arme schwingen ruhiger (Ellbogen zeigt ins Bett und klappt beim Umgreifen nicht mehr um; seltener und langsamer umgreifen)',
  ] },
  { v: '2.83', date: '2026-10-23', items: [
    'Deine Hand zum Kopf bzw. vom Kopf weg: bewegt sich frei außen herum und legt sich erst am Ziel an - kein Weg mehr durch ihr Gesicht oder ihren Hals',
  ] },
  { v: '2.82', date: '2026-10-23', items: [
    'Von hinten: deine Hand auf ihrem Rücken liegt weiter oben (flacher) - Finger tauchen nicht mehr ins Hohlkreuz',
    'Freie Hand: steckt sie in ihr und ist die Stelle nicht erreichbar, legst du sie an deine Hüfte statt durch sie hindurch zu greifen',
  ] },
  { v: '2.81', date: '2026-10-23', items: [
    'Deine Finger: einzelne Glieder, die noch in ihrer Haut steckten, drehen sich jetzt sanft heraus - beim Reiten im Test keine eintauchenden Fingerspitzen mehr',
  ] },
  { v: '2.80', date: '2026-10-23', items: [
    'Durchswipen: kein Untertitel mehr über dem Bild - die Figur stellt sich nur noch mit Stimme vor',
    'Ihre Arme: Ellbogen klappt beim Umsetzen der Hand nicht mehr um; ruhigere Hände auf ihrer eigenen Haut (ihre Hand legte sich teils auf sich selbst)',
  ] },
  { v: '2.79', date: '2026-10-23', items: [
    'Dein Körper ist jetzt standardmäßig im Anime-Stil (Toon-Licht, Kontur, flache Haare) - abschaltbar unter ⚙',
    'Deine Hände: Finger locker zusammen statt gespreizt; beim Umsetzen hebt sich die Hand kurz an; keine Krallen-Finger mehr (Handballen hebt sich weniger)',
    'Fingerspitzen stecken deutlich seltener in ihr (Messung: von bis zu 15 % der Bilder auf 0-6 %)',
  ] },
  { v: '2.78', date: '2026-10-23', items: [
    'Neu unter ⚙: „Mich im Anime-Stil zeichnen" - dein Körper mit Toon-Licht und Kontur, passt zu den VRM-Figuren',
    'Deine Hände legen sich bei angezogenen Figuren auf den Stoff statt darunter',
    'Ihre Hände liegen auf ihrer eigenen Haut (Oberschenkel, Hüfte, Brust) statt darüber zu schweben',
    'Hand am Kopf: hinten-oben im Haar statt an Schläfe und Auge',
    'Tragen: ihr Kopf weicht deinem aus (keine Köpfe ineinander, Ich-Sicht wieder frei)',
  ] },
  { v: '2.77', date: '2026-10-23', items: [
    'Stellungen: Auswahlmenü statt Durchklicken; Wechsel mit kurzem Abblenden statt verdrehtem Überblenden; sie steht nach einem Wechsel nicht mehr falsch herum',
    'Deine Hände: stecken nicht mehr in ihr (Finger folgen der Rundung, unerreichbare Stellen werden gemieden, Arme gehen außen herum), greifen nie über Kreuz, liegen auf Schulter und Kopf statt vorm Gesicht',
    'Ich-Sicht und VR: dein eigener Kopf (Augen, Mund) ist ausgeblendet',
    'Ihre Haare stoßen an deinem Körper an statt hindurchzugehen',
    'Tragen: ihre Beine bleiben um deine Hüfte; bessere Kameras für Liegen und Tragen',
    '3D-Modelle: eine Liste mit Bildern - Bild antippen nimmt das Modell, Bild/Name direkt dort ändern',
    'Anime aus Bild: Fehler „At most 1 image" behoben (Porträt und Modelle gehen als ein Bild)',
  ] },
  { v: '2.76', date: '2026-10-22', items: [
    'Neue Stellung 🛏️: sie liegt auf dem Rücken (Kissen unter Po und Schultern), du kniest zwischen ihren Beinen - Beine wechseln zwischen aufgestellt, um dich geschlungen und hochgestreckt',
    'Neue Stellung 🫂: du trägst sie im Stehen - deine Hände unter ihrem Po, ihre Beine um deine Hüfte, Arme um deinen Hals',
    'Beide Stellungen werden auch aus dem Gespräch erkannt; „bläst" (mit ä) wird jetzt ebenfalls erkannt',
    'Ihre Hände: Handfläche dreht beim Wechsel weich mit (kein Umklappen des Ellbogens mehr); erreicht sie dich nicht, wechselt die Hand sanft statt zu springen',
  ] },
  { v: '2.75', date: '2026-10-22', items: [
    'Generieren → Anime: nach einem neuen Porträt wählt die App automatisch das passendste deiner importierten Modelle und färbt es nach dem Bild um (Haare, Augen, Haut, Elfenohren, Kleidung) – Lizenz wird beachtet',
    'Mehrere VRM-Dateien auf einmal importieren',
    'Ihre Hände liegen jetzt auf deiner echten Haut (Oberschenkel, Bauch, Brust) statt an geschätzten Punkten; mit Nachregelung gegen Schweben',
    'Kommt eine Hand nicht hin, legt sie sie eine Weile woanders ab statt in der Luft zu hängen',
  ] },
  { v: '2.74', date: '2026-10-22', items: [
    'Titten im Knien: du stehst breiter, eure Oberschenkel gehen nicht mehr ineinander'
  ] },
  { v: '2.73', date: '2026-10-22', items: [
    'Eigene Haut-Texturen für VRoid-Modelle (✏️ → Farben): PNG-Ebenen für Körper oder Gesicht drüberlegen (mit Deckkraft) und eine Normal-Map für mehr Körperform - bleiben auf dem Gerät'
  ] },
  { v: '2.72', date: '2026-10-22', items: [
    'Netzstrümpfe und Spitze passen: das Muster wird jetzt um Bein, Arm und Körper herum abgewickelt - überall gleich große Maschen statt verzerrter Flecken, ohne Naht-Streifen'
  ] },
  { v: '2.71', date: '2026-10-22', items: [
    'Kleidung folgt dem Gespräch: zieht sie sich aus (oder nur BH, Höschen, Strümpfe), wiegt sie die Hüfte, die Hände führen die Kleidung und die Stücke verschwinden nacheinander; „zieht sich wieder an" bringt sie zurück - auch mit selbst entworfener Kleidung, wird gemerkt'
  ] },
  { v: '2.70', date: '2026-10-22', items: [
    'Kleidung entwerfen (VRM-Figuren, ✏️ → Kleidung): BH, Top, Body, Slip, Hotpants, Rock, Strümpfe, Handschuhe, Halsband - je Stück Farbe, Muster (Uni, Spitze, Netz, Streifen, Satin) und Durchsichtigkeit; liegt eng an und bewegt sich mit; fertige Sets zum Antippen',
    '🪄 Anime aus Bild: wählt unter deinen VRM-Modellen die passendste Frisur und übernimmt Haar-, Augen- und Hautfarbe, Figur, Elfenohren und die Kleidung aus ihrem Bild (⚙ oder im Editor)'
  ] },
  { v: '2.69', date: '2026-10-22', items: [
    'Deine Hände: Finger überkreuzen sich nicht mehr (Spreizrichtung korrigiert, nur leicht gespreizt); das Handgelenk knickt nicht mehr ab - der Ellbogen stellt sich passend, sonst hebt sich der Handballen',
    'VRM-Figuren (Anime): Elfenohren - automatisch bei Elfen, im Editor unter „Körper" als Regler „Elfenohren"'
  ] },
  { v: '2.68', date: '2026-10-22', items: [
    'Deine Finger knicken nicht mehr ab: sie beugen sich nur in ihrer natürlichen Richtung, leicht gespreizt, und folgen der Rundung von Po und Hüfte; die Hand wölbt sich (Hohlhand) und neigt sich passend',
    'Deine Hand am Kopf liegt hinten/seitlich statt oben drauf; aus deinen Augen nimmst du sie öfter weg und sie verdeckt nie ihr Gesicht',
    'Baukasten: Elfenohren - automatisch bei Elfen (aus Beschreibung/Phantombild), Regler „Elfenohren" unter ⚙; die Haare werden hinter die Ohren gestrichen'
  ] },
  { v: '2.67', date: '2026-10-22', items: [
    'Deine Hände liegen flach auf ihrer echten Haut (Po, Hüfte, Taille, Schenkel, Rücken, Kopf) - die Oberfläche wird live aus ihrem Modell gelesen, Finger folgen der Rundung, nichts steckt in ihr',
    'Reicht dein Arm nicht ganz, rutscht die Hand auf der Haut nach, statt in sie hineinzugreifen; an Falten wird die Hand herausgeschoben',
    'Gesprochener Text im Bild ist jetzt standardmäßig aus (⚙: „Gesprochenen Text im Bild einblenden")',
    'Unter ⚙ abschaltbar: genaue Hand-Auflage (falls das Handy zu langsam wird)'
  ] },
  { v: '2.66', date: '2026-10-22', items: [
    'Griff: jedes Fingerglied liegt bündig auf dem Schaft (auch an der dickeren Eichel), Daumen legt sich von der anderen Seite herum - nichts steht mehr ab',
    'Handgelenk knickt weniger: die Hand sucht sich selbst die bequemste Lage um den Schaft',
    'Die Hand gleitet über die ganze Länge - von der Wurzel bis über die Eichel, passend zu der Länge aus dem Editor',
    'Brüste schwingen jede für sich (eigene Federhärte, zeitversetzt, leicht seitlich) und werden im Takt angestoßen',
    'Reiten: beim Landen geben die Oberschenkel kurz nach und federn zurück',
    'Arme bewegen sich weicher an (kein Ruck mehr, wenn eine Hand ein neues Ziel ansteuert)',
    '„Kurz davor": sie schaut dich an, nickt, Lust im Gesicht - „Gekommen": sie jubelt mit hochgerissenem Arm, strahlt und legt den Kopf zurück'
  ] },
  { v: '2.65', date: '2026-10-22', items: [
    'Weiche Stellungswechsel: beide Körper, Bett und Kamera gleiten in 1,5 s in die neue Stellung (abschaltbar unter ⚙)',
    'Kollision: ihre Beine weichen deinem Körper aus, statt durch dich hindurchzugehen',
    'Schwung: ihr Oberkörper folgt der Hüfte verzögert, jeder Stoß läuft als Welle nach oben; ab und zu streckt sie den Rücken durch und legt den Kopf zurück',
    'Bett: Matratze gibt unter Knien, Händen und Körpern nach, mit weichen Kontaktschatten (kein Flimmern des Lakens mehr)',
    'Mimik: blinzelt bei Erregung öfter, Brauen heben sich, Augen kneifen bei Stößen kurz zu; Blick wandert zwischen deinem Gesicht und deinem Körper',
    'Du: Finger greifen fester, je schneller es wird; dein Kopf geht in der Ich-Ansicht leicht mit',
    'Licht & Stimmung unter ⚙: Abend, Kerzenlicht, Morgenlicht; optional Tiefenunschärfe in der Nahansicht',
    'Öl glänzt im Takt stärker; Auflösung passt sich automatisch an, damit es auf dem Handy flüssig bleibt'
  ] },
  { v: '2.64', date: '2026-10-22', items: [
    'Füße: beim Knien liegen sie gestreckt flach auf (Spann unten, Zehen nach hinten) statt hochgeklappt - bei dir und bei ihr; liegend fallen deine Füße locker nach außen',
    'Von hinten: ihre Knie stehen weiter auseinander, du kniest dazwischen - keine Beine mehr ineinander',
    'Reiten: ihre Knie liegen neben deiner Hüfte auf dem Bett, Unterschenkel flach nach hinten statt in der Luft',
    'Titten im Knien: sie kniet auf einem Kissen, Knie schweben nicht mehr'
  ] },
  { v: '2.63', date: '2026-10-21', items: [
    'Figuren-Editor: neuer Reiter „Du" - deinen eigenen Körper formen (Figur, Muskeln, Größe, Alter, Hautton, Haarfarbe oder Glatze) und Penis einstellen (Länge, Umfang, Krümmung, beschnitten), mit Vorschau im Studio',
    'Dein Körper bewegt sich weicher: alle Gelenke werden sanft nachgeführt, freie Hand hängt locker, Atmung im Takt',
    'Penis sitzt fest am Körper, ist nicht mehr hohl und hat deinen Hautton; Hodensack neu geformt',
    'Kamera gleitet weich nach (kein Zittern mehr), Stroker-Bewegung weicher gefiltert ohne spürbare Verzögerung'
  ] },
  { v: '2.62', date: '2026-10-21', items: [
    '💋 Neue Stellung „Du liegst - sie bläst": Du liegst auf dem Rücken mit gespreizten Beinen, sie liegt auf dem Bauch zwischen deinen Beinen, die Unterschenkel spielerisch in der Luft. Sie nimmt dich in den Mund und schaut dir dabei in die Augen - aus deiner Sicht (Kamera „Blick von oben") siehst du ihr Gesicht. Mal hält sie dich mit einer Hand an der Wurzel, mal liegen ihre Hände auf deinen Oberschenkeln. Deine Hand liegt auf ihrem Kopf oder im Haar.',
    '🍒 Neue Stellung „Du liegst - zwischen ihren Brüsten": Sie liegt zwischen deinen Beinen, stützt sich hoch, drückt die Brüste um dich zusammen, gleitet im Takt und schaut dich dabei an. Deine Hände an ihren Schultern.',
    'Auswahl über den Stellungs-Knopf (… → 💋 → 🍒) oder aus der Handlung, z. B. „du liegst … sie bläst", „zwischen deinen Beinen … Brüste".',
    '🧍 Dein Körper lebendiger: Atmung folgt Puls und Erregung, der Oberkörper wiegt sich leicht und federt beim Hub mit, der Kopf bewegt sich ein wenig, das Gewicht wandert im Stehen; Finger sind entspannt unterschiedlich gekrümmt und greifen fester, wenn deine Hand auf ihr liegt. Im Liegen schaust du an dir herab, wenn sie unten ist.',
  ] },
  { v: '2.61', date: '2026-10-21', items: [
    '🍈 Neue Stellung „Zwischen ihren Brüsten": Sie kniet vor dem Bett, drückt die Brüste mit beiden Händen um dich zusammen (im Takt etwas fester) und gleitet mit dem Gerät auf und ab - die Knie bleiben stehen. Sie schaut dabei oft zu dir hoch.',
    '🐕 Neue Stellung „Von hinten": Sie ist auf allen vieren auf dem Bett, du kniest hinter ihr und hältst ihre Hüfte. Knie und Hände bleiben fest auf dem Bett, ihr Körper schaukelt dazwischen mit dem Hub. Wechselnde Stile: auf den Händen, auf den Ellbogen, Hohlkreuz, Blick über die Schulter zu dir; ab und zu greift sie mit einer Hand nach hinten an ihren Po. Deine Hände wandern zwischen Hüfte, Taille, Po und Rücken.',
    '👋 Von hinten mit Klaps: Du versohlst ihr den Po (rechte Hand holt aus), sie zuckt und schaut zurück. Mit Öl reibst du ihr den Rücken ein - ihre Haut glänzt danach.',
    'Beide Stellungen: über den Stellungs-Knopf (… → 🍈 → 🐕) oder aus der Handlung („zwischen ihre Brüste", „Tittenfick", „von hinten", „auf allen vieren", „Doggy"). Nur mit eigenen VRM-Figuren.',
    'Blickrichtung des Kopfes wird jetzt im Raum ihres Oberkörpers berechnet - stimmt dadurch auch, wenn sie vorgebeugt oder auf allen vieren ist.',
  ] },
  { v: '2.60', date: '2026-10-21', items: [
    '✏️ Neu: Figuren-Editor für VRM-Figuren - rechts in der 3D-Ansicht ✏️. Sie steht im Studio vor dir, du drehst sie mit dem Finger und schaust ganz, auf den Körper oder ins Gesicht.',
    'Körper: Größe, Kopf (kleiner wirkt erwachsener), Brust, Schultern, Taille, Hüfte, Po, Oberschenkel, Waden, Arme. Längen bleiben, damit Hände und Stellungen genau passen.',
    'Farben: Haut von sehr hell bis dunkel (die Zeichnung des Modells bleibt), Haare (blond, braun, schwarz, kupfer, rot, silber, rosa, lila oder frei per Farbton/Helligkeit) und Augen. Umgefärbt wird die Textur, Schattierung bleibt.',
    'Kleidung Stück für Stück an/aus (sofern das Modell sie als eigene Teile hat und die Lizenz es erlaubt).',
    'Wesen: Temperament, Blickkontakt, Verspieltheit, Lächeln - fließt in ihre Bewegungen, Gesten und Mimik ein.',
    '🧩 Ohne eigene Einstellung wird jede Figur automatisch aus ihrem Phantombild geformt (Haarfarbe, Augenfarbe, Haut, Figur, Brust, Hüfte, Po, Größe). So werden aus einem einzigen VRM-Modell mehrere unterschiedliche Figuren. 🎲 würfelt, ↺ setzt auf das Modell zurück.',
    'Gespeichert wird je Figur und Modell. Nach „Fertig" wird sie neu vermessen - Hand, Mund und Reiten passen zur neuen Form.',
  ] },
  { v: '2.59', date: '2026-10-21', items: [
    '🌊 3D-Figuren viel flüssiger: Jedes Gelenk läuft jetzt gefedert seinem Ziel hinterher statt hart zu springen. Die Bewegung des Geräts wird vor dem Bild weich gefiltert (die Befehle kommen in Stücken, die jeweils kurz stoppten). Ellbogen kippen nicht mehr hin und her. Gemessen: die größten Sprünge von Hand und Arm pro Bild sind 4- bis 6-mal kleiner, das Ruckeln (Ruck) bis zu 10-mal geringer.',
    '🙅 Arme nicht mehr durch den eigenen Körper: Außer dem Rumpf kennt die Figur jetzt auch ihre Brüste und Oberschenkel als Hüllen. Hände und Unterarme werden um sie herumgeführt, Wege machen einen Bogen.',
    '🎭 Jede Figur bewegt sich etwas anders - aus ihren Eigenschaften: forsche Figuren sind schneller, halten mehr Blickkontakt und schauen etwas strenger; zarte bewegen sich ruhiger, legen den Kopf öfter schräg; verspielte gestikulieren mehr, zwinkern und werfen ab und zu einen Luftkuss.',
    '✋ Mit der Hand: wechselnde Techniken - mal mit Drehen im Handgelenk, mal beidhändig (die zweite Hand hält die Wurzel), mal krault sie dabei die Eier, mal neckend langsam. Die Schulter holt mit dem Hub aus.',
    '🐎 Reiten: Stile wechseln alle 15-30 Sekunden - aufrecht, vorgebeugt mit den Händen auf deiner Brust, zurückgelehnt mit den Händen auf deinen Knien, oder stärker kreisend. Bei hoher Erregung legt sie den Kopf in den Nacken und schließt die Augen.',
    '👄 Mit dem Mund: leichtes Drehen des Kopfes, Blickkontakt nach oben, Hüfte wiegt sich.',
    '👐 Deine Hände bewegen sich auch: beim Reiten zwischen ihrer Hüfte, Taille, Oberschenkeln und Brust, beim Blasen auf ihrem Kopf oder im Haar, sonst locker an deiner Seite oder auf ihrer Schulter. Aus deinen Augen gesehen gehen deine Arme nicht quer durchs Bild.',
    '👀 Augen und Gesicht: kleine Blicksprünge, Blinzeln beim Blickwechsel, manchmal doppelt; Mimik blendet weich über; Lächeln, wenn du schreibst; Überraschung beim Antippen; Reaktion, wenn du kommst. Bei Erregung glänzt ihre Haut leicht.',
    '💧 Öl: Sie nimmt eine Flasche, lässt Öl auf dich (Brust, Bauch, Oberschenkel) oder auf ihre Brüste laufen und reibt es mit kreisenden Händen ein - die Haut glänzt danach sichtbar und trocknet über Minuten langsam ab. Kommt aus der Handlung (Öl, einölen …) oder über das Aktions-Menü.',
    '💥 Rechts ist jetzt ein Aktions-Menü: Klaps, Peitsche, Öl, Eier kraulen, Aus.',
    '👁 Aus seinen Augen ist sein eigener Kopf zuverlässig unsichtbar (vorher konnten beim Umschauen Reste davon ins Bild ragen).',
  ] },
  { v: '2.58', date: '2026-10-21', items: [
    '✋ Hände liegen jetzt richtig auf: Die Handfläche dreht sich zur Fläche hin (flach auf deinem Oberschenkel, deiner Brust, an ihrer Hüfte, an ihrer Brust). Der Ellbogen wird so gewählt, dass Ober- und Unterarm nicht durch ihren eigenen Körper gehen - und auf dem Weg zur nächsten Stelle macht die Hand einen größeren Bogen um sie herum. Wechsel laufen weicher an und aus, weite Wege dauern etwas länger.',
    '💥 Klaps und Peitsche: Kommt in der Handlung ein Klaps, Schlag, Versohlen oder eine Peitsche/Gerte vor, holt sie mit der freien Hand aus und schlägt zu - auf deinen Oberschenkel bzw. beim Reiten auf deine Brust. Mit Peitsche hat sie eine in der Hand, deren Riemen frei nachschwingen. Bei jedem Treffer: Klatschen, kurzes Wackeln der Ansicht, Vibration. Zum Ausprobieren rechts 💥 antippen (Klaps → Peitsche → aus).',
    '🥽 VR: Rechts 🥽. Mit einer VR-Brille (z. B. im Quest-Browser) startet eine echte VR-Sitzung - du bist in seinem Körper, schaust dich frei um, sie schaut dich an. Ohne Brille: Handy-VR - das Bild wird für beide Augen geteilt, Handy quer in eine Cardboard-/VR-Halterung, umschauen durch Kopfdrehen, beenden mit zweimal tippen.',
    '👀 Aus seinen Augen ist sein eigener Kopf jetzt ausgeblendet (man sah ihn sonst beim Umschauen von innen).',
    'Die Hand ins eigene Haar ist vorerst raus - der Arm schob dabei die langen Haare vieler Modelle zur Seite.',
  ] },
  { v: '2.57', date: '2026-10-21', items: [
    '🧍 3D-Figuren wirken lebendiger: Freie Hände bleiben nicht mehr stehen, sondern wandern alle paar Sekunden in einem kleinen Bogen woanders hin - auf deinen Oberschenkel, deinen Bauch oder deine Brust, ihre Hüfte, ihren Oberschenkel, an ihre Brust, ins Haar - und streicheln dort leicht. Hände, die auf ihr selbst liegen, werden aus ihrem Körper herausgehalten und kommen nicht vors Gesicht.',
    '🙂 Kopf: bewegt sich ständig ein wenig, legt sich ab und zu schräg, schaut zwischendurch hin, was sie gerade tut, und nickt beim Reden. Beim Reiten federt der Kopf der Bewegung nach.',
    '💃 Körper: Bei der Hand geht der Oberkörper mit dem Arm mit und das Gewicht verlagert sich langsam; beim Reiten kreist das Becken leicht.',
    '👄 Mund zur Stimme: Bei ElevenLabs hört die 3D-Ansicht beim Abspielen mit - der Mund öffnet sich mit der Lautstärke und formt grob a, e, i, o, u. Bei der Android-Stimme folgt er den Vokalen im Text. Beim Reden gestikuliert sie mit der freien Hand, ganz selten zwinkert sie. Bei Erregung werden die Augen halb geschlossen.',
  ] },
  { v: '2.56', date: '2026-10-21', items: [
    '🖼 3D-Modelle mit Bild: In der Modell-Liste (⚙ in der 3D-Ansicht) hat jedes Modell jetzt ein Vorschaubild - das im VRM eingebaute, sonst nimmt die App beim ersten Anzeigen selbst ein Porträt auf. Bild antippen oder 🖼 = eigenes Bild wählen, 📸 = neues Foto aus der 3D-Ansicht (beim gerade gezeigten Modell), ✏ = umbenennen.',
    '🧹 In der Modell-Liste tauchten auch die gespeicherten Tiefenkarten der 3D-Fotos und das Rundumbild als „Modelle" auf. Die sind jetzt raus.',
  ] },
  { v: '2.55', date: '2026-10-21', items: [
    '🧍 Live-Gespräch mit 3D-Figur: Das Bild zuckte ständig, weil sich die Größenanpassung immer wieder selbst auslöste. Behoben. Außerdem wechselt die Stellung durch das Gesprochene höchstens alle 20 Sekunden (vorher alle 5).',
    '👗 Kleidung an/aus direkt in der 3D-Ansicht: rechts der Knopf 👗/👙, gilt je Modell. Die App prüft beim Laden, ob unter der Kleidung ein vollständiger Körper ist - fehlen dort Teile, bleibt die Figur von sich aus angezogen.',
    '✋ Mit der Hand: Sie rückt so nah heran, dass ihr Arm den ganzen Hub erreicht. Vorher war der Arm bei vielen Figuren zu kurz - die Hand hing gestreckt an der Spitze und bewegte sich nicht mit.',
    '🧍 Der rosa Zylinder (Gerät aus der einfachen Ansicht) blieb im Zimmer stehen und steckte z. B. in ihrem Körper. Er ist im Zimmer jetzt immer aus.',
    '👄 Mit dem Mund: Ihre Hände liegen auf deinen Oberschenkeln statt vor ihrem Gesicht.',
    '🐎 Reiten: Der Penis zeigt nicht mehr leicht nach vorn (kam vorn am Bauch heraus), und deine Hände greifen nicht mehr über Kreuz.',
    '👆 Antippen: Nur noch die Brust wippt (über die Federknochen des Modells), nicht mehr die ganze Figur.',
  ] },
  { v: '2.54', date: '2026-10-21', items: [
    '🧍 Test: 3D-Figur im Live-Gespräch. Unter Szene & Regeln → „Darstellung (Test)" auf „3D-Figur" stellen, oder im Gespräch ⋯ → „🧍 3D-Figur (Test)". Sie spricht (Mund und Untertitel) und bewegt sich im Takt von Gerät 1; Eingabe, Anruf, Kurz davor und Stopp bleiben unten bedienbar. ‹ oben links führt zurück zum Verlauf. Standard bleibt Bild und Verlauf.',
    '▶ Probelauf in der 3D-Ansicht: Die Figur wurde mit der Zeit immer schneller (nach ein, zwei Minuten raste sie). Jetzt bleibt das Tempo ruhig bei etwa 30-48 Takten pro Minute.',
    '🌀 3D-Foto: Sie wird jetzt als eigene Ebene vom Hintergrund getrennt, die Lücke dahinter wird aus der Umgebung aufgefüllt. Keine verschmierten Streifen mehr an ihren Rändern. Die Stärke startet sanfter.',
    '🗑 Die Intim-Beschreibung der Ich-Figur ist komplett entfernt (Feld, Foto-Ansichten, Phantombild Intimbereich). Gespeicherte Angaben werden beim Start gelöscht und gehen in keine Bilder und Gespräche mehr ein. Der 3D-Penis nutzt nur noch die Regler unter ⚙.',
  ] },
  { v: '2.53', date: '2026-10-20', items: [
    '👁 Neu: „Sie sieht dich" - in der 3D-Ansicht rechts 👁 antippen. Die Frontkamera erkennt deinen Kopf (alles bleibt auf dem Handy, kein Bild wird gesendet). Bewegst du den Kopf, verschiebt sich die Ansicht wie durch ein Fenster, und sie hält Blickkontakt. Schaust du länger weg, merkt sie es.',
    '👁 Auch im 3D-Foto: „👁 Kopf" - das Bild folgt deinem Kopf statt dem Kippen.',
    '📱 Die Knöpfe zum Umschauen und für den Blickkontakt sitzen jetzt rechts unter der Leiste, damit der Figurenname oben wieder Platz hat.',
  ] },
  { v: '2.52', date: '2026-10-20', items: [
    '🌐 3D: Rundumbild aus der Geschichte - unter ⚙ → Umgebung „Rundumbild aus der Geschichte (KI)". Die KI bestimmt aus dem Gespräch, wo ihr gerade seid, und malt daraus eine 360°-Umgebung. Bett, du und sie bleiben echte 3D-Körper mittendrin. „🔄 Neues Rundumbild malen", wenn sich der Ort ändert.',
    '📱 3D: Umschauen als Til - oben 📱 antippen und das Handy drehen, oder im Ich-Blick mit dem Finger ziehen. Die Kamera bleibt in deinem Kopf, du drehst nur den Blick (auch nach hinten und oben).',
  ] },
  { v: '2.51', date: '2026-10-20', items: [
    '🌀 3D-Foto: Aus jedem Porträt (Figurenkarte, Knopf 🌀) und jedem Galeriebild (🌀 3D) wird ein Bild mit Tiefe. Handy kippen oder mit dem Finger ziehen: nahe und ferne Teile verschieben sich gegeneinander. Ihr Gesicht bleibt dabei stehen, dadurch wirkt es, als würde sie dich ansehen und dir folgen. Die Tiefe berechnet ein kleines KI-Modell direkt auf dem Handy (einmal ca. 27 MB laden, danach gespeichert).',
  ] },
  { v: '2.50', date: '2026-10-20', items: [
    '🧍 3D: Eigene VRM-Figuren können jetzt alles: Hand, Mund und Reiten, im Zimmer, mit dir und deinem Penis statt dem Zylinder. Antippen lässt sie wippen.',
    '🧍 3D: VRM-Kleidung lässt sich ausziehen (⚙ → „Kleidung ausziehen"), soweit das Modell es zulässt. Bei Modellen, deren Lizenz keine sexuelle Darstellung erlaubt, bleibt sie an. Die VRM-Datei kannst du dort auch wieder als Datei speichern.',
    '🧍 3D: Reiten natürlicher - Knie und Füße bleiben auf dem Bett, das Becken rollt und hebt sich, statt dass der ganze Körper hüpft.',
    '🧍 3D: Beim Reiten ist das Kopfteil des Bettes weg, es hat die Sicht verdeckt.',
  ] },
  { v: '2.49', date: '2026-10-20', items: [
    '🧍 3D: Du bist jetzt mit im Bild - dein Körper aus deinem Profil (Größe, Figur, Alter, Haut, Haare). Die Kamera sitzt in deinen Augen; beim Reiten liegst du unter ihr, sonst stehst du vor ihr. Unter ⚙ „Dein Körper" an-/abschaltbar und nachjustierbar. Braucht die neue koerper.bin.',
    '🧍 3D: Antippen lässt ihre Brüste wippen (Ziehen dreht weiter die Ansicht).',
    '🧍 3D: Beim Blasen bewegt sich der ganze Oberkörper mit, die Hüfte bleibt fast ruhig; Schultern und Becken wiegen leicht.',
    '🧍 3D: Natürlichere Hände und Arme - Hände liegen flach auf deinem Bauch, ihren oder deinen Oberschenkeln, Ellbogen nach außen/unten. Deine Hände halten ihre Hüften bzw. ihren Kopf.',
    '🧍 3D: Haare deutlich besser (richtige Farbe statt fast schwarz, Haaransatz, Strähnen-Schichten statt Helm), hellere Haut, ruhigerer Gesichtsausdruck. Die Gesichtsübernahme aus dem Porträt ist jetzt standardmäßig aus (unter ⚙ als „experimentell" zuschaltbar).',
    '🧍 3D: Eigene VRM-Dateien aus VRoid (VRM 0.x) knien jetzt richtig, statt mit erhobenem Arm zu stehen.',
  ] },
  { v: '2.48', date: '2026-10-19', items: [
    '⏳ Gesunder Umgang: Alle Grenzen sind jetzt jederzeit frei einstellbar - Tageslimit, Pause, Nachtruhe (z. B. 22 auf 23 Uhr), Tabuzeit, freier Wochentag, Kalendertage, „Nach dem Höhepunkt". Strenger wie lockerer gilt sofort; beim Lockern kommt nur eine kurze Rückfrage. Noch offene „ab morgen"-Änderungen aus früheren Versionen werden gleich übernommen.',
  ] },
  { v: '2.47', date: '2026-10-19', items: [
    '⏳ Tabuzeit tagsüber lässt sich wieder frei ändern: Tage abwählen, Uhrzeiten verschieben, ganz abschalten - das gilt sofort, solange die Tabuzeit gerade nicht läuft. Nur während der gesperrten Zeit wird Lockern erst ab morgen wirksam (und zählt dann auch für den Nutzungsindex).',
  ] },
  { v: '2.46', date: '2026-10-19', items: [
    '📸 Portfolio und „Galerien auffüllen" machen jetzt 3 statt 4 Bilder je Figur (Porträt, Outfit, Akt - das Halbakt-Bild entfällt). Spart ein Viertel der Bildkosten; vorhandene Bilder bleiben.',
  ] },
  { v: '2.45', date: '2026-10-19', items: [
    '🃏 Karten des Abends als wachsender Stapel: Neue Karten kommen oben dazu, die alten bleiben darunter - einfach weiter nach unten wischen (mit Hinweis „Ältere Karten" und Datum je Karte). „🎲 3 neue" legt drei frische Karten oben auf, „＋1" eine einzelne. Die Figuren vermeiden dabei, was es schon gab. Jede alte Karte lässt sich jederzeit nochmal spielen; 🗑 nimmt eine Karte aus dem Stapel. Es bleiben die letzten 60.',
    'Bilder und Vorstellungen entstehen von selbst nur für neue Karten - ältere ohne Bild bekommen eins auf Tipp (↻ Bild). Die Karten von heute sind schon im Stapel.',
  ] },
  { v: '2.44', date: '2026-10-19', items: [
    '🧍 3D: Weißer Bildschirm behoben - die Grafik hat den Grafikchip überfordert, er hat aufgegeben. Jetzt gibt es drei Grafikstufen (⚙ → Grafik: hoch / mittel / einfach), Standard ist „mittel" (einfachere Materialien, schärfere Schatten, keine Umgebungsreflexe). Die Shader werden vor dem ersten Bild im Hintergrund vorbereitet. Gibt der Grafikchip trotzdem auf, startet die Ansicht von selbst eine Stufe einfacher neu.',
    'Im Protokoll steht jetzt, welcher Grafikchip erkannt wurde, welche Stufe läuft und ob etwas schiefging (Zeilen „3D: …").',
  ] },
  { v: '2.43', date: '2026-10-19', items: [
    '🛏 3D: Sie ist jetzt in einem Schlafzimmer - Bett mit Laken und Kissen, Holzboden, Nachttischlampe, flackernde Kerzen. Beim Reiten liegst du auf dem Bett (angedeuteter Körper, Decke über den Beinen), bei Hand und Mund stehst du an der Bettkante.',
    '💡 Warmes Abendlicht mit echten Schatten (Arm auf Bauch, Brüste, Haare), dazu Abdunklung in Hautfalten (unter der Brust, Achseln, Leisten, Hals), Umgebungsreflexe und eine leichte Vignette.',
    '🙂 Ihr Gesicht aus dem Porträt: Die Bild-KI bestimmt einmal Augen, Nase, Mund und Kinn im Porträt, dann wird ihr echtes Gesicht (Brauen, Lippen, Make-up, Teint) auf das 3D-Gesicht übertragen und der Hautton des ganzen Körpers angeglichen. Unter ⚙ abschaltbar; „🎯 Gesichtspunkte" zeigt die Punkte zum Nachziehen, falls etwas verrutscht ist.',
    '💇 Haare: Der Oberkopf ist jetzt glatt und glänzend statt zerzaust, die langen Strähnen fallen hinten und seitlich.',
    'Neue koerper.bin - bitte im Repository ersetzen.',
  ] },
  { v: '2.42', date: '2026-10-19', items: [
    '🧍 3D: Stellungen je nach Handlung - mit der Hand, mit dem Mund (ihr Mund gleitet im Takt des Geräts am Schaft entlang, die Augen schauen zu dir hoch) und sie reitet dich (aus deiner Sicht von unten, ihr Becken folgt dem Gerät). Was die Figuren sagen oder erzählen („bläst", „setzt sich auf dich", „reitet" …) wechselt die Stellung von selbst, mit kurzer Blende. Der neue Knopf oben (Auto / ✋ / 👄 / 🐎) legt sie auch fest.',
    '✋ Die zweite Hand folgt der Handlung: krault deine Eier, kneift oder zwirbelt ihre Nippel, streichelt sich, holt zum Klaps aus - sonst ruht sie auf ihrem Schenkel.',
    '💄 Schöneres Gesicht: Wimpern, die beim Blinzeln mitgehen, echte Mimik (Lidschluss, Schlafzimmerblick, Lächeln, geöffnete Lippen, Brauen - stärker mit der Erregung), dezenter Lidschatten, feinere Brauen, natürlichere Lippen; ausgewogenere Grundzüge (Nase, Augen, Wangenknochen, Kinn). Weicheres Licht mit Umgebungsreflexen, Haut mit Glanz und Rötungen; Haare liegen sauberer und fallen nicht mehr ins Gesicht.',
    'Neue koerper.bin (ca. 3 MB) - bitte im Repository ersetzen; die App lädt sie dann einmal neu.',
  ] },
  { v: '2.41', date: '2026-10-19', items: [
    '🧍 3D-Körper aus dem Baukasten: Jede weibliche Figur bekommt in der 3D-Ansicht automatisch einen eigenen, erwachsenen, nackten Körper - gebaut aus ihrem Phantombild (Figur, Größe, Brust, Po, Hüfte, Taille, Lippen, Nase, Gesichtsform, Hautton, Augen- und Haarfarbe, Frisur, Sommersprossen). Kein fremder Dienst, keine Kosten. Sie kniet vor dir, ihre Hand liegt um deinen Penis und läuft genau mit dem Gerät; Brüste und Haare schwingen mit (Physik), sie schaut dich an, blinzelt, ihr Mund bewegt sich, wenn sie spricht, sie atmet mit deinem Puls.',
    '🍆 Dein Penis in 3D aus deinem Profil (Phantombild Intimbereich bzw. Beschreibung): Länge, Umfang, Krümmung, Eichel, Adern, beschnitten oder nicht, Hoden, Hautton. Unter ⚙ lässt sich Länge und Umfang nachjustieren.',
    '⚙ in der 3D-Ansicht: Regler für ihren Körper (Oberweite, Straffheit, Po, Hüfte, Taille, Figur, Muskeln, Größe, Lippen, Haut-, Augen- und Haarfarbe, Haarlänge, Pony) - gilt nur für 3D; „Wieder aus dem Phantombild" setzt zurück. Eine eigene VRM-Datei pro Figur hat weiterhin Vorrang.',
    'Einmalig nötig: die Datei koerper.bin (ca. 3 MB) neben die index.html ins Repository legen - oder in der 3D-Ansicht einmal auswählen, dann bleibt sie auf dem Gerät.',
  ] },
  { v: '2.40', date: '2026-10-19', items: [
    '🧍 3D-Ansicht: Das Testmodell ist entfernt (es wirkte zu jung für diese Szene) und wird, falls schon geladen, gelöscht. Es zählen nur noch eigene Modelle erwachsener Figuren.',
  ] },
  { v: '2.39', date: '2026-10-19', items: [
    '🧍 3D-Ansicht: In der Ansicht von oben schaut sie jetzt zu dir hoch statt nach unten (Kopfneigung war vertauscht), und der Bildausschnitt zeigt ihr Gesicht ganz.',
  ] },
  { v: '2.38', date: '2026-10-19', items: [
    '🧍 3D-Ansicht (erster Prototyp): Eine Figur als 3D-Avatar im VRM-Format. Ihre Hand folgt genau den Positionen, die an Gerät 1 gehen - Bild und Gerät laufen aus derselben Quelle, ohne Video und ohne Kosten. Sie schaut dich an, blinzelt, schaut ab und zu weg, atmet im Takt deines Pulses, Haare und Kleidung schwingen mit, der Mund bewegt sich, wenn sie spricht (mit Untertitel). Öffnen: 🧍 oben in der Sitzung oder in der Figurenkarte. 🎥 wechselt die Perspektive, Wischen dreht die Kamera, ▶ = Probelauf ohne Gerät, ⚙ = Modelle (VRM-Datei laden, pro Figur zuordnen, Standardmodell, Testmodell) und Gleichlauf (Verzögerung, Richtung). Eigene Figuren baust du kostenlos in VRoid Studio. Die Modelle bleiben auf dem Gerät und sind nicht in der Sicherung.',
  ] },
  { v: '2.37', date: '2026-10-18', items: [
    '💘 Durchswipen mit Vorstellung: Jede Figur spielt beim Erscheinen ihre schon vorhandene, vertonte Vorstellung ab (die aus der Figurenkarte) - mit Untertitel und sanftem Heranzoomen. Wischen oder Zurück stoppt sie. 🔊 oben schaltet das automatische Abspielen aus und an; 🔊 auf der Karte spielt sie nochmal. Hat eine Figur noch keine Vorstellung, steht dort 🎙 - antippen erzeugt sie einmalig; von selbst wird nichts Neues bezahlt.',
    '🌡 Nutzungsindex unter „Ich": ein farbiger Wert von 0 bis 100, der zeigt, ob die Nutzung kippt. Angelehnt an die WHO-Kriterien für zwanghaftes Sexualverhalten (ICD-11) und das Sechs-Komponenten-Modell der Verhaltenssucht: gemessen werden Häufigkeit, Dauer, Steigerung zur Vorwoche, Kontrolle (über dem Limit, Grenzen gelockert, trotz Sperre geöffnet), nächtliche Nutzung und lange Sitzungen am Stück; dazu ein Selbsttest mit acht Fragen (letzte 4 Wochen). Grün - Gelb - Orange - Rot - Tiefrot. Bei Tiefrot spricht Mila es von sich aus an (höchstens alle drei Tage, nie mitten in einer Sitzung). Keine Diagnose, aber ein ehrlicher Spiegel.',
    '⏳ Gesunder Umgang: Tabuzeit tagsüber - etwa während der Arbeit von 8 bis 17 Uhr. Zeitraum wählen und die Wochentage antippen (vorgewählt Mo-Fr); in dieser Zeit ist die App zu und öffnet sich danach von selbst wieder. Wie bei den anderen Grenzen: Verschärfen gilt sofort, Lockern (kürzere Zeit, weniger Tage, abschalten) erst ab dem nächsten Tag.',
  ] },
  { v: '2.36', date: '2026-10-18', items: [
    '🃏 Karten des Abends stellen sich jetzt selbst vor: Die Figuren einer Karte sprechen dich in ihrer Stimme an - wer sie sind, was sie heute mit dir vorhaben, ein verlockender Ausblick. Beim Wischen zur nächsten Karte beginnt deren Vorstellung von selbst, mit Untertitel und sanftem Heranzoomen. 🔊 oben schaltet das automatische Vorstellen aus und an; „🔊 Vorstellen" auf jeder Karte spielt es nochmal. Ältere Karten bekommen ihre Vorstellung beim ersten Ansehen nachgereicht.',
  ] },
  { v: '2.35', date: '2026-10-16', items: [
    '🍾 Neues Spiel „Wahrheit oder Pflicht" (Spielen → Mit Gerät): 2 bis 4 Figuren, Stufe sanft/frech/heiß. Die Flasche dreht sich animiert zwischen dir und den Figuren. Zeigt sie auf dich, wählst du Wahrheit oder Pflicht - Pflichten können ein Foto von dir verlangen (📷 aufnehmen, das Bildmodell sieht es sich an, sie reagiert genau darauf; in die Galerie nur, wenn du willst), das Gerät eine Minute übernehmen oder dich etwas sagen oder tun lassen. Verweigern gibt eine Strafe. Zeigt sie auf eine Figur, spielen die Figuren untereinander.',
    '🎙 Mehr Sprachbefehle direkt aufs Gerät, ohne auf die KI zu warten: neben „schneller", „langsamer", „stopp" jetzt auch „tiefer"/„länger", „kürzer", „an der Spitze", „an der Basis" und „weiter". „Nicht aufhören" wurde vorher als „aufhören" verstanden - behoben. Der Wunsch bleibt ein paar Minuten als Richtung bestehen.',
    '💾 Sicherung jede Woche: Ist die letzte Sicherung älter als 7 Tage, fragt die App (nicht mitten in einer Sitzung) und sichert mit einem Tipp; das Kennwort kann auf dem Gerät gemerkt werden. Auch im Menü unter „Sicherung".',
    '🗣 Günstige Stimmen (Menü): Venice-Sprachmodelle anhören (Preis pro Minute steht dabei) und einzelnen Figuren oder dem Erzähler geben - statt ElevenLabs. Klangmarken wie [lacht] gehen dabei verloren. Der Verbrauch zählt mit.',
  ] },
  { v: '2.34', date: '2026-10-16', items: [
    'Mehrere Figuren dürfen jetzt zwischendurch miteinander scherzen, sich necken und zusammen herzhaft lachen - passend zur Stimmung, nicht ständig.',
    'Neue Geräusche zur Handlung: Peitsche oder Gerte knallt (darf alle 15 Sekunden wieder), Handschellen klicken, Kette rasselt. Die Figuren wissen, dass du solche Geräusche hörst, und setzen sie ein, wenn es passt. Voraussetzung: „Geräusche zur Handlung" ist an (Einrichtungsblatt) und ein ElevenLabs-Schlüssel ist eingetragen; jedes Geräusch wird einmal erzeugt und dann gespeichert.',
  ] },
  { v: '2.33', date: '2026-10-15', items: [
    '💶 Verbrauch unter Ich: was heute, in 7 und in 30 Tagen bei Venice angefallen ist (Antworten nach den Token-Angaben, Bilder nach Stückpreis), wie viele Zeichen ElevenLabs gesprochen hat - und mit „↻ Guthaben" der echte Stand: Venice-Guthaben in Dollar und ElevenLabs-Zeichen deines Tarifs mit Datum der Erneuerung. Wird ein Guthaben knapp, sagt die App es einmal am Tag; Mila weiß es auch.',
    'Figuren können jetzt herzhaft lachen, kichern, losprusten - und schreien, wenn die Situation es hergibt (Höhepunkt, Überraschung, Übermut). Gilt für Figuren mit emotionaler Stimme (ElevenLabs v3/v4).',
  ] },
  { v: '2.32', date: '2026-10-15', items: [
    '📒 Werkstattbuch (Menü, oder 📒 bei Mila): Jede Sitzung wird laufend gesichert - auch wenn du den Browser schließt, bleibt sie erhalten (die letzten 40). Nach einer Sitzung oder beim nächsten Start wertet Mila das Neue aus und trägt Auffälligkeiten mit Belegen, vermuteter Ursache und Vorschlag ein; Gleiches fasst sie zusammen statt es doppelt zu notieren.',
    'Notizen für Claude: einfach „Notiz: …" an Mila schreiben oder im Werkstattbuch auf „📝 Notiz". Landet mit Zeit und Bildschirm im Werkstattbuch.',
    '„📤 Bericht für Claude": alle offenen Punkte, deine Notizen, geänderte Einstellungen, Kennzahlen und das Protokoll der letzten Sitzung (oder aller seit dem letzten Bericht) als eine Datei zum Weitergeben. Gesprächstext nur, wenn du es ankreuzt.',
    'Mila darf Einstellungen vorschlagen - nur aus einer festen Liste (Sprechpause, Tempolimit, Hinhalten, Körpergeräusche als Kurz-davor-Auslöser, Dazwischenreden, Bilder über Vorlage, Bereit-Check). Nie von selbst: Du tippst „Übernehmen", kannst „Diskutieren" oder ablehnen, und jede Änderung lässt sich im Werkstattbuch rückgängig machen.',
  ] },
  { v: '2.31', date: '2026-10-15', items: [
    '⏱ Neues Spiel „Auf die Minute" (Spielen → Mit Gerät): Zeit einstellen (5 bis 60 Minuten) und wie viele Kanten du unterwegs willst, Figuren wählen, Szene selbst schreiben oder 🎲 würfeln. Genau zur Zielminute sollst du kommen. Die Figuren kennen Plan, Restzeit und - mit Pulsgurt oder Kopfhörern - deinen Zustand und steuern Worte und Tempo danach; die App bremst das Gerät, wenn du dem Plan voraus bist, und legt zu, wenn du hinterher bist. Kommen ist erst im Finale erlaubt. Am Ende steht, wie genau es gepasst hat; die Dauer deines Finales lernt die App mit.',
    '? Neue Hilfe: Mila (Fragezeichen oben oder im Menü) kennt die App, sieht den aktuellen Zustand und wertet auf Knopfdruck das Protokoll direkt in der App aus - ohne Kopieren. Gesprächstext bekommt sie nur, wenn du es ankreuzt. Sie kann Bildschirme öffnen und eine kurze Tour durch die App geben. Ein roter Punkt am Fragezeichen zeigt Programmfehler seit dem Start.',
  ] },
  { v: '2.30', date: '2026-10-12', items: [
    'Bilder über die Vorlage auch bei Figuren ohne Original-Porträt: Fehlte das große Original (bei dir 36 Porträts), fiel die App bisher still auf „aus der Beschreibung" zurück - die Bilder sahen der Figur dann kaum ähnlich. Jetzt geht in dem Fall das kleine Vorschaubild hochskaliert als Vorlage mit (Portfolio, Szenenbilder, Fotoshooting, mehrere Figuren, Ich). Im Protokoll steht dann „nur Vorschaubild - Original fehlt".',
    'Ein pixeliges Vorschaubild wird dabei nicht selbst als Porträt in die Galerie gelegt - das Porträt wird über die Vorlage neu gemacht.',
  ] },
  { v: '2.29', date: '2026-10-11', items: [
    'Akt-Bilder von Männern (auch vom Ich) zeigen jetzt ausdrücklich einen anatomisch vollständigen Körper - vorher glättete das Bildmodell den Intimbereich oft weg.',
    'Die hinterlegte Intim-Beschreibung geht jetzt auch in Akt- und Halbakt-Bilder des Portfolios (bisher nur in Szenenbilder) - auch beim Weg über die Vorlage. Altes Bild über „Aus Galerie" entfernen und „Galerien auffüllen" drücken: Es wird nur das fehlende Bild neu gemacht.',
  ] },
  { v: '2.28', date: '2026-10-11', items: [
    'Behoben: Mit eingeschaltetem „Sie entscheidet" startete die App nicht mehr (Sperrbildschirm ohne Tastenfeld). Ein Wert wurde beim Start abgefragt, bevor er angelegt war.',
    'Startet die App einmal nicht, zeigt sie jetzt nach 6 Sekunden einen Hinweis mit Neu-laden-Knopf und dem Fehlertext statt einer leeren Sperre.',
  ] },
  { v: '2.27', date: '2026-10-11', items: [
    'Neue Gruppe „Arcade" in Spielen - mit Versuchung und drei neuen Spielen.',
    '🗺️ Nachtjagd: eine nächtliche Stadt mit sechs Vierteln (Bar-Meile, Strand, Club, Hafen, Elfenwald, Bibliothek). Jede Figur bekommt aus ihren Eigenschaften einen Typ (Dominant, Zärtlich, Verspielt, Wild, Schüchtern) und eine Seltenheit. Streif umher, sprich sie an und gewinn sie im Duell: Kompliment, Necken, Standhaft, Verführen, Verbündete aus deinem Team, Drinks und Rosen aus der Tasche. Ihre Angriffe sind Bewegungen des Geräts und zehren an deiner Ausdauer - mit Pulsgurt umso mehr, je höher dein Puls. Wer gewonnen ist, kommt ins Team und steigt auf; zwei Siege in einem Viertel rufen den Champion, drei Abzeichen öffnen den Palast der Königin der Nacht. Dein Team bleibt gespeichert.',
    '🎵 Im Takt: drei Neon-Bahnen laufen auf sie zu, die Musik entsteht live im Handy. Triff die Noten im Takt (Perfekt/Gut, Haltenoten) - das Gerät bewegt sich synchron. Solange du sauber triffst, hast du die Kontrolle und sie bleibt sanft; verpasst du, übernimmt sie. Alle acht Takte wird es schneller. Wertung S bis D und Bestenliste.',
    '🏚️ Das Haus: ein dunkles Herrenhaus, nur Taschenlampe und Kerzen. Finde drei Schlüssel und schleich hinaus, während bis zu drei Figuren mit sichtbarem Blickfeld patrouillieren. Rennen ist laut, in Schränken bist du unsichtbar. Wer dich erwischt, hat dich 30 Sekunden lang (in drei Stufen), danach lässt sie dich laufen. Jedes Stockwerk wird schneller.',
    'Alle drei: Kurz davor stoppt das Gerät und gibt Luft, Pause hält alles an, die Zurück-Taste pausiert, und alles endet mit Gekommen.',
  ] },
  { v: '2.26', date: '2026-10-11', items: [
    '🌠 Neues Spiel „Versuchung" (Spielen → Mit Gerät): Du bist der Mond am unteren Rand, sie steht oben und wirft dir Küsse, Hände, Zungen, Federn, Herzen und Flammen entgegen. Weich mit dem Finger aus - kühle Tropfen schießen automatisch und lösen sie auf. Jeder Treffer wird sofort zur Bewegung des Geräts, Treffer kurz hintereinander stapeln sich zu längeren, schnelleren, wilderen Folgen. Alle 30 Sekunden eine Stufe schneller und dichter, ab Stufe 2 greift sie selbst mit einer Salve an. Einsammeln: ❄️ Eisatem (Dreifachschuss), 🛡️ Schild, ⏳ Zeitlupe, 🌙 Mondbombe (räumt alles ab). Sie kommentiert mit ihrer Stimme. „🔥 Kurz davor" bremst kurz ab, „💦 Gekommen" beendet das Spiel - mit Punkten, Bestenliste und Höhepunkt-Karte.'
  ] },
  { v: '2.25', date: '2026-10-11', items: [
    'Galerien auffüllen: Der Knopf unter Figuren füllt jede Figur auf mindestens 4 Galeriebilder auf - wer schon 4 hat, wird übersprungen, statt jedes Mal oben neu anzufangen. Es kommen zuerst die Aufnahmen, die es von ihr noch nicht gibt. Nochmal tippen hält an.',
    'Auch dein Ich bekommt Galeriebilder (als Mann fotografiert). In deiner Galerie landen außerdem Szenenbilder, auf denen du oder ein Teil von dir zu sehen bist - Hände, Beine, Körper in der Ich-Perspektive. Bilder ganz ohne dich bleiben bei den Figuren.'
  ] },
  { v: '2.24', date: '2026-10-09', items: [
    'Sicherung: „🖼 Nur Bilder zurückholen" legt Galerie und Porträt-Originale aus einer Sicherung zurück, ohne sonst etwas zu ändern, und macht die Vorschaubilder wieder scharf. „🧹 Fehlende Bilder aus der Galerie entfernen" räumt danach leere Kacheln weg.',
    '„Protokoll kopieren" steht jetzt auch im Seitenmenü.'
  ] },
  { v: '2.23', date: '2026-10-09', items: [
    'Als App installierbar: Mit den neuen Dateien neben index.html (manifest.webmanifest, sw.js, Symbole) bietet Chrome „App installieren" an. Eigenes Notiz-Symbol ohne Chrome-Abzeichen, öffnet ohne Adressleiste. Im Seitenmenü erscheint dafür auch „📲 Als App installieren".'
  ] },
  { v: '2.22', date: '2026-10-09', items: [
    'Bild-Datenbank: Schließt der Browser die Verbindung im Hintergrund, öffnet die App sie neu, statt danach schwarze Galerie-Kacheln und unscharfe Porträts zu zeigen.',
    'Vorschaubilder werden nur noch verkleinert, wenn das Original nachweislich in der Bild-Datenbank liegt.',
    'Protokoll: neue Zeile „Speicher" mit Bildern, Galerie, fehlenden Originalen und belegtem Platz.'
  ] },
  { v: '2.21', date: '2026-10-09', items: [
    'Neue Aufteilung: vier Tabs - Start, Spielen, Figuren, Ich. Alle Spiele stehen unter „Spielen" in vier Gruppen (Begegnungen, Mit Gerät, Erzählt, Messen). „Sie entscheidet" und die Geschichte sind dort eigene Spiele.',
    'Live und Geschichte laufen im Vollbild mit den gewohnten Knöpfen, dazu 🔥 👍 👎 am rechten Rand. ✕ oben links beendet die Sitzung, ⚙ öffnet Szene und Regeln. Szene, Besetzung, Spiel und Regeln (Hinhalten, Sie entscheidet, Bereit-Check) stehen vor dem Start in einem Blatt.',
    'Start: „Weitermachen" bringt dich in die letzte Sitzung zurück, darunter die zwei zuletzt gespielten Spiele. Oben eine Statuszeile (Gerät, Puls, Kopfhörer) statt sieben Chips - antippen öffnet alle Verbindungen mit Knopf, dazu Ton und Protokoll.',
    'Ich: Woche, Gelerntes, Medaillen, Gesunder Umgang und die ganze Auswertung an einem Ort.',
    'Einstellungen in fünf Gruppen mit Suche. Der Figuren-Konfigurator ist unter Figuren, Gesunder Umgang unter Ich.',
    'Die Zurück-Taste des Handys schließt jetzt die oberste Ebene (Blatt, Spiel, Figurenkarte, Seite) statt die ganze App.',
    'Technik: „Neues Gespräch" setzt alles an einer Stelle zurück. Ein spät fertiges Foto landet nicht mehr im nächsten Gespräch, und solange es entsteht, steht ein Hinweis im Gespräch. Spiele starten ohne Kennenlern-Stillstand. Schreibst du im Anruf über Lautsprecher, bleibt das Mikro bis zum Ende der Antwort zu. Mit Kopfhörern kannst du jederzeit dazwischenreden (abschaltbar). Bricht das Netz beim Laden einer Stimme ab, hängt die Antwort nicht mehr. Die App bittet den Browser, ihre Daten nicht zu löschen, räumt alte gesprochene Sätze über 300 MB auf und verkleinert Vorschaubilder, wenn der kleine Speicher voll wird. Karten des Abends zeigen nach dem Mischen die richtigen Bilder. Die Änderungsliste zeigt die letzten 30 Versionen.'
  ] },
  { v: '2.20', date: '2026-10-09', items: [
    '📸 Fotoshooting: In der Bildmitte steht jetzt, was gerade passiert („Sie setzt deine Anweisung um …", „Foto wird entwickelt …"). Drückst du währenddessen noch einmal, wird das nächste Foto vorgemerkt statt verschluckt.',
    '📸 POV-Fotos aus deiner Sicht als Fotograf sind wieder dabei, als eine von sechs Perspektiven.',
    '📸 Sie redet nicht mehr ohne Punkt und Komma: höchstens drei kurze Zeilen, eine Pose pro Antwort, und nach einer Pose verharrt sie kurz, bevor sie weiterspricht.',
    'Pulsgurt versucht bis zu sechsmal, sich neu zu verbinden. Gleiche Atemlaute werden nicht mehr mehrfach bestellt. Musik und Kulisse geben ihren Speicher beim Wechsel frei. Die Altersprüfung erkennt jetzt auch „Alter 19", „19 Jahre" und „Lena, 19, …".'
  ] },
  { v: '2.19', date: '2026-10-09', items: [
    '📸 Fotoshooting: Jede Anweisung unterbricht, was sie gerade noch sagt - vorher stauten sich die Antworten und sie reagierte erst zwei Anweisungen später. Das Foto entsteht jetzt aus ihrer Antwort (was sie wirklich tut), nicht aus deiner Anweisung. Die Kleidung folgt dem Verlauf (Unterwäsche, oben ohne, nackt) und geht vor dem Outfit des Porträts. Feste Fotografen-Perspektiven - keine POV-Bilder mit fremden Beinen mehr, keine Schrift auf der Kleidung.',
    'Sicherheit: Nach „Stopp" lief das Gerät manchmal von selbst wieder an (wenn eine Kante gerade gebremst war oder eine Spielstufe wechselte) - ein Stopp ist jetzt endgültig, bis eine neue Bewegung kommt. Ein beendetes Spiel stoppt das Gerät. „Ich komme!" zählt überall als gekommen.',
    '„Neues Gespräch" beendet ein laufendes Spiel und das Nachglühen. Im Turnier gilt das Kommen-Verbot während der Runden wie im Duell. Doppeltipp beim Abstimmen zählt nur einmal.',
    'Abgebrochene Sätze werden nach Stopp nicht mehr mit der Android-Stimme nachgelesen. Eine blockierte Wiedergabe hängt die Antwortschlange nicht mehr auf.',
    'Speicher: Zufallsbegegnung gibt die Galeriebilder früherer Begegnungen frei. Volle Statistik blockiert ✕ und Wischen nicht mehr. Bildansichten öffnen nicht mehr hinter dem Figuren-Editor. Fotoshooting lässt sich nicht doppelt öffnen. Fotoshooting-Knöpfe sind größer.'
  ] },
  { v: '2.18', date: '2026-10-09', items: [
    '🧠 Gelernt wird nur noch mit verbundenem Pulsgurt - Live-Lernen, Körpergeräusch-Schwelle, 🔥 👍 👎 und Entdecken. Ohne Gurt spielt alles ganz normal, nur ohne Lerneinträge (zum Ausprobieren).',
    'Zufallsbegegnung: Wischen wie bei Tinder - nach rechts „gefällt", nach links „nö", nach oben „neutral", jeweils weiter zur Nächsten. Das Bild folgt dem Finger, ein Stempel zeigt, was passiert, ab der Schwelle vibriert es kurz. Loslassen vor der Schwelle lässt es zurückfedern. Das Wischen fließt nicht ins Lernen ein.'
  ] },
  { v: '2.17', date: '2026-10-09', items: [
    '🧠 Live-Lernen: Nebenbei - ohne eigenen Testlauf - merkt sich die App alle fünf Sekunden, wer spricht und wie sich das Gerät bewegt (Tempo, Hub, Stelle, Art), und ob deine Erregung aus Atem, Stöhnen und Puls dabei steigt oder fällt. Die Figuren bekommen das Gelernte als Kompass; in der Auswertung steht es unter „Live gelernt".',
    '🔥 👍 👎 in Zufallsbegegnung, Fotoshooting und Speed-Dating: rechts am Bild antippen. Die Figur reagiert sofort darauf, und die App lernt mit, bei welcher Figur und welcher Bewegung du gedrückt hast.',
    'Entdecken: Ergebnisse gehen nicht mehr verloren, wenn du mittendrin auf „Gekommen" drückst oder das Spiel anders endet - sie werden gespeichert und automatisch ins Gedächtnis übernommen.',
    'Körpergeräusche laufen jetzt auch in Zufallsbegegnung, Fotoshooting und Speed-Dating mit.'
  ] },
  { v: '2.16', date: '2026-10-09', items: [
    '👑 Sie entscheidet: Statt eines harten Neins sagt sie jetzt „noch nicht" - dann kommen ein paar Kanten dazu, wie viele verrät sie nicht. Am Ende darfst du. Ein echtes Nein gibt es nur noch mit „Echtes Nein erlauben". Auch bei einem Ja spielt sie manchmal erst mit dem Nein.',
    '🎧 Körpergeräusche lernen mit: Bei jedem „Kurz davor" und „Gekommen" merkt sich die App Atem, Stöhnen und Puls. Ab drei Malen gilt deine eigene Schwelle statt der festen, und die Figuren wissen, wie du sonst kurz davor klingst.',
    'Entdecken-Ergebnisse gehen nach jedem Durchlauf automatisch ins Gedächtnis aller Figuren - inklusive der stärksten Bewegung laut Puls. Der Knopf in der Auswertung frischt nur noch von Hand auf.'
  ] },
  { v: '2.15', date: '2026-10-09', items: [
    '🎧 Körpergeräusche: Mit Kopfhörern erkennt die App am Mikrofon Atemtempo und Stöhnen (wie oft, wie lang, wie laut) und verrechnet das mit dem Puls zu einer Erregungsanzeige. Die Figuren hören davon in Worten und reagieren; ist es hoch genug, gilt es wie „Kurz davor". Gesprochene Sätze werden herausgerechnet, kein Ton verlässt das Handy.',
    'Bei Bluetooth-Kopfhörern nimmt die Auswertung das Handy-Mikrofon, damit die Stimmen nicht in Telefonqualität kippen.',
    '👑 Sie entscheidet: Die Figur legt heimlich fest, wie oft sie dich an die Kante bringt und ob du danach kommen darfst. Betteln kann sie umstimmen. Bei Nein steht das Gerät 15 Minuten still; beim Lagerfeuer erzählt sie davon.'
  ] },
  { v: '2.14', date: '2026-10-09', items: [
    'Figurenauswahl mit Bildern: Beim Hinzufügen, beim Erzähler und beim Rückblick öffnet sich jetzt ein Blatt mit Profilbildern statt der reinen Namensliste.',
    'Fotoshooting: Du wählst selbst, wer vor der Kamera steht - bis zu drei Models gemeinsam, oder 🎲 Zufall. ↻ öffnet die Auswahl neu.'
  ] },
  { v: '2.13', date: '2026-10-09', items: [
    'Mehrere Ich-Figuren: „Das bin ich“ nimmt anderen Figuren das Merkmal nicht mehr weg. Nur in der laufenden Besetzung gilt weiterhin genau eine Figur als ich.'
  ] },
  { v: '2.12', date: '2026-10-09', items: [
    'Raumklang: Stimmen wurden nach längerer Zeit kratzig. Jede gesprochene Zeile blieb im Audio-Graphen hängen und das Handy kam mit dem Rechnen nicht mehr hinterher. Zeilen werden jetzt nach dem Abspielen gelöst, dazu ein Begrenzer gegen Übersteuern.'
  ] },
  { v: '2.11', date: '2026-10-09', items: [
    'Handy-Ansicht: Die Knopfzeile auf der Startseite ragte seitlich über den Bildschirm, dadurch zoomte das Handy heraus. Untere Leiste, Fotoshooting, Speed-Dating und Zufallsbegegnung passen jetzt sauber.'
  ] },
  { v: '2.10', date: '2026-10-09', items: [
    'Behoben: In der Zufallsbegegnung kamen versprochene Fotos („ich schick dir was …") oft nicht an. Zwei Gründe: Geprüft wurde nur bei ihren eigenen Wortmeldungen, nicht bei Antworten auf dich - und lief gerade ein anderes Bild, ging das Versprechen verloren. Jetzt wird jede Antwort geprüft, ein versprochenes Foto wartet notfalls kurz und kommt dann sicher - und wird gleich angezeigt, auch wenn du gerade blätterst. Die Erkennung versteht mehr Formulierungen („schau mal her", „hier, für dich", „ich zeig dir was").',
    'Auch beim Speed-Dating kommen versprochene Fotos jetzt im Bild an.',
  ]},
  { v: '2.09', date: '2026-10-09', items: [
    '📸 Fotoshooting (Startseite): Du bist der Fotograf. Anweisung tippen, sprechen oder einen Vorschlag antippen - sie reagiert (willig, frech, verhandelt) und es entsteht ein Foto an einem Ort, der zu ihr passt. Die Bilder werden mit der Zeit gewagter, unten läuft eine Filmleiste, alles landet in ihrer Galerie. 📸 = einfach abdrücken, ↻ = anderes Model, 💬 = weiter im Gespräch.',
    '⏱️ Speed-Dating (Startseite): Fünf Figuren, je drei Minuten mit Countdown. Jede weiß, wer vor ihr da war, und will gewählt werden. ❤ merkt dir eine vor. Am Ende wählst du; die anderen kommentieren eifersüchtig oder großmütig, und mit Pulsgurt verrät die App, bei wem dein Herz am schnellsten schlug. Danach direkt ins Gespräch mit der Gewählten.',
    'Gekommen wird jetzt immer gezählt (nicht erst nach der Bewertung) - mit den Figuren, die dabei waren, deinem Spitzenpuls und wie es dazu kam. Stufen aus deiner Bewertung: 🥇 golden, 🥈 silbern, 🥉 bronzen (unbewertet 💦). In der Figurenkarte steht, wie oft und mit welchen Stufen du bei ihr gekommen bist und wie hoch dein Puls ging.',
    'Lagerfeuer: Du bist nicht mehr dabei, sondern hörst heimlich zu. Die Figuren reden über ihre Abende mit dir - wie oft, golden oder nicht, wie sie es gemacht haben, was dein Herzschlag verraten hat, wer dich am längsten im Videochat gehalten hat, was in ihren Tagebüchern steht. Sie dürfen prahlen, streiten, sich verbünden und Pläne für das nächste Mal schmieden - das merken sie sich.',
    'Was am Lagerfeuer entsteht (Gedächtnis, Bündnisse, Rivalitäten), fließt jetzt auch in Geschichten ein - vorher nur ins Live-Gespräch.',
    'Intimbereich der Ich-Figur: Ansicht für Ansicht (vorne, seitlich, von oben, erigiert …) - jedes Foto verfeinert eine genauere Beschreibung (30-45 Wörter statt Stichwörter). Fotos werden nicht gespeichert und gehen nur an private Modelle. Behoben: Vorher wurde von mehreren Fotos nur das letzte ausgewertet.',
  ]},
  { v: '2.08', date: '2026-10-09', items: [
    'Bist du im Bild zu sehen (nicht bei Bildern aus deiner Sicht), geht dein eigenes Stamm-Bild als Vorlage mit - jetzt auch in Szenen mit nur einer Figur. Bist du nicht zu sehen, bleibt es weg.',
    'Nackte Szenen mit dir: Dein Körper wird im Bild ausdrücklich männlich beschrieben - mit Penis und Hoden, samt deiner intimen Beschreibung aus der Ich-Figur, falls hinterlegt - und das Bildmodell bekommt ausdrücklich gesagt, was es nicht malen soll (weibliches Geschlecht bei dir, Mann ohne Penis). Vorher kamen solche Fehler vor.',
  ]},
  { v: '2.07', date: '2026-10-09', items: [
    'Datenschutz: Bilder (Profilbilder, eigene Fotos) gehen beim Bildverstehen nur noch an Modelle, die Venice als „privat" führt (keine Speicherung). Claude, GPT, Gemini, Grok usw. laufen bei Fremdanbietern, die Anfragen womöglich speichern - die fallen aus der Ausweich-Kette raus. In den Modelllisten steht jetzt 🔒 privat bzw. ⚠ Fremdanbieter.',
    'Ich-Figur aus eigenem Foto: Im Editor deiner Ich-Figur „📷 Mein Aussehen aus einem Foto von mir" - das Foto wird dein Profilbild und Stamm-Bild, dein Aussehen wird daraus beschrieben. Das Foto bleibt nur auf deinem Gerät.',
    'Männliche Figuren: Beim Ableiten aus dem Bild, bei neuen Porträts über das Stamm-Bild und bei „Figur aus Bild" wird das Geschlecht jetzt mitgegeben - vorher stand fest „the woman in the reference image" drin, daher kamen bei dir Frauenbilder.',
  ]},
  { v: '2.06', date: '2026-10-09', items: [
    'Gesunder Umgang: 📅 Kalender für freie Tage - einzelne Tage antippen, an denen die App ganz gesperrt ist. Markieren gilt sofort (heute mit Rückfrage), wieder freigeben nur für Tage ab übermorgen.',
    'Nachtruhe mit frei wählbarem Anfang (20 bis 2 Uhr) und Ende (5 bis 10 Uhr). Geprüft: 23 bis 6 Uhr greift - die Sperre kommt beim Öffnen und spätestens 15 Sekunden nach Beginn, auch mitten in einer Szene (Gerät, Stimme und Musik halten an). Eine kürzere Nachtruhe gilt wie alle Lockerungen erst ab dem nächsten Tag.',
  ]},
  { v: '2.05', date: '2026-10-09', items: [
    'Nach „Gekommen": Das Gerät hält jetzt sofort an und bleibt zweieinhalb Minuten still - vorher lief es einfach weiter, und eine Figur plante direkt danach sogar schnelles Pulsieren. Die Figuren wissen, dass du gerade gekommen bist, und gehen ins Nachglühen statt weiterzusteigern.',
    'Hinhalten erreicht und du meldest „kurz davor": Die Figur bremst nicht mehr („lass dir Zeit", „ganz langsam"), sondern hält das Tempo oder steigert und bringt dich darüber - auch während eines Spiels wie Entdecken, dessen Testanweisung vorher gewann.',
  ]},
  { v: '2.04', date: '2026-10-07', items: [
    'Behoben: Szenenbilder mit mehreren Vorlagen scheiterten bei langen Szenen („Prompt exceeds 1500 character limit") und fielen auf ein langsames Textbild zurück. Die festen Beschreibungen fliegen jetzt aus dem Szenentext (das Aussehen steckt ja in den Vorlagen), und alles bleibt unter der Grenze.',
    'Bilder werden nicht mehr bei jeder neuen Antwort mit abgebrochen - im laufenden Gespräch kamen sie sonst oft nie an. Eigene Frist von 90 Sekunden.',
    'Im Live-Gespräch: Sagt eine Figur, dass sie dir ein Foto zeigt oder schickt, kommt jetzt auch eins (höchstens alle 45 Sekunden).',
    'Bei Bildern aus deiner Sicht (POV) kommt dein eigenes Porträt nicht mehr als Vorlage dazu - sonst landete dein Kopf mitten im Bild.',
    'Von der Zufallsbegegnung ins Gespräch: Die Szene wird jetzt ein echtes Treffen bei ihr zuhause - vorher blieb es ein Videochat, und die Bilder zeigten euch vor einem Bildschirm.',
  ]},
  { v: '2.03', date: '2026-10-07', items: [
    'Szenenbilder mit zwei oder drei Figuren sehen ihnen jetzt auch ähnlich: Jede Figur bringt ihr Stamm-Bild bzw. Porträt als eigene Vorlage mit (Venice „multi-edit", bis zu 3 Bilder, mit qwen-edit-uncensored). Kommst du selbst im Bild vor und deine Ich-Figur hat ein Porträt, bist du dabei, solange Platz ist. Gilt im Live-Gespräch, in der Geschichte und bei Begegnungen zu zweit. Geht es nicht, entsteht das Bild wie bisher aus der Beschreibung.',
    'Zufallsbegegnung: Standard wieder „alle Bilder über das Stamm-Bild" (sieht ihr am ähnlichsten) - Bildabstand bleibt 60 s, Vorbereiten erst nach 20 s. Unter „Bilder & Kosten" umstellbar.',
  ]},
  { v: '2.02', date: '2026-10-07', items: [
    'Zufallsbegegnung deutlich günstiger: Ein Bild über das Stamm-Bild (qwen-edit-uncensored) kostet bei Venice 4 Cent, ein normal erzeugtes 1 Cent - am 7.10. waren das über 100 Bearbeitungen. Jetzt standardmäßig: nur das Einstiegsbild über das Stamm-Bild, alle weiteren normal (sie sieht ihr trotzdem ähnlich, weil die feste Beschreibung aus ihrem Bild stammt); neues Bild alle 60 statt 30 Sekunden; die nächste Begegnung wird erst vorbereitet, wenn du 20 Sekunden geblieben bist.',
    'Unten unter „Bilder & Kosten" einstellbar: Bildabstand (30/60/90 s oder nur auf 📸), Ähnlichkeit über Stamm-Bild (nur Einstieg / alle / nie) und ob die nächste Begegnung vorbereitet wird.',
  ]},
  { v: '2.01', date: '2026-10-07', items: [
    'Zufallsbegegnung: Ist das Venice-Guthaben leer (Fehler 402), fragt die App nicht mehr alle paar Sekunden weiter, sondern hält an, stoppt das Gerät und sagt es dir im Bild.',
    'Figuren ohne eigene ElevenLabs-Stimme sprachen in der Zufallsbegegnung mit der Android-Stimme. Jetzt bekommen sie beim Vorbereiten bzw. Betreten eine gewürfelte Stimme aus deinen vorhandenen.',
  ]},
  { v: '2.00', date: '2026-10-07', items: [
    'Zufallsbegegnung: Die nächste Begegnung wird vorbereitet, während du noch bei der aktuellen bist - mit einem Einstiegsbild wie ein Webcam-Standbild: Du erwischst sie beim Umziehen, frisch aus der Dusche, heimlich unter der Decke, ganz nah vor dem Laptop, beim Posieren vor dem Spiegel … Ihr erster Satz passt zu genau dieser Szene. Ist noch nichts vorbereitet (die erste Begegnung), entsteht das Einstiegsbild sofort.',
  ]},
  { v: '1.99', date: '2026-10-07', items: [
    'Zufallsbegegnung: Die Figuren sprechen jetzt sofort los, ohne dass du erst schreiben musst (die Antworten wurden erzeugt, aber nur im Selbstlauf gesprochen). Jede Begegnung beginnt anders - erwischt beim Umziehen, freche Wette, Verwechslung, Countdown, unverschämte Frage …',
    'Bilder: das erste neue Bild entsteht sofort, danach alle 30 Sekunden - und sie werden schnell gewagter. 📸 erzwingt ein neues. Links/rechts aufs Bild tippen blättert durch alle Bilder dieser Begegnung (Striche oben zeigen, wo du bist).',
    'Kein Wegwischen mehr per Geste (ging zu leicht beim Blättern los): unten Tasten wie bei Tinder - ✕ nächste, 💬 ins Gespräch, 📸 neues Bild.',
    'Handy-Ansicht neu aufgeteilt: oben Leiste, Bild in der Mitte, Bedienung darunter - nichts ragt mehr über den Rand.',
  ]},
  { v: '1.98', date: '2026-10-07', items: [
    'Zufallsbegegnung mit Puls: Ist der Pulsgurt verbunden, sieht die Figur deinen Puls und ob er gerade steigt oder sinkt - steigt er, bleibt sie dran und steigert; sinkt er, wechselt sie die Taktik. Oben steht ♥ mit Pfeil.',
    'Zufallsbegegnung zu zweit: Etwa jede vierte Begegnung landest du bei zwei Figuren, die schon zusammen vor der Kamera sind und dich gemeinsam halten wollen - abwechselnd, mit ein bisschen Konkurrenz. Bilder aus beiden Galerien.',
    'Auswertung: neue Rangliste „📹 Wer hält dich am längsten" - Rekord am Stück, Gesamtzeit, Anzahl Treffen und stärkster Pulsanstieg, Paare extra.',
  ]},
  { v: '1.97', date: '2026-10-07', items: [
    '📹 Zufallsbegegnung (auf der Startseite): wie ein Zufalls-Videochat. Du landest bei einer Figur, die dich gerade „sieht" und nur ein Ziel hat - dass du bleibst. Sie spricht dich an, verführt, provoziert, bewegt das Gerät (wenn verbunden), zeigt dir Bilder. Kein Verlauf in Zeilen, nur ihr Bild: erst aus ihrer Galerie, dann alle 30 Sekunden ein neues zum Moment - und sofort eins, wenn sie dir „etwas zeigen" will. Antworten per Text oder 📞 Anruf - dann redest du live mit, auch dazwischen; nochmal tippen legt auf. Mit „💬 Ins Gespräch" läuft der Anruf einfach weiter. Wischen nach oben/links oder „Weiter" = nächste Figur; „💬 Ins Gespräch" = direkt weiter im Live-Gespräch mit ihr, Verlauf bleibt. CC blendet Untertitel ein.',
    'Die App merkt sich, wie lange du bei wem geblieben bist (Rekord, Anzahl Begegnungen) - die Figur weiß davon und will ihren Rekord schlagen. Wen du länger nicht gesehen hast, kommt eher dran. Nach dem Beenden ist dein vorheriges Live-Gespräch wieder da.',
  ]},
  { v: '1.96', date: '2026-10-07', items: [
    'Behoben: Figuren mit „Spricht emotional" sprachen Sätze manchmal doppelt. Sie liefen bei v3/v4 mit der Stufe „Creative" (Stabilität 0,0), die laut ElevenLabs zu Halluzinationen neigt - dazu gehören wiederholte Sätze. Jetzt „Natural" (0,5) - in Gespräch, Geschichte und Stimmprobe; Seufzen, Lachen und Flüstern über die Regieanweisungen bleiben.',
  ]},
  { v: '1.95', date: '2026-10-07', items: [
    'Portfolio an passenden Orten: Für jede Figur denkt sich die App einmal acht Orte aus, die zu Art, Herkunft, Beruf und Wesen passen (Elfe: Wald, Lichtung, Bachlauf …), und zieht bei jedem Durchgang neu daraus - kein Schlafzimmer und Schloss mehr bei allen.',
    'Neuer Knopf unter Figuren: „📸 Neue Bilder für alle" - je drei neue Galeriebilder für jede Figur an ihren Orten. Daneben „🖼️ Aussehen aus Bildern" (vorher eigene Zeile).',
    'Durchswipen: Das Profilbild steht jetzt hinten und kommt nur noch einmal vor; vorne die Galeriebilder.',
    'Galerie in der Figurenkarte: Blättern läuft flüssig - kein Neuaufbau mehr bei jedem Bild, Nachbarbilder werden vorgeladen, Wischen nach links/rechts blättert, Pfeiltasten am Tablet mit Tastatur auch.',
    'Figur aus Bild überschreibt keine vorhandene Figur mehr: Das Modell bekommt die vergebenen Namen genannt, und trifft es trotzdem einen, bekommt die neue Figur einen Beinamen statt die alte zu überschreiben.',
  ]},
  { v: '1.94', date: '2026-10-07', items: [
    '„Bearbeiten" in der Figurenkarte öffnet den Editor jetzt als eigene Seite direkt darüber - kein Springen mehr ans Ende der Figurenliste. „‹ Zurück zur Karte" oder Sichern führt zurück zur Karte.',
    'Neue Figuren sind sofort einsatzbereit: Fehlt die Stimmbeschreibung, wird sie geschrieben; fehlt eine ElevenLabs-Stimme, wird eine aus deinen vorhandenen gewürfelt (passendes Geschlecht, möglichst noch nicht vergeben). Eine neue Stimme wird dabei nicht erzeugt - das geht weiter von Hand im Editor.',
  ]},
  { v: '1.93', date: '2026-10-07', items: [
    'Neuer Knopf unter Figuren: „🖼️ Aussehen aller Figuren aus ihrem Profilbild" - leitet für alle Figuren mit Profilbild nacheinander das Aussehen ab und macht das Bild zum Stamm-Bild. Bereits abgeleitete werden übersprungen. Am Ende eine Übersicht, was geklappt hat.',
    'Automatisch beim Sichern: Hat eine Figur ein neues Profilbild (etwa nach „✨ Bild", bis eins gefällt), wird beim Sichern das Aussehen daraus abgeleitet und das Bild wird ihr Stamm-Bild. Vorher kannst du beliebig oft neu erzeugen.',
    '„✨ Bild" bei einer Figur mit Stamm-Bild fragt: Abwandlung (dieselbe Person, neues Foto) oder ganz neu aus der Beschreibung.',
  ]},
  { v: '1.92', date: '2026-10-07', items: [
    'Behoben, und das war der eigentliche Grund für die falschen Haarfarben: Bei allen Bild-Aufgaben (Aussehen aus Profilbild, Figur aus Bild, Bild-Merkmale, Beschreibung aus Foto) wurde das Bild gar nicht mitgeschickt - nur der Text. Die Modelle haben daher geraten („dunkelbraun, wirkt wie 30") oder um das Bild gebeten. Jetzt geht das Bild wirklich mit.',
  ]},
  { v: '1.91', date: '2026-10-07', items: [
    'Bilder verstehen: Auswahl neu geordnet nach der aktuellen Venice-Modellliste - oben die unzensierten Modelle mit Bildverständnis (gemma-4-uncensored, venice-uncensored-role-play, venice-uncensored-1-2, qwen-3-6-plus), dann qwen3-vl und mistral-small, ganz unten die großen geschlossenen Modelle, die Aktbilder meist ablehnen. Jedes mit Vermerk.',
    'Standard für „Bilder verstehen" ist jetzt gemma-4-uncensored statt mistral-31-24b (das Venice nicht mehr führt). Beim Ableiten werden bis zu fünf Modelle in dieser Reihenfolge versucht; nachdenkende Modelle bekommen mehr Spielraum.',
  ]},
];

function showChangelog() {
  showOnly('changelog');
  els.topbarWhere.textContent = ' · Was ist neu';

  els.changelogNow.textContent = `Du benutzt Version ${APP_VERSION}.`;
  els.changelogList.innerHTML = '';
  CHANGELOG.forEach((entry, i) => {
    const block = document.createElement('div');
    block.style.cssText = 'margin-top:16px; padding-top:14px; border-top:1px solid var(--line);';
    if (i === 0) block.style.borderTop = 'none';

    const head = document.createElement('div');
    head.style.cssText = 'font-family:var(--font-display); font-size:15px; margin-bottom:6px;';
    head.textContent = `Version ${entry.v}`;
    if (entry.v === APP_VERSION) head.style.color = 'var(--accent)';
    const when = document.createElement('span');
    when.style.cssText = 'font-family:var(--font-body); font-size:12px; color:var(--text-dim); margin-left:8px;';
    when.textContent = new Date(entry.date).toLocaleDateString('de-DE');
    head.appendChild(when);
    block.appendChild(head);

    const list = document.createElement('ul');
    list.style.cssText = 'margin:0; padding-left:18px; font-size:13.5px; line-height:1.55; color:var(--text-dim);';
    entry.items.forEach(text => {
      const item = document.createElement('li');
      item.textContent = text;
      list.appendChild(item);
    });
    block.appendChild(list);
    els.changelogList.appendChild(block);
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// =====================================================================
// ======================= 🧍 KÖRPERMODELL (5.39) =======================
// =====================================================================
// Das Gerät kennt nur auf und ab. Wie sich ein Auf und Ab anfühlt, hängt aber davon ab, WAS sich bewegt: Eine Hand ist
// leicht und schnell, ein ganzer Körper auf ihm ist träge. Je Stellung gibt es deshalb einen Steckbrief:
//   acc    größte Beschleunigung (m/s²) - lange Hübe werden dadurch von selbst langsamer
//   cad    mehr Hübe pro Minute schafft diese Bewegung auch ganz kurz nicht
//   bpm    übliches Tempo [ruhig, mittel, treibend];  low/high  üblicher Bereich
//   ratio  Zeit hoch / Zeit runter;  bottom  wie oft bei kürzeren Hüben das untere Ende stehen bleibt
//   short  wie oft kürzere Hübe vorkommen;  len  wie lang Serien gleicher Hübe sind (1 = normal)
//   src    'gemessen' = aus den Mitschnitten vom 29.12., 'geschätzt' = noch kein Video dazu
// Übernatürliche Figuren sind an die Grenzen nicht gebunden. Verlangt Til gerade „schneller", gelten sie auch nicht.
const BODY_TRAVEL_M = 0.15;   // angenommener Weg für 0-999
const BODY = {
  hand:      { name: 'Hand',        acc: 30, cad: 240, bpm: [55, 105, 190], low: 60,  high: 940, ratio: 1.0,  bottom: 0.4,  short: 0.3,  len: 1.3, src: 'geschätzt',
    lauf: 'locker umfassen, langsam auf und ab, dann fester und kürzer; zwischendurch nur oben kreisen, Griff wechseln' },
  mund:      { name: 'Mund',        acc: 20, cad: 200, bpm: [50, 105, 175], low: 40,  high: 950, ratio: 1.06, bottom: 0.45, short: 0.45, len: 0.8, src: 'gemessen',
    lauf: 'oben beginnen mit kurzen Zügen, einzelne tiefe dazwischen, dann gleichmäßiger; Atempausen mit kurzem Halten' },
  busen:     { name: 'Brüste',      acc: 18, cad: 170, bpm: [90, 130, 150], low: 10,  high: 980, ratio: 1.27, bottom: 0.85, short: 0.06, len: 2.2, src: 'gemessen',
    lauf: 'von Anfang an lange, gleichmäßige Züge, kaum Wechsel, ab und zu ein kurzer Halt' },
  reiten:    { name: 'Reiten',      acc: 11, cad: 150, bpm: [55, 105, 145], low: 0,   high: 640, ratio: 1.23, bottom: 0.82, short: 0.2,  len: 1.8, src: 'gemessen',
    lauf: 'langsam hinabsinken und verharren, wiegen, dann auf und ab mit ihrem Gewicht (runter schneller als hoch), dazwischen unten sitzen bleiben und kreisen (kurz und tief)' },
  doggy:     { name: 'Von hinten',  acc: 24, cad: 200, bpm: [80, 130, 185], low: 0,   high: 860, ratio: 1.0,  bottom: 0.62, short: 0.12, len: 1.8, src: 'gemessen',
    lauf: 'langsam ganz hinein, ein paar lange Züge, dann in Stufen schneller und fester; kurze Pausen ganz tief' },
  missionar: { name: 'Missionar',   acc: 18, cad: 170, bpm: [50, 95, 150],  low: 0,   high: 860, ratio: 1.08, bottom: 0.7,  short: 0.22, len: 1.4, src: 'geschätzt',
    lauf: 'langsam und tief beginnen, eng bleiben, lange ruhige Züge, dann drängender und kürzer im unteren Teil' },
  loeffel:   { name: 'Löffelchen',  acc: 10, cad: 140, bpm: [40, 70, 110],  low: 20,  high: 620, ratio: 1.05, bottom: 0.7,  short: 0.3,  len: 1.4, src: 'geschätzt',
    lauf: 'klein und träge, eng aneinander, viel Halten, nur langsam mehr' },
};
function bodyOn() { return localStorage.getItem('companion_bodyModel') !== '0'; }
// Höchstes Tempo für eine Hublänge (0-999): Sinusbewegung, größte Beschleunigung = (2πf)² · Weg/2
function bodyMaxBpm(B, len) {
  const L = Math.max(10, len) / 999 * BODY_TRAVEL_M;
  return Math.min(B.cad, 60 * Math.sqrt(2 * B.acc / L) / (2 * Math.PI));
}
// Zu schnell für diesen Körper: erst wird der Hub kürzer (so macht es ein Mensch auch), dann das Tempo etwas kleiner
function bodyLimit(req, B) {
  const len = req.high - req.low, max = bodyMaxBpm(B, len);
  if (!(req.bpm > max) || !(len > 0)) return req;
  const nl = Math.max(len * 0.55, Math.min(len, len * max / req.bpm));
  const bpm = Math.round(Math.min(req.bpm, bodyMaxBpm(B, nl)));
  const bottom = B.bottom >= 0.5;
  return Object.assign({}, req, { bpm, low: Math.round(bottom ? req.low : req.high - nl), high: Math.round(bottom ? req.low + nl : req.high) });
}

// ---------- Stellung aus dem Text ----------
const BODY_PART = '(?:eichel|spitze|schaft|schwanz|penis|glied|deine[rn]? länge|seine[rn]? länge)';
const BODY_RULES = [
  ['reiten', /\breit(?:e|est|et|en)\b|\brittlings\b|\bsitz\w* (?:\w+ ){0,2}auf (?:dir|ihm|deinem (?:becken|schoß))|\bsetz\w* (?:(?:ich|sie) )?(?:mich|sich) (?:\S+ ){0,2}auf (?:dich|ihn|deinen schoß|dein becken)|\b(?:lass\w*|lässt|senk\w*) (?:(?:ich|sie) )?(?:mich|sich) (?:\S+ ){0,2}auf (?:dich|ihn) (?:\w+ ){0,2}(?:nieder|sinken|hinab|herab|hinunter|gleiten)/g],
  ['doggy', /\bvon hinten\b(?![^.!?]{0,40}(?:umarm|schmieg|umschling|näher|anschleich|die arme))|\bauf allen vieren\b|\bdoggy/g],
  ['missionar', /\bmissionar|\b(?:beine|schenkel) (?:\w+ ){0,2}um (?:deine hüfte|dich|deinen rücken|ihn)|\b(?:liege|lieg) (?:\w+ ){0,2}unter dir\b|\bdu (?:liegst|bist) (?:\w+ ){0,2}(?:auf|über) mir\b/g],
  ['loeffel', /\blöffelchen/g],
  ['busen', /\bzwischen (?:meine[rn]?|ihre[rn]?|den|die) (?:\S+ ){0,2}(?:brüste|busen)|\bmit (?:meinen|ihren) (?:\S+ )?brüsten (?:um|umschließ)/g],
  ['mund', new RegExp('\\b(?:blase|bläst|blasen) (?:dir einen|dich|ihn|ihm)|\\blutsch|\\bblowjob|\\bin (?:meinen|ihren) (?:\\S+ )?mund\\b|\\b(?:lippen|mund|zunge)\\b[^.!?]{0,50}' + BODY_PART + '|' + BODY_PART + '[^.!?]{0,40}\\b(?:zunge|lippen|mund|kehle)\\b|\\blippen (?:\\S+ ){0,2}um (?:dich|ihn)\\b', 'g')],
  ['hand', new RegExp('\\bwichs|\\bhandjob|\\b(?:hand|hände|händen|finger|fingern|faust|griff)\\b[^.!?]{0,50}' + BODY_PART + '|' + BODY_PART + '[^.!?]{0,40}\\b(?:hand|hände|händen|finger|fingern|faust)\\b|\\b(?:hand|finger) (?:\\S+ ){0,2}um (?:dich|ihn)\\b', 'g')],
];
// Fragen, Pläne und Erinnerungen sind noch keine Handlung
const BODY_NOT_NOW = /\b(?:würde|würdest|könnte|könnten|möchte|möchtest|willst du|magst du|soll ich|sollen wir|stell dir vor|später|nachher|gleich|bald|noch nicht|gestern|damals|letztes mal|erinner\w*|vorhin|träum\w*)\b/;
function bodyDetect(text) {
  let hit = null;
  for (const s of (String(text || '').toLowerCase().replace(/<<[^>]*>>|\[[^\]]*\]/g, ' ').match(/[^.!?…]+[.!?…]*/g) || [])) {
    if (/\?\s*["“”»*]*\s*$/.test(s) || BODY_NOT_NOW.test(s)) continue;
    const found = [];
    for (const [k, re] of BODY_RULES) { re.lastIndex = 0; let m, at = -1; while ((m = re.exec(s))) at = m.index; if (at >= 0) found.push([k, at]); }
    if (!found.length) continue;
    // Mund und Hand zugleich zählt als Mund; sonst gilt, was im Satz zuletzt kommt
    const f = found.some(x => x[0] === 'mund') ? found.filter(x => x[0] !== 'hand') : found;
    hit = f.sort((a, b) => a[1] - b[1])[f.length - 1][0];
  }
  return hit;
}
const bodyNow = { key: null, at: 0, magic: false, conv: null };
const BODY_KEEP_MS = 6 * 60000;
function bodyConv() { try { return typeof convId !== 'undefined' ? convId : null; } catch (e) { return null; } }
// Wird vor jedem gesprochenen oder erzählten Abschnitt aufgerufen
function bodyHear(role, text) {
  if (!bodyOn()) return;
  let magic = bodyNow.magic;
  try { const c = (characters || []).find(x => x.name === role && !x.isUser && !x.isNarrator); if (c) magic = isMagicalFigure(c); } catch (e) { quietErr(e); }
  bodyNow.magic = magic;
  const k = bodyDetect(text);
  if (!k) { if (bodyActive()) bodyNow.at = Date.now(); return; }   // die Szene läuft weiter
  const neu = k !== bodyNow.key || !bodyActive();
  bodyNow.key = k; bodyNow.at = Date.now(); bodyNow.conv = bodyConv();
  if (neu) logEvent('msg', { role: 'system', text: `🧍 Stellung: ${BODY[k].name} (aus dem Text${magic ? ', übernatürlich - ohne Körpergrenzen' : ''})` });
}
function bodyActive() {
  if (!bodyOn() || !bodyNow.key || Date.now() - bodyNow.at > BODY_KEEP_MS || bodyNow.conv !== bodyConv()) return null;
  try { if (owState.on || wr.on) return null; } catch (e) { quietErr(e); }
  return BODY[bodyNow.key];
}
// Vom Gerät 1 bei jeder neuen Vorgabe gefragt: liefert die (vielleicht angepasste) Vorgabe und den Steckbrief
function bodyShape(req) {
  const B = bodyActive(); if (!B || !req) return { req, body: null };
  const free = bodyNow.magic || (typeof tempoFloorActive === 'function' && tempoFloorActive());
  const tex = req.texture || 'smooth';
  if (free || !['smooth', 'sine', 'accel', 'pulse'].includes(tex) || !Number.isFinite(req.low) || !Number.isFinite(req.high) || !(req.bpm > 0)) return { req, body: Object.assign({ free }, B) };
  return { req: bodyLimit(req, B), body: B };
}
function bodyHint() {
  const B = bodyActive(); if (!B) return '';
  return `\n\nSTELLUNG GERADE: ${B.name}. Dafür typisch: Bereich etwa ${B.low}-${B.high}, ruhig ${B.bpm[0]}, mittel ${B.bpm[1]}, treibend ${B.bpm[2]} Hübe pro Minute; bei kürzeren Hüben bleibt meist das ${B.bottom >= 0.5 ? 'untere' : 'obere'} Ende stehen. Bleib in dieser Art, bis der Text etwas anderes beschreibt - der Text geht immer vor.
Üblicher Ablauf: ${B.lauf}.${flCourseText(bodyNow.key)}`;
}
// 5.59: Verlauf aus Tils eigenen Mitschnitten, je Stellung: Tempo und Hub am Anfang, in der Mitte, am Ende. Wird bei jedem Laden der
// Mitschnitte neu gerechnet - neue Aufnahmen fließen also von selbst in das ein, was die Figuren wissen. Gespeichert werden nur diese Zahlen.
const FL_COURSE_KEY = 'companion_flCourse';
function flThird(rows) {
  // Wendepunkte mit etwas Abstand (Teilfahrten in dieselbe Richtung zählen zusammen); lange Lücken trennen
  const L = [], T = []; let last = null, dir = 0, ext = null;
  rows.forEach(([t, p, ms]) => { const at = t + ms;
    if (ext && at - ext.at > 4000) { last = null; dir = 0; ext = null; }
    if (!ext) { ext = { at, p }; last = ext; return; }
    const d = Math.sign(p - ext.p); if (!d) return;
    if (!dir || d === dir) { dir = dir || d; ext = { at, p }; return; }
    if (Math.abs(p - ext.p) < 60) return;
    if (last && last !== ext) { L.push(Math.abs(ext.p - last.p)); T.push(ext.at - last.at); }
    last = ext; dir = d; ext = { at, p };
  });
  const med = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
  return L.length < 6 ? null : { bpm: Math.round(30000 / Math.max(80, med(T))), len: Math.round(med(L)) };
}
function flCourse(recs) {
  const by = {};
  recs.forEach(r => { if (!r.art || !BODY[r.art] || r.rows.length < 60) return;
    const a = r.rows[0][0], d = (r.rows[r.rows.length - 1][0] - a) / 3; if (!(d > 5000)) return;
    const parts = [0, 1, 2].map(k => flThird(r.rows.filter(z => z[0] >= a + k * d && z[0] < a + (k + 1) * d + (k === 2 ? 1 : 0))));
    if (parts.every(Boolean)) (by[r.art] = by[r.art] || []).push(parts); });
  const out = {}, med = L => { const s = L.slice().sort((x, y) => x - y), m = s.length >> 1; return Math.round(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2); };
  Object.entries(by).forEach(([k, L]) => { out[k] = { n: L.length, v: [0, 1, 2].map(i => [med(L.map(x => x[i].bpm)), med(L.map(x => x[i].len))]) }; });
  return out;
}
function flCourseText(key) {
  try { const x = (JSON.parse(localStorage.getItem(FL_COURSE_KEY) || '{}') || {})[key]; if (!x || !Array.isArray(x.v)) return '';
    return ` In Tils eigenen Aufnahmen dazu (${x.n}): ${['Anfang', 'Mitte', 'Ende'].map((w, i) => `${w} etwa ${x.v[i][0]} Hübe pro Minute mit Hub ${x.v[i][1]}`).join(', ')}.`; } catch (e) { return ''; }
}
// Einmal am Tag im Hintergrund nach neuen Mitschnitten sehen
function flCourseDaily() {
  try {
    const d = new Date().toDateString(); if (localStorage.getItem('companion_flCourseDay') === d || typeof rpOn !== 'function' || !rpOn() || navigator.onLine === false || (typeof inSession === 'function' && inSession())) return;
    localStorage.setItem('companion_flCourseDay', d); flLoad(true).catch(quietErr);
  } catch (e) { quietErr(e); }
}
setTimeout(flCourseDaily, 60000);

// =====================================================================
// ============= 🎞 MITSCHNITTE: abspielen oder neu mischen =============
// =====================================================================
// Die FapTap-Mitschnitte liegen nur im privaten Berichte-Repository, nie in der App selbst. Die App holt sie mit dem
// vorhandenen Zugang, zerlegt sie in Bausteine und kann sie im Original fahren oder ähnlich neu zusammensetzen.
// Eigene kleine Datenbank: im Geschichten-Speicher stünden die Mitschnitte sonst in der Geschichtenliste, im Abgleich und in der Sicherung
function flDb(mode, action) {
  return new Promise((res, rej) => {
    const q = indexedDB.open('companion_mitschnitte', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('kv');
    q.onerror = () => rej(q.error);
    q.onsuccess = () => {
      const db = q.result, tx = db.transaction('kv', mode), a = action(tx.objectStore('kv'));
      tx.oncomplete = () => { db.close(); res(a.result); };
      tx.onerror = tx.onabort = () => { db.close(); rej(tx.error); };
    };
  });
}
const fapLib = { recs: null, loading: null };
const FL_ART = { hand: 'Handjob', mund: 'Blowjob', busen: 'Zwischen den Brüsten', reiten: 'Reiten', doggy: 'Von hinten', missionar: 'Missionar', loeffel: 'Löffelchen' };
function flArt(comment) {
  const t = String(comment || '').toLowerCase();
  if (/b(?:rust|rüste|usen)/.test(t)) return 'busen';
  if (/reit/.test(t)) return 'reiten';
  if (/blow ?job|blas|mund|b\*{3,}/.test(t)) return 'mund';   // die Spracherkennung schreibt manchmal Sternchen
  if (/doggy|von hinten/.test(t)) return 'doggy';
  if (/hand ?job|\bhand\b/.test(t)) return 'hand';
  if (/missionar/.test(t)) return 'missionar';
  if (/löffel/.test(t)) return 'loeffel';
  return '';
}
function flParse(name, csv) {
  const lines = String(csv || '').split('\n'), rows = [];
  let comment = '';
  for (const l of lines) {
    if (l[0] === '#') { const m = l.match(/^# Kommentar von Til: (.*)$/); if (m && m[1].trim() !== '-') comment = m[1].trim(); continue; }
    const p = l.split(',').slice(0, 3).map(Number);
    if (p.length === 3 && p.every(Number.isFinite) && l.trim()) rows.push([p[0], Math.max(0, Math.min(999, p[1])), Math.max(20, p[2])]);
  }
  return { name, comment, art: flArt(comment), good: /_gut\.csv$/.test(name), rows };
}
// einordnung.json (von Claude): { "2026-…csv": [{ "art": "mund", "von": 0, "bis": 180, "titel": "…" }] } - Zeiten in Sekunden
function flApplySorting(recs, sorting) {
  const out = [];
  recs.forEach(r => {
    const L = sorting && Array.isArray(sorting[r.name]) ? sorting[r.name] : null;
    if (!L || !L.length) { out.push(Object.assign({ id: r.name, titel: r.art ? FL_ART[r.art] : 'Ohne Zuordnung' }, r)); return; }
    L.forEach((x, i) => {
      const a = (x.von || 0) * 1000, b = x.bis ? x.bis * 1000 : Infinity, rows = r.rows.filter(z => z[0] >= a && z[0] < b);
      if (rows.length < 20) return;
      const t0 = rows[0][0];
      out.push(Object.assign({}, r, { id: r.name + '#' + i, art: BODY[x.art] ? x.art : '', titel: x.titel || (BODY[x.art] ? FL_ART[x.art] : 'Ohne Zuordnung'), rows: rows.map(z => [z[0] - t0, z[1], z[2]]) }));
    });
  });
  return out.filter(r => r.rows.length >= 20);
}
async function flLoad(force) {
  if (fapLib.recs && !force) return fapLib.recs;
  if (fapLib.loading) return fapLib.loading;
  fapLib.loading = (async () => {
    let store = null;
    try { store = await flDb('readonly', s => s.get('alle')); } catch (e) { quietErr(e); }
    store = store && store.kind === 'faptap' && store.files ? store : { kind: 'faptap', files: {}, sorting: null };
    try {
      if (typeof rpOn === 'function' && rpOn() && navigator.onLine !== false) {
        const list = await rpFetch('/contents/faptap'), seen = {};
        const text = async p => { const j = await rpFetch('/contents/faptap/' + encodeURIComponent(p)); const bin = atob(String((j && j.content) || '').replace(/\s/g, '')); return new TextDecoder().decode(Uint8Array.from(bin, ch => ch.charCodeAt(0))); };
        for (const f of (Array.isArray(list) ? list : [])) {
          if (f.name === 'einordnung.json') { if (!store.sorting || store.sortSha !== f.sha) { try { store.sorting = JSON.parse(await text(f.name)); store.sortSha = f.sha; } catch (e) { quietErr(e); } } continue; }
          if (!/\.csv$/.test(f.name)) continue;
          seen[f.name] = 1;
          if (!store.files[f.name] || store.files[f.name].sha !== f.sha) store.files[f.name] = { sha: f.sha, csv: await text(f.name) };
        }
        if (Array.isArray(list)) Object.keys(store.files).forEach(n => { if (!seen[n]) delete store.files[n]; });
        await flDb('readwrite', s => s.put(store, 'alle'));
      }
    } catch (e) { logEvent('msg', { role: 'system', text: '🎞 Mitschnitte konnten nicht geladen werden: ' + e.message }); }
    fapLib.recs = flApplySorting(Object.keys(store.files).sort().map(n => flParse(n, store.files[n].csv)), store.sorting);
    try { if (fapLib.recs.length) safeSet(FL_COURSE_KEY, JSON.stringify(flCourse(fapLib.recs))); } catch (e) { quietErr(e); }
    return fapLib.recs;
  })();
  try { return await fapLib.loading; } finally { fapLib.loading = null; }
}
// Punkte zum Abfahren: p 0-1, ms Fahrzeit, gap Abstand zum nächsten Befehl. Vorspul-Pausen werden gekürzt.
function flPoints(rec) {
  return rec.rows.map((z, i) => {
    const nx = rec.rows[i + 1], gap = nx ? nx[0] - z[0] : z[2];
    return { p: z[1] / 999, ms: z[2], gap: Math.max(40, Math.min(gap, z[2] + 700)) };
  });
}
// Bausteine von 6-14 Sekunden, ohne Schnitte darin; energy = Weg pro Sekunde
function flBlocks(recs) {
  const out = [];
  recs.forEach(rec => {
    const P = flPoints(rec); let cur = [], t = 0;
    const want = () => 6000 + (out.length * 2741 % 8000);
    let max = want();
    const close = () => { if (cur.length >= 6 && t >= 4000) { let way = 0; cur.forEach((x, i) => { if (i) way += Math.abs(x.p - cur[i - 1].p); }); out.push({ pts: cur, ms: t, energy: way / (t / 1000), art: rec.art, id: rec.id }); max = want(); } cur = []; t = 0; };
    P.forEach((x, i) => {
      const z = rec.rows[i], nx = rec.rows[i + 1], gap = nx ? nx[0] - z[0] : z[2];
      cur.push(x); t += x.gap;
      const cut = gap - z[2] > 700 || (gap - z[2] < -150 && gap < z[2] * 0.5);
      if (cut || (t >= max && nx && nx[1] < z[1])) close();   // am oberen Umkehrpunkt trennen
    });
    close();
  });
  const by = {}; out.forEach(b => (by[b.art] = by[b.art] || []).push(b));
  Object.values(by).forEach(L => L.slice().sort((a, b) => a.energy - b.energy).forEach((b, i) => { b.q = L.length > 1 ? i / (L.length - 1) : 0.5; }));
  return out;
}
// Ähnliches neu: passenden Baustein zur Intensität L (0-1) wählen und leicht verändern
function flPickBlock(blocks, L, from, used, rnd) {
  const r = rnd || Math.random;
  const cand = blocks.map(b => ({ b, d: Math.abs(b.q - L) + Math.abs(b.pts[0].p - from) * 0.12 + (used.includes(b) ? 0.6 : 0) + r() * 0.12 })).sort((a, b) => a.d - b.d);
  return cand.length ? cand[0].b : null;
}
function flVary(block, rnd) {
  const r = rnd || Math.random, P = block.pts, mid = P.reduce((s, x) => s + x.p, 0) / P.length;
  const f = 0.92 + r() * 0.16, a = 0.92 + r() * 0.12, sh = (r() - 0.5) * 0.05;
  let out = P.map(x => { const k = f * (0.96 + r() * 0.08); return { p: Math.max(0, Math.min(1, mid + (x.p - mid) * a + sh)), ms: Math.round(x.ms * k), gap: Math.round(x.gap * k) }; });
  if (r() < 0.3 && out.length >= 10) { const s = Math.floor(r() * (out.length - 8)) & ~1; out = out.slice(0, s + 6).concat(out.slice(s).map(x => Object.assign({}, x))); }   // eine Stelle, die sich wiederholt
  return out;
}
// Ohne Mitschnitt (oder wenn es keinen zu dieser Art gibt): aus dem Steckbrief erzeugt
function bodyGenerator(key, rnd) {
  const B = BODY[key] || BODY.hand, r = rnd || Math.random;
  const m = { body: B, target: null }; let up = false, left = 0, step = 600;
  return L => {
    if (left <= 0 || !m.target) {
      const l = Math.max(0, Math.min(1, L + (r() - 0.5) * 0.18));
      let bpm = l < 0.5 ? B.bpm[0] + (B.bpm[1] - B.bpm[0]) * l * 2 : B.bpm[1] + (B.bpm[2] - B.bpm[1]) * (l - 0.5) * 2;
      let low = B.low, high = B.high; const len = high - low;
      if (r() < B.short) { const n = len * (0.3 + r() * 0.3); if (r() < B.bottom) high = low + n; else low = high - n; bpm *= 1.15; }
      else { low += r() * len * 0.08; high -= r() * len * 0.1; }
      m.target = Object.assign({ texture: 'smooth' }, bodyLimit({ low: Math.round(low), high: Math.round(high), bpm: Math.round(bpm) }, B));
      step = 30000 / m.target.bpm; left = 7000 + r() * 9000;
    }
    const s = naturalStroke(m, m.target.low, m.target.high, up, step, r); up = !up; left -= s.ms + s.dwell;
    return { p: s.pos / 999, ms: s.ms, gap: s.ms + s.dwell };
  };
}

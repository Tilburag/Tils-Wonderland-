// ======================= BÜHNE FÜR SPIELE (Fotoshooting, Speed-Dating) =======================
// Gleiche Machart wie die Zufallsbegegnung: Vollbild-Bild, Leiste oben,
// Eingabe und runde Tasten unten. Stimme, Gerät und Bilder laufen über die
// normalen Wege; vorher Besetzung, Verlauf und Szene sichern, danach zurück.
function stageView(id, buttons) {
  let v = document.getElementById(id);
  if (v) { v.remove(); }
  v = document.createElement('div');
  v.id = id;
  v.style.cssText = 'display:flex; position:fixed; inset:0; z-index:2045; background:#000; color:#fff; overflow:hidden; flex-direction:column;';
  v.innerHTML = `<style>#${id} *{box-sizing:border-box} #${id} button,#${id} input{margin:0; min-width:0; font-family:inherit} #${id} .rl-round{flex:0 0 auto; border:none; border-radius:50%; display:flex; align-items:center; justify-content:center; color:#fff; padding:0}</style>
    <div class="st-stage" style="position:relative; flex:1 1 auto; min-height:0; overflow:hidden;">
      <img class="st-a" alt="" style="position:absolute; inset:0; width:100%; height:100%; object-fit:cover; object-position:50% 22%; transition:opacity 1s; opacity:0;">
      <img class="st-b" alt="" style="position:absolute; inset:0; width:100%; height:100%; object-fit:cover; object-position:50% 22%; transition:opacity 1s; opacity:0;">
      <div style="position:absolute; inset:0; z-index:1; pointer-events:none; background:linear-gradient(180deg, rgba(0,0,0,0.6) 0%, rgba(0,0,0,0) 22%, rgba(0,0,0,0) 70%, rgba(0,0,0,0.75) 100%);"></div>
      <div class="st-bar" style="position:absolute; z-index:2; top:calc(env(safe-area-inset-top, 0px) + 4px); left:10px; right:10px; height:4px; border-radius:2px; background:rgba(255,255,255,0.2); overflow:hidden; display:none;"><i style="display:block; height:100%; width:0; background:var(--accent);"></i></div>
      <div style="position:absolute; z-index:2; left:0; right:0; top:calc(env(safe-area-inset-top, 0px) + 14px); display:flex; align-items:center; gap:8px; padding:0 10px;">
        <button type="button" class="rl-round st-close" aria-label="Beenden" style="width:40px; height:40px; background:rgba(0,0,0,0.5); font-size:18px;">✕</button>
        <div style="flex:1 1 auto; min-width:0;"><div class="st-name" style="font-family:var(--font-display); font-size:22px; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; text-shadow:0 2px 8px #000;"></div>
        <div class="st-meta" style="font-size:12px; color:#eaddd8; text-shadow:0 1px 4px #000; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;"></div></div>
        <span class="st-tag" style="flex:0 0 auto; font-size:11px; padding:4px 8px; border-radius:999px; background:#c0394b; font-weight:700;"></span>
      </div>
      <div class="st-center" style="position:absolute; z-index:2; left:16px; right:16px; top:40%; text-align:center; font-family:var(--font-display); font-size:22px; text-shadow:0 2px 10px #000;"></div>
      ${reactionStackHtml()}
      <div class="st-strip" style="position:absolute; z-index:2; left:10px; right:10px; bottom:10px; display:flex; gap:6px; overflow-x:auto;"></div>
    </div>
    <div style="flex:0 0 auto; padding:10px 12px calc(env(safe-area-inset-bottom, 0px) + 12px); background:#000;">
      <div class="st-chips" style="display:flex; gap:6px; overflow-x:auto; margin-bottom:8px;"></div>
      <div style="display:flex; gap:8px; align-items:center;">
        <input class="st-input" type="text" placeholder="Sag etwas …" autocomplete="off" style="flex:1 1 auto; width:0; height:44px; border-radius:22px; border:1px solid rgba(255,255,255,0.25); background:#141012; color:#fff; padding:0 14px; font-size:15px;">
        <button type="button" class="rl-round st-mic" aria-label="Sprechen" style="width:44px; height:44px; background:#241c1f; font-size:18px;">🎤</button>
        <button type="button" class="rl-round st-send" aria-label="Senden" style="width:44px; height:44px; background:#241c1f; font-size:18px;">➤</button>
      </div>
      <div class="st-buttons" style="display:flex; justify-content:center; align-items:center; gap:22px; margin-top:12px;">${buttons}</div>
    </div>`;
  document.body.appendChild(v);
  const st = { v, front: 'a',
    q: sel => v.querySelector(sel),
    show(url) { if (!url) return; const nx = v.querySelector(st.front === 'a' ? '.st-b' : '.st-a'), pv = v.querySelector(st.front === 'a' ? '.st-a' : '.st-b'); nx.onload = () => { nx.style.opacity = '1'; pv.style.opacity = '0'; }; nx.src = url; st.front = st.front === 'a' ? 'b' : 'a'; },
  };
  v.querySelector('.st-mic').onclick = () => { if (!recognizer) return; try { recognizer.start(); setMicStatus(true); } catch (e) { quietErr(e); } };
  bindReactions(v);
  try { startMicSense(); } catch (e) { quietErr(e); }
  return st;
}
// 5.41: „Testgespräch" und „Einfach quatschen" hängen an der Gesprächsnummer - nach einem Spiel zwischendurch waren sie sonst vergessen
function stageBackup() { const test = testConvOn(), free = freeTalkOn(); memFlush(); convId++; return { test, free, characters: characters.slice(), history: history.slice(), scene: localStorage.getItem('companion_sceneDesc'), sceneStep, readyGate }; }
function stageRestore(b) {
  if (!b) return;
  try { interruptPlayback(); } catch (e) { quietErr(e); }
  try { device1.setMotion({ texture: 'stop' }); device2.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); }
  memFlush();
  characters = b.characters; history = b.history; sceneStep = b.sceneStep; readyGate = b.readyGate;
  if (b.test) window.__testConvId = convId;
  if (b.free) freeTalk.conv = convId;
  if (b.scene === null) localStorage.removeItem('companion_sceneDesc'); else safeSet('companion_sceneDesc', b.scene);
  try { saveCharacters(); } catch (e) { quietErr(e); }
}
function stageToLive(figs, scene) {
  switchMode('live');
  saveCharacters(); renderLivePanel();
  els.liveScene.value = scene;
  els.liveStartBtn.click();
}
// ======================= Live-Lernen & Reaktionen =======================
// Statt eines eigenen Testlaufs lernt die App nebenbei mit: Alle fünf Sekunden
// wird notiert, wer gerade spricht und wie sich das Gerät bewegt, und dazu, ob
// meine Erregung (Atem, Stöhnen, Puls) gerade steigt oder fällt. Meine
// Reaktionen (🔥 👍 👎) zählen zusätzlich. Daraus entsteht mit der Zeit ein Bild,
// das die Figuren als Kompass bekommen.
const LL_KEY = 'companion_liveLearn';
const ll = { ema: null, ticks: 0, cache: null, cacheAt: 0, lastHint: '' };
function llLoad() { try { const o = JSON.parse(localStorage.getItem(LL_KEY) || 'null'); if (o && o.stats) return o; } catch (e) { quietErr(e); } return { stats: {}, likes: [] }; }
let llData = null;
function llGet() { return llData || (llData = llLoad()); }
function llSave() { safeSet(LL_KEY, JSON.stringify(llGet())); }
function llTempo(b) { return b < 40 ? 'sehr langsam' : b < 70 ? 'langsam' : b < 110 ? 'mittel' : b < 150 ? 'schnell' : 'sehr schnell'; }
function llHub(r) { return r < 250 ? 'kurz' : r < 550 ? 'mittel' : 'lang'; }
function llSpot(m) { return m > 650 ? 'oben an der Spitze' : m < 350 ? 'unten an der Basis' : 'in der Mitte'; }
const LL_TEX = { smooth: 'gleichmäßig', pulse: 'pulsierend', tremor: 'zitternd', hold: 'stillhalten', accel: 'beschleunigend', sine: 'weich wiegend', stop: 'Pause' };
function llKeys() {
  const keys = [];
  const now = Date.now();
  const spk = currentSpeaker && now - currentSpeakerAt < 15000 && currentSpeaker !== 'Erzähler' ? currentSpeaker : null;
  if (spk) keys.push('fig:' + String(spk).split(' ')[0]);
  const st = device1 && device1.getState ? device1.getState() : null;
  if (st && st.texture !== 'stop' && st.bpm > 0) {
    const lo = st.low ?? 0, hi = st.high ?? 999;
    keys.push('tempo:' + llTempo(st.bpm), 'hub:' + llHub(hi - lo), 'ort:' + llSpot((lo + hi) / 2), 'art:' + (LL_TEX[st.texture] || st.texture));
  }
  return keys;
}
function llMotionWords() {
  const st = device1 && device1.getState ? device1.getState() : null;
  if (!st || st.texture === 'stop' || !(st.bpm > 0)) return 'ohne Bewegung';
  const lo = st.low ?? 0, hi = st.high ?? 999;
  return `${llTempo(st.bpm)}, ${llHub(hi - lo)}er Hub ${llSpot((lo + hi) / 2)}, ${LL_TEX[st.texture] || st.texture}`;
}
// Gelernt wird nur mit Pulsgurt - sonst würden Testläufe die Ergebnisse verfälschen.
function learningOn() { return typeof hr !== 'undefined' && hr.connected && hr.bpm > 0; }
let llAnnounced = false;
function llTick() {
  if (!learningOn()) { ll.ema = null; return; }
  if (!llAnnounced) { llAnnounced = true; logEvent('msg', { role: 'system', text: '🧠 Pulsgurt verbunden - die App lernt ab jetzt mit.' }); }
  if (afterComeActive && afterComeActive()) return;
  const v = micSense.analyser && Date.now() - micSense.startedAt > 45000 ? micSense.score : hrScore();
  if (v == null) return;
  if (ll.ema == null) { ll.ema = v; return; }
  const delta = v - ll.ema;
  ll.ema = ll.ema * 0.96 + v * 0.04;   // Vergleich mit den letzten paar Minuten
  const keys = llKeys(); if (!keys.length) return;
  const S = llGet().stats;
  keys.forEach(k => { const e = S[k] || (S[k] = { sum: 0, n: 0, likes: 0, lk: 0 }); e.sum += delta; e.n++; });
  // 4.74: dieselbe Messung noch einmal je Phase (ruhig / mittendrin / kurz vor dem Ende)
  profPhaseKeys(keys).forEach(k => { const e = S[k] || (S[k] = { sum: 0, n: 0, likes: 0, lk: 0 }); e.sum += delta; e.n++; });
  if (++ll.ticks % 6 === 0) llSave();
  ll.cache = null;
}
setInterval(() => { try { llTick(); } catch (e) { quietErr(e); } }, 5000);

// Reaktion per Knopf: wird gelernt und geht sofort an die Figur
const REACTIONS = {
  fire: { icon: '🔥', w: 2, say: 'Til reagiert mit 🔥 - genau DAS, mehr davon! Mach weiter so, steigere es sogar. Freu dich hörbar darüber.' },
  up:   { icon: '👍', w: 1, say: 'Til reagiert mit 👍 - das gefällt ihm. Bleib dabei.' },
  down: { icon: '👎', w: -1, say: 'Til reagiert mit 👎 - das gerade gefällt ihm nicht so. Wechsle etwas: Tempo, Stelle, Art oder Thema - ohne beleidigt zu sein, eher neugierig, was er stattdessen will.' },
};
let lastReactAt = 0;
const sessReacts = [];   // 4.39: fürs Selbstlernen der Figuren - auch ohne Pulsgurt
function reactNow(kind, btn) {
  const R = REACTIONS[kind]; if (!R) return;
  try {
    let spk = currentSpeaker && Date.now() - currentSpeakerAt < 15000 && currentSpeaker !== 'Erzähler' ? String(currentSpeaker) : '';
    try { if (typeof rl !== 'undefined' && rl.active && rl.fig) spk = [rl.fig, rl.fig2].filter(Boolean).map(f => latestVersion(f).name).join(' & ') + ' (auf ihr Bild/Video im Videochat)'; } catch (e) { quietErr(e); }
    const lastLine = (history.slice().reverse().find(m => m.role === 'assistant') || {}).content || '';
    sessReacts.push({ t: Date.now(), icon: R.icon, fig: spk, line: String(lastLine).replace(/<<[^>]*>>/g, '').replace(/\s+/g, ' ').slice(-140) });
    if (sessReacts.length > 40) sessReacts.shift();
  } catch (e) { quietErr(e); }
  if (btn) { btn.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 350 }); }
  try { navigator.vibrate && navigator.vibrate(12); } catch (e) { quietErr(e); }
  try { if (kind === 'fire' || kind === 'up') fmNote(R.icon, R.w); } catch (e) { quietErr(e); }
  if (!learningOn()) {
    // Ohne Pulsgurt: Die Figur reagiert, gelernt wird nichts.
    if (Date.now() - lastReactAt < 6000) return;
    lastReactAt = Date.now();
    try { askActive(`(${R.say})`, { silent: true, speak: true }); } catch (e) { quietErr(e); }
    return;
  }
  const keys = llKeys();
  const S = llGet().stats;
  keys.forEach(k => { const e = S[k] || (S[k] = { sum: 0, n: 0, likes: 0, lk: 0 }); e.likes += R.w; e.lk++; });
  profPhaseKeys(keys).forEach(k => { const e = S[k] || (S[k] = { sum: 0, n: 0, likes: 0, lk: 0 }); e.likes += R.w; e.lk++; });   // 4.74
  const lastLine = (history.slice().reverse().find(m => m.role === 'assistant') || {}).content || '';
  const fig = (keys.find(k => k.startsWith('fig:')) || '').slice(4) || null;
  llGet().likes.push({ t: Date.now(), kind, fig, motion: llMotionWords(), line: String(lastLine).replace(/<<[^>]*>>/g, '').replace(/\s+/g, ' ').slice(-160) });
  llGet().likes = llGet().likes.slice(-150);
  llSave(); ll.cache = null;
  logEvent('msg', { role: 'system', text: `Reaktion ${R.icon}${fig ? ' bei ' + fig : ''} (${llMotionWords()}).` });
  // Nicht bei jedem Antippen eine neue Antwort - höchstens alle 6 Sekunden
  if (Date.now() - lastReactAt < 6000) return;
  lastReactAt = Date.now();
  try { askActive(`(${R.say})`, { silent: true, speak: true }); } catch (e) { quietErr(e); }
}
function reactionStackHtml() {
  return `<div class="react-stack" style="position:absolute; z-index:3; right:10px; top:38%; display:flex; flex-direction:column; gap:10px;">
    ${Object.entries(REACTIONS).map(([k, R]) => `<button type="button" data-react="${k}" aria-label="${R.icon}" style="width:46px; height:46px; border-radius:50%; border:1px solid rgba(255,255,255,0.35); background:rgba(0,0,0,0.45); font-size:22px; line-height:1; padding:0; cursor:pointer;">${R.icon}</button>`).join('')}
  </div>`;
}
function bindReactions(root) {
  root.querySelectorAll('[data-react]').forEach(b => b.onclick = (e) => { e.stopPropagation(); reactNow(b.dataset.react, b); });
}

// Was gelernt wurde - für Figuren und Auswertung
function llSummary() {
  if (ll.cache && Date.now() - ll.cacheAt < 60000) return ll.cache;
  const S = llGet().stats;
  const rows = Object.entries(S).map(([k, e]) => {
    const mean = e.n >= 12 ? e.sum / e.n : 0;
    const val = mean + Math.max(-6, Math.min(6, e.likes || 0)) * 0.8;
    const [cat, label] = k.split(':');
    return { k, cat, label, val, n: e.n, likes: e.likes || 0, lk: e.lk || 0 };
  }).filter(r => r.n >= 12 || r.lk >= 2);
  const top = cat => rows.filter(r => r.cat === cat && r.val > 1.2).sort((a, b) => b.val - a.val).slice(0, 2);
  const low = cat => rows.filter(r => r.cat === cat && r.val < -1.2).sort((a, b) => a.val - b.val).slice(0, 2);
  const CAT = { tempo: 'Tempo', hub: 'Hub', ort: 'Stelle', art: 'Art', fig: 'Figur' };
  const good = [], bad = [];
  ['tempo', 'hub', 'ort', 'art', 'fig'].forEach(c => {
    const t = top(c), l = low(c);
    if (t.length) good.push(CAT[c] + ' ' + t.map(r => r.label).join(' / '));
    if (l.length) bad.push(CAT[c] + ' ' + l.map(r => r.label).join(' / '));
  });
  const liked = llGet().likes.filter(x => x.kind === 'fire' && x.line).slice(-3);
  const minutes = Math.round(Object.entries(S).filter(([k]) => k.startsWith('tempo:') || k.startsWith('fig:')).reduce((a, [, e]) => a + e.n, 0) * 5 / 60);
  ll.cache = { good, bad, liked, minutes, likes: llGet().likes.length, rows };
  ll.cacheAt = Date.now();
  return ll.cache;
}
// ---------- 4.74: Persönliches Bewegungsprofil ----------
// Führt zusammen, was die App über dich lernt: Puls bzw. Körpergeräusche und 🔥/👍/👎 je Bewegung (wie bisher,
// nur mit Pulsgurt), jetzt zusätzlich getrennt nach Phase des Abends; welche Bewegung in der Minute vor
// „Kurz davor“ und „Gekommen“ lief (nur mit verbundenem Gerät - Testläufe ohne Gerät zählen nicht);
// und die Bewegungen, die du bei FapTap mit 🔥/👍 gemerkt hast. Ergebnis: ein Kompass für die Figuren
// und die Bewegungs-KI, und eine Übersicht unter Auswertung → „Dein Bewegungsprofil“.
const PROF_KEY = 'companion_moveProfile';
const PROF_PHASES = [['ruhig', 'am Anfang, ruhig'], ['mittel', 'mittendrin'], ['hoch', 'kurz vor dem Ende']];
const PROF_CATS = [['tempo', 'Tempo'], ['hub', 'Hub'], ['ort', 'Stelle'], ['art', 'Art']];
const prof = { recent: [] };   // Bewegung der letzten 90 s (alle 5 s ein Schnappschuss)
function profPhase() { const a = typeof arousal === 'number' ? arousal : 0; return a < 40 ? 'ruhig' : a < 75 ? 'mittel' : 'hoch'; }
function profPhaseKeys(keys) { const ph = profPhase(); return keys.filter(k => !k.startsWith('fig:')).map(k => `ph:${ph}|${k}`); }
function profLoad() { try { const o = JSON.parse(localStorage.getItem(PROF_KEY) || 'null'); if (o && Array.isArray(o.events)) return o; } catch (e) { quietErr(e); } return { events: [] }; }
function profSave(o) { o.events = o.events.slice(-80); safeSet(PROF_KEY, JSON.stringify(o)); }
function profSnapshot() {
  const st = device1 && device1.getState ? device1.getState() : null;
  const moving = st && st.texture !== 'stop' && st.bpm > 0 && device1.isConnected && device1.isConnected();
  prof.recent.push({ t: Date.now(), m: moving ? { tempo: llTempo(st.bpm), hub: llHub((st.high ?? 999) - (st.low ?? 0)), ort: llSpot(((st.low ?? 0) + (st.high ?? 999)) / 2), art: LL_TEX[st.texture] || st.texture } : null });
  if (prof.recent.length > 18) prof.recent.shift();
}
setInterval(() => { try { profSnapshot(); } catch (e) { quietErr(e); } }, 5000);
// Was lief in der Minute davor? Gezählt wird, was dort am längsten lief.
function profOnEvent(type) {
  const win = prof.recent.filter(x => x.m && Date.now() - x.t <= 60000);
  if (win.length < 3) return;   // zu wenig echte Bewegung (oder kein Gerät verbunden)
  const keys = {};
  PROF_CATS.forEach(([c]) => {
    const cnt = {}; win.forEach(x => { cnt[x.m[c]] = (cnt[x.m[c]] || 0) + 1; });
    keys[c] = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0][0];
  });
  const o = profLoad(); o.events.push({ t: Date.now(), type, keys, phase: profPhase() }); profSave(o);
  logEvent('msg', { role: 'system', text: `🧭 Bewegungsprofil: „${type === 'edge' ? 'Kurz davor' : 'Gekommen'}“ nach ${PROF_CATS.map(([c]) => keys[c]).join(', ')} - gemerkt.` });
}
function profSummary() {
  const S = llGet().stats;
  const val = e => (e.n >= 12 ? e.sum / e.n : 0) + Math.max(-6, Math.min(6, e.likes || 0)) * 0.8;
  const phases = {};
  PROF_PHASES.forEach(([ph]) => {
    const best = {}, worst = {};
    PROF_CATS.forEach(([c]) => {
      const rows = Object.entries(S).filter(([k, e]) => k.startsWith(`ph:${ph}|${c}:`) && (e.n >= 12 || (e.lk || 0) >= 2))
        .map(([k, e]) => ({ label: k.split(':').pop(), v: val(e), n: e.n + (e.lk || 0) }));
      const top = rows.filter(r => r.v > 1.2).sort((a, b) => b.v - a.v)[0];
      const low = rows.filter(r => r.v < -1.2).sort((a, b) => a.v - b.v)[0];
      if (top) best[c] = top; if (low) worst[c] = low;
    });
    phases[ph] = { best, worst };
  });
  const ev = profLoad().events;
  const triggers = {};
  ['edge', 'came'].forEach(type => {
    const E = ev.filter(x => x.type === type);
    const out = {};
    PROF_CATS.forEach(([c]) => {
      const cnt = {}; E.forEach(x => { cnt[x.keys[c]] = (cnt[x.keys[c]] || 0) + 1; });
      const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
      if (top && top[1] >= 2 && top[1] / E.length >= 0.5) out[c] = { label: top[0], k: top[1], of: E.length };
    });
    triggers[type] = { n: E.length, top: out };
  });
  let ft = null;
  try {
    const L = lmLoad();
    if (L.length) {
      const med = a => { const b = a.filter(x => x > 0).sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : 0; };
      ft = { n: L.length, fire: L.filter(x => x.kind === 'fire').length, bpm: med(L.map(x => x.stats && x.stats.bpm)), len: med(L.map(x => x.stats && x.stats.len)) };
    }
  } catch (e) { quietErr(e); }
  return { phases, triggers, ft, events: ev.length };
}
function profWords(obj) { return PROF_CATS.filter(([c]) => obj[c]).map(([c, l]) => `${l} ${obj[c].label}`).join(', '); }
// Kurzer Kompass für Figuren und Bewegungs-KI - nur, was belastbar ist
function profileHint() {
  const P = profSummary(); const ph = profPhase(); const cur = P.phases[ph];
  const parts = [];
  const lab = PROF_PHASES.find(x => x[0] === ph)[1];
  if (Object.keys(cur.best).length) parts.push(`In der jetzigen Phase (${lab}) wirkt bei Til am stärksten: ${profWords(cur.best)}.`);
  if (Object.keys(cur.worst).length) parts.push(`Weniger: ${profWords(cur.worst)}.`);
  const tr = P.triggers.edge.n >= P.triggers.came.n ? P.triggers.edge : P.triggers.came;
  if (Object.keys(tr.top).length) parts.push(`Bis kurz vor den Höhepunkt gebracht hat ihn bisher meist: ${PROF_CATS.filter(([c]) => tr.top[c]).map(([c, l]) => `${l} ${tr.top[c].label} (${tr.top[c].k} von ${tr.top[c].of} Mal)`).join(', ')}.`);
  if (P.ft && P.ft.bpm) parts.push(`Bei FapTap markierte er ${P.ft.n} Bewegungen als gut, typisch etwa ${P.ft.bpm} Hübe pro Minute${P.ft.len ? `, Hub um ${P.ft.len}` : ''}.`);
  return parts.length ? `\n\nPERSÖNLICHES BEWEGUNGSPROFIL (gelernt): ${parts.join(' ')} Ein Kompass, keine Regel - was Til gerade sagt, geht immer vor, und Abwechslung bleibt wichtig.` : '';
}
function profileDashHtml() {
  const P = profSummary();
  const anyPhase = PROF_PHASES.some(([ph]) => Object.keys(P.phases[ph].best).length || Object.keys(P.phases[ph].worst).length);
  if (!anyPhase && !P.events && !P.ft) return '<p class="hint">Noch kein Profil. Es entsteht nebenbei: mit Pulsgurt aus Puls und 🔥 👍 👎 (je Phase des Abends), mit verbundenem Gerät aus dem, was vor „Kurz davor“ und „Gekommen“ lief, und aus den bei FapTap gemerkten Bewegungen.</p>';
  const row = (lab, o) => `<tr><td style="opacity:0.75; padding:4px 8px 4px 0; vertical-align:top;">${lab}</td><td style="padding:4px 0;">${o.best && Object.keys(o.best).length ? '<span style="color:#5fd38a">▲</span> ' + esc(profWords(o.best)) : '<span class="hint">noch zu wenig</span>'}${o.worst && Object.keys(o.worst).length ? '<br><span style="color:#e0526b">▼</span> ' + esc(profWords(o.worst)) : ''}</td></tr>`;
  let h = `<table style="width:100%; font-size:13.5px; border-collapse:collapse;">${PROF_PHASES.map(([ph, lab]) => row(lab, P.phases[ph])).join('')}</table>`;
  ['edge', 'came'].forEach(type => {
    const T = P.triggers[type]; if (!T.n) return;
    h += `<p style="font-size:13.5px; margin:10px 0 0 0;">${type === 'edge' ? '🔥 Vor „Kurz davor“' : '💦 Vor dem Kommen'} (${T.n}×): ${Object.keys(T.top).length ? esc(PROF_CATS.filter(([c]) => T.top[c]).map(([c, l]) => `${l} ${T.top[c].label} (${T.top[c].k}/${T.top[c].of})`).join(', ')) : '<span class="hint">noch kein klares Muster</span>'}</p>`;
  });
  if (P.ft) h += `<p style="font-size:13.5px; margin:10px 0 0 0;">📺 Bei FapTap gemerkt: ${P.ft.n} Bewegungen (${P.ft.fire}× 🔥)${P.ft.bpm ? `, typisch ${P.ft.bpm}/min` : ''}.</p>`;
  return h + '<p class="hint">Die Figuren und die Bewegungs-KI bekommen davon nur, was zur jetzigen Phase passt - als Kompass, nicht als Regel.</p>';
}

function learnedBlock() {
  const L = llSummary();
  const ph = profileHint();
  if (!L.good.length && !L.bad.length && !L.liked.length) return ph;
  return `\n\nWAS DIE APP ÜBER TIL GELERNT HAT (aus euren Live-Sitzungen: Atem, Stöhnen, Puls und seine 🔥/👍/👎):`
    + (L.good.length ? ` Am stärksten reagiert er auf: ${L.good.join('; ')}.` : '')
    + (L.bad.length ? ` Weniger: ${L.bad.join('; ')}.` : '')
    + (L.liked.length ? ` Momente, die er mit 🔥 markiert hat: ${L.liked.map(x => `„…${x.line.slice(-90)}" (${x.motion})`).join(' · ')}.` : '')
    + ' Nutze das als Kompass, nicht als starre Regel - Abwechslung und Überraschung bleiben wichtig, und was er gerade sagt, geht immer vor.' + ph;
}
function learnedDashHtml() {
  const L = llSummary();
  if (!L.rows.length && !L.likes) return '<p class="hint">Noch nichts gelernt. Das passiert nebenbei in Live, Zufallsbegegnung und Spielen - aber nur, solange der Pulsgurt verbunden ist. Körpergeräusche und 🔥 👍 👎 fließen dann mit ein.</p>';
  return `<p style="font-size:14px; line-height:1.55;">${L.good.length ? 'Am stärksten: <b>' + esc(L.good.join(' · ')) + '</b>. ' : ''}${L.bad.length ? 'Weniger: ' + esc(L.bad.join(' · ')) + '. ' : ''}Grundlage: etwa ${L.minutes} Minuten und ${L.likes} Reaktionen - nur Zeiten mit Pulsgurt.</p>`;
}

// ======================= Figurenauswahl mit Bildern =======================
// Statt der nackten Namensliste des Handys: ein Blatt mit Profilbildern, damit
// man vor dem Bestätigen sieht, wer wer ist.
function figurePickItem(f) {
  const v = latestVersion(f) || {};
  return { id: f.id, name: v.name || '?', image: v.image || '', sub: v.isNarrator ? 'Erzähler' : (v.isUser ? 'Ich' : '') };
}
function openFigurePicker(o) {
  document.getElementById('figPicker')?.remove();
  const sel = new Set(o.selected || []);
  const wrap = document.createElement('div');
  wrap.id = 'figPicker';
  wrap.style.cssText = 'position:fixed; inset:0; z-index:9500; background:rgba(0,0,0,0.55); display:flex; align-items:flex-end; justify-content:center;';
  wrap.innerHTML = `<div class="fp-panel" style="width:100%; max-width:560px; max-height:82%; display:flex; flex-direction:column; background:var(--bg-panel, #1a1416); border-radius:20px 20px 0 0; border-top:1px solid var(--line); padding:14px 14px calc(14px + env(safe-area-inset-bottom)); box-sizing:border-box;">
    <div style="display:flex; align-items:center; gap:10px; margin-bottom:6px;">
      <div style="flex:1; min-width:0; font-family:var(--font-display); font-size:19px;">${esc(o.title || 'Figur wählen')}</div>
      <button type="button" class="fp-x" aria-label="Schließen" style="width:36px; height:36px; border-radius:50%; border:1px solid var(--line); background:none; color:var(--text); font-size:16px;">✕</button>
    </div>
    ${o.hint ? `<div class="hint" style="margin:0 0 8px;">${esc(o.hint)}</div>` : ''}
    <div class="fp-grid" style="flex:1; overflow-y:auto; display:grid; grid-template-columns:repeat(auto-fill, minmax(96px, 1fr)); gap:10px; padding:4px 2px 8px;"></div>
    ${o.multi || o.random ? `<div style="display:flex; gap:8px; margin-top:8px;">
      ${o.random ? '<button type="button" class="btn-secondary fp-rand" style="flex:1;">🎲 Zufall</button>' : ''}
      ${o.multi ? '<button type="button" class="btn-primary fp-ok" style="flex:2;"></button>' : ''}
    </div>` : ''}
  </div>`;
  const grid = wrap.querySelector('.fp-grid');
  const close = () => wrap.remove();
  const done = ids => { close(); try { o.onDone && o.onDone(ids); } catch (e) { console.error(e); } };
  const paintOk = () => { const b = wrap.querySelector('.fp-ok'); if (b) { b.textContent = sel.size ? `Los (${sel.size})` : 'Erst jemanden wählen'; b.disabled = !sel.size; } };
  (o.items || []).forEach(it => {
    const t = document.createElement('button');
    t.type = 'button';
    t.style.cssText = 'display:flex; flex-direction:column; align-items:stretch; gap:5px; padding:0; border:none; background:none; color:var(--text); text-align:center; cursor:pointer; min-width:0;';
    const pic = it.image
      ? `<img src="${esc(it.image)}" alt="" style="width:100%; height:100%; object-fit:cover; object-position:50% 18%;">`
      : `<span style="font-family:var(--font-display); font-size:30px; color:var(--text-dim);">${it.id ? esc(String(it.name).charAt(0).toUpperCase()) : '∅'}</span>`;
    t.innerHTML = `<div class="fp-pic" style="position:relative; aspect-ratio:3/4; border-radius:14px; overflow:hidden; background:var(--bg-panel-raised, #241c1f); display:flex; align-items:center; justify-content:center; border:2px solid transparent;">${pic}<span class="fp-check" style="position:absolute; top:6px; right:6px; width:24px; height:24px; border-radius:50%; background:var(--accent, #e0526b); color:#fff; font-size:14px; line-height:24px; display:none;">✓</span></div>
      <div style="font-size:13px; line-height:1.2; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(it.name)}</div>${it.sub ? `<div style="font-size:11px; color:var(--text-dim); margin-top:-3px;">${esc(it.sub)}</div>` : ''}`;
    const paint = () => {
      const on = sel.has(it.id);
      t.querySelector('.fp-pic').style.borderColor = on ? 'var(--accent, #e0526b)' : 'transparent';
      t.querySelector('.fp-check').style.display = on && o.multi ? 'block' : 'none';
    };
    t.onclick = () => {
      if (!o.multi) { done([it.id]); return; }
      if (sel.has(it.id)) sel.delete(it.id);
      else { if (o.max && sel.size >= o.max) { const first = sel.values().next().value; sel.delete(first); grid.querySelectorAll('button').forEach(b => b._paint && b._paint()); } sel.add(it.id); }
      paint(); paintOk();
    };
    t._paint = paint; paint();
    grid.appendChild(t);
  });
  if (!o.items || !o.items.length) grid.innerHTML = '<p class="hint">Niemand zur Auswahl.</p>';
  wrap.querySelector('.fp-x').onclick = close;
  wrap.onclick = e => { if (e.target === wrap) close(); };
  const r = wrap.querySelector('.fp-rand'); if (r) r.onclick = () => { const ids = o.random(); if (ids && ids.length) done(ids); };
  const ok = wrap.querySelector('.fp-ok'); if (ok) ok.onclick = () => { if (sel.size) done([...sel]); };
  paintOk();
  document.body.appendChild(wrap);
}
// Macht aus einem Figuren-Auswahlfeld einen Knopf mit Profilbild, der das
// Auswahlblatt öffnet. Das Feld selbst bleibt (unsichtbar) die Wahrheit -
// alle bisherigen onchange-Handler laufen unverändert weiter.
const enhancedFigureSelects = [];
function enhanceFigureSelect(sel) {
  if (!sel || sel._fp) return;
  sel._fp = true;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'fig-select-btn';
  btn.style.cssText = (sel.getAttribute('style') || '') + ';display:flex; align-items:center; gap:10px; min-width:0; min-height:46px; padding:6px 12px 6px 6px; border-radius:12px; border:1px solid var(--line); background:var(--bg-panel-raised, #241c1f); color:var(--text); font:inherit; text-align:left; cursor:pointer; box-sizing:border-box;' + (sel.style.flex ? '' : 'width:100%;');
  sel.style.display = 'none';
  sel.after(btn);
  let last = null;
  const paint = () => {
    const o = sel.options[sel.selectedIndex];
    const f = o && o.value ? getFigure(o.value) : null;
    const v = f && latestVersion(f);
    const key = (o ? o.value + '|' + o.textContent : '') + '|' + sel.options.length + '|' + (v && v.image ? v.image.length : 0);
    if (key === last) return; last = key;
    const ava = v && v.image ? `<img src="${esc(v.image)}" alt="" style="width:100%; height:100%; object-fit:cover; object-position:50% 18%;">` : esc(o && o.value ? String(o.textContent).charAt(0) : '∅');
    btn.innerHTML = `<span style="flex:0 0 34px; width:34px; height:34px; border-radius:50%; overflow:hidden; background:var(--bg-panel, #1a1416); display:flex; align-items:center; justify-content:center; color:var(--text-dim); font-family:var(--font-display);">${ava}</span><span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(o ? o.textContent : '-')}</span><span style="color:var(--text-dim);">▾</span>`;
    btn.disabled = !sel.options.length || (sel.options.length === 1 && !sel.options[0].value && /alle Figuren/.test(sel.options[0].textContent));
    btn.style.opacity = btn.disabled ? '0.55' : '1';
  };
  sel._fpPaint = paint;
  try { new MutationObserver(() => paint()).observe(sel, { childList: true, subtree: true, characterData: true }); } catch (e) { quietErr(e); }
  sel.addEventListener('change', paint);
  btn.onclick = () => {
    const label = sel.id ? document.querySelector(`label[for="${sel.id}"]`) : null;
    const items = [...sel.options].map(o => {
      const f = o.value ? getFigure(o.value) : null;
      return f ? Object.assign(figurePickItem(f), { name: o.textContent }) : { id: o.value, name: o.textContent, image: '' };
    });
    openFigurePicker({ title: sel.dataset.pickTitle || (label ? label.textContent.trim() : 'Figur wählen'), items, selected: [sel.value],
      onDone: ids => { if (sel.value !== ids[0]) { sel.value = ids[0]; sel.dispatchEvent(new Event('change', { bubbles: true })); } paint(); } });
  };
  enhancedFigureSelects.push(sel);
  paint();
}
// Werte, die per Code gesetzt werden, lösen kein Ereignis aus - kurz nachsehen.
setInterval(() => { enhancedFigureSelects.forEach(s => { try { s._fpPaint(); } catch (e) { quietErr(e); } }); }, 800);

function pickFigures(n) {
  const all = figureArchive.filter(f => { const v = latestVersion(f); return v && !v.isUser && !v.isNarrator && !ageIssue(characterFromVersion(f)); });
  return all.sort(() => Math.random() - 0.5).slice(0, n);
}
function meFigure() { return archiveMeFigure(); }

// 3.98: Das Fotoshooting wurde entfernt. Das leere Zustandsobjekt bleibt, weil Prompt und Wiedergabe noch
// „ps.active" abfragen (ist immer false).
const ps = { active: false };

// ======================= ⏱️ SPEED-DATING =======================
// Fünf Figuren, je ein paar Minuten. Jede will dich überzeugen und weiß, wer
// vor ihr dran war. Am Ende wählst du - die anderen kommentieren. Dein Puls
// läuft als heimliche Wertung mit.
const spd = { active: false, list: [], i: -1, token: 0, start: 0, roundMs: 180000, results: [], backup: null, timer: null };
async function openSpeedDating() {
  try { const r = blockedReason(); if (r) { showLimitScreen(r); return; } } catch (e) { quietErr(e); }
  const n = +(localStorage.getItem('companion_sdCount') || 5), mins = +(localStorage.getItem('companion_sdMinutes') || 3);
  const list = pickFigures(n);
  if (list.length < 2) { alert('Für Speed-Dating braucht es mindestens zwei Figuren.'); return; }
  try { interruptPlayback(); } catch (e) { quietErr(e); }
  spd.backup = stageBackup(); spd.active = true; spd.list = list; spd.i = -1; spd.results = []; spd.roundMs = mins * 60000;
  safeSet('companion_sceneDesc', 'Speed-Dating in einer kleinen Bar mit gedämpftem Licht: Til sitzt an einem Tisch, die Frauen kommen nacheinander für ein paar Minuten zu ihm. Jede will ihn überzeugen, dass er am Ende sie wählt.');
  const st = spd.st = stageView('sdView', `
    <button type="button" class="rl-round sd-next" aria-label="Nächste" style="width:64px; height:64px; background:#1d1719; border:2px solid #e0526b; color:#e0526b; font-size:24px;">⏭</button>
    <button type="button" class="rl-round sd-heart" aria-label="Merken" style="width:52px; height:52px; background:#1d1719; border:2px solid #d9b26b; font-size:22px;">❤</button>`);
  st.q('.st-bar').style.display = 'block';
  st.q('.st-tag').textContent = '⏱️';
  st.q('.st-input').placeholder = 'Frag sie etwas …';
  const send = () => { const t = st.q('.st-input').value.trim(); if (!t || !spd.active) return; st.q('.st-input').value = ''; spd.lastUser = Date.now(); addUserMsg(t); askActive(t); };
  st.q('.st-send').onclick = send; st.q('.st-input').onkeydown = e => { if (e.key === 'Enter') send(); };
  st.q('.st-close').onclick = () => closeSpeedDating();
  st.q('.sd-next').onclick = () => sdNext();
  st.q('.sd-heart').onclick = () => { const r = spd.results[spd.i]; if (r) { r.heart = !r.heart; st.q('.sd-heart').style.background = r.heart ? '#d9b26b' : '#1d1719'; } };
  clearInterval(spd.timer);
  spd.timer = setInterval(sdTick, 500);
  sdNext();
}
function sdTick() {
  if (!spd.active || spd.i < 0 || spd.i >= spd.list.length) return;
  const left = spd.roundMs - (Date.now() - spd.start);
  const r = spd.results[spd.i];
  try { if (hr.connected && hr.bpm) { r.hr.push(hr.bpm); } } catch (e) { quietErr(e); }
  spd.st.q('.st-bar i').style.width = Math.max(0, Math.min(100, 100 * (1 - left / spd.roundMs))) + '%';
  spd.st.q('.st-tag').textContent = '⏱️ ' + rlFmt(Math.max(0, left));
  if (left <= 0) sdNext();
}
function sdPrompt(n, first) {
  const v = latestVersion(spd.list[spd.i]);
  const before = spd.list.slice(0, spd.i).map(f => latestVersion(f).name);
  const after = spd.list.length - spd.i - 1;
  const left = Math.max(0, Math.round((spd.roundMs - (Date.now() - spd.start)) / 1000));
  const dev = (() => { try { return device1.isConnected() && deviceAware(); } catch (e) { return false; } })();
  if (first) return `(SPEED-DATING, Runde ${spd.i + 1} von ${spd.list.length}. Du (${v.name}) setzt dich gerade zu Til - ihr habt ${Math.round(spd.roundMs / 60000)} Minuten. ${before.length ? `Vor dir saßen schon ${before.join(', ')} bei ihm - du weißt das und darfst ruhig nach ihnen fragen oder sticheln („Was hat dir ${before[before.length - 1]} erzählt?").` : 'Du bist die Erste.'} ${after ? `Nach dir kommen noch ${after}.` : 'Du bist die Letzte - danach wählt er.'} Dein Ziel: dass er am Ende DICH wählt. Sei ganz du selbst, überzeuge ihn auf deine Art. ${dev ? 'Unter dem Tisch darfst du auch mit dem Gerät nachhelfen.' : ''} Kurz, ein bis drei Sätze.)`;
  const spoke = spd.lastUser && Date.now() - spd.lastUser < 20000;
  return `(Speed-Dating mit dir läuft, noch ${left} Sekunden. ${spoke ? 'Er hat dir eben geantwortet - geh darauf ein.' : 'Er hört zu und schweigt - zieh ihn rein.'} ${left < 40 ? 'Die Zeit ist fast um - sag ihm, warum er dich wählen soll, und verabschiede dich unvergesslich.' : 'Überzeuge ihn weiter.'} Kurz.)`;
}
async function sdLoop(my) {
  let n = 0;
  while (spd.active && my === spd.token) {
    if (activeReplies > 0) { await new Promise(r => setTimeout(r, 500)); continue; }
    n++;
    const ok = await askActive(sdPrompt(n, n === 1), { silent: true, autoStep: n, speak: true });
    if (my !== spd.token || !spd.active) return;
    if (!ok) { if (Date.now() - creditsEmptyAt < 15000) return; await new Promise(r => setTimeout(r, 4000)); continue; }
    const wait = 3000 + Math.random() * 4000, t0 = Date.now(), lu = spd.lastUser;
    while (Date.now() - t0 < wait && my === spd.token && spd.lastUser === lu) await new Promise(r => setTimeout(r, 250));
  }
}
async function sdNext() {
  if (!spd.active) return;
  spd.token++;
  try { interruptPlayback(); } catch (e) { quietErr(e); }
  try { device1.setMotion({ texture: 'stop' }); device2.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); }
  spd.i++;
  if (spd.i >= spd.list.length) { sdChoose(); return; }
  const f = spd.list[spd.i], v = latestVersion(f), my = spd.token, me = meFigure();
  spd.results[spd.i] = { f, hr: [], heart: false };
  memFlush();   // 5.41: VOR dem Besetzungswechsel, wie bei der Zufallsbegegnung
  characters = [me ? characterFromVersion(me) : null, characterFromVersion(f)].filter(Boolean);
  history = []; sceneStep = INTRO_STEPS + 1; readyGate = 'ready';
  spd.start = Date.now(); spd.lastUser = 0;
  const st = spd.st;
  st.q('.st-name').textContent = v.name;
  st.q('.st-meta').textContent = `Speed-Dating · ${spd.i + 1} von ${spd.list.length}`;
  st.q('.sd-heart').style.background = '#1d1719';
  st.q('.st-center').textContent = '';
  const g = galleryFor(f.id).filter(x => x.type === 'image');
  const pick = g[Math.floor(Math.random() * Math.max(1, g.length))];
  if (pick) { const b = await dbGet(STORE_IMAGES, pick.key).catch(() => null); if (b && my === spd.token) st.show(URL.createObjectURL(b)); }
  else { const u = await hiResUrl(v); if (u) st.show(u); }
  // Ein Bild, wie sie sich zu dir an den Tisch setzt
  if (apiKeyFor('companion_apiKey_venice')) rlMakeImage(`${v.name} setzt sich beim Speed-Dating in einer gemütlichen Bar zu ihm an den kleinen Tisch, Kerzenlicht, sie schaut ihn direkt an, flirtend, in einem Outfit, das zu ihr passt.`, [characterFromVersion(f)], true).then(r => { if (r && r.dataUrl && my === spd.token) st.show(r.dataUrl); }).catch(quietErr);
  sdLoop(my);
}
function sdChoose() {
  spd.token++;
  const st = spd.st;
  st.q('.st-bar').style.display = 'none';
  st.q('.st-tag').textContent = 'Wahl';
  st.q('.st-name').textContent = 'Wen wählst du?';
  st.q('.st-meta').textContent = 'Tippe auf eine - die anderen sagen noch etwas dazu';
  const avg = r => r.hr.length ? r.hr.reduce((a, b) => a + b, 0) / r.hr.length : null;
  const pulseWin = spd.results.filter(r => avg(r) != null).sort((a, b) => avg(b) - avg(a))[0];
  st.q('.st-center').innerHTML = `<div style="display:grid; grid-template-columns:repeat(${Math.min(3, spd.results.length)}, minmax(0,1fr)); gap:10px; font-size:14px; font-family:inherit;">${spd.results.map((r, k) => { const v = latestVersion(r.f); return `<button type="button" data-k="${k}" style="border:2px solid ${r.heart ? '#d9b26b' : 'rgba(255,255,255,0.3)'}; border-radius:14px; background:rgba(0,0,0,0.55); color:#fff; padding:8px 4px;"><div style="width:56px; height:56px; margin:0 auto 6px; border-radius:50%; overflow:hidden;">${avaHtml(v.name, v.image)}</div>${esc(v.name.split(' ')[0])}${r.heart ? ' ❤' : ''}${avg(r) != null ? `<div style="font-size:11px; opacity:0.8;">♥ ${Math.round(avg(r))}</div>` : ''}</button>`; }).join('')}</div>`;
  st.q('.st-center').style.top = '22%';
  st.q('.st-center').querySelectorAll('button[data-k]').forEach(b => b.onclick = () => sdPicked(spd.results[+b.dataset.k], pulseWin));
}
async function sdPicked(win, pulseWin) {
  const st = spd.st, wv = latestVersion(win.f);
  const others = spd.results.filter(r => r !== win).map(r => latestVersion(r.f).name);
  st.q('.st-center').innerHTML = `<div style="font-size:24px;">${esc(wv.name)} ❤</div><div class="sd-com" style="font-size:15px; font-family:inherit; margin-top:14px; text-align:left;"></div>`;
  st.q('.st-name').textContent = 'Gewählt: ' + wv.name;
  const R = gameRecords(); R.sdWins = R.sdWins || {}; R.sdWins[wv.name] = (R.sdWins[wv.name] || 0) + 1; try { safeSet('companion_gameRecords', JSON.stringify(R)); } catch (e) { quietErr(e); }
  if (pulseWin && pulseWin !== win) addMsg('system', `⏱️ Speed-Dating: Gewählt hast du ${wv.name} - dein Puls schlug am höchsten bei ${latestVersion(pulseWin.f).name}.`);
  // Die anderen kommentieren - kurz, eifersüchtig, großmütig, ganz wie sie sind
  try {
    const provider = localStorage.getItem('companion_llmProvider') || 'venice';
    const raw = await callProvider(provider, `Speed-Dating ist vorbei. Til hat ${wv.name} gewählt. Die anderen Frauen (${others.join(', ')}) sagen jeweils EINEN kurzen Satz dazu - eifersüchtig, großmütig, spöttisch, enttäuscht, ganz wie sie sind. ${wv.name} sagt zum Schluss einen Satz zu Til. ${pulseWin && pulseWin !== win ? `${latestVersion(pulseWin.f).name} weiß, dass sein Herz bei ihr am schnellsten schlug, und lässt es durchblicken.` : ''}
Figuren:\n${spd.results.map(r => '- ' + describeCharacter(characterFromVersion(r.f))).join('\n')}
Format: „Name: Text", je eine Zeile.`, [{ role: 'user', content: 'Los.' }], 0.9, taskBudget('chat', 500), { task: 'chat' });
    const names = spd.results.map(r => latestVersion(r.f).name);
    const lines = String(raw).split('\n').map(l => l.match(/^\s*\**\s*([^:*\n]{1,40}?)\s*\**\s*:\s*(.+)$/)).filter(Boolean).map(m => ({ role: matchSpeakerName(m[1], names), text: m[2].trim() })).filter(x => x.role);
    characters = spd.results.map(r => characterFromVersion(r.f));
    for (const ln of lines) {
      if (!spd.active) break;
      st.q('.sd-com').insertAdjacentHTML('beforeend', `<div style="margin:6px 0;"><b style="color:var(--gold);">${esc(ln.role.split(' ')[0])}:</b> ${esc(stripAudioTags(ln.text))}</div>`);
      try { await prepareSpeech(ln.text, ln.role, false, { level: 0 }).play(); } catch (e) { quietErr(e); }
    }
  } catch (e) { quietErr(e); }
  if (!spd.active) return;
  st.q('.st-buttons').innerHTML = `<button type="button" class="btn-primary sd-go" style="width:auto; height:50px; padding:0 22px;">💬 Weiter mit ${esc(wv.name.split(' ')[0])}</button><button type="button" class="btn-secondary sd-end" style="width:auto; height:50px; padding:0 18px;">Beenden</button>`;
  st.q('.sd-go').onclick = () => {
    const me = meFigure();
    spd.active = false; clearInterval(spd.timer); st.v.remove();
    memFlush();
    characters = [me ? characterFromVersion(me) : null, characterFromVersion(win.f)].filter(Boolean); history = [];
    stageToLive([win.f], `Nach dem Speed-Dating: Til hat ${wv.name} gewählt. Die beiden verlassen die Bar zusammen - der Abend gehört jetzt ihnen.`);
    spd.backup = null;
  };
  st.q('.sd-end').onclick = () => closeSpeedDating();
}
function closeSpeedDating() {
  if (!spd.active) return;
  spd.active = false; spd.token++; clearInterval(spd.timer);
  if (spd.st) spd.st.v.remove();
  stageRestore(spd.backup); spd.backup = null;
}

// ======================= KARTEN DES ABENDS =======================
// Ein wachsender Stapel: neue Karten kommen oben dazu, ältere bleiben darunter
// (zum Weiterscrollen und erneut Spielen). Jede Karte hat einen festen
// Schlüssel - Bild und Vorstellung hängen daran, nicht an der Position.
const PITCH_MAX = 60;
function pitchesToday() {
  try {
    const j = JSON.parse(localStorage.getItem('companion_pitches') || 'null');
    if (!j || !Array.isArray(j.cards)) return null;
    // Altes Format (eine Mischung pro Tag): Schlüssel nachtragen, Bilder bleiben erhalten
    let changed = false;
    j.cards.forEach((c, i) => { if (!c.key) { c.key = j.day + (j.set ? '_' + j.set : '') + '_' + i; c.made = c.made || Date.parse(j.day) || Date.now(); c.batch = c.batch || j.set || j.day; changed = true; } });
    if (j.set !== 'deck') { j.set = 'deck'; changed = true; }
    if (changed) safeSet('companion_pitches', JSON.stringify(j));
    return j;
  } catch (e) { return null; }
}
function dayKeyLocal() { const d = new Date(Date.now() - 5 * 3600000); return d.toISOString().slice(0, 10); }
function pitchSave(P) {
  if (P.cards.length > PITCH_MAX) { P.cards.slice(PITCH_MAX).forEach(c => { dbDelete(STORE_IMAGES, 'pitch_' + c.key).catch(quietErr); }); P.cards = P.cards.slice(0, PITCH_MAX); }
  safeSet('companion_pitches', JSON.stringify(P));
}
async function openPitches(force, count) {
  els.pitchView.style.display = 'block';
  if (pitchMaking) { if (force) showToast('Neue Karten entstehen gerade schon - einen Moment'); return; }   // 5.36: Doppeltippen überschrieb die erste Runde
  let P = pitchesToday();
  if (!P || !P.cards.length || force) {
    if (P && P.cards.length) renderPitches(P);
    const wait = document.createElement('div'); wait.className = 'pt-card pt-making';
    wait.style.cssText = 'display:flex; align-items:center; justify-content:center;';
    wait.innerHTML = `<div style="text-align:center;"><div class="sp-dice" style="font-size:40px;">🎲</div><p class="hint">Deine Figuren überlegen sich ${count === 1 ? 'eine neue Karte' : 'neue Karten'} …</p></div>`;
    els.ptList.insertBefore(wait, els.ptList.firstChild); els.ptList.scrollTop = 0;
    pitchMaking = true;
    let NP = null; try { NP = await makePitches(count || 3); } catch (e) { quietErr(e); showToast('Karten: ' + e.message, true); } finally { pitchMaking = false; }
    if (!NP) { wait.remove(); if (P && P.cards.length) renderPitches(P); return; }
    P = NP;
  }
  renderPitches(P);
  els.ptList.scrollTop = 0;
}
// 4.35: Til wünscht sich die Karten wilder und verrückter - mutigere Ideen, schrägere Orte, überraschende Wendungen.
// Jedes Mal ein anderer „Funke", damit nicht alles in dieselbe Richtung kippt.
// 5.33: Jede Karte bekommt ihre eigene Mischung aus WELT + SPIEL + WENDUNG - so liegen sie weit auseinander
// (Elfenlichtung, SM-Höhle, Traumlandschaft …) und wiederholen sich selten.
const PITCH_WORLDS = [
  ['magie', 'eine Mondlichtung, auf der Elfen Fremde verführen, mit Glühwürmchen, Moos und Stimmen aus den Bäumen'],
  ['sm', 'eine SM-Höhle tief im Fels: Fackeln, Ketten, Andreaskreuz, Peitschen und Seile, mit klarem Codewort'],
  ['traum', 'eine Traumlandschaft, in der die Schwerkraft launisch ist, Meere am Himmel hängen und Wünsche Gestalt annehmen'],
  ['hof', 'ein schwebender Wolkenpalast mit seidenen Netzen und einem Hofstaat, der strenge Sitten hat'],
  ['see', 'eine Unterwasserstadt in einer Luftkuppel, in der leuchtende Wesen an den Scheiben vorbeiziehen'],
  ['gothic', 'das Boudoir einer Vampirfürstin in einem Schloss, in dem die Kerzen von selbst angehen'],
  ['ritual', 'ein verbotener Tempel im Dschungel, dessen Priesterinnen ein uraltes Ritual brauchen'],
  ['abenteuer', 'ein Piratenschiff im Sturm, dessen Kapitänin Gefangene nach eigenen Regeln behandelt'],
  ['orient', 'ein Harem-Zelt in der Wüste unter tausend Sternen, mit Ölen, Trommeln und Rauch'],
  ['scifi', 'ein Raumschiff, auf dem eine neugierige außerirdische Besatzung menschliche Lust erforschen will'],
  ['magie', 'ein Hexenzirkel in einer Kräuterhütte mit Tränken, die Sinne vertauschen oder verstärken'],
  ['jahrmarkt', 'ein Spiegelkabinett auf einem verlassenen Jahrmarkt, in dem die Spiegelbilder eigene Ideen haben'],
  ['natur', 'eine Eishöhle mit heißen Quellen, Fellen und Polarlicht'],
  ['historisch', 'ein viktorianisches Sanatorium mit sehr eigenwilligen Behandlungsmethoden (alle spielen freiwillig)'],
  ['scifi', 'eine Neon-Stadt der Zukunft mit einem Club, in dem man Empfindungen wie Drinks bestellt'],
  ['sm', 'ein verzauberter Kerker einer Drachenkönigin voller Gold, Seidenfesseln und Befehle'],
  ['alltag', 'ein Alltagsort, der nachts kippt: Möbelhaus, Waschsalon, Museum, Seilbahn oder Aufzug'],
  ['hof', 'ein Götterbankett auf dem Olymp, bei dem ein Sterblicher die Unterhaltung ist'],
  ['reise', 'ein Nachtzug durch verschneite Berge, in dem sich die Abteile jede Stunde neu mischen'],
  ['buehne', 'ein Filmset nach Drehschluss, auf dem die Kulissen noch stehen und jede eine Rolle behalten hat'],
  ['sturm', 'ein Leuchtturm im Orkan, dessen Licht heute Nacht nicht ausgehen darf'],
  ['buehne', 'ein altes Theater hinter dem Vorhang, mit Kostümfundus, Falltüren und einer Souffleuse'],
  ['natur', 'eine eingeschneite Berghütte mit einem Kamin, zu wenig Decken und zu vielen Geheimnissen'],
  ['krimi', 'ein Detektivbüro im Stil der vierziger Jahre: Regen, Jalousien, ein Fall mit falscher Fährte'],
  ['alltag', 'ein nächtliches Radiostudio, in dem die Sendung weiterläuft und niemand etwas merken darf'],
  ['garten', 'ein riesiges Gewächshaus bei Nacht, in dem seltene Blüten nur für eine Stunde aufgehen'],
  ['krimi', 'ein Casino mit Hinterzimmer, in dem ein großer Coup geplant wird'],
  ['werkstatt', 'eine Werkstatt voller kurioser Erfindungen, von denen nicht alle tun, was sie sollen'],
];
const PITCH_GAMES = [
  'ein Ritual mit drei Prüfungen, jede gewagter', 'eine Gerichtsverhandlung, die Urteile sind körperlich', 'eine Auktion, bei der um Til geboten wird',
  'ein Rollentausch: die Schüchternste hat das Sagen', 'eine Jagd mit Versteckspiel und Preis für die Finderin', 'eine Lehrstunde mit sehr strenger oder sehr geduldiger Lehrerin',
  'ein Würfel- oder Kartenspiel um Befehle', 'Sinne werden genommen: Augenbinde, nur Stimmen und Berührung raten', 'eine Wette, wer Til länger zappeln lassen kann',
  'ein Pakt mit Bedingungen, die erst nach und nach klar werden', 'eine Vorführung vor Publikum mit Masken', 'eine Verwandlung: jemand bekommt für eine Nacht eine neue Gestalt',
];
const PITCH_TWISTS = [
  'mitten drin wechselt die Macht', 'eine zweite Figur war heimlich die ganze Zeit eingeweiht', 'der Ort verändert sich je nach Stimmung', 'es gilt eine absurde Regel, die alle ernst nehmen',
  'jede Berührung hat einen magischen Nebeneffekt', 'die Zeit läuft rückwärts oder in Schleifen', 'am Ende wartet eine zarte, unerwartet ehrliche Szene', 'ein Gegenstand entscheidet, wer als Nächste dran ist',
  'alles ist eine Prüfung, und nur Hingabe besteht sie', 'ein Gewitter oder Stromausfall sperrt alle ein',
];
// 5.50: Die Grundstimmung unterscheidet Karten mehr als der Ort - deshalb bekommt jede ihre eigene
const PITCH_MOODS = ['komisch und albern', 'zärtlich und langsam', 'streng und fordernd', 'geheimnisvoll, ein bisschen unheimlich', 'abenteuerlich und atemlos', 'frech, ein Wettkampf', 'träge und sinnlich', 'sehnsüchtig, ein Wiedersehen', 'verspielt und neugierig', 'dramatisch, viel steht auf dem Spiel'];
// Was zuletzt dran war (Welten, Spiele, Wendungen, Stimmungen), kommt erst wieder, wenn der Rest durch ist
function pitchUsed() { try { const a = JSON.parse(localStorage.getItem('companion_pitchThemes') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function pitchMix(count, rnd) {
  const r = rnd || Math.random, used = pitchUsed(), kinds = new Set(), out = [];
  const draw = (all, txt, ok) => {
    const recent = new Set(used.filter(u => all.some(x => txt(x) === u)).slice(-Math.floor(all.length * 0.6))), taken = new Set(out.flatMap(o => [o.world, o.game, o.twist, o.mood]));
    const free = all.filter(x => !taken.has(txt(x)) && (!ok || ok(x))), fresh = free.filter(x => !recent.has(txt(x))), L = fresh.length ? fresh : free.length ? free : all;
    return L[Math.floor(r() * L.length)];
  };
  const id = x => x;
  for (let i = 0; i < count; i++) { const w = draw(PITCH_WORLDS, x => x[1], x => !kinds.has(x[0])); kinds.add(w[0]); out.push({ kind: w[0], world: w[1], game: draw(PITCH_GAMES, id), twist: draw(PITCH_TWISTS, id), mood: draw(PITCH_MOODS, id) }); }
  return out;
}
// 5.50: Die App legt fest, wer auf welche Karte kommt. Vorher stand „jede Figur höchstens auf einer Karte" nur als Bitte in der Anweisung,
// und die immer gleichen Gegensätze, Beziehungen und offenen Serien schoben dieselbe Figur nach vorn (dreimal dieselbe bei drei Karten).
function pitchPlan(count, pool, cards, seen, rnd) {
  const r = rnd || Math.random, last = (cards || []).slice(0, 9), names = new Set();
  const w = x => (seen[x.v.name] || 0) + last.reduce((t, c, i) => t + ((c.cast || []).includes(x.v.name) ? 5 - i * 0.4 : 0), 0) + r();
  const order = pool.filter(x => !names.has(x.v.name) && names.add(x.v.name)).map(x => ({ x, w: w(x) })).sort((a, b) => a.w - b.w);
  let sizes = count === 1 ? [[1, 2, 2, 3].filter(n => n !== ((last[0] || {}).cast || []).length)].map(a => a[Math.floor(r() * a.length)]) : [1, 2, 3, 2, 1].slice(0, count);
  sizes = sizes.map(n => ({ n, r: r() })).sort((a, b) => a.r - b.r).map(o => o.n);
  while (sizes.reduce((a, b) => a + b, 0) > order.length && Math.max(...sizes) > 1) sizes[sizes.indexOf(Math.max(...sizes))]--;
  const slots = sizes.map(n => ({ n, figs: [], serie: null })), frei = order.slice(), nimm = o => { frei.splice(frei.indexOf(o), 1); return o.x; };
  // Eine offene Serie darf weitergehen - aber höchstens auf einer Karte, nicht jedes Mal und nicht, wenn ihre Figuren gerade erst dran waren
  const serien = Object.values(threadsAll()).filter(t => t && t.stand && (t.offen || []).length && (t.names || []).length && t.names.length <= 3 && t.names.every(n => order.some(o => o.x.v.name === n) && !last.slice(0, 6).some(c => (c.cast || []).includes(n)))).sort((a, b) => b.t - a.t);
  if (serien.length && r() < 0.35) { slots[0].serie = serien[0]; slots[0].figs = serien[0].names.map(n => nimm(order.find(o => o.x.v.name === n))); }
  slots.forEach(s => { if (!s.figs.length) s.figs = [frei.length ? nimm(frei[0]) : order[Math.floor(r() * order.length)].x]; });   // erst jede Karte ihre Hauptfigur …
  let far = []; try { const D = charMapData().filter(d => d.ai); if (D.length >= 3) far = cmSimilarity(D).far.map(p => relKey(p.a.f.id, p.b.f.id)); } catch (e) { quietErr(e); }
  slots.forEach(s => { while (!s.serie && s.figs.length < s.n && frei.length) {   // … dann, wer dazu passt: Beziehung oder Gegensatz zählt, wer lange nicht dran war aber mehr
    const plus = o => s.figs.some(f => relGet(f.f, o.x.f)) ? 1.2 : s.figs.some(f => far.includes(relKey(f.f.id, o.x.f.id))) ? 0.9 : 0;
    s.figs.push(nimm(frei.slice().sort((a, b) => (a.w - plus(a)) - (b.w - plus(b)))[0]));
  } });
  const mix = pitchMix(count, rnd); return slots.map((s, i) => Object.assign(s, { names: s.figs.map(x => x.v.name), mix: mix[i] }));
}
function pitchWildBlock(plan) {
  if (typeof plan === 'number') plan = pitchMix(plan).map(mix => ({ mix }));
  const eine = plan.length === 1;
  return `WILD UND VERRÜCKT (Tils Wunsch): Keine braven Standard-Abende (Kerzenlicht, Hotelzimmer, Wellness). Jede Karte spielt in einer ganz eigenen Welt und überrascht. Das ist festgelegt - nimm es als Ausgangspunkt, spinne es weiter und erfinde eigene Einzelheiten:
${plan.map((s, i) => { const m = s.mix; return `Karte ${i + 1}: ${s.names ? 'Besetzung: ' + s.names.join(' und ') + ' (genau diese). ' : ''}${s.serie ? `Setzt ihre offene Geschichte fort („Folge ${(s.serie.ep || 0) + 1}" im Titel): ${s.serie.next || s.serie.offen[0]}. ` : `Welt: ${m.world}. Spiel: ${m.game}. `}Wendung: ${m.twist}. Stimmung: ${m.mood}.`; }).join('\n')}
${eine ? '' : 'Die Karten haben KEIN gemeinsames Thema: anderer Ort, anderes Spiel, anderer Ton, andere Art von Nähe. Wer zwei nebeneinander liest, darf sie nicht verwechseln können.\n'}Die "scene" macht die Welt greifbar: wo genau, zwei Sinneseindrücke (Licht, Geruch, Klang), was dort bereitsteht, was die Figuren mit Til vorhaben und welche Wendung noch wartet. Titel kurz und knallig, Teaser mit Augenzwinkern. Alle Beteiligten sind erwachsen und wollen es; bei Fesseln, Peitsche und Co. gibt es ein Codewort.`;
}
// Wie viel vom Wortschatz zweier Szenen ist gleich? (nur längere Wörter)
function pitchSame(a, b) {
  const W = t => new Set((String(t || '').toLowerCase().match(/\p{L}{6,}/gu) || []).map(x => x.slice(0, 8))), A = W(a), B = W(b); if (A.size < 6 || B.size < 6) return 0;
  return [...A].filter(x => B.has(x)).length / Math.min(A.size, B.size);
}
function pitchCards(raw) {
  const j = parseJsonLoose(raw); if (j && Array.isArray(j.cards)) return j.cards;
  const t = String(raw || ''), a = t.indexOf('{'); if (a < 0) return [];
  const cut = {};
  try { const k = JSON.parse(repairJson(t.slice(a), cut)); const c = Array.isArray(k.cards) ? k.cards : []; return cut.was ? c.slice(0, -1) : c; } catch (e) { /* unten einzeln versuchen */ }
  const out = [], re = /\{\s*"title"/g; let m; const at = []; while ((m = re.exec(t))) at.push(m.index);
  at.forEach((p, i) => { const c = parseJsonLoose(t.slice(p, at[i + 1] || t.length)); if (c && c.scene) out.push(c); });
  return out;
}
let pitchMaking = false;
async function makePitches(count) {
  count = Math.max(1, Math.min(5, count || 3));
  const pool = surprisePool();
  if (!pool.length) { els.ptList.innerHTML = '<p class="hint" style="padding:90px 20px;">Erst ein paar Figuren anlegen.</p>'; return null; }
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  const old = pitchesToday();
  const recent = old ? old.cards.slice(0, 15).map(c => c.title).filter(Boolean) : [];
  let seen = {}; try { seen = JSON.parse(localStorage.getItem('companion_pitchCast') || '{}'); } catch (e) { quietErr(e); }
  const plan = pitchPlan(count, pool, old ? old.cards : [], seen);
  const coreBit = v => { const c = String(v.core || ''); const m = (c.match(/Motiv:[^\n|]*/i) || [''])[0], vl = (c.match(/(Vorlieben[^:\n]*|Fetisch[^:\n]*):[^\n|]*/i) || [''])[0]; return (m || vl) ? ' | ' + [m, vl].filter(Boolean).join(' · ').slice(0, 220) : ''; };
  const sysFor = open => { const n = open.length, zahl = ['eine', 'zwei', 'drei', 'vier', 'fünf'][n - 1], figs = open.flatMap(s => s.figs).filter((x, i, a) => a.indexOf(x) === i);
    const rel = open.flatMap(s => s.figs.flatMap((x, i) => s.figs.slice(i + 1).map(y => { const q = relGet(x.f, y.f); return q ? x.v.name + ' & ' + y.v.name + ': ' + relText(q) : ''; }))).filter(Boolean);
    return `Deine Figuren haben sich für heute Abend etwas für Til ausgedacht - ${n === 1 ? 'einen neuen Vorschlag' : zahl + ' verschiedene Vorschläge'}, wie Karten zum Aussuchen. Erwachsene, erotisch, verführerisch.
Figuren:
${figs.map(x => '- ' + x.v.name + ': ' + figureGist(x.v) + coreBit(x.v)).join('\n')}
${rel.length ? 'Beziehungen: ' + rel.join('; ') : ''}
${recent.length ? 'Diese Karten gab es schon - mach etwas anderes (anderer Ort, andere Stimmung): ' + recent.join(' · ') : ''}
Regeln: Welt, Spiel und Stimmung geben das Thema vor; Motiv und Vorlieben der Figuren färben, wie sie es angehen - sie ersetzen das Thema nicht. Nutzt die Spannung zwischen den Figuren einer Karte: Gegensätze, zwei, die sich necken oder heimlich anziehend finden, eine, die die andere zu etwas überredet. Auf jeder Karte kommen NUR ihre eigenen Figuren vor, keine andere wird genannt. Jede Karte: "title" (2-5 Wörter), "teaser" (ein verführerischer Satz, den eine der Figuren zu Til sagt, mit Namen davor), "cast" (genau die Namen ihrer Besetzung), "scene" (3 Sätze Szenenbeschreibung für das Rollenspiel, Til mit „du" ansprechen). Genau ${n} Karte${n === 1 ? '' : 'n'}, in dieser Reihenfolge.
${pitchWildBlock(open)}
Antworte NUR als JSON: {"cards": [{"title": "...", "teaser": "...", "cast": ["..."], "scene": "..."}]}`; };
  const names = pool.map(x => x.v.name);
  const batch = Date.now().toString(36);
  const known = new Set((old ? old.cards : []).map(c => String(c.title || '').toLowerCase().trim()));
  // 5.36: bis zu zwei Versuche; was schiefgeht, steht im Protokoll und auf dem Bildschirm (vorher kamen still die alten Karten)
  // 5.50: Jede Karte wird geprüft - falsche Besetzung oder dasselbe Thema wie eine andere zählt nicht; nur diese wird noch einmal erbeten
  let why = '';
  for (let v = 1; v <= 2 && plan.some(s => !s.card); v++) {
    const open = plan.filter(s => !s.card); let raw = '';
    try { raw = await callProvider(provider, sysFor(open), [{ role: 'user', content: 'Gib das JSON zurück.' }], v === 1 ? 1.1 : 0.9, taskBudget('draft', 1200 + 900 * open.length), { task: 'draft' }); }
    catch (e) { why = e.message; logEvent('msg', { role: 'system', text: `🃏 Karten: Versuch ${v} fehlgeschlagen - ${why}` }); continue; }
    const got = pitchCards(raw), weg = []; let neu = 0;
    got.forEach((c, i) => {
      const cast = (Array.isArray(c.cast) ? c.cast : [c.cast]).filter(Boolean).map(n => matchSpeakerName(String(n), names)).filter(Boolean), title = String(c.title || ''), scene = String(c.scene || '');
      const slot = (open[i] && !open[i].card && cast.some(n => open[i].names.includes(n)) && open[i]) || open.find(s => !s.card && cast.some(n => s.names.includes(n)));
      const nein = !scene || !cast.length ? 'unvollständig' : known.has(title.toLowerCase().trim()) ? 'gibt es schon' : !slot ? 'falsche Besetzung (' + cast.join(', ') + ')'
        : v === 1 && cast.some(n => !slot.names.includes(n)) ? 'fremde Figur dabei' : v === 1 && plan.map(s => s.card).filter(Boolean).concat(old ? old.cards.slice(0, 6) : []).some(o => pitchSame(o.scene, scene) > 0.5) ? 'zu ähnlich wie eine andere' : '';
      if (nein) { weg.push(`„${title}": ${nein}`); return; }
      const card = { key: batch + '_' + plan.indexOf(slot), batch, made: Date.now(), isNew: true, title, teaser: String(c.teaser || ''), scene, cast: cast.filter((n, k) => slot.names.includes(n) && cast.indexOf(n) === k) };
      if (Array.isArray(c.voice)) card.voice = pvClean(c.voice, card);
      slot.card = card; known.add(title.toLowerCase().trim()); neu++;
    });
    logEvent('msg', { role: 'system', text: `🃏 Karten: Versuch ${v} - ${got.length} gelesen, ${neu} neu${neu ? ': ' + open.filter(s => s.card).map(s => `${s.card.title} (${s.card.cast.join(', ')})`).join(' · ') : ''}${weg.length ? ' - aussortiert: ' + weg.join('; ') : ''}` });
    if (!neu) { why = got.length ? 'nur bekannte Karten oder unbekannte Figuren' : 'die Antwort der KI war nicht lesbar'; if (!got.length) logEvent('msg', { role: 'system', text: '🃏 Antwort begann mit: ' + String(raw).slice(0, 160).replace(/\s+/g, ' ') + ' … endete mit: ' + String(raw).slice(-120).replace(/\s+/g, ' ') }); }
  }
  const fresh = plan.map(s => s.card).filter(Boolean);
  if (fresh.length && fresh.length < count) showToast(`${fresh.length} von ${count} Karten sind gelungen - die übrigen waren zu ähnlich oder unvollständig`);
  if (fresh.length) safeSet('companion_pitchThemes', JSON.stringify(pitchUsed().concat(plan.filter(s => s.card).flatMap(s => [s.mix.world, s.mix.game, s.mix.twist, s.mix.mood])).slice(-120)));
  if (!fresh.length) { showToast('Keine neuen Karten: ' + why + ' - bitte noch einmal versuchen', true); return null; }
  Object.keys(seen).forEach(k => seen[k] *= 0.85);   // langsam vergessen
  fresh.forEach(c => c.cast.forEach(n => seen[n] = (seen[n] || 0) + 1)); safeSet('companion_pitchCast', JSON.stringify(seen));
  const now = pitchesToday();   // frisch lesen: inzwischen können Karten gespielt oder Bilder vermerkt worden sein
  const rest = now ? now.cards.map(c => Object.assign(c, { isNew: false })) : [];
  const P = { day: dayKeyLocal(), set: 'deck', cards: fresh.concat(rest), refreshes: (now ? now.refreshes || 0 : 0) + 1 };
  pitchSave(P);
  return P;   // die Bilder holt renderPitches nach und nach
}
const pitchBusy = new Set();
let pitchChain = Promise.resolve();
function pitchImage(P, i, force) { pitchChain = pitchChain.then(() => pitchImageNow(P, i, force)).catch(quietErr); return pitchChain; }
async function pitchImageNow(P, i, force) {
  const card = P.cards[i]; if (!card) return;
  const id = card.key;
  if (pitchBusy.has(id)) return;
  pitchBusy.add(id);
  const wait = document.getElementById('ptWait_' + id);
  if (wait) wait.textContent = 'Bild entsteht …';
  try {
    const cast = card.cast.map(n => figureByName(n)).filter(Boolean).map(f => characterFromVersion(f));
    const { dataUrl } = await makeSceneImage(card.scene, cast);
    const cur = pitchesToday();
    if (!cur || !cur.cards.some(c => c.key === id)) return;   // inzwischen entfernt
    await dbPut(STORE_IMAGES, 'pitch_' + id, await (await fetch(dataUrl)).blob());
    const el = document.getElementById('ptImg_' + id); if (el) { el.dataset.scene = '1'; el.src = dataUrl; }
    const w2 = document.getElementById('ptWait_' + id); if (w2) w2.textContent = '';
  } catch (e) {
    logEvent('msg', { role: 'system', text: `Karte „${card.title}": Bild fehlgeschlagen - ${e.message}` });
    if (wait) wait.textContent = 'Kein Bild bekommen - unten „↻ Bild" versuchen';
  } finally {
    pitchBusy.delete(id);
    const cur = pitchesToday(); const k = cur ? cur.cards.findIndex(c => c.key === id) : -1;
    if (k >= 0 && !cur.cards[k].imgTried) { cur.cards[k].imgTried = true; safeSet('companion_pitches', JSON.stringify(cur)); }
  }
}
function pitchWhen(c) {
  const d = new Date(c.made || Date.now()), today = dayKeyLocal(), dk = new Date(d.getTime() - 5 * 3600000).toISOString().slice(0, 10);
  if (dk === today) return 'heute';
  const y = new Date(Date.now() - 29 * 3600000).toISOString().slice(0, 10);
  if (dk === y) return 'gestern';
  return d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
}
function renderPitches(P) {
  els.ptList.innerHTML = '';
  let lastBatch = null;
  P.cards.forEach((c, i) => {
    const card = document.createElement('div'); card.className = 'pt-card'; card.dataset.key = c.key;
    const firstOld = !c.isNew && (i === 0 || P.cards[i - 1].isNew);
    card.innerHTML = `<img id="ptImg_${c.key}" alt="" loading="lazy" decoding="async"><div class="pt-info">
      <div style="font-size:12px; letter-spacing:0.12em; text-transform:uppercase; color:var(--gold);">${c.isNew ? '✨ Neu · ' : ''}${i + 1} von ${P.cards.length} · ${pitchWhen(c)} · ${esc(c.cast.map(n => n.split(' ')[0]).join(', '))}</div>
      <h2 style="margin:6px 0; font-size:32px; font-weight:600;">${esc(c.title)}</h2>
      <p style="margin:0 0 8px; font-family:var(--font-display); font-style:italic; font-size:19px; line-height:1.4;">${esc(c.teaser)}</p>
      <p style="margin:0; font-size:14px; line-height:1.5; color:var(--text-dim);">${esc(c.scene)}</p>
      <div class="btn-row" style="margin-top:14px;"><button type="button" class="btn-primary" data-i="${i}">${c.played ? 'Nochmal spielen' : 'Diese Karte spielen'}</button></div>
      ${i === P.cards.length - 1 ? `<p class="hint" style="margin-top:10px;">Das ist die älteste Karte im Stapel (es bleiben die letzten ${PITCH_MAX}). Oben „＋1" oder „🎲 3 neue" für frische Karten.</p>` : ''}</div>`;
    if (firstOld && i > 0) card.insertAdjacentHTML('afterbegin', '<div style="position:absolute; z-index:6; left:0; right:0; top:calc(env(safe-area-inset-top, 0px) + 150px); text-align:center;"><span class="chip" style="background:rgba(11,7,9,0.7); height:28px; font-size:12px;">⤓ Ältere Karten</span></div>');
    els.ptList.appendChild(card);
    card.insertAdjacentHTML('afterbegin', `<div class="pt-wait" id="ptWait_${c.key}"></div>`);
    const img = card.querySelector('img');
    // Bis das Szenenbild da ist: das Porträt der ersten Figur statt Schwarz
    const f0 = figureByName(c.cast[0]); if (f0) hiResUrl(latestVersion(f0)).then(u => { if (u && !img.dataset.scene) img.src = u; });
    dbGet(STORE_IMAGES, 'pitch_' + c.key).then(b => {
      if (b) { img.dataset.scene = '1'; const u = URL.createObjectURL(b); img.addEventListener('load', () => { if (img.src === u) URL.revokeObjectURL(u); }); img.src = u; }   // 5.40: wieder freigeben
      else if (!c.imgTried && (c.isNew || i < 3)) pitchImage(P, i);   // nur für frische Karten automatisch - ältere auf Tipp (↻ Bild)
      else { const w = document.getElementById('ptWait_' + c.key); if (w) w.textContent = ''; }
    }).catch(quietErr);
    card.querySelector('button[data-i]').onclick = () => {
      const cur = pitchesToday(); const k = cur ? cur.cards.findIndex(x => x.key === c.key) : -1;
      if (k >= 0) { cur.cards[k].played = (cur.cards[k].played || 0) + 1; safeSet('companion_pitches', JSON.stringify(cur)); }
      playPitch(c);
    };
    const redo = document.createElement('button'); redo.type = 'button'; redo.className = 'btn-secondary'; redo.textContent = '↻ Bild';
    redo.style.cssText = 'width:auto; flex:0 0 auto; padding:12px 16px;';
    redo.onclick = () => pitchImage(P, i, true);
    card.querySelector('.btn-row').appendChild(redo);
    const del = document.createElement('button'); del.type = 'button'; del.className = 'btn-secondary'; del.textContent = '🗑'; del.title = 'Karte entfernen'; del.setAttribute('aria-label', del.title);
    del.style.cssText = 'width:auto; flex:0 0 auto; padding:12px 14px;';
    del.onclick = () => {
      if (!confirm(`„${c.title}" aus dem Stapel entfernen?`)) return;
      const cur = pitchesToday(); if (!cur) return;
      cur.cards = cur.cards.filter(x => x.key !== c.key); dbDelete(STORE_IMAGES, 'pitch_' + c.key).catch(quietErr);
      safeSet('companion_pitches', JSON.stringify(cur));
      const y = els.ptList.scrollTop; renderPitches(cur); els.ptList.scrollTop = Math.min(y, els.ptList.scrollHeight);
    };
    card.querySelector('.btn-row').appendChild(del);
  });
}
function playPitch(c) {
  const meFig = archiveMeFigure();
  switchMode('live');
  characters = [meFig ? characterFromVersion(meFig) : null, ...c.cast.map(n => figureByName(n)).filter(Boolean).map(f => characterFromVersion(f))].filter(Boolean);
  saveCharacters();
  safeSet('companion_sceneDesc', c.scene);
  safeSet('companion_narratorEnabled', 'false');
  renderLivePanel();
  els.pitchView.style.display = 'none';
  addMsg('system', '🃏 ' + c.title);
  els.liveStartBtn.click();
}

// ======================= MOND-FARBSPIEL =======================
const PAD_COLORS = { club: '#c0183c', bar: '#c8892a', park: '#3d7fb8', lake: '#1f9e9a', fire: '#e0661e', rain: '#4a5f8a', shower: '#3fb7c9', city: '#8a4fc0', room: '#9b3048' };
setInterval(() => {
  const glow = document.getElementById('padGlow');
  if (!glow || !els.padOverlay || els.padOverlay.style.display === 'none') return;
  const key = (typeof amb !== 'undefined' && amb.key) || 'room';
  const col = PAD_COLORS[key] || PAD_COLORS.room;
  glow.style.background = `radial-gradient(ellipse at 50% 85%, ${col} 0%, transparent 70%)`;
  const st = device1 && device1.getState ? device1.getState() : null;
  const bpm = st && st.texture !== 'stop' && st.bpm > 0 ? st.bpm : 0;
  glow.style.animationDuration = bpm ? Math.max(0.3, 60 / bpm) + 's' : '6s';
  glow.style.opacity = String(bpm ? Math.min(0.55, 0.18 + bpm / 450) : 0.15);
}, 1500);

// ======================= APP-HÜLLE =======================
function setTab(which) {
  els.tabBar.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.dataset.tab === which));
}
function figureVersionByName(name) {
  const f = figureArchive.find(x => (latestVersion(x) || {}).name === name);
  return f ? latestVersion(f) : null;
}
function avaHtml(name, image) {
  const letter = String(name || '?').trim().charAt(0).toUpperCase() || '?';
  return image ? `<img src="${esc(image)}" alt="">` : esc(letter);
}
function castForHome() {
  if (currentMode === 'live') return characters.filter(c => !c.isUser && !c.isNarrator);
  try { const raw = JSON.parse(localStorage.getItem(castKey('live')) || 'null'); if (Array.isArray(raw)) return raw.filter(c => !c.isUser && !c.isNarrator); } catch (e) { quietErr(e); }
  return characters.filter(c => !c.isUser && !c.isNarrator);
}
function gameTileDefs() {
  const r = gameRecords();
  const ch = Object.entries(r).filter(([k]) => k.startsWith('challenge_')).sort((a, b) => b[1].ms - a[1].ms)[0];
  const duel = Object.entries(r.duelWins || {}).sort((a, b) => b[1] - a[1])[0];
  const tour = Object.entries(r.tourWins || {}).sort((a, b) => b[1] - a[1])[0];
  const disc = Object.values(discStore()).filter(e => e.n).length;
  return [
    ['challenge', 'Durchhalten', ch ? `Rekord ${fmtTime(ch[1].ms)}` : 'Wie lange hältst du durch?'],
    ['duel', 'Duell', duel ? `${duel[0].split(' ')[0]} führt (${duel[1]})` : 'Zwei Figuren, du entscheidest'],
    ['tournament', 'Turnier', tour ? `Titel: ${tour[0].split(' ')[0]}` : 'Alle gegen alle'],
    ['adventure', 'Abenteuer', 'Du wählst, wie es weitergeht'],
    ['discover', 'Entdecken', disc ? `${disc} Themen gemessen` : 'Was dir gefällt (Puls)'],
    ['', 'Freies Gespräch', 'Ohne Spiel, einfach los'],
  ];
}
const TILE_ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-7 1 1 2 2 3-3z"/></svg>';
function renderTiles(host, defs) {
  host.innerHTML = '';
  defs.forEach(([type, title, sub]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'home-tile';
    b.innerHTML = `${TILE_ICON}<b>${esc(title)}</b><span>${esc(sub)}</span>`;
    b.onclick = () => pickGame(type);
    host.appendChild(b);
  });
}
function renderHome() {
  const now = new Date();
  const h = now.getHours();
  const greet = h < 5 ? 'Gute Nacht' : h < 11 ? 'Guten Morgen' : h < 17 ? 'Hallo' : 'Guten Abend';
  const me = characters.find(c => c.isUser) || (archiveMeFigure() ? latestVersion(archiveMeFigure()) : null);
  els.homeWhen.textContent = now.toLocaleDateString('de-DE', { weekday: 'long' }) + ' · ' + now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  els.homeHello.textContent = `${greet}${me ? ', ' + me.name.split(' ')[0] : ''}.`;
  els.homeHr.style.display = hr.connected && hr.bpm ? '' : 'none';
  els.homeHr.textContent = '❤ ' + (hr.bpm || '');
  els.homeCast.innerHTML = '';
  castForHome().forEach(c => {
    const v = figureVersionByName(c.name);
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'home-ava';
    b.innerHTML = `<div class="ava-ring"><div class="ava-in">${avaHtml(c.name, (v && v.image) || c.image)}</div></div><span>${esc(c.name.split(' ')[0])}</span>`;
    b.onclick = () => { const f = figureArchive.find(x => (latestVersion(x) || {}).name === c.name); if (f) showFigureCard(f); };
    els.homeCast.appendChild(b);
  });
  const add = document.createElement('button');
  add.type = 'button'; add.className = 'home-ava';
  add.innerHTML = '<div class="ava-ring" style="border-style:dashed; border-color:var(--line);"><div class="ava-in" style="background:none; color:var(--text-dim);">+</div></div><span style="color:var(--text-dim);">Figur</span>';
  add.onclick = showFigures;
  els.homeCast.appendChild(add);
  const scene = (localStorage.getItem('companion_sceneDesc') || '').trim();
  const firstSentence = scene.split(/(?<=[.!?])\s/)[0] || '';
  const place = (() => { try { const k = detectAmbienceIn([scene]); return k ? AMBIENCES[k].label : ''; } catch (e) { return ''; } })();
  els.homeSceneTitle.textContent = place || (scene ? 'Deine Szene' : 'Freie Szene');
  els.homeSceneText.textContent = scene ? (firstSentence.length > 160 ? firstSentence.slice(0, 157) + '…' : firstSentence) : 'Noch keine Szene beschrieben - die Figuren wählen selbst einen Ort.';
  els.homeMusic.textContent = musicEnabled() ? '♪ ' + (MUSIC_STYLES[musicStyleSetting()] ? MUSIC_STYLES[musicStyleSetting()].label : 'automatisch') : '';
  renderTiles(els.homeTiles, gameTileDefs().slice(0, 2));
  try { renderRecapCard(); } catch (e) { quietErr(e); }
  try { const c = wellCfg(); const m = Math.round(usageToday() / 60); els.homeWhen.textContent += ` · heute ${m}${c.limit ? '/' + c.limit : ''} min`; } catch (e) { quietErr(e); }
  let S = null; try { const all = hrLogLoad().sessions; S = all[all.length - 1]; } catch (e) { quietErr(e); }
  els.homeLastLabel.style.display = S ? '' : 'none';
  els.homeLast.textContent = S ? `${new Date(S.start).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' })} · ${Math.round((S.rows[S.rows.length - 1][0] - S.rows[0][0]) / 60)} min · Puls bis ${Math.max(...S.rows.map(r => r[1]))} · ${(S.events || []).filter(e => e.type === 'edge').length} Kanten${(S.events || []).some(e => e.type === 'came') ? ' · 💦' : ''}` : '';
}
function showHome() {
  showOnly('home');
  els.topbarWhere.textContent = '';
  renderHome();
}
// Bühne im Live-Bereich: wer gerade spricht, groß
let stageTimer = null;
function updateStage(role) {
  if (!els.liveStage) return;
  const isNarr = role === 'narrator' || role === 'Erzähler';
  const v = isNarr ? null : figureVersionByName(role);
  els.stageAva.innerHTML = isNarr ? '<span style="font-size:40px;">❧</span>' : avaHtml(role, v && v.image);
  els.stageName.textContent = isNarr ? 'Erzähler' : String(role || '').split(' ')[0];
  els.liveStage.classList.add('talking');
  clearTimeout(stageTimer);
  try { renderTopCast(isNarr ? null : role); } catch (e) { quietErr(e); }
  stageTimer = setTimeout(() => { els.liveStage.classList.remove('talking'); try { renderTopCast(null); } catch (e) { quietErr(e); } }, 6000);
}
// 4.68: Besetzung als kleine Bilder oben in der Leiste; wer spricht, leuchtet golden
function renderTopCast(speaker) {
  const box = document.getElementById('topCast');
  if (!box) return;
  const cast = characters.filter(c => !c.isUser && !c.isNarrator);
  document.body.classList.toggle('has-topcast', cast.length > 0);
  const first = n => String(n || '').split(' ')[0];
  const shown = cast.slice(0, window.innerWidth < 400 ? 3 : 5);
  box.innerHTML = shown.map(c => {
    const pic = characterImage(c.name);
    const on = speaker && first(speaker) === first(c.name) ? ' on' : '';
    return `<span class="tc-ava${on}" title="${esc(c.name)}" style="--fc:${figColor(c.name)}">${pic ? `<img src="${esc(pic)}" alt="">` : esc(first(c.name).charAt(0).toUpperCase())}</span>`;
  }).join('') + (cast.length > shown.length ? `<span class="tc-more">+${cast.length - shown.length}</span>` : '');
}
// Figurenkarte (Detail)
function showFigureCard(figure) {
  const v = latestVersion(figure);
  if (!v) return;
  const s = figureStats(figure);
  const r = gameRecords();
  const inCast = characters.some(c => c.figureId === figure.id);
  const bal = [];
  if ((r.duelWins || {})[v.name]) bal.push(`${r.duelWins[v.name]}× Duell gewonnen`);
  if ((r.tourWins || {})[v.name]) bal.push(`${r.tourWins[v.name]}× Turniersiegerin`);
  if ((r.betWins || {})[v.name]) bal.push(`${r.betWins[v.name]}× Wette gewonnen`);
  if ((r.sdWins || {})[v.name]) bal.push(`${r.sdWins[v.name]}× beim Speed-Dating gewählt`);
  els.figCard.innerHTML = `<div class="fc-hero">${avaHtml(v.name, v.image)}
    <button type="button" id="fcBack" class="btn-secondary" aria-label="Zurück" style="position:absolute; left:14px; top:calc(env(safe-area-inset-top, 0px) + 14px); width:44px; height:44px; padding:0; background:rgba(20,14,17,0.65);">‹</button>
    ${s.pref != null ? `<span class="fig-badge" style="top:calc(env(safe-area-inset-top, 0px) + 22px); font-size:13px; height:30px;">❤ ${s.pref >= 0 ? '+' : ''}${s.pref.toFixed(1)} Puls-Wert</span>` : ''}</div>
    <div class="fc-body">
      <h1>${esc(v.name)}</h1>
      <div style="font-size:13px; color:var(--text-dim); margin-top:4px;">${esc(figureGist(v))}</div>
      <div style="display:flex; flex-direction:column; gap:7px; margin-top:14px;">${statRow('Dominant', s.dom, 'var(--accent)')}${statRow('Zärtlich', s.soft, '#b98fd6')}${s.pref != null ? statRow('Puls-Wert', 40 + s.pref * 6, 'var(--gold)') : ''}</div>
      ${v.signature ? `<div style="margin-top:14px; padding:12px; border-radius:14px; background:var(--bg); border:1px solid var(--line);"><div style="font-size:11px; letter-spacing:0.12em; text-transform:uppercase; color:var(--gold);">Markenzeichen</div><div style="font-size:14px; line-height:1.45; margin-top:4px;">${esc(v.signature)}</div></div>` : ''}
      ${bal.length ? `<div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:14px;">${bal.map(b => `<span class="chip" style="height:30px; font-size:12px;">${esc(b)}</span>`).join('')}</div>` : ''}
      ${!v.isUser && comesBadge(figure) ? `<div style="margin-top:12px; padding:10px 12px; border-radius:14px; background:var(--bg); border:1px solid var(--gold); font-size:14px;">💦 ${esc(comesBadge(figure))}</div>` : ''}
      <div id="fcDiary"></div>
      <div id="fcVersions"></div>
      <div id="fcSounds"></div>
      <div id="fcGallery"></div>
    </div>
    <div class="fc-actions">
      <button type="button" class="btn-secondary" id="fcPlay" aria-label="Stimme anhören" style="flex:0 0 52px; padding:0;">▶</button>
      <button type="button" class="btn-secondary" id="fcEdit" style="flex:1;">Bearbeiten</button>
      ${v.isUser ? '' : '<button type="button" class="btn-secondary" id="fcMore" aria-label="Mehr" style="flex:0 0 52px; padding:0;">⋯</button>'}
      ${v.isUser || v.isNarrator ? '' : '<button type="button" class="btn-secondary" id="fcChat" aria-label="Direkt ins Gespräch" title="Direkt ins Gespräch" style="flex:0 0 52px; padding:0; font-size:20px;">💬</button>'}
      ${v.isUser || v.isNarrator ? '' : `<button type="button" class="btn-primary" id="fcCast" style="flex:1.3;" ${inCast ? 'disabled' : ''}>${inCast ? 'In der Szene ✓' : 'In die Szene'}</button>`}
    </div>`;
  els.figCard.style.display = 'block';
  els.figCard.scrollTop = 0;
  upgradeImg(els.figCard.querySelector('.fc-hero img'), v);
  document.getElementById('fcBack').onclick = () => { els.figCard.style.display = 'none'; };
  { const b = document.getElementById('fcChat'); if (b) b.onclick = () => chatWithFigure(figure); }
  renderGallery(document.getElementById('fcGallery'), figure);
  const more = document.getElementById('fcMore');
  if (more) more.onclick = () => {
    const m = document.createElement('div');
    m.className = 'more-sheet open';
    m.style.cssText = 'position:fixed; right:16px; bottom:calc(env(safe-area-inset-bottom, 0px) + 90px); z-index:2060;';
    m.innerHTML = '<button type="button" class="btn-secondary" id="fmUp">⟳ Auf aktuellen Stand bringen</button>' + (v.isNarrator ? '' : '<button type="button" class="btn-secondary" id="fmPort">📸 Portfolio erstellen (3 Bilder)</button>');
    document.body.appendChild(m);
    const close = () => m.remove();
    setTimeout(() => document.addEventListener('click', function h(e) { if (!m.contains(e.target)) { close(); document.removeEventListener('click', h); } }), 0);
    m.querySelector('#fmUp').onclick = async (e) => { const b = e.currentTarget; b.disabled = true; b.textContent = 'Prüfe …'; try { const r = await upgradeFigure(figure); b.textContent = r && r.changed.length ? '✓ Ergänzt: ' + r.changed.join(', ') : '✓ War schon aktuell'; if (r && r.changed.length) setTimeout(() => { close(); showFigureCard(figure); }, 1200); } catch (x) { b.textContent = 'Fehler: ' + x.message; } };
    const pb = m.querySelector('#fmPort');
    if (pb) pb.onclick = async (e) => { const b = e.currentTarget; b.disabled = true; await makePortfolio(figure, b); renderGallery(document.getElementById('fcGallery'), figure); };
  };
  if (!v.isUser) renderFigureSounds(document.getElementById('fcSounds'), v);
  renderDiary(document.getElementById('fcDiary'), figure);
  renderVersions(document.getElementById('fcVersions'), figure);
  document.getElementById('fcPlay').onclick = (e) => introduceFigure(v, figure.id, e.currentTarget);
  document.getElementById('fcEdit').onclick = () => { els.figCard.style.display = 'none'; openFigureEditor(figure, true); };
  const cb = document.getElementById('fcCast');
  if (cb && !inCast) cb.onclick = () => { addFigureToCast(figure.id); saveCharacters(); cb.textContent = 'In der Szene ✓'; cb.disabled = true; try { renderFigureList(); } catch (e) { quietErr(e); } };
}

function showFigures() {
  showOnly('figures');
  els.topbarWhere.textContent = ' · Figuren';
  renderFigureList();
  renderCharacters();
}


function switchMode(mode) {
  const previous = currentMode;
  currentMode = mode;
  activateCast(mode === 'story' ? 'story' : 'live');
  // Die Besetzung kann sich in der Figurenseite geändert haben (Bild, Name) -
  // beim Öffnen der Geschichte wird die Liste deshalb neu gezeichnet.
  if (mode === 'story') renderStoryCast();

  try { localStorage.setItem('companion_mode', mode); } catch (e) { quietErr(e); }
  showOnly(mode === 'story' ? 'story' : 'live');
  if (mode === 'live') renderLivePanel();
  if (mode === 'live' && els.liveSetupChip && !history.length) { els.liveSetup.style.display = ''; els.liveSetupChip.style.display = 'none'; }

  els.topbarWhere.textContent = ' · ' + (MODE_LABELS[modeKey()] || '');
  if (els.drawer.classList.contains('open')) refreshDrawer();

  // A story that is still playing has no business continuing under a different
  // mode, and the auto-loop belongs to the conversational modes only.
  if (mode === 'story') {
    autoPlaying = false;
    setAutoStatus(false);
    if (typeof callActive !== 'undefined' && callActive) endCall();
  }
  else stopStory();

  // Switching between chat and ensemble mid-scene would mix two incompatible
  // reply formats in one history, so the thread starts fresh.
  if (previous !== mode && mode === 'live' && !history.length) {
    addMsg('system', 'Besetzung: ' + characters.map(c => c.name).join(', ') + '.');
  }
}
// ---------- Navigation drawer ----------
const MODE_LABELS = { live: 'Live', story: 'Geschichte' };

function modeKey() {
  return currentMode;
}

function setDrawer(open) {
  els.drawer.classList.toggle('open', open);
  els.drawerScrim.classList.toggle('open', open);
  if (open) refreshDrawer();
}

function refreshDrawer() {
  const key = modeKey();
  document.querySelectorAll('.drawer-item[data-mode]').forEach(item => {
    item.classList.toggle('active', item.dataset.mode === key);
  });
  refreshNavStories();
}

// The saved stories are listed here as well as in the story panel. It is the
// same data, but this is where you look when you want to pick up something from
// before rather than manage the list.
async function refreshNavStories() {
  try {
    const saved = await dbAll(STORE_STORIES);
    const keys = await dbKeys(STORE_STORIES);
    els.navStories.innerHTML = '';
    if (!saved.length) {
      const empty = document.createElement('div');
      empty.style.cssText = 'padding:8px 18px; font-size:12.5px; color:var(--text-dim);';
      empty.textContent = 'Noch keine aufbewahrt.';
      els.navStories.appendChild(empty);
      try { const shelf = document.getElementById('storyShelf'); if (shelf) shelf.innerHTML = '<p class="hint" style="margin:0;">Noch keine aufbewahrt - erzeugte Geschichten mit „Diese sichern" hier ablegen.</p>'; } catch (e) { quietErr(e); }
      return;
    }
    // Regal im Geschichtenmodus: alle aufbewahrten, neueste zuerst - antippen lädt, ▶ lädt und spielt
    try { const shelf = document.getElementById('storyShelf'); if (shelf) { shelf.innerHTML = '';
      saved.map((entry, i) => ({ entry, key: keys[i] })).reverse().forEach(({ entry, key }) => {
        const row = document.createElement('div'); row.style.cssText = 'display:flex; align-items:center; gap:8px; padding:8px 0; border-bottom:1px solid rgba(255,255,255,0.08);';
        const date = entry.saved ? new Date(entry.saved).toLocaleDateString('de-DE') : '';
        row.innerHTML = `<button type="button" class="ss-open" style="flex:1; min-width:0; text-align:left; background:none; border:none; color:var(--text); padding:0; cursor:pointer;"><div class="ss-n" style="font-size:15px; font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;"></div><div class="hint" style="margin:2px 0 0; text-align:left;">${(entry.chunks || []).length} Abschnitte${date ? ' · ' + date : ''}</div></button><button type="button" class="btn-primary ss-play" style="width:auto; padding:8px 14px;">▶</button>`;
        row.querySelector('.ss-n').textContent = entry.name || 'Geschichte';
        const load = () => { els.savedStorySelect.value = key; els.loadStoryBtn.click(); };
        row.querySelector('.ss-open').onclick = () => { load(); showToast('Geschichte geladen - unten auf „Abspielen"'); };
        row.querySelector('.ss-play').onclick = async () => { els.playStoryBtn.disabled = true; els.savedStorySelect.value = key; try { await els.loadStoryBtn.onclick(); if (!els.playStoryBtn.disabled) els.playStoryBtn.click(); } catch (e) { quietErr(e); } };   // 5.40: erst laden, dann abspielen - sonst lief manchmal die vorige
        shelf.appendChild(row);
      }); } } catch (e) { quietErr(e); }
    saved.slice(-8).reverse().forEach((entry, i) => {
      const key = keys[keys.length - 1 - i];
      const item = document.createElement('button');
      item.className = 'drawer-item';
      const date = entry.saved ? new Date(entry.saved).toLocaleDateString('de-DE') : '';
      item.innerHTML = `<span class="glyph">📄</span><span><span class="storyName"></span><span class="sub">${entry.chunks.length} Abschnitte${date ? ' · ' + date : ''}</span></span>`;
      item.querySelector('.storyName').textContent = entry.name;
      item.onclick = async () => {
        setDrawer(false);
        switchMode('story');
        els.savedStorySelect.value = key;
        els.loadStoryBtn.click();
      };
      els.navStories.appendChild(item);
    });
  } catch (err) {
    els.navStories.innerHTML = '';
  }
}

els.menuBtn.onclick = () => setDrawer(true);
els.drawerScrim.onclick = () => setDrawer(false);

document.querySelectorAll('.drawer-item[data-mode]').forEach(item => {
  item.onclick = () => {
    switchMode(item.dataset.mode);
    setDrawer(false);
  };
});

// ---------- Ein Ort für „neu anfangen" ----------
// Vorher setzten neues Gespräch, Spielstart/-ende und die Vollbild-Spiele
// jeweils andere Teile zurück, und Reste der letzten Sitzung liefen mit
// (Nachglühen, Spiel-Uhr, Kanten, ein spät fertiges Foto). Jetzt geht alles
// durch resetSession.
let convId = 0;
function resetSession(reason) {
  try { if (privOn()) privEnd(); } catch (e) { quietErr(e); }   // 5.41: private Runde zuerst abschließen
  // vor dem Leeren: was noch nicht im Gedächtnis ist, jetzt merken
  memFlush();
  convId++;
  try { if (game.running) endGame(reason || 'neu'); } catch (e) { quietErr(e); }
  try { interruptPlayback(); } catch (e) { quietErr(e); }
  history = [];
  sceneStep = 0;
  readyGate = 'off';
  try { updateReadyButton(); } catch (e) { quietErr(e); }
  resetArousal();
  try { setAmbience(null); setMusic(null); } catch (e) { quietErr(e); }
  motionWish.active = false; motionWish.rampStart = 0;
  sceneImageMemory.prompt = ''; sceneImageMemory.framings = []; sceneImageMemory.state = ''; sceneImageMemory.seed = 1 + Math.floor(Math.random() * SEED_MAX);
  // Puls-Labor: jede Sitzung ist eine eigene Messreihe
  try { if (hrLog.session) { hrLogSave(); hrLog.session = null; } } catch (e) { quietErr(e); }
  [device1, device2].forEach(d => { try { d.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); } });
}
els.navNewChat.onclick = () => {
  if (history.length && !confirm('Den bisherigen Verlauf verwerfen und neu beginnen?')) return;
  try { writeDiaries(history.slice()); } catch (e) { quietErr(e); }
  resetSession('neu');
  els.transcript.innerHTML = '';
  addMsg('system', 'Neues Gespräch.');
  setDrawer(false);
};

// Both open the setup panel; the figures entry additionally unfolds its own
// section, because hunting for it inside a long settings page is the kind of
// small friction that makes a feature go unused.
function openSetup() {
  setDrawer(false);
  showSettings();
}
els.setupBtn.onclick = () => openSetup();
els.navSetup.onclick = () => openSetup();
// ---------- Live panel ----------
// Everything needed to start talking, and nothing else: who is here, roughly
// where, and whether someone narrates. The settings moved out entirely - they
// belong to the app, not to this scene.
function narratorFigures() { return figureArchive.filter(f => latestVersion(f).isNarrator); }
function playableFigures() { return figureArchive.filter(f => !latestVersion(f).isNarrator); }

// Live und Geschichte teilen sich eine Besetzung. Beide Ansichten zeichnen
// deshalb dieselbe Liste, und eine Änderung in der einen erscheint sofort in
// der anderen.
function refreshCastViews() {
  if (activeCastMode === 'story') renderStoryCast();
  else renderLivePanel();
}

function renderLiveCast() { renderCastList(els.liveCast, true); }

function renderCastList(container, editable) {
  container.innerHTML = '';
  characters.forEach((c, index) => {
    const row = document.createElement('div');
    row.className = 'figure-row';

    const thumb = document.createElement(c.image ? 'img' : 'div');
    thumb.className = 'thumb';
    if (c.image) thumb.src = c.image;
    else thumb.textContent = (c.name || '?').trim().charAt(0).toUpperCase() || '?';
    row.appendChild(thumb);

    const meta = document.createElement('div');
    meta.className = 'meta';
    const who = document.createElement('div');
    who.className = 'who';
    who.textContent = c.name + (c.isUser ? '  (das bin ich)' : '');
    const gist = document.createElement('div');
    gist.className = 'gist';
    gist.textContent = figureGist(c);
    meta.appendChild(who);
    meta.appendChild(gist);
    row.appendChild(meta);

    const play = document.createElement('button');
    play.className = 'act';
    play.textContent = '▶';
    play.title = 'Kurz vorstellen';
    play.onclick = () => introduceFigure(c, c.figureId, play);
    row.appendChild(play);

    if (editable) {
      const remove = document.createElement('button');
      remove.className = 'act';
      remove.textContent = '✕';
      // Auch die eigene Figur lässt sich herausnehmen. Ohne Ich-Figur schreibt das
      // Modell schlicht keine Zeilen für mich - das ist erlaubt, nicht kaputt.
      remove.title = 'Aus der Besetzung nehmen';
      remove.onclick = () => {
        characters.splice(index, 1);
        saveCharacters();
        refreshCastViews();
      };
      row.appendChild(remove);
    }

    container.appendChild(row);
  });
  if (!characters.length) {
    const empty = document.createElement('p');
    empty.className = 'hint';
    empty.textContent = 'Noch niemand in der Besetzung.';
    container.appendChild(empty);
  }
}

function renderLiveAddOptions() { fillAddOptions(els.liveAddFigure); }

function fillAddOptions(select) {
  select.innerHTML = '';
  const available = playableFigures().filter(f => !characters.some(c => c.figureId === f.id));
  if (!available.length) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = '(alle Figuren sind schon dabei)';
    select.appendChild(opt);
    return;
  }
  available.forEach(f => {
    const opt = document.createElement('option');
    opt.value = f.id;
    opt.textContent = latestVersion(f).name + (latestVersion(f).isUser ? ' (Ich' + (characters.some(c => c.isUser) ? ' - tauscht mit dem jetzigen Ich)' : ')') : '');
    select.appendChild(opt);
  });
}

// Will die Geschichte eine Figur dabeihaben, die nicht in der Besetzung ist (ihre Zeilen fliegen raus),
// bietet die App ab der zweiten solchen Zeile an, sie dazuzuholen - statt sie stumm immer wieder zu löschen.
const absentSeen = {};
// Findet eine Figur, deren Name (ohne Leerzeichen) mit höchstens 2 Tippfehlern in den Worten steckt
function fuzzyFigureIn(text, pool) {
  const norm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z ]/g, ' ');
  const words = norm(text).split(/\s+/).filter(Boolean);
  const lev = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; };
  let best = null, bestD = 9;
  pool.forEach(x => {
    const full = norm(x.v.name).replace(/\s+/g, ''), first = norm(x.v.name).split(/\s+/)[0];
    for (let i = 0; i < words.length; i++) for (let k = 1; k <= 4 && i + k <= words.length; k++) {
      const chunk = words.slice(i, i + k).join('');
      [[full, 2], [first, first.length >= 6 ? 1 : 0]].forEach(([target, max]) => {
        if (target.length < 5 || Math.abs(chunk.length - target.length) > max) return;
        const d = lev(chunk, target); if (d <= max && d < bestD) { bestD = d; best = x.f; }
      });
    }
  });
  return best;
}
// Hat Til diese Figur in seinen letzten beiden Sätzen genannt - und nicht weggeschickt?
function absentWanted(name) {
  try {
    const norm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const first = norm(name.split(' ')[0]); if (first.length < 3) return false;
    const recent = history.filter(m => m.role === 'user').slice(-2).map(m => norm(m.content)).join(' ');
    if (!new RegExp('(^|[^a-z])' + first + '($|[^a-z])').test(recent)) return false;
    return !new RegExp('(ohne|nicht|kein\\w*|weg|raus|gibt es nicht)[^.!?]{0,20}' + first + '|' + first + '[^.!?]{0,25}(gibt es nicht|soll gehen|raus|weg)').test(recent);
  } catch (e) { return false; }
}
function offerAbsentFigure(name) {
  const n = (absentSeen[name] = (absentSeen[name] || 0) + 1);
  if (n !== 2 && n !== 6) return;   // einmal anbieten, später höchstens noch einmal erinnern
  const f = figureArchive.find(x => (latestVersion(x) || {}).name === name); if (!f) return;
  if (characters.some(c => c.figureId === f.id)) return;
  if (!els.toastHost) return;
  const node = document.createElement('div'); node.className = 'toast shown'; node.style.cssText = 'display:flex; gap:10px; align-items:center; pointer-events:auto;';
  const t = document.createElement('span'); t.textContent = `${name.split(' ')[0]} will mitspielen, ist aber nicht in der Besetzung.`; t.style.flex = '1';
  const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-primary'; b.style.cssText = 'width:auto; padding:5px 11px; font-size:13px; flex:0 0 auto;'; b.textContent = 'Dazuholen';
  b.onclick = (e) => { e.stopPropagation(); addFigureToCast(f.id); logEvent('msg', { role: 'system', text: 'Besetzung: ' + name + ' dazugeholt.' }); showToast(name.split(' ')[0] + ' ist jetzt dabei'); node.remove(); };
  node.append(t, b); node.onclick = () => node.remove();
  els.toastHost.appendChild(node); setTimeout(() => node.remove(), 15000);
}
// ---------- 🎼 Dirigent: mischt die Besetzung während der Sitzung ----------
// Holt passende Figuren dazu, schickt andere hinaus - nach Tils Wünschen und dem Verlauf. Ausdrückliche Wünsche
// („hol Fenja dazu", „ohne Emma", „allein mit Zita") gelten sofort; sonst entscheidet er im Hintergrund nach einer
// Antwort, und die Änderung gilt ab der nächsten. Neue Figuren sprechen mit ihrer eigenen Stimme.
const conductor = { lastChangeN: -99, pending: null, exits: [], note: '', noteN: -1, busy: false, newbies: [], gone: [], conv: -1 };
function aiCast() { return characters.filter(c => !c.isUser && !c.isNarrator); }
function replyCount() { return (typeof history !== 'undefined' ? history : []).filter(m => m.role === 'assistant').length; }
function conductorPool() { const inIds = new Set(characters.map(c => c.figureId)); return surprisePool().filter(x => !inIds.has(x.f.id)); }
function conductorEnter(f, why, how) {
  const v = latestVersion(f); addFigureToCast(f.id); try { ensureVoiceReady(f.id); } catch (e) { quietErr(e); }
  // 4.23: bis sie wirklich gesprochen hat, wird ihr Auftritt bei jeder Antwort wiederholt (höchstens 3-mal)
  conductor.newbies = (conductor.newbies || []).filter(x => x.name !== v.name).concat([{ name: v.name, startN: replyCount(), tries: 0 }]);
  conductor.note += `\nAUFTRITT: ${v.name} kommt JETZT dazu${why ? ' (' + why + ')' : ''} - sie tritt in dieser Antwort auf, in ihrer Art, mit ihrer eigenen Stimme; die anderen reagieren darauf (überrascht, erfreut, eifersüchtig - je nach Charakter und Beziehung).`
    // 5.18: Niemand taucht einfach auf - der Auftritt muss für Til erkennbar sein (Til fand ein plötzliches „Til! Wo bleibst du?" ohne Einführung verwirrend)
    + ` WIE SIE HEREINKOMMT, muss man hören oder lesen - ${how ? 'so: ' + how : 'passend zu Ort und Lage, z. B. es klingelt an der Tür, ein Schlüssel im Schloss, sie kommt aus der Küche oder dem Bad, eine der anderen hat sie angerufen oder hereingeholt'}. Läuft gerade ein Telefonat (jemand ist nur am Telefon), dann ruft sie an, Tils oder ihr Handy klingelt, oder sie steht bei Til vor der Tür - und es wird ausgesprochen. Ihr erster Satz nennt erkennbar, wer sie ist (z. B. „Ich bin's, ${v.name.split(' ')[0]} …"). Eine Figur darf sie auch selbst dazuholen („Warte, ich ruf ${v.name.split(' ')[0]} an").`;
  conductor.lastChangeN = replyCount(); logEvent('msg', { role: 'system', text: `🎼 Dirigent: ${v.name} kommt dazu${why ? ' - ' + why : ''}` }); showToast(`🎼 ${v.name.split(' ')[0]} kommt dazu`);
}
function conductorExit(c, why) {
  if (conductor.exits.includes(c.figureId)) return;
  conductor.exits.push(c.figureId);
  conductor.note += `\nABGANG: ${c.name} verabschiedet sich in dieser Antwort und geht${why ? ' (' + why + ')' : ''} - ein letzter Satz, eine Geste in ihrer Art; danach ist sie nicht mehr da.`;
  conductor.lastChangeN = replyCount(); logEvent('msg', { role: 'system', text: `🎼 Dirigent: ${c.name} geht${why ? ' - ' + why : ''}` }); showToast(`🎼 ${c.name.split(' ')[0]} verabschiedet sich`);
}
// vor jeder Antwort: Abgänge der letzten Antwort vollziehen, ausdrückliche Wünsche, sonst vorbereitete Entscheidung
function conductorBefore(userText) {
  try { cpBefore(userText); } catch (e) { quietErr(e); }
  if (conductor.conv !== convId) { conductor.conv = convId; conductor.gone = []; conductor.newbies = []; }
  if (conductor.exits.length) {
    const gone = conductor.exits.slice(); conductor.exits = [];
    characters.filter(c => gone.includes(c.figureId)).forEach(c => { if (!conductor.gone.includes(c.name)) conductor.gone.push(c.name); });
    characters = characters.filter(c => !gone.includes(c.figureId)); saveCharacters(); refreshCastViews();
  }
  conductor.note = conductor.__keep || ''; conductor.__keep = '';
  // 4.23: Wer zurückkam, ist nicht mehr „gegangen"; wer neu ist und noch nichts gesagt hat, wird erneut aufgerufen
  try {
    conductor.gone = conductor.gone.filter(n => !characters.some(c => c.name === n));
    const spoke = (name, fromN) => { const first = name.split(' ')[0].toLowerCase(); return history.filter(m => m.role === 'assistant').slice(fromN).some(m => String(m.content || '').split('\n').some(l => { const k = l.replace(/^[\s*_]+/, '').toLowerCase(); return k.startsWith(first) && k.indexOf(':') > 0 && k.indexOf(':') <= first.length + 30; })); };
    conductor.newbies = (conductor.newbies || []).filter(x => characters.some(c => c.name === x.name) && !spoke(x.name, x.startN) && x.tries < 3);
    conductor.newbies.forEach(x => { x.tries++; conductor.note += `\nNEU DABEI: ${x.name} ist gerade dazugekommen und hat noch NICHTS gesagt - sie spricht in dieser Antwort unbedingt (eigene Zeile mit ihrem Namen), stellt sich in ihrer Art vor, und die anderen begrüßen sie. Ihr Hereinkommen wird hörbar gemacht (Klingel, Tür, Anruf, aus einem anderen Raum) - sie taucht nicht einfach unvermittelt auf.`; });
  } catch (e) { quietErr(e); }
  if (hostActive()) { return hostBefore(userText).catch(quietErr); }   // im Salon mischt die Gastgeberin, nicht der Dirigent
  const t = String(userText || '').toLowerCase(); const pool = surprisePool();
  const firstOf = x => x.v.name.split(' ')[0].toLowerCase(), esc = w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // ausdrücklich: auch ohne eingeschalteten Dirigenten
  let acted = false;
  pool.forEach(x => {
    const n = esc(firstOf(x)); if (n.length < 3) return;
    const inCast = characters.some(c => c.figureId === x.f.id);
    if (!inCast && new RegExp(`(hol\\w* (?:(?:mal|doch|noch|bitte|jetzt|auch|die|uns) )*${n}|ruf\\w* (?:(?:mal|doch|noch|bitte|jetzt|auch) )*${n}|${n} (soll|darf|kann) (dazu|mitmachen|kommen|rein)|lass ${n} (dazu|rein|mitmachen)|mit ${n} (dazu|zusammen)|(^|[\\s,.!?])${n} (rein|herein|dazu|her)\\b)`).test(t)) { conductorEnter(x.f, 'auf deinen Wunsch'); acted = true; }
    else if (inCast && new RegExp(`(${n} (soll|kann|darf) (?:(?:jetzt|bitte|mal|wieder) )*(gehen|raus|verschwinden)|schick\\w* (?:(?:mal|doch|bitte|jetzt) )*${n} (weg|raus)|ohne ${n}\\b)`).test(t)) { const c = characters.find(c => c.figureId === x.f.id); if (c) { conductorExit(c, 'auf deinen Wunsch'); acted = true; } }
  });
  // 4.02: „Hol noch jemand dazu" ohne Namen. Vorher sagte der Dirigent „Besetzung bleibt", die Figur rief selbst jemanden
  // an, und dessen Zeilen wurden als „abwesend" verworfen. Jetzt in zwei Schritten wie unter Bekannten: Die Figur fragt
  // zurück (lieber jemand Ruhiges oder Härteres?) und schlägt dabei Leute vor, die sie kennt (Beziehungen, Lagerfeuer).
  // Deine Antwort darauf holt die passende Figur dazu.
  const inv = conductor.invite;
  if (!acted && inv && Date.now() - inv.at < 240000) {
    const inIds2 = new Set(characters.map(c => c.figureId));
    const named = inv.cands.concat(pool.filter(x => !inIds2.has(x.f.id))).find(x => firstOf(x).length >= 3 && new RegExp(`(^|[^\\p{L}])${esc(firstOf(x))}($|[^\\p{L}])`, 'u').test(t));
    let pick = named;
    const hardW = /(^|[^\p{L}])(hart|härter\w*|harte\w*|streng\w*|dominant\w*|fordernd\w*|gemein\w*|heftig\w*|grob\w*)($|[^\p{L}])/u.test(t);
    const crazyW = /(^|[^\p{L}])(verrückt\w*|crazy|chaot\w*|durchgeknallt\w*|abgefahren\w*|irre\w*|wild\w*|schräg\w*|ausgeflippt\w*|unberechenbar\w*)($|[^\p{L}])/u.test(t);
    if (!pick && crazyW) pick = inv.cands.slice().sort((p, q) => p.crazy - q.crazy).pop();
    if (!pick && !hardW && !crazyW && /(^|[^\p{L}])(ruhig\w*|sanft\w*|zärtlich\w*|zart\w*|liebevoll\w*|weich\w*|langsam\w*|soft)($|[^\p{L}])/u.test(t)) pick = inv.cands.slice().sort((p, q) => p.soft - q.soft).pop();
    if (!pick && hardW) pick = inv.cands.slice().sort((p, q) => p.dom - q.dom).pop();
    if (!pick && /(egal|du entscheid|such du|überrasch|irgendwer|irgendwen|beide|die erste|den ersten)/.test(t)) pick = inv.cands[0];
    if (pick) { conductor.invite = null; conductorEnter(pick.f, 'du hast sie dir ausgesucht'); acted = true; }
    else if (++inv.turns >= 2) conductor.invite = null;   // nicht ewig nachhaken
  }
  if (!acted && /(noch )?(jemand|jemanden|wen|eine|einen|eine andere|einen anderen|noch eine|noch einen)\b[^.?!]{0,30}\b(dazu|rein|herein|hinzu|mit ?rein|mitmachen|ins gespräch|in das gespräch|einladen|anrufen)|(hol|bring|ruf|lad)\w*\b[^.?!]{0,25}\b(jemand|jemanden|wen|noch eine|noch einen|eine freundin|einen freund)|noch jemand anders|jemand anderes? (dazu|rein)/.test(t)) {
    const inIds = new Set(characters.map(c => c.figureId));
    const free = pool.filter(x => !inIds.has(x.f.id));
    if (free.length) {
      const relOf = x => { for (const c of aiCast()) { try { const r = relGet(c, { name: x.v.name, figureId: x.f.id }); if (r) return c.name.split(' ')[0] + ': ' + relText(r); } catch (e) { quietErr(e); } } return ''; };
      const scored = free.map(x => { let st = {}; try { st = figureStats(x.f) || {}; } catch (e) { quietErr(e); } const txt = (figureGist(x.v) + ' ' + (x.v.persona || '') + ' ' + (x.v.core || '')).toLowerCase(); const crazy = (txt.match(/verrückt|chaot|durchgeknallt|exzentr|unberechenbar|verspielt|wild|schräg|abgedreht|überdreht|impulsiv|frech|spontan/g) || []).length; return { f: x.f, v: x.v, rel: relOf(x), dom: +st.dom || 50, soft: +st.soft || 50, crazy }; });
      const known = scored.filter(x => x.rel).sort(() => Math.random() - 0.5);
      const rest = scored.filter(x => !x.rel).sort(() => Math.random() - 0.5);
      // je eine eher ruhige und eine eher harte Wahl, bekannte Figuren zuerst
      const list = known.concat(rest);
      const soft = list.slice().sort((p, q) => (q.soft - q.dom) - (p.soft - p.dom))[0];
      const hard = list.filter(x => x !== soft).sort((p, q) => (q.dom - q.soft) - (p.dom - p.soft))[0];
      const crazy = list.filter(x => x !== soft && x !== hard).sort((p, q) => q.crazy - p.crazy)[0];
      const cands = [soft, hard, crazy].filter(Boolean);
      conductor.invite = { at: Date.now(), turns: 0, cands };
      const line = x => `${x.v.name} (${figureGist(x.v).slice(0, 90)}${x.rel ? '; ' + x.rel.slice(0, 80) : '; kennt ihr nur flüchtig'})`;
      conductor.note += `\nTIL MÖCHTE NOCH JEMANDEN DABEIHABEN: Holt noch NIEMANDEN dazu und lasst niemanden auftreten oder anrufen. Fragt Til erst wie unter Freunden zurück, worauf er Lust hat - lieber jemand Ruhiges, Zärtliches, jemand Härteres, Strengeres oder jemand Verrücktes, Unberechenbares - und schlagt dabei Leute vor, die ihr kennt, mit einem Satz, warum sie passen würden (necken, schwärmen, lästern erlaubt). Eher ruhig: ${line(soft)}.${hard ? ` Eher hart: ${line(hard)}.` : ''}${crazy ? ` Eher verrückt: ${line(crazy)}.` : ''} Seine Antwort holt die Person dann dazu.`;
      logEvent('msg', { role: 'system', text: '🎼 Einladung: Figuren fragen zurück und schlagen vor - ' + cands.map(x => x.v.name + (x.rel ? ' (kennt man)' : '')).join(', ') });
      acted = true;
    }
  }
  // 4.28: Unscharf, wenn die Spracherkennung den Namen zerlegt hat („El na Vance" statt „Elena Vance")
  if (!acted && /(hol|ruf|dazu|mit rein|rein|herein|einlad|mitmachen|dabei sein)/.test(t)) {
    const f = fuzzyFigureIn(t, pool.filter(x => !characters.some(c => c.figureId === x.f.id)));
    if (f) { conductorEnter(f, 'auf deinen Wunsch'); logEvent('msg', { role: 'system', text: `🎼 Name unscharf erkannt: „${latestVersion(f).name}"` }); acted = true; }
  }
  const alone = t.match(/allein (?:mit|zu zweit mit) ([a-zäöüß]+)/);
  if (alone) { const x = pool.find(y => firstOf(y) === alone[1]); if (x) { if (!characters.some(c => c.figureId === x.f.id)) conductorEnter(x.f, 'du willst mit ihr allein sein'); aiCast().filter(c => c.figureId !== x.f.id).forEach(c => conductorExit(c, 'du willst mit ' + x.v.name.split(' ')[0] + ' allein sein')); acted = true; } }
  if (acted) { conductor.pending = null; return; }
  if (!conductorOn() || !conductor.pending) return;
  const d = conductor.pending; conductor.pending = null;
  if (d.remove) { const c = characters.find(c => c.figureId === d.remove); if (c && aiCast().length > 1) conductorExit(c, d.why); }
  if (d.add) { const f = figureArchive.find(f => f.id === d.add); if (f && !characters.some(c => c.figureId === f.id) && aiCast().length - conductor.exits.length < conductorMax()) conductorEnter(f, d.why, d.how); }
}
function conductorBlock() { return conductor.note ? '\n\nBESETZUNG ÄNDERT SICH (nur für diese Antwort):' + conductor.note : ''; }
// nach einer Antwort im Hintergrund überlegen, ob jemand dazukommen oder gehen sollte
async function conductorAfterReply() {
  if (!conductorOn() || conductor.busy || currentMode !== 'live') return;
  if (conductor.invite && Date.now() - conductor.invite.at < 240000) return;   // 4.02: Til sucht gerade selbst aus
  const n = replyCount(); if (n < 3 || n - conductor.lastChangeN < 4) return;
  conductor.busy = true;
  try {
    const cast = aiCast(), pool = conductorPool().slice(0, 30), max = conductorMax();
    if (!pool.length && cast.length <= 1) return;
    const recentUser = history.filter(m => m.role === 'user').slice(-4).map(m => String(m.content || '').slice(0, 300)).join(' | ');
    const recentScene = history.filter(m => m.role === 'assistant').slice(-2).map(m => String(m.content || '').slice(0, 600)).join('\n');
    const rel = (c, v) => { const r = relGet(c, { name: v.name, figureId: (figureByName(v.name) || {}).id }); return r ? `${c.name.split(' ')[0]}: ${relText(r)}` : ''; };
    const sys = `Du bist der unsichtbare Dirigent eines erotischen Rollenspiels zwischen Erwachsenen. Du mischst die Besetzung: Wer passt jetzt in die Szene, wer sollte gehen? Ziel: Til bekommt, was er sich gerade wünscht oder braucht - auch, was er nur andeutet - und die Szene bleibt lebendig und überraschend. Nicht ständig wechseln: nur, wenn es die Szene wirklich bereichert (Kontrast, Beziehung, Wunsch, neue Energie), sonst "keine".
Gerade dabei (${cast.length}, höchstens ${max} gleichzeitig): ${cast.map(c => c.name + ' - ' + figureGist(c) + (c.core ? ' | ' + ((c.core.match(/Motiv:[^\n|]*/) || [''])[0]).slice(0, 100) : '')).join('; ')}
Könnten dazukommen: ${pool.map(x => x.v.name + ' - ' + figureGist(x.v) + ((x.v.core || '').match(/Motiv:[^\n|]*/) ? ' | ' + x.v.core.match(/Motiv:[^\n|]*/)[0].slice(0, 90) : '') + (cast.map(c => rel(c, x.v)).filter(Boolean).join(', ') ? ' | Beziehung: ' + cast.map(c => rel(c, x.v)).filter(Boolean).join(', ') : '')).join('; ')}
Tils letzte Worte: ${recentUser || '(nichts)'}
Zuletzt in der Szene: ${recentScene.slice(0, 1000)}
Wichtig für "warum": Schreib ehrlich, woher der Anlass kommt - aus Tils eigenen Worten ODER aus der Handlung bzw. dem Wunsch einer Figur (z. B. „Vanessa will ihre Freundin dabeihaben"). Gib Andeutungen der Figuren nicht als Tils Wunsch aus.
Bei "dazu": In "auftritt" ein kurzer Satz, WIE sie erkennbar in die Szene kommt - passend zu Ort und Lage (es klingelt, Schlüssel im Schloss, kommt aus der Küche, ruft an, eine Figur holt sie dazu). Ist gerade jemand nur am Telefon, eher Anruf oder Klingeln an Tils Tür.
Antworte NUR als JSON: {"aktion": "keine" | "dazu" | "raus" | "tausch", "dazu": "Name oder leer", "raus": "Name oder leer", "warum": "ein kurzer Satz", "auftritt": "wie sie hereinkommt oder leer"}`;
    const j = parseJsonLoose(await callProvider(localStorage.getItem('companion_llmProvider') || 'venice', sys, [{ role: 'user', content: 'Gib das JSON zurück.' }], 0.7, Math.max(300, taskBudget('draft', 300)), { task: 'draft' }));
    if (!j || !j.aktion || j.aktion === 'keine') { logEvent('msg', { role: 'system', text: '🎼 Dirigent: Besetzung bleibt' + (j && j.warum ? ' - ' + j.warum : '') }); return; }
    const addX = j.dazu ? pool.find(x => x.v.name === matchSpeakerName(j.dazu, pool.map(y => y.v.name))) : null;
    const remC = j.raus ? cast.find(c => c.name === matchSpeakerName(j.raus, cast.map(y => y.name))) : null;
    const d = { add: /dazu|tausch/.test(j.aktion) && addX ? addX.f.id : null, remove: /raus|tausch/.test(j.aktion) && remC ? remC.figureId : null, why: String(j.warum || '').slice(0, 140), how: String(j.auftritt || '').slice(0, 160) };
    if (d.add && !d.remove && cast.length >= max) { const weakest = cast[0]; d.remove = weakest.figureId; }
    if (d.add || d.remove) { conductor.pending = d; logEvent('msg', { role: 'system', text: `🎼 Dirigent plant: ${d.add ? latestVersion(addX.f).name + ' dazu' : ''}${d.add && d.remove ? ', ' : ''}${d.remove ? (characters.find(c => c.figureId === d.remove) || {}).name + ' raus' : ''} - ${d.why}` }); }
  } catch (e) {
    // 4.87: „abgebrochen“ heißt nur: Til hat weitergesprochen, die Überlegung war damit überholt - kein Fehler
    if (e && e.aborted) whyLog('Dirigent: Überlegung verworfen, weil Til weitergesprochen hat (kein Fehler) - nach der nächsten Antwort überlegt er neu');
    else logEvent('msg', { role: 'system', text: '🎼 Dirigent: ' + e.message });
  }
  finally { conductor.busy = false; }
}
function addFigureToCast(figureId) {
  const figure = getFigure(figureId);
  if (!figure) return;
  // Die Figur bringt ihr Ich-Merkmal selbst mit.
  const copy = characterFromVersion(figure, latestVersion(figure).v);
  if (!copy) return;
  // 3.94: Es gibt im Gespräch genau ein „Ich". Kommt eine andere Ich-Figur dazu, tauscht sie mit der bisherigen -
  // vorher blieb die alte als normale Figur stehen (die KI hätte dann „Til" gespielt) und es wirkte, als ginge nichts.
  if (copy.isUser) {
    const old = characters.filter(c => c.isUser);
    if (old.length) { characters = characters.filter(c => !c.isUser); try { showToast(`${copy.name} ist jetzt „Ich" im Gespräch - statt ${old.map(c => c.name).join(', ')}`); } catch (e) { quietErr(e); } }
  }
  characters.push(copy);
  if (copy.isUser) keepSingleUser(copy.figureId);
  saveCharacters();
  refreshCastViews();
}

// Im Modus "neu entwerfen" wird die Besetzung beim Erzeugen ersetzt -
// Hinzufügen und Entfernen hätten dann keine Wirkung und wären irreführend.
// Die Liste bleibt trotzdem sichtbar: nach dem Entwurf stehen dort die neuen
// Figuren.
function renderStoryCast() {
  if (!els.storyCast) return;
  const neu = els.storyCastMode.value === 'neu';
  renderCastList(els.storyCast, !neu);
  els.storyAddRow.style.display = neu ? 'none' : 'flex';
  if (!neu) fillAddOptions(els.storyAddFigure);
  renderNarratorSelect(els.storyNarrator, 'Kein Erzähler - nur Dialog');
}

function renderLiveNarrator() { renderNarratorSelect(els.liveNarrator, 'Kein Erzähler - wie ein Telefonat'); }

function renderNarratorSelect(sel, offText) {
  if (!sel) return;
  sel.innerHTML = '';
  const off = document.createElement('option');
  off.value = '';
  off.textContent = offText;
  sel.appendChild(off);

  narratorFigures().forEach(f => {
    const opt = document.createElement('option');
    opt.value = f.id;
    opt.textContent = latestVersion(f).name;
    sel.appendChild(opt);
  });

  const active = localStorage.getItem('companion_narratorEnabled') === 'true'
    ? (localStorage.getItem('companion_narratorFigure') || '')
    : '';
  sel.value = narratorFigures().some(f => f.id === active) ? active : '';
}

function renderLivePanel() {
  els.liveScene.value = localStorage.getItem('companion_sceneDesc') || '';
  els.liveDeviceAware.checked = (localStorage.getItem('companion_deviceAware') ?? 'true') === 'true';
  els.liveReadyCheck.checked = readyCheckEnabled();
  els.liveReadyCheck.disabled = !els.liveDeviceAware.checked;
  els.liveVoiceMotion.checked = voiceFollowsMotion();
  els.liveFillers.checked = fillersEnabled();
  els.livePace.value = pace('live');
  renderLiveCast();
  renderLiveAddOptions();
  renderLiveNarrator();
}

els.liveAddBtn.onclick = () => addFigureToCast(els.liveAddFigure.value);
els.rememberBtn.onclick = () => rememberConversation();
els.sceneImageBtn.onclick = () => generateSceneImage();
els.photoBtn.onclick = () => { els.photoInput.value = ''; els.photoInput.click(); };
els.photoInput.onchange = () => {
  const file = els.photoInput.files && els.photoInput.files[0];
  if (file) sendPhoto(file);
};
// Hier und nicht bei den übrigen Einstellungen: VIDEO_DEFAULT_MODEL steht
// weiter hinten im Skript und wäre dort beim Start noch nicht benutzbar.
els.videoModel.value = localStorage.getItem('companion_videoModel') || VIDEO_DEFAULT_MODEL;
els.videoModel.oninput = () => safeSet('companion_videoModel', els.videoModel.value.trim());
els.videoModelSelect.onchange = () => {
  if (!els.videoModelSelect.value) return;
  els.videoModel.value = els.videoModelSelect.value;
  safeSet('companion_videoModel', els.videoModel.value);
};
els.loadVideoModelsBtn.onclick = () => loadVideoModels(false);
els.sharedProfile.value = globalProfile();

els.sharedProfile.oninput = () => setSharedProfile(els.sharedProfile.value, null);
els.storyAddBtn.onclick = () => addFigureToCast(els.storyAddFigure.value);

els.storyNarrator.onchange = () => {
  const id = els.storyNarrator.value;
  safeSet('companion_narratorFigure', id);
  safeSet('companion_narratorEnabled', id ? 'true' : 'false');
};

els.liveNarrator.onchange = () => {
  const id = els.liveNarrator.value;
  safeSet('companion_narratorFigure', id);
  safeSet('companion_narratorEnabled', id ? 'true' : 'false');
};

els.liveScene.oninput = () => { safeSet('companion_sceneDesc', els.liveScene.value.trim()); };

els.livePace.onchange = () => safeSet('companion_pace_live', els.livePace.value);
els.storyPace.value = pace('story');
els.storyImages.checked = localStorage.getItem('companion_storyImages') === 'true';
els.storyPlay.value = localStorage.getItem('companion_storyPlay') || 'figur';
els.storyPlay.onchange = () => safeSet('companion_storyPlay', els.storyPlay.value);
els.storyImages.onchange = () => safeSet('companion_storyImages', els.storyImages.checked ? 'true' : 'false');
els.storyPace.onchange = () => safeSet('companion_pace_story', els.storyPace.value);

els.liveDeviceAware.onchange = () => {
  safeSet('companion_deviceAware', els.liveDeviceAware.checked ? 'true' : 'false');
  els.liveReadyCheck.disabled = !els.liveDeviceAware.checked;
};
els.liveReadyCheck.onchange = () => safeSet('companion_readyCheck', els.liveReadyCheck.checked ? 'true' : 'false');
els.smoothMotion.checked = smoothMotionEnabled();
els.smoothMotion.onchange = () => safeSet('companion_smoothMotion', els.smoothMotion.checked ? 'true' : 'false');
els.elevenModel.value = elevenModelChoice();
els.elevenModel.onchange = () => {
  safeSet('companion_elevenModel', els.elevenModel.value);
  brokenModels.clear(); // neue Wahl, neuer Versuch
  fillerUrls.clear();
  if (fillersEnabled()) prewarmFillers();
};
{ const as = document.getElementById('accentStrength'); if (as) { as.value = accentStrength(); as.onchange = () => safeSet('companion_accentStrength', as.value); } }
els.liveVoiceMotion.onchange = () => safeSet('companion_voiceMotion', els.liveVoiceMotion.checked ? 'true' : 'false');
let fillerPreviewAudio = null;
function playFillerPreview(url) {
  if (fillerPreviewAudio) { try { fillerPreviewAudio.pause(); } catch (e) { quietErr(e); } }
  fillerPreviewAudio = new Audio(url);
  fillerPreviewAudio.play().catch(quietErr);
}
function renderFillerPreview() {
  const box = els.fillerPreviewList;
  box.innerHTML = '';
  const note = t => { const p = document.createElement('p'); p.className = 'hint'; p.textContent = t; box.appendChild(p); };
  if ((localStorage.getItem('companion_ttsSource') || 'browser') !== 'elevenlabs') { note('Nur mit ElevenLabs als Sprachausgabe.'); return; }
  const who = aiCharacters().filter(c => !c.isNarrator);
  if (!who.length) { note('Keine Figur in der Besetzung.'); return; }
  who.forEach(c => {
    const fv = fillerVoice(c.name);
    const h = document.createElement('div');
    h.style.cssText = 'font-weight:600; margin:10px 0 4px;';
    h.textContent = c.name + (fv ? '' : ' - keine ElevenLabs-Stimme gewählt');
    box.appendChild(h);
    if (!fv) return;
    Object.keys(FILLER_SETS).forEach(set => {
      const g = document.createElement('div');
      g.style.cssText = 'font-size:12.5px; color:var(--muted, #888); margin:6px 0 2px;';
      g.textContent = FILLER_LABELS[set];
      box.appendChild(g);
      FILLER_SETS[set].forEach(t => {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex; align-items:center; gap:6px; margin:2px 0;';
        const play = document.createElement('button');
        play.type = 'button'; play.className = 'btn-secondary'; play.textContent = '▶';
        play.style.cssText = 'width:auto; padding:2px 10px;';
        const redo = document.createElement('button');
        redo.type = 'button'; redo.className = 'btn-secondary'; redo.textContent = '↻';
        redo.style.cssText = 'width:auto; padding:2px 10px;';
        const label = document.createElement('span');
        label.style.cssText = 'font-size:12.5px; flex:1;';
        label.textContent = fillerSpoken(t, fv.modelId);
        play.onclick = async () => {
          play.disabled = true;
          try {
            const url = await fillerUrl(fv.voiceId, fv.modelId, t, true);
            if (url) playFillerPreview(url); else label.textContent += '  (Fehler)';
          } finally { play.disabled = false; }
        };
        redo.onclick = async () => {
          redo.disabled = true;
          try {
            const k = fillerCacheKey(fv.voiceId, fv.modelId, t);
            const old = fillerUrls.get(k);
            if (old) { URL.revokeObjectURL(old); fillerUrls.delete(k); }
            try { await dbDelete(STORE_AUDIO, k); } catch (e) { quietErr(e); }
            const url = await fillerUrl(fv.voiceId, fv.modelId, t, true);
            if (url) playFillerPreview(url); else label.textContent += '  (Fehler)';
          } finally { redo.disabled = false; }
        };
        row.append(play, redo, label);
        box.appendChild(row);
      });
    });
  });
}
els.fillerPreview.addEventListener('toggle', () => { if (els.fillerPreview.open) renderFillerPreview(); });
// 4.60: Beide Atem-Schalter hatten dieselbe Kennung - „Atmen im Takt" ließ sich nie einschalten, und „Atmen in der Stille" ging nicht aus
els.liveBeatBreath.checked = breathEnabled();
els.liveBeatBreath.onchange = () => { safeSet('companion_beatBreath', els.liveBeatBreath.checked ? 'true' : 'false'); if (els.liveBeatBreath.checked) prewarmFillers(); };
els.liveVibrate.checked = localStorage.getItem('companion_vibrate') === 'true';
els.liveVibrate.onchange = () => {
  safeSet('companion_vibrate', els.liveVibrate.checked ? 'true' : 'false');
  if (els.liveVibrate.checked && typeof navigator.vibrate !== 'function') addMsg('system', 'Dieses Gerät oder dieser Browser kann nicht vibrieren.');
};
els.liveFillers.onchange = () => {
  safeSet('companion_fillers', els.liveFillers.checked ? 'true' : 'false');
  if (els.liveFillers.checked) prewarmFillers();
};

els.liveStartBtn.onclick = () => {
  safeSet('companion_sceneDesc', els.liveScene.value.trim());
  saveCharacters();
  // Folded away once things are under way: from here on the conversation
  // should have the screen to itself.
  els.liveSetup.open = false;
  els.liveSetup.style.display = 'none';
  els.liveSetupChip.style.display = '';
  prewarmFillers();
  try { updateAmbience(); } catch (e) { quietErr(e); }
  try { startMicSense(); } catch (e) { quietErr(e); }
  if (!history.length) addMsg('system', 'Besetzung: ' + characters.map(c => c.name).join(', ') + '.');
  if (els.gameSelect.value) { startGame(els.gameSelect.value); return; }
  els.textInput.focus();
};
els.gameSelect.value = localStorage.getItem('companion_game') || '';
els.gameSelect.onchange = () => { safeSet('companion_game', els.gameSelect.value); updateGameOptions(); };
[els.gameDuration, els.gameDifficulty, els.gameRounds, els.gameTurn, els.discDyn, els.discLoc, els.discTempo, els.discFetish, els.discFig, els.discVoice, els.discAdaptive, els.discConfirm, els.discBlock, els.discReps].forEach(el => { el.onchange = updateGameOptions; });
updateGameOptions();

els.navFigures.onclick = () => { setDrawer(false); showFigures(); };
els.navStats.onclick = () => { setDrawer(false); openDashboard(); };
els.navSounds.onclick = () => { setDrawer(false); openSoundLib(); };
document.getElementById('libBack').onclick = () => { libStop(); els.soundLib.style.display = 'none'; };
els.libSearch.oninput = renderLib;
els.libSort.onchange = renderLib;
els.navChangelog.onclick = () => { setDrawer(false); showChangelog(); };
els.navVersionLine.textContent = 'Version ' + APP_VERSION;

// ---- generating the text ----
// Geschichte: Die Bewegung soll der Handlung folgen, nicht dem, wer spricht.
// In einer gespeicherten Geschichte standen alle Marker in den gesprochenen
// Zeilen und keiner beim Erzähler - Élodies zärtliche Sätze bremsten das Gerät,
// während der Erzähler gerade Katjas härteste Stöße beschrieb.
function fixStoryCues(chunks) {
  let moved = 0, trimmed = 0;
  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i];
    if (c.role !== 'narrator' || (c.cues && c.cues.length) || !NARRATION_MOVES.test(c.text || '')) continue;
    for (let j = i + 1; j <= Math.min(chunks.length - 1, i + 2); j++) {
      const d = chunks[j];
      if (d.role === 'narrator') break;
      if (d.cues && d.cues.length && !NARRATION_MOVES.test(d.text || '')) {
        c.cues = [Object.assign({}, d.cues[0], { at: 0 })];
        d.cues = d.cues.slice(1);
        moved++;
        break;
      }
    }
  }
  trimmed = trimLeadingMoves(chunks);
  return { moved, trimmed };
}
// "zu X in 1s" vor jedem Pendeln unterbricht den Rhythmus - weglassen,
// wenn das Ziel ohnehin im neuen Bereich liegt. Gilt für Geschichte und Gespräch.
function trimLeadingMoves(list) {
  let trimmed = 0;
  list.forEach(c => (c.cues || []).forEach(q => {
    const steps = q.cue && q.cue.kind === 'seq' ? q.cue.steps : null;
    if (steps && steps.length >= 2 && steps[0].type === 'move' && steps[1].type === 'osc'
        && steps[0].to >= Math.min(steps[1].low, steps[1].high) && steps[0].to <= Math.max(steps[1].low, steps[1].high)) {
      steps.shift(); trimmed++;
    }
  }));
  return trimmed;
}

function buildStoryPrompt(idea, wordsPerSection, sectionIndex, sectionCount, previousTail) {
  const scene = (localStorage.getItem('companion_sceneDesc') || '').trim();
  const narratorOn = localStorage.getItem('companion_narratorEnabled') === 'true';

  const ARCS = {
    langsam: {
      single: 'Die Geschichte muss in diesem einen Abschnitt vollständig verlaufen: ruhiger Einstieg, spürbare Steigerung, Höhepunkt, kurzer Ausklang.',
      start: 'Das ist der ANFANG. Führe in die Situation ein und beginne ruhig. Steigere noch nicht zu früh.',
      middle: 'Steigere spürbar weiter, aber erreiche den Höhepunkt noch nicht.',
      end: 'Das ist der SCHLUSS. Führe zum Höhepunkt und lass die Geschichte danach ruhig ausklingen.',
    },
    zuegig: {
      single: 'Die Geschichte muss in diesem einen Abschnitt vollständig verlaufen: Einstieg in wenigen Sätzen, rasche Steigerung, Höhepunkt, kurzer Ausklang.',
      start: 'Das ist der ANFANG. Führe in wenigen Sätzen ein und steigere noch in diesem Teil deutlich - kein langes Vorgeplänkel.',
      middle: 'Steigere weiter und halte die Intensität hoch; ein kurzes Zurücknehmen ist erlaubt, ein Abflachen nicht.',
      end: 'Das ist der SCHLUSS. Führe zum Höhepunkt und lass die Geschichte danach kurz ausklingen.',
    },
    direkt: {
      single: 'Setze mitten im Geschehen ein, ohne Einführung und ohne Vorgeplänkel. Von der ersten Zeile an geht es zur Sache, auf hohem Niveau mit Auf und Ab, bis zum Höhepunkt und einem kurzen Ausklang.',
      start: 'Das ist der ANFANG - aber setze mitten im Geschehen ein, ohne Einführung und ohne Vorgeplänkel. Von der ersten Zeile an geht es zur Sache.',
      middle: 'Bleib auf hohem Niveau, mit Auf und Ab, ohne abzuflachen. Erreiche den Höhepunkt noch nicht.',
      end: 'Das ist der SCHLUSS. Führe zum Höhepunkt und lass die Geschichte danach kurz ausklingen.',
    },
  };
  const a = ARCS[pace('story')];
  const arc = sectionCount === 1
    ? a.single
    : sectionIndex === 0
      ? a.start
      : sectionIndex === sectionCount - 1
        ? a.end
        : `Das ist Teil ${sectionIndex + 1} von ${sectionCount}, also die MITTE. ${a.middle}`;

  // Jede Geschichte ist ein Drehbuch mit mehreren benannten Stimmen - es gibt
  // keinen Einzelfigur-Modus mehr, der ein anderes Format bräuchte.
  const formatInstruction = ensembleFormatBlock()
    + `\n\nLass die Figuren wirklich miteinander reden - aufeinander eingehen, unterbrechen, unterschiedlich reagieren. Nicht abwechselnd Monologe.`;

  const continuation = previousTail
    ? `\n\nSo endet der bisherige Text - setze nahtlos dort an, ohne ihn zu wiederholen oder zusammenzufassen:\n"...${previousTail}"`
    : '';

  return buildCastBlock()
    + (scene ? `\n\nDie Szene:\n${scene}` : '')
    + `\n\nDu schreibst jetzt eine zusammenhängende Geschichte am Stück, nicht im Wechselgespräch. Ich höre sie mir an, während mein Gerät die beschriebene Bewegung mitmacht.

Vorgabe von mir: ${idea}

${arc}

Umfang: ungefähr ${wordsPerSection} Wörter. Das ist wichtig - deutlich kürzer oder länger passt nicht zur geplanten Dauer.${inlineMotionBlock() ? inlineMotionBlock() + '\n\nDie Marker zählen nicht zum Umfang.\n\nFÜR DIE GESCHICHTE GILT ZUSÄTZLICH: Die Bewegung folgt der HANDLUNG, nicht dem, der gerade spricht. Marker gehören in die Erzählzeilen, die beschreiben, was mit ihm geschieht. Gesprochene Zeilen bekommen nur dann einen Marker, wenn die Sprecherin im selben Moment etwas Neues tut. Eine zärtliche Zeile einer Figur macht die Bewegung nicht langsamer, wenn eine andere gerade hart und schnell ist. Setze "zu X in Ns" nur, wenn die Handlung an eine andere Stelle wechselt - nicht vor jedem Marker.' : ''}

${storyPlayBlock()}${memoryBlock()}${relationsBlock()}

${formatInstruction}${styleBlock()}

Schreib in der Gegenwart. Jede Figur bleibt bei ihrem eigenen Wesen und ihrer eigenen Sprechweise. Es treten ausschließlich die oben genannten Figuren auf - erfinde keine weiteren, auch keine Nebenfiguren, die nur einmal etwas sagen. Keine Überschriften, keine Kapitelnummern, keine Aufzählungen, keine Meta-Kommentare über die Geschichte - nur den Text selbst.${continuation}`;
}

// Ich bin nicht Zuhörer, sondern mittendrin - das galt bisher nur zwischen den
// Zeilen, und die Geschichten blieben entsprechend brav erzählt. Die Spielart
// legt fest, wie die Figuren mit mir umgehen.
// ---------- Idee würfeln ----------
// Ein bunter Vorrat an Ausgangslagen und Wendungen, damit nicht immer
// dieselbe Art Idee entsteht - das Modell wählt daraus, statt jedes Mal von
// null zu erfinden, und mischt frei.
const IDEA_SETTINGS = ['ein Fitnessstudio nach Ladenschluss', 'eine Zugfahrt im Nachtabteil', 'ein Fotoshooting, das aus dem Ruder läuft',
  'ein verregnetes Wochenende in einer Berghütte', 'eine Firmenfeier, bei der alle schon gegangen sind', 'eine Sauna in einem Wellness-Hotel',
  'ein Segelboot, das für die Nacht vor Anker liegt', 'ein Escape Room, kurz vor Zeitablauf', 'eine Kunstausstellung nach der Vernissage',
  'eine WG-Küche spät in der Nacht', 'ein Tanzkurs, bei dem die Musik weiterläuft', 'eine Autopanne auf einer einsamen Landstraße',
  'ein Poolbereich nach Mitternacht', 'ein Yoga-Retreat am letzten Abend', 'eine Kochshow, die privat weitergeht'];
const IDEA_TWISTS = ['ein Geständnis, das lange fällig war', 'eine Wette, die außer Kontrolle gerät', 'ein Rollentausch für einen Abend',
  'eine alte Anziehung, die plötzlich wieder da ist', 'ein Spiel mit Regeln, die sich unterwegs ändern', 'eine Situation, in der jemand die Führung übernimmt',
  'ein Streit, der sich in etwas anderes verwandelt', 'eine Verabredung, die als Zufall getarnt ist', 'eine Herausforderung, sich nicht zu verraten',
  'ein Geheimnis, das gerade jetzt herauskommt'];

function ideaCastLine() {
  const cast = characters.filter(c => !c.isUser && !c.isNarrator);
  if (!cast.length) return '';
  const desc = cast.map(c => describeCharacter(c)).join(' ');
  return `\n\nEs spielen diese Figuren mit, dreh die Idee um SIE - ihr Wesen, wie sie beschrieben sind:\n${desc}`;
}

function buildStoryIdeaPrompt() {
  const setting = IDEA_SETTINGS[Math.floor(Math.random() * IDEA_SETTINGS.length)];
  const twist = Math.random() < 0.7 ? IDEA_TWISTS[Math.floor(Math.random() * IDEA_TWISTS.length)] : null;
  return `Erfinde eine kurze, reizvolle Ausgangslage für eine erotische Geschichte zwischen Erwachsenen - zwei, drei Sätze, wie man sie ins Feld "Worum soll es gehen" schreiben würde: Ort, Situation, was die Spannung auslöst. Kein Titel, keine Überschrift, keine Anführungszeichen.

Ungefährer Rahmen, den du frei ausgestalten darfst: ${setting}${twist ? ', mit ' + twist : ''}.${ideaCastLine()}

Antworte NUR mit den zwei, drei Sätzen.`;
}

async function rollStoryIdea() {
  const button = els.rollStoryIdeaBtn;
  const label = button.textContent;
  button.disabled = true;
  button.textContent = 'Würfle...';
  try {
    const provider = localStorage.getItem('companion_llmProvider') || 'venice';
    const idea = (await callProvider(provider, buildStoryIdeaPrompt(),
      [{ role: 'user', content: 'Gib die Idee zurück.' }],
      1.0, taskBudget('draft', 300), { task: 'draft' }))
      .trim().replace(/^["'„“]+|["'“”]+$/g, '');
    if (idea) els.storyIdea.value = idea;
  } catch (err) {
    addMsg('system', 'Idee würfeln fehlgeschlagen: ' + err.message);
  } finally {
    button.disabled = false;
    button.textContent = label;
  }
}
els.rollStoryIdeaBtn.onclick = rollStoryIdea;

function storyPlayBlock() {
  const base = 'Ich bin mittendrin, nicht Zuschauer: Die Figuren tun es mit mir und sprechen mich direkt an - mit Fragen, kleinen Befehlen, Neckereien, Lob. Baue Spannung auf: Andeuten, Warten lassen, unerwartete Wechsel von Tempo und Stelle, bevor es weitergeht. Beschreibe konkret und sinnlich, was sie tun und was sie dabei sagen, statt es zusammenzufassen. Wer sich im Lauf der Geschichte auszieht, bleibt ausgezogen.';
  const play = {
    necken: 'Spielart NECKEND: Sie spielt mit mir. Sie reizt, hört kurz vorher auf, lässt mich zappeln und betteln, wechselt zwischen fast nichts und ganz viel, kommentiert meine Ungeduld und genießt sie. Der Höhepunkt kommt erst, wenn sie es erlaubt.',
    fordernd: 'Spielart FORDERND: Sie übernimmt die Kontrolle. Sie gibt mir klare Anweisungen, bestimmt Tempo und Stelle, sagt mir, was ich tun und lassen soll, und lässt mich spüren, dass sie entscheidet.',
    wild: 'Spielart WILD: Leidenschaftlich und direkt, ohne Zurückhaltung. Hohes Tempo, deutliche Worte, heftige Reaktionen - kurze ruhigere Momente nur, um danach noch stärker weiterzumachen.',
  }[localStorage.getItem('companion_storyPlay') || 'figur'];
  return base + (play ? '\n\n' + play : '');
}

async function generateStoryText(provider, idea, minutes) {
  const tooYoung = castAgeProblems();
  if (tooYoung.length) throw new Error(ageErrorText(tooYoung[0].c, tooYoung[0].issue).replace('wurde nicht übernommen', 'kann nicht mitspielen'));
  const sectionCount = Math.max(1, Math.ceil(minutes / STORY_SECTION_MINUTES));
  const wordsPerSection = Math.round((minutes * STORY_WORDS_PER_MINUTE) / sectionCount);
  // Deutsch braucht grob 1,6 bis 2 Token je Wort, dazu Namen, Handlungszeilen
  // und Klangmarken. Faktor 3 lässt dem Schluss eines Teils Luft; die Grenze
  // selbst kostet nichts, berechnet wird nur, was geschrieben wird.
  const maxTokens = taskBudget('chat', Math.min(12000, Math.round(wordsPerSection * 3)));

  let full = '';
  logEvent('msg', { role: 'system', text: `Geschichte: Aufbau ${pace('story')}, Spielart ${localStorage.getItem('companion_storyPlay') || 'figur'}, ${minutes} Minuten in ${sectionCount} Teilen, je rund ${wordsPerSection} Wörter, Budget ${maxTokens} Token, Modell ${taskModelName('chat') || modelFor('companion_model_' + provider) || provider}` });
  for (let i = 0; i < sectionCount; i++) {
    setStoryStatus(`Schreibe Teil ${i + 1} von ${sectionCount}...`);
    setStoryProgress((i / sectionCount) * 0.5);
    const tail = full ? full.slice(-600) : '';
    const text = await callProvider(
      provider,
      buildStoryPrompt(idea, wordsPerSection, i, sectionCount, tail),
      [{ role: 'user', content: 'Schreib diesen Teil der Geschichte.' }],
      creativeTemperature(),
      maxTokens,
      { persona: true, task: 'chat' }
    );
    full += (full ? '\n\n' : '') + text.trim();
  }
  return full;
}

// ---- generating the motion script ----
// Der Bewegungsbogen muss zum Aufbau der Geschichte passen - eine direkt
// einsetzende Geschichte mit 15 Hüben pro Minute zu beginnen, widerspräche
// dem Text.
function scriptArcText() {
  const p = pace('story');
  if (p === 'direkt') return 'Die Geschichte setzt mitten im Geschehen ein: beginne bereits im mittleren Bereich (etwa 35-60), halte das Niveau mit deutlichem Auf und Ab, erreiche eine intensive Phase mit oft kürzeren Hüben (60-160) und schließe mit einem kurzen, ruhigeren Ausklang.';
  if (p === 'zuegig') return 'Über die ganze Geschichte hinweg soll ein Bogen entstehen: nur ein kurzer ruhiger Anfang (etwa 20-35), dann zügige Steigerung (35-65), eine intensive Phase mit oft kürzeren Hüben in einem bestimmten Bereich der Strecke (60-160), dann ein kurzer Ausklang.';
  return 'Über die ganze Geschichte hinweg soll ein Bogen entstehen: ruhiger Anfang mit langen, langsamen Hüben (etwa 15-30), allmähliche Steigerung (30-60), eine intensive Phase mit oft kürzeren Hüben in einem bestimmten Bereich der Strecke (60-160), dann ein ruhiger Ausklang.';
}

function buildScriptPrompt(chunks, deviceNum, offset, total) {
  const prefix = 'd' + deviceNum;
  const desc = (localStorage.getItem(`companion_device${deviceNum}Desc`) || '').trim();
  const textures = allowedTexturesFor(prefix);
  const textureEnum = ['stop', 'hold', ...textures].join('|');
  const textureLegend = ['stop', 'hold', ...textures].map(t => TEXTURE_LABELS[t]).filter(Boolean).join('; ');

  const narratorOn = localStorage.getItem('companion_narratorEnabled') === 'true';
  const numbered = chunks.map((c, i) => narratorOn
    ? `${i + 1}. [${c.role === 'narrator' ? 'HANDLUNG' : 'GESPROCHEN'}] ${c.text}`
    : `${i + 1}. ${c.text}`).join('\n');

  const position = total > chunks.length
    ? `Diese Abschnitte sind Nummer ${offset + 1} bis ${offset + chunks.length} von insgesamt ${total} - du bist also bei etwa ${Math.round(((offset + chunks.length / 2) / total) * 100)} Prozent der Geschichte.`
    : 'Diese Abschnitte sind die vollständige Geschichte.';

  return `Du legst ein Bewegungsskript für Gerät ${deviceNum} über eine bereits geschriebene Geschichte. Für JEDEN nummerierten Abschnitt gibst du ein bis vier aufeinanderfolgende PHASEN zurück, die während dieses Abschnitts nacheinander ablaufen.

Gerät ${deviceNum}${desc ? ': ' + desc : ''}.
${position}

Eine Phase beschreibt Bewegung physikalisch:
- "weight": relativer Zeitanteil dieser Phase am Abschnitt (1 bis 5). Zwei Phasen mit weight 1 und 3 teilen den Abschnitt im Verhältnis 1:3.
- "low": unterer Umkehrpunkt, 0 = ganz unten, 999 = ganz oben
- "high": oberer Umkehrpunkt, größer als low
- "bpm": vollständige Hübe pro Minute, 0 bis 230. Über etwa 160 wird es nur mit kurzen Hüben wirklich so schnell - lange Hübe bremst das Gerät von selbst
- "texture": ${textureEnum}

Bewegungsarten: ${textureLegend}.

MEHRERE PHASEN sind der eigentliche Zweck: Ein Abschnitt soll nicht durchgehend dasselbe tun. Typisch sind zwei bis drei Phasen, etwa ein langsamer Beginn, der in etwas Schnelleres übergeht, oder eine kurze Pause vor dem Wiedereinsetzen. Nur bei sehr kurzen Abschnitten reicht eine Phase.

${MOTION_PRIORITY}${vocabBlock('json')}

Als grober Rahmen: ${scriptArcText()} Rückschritte sind ausdrücklich erwünscht - ein kurzes Zurücknehmen macht die folgende Steigerung wirksamer als stures Durchziehen.

Beschreibt ein Abschnitt nur Rede oder Stimmung, führe die vorherigen Werte fort - aber mit einer kleinen Veränderung, nicht als exakte Kopie.

Antworte AUSSCHLIESSLICH mit einem JSON-Array, ohne Markdown, mit GENAU ${chunks.length} Objekten in dieser Reihenfolge. Beginne mit "[" und ende mit "]":
[
  {"phases": [{"weight": 2, "low": 100, "high": 900, "bpm": 22, "texture": "smooth"}, {"weight": 1, "low": 300, "high": 850, "bpm": 38, "texture": "smooth"}]}
]

Abschnitte:
${numbered}`;
}

async function generateScript(provider, deviceNum) {
  const chunks = story.chunks;
  const result = [];
  for (let offset = 0; offset < chunks.length; offset += STORY_SCRIPT_BATCH) {
    const batch = chunks.slice(offset, offset + STORY_SCRIPT_BATCH);
    setStoryStatus(`Lege das Bewegungsskript für Gerät ${deviceNum} an (${offset + batch.length} von ${chunks.length})...`);
    setStoryProgress(0.5 + (offset / chunks.length) * 0.5);
    // One batch failing used to leave every one of its chunks on a fixed
    // fallback value, which is what produced long stretches of identical
    // movement. A single retry catches most of it - these calls fail on rate
    // limits and truncated JSON far more often than on anything permanent.
    let parsed = null;
    let lastError = null;
    for (let attempt = 0; attempt < 2 && !parsed; attempt++) {
      try {
        const raw = await callProvider(
          provider,
          buildScriptPrompt(batch, deviceNum, offset, chunks.length),
          [{ role: 'user', content: 'Gib das Skript für diese Abschnitte zurück.' }],
          0.4,
          taskBudget('motion', Math.min(8000, batch.length * 260)),
          { task: 'motion' }
        );
        const data = extractJson(raw);
        if (Array.isArray(data) && data.length) parsed = data;
        else lastError = new Error('Antwort enthielt kein verwertbares Array');
      } catch (err) {
        lastError = err;
      }
      if (!parsed && attempt === 0) await new Promise(r => setTimeout(r, 1200));
    }

    if (!parsed) {
      addStoryNote(`Skript-Teil ${offset + 1}-${offset + batch.length} für Gerät ${deviceNum} fehlgeschlagen (${lastError ? lastError.message : 'unbekannt'}) - diese Abschnitte führen die vorherige Bewegung fort.`);
    }

    for (let i = 0; i < batch.length; i++) {
      const entry = parsed && parsed[i];
      let phases = entry && Array.isArray(entry.phases) && entry.phases.length ? entry.phases : null;
      if (!phases) {
        // Carrying the previous chunk's phases forward keeps the arc intact;
        // a constant fallback value freezes the device for as long as the gap
        // lasts and is immediately noticeable.
        phases = result.length
          ? JSON.parse(JSON.stringify(result[result.length - 1]))
          : [{ weight: 1, low: 200, high: 800, bpm: 22, texture: 'smooth' }];
      }
      result.push(phases);
    }
  }
  return result;
}

function addStoryNote(text) {
  // Also goes into the session log: a failure that only shows up inside the
  // story panel is invisible in the exported protocol, which is exactly how a
  // whole stretch of fallback values went unnoticed for five minutes.
  logEvent('msg', { role: 'system', text });
  const div = document.createElement('div');
  div.className = 'story-line';
  div.style.color = 'var(--stop)';
  div.textContent = text;
  els.storyText.appendChild(div);
}

function renderStoryPanel(c, i) {
  const panel = document.createElement('div');
  panel.className = 'story-panel';
  panel.id = 'storyPanel' + i;
  if (c.image) {
    const img = document.createElement('img');
    img.src = c.image;
    img.alt = 'Bild zur Geschichte';
    img.onclick = () => openImageViewer(c.image);
    panel.appendChild(img);
  } else {
    const wait = document.createElement('div');
    wait.className = 'pending';
    wait.textContent = c.imageFailed ? 'Bild konnte nicht erzeugt werden.' : 'Bild wird gemalt...';
    panel.appendChild(wait);
  }
  return panel;
}

function renderStory() {
  els.storyText.innerHTML = '';
  story.chunks.forEach((c, i) => {
    // Das Bild steht vor dem Text, den es zeigt - wie ein Comicpanel.
    if (c.image || c.imagePending || c.imageFailed) els.storyText.appendChild(renderStoryPanel(c, i));
    const div = document.createElement('div');
    div.className = 'story-line' + (c.role === 'narrator' ? ' narrator' : '');
    div.id = 'storyLine' + i;
    const named = c.role && c.role !== 'narrator' && c.role !== 'character';
    div.textContent = (named ? c.role + ': ' : '') + stripAudioTags(c.text);
    div.style.cursor = 'pointer';
    div.title = 'Hierher springen';
    div.onclick = () => seekToChunk(i);
    els.storyText.appendChild(div);
  });
}

function highlightChunk(i) {
  story.chunks.forEach((_, n) => {
    const el = document.getElementById('storyLine' + n);
    if (el) el.classList.toggle('now', n === i);
  });
  // Beginnt ein Abschnitt mit einem Bild, rückt das Bild in den Blick statt
  // nur die Zeile - sonst läge es halb über dem Bildschirmrand.
  const panel = story.chunks[i] && story.chunks[i].image ? document.getElementById('storyPanel' + i) : null;
  const el = panel || document.getElementById('storyLine' + i);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: panel ? 'start' : 'center' });
}

// Etwa ein Bild pro Minute, höchstens acht, das erste gleich am Anfang.
function pickStoryImageAnchors(count, minutes) {
  if (count < 1) return [];
  const wanted = Math.max(2, Math.min(8, Math.round(minutes * 0.8)));
  const n = Math.min(wanted, count);
  const anchors = [];
  for (let k = 0; k < n; k++) anchors.push(Math.round((k * count) / n));
  return [...new Set(anchors)].filter(a => a < count);
}

let storyImageRun = 0;

// Läuft im Hintergrund, zwei Bilder gleichzeitig. Eine neu erzeugte Geschichte
// macht laufende Bilder der alten ungültig (storyImageRun), damit kein Bild an
// den falschen Text gerät.
async function generateStoryImages(minutes) {
  const run = ++storyImageRun;
  const cast = characters.slice();
  const anchors = pickStoryImageAnchors(story.chunks.length, minutes);
  if (!anchors.length) return;
  const chunks = story.chunks;
  anchors.forEach(a => { chunks[a].imagePending = true; });
  renderStory();
  let done = 0, failed = 0;
  const line = c => (c.role && c.role !== 'narrator' && c.role !== 'character' ? c.role + ': ' : '') + stripAudioTags(c.text);
  const describe = (a, k) => {
    const end = k + 1 < anchors.length ? anchors[k + 1] : chunks.length;
    // Was vorher geschah, gehört dazu: hat sie sich zwei Abschnitte früher
    // ausgezogen, ist sie jetzt nicht wieder angezogen.
    const before = chunks.slice(0, a).map(line).join('\n').slice(-1400);
    const moment = chunks.slice(a, Math.min(end, a + 6)).map(line).join('\n');
    return (before ? `BIS HIERHER (für Kleidung, Ort und Lage):\n${before}\n\n` : '') + `DIESER MOMENT:\n${moment}`;
  };
  const queue = anchors.map((a, k) => ({ a, k }));
  const worker = async () => {
    while (queue.length) {
      const { a, k } = queue.shift();
      try {
        const { dataUrl } = await makeSceneImage(describe(a, k), cast);
        if (run !== storyImageRun) return;
        chunks[a].image = dataUrl;
        done++;
      } catch (err) {
        if (run !== storyImageRun) return;
        chunks[a].imageFailed = true;
        failed++;
        logEvent('msg', { role: 'system', text: 'Geschichte: Bild fehlgeschlagen - ' + err.message });
      }
      chunks[a].imagePending = false;
      const old = document.getElementById('storyPanel' + a);
      if (old && old.replaceWith) old.replaceWith(renderStoryPanel(chunks[a], a));
    }
  };
  await Promise.all([worker(), worker()]);
  if (run !== storyImageRun) return;
  logEvent('msg', { role: 'system', text: `Geschichte: ${done} von ${anchors.length} Bildern fertig${failed ? `, ${failed} fehlgeschlagen` : ''}.` });
  if (failed && !done) setStoryStatus(els.storyStatus.textContent + ' Die Bilder konnten nicht erzeugt werden - siehe Protokoll.');
}

// Used when the story should bring its own cast: scene and figures are drafted
// first, archived, and only then does the story get written - so the text is
// written for figures that actually exist rather than inventing them mid-scene.
async function draftSceneAndCast(provider, idea) {
  setStoryStatus('Entwerfe Szene und Figuren...');
  // Wie beim normalen Erstellen: wirkt jemand nicht erwachsen, gibt es genau einen zweiten Versuch mit ausdrücklicher Vorgabe
  let draft = null, drafted = null, bad = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const extra = attempt ? `\n\nPFLICHT: Alle Figuren sind mindestens ${MIN_AGE} Jahre alt und werden durchgehend als erwachsen beschrieben - in Aussehen, Notizen und Beispielzeilen.` : '';
    const raw = await callProvider(
      provider, buildSceneDraftPrompt(idea) + prefsHint() + extra,
      [{ role: 'user', content: 'Gib den Entwurf als JSON zurück.' }],
      0.7, taskBudget('draft', 10000), { persona: true, task: 'draft' }
    );
    draft = extractJson(raw);
    if (!draft || typeof draft !== 'object') throw new Error('Der Entwurf war nicht verwertbar.');
    drafted = sanitizeDraftCharacters(draft.characters);
    bad = drafted.map(c => ({ c, issue: ageIssue(c) })).find(x => x.issue);
    if (!bad) break;
    logEvent('msg', { role: 'system', text: `Geschichte: Entwurf verworfen (${bad.issue}), Versuch ${attempt + 1}.` });
  }
  if (bad) throw new Error('Entwurf verworfen: ' + ageErrorText(bad.c, bad.issue) + ' Bitte noch einmal erzeugen.');
  characters = drafted;
  characters.forEach(c => {
    const figure = addFigureToArchive(c);
    c.figureId = figure.id;
    c.version = 1;
  });
  saveArchive();
  saveCharacters();
  if (draft.scene) safeSet('companion_sceneDesc', String(draft.scene).slice(0, 4000));
  addStoryNote('Entworfen: ' + characters.map(c => c.name).join(', ') + '.');
}

els.genStoryBtn.onclick = async () => {
  const idea = els.storyIdea.value.trim();
  if (!idea) { setStoryStatus('Bitte zuerst beschreiben, worum es gehen soll.'); return; }
  safeSet('companion_storyIdea', els.storyIdea.value);
  stopStory();
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  const minutes = parseInt(els.storyLength.value, 10);
  const neueBesetzung = els.storyCastMode.value === 'neu';

  if (!neueBesetzung && !characters.some(c => !c.isUser)) {
    setStoryStatus('In deiner Besetzung ist keine Figur außer dir. Füge eine hinzu oder lass Figuren entwerfen.');
    return;
  }

  els.genStoryBtn.disabled = true;
  els.playStoryBtn.disabled = true;
  els.storyText.innerHTML = '';
  try {
    if (neueBesetzung) {
      await draftSceneAndCast(provider, idea);
      // Die frisch entworfenen Figuren sofort zeigen - in beiden Ansichten.
      refreshCastViews();
    }
    const text = await generateStoryText(provider, idea, minutes);
    const segments = parseEnsembleText(text);
    story.chunks = splitSegmentsIntoPieces(segments, 220).map(p => ({ role: p.role, text: p.text, phases: {}, cues: p.cues || [] }));
    markWhispers(story.chunks);
    { const f = fixStoryCues(story.chunks); if (f.moved || f.trimmed) logEvent('msg', { role: 'system', text: `Geschichte: ${f.moved} Bewegungen an Erzählzeilen vorgezogen, ${f.trimmed} unnötige Zwischenfahrten entfernt.` }); }
    story.index = 0;
    storyImageRun++;   // Bilder einer früheren Geschichte gelten nicht mehr
    renderStory();

    // Die Bilder laufen neben dem Bewegungsskript her und blockieren nichts.
    if (els.storyImages.checked) {
      if (apiKeyFor('companion_apiKey_venice')) generateStoryImages(minutes);
      else addStoryNote('Für Bilder wird ein Venice-Schlüssel gebraucht.');
    }

    const hasDevice2 = (localStorage.getItem('companion_device2Desc') || '').trim().length > 0;

    // "Derselbe Aufruf": Die Bewegung steht schon als Marker im Text - Text und
    // Bewegung stammen aus demselben Kopf und passen damit genau zueinander.
    // Früher galt die Einstellung nur im Live-Gespräch; die Geschichte legte
    // das Skript immer in eigenen Aufrufen darüber. Fehlen zu viele Marker,
    // springt der zweite Weg ein.
    let script1 = null;
    let inlineStory = false;
    if (inlineMotionEnabled()) {
      // Die Marker stehen schon im Text und laufen beim Vorlesen aufs Wort.
      // Abschnitte ohne eigenen Marker führen einfach fort, was gerade läuft.
      const n = story.chunks.length;
      const marked = story.chunks.filter(c => c.cues.length).length;
      if (n && marked >= Math.max(1, n * 0.25)) {
        inlineStory = true;
        script1 = story.chunks.map(() => null);
        const seqs = story.chunks.reduce((k, c) => k + c.cues.filter(x => x.cue.kind === 'seq').length, 0);
        logEvent('msg', { role: 'system', text: `Geschichte: Bewegung aus demselben Aufruf - ${marked} von ${n} Abschnitten mit Markern, davon ${seqs} Folgen, kein zweiter Aufruf.` });
      } else {
        // Die vorhandenen Marker bleiben: Diese Abschnitte laufen genau so,
        // wie die KI sie beschrieben hat, das Skript füllt nur die übrigen.
        addStoryNote(`Nur ${marked} von ${n} Abschnitten hatten einen Bewegungsmarker - die übrigen bekommen ein separates Skript, die vorhandenen Marker gelten weiter.`);
      }
    } else {
      story.chunks.forEach(c => { c.cues = []; });
    }
    if (!script1) script1 = await generateScript(provider, 1);
    const script2 = hasDevice2 ? await generateScript(provider, 2) : null;
    story.chunks.forEach((c, i) => {
      c.phases[1] = script1[i];
      if (script2) c.phases[2] = script2[i];
    });

    setStoryProgress(1);
    const words = text.split(/\s+/).length;
    const fallbackCount = inlineStory ? 0 : story.chunks.filter(c => !c.phases[1]).length;
    if (fallbackCount) addStoryNote(`${fallbackCount} Abschnitte ohne eigenes Skript.`);
    setStoryStatus(`Fertig: ${story.chunks.length} Abschnitte, rund ${words} Wörter (etwa ${Math.round(words / STORY_WORDS_PER_MINUTE)} Minuten).`);
    els.playStoryBtn.disabled = false;
    els.toLiveBtn.disabled = false;
  } catch (err) {
    setStoryStatus('Fehler: ' + err.message);
    setStoryProgress(0);
  } finally {
    // Früher stand das hinter dem catch - ein Fehler im catch selbst hätte den
    // Knopf dauerhaft gesperrt.
    els.genStoryBtn.disabled = false;
  }
};

// ---- playback ----
// Returns a handle that knows how long it will take *before* it starts, which
// is what makes it possible to lay the phases onto a real timeline rather than
// firing them off blindly and hoping the audio keeps up.
function estimateSpeechMs(text, role) {
  const words = stripAudioTags(text).split(/\s+/).filter(Boolean).length;
  // Das Tempo gehört zur Figur. Vorher stand hier ein globaler Wert, den es
  // nicht mehr gibt - die Schätzung lief dadurch für jede Figur gleich, obwohl
  // eine schnell sprechende Figur hörbar früher fertig ist.
  const rate = resolveVoice(role).rate || 1;
  return Math.max(800, (words / (STORY_WORDS_PER_MINUTE * rate)) * 60000);
}

async function prepareTimedSpeech(text, role, timed, ctx) {
  const source = localStorage.getItem('companion_ttsSource') || 'browser';
  if (source === 'elevenlabs') {
    let starts = null;
    let pending = timed ? fetchElevenAudioTimed(text, role, ctx) : null;
    if (pending) {
      try {
        const r = await pending;
        starts = r.starts;
        pending = Promise.resolve(r.url);
      } catch (err) {
        addStoryNote('Zeitstempel nicht verfügbar (' + err.message + ') - Marker laufen auf Schätzung.');
        pending = null;
      }
    }
    if (!pending) pending = fetchElevenAudio(text, role, ctx);
    if (pending) {
      try {
        const url = await pending;
        const audio = new Audio(url);
        const durationMs = await new Promise((resolve) => {
          const finish = () => resolve(isFinite(audio.duration) && audio.duration > 0
            ? audio.duration * 1000
            : estimateSpeechMs(text, role));
          if (audio.readyState >= 1) finish();
          else { audio.onloadedmetadata = finish; audio.onerror = finish; }
        });
        return {
          durationMs,
          starts,
          play: () => new Promise((resolve) => {
            routeAudio(audio, 'voice', role, (ctx && ctx.whisper) ? '[whispers]' : text);
            trackSpeaking(audio);
            story.audio = audio;
            story.resolveCurrent = resolve;
            const done = () => { URL.revokeObjectURL(url); resolve(); };
            audio.onended = done;
            audio.onerror = done;
            audio.play().catch(quietErr);
          })
        };
      } catch (err) {
        addStoryNote('Sprachausgabe-Fehler: ' + err.message + ' - nutze die Android-Stimme.');
      }
    }
  }
  // Browser TTS gives no duration in advance, so the phases run on an estimate
  // here. It drifts a little over a long chunk; ElevenLabs is exact.
  const handle = {
    durationMs: estimateSpeechMs(text, role),
    timeline: null,
    play: () => (story.audio = null, story.resolveCurrent = null, speakBrowser)(stripAudioTags(text), role, null, (at) => { if (handle.timeline && handle.timeline.reach) handle.timeline.reach(at); })
  };
  return handle;
}

function clearPhaseTimers() {
  story.phaseTimers.forEach(clearTimeout);
  story.phaseTimers = [];
}

function schedulePhases(chunk, durationMs) {
  const hasDevice2 = (localStorage.getItem('companion_device2Desc') || '').trim().length > 0;
  [[1, device1], [2, device2]].forEach(([num, dev]) => {
    if (num === 2 && !hasDevice2) return;
    // Hat der Abschnitt eigene Marker, steuern die Gerät 1 - aufs Wort genau.
    if (num === 1 && chunk.cues && chunk.cues.length) return;
    const phases = chunk.phases[num];
    if (!Array.isArray(phases) || !phases.length) return;
    const totalWeight = phases.reduce((sum, ph) => sum + Math.max(0.2, ph.weight || 1), 0);
    let elapsed = 0;
    phases.forEach((ph) => {
      const at = elapsed;
      story.phaseTimers.push(setTimeout(() => {
        if (!story.playing) return;
        applyMotionItem(num, ph);
      }, Math.round(at)));
      elapsed += (Math.max(0.2, ph.weight || 1) / totalWeight) * durationMs;
    });
  });
}

// ---------- Hörspiel: Kulisse, Geräusche und Laute auch in der Geschichte ----------
// Dichter als im Live-Gespräch: kürzere Sperrzeiten, und das Geräusch erklingt
// an der Stelle im Abschnitt, an der es beschrieben wird.
const STORY_SFX_GAP_MS = 6000;
const STORY_SFX_COOLDOWN_MS = 20000;
function storySoundscape(i, durationMs, myGen) {
  // Kulisse aus den letzten Abschnitten (neueste zuerst) und der Szene
  if (ambienceEnabled() && !isMuted) {
    const texts = [];
    for (let k = i; k >= 0 && texts.length < 4; k--) texts.push(story.chunks[k].text || '');
    texts.push(localStorage.getItem('companion_sceneDesc') || '');
    const key = detectAmbienceIn(texts);
    if (key && key !== amb.key) {
      logEvent('msg', { role: 'system', text: 'Geräuschkulisse: ' + AMBIENCES[key].label });
      setAmbience(key);
    }
  }
  // Ein Geräusch pro Abschnitt: das zuerst beschriebene
  if (!sfxEnabled() || isMuted) return;
  const now = Date.now();
  if (now - sfxLastAny < STORY_SFX_GAP_MS) return;
  const t = String(story.chunks[i].text || '').toLowerCase();
  let best = null, bestAt = Infinity;
  SFX_EVENTS.forEach(ev => {
    if (now - (sfxLastPlayed[ev.key] || 0) < STORY_SFX_COOLDOWN_MS) return;
    const m = t.match(ev.re);
    if (m && m.index < bestAt) { best = ev; bestAt = m.index; }
  });
  if (!best) return;
  sfxUrl(best).catch(() => null);   // schon laden
  const delay = Math.max(0, Math.min(durationMs - 1500, (bestAt / Math.max(1, t.length)) * durationMs));
  story.phaseTimers.push(setTimeout(() => {
    if (!story.playing || story.gen !== myGen) return;
    playSfx(best, playbackGeneration);
  }, Math.round(delay)));
}

async function runStory() {
  music.suspended = false;
  const myGen = ++story.gen;
  // The next chunk's audio is fetched while the current one plays, so the
  // transition between chunks has no gap in it.
  const prepChunk = (c) => prepareTimedSpeech(c.text, c.role, hasMidCues(c.cues), { whisper: !!c.whisper });
  let upcoming = await prepChunk(story.chunks[story.index]);
  if (story.gen !== myGen) return;   // inzwischen woanders hingesprungen

  while (story.playing && story.gen === myGen && story.index < story.chunks.length) {
    const i = story.index;
    const chunk = story.chunks[i];
    const current = upcoming;

    const nextIndex = i + 1;
    const nextPromise = nextIndex < story.chunks.length
      ? prepChunk(story.chunks[nextIndex])
      : null;

    highlightChunk(i);
    setStoryProgress((i + 1) / story.chunks.length);
    try { fwPrefetchChunks(story.chunks.slice(i + 1, i + 3)); } catch (e) { quietErr(e); }   // Gerät rechnet selbst: nächste Wellen schon einspielen
    try { bodyHear(chunk.role, chunk.text); } catch (e) { quietErr(e); }   // 5.39: Stellung aus dem Text
    schedulePhases(chunk, current.durationMs);
    try { storySoundscape(i, current.durationMs, myGen); } catch (e) { quietErr(e); }
    noteSpeaker(chunk.role);
    if (chunk.role === 'narrator' && !(chunk.cues && chunk.cues.length) && !Object.keys(chunk.phases || {}).some(k => (chunk.phases[k] || []).length)) {
      try { applyNarrationMotion(chunk.text); } catch (e) { quietErr(e); }
    }
    let cueCtl = null;
    if (chunk.cues && chunk.cues.length) {
      current.timeline = makeTimeline(chunk.text, current.durationMs, current.starts);
      cueCtl = scheduleCues(chunk.cues, current.timeline, () => story.playing && story.index === i);
    }

    await current.play();
    if (story.gen !== myGen) return;   // während der Wiedergabe woanders hingesprungen
    if (cueCtl && story.playing) cueCtl.flush();
    clearPhaseTimers();

    if (!story.playing) break;
    // Zwischenlaut wie im Live-Gespräch - im Hörspiel etwas häufiger.
    if (nextPromise) { try { await interludeFiller(chunk.text, playbackGeneration, { story: true }); } catch (e) { quietErr(e); } }
    if (story.gen !== myGen || !story.playing) break;
    story.index = nextIndex;
    if (!nextPromise) break;
    upcoming = await nextPromise;
    if (story.gen !== myGen) return;
  }

  if (story.gen === myGen && story.playing && story.index >= story.chunks.length) {
    setStoryStatus('Geschichte zu Ende.');
    stopStory();
  }
}

// ---------- Geschichte im Live-Gespräch fortsetzen ----------
// Besetzung, Erzähler und der bisherige Text werden übernommen; danach ist es
// ein normales Gespräch, mit demselben Anfang. Geht jederzeit ab dem ersten
// erzeugten Abschnitt, nicht erst nach dem Ende.
function storyLineText(chunk) {
  const text = stripAudioTags(cleanDisplayText(chunk.text || '')).trim();
  if (!text) return '';
  if (chunk.role === 'narrator') return `*${text}*`;
  if (chunk.role && chunk.role !== 'character') return `${chunk.role}: ${text}`;
  return text;
}

els.storyProgressBar.onclick = (e) => {
  if (!story.chunks.length) return;
  const rect = els.storyProgressBar.getBoundingClientRect();
  const fraction = rect.width ? Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) : 0;
  seekToChunk(Math.floor(fraction * story.chunks.length));
};
els.storyPrevBtn.onclick = () => seekToChunk(story.index - 1);
els.storyNextBtn.onclick = () => seekToChunk(story.index + 1);

els.toLiveBtn.onclick = () => {
  if (!story.chunks.length) return;
  if (story.playing) stopStory();

  const cast = characters.slice();
  const narratorFigure = localStorage.getItem('companion_narratorFigure') || '';
  const narratorEnabled = localStorage.getItem('companion_narratorEnabled') || 'false';

  switchMode('live');
  characters = cast;
  saveCharacters();
  safeSet('companion_narratorFigure', narratorFigure);
  safeSet('companion_narratorEnabled', narratorEnabled);
  refreshCastViews();

  // Als Gedächtnis für die KI reicht der Text der letzten Zeit - alles davor
  // würde nur unnötig Budget kosten, ohne den nächsten Zug zu beeinflussen.
  const lines = story.chunks.map(storyLineText).filter(Boolean);
  let full = lines.join('\n');
  const MAX = 6000;
  if (full.length > MAX) full = '[...]\n' + full.slice(-MAX);
  history = full ? [{ role: 'assistant', content: full }] : [];

  els.transcript.innerHTML = '';
  story.chunks.forEach(c => {
    const text = stripAudioTags(cleanDisplayText(c.text || '')).trim();
    if (!text || isTagOnly(c.text)) return;
    addEnsembleMsg(c.role, text, { whisper: !!c.whisper });
  });
  addMsg('system', 'Die Geschichte ist jetzt der Ausgangspunkt eures Gesprächs - Besetzung und Verlauf sind übernommen. Schreib einfach weiter.');
};

els.playStoryBtn.onclick = () => {
  if (!story.chunks.length) return;
  if (story.paused && story.audio) {
    story.paused = false;
    story.playing = true;
    story.audio.play().catch(quietErr);
    if (story.held && device1.getState().texture === 'hold') device1.setMotion(story.held);   // 5.40: Bewegung läuft nach der Pause gleich weiter
    story.held = null;
    els.pauseStoryBtn.disabled = false;
    return;
  }
  if (story.playing) return;
  try { speechSynthesis.resume(); } catch (e) { quietErr(e); }   // 5.40: Android-Stimme blieb nach „Pause" stumm
  story.playing = true;
  story.paused = false;
  if (story.index >= story.chunks.length) story.index = 0;
  els.pauseStoryBtn.disabled = false;
  setStoryStatus('Läuft...');
  runStory();
};

els.pauseStoryBtn.onclick = () => {
  if (!story.playing) return;
  story.paused = true;
  story.playing = false;
  clearPhaseTimers();
  setAmbience(null);
  if (story.audio) story.audio.pause();
  speechSynthesis.pause();
  const st = device1.getState(); story.held = st && st.bpm > 0 && !/stop|hold/.test(st.texture) ? Object.assign({}, st) : null;
  device1.setMotion({ texture: 'hold' });
  device2.setMotion({ texture: 'hold' });
  setStoryStatus('Pausiert - "Abspielen" setzt an derselben Stelle fort.');
};

function stopStory() {
  story.playing = false;
  story.paused = false;
  setAmbience(null);
  story.gen++;
  clearPhaseTimers();
  clearCueTimers();
  if (story.audio) { try { story.audio.pause(); } catch (e) { quietErr(e); } }
  if (story.resolveCurrent) { story.resolveCurrent(); story.resolveCurrent = null; }
  speechSynthesis.cancel();
  device1.setMotion({ texture: 'stop' });
  device2.setMotion({ texture: 'stop' });
  els.pauseStoryBtn.disabled = true;
  story.index = 0;
  setStoryProgress(0);
}

// ---------- Spulen ----------
// Springt zu einem Abschnitt: per Zeile antippen, per Klick auf den
// Fortschrittsbalken oder mit den Sprungtasten. Lief die Geschichte gerade,
// geht es dort sofort weiter; stand sie still, wartet sie ab dem neuen
// Abschnitt auf "Abspielen".
function seekToChunk(i) {
  if (!story.chunks.length) return;
  i = Math.max(0, Math.min(story.chunks.length - 1, i));
  const wasPlaying = story.playing;

  story.playing = false;
  story.paused = false;
  story.gen++;   // macht jeden noch laufenden Durchlauf ungültig, ohne ihn abzuwarten
  clearPhaseTimers();
  clearCueTimers();
  if (story.audio) { try { story.audio.pause(); } catch (e) { quietErr(e); } }
  if (story.resolveCurrent) { story.resolveCurrent(); story.resolveCurrent = null; }
  speechSynthesis.cancel();

  story.index = i;
  highlightChunk(i);
  setStoryProgress(i / story.chunks.length);

  if (wasPlaying) {
    story.playing = true;
    els.pauseStoryBtn.disabled = false;
    setStoryStatus('Läuft...');
    runStory();
  } else {
    device1.setMotion({ texture: 'stop' });
    device2.setMotion({ texture: 'stop' });
    els.pauseStoryBtn.disabled = true;
    setStoryStatus(`Bei Abschnitt ${i + 1} von ${story.chunks.length} - „Abspielen" setzt hier fort.`);
  }
}

// Only text and motion script are stored here, never audio: the audio already
// lives in the cache keyed by voice and wording, so a saved story picks it up
// automatically and replaying costs nothing. Keeping them apart also means
// changing the voice re-voices the story without invalidating the archive.
async function refreshStoryList() {
  try {
    const saved = await dbAll(STORE_STORIES);
    const keys = await dbKeys(STORE_STORIES);
    els.savedStorySelect.innerHTML = '';
    if (!saved.length) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = '(keine aufbewahrten Geschichten)';
      els.savedStorySelect.appendChild(opt);
      return;
    }
    saved.forEach((entry, i) => {
      const opt = document.createElement('option');
      opt.value = keys[i];
      const date = entry.saved ? new Date(entry.saved).toLocaleDateString('de-DE') : '';
      opt.textContent = `${entry.name} (${entry.chunks.length} Abschnitte${date ? ', ' + date : ''})`;
      els.savedStorySelect.appendChild(opt);
    });
  } catch (err) {
    addStoryNote('Liste konnte nicht geladen werden: ' + err.message);
  }
}

els.saveStoryBtn.onclick = async () => {
  if (!story.chunks.length) { setStoryStatus('Es ist keine Geschichte da zum Sichern.'); return; }
  const name = prompt('Name der Geschichte:', 'Geschichte vom ' + new Date().toLocaleDateString('de-DE'));
  if (!name || !name.trim()) return;
  const entry = {
    name: name.trim(),
    saved: new Date().toISOString(),
    scene: (localStorage.getItem('companion_sceneDesc') || '').slice(0, 4000),
    chunks: story.chunks.map(c => Object.assign({ role: c.role, text: c.text, phases: c.phases },
      c.image ? { image: c.image } : {}, c.cues && c.cues.length ? { cues: c.cues } : {})),
  };
  try {
    await dbPut(STORE_STORIES, 'story_' + Date.now(), entry);
    await refreshStoryList();
    setStoryStatus(`"${entry.name}" gesichert.`);
  } catch (err) {
    setStoryStatus('Sichern fehlgeschlagen: ' + err.message);
  }
};

els.loadStoryBtn.onclick = async () => {
  const key = els.savedStorySelect.value;
  if (!key) return;
  try {
    const entry = await dbGet(STORE_STORIES, key);
    if (!entry || !Array.isArray(entry.chunks)) throw new Error('Eintrag unlesbar.');
    stopStory();
    storyImageRun++;
    story.chunks = entry.chunks.map(c => Object.assign({ role: c.role, text: c.text, phases: c.phases || {}, cues: (c.cues || []).map(q => JSON.parse(JSON.stringify(q))) }, c.image ? { image: c.image } : {}));
    fixStoryCues(story.chunks);   // auch ältere, gespeicherte Geschichten profitieren
    markWhispers(story.chunks);
    story.index = 0;
    renderStory();
    els.playStoryBtn.disabled = false;
    els.toLiveBtn.disabled = false;
    setStoryProgress(0);
    setStoryStatus(`"${entry.name}" geladen - ${story.chunks.length} Abschnitte. Abspielen kann losgehen.`);
  } catch (err) {
    setStoryStatus('Laden fehlgeschlagen: ' + err.message);
  }
};

els.deleteStoryBtn.onclick = async () => {
  const key = els.savedStorySelect.value;
  if (!key) return;
  const label = els.savedStorySelect.selectedOptions[0].textContent;
  if (!confirm(`"${label}" löschen? Die Vertonung im Zwischenspeicher bleibt erhalten.`)) return;
  try {
    await dbDelete(STORE_STORIES, key);
    await refreshStoryList();
    setStoryStatus('Gelöscht.');
  } catch (err) {
    setStoryStatus('Löschen fehlgeschlagen: ' + err.message);
  }
};

refreshStoryList();

els.clearAudioCacheBtn.onclick = async () => {
  const stats = await audioCacheStats();
  if (!stats.count) { els.audioCacheInfo.textContent = 'Es ist nichts aufbewahrt.'; return; }
  if (!confirm(`${stats.count} gespeicherte Tonstücke (${stats.mb} MB) löschen? Erneutes Anhören kostet dann wieder.`)) return;
  try {
    // Die Vorstellungen der Figuren gehören zur Figur, nicht zum Zwischenspeicher
    // - sie bleiben.
    const keys = await dbKeys(STORE_AUDIO);
    for (const k of keys) if (!String(k).startsWith(INTRO_PREFIX)) await dbDelete(STORE_AUDIO, k);
    els.audioCacheInfo.textContent = 'Zwischenspeicher geleert. Die Vorstellungen der Figuren sind geblieben.';
  } catch (err) {
    els.audioCacheInfo.textContent = 'Löschen fehlgeschlagen: ' + err.message;
  }
};

Promise.all([audioCacheStats(), storageStats()]).then(([audio, store]) => {
  const parts = [];
  parts.push(audio.count ? `${audio.count} Tonstücke (${audio.mb} MB)` : 'keine Tonstücke');
  if (store.images) parts.push(`${store.images} Bilder (${store.imageMb} MB)`);
  if (store.usedMb && store.quotaMb) parts.push(`belegt ${store.usedMb} von ${store.quotaMb} MB`);
  els.audioCacheInfo.textContent = 'Auf dem Gerät: ' + parts.join(', ') + '.';
});

els.copyStoryBtn.onclick = async () => {
  if (!story.chunks.length) { setStoryStatus('Noch keine Geschichte da zum Kopieren.'); return; }
  const text = story.chunks.map(c => {
    const named = c.role && c.role !== 'narrator' && c.role !== 'character';
    if (c.role === 'narrator') return '*' + stripAudioTags(c.text) + '*';
    return (named ? c.role + ': ' : '') + stripAudioTags(c.text);
  }).join('\n');
  try {
    await navigator.clipboard.writeText(text);
    setStoryStatus(`Text kopiert (${text.length} Zeichen).`);
  } catch (err) {
    setStoryStatus('Kopieren nicht möglich: ' + err.message);
  }
};

els.stopStoryBtn.onclick = () => {
  stopStory();
  setStoryStatus('Gestoppt. "Abspielen" beginnt von vorn.');
};

// Manually talking or hitting stop should always interrupt auto-continue
// Nothing was choosing a view on load, which left the live panel hidden until
// the first mode switch. The saved mode is restored, falling back to live.
const savedMode = localStorage.getItem('companion_mode');
switchMode(savedMode === 'story' ? 'story' : 'live');
// Neue Hülle: Tab-Leiste, Startseite, Anzeige-Schalter
els.tabBar.querySelectorAll('.tab').forEach(t => t.onclick = () => {
  const k = t.dataset.tab;
  if (k === 'home') showHome();
  else if (k === 'live') switchMode('live');
  else if (k === 'games') showGames();
  else if (k === 'figures') showFigures();
  else if (k === 'stats') openDashboard();
});
els.homeLiveBtn.onclick = () => { switchMode('live'); els.liveStartBtn.click(); };
els.liveSetupChip.onclick = () => { els.liveSetup.style.display = ''; els.liveSetup.open = true; els.liveSetupChip.style.display = 'none'; };
els.homeStoryBtn.onclick = () => switchMode('story');
els.homeSurpriseBtn.onclick = rollSurprise;
{ const rp = document.getElementById('refPortfolio'), rs = document.getElementById('refScenes'), rm = document.getElementById('refModel');
  rp.checked = localStorage.getItem('companion_refPortfolio') !== 'false'; rs.checked = localStorage.getItem('companion_refScenes') !== 'false'; rm.value = localStorage.getItem('companion_refModel') || '';
  rp.onchange = () => safeSet('companion_refPortfolio', rp.checked ? 'true' : 'false');
  rs.onchange = () => safeSet('companion_refScenes', rs.checked ? 'true' : 'false');
  rm.oninput = rm.onchange = () => safeSet('companion_refModel', rm.value.trim()); }
document.getElementById('homePitchBtn').onclick = () => openPitches(false);
document.getElementById('homeRouletteBtn').onclick = () => openRoulette();
[['recapFigure', 'Wessen Rückblick?'], ['liveAddFigure', 'Wer kommt dazu?'], ['liveNarrator', 'Erzähler'], ['storyAddFigure', 'Wer kommt dazu?'], ['storyNarrator', 'Erzähler']].forEach(([id, t]) => {
  const s = document.getElementById(id); if (s) { s.dataset.pickTitle = t; enhanceFigureSelect(s); }
});
document.getElementById('homeSpeedBtn').onclick = () => openSpeedDating();
document.getElementById('ptRefresh').onclick = () => openPitches(true, 3);
document.getElementById('ptBack').onclick = () => { els.pitchView.style.display = 'none'; };
document.getElementById('swipeOpenBtn').onclick = openSwipe;
document.getElementById('swBack').onclick = () => { try { stopSigMoment(true); } catch (e) { quietErr(e); } els.swipeView.style.display = 'none'; try { renderFigureList(); } catch (e) { quietErr(e); } };
document.getElementById('swNo').onclick = () => swipeAct('no');
document.getElementById('swYes').onclick = () => swipeAct('yes');
document.getElementById('swChat').onclick = () => swipeAct('chat');
document.getElementById('upgradeAllBtn').onclick = (e) => refreshAllFigures(e.currentTarget);
// ---------- Charakter-Karte: wie verschieden sind deine Figuren? ----------
// ---------- KI-Einschätzung der Figuren (zart↔wild, folgt↔führt) aus dem ganzen Text ----------
// Die Schlüsselwortzählung erkannte weder Verneinungen noch Umschreibungen; jetzt liest die KI Häkchen, Notizen,
// Signatur, Kern und Handschrift jeder Figur und setzt sie im Vergleich zu den anderen auf die Karte.
// Gespeichert je Figur mit einem Fingerabdruck des Textes - geändert wird erst neu eingeschätzt, wenn sich die Figur ändert.
const AXIS_TYPE_KEY = { 'führend': 'control', 'zärtlich': 'tender', 'neckend': 'tease', 'wild': 'urge', 'hingebungsvoll': 'follow' };
function axesAll() { try { return JSON.parse(localStorage.getItem('companion_axes') || '{}'); } catch (e) { return {}; } }
function figText(c) {
  const tr = TRAIT_GROUPS.flatMap(g => g.traits.filter(([id]) => (c.traits || []).includes(id)).map(([, t]) => t)).join(', ');
  return [tr && 'Eigenschaften: ' + tr, c.notes && 'Notizen: ' + c.notes, c.signature && 'Signatur: ' + c.signature, c.core && 'Kern: ' + c.core, c.deviceStyle && 'Am Gerät: ' + c.deviceStyle].filter(Boolean).join('\n').replace(/\s+\n/g, '\n');
}
function figSig(c) { const t = (c.name || '') + '|' + figText(Object.assign({}, c, { signature: '' })); let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
function axesFor(c) {
  const all = axesAll(), sig = figSig(c);
  const e = (c.figureId && all[c.figureId]) || Object.values(all).find(x => x.name === c.name);
  return e && e.sig === sig && e.d ? e : null;
}
async function rateFigures(list, onStep) {
  // list: [{ f, v }]; in Blöcken zu 10 - alle eines Blocks sieht die KI zusammen, damit sie vergleicht
  const provider = localStorage.getItem('companion_llmProvider') || 'venice', all = axesAll(); let ok = 0;
  const others = figureArchive.map(f => latestVersion(f)).filter(v => v && !v.isUser && !v.isNarrator);
  let lastErr = '';
  for (let i = 0; i < list.length; i += 6) {
    const chunk = list.slice(i, i + 6); if (onStep) onStep(i, list.length);
    const sys = `Du schätzt Figuren einer privaten, erwachsenen Rollenspiel-App ein: wie verhält sich jede in intimen Szenen mit Til? Lies den GANZEN Text jeder Figur - auch Umschreibungen ("lässt dich zappeln, bis du bettelst" = führend) und Verneinungen ("gar nicht streng" = nicht streng). Häkchen-Eigenschaften zählen, aber der Fließtext wiegt schwerer.
Acht Merkmale, jeweils -100 bis 100 (0 = ausgewogen oder nicht erkennbar):
${Object.entries(CM_DIMS).map(([k, d]) => `- "${k}": -100 = ${d[2]} · 100 = ${d[3]}`).join('\n')}
"typ": das, was sie am stärksten ausmacht - genau eines von: führend, zärtlich, neckend, wild, hingebungsvoll.
"warum": ein kurzer Satz mit dem entscheidenden Detail aus ihrem Text.
Vergleiche die Figuren untereinander und nutze die Skala ehrlich: wer sich wirklich ähnelt, liegt nah beieinander; wer sich unterscheidet, deutlich auseinander. Nicht alle in die Mitte setzen.
${others.length > chunk.length ? 'Zum Vergleich gibt es außerdem: ' + others.filter(o => !chunk.some(x => x.v.name === o.name)).map(o => o.name).join(', ') + '.\n' : ''}
FIGUREN:
${chunk.map((x, k) => '### [' + (k + 1) + '] ' + x.v.name + '\n' + (figText(x.v) || '(kaum beschrieben)').slice(0, 1400)).join('\n\n')}

Antworte NUR als JSON, eine Zeile je Figur, "nr" = die Zahl in eckigen Klammern: {"figuren": [{"nr": 1, "name": "...", ${Object.keys(CM_DIMS).map(k => `"${k}": 0`).join(', ')}, "typ": "...", "warum": "..."}]}`;
    let j = null; const need = 400 + 260 * chunk.length;
    for (let attempt = 0; attempt < 2 && !(j && Array.isArray(j.figuren) && j.figuren.length); attempt++) {
      try { const raw = await callProvider(provider, sys, [{ role: 'user', content: 'Gib das JSON zurück.' }], 0.3, Math.max(need, taskBudget('draft', need)), { task: 'draft' }); j = parseJsonLoose(raw); if (!(j && Array.isArray(j.figuren))) lastErr = 'Antwort war kein lesbares JSON (' + String(raw || '').slice(0, 80) + ' …)'; }
      catch (e) { lastErr = e.message; j = null; }
    }
    if (!(j && Array.isArray(j.figuren))) { logEvent('msg', { role: 'system', text: 'Figuren einschätzen: ' + lastErr }); continue; }
    const names = chunk.map(x => x.v.name);
    j.figuren.forEach(r => {
      let x = Number.isFinite(+r.nr) && chunk[+r.nr - 1] ? chunk[+r.nr - 1] : null;
      if (!x) { const nm = matchSpeakerName(r.name, names); x = chunk.find(c => c.v.name === nm); } if (!x) return;
      const cl = n => Math.max(-1, Math.min(1, (Number(n) || 0) / 100)), typ = AXIS_TYPE_KEY[String(r.typ || '').toLowerCase()] ? String(r.typ).toLowerCase() : null;
      const d = {}; Object.keys(CM_DIMS).forEach(k => d[k] = cl(r[k]));
      all[x.f.id] = { name: x.v.name, sig: figSig(x.v), d, top: typ || 'unbestimmt', why: String(r.warum || '').slice(0, 200), t: Date.now() }; ok++;
    });
    safeSet('companion_axes', JSON.stringify(all));
  }
  if (ok) logEvent('msg', { role: 'system', text: `Figuren eingeschätzt (KI): ${ok} - ` + list.map(x => { const e = all[x.f.id]; return e ? `${x.v.name} ${e.top} (` + Object.keys(CM_DIMS).map(k => k + ' ' + Math.round(e.d[k] * 100)).join(', ') + ')' : ''; }).filter(Boolean).join('; ') });
  rateFigures.lastErr = ok ? '' : lastErr;
  return ok;
}
const CM_DIMS = {
  wild: ['zart', 'wild', 'sehr zart, langsam, innig', 'sehr wild, drängend, hart, gierig'],
  fuehrt: ['lässt sich führen', 'führt', 'lässt sich führen, hingebungsvoll, devot', 'führt, bestimmt, dominant'],
  verspielt: ['ernst', 'verspielt', 'ernst, intensiv, kaum Scherze', 'verspielt, frech, albern, neckt ständig'],
  gefuehl: ['kühl', 'gefühlvoll', 'kühl, distanziert, eher körperlich', 'gefühlvoll, anhänglich, sucht Nähe und Bindung'],
  erfahren: ['neugierig', 'erfahren', 'eine erwachsene Frau, die vieles noch nicht ausprobiert hat und neugierig darauf ist, es mit Til zum ersten Mal zu entdecken', 'sehr erfahren, abgebrüht, weiß genau, was sie will'],
  kink: ['klassisch', 'Fetisch', 'klassisch, ohne besondere Vorlieben', 'ausgeprägte Fetische/Kinks, die die Handlung prägen'],
  laut: ['leise', 'laut & derb', 'leise, flüsternd, wenige Worte', 'laut, redselig, derbe Worte, Dirty Talk'],
  ungeduldig: ['geduldig', 'ungeduldig', 'sehr geduldig, zögert gern hinaus', 'ungeduldig, will sofort mehr'],
};
const CM_VIEWS = [
  { id: 'dyn', name: 'Dynamik', x: 'wild', y: 'fuehrt' },
  { id: 'ton', name: 'Ton & Nähe', x: 'verspielt', y: 'gefuehl' },
  { id: 'spiel', name: 'Spielart', x: 'kink', y: 'erfahren' },
  { id: 'worte', name: 'Worte & Tempo', x: 'laut', y: 'ungeduldig' },
  { id: 'sim', name: 'Ähnlichkeit' },
];
const CM_COLORS = { führend: '#d9b26b', zärtlich: '#f2a7c3', neckend: '#8fd3ff', wild: '#ff6a5a', hingebungsvoll: '#b9a6ff' };
function charMapData() {
  return figureArchive.map(f => ({ f, v: latestVersion(f) })).filter(x => x.v && !x.v.isUser && !x.v.isNarrator).map(x => {
    const ax = axesFor(Object.assign({ figureId: x.f.id }, x.v));
    if (ax) return Object.assign(x, { d: ax.d, x: ax.d.wild, y: ax.d.fuehrt, top: ax.top, why: ax.why, ai: true });
    const sc = deviceStyleScores(x.v), tot = Math.max(1, sc.control + sc.tender + sc.tease + sc.urge + sc.follow);
    const wx = Math.max(-1, Math.min(1, (sc.urge + sc.tease * 0.6 - sc.tender) / Math.max(4, tot * 0.8)));   // zart ← → wild
    const wy = Math.max(-1, Math.min(1, (sc.control - sc.follow - sc.tender * 0.3) / Math.max(4, tot * 0.8)));   // folgt ↓ ↑ führt
    const top = Object.entries({ führend: sc.control, zärtlich: sc.tender, neckend: sc.tease, wild: sc.urge, hingebungsvoll: sc.follow }).sort((a, b) => b[1] - a[1])[0];
    const d = {}; Object.keys(CM_DIMS).forEach(k => d[k] = 0); d.wild = wx; d.fuehrt = wy; d.verspielt = Math.min(1, sc.tease / 6); d.ungeduldig = Math.min(1, sc.urge / 6);
    return Object.assign(x, { sc, d, x: wx, y: wy, top: top[1] > 0 ? top[0] : 'unbestimmt' });
  });
}
const cmDist = (a, b) => Math.sqrt(Object.keys(CM_DIMS).reduce((t, k) => t + Math.pow((a.d[k] || 0) - (b.d[k] || 0), 2), 0));
// Ähnlichkeit: alle Merkmale auf zwei Hauptachsen gebracht (PCA), Grüppchen nach Abstand, nächste Paare und größte Gegensätze
function cmSimilarity(D) {
  const K = Object.keys(CM_DIMS), n = D.length, mean = K.map(k => D.reduce((t, d) => t + (d.d[k] || 0), 0) / Math.max(1, n));
  const X = D.map(d => K.map((k, i) => (d.d[k] || 0) - mean[i]));
  const cov = K.map((_, a) => K.map((__, b) => X.reduce((t, r) => t + r[a] * r[b], 0) / Math.max(1, n - 1)));
  const eig = (M, not) => { let v = K.map((_, i) => Math.sin(i + 1.3)); for (let it = 0; it < 80; it++) { let w = M.map(r => r.reduce((t, x, j) => t + x * v[j], 0)); if (not) { const dot = w.reduce((t, x, j) => t + x * not[j], 0); w = w.map((x, j) => x - dot * not[j]); } const nr = Math.hypot(...w) || 1; v = w.map(x => x / nr); } return v; };
  const e1 = eig(cov), e2 = eig(cov, e1), P = X.map(r => [r.reduce((t, x, j) => t + x * e1[j], 0), r.reduce((t, x, j) => t + x * e2[j], 0)]);
  const mx = Math.max(0.01, ...P.map(p => Math.max(Math.abs(p[0]), Math.abs(p[1]))));
  const axName = e => { const o = K.map((k, j) => [k, e[j]]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 2); return [o.map(([k, w]) => CM_DIMS[k][w < 0 ? 1 : 0]).join(', '), o.map(([k, w]) => CM_DIMS[k][w < 0 ? 0 : 1]).join(', ')]; };
  const pairs = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) pairs.push({ a: D[i], b: D[j], dist: cmDist(D[i], D[j]) });
  const avg = pairs.reduce((t, p) => t + p.dist, 0) / Math.max(1, pairs.length);
  // Grüppchen: Single-Link, wer näher als die Hälfte des Durchschnitts liegt, gehört zusammen
  // vollständige Verknüpfung: in ein Grüppchen kommt nur, wer ALLEN darin nahe ist (vorher reihte die Kette 16 Figuren aneinander)
  let groups = D.map(d => [d]); const thr = avg * 0.55;
  for (;;) { let best = null; for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) { let m = 0; groups[i].forEach(a => groups[j].forEach(b => { m = Math.max(m, cmDist(a, b)); })); if (m < thr && (!best || m < best.m)) best = { i, j, m }; } if (!best) break; groups[best.i] = groups[best.i].concat(groups[best.j]); groups.splice(best.j, 1); }
  const clusters = groups.filter(c => c.length > 1).map(c => ({ members: c, share: K.map(k => [k, c.reduce((t, d) => t + (d.d[k] || 0), 0) / c.length]).filter(([, m]) => Math.abs(m) >= 0.4).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 3).map(([k, m]) => CM_DIMS[k][m < 0 ? 0 : 1]) }));
  const sorted = pairs.slice().sort((a, b) => a.dist - b.dist);
  return { pos: P.map(p => [p[0] / mx, p[1] / mx]), axX: axName(e1), axY: axName(e2), clusters, close: sorted.filter(p => p.dist < avg * 0.6).slice(0, 3), far: sorted.slice(-3).reverse(), avg };
}
// ---------- Beziehungen zwischen Figuren: festlegen, aus Beschreibungen übernehmen, vorschlagen lassen ----------
const REL_FIELDS = ['notes', 'styleExamples', 'signature', 'core', 'intimate'];
function relMentions() {
  // Figuren, deren Texte eine andere Figur beim Namen nennen - das ließ früher Abwesende mitreden
  const figs = figureArchive.filter(f => { const v = latestVersion(f); return v && !v.isUser && !v.isNarrator && v.name; }), out = [];
  figs.forEach(f => { const v = latestVersion(f);
    figs.forEach(g => { if (g === f) return; const first = latestVersion(g).name.split(' ')[0]; if (first.length < 3 || first.toLowerCase() === v.name.split(' ')[0].toLowerCase()) return;
      const re = new RegExp('(?:^|[^A-Za-zÄÖÜäöüßÀ-ÿ])' + first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-zäöüßà-ÿ])');
      const fields = REL_FIELDS.filter(k => re.test(String(v[k] || ''))); if (fields.length) out.push({ f, g, first, fields, re }); }); });
  return out;
}
function relExtract(m) {
  // Sätze mit dem Namen der anderen aus den Feldern lösen; Rückgabe: Text für die Beziehung + bereinigte Felder
  const v = latestVersion(m.f), taken = [], clean = {};
  m.fields.forEach(k => { const parts = String(v[k] || '').split(/(?<=[.!?…])\s+|\n/); const keep = []; parts.forEach(ps => { if (m.re.test(ps)) taken.push(ps.trim()); else keep.push(ps); }); clean[k] = keep.join(k === 'styleExamples' || k === 'core' ? '\n' : ' ').replace(/[ \t]+\n/g, '\n').trim(); });
  return { text: taken.length ? (v.name.split(' ')[0] + ': ' + taken.join(' ')).slice(0, 400) : '', clean };
}
async function relSuggest() {
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  const pool = figureArchive.map(f => ({ f, v: latestVersion(f) })).filter(x => x.v && !x.v.isUser && !x.v.isNarrator).slice(0, 40);
  const have = relList().map(x => latestVersion(x.fa).name + ' & ' + latestVersion(x.fb).name);
  const motiv = v => ((String(v.core || '').match(/Motiv:[^\n|]*/i) || [''])[0]).slice(0, 120);
  const sys = `Erotische Rollenspiel-App für Erwachsene (alle über 21). Til spielt mit diesen Figuren - oft mit zwei oder drei gleichzeitig. Schlage 6 spannende BEZIEHUNGEN zwischen je zwei Figuren vor, die das Zusammenspiel mit Til lebendig machen: Freundinnen mit Insidern, heimlich verliebt, Rivalinnen, die sich um Til überbieten, Ex-Paar mit Restfunken, Mentorin und Neugierige, Komplizinnen … Wähle Paare, die sich ergänzen oder reiben (Gegensätze sind gut), keine Figur doppelt.
Figuren:
${pool.map(x => '- ' + x.v.name + ': ' + figureGist(x.v) + (motiv(x.v) ? ' | ' + motiv(x.v) : '')).join('\n')}
${have.length ? 'Gibt es schon (nicht noch einmal): ' + have.join(', ') : ''}
Je Vorschlag: "a", "b" (Namen genau aus der Liste), "art" (eines von: ${REL_KINDS.join(', ')}), "text" (1-2 Sätze: wie sie miteinander umgehen, wenn beide bei Til sind - Ton, Gesten, ein Ritual oder Insider, was zwischen ihnen knistert).
Antworte NUR als JSON: {"vorschlaege": [{"a": "...", "b": "...", "art": "...", "text": "..."}]}`;
  const j = parseJsonLoose(await callProvider(provider, sys, [{ role: 'user', content: 'Gib das JSON zurück.' }], 0.9, Math.max(1200, taskBudget('draft', 1200)), { task: 'draft' }));
  const names = pool.map(x => x.v.name);
  return ((j && j.vorschlaege) || []).map(r => ({ fa: figureByName(matchSpeakerName(r.a, names)), fb: figureByName(matchSpeakerName(r.b, names)), kind: REL_KINDS.includes(r.art) ? r.art : String(r.art || '').slice(0, 40), text: String(r.text || '').slice(0, 400) })).filter(x => x.fa && x.fb && x.fa !== x.fb && x.text);
}
function openRelations(focusId, suggestions) {
  const old = document.getElementById('relView'), keep = old ? old.scrollTop : 0; if (old) old.remove();
  const figs = figureArchive.map(f => ({ f, v: latestVersion(f) })).filter(x => x.v && !x.v.isUser && !x.v.isNarrator).sort((a, b) => a.v.name.localeCompare(b.v.name));
  if (figs.length < 2) { showToast('Dafür braucht es mindestens zwei Figuren'); return; }
  const L = relList().filter(x => !focusId || x.fa.id === focusId || x.fb.id === focusId), M = relMentions().filter(m => !focusId || m.f.id === focusId || m.g.id === focusId);
  const v = document.createElement('div'); v.id = 'relView';
  v.style.cssText = 'position:fixed; inset:0; z-index:3001; background:#0c080a; color:#fff; overflow:auto; padding:calc(env(safe-area-inset-top,0px) + 14px) 16px 28px; font-size:14px;';
  const opt = (sel) => figs.map(x => `<option value="${x.f.id}"${x.f.id === sel ? ' selected' : ''}>${esc(x.v.name)}</option>`).join('');
  const nm = f => esc(latestVersion(f).name), av = f => `<span style="display:inline-block; width:26px; height:26px; border-radius:50%; overflow:hidden; vertical-align:middle;">${avaHtml(latestVersion(f).name, latestVersion(f).image)}</span>`;
  const focusName = focusId ? nm(figureArchive.find(f => f.id === focusId)) : '';
  v.innerHTML = `<div style="display:flex; align-items:center; gap:10px;"><h2 style="margin:0; flex:1; font-size:22px;">💞 Beziehungen${focusName ? ' · ' + focusName : ''}</h2><button type="button" class="btn-secondary rv-x" style="width:44px; height:44px; padding:0;">✕</button></div>
    <p class="hint" style="margin:6px 0 12px;">Gilt nur, wenn beide im selben Gespräch sind - dann spielen sie die Beziehung aus. Wer nicht dabei ist, redet nicht mit.${focusId ? ' · <a href="#" class="rv-all" style="color:var(--gold);">alle Figuren zeigen</a>' : ''}</p>
    <div style="border:1px solid rgba(255,255,255,0.14); border-radius:14px; padding:12px; margin-bottom:14px;">
      <div style="display:flex; gap:8px;"><select class="rv-a" style="flex:1; min-width:0;">${opt(focusId || figs[0].f.id)}</select><select class="rv-b" style="flex:1; min-width:0;">${opt(figs.find(x => x.f.id !== (focusId || figs[0].f.id)).f.id)}</select></div>
      <select class="rv-k" style="width:100%; margin-top:8px;"><option value="">Art der Beziehung …</option>${REL_KINDS.map(k => `<option>${esc(k)}</option>`).join('')}</select>
      <textarea class="rv-t" style="width:100%; min-height:70px; margin-top:8px;" placeholder="Wie gehen sie miteinander um, wenn beide bei dir sind? Ton, Gesten, Insider, was zwischen ihnen knistert …"></textarea>
      <div style="display:flex; gap:8px; margin-top:8px;"><button type="button" class="btn-primary rv-save" style="flex:1;">Beziehung sichern</button><button type="button" class="btn-secondary rv-sug" style="flex:1;">✨ Vorschläge</button></div>
    </div>
    <div class="rv-sugl"></div>
    <h3 style="font-size:16px; margin:10px 0 6px;">Festgelegt (${L.length})</h3>
    <div class="rv-list">${L.length ? '' : '<p class="hint">Noch keine.</p>'}</div>
    ${M.length ? `<h3 style="font-size:16px; margin:18px 0 6px;">In Beschreibungen erwähnt (${M.length})</h3><p class="hint" style="margin:0 0 6px;">Diese Figuren nennen eine andere beim Namen - dadurch tauchte die andere manchmal auf, obwohl sie nicht dabei war. „Übernehmen" verschiebt die Sätze in eine Beziehung und nimmt sie aus der Beschreibung (neue Version, die alte bleibt).</p><div class="rv-men"></div><button type="button" class="btn-secondary rv-menall" style="width:100%; margin-top:6px;">Alle übernehmen</button>` : ''}`;
  document.body.appendChild(v); v.scrollTop = keep;
  v.querySelector('.rv-x').onclick = () => v.remove();
  const all = v.querySelector('.rv-all'); if (all) all.onclick = (e) => { e.preventDefault(); openRelations(); };
  const A = v.querySelector('.rv-a'), B = v.querySelector('.rv-b'), K = v.querySelector('.rv-k'), T = v.querySelector('.rv-t');
  const fill = () => { const fa = figureArchive.find(f => f.id === A.value), fb = figureArchive.find(f => f.id === B.value); const r = fa && fb ? relGet(fa, fb) : null; K.value = r && REL_KINDS.includes(r.kind) ? r.kind : ''; T.value = r ? r.text || '' : ''; };
  A.onchange = fill; B.onchange = fill; fill();
  v.querySelector('.rv-save').onclick = () => { const fa = figureArchive.find(f => f.id === A.value), fb = figureArchive.find(f => f.id === B.value); if (!fa || !fb || fa === fb) { showToast('Zwei verschiedene Figuren wählen', true); return; } if (!K.value && !T.value.trim()) { showToast('Art oder Beschreibung angeben', true); return; } relSet(fa, fb, { kind: K.value, text: T.value.trim(), by: 'du' }); showToast('Beziehung gesichert'); openRelations(focusId); };
  const list = v.querySelector('.rv-list');
  L.forEach(x => { const row = document.createElement('div'); row.style.cssText = 'padding:10px 0; border-bottom:1px solid rgba(255,255,255,0.08);';
    row.innerHTML = `<div style="display:flex; align-items:center; gap:6px;">${av(x.fa)}${av(x.fb)}<b style="flex:1;">${nm(x.fa)} & ${nm(x.fb)}</b><button type="button" class="btn-secondary rv-e" style="height:32px; padding:0 10px;">✎</button><button type="button" class="btn-secondary rv-d" style="height:32px; padding:0 10px;">🗑</button></div><div style="margin-top:4px; opacity:0.9;">${x.r.kind ? '<span style="color:var(--gold);">' + esc(x.r.kind) + '</span> · ' : ''}${esc(x.r.text || '')}${x.r.by && x.r.by !== 'du' ? ` <span style="opacity:0.55;">(${esc(x.r.by)})</span>` : ''}</div>`;
    row.querySelector('.rv-e').onclick = () => { A.value = x.fa.id; B.value = x.fb.id; fill(); v.scrollTo({ top: 0, behavior: 'smooth' }); };
    row.querySelector('.rv-d').onclick = () => { if (!confirm(`Beziehung ${latestVersion(x.fa).name} & ${latestVersion(x.fb).name} löschen?`)) return; const R = relations(); delete R[x.key]; safeSet('companion_relations', JSON.stringify(R)); openRelations(focusId); };
    list.appendChild(row); });
  const takeOver = (m) => { const { text, clean } = relExtract(m); if (!text) return false; const c = characterFromVersion(m.f); Object.assign(c, clean); storeCharacterVersion(c, true); saveArchive(); characters = characters.map(ch => ch.figureId === m.f.id ? Object.assign(ch, clean) : ch);
    const old = relGet(m.f, m.g) || {}; relSet(m.f, m.g, { kind: old.kind || '', text: [old.text, text].filter(Boolean).join(' ').slice(0, 600), by: old.by || 'du' }); return true; };
  const men = v.querySelector('.rv-men');
  if (men) { M.forEach(m => { const row = document.createElement('div'); row.style.cssText = 'padding:8px 0; border-bottom:1px solid rgba(255,255,255,0.08);'; const prev = relExtract(m).text;
      row.innerHTML = `<div><b>${nm(m.f)}</b> nennt <b>${nm(m.g)}</b> <span style="opacity:0.6;">(${m.fields.map(k => ({ notes: 'Notizen', styleExamples: 'Tonfall', signature: 'Markenzeichen', core: 'Kern', intimate: 'Intimes' })[k] || k).join(', ')})</span></div><div style="opacity:0.8; font-size:13px; margin:3px 0;">„${esc(prev.slice(0, 220))}${prev.length > 220 ? ' …' : ''}"</div><button type="button" class="btn-secondary rv-take" style="height:34px; padding:0 12px;">Übernehmen</button>`;
      row.querySelector('.rv-take').onclick = () => { if (takeOver(m)) { showToast('Übernommen'); openRelations(focusId); } }; men.appendChild(row); });
    v.querySelector('.rv-menall').onclick = () => { if (!confirm(`${M.length} Erwähnungen in Beziehungen verschieben und aus den Beschreibungen nehmen?`)) return; let n = 0; relMentions().filter(m => !focusId || m.f.id === focusId || m.g.id === focusId).forEach(m => { if (takeOver(m)) n++; }); showToast(n + ' übernommen'); openRelations(focusId); }; }
  const sl = v.querySelector('.rv-sugl');
  const showSug = (S) => { sl.innerHTML = S.length ? '<h3 style="font-size:16px; margin:4px 0 6px;">Vorschläge</h3>' : ''; S.forEach((x, i) => { const row = document.createElement('div'); row.style.cssText = 'padding:8px 0; border-bottom:1px solid rgba(255,255,255,0.08);';
      row.innerHTML = `<div style="display:flex; align-items:center; gap:6px;">${av(x.fa)}${av(x.fb)}<b style="flex:1;">${nm(x.fa)} & ${nm(x.fb)}</b><button type="button" class="btn-primary rv-ok" style="height:32px; padding:0 12px; width:auto;">Übernehmen</button></div><div style="margin-top:4px;"><span style="color:var(--gold);">${esc(x.kind)}</span> · ${esc(x.text)}</div>`;
      row.querySelector('.rv-ok').onclick = () => { relSet(x.fa, x.fb, { kind: x.kind, text: x.text, by: 'du' }); S.splice(i, 1); openRelations(focusId, S); }; sl.appendChild(row); }); };
  if (suggestions) showSug(suggestions);
  v.querySelector('.rv-sug').onclick = async (e) => { const b = e.currentTarget; b.disabled = true; b.textContent = '✨ Denke nach …'; try { const S = await relSuggest(); showSug(S); if (!S.length) showToast('Keine Vorschläge bekommen', true); } catch (err) { showToast('Vorschläge gingen nicht: ' + err.message, true); } b.disabled = false; b.textContent = '✨ Vorschläge'; };
}
// ======================= 🧩 LÜCKEN FÜLLEN =======================
// 5.51: Schaut alle Figuren durch, findet Bereiche, die noch keine abdeckt (Charakter, Hintergrund, Vorlieben), und erstellt dafür neue.
// Zwei Blicke: gerechnet aus der Charakter-Karte (welche Mischung der acht Merkmale fehlt) und gelesen von der KI (welche Themen fehlen).
function gapProfiles(D, count, rnd) {
  const r = rnd || Math.random, K = Object.keys(CM_DIMS); if (D.length < 3) return [];
  // Merkmale, bei denen sich fast alle auf einer Seite drängen: die leere Seite wird bevorzugt
  const lean = Object.fromEntries(K.map(k => [k, D.reduce((t, d) => t + (d.d[k] || 0), 0) / D.length])), punkte = D.map(d => ({ d: d.d })), out = [];
  for (let n = 0; n < count; n++) {
    let best = null;
    for (let i = 0; i < 400; i++) { const d = Object.fromEntries(K.map(k => [k, (r() < 0.5 - lean[k] * 0.5 ? 1 : -1) * (0.45 + r() * 0.45)])), s = Math.min(...punkte.map(p => cmDist(p, { d }))); if (!best || s > best.s) best = { d, s }; }
    punkte.push(best);
    const top = K.map(k => ({ k, w: Math.abs(best.d[k] - lean[k]) })).sort((a, b) => b.w - a.w).slice(0, 4).map(x => x.k);
    out.push({ d: best.d, text: top.map(k => CM_DIMS[k][best.d[k] > 0 ? 3 : 2]).join('; '), kurz: top.slice(0, 3).map(k => CM_DIMS[k][best.d[k] > 0 ? 1 : 0]).join(', ') });
  }
  return out;
}
const GAP_ARTEN = ['Charakter', 'Vorliebe', 'Beruf & Welt', 'Herkunft', 'Wesen', 'Alter & Lebensphase', 'Rolle zu dir'];
async function gapScan(onStep) {
  const step = onStep || (() => {}), offen = charMapData().filter(d => !d.ai);
  if (offen.length) { step(`Figuren einschätzen … 0/${offen.length}`); try { await rateFigures(offen.map(d => ({ f: d.f, v: d.v })), (i, n) => step(`Figuren einschätzen … ${Math.min(n, i + 6)}/${n}`)); } catch (e) { quietErr(e); } }
  const D = charMapData(), prof = gapProfiles(D.filter(d => d.ai), 4), frau = D.filter(d => d.v.gender === 'weiblich').length, zeile = (c, re) => (String(c || '').match(re) || [''])[0].trim();
  step('Lücken suchen …');
  const sys = `Du prüfst die Figurensammlung einer privaten Rollenspiel-App für Erwachsene. Finde heraus, welche Bereiche die Figuren abdecken und wo blinde Flecken sind.
FIGUREN (${D.length}):
${D.map(d => `- ${d.v.name}: ${figureGist(d.v)}${isMagicalFigure(d.v) ? ' · kein Mensch' : ''}; ${[zeile(d.v.core, /Motiv:[^\n|]*/i), zeile(d.v.core, /(Vorlieben|Fetisch)[^:\n]*:[^\n|]*/i)].filter(Boolean).join(' · ').slice(0, 260)}; ${cleanNotes(d.v.notes, d.v.name).notes.slice(0, 220)}`).join('\n')}
${prof.length ? `\nGERECHNET fehlen diese Mischungen im Wesen:\n${prof.map((p, i) => `${i + 1}. ${p.text}`).join('\n')}\nVerbinde sie mit den Themen, die du findest - so füllt eine neue Figur gleich zwei Lücken.\n` : ''}
Schau auf: Charakter und Temperament, Vorlieben und Fetische, Beruf und Lebenswelt, Herkunft, Wesen (Mensch oder Fantasie), Lebensphase, Rolle gegenüber Til.
"abgedeckt": 5-8 Bereiche, die gut besetzt sind, mit den Namen dazu. "luecken": genau 8 Bereiche, die KEINE oder höchstens eine Figur abdeckt - verschiedene Arten, darunter mindestens zwei Vorlieben. Je Lücke:
- "bereich": 2-5 Wörter
- "art": eines von ${GAP_ARTEN.join(', ')}
- "warum": ein kurzer Satz, was bisher fehlt
- "idee": 2-3 Sätze Vorgabe für eine neue, eigenständige Figur, die genau das ausfüllt: wer sie ist, wie sie tickt, was sie besonders macht. Kein Name.
Grenzen: jede Figur ist mindestens ${MIN_AGE} und eindeutig erwachsen, alles geschieht einvernehmlich, keine realen Personen, nichts Schulisches oder Familiäres.${D.length && frau / D.length > 0.7 ? ' Die Sammlung besteht aus Frauen - bleib dabei.' : ''}
Antworte NUR als JSON: {"abgedeckt": [{"bereich": "...", "namen": ["..."]}], "luecken": [{"bereich": "...", "art": "...", "warum": "...", "idee": "..."}]}`;
  let lücken = [], abgedeckt = [], why = 'die Antwort der KI war nicht lesbar';
  for (let k = 0; k < 2 && !lücken.length; k++) {
    let j = null; try { j = parseJsonLoose(await callProvider(localStorage.getItem('companion_llmProvider') || 'venice', sys, [{ role: 'user', content: 'Gib das JSON zurück.' }], 0.8, taskBudget('draft', 3500), { task: 'draft' })); } catch (e) { why = e.message; continue; }
    const s = x => String(x || '').trim(), seen = new Set();
    lücken = (j && Array.isArray(j.luecken) ? j.luecken : []).map(x => ({ bereich: s(x.bereich).slice(0, 60), art: GAP_ARTEN.includes(s(x.art)) ? s(x.art) : 'Charakter', warum: s(x.warum).slice(0, 200), idee: s(x.idee).slice(0, 700) }))
      .filter(x => x.bereich && x.idee.length >= 30 && !ageIssue({ notes: x.bereich + '. ' + x.idee }) && !seen.has(x.bereich.toLowerCase()) && seen.add(x.bereich.toLowerCase())).slice(0, 8);
    abgedeckt = (j && Array.isArray(j.abgedeckt) ? j.abgedeckt : []).map(x => ({ bereich: s(x.bereich).slice(0, 60), namen: (Array.isArray(x.namen) ? x.namen : []).map(s).filter(n => D.some(d => d.v.name === n || rvFirst(d.v.name) === n)).slice(0, 5) })).filter(x => x.bereich && x.namen.length).slice(0, 8);
  }
  if (!lücken.length) throw new Error(why);
  logEvent('msg', { role: 'system', text: `🧩 Lücken gefunden: ${lücken.map(x => x.bereich).join(' · ')}` });
  return { n: D.length, abgedeckt, lücken, prof };
}
// Neue Figur für eine Lücke. Bild, Kern, Markenzeichen, Stimme und Vorstellung richtet die App danach von selbst ein (setupNewFigure).
async function gapCreate(x) {
  const idee = `${x.idee}\nDiese Figur füllt eine Lücke in der Sammlung: ${x.bereich} (${x.art}). ${x.warum} Das soll man ihr in Wesen, Vorlieben und Verhalten deutlich anmerken.`;
  const da = n => figureArchive.some(f => { const v = latestVersion(f); return v && !v.isUser && rvFirst(v.name).toLowerCase() === rvFirst(n).toLowerCase(); });
  let c = await draftFigure(idee, false, false);
  if (da(c.name)) c = await draftFigure(`${idee}\nDen Namen ${rvFirst(c.name)} gibt es schon - nimm einen anderen Vornamen.`, false, false);
  addFigureToArchive(c); saveArchive(); try { renderFigureList(); } catch (e) { quietErr(e); }
  return c.name;
}
const gap = { busy: false, stop: false, res: null };
function openGaps() {
  const wrap = sheetWrap('gapSheet', '🧩 Lücken füllen'), body = wrap.querySelector('.sheet-body') || wrap.querySelector('.sheet-panel');
  let box = body.querySelector('.gap-box'); if (!box) { box = document.createElement('div'); box.className = 'gap-box'; body.appendChild(box); }
  openSheet('gapSheet'); if (gap.busy) return;   // läuft noch: Stand einfach wieder zeigen
  const start = async () => {
    if (!charMapData().length) { box.innerHTML = '<p>Erst ein paar Figuren anlegen.</p>'; return; }
    gap.busy = true; box.innerHTML = '<p class="hint gap-st" style="text-align:center; padding:30px 0;">Schaue alle Figuren durch …</p>';
    try { gap.res = await gapScan(t => { const e = box.querySelector('.gap-st'); if (e) e.textContent = t; }); gap.busy = false; zeig(); }
    catch (e) { gap.busy = false; box.innerHTML = `<p>Das ging nicht: ${esc(e.message)}</p><button type="button" class="btn-secondary gap-neu" style="width:100%;">Nochmal versuchen</button>`; box.querySelector('.gap-neu').onclick = start; }
  };
  const zeig = () => {
    const G = gap.res;
    box.innerHTML = `<p class="hint">${G.n} Figuren angeschaut. Wähle, welche Lücken eine neue Figur füllen soll.</p>
      ${G.abgedeckt.length ? `<details style="margin:0 0 12px;"><summary style="cursor:pointer; font-size:14px;">Schon gut besetzt (${G.abgedeckt.length})</summary>${G.abgedeckt.map(a => `<p class="hint" style="margin:6px 0;"><b>${esc(a.bereich)}</b>: ${esc(a.namen.join(', '))}</p>`).join('')}</details>` : ''}
      ${G.lücken.map((x, i) => `<div style="margin:0 0 12px;"><label style="display:flex; gap:10px; align-items:flex-start; margin:0; font-weight:normal;"><input type="checkbox" data-i="${i}"${i < 3 && !x.done ? ' checked' : ''}${x.done ? ' disabled' : ''} style="width:auto; margin-top:4px;"><span><b>${esc(x.bereich)}</b> <span class="hint">· ${esc(x.art)}</span><br><span class="hint">${esc(x.warum)}</span><br><span style="font-size:13.5px; line-height:1.45;">${esc(x.idee)}</span></span></label><span class="gap-res" style="display:block; margin-left:28px; color:var(--gold);">${x.done ? '✓ ' + esc(x.done) : ''}</span></div>`).join('')}
      <button type="button" class="btn-primary gap-go" style="width:100%; margin-top:6px;"></button>
      <p class="hint" style="margin:8px 0;">Jede neue Figur wird ganz eingerichtet: Profilbild und Bilder (Venice-Guthaben), Charakterkern, Markenzeichen, Stimme und Vorstellung. Das läuft danach im Hintergrund.</p>
      <button type="button" class="btn-secondary gap-neu" style="width:100%;">🔄 Neu durchschauen</button>`;
    const go = box.querySelector('.gap-go'), wahl = () => [...box.querySelectorAll('input[data-i]:checked:not(:disabled)')].map(c => +c.dataset.i);
    const paint = () => { const n = wahl().length; go.textContent = n === 1 ? '1 Figur erstellen' : `${n} Figuren erstellen`; go.disabled = !n; };
    box.querySelectorAll('input[data-i]').forEach(c => { c.onchange = paint; }); paint();
    box.querySelector('.gap-neu').onclick = () => { if (!gap.busy) start(); };
    go.onclick = async () => {
      if (gap.busy) { gap.stop = true; go.textContent = 'Hält nach dieser Figur an …'; return; }
      const L = wahl(); gap.busy = true; gap.stop = false; let ok = 0; box.querySelectorAll('input[data-i], .gap-neu').forEach(c => { c.disabled = true; });
      for (let k = 0; k < L.length && !gap.stop; k++) {
        const x = G.lücken[L[k]], out = box.querySelectorAll('.gap-res')[L[k]]; go.textContent = `Erstelle ${k + 1}/${L.length} - tippen hält an`; out.textContent = '… entsteht';
        try { x.done = await gapCreate(x); ok++; out.textContent = '✓ ' + x.done; } catch (e) { out.textContent = '✗ ' + e.message; }
      }
      gap.busy = false; box.querySelectorAll('input[data-i]').forEach(c => { const d = G.lücken[+c.dataset.i].done; c.disabled = !!d; if (d) c.checked = false; }); box.querySelector('.gap-neu').disabled = false; paint();
      if (ok) showToast(`${ok === 1 ? 'Eine neue Figur' : ok + ' neue Figuren'} erstellt - Bild, Stimme und Markenzeichen entstehen im Hintergrund`);
    };
  };
  if (gap.res) zeig(); else start();
}
function openCharMap(noRate, viewId) {
  const D = charMapData(); if (!D.length) { showToast('Noch keine Figuren'); return; }
  let vid = viewId || localStorage.getItem('companion_cmView') || 'dyn'; if (!CM_VIEWS.some(w => w.id === vid)) vid = 'dyn';
  const VW = CM_VIEWS.find(w => w.id === vid), anyAi = D.some(d => d.ai);
  const sim = vid === 'sim' ? cmSimilarity(D) : null;
  const P = D.map((d, i) => sim ? sim.pos[i] : [d.d[VW.x] || 0, d.d[VW.y] || 0]);
  const L = sim ? { l: sim.axX[0], r: sim.axX[1], b: sim.axY[0], t: sim.axY[1] } : { l: CM_DIMS[VW.x][0], r: CM_DIMS[VW.x][1], b: CM_DIMS[VW.y][0], t: CM_DIMS[VW.y][1] };
  let pd = 0, n = 0; for (let i = 0; i < D.length; i++) for (let j = i + 1; j < D.length; j++) { pd += Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1]); n++; } const spread = n ? pd / n : 0;
  const quad = {}; [[L.t, L.r], [L.t, L.l], [L.b, L.r], [L.b, L.l]].forEach(([a, b]) => quad[a + ' & ' + b] = []);
  D.forEach((d, i) => quad[(P[i][1] >= 0 ? L.t : L.b) + ' & ' + (P[i][0] >= 0 ? L.r : L.l)].push(d.v.name.split(' ')[0]));
  const empty = sim ? [] : Object.entries(quad).filter(([, k]) => !k.length).map(([q]) => q), verdict = spread < 0.35 ? 'eine Blase - viele ähneln sich' : spread < 0.7 ? 'gemischt' : 'ein wilder Mix';
  const old = document.getElementById('charMap'), keepScroll = old ? old.scrollTop : 0; if (old) old.remove();
  const v = document.createElement('div'); v.id = 'charMap';
  v.style.cssText = 'position:fixed; inset:0; z-index:3000; background:#0c080a; color:#fff; overflow:auto; padding:calc(env(safe-area-inset-top,0px) + 14px) 16px 24px;';
  const S = Math.min(window.innerWidth - 32, 420);
  const tab = w => `<button type="button" class="cm-tab" data-v="${w.id}" style="flex:0 0 auto; height:34px; padding:0 12px; border-radius:17px; font-size:13px; border:1px solid ${w.id === vid ? 'var(--gold)' : 'rgba(255,255,255,0.18)'}; background:${w.id === vid ? 'rgba(217,178,107,0.18)' : 'transparent'}; color:#fff; cursor:pointer; position:relative; z-index:2; touch-action:manipulation;">${w.name}</button>`;
  v.innerHTML = `<div style="display:flex; align-items:center; gap:10px;"><h2 style="margin:0; flex:1; font-size:22px;">🗺️ Charakter-Karte</h2><button type="button" class="btn-secondary cm-x" style="width:44px; height:44px; padding:0;">✕</button></div>
    <div style="display:flex; gap:6px; overflow-x:auto; margin:10px -16px 6px; padding:0 16px 4px; scrollbar-width:none;">${CM_VIEWS.map(tab).join('')}<button type="button" class="cm-rel" style="flex:0 0 auto; height:34px; padding:0 12px; border-radius:17px; font-size:13px; border:1px solid rgba(255,255,255,0.18); background:transparent; color:#fff; cursor:pointer;">💞 Beziehungen</button></div>
    <p class="hint" style="margin:6px 0 4px;">${D.length} Figuren · ${sim ? 'alle acht Merkmale zusammen - nah = ähnlich' : `Verteilung: <b>${verdict}</b>${empty.length ? ' · leer: ' + empty.join(', ') : ''}`}</p>
    <p class="hint cm-status" style="margin:0 0 10px;">${D.every(d => d.ai) ? 'Eingeschätzt von der KI aus dem ganzen Text jeder Figur · Figur antippen für Details · <a href="#" class="cm-redo" style="color:var(--gold);">neu einschätzen</a>' : anyAi ? 'Teils von der KI eingeschätzt, teils nur nach Stichwörtern (gestrichelt)' : 'Vorläufig nach Stichwörtern (gestrichelt) - in den anderen Ansichten stehen diese Figuren noch in der Mitte'}${D.every(d => d.ai) ? '' : ' · <a href="#" class="cm-redo" style="color:var(--gold);">jetzt von der KI einschätzen lassen</a>'}</p>
    <div class="cm-plot" style="position:relative; width:${S}px; height:${S}px; margin:0 auto; border:1px solid rgba(255,255,255,0.15); border-radius:14px; background:radial-gradient(circle at 50% 50%, rgba(255,255,255,0.05), transparent 70%);">
      <div style="position:absolute; left:50%; top:0; bottom:0; width:1px; background:rgba(255,255,255,0.12);"></div><div style="position:absolute; top:50%; left:0; right:0; height:1px; background:rgba(255,255,255,0.12);"></div>
      <span style="position:absolute; top:4px; left:50%; transform:translateX(-50%); font-size:11px; opacity:0.7; white-space:nowrap;">${esc(L.t)}</span><span style="position:absolute; bottom:4px; left:50%; transform:translateX(-50%); font-size:11px; opacity:0.7; white-space:nowrap;">${esc(L.b)}</span>
      <span style="position:absolute; left:6px; top:50%; transform:translateY(-120%); font-size:11px; opacity:0.7; max-width:30%;">${esc(L.l)}</span><span style="position:absolute; right:6px; top:50%; transform:translateY(-120%); font-size:11px; opacity:0.7; max-width:30%; text-align:right;">${esc(L.r)}</span>
    </div>
    <div class="cm-list" style="margin-top:12px; font-size:13.5px; line-height:1.5;"></div>
    <button type="button" class="btn-primary cm-sharp" style="width:100%; margin-top:12px;">✨ Ecken verstärken${sim ? ' - Doppelgänger auseinanderziehen' : ' - jede Figur deutlicher in ihre Richtung'}</button>
    <p class="hint" style="margin-top:6px;">${sim ? 'Schärft die Figuren, die sich zu sehr ähneln, so dass sie sich deutlich voneinander abheben.' : `Schärft jede Figur in ihre Richtung ${vid === 'dyn' ? '(zärtliche zärtlicher, führende bestimmter …)' : 'in dieser Ansicht (' + esc(L.l + ' / ' + L.r + ', ' + L.b + ' / ' + L.t) + ')'} und hebt sie von den anderen ab.`} Alte Versionen bleiben erhalten.</p>`;
  document.body.appendChild(v); v.scrollTop = keepScroll;
  v.querySelector('.cm-rel').onclick = () => openRelations();
  v.querySelectorAll('.cm-tab').forEach(b => b.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); safeSet('companion_cmView', b.dataset.v); openCharMap(true, b.dataset.v); }));
  const clusterOf = new Map(); if (sim) sim.clusters.forEach((c, k) => c.members.forEach(d => clusterOf.set(d, k)));
  const CL = ['#ffcf5a', '#7ee0b0', '#ff8fb3', '#8fb8ff', '#d39bff', '#ffa86b'];
  const plot = v.querySelector('.cm-plot'), used = [], BS = D.length > 20 ? 28 : D.length > 12 ? 32 : 36;
  D.forEach((d, i) => {
    let px = (P[i][0] * 0.42 + 0.5) * S, py = (0.5 - P[i][1] * 0.42) * S;
    for (let k = 0; k < 16 && used.some(([a, b]) => Math.hypot(a - px, b - py) < BS * 0.85); k++) { const ang = k * 2.4, rr = BS * 0.5 * (1 + k * 0.35); px = (P[i][0] * 0.42 + 0.5) * S + Math.cos(ang) * rr; py = (0.5 - P[i][1] * 0.42) * S + Math.sin(ang) * rr; }
    px = Math.max(BS / 2 + 2, Math.min(S - BS / 2 - 2, px)); py = Math.max(BS / 2 + 14, Math.min(S - BS / 2 - 16, py));
    used.push([px, py]);
    const col = sim ? (clusterOf.has(d) ? CL[clusterOf.get(d) % CL.length] : '#777') : (CM_COLORS[d.top] || '#888');
    const e = document.createElement('div'); e.title = d.v.name + ' - ' + d.top;
    const prof = d.ai ? ' · ' + Object.keys(CM_DIMS).map(k => `${CM_DIMS[k][d.d[k] < 0 ? 0 : 1]} ${Math.abs(Math.round(d.d[k] * 100))}`).filter((_, j) => Math.abs(d.d[Object.keys(CM_DIMS)[j]]) >= 0.35).join(', ') : '';
    e.onclick = () => showToast(d.v.name + ' - ' + d.top + (d.why ? ': ' + d.why : ' (nur nach Stichwörtern)') + prof);
    e.style.cssText = `cursor:pointer; position:absolute; left:${px - BS / 2}px; top:${py - BS / 2}px; width:${BS}px; height:${BS}px; border-radius:50%; overflow:hidden; border:2px ${d.ai ? 'solid' : 'dashed'} ${col};`;
    e.innerHTML = avaHtml(d.v.name, d.v.image); plot.appendChild(e);
    const lb = document.createElement('div'); lb.textContent = d.v.name.split(' ')[0]; lb.style.cssText = `position:absolute; left:${px - 30}px; top:${py + BS / 2 + 1}px; text-shadow:0 0 3px #000, 0 0 3px #000; width:60px; text-align:center; font-size:10px; opacity:0.85; pointer-events:none;`; plot.appendChild(lb);
  });
  const nm = d => esc(d.v.name.split(' ')[0]);
  let html = '';
  if (sim) {
    html += sim.clusters.length ? sim.clusters.map((c, k) => `<div><span style="color:${CL[k % CL.length]};">●</span> <b>${c.members.map(nm).join(', ')}</b>${c.share.length ? ' - alle ' + esc(c.share.join(', ')) : ''}</div>`).join('') : '<div>Keine Grüppchen - jede Figur steht für sich. 👍</div>';
    if (sim.close.length) html += `<div style="margin-top:8px;"><b>Fast Doppelgänger:</b> ${sim.close.map(p => nm(p.a) + ' & ' + nm(p.b)).join(' · ')}</div>`;
    html += `<div style="margin-top:4px;"><b>Größte Gegensätze</b> (spannend zusammen): ${sim.far.map(p => nm(p.a) + ' & ' + nm(p.b)).join(' · ')}</div>`;
  } else if (vid === 'dyn') {
    const groups = {}; D.forEach(d => (groups[d.top] = groups[d.top] || []).push(nm(d)));
    html = Object.entries(groups).map(([k, ns]) => `<div><b>${esc(k)}</b> (${ns.length}): ${ns.join(', ')}</div>`).join('');
  } else {
    html = Object.entries(quad).map(([q, ns]) => `<div><b>${esc(q)}</b> (${ns.length}): ${ns.length ? esc(ns.join(', ')) : '<i style="opacity:0.6;">niemand</i>'}</div>`).join('');
  }
  if (D.some(d => d.why)) html += `<details style="margin-top:8px;"><summary style="cursor:pointer;">Begründungen</summary>${D.filter(d => d.why).map(d => `<div style="margin-top:4px;"><b>${nm(d)}</b>${sim ? '' : ` (${esc(CM_DIMS[sim ? 'wild' : VW.x][1])} ${Math.round((d.d[VW ? VW.x : 'wild'] || 0) * 100)}, ${esc(CM_DIMS[VW.y][1])} ${Math.round((d.d[VW.y] || 0) * 100)})`}: ${esc(d.why)}</div>`).join('')}</details>`;
  v.querySelector('.cm-list').innerHTML = html;
  v.querySelector('.cm-x').onclick = () => v.remove();
  const rerate = async (list) => {
    const st = v.querySelector('.cm-status'); st.textContent = `KI liest ${list.length} Figur${list.length === 1 ? '' : 'en'} …`;
    const ok = await rateFigures(list, (i, n) => { st.textContent = `KI liest Figuren … ${Math.min(n, i + 10)}/${n}`; });
    if (!document.body.contains(v)) return;
    if (ok) openCharMap(true, vid); else st.textContent = 'Einschätzung ging nicht: ' + (rateFigures.lastErr || 'keine Antwort') + ' - Anzeige nach Stichwörtern';
  };
  const redo = v.querySelector('.cm-redo'); if (redo) redo.onclick = (ev) => { ev.preventDefault(); rerate(D.every(d => d.ai) ? D.map(d => ({ f: d.f, v: d.v })) : D.filter(d => !d.ai).map(d => ({ f: d.f, v: d.v }))); };
  const stale = D.filter(d => !d.ai).map(d => ({ f: d.f, v: d.v }));
  if (stale.length && !noRate && !openCharMap.tried) { openCharMap.tried = true; rerate(stale); }
  v.querySelector('.cm-sharp').onclick = async (ev) => {
    const DIR = { führend: 'Verstärke ihre führende, bestimmende Seite deutlich - sie gibt den Ton an, hat klare Regeln und eine Vorliebe für Kontrolle', zärtlich: 'Verstärke ihre zärtliche, hingebungsvolle Seite deutlich - langsam, innig, sehr aufmerksam', neckend: 'Verstärke ihre neckende, verspielte Seite deutlich - Spiele, Wetten, Überraschungen, freche Sprüche', wild: 'Verstärke ihre wilde, drängende Seite deutlich - ungeduldig, gierig, laut, sie will mehr', hingebungsvoll: 'Verstärke ihre hingebungsvolle Seite deutlich - sie lässt sich gern führen, genießt es, sich hinzugeben', unbestimmt: 'Gib ihr eine klare, eigene Richtung, die bei den anderen Figuren noch fehlt' + (empty.length ? ' (frei ist z. B.: ' + empty.join(', ') + ')' : '') };
    let todo;
    if (sim) {
      const set = new Set(); sim.close.forEach(p => set.add(p.b)); sim.clusters.forEach(c => c.members.slice(1).forEach(d => set.add(d)));
      todo = [...set].map(d => { const twin = D.filter(o => o !== d).sort((a, b) => cmDist(a, d) - cmDist(b, d))[0]; const diff = Object.keys(CM_DIMS).filter(k => Math.abs(twin.d[k] || 0) >= 0.3).slice(0, 3).map(k => CM_DIMS[k][(twin.d[k] || 0) < 0 ? 1 : 0]); return { d, hint: `Sie ähnelt ${twin.v.name} zu sehr. Mach sie deutlich anders${diff.length ? ' - eher ' + diff.join(', ') : ''}, mit eigenem Motiv und eigenen Vorlieben, ohne ihren Grundton zu verlieren` }; });
      if (!todo.length) { showToast('Keine Doppelgänger - nichts zu tun'); return; }
    } else if (vid === 'dyn') todo = D.map(d => ({ d, hint: DIR[d.top] }));
    else todo = D.map(d => { const sx = (d.d[VW.x] || 0), sy = (d.d[VW.y] || 0), parts = [Math.abs(sx) >= 0.2 ? CM_DIMS[VW.x][sx < 0 ? 0 : 1] : '', Math.abs(sy) >= 0.2 ? CM_DIMS[VW.y][sy < 0 ? 0 : 1] : ''].filter(Boolean); return { d, hint: parts.length ? `Verstärke deutlich, dass sie ${parts.join(' und ')} ist - spürbar in Sprache, Handlung und Vorlieben` : DIR.unbestimmt }; });
    const b = ev.currentTarget; if (!confirm(`${todo.length} Figur${todo.length === 1 ? '' : 'en'} schärfen?\n\n` + todo.map(t => '• ' + t.d.v.name).join('\n'))) return; b.disabled = true; let ok = 0;
    for (let i = 0; i < todo.length; i++) { b.textContent = `✨ Schärfe … ${i + 1}/${todo.length}`; const f = todo[i].d.f; try { const c = characterFromVersion(f); const core = await sharpenCharacter(c, todo[i].hint); if (core) { c.core = core; storeCharacterVersion(c, true); saveArchive(); characters = characters.map(x => x.figureId === f.id ? Object.assign(x, { core }) : x); ok++; } } catch (err) { quietErr(err); } }
    showToast(`${ok} von ${todo.length} Figuren geschärft`); openCharMap(false, vid);
  };
}
document.getElementById('deriveAllBtn').onclick = (e) => deriveAllFromPortraits(e.currentTarget);
// 5.12: Sprechproben erneuern - je Figur 3-4 saubere deutsche Beispielsätze in ihrem Ton (Forschungsbericht: Beispielzeilen
// sind der stärkste Stil-Anker gegen Fantasiewörter und Figuren, die alle gleich klingen). Vorher-nachher zum Abhaken.
async function samplesFor(c) {
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  const sys = `Hier ist eine Figur aus einem Rollenspiel zwischen Erwachsenen (alle volljährig). Schreibe 4 kurze Beispielsätze, wie SIE spricht - in ihrem eigenen Ton, mit ihren typischen Wendungen, Akzent oder Eigenheiten, ganz unterschiedlich (eine Frage, eine Neckerei, etwas Zärtliches, eine Ansage).
Regeln: einwandfreies, natürliches Deutsch (richtige Artikel, keine erfundenen Wörter, keine englischen Wörter, außer sie gehören ausdrücklich zu ihr), jeder Satz höchstens 18 Wörter, keine Kosenamen für Til, keine Beschreibungen in Klammern außer kurzen Lauten wie [lacht].
Die Figur:
${describeCharacter(c)}
Bisherige Sprechprobe (Ton übernehmen, Fehler nicht): ${String(c.styleExamples || '-').slice(0, 500)}
Antworte NUR mit den 4 Sätzen, jeder in einer eigenen Zeile, ohne Nummern und ohne Namen davor.`;
  const raw = await callProvider(provider, sys, [{ role: 'user', content: 'Die 4 Sätze.' }], 0.7, taskBudget('draft', 500), { task: 'draft' });
  const lines = String(raw || '').split(/\n+/).map(l => l.replace(/^\s*(\d+[.)]|[-*•]|„|")\s*/, '').replace(/["“”]\s*$/, '').trim()).filter(l => l.length > 8 && l.length < 220).slice(0, 4);
  return lines.length >= 3 ? lines.map(l => (typeof fixLine === 'function' ? fixLine(l) : l)).join('\n') : '';
}
document.getElementById('samplesAllBtn').onclick = async (e) => {
  const btn = e.currentTarget; if (btn.disabled) return;
  const list = figureArchive.filter(f => { const v = latestVersion(f); return v && !v.isUser && !v.isNarrator; });
  if (!list.length || !confirm(`Für ${list.length} Figuren neue Sprechproben schreiben lassen? Du siehst danach jede Änderung und entscheidest selbst (kostet ein paar Cent bei Venice).`)) return;
  btn.disabled = true; const res = [];
  for (let i = 0; i < list.length; i++) {
    btn.textContent = `🗣 Schreibe … ${i + 1}/${list.length}`;
    try { const c = characterFromVersion(list[i]); const neu = await samplesFor(c); if (neu) res.push({ f: list[i], c, old: String(c.styleExamples || '').trim(), neu }); } catch (err) { quietErr(err); }
  }
  btn.disabled = false; btn.textContent = '🗣 Sprechproben erneuern';
  if (!res.length) { showToast('Keine neuen Sprechproben bekommen - später noch einmal versuchen', true); return; }
  const m = document.createElement('div'); m.style.cssText = 'position:fixed; inset:0; z-index:9000; background:rgba(0,0,0,0.6); display:flex; align-items:center; justify-content:center; padding:12px;';
  m.innerHTML = `<div style="max-width:560px; width:100%; max-height:88vh; overflow:auto; background:var(--bg-panel, #222); border-radius:18px; padding:16px;"><h3 style="margin:0 0 6px;">🗣 Neue Sprechproben</h3><p class="hint" style="margin:0 0 8px;">Angehakte werden übernommen (die alte Fassung bleibt in der Versionsliste der Figur).</p>${res.map((r, k) => `<label style="display:block; padding:8px 0; border-bottom:1px solid var(--line, #333); font-size:13.5px;"><input type="checkbox" data-k="${k}" checked style="width:auto;"> <b>${esc(latestVersion(r.f).name)}</b><div class="hint" style="margin:4px 0 2px;">bisher: ${esc(r.old.slice(0, 220) || '-')}</div><div style="white-space:pre-line;">${esc(r.neu)}</div></label>`).join('')}<div style="display:flex; gap:8px; margin-top:12px;"><button type="button" class="btn-primary sp-go" style="flex:1;">Angehakte übernehmen</button><button type="button" class="btn-secondary sp-close" style="flex:1;">Abbrechen</button></div></div>`;
  document.body.appendChild(m);
  m.querySelector('.sp-close').onclick = () => m.remove();
  m.querySelector('.sp-go').onclick = () => {
    let n = 0;
    [...m.querySelectorAll('input[data-k]')].filter(x => x.checked).forEach(x => { const r = res[+x.dataset.k]; r.c.styleExamples = r.neu; storeCharacterVersion(r.c, true); characters = characters.map(cc => cc.figureId === r.f.id ? Object.assign(cc, { styleExamples: r.neu }) : cc); n++; });
    saveArchive(); try { saveCharacters(); renderFigureList(); } catch (err) { quietErr(err); }
    logEvent('msg', { role: 'system', text: `🗣 Neue Sprechproben übernommen: ${n} Figuren.` }); showToast(`${n} Figuren haben neue Sprechproben`); m.remove();
  };
};
// Galerien auffüllen: jede Figur (auch das Ich) bekommt Bilder, bis sie
// mindestens 4 hat. Wer schon 4 hat, wird übersprungen - der Knopf fängt also
// nicht mehr jedes Mal oben an. Noch einmal tippen hält nach der laufenden Figur an.
const GALLERY_TARGET = 3;
let portfolioRun = null;
document.getElementById('portfolioAllBtn').onclick = async (e) => {
  const btn = e.currentTarget;
  if (portfolioRun) { portfolioRun.stop = true; btn.textContent = 'Hält nach dieser Figur an …'; return; }
  const imgs = f => galleryFor(f.id).filter(g => g.type === 'image').length;
  const list = figureArchive.filter(f => { const v = latestVersion(f); return v && !v.isNarrator && !ageIssue(characterFromVersion(f)); })
    .map(f => ({ f, need: Math.max(0, GALLERY_TARGET - imgs(f)) })).filter(x => x.need > 0)
    .sort((a, b) => b.need - a.need);
  if (!list.length) { alert(`Alle Figuren haben schon mindestens ${GALLERY_TARGET} Galeriebilder.`); return; }
  const total = list.reduce((a, x) => a + x.need, 0);
  if (!confirm(`${list.length} Figuren haben weniger als ${GALLERY_TARGET} Galeriebilder. Auffüllen? Das sind ${total} Bilder bei Venice (etwa ${(total * 0.04).toFixed(2).replace('.', ',')} $ über die Vorlage) - du kannst die App solange weiter benutzen. Nochmal tippen hält an.`)) return;
  portfolioRun = { stop: false };
  const label = btn.dataset.label || btn.textContent; btn.dataset.label = label; let made = 0, done = 0;
  for (const x of list) {
    if (portfolioRun.stop) break;
    btn.textContent = `📸 ${done + 1}/${list.length} ${latestVersion(x.f).name} · tippen = anhalten`;
    try { made += await makePortfolio(x.f, null, { max: x.need, allowMe: true, stop: () => portfolioRun && portfolioRun.stop }); } catch (err) { quietErr(err); }
    done++;
    try { renderFigureList(); } catch (err) { quietErr(err); }
  }
  const stopped = portfolioRun.stop;
  portfolioRun = null;
  btn.textContent = label;
  addMsg('system', `Galerien aufgefüllt: ${made} neue Bilder für ${done} Figuren${stopped ? ' (angehalten)' : ''}.`);
};
if (document.getElementById('rollbackBtn')) document.getElementById('rollbackBtn').onclick = (e) => {
  const n = rollbackCandidates().length;
  if (!n) { alert('Heute wurde keine Figur verändert, die es schon vorher gab.'); return; }
  if (!confirm(`${n} Figuren wurden heute verändert. Für alle: heutige Versionen verwerfen, vom Stand davor ausgehen (mit dem alten Porträt), Markenzeichen/Tonfall/Stimmbeschreibung von heute übernehmen, wo der alte Stand nichts hatte, und die Bild-Merkmale aus dem alten Porträt neu erkennen?\n\nHeutige Porträts bleiben in der Galerie.`)) return;
  rollbackAndRefresh(e.currentTarget);
};
document.getElementById('autoPortfolio').checked = localStorage.getItem('companion_autoPortfolio') !== 'false';
document.getElementById('autoPortfolio').onchange = (e) => safeSet('companion_autoPortfolio', e.target.checked ? 'true' : 'false');
renderConfigurator();
document.getElementById('cfgMode').value = phantomMode();
document.getElementById('cfgMode').onchange = (e) => safeSet('companion_phantomMode', e.target.value);
[['limit', els.wellLimit], ['break', els.wellBreak], ['free', els.wellFree], ['after', els.wellAfter]].forEach(([k, el]) => { el.onchange = () => setWell(k, el.value); });
{ const ne = document.getElementById('wellNightEnd');
  const nightVal = () => els.wellNight.value === '' ? '' : els.wellNight.value + '-' + ne.value;
  els.wellNight.onchange = () => setWell('night', nightVal());
  ne.onchange = () => setWell('night', nightVal()); }
{ const wf = document.getElementById('wellWorkFrom'), wt = document.getElementById('wellWorkTo');
  const workVal = () => { const cur = workWindow(wellCfg().work); return wellWorkVal(wf.value, wt.value, cur ? cur.days : wellWorkDraft()); };
  const ch = () => { if (wf.value !== '' && +wt.value <= +wf.value) wt.value = String(Math.min(20, +wf.value + 4)); setWell('work', workVal()); };
  wf.onchange = ch; wt.onchange = ch; }
renderWell();
// Gleich beim Öffnen prüfen (nach dem Entsperren erneut, siehe wellTick)
setTimeout(() => { try { const r = blockedReason(); if (r) showLimitScreen(r); } catch (e) { quietErr(e); } }, 300);
document.getElementById('homeFireBtn').onclick = openCampfire;
els.cfTopic.onchange = () => { els.cfTopicCustom.style.display = els.cfTopic.value === 'custom' ? '' : 'none'; };
document.getElementById('cfStart').onclick = startCampfire;
document.getElementById('cfEnd').onclick = () => { if (cf.lines.length) finishCampfire(); };
document.getElementById('cfBack').onclick = () => {
  if (cf.running && !confirm('Lagerfeuer beenden? Was bisher gesagt wurde, wird noch gemerkt.')) return;
  if (cf.running && cf.lines.length) finishCampfire(); else { cf.running = false; restoreCampfireCast(); }
  els.campfire.style.display = 'none';
};
const cfSay = () => { const t = els.cfInput.value.trim(); if (!t || !cf.running) return; els.cfInput.value = ''; cf.lines.push({ role: 'Til', text: t }); cfAddLine('Til', t); };
document.getElementById('cfSay').onclick = cfSay;
els.cfInput.addEventListener('keydown', e => { if (e.key === 'Enter') cfSay(); });
els.recapPlay.onclick = () => playRecap(true);
els.recapRead.onclick = () => playRecap(false);
document.getElementById('diaryBtn').onclick = async () => { const n = await writeDiaries(history, true); addMsg('system', n ? `📖 ${n} Figur${n > 1 ? 'en haben' : ' hat'} ins Tagebuch geschrieben - zu lesen in der Figurenkarte.` : 'Für das Tagebuch ist noch zu wenig passiert.'); };
els.spAgain.onclick = rollSurprise;
els.spGo.onclick = startSurprise;
els.spClose.onclick = () => { els.surpriseSheet.style.display = 'none'; };
els.showTracks.checked = localStorage.getItem('companion_showTracks') !== 'false';
document.body.classList.toggle('hide-tracks', !els.showTracks.checked);
els.showTracks.onchange = () => { safeSet('companion_showTracks', els.showTracks.checked ? 'true' : 'false'); document.body.classList.toggle('hide-tracks', !els.showTracks.checked); };
els.showStage.checked = localStorage.getItem('companion_liveStage') !== 'false';
{ const g = document.getElementById('liveCallAwake'); if (g) { g.checked = callAwakeOn(); g.onchange = () => safeSet('companion_callAwake', g.checked ? '1' : '0'); } }
{ const g = document.getElementById('liveAppAwake'); if (g) { g.checked = appAwakeOn(); g.onchange = () => safeSet('companion_appAwake', g.checked ? '1' : '0'); } }
{ const g = document.getElementById('liveDuelOffer'); if (g) { g.checked = duelOfferOn(); g.onchange = () => safeSet('companion_duelOffer', g.checked ? '1' : '0'); } }
{ const g = document.getElementById('liveTurnImages'); if (g) { g.checked = turnImagesOn(); g.onchange = () => safeSet('companion_turnImages', g.checked ? '1' : '0'); } }
{ const g = document.getElementById('liveBodyReact'); if (g) { g.checked = bodyReactOn(); g.onchange = () => safeSet('companion_bodyReact', g.checked ? '1' : '0'); } }
{ const g = document.getElementById('liveIncoming'); if (g) { g.checked = ringOn(); g.onchange = () => safeSet('companion_incomingCalls', g.checked ? '1' : '0'); } }
// Beim Öffnen und beim Zurückkehren in die App vielleicht klingeln (erst wenn die Figuren geladen sind)
{ let n = 0; const t = setInterval(() => { if (figureArchive.length || ++n > 20) { clearInterval(t); ringMaybe('start'); } }, 1500); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) ringMaybe('back'); else { clearTimeout(ring.timer); if (ring.open) ringClose(); } });
{ const g = document.getElementById('liveSecretGoals'); if (g) { g.checked = secretGoalsOn(); g.onchange = () => safeSet('companion_secretGoals', g.checked ? '1' : '0'); } }
{ const o = document.getElementById('liveBestOf'); if (o) { o.value = bestOfMode(); o.onchange = () => safeSet('companion_bestOf', o.value); } }
{ const o = document.getElementById('livePrecog'); if (o) { o.checked = precogOn(); o.onchange = () => { safeSet('companion_precog', o.checked ? 'true' : 'false'); if (!o.checked) precogClear(); }; } }
{ const o = document.getElementById('liveOverlap'); if (o) { o.checked = localStorage.getItem('companion_overlap') !== '0'; o.onchange = () => safeSet('companion_overlap', o.checked ? '1' : '0'); } }
{ const b = document.getElementById('liveBreath'); if (b) { b.checked = breathOn(); b.onchange = () => { safeSet('companion_breath', b.checked ? '1' : '0'); if (!b.checked) breathStop(300); }; } }
{ const q = document.getElementById('quietSys'); if (q) { q.checked = quietSysOn(); q.onchange = () => safeSet('companion_quietSys', q.checked ? '1' : '0'); } }
els.showStage.onchange = () => { safeSet('companion_liveStage', els.showStage.checked ? 'true' : 'false'); if (currentMode === 'live' && els.livePanel.style.display !== 'none') els.liveStage.style.display = els.showStage.checked ? 'flex' : 'none'; };
els.stageWave.innerHTML = Array.from({ length: 22 }, (_, i) => `<span style="animation-delay:${(i * 73) % 700}ms"></span>`).join('');
showHome();
// PIN-Einstellungen
renderPinSettings();
els.pinAuto.onchange = () => safeSet('companion_pinAuto', els.pinAuto.value);
els.pinSetBtn.onclick = async () => {
  const n1 = els.pinNew.value.trim(), n2 = els.pinNew2.value.trim();
  if (pinIsSet() && !(await pinCheck(els.pinOld.value.trim()))) { els.pinStatus.textContent = 'Die aktuelle PIN stimmt nicht.'; return; }
  if (!/^\d{4,8}$/.test(n1)) { els.pinStatus.textContent = 'Die PIN muss aus 4 bis 8 Ziffern bestehen.'; return; }
  if (n1 !== n2) { els.pinStatus.textContent = 'Die beiden neuen PINs sind nicht gleich.'; return; }
  await pinSave(n1);
  safeSet('companion_pinLen', String(n1.length));
  if (localStorage.getItem('companion_pinAuto') == null) safeSet('companion_pinAuto', '60');
  els.pinOld.value = els.pinNew.value = els.pinNew2.value = '';
  renderPinSettings();
  els.pinStatus.textContent = 'PIN gespeichert ✓ - ab dem nächsten Öffnen wird sie abgefragt.';
};
els.pinDelBtn.onclick = async () => {
  if (!(await pinCheck(els.pinOld.value.trim()))) { els.pinStatus.textContent = 'Zum Entfernen bitte die aktuelle PIN eingeben.'; return; }
  localStorage.removeItem('companion_pinHash'); localStorage.removeItem('companion_pinSalt'); localStorage.removeItem('companion_pinLen');
  els.pinOld.value = '';
  renderPinSettings();
};
// Einmalig nach dem Update: auf die neue Sperre hinweisen
if (!pinIsSet() && !localStorage.getItem('companion_pinHint')) {
  safeSet('companion_pinHint', '1');
  setTimeout(() => { if (confirm('Neu: Die App lässt sich mit einer PIN sperren, damit niemand zufällig etwas sieht. Jetzt eine PIN festlegen?')) { showSettings('safe'); const d = els.pinNew.closest('details'); if (d) { d.open = true; setTimeout(() => d.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80); } } }, 800);
}

els.stopBtn.addEventListener('click', () => {
  autoPlaying = false;
  setAutoStatus(false);
  if (callActive) endCall('Anruf beendet.');
});

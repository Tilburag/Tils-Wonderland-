// =====================================================================
// ======================= UMBAU 2.21: NEUE HÜLLE =======================
// =====================================================================
// Vier Tabs (Start · Spielen · Figuren · Ich), Live und Geschichte als
// Vollbild-Sitzung, Einrichtung als Blatt, Statuszeile mit Blatt,
// Einstellungen in Gruppen mit Suche, Zurück-Taste für alle Ebenen.
// Die bisherigen Bausteine (Felder, Knöpfe, ihre ids und Handler) bleiben
// erhalten - sie werden nur an einen anderen Ort gehängt.

// ---------- Sitzungs-Merkzettel: Weitermachen und Zuletzt gespielt ----------
function noteSession(kind, title, figs) {
  try { safeSet('companion_lastSession', JSON.stringify({ kind, title, figs: figs || [], t: Date.now() })); } catch (e) { quietErr(e); }
}
// 4.76: „Weiter wie letztes Mal" - beim Live-Start ein Abbild merken: Besetzung, Szene, Spiel und
// alle Schalter der Einrichtung. Auf der Startseite stellt ein Tipp genau das wieder her und legt los.
const LIVE_SNAP_KEY = 'companion_lastLiveSetup';
function liveSetupFields() {
  return [...document.querySelectorAll('#liveSetup input[id], #liveSetup select[id], #liveSetup textarea[id]')]
    .filter(el => el.id !== 'liveAddFigure' && el.type !== 'file' && el.type !== 'button' && el.type !== 'submit');
}
function saveLiveSnapshot() {
  const figs = characters.filter(c => !c.isNarrator && c.figureId).map(c => ({ id: c.figureId, user: !!c.isUser }));
  if (!figs.some(f => !f.user)) return null;
  const fields = {};
  liveSetupFields().forEach(el => { fields[el.id] = el.type === 'checkbox' || el.type === 'radio' ? !!el.checked : el.value; });
  const snap = { figs, names: castNames(), scene: (els.liveScene.value || '').trim(), game: els.gameSelect.value || '', fields, t: Date.now() };
  safeSet(LIVE_SNAP_KEY, JSON.stringify(snap));
  return snap;
}
function lastLiveSnapshot() {
  try { const s = JSON.parse(localStorage.getItem(LIVE_SNAP_KEY) || 'null'); return s && Array.isArray(s.figs) && s.figs.length ? s : null; } catch (e) { return null; }
}
// Stellt das Abbild her. Figuren, die es nicht mehr gibt, fallen still weg; fehlen alle, passiert nichts.
function restoreLiveSnapshot(snap, opts) {
  snap = snap || lastLiveSnapshot(); opts = opts || {};
  if (!snap) return false;
  const exist = snap.figs.filter(f => getFigure(f.id));
  if (!exist.some(f => !f.user)) { showToast('Die Figuren vom letzten Mal gibt es nicht mehr'); return false; }
  switchMode('live');
  // ohne gemerkte Ich-Figur bleibt die bisherige stehen
  const keepUser = !exist.some(f => f.user);
  characters = characters.filter(c => c.isNarrator || (keepUser && c.isUser));
  exist.forEach(f => addFigureToCast(f.id));
  try { saveCharacters(); refreshCastViews(); } catch (e) { quietErr(e); }
  els.liveScene.value = snap.scene || '';
  safeSet('companion_sceneDesc', els.liveScene.value);
  const F = snap.fields || {};
  const fire = el => { try { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) { quietErr(e); } };
  if (els.gameSelect.value !== (snap.game || '')) { els.gameSelect.value = snap.game || ''; fire(els.gameSelect); }
  liveSetupFields().forEach(el => {
    if (!(el.id in F) || el === els.gameSelect || el === els.liveScene) return;
    if (el.type === 'checkbox' || el.type === 'radio') { if (el.checked !== !!F[el.id]) { el.checked = !!F[el.id]; fire(el); } }
    else if (el.tagName === 'SELECT' && ![...el.options].some(o => o.value === F[el.id])) return;
    else if (el.value !== F[el.id]) { el.value = F[el.id]; fire(el); }
  });
  logEvent('msg', { role: 'system', text: `Weiter wie letztes Mal: ${exist.length} Figur(en), Szene und Einstellungen übernommen.` });
  if (opts.start !== false) { enterLive(); try { els.liveStartBtn.click(); } catch (e) { quietErr(e); } }
  return true;
}
function lastSession() { try { return JSON.parse(localStorage.getItem('companion_lastSession') || 'null'); } catch (e) { return null; } }
function playCounts() { try { return JSON.parse(localStorage.getItem('companion_playCount') || '{}'); } catch (e) { return {}; } }
function noteRecent(key) {
  try { const c = playCounts(); c[key] = { n: ((c[key] || {}).n || 0) + 1, t: Date.now() }; safeSet('companion_playCount', JSON.stringify(c)); } catch (e) { quietErr(e); }
  try {
    const list = JSON.parse(localStorage.getItem('companion_recentGames') || '[]').filter(k => k !== key);
    list.unshift(key);
    safeSet('companion_recentGames', JSON.stringify(list.slice(0, 6)));
  } catch (e) { quietErr(e); }
}
function recentGames() { try { return JSON.parse(localStorage.getItem('companion_recentGames') || '[]'); } catch (e) { return []; } }
function castNames(list) { return (list || characters).filter(c => !c.isUser && !c.isNarrator).map(c => String(c.name).split(' ')[0]); }

// Die Spiele, die ihre eigene Ebene öffnen, merken sich selbst
{
  const wrap = (name, kind, title) => {
    const orig = window[name];
    if (typeof orig !== 'function') return;
    window[name] = function () {
      const r = orig.apply(this, arguments);
      Promise.resolve(r).then(() => { try { noteRecent(kind); noteSession(kind, title(), castNames()); } catch (e) { quietErr(e); } });
      return r;
    };
  };
  wrap('openRoulette', 'roulette', () => 'Zufallsbegegnung');
  wrap('openSpeedDating', 'speed', () => 'Speed-Dating');
}

// ---------- Statuszeile + Blatt ----------
const statusChip = document.createElement('button');
statusChip.type = 'button'; statusChip.id = 'statusChip'; statusChip.className = 'status-chip';
els.setupBtn.parentNode.insertBefore(statusChip, els.setupBtn);
function devOn(d) { try { return !!(d && d.isConnected && d.isConnected()); } catch (e) { return false; } }
function renderStatusChip() {
  const g = devOn(device1) || devOn(device2);
  const h = typeof hr !== 'undefined' && hr.connected && hr.bpm;
  const w = welleConnected() ? 'Welle' : edgeBleConnected() ? 'Edge' : '';   // 5.61: nur zu sehen, wenn verbunden
  const ear = typeof micSense !== 'undefined' && !!micSense.analyser;
  statusChip.innerHTML = `<i class="sdot${g ? ' on' : ''}"></i><span class="sc-t">Gerät </span><i class="sdot${h ? ' on' : ''}"></i>${h ? '❤ ' + hr.bpm : '<span class="sc-t">Gurt</span>'} <i class="sdot${ear ? ' on' : ''}"></i>🎧${w ? ` <i class="sdot on"></i>${w}` : ''}`;
  statusChip.setAttribute('aria-label', `Gerät ${g ? 'verbunden' : 'getrennt'}, Pulsgurt ${h ? 'verbunden' : 'getrennt'}, Körpergeräusche ${ear ? 'an' : 'aus'}${w ? ', ' + w + ' verbunden' : ''}`);
}
setInterval(renderStatusChip, 1000); renderStatusChip();
function openStatusSheet() {
  if (!openStatusSheet.devLoaded) { openStatusSheet.devLoaded = true; micDevices().then(() => { try { if (document.getElementById('statusSheet') && document.getElementById('statusSheet').style.display !== 'none') openStatusSheet(); } catch (e) { quietErr(e); } }); }
  const wrap = sheetWrap('statusSheet', 'Verbindungen');
  const body = wrap.querySelector('.sheet-body');
  const row = (icon, title, sub, on, btnLabel, act) => {
    const r = document.createElement('div'); r.className = 'conn-row';
    r.innerHTML = `<span class="conn-ic">${icon}</span><span class="conn-tx"><b>${esc(title)}</b><s>${esc(sub)}</s></span>${btnLabel ? `<button type="button" class="btn-secondary conn-btn">${esc(btnLabel)}</button>` : `<i class="sdot${on ? ' on' : ''}"></i>`}`;
    if (btnLabel) r.querySelector('button').onclick = () => { try { act(); } catch (e) { quietErr(e); } setTimeout(fill, 600); };
    return r;
  };
  const fill = () => {
    body.innerHTML = '';
    const g1 = devOn(device1), g2 = devOn(device2);
    body.appendChild(row('⚙', 'Gerät 1', els.bleStatus.textContent.replace(/^Gerät 1:\s*/, '') + (g1 ? ' · ' + els.motionStatus.textContent.replace(/^Gerät 1:\s*/, '') : ''), g1, g1 ? 'Trennen' : 'Verbinden', () => (devOn(device1) ? device1.disconnect() : device1.connectNow())));
    // 5.25: Hub einrichten - ganz runter zum Aufsetzen und Ausrichten, ganz hoch zum Prüfen, unterster/oberster Punkt
    body.appendChild(row('📏', 'Hub einrichten', `unten ${localStorage.getItem('companion_d1_minPos') || 50} · oben ${localStorage.getItem('companion_d1_maxPos') || 950}`, g1, 'Einstellen', () => openStrokeSetup()));
    const has2 = !!((document.getElementById('d2Ip') || {}).value || g2);
    body.appendChild(row('⚙', 'Gerät 2', has2 ? els.bleStatus2.textContent.replace(/^Gerät 2:\s*/, '') : 'nicht eingerichtet', g2, has2 ? (g2 ? 'Trennen' : 'Verbinden') : 'Einrichten', has2 ? () => (devOn(device2) ? device2.disconnect() : device2.connectNow()) : () => { closeSheet('statusSheet'); showSettings('conn'); }));
    body.appendChild(row('〰', 'Welle (Vibrator)', welleConnected() ? 'verbunden' + (welle.v2 ? ' · 7 Motoren' : '') : 'mit einem Tipp hinzufügen', welleConnected(), welleConnected() ? 'Trennen' : 'Verbinden', () => (welleConnected() ? welleTrennen() : localStorage.getItem('companion_welleIp') && !navigator.bluetooth ? welleToggle() : welleAddBle())));
    const hc = hr.connected;
    body.appendChild(row('❤', 'Pulsgurt', hc ? `${hr.bpm || '–'} · Ruhe ${hrRest() || '?'} · lernt mit` : 'nicht verbunden - ohne Gurt wird nichts gelernt', hc, hc ? 'Trennen' : 'Verbinden', () => connectHeart()));
    if ((localStorage.getItem('companion_ttsSource') || 'browser') === 'elevenlabs') body.appendChild(row('🔊', 'ElevenLabs-Guthaben', elevenBalanceLine(), !!(sp.bal && sp.bal.eleven && sp.bal.eleven.limit - sp.bal.eleven.used > sp.bal.eleven.limit * 0.1), 'Abfragen', () => spRefresh()));
    const ear = !!micSense.analyser;
    body.appendChild(row('🎧', 'Körpergeräusche', ear ? `läuft · Erregung ${micSense.score}` : (micSenseEnabled() ? (headphonesOn() ? 'bereit - startet mit Live oder Anruf' : 'keine Kopfhörer erkannt') : 'ausgeschaltet'), ear, ear ? 'Stoppen' : (micSenseEnabled() ? 'Starten' : 'Einschalten'), () => {
      if (ear) { stopMicSense(); return; }
      if (!micSenseEnabled()) { safeSet('companion_micSense', 'true'); els.micSenseEnabled.checked = true; }
      if (!headphonesOn()) safeSet('companion_bodySenseWhen', 'always');
      startMicSense();
    }));
    body.appendChild(row('🎙', 'Mikrofon (Spracherkennung)', els.micStatus.textContent.replace(/^Mikrofon:\s*/, ''), /an/.test(els.micStatus.textContent)));
    // 3.90: Kopfhörer & Mikrofon hier direkt einstellen, ohne in die Einstellungen zu wechseln
    const hp = document.createElement('details'); hp.className = 'conn-row'; hp.style.display = 'block'; hp.open = !!openStatusSheet.hpOpen;
    hp.ontoggle = () => { openStatusSheet.hpOpen = hp.open; };
    const bt = btMicPresent();
    hp.innerHTML = `<summary style="cursor:pointer; list-style:none; display:flex; align-items:center; gap:10px;"><span class="conn-ic">🎧</span><span class="conn-tx"><b>Kopfhörer &amp; Mikrofon ▾</b><s>${esc((headphoneMode() ? 'Ton: Kopfhörer' : 'Ton: Lautsprecher') + ' · Sprechen: ' + (SPEECH_MIC_LABELS[speechMicMode()] || '') + ' · Dazwischenreden ' + (bargeAllowed() ? 'an' : 'aus'))}</s></span></summary>
      <div style="padding:8px 2px 2px;">
        <label for="hpSound" style="margin-top:4px;">Wo hörst du die Figuren?</label>
        <select id="hpSound"><option value="kopfhoerer">Kopfhörer</option><option value="lautsprecher">Lautsprecher des Handys</option></select>
        <label for="hpMic">Womit sprichst du?</label>
        <select id="hpMic"><option value="scribe">ElevenLabs Scribe - immer offen, jederzeit reinreden</option><option value="system">Android/Google (wie bisher)</option></select>
        <div id="hpScribeBox"><label for="hpScribeMic">Welches Mikrofon (Scribe)?</label>
        <select id="hpScribeMic"><option value="phone">Handy-Mikrofon - voller Klang in den Kopfhörern (empfohlen)</option><option value="headset">Kopfhörer-Mikrofon - Ton dann nur in Telefonqualität</option></select></div>
        <label style="display:flex; align-items:center; gap:8px; font-weight:normal; margin:10px 0 0;"><input type="checkbox" id="hpBarge" style="width:auto;"><span>Dazwischenreden, während sie spricht</span></label>
        <p class="hint" id="hpHint" style="margin:8px 0 0;"></p>
      </div>`;
    const snd = hp.querySelector('#hpSound'), hm = hp.querySelector('#hpMic'), hb = hp.querySelector('#hpBarge'), hint = hp.querySelector('#hpHint');
    const hsm = hp.querySelector('#hpScribeMic'), hsb = hp.querySelector('#hpScribeBox');
    hsm.value = scribeMicPref();
    hsm.onchange = () => { safeSet('companion_scribeMic', hsm.value); paint(); applyMicSettingsNow('Scribe-Mikrofon: ' + hsm.value); };
    snd.value = headphoneMode() ? 'kopfhoerer' : 'lautsprecher'; hm.value = speechMicMode(); hb.checked = localStorage.getItem('companion_bargeIn') !== 'false';
    const paint = () => {
      hb.disabled = snd.value !== 'kopfhoerer';
      hsb.style.display = hm.value === 'scribe' ? '' : 'none';
      const sub = hp.querySelector('summary s'); if (sub) sub.textContent = (headphoneMode() ? 'Ton: Kopfhörer' : 'Ton: Lautsprecher') + ' · Sprechen: ' + (SPEECH_MIC_LABELS[speechMicMode()] || '') + ' · Dazwischenreden ' + (bargeAllowed() ? 'an' : 'aus');
      hint.textContent = (snd.value !== 'kopfhoerer' ? 'Über Lautsprecher spricht ihr abwechselnd - sonst hört das Mikrofon die Figuren mit. ' : '')
        + (hm.value === 'scribe' ? 'Deine Stimme geht an ElevenLabs (kostet etwas pro Minute Zuhören). ' + (hsm.value === 'headset' ? 'Mit Kopfhörer-Mikrofon klingt Bluetooth in Telefonqualität - wie bei jedem Telefonat. ' : '') : 'Android/Google pausiert beim Zuhören kurz Musik und Ton. ')
        + (bt ? 'Bluetooth-Mikrofon erkannt.' : 'Chrome sieht gerade kein Bluetooth-Mikrofon - sind die Kopfhörer verbunden?');
    };
    const sync = () => { try { els.callMode.value = localStorage.getItem('companion_callMode') || 'lautsprecher'; const a = document.getElementById('speechMic'); if (a) a.value = speechMicMode(); const b = document.getElementById('bargeIn'); if (b) b.checked = localStorage.getItem('companion_bargeIn') !== 'false'; } catch (e) { quietErr(e); } };
    snd.onchange = () => { safeSet('companion_callMode', snd.value); sync(); paint(); applyMicSettingsNow('Ton: ' + snd.value); };
    hm.onchange = () => {
      safeSet('companion_speechMic', hm.value);
      // Kopfhörer-Mikrofon heißt: wie ein Telefonat - Ton über Kopfhörer, jederzeit reinreden
      if (hm.value === 'scribe') { safeSet('companion_callMode', 'kopfhoerer'); safeSet('companion_bargeIn', 'true'); snd.value = 'kopfhoerer'; hb.checked = true; }
      sync(); paint(); applyMicSettingsNow('Mikrofon: ' + hm.value);
    };
    hb.onchange = () => { safeSet('companion_bargeIn', hb.checked ? 'true' : 'false'); sync(); paint(); applyMicSettingsNow('Dazwischenreden ' + (hb.checked ? 'an' : 'aus')); };
    paint();
    body.appendChild(hp);
    if (localStorage.getItem('companion_ttsSource') === 'elevenlabs') { const vm = makeVoiceModelRow('voiceModelSheet'); vm.style.margin = '10px 0 4px'; body.appendChild(vm); }
    const btns = document.createElement('div'); btns.className = 'btn-row'; btns.style.marginTop = '6px';
    const mute = document.createElement('button'); mute.type = 'button'; mute.className = 'btn-secondary'; mute.textContent = els.muteBtn.textContent;
    mute.onclick = () => { els.muteBtn.click(); mute.textContent = els.muteBtn.textContent; };
    btns.append(mute); body.appendChild(btns);
  };
  fill();
  openSheet('statusSheet');
}
statusChip.onclick = openStatusSheet;

// ---------- Blätter (von unten) ----------
// ---------- 📏 Hub einrichten (5.25) ----------
// Gerät irgendwo befestigen: ganz nach unten fahren, auf Anschlag setzen und ausrichten, ganz nach oben zur Probe,
// unterster und oberster Punkt per Schieber - das Gerät fährt beim Schieben gleich an die Stelle.
function strokeGo(pos, label) {
  try {
    if (!device1.isConnected()) { showToast('Gerät 1 ist nicht verbunden', true); return; }
    // 5.26: direkt an die echte Stelle (0-999 am Gerät) und dort stehen bleiben. Vorher lief das über die Muster-Folge:
    // die rechnet Ziele in den eingestellten Bereich um (ganz hoch landete zu tief), und das Stopp danach brach die Fahrt ab.
    const from = Number.isFinite(strokeGo.last) ? strokeGo.last : 500;
    const ms = Math.round(350 + Math.abs(pos - from) / 999 * 900);   // ganze Strecke gut 1 s
    try { device1.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); }
    // Rechnet die Firmware die Grenzen selbst um (Bereich auf dem Gerät eingestellt), erwartet sie 0-999 innerhalb des Bereichs
    let send = pos;
    try { if (typeof fwScaleActive === 'function' && fwScaleActive()) { const lo = +(localStorage.getItem('companion_d1_minPos') || 50), hi = +(localStorage.getItem('companion_d1_maxPos') || 950); send = Math.round((pos - lo) / Math.max(1, hi - lo) * 999); } } catch (e) { quietErr(e); }
    setTimeout(() => { try { device1.passMove(Math.max(0, Math.min(999, send)), ms); strokeGo.last = pos; } catch (e) { quietErr(e); } }, 120);
    logEvent('msg', { role: 'system', text: `📏 Hub einrichten: ${label || 'fährt'} auf ${pos}` });
  } catch (e) { quietErr(e); }
}
function strokeSave(min, max) {
  safeSet('companion_d1_minPos', String(min)); safeSet('companion_d1_maxPos', String(max));
  try { els.d1MinPos.value = min; els.d1MaxPos.value = max; if (els.d1MinPosVal) els.d1MinPosVal.textContent = min; if (els.d1MaxPosVal) els.d1MaxPosVal.textContent = max; } catch (e) { quietErr(e); }
}
function openStrokeSetup() {
  const wrap = sheetWrap('strokeSheet', 'Hub einrichten'), body = wrap.querySelector('.sheet-body');
  const min = +(localStorage.getItem('companion_d1_minPos') || 50), max = +(localStorage.getItem('companion_d1_maxPos') || 950);
  body.innerHTML = `
    <p class="hint" style="margin-top:0;">1. „Ganz runter" - das Gerät fährt an den untersten Punkt. Jetzt aufsetzen, auf Anschlag schieben und den Winkel ausrichten.<br>2. „Ganz hoch" - zur Probe an den obersten Punkt.<br>3. Passt etwas nicht, die Schieber verstellen: Das Gerät fährt beim Schieben gleich an die Stelle. Gilt sofort für alles.</p>
    <div style="display:flex; gap:8px; margin:10px 0;">
      <button type="button" class="btn-primary st-down" style="flex:1;">⬇ Ganz runter</button>
      <button type="button" class="btn-primary st-up" style="flex:1;">⬆ Ganz hoch</button>
    </div>
    <label>Unterster Punkt: <b class="st-minv">${min}</b></label>
    <input type="range" class="st-min" min="0" max="999" step="5" value="${min}">
    <label>Oberster Punkt: <b class="st-maxv">${max}</b></label>
    <input type="range" class="st-max" min="0" max="999" step="5" value="${max}">
    <p class="hint st-hint"></p>
    <div style="display:flex; gap:8px; margin-top:10px;">
      <button type="button" class="btn-secondary st-mid" style="flex:1;">Zur Mitte</button>
      <button type="button" class="btn-secondary st-stop" style="flex:1;">■ Stopp</button>
      <button type="button" class="btn-primary st-done" style="flex:1;">Fertig</button>
    </div>`;
  const mi = body.querySelector('.st-min'), ma = body.querySelector('.st-max'), hint = body.querySelector('.st-hint');
  const paint = () => { body.querySelector('.st-minv').textContent = mi.value; body.querySelector('.st-maxv').textContent = ma.value; hint.textContent = `Hub ${ma.value - mi.value} von 999${device1.isConnected() ? '' : ' · Gerät 1 ist nicht verbunden - erst verbinden'}`; };
  let tmr = null;
  const onMove = (which) => {
    let a = +mi.value, b = +ma.value;
    if (b - a < 60) { if (which === 'min') { a = Math.max(0, b - 60); mi.value = a; } else { b = Math.min(999, a + 60); ma.value = b; } }
    strokeSave(a, b); paint();
    clearTimeout(tmr); tmr = setTimeout(() => strokeGo(which === 'min' ? a : b, which === 'min' ? 'unterster Punkt' : 'oberster Punkt'), 250);
  };
  mi.oninput = () => onMove('min'); ma.oninput = () => onMove('max');
  body.querySelector('.st-down').onclick = () => strokeGo(+mi.value, 'ganz runter');
  body.querySelector('.st-up').onclick = () => strokeGo(+ma.value, 'ganz hoch');
  body.querySelector('.st-mid').onclick = () => strokeGo(Math.round((+mi.value + +ma.value) / 2), 'Mitte');
  body.querySelector('.st-stop').onclick = () => { try { device1.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); } };
  body.querySelector('.st-done').onclick = () => { logEvent('msg', { role: 'system', text: `📏 Hub eingerichtet: unten ${mi.value}, oben ${ma.value}` }); closeSheet('strokeSheet'); };
  paint();
  openSheet('strokeSheet');
}
function sheetWrap(id, title) {
  let w = document.getElementById(id);
  if (w) return w;
  w = document.createElement('div');
  w.id = id; w.className = 'sheet-wrap'; w.style.display = 'none';
  w.innerHTML = `<div class="sheet-dim"></div><div class="sheet-panel" role="dialog" aria-label="${esc(title)}"><div class="sheet-grab"></div><div class="sheet-head"><b>${esc(title)}</b><button type="button" class="sheet-x" aria-label="Schließen">✕</button></div><div class="sheet-body"></div></div>`;
  document.body.appendChild(w);
  w.querySelector('.sheet-dim').onclick = () => closeSheet(id);
  w.querySelector('.sheet-x').onclick = () => closeSheet(id);
  return w;
}
function openSheet(id) { const w = document.getElementById(id); if (w) { w.style.display = 'flex'; w.querySelector('.sheet-panel').scrollTop = 0; } }
function closeSheet(id) { const w = document.getElementById(id); if (w) w.style.display = 'none'; }

// ---------- Einrichtungsblatt: Szene, Besetzung, Spiel, Regeln ----------
const setupSheet = sheetWrap('setupSheet', 'Bevor es losgeht');
{
  const body = setupSheet.querySelector('.sheet-body');
  body.appendChild(els.liveSetup);
  els.liveSetup.open = true;
  els.liveSetup.style.display = '';
  els.liveSetup.classList.add('in-sheet');
  els.liveSetupChip.style.display = 'none';
  // Spielregeln aus den Einstellungen hierher - man stellt sie vor jedem Spiel ein
  const rules = [...document.querySelectorAll('#setupPanel > details.subsection')].find(d => /Spiel\s*&\s*Ablauf/.test(d.querySelector('summary').textContent));
  if (rules) {
    rules.querySelector('summary').textContent = 'Regeln & Szene: Hinhalten · Sie entscheidet · Wendungen · Raumkarte';
    rules.classList.add('rules-in-sheet');
    const startRow = els.liveStartBtn.closest('.btn-row');
    els.liveSetup.insertBefore(rules, startRow);
  }
}
function openSetupSheet(focus) {
  openSheet('setupSheet');
  if (focus) setTimeout(() => { try { focus.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { quietErr(e); } }, 120);
}
els.liveStartBtn.addEventListener('click', () => {
  // Der alte Handler klappte die Einrichtung weg - im Blatt soll sie bleiben
  els.liveSetup.style.display = ''; els.liveSetup.open = true; els.liveSetupChip.style.display = 'none';
  closeSheet('setupSheet');
  const hcOn = herCallEnabled();
  noteRecent(hcOn ? 'hercall' : (els.gameSelect.value || 'live'));
  noteSession(hcOn ? 'hercall' : 'live', hcOn ? 'Sie entscheidet' : els.gameSelect.value ? (els.gameSelect.selectedOptions[0] || {}).textContent : 'Live-Gespräch', castNames());
  try { saveLiveSnapshot(); } catch (e) { quietErr(e); }
  updateSessionTitle();
});
document.getElementById('setupSheet').querySelector('.sheet-head b').textContent = 'Bevor es losgeht';

// ---------- Sitzung im Vollbild ----------
const sessX = document.createElement('button');
sessX.type = 'button'; sessX.className = 'icon-btn sess-only'; sessX.id = 'sessClose'; sessX.setAttribute('aria-label', 'Sitzung verlassen'); sessX.textContent = '✕';
els.menuBtn.parentNode.insertBefore(sessX, els.menuBtn);
sessX.onclick = () => leaveSession();
// 4.86: 📌 Für Claude speichern - ein Tipp setzt die Markierung, danach kurz sagen oder tippen, warum
const noteBtn = document.createElement('button');
noteBtn.type = 'button'; noteBtn.className = 'icon-btn sess-only'; noteBtn.id = 'claudeNoteBtn'; noteBtn.setAttribute('aria-label', 'Für Claude speichern'); noteBtn.title = 'Für Claude speichern'; noteBtn.textContent = '📌';
sessX.parentNode.insertBefore(noteBtn, sessX);
noteBtn.onclick = () => { claudeNoteMark('Knopf'); try { const ph = els.textInput.placeholder === 'Warum? (geht nur an Claude)' ? 'Nachricht …' : els.textInput.placeholder; els.textInput.placeholder = 'Warum? (geht nur an Claude)'; setTimeout(() => { els.textInput.placeholder = ph; }, 25000); } catch (e) { quietErr(e); } };
function inSession() { return document.body.classList.contains('in-session'); }
function updateSessionTitle() {
  try { renderTopCast(null); } catch (e) { quietErr(e); }
  if (!inSession()) return;
  els.topbarWhere.textContent = currentMode === 'story' ? ' · Geschichte' : (castNames().length ? ' · ' + castNames().slice(0, 3).join(', ') : ' · Live');
}
function leaveSession() {
  try { if (Object.keys(sg.goals).length && !sg.revealed) logEvent('msg', { role: 'system', text: 'Heimliche Ziele (nicht aufgelöst): ' + Object.entries(sg.goals).map(([n, g]) => `${n.split(' ')[0]}: ${g}`).join(' | ') }); } catch (e) { quietErr(e); }
  try { if (typeof callActive !== 'undefined' && callActive) endCall(); } catch (e) { quietErr(e); }
  try { autoPlaying = false; setAutoStatus(false); } catch (e) { quietErr(e); }
  try { if (game.running) endGame('verlassen'); } catch (e) { quietErr(e); }
  try { if (currentMode === 'story' && (story.playing || story.paused)) stopStory(); } catch (e) { quietErr(e); }
  try { interruptPlayback(); } catch (e) { quietErr(e); }
  [device1, device2].forEach(d => { try { d.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); } });
  try { lively.base = null; hsp.active = false; } catch (e) { quietErr(e); }
  try { privEnd(); } catch (e) { quietErr(e); }   // 5.41
  try { stopMicSense(); } catch (e) { quietErr(e); }
  closeSheet('setupSheet');
  showHome();
}
// Gear im Vollbild: Szene & Regeln statt der App-Einstellungen
els.setupBtn.onclick = () => { if (inSession() && currentMode === 'live') openSetupSheet(); else openSetup(); };
// 🔥 👍 👎 im Live-Gespräch
{
  const r = document.createElement('div'); r.id = 'liveReact';
  r.innerHTML = reactionStackHtml();
  document.body.appendChild(r);
  bindReactions(r);
}
// showOnly erweitern: Sitzung = Live oder Geschichte
{
  const orig = showOnly;
  showOnly = function (which) {
    orig(which);
    if (els.mePanel) els.mePanel.style.display = which === 'me' ? 'block' : 'none';
    const sess = which === 'live' || which === 'story';
    document.body.classList.toggle('in-session', sess);
    if (!sess) closeSheet('setupSheet');
    if (sess) setTimeout(updateSessionTitle, 0);
    if (which === 'me') setTab('me');
  };
}
// Live betreten: ohne Verlauf zuerst das Einrichtungsblatt
function enterLive(opts) {
  opts = opts || {};
  switchMode('live');
  if (!history.length || opts.setup) openSetupSheet(opts.focus);
  updateSessionTitle();
}
function enterStory() {
  switchMode('story');
  noteRecent('story'); noteSession('story', 'Geschichte', castNames());
  updateSessionTitle();
}

// ---------- Tabs: Start · Spielen · Figuren · Ich ----------
{
  const ICON = {
    home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>',
    games: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.2"/><circle cx="15" cy="15" r="1.2"/><circle cx="15" cy="9" r="1.2"/><circle cx="9" cy="15" r="1.2"/>',
    figures: '<path d="M4 6c3-2 13-2 16 0v5c0 5-4 8-8 8s-8-3-8-8z"/><path d="M8 11h2M14 11h2"/>',
    me: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
  };
  const LABEL = { home: 'Start', games: 'Spielen', figures: 'Figuren', me: 'Ich' };
  const inner = els.tabBar.querySelector('.tabbar-inner');
  inner.innerHTML = Object.keys(LABEL).map(k => `<button class="tab" type="button" data-tab="${k}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg><span>${LABEL[k]}</span></button>`).join('');
  inner.querySelectorAll('.tab').forEach(t => t.onclick = () => {
    const k = t.dataset.tab;
    if (k === 'home') showHome();
    else if (k === 'games') showGames();
    else if (k === 'figures') showFigures();
    else if (k === 'me') showMe();
  });
}

// ---------- Seitenmenü verschlanken ----------
document.querySelectorAll('.drawer-item[data-mode]').forEach(b => { b.style.display = 'none'; });
{
  const grp = [...document.querySelectorAll('.drawer-group')].find(g => /Arbeitsweise/.test(g.textContent));
  if (grp) grp.style.display = 'none';
  els.navFigures.style.display = 'none';
  els.navStats.style.display = 'none';
  const setLbl = els.navSetup.querySelector('span:last-child'); if (setLbl) setLbl.textContent = 'Einstellungen';
}

// ---------- Start ----------
{
  // Was nach „Spielen" umzieht, verschwindet von Start (Knöpfe bleiben für ihre Handler erhalten)
  ['homeTiles'].forEach(id => { const el = document.getElementById(id); if (el) el.style.display = 'none'; });
  ['homePitchBtn', 'homeRouletteBtn'].forEach(id => { const el = document.getElementById(id); const row = el && (el.closest('.btn-row') || el); if (row) row.style.display = 'none'; });
  els.homeHr.style.display = 'none';
  const cont = document.createElement('div'); cont.id = 'homeContinue';
  els.homeCast.parentNode.insertBefore(cont, els.homeCast.previousElementSibling);
  const recent = document.createElement('div'); recent.id = 'homeRecent';
  const scene = document.querySelector('#homePanel .home-scene');
  scene.parentNode.insertBefore(recent, scene.nextSibling);
  els.homeStoryBtn.textContent = '📖 Geschichte';
}
const GAME_INFO = {
  live: { icon: '💬', title: 'Live-Gespräch', go: () => enterLive() },
  hoerspiel: { icon: '🎧', title: 'Hörspiel', go: () => openHoerspielPicker() },
  salon: { icon: '🌙', title: 'Abendbegleitung', go: () => { const hf = hostFigure(); if (hf) startHostEvening(hf); } },
  roulette: { icon: '📹', title: 'Zufallsbegegnung', go: () => openRoulette() },
  faptap: { icon: '📺', title: 'FapTap', go: () => openFapTapBridge() },
  speed: { icon: '⏱', title: 'Speed-Dating', go: () => openSpeedDating() },
  swipe: { icon: '💘', title: 'Durchswipen', go: () => openSwipe() },
  hercall: { icon: '👑', title: 'Sie entscheidet', go: () => pickGame('hercall') },
  challenge: { icon: '🔥', title: 'Durchhalten', go: () => pickGame('challenge') },
  duel: { icon: '⚔', title: 'Duell', go: () => pickGame('duel') },
  tournament: { icon: '🏆', title: 'Turnier', go: () => pickGame('tournament') },
  adventure: { icon: '🧭', title: 'Abenteuer', go: () => pickGame('adventure') },
  story: { icon: '📖', title: 'Geschichte', go: () => enterStory() },
  pitches: { icon: '🃏', title: 'Karten des Abends', go: () => openPitches(false) },
  campfire: { icon: '🔥', title: 'Lagerfeuer', go: () => openCampfire() },
  discover: { icon: '🔬', title: 'Entdecken', go: () => pickGame('discover') },
  couple: { icon: '👫', title: 'Zu zweit', go: () => openCouple() },
  talk: { icon: '🗣', title: 'Wünsche ansprechen', go: () => openTalk() },
  showcase: { icon: '🎬', title: 'Vorgemacht', go: () => openShowcase() },
  // 4.04: früher nachträglich in den jeweiligen Spiel-Abschnitten eingehängt
  arcade: { icon: '🌠', title: 'Versuchung', go: () => arChoose() },
  rhythm: { icon: '🎵', title: 'Im Takt', go: () => rtChoose() },
  deadline: { icon: '⏱', title: 'Auf die Minute', go: () => dlOpenSetup() },
  silent: { icon: '🤫', title: 'Ohne Worte', go: () => openSilentGame() },
  scroll: { icon: '🌀', title: 'Wisch-Rausch', go: () => openScrollGame() },
  evening: { icon: '🌒', title: 'Abend starten', go: () => startEvening() },
  quatschen: { icon: '💭', title: 'Einfach quatschen', go: () => startFreeTalk() },
  foyer: { icon: '🛎️', title: 'Empfang', go: () => openFoyer() },
  breath: { icon: '🌬️', title: 'Atem führen', go: () => openBreathLead() },
};
// Untertitel der Spiel-Kacheln (4.04: die Arcade-, Minuten- und Flaschen-Zeilen standen vorher in vier Wickeln verteilt)
function gameSub(key) {
  try {
    const r = gameRecords();
    if (key === 'arcade') { const b = arBest(); return b ? `Rekord ${b.toLocaleString('de-DE')}` : 'ausweichen, abwehren, durchhalten'; }
    if (key === 'rhythm') { const b = g3Scores('companion_rhythm')[0]; return b ? `Rekord ${b.score.toLocaleString('de-DE')} (${b.grade})` : 'Noten im Takt, sie übernimmt'; }
    if (key === 'quatschen') return 'erst mal nur reden';
    if (key === 'scroll') return 'wilde Muster, Live-Daten, Zucht';
    if (key === 'silent') { if (typeof owLogList !== 'function') return 'nur das Gerät, Zeit einstellen, Augen zu'; const l = owLogList().slice(-1)[0]; return l && l.came ? `zuletzt ${l.min} min, ${Math.abs(l.diffSec)} s ${l.diffSec >= 0 ? 'drüber' : 'früher'}` : 'nur das Gerät, Zeit einstellen, Augen zu'; }
    if (key === 'deadline') { if (typeof dlLogList !== 'function') return 'genau zur Minute kommen'; const L = dlLogList().filter(x => !x.silent); if (!L.length) return 'genau zur Minute kommen'; const b = L.reduce((m, x) => Math.min(m, Math.abs(x.diffSec)), Infinity); return `bester Wert ±${b < 60 ? b + ' s' : Math.round(b / 60) + ' Min'}`; }
    if (key === 'roulette') { const st = Object.values(rlStats()); const best = st.reduce((a, e) => Math.max(a, e.bestMs || 0), 0); return best ? `Rekord ${rlFmt(best)}` : 'wischen, halten'; }
    if (key === 'foyer') return 'sag, worauf du Lust hast';
    if (key === 'breath') return 'das Gerät atmet mit dir';
    if (key === 'faptap') { const n = (() => { try { return lmLoad().length; } catch (e) { return 0; } })(); return n ? `${n} Bewegungen gemerkt` : 'Videos aufs Gerät, mitwerten'; }
    if (key === 'speed') return `${localStorage.getItem('companion_sdCount') || 5} Figuren, je ${localStorage.getItem('companion_sdMinutes') || 3} Min`;
    if (key === 'swipe') return 'Besetzung wählen';
    if (key === 'hoerspiel') return 'mitten in einer Geschichte';
    if (key === 'salon') { const hf = hostFigure(); return hf ? latestVersion(hf).name.split(' ')[0] + ' empfängt dich' : 'die Madame stellt vor'; }
    if (key === 'hercall') { const H = herCallLog(); return H.length ? `${H.filter(x => x.verdict === 'allow').length}× erlaubt` : 'sie bestimmt das Ende'; }
    if (key === 'challenge') { const ch = Object.entries(r).filter(([k]) => k.startsWith('challenge_')).sort((a, b) => b[1].ms - a[1].ms)[0]; return ch ? `Rekord ${fmtTime(ch[1].ms)}` : 'wie lange hältst du durch?'; }
    if (key === 'duel') { const d = Object.entries(r.duelWins || {}).sort((a, b) => b[1] - a[1])[0]; return d ? `${d[0].split(' ')[0]} führt (${d[1]})` : 'zwei Figuren, du entscheidest'; }
    if (key === 'tournament') { const t = Object.entries(r.tourWins || {}).sort((a, b) => b[1] - a[1])[0]; return t ? `Titel: ${t[0].split(' ')[0]}` : 'alle gegen alle'; }
    if (key === 'adventure') return 'du wählst den Weg';
    if (key === 'story') return 'vorab geschrieben, dann anhören';
    if (key === 'pitches') { const P = pitchesToday(); return P && P.cards.length ? `${P.cards.length} Karten im Stapel` : 'Ideen deiner Figuren'; }
    if (key === 'campfire') return 'du hörst heimlich zu';
    if (key === 'discover') return 'Stimmen-Blindtest mit Puls';
    if (key === 'live') return 'freies Gespräch';
    if (key === 'couple') return 'eine Stimme führt euch beide';
    if (key === 'talk') return 'üben mit Coach';
    if (key === 'showcase') return 'zwei zeigen, wie es geht';
    if (key === 'evening') return 'ein Tipp, alles läuft';
  } catch (e) { quietErr(e); }
  return '';
}
function gameTile(key) {
  const g = GAME_INFO[key]; if (!g) return null;
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'home-tile play-tile';
  b.innerHTML = `<span class="pt-ic">${g.icon}</span><b>${esc(g.title)}</b><span>${esc(gameSub(key))}</span>`;
  b.onclick = () => g.go();
  return b;
}
// 4.19: „Abend starten" - ein Tipp genügt: letzte Live-Besetzung, Kopfhörer + Raumklang, Anruf an,
// auf Wunsch gleich der Vorhang, und die Figuren begrüßen dich (die Atmosphäre setzt sich aus der Szene)
function eveningCurtain() { return localStorage.getItem('companion_eveningCurtain') === 'true'; }
function eveningGreeting(names) {
  const late = new Date().getHours() >= 22 || new Date().getHours() < 4;
  return `(Der Abend beginnt gerade: Til kommt herein, die Kopfhörer sind auf, es ist ${late ? 'schon spät in der Nacht' : 'Abend'}. ${names.length > 1 ? 'Die Figuren sind schon da und begrüßen ihn - jede kurz, mit ihrer eigenen Art, gern auch untereinander ein Blick oder eine Bemerkung.' : 'Sie ist schon da und begrüßt ihn.'} Sagt in ein, zwei Sätzen, wo ihr seid und wie es sich gerade anfühlt, und holt ihn dann zu euch - mit einer Frage oder einer Einladung. Noch keine Bewegung, noch nichts vorwegnehmen.)`;
}
// 5.59: Handelt die gemerkte Szene nur von Figuren, die heute gar nicht dabei sind? Dann ließ die KI diese sprechen.
function sceneStrangers(scene) {
  const t = String(scene || ''), first = n => String(n || '').split(/\s+/)[0], esc1 = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const inn = n => n.length >= 4 && new RegExp('(?<!\\p{L})(?<!\\b(?:im|der|den|des|dem|ein|jeden) )' + esc1(n) + 's?(?!\\p{L})', 'u').test(t);
  if (!t || characters.some(c => !c.isUser && !c.isNarrator && inn(first(c.name)))) return '';
  return [...new Set(figureArchive.map(f => latestVersion(f)).filter(v => v && !v.isUser && !v.isNarrator).map(v => first(v.name)))].filter(inn).slice(0, 3).join(', ');
}
// 5.61: gilt für jeden Gesprächsbeginn, nicht nur für „Abend starten". Eine selbst getippte Szene bleibt immer stehen.
function sceneAufraeumen() {
  try {
    const alt = els.liveScene.value.trim(), wer = sceneStrangers(alt); if (!wer || alt === (localStorage.getItem('companion_sceneHand') || '')) return;
    els.liveScene.value = ''; safeSet('companion_sceneDesc', ''); logEvent('msg', { role: 'system', text: `Szene von einem anderen Abend weggelassen (sie handelt von ${wer}).` });
  } catch (e) { quietErr(e); }
}
function startEvening(opts) {
  opts = opts || {};
  const cast = opts.figureId ? [1] : castForHome();
  if (!cast.length) { showToast('Erst eine Besetzung wählen - danach startet der Abend mit einem Tipp', true); enterLive({ setup: true }); return; }
  if (history.length) {
    if (!confirm('Das laufende Gespräch beenden und einen neuen Abend beginnen?')) return;
    try { writeDiaries(history.slice()); } catch (e) { quietErr(e); }
    resetSession('abend');
    try { els.transcript.innerHTML = ''; } catch (e) { quietErr(e); }
  }
  safeSet('companion_callMode', 'kopfhoerer'); safeSet('companion_spatial', 'true');
  try { els.callMode.value = 'kopfhoerer'; els.liveSpatial.checked = true; } catch (e) { quietErr(e); }
  try { ensureAudioCtx(); } catch (e) { quietErr(e); }
  switchMode('live');
  freeTalk.conv = opts.quatschen ? convId : null;
  try { if (opts.quatschen) device1.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); }
  if (opts.figureId) {   // 4.20: wer angerufen hat, ist allein mit dir dran
    characters = characters.filter(c => c.isUser || c.isNarrator);
    if (!characters.some(c => c.isUser)) { const me = archiveMeFigure(); if (me) characters.unshift(characterFromVersion(me)); }
    addFigureToCast(opts.figureId);
    try { saveCharacters(); refreshCastViews(); } catch (e) { quietErr(e); }
  }
  try { renderLivePanel(); } catch (e) { quietErr(e); }
  sceneAufraeumen();
  try { els.gameSelect.value = ''; } catch (e) { quietErr(e); }   // ein Abend ist freies Gespräch, kein Spiel
  logEvent('msg', { role: 'system', text: (opts.figureId ? '📞 Angenommen: ' : '🌒 Abend gestartet mit ') + castNames().join(', ') });
  try { noteRecent('evening'); } catch (e) { quietErr(e); }
  try { els.liveStartBtn.click(); } catch (e) { enterLive({}); }
  // Den Anruf noch im selben Tipp starten - das Mikrofon braucht die Berührung
  try { if (!callActive && recognizer) els.talkBtn.click(); } catch (e) { quietErr(e); }
  if (eveningCurtain()) setTimeout(() => { try { if (inSession()) openPad(); } catch (e) { quietErr(e); } }, 1800);
  setTimeout(() => { if (currentMode === 'live' && inSession() && !history.length) askActive(opts.greeting || eveningGreeting(castNames()), { silent: true, speak: true }).catch(quietErr); }, 900);
}
// 4.20: „Sie rufen dich an" - beim Öffnen der App klingelt manchmal eine Figur an.
// Annehmen: sie beginnt mit einem Satz, warum sie anruft. Wegdrücken: beim nächsten Mal ist sie eingeschnappt.
// Nur solange die App offen ist (keine Benachrichtigung im Hintergrund), höchstens alle 4 Stunden.
const ring = { open: false, timer: 0, osc: null, tries: 0 };
function ringMaybe(why) {
  try {
    if (!ringOn() || ring.open || document.hidden || inSession() || history.length) return;
    const last = parseInt(localStorage.getItem('companion_ringLast') || '0', 10);
    if (Date.now() - last < 4 * 3600e3) return;
    const pool = surprisePool();
    if (!pool.length) return;
    if (Math.random() > (why === 'start' ? 0.35 : 0.2)) { safeSet('companion_ringLast', String(Date.now() - 3 * 3600e3)); return; }   // nicht gleich wieder würfeln
    // Bevorzugt, wer zuletzt dabei war oder lange nicht mehr
    const home = new Set(castForHome().map(c => c.figureId));
    const sorted = pool.slice().sort(() => Math.random() - 0.5).sort((a, b) => (home.has(b.f.id) ? 1 : 0) - (home.has(a.f.id) ? 1 : 0));
    const pick = Math.random() < 0.6 ? sorted[0] : pool[Math.floor(Math.random() * pool.length)];
    clearTimeout(ring.timer);
    ring.timer = setTimeout(() => { if (!inSession() && !document.hidden && !history.length) ringShow(pick.f, pick.v); }, 6000 + Math.random() * 14000);
  } catch (e) { quietErr(e); }
}
function ringTone(on) {
  try {
    if (ring.osc) { ring.osc.forEach(o => { try { o.stop(); } catch (e) { quietErr(e); } }); ring.osc = null; }
    if (navigator.vibrate) navigator.vibrate(on ? [600, 400, 600, 400, 600, 400, 600, 400, 600] : 0);
    if (!on) return;
    const ctx = spatial.ctx; if (!ctx || ctx.state !== 'running') return;   // Browser erlauben Ton erst nach einer Berührung - beim kalten Start reicht der Bildschirm
    const g = ctx.createGain(); g.gain.value = 0; g.connect(ctx.destination);
    const t0 = ctx.currentTime, oscs = [];
    [440, 480].forEach(f => { const o = ctx.createOscillator(); o.frequency.value = f; o.connect(g); o.start(t0); o.stop(t0 + 30); oscs.push(o); });
    for (let k = 0; k < 10; k++) { const a = t0 + k * 3; g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(0.08, a + 0.05); g.gain.setValueAtTime(0.08, a + 1.2); g.gain.linearRampToValueAtTime(0, a + 1.3); }
    ring.osc = oscs;
  } catch (e) { quietErr(e); }
}
function ringClose() { ring.open = false; ringTone(false); const v = document.getElementById('ringScreen'); if (v) v.remove(); }
function ringShow(f, v) {
  if (ring.open) return;
  ring.open = true; safeSet('companion_ringLast', String(Date.now()));
  const first = String(v.name).split(' ')[0];
  const el = document.createElement('div'); el.id = 'ringScreen';
  el.style.cssText = 'position:fixed; inset:0; z-index:3500; background:radial-gradient(ellipse at 50% 30%, #3a1d2c 0%, #0b0709 75%); color:#fff; display:flex; flex-direction:column; align-items:center; justify-content:space-between; padding:calc(env(safe-area-inset-top,0px) + 60px) 24px calc(env(safe-area-inset-bottom,0px) + 50px); text-align:center;';
  el.innerHTML = `<div><div style="font-size:14px; opacity:.7; letter-spacing:.08em;">EINGEHENDER ANRUF</div>
      <div style="width:132px; height:132px; border-radius:50%; overflow:hidden; margin:28px auto 18px; background:#422; display:flex; align-items:center; justify-content:center; font-size:52px; box-shadow:0 0 0 8px rgba(255,255,255,.06); animation:ringPulse 1.6s ease-in-out infinite;">${avaHtml(v.name, v.image)}</div>
      <div style="font-size:30px; font-weight:600;">${esc(first)}</div><div style="font-size:15px; opacity:.65; margin-top:6px;">ruft dich an …</div></div>
    <div style="display:flex; gap:70px;">
      <button type="button" class="ring-no" aria-label="Ablehnen" style="width:72px; height:72px; border-radius:50%; border:0; background:#d33; color:#fff; font-size:30px;">✕</button>
      <button type="button" class="ring-yes" aria-label="Annehmen" style="width:72px; height:72px; border-radius:50%; border:0; background:#2a4; color:#fff; font-size:30px;">✆</button></div>`;
  if (!document.getElementById('ringCss')) { const st = document.createElement('style'); st.id = 'ringCss'; st.textContent = '@keyframes ringPulse{0%,100%{box-shadow:0 0 0 8px rgba(255,255,255,.06)}50%{box-shadow:0 0 0 22px rgba(255,255,255,.02)}} #ringScreen img{width:100%;height:100%;object-fit:cover;}'; document.head.appendChild(st); }
  document.body.appendChild(el);
  ringTone(true);
  const missed = setTimeout(() => { if (ring.open) { ringClose(); logEvent('msg', { role: 'system', text: `📞 Verpasster Anruf von ${v.name}` }); showToast(`Verpasster Anruf von ${first}`); } }, 30000);
  el.querySelector('.ring-no').onclick = () => {
    clearTimeout(missed); ringClose();
    safeSet('companion_ringSulk', JSON.stringify({ id: f.id, name: v.name, t: Date.now() }));
    logEvent('msg', { role: 'system', text: `📞 ${v.name} weggedrückt - beim nächsten Mal ist sie eingeschnappt` });
    showToast(`${first} weggedrückt … das merkt sie sich`);
  };
  el.querySelector('.ring-yes').onclick = () => {
    clearTimeout(missed); ringClose();
    try { const so = JSON.parse(localStorage.getItem('companion_ringSulk') || 'null'); if (so && so.id === f.id) localStorage.removeItem('companion_ringSulk'); } catch (e) { quietErr(e); }
    const late = new Date().getHours() >= 22 || new Date().getHours() < 4;
    startEvening({ figureId: f.id, greeting: `(${v.name} hat Til gerade angerufen, er hat abgenommen - ihre Stimme ist direkt an seinem Ohr. Sie sagt in zwei, drei Sätzen, warum sie anruft: sie hat an ihn gedacht, ihr ist ${late ? 'spät noch' : 'heute'} etwas passiert, oder sie hat einfach Lust auf ihn - ganz in ihrer Art. Dann lockt sie ihn mit einer Frage oder Einladung in den Abend. Noch keine Bewegung.)` });
  };
}
// Eingeschnappt nach dem Wegdrücken: gilt für die ersten Wechsel des nächsten Abends mit ihr (höchstens 3 Tage lang)
function ringSulkBlock() {
  try {
    if (currentMode !== 'live' || (typeof couple !== 'undefined' && (couple.active || talk.active))) return '';
    const s = JSON.parse(localStorage.getItem('companion_ringSulk') || 'null'); if (!s) return '';
    if (Date.now() - s.t > 3 * 86400e3) { localStorage.removeItem('companion_ringSulk'); return ''; }
    const c = characters.find(x => x.figureId === s.id); if (!c) return '';
    if (sceneStep >= 4) { localStorage.removeItem('companion_ringSulk'); return ''; }
    return `\n\n${c.name} ist noch ein bisschen eingeschnappt: Til hat neulich ihren Anruf einfach weggedrückt. Das lässt sie ihn zu Beginn spüren - spitz, gespielt beleidigt, vielleicht mit einer kleinen Bedingung, bevor sie ihm verzeiht. Nicht übertreiben: nach ein paar Wechseln ist es vergessen, und die anderen dürfen sich darüber amüsieren.`;
  } catch (e) { return ''; }
}
function renderHomeExtras() {
  const cont = document.getElementById('homeContinue');
  const snap0 = lastLiveSnapshot();
  const L = lastSession() || (snap0 ? { kind: 'live', title: 'Live-Gespräch', figs: snap0.names || [], t: snap0.t } : null);
  cont.innerHTML = '';
  const live = history.length > 0;
  if (L || live) {
    const kind = live ? 'live' : L.kind;
    const info = GAME_INFO[kind] || GAME_INFO.live;
    const title = live ? (L && L.kind === 'live' ? L.title : 'Live-Gespräch') + (castNames().length ? ' mit ' + castNames().slice(0, 2).join(' & ') : '') : (L.title + (L.figs && L.figs.length && !/ mit /.test(L.title) ? ' mit ' + L.figs.slice(0, 2).join(' & ') : ''));
    const when = L ? new Date(L.t) : new Date();
    const ago = (() => { const m = Math.round((Date.now() - when) / 60000); return m < 2 ? 'gerade eben' : m < 60 ? `vor ${m} Min` : m < 1440 ? `vor ${Math.round(m / 60)} Std` : when.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' }); })();
    const card = document.createElement('button');
    card.type = 'button'; card.className = 'home-continue';
    card.innerHTML = `<span class="hc-ic">${info.icon}</span><span class="hc-tx"><span class="hc-lbl">Weitermachen</span><b>${esc(title)}</b><span>${live ? history.length + ' Nachrichten · ' : ''}${esc(ago)}</span></span><span class="hc-go">▶</span>`;
    card.onclick = () => { if (live) { switchMode('live'); updateSessionTitle(); } else info.go(); };
    // 4.76: kein laufendes Gespräch, aber ein gemerkter Live-Start → mit einem Tipp genauso weiter
    const snap = !live && snap0 && (['live', 'hercall'].includes(L.kind) || snap0.t >= L.t) ? snap0 : null;
    if (snap) {
      const sw = new Date(snap.t), sm = Math.round((Date.now() - sw) / 60000);
      const sago = sm < 2 ? 'gerade eben' : sm < 60 ? `vor ${sm} Min` : sm < 1440 ? `vor ${Math.round(sm / 60)} Std` : sw.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });
      const gname = snap.game ? ((GAME_INFO[snap.game] || {}).title || (([...els.gameSelect.options].find(o => o.value === snap.game) || {}).textContent) || '') : '';
      const where = (snap.scene || '').split(/[.,;\n]/)[0].trim().slice(0, 40);
      card.id = 'homeAgain';
      card.innerHTML = `<span class="hc-ic">🔁</span><span class="hc-tx"><span class="hc-lbl">Weiter wie letztes Mal</span><b>${esc((snap.names || []).slice(0, 3).join(' & ') + ((snap.names || []).length > 3 ? ' +' + (snap.names.length - 3) : ''))}</b><span>${esc([gname, where, sago].filter(Boolean).join(' · '))} · alles wie gehabt</span></span><span class="hc-go">▶</span>`;
      card.onclick = () => restoreLiveSnapshot(snap);
    }
    cont.appendChild(card);
  }
  // 🌒 Abend starten: ein Tipp, alles läuft
  try {
    const ec = castForHome().map(c => String(c.name).split(' ')[0]);
    if (ec.length) {
      const c0 = document.createElement('div'); c0.className = 'home-continue'; c0.id = 'homeEvening'; c0.style.cssText = 'margin-top:8px; cursor:pointer;';
      const cur = eveningCurtain();
      c0.innerHTML = `<span class="hc-ic">🌒</span><span class="hc-tx"><span class="hc-lbl">Abend starten</span><b>${esc(ec.slice(0, 3).join(' & '))}${ec.length > 3 ? ' +' + (ec.length - 3) : ''}</b><span>Kopfhörer · Raumklang · Anruf${cur ? ' · Vorhang' : ''} - ein Tipp</span></span><button type="button" class="hc-curtain" title="Vorhang gleich mit zuziehen (an/aus)" style="background:none; border:0; color:inherit; font-size:18px; padding:4px 8px; opacity:${cur ? 1 : 0.45};">🌑</button><span class="hc-go">▶</span>`;
      c0.onclick = (e) => { if (e.target.closest('.hc-curtain')) { e.stopPropagation(); safeSet('companion_eveningCurtain', cur ? 'false' : 'true'); showToast(cur ? 'Abend ohne Vorhang' : 'Abend mit Vorhang - der Bildschirm wird gleich dunkel'); renderHomeExtras(); return; } startEvening(); };
      cont.appendChild(c0);
    }
  } catch (e) { quietErr(e); }
  // Nächste Folge: die zuletzt erzählte Besetzung mit ihrem offenen Faden wieder aufnehmen
  try {
    const all = threadsAll(), th = Object.values(all).filter(x => x.ids && x.ids.length && x.next).sort((a, b) => b.t - a.t)[0];
    if (th && !live) {
      const c2 = document.createElement('button'); c2.type = 'button'; c2.className = 'home-continue'; c2.style.marginTop = '8px';
      c2.innerHTML = `<span class="hc-ic">🎬</span><span class="hc-tx"><span class="hc-lbl">Nächste Folge ${th.ep + 1}</span><b>${esc(th.names.map(n => n.split(' ')[0]).join(' & '))}</b><span>${esc(th.next)}</span></span><span class="hc-go">▶</span>`;
      c2.onclick = () => {
        switchMode('live');   // lädt die Live-Besetzung - danach ersetzen (wie beim Wechsel aus der Geschichte)
        characters = characters.filter(c => c.isUser || c.isNarrator);
        th.ids.forEach(id => { if (getFigure(id)) addFigureToCast(id); });
        try { saveCharacters(); refreshCastViews(); } catch (e) { quietErr(e); }
        enterLive({ setup: true });
      };
      cont.appendChild(c2);
    }
  } catch (e) { quietErr(e); }
  // 🌙 Abendbegleitung: eine Figur führt dich durch den ganzen Abend
  try {
    if (!live) {
      const hf = hostFigure();
      if (hf) {
        const hv = latestVersion(hf), c3 = document.createElement('div'); c3.className = 'home-continue'; c3.style.cssText = 'margin-top:8px; cursor:pointer;';
        c3.innerHTML = `<span class="hc-ic">🌙</span><span class="hc-tx"><span class="hc-lbl">Abendbegleitung</span><b>${esc(hv.name.split(' ')[0])} führt dich durch den Abend</b><span>schlägt dir Ideen vor, holt andere dazu · etwa ${guidedMin()} min</span></span><button type="button" class="hc-swap" title="Andere Begleitung" style="background:none; border:0; color:inherit; font-size:18px; padding:4px 8px;">↻</button><span class="hc-go">▶</span>`;
        c3.onclick = (e) => { if (e.target.closest('.hc-swap')) { e.stopPropagation(); hostNext(); renderHomeExtras(); return; } startHostEvening(hf); };
        cont.appendChild(c3);
      }
    }
  } catch (e) { quietErr(e); }
  try {
    if (!live) { const c4 = document.createElement('button'); c4.type = 'button'; c4.className = 'home-continue'; c4.style.marginTop = '8px';
      c4.innerHTML = `<span class="hc-ic">🎧</span><span class="hc-tx"><span class="hc-lbl">Hörspiel</span><b>Mitten in einer Geschichte</b><span>die Figuren erzählen und erleben - du hörst zu, lenkst oder steigst ein</span></span><span class="hc-go">▶</span>`;
      c4.onclick = openHoerspielPicker; cont.appendChild(c4); }
  } catch (e) { quietErr(e); }
  const rec = document.getElementById('homeRecent');
  rec.innerHTML = '';
  const keys = recentGames().filter(k => GAME_INFO[k] && k !== 'live').slice(0, 2);
  if (keys.length) {
    rec.innerHTML = '<div class="home-label">Zuletzt gespielt</div>';
    const grid = document.createElement('div'); grid.className = 'home-tiles';
    keys.forEach(k => grid.appendChild(gameTile(k)));
    if (keys.length === 1) grid.appendChild(gameTile('roulette' === keys[0] ? 'speed' : 'roulette'));
    rec.appendChild(grid);
  }
}
{
  const orig = renderHome;
  renderHome = function () { orig(); try { renderHomeExtras(); } catch (e) { console.error(e); } };
}
els.homeLiveBtn.onclick = () => enterLive({ setup: true });
els.homeStoryBtn.onclick = () => enterStory();


// ======================= EMPFANG (4.51) =======================
// Eine Empfangsdame im Foyer: Sie fragt kurz im Gespräch, worauf Til Lust hat, wie lange und mit wem, macht
// knappe Vorschläge und stellt dann Szene und Besetzung zusammen. Mit Zeitziel läuft es als „Auf die Minute" -
// die Figuren kennen das Ziel und arbeiten darauf hin. Sie selbst spielt nicht mit und hat eine eigene Stimme.
const FOYER_ROLE = '__empfang';
const FOYER_NAME = 'Odette';   // 4.56: vorher Liora - die gibt es schon als Figur
const foyer = { open: false, msgs: [], plan: null, rec: null, listening: false, busy: false, token: 0, wantMic: true, call: false, buf: [], bufTimer: null, pending: '', tick: null, speaking: false };
// Stimme: eigene Wahl, sonst automatisch eine, die keine Figur benutzt - am liebsten reif, ruhig, klar
function foyerVoiceId() {
  const own = localStorage.getItem('companion_foyerVoice'); if (own) return own;
  const list = (typeof elevenVoiceCache !== 'undefined' && elevenVoiceCache) || []; if (!list.length) return '';
  const used = new Set(figureArchive.map(f => latestVersion(f)).filter(Boolean).map(v => v.elevenVoice).filter(Boolean));
  const score = v => {
    const L = v.labels || {}, txt = (JSON.stringify(L) + ' ' + (v.description || '') + ' ' + v.name).toLowerCase();
    let sc = used.has(v.voice_id) || used.has(v.name) ? -100 : 0;
    if (/female|frau|woman/.test(txt)) sc += 10; else if (/\bmale\b/.test(txt)) sc -= 20;
    if (/middle|mature|elegant|professional|calm|clear|crisp|confident|polite|warm/.test(txt)) sc += 4;
    if (/breathy|seduct|sultry|whisper|young/.test(txt)) sc -= 4;   // nicht wie die Figuren klingen
    if (/german|deutsch/.test(txt)) sc += 3;
    return sc;
  };
  const best = list.slice().sort((a, b) => score(b) - score(a))[0];
  return best ? best.voice_id : '';
}
function foyerFigureBrief() {
  return figureArchive.map(f => latestVersion(f)).filter(v => v && !v.isUser && !v.isNarrator).map(v => {
    const art = ((String(v.appearance || '').match(/^\s*Art\s*:\s*(.+)$/mi) || [])[1] || '').trim();
    const tr = (v.traits || []).slice(0, 4).map(id => (TRAIT_TEXT[id] || id).split(',')[0]).join(', ');
    return `- ${v.name}${art && !/^mensch/i.test(art) ? ' (' + art + ')' : ''}: ${tr}${v.signature ? '; Markenzeichen: ' + String(v.signature).slice(0, 70) : ''}`;
  }).join('\n');
}
function foyerSystem() {
  const recent = (() => { try { return recentGames().slice(0, 3).join(', '); } catch (e) { return ''; } })();
  return `Du bist ${FOYER_NAME}, die Empfangsdame im Foyer einer Erwachsenen-App für Til. Elegant, warm, aufmerksam, mit leisem Humor - eine Gastgeberin, keine Mitspielerin: Du spielst später NICHT mit und kommst in keiner Szene vor.
Deine Aufgabe: In einem kurzen Gespräch (höchstens drei, vier Wechsel) herausfinden, worauf Til heute Lust hat, wie viel Zeit er hat und mit welchen Figuren - und dann alles für ihn vorbereiten.
- Sprich wie am Telefon: kurz, höchstens zwei Sätze, höchstens 30 Wörter. Eine Frage auf einmal.
- Mach selbst knappe Vorschläge statt nur zu fragen (z. B. zwei passende Figuren und eine Idee für den Ort), besonders wenn er unentschlossen ist.
- Frag nach der Zeit („Wie viel Zeit hast du heute?"), wenn er sie nicht nennt. Eine Zeit wie „in zehn Minuten kommen" heißt: Zeitziel.
- Nur Figuren aus dieser Liste, mit genauem Namen:
${foyerFigureBrief()}
- Sobald du genug weißt oder er „los", „passt", „mach" sagt: fertig. Dann sagst du in einem Satz, was dich gleich erwartet, und wünschst einen schönen Abend.
${recent ? 'Zuletzt gespielt: ' + recent + '\n' : ''}Antworte NUR als JSON: {"sagt": "...", "fertig": false, "plan": null}
Wenn fertig: {"sagt": "...", "fertig": true, "plan": {"figuren": ["Name"], "minuten": 15, "kanten": 1, "szene": "2-4 Sätze: Ort, Stimmung, Ausgangslage, was die Figuren mit Til vorhaben - in der dritten Person, ohne dich"}}
"minuten" ist null, wenn er kein Zeitziel will; "kanten" 0-3 (wie oft kurz vor dem Höhepunkt angehalten wird; ohne Wunsch 1 bei mehr als 10 Minuten, sonst 0).`;
}
function foyerUi() {
  let w = document.getElementById('foyerSheet');
  if (w) return w;
  w = document.createElement('div'); w.id = 'foyerSheet';
  w.style.cssText = 'position:fixed; inset:0; z-index:3000; background:rgba(0,0,0,0.78); display:none; align-items:flex-end; justify-content:center;';
  w.innerHTML = `<div style="background:var(--bg-panel); border:1px solid var(--gold); border-radius:20px 20px 0 0; padding:18px 16px calc(env(safe-area-inset-bottom,0px) + 18px); width:100%; max-width:560px; max-height:90vh; display:flex; flex-direction:column;">
    <div style="display:flex; justify-content:space-between; align-items:center;"><b style="font-size:18px;">🛎️ Empfang · ${FOYER_NAME}</b><button type="button" class="btn-secondary fy-close" style="width:auto; height:36px; padding:0 12px;">✕</button></div>
    <div class="fy-log" style="flex:1; overflow:auto; margin:12px 0; min-height:140px; font-size:15px; line-height:1.5;"></div>
    <div class="fy-plan" style="display:none; padding:10px; border:1px solid var(--gold); border-radius:12px; margin-bottom:10px; font-size:14px;"></div>
    <div class="fy-status hint" style="margin-bottom:6px;"></div>
    <div style="display:flex; gap:8px;"><input type="text" class="fy-in" placeholder="…oder hier schreiben" style="flex:1;"><button type="button" class="btn-secondary fy-send" style="width:auto; padding:0 14px;">➤</button></div>
    <div style="display:flex; gap:8px; margin-top:8px;"><button type="button" class="btn-secondary fy-mic" style="flex:1; height:50px;">📞</button><button type="button" class="btn-primary fy-go" style="flex:2; height:50px; display:none;">✓ So machen wir's</button></div>
    <details style="margin-top:10px;"><summary class="hint" style="cursor:pointer;">Ihre Stimme</summary><select class="fy-voice" style="width:100%; margin-top:6px;"></select><p class="hint">Automatisch: eine Stimme, die keine deiner Figuren benutzt.</p></details>
  </div>`;
  document.body.appendChild(w);
  w.querySelector('.fy-close').onclick = closeFoyer;
  w.querySelector('.fy-send').onclick = () => { const i = w.querySelector('.fy-in'); const t = i.value.trim(); if (t) { i.value = ''; foyerHear(t); } };
  w.querySelector('.fy-in').onkeydown = (e) => { if (e.key === 'Enter') w.querySelector('.fy-send').click(); };
  w.querySelector('.fy-mic').onclick = () => {
    if (foyerScribeOk()) { if (foyer.call) foyerHangUp(); else foyerCall(); return; }
    foyer.wantMic = !foyer.wantMic; if (foyer.wantMic) foyerListen(); else foyerStopListen(); foyerStatus();
  };
  w.querySelector('.fy-go').onclick = () => foyerLaunch();
  w.querySelector('.fy-voice').onchange = (e) => { if (e.target.value) safeSet('companion_foyerVoice', e.target.value); else localStorage.removeItem('companion_foyerVoice'); };
  return w;
}
function foyerStatus(t) {
  const w = document.getElementById('foyerSheet'); if (!w) return;
  if (foyerScribeOk()) {
    w.querySelector('.fy-status').textContent = t != null ? t : foyer.busy ? `${FOYER_NAME} überlegt …` : foyer.call ? (foyer.speaking ? '📞 Im Gespräch - du kannst ihr jederzeit ins Wort fallen' : '📞 Im Gespräch - sprich einfach') : 'Tippe 📞, um mit ihr zu sprechen - oder schreib';
    const b = w.querySelector('.fy-mic'); b.textContent = foyer.call ? '✕ Auflegen' : '📞 Anrufen'; b.style.background = foyer.call ? '#c0394b' : ''; return;
  }
  w.querySelector('.fy-status').textContent = t != null ? t : foyer.busy ? `${FOYER_NAME} überlegt …` : foyer.listening ? '🎤 Ich höre zu …' : foyer.wantMic ? '' : 'Mikrofon aus - tippe 🎤 oder schreib';
  w.querySelector('.fy-mic').textContent = foyer.wantMic ? '🎤 an' : '🎤 aus';
}
function foyerAdd(who, text) {
  const w = foyerUi(); const log = w.querySelector('.fy-log');
  const d = document.createElement('div'); d.style.margin = '6px 0';
  d.innerHTML = who === 'her' ? `<b style="color:var(--gold);">${FOYER_NAME}:</b> ${esc(text)}` : `<span style="opacity:0.8;"><b>Du:</b> ${esc(text)}</span>`;
  log.appendChild(d); log.scrollTop = log.scrollHeight;
  logEvent('msg', { role: 'system', text: `🛎️ ${who === 'her' ? FOYER_NAME : 'Til'}: ${text}` });
}
async function foyerSay(text) {
  foyerAdd('her', text);
  foyerStopListen();
  const tk = foyer.token;
  try { noteSpokenText(text); } catch (e) { quietErr(e); }   // Echo-Schutz im Anruf
  foyer.speaking = true; foyerStatus();
  try { await prepareSpeech(text, FOYER_ROLE, false, { level: 0 }).play(); } catch (e) { quietErr(e); }
  foyer.speaking = false; foyerStatus();
  if (!foyer.open || tk !== foyer.token) return;
  if (foyer.call) { if (foyer.pending) { const p = foyer.pending; foyer.pending = ''; foyerHear(p); } return; }
  if (foyer.wantMic && !foyer.goTimer) foyerListen();
}
// 4.90: Anruf am Empfang - wie im Live-Gespräch hört ElevenLabs Scribe über das Handy-Mikrofon zu, immer offen.
// Fällst du ihr ins Wort, hört sie auf; was du sagst, geht nach der Sprechpause an sie.
function foyerScribeOk() { return speechMicMode() === 'scribe' && !!apiKeyFor('companion_elevenKey'); }
function foyerCall() {
  if (!foyer.open) return;
  foyer.call = true; foyer.wantMic = false; foyerStopListen();
  logEvent('msg', { role: 'system', text: '🛎️ Anruf am Empfang begonnen (ElevenLabs Scribe, Handy-Mikrofon)' });
  clearInterval(foyer.tick); foyer.tick = setInterval(() => { if (foyerCallOn()) scribeTick(); else clearInterval(foyer.tick); }, 1000);
  scribe.nextTryAt = 0; scribeTick(); foyerStatus();
}
function foyerHangUp() {
  if (!foyer.call) return;
  foyer.call = false; clearInterval(foyer.tick); clearTimeout(foyer.bufTimer); foyer.buf = []; foyer.pending = '';
  if (!callActive) { try { scribeStop(); } catch (e) { quietErr(e); } }
  logEvent('msg', { role: 'system', text: '🛎️ Anruf am Empfang beendet' });
  foyerStatus();
}
// Zwischenstand: Sprichst du (zwei echte Wörter oder „stopp/warte"), während sie redet, hört sie auf
function foyerInterim(text) {
  if (!foyer.call || !foyer.speaking) return;
  const t = String(text || '').trim(); if (!t || looksLikeEcho(t)) return;
  const words = t.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w && !FILLER_WORD.test(w));
  if (words.length < 2 && !hardBargeWords(t)) return;
  logEvent('msg', { role: 'system', text: `🛎️ Dazwischengeredet - ${FOYER_NAME} hört auf: ` + t });
  try { interruptPlayback(); } catch (e) { quietErr(e); }
}
// Fertige Sätze sammeln bis zur Sprechpause, dann an sie
function foyerScribeText(tx) {
  if (!foyer.call) return;
  if (looksLikeEcho(tx)) { logEvent('msg', { role: 'system', text: '🛎️ Erkannt, aber ignoriert (ihre eigene Stimme): ' + tx }); return; }
  if (!hasRealWord(tx)) return;
  foyer.buf.push(tx);
  clearTimeout(foyer.bufTimer);
  const done = /[.!?]["“”»«)]*\s*$/.test(tx) && !/(\.\.\.|…)\s*$/.test(tx);
  foyer.bufTimer = setTimeout(() => {
    const all = foyer.buf.join(' ').replace(/\s+/g, ' ').trim(); foyer.buf = [];
    if (!all || !foyer.call) return;
    if (foyer.busy || foyer.speaking) { foyer.pending = (foyer.pending ? foyer.pending + ' ' : '') + all; if (foyer.speaking && !foyer.busy) { try { interruptPlayback(); } catch (e) { quietErr(e); } } return; }
    foyerHear(all);
  }, Math.max(500, done ? speechGapMs() - 600 : speechGapMs() - 200));
}
function foyerListen() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (foyer.call || foyerScribeOk()) { foyerStatus(); return; }   // 4.90: mit Scribe nur über den Anrufknopf
  if (!SR || !foyer.open || foyer.busy) { foyerStatus(); return; }
  if (!foyer.rec) {
    const r = new SR(); r.lang = (localStorage.getItem('companion_lang') === 'en') ? 'en-US' : 'de-DE'; r.continuous = false; r.interimResults = false;
    r.onresult = (ev) => { const x = ev.results[ev.results.length - 1]; const t = x && x[0] && x[0].transcript.trim(); if (t) { foyer.heard = true; foyerHear(t); } };
    r.onend = () => { foyer.listening = false; foyerStatus(); if (foyer.open && foyer.wantMic && !foyer.busy && !foyer.heard && !foyer.goTimer) setTimeout(() => { if (foyer.open && !foyer.busy && !foyer.listening) foyerListen(); }, 300); foyer.heard = false; };
    r.onerror = (e) => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { foyer.wantMic = false; foyerStatus(); } };
    foyer.rec = r;
  }
  try { foyer.rec.start(); foyer.listening = true; } catch (e) { quietErr(e); }
  foyerStatus();
}
function foyerStopListen() { foyer.listening = false; try { foyer.rec && foyer.rec.abort(); } catch (e) { quietErr(e); } }
async function foyerHear(text) {
  if (foyer.busy) return;
  clearTimeout(foyer.goTimer); foyer.goTimer = 0;
  foyerAdd('me', text); foyer.msgs.push({ role: 'user', content: text });
  foyer.busy = true; foyerStopListen(); foyerStatus();
  const tk = foyer.token;
  let j = null;
  try {
    const provider = localStorage.getItem('companion_llmProvider') || 'venice';
    // 4.91: Antwortet das Gesprächsmodell nicht binnen 5 s, fragt die App zusätzlich das schnelle Bewegungsmodell - die erste Antwort gewinnt
    const sys = foyerSystem(), msgs = foyer.msgs.slice(-12);
    const main = callProvider(provider, sys, msgs, 0.7, taskBudget('chat', 700), { task: 'chat' });
    const fast = (typeof taskModelName === 'function' && taskModelName('motion')) || '';
    const raw = !fast || fast === taskModelName('chat') ? await main : await new Promise((resolve, reject) => {
      let done = false, fails = 0, started = 1, timer = null;
      const fail = e => { if (!done && ++fails >= started) { if (started === 1) { clearTimeout(timer); startFast(); } else { done = true; reject(e || new Error('leer')); } } };
      const win = x => { if (done) return; if (String(x || '').trim()) { done = true; clearTimeout(timer); resolve(x); } else fail(); };
      const startFast = () => { if (done || started > 1) return; started = 2;
        whyLog('Empfang: Antwort dauert zu lange - frage zusätzlich das schnelle Modell ' + fast);
        callProvider(provider, sys, msgs, 0.7, 900, { task: 'chat', model: fast }).then(win, fail); };
      main.then(win, fail);
      timer = setTimeout(startFast, 5000);
    });
    j = parseJsonLoose(raw);
    if (!j || !j.sagt) j = { sagt: String(raw || '').replace(/[{}"]/g, '').slice(0, 220), fertig: false };
  } catch (e) { j = { sagt: 'Verzeih, da ist mir etwas dazwischengekommen. Sag es mir bitte noch einmal?', fertig: false }; }
  if (tk !== foyer.token || !foyer.open) return;
  foyer.busy = false;
  foyer.msgs.push({ role: 'assistant', content: JSON.stringify(j) });
  if (j.fertig && j.plan) foyerShowPlan(j.plan);
  foyerSay(String(j.sagt || '').trim());
}
function foyerResolve(plan) {
  const all = figureArchive.filter(f => { const v = latestVersion(f); return v && !v.isUser && !v.isNarrator; });
  const names = all.map(f => latestVersion(f).name);
  const ids = [];
  (Array.isArray(plan.figuren) ? plan.figuren : []).forEach(n => { const m = matchSpeakerName(String(n), names); const f = m && all.find(x => latestVersion(x).name === m); if (f && !ids.includes(f.id)) ids.push(f.id); });
  const min = Number(plan.minuten) > 0 ? Math.max(5, Math.min(60, Math.round(Number(plan.minuten)))) : null;
  const edges = Math.max(0, Math.min(3, Math.round(Number(plan.kanten) || 0)));
  return { ids: ids.slice(0, 4), min, edges, scene: String(plan.szene || '').trim().slice(0, 900) };
}
function foyerShowPlan(plan) {
  foyer.plan = foyerResolve(plan);
  const P = foyer.plan, w = foyerUi(), box = w.querySelector('.fy-plan');
  if (!P.ids.length) { foyer.plan = null; return; }
  box.innerHTML = `<b>Vorbereitet:</b> ${esc(P.ids.map(id => latestVersion(getFigure(id)).name).join(', '))}${P.min ? ` · ⏱ ${P.min} Min${P.edges ? `, ${P.edges} Kante${P.edges > 1 ? 'n' : ''}` : ''}` : ' · ohne Zeitziel'}<div class="hint" style="margin-top:4px;">${esc(P.scene)}</div>`;
  box.style.display = ''; w.querySelector('.fy-go').style.display = '';
  logEvent('msg', { role: 'system', text: `🛎️ Plan: ${P.ids.map(id => latestVersion(getFigure(id)).name).join(', ')}, ${P.min ? P.min + ' Min, ' + P.edges + ' Kanten' : 'ohne Zeitziel'} - ${P.scene}` });
  // Nach ihrem letzten Satz geht es von selbst los - oder sofort mit dem Knopf
  const tk = foyer.token;
  // 5.40: Sagst du danach noch etwas („nein, lieber mit …"), wird der Start abgeblasen; spricht sie noch, wird gewartet
  const los = () => { foyer.goTimer = 0; if (!foyer.open || tk !== foyer.token || !foyer.plan) return; if (foyer.speaking) { foyer.goTimer = setTimeout(los, 1000); return; } foyerLaunch(); };
  clearTimeout(foyer.goTimer); foyer.goTimer = setTimeout(los, 12000);
}
function foyerLaunch() {
  const P = foyer.plan; if (!P || !P.ids.length) return;
  closeFoyer();
  if (P.min) {
    dl.cast = P.ids.slice(); dl.scene = P.scene;
    dlSaveCfg(Object.assign(dlCfg(), { min: P.min, edges: P.edges }));
    dlLaunch();
    return;
  }
  try { if (game.running) endGame('neues Spiel'); } catch (e) { quietErr(e); }
  try { resetSession('Empfang'); els.transcript.innerHTML = ''; } catch (e) { quietErr(e); }
  switchMode('live');
  const meFig = archiveMeFigure();
  const me = characters.find(c => c.isUser) || (meFig ? characterFromVersion(meFig) : null);
  characters = [me, ...P.ids.map(id => characterFromVersion(getFigure(id)))].filter(Boolean);
  saveCharacters();
  try { if (!history.length) els.transcript.innerHTML = ''; } catch (e) { quietErr(e); }
  safeSet('companion_sceneDesc', P.scene);
  try { els.liveScene.value = P.scene; renderLivePanel(); } catch (e) { quietErr(e); }
  els.gameSelect.value = ''; safeSet('companion_game', '');
  els.liveStartBtn.click();
}
function openFoyer() {
  try { const r = blockedReason(); if (r) { showLimitScreen(r); return; } } catch (e) { quietErr(e); }
  const w = foyerUi();
  foyer.token++; foyer.open = true; foyer.msgs = []; foyer.plan = null; foyer.busy = false; foyer.pending = ''; foyer.buf = [];
  w.querySelector('.fy-log').innerHTML = ''; w.querySelector('.fy-plan').style.display = 'none'; w.querySelector('.fy-go').style.display = 'none';
  const sel = w.querySelector('.fy-voice');
  sel.innerHTML = '<option value="">automatisch</option>' + ((typeof elevenVoiceCache !== 'undefined' && elevenVoiceCache) || []).map(v => `<option value="${esc(v.voice_id)}">${esc(v.name)}</option>`).join('');
  sel.value = localStorage.getItem('companion_foyerVoice') || '';
  w.style.display = 'flex';
  if (!elevenVoiceCache.length) { try { loadElevenVoices(true); } catch (e) { quietErr(e); } }
  const h = new Date().getHours();
  const hi = h < 11 ? 'Guten Morgen' : h < 18 ? 'Hallo' : 'Guten Abend';
  foyerSay(`${hi}, Til. Schön, dass du da bist. Worauf hast du heute Lust - und wie viel Zeit hast du?`);
}
function closeFoyer() {
  try { foyerHangUp(); } catch (e) { quietErr(e); }
  clearTimeout(foyer.goTimer); foyer.goTimer = 0;
  foyer.open = false; foyer.token++; foyer.busy = false; foyerStopListen();
  try { interruptPlayback(); } catch (e) { quietErr(e); }
  const w = document.getElementById('foyerSheet'); if (w) w.style.display = 'none';
}

// ======================= 4.54: ATEM FÜHREN =======================
// Das Gerät atmet mit: hoch beim Einatmen, runter beim Ausatmen, als weiche Kurve. Erst folgt es deinem Atem
// (aus den Atemgeräuschen übers Mikrofon, sonst aus dem Pulsgurt), dann führt es dich langsam - ruhiger zum
// Hinauszögern oder schneller zum Steigern. Der Kreis auf dem Bildschirm atmet im selben Takt.
const br = { on: false, mode: 'ruhiger', rate: 12, target: 12, measured: null, timer: null, phaseUp: true, startedAt: 0, lastAdjust: 0, v: null };
function brMeasure() {
  try {
    const now = Date.now(), b = micSense.breaths.filter(x => now - x.t < 45000).map(x => x.t);
    if (b.length >= 4) { const d = []; for (let i = 1; i < b.length; i++) d.push(b[i] - b[i - 1]); d.sort((x, y) => x - y); const med = d[Math.floor(d.length / 2)]; if (med > 1500 && med < 15000) return Math.round(600000 / med) / 10; }
  } catch (e) { quietErr(e); }
  try { const r = breathRate(Date.now() - 60000, Date.now()); if (r && r > 3 && r < 40) return Math.round(r * 10) / 10; } catch (e) { quietErr(e); }
  return null;
}
function brUi() {
  let v = document.getElementById('brView'); if (v) return v;
  v = document.createElement('div'); v.id = 'brView';
  v.style.cssText = 'position:fixed; inset:0; z-index:3000; background:radial-gradient(circle at 50% 40%, #1a2233, #05070c); display:none; flex-direction:column; align-items:center; justify-content:space-between; padding:calc(env(safe-area-inset-top,0px) + 16px) 16px calc(env(safe-area-inset-bottom,0px) + 20px); color:#fff;';
  v.innerHTML = `<div style="width:100%; display:flex; justify-content:space-between; align-items:center;"><b style="font-size:18px;">🌬️ Atem führen</b><button type="button" class="btn-secondary br-x" style="width:auto; height:36px; padding:0 12px;">✕</button></div>
    <div style="display:flex; flex-direction:column; align-items:center; gap:18px;">
      <div class="br-circle" style="width:120px; height:120px; border-radius:50%; background:radial-gradient(circle, rgba(140,200,255,0.55), rgba(80,120,255,0.15)); box-shadow:0 0 60px rgba(120,170,255,0.45);"></div>
      <div class="br-word" style="font-size:22px; letter-spacing:0.08em;"></div>
      <div class="br-info hint" style="text-align:center; color:rgba(255,255,255,0.75);"></div>
    </div>
    <div style="width:100%; max-width:480px;">
      <div style="display:flex; gap:8px;"><button type="button" class="btn-secondary br-m" data-m="folgen" style="flex:1;">Folgen</button><button type="button" class="btn-secondary br-m" data-m="ruhiger" style="flex:1;">Ruhiger</button><button type="button" class="btn-secondary br-m" data-m="steigern" style="flex:1;">Steigern</button></div>
      <button type="button" class="btn-secondary br-mic" style="width:100%; margin-top:8px; display:none;">🎤 Atem übers Mikrofon hören</button>
    </div>`;
  document.body.appendChild(v);
  v.querySelector('.br-x').onclick = brStop;
  v.querySelectorAll('.br-m').forEach(b => b.onclick = () => { br.mode = b.dataset.m; br.lastAdjust = 0; brPaint(); logEvent('msg', { role: 'system', text: `🌬️ Atem führen: ${br.mode}` }); });
  v.querySelector('.br-mic').onclick = () => { safeSet('companion_micSense', 'true'); br.micByUs = !micSense.ctx; try { startMicSense(); } catch (e) { quietErr(e); } brPaint(); };
  br.v = v; return v;
}
function brPaint() {
  const v = br.v; if (!v) return;
  v.querySelectorAll('.br-m').forEach(b => { b.style.borderColor = b.dataset.m === br.mode ? 'var(--gold)' : ''; });
  const m = br.measured;
  v.querySelector('.br-info').innerHTML = `Dein Atem: ${m ? m.toString().replace('.', ',') + ' Züge/Min' : 'noch nicht gehört'} · Gerät: ${br.rate.toFixed(1).replace('.', ',')}/Min${br.mode !== 'folgen' ? ` → Ziel ${br.target}/Min` : ''}${device1.isConnected() ? '' : '<br>Gerät 1 ist nicht verbunden - nur der Kreis atmet'}`;
  v.querySelector('.br-mic').style.display = micSense.analyser ? 'none' : '';
}
// Alle 20 s nachstellen: Folgen = gemessener Atem, Ruhiger = in kleinen Schritten bis 6/Min, Steigern = bis 30/Min
function brAdjust() {
  const m = brMeasure(); if (m) br.measured = m;
  if (Date.now() - br.lastAdjust < 20000) return;
  br.lastAdjust = Date.now();
  if (br.mode === 'folgen') { br.target = Math.round(br.measured || br.rate); br.rate = br.measured || br.rate; }
  else {
    br.target = br.mode === 'ruhiger' ? 6 : 30;
    const base = br.measured ? (br.mode === 'ruhiger' ? Math.min(br.rate, br.measured + 1) : Math.max(br.rate, br.measured - 1)) : br.rate;
    const step = br.mode === 'ruhiger' ? -0.8 : 1.5;   // nie mehr als einen kleinen Schritt vor dem echten Atem
    br.rate = Math.max(6, Math.min(30, base + step));
    if (br.mode === 'ruhiger' && br.rate < br.target) br.rate = br.target;
    if (br.mode === 'steigern' && br.rate > br.target) br.rate = br.target;
  }
  brPaint();
}
function brBeat() {
  if (!br.on) return;
  brAdjust();
  const full = 60000 / br.rate, half = Math.round(full / 2);
  br.phaseUp = !br.phaseUp;
  const up = br.phaseUp;
  const c = br.v.querySelector('.br-circle');
  c.style.transition = `transform ${half}ms cubic-bezier(0.37,0,0.63,1)`; c.style.transform = up ? 'scale(2.1)' : 'scale(1)';
  br.v.querySelector('.br-word').textContent = up ? 'einatmen' : 'ausatmen';
  try { if (device1.isConnected()) device1.runSequence([{ type: 'move', to: up ? 900 : 120, ms: half, ease: 'sine' }]); } catch (e) { quietErr(e); }
  br.timer = setTimeout(brBeat, half);
}
function openBreathLead() {
  try { const r = blockedReason(); if (r) { showLimitScreen(r); return; } } catch (e) { quietErr(e); }
  const v = brUi();
  br.micByUs = false;
  if (micSenseEnabled() && !micSense.ctx) { br.micByUs = true; try { startMicSense(); } catch (e) { quietErr(e); } }
  br.measured = brMeasure(); br.rate = br.measured || 12; br.target = br.rate; br.lastAdjust = Date.now();
  br.on = true; br.startedAt = Date.now(); br.phaseUp = false;
  v.style.display = 'flex'; brPaint();
  logEvent('msg', { role: 'system', text: `🌬️ Atem führen gestartet: ${br.mode}, Atem ${br.measured || 'unbekannt'}, Start ${br.rate}/Min` });
  clearTimeout(br.timer); brBeat();
}
function brStop() {
  br.on = false; clearTimeout(br.timer);
  try { if (br.micByUs && !callActive && !inSession()) stopMicSense(); br.micByUs = false; } catch (e) { quietErr(e); }   // 5.40: sonst blieb das Mikrofon nach dem Schließen offen
  try { device1.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); }
  if (br.v) br.v.style.display = 'none';
  logEvent('msg', { role: 'system', text: `🌬️ Atem führen beendet nach ${Math.round((Date.now() - br.startedAt) / 60000)} Min, zuletzt ${br.rate.toFixed(1)}/Min (Atem ${br.measured || '?'})` });
}

// ---------- Spielen ----------
const PLAY_GROUPS = [
  ['Begegnungen', ['roulette', 'speed', 'swipe']],
  ['Arcade', ['arcade', 'rhythm']],
  ['Mit Gerät', ['silent', 'scroll', 'faptap', 'breath', 'deadline', 'hercall', 'challenge', 'duel', 'tournament', 'adventure', 'live']],
  ['Geführt', ['quatschen', 'foyer', 'salon', 'hoerspiel']],
  ['Zu zweit & Ansprechen', ['couple', 'talk', 'showcase']],
  ['Erzählt', ['story', 'pitches', 'campfire']],
  ['Messen', ['discover']],
];
{
  els.gamesPanel.innerHTML = '<h1 class="home-hello" style="font-size:36px;">Spielen</h1><div id="playGroups"></div>';
}
// 4.67: Spielen neu - Filter oben, Lieblinge groß zum Durchwischen, darunter schlanke Zeilen (Entwurf A)
function playFilter() { const f = localStorage.getItem('companion_playFilter') || ''; return PLAY_GROUPS.some(([t]) => t === f) ? f : ''; }
function playRow(k) {
  const g = GAME_INFO[k]; if (!g) return null;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'pl-row';
  b.innerHTML = `<span class="pl-ri">${g.icon}</span><span class="pl-tx"><b>${esc(g.title)}</b><span>${esc(gameSub(k))}</span></span><span class="pl-go">›</span>`;
  b.onclick = () => g.go(); return b;
}
function playHero(k, first) {
  const g = GAME_INFO[k]; if (!g) return null;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'pl-hcard' + (first ? ' first' : '');
  b.innerHTML = `<span class="pl-hic">${g.icon}</span><b>${esc(g.title)}</b><span>${esc(gameSub(k))}</span>${first ? '<span class="pl-play" aria-hidden="true">▶</span>' : ''}`;
  b.onclick = () => g.go(); return b;
}
function showGames() {
  showOnly('games');
  els.topbarWhere.textContent = ' · Spielen';
  const host = document.getElementById('playGroups');
  host.innerHTML = '';
  const all = PLAY_GROUPS.flatMap(([, keys]) => keys), pc = playCounts(), now = Date.now();
  const score = k => { const e = pc[k]; if (!e) return 0; return e.n * Math.exp(-(now - e.t) / (30 * 864e5)) + (now - e.t < 7 * 864e5 ? 1 : 0); };
  recentGames().forEach((k, i) => { if (!pc[k] && all.includes(k)) pc[k] = { n: 1, t: now - i * 864e5 }; });
  const filter = playFilter();
  // Filter: alle Gruppen als Knöpfe zum Wischen
  const chips = document.createElement('div'); chips.className = 'pl-chips';
  [['', 'Alle']].concat(PLAY_GROUPS.map(([t]) => [t, t])).forEach(([key, label]) => {
    const c = document.createElement('button'); c.type = 'button'; c.className = 'pl-chip' + (key === filter ? ' on' : ''); c.textContent = label;
    c.onclick = () => { safeSet('companion_playFilter', key); showGames(); };
    chips.appendChild(c);
  });
  host.appendChild(chips);
  // Lieblinge (oft und kürzlich gespielt) - nur ohne Filter
  const favs = all.filter(k => score(k) > 0).sort((a, b) => score(b) - score(a)).slice(0, 4);
  if (!filter && favs.length) {
    const h = document.createElement('div'); h.className = 'home-label play-group'; h.textContent = 'Weitermachen & Lieblinge';
    const row = document.createElement('div'); row.className = 'pl-hero';
    favs.forEach((k, i) => { const t = playHero(k, i === 0); if (t) row.appendChild(t); });
    host.append(h, row);
  }
  PLAY_GROUPS.filter(([title]) => !filter || title === filter).forEach(([title, keys]) => {
    const h = document.createElement('div'); h.className = 'home-label play-group'; h.textContent = `${title} · ${keys.length}`;
    const list = document.createElement('div'); list.className = 'pl-list';
    keys.forEach(k => { const t = playRow(k); if (t) list.appendChild(t); });
    host.append(h, list);
  });
  if (!filter || filter === 'Messen') {
    const hint = document.createElement('p'); hint.className = 'hint'; hint.style.marginTop = '14px';
    hint.textContent = 'Entdecken misst nur noch, was sich live nicht lernen lässt - am besten die Stimmen. Alles andere lernt die App nebenbei, solange der Pulsgurt verbunden ist.';
    host.appendChild(hint);
  }
}
// Spiel wählen: Einrichtungsblatt mit vorgewähltem Spiel
function pickGame(type) {
  const hc = type === 'hercall';
  safeSet('companion_herCall', hc ? 'true' : 'false');
  const hcBox = document.getElementById('liveHerCall'); if (hcBox) hcBox.checked = hc;
  if (hc) {
    safeSet('companion_arousal', 'true'); safeSet('companion_edging', 'true');
    els.liveArousal.checked = true; els.liveEdging.checked = true; els.liveEdging.disabled = els.liveEdgeGoal.disabled = false;
    const rules = document.querySelector('.rules-in-sheet'); if (rules) rules.open = true;
  }
  try { herCall.on = false; updateArousalUI(); } catch (e) { quietErr(e); }
  const g = hc || type === 'live' ? '' : type;
  els.gameSelect.value = g;
  safeSet('companion_game', g);
  updateGameOptions();
  noteRecent(type);
  enterLive({ setup: true, focus: hc ? document.getElementById('liveHerCall') : (g ? els.gameSelect : null) });
}

// ---------- Ich ----------
{
  const me = document.createElement('div');
  me.id = 'mePanel'; me.style.display = 'none';
  me.innerHTML = `<h1 class="home-hello" style="font-size:36px;">Ich</h1>
    <div id="meSummary"></div>
    <div id="meWellHost" style="margin-top:14px;"></div>
    <div class="home-label">Auswertung im Detail</div>
    <div id="meDashHost"></div>`;
  els.figuresPanel.parentNode.insertBefore(me, els.figuresPanel.nextSibling);
  els.mePanel = me;
  me.querySelector('#meDashHost').appendChild(els.dashBody);
  const well = [...document.querySelectorAll('#setupPanel > details.subsection')].find(d => /Gesunder Umgang/.test(d.querySelector('summary').textContent));
  if (well) { well.classList.add('panel'); me.querySelector('#meWellHost').appendChild(well); }
}
function showMe() {
  showOnly('me');
  els.topbarWhere.textContent = ' · Ich';
  try { renderMeSummary(); } catch (e) { console.error(e); }
  try { renderDashboard(); } catch (e) { console.error(e); }
  try { renderWellCal && renderWellCal(); } catch (e) { quietErr(e); }
}
// Statistik/Auswertung öffnen heißt seit der neuen Hülle: die Ich-Seite
function openDashboard(e) { if (e && e.preventDefault) e.preventDefault(); showMe(); }
els.navStats.onclick = () => { setDrawer(false); showMe(); };
function renderMeSummary() {
  const host = document.getElementById('meSummary');
  const U = usage(); const days = [];
  for (let i = 6; i >= 0; i--) { const d = new Date(Date.now() - i * 86400000); days.push({ m: Math.round((U[dayKey(d)] || 0) / 60), l: d.toLocaleDateString('de-DE', { weekday: 'short' }).slice(0, 2) }); }
  const max = Math.max(20, ...days.map(d => d.m));
  const week = days.reduce((a, d) => a + d.m, 0), free = days.filter(d => !d.m).length;
  const lim = wellCfg().limit;
  const L = llSummary();
  const figs = figureArchive.filter(f => { const v = latestVersion(f); return v && !v.isUser && !v.isNarrator; })
    .map(f => ({ f, C: figureComes(f) })).filter(x => x.C.n).sort((a, b) => (b.C.medals['🥇'] - a.C.medals['🥇']) || (b.C.n - a.C.n)).slice(0, 6);
  const chips = [...L.good.map(t => `<span class="me-chip up">${esc(t)}</span>`), ...L.bad.map(t => `<span class="me-chip dn">${esc(t)}</span>`)].join('');
  host.innerHTML = `
    <div class="me-card"><div class="home-label" style="margin:0 0 8px;">Diese Woche</div>
      <div class="me-bars">${days.map(d => `<div><i style="height:${Math.round(d.m / max * 100)}%"></i><span>${d.l}</span></div>`).join('')}</div>
      <p class="hint" style="margin:8px 0 0;">${Math.floor(week / 60) ? Math.floor(week / 60) + ' Std ' : ''}${week % 60} Min · ${free} Tag${free === 1 ? '' : 'e'} ohne${lim ? ' · Limit ' + lim + ' Min/Tag' : ''}</p></div>
    <div class="me-card"><div class="home-label" style="margin:0 0 8px; color:var(--gold);">🧠 Gelernt${L.minutes ? ' · ' + L.minutes + ' Min mit Gurt' : ''}</div>
      ${chips ? `<div class="me-chips">${chips}</div>` : '<p class="hint" style="margin:0;">Noch nichts gelernt. Das passiert nebenbei, solange der Pulsgurt verbunden ist.</p>'}</div>
    <div class="me-card"><div class="home-label" style="margin:0 0 8px;">Medaillen</div>
      ${figs.length ? figs.map(x => `<div class="me-medal"><span>${esc(latestVersion(x.f).name)}</span><span>${['🥇', '🥈', '🥉', '💦'].filter(k => x.C.medals[k]).map(k => k + ' ' + x.C.medals[k]).join(' · ')}</span></div>`).join('') : '<p class="hint" style="margin:0;">Noch keine - nach jedem Höhepunkt kannst du ihn bewerten.</p>'}</div>`;
}

// ---------- 🧪 Versuchsfunktionen (3.84) ----------
// Was noch nicht zuverlässig läuft, ist im Standard aus und nur über den unauffälligen Knopf ganz unten in den Einstellungen
// erreichbar: der Bewegungsgenerator der Firmware (Gerät rechnet selbst) mit Testlabor, und die 3D-Figuren.
function experimentalOn() { return localStorage.getItem('companion_experimental') === '1'; }
try { if (localStorage.getItem('companion_expMigrated') !== '1') { safeSet('companion_fwGen', '0'); safeSet('companion_expMigrated', '1'); } } catch (e) { quietErr(e); }
function applyExperimentalUi() {
  const on = experimentalOn();
  const box = document.getElementById('fwGenBox'); if (box) box.style.display = on ? '' : 'none';
  // 4.87: Das Testlabor ist immer da (Testabend-Check) - die Versuche darin nur mit Versuchsfunktionen
  const nl = document.getElementById('navLab'); if (nl) nl.style.display = '';
  try { if (document.getElementById('labView')) renderLab(); } catch (e) { quietErr(e); }
  if (!on && localStorage.getItem('companion_fwGen') === '1') { safeSet('companion_fwGen', '0'); try { fwGen.stop(); } catch (e) { quietErr(e); } }
}
function openExperimental() {
  const m = document.createElement('div'); m.style.cssText = 'position:fixed; inset:0; z-index:3200; background:rgba(0,0,0,0.75); display:flex; align-items:flex-end; justify-content:center;';
  m.innerHTML = `<div style="background:#1a1014; color:#fff; border-radius:18px 18px 0 0; padding:18px 16px calc(env(safe-area-inset-bottom,0px) + 18px); max-width:640px; width:100%; max-height:88vh; overflow:auto; border-top:1px solid rgba(255,207,77,0.5);">
    <h2 style="margin:0 0 6px; font-size:20px;">🧪 Versuchsfunktionen</h2>
    <p class="hint" style="margin:0 0 12px;">Diese Teile haben Potenzial, laufen aber noch nicht zuverlässig. Im Alltag braucht man sie nicht - die normale Bewegungssteuerung über die App funktioniert sehr gut.</p>
    <div style="border:1px solid rgba(255,255,255,0.14); border-radius:12px; padding:10px; margin-bottom:10px; font-size:13.5px; line-height:1.5;">
      <b>〰️ Gerät rechnet selbst (Bewegungsgenerator der Firmware)</b><br>
      Idee: Wellen und Zittern rechnet das Gerät selbst, die App sagt nur „Profil N an". Vorteil: läuft auch bei schlechtem WLAN glatt.<br>
      Stand: Die Profile müssen von Hand auf der Geräteseite angelegt werden (aus der App heraus blockt der Browser das Schreiben), es gibt nur fünf Plätze, und beim Wechsel zwischen Profilen hält das Gerät erst an und startet neu - die Übergänge sind nicht weich.<br>
      <span style="color:var(--gold, #ffcf4d);">Was auf Geräteseite fehlt, damit es richtig gut wird:</span> eine Bibliothek vieler Bewegungen direkt im Gerät, weiche Übergänge zwischen ihnen in der Firmware (Überblenden von Tempo, Lage und Länge statt Stopp und Neustart), Profile per WLAN-Befehl abrufbar und per Befehl änderbar (nicht nur über die Webseite), und Startphase bzw. Umkehrpunkt beim Umschalten berücksichtigen. Dann muss die App die Bewegungen nur noch abrufen.</div>
    <div style="border:1px solid rgba(255,255,255,0.14); border-radius:12px; padding:10px; margin-bottom:12px; font-size:13.5px; line-height:1.5;">
      <b>🧍 3D-Figuren</b><br>Die Figuren als bewegte 3D-Modelle. Funktioniert, ist aber noch nicht ausgereift (Posen, Licht, Leistung auf dem Handy).</div>
    <label style="display:flex; align-items:center; gap:10px; font-weight:normal; margin:0 0 14px;"><input type="checkbox" id="expOn" style="width:auto;"${experimentalOn() ? ' checked' : ''}><span>Versuchsfunktionen anzeigen (Generator-Einstellungen bei Gerät 1, Testlabor im Menü)</span></label>
    <button type="button" class="btn-primary" id="expClose">Fertig</button></div>`;
  document.body.appendChild(m);
  m.querySelector('#expOn').onchange = e => { safeSet('companion_experimental', e.target.checked ? '1' : '0'); applyExperimentalUi(); };
  const close = () => { m.remove(); try { renderSettingsView(); } catch (e) { quietErr(e); } };
  m.querySelector('#expClose').onclick = close; m.onclick = e => { if (e.target === m) close(); };
}

// ---------- Einstellungen: Gruppen mit Suche ----------
const SETTINGS_GROUPS = [
  { key: 'conn', icon: '🔌', title: 'Verbindungen', match: /^(Gerät 1|Gerät 2|Pulsgurt|Lovense|Welle)/ },
  { key: 'voice', icon: '🎙', title: 'Stimme & Klang', match: /^(Stimme & Sprachausgabe|Klang & Atmosphäre)/ },
  { key: 'ai', icon: '🖼', title: 'KI & Bilder', match: /^(KI-Anbieter|Bilder)/, extra: true },
  { key: 'safe', icon: '🔒', title: 'Schutz & Sicherung', match: /(Sperre \(PIN\)|^Sicherung)/ },
  { key: 'sync', icon: '🔄', title: 'Geräte-Abgleich', match: /Geräte-Abgleich/ },
  { key: 'view', icon: '◐', title: 'Anzeige', match: /^Anzeige/ },
];
function settingsSections() { return [...document.querySelectorAll('#setupPanel > details.subsection')]; }
function groupOf(sec) { const t = sec.querySelector('summary').textContent.replace(/[⏳🔒🧩]/g, '').trim(); const g = SETTINGS_GROUPS.find(g => g.match.test(t)); return g ? g.key : 'misc'; }
function groupSub(key) {
  try {
    if (key === 'conn') return `Gerät 1 ${devOn(device1) ? '✓' : '–'} · Gerät 2 ${devOn(device2) ? '✓' : '–'} · Gurt ${hr.connected ? '✓' : '–'} · Kopfhörer ${headsetDetected || headphoneMode() ? '✓' : '–'} · Edge ${typeof edgeConnected === 'function' && edgeConnected() ? '✓' : '–'}`;
    if (key === 'voice') { const src = localStorage.getItem('companion_ttsSource') || 'browser'; return `${src === 'elevenlabs' ? 'ElevenLabs' : 'Android-Stimme'} · Raumklang ${spatialEnabled() ? 'an' : 'aus'} · Körpergeräusche ${micSenseEnabled() ? 'an' : 'aus'}`; }
    if (key === 'ai') { const m = localStorage.getItem('companion_model_venice') || localStorage.getItem('companion_veniceModel') || ''; return `${(localStorage.getItem('companion_llmProvider') || 'venice')}${m ? ' · ' + m : ''} · Bilder ${refModel()}`; }
    if (key === 'safe') return `PIN ${pinIsSet() ? 'an' : 'aus'} · Sicherung exportieren und einspielen`;
    if (key === 'sync') { if (localStorage.getItem('companion_syncOn') !== '1') return 'Handy ↔ Tablet gleich halten · noch aus'; const l = +localStorage.getItem('companion_syncLastAt') || 0; return 'an' + (l ? ' · zuletzt ' + new Date(l).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : ' · noch kein Abgleich'); }
    if (key === 'view') return 'Bühne, Balken, Untertitel';
  } catch (e) { quietErr(e); }
  return '';
}
const settingsUi = { mode: 'menu' };
{
  const head = document.createElement('div');
  head.id = 'settingsHead';
  head.innerHTML = `<h1 class="home-hello" style="font-size:34px;">Einstellungen</h1>
    <input type="search" id="settingsSearch" placeholder="🔍 Suchen: Stimme, PIN, Bilder …" autocomplete="off">
    <div class="set-view" id="settingsView" role="group" aria-label="Ansicht der Einstellungen"><button type="button" data-v="einfach">Einfach</button><button type="button" data-v="mehr">Mehr - alle Feinheiten</button></div>
    <div id="settingsMenu"></div>
    <button type="button" class="btn-secondary" id="settingsBack" style="display:none; width:auto; margin:4px 0 12px;">‹ Alle Einstellungen</button>`;
  els.settingsPanel.insertBefore(head, els.settingsPanel.firstChild);
  // Lose Bausteine zwischen den Abschnitten (Beispieltexte) zur KI-Gruppe
  const loose = els.loadDefaultsBtn.closest('#setupPanel > *');
  if (loose) { loose.dataset.group = 'ai'; const nx = loose.nextElementSibling; if (nx && nx.tagName === 'P') nx.dataset.group = 'ai'; }
  // Konfigurator zu den Figuren
  const cfg = settingsSections().find(d => /Figuren-Konfigurator/.test(d.querySelector('summary').textContent));
  if (cfg) { cfg.classList.add('panel'); els.figuresPanel.appendChild(cfg); }
  document.getElementById('settingsSearch').oninput = (e) => { const q = e.target.value.trim(); settingsUi.mode = q ? 'search' : 'menu'; settingsUi.q = q; renderSettingsView(); };
  document.getElementById('settingsBack').onclick = () => { settingsUi.mode = 'menu'; document.getElementById('settingsSearch').value = ''; renderSettingsView(); window.scrollTo(0, 0); };
}
// 4.77: Einfach / Mehr. „Einfach" blendet Feinschalter aus, die man selten anfasst - ihre Werte gelten weiter.
// Gekennzeichnet wird der Baustein im Abschnitt, dazu seine Überschrift davor und seine Hinweise danach.
const SET_ADVANCED = [
  'motionMode', 'motionVocab', 'shortPrompt', 'taskModels',                                    // KI
  'localSpeechOnly', 'localSpeechInfo~', 'callMode', 'speechGap', 'bodySenseWhen', 'bodyEdge!',     // Stimme
  'liveMusicFollow', 'musicStyle', 'liveOverlap', 'livePrecog', 'liveBestOf',  // Klang
  'liveVoiceMotion', 'liveFillers', 'fillerPreview', 'liveBeatBreath',
  'edgeSwap',                                                                   // Edge
  'refModel', 'padAutoImage',                                                   // Bilder
  'importImagesBtn', 'galleryCleanBtn', 'galleryCleanInfo~',                                       // Sicherung
];
function settingsView() { return localStorage.getItem('companion_settingsView') === 'mehr' ? 'mehr' : 'einfach'; }
function markAdvancedSettings() {
  const secs = settingsSections(), per = new Map();
  SET_ADVANCED.forEach(key => {
    const noHints = key.endsWith('!'), uncounted = key.endsWith('~'), id = key.replace(/[!~]$/, '');
    const el = document.getElementById(id); if (!el) return;
    const sec = secs.find(s => s.contains(el)); if (!sec) return;
    let row = el; while (row.parentElement && row.parentElement !== sec) row = row.parentElement;
    if (row.parentElement !== sec) return;
    row.classList.add('set-adv');
    if (!uncounted) per.set(sec, (per.get(sec) || 0) + 1);
    const bare = n => !n.querySelector('input,select,textarea,button') && !/^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(n.tagName);
    // Überschrift davor (Label/H3 ohne eigenes Bedienteil), notfalls über Hinweise hinweg
    const back = []; let pv = row.previousElementSibling;
    while (pv && pv.tagName === 'P' && pv.classList.contains('hint') && !pv.id) { back.push(pv); pv = pv.previousElementSibling; }
    if (pv && /^(LABEL|H3|H4)$/.test(pv.tagName) && bare(pv) && !pv.classList.contains('set-adv')) { back.push(pv); back.forEach(n => n.classList.add('set-adv')); }
    // Hinweise danach gehören dazu
    if (!noHints) { let nx = row.nextElementSibling; while (nx && nx.tagName === 'P' && nx.classList.contains('hint') && !nx.id) { nx.classList.add('set-adv'); nx = nx.nextElementSibling; } }
  });
  per.forEach((cnt, sec) => {
    if (sec.querySelector(':scope > .set-more')) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-secondary set-more';
    b.textContent = `+ ${cnt} weitere Einstellung${cnt === 1 ? '' : 'en'} hier (Ansicht „Mehr")`;
    b.onclick = () => { safeSet('companion_settingsView', 'mehr'); renderSettingsView(); setTimeout(() => { try { sec.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) { quietErr(e); } }, 60); };
    sec.appendChild(b);
  });
}
try { markAdvancedSettings(); } catch (e) { quietErr(e); }
// 4.97: Stimmmodell v4 / v4 Turbo umschalten und direkt vergleichen - oben in den Einstellungen und (4.98) in den Schnelleinstellungen
function makeVoiceModelRow(id) {
  const row = document.createElement('div'); row.id = id; row.className = 'voice-model-row';
  row.style.cssText = 'display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin:0 0 12px;';
  row.innerHTML = `<span style="font-size:14px;">🎙 Stimme:</span><div class="set-view" style="flex:1; margin:0;"><button type="button" data-m="v4">v4</button><button type="button" data-m="v4turbo">v4 Turbo</button></div><button type="button" class="btn-secondary vm-compare" style="width:auto; padding:8px 12px;">▶ Vergleich</button>`;
  const paint = () => document.querySelectorAll('.voice-model-row button[data-m]').forEach(b => b.classList.toggle('on', elevenModelChoice() === b.dataset.m));
  row.querySelectorAll('button[data-m]').forEach(b => b.onclick = () => {
    safeSet('companion_elevenModel', b.dataset.m); try { els.elevenModel.value = b.dataset.m; if (els.elevenModel.onchange) els.elevenModel.onchange(); } catch (e) { quietErr(e); }
    paint(); showToast(b.dataset.m === 'v4' ? 'Stimme: v4 (beste Qualität, 1 Credit je Zeichen)' : 'Stimme: v4 Turbo (schneller, 0,5 Credits je Zeichen)');
    logEvent('msg', { role: 'system', text: 'Stimmmodell umgeschaltet: ' + (b.dataset.m === 'v4' ? 'v4' : 'v4 Turbo') });
  });
  row.querySelector('.vm-compare').onclick = async (ev) => {
    const btn = ev.currentTarget; if (btn.disabled) return;
    const pool = [...characters.filter(c => !c.isUser && !c.isNarrator), ...figureArchive.map(f => latestVersion(f)).filter(Boolean)];
    const fig = pool.find(c => c && c.elevenVoice);
    if (!fig) { showToast('Keine Figur mit ElevenLabs-Stimme gefunden', true); return; }
    const name = String(fig.name || '').split(' ')[0];
    btn.disabled = true;
    try {
      try { interruptPlayback(); } catch (e) { quietErr(e); }
      btn.textContent = '▶ v4 …'; await previewVoice(fig.elevenVoice, `[leise] Hey… ich bin ${name}. Hör genau hin: Das ist v4 - ganz nah an deinem Ohr.`, 'eleven_v4');
      btn.textContent = '▶ Turbo …'; await previewVoice(fig.elevenVoice, `[leise] Hey… ich bin ${name}. Hör genau hin: Das ist v4 Turbo - ganz nah an deinem Ohr.`, 'eleven_v4_turbo');
    } finally { btn.disabled = false; btn.textContent = '▶ Vergleich'; }
  };
  setTimeout(paint, 0);
  return row;
}
{ const head = document.getElementById('settingsView'); head.parentNode.insertBefore(makeVoiceModelRow('voiceModelQuick'), head.nextSibling); }
document.getElementById('settingsView').onclick = (e) => { const b = e.target.closest('button[data-v]'); if (!b) return; safeSet('companion_settingsView', b.dataset.v); renderSettingsView(); };
function renderSettingsView() {
  const menu = document.getElementById('settingsMenu'), back = document.getElementById('settingsBack');
  // Einfach/Mehr: die Suche findet immer alles
  const simple = settingsView() === 'einfach' && settingsUi.mode !== 'search';
  els.setupPanel.classList.toggle('set-simple', simple);
  document.querySelectorAll('#settingsView button').forEach(b => b.classList.toggle('on', b.dataset.v === settingsView()));
  const panel = els.setupPanel;
  const secs = settingsSections();
  const looseParts = [...panel.children].filter(n => n.dataset && n.dataset.group);
  if (settingsUi.mode === 'menu') {
    panel.style.display = 'none'; back.style.display = 'none'; menu.style.display = '';
    menu.innerHTML = '';
    { const lg = document.createElement('div'); lg.className = 'no-i18n'; lg.style.cssText = 'margin:0 0 10px;'; lg.innerHTML = `<div class="hint" style="margin:0;">🌐 Sprache / Language - auch die Figuren sprechen dann so</div>${langPickerHtml()}`; wireLangPicker(lg); menu.appendChild(lg); }
    SETTINGS_GROUPS.forEach(g => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'set-row';
      b.innerHTML = `<span class="set-ic">${g.icon}</span><span class="set-tx"><b>${esc(g.title)}</b><s>${esc(groupSub(g.key))}</s></span><span class="set-chev">›</span>`;
      b.onclick = () => { settingsUi.mode = g.key; renderSettingsView(); window.scrollTo(0, 0); };
      menu.appendChild(b);
    });
    if (settingsSections().some(sec => groupOf(sec) === 'misc')) { const b = document.createElement('button'); b.type = 'button'; b.className = 'set-row'; b.innerHTML = `<span class="set-ic">⋯</span><span class="set-tx"><b>Weitere</b><s>${esc(settingsSections().filter(sec => groupOf(sec) === 'misc').map(sec => sec.querySelector('summary').textContent.trim()).join(' · ').slice(0, 80))}</s></span><span class="set-chev">›</span>`; b.onclick = () => { settingsUi.mode = 'misc'; renderSettingsView(); window.scrollTo(0, 0); }; menu.appendChild(b); }
    const links = [
      ['🎛️', 'Bewegungsmuster', 'alle Muster ansehen, testen, Lücken finden', () => openMoves()],
    ].concat([['🧪', 'Testlabor', experimentalOn() ? 'Testabend-Check und Versuchsfunktionen' : 'Testabend-Check vor dem Abend', () => openLab()]]);
    links.forEach(([ic, t, s, go]) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'set-row set-link';
      b.innerHTML = `<span class="set-ic">${ic}</span><span class="set-tx"><b>${esc(t)}</b><s>${esc(s)}</s></span><span class="set-chev">›</span>`;
      b.onclick = go; menu.appendChild(b);
    });
    // Versuchsfunktionen: bewusst unauffällig ganz unten
    const ex = document.createElement('button'); ex.type = 'button'; ex.className = 'btn-secondary'; ex.style.cssText = 'width:auto; margin:22px auto 6px; display:block; font-size:12px; opacity:0.55; padding:6px 12px;';
    ex.textContent = experimentalOn() ? '🧪 Versuchsfunktionen: an' : 'Versuchsfunktionen …'; ex.onclick = () => openExperimental(); menu.appendChild(ex);
    return;
  }
  menu.style.display = 'none'; back.style.display = '';
  panel.style.display = ''; panel.open = true;
  const q = (settingsUi.q || '').toLowerCase();
  secs.forEach(sec => {
    const show = settingsUi.mode === 'search' ? sec.textContent.toLowerCase().includes(q) : groupOf(sec) === settingsUi.mode;
    sec.style.display = show ? '' : 'none';
    if (show) sec.open = true;
  });
  looseParts.forEach(n => { n.style.display = settingsUi.mode === n.dataset.group ? '' : 'none'; });
}
function showSettings(group) {
  showOnly('settings');
  els.setupPanel.open = true;
  els.topbarWhere.textContent = ' · Einstellungen';
  settingsUi.mode = group || 'menu';
  const s = document.getElementById('settingsSearch'); if (s) s.value = '';
  renderSettingsView();
}
els.saveSettingsBtn.textContent = 'Speichern';
els.saveSettingsBtn.addEventListener('click', () => { setTimeout(() => { settingsUi.mode = 'menu'; renderSettingsView(); }, 0); });

// ---------- 🎛️ Bewegungsmuster: Übersicht zum Durchklicken ----------
// Zeigt alle fertigen Muster (Wortschatz der Figuren), die Markenzeichen der Figuren und die Edge-2-Muster
// als Kurve, spielt sie als Vorschau oder am Gerät ab und zeigt, welche Kombinationen noch fehlen.
const EDGE_PATTERN_INFO = {
  wechsel: 'Kopf und Arm wechseln sich ab (Ping-Pong)', welle: 'weiche Welle zwischen Kopf und Arm', puls: 'beide pulsen gemeinsam',
  kopf: 'nur der Kopf (innen)', arm: 'nur der Arm (außen, Damm und Eier)', beide: 'beide voll', necken: 'kurze Tupfer, mal Kopf, mal Arm',
  aufwärts: 'Welle von unten (Arm) nach oben (Kopf)', abwärts: 'Welle von oben (Kopf) nach unten (Arm)', treppe: 'beide steigen Stufe für Stufe',
  herzschlag: 'Doppelschlag wie ein Herz', kitzeln: 'Kopf leise, Arm kitzelt unregelmäßig', sturm: 'wilde, zufällige Stärken', echo: 'Arm stößt an, Kopf antwortet wie ein Echo',
};
Object.entries(W7_MUSTER).forEach(([k, v]) => { if (!EDGE_PATTERN_INFO[k]) EDGE_PATTERN_INFO[k] = v[1]; });   // 5.58: alle Muster der Welle
Object.assign(EDGE_PATTERN_INFO, { rein: 'einmal von außen nach innen', raus: 'einmal von innen nach außen', 'rein-raus': 'ganzer Rhythmus hinein und heraus' });
const mv = { tab: 'muster', idx: 0, tempo: 'mittel', play: null, raf: 0 };
// Bewegung nachrechnen (wie das Gerät sie fährt) → Liste von [ms, Position]
function mvSim(steps, maxMs) {
  const out = [], dt = 40, fastGap = 60; let t = 0, pos = 500;
  const push = () => out.push([t, Math.max(0, Math.min(999, pos))]);
  const lin = (to, ms, ease) => { const from = pos, n = Math.max(1, Math.round(ms / dt)); for (let i = 1; i <= n && t < maxMs; i++) { const f = i / n; pos = from + (to - from) * (ease === 'sine' ? 0.5 - 0.5 * Math.cos(Math.PI * f) : ease === 'out' ? 1 - (1 - f) * (1 - f) : ease ? f * f : f); t += dt; push(); } pos = to; };
  push();
  for (const st of steps) {
    if (t >= maxMs) break;
    if (!st) continue;
    if (st.type === 'stop') break;
    if (st.type === 'hold') { const n = Math.round((st.ms || 0) / dt); for (let i = 0; i < n && t < maxMs; i++) { t += dt; push(); } continue; }
    if (st.type === 'move') { lin(st.to, st.ms || 800, st.ease); continue; }   // ease: true = schneller werdend, 'sine' = weich, 'out' = abbremsend
    if (st.type !== 'osc') continue;
    const end = st.ms ? Math.min(maxMs, t + st.ms) : maxMs, tex = st.texture || 'smooth', bpm = Math.max(2, st.bpm || 60);
    let up = pos < (st.low + st.high) / 2;
    if (tex === 'wellenhub') { const strokeMs = Math.max(600, Math.min(8000, 60000 / Math.max(6, bpm))), rippleMs = 60000 / Math.max(40, Math.min(320, st.vib || 150)); let pb = 0, pr = 0; while (t < end) { pb = (pb + dt / strokeMs) % 1; pr = (pr + dt / rippleMs) % 1; pos = wellenAt(pb, pr, st.low, st.high, st.amp || 70, st.side); t += dt; push(); } continue; }
    if (tex === 'zitterhub') { const strokeMs = Math.max(400, Math.min(6000, 60000 / Math.max(6, bpm))); const amp = Math.max(20, Math.min(90, 25 + (st.vib || 120) * 0.25)); let ph = 0, sg = 1; while (t < end) { ph = (ph + fastGap / strokeMs) % 1; const tri = ph < 0.5 ? ph * 2 : 2 - ph * 2; sg = -sg; pos = st.low + (st.high - st.low) * tri + sg * amp / 2; t += fastGap; push(); } continue; }
    const half = tex === 'tremor' ? Math.round(200 - (bpm / 230) * (200 - fastGap)) : Math.max(130, Math.min(4000, 30000 / bpm));
    while (t < end) {
      const to = up ? st.high : st.low; up = !up;
      if (tex === 'pulse') { lin(to, half * 0.45); const n = Math.round(half * 0.55 / dt); for (let i = 0; i < n && t < end; i++) { t += dt; push(); } }
      else lin(to, half, tex === 'accel' ? true : tex === 'sine' ? 'sine' : false);
    }
  }
  return out;
}
function mvTotal(steps) { if (!steps) return 0; let s = 0, open = false; steps.forEach(st => { if (st.type === 'osc' && !st.ms) open = true; s += st.ms || 0; }); return open ? 0 : s; }
function mvSvg(pts, w, h, maxMs, opts) {
  opts = opts || {}; if (!pts.length) return '';
  const X = ms => (ms / maxMs * w).toFixed(1), Y = p => (h - 4 - p / 999 * (h - 8)).toFixed(1);
  const d = pts.map(([ms, p], i) => (i ? 'L' : 'M') + X(ms) + ' ' + Y(p)).join('');
  const grid = opts.grid ? [250, 500, 750].map(p => `<line x1="0" x2="${w}" y1="${Y(p)}" y2="${Y(p)}" stroke="rgba(255,255,255,0.08)"/>`).join('') + `<text x="3" y="11" fill="rgba(255,255,255,0.4)" font-size="9">Spitze</text><text x="3" y="${h - 6}" fill="rgba(255,255,255,0.4)" font-size="9">ganz unten</text>` : '';
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" preserveAspectRatio="none" style="display:block;">${grid}<path d="${d}" fill="none" stroke="${opts.col || 'var(--accent, #ff6b8b)'}" stroke-width="${opts.sw || 1.6}" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>${opts.marker ? `<line class="mv-mark" x1="0" x2="0" y1="0" y2="${h}" stroke="var(--gold, #ffcf4d)" stroke-width="1.5" vector-effect="non-scaling-stroke" style="display:none"/>` : ''}</svg>`;
}
function mvEdgeSim(kind, maxMs) {   // [ms, Kopf, Arm] aus derselben Rechnung wie am Gerät
  const saved = { o: edge.override, st: edge.st }; const out = [];
  try { for (let ms = 0; ms <= maxMs; ms += 60) { edge.override = { kind: kind === 'rein-raus' ? 'reinraus' : kind, ms: /^(rein|raus)$/.test(kind) ? maxMs * 0.7 : 850, until: Infinity, t0: Date.now() - ms }; const [a, b] = edgeFollowLevels(0.06); out.push([ms, a, b]); } }
  finally { edge.override = saved.o; edge.st = saved.st; }
  return out;
}
function mvEdgeSvg(pts, w, h, maxMs) {
  const X = ms => (ms / maxMs * w).toFixed(1), Y = (v, top) => ((top ? h / 2 - 3 : h - 3) - v / 20 * (h / 2 - 8)).toFixed(1);
  const path = (k, top) => pts.map((p, i) => (i ? 'L' : 'M') + X(p[0]) + ' ' + Y(p[k], top)).join('');
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" preserveAspectRatio="none" style="display:block;"><line x1="0" x2="${w}" y1="${h / 2}" y2="${h / 2}" stroke="rgba(255,255,255,0.1)"/>${h > 80 ? `<text x="3" y="10" fill="rgba(255,255,255,0.45)" font-size="9">Kopf</text><text x="3" y="${h / 2 + 10}" fill="rgba(255,255,255,0.45)" font-size="9">Arm</text>` : ''}<path d="${path(1, true)}" fill="none" stroke="#c26bff" stroke-width="1.6" vector-effect="non-scaling-stroke"/><path d="${path(2, false)}" fill="none" stroke="#5fb8ff" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`;
}
// Einordnen: wo (Zone) und wie (Art) - für die Lücken-Übersicht
const MV_ZONES = [['spitze', 'Spitze'], ['mitte', 'Mitte'], ['unten', 'tief unten'], ['ganz', 'ganze Länge']];
const MV_KINDS = [['rund', 'weich / rund'], ['gleich', 'gleichmäßig'], ['stoss', 'harte Stöße'], ['zittern', 'Zittern'], ['steigern', 'Aufbau / schneller'], ['pause', 'mit Pausen'], ['wechsel', 'Wechsel / Überraschung']];
function mvClassify(steps) {
  const z = new Set(), k = new Set(); const osc = steps.filter(s => s.type === 'osc');
  osc.forEach(s => { const span = s.high - s.low; const mid = (s.low + s.high) / 2; z.add(span > 650 ? 'ganz' : mid >= 640 ? 'spitze' : mid <= 340 ? 'unten' : 'mitte');
    if (s.texture === 'pulse') k.add('stoss'); else if (s.texture === 'tremor' || s.texture === 'zitterhub') k.add('zittern'); else if (s.texture === 'accel') k.add('steigern'); else if (s.texture === 'sine') k.add('rund'); else k.add('gleich'); });
  steps.filter(s => s.type === 'move').forEach(s => { z.add(s.to > 800 ? 'spitze' : s.to < 250 ? 'unten' : 'mitte'); if (s.ease === 'sine' || s.ease === 'out') k.add('rund'); });
  if (steps.some(s => s.type === 'hold' && (s.ms || 0) >= 400)) k.add('pause');
  const b = osc.map(s => s.bpm || 0); if (b.length > 2 && b.slice(1).every((x, i) => x >= b[i]) && b[b.length - 1] > b[0] * 1.4) k.add('steigern');
  if (new Set(osc.map(s => (s.texture || 'smooth') + Math.round((s.low + s.high) / 300))).size >= 3) k.add('wechsel');
  return { z: [...z], k: [...k] };
}
// 5.59: Alles Gelernte einzeln: was du markiert hast, was bei jeder Figur ankam, und die Muster aus deinen Aufnahmen
function mvLearned() {
  const T = { langsam: 0, mittel: 1, schnell: 2 }, wann = t => new Date(t).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const wie = { fire: 'mit 🔥 markiert', up: 'mit 👍 markiert', puls: 'dein Puls ist gestiegen' };
  const eigene = lmLoad().slice().reverse().map(x => ({ id: 'lm' + x.t, lm: x.t, tempo: true, ruf: x.name && lmSlug(x.name) ? 'gelernt_' + lmSlug(x.name) : 'gelernt', name: `${LM_KIND[x.kind] || '🔥'} ${x.name || wann(x.t)}`,
    info: `Aus FapTap, ${wann(x.t)}, ${wie[x.kind] || 'markiert'}: ${lmWords(x)}. ${x.name ? 'Hat einen Namen - die Figuren können sie gezielt abrufen.' : 'Ohne Namen kommt sie zufällig dran, wenn eine Figur „gelernt" abruft.'}`, steps: () => lmSteps(x, T[mv.tempo]) }));
  const O = fmLoad(), figuren = [];
  figureArchive.forEach(f => { const v = latestVersion(f); if (!v || !O[f.id]) return; fmTop(f.id, 3).forEach((m, i) => figuren.push({ id: `fm${f.id}:${i}`, name: `💃 ${v.name.split(' ')[0]}${i ? ' ' + (i + 1) : ''}`, img: v.image, info: `${v.name}: ${motionInWords(m.st)}. Kam ${m.n || 1}× gut bei dir an - sie weiß das und greift es wieder auf.`, steps: () => [Object.assign({ type: 'osc', ms: 0 }, m.st)] })); });
  const echt = Object.keys(PATTERN_INFO).filter(k => /^ECHT/.test(PATTERN_INFO[k])).map(k => ({ id: k, tempo: true, name: '🎞 ' + k.replace(/_/g, ' '), info: PATTERN_INFO[k], steps: () => expandPattern(k, mv.tempo) }));
  return eigene.concat(figuren, echt);
}
function mvItems() {
  if (mv.tab === 'gelernt') return mvLearned();
  if (mv.tab === 'muster') return Object.keys(PATTERN_INFO).filter(n => !/^(markenzeichen|duett|gelernt.*)$/.test(n)).map(n => ({ id: n, name: n.replace(/_/g, ' ').replace(/ae/g, 'ä').replace(/oe/g, 'ö').replace(/ue/g, 'ü'), info: PATTERN_INFO[n], steps: () => expandPattern(n, mv.tempo), tempo: true }));
  if (mv.tab === 'sig') return figureArchive.map(f => latestVersion(f)).filter(v => v && !v.isUser && !v.isNarrator && parseSigMotion(v.sigMotion)).sort((a, b) => a.name.localeCompare(b.name)).map(v => ({ id: 'sig:' + v.name, name: v.name, info: (v.signature || '') + (sigWordsOf(v).length ? '  ·  Sie sagt dabei: ' + sigWordsOf(v).map(w => '„' + w.x + '"').join(' … ') : ''), img: v.image, steps: () => parseSigMotion(v.sigMotion) }));
  if (mv.tab === 'edge') return Object.keys(EDGE_PATTERN_INFO).map(n => ({ id: n, name: n, info: EDGE_PATTERN_INFO[n], edge: true }));
  return [];
}
function mvStopPlay(silent) {
  if (mv.raf) cancelAnimationFrame(mv.raf); mv.raf = 0;
  if (mv.play) { const p = mv.play; mv.play = null; clearTimeout(p.timer);
    if (p.dev) try { p.dev.runSequence([{ type: 'stop' }]); } catch (e) { quietErr(e); }
    if (p.edge) edge.override = { kind: 'fix', a: 0, b: 0, until: Date.now() + 800 }; }
  document.querySelectorAll('#mvView .mv-mark').forEach(m => m.style.display = 'none');
  const s = document.querySelector('#mvView .mv-sleeve'); if (s) s.style.bottom = '45%';
  if (!silent) mvRender();
}
function mvStart(item, where) {
  mvStopPlay(true);
  const v = document.getElementById('mvView'); if (!v) return;
  if (item.edge) {
    if (!edgeConnected()) { showToast('Edge ist nicht verbunden', true); return; }
    if (!edgeCommand('edge ' + item.id + ' 12s')) edge.override = { kind: item.id, until: Date.now() + 12000, t0: Date.now() };
    mv.play = { edge: true, id: item.id, timer: setTimeout(() => mvStopPlay(), 12000) }; mvRender(); return;
  }
  const steps = item.steps(); if (!steps) return;
  const total = mvTotal(steps) || 0, dur = total ? Math.min(45000, total) : 15000;
  const run = total ? steps : steps.map(s => (s.type === 'osc' && !s.ms) ? Object.assign({}, s, { ms: Math.max(2000, dur - steps.reduce((a, x) => a + (x.ms || 0), 0)) }) : s);
  const dev = where === 1 ? device1 : where === 2 ? device2 : null;
  if (dev) { if (!devOn(dev)) { showToast('Gerät ' + where + ' ist nicht verbunden', true); return; } dev.runSequence(run.concat([{ type: 'stop' }])); logEvent('msg', { role: 'system', text: `Muster vorgeführt (Gerät ${where}): ${item.name}${item.tempo ? ' ' + mv.tempo : ''}` }); }
  const pts = mvSim(run, dur);
  const lag = dev ? Math.max(0, +localStorage.getItem('companion_mvDelay') || 0) : 0;   // Bild wartet, bis das Gerät nachkommt
  mv.play = { id: item.id, dev, t0: performance.now() + lag, dur, pts, timer: setTimeout(() => mvStopPlay(), dur + lag + 300) };
  mvRender();
  const tick = () => { if (!mv.play || mv.play.id !== item.id) return; const ms = Math.max(0, performance.now() - mv.play.t0);
    const mark = document.querySelector('#mvView .mv-big .mv-mark'); if (mark) { mark.style.display = ''; const x = (ms / dur * 600).toFixed(1); mark.setAttribute('x1', x); mark.setAttribute('x2', x); }
    const i = Math.min(pts.length - 1, Math.round(ms / 40)); const s = document.querySelector('#mvView .mv-sleeve'); if (s) s.style.bottom = (pts[i] ? pts[i][1] / 999 * 78 : 40) + '%';
    mv.raf = requestAnimationFrame(tick); };
  mv.raf = requestAnimationFrame(tick);
}
function mvGapsHtml() {
  const all = Object.keys(PATTERN_INFO).filter(n => !/^(markenzeichen|duett|gelernt.*)$/.test(n)).map(n => ({ n, c: mvClassify(expandPattern(n, 'mittel') || []) }));
  const sigs = figureArchive.map(f => latestVersion(f)).filter(v => v && !v.isUser && !v.isNarrator && parseSigMotion(v.sigMotion)).map(v => ({ n: v.name, c: mvClassify(parseSigMotion(v.sigMotion)), sig: true }));
  const cell = (z, k) => all.filter(x => x.c.z.includes(z) && x.c.k.includes(k));
  const missing = [];
  const rows = MV_KINDS.map(([k, kl]) => `<tr><th style="text-align:left; padding:4px 6px 4px 0; font-weight:600; font-size:12px; width:72px; line-height:1.25;">${kl}</th>${MV_ZONES.map(([z, zl]) => { const c = cell(z, k); const sc = sigs.filter(x => x.c.z.includes(z) && x.c.k.includes(k)).length; if (!c.length) missing.push(`${kl} – ${zl}${sc ? ` (nur in ${sc} Markenzeichen)` : ''}`);
    return `<td style="padding:4px; vertical-align:top; border:1px solid rgba(255,255,255,0.08); background:${c.length ? 'rgba(95,184,255,' + Math.min(0.35, 0.08 + c.length * 0.07) + ')' : 'rgba(255,90,110,0.13)'}; font-size:11.5px; line-height:1.35;">${c.length ? c.map(x => `<a href="#" class="mv-jump" data-id="${x.n}" style="color:#fff;">${esc(x.n.replace(/_/g, ' ').replace(/ae/g, 'ä').replace(/oe/g, 'ö').replace(/ue/g, 'ü'))}</a>`).join('<br>') : `<span style="color:#ff9aa8;">fehlt${sc ? `<br><span style="opacity:.75">${sc}× Markenz.</span>` : ''}</span>`}</td>`; }).join('')}</tr>`).join('');
  const texCount = {}; all.forEach(x => x.c.k.forEach(k => texCount[k] = (texCount[k] || 0) + 1));
  return `<p class="hint" style="margin:0 0 8px;">Welche Art von Bewegung gibt es in welchem Bereich? Rot = dafür gibt es noch kein fertiges Muster (die Figuren können es trotzdem frei beschreiben). Tipp auf einen Namen, um das Muster zu öffnen.</p>
    <div style="overflow-x:auto;"><table style="border-collapse:collapse; width:100%; min-width:360px; table-layout:fixed;"><tr><th></th>${MV_ZONES.map(([, zl]) => `<th style="font-size:12px; padding:4px; font-weight:600;">${zl}</th>`).join('')}</tr>${rows}</table></div>
    <h3 style="font-size:15px; margin:14px 0 6px;">Was noch fehlt (${missing.length})</h3>
    ${missing.length ? `<ul style="margin:0; padding-left:18px; line-height:1.5;">${missing.map(m => `<li>${esc(m)}</li>`).join('')}</ul>` : '<p class="hint">Alles abgedeckt.</p>'}
    <h3 style="font-size:15px; margin:14px 0 6px;">Auf einen Blick</h3>
    <p class="hint" style="margin:0;">${all.length} Muster im Wortschatz, ${sigs.length} Figuren mit eigener Markenzeichen-Bewegung, ${Object.keys(EDGE_PATTERN_INFO).length} Edge-Muster. Arten: ${MV_KINDS.map(([k, kl]) => `${kl} ${texCount[k] || 0}`).join(' · ')}.</p>`;
}
function mvRender() {
  const v = document.getElementById('mvView'); if (!v) return; const keep = v.scrollTop;
  const items = mvItems(); if (mv.idx >= items.length) mv.idx = 0;
  const it = items[mv.idx];
  const tabs = [['muster', '🎛️ Muster'], ['gelernt', '🔥 Gelernt'], ['sig', '💋 Figuren'], ['edge', '〰️ Edge'], ['luecken', '🧩 Lücken']].map(([k, l]) => `<button type="button" class="mv-tab" data-k="${k}" style="flex:1 0 auto; padding:8px 10px; border-radius:10px; border:1px solid rgba(255,255,255,0.16); background:${mv.tab === k ? 'rgba(255,107,139,0.25)' : 'transparent'}; color:#fff; font-size:12.5px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${l}</button>`).join('');
  let body = '';
  if (mv.tab === 'luecken') body = mvGapsHtml();
  else if (!it) body = `<p class="hint">${mv.tab === 'sig' ? 'Noch keine Figur hat eine eigene Markenzeichen-Bewegung. Im Editor einer Figur entsteht sie mit „💋 Neues Markenzeichen", für alle fehlenden mit „⟳ Alle auf aktuellen Stand".' : 'Nichts da.'}</p>`;
  else {
    const playing = mv.play && mv.play.id === it.id;
    let big = '', meta = '', human = '';
    if (it.edge) { big = mvEdgeSvg(mvEdgeSim(it.id, 6000), 600, 150, 6000); meta = 'Zeigt 6 Sekunden · lila = Kopf (innen), blau = Arm (außen)'; }
    else { const st = it.steps() || []; const total = mvTotal(st), show = total || 16000; big = mvSvg(mvSim(st, show), 600, 170, show, { grid: true, marker: true, sw: 2 }); const c = mvClassify(st);
      meta = `${total ? 'Dauer ' + Math.round(total / 1000) + ' s' : 'läuft weiter, bis etwas Neues kommt (gezeigt: 16 s)'} · ${c.z.map(z => MV_ZONES.find(x => x[0] === z)[1]).join(', ')} · ${c.k.map(k => MV_KINDS.find(x => x[0] === k)[1]).join(', ')}`;
      human = sigMotionHuman(st.map(s => (s.type === 'osc' && !s.ms) ? Object.assign({}, s, { ms: Math.max(2000, show - st.reduce((a, x) => a + (x.ms || 0), 0)) }) : s)); }
    const devBtns = it.edge ? `<button type="button" class="btn-primary mv-go" data-w="e" style="flex:1;">${playing ? '■ Stopp' : '▶ Am Edge testen'}</button>`
      : `<button type="button" class="btn-secondary mv-go" data-w="0" style="flex:1;">${playing && !mv.play.dev ? '■ Stopp' : '👁 Vorschau'}</button><button type="button" class="btn-primary mv-go" data-w="1" style="flex:1;"${devOn(device1) ? '' : ' disabled title="Gerät 1 nicht verbunden"'}>${playing && mv.play.dev === device1 ? '■ Stopp' : '▶ Gerät 1'}</button>${devOn(device2) ? `<button type="button" class="btn-primary mv-go" data-w="2" style="flex:1;">${playing && mv.play.dev === device2 ? '■ Stopp' : '▶ Gerät 2'}</button>` : ''}`;
    body = `<div style="display:flex; align-items:center; gap:8px; margin:4px 0 8px;"><button type="button" class="btn-secondary mv-prev" style="width:44px; height:44px; padding:0;">‹</button>
        <div style="flex:1; text-align:center; min-width:0;"><div style="font-size:19px; font-weight:700; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${it.img ? `<span style="display:inline-block; width:26px; height:26px; border-radius:50%; overflow:hidden; vertical-align:middle; margin-right:6px;">${avaHtml(it.name, it.img)}</span>` : ''}${esc(it.name)}</div><div class="hint" style="margin:0;">${mv.idx + 1} von ${items.length}</div></div>
        <button type="button" class="btn-secondary mv-next" style="width:44px; height:44px; padding:0;">›</button></div>
      <p style="margin:0 0 8px; line-height:1.45;">${esc(it.info)}</p>
      <div style="display:flex; gap:10px; align-items:stretch;"><div class="mv-big" style="flex:1; min-width:0; border:1px solid rgba(255,255,255,0.12); border-radius:12px; padding:6px; background:rgba(255,255,255,0.03);">${big}</div>
        ${it.edge ? '' : `<div title="Hülse" style="width:34px; position:relative; border-radius:17px; background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.12);"><div class="mv-sleeve" style="position:absolute; left:3px; right:3px; height:22%; bottom:45%; border-radius:12px; background:linear-gradient(180deg, var(--accent, #ff6b8b), #b8456a); transition:bottom 40ms linear;"></div></div>`}</div>
      <p class="hint" style="margin:6px 0 8px;">${esc(meta)}</p>
      ${it.tempo ? `<div style="display:flex; gap:6px; margin-bottom:8px;">${['langsam', 'mittel', 'schnell'].map(t => `<button type="button" class="mv-tempo" data-t="${t}" style="flex:1; padding:7px; border-radius:10px; border:1px solid rgba(255,255,255,0.16); background:${mv.tempo === t ? 'rgba(255,207,77,0.22)' : 'transparent'}; color:#fff;">${t}</button>`).join('')}</div>` : ''}
      <div style="display:flex; gap:8px; margin-bottom:10px;">${devBtns}</div>
      ${it.edge ? '' : `<div style="margin:0 0 10px;"><label style="font-size:13px; font-weight:normal; display:flex; justify-content:space-between;"><span>⏱ Bild-Verzögerung zum Gerät</span><b class="mv-dlv">${+localStorage.getItem('companion_mvDelay') || 0} ms</b></label><input type="range" class="mv-dl" min="0" max="1500" step="25" value="${+localStorage.getItem('companion_mvDelay') || 0}" style="width:100%;"><p class="hint" style="margin:2px 0 0;">Spiel ein Muster am Gerät ab und schieb, bis die Hülse im Bild genau mit deinem Gerät mitgeht. Wirkt sofort, auch während es läuft.</p></div>`}
      ${human ? `<details style="margin-bottom:10px;"><summary style="cursor:pointer; font-size:13.5px;">Ablauf in Worten</summary><p class="hint" style="margin:6px 0 0; line-height:1.5;">${esc(human)}</p></details>` : ''}
      ${it.tempo ? `<p class="hint" style="margin:0 0 10px;">So rufen die Figuren es ab: <code>&lt;&lt;muster ${esc(it.ruf || it.id)} ${mv.tempo}&gt;&gt;</code></p>` : ''}
      ${it.lm ? '<div style="display:flex; gap:8px; margin-bottom:10px;"><button type="button" class="btn-secondary mv-name" style="flex:1;">✏️ Benennen</button><button type="button" class="btn-secondary mv-del" style="flex:1;">🗑 Löschen</button></div>' : ''}
      <h3 style="font-size:15px; margin:12px 0 6px;">Alle ${items.length}</h3>
      <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(140px, 1fr)); gap:8px;">${items.map((x, i) => { let mini = '';
        try { if (x.edge) mini = mvEdgeSvg(mvEdgeSim(x.id, 4000), 140, 46, 4000); else { const st = x.steps() || []; const tt = mvTotal(st) || 12000; mini = mvSvg(mvSim(st, tt), 140, 46, tt, { sw: 1.3 }); } } catch (e) { quietErr(e); }
        return `<button type="button" class="mv-pick" data-i="${i}" style="text-align:left; padding:6px; border-radius:10px; border:1px solid ${i === mv.idx ? 'var(--gold, #ffcf4d)' : 'rgba(255,255,255,0.12)'}; background:rgba(255,255,255,0.03); color:#fff; min-width:0;"><div style="font-size:12.5px; font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; margin-bottom:3px;">${esc(x.name)}</div>${mini}</button>`; }).join('')}</div>`;
  }
  v.innerHTML = `<div style="display:flex; align-items:center; gap:10px;"><h2 style="margin:0; flex:1; font-size:22px;">🎛️ Bewegungsmuster</h2><button type="button" class="btn-secondary mv-x" style="width:44px; height:44px; padding:0;">✕</button></div>
    <div style="display:flex; flex-wrap:wrap; gap:6px; margin:12px 0 10px;">${tabs}</div>${body}`;
  v.scrollTop = keep;
  v.querySelector('.mv-x').onclick = () => closeMoves();
  v.querySelectorAll('.mv-tab').forEach(b => b.onclick = () => { mvStopPlay(true); mv.tab = b.dataset.k; mv.idx = 0; mvRender(); v.scrollTop = 0; });
  const go = d => { mvStopPlay(true); mv.idx = (mv.idx + d + items.length) % items.length; mvRender(); };
  const p = v.querySelector('.mv-prev'), n = v.querySelector('.mv-next'); if (p) p.onclick = () => go(-1); if (n) n.onclick = () => go(1);
  const nm = v.querySelector('.mv-name'), del = v.querySelector('.mv-del');
  const lmChange = fn => { const L = lmLoad(), i = L.findIndex(x => x.t === it.lm); if (i < 0) return; if (fn(L, i) === false) return; mvStopPlay(true); lmSave(L); mvRender(); };
  if (nm) nm.onclick = () => lmChange((L, i) => { const t = prompt('Wie soll die Bewegung heißen? (leer = ohne Namen)', L[i].name || ''); if (t === null) return false; const n = t.trim().slice(0, 30), s = lmSlug(n);
    if (n && !s) { showToast('Bitte einen Namen mit Buchstaben nehmen', true); return false; }
    if (n && L.some((x, k) => k !== i && x.name && lmSlug(x.name) === s)) { showToast('Den Namen gibt es schon', true); return false; }
    if (n) L[i].name = n; else delete L[i].name; });
  if (del) del.onclick = () => lmChange((L, i) => { if (!confirm('Diese gemerkte Bewegung löschen?')) return false; L.splice(i, 1); });
  v.querySelectorAll('.mv-tempo').forEach(b => b.onclick = () => { mvStopPlay(true); mv.tempo = b.dataset.t; mvRender(); });
  const dl = v.querySelector('.mv-dl'); if (dl) dl.oninput = () => { const old = +localStorage.getItem('companion_mvDelay') || 0, nw = +dl.value; safeSet('companion_mvDelay', String(nw)); v.querySelector('.mv-dlv').textContent = nw + ' ms'; if (mv.play && mv.play.dev) mv.play.t0 += nw - old; };
  v.querySelectorAll('.mv-pick').forEach(b => b.onclick = () => { mvStopPlay(true); mv.idx = +b.dataset.i; mvRender(); v.scrollTop = 0; });
  v.querySelectorAll('.mv-jump').forEach(a => a.onclick = (e) => { e.preventDefault(); mv.tab = 'muster'; mv.idx = Math.max(0, mvItems().findIndex(x => x.id === a.dataset.id)); mvRender(); v.scrollTop = 0; });
  v.querySelectorAll('.mv-go').forEach(b => b.onclick = () => { const w = b.dataset.w; const playing = mv.play && mv.play.id === it.id && (w === 'e' ? mv.play.edge : w === '0' ? !mv.play.dev : mv.play.dev === (w === '1' ? device1 : device2)); if (playing) { mvStopPlay(); return; } mvStart(it, w === 'e' ? 'e' : +w); });
  // Wischen zum Durchklicken
  const big = v.querySelector('.mv-big'); if (big && items.length > 1) { let sx = null; big.ontouchstart = e => { sx = e.touches[0].clientX; }; big.ontouchend = e => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); }; }
}
function openMoves(tab) {
  let v = document.getElementById('mvView');
  if (!v) { v = document.createElement('div'); v.id = 'mvView'; v.style.cssText = 'position:fixed; inset:0; z-index:3001; background:#0c080a; color:#fff; overflow:auto; padding:calc(env(safe-area-inset-top,0px) + 14px) 16px 28px; font-size:14px;'; document.body.appendChild(v); }
  if (tab) { mv.tab = tab; mv.idx = 0; }
  mvRender();
}
function closeMoves() { mvStopPlay(true); const v = document.getElementById('mvView'); if (v) v.remove(); }

// ---------- Grenzen auch im Gerät (Firmware-Kanalgrenzen L0) ----------
// Die Firmware kann die Achse selbst begrenzen (userMin/userMax, „Device ranges"). Ist das an, schreibt die App ihre
// Grenzen bei jeder Änderung ins Gerät. Ob das Gerät dann STAUCHT (ganzer Befehlsbereich wird in die Grenzen gelegt) oder nur
// ABSCHNEIDET, klärt der Grenzen-Test im Testlabor. Beim Stauchen schickt die App danach den vollen Bereich und das Gerät
// legt ihn in deine Grenzen - auch Generator-Wellen mit 100 % bleiben dann sicher drin.
function fwRangesOn() { return localStorage.getItem('companion_fwRanges') === '1'; }
function fwRangeMode() { return localStorage.getItem('companion_fwRangeMode') || ''; }   // 'scale' | 'clamp' | ''
function fwRangeKey() { return (localStorage.getItem('companion_d1_minPos') || '50') + '-' + (localStorage.getItem('companion_d1_maxPos') || '950'); }
function fwScaleActive() { return fwRangesOn() && fwRangeMode() === 'scale' && localStorage.getItem('companion_fwRangeSynced') === fwRangeKey(); }
async function fwChannelsGet() {
  let r; try { r = await fetch(fwGen.base() + '/channelsProfile', { targetAddressSpace: 'local', cache: 'no-store', signal: AbortSignal.timeout(5000) }); }
  catch (e) { throw new Error('der Browser lässt die Webseite (https) die Einstellungen des Geräts (http) nicht lesen - Schreiben geht, Lesen nicht. Die Grenzen einmal direkt auf der Geräteseite ' + fwGen.base() + ' eintragen; die App hält ihre eigenen Grenzen ohnehin ein'); }
  if (!r.ok) throw new Error('Gerät antwortet ' + r.status); const j = await r.json();
  if (!j || !Array.isArray(j.channelProfile)) throw new Error('unbekanntes Format'); return j;
}
async function fwChannelsPost(j) {
  const r = await fetch(fwGen.base() + '/channelsProfile', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(j), targetAddressSpace: 'local', cache: 'no-store', signal: AbortSignal.timeout(6000) });
  const t = await r.text(); if (!/done/i.test(t) && !r.ok) throw new Error(t || r.status);
}
async function fwSetL0Range(minT, maxT, enabled) {
  const j = await fwChannelsGet(); const ch = j.channelProfile.find(c => c && c.name === 'L0'); if (!ch) throw new Error('Kanal L0 nicht gefunden');
  const before = { userMin: ch.userMin, userMax: ch.userMax, rangeLimitEnabled: ch.rangeLimitEnabled };
  ch.userMin = Math.round(minT); ch.userMax = Math.round(maxT); ch.rangeLimitEnabled = !!enabled;
  await fwChannelsPost(j); return before;
}
async function fwSyncRanges(quiet) {
  if (!fwRangesOn() || !device1.isConnected()) return false;
  const mn = +(localStorage.getItem('companion_d1_minPos') || 50), mx = +(localStorage.getItem('companion_d1_maxPos') || 950);
  try {
    await fwSetL0Range(mn * 10, mx * 10, true);
    device1.sendRaw('#channel-ranges-enable');
    safeSet('companion_fwRangeSynced', fwRangeKey());
    logEvent('msg', { role: 'system', text: `Grenzen ins Gerät übertragen: ${mn}-${mx} (${fwRangeMode() === 'scale' ? 'Gerät staucht' : fwRangeMode() === 'clamp' ? 'Gerät schneidet ab' : 'Art noch nicht getestet'})` });
    if (!quiet) showToast(`Grenzen ${mn}-${mx} ins Gerät übertragen`);
    return true;
  } catch (e) {
    localStorage.removeItem('companion_fwRangeSynced');
    logEvent('msg', { role: 'system', text: 'Grenzen ins Gerät übertragen ging nicht: ' + e.message });
    if (!quiet) showToast('Grenzen übertragen ging nicht: ' + e.message, true);
    return false;
  }
}
let fwSyncTimer = null;
function fwSyncSoon() { if (!fwRangesOn()) return; localStorage.removeItem('companion_fwRangeSynced'); clearTimeout(fwSyncTimer); fwSyncTimer = setTimeout(() => fwSyncRanges(false), 1500); }

// ---------- 🧪 Testlabor ----------
// Eine eigene Seite mit allen Tests zu neuen Funktionen - durchspielen, ohne ins Gespräch zu wechseln. Jeder Test sagt,
// worauf du achten sollst, und fragt danach kurz nach dem Ergebnis; die Antworten stehen im Protokoll.
const labWait = ms => new Promise(r => setTimeout(r, ms));
function labNeedDevice() { if (!device1.isConnected()) { showToast('Gerät 1 ist nicht verbunden', true); throw new Error('Gerät 1 nicht verbunden'); } }
const LAB_TESTS = [
  { id: 'fw-amp', ver: '3.71', title: 'Ausschlag des Generators', group: 'Bewegungsgenerator',
    what: 'Eine langsame Welle mit 50 % Ausschlag um die Mitte (die Gerätegrenzen sind dafür kurz aus). Dauer ca. 14 s.',
    watch: 'Nutzt die Welle etwa die HALBE Schiene (von einem Viertel bis drei Viertel) oder die GANZE?',
    answers: [['halb', 'etwa die halbe Schiene'], ['ganz', 'fast die ganze Schiene'], ['anders', 'anders / unsicher']],
    async run(say) { labNeedDevice(); fwGen.stop(); device1.setMotion({ texture: 'stop' }); await labWait(700);
      device1.sendRaw('#channel-ranges-disable'); await labWait(200);
      fwGen.slots[4] = { period: 4000, amp: 50, offset: 5000, update: 100, key: 'labtest-amp' }; await fwGen.write(); say('Profil geschrieben');
      device1.bridge(500, 700); await labWait(800); fwGen.cur = 4; device1.sendRaw('#motion-profile-set:5'); await labWait(150); device1.sendRaw('#motion-enable'); fwGen.enabled = true; say('Welle läuft …');
      await labWait(12000); fwGen.stop(); fwGen.slots[4] = null; device1.setMotion({ texture: 'stop' }); if (fwRangesOn()) device1.sendRaw('#channel-ranges-enable'); say('fertig'); },
    onAnswer(a) { if (a === 'halb' || a === 'ganz') safeSet('companion_fwAmpMode', a === 'halb' ? 'full' : 'half'); } },
  { id: 'fw-ranges', ver: '3.71', title: 'Grenzen im Gerät: stauchen oder abschneiden?', group: 'Grenzen',
    what: 'Setzt im Gerät kurz die Grenzen 30 %-70 % und fährt dann zweimal langsam von ganz unten nach ganz oben (je 4 s). Danach werden die alten Grenzen wiederhergestellt.',
    watch: 'Fährt die Hülse DURCHGEHEND (nur kürzere Strecke) - oder bleibt sie an den Enden eine Weile STEHEN, bevor es weitergeht?',
    answers: [['scale', 'fährt durchgehend, nur kürzer'], ['clamp', 'bleibt an den Enden stehen'], ['none', 'keine Wirkung, ganze Strecke'], ['anders', 'unsicher']],
    async run(say) { labNeedDevice(); fwGen.stop(); device1.setMotion({ texture: 'stop' }); await labWait(800);
      let before = null; try { before = await fwSetL0Range(3000, 7000, true); } catch (e) { say('✗ Grenzen setzen ging nicht: ' + e.message); throw e; }
      device1.sendRaw('#channel-ranges-enable'); say('Grenzen 30-70 % gesetzt'); await labWait(500);
      const L = device1.limits(); const lo = L.minPos, hi = L.maxPos;
      device1.bridge(lo, 900); await labWait(1100);
      for (let k = 0; k < 2; k++) { say(`Fahrt ${k + 1}: hoch`); device1.bridge(hi, 4000); await labWait(4300); say(`Fahrt ${k + 1}: runter`); device1.bridge(lo, 4000); await labWait(4300); }
      device1.bridge((lo + hi) / 2, 800); await labWait(900);
      try { await fwSetL0Range(before.userMin, before.userMax, before.rangeLimitEnabled); say('alte Grenzen wiederhergestellt'); } catch (e) { say('⚠ alte Grenzen zurückschreiben ging nicht: ' + e.message); }
      if (!before.rangeLimitEnabled && !fwRangesOn()) device1.sendRaw('#channel-ranges-disable');
      if (fwRangesOn()) await fwSyncRanges(true); say('fertig'); },
    onAnswer(a) { if (a === 'scale' || a === 'clamp') { safeSet('companion_fwRangeMode', a); localStorage.removeItem('companion_fwRangeSynced'); if (fwRangesOn()) fwSyncRanges(false); } } },
  { id: 'fw-install', ver: '3.67', title: 'Generator-Profile einrichten', group: 'Bewegungsgenerator',
    what: 'Schreibt fünf Profile ins Gerät (Welle langsam/mittel/schnell, Zittern oben, Wiegen mit Zufall) und prüft, ob sie angekommen sind.',
    watch: 'Erscheint unten „✓ Gegenprobe"? Danach im Test „Profile einzeln" durchprobieren.',
    answers: [['ok', '✓ Gegenprobe ok'], ['fail', '✗ ging nicht']],
    async run(say) { labNeedDevice(); await fwInstallProfiles(); const o = document.getElementById('fwOut'); if (o) say(o.textContent.split('\n').slice(-1)[0]); } },
  { id: 'fw-each', ver: '3.66', title: 'Generator-Profile einzeln', group: 'Bewegungsgenerator',
    what: 'Spielt die fünf Profile nacheinander je 6 s (Welle langsam, mittel, schnell, Zittern oben, Wiegen mit Zufall), dann Stopp.',
    watch: 'Laufen alle fünf glatt und so, wie der Name sagt? Bleibt alles innerhalb deiner Grenzen?',
    answers: [['ok', 'alle passen'], ['teils', 'manche nicht'], ['fail', 'geht nicht']],
    async run(say) { labNeedDevice(); fwGen.stop(); device1.setMotion({ texture: 'stop' }); await labWait(700);
      // Die App beschreibt die fünf Plätze sonst selbst (Wellen aus der Geschichte) - vorher waren hier deshalb gar nicht die
      // fünf Muster drin, sondern überschriebene Plätze (darum war „Zittern" langsam und die letzten kaum verschieden)
      say('spielt die fünf Profile, die im Gerät gespeichert sind'); await labWait(300);
      for (let i = 1; i <= 5; i++) { say(`Profil ${i}: ${FW_PROFILES[i - 1].name}`); device1.sendRaw('#motion-profile-set:' + i); if (i === 1) { await labWait(150); device1.sendRaw('#motion-enable'); } await labWait(6000); }
      device1.sendRaw('#motion-disable'); fwGen.enabled = false; device1.setMotion({ texture: 'stop' }); say('fertig'); } },
  { id: 'fw-trans', ver: '3.70', title: 'Übergänge zwischen Wellen', group: 'Bewegungsgenerator',
    what: 'Langsame Welle → schnelle Welle MIT weichem Übergang → mittlere Welle OHNE Übergang → Stopp (ca. 25 s).',
    watch: 'Welcher Wechsel war glatter, 2 oder 3? Läuft eine neue Welle von der Mitte los oder springt sie erst nach oben/unten?',
    answers: [['mit', 'mit Übergang glatter'], ['ohne', 'ohne Übergang glatter'], ['gleich', 'kein Unterschied'], ['sprung', 'neue Welle springt erst']],
    async run(say) { labNeedDevice(); say('läuft …'); document.getElementById('fwTransTest').click(); await labWait(23000); say('fertig'); },
    onAnswer(a) { if (a === 'ohne') safeSet('companion_fwBridge', '0'); if (a === 'mit') safeSet('companion_fwBridge', '1'); } },
  { id: 'sine', ver: '3.62', title: 'Weiche Wellen über die App', group: 'Bewegung',
    what: 'Dieselbe Welle zweimal je 8 s: erst gleichmäßig (Zacken), dann weich (Sinus), beide von der App übers WLAN geschickt.',
    watch: 'Spürst du den Unterschied an den Umkehrpunkten? Ruckelt die weiche Version?',
    answers: [['besser', 'weich ist besser'], ['ruckelt', 'weich ruckelt'], ['gleich', 'kein Unterschied']],
    async run(say) { labNeedDevice(); const was = localStorage.getItem('companion_fwGen'); safeSet('companion_fwGen', '0'); fwGen.stop();
      try { say('1/2 gleichmäßig'); device1.setMotion({ low: 100, high: 900, bpm: 30, texture: 'smooth' }); await labWait(8000); say('2/2 weich'); device1.setMotion({ low: 100, high: 900, bpm: 30, texture: 'sine' }); await labWait(8000); }
      finally { device1.setMotion({ texture: 'stop' }); if (was !== null) safeSet('companion_fwGen', was); else localStorage.removeItem('companion_fwGen'); } say('fertig'); } },
  { id: 'sig-calm', ver: '3.63', title: 'Ruhe nach dem Markenzeichen', group: 'Bewegung',
    what: 'Ein kurzes, schnelles Markenzeichen und danach die neue Beruhigung (abbremsend tief, still, ruhig weich unten).',
    watch: 'Ist das Ende des Markenzeichens klar abgegrenzt?',
    answers: [['ok', 'klar abgegrenzt'], ['zulang', 'Ruhe zu lang'], ['zukurz', 'Ruhe zu kurz']],
    async run(say) { labNeedDevice(); say('Markenzeichen …'); device1.runSequence(parseSigMotion('stoßen 850-980@170 1,5s | halten 0,8s | stoßen 100-980@190 2s').concat(SIG_CALM()));
      await labWait(12000); device1.setMotion({ texture: 'stop' }); say('fertig'); } },
];
// Abfrage nach einem Testschritt: Antwort antippen, optional etwas dazuschreiben, oder „Nochmal abspielen"
function labAsk(title, question, answers) {
  return new Promise(res => {
    const m = document.createElement('div'); m.id = 'labAsk';
    m.style.cssText = 'position:fixed; left:0; right:0; bottom:0; z-index:3100; background:#1a1014; border-top:1px solid rgba(255,207,77,0.5); border-radius:18px 18px 0 0; padding:16px 16px calc(env(safe-area-inset-bottom,0px) + 16px); color:#fff; box-shadow:0 -10px 40px rgba(0,0,0,0.6);';
    m.innerHTML = `<div class="hint" style="margin:0 0 4px;">${esc(title)}</div><div style="font-size:16px; font-weight:600; line-height:1.4; margin-bottom:10px; white-space:pre-line;">${esc(question)}</div>
      <div style="display:flex; flex-wrap:wrap; gap:8px;">${answers.map(([k, l]) => `<button type="button" class="la-a" data-a="${esc(k)}" style="padding:10px 14px; border-radius:18px; border:1px solid rgba(255,255,255,0.22); background:rgba(255,255,255,0.06); color:#fff; font-size:14px;">${esc(l)}</button>`).join('')}</div>
      <div style="display:flex; gap:8px; margin-top:10px;"><input type="text" class="la-note" enterkeyhint="send" placeholder="Eigene Worte (optional) - mit ➤ abschicken" style="flex:1; min-width:0;"><button type="button" class="btn-primary la-send" style="width:auto; padding:0 16px;">➤</button></div>
      <div style="display:flex; gap:8px; margin-top:10px;"><button type="button" class="btn-secondary la-rep" style="flex:1;">🔁 Nochmal abspielen</button><button type="button" class="btn-secondary la-skip" style="flex:1;">Überspringen</button></div>`;
    document.body.appendChild(m);
    const done = v => { m.remove(); res(v); };
    m.querySelectorAll('.la-a').forEach(b => b.onclick = () => done({ a: b.dataset.a, label: b.textContent, note: m.querySelector('.la-note').value.trim() }));
    m.querySelector('.la-rep').onclick = () => done('repeat'); m.querySelector('.la-skip').onclick = () => done(null);
    // Freitext allein abschicken: ➤ oder Enter (vorher ging das nur über „Überspringen", und dann war der Text weg)
    const sendNote = () => { const note = m.querySelector('.la-note').value.trim(); if (!note) { showToast('Erst etwas schreiben - oder oben eine Antwort antippen'); return; } done({ a: 'notiz', label: '✍️ ' + note.slice(0, 60), note }); };
    m.querySelector('.la-send').onclick = sendNote;
    m.querySelector('.la-note').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); sendNote(); } });
    // Tastatur auf dem Handy: das Blatt bleibt über der Tastatur sichtbar
    try { if (window.visualViewport) { const fit = () => { if (!document.body.contains(m)) { visualViewport.removeEventListener('resize', fit); return; } m.style.bottom = Math.max(0, window.innerHeight - visualViewport.height - visualViewport.offsetTop) + 'px'; }; visualViewport.addEventListener('resize', fit); } } catch (e) { quietErr(e); }
  });
}
const FEEL = [['smooth', '✓ smooth'], ['ruck', 'kleiner Ruck'], ['sprung', 'deutlicher Sprung / Stoß'], ['nichts', 'nichts passiert']];
// Wie vertragen sich Generator und App-Befehle? Schritt für Schritt, nach jedem eine kurze Abfrage
LAB_TESTS.unshift({ id: 'fw-mix', ver: '3.71', title: 'Generator und App-Befehle im Wechsel', group: 'Bewegungsgenerator',
  what: 'Sechs kurze Schritte: was passiert, wenn die App eine Fahrt schickt, während der Generator läuft - und wie glatt die verschiedenen Arten des Umschaltens sind. Nach jedem Schritt kommt eine Abfrage; „Nochmal" spielt ihn erneut.',
  watch: 'Ruckt es beim Wechsel, springt die Hülse, oder geht es fließend über?',
  steps: [
    { t: 'Generator läuft - App schickt nebenbei eine Fahrt nach oben (ohne den Generator abzuschalten)', q: 'Was ist passiert?',
      answers: [['beides', 'Fahrt kam, Welle lief weiter'], ['kampf', 'Gerät ruckte / kämpfte'], ['ignoriert', 'Fahrt wurde ignoriert'], ['stopp', 'Welle hörte auf']],
      async play() { await labGenWave(2000, 60); await labWait(4000); device1.bridge(900, 1000); await labWait(4000); } },
    { t: 'Generator läuft - aus - SOFORT eine Fahrt nach oben', q: 'Wie war der Wechsel?', answers: FEEL,
      async play() { await labGenWave(2000, 60); await labWait(4000); device1.sendRaw('#motion-disable'); fwGen.enabled = false; device1.bridge(900, 1000); await labWait(2500); } },
    { t: 'Generator läuft - aus - 0,4 s Pause - Fahrt nach oben', q: 'Wie war der Wechsel?', answers: FEEL,
      async play() { await labGenWave(2000, 60); await labWait(4000); device1.sendRaw('#motion-disable'); fwGen.enabled = false; await labWait(400); device1.bridge(900, 1000); await labWait(2500); } },
    { t: 'App-Hübe - dann direkt den Generator an (ohne Übergang)', q: 'Wie war der Wechsel?', answers: FEEL,
      async play() { const was = localStorage.getItem('companion_fwBridge'); safeSet('companion_fwBridge', '0'); try { await labAppStrokes(); await labGenWave(1500, 70); await labWait(4500); } finally { if (was !== null) safeSet('companion_fwBridge', was); else localStorage.removeItem('companion_fwBridge'); } } },
    { t: 'App-Hübe - dann der Generator MIT weichem Übergang über die Mitte', q: 'Wie war der Wechsel?', answers: FEEL,
      async play() { const was = localStorage.getItem('companion_fwBridge'); safeSet('companion_fwBridge', '1'); try { await labAppStrokes(); await labGenWave(1500, 70); await labWait(4500); } finally { if (was !== null) safeSet('companion_fwBridge', was); else localStorage.removeItem('companion_fwBridge'); } } },
    { t: 'Generator: Welle langsam → Welle schnell direkt umgeschaltet (Profil wechseln, ohne auszuschalten)', q: 'Wie war der Wechsel?', answers: FEEL,
      async play() { await labGenWave(3000, 70); await labWait(5000); fwGen.slots[3] = fwGen.params({ low: 300, high: 800, period: 700 }); fwGen.slots[3].key = 'lab-b'; await fwGen.write(); device1.sendRaw('#motion-profile-set:4'); fwGen.cur = 3; await labWait(4500); } },
  ],
});
async function labGenWave(period, ampPct) {   // Welle direkt über den Generator (Platz 5), ohne Übergang
  const L = device1.limits(); const mid = (L.minPos + L.maxPos) / 2, half = (L.maxPos - L.minPos) * ampPct / 200;
  fwGen.slots[4] = Object.assign(fwGen.params({ low: mid - half, high: mid + half, period }), { key: 'lab-a' }); await fwGen.write();
  if (localStorage.getItem('companion_fwBridge') !== '0' && !fwGen.enabled) { device1.bridge(mid, 600); await labWait(650); }
  device1.sendRaw('#motion-profile-set:5'); fwGen.cur = 4; if (!fwGen.enabled) { await labWait(150); device1.sendRaw('#motion-enable'); fwGen.enabled = true; }
}
async function labAppStrokes() { const L = device1.limits(); device1.setMotion({ low: 150, high: 850, bpm: 50, texture: 'smooth' }); await labWait(4500); device1.runSequence([]); }
// 3.78: voller Ausschlag prüfen - die App fährt deine Grenzen an, danach läuft der Generator mit 100 % Ausschlag
async function labFullWave(period, ms) { const L = device1.limits(); fwGen.slots[4] = Object.assign(fwGen.params({ low: L.minPos, high: L.maxPos, period }), { key: 'lab-full' }); await fwGen.write();
  device1.bridgeSoft((L.minPos + L.maxPos) / 2, 700); await labWait(800); device1.sendRaw('#motion-profile-set:5'); fwGen.cur = 4; await labWait(150); device1.sendRaw('#motion-enable'); fwGen.enabled = true; await labWait(ms); }
LAB_TESTS.push({ id: 'fw-full', ver: '3.78', title: 'Voller Ausschlag: 0 % und 100 %', group: 'Bewegungsgenerator',
  what: 'Erst fährt die App langsam auf 0 % und auf 100 % (deine eingestellten Grenzen von Gerät 1) und hält dort je 2 s. Danach läuft der Generator eine langsame Welle mit vollem Ausschlag. Oben auf der Seite kannst du die Punkte auch einzeln anfahren.',
  watch: 'Erreicht die Generator-Welle dieselben Punkte wie die App - nicht kürzer, nicht darüber hinaus?',
  steps: [
    { t: 'App fährt auf 0 % und 100 % (je 3 s hin, 2 s halten)', q: 'Sind das die richtigen Endpunkte? (Merk sie dir für den nächsten Schritt.)', answers: [['ok', 'ja, passt'], ['eng', 'da geht noch mehr'], ['zuweit', 'zu weit / stößt an']],
      async play() { const L = device1.limits(); device1.bridgeSoft(L.minPos, 3000); await labWait(5000); device1.bridgeSoft(L.maxPos, 3000); await labWait(5000); device1.bridgeSoft((L.minPos + L.maxPos) / 2, 1200); await labWait(1300); } },
    { t: 'Generator: Welle mit 100 % Ausschlag (6 s je Hub, 13 s lang)', q: 'Und die Welle - dieselben Endpunkte?', answers: [['gleich', 'gleiche Punkte'], ['kuerzer', 'kürzer'], ['weiter', 'weiter / stößt an'], ['anders', 'unsicher']],
      async play() { await labFullWave(6000, 13000); } },
  ],
  onSteps(res) { const v = res[2] || ''; if (/^kuerzer/.test(v)) safeSet('companion_fwAmpMode', 'full'); } });
// 3.78: Startphase - startet die Welle mit ±90° oben am Umkehrpunkt, gibt es keinen Stoß beim Losfahren und die App kann am Umkehrpunkt übergeben
async function labPhaseWave(phase) { const L = device1.limits(); const lo = L.minPos + (L.maxPos - L.minPos) * 0.2, hi = L.minPos + (L.maxPos - L.minPos) * 0.8;
  const keep = localStorage.getItem('companion_fwStartPhase'); safeSet('companion_fwStartPhase', String(phase));
  try { fwGen.slots[4] = Object.assign(fwGen.params({ low: lo, high: hi, period: 2400 }), { key: 'lab-ph' + phase }); } finally { if (keep !== null) safeSet('companion_fwStartPhase', keep); else localStorage.removeItem('companion_fwStartPhase'); }
  await fwGen.write(); device1.bridgeSoft(phase ? hi : (lo + hi) / 2, 1200); await labWait(2600);   // steht oben still, dann geht es los
  device1.sendRaw('#motion-profile-set:5'); fwGen.cur = 4; await labWait(150); device1.sendRaw('#motion-enable'); fwGen.enabled = true; await labWait(7500); }
LAB_TESTS.push({ id: 'fw-phase', ver: '3.78', title: 'Welle oben starten (weichere Übergänge)', group: 'Bewegungsgenerator',
  what: 'Bisher startet jede Welle in der Mitte - dort fährt sie aber schon mit voller Geschwindigkeit los, daher der Ruck. Hier fährt die App die Hülse weich nach OBEN, wartet kurz, dann startet die Welle mit einer verschobenen Phase. Drei Durchgänge: Mitte (wie bisher), +90°, -90°.',
  watch: 'Bei welchem Durchgang läuft die Welle von oben weich los, ohne erst nach unten oder zur Mitte zu springen?',
  steps: [
    { t: 'Wie bisher: Start in der Mitte', q: 'Wie ging es los?', answers: [['weich', '✓ weich'], ['ruck', 'Ruck beim Start'], ['sprung', 'springt erst woandershin']], async play() { await labPhaseWave(0); } },
    { t: 'Start oben mit Phase +90°', q: 'Läuft sie von oben weich los?', answers: [['weich', '✓ weich von oben'], ['ruck', 'kleiner Ruck'], ['sprung', 'springt erst nach unten / zur Mitte']], async play() { await labPhaseWave(90); } },
    { t: 'Start oben mit Phase -90°', q: 'Läuft sie von oben weich los?', answers: [['weich', '✓ weich von oben'], ['ruck', 'kleiner Ruck'], ['sprung', 'springt erst nach unten / zur Mitte']], async play() { await labPhaseWave(-90); } },
  ],
  onSteps(res) { const a = res[2] || '', b = res[3] || ''; const ok = v => /^weich/.test(v);
    if (ok(a) && !ok(b)) safeSet('companion_fwStartPhase', '90'); else if (ok(b) && !ok(a)) safeSet('companion_fwStartPhase', '-90'); else if (ok(a) && ok(b)) safeSet('companion_fwStartPhase', '90');
    else localStorage.removeItem('companion_fwStartPhase');
    logEvent('msg', { role: 'system', text: 'Generator-Startphase jetzt: ' + (fwGen.startPhase() ? fwGen.startPhase() + '° (Wellen starten oben)' : '0° (Wellen starten in der Mitte)') }); } });
// 3.80: Testlabor neu sortiert - was geklärt ist, fliegt raus (Ausschlag: Prozent gelten für die ganze Strecke; 0-100 % passt;
// Grenzen ins Gerät gehen von der Webseite aus nicht; weiche App-Wellen und die Ruhe nach dem Markenzeichen passen; die alten
// Übergangstests sind durch die neue Übergangslogik überholt). Neu: Tempo-Leiter und Übergänge mit der neuen Logik.
{ const keep = ['fw-each']; for (let i = LAB_TESTS.length - 1; i >= 0; i--) if (!keep.includes(LAB_TESTS[i].id)) LAB_TESTS.splice(i, 1); }
const LAB_GEN = '3.81';
try { if (localStorage.getItem('companion_labGen') !== LAB_GEN) { localStorage.removeItem('companion_labResults'); safeSet('companion_labGen', LAB_GEN); } } catch (e) { quietErr(e); }
const FW_LADDER = [600, 400, 300, 220, 160, 120];
LAB_TESTS.push({ id: 'fw-speed', ver: '3.80', title: 'Tempo-Leiter: wie schnell geht es sauber?', group: 'Bewegungsgenerator',
  what: 'Der Generator fährt sechs Stufen je 4 s, immer schneller (600 → 400 → 300 → 220 → 160 → 120 ms je ganzem Hub), mittlere Hublänge um die Mitte. Unten steht jeweils, welche Stufe gerade läuft.',
  watch: 'Ab welcher Stufe wird es unsauber - es ruckelt, rattert, klingt angestrengt oder der Hub wird deutlich kürzer?',
  answers: [['alle', 'alle 6 sauber'], ['s6', 'erst Stufe 6 (120 ms) unsauber'], ['s5', 'ab Stufe 5 (160 ms)'], ['s4', 'ab Stufe 4 (220 ms)'], ['frueher', 'schon früher']],
  async run(say) { labNeedDevice(); fwGen.stop(); device1.setMotion({ texture: 'stop' }); await labWait(800);
    const L = device1.limits(), mid = (L.minPos + L.maxPos) / 2, half = (L.maxPos - L.minPos) * 0.18;
    for (let k = 0; k < FW_LADDER.length; k++) { const P = FW_LADDER[k];
      const pr = fwGen.params({ low: mid - half, high: mid + half, period: P }); pr.period = P; pr.update = P < 300 ? 15 : 20; pr.key = 'lab-sp' + P; fwGen.slots[4] = pr; await fwGen.write();
      say(`Stufe ${k + 1}/6: ${P} ms je Hub`); showToast(`Stufe ${k + 1}/6 · ${P} ms`);
      device1.bridgeSoft(pr.phase ? mid + half : mid, 500); await labWait(600); device1.sendRaw('#motion-profile-set:5'); fwGen.cur = 4; await labWait(150); device1.sendRaw('#motion-enable'); fwGen.enabled = true;
      await labWait(4000); fwGen.stop(); await labWait(500); }
    device1.setMotion({ texture: 'stop' }); say('fertig'); },
  onAnswer(a) { const m = { alle: 110, s6: 160, s5: 220, s4: 300, frueher: 400 }; if (m[a]) { safeSet('companion_fwMinPeriod', String(m[a])); logEvent('msg', { role: 'system', text: 'Generator: schnellster Hub jetzt ' + m[a] + ' ms' }); } } });
// Übergänge so, wie sie in der Geschichte passieren: über setMotion, mit der neuen Logik (Umkehrpunkt, weiche Fahrt, Startphase)
async function labWithGen(fn) { const g = localStorage.getItem('companion_fwGen'), br = localStorage.getItem('companion_fwBridge'); safeSet('companion_fwGen', '1'); safeSet('companion_fwBridge', '1'); fwGen.broken = false;
  try { await fn(); } finally { if (g !== null) safeSet('companion_fwGen', g); else localStorage.removeItem('companion_fwGen'); if (br !== null) safeSet('companion_fwBridge', br); else localStorage.removeItem('companion_fwBridge'); } }
const FEEL2 = [['smooth', '✓ fließend'], ['ruck', 'kleiner Ruck'], ['stopp', 'spürbarer Halt'], ['sprung', 'Sprung / Stoß']];
LAB_TESTS.push({ id: 'fw-trans2', ver: '3.80', title: 'Übergänge (neue Logik)', group: 'Bewegungsgenerator',
  what: 'Vier kurze Wechsel, so wie sie in einer Geschichte vorkommen. Neu: eine Welle hält am Umkehrpunkt an statt mitten im Hub, App-Hübe fahren erst zu Ende, die Fahrt zur neuen Welle beschleunigt und bremst weich. Am besten NACH „Welle oben starten" machen.',
  watch: 'Fließt der Wechsel, oder gibt es einen Ruck, Halt oder Sprung?',
  steps: [
    { t: 'Welle langsam → Welle schnell (Generator zu Generator)', q: 'Wie war der Wechsel?', answers: FEEL2,
      async play() { await labWithGen(async () => { device1.setMotion({ low: 120, high: 880, bpm: 20, texture: 'sine' }); await labWait(8000); device1.setMotion({ low: 350, high: 900, bpm: 75, texture: 'sine' }); await labWait(6000); }); } },
    { t: 'Welle → App-Stöße (Generator zur App)', q: 'Wie war der Wechsel?', answers: FEEL2,
      async play() { await labWithGen(async () => { device1.setMotion({ low: 150, high: 850, bpm: 30, texture: 'sine' }); await labWait(7000); device1.setMotion({ low: 200, high: 800, bpm: 60, texture: 'pulse' }); await labWait(6000); }); } },
    { t: 'App-Stöße → Welle (App zum Generator)', q: 'Wie war der Wechsel?', answers: FEEL2,
      async play() { await labWithGen(async () => { device1.setMotion({ low: 200, high: 800, bpm: 50, texture: 'pulse' }); await labWait(5000); device1.setMotion({ low: 150, high: 850, bpm: 25, texture: 'sine' }); await labWait(8000); }); } },
    { t: 'Welle → Stopp', q: 'Wie hat sie angehalten?', answers: [['smooth', '✓ weich am Umkehrpunkt'], ['ruck', 'kleiner Ruck'], ['sprung', 'abrupt mitten im Hub']],
      async play() { await labWithGen(async () => { device1.setMotion({ low: 150, high: 850, bpm: 35, texture: 'sine' }); await labWait(6000); device1.setMotion({ texture: 'stop' }); await labWait(3000); }); } },
  ] });
{ const order = ['fw-each', 'fw-trans2'];
  const each = LAB_TESTS.find(t => t.id === 'fw-each'); if (each) { each.ver = '3.81'; each.title = 'Die fünf Profile im Gerät'; each.what = 'Trag zuerst die fünf Profile oben im Kasten auf der Geräteseite ein. Dann spielt dieser Test sie nacheinander je 6 s: Welle langsam, mittel, schnell, Zittern oben, Spitze schnell.'; each.watch = 'Unterscheiden sie sich jetzt deutlich - langsam, mittel, schnell, ein echtes Zittern oben, schnell und kurz im oberen Bereich?'; each.answers = [['ok', 'alle wie beschrieben'], ['teils', 'manche nicht'], ['gleich', 'immer noch alle gleich']]; }
  { const fs = LAB_TESTS.findIndex(t => t.id === 'fw-speed'); if (fs >= 0) LAB_TESTS.splice(fs, 1); } LAB_TESTS.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)); LAB_TESTS.forEach((t, i) => { t.nr = i + 1; }); }
// ---------- 4.86: Testabend-Check ----------
// Ein Durchgang vor dem Abend: was nicht passt, fällt hier auf statt mitten im Abend.
// Jede Zeile: [Zustand ok|warn|bad, Titel, Text]. Das letzte Ergebnis bleibt sichtbar.
const EVE_KEY = 'companion_eveCheck';
function eveCheckLast() { try { return JSON.parse(localStorage.getItem(EVE_KEY) || 'null'); } catch (e) { return null; } }
function eveCheckHtml() {
  const L = eveCheckLast(); if (!L || !Array.isArray(L.rows)) return '<span class="hint">Noch nicht gelaufen.</span>';
  const ico = { ok: '✅', warn: '⚠️', bad: '❌' };
  const bad = L.rows.filter(r => r[0] !== 'ok').length;
  return `<div class="hint" style="margin:0 0 4px;">Zuletzt ${new Date(L.at).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} · ${bad ? bad + ' Punkt(e) ansehen' : 'alles bereit'}</div>`
    + L.rows.map(r => `<div style="display:flex; gap:8px; padding:3px 0;"><span>${ico[r[0]] || '•'}</span><span><b>${esc(r[1])}</b> - ${esc(r[2])}</span></div>`).join('');
}
async function runEveCheck() {
  const rows = [], add = (st, t, x) => rows.push([st, t, x]);
  add('ok', 'App', 'Version ' + APP_VERSION);
  // Gerät und TCode-Version
  const con = (() => { try { return device1.isConnected(); } catch (e) { return false; } })();
  let ver = '';
  if (!con) add('bad', 'Gerät 1', 'nicht verbunden - vor dem Abend unter Einstellungen → Gerät verbinden');
  else {
    add('ok', 'Gerät 1', 'verbunden, Grenzen ' + device1.limits().minPos + '-' + device1.limits().maxPos);
    ver = device1.tcodeVersion();
    if (!ver) {   // nachfragen - D1 bewegt nichts
      ver = await new Promise(res => { let off = null; const t = setTimeout(() => { if (off) off(); res(''); }, 3000);
        off = device1.onReply(x => { const m = String(x).match(/TCode v0\.(\d+)/i); if (m) { clearTimeout(t); off(); res('0.' + m[1]); } });
        device1.sendRaw('D1'); });
    }
    if (!ver) add('warn', 'TCode-Version', 'keine Antwort auf D1 - in der Firmware-Weboberfläche unter „TCode version“ nachsehen');
    else add(ver === '0.4' ? 'ok' : 'warn', 'TCode-Version', 'v' + ver + (ver === '0.4' ? '' : ' - für weiche Bewegung in der Firmware auf v0.4 stellen'));
  }
  const smooth = smoothMotionEnabled();
  if (smooth && ver && ver !== '0.4') add('bad', 'Weiche Bewegung', 'an, aber das Gerät spricht v' + ver + ' - ausschalten oder Firmware auf v0.4');
  else if (!smooth && ver === '0.4') add('warn', 'Weiche Bewegung', 'aus - das Gerät könnte es (Einstellungen → Gerät)');
  else add('ok', 'Weiche Bewegung', smooth ? 'an' : 'aus');
  if (con) {   // sanfte Probefahrt in die Mitte
    try { fwGen.stop(); device1.setMotion({ texture: 'stop' }); const L = device1.limits(); await labWait(600); device1.bridgeSoft((L.minPos + L.maxPos) / 2, 2000); await labWait(2300);
      add('ok', 'Probefahrt', 'langsam in die Mitte gefahren - hat sich das Gerät bewegt?'); } catch (e) { add('warn', 'Probefahrt', 'nicht möglich: ' + e.message); }
  }
  // Stimme
  const tts = localStorage.getItem('companion_ttsSource') || 'browser';
  const elKey = (() => { try { return !!apiKeyFor('companion_elevenKey'); } catch (e) { return false; } })();
  if (tts !== 'elevenlabs') add('warn', 'Stimme', 'Android-Stimme eingestellt - ElevenLabs klingt deutlich besser');
  else if (!elKey) add('bad', 'Stimme', 'ElevenLabs gewählt, aber kein Schlüssel');
  else add('ok', 'Stimme', 'ElevenLabs, Modell ' + ({ classic: 'wie bisher (v3/Multilingual v2)', convEmotional: 'v3 Conversational (emotionale)', convAll: 'v3 Conversational', v4: 'v4', v4turbo: 'v4 Turbo' }[elevenModelChoice()] || elevenModelChoice()));
  // Akzente
  const accented = (() => { try { return figureArchive.map(f => latestVersion(f)).filter(v => v && accentOf(v)).map(v => v.name + ' (' + accentOf(v) + ')'); } catch (e) { return []; } })();
  const st = accentStrength(), choice = elevenModelChoice();
  if (!accented.length) add('warn', 'Akzente', 'keine Figur hat einen Akzent in der Stimmbeschreibung (z. B. „French accent“)');
  else if (st === 'leicht') add('warn', 'Akzente', 'Stärke „Leicht“ - für den Test besser „Deutlich“ oder „Stark“ · ' + accented.slice(0, 5).join(', '));
  else if (choice === 'classic' || choice === 'convEmotional') add('warn', 'Akzente', 'Stärke ' + st + ', aber nicht-emotionale Figuren sprechen mit Multilingual v2 - dort wirkt nur der Text. Für volle Wirkung Modell v4 oder v4 Turbo · ' + accented.slice(0, 5).join(', '));
  else add('ok', 'Akzente', 'Stärke ' + st + ' · ' + accented.slice(0, 5).join(', '));
  // 4.87: Bildmodell - sieht das eingestellte Modell überhaupt Bilder?
  { const vm = (localStorage.getItem('companion_taskModel_vision') || '').trim();
    const m = vm && typeof veniceModelCache !== 'undefined' ? veniceModelCache.find(x => x.id === vm) : null;
    const sees = m ? !!(((m.model_spec || {}).capabilities || {}).supportsVision) : null;
    if (!vm) add('ok', 'Bilder verstehen', 'Standard (' + taskModelName('vision') + ')');
    else if (BLIND_MODELS.has(vm) || sees === false) add('warn', 'Bilder verstehen', vm + ' sieht keine Bilder - die App weicht auf ' + VISION_FALLBACK + ' aus. Besser in den Einstellungen leer lassen.');
    else add('ok', 'Bilder verstehen', vm); }
  // Guthaben
  try { await spRefresh(); } catch (e) { quietErr(e); }
  const B = sp.bal || {};
  if (B.venice) { const usd = (B.venice.usd || 0) + (B.venice.bundled || 0); add(usd < 1 && !(B.venice.diem > 0) ? 'bad' : usd < 3 && !(B.venice.diem > 0) ? 'warn' : 'ok', 'Venice-Guthaben', spUsd(usd) + (B.venice.diem ? ' + ' + B.venice.diem + ' DIEM' : '')); }
  else add('warn', 'Venice-Guthaben', B.veniceErr || 'nicht abrufbar');
  if (tts === 'elevenlabs') { if (B.eleven) { const left = B.eleven.limit - B.eleven.used; add(left < 10000 ? 'bad' : left < 30000 ? 'warn' : 'ok', 'ElevenLabs-Guthaben', left.toLocaleString('de-DE') + ' Zeichen frei (ein Abend braucht grob 10.000-30.000)'); } else add('warn', 'ElevenLabs-Guthaben', B.elevenErr || 'nicht abrufbar'); }
  // Mikrofon / Spracherkennung
  const sr = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  add(sr ? 'ok' : 'warn', 'Spracherkennung', sr ? 'vorhanden - „Für Claude speichern“ geht auch per Stimme' : 'nicht vorhanden - „Für Claude speichern“ dann tippen oder 📌 oben in der Sitzung');
  // Leise Fehler seit dem Start
  try { const q = quietErrList().filter(x => x.last >= (typeof sessionStart !== 'undefined' ? sessionStart : 0)); add(q.length ? 'warn' : 'ok', 'Leise Fehler', q.length ? q.length + ' Stelle(n) seit dem Start - stehen im Bericht' : 'keine seit dem Start'); } catch (e) { quietErr(e); }
  // 4.88: Berichte gehen von selbst an Claude?
  try { add(rpOn() ? 'ok' : 'warn', 'Berichte für Claude', rpOn() ? 'werden nach ' + rpCfg().repo + ' hochgeladen' + (rp.status ? ' · ' + rp.status : '') : 'aus - Einstellungen → Geräte-Abgleich → „Berichte hochladen“ (sonst den Bericht von Hand schicken)'); } catch (e) { quietErr(e); }
  add('ok', 'Für Claude speichern', 'im Abend „Für Claude speichern“ sagen (oder 📌), danach kurz den Grund - am Ende im Werkstattbuch „📤 Bericht für Claude“');
  safeSet(EVE_KEY, JSON.stringify({ at: Date.now(), rows }));
  logEvent('msg', { role: 'system', text: '🧪 Testabend-Check: ' + rows.map(r => ({ ok: '✓', warn: '!', bad: '✗' }[r[0]]) + ' ' + r[1] + ': ' + r[2]).join(' | ') });
  return rows;
}
function labResults() { try { return JSON.parse(localStorage.getItem('companion_labResults') || '{}'); } catch (e) { return {}; } }
const lab = { running: '' };
function renderLab() {
  const v = document.getElementById('labView'); if (!v) return; const keep = v.scrollTop; const R = labResults();
  const groups = [...new Set(LAB_TESTS.map(t => t.group))];   // Reihenfolge der Gruppen folgt der empfohlenen Testreihenfolge
  v.innerHTML = `<div style="display:flex; align-items:center; gap:10px;"><h2 style="margin:0; flex:1; font-size:22px;">🧪 Testlabor</h2><button type="button" class="btn-secondary lab-x" style="width:44px; height:44px; padding:0;">✕</button></div>
    <p class="hint" style="margin:6px 0 10px;">Tests zu neuen Funktionen - einfach durchspielen und kurz sagen, wie es war. Die Antworten stehen im Protokoll (☰ → Protokoll als Datei). Läuft immer mit deinen echten Einstellungen und Grenzen.</p>
    <div id="eveCheck" style="border:1px solid rgba(120,220,140,0.5); border-radius:12px; padding:10px; margin-bottom:12px;">
      <b style="font-size:14px;">✅ Testabend-Check</b>
      <p class="hint" style="margin:4px 0 8px; text-align:left;">Vor dem Testabend einmal laufen lassen (dauert etwa 10 s): prüft Gerät, TCode-Version, weiche Bewegung, Stimme, Akzente, Guthaben und Mikrofon. Ist Gerät 1 verbunden, fährt es dabei einmal langsam in die Mitte. Das Ergebnis steht im Protokoll.</p>
      <button type="button" class="btn-primary eve-run" style="width:auto;"${lab.running ? ' disabled' : ''}>${lab.running === 'eve' ? '… prüft' : '▶ Check starten'}</button>
      <div class="eve-out" style="margin-top:8px; font-size:13.5px; line-height:1.5; text-align:left;">${eveCheckHtml()}</div>
    </div>
    ${!experimentalOn() ? `<p class="hint" style="margin:0 0 12px; text-align:left;">Weitere Tests (Bewegungsgenerator der Firmware) erscheinen hier, wenn unten in den Einstellungen die Versuchsfunktionen an sind.</p>` : `
    <div style="border:1px solid rgba(255,207,77,0.45); border-radius:12px; padding:10px; margin-bottom:12px;">
      <b style="font-size:14px;">🛠 Einmal nötig: fünf Profile auf der Geräteseite eintragen</b>
      <p class="hint" style="margin:4px 0 0;">Profile aus der App heraus zu schreiben klappt nicht (der Browser blockt es) - deshalb waren in der Tempo-Leiter alle Stufen gleich. Öffne ${fwGen.base() ? `<a href="${esc(fwGen.base())}" target="_blank" rel="noopener" style="color:var(--gold, #ffcf4d);">${esc(fwGen.base())}</a>` : 'die Seite deines Geräts'} → Motion-Generator, und trag dort genau diese fünf Profile ein. Die App schaltet dann nur noch um.</p>
      ${fwPaletteHtml()}
    </div>
    <div style="border:1px solid rgba(255,255,255,0.14); border-radius:12px; padding:10px; margin-bottom:12px;">
      <b style="font-size:14px;">Anfahren</b> <span class="hint" style="margin:0;">- langsam (2 s) zu einem Punkt deines Bereichs, Gerät 1 (0 % = Untergrenze, 100 % = Obergrenze)</span>
      <div style="display:flex; gap:6px; margin-top:8px;">${[0, 25, 50, 75, 100].map(v => `<button type="button" class="btn-secondary lab-jog" data-v="${v}" style="flex:1; padding:8px 0;">${v} %</button>`).join('')}</div>
    </div>
    ${groups.map(g => `<h3 style="font-size:15px; margin:14px 0 6px; color:var(--gold, #ffcf4d);">${esc(g)}</h3>` + LAB_TESTS.filter(t => t.group === g).map(t => { const r = R[t.id];
      return `<div class="lab-card" data-id="${t.id}" style="border:1px solid rgba(255,255,255,0.12); border-radius:12px; padding:10px; margin-bottom:10px; background:rgba(255,255,255,0.03);">
        <div style="display:flex; align-items:center; gap:8px;"><b style="flex:1; font-size:15px;">${t.nr}. ${esc(t.title)}</b><span class="hint" style="margin:0;">ab ${t.ver}</span></div>
        <p style="margin:6px 0 4px; font-size:13.5px; line-height:1.45;">${esc(t.what)}</p>
        <p class="hint" style="margin:0 0 8px;">👀 ${esc(t.watch)}</p>
        <button type="button" class="btn-primary lab-run" style="width:auto;"${lab.running ? ' disabled' : ''}>${lab.running === t.id ? '… läuft' : '▶ Test starten'}</button>
        <pre class="lab-out hint" style="white-space:pre-wrap; margin:6px 0 0; font-size:11.5px;"></pre>
        <div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:6px;">${(t.answers || []).map(([k, l]) => `<button type="button" class="lab-ans" data-a="${k}" style="padding:6px 10px; border-radius:16px; border:1px solid ${r && r.a === k ? 'var(--gold, #ffcf4d)' : 'rgba(255,255,255,0.18)'}; background:${r && r.a === k ? 'rgba(255,207,77,0.18)' : 'transparent'}; color:#fff; font-size:12.5px;">${esc(l)}</button>`).join('')}</div>
        ${r ? `<p class="hint" style="margin:6px 0 0;">Zuletzt: ${esc(r.steps ? Object.entries(r.steps).map(([k, v]) => k + ': ' + v).join(' · ') : ((t.answers || []).find(x => x[0] === r.a) || [, r.a])[1])} · ${new Date(r.at).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} · App ${esc(r.ver || '')}</p>` : ''}
      </div>`; }).join('')).join('')}`}`;
  v.scrollTop = keep;
  v.querySelector('.lab-x').onclick = () => closeLab();
  { const eb = v.querySelector('.eve-run'); if (eb) eb.onclick = async () => { if (lab.running) return; lab.running = 'eve'; renderLab(); try { await runEveCheck(); } catch (e) { quietErr(e); } finally { lab.running = ''; renderLab(); } }; }
  v.querySelectorAll('input.fwp').forEach(el => el.onchange = () => { const p = FW_PROFILES[+el.dataset.i], k = el.dataset.k;
    if (k === 'random') p.random = el.checked; else { const n = Math.round(+el.value); if (Number.isFinite(n) && n >= 0) p.ch[k] = k === 'offset' ? Math.min(9999, n) : k === 'amp' ? Math.min(100, n) : n; }
    fwSavePalette(); logEvent('msg', { role: 'system', text: `Generator-Profil ${+el.dataset.i + 1} in der App: ${p.ch.period} ms, ${p.ch.amp} %, Offset ${p.ch.offset}${p.random ? ', Zufall' : ''}` }); });
  v.querySelectorAll('.lab-jog').forEach(b => b.onclick = () => { if (!device1.isConnected()) { showToast('Gerät 1 ist nicht verbunden', true); return; } if (lab.running) { showToast('Erst den laufenden Test abwarten'); return; }
    fwGen.stop(); device1.setMotion({ texture: 'stop' }); const L = device1.limits(), pos = L.minPos + (L.maxPos - L.minPos) * (+b.dataset.v) / 100;
    setTimeout(() => { device1.bridgeSoft(pos, 2000); logEvent('msg', { role: 'system', text: `🧪 Anfahren: ${b.dataset.v} % (Lage ${Math.round(pos)})` }); }, 700); });
  const rc = v.querySelector('#labRanges'); if (rc) rc.onchange = async () => { safeSet('companion_fwRanges', rc.checked ? '1' : '0'); localStorage.removeItem('companion_fwRangeSynced'); if (rc.checked) await fwSyncRanges(false); else { try { const j = await fwChannelsGet(); const ch = j.channelProfile.find(c => c && c.name === 'L0'); if (ch) { ch.rangeLimitEnabled = false; await fwChannelsPost(j); } device1.sendRaw('#channel-ranges-disable'); } catch (e) { quietErr(e); } } renderLab(); };
  v.querySelectorAll('.lab-card').forEach(card => {
    const t = LAB_TESTS.find(x => x.id === card.dataset.id), out = card.querySelector('.lab-out');
    const say = (s) => { out.textContent = (out.textContent + '\n' + s).trim(); logEvent('msg', { role: 'system', text: `🧪 ${t.title}: ${s}` }); };
    card.querySelector('.lab-run').onclick = async () => { if (lab.running) return; lab.running = t.id; renderLab(); const o2 = document.querySelector(`.lab-card[data-id="${t.id}"] .lab-out`); const say2 = (s) => { if (o2) o2.textContent = (o2.textContent + '\n' + s).trim(); logEvent('msg', { role: 'system', text: `🧪 ${t.title}: ${s}` }); };
      logEvent('msg', { role: 'system', text: `🧪 Test gestartet: ${t.title}` });
      try {
        if (t.steps) { labNeedDevice(); const all = labResults(); const res = {};
          for (let i = 0; i < t.steps.length; i++) { const st = t.steps[i]; let ans;
            do { say2(`Schritt ${i + 1}/${t.steps.length}: ${st.t}`); fwGen.stop(); device1.setMotion({ texture: 'stop' }); await labWait(900); await st.play(); fwGen.stop(); device1.setMotion({ texture: 'stop' }); ans = await labAsk(`${t.title} · Schritt ${i + 1}/${t.steps.length}`, `${st.t}\n${st.q}`, st.answers); } while (ans === 'repeat');
            if (ans) { res[i + 1] = (ans.a === 'notiz' ? 'Notiz' : ans.a) + (ans.note ? ' (' + ans.note + ')' : ''); say2(`→ ${ans.label}${ans.note ? ' - ' + ans.note : ''}`); } else say2('→ übersprungen'); }
          all[t.id] = { a: 'steps', steps: res, at: Date.now(), ver: APP_VERSION }; safeSet('companion_labResults', JSON.stringify(all)); try { t.onSteps && t.onSteps(res); } catch (e) { quietErr(e); }
          logEvent('msg', { role: 'system', text: `🧪 Ergebnis „${t.title}": ${Object.entries(res).map(([k, v]) => k + ': ' + v).join(' · ')}` });
        } else {
          let ans;
          do { await t.run(say2); ans = await labAsk(t.title, t.watch, t.answers); } while (ans === 'repeat');
          if (ans) { const all = labResults(); all[t.id] = { a: ans.a, note: ans.note, at: Date.now(), ver: APP_VERSION }; safeSet('companion_labResults', JSON.stringify(all)); logEvent('msg', { role: 'system', text: `🧪 Ergebnis „${t.title}": ${ans.label}${ans.note ? ' - ' + ans.note : ''}` }); try { t.onAnswer && t.onAnswer(ans.a); } catch (e) { quietErr(e); } }
        }
      } catch (e) { say2('abgebrochen: ' + e.message); try { const m = document.getElementById('labAsk'); if (m) m.remove(); } catch (er) { quietErr(er); } } finally { lab.running = ''; const keepOut = o2 ? o2.textContent : ''; renderLab(); const o3 = document.querySelector(`.lab-card[data-id="${t.id}"] .lab-out`); if (o3) o3.textContent = keepOut; } };
    card.querySelectorAll('.lab-ans').forEach(b => b.onclick = () => { const all = labResults(); all[t.id] = { a: b.dataset.a, at: Date.now(), ver: APP_VERSION }; safeSet('companion_labResults', JSON.stringify(all));
      logEvent('msg', { role: 'system', text: `🧪 Ergebnis „${t.title}": ${((t.answers || []).find(x => x[0] === b.dataset.a) || [, b.dataset.a])[1]}` }); try { t.onAnswer && t.onAnswer(b.dataset.a); } catch (e) { quietErr(e); } showToast('Danke - steht im Protokoll'); renderLab(); });
  });
}
function openLab() {
  let v = document.getElementById('labView');
  if (!v) { v = document.createElement('div'); v.id = 'labView'; v.style.cssText = 'position:fixed; inset:0; z-index:3001; background:#0c080a; color:#fff; overflow:auto; padding:calc(env(safe-area-inset-top,0px) + 14px) 16px 28px; font-size:14px;'; document.body.appendChild(v); }
  try { setDrawer(false); } catch (e) { quietErr(e); }
  renderLab();
}
function closeLab() { const v = document.getElementById('labView'); if (v) v.remove(); }

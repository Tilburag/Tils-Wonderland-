// ---------- Speech recognition (push-to-talk) ----------
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognizer = null;
if (SpeechRecognition) {
  recognizer = new SpeechRecognition();
  recognizer.lang = (localStorage.getItem('companion_lang') === 'en') ? 'en-US' : 'de-DE';
  recognizer.interimResults = false;
  recognizer.maxAlternatives = 1;
  recognizer.onstart = () => {
    mic.running = true; mic.startReqAt = 0; mic.sessionAt = Date.now(); mic.lastEvtAt = Date.now(); mic.starts++;
    mic.speechAt = 0; mic.gotResult = false;
    micLog(`an${recognizer.continuous ? ' (dauerhaft)' : ''}${localSpeechState !== 'unbekannt' ? ', Erkennung ' + localSpeechState : ''}`);
    // 3.88: Android gibt beim Öffnen des Mikrofons oft der Spracherkennung „den Ton" - Musik und Kulisse setzen kurz aus.
    // Festhalten, ob das passiert, damit es im Protokoll steht.
    const before = audioPlayState();
    setTimeout(() => { const after = audioPlayState(); if (before !== after) micLog(`Ton beim Öffnen des Mikrofons verändert: vorher ${before}, danach ${after}`); }, 1200);
  };
  recognizer.onaudiostart = () => { mic.lastEvtAt = Date.now(); };
  // Die Erkennung hört etwas, das nach Sprache klingt - kommen danach keine Wörter, war es ein Geräusch
  recognizer.onspeechstart = () => { mic.lastEvtAt = Date.now(); mic.speechAt = Date.now(); mic.gotResult = false; };
  recognizer.onresult = (event) => {
    mic.lastEvtAt = Date.now(); mic.gotResult = true;
    // Im Anruf läuft die Erkennung dauerhaft und liefert mehrere Stücke - nur die fertigen, neuen nehmen
    for (let i = event.resultIndex || 0; i < event.results.length; i++) {
      const r = event.results[i];
      if (r.isFinal === false) { try { interimBarge((r[0] && r[0].transcript) || ''); } catch (e) { quietErr(e); } continue; }
      const text = (r[0].transcript || '').trim();
      if (!text) continue;
      const conf = typeof r[0].confidence === 'number' ? r[0].confidence : 0;
      mic.results++; mic.trackTries = 0;
      try { bodyForgetSpeech(text); } catch (e) { quietErr(e); }
      if (callActive) { collectSpoken(text, conf); continue; }
      if (looksLikeEcho(text)) { logEvent('msg', { role: 'system', text: 'Erkannt, aber ignoriert (ihre eigene Stimme): ' + text }); continue; }
      addUserMsg(text);
      askActive(text);
    }
  };
  recognizer.onerror = (e) => {
    mic.lastEvtAt = Date.now();
    mic.errors[e.error] = (mic.errors[e.error] || 0) + 1;
    // 'no-speech' and 'aborted' happen constantly during a call and mean
    // nothing; announcing them would fill the transcript with noise.
    if (e.error === 'no-speech' || e.error === 'aborted') return;
    mic.errRun++;
    micLog('Fehler: ' + e.error + (e.message ? ' (' + e.message + ')' : '') + (document.hidden ? ' - App im Hintergrund' : ''));
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
      // 3.87: Bildschirm aus oder App gewechselt - Chrome verweigert dann das Mikrofon. Das beendet den Anruf nicht mehr;
      // sobald die App wieder sichtbar ist, hört sie weiter zu.
      if (callActive && (document.hidden || mic.hiddenAt)) { mic.pausedHidden = true; micLog('pausiert, bis die App wieder sichtbar ist'); return; }
      endCall('Mikrofonzugriff verweigert - Anruf beendet. Bitte die Berechtigung erteilen.');
      return;
    }
    // Im Gespräch nur einmal je Fehlerart und halbe Minute anzeigen, im Protokoll steht jeder
    if (Date.now() - (mic.shownErr[e.error] || 0) > 30000) { mic.shownErr[e.error] = Date.now(); addMsg('system', 'Spracherkennung-Fehler: ' + e.error); }
  };
  recognizer.onend = () => {
    const was = mic.running; mic.running = false; mic.startReqAt = 0; mic.lastEvtAt = Date.now(); mic.ends++;
    setMicStatus(false);
    if (mic.speechAt && !mic.gotResult) {
      // Geräusch oder Sprache gehört, aber keine Wörter daraus geworden
      mic.noiseOnly++;
      if (Date.now() - mic.noiseLogAt > 15000) { mic.noiseLogAt = Date.now(); micLog(`Ton gehört, aber keine Wörter erkannt (bisher ${mic.noiseOnly}×) - Hintergrundgeräusch?`); }
    }
    mic.speechAt = 0;
    if (was) micLog(`aus nach ${((Date.now() - mic.sessionAt) / 1000).toFixed(1)} s${callActive ? '' : ' (kein Anruf)'}`);
    // Recognition stops on its own after every utterance and after silence, so
    // in a call it simply gets started again - that is what keeps the line open.
    // Während ich noch rede (Teile gesammelt, Pause läuft), sofort wieder zuhören.
    if (callActive && !mic.pausedHidden && (!callBusy || speechTimer || bargeAllowed())) {
      clearTimeout(restartTimer);
      // Mehrere Fehler hintereinander: langsamer neu starten statt im Kreis
      const back = mic.errRun >= 3 ? Math.min(5000, 600 * mic.errRun) : 0;
      restartTimer = setTimeout(startListening, back || (speechTimer ? 80 : 300));
    }
  };
} else {
  addMsg('system', 'Dieser Browser unterstützt keine Spracherkennung. Bitte Chrome auf Android nutzen.');
}

// ---------- 3.87: Mikrofon-Zustand, Protokoll und Wächter ----------
// Alles, was das Mikrofon im Anruf tut, steht mit Uhrzeit im Protokoll: an/aus, Fehler, Geräusche ohne Wörter,
// welches Mikrofon (Kopfhörer/Handy) und ob die Körpergeräusche mitlaufen. So lässt sich ein Problem ohne Nachfragen
// aus dem Protokoll ablesen.
const mic = {
  running: false, startReqAt: 0, sessionAt: 0, lastEvtAt: 0, hiddenAt: 0, pausedHidden: false,
  starts: 0, ends: 0, results: 0, noiseOnly: 0, noiseLogAt: 0, errRun: 0, errors: {}, shownErr: {},
  ignored: { echo: 0, filler: 0, unsure: 0, whileSpeaking: 0 }, watchdog: 0, gateCloses: 0, gateLogAt: 0,
  inputs: [], outputs: [], tick: null,
  stream: null, track: null, trackLabel: '', trackFailed: false, trackPending: false, trackMode: '',
};
function audioPlayState() {
  const st = (name, list) => { const a = list && list[list.length - 1]; return a ? name + ' ' + (a.paused ? 'pausiert' : 'läuft') : ''; };
  try {
    return [st('Musik', music.players), st('Kulisse', amb.players), bgAudio.el ? 'Hintergrund-Wiedergabe ' + (bgAudio.el.paused ? 'pausiert' : 'läuft') : '', st('Stimme', currentElevenAudio ? [currentElevenAudio] : [])].filter(Boolean).join(', ') || 'nichts';
  } catch (e) { return '?'; }
}
// 3.89: Eigene Mikrofonspur für die Spracherkennung (Chrome kann der Erkennung seit Version 135 eine Spur übergeben).
// Ohne sie wählt Android selbst - mit Bluetooth-Kopfhörern meist deren Mikrofon, und jedes Öffnen schaltet sie in den
// Telefonmodus (Musik setzt aus, Stimmen dumpf). Die Spur bleibt den ganzen Anruf offen, mit Echo- und Rauschunterdrückung.
// 3.91: Chrome auf Android nimmt eine übergebene Spur zwar an, erkennt daraus aber nichts.
// 3.92: Zweiter Weg „scribe": eigene Spracherkennung über ElevenLabs Scribe (siehe unten).
const SPEECH_MIC_LABELS = { scribe: 'ElevenLabs Scribe (eigene Erkennung, immer offen)', system: 'Android/Google' };

// ---------- 3.92: Eigene Spracherkennung über ElevenLabs Scribe ----------
// Chromes eingebaute Erkennung ist auf Android Googles Sprachdienst - eine eigene App, die sich Mikrofon und Ton
// nimmt (Musik pausiert), sich ständig abschaltet und nicht gleichzeitig zuhören und abspielen kann. Wie bei
// Sprach-Apps üblich nimmt die App deshalb selbst auf (mit Echounterdrückung) und schickt den Ton laufend als
// 16-kHz-PCM an ElevenLabs Scribe (WebSocket). Zwischenstände lassen die Figur anhalten, fertige Sätze gehen
// wie bisher durch collectSpoken (Echo, Füllwörter, Sprechpause).
const scribe = { ws: null, stream: null, ctx: null, node: null, src: null, open: false, connecting: false, connectedAt: 0, nextTryAt: 0, fails: 0, label: '', lastPartial: '', langOff: false, sentSec: 0, gated: false };
function scribeModel() { return localStorage.getItem('companion_scribeModel') || 'scribe_v2_realtime'; }
// 3.94: Standard ist jetzt das Handy-Mikrofon. Öffnet die App das Mikrofon der Bluetooth-Kopfhörer,
// schaltet Android sie ins Telefon-Profil: Ton nur noch in Telefonqualität (Mono, dumpf) und das
// Mikrofon selbst überträgt schmalbandig - die Erkennung verhört sich öfter.
function scribeMicPref() { return localStorage.getItem('companion_scribeMic') || 'phone'; }
try { if (!localStorage.getItem('companion_scribeMicMigr394')) { if (localStorage.getItem('companion_scribeMic') === 'headset') localStorage.removeItem('companion_scribeMic'); localStorage.setItem('companion_scribeMicMigr394', '1'); } } catch (e) { quietErr(e); }
const SCRIBE_WORKLET = `class P extends AudioWorkletProcessor{constructor(){super();this.r=sampleRate/16000;this.p=0;this.s=0;this.c=0;this.b=new Int16Array(1600);this.n=0;}
process(i){const ch=i[0]&&i[0][0];if(!ch)return true;for(let k=0;k<ch.length;k++){this.s+=ch[k];this.c++;this.p+=1;if(this.p>=this.r){this.p-=this.r;let v=this.s/this.c;this.s=0;this.c=0;v=v>1?1:v<-1?-1:v;this.b[this.n++]=v<0?v*32768:v*32767;if(this.n===this.b.length){this.port.postMessage(this.b.slice(0));this.n=0;}}}return true;}}
registerProcessor('scribe-pcm',P);`;
async function scribeToken() {
  const key = apiKeyFor('companion_elevenKey');
  if (!key) throw new Error('kein ElevenLabs-Schlüssel eingetragen');
  const res = await fetch('https://api.elevenlabs.io/v1/single-use-token/realtime_scribe', { method: 'POST', headers: { 'xi-api-key': key } });
  if (!res.ok) { const t = await res.text().catch(() => ''); throw new Error(`Schlüssel abgelehnt (${res.status}${/permission|scope|speech_to_text|missing/i.test(t) ? ' - dem Schlüssel fehlt das Recht „Speech to Text"' : ''}): ${t.slice(0, 160)}`); }
  const j = await res.json();
  const tok = j.token || j.single_use_token || (j.data && j.data.token);
  if (!tok) throw new Error('Antwort ohne Token: ' + JSON.stringify(j).slice(0, 120));
  return tok;
}
async function scribePickDevice() {
  try {
    const ds = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput');
    const isBt = l => /bluetooth|hands-?free|\bbt\b|\bsco\b|airpods|buds/i.test(l || '');
    if (scribeMicPref() === 'headset') return ds.find(d => isBt(d.label)) || null;
    return ds.find(d => /speakerphone|built-?in|internal/i.test(d.label || '') && !isBt(d.label)) || null;
  } catch (e) { return null; }
}
function scribeSend(buf) {
  const ws = scribe.ws;
  if (!ws || !scribe.open || ws.readyState !== 1) return;
  // Abwechselnd sprechen: solange sie spricht, nichts schicken - kein Echo, keine Kosten
  if (!bargeAllowed() && !speechTimer && callVoiceBusy()) { scribe.gated = true; return; }
  scribe.gated = false;
  const b = new Uint8Array(buf.buffer); let str = '';
  for (let i = 0; i < b.length; i += 0x8000) str += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  try { ws.send(JSON.stringify({ message_type: 'input_audio_chunk', audio_base_64: btoa(str), commit: false, sample_rate: 16000 })); scribe.sentSec += buf.length / 16000; } catch (e) { quietErr(e); }
}
function scribeOnMessage(raw) {
  let m; try { m = JSON.parse(raw); } catch (e) { return; }
  mic.lastEvtAt = Date.now();
  const t = String(m.message_type || m.type || '');
  if (t === 'session_started') { micLog('Scribe: Sitzung gestartet' + (m.session_id ? ' (' + String(m.session_id).slice(0, 8) + ')' : '')); return; }
  if (/with_timestamps/i.test(t)) return;   // gleicher Text wie committed_transcript
  // Laut offizieller Doku: final_transcript kommt VOR committed_transcript (gleicher Satz) -> nur als Zwischenstand werten
  if (/partial/i.test(t) || t === 'final_transcript') {
    const tx = String(m.text || '').trim();
    if (tx && tx !== scribe.lastPartial) { scribe.lastPartial = tx; mic.speechAt = Date.now(); try { interimBarge(tx); } catch (e) { quietErr(e); } }
    return;
  }
  if (t === 'committed_transcript') {
    const tx = String(m.text || '').trim(); scribe.lastPartial = '';
    if (!tx) { mic.noiseOnly++; return; }
    // Doppel-Schutz: derselbe Satz innerhalb von 3 s zählt nur einmal
    if (tx === scribe.lastCommit && Date.now() - (scribe.lastCommitAt || 0) < 3000) return;
    scribe.lastCommit = tx; scribe.lastCommitAt = Date.now();
    mic.results++; mic.errRun = 0;
    try { bodyForgetSpeech(tx); } catch (e) { quietErr(e); }
    if (callActive) collectSpoken(tx, 0);
    else if (foyerCallOn()) foyerScribeText(tx);   // 4.90: Anruf am Empfang
    return;
  }
  if (/^(edited_|redacted_)|_entities$/.test(t)) return;   // Zusatz-Ereignisse, nicht eingeschaltet
  if (/error|exceeded|invalid|unauthor/i.test(t) || m.error) {
    if (/invalid_request/i.test(t + ' ' + (m.error || '')) && !scribe.extrasOff) scribe.extrasOff = true;
    const msg = String(m.error || m.message || m.detail || JSON.stringify(m)).slice(0, 220);
    mic.errors['scribe ' + t] = (mic.errors['scribe ' + t] || 0) + 1;
    micLog('Scribe-Fehler: ' + t + ' - ' + msg);
    if (/language/i.test(msg)) scribe.langOff = true;
    if (Date.now() - (mic.shownErr.scribe || 0) > 30000) { mic.shownErr.scribe = Date.now(); addMsg('system', 'ElevenLabs-Spracherkennung meldet: ' + msg); }
  }
}
async function scribeStart() {
  if (scribe.open || scribe.connecting || !scribeWanted()) return;
  scribe.connecting = true;
  const gen = scribe.gen || 0, alt = () => gen !== (scribe.gen || 0);   // 5.40: inzwischen aufgelegt? Dann nichts mehr öffnen
  try {
    if (!scribe.stream || !scribe.stream.getAudioTracks().some(tr => tr.readyState === 'live')) {
      const pick = await scribePickDevice();
      // Mit Kopfhörern gibt es kein Echo vom Lautsprecher - die Echounterdrückung bleibt dann aus. Sie schaltet
      // Android in den Gesprächsmodus, und der zieht Bluetooth-Kopfhörer ebenfalls ins Telefon-Profil.
      scribe.aec = !(headphoneMode() && scribeMicPref() === 'phone');
      const got = await navigator.mediaDevices.getUserMedia({ audio: Object.assign({ echoCancellation: scribe.aec, noiseSuppression: true, autoGainControl: true }, pick ? { deviceId: { exact: pick.deviceId } } : {}) });
      if (alt() || !scribeWanted()) { got.getTracks().forEach(t => t.stop()); if (!alt()) scribe.connecting = false; return; }   // vorher blieb das Mikrofon nach schnellem Auflegen offen
      scribe.stream = got;
      const tr = scribe.stream.getAudioTracks()[0];
      scribe.label = (tr && tr.label) || 'Standard';
      try { const g = tr.getSettings(); scribe.trackInfo = `${g.sampleRate ? Math.round(g.sampleRate / 1000) + ' kHz' : '? kHz'}, Echo ${g.echoCancellation ? 'an' : 'aus'}, Rauschen ${g.noiseSuppression ? 'an' : 'aus'}`; } catch (e) { scribe.trackInfo = ''; }
      if (tr) {
        tr.addEventListener('ended', () => micLog('Scribe: Mikrofon beendet (' + scribe.label + ')'));
        tr.addEventListener('mute', () => micLog('Scribe: Mikrofon vom System stumm geschaltet'));
        tr.addEventListener('unmute', () => micLog('Scribe: Mikrofon wieder aktiv'));
      }
      if (scribe.ctx) { try { scribe.ctx.close(); } catch (e) { quietErr(e); } scribe.ctx = null; }
    }
    if (!scribe.ctx) {
      scribe.ctx = new (window.AudioContext || window.webkitAudioContext)();
      const url = URL.createObjectURL(new Blob([SCRIBE_WORKLET], { type: 'application/javascript' }));
      const ctx = scribe.ctx; await ctx.audioWorklet.addModule(url); URL.revokeObjectURL(url);
      if (alt()) { try { ctx.close(); } catch (e) { quietErr(e); } return; }
      scribe.src = scribe.ctx.createMediaStreamSource(scribe.stream);
      scribe.node = new AudioWorkletNode(scribe.ctx, 'scribe-pcm');
      scribe.node.port.onmessage = (e) => scribeSend(e.data);
      scribe.src.connect(scribe.node);   // nicht an den Ausgang - nur aufnehmen
    }
    if (scribe.ctx.state === 'suspended') { try { await scribe.ctx.resume(); } catch (e) { quietErr(e); } }
    const token = await scribeToken();
    if (alt()) return;
    if (!scribeWanted()) { scribeStop(); return; }
    const q = new URLSearchParams({ model_id: scribeModel(), token, audio_format: 'pcm_16000', commit_strategy: 'vad', vad_silence_threshold_secs: String(Math.max(0.5, Math.min(1.2, speechGapMs() / 1000 * 0.55))) });
    if (!scribe.langOff) q.set('language_code', localStorage.getItem('companion_lang') === 'en' ? 'en' : 'de');
    // 3.94: Namen der Figuren und meiner als Stichwörter - Scribe hörte „Hoi"/„Nein" statt „Hi Katja"
    if (!scribe.extrasOff) {
      // 4.02: Auch die Vornamen aller Figuren im Archiv - wer später dazukommt (Dirigent), wird sonst falsch verstanden
      // („Melodie" statt „Élodie"). Scribe erlaubt bis zu 100 Stichwörter.
      try { const arch = (typeof figureArchive !== 'undefined' ? figureArchive : []).map(f => { const v = latestVersion(f) || {}; return v.isUser || v.isNarrator ? '' : String(v.name || '').split(/\s+/)[0]; });
        [...new Set((characters || []).flatMap(c => String(c.name || '').split(/\s+/)).concat(arch).map(w => w.replace(/[<>{}\[\]\\]/g, '')).filter(w => w.length > 1 && w.length <= 40))].slice(0, 60).forEach(w => q.append('keyterms', w)); } catch (e) { quietErr(e); }
      q.set('no_verbatim', 'true');
    }
    const ws = new WebSocket('wss://api.elevenlabs.io/v1/speech-to-text/realtime?' + q.toString());
    scribe.ws = ws;
    setTimeout(() => { if (scribe.ws === ws && ws.readyState === 0) scribeDrop('keine Verbindung nach 10 s'); }, 10000);
    ws.onopen = () => {
      if (scribe.ws !== ws) return;
      scribe.open = true; scribe.connecting = false; scribe.connectedAt = Date.now();
      mic.running = true; mic.lastEvtAt = Date.now(); mic.starts++; setMicStatus(true);
      micLog(`Scribe verbunden (${scribeModel()}, Mikrofon: ${scribe.label}${scribe.trackInfo ? ' - ' + scribe.trackInfo : ''}${scribe.langOff ? ', Sprache automatisch' : ''}${scribe.extrasOff ? ', ohne Namensliste' : ''})`);
      if (/bluetooth|headset|hands-?free|sco/i.test(scribe.label)) micLog('Hinweis: Bluetooth-Mikrofon aktiv - die Kopfhörer laufen dann im Telefon-Profil (Ton in Telefonqualität). Für vollen Klang oben bei 🎧 „Mikrofon: Handy" wählen.');
    };
    ws.onmessage = (ev) => { if (scribe.ws === ws) scribeOnMessage(ev.data); };
    ws.onerror = () => { if (scribe.ws === ws) micLog('Scribe: Verbindungsfehler'); };
    ws.onclose = (ev) => {
      if (scribe.ws !== ws) return;
      const was = scribe.open, dur = was ? Math.round((Date.now() - scribe.connectedAt) / 1000) : 0;
      scribe.open = false; scribe.connecting = false; scribe.ws = null; mic.running = false; mic.ends++; setMicStatus(false);
      micLog(`Scribe getrennt (Code ${ev.code}${ev.reason ? ', ' + ev.reason : ''})${was ? ' nach ' + dur + ' s' : ' - kam nicht zustande'}`);
      if (/language/i.test(ev.reason || '')) scribe.langOff = true;
      scribe.fails = was && dur > 20 ? 0 : scribe.fails + 1;
      scribe.nextTryAt = Date.now() + Math.min(30000, scribe.fails ? 1500 * Math.pow(2, scribe.fails - 1) : 300);
      if (scribe.fails === 1 && !was && !scribe.extrasOff) { scribe.extrasOff = true; micLog('Scribe: versuche es ohne Namensliste'); }
      if (scribe.fails === 3 && !scribe.langOff) { scribe.langOff = true; micLog('Scribe: versuche es ohne Sprachvorgabe'); }
    };
  } catch (e) {
    if (alt()) return;
    scribe.connecting = false; scribe.fails++;
    scribe.nextTryAt = Date.now() + Math.min(30000, 2000 * scribe.fails);
    mic.errors.scribe = (mic.errors.scribe || 0) + 1;
    micLog('Scribe: Start fehlgeschlagen - ' + (e && (e.message || e.name)));
    if (Date.now() - (mic.shownErr.scribe || 0) > 30000) { mic.shownErr.scribe = Date.now(); addMsg('system', 'Eigene Spracherkennung (ElevenLabs) ging nicht: ' + (e && e.message) + '. Du kannst oben bei 🎧 auf „Android/Google" zurückstellen.'); }
  }
}
// 5.40: Tote Verbindung (WLAN weg) sofort als getrennt behandeln - der Browser meldet das Ende sonst erst nach Minuten
function scribeDrop(why) {
  const ws = scribe.ws; if (!ws) return;
  const h = ws.onclose; ws.onclose = null; try { ws.close(); } catch (e) { quietErr(e); }
  if (h) h({ code: 0, reason: why });
}
function scribeStop() {
  scribe.gen = (scribe.gen || 0) + 1;
  // 4.89: Beim gewollten Beenden zählt das Ende mit - onclose ignoriert die Verbindung danach (W-24: „Starts 1, Enden 0“)
  if (scribe.open) { mic.ends++; mic.running = false; try { setMicStatus(false); } catch (e) { quietErr(e); } }
  const ws = scribe.ws; scribe.ws = null; scribe.open = false; scribe.connecting = false;
  if (ws) { try { ws.close(1000); } catch (e) { quietErr(e); } }
  try { if (scribe.src) scribe.src.disconnect(); } catch (e) { quietErr(e); }
  try { if (scribe.ctx) scribe.ctx.close(); } catch (e) { quietErr(e); }
  try { if (scribe.stream) scribe.stream.getTracks().forEach(t => t.stop()); } catch (e) { quietErr(e); }
  if (scribe.sentSec > 1) micLog(`Scribe: ${Math.round(scribe.sentSec / 60 * 10) / 10} min Ton geschickt`);
  Object.assign(scribe, { stream: null, ctx: null, node: null, src: null, sentSec: 0, fails: 0, nextTryAt: 0, lastPartial: '' });
}
// 4.90: Scribe hört zu im Live-Anruf - oder im Anruf mit Odette am Empfang
function foyerCallOn() { return typeof foyer !== 'undefined' && !!foyer.call && !!foyer.open; }
function scribeWanted() { return callActive || foyerCallOn(); }
function scribeTick() {
  // 4.25: auch bei ausgeschaltetem Bildschirm neu verbinden - vorher blieb die Erkennung nach einer Trennung bis zum Einschalten stumm
  if (scribeWanted() && scribe.open && scribe.ws && scribe.ws.bufferedAmount > 500000) scribeDrop('Ton staut sich, neue Verbindung');   // gut 10 s Ton nicht losgeworden
  if (!scribeWanted() || scribe.open || scribe.connecting) return;
  if (Date.now() < scribe.nextTryAt) return;
  scribeStart();
}

function releaseMicTrack() {
  try { if (mic.stream) mic.stream.getTracks().forEach(t => t.stop()); } catch (e) { quietErr(e); }
  mic.stream = null; mic.track = null;
}
function micLog(text) { try { logEvent('msg', { role: 'system', text: '🎙 Mikrofon: ' + text }); } catch (e) { quietErr(e); } }
async function micDevices() {
  try {
    const ds = await navigator.mediaDevices.enumerateDevices();
    mic.inputs = ds.filter(d => d.kind === 'audioinput').map(d => (d.deviceId === 'default' ? '[Standard] ' : d.deviceId === 'communications' ? '[Telefonat] ' : '') + (d.label || '(ohne Namen)'));
    mic.outputs = ds.filter(d => d.kind === 'audiooutput').map(d => (d.deviceId === 'default' ? '[Standard] ' : '') + (d.label || '(ohne Namen)'));
  } catch (e) { quietErr(e); }
}
function btMicPresent() { return mic.inputs.some(l => /bluetooth|hands-?free|\bbt\b|\bsco\b|airpods|buds/i.test(l)); }
// Eine Zeile mit dem ganzen Zustand - fürs Protokoll beim Anrufstart, bei Gerätewechsel und im Kopf des Protokolls
function micStateLine() {
  const sense = !micSenseEnabled() ? 'aus' : (micSense.analyser ? 'läuft (Mikrofon: ' + (micSense.label || '?') + ')' : micSense.blockedBt ? 'pausiert (Bluetooth im Anruf)' : 'an, läuft gerade nicht') + ', wann: ' + (bodySenseWhen() === 'always' ? 'immer' : 'nur mit Kopfhörern');
  return `Anruf ${callActive ? 'aktiv' : 'aus'} · Modus ${headphoneMode() ? 'Kopfhörer' : 'Lautsprecher'} · Dazwischenreden ${bargeAllowed() ? 'an' : 'aus'} · Sprechpause ${speechGapMs()} ms`
    + ` · Erkennung ${localSpeechState}${localSpeechOnly() ? ' (nur auf dem Gerät erlaubt)' : ''} · Spracherkennung ${mic.running ? 'hört zu' : 'aus'}`
    + ` · Spracherkennung über: ${SPEECH_MIC_LABELS[speechMicMode()] || speechMicMode()}${speechMicMode() === 'scribe' ? ` (${scribeModel()}, Mikrofon ${scribeMicPref() === 'headset' ? 'Kopfhörer' : 'Handy'}: ${scribe.label || '-'}, ${scribe.open ? 'verbunden' : scribe.connecting ? 'verbindet' : 'getrennt'}${scribe.gated ? ', pausiert solange sie spricht' : ''})` : ''}`
    + ` · Kopfhörer erkannt ${headsetDetected ? 'ja' : 'nein'} · Bluetooth-Mikrofon ${btMicPresent() ? 'ja' : 'nein (Chrome sieht keins - Bluetooth-Kopfhörer können trotzdem verbunden sein)'} · Körpergeräusche ${sense}`
    + ` · Eingänge: ${mic.inputs.join(' | ') || '?'} · Ausgänge: ${mic.outputs.join(' | ') || '?'}`;
}
function micStatsLine() {
  const errs = Object.entries(mic.errors).map(([k, v]) => k + ' ' + v + '×').join(', ') || 'keine';
  return `Starts ${mic.starts}, Enden ${mic.ends}, erkannte Stücke ${mic.results}, Ton ohne Wörter ${mic.noiseOnly}, ignoriert: Echo ${mic.ignored.echo}, Füllwort ${mic.ignored.filler}, unsicher ${mic.ignored.unsure}, während sie sprach ${mic.ignored.whileSpeaking}; Wächter-Neustarts ${mic.watchdog}; Mikro zu, weil sie sprach ${mic.gateCloses}×; Fehler: ${errs}`;
}
// Soll das Mikrofon gerade zuhören? (gleiche Regeln wie startListening)
function micWanted() {
  if (!recognizer || !callActive || mic.pausedHidden || document.hidden) return false;
  if (callBusy && !headphoneMode()) return false;
  if (!bargeAllowed() && !speechTimer && callVoiceBusy()) return false;
  return true;
}
function micTick() {
  if (!callActive) return;
  if (speechMicMode() === 'scribe') { scribeTick(); return; }
  const now = Date.now();
  // Abwechselnd sprechen: spricht sie, Mikrofon zu (die Erkennung läuft im Anruf dauerhaft und würde sie sonst mithören)
  if (mic.running && !bargeAllowed() && !speechTimer && callVoiceBusy()) {
    mic.gateCloses++;
    if (now - mic.gateLogAt > 20000) { mic.gateLogAt = now; micLog('zu, solange sie spricht (abwechselnd sprechen)'); }
    try { recognizer.abort(); } catch (e) { quietErr(e); }
    return;
  }
  if (!micWanted()) return;
  // Wächter 1: start() verlangt, aber die Erkennung meldet sich nicht
  if (!mic.running && mic.startReqAt && now - mic.startReqAt > 6000) {
    mic.watchdog++; micLog('Wächter: Start kam nicht an - neu versuchen'); mic.startReqAt = 0;
    try { recognizer.abort(); } catch (e) { quietErr(e); }
    clearTimeout(restartTimer); restartTimer = setTimeout(startListening, 400); return;
  }
  // Wächter 2: sollte zuhören, tut es aber nicht und es ist auch kein Neustart geplant
  if (!mic.running && !mic.startReqAt && now - mic.lastEvtAt > 7000) {
    mic.watchdog++; micLog('Wächter: Mikrofon war aus, obwohl es zuhören sollte - neu gestartet'); mic.lastEvtAt = now;
    startListening(); return;
  }
  // Wächter 3: läuft angeblich, aber seit 40 s kein einziges Lebenszeichen - hängt (z. B. nach Bluetooth-Umschalten)
  if (mic.running && now - mic.lastEvtAt > 40000) {
    mic.watchdog++; micLog('Wächter: seit 40 s kein Lebenszeichen - Erkennung hängt, neu gestartet'); mic.lastEvtAt = now;
    try { recognizer.abort(); } catch (e) { quietErr(e); }
  }
}
// 4.25: Wie bei einem Telefonat - im Anruf geht der Bildschirm nicht mehr von selbst aus (das hielt Android
// sonst für „App im Hintergrund" und konnte das Mikrofon stoppen). Stattdessen wird er nach 90 s ohne
// Berührung schwarz; antippen weckt ihn. Drückst du die Seitentaste, läuft es über den Hintergrund-Ton weiter.
const callAwake = { lock: null, lastTouch: Date.now(), black: null };
function callAwakeOn() { return localStorage.getItem('companion_callAwake') !== '0'; }
function appAwakeOn() { return localStorage.getItem('companion_appAwake') !== '0'; }
['pointerdown', 'keydown', 'touchstart'].forEach(ev => document.addEventListener(ev, () => { callAwake.lastTouch = Date.now(); }, { passive: true, capture: true }));
function callBlack(on) {
  if (on && !callAwake.black) {
    const el = document.createElement('div'); el.id = 'callBlack';
    el.style.cssText = 'position:fixed; inset:0; z-index:2600; background:#000; display:flex; align-items:flex-end; justify-content:center; padding-bottom:calc(env(safe-area-inset-bottom,0px) + 40px); color:rgba(255,255,255,0.18); font-size:13px;';
    el.textContent = 'Anruf läuft · antippen zum Aufwecken';
    el.onclick = () => callBlack(false);
    document.body.appendChild(el); callAwake.black = el;
  } else if (!on && callAwake.black) { callAwake.black.remove(); callAwake.black = null; callAwake.lastTouch = Date.now(); }
}
setInterval(async () => {
  try {
    const want = callAwakeOn() && typeof callActive !== 'undefined' && callActive && !document.hidden;
    // 4.48: Wie bei YouTube - solange die App offen und vorn ist, geht der Bildschirm nicht von selbst aus
    const keep = want || (appAwakeOn() && !document.hidden);
    if (keep && !callAwake.lock && navigator.wakeLock) {
      callAwake.lock = 'pending';
      try { callAwake.lock = await navigator.wakeLock.request('screen'); callAwake.lock.addEventListener('release', () => { callAwake.lock = null; }); } catch (e) { callAwake.lock = null; }
    } else if (!keep && callAwake.lock && callAwake.lock !== 'pending') { try { callAwake.lock.release(); } catch (e) { quietErr(e); } callAwake.lock = null; }
    const padOpen = els.padOverlay && els.padOverlay.style.display !== 'none';
    if (want && !padOpen && !callAwake.black && Date.now() - callAwake.lastTouch > 90000) callBlack(true);
    if ((!want || padOpen) && callAwake.black) callBlack(false);
  } catch (e) { quietErr(e); }
}, 2000);
// 4.25: Was im Hintergrund los ist, steht im Protokoll (alle 30 s) - so sieht man, woran es hängt, wenn sie nicht mehr hören
function bgStateLine() {
  const tr = scribe.stream && scribe.stream.getAudioTracks()[0];
  return [speechMicMode() === 'scribe' ? `Scribe ${scribe.open ? 'verbunden' : scribe.connecting ? 'verbindet' : 'getrennt'}, Aufnahme ${scribe.ctx ? scribe.ctx.state : '-'}, Mikro ${tr ? (tr.readyState === 'live' ? (tr.muted ? 'vom System stumm' : 'offen') : 'beendet') : '-'}` : `Android-Erkennung ${mic.running ? 'läuft' : 'aus'}`,
    'Hintergrund-Ton ' + (bgAudio.el && !bgAudio.el.paused ? 'läuft' : 'aus')].join(' · ');
}
setInterval(() => {
  try {
    if (!document.hidden || typeof callActive === 'undefined' || !callActive) return;
    if (scribe.ctx && scribe.ctx.state === 'suspended') scribe.ctx.resume().catch(quietErr);
    if (Date.now() - (mic.bgLogAt || 0) > 30000) { mic.bgLogAt = Date.now(); micLog('im Hintergrund: ' + bgStateLine()); }
  } catch (e) { quietErr(e); }
}, 2000);
document.addEventListener('visibilitychange', () => {
  if (typeof callActive === 'undefined' || !callActive) return;
  if (document.hidden) { mic.hiddenAt = Date.now(); mic.bgLogAt = Date.now(); micLog('App im Hintergrund / Bildschirm aus - ' + bgStateLine()); return; }
  const away = mic.hiddenAt ? Math.round((Date.now() - mic.hiddenAt) / 1000) : 0;
  mic.hiddenAt = 0;
  try { micLog(`wieder sichtbar nach ${away} s - ${bgStateLine()}`); } catch (e) { quietErr(e); }
  if (mic.pausedHidden || !mic.running) { mic.pausedHidden = false; micLog(`App wieder sichtbar (nach ${away} s) - hört wieder zu`); clearTimeout(restartTimer); restartTimer = setTimeout(startListening, 500); }
});

// ---------- Spracherkennung nur auf dem Gerät ----------
// Chrome kann seit Version 139 die Spracherkennung vollständig auf dem Gerät
// ausführen ("processLocally"). Dann gehen weder Ton noch Text an Google. Ob
// das für Deutsch auf diesem Handy geht, fragt die App vor jedem Anruf ab;
// fehlt nur das Sprachpaket, wird es einmalig geladen. Geht es gar nicht und
// ist "nur auf dem Gerät" eingestellt, hört die App nicht zu - sie weicht
// nicht still zur Cloud aus.
function localSpeechOnly() {
  return (localStorage.getItem('companion_localSpeechOnly') ?? 'true') === 'true';
}

let localSpeechState = 'unbekannt';   // lokal | cloud | nicht verfügbar | unbekannt
let localSpeechReason = '';

function chromeVersion() {
  const m = String(navigator.userAgent || '').match(/Chrome\/(\d+)/);
  return m ? parseInt(m[1], 10) : 0;
}

async function prepareSpeechMode() {
  if (!recognizer) return false;
  const strict = localSpeechOnly();
  // Die Abfrage steckt manchmal nur am unpräfixierten Konstruktor - beide prüfen.
  const api = [window.SpeechRecognition, window.webkitSpeechRecognition].find(a => a && typeof a.available === 'function');
  if (!api) {
    const v = chromeVersion();
    localSpeechReason = v && v < 139
      ? `Chrome ${v} ist zu alt, die Erkennung auf dem Gerät gibt es ab Version 139`
      : `Chrome${v ? ' ' + v : ''} bietet die Erkennung auf dem Gerät hier nicht an`;
    localSpeechState = strict ? 'nicht verfügbar' : 'cloud';
    recognizer.processLocally = false;
    return !strict;
  }
  try {
    let status = await api.available({ langs: ['de-DE'], processLocally: true });
    if (status === 'downloadable' || status === 'downloading') {
      addMsg('system', 'Lade das deutsche Sprachpaket für die Erkennung auf dem Gerät - einmalig ...');
      const ok = typeof api.install === 'function' ? await api.install({ langs: ['de-DE'], processLocally: true }) : false;
      status = ok ? 'available' : status;
    }
    if (status === 'available') {
      recognizer.processLocally = true;
      localSpeechState = 'lokal';
      return true;
    }
    localSpeechReason = `Chrome${chromeVersion() ? ' ' + chromeVersion() : ''} meldet für Deutsch auf dem Gerät „${status}"`;
  } catch (e) {
    logEvent('msg', { role: 'system', text: 'Abfrage der Erkennung auf dem Gerät fehlgeschlagen: ' + e.message });
  }
  recognizer.processLocally = false;
  localSpeechState = strict ? 'nicht verfügbar' : 'cloud';
  return !strict;
}

function speechModeNote() {
  return {
    lokal: 'Spracherkennung: nur auf dem Gerät - nichts geht an Google.',
    cloud: 'Spracherkennung: über Chrome, dabei auch Google-Server.',
    'nicht verfügbar': `Dein Handy kann Deutsch nicht auf dem Gerät erkennen${localSpeechReason ? ' (' + localSpeechReason + ')' : ''}. Weil „Sprache nur auf dem Gerät erkennen" an ist, hört die App nicht zu - schreib einfach, oder schalte die Einstellung aus.`,
  }[localSpeechState] || '';
}

function setMicStatus(on) {
  els.micStatus.textContent = 'Mikrofon: ' + (on ? 'an' : 'aus');
  els.micStatus.className = 'pill ' + (on ? 'on' : 'off');
  els.talkBtn.classList.toggle('active', on);
}

// ---------- Microphone level sensing ----------
// Speech recognition only ever returns words, so breathing and wordless sounds
// are invisible to it. What is measurable is the raw signal: how loud it is and
// how often it swells. That is not understanding - it says nothing about what a
// sound means - but "louder and more often than before" is exactly the kind of
// cue that was missing, and it can be had honestly.
//
// Everything is relative to a baseline taken at the start of the call, because
// absolute levels depend entirely on microphone and distance.
const micSense = {
  stream: null, ctx: null, analyser: null, buffer: null, timer: null, tick: null,
  baseline: 0, samples: [], peaks: [],
  // Körpergeräusche: Atemzüge und Stöhnen als einzelne Ereignisse
  breaths: [], moans: [], burst: null, startedAt: 0, lastT: 0,
  score: 0, scoreHist: [], highFor: 0, lastEdge: 0, lastSet: -1, label: '', starting: false,
};

function micSenseEnabled() {
  return localStorage.getItem('companion_micSense') === 'true';
}
// Kopfhörer erkennen: an den Gerätenamen, die der Browser nach der
// Mikrofon-Freigabe nennt. Dazu zählt auch die Einstellung „Kopfhörer" beim Anruf.
const HEADSET_RE = /head ?set|headphone|kopfh|ohrh|earphone|earbud|\bbuds\b|airpods|bluetooth|hands-?free|\bbt\b|wired|usb.?audio|jabra|bose|sennheiser|\bjbl\b|beats|sony w[hf]/i;
let headsetDetected = false;
async function detectHeadset() {
  try {
    const ds = await navigator.mediaDevices.enumerateDevices();
    // 3.88: Android nennt die eingebaute Hörmuschel „Headset earpiece" - das ist kein Kopfhörer
    headsetDetected = ds.filter(d => d.kind !== 'videoinput').some(d => HEADSET_RE.test(d.label || '') && !/earpiece|speakerphone|hörmuschel|lautsprecher/i.test(d.label || ''));
  } catch (e) { quietErr(e); }
  return headsetDetected;
}
function headphonesOn() { return headphoneMode() || headsetDetected; }
function bodySenseAllowed() {
  return micSenseEnabled() && (bodySenseWhen() === 'always' || headphonesOn());
}
try {
  navigator.mediaDevices && navigator.mediaDevices.addEventListener && navigator.mediaDevices.addEventListener('devicechange', async () => {
    await detectHeadset();
    await micDevices();
    if (callActive) micLog('Audiogeräte geändert - ' + micStateLine());
    if (micSense.ctx && !bodySenseAllowed()) { stopMicSense(); logEvent('msg', { role: 'system', text: 'Körpergeräusche: Kopfhörer getrennt - Auswertung pausiert.' }); }
    else if (micSense.ctx && callActive && btMicPresent()) { stopMicSense(); micSense.blockedBt = true; micLog('Körpergeräusche pausiert - Bluetooth-Mikrofon im Anruf'); }
    else if (!micSense.ctx && bodySenseAllowed() && (callActive || history.length)) startMicSense();
  });
} catch (e) { quietErr(e); }

// Ein Bluetooth-Mikrofon schaltet Android in den Telefonat-Modus - dann klingen
// alle Stimmen dumpf und kratzig. Deshalb lieber das Handy-Mikrofon nehmen,
// wenn ein Bluetooth-Kopfhörer dran ist. Kabel- oder USB-Headsets sind kein Problem.
async function pickMicDevice() {
  try {
    const ins = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput');
    const bt = ins.filter(d => /bluetooth|hands-?free|\bbt\b|\bsco\b|airpods|buds/i.test(d.label || ''));
    if (!bt.length || ins.length <= bt.length) return null;
    const other = ins.find(d => !bt.includes(d) && !/^(default|communications)$/.test(d.deviceId)) || ins.find(d => !bt.includes(d));
    return other ? { id: other.deviceId, label: other.label || 'Handy-Mikrofon' } : null;
  } catch (e) { return null; }
}

async function startMicSense() {
  if (micSense.ctx || micSense.starting) return;
  if (!micSenseEnabled()) return;
  micSense.starting = true;
  const token = micSense.token = (micSense.token || 0) + 1;
  try {
    await detectHeadset();
    if (!bodySenseAllowed()) return;
    const pick = await pickMicDevice();
    // 3.87: Im Anruf mit Bluetooth-Kopfhörer liefen zwei Aufnahmen gleichzeitig (Spracherkennung übers Headset,
    // Körpergeräusche übers Handy-Mikrofon) - Android gibt dann einer davon oft nur Stille, und die Spracherkennung
    // verstand nichts mehr. Im Anruf hat die Spracherkennung Vorrang.
    await micDevices();
    if (typeof callActive !== 'undefined' && callActive && (pick || btMicPresent())) {
      if (!micSense.blockedBt) micLog('Körpergeräusche pausiert - Bluetooth-Kopfhörer im Anruf, zwei Mikrofone gleichzeitig stören die Spracherkennung');
      micSense.blockedBt = true; return;
    }
    micSense.blockedBt = false;
    const hp = headphonesOn();
    micSense.stream = await navigator.mediaDevices.getUserMedia({
      audio: Object.assign({ echoCancellation: !hp, noiseSuppression: false, autoGainControl: false }, pick ? { deviceId: { exact: pick.id } } : {})
    });
    // Während der Freigabe-Abfrage beendet? Dann sofort wieder schließen.
    if (token !== micSense.token) { micSense.stream.getTracks().forEach(t => t.stop()); micSense.stream = null; return; }
    await detectHeadset();   // erst jetzt kennt der Browser die Namen sicher
    micSense.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const source = micSense.ctx.createMediaStreamSource(micSense.stream);
    micSense.analyser = micSense.ctx.createAnalyser();
    micSense.analyser.fftSize = 2048;
    source.connect(micSense.analyser);
    micSense.buffer = new Float32Array(micSense.analyser.fftSize);
    Object.assign(micSense, { samples: [], peaks: [], breaths: [], moans: [], burst: null, baseline: 0, startedAt: Date.now(), lastT: Date.now(), score: 0, scoreHist: [], highFor: 0, lastSet: -1 });
    micSense.label = (micSense.stream.getAudioTracks()[0] || {}).label || '';
    micSense.timer = setInterval(sampleMicLevel, 60);
    micSense.tick = setInterval(bodyTick, 1000);
    logEvent('msg', { role: 'system', text: `Körpergeräusche: Auswertung läuft${micSense.label ? ' (Mikrofon: ' + micSense.label + ')' : ''}${hp ? ', Kopfhörer' : ', Lautsprecher - hört nur zu, wenn gerade niemand spricht'}. Erste 45 Sekunden: Ruhepegel messen.${typeof callActive !== 'undefined' && callActive ? ' Achtung: läuft parallel zur Spracherkennung (zwei Mikrofone).' : ''}` });
  } catch (err) {
    addMsg('system', 'Mikrofonauswertung nicht möglich: ' + err.message);
    stopMicSense();
  } finally { micSense.starting = false; }
}

function stopMicSense() {
  micSense.token = (micSense.token || 0) + 1;
  clearInterval(micSense.timer); clearInterval(micSense.tick);
  micSense.timer = null; micSense.tick = null;
  if (micSense.stream) micSense.stream.getTracks().forEach(t => t.stop());
  if (micSense.ctx) { try { micSense.ctx.close(); } catch (e) { quietErr(e); } }
  micSense.stream = null;
  micSense.ctx = null;
  micSense.analyser = null;
  try { updateBodyPill(); } catch (e) { quietErr(e); }
}

// Wie stark ein Stück Signal einen Grundton hat (0..1). Stöhnen und Summen
// sind tonal, Atmen, Rascheln und der Motor des Geräts sind es nicht.
function tonality(buf, sr) {
  const N = 1024;
  let e0 = 0;
  for (let i = 0; i < N; i++) e0 += buf[i] * buf[i];
  if (e0 < 1e-7) return 0;
  const minL = Math.floor(sr / 450), maxL = Math.min(Math.floor(sr / 75), N - 64);
  let best = 0;
  for (let lag = minL; lag <= maxL; lag += 2) {
    let s = 0;
    for (let i = 0; i < N - lag; i++) s += buf[i] * buf[i + lag];
    const c = (s / e0) * (N / (N - lag));
    if (c > best) best = c;
  }
  return best;
}

function sampleMicLevel() {
  if (!micSense.analyser) return;
  const now = Date.now();
  const dt = now - micSense.lastT; micSense.lastT = now;
  micSense.analyser.getFloatTimeDomainData(micSense.buffer);
  let sum = 0;
  for (let i = 0; i < micSense.buffer.length; i++) sum += micSense.buffer[i] * micSense.buffer[i];
  const rms = Math.sqrt(sum / micSense.buffer.length);

  // Über Lautsprecher hört das Mikrofon die Figuren mit - dann nicht werten.
  const gated = !headphonesOn() && typeof spatial !== 'undefined' && spatial.speaking > 0;
  if (gated) { micSense.burst = null; return; }

  micSense.samples.push({ t: now, rms });
  if (micSense.samples.length > 500) micSense.samples.shift(); // etwa 30 Sekunden
  // Der Ruhepegel ist ein unteres Perzentil - ein lauter Moment zieht ihn nicht hoch.
  if (micSense.samples.length >= 40) {
    const sorted = micSense.samples.map(x => x.rms).slice().sort((a, b) => a - b);
    micSense.baseline = Math.max(0.0004, sorted[Math.floor(sorted.length * 0.2)] || 0.0004);
  }
  const floor = micSense.baseline || 0.001;

  // Alte Zählung (laute Momente) bleibt für den Grobwert erhalten
  const threshold = Math.max(floor * 2.2, 0.004);
  const lastPeak = micSense.peaks[micSense.peaks.length - 1];
  if (rms > threshold && (!lastPeak || now - lastPeak > 450)) micSense.peaks.push(now);
  micSense.peaks = micSense.peaks.filter(t => now - t < 45000);
  if (micSense.samples.length < 40) return;

  // Ein „Laut" beginnt, wenn es deutlich über den Ruhepegel geht, und endet,
  // wenn es eine Weile wieder darunter bleibt. Danach wird entschieden:
  // tonal und lang genug = Stöhnen, rauschend und kurz = Atemzug.
  const voiced = rms > floor * 2.2 && tonality(micSense.buffer, micSense.ctx.sampleRate) > 0.6;
  let b = micSense.burst;
  if (!b && rms > floor * 1.9) b = micSense.burst = { start: now, frames: 0, voiced: 0, peak: 0, below: 0 };
  if (!b) return;
  b.frames++; if (voiced) b.voiced++;
  b.peak = Math.max(b.peak, rms / floor);
  if (rms < floor * 1.35) b.below += dt; else b.below = 0;
  if (b.below >= 180 || now - b.start > 6000) {
    const dur = now - b.start - b.below;
    const ratio = b.voiced / Math.max(1, b.frames);
    if (dur >= 350 && ratio >= 0.45) micSense.moans.push({ t: now, dur, peak: b.peak });
    else if (dur >= 250 && dur <= 2600 && ratio < 0.3) micSense.breaths.push({ t: now, dur, peak: b.peak });
    micSense.burst = null;
    const cut = now - 120000;
    micSense.moans = micSense.moans.filter(x => x.t > cut);
    micSense.breaths = micSense.breaths.filter(x => x.t > cut);
  }
}
// Gesprochene Sätze sind auch tonal - was die Spracherkennung als Wörter
// erkannt hat, war kein Stöhnen. Reine Laute („ahh", „mmh") bleiben drin.
function bodyForgetSpeech(text) {
  if (!micSense.analyser) return;
  const t = String(text || '').trim();
  if (!t || /^((a+h*|o+h*|m+h*|h+m+|u+h*|ja+|nein|bitte|fuck|gott|oh gott)[\s,.!?]*)+$/i.test(t)) return;
  const words = t.split(/\s+/).length;
  const from = Date.now() - (words * 420 + 2200);
  micSense.moans = micSense.moans.filter(x => x.t < from);
}

// Zahlen für die letzte halbe Minute bzw. Minute
function bodyStats() {
  const now = Date.now();
  const br = micSense.breaths.filter(x => now - x.t < 30000);
  const mo = micSense.moans.filter(x => now - x.t < 60000);
  const mo20 = micSense.moans.filter(x => now - x.t < 20000);
  const breathRate = br.length * 2;
  const lastMoan = micSense.moans[micSense.moans.length - 1];
  const avgDur = mo.length ? mo.reduce((a, x) => a + x.dur, 0) / mo.length : 0;
  const avgPeak = mo.length ? mo.reduce((a, x) => a + x.peak, 0) / mo.length : 0;
  const recentLoud = micSense.samples.filter(x => now - x.t < 4000);
  const quietNow = recentLoud.length > 20 && recentLoud.every(x => x.rms < (micSense.baseline || 0.001) * 1.5);
  const wasBusy = micSense.moans.some(x => now - x.t < 25000 && now - x.t > 6000) || micSense.breaths.filter(x => now - x.t < 25000 && now - x.t > 6000).length >= 6;
  return { breathRate, moans: mo.length, moans20: mo20.length, avgDur, avgPeak, lastMoan, holding: quietNow && wasBusy, warm: now - micSense.startedAt > 45000 };
}
// ---------- Lernen über die Zeit ----------
// Bei jedem „Kurz davor" und „Gekommen" merkt sich die App, wie ich in dem
// Moment klang (Atem, Stöhnen, Puls). Ab drei Kanten richtet sich die Schwelle
// nach mir statt nach festen Werten - und die Figuren erfahren, wie ich sonst
// kurz davor klinge.
function bodyLearn() { try { return JSON.parse(localStorage.getItem('companion_bodyLearn') || '[]'); } catch (e) { return []; } }
function bodyLearnRecord(type) {
  // 4.21: auch ohne Pulsgurt - dann lernt die App nur aus Atem und Stöhnen (Einträge merken sich, womit gemessen wurde)
  if (!micSense.analyser || Date.now() - micSense.startedAt < 45000) return;
  const s = bodyStats();
  const list = bodyLearn();
  list.push({ t: Date.now(), type, belt: !!(typeof hr !== 'undefined' && hr.connected), score: micSense.score, snd: soundScore(s), br: s.breathRate, mo: s.moans, dur: Math.round(s.avgDur), hr: (typeof hr !== 'undefined' && hr.connected) ? hr.bpm - (hrRest() || hr.bpm) : null });
  safeSet('companion_bodyLearn', JSON.stringify(list.slice(-120)));
}
function bodyProfile() {
  const all = bodyLearn().filter(x => x.type === 'edge' || x.type === 'came');
  // Mit und ohne Pulsgurt ist der Gesamtwert anders gebaut - wenn möglich nur Gleiches vergleichen (alte Einträge hatten immer Gurt)
  const belt = typeof hr !== 'undefined' && hr.connected, same = all.filter(x => (x.belt === undefined ? true : x.belt) === belt);
  const ed = same.length >= 3 ? same : all;
  if (ed.length < 3) return null;
  const med = a => { const v = a.filter(x => x != null).sort((x, y) => x - y); return v.length ? v[Math.floor(v.length / 2)] : null; };
  return { n: ed.length, score: med(ed.map(x => x.score)), br: med(ed.map(x => x.br)), mo: med(ed.map(x => x.mo)), dur: med(ed.map(x => x.dur)) };
}
function hrScore() {
  if (typeof hr === 'undefined' || !hr.connected || !hr.bpm) return null;
  const rest = hrRest(); if (!rest) return null;
  const top = hrEdgeAt() || rest + 55;
  return Math.max(0, Math.min(100, (hr.bpm - rest) / Math.max(15, top - rest) * 100));
}
function soundScore(s) {
  const breath = Math.max(0, Math.min(1, (s.breathRate - 14) / 16)) * 40;
  const moan = Math.min(1, s.moans / 8) * 45 + Math.max(0, Math.min(1, (s.avgDur - 400) / 1500)) * 8 + Math.max(0, Math.min(1, (s.avgPeak - 3) / 10)) * 7;
  return Math.round(Math.min(100, breath + moan));
}
function bodyTick() {
  if (!micSense.analyser) return;
  const s = bodyStats();
  const snd = soundScore(s);
  const h = hrScore();
  // Puls und Geräusche zusammen; wer von beiden hoch ist, zieht etwas mit.
  const score = h === null ? snd : Math.round(Math.min(100, 0.55 * h + 0.45 * snd + 0.15 * Math.min(h, snd)));
  micSense.score = score;
  micSense.scoreHist.push({ t: Date.now(), v: score });
  if (micSense.scoreHist.length > 180) micSense.scoreHist.shift();
  updateBodyPill();
  if (!s.warm) return;
  try { bodyReact(s); } catch (e) { quietErr(e); }
  // Als Anzeige für „Kurz davor": die Figur bremst, ohne dass ich drücken muss.
  if (arousalEnabled() && localStorage.getItem('companion_bodyEdge') !== 'false' && !afterComeActive()) {
    // Gelernt: knapp unter dem, wo ich bisher meist an der Kante war
    const prof = bodyProfile();
    const need = prof && prof.score != null ? Math.max(60, Math.min(92, prof.score - 5)) : (h === null ? 90 : 85);
    micSense.highFor = score >= need ? micSense.highFor + 1 : 0;
    if (micSense.highFor >= 3 && !inDanger && Date.now() - micSense.lastEdge > 45000) {
      micSense.lastEdge = Date.now();
      logEvent('msg', { role: 'system', text: `Körpersignale ${score}/100 (Atem ${s.breathRate}/min, ${s.moans}× gestöhnt${h !== null ? ', Puls ' + hr.bpm : ''}) - wirkt wie „Kurz davor".` });
      setArousal(Math.max(arousal, 90), 'Körper');
      micSense.lastSet = -1;
    } else if (!inDanger && score > arousal + 8) {
      const v = Math.min(score, AROUSAL_DANGER - 1);
      setArousal(v, 'Körper', true); micSense.lastSet = v;
    } else if (!inDanger && arousal === micSense.lastSet && score < arousal - 15) {
      const v = Math.max(0, score + 5);
      setArousal(v, 'Körper', true); micSense.lastSet = v;
    }
  }
}
// 4.21: Spüren ohne Pulsgurt - die Figuren reagieren von selbst auf das, was das Mikrofon hört,
// statt nur beim nächsten Satz davon zu wissen: wird es dichter, sagen sie kurz etwas dazu; hält er
// plötzlich die Luft an, merken sie es; ist er lange ganz still, fragen sie leise nach.
const bodyRx = { last: 0, lastSilence: 0, quietSince: 0, lastUser: 0 };
function bodyReactOn() { return localStorage.getItem('companion_bodyReact') !== '0'; }
function bodyReact(s) {
  if (!bodyReactOn() || currentMode !== 'live' || !inSession() || !history.length || sceneStep < 1) return;
  if ((typeof couple !== 'undefined' && (couple.active || talk.active)) || autoPlaying || activeReplies > 0 || readyGate === 'asking') return;
  try { if (hostHold()) return; } catch (e) { quietErr(e); }
  const now = Date.now();
  if (voiceAudibleRecently(2500)) { bodyRx.quietSince = now; return; }
  if (!bodyRx.quietSince) bodyRx.quietSince = now;
  if (now - bodyRx.lastUser < 6000) return;   // er hat gerade selbst etwas gesagt - das wird ohnehin beantwortet
  const say = (txt, why) => {
    bodyRx.last = now; bodyRx.quietSince = now;
    logEvent('msg', { role: 'system', text: '🫁 ' + why });
    askActive(txt, { silent: true, speak: true, autoStep: 1 }).catch(quietErr);
  };
  if (now - bodyRx.last > 45000 && now - bodyRx.quietSince > 2500) {
    if (s.moans20 >= 3) return say(`(Niemand sagt gerade etwas - aber du hörst Til: er stöhnt immer dichter${s.breathRate >= 24 ? ', der Atem geht schnell' : ''}. Reagiere in EINEM kurzen, nahen Satz direkt darauf, als lägst du neben ihm - dann weiter wie bisher.)`, 'Sie hören dich - Stöhnen wird dichter');
    if (s.holding) return say('(Eben war Til noch laut, jetzt ist er plötzlich ganz still - hält er die Luft an, hält er sich zurück? Sprich es in EINEM kurzen Satz an, neckend oder fürsorglich, wie es zu dir passt.)', 'Sie merken, dass du plötzlich still bist');
  }
  // Lange Stille: kein Wort, kaum ein Atemzug - leise nachfragen (höchstens alle 4 Minuten)
  if (now - bodyRx.quietSince > 75000 && now - bodyRx.lastUser > 75000 && now - bodyRx.lastSilence > 240000 && s.moans === 0 && s.breathRate <= 8) {
    bodyRx.lastSilence = now;
    return say('(Til ist seit über einer Minute ganz still - kein Wort, kaum ein Atemzug zu hören. Frag ihn leise und liebevoll in EINEM Satz, ob er noch da ist und ob alles gut ist. Bewegung nicht verändern.)', 'Lange still - sie fragen leise nach');
  }
}
function bodyTrend() {
  const now = Date.now();
  const past = micSense.scoreHist.filter(x => now - x.t > 20000 && now - x.t < 40000);
  if (!past.length) return '';
  const d = micSense.score - past.reduce((a, x) => a + x.v, 0) / past.length;
  return d > 8 ? 'steigend' : d < -8 ? 'fallend' : 'gleichbleibend';
}
function updateBodyPill() {
  const el = document.getElementById('sndVal'); if (!el) return;
  const on = !!micSense.analyser;
  el.style.display = on ? '' : 'none';
  if (!on) return;
  const warm = Date.now() - micSense.startedAt > 45000;
  el.textContent = '🎧 ' + (warm ? micSense.score : '…');
  el.title = warm ? 'Erregung aus Atem, Stöhnen' + (hrScore() !== null ? ' und Puls' : '') : 'Misst noch den Ruhepegel';
  el.style.color = !warm ? 'var(--text-dim)' : micSense.score >= 85 ? 'var(--accent)' : micSense.score >= 60 ? 'var(--gold)' : 'var(--text)';
}

// Was die Figuren über meinen Körper erfahren - in Worten, nicht als Messwerte.
function micSenseHint() {
  if (!micSense.analyser) return '';
  const s = bodyStats();
  if (!s.warm) return '';
  const parts = [];
  const br = s.breathRate;
  parts.push(br === 0 ? 'Atem kaum hörbar' : br < 16 ? 'Atem ruhig' : br < 24 ? 'Atem schneller als sonst' : br < 32 ? 'Atem schnell und hörbar' : 'er keucht, hechelt fast');
  if (s.moans) {
    const how = s.avgDur > 1200 ? 'lang gezogen' : s.avgDur > 700 ? 'deutlich' : 'kurz';
    const loud = s.avgPeak > 9 ? ', laut' : s.avgPeak > 5 ? '' : ', leise';
    parts.push(`er stöhnt - ${s.moans}× in der letzten Minute, ${how}${loud}${s.moans20 >= 3 ? ', gerade immer dichter' : ''}`);
  } else parts.push('kein Stöhnen');
  if (s.holding) parts.push('eben noch laut, jetzt plötzlich still - hält er den Atem an oder sich zurück?');
  const h = hrScore();
  if (h !== null) parts.push(`Puls ${hr.bpm} (Ruhe ${hrRest()}, ${hrTrend()})`);
  const sc = micSense.score;
  const level = sc >= 85 ? 'kurz vor dem Höhepunkt' : sc >= 65 ? 'stark erregt' : sc >= 40 ? 'erregt' : sc >= 20 ? 'angeregt' : 'ruhig';
  const tr = bodyTrend();
  const prof = bodyProfile();
  const learned = prof ? ` So klingt er sonst, kurz bevor er an der Kante ist (aus ${prof.n} Malen gelernt): Atem um ${prof.br}/min, ${prof.mo}× Stöhnen pro Minute${prof.dur > 700 ? ', lang gezogen' : ''}. Vergleiche - nähert er sich dem, weißt du, wo er steht.` : '';
  return `\n\nWAS DU VON MIR HÖRST UND SPÜRST (gemessen über Mikrofon${h !== null ? ' und Pulsgurt' : ''}, nicht von mir gesagt): ${parts.join('; ')}. Gesamteindruck: ${level}${tr ? ', ' + tr : ''}. Reagiere darauf wie jemand, der direkt neben mir liegt und mich hört: Wird es dichter und lauter, bleib dran oder steigere; wird es ruhiger, hol mich zurück. Ab und zu darfst du es ansprechen („ich hör doch, wie du atmest", „so laut?", „du hältst die Luft an") - aber nicht jedes Mal, und nie als Zahl.${learned}`;
}

// A call instead of push-to-talk: tap once and the microphone keeps coming back
// on its own between replies, so the whole exchange runs hands-free.
//
// The one thing that has to be got right is that the microphone must not be
// open while the app is speaking - otherwise the recognizer transcribes the
// synthesized voice and the conversation talks to itself. So recognition is
// stopped before a reply is fetched and only restarted once playback is over.
let callActive = false;
let callBusy = false;      // true while a reply is being fetched or spoken
let restartTimer = null;

function setCallButton() {
  els.talkBtn.textContent = callActive ? '✕' : '📞';
  els.talkBtn.title = callActive ? 'Anruf beenden' : 'Anruf starten';
  els.talkBtn.setAttribute('aria-label', els.talkBtn.title);
  updateDockMain();
  els.talkBtn.classList.toggle('active', callActive);
  // 4.30: auch der Knopf in der Zufallsbegegnung
  try { const b = document.querySelector('#rlMic'); if (b) { b.textContent = callActive ? '✕' : '📞'; b.style.background = callActive ? '#c0394b' : '#241c1f'; b.setAttribute('aria-label', callActive ? 'Auflegen' : 'Anruf starten'); } } catch (e) { quietErr(e); }
}

function headphoneMode() {
  return (localStorage.getItem('companion_callMode') || 'lautsprecher') === 'kopfhoerer';
}

// Cuts the reply short without ending the call, so speaking over the app takes
// effect immediately instead of at the end of the current sentence.
// Warteschlange der Antworten: Eine neue Antwort unterbricht die laufende
// nicht mehr, sondern wird im Hintergrund erzeugt und startet, sobald die
// vorige zu Ende gesprochen ist. Ein harter Abbruch (Stopp, Dazwischenreden
// mit Kopfhörern, neues Gespräch) erhöht die Epoche - wartende Antworten
// verfallen dann.
let playbackChain = Promise.resolve();
let chainEpoch = 0;
let activeReplies = 0;
let creditsEmptyAt = 0;   // Venice meldete „Guthaben leer" (402)

function interruptPlayback() {
  try { voiceDuck.on = false; } catch (e) { quietErr(e); }
  chainEpoch += 1;
  playbackGeneration += 1;
  if (typeof stopFillers === 'function') stopFillers(true);
  if (typeof clearCueTimers === 'function') clearCueTimers();
  // Auch die laufenden Anfragen, sonst arbeitet im Hintergrund eine Antwort
  // weiter, die niemand mehr hören will - und die Anzeige bliebe stehen.
  if (typeof abortAllRequests === 'function') abortAllRequests();
  if (typeof setThinking === 'function') setThinking('');
  speechSynthesis.cancel();
  try { backchStop(); } catch (e) { quietErr(e); }
  if (currentElevenAudio) {
    try { currentElevenAudio.pause(); } catch (e) { quietErr(e); }
    if (currentElevenResolve) { currentElevenResolve(); currentElevenResolve = null; }
  }
  try { if (typeof lingerAudios !== 'undefined') { lingerAudios.forEach(a => { try { a.pause(); } catch (e) { quietErr(e); } }); lingerAudios.clear(); } } catch (e) { quietErr(e); }
}

// 3.82: Spricht gerade jemand (oder ist noch eine Antwort unterwegs)? Beim abwechselnden Sprechen öffnet das Mikrofon erst, wenn alles
// ausgesprochen ist. Vorher ging es schon auf, sobald der Text da war - die Figur sprach dann noch, und jedes Geräusch von dir
// (oder das Umschalten der Bluetooth-Kopfhörer aufs Headset-Mikrofon) schnitt ihr das Wort ab.
function callVoiceBusy() {
  try {
    if (someoneSpeaking() || (typeof currentElevenAudio !== 'undefined' && currentElevenAudio && !currentElevenAudio.paused && !currentElevenAudio.ended)) { callVoiceBusy.quietSince = 0; return true; }
    // Nur „Antwort unterwegs", aber nichts zu hören: höchstens 20 s warten (falls ein Zähler hängen bleibt, nie taub werden)
    if (activeReplies > 0) { if (!callVoiceBusy.quietSince) callVoiceBusy.quietSince = Date.now(); return Date.now() - callVoiceBusy.quietSince < 20000; }
    callVoiceBusy.quietSince = 0; return false;
  } catch (e) { return false; }
}
function bargeAllowed() { return headphoneMode() && localStorage.getItem('companion_bargeIn') !== 'false'; }
let listenIdleSince = 0;
function startListening() {
  if (!recognizer || !callActive) return;
  if (speechMicMode() === 'scribe') { scribeTick(); return; }
  // With headphones the microphone stays open during playback - that is what
  // makes interrupting possible. Over a speaker it must not.
  if (callBusy && !headphoneMode()) return;
  if (!bargeAllowed() && !speechTimer) {
    if (callVoiceBusy()) { listenIdleSince = 0; clearTimeout(restartTimer); restartTimer = setTimeout(startListening, 250); return; }
    if (!listenIdleSince) listenIdleSince = Date.now();
    if (Date.now() - listenIdleSince < 600) { clearTimeout(restartTimer); restartTimer = setTimeout(startListening, 200); return; }   // kurz nachklingen lassen
  }
  listenIdleSince = 0;
  if (mic.running || mic.pausedHidden || document.hidden) return;
  try {
    // 3.87: Im Anruf läuft die Erkennung dauerhaft, statt nach jedem Satz neu zu starten - jeder Neustart schaltete
    // Bluetooth-Kopfhörer ins Telefon-Profil um (Lücke, Knacken, abgeschnittene Wörter).
    recognizer.continuous = true;
    // Im Dazwischenreden-Modus Zwischenstände mitnehmen: so merkt die App schon beim Sprechen, dass du reinredest
    recognizer.interimResults = bargeAllowed();
    mic.startReqAt = Date.now();
    recognizer.start();   // 3.94: die Übergabe einer eigenen Spur (3.89-3.90) erkannte nie etwas - entfernt
    setMicStatus(true);
  } catch (e) {
    // start() throws if recognition is already running - harmless here.
    if (!/already|InvalidState/i.test(String(e && (e.name + ' ' + e.message)))) micLog('Start fehlgeschlagen: ' + (e && e.message));
  }
}

function stopListening() {
  if (!recognizer) return;
  if (speechMicMode() === 'scribe' && callActive) return;   // Scribe bleibt offen; was sie spricht, wird gar nicht erst geschickt
  try { recognizer.stop(); } catch (e) { quietErr(e); }
  setMicStatus(false);
}

function endCall(reason) {
  callActive = false;
  callBusy = false;
  clearTimeout(speechTimer);
  speechTimer = null;
  speechBuffer = [];
  clearTimeout(restartTimer);
  clearInterval(mic.tick); mic.tick = null;
  mic.pausedHidden = false;
  stopMicSense();
  micSense.blockedBt = false;
  stopListening();
  try { recognizer.continuous = false; } catch (e) { quietErr(e); }
  releaseMicTrack();
  scribeStop();
  micLog('Anruf beendet - ' + micStatsLine());
  setCallButton();
  if (reason) addMsg('system', reason);
}

// ---------- Teile sammeln bis zur Sprechpause ----------
// Die Erkennung beendet sich nach jeder kleinen Pause selbst. Vorher wurde
// jedes Stück sofort als eigene Nachricht geschickt - mit Bluetooth-Kopfhörern,
// deren Mikrofon verzögert öffnet und Pausen früh abschneidet, kamen so
// "das", "das ist", "das ist" als drei Nachrichten, die sich gegenseitig
// abbrachen. Jetzt werden die Teile gesammelt und erst nach einer echten
// Sprechpause als ein Satz geschickt.
let speechBuffer = [];
let speechTimer = null;
// Laute ohne Inhalt: Die Erkennung macht aus einem Räuspern oder Atmen
// gelegentlich ein "hm" oder "äh". Solche Stücke unterbrechen nichts und
// werden nicht geschickt. Kurze echte Wörter wie "ja" oder "stopp" zählen.
const FILLER_WORD = /^(h+m+|m+h*m+|ä+h+m*|e+h+m*|a+h+|o+h+|u+h+m*|hu+st\w*|räusper\w*|pff+|tja|na|so)$/i;
function hasRealWord(text) {
  return String(text || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).some(w => !FILLER_WORD.test(w));
}
// Echo-Schutz: hört das Mikrofon die Figur selbst (Lautsprecher statt Kopfhörer, oder Kopfhörer zu laut),
// kam ihr eigener Satz als „meine" Nachricht zurück - sie antwortete darauf und wiederholte sich.
const spokenRecent = [];
function noteSpokenText(text) { spokenRecent.push({ t: Date.now(), w: echoWords(text) }); while (spokenRecent.length > 30) spokenRecent.shift(); }
function echoWords(t) { return String(t || '').replace(/\[[^\]]*\]/g, ' ').toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(w => w.length > 1); }
// 3.88: Ein Echo kann es nur geben, solange ihre Stimme zu hören ist oder gerade erst verklungen ist. Und ein Echo
// ist ihr Satz in derselben Reihenfolge - nicht bloß dieselben Wörter. Vorher galt „wie kann ich das beweisen" als
// ihre Stimme, weil „wie", „kann", „ich", „beweisen" irgendwo in ihrem Satz vorkamen - deine Antwort ging verloren.
function voiceAudibleRecently(ms) {
  try {
    if (someoneSpeaking()) return true;
    if (typeof currentElevenAudio !== 'undefined' && currentElevenAudio && !currentElevenAudio.paused && !currentElevenAudio.ended) return true;
    return Date.now() - (spatial.lastVoiceAt || 0) < (ms || 2500);
  } catch (e) { return true; }
}
// Längste gemeinsame zusammenhängende Wortfolge
function wordRun(a, b) {
  let best = 0; const prev = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) { let diag = 0; for (let j = 1; j <= b.length; j++) { const tmp = prev[j]; prev[j] = a[i - 1] === b[j - 1] ? diag + 1 : 0; if (prev[j] > best) best = prev[j]; diag = tmp; } }
  return best;
}
let lastEchoWhy = '';
function looksLikeEcho(text) {
  const w = echoWords(text); if (w.length < 2) return false;
  if (!voiceAudibleRecently(2500)) return false;
  const now = Date.now();
  const need = Math.max(w.length <= 3 ? w.length : 3, Math.ceil(w.length * 0.6));
  return spokenRecent.some(s => {
    if (now - s.t > 30000 || !s.w.length) return false;
    const run = wordRun(w, s.w);
    if (run >= need) { lastEchoWhy = `${run} von ${w.length} Wörtern in derselben Reihenfolge wie ihr Satz`; return true; }
    return false;
  });
}
// 3.90: Redest du rein, während sie spricht, hält sie an, sobald zwei echte Wörter von dir erkannt sind - nicht erst,
// wenn dein Satz fertig ist (wie in einem Telefonat). Dein ganzer Satz wird danach wie immer geschickt.
let interimBargeAt = 0;
function interimBarge(text) {
  if (!callActive && foyerCallOn()) { try { foyerInterim(text); } catch (e) { quietErr(e); } return; }
  if (!callActive || !bargeAllowed() || !callVoiceBusy()) return;
  const t = String(text || '').trim(); if (!t) return;
  if (looksLikeEcho(t)) return;
  const words = t.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w && !FILLER_WORD.test(w));
  if (!words.length && !/\b(stopp?|warte|halt|moment)\b/i.test(t)) return;
  if (isBackchannel(t)) return;   // 5.05: mhm/ja/genau - sie bleibt laut
  // 4.36: Sobald du wirklich sprichst (zwei echte Wörter), wird sie leiser und redet weiter. War es nur eine Kleinigkeit
  // („geil", „ja genau"), wird sie danach wieder lauter; sonst bleibt sie leise, bis die neue Antwort bereit ist.
  // 4.90: schon ab dem ersten echten Wort leiser (vorher erst ab zwei - sie redete zu lange laut weiter)
  if (Date.now() - interimBargeAt < 1500) return;
  interimBargeAt = Date.now();
  // 4.02: Sie verstummt nicht mehr sofort - sonst entstanden bis zur neuen Antwort 5-6 s Stille. Sie wird leiser und
  // redet weiter, bis deine Antwort bereit ist. Nur „Stopp", „warte", „halt", „Moment" halten sie sofort an.
  if (hardBargeWords(t)) {
    logEvent('msg', { role: 'system', text: 'Dazwischengeredet - sie hält sofort an: ' + t });
    interruptPlayback();
    bargeAcknowledge(t);
    return;
  }
  if (voiceDuck.on) return;
  logEvent('msg', { role: 'system', text: 'Dazwischengeredet - sie wird leiser, spricht den Satz zu Ende und wartet auf dich: ' + t });
  voiceDuck(true);
  const at = interimBargeAt;
  // 4.90: doch nichts gesagt (kein fertiger Satz nach 2,5 s): wieder lauter und weiter (vorher erst nach 5 s)
  setTimeout(() => { if (interimBargeAt === at && (window.__softBargeTurnAt || 0) < at && !speechBuffer.length && voiceDuck.on) { voiceDuck(false); whyLog('Dazwischenreden: kein Satz von dir - sie wird wieder lauter und redet weiter'); } }, 2500);
}
// 4.62: Freihändige Sprachsteuerung - kurze Befehle, die sofort wirken, ohne auf die KI zu warten.
// Erkannt wird nur, wenn der Satz (fast) nur aus dem Befehl besteht - „ich will, dass du langsamer sprichst und …" bleibt ein normaler Satz.
const handsFreeState = { paused: false, autoWas: false };
function voiceGain() { const v = parseFloat(localStorage.getItem('companion_voiceGain') || '1'); return Number.isFinite(v) ? Math.max(0.4, Math.min(1.6, v)) : 1; }
function voiceRate() { const v = parseFloat(localStorage.getItem('companion_voiceRate') || '1'); return Number.isFinite(v) ? Math.max(0.8, Math.min(1.25, v)) : 1; }
function applyVoiceGain() { try { if (spatial.master) spatial.master.gain.setTargetAtTime(0.85 * voiceGain(), spatial.ctx.currentTime, 0.1); } catch (e) { quietErr(e); } try { if (currentElevenAudio && !currentElevenAudio.__gains) currentElevenAudio.volume = Math.min(1, voiceGain()); } catch (e) { quietErr(e); } }
function handsFreeCommand(text) {
  let x = String(text || '').toLowerCase().replace(/[.!?,;:„"“”»«]/g, ' ').replace(/\s+/g, ' ').trim();
  // Anrede vorne weg („Sylvara, sprich langsamer", „hey, Pause")
  const firsts = aiCharacters().map(c => String(c.name || '').split(' ')[0].toLowerCase()).filter(Boolean);
  x = x.replace(/^(hey|du|ihr|okay|ok|also|so|und|jetzt)\s+/, '');
  for (const f of firsts) if (x.startsWith(f + ' ')) { x = x.slice(f.length + 1); break; }
  x = x.replace(/^(hey|du|ihr|okay|ok|also|so|und|jetzt)\s+/, '').replace(/\s+(bitte|mal|doch|jetzt|bitte mal)$/, '').replace(/^(bitte|mal|kannst du|könnt ihr|kannst du mal)\s+/, '');
  if (!x || x.split(' ').length > 6) return null;
  if (/^((eine |mach (mal )?|kurze |kleine )?pause( machen)?|pausier\w*|halt mal an|anhalten)$/.test(x)) return { k: 'pause' };
  if (/^(weiter|mach weiter|macht weiter|weitermachen|geht weiter|es geht weiter|weiter gehts|weiter geht's|und weiter|fortsetzen)$/.test(x)) return { k: 'weiter' };
  if (/^((ich will |gib mir |ich möchte )?mehr davon|davon mehr|genau so weiter|genauso weiter|bleib (genau )?(so|dabei)|mach (genau )?so weiter|weiter so|nicht ändern)$/.test(x)) return { k: 'mehr' };
  if (/^(wer ist (noch |alles )?(da|hier|bei mir)|wer ist noch dabei|wo seid ihr( alle)?|wo bist du|wer spricht (da|hier|gerade))$/.test(x)) return { k: 'werda' };
  if (/^((sprich|sprecht|rede|redet) (etwas |ein bisschen |viel )?lauter|lauter( bitte)?|etwas lauter|(stimme|stimmen|ton) lauter|ich höre (dich|euch) (kaum|schlecht|nicht))$/.test(x)) return { k: 'lauter' };
  if (/^((sprich|sprecht|rede|redet) (etwas |ein bisschen |viel )?leiser|leiser( bitte)?|etwas leiser|(stimme|stimmen|ton) leiser|zu laut)$/.test(x)) return { k: 'leiser' };
  if (/^((sprich|sprecht|rede|redet) (etwas |ein bisschen |viel )?langsamer|langsamer (sprechen|reden)|nicht so schnell (sprechen|reden))$/.test(x)) return { k: 'langsamer' };
  if (/^((sprich|sprecht|rede|redet) (etwas |ein bisschen |viel )?schneller|schneller (sprechen|reden))$/.test(x)) return { k: 'schneller' };
  if (/^((sprich|sprecht|rede|redet) (ganz )?normal|normale (stimme|lautstärke|geschwindigkeit))$/.test(x)) return { k: 'normal' };
  if (/^(nochmal|noch mal|noch einmal|wiederhol(e)? (das|es)( nochmal)?|was hast du gesagt|was hat sie gesagt|wie bitte|wie|sag das nochmal)$/.test(x)) return { k: 'nochmal' };
  if (/^(hilfe|was kann ich sagen|welche befehle( gibt es)?|sprachbefehle)$/.test(x)) return { k: 'hilfe' };
  return null;
}
function hfDir(P) {
  const a = ((P.az % 360) + 540) % 360 - 180, side = a < -20 ? 'links' : a > 20 ? 'rechts' : '';
  const aa = Math.abs(a);
  let w = aa > 120 ? (side ? side + ' hinter dir' : 'hinter dir') : aa <= 20 ? 'vor dir' : aa < 50 ? 'vorne ' + side : side + ' neben dir';
  if (P.el > 30) w = 'über dir'; else if (P.el < -30) w = 'unter dir';
  if (P.d < 0.6) w += ', ganz nah'; else if (P.d > 1.5) w += ', etwas weiter weg';
  return w;
}
async function rollCall() {
  const cast = aiCharacters().filter(c => !c.isNarrator);
  if (!cast.length) { showToast('Gerade ist niemand da.'); return; }
  const parts = cast.map(c => { let P = { az: 0, el: 0, d: 1.1 }; try { P = posFor(c.name, 'normal'); } catch (e) { quietErr(e); } return { c, w: hfDir(P) }; });
  const line = parts.map(p => `${String(p.c.name).split(' ')[0]} (${p.w})`).join(' · ');
  showToast('👥 ' + line);
  logEvent('msg', { role: 'system', text: 'Wer ist da (per Stimme): ' + line });
  // Jede gibt kurz einen Laut von ihrem Platz aus - so hörst du, wo sie ist
  if (isMuted || (localStorage.getItem('companion_ttsSource') || 'browser') !== 'elevenlabs') return;
  for (const p of parts) {
    const fv = fillerVoice(p.c.name); if (!fv) continue;
    const list = FILLER_SETS.talk0.slice().sort(() => Math.random() - 0.5);
    let url = null;
    for (const t of list) { url = await fillerUrl(fv.voiceId, fv.modelId, t, false).catch(() => null); if (url) break; }
    if (!url) url = await fillerUrl(fv.voiceId, fv.modelId, list[0], true).catch(() => null);
    if (!url) continue;
    const a = new Audio(url); a.volume = 0.9;
    routeAudio(a, 'filler', p.c.name, ''); trackSpeaking(a);
    await new Promise(res => { a.onended = a.onerror = res; setTimeout(res, 3000); a.play().catch(res); });
    await new Promise(r => setTimeout(r, 250));
  }
}
async function replayLast() {
  const ps = (window.__lastSpokenPieces || []).filter(p => p && !p.silent && p.text);
  if (!ps.length) { showToast('Es gibt noch nichts zum Wiederholen.'); return; }
  // Die letzte Zeile einer Figur (der Erzähler nur, wenn sonst nichts da ist) - bei sehr kurzer auch die davor
  let k = ps.length - 1; while (k > 0 && ps[k].role === 'narrator') k--;
  const pick = [ps[k]]; if (stripAudioTags(ps[k].text).length < 40 && k > 0) pick.unshift(ps[k - 1]);
  logEvent('msg', { role: 'system', text: 'Wiederholt (per Stimme): ' + pick.map(p => p.text).join(' / ') });
  interruptPlayback();
  const gen = playbackGeneration;
  for (let i = 0; i < pick.length; i++) { const p = pick[i]; if (playbackGeneration !== gen) break; try { await prepareSpeech(p.text, p.role, false, { whisper: !!p.whisper }).play(undefined, handoverPlan(p, pick[i + 1])); } catch (e) { quietErr(e); } }
}
const HANDSFREE_HELP = '🎙 Sag einfach: „Pause" · „weiter" · „mehr davon" · „wer ist noch da?" · „lauter"/„leiser" · „sprich langsamer/schneller" · „sprich normal" · „nochmal" · dazu fürs Gerät „langsamer", „schneller", „härter", „stopp"; „Licht aus/an"; „Für Claude speichern" (danach kurz sagen, warum - geht nur ins Protokoll).';
// ---------- 4.86: „Für Claude speichern“ ----------
// Nur dieser Satz (gesprochen oder getippt) setzt eine Markierung ins Protokoll - mit Uhrzeit und dem,
// was gerade lief. Was danach innerhalb von 25 s kommt, ist der Grund und geht NICHT an die Figuren.
// Gleich angehängt geht auch: „Für Claude speichern, das war zu schnell“.
// Die Spracherkennung schreibt „Claude“ oft anders - die üblichen Varianten zählen mit.
const CLAUDE_NOTE_RE = /^[\s"„'(]*(?:hey |okay |ok |bitte )?f(?:ü|ue|u)r (?:claude|claud|clod|klod|cloud|klaut|klohd)s? (?:speichern|abspeichern|merken|notieren)\b[\s,.:;!?-]*(.*)$/i;
const CLAUDE_NOTE_KEY = 'companion_claudeNotes';
const claudeNote = { waitUntil: 0, cur: null };
function claudeNotes() { try { const a = JSON.parse(localStorage.getItem(CLAUDE_NOTE_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function claudeNoteContext() {
  const bits = [];
  try { bits.push('Modus ' + currentMode); } catch (e) { quietErr(e); }
  try { const st = device1 && device1.getState ? device1.getState() : null; if (st) bits.push(st.texture === 'stop' || !st.bpm ? 'Gerät steht' : `Gerät ${st.low}-${st.high} @ ${st.bpm}/min (${st.texture})`); } catch (e) { quietErr(e); }
  try { if (typeof hsp !== 'undefined' && hsp.active) bits.push('Hörspiel läuft'); } catch (e) { quietErr(e); }
  try { if (typeof autoPlaying !== 'undefined' && autoPlaying) bits.push('Figuren erzählen weiter'); } catch (e) { quietErr(e); }
  return bits.join(', ');
}
function claudeNoteSave() {
  const n = claudeNote.cur; if (!n) return;
  const all = claudeNotes().filter(x => x.id !== n.id); all.push(n); safeSet(CLAUDE_NOTE_KEY, JSON.stringify(all.slice(-60)));
}
function claudeNoteMark(how) {
  const priv = typeof cpPrivate === 'function' && cpPrivate();
  claudeNote.cur = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: Date.now(), t: (typeof sessionStart !== 'undefined' ? Date.now() - sessionStart : 0), how, ctx: claudeNoteContext(), why: '', priv: !!priv, ver: APP_VERSION };
  claudeNoteSave();
  const nr = claudeNotes().length;
  try { logEvent('why', { text: `📌 FÜR CLAUDE GESPEICHERT (Nr. ${nr}, ${how}) - ${claudeNote.cur.ctx}` }); } catch (e) { quietErr(e); }
  claudeNote.waitUntil = Date.now() + 25000;
  try { showToast('📌 Für Claude gespeichert - sag jetzt kurz, warum (oder einfach nichts)'); } catch (e) { quietErr(e); }
  try { navigator.vibrate && navigator.vibrate(40); } catch (e) { quietErr(e); }
}
function claudeNoteReason(text) {
  claudeNote.waitUntil = 0;
  const n = claudeNote.cur; if (!n) return;
  const priv = n.priv || (typeof cpPrivate === 'function' && cpPrivate());
  n.why = priv ? '(private Runde - Grund nicht gespeichert)' : String(text).trim().slice(0, 400);
  claudeNoteSave();
  try { logEvent('why', { text: `📌 Grund: ${n.why}` }); } catch (e) { quietErr(e); }
  try { showToast('📌 Grund gespeichert'); } catch (e) { quietErr(e); }
}
// true = der Text war für Claude und geht nicht an die Figuren
function claudeNoteTake(text, how) {
  const t = String(text || '').trim(); if (!t) return false;
  const m = t.match(CLAUDE_NOTE_RE);
  if (m) {
    claudeNoteMark(how || 'Sprache');
    const rest = (m[1] || '').trim();
    if (rest.split(/\s+/).filter(Boolean).length >= 2) claudeNoteReason(rest);
    return true;
  }
  if (claudeNote.waitUntil > Date.now()) { claudeNoteReason(t); return true; }
  return false;
}
// 5.43: Fragt sie gerade „Soll ich leiser sein?" oder „Nochmal?", dann ist das nackte „leiser" bzw. „nochmal" deine Antwort an sie
// und kein Befehl an die App. Mit Zusatz („sprich leiser", „Stimme lauter") bleibt es immer ein Befehl.
function answersHerQuestion(text, k) {
  const WORT = { lauter: /laut/, leiser: /leis/, nochmal: /noch ?(ein)?mal|wiederhol/ }[k];
  if (!WORT) return false;
  const x = String(text || '').toLowerCase().replace(/[^\p{L}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (x.split(' ').length > 3 || /stimme|ton|sprich|sprecht|rede|gesagt|wie/.test(x)) return false;
  const last = [...history].reverse().find(m => m.role === 'assistant' && typeof m.content === 'string');
  if (!last) return false;
  const q = stripAudioTags(last.content.replace(/<<[^>]*>>/g, '')).trim().slice(-260).match(/[^.!?…]*\?/g);
  return !!q && WORT.test(q[q.length - 1].toLowerCase());
}
async function handsFree(text) {
  const cmd = handsFreeCommand(text); if (!cmd || answersHerQuestion(text, cmd.k)) return false;
  const say = (t) => { try { showToast(t); } catch (e) { quietErr(e); } logEvent('msg', { role: 'system', text: 'Sprachbefehl: ' + t }); };
  const reopen = () => { if (callActive) { clearTimeout(restartTimer); restartTimer = setTimeout(startListening, headphoneMode() ? 120 : 400); } };
  if (voiceDuck.on && cmd.k !== 'pause' && cmd.k !== 'nochmal') voiceDuck(false);
  switch (cmd.k) {
    case 'pause':
      handsFreeState.autoWas = handsFreeState.paused ? handsFreeState.autoWas : autoPlaying;
      handsFreeState.paused = true;
      interruptPlayback();
      if (autoPlaying) { autoPlaying = false; setAutoStatus(false); }
      try { applyQuickTempo('stop'); } catch (e) { quietErr(e); }
      try { breathStop(300); } catch (e) { quietErr(e); }
      say('⏸ Pause - Stimmen und Gerät halten an. Sag „weiter", wenn es weitergehen soll.');
      reopen(); return true;
    case 'weiter':
      if (!handsFreeState.paused) return false;   // ohne Pause ist „weiter" ein ganz normaler Satz an die Figuren
      handsFreeState.paused = false;
      if (handsFreeState.autoWas && !autoPlaying) { autoPlaying = true; setAutoStatus(true); }
      say('▶ Weiter');
      return false;                                // geht als „weiter" an die Figuren - sie machen dort weiter, wo sie waren
    case 'mehr': {
      try {
        const st = device1 && device1.getState ? device1.getState() : null;
        if (st && st.bpm > 0 && st.texture !== 'stop') { tempoFloorSet(st.bpm, Math.abs((st.high || 0) - (st.low || 0))); say(`➕ Mehr davon - das Gerät bleibt mindestens 90 s bei ${st.bpm}/min.`); }
        else say('➕ Mehr davon');
      } catch (e) { quietErr(e); }
      try { lmCapture('fire', 'voice'); } catch (e) { quietErr(e); }
      return false;                                // die Figuren hören es auch und bleiben dabei
    }
    case 'werda': await rollCall(); reopen(); return true;
    case 'lauter': case 'leiser': {
      const v = Math.max(0.4, Math.min(1.6, +(voiceGain() * (cmd.k === 'lauter' ? 1.25 : 0.8)).toFixed(2)));
      safeSet('companion_voiceGain', String(v)); applyVoiceGain();
      say(`${cmd.k === 'lauter' ? '🔊 Stimmen lauter' : '🔉 Stimmen leiser'} (${Math.round(v * 100)} %)`);
      reopen(); return true;
    }
    case 'langsamer': case 'schneller': {
      const r = Math.max(0.8, Math.min(1.25, +(voiceRate() + (cmd.k === 'schneller' ? 0.08 : -0.08)).toFixed(2)));
      safeSet('companion_voiceRate', String(r));
      try { if (currentElevenAudio) currentElevenAudio.playbackRate = r; } catch (e) { quietErr(e); }
      say(`${cmd.k === 'schneller' ? '⏩ Sie sprechen schneller' : '⏪ Sie sprechen langsamer'} (${Math.round(r * 100)} %)`);
      reopen(); return true;
    }
    case 'normal':
      localStorage.removeItem('companion_voiceGain'); localStorage.removeItem('companion_voiceRate'); applyVoiceGain();
      try { if (currentElevenAudio) currentElevenAudio.playbackRate = 1; } catch (e) { quietErr(e); }
      say('Stimmen wieder normal (Lautstärke und Tempo).'); reopen(); return true;
    case 'nochmal': await replayLast(); reopen(); return true;
    case 'hilfe': say(HANDSFREE_HELP); reopen(); return true;
  }
  return false;
}
// 4.29: Kurze Zwischenrufe („geil", „ja", „oh ja", „wow, krass") - die Figur spricht ihren Abschnitt zu Ende und geht
// erst danach darauf ein. Fragen, Befehle, Namen, Tempo-Wünsche und „ich komme" zählen nie dazu.
const ASIDE_WORD = /^(geil\w*|ja+|jo|jep|jaha|oh+|ah+|aah\w*|wow|krass|hammer|mega|super|gut|sehr|schön|genau|stimmt|okay|ok|mhm+|lecker|heiß|sexy|nice|cool|boah?|wahnsinn|toll|richtig|perfekt|herrlich|wunderbar|hübsch|süß|haha+|hihi+|uh+|uff|oha|ui+|yes|yeah|fuck|shit|damn|verdammt|voll|echt|total|so|das|ist|bist|du|ihr|seid|mein|gott|aber|auch|schon|ganz|einfach|wirklich|danke|stark|heftig|unglaublich|traumhaft|scharf|lecker)$/i;
function shortAside(text) {
  const t = String(text || '').trim(); if (!t || /\?/.test(t)) return false;
  const words = t.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w && !FILLER_WORD.test(w));
  if (!words.length || words.length > 3 || !words.every(w => ASIDE_WORD.test(w))) return false;
  if (hardBargeWords(t) || CAME_RE.test(t)) return false;
  try { if (curtainCommand(t)) return false; } catch (e) { quietErr(e); }
  try { if (quickTempoWish(t)) return false; } catch (e) { quietErr(e); }
  try { if (duelOffer.state === 'offered' || (game.running && game.phase === 'vote')) return false; } catch (e) { quietErr(e); }
  return true;
}
// 4.29: Übergabe an die neue Antwort - fehlen dem laufenden Satz höchstens noch ein paar Sekunden, spricht sie ihn aus;
// sonst wird sie kurz ausgeblendet statt mitten im Wort abgeschnitten.
async function softHandover(maxWaitMs) {
  const a = typeof currentElevenAudio !== 'undefined' ? currentElevenAudio : null;
  if (!a || a.paused || a.ended) return 'still';
  let rest = NaN;
  try { const d = a.duration; if (isFinite(d) && d > 0) rest = (d - a.currentTime) * 1000 / (a.playbackRate || 1); } catch (e) { quietErr(e); }
  if (rest > 0 && rest <= (maxWaitMs || 3500)) {
    await new Promise(r => { const t = setTimeout(r, rest + 150); const done = () => { clearTimeout(t); r(); }; a.addEventListener('ended', done, { once: true }); a.addEventListener('pause', done, { once: true }); });
    return 'satzende';
  }
  try {
    if (a.__gains) { const ctx = ensureAudioCtx(); a.__gains.forEach(([node]) => { try { node.gain.setTargetAtTime(0, ctx.currentTime, 0.1); } catch (e) { quietErr(e); } }); }
    else { const v0 = a.volume; for (let i = 1; i <= 6; i++) setTimeout(() => { try { a.volume = Math.max(0, v0 * (1 - i / 6)); } catch (e) { quietErr(e); } }, i * 60); }
  } catch (e) { quietErr(e); }
  await new Promise(r => setTimeout(r, 400));
  return 'ausgeblendet';
}
// 4.60: „Warte" / „Moment" - sie hält sofort an und zeigt mit einem kurzen „Hm?" von ihrem Platz aus, dass sie zuhört.
// Nur schon gespeicherte Laute (spielt sofort); fehlt er noch, wird er fürs nächste Mal geholt. Bei „Stopp"/„Pause" bleibt es still.
const BARGE_SET = ['[softly, attentive] Hm?', '[curious, quiet] Hm?…', '[stops, softly] Mhm?'];
const bargeAck = { at: 0 };
async function bargeAcknowledge(t) {
  try {
    if (!/(^|[^\p{L}])(warte|wart mal|moment)($|[^\p{L}])/iu.test(String(t || ''))) return;
    if (Date.now() - bargeAck.at < 4000 || isMuted || !fillersEnabled()) return;
    if ((localStorage.getItem('companion_ttsSource') || 'browser') !== 'elevenlabs') return;
    const who = window.__lastVoiceRole; const fv = who && who !== 'narrator' ? fillerVoice(who) : null; if (!fv) return;
    bargeAck.at = Date.now();
    const list = BARGE_SET.slice().sort(() => Math.random() - 0.5);
    let url = null;
    for (const x of list) { url = await fillerUrl(fv.voiceId, fv.modelId, x, false).catch(() => null); if (url) break; }
    if (!url) { fillerUrl(fv.voiceId, fv.modelId, list[0], true).catch(quietErr); return; }
    const a = new Audio(url); a.volume = 0.8;
    routeAudio(a, 'filler', who, '');
    a.play().catch(quietErr);
    logEvent('msg', { role: 'system', text: `${String(who).split(' ')[0]} hält an und hört zu („Hm?").` });
  } catch (e) { quietErr(e); }
}
function hardBargeWords(t) { const s = String(t || ''); return /(^|[^\p{L}])(stopp?|(?<!\bich )warte|wart mal|halt (?:mal )?(?:an|ein|still)|(?<!\b(?:im|jeden|diesem|diesen|den|der|dem|schöner|schönen|letzten) )moment|hör auf|aufhören|pause)($|[^\p{L}])/iu.test(s) || /^\W*halt\W*(halt\W*)?$/i.test(s) || /^\W*halt[,!.]/i.test(s) || /^\W*nein\W*(nein\W*)?$/i.test(s.trim()); }   // 5.05: ein knappes Nein hält auch an
// 5.05: Zustimmungslaute während sie spricht (mhm, ja, genau) heißen: mach weiter - kein neuer Gesprächszug
// (Forschungsbericht: 89 % der rohen Unterbrechungen waren solche Laute oder Geräusche)
const BACKCHANNEL_RE = /^(ja+|jo|jep|mhm+|mh+|m+h*m+|hm+|okay|ok|genau|richtig|stimmt|klar|gut|schön|aha|ah+|oh+|oh ja|ja genau|ja ja|mmh+|super|weiter|mach weiter)$/i;
function isBackchannel(t) { const s = String(t || '').toLowerCase().replace(/[^\p{L}\s]/gu, ' ').replace(/\s+/g, ' ').trim(); if (!s || s.split(' ').length > 3) return false; return BACKCHANNEL_RE.test(s) || s.split(' ').every(w => BACKCHANNEL_RE.test(w)); }
// 5.05: Wurde sie unterbrochen, steht im Verlauf nur, was du wirklich gehört hast - nicht der ungesprochene Rest
function trimUnheardReply() {
  try {
    const all = window.__lastReplyPieces, heard = window.__lastSpokenPieces;
    if (!all || !heard || heard.length >= all.length) return;
    const lastIdx = history.length - 1; const last = history[lastIdx];
    if (!last || last.role !== 'assistant' || typeof last.content !== 'string') return;
    const lines = heard.map(p => p.role && p.role !== 'narrator' ? `${p.role}: ${stripAudioTags(p.text)}` : stripAudioTags(p.text));
    history[lastIdx] = Object.assign({}, last, { content: lines.join('\n') + '\n(Hier unterbrochen - den Rest hat Til nicht gehört.)' });
    window.__lastReplyPieces = null;
    whyLog(`Dazwischenreden: Im Verlauf steht nur das Gehörte (${heard.length} von ${all.length} Abschnitten)`);
  } catch (e) { quietErr(e); }
}
// Leiser (on) bzw. wieder normal (off): die gerade laufende Stimme
function voiceDuck(on) {
  const a = typeof currentElevenAudio !== 'undefined' ? currentElevenAudio : null; if (!a) return;
  const f = on ? 0.3 : 1;   // 4.90: deutlich leiser und schneller (4.36: 0.55 in 0,12 s - wirkte zu zögerlich)
  if (a.__gains) { const ctx = ensureAudioCtx(); a.__gains.forEach(([node, base]) => { try { node.gain.setTargetAtTime(base * f, ctx.currentTime, on ? 0.04 : 0.12); } catch (e) { quietErr(e); } }); }
  else { try { a.volume = f; } catch (e) { quietErr(e); } }
  a.__ducked = !!on;
  voiceDuck.on = !!on;
}
// 4.90: War sie wegen eines Zwischenstands leiser und es kam doch nichts Sinnvolles (Füllwort, Echo, Geräusch): gleich wieder laut
function bargeUnduck() {
  try { if (voiceDuck.on && !speechBuffer.length && (window.__softBargeTurnAt || 0) < interimBargeAt) { voiceDuck(false); whyLog('Dazwischenreden: nur Füllwort/Geräusch - sie wird wieder lauter und redet weiter'); } } catch (e) { quietErr(e); }
}
function collectSpoken(text, conf) {
  try { if (inSession()) warmConnections(); } catch (e) { quietErr(e); }
  if (!speechBuffer.length) collectSpoken.firstAt = mic.speechAt && Date.now() - mic.speechAt < 20000 ? mic.speechAt : Date.now();
  if (looksLikeEcho(text)) { mic.ignored.echo++; logEvent('msg', { role: 'system', text: `Erkannt, aber ignoriert (ihre eigene Stimme - ${lastEchoWhy}): ` + text }); bargeUnduck(); return; }
  if (!hasRealWord(text)) {
    mic.ignored.filler++; bargeUnduck();
    logEvent('msg', { role: 'system', text: 'Erkannt, aber ignoriert (nur Füllwort): ' + text });
    return;
  }
  mic.errRun = 0;
  // 3.87: Während sie spricht, zählen unsichere Erkennungen nicht - das sind meist Geräusche oder ihr eigenes Echo.
  // (Manche Handys liefern gar keinen Sicherheitswert, dann 0 - das wird nicht als unsicher gewertet.)
  if (conf > 0 && conf < 0.55 && callVoiceBusy() && !/\b(stopp?|warte|halt|moment)\b/i.test(text)) {
    mic.ignored.unsure++; bargeUnduck();
    logEvent('msg', { role: 'system', text: `Erkannt, aber ignoriert (unsicher ${Math.round(conf * 100)} %, während sie sprach): ` + text });
    return;
  }
  const norm = t => t.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').trim();
  const last = speechBuffer[speechBuffer.length - 1];
  if (last && norm(text).startsWith(norm(last))) speechBuffer[speechBuffer.length - 1] = text; // längere Fassung desselben
  else if (last && norm(last).startsWith(norm(text))) { /* kürzere Wiederholung - verwerfen */ }
  else speechBuffer.push(text);
  collectSpoken.lastAt = Date.now();
  logEvent('msg', { role: 'system', text: 'Erkannt (Teil' + (conf > 0 ? ', sicher ' + Math.round(conf * 100) + ' %' : '') + '): ' + text });
  // Mit Kopfhörern darf ich dazwischenreden - aber erst ab zwei echten Wörtern oder einem klaren „stopp/warte"; ein einzelnes
  // aufgeschnapptes Wort (Atmen, „ja", Geräusch) schnitt ihr sonst ständig das Wort ab.
  // 4.29: Ab drei Wörtern wurde sie hier sofort abgeschnitten - dadurch entstand die lange Pause bis zur neuen Antwort.
  // Jetzt nur noch bei „stopp/warte/halt/moment"; sonst redet sie weiter, bis die neue Antwort steht (weiche Übergabe).
  if (callVoiceBusy() && bargeAllowed() && hardBargeWords(text)) { interruptPlayback(); bargeAcknowledge(text); }
  else if (callVoiceBusy() && !bargeAllowed()) { speechBuffer = []; mic.ignored.whileSpeaking++; logEvent('msg', { role: 'system', text: 'Erkannt, während sie sprach - ignoriert (abwechselnd sprechen): ' + text }); return; }
  clearTimeout(speechTimer);
  // 4.36: Endet das Erkannte mit einem Satzzeichen (die Erkennung hält den Satz für fertig), kürzer warten;
  // bei „…" oder ohne Satzende die volle Sprechpause - sonst würde ein Satz mittendrin abgeschickt.
  const done = /[.!?]["“”»«)]*\s*$/.test(text) && !/(\.\.\.|…)\s*$/.test(text);
  // 4.60: Sprichst du, während sie redet, wartet die App kürzer auf dein Satzende - die Antwort kommt schneller
  const busyCut = callVoiceBusy() && bargeAllowed() ? 500 : 0;   // 4.90: 500 statt 300 ms
  // 5.04: Mit Scribe ist schon Stille gewesen, wenn ein fertiges Stück kommt (Scribe schickt es erst nach der Pause).
  // Vorher wartete die App danach noch einmal die volle Sprechpause - zusammen rund 2 s. Jetzt nur noch kurz:
  // fertiger Satz 300 ms, sonst die Hälfte der Sprechpause (falls du gleich weitersprichst).
  const sc = speechMicMode() === 'scribe';
  // 5.07: fertiger Satz geht praktisch sofort los (120 ms). Sprichst du doch weiter, während die Antwort entsteht,
  // wird sie nicht verworfen - dein Nachsatz kommt direkt danach dran (siehe handleSpokenTurn.pending). Kostet kein Extra-Guthaben.
  const wait = sc ? (done ? 120 : Math.max(500, Math.round(speechGapMs() / 2))) : Math.max(600, (done ? speechGapMs() - 500 : speechGapMs()) - busyCut);
  speechTimer = setTimeout(flushSpoken, wait);
}
function flushSpoken() {
  speechTimer = null;
  const full = speechBuffer.join(' ').replace(/\s+/g, ' ').trim();
  speechBuffer = [];
  try { noteUserSpeech(full, (collectSpoken.lastAt || Date.now()) - (collectSpoken.firstAt || Date.now())); } catch (e) { quietErr(e); }
  lat.voiceAt = Date.now(); lat.voiceWait = Date.now() - (collectSpoken.lastAt || Date.now());   // 4.70
  if (full && callActive) handleSpokenTurn(full);
}

async function handleSpokenTurn(text) {
  if (!bargeAllowed() && callVoiceBusy()) { logEvent('msg', { role: 'system', text: 'Nicht geschickt, sie spricht noch (abwechselnd sprechen): ' + text }); return; }
  // 4.62: Freihändig - kurze Sprachbefehle wirken sofort und gehen (meist) nicht an die KI
  try { if (claudeNoteTake(text, 'Sprache')) return; } catch (e) { quietErr(e); }
  try { if (await handsFree(text)) return; } catch (e) { try { logEvent('msg', { role: 'system', text: 'Sprachbefehl-Fehler: ' + e.message }); } catch (e2) { quietErr(e2); } }
  // 4.02: Mit Kopfhörern läuft ihre Stimme (leiser) weiter, bis deine Antwort fertig ist - askEnsemble schneidet dann ab.
  // Gilt auch, wenn sie gerade im Selbstlauf spricht (dann ist callBusy noch false).
  // 4.29: Kurzer Zwischenruf, während sie spricht: nicht leiser, nicht abbrechen. Er wird hinten angestellt -
  // sie spricht ihre Antwort zu Ende und geht danach kurz darauf ein (im Selbstlauf statt der vorbereiteten Fortsetzung).
  if (headphoneMode() && bargeAllowed() && callVoiceBusy() && shortAside(text)) {
    logEvent('msg', { role: 'system', text: 'Kurzer Zwischenruf - sie wird wieder lauter, spricht zu Ende und geht danach darauf ein: ' + text });
    if (voiceDuck.on) voiceDuck(false);
    addUserMsg(text);
    try { await askActive(text, { aside: true }); } catch (e) { quietErr(e); }
    return;
  }
  // 4.36: Ist die Antwort auf deinen letzten Satz noch unterwegs (noch nicht zu hören) und du sagst kurz etwas nach
  // („mach weiter", „schneller", „komm schon"), wird sie NICHT mehr verworfen und neu geschrieben - das kostete jedes
  // Mal 5-10 s (im Protokoll bis 27 s). Sie kommt wie geplant, dein Nachsatz wird direkt danach aufgegriffen.
  {
    const pend = handleSpokenTurn.pending;
    const words = String(text).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w && !FILLER_WORD.test(w));
    if (pend && Date.now() - pend.at < 20000 && (window.__replyVoiceAt || 0) < pend.at && words.length <= 4 && !hardBargeWords(text) && !CAME_RE.test(text) && !/\?/.test(text)) {
      logEvent('msg', { role: 'system', text: 'Antwort auf dich ist schon unterwegs - wird nicht neu geschrieben, dein Nachsatz kommt direkt danach dran: ' + text });
      addUserMsg(text);
      try { await askActive(text, { aside: true }); } catch (e) { quietErr(e); }
      return;
    }
  }
  if (callVoiceBusy() && bargeAllowed() && isBackchannel(text)) {
    logEvent('msg', { role: 'system', text: 'Zustimmung, während sie spricht - sie redet einfach weiter: ' + text });
    try { if (voiceDuck.on) voiceDuck(false); } catch (e) { quietErr(e); }
    return;
  }
  const softBarge = headphoneMode() && bargeAllowed() && !hardBargeWords(text) && callVoiceBusy();
  if ((callBusy && headphoneMode()) || softBarge || callVoiceBusy()) trimUnheardReply();
  const bargeIn = (callBusy && headphoneMode()) || softBarge;
  if (softBarge) { window.__softBargeTurnAt = Date.now(); if (!voiceDuck.on) voiceDuck(true); }
  else if (callBusy) interruptPlayback(); // spoken over a running reply
  callBusy = true;
  if (!headphoneMode()) stopListening();
  // 4.13: Vorhang per Stimme - „Licht aus" / „Augen zu" / „Vorhang zu" bzw. „Licht an" / „Vorhang auf"
  {
    const v = curtainCommand(text);
    if (v) {
      if (v === 'zu') openPad(); else closePad();
      logEvent('msg', { role: 'system', text: `Vorhang ${v === 'zu' ? 'zu' : 'auf'} (per Stimme): ${text}` });
      callBusy = false;
      if (callActive) { clearTimeout(restartTimer); restartTimer = setTimeout(startListening, headphoneMode() ? 120 : 400); }
      if (softBarge) voiceDuck(false);
      return;
    }
  }
  addUserMsg(text);
  const myPend = handleSpokenTurn.pending = { at: Date.now() };
  try {
    await askActive(text, bargeIn ? { interrupt: softBarge ? 'soft' : true } : undefined);
  } finally {
    if (handleSpokenTurn.pending === myPend) handleSpokenTurn.pending = null;
    callBusy = false;
    // A short gap before reopening the microphone: without it the tail of the
    // last spoken word is still in the air and gets picked up.
    if (callActive) {
      clearTimeout(restartTimer);
      restartTimer = setTimeout(startListening, headphoneMode() ? 120 : 400);
    }
  }
}

els.talkBtn.onclick = () => {
  if (!recognizer) { addMsg('system', 'Dieser Browser unterstützt keine Spracherkennung.'); return; }
  if (callActive) {
    // 4.91: Ein zweiter Tipp direkt nach dem Start (Doppeltipp, oder weil Scribe noch 1-2 s verbindet) legt nicht mehr auf
    if (Date.now() - (window.__callTapAt || 0) < 2500) { addMsg('system', '🎙 Das Mikrofon verbindet noch (1-2 s) - sprich einfach los. Zum Auflegen gleich noch einmal tippen.'); return; }
    endCall('Anruf beendet.');
    return;
  }
  window.__callTapAt = Date.now();
  autoPlaying = false; setAutoStatus(false); window.__softStopAt = Date.now(); // a call always interrupts auto-continue
  if (speechMicMode() === 'scribe') {
    if (!apiKeyFor('companion_elevenKey')) { addMsg('system', 'Für die eigene Spracherkennung fehlt der ElevenLabs-Schlüssel - oben bei 🎧 auf „Android/Google" stellen oder den Schlüssel eintragen.'); return; }
    addMsg('system', 'Spracherkennung: ElevenLabs Scribe - die App nimmt selbst auf, das Mikrofon bleibt offen.');
    beginCall();
    return;
  }
  // Erst klären, ob die Erkennung auf dem Gerät laufen kann. Darf sie nur
  // lokal und kann es nicht, beginnt der Anruf gar nicht erst.
  prepareSpeechMode().then(ok => {
    addMsg('system', speechModeNote());
    logEvent('msg', { role: 'system', text: 'Spracherkennung-Modus: ' + localSpeechState + (localSpeechReason ? ' - ' + localSpeechReason : '') + ` (${navigator.userAgent})` });
    if (!ok) return;
    beginCall();
  });
};

function beginCall() {
  callActive = true;
  try { if (!sp.at || Date.now() - sp.at > 600000) spRefresh().catch(quietErr); } catch (e) { quietErr(e); }
  callBusy = false;
  setCallButton();
  addMsg('system', headphoneMode()
    ? 'Anruf läuft - du kannst jederzeit dazwischenreden.'
    : 'Anruf läuft - sprich einfach los. Nach jeder Antwort hört das Mikrofon von selbst wieder zu.');
  Object.assign(mic, { starts: 0, ends: 0, results: 0, noiseOnly: 0, errRun: 0, errors: {}, watchdog: 0, gateCloses: 0, pausedHidden: false, lastEvtAt: Date.now(), ignored: { echo: 0, filler: 0, unsure: 0, whileSpeaking: 0 } });
  clearInterval(mic.tick); mic.tick = setInterval(micTick, 1000);
  Promise.all([detectHeadset(), micDevices()]).then(() => {
    if (micSense.ctx && btMicPresent()) { stopMicSense(); micSense.blockedBt = true; micLog('Körpergeräusche pausiert - Bluetooth-Kopfhörer im Anruf, zwei Mikrofone gleichzeitig stören die Spracherkennung'); }
    micLog('Anruf beginnt - ' + micStateLine());
  }).catch(quietErr);
  startMicSense();
  mic.trackFailed = false; mic.trackTries = 0;
  startListening();
};
// 3.90: Kopfhörer-Einstellungen während des Anrufs ändern - Mikrofon sofort neu aufsetzen
function applyMicSettingsNow(why) {
  micLog('Einstellung geändert (' + why + ') - ' + micStateLine());
  if (!callActive) return;
  scribeStop();
  mic.trackFailed = false; mic.trackTries = 0;
  releaseMicTrack();
  try { recognizer.abort(); } catch (e) { quietErr(e); }
  clearTimeout(restartTimer); restartTimer = setTimeout(startListening, 400);
}

setCallButton();

// ---------- Text input (typed messages) ----------
function sendTypedMessage() {
  const text = els.textInput.value.trim();
  if (!text) return;
  try { if (claudeNoteTake(text, 'getippt')) { els.textInput.value = ''; return; } } catch (e) { quietErr(e); }
  // Im Geschichtenmodus gibt es kein Gespräch - eine Nachricht hätte ein
  // Live-Gespräch gestartet und dabei die laufende Geschichte abgewürgt.
  if (typeof currentMode !== 'undefined' && currentMode === 'story') {
    els.textInput.value = '';
    setStoryStatus('Im Geschichtenmodus wird nicht geantwortet - zum Mitreden auf „Live" wechseln.');
    return;
  }
  autoPlaying = false; setAutoStatus(false); window.__softStopAt = Date.now(); // typing also interrupts auto-continue (im geführten Abend geht es nach der Antwort von selbst weiter)
  try { guided.userStopped = false; hsp.userStopped = false; } catch (e) { quietErr(e); }
  // Typing mid-call is fine, but the microphone has to be closed for it -
  // otherwise the reply to the typed message gets transcribed as input.
  const inCall = typeof callActive !== 'undefined' && callActive;
  if (inCall) { stopListening(); callBusy = true; }
  // 5.18: Getippt wirkt wie gesprochen: Läuft gerade eine Stimme oder eine Antwort, wird sie unterbrochen statt
  // abgewartet - so greift auch der schnelle Vorlauf (erster Satz spricht, während der Rest entsteht). Vorher stellte
  // sich die getippte Nachricht hinten an; hing die Wiedergabe, wartete sie bis zu 40 s (Protokoll 14.12., 12:03).
  let busyNow = false;
  try { busyNow = (typeof activeReplies !== 'undefined' && activeReplies > 0) || (typeof callVoiceBusy === 'function' && callVoiceBusy()); } catch (e) { quietErr(e); }
  if (busyNow) { try { trimUnheardReply(); } catch (e) { quietErr(e); } }
  addUserMsg(text);
  els.textInput.value = '';
  // Ohne catch verschwand eine Ablehnung hier spurlos - kein Text, kein Fehler,
  // nur Stille.
  askActive(text, busyNow ? { interrupt: true } : undefined).catch(err => {
    setThinking('');
    addMsg('system', 'Fehler beim Abrufen der Antwort: ' + (err && err.message ? err.message : err));
  }).finally(() => {
    // Erst nach der Antwort wieder zuhören - sonst hörte sich die App über
    // den Lautsprecher selbst zu.
    if (inCall && callActive) { callBusy = false; clearTimeout(restartTimer); restartTimer = setTimeout(startListening, 300); }
  });
}
els.sendTextBtn.onclick = () => { sendTypedMessage(); updateDockMain(); };
// Ein runder Knopf rechts: leer = Anruf, mit Text = Senden (wie bei Messengern)
function updateDockMain() {
  const typed = els.textInput.value.trim().length > 0;
  els.sendTextBtn.style.display = typed ? '' : 'none';
  els.talkBtn.style.display = typed && !(typeof callActive !== 'undefined' && callActive) ? 'none' : '';
}
els.textInput.addEventListener('input', updateDockMain);
els.moreBtn = document.getElementById('moreBtn');
els.moreSheet = document.getElementById('moreSheet');
els.moreBtn.onclick = (e) => { e.stopPropagation(); els.moreSheet.classList.toggle('open'); };
els.moreSheet.addEventListener('click', (e) => { if (e.target.tagName === 'BUTTON') setTimeout(() => els.moreSheet.classList.remove('open'), 150); });
document.addEventListener('click', (e) => { if (!els.moreSheet.contains(e.target) && e.target !== els.moreBtn) els.moreSheet.classList.remove('open'); });
// Höhe der Leiste für den Gerätebalken merken
try { new ResizeObserver(() => document.documentElement.style.setProperty('--dock-h', els.bottomBar.offsetHeight + 'px')).observe(els.bottomBar); } catch (e) { quietErr(e); }
els.arousalSlider.addEventListener('input', () => setArousal(parseInt(els.arousalSlider.value, 10), 'Regler', true));
els.arousalSlider.addEventListener('change', () => setArousal(parseInt(els.arousalSlider.value, 10), 'Regler'));
els.edgeBtn.onclick = () => {
  setArousal(Math.max(arousal, 90), 'Knopf');
  // In der Geschichte nur bremsen (Hinhalten wirkt am Gerät), keine Nachricht -
  // vorher flog man damit aus der Geschichte.
  if (currentMode === 'story') {
    setStoryStatus(edgeCapActive() ? 'Kurz davor - das Gerät wird für eine Weile gebremst.' : 'Kurz davor gemeldet.');
    return;
  }
  els.textInput.value = 'Ich bin kurz davor!';
  sendTypedMessage();
};
els.liveAmbience.checked = localStorage.getItem('companion_ambience') === 'true';
els.liveSfx.checked = sfxEnabled();
els.liveSpatial.checked = spatialEnabled();
els.liveMusic.checked = musicEnabled();
els.musicVol.value = localStorage.getItem('companion_musicVol') || '18';
els.liveMusic.onchange = () => {
  safeSet('companion_music', els.liveMusic.checked ? 'true' : 'false');
  music.blocked = false;
  if (!els.liveMusic.checked) setMusic(null);
};
els.musicVol.oninput = () => {
  safeSet('companion_musicVol', els.musicVol.value);
  const a = music.players[music.players.length - 1];
  if (a) { try { a.volume = musicTargetVolume(); } catch (e) { quietErr(e); } }
};
els.musicStyle.value = musicStyleSetting();
els.liveMusicFollow.checked = musicFollowsIntensity();
els.liveMusicFollow.onchange = () => safeSet('companion_musicFollow', els.liveMusicFollow.checked ? 'true' : 'false');
els.musicStyle.onchange = () => { safeSet('companion_musicStyle', els.musicStyle.value); if (music.mood) setMusic(music.mood, false); };
els.musicRedo.onclick = () => { music.blocked = false; if (music.mood) setMusic(music.mood, true); };
els.padImages.checked = localStorage.getItem('companion_padImages') === 'true';
els.padImages.onchange = () => safeSet('companion_padImages', els.padImages.checked ? 'true' : 'false');
els.padAutoImage.value = localStorage.getItem('companion_padAutoImage') || '0';
els.padAutoImage.onchange = () => {
  safeSet('companion_padAutoImage', els.padAutoImage.value);
  if (els.padAutoImage.value !== '0' && !els.padImages.checked) { els.padImages.checked = true; safeSet('companion_padImages', 'true'); }
};
els.liveSpatial.onchange = () => { safeSet('companion_spatial', els.liveSpatial.checked ? 'true' : 'false'); if (els.liveSpatial.checked) ensureAudioCtx(); };
els.liveSfx.onchange = () => { safeSet('companion_sfx', els.liveSfx.checked ? 'true' : 'false'); if (els.liveSfx.checked) amb.blocked = false; };
els.ambVol.value = localStorage.getItem('companion_ambVol') || '25';
els.liveAmbience.onchange = () => {
  safeSet('companion_ambience', els.liveAmbience.checked ? 'true' : 'false');
  amb.key = null;
  amb.blocked = false; // neuer Versuch, z. B. nach geänderter Berechtigung
  if (els.liveAmbience.checked) updateAmbience(); else setAmbience(null);
};
els.ambVol.oninput = () => {
  safeSet('companion_ambVol', els.ambVol.value);
  const a = amb.players[amb.players.length - 1];
  if (a) { try { a.volume = ambVolume(); } catch (e) { quietErr(e); } }
};
els.ambRedo.onclick = () => { amb.blocked = false; if (amb.key) setAmbience(amb.key, true); };
els.liveArousal.checked = arousalEnabled();
els.liveEdging.checked = localStorage.getItem('companion_edging') === 'true';
els.liveEdgeGoal.value = String(edgeGoal());
els.liveEdging.disabled = els.liveEdgeGoal.disabled = !els.liveArousal.checked;
els.liveArousal.onchange = () => {
  safeSet('companion_arousal', els.liveArousal.checked ? 'true' : 'false');
  els.liveEdging.disabled = els.liveEdgeGoal.disabled = !els.liveArousal.checked;
  updateArousalUI();
};
els.liveEdging.onchange = () => { safeSet('companion_edging', els.liveEdging.checked ? 'true' : 'false'); if (!els.liveEdging.checked) { safeSet('companion_herCall', 'false'); document.getElementById('liveHerCall').checked = false; } updateArousalUI(); };
{
  const hc = document.getElementById('liveHerCall');
  hc.checked = herCallEnabled();
  const hn = document.getElementById('liveHerCallHardNo');
  hn.checked = herCallHardNo();
  hn.onchange = () => safeSet('companion_herCallHardNo', hn.checked ? 'true' : 'false');
  hc.onchange = () => {
    safeSet('companion_herCall', hc.checked ? 'true' : 'false');
    if (hc.checked) {
      // Ohne Melden und Hinhalten gibt es nichts zu entscheiden
      safeSet('companion_arousal', 'true'); safeSet('companion_edging', 'true');
      els.liveArousal.checked = true; els.liveEdging.checked = true;
      els.liveEdging.disabled = els.liveEdgeGoal.disabled = false;
    }
    herCall.on = false;
    updateArousalUI();
  };
}
els.liveEdgeGoal.onchange = () => { safeSet('companion_edgeGoal', els.liveEdgeGoal.value); updateArousalUI(); };
// updateArousalUI() erst im Start-Timeout: die Zustandsvariablen stehen weiter unten.
// Neuestes Szenenbild schwach hinter der Steuerfläche, mit Überblendung.
let padImgFront = 'A';
let padLastImage = null;
// Helligkeit (10-100 %) und Darstellung (ganzes Bild / füllen) einstellbar
function padImgLevel() { return parseInt(localStorage.getItem('companion_padImgBright') || '55', 10) / 100; }
function padImgFitMode() { return localStorage.getItem('companion_padImgFit') || 'contain'; }
function applyPadImgStyle() {
  [els.padImgA, els.padImgB].forEach(im => { im.style.objectFit = padImgFitMode(); im.style.filter = `brightness(${0.55 + padImgLevel() * 0.45})`; });
  const front = padImgFront === 'A' ? els.padImgA : els.padImgB;
  if (front && front.src && front.style.opacity !== '0') front.style.opacity = String(padImgLevel());
  els.padImgFit.textContent = padImgFitMode() === 'contain' ? 'ganz' : 'füllen';
}
function setPadImage(src) {
  padLastImage = src;
  if (localStorage.getItem('companion_padImages') !== 'true' || !els.padImgA) return;
  const next = padImgFront === 'A' ? els.padImgB : els.padImgA;
  const prev = padImgFront === 'A' ? els.padImgA : els.padImgB;
  next.onload = () => { applyPadImgStyle(); next.style.opacity = String(padImgLevel()); prev.style.opacity = '0'; };
  next.src = src;
  padImgFront = padImgFront === 'A' ? 'B' : 'A';
}
// Automatische Bilder in der Mond-Ansicht (Live): im eingestellten Abstand,
// nur wenn seit dem letzten Bild neue Antworten gekommen sind.
const padAuto = { busy: false, last: 0, historyLen: 0 };
setInterval(async () => {
  // (alle 5 s prüfen, damit auch 30 Sekunden klappen)
  const minutes = parseFloat(localStorage.getItem('companion_padAutoImage') || '0');
  if (!minutes || padAuto.busy) return;
  if (!els.padOverlay || els.padOverlay.style.display === 'none') return;
  if (currentMode !== 'live' || history.length < 2) return;
  if (!apiKeyFor('companion_apiKey_venice')) return;
  if (Date.now() - padAuto.last < minutes * 60000) return;
  if (history.length === padAuto.historyLen) return;
  if (introPhase(sceneStep)) return;
  padAuto.busy = true;
  padAuto.last = Date.now();
  padAuto.historyLen = history.length;
  try {
    const { dataUrl, prompt } = await makeSceneImage();
    lastSceneImage = { dataUrl, prompt, createdAt: Date.now() };
    addSceneImageMsg(dataUrl);
  } catch (e) {
    logEvent('msg', { role: 'system', text: 'Automatisches Bild fehlgeschlagen: ' + (e && e.message ? e.message : e) });
  } finally { padAuto.busy = false; }
}, 5000);
let padWakeLock = null;
let padDragging = false;
let padPulseTimer = null;
// Führt die App (kein Wunsch aktiv), wandert der Punkt dorthin, wo das Gerät gerade ist: rechts = lange Hübe, oben = schnell
function padAppPos() {
  const st = device1.getState && device1.getState(); if (!st || !device1.isConnected()) return null;
  if (st.texture === 'stop' || st.texture === 'hold' || !st.bpm) return { stroke: Math.max(0, Math.min(1, ((st.high || 500) - (st.low || 500) - 150) / 849)), speed: 0 };
  const len = st.texture === 'tremor' ? 150 : (st.high - st.low);
  return { stroke: Math.max(0, Math.min(1, (len - 150) / 849)), speed: Math.max(0, Math.min(1, ((st.texture === 'tremor' ? Math.max(st.bpm, WISH_BPM_MAX * 0.8) : st.bpm) - WISH_BPM_MIN) / (WISH_BPM_MAX - WISH_BPM_MIN))) };
}
function padPlaceDot() {
  const r = els.padArea.getBoundingClientRect();
  const app = !motionWish.active && !padDragging ? padAppPos() : null;
  const p = app || motionWish;
  els.padDot.style.transition = app ? 'left 0.9s ease-in-out, top 0.9s ease-in-out, opacity 0.4s' : 'opacity 0.3s';
  els.padDot.style.left = (p.stroke * r.width) + 'px';
  els.padDot.style.top = ((1 - p.speed) * r.height) + 'px';
  els.padDot.style.opacity = motionWish.active ? '0.9' : app ? '0.6' : '0.45';
  els.padDot.style.outline = app ? '2px dashed rgba(255,140,160,0.55)' : 'none'; els.padDot.style.outlineOffset = '4px';
  padPlaceDot.app = !!app;
}
function padUpdatePulse() {
  const st = device1.getState && device1.getState();
  const bpm = st && st.texture !== 'stop' ? (st.bpm || 0) : 0;
  els.padDot.style.animation = bpm > 0 ? `padPulse ${(60 / bpm).toFixed(2)}s ease-in-out infinite` : 'none';
  const w = wishWords();
  if (!padDragging) padPlaceDot();
  els.padInfo.textContent = (hr.connected && hr.bpm ? '❤️ ' + hr.bpm + ' · ' : '') + (motionWish.active ? `Wunsch: ${w.sp}, ${w.st}` : padPlaceDot.app ? 'Die App führt - der Punkt zeigt, wo sie gerade ist. Ziehen, um selbst zu wünschen' : 'Punkt ziehen, um Tempo und Hub zu wünschen');
}
// Nur kurze Befehle für sich allein - in einem Satz („mach das Licht aus und komm her") geht es an die Figuren
function curtainCommand(t) {
  const x = String(t || '').toLowerCase().replace(/[.!?,]/g, ' ').replace(/\s+/g, ' ').trim();
  if (x.split(' ').length > 4) return '';
  if (/^(bitte )?(licht aus|augen zu|vorhang zu|bildschirm aus|dunkel)( bitte)?$/.test(x)) return 'zu';
  if (/^(bitte )?(licht an|vorhang auf|bildschirm an|augen auf)( bitte)?$/.test(x)) return 'auf';
  return '';
}
async function openPad() {
  els.padOverlay.style.display = '';
  els.padImgCtl.style.display = localStorage.getItem('companion_padImages') === 'true' ? 'flex' : 'none';
  els.padImgBright.value = String(Math.round(padImgLevel() * 100));
  applyPadImgStyle();
  if (localStorage.getItem('companion_padImages') === 'true' && padLastImage) setPadImage(padLastImage);
  else { els.padImgA.style.opacity = '0'; els.padImgB.style.opacity = '0'; }
  padPlaceDot();
  padUpdatePulse();
  clearInterval(padPulseTimer);
  padPulseTimer = setInterval(padUpdatePulse, 1000);
  // Bildschirm wach halten, solange die Fläche offen ist.
  try { if (navigator.wakeLock) padWakeLock = await navigator.wakeLock.request('screen'); } catch (e) { quietErr(e); }
}
function closePad() {
  els.padOverlay.style.display = 'none';
  clearInterval(padPulseTimer);
  try { if (padWakeLock) padWakeLock.release(); } catch (e) { quietErr(e); }
  padWakeLock = null;
}
function padPointer(e) {
  const r = els.padArea.getBoundingClientRect();
  setWishFromPad((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  padPlaceDot();
  padUpdatePulse();
}
let padReapplyTimer = null;
els.padArea.addEventListener('pointerdown', e => { padDragging = true; try { els.padArea.setPointerCapture(e.pointerId); } catch (x) { quietErr(x); } padPointer(e); });
els.padArea.addEventListener('pointermove', e => { if (padDragging) padPointer(e); });
els.padArea.addEventListener('pointerup', () => {
  padDragging = false;
  // Beim Loslassen die laufende Bewegung sofort neu bewerten (mit neuem Wunsch).
  if (motionWish.rampStart) { clearTimeout(padReapplyTimer); padReapplyTimer = setTimeout(() => [device1, device2].forEach(d => { try { d.reapply(); } catch (e) { quietErr(e); } }), 50); }
  const w = wishWords();
  logEvent('msg', { role: 'system', text: `Wunsch per Steuerfläche: ${w.sp}, ${w.st}.` });
});
// Doppeltipp auf den Punkt: Wunsch aufheben, die Figur bestimmt wieder allein.
els.padDot.addEventListener('dblclick', () => {
  motionWish.active = false; motionWish.rampStart = 0;
  logEvent('msg', { role: 'system', text: 'Steuerfläche zurückgesetzt.' });
  padPlaceDot(); padUpdatePulse();
});
els.padBtn.onclick = openPad;
els.padImgBright.oninput = () => { safeSet('companion_padImgBright', els.padImgBright.value); applyPadImgStyle(); };
els.padImgFit.onclick = () => { safeSet('companion_padImgFit', padImgFitMode() === 'contain' ? 'cover' : 'contain'); applyPadImgStyle(); };
['pointerdown', 'pointermove', 'pointerup'].forEach(ev => els.padImgCtl.addEventListener(ev, e => e.stopPropagation()));
els.padClose.onclick = closePad;
els.padStop.onclick = () => els.stopBtn.click();
els.padEdge.onclick = () => els.edgeBtn.click();
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'visible' && els.padOverlay.style.display !== 'none' && navigator.wakeLock) {
    try { padWakeLock = await navigator.wakeLock.request('screen'); } catch (e) { quietErr(e); }
  }
});

els.readyBtn.onclick = () => {
  els.readyRow.style.display = 'none';
  forceReadyNext = true;
  els.textInput.value = 'Bin bereit.';
  sendTypedMessage();
};
els.textInput.addEventListener('focus', () => { try { if (inSession()) warmConnections(); } catch (e) { quietErr(e); } });
els.textInput.addEventListener('input', () => { try { if (inSession()) warmConnections(); } catch (e) { quietErr(e); } });
els.textInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    sendTypedMessage();
  }
});

// ---------- Keep fixed elements usable when the on-screen keyboard opens ----------
// Mobile browsers shrink the *visual* viewport for the keyboard but keep fixed
// elements pinned to the full *layout* viewport, so bars/bars can end up
// hidden behind the keyboard or misplaced. We measure the gap and nudge
// everything fixed up by that amount. The side motion tracks aren't needed
// while typing, so they're simply faded out instead of being repositioned.
(function setupKeyboardFix() {
  const bottomBar = document.querySelector('.bottom-bar');
  const sideTracks = document.querySelectorAll('.motion-track, .motion-track-label');
  if (!window.visualViewport) return;
  const vv = window.visualViewport;

  function update() {
    const keyboardGap = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    if (bottomBar) bottomBar.style.transform = `translateX(-50%) translateY(-${keyboardGap}px)`;
    const keyboardOpen = keyboardGap > 80; // small threshold so minor UI chrome changes don't trigger it
    sideTracks.forEach(el => {
      el.style.opacity = keyboardOpen ? '0' : '';
      el.style.pointerEvents = keyboardOpen ? 'none' : '';
    });
  }
  vv.addEventListener('resize', update);
  vv.addEventListener('scroll', update);
  update();
})();

// ---------- Text-to-speech ----------
// Used for the transcript and for the Android voice, which can't interpret
// tags and would otherwise read the bracket contents out as words.
// Eine Zeile nur aus Regieanweisungen ("[schmatzt] [stöhnt]") bekommt einen
// Laut angehängt, den das Modell dann entsprechend formt.
function soundableTagLine(text, tagModel) {
  const t = String(text || '');
  if (!tagModel || !/\[[^\]]+\]/.test(t) || /[\p{L}\p{N}]/u.test(stripAudioTags(t))) return t;
  return t.trim() + ' Mmh… mmh…';
}

function stripAudioTags(text) {
  return text.replace(/\[[^\]]+\]/g, '').replace(/\s{2,}/g, ' ').trim();
}

// A piece that is nothing but a tag - a standalone sound with no words - still
// needs to reach ElevenLabs, but has no text left once stripped. This keeps
// such pieces out of the transcript without dropping them from playback.
function isTagOnly(text) {
  return text.trim().length > 0 && stripAudioTags(text).length === 0;
}

// Bumped whenever the user stops. Any playback loop that was already running
// captures the value it started with and bails out as soon as it changes, so a
// stop ends the current reply instead of only the current sentence.
let playbackGeneration = 0;
let isMuted = false;
let currentElevenAudio = null;
let currentElevenResolve = null;

// `role` is 'narrator' or 'character'. Voice selection is deliberately kept
// inside the TTS layer, so adding a second voice didn't require touching the
// provider choice: whichever output is selected simply gets a different
// voice/pitch per role, and falls back to the character voice if the narrator
// one was never configured.
// ---------- Weiche Bewegung (TCode v0.4, Gradienten-Modus) ----------
// Aus der Firmware (Tempests TCode-v0.4-Bibliothek, in jcfain v0.57b enthalten):
// "L0<pos>I<ms>G<g>" fährt eine kubische Hermite-Kurve. Startgeschwindigkeit =
// die aktuelle des Geräts, Endgeschwindigkeit = g. Die App sendet immer G0:
// Jede Fahrt endet im Stillstand. Das ist wichtig - endet eine Gradienten-Fahrt
// mit Tempo und kommt kein neuer Befehl (WLAN-Aussetzer), lässt die Firmware die
// Achse weiterlaufen und zurückfedern, bis an das Ende der Schiene und damit an
// den Grenzen der App vorbei. Mit G0 bleibt sie einfach stehen.
// Gewinn trotzdem: weiche Umkehrpunkte, und ein neuer Befehl mitten in einer
// Fahrt übernimmt deren Tempo, statt abrupt umzuschalten.
function smoothMotionEnabled() {
  return localStorage.getItem('companion_smoothMotion') === 'true';
}
// Lage und Tempo (Einheiten/ms) einer gesendeten Fahrt zum Zeitpunkt t.
function segmentState(seg, t) {
  if (!seg) return null;
  const e = Math.max(0, t - seg.at);
  if (!(seg.ms > 0) || e >= seg.ms) return { pos: seg.to, vel: 0 };
  const u = e / seg.ms;
  if (seg.kind !== 'herm') return { pos: seg.from + (seg.to - seg.from) * u, vel: (seg.to - seg.from) / seg.ms };
  const m0 = (seg.v0 || 0) * seg.ms;
  const u2 = u * u, u3 = u2 * u;
  const pos = (2 * u3 - 3 * u2 + 1) * seg.from + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * seg.to;
  const dpdu = (6 * u2 - 6 * u) * seg.from + (3 * u2 - 4 * u + 1) * m0 + (-6 * u2 + 6 * u) * seg.to;
  return { pos, vel: dpdu / seg.ms };
}
// Spitzentempo und Ausschlag einer Hermite-Fahrt, abgetastet.
function hermiteBounds(p0, v0, p1, ms) {
  const m0 = v0 * ms;
  let peak = 0, lo = Math.min(p0, p1), hi = Math.max(p0, p1);
  for (let k = 0; k <= 24; k++) {
    const u = k / 24, u2 = u * u, u3 = u2 * u;
    const pos = (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * p1;
    const dpdu = (6 * u2 - 6 * u) * p0 + (3 * u2 - 4 * u + 1) * m0 + (-6 * u2 + 6 * u) * p1;
    peak = Math.max(peak, Math.abs(dpdu / ms));
    lo = Math.min(lo, pos); hi = Math.max(hi, pos);
  }
  return { peak, lo, hi };
}
// Wählt Dauer und Form so, dass Spitzentempo und Grenzen eingehalten werden.
// Würde das mitgenommene Tempo über eine Grenze hinaustragen (z. B. bei einer
// Umkehr mitten in der Fahrt), fährt die App diese Strecke aus dem Stand an
// ("<>": weich an- und abfahren) statt mit Gradient.
const SMOOTH_MARGIN = 20; // Sicherheitsabstand, weil das Gerät sein eigenes Tempo nimmt
function planSmoothMove(from, v0, to, wantMs, capPerMs, minPos, maxPos) {
  const within = b => b.lo >= minPos - 1 + (b.lo < Math.min(from, to) ? SMOOTH_MARGIN : 0)
                   && b.hi <= maxPos + 1 - (b.hi > Math.max(from, to) ? SMOOTH_MARGIN : 0);
  let ms = Math.max(1, Math.round(wantMs));
  // 1) mit mitgenommenem Tempo
  if (Math.abs(v0) > 1e-6) {
    let t = ms;
    for (let i = 0; i < 8; i++) {
      const b = hermiteBounds(from, v0, to, t);
      if (!within(b)) break;
      if (b.peak <= capPerMs) return { ms: t, suffix: 'G0', v0 };
      t = Math.round(t * 1.25);
    }
  }
  // 2) aus dem Stand: weiche S-Kurve, Spitze = 1,5 x Mittel
  const minMs = Math.round((1.5 * Math.abs(to - from)) / capPerMs);
  ms = Math.max(ms, minMs);
  return { ms, suffix: '<>', v0: 0 };
}

// ---------- ElevenLabs-Modell ----------
// v3 Conversational: auf v3 aufgebaut, für Echtzeit-Dialog, halber Preis.
// Welche Einstellungen es genau annimmt, ist nicht dokumentiert - es wird
// deshalb wie v3 behandelt (feste Stabilitätsstufen, kein previous_text).
// Lehnt ElevenLabs es ab, gilt für den Rest der Sitzung wieder das bisherige.
// v4 / v4 Turbo (seit 28.9.2026): ebenfalls mit Regieanweisungen. Welche
// Einstellungen sie annehmen und ob die normale Sprachausgabe-Schnittstelle sie
// schon kennt, war beim Einbau nicht dokumentiert - deshalb dieselbe
// vorsichtige Behandlung wie v3, und eine Rückfall-Kette: Lehnt ElevenLabs ein
// Modell ab, übernimmt das nächste in der Kette für den Rest der Sitzung.
const ELEVEN_CONV = 'eleven_v3_conversational';
const ELEVEN_V4 = 'eleven_v4';
const ELEVEN_V4T = 'eleven_v4_turbo';
const MODEL_NAMES = {
  [ELEVEN_V4T]: 'v4 Turbo', [ELEVEN_V4]: 'v4', [ELEVEN_CONV]: 'v3 Conversational',
  eleven_v3: 'v3', eleven_multilingual_v2: 'Multilingual v2',
};
const brokenModels = new Set();
function elevenModelChoice() {
  const v = localStorage.getItem('companion_elevenModel');
  return ['convEmotional', 'convAll', 'v4', 'v4turbo'].includes(v) ? v : 'classic';
}
function elevenModelChain(emotional) {
  const base = emotional ? 'eleven_v3' : 'eleven_multilingual_v2';
  switch (elevenModelChoice()) {
    // 3.92: Figuren mit „spricht emotional" bekommen das volle v4 (ausdrucksstärker, mehrere Gefühls-Tags nacheinander)
    // 4.97: v4 Turbo heißt jetzt wirklich Turbo für alle (vorher bekamen emotionale Figuren trotzdem v4 - der Vergleich war so nicht hörbar)
    case 'v4turbo': return [ELEVEN_V4T, ELEVEN_CONV, base];
    case 'v4': return [ELEVEN_V4, ELEVEN_CONV, base];
    case 'convAll': return [ELEVEN_CONV, base];
    case 'convEmotional': return emotional ? [ELEVEN_CONV, base] : [base];
    default: return [base];
  }
}
function elevenModelFor(emotional) {
  const chain = elevenModelChain(emotional);
  return chain.find(m => !brokenModels.has(m)) || chain[chain.length - 1];
}
// Modelle mit Regieanweisungen in eckigen Klammern (v3-Familie und v4).
function isV3(modelId) {
  return typeof modelId === 'string' && (modelId.startsWith('eleven_v3') || modelId.startsWith('eleven_v4'));
}
// true, wenn der Fehler das Modell betraf und neu versucht werden soll.
// 5.59: Manchmal liegt es an der Stimme, nicht am Modell (vom Besitzer abgeschaltet, gelöscht). Vorher wurden dann ALLE Figuren auf ein
// älteres Modell gesetzt. Jetzt bekommt nur diese Figur eine andere passende Stimme aus deinem Konto.
const goneVoices = new Set((() => { try { return JSON.parse(localStorage.getItem('companion_goneVoices') || '[]'); } catch (e) { return []; } })());
const voiceTries = {}, voiceDone = new Set();
function voiceFault(detail) { return /voice\b[^.]{0,60}\b(disabled|deleted|removed|not found|does not exist|no longer)|voice_not_found|voice_disabled/i.test(String(detail || '')); }
function voiceReplace(id) {
  if (!id) return false;
  if (!goneVoices.has(id)) { goneVoices.add(id); try { safeSet('companion_goneVoices', JSON.stringify([...goneVoices].slice(-60))); } catch (e) { quietErr(e); } }
  if (!elevenVoiceCache.length) { loadElevenVoices(true).then(() => { if (elevenVoiceCache.length) voiceReplace(id); }).catch(quietErr); return false; }
  let n = 0;
  figureArchive.forEach(f => { const v = latestVersion(f); if (!v || v.elevenVoice !== id) return;
    const p = pickVoiceFor(v, voicePool(v).filter(x => !goneVoices.has(x.voice_id)), f.id); if (!p) return;
    v.elevenVoice = p.voice_id; characters.forEach(c => { if (c.figureId === f.id) c.elevenVoice = p.voice_id; }); n++;
    const msg = `Die Stimme von ${v.name} gibt es bei ElevenLabs nicht mehr - sie spricht jetzt mit „${String(p.name).split(/\s[-–]\s/)[0]}". Im Editor kannst du eine andere wählen.`;
    logEvent('msg', { role: 'system', text: msg }); addMsg('system', msg); });
  if (n) { voiceDone.add(id); try { saveArchive(); saveCharacters(); } catch (e) { quietErr(e); } }
  return n > 0;
}
function convFailed(modelId, status, detail, voiceId) {
  if (voiceFault(detail)) { const n = voiceTries[voiceId] = (voiceTries[voiceId] || 0) + 1; return (voiceReplace(voiceId) || voiceDone.has(voiceId)) && n <= 8; }   // auch die zweite, gleichzeitig laufende Zeile gleich neu versuchen
  if (![ELEVEN_V4T, ELEVEN_V4, ELEVEN_CONV].includes(modelId) || brokenModels.has(modelId)) return false;
  if (![400, 403, 404, 422].includes(status)) return false;
  // Ein Fehler am Inhalt (z. B. nur Regieanweisungen, kein Text) sagt nichts
  // über das Modell - dafür nicht dauerhaft umschalten.
  if (/empty text|non-empty text/i.test(String(detail || ''))) {
    logEvent('msg', { role: 'system', text: 'ElevenLabs: Abschnitt ohne sprechbaren Text übersprungen.' });
    return false;
  }
  brokenModels.add(modelId);
  const next = elevenModelFor(true);
  const msg = 'ElevenLabs hat ' + (MODEL_NAMES[modelId] || modelId) + ' abgelehnt (' + status + (detail ? ': ' + String(detail).slice(0, 120) : '') + ') - ab jetzt mit ' + (MODEL_NAMES[next] || next) + '.';
  logEvent('msg', { role: 'system', text: msg });
  addMsg('system', msg);
  return true;
}
async function errorDetail(res) {
  try {
    const b = await res.clone().json();
    return b?.detail?.message || b?.detail?.[0]?.msg || JSON.stringify(b).slice(0, 200);
  } catch (e) { return ''; }
}

// ---------- Stimme folgt der Bewegung ----------
// Drei Stufen statt eines stufenlosen Werts: So bleibt der Audio-Speicher
// nützlich (derselbe Satz in derselben Stufe kostet nur einmal), und die
// Unterschiede sind deutlich hörbar statt nur messbar.
function voiceFollowsMotion() {
  return (localStorage.getItem('companion_voiceMotion') ?? 'true') === 'true';
}
function motionLevelOf(st) {
  if (!st || st.texture === 'stop' || !(st.bpm > 0)) return 0;
  const stroke = Math.abs((st.high ?? 0) - (st.low ?? 0)) / 999;
  const x = Math.min(1, st.bpm / 140) * (0.6 + 0.4 * stroke) + (st.texture === 'pulse' ? 0.1 : 0);
  return x < 0.3 ? 0 : x < 0.62 ? 1 : 2;
}
// null = aus; dann klingt alles wie bisher.
function currentMotionLevel() {
  if (!voiceFollowsMotion()) return null;
  return Math.max(0, ...[device1, device2].map(d => motionLevelOf(d && d.getState && d.getState())));
}
// Lehnt ElevenLabs die Zusatzwerte ab, wird für den Rest der Sitzung ohne
// sie gesprochen, statt jedes Mal auf die Android-Stimme auszuweichen.
let voiceDynamicsBroken = false;
const V2_DYNAMICS = [
  { stability: +0.12, style: -0.15, speed: 0.94 },
  { stability: 0,     style: 0,     speed: 1.0 },
  { stability: -0.2,  style: +0.25, speed: 1.08 },
];
function dynamicVoiceSettings(base, modelId, level) {
  if (level === null || level === undefined || voiceDynamicsBroken) return base;
  const s = Object.assign({}, base);
  if (isV3(modelId)) {
    // v3 kennt nur 0.0 / 0.5 / 1.0.
    // Hohe Intensität nur über „[breathless]", nicht über Stabilität 0,0 (doppelte Sätze)
    s.stability = Math.max(0.5, base.stability || 0);
    return s;
  }
  const d = V2_DYNAMICS[level];
  s.stability = Math.max(0.1, Math.min(0.9, (base.stability ?? 0.5) + d.stability));
  s.style = Math.max(0, Math.min(1, (base.style || 0) + d.style));
  if (s.style > 0) s.use_speaker_boost = true;
  s.speed = d.speed;
  if (voiceSoftNow()) { s.speed = Math.min(s.speed, 0.9); s.stability = Math.min(0.9, s.stability + 0.1); s.style = Math.max(0, s.style - 0.1); }
  return s;
}
// v3 versteht Regieanweisungen - bei hoher Intensität wird der Abschnitt atemlos.
function dynamicPrefix(modelId, level) {
  if (!isV3(modelId) || voiceDynamicsBroken || level === null || level === undefined) return '';
  if (voiceSoftNow()) return '[softly, breathy] ';
  return level === 2 ? '[breathless] ' : '';
}
// 4.60: Die Stimme hört auf dich - nicht nur aufs Gerät. Puls (Pulsgurt), deine Körpergeräusche (Mikrofon) und wie du
// gerade sprichst (schnell und drängend - oder leise, sanft, langsam) schieben die Stufe hoch oder runter.
const userVoice = { at: 0, wps: 0, urgent: 0, soft: 0 };
const SOFT_WISH_RE = /(^|[^\p{L}])(leise|leiser|flüster\w*|sanft|sanfter|zärtlich\w*|ganz ruhig|ruhiger|ganz langsam|langsamer|sachte|behutsam|gemütlich|entspannt)($|[^\p{L}])/iu;
const URGENT_RE = /(^|[^\p{L}])(schneller|härter|fester|jetzt|sofort|komm schon|gib (mir )?mehr|bitte bitte|nicht aufhören|hör nicht auf|ich komme|gleich komm\w*|mach schon|los)($|[^\p{L}])/iu;
function noteUserSpeech(text, spokenMs) {
  const t = String(text || ''); const words = t.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (!words.length) return;
  const wps = spokenMs > 400 && spokenMs < 20000 ? words.length / (spokenMs / 1000) : 0;
  let urgent = 0, soft = 0;
  if (SOFT_WISH_RE.test(t) && !/nicht (so )?(leise|langsam|sanft)/i.test(t)) soft = 1;
  if (URGENT_RE.test(t) || /!/.test(t) || /(^|\s)(\p{L}+)[ ,.!]+\2[ ,.!]+\2(\s|$|[.!,])/iu.test(t)) urgent = 1;   // auch „ja ja ja"
  if (wps >= 3.3 && words.length >= 3) urgent = 1;
  if (wps > 0 && wps < 1.5 && words.length >= 3 && !urgent) soft = Math.max(soft, 0.5);
  if (soft >= 1) urgent = 0;
  Object.assign(userVoice, { at: Date.now(), wps, urgent, soft });
}
function voiceSoftNow() { return Date.now() - userVoice.at < 60000 && userVoice.soft >= 1; }
// Puls und Körpergeräusche (0-100) - null, wenn nichts misst
function bodyHeat() {
  let h = null, s = null;
  try { h = hrScore(); } catch (e) { quietErr(e); }
  try { if (micSense.analyser && Date.now() - micSense.startedAt > 45000) s = micSense.score; } catch (e) { quietErr(e); }
  if (h == null && s == null) return null;
  return Math.max(h == null ? 0 : h, s == null ? 0 : s);
}
// Stufe aus dem Gerät → angepasste Stufe (null = Einstellung aus, bleibt aus)
const voiceMood = { last: '', loggedAt: 0 };
function voiceAdjust(lv) {
  if (lv === null || lv === undefined) return lv;
  let out = lv; const why = [];
  try { if (introPhase(sceneStep)) return lv; } catch (e) { quietErr(e); }
  const heat = bodyHeat();
  if (heat != null) { const b = heat >= 75 ? 2 : heat >= 45 ? 1 : 0; if (b > out) { out = b; why.push('Puls/Atem ' + Math.round(heat)); } }
  const fresh = Date.now() - userVoice.at < 45000;
  if (fresh && userVoice.urgent && out < 2) { out += 1; why.push('du klingst drängend'); }
  if (voiceSoftNow() && out > 0) { out -= 1; why.push('du willst es sanft'); }
  const tag = out + '|' + why.join(',');
  if (out !== lv && tag !== voiceMood.last && Date.now() - voiceMood.loggedAt > 8000) {
    voiceMood.last = tag; voiceMood.loggedAt = Date.now();
    try { logEvent('msg', { role: 'system', text: `Stimme passt sich an: Stufe ${lv} → ${out} (${why.join(', ')})` }); } catch (e) { quietErr(e); }
  }
  return out;
}

// ---------- Laute in der Wartezeit ----------
// Zwischen meiner Nachricht und der ersten Silbe der Antwort liegen einige
// Sekunden Stille - das reißt am stärksten heraus. Kurze Laute der Figuren
// füllen die Lücke. Sie werden einmal erzeugt und dauerhaft gespeichert.
// Laute nach Kontext: Was gerade passiert (aus der letzten Antwort und meiner
// letzten Nachricht erkannt) bestimmt die Gruppe, die Bewegung die Stufe.
// Jeder Eintrag braucht gesprochenen Text neben dem Tag: v3 Conversational
// entfernt die Tags vorab und lehnt einen dann leeren Text ab. Für
// Multilingual v2 werden die Tags weggelassen, dort bleibt nur der Text.
const FILLER_SETS = {
  talk0:  ['[softly] Mhm…', '[curious] Hm?', '[giggles softly] Hihi…', '[sighs contentedly] Hach…'],
  talk1:  ['[breathes in] Mhm…', '[giggles] Hihi…', '[sighs] Ja…', '[hums] Hmm…'],
  talk2:  ['[breathing heavily] Hah… hah…', '[moans softly] Mmh…', '[gasps] Ah…', '[breathless] Mhm…'],
  kiss:   ['[kissing sounds] Mmh… mwah… mmh…', '[soft kiss] Mmh… komm her…', '[kisses] Mhm… mmh… mwah…', '[breathes between kisses] Mmh… deine Lippen…'],
  oral1:  ['[slurping] Mmh… mmh…', '[wet sucking sounds] Mhm… mmh… mmh…', '[sucking] Mmmh… hm…', '[muffled] Mhm… mmh…',
           '[slow wet sucking sounds] Mmh… mmh… [slurps softly] mmmh… [wet smacking] mhm…', '[sucking, muffled] Mhm… mhm… [wet smacking sounds] mmh… [slurps] mmmh…'],
  oral2:  ['[slurping loudly] Mmh! Mmh… mmh…', '[gagging softly] Mmh… hah… mmh…', '[muffled moan] Mmmh… mmh!', '[sucking greedily] Mmh… so gut… mmh…',
           '[slurping loudly and wetly] Mmh! Mmh… [gags softly] hah… [sucks again] mmh… mmh…', '[fast wet sucking and smacking sounds] Mmh… mmh… mmh… [muffled moan] mmmh! [slurps] mmh…'],
  hand1:  ['[wet rhythmic sounds] Mhm… so…', '[breathes] Ja… so… ganz langsam…', '[soft moan] Mmh… gefällt dir das…', '[rhythmic stroking sounds] Hm… hm… hm…'],
  hand2:  ['[wet rhythmic sounds, faster] Ja… ja… ja…', '[panting] Hah… schneller… hah…', '[moans] Mmh… komm schon…', '[breathless] Ja… so hart…'],
  sex1:   ['[moans softly] Ahh… ja…', '[breathing heavily] Hah… hah… mmh…', '[sighs with pleasure] Oh… so tief…', '[soft moan] Mmh… genau so…'],
  sex2:   ['[moaning loudly] Ahh! Ja! Ahh…', '[panting] Hah… hah… nicht aufhören…', '[moans] Ja… ja… fester…', '[breathless moan] Oh… oh Gott…'],
  climax: ['[moaning loudly] Ahh… ja… ja!', '[gasps] Oh… oh Gott… ahh…', '[breathless] Komm… komm für mich…', '[moans] Mmh… ja… alles…'],
};
const FILLER_LABELS = {
  talk0: 'Gespräch, ruhig', talk1: 'Gespräch, lebhaft', talk2: 'Gespräch, erregt',
  kiss: 'Küssen', oral1: 'Mund, langsam', oral2: 'Mund, schnell',
  hand1: 'Hand, langsam', hand2: 'Hand, schnell', sex1: 'Sex, langsam', sex2: 'Sex, schnell',
  climax: 'Höhepunkt',
};
function fillerSpoken(t, modelId) {
  return isV3(modelId) ? t : stripAudioTags(t).replace(/\s+/g, ' ').trim();
}
// Ordnet einen Text grob einer Laut-Gruppe zu (Reihenfolge = Vorrang).
function classifyFillerText(t) {
  t = String(t || '').toLowerCase();
  if (/\b(ich komme|komm für mich|höhepunkt|orgasmus|spritz\w*|explodier\w*|abspritz\w*)\b/.test(t)) return 'climax';
  if (/\b(mund|lippen|zunge|lutsch\w*|saug\w*|blas\w*|leck\w*|schluck\w*|schmatz\w*)\b/.test(t)) return 'oral';
  if (/\b(hand|hände|händen|finger\w*|reib\w*|wichs\w*|runterhol\w*|umfass\w*|streichel\w*)\b/.test(t)) return 'hand';
  if (/\b(reite\w*|stoß\w*|stöß\w*|eindring\w*|in mir|in dich|in mich)\b/.test(t)) return 'sex';
  if (/\b(kuss|küss\w*|knutsch\w*)\b/.test(t)) return 'kiss';
  return 'talk';
}
function fillerSetForContext(c, level) {
  const lv = level === null || level === undefined ? 1 : level;
  if (c === 'talk') return 'talk' + lv;
  if (c === 'kiss' || c === 'climax') return c;
  return c + (lv >= 2 ? '2' : '1');
}
// Zwischenlaut nach einem gesprochenen Abschnitt: Beschreibt die Figur gerade
// Mund, Hand oder Sex, folgt oft ein passender Laut, bevor sie weiterspricht.
async function interludeFiller(pieceText, generation, opts) {
  const inStory = !!(opts && opts.story);
  if (!fillersEnabled() || isMuted) return;
  if ((localStorage.getItem('companion_ttsSource') || 'browser') !== 'elevenlabs') return;
  if (!inStory && (introPhase(sceneStep) || readyHoldActive())) return;
  const c = classifyFillerText(pieceText);
  const chance = (inStory
    ? { oral: 0.9, climax: 0.8, hand: 0.7, sex: 0.7, kiss: 0.5 }
    : { oral: 0.85, climax: 0.6, hand: 0.5, sex: 0.5, kiss: 0.35 })[c] || 0;
  if (!chance || Math.random() > chance) return;
  const who = aiCharacters().filter(x => !x.isNarrator);
  if (!who.length) return;
  const fillerWho = who[Math.floor(Math.random() * who.length)];
  const fv = fillerVoice(fillerWho.name);
  if (!fv) return;
  const list = FILLER_SETS[fillerSetForContext(c, currentMotionLevel())].slice().sort(() => Math.random() - 0.5);
  let url = null;
  for (const t of list) { url = await fillerUrl(fv.voiceId, fv.modelId, t, false).catch(() => null); if (url) break; }
  if (!url) url = await fillerUrl(fv.voiceId, fv.modelId, list[0], true).catch(() => null);
  if (!url || playbackGeneration !== generation || isMuted) return;
  const a = new Audio(url);
  routeAudio(a, 'filler', fillerWho.name, pieceText);
  trackSpeaking(a);
  fillerAudio = a;
  await new Promise(res => {
    const done = () => { if (fillerAudio === a) fillerAudio = null; res(); };
    a.onended = a.onerror = done;
    setTimeout(done, 9000);
    a.play().catch(done);
  });
}

// 4.17: Atmen in der Stille - spricht niemand, atmet die nächste Figur leise nah am Ohr (nur Kopfhörer, sonst hört das Mikrofon mit)
// 4.23: vier Stufen - am Anfang sehr langsam und tief, später schneller, aber immer weich und luftig
// (vorher klang die höchste Stufe mit „panting/heavily" rau und röchelnd)
const BREATH_SETS = [
  ['[very slow, deep, calm breathing, a long soft inhale and a long relaxed exhale, close to your ear] Hhhhhhh… … … hhhhhhhh…', '[slow deep relaxed breaths, soft and warm, very close] Hhhhhh… … … mmmh… … hhhhhhh…'],
  ['[slow deep breathing, slightly aroused, soft and airy, close to your ear] Hhhhh… … hhhhh… mmh…', '[calm deep breaths with a soft sigh, gentle, close] Hhhhh… … ahh… … hhhhh…'],
  ['[breathing a little faster, aroused, soft and airy, smooth, not hoarse, close to your ear] Hhh… hhh… mmh… hhh…', '[quicker sensual breaths with a soft sigh, gentle and smooth, close] Hhh… ahh… hhh… mmh…'],
  ['[quick aroused breathing, soft and breathy, smooth and airy, no rasp, not hoarse, close to your ear] hhh… hh… mmh… hhh… ahh…', '[fast soft breaths with small sensual sighs, airy and gentle, close] hh… ahh… hhh… mmh…'],
];
// Wie erregt die Szene ist: Nähe-Regler und Gerätetempo; in den ersten Antworten höchstens Stufe 1
function breathLevel() {
  const ml = currentMotionLevel() || 0;
  const heat = Math.max(typeof arousal === 'number' ? arousal : 0, ml >= 2 ? 60 : ml >= 1 ? 35 : 0, bodyHeat() || 0);
  let lv = heat < 30 ? 0 : heat < 55 ? 1 : heat < 80 ? 2 : 3;
  if (replyCount() < 4) lv = Math.min(lv, 1);
  return lv;
}
const BREATH_GAP = [[3500, 6000], [2500, 4500], [1500, 3000], [800, 2000]];
const breath = { a: null, until: 0, quietSince: 0, busy: false, who: '' };
function breathOn() { const v = localStorage.getItem('companion_breath'); return v !== '0' && v !== 'false'; }
function breathWho() {
  const cast = aiCharacters().filter(c => !c.isNarrator); if (!cast.length) return '';
  const lead = leadVoice(); if (lead) return lead;
  const last = window.__lastVoiceRole; return cast.some(c => c.name === last) ? last : cast[0].name;
}
function breathStop(ms) {
  const a = breath.a; if (!a) return; breath.a = null;
  const v0 = a.volume, n = 6, step = (ms || 300) / n; let k = 0;
  const iv = setInterval(() => { k++; try { a.volume = Math.max(0, v0 * (1 - k / n)); } catch (e) { quietErr(e); } if (k >= n) { clearInterval(iv); try { a.pause(); } catch (e) { quietErr(e); } } }, step);
}
async function breathTick() {
  try {
    const ok = breathOn() && !isMuted && currentMode === 'live' && inSession() && headphoneMode() && spatialEnabled()
      && (localStorage.getItem('companion_ttsSource') || 'browser') === 'elevenlabs' && !introPhase(sceneStep)
      && !(typeof couple !== 'undefined' && (couple.active || talk.active));
    const talking = someoneSpeaking() || (currentElevenAudio && !currentElevenAudio.paused && !currentElevenAudio.ended) || (fillerAudio && !fillerAudio.paused);
    if (!ok || talking) { breath.quietSince = 0; if (breath.a) breathStop(talking ? 150 : 600); return; }
    if (!breath.quietSince) breath.quietSince = Date.now();
    if (breath.a || breath.busy || Date.now() - breath.quietSince < 1500 || Date.now() < breath.until) return;
    const who = breathWho(); const fv = who && fillerVoice(who); if (!fv) return;
    breath.busy = true;
    const lv = breathLevel();
    const list = BREATH_SETS[lv].slice().sort(() => Math.random() - 0.5);
    let url = null;
    for (const t of list) { url = await fillerUrl(fv.voiceId, fv.modelId, t, false).catch(() => null); if (url) break; }
    if (!url) url = await fillerUrl(fv.voiceId, fv.modelId, list[0], true).catch(() => null);
    breath.busy = false;
    if (!url || someoneSpeaking() || !breath.quietSince) return;
    const a = new Audio(url); a.volume = lv === 0 ? 0.3 : 0.35;
    routeAudio(a, 'filler', who, '[whispers]');   // geflüstert = ganz nah am Ohr
    try { (a.__gains || []).forEach(([node, v]) => { node.gain.value = v * 0.45; }); } catch (e) { quietErr(e); }
    breath.a = a; breath.who = who;
    a.onended = a.onerror = () => { if (breath.a === a) breath.a = null; const g = BREATH_GAP[lv] || BREATH_GAP[0]; breath.until = Date.now() + g[0] + Math.random() * (g[1] - g[0]); };
    a.play().catch(() => { if (breath.a === a) breath.a = null; });
  } catch (e) { breath.busy = false; }
}
setInterval(breathTick, 250);
// 4.60: Einatmen vor dem Sprechen - ab und zu holt die Figur hörbar kurz Luft, bevor sie anfängt (häufiger beim
// Sprecherwechsel). Nur gespeicherte Laute, damit nichts wartet; nur v3-Stimmen (die älteren lesen „hh" sonst vor).
const BREATH_IN = [
  ['[a soft quick inhale through the mouth before speaking] hh…', '[takes a small gentle breath] hhh…'],
  ['[a quick aroused inhale before speaking, soft and airy] hah…', '[a short shaky breath in, breathy] hhh…'],
];
async function preBreath(piece, prevPiece, generation) {
  try {
    if (!piece || piece.role === 'narrator' || piece.silent || !fillersEnabled() || isMuted) return;
    if ((localStorage.getItem('companion_ttsSource') || 'browser') !== 'elevenlabs') return;
    if (introPhase(sceneStep) || String(stripAudioTags(piece.text || '')).length < 25) return;
    const change = !prevPiece || prevPiece.role !== piece.role;
    if (Math.random() > (change ? 0.35 : 0.12)) return;
    const fv = fillerVoice(piece.role); if (!fv || !isV3(fv.modelId)) return;
    const lv = (currentMotionLevel() || 0) >= 2 || (bodyHeat() || 0) >= 60 ? 1 : 0;
    const list = BREATH_IN[lv].slice().sort(() => Math.random() - 0.5);
    let url = null;
    for (const t of list) { url = await fillerUrl(fv.voiceId, fv.modelId, t, false).catch(() => null); if (url) break; }
    if (!url) { fillerUrl(fv.voiceId, fv.modelId, list[0], true).catch(quietErr); return; }
    if (playbackGeneration !== generation) return;
    const a = new Audio(url); a.volume = 0.55;
    routeAudio(a, 'filler', piece.role, piece.whisper ? '[whispers]' : '');
    try { (a.__gains || []).forEach(([node, v]) => { node.gain.value = v * 0.6; }); } catch (e) { quietErr(e); }
    a.play().catch(quietErr);
    await new Promise(r => setTimeout(r, 420));   // der Satz setzt am Ende des Atemzugs ein
  } catch (e) { quietErr(e); }
}
// 4.14: Zwischenreaktion - während eine Figur spricht, reagiert ab und zu eine andere leise von ihrem Platz aus
// („mhm", Kichern, ein Seufzer, passend zu dem, was gerade passiert). Höchstens alle 25 s, nur mit ElevenLabs.
const backch = { at: 0, audio: null };
// 5.59: Beim Sprecherwechsel ist Schluss mit dem Zwischenlaut - er ragte sonst in den Satz der nächsten hinein
function backchStop() {
  const a = backch.audio; backch.audio = null; if (!a) return;
  try { if (a.__gains) { const ctx = ensureAudioCtx(); a.__gains.forEach(([node]) => { node.gain.setTargetAtTime(0, ctx.currentTime, 0.06); }); } else a.volume = 0; } catch (e) { quietErr(e); }
  setTimeout(() => { try { a.pause(); } catch (e) { quietErr(e); } }, 250);
}
function backchannelOn() { return localStorage.getItem('companion_backchannel') !== '0'; }
async function backchannel(piece, generation, next) {
  try {
    if (!backchannelOn() || !fillersEnabled() || isMuted) return;
    if ((localStorage.getItem('companion_ttsSource') || 'browser') !== 'elevenlabs') return;
    if (!piece || piece.role === 'narrator' || piece.whisper || String(piece.text || '').length < 70) return;
    if (introPhase(sceneStep) || Date.now() - backch.at < 25000 || Math.random() > 0.4) return;
    const others = aiCharacters().filter(c => !c.isNarrator && c.name !== piece.role && !(next && next.role === c.name));   // wer gleich selbst spricht, holt nicht vorher Luft
    const mine = currentElevenAudio;
    if (!others.length) return;
    const who = others[Math.floor(Math.random() * others.length)];
    const fv = fillerVoice(who.name); if (!fv) return;
    backch.at = Date.now();
    const c = classifyFillerText(piece.text);
    // Zuhörende machen keine Handlungsgeräusche, sondern reagieren: im Gespräch Mhm/Kichern, sonst Atmen, leises Stöhnen
    const lv = currentMotionLevel() || 0;
    const set = c === 'talk' ? (/haha|hihi|\[(lacht|kichert|giggles|laughs)/i.test(piece.text) ? 'talk0' : 'talk' + Math.min(1, lv)) : c === 'climax' ? 'climax' : 'talk2';
    const list = FILLER_SETS[set].slice().sort(() => Math.random() - 0.5);
    let url = null;
    for (const t of list) { url = await fillerUrl(fv.voiceId, fv.modelId, t, false).catch(() => null); if (url) break; }
    if (!url) url = await fillerUrl(fv.voiceId, fv.modelId, list[0], true).catch(() => null);   // einmal erzeugt, danach gespeichert
    if (!url) return;
    await new Promise(r => setTimeout(r, 900 + Math.random() * 1600));
    if (playbackGeneration !== generation || isMuted) return;
    // Nur, solange die Sprecherin noch gut zwei Sekunden hat
    if (!mine || currentElevenAudio !== mine || mine.paused || mine.ended || (isFinite(mine.duration) && mine.duration - mine.currentTime < 2.2)) return;
    const a = new Audio(url); a.volume = 0.55; backch.audio = a; a.onended = () => { if (backch.audio === a) backch.audio = null; };
    routeAudio(a, 'filler', who.name, '');
    try { (a.__gains || []).forEach(([node, v]) => { node.gain.value = v * 0.55; }); } catch (e) { quietErr(e); }
    a.play().catch(quietErr);
    logEvent('msg', { role: 'system', text: `Zwischenreaktion: ${who.name.split(' ')[0]} (${FILLER_LABELS[set] || set}), während ${String(piece.role).split(' ')[0]} spricht.` });
  } catch (e) { quietErr(e); }
}
// Was gerade passiert - bewusst grob, Reihenfolge = Vorrang.
function fillerContext() {
  if (introPhase(sceneStep) || readyHoldActive()) return 'talk';
  const last = role => {
    for (let i = history.length - 1; i >= 0; i--) {
      const m = history[i];
      if (m.role === role && typeof m.content === 'string') return m.content;
    }
    return '';
  };
  const t = (last('assistant') + ' ' + last('user')).toLowerCase();
  if (/\b(ich komme|komm für mich|höhepunkt|orgasmus|spritz\w*|explodier\w*|abspritz\w*)\b/.test(t)) return 'climax';
  if (/\b(mund|lippen|zunge|lutsch\w*|saug\w*|blas\w*|leck\w*|schluck\w*)\b/.test(t)) return 'oral';
  if (/\b(hand|hände|händen|finger\w*|reib\w*|wichs\w*|runterhol\w*|umfass\w*|streichel\w*)\b/.test(t)) return 'hand';
  if (/\b(reite\w*|stoß\w*|stöß\w*|eindring\w*|in mir|in dich|in mich)\b/.test(t)) return 'sex';
  if (/\b(kuss|küss\w*|knutsch\w*)\b/.test(t)) return 'kiss';
  return 'talk';
}
function fillerSetFor(level) {
  const lv = level === null || level === undefined ? 1 : level;
  const c = fillerContext();
  if (c === 'talk') return 'talk' + lv;
  if (c === 'kiss' || c === 'climax') return c;
  return c + (lv >= 2 ? '2' : '1');
}
function fillersEnabled() {
  return localStorage.getItem('companion_fillers') === 'true';
}
const fillerUrls = new Map();
let fillerAudio = null, fillerTimer = null, fillerActive = false, fillerDone = null;

function fillerVoice(role) {
  const v = resolveVoice(role);
  if (!v.eleven) return null;
  return { voiceId: v.eleven, modelId: elevenModelFor(v.emotional) };
}
function fillerCacheKey(voiceId, modelId, text) {
  return 'filler_' + audioKey(voiceId, modelId, fillerSpoken(text, modelId));
}
// Gleiche Laute nicht mehrfach gleichzeitig bestellen - vorher startete jeder
// Takt eine neue bezahlte Anfrage, bis die erste fertig war.
const fillerInflight = new Map();
function fillerUrl(voiceId, modelId, rawText, fetchIfMissing) {
  const k = fillerCacheKey(voiceId, modelId, rawText) + (fetchIfMissing ? '|f' : '');
  if (fillerInflight.has(k)) return fillerInflight.get(k);
  const pr = fillerUrlRaw(voiceId, modelId, rawText, fetchIfMissing).finally(() => fillerInflight.delete(k));
  fillerInflight.set(k, pr);
  return pr;
}
async function fillerUrlRaw(voiceId, modelId, rawText, fetchIfMissing) {
  const text = fillerSpoken(rawText, modelId);
  const k = fillerCacheKey(voiceId, modelId, rawText);
  if (fillerUrls.has(k)) return fillerUrls.get(k);
  let blob = null;
  try { blob = await dbGet(STORE_AUDIO, k); } catch (e) { quietErr(e); }
  if (!blob && fetchIfMissing) {
    if (!/[\p{L}\p{N}]/u.test(stripAudioTags(text))) return null;
    const key = apiKeyFor('companion_elevenKey');
    if (!key) return null;
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
      method: 'POST',
      headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, model_id: modelId, voice_settings: isV3(modelId)
        ? { stability: 0.0, similarity_boost: 0.75 }
        : { stability: 0.3, similarity_boost: 0.75, style: 0.6, use_speaker_boost: true } }),
    });
    if (!res.ok) { convFailed(modelId, res.status, await errorDetail(res), voiceId); return null; }
    blob = await res.blob();
    dbPut(STORE_AUDIO, k, blob).catch(quietErr); audioMetaTouch(k);
  }
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  fillerUrls.set(k, url);
  return url;
}
// Im Hintergrund alle Laute der mitspielenden Figuren bereitlegen, einer nach
// dem anderen. Schon Gespeichertes kostet nichts.
let prewarmRunning = false;
async function prewarmFillers() {
  if (prewarmRunning || !fillersEnabled()) return;
  if ((localStorage.getItem('companion_ttsSource') || 'browser') !== 'elevenlabs') return;
  prewarmRunning = true;
  try {
    for (const c of aiCharacters().filter(c => !c.isNarrator)) {
      const fv = fillerVoice(c.name);
      if (!fv) continue;
      // Gesprächslaute zuerst - die braucht es am frühesten.
      for (const set of Object.keys(FILLER_SETS)) for (const t of FILLER_SETS[set]) {
        if (!fillersEnabled()) return;
        try { await fillerUrl(fv.voiceId, fv.modelId, t, true); } catch (e) { quietErr(e); }
      }
      for (const t of BARGE_SET.concat(isV3(fv.modelId) ? BREATH_IN.flat() : [])) { if (!fillersEnabled()) return; try { await fillerUrl(fv.voiceId, fv.modelId, t, true); } catch (e) { quietErr(e); } }
      if (typeof breathEnabled === 'function' && breathEnabled()) {
        for (const t of BREATH_SET) { try { await fillerUrl(fv.voiceId, fv.modelId, t, true); } catch (e) { quietErr(e); } }
      }
    }
  } finally { prewarmRunning = false; }
}
let lastFillerRole = null;
async function pickFiller(level) {
  const who = aiCharacters().filter(c => !c.isNarrator);
  if (!who.length) return null;
  // 5.06: Der Laut kommt von der, die gleich antwortet (zuletzt gesprochen bzw. angesprochen) - nicht von einer zufälligen
  const last = typeof window.__lastVoiceRole === 'string' ? who.find(x => x.name === window.__lastVoiceRole) : null;
  const c = (last && Math.random() < 0.8) ? last : who[Math.floor(Math.random() * who.length)];
  lastFillerRole = c.name;
  const fv = fillerVoice(c.name);
  if (!fv) return null;
  // 5.06: nicht zweimal hintereinander derselbe Laut - die letzten drei werden ausgelassen, solange es Auswahl gibt
  pickFiller.recent = pickFiller.recent || [];
  let list = FILLER_SETS[fillerSetFor(level)].slice().sort(() => Math.random() - 0.5);
  const fresh = list.filter(t => !pickFiller.recent.includes(t)); if (fresh.length) list = fresh.concat(list.filter(t => pickFiller.recent.includes(t)));
  pickFiller.recent = [list[0]].concat(pickFiller.recent).slice(0, 3);
  // Zuerst Gespeichertes - das spielt sofort.
  for (const t of list) {
    const u = await fillerUrl(fv.voiceId, fv.modelId, t, false);
    if (u) return u;
  }
  return fillerUrl(fv.voiceId, fv.modelId, list[0], true);
}
function startFillers(generation) {
  stopFillers(true);
  if (!fillersEnabled() || isMuted) return;
  if ((localStorage.getItem('companion_ttsSource') || 'browser') !== 'elevenlabs') return;
  fillerActive = true;
  let count = 0;
  const schedule = (delay) => {
    fillerTimer = setTimeout(async () => {
      if (!fillerActive || playbackGeneration !== generation || count >= 3) return;
      const lvl = currentMotionLevel();
      const url = await pickFiller(lvl).catch(() => null);
      if (!url || !fillerActive || playbackGeneration !== generation || isMuted) return;
      count += 1;
      const a = new Audio(url);
      a.volume = 0.85;
      routeAudio(a, 'filler', lastFillerRole, '');
      trackSpeaking(a);
      fillerAudio = a;
      fillerDone = new Promise(res => {
        a.onended = a.onerror = () => { if (fillerAudio === a) fillerAudio = null; res(); };
      });
      a.addEventListener('playing', () => { try { latFiller(); } catch (e) { quietErr(e); } }, { once: true });
      a.play().catch(() => { if (fillerAudio === a) fillerAudio = null; });
      await fillerDone;
      if (fillerActive) schedule(2500 + Math.random() * 2500);
    }, delay);
  };
  schedule(1200 + Math.random() * 600);
}
function stopFillers(hard) {
  fillerActive = false;
  clearTimeout(fillerTimer);
  if (hard && fillerAudio) { try { fillerAudio.pause(); } catch (e) { quietErr(e); } fillerAudio = null; }
}
// Vor der ersten Silbe der Antwort: keinen neuen Laut mehr, einen laufenden
// ausklingen lassen (höchstens 2,5 s), damit nichts abgehackt wirkt.
async function settleFillers() {
  fillerActive = false;
  clearTimeout(fillerTimer);
  const t0 = Date.now();
  // Füll-Laut kurz ausklingen lassen statt bis zu 2,5 s auf sein Ende zu warten - die Antwort ist schon da (W-5)
  if (fillerAudio && fillerDone) await Promise.race([fillerDone, new Promise(r => setTimeout(r, 450))]);
  if (fillerAudio) { const a = fillerAudio; const v0 = a.volume; for (let i = 1; i <= 5; i++) { try { a.volume = Math.max(0, v0 * (1 - i / 5)); } catch (e) { quietErr(e); } await new Promise(r => setTimeout(r, 40)); } try { a.pause(); a.volume = v0; } catch (e) { quietErr(e); } if (fillerAudio === a) fillerAudio = null; }
  return Date.now() - t0;
}

function speak(text, role) {
  if (isMuted) return Promise.resolve(); // skip TTS entirely - saves cloud costs too, not just silences it
  const source = localStorage.getItem('companion_ttsSource') || 'browser';
  if (source === 'elevenlabs') {
    return speakElevenLabs(text, role); // audio tags like [lacht] are understood by the v3 model
  } else {
    return speakBrowser(stripAudioTags(text), role); // Android's voice can't interpret tags, so strip them
  }
}

els.muteBtn.onclick = () => {
  isMuted = !isMuted;
  els.muteBtn.textContent = isMuted ? '🔇 Stumm' : '🔊 Ton an';
  els.muteBtn.className = 'pill ' + (isMuted ? 'off' : 'on');
  if (isMuted) { setAmbience(null); setMusic(null); } else { amb.key = null; updateAmbience(); }
  if (isMuted) {
    stopFillers(true);
    speechSynthesis.cancel(); // stop Android TTS if it's currently speaking
    if (currentElevenAudio) {
      currentElevenAudio.pause();
      currentElevenAudio.currentTime = 0;
      if (currentElevenResolve) { currentElevenResolve(); currentElevenResolve = null; } // unblock the beat loop
    }
  }
};

// A role is either 'narrator', 'character', or the name of an ensemble figure.
// Resolving all three in one place is what lets the ensemble mode reuse the
// entire speech path without any of it knowing that characters exist.
// 4.83: Akzent einer Figur aus ihrer (englischen) Stimmbeschreibung, etwa
// "speaks German with a light French accent" -> "French". Fehlt er, auch aus den
// Notizen ("Stammt aus Lyon" reicht nicht - dort zählt nur „französischer Akzent").
const ACCENT_DE = { französisch: 'French', russisch: 'Russian', italienisch: 'Italian', spanisch: 'Spanish', polnisch: 'Polish', schwedisch: 'Swedish', skandinavisch: 'Scandinavian', englisch: 'English', amerikanisch: 'American', britisch: 'British', ukrainisch: 'Ukrainian', türkisch: 'Turkish', brasilianisch: 'Brazilian', niederländisch: 'Dutch', tschechisch: 'Czech', wienerisch: 'Viennese', österreichisch: 'Austrian', bayerisch: 'Bavarian', schweizer: 'Swiss German', sächsisch: 'Saxon', kölsch: 'Cologne', berlinerisch: 'Berlin', schwäbisch: 'Swabian' };
function accentOf(v) {
  if (!v) return '';
  const en = String(v.voiceDescription || '').match(/\b((?:[A-Z][a-z]+)(?:[ -][A-Z][a-z]+)?)\s+(?:accent|dialect)\b/);
  if (en && !/^(German|Standard|No|Neutral|Foreign|Native)$/.test(en[1])) return en[1];
  const de = String(v.notes || '').toLowerCase().match(/(?<![a-zäöüß])([a-zäöü]+?)(?:e[nrs]?)?\s+(?:akzent|dialekt|einschlag)/);
  if (de) { const k = Object.keys(ACCENT_DE).find(x => de[1].startsWith(x.slice(0, -1)) || x.startsWith(de[1])); if (k) return ACCENT_DE[k]; }
  return '';
}
// Wie stark Akzente klingen sollen: leicht (wie bisher), deutlich, stark
function accentStrength() { const v = localStorage.getItem('companion_accentStrength'); return ['leicht', 'deutlich', 'stark'].includes(v) ? v : 'deutlich'; }
// Regieanweisung für v3/v4 - nur dort verstanden; der Erzähler bleibt neutral
function accentPrefix(role, modelId) {
  if (!isV3(modelId) || role === 'narrator' || voiceDynamicsBroken) return '';
  const st = accentStrength(); if (st === 'leicht') return '';
  let a = ''; try { a = resolveVoice(role).accent; } catch (e) { quietErr(e); }
  return a ? `[${st === 'stark' ? 'strong ' : ''}${a} accent] ` : '';
}
// 4.84: Fürs Protokoll - mit welchem Modell und welcher Anweisung eine Figur gerade spricht.
// Nur bei Änderung, damit es nicht jede Zeile wiederholt.
const voiceWhySeen = {};
function voiceWhy(role, modelId, prefix) {
  try {
    const tags = String(prefix || '').trim();
    const key = modelId + '|' + tags.replace(/\[(breathless|whispers|softly, breathy)\]\s*/g, '').trim();
    if (voiceWhySeen[role] === key) return; voiceWhySeen[role] = key;
    whyLog(`Stimme ${role === 'narrator' ? 'Erzähler' : role}: ${MODEL_NAMES[modelId] || modelId}${tags ? ', Anweisung ' + tags : ''}${resolveVoice(role).accent ? ' (Akzent ' + resolveVoice(role).accent + ', Stärke ' + accentStrength() + ')' : ''}`);
  } catch (e) { quietErr(e); }
}
function resolveVoice(role) {
  const fallback = { voice: '', eleven: '', pitch: 1.0, rate: 1.0, emotional: false };
  const fromVersion = (v) => ({
    voice: v.voice || '',
    eleven: v.elevenVoice || '',
    pitch: typeof v.pitch === 'number' ? v.pitch : 1.0,
    rate: typeof v.rate === 'number' ? v.rate : 1.0,
    emotional: !!v.emotional,
    accent: accentOf(v),
  });

  // 4.51: Die Empfangsdame hat ihre eigene Stimme und gehört nie zur Besetzung
  if (role === FOYER_ROLE) return Object.assign({}, fallback, { eleven: foyerVoiceId(), rate: 1.05, emotional: false });
  // A named speaker in the current cast is the common case.
  const named = (typeof characters !== 'undefined')
    ? characters.find(c => c.name && c.name === role)
    : null;
  if (named) return fromVersion(named);

  // The narrator is whichever figure was picked for the role.
  if (role === 'narrator') {
    const chosen = getFigure(localStorage.getItem('companion_narratorFigure') || '');
    const version = chosen ? latestVersion(chosen) : null;
    if (version) return fromVersion(version);
  }

  // Anything unattributed borrows the first non-user figure, so a stray line is
  // never silent.
  const first = (typeof characters !== 'undefined') ? characters.find(c => !c.isUser) : null;
  return first ? fromVersion(first) : fallback;
}

function speakBrowser(text, role, onStart, onBoundary, level) {
  const picked = Object.assign({}, resolveVoice(role));
  if (level !== null && level !== undefined) {
    picked.rate *= [0.93, 1, 1.1][level];
    picked.pitch *= [0.98, 1, 1.05][level];
  }
  return new Promise((resolve) => {
    const utter = new SpeechSynthesisUtterance(text);
    utter.onstart = () => { try { latHeard(); } catch (e) { quietErr(e); } if (onStart) onStart(); };
    if (onBoundary) utter.onboundary = (e) => onBoundary(e.charIndex || 0);
    utter.lang = (localStorage.getItem('companion_lang') === 'en') ? 'en-US' : 'de-DE';
    utter.pitch = picked.pitch;
    utter.rate = picked.rate;
    const voiceName = picked.voice;
    if (voiceName) {
      const match = speechSynthesis.getVoices().find(v => v.name === voiceName);
      if (match) utter.voice = match;
    }
    utter.onend = resolve;
    utter.onerror = resolve;
    speechSynthesis.speak(utter);
  });
}

// Fetching the audio and playing it are split apart on purpose: it lets the
// next piece be downloaded while the current one is still being spoken, which
// is what removes the silent gap between sentences. The request goes out the
// moment this is called - awaiting the returned object only waits for whatever
// is left.
// Satz davor und danach: damit Betonung und Tonfall über die Schnittstelle
// zwischen zwei Abschnitten weiterlaufen. v3 unterstützt das nicht - dort
// bleibt es weg.
// Die Erzählstimme klang flach: ohne "spricht emotional" lief sie mit der
// neutralsten Einstellung (Stabilität 0,5, kein Stil). Erzählen braucht Farbe -
// etwas weniger Stabilität, deutlich mehr Stil. Bei v3 die "natürliche" Stufe
// statt der ganz freien: lebendig, aber ohne auszubrechen.
function narratorVoiceSettings(role, modelId) {
  if (role !== 'narrator') return null;
  return isV3(modelId)
    ? { stability: 0.5, similarity_boost: 0.8 }
    : { stability: 0.35, similarity_boost: 0.75, style: 0.45, use_speaker_boost: true };
}

function continuityFields(ctx, modelId) {
  if (!ctx || isV3(modelId)) return {};
  const out = {};
  if (ctx.previous) out.previous_text = stripAudioTags(ctx.previous).slice(-500);
  if (ctx.next) out.next_text = stripAudioTags(ctx.next).slice(0, 500);
  return out;
}

function fetchElevenAudio(text, role, ctx) {
  const key = apiKeyFor('companion_elevenKey');
  const voiceId = resolveVoice(role).eleven;
  if (!key || !voiceId) return null;
  // Ein Abschnitt, der nach dem Entfernen der Klangmarken nichts Sprechbares
  // mehr enthält, wird von ElevenLabs mit 400 abgelehnt ("empty text"). Solche
  // Abschnitte sind still - das ist kein Fehler und braucht keine Meldung.
  // Ausnahme: nur Regieanweisungen wie "[schmatzt]". Die sollen hörbar sein,
  // also bekommt v3/v4 einen Laut zum Formen dazu - sonst blieb es still.
  text = soundableTagLine(text, resolveVoice(role).emotional || elevenModelChoice() !== 'classic');
  if (!/[\p{L}\p{N}]/u.test(stripAudioTags(text))) return null;

  // Emotional delivery is a property of the figure now: one character can sigh
  // and laugh while a narrator stays even, which was impossible with a single
  // switch for the whole app.
  const emotional = resolveVoice(role).emotional;
  const modelId = elevenModelFor(emotional);

  // v3 accepts only three discrete stability values (0.0 / 0.5 / 1.0) and
  // rejects anything in between with a 400, so the expressive setting has to be
  // the lowest of those rather than a freely chosen number. The older model
  // does take a continuous value plus a style weight.
  const voiceSettings = narratorVoiceSettings(role, modelId) || (isV3(modelId)
    ? { stability: 0.5, similarity_boost: 0.75 }  /* nicht 0,0 „Creative" - neigt zu doppelten Sätzen */
    : emotional
      ? { stability: 0.3, similarity_boost: 0.75, style: 0.6, use_speaker_boost: true }
      : { stability: 0.5, similarity_boost: 0.75 });

  // The streaming endpoint starts sending audio before the whole clip is
  // rendered, so the first sound arrives sooner. No latency parameter here:
  // it's deprecated and v3 refuses it.
  const level = ctx && ctx.level !== undefined ? ctx.level : currentMotionLevel();
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/stream`;
  const baseSettings = voiceSettings;
  const request = () => {
    // Geflüsterte Zeilen (nicht der Erzähler) werden wirklich geflüstert.
    const prefix = accentPrefix(role, modelId) + ((ctx && ctx.whisper && isV3(modelId) && role !== 'narrator') ? '[whispers] ' : dynamicPrefix(modelId, level));
    voiceWhy(role, modelId, prefix);
    return {
      text: prefix + text,
      settings: dynamicVoiceSettings(baseSettings, modelId, level),
      key: audioKey(voiceId, modelId, prefix + text) + (level !== null && !voiceDynamicsBroken ? '|L' + level + (voiceSoftNow() ? 'S' : '') : ''),
    };
  };

  return (async () => {
    let rq = request();
    const cacheKey = rq.key;
    if (audioCacheEnabled()) {
      try {
        const cached = await dbGet(STORE_AUDIO, cacheKey);
        if (cached) return URL.createObjectURL(cached);
      } catch (e) {
        // A cache miss must never block playback - fall through and fetch.
      }
    }

    const send = (r) => fetchWithRetry(url, {
      method: 'POST',
      headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({ text: r.text, model_id: modelId, voice_settings: r.settings }, continuityFields(ctx, modelId)))
    });
    let res = await send(rq);
    if (!res.ok && convFailed(modelId, res.status, await errorDetail(res), voiceId)) {
      const again = fetchElevenAudio(text, role, ctx);
      if (again) return again;
    }
    if (!res.ok && (res.status === 400 || res.status === 422) && level !== null && !voiceDynamicsBroken) {
      voiceDynamicsBroken = true;
      logEvent('msg', { role: 'system', text: 'ElevenLabs lehnt die Bewegungs-Anpassung der Stimme ab (' + res.status + ') - ab jetzt ohne.' });
      rq = request();
      res = await send(rq);
    }
    if (!res.ok) {
      // The status code alone says nothing useful - the body names the actual
      // offending field, which is the difference between a fix and a guess.
      let detail = '';
      try {
        const body = await res.json();
        detail = body?.detail?.message || body?.detail?.[0]?.msg || JSON.stringify(body).slice(0, 200);
      } catch (e) { /* body wasn't JSON */ }
      throw new Error('ElevenLabs ' + res.status + (detail ? ': ' + detail : ''));
    }
    // Live: schon abspielen, während ElevenLabs noch liefert (die ersten Daten kommen nach ~0,3 s, der ganze
    // Clip erst nach ~1 s) - über MediaSource. Geht das nicht, wie bisher erst den ganzen Clip laden.
    if (ctx && ctx.stream && res.body && typeof MediaSource !== 'undefined' && MediaSource.isTypeSupported('audio/mpeg') && localStorage.getItem('companion_ttsStream') !== 'false' && !elevenStreamBroken) {
      try { return elevenStreamUrl(res, rq.key); } catch (e) { elevenStreamBroken = true; }
    }
    // Bricht das Netz mitten im Herunterladen ab, wartete die Antwort sonst minutenlang
    const blob = await Promise.race([res.blob(), new Promise((_, rej) => setTimeout(() => rej(new Error('Stimme kam nicht vollständig an (Netz)')), 30000))]);
    if (audioCacheEnabled()) dbPut(STORE_AUDIO, rq.key, blob).catch(quietErr);
    return URL.createObjectURL(blob);
  })();
}

let elevenStreamBroken = false;
function elevenStreamUrl(res, cacheKey) {
  const ms = new MediaSource(), url = URL.createObjectURL(ms), parts = []; let fertig; clipBlobs.set(url, new Promise(r => { fertig = r; }));
  ms.addEventListener('sourceopen', async () => {
    let sb; try { sb = ms.addSourceBuffer('audio/mpeg'); } catch (e) { elevenStreamBroken = true; fertig(null); try { ms.endOfStream('decode'); } catch (e2) { quietErr(e2); } return; }
    const rd = res.body.getReader(), until = () => new Promise(r => { if (!sb.updating) r(); else sb.addEventListener('updateend', r, { once: true }); });
    // 5.41: 30 s ohne Daten = abgebrochen. Vorher galten 30 s insgesamt, und das halbe Stück wurde als ganzes gespeichert.
    let stall = 0, cut = false; const watch = () => { clearTimeout(stall); stall = setTimeout(() => { cut = true; try { rd.cancel(); } catch (e) { quietErr(e); } }, 30000); };
    watch();
    try {
      for (;;) { const { done, value } = await rd.read(); if (done) break; watch(); parts.push(value); await until(); sb.appendBuffer(value); }
      await until(); clearTimeout(stall); if (ms.readyState === 'open') ms.endOfStream(); fertig(cut ? null : new Blob(parts, { type: 'audio/mpeg' }));
      if (!cut && audioCacheEnabled() && parts.length) dbPut(STORE_AUDIO, cacheKey, new Blob(parts, { type: 'audio/mpeg' })).catch(quietErr);
    } catch (e) { clearTimeout(stall); fertig(null); try { if (ms.readyState === 'open') ms.endOfStream('network'); } catch (e2) { quietErr(e2); } }
  }, { once: true });
  return { url, streaming: true };
}

// Lets a voice be heard before it is assigned. Deliberately uses the same
// settings path as real playback, so what you hear in the preview is what the
// scene will sound like - a sample rendered with different parameters would be
// misleading.
let previewAudio = null;

// ElevenLabs ships a ready-made preview clip with every voice. Using it costs
// nothing at all, which matters when you are clicking through twenty voices -
// synthesising each one would burn credits just to browse.
function voicePreviewUrl(voiceId) {
  const entry = elevenVoiceCache.find(v => v.voice_id === voiceId);
  return entry && entry.preview_url ? entry.preview_url : '';
}

function playPreviewUrl(url) {
  if (previewAudio) { try { previewAudio.pause(); } catch (e) { quietErr(e); } }
  const audio = new Audio(url);
  previewAudio = audio;
  audio.play().catch(() => addMsg('system', 'Hörprobe konnte nicht abgespielt werden.'));
}

// The emotional sample is the paid one, and deliberately so: it is the only way
// to hear how a voice handles laughing, sighing and breathing, which is exactly
// what the ready-made clip never shows.
async function previewVoiceEmotional(voiceId) {
  const key = apiKeyFor('companion_elevenKey');
  if (!key) { addMsg('system', 'Bitte zuerst einen ElevenLabs-Schlüssel eintragen.'); return; }
  if (!voiceId) { addMsg('system', 'Für diese Figur ist noch keine ElevenLabs-Stimme gewählt.'); return; }
  const sample = '[lacht leise] Da bist du ja. [seufzt] Ich hab gewartet. '
    + '[flüstert] Komm näher. [atmet schwer] Ja... genau so. [stöhnt leise] Bleib da.';
  return previewVoice(voiceId, sample);
}

async function previewVoice(voiceId, customText, modelOverride) {   // 4.97: modelOverride für den Vergleich v4 / v4 Turbo
  const key = apiKeyFor('companion_elevenKey');
  if (!key) { addMsg('system', 'Bitte zuerst einen ElevenLabs-Schlüssel eintragen.'); return; }
  if (!voiceId) { addMsg('system', 'Für diese Figur ist noch keine ElevenLabs-Stimme gewählt.'); return; }

  if (previewAudio) { try { previewAudio.pause(); } catch (e) { quietErr(e); } previewAudio = null; }

  const emotional = true; // a preview is there to show the range
  const modelId = modelOverride || 'eleven_v3';
  const sample = customText
    || 'Hallo. So klinge ich, wenn ich ruhig spreche - und so, wenn es etwas lebhafter wird.';

  try {
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/stream`, {
      method: 'POST',
      headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: sample,
        model_id: modelId,
        voice_settings: modelId === 'eleven_v3'
          ? { stability: 0.5, similarity_boost: 0.75 }  /* nicht 0,0 „Creative" - neigt zu doppelten Sätzen */
          : { stability: 0.5, similarity_boost: 0.75 }
      })
    });
    if (!res.ok) {
      let detail = '';
      try {
        const body = await res.json();
        detail = body?.detail?.message || JSON.stringify(body).slice(0, 160);
      } catch (e) { quietErr(e); }
      throw new Error(res.status + (detail ? ': ' + detail : ''));
    }
    const url = URL.createObjectURL(await res.blob());
    const audio = new Audio(url);
    previewAudio = audio;
    await new Promise(res => { audio.onended = () => { URL.revokeObjectURL(url); res(); }; audio.onerror = res; audio.play().catch(res); });
  } catch (err) {
    addMsg('system', 'Probe fehlgeschlagen: ' + err.message); showToast('Hörprobe fehlgeschlagen: ' + err.message, true);
  }
}

function makePreviewButton(getVoiceId) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn-secondary';
  btn.textContent = '▶ Hörprobe';
  btn.style.cssText = 'font-size:13px; padding:9px 12px;';
  btn.onclick = () => playAnyPreview(getVoiceId());
  return btn;
}

// Wann welche Stelle eines Textes gesprochen wird. Mit Zeitstempeln von
// ElevenLabs aufs Zeichen genau, sonst anteilig über die Länge geschätzt -
// Klangmarken wie [seufzt] zählen dabei nicht als gesprochene Zeichen.
function makeTimeline(text, durationMs, starts) {
  const full = String(text || '');
  const spoken = Math.max(1, stripAudioTags(full).length);
  return {
    exact: !!(starts && starts.length),
    reach: null,   // wird von scheduleCues gesetzt; die Android-Stimme meldet gesprochene Stellen
    spokenPos: (pos) => stripAudioTags(full.slice(0, pos)).length,
    timeAt(pos) {
      if (starts && starts.length) {
        const k = Math.max(0, Math.min(starts.length - 1, pos));
        return Math.round((Number(starts[k]) || 0) * 1000);
      }
      return Math.round((stripAudioTags(full.slice(0, pos)).length / spoken) * durationMs);
    },
  };
}

let cueTimers = [];
function clearCueTimers() {
  cueTimers.forEach(clearTimeout);
  cueTimers = [];
}

function sigLocked(num, isStop, label) {
  if (num !== 1 || isStop || Date.now() >= sigLockUntil) return false;
  logEvent('msg', { role: 'system', text: `Gerät 1: ${label || 'Bewegung'} übersprungen - ihr Markenzeichen läuft noch ${Math.ceil((sigLockUntil - Date.now()) / 1000)} s` }); return true;
}
// 3.84: Ruhige Zone in Gruppen. Sprechen mehrere Figuren kurz hintereinander, setzte jede ihren eigenen Bereich - die Hülse
// sprang alle paar Sekunden zwischen oben und Mitte. Jetzt bleibt der Bereich liegen und wandert höchstens ein Stück
// (120 von 999) je Figurenwechsel; Tempo und Art bringt jede Figur weiter selbst mit.
const motionZone = { mid: null, at: 0, who: '' };
function zoneGroupActive() { try { return (typeof characters !== 'undefined' ? characters : []).filter(c => !c.isUser && !c.isNarrator).length >= 2 && localStorage.getItem('companion_zoneCalm') !== '0'; } catch (e) { return false; } }
function zoneShift(mid, num) {
  if (num !== 1 || !Number.isFinite(mid)) return 0;
  const now = Date.now(), who = motionTint.who || '';
  let d = 0;
  if (zoneGroupActive() && motionZone.mid != null && now - motionZone.at < 25000 && who && motionZone.who && who !== motionZone.who) {
    const want = mid - motionZone.mid; d = Math.max(-120, Math.min(120, want)) - want;
  }
  motionZone.mid = mid + d; motionZone.at = now; motionZone.who = who || motionZone.who; return Math.round(d);
}
function zoneDampMotion(m, num) {
  if (!m || !Number.isFinite(m.low) || !Number.isFinite(m.high) || m.texture === 'stop') return m;
  const d = zoneShift((m.low + m.high) / 2, num); if (!d) return m;
  const len = m.high - m.low, mid = Math.max(len / 2, Math.min(999 - len / 2, (m.low + m.high) / 2 + d));
  return Object.assign({}, m, { low: Math.round(mid - len / 2), high: Math.round(mid + len / 2) });
}
function applyCue(num, cue) {
  const dev = num === 2 ? device2 : device1;
  if (!cue) return;
  if (cue.kind === 'edge' && welleStumm()) return;
  if (cue.kind === 'edge') { logEvent('msg', { role: 'system', text: edgeCommand(cue.inner) ? 'Edge/Welle: ' + cue.inner : 'Edge/Welle: Anweisung nicht verstanden: ' + cue.inner }); return; }
  if (cue.kind === 'invite') { try { hsInvite(); } catch (e) { quietErr(e); } return; }
  if (cue.kind === 'anchor') { if (num === 1) applyAnchor(cue); return; }
  if (cue.kind === 'item') { applyMotionItem(num, cue.item); return; }
  const isSig = cue.kind === 'seq' && /sigref|duettref/.test(JSON.stringify(cue.steps || []));
  if (!isSig && sigLocked(num, cue.kind !== 'seq' && cue.motion && cue.motion.texture === 'stop', cue.label)) return;
  if (cue.kind === 'seq') {
    dev.runSequence(cue.steps); livelyNote(num, null);   // 3.94: ausdrückliche Folge nicht mehr verschieben
    logEvent('msg', { role: 'system', text: `Gerät ${num} Folge: ${cue.label}` });
    const sum = cueSummary(cue);
    if (sum) logMotionChoice(num, sum);
  } else {
    const mo = cue.motion;   // 3.94: ausdrücklicher Marker - Färbung/Zone verschieben ihn nicht mehr
    dev.setMotion(mo); livelyNote(num, mo);
    logMotionChoice(num, mo);
  }
}

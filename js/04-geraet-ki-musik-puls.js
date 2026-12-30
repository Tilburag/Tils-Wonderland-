// ---------- 3.94: Das Gerät folgt den Worten ----------
// Sagt eine Figur „hoch", „zur Spitze", „runter", „zum Schaft", „langsam",
// „schneller" oder „warte", fährt das Gerät genau bei diesem Wort dorthin bzw.
// ändert das Tempo - unabhängig davon, ob die KI einen Marker gesetzt hat.
// Hat sie an der Stelle selbst einen gesetzt, gilt ihrer.
function wordAnchorsOn() { return localStorage.getItem('companion_wordAnchors') !== '0'; }
// ---------- 4.75: Gerät im Takt der Stimme ----------
// Stöhnen, Keuchen, ein Aufschrei oder ein ausgerufenes „Jetzt!“ setzen einen kurzen, tiefen Akzent; ein tiefer
// Atemzug wird zu einem langsamen, langen Zug. Danach läuft die bisherige Bewegung weiter. Steht das Gerät
// (Pause, Bereitmachen, Stillhalten), passiert nichts - ein Akzent startet nie eine Bewegung aus dem Stand.
const ACCENT_RE = /\[(?:stöhnt(?: laut| auf| lustvoll| mit vollem mund)?|keucht(?: auf)?|schnappt nach luft|schreit(?: auf| lustvoll)?|ruft laut)\]|\b(?:jetzt|ja|tiefer|fester|komm|genau da)!/gi;
const BREATH_TAG_RE = /\[(?:atmet (?:tief|schwer)(?: ein| aus)?|holt tief luft|seufzt tief)\]/gi;
function addVoiceAccents(pieces) {
  if (!voiceAccentsOn()) return 0;
  let added = 0;
  pieces.forEach(p => {
    if (!p || !p.text || p.silent) return;
    const text = String(p.text);
    const found = [];
    ACCENT_RE.lastIndex = 0; let m;
    while ((m = ACCENT_RE.exec(text))) found.push({ at: m.index, what: 'accent', word: m[0] });
    BREATH_TAG_RE.lastIndex = 0;
    while ((m = BREATH_TAG_RE.exec(text))) found.push({ at: m.index, what: 'breath', word: m[0] });
    found.sort((a, b) => a.at - b.at);
    let lastAt = -999, n = 0;
    found.forEach(f => {
      if (n >= 3 || f.at - lastAt < 50) return;
      // eigene Marker der KI und Wortanker in der Nähe gehen vor
      if ((p.cues || []).some(c => Math.abs(c.at - f.at) <= 30)) return;
      p.cues = (p.cues || []).concat([{ at: f.at, cue: { kind: 'anchor', what: f.what, word: f.word.replace(/[\[\]!]/g, ''), slow: false, label: 'Stimme „' + f.word + '"' } }]);
      lastAt = f.at; n++; added++;
    });
    if (p.cues) p.cues.sort((a, b) => a.at - b.at);
  });
  if (added) logEvent('msg', { role: 'system', text: `Gerät im Takt der Stimme: ${added} Akzent(e) eingeplant.` });
  return added;
}
// Positiv = Gerät früher, negativ = Gerät später als die berechnete Stelle.
// 5.07: Abgleich messen - Klick im Kopfhörer und Ruck am Gerät zur selben Zeit; du schiebst den Regler, bis beides
// zusammenfällt. Forschungsbericht: ein Versatz beim Einsetzen fällt ab etwa 50 ms auf, Ton zuerst eher als Haptik zuerst.
function leadCalOpen() {
  let m = document.getElementById('leadCalModal');
  if (!m) {
    m = document.createElement('div'); m.id = 'leadCalModal'; m.className = 'modal-backdrop';
    m.style.cssText = 'position:fixed; inset:0; z-index:9000; background:rgba(0,0,0,0.6); display:flex; align-items:center; justify-content:center; padding:16px;';
    m.innerHTML = `<div class="sheet" style="max-width:460px; width:100%; background:var(--bg-panel, #222); border-radius:18px; padding:18px;">
      <h3 style="margin:0 0 8px;">🎯 Abgleich Gerät ↔ Stimme</h3>
      <p class="hint" style="margin:0 0 10px;">Kopfhörer auf, Gerät verbunden. Tippe „▶ Probe": Du hörst drei Klicks, und das Gerät macht bei jedem einen kurzen Ruck. Schieb den Regler, bis Klick und Ruck <b>genau gleichzeitig</b> kommen, dann „Übernehmen".</p>
      <div style="display:flex; justify-content:space-between; font-size:12.5px;"><span>Gerät später</span><b class="lc-val">0 ms</b><span>Gerät früher</span></div>
      <input type="range" class="lc-range" min="-500" max="300" step="20" value="0" style="width:100%;">
      <div class="btn-row" style="margin-top:12px; display:flex; gap:8px;"><button type="button" class="btn-secondary lc-play" style="flex:1;">▶ Probe</button><button type="button" class="btn-primary lc-save" style="flex:1;">Übernehmen</button></div>
      <button type="button" class="btn-secondary lc-close" style="width:100%; margin-top:8px;">Schließen</button>
      <p class="hint lc-status" style="margin:8px 0 0;"></p></div>`;
    document.body.appendChild(m);
    const r = m.querySelector('.lc-range'), v = m.querySelector('.lc-val'), st = m.querySelector('.lc-status');
    const show = () => { const n = +r.value; v.textContent = n === 0 ? 'gleichzeitig' : n < 0 ? `Gerät ${-n} ms später` : `Gerät ${n} ms früher`; };
    r.oninput = show;
    m.querySelector('.lc-close').onclick = () => { m.style.display = 'none'; };
    m.querySelector('.lc-save').onclick = () => {
      const n = String(+r.value); safeSet('companion_motionLead', n);
      const sel = document.getElementById('d1lead');
      if (sel) { if (![...sel.options].some(o => o.value === n)) { const o = document.createElement('option'); o.value = n; o.textContent = `gemessen: ${+n === 0 ? 'gleichzeitig' : +n < 0 ? 'Gerät ' + (-n) + ' ms später' : 'Gerät ' + n + ' ms früher'}`; sel.appendChild(o); } sel.value = n; }
      logEvent('msg', { role: 'system', text: `🎯 Abgleich Gerät ↔ Stimme gemessen: ${n} ms` });
      showToast('Abgleich gespeichert'); m.style.display = 'none';
    };
    m.querySelector('.lc-play').onclick = async (ev) => {
      const btn = ev.currentTarget; if (btn.disabled) return;
      if (!device1.isConnected()) { st.textContent = 'Gerät 1 ist nicht verbunden - erst verbinden.'; return; }
      btn.disabled = true; st.textContent = 'Läuft …';
      try {
        const AC = window.AudioContext || window.webkitAudioContext; const ac = leadCalOpen.ac || (leadCalOpen.ac = new AC());
        if (ac.state === 'suspended') await ac.resume();
        const L = device1.limits(), lo = Math.round(L.minPos + (L.maxPos - L.minPos) * 0.3), hi = Math.round(L.minPos + (L.maxPos - L.minPos) * 0.7);
        device1.setMotion({ texture: 'stop' }); device1.passMove(lo, 400); await new Promise(res => setTimeout(res, 700));
        const lead = +r.value, t0 = ac.currentTime + 0.6;
        for (let k = 0; k < 3; k++) {
          const at = t0 + k * 1.2;
          const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 1500; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.6, at + 0.004); g.gain.exponentialRampToValueAtTime(0.001, at + 0.06);
          o.connect(g).connect(ac.destination); o.start(at); o.stop(at + 0.08);
          const ms = (at - ac.currentTime) * 1000 - lead;
          setTimeout(() => { try { device1.passMove(hi, 90); setTimeout(() => device1.passMove(lo, 250), 160); } catch (e) { quietErr(e); } }, Math.max(0, ms));
        }
        await new Promise(res => setTimeout(res, 4200));
        st.textContent = 'Fertig. Kam der Ruck zu spät, den Regler nach rechts („früher") schieben, sonst nach links.';
      } catch (e) { st.textContent = 'Fehler: ' + e.message; quietErr(e); }
      finally { btn.disabled = false; }
    };
  }
  const cur = parseInt(localStorage.getItem('companion_motionLead') || '', 10);
  const r = m.querySelector('.lc-range'); r.value = String(Number.isFinite(cur) ? cur : motionLeadMs()); r.oninput();
  m.style.display = 'flex';
}
document.addEventListener('click', (e) => { if (e.target && e.target.id === 'leadCalBtn') leadCalOpen(); });
function motionLeadMs() {
  const v = localStorage.getItem('companion_motionLead') || 'auto';
  if (v === 'auto') { try { return btMicPresent() ? -200 : 0; } catch (e) { return 0; } }
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? Math.max(-800, Math.min(800, n)) : 0;
}
const ANCHOR_VERBS = '(?:zieh|gleit|fahr|schieb|leck|wander|streich|saug|rutsch|reib|wichs|pump|drück|bewegt|bewege)';
const ANCHOR_WORDS = [
  { kind: 'up', re: new RegExp('(?<![\\p{L}])(?:(?:hoch|rauf|hinauf|herauf)(?:' + ANCHOR_VERBS + '\\p{L}*)?|nach oben|bis (?:ganz )?oben|ganz oben|zur spitze|an der spitze|an die spitze|bis zur spitze|um die spitze|deine spitze|die eichel|deine eichel|der eichel|an der eichel)(?![\\p{L}])', 'giu') },
  { kind: 'down', re: new RegExp('(?<![\\p{L}])(?:(?:runter|hinunter|herunter|hinab)(?:' + ANCHOR_VERBS + '\\p{L}*)?|nach unten|bis (?:ganz )?unten|ganz unten|zum schaft|am schaft|den schaft|deinen schaft|zur wurzel|an der wurzel|zum ansatz|bis zum ansatz|bis zum anschlag|ganz tief|ganz rein|ganz hinein|bis zu den eiern|zu den eiern|an den eiern|deine eier|deinen eiern)(?![\\p{L}])', 'giu') },
  { kind: 'mid', re: new RegExp('(?<![\\p{L}])(?:in der mitte|zur mitte|bis zur mitte)(?![\\p{L}])', 'giu') },
  { kind: 'slow', re: new RegExp('(?<![\\p{L}])(?:ganz langsam|quälend langsam|langsamer|langsam|gemächlich|sachte)(?![\\p{L}])', 'giu') },
  { kind: 'fast', re: new RegExp('(?<![\\p{L}])(?:immer schneller|schneller|ganz schnell|härter)(?![\\p{L}])', 'giu') },
  { kind: 'wait', re: new RegExp('(?<![\\p{L}])(?:warte|wart mal|halt still|halt ganz still|stillhalten|nicht bewegen|beweg dich nicht|innehalten|halte inne)(?![\\p{L}])', 'giu') },
];
const SLOW_RE = /(?<![\p{L}])(?:ganz langsam|quälend langsam|langsamer|langsam|gemächlich|sachte|zärtlich|sanft)(?![\p{L}])/iu;
// Steht „langsam" direkt hinter einem Marker, der schnell ist, wird er gebremst.
function slowCue(cue) {
  const capOsc = st => st.texture === 'tremor' ? Object.assign({}, st, { bpm: Math.min(st.bpm, 60) }) : Object.assign({}, st, { bpm: Math.min(st.bpm, 32), texture: st.texture === 'pulse' ? 'sine' : st.texture });
  if (cue.kind === 'state' && cue.motion && Number.isFinite(cue.motion.bpm)) return Object.assign({}, cue, { motion: capOsc(cue.motion) });
  if (cue.kind === 'seq' && Array.isArray(cue.steps)) return Object.assign({}, cue, { steps: cue.steps.map(st => st.type === 'osc' ? capOsc(st) : st.type === 'move' ? Object.assign({}, st, { ms: Math.max(st.ms, 1600) }) : st) });
  return cue;
}
function addWordAnchors(pieces) {
  if (!wordAnchorsOn()) return 0;
  let added = 0, slowed = 0;
  pieces.forEach(p => {
    if (!p || !p.text || p.silent) return;
    const text = String(p.text);
    const own = (p.cues || []).filter(c => c.cue && c.cue.kind !== 'anchor');
    // Tempo der KI-Marker gegen „langsam" im Satz dahinter prüfen
    own.forEach(c => { const after = text.slice(c.at, c.at + 90); if (SLOW_RE.test(after)) { const nc = slowCue(c.cue); if (nc !== c.cue) { c.cue = nc; slowed++; } } });
    const found = [];
    ANCHOR_WORDS.forEach(w => { w.re.lastIndex = 0; let m; while ((m = w.re.exec(text))) found.push({ at: m.index, kind: w.kind, word: m[0] }); });
    found.sort((a, b) => a.at - b.at);
    let lastKind = '', lastAt = -999;
    found.forEach(f => {
      // eigener Marker der KI kurz davor oder an derselben Stelle: der gilt
      if (own.some(c => c.at >= f.at - 35 && c.at <= f.at + 4)) return;
      // „hoch … bis zur Spitze" ist eine Fahrt, nicht zwei
      if (f.kind === lastKind && f.at - lastAt < 60) return;
      const slow = SLOW_RE.test(text.slice(Math.max(0, f.at - 50), f.at + 50));
      p.cues = (p.cues || []).concat([{ at: f.at, cue: { kind: 'anchor', what: f.kind, word: f.word, slow, label: 'Wort „' + f.word + '"' } }]);
      lastKind = f.kind; lastAt = f.at; added++;
    });
    if (p.cues) p.cues.sort((a, b) => a.at - b.at);
  });
  // 5.21: Edge/Welle folgt den Körperstellen, von denen gerade gesprochen wird
  let zoned = 0;
  try {
    if (typeof edgeConnected === 'function' && edgeConnected()) pieces.forEach(p => {
      if (!p || !p.text || p.silent) return;
      const text = String(p.text);
      edgeZoneCues(text).forEach(z => {
        const near = text.slice(Math.max(0, z.at - 60), z.at + 60);
        const amp = /(?<![\p{L}])(?:sanft|zart|leicht|zärtlich|sachte|vorsichtig)(?![\p{L}])/iu.test(near) ? 0.45 : /(?<![\p{L}])(?:fest|fester|hart|härter|heftig|tief|stark|kräftig)(?![\p{L}])/iu.test(near) ? 1 : 0.75;
        p.cues = (p.cues || []).concat([{ at: z.at, cue: { kind: 'anchor', what: 'zone', zone: z.zone, word: z.word, amp, label: 'Stelle „' + z.word + '"' } }]); zoned++;
      });
      // 5.58: „schiebt … hinein" / „zieht … heraus" - der Puls läuft im selben Moment nach innen bzw. nach außen
      w7WordCues(text).forEach(z => {
        if ((p.cues || []).some(c => c.cue && c.cue.kind === 'edge' && Math.abs(c.at - z.at) < 90)) return;   // die Figur hat hier selbst etwas gesetzt
        const near = text.slice(Math.max(0, z.at - 50), z.at + z.word.length + 40);
        p.cues = (p.cues || []).filter(c => !(c.cue && c.cue.what === 'zone' && Math.abs(c.at - z.at) < 60)).concat([{ at: z.at, cue: { kind: 'anchor', what: 'sweep', zone: z.dir, word: z.word, slow: SLOW_RE.test(near), amp: /(?<![\p{L}])(?:sanft|zart|vorsichtig)/iu.test(near) ? 0.5 : /(?<![\p{L}])(?:fest|hart|tief|heftig)/iu.test(near) ? 1 : 0.8, label: 'Worte „' + z.word + '"' } }]); zoned++;
      });
      if (p.cues) p.cues.sort((a, b) => a.at - b.at);
    });
  } catch (e) { quietErr(e); }
  if (added || slowed || zoned) logEvent('msg', { role: 'system', text: `Gerät folgt den Worten: ${added} Stelle(n)${slowed ? `, ${slowed} Marker an „langsam" angepasst` : ''}${zoned ? `, Edge/Welle: ${zoned} Körperstelle(n)` : ''}.` });
  return added;
}
function applyAnchor(cue) {
  if (cue.what === 'sweep') { try { w7Word(cue); } catch (e) { quietErr(e); } return; }
  if (cue.what === 'accent') { try { w7Akzent('zusammenlaufen', 700, 0.9, true); } catch (e) { quietErr(e); } }
  if (cue.what === 'zone') { try { edgeZone(cue); } catch (e) { quietErr(e); } return; }
  const dev = device1;
  if (sigLocked(1, false, cue.label)) return;
  const st = dev.getState() || {};
  let low = Number.isFinite(st.low) ? st.low : 300, high = Number.isFinite(st.high) ? st.high : 700;
  // Mitten in einer Fahrt steht der Zustand auf einem Punkt (25-25) - dann einen echten Hub darum legen
  if (high - low < 60) { const c = (low + high) / 2; low = Math.round(Math.max(0, Math.min(999 - 300, c - 150))); high = low + 300; }
  let bpm = Number(st.bpm) || 0, tex = st.texture || 'smooth';
  const idle = tex === 'stop' || tex === 'hold' || bpm <= 0;
  if (idle && Date.now() - (quickRep.stopAt || 0) < 45000) return;   // 5.40: Til hat gerade „Stopp" gesagt - ein einzelnes Wort startet das Gerät nicht wieder
  if (idle) { bpm = cue.slow ? 16 : 26; tex = 'sine'; }
  if (tex === 'tremor' || tex === 'zitterhub' || tex === 'wellenhub') tex = 'sine';
  if (cue.slow) { bpm = Math.min(bpm, 30); if (tex === 'pulse') tex = 'sine'; }
  const mid = (low + high) / 2;
  let what = '';
  if (cue.what === 'up' || cue.what === 'down' || cue.what === 'mid') {
    const len = Math.max(160, Math.min(cue.slow ? 300 : 420, high - low));
    const target = cue.what === 'up' ? 975 : cue.what === 'down' ? 25 : 500;
    // schon dort: nichts neu anfahren
    if ((cue.what === 'up' && mid > 999 - len * 0.75) || (cue.what === 'down' && mid < len * 0.75) || (cue.what === 'mid' && Math.abs(mid - 500) < 80)) return;
    const zlo = cue.what === 'up' ? 999 - len : cue.what === 'down' ? 0 : Math.round(500 - len / 2);
    const zhi = zlo + len;
    const from = cue.what === 'up' ? low : cue.what === 'down' ? high : mid;
    const ms = Math.round(Math.max(350, Math.min(4500, Math.abs(target - from) / 999 * (cue.slow ? 3200 : 1300))));
    dev.runSequence([{ type: 'move', to: target, ms, ease: 'sine' }, { type: 'osc', low: zlo, high: zhi, bpm, texture: tex === 'pulse' ? 'pulse' : (cue.slow ? 'sine' : tex), ms: 0 }]);
    what = (cue.what === 'up' ? 'nach oben' : cue.what === 'down' ? 'nach unten' : 'zur Mitte') + ` in ${(ms / 1000).toFixed(1)} s, dann ${zlo}-${zhi}@${bpm}`;
  } else if (cue.what === 'slow') {
    if (!idle && bpm >= (Number(st.bpm) || 0) && st.texture !== 'tremor') return;   // war schon langsam
    dev.setMotion({ low, high, bpm, texture: tex });
    what = `langsamer: ${low}-${high}@${bpm}`;
  } else if (cue.what === 'fast') {
    const nb = idle ? 60 : Math.min(MOTION_LIMITS.maxBpm, Math.round(Math.max(bpm * 1.35, bpm + 15)));
    dev.setMotion({ low, high, bpm: nb, texture: tex });
    what = `schneller: ${bpm} → ${nb}`;
  } else if (cue.what === 'wait') {
    if (idle) return;
    dev.runSequence([{ type: 'hold', ms: 1800 }, { type: 'osc', low, high, bpm, texture: tex, ms: 0 }]);
    what = 'kurz innehalten';
  } else if (cue.what === 'accent' || cue.what === 'breath') {
    // 4.75: nur auf eine laufende Bewegung, höchstens alle 2,5 s
    if (idle || Date.now() - (applyAnchor.accentAt || 0) < 2500) return;
    applyAnchor.accentAt = Date.now();
    if (cue.what === 'accent') {
      const deep = Math.max(0, low - 40);
      const ms = Math.max(160, Math.min(320, Math.round((high - deep) / 999 * 380)));
      dev.runSequence([{ type: 'move', to: deep, ms, ease: 'sine' }, { type: 'hold', ms: 120 }, { type: 'osc', low, high, bpm, texture: tex, ms: 0 }]);
      what = `tiefer Akzent (auf ${deep} in ${ms} ms), dann weiter`;
    } else {
      dev.runSequence([{ type: 'move', to: Math.min(999, high + 40), ms: 1500, ease: 'sine' }, { type: 'move', to: Math.max(0, low - 20), ms: 1800, ease: 'sine' }, { type: 'osc', low, high, bpm, texture: tex, ms: 0 }]);
      what = 'ein langer Zug mit dem Atem, dann weiter';
    }
  }
  if (what) logEvent('msg', { role: 'system', text: `Gerät 1 folgt dem Wort „${cue.word}": ${what}` });
}

// Startet jeden Marker in dem Moment, in dem die Worte dahinter gesprochen
// werden. isValid prüft, ob die Wiedergabe noch dieselbe ist.
// Rückgabe: flush() startet am Ende des Stücks, was noch aussteht - bei der
// geschätzten Zeitachse kann die Stimme schneller fertig sein als gedacht, und
// dann gehört der Rest nicht in das nächste Stück hinein.
function scheduleCues(cues, timeline, isValid) {
  const list = (cues || []).map(c => ({ c, fired: false, timer: null }));
  const lead = motionLeadMs();
  const fire = (item) => {
    if (item.fired) return;
    item.fired = true;
    clearTimeout(item.timer);
    if (isValid()) applyCue(1, item.c.cue);
  };
  list.forEach(item => {
    item.timer = setTimeout(() => fire(item), Math.max(0, timeline.timeAt(item.c.at) - lead));
    cueTimers.push(item.timer);
  });
  // Ohne Zeitstempel: meldet die Stimme, wo sie gerade ist, gilt das vor der Schätzung.
  if (!timeline.exact) timeline.reach = (spoken) => list.forEach(item => { if (timeline.spokenPos(item.c.at) <= spoken) fire(item); });
  return { flush: () => list.forEach(fire) };
}

function hasMidCues(cues) {
  return Array.isArray(cues) && cues.some(c => c.at > 0);
}

// Wie fetchElevenAudio, aber mit Zeitstempeln pro Zeichen. Nur für Stücke,
// in denen ein Marker mitten im Satz steht - der Umweg über die Zeitstempel
// braucht die ganze Antwort am Stück statt gestreamt.
function fetchElevenAudioTimed(text, role, ctx) {
  const key = apiKeyFor('companion_elevenKey');
  const voiceId = resolveVoice(role).eleven;
  if (!key || !voiceId) return null;
  text = soundableTagLine(text, resolveVoice(role).emotional || elevenModelChoice() !== 'classic');
  if (!/[\p{L}\p{N}]/u.test(stripAudioTags(text))) return null;
  const emotional = resolveVoice(role).emotional;
  const modelId = elevenModelFor(emotional);
  const voiceSettings = narratorVoiceSettings(role, modelId) || (isV3(modelId)
    ? { stability: 0.5, similarity_boost: 0.75 }  /* nicht 0,0 „Creative" - neigt zu doppelten Sätzen */
    : emotional
      ? { stability: 0.3, similarity_boost: 0.75, style: 0.6, use_speaker_boost: true }
      : { stability: 0.5, similarity_boost: 0.75 });
  const level = ctx && ctx.level !== undefined ? ctx.level : currentMotionLevel();
  const request = () => {
    // Geflüsterte Zeilen (nicht der Erzähler) werden wirklich geflüstert.
    const prefix = accentPrefix(role, modelId) + ((ctx && ctx.whisper && isV3(modelId) && role !== 'narrator') ? '[whispers] ' : dynamicPrefix(modelId, level));
    voiceWhy(role, modelId, prefix);
    return {
      prefix,
      text: prefix + text,
      settings: dynamicVoiceSettings(voiceSettings, modelId, level),
      key: audioKey(voiceId, modelId, prefix + text) + '|ts' + (level !== null && !voiceDynamicsBroken ? '|L' + level + (voiceSoftNow() ? 'S' : '') : ''),
    };
  };
  return (async () => {
    let rq = request();
    if (audioCacheEnabled()) {
      try {
        const cached = await dbGet(STORE_AUDIO, rq.key);
        if (cached && cached.blob) return { url: URL.createObjectURL(cached.blob), starts: cached.starts || null };
      } catch (e) { quietErr(e); }
    }
    const send = (r) => fetchWithRetry(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/with-timestamps`, {
      method: 'POST',
      headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({ text: r.text, model_id: modelId, voice_settings: r.settings }, continuityFields(ctx, modelId))),
    });
    let res = await send(rq);
    if (!res.ok && convFailed(modelId, res.status, await errorDetail(res), voiceId)) {
      const again = fetchElevenAudioTimed(text, role, ctx);
      if (again) return again;
    }
    if (!res.ok && (res.status === 400 || res.status === 422) && level !== null && !voiceDynamicsBroken) {
      voiceDynamicsBroken = true;
      logEvent('msg', { role: 'system', text: 'ElevenLabs lehnt die Bewegungs-Anpassung der Stimme ab (' + res.status + ') - ab jetzt ohne.' });
      rq = request();
      res = await send(rq);
    }
    if (!res.ok) {
      let detail = '';
      try { const b = await res.json(); detail = b?.detail?.message || JSON.stringify(b).slice(0, 200); } catch (e) { quietErr(e); }
      throw new Error('ElevenLabs ' + res.status + (detail ? ': ' + detail : ''));
    }
    const data = await res.json();
    const blob = base64ToBlob(data.audio_base64 || '', 'audio/mpeg');
    const al = data.alignment || data.normalized_alignment || {};
    let aStarts = Array.isArray(al.character_start_times_seconds) ? al.character_start_times_seconds : [];
    // Die vorangestellte Regieanweisung gehört nicht zum Text der Marker.
    if (rq.prefix && aStarts.length === rq.text.length) aStarts = aStarts.slice(rq.prefix.length);
    let starts = null;
    if (aStarts.length === text.length) starts = aStarts;
    else if (aStarts.length > 1) {
      // Weicht die Zeichenzahl ab, wird die Zeitachse anteilig umgelegt.
      starts = Array.from({ length: text.length }, (_, k) => aStarts[Math.round(k * (aStarts.length - 1) / Math.max(1, text.length - 1))]);
    }
    if (audioCacheEnabled()) dbPut(STORE_AUDIO, rq.key, { blob, starts }).catch(quietErr);
    return { url: URL.createObjectURL(blob), starts };
  })();
}

// ---------- Im Takt: Atmen/Stöhnen und Vibration ----------
// Ein Taktgeber folgt dem Tempo, das gerade am Gerät anliegt. Bei schneller
// Bewegung spielt er kurze Atem- und Stöhnlaute - nur wenn niemand spricht -
// und lässt auf Wunsch das Handy mitpulsen.
const BREATH_SET = ['[breathing heavily] Hah.', '[panting] Hah…', '[moans] Ah.', '[moans softly] Mmh.', '[gasps] Ah!', '[panting] Hah, hah.'];
const BREATH_MIN_BPM = 90;
function breathEnabled() { return localStorage.getItem('companion_beatBreath') === 'true'; }
function vibrateEnabled() { return localStorage.getItem('companion_vibrate') === 'true' && typeof navigator.vibrate === 'function'; }
const beat = { next: 0, busy: false, count: 0, audio: null };
function currentBeat() {
  const st = device1 && device1.getState ? device1.getState() : null;
  if (!st || st.texture === 'stop' || st.texture === 'hold' || !(st.bpm > 0)) return null;
  return st;
}
function someoneSpeaking() {
  return (typeof spatial !== 'undefined' && spatial.speaking > 0) || (window.speechSynthesis && speechSynthesis.speaking);
}
async function beatTick() {
  const st = currentBeat();
  const now = Date.now();
  if (!st) { beat.next = 0; return; }
  const period = 60000 / Math.max(1, st.bpm);
  if (!beat.next) beat.next = now + period;
  if (now < beat.next) return;
  beat.next = now + period;
  beat.count++;
  if (document.visibilityState !== 'visible') return;
  if (vibrateEnabled()) {
    const strength = st.bpm >= 150 ? 60 : st.bpm >= 90 ? 40 : 20;
    try { navigator.vibrate(strength); } catch (e) { quietErr(e); }
  }
  if (!breathEnabled() || isMuted || beat.busy) return;
  if ((localStorage.getItem('companion_ttsSource') || 'browser') !== 'elevenlabs') return;
  if (st.bpm < BREATH_MIN_BPM || st.texture === 'tremor') return;
  if (typeof introPhase === 'function' && (introPhase(sceneStep) || readyHoldActive())) return;
  if (someoneSpeaking()) return;
  // Bei sehr hohem Tempo nur jeden zweiten Hub, sonst wird es ein Dauerton.
  if (st.bpm >= 150 && beat.count % 2) return;
  const who = aiCharacters().filter(c => !c.isNarrator);
  if (!who.length) return;
  const c = who[beat.count % who.length];
  const fv = fillerVoice(c.name);
  if (!fv) return;
  const text = BREATH_SET[Math.floor(Math.random() * BREATH_SET.length)];
  beat.busy = true;
  try {
    let url = await fillerUrl(fv.voiceId, fv.modelId, text, false);
    if (!url) { fillerUrl(fv.voiceId, fv.modelId, text, true).catch(() => null); return; }  // fürs nächste Mal laden
    if (someoneSpeaking() || isMuted) return;
    const a = new Audio(url);
    a.volume = 0.8;
    routeAudio(a, 'filler', c.name, '');
    beat.audio = a;
    await new Promise(res => { a.onended = a.onerror = res; setTimeout(res, 2500); a.play().catch(res); });
  } finally { beat.busy = false; }
}
setInterval(() => { beatTick().catch(quietErr); }, 60);

// ---------- Raumklang: Position, Raum, Ducking ----------
// Nur für ElevenLabs-Audio (die Android-Stimme lässt sich nicht umleiten).
// Stimmen bekommen einen festen Platz im Stereobild, Flüstern rückt nah ans
// Ohr, der Ort bestimmt den Hall. Die Kulisse wird leiser, solange jemand spricht.
const spatial = { ctx: null, master: null, conv: null, wetBus: null, roomKey: null, speaking: 0 };
function ensureAudioCtx() {
  if (!spatial.ctx) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      const ctx = new AC();
      spatial.ctx = ctx;
      spatial.master = ctx.createGain();
      spatial.master.gain.value = 0.85 * (typeof voiceGain === 'function' ? voiceGain() : 1);
      // Begrenzer am Ausgang: Nahbesprechung (+Bass), Hall und mehrere
      // Stimmen gleichzeitig konnten sich über 0 dB addieren - das klang kratzig.
      spatial.limiter = ctx.createDynamicsCompressor();
      spatial.limiter.threshold.value = -6; spatial.limiter.knee.value = 6;
      spatial.limiter.ratio.value = 12; spatial.limiter.attack.value = 0.003; spatial.limiter.release.value = 0.15;
      spatial.master.connect(spatial.limiter);
      spatial.limiter.connect(ctx.destination);
      spatial.conv = ctx.createConvolver();
      spatial.wetBus = ctx.createGain();
      spatial.wetBus.connect(spatial.conv);
      spatial.conv.connect(spatial.master);
      setRoom('room');
    } catch (e) { spatial.ctx = null; return null; }
  }
  if (spatial.ctx.state === 'suspended') spatial.ctx.resume().catch(quietErr);
  return spatial.ctx;
}
// Browser erlauben Audio-Verarbeitung erst nach einer Berührung.
['pointerdown', 'keydown', 'touchstart'].forEach(ev => document.addEventListener(ev, () => {
  if (spatialEnabled()) ensureAudioCtx();
}, { passive: true }));

const ROOMS = {
  room:   { decay: 0.45, wet: 0.10 },
  bar:    { decay: 0.9,  wet: 0.16 },
  club:   { decay: 1.1,  wet: 0.20 },
  shower: { decay: 1.5,  wet: 0.32 },
  fire:   { decay: 0.55, wet: 0.10 },
  rain:   { decay: 0.45, wet: 0.08 },
  park:   { decay: 0.2,  wet: 0.03 },
  lake:   { decay: 0.2,  wet: 0.03 },
  city:   { decay: 0.35, wet: 0.05 },
};
function setRoom(key) {
  const ctx = spatial.ctx;
  if (!ctx) { spatial.roomKey = key; return; }
  const r = ROOMS[key] || ROOMS.room;
  if (spatial.roomKey === key && spatial.conv.buffer) return;
  spatial.roomKey = key;
  // Künstlicher Nachhall: abklingendes Rauschen, zwei Kanäle leicht verschieden
  const len = Math.max(1, Math.floor(ctx.sampleRate * r.decay));
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  spatial.conv.buffer = buf;
  spatial.wetBus.gain.value = r.wet * 2.2;
}
// Fester Platz je Figur - einmal vergeben und gespeichert, damit jede Figur IMMER von derselben Seite spricht
// (vorher hing der Platz an der Reihenfolge der Besetzung und sprang, wenn jemand dazukam oder ging).
const SEATS = [-65, 65, -25, 25, -100, 100, 0];
function seatsAll() { try { return JSON.parse(localStorage.getItem('companion_seats') || '{}'); } catch (e) { return {}; } }
function seatOf(role) {
  const c = aiCharacters().find(x => x.name === role); const id = (c && c.figureId) || role; if (!id) return 0;
  const all = seatsAll(); const others = aiCharacters().filter(x => x.name !== role).map(x => all[x.figureId || x.name]).filter(v => v != null);
  if (all[id] != null && !others.includes(all[id])) return all[id];
  const free = SEATS.find(a => !others.includes(a)); all[id] = free == null ? 0 : free; safeSet('companion_seats', JSON.stringify(all)); return all[id];
}

// Wo ist sie gerade? Aus Zeile oder Erzählung: über dir (reitet), unter dir (Mund, kniet), am Ohr, hinter dir …
const voicePose = {};
const POSE_RULES = [
  ['oben', /(reitet|reite dich|auf dir (sitzt|sitzend|liegt)|setzt sich auf (dich|deine)|über dir|beugt sich über dich|sinkt auf dich|rittlings|klettert auf dich|steigt auf dich|rutscht (an dir )?(hoch|hinauf|nach oben))/],
  ['unten', /(legt sich unter dich|unter dir|rutscht (an dir )?(hinunter|herunter|runter|nach unten)|gleitet (an dir )?(hinab|hinunter|nach unten)|sinkt vor dir auf die knie|geht vor dir (in die knie|auf die knie)|zwischen deinen (beinen|schenkeln)|kniet (vor|zwischen)|nimmt (dich|ihn) in den mund|leckt|lutscht|bläst|mit (der zunge|den lippen) (an|über) dein|zu deinen füßen|am fußende|von unten)/],
  ['hinten', /(hinter dir|von hinten an dich|schmiegt sich von hinten|in deinem rücken)/],
  ['ohr', /(ins ohr|an dein(em)? ohr|haucht|flüster|raunt|wispert)/],
  ['neben', /(legt sich neben dich|neben dir|an deiner seite|kuschelt sich an dich|schmiegt sich an dich|steigt von dir (ab|herunter)|rollt sich (von dir )?(zur seite|neben dich)|lässt sich neben dich fallen)/],
  // neu: Seiten, Wege und Entfernung - die Stimme wandert mit (links/rechts ins Ohr, um dich herum, näher, weiter weg)
  ['links', /(links (von|neben) dir|an deiner linken|zu deiner linken|auf deiner linken|(in|an) dein(em)? linke[sn]? ohr|linke[sn]? ohr|stehe links|stellt sich links)/],
  ['rechts', /(rechts (von|neben) dir|an deiner rechten|zu deiner rechten|auf deiner rechten|(in|an) dein(em)? rechte[sn]? ohr|rechte[sn]? ohr|stehe rechts|stellt sich rechts)/],
  ['vorn', /(direkt vor dir|stellt sich vor dich|stehe (direkt )?vor dir|steht (direkt )?vor dir|vor dich hin|dreht dir den rücken zu|vor dir auf alle viere|beugt sich vor dir nach vorn)/],
  ['kreis', /(um dich herum|umkreist dich|umrundet dich|(läuft|geht|schleicht|kreist|tanzt|wandert) (langsam )?um dich|einmal um dich)/],
  ['nah', /(kommt (ganz )?nah|tritt näher|kommt näher|kommt zu dir|beugt sich (nah )?zu dir)/],
  ['fern', /(entfernt sich|tritt zurück|geht (zur tür|ans fenster|zum fenster|weg|ein paar schritte)|weiter weg|durch den raum)/],
];
function notePose(role, text, narr) {
  const t = String(text || '').toLowerCase(); let hit = null;
  for (const [k, re] of POSE_RULES) { const m = t.match(re); if (m && (!hit || m.index > hit.i)) hit = { k, i: m.index }; }
  if (!hit) return;
  let who = role;
  if (narr) { const named = aiCharacters().filter(c => t.includes(String(c.name).split(' ')[0].toLowerCase())); who = named.length === 1 ? named[0].name : (named.length ? null : (window.__lastVoiceRole || null)); }
  if (!who || who === 'narrator') return;
  if (hit.k === 'kreis') { voicePose[who] = Object.assign({}, voicePose[who] || { k: '' }, { walk: 'kreis', walkT: Date.now() }); return; }   // einmal herum, danach wieder an ihrem Platz
  if (hit.k !== 'ohr') voicePose[who] = { k: hit.k, t: Date.now() };
}
function posFor(role, prox) {
  const az0 = seatOf(role), st = voicePose[role] && Date.now() - voicePose[role].t < 180000 ? voicePose[role].k : '';
  let az = az0, el = 0, d = 1.1;
  if (st === 'oben') { az = az0 * 0.25; el = 55; d = 0.8; }
  else if (st === 'unten') { az = az0 * 0.3; el = -50; d = 0.9; }
  else if (st === 'hinten') { az = az0 >= 0 ? 150 : -150; d = 0.7; }
  else if (st === 'neben') { az = az0 >= 0 ? 85 : -85; d = 0.6; }
  else if (st === 'links') { az = -80; d = 0.75; }
  else if (st === 'rechts') { az = 80; d = 0.75; }
  else if (st === 'vorn') { az = 0; d = 0.9; }
  else if (st === 'nah') { az = az0 * 0.6; d = 0.45; }
  else if (st === 'fern') { d = 2.4; }
  // 4.11: Nähe hörbar - wer gerade das Gerät führt, rückt nah heran; die anderen treten etwas zurück (nur ohne eigene Ortsangabe)
  let lead = '';
  if (!st && role && role !== 'narrator') {
    const drive = leadVoice();
    if (drive === role) { lead = 'nah'; az = az0 * 0.7; d = 0.55; }
    else if (drive) { lead = 'zurück'; d = 1.6; }
  }
  if (prox === 'close') { const side = st === 'links' ? -1 : st === 'rechts' ? 1 : (az0 >= 0 ? 1 : -1); az = 88 * side; el = Math.min(el, 10); d = 0.28; }
  return { az, el, d, st, lead };
}
// Wer führt gerade das Gerät? Nur wenn Gerät 1 läuft, die Figur dabei ist und sie es in den letzten 2 Minuten getan hat.
function leadVoice() {
  try {
    if (typeof deviceLead === 'undefined' || !deviceLead.who || Date.now() - deviceLead.at > 120000) return '';
    const run = device1.isConnected && (device1.motionInfo ? device1.motionInfo().running : true);
    return run && aiCharacters().filter(c => !c.isNarrator).length >= 2 && aiCharacters().some(c => c.name === deviceLead.who) ? deviceLead.who : '';
  } catch (e) { return ''; }
}
// Geflüstert: die Zeile selbst sagt es, oder der Erzähler direkt davor
// beschreibt, dass diese Figur flüstert.
const WHISPER_RE = /flüster|ins ohr|an dein(em)? ohr|haucht|raunt|wispert/i;
function markWhispers(list) {
  const names = aiCharacters().filter(c => !c.isNarrator).map(c => String(c.name).split(' ')[0].toLowerCase());
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (!p || p.role === 'narrator') continue;
    if (WHISPER_RE.test(p.text || '')) { p.whisper = true; continue; }
    const prev = list[i - 1];
    if (prev && prev.role === 'narrator' && WHISPER_RE.test(prev.text || '')) {
      const first = String(p.role).split(' ')[0].toLowerCase();
      const named = names.filter(n => String(prev.text).toLowerCase().includes(n));
      if (!named.length || named.includes(first)) p.whisper = true;
    }
  }
  return list;
}
function proximity(text) {
  const t = String(text || '').toLowerCase();
  if (/\[whisper|flüster|ins ohr|haucht|an deinem ohr|raunt/.test(t)) return 'close';
  if (/kniet|vor dir|zwischen deinen|am fußende|von unten/.test(t)) return 'low';
  return 'normal';
}
// kind: 'voice' | 'filler' | 'sfx'
function routeAudio(el, kind, role, text) {
  if (!spatialEnabled()) return;
  const ctx = ensureAudioCtx();
  if (!ctx || ctx.state !== 'running') return;   // lieber normal als stumm
  try {
    setRoom(amb.key || amb.place || 'room');
    const src = ctx.createMediaElementSource(el); el.__avSrc = src;   // die 3D-Ansicht hört für den Mund mit
    // 3D-Klang (HRTF): jede Figur hat ihren festen Platz um dich herum, dazu Höhe und Nähe nach dem, was sie gerade tut
    const prox = kind === 'sfx' ? 'normal' : proximity(text);
    const voice = kind !== 'sfx' && role && role !== 'narrator';
    if (voice) window.__lastVoiceRole = role;
    const P = voice ? posFor(role, prox) : { az: kind === 'sfx' ? Math.random() * 40 - 20 : 0, el: 0, d: role === 'narrator' ? 1.6 : 1.2, st: '' };
    let pan;
    if (typeof ctx.createPanner === 'function') {
      pan = ctx.createPanner(); pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = 0.6; pan.rolloffFactor = 0.6;
      const r = Math.PI / 180, xyz = (az, elv, dd) => [Math.sin(az * r) * Math.cos(elv * r) * dd, Math.sin(elv * r) * dd, -Math.cos(az * r) * Math.cos(elv * r) * dd];
      const [x, y, z] = xyz(P.az, P.el, P.d);
      spatial.lastPos = spatial.lastPos || {};
      const prev = voice ? spatial.lastPos[role] : null, vp = voice ? voicePose[role] : null;
      const circle = voice && vp && vp.walk === 'kreis' && Date.now() - vp.walkT < 20000;
      if (pan.positionX) {
        const t0 = ctx.currentTime, set = (k, arr) => { pan.positionX[k](arr[0], t0); pan.positionY[k](arr[1], t0); pan.positionZ[k](arr[2], t0); };
        if (circle) {
          // einmal um dich herum, während sie spricht (Dauer grob aus der Textlänge)
          vp.walk = ''; const D = Math.max(3.5, Math.min(12, String(text || '').length * 0.06)), steps = 24, dir = Math.random() < 0.5 ? 1 : -1;
          set('setValueAtTime', xyz(P.az, P.el, Math.max(0.6, P.d)));
          for (let k = 1; k <= steps; k++) { const p2 = xyz(P.az + dir * 360 * k / steps, P.el, Math.max(0.6, P.d)); pan.positionX.linearRampToValueAtTime(p2[0], t0 + D * k / steps); pan.positionY.linearRampToValueAtTime(p2[1], t0 + D * k / steps); pan.positionZ.linearRampToValueAtTime(p2[2], t0 + D * k / steps); }
          logEvent('msg', { role: 'system', text: `Raumklang: ${role} geht um dich herum (${D.toFixed(1)} s)` });
        } else if (prev && Math.hypot(prev[0] - x, prev[1] - y, prev[2] - z) > 0.2) {
          // sie geht hörbar von ihrem letzten Platz zum neuen, statt zu springen
          set('setValueAtTime', prev);
          // 4.15: Hat diese Zeile die Position gerade erst gesetzt („ich gehe zum Fenster …"), geht sie hörbar langsam während des Sprechens
          const fresh = vp && Date.now() - (vp.t || 0) < 4000;
          const T = fresh ? Math.max(1.5, Math.min(6, String(text || '').length * 0.04)) : Math.min(2.2, 0.5 + Math.hypot(prev[0] - x, prev[1] - y, prev[2] - z) * 0.9);
          pan.positionX.linearRampToValueAtTime(x, t0 + T); pan.positionY.linearRampToValueAtTime(y, t0 + T); pan.positionZ.linearRampToValueAtTime(z, t0 + T);
        } else { pan.positionX.value = x; pan.positionY.value = y; pan.positionZ.value = z; }
      } else pan.setPosition(x, y, z);
      if (voice) spatial.lastPos[role] = [x, y, z];
    } else { pan = ctx.createStereoPanner(); pan.pan.value = Math.max(-1, Math.min(1, Math.sin(P.az * Math.PI / 180))); }
    const dry = ctx.createGain();
    const send = ctx.createGain();
    let g = 1, wet = 1;
    if (prox === 'close') { g = 1.15; wet = 0.12; }
    if (prox === 'low' || P.st === 'unten') { g = 0.95; wet = 1.3; }
    if (P.st === 'oben') wet = 0.7;
    if (P.lead === 'nah' && prox !== 'close') { g *= 1.08; wet = Math.min(wet, 0.6); }
    else if (P.lead === 'zurück' && prox !== 'close') { g *= 0.85; wet *= 1.25; }
    if (role === 'narrator') { wet = 0.4; }
    dry.gain.value = g;
    send.gain.value = wet;
    el.__gains = [[dry, g], [send, wet]];   // 4.02: zum Leiserdrehen beim Dazwischenreden (voiceDuck)
    let warm = null;
    // 4.60: Wer weiter weg steht, klingt etwas dumpfer und halliger - die Luft schluckt die Höhen
    const far = voice && prox !== 'close' && P.d >= 1.5 && P.st !== 'unten' && P.st !== 'oben';
    if (far) { g *= 0.92; send.gain.value = wet = Math.min(1.6, wet * 1.2); dry.gain.value = g; el.__gains = [[dry, g], [send, wet]]; }
    if (prox === 'close' || P.st === 'oben' || P.st === 'unten' || far) {
      // Nahbesprechung: wärmerer Bass; von oben etwas heller, von unten etwas dumpfer - hilft dem Ohr bei der Höhe
      warm = ctx.createBiquadFilter();
      if (prox === 'close') { warm.type = 'lowshelf'; warm.frequency.value = 220; warm.gain.value = 4; }
      else if (P.st === 'oben') { warm.type = 'highshelf'; warm.frequency.value = 5000; warm.gain.value = 3; }
      else if (far) { warm.type = 'lowpass'; warm.frequency.value = P.d >= 2.2 ? 3800 : 5200; warm.Q.value = 0.4; }
      else { warm.type = 'lowpass'; warm.frequency.value = 5200; warm.Q.value = 0.5; }
      src.connect(warm); warm.connect(pan);
    } else {
      src.connect(pan);
    }
    pan.connect(dry); dry.connect(spatial.master);
    pan.connect(send); send.connect(spatial.wetBus);
    // Aufräumen: Früher blieb jede gesprochene Zeile für immer im Audio-Graphen
    // hängen. Nach einer Weile hatte das Handy hunderte Knoten zu rechnen und
    // die Stimmen fingen an zu knistern. Jetzt wird nach dem Ende abgeklemmt.
    const nodes = [src, pan, dry, send].concat(warm ? [warm] : []);
    let cut = false, pauseTimer = null;
    const cleanup = () => {
      if (cut) return; cut = true; clearTimeout(pauseTimer);
      nodes.forEach(n => { try { n.disconnect(); } catch (e) { quietErr(e); } });
      spatial.live = Math.max(0, (spatial.live || 0) - 1);
    };
    spatial.live = (spatial.live || 0) + 1;
    el.addEventListener('ended', cleanup);
    el.addEventListener('error', cleanup);
    el.addEventListener('emptied', cleanup);
    // Abgebrochene Zeilen (pausiert und nie fortgesetzt) nach einer Minute lösen
    el.addEventListener('pause', () => { clearTimeout(pauseTimer); pauseTimer = setTimeout(() => { if (el.paused) cleanup(); }, 60000); });
    // Wird eine gelöste Zeile doch fortgesetzt (Geschichte pausiert): direkt wieder anschließen
    el.addEventListener('play', () => {
      clearTimeout(pauseTimer);
      if (cut) { cut = false; spatial.live = (spatial.live || 0) + 1; try { src.connect(spatial.master); } catch (e) { quietErr(e); } nodes.length = 0; nodes.push(src); }
    });
  } catch (e) { quietErr(e); }
}
// Ducking: Kulisse leiser, solange eine Stimme spricht.
function ambTargetVolume() { return ambVolume() * (spatial.speaking > 0 ? 0.4 : 1); }
function trackSpeaking(el) {
  let on = false;
  const start = () => { if (on) return; on = true; spatial.speaking++; spatial.lastVoiceAt = Date.now(); duckNow(); };
  const stop = () => { if (!on) return; on = false; spatial.speaking = Math.max(0, spatial.speaking - 1); spatial.lastVoiceAt = Date.now(); setTimeout(duckNow, 250); };
  el.addEventListener('playing', start);
  el.addEventListener('ended', stop); el.addEventListener('pause', stop); el.addEventListener('error', stop);
}
function duckNow() {
  const a = amb.players[amb.players.length - 1];
  if (a && !a.paused) fadeAudio(a, ambTargetVolume(), 350);
  const m = music.players[music.players.length - 1];
  if (m && !m.paused) fadeAudio(m, musicTargetVolume(), 350);
}

// 4.61: Überlappende Stimmen - eine Zeile darf schon „freigeben", während sie noch ausklingt; die nächste Figur setzt
// dann ein, die erste klingt etwas leiser aus. Klingende Reste werden hier gesammelt, damit Stopp/Dazwischenreden sie mit anhält.
const lingerAudios = new Set();
function overlapOn() { return localStorage.getItem('companion_overlap') !== '0' && spatialEnabled() && (localStorage.getItem('companion_ttsSource') || 'browser') === 'elevenlabs'; }
// Wie viele Millisekunden darf die nächste Zeile früher einsetzen? 0 = gar nicht
function overlapFor(cur, next) {
  if (!overlapOn() || !cur || !next || next.silent || cur.silent) return 0;
  if (cur.role === 'narrator' || next.role === 'narrator' || cur.role === next.role) return 0;
  try { if (introPhase(sceneStep)) return 0; } catch (e) { quietErr(e); }
  const nt = stripAudioTags(String(next.text || '')).trim();
  if (!nt) return 0;
  const reaction = /^(ja|jaa+|oh+|ohh|ah+|mmh+|mhm|hihi|haha|hm+|uh+|wow|genau|oh ja|o+h gott|nein|na|hey|psst|komm)\b/i.test(nt);
  // 5.59: Ganze Sätze fallen sich nicht mehr ins Wort - die erste sprach dabei einfach weiter, das klang nach Fehler.
  // Übrig bleibt der kurze Einwurf („Oh ja", „Mhm"), der knapp in das letzte Wort hineinragt. Höchstens alle 12 s.
  if (Date.now() - (overlapFor.lastAt || 0) < 12000 || !reaction || nt.length > 40 || Math.random() > 0.5) return 0;
  overlapFor.lastAt = Date.now();
  return 350;
}
// 5.59: Sauberer Sprecherwechsel. Aufnahmen enden fast nie genau mit dem letzten Wort, oft hängt bis zu einer Sekunde Stille dran.
// Die App misst diese Stille und lässt die nächste Figur kurz nach dem letzten Wort einsetzen - nicht zu früh und ohne Loch.
const HANDOVER_GAP_MS = 180;
const clipBlobs = new Map();   // Adresse einer gestreamten Aufnahme -> fertige Aufnahme
function handoverPlan(cur, next) {
  if (!cur || !next || cur.silent || next.silent || cur.role === next.role) return undefined;
  return { handover: true, overlapMs: overlapFor(cur, next) };
}
// Stille am Ende in ms. data = Tonwerte; „leise" heißt unter 4 % der lautesten Stelle
function tailSilence(data, rate) {
  const n = Math.max(1, Math.round(rate * 0.02)), lv = [];
  for (let i = 0; i + n <= data.length; i += n) { let q = 0; for (let k = i; k < i + n; k++) q += data[k] * data[k]; lv.push(Math.sqrt(q / n)); }
  const top = lv.reduce((a, b) => Math.max(a, b), 0); if (!top) return 0;
  let k = lv.length; while (k > 0 && lv[k - 1] < top * 0.04) k--;
  return (lv.length - k) * 20;
}
async function clipTail(url) {
  try {
    const blob = clipBlobs.has(url) ? await clipBlobs.get(url) : await (await fetch(url)).blob(); if (!blob) return 0;
    const buf = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(await blob.arrayBuffer());
    return Math.min(2500, tailSilence(buf.getChannelData(0), buf.sampleRate));
  } catch (e) { return 0; }
}
// Mehrere Zeilen nacheinander, wie ein Gespräch: die nächste wird schon vertont, während die vorige noch spricht
async function speakLines(lines, alive, before) {
  const prep = [], get = i => i < lines.length ? prep[i] || (prep[i] = prepareSpeech(lines[i].text, lines[i].role, false, { level: 0 })) : null;
  for (let i = 0; i < lines.length; i++) {
    if (!alive()) return false;
    if (before) before(lines[i], i);
    const h = get(i); get(i + 1);
    try { await h.play(undefined, handoverPlan(lines[i], lines[i + 1])); } catch (e) { quietErr(e); }
  }
  return alive();
}
// 4.90: Hast du ihr ins Wort gefallen (Stimme leiser), fängt sie keinen neuen Satz mehr an. Sie wartet, bis
// deine neue Antwort kommt (dann entfällt der Rest) oder klar ist, dass es nur ein Geräusch war (dann geht es weiter).
function playElevenUrl(objectUrl, onStart, text, role, starts, whisper, popts) {
  if (typeof voiceDuck === 'undefined' || !voiceDuck.on) return playElevenUrlNow(objectUrl, onStart, text, role, starts, whisper, popts);
  const gen = playbackGeneration, t0 = Date.now();
  try { whyLog('Dazwischenreden: sie wartet mit dem nächsten Satz, bis klar ist, ob du etwas gesagt hast'); } catch (e) { quietErr(e); }
  return new Promise(resolve => {
    const tick = () => {
      if (playbackGeneration !== gen) { try { URL.revokeObjectURL(objectUrl); } catch (e) { quietErr(e); } resolve(); return; }   // neue Antwort ist da
      if (!voiceDuck.on) { playElevenUrlNow(objectUrl, onStart, text, role, starts, whisper, popts).then(resolve); return; }
      if (Date.now() - t0 > 8000) { voiceDuck(false); playElevenUrlNow(objectUrl, onStart, text, role, starts, whisper, popts).then(resolve); return; }   // Sicherheitsnetz
      setTimeout(tick, 100);
    };
    tick();
  });
}
function playElevenUrlNow(objectUrl, onStart, text, role, starts, whisper, popts) {
  const audio = new Audio(objectUrl);
  routeAudio(audio, 'voice', role, whisper ? '[whispers]' : text);
  // 4.62: „sprich langsamer/schneller", „lauter/leiser" per Stimme
  try { const r = voiceRate(); if (r !== 1) { audio.preservesPitch = true; audio.playbackRate = r; } if (!audio.__gains) audio.volume = Math.min(1, voiceGain()); } catch (e) { quietErr(e); }
  trackSpeaking(audio);
  currentElevenAudio = audio;
  if (voiceDuck.on) voiceDuck(true);   // 4.02: auch der nächste Satz der alten Antwort bleibt leise
  return new Promise((resolve) => {
    currentElevenResolve = resolve;
    let begun = false;
    let settled = false;
    const done = () => { if (settled) return; settled = true; lingerAudios.delete(audio); clipBlobs.delete(objectUrl); URL.revokeObjectURL(objectUrl); resolve(); };
    audio.onended = done;
    // 4.61: Früh freigeben - die nächste Stimme setzt ein, diese klingt leiser aus (die Datei bleibt, bis sie wirklich zu Ende ist)
    const ov = popts && popts.overlapMs > 0 ? popts.overlapMs : 0;
    if (popts && popts.handover) {
      let released = false, tail = 0, timer = null;
      clipTail(objectUrl).then(t => { tail = t; });
      const lead = () => tail ? ov + Math.max(0, tail - (ov ? 0 : HANDOVER_GAP_MS)) : 0;   // so viele ms vor dem Dateiende ist sie fertig
      const rest = () => { const d = audio.duration; return isFinite(d) && d > 0 ? (d - audio.currentTime) * 1000 / (audio.playbackRate || 1) - lead() : Infinity; };
      const release = () => {
        timer = null;
        if (released || settled || audio.paused) return;
        const r = rest(); if (r > 40) { if (r < 400) timer = setTimeout(release, r); return; }
        released = true; lingerAudios.add(audio);
        if (ov) {
          try {
            if (audio.__gains) { const ctx = ensureAudioCtx(); audio.__gains.forEach(([node, base]) => { try { node.gain.setTargetAtTime(base * 0.6, ctx.currentTime, 0.1); } catch (e) { quietErr(e); } }); }
            else audio.volume = 0.6;
          } catch (e) { quietErr(e); }
          audio.__overlapped = true;
          try { logEvent('msg', { role: 'system', text: `Stimmen überlappen: kurzer Einwurf, ${(ov / 1000).toFixed(1).replace('.', ',')} s in das letzte Wort von ${String(role).split(' ')[0]}.` }); } catch (e) { quietErr(e); }
        }
        if (currentElevenResolve === resolve) currentElevenResolve = null;
        resolve();
      };
      // Erst prüfen, wenn der Wechsel nah ist und die Aufnahme lang genug war
      audio.addEventListener('timeupdate', () => { if (!released && !timer && begun && lead() > 0 && audio.duration * 1000 > lead() + 500 && rest() < 400) release(); });
    }
    // 4.37: Fehler beim Abspielen standen nie im Protokoll - der Text erschien, die Stimme blieb einfach stumm
    audio.onerror = () => { if (!begun) { try { logEvent('msg', { role: 'system', text: `Stimme: Ton ließ sich nicht abspielen (Fehler ${(audio.error && audio.error.code) || '?'}) - Abschnitt übersprungen.` }); } catch (e) { quietErr(e); } } done(); };
    // Beim Streamen ist die Länge erst am Ende bekannt - die Wiederholungs-Prüfung läuft dann nach
    let loopChecked = false;
    const loopCheck = () => {
      if (loopChecked || !isFinite(audio.duration) || audio.duration <= 0) return 0;   // beim Streamen wächst die Länge - bei jeder Änderung neu prüfen, bis einmal geschnitten wurde
      try {
        const dur = audio.duration * 1000, est = estimateSpeechMs(stripAudioTags(text || ''), role), tags = (String(text || '').match(/\[[^\]]+\]/g) || []).length;
        if (dur > est * 1.55 + 1200 + tags * 1200 && dur > 4500) {
          const cut = Math.round(est * 1.25 + 600 + tags * 900); loopChecked = true;
          logEvent('msg', { role: 'system', text: `Stimme: Clip ${(dur / 1000).toFixed(1)} s statt etwa ${(est / 1000).toFixed(1)} s - wiederholt sich vermutlich, endet nach ${(cut / 1000).toFixed(1)} s.` });
          setTimeout(() => { if (!audio.paused && !audio.ended) { try { audio.pause(); } catch (e) { quietErr(e); } done(); } }, Math.max(0, cut - audio.currentTime * 1000));
          return cut;
        }
      } catch (e) { quietErr(e); }
      return 0;
    };
    audio.addEventListener('durationchange', () => { if (begun) loopCheck(); });
    audio.onplaying = () => {
      if (begun) return;
      begun = true;
      try { latHeard(); } catch (e) { quietErr(e); }
      if (!isFinite(audio.duration)) { if (onStart) onStart(makeTimeline(text, estimateSpeechMs(text || '', role), starts)); return; }
      // Neuere Stimm-Modelle (v3/v4 mit Regieanweisungen) wiederholen manchmal Sätze innerhalb eines Clips -
      // im Protokoll stand die Zeile einmal, zu hören war sie zwei-, dreimal. Ist der Clip viel länger, als der
      // Text sein kann, endet er an der erwarteten Stelle.
      let dur = isFinite(audio.duration) && audio.duration > 0 ? audio.duration * 1000 / (audio.playbackRate || 1) : estimateSpeechMs(text || '', role);
      const c0 = loopCheck(); if (c0) dur = c0;
      if (onStart) onStart(makeTimeline(text, dur, starts));
    };
    // 4.37: Verweigert das Handy das Abspielen (Bildschirm aus, Vorhang zu, Ton gesperrt), blieb die Stimme
    // bis zum nächsten Tippen stumm, ohne dass es irgendwo stand. Jetzt: Grund ins Protokoll, kurz neu versuchen;
    // braucht das Handy eine Berührung, wartet der Abschnitt bis zu 20 s darauf und spricht dann - statt still verloren zu gehen.
    const stillMine = () => !settled && currentElevenAudio === audio;
    const tryPlay = (attempt) => audio.play().catch((err) => {
      if (!stillMine()) return done();
      const why = (err && err.name) || 'Fehler', bg = document.hidden ? ', App im Hintergrund / Bildschirm aus' : '';
      if (attempt >= 2) { try { logEvent('msg', { role: 'system', text: `Stimme: Abspielen erneut verweigert (${why}${bg}) - Abschnitt übersprungen.` }); } catch (e) { quietErr(e); } return done(); }
      if (why === 'NotAllowedError') {
        try { logEvent('msg', { role: 'system', text: `Stimme: Handy lässt den Ton gerade nicht abspielen (${why}${bg}) - wartet auf eine Berührung oder bis die App wieder sichtbar ist.` }); } catch (e) { quietErr(e); }
        try { showToast('🔈 Kurz auf den Bildschirm tippen - dann spricht sie weiter', true); } catch (e) { quietErr(e); }
        const evs = ['pointerdown', 'touchstart', 'keydown'];
        let fired = false;
        const go = () => { if (fired) return; fired = true; clearTimeout(tm); evs.forEach(e => document.removeEventListener(e, go, true)); document.removeEventListener('visibilitychange', vis); if (stillMine()) tryPlay(attempt + 1); else done(); };
        const vis = () => { if (!document.hidden) setTimeout(go, 150); };
        evs.forEach(e => document.addEventListener(e, go, true));
        document.addEventListener('visibilitychange', vis);
        const tm = setTimeout(() => { if (fired) return; fired = true; evs.forEach(e => document.removeEventListener(e, go, true)); document.removeEventListener('visibilitychange', vis); try { logEvent('msg', { role: 'system', text: 'Stimme: 20 s ohne Berührung - Abschnitt übersprungen.' }); } catch (e) { quietErr(e); } done(); }, 20000);
        return;
      }
      try { logEvent('msg', { role: 'system', text: `Stimme startet nicht (${why}${bg}) - neuer Versuch.` }); } catch (e) { quietErr(e); }
      setTimeout(() => { if (stillMine()) tryPlay(attempt + 1); else done(); }, 400);
    });
    tryPlay(0);
  });
}

// Prepares a piece for playback and returns a handle. Everything that can be
// done ahead of time (the network round trip) happens here; play() only starts
// the sound. Browser TTS has nothing to prefetch, so it just defers.
// Grundfassung: ElevenLabs bzw. Browserstimme. Aufgerufen wird prepareSpeech (weiter unten), das hier nur nutzt.
function prepareSpeechBase(text, role, timed, ctx) {
  try { noteSpokenText(text); } catch (e) { quietErr(e); }
  const level = voiceAdjust(ctx && ctx.level !== undefined ? ctx.level : currentMotionLevel());
  ctx = Object.assign({}, ctx || {}, { level });
  const estimate = () => makeTimeline(text, estimateSpeechMs(text, role), null);
  const browser = (onStart) => {
    const tl = estimate();
    return speakBrowser(stripAudioTags(text), role, onStart ? () => onStart(tl) : null, (at) => { if (tl.reach) tl.reach(at); }, level);
  };
  if (isMuted) return { play: (onStart) => { if (onStart) onStart(estimate()); return Promise.resolve(); } };
  // Nur Klangmarken, nichts Sprechbares: still - und keine irreführende Meldung
  // über fehlende Schlüssel, wie sie hier früher kam.
  if (!/[\p{L}\p{N}]/u.test(stripAudioTags(text))) {
    return { play: (onStart) => { if (onStart) onStart(makeTimeline(text, 400, null)); return Promise.resolve(); } };
  }
  const source = localStorage.getItem('companion_ttsSource') || 'browser';
  if (source !== 'elevenlabs') return { play: browser };
  const pending = (timed && fetchElevenAudioTimed(text, role, ctx)) || fetchElevenAudio(text, role, ctx);
  if (!pending) {
    addMsg('system', 'ElevenLabs ist ausgewählt, aber Schlüssel oder Stimme fehlen - nutze stattdessen die Android-Stimme.');
    return { play: browser };
  }
  // Swallow the rejection here so an early failure can't surface as an
  // unhandled rejection while the previous piece is still playing.
  const safe = pending.catch((err) => ({ error: err }));
  const handle = { timed: !!timed, readyAt: 0 };
  safe.then(() => { handle.readyAt = Date.now(); });
  return Object.assign(handle, {
    play: async (onStart, popts) => {
      if (isMuted) return;
      const gen = playbackGeneration;
      let result = await safe;
      // Inzwischen gestoppt oder dazwischengeredet: nichts mehr sprechen -
      // vorher las die Android-Stimme den abgebrochenen Satz trotzdem vor.
      if (playbackGeneration !== gen || (result && result.error && /abort|abgebrochen/i.test(String(result.error.name || '') + ' ' + String(result.error.message || '')))) return;
      if (result && result.error && timed) {
        // Ohne Zeitstempel weiter - die Marker laufen dann auf der Schätzung.
        logEvent('msg', { role: 'system', text: 'Zeitstempel nicht verfügbar (' + result.error.message + ') - Marker laufen auf Schätzung.' });
        const plain = fetchElevenAudio(text, role, { level });
        result = plain ? await plain.catch((err) => ({ error: err })) : result;
      }
      if (result && result.error) {
        addMsg('system', 'ElevenLabs-Fehler: ' + result.error.message + ' - nutze stattdessen die Android-Stimme.');
        return browser(onStart);
      }
      const url = typeof result === 'string' ? result : result.url;
      const starts = typeof result === 'string' ? null : result.starts;
      return playElevenUrl(url, onStart, text, role, starts, !!(ctx && ctx.whisper), popts);
    }
  });
}

async function speakElevenLabs(text, role) {
  return prepareSpeech(text, role).play();
}

// ---------- LLM call: conversation + situational device control ----------
// history is stored in a neutral {role, content} form and converted to
// each provider's expected shape right before sending.
// The creative temperature is a setting rather than a constant because the
// right value depends entirely on the model behind it: what reads as pleasant
// variety on a large model turns into mixed-up scripts and invented words on a
// small one. The motion step keeps its own low value - there it only has to
// produce well-formed numbers, never prose.
// One setting, two shapes: the conversational mode counts sentences, the
// ensemble counts screenplay lines. Keeping them in one table means the two
// modes can't drift apart into different ideas of what "long" means.
// Raised across the board after testing: the tight limits were fighting the
// model rather than guiding it, and a sentence cut short mid-thought reads worse
// than a slightly long one. They are guidance now, not a hard ceiling - the only
// thing that still matters is that a reply doesn't turn into a wall of text.
const REPLY_LENGTHS = {
  kurz:     { sentences: 4,  lines: 5,  words: 35 },
  mittel:   { sentences: 7,  lines: 8,  words: 60 },
  lang:     { sentences: 11, lines: 12, words: 90 },
  sehrlang: { sentences: 16, lines: 18, words: 130 },
};
// One call, one set of parameters - so the per-figure settings get combined.
// The longest wins, because cutting a figure that is meant to be expansive off
// mid-thought reads worse than a brief figure saying a little more.
const LENGTH_ORDER = ['kurz', 'mittel', 'lang', 'sehrlang'];

// Live-Gespräch: Umfang je Längenstufe. Vorher galten dort unabhängig von der
// Einstellung "höchstens 4 Zeilen à zwei, drei Sätze" - auch "kurz" wurde lang.
const LIVE_SHAPE = {
  kurz:     { lines: 2, words: 45,  desc: 'Eine, höchstens zwei kurze Zeilen mit je ein, zwei Sätzen - knapp, direkt, auf den Punkt.' },
  mittel:   { lines: 3, words: 90,  desc: 'Höchstens 3 Zeilen, jede ein bis drei Sätze.' },
  lang:     { lines: 4, words: 140, desc: 'Höchstens 4 Zeilen, jede darf zwei, drei Sätze lang sein - koste den Moment aus.' },
  sehrlang: { lines: 6, words: 220, desc: 'Bis zu 6 Zeilen, ausführlich und genussvoll.' },
};
function replyLengthKey() {
  const playing = (typeof characters !== 'undefined') ? characters.filter(c => !c.isUser) : [];
  let best = 'kurz';
  if (!playing.length) return 'mittel';
  playing.forEach(c => {
    const key = LENGTH_ORDER.includes(c.replyLength) ? c.replyLength : 'mittel';
    if (LENGTH_ORDER.indexOf(key) > LENGTH_ORDER.indexOf(best)) best = key;
  });
  return best;
}
// 4.38: Selbstlauf im Hörspiel und in der Abendbegleitung als schneller Dialog. Vorher galt dort „etwa 8 Zeilen,
// je bis zu 60 Wörter" - lange Blöcke, die lange luden, und wer dazwischen etwas sagte, kam erst spät dran.
// Kurze Happen laden schneller, und deine Antwort passt öfter dazwischen.
const BRISK_AUTO = { words: 60, desc: 'Ein schneller Hörspiel-Dialog in kurzen Happen: höchstens 3 Zeilen, jede nur ein, zwei kurze Sätze, zusammen höchstens etwa 60 Wörter. Die Figuren werfen sich die Sätze zu, wie im echten Gespräch - lieber knapp und lebendig als ausführlich. Hör nach einem kleinen Schritt auf; gleich geht es von selbst weiter, und Til kann jederzeit dazwischenreden.' };
function briskAuto() {
  try { if (typeof hsp !== 'undefined' && hsp.active && !hsp.joined) return true; } catch (e) { quietErr(e); }
  try { if (typeof hostActive === 'function' && hostActive()) return true; } catch (e) { quietErr(e); }
  try { if (typeof rl !== 'undefined' && rl.active) return true; } catch (e) { quietErr(e); }   // 4.42: Zufallsbegegnung
  return false;
}
function liveShape() { return LIVE_SHAPE[replyLengthKey()] || LIVE_SHAPE.mittel; }

// Nach dem Erzeugen: (1) Schreibt das Modell eine Zeile für mich, endet die
// Antwort dort - alles danach reagiert auf etwas, das ich nie gesagt habe.
// (2) Hält es sich nicht an den Umfang, wird an einer Zeilen- bzw. Satzgrenze
// gekürzt. Marker und Audio-Tags zählen nicht als Wörter.
// Kleine Modelle mischen gelegentlich kyrillische oder asiatische Wörter in
// deutsche Sätze ("so gut выглядите", "uns妬"). Die Stimme würde sie
// vorlesen - sie fliegen raus. Ebenso Zeilen, die nur aus einer Zahl bestehen
// ("3"); deren Bewegungsmarker bleiben erhalten.
const FOREIGN_SCRIPT = /[\u0400-\u04FF\u0590-\u06FF\u0E00-\u0E7F\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF]+/g;
// 3.94: Entgleiste Antworten („weitergeIch: ( fejlőd Guam grijpe … .encode(") wurden vorgelesen.
const OTHER_SCRIPTS = /[\u0900-\u0DFF\u0E80-\u0FFF\u1000-\u109F\u10A0-\u10FF\u0530-\u058F]/;
function isGarbledLine(line) {
  const t = String(line || '').replace(/<<[^>]*>>/g, ' ').replace(/\[[^\]]*\]/g, ' ').replace(/^[^:*\n]{1,24}:\s*/, '');
  if (OTHER_SCRIPTS.test(t) || FOREIGN_SCRIPT.test(t)) { FOREIGN_SCRIPT.lastIndex = 0; return true; }
  FOREIGN_SCRIPT.lastIndex = 0;
  if (/\.encode\(|\bdef \w+\(|_[A-Z]{3,}|\{\}|"\)|\bundefined\b|\bnull\b\s*[,)]/.test(t)) return true;
  const words = t.split(/\s+/).filter(w => /\p{L}/u.test(w));
  if (words.length < 6) return false;
  const odd = words.filter(w => /[a-zäöüß][A-ZÄÖÜ]/.test(w) || /[őűâêîôûåøñãõ]/i.test(w) || w.replace(/[^\p{L}]/gu, '').length > 22).length;
  return odd / words.length > 0.25 && odd >= 3;
}
function isGarbled(text) { return String(text || '').split(/\n+/).some(isGarbledLine); }
function scrubReply(text) {
  let foreign = 0, bare = 0;
  const lines = String(text || '').split(/\n/).map(l => {
    if (isGarbledLine(l)) { logEvent('msg', { role: 'system', text: 'Unverständliche Zeile verworfen: ' + l.slice(0, 80) }); return (l.match(/<<[^>]*>>/g) || []).join(' '); }
    let cleaned = l.replace(FOREIGN_SCRIPT, () => { foreign++; return ''; }).replace(/[ \t]{2,}/g, ' ').replace(/\s+([,.!?])/g, '$1');
    // 4.02: einzelne englische Bindewörter mitten im Deutschen („…und ich sauge, while ich …") - nur zwischen zwei deutschen Wörtern
    if (localStorage.getItem('companion_lang') !== 'en') cleaned = cleaned.replace(/(?<=[a-zäöüß,] )(while|because|maybe|although)(?= (ich|du|er|sie|es|wir|ihr|mein|meine|dein|deine|sein|seine|ihr|ihre|der|die|das|den|dem|ein|eine)\b)/g, (w) => { foreign++; return { while: 'während', because: 'weil', maybe: 'vielleicht', although: 'obwohl' }[w]; });
    const core = cleaned.replace(/<<[^>]*>>/g, '').replace(/\[[^\]]*\]/g, '').replace(/^[^:\n]{1,24}:/, '').trim();
    if (core && !/\p{L}/u.test(core)) { bare++; return (cleaned.match(/<<[^>]*>>/g) || []).join(' '); }
    return cleaned;
  });
  if (foreign || bare) logEvent('msg', { role: 'system', text: `Antwort bereinigt: ${foreign ? foreign + ' fremdsprachige Stelle(n)' : ''}${foreign && bare ? ', ' : ''}${bare ? bare + ' Zeile(n) ohne Wörter' : ''}.` });
  return lines.join('\n');
}

function tidyReply(text, maxWords) {
  const meName = (characters.find(c => c.isUser) || {}).name;
  text = scrubReply(text);
  const lines = String(text || '').split(/\n+/).filter(l => l.trim());
  const out = [];
  let words = 0, cut = '';
  const count = l => l.replace(/<<[^>]*>>/g, ' ').replace(/\[[^\]]*\]/g, ' ').replace(/^[^:\n]{1,24}:/, ' ').split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length;
  for (const l of lines) {
    const m = l.replace(/<<[^>]*>>/g, '').trim().match(/^([^:*\n]{1,24}):/);
    if (m && meName && matchSpeakerName(m[1], [meName])) { cut = 'Zeile für dich'; break; }
    const n = count(l);
    if (out.length && maxWords && words + n > maxWords * 1.25) { cut = 'Umfang'; break; }
    if (!out.length && maxWords && n > maxWords * 1.6) {
      // Erste Zeile allein viel zu lang: am Satzende kürzen.
      const sentences = l.match(/[^.!?…]+[.!?…]+["“”»«)]*\s*/g) || [l];
      let acc = '', w = 0;
      for (const sent of sentences) { const k = count(sent); if (acc && w + k > maxWords * 1.25) break; acc += sent; w += k; }
      out.push(acc.trim()); words += w; cut = 'Umfang (Satz)'; break;
    }
    out.push(l); words += n;
  }
  if (!out.length) return { text, cut: '' };
  return { text: out.join('\n'), cut };
}

function replyLength() {
  const playing = (typeof characters !== 'undefined')
    ? characters.filter(c => !c.isUser)
    : [];
  let best = 'mittel';
  playing.forEach(c => {
    const key = LENGTH_ORDER.includes(c.replyLength) ? c.replyLength : 'mittel';
    if (LENGTH_ORDER.indexOf(key) > LENGTH_ORDER.indexOf(best)) best = key;
  });
  return REPLY_LENGTHS[best] || REPLY_LENGTHS.mittel;
}

// Counts how far the live scene has come, so the prompt can say where in the
// arc it is. Without this every exchange looks like the first one to the model,
// which is why a live scene used to plateau instead of building.
let sceneStep = 0;

// Wie schnell eine Szene zur Sache kommt. Früher war der Aufbau fest langsam,
// und eine eigene Vorgabe wie "komm schnell zur Sache" widersprach der
// eingebauten Anweisung "noch keine Steigerung" - welche gewann, entschied das
// Modell. Jetzt wird die Anweisung selbst ausgetauscht.
function pace(where) {
  const v = localStorage.getItem('companion_pace_' + where);
  // Der Kennenlern-Teil gehört zum Live-Gespräch; die Geschichte behält ihren
  // eigenen langsamen Aufbau.
  return v === 'zuegig' || v === 'direkt' ? v : 'langsam';
}

// Kennenlernen: Bei "langsam" wird in den ersten Ausschnitten nur geredet.
// Vorher war "langsam" nur ein Satz im Prompt für zwei Ausschnitte - und
// gleichzeitig verlangte ein fester Absatz, der Fokus liege "durchgehend auf
// dem, was körperlich geschieht", und eine Nachbearbeitung startete das Gerät
// ab der ersten Antwort. Beides ist in dieser Phase jetzt abgeschaltet.
const INTRO_STEPS = 6;
function introPhase(step) {
  return pace('live') === 'langsam' && step < INTRO_STEPS;
}
// ---------- Geräuschkulisse ----------
// Der Ort wird aus Szene und den letzten Nachrichten erkannt (die jüngste
// Erwähnung zählt). Ohne neuen Ort bleibt die bisherige Kulisse. Erzeugt wird
// über die Geräusch-Schnittstelle von ElevenLabs, nicht über die Stimme - sonst
// würde die Figur die Beschreibung vorlesen. Gespeichert wird dauerhaft.
const AMBIENCES = {
  bar:    { label: 'Bar',          re: /\b(bar|pub|kneipe|lounge|café|cafe|restaurant|theke|tresen)\b/g, prompt: 'Cozy bar ambience, quiet unintelligible background chatter, soft clinking glasses, distant muffled music' },
  club:   { label: 'Club',         re: /\b(club|disco|tanzfläche)\b/g, prompt: 'Muffled nightclub bass from the next room, low crowd murmur' },
  park:   { label: 'Park / Wald',  re: /\b(park|wald|garten|wiese|lichtung|bäumen|im freien|terrasse|vögel|vogelgezwitscher|zwitscher\w*)\b/g, prompt: 'Calm outdoor park ambience, gentle breeze in the trees, soft distant birdsong' },
  lake:   { label: 'See / Meer',   re: /\b(see|strand|meer|ufer|wellen|bucht)\b/g, prompt: 'Gentle lake shore ambience, small waves softly lapping, light breeze' },
  rain:   { label: 'Regen',        re: /\b(regen|regnet|gewitter)\b/g, prompt: 'Steady soft rain against a window, occasional distant thunder, cozy' },
  fire:   { label: 'Kaminfeuer',   re: /\b(kamin\w*|lagerfeuer|knister\w*|ofen|feuer (?:an|brennt|prasselt|lodert))\b/g, prompt: 'Softly crackling fireplace, warm quiet room' },
  shower: { label: 'Dusche / Bad', re: /\b(dusche|duschen|badewanne|wanne|whirlpool|schaumbad|bad|badezimmer|bades)\b/g, prompt: 'Warm shower running steadily in a tiled bathroom' },
  city:   { label: 'Stadt',        re: /\b(straße|hinterhof|balkon|dachterrasse)\b/g, prompt: 'Distant city at night, faint traffic hum, calm' },
  room:   { label: 'Zimmer',       re: /\b(schlafzimmer|bett|hotelzimmer|zimmer|wohnung|sofa|couch)\b/g, prompt: 'Quiet intimate bedroom at night, soft room tone, very faint distant city hum' },
};
const amb = { key: null, players: [], loopTimer: null, busy: false };
function ambienceEnabled() { return localStorage.getItem('companion_ambience') === 'true'; }
function ambVolume() {
  const v = parseInt(localStorage.getItem('companion_ambVol') || '25', 10);
  return Math.max(0.05, Math.min(0.6, (Number.isFinite(v) ? v : 25) / 100));
}
function detectAmbience() {
  const texts = [];
  for (let i = history.length - 1; i >= 0 && texts.length < 8; i--) {
    if (typeof history[i].content === 'string') texts.push(history[i].content);
  }
  texts.push(localStorage.getItem('companion_sceneDesc') || '');
  return detectAmbienceIn(texts);
}
// texts: neueste zuerst
function detectAmbienceIn(texts) {
  for (const raw of texts) {
    const t = raw.toLowerCase();
    let best = null, bestAt = -1;
    for (const [key, a] of Object.entries(AMBIENCES)) {
      a.re.lastIndex = 0;
      let m;
      while ((m = a.re.exec(t))) { if (m.index > bestAt) { bestAt = m.index; best = key; } }
    }
    if (best) return best;
  }
  return null;
}
async function ambienceBlob(key, fresh) {
  const dbKey = 'amb_v1_' + key;
  if (amb.blocked && !fresh) {
    try { const b = await dbGet(STORE_AUDIO, dbKey); if (b) return b; } catch (e) { quietErr(e); }
    return null;
  }
  if (fresh) { try { await dbDelete(STORE_AUDIO, dbKey); } catch (e) { quietErr(e); } }
  else { try { const b = await dbGet(STORE_AUDIO, dbKey); if (b) return b; } catch (e) { quietErr(e); } }
  const apiKey = apiKeyFor('companion_elevenKey');
  if (!apiKey) return null;
  const body = { text: AMBIENCES[key].prompt, duration_seconds: 22, prompt_influence: 0.4, loop: true, model_id: 'eleven_text_to_sound_v2' };
  const send = b => fetch('https://api.elevenlabs.io/v1/sound-generation', {
    method: 'POST', headers: { 'xi-api-key': apiKey, 'Content-Type': 'application/json' }, body: JSON.stringify(b),
  });
  let res = await send(body);
  if (!res.ok && (res.status === 400 || res.status === 422)) {
    // Ältere Schnittstelle ohne Schleife/Modellwahl: dann blendet die App selbst über.
    delete body.loop; delete body.model_id;
    try { res.body && res.body.cancel(); } catch (e) { quietErr(e); }   // sonst blieb der Platz im Anfrage-Limit 2 Minuten belegt
    res = await send(body);
  }
  if (!res.ok) {
    let detail = '';
    try { const b = await res.clone().json(); detail = b?.detail?.message || b?.detail?.status || ''; } catch (e) { quietErr(e); }
    logEvent('msg', { role: 'system', text: 'Geräuschkulisse: ElevenLabs-Fehler ' + res.status + (detail ? ' - ' + String(detail).slice(0, 150) : '') });
    try { res.body && res.body.cancel(); } catch (e) { quietErr(e); }
    if (res.status === 401 || res.status === 403) {
      // Fehlende Berechtigung ändert sich nicht von allein - nicht bei jeder
      // Antwort erneut versuchen, sondern einmal verständlich sagen, was fehlt.
      amb.blocked = true;
      addMsg('system', 'Geräuschkulisse: Dein ElevenLabs-Schlüssel darf keine Soundeffekte erzeugen (' + res.status + '). Die Stimmen gehen trotzdem, weil das eine eigene Berechtigung ist. Bei ElevenLabs in den Einstellungen des API-Schlüssels die Berechtigung für Soundeffekte (Sound Effects) einschalten - oder einen neuen Schlüssel mit allen Rechten anlegen und hier eintragen.');
    }
    return null;
  }
  const blob = await res.blob();
  dbPut(STORE_AUDIO, dbKey, blob).catch(quietErr); audioMetaTouch(dbKey);
  logEvent('msg', { role: 'system', text: 'Geräuschkulisse erzeugt: ' + AMBIENCES[key].label });
  return blob;
}
function fadeAudio(a, target, ms, done) {
  const start = a.volume, t0 = Date.now();
  if (a.__fade) clearInterval(a.__fade);   // zwei Blenden zugleich zogen gegeneinander
  const iv = a.__fade = setInterval(() => {
    const f = Math.min(1, (Date.now() - t0) / ms);
    try { a.volume = Math.max(0, Math.min(1, start + (target - start) * f)); } catch (e) { quietErr(e); }
    if (f >= 1) { clearInterval(iv); if (a.__fade === iv) a.__fade = 0; if (done) done(); }
  }, 60);
}
function stopAmbiencePlayers(ms) {
  clearTimeout(amb.loopTimer);
  const old = amb.players;
  amb.players = [];
  old.forEach(a => fadeAudio(a, 0, ms, () => { try { a.pause(); } catch (e) { quietErr(e); } }));
}
// Spielt die Kulisse in Dauerschleife, mit Überblendung an der Nahtstelle.
function loopAmbience(url, key) {
  if (amb.key !== key) return;
  const a = new Audio(url);
  a.volume = 0;
  a.play().catch(quietErr);
  amb.players.push(a);
  fadeAudio(a, ambTargetVolume(), 2500);
  const schedule = () => {
    const d = a.duration && isFinite(a.duration) ? a.duration : 20;
    amb.loopTimer = setTimeout(() => {
      if (amb.key !== key) return;
      fadeAudio(a, 0, 2500, () => { try { a.pause(); } catch (e) { quietErr(e); } amb.players = amb.players.filter(x => x !== a); });
      loopAmbience(url, key);
    }, Math.max(4000, (d - 2.5) * 1000));
  };
  if (a.readyState >= 1) schedule(); else a.addEventListener('loadedmetadata', schedule, { once: true });
}
async function setAmbience(key, fresh) {
  if (key === amb.key && !fresh) return;
  amb.key = key;
  if (key) setRoom(key);
  stopAmbiencePlayers(3000);
  updateAmbienceUI();
  if (!key || !ambienceEnabled() || isMuted) return;
  const blob = await ambienceBlob(key, fresh).catch(() => null);
  if (!blob || amb.key !== key) return;
  // Die vorige Kulisse freigeben, sobald sie ausgeblendet ist
  if (amb.url) { const old = amb.url; setTimeout(() => { try { URL.revokeObjectURL(old); } catch (e) { quietErr(e); } }, 8000); }
  amb.url = URL.createObjectURL(blob);
  loopAmbience(amb.url, key);
}
// 4.15: Ortswechsel - „wir gehen rüber ins Schlafzimmer", „sie führt dich hinaus auf die Lichtung" …
// Dann wechselt der Ort sofort (ohne die übliche Wartezeit): Geräuschkulisse und Nachhall wechseln, und alle
// kommen hörbar aus der Ferne an ihre Plätze im neuen Raum.
const MOVE_RE = /\b(gehen|geht|gehe|wechseln|wechselt|ziehen|zieht|bringen|bringt|führen|führt|folgen|folgt|nehmen|nimmt|laufen|läuft|schlendern|schlendert|tragen|trägt|ziehe|komm(t)? mit|lass(t)? uns)\b[^.!?\n]{0,50}?\b(ins|in die|in den|in das|zum|zur|an den|an die|ans|auf die|auf den|nach draußen|hinaus|hinüber|rüber|raus)\b[^.!?\n]{0,40}/gi;
function detectLocationMove(text) {
  const t = String(text || '').toLowerCase(); let m, found = null;
  MOVE_RE.lastIndex = 0;
  while ((m = MOVE_RE.exec(t))) { const key = detectAmbienceIn([m[0]]); if (key) found = { key, at: m[0] }; }
  return found;
}
// 4.22: Bilder an Wendepunkten - beim Ortswechsel und beim Höhepunkt entsteht ein Szenenbild, das kurz
// gedimmt über dem Gespräch auftaucht und wieder verblasst (im Vorhang: noch dunkler). Höchstens 3 pro Abend,
// mindestens 5 Minuten Abstand - jedes Bild kostet Venice-Guthaben. Nicht bei „Zu zweit"/„Wünsche ansprechen".
const turnImg = { conv: -1, n: 0, last: 0, busy: false };
function turnImagesOn() { return localStorage.getItem('companion_turnImages') !== '0'; }
function turnImage(why) {
  if (!turnImagesOn() || currentMode !== 'live' || !inSession() || turnImg.busy) return;
  if (typeof couple !== 'undefined' && (couple.active || talk.active)) return;
  if (!apiKeyFor('companion_apiKey_venice')) return;
  if (turnImg.conv !== convId) { turnImg.conv = convId; turnImg.n = 0; }
  if (turnImg.n >= 3 || Date.now() - turnImg.last < 300000) return;
  turnImg.busy = true; turnImg.n++; turnImg.last = Date.now();
  const conv = convId, t0 = Date.now();
  logEvent('msg', { role: 'system', text: `🖼 Wendepunkt (${why}) - Szenenbild wird gemalt (${turnImg.n}/3 heute Abend)` });
  // Erst die Antwort zum Wendepunkt abwarten, damit das Bild zeigt, was gerade passiert
  const wait = () => new Promise(res => { const tk = setInterval(() => { if ((activeReplies === 0 && Date.now() - t0 > 3000) || Date.now() - t0 > 25000) { clearInterval(tk); res(); } }, 500); });
  wait().then(() => makeSceneImage()).then(r => {
    if (!r || !r.dataUrl || conv !== convId || !inSession()) return;
    lastSceneImage = { dataUrl: r.dataUrl, prompt: r.prompt, createdAt: Date.now() };
    turnImageShow(r.dataUrl);
  }).catch(e => logEvent('msg', { role: 'system', text: 'Wendepunkt-Bild ging nicht: ' + e.message })).finally(() => { turnImg.busy = false; });
}
function turnImageShow(url) {
  const old = document.getElementById('turnImg'); if (old) old.remove();
  const curtain = els.padOverlay && els.padOverlay.style.display !== 'none';
  if (curtain && localStorage.getItem('companion_padImages') === 'true') { try { setPadImage(url); } catch (e) { quietErr(e); } return; }   // im Vorhang mit Bildern: dort weich einblenden
  const el = document.createElement('div'); el.id = 'turnImg';
  el.style.cssText = 'position:fixed; inset:0; z-index:2100; background:#000; opacity:0; transition:opacity 1.8s ease; cursor:pointer;';
  el.innerHTML = `<img src="${esc(url)}" alt="" style="width:100%; height:100%; object-fit:contain; filter:brightness(${curtain ? 0.45 : 0.8});">`;
  document.body.appendChild(el);
  const peak = curtain ? 0.6 : 0.92;
  requestAnimationFrame(() => requestAnimationFrame(() => { el.style.opacity = String(peak); }));
  const close = () => { el.style.opacity = '0'; setTimeout(() => el.remove(), 2000); };
  const tm = setTimeout(close, 9000);
  el.onclick = () => { clearTimeout(tm); close(); };
}
function applyLocationMove(text) {
  const mv = detectLocationMove(text);
  if (!mv || mv.key === (amb.key || amb.place)) return false;
  amb.place = mv.key;   // Ort auch ohne Geräuschkulisse merken (für den Nachhall)
  amb.pendingKey = null; amb.switchAt = Date.now();
  logEvent('msg', { role: 'system', text: `Ortswechsel: ${AMBIENCES[mv.key].label} („${mv.at.trim().slice(0, 60)}")` });
  setAmbience(ambienceEnabled() && !isMuted ? mv.key : null).catch(quietErr);
  if (!(ambienceEnabled() && !isMuted)) { try { setRoom(mv.key); } catch (e) { quietErr(e); } }
  // Alle kommen von weiter weg an ihren Platz im neuen Raum; alte Stellungen gelten nicht mehr
  try {
    Object.keys(voicePose).forEach(k => delete voicePose[k]);
    spatial.lastPos = spatial.lastPos || {};
    aiCharacters().filter(c => !c.isNarrator).forEach((c, i) => { const az = (seatOf(c.name) || 0) * 0.3 * Math.PI / 180, d = 2.6; spatial.lastPos[c.name] = [Math.sin(az) * d, 0, -Math.cos(az) * d]; });
  } catch (e) { quietErr(e); }
  return true;
}
function updateAmbience() {
  if (!ambienceEnabled() || isMuted) { if (amb.key) setAmbience(null); return; }
  const key = detectAmbience();
  // Nicht hin- und herspringen (Kamin → Wald → Kamin, nur weil jemand „draußen" sagte): ein neuer Ort muss
  // zweimal hintereinander erkannt werden, und gewechselt wird höchstens alle 90 s - außer es lief noch keiner
  if (key && key !== amb.key) {
    if (amb.key && (amb.pendingKey !== key || Date.now() - (amb.switchAt || 0) < 90000)) { amb.pendingKey = key; return; }
    amb.pendingKey = null; amb.switchAt = Date.now();
    logEvent('msg', { role: 'system', text: 'Geräuschkulisse: ' + AMBIENCES[key].label });
    setAmbience(key);
  } else amb.pendingKey = null;
}
// ---------- Musik ----------
// Drei Stimmungen, gewählt nach der Intensität der Bewegung. Gewechselt wird
// erst, wenn die neue Stimmung 20 Sekunden anhält - sonst würde bei jedem
// Tempowechsel umgeblendet.
const MUSIC_MOODS = {
  calm:    { label: 'ruhig' },
  sensual: { label: 'sinnlich' },
  driving: { label: 'treibend' },
};
// Stile mit je drei Stimmungen. "auto" wählt den Stil aus Szene und Gespräch.
const MUSIC_STYLES = {
  lounge: { label: 'Lounge', prompts: {
    calm: 'Slow sensual instrumental lounge music, soft Rhodes piano, warm bass, gentle brushed drums, late night intimate mood, 70 bpm, no vocals, seamless loop',
    sensual: 'Sensual downtempo deep house instrumental, warm pads, deep groovy bass, soft percussion, seductive late night atmosphere, 100 bpm, no vocals, seamless loop',
    driving: 'Driving dark electronic instrumental, pulsing bass, steady kick drum, rising synths, hypnotic and intense, 124 bpm, no vocals, seamless loop' } },
  elbenwald: { label: 'Elbenwald', prompts: {
    calm: 'Ethereal elven forest ambient music, soft celtic harp, airy wordless female humming, gentle wooden flute, shimmering chimes and distant birds, mystical and intimate, 70 bpm, instrumental, no lyrics, seamless loop',
    sensual: 'Sensual fantasy downtempo, flowing celtic harp arpeggios over warm deep bass, soft hand drums, breathy flute, moonlit elven forest at night, magical and seductive, 95 bpm, instrumental, no lyrics, seamless loop',
    driving: 'Hypnotic tribal fantasy music, pulsing frame drums and deep bass, soaring flute and harp, ritual dance in an ancient elven forest, primal and intense, 118 bpm, instrumental, no lyrics, seamless loop' } },
  orient: { label: 'Orient', prompts: {
    calm: 'Slow oriental chill music, soft oud, warm ney flute, gentle darbuka, incense-filled palace at night, sensual and calm, 70 bpm, instrumental, no vocals, seamless loop',
    sensual: 'Sensual oriental downtempo, oud melodies over deep bass, rolling darbuka and riq, belly dance atmosphere, seductive, 98 bpm, instrumental, no vocals, seamless loop',
    driving: 'Intense oriental electronic, fast darbuka rhythms, pulsing bass, swirling strings and oud, hypnotic desert night, 120 bpm, instrumental, no vocals, seamless loop' } },
  jazz: { label: 'Jazz-Bar', prompts: {
    calm: 'Smoky late night jazz, slow brushed drums, upright bass, soft piano, breathy tenor saxophone, intimate bar after midnight, 66 bpm, instrumental, seamless loop',
    sensual: 'Sensual neo-soul jazz, warm Rhodes, walking bass, laid-back groove, sultry muted trumpet, 90 bpm, instrumental, seamless loop',
    driving: 'Hot uptempo jazz-funk, driving bass and drums, punchy horns, energetic and sweaty, 118 bpm, instrumental, seamless loop' } },
  gothic: { label: 'Gothic', prompts: {
    calm: 'Dark gothic ambient, slow cello, deep organ pads, distant wordless choir, candlelit castle crypt, mysterious and seductive, 65 bpm, instrumental, no lyrics, seamless loop',
    sensual: 'Sensual dark wave, brooding bass, cold synths, slow heavy beat, velvet and candlelight, 92 bpm, instrumental, no vocals, seamless loop',
    driving: 'Intense dark industrial gothic, pounding drums, distorted bass, dramatic strings, relentless and primal, 122 bpm, instrumental, no vocals, seamless loop' } },
  techno: { label: 'Berlin-Techno', prompts: {
    calm: 'Minimal deep techno intro, soft hypnotic kick, warm sub bass, dark atmospheric pads, Berlin club at dawn, 110 bpm, instrumental, no vocals, seamless loop',
    sensual: 'Hypnotic dark Berlin techno, rolling bassline, crisp hi-hats, sensual and steamy warehouse club mood, 124 bpm, instrumental, no vocals, seamless loop',
    driving: 'Hard driving industrial techno, pounding four-on-the-floor kick, distorted rumble bass, relentless and raw, Berghain peak time, 136 bpm, instrumental, no vocals, seamless loop' } },
  kino: { label: 'Kino-Epos', prompts: {
    calm: 'Intimate cinematic score, soft piano and warm strings, slow and emotional, romantic tension, 65 bpm, instrumental, seamless loop',
    sensual: 'Sensual cinematic score, swelling strings over pulsing low synths, building romantic tension, 90 bpm, instrumental, seamless loop',
    driving: 'Epic cinematic climax, thundering drums, soaring strings and brass, overwhelming intensity, 120 bpm, instrumental, seamless loop' } },
  spa: { label: 'Wellness', prompts: {
    calm: 'Calm spa ambient music, soft singing bowls, gentle flowing water, warm pads, deeply relaxing massage room, 60 bpm, instrumental, seamless loop',
    sensual: 'Sensual spa downtempo, warm pads, soft handpan, gentle heartbeat pulse, oil massage atmosphere, 80 bpm, instrumental, seamless loop',
    driving: 'Warm tribal ambient, deep hand drums, rising pads, sauna heat and steam, 105 bpm, instrumental, seamless loop' } },
  latin: { label: 'Latin', prompts: {
    calm: 'Slow romantic bossa nova, nylon guitar, soft brushes, warm night in Rio, 70 bpm, instrumental, no vocals, seamless loop',
    sensual: 'Sensual tango, bandoneon, passionate violin, staccato piano, dark ballroom, 100 bpm, instrumental, seamless loop',
    driving: 'Fiery latin percussion, fast congas and timbales, driving bass, hot salsa night, 125 bpm, instrumental, no vocals, seamless loop' } },
  rnb: { label: 'R&B', prompts: {
    calm: 'Slow late night R&B instrumental, mellow Rhodes, deep bass, soft snaps, bedroom mood, 68 bpm, no vocals, seamless loop',
    sensual: 'Sensual slow jam R&B instrumental, silky synths, deep 808 bass, laid-back groove, seductive, 85 bpm, no vocals, seamless loop',
    driving: 'Intense dark trap R&B instrumental, hard 808s, fast hi-hats, moody synths, 140 bpm half-time feel, no vocals, seamless loop' } },
  klassik: { label: 'Klassik', prompts: {
    calm: 'Romantic classical chamber music, slow cello and piano, candlelit salon, tender and longing, 60 bpm, instrumental, seamless loop',
    sensual: 'Passionate classical string quartet, sensual flowing melody, rising tension, 88 bpm, instrumental, seamless loop',
    driving: 'Dramatic classical orchestra, furious strings, pounding timpani, wild and passionate allegro, 132 bpm, instrumental, seamless loop' } },
  synthwave: { label: 'Synthwave', prompts: {
    calm: 'Dreamy retro synthwave, warm analog pads, slow drum machine, neon night drive, 80 bpm, instrumental, no vocals, seamless loop',
    sensual: 'Sensual darksynth, pulsing arpeggios, deep analog bass, neon-lit bedroom, 100 bpm, instrumental, no vocals, seamless loop',
    driving: 'Driving outrun synthwave, fast arpeggios, punchy gated drums, high speed neon chase, 128 bpm, instrumental, no vocals, seamless loop' } },
  strand: { label: 'Strand', prompts: {
    calm: 'Warm tropical chill out, soft acoustic guitar, gentle steel drums, ocean breeze, sunset on the beach, relaxed and sensual, 72 bpm, instrumental, no vocals, seamless loop',
    sensual: 'Sensual tropical deep house, marimba, warm bass, light percussion, balmy night by the sea, 100 bpm, instrumental, no vocals, seamless loop',
    driving: 'Energetic tropical house, driving kick, bright plucks, steel drums, beach party heat, 122 bpm, instrumental, no vocals, seamless loop' } },
};
function currentMusicStyle() {
  const set = musicStyleSetting();
  if (set !== 'auto') return MUSIC_STYLES[set] ? set : 'lounge';
  const texts = [];
  if (typeof story !== 'undefined' && story.playing && story.chunks.length) {
    for (let k = story.index; k >= 0 && texts.length < 6; k--) texts.push(story.chunks[k].text || '');
  }
  for (let i = history.length - 1; i >= 0 && texts.length < 8; i--) if (typeof history[i].content === 'string') texts.push(history[i].content);
  texts.push(localStorage.getItem('companion_sceneDesc') || '');
  const t = texts.join(' ').toLowerCase();
  if (/\b(elb(?!e\b)|elfe\b|elfen|feen|zauber|magie|verwunschen|zauberwald|mondlicht)/.test(t)) return 'elbenwald';
  if (/\b(orient|harem|basar|wüste|sultan|palast|bauchtanz|hamam)/.test(t)) return 'orient';
  if (/\b(techno|berghain|kitkat|rave|tanzfläche|darkroom)/.test(t)) return 'techno';
  if (/\b(spa|massage|sauna|wellness|massageöl|whirlpool|badewanne|wanne|schaumbad|bad\b)/.test(t.replace(/\bspa(?=[a-zäöüß])/g, 'x'))) return 'spa';
  if (/\b(tango|salsa|rio\b|kuba|latino|bossa)/.test(t)) return 'latin';
  if (/\b(neon|retro|achtziger|cyber)/.test(t)) return 'synthwave';
  if (/\b(salon|kammermusik|cello|ballsaal|oper(?:nhaus|nball)?\b)/.test(t)) return 'klassik';
  if (/\b(jazz|bar\b|kneipe|lounge|whisky|saxophon)/.test(t)) return 'jazz';
  if (/\b(gothic|burg|schloss|vampir|kerker|gruft|kerzen)/.test(t)) return 'gothic';
  if (/\b(strand|meer|insel|palmen|bucht\b|brandung)/.test(t)) return 'strand';
  return 'lounge';
}
const music = { mood: null, style: null, pending: null, pendingSince: 0, players: [], loopTimer: null, blocked: false, suspended: false, run: 0, fails: 0, failedAt: 0, again: false };
// 5.43: Nach einem Fehler (Netz weg, Dienst überlastet) blieb es still, bis Stil oder Stimmung wechselte. Jetzt neuer Versuch nach
// 1, 3 und 10 Minuten, dann Ruhe - nicht bei fehlendem Schlüssel oder fehlender Berechtigung.
function musicRetryDue(now) {
  return !!(music.failedAt && !music.blocked && music.fails <= 3 && apiKeyFor('companion_elevenKey') && now - music.failedAt > [60000, 180000, 600000][music.fails - 1]);
}
function musicVolume() {
  const v = parseInt(localStorage.getItem('companion_musicVol') || '18', 10);
  return Math.max(0.05, Math.min(0.5, (Number.isFinite(v) ? v : 18) / 100));
}
function musicTargetVolume() { return musicVolume() * ((typeof spatial !== 'undefined' && spatial.speaking > 0) ? 0.45 : 1); }
function moodForNow() {
  const lvl = currentMotionLevel();
  const st = device1 && device1.getState ? device1.getState() : null;
  const moving = st && st.texture !== 'stop' && st.bpm > 0;
  if (!moving) return 'calm';
  // Standard: Die Musik gehört zum Ort, nicht zum Tempo. Die Intensität tragen
  // Figuren und Stimmen. Treibend wird es nur, wo der Ort selbst treibt (Club).
  if (!musicFollowsIntensity()) return currentMusicStyle() === 'techno' && lvl === 2 ? 'driving' : 'sensual';
  return lvl === 2 ? 'driving' : lvl === 1 ? 'sensual' : 'calm';
}
async function musicBlob(mood, fresh, styleOverride) {
  const style = styleOverride || currentMusicStyle();
  const dbKey = style === 'lounge' ? 'music_v1_' + mood : 'music_v1_' + style + '_' + mood;   // Lounge behält die alten Stücke
  if (fresh) { try { await dbDelete(STORE_AUDIO, dbKey); } catch (e) { quietErr(e); } }
  else { try { const b = await dbGet(STORE_AUDIO, dbKey); if (b) return b; } catch (e) { quietErr(e); } }
  if (music.blocked) return null;
  const apiKey = apiKeyFor('companion_elevenKey');
  if (!apiKey) return null;
  logEvent('msg', { role: 'system', text: 'Musik wird erzeugt: ' + MUSIC_STYLES[style].label + ', ' + MUSIC_MOODS[mood].label + ' …' });
  const res = await fetch('https://api.elevenlabs.io/v1/music', {
    method: 'POST', headers: { 'xi-api-key': apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: MUSIC_STYLES[style].prompts[mood], music_length_ms: 90000 }),
  });
  if (!res.ok) {
    let detail = '';
    try { const b = await res.clone().json(); detail = b?.detail?.message || b?.detail?.status || ''; } catch (e) { quietErr(e); }
    logEvent('msg', { role: 'system', text: 'Musik: ElevenLabs-Fehler ' + res.status + (detail ? ' - ' + String(detail).slice(0, 150) : '') });
    try { res.body && res.body.cancel(); } catch (e) { quietErr(e); }
    if (res.status === 401 || res.status === 403) {
      music.blocked = true;
      addMsg('system', 'Musik: Dein ElevenLabs-Schlüssel darf keine Musik erzeugen (' + res.status + '). Bei ElevenLabs in den Einstellungen des API-Schlüssels die Berechtigung für Musik einschalten - oder einen Schlüssel mit allen Rechten eintragen.');
    }
    return null;
  }
  const blob = await res.blob();
  dbPut(STORE_AUDIO, dbKey, blob).catch(quietErr); audioMetaTouch(dbKey);
  logEvent('msg', { role: 'system', text: 'Musik erzeugt: ' + MUSIC_STYLES[style].label + ', ' + MUSIC_MOODS[mood].label });
  return blob;
}
function stopMusicPlayers(ms) {
  clearTimeout(music.loopTimer);
  const old = music.players; music.players = [];
  old.forEach(a => fadeAudio(a, 0, ms, () => { try { a.pause(); } catch (e) { quietErr(e); } }));
}
function loopMusic(url, mood) {
  if (music.mood !== mood) return;
  const a = new Audio(url);
  a.volume = 0;
  a.play().catch(quietErr);
  music.players.push(a);
  fadeAudio(a, musicTargetVolume(), 4000);
  const schedule = () => {
    const d = a.duration && isFinite(a.duration) ? a.duration : 85;
    music.loopTimer = setTimeout(() => {
      if (music.mood !== mood) return;
      fadeAudio(a, 0, 4000, () => { try { a.pause(); } catch (e) { quietErr(e); } music.players = music.players.filter(x => x !== a); });
      loopMusic(url, mood);
    }, Math.max(8000, (d - 4) * 1000));
  };
  if (a.readyState >= 1) schedule(); else a.addEventListener('loadedmetadata', schedule, { once: true });
}
async function setMusic(mood, fresh) {
  const style = mood ? currentMusicStyle() : null;
  if (mood === music.mood && style === music.style && !fresh) return;
  music.mood = mood;
  music.style = style;
  const my = ++music.run;   // 5.43: kommt ein Stück erst nach einem Stilwechsel an, lief es zusätzlich zum neuen
  if (!music.again) music.fails = 0;
  music.again = false; music.failedAt = 0;
  stopMusicPlayers(4000);
  updateMusicUI();
  if (!mood || !musicEnabled() || isMuted) return;
  const blob = await musicBlob(mood, fresh).catch(() => null);
  if (my !== music.run) return;
  if (!blob) { music.failedAt = Date.now(); music.fails++; return; }
  music.fails = 0;
  // Das vorige Stück (rund 1,5 MB) freigeben, sobald es ausgeblendet ist
  if (music.url) { const old = music.url; setTimeout(() => { try { URL.revokeObjectURL(old); } catch (e) { quietErr(e); } }, 10000); }
  music.url = URL.createObjectURL(blob);
  loopMusic(music.url, mood);
}
function updateMusicUI() {
  if (els.musicNow) els.musicNow.textContent = music.mood ? (MUSIC_STYLES[music.style] ? MUSIC_STYLES[music.style].label + ', ' : '') + MUSIC_MOODS[music.mood].label : '-';
}
// Alle 2 Sekunden prüfen, ob die Stimmung wechseln soll.
setInterval(() => {
  if (!musicEnabled() || isMuted || music.suspended) { if (music.mood) setMusic(null); return; }
  const inScene = (typeof story !== 'undefined' && story.playing) || (typeof history !== 'undefined' && history.length > 0);
  if (!inScene) return;
  // Lautstärke mitziehen (5.40: stand vorher hinter den Rücksprüngen und lief fast nie)
  const a = music.players[music.players.length - 1];
  if (a && !a.paused && !a.__fade && Math.abs(a.volume - musicTargetVolume()) > 0.03) fadeAudio(a, musicTargetVolume(), 400);
  const want = moodForNow();
  if (!music.mood) { setMusic(want); return; }
  // Stilwechsel (z. B. Szene wechselt in den Elbenwald) gleich übernehmen
  if (currentMusicStyle() !== music.style) { music.pending = null; setMusic(want); return; }
  if (musicRetryDue(Date.now())) { const m = music.mood; music.pending = null; music.mood = null; music.again = true; setMusic(m); return; }
  if (want === music.mood) { music.pending = null; return; }
  if (music.pending !== want) { music.pending = want; music.pendingSince = Date.now(); return; }
  if (Date.now() - music.pendingSince > 20000) { music.pending = null; setMusic(want); }
}, 2000);

// ---------- Geräusche zur Handlung ----------
// Kurze Einzelgeräusche, ausgelöst von Stichworten im Text der Figur und genau
// in dem Abschnitt abgespielt, der sie enthält. Pro Geräusch gibt es eine
// Sperrzeit und insgesamt höchstens eines alle 20 Sekunden - sonst wird es
// zur Geräuschkulisse aus lauter Effekten.
const SFX_EVENTS = [
  // 4.16: Herz vor Tür - „Herzklopfen" / „mein Herz klopft" war bisher ein Türklopfen
  { key: 'heart',   label: 'Herzschlag',       re: /herzklopf\w*|herzschlag|herz\w*\s+(\w+\s+){0,2}(klopf\w*|pocht\w*|rast|hämmer\w*|pumpt|schlägt|pocht)|(klopf\w*|pocht\w*|hämmer\w*|rast)\s+(\w+\s+){0,2}(mein|dein|ihr|sein)\s+herz/, prompt: 'A close, deep human heartbeat heard with the ear pressed on a chest, steady and slightly fast, warm and muffled, no other sounds', dur: 4, cool: 90000 },
  { key: 'knock',   label: 'Klopfen',          re: /\b(es klopft|klopf\w* (\w+ ){0,2}(an|gegen) (die |der |deine |meine |eure |unsere )?(tür|türe|fenster|scheibe|wand)|an die tür (ge)?klopf\w*|pocht\w* an (die |der )?tür)\b/, prompt: 'Two firm knocks on a wooden door', dur: 2 },
  { key: 'whip',    label: 'Peitsche',         re: /\b(peitsche[nr]?|peitschenhieb\w*|reitgerte|gerte|flogger)\b(?!\s+(?:der|die|das)\s+(?:wind|regen|sturm|schnee|wellen|böen))|knall\w*.{0,25}\b(peitsche|gerte)\b/, prompt: 'A single sharp crack of a leather whip in a quiet room', dur: 1.5, cool: 15000 },
  { key: 'cuffs',   label: 'Handschellen',     re: /\bhandschelle\w*\b/,                                        prompt: 'Metal handcuffs clicking shut, a short rattle of the chain', dur: 2 },
  { key: 'chain',   label: 'Kette',            re: /\b(kette|ketten)\b.{0,25}\b(rassel\w*|klirr\w*|spann\w*)\b|kettenrasseln/, prompt: 'A heavy metal chain rattling and clinking', dur: 2.5 },
  { key: 'door',    label: 'Tür',              re: /\b(tür|türe)\b.{0,30}\b(öffne\w*|auf|zu|schließ\w*|fällt ins schloss)\b/, prompt: 'A wooden door opening slowly with a soft creak, then closing', dur: 3 },
  { key: 'clothes', label: 'Kleidung',         re: /\b(auszieh\w*|zieh\w* .{0,25}\baus\b|reißverschluss|streif\w* .{0,25}(stoff|kleid|hemd|bluse|hose|slip|bh)|knöpf\w* .{0,15}auf)\b/, prompt: 'Clothes rustling and a zipper being pulled down slowly', dur: 3 },
  { key: 'glass',   label: 'Gläser',           re: /(anstoßen|stoß\w* (\w+ ){0,3}(mit (den |unseren |euren )?gläsern|auf (dich|uns|euch|den abend))|gläser\w*|\bglas\b|\bprost\b|schenk\w* .{0,15}\bein\b|einschenk\w*)/,          prompt: 'Two wine glasses clinking together, then wine being poured', dur: 3 },
  { key: 'window',  label: 'Fenster',          re: /\b(fenster|dach|dachluke|terrassentür)\b.{0,30}\b(öffne\w*|auf|aufgestoßen|aufreiß\w*)\b|öffne\w* .{0,20}\b(fenster|dach)\b/, prompt: 'A large window being opened, then fresh outside air and distant birdsong flowing in', dur: 4 },
  { key: 'birds',   label: 'Vögel',            re: /\b(vögel|vogel|zwitscher\w*|spatzen|amseln|flattern\w*)\b/, prompt: 'A flock of small birds fluttering in through an open window, wings flapping, lively chirping and singing close by', dur: 6 },
  { key: 'hand',    label: 'Hand',             re: /(\b(hand|hände|händen|finger\w*|faust)\b.{0,40}(umschließ|umfass|pump|wichs)|\bwichs\w*|runterhol\w*|handjob)/, prompt: 'Rhythmic soft skin rubbing sounds of a hand stroking, slightly wet and intimate', dur: 4 },
  { key: 'kiss',    label: 'Kuss',             re: /\b(küss\w*|kuss|knutsch\w*)\b/,                                prompt: 'Soft intimate kissing sounds, lips gently smacking', dur: 3 },
  { key: 'steps',   label: 'Schritte',         re: /\b(schritte|schreitet|kommt (herein|näher|zu dir)|geht (hinüber|rüber|zu dir|zum|zur|durch den raum)|barfuß über)\b/, prompt: 'Slow footsteps on a wooden floor, then stopping', dur: 3 },
  { key: 'bed',     label: 'Bett',             re: /\b(bett|matratze|bettgestell)\b.{0,30}\b(knarr\w*|quietsch\w*|wackel\w*|bebt|ächz\w*|schaukel\w*)|\b(knarr\w*|quietsch\w*|ächz\w*)\b.{0,20}\b(bett|matratze)\b/, prompt: 'An old wooden bed creaking rhythmically, mattress springs', dur: 4 },
  { key: 'slap',    label: 'Klaps',            re: /\b(klaps|klatsch\w*|haut auf den|auf (den|deinen|meinen) (po|hintern))\b/, prompt: 'A single sharp playful slap on bare skin', dur: 1.5 },
  { key: 'skin',    label: 'Körper',           re: /\b(stöß\w*|stoß\w*|reite\w*|haut an haut|rammt?\w*)\b/,          prompt: 'Rhythmic soft skin-on-skin slapping sounds, bodies moving together', dur: 4 },
  { key: 'wet',     label: 'Nasse Geräusche',  re: /\b(schmatz\w*|glitsch\w*|gleitgel)\b|\b(nass\w*|feucht\w*)\b(?!\s+(vom|von|wie)\s+(regen|tau|gras|schnee))(?!\s+(luft|gras|wiese|haare|straße))|(^|\s)öl\b/,       prompt: 'Soft wet squelching sounds, slow and rhythmic', dur: 3 },
  { key: 'sheets',  label: 'Decke',            re: /\b(decke|bettdecke|kissen|laken)\b|\b(legt|setzt|lässt|wirft) (sich|dich) .{0,15}\b(aufs|ins|auf das) bett\b/,                                    prompt: 'Bed sheets and a duvet rustling softly', dur: 2.5 },
];
const SFX_COOLDOWN_MS = 60000;
const SFX_GLOBAL_GAP_MS = 20000;
const sfxLastPlayed = {};
let sfxLastAny = 0;
const sfxUrls = new Map();
async function sfxUrl(ev) {
  if (sfxUrls.has(ev.key)) return sfxUrls.get(ev.key);
  const dbKey = 'sfx_v1_' + ev.key;
  let blob = null;
  try { blob = await dbGet(STORE_AUDIO, dbKey); } catch (e) { quietErr(e); }
  if (!blob) {
    if (amb.blocked) return null;
    const apiKey = apiKeyFor('companion_elevenKey');
    if (!apiKey) return null;
    const res = await fetch('https://api.elevenlabs.io/v1/sound-generation', {
      method: 'POST', headers: { 'xi-api-key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: ev.prompt, duration_seconds: ev.dur, prompt_influence: 0.5 }),
    });
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) amb.blocked = true;
      logEvent('msg', { role: 'system', text: 'Geräusch „' + ev.label + '": ElevenLabs-Fehler ' + res.status });
      try { res.body && res.body.cancel(); } catch (e) { quietErr(e); }
      return null;
    }
    blob = await res.blob();
    dbPut(STORE_AUDIO, dbKey, blob).catch(quietErr); audioMetaTouch(dbKey);
    logEvent('msg', { role: 'system', text: 'Geräusch erzeugt: ' + ev.label });
  }
  const url = URL.createObjectURL(blob);
  sfxUrls.set(ev.key, url);
  return url;
}
// Plant höchstens ein Geräusch pro Antwort: das erste passende Stichwort, dessen
// Sperrzeit abgelaufen ist. Gibt { [Abschnitt]: Ereignis } zurück und lädt das
// Geräusch schon vorab, damit es rechtzeitig bereit ist.
function planSfx(pieces) {
  const plan = {};
  if (!sfxEnabled() || isMuted) return plan;
  if (introPhase(sceneStep) || readyHoldActive()) return plan;
  const now = Date.now();
  if (now - sfxLastAny < SFX_GLOBAL_GAP_MS) return plan;
  for (let i = 0; i < pieces.length; i++) {
    const t = String(pieces[i].text || '').toLowerCase();
    const ev = SFX_EVENTS.find(e => e.re.test(t) && now - (sfxLastPlayed[e.key] || 0) > (e.cool || SFX_COOLDOWN_MS));
    if (ev) {
      plan[i] = ev;
      sfxUrl(ev).catch(() => null);
      break;
    }
  }
  return plan;
}
async function playSfx(ev, generation) {
  const url = await sfxUrl(ev).catch(() => null);
  if (!url || isMuted || playbackGeneration !== generation) return;
  sfxLastPlayed[ev.key] = sfxLastAny = Date.now();
  logEvent('msg', { role: 'system', text: 'Geräusch: ' + ev.label });
  const a = new Audio(url);
  a.volume = Math.min(1, ambVolume() * 2.2);
  routeAudio(a, 'sfx', null, '');
  a.play().catch(quietErr);
}

function updateAmbienceUI() {
  if (els.ambNow) els.ambNow.textContent = amb.key ? 'jetzt: ' + AMBIENCES[amb.key].label : '-';
}

// ---------- Augen zu: Steuerfläche ----------
// Ein Punkt auf dunklem Bildschirm: oben/unten = Tempo, links/rechts = Hublänge.
// Der Wunsch wirkt nicht sofort, sondern ab der nächsten Antwort und dann
// allmählich: Die Figur leitet die Handlung dorthin, und die App schiebt die
// Bewegung über etwa 20 Sekunden schrittweise zum Wunsch (höchstens 70 %).
const motionWish = { active: false, speed: 0.5, stroke: 0.5, since: 0, rampStart: 0 };
const WISH_BPM_MIN = 15, WISH_BPM_MAX = 180;
function wishBpm() { return Math.round(WISH_BPM_MIN + motionWish.speed * (WISH_BPM_MAX - WISH_BPM_MIN)); }

function wishWords() {
  const sp = motionWish.speed < 0.25 ? 'sehr langsam' : motionWish.speed < 0.5 ? 'langsam' : motionWish.speed < 0.75 ? 'zügig' : 'schnell und heftig';
  const st = motionWish.stroke < 0.33 ? 'kurze Bewegungen' : motionWish.stroke < 0.66 ? 'mittlere Bewegungen' : 'lange, volle Bewegungen';
  return { sp, st };
}
function wishFactor() {
  if (!motionWish.active || !motionWish.rampStart) return 0;
  return Math.min(0.7, Math.max(0, (Date.now() - motionWish.rampStart) / 20000) * 0.7 + 0.15);
}
// Im Gerät angewendet (vor dem Hinhalte-Deckel, der Vorrang hat).
// ---------- Färbung: wer spricht und was gerade passiert, spürt man am Gerät ----------
// Die KI wählt die Bewegung; die App neigt sie zusätzlich leicht nach der Handschrift der sprechenden Figur
// (bestimmt, zärtlich, neckend, drängend, folgsam) und nach der Handlung im Text (Mund, Hand, Reiten, …).
const motionTint = { who: '', style: '', act: '', actAt: 0, logged: '' };
const TINT_ACTS = [
  ['erstmal', /(zum ersten mal|erstes mal|noch nie|ganz vorsichtig|vorsichtig ausprobieren|langsam herantasten|tastet sich)/],
  ['hinten', /(von hinten|auf allen vieren|doggy|kniet vor dir und reckt|streckt dir (ihren|den) (po|hintern))/],
  ['reiten', /(reitet|reite dich|(?<![a-zäöüß])ritt(?![a-zäöüß])|auf dir (sitzt|sitzend)|setzt sich auf dich|lässt sich auf dich sinken|kreist (mit )?(ihrem|dem) becken|hüften kreisen)/],
  ['mund', /(mund(?!winkel)|lippen|zunge|lutsch|saugt|saugen|bläst|blasen|leckt|lecken)/],
  ['brust', /(brüste|busen|zwischen (ihren|meinen) brüsten)/],
  ['hand', /((?<![a-zäöüß])(?:hand|hände|händen|finger|fingern|fingerspitzen|faust)(?![a-zäöüß])|umschließt|umfasst|reibt|massiert)/],
];
const TINT_ACT_NAMES = { erstmal: 'zum ersten Mal', hinten: 'von hinten', reiten: 'Reiten', mund: 'Mund', brust: 'Brüste', hand: 'Hand' };
const TINT_STYLE_NAMES = { control: 'bestimmt', tender: 'zärtlich', tease: 'neckend', urge: 'drängend', follow: 'folgsam' };
function tintOn() { return localStorage.getItem('companion_tint') !== '0'; }
function tintStyleOf(name) {
  const c = (typeof characters !== 'undefined' ? characters : []).find(x => x.name === name && !x.isUser && !x.isNarrator); if (!c) return '';
  const ax = axesFor(c); if (ax && AXIS_TYPE_KEY[ax.top]) return AXIS_TYPE_KEY[ax.top];
  const sc = deviceStyleScores(c), top = Object.entries(sc).sort((a, b) => b[1] - a[1])[0];
  return top && top[1] >= 3 ? top[0] : '';
}
function setMotionTint(role, text) {
  try { if (typeof hsp !== 'undefined' && hsp.active && !hsp.joined && /(hülse|zwischen deinen beinen|in den mund|deinen schwanz|seinen schwanz|umschließt (dich|ihn)|reitet (dich|ihn)|zieht (dich|ihn) aus|nackt)/i.test(String(text || '')) && Date.now() - (hsp.invitedAt || 0) > 90000) hsInvite(); } catch (e) { quietErr(e); }
  if (role && role !== 'narrator') { const st = tintStyleOf(role); if (st || motionTint.who !== role) { motionTint.who = role; motionTint.style = st; } }
  const t = String(text || '').toLowerCase(); let best = null;
  TINT_ACTS.forEach(([k, re]) => { const g = new RegExp(re.source, 'g'); let m, last = -1; while ((m = g.exec(t))) last = m.index; if (last >= 0 && (!best || last > best.i)) best = { k, i: last }; });
  if (best) { motionTint.act = best.k; motionTint.actAt = Date.now(); }
  else if (Date.now() - motionTint.actAt > 45000) motionTint.act = '';
  // 4.11: Wer führt das Gerät? Die Figur, die in ihrer Zeile selbst Hand anlegt (oder „ich übernehme" sagt);
  // in einer Erzählzeile die eine genannte Figur, die etwas tut.
  try {
    let who = '';
    if (role && role !== 'narrator' && (best || isHandover(t))) who = role;
    else if (role === 'narrator' && best) { const named = aiCharacters().filter(c => !c.isNarrator && t.includes(String(c.name).split(' ')[0].toLowerCase())); if (named.length === 1) who = named[0].name; }
    if (who) { deviceLead.who = who; deviceLead.at = Date.now(); }
  } catch (e) { quietErr(e); }
}
const deviceLead = { who: '', at: 0 };
function tintRange(low, high, bpm) {
  let lo = low, hi = high, b = bpm, len = Math.max(40, hi - lo), mid = (lo + hi) / 2;
  const act = motionTint.act && Date.now() - motionTint.actAt < 45000 ? motionTint.act : '';
  switch (act) {
    case 'mund': len = Math.max(140, len * 0.6); mid = Math.max(mid, 999 - len / 2 - (999 - hi) * 0.5); break;      // kürzer, an der Spitze
    case 'hand': len = Math.max(len, 650); break;                                                                       // ganze Länge, gleichmäßig
    case 'reiten': len = Math.max(200, len * 0.75); mid = Math.min(mid, 330); b *= 0.92; break;                         // tief unten (0 = ganz tief), etwas schwerer
    case 'brust': len = Math.max(200, len * 0.75); b *= 0.9; break;                                                     // weich, gleitend
    case 'hinten': len = Math.max(len, 600); b *= 1.06; break;                                                          // lang und kräftig
    case 'erstmal': len = Math.max(140, len * 0.7); b *= 0.75; break;                                                    // zart, langsam
  }
  switch (motionTint.style) {
    case 'control': len *= 1.1; b *= 0.92; break;
    case 'tender': b *= 0.88; break;
    case 'tease': len *= 0.85; mid += 40; break;
    case 'urge': len *= 1.1; b *= 1.1; break;
    case 'follow': b *= 0.95; break;
  }
  len = Math.min(999, len); mid = Math.max(len / 2, Math.min(999 - len / 2, mid));
  return { low: Math.round(mid - len / 2), high: Math.round(mid + len / 2), bpm: Math.max(10, Math.round(b)) };
}
function tintLog(num) {
  const act = motionTint.act && Date.now() - motionTint.actAt < 45000 ? motionTint.act : '';
  const k = [motionTint.who, motionTint.style, act].join('|'); if (k === motionTint.logged || (!motionTint.style && !act)) return; motionTint.logged = k;
  logEvent('msg', { role: 'system', text: `Gerät ${num} Färbung: ${[motionTint.style ? (motionTint.who + ' ' + TINT_STYLE_NAMES[motionTint.style]) : '', act ? TINT_ACT_NAMES[act] : ''].filter(Boolean).join(' · ')}` });
}
function tintMotion(req, num) {
  if (!tintOn() || !req || req.muster) return req;
  const tex = req.texture || 'smooth'; if (tex === 'stop' || tex === 'hold' || tex === 'tremor' || !Number.isFinite(req.low) || !Number.isFinite(req.high)) return req;
  const r = tintRange(req.low, req.high, req.bpm || 60); tintLog(num || 1);
  const out = Object.assign({}, req, r);
  if (motionTint.style === 'tender' && tex === 'pulse') out.texture = 'smooth';
  if (motionTint.act === 'hinten' && tex === 'smooth' && Math.random() < 0.5) out.texture = 'pulse';
  return out;
}
// Markenzeichen am Gerät: eine kurze Folge in der Marker-Sprache, je Figur gespeichert (Feld sigMotion)
// 5.49: Die echten, aus Aufnahmen gelernten Abläufe dauern 30-100 s. Im Markenzeichen werden sie auf die angegebene Dauer gerafft („reiten 6s"),
// jeder Abschnitt behält dabei mindestens einen ganzen Hub - die Wechsel bleiben spürbar.
function sigRealPattern(x) {
  const m = String(x).trim().toLowerCase().match(/^(?:muster\s+)?(reiten|von_hinten|umschlossen|wechselspiel|necken_bis_finale)(?:\s+(langsam|mittel|schnell))?(?:\s+(\d+(?:[.,]\d+)?)\s*s\w*)?$/); if (!m) return null;
  const want = Math.max(2000, Math.min(20000, m[3] ? parseFloat(m[3].replace(',', '.')) * 1000 : 6000)), src = expandPattern(m[1], m[2] || 'mittel'); if (!src) return null;
  const total = src.reduce((t, s) => t + (s.ms || 6000), 0), out = []; let left = want;
  for (const s of src) { if (left < 250) break; const min = s.type === 'osc' ? 60000 / Math.max(20, s.bpm) : 250, ms = Math.min(left, Math.max(min, (s.ms || 6000) * want / total)); if (ms < min * 0.6 && out.length) break; out.push(Object.assign({}, s, { ms: Math.round(ms) })); left -= ms; }
  if (left > 0 && out.length) out[out.length - 1].ms += Math.round(left);
  return { type: 'pattern', steps: out };
}
function parseSigMotion(text) {
  const parts = String(text || '').replace(/^<<|>>$/g, '').split('|').map(x => x.trim()).filter(Boolean);
  if (parts.length < 2 || parts.length > 14) return null;
  const steps = parts.map(x => sigRealPattern(x) || parseMotionStepLoose(x)); if (steps.some(x => !x)) return null;
  // 5.49: Fahrten ohne Angabe laufen im Markenzeichen weich an und aus statt schnurgerade; kurze (unter 0,7 s) bleiben ein klarer Ruck
  const soft = naturalOn();
  const flat = steps.flatMap(st => st.type === 'pattern' ? st.steps : [st]).filter(st => st.type !== 'sigref').map(st => soft && st.type === 'move' && !st.ease && st.ms >= 700 ? Object.assign({}, st, { ease: 'sine' }) : st);
  let total = 0; flat.forEach(st => { if (st.type === 'osc' && !st.ms) st.ms = 3000; total += st.ms || 0; });
  if (total < 1500 || total > 45000) return null;
  return flat;
}
// Lesbarer Ablauf mit Sekunden - damit die Figur genau dazu passend spricht und handelt
function sigMotionHuman(steps) {
  if (!steps) return ''; let t = 0; const sec = x => (Math.round(x / 100) / 10).toString().replace('.', ',');
  const where = (lo, hi) => hi - lo > 600 ? 'über die ganze Länge' : hi > 800 ? 'oben an der Spitze' : lo < 250 ? 'ganz tief' : 'in der Mitte';
  const L = [];
  steps.forEach(st => { const a = t; t += st.ms || 0; let lb = '';
    if (st.type === 'move') lb = st.to > 800 ? 'hoch zur Spitze' : st.to < 250 ? 'ganz hinunter' : 'zur Mitte';
    else if (st.type === 'hold') lb = 'Stillstand';
    else if (st.type === 'osc') lb = `${st.texture === 'tremor' ? 'Zittern' : st.texture === 'pulse' ? 'harte Stöße' : st.texture === 'accel' ? 'immer schneller' : st.texture === 'sine' ? 'weiche, runde Züge' : st.bpm < 50 ? 'langsame Züge' : st.bpm > 140 ? 'schnelle Hübe' : 'gleichmäßige Hübe'} ${where(st.low, st.high)}`;
    if (!lb) return; const last = L[L.length - 1];
    if (last && (last.lb === lb || (lb === 'Stillstand' && t - a < 1000 && last.lb !== 'Stillstand' && L.length && /Hübe|Züge/.test(last.lb) && false))) last.t = t; else L.push({ a, t, lb }); });
  // kurze Pausen zwischen gleichen Hüben gehören zum Muster („mit kurzen Pausen")
  const M = []; L.forEach(x => { const p = M[M.length - 1], q = M[M.length - 2]; if (p && q && p.lb === 'Stillstand' && p.t - p.a <= 1000 && q.lb === x.lb) { q.t = x.t; q.pauses = true; M.pop(); } else M.push(Object.assign({}, x)); });
  return M.map(x => `${sec(x.a)}-${sec(x.t)} s ${x.lb}${x.pauses ? ' (mit kurzen Pausen)' : ''}`).join(' · ');
}
let sigLockUntil = 0;   // solange ihr Markenzeichen läuft, unterbrechen andere Marker derselben Antwort es nicht (ein Stopp schon)
function sigStepsFor(name) {
  const c = (typeof characters !== 'undefined' ? characters : []).find(x => x.name === name) || (figureByName(name) ? latestVersion(figureByName(name)) : null);
  return c ? parseSigMotion(c.sigMotion) : null;
}
function duettSteps() {
  const own = characters.filter(c => !c.isUser && !c.isNarrator).map(c => ({ c, st: parseSigMotion(c.sigMotion) })).filter(x => x.st);
  if (own.length < 2) return null;
  // in Stücke von etwa 4 s schneiden und reihum verflechten; Pausen werden kürzer, damit es dichter wird
  const chunks = own.map(x => { const out = []; let cur = [], t = 0; x.st.forEach(st => { const s2 = Object.assign({}, st, st.type === 'hold' ? { ms: Math.min(st.ms, 700) } : {}); cur.push(s2); t += s2.ms || 0; if (t >= 4000) { out.push(cur); cur = []; t = 0; } }); if (cur.length) out.push(cur); return out; });
  const res = []; for (let k = 0; k < Math.max(...chunks.map(c => c.length)) && res.length < 40; k++) chunks.forEach(c => { if (c[k]) res.push(...c[k]); });
  return { steps: res, names: own.map(x => x.c.name.split(' ')[0]) };
}
// Nach einem Markenzeichen (oder Duett) kommt das Gerät erst zur Ruhe: abbremsend tief hinunter, kurz still, dann ganz ruhig und weich tief unten -
// so bleibt das Markenzeichen klar abgegrenzt und läuft nicht im letzten (oft sehr schnellen) Tempo weiter
const SIG_CALM = () => [{ type: 'move', to: 90, ms: 1500, ease: 'out', noTint: true }, { type: 'hold', ms: 1500, noTint: true }, { type: 'osc', low: 60, high: 330, bpm: 12, texture: 'sine', ms: 0, noTint: true }];
const sigCalmMs = 3000;
function resolveSigSteps(steps) {
  if (!Array.isArray(steps)) return steps;
  return steps.flatMap(st => { if (!st) return [st];
    if (st.type === 'duettref') { const d = duettSteps(); if (d) { sigLockUntil = Date.now() + d.steps.reduce((t, x) => t + (x.ms || 0), 0); if (device1.isConnected()) sigBar(d.names.join(' & ') + ' (Duett)', d.steps); logEvent('msg', { role: 'system', text: `Duett am Gerät: ${d.names.join(' & ')} (${Math.round((sigLockUntil - Date.now()) / 1000)} s)` }); sigLockUntil += sigCalmMs; return d.steps.map(x => Object.assign({}, x, { noTint: true })).concat(SIG_CALM()); } return expandPattern('wirbel', 'mittel'); } if (st.type === 'sigref') { const own = sigStepsFor(motionTint.who); if (own) { sigLockUntil = Date.now() + own.reduce((t, x) => t + (x.ms || 0), 0); if (device1.isConnected()) sigBar(motionTint.who, own); logEvent('msg', { role: 'system', text: `Markenzeichen am Gerät: ${motionTint.who} (${Math.round((sigLockUntil - Date.now()) / 1000)} s)` }); sigLockUntil += sigCalmMs; return own.map(x => Object.assign({}, x, { noTint: true })).concat(SIG_CALM()); } return expandPattern('locken', 'mittel'); } if (st.type === 'pattern') return [Object.assign({}, st, { steps: resolveSigSteps(st.steps) })]; return [st]; });
}
function tintSteps(steps, num) {
  steps = resolveSigSteps(steps);
  if (!tintOn() || !Array.isArray(steps)) return steps;
  return steps.map(st => st && st.type === 'osc' && st.texture !== 'tremor' && !st.noTint ? Object.assign({}, st, tintRange(st.low, st.high, st.bpm || 60)) : st.type === 'pattern' ? Object.assign({}, st, { steps: tintSteps(st.steps, num) }) : st);
}
function wishRequest(req, limits) {
  const f = wishFactor();
  if (!f || !req) return req;
  // Innerhalb der eingestellten Gerätegrenzen bleiben: Sonst schnitt das Gerät
  // z. B. 604-996 bei 860 ab, und aus "lang" wurde doch wieder kurz.
  const lo0 = limits && Number.isFinite(limits.minPos) ? limits.minPos : 0;
  const hi0 = limits && Number.isFinite(limits.maxPos) ? limits.maxPos : 999;
  const span = Math.max(50, hi0 - lo0);
  const tex = req.texture || 'smooth';
  if (tex === 'stop' || tex === 'hold') return req;
  const bpm = (req.bpm || 0) + (wishBpm() - (req.bpm || 0)) * f;
  const lo = req.low ?? 350, hi = req.high ?? 650;
  const wantLen = 150 + motionWish.stroke * (span - 150);
  const len = Math.min(span, (hi - lo) + (wantLen - (hi - lo)) * f);
  const mid = Math.max(lo0 + len / 2, Math.min(hi0 - len / 2, (lo + hi) / 2));
  return Object.assign({}, req, { bpm: Math.round(bpm), low: Math.round(mid - len / 2), high: Math.round(mid + len / 2) });
}
function wishBlock() {
  if (!motionWish.active) return '';
  const w = wishWords();
  return `\n\nMEIN WUNSCH ZUM TEMPO (live von mir gemeldet): ${w.sp}, ${w.st}. Leite die Handlung in dieser Antwort behutsam dorthin - nicht schlagartig, sondern so, dass es sich natürlich ergibt, und dein Sprechen passt sich dem Tempo an. Nenne keine Zahlen und erwähne keinen Regler.`;
}
// Beginnt die nächste Antwort zu sprechen, startet die allmähliche Anpassung.
function wishOnReplyStart() {
  if (motionWish.active && motionWish.since > motionWish.rampStart) motionWish.rampStart = Date.now();
}
function setWishFromPad(x, y) {
  // Wer auf der Fläche nach mehr verlangt, hat die Kante hinter sich.
  if (typeof edgeCapActive === 'function' && edgeCapActive()) endEdge('Steuerfläche');
  motionWish.stroke = Math.max(0, Math.min(1, x));
  motionWish.speed = Math.max(0, Math.min(1, 1 - y));
  if (!motionWish.active) logEvent('msg', { role: 'system', text: 'Steuerfläche aktiv.' });
  motionWish.active = true;
  motionWish.since = Date.now();
}

// ---------- Pulsgurt (Bluetooth Heart Rate Service) ----------
// Standard-Dienst 0x180D, den Polar und fast alle Brustgurte anbieten.
const hr = { device: null, bpm: 0, history: [], rr: [], connected: false, lastAutoEdge: 0, lastLog: 0, retries: 0 };
function hrMean(t0, t1) {
  const v = hr.history.filter(h => h.t >= t0 && h.t <= t1).map(h => h.bpm);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}
function rmssd(t0, t1) {
  const v = hr.rr.filter(r => r.t >= t0 && r.t <= t1).map(r => r.ms);
  if (v.length < 6) return null;
  let sum = 0; for (let i = 1; i < v.length; i++) sum += (v[i] - v[i - 1]) ** 2;
  return Math.sqrt(sum / (v.length - 1));
}
function hrFiguresEnabled() { return localStorage.getItem('companion_hrFigures') !== 'false'; }
function hrEdgeAt() { return parseInt(localStorage.getItem('companion_hrEdge') || '0', 10); }
function hrRest() {
  const vals = hr.history.map(h => h.bpm).sort((a, b) => a - b);
  if (vals.length < 10) return 0;
  return vals[Math.floor(vals.length * 0.1)];
}
function hrTrend() {
  const now = Date.now();
  const recent = hr.history.filter(h => now - h.t < 10000).map(h => h.bpm);
  const before = hr.history.filter(h => now - h.t >= 25000 && now - h.t < 40000).map(h => h.bpm);
  if (!recent.length || !before.length) return 'gleichmäßig';
  const d = recent.reduce((a, b) => a + b, 0) / recent.length - before.reduce((a, b) => a + b, 0) / before.length;
  return d > 6 ? 'steigt deutlich' : d > 2 ? 'steigt' : d < -6 ? 'sinkt deutlich' : d < -2 ? 'sinkt' : 'gleichmäßig';
}
function updateHrUi() {
  const on = hr.connected && hr.bpm > 0;
  els.hrVal.style.display = on ? '' : 'none';
  els.hrVal.textContent = '❤️ ' + (on ? hr.bpm : '–');
  els.hrInfo.textContent = hr.connected ? `Verbunden${hr.device && hr.device.name ? ' mit ' + hr.device.name : ''} · ${hr.bpm || '–'} Schläge/Min${hrRest() ? ' · Ruhe etwa ' + hrRest() : ''}` : (hr.device ? 'Verbindung verloren - versuche es erneut …' : 'Nicht verbunden.');
  els.hrConnectBtn.textContent = hr.connected ? '❤️ Trennen' : '❤️ Pulsgurt verbinden';
}
function onHeartRate(e) {
  const v = e.target.value;
  const flags = v.getUint8(0);
  const bpm = (flags & 1) ? v.getUint16(1, true) : v.getUint8(1);
  if (!bpm || bpm < 30 || bpm > 230) return;
  const now = Date.now();
  // 3.83: Plausibel? Direkt nach dem Anlegen (trockene Elektroden) liefert der Gurt oft Unsinn (142, 187 bei Ruhe um 60) -
  // das löste „wie kurz vor dem Kommen" aus. Die ersten 20 s nur anzeigen; danach Sprünge um mehr als 35 Schläge erst glauben,
  // wenn sie sich dreimal bestätigen.
  if (hr.connectedAt && now - hr.connectedAt < 20000) { hr.bpm = bpm; updateHrUi(); return; }
  const prev = hr.history.length ? hr.history[hr.history.length - 1] : null;
  if (prev && now - prev.t < 5000 && Math.abs(bpm - prev.bpm) > 35) { hr.jumpN = (hr.jumpN || 0) + 1; if (hr.jumpN < 3) return; }
  hr.jumpN = 0;
  // Abstände zwischen den Herzschlägen (für die Herzfrequenzvariabilität)
  if (flags & 0x10) {
    let off = 1 + ((flags & 1) ? 2 : 1) + ((flags & 0x08) ? 2 : 0);
    while (off + 1 < v.byteLength) {
      const ms = v.getUint16(off, true) * 1000 / 1024;
      if (ms > 250 && ms < 2000) hr.rr.push({ t: now, ms });
      off += 2;
    }
    if (hr.rr.length > 3000) hr.rr.splice(0, hr.rr.length - 3000);
  }
  hr.bpm = bpm;
  hr.history.push({ t: now, bpm });
  if (hr.history.length > 1200) hr.history.splice(0, hr.history.length - 1200);
  if (now - hr.lastLog > 15000) { hr.lastLog = now; logEvent('msg', { role: 'system', text: `Puls ${bpm} (${hrTrend()})` }); }
  try { hrCheckPattern(); } catch (e) { quietErr(e); }
  // Automatisches Bremsen bei hohem Puls
  const at = hrEdgeAt();
  if (at && bpm >= at && !inDanger && now - hr.lastAutoEdge > 60000 && arousalEnabled()) {
    hr.lastAutoEdge = now;
    logEvent('msg', { role: 'system', text: `Puls ${bpm} ≥ ${at} - wirkt wie „Kurz davor".` });
    setArousal(Math.max(arousal, 90), 'Puls');
  }
  updateHrUi();
}
async function hrConnectGatt() {
  const server = await hr.device.gatt.connect();
  const svc = await server.getPrimaryService('heart_rate');
  const ch = await svc.getCharacteristic('heart_rate_measurement');
  await ch.startNotifications();
  ch.addEventListener('characteristicvaluechanged', onHeartRate);
  hr.connected = true; hr.retries = 0; hr.connectedAt = Date.now();
  logEvent('msg', { role: 'system', text: 'Pulsgurt verbunden' + (hr.device.name ? ': ' + hr.device.name : '') + '.' });
  updateHrUi();
}
async function connectHeart() {
  if (hr.connected) {
    const d = hr.device; hr.device = null; hr.connected = false;
    try { d.gatt.disconnect(); } catch (e) { quietErr(e); }
    updateHrUi(); return;
  }
  if (!navigator.bluetooth) { els.hrInfo.textContent = 'Dieser Browser kann kein Bluetooth - bitte Chrome unter Android oder am Rechner nehmen.'; return; }
  try {
    const dev = await navigator.bluetooth.requestDevice({ filters: [{ services: ['heart_rate'] }] });
    hr.device = dev;
    dev.addEventListener('gattserverdisconnected', () => {
      hr.connected = false; updateHrUi();
      if (!hr.device) return;
      // Mehrere Versuche mit wachsendem Abstand - vorher gab es nur einen,
      // und die Anzeige blieb danach ewig bei „versuche es erneut".
      const retry = () => {
        if (!hr.device || hr.connected || hr.retries >= 6) { if (!hr.connected && hr.retries >= 6) { els.hrInfo.textContent = 'Pulsgurt nicht erreichbar - bitte neu verbinden.'; } return; }
        hr.retries++;
        setTimeout(() => { if (hr.device && !hr.connected) hrConnectGatt().catch(retry); }, 2000 * hr.retries);
      };
      retry();
    });
    els.hrInfo.textContent = 'Verbinde …';
    await hrConnectGatt();
  } catch (e) {
    els.hrInfo.textContent = /cancel/i.test(e.message) ? 'Abgebrochen.' : 'Verbindung fehlgeschlagen: ' + e.message;
  }
}
// ---------- Pulsverlauf vor „Kurz davor" und „Gekommen" ----------
// Bei jedem Druck wird die Minute davor gespeichert (als Abstand zum Ruhepuls,
// damit Tage mit anderem Grundpuls vergleichbar bleiben). Ab zwei Ereignissen
// entsteht ein Muster; taucht es wieder auf, erfahren es die Figuren.
const HR_STEP = 5000, HR_WINDOW = 60000;
function hrEvents() { try { return JSON.parse(localStorage.getItem('companion_hrEvents') || '[]'); } catch (e) { return []; } }
function hrCurve(endT) {
  const out = [];
  for (let t = endT - HR_WINDOW; t < endT; t += HR_STEP) out.push(hrMean(t, t + HR_STEP));
  return out;
}
function afterOrgasmPause() {
  const a = wellCfg().after;
  if (!a || a === '0') return;
  const start = Date.now() + 5 * 60000;
  let until;
  if (a === 'day') { const t = new Date(Date.now() - 5 * 3600000); t.setDate(t.getDate() + 1); t.setHours(5, 0, 0, 0); until = t.getTime(); }
  else until = start + +a * 60000;
  safeSet('companion_pauseUntil', String(Math.max(until, +(localStorage.getItem('companion_pauseUntil') || 0))));
  // Bis dahin: Nachglühen - die Figuren dürfen noch ausklingen
  well.windDown = true; well.windDownAt = Date.now();
  addMsg('system', '🌿 Schön. Noch fünf Minuten zum Nachglühen, dann macht die App Pause' + (a === 'day' ? ' bis morgen.' : '.'));
}
function hrRecordEvent(type) {
  try { if (type === 'edge' || type === 'came') profOnEvent(type); } catch (e) { quietErr(e); }   // 4.74
  if (type === 'came') { try { onCame(); } catch (e) { quietErr(e); } try { afterOrgasmPause(); } catch (e) { quietErr(e); } }
  try { hrLogEvent(type); } catch (e) { quietErr(e); }
  if (!hr.connected || hr.history.length < 10) return;
  const now = Date.now();
  const curve = hrCurve(now);
  if (curve.filter(v => v != null).length < 6) return;
  const rest = hrRest() || Math.min(...curve.filter(v => v != null));
  const rel = curve.map(v => v == null ? null : Math.round((v - rest) * 10) / 10);
  const evs = hrEvents();
  const hrvCurve = curve.map((_, k) => { const t = now - HR_WINDOW + (k + 1) * HR_STEP; const r = rmssd(t - 20000, t); return r == null ? null : Math.round(r); });
  evs.push({ type, t: now, rel, rest, end: rel[rel.length - 1] ?? rel.filter(v => v != null).pop(), hrv: rmssd(now - 30000, now), hrvCurve });
  if (evs.length > 120) evs.splice(0, evs.length - 120);
  safeSet('companion_hrEvents', JSON.stringify(evs));
  logEvent('msg', { role: 'system', text: `Pulsverlauf gespeichert (${type === 'edge' ? 'kurz davor' : 'gekommen'}): +${Math.round(rel[0] ?? 0)} → +${Math.round(rel[rel.length - 1] ?? 0)} über Ruhe.` });
}
function fill(arr) { let last = null; const f = arr.map(v => (v == null ? last : (last = v))); let first = f.find(v => v != null) ?? 0; return f.map(v => v == null ? first : v); }
function hrPattern(type) {
  const evs = hrEvents().filter(e => e.type === type && Array.isArray(e.rel));
  if (evs.length < 2) return null;
  const n = evs[0].rel.length;
  const avg = [];
  for (let i = 0; i < n; i++) { const v = evs.map(e => e.rel[i]).filter(x => x != null); avg.push(v.length ? v.reduce((a, b) => a + b, 0) / v.length : null); }
  const a = fill(avg);
  return { n: evs.length, curve: a, end: a[a.length - 1], rise: a[a.length - 1] - a[0] };
}
function pearson(x, y) {
  const n = Math.min(x.length, y.length); if (n < 3) return 0;
  const mx = x.reduce((a, b) => a + b, 0) / n, my = y.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
}
let hrLastCheck = 0;
function hrCheckPattern() {
  const now = Date.now();
  if (now - hrLastCheck < 5000) return;
  hrLastCheck = now;
  const rest = hrRest(); if (!rest) return;
  const cur = hrCurve(now);
  if (cur.filter(v => v != null).length < 8) return;
  const rel = fill(cur.map(v => v == null ? null : v - rest));
  const curEnd = rel[rel.length - 1], curRise = curEnd - rel[0];
  let best = null;
  ['came', 'edge'].forEach(type => {
    const p = hrPattern(type); if (!p) return;
    const sim = pearson(rel, p.curve);
    const levelOk = curEnd >= p.end - 4;
    const riseOk = p.rise <= 2 || curRise >= p.rise * 0.6;
    if (sim > 0.6 && levelOk && riseOk && (!best || sim > best.sim)) best = { type, sim, n: p.n };
  });
  if (best) {
    const fresh = !hr.pattern || now - hr.pattern.at > 60000 || hr.pattern.type !== best.type;
    hr.pattern = Object.assign(best, { at: now });
    if (fresh) logEvent('msg', { role: 'system', text: `Puls-Muster erkannt: wie kurz ${best.type === 'came' ? 'vor dem Kommen' : 'vor „Kurz davor"'} (Übereinstimmung ${Math.round(best.sim * 100)} %).` });
  } else if (hr.pattern && now - hr.pattern.at > 30000) hr.pattern = null;
}

// ======================= PULS-LABOR =======================
// Alle 5 Sekunden eine Zeile: Puls, Variabilität, Atmung, was das Gerät tut,
// wer spricht, welche Musik läuft, welches Spiel. Daraus rechnet die
// Auswertung Zusammenhänge aus - auch ohne „Entdecken", aus jeder Sitzung.
let currentSpeaker = null, currentSpeakerAt = 0;
function noteSpeaker(role) { currentSpeaker = role === 'narrator' ? 'Erzähler' : role; currentSpeakerAt = Date.now(); try { updateStage(role); } catch (e) { quietErr(e); } }
const TEX_CODES = { smooth: 1, pulse: 2, tremor: 3, hold: 4, stop: 0, accel: 5, zitterhub: 6, sine: 7, wellenhub: 8 };
const TEX_NAMES = ['steht', 'gleichmäßig', 'Pulse', 'Zittern', 'hält', 'beschleunigend', 'Zitterhub', 'weich', 'Wellenhub'];
// Atemfrequenz aus der Herzfrequenzvariabilität (respiratorische Sinusarrhythmie):
// RR-Abstände glätten, Trend abziehen, Nulldurchgänge zählen.
function breathRate(t0, t1) {
  const v = hr.rr.filter(r => r.t >= t0 && r.t <= t1).map(r => r.ms);
  if (v.length < 30) return null;
  const k = 7, trend = v.map((_, i) => { const a = v.slice(Math.max(0, i - k), i + k + 1); return a.reduce((x, y) => x + y, 0) / a.length; });
  const d = v.map((x, i) => x - trend[i]);
  const sm = d.map((_, i) => (d[i - 1] ?? d[i]) * 0.25 + d[i] * 0.5 + (d[i + 1] ?? d[i]) * 0.25);
  let cross = 0; for (let i = 1; i < sm.length; i++) if ((sm[i - 1] < 0) !== (sm[i] < 0)) cross++;
  const secs = v.reduce((x, y) => x + y, 0) / 1000;
  const br = cross / 2 / (secs / 60);
  return br >= 4 && br <= 40 ? Math.round(br * 10) / 10 : null;
}
const hrLog = { session: null };
function hrLogLoad() { try { return JSON.parse(localStorage.getItem('companion_hrLog') || '{"sessions":[]}'); } catch (e) { return { sessions: [] }; } }
function hrLogSave() {
  if (!hrLog.session || hrLog.session.rows.length < 6) return;
  const all = hrLogLoad();
  const i = all.sessions.findIndex(x => x.id === hrLog.session.id);
  if (i >= 0) all.sessions[i] = hrLog.session; else all.sessions.push(hrLog.session);
  let json = JSON.stringify(all);
  while (json.length > 1200000 && all.sessions.length > 1) { all.sessions.shift(); json = JSON.stringify(all); }
  safeSet('companion_hrLog', json);
}
function hrLogTick() {
  if (!hr.connected || !hr.bpm) return;
  const now = Date.now();
  if (!hrLog.session) hrLog.session = { id: now, start: now, rows: [], speakers: [], styles: [], events: [] };
  const S = hrLog.session;
  const st = device1 && device1.getState ? device1.getState() : null;
  const moving = st && st.texture !== 'stop' && st.bpm > 0;
  const spk = currentSpeaker && now - currentSpeakerAt < 15000 ? currentSpeaker : null;
  let si = -1; if (spk) { si = S.speakers.indexOf(spk); if (si < 0) { S.speakers.push(spk); si = S.speakers.length - 1; } }
  const style = (typeof music !== 'undefined' && music.mood) ? (MUSIC_STYLES[music.style] ? MUSIC_STYLES[music.style].label : '') + ' ' + MUSIC_MOODS[music.mood].label : null;
  let mi = -1; if (style) { mi = S.styles.indexOf(style); if (mi < 0) { S.styles.push(style); mi = S.styles.length - 1; } }
  const rm = rmssd(now - 30000, now);
  const br = breathRate(now - 60000, now);
  S.rows.push([Math.round((now - S.start) / 1000), hr.bpm, rm == null ? -1 : Math.round(rm), moving ? Math.round(st.bpm) : 0,
    moving ? Math.round((st.high ?? 0) - (st.low ?? 0)) : 0, moving ? (TEX_CODES[st.texture] ?? 1) : 0, si, mi,
    br == null ? -1 : br, inDanger ? 1 : 0]);
  if (S.rows.length > 2880) S.rows.splice(0, S.rows.length - 2880);
  if (S.rows.length % 12 === 0) hrLogSave();
  livePredict();
}
setInterval(() => { try { hrLogTick(); } catch (e) { quietErr(e); } }, 5000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { try { hrLogSave(); } catch (e) { quietErr(e); } } });
function hrLogEvent(type) { if (hrLog.session && hr.connected) { hrLog.session.events.push({ t: Math.round((Date.now() - hrLog.session.start) / 1000), type }); hrLogSave(); } }

// ---------- Analyse ----------
function pct(arr, q) { const v = arr.slice().sort((a, b) => a - b); return v.length ? v[Math.min(v.length - 1, Math.floor(v.length * q))] : null; }
function mean(a) { return a.length ? a.reduce((x, y) => x + y, 0) / a.length : null; }
function sd(a) { const m = mean(a); return a.length > 1 ? Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)) : 0; }
function pearsonR(x, y) {
  const n = x.length; if (n < 10) return null;
  const mx = mean(x), my = mean(y);
  let a = 0, b = 0, c = 0; for (let i = 0; i < n; i++) { a += (x[i] - mx) * (y[i] - my); b += (x[i] - mx) ** 2; c += (y[i] - my) ** 2; }
  return b && c ? a / Math.sqrt(b * c) : null;
}
function labAnalyze() {
  const sessions = hrLogLoad().sessions.filter(S => S.rows && S.rows.length >= 12);
  if (hrLog.session && hrLog.session.rows.length >= 12 && !sessions.some(S => S.id === hrLog.session.id)) sessions.push(hrLog.session);
  if (!sessions.length) return null;
  const R = { sessions: sessions.length, minutes: 0, rows: 0 };
  const pts = [];   // { s, i, t, rel, hr, rm, bpm, len, tex, spk, style, br, danger, slope }
  sessions.forEach((S, si) => {
    const hrs = S.rows.map(r => r[1]);
    const rest = pct(hrs, 0.1);
    R.minutes += (S.rows[S.rows.length - 1][0] - S.rows[0][0]) / 60;
    S.rows.forEach((r, i) => {
      const prev = S.rows[Math.max(0, i - 6)];
      pts.push({ s: si, i, t: r[0], hr: r[1], rel: r[1] - rest, rest, rm: r[2] >= 0 ? r[2] : null, bpm: r[3], len: r[4], tex: r[5],
        spk: r[6] >= 0 ? S.speakers[r[6]] : null, style: r[7] >= 0 ? S.styles[r[7]] : null, br: r[8] >= 0 ? r[8] : null, danger: r[9], slope: r[1] - prev[1] });
    });
  });
  R.rows = pts.length;
  const bySession = sessions.map((S, si) => pts.filter(p => p.s === si));
  // 1) Reaktionszeit: Wie viele Sekunden folgt der Puls dem Tempo?
  let best = { lag: 3, r: null };
  for (let lag = 0; lag <= 12; lag++) {
    const x = [], y = [];
    bySession.forEach(list => { for (let i = 0; i + lag < list.length; i++) { x.push(list[i].bpm); y.push(list[i + lag].rel); } });
    const r = pearsonR(x, y);
    if (r != null && (best.r == null || r > best.r)) best = { lag, r };
  }
  R.lagSec = best.lag * 5; R.lagR = best.r;
  const shifted = []; bySession.forEach(list => list.forEach((p, i) => { const q = list[i + best.lag]; if (q) shifted.push({ ...p, relLag: q.rel }); }));
  const groupMean = (keyFn, list) => { const g = {}; list.forEach(p => { const k = keyFn(p); if (k == null) return; (g[k] = g[k] || []).push(p.relLag ?? p.rel); }); return Object.entries(g).map(([k, v]) => ({ k, n: v.length, m: mean(v) })).filter(x => x.n >= 6); };
  // 2) Tempo, Hub, Art
  const bpmBucket = p => p.bpm === 0 ? '0 steht' : p.bpm <= 40 ? '1-40' : p.bpm <= 80 ? '41-80' : p.bpm <= 120 ? '81-120' : p.bpm <= 160 ? '121-160' : '161+';
  R.tempo = groupMean(bpmBucket, shifted).sort((a, b) => parseInt(a.k) - parseInt(b.k));
  const lenBucket = p => p.bpm === 0 ? null : p.len < 250 ? 'kurz (<25 %)' : p.len < 500 ? 'mittel (25-50 %)' : p.len < 750 ? 'lang (50-75 %)' : 'voll (>75 %)';
  R.stroke = groupMean(lenBucket, shifted);
  R.texture = groupMean(p => p.bpm === 0 ? null : TEX_NAMES[p.tex], shifted);
  // 3) Wer spricht, welche Musik
  R.speakers = groupMean(p => p.spk, shifted).sort((a, b) => b.m - a.m);
  R.styles = groupMean(p => p.style, shifted).sort((a, b) => b.m - a.m);
  // 4) Variabilität und Atmung: ruhig gegen erregt
  const calm = pts.filter(p => p.rel < 6), hot = pts.filter(p => p.rel >= 18);
  R.rmCalm = mean(calm.map(p => p.rm).filter(v => v != null)); R.rmHot = mean(hot.map(p => p.rm).filter(v => v != null));
  R.brCalm = mean(calm.map(p => p.br).filter(v => v != null)); R.brHot = mean(hot.map(p => p.br).filter(v => v != null));
  // 5) Kanten, Höhepunkte, Erholung
  const evs = []; sessions.forEach((S, si) => (S.events || []).forEach(e => evs.push({ ...e, s: si })));
  R.edges = evs.filter(e => e.type === 'edge').length; R.comes = evs.filter(e => e.type === 'came').length;
  const firstEdge = sessions.map((S, si) => { const e = (S.events || []).find(x => x.type === 'edge'); return e ? (e.t - S.rows[0][0]) / 60 : null; }).filter(v => v != null);
  R.timeToEdge = mean(firstEdge);
  const toCome = sessions.map(S => { const e = (S.events || []).find(x => x.type === 'came'); return e ? (e.t - S.rows[0][0]) / 60 : null; }).filter(v => v != null);
  R.timeToCome = mean(toCome);
  const recov = [], edgeRecov = [], peakAtCome = [];
  evs.forEach(e => {
    const list = bySession[e.s]; const at = list.find(p => p.t >= e.t) || list[list.length - 1];
    const after = (sec) => { const q = list.find(p => p.t >= e.t + sec); return q ? at.hr - q.hr : null; };
    if (e.type === 'came') { const a = after(60), b = after(120); if (a != null) recov.push([a, b]); peakAtCome.push(Math.max(...list.filter(p => p.t >= e.t - 60 && p.t <= e.t + 10).map(p => p.hr))); }
    if (e.type === 'edge') { const a = after(30); if (a != null) edgeRecov.push(a); }
  });
  R.hrr60 = mean(recov.map(x => x[0])); R.hrr120 = mean(recov.map(x => x[1]).filter(v => v != null));
  R.edgeRecov = mean(edgeRecov); R.peakAtCome = mean(peakAtCome);
  // 6) Vorhersage: Zeilen, auf die innerhalb von 60 s ein Ereignis folgt
  const lab = pts.map(p => { const S = sessions[p.s]; return (S.events || []).some(e => e.t > p.t && e.t - p.t <= 60) ? 1 : 0; });
  const relSd = sd(pts.map(p => p.rel)) || 1, slSd = sd(pts.map(p => p.slope)) || 1;
  const rmVals = pts.map(p => p.rm).filter(v => v != null), rmM = mean(rmVals) || 0, rmSd = sd(rmVals) || 1;
  const score = p => p.rel / relSd + p.slope / slSd - (p.rm == null ? 0 : (p.rm - rmM) / rmSd) * 0.5;
  const scores = pts.map(score);
  const pos = lab.reduce((a, b) => a + b, 0);
  if (pos >= 6 && R.edges + R.comes >= 3) {
    let bestF = { f1: 0 };
    const cands = [...new Set(scores.map(x => Math.round(x * 10) / 10))].sort((a, b) => a - b);
    cands.forEach(th => {
      let tp = 0, fp = 0, fn = 0;
      scores.forEach((sc, i) => { if (sc >= th) { if (lab[i]) tp++; else fp++; } else if (lab[i]) fn++; });
      const prec = tp / Math.max(1, tp + fp), rec = tp / Math.max(1, tp + fn), f1 = prec + rec ? 2 * prec * rec / (prec + rec) : 0;
      if (f1 > bestF.f1) bestF = { th, f1, prec, rec };
    });
    // Vorwarnzeit: wie früh die Schwelle vor dem Ereignis überschritten wurde
    const leads = [];
    evs.forEach(e => { const list = bySession[e.s]; const before = list.filter(p => p.t <= e.t && p.t > e.t - 120); const first = before.find(p => score(p) >= bestF.th); if (first) leads.push(e.t - first.t); });
    R.predict = { ...bestF, lead: mean(leads), relSd, slSd, rmM, rmSd };
    safeSet('companion_hrPredict', JSON.stringify(R.predict));
  }
  // 7) Tageszeit
  const hours = {}; sessions.forEach((S, si) => { const h = new Date(S.start).getHours(); const k = h < 6 ? 'Nacht' : h < 12 ? 'Morgen' : h < 18 ? 'Tag' : 'Abend'; const l = bySession[si]; (hours[k] = hours[k] || []).push(Math.max(...l.map(p => p.rel))); });
  R.dayparts = Object.entries(hours).map(([k, v]) => ({ k, n: v.length, m: mean(v) }));
  // 8) Sitzungsliste
  R.list = sessions.slice(-12).reverse().map(S => {
    const hrs = S.rows.map(r => r[1]);
    return { date: new Date(S.start).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }),
      min: Math.round((S.rows[S.rows.length - 1][0] - S.rows[0][0]) / 60), rest: pct(hrs, 0.1), max: hrs.length ? Math.max(...hrs) : null,
      edges: (S.events || []).filter(e => e.type === 'edge').length, came: (S.events || []).some(e => e.type === 'came') };
  });
  return R;
}
// Live-Vorhersage aus dem gelernten Modell
let predictNote = null, predictAt = 0;
function livePredict() {
  let P = null; try { P = JSON.parse(localStorage.getItem('companion_hrPredict') || 'null'); } catch (e) { quietErr(e); }
  if (!P || !(P.prec >= 0.35) || !hrLog.session) return;
  const rows = hrLog.session.rows; if (rows.length < 8) return;
  const rest = pct(rows.map(r => r[1]), 0.1);
  const r = rows[rows.length - 1], prev = rows[Math.max(0, rows.length - 7)];
  const sc = (r[1] - rest) / P.relSd + (r[1] - prev[1]) / P.slSd - (r[2] >= 0 ? (r[2] - P.rmM) / P.rmSd * 0.5 : 0);
  const now = Date.now();
  if (sc >= P.th && !inDanger && now - predictAt > 60000) {
    predictAt = now;
    predictNote = { t: now, lead: P.lead, prec: P.prec };
    logEvent('msg', { role: 'system', text: `Vorhersage: wahrscheinlich gleich „kurz davor" (Trefferquote ${Math.round(P.prec * 100)} %${P.lead ? ', meist ' + Math.round(P.lead) + ' s Vorlauf' : ''}).` });
  }
  if (predictNote && now - predictNote.t > 45000) predictNote = null;
}
function predictBlock() {
  if (!predictNote) return '';
  return `\n\nVORHERSAGE AUS SEINEN MESSWERTEN: Nach allem, was die App über Tils Körper gelernt hat, ist er sehr wahrscheinlich in etwa ${predictNote.lead ? Math.round(predictNote.lead) : 30} Sekunden an der Kante (bisherige Trefferquote ${Math.round(predictNote.prec * 100)} %). Ihr wisst es, bevor er es sagt - spielt damit: nehmt im richtigen Moment zurück, oder treibt ihn bewusst darüber, wenn es erlaubt ist. Ihr dürft ihm sagen, dass ihr es kommen spürt.`;
}

function heartBlock() {
  if (!hr.connected || !hr.bpm || !hrFiguresEnabled()) return '';
  const rest = hrRest();
  const pat = hr.pattern && Date.now() - hr.pattern.at < 30000 ? hr.pattern : null;
  const patText = pat ? `\n\nPULS-MUSTER ERKANNT: Sein Puls verläuft gerade genau so wie sonst ${pat.type === 'came' ? 'kurz bevor er kommt' : 'kurz bevor er „kurz davor" meldet'} (Übereinstimmung ${Math.round(pat.sim * 100)} %). Ihr wisst also, dass er gleich so weit ist - spielt bewusst damit: ${releaseAllowed() ? 'ihr dürft ihn jetzt kommen lassen, kündigt es an und treibt ihn darüber' : 'haltet ihn genau an der Kante, nehmt zurück, bevor es zu spät ist, und lasst ihn spüren, dass ihr es merkt'}.` : '';
  return predictBlock() + patText + `\n\nTILS PULS (live vom Pulsgurt): ${hr.bpm} Schläge pro Minute${rest ? `, Ruhepuls etwa ${rest}` : ''}, ${hrTrend()}. Ihr spürt seinen Herzschlag - geht ab und zu darauf ein („dein Herz rast…", „ich spüre, wie es pocht…"). Manchmal bewegt ihr die Hülse genau im Takt seines Herzens: dann steht im Marker als Tempo ${hr.bpm} mit der Art pulse, etwa <<300-700@${hr.bpm} pulse>>, und der Erzähler beschreibt es.`;
}

// ---------- Nähe-Regler und Hinhalten ----------
// Ich melde live, wie nah ich dran bin. Die Figur richtet die nächste Antwort
// danach, und beim Hinhalten bremst die App das Gerät selbst - sofort und
// unabhängig vom Modell, das sich nicht immer an solche Regeln hält.
const AROUSAL_DANGER = 85;   // ab hier "kurz davor"
const AROUSAL_SAFE = 70;     // darunter ist die Kante überstanden
const EDGE_CAP_BPM = 18;
// Das Bremsen hält höchstens so lange - danach gilt die Kante als überstanden.
// Vorher blieb es gebremst, bis der Regler unter 70 ging; in der dunklen
// Ansicht ist der Regler aber nicht zu sehen, und das Gerät lief minutenlang
// mit 18 Hüben pro Minute, egal was Figur oder Steuerfläche wollten.
const EDGE_HOLD_MS = 25000;
let edgeReleaseTimer = null;
let releaseForced = false;
let arousal = 0;
let arousalPeak = 0;
let arousalHistory = [];     // { t, v }
let edgeCount = 0;           // wie oft ich an die Kante kam
let inDanger = false;
function edgingEnabled() { return arousalEnabled() && (localStorage.getItem('companion_edging') === 'true' || herCallEnabled()); }
// ---------- 👑 Sie entscheidet ----------
// Die führende Figur legt zu Beginn heimlich fest, wie oft sie mich an die
// Kante bringt und ob ich danach kommen darf. Das Modell erfährt die
// Entscheidung nicht - so kann es sie auch nicht verraten. Die App löst sie
// erst auf, wenn es so weit ist.
// var statt const: wird beim Start schon abgefragt (edgeGoal), bevor diese Zeile läuft
var herCall = { on: false, goal: 3, verdict: 'allow', begs: 0, revealed: false, figId: null, name: '', deniedAt: 0, mercy: false, cameWithout: false, logged: false };
const HERCALL_LOCK_MS = 15 * 60000;
// Standard: Sie spielt mit dem Nein, aber am Ende darf ich. Ein echtes Nein nur,
// wenn ich es ausdrücklich zulasse.
function herCallDenied() { return !!herCall && herCall.on && herCall.verdict === 'deny' && herCall.revealed && Date.now() - herCall.deniedAt < HERCALL_LOCK_MS; }
function herCallLog() { try { return JSON.parse(localStorage.getItem('companion_herCallLog') || '[]'); } catch (e) { return []; } }
function herCallEnsure() {
  if (!herCallEnabled() || herCall.on) return;
  let lead = null;
  try { lead = aiCharacters().filter(c => !c.isNarrator && !c.isUser)[0]; } catch (e) { quietErr(e); }
  if (!lead) return;
  const txt = Object.entries(lead).filter(([k, v]) => typeof v === 'string' && !/image|voice|key|url|lookTag/i.test(k)).map(([, v]) => v).join(' ').slice(0, 6000);
  const strict = /dominan|streng|herrisch|sadist|kontroll|gemein|kalt|domina|fies|grausam|besitzergreif|herrin|befiehlt|launisch|zicki/i.test(txt);
  const soft = /zärtlich|sanft|liebevoll|fürsorg|schüchtern|romant|warmherzig|großzügig/i.test(txt);
  let pAllow = strict ? 0.45 : soft ? 0.8 : 0.65;
  const prev = herCallLog().filter(x => x.fig === lead.figureId).pop();
  if (prev && prev.verdict === 'deny') pAllow += 0.15;   // nach einem Nein ist sie eher gnädig
  if (prev && prev.came) pAllow -= 0.1;                  // ohne Erlaubnis gekommen - sie merkt es sich
  const goal = Math.min(5, 2 + Math.floor(Math.random() * 3) + (strict ? 1 : 0));
  Object.assign(herCall, { delayed: 0, tease: Math.random() < (strict ? 0.5 : 0.3), on: true, goal, verdict: Math.random() < pAllow ? 'allow' : 'deny', begs: 0, revealed: false, figId: lead.figureId || null, name: lead.name, deniedAt: 0, mercy: false, cameWithout: false, logged: false });
  logEvent('msg', { role: 'system', text: `👑 ${lead.name} hat entschieden - geheim.` });
  try { updateArousalUI(); } catch (e) { quietErr(e); }
}
function herCallRecord(extra) {
  if (!herCall.on) return;
  if (herCall.logged) {
    // Schon notiert (z. B. verweigert) - ein späteres „ohne Erlaubnis gekommen" nachtragen
    if (extra && extra.came) { const list = herCallLog(); const last = list[list.length - 1]; if (last && last.fig === herCall.figId) { last.came = true; safeSet('companion_herCallLog', JSON.stringify(list)); } }
    return;
  }
  herCall.logged = true;
  const list = herCallLog();
  list.push(Object.assign({ t: Date.now(), fig: herCall.figId, name: herCall.name, verdict: herCall.verdict, edges: edgeCount, begs: herCall.begs, mercy: herCall.mercy, came: herCall.cameWithout }, extra || {}));
  safeSet('companion_herCallLog', JSON.stringify(list.slice(-200)));
}
// Der Moment der Wahrheit: nach dem letzten Mal an der Kante
function herCallReveal() {
  if (herCall.revealed) return;
  if (herCall.verdict === 'allow' && herCall.delayed && edgeCount <= herCall.goal) return;
  herCall.revealed = true;
  if (herCall.verdict === 'deny' && herCall.begs) {
    if (Math.random() < 0.08 * Math.min(3, herCall.begs)) { herCall.verdict = 'allow'; herCall.mercy = true; }
  }
  if ((herCall.verdict === 'deny' && !herCallHardNo()) || (herCall.verdict === 'allow' && herCall.tease && !herCall.delayed)) {
    // Aufschub: „Noch nicht." - ein bis drei Kanten mehr, dann darf ich.
    const more = 1 + Math.floor(Math.random() * 3);
    herCall.verdict = 'allow'; herCall.delayed = more; herCall.revealed = false; herCall.goal = edgeCount + more - 1;
    logEvent('msg', { role: 'system', text: `👑 ${herCall.name}: „Noch nicht." - ${more} Mal mehr.` });
    updateArousalUI();
    try { askActive(`(Til ist zum ${edgeCount}. Mal kurz davor und hofft, dass er jetzt darf. ${herCall.name} sagt NEIN - noch nicht. Sie lässt ihn zappeln, kostet aus, wie sehr er es will, und deutet an, dass er es sich erst noch verdienen muss. Wie lange noch, verrät sie nicht.)`, { silent: true, speak: true }); } catch (e) { quietErr(e); }
    return;
  }
  if (herCall.verdict === 'deny') {
    herCall.deniedAt = Date.now();
    clearTimeout(edgeReleaseTimer);
    inDanger = false;
    [device1, device2].forEach(d => { try { d.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); } });
    logEvent('msg', { role: 'system', text: `👑 ${herCall.name}: verweigert. Gerät steht ${HERCALL_LOCK_MS / 60000} Minuten still.` });
    herCallRecord();
  } else {
    logEvent('msg', { role: 'system', text: `👑 ${herCall.name}: erlaubt${herCall.mercy ? ' - sie hat sich durch dein Betteln umstimmen lassen' : ''}.` });
  }
  updateArousalUI();
  // Sie sagt es sofort - nicht erst bei meiner nächsten Zeile
  try {
    askActive(herCall.verdict === 'deny'
      ? `(Til ist zum ${edgeCount}. Mal kurz davor. ${herCall.name} verkündet jetzt ihre Entscheidung: Er darf heute NICHT kommen.)`
      : `(Til ist zum ${edgeCount}. Mal kurz davor. ${herCall.name} verkündet jetzt ihre Entscheidung: Er darf kommen - jetzt.)`, { silent: true, speak: true });
  } catch (e) { quietErr(e); }
}
function herCallBlock() {
  herCallEnsure();
  if (!herCallActive()) return '';
  const begs = herCall.begs ? ` Er hat schon ${herCall.begs}× gebettelt.` : '';
  if (!herCall.revealed) {
    return `

👑 ${herCall.name.toUpperCase()} ENTSCHEIDET (geheim):${herCall.delayed ? ' Sie hat ihm schon einmal „noch nicht" gesagt - er hofft bei jeder Kante, dass es jetzt so weit ist.' : ''} ${herCall.name} hat vorab entschieden, wie oft sie Til an die Kante bringt und ob er heute überhaupt kommen darf. Er weiß es nicht - und es endet, wenn SIE es sagt, nicht er. Verrate die Entscheidung nicht (du kennst sie selbst nicht genau; die App löst sie auf, wenn es so weit ist). Spiel mit der Ungewissheit: deute an, lass ihn rätseln, frag, ob er glaubt, dass er sich das verdient hat, lass ihn betteln - und genieße, dass er bettelt. Bisher ${edgeCount}× an der Kante.${begs}${aiCharacters().filter(c => !c.isNarrator).length > 1 ? ' Die anderen Figuren wissen, dass sie entscheidet, und dürfen spekulieren oder Partei ergreifen.' : ''}`;
  }
  if (herCall.verdict === 'deny') {
    return `

👑 VERWEIGERT: ${herCall.name} hat entschieden - heute NICHT. Das Gerät steht still und bleibt aus, daran ändert kein Betteln etwas. Sie sagt es ihm ganz in ihrer Art (genüsslich, zärtlich-gemein oder streng), würdigt vielleicht, wie weit er durchgehalten hat, und lässt ihn so liegen. Keine Bewegung mehr, kein Weiterreizen, keine neue Steigerung. Danach höchstens noch reden, necken, ein Versprechen für nächstes Mal.`;
  }
  return `

👑 ERLAUBT: ${herCall.name} hat entschieden - er darf kommen${herCall.mercy ? ', weil er so schön gebettelt hat (das war knapp, und sie lässt es ihn wissen)' : ''}. Sie gibt ihm die Erlaubnis ausdrücklich und bringt ihn darüber.`;
}

// Nach der eingestellten Zahl Kanten ist das nächste Mal das erlaubte.
function releaseAllowed() {
  if (dlRunning() && game.phase !== 'over') { const S = dlState(); return S.phase === 'final' || S.phase === 'due'; }
  if (typeof game !== 'undefined' && game.running && (game.type === 'challenge' || game.type === 'duel' || game.type === 'tournament') && game.phase === 'play') return false;
  if (herCallActive()) return herCall.revealed && herCall.verdict === 'allow';
  return releaseForced || edgeCount > edgeGoal();
}
function endEdge(reason) {
  if (!inDanger) return;
  inDanger = false;
  clearTimeout(edgeReleaseTimer);
  if (arousal >= AROUSAL_SAFE) { arousal = AROUSAL_SAFE - 5; }
  logEvent('msg', { role: 'system', text: 'Kante überstanden (' + reason + ') - Bremse gelöst.' });
  updateArousalUI();
  [device1, device2].forEach(d => { try { d.reapply(); } catch (e) { quietErr(e); } });
}
function edgeCapActive() { if (typeof owState !== 'undefined' && owState.on) return false; return edgingEnabled() && inDanger && !releaseAllowed(); }   // 5.23: „Ohne Worte" steuert selbst - kein Hinhalten
// Wird in applyState jedes Geräts angewendet - also auch auf Folgen und Marker.
// Nach dem Kommen: Das Gerät hält still. Vorher lief es einfach weiter, und
// eine Figur plante direkt danach sogar schnelles Pulsieren.
let cameAt = 0;
const AFTER_COME_MS = 150000;
function afterComeActive() { return cameAt && Date.now() - cameAt < AFTER_COME_MS; }
function onCame() {
  try { dlFinish(); } catch (e) { quietErr(e); }
  cameAt = Date.now();
  try { if (typeof game !== 'undefined' && game.running && game.type === 'discover' && game.disc && !game.disc.saved && game.disc.results && game.disc.results.length) discFinish(); } catch (e) { quietErr(e); }
  try { bodyLearnRecord('came'); } catch (e) { quietErr(e); }
  try {
    if (herCallActive() && !releaseAllowed()) { herCall.cameWithout = true; herCallRecord({ came: true }); }
    else if (herCallActive() && herCall.verdict === 'allow') herCallRecord();
  } catch (e) { quietErr(e); }
  try { if (typeof endEdge === 'function') endEdge('gekommen'); } catch (e) { quietErr(e); }
  arousal = 0; inDanger = false;
  [device1, device2].forEach(d => { try { d.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); } });
  logEvent('msg', { role: 'system', text: `Gekommen - Gerät hält ${Math.round(AFTER_COME_MS / 60000 * 10) / 10} Minuten still.` });
  try { updateArousalUI(); } catch (e) { quietErr(e); }
}
function edgeCapRequest(req) {
  if (req && afterComeActive() && req.texture !== 'stop') return { texture: 'stop' };
  if (req && herCallDenied() && req.texture !== 'stop') return { texture: 'stop' };
  if (!edgeCapActive() || !req) return req;
  const tex = req.texture || 'smooth';
  if (tex === 'stop' || tex === 'hold') return req;
  const mid = ((req.low ?? 350) + (req.high ?? 650)) / 2;
  return Object.assign({}, req, {
    texture: 'smooth',
    bpm: Math.min(req.bpm || 0, EDGE_CAP_BPM) || EDGE_CAP_BPM,
    low: Math.max(0, mid - 120), high: Math.min(999, mid + 120),
  });
}
function applyEdgeCapNow() {
  [device1, device2].forEach(d => { try { d.setMotion(d.getState()); } catch (e) { quietErr(e); } });
}
function arousalTrend() {
  const now = Date.now();
  const past = arousalHistory.filter(e => now - e.t >= 20000).pop();
  if (!past) return 'gerade erst gemeldet';
  const d = arousal - past.v;
  return d > 5 ? 'steigend' : d < -5 ? 'fallend' : 'gleichbleibend';
}
function setArousal(v, source, quiet) {
  v = Math.max(0, Math.min(100, Math.round(v)));
  arousal = v;
  arousalPeak = Math.max(arousalPeak, v);
  if (!quiet) {
    arousalHistory.push({ t: Date.now(), v });
    if (arousalHistory.length > 300) arousalHistory.shift();
    logEvent('msg', { role: 'system', text: `Nähe ${v}/100 (${source})` });
  }
  if (!inDanger && v >= AROUSAL_DANGER && afterComeActive()) { arousal = 0; updateArousalUI(); return; }
  if (!inDanger && v >= AROUSAL_DANGER && herCallDenied()) { arousal = Math.min(arousal, AROUSAL_DANGER - 1); updateArousalUI(); return; }
  if (!inDanger && v >= AROUSAL_DANGER) {
    inDanger = true;
    edgeCount += 1;
    // Nur echte Meldungen lernen - sonst lernte die Schwelle von sich selbst und sänke immer weiter.
    if (source !== 'Körper') { try { bodyLearnRecord('edge'); } catch (e) { quietErr(e); } }
    try { herCallEnsure(); if (herCallActive() && !herCall.revealed && edgeCount > herCall.goal) herCallReveal(); } catch (e) { quietErr(e); }
    if (herCallDenied()) { updateArousalUI(); return; }
    if (source !== 'Puls') { try { hrRecordEvent('edge'); } catch (e) { quietErr(e); } }
    logEvent('msg', { role: 'system', text: releaseAllowed()
      ? `Kurz davor (${edgeCount}. Mal) - jetzt erlaubt.`
      : `Kurz davor (${edgeCount}. Mal)${edgingEnabled() ? ' - Gerät gebremst.' : ''}` });
    if (edgeCapActive()) {
      applyEdgeCapNow();
      clearTimeout(edgeReleaseTimer);
      edgeReleaseTimer = setTimeout(() => endEdge('nach ' + Math.round(EDGE_HOLD_MS / 1000) + ' s automatisch'), EDGE_HOLD_MS);
    }
  } else if (inDanger && v < AROUSAL_SAFE) {
    endEdge('Regler');
  }
  updateArousalUI();
}
function updateArousalUI() {
  if (!els.arousalRow) return;
  // Die Zeile bleibt immer sichtbar - Stopp sitzt darin. Nur die beiden
  // Meldeknöpfe verschwinden, wenn sie ausgeschaltet sind.
  els.arousalRow.style.display = 'flex';
  [els.edgeBtn, els.comeBtn, els.arousalVal].forEach(b => { b.style.display = arousalEnabled() ? '' : 'none'; });
  if (document.activeElement !== els.arousalSlider) els.arousalSlider.value = String(arousal);
  // Statt der Zahl nur noch der Stand des Hinhaltens (Kanten / Ziel)
  els.arousalVal.textContent = herCallActive()
    ? (herCall.revealed ? (herCall.verdict === 'allow' ? '👑 ✓' : '👑 ✕') : `👑 ${edgeCount}/?`)
    : edgingEnabled()
    ? `${Math.min(edgeCount, edgeGoal())}/${edgeGoal()}${releaseAllowed() ? ' ✓' : ''}`
    : '';
  els.edgeBtn.classList.toggle('btn-primary', inDanger);
}
function resetArousal() {
  clearTimeout(edgeReleaseTimer);
  releaseForced = false;
  arousal = 0; arousalPeak = 0; arousalHistory = []; edgeCount = 0; inDanger = false;
  // Neues Gespräch, neue Entscheidung. Eine verweigerte Sitzung wird vorher noch notiert.
  herCall.on = false;
  cameAt = 0;
  updateArousalUI();
}
// Aus meinen Worten: "kurz davor" usw. setzen den Regler hoch.
function arousalFromText(text) {
  if (!arousalEnabled()) return;
  const t = String(text || '').toLowerCase();
  // Ausdrücklich darum gebeten: dann ist das Hinhalten vorbei.
  if (herCallActive() && !herCall.revealed && /lass mich (bitte )?(jetzt )?kommen|ich will (jetzt )?kommen|darf ich (bitte )?(jetzt )?kommen|bitte.{0,25}kommen|kommen.{0,15}bitte|ich (flehe|bettle)|bring mich zum (kommen|höhepunkt)|mach mich fertig/.test(t)) {
    herCall.begs++;
    logEvent('msg', { role: 'system', text: `👑 Gebettelt (${herCall.begs}×) - ${herCall.name} entscheidet.` });
  } else if (herCallActive()) {
    // Sie entscheidet - Betteln erzwingt hier nichts.
  } else if (/lass mich (jetzt )?kommen|ich will (jetzt )?kommen|darf ich (jetzt )?kommen|bring mich zum (kommen|höhepunkt)|mach mich fertig|let me come|can i come|make me come|finish me/.test(t)) {
    if (!releaseForced) logEvent('msg', { role: 'system', text: 'Kommen erlaubt (ausdrücklich gewünscht).' });
    releaseForced = true;
    endEdge('Wunsch zu kommen');
    updateArousalUI();
  }
  const nah = arousalSaid(t);
  if (nah === 'jetzt') setArousal(100, 'gesagt');
  else if (nah === 'bald') setArousal(Math.max(arousal, 90), 'gesagt');
}
// 5.40: „Ich komme mit", „ich komme aus Berlin", „komm gleich her" oder „gleich kommt Lena" zählten bisher als Kante - das Gerät bremste.
function arousalSaid(text) {
  const t = String(text || '').toLowerCase();
  const WEG = '(?!\\s+(?:[a-zäöüß]+\\s+){0,2}?(?:aus|mit|zu|zum|zur|von|vom|nach|ins|rein|rüber|näher|nicht|nie|wieder|zurück|später|morgen|heute|her|hin|rauf|hoch|runter|klar|vorbei|dazu|darauf|drauf|nach hause|gerade von)(?![a-zäöüß]))';
  const ich = new RegExp("(?<![a-zäöüß])ich komme?(?![a-zäöüß])" + WEG), gleich = new RegExp("(?<![a-zäöüß])(?:ich (?:\\S+ ){0,2}gleich komme?|(?<!wenn |falls )gleich komme? ich|ich komme? (?:\\S+ )?gleich|(?:dass|wenn) ich (?:\\S+ )?gleich komme)(?![a-zäöüß])" + WEG);
  if ((ich.test(t) && !/gleich|fast|kurz/.test(t)) || (/\bi'?m coming\b(?! (?:over|with|from|to|back|home))/.test(t) && !/almost|close|soon/.test(t))) return 'jetzt';
  if (/kurz davor(?! war)|fast so ?weit|bin fast (?:da|so ?weit|dran)|nicht mehr lange|\b(i'?m )(so )?close\b|almost there|about to come|gonna come/.test(t) || gleich.test(t)) return 'bald';
  return '';
}
// Wünsche an die Umgebung aus dem, was Til sagt: Musik/Kulisse lauter, leiser,
// aus, an. Die App setzt es sofort um, die Figuren nehmen es beiläufig auf.
let envNote = '';
function applyEnvironmentWishes(text) {
  const t = String(text || '').toLowerCase();
  const notes = [];
  const adjust = (key, label, factor) => {
    const cur = parseInt(localStorage.getItem(key) || '20', 10);
    const next = Math.max(5, Math.min(key === 'companion_musicVol' ? 50 : 80, Math.round(cur * factor)));
    safeSet(key, String(next));
    notes.push(`${label} ${factor < 1 ? 'leiser' : 'lauter'} gestellt`);
    return next;
  };
  if (/musik\b.{0,25}\b(leiser|ruhiger|runter)/.test(t) || /\b(leiser|runter)\b.{0,15}\bmusik/.test(t)) {
    const v = adjust('companion_musicVol', 'Musik', 0.55); if (els.musicVol) els.musicVol.value = v;
  } else if (/musik\b.{0,25}\b(lauter|aufdrehen|hoch)/.test(t) || /\b(lauter|aufdrehen)\b.{0,15}\bmusik/.test(t)) {
    const v = adjust('companion_musicVol', 'Musik', 1.6); if (els.musicVol) els.musicVol.value = v;
  } else if (/musik\b.{0,15}\b(aus|stopp|weg)\b/.test(t)) {
    safeSet('companion_music', 'false'); if (els.liveMusic) els.liveMusic.checked = false; setMusic(null); notes.push('Musik ausgeschaltet');
  } else if (/musik\b.{0,15}\b(an|ein)\b|mach (mal )?musik/.test(t)) {
    safeSet('companion_music', 'true'); if (els.liveMusic) els.liveMusic.checked = true; music.suspended = false; notes.push('Musik eingeschaltet');
  }
  if (/(regen|geräusch\w*|kulisse|hintergrund)\b.{0,20}\b(leiser|ruhiger)/.test(t)) {
    const v = adjust('companion_ambVol', 'Geräuschkulisse', 0.55); if (els.ambVol) els.ambVol.value = v;
  } else if (/(regen|geräusch\w*|kulisse|hintergrund)\b.{0,20}\b(lauter)/.test(t)) {
    const v = adjust('companion_ambVol', 'Geräuschkulisse', 1.6); if (els.ambVol) els.ambVol.value = v;
  }
  if (notes.length) {
    duckNow();
    const a = music.players[music.players.length - 1];
    if (a) { try { a.volume = musicTargetVolume(); } catch (e) { quietErr(e); } }
    logEvent('msg', { role: 'system', text: 'Umgebung: ' + notes.join(', ') + '.' });
  }
  envNote = notes.length ? notes.join(', ') : '';
}
function crowdBlock() {
  const n = aiCharacters().filter(c => !c.isNarrator).length;
  if (n <= 3) return '';
  return `\n\nGROSSE BESETZUNG (${n} Figuren): Lass pro Antwort nur zwei bis drei Figuren sprechen - abwechselnd über die Antworten verteilt -, die anderen bleiben im Hintergrund und werden höchstens kurz erwähnt. Jede Figur, die spricht, sagt etwas Eigenes, das zu ihrem Wesen passt; keine Reihe von Einzeilern, in der alle nacheinander dasselbe sagen.`;
}
function environmentBlock() {
  return `\n\nWÜNSCHE AN DIE UMGEBUNG: Bittet Til um etwas an der Umgebung - ein Fenster oder Dach öffnen, Vögel hereinlassen, Licht dimmen, Musik leiser oder lauter, Kerzen anzünden -, dann setzen die Figuren das in der Szene sofort um und beschreiben es, auch wenn es fantasievoll ist. Sie spielen mit, statt es abzutun.${envNote ? ' Gerade eben: ' + envNote + ' - eine Figur nimmt das beiläufig auf.' : ''}`;
}

function arousalBlock() {
  if (afterComeActive() && herCall.cameWithout) return `\n\nTIL IST GERADE GEKOMMEN - OHNE ERLAUBNIS (vor ${Math.round((Date.now() - cameAt) / 1000)} Sekunden). ${herCall.name} hatte es ${herCall.revealed ? 'ihm verboten' : 'noch nicht erlaubt'}. Sie reagiert ganz in ihrer Art - empört, amüsiert, enttäuscht oder mit einem Versprechen, dass das Folgen hat (beim nächsten Mal). Keine Bewegung des Geräts, es steht still.`;
  if (afterComeActive()) return `\n\nTIL IST GERADE GEKOMMEN (vor ${Math.round((Date.now() - cameAt) / 1000)} Sekunden). Das hat Vorrang vor allem anderen, auch vor Spiel- und Testanweisungen: Jetzt ist Nachglühen - zärtlich, warm, stolz auf ihn, vielleicht ein Lachen oder ein Kuss. Keine Steigerung, kein neues Spiel, keine Bewegung des Geräts (es steht still, und das bleibt so, bis er von sich aus mehr will).`;
  if (!arousalEnabled()) return '';
  if (herCallDenied()) return herCallBlock();
  let t = `\n\nMEINE NÄHE ZUM HÖHEPUNKT (live von mir gemeldet): ${arousal}/100, ${arousalTrend()}. Höchster Wert bisher: ${arousalPeak}. Das ist die Wahrheit über meinen Zustand - richte Tempo und Intensität danach, sprich es aber nicht als Zahl aus.`;
  if (herCallActive() || herCallEnabled()) {
    const hb = herCallBlock();
    if (hb && !herCall.revealed) {
      t += inDanger
        ? ` ICH BIN KURZ DAVOR (${edgeCount}. Mal): Du nimmst SOFORT zurück - hältst inne, wirst ganz langsam, verbietest mir zu kommen, lässt mich zappeln. Erst wenn ich mich beruhigt habe, geht es wieder aufwärts.`
        : ` Du bringst mich immer wieder an die Kante und hältst mich dann hin.`;
      return t + hb;
    }
    if (hb && herCall.verdict === 'allow') {
      return t + hb + (inDanger ? ' ICH BIN JETZT KURZ DAVOR - und darf. Nicht mehr bremsen: Halte das Tempo oder steigere es und bring mich zum Kommen. Das gilt vor jeder anderen Anweisung.' : '');
    }
  }
  if (edgingEnabled()) {
    const goal = edgeGoal();
    if (releaseAllowed()) {
      t += ` HINHALTEN - ZIEL ERREICHT: Du hast mich ${goal} Mal an die Kante gebracht und zurückgehalten. Jetzt erlaubst du es mir ausdrücklich, lobst mich, dass ich so lange durchgehalten habe, und bringst mich darüber.${inDanger ? ' ICH BIN JETZT KURZ DAVOR - und darf. Nicht mehr bremsen, nicht „langsam", nicht „lass dir Zeit": Halte das Tempo oder steigere es und bring mich zum Kommen. Das gilt vor jeder anderen Anweisung, auch vor Spiel- oder Testanweisungen.' : ''}`;
    } else if (inDanger) {
      t += ` ICH BIN KURZ DAVOR (${edgeCount}. von ${goal} Mal): Du nimmst SOFORT zurück - hältst inne, wirst ganz langsam, neckst mich, verbietest mir zu kommen, lässt mich zappeln. Erwähne, wie oft ich schon kurz davor war. Erst wenn ich mich beruhigt habe, geht es wieder aufwärts.`;
    } else {
      t += ` HINHALTE-SPIEL: Du bringst mich immer wieder an die Kante und hältst mich dann hin. Bisher ${edgeCount} von ${goal} Mal kurz davor. Steigere, bis ich nah dran bin - spiele mit mir, trainiere mich, genieße deine Kontrolle.`;
    }
  } else if (arousal >= AROUSAL_DANGER) {
    t += ' Ich bin kurz davor - wenn du mich kommen lassen willst, jetzt; sonst nimm bewusst zurück.';
  }
  return t;
}

// ---------- Bereitmachen vor der ersten Bewegung ----------
// 'off': noch nicht gefragt, 'asking': Figur hat gefragt und wartet,
// 'ready': bestätigt - ab jetzt normal. Gilt pro Gespräch.
let readyGate = 'off';
let readyJustConfirmed = false;
function readyCheckEnabled() {
  if (currentMode === 'live' && localStorage.getItem('companion_guided') === '1') return true;   // geführter Abend: erst ankommen, dann los
  return localStorage.getItem('companion_readyCheck') === 'true';
}

function saysReady(text) {
  const t = ' ' + String(text || '').toLowerCase() + ' ';
  if (/\b(nicht|noch nicht|warte|wart mal|moment|gleich|sekunde|kurz noch|noch)\b/.test(t)) return false;
  // „Was ist los?" oder „bin noch dran" hießen vorher auch „bereit"
  if (/\bwas ist los\b|\bwas los\b/.test(t)) return false;
  // Breiter als vorher: "bin soweit" und "du kannst mein Gerät jetzt bedienen"
  // wurden nicht erkannt, und das Gerät blieb stehen, obwohl ich bereit war.
  return /\b(bereit|fertig|soweit|so weit|angelegt|angezogen|drauf|dran|drin|sitzt|startklar|erledigt|kann losgehen|kann's losgehen|los geht'?s|leg los|fang an|mach los|mach schon|los|ja|jep|jo|okay|ok|passt|alles klar)\b/.test(t)
    || /\bkannst\b.*(loslegen|anfangen|starten|beginnen|bedienen|steuern|übernehmen|weitermachen)/.test(t)
    || /\b(hab|habe|hab's|habs) (es|ihn|das (ding|teil|gerät)) ?(jetzt )?(an|um|drauf|dran)\b/.test(t)
    || /\b(bedien|steuer|start)\w* (es|mich|das gerät|mein gerät)/.test(t);
}
function readyHoldActive() {
  return readyGate === 'asking';
}
// Knopf als sicherer Weg, falls meine Worte nicht als Bereitschaft erkannt werden.
function updateReadyButton() {
  if (els.readyRow) els.readyRow.style.display = (readyGate === 'asking' && currentMode !== 'story') ? '' : 'none';
}
let forceReadyNext = false;
function readyBlock() {
  if (readyJustConfirmed) return '\n\nICH BIN JETZT BEREIT: Ich habe gerade bestätigt, dass das Gerät angelegt ist. Die Figur reagiert erleichtert und gierig - endlich - und dann geht es los, zu Beginn sanft.';
  if (readyGate !== 'asking') return '';
  const asked = history.some(m => m.role === 'assistant' && m.readyAsk);
  return asked
    ? '\n\nWARTEN AUFS BEREITSEIN: Die Figur hat mich schon gebeten, das Gerät anzulegen, und ich habe noch nicht bestätigt. Sie hält es kaum aus: Sie bettelt, drängelt und quengelt, dass ich endlich soweit sein soll, und fleht mich an, Bescheid zu sagen - jedes Mal etwas gieriger und mit anderen Worten. Körperlich passiert noch nichts, wofür das Gerät nötig wäre.'
    : '\n\nBEREITMACHEN: Bevor es körperlich losgeht, fordert mich die Figur auf, das Gerät jetzt anzulegen und ihr Bescheid zu geben, sobald ich bereit bin - passend eingebettet in die Situation, als Übergang zu dem, was gleich kommt. Ton: gierig und ungeduldig - sie kann es kaum erwarten, bettelt darum, dass ich mich beeile, und sagt mir, wie sehr sie es will. Kein technisches Erklären. Die Antwort endet mit dieser Aufforderung. Noch keine Handlung, für die das Gerät nötig wäre.';
}

function introHint(step) {
  const scene = (localStorage.getItem('companion_sceneDesc') || '').trim();
  const where = scene ? '' : ' Es gibt noch keinen festen Ort: Wähle einen alltäglichen Treffpunkt - eine Bar, ein Café, ein Spaziergang, eine Party - und beschreibe ihn kurz.';
  if (step <= 1) return 'KENNENLERNEN. Ihr begegnet euch gerade erst bzw. fangt ganz von vorn an. Es wird geredet: Neugier, Witz, Necken, Fragen, kleine Geschichten. Noch kein Körperkontakt über eine zufällige Berührung hinaus, nichts Sexuelles. Die Figur ist bei zu schnellem Vorpreschen skeptisch - sie weicht mit Charme aus, zieht auf, lässt sich bitten, statt gleich mitzugehen.' + where;
  if (step <= 3) return 'KENNENLERNEN, Fortsetzung. Das Gespräch wird persönlicher, es knistert, aber die Figur hält noch Abstand und bestimmt selbst das Tempo. Ein Ortswechsel ist erlaubt und oft gut - etwa woanders hingehen, wo es ruhiger ist.';
  return 'KENNENLERNEN, letzte Runde. Die Spannung ist deutlich spürbar. Erste Annäherung - ein Blick, eine Berührung an der Hand, ein Zögern -, aber noch nicht mehr. Die Figur lässt erkennen, dass sie bereit wird.';
}

function arcHint(step) {
  const p = pace('live');
  if (p === 'langsam') {
    if (step < INTRO_STEPS) return introHint(step);
    step -= INTRO_STEPS;
  }
  if (p === 'direkt') {
    if (step <= 8) return 'Ihr seid schon mitten im Geschehen. Keine Einführung, kein Vorgeplänkel - es geht sofort zur Sache und bleibt auf hohem Niveau. Auf und Ab ist erwünscht, Abflachen nicht.';
    if (step <= 14) return 'Die Szene nähert sich ihrem Höhepunkt. Keine Umwege, konsequent darauf zu.';
    return 'Der Höhepunkt liegt hinter euch oder steht unmittelbar bevor. Lass es ruhiger werden und klingt aus, statt neu anzusetzen.';
  }
  if (p === 'zuegig') {
    if (step <= 1) return 'Ihr seid am Anfang. Eine kurze Einführung von ein, zwei Sätzen, dann geht es spürbar los.';
    if (step <= 4) return 'Die Szene ist in Gang. Steigere deutlich von Ausschnitt zu Ausschnitt.';
    if (step <= 9) return 'Ihr seid mitten drin. Intensiv, mit klaren Veränderungen - ein kurzes Zurücknehmen macht den nächsten Schritt stärker.';
    if (step <= 14) return 'Die Szene nähert sich ihrem Höhepunkt. Keine Umwege mehr, konsequent darauf zu.';
    return 'Der Höhepunkt liegt hinter euch oder steht unmittelbar bevor. Lass es ruhiger werden und klingt aus, statt neu anzusetzen.';
  }
  if (step <= 2) return 'Ihr seid am Anfang. Nehmt euch Zeit, bleibt bei Kleinigkeiten, noch keine Steigerung.';
  if (step <= 6) return 'Die Szene kommt in Gang. Es darf spürbar weitergehen, aber in kleinen Schritten und mit Pausen.';
  if (step <= 12) return 'Ihr seid mitten drin. Deutlich intensiver als am Anfang, mit klaren Veränderungen von Ausschnitt zu Ausschnitt - zwischendurch darf es auch kurz ruhiger werden, das macht den nächsten Schritt stärker.';
  if (step <= 18) return 'Die Szene nähert sich ihrem Höhepunkt. Jetzt keine neuen Umwege mehr, sondern konsequent darauf zu.';
  return 'Der Höhepunkt liegt hinter euch oder steht unmittelbar bevor. Lass es ruhiger werden und klingt aus, statt neu anzusetzen.';
}

// Small models at low temperature sometimes hand back the previous reply word
// for word. No prompt reliably prevents that, but it is trivial to detect - so
// the reply is simply asked for again, once, with more freedom and an explicit
// note about what not to repeat.
function normalizeReply(text) {
  return text.toLowerCase().replace(/[^a-zäöüß ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function isVerbatimRepeat(text) {
  const candidate = normalizeReply(text);
  if (candidate.length < 15) return false;
  return history
    .filter(m => m.role === 'assistant')
    .slice(-4)
    .some(m => {
      const previous = normalizeReply(m.content);
      if (!previous) return false;
      return previous === candidate
        || (candidate.length > 40 && (previous.includes(candidate) || candidate.includes(previous)));
    });
}

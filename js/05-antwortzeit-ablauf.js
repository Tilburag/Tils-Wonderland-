// ---------- 4.70: Antwortzeit messen ----------
// Vom Ende deines Satzes (bzw. vom Absenden) bis zum ersten hörbaren Wort der Figur.
// Abschnitte: warten (Sprechpause, bis die App sicher ist, dass du fertig bist) · vorbereiten
// (Szene, Dirigent, Anweisung bauen) · KI (bis der erste Text kommt) · Satz (bis der erste ganze
// Satz steht) · Stimme (Vertonung bis Ton). Die letzten 60 Messungen liegen nur auf diesem Gerät.
const lat = { cur: null, voiceAt: 0, voiceWait: 0 };
function latStart() {
  const voice = Date.now() - lat.voiceAt < 4000;
  const wait = voice ? Math.max(0, Math.min(8000, lat.voiceWait)) : 0;
  lat.cur = { t0: Date.now() - wait, kind: voice ? 'Sprache' : 'Text', m: { warten: wait }, chars: 0 };
  lat.voiceAt = 0;
}
// Verbindungen vorwärmen: Sobald du tippst oder sprichst, baut der Browser die gesicherte Verbindung
// zu Venice und ElevenLabs schon auf (ohne Daten zu schicken). Beim Absenden fällt der Aufbau
// (auf dem Handy oft 0,2-0,5 s) dann weg. Höchstens alle 40 s, nur im Gespräch.
let warmAt = 0;
function warmConnections() {
  if (Date.now() - warmAt < 40000) return;
  warmAt = Date.now();
  const hosts = ['https://api.venice.ai'];
  try { if (apiKeyFor('companion_elevenKey')) hosts.push('https://api.elevenlabs.io'); } catch (e) { quietErr(e); }
  hosts.forEach(h => {
    const l = document.createElement('link'); l.rel = 'preconnect'; l.href = h; l.crossOrigin = 'anonymous';
    document.head.appendChild(l); setTimeout(() => l.remove(), 30000);
  });
}
function latMark(k) { const c = lat.cur; if (c && c.m[k] == null) c.m[k] = Date.now() - c.t0; }
function latFiller() { latMark('fueller'); }
function latHeard() {
  const c = lat.cur;
  if (!c || c.m.ton != null) return;
  c.m.ton = Date.now() - c.t0;
  lat.cur = null;
  // nach 2 Minuten ohne Ton zählt die Messung nicht (z. B. stumm geschaltet)
  if (c.m.ton > 120000) return;
  // 5.17: Kam der Text längst, aber die Stimme erst über eine halbe Minute später (Wiedergabe hing, Anruf neu aufgebaut,
  // oder eine Spielrunde startete von selbst), ist das keine Antwortzeit - nicht in die Statistik, nur vermerken.
  if (c.m.ton > 30000 && c.m.text != null && c.m.ton - c.m.text > 25000) {
    logEvent('msg', { role: 'system', text: `⏱ Stimme kam erst ${Math.round(c.m.ton / 1000)} s nach deiner Nachricht (Text war nach ${(c.m.text / 1000).toFixed(1)} s da) - zählt nicht als Antwortzeit.` });
    return;
  }
  const row = { at: Date.now(), kind: c.kind, chars: c.chars, ...c.m }; if (shortPromptOn()) row.kurz = 1;
  const all = latLoad(); all.push(row); safeSet('companion_latency', JSON.stringify(all.slice(-60)));
  const f = ms => (ms / 1000).toFixed(1);
  const parts = latParts(row).filter(x => x[1] >= 50).map(([k, v]) => `${k} ${f(v)}`);
  logEvent('msg', { role: 'system', text: `⏱ Erstes Wort nach ${f(row.ton)} s (${c.kind}${parts.length ? ': ' + parts.join(' · ') : ''}${row.fueller != null ? ` · „Hm“ nach ${f(row.fueller)} s` : ''}${row.chars ? ` · Anweisung ${Math.round(row.chars / 1000)}k Zeichen${row.kurz ? ' (kurz)' : ''}` : ''}).` });
}
function latLoad() { try { const a = JSON.parse(localStorage.getItem('companion_latency') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
// Abschnitte einer Messung in Reihenfolge, jeweils als Dauer
function latParts(r) {
  const seq = [['warten', 'Sprechpause'], ['anfrage', 'Vorbereitung'], ['text', 'KI'], ['satz', 'erster Satz'], ['ton', 'Stimme']];
  const out = []; let prev = 0;
  for (const [k, label] of seq) { if (r[k] == null) continue; out.push([label, Math.max(0, r[k] - prev)]); prev = r[k]; }
  return out;
}
function latMedian(a) { if (!a.length) return null; const b = a.slice().sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; }
function latDashHtml() {
  const all = latLoad().slice(-20);
  if (!all.length) return '<p class="hint">Noch keine Messung - sie entsteht bei jeder Antwort im Live-Gespräch (mit Ton).</p>';
  const f = ms => ms == null ? '–' : (ms / 1000).toFixed(1) + ' s';
  const labels = ['Sprechpause', 'Vorbereitung', 'KI', 'erster Satz', 'Stimme'];
  const colors = ['#8a7a80', '#b8a070', '#e0526b', '#d08a5a', '#6ab0c8'];
  const med = labels.map(l => latMedian(all.map(r => (latParts(r).find(x => x[0] === l) || [0, null])[1]).filter(v => v != null)) || 0);
  const total = latMedian(all.map(r => r.ton));
  const sum = med.reduce((a, b) => a + b, 0) || 1;
  const bar = `<div style="display:flex; height:14px; border-radius:7px; overflow:hidden; margin:8px 0;">${med.map((v, i) => v ? `<span style="flex:${v}; background:${colors[i]};" title="${labels[i]} ${f(v)}"></span>` : '').join('')}</div>`;
  const legend = med.map((v, i) => v ? `<span style="white-space:nowrap; margin-right:12px;"><span style="color:${colors[i]}">●</span> ${labels[i]} ${f(v)}</span>` : '').join(' ');
  const fill = latMedian(all.map(r => r.fueller).filter(v => v != null));
  const voice = all.filter(r => r.kind === 'Sprache'), text = all.filter(r => r.kind === 'Text');
  const big = med.indexOf(Math.max(...med));
  const tip = { 0: 'Den größten Teil wartet die App, ob du noch weitersprichst. Unter Einstellungen → Sprache lässt sich die Sprechpause verkürzen.', 1: 'Die Vorbereitung dauert ungewöhnlich lange - bitte Protokoll kopieren und mir schicken.', 2: 'Den größten Teil braucht die KI für den Anfang ihrer Antwort. Ein schnelleres Modell oder eine kürzere Szene hilft.', 3: 'Die KI schreibt lange, bevor der erste Satz steht - meist ein langer Erzählteil am Anfang.', 4: 'Den größten Teil braucht die Vertonung. Ein schnelleres Stimmenmodell (Flash/Turbo) hilft.' }[big];
  return `<p style="font-size:15px; margin:0;">Erstes Wort nach <b>${f(total)}</b> <span class="hint">(Mitte der letzten ${all.length} Antworten${voice.length && text.length ? ` · gesprochen ${f(latMedian(voice.map(r => r.ton)))}, geschrieben ${f(latMedian(text.map(r => r.ton)))}` : ''})</span></p>
    ${bar}<p style="font-size:12.5px; line-height:1.7; margin:0;">${legend}</p>
    ${fill != null ? `<p class="hint">Ein erstes „Hm“ oder Atmen hörst du schon nach ${f(fill)}.</p>` : ''}
    ${sum > 1500 && tip ? `<p class="hint">${tip}</p>` : ''}`;
}

// ---------- 4.71: Vorausdenken ----------
// Nach jeder Antwort schreibt die KI im Hintergrund schon die nächste - für die drei Reaktionen, die
// im Gespräch am häufigsten kommen. Sagst oder schreibst du eine davon, liegt die Antwort bereit und
// die Wartezeit auf die KI fällt weg. Alles andere geht wie bisher frisch an die KI.
// Gültig ist eine vorbereitete Antwort nur, solange sich nichts geändert hat (gleicher Verlauf, gleiche
// Besetzung); sonst wird sie verworfen. Vertont wird nur, was tatsächlich verwendet wird.
const PRECOG = {
  weiter: { sample: 'Ja, mehr davon.', label: 'Zustimmung',
    re: /^(ja+( bitte| genau| mehr| weiter| so| schön| gut)?|oh ja+|genau( so)?|mehr( davon)?|(bitte|ja) mehr( davon)?|(ich will|gib mir) mehr( davon)?|weiter( so)?|mach (genau )?(so )?weiter|macht weiter|weitermachen|genau ?so weiter|nicht aufhören|hör(t)? nicht auf|bleib (genau )?(so|dabei)|mhm+|hm+|gut|sehr gut|schön|geil|bitte( bitte)?)$/ },
  davor: { sample: 'Ich bin kurz davor!', label: 'Kurz davor',
    re: /^(ich bin )?(so |ganz |schon )?kurz davor$|^ich bin (gleich|fast) so weit$/ },
  sanfter: { sample: 'Langsamer, bitte.', label: 'Langsamer',
    re: /^((etwas|ein bisschen|bitte|noch) )?(langsamer|sanfter|ruhiger|gemächlicher)( bitte| machen| werden)?$|^nicht so (schnell|hart|fest)( bitte)?$|^mach (mal )?langsam(er)?( bitte)?$/ },
};
const precog = { key: '', items: {}, hits: 0, offers: 0, mode: '' };
function precogOn() { return localStorage.getItem('companion_precog') !== 'false'; }
function precogNorm(t) { return String(t || '').toLowerCase().replace(/<<[^>]*>>/g, ' ').replace(/[.!?,;:„"“”»«…()\-]/g, ' ').replace(/\s+/g, ' ').trim(); }
function precogIntent(t) {
  const x = precogNorm(t);
  if (!x || x.split(' ').length > 7) return null;
  for (const [k, P] of Object.entries(PRECOG)) if (P.re.test(x)) return k;
  return null;
}
function precogKey() {
  return [typeof convId !== 'undefined' ? convId : 0, history.length, sceneStep,
    characters.filter(c => !c.isUser && !c.isNarrator).map(c => c.name).join('|')].join('#');
}
function precogClear() { precog.key = ''; precog.items = {}; }
function precogStart() {
  precogClear();
  if (!precogOn() || currentMode !== 'live' || !apiKeyFor('companion_apiKey_venice')) return;
  if (typeof game !== 'undefined' && game.running) return;   // Spiele haben eigene Abläufe
  if (typeof couple !== 'undefined' && (couple.active || (typeof talk !== 'undefined' && talk.active))) return;
  const key = precogKey(); precog.key = key;
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  const me = userCharacter();
  const plan = precogPlan();
  if (!plan.length) return;
  Object.entries(PRECOG).filter(([k]) => plan.includes(k)).forEach(([k, P], i) => {
    const user = { role: 'user', content: me ? `${me.name}: ${P.sample}` : P.sample };
    const it = { k, at: Date.now(), ms: 0, text: '' };
    it.p = (async () => {
      // gestaffelt, damit die echten Anfragen (Bewegung, Fortsetzung) nicht warten müssen
      await new Promise(r => setTimeout(r, 600 + i * 700));
      if (precog.key !== key) return null;
      let prompt;
      history.push(user);   // die Anweisung so bauen, als stünde die Reaktion schon im Verlauf
      try { prompt = buildEnsemblePrompt(false, false, false); } finally { history.pop(); }
      const t0 = Date.now();
      const n = bestOfCount(false);
      const txt = n > 1
        ? await bestOfReply(provider, prompt, [...history, user], replyTokenBudget(), n, `Vorausgedacht „${P.label}“`, 'vorausdenken')
        : String(await callProvider(provider, prompt, [...history, user], creativeTemperature(), replyTokenBudget(), { persona: true, task: 'chat', spend: 'vorausdenken' }) || '').trim();
      if (precog.key !== key || !txt || isGarbled(txt) || isVerbatimRepeat(txt)) return null;
      it.ms = Date.now() - t0; it.text = txt;
      return txt;
    })().catch(() => null);
    precog.items[k] = it;
  });
}
// ---------- 4.80: Sparbremse ----------
// Jede vorbereitete Runde kostet Anfragen. Die letzten 30 Runden werden gemerkt: was vorbereitet war und
// was du dann tatsächlich gesagt hast. Ab 15 Runden wird nur noch vorbereitet, was bei dir auch vorkommt.
// Kommt gar nichts davon vor, gibt es nur jede dritte Runde eine einzelne Probe („Zustimmung“) - falls
// sich das ändert, schaltet es von selbst wieder hoch.
const PRECOG_WIN_KEY = 'companion_precogWin';
function precogWin() { try { const a = JSON.parse(localStorage.getItem(PRECOG_WIN_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function precogNote(prepared, hit) {
  const w = precogWin(); w.push({ p: prepared, h: hit || '' });
  safeSet(PRECOG_WIN_KEY, JSON.stringify(w.slice(-30)));
}
function precogPlan() {
  const w = precogWin(), all = Object.keys(PRECOG);
  if (w.length < 15) return all;
  const used = all.filter(k => w.some(r => r.h === k));
  let plan = used.length ? used : (w.length % 3 === 0 ? ['weiter'] : []);
  const rate = w.filter(r => r.h).length / w.length;
  const mode = plan.length === all.length ? 'voll' : plan.length ? plan.join('+') : 'Pause';
  if (precog.mode !== mode) {
    if (precog.mode) logEvent('msg', { role: 'system', text: `⚡ Vorausdenken ${mode === 'voll' ? 'wieder voll' : 'spart: ' + (plan.length ? 'nur noch ' + plan.map(k => PRECOG[k].label).join(', ') : 'diese Runde nichts (nur jede dritte eine Probe)')} - Trefferquote der letzten ${w.length} Runden ${Math.round(rate * 100)} %.` });
    precog.mode = mode;
  }
  return plan;
}
// Prüft sofort (vor dem ersten await), ob die Reaktion passt - später ändert askEnsemble den Verlauf.
async function precogTake(userText) {
  const k = precogIntent(userText);
  const it = k && precog.items[k];
  const valid = it && precog.key && precog.key === precogKey();
  // für die Sparbremse: Runde mit Vorbereitung? Was kam?
  try { const prep = Object.keys(precog.items); if (prep.length && precog.key === precogKey()) precogNote(prep, valid ? k : ''); } catch (e) { quietErr(e); }
  try { if (Object.keys(precog.items).length) whyLog(`Vorausdenken: vorbereitet ${Object.keys(precog.items).map(x => PRECOG[x] ? PRECOG[x].label : x).join(', ')}; erkannt ${k ? (PRECOG[k] || {}).label || k : 'nichts Passendes'}${k && !valid ? ' (Lage hat sich inzwischen geändert)' : ''} → ${valid ? 'vorbereitete Antwort genommen' : 'neue Anfrage'}`); } catch (e) { quietErr(e); }
  if (!valid) { precogClear(); return null; }
  precog.offers++;
  // läuft die Vorbereitung noch, wird auf sie gewartet - sie hat früher angefangen als eine neue Anfrage
  const txt = await Promise.race([it.p, new Promise(r => setTimeout(() => r(null), 15000))]);
  precogClear();
  if (!txt) return null;
  precog.hits++;
  return { text: txt, k, label: PRECOG[k].label, ms: it.ms };
}

// ---------- 4.72: Mehrere Fassungen, die beste gewinnt ----------
function bestOfMode() { const m = localStorage.getItem('companion_bestOf'); return ['schnell', 'mitte', 'beste'].includes(m) ? m : 'mitte'; }
// Wie viele Fassungen? streaming = die Antwort soll schon gesprochen werden, während sie entsteht.
function bestOfCount(streaming) { const m = bestOfMode(); return m === 'beste' ? 3 : m === 'mitte' && !streaming ? 2 : 1; }
const bestOfStats = { runs: 0, judged: 0, picks: {} };
function writesForUser(text) {
  const me = userCharacter();
  const names = ['Til', 'Ich'].concat(me ? [me.name, me.name.split(' ')[0]] : []).map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(`^\\s*\\**(${names.join('|')})\\**\\s*:`, 'mi').test(String(text || ''));
}
async function judgeReplies(cands, messages, spend) {
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  const L = 'ABCDE';
  const cast = aiCast().map(c => { let g = ''; try { const v = figureVersionByName(c.name); g = v ? figureGist(v) : ''; } catch (e) { quietErr(e); } return `- ${c.name}${g ? ': ' + String(g).slice(0, 220) : ''}`; }).join('\n');
  const hist = (messages || history).slice(-6).map(m => `${m.role === 'user' ? 'TIL' : 'FIGUREN'}: ${String(m.content || '').replace(/<<[^>]*>>/g, '').slice(0, 700)}`).join('\n\n');
  const sys = `Du bist Lektorin für ein interaktives Hörspiel für Erwachsene. Wähle von mehreren möglichen nächsten Antworten die beste. Kriterien, das Wichtigste zuerst:
1. Sie geht auf Tils letzte Nachricht ein und befolgt seinen Wunsch.
2. Jede Figur klingt wie sie selbst (siehe Figuren).
3. Kein Widerspruch zum bisherigen Verlauf (Ort, wer wo ist, was schon passiert ist, Kleidung).
4. Keine Wiederholung von Sätzen oder Wendungen aus dem Verlauf.
5. Keine Zeilen, die für Til sprechen.
6. Natürliches, lebendiges Deutsch.
Bewertet wird nur, wie gut die Antwort gemacht ist - nicht, ob dir der Inhalt gefällt. Antworte NUR mit JSON: {"beste": "A", "grund": "ein kurzer Satz"}`;
  const user = `FIGUREN:\n${cast}\n\nBISHERIGER VERLAUF (zuletzt unten):\n${hist}\n\nMÖGLICHE NÄCHSTE ANTWORTEN:\n${cands.map((c, i) => `=== ${L[i]} ===\n${c.replace(/<<[^>]*>>/g, '')}`).join('\n\n')}`;
  const raw = await callProvider(provider, sys, [{ role: 'user', content: user }], 0.2, Math.max(400, taskBudget('draft', 400)), { task: 'draft', spend: spend || 'fassungen' });
  const j = parseJsonLoose(raw) || {};
  const i = L.indexOf(String(j.beste || j.best || '').trim().toUpperCase().charAt(0));
  return { i: i >= 0 && i < cands.length ? i : 0, why: String(j.grund || j.reason || '').slice(0, 160) };
}
// Erzeugt n Fassungen gleichzeitig (leicht unterschiedliche Temperatur), siebt Unbrauchbares aus und lässt die Prüf-KI wählen.
async function bestOfReply(provider, prompt, messages, maxTokens, n, label, spend) {
  const base = creativeTemperature();
  const temps = [base, Math.min(1.25, base + 0.15), Math.max(0.4, base - 0.15)].slice(0, n);
  // Kosten: die erste Fassung zählt als normale Antwort, die weiteren und die Prüfung als „Zusatzfassungen“
  const outs = await Promise.all(temps.map((t, i) => callProvider(provider, prompt, messages, t, maxTokens, { persona: true, task: 'chat', spend: spend || (i ? 'fassungen' : '') }).then(x => String(x || '').trim()).catch(() => '')));
  const ok = outs.filter(x => x && !isGarbled(x) && !isVerbatimRepeat(x) && !writesForUser(x));
  const cands = ok.length ? ok : outs.filter(Boolean);
  bestOfStats.runs++;
  if (cands.length <= 1) {
    if (outs.filter(Boolean).length > 1) logEvent('msg', { role: 'system', text: `✨ ${label}: ${outs.filter(Boolean).length - cands.length} von ${outs.filter(Boolean).length} Fassungen aussortiert (Wiederholung, Kauderwelsch oder Zeilen für dich).` });
    return cands[0] || '';
  }
  let pick = { i: 0, why: '' };
  // 4.91: Die Prüfung darf höchstens 4 s dauern - sonst die erste Fassung (im Protokoll brauchte sie einmal 10,7 s)
  try { pick = await Promise.race([judgeReplies(cands, messages, spend), new Promise(r => setTimeout(() => r({ i: 0, why: 'Prüfung dauerte über 4 s - erste Fassung genommen, damit es schneller geht' }), 4000))]); bestOfStats.judged++; } catch (e) { logEvent('msg', { role: 'system', text: `✨ ${label}: Prüfung fehlgeschlagen (${e.message}) - erste Fassung genommen.` }); }
  bestOfStats.picks[pick.i] = (bestOfStats.picks[pick.i] || 0) + 1;
  logEvent('msg', { role: 'system', text: `✨ ${label}: Fassung ${'ABCDE'[pick.i]} von ${cands.length} gewählt${pick.why ? ' - ' + pick.why : ''}.` });
  return cands[pick.i];
}

async function generateWithoutRepeat(provider, buildPrompt, maxTokens, onDelta) {
  // 4.72: mehrere Fassungen, wenn eingestellt (dann ohne Vorlauf, der Text muss erst ganz stehen)
  const nBest = bestOfCount(!!onDelta);
  if (nBest > 1) {
    const prompt = buildPrompt(false);
    latMark('anfrage'); if (lat.cur && !lat.cur.chars) lat.cur.chars = String(prompt || '').length;
    const best = await bestOfReply(provider, prompt, null, maxTokens, nBest, 'Beste Antwort');
    latMark('text');
    if (best) return best;
  }
  // 4.09: nur der erste Versuch wird gestreamt (Wiederholungen sind selten)
  const firstPrompt = buildPrompt(false);
  latMark('anfrage'); if (lat.cur && !lat.cur.chars) lat.cur.chars = String(firstPrompt || '').length;
  const od = onDelta ? (t) => { if (t) latMark('text'); return onDelta(t); } : null;
  const first = (await callProvider(provider, firstPrompt, null, creativeTemperature(), maxTokens, Object.assign({ persona: true, task: 'chat' }, od ? { onDelta: od } : {}))).trim();
  latMark('text');
  if (isGarbled(first)) {
    // Entgleist: noch einmal, etwas kühler - entgleiste Antworten kommen fast immer von zu viel „Temperatur".
    logEvent('msg', { role: 'system', text: 'Antwort war teilweise Kauderwelsch - wird neu geschrieben.' });
    const again = (await callProvider(provider, buildPrompt(false), null, Math.max(0.4, creativeTemperature() - 0.25), maxTokens, { persona: true, task: 'chat' })).trim();
    if (!isGarbled(again) || again.length > first.length / 2) return again;
    return first;
  }
  if (!isVerbatimRepeat(first)) return first;
  // Second attempt gets a warmer temperature: at a low setting the model will
  // otherwise land on the very same wording again.
  const retry = (await callProvider(
    provider,
    buildPrompt(true),
    null,
    Math.min(1.2, creativeTemperature() + 0.35),
    maxTokens,
    { persona: true, task: 'chat' }
  )).trim();
  return retry;
}

function replyTokenBudget() {
  const shape = replyLength();
  const words = shape.lines * shape.words;
  // Die Grenze kostet nichts, solange sie nicht erreicht wird - berechnet wird
  // nur, was tatsächlich geschrieben wird. Bis 0.44 lag hier stets ein Aufschlag
  // von 1.200 obendrauf; ohne ihn war der Faktor 1,5 zu knapp für deutschen Text
  // mit Namen, Handlungszeilen und Klangmarken.
  return taskBudget('chat', Math.min(12000, Math.round(words * 2.5)));
}

function creativeTemperature() {
  const playing = (typeof characters !== 'undefined')
    ? characters.filter(c => !c.isUser && typeof c.temperature === 'number')
    : [];
  if (!playing.length) return 0.8;
  const sum = playing.reduce((total, c) => total + c.temperature, 0);
  return Math.max(0.1, Math.min(1.3, sum / playing.length));
}

let history = [];

// Tracks the last few motion choices actually sent to each device, so the
// motion-derivation step can see its own recent pattern instead of guessing
// blind each time - this is what lets it notice "I've held the same
// pattern/focus for a while" and deliberately introduce a change.
let recentMotionLog = []; // [{device: 1|2, low, high, bpm, texture}, ...]
function logMotionChoice(deviceNum, motion) {
  if (!motion || motion.texture === 'stop') return;
  recentMotionLog.push({
    device: deviceNum,
    low: Math.round(motion.low),
    high: Math.round(motion.high),
    bpm: Math.round(motion.bpm),
    texture: motion.texture,
  });
  if (recentMotionLog.length > 8) recentMotionLog.shift();
}

// Shared device context (descriptions, connection status, current live motion state)
// used by both the conversational prompt and the separate motion-derivation prompt.
// Der Schalter im Live-Bereich. Die Steuerung läuft unabhängig davon weiter -
// er entscheidet nur, ob die Figuren das Gerät kennen und ansprechen dürfen.
function deviceAware() {
  if (typeof couple !== 'undefined' && (couple.active || talk.active)) return false;   // zu zweit / Ansprechen üben: kein Gerät
  if (typeof freeTalkOn === 'function' && freeTalkOn()) return false;   // Einfach quatschen: kein Gerät
  if (typeof hsp !== 'undefined' && hsp.active && !hsp.joined) return false;   // im Hörspiel spielt das Gerät erst nach dem Einsteigen eine Rolle
  return (localStorage.getItem('companion_deviceAware') ?? 'true') === 'true';
}

function getDeviceContext() {
  const d1connected = device1.isConnected();
  const d2connected = device2.isConnected();
  const device2Desc = localStorage.getItem('companion_device2Desc') || '';
  const hasDevice2 = device2Desc.trim().length > 0;
  const device1Desc = localStorage.getItem('companion_device1Desc') || '';

  let deviceStatus = 'Gerät 1 ist ' + (d1connected ? 'verbunden und einsatzbereit.' : 'NICHT verbunden.');
  if (device1Desc.trim()) deviceStatus += ' Beschreibung/Vorlieben zu Gerät 1: ' + device1Desc.trim();
  if (hasDevice2) {
    deviceStatus += '\nGerät 2 ist ' + (d2connected ? 'verbunden und einsatzbereit.' : 'NICHT verbunden.');
    deviceStatus += ' Beschreibung/Vorlieben zu Gerät 2: ' + device2Desc.trim();
  }

  // Described the same way the motion step now thinks: where on the travel the
  // movement sits and how fast it is, rather than an abstract pattern name.
  const describe = (st) => st.texture === 'stop'
    ? 'in Ruhe'
    : `Strecke ${st.low}-${st.high} von 999, ${st.bpm} Hübe pro Minute, Art "${st.texture}"`;

  const s1 = device1.getState();
  let stateNote = `Bewegungszustand von Gerät 1 GERADE JETZT: ${describe(s1)}.`;
  if (hasDevice2) {
    const s2 = device2.getState();
    stateNote += ` Gerät 2 GERADE JETZT: ${describe(s2)}.`;
  }

  return { deviceStatus, stateNote, hasDevice2 };
}

// Was das Gerät gerade tut, in Worten statt in Zahlen. Zahlen im Prompt
// verleiten das schreibende Modell dazu, selbst Werte in den Dialog zu setzen;
// Worte kann es aufgreifen, ohne aus der Rolle zu fallen.
function motionInWords(st) {
  if (!st || st.texture === 'stop' || (!st.bpm && st.texture !== 'hold')) return 'steht still';
  const low = Number(st.low) || 0, high = Number(st.high) || 0;
  const mid = (low + high) / 2, len = high - low;
  const zone = mid >= 650 ? 'im oberen Teil der Strecke' : mid <= 350 ? 'im unteren Teil der Strecke' : 'in der Mitte der Strecke';
  if (st.texture === 'hold') return `ruht ${zone}, ohne Hub`;
  if (st.texture === 'tremor') {
    const speed = st.bpm >= 180 ? 'so schnell es geht' : st.bpm >= 100 ? 'schnell' : st.bpm >= 40 ? 'mäßig schnell' : 'ruhig';
    return `zittert fein und ${speed} ${zone}`;
  }
  const tempo = st.bpm <= 20 ? 'sehr langsam' : st.bpm <= 40 ? 'langsam' : st.bpm <= 70 ? 'in mittlerem Tempo'
    : st.bpm <= 100 ? 'schnell' : st.bpm <= 170 ? 'sehr schnell' : 'so schnell es geht';
  const stroke = len >= 650 ? 'über fast die ganze Länge' : len >= 350 ? `in langen Hüben ${zone}`
    : len >= 180 ? `in mittellangen Hüben ${zone}` : `in kurzen Hüben ${zone}`;
  const art = st.texture === 'pulse' ? ', in deutlich abgesetzten Stößen' : st.texture === 'wellenhub' ? ', und auf jedem Hub rollen kleine Wellen mit' : ', fließend';
  return `bewegt sich ${tempo} ${stroke}${art}`;
}

function motionTrendInWords(deviceNum, current) {
  const log = recentMotionLog.filter(e => e.device === deviceNum);
  const prev = log.length >= 2 ? log[log.length - 2] : null;
  if (!prev || !current) return '';
  const d = (Number(current.bpm) || 0) - (Number(prev.bpm) || 0);
  if (current.texture === 'stop' && prev.texture !== 'stop') return ' Eben ist es zur Ruhe gekommen.';
  if (prev.texture === 'stop' && current.texture !== 'stop') return ' Eben hat es eingesetzt.';
  if (d >= 12) return ' Es ist gerade schneller geworden.';
  if (d <= -12) return ' Es ist gerade langsamer geworden.';
  return ' Das Tempo ist seit dem letzten Mal etwa gleich geblieben.';
}

// Rückmeldung an die Figuren - nur mit eingeschaltetem Schalter "Die Figuren
// wissen vom Gerät". Damit kann eine Figur sich auf das beziehen, was gerade
// wirklich geschieht ("spürst du, wie ich langsamer werde?"), und es stimmt.
// Im Ein-Modell-Betrieb steuert die Figur das Gerät selbst - dann ist es
// buchstäblich ihre Bewegung, und sie bekommt zusätzlich den letzten Marker,
// damit ihre erste Zeile nahtlos daran anschließt.
function motionFeedbackBlock() {
  if (!deviceAware()) return '';
  const { hasDevice2 } = getDeviceContext();
  const s1 = device1.getState();
  let text = `WAS DAS GERÄT GERADE TUT: Gerät 1 ${motionInWords(s1)}.${motionTrendInWords(1, s1)}`;
  if (hasDevice2) {
    const s2 = device2.getState();
    text += ` Gerät 2 ${motionInWords(s2)}.${motionTrendInWords(2, s2)}`;
  }
  if (inlineMotionEnabled()) {
    text += `\nDas ist deine eigene Bewegung - du lenkst das Gerät mit den Markern. Der letzte Stand war <<${s1.low}-${s1.high}@${s1.bpm} ${s1.texture}>>; deine erste Zeile knüpft daran an, statt neu anzufangen.`
      + `\nDas bist du, die das tut - erzähl es als das, was du mit mir machst und wie es sich anfühlt, nicht als Bewegung eines Geräts.`;
  } else {
    text += `\nDas ist die Folge dessen, was zuletzt beschrieben wurde. Greift es auf als das, was ihr mit mir macht und wie ich darauf reagiere - nicht als Bewegung eines Geräts.`;
  }
  return '\n\n' + text;
}

// Wie der Text das Gerät erreicht - damit das schreibende Modell weiß, was am
// anderen Ende mit seinen Sätzen passiert.
// Sinnlichkeit vor Mechanik. Die Anweisungen der letzten Versionen haben die
// Figuren dazu gebracht, Bewegungsbefehle auszusprechen ("ganz nach oben zur
// Spitze, dann rasant runter") - das hat den Gleichlauf verbessert und die
// Sinnlichkeit verdrängt. Jetzt gilt: Der Text erzählt, was sie tut und wie es
// sich anfühlt; die Mechanik steckt im Marker bzw. im zweiten Schritt.
const SENSUAL_RULE = 'SO KLINGT ES: Sprich und erzähle, was du tust und wie es sich anfühlt - nicht, was das Gerät tut. Deine Hand, dein Mund, deine Zunge, deine Lippen, dein Körper, an welcher Stelle, und dazu Atem, Wärme, Geschmack, Geräusche, Blicke, Vorfreude und Lust. Tempo und Stelle dürfen anklingen, aber als Empfindung ("ich lasse mir Zeit, bis du bebst"), nie als Anweisung ("jetzt schnell an der Spitze"). Wörter wie "hoch", "runter", "Hub", "Tempo" oder "Gerät" gehören nicht in den gesprochenen Text.';

function motionCouplingBlock() {
  if (inlineMotionEnabled()) {
    return '\n\n' + SENSUAL_RULE + ' Die Mechanik steckt allein in den Markern: Sie setzen um, was der Text beschreibt - leckt deine Zunge über die Spitze, fährt der Marker kurz und oben; nimmt sie ihn ganz in den Mund, geht der Marker über die ganze Länge.'
      + '\nMARKER-DICHTE: Setze den ersten Marker schon in der ersten Zeile - er setzt sofort um, worum ich gerade gebeten habe (langsamer, schneller, eine andere Stelle). Und jede Handlungszeile, in der sich Stelle, Tempo oder Art ändert, bekommt ihren Marker genau an der Stelle im Satz, wo es passiert. Beschreibt eine Zeile drei Dinge nacheinander, stehen dort drei Marker. Lieber einer zu viel als zu wenig - ohne Marker läuft die alte Bewegung einfach weiter.';
  }
  return '\n\n' + SENSUAL_RULE + ' Aus eurem Text leitet ein zweiter Schritt die Bewegung ab - beschreibt deshalb genau, was geschieht und wo: Hand am Schaft, Zunge an der Spitze, ganz tief in den Mund, langsam oder gierig. Nennt dabei nie Zahlen oder Werte.';
}


// The existing per-device checkboxes still decide what's permitted; they're just
// mapped onto the new texture names so the user's settings keep their meaning
// without needing a second set of controls.
const TEXTURE_LABELS = {
  smooth: 'smooth (fließende, durchgehende Bewegung zwischen den beiden Punkten)',
  pulse: 'pulse (schneller Stoß zum Umkehrpunkt, dann kurz halten - deutlich abgesetzt)',
  hold: 'hold (Bewegung ruht an einer Stelle, kein Hub)',
  accel: 'accel (Rampe: jeder Hub beginnt langsam und wird bis zum Umkehrpunkt immer schneller)',
  wellenhub: 'wellenhub (eine Welle auf der Welle: der Hub läuft weich über den Bereich, und auf dem Weg rollen zusätzlich kleine schnelle Wellen mit - mal hier, mal da; übernatürlich, das kann keine Hand)',
  sine: 'sine (weich und rund wie eine Sinuskurve: an den Umkehrpunkten sanft abbremsen und wieder anziehen, in der Mitte am schnellsten - wie eine streichelnde Hand, ein wiegendes Becken, eine Welle)',
  tremor: 'tremor (feines, schnelles Zittern auf kurzer Strecke; low und high legen Ort und Weite fest, 12 bis 90 Einheiten; bpm legt fest, wie schnell es zittert: 0 ist ein ruhiges Flattern, 230 so schnell das Gerät kann)',
  stop: 'stop (Gerät kommt zur Ruhe)',
};
function allowedTexturesFor(prefix) {
  const on = (p) => (localStorage.getItem(`companion_${prefix}_pat_${p}`) ?? 'true') === 'true';
  const list = ['smooth']; // always available - it's the baseline movement
  if (on('pulse')) list.push('pulse');
  if (on('tremor')) list.push('tremor', 'zitterhub');   // Zitterhub: Hub über den Bereich mit Zittern darauf
  list.push('accel', 'sine', 'wellenhub');
  return list;
}

// Das Wichtigste an der Bewegung, für alle drei Wege (Live zweiter Aufruf,
// Live im selben Aufruf, Geschichte). Bisher stand der Spannungsbogen im
// Vordergrund, und heraus kamen gleichförmige Treppen (24, 30, 28, 36 ...) -
// ein Muster aus der Formel, nicht aus dem Text.
const MOTION_PRIORITY = `FÜR DIE BEWEGUNGSWERTE (Marker bzw. Werte - nicht für den gesprochenen Text) GILT ALS WICHTIGSTES: Die Bewegung passt genau zu dem, was in diesem Moment passiert - und sie verändert sich ständig. Der Spannungsbogen ist nur der grobe Rahmen; die Situation im Text geht immer vor.
- STELLE aus dem Text, nach der Gerätebeschreibung: nur die Spitze = kurzer Hub ganz oben (etwa 720-950); tief, am Schaft, bis zum Ansatz = unten (etwa 50-450); ganz rein und raus = die ganze Länge (etwa 50-950).
- TEMPO aus den Verben: streicheln, gleiten, erkunden = langsam; reiben, reiten, stoßen, pumpen = schnell; zittern, flattern, vibrieren = tremor; innehalten, festhalten, warten lassen = hold; ablassen, aufhören = stop.
- ART: fließend = smooth, einzelne harte Stöße = pulse, feines Beben = tremor, Hub über die ganze Länge mit Zittern darauf (z. B. Zunge und Hand zugleich) = zitterhub, ein weicher Hub, auf dem kleine Wellen mitrollen (übernatürlich, mehrere Zungen, Wellen im Körper, etwas Fremdes, Magisches) = wellenhub, langsam anfangen und zum Umkehrpunkt hin immer schneller = accel (Rampe), weich, rund, wiegend, gleitend (an den Enden sanft bremsen) = sine - nutze sine oft für Zärtliches, Reiten, Streicheln und lange Züge, damit es sich nicht nur nach geraden Zacken anfühlt. Eine einzelne beschleunigende Fahrt: "zu 950 in 3s beschleunigend".
- EINMALIGES bleibt einmalig: "einmal ganz hoch", "kurz innehalten", "dann zittern" sind Schritte einer Folge, kein Zustand, der sich wiederholt - wo das Format Folgen erlaubt, nutze sie.
- VARIANZ: Zwei aufeinanderfolgende Abschnitte haben fast nie dieselben Werte. Wechsle Stelle, Hublänge, Tempo UND Art - nicht nur das Tempo in kleinen Schritten. Nutze die ganze Spannbreite, von ganz langsam und lang bis sehr schnell und kurz, dazu pulse, tremor und hold. Keine gleichförmigen Treppen.
- JEDE HANDLUNG FÜHLT SICH EIGEN AN - man soll am Gerät spüren, was gerade passiert: Hand = am schnellsten und wendigsten, bis etwa 190 Hübe/min, gleichmäßig oder nur an einer Stelle, mal fester (pulse), Griffwechsel mit kurzem Halten; Mund = Tiefe und Tempo wechseln ständig, viele kurze Hübe oben, dazwischen ganz tief, 50-175; Zunge = zittern_oben oder zitterhub; Reiten = untere zwei Drittel (etwa 0-640), runter schneller als hoch, 55-145, nie schneller, weil ihr ganzes Gewicht mitgeht; zwischen den Brüsten = fast ganze Länge, sehr gleichmäßig, 90-150; von hinten = lang und tief (etwa 0-860), gleichmäßig, in Stufen 80-185; auf ihr liegend (Missionar) = lang und tief, 50-150; Löffelchen = kurz, tief, ruhig, 40-110; Handwechsel = kurze Pause, dann fängt die andere in IHRER Art neu an.
- NEUES AUSPROBIEREN braucht einen Bogen statt „immer schneller": schlägt eine Figur etwas Neues vor oder ist es das erste Mal (z. B. etwas Ungewohntes mit viel Öl), beginnt es behutsam - ganz langsam, kurz, an der Spitze, mit Nachfragen - und wird Stufe für Stufe tiefer und mutiger (treppe), erst wenn es gut ankommt kräftiger. Fesseln oder Kontrolle = lange Stillstände (hold) und plötzliche Einsätze; Klaps oder Peitsche = einzelne harte Stöße mit Pausen (stottern).`;

const ARC_GUIDE = `
Grober Ablauf über eine ganze Sitzung (Orientierung, kein starres Schema):
1. Einstieg: lange, langsame Hübe über einen großen Teil der Strecke, ruhige Frequenz (etwa 30-60).
2. Aufbau: die Frequenz steigt in Stufen (etwa 60-110), die Strecke darf sich verkürzen oder verschieben.
3. Intensive Phase: höhere Frequenz (etwa 110-180, bei kurzen Hüben auch darüber), oft kürzere Hübe in einem bestimmten Abschnitt der Strecke; an Höhepunkten auch "tremor", wenn verfügbar. Auch hier nicht stur derselbe Wert - kleine Schwankungen und gelegentlich wieder ein langer Hub halten es lebendig.
4. Ausklang: die Frequenz sinkt, die Hübe werden wieder länger und ruhiger.

Entscheidend ist der Text, nicht dieser Leitfaden: Er sagt dir, wo im Ablauf ihr gerade seid. Wenn der Text ruhig bleibt, darf die Bewegung ruhig bleiben. Wechsle nicht um des Wechsels willen - das macht den Ablauf unruhig statt spannend. Ändere die Werte deutlich, wenn der Text eine Änderung beschreibt, und nur leicht, wenn er fortführt, was gerade läuft.`;

// One focused motion-derivation prompt PER DEVICE. Each call only has to reason
// about ONE body area and produce a small, single-device JSON schema - this is
// both more reliable (less to get wrong in the JSON) and more accurate (the model
// isn't blending two different body areas into one guess): it explicitly has to
// decide whether each text piece is even about *this* device's area at all.
function buildMotionPromptForDevice(pieces, deviceNum) {
  const prefix = 'd' + deviceNum;
  const desc = (localStorage.getItem(`companion_device${deviceNum}Desc`) || '').trim();
  const connected = (deviceNum === 1 ? device1 : device2).isConnected();
  const state = (deviceNum === 1 ? device1 : device2).getState();

  const textures = allowedTexturesFor(prefix);
  const textureEnum = ['stop', 'hold', ...textures].join('|');
  const textureLegend = 'Verfügbare Bewegungsarten: '
    + ['stop', 'hold', ...textures].map(t => TEXTURE_LABELS[t]).filter(Boolean).join('; ') + '.';

  const deviceInfo = `Gerät ${deviceNum} ist ${connected ? 'verbunden und einsatzbereit' : 'NICHT verbunden'}.`
    + (desc ? ` Beschreibung/Einsatzbereich: ${desc}` : '');

  const stateNote = `Aktueller Zustand GERADE JETZT: low ${state.low}, high ${state.high}, ${state.bpm} Hübe/Minute, Art "${state.texture}". Der erste Abschnitt unten baut darauf auf wie eine Fortsetzung, nicht wie ein Neustart.`;

  const relevantLog = recentMotionLog.filter(e => e.device === deviceNum);
  let recentText = '';
  if (relevantLog.length) {
    recentText = `\nDeine letzten Werte für dieses Gerät (älteste zuerst): ` +
      relevantLog.map(e => `${e.low}-${e.high} @ ${e.bpm} (${e.texture})`).join(', ') + '.';

    // Continuity and monotony sit close together, so rather than always asking
    // for one or the other, this checks whether the values have actually been
    // sitting still and only then pushes for a change.
    const recent = relevantLog.slice(-4);
    if (recent.length >= 3) {
      const spread = (key) => Math.max(...recent.map(e => e[key])) - Math.min(...recent.map(e => e[key]));
      if (spread('bpm') < 12 && spread('low') < 90 && spread('high') < 90) {
        recentText += ` Diese Werte stehen seit mehreren Abschnitten praktisch still. Bring jetzt bewusst Bewegung hinein: verschiebe die Strecke, ändere die Hublänge oder das Tempo deutlich - passend dazu, was der Text beschreibt.`;
      }
    }
  }

  // Pieces carry their role, so the motion step can treat an action line and a
  // spoken line differently instead of averaging them into one guess.
  const narratorOn = localStorage.getItem('companion_narratorEnabled') === 'true';
  const numberedText = pieces.map((p, i) =>
    narratorOn
      ? `${i + 1}. [${p.role === 'narrator' ? 'HANDLUNG' : 'GESPROCHEN'}] ${p.text}`
      : `${i + 1}. ${p.text}`
  ).join('\n');

  const roleNote = narratorOn
    ? `
Zwei Arten von Abschnitten:
- [HANDLUNG] beschreibt, was körperlich gerade geschieht. Lies daraus direkt Strecke und Tempo ab.
- [GESPROCHEN] ist reine Rede. Die Bewegung läuft dort weiter, statt einzufrieren: übernimm die Werte des vorherigen Abschnitts als Ausgangspunkt und führe sie leicht fort - etwas schneller, etwas weiter oben, je nachdem wohin die Szene geht. Deutlich ändern nur, wenn die Rede selbst eine Änderung ankündigt.`
    : '';

  return `Du steuerst NUR Gerät ${deviceNum} (nicht irgendein anderes Gerät), passend zu einem bereits geschriebenen Antworttext. Deine einzige Aufgabe: für JEDEN nummerierten Textabschnitt unten genau EIN Bewegungsobjekt für DIESES eine Gerät zurückgeben.

${deviceInfo}
${stateNote}${recentText}${roleNote}

So beschreibst du eine Bewegung - in konkreten physikalischen Werten, nicht in Stimmungen:
- "low": unterer Umkehrpunkt auf der Strecke, 0 = ganz unten, 999 = ganz oben
- "high": oberer Umkehrpunkt, immer größer als low
- "bpm": vollständige Hübe pro Minute, 0 bis 230. Über etwa 160 wird es nur mit kurzen Hüben wirklich so schnell - lange Hübe bremst das Gerät von selbst
- "texture": Art der Bewegung

low und high zusammen beschreiben BEIDES: wie lang der Hub ist (Abstand) und WO auf der Strecke er stattfindet (Lage). "Nur ganz oben" ist also ein kurzer Abstand weit oben, z.B. 720-900. "Über die ganze Länge" ist 60-940.

${textureLegend}

${MOTION_PRIORITY}${vocabBlock('json')}

RICHTUNGSWÖRTER sind verbindlich: "hoch", "rauf", "Spitze", "Eichel" = oben (hohe Zahlen, etwa 700-990); "runter", "Schaft", "Ansatz", "Eier", "ganz tief" = unten (etwa 10-350); "langsam" = bpm unter 35. Nennt ein Abschnitt beides nacheinander ("hoch … und wieder runter"), wähle einen langen Hub über beide Bereiche.

Beispiele zur Kalibrierung (so übersetzt du Text in Werte):
- "fährt langsam über die ganze Länge nach unten und wieder hoch" -> {"low": 60, "high": 940, "bpm": 22, "texture": "smooth"}
- "kurze schnelle Bewegungen nur ganz oben" -> {"low": 720, "high": 900, "bpm": 95, "texture": "smooth"}
- "wird allmählich schneller" -> gleiche Strecke wie vorher, bpm deutlich höher als der aktuelle Wert
- "ein festes, gleichmäßiges Stoßen" -> {"low": 250, "high": 780, "bpm": 65, "texture": "pulse"}
- "hält kurz inne" -> {"low": 400, "high": 600, "bpm": 0, "texture": "hold"}
- "lässt ganz locker, alles kommt zur Ruhe" -> {"low": 400, "high": 600, "bpm": 0, "texture": "stop"}

WICHTIG - "stop" ist die Ausnahme, nicht der Normalfall: Sobald die Szene läuft, bewegt sich das Gerät. Wähle "stop" oder bpm 0 NUR, wenn der Text ausdrücklich beschreibt, dass alles zur Ruhe kommt oder aufhört. Wenn ein Abschnitt einen anderen Körperbereich betrifft oder nur Rede enthält, läuft die bisherige Bewegung ruhig weiter - übernimm dann die vorherigen Werte, aber nicht "stop". Steht am Anfang noch gar keine Bewegung, beginne mit einer ruhigen Grundbewegung (etwa 250-750 bei 18-25), sobald die Szene in Gang kommt.

WICHTIG - Entwicklung über die Abschnitte: Gib nicht mehrmals hintereinander praktisch dieselben Werte zurück. Zwischen zwei aufeinanderfolgenden Abschnitten soll sich mindestens eine Größe erkennbar verändern - das Tempo, die Hublänge oder die Lage auf der Strecke. Sagt der Text selbst nichts über eine Änderung, wähle eine, die zur Situation passt und die Richtung fortführt, in die es ohnehin geht: etwas mehr Tempo, ein kürzerer Hub, eine Verschiebung nach oben. Ein Rückschritt zu ruhigeren Werten ist ebenfalls erlaubt und oft wirkungsvoller als ständiges Steigern - aber er sollte bewusst gesetzt sein, nicht zufällig. Nur wenn der Text ausdrücklich Stillstand beschreibt (innehalten, verharren), dürfen die Werte gleich bleiben.

WICHTIG - Relevanz prüfen: Beurteile für jeden Abschnitt, ob der Text überhaupt eine Handlung im Einsatzbereich DIESES Geräts beschreibt (siehe Beschreibung oben). Wenn ein Abschnitt sich erkennbar auf einen ANDEREN Körperbereich bezieht oder inhaltlich nichts mit diesem Gerät zu tun hat, übernimm die Werte des vorherigen Abschnitts, statt zu raten.
${ARC_GUIDE}

Antworte AUSSCHLIESSLICH mit einem JSON-Array, ohne Markdown, mit GENAU ${pieces.length} Objekten in exakt dieser Reihenfolge. Deine gesamte Antwort MUSS mit "[" beginnen und mit "]" enden - kein einleitender Satz, keine Erklärung, nur das Array:
[
  {"low": 0-999, "high": 0-999, "bpm": 0-230, "texture": "${textureEnum}"}
]

Textabschnitte:
${numberedText}`;
}

// Even with the instruction above, models fall back to repeating one object for
// every piece whenever the text doesn't spell out a change. Left alone that
// produces long dead stretches where the device does exactly one thing while
// the scene moves on. Rather than randomising - which would feel arbitrary -
// this continues the direction the values were already heading, so the added
// change still reads as part of the same arc.
// A scene that opens with touching elsewhere leaves the device at a standstill,
// and because every later segment is told to carry the previous values forward,
// the standstill carries forward too - the device then never starts at all.
// This is exactly what happened in testing: every single segment came back as
// "stop". Once a scene is under way, complete stillness has to be something the
// text actually asked for.
function ensureMotionStarts(motions) {
  if (!Array.isArray(motions) || !motions.length) return motions;
  const sceneRunning = history.some(m => m.role === 'assistant');
  if (!sceneRunning) return motions;

  const allIdle = motions.every(m => !m || m.texture === 'stop' || !(Number(m.bpm) > 0));
  if (!allIdle) return motions;

  // Only the last segment is lifted: if the text really was winding down, the
  // earlier segments still read as calm, and one gentle baseline at the end is
  // easier to live with than a device that silently does nothing.
  const out = motions.map(m => Object.assign({}, m));
  out[out.length - 1] = { low: 250, high: 750, bpm: 20, texture: 'smooth' };
  return out;
}

function addVariation(motions, deviceNum) {
  if (!Array.isArray(motions) || !motions.length) return motions;

  const log = recentMotionLog.filter(e => e.device === deviceNum);
  const last = log[log.length - 1];
  const recent = log.slice(-5);
  const num = (v, fallback) => (typeof v === 'number' && isFinite(v)) ? v : fallback;

  // Which way to nudge. Reading the direction purely from the past trend turned
  // out to be a one-way ratchet: once things were rising, every reply pushed
  // them higher until everything sat at the ceiling and stayed there. The band
  // edges now win over the trend, so the movement can come back down.
  const HIGH_BAND = 115, LOW_BAND = 30;
  let dir = 1;
  if (last) {
    if (last.bpm >= HIGH_BAND) dir = -1;
    else if (last.bpm <= LOW_BAND) dir = 1;
    else if (log.length >= 2) dir = last.bpm >= log[0].bpm ? 1 : -1;
  }

  // Sustained full throttle stops registering as intense and just becomes the
  // new normal. If the last few segments have all sat near the top, the arc is
  // deliberately pulled back so there is somewhere left to build to.
  const plateau = recent.length >= 4
    && recent.filter(e => e.bpm >= MOTION_LIMITS.maxBpm * 0.85).length >= 4;

  const out = [];

  for (let i = 0; i < motions.length; i++) {
    const raw = motions[i];
    const cur = Object.assign({}, raw);
    const movable = cur.texture !== 'hold' && cur.texture !== 'stop';

    if (i === 0 && plateau && movable) {
      // One clear step back: slower, and the stroke opens up again rather than
      // staying short and pinned at one end.
      cur.bpm = Math.round(num(raw.bpm, 120) * 0.55);
      const mid = (num(raw.low, 350) + num(raw.high, 650)) / 2;
      const half = Math.max(200, (num(raw.high, 650) - num(raw.low, 350)));
      cur.low = Math.max(0, Math.round(mid - half));
      cur.high = Math.min(999, Math.round(mid + half));
      dir = -1;
      out.push(cur);
      continue;
    }

    if (i === 0) { out.push(cur); continue; }

    const rawPrev = motions[i - 1];
    const still = cur.texture === rawPrev.texture
      && Math.abs(num(raw.bpm, 0) - num(rawPrev.bpm, 0)) < 5
      && Math.abs(num(raw.low, 0) - num(rawPrev.low, 0)) < 40
      && Math.abs(num(raw.high, 0) - num(rawPrev.high, 0)) < 40;

    // Gleiche Werte über mehrere Abschnitte heißen bei einem brauchbaren Modell
    // "so weitermachen". Früher wurde daraus eine Rampe: Tempo und Hublage
    // wanderten Abschnitt für Abschnitt in dieselbe Richtung, bis alles am
    // oberen Anschlag klebte. Die Hublage bedeutet aber etwas Körperliches -
    // Basis oder Spitze - und bleibt deshalb, wie das Modell sie gewählt hat.
    // Das Tempo schwankt nur noch leicht um den gewählten Wert, abwechselnd nach
    // oben und unten, ohne sich aufzusummieren.
    if (still && movable) {
      const swing = 3 + Math.round(Math.random() * 5);           // 3..8
      const sign = (i % 2 === 1) ? 1 : -1;
      cur.bpm = Math.max(0, Math.min(MOTION_LIMITS.maxBpm, Math.round(num(raw.bpm, 40) + sign * swing)));
    }
    out.push(cur);
  }
  return out;
}

// 5.47 (W-47): Kam auf die Frage nach der Bewegung etwas Unlesbares, wird genau einmal neu gefragt - vorher blieb das Gerät dann einfach
// bei der alten Bewegung. Fehler des Anbieters (Netz, Guthaben, Schlüssel) lösen keine zweite Anfrage aus.
async function motionJson(ask, alive, num) {
  for (let k = 0; ; k++) {
    const raw = await ask(); let err = null;
    try { const j = extractJson(raw); if (Array.isArray(j) && j.length) return j; } catch (e) { err = e; }
    if (k || !alive()) { if (err) throw err; return null; }
    logEvent('msg', { role: 'system', text: `Bewegung Gerät ${num}: Antwort war nicht lesbar - ich frage einmal nach.` });
  }
}

function extractJson(raw) {
  if (!raw || !String(raw).trim()) throw new Error('Das Modell hat nichts zurückgegeben.');
  let clean = String(raw).replace(/```json|```/g, '').trim();
  // The model sometimes wraps the JSON in a sentence or two despite instructions
  // not to. Pull out just the array/object portion instead of failing outright.
  const arrayMatch = clean.match(/\[[\s\S]*\]/);
  const objectMatch = clean.match(/\{[\s\S]*\}/);
  if (arrayMatch && (!objectMatch || clean.indexOf(arrayMatch[0]) <= clean.indexOf(objectMatch[0]))) {
    clean = arrayMatch[0];
  } else if (objectMatch) {
    clean = objectMatch[0];
  }
  return JSON.parse(clean);
}

// Liest die Fehlermeldung einer Anbieterantwort, egal ob JSON oder HTML.
async function apiErrorText(res) {
  let raw = '';
  try { raw = await res.text(); } catch (e) { quietErr(e); }
  try {
    const d = JSON.parse(raw);
    const e = d && d.error;
    if (e) return typeof e === 'string' ? e : (e.message || JSON.stringify(e)).slice(0, 300);
  } catch (e) { quietErr(e); }
  return res.statusText || (raw ? 'Server lieferte keine lesbare Fehlermeldung' : 'ohne Inhalt');
}

function modelUseLine() {
  const e = Object.entries(modelUse);
  return e.length ? e.map(([k, u]) => `${taskLabel(k)} ${u.answered || u.asked} (${u.n}×, ⌀ ${(u.ms / u.n / 1000).toFixed(1)} s)`).join(' · ') : 'noch keine Anfrage';
}
// 3.92: Abgeschaltete Venice-Modelle - lehnt Venice ein Modell als unbekannt ab, übernimmt der Nachfolger
// für den Rest der Sitzung (steht im Protokoll). So bleibt die App nicht stumm, wenn Venice wieder etwas abschaltet.
const VENICE_SUCCESSOR = { 'gemma-4-uncensored': 'glm-5-3-flash-uncensored', 'deepseek-v4-1-flash': 'deepseek-v4-1-flash-1017', 'glm-5-3-flash-uncensored': 'venice-uncensored-1-2', 'deepseek-v4-1-flash-1017': 'glm-5-3-flash-uncensored', 'venice-uncensored-1-2': 'venice-uncensored-role-play' };
const veniceSwapped = {};
const modelUse = {};   // Aufgabe -> { asked, answered, n, ms }
function noteModelUse(task, asked, answered, ms) {
  const k = task || 'chat', u = modelUse[k] || (modelUse[k] = { asked: '', answered: '', n: 0, ms: 0 });
  const changed = u.asked !== asked || u.answered !== answered;
  u.asked = asked; u.answered = answered; u.n++; u.ms += ms;
  if (changed) logEvent('msg', { role: 'system', text: `🧠 Modell für ${taskLabel(k)}: ${asked}${answered && answered !== asked ? ' (geantwortet hat: ' + answered + ')' : ''} · ${(ms / 1000).toFixed(1)} s` });
}
// 5.43: Bricht eine Antwort an der Längengrenze ab, wurde der halbe Satz mit vorgelesen. Jetzt endet sie mit dem letzten
// ganzen Satz; ein angefangener Geräte-Befehl oder eine offene Klammer fällt weg. Bliebe zu wenig übrig, endet sie mit „…".
function trimCutReply(text) {
  let t = String(text || '').trim();
  const dev = t.lastIndexOf('<<'); if (dev >= 0 && t.indexOf('>>', dev) < 0) t = t.slice(0, dev).trim();
  const br = t.lastIndexOf('['); if (br >= 0 && t.indexOf(']', br) < 0) t = t.slice(0, br).trim();
  if (!t) return String(text || '').trim();
  let end = 0;
  for (const m of t.matchAll(/[.!?…]+["'“”»)*]*(?=\s|$)|>>(?=\s|$)/g)) end = m.index + m[0].length;
  if (end === t.length) return t;
  return end >= t.length * 0.4 ? t.slice(0, end) : t.replace(/[\s,;:–-]+$/, '') + ' …';
}
async function callOpenAiCompatible(systemPrompt, endpoint, apiKeyStorageKey, modelStorageKey, defaultModel, extraBody, messages, temperature, maxTokens, modelOverride, timeoutMs, taskName, onDelta) {
  const apiKey = apiKeyFor(apiKeyStorageKey);
  if (!apiKey) throw new Error('Kein API-Schlüssel eingetragen.');
  let model = modelOverride || modelFor(modelStorageKey) || defaultModel;
  const isVenice = /api\.venice\.ai/.test(endpoint);
  for (let i = 0; i < 4 && isVenice && veniceSwapped[model]; i++) model = veniceSwapped[model];
  const t0 = Date.now();
  // 4.80: Etikett für die Kostenaufstellung (geht nicht an den Server, nur an den Zähler in fetch)
  const { __spend, __trim, ...extraSend } = extraBody || {};
  extraBody = extraSend;
  let res = await fetchWithRetry(endpoint, {
    timeoutMs, spendTag: __spend || taskName || 'chat',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + apiKey
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'system', content: systemPrompt }, ...toApiMessages(messages || history, 'openai')],
      max_tokens: maxTokens || 800,
      temperature: temperature ?? 1,
      ...(extraBody || {}),
      // 4.09: Mit onDelta kommt die Antwort Stück für Stück - der erste Satz kann schon gesprochen werden
      ...(onDelta ? { stream: true } : {})
    })
  });
  if (!res.ok) {
    const errText = await apiErrorText(res);
    const next = isVenice && VENICE_SUCCESSOR[model];
    if (next && [400, 404, 410, 422].includes(res.status) && /model|not found|unknown|does not exist|retired|deprecat|invalid/i.test(errText)) {
      // 5.59: Lehnt Venice nur den Inhalt dieser einen Anfrage ab, bleibt das eingestellte Modell für alles Weitere
      // (vorher sprach danach die ganze Sitzung ein anderes)
      const inhalt = /content policy|violates/i.test(errText);
      if (!inhalt) veniceSwapped[model] = next;
      logEvent('msg', { role: 'system', text: `🧠 Venice lehnt ${model} ab (${res.status}: ${String(errText).slice(0, 120)}) - nehme ${inhalt ? 'nur für diese Anfrage' : 'ab jetzt'} ${next}.` });
      return callOpenAiCompatible(systemPrompt, endpoint, apiKeyStorageKey, modelStorageKey, defaultModel, Object.assign({ __spend, __trim }, extraBody), messages, temperature, maxTokens, next, timeoutMs, taskName, onDelta);
    }
    throw new Error(`${res.status}: ${errText}`);
  }
  const data = (onDelta && res.body && /event-stream/i.test(res.headers.get('content-type') || ''))
    ? await readChatStream(res, onDelta)
    : await res.json();
  if (data.error) throw new Error(data.error.message || JSON.stringify(data.error));
  try { noteModelUse(taskName, model, data.model || '', Date.now() - t0); } catch (e) { quietErr(e); }

  const choice = data.choices && data.choices[0];
  const message = choice && choice.message;
  let content = message ? message.content : '';
  // Some providers return the content as an array of parts rather than a string.
  if (Array.isArray(content)) content = content.map(c => (c && c.text) || '').join('');
  content = (content || '').trim();

  // Abgeschnitten, aber nicht leer: das Ergebnis ist brauchbar, endet aber
  // womöglich mitten im Satz. Kein Fehler - aber ins Protokoll, damit man
  // sieht, dass das Budget für diese Aufgabe zu knapp ist.
  if (content && choice && choice.finish_reason === 'length') {
    logEvent('msg', { role: 'system', text: `Antwort an der Token-Grenze abgeschnitten (Budget ${maxTokens})${__trim ? ' - endet jetzt mit dem letzten ganzen Satz' : ''}.` });
    if (__trim) content = trimCutReply(content);
  }

  if (!content) {
    // Reasoning models spend part of the budget on internal thinking before
    // they write anything. When the budget runs out first, the reply comes back
    // empty and perfectly valid - which is why this used to surface as a
    // confusing "empty prompt" error somewhere far away from the cause.
    const reason = choice && choice.finish_reason;
    const err = new Error(reason === 'length'
      ? 'Das Modell hat die Token-Grenze erreicht, bevor es antworten konnte.'
      : 'Das Modell hat eine leere Antwort geliefert.');
    // Marked so the layer above can simply try again with more room instead of
    // surfacing a failure the user can do nothing about.
    err.code = 'budget';
    throw err;
  }
  return content;
}

function streamReplyOn() { return localStorage.getItem('companion_streamReply') !== 'false'; }
// 4.09: Gestreamte Antwort lesen (Server-Sent Events). onDelta bekommt den bisherigen Text ohne Denk-Teil.
// Ergebnis hat dieselbe Form wie die normale Antwort, damit alles danach gleich bleibt.
async function readChatStream(res, onDelta) {
  const rd = res.body.getReader(), dec = new TextDecoder();
  let buf = '', content = '', finish = null, model = '';
  const visible = t => /<think>(?![\s\S]*<\/think>)/.test(t) ? '' : t.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/^\s+/, '');
  for (;;) {
    let idle;
    const step = await Promise.race([rd.read(), new Promise(r => { idle = setTimeout(() => r({ stalled: true }), 30000); })]);
    clearTimeout(idle);
    if (step.stalled) { try { rd.cancel(); } catch (e) { quietErr(e); } throw new Error('Die Antwort kam ins Stocken (30 s ohne Daten) - abgebrochen.'); }
    if (step.done) break;
    buf += dec.decode(step.value, { stream: true });
    let k;
    while ((k = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, k).trim(); buf = buf.slice(k + 1);
      if (!line.startsWith('data:')) continue;
      const d = line.slice(5).trim();
      if (!d || d === '[DONE]') continue;
      let j; try { j = JSON.parse(d); } catch (e) { continue; }
      if (j.error) throw new Error(j.error.message || JSON.stringify(j.error));
      if (j.model) model = j.model;
      const c = j.choices && j.choices[0];
      if (!c) continue;
      let t = c.delta && c.delta.content;
      if (Array.isArray(t)) t = t.map(x => (x && x.text) || '').join('');
      if (t) { content += t; try { onDelta(visible(content)); } catch (e) { quietErr(e); } }
      if (c.finish_reason) finish = c.finish_reason;
    }
  }
  return { model, choices: [{ message: { content: content.replace(/<think>[\s\S]*?<\/think>/g, '') }, finish_reason: finish }] };
}

// Routes to whichever provider is currently selected. `opts.persona` marks the
// calls that produce prose; the motion step must never carry a character,
// because it has to return bare JSON. `opts.task` picks the model and the
// budget - see TASKS above.
// Die drei Aufgaben stellen verschiedene Ansprüche, und ein Modell, das für
// eine davon richtig ist, ist für die anderen meist zu teuer oder zu schwach.
// Deshalb darf jede ihr eigenes Modell und ihr eigenes Budget haben.
const TASKS = [
  { id: 'chat', label: 'Gespräch',
    hint: 'Schreibt die Zeilen der Figuren. Braucht gutes Deutsch, Figurentreue und Formattreue - kein Nachdenken. Hier entstehen fast alle Kosten, also lohnt sich hier ein günstiges Modell am meisten.',
    tip: 'Zum Ausprobieren (je Abend eins): ① glm-5-3-flash-uncensored (jetzt), ② venice-uncensored-role-play (Rollenspiel-Spezialist), ③ deepseek-v4-1-flash-1017-uncensored. Achte auf Fantasiewörter, Tempo und ob die Figur nach sich selbst klingt.' },
  { id: 'motion', label: 'Bewegung',
    hint: 'Übersetzt den Text in Bewegungswerte. Festes JSON-Schema, kein Nachdenken nötig - aber ein sehr kleines Modell bricht das Format.',
    tip: 'Zum Ausprobieren: ① deepseek-v4-1-flash-1017 (jetzt), ② deepseek-v4-1-flash-1017-uncensored, ③ venice-uncensored-1-2. Wenn die Meldung „Bewegungssteuerung Gerät 1" auftaucht, eine Stufe größer wählen.' },
  { id: 'vision', label: 'Bilder verstehen',
    hint: 'Schaut sich Bilder an: Figur aus Zeichnung, Beschreibung aus Foto. Muss Bilder verstehen können - die meisten Gesprächsmodelle können das nicht und antworten dann mit der leeren Vorlage.',
    tip: 'Leer lassen = glm-5-3-flash-uncensored (sieht Bilder und ist unzensiert). Oben stehen die unzensierten Bildmodelle. Beim Ableiten aus dem Profilbild probiert die App bei Ablehnung von selbst die nächsten.' },
  { id: 'draft', label: 'Entwurf',
    hint: 'Erfindet Figuren und Szenen. Längere Ausgabe, strenges JSON, läuft aber selten - hier darf das stärkere Modell stehen.',
    tip: 'Gut geeignet: das größte Modell, das du bezahlen magst, etwa z-ai-glm-5-3 oder qwen-3-8-2-4t-a95b. Bei einem Reasoning-Modell den Haken unten setzen.' },
];

// Der Aufschlag deckt ab, was ein Reasoning-Modell vor dem ersten geschriebenen
// Wort verbraucht. Er kommt nur dazu, wenn für die Aufgabe ein solches Modell
// eingetragen ist - sonst zahlst du für Spielraum, den niemand nutzt.
const REASONING_HEADROOM = 1200;

function taskModelName(task) {
  const set = (localStorage.getItem('companion_taskModel_' + task) || '').trim();
  if (!set && task === 'vision' && (localStorage.getItem('companion_llmProvider') || '') === 'venice') {
    // Sieht das Gesprächsmodell selbst Bilder, nimm es (gleiche Offenheit wie im Gespräch) - sonst mistral
    try { if (chatModelSeesImages() === true) return chatModelId(); } catch (e) { quietErr(e); }
    return 'glm-5-3-flash-uncensored';
  }
  return set;
}
// Ob das für eine Aufgabe eingetragene Modell laut Venice-Modellliste
// nachdenkt. Dann gibt es den Aufschlag auch ohne Haken - sonst läuft ein Modell
// wie qwen-3-8 mit 2.000 Token leer, bevor es ein Wort schreibt.
function taskModelReasons(task) {
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  if (provider !== 'venice' || typeof veniceModelCache === 'undefined') return false;
  const id = taskModelName(task) || modelFor('companion_model_venice') || '';
  const m = veniceModelCache.find(x => x.id === id);
  const caps = (m && m.model_spec && m.model_spec.capabilities) || {};
  return caps.supportsReasoning === true;
}

function taskThinks(task) {
  return localStorage.getItem('companion_taskThinks_' + task) === 'true';
}
function taskBudget(task, automatic) {
  const set = parseInt(localStorage.getItem('companion_taskBudget_' + task) || '', 10);
  const base = (isFinite(set) && set > 0) ? set : automatic;
  return Math.max(200, base) + ((taskThinks(task) || taskModelReasons(task)) ? REASONING_HEADROOM * 2 : 0);
}
function taskLabel(task) {
  const entry = TASKS.find(t => t.id === task);
  return entry ? entry.label : task;
}

// Früher wurde das Budget bei einer leeren Antwort selbsttätig verdoppelt und
// die Anfrage bis zu dreimal wiederholt. Jeder dieser Anläufe wird beim
// Anbieter voll berechnet - ein Fehlschlag kostete damit mehr als eine
// gelungene Antwort, und niemand bekam zu sehen, warum. Jetzt gibt es einen
// Versuch und eine Meldung, die sagt, was zu tun ist.
// Ein Foto geht nur mit der Nachricht mit, zu der es gehört. Danach steht im
// Verlauf nur noch ein Vermerk - sonst würde das Bild bei jeder weiteren
// Anfrage erneut geschickt und bezahlt, und die Figuren kämen nicht davon los.
function toApiMessages(list, flavor) {
  let lastUser = -1;
  list.forEach((m, k) => { if (m.role === 'user') lastUser = k; });
  return list.map((m, k) => {
    const imgs = Array.isArray(m.images) && m.images.length ? m.images : (m.image ? [m.image] : []);
    if (!imgs.length) return { role: m.role, content: m.content };
    const text = m.content || 'Schau mal.';
    if (k !== lastUser) return { role: m.role, content: text + ' (Dazu hatte ich ein Foto geschickt.)' };
    const parts = imgs.map(u => {
      const mime = u.slice(5, u.indexOf(';')), data = u.split(',')[1];
      return flavor === 'anthropic' ? { type: 'image', source: { type: 'base64', media_type: mime, data } } : { type: 'image_url', image_url: { url: u } };
    });
    return flavor === 'anthropic'
      ? { role: m.role, content: parts.concat([{ type: 'text', text }]) }
      : { role: m.role, content: [{ type: 'text', text }].concat(parts) };
  });
}

// 4.87: Modelle, die laut Venice keine Bilder annehmen („At most 0 image(s)“) - gilt für diese Sitzung
// 4.88: dauerhaft gemerkt - venice-uncensored-role-play lehnte im Bericht vom 6.12. Bilder ab, obwohl die Modellliste es anders sagt
const BLIND_MODELS = new Set(['venice-uncensored-role-play'].concat((() => { try { return JSON.parse(localStorage.getItem('companion_blindModels') || '[]'); } catch (e) { return []; } })()));
const VISION_FALLBACK = 'glm-5-3-flash-uncensored';
function blindModelAdd(id) { if (!id) return; BLIND_MODELS.add(id); try { safeSet('companion_blindModels', JSON.stringify([...BLIND_MODELS].slice(-20))); } catch (e) { quietErr(e); } }
async function callProvider(provider, systemPrompt, messages, temperature, maxTokens, opts) {
  const task = (opts && opts.task) || 'chat';
  const hasImg = Array.isArray(messages) && messages.some(m => m && (m.image || (Array.isArray(m.images) && m.images.length)));
  // 4.87: Kann das eingestellte Modell keine Bilder, gleich das bewährte sehende Modell nehmen
  if (hasImg && provider === 'venice') {
    const want = (opts && opts.model) || taskModelName(task) || '';
    if (want && BLIND_MODELS.has(want)) opts = Object.assign({}, opts, { model: VISION_FALLBACK });
  }
  try {
    return await callProviderOnce(provider, systemPrompt, messages, temperature, maxTokens || 800, opts);
  } catch (err) {
    const used = (opts && opts.model) || taskModelName(task) || '';
    if (hasImg && provider === 'venice' && /at most 0 image|does not support (image|vision)|image input.*not supported/i.test(String(err && err.message)) && used !== VISION_FALLBACK) {
      blindModelAdd(used);
      logEvent('msg', { role: 'system', text: `Bilder verstehen: ${used || 'das eingestellte Modell'} sieht keine Bilder - nehme ${VISION_FALLBACK}. Tipp: unter Einstellungen → Modelle bei „Bilder verstehen" leer lassen.` });
      return await callProviderOnce(provider, systemPrompt, messages, temperature, maxTokens || 800, Object.assign({}, opts, { model: VISION_FALLBACK }));
    }
    if (!err || err.code !== 'budget') throw err;
    const advice = taskThinks(task)
      ? 'Erhöhe das Budget für diese Aufgabe in den Einstellungen, oder trag dort ein Modell ohne Reasoning ein.'
      : 'Erhöhe das Budget für diese Aufgabe in den Einstellungen. Denkt das Modell vor dem Antworten nach, setz zusätzlich den Haken „Denkt vor".';
    throw new Error(`${taskLabel(task)}: ${err.message} (Budget ${maxTokens || 800} Token`
      + `${taskModelName(task) ? ', Modell ' + taskModelName(task) : ''}) ${advice}`);
  }
}

// 4.84: Fürs Protokoll - welche Teile die Anweisung an die KI diesmal hatte. Erkannt an den
// Überschriften in GROSSBUCHSTABEN (HÖRSPIEL, HANDLUNGSBOGEN, BESETZUNG ÄNDERT SICH …).
function promptBlocks(sp) {
  const seen = new Set();
  for (const m of String(sp || '').matchAll(/(?:^|\n)\s*([A-ZÄÖÜ][A-ZÄÖÜ0-9][A-ZÄÖÜ0-9 \-–\/&]{2,44}?)\s*(?=[:(]|\s-\s)/g)) {
    const h = m[1].trim(); if (h.length >= 4 && /[A-ZÄÖÜ]{4}/.test(h)) seen.add(h);
  }
  return [...seen].slice(0, 25);
}
function whyLog(text) { try { logEvent('why', { text }); } catch (e) { quietErr(e); } }
async function callProviderOnce(provider, systemPrompt, messages, temperature, maxTokens, opts) {
  try {
    const t = (opts && opts.task) || 'chat', spend = (opts && opts.spend) || '';
    if (t === 'chat' && !spend) {
      const bl = promptBlocks(systemPrompt);
      whyLog(`Anfrage ${(opts && opts.wofuer) || 'Gespräch'}: Modell ${(opts && opts.model) || taskModelName('chat') || modelFor('companion_model_venice') || '(Standard)'}, Temperatur ${Math.round(temperature * 100) / 100}, höchstens ${maxTokens} Token, Anweisung ${Math.round(String(systemPrompt || '').length / 100) / 10}k Zeichen, ${(messages || (typeof history !== 'undefined' ? history : [])).length} Nachrichten im Verlauf${bl.length ? '; aktive Teile: ' + bl.join(' · ') : ''}`);
    }
  } catch (e) { quietErr(e); }
  // 3.86: Sprache Englisch - alles, was Til liest oder hört, auf Englisch; die deutschen Anweisungen bleiben intern
  if (localStorage.getItem('companion_lang') === 'en' && !(opts && opts.noLang) && typeof systemPrompt === 'string') systemPrompt += LANG_EN_SUFFIX;
  const override = (opts && opts.model) || taskModelName((opts && opts.task) || 'chat');
  // Entwürfe dürfen dauern - ein großes Denkmodell braucht für Szene samt
  // Besetzung leicht mehr als zwei Minuten. Gespräch und Bewegung bleiben kurz.
  const timeoutMs = (opts && opts.task) === 'draft' ? 300000 : undefined;
  // 3.96: einziger Anbieter ist Venice - früher gab es hier Anthropic, OpenAI, DeepSeek und OpenRouter.
  {
    // Hybride Modelle wie DeepSeek V4 Flash denken standardmäßig nach, auch
    // wenn niemand das braucht - bei der Bewegung verbrauchten sie so das ganze
    // Budget, bevor ein Zeichen JSON kam. Venice kann das Nachdenken abschalten.
    // Nur wo "Denkt vor" angehakt ist, darf das Modell denken.
    const thinks = taskThinks((opts && opts.task) || 'chat');
    const veniceParams = { disable_thinking: !thinks, strip_thinking_response: true };
    if (els.veniceOwnPromptOnly.checked) veniceParams.include_venice_system_prompt = false;
    // 5.04: min_p schneidet sehr unwahrscheinliche Wörter ab (Forschungsbericht: Ursache für Fantasiewörter und
    // englische Einsprengsel bei Temperatur 0,8 ohne Abschneiden). Wiederholungsstrafen bleiben aus - sie verstümmeln Wortteile.
    const mp = parseFloat(localStorage.getItem('companion_minP') || '0.05');
    const veniceExtra = { venice_parameters: veniceParams, __spend: (opts && opts.spend) || '', __trim: !!(opts && opts.persona && (opts.task || 'chat') === 'chat'), ...(mp > 0 ? { min_p: Math.min(0.3, mp) } : {}) };
    return callOpenAiCompatible(systemPrompt, 'https://api.venice.ai/api/v1/chat/completions',
      'companion_apiKey_venice', 'companion_model_venice', 'venice-uncensored', veniceExtra, messages, temperature, maxTokens, override, timeoutMs, (opts && opts.task) || 'chat', (opts && opts.onDelta) || null);
  }
}

// Splits a text into sentence-sized pieces (~max chars each) for pacing -
// used to both drive the beat-by-beat speech/motion loop and to build the
// numbered list sent to the motion-derivation step.
function splitIntoPieces(text, maxChars, firstMax) {
  const sentences = text.match(/[^.!?]+[.!?]*\s*/g) || [text];
  const pieces = [];
  let group = '';
  for (const s of sentences) {
    const limit = pieces.length === 0 && firstMax ? firstMax : maxChars;
    if ((group + s).length > limit && group) { pieces.push(group.trim()); group = s; }
    else { group += s; }
  }
  if (group.trim()) pieces.push(group.trim());
  return pieces.length ? pieces : [text];
}

// Separates the two levels of the reply. Anything inside *asterisks* is action
// described by the narrator; everything else is the character speaking. Falls
// back to a single character segment when the model didn't use the format at
// all, so a missing marker degrades to the old behaviour instead of breaking.
function splitIntoSegments(text) {
  const segments = [];
  const re = /\*([^*]+)\*/g;
  let lastIndex = 0, match;
  while ((match = re.exec(text)) !== null) {
    const spoken = text.slice(lastIndex, match.index).trim();
    if (spoken) segments.push({ role: 'character', text: spoken });
    const action = match[1].trim();
    if (action) segments.push({ role: 'narrator', text: action });
    lastIndex = re.lastIndex;
  }
  const tail = text.slice(lastIndex).trim();
  if (tail) segments.push({ role: 'character', text: tail });
  return segments.length ? segments : [{ role: 'character', text: text.trim() }];
}

// Same pacing split as before, but each resulting piece remembers which voice
// should read it and whether it counts as action for the motion step.
function splitSegmentsIntoPieces(segments, maxChars, firstMax) {
  const pieces = [];
  segments.forEach((seg, segIndex) => {
    // A marker belongs to its whole line, so every piece cut from that line
    // carries it - the movement should not change mid-sentence.
    // Die Marker-Positionen werden auf die Stücke umgerechnet, in die die Zeile
    // zerlegt wird - ein Marker mitten im zweiten Satz gehört zum zweiten Stück.
    const parts = splitIntoPieces(seg.text, maxChars, segIndex === 0 ? firstMax : 0);
    let from = 0;
    parts.forEach((text, k) => {
      const start = Math.max(0, seg.text.indexOf(text, from));
      const end = start + text.length;
      from = end;
      const cues = (seg.cues || []).filter(c => (c.at >= start && c.at < end) || (k === parts.length - 1 && c.at >= end))
        .map(c => ({ at: Math.min(text.length, Math.max(0, c.at - start)), cue: c.cue }));
      const last = [...cues].reverse().map(c => cueSummary(c.cue)).find(Boolean) || null;
      pieces.push({ role: seg.role, text, motion: last, cues });
    });
  });
  return pieces;
}


// ---------- Auto-continue mode ----------
// Lets the character keep talking / advance the scene on its own,
// one line at a time, without the user needing to reply each time.
let autoPlaying = false;
let autoStepCount = 0;

// ======================= SPIELMODUS =======================
// Drei Spiele auf Basis des Live-Gesprächs: Durchhalte-Challenge, Duell der
// Figuren, Abenteuer mit Entscheidungen. Die App führt Zeit, Stufen, Züge und
// Abstimmung; die Figuren bekommen den Spielstand in jeder Antwort mit.
const game = {
  type: null, running: false, phase: 'play', startedAt: 0, durationMs: 0, difficulty: 'mittel',
  edgesAtStart: 0, level: 1, levels: 1, timer: null, choices: [],
  duel: { a: null, b: null, rounds: 2, turnMs: 60000, round: 1, turn: 0, turnStarted: 0, winner: null },
  tour: { entrants: [], next: [], stage: 1, out: [], history: [] },
};
function stageName(n) { return n <= 2 ? 'Finale' : n <= 4 ? 'Halbfinale' : n <= 8 ? 'Viertelfinale' : 'Runde'; }
// Nächstes Duell im Turnier ansetzen (oder Siegerin küren)
function nextTournamentMatch() {
  const t = game.tour;
  if (t.entrants.length < 2) {
    if (t.next.length === 1 && !t.entrants.length) { finishTournament(t.next[0]); return; }
    // neue Runde
    t.entrants = t.next.concat(t.entrants); t.next = []; t.stage++;
    if (t.entrants.length === 1) { finishTournament(t.entrants[0]); return; }
  }
  if (t.entrants.length === 1) { t.next.push(t.entrants.shift()); return nextTournamentMatch(); }   // Freilos
  const remaining = t.entrants.length + t.next.length;
  const a = t.entrants.shift(), b = t.entrants.shift();
  Object.assign(game.duel, { a, b, rounds: 1, round: 1, turn: 0, turnStarted: Date.now(), winner: null });
  game.phase = 'play';
  game.tour.stageLabel = stageName(remaining);
  addMsg('system', `🏆 ${game.tour.stageLabel}: ${a} gegen ${b}. ${a} beginnt.`);
  logEvent('msg', { role: 'system', text: `Turnier ${game.tour.stageLabel}: ${a} gegen ${b}` });
  startAutoForGame();
  renderGameHud();
}
function finishTournament(champion) {
  const t = game.tour;
  game.duel.winner = champion;
  game.phase = 'finale';
  releaseForced = true;
  if (inDanger) endEdge('Finale');
  const r = gameRecords(); r.tourWins = r.tourWins || {}; r.tourWins[champion] = (r.tourWins[champion] || 0) + 1; saveGameRecords(r);
  addMsg('system', `👑 ${champion} gewinnt das Turnier!`);
  // Alle merken es sich: ein Satz im Gedächtnis jeder Teilnehmerin.
  const date = new Date().toLocaleDateString('de-DE');
  aiCharacters().filter(c => !c.isNarrator && c.figureId && t.all.includes(c.name)).forEach(c => {
    const lost = t.history.find(h => h.loser === c.name);
    const line = c.name === champion
      ? `${date}: Hat das Turnier um Til gewonnen (${t.history.filter(h => h.winner === champion).map(h => 'gegen ' + h.loser).join(', ')}).`
      : `${date}: Hat im Turnier um Til gegen ${lost ? lost.winner : '?'} verloren. Siegerin wurde ${champion}.`;
    const prev = figureMemory(c.figureId);
    let full = (prev ? prev + '\n' : '') + line;
    // Vorne kürzen - sonst schnitt das Speichern das Neueste hinten ab
    if (full.length > 1750) full = full.slice(-1750).replace(/^[^\n]*\n/, '');
    setFigureMemory(c.figureId, full);
  });
  logEvent('msg', { role: 'system', text: 'Turnier: Siegerin ' + champion + ' - Gedächtnisse ergänzt.' });
  startAutoForGame();
  renderGameHud();
}
const GAME_LEVEL_MS = 120000;
const GAME_FLOORS = { sanft: [20, 90], mittel: [30, 140], hart: [45, 190] };
function fmtTime(ms) { const t = Math.max(0, Math.round(ms / 1000)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); }
function gameRecords() { try { return JSON.parse(localStorage.getItem('companion_gameRecords') || '{}'); } catch (e) { return {}; } }
function saveGameRecords(r) { safeSet('companion_gameRecords', JSON.stringify(r)); }
function duelists() { return aiCharacters().filter(c => !c.isNarrator).slice(0, 2).map(c => c.name); }

function updateGameOptions() {
  const t = els.gameSelect.value;
  const r = gameRecords();
  els.gameOptChallenge.style.display = t === 'challenge' ? '' : 'none';
  els.gameOptDuel.style.display = t === 'duel' ? '' : 'none';
  els.gameOptAdventure.style.display = t === 'adventure' ? '' : 'none';
  els.gameOptTournament.style.display = t === 'tournament' ? '' : 'none';
  els.gameOptDiscover.style.display = t === 'discover' ? '' : 'none';
  { const a = document.getElementById('gameOptDeadline');
    if (a) a.style.display = t === 'deadline' ? '' : 'none'; }
  // Geschätzte Dauer - mit allen Bereichen wird es schnell lang
  const ad = els.discAdaptive && els.discAdaptive.checked;
  const counts = { fig: ad ? Math.min(ADAPT_BUDGET, discFigureItems().length) : discFigureItems().length, voice: ad ? Math.min(ADAPT_BUDGET, discVoiceItems().length) : discVoiceItems().length };
  const nItems = [['dyn', els.discDyn], ['loc', els.discLoc], ['tempo', els.discTempo], ['fetish', els.discFetish], ['fig', els.discFig], ['voice', els.discVoice]]
    .filter(([, el]) => el.checked).reduce((a, [k]) => a + (counts[k] ?? DISCOVER_ITEMS[k].items.length), 0) * parseInt(els.discReps.value, 10);
  const nConf = els.discConfirm && els.discConfirm.checked ? confirmationItems().length : null;
  const mins = Math.round((nConf ?? nItems) * (parseInt(els.discBlock.value, 10) + 30) / 60);
  if (nConf != null) { els.discInfo.textContent = nConf ? `Bestätigungsrunde: ${nConf} Tests (Spitzenreiter und knappe Fälle, bisher nur einmal gemessen), etwa ${mins} Minuten.` : 'Für eine Bestätigungsrunde gibt es noch nichts nachzutesten - erst einmal „Entdecken" normal durchlaufen.'; return; }
  els.discInfo.textContent = `${nItems} Tests, etwa ${mins} Minuten. Braucht den Pulsgurt. Die Figuren spielen ein Thema nach dem anderen an, dazwischen kurze Ruhepausen; dein Puls zeigt, was dich packt. Was dir nicht gefällt: „⏭ Überspringen". Ergebnisse sammeln sich über alle Sitzungen - du kannst also gut einen Bereich pro Abend testen.`;
  const nT = aiCharacters().filter(c => !c.isNarrator).length;
  const titles = (r.tourWins || {});
  els.gameTourInfo.textContent = (nT >= 3 ? `${nT} Figuren` : 'Es braucht mindestens drei Figuren in der Besetzung') + ' treten im K.-o.-System gegeneinander an - je zwei im Duell, du entscheidest, wer weiterkommt. Die Siegerin bekommt das Finale, und alle merken sich, wie es ausging.'
    + (Object.keys(titles).length ? ' Turniersiege: ' + Object.entries(titles).map(([n, w]) => n.split(' ')[0] + ' ' + w).join(', ') + '.' : '');
  const key = 'challenge_' + els.gameDifficulty.value + '_' + els.gameDuration.value;
  const best = r[key];
  els.gameRecordInfo.textContent = 'Halte durch, ohne zu kommen. Alle zwei Minuten wird es eine Stufe heftiger. „Kurz davor" ist erlaubt, kostet aber Punkte. Hast du die Zeit geschafft, darfst du kommen.'
    + (best ? ` Dein Rekord hier: ${fmtTime(best.ms)}${best.won ? ' (geschafft)' : ''}, ${best.edges} Kanten.` : '');
  const d = duelists();
  const wins = r.duelWins || {};
  els.gameDuelInfo.textContent = (d.length >= 2 ? `${d[0]} gegen ${d[1]}` : 'Es braucht mindestens zwei Figuren in der Besetzung') + ' - abwechselnd hat jede das Gerät für sich. Danach stimmst du ab, die Siegerin bekommt das Finale.'
    + (Object.keys(wins).length ? ' Bisherige Siege: ' + Object.entries(wins).map(([n, w]) => n.split(' ')[0] + ' ' + w).join(', ') + '.' : '');
}

// Die App sorgt selbst für die Steigerung - unabhängig davon, was das Modell wählt.
function gameRequest(req) {
  if (dlRunning()) return dlShapeRequest(req);
  if (game.running && game.type === 'discover' && game.disc && game.phase !== 'results' && req && req.texture !== 'stop') {
    const tr = discCurrent();
    if (!tr || game.disc.phase === 'cool') return Object.assign({}, DISC_REST);
    return Object.assign({}, tr.cat === 'tempo' ? tr.x : DISC_CONTENT);
  }
  if (!game.running || game.type !== 'challenge' || game.phase !== 'play' || !req) return req;
  const tex = req.texture || 'smooth';
  if (tex === 'stop' || tex === 'hold') return req;
  const [lo, hi] = GAME_FLOORS[game.difficulty] || GAME_FLOORS.mittel;
  const f = Math.min(1, (Date.now() - game.startedAt) / Math.max(1, game.durationMs));
  const minBpm = Math.round(lo + (hi - lo) * f);
  const minLen = Math.round(250 + 450 * f);
  let low = req.low ?? 300, high = req.high ?? 700;
  if (high - low < minLen) { const mid = (low + high) / 2; low = Math.max(0, Math.round(mid - minLen / 2)); high = Math.min(999, low + minLen); low = high - minLen; }
  return Object.assign({}, req, { bpm: Math.max(req.bpm || 0, minBpm), low, high });
}

function gameBlock() {
  if (!game.running) return '';
  if (dlRunning()) return dlGameBlock();
  const now = Date.now();
  if (game.type === 'challenge') {
    const el = now - game.startedAt;
    const edges = edgeCount - game.edgesAtStart;
    if (game.phase === 'over') return `\n\nSPIEL VORBEI (Durchhalte-Challenge): Til ist gerade gekommen - nach ${fmtTime(game.result || el)}${game.resultWon ? ', also NACHDEM er das Ziel geschafft hat. Feiert ihn, lobt ihn überschwänglich' : ', also VOR dem Ziel von ' + fmtTime(game.durationMs) + '. Reagiert darauf - neckend, triumphierend, aber zärtlich'} und lasst ihn sanft ausklingen.${game.betWinner ? ` Die Wette hat ${game.betWinner} gewonnen: Sie jubelt, triumphiert und lässt es die anderen spüren; die anderen ärgern sich, schmollen oder reden sich heraus.` : ''} Kein neues Spiel.`;
    if (game.phase === 'won') return `\n\nSPIEL: DURCHHALTE-CHALLENGE - ZIEL ERREICHT nach ${fmtTime(game.durationMs)}! Til hat durchgehalten (${edges} Mal kurz davor). Jetzt darf er kommen: Lobt ihn, steigert ins Finale und bringt ihn zum Höhepunkt.`;
    return betBlock(el) + `\n\nSPIEL: DURCHHALTE-CHALLENGE. Til muss ${fmtTime(game.durationMs)} durchhalten, ohne zu kommen. Verstrichen: ${fmtTime(el)}, noch ${fmtTime(game.durationMs - el)}. Stufe ${game.level} von ${game.levels} (Schwierigkeit ${game.difficulty}) - mit jeder Stufe wird es spürbar heftiger. Bisher ${edges} Mal kurz davor. Ihr wollt ihn zum Aufgeben bringen: steigert, reizt, verspottet ihn liebevoll, feuert ihn aber auch an durchzuhalten. Erwähnt Zeit oder Stufe höchstens ab und zu beiläufig im Satz einer Figur - nie als eigene Statuszeile, nie in Klammern; die App sagt die Stufen selbst an. Er darf erst kommen, wenn die Zeit um ist.`;
  }
  if (game.type === 'tournament') {
    const d = game.duel, t = game.tour;
    const cur = d.turn === 0 ? d.a : d.b, other = d.turn === 0 ? d.b : d.a;
    const out = t.history.map(h => h.loser);
    const watch = t.all.filter(n => n !== d.a && n !== d.b && !out.includes(n));
    const past = t.history.length ? ' Bisher: ' + t.history.map(h => `${h.winner} schlug ${h.loser}`).join(', ') + '.' : '';
    if (game.phase === 'finale') return `\n\nSPIEL: TURNIER - SIEGERIN ${d.winner}! Sie hat das Turnier um Til gewonnen und bekommt das Finale: triumphierend nimmt sie ihn sich und bringt ihn zum Höhepunkt. Die Ausgeschiedenen (${out.join(', ')}) schauen zu, gratulieren zähneknirschend, sind eifersüchtig.${past}`;
    if (game.phase === 'over') return `\n\nSPIEL VORBEI: Til ist gekommen. ${d.winner} genießt ihren Triumph, alle lassen ihn sanft ausklingen.`;
    if (game.phase === 'vote') return `\n\nSPIEL: TURNIER, ${t.stageLabel} - ABSTIMMUNG. ${d.a} und ${d.b} warten auf Tils Entscheidung, wer weiterkommt; beide werben ein letztes Mal kurz um ihn.`;
    const left = d.turnMs - (Date.now() - d.turnStarted);
    return `\n\nSPIEL: TURNIER UM TIL, ${t.stageLabel}: ${d.a} gegen ${d.b}. Jetzt ist NUR ${cur} am Zug (noch ${Math.max(0, Math.round(left / 1000))} Sekunden): Sie allein bestimmt, was mit Til passiert, und kämpft ums Weiterkommen. ${other} sagt höchstens einen kurzen, spitzen Satz.${watch.length ? ' Zuschauend am Rand: ' + watch.join(', ') + ' - sie schweigen oder raunen höchstens.' : ''}${out.length ? ' Ausgeschieden und nur noch Zuschauerinnen: ' + out.join(', ') + '.' : ''}${past} Er darf noch nicht kommen.`;
  }
  if (game.type === 'duel') {
    const d = game.duel;
    const cur = d.turn === 0 ? d.a : d.b, other = d.turn === 0 ? d.b : d.a;
    if (game.phase === 'vote') return `\n\nSPIEL: DUELL - ABSTIMMUNG. Alle Runden sind vorbei. Til entscheidet gerade, wer besser war: ${d.a} oder ${d.b}. Beide werben noch einmal kurz um seine Stimme, necken sich gegenseitig. Kein Höhepunkt jetzt.`;
    if (game.phase === 'finale') return `\n\nSPIEL: DUELL - FINALE. Til hat ${d.winner} zur Siegerin gewählt. ${d.winner} bekommt das Finale: Sie triumphiert, nimmt ihn sich und bringt ihn zum Höhepunkt. ${d.winner === d.a ? d.b : d.a} ist eifersüchtig, schmollt oder stichelt - darf aber zusehen.`;
    if (game.phase === 'over') return `\n\nSPIEL VORBEI: Til ist gekommen. ${d.winner || cur} genießt den Triumph, beide lassen ihn sanft ausklingen.`;
    const left = d.turnMs - (now - d.turnStarted);
    return `\n\nSPIEL: DUELL DER FIGUREN, Runde ${d.round} von ${d.rounds}. Jetzt ist NUR ${cur} am Zug (noch ${Math.max(0, Math.round(left / 1000))} Sekunden): Sie allein bestimmt, was mit Til passiert, zeigt ihre ganze Art und will das Duell gewinnen. ${other} schaut zu und sagt höchstens einen kurzen, eifersüchtigen oder spöttischen Satz. Er darf noch nicht kommen.`;
  }
  if (game.type === 'discover') return '\n\nSPIEL: ENTDECKEN. Die App testet anhand von Tils Puls, was ihm gefällt - Thema für Thema, mit Ruhepausen dazwischen. Folgt genau der Anweisung zum jeweiligen Test und mischt keine anderen Themen hinein. Das Gerät steuert die App selbst.';
  if (game.type === 'adventure') {
    if (game.phase === 'over') return '';
    return `\n\nSPIEL: ABENTEUER MIT ENTSCHEIDUNGEN. Erzähle die Handlung lebendig weiter und führe sie auf eine Weggabelung zu. Beende JEDE Antwort mit genau einer letzten Zeile in diesem Format:\nWAHL: Möglichkeit eins | Möglichkeit zwei | Möglichkeit drei\nZwei oder drei kurze Möglichkeiten (je höchstens sechs Wörter), die in deutlich verschiedene Richtungen führen - verführerisch, gewagt, überraschend. Til wählt; seine letzte Wahl bestimmt, wie es jetzt weitergeht - setze sie sofort und ernsthaft um.`;
  }
  return '';
}

function betBlock(el) {
  if (!game.bets || !game.bets.length) return '';
  const parts = game.bets.map(b => {
    if (!b.ms) return `${b.name} hat darauf gesetzt, dass er durchhält - sie feuert ihn zum Durchhalten an`;
    const diff = b.ms - el;
    if (diff > 60000) return `${b.name} hat auf ${fmtTime(b.ms)} gesetzt - noch Zeit, sie wartet lauernd`;
    if (diff > -20000) return `${b.name} hat auf ${fmtTime(b.ms)} gesetzt - JETZT ist ihre Zeit, sie will ihn unbedingt jetzt kommen sehen und treibt ihn an`;
    return `${b.name} hatte auf ${fmtTime(b.ms)} gesetzt - vorbei, sie ärgert sich, hofft aber noch, dass es knapp wird`;
  });
  return `\n\nWETTEN: ${parts.join('; ')}. Die Figuren schauen zu, fiebern mit, feuern an und kommentieren laut - jede will ihre Wette gewinnen.`;
}
function settleBets(resultMs, won) {
  if (!game.bets || !game.bets.length) return null;
  const score = b => b.ms ? Math.abs(b.ms - resultMs) + (won ? 30000 : 0) : (won ? 0 : Math.abs(game.durationMs - resultMs) + 60000);
  const best = game.bets.slice().sort((a, b) => score(a) - score(b))[0];
  game.betWinner = best.name;
  const r = gameRecords(); r.betWins = r.betWins || {}; r.betWins[best.name] = (r.betWins[best.name] || 0) + 1; saveGameRecords(r);
  return best;
}
// ======================= AUSWERTUNG =======================
function esc(t) { return String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function dashBar(value, max, color) {
  const w = Math.max(0, Math.min(100, (value / max) * 100));
  return `<div style="flex:1; height:10px; background:var(--line, #333); border-radius:5px; overflow:hidden;"><div style="width:${w}%; height:100%; background:${color}; border-radius:5px;"></div></div>`;
}
function dashCurveSvg(patterns) {
  const W = 320, H = 120, pad = 22;
  const all = patterns.flatMap(p => p.curve);
  if (!all.length) return '';
  const max = Math.max(10, ...all), min = Math.min(0, ...all);
  const x = i => pad + i * (W - pad - 6) / (patterns[0].curve.length - 1);
  const y = v => H - pad - (v - min) * (H - pad - 8) / (max - min || 1);
  const lines = patterns.map(p => `<polyline fill="none" stroke="${p.color}" stroke-width="2.5" points="${p.curve.map((v, i) => x(i) + ',' + y(v)).join(' ')}"/>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%; max-width:520px; height:auto;">
    <line x1="${pad}" y1="${y(0)}" x2="${W - 6}" y2="${y(0)}" stroke="currentColor" opacity="0.2"/>
    <text x="${pad}" y="${H - 4}" font-size="9" fill="currentColor" opacity="0.6">-60 s</text>
    <text x="${W - 30}" y="${H - 4}" font-size="9" fill="currentColor" opacity="0.6">jetzt</text>
    <text x="2" y="${y(max) + 4}" font-size="9" fill="currentColor" opacity="0.6">+${Math.round(max)}</text>
    <text x="2" y="${y(0) + 3}" font-size="9" fill="currentColor" opacity="0.6">Ruhe</text>
    ${lines}</svg>`;
}
// Linien-Diagramm: series = [{ values, color, label }], beliebig viele, eigene Skala je Reihe optional
function lineChart(series, opts) {
  opts = opts || {};
  const W = 340, H = opts.h || 130, pad = 26;
  const n = Math.max(...series.map(s => s.values.length));
  if (!n) return '';
  const x = i => pad + i * (W - pad - 8) / Math.max(1, n - 1);
  const paths = series.map(sr => {
    const vals = sr.values.filter(v => v != null);
    if (!vals.length) return '';
    const lo = sr.min ?? Math.min(...vals), hi = sr.max ?? Math.max(...vals);
    const y = v => H - pad - (v - lo) * (H - pad - 10) / ((hi - lo) || 1);
    const pts = sr.values.map((v, i) => v == null ? null : `${x(i).toFixed(1)},${y(v).toFixed(1)}`).filter(Boolean).join(' ');
    return `<polyline fill="none" stroke="${sr.color}" stroke-width="${sr.width || 2.2}" ${sr.dash ? 'stroke-dasharray="4 3"' : ''} points="${pts}"/>`;
  }).join('');
  const marks = (opts.marks || []).map(m => `<line x1="${x(m.i)}" y1="8" x2="${x(m.i)}" y2="${H - pad}" stroke="${m.color}" stroke-width="1.5" opacity="0.8"/><text x="${x(m.i) + 2}" y="16" font-size="10" fill="${m.color}">${m.label || ''}</text>`).join('');
  const legend = series.filter(s => s.label).map(s => `<span style="color:${s.color}; margin-right:10px;">● ${s.label}</span>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%; max-width:560px; height:auto;">${marks}${paths}
    <text x="${pad}" y="${H - 6}" font-size="10" fill="currentColor" opacity="0.55">${opts.left || ''}</text>
    <text x="${W - 40}" y="${H - 6}" font-size="10" fill="currentColor" opacity="0.55">${opts.right || ''}</text></svg>
    <div style="font-size:12px; margin:-2px 0 6px 0;">${legend}</div>`;
}
// Vergleich aller Testbereiche in einem Diagramm
function compareChart() {
  const st = discStore();
  const rows = Object.entries(st).filter(([, e]) => e.n).map(([id, e]) => ({ label: e.label, cat: e.cat || 'fetish', m: e.sum / e.n, n: e.n })).sort((a, b) => b.m - a.m).slice(0, 14);
  if (!rows.length) return '<p class="hint">Noch keine Testergebnisse.</p>';
  const colors = { dyn: '#e0526b', loc: '#52a0e0', tempo: '#e0a052', fetish: '#b052e0', fig: '#52e09a', voice: '#e0d052' };
  const max = Math.max(5, ...rows.map(r => r.m));
  return rows.map(r => `<div style="display:flex; align-items:center; gap:8px; margin:3px 0;"><span style="width:40%; font-size:13px;">${esc(r.label)}</span>${dashBar(Math.max(0, r.m), max, colors[r.cat] || '#888')}<span style="width:56px; text-align:right; font-size:12.5px;">${r.m >= 0 ? '+' : ''}${r.m.toFixed(1)}${r.n > 1 ? ' ✓' : ''}</span></div>`).join('')
    + '<div style="font-size:12px; margin-top:4px;">' + Object.entries(colors).map(([k, c]) => `<span style="color:${c}; margin-right:10px;">● ${DISCOVER_ITEMS[k].label}</span>`).join('') + ' · ✓ = mehrfach gemessen</div>';
}
// Einzelne Momente zum Durchblättern
let dashEventIdx = -1;
function eventChart() {
  const evs = hrEvents().filter(e => Array.isArray(e.rel));
  if (!evs.length) return '<p class="hint">Noch keine gespeicherten Momente.</p>';
  if (dashEventIdx < 0 || dashEventIdx >= evs.length) dashEventIdx = evs.length - 1;
  const e = evs[dashEventIdx];
  const series = [{ values: e.rel, color: '#e0526b', label: 'Puls über Ruhe' }];
  if (Array.isArray(e.hrvCurve) && e.hrvCurve.some(v => v != null)) series.push({ values: e.hrvCurve, color: '#52a0e0', label: 'Variabilität (RMSSD)', dash: true });
  const when = new Date(e.t).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  return `<div style="display:flex; align-items:center; gap:8px; margin-bottom:4px;"><button type="button" class="btn-secondary" id="evPrev" style="width:auto; padding:4px 10px;">‹</button><span style="flex:1; text-align:center; font-size:13px;">${e.type === 'came' ? '💦 Gekommen' : '🔥 Kurz davor'} · ${when} · ${dashEventIdx + 1}/${evs.length}</span><button type="button" class="btn-secondary" id="evNext" style="width:auto; padding:4px 10px;">›</button></div>`
    + lineChart(series, { left: '-60 s', right: 'jetzt' });
}
// Sitzungsverlauf: Puls, Gerätetempo, Ereignisse
let dashSessionIdx = -1;
function sessionChart() {
  const all = hrLogLoad().sessions.slice();
  if (hrLog.session && hrLog.session.rows.length >= 6 && !all.some(x => x.id === hrLog.session.id)) all.push(hrLog.session);
  if (!all.length) return '<p class="hint">Noch keine Sitzung mit Pulsgurt aufgezeichnet.</p>';
  if (dashSessionIdx < 0 || dashSessionIdx >= all.length) dashSessionIdx = all.length - 1;
  const S = all[dashSessionIdx];
  const step = Math.max(1, Math.floor(S.rows.length / 160));
  const rows = S.rows.filter((_, i) => i % step === 0);
  const t0 = S.rows[0][0], t1 = S.rows[S.rows.length - 1][0];
  const marks = (S.events || []).map(ev => ({ i: Math.round((ev.t - t0) / Math.max(1, t1 - t0) * (rows.length - 1)), color: ev.type === 'came' ? '#e0526b' : '#e0a052', label: ev.type === 'came' ? '💦' : '🔥' }));
  const when = new Date(S.start).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  return `<div style="display:flex; align-items:center; gap:8px; margin-bottom:4px;"><button type="button" class="btn-secondary" id="sesPrev" style="width:auto; padding:4px 10px;">‹</button><span style="flex:1; text-align:center; font-size:13px;">${when} · ${Math.round((t1 - t0) / 60)} min · ${dashSessionIdx + 1}/${all.length}</span><button type="button" class="btn-secondary" id="sesNext" style="width:auto; padding:4px 10px;">›</button></div>`
    + lineChart([
      { values: rows.map(r => r[1]), color: '#e0526b', label: 'Puls' },
      { values: rows.map(r => r[3]), color: '#e0a052', label: 'Gerätetempo', dash: true, min: 0, max: 230 },
      { values: rows.map(r => r[2] >= 0 ? r[2] : null), color: '#52a0e0', label: 'Variabilität', width: 1.4 },
    ], { marks, left: 'Start', right: 'Ende', h: 150 });
}

// ---------- Höhepunkt bewerten ----------
function orgasmLog() { try { return JSON.parse(localStorage.getItem('companion_orgasms') || '[]'); } catch (e) { return []; } }
let orgasmCardTimer = null;
function scheduleOrgasmCard() {
  clearTimeout(orgasmCardTimer);
  // Kontext jetzt festhalten, die Karte kommt erst später
  const S = hrLog.session;
  const rows = S ? S.rows : [];
  const last = rows.filter(r => r[0] >= (rows.length ? rows[rows.length - 1][0] - 60 : 0));
  const ctx = {
    t: Date.now(),
    edges: S ? (S.events || []).filter(e => e.type === 'edge').length : null,
    minutes: S && rows.length ? Math.round((rows[rows.length - 1][0] - rows[0][0]) / 6) / 10 : null,
    tempo: last.length ? Math.round(mean(last.map(r => r[3]))) : (device1.getState() || {}).bpm || null,
    peak: last.length ? Math.max(...last.map(r => r[1])) : (hr.bpm || null),
    cast: aiCharacters().filter(c => !c.isNarrator).map(c => c.name),
    castIds: aiCharacters().filter(c => !c.isNarrator && c.figureId).map(c => c.figureId),
    game: game.running ? game.type : null,
    // Wie es dazu kam - die letzten Zeilen der Figuren, für das Lagerfeuer
    how: history.filter(m => m.role === 'assistant' && typeof m.content === 'string').slice(-2).map(m => m.content).join(' ').replace(/\s+/g, ' ').slice(-400),
  };
  if (!ctx.peak) { try { ctx.peak = Math.max(...hr.history.filter(h => h.t > Date.now() - 120000).map(h => h.bpm)) || null; } catch (e) { quietErr(e); } }
  // Sofort zählen - auch ohne Bewertung
  const list0 = orgasmLog(); list0.push(ctx); if (list0.length > 300) list0.splice(0, list0.length - 300);
  safeSet('companion_orgasms', JSON.stringify(list0));
  orgasmCardTimer = setTimeout(() => showOrgasmCard(ctx), 90000);
}
function showOrgasmCard(ctx) {
  if (document.getElementById('orgasmCard')) return;
  const box = document.createElement('div');
  box.id = 'orgasmCard';
  box.style.cssText = 'position:fixed; left:50%; transform:translateX(-50%); bottom:calc(env(safe-area-inset-bottom, 0px) + 150px); z-index:2200; width:min(420px, 92vw); background:var(--bg-panel, #1b1b1f); border:1px solid var(--line, #333); border-radius:16px; padding:12px 14px; box-shadow:0 8px 30px rgba(0,0,0,0.5);';
  const ans = {};
  const q = (key, label, opts) => `<div style="margin:6px 0 2px; font-size:13px; opacity:0.8;">${label}</div><div style="display:flex; gap:6px; flex-wrap:wrap;">` + opts.map((o, i) => `<button type="button" data-k="${key}" data-v="${i + 1}" class="btn-secondary" style="width:auto; flex:1 1 auto; padding:6px 8px; font-size:13px;">${o}</button>`).join('') + '</div>';
  box.innerHTML = '<div style="font-weight:600;">Wie war es? <span style="font-weight:400; opacity:0.6; font-size:12px;">(hilft der Auswertung)</span></div>'
    + q('intensity', 'Intensität', ['schwach', 'gut', 'stark', 'Ekstase'])
    + q('amount', 'Menge', ['wenig', 'normal', 'viel'])
    + q('feel', 'Gefühl', ['eher mechanisch', 'schön', 'überwältigend'])
    + '<input type="text" id="orgasmNote" placeholder="Notiz (optional)" style="margin-top:8px;">'
    + '<div class="btn-row" style="margin-top:8px;"><button type="button" class="btn-primary" id="orgasmSave">Speichern</button><button type="button" class="btn-secondary" id="orgasmSkip">Später nicht</button></div>';
  document.body.appendChild(box);
  box.querySelectorAll('button[data-k]').forEach(b => b.onclick = () => {
    ans[b.dataset.k] = parseInt(b.dataset.v, 10);
    box.querySelectorAll(`button[data-k="${b.dataset.k}"]`).forEach(x => x.classList.toggle('btn-primary', x === b));
  });
  box.querySelector('#orgasmSkip').onclick = () => box.remove();
  box.querySelector('#orgasmSave').onclick = () => {
    const list = orgasmLog();
    const hit = list.find(o => o.t === ctx.t);
    if (hit) Object.assign(hit, ans, { note: box.querySelector('#orgasmNote').value.trim().slice(0, 200) });
    else list.push(Object.assign({}, ctx, ans, { note: box.querySelector('#orgasmNote').value.trim().slice(0, 200) }));
    if (list.length > 300) list.splice(0, list.length - 300);
    safeSet('companion_orgasms', JSON.stringify(list));
    logEvent('msg', { role: 'system', text: `Höhepunkt bewertet: Intensität ${ans.intensity || '?'}/4, Menge ${ans.amount || '?'}/3, Gefühl ${ans.feel || '?'}/3.` });
    box.remove();
  };
}
// Stufen: 🥇 golden, 🥈, 🥉 - aus Intensität, Gefühl und Menge. Unbewertet: 💦
function orgasmScore(o) { return o.intensity ? o.intensity + (o.feel ? (o.feel - 1) * 0.75 : 0) + (o.amount ? (o.amount - 1) * 0.5 : 0) : null; }
function orgasmMedal(o) { const s = orgasmScore(o); return s == null ? '💦' : s >= 5 ? '🥇' : s >= 3.25 ? '🥈' : '🥉'; }
function orgasmTierName(o) { return { '🥇': 'golden', '🥈': 'silbern', '🥉': 'bronzen', '💦': 'unbewertet' }[orgasmMedal(o)]; }
// Je Figur: wie oft, welche Stufen, höchster Puls, der beste Moment
function figureComes(figure) {
  const v = latestVersion(figure);
  const list = orgasmLog().filter(o => (o.castIds || []).includes(figure.id) || (!(o.castIds || []).length && (o.cast || []).includes(v.name)));
  const medals = { '🥇': 0, '🥈': 0, '🥉': 0, '💦': 0 };
  list.forEach(o => medals[orgasmMedal(o)]++);
  const peaks = list.map(o => o.peak).filter(Boolean);
  const best = list.filter(o => o.intensity).sort((a, b) => orgasmScore(b) - orgasmScore(a))[0] || list[list.length - 1] || null;
  return { n: list.length, medals, peak: peaks.length ? Math.max(...peaks) : null, best, list };
}
function comesBadge(figure) {
  const C = figureComes(figure); if (!C.n) return '';
  const m = ['🥇', '🥈', '🥉', '💦'].filter(k => C.medals[k]).map(k => `${k}${C.medals[k]}`).join(' ');
  return `${C.n}× gekommen · ${m}${C.peak ? ` · Puls bis ${C.peak}` : ''}`;
}
// Was führt zu den besten Höhepunkten?
function orgasmAnalysis() {
  const list = orgasmLog().filter(o => o.intensity);
  if (!list.length) return { html: '<p class="hint">Nach „Gekommen" erscheint 90 Sekunden später eine kleine Karte zum Bewerten. Je mehr Bewertungen, desto klarer wird, was dich am stärksten kommen lässt.</p>', fazit: [] };
  const score = o => o.intensity + (o.feel ? (o.feel - 1) * 0.75 : 0);
  const group = (fn) => { const g = {}; list.forEach(o => { const k = fn(o); if (k == null) return; (g[k] = g[k] || []).push(score(o)); }); return Object.entries(g).map(([k, v]) => ({ k, n: v.length, m: mean(v) })); };
  const edges = group(o => o.edges == null ? null : o.edges >= 3 ? '3 und mehr Kanten' : o.edges + ' Kante' + (o.edges === 1 ? '' : 'n'));
  const tempo = group(o => o.tempo == null ? null : o.tempo <= 80 ? 'Ende ruhig (≤80)' : o.tempo <= 140 ? 'Ende mittel (81-140)' : 'Ende schnell (>140)');
  const dur = group(o => o.minutes == null ? null : o.minutes < 10 ? 'unter 10 min' : o.minutes < 20 ? '10-20 min' : 'über 20 min');
  const figs = {}; list.forEach(o => (o.cast || []).forEach(n => (figs[n] = figs[n] || []).push(score(o))));
  const cast = Object.entries(figs).map(([k, v]) => ({ k, n: v.length, m: mean(v) }));
  const bars = (l) => { if (!l.length) return ''; const max = Math.max(1, ...l.map(x => x.m)); return l.sort((a, b) => b.m - a.m).map(x => `<div style="display:flex; align-items:center; gap:8px; margin:3px 0;"><span style="width:40%; font-size:13px;">${esc(x.k)}</span>${dashBar(x.m, max, '#e0526b')}<span style="width:56px; text-align:right; font-size:12.5px;">${x.m.toFixed(1)} (${x.n})</span></div>`).join(''); };
  const avgI = mean(list.map(o => o.intensity));
  let html = `<p class="hint" style="margin-top:0;">${list.length} bewertete Höhepunkte · Intensität im Mittel ${avgI.toFixed(1)} von 4. Wert = Intensität plus Gefühl.</p>`;
  html += '<div style="font-size:13px; opacity:0.75; margin:8px 0 4px;">Nach Kanten vorher</div>' + bars(edges);
  html += '<div style="font-size:13px; opacity:0.75; margin:8px 0 4px;">Nach Tempo in der letzten Minute</div>' + bars(tempo);
  html += '<div style="font-size:13px; opacity:0.75; margin:8px 0 4px;">Nach Dauer</div>' + bars(dur);
  if (cast.length) html += '<div style="font-size:13px; opacity:0.75; margin:8px 0 4px;">Wer dabei war</div>' + bars(cast);
  const fz = [];
  const bestE = edges.slice().sort((a, b) => b.m - a.m)[0];
  if (bestE && edges.length > 1) fz.push(`Deine stärksten Höhepunkte kommen nach <b>${esc(bestE.k)}</b>.`);
  const bestT = tempo.slice().sort((a, b) => b.m - a.m)[0];
  if (bestT && tempo.length > 1) fz.push(`Am Ende wirkt <b>${esc(bestT.k.replace('Ende ', ''))}</b> am besten.`);
  const bestC = cast.filter(x => x.n >= 2).sort((a, b) => b.m - a.m)[0];
  if (bestC) fz.push(`Mit <b>${esc(bestC.k)}</b> waren die Höhepunkte im Schnitt am intensivsten.`);
  return { html, fazit: fz };
}

// ---------- Auf mich optimierte Figur ----------
function preferenceBrief() {
  const st = discStore();
  const m = (e) => e.n ? e.sum / e.n : null;
  const byCat = cat => Object.values(st).filter(e => (e.cat || 'fetish') === cat && m(e) != null).sort((a, b) => m(b) - m(a));
  const top = (cat, k) => byCat(cat).filter(e => m(e) > 2).slice(0, k).map(e => e.label);
  const skipped = Object.values(st).filter(e => e.skips && (m(e) == null || m(e) < 3)).map(e => e.label);
  let L = null; try { L = labAnalyze(); } catch (e) { quietErr(e); }
  const bestTempo = L && L.tempo && L.tempo.length ? L.tempo.slice().sort((a, b) => b.m - a.m)[0].k : null;
  const bestVoice = byCat('voice')[0];
  const vEntry = bestVoice ? Object.entries(st).find(([, e]) => e === bestVoice) : null;
  const vid = vEntry ? vEntry[0].replace(/^voice_/, '') : null;
  const vInfo = vid ? (elevenVoiceCache || []).find(x => x.voice_id === vid) : null;
  const vFig = vid ? figureArchive.map(f => latestVersion(f)).find(x => x && x.elevenVoice === vid) : null;
  const voiceDesc = vFig && vFig.voiceDescription ? vFig.voiceDescription : vInfo ? [vInfo.description, vInfo.labels && Object.values(vInfo.labels).join(', ')].filter(Boolean).join(' - ') : null;
  const org = orgasmAnalysis().fazit.map(x => x.replace(/<[^>]+>/g, '').replace(/^Deine/, 'Seine').replace(/\.$/, ''));
  const parts = [];
  if (top('dyn', 2).length) parts.push('Ihre Art: ' + top('dyn', 2).join(' und '));
  if (top('fetish', 4).length) parts.push('Sie liebt und setzt gezielt ein: ' + top('fetish', 4).join(', '));
  if (top('loc', 2).length) parts.push('Lieblingsorte für Szenen: ' + top('loc', 2).join(', '));
  if (bestTempo) parts.push('Tempo, das ihn am meisten packt: ' + bestTempo + ' Hübe pro Minute');
  if (top('tempo', 2).length) parts.push('Bewegungen, die sie bevorzugt: ' + top('tempo', 2).join(', '));
  if (skipped.length) parts.push('Vermeidet: ' + skipped.join(', '));
  if (org.length) parts.push(org.join('. '));
  if (voiceDesc) parts.push('Stimme wie: ' + voiceDesc);
  return parts.length ? parts.join('. ') + '.' : '';
}
function createOptimizedFigure() {
  const brief = preferenceBrief();
  if (!brief) { alert('Dafür braucht es zuerst Testergebnisse aus „Entdecken".'); return; }
  els.dashOverlay.style.display = 'none';
  showFigures();
  els.figureIdea.value = 'Eine erwachsene Frau (mindestens 25), die perfekt auf Til zugeschnitten ist - nach seinen gemessenen Vorlieben. ' + brief + ' Gib ihr einen eigenen, unverwechselbaren Charakter, einen Namen und ein Markenzeichen, das zu diesen Vorlieben passt.';
  els.genFigureBtn.click();
}
async function copyBrief() {
  const brief = preferenceBrief();
  const text = 'Steckbrief aus meinen Messungen für eine auf mich optimierte Figur:\n' + (brief || '(noch keine Testergebnisse)');
  try { await navigator.clipboard.writeText(text); alert('Steckbrief kopiert - einfach hier bei Claude einfügen.'); } catch (e) { prompt('Steckbrief:', text); }
}

// ---------- Bestätigungsrunde ----------
function confirmationItems() {
  const st = discStore();
  const all = Object.entries(st).filter(([, e]) => e.n === 1).map(([id, e]) => ({ id, e, m: e.sum / e.n }));
  const top = all.sort((a, b) => b.m - a.m).slice(0, 6);
  const close = all.filter(x => x.m >= 2.5 && x.m < 5 && !top.includes(x)).slice(0, 3);
  const lookup = id => {
    for (const [cat, c] of Object.entries(DISCOVER_ITEMS)) { const it = c.items.find(x => x[0] === id); if (it) return { cat, it }; }
    if (id.startsWith('fig_')) { const it = discFigureItems().find(x => x[0] === id); if (it) return { cat: 'fig', it }; }
    if (id.startsWith('voice_')) { const it = discVoiceItems().find(x => x[0] === id); if (it) return { cat: 'voice', it }; }
    return null;
  };
  return top.concat(close).map(x => lookup(x.id)).filter(Boolean);
}

function labBars(list, unit) {
  if (!list || !list.length) return '<p class="hint">Noch zu wenige Messpunkte.</p>';
  const max = Math.max(5, ...list.map(x => Math.abs(x.m)));
  return list.map(x => `<div style="display:flex; align-items:center; gap:8px; margin:3px 0;"><span style="width:38%; font-size:13px;">${esc(x.k)}</span>${dashBar(Math.max(0, x.m), max, x.m >= max * 0.66 ? '#e0526b' : x.m >= max * 0.33 ? '#e0a052' : '#6b8fb3')}<span style="width:72px; text-align:right; font-size:12.5px;">${x.m >= 0 ? '+' : ''}${x.m.toFixed(1)}${unit || ''} <span style="opacity:0.55;">(${x.n})</span></span></div>`).join('');
}
function labSections(L) {
  const sec = (title, html) => `<div style="margin-top:22px;"><h3 style="margin:0 0 8px 0; font-size:16px;">${title}</h3>${html}</div>`;
  if (!L) return sec('🔬 Puls-Labor', '<p class="hint">Sobald du mit verbundenem Pulsgurt spielst, zeichnet die App alle 5 Sekunden Puls, Variabilität, Atmung und alles, was gerade passiert, auf - hier entsteht dann die Auswertung.</p>');
  let h = '';
  h += `<p class="hint" style="margin-top:0;">${L.sessions} Sitzungen · ${Math.round(L.minutes)} Minuten · ${L.rows} Messpunkte. Werte = Schläge über deinem Ruhepuls, ${L.lagSec} s versetzt gemessen (so lange braucht dein Puls, um auf das Gerät zu reagieren${L.lagR != null ? ', Zusammenhang r = ' + L.lagR.toFixed(2) : ''}).</p>`;
  h += '<div style="font-size:13px; opacity:0.75; margin:10px 0 4px;">Tempo (Hübe pro Minute)</div>' + labBars(L.tempo);
  h += '<div style="font-size:13px; opacity:0.75; margin:10px 0 4px;">Hublänge</div>' + labBars(L.stroke);
  h += '<div style="font-size:13px; opacity:0.75; margin:10px 0 4px;">Art der Bewegung</div>' + labBars(L.texture);
  if (L.speakers.length) h += '<div style="font-size:13px; opacity:0.75; margin:10px 0 4px;">Wer gerade spricht</div>' + labBars(L.speakers);
  if (L.styles.length) h += '<div style="font-size:13px; opacity:0.75; margin:10px 0 4px;">Musik</div>' + labBars(L.styles);
  const kv = (k, v) => v == null || Number.isNaN(v) ? '' : `<div style="flex:1 1 150px; border:1px solid var(--line, #333); border-radius:12px; padding:8px 10px;"><div style="font-size:11.5px; opacity:0.7;">${k}</div><div style="font-size:18px; font-weight:600;">${v}</div></div>`;
  h += `<div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:14px;">`
    + kv('Variabilität ruhig → erregt', L.rmCalm != null && L.rmHot != null ? `${Math.round(L.rmCalm)} → ${Math.round(L.rmHot)} ms` : null)
    + kv('Atmung ruhig → erregt', L.brCalm != null && L.brHot != null ? `${L.brCalm.toFixed(1)} → ${L.brHot.toFixed(1)}/min` : null)
    + kv('Bis zur ersten Kante', L.timeToEdge != null ? `${L.timeToEdge.toFixed(1)} min` : null)
    + kv('Bis zum Höhepunkt', L.timeToCome != null ? `${L.timeToCome.toFixed(1)} min` : null)
    + kv('Puls beim Höhepunkt', L.peakAtCome != null ? `${Math.round(L.peakAtCome)}` : null)
    + kv('Erholung nach 60 / 120 s', L.hrr60 != null ? `−${Math.round(L.hrr60)} / −${L.hrr120 != null ? Math.round(L.hrr120) : '?'}` : null)
    + kv('Abfall 30 s nach Kante', L.edgeRecov != null ? `−${Math.round(L.edgeRecov)}` : null)
    + kv('Vorhersage', L.predict ? `${Math.round(L.predict.prec * 100)} % Treffer · ${Math.round(L.predict.rec * 100)} % erkannt` : null)
    + `</div>`;
  if (L.predict) h += `<p class="hint">Das Vorhersagemodell kombiniert Puls über Ruhe, Anstieg der letzten 30 Sekunden und sinkende Variabilität. Es meldet sich im Mittel ${L.predict.lead ? Math.round(L.predict.lead) + ' Sekunden' : 'kurz'} vor „Kurz davor"/„Gekommen" - und die Figuren erfahren es.</p>`;
  else h += '<p class="hint">Das Vorhersagemodell lernt, sobald mindestens drei „Kurz davor"/„Gekommen" mit Gurt aufgezeichnet sind.</p>';
  if (L.dayparts.length > 1) h += '<div style="font-size:13px; opacity:0.75; margin:10px 0 4px;">Höchster Anstieg nach Tageszeit</div>' + labBars(L.dayparts);
  h += '<div style="font-size:13px; opacity:0.75; margin:12px 0 4px;">Letzte Sitzungen</div><table style="width:100%; font-size:12.5px; border-collapse:collapse;"><tr style="opacity:0.65;"><td>Wann</td><td>Min</td><td>Ruhe</td><td>Max</td><td>Kanten</td><td></td></tr>'
    + L.list.map(x => `<tr><td>${x.date}</td><td>${x.min}</td><td>${x.rest}</td><td>${x.max}</td><td>${x.edges}</td><td>${x.came ? '💦' : ''}</td></tr>`).join('') + '</table>';
  return sec('🔬 Puls-Labor (aus allen Sitzungen)', h);
}
function labFazit(L) {
  const f = [];
  if (!L) return f;
  const top = (list) => list && list.length ? list.slice().sort((a, b) => b.m - a.m)[0] : null;
  const t = top(L.tempo), st = top(L.stroke), tx = top(L.texture), sp = top(L.speakers), mu = top(L.styles);
  if (t && t.m > 3) f.push(`Im Alltag (nicht nur im Test) steigt dein Puls am stärksten bei <b>${esc(t.k)} Hüben pro Minute</b>${st ? ` und <b>${esc(st.k)}</b>em Hub` : ''}${tx ? `, Bewegungsart <b>${esc(tx.k)}</b>` : ''}.`);
  if (L.lagR != null && L.lagR > 0.15) f.push(`Dein Puls folgt dem Tempo mit etwa <b>${L.lagSec} Sekunden</b> Verzögerung - Steigerungen wirken also erst nach einer Weile.`);
  if (sp && sp.m > 3) f.push(`Wenn <b>${esc(sp.k)}</b> spricht, ist dein Puls im Schnitt am höchsten (+${sp.m.toFixed(1)}).`);
  if (mu && mu.m > 3) f.push(`Bei der Musik wirkt <b>${esc(mu.k)}</b> am stärksten.`);
  if (L.rmCalm != null && L.rmHot != null && L.rmCalm > L.rmHot) f.push(`Deine Herzfrequenzvariabilität fällt bei Erregung um rund ${Math.round(100 * (1 - L.rmHot / L.rmCalm))} % - ein typisches Zeichen dafür, dass dein Körper umschaltet.`);
  if (L.brCalm != null && L.brHot != null && L.brHot > L.brCalm + 1) f.push(`Du atmest erregt schneller: etwa ${L.brCalm.toFixed(0)} → ${L.brHot.toFixed(0)} Atemzüge pro Minute.`);
  if (L.timeToEdge != null) f.push(`Bis zur ersten Kante vergehen bei dir im Schnitt ${L.timeToEdge.toFixed(1)} Minuten${L.timeToCome != null ? `, bis zum Höhepunkt ${L.timeToCome.toFixed(1)} Minuten` : ''}.`);
  if (L.hrr60 != null) f.push(`Nach dem Höhepunkt fällt dein Puls in einer Minute um etwa ${Math.round(L.hrr60)} Schläge - ${L.hrr60 >= 20 ? 'eine sehr schnelle Erholung' : L.hrr60 >= 12 ? 'eine gute Erholung' : 'du brauchst eher etwas länger, um runterzukommen'}.`);
  if (L.predict) f.push(`Das Vorhersagemodell trifft in ${Math.round(L.predict.prec * 100)} % der Fälle${L.predict.lead ? ` und warnt im Schnitt ${Math.round(L.predict.lead)} Sekunden vorher` : ''}.`);
  return f;
}
function renderDashboard() {
  const store = discStore();
  const rows = Object.entries(store).map(([id, e]) => ({ id, ...e, mean: e.n ? e.sum / e.n : null }));
  const rec = gameRecords();
  const evs = hrEvents();
  const pe = hrPattern('edge'), pc = hrPattern('came');
  const sec = (title, html) => `<div style="margin-top:22px;"><h3 style="margin:0 0 8px 0; font-size:16px;">${title}</h3>${html}</div>`;
  let html = '';
  // Kopf
  const tested = rows.filter(r => r.n).length;
  html += `<div style="display:flex; gap:10px; flex-wrap:wrap; margin-top:12px;">` + [
    ['Ruhepuls', hr.connected && hrRest() ? hrRest() : (evs.length ? Math.round(evs[evs.length - 1].rest) : '–')],
    ['Getestete Themen', tested],
    ['Kurz davor (gemessen)', evs.filter(e => e.type === 'edge').length],
    ['Gekommen (gemessen)', evs.filter(e => e.type === 'came').length],
  ].map(([k, v]) => `<div style="flex:1 1 140px; border:1px solid var(--line, #333); border-radius:12px; padding:10px 12px;"><div style="font-size:12px; opacity:0.7;">${k}</div><div style="font-size:22px; font-weight:600;">${esc(v)}</div></div>`).join('') + `</div>`;
  // Was dich packt
  let disc = '';
  const maxMean = Math.max(8, ...rows.filter(r => r.mean != null).map(r => r.mean));
  Object.keys(DISCOVER_ITEMS).forEach(cat => {
    const list = rows.filter(r => (r.cat || 'fetish') === cat).sort((a, b) => (b.mean ?? -99) - (a.mean ?? -99));
    if (!list.length) return;
    disc += `<div style="margin:10px 0 4px 0; font-size:13px; opacity:0.75;">${DISCOVER_ITEMS[cat].label}</div>`;
    list.forEach(r => {
      const color = r.mean == null ? '#666' : r.mean >= 5 ? '#e0526b' : r.mean >= 2.5 ? '#e0a052' : '#6b8fb3';
      disc += `<div style="display:flex; align-items:center; gap:8px; margin:3px 0;"><span style="width:42%; font-size:13.5px;">${esc(r.label)}${r.skips ? ' <span style="opacity:0.6">(✗' + r.skips + ')</span>' : ''}</span>${r.mean != null ? dashBar(Math.max(0, r.mean), maxMean, color) : '<span style="flex:1; font-size:12px; opacity:0.6;">übersprungen</span>'}<span style="width:58px; text-align:right; font-size:12.5px;">${r.mean != null ? (r.mean >= 0 ? '+' : '') + r.mean.toFixed(1) : ''}${r.n > 1 ? ' ·' + r.n : ''}</span></div>`;
    });
  });
  html += sec('Was dich packt (Pulsanstieg im Test)', disc || '<p class="hint">Noch keine Tests - unter Spiel „Entdecken" starten.</p>');
  // Weg zum Höhepunkt
  let curves = '';
  const pats = [];
  if (pe) pats.push({ curve: pe.curve, color: '#e0a052' });
  if (pc) pats.push({ curve: pc.curve, color: '#e0526b' });
  if (pats.length) {
    curves += dashCurveSvg(pats);
    curves += `<p class="hint">${pe ? `<span style="color:#e0a052">●</span> Vor „Kurz davor" (${pe.n}×): von +${Math.round(pe.curve[0])} auf +${Math.round(pe.end)} über Ruhe. ` : ''}${pc ? `<span style="color:#e0526b">●</span> Vor dem Kommen (${pc.n}×): von +${Math.round(pc.curve[0])} auf +${Math.round(pc.end)} über Ruhe.` : ''}</p>`;
  } else curves = `<p class="hint">Noch zu wenig Messungen - ab zwei Mal „Kurz davor" bzw. „Gekommen" mit verbundenem Pulsgurt entsteht hier dein Muster.</p>`;
  html += sec('Dein Puls in der Minute davor', curves);
  // Spiele
  const ch = Object.entries(rec).filter(([k]) => k.startsWith('challenge_')).map(([k, v]) => { const [, diff, dur] = k.split('_'); return `<tr><td>${dur} min, ${diff}</td><td>${fmtTime(v.ms)}${v.won ? ' 🏆' : ''}</td><td>${v.edges} Kanten</td></tr>`; }).join('');
  const wins = (obj) => Object.entries(obj || {}).sort((a, b) => b[1] - a[1]).map(([n, w]) => `${esc(n)} ${w}×`).join(', ') || '–';
  html += sec('Spiele', `${ch ? `<table style="width:100%; font-size:13.5px; border-collapse:collapse;"><tr style="opacity:0.7;"><td>Challenge</td><td>Rekord</td><td></td></tr>${ch}</table>` : '<p class="hint">Noch keine Challenge.</p>'}
    <p style="font-size:13.5px; margin:8px 0 0 0;">Duell-Siege: ${wins(rec.duelWins)}<br>Turniersiege: ${wins(rec.tourWins)}<br>Gewonnene Wetten: ${wins(rec.betWins)}</p>`);
  // Zufallsbegegnung: wer hält dich am längsten
  { const R = Object.entries(rlStats()).map(([k, e]) => {
      const nm = e.name || (getFigure(k) ? latestVersion(getFigure(k)).name : null);
      return nm ? { nm, ...e } : null; }).filter(Boolean).sort((a, b) => b.bestMs - a.bestMs);
    html += sec('📹 Wer hält dich am längsten (Zufallsbegegnung)', R.length
      ? `<table style="width:100%; font-size:13.5px; border-collapse:collapse;"><tr style="opacity:0.7;"><td></td><td>Rekord</td><td>Gesamt</td><td>Treffen</td><td>Puls</td></tr>${R.slice(0, 15).map((e, i) => `<tr><td>${i < 3 ? ['🥇', '🥈', '🥉'][i] + ' ' : ''}${esc(e.nm)}${e.duo ? ' <span style="opacity:0.6">(zu zweit)</span>' : ''}</td><td>${rlFmt(e.bestMs)}</td><td>${rlFmt(e.totalMs)}</td><td>${e.visits}×</td><td>${e.bestRise ? '+' + e.bestRise : '–'}</td></tr>`).join('')}</table><p class="hint">Rekord = längste Zeit am Stück, bevor du weitergewischt hast. Puls = stärkster Anstieg während einer Begegnung (mit Pulsgurt).</p>`
      : '<p class="hint">Noch keine Begegnungen - auf der Startseite „📹 Zufallsbegegnung" starten.</p>'); }
  // Vergleich, Momente, Sitzungen
  html += usageSection();
  html += `<div style="margin-top:22px;"><h3 style="margin:0 0 8px 0; font-size:16px;">Alles im Vergleich</h3>${compareChart()}</div>`;
  html += `<div style="margin-top:22px;"><h3 style="margin:0 0 8px 0; font-size:16px;">Einzelne Momente: Puls und Variabilität</h3>${eventChart()}</div>`;
  html += `<div style="margin-top:22px;"><h3 style="margin:0 0 8px 0; font-size:16px;">Sitzungsverlauf</h3>${sessionChart()}</div>`;
  const OA = orgasmAnalysis();
  html += `<div style="margin-top:22px;"><h3 style="margin:0 0 8px 0; font-size:16px;">💦 Höhepunkte</h3>${OA.html}</div>`;
  // Puls-Labor
  const L = labAnalyze();
  html += labSections(L);
  // Fazit
  const strong = rows.filter(r => r.mean != null && r.mean >= 5).sort((a, b) => b.mean - a.mean).map(r => r.label);
  const tempo = rows.filter(r => r.cat === 'tempo' && r.mean != null).sort((a, b) => b.mean - a.mean)[0];
  const fig = rows.filter(r => r.cat === 'fig' && r.mean != null).sort((a, b) => b.mean - a.mean)[0];
  const voice = rows.filter(r => r.cat === 'voice' && r.mean != null).sort((a, b) => b.mean - a.mean)[0];
  const untested = Object.keys(DISCOVER_ITEMS).filter(cat => !rows.some(r => (r.cat || 'fetish') === cat && r.n)).map(cat => DISCOVER_ITEMS[cat].label);
  const thin = rows.filter(r => r.n === 1).length;
  const fazit = [];
  if (strong.length) fazit.push(`Am deutlichsten reagiert dein Puls auf <b>${esc(strong.slice(0, 4).join(', '))}</b>.`);
  if (tempo) fazit.push(`Beim Tempo wirkt <b>${esc(tempo.label)}</b> am stärksten (+${tempo.mean.toFixed(1)}).`);
  if (fig) fazit.push(`Die Figur, bei der dein Puls am meisten steigt: <b>${esc(fig.label)}</b>.`);
  if (voice) fazit.push(`Die stärkste Stimme im Blindtest: <b>${esc(voice.label)}</b>.`);
  if (pc) fazit.push(`Kurz bevor du kommst, liegst du etwa <b>${Math.round(pc.end)} Schläge über Ruhe</b>${pc.rise > 2 ? `, in der letzten Minute steigt es um rund ${Math.round(pc.rise)}` : ''}. Erkennt die App diesen Verlauf wieder, erfahren es die Figuren.`);
  else if (pe) fazit.push(`Bei „Kurz davor" liegst du etwa <b>${Math.round(pe.end)} Schläge über Ruhe</b> - die Figuren bekommen es mit, wenn sich das wiederholt.`);
  labFazit(L).forEach(f => fazit.push(f));
  OA.fazit.forEach(f => fazit.push(f));
  if (untested.length) fazit.push(`Noch nie getestet: ${esc(untested.join(', '))}.`);
  if (thin) fazit.push(`${thin} Ergebnisse beruhen auf nur einer Messung - eine Wiederholung macht sie verlässlicher.`);
  html += sec('⏱ Antwortzeit', latDashHtml());
  html += sec('🧠 Live gelernt', learnedDashHtml());
  html += sec('🧭 Dein Bewegungsprofil', profileDashHtml());
  html += sec('Fazit', fazit.length ? '<p style="font-size:14px; line-height:1.55;">' + fazit.join(' ') + '</p>' : '<p class="hint">Sobald Tests und Messungen vorliegen, steht hier deine Auswertung.</p>');
  html += `<div class="btn-row" style="margin-top:18px; flex-wrap:wrap;">
    <button class="btn-secondary" id="dashToMem" type="button" title="Passiert nach jedem Entdecken-Durchlauf automatisch - hier nur von Hand auffrischen">↻ Gedächtnis jetzt auffrischen</button>
    <button class="btn-primary" id="dashOptFig" type="button">✨ Auf mich optimierte Figur erzeugen</button>
    <button class="btn-secondary" id="dashBrief" type="button">⧉ Steckbrief kopieren</button>
    <button class="btn-secondary" id="dashCopy" type="button">⧉ Messdaten kopieren</button>
    <button class="btn-secondary" id="dashResetEv" type="button">Pulsverläufe löschen</button>
    <button class="btn-secondary" id="dashResetAll" type="button">Alle Testergebnisse löschen</button>
  </div><p class="hint">Alle Werte liegen nur auf diesem Gerät und kommen mit der Sicherung (Teil „Einstellungen") mit.</p>`;
  els.dashBody.innerHTML = html;
  document.getElementById('dashCopy').onclick = copyMeasurements;
  document.getElementById('dashOptFig').onclick = createOptimizedFigure;
  document.getElementById('dashBrief').onclick = copyBrief;
  const nav = (id, fn) => { const b = document.getElementById(id); if (b) b.onclick = fn; };
  nav('evPrev', () => { dashEventIdx = Math.max(0, dashEventIdx - 1); renderDashboard(); });
  nav('evNext', () => { dashEventIdx++; renderDashboard(); });
  nav('sesPrev', () => { dashSessionIdx = Math.max(0, dashSessionIdx - 1); renderDashboard(); });
  nav('sesNext', () => { dashSessionIdx++; renderDashboard(); });
  document.getElementById('dashToMem').onclick = () => { game.discSummary = discSummary(discStore()); discToMemory(); };
  document.getElementById('dashResetEv').onclick = () => { if (confirm('Alle gespeicherten Pulsverläufe löschen?')) { localStorage.removeItem('companion_hrEvents'); renderDashboard(); } };
  document.getElementById('dashResetAll').onclick = () => { if (confirm('Alle Entdecken-Ergebnisse löschen? Spiele-Rekorde bleiben.')) { localStorage.removeItem('companion_discover'); renderDashboard(); } };
}
// Bericht zum Einfügen in den Chat - kompakt, aber vollständig genug zum Prüfen
function measurementReport() {
  const lines = [`# Messdaten ${new Date().toLocaleString('de-DE')} · App ${APP_VERSION}`];
  let L = null; try { L = labAnalyze(); } catch (e) { lines.push('Analysefehler: ' + e.message); }
  if (L) {
    lines.push(`Sitzungen ${L.sessions}, ${Math.round(L.minutes)} min, ${L.rows} Punkte, Verzögerung ${L.lagSec} s (r=${L.lagR != null ? L.lagR.toFixed(2) : '?'})`);
    const t = (name, list) => list && list.length && lines.push(name + ': ' + list.map(x => `${x.k} ${x.m >= 0 ? '+' : ''}${x.m.toFixed(1)} (${x.n})`).join(' | '));
    t('Tempo', L.tempo); t('Hub', L.stroke); t('Art', L.texture); t('Sprecher', L.speakers); t('Musik', L.styles); t('Tageszeit', L.dayparts);
    lines.push(`RMSSD ruhig/erregt ${L.rmCalm != null ? Math.round(L.rmCalm) : '?'}/${L.rmHot != null ? Math.round(L.rmHot) : '?'} · Atmung ${L.brCalm != null ? L.brCalm.toFixed(1) : '?'}/${L.brHot != null ? L.brHot.toFixed(1) : '?'} · bis Kante ${L.timeToEdge != null ? L.timeToEdge.toFixed(1) : '?'} min · bis Höhepunkt ${L.timeToCome != null ? L.timeToCome.toFixed(1) : '?'} min · Puls Höhepunkt ${L.peakAtCome != null ? Math.round(L.peakAtCome) : '?'} · HRR60/120 ${L.hrr60 != null ? Math.round(L.hrr60) : '?'}/${L.hrr120 != null ? Math.round(L.hrr120) : '?'} · Kanten ${L.edges}, Höhepunkte ${L.comes}`);
    if (L.predict) lines.push(`Vorhersage: Schwelle ${L.predict.th}, Präzision ${(L.predict.prec * 100).toFixed(0)} %, Recall ${(L.predict.rec * 100).toFixed(0)} %, Vorlauf ${L.predict.lead != null ? Math.round(L.predict.lead) : '?'} s`);
    lines.push('Sitzungen: ' + L.list.map(x => `${x.date} ${x.min}min R${x.rest} M${x.max} K${x.edges}${x.came ? ' C' : ''}`).join(' | '));
  }
  const st = discStore();
  const disc = Object.entries(st).map(([id, e]) => `${e.label}[${e.cat || '?'}] ${e.n ? (e.sum / e.n).toFixed(1) : '-'}×${e.n}${e.skips ? ' skip' + e.skips : ''}`);
  if (disc.length) lines.push('Entdecken: ' + disc.join(' | '));
  const evs = hrEvents();
  if (evs.length) lines.push('Pulsmomente: ' + evs.slice(-20).map(e => `${e.type}@${new Date(e.t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Ende+${Math.round(e.end ?? 0)} R${Math.round(e.rest ?? 0)}`).join(' | '));
  lines.push('Spiele: ' + JSON.stringify(gameRecords()));
  // Letzte Sitzung als Zeitreihe in 30-s-Schritten: t,Puls,RMSSD,Tempo,Hub,Art,Sprecher,Atmung
  const all = hrLogLoad().sessions; const S = (hrLog.session && hrLog.session.rows.length >= 6) ? hrLog.session : all[all.length - 1];
  if (S) {
    lines.push(`Letzte Sitzung (${new Date(S.start).toLocaleString('de-DE')}), alle 30 s: t,Puls,RMSSD,Tempo,Hub,Art,Sprecher,Atmung`);
    lines.push(S.rows.filter((_, i) => i % 6 === 0).map(r => [r[0], r[1], r[2], r[3], r[4], TEX_NAMES[r[5]] || r[5], r[6] >= 0 ? S.speakers[r[6]] : '-', r[8]].join(',')).join(' ; '));
    if (S.events && S.events.length) lines.push('Ereignisse: ' + S.events.map(e => `${e.type}@${e.t}s`).join(', '));
  }
  return lines.join('\n');
}
async function copyMeasurements() {
  const text = measurementReport();
  try { await navigator.clipboard.writeText(text); addMsg('system', `Messdaten kopiert (${Math.round(text.length / 1024)} KB) - einfach in den Chat mit Claude einfügen.`); }
  catch (e) {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'width:100%; min-height:200px; margin-top:10px;';
    els.dashBody.appendChild(ta); ta.select();
  }
}
// 4.03: früher „openDashboard" - wurde später durch die Ich-Seite ersetzt; die Knöpfe „📊 Auswertung" im Spiel-Feld zeigen weiter diese Übersicht
function openGameDashboard(e) { if (e && e.preventDefault) e.preventDefault(); renderDashboard(); els.dashOverlay.style.display = ''; }

// ======================= ENTDECKEN (Puls) =======================
const DISC_COOL_MS = 30000;
const DISC_CONTENT = { low: 250, high: 750, bpm: 60, texture: 'smooth' };
const DISC_REST = { low: 350, high: 650, bpm: 25, texture: 'smooth' };
const DISCOVER_ITEMS = {
  dyn: { label: 'Dynamik', items: [
    ['dominant', 'dominant', 'Sie ist streng und dominant, gibt knappe Befehle und bestimmt alles.'],
    ['zaertlich', 'zärtlich', 'Sie ist zärtlich und liebevoll, flüstert, streichelt, ganz sanft.'],
    ['neckend', 'neckend', 'Sie neckt und reizt ihn, lacht, hält ihn spielerisch hin.'],
    ['fordernd', 'gierig-fordernd', 'Sie ist gierig und fordernd, will ihn sofort, wild und ungeduldig.'],
    ['lob', 'Lob', 'Sie lobt ihn überschwänglich, sagt ihm immer wieder, wie gut er ist.'],
  ] },
  loc: { label: 'Orte', items: [
    ['bad', 'Bad', 'Ihr seid jetzt im dampfenden Bad, in einer großen Badewanne voller Schaum.'],
    ['club', 'Club', 'Ihr seid jetzt in einem dunklen Club, Bässe wummern, andere schauen zu.'],
    ['wald', 'Wald', 'Ihr seid jetzt draußen im Wald auf einer Lichtung, Vögel singen, jemand könnte vorbeikommen.'],
    ['buero', 'Büro', 'Ihr seid jetzt im Büro nach Feierabend, auf dem Schreibtisch, die Stadtlichter vor dem Fenster.'],
    ['hotel', 'Hotelsuite', 'Ihr seid jetzt in einer luxuriösen Hotelsuite mit Blick über die nächtliche Stadt.'],
  ] },
  tempo: { label: 'Tempo', items: [
    ['langsam_lang', 'langsam und lang', { low: 80, high: 920, bpm: 35, texture: 'smooth' }],
    ['schnell_kurz', 'schnell und kurz', { low: 600, high: 900, bpm: 150, texture: 'pulse' }],
    ['spitze', 'nur an der Spitze', { low: 750, high: 980, bpm: 90, texture: 'smooth' }],
    ['ganze_laenge', 'ganze Länge, zügig', { low: 40, high: 960, bpm: 100, texture: 'smooth' }],
    ['zittern', 'Zittern oben', { low: 820, high: 920, bpm: 180, texture: 'tremor' }],
  ] },
  fig: { label: 'Figuren', items: [] },      // wird beim Start aus dem Archiv gefüllt
  voice: { label: 'Stimmen', items: [] },    // ... und aus den eigenen ElevenLabs-Stimmen
  fetish: { label: 'Fetische', items: [
    ['fesseln', 'Fesseln', 'Er ist gefesselt und ihr vollkommen ausgeliefert.'],
    ['augenbinde', 'Augenbinde', 'Er trägt eine Augenbinde, sieht nichts, alles ist Überraschung.'],
    ['hinhalten', 'Orgasmuskontrolle', 'Sie verbietet ihm zu kommen und lässt ihn betteln.'],
    ['spanking', 'Spanking', 'Klapse auf den Po, leichter, prickelnder Schmerz.'],
    ['wachs_eis', 'Wachs und Eis', 'Heißes Wachs und kalte Eiswürfel im Wechsel auf seiner Haut.'],
    ['dirty_talk', 'Dirty Talk', 'Sehr direkter, schmutziger Dirty Talk, alles beim Namen genannt.'],
    ['beobachtet', 'Zuschauer', 'Andere schauen zu, kommentieren, er wird beobachtet.'],
    ['oeffentlich', 'Erwischt werden', 'An einem halböffentlichen Ort, jeden Moment könnte jemand kommen.'],
    ['fuesse', 'Füße', 'Sie verwöhnt ihn mit ihren Füßen.'],
    ['leder_latex', 'Leder und Latex', 'Sie trägt Leder und Latex, das Knarzen und Glänzen des Materials.'],
    ['strapon', 'Strap-on', 'Sie nimmt ihn mit einem Strap-on.'],
    ['mehrere', 'Mehrere Frauen', 'Mehrere Frauen verwöhnen ihn gleichzeitig.'],
    ['erniedrigung', 'Leichte Erniedrigung', 'Sie macht sich liebevoll-gemein über ihn lustig.'],
    ['massage', 'Ölmassage', 'Eine langsame, glitschige Ölmassage am ganzen Körper.'],
  ] },
};
// Figuren: jede (außer Ich und Erzählern) spielt dieselbe Situation.
function discFigureItems() {
  return figureArchive.map(f => [f, latestVersion(f)])
    .filter(([, v]) => v && !v.isUser && !v.isNarrator && !ageIssue(v))
    .slice(0, 12)
    .map(([f, v]) => ['fig_' + f.id, v.name, f.id]);
}
// Stimmen: eigene (nicht vorgefertigte) Stimmen und die der Figuren - blind.
function discVoiceItems() {
  const ids = new Map();
  (elevenVoiceCache || []).filter(v => v.category && v.category !== 'premade').forEach(v => ids.set(v.voice_id, v.name));
  figureArchive.forEach(f => { const v = latestVersion(f); if (v && v.elevenVoice && !ids.has(v.elevenVoice)) ids.set(v.elevenVoice, ((elevenVoiceCache || []).find(x => x.voice_id === v.elevenVoice) || {}).name || v.name); });
  return [...ids.entries()].slice(0, 12).map(([id, name]) => ['voice_' + id, 'Stimme „' + name + '"', id]);
}
// ---------- Schlau testen: erst grob verschieden, dann verfeinern ----------
// Jede Stimme/Figur bekommt eine Merkmalsmenge (Geschlecht, Alter, Akzent,
// Klangwörter aus den ElevenLabs-Angaben bzw. Eigenschaften und Akzent der
// Figur). Zuerst werden drei möglichst VERSCHIEDENE getestet, danach jeweils
// die, die nach den bisherigen Messungen am meisten verspricht - plus etwas
// Neugier auf noch Unbekanntes.
const ADAPT_BUDGET = 6, ADAPT_START = 3;
const STOP_WORDS = new Set(['and', 'the', 'with', 'for', 'a', 'of', 'voice', 'stimme', 'und', 'mit', 'der', 'die', 'das', 'eine', 'ein', 'sehr', 'very', 'in', 'to', 'is', 'adult', 'woman', 'man', 'around', 'speaking', 'german', 'native', 'speaker', 'clean', 'studio', 'quality', 'background', 'noise', 'sound', 'close', 'mic', 'no']);
function tokens(text) { return new Set(String(text || '').toLowerCase().split(/[^a-zäöüß]+/).filter(w => w.length > 2 && !STOP_WORDS.has(w))); }
function voiceFeatures(voiceId) {
  const v = (elevenVoiceCache || []).find(x => x.voice_id === voiceId) || {};
  const fig = figureArchive.map(f => latestVersion(f)).find(x => x && x.elevenVoice === voiceId);
  const labels = v.labels ? Object.entries(v.labels).map(([k, val]) => k + '_' + val + ' ' + val).join(' ') : '';
  return tokens([labels, v.description, fig && fig.voiceDescription, fig && fig.gender].join(' '));
}
function figureFeatures(figId) {
  const f = figureArchive.find(x => x.id === figId); const v = f && latestVersion(f);
  if (!v) return new Set();
  const acc = (String(v.notes || '').match(/(russisch|französisch|italienisch|spanisch|britisch|amerikanisch|polnisch|schwedisch|japanisch|akzent)/gi) || []).join(' ');
  return new Set([...(v.traits || []).map(t => 't_' + t), 'g_' + (v.gender || ''), ...tokens(acc), ...voiceFeatures(v.elevenVoice || '')]);
}
function jaccard(a, b) { if (!a.size && !b.size) return 0; let i = 0; a.forEach(x => { if (b.has(x)) i++; }); return i / (a.size + b.size - i || 1); }
function featuresOf(cat, item) { return cat === 'voice' ? voiceFeatures(item[2]) : figureFeatures(item[2]); }
// Startauswahl: so verschieden wie möglich (Farthest-Point)
function diverseStart(cat, items, k) {
  if (items.length <= k) return items.slice();
  const feats = items.map(it => featuresOf(cat, it));
  const chosen = [Math.floor(Math.random() * items.length)];
  while (chosen.length < k) {
    let best = -1, bestD = -1;
    items.forEach((_, i) => { if (chosen.includes(i)) return; const d = Math.min(...chosen.map(c => 1 - jaccard(feats[i], feats[c]))); if (d > bestD) { bestD = d; best = i; } });
    chosen.push(best);
  }
  return chosen.map(i => items[i]);
}
// Nächster Kandidat: Vorhersage aus ähnlichen Gemessenen + Neugier
function nextAdaptive(cat) {
  const d = game.disc, pool = d.pool && d.pool[cat];
  if (!pool || pool.tested.length >= pool.budget) return null;
  const store = discStore();
  const done = pool.tested.map(id => { const it = pool.items.find(x => x[0] === id); const r = d.results.filter(x => x.id === id && x.delta != null).map(x => x.delta); const old = store[id] && store[id].n ? store[id].sum / store[id].n : null; const val = r.length ? mean(r) : d.skipped.includes(id) ? -4 : old; return { it, f: featuresOf(cat, it), val }; }).filter(x => x.val != null);
  const cand = pool.items.filter(it => !pool.tested.includes(it[0]));
  if (!cand.length) return null;
  let best = null;
  cand.forEach(it => {
    const f = featuresOf(cat, it);
    let w = 0, sum = 0, maxSim = 0;
    done.forEach(x => { const sim = jaccard(f, x.f); maxSim = Math.max(maxSim, sim); w += sim + 0.05; sum += (sim + 0.05) * x.val; });
    const pred = w ? sum / w : 0;
    // etwas Neugier auf Unbekanntes, aber Treffer gehen vor
    const score = pred + (1 - maxSim) * (pool.tested.length < ADAPT_START + 1 ? 1.5 : 0.5);
    if (!best || score > best.score) best = { it, score, pred };
  });
  return best;
}

const VOICE_TEST_TEXT = 'Hey… da bist du ja. Komm ein bisschen näher… noch näher. Ich hab den ganzen Abend an dich gedacht, weißt du das? An deine Hände… an deinen Atem auf meiner Haut. Mmh… schließ die Augen. Hör einfach nur zu. Ich will, dass du jedes Wort spürst, das ich dir sage… ganz langsam… so ist gut. Du bist so schön, wenn du so still daliegst und nur auf mich hörst.';
let discVoiceAudio = null;
function stopDiscVoice() { if (discVoiceAudio) { try { discVoiceAudio.pause(); } catch (e) { quietErr(e); } discVoiceAudio = null; } }
function discVoiceModel() { return elevenModelFor(true); }
// Besetzung für einen Figurentest tauschen und danach zurück
function discSwapCast(tr) {
  const d = game.disc;
  if (tr && tr.cat === 'fig' && d.phase === 'test') {
    if (!d.origCast) d.origCast = characters.slice();
    const fig = figureArchive.find(f => f.id === tr.x);
    const me = d.origCast.find(c => c.isUser);
    const narr = d.origCast.find(c => c.isNarrator);
    const c = fig ? characterFromVersion(fig) : null;
    if (c) { characters = [me, c, narr].filter(Boolean); logEvent('msg', { role: 'system', text: 'Entdecken: Figurentest mit ' + c.name }); }
  } else if (d.origCast) {
    characters = d.origCast; d.origCast = null; saveCharacters();
  }
}
function discPausesAuto() {
  if (!game.running || game.type !== 'discover' || !game.disc || game.phase === 'results') return false;
  const tr = discCurrent();
  return !!(tr && tr.cat === 'voice');
}
function discStore() { try { return JSON.parse(localStorage.getItem('companion_discover') || '{}'); } catch (e) { return {}; } }
function startDiscover() {
  if (!hr.connected) { addMsg('system', 'Für „Entdecken" muss der Pulsgurt verbunden sein (Einstellungen → Pulsgurt).'); game.running = false; return false; }
  DISCOVER_ITEMS.fig.items = discFigureItems();
  DISCOVER_ITEMS.voice.items = discVoiceItems();
  if (els.discVoice.checked && !DISCOVER_ITEMS.voice.items.length) addMsg('system', 'Für den Stimmentest bitte zuerst unter Stimme & Sprachausgabe die ElevenLabs-Stimmen laden.');
  const cats = [['dyn', els.discDyn], ['loc', els.discLoc], ['tempo', els.discTempo], ['fetish', els.discFetish], ['fig', els.discFig], ['voice', els.discVoice]].filter(([, el]) => el.checked).map(([k]) => k);
  const reps = parseInt(els.discReps.value, 10);
  let trials = [];
  const adaptive = els.discAdaptive && els.discAdaptive.checked;
  const pool = {};
  if (els.discConfirm && els.discConfirm.checked) {
    DISCOVER_ITEMS.fig.items = discFigureItems();
    DISCOVER_ITEMS.voice.items = discVoiceItems();
    confirmationItems().forEach(({ cat, it }) => trials.push({ cat, id: it[0], label: it[1], x: it[2], rep: 1 }));
    trials.sort(() => Math.random() - 0.5);
    if (!trials.length) { addMsg('system', 'Für die Bestätigungsrunde gibt es noch nichts nachzutesten.'); game.running = false; return false; }
    game.disc = { trials, idx: 0, phase: 'cool', phaseStart: Date.now(), blockMs: parseInt(els.discBlock.value, 10) * 1000, results: [], skipped: [], pool: {} };
    addMsg('system', `🔬 Bestätigungsrunde: ${trials.length} Tests - nur, was bisher einmal stark oder knapp war.`);
    return true;
  }
  cats.forEach(cat => {
    let items = DISCOVER_ITEMS[cat].items;
    if (adaptive && (cat === 'fig' || cat === 'voice') && items.length > ADAPT_BUDGET) {
      pool[cat] = { items: items.slice(), budget: ADAPT_BUDGET, tested: [] };
      items = diverseStart(cat, items, ADAPT_START);
      items.forEach(it => pool[cat].tested.push(it[0]));
    }
    items.forEach(([id, label, x]) => { for (let r = 0; r < reps; r++) trials.push({ cat, id, label, x, rep: r }); });
  });
  trials.sort(() => Math.random() - 0.5);
  for (let i = 1; i < trials.length; i++) if (trials[i].id === trials[i - 1].id) { const j = (i + 3) % trials.length; [trials[i], trials[j]] = [trials[j], trials[i]]; }
  if (!trials.length) { addMsg('system', 'Bitte mindestens einen Bereich ankreuzen.'); game.running = false; return false; }
  game.disc = { trials, idx: 0, phase: 'cool', phaseStart: Date.now(), blockMs: parseInt(els.discBlock.value, 10) * 1000, results: [], skipped: [], pool };
  const mins = Math.round(trials.length * (game.disc.blockMs + DISC_COOL_MS) / 60000);
  addMsg('system', `🔬 Entdecken: ${trials.length} Tests, etwa ${mins} Minuten. Augen zu, entspann dich - dein Puls verrät, was dich packt.`);
  return true;
}
function discCurrent() { const d = game.disc; return d && d.trials[d.idx]; }
function discMeasure() {
  const d = game.disc, tr = discCurrent();
  const tStart = d.phaseStart, tEnd = Date.now();
  const base = hrMean(tStart - 15000, tStart);
  const resp = hrMean(tStart + (tEnd - tStart) / 2, tEnd);
  const hrvBase = rmssd(tStart - 20000, tStart), hrvTest = rmssd(tStart + (tEnd - tStart) / 2, tEnd);
  d.results.push({ id: tr.id, cat: tr.cat, label: tr.label, delta: base != null && resp != null ? resp - base : null, hrvDrop: hrvBase != null && hrvTest != null ? hrvBase - hrvTest : null });
  logEvent('msg', { role: 'system', text: `Entdecken: ${tr.label} - Puls ${base ? Math.round(base) : '?'} → ${resp ? Math.round(resp) : '?'}` });
}
function discAdvance(skipped) {
  const d = game.disc, tr = discCurrent();
  if (d.phase === 'test') {
    if (skipped) {
      d.skipped.push(tr.id);
      d.trials = d.trials.filter((t, i) => i <= d.idx || t.id !== tr.id);
      logEvent('msg', { role: 'system', text: 'Entdecken: übersprungen - ' + tr.label });
    } else discMeasure();
    // Schlau testen: Ist das der letzte geplante Test dieser Kategorie, den
    // vielversprechendsten nächsten Kandidaten nachschieben.
    if (d.pool && d.pool[tr.cat] && !d.trials.slice(d.idx + 1).some(t => t.cat === tr.cat)) {
      const nx = nextAdaptive(tr.cat);
      if (nx) {
        d.pool[tr.cat].tested.push(nx.it[0]);
        const pos = Math.min(d.trials.length, d.idx + 1 + Math.floor(Math.random() * 3));
        d.trials.splice(pos, 0, { cat: tr.cat, id: nx.it[0], label: nx.it[1], x: nx.it[2], rep: 0 });
        logEvent('msg', { role: 'system', text: `Entdecken: als Nächstes ${tr.cat === 'voice' ? 'Stimme' : 'Figur'} „${nx.it[1]}" (Vorhersage ${nx.pred >= 0 ? '+' : ''}${nx.pred.toFixed(1)}).` });
      }
    }
    d.idx++;
    if (d.idx >= d.trials.length) { discFinish(); return; }
    d.phase = 'cool';
  } else {
    d.phase = 'test';
  }
  d.phaseStart = Date.now();
  [device1, device2].forEach(x => { try { x.reapply(); } catch (e) { quietErr(e); } });
  stopDiscVoice();
  const cur = discCurrent();
  discSwapCast(cur);
  if (cur && cur.cat === 'voice') {
    if (d.phase === 'cool') {
      // Ruhe für die Messung und die Stimmprobe schon vorbereiten
      try { interruptPlayback(); } catch (e) { quietErr(e); }
      fillerUrl(cur.x, discVoiceModel(), VOICE_TEST_TEXT, true).catch(() => null);
    } else {
      fillerUrl(cur.x, discVoiceModel(), VOICE_TEST_TEXT, true).then(url => {
        if (!url || game.disc !== d || discCurrent() !== cur || d.phase !== 'test') return;
        const a = new Audio(url);
        a.loop = true;
        routeAudio(a, 'voice', null, '');
        discVoiceAudio = a;
        a.play().catch(quietErr);
      }).catch(() => null);
    }
  }
  renderGameHud();
}
function discFinish() {
  const d = game.disc;
  if (!d || d.saved) return;
  d.saved = true;
  stopDiscVoice();
  if (d.origCast) { characters = d.origCast; d.origCast = null; saveCharacters(); }
  game.phase = 'results';
  autoPlaying = false; setAutoStatus(false);
  if (!(typeof hr !== 'undefined' && hr.connected) && !d.results.some(r => r.delta != null)) {
    addMsg('system', '🔬 Ohne Pulsgurt wird nichts gespeichert - das war ein Probelauf.');
    renderGameHud();
    return;
  }
  const store = discStore();
  d.results.forEach(r => {
    const e = store[r.id] || { label: r.label, cat: r.cat, sum: 0, n: 0, hrv: 0, hn: 0, skips: 0 };
    if (r.delta != null) { e.sum += r.delta; e.n++; }
    if (r.hrvDrop != null) { e.hrv += r.hrvDrop; e.hn++; }
    store[r.id] = e;
  });
  [...new Set(d.skipped)].forEach(id => {
    const it = Object.values(DISCOVER_ITEMS).flatMap(c => c.items.map(x => [x[0], x[1], c])).find(x => x[0] === id);
    const e = store[id] || { label: it ? it[1] : id, cat: '', sum: 0, n: 0, hrv: 0, hn: 0, skips: 0 };
    e.skips++; store[id] = e;
  });
  safeSet('companion_discover', JSON.stringify(store));
  game.discSummary = discSummary(store);
  addMsg('system', '🔬 Ergebnis (über alle bisherigen Tests):\n' + game.discSummary.text);
  // Automatisch ins gemeinsame Gedächtnis - vorher nur per Knopf in der Auswertung.
  try { discToMemory(true); } catch (e) { quietErr(e); }
  renderGameHud();
}
function discSummary(store) {
  const rows = Object.entries(store).filter(([, e]) => e.n || e.skips).map(([id, e]) => ({ id, ...e, mean: e.n ? e.sum / e.n : null }));
  const byCat = {};
  rows.forEach(r => { (byCat[r.cat || 'fetish'] = byCat[r.cat || 'fetish'] || []).push(r); });
  const bar = m => m == null ? '' : '▮'.repeat(Math.max(0, Math.min(10, Math.round(m))));
  const lines = [], strong = [], none = [], skipped = [];
  Object.keys(DISCOVER_ITEMS).forEach(cat => {
    const list = (byCat[cat] || []).sort((a, b) => (b.mean ?? -99) - (a.mean ?? -99));
    if (!list.length) return;
    lines.push(DISCOVER_ITEMS[cat].label + ':');
    list.forEach(r => {
      if (r.mean != null) lines.push(`  ${r.label}: ${r.mean >= 0 ? '+' : ''}${r.mean.toFixed(1)} ${bar(r.mean)}${r.n > 1 ? ' (' + r.n + '×)' : ''}${r.skips ? ' · ' + r.skips + '× übersprungen' : ''}`);
      else lines.push(`  ${r.label}: übersprungen`);
      if (r.mean != null && r.mean >= 5 && !r.skips) strong.push(r.label);
      else if (r.skips && (r.mean == null || r.mean < 3)) skipped.push(r.label);
      else if (r.mean != null && r.mean < 2) none.push(r.label);
    });
  });
  return { text: lines.join('\n'), strong, none, skipped };
}
function discToMemory(quiet) {
  const sum = game.discSummary || discSummary(discStore());
  const date = new Date().toLocaleDateString('de-DE');
  const parts = [];
  if (sum.strong.length) parts.push('reagiert deutlich auf: ' + sum.strong.join(', '));
  if (sum.none.length) parts.push('kaum Reaktion auf: ' + sum.none.join(', '));
  if (sum.skipped.length) parts.push('mag nicht (übersprungen): ' + sum.skipped.join(', '));
  try {
    const L = labAnalyze();
    const best = (list) => list && list.length ? list.slice().sort((a, b) => b.m - a.m)[0] : null;
    const t = best(L && L.tempo), h = best(L && L.stroke), a = best(L && L.texture);
    const bits = [t && t.m > 1 ? 'Tempo ' + t.k : '', h && h.m > 1 ? 'Hub ' + h.k : '', a && a.m > 1 ? 'Art ' + a.k : ''].filter(Boolean);
    if (bits.length) parts.push('stärkste Bewegung laut Puls: ' + bits.join(', '));
  } catch (e) { quietErr(e); }
  if (!parts.length) { if (!quiet) addMsg('system', 'Noch keine eindeutigen Ergebnisse zum Übernehmen.'); return; }
  const line = `- Puls-Test (${date}): ${parts.join('; ')}.`;
  const old = sharedProfile().split('\n').filter(l => !/^- Puls-Test/.test(l)).join('\n').trim();
  setSharedProfile(line + (old ? '\n' + old : ''));
  addMsg('system', (quiet ? '✓ Automatisch ins Gedächtnis aller Figuren: ' : '✓ Ins Gedächtnis übernommen: ') + line.slice(2));
  logEvent('msg', { role: 'system', text: 'Entdecken: ins Gedächtnis übernommen.' });
}

// Anweisung für die nächste Antwort, solange ein Spiel läuft
function gameTurnPrompt() {
  if (dlRunning() && game.phase !== 'over') return dlPromptBody(true);
  if (game.running && game.type === 'discover') {
    const d = game.disc, tr = discCurrent();
    if (!d || !tr || game.phase === 'results') return '';
    if (d.phase === 'cool') return '(ENTDECKEN - kurze Ruhepause: ein, zwei ruhige, neutrale Sätze, gemeinsam durchatmen. Kein neues Thema, keine Marker.)';
    if (tr.cat === 'tempo') return '(ENTDECKEN - Tempotest: Die Szene bleibt ruhig und sinnlich, ein, zwei Sätze ohne neues Thema. Die Bewegung steuert die App - keine Marker.)';
    if (tr.cat === 'fig') return `(ENTDECKEN - Figurentest: ${tr.label} verführt Til auf ihre ganz eigene Art, in einer gleichbleibenden, sinnlichen Situation. Sie zeigt ihren Charakter, ihre Art zu sprechen und ihr Markenzeichen. Keine Marker - die Bewegung steuert die App.)`;
    if (tr.cat === 'voice') return '';
    return `(ENTDECKEN - Test „${tr.label}": ${tr.x} Spielt GENAU dieses Thema intensiv und eindeutig an, nichts anderes dazumischen. Keine Marker - die Bewegung steuert die App.)`;
  }
  if (!game.running) return '';
  const now = Date.now();
  if (game.type === 'duel' || game.type === 'tournament') {
    const d = game.duel;
    const cur = d.turn === 0 ? d.a : d.b, other = d.turn === 0 ? d.b : d.a;
    const label = game.type === 'tournament' ? `TURNIER, ${game.tour.stageLabel}` : `DUELL, Runde ${d.round} von ${d.rounds}`;
    if (game.phase === 'play') {
      const left = Math.max(0, Math.round((d.turnMs - (now - d.turnStarted)) / 1000));
      const lenHint = left < 25 ? ` Es bleiben nur noch ${left} Sekunden: höchstens ein, zwei kurze Sätze.` : left < 45 ? ' Fasse dich kurz - zwei, drei Sätze.' : '';
      return `(${label}: ${cur} gegen ${other}. Jetzt ist NUR ${cur} am Zug - noch ${left} Sekunden.${lenHint} ${cur} spricht und handelt allein, zeigt ihre ganze Art und sagt auch, dass sie dieses Duell gewinnen will. ${other} darf höchstens EINEN kurzen, eifersüchtigen oder spöttischen Satz sagen. Alle anderen schweigen. Der Wettstreit muss spürbar sein.)`;
    }
    if (game.phase === 'vote') return `(${label} - ABSTIMMUNG: Die Zeit ist um. ${d.a} und ${d.b} werben jetzt direkt um Tils Stimme - jede sagt ihm in ein, zwei Sätzen, warum SIE gewinnen sollte, und stichelt gegen die andere. Zum Schluss fragt eine von beiden ihn ausdrücklich: „Wer hat gewonnen, Til? Sag einfach den Namen." Noch kein Höhepunkt.)`;
    if (game.phase === 'finale') return `(${game.type === 'tournament' ? 'TURNIER' : 'DUELL'} - FINALE: ${d.winner} hat gewonnen und feiert ihren Sieg. Sie nimmt sich Til jetzt als Preis und steigert bis zum Höhepunkt. Die Verliererin ärgert sich hörbar und schaut zu.)`;
  }
  if (game.type === 'challenge' && (game.phase === 'play' || game.phase === 'won')) {
    const el = now - game.startedAt;
    if (game.phase === 'won') return '(DURCHHALTE-CHALLENGE GESCHAFFT: Feiert Til, die Siegerin der Wette jubelt - und jetzt bringt ihr ihn zum Höhepunkt.)';
    return `(DURCHHALTE-CHALLENGE: ${fmtTime(el)} von ${fmtTime(game.durationMs)} vorbei, Stufe ${game.level} von ${game.levels}. Treibt ihn weiter, erwähnt die Zeit höchstens beiläufig (nie als Statuszeile), fiebert mit euren Wetten mit - wer auf jetzt getippt hat, will ihn kommen sehen, die anderen feuern ihn zum Durchhalten an.)`;
  }
  return '';
}
// Kurze Ringglocke beim Zugwechsel
const BELL_SFX = { key: 'bell', label: 'Ringglocke', prompt: 'A single short boxing ring bell ding, clear and bright', dur: 1.5 };
function ringBell(times) {
  for (let i = 0; i < (times || 1); i++) setTimeout(() => { try { playSfx(BELL_SFX, playbackGeneration); } catch (e) { quietErr(e); } }, i * 450);
}
// Im Duell sprechen nur die beiden - und die, die nicht dran ist, höchstens einmal.
function enforceTurn(lines) {
  if (!game.running || !(game.type === 'duel' || game.type === 'tournament') || game.phase !== 'play') return lines;
  const d = game.duel;
  const cur = d.turn === 0 ? d.a : d.b, other = d.turn === 0 ? d.b : d.a;
  if (!lines.some(l => l.role === cur)) return lines;   // lieber nichts kaputt machen
  let otherUsed = false, dropped = 0;
  const out = lines.filter(l => {
    if (l.role === 'narrator' || l.role === cur) return true;
    if (l.role === other && !otherUsed) { otherUsed = true; return true; }
    dropped++;
    return false;
  });
  if (dropped) logEvent('msg', { role: 'system', text: `Duell: ${dropped} Zeile(n) von Figuren entfernt, die nicht am Zug waren.` });
  return out;
}
function gameButton(label, onClick, primary) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = primary ? 'btn-primary' : 'btn-secondary';
  b.style.cssText = 'width:auto; flex:0 1 auto; padding:7px 12px; font-size:13.5px;';
  b.textContent = label;
  b.onclick = onClick;
  return b;
}
let gameHudKey = '';
function renderGameHud() {
  if (!game.running) { els.gameHud.style.display = 'none'; gameHudKey = ''; return; }
  if (dlRunning()) return dlHud();
  els.gameHud.style.display = '';
  const now = Date.now();
  // Knöpfe nur neu bauen, wenn sich etwas ändert - sonst würde ein Tipp
  // manchmal ins Leere gehen, weil der Knopf jede Sekunde ersetzt wird.
  const key = game.type + '|' + game.phase + '|' + game.choices.join('|') + '|' + (game.disc ? game.disc.phase + game.disc.idx : '');
  const rebuild = key !== gameHudKey;
  gameHudKey = key;
  const btns = rebuild ? els.gameButtons : document.createElement('div');
  if (rebuild) btns.innerHTML = '';
  if (game.type === 'challenge') {
    const el = now - game.startedAt;
    const edges = edgeCount - game.edgesAtStart;
    els.gameStatus.textContent = game.phase === 'won'
      ? `🏆 Geschafft: ${fmtTime(game.durationMs)} - jetzt darfst du kommen! · Kanten ${edges}`
      : `⏱ ${fmtTime(el)} / ${fmtTime(game.durationMs)} · Stufe ${game.level}/${game.levels} · Kanten ${edges}`;
    btns.appendChild(gameButton('💦 Gekommen', () => { els.textInput.value = 'Ich bin gekommen!'; sendTypedMessage(); }, true));
    btns.appendChild(gameButton('Aufgeben', () => endGame('aufgegeben')));
  } else if (game.type === 'duel' || game.type === 'tournament') {
    const d = game.duel;
    if (game.phase === 'play') {
      const cur = d.turn === 0 ? d.a : d.b;
      els.gameStatus.textContent = game.type === 'tournament'
        ? `🏆 ${game.tour.stageLabel}: ${d.a.split(' ')[0]} gegen ${d.b.split(' ')[0]} · ${cur.split(' ')[0]} am Zug · noch ${fmtTime(d.turnMs - (now - d.turnStarted))}`
        : `⚔️ Runde ${d.round}/${d.rounds} · ${cur} ist am Zug · noch ${fmtTime(d.turnMs - (now - d.turnStarted))}`;
    } else if (game.phase === 'vote') {
      els.gameStatus.textContent = '⚔️ Wer war besser?';
      [d.a, d.b].forEach(n => btns.appendChild(gameButton('👑 ' + n.split(' ')[0], () => voteDuel(n), true)));
    } else {
      els.gameStatus.textContent = game.type === 'tournament' ? `👑 ${d.winner} hat das Turnier gewonnen - das Finale gehört ihr.` : `👑 ${d.winner} hat gewonnen - das Finale gehört ihr.`;
      btns.appendChild(gameButton('💦 Gekommen', () => { els.textInput.value = 'Ich bin gekommen!'; sendTypedMessage(); }, true));
    }
    btns.appendChild(gameButton('Beenden', () => endGame('beendet')));
  } else if (game.type === 'discover') {
    const d = game.disc, tr = discCurrent();
    if (game.phase === 'results') {
      els.gameStatus.textContent = '🔬 Fertig - Ergebnis steht oben im Verlauf.';
      btns.appendChild(gameButton('✓ Ins Gedächtnis', () => { discToMemory(); endGame('fertig'); }, true));
      btns.appendChild(gameButton('Verwerfen', () => endGame('fertig')));
    } else if (d && tr) {
      const len = d.phase === 'cool' ? DISC_COOL_MS : d.blockMs;
      els.gameStatus.textContent = d.phase === 'cool'
        ? `🔬 Pause · gleich: Test ${d.idx + 1}/${d.trials.length} · ${fmtTime(len - (now - d.phaseStart))}${hr.bpm ? ' · ❤️ ' + hr.bpm : ''}`
        : `🔬 Test ${d.idx + 1}/${d.trials.length}: ${tr.label} · ${fmtTime(len - (now - d.phaseStart))}${hr.bpm ? ' · ❤️ ' + hr.bpm : ''}`;
      btns.appendChild(gameButton('⏭ Überspringen', () => { if (game.disc.phase === 'test') discAdvance(true); else discAdvance(false); }, true));
      btns.appendChild(gameButton('Beenden', () => { if (game.disc.results.length) discFinish(); else endGame('beendet'); }));
    }
  } else if (game.type === 'adventure') {
    els.gameStatus.textContent = game.choices.length ? '🧭 Wie geht es weiter?' : '🧭 Abenteuer läuft …';
    game.choices.forEach(ch => btns.appendChild(gameButton(ch, () => {
      game.choices = []; renderGameHud();
      els.textInput.value = 'Ich wähle: ' + ch; sendTypedMessage();
    }, true)));
    btns.appendChild(gameButton('Beenden', () => endGame('beendet')));
  }
}

function startAutoForGame() {
  if (autoPlaying) return;
  autoPlaying = true; autoStepCount = 0; setAutoStatus(true); runAutoLoop();
}
function startGame(type, opts) {
  opts = opts || {};
  if (type === 'deadline') return dlStart();
  const cast = aiCharacters().filter(c => !c.isNarrator);
  if (!cast.length) { addMsg('system', 'Für ein Spiel braucht es mindestens eine Figur in der Besetzung.'); return; }
  if (type === 'duel' && cast.length < 2) { addMsg('system', 'Für das Duell braucht es mindestens zwei Figuren in der Besetzung.'); return; }
  clearInterval(game.timer);
  Object.assign(game, { type, running: true, phase: 'play', startedAt: Date.now(), choices: [], result: 0, resultWon: false, bets: [], betWinner: null });
  releaseForced = false;
  // Ein Spiel beginnt sofort - nicht erst nach der Kennenlern-Phase, in der das
  // Gerät still steht (die Spieluhr lief sonst schon, während nichts passierte).
  if (sceneStep <= INTRO_STEPS) sceneStep = INTRO_STEPS + 1;
  if (type === 'challenge') {
    game.durationMs = parseInt(els.gameDuration.value, 10) * 60000;
    game.difficulty = els.gameDifficulty.value;
    game.edgesAtStart = edgeCount;
    game.levels = Math.max(1, Math.ceil(game.durationMs / GAME_LEVEL_MS));
    game.level = 1;
    // Wetten: Jede Figur tippt, wie lange er durchhält - oder dass er es schafft.
    const fr = [0.3, 0.5, 0.7, 0.85, 1.0].sort(() => Math.random() - 0.5);
    game.bets = cast.map((c, i) => {
      const f = fr[i % fr.length];
      return { name: c.name, ms: f >= 1 ? null : Math.round(game.durationMs * f / 10000 + (Math.random() - 0.5)) * 10000 };
    });
    addMsg('system', `🎮 Durchhalte-Challenge: ${fmtTime(game.durationMs)}, ${game.difficulty}. Halte durch!\n🎲 Wetten: ` + game.bets.map(b => `${b.name.split(' ')[0]} ${b.ms ? 'tippt ' + fmtTime(b.ms) : 'sagt: er schafft es'}`).join(' · '));
    startAutoForGame();
  } else if (type === 'duel') {
    const [a, b] = opts.a && opts.b ? [opts.a, opts.b] : duelists();
    Object.assign(game.duel, { a, b, rounds: parseInt(els.gameRounds.value, 10), turnMs: parseInt(els.gameTurn.value, 10) * 1000, round: 1, turn: 0, turnStarted: Date.now(), winner: null });
    addMsg('system', `🎮 Duell: ${a} gegen ${b}, ${game.duel.rounds} Runden. ${a} beginnt.`);
    try { ringBell(1); } catch (e) { quietErr(e); }
    if (!opts.noAuto) startAutoForGame();
  } else if (type === 'tournament') {
    if (cast.length < 3) { addMsg('system', 'Für ein Turnier braucht es mindestens drei Figuren in der Besetzung.'); game.running = false; return; }
    const names = cast.map(c => c.name).sort(() => Math.random() - 0.5);
    game.tour = { entrants: names.slice(), next: [], stage: 1, history: [], all: names.slice() };
    game.duel.turnMs = parseInt(els.gameTurnT.value, 10) * 1000;
    addMsg('system', `🎮 Turnier mit ${names.length} Figuren: ${names.join(', ')}.`);
    game.timer = setInterval(gameTick, 1000);
    nextTournamentMatch();
    return;
  } else if (type === 'discover') {
    if (!startDiscover()) return;
    try { device1.setMotion(Object.assign({}, DISC_REST)); } catch (e) { quietErr(e); }
    startAutoForGame();
  } else if (type === 'adventure') {
    addMsg('system', '🎮 Abenteuer mit Entscheidungen beginnt.');
    askActive('(Beginne jetzt das Abenteuer: Setze die Szene in Gang und führe zur ersten Entscheidung.)', { silent: true });
  }
  logEvent('msg', { role: 'system', text: 'Spiel gestartet: ' + type });
  game.timer = setInterval(gameTick, 1000);
  renderGameHud();
}
function gameTick() {
  if (!game.running) return;
  if (dlRunning()) return dlTick();
  const now = Date.now();
  if (game.type === 'challenge' && game.phase === 'play') {
    const el = now - game.startedAt;
    const lvl = Math.min(game.levels, Math.floor(el / GAME_LEVEL_MS) + 1);
    if (lvl !== game.level) {
      game.level = lvl;
      logEvent('msg', { role: 'system', text: `Challenge: Stufe ${lvl} von ${game.levels}.` });
      try { ringBell(1); showToast(`Challenge: Stufe ${lvl} von ${game.levels}`); } catch (e) { quietErr(e); }
      [device1, device2].forEach(d => { try { d.reapply(); } catch (e) { quietErr(e); } });
    }
    if (el >= game.durationMs) {
      game.phase = 'won';
      releaseForced = true;
      if (inDanger) endEdge('Ziel erreicht');
      addMsg('system', `🏆 Geschafft! ${fmtTime(game.durationMs)} durchgehalten - jetzt darfst du kommen.`);
      logEvent('msg', { role: 'system', text: 'Challenge: Ziel erreicht.' });
    }
  }
  if (game.type === 'discover' && game.disc && game.phase !== 'results') {
    const d = game.disc;
    const len = d.phase === 'cool' ? DISC_COOL_MS : d.blockMs;
    if (now - d.phaseStart >= len) discAdvance(false);
  }
  if ((game.type === 'duel' || game.type === 'tournament') && game.phase === 'play') {
    const d = game.duel;
    if (now - d.turnStarted >= d.turnMs) {
      if (d.turn === 0) { d.turn = 1; }
      else { d.turn = 0; d.round++; }
      d.turnStarted = now;
      if (d.round > d.rounds) {
        game.phase = 'vote';
        autoPlaying = false; setAutoStatus(false);
        autoLoopToken++;
        try { interruptPlayback(); } catch (e) { quietErr(e); }
        ringBell(2);
        addMsg('system', game.type === 'tournament' ? `⚔️ ${game.duel.a.split(' ')[0]} oder ${game.duel.b.split(' ')[0]} - wer kommt weiter?` : '⚔️ Alle Runden vorbei - wer war besser?');
        // Beide werben jetzt um die Stimme
        askActive(gameTurnPrompt(), { silent: true });
      } else {
        const cur = d.turn === 0 ? d.a : d.b;
        // Zeit ist Zeit: die Vorgängerin wird mitten im Satz abgelöst
        cutForTurn();
        ringBell(1);
        addMsg('system', `🔔 ${cur.split(' ')[0]} ist am Zug.`);
        logEvent('msg', { role: 'system', text: `Duell: Runde ${d.round}, ${cur} ist am Zug.` });
      }
    }
  }
  renderGameHud();
}
function voteDuel(name, spoken) {
  if (game.phase !== 'vote') return;   // Doppeltipp zählte doppelt
  game.phase = 'voted';
  const d = game.duel;
  if (game.type === 'tournament') {
    const loser = name === d.a ? d.b : d.a;
    game.tour.history.push({ winner: name, loser, stage: game.tour.stageLabel });
    game.tour.next.push(name);
    addMsg('system', `✓ ${name.split(' ')[0]} kommt weiter, ${loser.split(' ')[0]} scheidet aus.`);
    if (spoken) { setTimeout(nextTournamentMatch, 300); return; }
    els.textInput.value = `${name.split(' ')[0]} kommt weiter, ${loser.split(' ')[0]} scheidet aus.`;
    sendTypedMessage();
    setTimeout(nextTournamentMatch, 300);
    return;
  }
  d.winner = name;
  game.phase = 'finale';
  releaseForced = true;
  if (inDanger) endEdge('Finale');
  const r = gameRecords(); r.duelWins = r.duelWins || {}; r.duelWins[name] = (r.duelWins[name] || 0) + 1; saveGameRecords(r);
  logEvent('msg', { role: 'system', text: 'Duell: Siegerin ' + name });
  if (spoken) { addMsg('system', `👑 ${name.split(' ')[0]} hat gewonnen.`); renderGameHud(); return; }
  els.textInput.value = `${name.split(' ')[0]} hat gewonnen!`;
  sendTypedMessage();
  startAutoForGame();
  renderGameHud();
}
// Eine Erkennung für „gekommen" - vorher wichen Spiel und Aufzeichnung voneinander ab:
// „Ich komme!" beendete das Durchhalten, zählte aber nicht als gekommen (kein Stopp).
const CAME_RE_RAW = /(ich bin (gerade |jetzt )?gekommen|bin gekommen|ich komme( gerade| jetzt)?\s*[!.]*$|gekommen!|\bi(?: just| have|'ve)? came\b|\bi'?m coming\s*[!.]*$|\bi came!?)/i;   // 3.86: auch Englisch
// 4.32: „Ich bin noch nicht gekommen!" zählte als gekommen (wegen „gekommen!") - danach sperrte die App. Verneintes zählt nie.
const NOT_CAME_RE = /(nicht|nie|kein\w*|fast|beinahe|kurz davor)\s+(\p{L}+\s+){0,2}gekommen|komm\w*\s+(noch\s+)?nicht\b|nicht\s+(\p{L}+\s+){0,2}komm|wenn ich komme|bis ich komme|zum kommen|\b(not|never|haven'?t|didn'?t)\b.{0,12}\b(came|come|coming)\b/iu;
const CAME_RE = { test: (t) => { const x = String(t || ''); return CAME_RE_RAW.test(x) && !NOT_CAME_RE.test(x); } };
// Aus dem, was Til sagt oder schreibt: gekommen? Spiel vorbei.
function gameOnUserText(text) {
  if (!game.running) return;
  if (dlRunning()) { if (CAME_RE.test(String(text || '').toLowerCase())) dlFinish(); return; }
  const t = String(text || '').toLowerCase();
  if (!CAME_RE.test(t)) return;
  if (game.type === 'challenge') {
    const el = Date.now() - game.startedAt;
    game.result = Math.min(el, game.phase === 'won' ? el : el);
    game.resultWon = game.phase === 'won';
    const edges = edgeCount - game.edgesAtStart;
    const key = 'challenge_' + game.difficulty + '_' + (game.durationMs / 60000);
    const r = gameRecords();
    const prev = r[key];
    const score = game.resultWon ? game.durationMs : el;
    const better = !prev || (game.resultWon && !prev.won) || (game.resultWon === !!prev.won && (score > prev.ms || (score === prev.ms && edges < prev.edges)));
    if (better) { r[key] = { ms: score, edges, won: game.resultWon, at: Date.now() }; saveGameRecords(r); }
    const bw = settleBets(el, game.resultWon);
    addMsg('system', (game.resultWon ? `🏆 Challenge geschafft! ${fmtTime(game.durationMs)}, ${edges} Kanten.` : `💦 Gekommen nach ${fmtTime(el)} von ${fmtTime(game.durationMs)} (${edges} Kanten).`) + (better ? ' Neuer Rekord!' : '')
      + (bw ? `\n🎲 Wette gewonnen: ${bw.name.split(' ')[0]} (${bw.ms ? 'getippt ' + fmtTime(bw.ms) : 'hat aufs Durchhalten gesetzt'}).` : ''));
  }
  game.phase = 'over';
  autoPlaying = false; setAutoStatus(false);
  renderGameHud();
}
function endGame(reason) {
  if (!game.running) return;
  // Entdecken: Was bis hierher gemessen wurde, geht nicht mehr verloren -
  // auch wenn das Spiel durch „Gekommen", Stopp oder die Pause endet.
  try { if (game.type === 'discover' && game.disc && !game.disc.saved && game.disc.results && game.disc.results.length) discFinish(); } catch (e) { quietErr(e); }
  clearInterval(game.timer);
  stopDiscVoice();
  if (game.disc && game.disc.origCast) { characters = game.disc.origCast; game.disc.origCast = null; saveCharacters(); }
  game.running = false;
  game.choices = [];
  releaseForced = false;
  // Was das Spiel zuletzt erzwungen hat (z. B. 190 Hübe im harten Durchhalten),
  // darf nicht einfach weiterlaufen.
  [device1, device2].forEach(d => { try { d.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); } });
  if (autoPlaying) { autoPlaying = false; setAutoStatus(false); }
  logEvent('msg', { role: 'system', text: 'Spiel beendet (' + reason + ').' });
  if (reason === 'aufgegeben') addMsg('system', '🏳️ Challenge aufgegeben.');
  try { writeDiaries(history.slice()); } catch (e) { quietErr(e); }
  renderGameHud();
  updateGameOptions();
}
// Abenteuer: die WAHL-Zeile aus der Antwort holen
function extractChoices(text) {
  const lines = String(text || '').split('\n');
  let choices = [];
  const kept = lines.filter(l => {
    const m = l.match(/^\s*[*_]*\s*(wahl|optionen|entscheidung|möglichkeiten)\s*[*_]*\s*:\s*(.+)$/i);
    if (!m) return true;
    choices = m[2].split(/\s*\|\s*|\s+\/\s+|\s*\d\)\s*/).map(x => x.replace(/^[-*•\s]+|[*_]+$/g, '').trim()).filter(x => x && x.length <= 80).slice(0, 3);
    return false;
  });
  return { text: kept.join('\n').trim(), choices };
}

function setAutoStatus(on) {
  els.autoBtn.textContent = on ? '⏸ Geschichte' : '▶ Geschichte';
  els.autoBtn.classList.toggle('btn-primary', on);
}

const AUTO_CONTINUE_PROMPTS = [
  '(Führe die Szene von dir aus weiter, ohne auf eine Antwort von mir zu warten. Halte den nächsten Teil kurz.)',
  '(Mach von dir aus weiter. Lass die Handlung einen kleinen Schritt voranschreiten, nicht nur die Stimmung wiederholen.)',
  '(Erzähl weiter, aber bring etwas Neues in die Situation ein statt das Bisherige zu wiederholen.)',
  '(Setz die Szene fort. Kurz halten, aber die Handlung soll sich spürbar weiterentwickeln.)',
];

let autoLoopToken = 0;
// Im Duell/Turnier keine neue Antwort mehr anfangen, wenn der Zug gleich endet
function turnAlmostOver() {
  if (!game.running || !(game.type === 'duel' || game.type === 'tournament') || game.phase !== 'play') return false;
  return game.duel.turnMs - (Date.now() - game.duel.turnStarted) < 7000;
}
// Zugwechsel: laufende Antwort sofort beenden und mit der neuen Figur weitermachen
function cutForTurn() {
  autoLoopToken++;          // alte Schleife beendet sich, ohne den Selbstlauf auszuschalten
  try { interruptPlayback(); } catch (e) { quietErr(e); }
  autoPlaying = true; setAutoStatus(true);
  setTimeout(() => { if (autoPlaying && game.running) runAutoLoop(); }, 450);
}
async function runAutoLoop() {
  const myLoop = ++autoLoopToken;
  while (autoPlaying && myLoop === autoLoopToken) {
    if (discPausesAuto()) { await new Promise(r => setTimeout(r, 1000)); continue; }
    if (turnAlmostOver()) { await new Promise(r => setTimeout(r, 500)); continue; }
    autoStepCount += 1;
    // Im Spiel steht der Spielstand direkt in der Anweisung für diese Antwort -
    // nur im Systemtext ging er unter, die Figuren wussten nichts vom Duell.
    const arriving = typeof guidedOn === 'function' && guidedOn() && guidedPhase() === 'ankommen';
    if (arriving && autoStepCount > 1) {
      // beim Ankommen Luft lassen: erst ausreden lassen, dann eine kleine Pause, damit Til sich vorbereiten oder antworten kann
      while (activeReplies > 0 && autoPlaying && myLoop === autoLoopToken) await new Promise(r => setTimeout(r, 500));
      await new Promise(r => setTimeout(r, 9000 + Math.random() * 6000));
      if (!autoPlaying || myLoop !== autoLoopToken) break;
    }
    const hsOn = typeof hsp !== 'undefined' && hsp.active && !hsp.joined;
    const hostOn = typeof hostActive === 'function' && hostActive() && host.stage === 'smalltalk';
    const hostIntro = typeof hostActive === 'function' && hostActive() && host.stage === 'present';
    const prompt = gameTurnPrompt() || (hostIntro ? '(Weiter mit der Vorstellung, wie oben beschrieben.)' : hostOn ? '(Die Madame plaudert kurz weiter mit Til und kündigt an, dass sie ihm gleich die Damen des Hauses vorstellt.)' : hsOn ? HS_PROMPTS[Math.floor(Math.random() * HS_PROMPTS.length)] : arriving ? GUIDED_ARRIVE_PROMPTS[Math.floor(Math.random() * GUIDED_ARRIVE_PROMPTS.length)] : AUTO_CONTINUE_PROMPTS[Math.floor(Math.random() * AUTO_CONTINUE_PROMPTS.length)]);
    // Die nächste Fortsetzung startet, sobald der letzte Abschnitt der
    // laufenden zu sprechen beginnt - sie entsteht im Hintergrund und folgt
    // ohne lange Pause. Vorher wurde erst nach dem letzten Wort angefragt.
    let nearResolve;
    const near = new Promise(r => { nearResolve = r; });
    const run = askActive(prompt, { silent: true, autoStep: autoStepCount, onNearEnd: nearResolve });
    let failed = false; run.then(ok => { if (!ok) failed = true; }, () => { failed = true; });
    const outcome = await Promise.race([near.then(() => 'near'), run.then(ok => (ok ? 'done' : 'fail'))]);
    if (myLoop !== autoLoopToken) return;   // durch einen Zugwechsel ersetzt
    // 3.98: Auch bei einem Fehler meldet die Antwort „gleich fertig" - dann lief die nächste Anfrage sofort los,
    // scheiterte wieder, und so weiter, bis die App einfror. Kurz nachsehen, ob die Antwort gescheitert ist.
    if (outcome === 'near') await new Promise(r => setTimeout(r, 0));
    if (outcome === 'fail' || failed) break; // stop the loop on error instead of spamming failed requests
    if (!autoPlaying) break;
    if (outcome === 'done') await new Promise(r => setTimeout(r, 300));
  }
  if (myLoop !== autoLoopToken) return;
  autoPlaying = false;
  setAutoStatus(false);
}

els.autoBtn.onclick = () => {
  autoPlaying = !autoPlaying;
  if (autoPlaying) autoStepCount = 0; // fresh story arc each time it's (re)started
  setAutoStatus(autoPlaying);
  if (autoPlaying) runAutoLoop();
};

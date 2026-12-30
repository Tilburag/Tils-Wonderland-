// ---------- Gedächtnis ----------
// Zwei Ebenen: was ALLE Figuren über mich wissen (Vorlieben, Grenzen, Name) und
// was JEDE Figur für sich erlebt hat, einschließlich der anderen Figuren, mit
// denen sie schon eine Szene hatte. Geschrieben wird nur auf Knopfdruck
// ("Erinnern"), gelesen bei jedem Aufruf. Beides ist begrenzt, damit die
// Anfragen nicht mit jedem Gespräch länger und teurer werden.
const MEMORY_MAX_PROFILE = 1500;
const MEMORY_MAX_FIGURE = 1800;

function loadMemoryMap() {
  try { return JSON.parse(localStorage.getItem('companion_figureMemory') || '{}') || {}; }
  catch (e) { return {}; }
}
// 4.39: „Selbst gelernt" - steht auf der Karteikarte der Figur (aktuelle Version), ohne neue Version anzulegen
function figureLearned(figureId) { try { const f = getFigure(figureId); return ((f && latestVersion(f)) || {}).learned || ''; } catch (e) { return ''; } }
function setFigureLearned(figureId, text) {
  const f = getFigure(figureId); const v = f && latestVersion(f); if (!v) return;
  v.learned = String(text || '').slice(0, 700); saveArchive();
  try { characters.forEach(c => { if (c.figureId === figureId) c.learned = v.learned; }); saveCharacters(); } catch (e) { quietErr(e); }
}
function figureMemory(figureId) {
  return String(loadMemoryMap()[figureId] || '').trim();
}
function setFigureMemory(figureId, text) {
  const map = loadMemoryMap();
  const clean = String(text || '').trim().slice(0, MEMORY_MAX_FIGURE);
  if (clean) map[figureId] = clean; else delete map[figureId];
  safeSet('companion_figureMemory', JSON.stringify(map));
}
// Das gemeinsame Wissen gehört zum Ich: Jedes Ich hat sein eigenes, damit die
// Figuren auf verschiedene Ichs unterschiedlich reagieren. Ist kein Ich in der
// Besetzung, gilt das allgemeine (früher das einzige).
function loadMeProfiles() {
  try { return JSON.parse(localStorage.getItem('companion_meProfiles') || '{}') || {}; }
  catch (e) { return {}; }
}
function globalProfile() {
  return (localStorage.getItem('companion_sharedProfile') || '').trim();
}
function meProfileKey() {
  const me = typeof userCharacter === 'function' ? userCharacter() : null;
  return me && me.figureId ? me.figureId : null;
}
function sharedProfile(figId) {
  const key = figId === undefined ? meProfileKey() : figId;
  if (!key) return globalProfile();
  return String(loadMeProfiles()[key] || '').trim();
}
function setSharedProfile(text, figId) {
  const key = figId === undefined ? meProfileKey() : figId;
  const clean = String(text || '').trim().slice(0, MEMORY_MAX_PROFILE);
  if (!key) { safeSet('companion_sharedProfile', clean); return; }
  const map = loadMeProfiles();
  if (clean) map[key] = clean; else delete map[key];
  safeSet('companion_meProfiles', JSON.stringify(map));
}
// Einmalig: Das bisherige gemeinsame Wissen bekommt jedes vorhandene Ich als
// Ausgangspunkt mit - danach entwickeln sie sich getrennt.
function migrateProfilesToMe() {
  if (localStorage.getItem('companion_meProfilesMoved') === 'true') return;
  const global = globalProfile();
  if (global) {
    const map = loadMeProfiles();
    figureArchive.forEach(f => {
      const v = latestVersion(f);
      if (v && v.isUser && !map[f.id]) map[f.id] = global;
    });
    safeSet('companion_meProfiles', JSON.stringify(map));
  }
  safeSet('companion_meProfilesMoved', 'true');
}

// Was ich an Sprache mag - meine eigene Vorgabe, getrennt vom Gedächtnis, das
// "Erinnern" jederzeit umschreiben darf. Beim ersten Start mit dem vorbelegt,
// was ich mir ausdrücklich gewünscht habe.
const USER_STYLE_DEFAULT = 'Ich mag es deutlich und konkret. Sagt die Dinge beim Namen - Schwanz, Penis, Eichel, Hoden, Anus, Brüste, Nippel, Muschi - und beschreibt genau, was ihr tut, statt nur "hoch" und "runter" zu sagen. Zum Beispiel: "Ich fahre mit der Hand in deine Hose und packe deinen Schwanz." oder "Ich lecke mit meiner Zunge über deine Eichel." Beschreibt die Szene so, dass ich sie vor mir sehe.';
function userStyleText() {
  const v = localStorage.getItem('companion_userStyle');
  return v === null ? USER_STYLE_DEFAULT : v;
}
// Einmalig: Die bisher allgemeine Vorgabe wandert in jedes vorhandene Ich,
// das noch keine eigene hat. Die allgemeine bleibt als Rückfall erhalten.
function migrateUserStyleToMe() {
  if (localStorage.getItem('companion_userStyleMoved') === 'true') return;
  const global = userStyleText();
  let moved = 0;
  (typeof figureArchive !== 'undefined' ? figureArchive : []).forEach(f => {
    const v = latestVersion(f);
    if (v && v.isUser && !(v.userStyle || '').trim()) { v.userStyle = global; moved++; }
  });
  (typeof characters !== 'undefined' ? characters : []).forEach(c => { if (c.isUser && !(c.userStyle || '').trim()) c.userStyle = global; });
  try { if (moved) saveArchive(); saveCharacters(); } catch (e) { quietErr(e); }
  safeSet('companion_userStyleMoved', 'true');
}

function userStyleBlock() {
  // Das Ich in der Besetzung bringt seine eigene Vorgabe mit; ohne Ich gilt
  // die bisherige allgemeine.
  const me = typeof userCharacter === 'function' ? userCharacter() : null;
  const t = (me && me.userStyle && me.userStyle.trim() ? me.userStyle : userStyleText()).trim();
  return t ? `\n\nSO MAG ICH ES - meine eigene Vorgabe, sie gilt für jede Figur:\n${t}` : '';
}

// 5.05: „Schon erwähnt"-Buchführung (Forschungsbericht): Die Figuren erzählten jedes Mal dieselben Erinnerungen
// (Seidenbinde, Ein-Minuten-Challenge). Was in diesem Gespräch schon vorkam, fällt weg; was in den letzten Tagen
// schon erzählt wurde, kommt nach hinten mit dem Hinweis „nicht wieder aufwärmen"; passend zu meinem letzten Satz kommt nach vorn.
const MEM_STOP = new Set('aber alles als also auch dass dein deine dich dieser diese dir doch eine einem einen einer erst etwas euch habe haben hatte immer jetzt kann kein keine mehr mein meine mich mir mit nach nicht noch nur oder schon sehr sich sein seine sind soll ueber über und unter viel vom von war waren weil wenn werden wieder wird wollte zum zur heute gestern mal ganz beim'.split(' '));
function memWords(s) { return String(s || '').toLowerCase().replace(/^\s*\d{1,2}\.\d{1,2}\.\d{2,4}\s*/, '').split(/[^\p{L}]+/u).filter(w => w.length >= 5 && !MEM_STOP.has(w)); }
function memUsedAll() { try { return JSON.parse(localStorage.getItem('companion_memUsed') || '{}'); } catch (e) { return {}; } }
function memFresh(figId, mem) {
  if (!mem) return mem;
  const lines = String(mem).split('\n').map(s => s.trim()).filter(Boolean); if (lines.length < 2) return mem;
  // 5.41: je Antwort vergleichen. Vorher zählten alle Wörter des ganzen Gesprächs zusammen - nach einigen Runden galt
  // fast jede Erinnerung als „schon erzählt", und die Figuren hatten gegen Ende des Abends kaum noch Gedächtnis.
  const said = (typeof history !== 'undefined' ? history : []).filter(m => m.role === 'assistant').map(m => new Set(memWords(typeof m.content === 'string' ? m.content : '')));
  const lastUser = [...(typeof history !== 'undefined' ? history : [])].reverse().find(m => m.role === 'user');
  const want = new Set(memWords(lastUser && typeof lastUser.content === 'string' ? lastUser.content : ''));
  const used = memUsedAll(), mine = used[figId] || {}, now = Date.now();
  const key = l => memWords(l).slice(0, 6).join(' ');
  const fresh = [], recent = [];
  let changed = false;
  lines.forEach(l => {
    const w = memWords(l); if (!w.length) { fresh.push({ l, s: 0 }); return; }
    const need = Math.min(4, Math.max(Math.min(2, w.length), Math.ceil(w.length * 0.5)));
    if (said.some(S => w.filter(x => S.has(x)).length >= need)) { if (mine[key(l)] !== now) { mine[key(l)] = now; changed = true; } return; }   // in diesem Gespräch schon erzählt
    const score = w.filter(x => want.has(x)).length;
    if (mine[key(l)] && now - mine[key(l)] < 4 * 86400000) recent.push({ l, s: score }); else fresh.push({ l, s: score });
  });
  if (changed && !testConvOn()) { used[figId] = Object.fromEntries(Object.entries(mine).filter(([, v]) => now - v < 30 * 86400000).slice(-120)); safeSet('companion_memUsed', JSON.stringify(used)); }
  fresh.sort((a, b) => b.s - a.s); recent.sort((a, b) => b.s - a.s);
  return fresh.map(x => x.l).join('\n') + (recent.length ? '\n(Neulich schon erzählt - nicht wieder aufwärmen, außer ich spreche es an:) ' + recent.map(x => x.l).join(' · ') : '');
}
// 5.06: Floskel-Zähler über mehrere Abende (Forschungsbericht: „Antislop" - eigene Lieblingswendungen erkennen
// und gezielt vermeiden). Gezählt werden Vierwort-Wendungen aus den Antworten; was in 14 Tagen mindestens 4-mal kam,
// steht als „bitte anders sagen" in der Anweisung. Testgespräche zählen nicht.
const PHRASE_SEEN = new Set();
function phraseTired(lastAsst, plainLine) {
  let P = {}; try { P = JSON.parse(localStorage.getItem('companion_phrases') || '{}'); } catch (e) { P = {}; }
  const now = Date.now(); let changed = false;
  if (!(typeof testConvOn === 'function' && testConvOn())) {
    lastAsst.forEach(c => {
      const key = c.length + ':' + c.slice(0, 40); if (PHRASE_SEEN.has(key)) return; PHRASE_SEEN.add(key);
      const seen = new Set();
      c.split(/\n+/).map(plainLine).forEach(l => {
        const w = l.toLowerCase().replace(/[^\p{L} ]/gu, ' ').split(/\s+/).filter(Boolean);
        for (let i = 0; i + 4 <= w.length; i++) {
          const g = w.slice(i, i + 4); if (g.filter(x => x.length >= 4).length < 2) continue;   // nur Wendungen mit Inhalt
          const ph = g.join(' '); if (seen.has(ph)) continue; seen.add(ph);
          const e = P[ph] || { n: 0, t: now }; e.n++; e.t = now; P[ph] = e; changed = true;
        }
      });
    });
  }
  if (changed) {
    const keep = Object.entries(P).filter(([, e]) => now - e.t < 14 * 86400000).sort((a, b) => b[1].n - a[1].n || b[1].t - a[1].t).slice(0, 600);
    P = Object.fromEntries(keep); safeSet('companion_phrases', JSON.stringify(P));
  }
  return Object.entries(P).filter(([, e]) => e.n >= 4).sort((a, b) => b[1].n - a[1].n).slice(0, 8).map(([ph]) => ph);
}
// 5.11: Gedächtnis aufräumen - findet Erinnerungen aus Testgesprächen, Technik-Kram (Mikrofon, Gerät, App, Fehler)
// und doppelte Einträge. Zeigt alles vorher an; gelöscht wird nur, was angehakt bleibt.
const MEM_JUNK_RE = /(\b(test|tests|testgespräch|testlauf|testrunde|getestet|ausprobiert)\b|mikrofon|scribe|spracherkennung|bluetooth|einstellung|protokoll|claude|\bapp\b|absturz|neu ?laden|\bupdate\b|\bversion\b|ki-modell|venice|elevenlabs|faptap|intiface|\bakku\b|\bwlan\b)/i;
function memCleanFind() {
  const map = loadMemoryMap(), out = [];
  Object.entries(map).forEach(([fid, text]) => {
    const f = (typeof getFigure === 'function') ? getFigure(fid) : null; const name = f && latestVersion(f) ? latestVersion(f).name : fid;
    const lines = String(text || '').split('\n').map(s => s.trim()).filter(Boolean); const seen = [];
    lines.forEach((l, i) => {
      let why = '';
      if (MEM_JUNK_RE.test(l)) why = 'Test/Technik';
      else { const w = new Set(memWords(l)); if (w.size >= 3) { const dup = seen.find(s => { const hit = [...w].filter(x => s.has(x)).length; return hit / w.size >= 0.75; }); if (dup) why = 'doppelt'; } seen.push(w); }
      if (why) out.push({ kind: 'fig', id: fid, name, line: l, why, idx: i });
    });
  });
  String(globalProfile() || '').split('\n').map(s => s.trim()).filter(Boolean).forEach(l => { if (MEM_JUNK_RE.test(l)) out.push({ kind: 'profile', name: 'Was alle über dich wissen', line: l, why: 'Test/Technik' }); });
  // 5.12: auch „Selbst gelernt" auf den Karteikarten
  (typeof figureArchive !== 'undefined' ? figureArchive : []).forEach(f => { const v = latestVersion(f); if (!v || !v.learned) return; String(v.learned).split(/\n|(?<=[.!?])\s+/).map(s => s.trim()).filter(Boolean).forEach(l => { if (MEM_JUNK_RE.test(l)) out.push({ kind: 'learned', id: f.id, name: v.name + ' (selbst gelernt)', line: l, why: 'Test/Technik' }); }); });
  return out;
}
function memCleanOpen() {
  const found = memCleanFind();
  let m = document.getElementById('memCleanModal'); if (m) m.remove();
  m = document.createElement('div'); m.id = 'memCleanModal';
  m.style.cssText = 'position:fixed; inset:0; z-index:9000; background:rgba(0,0,0,0.6); display:flex; align-items:center; justify-content:center; padding:12px;';
  const rows = found.map((x, k) => `<label style="display:flex; gap:8px; align-items:flex-start; padding:6px 0; border-bottom:1px solid var(--line, #333); font-size:13.5px;"><input type="checkbox" data-k="${k}" checked style="width:auto; margin-top:3px;"><span><b>${esc(x.name.split(' ')[0])}</b> · <i>${x.why}</i><br>${esc(x.line)}</span></label>`).join('');
  m.innerHTML = `<div style="max-width:520px; width:100%; max-height:85vh; overflow:auto; background:var(--bg-panel, #222); border-radius:18px; padding:16px;">
    <h3 style="margin:0 0 6px;">🧹 Gedächtnis aufräumen</h3>
    <p class="hint" style="margin:0 0 8px;">${found.length ? `${found.length} Einträge sehen nach Test, Technik oder Doppelung aus. Hake ab, was bleiben soll - gelöscht wird nur, was angehakt ist.` : 'Nichts gefunden - das Gedächtnis sieht sauber aus.'}</p>
    ${rows}
    <div style="display:flex; gap:8px; margin-top:12px;">${found.length ? '<button type="button" class="btn-primary mc-go" style="flex:1;">Angehakte löschen</button>' : ''}<button type="button" class="btn-secondary mc-close" style="flex:1;">Schließen</button></div></div>`;
  document.body.appendChild(m);
  m.querySelector('.mc-close').onclick = () => m.remove();
  const go = m.querySelector('.mc-go');
  if (go) go.onclick = () => {
    const pick = [...m.querySelectorAll('input[data-k]')].filter(c => c.checked).map(c => found[+c.dataset.k]);
    const map = loadMemoryMap(); let n = 0;
    const byFig = {}; pick.filter(x => x.kind === 'fig').forEach(x => { (byFig[x.id] = byFig[x.id] || new Set()).add(x.line); });
    Object.entries(byFig).forEach(([fid, del]) => { const keep = String(map[fid] || '').split('\n').filter(l => { if (del.has(l.trim())) { n++; return false; } return true; }); setFigureMemory(fid, keep.join('\n')); });
    const ldel = {}; pick.filter(x => x.kind === 'learned').forEach(x => { (ldel[x.id] = ldel[x.id] || []).push(x.line); });
    Object.entries(ldel).forEach(([fid, del]) => { let t = figureLearned(fid); del.forEach(d => { if (t.includes(d)) { t = t.replace(d, '').replace(/\s{2,}/g, ' '); n++; } }); setFigureLearned(fid, t.trim()); });
    const pdel = new Set(pick.filter(x => x.kind === 'profile').map(x => x.line));
    if (pdel.size) { const keep = String(globalProfile() || '').split('\n').filter(l => { if (pdel.has(l.trim())) { n++; return false; } return true; }); safeSet('companion_sharedProfile', keep.join('\n')); }
    logEvent('msg', { role: 'system', text: `🧹 Gedächtnis aufgeräumt: ${n} Einträge gelöscht.` });
    showToast(`${n} Einträge aus dem Gedächtnis gelöscht`); m.remove();
  };
}
document.addEventListener('click', (e) => { if (e.target && e.target.id === 'memCleanBtn') memCleanOpen(); });
function memoryBlock() {
  const parts = [];
  const profile = sharedProfile();
  if (profile) parts.push(`Was ihr alle über mich wisst:\n${dropBanned(profile)}`);
  characters.filter(c => !c.isUser && !c.isNarrator && c.figureId).forEach(c => {
    const mem = memFresh(c.figureId, dropBanned(figureMemory(c.figureId)));
    if (mem) parts.push(`Woran sich ${c.name} erinnert - das weiß nur ${c.name}, die anderen nur, wenn sie dabei waren:\n${mem}`);
  });
  if (!parts.length) return '';
  return '\n\nGEDÄCHTNIS - das ist früher geschehen und gilt weiter. Greift es auf, wo es passt, beiläufig und ohne es aufzuzählen:\n\n'
    + parts.join('\n\n') + threadBlock() + memoryNudge();
}
// ---------- Handlungsfaden (Serie): je Besetzung, wo die Geschichte steht ----------
function threadsAll() { try { return JSON.parse(localStorage.getItem('companion_threads') || '{}'); } catch (e) { return {}; } }
function threadKey(figs) { return figs.map(c => c.figureId).filter(Boolean).sort().join('|'); }
function saveThread(figs, f) {
  const all = threadsAll(), k = threadKey(figs); if (!k) return;
  all[k] = { stand: String(f.stand || '').slice(0, 400), offen: (Array.isArray(f.offen) ? f.offen : [f.offen]).filter(Boolean).map(x => String(x).slice(0, 160)).slice(0, 4), next: String(f.naechstes || '').slice(0, 200), names: figs.map(c => c.name), ids: figs.map(c => c.figureId), t: Date.now(), ep: ((all[k] || {}).ep || 0) + 1 };
  const keys = Object.keys(all).sort((a, b) => all[b].t - all[a].t).slice(0, 30); const keep = {}; keys.forEach(x => keep[x] = all[x]);
  safeSet('companion_threads', JSON.stringify(keep));
}
function threadFor(figs) {
  const all = threadsAll(), k = threadKey(figs); if (all[k]) return all[k];
  const ids = new Set(figs.map(c => c.figureId));
  return Object.entries(all).map(([kk, v]) => ({ v, ov: kk.split('|').filter(x => ids.has(x)).length })).filter(x => x.ov > 0).sort((a, b) => b.ov - a.ov || b.v.t - a.v.t).map(x => x.v)[0] || null;
}
function threadBlock() {
  try {
    const figs = characters.filter(c => !c.isUser && !c.isNarrator && c.figureId), th = threadFor(figs); if (!th || !th.stand) return '';
    const n = (typeof history !== 'undefined' ? history : []).filter(m => m.role === 'assistant').length, early = n < 4;
    const exact = threadKey(figs) === threadKey(th.names.map(nm => figs.find(c => c.name === nm) || { figureId: '?' }));
    return `\n\nFORTSETZUNG (Folge ${th.ep + 1} - wie eine Serie)${exact ? '' : ' - nicht alle von damals sind dabei'}: Bisher: ${th.stand}${th.offen && th.offen.length ? ' Offene Fäden: ' + th.offen.join('; ') + '.' : ''}${th.next ? ' Vorgemerkt für dieses Mal: ' + th.next : ''}${early ? '\nJETZT, zu Beginn: Knüpft spürbar daran an (ein offener Faden, ein Versprechen, eine Anspielung) und führt es weiter - nicht nacherzählen, sondern weitermachen, als wäre kaum Zeit vergangen. Passt es nicht zur neuen Szene, genügt eine kurze Anspielung.' : '\nGreift offene Fäden auf, wenn es passt, und löst sie im Lauf der Zeit ein.'}`;
  } catch (e) { return ''; }
}
// ---------- Überraschungen: ein unsichtbarer Regisseur wirft ab und zu eine Wendung in die Szene ----------
// Nicht vorher angekündigt (Til soll überrascht werden), nie zweimal dieselbe in einer Sitzung, passend zur Besetzung.
const TWISTS = [
  { id: 'ort', name: 'Ortswechsel', need: () => true, text: 'Eine Figur zieht Til mitten im Moment an einen anderen Ort (Dusche, Balkon, Küchentisch, Auto, Treppenhaus, Sauna … etwas, das zur Szene passt) - die Umgebung verändert alles.', dev: 'beim Wechsel kurz <<halten 3s>>, am neuen Ort neu anfangen (z. B. <<muster kaskade langsam>>)' },
  { id: 'rollen', name: 'Rollentausch', need: (cs) => cs.length >= 1, text: 'Die Figur, die bisher eher folgt, übernimmt überraschend die Führung - oder die Führende gibt sie demonstrativ ab und lässt sich führen. Spürbarer Machtwechsel.', dev: 'der Wechsel ist am Gerät deutlich: anderes Tempo, andere Art (z. B. <<muster spirale mittel>> oder <<muster tauchen langsam>>)' },
  { id: 'wette', name: 'Wette', need: (cs) => cs.length >= 2, text: 'Die Figuren schließen eine Wette ab, wer Til zuerst zum Stöhnen / an den Rand bringt - abwechselnd, mit Zeit und Regeln. Sie zählen mit und necken sich.', dev: 'jede hat ihren Zug: Wechsel mit Pause, jede in ihrer Art (<<muster herzschlag mittel>>, <<muster wirbel mittel>> …)' },
  { id: 'augen', name: 'Augenbinde', need: () => true, text: 'Til bekommt die Augen verbunden (Seidentuch, Hand, Krawatte). Ab jetzt weiß er nicht, wer was tut - die Figuren flüstern, wechseln heimlich, raten lassen.', dev: 'unvorhersehbar: Pausen, plötzliche Wechsel (<<muster locken mittel>>, <<halten 2s>>, <<muster stottern mittel>>)' },
  { id: 'stoerung', name: 'Unterbrechung', need: () => true, text: 'Etwas stört: das Telefon klingelt, jemand klopft, eine Nachricht kommt - eine Figur macht trotzdem leise weiter oder zwingt Til, still zu bleiben. Heimlichkeit, Nervenkitzel.', dev: 'erst Stillstand <<halten 4s>>, dann ganz leise und langsam weiter (<<muster schaukeln langsam>>)' },
  { id: 'requisit', name: 'Requisit', need: () => true, text: 'Eine Figur holt etwas Neues dazu, das zu ihren Vorlieben passt (warmes Öl, Eiswürfel, Feder, Seidenband, Handschellen, ein Spielzeug) und setzt es sofort ein.', dev: 'die neue Empfindung zeigt sich am Gerät: zuerst ganz zart, dann deutlich anders als vorher' },
  { id: 'gestaendnis', name: 'Geständnis', need: () => true, text: 'Eine Figur gesteht mitten im Moment eine Fantasie, die sie Til noch nie erzählt hat - und fragt, ob sie es jetzt mit ihm ausprobieren darf. Bei Ja: behutsam beginnen.', dev: 'beim Geständnis langsamer (<<muster atem langsam>>), beim Ausprobieren <<muster treppe langsam>>' },
  { id: 'eifersucht', name: 'Eifersucht', need: (cs) => cs.length >= 2, text: 'Eine Figur wird eifersüchtig oder fühlt sich übergangen und fordert Til für sich ein - die andere reagiert nach ihrem Charakter (lacht, kontert, macht mit).', dev: 'Wechsel zur Fordernden, spürbar drängender (<<muster steigern mittel>>)' },
  { id: 'bruch', name: 'Tempo-Bruch', need: () => true, text: 'Mitten im schnellsten Moment hört die führende Figur abrupt auf - Stille, Blickkontakt, ein Satz - und fängt dann quälend langsam von vorne an.', dev: 'genau so: <<muster verweigern mittel>>' },
  { id: 'kommando', name: 'Kommando an Til', need: () => true, text: 'Die Figuren geben Til die Kontrolle: Er soll sagen, was als Nächstes passiert, wer was tut und wie schnell - sie fragen ihn direkt und warten auf seine Antwort.', dev: 'beim Fragen <<muster schaukeln langsam>> - bis er antwortet' },
  { id: 'zuschauen', name: 'Zuschauen', need: (cs) => cs.length >= 2, text: 'Eine Figur lehnt sich zurück und schaut nur zu, während die andere weitermacht - sie kommentiert leise, gibt Anweisungen, spielt dabei an sich selbst.', dev: 'nur noch die Art der Aktiven am Gerät' },
  { id: 'spiegel', name: 'Spiegel', need: () => true, text: 'Eine Figur zieht Til vor einen Spiegel oder schaltet die Kamera an - sie will, dass er zusieht, wie sie ihn verwöhnt, und beschreibt, was sie sieht.', dev: 'langsam und ausgiebig (<<muster ebbe_flut mittel>>)' },
];
const twistState = { lastN: -1, lastText: '', used: new Set(), nextAt: 6 };
function twistActiveNow() { try { twistBlock(); return !!twistState.lastText; } catch (e) { return false; } }
function twistBlock() {
  try {
    const mode = twistSetting(); if (mode === 'aus') return '';
    if (typeof guidedOn === 'function' && guidedOn() && /ankommen|nachglühen/.test(guidedPhase())) return '';
    if (typeof hsp !== 'undefined' && hsp.active && !hsp.joined) return '';   // beim Ankommen und Nachglühen keine Wendungen
    const n = (typeof history !== 'undefined' ? history : []).filter(m => m.role === 'assistant').length;
    if (n < 2) { twistState.used.clear(); twistState.nextAt = mode === 'oft' ? 4 + Math.floor(Math.random() * 2) : mode === 'selten' ? 9 + Math.floor(Math.random() * 4) : 5 + Math.floor(Math.random() * 3); }
    if (twistState.lastN === n) return twistState.lastText || '';
    twistState.lastN = n; twistState.lastText = '';
    if (n < twistState.nextAt) return '';
    const gap = mode === 'oft' ? [4, 6] : mode === 'selten' ? [9, 13] : [5, 8];
    twistState.nextAt = n + gap[0] + Math.floor(Math.random() * (gap[1] - gap[0] + 1));
    const cs = characters.filter(c => !c.isUser && !c.isNarrator);
    const txt = cs.map(c => (c.core || '') + ' ' + (c.notes || '')).join(' ').toLowerCase();
    const pool = TWISTS.filter(t => t.need(cs) && !twistState.used.has(t.id));
    if (!pool.length) return '';
    // passend gewichten: Fessel/Peitsche-Vorlieben → Requisit/Augenbinde, Beziehungen → Eifersucht/Wette
    const w = t => 1 + (/fessel|seil|handschell|augenbind|peitsch|öl|eis/.test(txt) && /requisit|augen/.test(t.id) ? 1.5 : 0) + (cs.length >= 2 && relationsBlock() && /eifersucht|wette|zuschauen/.test(t.id) ? 1 : 0) + (/zuschau|spiegel|beobacht/.test(txt) && /spiegel|zuschauen/.test(t.id) ? 1 : 0);
    const tot = pool.reduce((a, t) => a + w(t), 0); let r = Math.random() * tot, pick = pool[0];
    for (const t of pool) { r -= w(t); if (r <= 0) { pick = t; break; } }
    twistState.used.add(pick.id);
    try { logEvent('msg', { role: 'system', text: `🎲 Wendung (für dich geheim): ${pick.name}` }); } catch (e) { quietErr(e); }
    return (twistState.lastText = `\n\nWENDUNG (nur für diese Antwort, nicht ankündigen, nicht erklären - es passiert einfach, aus der Situation heraus und passend zu den Figuren): ${pick.text} Am Gerät: ${pick.dev}. Danach geht die Szene mit dieser Wendung weiter.`);
  } catch (e) { return ''; }
}
// Erinnerungs-Impuls: zu Beginn einer Sitzung und etwa jede fünfte Antwort greift eine anwesende Figur
// eine konkrete, länger nicht genutzte Erinnerung auf (vorher kamen Erinnerungen kaum je zur Sprache)
const memNudge = { used: new Set(), lastN: -1, lastText: '' };
function memoryNudge() {
  try {
    // nach Anzahl der Antworten in diesem Gespräch (der Aufbau der Anweisung kann mehrmals je Antwort laufen)
    const n = (typeof history !== 'undefined' ? history : []).filter(m => m.role === 'assistant').length;
    if (memNudge.lastN === n) return memNudge.lastText || '';
    memNudge.lastN = n; memNudge.lastText = '';
    if (!(n === 0 || n % 5 === 4)) return '';
    const cands = [];
    characters.filter(c => !c.isUser && !c.isNarrator && c.figureId).forEach(c => (figureMemory(c.figureId) || '').split('\n').map(l => l.replace(/^[-•*\s]+/, '').trim()).filter(l => l.length > 12 && !memNudge.used.has(l)).forEach(l => cands.push({ who: c.name, l })));
    if (!cands.length) return '';
    const pick = cands[Math.floor(Math.random() * Math.min(cands.length, 12)) + Math.max(0, cands.length - 12)] || cands[cands.length - 1];
    memNudge.used.add(pick.l);
    try { logEvent('msg', { role: 'system', text: `Erinnerungs-Impuls: ${pick.who} - ${pick.l.slice(0, 80)}` }); } catch (e) { quietErr(e); }
    return (memNudge.lastText = `\n\nERINNERUNGS-IMPULS (nur für diese Antwort): ${pick.who} greift diese Erinnerung konkret auf - als Anspielung, Necken, Frage oder Vergleich mit jetzt, in eigenen Worten, nicht als Bericht: „${pick.l}"`);
  } catch (e) { return ''; }
}

function buildRememberPrompt(figures, transcript) {
  const me = userCharacter();
  const old = figures.map(c => `${c.name}:\n${figureMemory(c.figureId) || '(noch leer)'}`).join('\n\n');
  const figureKeys = figures.map(c => `"${c.name}": "..."`).join(', ');
  return `Du führst das Gedächtnis von Figuren in einem fortlaufenden Rollenspiel. Unten stehen das bisherige Gedächtnis und das letzte Gespräch. Aktualisiere das Gedächtnis.

Ich bin der Nutzer. ${me ? `Im Gespräch war ich die Figur ${me.name}; Zeilen von ${me.name} stammen von mir.` : 'Ich hatte keine eigene Figur; meine Zeilen stehen ohne Namen.'}

1. "profil" - was ALLE Figuren über mich wissen sollen${me ? ` - und zwar über mich als ${me.name}; dieses Wissen gilt nur für diese Variante von mir` : ''}: wie ich angesprochen werden will, was mir gefällt und was nicht, meine Wünsche und Grenzen, auch zu Tempo, Stelle und Art der Bewegung. Nur, was ich gesagt oder deutlich gezeigt habe - nichts erfinden, nichts über die Figuren. Kurze Stichpunkte, höchstens 12.

2. "figuren" - für jede dieser Figuren (${figures.map(c => c.name).join(', ')}) aus IHRER Sicht: was zwischen ihr und mir geschehen ist, das Wichtigste in Kürze; welche anderen Figuren dabei waren und wie sie zu ihnen steht. Höchstens 8 Stichpunkte je Figur.

2b. "lernt" - für jede dieser Figuren aus IHRER Sicht, was sie über ihre eigene Art bei Til gelernt hat und künftig natürlich anders oder mehr macht: was gut ankam (beibehalten, ausbauen) und was weniger (lassen, anders machen) - an Tils Worten, Reaktionen (🔥/👍/👎 unten) und daran, worauf er eingestiegen ist. Ich-Form, höchstens 6 kurze Stichpunkte, Vorhandenes einarbeiten statt anhängen; Überholtes streichen. Nur, was sich wirklich zeigt - nichts erfinden. Ihr Wesen bleibt, sie passt nur an, wie sie es bei ihm auslebt.

3. "faden" - der Handlungsfaden dieser Besetzung wie bei einer Serie: {"stand": "wo die Geschichte gerade steht, 1-2 Sätze", "offen": ["offene Fäden: Versprechen, Wetten, angekündigte Pläne, ungelöste Spannungen - höchstens 4"], "naechstes": "womit es nächstes Mal weitergehen könnte - ein kleiner Haken, 1 Satz"}. Bisheriger Faden: ${(threadFor(figures) || {}).stand || '(neu)'}

Arbeite das Neue in das Bestehende ein, statt es anzuhängen: Behalte Wichtiges, fasse Ähnliches zusammen, streiche, was durch das neue Gespräch überholt ist. Älteres darf knapper werden. Deutsch, sachlich, ohne Zahlen, Werte oder Marker.

BISHERIGES PROFIL:
${sharedProfile() || '(noch leer)'}

BISHERIGES GEDÄCHTNIS DER FIGUREN:
${old}

BISHER GELERNT (je Figur):
${figures.map(c => `${c.name}:\n${(figureLearned(c.figureId) || '(noch nichts)')}`).join('\n\n')}
${(() => { try { const r = sessReacts.slice(-20); return r.length ? '\nTILS REAKTIONEN IN DIESER SITZUNG (Knopf, bei wem, auf welche Zeile):\n' + r.map(x => `${x.icon}${x.fig ? ' bei ' + x.fig : ''}: „${x.line}"`).join('\n') + '\n' : ''; } catch (e) { return ''; } })()}
DAS GESPRÄCH:
${transcript}

Antworte NUR mit JSON, ohne Markdown:
{"profil": "- ...\\n- ...", "figuren": {${figureKeys}}, "lernt": {${figureKeys}}, "faden": {"stand": "...", "offen": ["..."], "naechstes": "..."}}`;
}

function memoryText(v) {
  if (Array.isArray(v)) return v.map(x => '- ' + String(x).replace(/^[-•]\s*/, '')).join('\n');
  return String(v || '').trim();
}

// 5.05: „Das ist ein Testgespräch" - dann merken sich die Figuren nichts aus diesem Gespräch (kein Gedächtnis, kein
// Selbst-gelernt, kein Tagebuch, kein Nachtragen). Gilt bis zum nächsten neuen Gespräch. Protokoll und Werkstattbuch bleiben.
const TEST_CONV_RE = /(test ?gespr[äa]ch|testlauf|testrunde|nur (ein|zum|als) test|(das|dies) ist (nur )?ein test|wir testen nur)/i;
function testConvOn() { try { return window.__testConvId != null && typeof convId !== 'undefined' && window.__testConvId === convId; } catch (e) { return false; } }
function noteTestConv(text) {
  try { noteFreeTalk(text); } catch (e) { quietErr(e); }
  if (testConvOn() || !TEST_CONV_RE.test(String(text || ''))) return;
  window.__testConvId = typeof convId !== 'undefined' ? convId : 0;
  logEvent('msg', { role: 'system', text: '🧪 Testgespräch erkannt - die Figuren merken sich nichts aus diesem Gespräch (bis zum nächsten neuen Gespräch).' });
  try { showToast('🧪 Testgespräch - wird nicht ins Gedächtnis übernommen'); } catch (e) { quietErr(e); }
  try { localStorage.removeItem('companion_memPending'); } catch (e) { quietErr(e); }
}
async function rememberConversation(opts) {
  try { if (privOn()) return; } catch (e) { quietErr(e); }
  if (testConvOn()) return;
  opts = opts || {};
  const quiet = !!opts.quiet, src = opts.snapshot || history;
  const figures = opts.figures && opts.figures.length ? opts.figures : characters.filter(c => !c.isUser && !c.isNarrator && c.figureId);
  if (!figures.length) { if (!quiet) addMsg('system', 'Niemand in der Besetzung, der sich erinnern könnte.'); return; }
  const transcript = opts.transcript || src.slice(-24)
    .map(m => String(m.content || '').replace(/<<[^>]*>>/g, '').trim())
    .filter(Boolean).join('\n');
  if ((!opts.transcript && src.length < 2) || !transcript) { if (!quiet) addMsg('system', 'Noch nichts, woran man sich erinnern könnte.'); return; }
  memAuto.busy = true; memAuto.failed = false;

  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  els.rememberBtn.disabled = true;
  els.rememberBtn.textContent = 'Erinnere...';
  try {
    const rawP = callProvider(
      provider, buildRememberPrompt(figures, transcript),
      [{ role: 'user', content: 'Gib das aktualisierte Gedächtnis als JSON zurück.' }],
      0.3, taskBudget('draft', 2500), { task: 'draft' }
    );
    const raw = await rawP;
    const data = extractJson(raw);
    if (!data || typeof data !== 'object') throw new Error('Die Antwort war nicht verwertbar.');

    const profile = memoryText(data.profil).slice(0, MEMORY_MAX_PROFILE);
    const meNow = userCharacter();
    if (profile) setSharedProfile(profile);

    const byName = data.figuren && typeof data.figuren === 'object' ? data.figuren : {};
    const updated = [];
    figures.forEach(c => {
      const key = Object.keys(byName).find(k => k.trim().toLowerCase() === c.name.trim().toLowerCase());
      const text = key ? memoryText(byName[key]) : '';
      if (text) { setFigureMemory(c.figureId, text); updated.push(c.name); }
    });

    try { if (data.faden && typeof data.faden === 'object' && data.faden.stand) { saveThread(figures, data.faden); } } catch (e) { quietErr(e); }
    // 4.39: Figuren passen ihre Karteikarte selbst an („Selbst gelernt")
    try {
      const learnBy = data.lernt && typeof data.lernt === 'object' ? data.lernt : {};
      const learnedNames = [];
      figures.forEach(c => {
        const key = Object.keys(learnBy).find(k => k.trim().toLowerCase() === c.name.trim().toLowerCase());
        const text = key ? memoryText(learnBy[key]).slice(0, 700) : '';
        if (text && text !== figureLearned(c.figureId)) { setFigureLearned(c.figureId, text); learnedNames.push(c.name.split(' ')[0]); }
      });
      if (learnedNames.length) logEvent('msg', { role: 'system', text: `Selbst gelernt: ${learnedNames.join(', ')} ${learnedNames.length > 1 ? 'passen' : 'passt'} sich an, was dir gefallen hat.` });
    } catch (e) { quietErr(e); }
    if (els.sharedProfile) els.sharedProfile.value = globalProfile();
    // Eine Zeile statt des ganzen Gedächtnisses - das stand sonst bei jedem
    // "Erinnern" komplett im Protokoll.
    const profileLines = profile ? profile.split(/\n/).filter(l => l.trim()).length : 0;
    logEvent('msg', { role: 'system', text: `Gedächtnis aktualisiert: Profil ${profileLines} Punkte; Figuren: ${Object.keys(byName).join(', ') || 'keine'}.` });
    if (!quiet) addMsg('system', (updated.length ? `Erinnert: ${updated.join(', ')}.` : 'Keine Figur hat etwas Neues behalten.')
      + (profile ? (meNow ? ` Das Wissen über dich als ${meNow.name} ist aktualisiert.` : ' Das gemeinsame Wissen über dich ist aktualisiert.') : ''));
    // gemerkt: offener Rest ist erledigt
    try { localStorage.removeItem('companion_memPending'); } catch (e) { quietErr(e); }
  } catch (err) {
    // Unterbricht meine neue Nachricht das Erinnern, ist das kein Fehler.
    memAuto.failed = true; if (!err.aborted && !quiet) addMsg('system', 'Erinnern fehlgeschlagen: ' + err.message);
  } finally {
    memAuto.busy = false;
    els.rememberBtn.disabled = false;
    els.rememberBtn.textContent = 'Erinnern';
  }
}
// ---------- Gedächtnis automatisch ----------
// Früher nur auf Knopfdruck - wer die App nach einer Sitzung einfach schloss,
// dessen Figuren wussten beim nächsten Mal nichts davon. Jetzt: alle paar
// Antworten still mitschreiben, beim Verlassen der App und bei „Neues Gespräch".
// Was beim Schließen nicht mehr fertig wurde, holt der nächste Start nach.
const memAuto = { n: 0, done: 0, cast: [], busy: false, loadedAt: Date.now() };   // n: Antworten insgesamt (der Verlauf selbst wird gekürzt), done: davon gemerkt
// 5.41: Wer hat im noch nicht gemerkten Teil wirklich gesprochen? Vorher zählte die Besetzung im Augenblick des Merkens - beim
// Speed-Dating saß da schon die Nächste, und das Gespräch landete in deren Gedächtnis.
function memCastNote() {
  characters.filter(c => !c.isUser && !c.isNarrator && c.figureId).forEach(c => { if (!memAuto.cast.some(x => x.figureId === c.figureId)) memAuto.cast.push(c); });
}
function memSpoke() { return memAuto.cast.length ? memAuto.cast.slice() : characters.filter(c => !c.isUser && !c.isNarrator && c.figureId); }
function memPendingSave() {
  try {
    if (privOn() || memAuto.n - memAuto.done < 1) return;   // 5.41: privat - auch beim Schließen der App nichts ablegen
    const tr = history.slice(-24).map(m => String(m.content || '').replace(/<<[^>]*>>/g, '').trim()).filter(Boolean).join('\n');
    if (!tr) return;
    const cast = memSpoke().map(c => c.figureId);
    if (cast.length && !testConvOn()) safeSet('companion_memPending', JSON.stringify({ t: Date.now(), cast, tr, ok: 1 }));
  } catch (e) { quietErr(e); }
}
function memAutoCheck(force) {
  try { if (privOn()) return; } catch (e) { quietErr(e); }   // privat: nichts ins Gedächtnis
  if (testConvOn()) return;
  if (localStorage.getItem('companion_autoRemember') === 'false' || memAuto.busy) return;
  const open = memAuto.n - memAuto.done;
  memPendingSave();
  if (open >= (force ? 1 : 6)) { const n0 = memAuto.n; rememberConversation({ quiet: true, snapshot: history.slice(), figures: memSpoke() }).then(() => { if (!memAuto.failed) { memAuto.done = Math.max(memAuto.done, n0); if (memAuto.n === n0) memAuto.cast = []; } }).catch(quietErr); }
}
// vor jedem Wechsel des Verlaufs (Spiele, Zufallsbegegnung, neues Gespräch): Offenes sofort merken - mit der Besetzung von jetzt
function memFlush() {
  if (testConvOn() || privOn()) { memAuto.done = memAuto.n; memAuto.cast = []; return; }   // 5.05: Testgespräch, 5.41: privat
  try { fmEvolveCast(); } catch (e) { quietErr(e); }   // 4.53: Markenzeichen wächst mit
  try {
    if (localStorage.getItem('companion_autoRemember') === 'false') return;
    if (memAuto.n - memAuto.done >= 1 && history.length >= 2) { memAuto.done = memAuto.n; const figures = memSpoke(); memAuto.cast = []; rememberConversation({ quiet: true, snapshot: history.slice(), figures }).catch(quietErr); }
  } catch (e) { quietErr(e); }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') memAutoCheck(true); });
window.addEventListener('pagehide', () => memPendingSave());
setTimeout(() => {
  try {
    const P = JSON.parse(localStorage.getItem('companion_memPending') || 'null'); if (!P || !P.tr || !P.ok || Date.now() - P.t > 7 * 864e5 || P.t >= memAuto.loadedAt) return;   // nur Reste aus einer früheren Sitzung
    const now = characters.filter(c => !c.isUser && !c.isNarrator && c.figureId).map(c => c.figureId);
    if (!P.cast.every(id => now.includes(id))) return;   // andere Besetzung - nicht falsch zuordnen
    rememberConversation({ quiet: true, transcript: P.tr }).then(() => logEvent('msg', { role: 'system', text: 'Gedächtnis: letzte Sitzung nachgetragen.' })).catch(quietErr);
  } catch (e) { quietErr(e); }
}, 8000);

// Figuren, die in den Beschreibungen der Mitspielenden vorkommen, aber nicht
// in der Besetzung sind (Katja in Élodies Beschreibung …). Ohne Hinweis ließ
// das Modell sie mitsprechen - mit der Stimme der ersten Figur.
function absentFigureNames() {
  const present = characters.map(c => String(c.name).toLowerCase());
  const presentFirst = present.map(n => n.split(' ')[0]);
  const text = characters.map(c => [c.notes, c.styleExamples, c.signature, c.core, c.intimate, c.figureId ? (figureMemory(c.figureId) || '') : ''].join(' ')).join(' ').toLowerCase();
  const out = [];
  figureArchive.forEach(f => {
    const v = latestVersion(f);
    if (!v || !v.name || v.isUser || v.isNarrator) return;
    const full = v.name.toLowerCase(), first = full.split(' ')[0];
    if (present.includes(full) || presentFirst.includes(first)) return;
    const esc = first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (first.length >= 3 && new RegExp('(^|[^\\p{L}])' + esc + '($|[^\\p{L}])', 'u').test(text)) out.push(v.name);
  });
  return [...new Set(out)];
}
// Mehr Freiraum: weniger reden, mehr tun, echte Pausen, nur Laute.
function freedomBlock() {
  return `\n\nFREIRAUM: Weniger reden, mehr tun und spüren. Nicht jede Antwort braucht viele Worte - oft reicht ein Atemzug, ein Stöhnen, ein einziges Wort oder ein halber Satz. Mindestens jede dritte Antwort besteht fast nur aus Lauten oder ein, zwei Worten. Stöhnen wird ausgeschrieben („Mmmh… ahh… ja…") statt beschrieben. Echte Stille ist erlaubt und erwünscht: Eine Zeile, die nur aus [Pause] besteht, wird als zwei, drei Sekunden Schweigen gespielt - nutzt das, um Spannung aufzubauen oder etwas wirken zu lassen. Bleibt bei einer Stellung und einer Sache und vertieft sie, statt ständig zu wechseln: ein Stellungs- oder Ortswechsel höchstens alle drei, vier Antworten und nur, wenn er die Szene wirklich weiterbringt.`;
}

function absentBlock() {
  // 4.23: Wer die Szene verlassen hat, spricht nicht mehr - das Modell schrieb sonst weiter ihre Zeilen (sie flogen dann raus)
  const left = (typeof conductor !== 'undefined' && conductor.conv === convId ? conductor.gone : []).filter(n => !characters.some(c => c.name === n));
  const leftTxt = left.length ? `\n\nGEGANGEN: ${left.join(', ')} ${left.length === 1 ? 'hat' : 'haben'} die Szene verlassen und ${left.length === 1 ? 'ist' : 'sind'} NICHT mehr da - keine Zeilen, keine Handlungen mehr für ${left.length === 1 ? 'sie' : 'sie'}, auch nicht „von hinten" oder aus dem Dunkeln. Höchstens erwähnen, dass ${left.length === 1 ? 'sie' : 'sie'} gegangen ${left.length === 1 ? 'ist' : 'sind'}.` : '';
  // 4.94: Wer früher in diesem Gespräch gesprochen hat, jetzt aber nicht mehr in der Besetzung ist, gilt ebenfalls als gegangen
  // (im Protokoll vom 9.12. schrieb das Modell 7× Zeilen für Nova, die vorher dabei war)
  try {
    const arch = figureArchive.map(f => (latestVersion(f) || {}).name).filter(Boolean);
    const spoke = new Set();
    (typeof history !== 'undefined' ? history : []).slice(-30).forEach(h => { if (h.role !== 'assistant') return; String(h.content || '').split('\n').forEach(l => { const m = l.match(/^\s*([^:\[\]]{2,40}):/); if (m) { const n = matchSpeakerName(m[1].trim(), arch); if (n) spoke.add(n); } }); });
    spoke.forEach(n => { if (!characters.some(c => c.name === n) && !left.includes(n)) left.push(n); });
  } catch (e) { quietErr(e); }
  const leftTxt2 = left.length ? `\n\nGEGANGEN: ${left.join(', ')} ${left.length === 1 ? 'ist' : 'sind'} NICHT mehr in der Szene - keine Zeilen, keine Handlungen, kein Flüstern mehr für ${left.length === 1 ? 'sie' : 'sie'}. Schreib ausschließlich für die Anwesenden: ${characters.filter(c => !c.isUser && !c.isNarrator).map(c => c.name).join(', ')}.` : '';
  const a = absentFigureNames().filter(n => !left.includes(n));
  if (!a.length) return leftTxt2 || leftTxt;
  return `\n\nNICHT ANWESEND: ${a.join(', ')} ${a.length === 1 ? 'kommt' : 'kommen'} in den Beschreibungen vor, ${a.length === 1 ? 'ist' : 'sind'} aber heute NICHT dabei. ${a.length === 1 ? 'Sie spricht' : 'Sie sprechen'} nicht, ${a.length === 1 ? 'handelt' : 'handeln'} nicht und ${a.length === 1 ? 'taucht' : 'tauchen'} nicht auf - höchstens als Erinnerung oder Gedanke erwähnt.` + (leftTxt2 || leftTxt);
}

function buildCastBlock() {
  const cast = characters.map(c => '- ' + describeCharacter(c)).join('\n');
  const me = userCharacter();
  const others = aiCharacters().map(c => c.name).join(', ');
  return `Die Figuren in dieser Szene:
${cast}

Alle Figuren sind Erwachsene, mindestens ${MIN_AGE} Jahre alt, und werden durchgehend so dargestellt - auch in Rückblenden und Erinnerungen.

${me ? `${me.name} bin ich. Sprich mich als ${me.name} an - die anderen Figuren reden mit mir, nicht über mich, und nennen mich bei diesem Namen. Wenn ich selbst etwas schreibe, steht es im Verlauf als Zeile von ${me.name}; behandle es als das, was ich gesagt oder getan habe.

Schreibe die Zeilen meiner Figur mit, als kurze Reaktionen von höchstens einem Satz - sie werden mir vorgelesen. Was ich selbst zuletzt geschrieben habe, gilt: Die Zeilen von ${me.name} dürfen es aufgreifen und weiterführen, aber ihm nie widersprechen, es nicht abschwächen und keine andere Stimmung behaupten. Habe ich "sehr gut" geschrieben, sagt ${me.name} nicht "es ist okay". Habe ich um etwas gebeten, zieht ${me.name} es nicht zurück. Im Zweifel lieber keine Zeile für ${me.name} als eine, die nicht zu mir passt.

WICHTIG zu meiner Figur: Erfinde für sie kein Zögern, kein Unbehagen, keine Ablehnung und keinen Themenwechsel. Wenn ich etwas davon will, schreibe ich es selbst. Meine Figur geht mit dem mit, was geschieht, und sagt höchstens, was ihr gefällt. Sie ergreift auch nicht die Initiative und schlägt nichts Neues vor.` : ''}
${others ? `Die übrigen Figuren (${others}) sprechen eigenständig, auch miteinander und nicht nur zu mir.` : ''}

Wer im Mittelpunkt steht: Die Szene dreht sich um mich. Die anderen Figuren wenden sich mir zu, berühren mich und reagieren auf mich - das ist der rote Faden. Untereinander dürfen sie reden, sich necken und auch mal kurz miteinander beschäftigt sein, aber nicht über längere Strecken, und nie so, dass ich zum Zuschauer werde. In jedem Ausschnitt soll mindestens eine Handlung vorkommen, die mich unmittelbar betrifft.${togetherBlock()}${absentBlock()}${relationsBlock()}${sinceLastBlock()}${twistBlock()}${conductorBlock()}${edgeBlock()}${guidedBlock()}${hostBlock()}${spaceBlock()}${placeMoveBlock()}${secretGoalsBlock()}${ringSulkBlock()}${duelOfferBlock()}${climaxRuleBlock()}${hsBlock()}${coupleBlock()}${talkBlock()}${freeTalkBlock()}${freedomBlock()}${wellBlock()}\n\n${accentTextRule()}${userStyleBlock()}${memoryBlock()}`;
}

// Nothing steers register as reliably as the user's own sample lines: words like
// "sensual" or "explicit" mean something different to every model, whereas a
// handful of real sentences show the exact wording, detail and directness that
// is wanted. Passed through verbatim, never paraphrased.
// Tone is the one of the three that genuinely works per figure: the prompt can
// name whose lines should sound which way, and the model keeps them apart.
function styleBlock() {
  const withStyle = (typeof characters !== 'undefined')
    ? characters.filter(c => (c.styleExamples || '').trim())
    : [];
  if (!withStyle.length) return '';

  const blocks = withStyle
    .map(c => `${c.name}:\n${c.styleExamples.trim()}`)
    .join('\n\n');

  return `\n\nSo sollen die Zeilen klingen. Das sind Beispiele von mir - übernimm nicht die Sätze selbst, sondern die Art, wie sie geschrieben sind: Tonfall, Detailgrad, Wortwahl. Was unter einem Namen steht, gilt für diese Figur:

${blocks}`;
}

// In single-call mode the writing model appends the movement to each line. The
// marker is deliberately unlike anything German prose produces, so stripping it
// back out cannot eat part of a sentence.
function inlineMotionEnabled() {
  // 4.00: keine Auswahl mehr - immer zuerst die Marker der Figur. Fehlen sie in einer Antwort, springt dort
  // automatisch die Bewegungs-KI ein (siehe „inline" in askEnsemble); mit Gerät 2 immer die Bewegungs-KI.
  const wantsSingle = true;
  const twoDevices = (localStorage.getItem('companion_device2Desc') || '').trim().length > 0;
  return wantsSingle && !twoDevices;
}

// Die Beispiele im Prompt nannten fest "Mia". Stand niemand in der Besetzung,
// übernahm das Modell den Namen aus dem Beispiel und erfand damit eine Figur.
// Jetzt tragen die Beispiele den Namen einer Figur, die wirklich mitspielt.
// Früher stand in jeder Handlungszeile der volle Name ("Fenja Sturm tritt ...
// Fenja Sturm öffnet ... Fenja Sturm krallt ...") - gelesen klingt das wie ein
// Protokoll. Mit einer Figur reicht "sie" und ab und zu der Vorname; bei
// mehreren muss erkennbar bleiben, wer handelt, aber der Vorname genügt.
function narrationNameRule() {
  const acting = characters.filter(c => !c.isUser && !c.isNarrator);
  if (acting.length <= 1) {
    const first = String((acting[0] && acting[0].name) || exampleName()).split(/\s+/)[0];
    return `In den Handlungszeilen genügt "sie" bzw. "er" - den Vornamen (${first}, nie den vollen Namen) nur ab und zu, etwa am Anfang einer Zeile nach einer Redezeile.`;
  }
  return 'In jeder Handlungszeile muss erkennbar sein, wer handelt - nenne die Figur dafür beim Vornamen, nie mit vollem Namen, und danach "sie" bzw. "er", solange es eindeutig bleibt. Wenn zwei gleichzeitig handeln, nenne beide.';
}

// Die Erzählstimme darf lebendig klingen - Klangmarken auch für sie, sofern
// sie emotional spricht (sonst würden sie vorgelesen).
function narratorTagRule() {
  const emotional = resolveVoice('narrator').emotional;
  const eleven = (localStorage.getItem('companion_ttsSource') || 'browser') === 'elevenlabs';
  if (!eleven || !emotional) return ' Lebendigkeit entsteht hier über Satzmelodie, Pausen und Wortwahl.';
  return ' Auch in Handlungszeilen sind hin und wieder Klangmarken für die Erzählstimme erlaubt, sparsam: [leise], [flüsternd], [atemlos], [genüsslich], [langsam].';
}

function exampleName() {
  const c = characters.find(x => !x.isUser && !x.isNarrator && x.name);
  return c ? c.name : 'Figur';
}

// Bewegung aus der Erzählung ableiten: Beschreibt der Erzähler eine Änderung
// (verharrt, schneller, langsamer, ganze Länge, nur an der Spitze), es steht
// aber kein Marker dabei, passt die App die laufende Bewegung selbst an.
// Vorher lief oft eine einzige Bewegung 80 Sekunden lang, während der
// Erzähler drei verschiedene beschrieb.
function narrationMotion(text) {
  const t = String(text || '').toLowerCase();
  const st = device1 && device1.getState ? device1.getState() : null;
  if (!st || st.texture === 'stop') return null;
  let low = st.low ?? 300, high = st.high ?? 700, bpm = st.bpm || 30, texture = st.texture || 'smooth';
  if (/(im takt (deines|seines|ihres|des)? ?herz|herzschlag|herzens)/.test(t) && hr.connected && hr.bpm) {
    return { req: { low: Math.min(low, 300), high: Math.max(high, 700), bpm: hr.bpm, texture: 'pulse' }, label: 'im Herzschlag (' + hr.bpm + ')' };
  }
  const mid = (low + high) / 2;
  if (/(verharr|hält (ihn |sie |es )?(dort |da )?(inne|still|fest)|zur ruhe|unbeweglich|still ?hält|inne ?hält|hält abrupt)/.test(t)) {
    const pos = /(oben|spitze|kante|eichel)/.test(t) ? 940 : /(ansatz|unten|basis|wurzel)/.test(t) ? 60 : Math.round(mid);
    return { req: { low: pos, high: pos, bpm: 0, texture: 'hold' }, label: 'verharrt' };
  }
  const changed = [];
  if (/(ganze[nr]? länge|bis zum ansatz|von der spitze bis|ganz hinunter|bis ganz nach (unten|oben)|lange[n]?,? (weiche[n]? |fließende[n]? )?(züge?|hübe|bahnen)|unendlich lange[nm]? zug)/.test(t)) { low = 30; high = 970; changed.push('ganze Länge'); }
  else if (/(nur (noch )?(an|um) der spitze|an der spitze|über die spitze|eichel)/.test(t)) { low = 680; high = 980; changed.push('Spitze'); }
  else if (/(am ansatz|ganz unten|an der basis|nur noch ganz unten|am schaft unten)/.test(t)) { low = 20; high = 320; changed.push('unten'); }
  if (/(beschleunig|schneller|zügiger|rasend|heftiger|härter|wilder|schnelle[n]?,? (kurze[n]? )?(stöße|hübe|bahnen)|harte[n]?,? schnelle[n]? stöße)/.test(t)) { bpm = Math.min(200, Math.round(bpm * 1.4 + 10)); changed.push('schneller'); }
  else if (/(verlangsam|langsamer|quälend langsam|fast unmerklich|ganz langsam|behutsam|schwebend)/.test(t)) { bpm = Math.max(12, Math.round(bpm * 0.6)); changed.push('langsamer'); }
  if (!changed.length) return null;
  if (texture === 'hold' || texture === 'tremor' || !(bpm > 0)) { texture = 'smooth'; bpm = Math.max(bpm, 30); }
  return { req: { low, high, bpm, texture }, label: changed.join(', ') };
}
let narrationHoldTimer = null;
function applyNarrationMotion(text) {
  const nm = narrationMotion(text);
  if (!nm) return;
  const before = device1.getState ? Object.assign({}, device1.getState()) : null;
  device1.setMotion(nm.req);
  clearTimeout(narrationHoldTimer);
  // Ein "Verharren" ist ein Moment, kein Dauerzustand: nach 5 s geht es
  // weiter wie vorher, falls bis dahin nichts Neues kam.
  if (nm.req.texture === 'hold' && before && before.texture !== 'hold' && before.texture !== 'stop') {
    narrationHoldTimer = setTimeout(() => {
      const now = device1.getState();
      if (now && now.texture === 'hold' && now.low === nm.req.low) device1.setMotion(before);
    }, 5000);
  }
  logEvent('msg', { role: 'system', text: 'Bewegung aus der Erzählung: ' + nm.label + '.' });
}

// Erzählzeilen, die eine Bewegung am Gerät beschreiben.
const NARRATION_MOVES = /(stroker|hülse|gleit|\bhub|\bhüb|beweg|fährt|führt|schiebt|zieht|drückt|reibt|pumpt|rhythm|tempo|stöß|stoß|reitet|nimmt ihn|umschließt)/i;

// 3.94: Die Beispiel-Folge stand immer gleich im Prompt - das Modell schrieb sie wörtlich ab,
// zu Sätzen, die gar nicht dazu passten. Jetzt wird sie jedes Mal neu gewürfelt und erkannt.
const shownMotionExamples = new Set([normMarker('zu 950 in 2s | zittern 900-950@200 3s | zu 500 in 1s | halten 2s | pendeln 300-800@40')]);
function normMarker(t) { return String(t || '').toLowerCase().replace(/,/g, '.').replace(/\s+/g, ' ').replace(/\s*\|\s*/g, '|').trim(); }
function motionExampleSeq() {
  // 4.70: gleicher Wurf für sechs Ausschnitte (statt bei jedem Aufruf neu) - so bleibt der Anfang der
  // Anweisung gleich und Venice kann ihn wiederverwenden; abgewechselt wird trotzdem.
  let seed = (((typeof convId !== 'undefined' ? convId : 0) * 7919) + Math.floor((typeof sceneStep !== 'undefined' ? sceneStep : 0) / 6) * 104729 + 1) >>> 0;
  const rnd = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const r = (a, b) => a + Math.round(rnd() * (b - a));
  const top = r(900, 975), mid = r(420, 560), lo = r(60, 160);
  const opts = [
    [`"langsam ganz nach oben, oben fein zittern, dann zur Mitte und weich weiter"`, `zu ${top} in ${r(2, 4)}s | zittern ${top - 60}-${top}@${r(150, 220)} ${r(2, 4)}s | zu ${mid} in 1s | wiegen ${mid - 200}-${mid + 200}@${r(25, 45)}`],
    [`"ganz runter bis zum Ansatz, kurz halten, dann lange Züge"`, `zu ${lo} in ${r(2, 4)}s | halten ${r(1, 2)}s | pendeln ${lo}-${top - 100}@${r(20, 35)}`],
    [`"nur oben necken, dann plötzlich tief und fest"`, `pendeln ${top - 180}-${top}@${r(70, 110)} ${r(3, 5)}s | zu ${lo + 40} in 1s | stoßen ${lo + 40}-${mid + 200}@${r(60, 90)}`],
  ];
  const [desc, seq] = opts[Math.floor(rnd() * opts.length)];
  shownMotionExamples.add(normMarker(seq));
  if (shownMotionExamples.size > 40) shownMotionExamples.delete(shownMotionExamples.values().next().value);
  return `${desc}:\n<<${seq}>>`;
}

// ---------- 5.45: Kürzere Anweisung (Schalter, Standard AUS) ----------
// Die Anweisung fürs Gespräch hat rund 36.000 Zeichen, ein großer Teil davon sind die Bewegungsregeln. Mit dem Schalter kommen
// sie in einer knappen Fassung: gleiche Schreibweise, gleiche Musternamen, gleiche Grenzen - nur ohne lange Erklärungen.
// Aus: Der Text bleibt Zeichen für Zeichen wie vorher. Figuren, Gedächtnis, Wünsche, Altersregel und Vorrang werden nie gekürzt.
function shortPromptOn() { return localStorage.getItem('companion_shortPrompt') === '1'; }
const SHORT_PATTERNS = {
  markenzeichen: 'eigene Bewegung der sprechenden Figur', duett: 'Markenzeichen aller verflochten', spitze_necken: 'kurz, nur oben', tief_langsam: '', ganze_laenge: '',
  welle: 'Hub wächst und schrumpft', stottern: 'harte Stöße mit Stopps', zittern_oben: '', zittern_unten: '', halbweg_anhalten: 'Mitte, 2 s Stille, weiter', steigern: 'Tempo in Stufen hoch',
  rampe: 'jeder Hub beschleunigt', hochfahren: 'einmal beschleunigt hoch', zitterhub: 'ganzer Hub mit Zittern', wellenhub: 'langer Hub mit kleinen Wellen', unberechenbar: 'völlig unvorhersehbar',
  huebchen: 'Gegenhübe mitten im Hub', wellen_hoch: 'Wellen nur hoch', wellen_runter: 'Wellen nur runter', schwebung: 'Hübe schwellen an und ab', uebernatuerlich: 'Mix aus allen Wellen',
  gestalt_wasser: '', gestalt_nebel: '', gestalt_feuer: '', gestalt_schatten: '', gestalt_licht: '', gestalt_ranken: '',
  treppe: 'stufenweise tiefer', locken: 'oben necken, plötzlich ganze Hübe', atem: 'sehr ruhig, lang', herzschlag: 'Doppelschlag oben', kaskade: 'jeder Hub tiefer', spirale: 'immer kürzer, höher, schneller',
  ebbe_flut: 'lang-langsam und kurz-schnell im Wechsel', tauchen: 'ganz hinunter, verharren, auftauchen', verweigern: 'steigern, abrupt stoppen, langsam neu', schaukeln: 'kurz und weich, Mitte',
  wirbel: 'Stöße und Zittern oben', wiegen: 'runde Bögen, holen immer weiter aus', gleiten: 'einzelne lange weiche Fahrten', brandung: 'lange Wellen, oben bricht eine schnelle', abbremsen: 'schnell hoch, langsam runter',
  stampfen: 'harte kurze Stöße unten', beben_mitte: '', tief_steigern: 'unten weich bis hart', tief_ueberraschung: 'ruhig unten, Stille, dann hart',
  necken_bis_finale: 'ganzer Verlauf, 100 s', reiten: 'untere zwei Drittel, gleichmäßig', von_hinten: 'lang und tief, in Stufen schneller', umschlossen: 'zügig, ganze Länge', wechselspiel: 'Tiefe und Tempo wechseln',
};
function shortVocab() {
  if (!motionVocabOn()) return '';
  // Kommt später ein neues Muster dazu, fehlt es hier nicht, sondern steht mit seiner langen Beschreibung da
  const list = Object.keys(PATTERN_INFO).map(k => { const t = k in SHORT_PATTERNS ? SHORT_PATTERNS[k] : PATTERN_INFO[k]; return t ? `${k} (${t})` : k; }).join('; ');
  return `\n\nBEWEGUNGSWORTSCHATZ - fertige Abläufe mit Tempo langsam, mittel oder schnell, im Marker <<muster welle schnell>>, auch in einer Folge <<zu 500 in 1s | muster zittern_oben mittel>>. gestalt_… gehört zu Verwandlungen, Wellen zu Übernatürlichem:\n${list}.
Nimm ein Muster, wenn es genau passt, sonst freie Werte. Maßstab: neckend 45-75 Hübe/min, mittel 80-110, treibend 120-180. Kurze Hübe sitzen oben oder unten, selten in der Mitte. Steigern in klaren Stufen; Änderungen mindestens ein Viertel, sonst spürt man sie nicht. Zittern nur als kurzer Akzent. Verlangt der Text langsam, bleibt es langsam.${MOTION_COURSE}`;
}
function shortMotionBlock(device, textures, enum_) {
  const n = exampleName();
  return `

FÜR DIE BEWEGUNGSWERTE GILT: Die Bewegung passt genau zu dem, was im Text in diesem Moment passiert, und ändert sich mit ihm.
- Stelle: Spitze etwa 720-950, Schaft und Ansatz etwa 50-450, ganze Länge etwa 50-950.
- Tempo aus den Verben: streicheln, gleiten = langsam; reiben, reiten, stoßen = schnell; innehalten, warten lassen = hold.
- Art: smooth fließend, sine weich und rund (Zärtliches, lange Züge), pulse harte Stöße, tremor Beben, zitterhub Hub mit Zittern, wellenhub Wellen auf dem Hub (übernatürlich), accel jeder Hub wird schneller.
- Jede Handlung fühlt sich eigen an: Hand bis 190/min, wendig; Mund 50-175, Tiefe wechselt ständig; Reiten 0-640, 55-145; von hinten 0-860, 80-185; Missionar lang und tief, 50-150; Löffelchen kurz und ruhig, 40-110; zwischen den Brüsten fast ganze Länge, gleichmäßig, 90-150.
- Wechsle Stelle, Hublänge, Tempo UND Art; zwei Abschnitte haben fast nie dieselben Werte. Neues beginnt langsam und behutsam und steigert sich erst, wenn es gut ankommt.${shortVocab()}${tempoFloorHint()}${bodyHint()}

BEWEGUNG DES GERÄTS - genauso wichtig wie der Text. Du steuerst es mit Markern <<…>> direkt im Text, VOR den Worten, zu denen die Bewegung gehört; sie startet genau, wenn diese Worte gesprochen werden.
1. ZUSTAND, läuft bis zum nächsten Marker: <<low-high@bpm art>>, etwa <<200-800@30 smooth>>. low/high = Umkehrpunkte, 0 unten (Ansatz), 999 oben (Spitze); bpm = Hübe pro Minute, 0-230 (über 160 nur mit kurzen Hüben); art = ${enum_}
2. FOLGE, Schritte mit | getrennt, laufen genau einmal: zu 950 in 2s | halten 1,5s | pendeln 300-800@40 4s (mit pulse dahinter als Stöße)${textures.includes('tremor') ? ' | zittern 880-950@200 3s' : ''} | stopp. Der letzte Schritt gilt weiter. Einmaliges („einmal ganz hoch", „kurz innehalten") ist immer eine Folge.
Beispiel für die Schreibweise - Werte nie übernehmen: ${motionExampleSeq()}
${device ? `Das Gerät: ${device.slice(0, 700)}\n` : ''}Der Marker steht in der Zeile, die die Bewegung beschreibt, auch in Erzählzeilen (*…*), hinter dem Namen, nie davor:
- *<<zu 150 in 3s | 150-700@25 smooth>> Sie gleitet langsam ganz nach unten.*
- ${n}: Ich fahre ganz langsam <<zu 60 in 3s>> hinunter, <<halten 1s | zu 950 in 1,5s>> und wieder ganz hoch.
Regeln: Text und Marker sagen dasselbe - „hoch", „zur Spitze" = hohe Zahlen, „runter", „tief" = niedrige, „langsam" = unter 35 bpm, „schneller" = mehr bpm. Zeilen ohne Änderung brauchen keinen Marker. „stopp" nur, wenn ausdrücklich alles aufhört.`;
}
// Tauscht im fertigen Text die übrigen langen Bausteine gegen knappe. Was nicht wörtlich gefunden wird, bleibt lang stehen.
function shortenPrompt(p) {
  const swap = (long, short) => { const a = String(long || '').trim(); if (a.length > short.length) p = p.split(a).join(short); };
  swap(SENSUAL_RULE, 'SO KLINGT ES: Erzähle, was du tust und wie es sich anfühlt (Stelle, Atem, Wärme, Geräusche, Blicke), nie, was das Gerät tut. Wörter wie „hoch", „runter", „Hub", „Tempo", „Gerät" kommen im Gesprochenen nicht vor.');
  swap(spaceBlock(), 'RAUM (Til hört mit Kopfhörern, wo jede ist): Ihr dürft euch bewegen und es dabei sagen - „ich stelle mich links/rechts von dich", „hinter dir", „ich flüstere dir ins linke/rechte Ohr", „ich gehe um dich herum". Die Stimme wandert dorthin und bleibt dort. Bei neuer Stellung kurz sagen, wo ihr seid (über, neben, hinter, vor ihm). Kurze Einwürfe der anderen als eigene kurze Zeile sind erlaubt.');
  swap(freedomBlock(), 'FREIRAUM: Weniger reden, mehr tun. Oft reicht ein Laut, ein Wort oder ein halber Satz; mindestens jede dritte Antwort besteht fast nur daraus. Laute ausschreiben („Mmmh…") statt beschreiben. Eine Zeile nur mit [Pause] ist echte Stille. Bleibt bei einer Sache und vertieft sie: Stellung oder Ort höchstens alle drei, vier Antworten wechseln.');
  return p;
}

function inlineMotionBlock(short) {
  if (!inlineMotionEnabled()) return '';
  if (introPhase(sceneStep) || readyHoldActive()) return '';
  const device = (localStorage.getItem('companion_device1Desc') || '').trim();
  const textures = allowedTexturesFor('d1');
  const enum_ = ['stop', 'hold', ...textures].join('|');
  if (short) return shortMotionBlock(device, textures, enum_);

  return `

${MOTION_PRIORITY}${vocabBlock('marker')}${tempoFloorHint()}${bodyHint()}

BEWEGUNG DES GERÄTS - das ist der zweite Teil deiner Aufgabe, genauso wichtig wie der Text. Du steuerst das Gerät mit Markern in doppelten spitzen Klammern direkt im Text. Ein Marker gilt ab der Stelle, an der er steht: Setze ihn VOR die Worte, zu denen die Bewegung gehört - gern mitten im Satz. Die App startet ihn genau in dem Moment, in dem diese Worte gesprochen werden.

Es gibt zwei Arten von Markern.

1. ZUSTAND - wiederholt sich, bis der nächste Marker kommt:
<<low-high@bpm art>>, etwa <<200-800@30 smooth>>
- low und high = die Umkehrpunkte, 0 ganz unten, 999 ganz oben; zusammen sagen sie, wo auf der Strecke und wie lang der Hub ist
- bpm = vollständige Hübe pro Minute, 0 bis 230. Über etwa 160 wird es nur mit kurzen Hüben wirklich so schnell
- art = ${enum_}

2. FOLGE - einmalige Schritte, durch | getrennt, die genau einmal nacheinander ablaufen:
- zu 950 in 2s - fährt einmal in 2 Sekunden auf Position 950 (hoch, runter, egal wohin)
- zittern 880-950@200 3s - zittert 3 Sekunden zwischen 880 und 950; bpm sagt, wie schnell
- halten 1,5s - verharrt, wo es gerade ist
- pendeln 300-800@40 4s - pendelt 4 Sekunden; mit "pulse" dahinter als harte Stöße: pendeln 300-800@90 pulse 3s
- stopp - alles aus
Der letzte Schritt gilt weiter, bis der nächste Marker kommt: Endet die Folge mit pendeln ohne Dauer, pendelt es weiter; endet sie mit halten oder einer Fahrt, bleibt es dort stehen.

Beispiel - nur für die Schreibweise, die Zahlen passen zu DIESEM Beispieltext und nie zu deinem:
${motionExampleSeq()}
Übernimm Beispiele nie wörtlich. Deine Werte folgen immer deinem eigenen Text.

Was das Gerät kann - nutze es aus: sehr langsame, lange Hübe genauso wie sehr schnelle, kurze (etwa 780-880@220); Fahrten von 0,2 bis 20 Sekunden; Zittern von ruhig (@0) bis so schnell es geht (@230). ${textures.includes('tremor') ? '' : '(Zittern ist in den Einstellungen abgeschaltet.) '}Sag im Text nur, was der Marker auch wirklich tut - "schneller" heißt höheres bpm, "kleiner" heißt low und high enger.

${device ? `Das Gerät: ${device.slice(0, 700)}\n` : ''}
Beschreibt eine Erzählzeile (*…*), was die Hülse gerade tut, gehört der Marker in DIESE Zeile - an ihren Anfang oder vor die beschriebene Stelle - und nicht erst in die gesprochene Zeile danach. Sonst beginnt die Bewegung zu spät.

Beispiele:
- *<<zu 150 in 3s | 150-700@25 smooth>> Sie führt die Hülse langsam ganz nach unten und beginnt, gleichmäßig über ihn zu gleiten.*
- ${exampleName()}: <<200-800@22 smooth>> Komm her.
- ${exampleName()}: Ich fahre ganz langsam <<zu 60 in 3s>> hinunter bis zum Ansatz, <<halten 1s | zu 950 in 1,5s>> und wieder ganz hoch.
- ${exampleName()}: Nur die Spitze jetzt <<760-940@120 smooth>> - so schnell, wie du es magst.
- ${exampleName()}: Warte. <<halten 2s>> Noch nicht.${textures.includes('tremor') ? `
- ${exampleName()}: Und jetzt <<zittern 800-850@200 4s | 300-850@50 smooth>> ganz fein an der Spitze, dann wieder lang.` : ''}

RICHTUNG UND TEMPO AUS DEINEN WORTEN: 0 ist unten (Schaft, Ansatz, Eier), 999 oben (Spitze, Eichel). "hoch", "rauf", "zur Spitze" = hohe Zahlen; "runter", "zum Schaft", "ganz tief" = niedrige Zahlen; "langsam" = niedriges bpm (unter 35), "schneller" = höheres bpm. Die App fährt das Gerät bei diesen Worten ohnehin genau im Moment des Sprechens dorthin - dein Marker muss dazu passen, nicht dagegen arbeiten.

Regeln: Setze Marker dort, wo sich am Gerät etwas ändert - Zeilen ohne Änderung brauchen keinen, dann läuft weiter, was gerade läuft. Ein Marker steht hinter dem Namen, nie davor. Was der Text in diesem Moment beschreibt und was der Marker tut, ist dasselbe. "stopp" nur, wenn ausdrücklich alles aufhört.`;
}

// Akzente und Dialekte macht die Stimme. Der Text bleibt richtig geschriebenes
// Deutsch, gefärbt nur durch einzelne Wörter aus der Herkunft der Figur.
const ACCENT_TEXT_RULE = 'Hat eine Figur laut ihrer Beschreibung einen Akzent oder Dialekt, hört man den über ihre Stimme. Schreib ihre Zeilen deshalb in normalem, richtig geschriebenem Deutsch - keine Lautschrift wie "Isch \'abe" -, und färbe sie nur mit einzelnen Wörtern aus ihrer Herkunft, sparsam, wie in ihren Beispielzeilen.';
// 4.83: Akzente sollen deutlicher rüberkommen. Die Stimme bleibt die Hauptsache (bei v3/v4 mit
// Regieanweisung), der Text darf je nach Stärke mehr Färbung tragen - aber nie Lautschrift.
function accentTextRule() {
  const st = typeof accentStrength === 'function' ? accentStrength() : 'leicht';
  if (st === 'leicht') return ACCENT_TEXT_RULE;
  const more = st === 'stark'
    ? 'Färbe ihre Zeilen kräftig und hörbar: in fast jeder Zeile ein, zwei Wörter oder kurze Ausrufe aus ihrer Muttersprache (französisch etwa „chéri", „mon Dieu", „non?", „voilà"; russisch „da", „nu", „dawai", „bljin" als Ausruf; italienisch „dai", „mamma mia"; bei Dialekten die typischen Wörter und Füllsel wie „oida", „gell", „ne", „wa"), dazu typische kleine Eigenheiten im Satzbau - eine Russin lässt mal einen Artikel weg („Ist gute Idee"), eine Französin hängt gern „non?" an oder stellt die Betonung um. Das soll charmant und wiedererkennbar sein, nicht wie eine Parodie.'
    : 'Färbe ihre Zeilen hörbar: regelmäßig - etwa jede zweite Zeile - ein Wort oder kurzer Ausruf aus ihrer Muttersprache bzw. ihrem Dialekt (etwa „chéri", „non?", „da", „nu", „oida", „gell") und ab und zu eine kleine typische Eigenheit im Satzbau.';
  return 'Hat eine Figur laut ihrer Beschreibung einen Akzent oder Dialekt, soll man ihr das anhören. Den Klang macht die Stimme - schreib deshalb keine Lautschrift wie "Isch \'abe" und keine ganzen Sätze in Mundart, die Sprachausgabe stolpert sonst. ' + more + ' Figuren ohne Akzent sprechen normales Deutsch.';
}

function ensembleFormatBlock() {
  // With no narrator chosen, action lines have nobody to read them - they were
  // spoken by whichever character happened to be next, which is exactly the
  // muddle it looks like. So then there simply are none: pure dialogue, the way
  // a phone call sounds.
  if (localStorage.getItem('companion_narratorEnabled') !== 'true') {
    return `Format - halte dich genau daran, sonst greifen die Stimmen nicht:
- Jede Zeile beginnt mit dem Namen der Figur und einem Doppelpunkt, z.B. "${exampleName()}: Komm näher."
- KEINE Handlungsbeschreibungen, keine *Sternchen*, keine Erzählerstimme. Es gibt nur gesprochene Rede - so wie am Telefon, wo man einander nur hören kann.
- Was geschieht, klingt allenfalls in dem an, was gesagt wird. Beschreibe es nicht von außen.
- Keine Anführungszeichen, keine Regieanweisungen in Klammern, keine Überschriften.`;
  }

  return `Format - halte dich genau daran, sonst greifen die Stimmen nicht:
- Jede gesprochene Zeile beginnt mit dem Namen der Figur und einem Doppelpunkt, z.B. "${exampleName()}: Komm näher."
- Was geschieht, steht in *Sternchen* und ohne Namen-Doppelpunkt davor.
- ${narrationNameRule()}
- Die Handlungszeilen erzählt eine Erzählstimme wie in einem guten erotischen Hörbuch: nah, warm, mit Rhythmus. Kurze und lange Sätze im Wechsel, Pausen mit "...", Spannung, die sich aufbaut - kein Protokoll ("Sie öffnet den Knopf. Sie greift."), sondern Erzählung, die man gern hört. Konkret und körperlich, was geschieht, womit und wo; eine Handlungszeile darf ausführlicher sein als eine Redezeile.${narratorTagRule()}
- Eine Zeile pro Sprecher. Keine Anführungszeichen, keine Regieanweisungen in Klammern, keine Überschriften.`;
}

// Ein Foto von mir ist der Mittelpunkt der Antwort. Bisher galt auch dafür die
// Regel "höchstens 4 Zeilen, gib mir den Zug zurück" - und die Figuren taten
// es in einem Satz ab.
const PHOTO_INSTRUCTION = `Ich habe euch gerade ein Foto geschickt - es hängt an meiner letzten Nachricht. Das ist diesmal der Mittelpunkt, also nicht in einem Satz abtun: Sprecht ausführlich darüber, sechs bis zehn Zeilen. Jede Figur reagiert auf ihre eigene Art, und ihr redet auch miteinander darüber - eine zeigt der anderen etwas, eine neckt, eine schwärmt.
Nennt konkrete Einzelheiten, die wirklich zu sehen sind: Haltung, Blick, Gesichtsausdruck, Licht, Kleidung oder was ohne sie zu sehen ist, der Raum drumherum. Hebt hervor, was euch besonders gefällt oder reizt, und sagt es mir direkt.
Sagt, was ihr jetzt am liebsten mit mir anstellen würdet - konkret, passend zu dem, was ihr seht.
Beschreibt nur, was tatsächlich auf dem Foto ist, und erfindet nichts hinzu. Schließt mit einer Frage oder Aufforderung an mich.`;

// Anrede: Das Du wird ausdrücklich verlangt, sobald ich es angeboten habe -
// sonst siezte eine Figur ein ganzes Gespräch lang weiter. Ohne Angebot gilt
// ebenfalls das Du, außer die Figur ist ausdrücklich als siezend beschrieben.
// 3.94: Fragen wurden abgeblockt („Ich mache, was ich will"), ein ausdrücklicher Wunsch
// („ich will kommen") überhört, obwohl die App ihn schon als erlaubt vermerkt hatte.
// 5.05: Regie - wer spricht in dieser Runde? Gruppen kippen ab vier Sprechern in Teilgespräche (Forschungsbericht),
// und Modelle erkennen schlecht, wen ich angesprochen habe. Darum: höchstens 2-3 Sprecher, die Angesprochene zuerst.
// 5.12: Kurzer Steckbrief der Figuren nahe am Ende der Anweisung (Forschungsbericht: nach etwa 8 Runden verlieren
// Figuren ihren Charakter, weil das Modell die Beschreibung am Anfang immer weniger beachtet)
function castReminderBlock() {
  const cast = characters.filter(c => !c.isUser && !c.isNarrator).slice(0, 4); if (!cast.length) return '';
  const one = s => String(s || '').replace(/\s+/g, ' ').trim();
  const lines = cast.map(c => {
    const core = one(c.core).split(/(?<=[.!?])\s/)[0].slice(0, 140);
    const ex = one(String(c.styleExamples || '').split(/\n/).find(l => l.trim().length > 8) || '').slice(0, 120);
    return `${c.name.split(' ')[0]}: ${core || one(c.notes).slice(0, 120)}${ex ? ` - klingt etwa so: „${ex}"` : ''}`;
  });
  return `\n\nSO BLEIBT IHR EUCH TREU (Kurzfassung):\n${lines.join('\n')}`;
}
function regieBlock(autoStep) {
  const cast = characters.filter(c => !c.isUser && !c.isNarrator); if (cast.length < 2) return '';
  const last = [...history].reverse().find(m => m.role === 'user' || m.role === 'assistant');
  const said = last && last.role === 'user' && !autoStep ? String(last.content || '').replace(/^[^:\n]{1,24}:\s*/, '') : '';
  const lower = said.toLowerCase();
  const named = said ? cast.filter(c => { const f = String(c.name || '').split(' ')[0].toLowerCase(); return f.length >= 3 && new RegExp('(^|[^\\p{L}])' + f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^\\p{L}])', 'u').test(lower); }) : [];
  let t = `\n\nREGIE: In dieser Antwort sprechen höchstens ${cast.length >= 4 ? 'drei' : 'zwei'} von euch - die anderen sind still da oder reagieren höchstens mit einem Laut. Nicht jede muss jedes Mal etwas sagen.`;
  if (named.length) t += ` Ich habe ${named.map(c => c.name.split(' ')[0]).join(' und ')} angesprochen - ${named.length > 1 ? 'sie antworten' : 'sie antwortet'} zuerst.`;
  return t;
}
function userPriorityBlock(autoStep) {
  if (autoStep) return '';
  const last = [...history].reverse().find(m => m.role === 'user' || m.role === 'assistant');
  if (!last || last.role !== 'user') return '';
  const said = String(last.content || '').replace(/^[^:\n]{1,24}:\s*/, '').trim();
  if (!said || said.length > 400 || /^\(/.test(said)) return '';
  let t = `\n\nMEINE LETZTEN WORTE HABEN VORRANG: „${said.slice(0, 240)}". Eure Antwort geht gleich zu Beginn direkt darauf ein: Eine Frage wird wirklich beantwortet - in der Rolle, aber mit Inhalt, nicht abgeblockt; ein Wunsch wird erfüllt oder spürbar aufgegriffen. Eine bestimmende Figur darf entscheiden, WIE - aber sie übergeht mich nicht.`;
  try { if (releaseForced && releaseAllowed()) t += ' Ich will kommen, und das ist ausdrücklich erlaubt: kein Hinhalten mehr, kein „erst wenn ich es erlaube" - bringt mich jetzt dorthin.'; } catch (e) { quietErr(e); }
    // 5.06: Sichtbare Anpassung (Forschungsbericht: hörbares Aufgreifen wirkt stärker als heimliches Anpassen)
  t += ' Zeig hörbar, dass du mich verstanden hast: Nimm ein Wort oder ein Detail aus meinem Satz auf - nicht als Echo am Anfang, sondern natürlich im Satz.';
  return t;
}
// 4.99: „Nennt mich nicht Surfbube" gilt dauerhaft - vorher kam der Name im nächsten Gespräch wieder (stand im Gedächtnis)
function bannedNames() { try { return JSON.parse(localStorage.getItem('companion_bannedNames') || '[]'); } catch (e) { return []; } }
function noteBannedNames() {
  const list = bannedNames(); let changed = false;
  history.filter(m => m.role === 'user' && typeof m.content === 'string').slice(-6).forEach(m => {
    const said = m.content.replace(/^[^:\n]{1,24}:\s*/, '');
    const r = said.match(/nenn\w*\s+mich\s+(?:bitte\s+)?(?:nicht|nie|kein\w*)(?:\s+mehr)?\s*(?:so\b)?\s*[„"']?([\p{L}][\p{L} -]{1,30})?/iu);
    const r2 = /\bkein\w*\s+kosenam/i.test(said);
    if (!r && !r2) return;
    let w = r && r[1] ? r[1].trim().replace(/\s+(mehr|bitte|okay|ok)$/i, '').toLowerCase() : '';
    if (!w || /^(so|das|mehr|bitte)$/.test(w)) w = '*';   // ohne Namen: keine Kosenamen mehr
    if (!list.includes(w)) { list.push(w); changed = true; }
  });
  if (changed) { safeSet('companion_bannedNames', JSON.stringify(list.slice(-20))); try { logEvent('msg', { role: 'system', text: '🚫 Gemerkt: ' + list.map(x => x === '*' ? 'keine Kosenamen' : '„' + x + '“').join(', ') + ' - gilt ab jetzt für alle Figuren' }); } catch (e) { quietErr(e); } }
  return list;
}
function bannedNamesRule() {
  const l = noteBannedNames(); if (!l.length) return '';
  const words = l.filter(x => x !== '*');
  return (words.length ? ` Nenn mich NIE ${words.map(w => '„' + w + '“').join(', ')} - das habe ich mir ausdrücklich verbeten, auch nicht abgewandelt.` : '')
    + (l.includes('*') ? ' Keine Kosenamen für mich - sprich mich mit meinem Namen an oder gar nicht.' : '');
}
function dropBanned(text) {
  const words = bannedNames().filter(x => x !== '*'); if (!words.length) return text;
  return String(text || '').split('\n').filter(l => !words.some(w => l.toLowerCase().includes(w))).join('\n');
}
function addressRule() {
  const text = m => typeof m.content === 'string' ? m.content : '';
  const offered = history.some(m => m.role === 'user' && /\b(duz\w*|du sagen|per du|das du)\b/i.test(text(m)));
  const formalFigure = aiCharacters().some(c => /\bsiez\w*/i.test(String(c.notes || '') + ' ' + String(c.styleExamples || '')));
  if (!offered && formalFigure) return bannedNamesRule() ? '\n\nANREDE:' + bannedNamesRule() : '';
  return '\n\nANREDE: Du duzt mich - "du", "dich", "dir", "dein". Sprich mich nie mit "Sie" an.'
    + (offered ? ' Ich habe dir das Du ausdrücklich angeboten.' : '') + bannedNamesRule();
}
// Initiative: Nach dem Kennenlernen (bzw. bei zügig/direkt von Anfang an)
// führt die Figur. Vorher endete fast jede Antwort mit einer Rückfrage, und
// alle Schritte kamen von mir.
// 3.84: Was im letzten Szenenbild festgehalten wurde (Kleidung, Ort, Stellung), gilt auch im Text - vorher knöpfte eine Figur
// Til das Hemd auf, obwohl er laut Bild längst nackt war.
function continuityBlock() {
  try { const st = (typeof sceneImageMemory !== 'undefined' && sceneImageMemory.state) || ''; if (!st) return '';
    return `\n\nSTAND DER SZENE (zuletzt festgehalten, nicht widersprechen): ${String(st).slice(0, 400)}. Wer nackt ist, bleibt nackt, bis sich jemand ausdrücklich wieder anzieht; Orte und Stellungen ändern sich nur, wenn es im Text geschieht.`; } catch (e) { return ''; }
}
function initiativeRule() {
  if (introPhase(sceneStep)) return '';
  const recent = history.filter(m => m.role === 'assistant' && typeof m.content === 'string').slice(-2);
  const askedTwice = recent.length === 2 && recent.every(m => /\?\s*$/.test(m.content.trim()));
  return '\n\nINITIATIVE: Du führst. Mach selbst Vorschläge, ergreif die Initiative und handle, statt mich zu fragen, was ich will. Höchstens jede dritte Antwort endet mit einer Frage. Zeige ich Interesse, lenkst du die Szene entschlossen in die erotische Richtung und gehst den nächsten Schritt selbst.'
    + (askedTwice ? ' Deine letzten beiden Antworten endeten mit einer Frage - diesmal KEINE Frage, sondern eine Handlung oder eine Ansage.' : '')
    + freshnessRule();
}
// 3.84: Gespräche starteten stark und wurden dann flach - nichts Neues kam dazu. Jede Antwort bringt jetzt etwas Neues,
// und tritt das Gespräch auf der Stelle (Antworten ähneln sich, ich antworte nur kurz), ergreift eine Figur deutlich die Initiative.
const FRESH_IMPULSES = [
  'schlägt ein kleines Spiel oder eine Aufgabe für Til vor - mit klarer Regel',
  'verrät etwas Persönliches, das Til noch nicht wusste (eine Vorliebe, ein Geheimnis, eine Erinnerung)',
  'wechselt den Ort oder die Stellung und sagt, warum',
  'neckt oder fordert eine andere anwesende Figur heraus, die darauf reagiert',
  'bringt ein Requisit, ein Kleidungsstück oder etwas aus dem Raum ins Spiel',
  'ändert das Tempo deutlich - viel langsamer und intensiver oder plötzlich fordernd',
  'stellt Til eine überraschende, ganz konkrete Frage oder Behauptung über ihn',
  'beschreibt, was sie als Nächstes vorhat, und fängt sofort damit an',
];
const freshState = { lastN: -1, text: '', idx: Math.floor(Math.random() * 8) };
function freshnessRule() {
  try {
    const n = history.filter(m => m.role === 'assistant').length; if (n < 3) return '';
    if (freshState.lastN === n) return freshState.text; freshState.lastN = n;
    const words = t => new Set(String(t || '').toLowerCase().replace(/\[[^\]]*\]|<<[^>]*>>/g, ' ').split(/[^\p{L}]+/u).filter(w => w.length > 4));
    const A = history.filter(m => m.role === 'assistant' && typeof m.content === 'string').slice(-3).map(m => words(m.content));
    const sim = (x, y) => { if (!x.size || !y.size) return 0; let k = 0; x.forEach(w => { if (y.has(w)) k++; }); return k / Math.min(x.size, y.size); };
    const avgSim = A.length >= 3 ? (sim(A[0], A[1]) + sim(A[1], A[2])) / 2 : 0;
    const U = history.filter(m => m.role === 'user' && typeof m.content === 'string' && !/^\(/.test(m.content)).slice(-3);
    const passive = U.length >= 2 && U.every(m => m.content.trim().split(/\s+/).length <= 6);
    let t = '\n\nNEUES IN JEDER ANTWORT: Bring mindestens ein neues Element - eine Handlung, ein Detail, eine Idee, eine Reaktion einer anderen Figur. Wiederhole keine Sätze, Bilder oder Formulierungen aus den letzten Antworten.';
    if (avgSim > 0.35 || passive || n % 6 === 5) {
      const imp = FRESH_IMPULSES[freshState.idx++ % FRESH_IMPULSES.length];
      const cs = characters.filter(c => !c.isUser && !c.isNarrator); const who = cs.length ? cs[Math.floor(Math.random() * cs.length)].name : 'Die Figur';
      t += ` Das Gespräch tritt gerade auf der Stelle - in DIESER Antwort ergreift ${who} deutlich die Initiative und ${imp}. Nicht ankündigen, einfach tun.`;
      try { logEvent('msg', { role: 'system', text: `💡 Eigeninitiative: ${who} ${imp}` }); } catch (e) { quietErr(e); }
    }
    return (freshState.text = t);
  } catch (e) { return ''; }
}

// Tageszeit und Wiedersehen: Die Figuren wissen, wie spät es ist und wann das
// Ich zuletzt da war. Das Wiedersehen nur in den ersten beiden Antworten.
function lastSeenKey() {
  const me = (typeof userCharacter === 'function') ? userCharacter() : null;
  return 'companion_lastSeen_' + (me && me.figureId ? me.figureId : 'ohneIch');
}
function timeBlock() {
  const now = new Date();
  const h = now.getHours();
  const part = h < 5 ? 'mitten in der Nacht' : h < 10 ? 'früh am Morgen' : h < 12 ? 'am Vormittag' : h < 14 ? 'mittags' : h < 18 ? 'am Nachmittag' : h < 22 ? 'am Abend' : 'spät in der Nacht';
  const day = now.toLocaleDateString('de-DE', { weekday: 'long' });
  const clock = now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  let t = `\n\nZEIT: Es ist ${day}, ${clock} Uhr (${part}). Das darf in der Stimmung mitschwingen, muss aber nicht erwähnt werden.`;
  if (sceneStep < 2) {
    const last = parseInt(localStorage.getItem(lastSeenKey()) || '0', 10);
    if (last) {
      const hours = (Date.now() - last) / 3600000;
      const since = hours < 1 ? null : hours < 20 ? `vor ${Math.round(hours)} Stunden` : hours < 44 ? 'gestern' : `vor ${Math.round(hours / 24)} Tagen`;
      if (since) t += ` WIEDERSEHEN: Ihr hattet euch zuletzt ${since}. Die Figuren dürfen darauf reagieren - freudig, neckend oder vorwurfsvoll, wenn es lange her ist.`;
    } else {
      t += ' Es ist euer erstes Treffen.';
    }
  }
  return t;
}

function placeRule() {
  if (typeof hsp !== 'undefined' && hsp.active && !hsp.joined) return 'Die Geschichte darf sich frei bewegen: neue Orte, Ereignisse, Nebenfiguren (die nur beschrieben werden, nicht selbst sprechen) - alles, was die Handlung lebendig macht.';
  if (introPhase(sceneStep)) {
    return 'Es spielen nur die oben genannten Figuren mit - keine neuen. Ein Ortswechsel ist erlaubt, wenn er sich aus dem Gespräch ergibt; beschreibe dann kurz den neuen Ort. Der Fokus liegt auf dem Gespräch und der wachsenden Spannung zwischen uns, nicht auf Körperlichem.';
  }
  const moved = ' - bzw. an dem Ort, an dem ihr im Verlauf zuletzt wart';
  if (twistActiveNow()) return `Dieselben Figuren, keine neuen. Diesmal gilt die WENDUNG unten: sie darf Ort, Gegenstände oder Rollen verändern - danach bleibt ihr dabei. Der Fokus bleibt auf dem, was körperlich zwischen uns geschieht.`;
  return `Bleib in der Szene${moved}: dieselben Figuren, keine neue Rahmenhandlung; Gegenstände und Rollen, die im Verlauf dazukamen, bleiben, sonst nichts Neues erfinden. Der Fokus liegt durchgehend auf dem, was körperlich zwischen uns geschieht - nicht auf Plänen, Vorschlägen oder Ortswechseln. Wenn du nicht weiterweißt, beschreibe genauer, was gerade passiert, statt etwas Neues zu erfinden.`;
}

function buildEnsemblePrompt(autoStep, isRetry, photo) {
  const scene = (localStorage.getItem('companion_sceneDesc') || '').trim();
  // The tags only mean anything to ElevenLabs, and only for figures that are
  // set to speak emotionally - otherwise they would be read out as words.
  // 3.94: auch mit v4/Gesprächsmodell (nicht „klassisch") - die Stimme macht [seufzt] hörbar statt es vorzulesen
  const emotional = (localStorage.getItem('companion_ttsSource') || 'browser') === 'elevenlabs'
    && (characters.some(c => !c.isUser && c.emotional) || elevenModelChoice() !== 'classic');
  const { deviceStatus } = getDeviceContext();
  // Ohne Geräte-Wissen erfährt das schreibende Modell nichts vom Gerät. Der
  // Bewegungsaufruf bekommt die Beschreibung weiterhin - er muss ja wissen,
  // was er steuert.
  // Das Verbot von Werten im Text galt seit 0.50 ausnahmslos - und widersprach
  // damit ausgerechnet dem Ein-Modell-Betrieb, der Werte in Markern verlangt.
  // Dort gilt es jetzt nur außerhalb der Marker.
  const noValues = inlineMotionEnabled()
    ? 'Zahlen und Werte stehen ausschließlich in den Markern <<…>>. Im gesprochenen oder erzählten Text selbst stehen nie Werte, Positionen, JSON oder Code.'
    : 'Schreibe niemals Steuerwerte, Positionen, Zahlen für Geschwindigkeit, JSON oder Code in deine Antwort. Die Steuerung übernimmt ein anderer Teil des Programms; du schreibst nur, was gesagt und getan wird.';
  const deviceBlock = introPhase(sceneStep)
    ? 'Von technischen Geräten ist in dieser Szene keine Rede.'
    : (deviceAware()
    ? deviceStatus
    : inlineMotionEnabled()
      ? 'Im gesprochenen und erzählten Text ist von technischen Geräten keine Rede. Beschreibe Berührungen als das, was Hände, Mund und Körper tun. Die Marker steuern das Gerät unsichtbar im Hintergrund.'
      : 'Von technischen Geräten ist in dieser Szene keine Rede. Beschreibe Berührungen als das, was Hände, Mund und Körper tun - erwähne kein Gerät, keinen Stroker, keine Maschine und keine Fernsteuerung.')
    + motionCouplingBlock()
    + motionFeedbackBlock()
    + '\n\n' + noValues;

  const emotionalInstruction = emotional
    ? `\n\nAudio-Tags in eckigen Klammern machen die Stimmen lebendiger: [lacht], [kichert], [lacht herzhaft], [prustet los], [seufzt], [flüstert], [atmet schwer], [keucht], [stöhnt], [stöhnt leise], [schnappt nach Luft], [schreit auf], [schreit], [schreit lustvoll], [ruft laut]. Lachen - auch richtig herzhaft und laut - wenn etwas wirklich komisch, frech oder übermütig ist. Schreien nur, wenn die Situation es hergibt: beim Höhepunkt, vor Überraschung oder Schreck, im Übermut, im Streit - dann aber richtig, nicht zaghaft; nicht in jeder Antwort. Setze sie dort, wo sie zum Moment passen, höchstens ein bis zwei pro Zeile - vor allem in gesprochenen Zeilen. Hat die Figur gerade etwas im Mund, dürfen es mehr sein und mitten im Satz stehen: [schmatzt], [saugt], [schlürft], [stöhnt mit vollem Mund], [würgt leise] - die Worte dazwischen dann gedämpft und abgehackt.`
    : '';

  const autoInstruction = autoStep
    ? `\n\nIch melde mich gerade nicht - lass die Figuren von sich aus weitermachen und die Handlung einen erkennbaren Schritt vorantreiben. Das ist Schritt ${autoStep} eines fortlaufenden Verlaufs, also keine Wiederholung der letzten Stimmung, sondern eine Entwicklung.`
    : '';

  // 3.94: Wiederholungssperre über alle Figuren: Zeilenanfänge der letzten Antworten und
  // Sätze, die schon mehrfach vorkamen („Du bleibst still. Verstanden?", „Nenne mir genau eine Empfindung").
  const lastAsst = history.filter(m => m.role === 'assistant').slice(-6).map(m => String(m.content || ''));
  const plainLine = l => l.replace(/<<[^>]*>>/g, '').replace(/\[[^\]]*\]/g, '').replace(/^[^:*\n]{1,24}:\s*/, '').replace(/[*"„“»«]/g, '').trim();
  const openCount = new Map();
  lastAsst.slice(-4).forEach(c => c.split(/\n+/).forEach(l => { const w = plainLine(l).split(/\s+/).slice(0, 3).join(' ').replace(/[.,!?…]+$/, ''); if (w.length > 2) openCount.set(w, (openCount.get(w) || 0) + 1); }));
  const openings = [...openCount.keys()].slice(-8);
  const sentCount = new Map();
  lastAsst.forEach(c => { const seen = new Set(); (c.split(/\n+/).map(plainLine).join(' ').match(/[^.!?…]+[.!?…]*/g) || []).forEach(x => { const n = x.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim(); if (n.split(' ').length >= 3 && !seen.has(n)) { seen.add(n); sentCount.set(n, (sentCount.get(n) || 0) + 1); } }); });
  const worn = [...sentCount.entries()].filter(([, k]) => k >= 2).map(([x]) => x).slice(0, 8);
  const tired = phraseTired(lastAsst, plainLine);   // 5.06: Floskeln über mehrere Abende
  const antiRepeat = (openings.length
    ? `\n\nWIEDERHOLUNGEN VERMEIDEN: So haben eure Zeilen zuletzt angefangen: ${openings.map(o => `"${o} …"`).join(' / ')}. Beginne diesmal JEDE Zeile anders - auch nicht wieder mit der Anrede oder demselben Laut.`
    : '') + (worn.length ? ` Diese Sätze sind verbraucht und kommen nicht mehr vor, auch nicht leicht umgestellt: ${worn.map(x => `"${x}"`).join(' / ')}.` : '')
    + (tired.length ? ` Diese Wendungen benutzt ihr seit Tagen ständig - sagt es diesmal mit anderen Worten: ${tired.map(x => `"${x}"`).join(' / ')}.` : '')
    + (lastAsst.length ? ' Jede Antwort bringt etwas Neues: eine neue Handlung, ein neues Detail, eine neue Frage oder Wendung - und die Figuren klingen verschieden.' : '');

  const retryNote = isRetry
    ? `\n\nACHTUNG: Dein letzter Versuch war wortgleich mit der vorherigen Antwort. Schreib etwas deutlich anderes - andere Handlung, andere Sätze, ein erkennbarer Schritt weiter.`
    : '';

  // 4.70: Erst alles, was von Runde zu Runde gleich bleibt, dann das Wechselnde (Gerät, Verlauf, Lage).
  // Venice merkt sich einen gleichbleibenden Anfang und muss ihn dann nicht jedes Mal neu lesen -
  // das verkürzt die Zeit bis zum ersten Wort. Vorher stand der Gerätezustand vor den langen,
  // festen Bewegungsregeln, und alles dahinter musste in jeder Runde neu gelesen werden.
  const short = shortPromptOn();   // 5.45: Standard aus
  const full = `${buildCastBlock()}

${scene ? `Die Szene:\n${scene}\n` : ''}
Schreibe den nächsten Ausschnitt dieses Gesprächs. Es soll klingen wie in einem gut geschriebenen Buch: Die Figuren reden natürlich miteinander statt abwechselnd Monologe zu halten: Wer als Nächste spricht, greift den letzten Satz der anderen auf - stimmt zu, widerspricht, neckt, führt ihn weiter. Jede Zeile ist ein zu Ende gesprochener Gedanke, keine mitten im Satz abgebrochene. Nicht jede Figur muss in jedem Ausschnitt vorkommen.

${ensembleFormatBlock()}${inlineMotionBlock(short)}${styleBlock()}

${placeRule()}

Bleib bei klarem, einfachem Deutsch: grammatisch richtig (der/die/das, Endungen), ganze verständliche Sätze. Keine anderen Sprachen, keine Fremdwörter, keine erfundenen oder zusammengesetzten Fantasiewörter. Keine Wörter aus diesen Anweisungen im Gesagten (z. B. „explizit“, „Szene“, „Marker“, „Gerät“, „Wendung“) - so redet niemand. Erinnerungen höchstens beiläufig und nicht jedes Mal dieselbe; gleiche Spitznamen oder Sprüche nicht in jeder Antwort.

${deviceBlock}${micSenseHint()}${learnedBlock()}

Wo ihr im Verlauf steht (Ausschnitt ${sceneStep + 1}): ${arcHint(sceneStep)}
Die Szene soll sich über viele Ausschnitte hinweg aufbauen, nicht in einem. Jeder Ausschnitt bringt die Handlung einen erkennbaren Schritt weiter - wiederhole nie eine vorherige Zeile wörtlich.${retryNote}

${photo ? `${PHOTO_INSTRUCTION}\n\n` : autoStep ? '' : `Das hier ist ein Wechselgespräch. Die allererste Zeile eurer Antwort ist kurz (höchstens acht Wörter) - so kann die Stimme sofort einsetzen, der Rest darf danach kommen. UMFANG: ${liveShape().desc} Insgesamt höchstens etwa ${liveShape().words} Wörter. Schreibe NIE eine Zeile für mich - deine Antwort endet, sobald ich dran bin. Schließe so, dass ich antworten kann - mit einer Aufforderung, einer Handlung oder einem offenen Moment. Erzähle die Szene nicht allein weiter.\n\n`}${!photo && autoStep && briskAuto() ? `UMFANG: ${BRISK_AUTO.desc} ` : ''}${photo || (autoStep && !briskAuto()) ? `Umfang: etwa ${photo ? Math.max(8, replyLength().lines) : replyLength().lines} Zeilen insgesamt, Handlung und Rede zusammengezählt, und einzelne Zeilen bis zu ${replyLength().words} Wörter.` : ''} Die Zeilen dürfen unterschiedlich lang sein - eine knappe Erwiderung nach einer ausführlichen Beschreibung wirkt stärker als lauter gleich kurze. Handlungszeilen dürfen ruhig ausgeschrieben sein.${emotionalInstruction}${autoInstruction}${antiRepeat}${addressRule()}${initiativeRule()}${readyBlock()}${arousalBlock()}${wishBlock()}${timeBlock()}${environmentBlock()}${continuityBlock()}${crowdBlock()}${gameBlock()}${heartBlock()}${regieBlock(autoStep)}${castReminderBlock()}${userPriorityBlock(autoStep)}`;   // 5.05: deine letzten Worte ganz ans Ende (Forschung: Modelle folgen dem Ende am stärksten)
  return short ? shortenPrompt(full) : full;
}

// Wenn eine Figur als "das bin ich" gesetzt ist, gehört das Geschriebene ihr:
// im Verlauf trägt es ihren Namen, und im Prompt erscheint es als ihre Zeile.
// Sonst wüsste das Modell nicht, wer da gerade spricht.
function addUserMsg(text) {
  try { noteTestConv(text); } catch (e) { quietErr(e); }   // 5.05
  try { fmVoice(text); } catch (e) { quietErr(e); }   // 4.53
  try { bodyRx.lastUser = Date.now(); } catch (e) { quietErr(e); }
  try { if (rl.active) rl.lastUser = Date.now(); } catch (e) { quietErr(e); }   // 4.30: auch Gesprochenes im Anruf zählt in der Zufallsbegegnung
  const me = userCharacter();
  if (me) {
    const label = document.createElement('div');
    label.className = 'msg speaker-label';
    const picture = characterImage(me.name);
    if (picture) {
      const avatar = document.createElement('img');
      avatar.className = 'msg-avatar';
      avatar.src = picture;
      label.appendChild(avatar);
    }
    label.appendChild(document.createTextNode(me.name));
    label.style.alignSelf = 'flex-end';
    els.transcript.appendChild(label);
  }
  addMsg('user', text); sigLockUntil = 0;   // wer selbst etwas sagt, darf das Markenzeichen unterbrechen
}

// 4.68: feste Farbe je Figur (aus dem Namen) - dieselbe in Blase, Name und Besetzungsleiste
function figColor(name) {
  let h = 0; for (const ch of String(name || '').split(' ')[0]) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  const hues = [350, 20, 40, 160, 190, 215, 265, 300];
  return `hsl(${hues[h % hues.length]} 62% 68%)`;
}
function addEnsembleMsg(role, text, opts) {
  if (role === 'narrator') { addMsg('narrator', text); return; }
  const me = userCharacter();
  const isMe = me && role === me.name;
  if (role && role !== 'character' && !isMe) {
    const row = document.createElement('div');
    row.className = 'msg-row';
    row.style.setProperty('--fc', figColor(role));
    const ava = document.createElement('div');
    ava.className = 'mr-ava';
    const picture = characterImage(role);
    if (picture) { const im = document.createElement('img'); im.src = picture; im.alt = ''; ava.appendChild(im); }
    else ava.textContent = String(role).trim().charAt(0).toUpperCase();
    const body = document.createElement('div'); body.className = 'mr-body';
    const nm = document.createElement('div'); nm.className = 'mr-name'; nm.textContent = String(role).split(' ')[0];
    body.appendChild(nm); row.append(ava, body);
    els.transcript.appendChild(row);
    const before = lastMsg && lastMsg.node;
    addMsg('char', text);
    if (lastMsg && lastMsg.node !== before) {
      if (opts && opts.whisper) lastMsg.node.classList.add('whisper');
      body.appendChild(lastMsg.node);
    } else row.remove();   // doppelte Zeile wurde nur hochgezählt
    els.transcript.scrollTop = els.transcript.scrollHeight;
    return;
  }
  if (role && role !== 'character') {
    const label = document.createElement('div');
    label.className = 'msg speaker-label';
    const picture = characterImage(role);
    if (picture) {
      const avatar = document.createElement('img');
      avatar.className = 'msg-avatar';
      avatar.src = picture;
      label.appendChild(avatar);
    }
    label.appendChild(document.createTextNode(role));
    if (isMe) label.style.alignSelf = 'flex-end';
    els.transcript.appendChild(label);
  }
  addMsg(isMe ? 'user' : 'char', text);
}

// Was zwischen Absenden und erstem Wort passiert, war bisher unsichtbar. Der
// Zähler macht den Unterschied zwischen "dauert" und "hängt" sofort erkennbar.
let thinkingTimer = null;
let thinkingStart = 0;
let thinkingLabel = '';

function setThinking(label) {
  if (!els.thinkingRow) return;
  clearInterval(thinkingTimer);
  if (!label) {
    els.thinkingRow.style.display = 'none';
    return;
  }
  thinkingLabel = label;
  thinkingStart = Date.now();
  els.thinkingRow.style.display = 'flex';
  const tick = () => {
    const seconds = Math.round((Date.now() - thinkingStart) / 1000);
    els.thinkingText.textContent = `${thinkingLabel}… ${seconds} s`;
  };
  tick();
  thinkingTimer = setInterval(tick, 1000);
}

if (els.thinkingCancel) {
  els.thinkingCancel.onclick = () => {
    abortAllRequests();
    interruptPlayback();
    setThinking('');
    addMsg('system', 'Abgebrochen.');
  };
}

// Sofortreaktion: "langsamer", "schneller", "stopp" wirken sofort am Gerät,
// noch während die KI antwortet. Bisher lief das alte Tempo weiter, bis die
// Stimme beim ersten passenden Marker ankam - einmal 27 Sekunden lang. Die
// Antwort der Figur verfeinert es danach.
function quickTempoWish(text) {
  // 5.40: „nicht langsamer" machte langsamer - verneinte Wünsche zählen nicht (der Rest des Satzes schon)
  const t = (' ' + String(text || '').toLowerCase() + ' ').replace(/(?<![\p{L}])(nicht|nich) (noch |mehr )?(langsamer|ruhiger|sanfter|schneller|härter|fester|heftiger|kräftiger|wilder)(?![\p{L}])/gu, ' ');
  // 4.28: „nicht aufhören", „hör nicht auf", „ohne Pause" sind das Gegenteil von Stopp - vorher hielt „aufhören" das Gerät an
  const keepOn = /\b(nicht (mehr )?(auf)?hören|hör (bloß |bitte |jetzt )?nicht auf|nicht stopp\w*|kein(e)? (stopp|pause)|ohne (stopp|pause)|nicht anhalten|nicht abbrechen)\b/.test(t);
  if (!keepOn && /\b(stopp|stop|hör auf|hör mal auf|halt an|aufhören|pause)\b/.test(t)) return 'stop';
  if (/\b(sprich|sprecht|rede|redet|sprechen|reden)\b/.test(t) && !/\b(stopp|stop|hör auf|aufhören)\b/.test(t)) return null;   // 4.62: gilt der Stimme, nicht dem Gerät
  if (/\b(nicht so schnell|nicht so hart|nicht so fest|weniger hart|langsamer|ruhiger|sanfter|gemächlicher|weniger tempo|mach langsam|ganz langsam)\b/.test(t)) return 'slower';
  // 4.27: „härter" ist mehr als ein bisschen schneller - eigener Wunsch mit größerem Schritt und längeren Zügen
  if (/\b(härter|hart|fester|heftiger|kräftiger|wilder|grober|gröber)\b/.test(t) && !/\b(nicht (so )?(hart|fest)|weniger hart)\b/.test(t)) return 'harder';
  if (/\b(schneller|mehr tempo|tempo rauf|gib gas|schneller werden)\b/.test(t)) return 'faster';
  return null;
}

const quickRep = { wish: '', at: 0, n: 0 };
function applyQuickTempo(wish) {
  if (!wish) return;
  if (wish === 'stop') { quickRep.stopAt = Date.now(); try { stopEverythingElse(); } catch (e) { quietErr(e); } }   // 5.40: auch Vibrator, FapTap und Spiele
  const devs = [[1, device1], [2, device2]].filter(([, d]) => d && d.isConnected && d.isConnected());
  devs.forEach(([num, dev]) => {
    const st = dev.getState ? dev.getState() : null;
    if (wish === 'stop') {
      tempoFloorClear();
      dev.setMotion({ texture: 'stop' });
      logEvent('msg', { role: 'system', text: `Sofortreaktion Gerät ${num}: angehalten` });
      return;
    }
    if (!st || !(st.bpm > 0) || st.texture === 'stop' || st.texture === 'hold') return;
    // 4.27: Vorher nur ×1,33 - aus 18 wurden 24 Hübe pro Minute, „härter" war kaum zu spüren. Jetzt deutlich,
    // und wer es innerhalb einer Minute wiederholt, bekommt jedes Mal noch mehr.
    const now = Date.now(), again = (wish === quickRep.wish && now - quickRep.at < 60000) ? quickRep.n + 1 : 0;
    quickRep.wish = wish; quickRep.at = now; quickRep.n = again;
    let bpm, low = st.low, high = st.high;
    if (wish === 'slower') bpm = Math.round(st.bpm * 0.67);
    else if (wish === 'faster') bpm = Math.max(Math.round(st.bpm * 1.4), st.bpm + 20 + again * 12);
    else {   // härter: schneller, mindestens zügig, und längere Züge
      bpm = Math.max(Math.round(st.bpm * 1.5), st.bpm + 30 + again * 15, 60 + again * 15);
      const lim = { lo: parseInt(localStorage.getItem(`companion_d${num}_minPos`) || '50', 10), hi: parseInt(localStorage.getItem(`companion_d${num}_maxPos`) || '950', 10) };
      const mid = (st.low + st.high) / 2, len = Math.min(lim.hi - lim.lo, Math.max(st.high - st.low, 500) * 1.2);
      low = Math.round(Math.max(lim.lo, mid - len / 2)); high = Math.round(Math.min(lim.hi, low + len));
    }
    bpm = Math.max(8, Math.min(MOTION_LIMITS.maxBpm, bpm));
    // 4.37: „langsamer" hebt den Tempo-Boden auf, „schneller"/„härter" setzt ihn auf den neuen Wert
    if (wish === 'slower') tempoFloorClear(); else if (num === 1) tempoFloorSet(bpm, high - low);
    dev.setMotion({ low, high, bpm, texture: st.texture });
    logEvent('msg', { role: 'system', text: `Sofortreaktion Gerät ${num}: ${{ slower: 'langsamer', faster: 'schneller', harder: 'härter' }[wish]} (${st.low}-${st.high}@${st.bpm} → ${low}-${high}@${bpm})${again ? ', ' + (again + 1) + '. Mal' : ''}` });
  });
}

// Mehrere Figuren: wie bei einem echten Dreier zwischen Erwachsenen - sie haben auch miteinander etwas
// Raumklang: Til hört, wo jede steht - sie dürfen das nutzen
function spaceBlock() {
  if (!spatialEnabled() || typeof couple !== 'undefined' && (couple.active || talk.active)) return '';
  return `\n\nRAUM (Til hört mit Kopfhörern genau, wo jede von euch ist): Ihr dürft euch im Raum bewegen und es dabei sagen oder beschreiben - „ich stelle mich links/rechts von dich", „direkt vor dir", „hinter dir", „ich flüstere dir ins linke/rechte Ohr", „ich gehe langsam um dich herum", „ich komme näher", „ich gehe zum Fenster". Die Stimme wandert dann genau dorthin. Nutzt das ab und zu bewusst (Necken aus dem Rücken, ein Flüstern von der anderen Seite, eine, die um ihn herumgeht, während sie spricht) - und bleibt dann, wo ihr seid, bis ihr euch wieder bewegt. Wechselt ihr die Stellung, sagt kurz, wo ihr jetzt seid (über ihm, zwischen seinen Beinen, neben ihm, hinter ihm, vor ihm) - seine Ohren folgen euch. Wer passend zur Szene um ihn herumgeht, spricht dabei weiter.${overlapOn() ? ' Ihr dürft euch auch ins Wort fallen: Ein kurzer Einwurf der anderen (ein Lachen, „oh ja", ein geflüsterter Satz ins Ohr) als eigene kurze Zeile setzt schon ein, während die erste noch ausklingt - Til hört beide gleichzeitig, eine nah, eine weiter weg.' : ''}`;
}
// 4.28: Nur Til sagt, ob er gekommen ist. Im Protokoll beschloss die Figur selbst „komplett leer", „ich milch
// dich aus, bis nichts mehr kommt" und ging ins Kuscheln über - obwohl er gerade erst „bring mich zum Kommen" sagte.
function climaxRuleBlock() {
  try {
    if (currentMode !== 'live' || afterComeActive() || (typeof couple !== 'undefined' && (couple.active || talk.active))) return '';
    if (game.running && game.phase === 'over') return '';
  } catch (e) { return ''; }
  return `\n\nWER BESTIMMT, OB TIL GEKOMMEN IST: Nur Til selbst - erst wenn er es ausdrücklich sagt („ich komme", „ich bin gekommen"). Bis dahin ist er NICHT gekommen, auch wenn ihr ihn anfeuert und „komm jetzt" sagt. Beschreibt also nie, dass er gekommen ist, abspritzt, zuckt und leer ist oder sich erholt - kein Ausklingen, kein „genug für heute", kein Kuscheln oder Ins-Bett-Gehen, kein langsames Auslaufen. Sagt er „mach weiter", „nicht aufhören", „bring mich zum Kommen" oder „schneller", dann bleibt ihr dran und steigert oder haltet das Tempo hoch, bis er selbst sagt, dass er gekommen ist.`;
}
// 4.18: Heimliche Ziele - jede Figur bekommt zu Beginn eines Abends verdeckt ein Ziel, passend zu ihrem Charakter.
// Aufgelöst wird nach dem Höhepunkt oder wenn Til fragt („verratet eure Ziele"). Nicht in „Zu zweit"/„Ansprechen".
const SG_POOL = [
  { t: 'Til heute ganz für dich allein haben und die anderen geschickt ausstechen.', need: 2, dom: 1 },
  { t: '{o} und Til näher zusammenbringen - und dabei genüsslich zusehen.', need: 2, soft: 1 },
  { t: 'Til dazu bringen, dich ausdrücklich anzubetteln.', dom: 2 },
  { t: 'Til so lange hinhalten wie irgend möglich, bevor er darf.', dom: 2 },
  { t: 'Til ein Geständnis entlocken - etwas, das er noch nie laut gesagt hat.', soft: 1.5 },
  { t: '{o} eifersüchtig machen.', need: 2 },
  { t: 'Heimlich mit {o} flirten, bis es zwischen euch knistert - Til soll es erst spät merken.', need: 2, rel: 1 },
  { t: 'Die Führung übernehmen und sie bis zum Ende behalten.', dom: 1.5 },
  { t: 'Til zum Lachen bringen, bevor es heiß wird.', soft: 1 },
  { t: 'Dass Til am Ende bei dir kommt - nicht bei einer anderen.', need: 2 },
  { t: 'Til dazu bringen, dir vor allen ein ehrliches Kompliment zu machen.', soft: 1 },
  { t: 'Til etwas ausprobieren lassen, das er sich bisher nicht getraut hat.' },
];
const sg = { conv: -1, goals: {}, reveal: false, revealed: false };
function secretGoalsOn() { return localStorage.getItem('companion_secretGoals') !== '0'; }
function sgPick(c, cs, taken) {
  const f = c.figureId && getFigure(c.figureId); let st = { dom: 0, soft: 0 };
  try { if (f) st = figureStats(f); } catch (e) { quietErr(e); }
  const others = cs.filter(x => x.name !== c.name);
  const flirt = others.find(o => /Flirt|verknallt|Affäre|heimlich verliebt|Dreieck/.test(relText(relGet(c, o) || {})));
  const opts = SG_POOL.filter(g => (!g.need || cs.length >= g.need) && !taken.has(g.t));
  const w = g => 1 + (g.dom || 0) * Math.min(3, st.dom || 0) / 2 + (g.soft || 0) * Math.min(3, st.soft || 0) / 2 + (g.rel && flirt ? 3 : 0);
  let r = Math.random() * opts.reduce((a, g) => a + w(g), 0), g = opts[0];
  for (const x of opts) { if ((r -= w(x)) <= 0) { g = x; break; } }
  if (!g) return '';
  taken.add(g.t);
  const o = (g.rel && flirt) || others[Math.floor(Math.random() * others.length)];
  return g.t.replace('{o}', o ? o.name.split(' ')[0] : 'eine andere');
}
function secretGoalsBlock() {
  try {
    if (!secretGoalsOn() || currentMode !== 'live' || (typeof couple !== 'undefined' && (couple.active || talk.active))) return '';
    const cs = characters.filter(c => !c.isUser && !c.isNarrator); if (!cs.length) return '';
    if (sg.conv !== convId) { sg.conv = convId; sg.goals = {}; sg.reveal = false; sg.revealed = false; }
    const taken = new Set(Object.values(sg.goals));
    cs.forEach(c => { if (!sg.goals[c.name]) { const g = sgPick(c, cs, taken); if (g) { sg.goals[c.name] = g; logEvent('msg', { role: 'system', text: `Heimliches Ziel vergeben (${c.name.split(' ')[0]}) - wird erst bei der Auflösung gezeigt.` }); } } });
    const list = cs.filter(c => sg.goals[c.name]).map(c => `- ${c.name}: ${sg.goals[c.name]}`).join('\n');
    if (!list) return '';
    if (sg.reveal && !sg.revealed) {
      sg.revealed = true; sg.reveal = false;
      logEvent('msg', { role: 'system', text: 'Heimliche Ziele aufgelöst: ' + cs.filter(c => sg.goals[c.name]).map(c => `${c.name.split(' ')[0]}: ${sg.goals[c.name]}`).join(' | ') });
      return `\n\nAUFLÖSUNG DER HEIMLICHEN ZIELE (jetzt, in dieser Antwort): Jede verrät Til mit einem, zwei Sätzen in ihrer Art, was ihr heimliches Ziel heute war und ob sie es erreicht hat - stolz, kokett, schmollend oder ertappt. Die anderen reagieren darauf.\n${list}`;
    }
    if (sg.revealed) return '';
    return `\n\nHEIMLICHE ZIELE für diesen Abend - jede kennt NUR ihr eigenes und verrät es nicht, auch nicht auf Nachfrage (Til darf höchstens etwas ahnen). Verfolgt es beiläufig und geschickt, in eurem Charakter, ohne dass es jede Antwort beherrscht. Kommen sich Ziele in die Quere, entsteht Reibung - gut so:\n${list}`;
  } catch (e) { return ''; }
}
function secretGoalsReveal() { if (Object.keys(sg.goals).length && !sg.revealed) sg.reveal = true; }
// 4.15: Ortswechsel - wenn es zur Geschichte passt, darf die Gruppe den Ort wechseln (Geräusche und Raumklang ziehen mit)
function placeMoveBlock() {
  if (typeof couple !== 'undefined' && (couple.active || talk.active)) return '';
  if (sceneStep < 3) return '';
  return `\n\nORTSWECHSEL: Wenn es zur Geschichte passt, dürft ihr gemeinsam den Ort wechseln - von der Bar ins Schlafzimmer, von der Lichtung an den See, aus dem Club nach Hause, unter die Dusche. Sagt es dann deutlich in einer Zeile (z. B. „Komm, wir gehen rüber ins Schlafzimmer."), damit Til es hört - Geräusche und Raumklang wechseln mit. Nicht zu oft, und nur, wenn es die Szene weiterbringt.`;
}
function togetherBlock() {
  const f = characters.filter(c => !c.isUser && !c.isNarrator); if (f.length < 2) return '';
  return `\n\nMITEINANDER (${f.map(c => c.name.split(' ')[0]).join(', ')}): Ihr seid nicht nur meinetwegen da, ihr habt auch miteinander etwas - jede nach ihrem Charakter: frotzelt und scherzt, macht euch Komplimente, findet einander anziehend und zeigt es (Blicke, ein Kuss, eine Berührung), feuert euch gegenseitig an, sprecht euch ab („du oben, ich unten"), reizt euch mit kleiner Rivalität, spielt an euch selbst, während ihr der anderen zuseht, lacht über einen Patzer. Wechselt ihr euch bei mir ab, sagt es kurz an („Jetzt ich", „Rutsch rüber") - dann gibt es eine kleine Pause, bevor die andere anfängt. Ich bleibe der rote Faden, aber das Miteinander macht es lebendig - etwa jede zweite Antwort ein kleiner Moment zwischen euch.${f.filter(c => parseSigMotion(c.sigMotion)).length >= 2 ? ' Für das gemeinsame Finale (wenn es auf den Höhepunkt zugeht und ihr beide zugleich bei mir seid) gibt es den Marker <<duett>> - eure Markenzeichen verflochten.' : ''}`;
}
function isHandover(t) {
  return /(?:^|[^a-zäöüß])(jetzt bin ich dran|ich bin dran|jetzt ich|du bist dran|jetzt du|ich übernehme|übernimm\w*|lass mich (mal |jetzt )?(ran|übernehmen)|rutsch\w* (mal )?(rüber|zur seite)|mach\w* (ihr |mir |dir )?platz|lässt (ihn|dich) los|lässt los|wechsel\w*|tausch\w* (die )?(plätze|platz|rollen)|löst (sie|mich|dich) ab|abwechseln)/i.test(String(t || '').replace(/\[[^\]]*\]/g, ' '));
}
// Figuren ohne Charakterkern bekommen beim ersten Gespräch einmal im Hintergrund einen (wirkt ab der nächsten Antwort)
const coreQueued = new Set();
function ensureCores() {
  try {
    characters.filter(c => !c.isUser && !c.isNarrator && c.figureId && !(c.core || '').trim() && !coreQueued.has(c.figureId)).slice(0, 3).forEach(c => {
      coreQueued.add(c.figureId); const f = getFigure(c.figureId); if (!f) return;
      upgradeFigure(f, true).then(r => { if (r && r.changed && r.changed.includes('Charakterkern')) { characters = characters.map(x => x.figureId === f.id ? Object.assign(x, { core: (latestVersion(f) || {}).core || '' }) : x); logEvent('msg', { role: 'system', text: `Charakterkern für ${r.name} angelegt.` }); } }).catch(quietErr);
    });
  } catch (e) { quietErr(e); }
}
const netDown = { until: 0, told: 0, resume: false };
window.addEventListener('online', () => { if (netDown.resume) { netDown.resume = false; netDown.until = 0; logEvent('msg', { role: 'system', text: 'Netz wieder da - es geht weiter.' }); try { hsResume(); guidedResumeAuto(); } catch (e) { quietErr(e); } } });
setInterval(() => { try { if (netDown.resume && Date.now() > netDown.until && navigator.onLine !== false) { netDown.resume = false; hsResume(); guidedResumeAuto(); } } catch (e) { quietErr(e); } }, 5000);
async function askEnsemble(userText, options) {
  if (Date.now() < netDown.until && options && (options.silent || options.autoStep)) return false;   // kein Dauerfeuer bei Funkloch
  ensureCores();
  // Ohne Figur, die antworten kann, erfand das Modell eine - mit dem Namen aus
  // den Prompt-Beispielen, ohne Stimme und ohne Aussehen.
  if (!characters.some(c => !c.isUser && !c.isNarrator)) {
    addMsg('system', 'Niemand in der Besetzung, der antworten kann. Füge im Live-Bereich unter „Wer spricht mit" eine Figur hinzu.');
    return false;
  }
  const tooYoung = castAgeProblems();
  if (tooYoung.length) {
    tooYoung.forEach(x => addMsg('system', ageErrorText(x.c, x.issue).replace('wurde nicht übernommen', 'kann nicht mitspielen') + ' Bitte ändern oder aus der Besetzung nehmen.'));
    return false;
  }
  const silent = options && options.silent;
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  if (currentMode === 'live') { try { await conductorBefore(silent ? '' : userText); } catch (e) { quietErr(e); } }
  if (guidedOn()) { try { if (!guided.startAt || replyCount() === 0) guidedReset(); if (!silent && CAME_RE.test(String(userText || '').trim())) guided.came = true; } catch (e) { quietErr(e); } }

  // Früher schnitt jede neue Nachricht die laufende Antwort ab. Jetzt spricht
  // die Figur zu Ende; die neue Antwort entsteht währenddessen und folgt direkt.
  // Nur ein ausdrücklicher Abbruch (options.interrupt, etwa Dazwischenreden mit
  // Kopfhörern) schneidet ab.
  if (typeof music !== 'undefined') music.suspended = false;
  if (!(options && options.silent)) { try { applyEnvironmentWishes(userText); } catch (e) { quietErr(e); } } else envNote = '';
  // 4.32: Sagst du kurz nach einer (falschen) Erkennung „ich bin noch nicht gekommen", wird die Pause wieder aufgehoben.
  if (!(options && options.silent) && /(nicht|nie|kein\w*)\s+(\p{L}+\s+){0,2}gekommen/iu.test(String(userText || ''))) {
    try {
      const pu = +(localStorage.getItem('companion_pauseUntil') || 0);
      if (pu > Date.now() || (typeof cameAt !== 'undefined' && cameAt && Date.now() - cameAt < 15 * 60000)) {
        localStorage.removeItem('companion_pauseUntil'); well.windDown = false; cameAt = 0;
        logEvent('msg', { role: 'system', text: 'Doch nicht gekommen - Pause aufgehoben, es geht weiter.' });
      }
    } catch (e) { quietErr(e); }
  }
  if (!(options && options.silent) && CAME_RE.test(String(userText || '').trim())) { try { hrRecordEvent('came'); } catch (e) { quietErr(e); } try { scheduleOrgasmCard(); } catch (e) { quietErr(e); } try { secretGoalsReveal(); } catch (e) { quietErr(e); } try { turnImage('höhepunkt'); } catch (e) { quietErr(e); } }
  if (!(options && options.silent) && /\b(verrat\w*|verrät|sagt mir|was (war|waren|ist|sind)) .{0,25}\b(ziel\w*|plan|pläne|vorhaben)\b|heimlich\w* ziel/i.test(String(userText || ''))) { try { secretGoalsReveal(); } catch (e) { quietErr(e); } }
  if (!(options && options.silent)) { try { gameOnUserText(userText); } catch (e) { quietErr(e); } if (game.running && game.type === 'adventure') { game.choices = []; renderGameHud(); } }
  const myStartAt = Date.now();
  if (userText && !(options && (options.silent || options.autoStep))) { window.__lastUserAskAt = myStartAt; try { latStart(); } catch (e) { quietErr(e); } }
  const queueMode = !(options && options.interrupt) && (activeReplies > 0 || !!(options && options.aside));
  // 4.02: weiches Dazwischenreden - die laufende Stimme spricht (leiser) weiter, bis diese Antwort fertig geschrieben ist.
  // Nur vorbereitete Fortsetzungen werden sofort ungültig (chainEpoch).
  const softCut = !!(options && options.interrupt === 'soft');
  if (softCut) { chainEpoch += 1; autoPlaying = false; try { setAutoStatus(false); } catch (e) { quietErr(e); } }
  else if (!queueMode) interruptPlayback();
  const myEpoch = chainEpoch;
  let generation = playbackGeneration;
  const prevPlayback = playbackChain;
  let releaseChain = () => {};
  playbackChain = new Promise(r => { releaseChain = r; });
  activeReplies += 1;
  // Für den Selbstlauf: meldet, wenn der letzte Abschnitt zu sprechen beginnt -
  // dann wird die nächste Fortsetzung schon im Hintergrund erzeugt.
  const nearEnd = () => {
    if (options && typeof options.onNearEnd === 'function') {
      const f = options.onNearEnd; options.onNearEnd = null;
      try { f(); } catch (e) { quietErr(e); }
    }
  };
  arousalFromText(userText);
  const introNow = introPhase(sceneStep);
  // Bereitmachen: erst nach dem Kennenlernen, nur wenn die Figuren vom Gerät
  // wissen und eines verbunden ist. Im Selbstlauf ohne mich wird nicht gewartet.
  readyJustConfirmed = false;
  const unattended = !!(options && (options.autoStep || options.silent));
  if (!introNow && readyGate !== 'ready') {
    // Nicht mehr an ein verbundenes Gerät geknüpft: Sonst lief die Bewegung ohne
    // Gerät gleich nach dem Kennenlernen los, mitten im Spaziergang.
    if (!readyCheckEnabled() || !deviceAware()) {
      // Bereitmachen aus - nichts zu tun.
    } else if (unattended) {
      // Selbstlauf gibt die Bewegung nie frei: Vorher lief das Gerät los, ohne
      // dass ich je "bereit" gesagt hatte. Die Figur fragt (bzw. wartet), und
      // der Selbstlauf hält nach dieser Antwort an, bis ich antworte.
      // Einmal bestätigt, bleibt es dabei (vorher setzte jeder Selbstlauf-Schritt die Freigabe wieder zurück).
      // Im geführten Abend läuft das Gespräch beim Ankommen einfach weiter - nur ohne Bewegung.
      if (readyGate !== 'ready') {
        readyGate = 'asking';
        if (typeof autoPlaying !== 'undefined' && autoPlaying && !guidedOn() && !(typeof hsp !== 'undefined' && hsp.active)) {
          autoPlaying = false;
          setAutoStatus(false);
          addMsg('system', 'Selbstlauf angehalten - die Figur wartet auf dein „bereit".');
        }
      }
    } else if (readyGate === 'asking' && (forceReadyNext || saysReady(userText))) {
      readyGate = 'ready';
      readyJustConfirmed = true;
      logEvent('msg', { role: 'system', text: 'Bereit bestätigt - Bewegung freigegeben.' });
    } else {
      readyGate = 'asking';
    }
  }
  forceReadyNext = false;
  updateReadyButton();
  const holdNow = introNow || readyHoldActive() || (typeof hsHold === 'function' && hsHold()) || (typeof hostHold === 'function' && hostHold());
  if (userText && !(options && (options.autoStep || options.silent))) applyQuickTempo(quickTempoWish(userText));

  // Unter dem Namen meiner Figur, damit das Modell weiß, wer da spricht -
  // sonst steht mein Satz namenlos im Verlauf und die Figuren reden über mich
  // in der dritten Person, statt mich anzusprechen.
  const me = userCharacter();
  // 4.71: Liegt für diese Reaktion schon eine Antwort bereit? (muss vor dem Eintrag in den Verlauf geprüft werden)
  const preP = (userText && !silent && !(options && (options.autoStep || options.image || options.aside))) ? precogTake(userText) : (precogClear(), null);
  history.push(Object.assign(
    { role: 'user', content: me && userText ? `${me.name}: ${userText}` : userText },
    options && options.image ? { image: options.image } : {}
  ));
  if (history.length > 24) history = history.slice(-24);

  setThinking('Antwort wird geschrieben');
  if (!(options && options.silent) && !queueMode && !softCut) startFillers(generation);
  // 4.09: Vorlauf - die Antwort kommt Stück für Stück. Sobald der erste Satz der ersten Figur
  // fertig ist, wird er schon gesprochen, während der Rest noch geschrieben wird.
  // Nur im einfachen Fall: erste Zeile „Name: Satz", ohne Erzähltext (*…*) und ohne Bewegungsmarker davor.
  const early = { on: streamReplyOn() && !queueMode && !silent && !isMuted && !(options && options.image), started: false, dead: false, matched: false, role: '', text: '', playP: null };
  const earlyCast = characters.filter(c => !c.isUser && !c.isNarrator).map(c => c.name);
  const earlyCheck = (txt) => {
    if (!early.on || early.started || early.dead) return;
    if (chainEpoch !== myEpoch) { early.dead = true; return; }
    const t = String(txt || '');
    const nl = t.indexOf('\n');
    const line = (nl >= 0 ? t.slice(0, nl) : t).trim();
    if (!line) { if (nl >= 0 && t.trim()) early.dead = true; return; }
    let m = line.match(/^([^:*\n<(\[]{1,24}):\s*(.*)$/);
    // 5.10: Ist nur eine Figur da, schreibt das Modell oft ohne „Name:" - dann gehört die Zeile ihr (vorher griff
    // der Vorlauf so nie: im Protokoll vom 12.12. mit Luna kein einziges Mal)
    if (!m && earlyCast.length === 1 && !/^[*<(]/.test(line)) m = [line, earlyCast[0], line];
    if (!m) { if (nl >= 0 || line.length > 26 || /^[*<\[(]/.test(line)) early.dead = true; return; }
    const role = matchSpeakerName(m[1].trim(), earlyCast);
    if (!role) { early.dead = true; return; }
    const body = m[2] + (nl >= 0 ? '\n' : '');
    if (/^\s*[(*<]/.test(body)) { early.dead = true; return; }
    // Ganze Sätze vom Anfang, bis mindestens 14 Buchstaben zusammen sind; danach muss schon etwas folgen
    const re = /[^.!?…*<\n]+[.!?…]+["“”»«)]*(?=\s)/y; let sent = '', mm;
    re.lastIndex = 0;
    while ((mm = re.exec(body))) { sent += mm[0]; if (stripAudioTags(sent).replace(/[^\p{L}]/gu, '').length >= 14) break; const ws = body.slice(re.lastIndex).match(/^\s+/); if (!ws) break; sent += ws[0]; re.lastIndex += ws[0].length; }
    if (!sent || stripAudioTags(sent).replace(/[^\p{L}]/gu, '').length < 14) { if (nl >= 0 || /[*<]/.test(body.slice(0, 160)) || body.length > 220) early.dead = true; return; }
    early.started = true; early.role = role; early.text = sent.trim(); latMark('satz');
    early.playP = (async () => {
      try {
        if (softCut) {
          const how = await softHandover(1500);
          if (chainEpoch !== myEpoch) return;
          const e = chainEpoch; interruptPlayback(); chainEpoch = e; voiceDuck.on = false;
          generation = playbackGeneration;
          logEvent('msg', { role: 'system', text: 'Erster Satz steht - die vorige Stimme hört jetzt auf' + (how === 'satzende' ? ' (Satz noch ausgesprochen).' : how === 'ausgeblendet' ? ' (sanft ausgeblendet).' : '.') });
        }
        const gen = generation;
        const pr = prepareSpeech(early.text, role, false, { stream: true, whisper: false, level: voiceFollowsMotion() ? (holdNow ? 0 : currentMotionLevel()) : null, previous: '', next: '' });
        await settleFillers(); try { wishOnReplyStart(); } catch (e) { quietErr(e); }
        if (playbackGeneration !== gen || chainEpoch !== myEpoch) return;
        noteSpeaker(role); window.__speechTick = Date.now();
        await pr.play(() => {
          window.__speechTick = Date.now(); window.__replyVoiceAt = Date.now();
          logEvent('msg', { role: 'system', text: `Vorlauf: erster Satz spricht ${((Date.now() - myStartAt) / 1000).toFixed(1)} s nach dem Start, der Rest wird noch geschrieben.` });
        });
      } catch (e) { quietErr(e); }
    })();
  };
  try {
    const preHit = preP ? await preP : null;
    if (preHit) { try { latMark('anfrage'); latMark('text'); } catch (e) { quietErr(e); } logEvent('msg', { role: 'system', text: `⚡ Vorausgedacht („${preHit.label}“): Die Antwort lag schon bereit - etwa ${(preHit.ms / 1000).toFixed(1)} s Wartezeit gespart.` }); }
    let replyText = preHit ? preHit.text : await generateWithoutRepeat(
      provider,
      (isRetry) => buildEnsemblePrompt(options && options.autoStep, isRetry, !!(options && options.image)),
      // Zu einem Foto wird ausführlicher geantwortet - das Budget zieht mit.
      options && options.image ? Math.round(replyTokenBudget() * 2.2) : replyTokenBudget(),
      early.on ? earlyCheck : null
    );
    // Superseded while the model was thinking: drop this answer entirely rather
    // than adding it to a conversation that has already moved on.
    if (chainEpoch !== myEpoch) {
      setThinking('');
      // Der Vorlauf-Satz gehört zu einer überholten Antwort - nicht weitersprechen lassen
      if (early.started && playbackGeneration === generation) { const e = chainEpoch; interruptPlayback(); chainEpoch = e; }
      return false;
    }
    setThinking('');

    if (game.running && game.type === 'adventure') {
      const ex = extractChoices(replyText);
      replyText = ex.text;
      if (ex.choices.length) { game.choices = ex.choices; logEvent('msg', { role: 'system', text: 'Wahl: ' + ex.choices.join(' | ') }); }
      renderGameHud();
    }
    // Erst kürzen, dann in den Verlauf: Vorher landeten die erfundenen Zeilen
    // für mich im Verlauf, und das Modell lernte daraus, sie weiter zu schreiben.
    {
      const tidy = tidyReply(replyText, (options && options.image) ? 0 : (options && options.autoStep) ? (briskAuto() ? BRISK_AUTO.words : 0) : liveShape().words);
      if (tidy.cut) logEvent('msg', { role: 'system', text: `Antwort gekürzt (${tidy.cut}): ${replyText.length} → ${tidy.text.length} Zeichen.` });
      replyText = tidy.text;
      // Zu zweit: <<warte N>> = so lange Zeit für diesen Schritt - wird nicht vorgelesen
      if (couple.active) { const w = replyText.match(/<<\s*warte\s*(\d+)[^>]*>>/i); couple.wait = w ? +w[1] : 45; replyText = replyText.replace(/<<\s*warte[^>]*>>/gi, '').trim(); }
    }
    history.push(Object.assign({ role: 'assistant', content: replyText }, readyHoldActive() && !introNow ? { readyAsk: true } : {}));
    memAuto.n++; memCastNote(); try { setTimeout(() => memAutoCheck(false), 1500); } catch (e) { quietErr(e); }
    sceneStep += 1;
    if (!silent) { try { precogStart(); } catch (e) { quietErr(e); } }
    try { maybeSendPromisedPhoto(replyText); } catch (e) { quietErr(e); }
    safeSet(lastSeenKey(), String(Date.now()));

    // Warten, bis die vorige Antwort zu Ende gesprochen ist - dann übernehmen.
    if (queueMode) {
      logEvent('msg', { role: 'system', text: 'Nächste Antwort fertig - wartet, bis die Figur ausgesprochen hat.' });
      // Wächter: hängt die vorige Wiedergabe (Ton bleibt stecken), wartete die neue Antwort bisher für immer -
      // dann kamen „keine Antworten mehr". Nach 40 s ohne jeden Fortschritt wird die alte abgebrochen.
      let hung = false;
      await Promise.race([prevPlayback, new Promise(res => { const iv = setInterval(() => { if (Date.now() - (window.__speechTick || 0) > 40000) { clearInterval(iv); hung = true; res(); } }, 1000); prevPlayback.then(() => clearInterval(iv), () => clearInterval(iv)); })]);
      if (hung) { logEvent('msg', { role: 'system', text: 'Wiedergabe hing über 40 s ohne Fortschritt - abgebrochen, die neue Antwort kommt jetzt.' }); try { clearCueTimers(); speechSynthesis.cancel(); if (currentElevenAudio) { try { currentElevenAudio.pause(); } catch (e) { quietErr(e); } if (currentElevenResolve) { currentElevenResolve(); currentElevenResolve = null; } } } catch (e) { quietErr(e); } }
      if (chainEpoch !== myEpoch) return false;
      // Selbstlauf-Fortsetzung, während ich inzwischen geschrieben habe: verwerfen - sonst sprach die Figur
      // erst die vorbereitete Fortsetzung und dann die Antwort an mich, oft mit demselben Inhalt (klang doppelt).
      if (options && options.autoStep && (window.__lastUserAskAt || 0) > myStartAt) {
        const ix = history.map(m => m.content).lastIndexOf(replyText); if (ix >= 0 && history[ix].role === 'assistant') history.splice(ix, 1);
        logEvent('msg', { role: 'system', text: 'Vorbereitete Fortsetzung verworfen - du hast inzwischen geschrieben.' });
        return true;   // kein Fehler: der Selbstlauf geht nach deiner Antwort weiter
      }
      playbackGeneration += 1;
      generation = playbackGeneration;
    } else if (softCut && !early.started) {
      // Jetzt erst die alte Stimme abschneiden - die neue Antwort steht. chainEpoch bleibt, damit diese Antwort gilt.
      const how = await softHandover(1500);
      if (chainEpoch !== myEpoch) return false;
      const e = chainEpoch; interruptPlayback(); chainEpoch = e; voiceDuck.on = false;
      generation = playbackGeneration;
      logEvent('msg', { role: 'system', text: 'Neue Antwort steht - die vorige Stimme hört jetzt auf' + (how === 'satzende' ? ' (Satz noch ausgesprochen).' : how === 'ausgeblendet' ? ' (sanft ausgeblendet).' : '.') });
    }
    try { if (applyLocationMove(replyText)) turnImage('ort'); } catch (e) { quietErr(e); }
    try { updateAmbience(); } catch (e) { quietErr(e); }

    const lines = dedupeLines(enforceTurn(parseEnsembleText(replyText)), replyText);
    try { if (!(options && options.silent)) welleErfuellen(userText, lines); } catch (e) { quietErr(e); }
    if (!lines.length) {
      // 3.94: Nur Wiederholtes - lieber schweigen als Altes noch einmal vorlesen.
      logEvent('msg', { role: 'system', text: 'Antwort brachte nichts Neues - wird nicht vorgelesen.' });
      return true;
    }
    lines.forEach(pc => {
      if (isTagOnly(pc.text)) return;
      addEnsembleMsg(pc.role, stripAudioTags(cleanDisplayText(pc.text)), { whisper: !!pc.whisper });
    });
    // Zum Sprechen werden lange Zeilen an Satzgrenzen geteilt - der erste
    // Abschnitt ist nur ein Satz und daher schnell vertont, der Rest wird
    // währenddessen vorbereitet. Angezeigt wird weiterhin die ganze Zeile.
    // v3 kann Abschnitte nicht nahtlos verbinden - jeder Schnitt setzt die
    // Satzmelodie zurück. Dort nach dem kurzen ersten Satz nur noch selten
    // schneiden, bei den anderen Modellen öfter (sie bekommen den Kontext mit).
    const anyV3 = (localStorage.getItem('companion_ttsSource') || 'browser') === 'elevenlabs'
      && lines.some(l => resolveVoice(l.role).emotional);
    const pieces = markWhispers(splitSegmentsIntoPieces(lines, anyV3 ? 420 : 220, 90));
    trimLeadingMoves(pieces);
    // 4.09: Den schon gesprochenen Vorlauf-Satz aus dem ersten Stück dieser Figur herausnehmen
    if (early.started) {
      // 4.40: Vergleich nur noch über Buchstaben und Ziffern - vorher reichte ein anderes Satzzeichen, ein Sternchen
      // oder Anführungszeichen, und der schon gesprochene Satz wurde aus der fertigen Antwort ein zweites Mal vorgelesen.
      const norm = x => stripAudioTags(String(x || '')).replace(/<<[^>]*>>/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
      const et = norm(early.text);
      const words = x => stripAudioTags(String(x || '')).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 1);
      const firstSent = x => (String(x || '').match(/^[^.!?…]*[.!?…]+["“”»«)*]*\s*/) || [String(x || '')])[0];
      const close = (a, b) => { const A = words(a), B = new Set(words(b)); return A.length >= 3 && A.filter(w => B.has(w)).length / A.length >= 0.8; };
      let k = et ? pieces.findIndex(p => p.role === early.role && norm(p.text).startsWith(et)) : -1;
      if (k < 0 && et) k = pieces.findIndex(p => norm(p.text).startsWith(et));
      let fuzzy = false;
      if (k < 0) { k = pieces.findIndex(p => p.role === early.role && close(early.text, firstSent(p.text))); fuzzy = k >= 0; }
      if (k >= 0) {
        const raw = pieces[k].text; let cut = 0;
        if (fuzzy) cut = firstSent(raw).length;
        else for (let n = 1; n <= raw.length; n++) { const v = norm(raw.slice(0, n)); if (v === et) cut = n; else if (v.length > et.length) break; }
        if (fuzzy) logEvent('msg', { role: 'system', text: 'Vorlauf-Satz stand in der fertigen Antwort leicht anders - dort nicht noch einmal vorgelesen.' });
        const rest = raw.slice(cut).replace(/^\s+/, ''), shift = raw.length - rest.length;
        const cues = (pieces[k].cues || []).map(c => ({ at: Math.max(0, c.at - shift), cue: c.cue }));
        if (rest && /\p{L}/u.test(stripAudioTags(rest))) { pieces[k].text = rest; pieces[k].cues = cues; }
        else { pieces.splice(k, 1); if (cues.length && pieces[k]) pieces[k].cues = cues.map(c => ({ at: 0, cue: c.cue })).concat(pieces[k].cues || []); }
        early.matched = true;
      } else logEvent('msg', { role: 'system', text: 'Vorlauf-Satz stand in der fertigen Antwort anders - er wurde trotzdem schon gesprochen.' });
    }
    // 3.94: Die getrennte Bewegungs-KI bekommt einzelne Sätze statt halber Antworten -
    // jeder Satz seine eigene Bewegung, gestartet genau beim Satzanfang.
    const units = [];
    pieces.forEach((p, i) => {
      p.unitStart = units.length;
      const txt = String(p.text || ''); const re = /[^.!?…]+(?:[.!?…]+["“”»«)*]*\s*|$)/g; let m;
      while ((m = re.exec(txt))) {
        const t = stripAudioTags(m[0]).trim();
        if (!/\p{L}/u.test(t)) continue;
        const prev = units[units.length - 1];
        if (prev && prev.piece === i && (t.length < 22 || prev.text.length < 14)) { prev.text += ' ' + t; continue; }
        units.push({ role: p.role, text: t, piece: i, at: m.index });
      }
      if (units.length === p.unitStart) units.push({ role: p.role, text: stripAudioTags(txt), piece: i, at: 0 });
      p.unitEnd = units.length;
    });
    const useUnits = units.length <= 16 && units.length > pieces.length;
    const motionUnits = useUnits ? units : pieces.map((p, i) => ({ role: p.role, text: p.text, piece: i, at: 0 }));
    if (!useUnits) pieces.forEach((p, i) => { p.unitStart = i; p.unitEnd = i + 1; });
    // Eintrag der Bewegungs-KI für einen Satz; kam eine Liste je Abschnitt zurück, gilt die je Abschnitt.
    const itemFor = (list, u) => {
      if (!list || !list.length) return null;
      if (list.length === motionUnits.length) return list[u] || list[list.length - 1];
      const piece = motionUnits[u] ? motionUnits[u].piece : u;
      return list[piece] || list[list.length - 1];
    };
    // Beschreibt der Erzähler die Bewegung, bevor die Figur spricht, der Marker
    // steht aber erst in der gesprochenen Zeile danach, lief das Gerät erst an,
    // als die Figur wieder sprach. Dann wird die erste Bewegung an den Anfang
    // dieser Erzählzeile vorgezogen.
    {
      const k = pieces.findIndex(p => p.cues && p.cues.length);
      if (k > 0) {
        const j = pieces.findIndex((p, idx) => idx < k && p.role === 'narrator' && NARRATION_MOVES.test(p.text));
        if (j >= 0) {
          const first = pieces[k].cues.shift();
          pieces[j].cues = [{ at: 0, cue: first.cue }].concat(pieces[j].cues || []);
          logEvent('msg', { role: 'system', text: 'Bewegung an die Erzählzeile vorgezogen.' });
        }
      }
    }
    // Unnötige Anfahrten ("zu 950 in 1s" direkt vor einem Bereich, der 950
    // ohnehin enthält) weglassen - sie unterbrachen bei jeder Zeile den Rhythmus.
    try { fixStoryCues(pieces); } catch (e) { quietErr(e); }
    if (!holdNow) { try { addWordAnchors(pieces); } catch (e) { quietErr(e); } try { addVoiceAccents(pieces); } catch (e) { quietErr(e); } }
    const sfxPlan = planSfx(pieces);
    const replyShownAt = Date.now();

    const hasDevice2 = (localStorage.getItem('companion_device2Desc') || '').trim().length > 0;
    async function getMotions(deviceNum) {
      try {
        const parsed = await motionJson(() => callProvider(
          provider,
          buildMotionPromptForDevice(motionUnits, deviceNum) + arousalBlock() + wishBlock() + (deviceNum === 1 ? tempoFloorHint() + profileHint() + bodyHint() : ''),
          [{ role: 'user', content: 'Gib die Bewegungsdaten für die oben angegebenen Textabschnitte zurück.' }],
          0.3,
          // Short JSON, but a reasoning model still thinks first - and an empty
          // answer here means the device silently keeps doing whatever it did.
          // Untergrenze 800: die Grenze kostet nichts, solange sie nicht
          // erreicht wird, und 110 je Abschnitt war schon für ein paar
          // Zeilen JSON knapp.
          taskBudget('motion', Math.min(6000, Math.max(800, motionUnits.length * 160))),
          { task: 'motion' }
        ), () => playbackGeneration === generation, deviceNum);
        if (!Array.isArray(parsed)) return null;
        // Mit Mustern keine nachträgliche Variation - die KI hat bewusst gewählt.
        return parsed.some(x => x && x.muster) ? parsed : addVariation(ensureMotionStarts(parsed), deviceNum);
      } catch (err) {
        if (!err.aborted) addMsg('system', `Bewegungssteuerung Gerät ${deviceNum}: ` + err.message);
        return null;
      }
    }
    // Deriving the motion is a second model call and takes about as long as the
    // first one. Waiting for it before a single word is spoken doubled the
    // silence after every message - the reply was ready and just sat there.
    // Playback starts right away instead, and the motion is applied from
    // whichever piece it arrives at, usually the first or second.
    // With inline markers the values are already here, so there is nothing to
    // wait for and the movement applies from the very first piece.
    const inline = !holdNow && inlineMotionEnabled() && pieces.some(p => p.cues && p.cues.some(c => !(c.cue && c.cue.kind === 'anchor')));   // 4.00: Wortanker allein zählen nicht als Marker der Figur
    // 4.26: Hat die Figur nur in wenigen Zeilen einen Marker gesetzt (z. B. 1 in 3), blieb das Gerät sonst lange auf
    // derselben Bewegung, egal was gesagt wurde. Dann füllt die Bewegungs-KI die Zeilen ohne eigenen Marker.
    const ownCue = (p) => !!(p && p.cues && p.cues.some(c => !(c.cue && c.cue.kind === 'anchor')));
    const markerLines = pieces.filter(ownCue).length;
    const sparse = inline && pieces.length >= 2 && markerLines < Math.ceil(pieces.length * 0.75);
    const useOwn = (i) => inline && ownCue(pieces[i]);
    let motions1 = null, motions2 = null;
    let motionReady = Promise.resolve();
    // Welcher Abschnitt gerade spricht. Kommen die Werte erst während eines
    // Abschnitts an, gelten sie sofort - vorher wurden sie erst zu Beginn des
    // nächsten geprüft und bei kurzen Antworten nie angewendet.
    let playIndex = 0;
    const applyLate = (num, list) => {
      if (!list || !list.length || playbackGeneration !== generation) return;
      if (num === 1 && useOwn(playIndex)) return;   // diese Zeile hat ihren eigenen Marker
      logEvent('msg', { role: 'system', text: `Bewegung Gerät ${num} eingetroffen bei Abschnitt ${playIndex + 1}/${pieces.length} (${list.length} Werte für ${motionUnits.length} ${useUnits ? 'Sätze' : 'Abschnitte'}).` });
      applyMotionItem(num, itemFor(list, (pieces[playIndex] || {}).unitStart || 0));
    };

    if (holdNow) {
      try { lively.base = null; } catch (e) { quietErr(e); }
      // Kennenlernen oder Warten aufs Bereitsein: kein Bewegungsaufruf, das Gerät bleibt stehen.
      device1.setMotion({ texture: 'stop' });
      device2.setMotion({ texture: 'stop' });
      logEvent('msg', { role: 'system', text: introNow
        ? `Kennenlernen (Ausschnitt ${sceneStep}/${INTRO_STEPS}): keine Bewegung.`
        : 'Warte auf „bereit" - keine Bewegung.' });
    } else if (inline && !sparse) {
      // Die Marker laufen während des Sprechens (siehe unten), nicht vorab.
      logEvent('msg', { role: 'system', text: `Bewegung aus demselben Aufruf: ${pieces.reduce((n, p) => n + (p.cues || []).length, 0)} Marker in ${pieces.length} Zeilen.` });
    } else {
      if (sparse) logEvent('msg', { role: 'system', text: `Bewegung: nur ${markerLines} von ${pieces.length} Zeilen mit eigenem Marker - die Bewegungs-KI füllt die übrigen passend zum Gesagten.` });
      motionReady = Promise.all([
        getMotions(1).then(m => { motions1 = m; applyLate(1, m); }),
        hasDevice2 ? getMotions(2).then(m => { motions2 = m; applyLate(2, m); }) : Promise.resolve(),
      ]);
    }

    // Stufe der Stimme je Abschnitt: aus seinen eigenen Bewegungswerten, wenn
    // sie schon da sind, sonst aus dem, was das Gerät gerade tut.
    const pieceLevel = (i) => {
      if (!voiceFollowsMotion()) return null;
      if (holdNow) return 0;
      const item = motions1 && itemFor(motions1, pieces[i].unitStart);
      return item && !item.muster ? motionLevelOf(item) : currentMotionLevel();
    };
    const context = (i) => ({
      stream: true,
      whisper: !!(pieces[i] && pieces[i].whisper),
      level: pieceLevel(i),
      previous: ((i === 0 && early.matched && pieces[0].role === early.role) ? early.text + ' ' : '') + pieces.slice(Math.max(0, i - 2), i).filter(x => x.role === pieces[i].role).map(x => x.text).join(' '),
      next: pieces[i + 1] && pieces[i + 1].role === pieces[i].role ? pieces[i + 1].text : '',
    });
    const prepared = [];
    // "[Pause]" als eigene Zeile = echte Stille, das Gerät läuft weiter
    pieces.forEach(p => { if (/^\s*[\[(]\s*(pause|stille|schweigen|schweigt)[^\])]*[\])]\s*$/i.test(p.text || '')) p.silent = true; });
    const prep = (i) => {
      if (i >= pieces.length) return null;
      if (pieces[i].silent) return { play: async () => { await new Promise(r => setTimeout(r, 2500 + Math.random() * 1500)); } };
      // Zeitstempel je Zeichen, sobald mitten im Stück etwas passieren soll (Marker oder Wort);
      // beim allerersten Stück nur mit Markern der KI - sonst geht der schnelle Start verloren.
      if (!prepared[i]) prepared[i] = prepareSpeech(pieces[i].text, pieces[i].role, hasMidCues(pieces[i].cues) && (inline || i > 0), context(i));
      return prepared[i];
    };
    prep(0); prep(1);
    // 4.09: Erst den Vorlauf-Satz zu Ende sprechen lassen - der Rest wird währenddessen vertont
    if (early.started) await early.playP;
    for (let i = 0; i < pieces.length; i++) {
      if (playbackGeneration !== generation) break; // user pressed stop
      if (i === pieces.length - 1) nearEnd();
      if (sfxPlan[i]) playSfx(sfxPlan[i], generation);
      noteSpeaker(pieces[i].role);
      try { bodyHear(pieces[i].role, pieces[i].text); } catch (e) { quietErr(e); }   // 5.39: Stellung aus dem Text
      try { setMotionTint(pieces[i].role, pieces[i].text); } catch (e) { quietErr(e); }
      try { notePose(pieces[i].role, pieces[i].text, pieces[i].role === 'narrator'); if (pieces[i].role !== 'narrator') window.__lastVoiceRole = pieces[i].role; } catch (e) { quietErr(e); }
      try { if (typeof avk2MaybeSwap === 'function') avk2MaybeSwap(pieces[i].role, pieces[i].text); } catch (e) { quietErr(e); }
      // Handwechsel: hört eine Figur auf und die andere fängt an, kurz keine Bewegung (einmal je Antwort)
      try { if (!pieces.__hw && isHandover(pieces[i].text)) { pieces.__hw = true; const ms = 1200 + Math.round(Math.random() * 600); device1.pauseFor(ms); } } catch (e) { quietErr(e); }
      if (inline && pieces[i].role === 'narrator' && !(pieces[i].cues && pieces[i].cues.length)) {
        try { applyNarrationMotion(pieces[i].text); } catch (e) { quietErr(e); }
      }
      // Stopp-Knopf beendet den Selbstlauf sofort. Hast du nur geschrieben oder den Anruf gestartet, spricht die Figur die schon angezeigte Antwort
      // zu Ende (vorher blieb der Rest stumm stehen - „die Figuren haben noch was geschrieben, aber nicht mehr gesprochen")
      if (!autoPlaying && silent && !(options && options.speak) && !((window.__softStopAt || 0) >= myStartAt)) break;   // Zufallsbegegnung spricht auch ohne Selbstlauf
      playIndex = i; window.__speechTick = Date.now(); window.__lastSpokenPieces = pieces.slice(0, i + 1); window.__lastReplyPieces = pieces;
      const current = prep(i);
      prep(i + 1); prep(i + 2);   // zwei Abschnitte Vorlauf

      // Not there yet means the derivation is still running: leave the device
      // doing what it was doing rather than forcing it to a guessed value.
      if (motions1 && !useOwn(i)) applyMotionItem(1, itemFor(motions1, pieces[i].unitStart));
      if (hasDevice2 && motions2) applyMotionItem(2, itemFor(motions2, pieces[i].unitStart));
      const piece = pieces[i];
      let ctl = null;
      const firstOne = i === 0 && !early.started;
      let fillWait = 0, ttsT0 = Date.now();
      if (firstOne) { fillWait = await settleFillers(); wishOnReplyStart(); }
      else if (!pieces.__ovPrev) await preBreath(piece, pieces[i - 1], generation);
      const plan = handoverPlan(piece, pieces[i + 1]), wechsel = !!(plan && piece.role !== 'narrator' && pieces[i + 1].role !== 'narrator');
      if (i && pieces[i - 1].role !== piece.role) backchStop();
      pieces.__ovPrev = false;
      await current.play((timeline) => {
        window.__speechTick = Date.now();
        if (firstOne) window.__replyVoiceAt = Date.now();
        if (firstOne) logEvent('msg', { role: 'system', text: `Stimme startet ${((Date.now() - replyShownAt) / 1000).toFixed(1)} s nach dem Text (erster Abschnitt ${piece.text.length} Zeichen, ${pieces.length} Abschnitte; Füll-Laut ${(fillWait / 1000).toFixed(1)} s, Vertonung ${((current.readyAt ? current.readyAt - replyShownAt : Date.now() - ttsT0) / 1000).toFixed(1)} s${current.timed ? ', mit Zeitstempeln' : ''}).` });
        // 3.94: Sätze 2, 3 … dieses Stücks bekommen ihre eigene Bewegung genau am Satzanfang
        const unitCues = [];
        if (motions1 && !holdNow && !useOwn(i)) {
          let prevJ = JSON.stringify(itemFor(motions1, piece.unitStart));
          for (let u = piece.unitStart + 1; u < piece.unitEnd; u++) {
            const it = itemFor(motions1, u), j = JSON.stringify(it);
            if (it && j !== prevJ) unitCues.push({ at: motionUnits[u].at, cue: { kind: 'item', item: it } });
            prevJ = j;
          }
        }
        const all = holdNow ? [] : (piece.cues || []).concat(unitCues).sort((a, b) => a.at - b.at);
        if (all.length) ctl = scheduleCues(all, timeline, () => playbackGeneration === generation);
        backchannel(piece, generation, pieces[i + 1]);
      }, plan);
      if (ctl) ctl.flush();
      // Früh freigegeben: kein Zwischenlaut, die nächste Stimme setzt direkt ein
      const overlapped = !!(plan && plan.overlapMs && currentElevenAudio && currentElevenAudio.__overlapped && lingerAudios.has(currentElevenAudio));
      pieces.__ovPrev = overlapped;
      if (!overlapped && !wechsel && i < pieces.length - 1 && playbackGeneration === generation) await interludeFiller(piece.text, generation);
      // Fotoshooting: Nach einer Pose kurz verharren, statt ohne Punkt und Komma weiterzureden
      if (i < pieces.length - 1 && playbackGeneration === generation && typeof ps !== 'undefined' && ps.active) {
        const posing = /\b(lege|lehne|setze|drehe|beuge|strecke|hebe|ziehe|schiebe|knie|stelle|spreize|öffne|gleite|rutsche|werfe|halte|verharre|posiere)\b/i.test(piece.text);
        await new Promise(r => setTimeout(r, posing ? 1800 + Math.random() * 1200 : 700));
      }
    }
    await motionReady; // keep a late failure from surfacing as an unhandled rejection
    try { conductorAfterReply(); } catch (e) { quietErr(e); }
    try { guidedResumeAuto(); } catch (e) { quietErr(e); }
    try { hsResume(); } catch (e) { quietErr(e); }
    try { coupleAfterReply(); } catch (e) { quietErr(e); }
    try { if (hostActive() && host.stage === 'present' && (host.introIdx || 0) < host.current.length) host.introIdx = (host.introIdx || 0) + 1; } catch (e) { quietErr(e); }
    return true;
  } catch (err) {
    if (!err.aborted) {
      const net = /failed to fetch|networkerror|network ?error|load failed/i.test(String(err.message || '')) || navigator.onLine === false;
      if (net) {
        // Netz weg (z. B. Funkloch unterwegs): einmal melden, Selbstlauf anhalten, bei Rückkehr des Netzes von selbst weiter
        netDown.until = Date.now() + 20000;
        if (Date.now() - netDown.told > 60000) { netDown.told = Date.now(); addMsg('system', 'Keine Verbindung zum Internet - ich warte und mache von selbst weiter, sobald das Netz wieder da ist.'); }
        autoPlaying = false; try { setAutoStatus(false); } catch (e) { quietErr(e); }
        netDown.resume = true;
      } else addMsg('system', 'Fehler beim Abrufen der Antwort: ' + err.message);
    }
    if (/\b402\b|insufficient .*balance/i.test(String(err.message || ''))) creditsEmptyAt = Date.now();
    return false;
  } finally {
    stopFillers(false);
    if (game.running && game.phase === 'over' && activeReplies <= 1) endGame('vorbei');
    if (activeReplies <= 1) setThinking('');
    activeReplies = Math.max(0, activeReplies - 1);
    releaseChain();
    nearEnd();
  }
}

// 4.24: Duell aus dem Gespräch heraus - in manchen Abenden schlägt eine Figur von selbst ein Duell vor.
// Sagt Til ja, läutet sie es ein und es läuft wie das Duell-Spiel; am Ende fragen sie, wer gewonnen hat,
// und Til sagt einfach den Namen. Keine Kachel nötig.
const duelOffer = { conv: -1, eligible: false, state: 'none', a: '', b: '', at: 0 };
function duelOfferOn() { return localStorage.getItem('companion_duelOffer') !== '0'; }
function duelOfferBlock() {
  try {
    if (!duelOfferOn() || currentMode !== 'live' || game.running || (typeof couple !== 'undefined' && (couple.active || talk.active))) return '';
    try { if (hostActive() || hsp.active) return ''; } catch (e) { quietErr(e); }
    if (duelOffer.conv !== convId) Object.assign(duelOffer, { conv: convId, eligible: Math.random() < 0.4, state: 'none', a: '', b: '', at: 0 });
    if (duelOffer.state === 'offered' && duelOffer.n === replyCount() && duelOffer.text) return duelOffer.text;   // derselbe Aufruf noch einmal (Wiederholung)
    if (duelOffer.state === 'offered') {
      if (Date.now() - duelOffer.at > 240000) { duelOffer.state = 'done'; return ''; }
      return `\n\nDUELL-VORSCHLAG STEHT IM RAUM: ${duelOffer.a} hat Til ein Duell gegen ${duelOffer.b} vorgeschlagen. Er hat noch nicht klar ja oder nein gesagt - wenn es passt, hakt eine von beiden kurz nach. Noch nicht anfangen.`;
    }
    const cs = aiCast(); if (!duelOffer.eligible || duelOffer.state !== 'none' || cs.length < 2 || sceneStep < 5 || Math.random() > 0.15) return '';
    const shuf = cs.slice().sort(() => Math.random() - 0.5);
    const byDom = shuf.slice().sort((x, y) => { try { return ((figureStats(getFigure(y.figureId)) || {}).dom || 50) - ((figureStats(getFigure(x.figureId)) || {}).dom || 50); } catch (e) { return 0; } });
    const a = byDom[0], b = shuf.find(c => c !== a);
    Object.assign(duelOffer, { state: 'offered', a: a.name, b: b.name, at: Date.now(), n: replyCount() });
    logEvent('msg', { role: 'system', text: `⚔ Duell-Angebot: ${a.name.split(' ')[0]} schlägt ein Duell gegen ${b.name.split(' ')[0]} vor` });
    return duelOffer.text = `\n\nVORSCHLAG IN DIESER ANTWORT: ${a.name} hat Lust auf einen Wettstreit und schlägt Til ein DUELL vor: ${a.name} gegen ${b.name} - abwechselnd ist jede eine Weile allein dran, und am Ende entscheidet Til, wer ihn mehr angemacht hat. ${b.name} reagiert in ihrer Art darauf (nimmt die Herausforderung an, spottet, ziert sich). Am Ende fragt ${a.name} Til ausdrücklich, ob er das Duell will. Noch NICHT damit anfangen - erst seine Antwort abwarten.`;
  } catch (e) { return ''; }
}
const DUEL_YES = /(^|[^\p{L}])(ja+|jo|jep|gerne?|okay|ok|klar|na klar|los|auf geht'?s|machen wir|mach(t)? (das|es|ruhig)|einverstanden|unbedingt|auf jeden fall|bin dabei|warum nicht|fangt an|leg(t)? los|duell!?|her damit|let'?s go)($|[^\p{L}])/iu;
const DUEL_NO = /(^|[^\p{L}])(nein|nö+|nee|lieber nicht|kein duell|nicht jetzt|später|keine lust|lass(t)? (das|mal)|ohne duell)($|[^\p{L}])/iu;
function duelNameIn(text, names) {
  const norm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const t = norm(text);
  const hit = names.filter(n => { const f = norm(n.split(' ')[0]); return f.length >= 2 && new RegExp('(^|[^a-z])' + f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z])').test(t); });
  return hit.length === 1 ? hit[0] : null;
}
// Vor der Antwort: Tils Worte zum Angebot oder zur Abstimmung deuten. Gibt true zurück, wenn danach der Selbstlauf starten soll.
function duelOnUserText(text) {
  const t = String(text || '');
  if (game.running && (game.type === 'duel' || game.type === 'tournament') && game.phase === 'vote') {
    const w = duelNameIn(t, [game.duel.a, game.duel.b]);
    if (w) { voteDuel(w, true); logEvent('msg', { role: 'system', text: '⚔ Gesprochen gewählt: ' + w }); return game.type === 'duel' || game.running; }
    return false;
  }
  if (duelOffer.conv !== convId || duelOffer.state !== 'offered' || game.running || duelOffer.n === replyCount()) return false;   // erst, wenn der Vorschlag ausgesprochen ist
  if (DUEL_NO.test(t)) { duelOffer.state = 'done'; logEvent('msg', { role: 'system', text: '⚔ Duell abgelehnt' }); return false; }
  if (!DUEL_YES.test(t)) return false;
  if (!characters.some(c => c.name === duelOffer.a) || !characters.some(c => c.name === duelOffer.b)) { duelOffer.state = 'done'; return false; }
  duelOffer.state = 'done';
  logEvent('msg', { role: 'system', text: `⚔ Duell angenommen: ${duelOffer.a} gegen ${duelOffer.b}` });
  startGame('duel', { a: duelOffer.a, b: duelOffer.b, noAuto: true });
  return true;
}
// Routes whatever the user types or says to whichever mode is active, so the
// input controls at the bottom don't need to know which one that is.
function askActive(text, options) {
  try { if (!(options && options.silent)) welleNutzer(text); } catch (e) { quietErr(e); }
  try { if (!(options && options.silent) && /markenzeichen|signature|erkennungszeichen/i.test(String(text || '')) && /(zeig|vorf[üu]hr|mach|spiel|lass)/i.test(String(text || ''))) { clearTimeout(sigShowTimer); sigShowTimer = setTimeout(() => sigShowAll(), 6000); } } catch (e) { quietErr(e); }
  // 4.24: Ja zum Duell-Angebot oder gesprochene Wahl der Siegerin - erst die Antwort darauf, dann läuft das Spiel von selbst weiter
  if (!(options && options.silent) && currentMode === 'live') {
    let go = false; try { go = duelOnUserText(text); } catch (e) { quietErr(e); }
    if (go) return askEnsemble(text, options).finally(() => { try { if (game.running && (game.type === 'duel' || game.type === 'tournament') && game.phase !== 'over') startAutoForGame(); } catch (e) { quietErr(e); } });
  }
  return askEnsemble(text, options);
}
// 3.84: „Zeigt mal eure Markenzeichen" - vorher kam nur Text. Jetzt führt die App sie nacheinander am Gerät vor
// (jede anwesende Figur mit Markenzeichen, mit ihren Worten dazu), nachdem die Antwort angefangen hat.
let sigShowRun = 0, sigShowTimer = 0;
function sigShowStop() { sigShowRun++; clearTimeout(sigShowTimer); }   // 5.41: „Stopp" beendet auch die Vorführung
async function sigShowAll() {
  const my = ++sigShowRun;
  const cs = (characters || []).filter(c => !c.isUser && !c.isNarrator && c.sigMotion && parseSigMotion(c.sigMotion));
  if (!cs.length) return;
  logEvent('msg', { role: 'system', text: '💋 Markenzeichen nacheinander: ' + cs.map(c => c.name).join(', ') });
  for (const c of cs) {
    if (my !== sigShowRun || !inSession()) return;
    const st = parseSigMotion(c.sigMotion), dur = st.reduce((a, x) => a + (x.ms || 2500), 0);
    try { await playSigMoment(c, c.figureId, { quiet: true }); } catch (e) { quietErr(e); }
    await new Promise(r => setTimeout(r, Math.min(20000, dur + 2500)));
  }
}

// ---------- Story mode ----------
// A second, separate way to use the app: instead of reacting turn by turn, a
// whole story is written up front and a motion script is laid over it before
// anything is played. That removes the thing that makes live mode feel loose -
// the device only ever learns about a sentence at the moment it is spoken.
//
// The synchronisation does not rely on estimating reading speed. The script is
// written in *relative* time (each phase carries a weight, not a timestamp),
// and is stretched onto the real length of the audio once that is known. For
// ElevenLabs that length is exact, read straight off the decoded audio.
const STORY_WORDS_PER_MINUTE = 130;   // measured pace of German TTS at normal rate
const STORY_SECTION_MINUTES = 4;      // longer than this in one call and the model rushes the ending
const STORY_SCRIPT_BATCH = 10;        // chunks per motion-script call

const story = {
  chunks: [],      // { role, text, phases: { 1: [...], 2: [...] } }
  playing: false,
  paused: false,
  index: 0,
  phaseTimers: [],
  audio: null,
  resolveCurrent: null,
  gen: 0,   // erhöht sich bei jedem Start/Sprung - ein alter Durchlauf erkennt daran, dass er überholt ist
};

// Früher wurde bei jedem Start die Vorlage eingesetzt, weil das Feld nirgends
// gesichert war. Jetzt bleibt stehen, was zuletzt darin stand; die Vorlage
// kommt nur beim allerersten Start.
els.storyIdea.value = localStorage.getItem('companion_storyIdea') ?? DEFAULT_STORY_IDEA;
els.storyIdea.oninput = () => safeSet('companion_storyIdea', els.storyIdea.value);

els.motionMode.value = 'einzel';
try { safeSet('companion_motionMode', 'einzel'); } catch (e) { quietErr(e); }
els.motionVocab.checked = motionVocabOn();
els.localSpeechOnly.checked = localSpeechOnly();
els.localSpeechOnly.onchange = () => safeSet('companion_localSpeechOnly', els.localSpeechOnly.checked ? 'true' : 'false');
// 5.45: Schalter „Kürzere Anweisung" samt Vergleich der gemessenen KI-Zeiten (Mitte der Werte, je Fassung ab 5 Antworten)
function shortPromptInfo() {
  const L = latLoad().filter(r => Number.isFinite(r.text) && Number.isFinite(r.anfrage) && r.text >= r.anfrage);
  const mid = l => { const a = l.map(r => r.text - r.anfrage).sort((x, y) => x - y); return a.length >= 5 ? `${(a[Math.floor(a.length / 2)] / 1000).toFixed(1).replace('.', ',')} s (${a.length} Antworten)` : ''; };
  const lang = mid(L.filter(r => !r.kurz)), kurz = mid(L.filter(r => r.kurz));
  return lang && kurz ? `Gemessen bis zum ersten Text: lang ${lang}, kurz ${kurz}.` : '';
}
{ const sp = document.getElementById('shortPrompt'), si = document.getElementById('shortPromptInfo');
  if (sp) { sp.checked = shortPromptOn(); sp.onchange = () => { safeSet('companion_shortPrompt', sp.checked ? '1' : '0'); logEvent('msg', { role: 'system', text: `Kürzere Anweisung: ${sp.checked ? 'an' : 'aus'}.` }); }; }
  if (si) si.textContent = shortPromptInfo(); }
els.motionVocab.onchange = () => safeSet('companion_motionVocab', els.motionVocab.checked ? 'true' : 'false');

els.storyCastMode.value = localStorage.getItem('companion_storyCastMode') || 'bestehend';

function updateStoryCastHint() {
  const neu = els.storyCastMode.value === 'neu';
  safeSet('companion_storyCastMode', els.storyCastMode.value);
  els.storyCastHint.textContent = neu
    ? 'Aus deiner Vorgabe werden zuerst Szene und Figuren entworfen, dann die Geschichte geschrieben. Die neuen Figuren landen im Archiv und ersetzen die Besetzung unten - die des Live-Gesprächs bleibt, wie sie ist.'
    : 'Es treten ausschließlich diese Figuren auf, es werden keine weiteren erfunden. Die Besetzung der Geschichte ist unabhängig von der im Live-Gespräch.';
  renderStoryCast();
}
// → läuft jetzt in js/19-start.js (nach dem Laden aller Teile)

// Der Geschichtenmodus meldete seinen Stand und seine Fehler nur in der
// Statuszeile auf dem Bildschirm - im Protokoll stand davon nichts, sodass ein
// Fehlschlag dort spurlos blieb. Jeder Stand geht jetzt mit hinein; daran ist
// auch abzulesen, bis zu welchem Teil die Erzeugung gekommen ist.
function setStoryStatus(text) {
  els.storyStatus.textContent = text;
  if (text) logEvent('msg', { role: 'system', text: 'Geschichte: ' + text });
}

// The backup hint sits far down in the settings, where a message is easy to
// miss - especially a failure. It goes into the transcript as well, which is
// also what puts it into the exported protocol.
function setBackupInfo(text, alsoNotify) {
  els.bkInfo.textContent = text;
  if (alsoNotify) addMsg('system', text);
}
function setStoryProgress(fraction) {
  els.storyProgress.style.width = Math.max(0, Math.min(1, fraction)) * 100 + '%';
}

// Three modes share two layouts: anything conversational uses the transcript
// plus the input bar, anything pre-written uses the story panel. The ensemble
// mode can be either, which is why the layout is decided from the effective
// view rather than from the mode name.
// The figures page is a place, not a mode - it replaces the view without
// touching which mode a scene is in, so leaving it puts you back where you were.
let figuresOpen = false;

// One place decides what is on screen. Before this, panels were shown and
// hidden from half a dozen spots, which is how the settings ended up sitting
// above the conversation in every mode.
function showOnly(which) {
  const parts = {
    home: els.homePanel,
    games: els.gamesPanel,
    live: els.livePanel,
    story: els.storyPanel,
    figures: els.figuresPanel,
    settings: els.settingsPanel,
    changelog: els.changelogPanel,
  };
  Object.entries(parts).forEach(([name, node]) => {
    if (node) node.style.display = (name === which ? 'block' : 'none');
  });
  const conversational = which === 'live';
  els.transcript.style.display = conversational ? 'flex' : 'none';
  els.bottomBar.style.display = conversational ? 'block' : 'none';
  els.liveStage.style.display = conversational && localStorage.getItem('companion_liveStage') !== 'false' ? 'flex' : 'none';
  setTab(which === 'story' ? 'live' : which);
  document.body.classList.toggle('in-live', conversational);
  document.body.classList.toggle('off-stage', !conversational);
  figuresOpen = which === 'figures';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ======================= SPERRE (PIN) =======================
async function pinDigest(pin, saltB64) {
  const enc = new TextEncoder();
  const salt = Uint8Array.from(atob(saltB64), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', enc.encode(String(pin)), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' }, key, 256);
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}
function pinIsSet() { return !!localStorage.getItem('companion_pinHash'); }
async function pinCheck(pin) {
  const salt = localStorage.getItem('companion_pinSalt');
  if (!salt) return false;
  return (await pinDigest(pin, salt)) === localStorage.getItem('companion_pinHash');
}
async function pinSave(pin) {
  const salt = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
  safeSet('companion_pinSalt', salt);
  safeSet('companion_pinHash', await pinDigest(pin, salt));
}
const lock = { entry: '', fails: 0, until: 0, hiddenAt: 0 };
// 5.47: Fehlversuche und Wartezeit überstehen das Neuladen (vorher begann die Zählung dann wieder bei null). Höchstens eine Stunde.
const LOCK_MAX = 3600000;
{ const a = String(localStorage.getItem('companion_pinFails') || '').split('|').map(Number); if (a[0] > 0) { lock.fails = a[0]; lock.until = Math.min(a[1] || 0, Date.now() + LOCK_MAX); } }
function lockRemember() { if (lock.fails) safeSet('companion_pinFails', lock.fails + '|' + lock.until); else localStorage.removeItem('companion_pinFails'); }
function lockNow() {
  if (!pinIsSet()) return;
  lock.entry = '';
  document.documentElement.classList.add('locked');
  renderLock();
}
function renderLock(msg) {
  const dots = document.getElementById('lockDots');
  dots.innerHTML = Array.from({ length: Math.max(4, lock.entry.length) }, (_, i) => `<span style="width:12px; height:12px; border-radius:50%; ${i < lock.entry.length ? 'background:#3b3a30;' : 'border:1.5px solid #8b8670;'}"></span>`).join('');
  if (msg) document.getElementById('lockMsg').textContent = msg;
}
async function lockTry() {
  if (Date.now() < lock.until) { renderLock(`Bitte ${Math.ceil((lock.until - Date.now()) / 1000)} s warten`); lock.entry = ''; return; }
  if (await pinCheck(lock.entry)) {
    lock.entry = ''; lock.fails = 0; lock.until = 0; lockRemember();
    document.documentElement.classList.remove('locked');
    renderLock('Gesperrt – Code eingeben');
    return;
  }
  lock.fails++;
  lock.entry = '';
  if (lock.fails >= 5) { lock.until = Date.now() + Math.min(LOCK_MAX, 30000 * Math.pow(2, lock.fails - 5)); renderLock('Zu viele Versuche - kurz warten'); }
  else renderLock('Falscher Code');
  lockRemember();
  const pad = document.getElementById('lockPad');
  pad.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-10px)' }, { transform: 'translateX(10px)' }, { transform: 'translateX(0)' }], { duration: 240 });
}
function buildLockPad() {
  const pad = document.getElementById('lockPad');
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];
  pad.innerHTML = '';
  keys.forEach(k => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = k;
    b.setAttribute('aria-label', k === '⌫' ? 'Löschen' : k || 'leer');
    b.style.cssText = `width:70px; height:56px; border-radius:10px; font-size:24px; font-family:inherit; color:#3b3a30; ${k ? 'background:#fffbe0; border:1px solid #d9cd86; box-shadow:0 1px 0 #d9cd86;' : 'visibility:hidden;'}`;
    b.onclick = () => {
      if (k === '⌫') lock.entry = lock.entry.slice(0, -1);
      else if (lock.entry.length < 8) lock.entry += k;
      renderLock();
      // Ab 4 Ziffern prüfen - so funktionieren PINs von 4 bis 8 Stellen
      if (k !== '⌫' && lock.entry.length >= 4) {
        const len = parseInt(localStorage.getItem('companion_pinLen') || '0', 10);
        if (!len || lock.entry.length === len) lockTry();
      }
    };
    pad.appendChild(b);
  });
  document.getElementById('lockForgot').onclick = async () => {
    if (!confirm('Ohne Code geht es nur, wenn ALLE Daten dieser App auf diesem Gerät gelöscht werden - Figuren, Geschichten, Töne, Bilder, Einstellungen. Eine Sicherungsdatei kannst du danach wieder laden. Wirklich alles löschen?')) return;
    if (!confirm('Letzte Rückfrage: unwiderruflich alles löschen?')) return;
    try { localStorage.clear(); } catch (e) { quietErr(e); }
    try { indexedDB.deleteDatabase(DB_NAME); } catch (e) { quietErr(e); }
    location.reload();
  };
  renderLock();
}
buildLockPad();
function pinAutoSec() { return parseInt(localStorage.getItem('companion_pinAuto') ?? '60', 10); }
document.addEventListener('visibilitychange', () => {
  if (!pinIsSet()) return;
  const sec = pinAutoSec();
  if (sec < 0) return;
  if (document.visibilityState === 'hidden') { lock.hiddenAt = Date.now(); if (sec === 0) lockNow(); }
  else if (lock.hiddenAt && Date.now() - lock.hiddenAt >= sec * 1000) lockNow();
});
function renderPinSettings() {
  els.pinStatus.textContent = pinIsSet() ? 'PIN ist gesetzt - die App fragt beim Öffnen danach.' : 'Keine PIN gesetzt - jeder, der dein Gerät in die Hand bekommt, sieht die App.';
  els.pinOld.parentElement && (els.pinOld.style.display = pinIsSet() ? '' : 'none');
  document.querySelector('label[for="pinOld"]').style.display = pinIsSet() ? '' : 'none';
  els.pinDelBtn.style.display = pinIsSet() ? '' : 'none';
  els.pinAuto.value = String(pinAutoSec());
}

// ======================= KLANGBIBLIOTHEK =======================
// Alles, was die App an Klang erzeugt und aufbewahrt, an einem Ort - auch das,
// was es noch nicht gibt (zum gezielten Erzeugen). Abspielen, neu erzeugen,
// löschen, sortieren, suchen.
const lib = { tab: 'music', audio: null, playingKey: null, data: null };
async function libLoad() {
  const keys = await dbKeys(STORE_AUDIO).catch(() => []);
  const vals = await dbAll(STORE_AUDIO).catch(() => []);
  const size = {};
  keys.forEach((k, i) => { const v = vals[i]; size[k] = v ? (v.size || (v.blob && v.blob.size) || 0) : 0; });
  return { keys: new Set(keys), size, meta: audioMeta() };
}
function libEntries(D) {
  const out = [];
  if (lib.tab === 'music') {
    Object.entries(MUSIC_STYLES).forEach(([st, def]) => Object.keys(MUSIC_MOODS).forEach(mood => {
      const key = st === 'lounge' ? 'music_v1_' + mood : 'music_v1_' + st + '_' + mood;
      out.push({ key, name: `${def.label} · ${MUSIC_MOODS[mood].label}`, group: def.label, kind: 'music', st, mood });
    }));
  } else if (lib.tab === 'amb') {
    Object.entries(AMBIENCES).forEach(([k, a]) => out.push({ key: 'amb_v1_' + k, name: a.label, group: 'Kulisse', kind: 'amb', id: k }));
  } else if (lib.tab === 'sfx') {
    SFX_EVENTS.concat([BELL_SFX]).forEach(ev => out.push({ key: 'sfx_v1_' + ev.key, name: ev.label, group: 'Geräusch', kind: 'sfx', ev }));
  } else if (lib.tab === 'voices') {
    const tts = [...D.keys].filter(k => !/^(music_|amb_|sfx_|filler_|intro_)/.test(k));
    const fill = [...D.keys].filter(k => k.startsWith('filler_'));
    const intro = [...D.keys].filter(k => k.startsWith('intro_'));
    const sum = arr => arr.reduce((a, k) => a + (D.size[k] || 0), 0);
    out.push({ key: '__tts', name: `Gesprochene Antworten und Geschichten (${tts.length})`, group: 'Vertonungen', kind: 'bulk', keys: tts, bytes: sum(tts) });
    out.push({ key: '__fill', name: `Laute aller Figuren (${fill.length})`, group: 'Laute', kind: 'bulk', keys: fill, bytes: sum(fill) });
    out.push({ key: '__intro', name: `Stimmproben der Figuren (${intro.length})`, group: 'Stimmproben', kind: 'bulk', keys: intro, bytes: sum(intro) });
  }
  out.forEach(e => { if (e.kind !== 'bulk') { e.has = D.keys.has(e.key); e.bytes = D.size[e.key] || 0; e.t = D.meta[e.key] || 0; } });
  return out;
}
function fmtBytes(b) { return b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }
function libStop() { if (lib.audio) { try { lib.audio.pause(); } catch (e) { quietErr(e); } lib.audio = null; } lib.playingKey = null; }
async function libPlay(e, btn) {
  if (lib.playingKey === e.key) { libStop(); renderLib(); return; }
  libStop();
  const v = await dbGet(STORE_AUDIO, e.key).catch(() => null);
  const blob = v && (v.blob || v);
  if (!blob || !blob.size) return;
  lib.audio = new Audio(URL.createObjectURL(blob));
  lib.audio.loop = e.kind === 'amb';
  lib.audio.volume = 0.8;
  lib.playingKey = e.key;
  lib.audio.onended = () => { lib.playingKey = null; renderLib(); };
  lib.audio.play().catch(quietErr);
  renderLib();
}
async function libGenerate(e, btn) {
  btn.disabled = true; btn.textContent = '…';
  libStop();
  try {
    if (e.kind === 'music') await musicBlob(e.mood, true, e.st);
    else if (e.kind === 'amb') await ambienceBlob(e.id, true);
    else if (e.kind === 'sfx') { try { await dbDelete(STORE_AUDIO, e.key); } catch (x) { quietErr(x); } sfxUrls.delete(e.ev.key); await sfxUrl(e.ev); }
  } catch (x) { alert('Erzeugen fehlgeschlagen: ' + (x.message || x)); }
  await libRefresh();
}
async function libDelete(e) {
  libStop();
  const keys = e.kind === 'bulk' ? e.keys : [e.key];
  if (!keys.length) return;
  if (!confirm(e.kind === 'bulk' ? `${keys.length} Dateien (${fmtBytes(e.bytes)}) löschen? Sie werden bei Bedarf neu erzeugt - das kostet ElevenLabs-Guthaben.` : `„${e.name}" löschen?`)) return;
  for (const k of keys) { try { await dbDelete(STORE_AUDIO, k); } catch (x) { quietErr(x); } }
  if (e.kind === 'sfx') sfxUrls.delete(e.ev.key);
  if (e.key === '__fill') fillerUrls.clear();
  await libRefresh();
}
async function libRefresh() { lib.data = await libLoad(); renderLib(); }
function renderLib() {
  const D = lib.data; if (!D) return;
  const tabs = [['music', 'Musik'], ['amb', 'Kulissen'], ['sfx', 'Geräusche'], ['voices', 'Stimmen & Laute']];
  els.libTabs.innerHTML = '';
  tabs.forEach(([k, l]) => { const b = document.createElement('button'); b.type = 'button'; b.className = k === lib.tab ? 'btn-primary' : 'btn-secondary'; b.style.cssText = 'width:auto; height:36px; padding:0 14px; font-size:13.5px;'; b.textContent = l; b.onclick = () => { lib.tab = k; libStop(); renderLib(); }; els.libTabs.appendChild(b); });
  const total = [...D.keys].reduce((a, k) => a + (D.size[k] || 0), 0);
  els.libSummary.textContent = `${D.keys.size} Tondateien · ${fmtBytes(total)} auf diesem Gerät.`;
  let list = libEntries(D);
  const q = els.libSearch.value.trim().toLowerCase();
  if (q) list = list.filter(e => e.name.toLowerCase().includes(q) || String(e.group).toLowerCase().includes(q));
  const sort = els.libSort.value;
  list.sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name, 'de')
    : sort === 'date' ? (b.t || 0) - (a.t || 0)
    : sort === 'size' ? (b.bytes || 0) - (a.bytes || 0)
    : (Number(!!b.has) - Number(!!a.has)) || a.name.localeCompare(b.name, 'de'));
  els.libList.innerHTML = '';
  if (lib.tab === 'voices') els.libList.insertAdjacentHTML('beforeend', '<p class="hint" style="margin-top:0;">Die Laute einzelner Figuren hörst und erneuerst du in ihrer Figurenkarte. Hier räumst du gesammelt auf.</p>');
  list.forEach(e => {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex; align-items:center; gap:10px; padding:10px 12px; margin-bottom:8px; background:var(--bg-panel); border:1px solid ' + (lib.playingKey === e.key ? 'var(--accent)' : 'var(--line)') + '; border-radius:16px;';
    const info = document.createElement('div');
    info.style.cssText = 'flex:1; min-width:0;';
    const when = e.t ? new Date(e.t).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '';
    info.innerHTML = `<div style="font-size:15px;">${esc(e.name)}</div><div style="font-size:12px; color:var(--text-dim);">${e.kind === 'bulk' ? fmtBytes(e.bytes) : e.has ? fmtBytes(e.bytes) + (when ? ' · ' + when : '') : 'noch nicht erzeugt'}</div>`;
    const mk = (txt, label, fn, primary) => { const b = document.createElement('button'); b.type = 'button'; b.className = primary ? 'btn-primary' : 'btn-secondary'; b.textContent = txt; b.setAttribute('aria-label', label); b.title = label; b.style.cssText = 'width:44px; height:44px; padding:0; flex:0 0 44px;'; b.onclick = () => fn(b); return b; };
    if (e.kind === 'bulk') {
      row.append(info);
      if (e.keys.length) row.append(mk('🗑', 'Alle löschen', () => libDelete(e)));
    } else if (e.has) {
      row.append(mk(lib.playingKey === e.key ? '■' : '▶', lib.playingKey === e.key ? 'Stopp' : 'Abspielen', b => libPlay(e, b), lib.playingKey === e.key), info, mk('↻', 'Neu erzeugen', b => libGenerate(e, b)), mk('🗑', 'Löschen', () => libDelete(e)));
    } else {
      row.style.opacity = '0.75';
      row.append(info, mk('＋', 'Erzeugen', b => libGenerate(e, b), true));
    }
    els.libList.appendChild(row);
  });
}
async function openSoundLib() {
  els.soundLib.style.display = 'block';
  els.libList.innerHTML = '<p class="hint">Lade …</p>';
  await libRefresh();
}

// Laute einer Figur (in ihrer Karte) - gehören zur Stimme der Figur
function renderFigureSounds(host, version) {
  host.innerHTML = '';
  const head = document.createElement('div');
  head.style.cssText = 'display:flex; justify-content:space-between; align-items:baseline; margin:18px 0 8px;';
  head.innerHTML = '<span style="font-size:11px; letter-spacing:0.12em; text-transform:uppercase; color:var(--gold);">Laute</span><span style="font-size:12px; color:var(--text-dim);">gehören zu ihrer Stimme</span>';
  host.appendChild(head);
  if (!version.elevenVoice) { host.insertAdjacentHTML('beforeend', '<p class="hint" style="margin:0;">Keine ElevenLabs-Stimme gewählt - Laute gibt es nur mit eigener Stimme.</p>'); return; }
  const fv = { voiceId: version.elevenVoice, modelId: elevenModelFor(version.emotional !== false) };
  Object.keys(FILLER_SETS).forEach(set => {
    const d = document.createElement('details');
    d.style.cssText = 'border:1px solid var(--line); border-radius:14px; padding:8px 12px; margin-bottom:6px; background:var(--bg);';
    const sum = document.createElement('summary');
    sum.style.cssText = 'cursor:pointer; font-size:14px;';
    sum.textContent = FILLER_LABELS[set] + ' (' + FILLER_SETS[set].length + ')';
    d.appendChild(sum);
    d.addEventListener('toggle', () => {
      if (!d.open || d.dataset.built) return;
      d.dataset.built = '1';
      FILLER_SETS[set].forEach(t => {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex; align-items:center; gap:6px; margin:6px 0;';
        const label = document.createElement('span');
        label.style.cssText = 'font-size:13px; flex:1;';
        label.textContent = fillerSpoken(t, fv.modelId);
        const play = document.createElement('button'); play.type = 'button'; play.className = 'btn-secondary'; play.textContent = '▶'; play.setAttribute('aria-label', 'Abspielen'); play.style.cssText = 'width:40px; height:40px; padding:0; flex:0 0 40px;';
        const redo = document.createElement('button'); redo.type = 'button'; redo.className = 'btn-secondary'; redo.textContent = '↻'; redo.setAttribute('aria-label', 'Neu erzeugen'); redo.style.cssText = 'width:40px; height:40px; padding:0; flex:0 0 40px;';
        play.onclick = async () => { play.disabled = true; try { const url = await fillerUrl(fv.voiceId, fv.modelId, t, true); if (url) playFillerPreview(url); else label.textContent += '  (Fehler)'; } finally { play.disabled = false; } };
        redo.onclick = async () => {
          redo.disabled = true;
          try {
            const k = fillerCacheKey(fv.voiceId, fv.modelId, t);
            const old = fillerUrls.get(k); if (old) { URL.revokeObjectURL(old); fillerUrls.delete(k); }
            try { await dbDelete(STORE_AUDIO, k); } catch (e) { quietErr(e); }
            const url = await fillerUrl(fv.voiceId, fv.modelId, t, true);
            if (url) playFillerPreview(url); else label.textContent += '  (Fehler)';
          } finally { redo.disabled = false; }
        };
        row.append(play, redo, label);
        d.appendChild(row);
      });
    });
    host.appendChild(d);
  });
}

// ======================= ÜBERRASCH MICH =======================
// Würfelt aus deinen vorhandenen Figuren eine Besetzung mit einer bewusst
// gewählten Dynamik (nie zweimal hintereinander dieselbe) und lässt dazu eine
// überraschende Szene schreiben - vom Elbenwald bis zum SM-Keller.
const SURPRISE_DYNAMICS = [
  { id: 'contrast', label: 'Gegensätze ziehen sich an', n: 2, hint: 'Die eine streng und fordernd, die andere sanft und zärtlich - sie ziehen in verschiedene Richtungen, und er ist dazwischen.' },
  { id: 'rivals', label: 'Rivalinnen', n: 2, hint: 'Zwei starke Frauen, die sich nichts schenken und um ihn konkurrieren.' },
  { id: 'allies', label: 'Verschworene Freundinnen', n: 2, hint: 'Zwei, die sich blind verstehen und gemeinsam einen Plan mit ihm haben.' },
  { id: 'mentor', label: 'Die Erfahrene und die Neue', n: 2, hint: 'Eine führt, die andere ist zum ersten Mal dabei und lernt - mit ihm als Übungsobjekt.' },
  { id: 'solo', label: 'Nur sie und du', n: 1, hint: 'Ganz allein mit einer Figur - intim, ungeteilt, intensiv.' },
  { id: 'trio', label: 'Zu dritt mit Spannung', n: 3, hint: 'Drei sehr verschiedene Frauen, und jede will etwas anderes von ihm.' },
  { id: 'stranger', label: 'Der unerwartete Gast', n: 2, hint: 'Eine vertraute Figur - und plötzlich taucht eine zweite auf, mit der keiner gerechnet hat.' },
  { id: 'reversal', label: 'Rollentausch', n: 2, hint: 'Die sonst Dominante muss heute gehorchen, die sonst Sanfte hat das Sagen.' },
];
const SURPRISE_SETTINGS = ['ein verwunschener Elbenwald im Mondlicht', 'ein SM-Keller mit Andreaskreuz und Kerzenlicht', 'eine Sauna in einem eingeschneiten Berghotel', 'ein Nachtzug-Schlafabteil quer durch Europa',
  'eine Luxusyacht vor der Côte d\'Azur', 'eine Bibliothek nach Schließung', 'eine Raumstation mit Blick auf die Erde', 'ein Fotostudio nach dem Shooting', 'ein Weinkeller in der Toskana',
  'eine Dachterrasse im Sommerregen', 'eine Theatergarderobe nach der Premiere', 'ein Onsen in Japan unter Sternen', 'ein Büro im 40. Stock nach Feierabend', 'eine Strandhütte während eines Gewitters',
  'ein Latex-Club in Berlin', 'ein Harem in einem orientalischen Palast', 'eine Massagepraxis kurz vor Ladenschluss', 'eine Burg mit Kamin und Fellen', 'ein Unterwasser-Hotelzimmer',
  'eine Hütte am Polarkreis mit Nordlichtern', 'ein Zirkuszelt nach der letzten Vorstellung', 'ein Tanzstudio mit Spiegelwand', 'eine Gefängniszelle in einem Rollenspiel', 'ein Swingerclub mit Themenabend',
  'ein Tempel einer vergessenen Göttin', 'ein Rennwagen-Fahrerlager in der Nacht', 'ein Zug-Speisewagen im Orient-Express', 'ein Gewächshaus voller exotischer Pflanzen', 'ein Kostümball in Venedig', 'eine Schmiede in einer Fantasywelt'];
function surpriseHistory() { try { return JSON.parse(localStorage.getItem('companion_surpriseHist') || '{"d":[],"s":[]}'); } catch (e) { return { d: [], s: [] }; } }
function surprisePool() {
  return figureArchive.map(f => ({ f, v: latestVersion(f) }))
    .filter(x => x.v && !x.v.isUser && !x.v.isNarrator && !ageIssue(x.v))
    .map(x => ({ ...x, st: figureStats(x.f) }));
}
function pickCast(dyn, pool) {
  const shuf = a => a.slice().sort(() => Math.random() - 0.5);
  const byDom = shuf(pool).sort((a, b) => b.st.dom - a.st.dom);
  const bySoft = shuf(pool).sort((a, b) => b.st.soft - a.st.soft);
  const top = (list, k) => list.slice(0, Math.max(1, Math.min(k, list.length)));
  const any = () => shuf(pool)[0];
  const pickOne = list => shuf(top(list, 3))[0];
  let picked = [];
  if (dyn.id === 'contrast') { const a = pickOne(byDom); const b = pickOne(bySoft.filter(x => x !== a)); picked = [a, b]; }
  else if (dyn.id === 'rivals') { const a = pickOne(byDom); const b = pickOne(byDom.filter(x => x !== a)); picked = [a, b]; }
  else if (dyn.id === 'allies') { const a = any(); const sim = pool.filter(x => x !== a).sort((x, y) => (Math.abs(x.st.dom - a.st.dom) + Math.abs(x.st.soft - a.st.soft)) - (Math.abs(y.st.dom - a.st.dom) + Math.abs(y.st.soft - a.st.soft))); picked = [a, pickOne(sim)]; }
  else if (dyn.id === 'mentor' || dyn.id === 'reversal') { const a = pickOne(byDom); const b = pickOne(byDom.slice().reverse().filter(x => x !== a)); picked = [a, b]; }
  else if (dyn.id === 'solo') { const withPref = pool.filter(x => x.st.pref != null).sort((a, b) => b.st.pref - a.st.pref); picked = [Math.random() < 0.5 && withPref.length ? pickOne(withPref) : any()]; }
  else if (dyn.id === 'trio') { const a = pickOne(byDom); const b = pickOne(bySoft.filter(x => x !== a)); const c = shuf(pool.filter(x => x !== a && x !== b))[0]; picked = [a, b, c]; }
  else { picked = shuf(pool).slice(0, dyn.n); }
  return [...new Set(picked.filter(Boolean))];
}
let surpriseDraft = null;
let rollToken = 0;
async function rollSurprise() {
  rollToken++;
  const pool = surprisePool();
  if (!pool.length) { alert('Dafür braucht es mindestens eine Figur im Archiv.'); return; }
  const hist = surpriseHistory();
  const dyns = SURPRISE_DYNAMICS.filter(d => d.n <= pool.length && !hist.d.slice(-2).includes(d.id));
  const dyn = (dyns.length ? dyns : SURPRISE_DYNAMICS.filter(d => d.n <= pool.length))[Math.floor(Math.random() * (dyns.length || 1))] || SURPRISE_DYNAMICS[4];
  const settings = SURPRISE_SETTINGS.filter(x => !hist.s.slice(-6).includes(x));
  const setting = settings[Math.floor(Math.random() * settings.length)];
  const cast = pickCast(dyn, pool);
  const narrs = narratorFigures();
  const narrator = narrs.length && Math.random() < 0.6 ? narrs[Math.floor(Math.random() * narrs.length)] : null;
  // Erst mischen: verdeckte Karten tanzen, während die Szene entsteht
  els.spDynamic.textContent = 'Die Karten werden gemischt …';
  els.spTitle.innerHTML = '<span class="sp-dice">🎲</span>';
  els.spScene.textContent = '';
  els.spNarr.textContent = '';
  els.spGo.disabled = true;
  els.spAgain.disabled = true;
  els.spCast.innerHTML = cast.map(() => '<div class="sp-back"></div>').join('');
  if (els.surpriseSheet.style.display !== 'flex') { els.surpriseSheet.style.display = 'flex'; }
  const minShuffle = new Promise(r => setTimeout(r, 1100));
  hist.d.push(dyn.id); hist.s.push(setting); hist.d = hist.d.slice(-8); hist.s = hist.s.slice(-12);
  safeSet('companion_surpriseHist', JSON.stringify(hist));
  const sys = `Du schreibst die Ausgangsszene für ein erotisches Live-Rollenspiel zwischen Erwachsenen (alle über 21). Ich bin Til.
Ort bzw. Rahmen (frei und überraschend ausgestalten): ${setting}.
Dynamik zwischen den Figuren: ${dyn.label} - ${dyn.hint}
Es spielen mit:
${cast.map(x => '- ' + describeCharacter(characterFromVersion(x.f))).join('\n')}

Schreibe:
1. einen kurzen, verführerischen Titel (2 bis 5 Wörter)
2. eine Szenenbeschreibung in drei bis vier Sätzen, wie man sie ins Feld „Szene" schreibt: Ort mit Atmosphäre (Licht, Geräusche, Geruch), wie die Figuren dort sind und zueinander stehen, und ein Funke, der die Spannung sofort auslöst. In der Gegenwart, Til mit „du" ansprechen. Überraschend, nicht das Naheliegende.
Antworte NUR als JSON: {"title": "...", "scene": "..."}`;
  try {
    const provider = localStorage.getItem('companion_llmProvider') || 'venice';
    const raw = await callProvider(provider, sys, [{ role: 'user', content: 'Gib das JSON zurück.' }], 1.0, taskBudget('draft', 600), { task: 'draft' });
    const m = String(raw).match(/\{[\s\S]*\}/);
    const j = m ? JSON.parse(m[0]) : { title: '', scene: String(raw).trim() };
    surpriseDraft = { dyn, setting, cast, narrator, title: String(j.title || '').trim(), scene: String(j.scene || '').trim() };
    await minShuffle;
    // Aufdecken: Dynamik, dann eine Karte nach der anderen, dann der Titel,
    // dann die Szene Buchstabe für Buchstabe
    els.spDynamic.textContent = dyn.label;
    els.spDynamic.classList.remove('sp-fade'); void els.spDynamic.offsetWidth; els.spDynamic.classList.add('sp-fade');
    els.spCast.innerHTML = cast.map((x, i) => `<div class="home-ava sp-flip" style="animation-delay:${180 + i * 260}ms"><div class="ava-ring"><div class="ava-in">${avaHtml(x.v.name, x.v.image)}</div></div><span>${esc(x.v.name.split(' ')[0])}</span></div>`).join('');
    const titleAt = 300 + cast.length * 260;
    setTimeout(() => { els.spTitle.textContent = surpriseDraft.title || 'Deine Szene'; els.spTitle.classList.remove('sp-fade'); void els.spTitle.offsetWidth; els.spTitle.classList.add('sp-fade'); }, titleAt);
    setTimeout(() => {
      const text = surpriseDraft.scene;
      let i = 0;
      const step = Math.max(1, Math.round(text.length / 90));
      const tick = () => {
        if (surpriseDraft === null || els.spScene.dataset.for !== String(rollToken)) return;
        i = Math.min(text.length, i + step);
        els.spScene.textContent = text.slice(0, i);
        if (i < text.length) setTimeout(tick, 16);
        else {
          els.spNarr.textContent = narrator ? 'Erzähler: ' + latestVersion(narrator).name : 'Ohne Erzähler';
          els.spNarr.classList.add('sp-fade');
          els.spGo.disabled = !surpriseDraft.scene;
          els.spAgain.disabled = false;
        }
      };
      els.spScene.dataset.for = String(rollToken);
      tick();
    }, titleAt + 350);
  } catch (e) {
    await minShuffle;
    els.spTitle.textContent = 'Das hat nicht geklappt';
    els.spScene.textContent = e.message || String(e);
    els.spAgain.disabled = false;
  }
}
function startSurprise() {
  const d = surpriseDraft; if (!d) return;
  switchMode('live');
  const meFig = archiveMeFigure();
  const me = characters.find(c => c.isUser) || (meFig ? characterFromVersion(meFig) : null);
  characters = [me, ...d.cast.map(x => characterFromVersion(x.f))].filter(Boolean);
  saveCharacters();
  safeSet('companion_narratorFigure', d.narrator ? d.narrator.id : '');
  safeSet('companion_narratorEnabled', d.narrator ? 'true' : 'false');
  safeSet('companion_sceneDesc', d.scene);
  if (musicStyleSetting() !== 'auto') { /* Musik bleibt, wie gewählt */ }
  renderLivePanel();
  els.surpriseSheet.style.display = 'none';
  els.gameSelect.value = ''; safeSet('companion_game', ''); updateGameOptions();
  addMsg('system', `🎲 ${d.title || 'Überraschung'} - ${d.dyn.label}.`);
  els.liveStartBtn.click();
}

// ======================= FIGUR AUS ZEICHNUNG =======================
// Eine Zeichnung (oder ein beliebiges Bild) wird vom Modell genau beschrieben
// und als echte, erwachsene Figur im Import-Format angelegt.
async function readImageFile(file, max) {
  const dataUrl = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(file); });
  return await downscaleDataUrl(dataUrl, max || 1024);
}
// Zwei Schritte statt einem: Erst beschreibt das Bildverstehen nüchtern nur,
// was zu sehen ist (niedrige Temperatur, nichts erfinden). Dann wird daraus die
// Figur gebaut - das Gesehene ist dabei bindend. Vorher hat ein einziger,
// "kreativer" Aufruf Haarfarbe, Tattoos und Schmuck einfach erfunden.
// Bildverstehende Modelle in sinnvoller Reihenfolge: das eingestellte zuerst,
// dann bewährte, dann alle übrigen, die laut Venice Bilder sehen.
// Reihenfolge nach Venice-Modellliste (Okt. 2026): zuerst die unzensierten
// mit Bildverständnis - die beschreiben auch Aktbilder -, dann offene
// Bildmodelle, ganz unten die großen geschlossenen (Claude, GPT, Gemini, Grok),
// die Nacktheit meist ablehnen.
// Datenschutz: Bilder (Porträts, eigene Fotos) gehen nur an Modelle, die Venice
// als „private" führt (keine Speicherung). „anonymized" (Claude, GPT, Gemini,
// Grok …) läuft bei Fremdanbietern, die Anfragen womöglich speichern.
// ======================= AUSSEHEN AUS DEM PROFILBILD =======================
// Das Profilbild ist die Wahrheit: Das Bildverstehen schreibt daraus das
// Aussehen (deutsch, im festen Schema) und die feste englische
// Bildbeschreibung - nur, was zu sehen ist. Kleidung bleibt, wenn sie auf dem
// Bild nackt ist. Das Bild wird Stamm-Bild: Porträts, Portfolio und
// Szenenbilder entstehen danach als Abwandlung genau dieses Bildes.
async function deriveLookFromImage(img, oldAppearance, gender) {
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  const male = /^m(ae|ä)nnlich/i.test(String(gender || ''));
  const sys = (`Du siehst das Profilbild einer erwachsenen Figur aus einem Rollenspiel (KI-Bild oder eigenes Foto).${gender && gender !== 'offen' ? ' Geschlecht: ' + (male ? 'Mann' : 'Frau') + '.' : ''} Beschreibe ihr Aussehen NUR nach dem, was auf dem Bild zu sehen ist - so genau, dass ein Bildmodell dieselbe Person wieder malt. Nichts erfinden: keine Tattoos, Piercings, Narben oder Schmuck, die nicht zu sehen sind. Haarfarbe und Augenfarbe exakt im sichtbaren Farbton. Fantasie-Merkmale (spitze Ohren, Hautfarbe, Hörner) unbedingt nennen. Das Alter ist das scheinbare (mindestens 25).
Ist sie nackt, schreibe bei Kleidung: nackt. Ist die Größe nicht abzuschätzen, lass die cm weg.
Antworte GENAU in diesem Format:
=== AUSSEHEN ===
Art: ...
Alter: wirkt wie ...
Haare: (Farbton, Länge, Struktur, Frisur, Scheitel)
Gesicht: (Form, Wangenknochen, Kinn, Nase, Lippen, Brauen, Make-up)
Augen: (Form, Farbe, Pupillen, Wimpern)
Haut: (Ton, Besonderheiten mit Stelle oder "makellos")
Statur: (Größe in cm, Körperbau)
Körper: ${male ? '(Brustkorb, Schultern, Arme, Bauch, Behaarung, Beine)' : '(Brust: Größe und Form, Taille, Hüfte, Po, Beine)'}
Kleidung: ...
Auffällig: ...
=== BILD ===
(englisch, 60 bis 90 Wörter, kommagetrennt, nur feste sichtbare Merkmale in dieser Reihenfolge: Art und Herkunftstyp mit scheinbarem Alter wie ${male ? '"adult 34-year-old Central European man"' : '"adult 25-year-old Nordic elf woman with long pointed elf ears"'}, Gesichtsform, Wangenknochen, Kinn${male ? ', Bart' : ''}, Augen mit Farbe, Brauen, Nase, Lippen, Haare mit exaktem Farbton, Länge, Frisur, Haut, Statur, ${male ? 'Brustkorb, Schultern, Körperbehaarung' : 'Brust, Taille, Hüfte'}; KEINE Kleidung, Pose, Ort)
=== ENDE ===`).replace(/Ist sie nackt/g, male ? 'Ist er nackt' : 'Ist sie nackt');
  // Nacheinander mehrere bildverstehende Modelle versuchen - manche lehnen ein
  // Aktbild ab oder halten das Format nicht ein.
  const tried = [];
  const runModels = async (image, sysText, note) => {
    for (const model of visionCandidates().slice(0, 5)) {
      let raw = '';
      const mm = (typeof veniceModelCache !== 'undefined' ? veniceModelCache : []).find(x => x.id === model);
      const thinks = !!(mm && ((mm.model_spec || {}).capabilities || {}).supportsReasoning);
      try { raw = String(await callProvider(provider, sysText, [{ role: 'user', content: 'Hier ist das Bild.', image }], 0.1, taskBudget('vision', 1400) + (thinks ? REASONING_HEADROOM : 0), { task: 'vision', model }) || ''); }
      catch (e) { tried.push(note + model + ': ' + String(e.message || e).slice(0, 80)); continue; }
      const clean = raw.replace(/\*\*/g, '').replace(/^#+\s*/gm, '').replace(/^\s*[-•]\s*/gm, '');
      let a1 = (clean.match(/===\s*AUSSEHEN\s*===\s*([\s\S]*?)(?:===\s*BILD\s*===|$)/i) || [])[1];
      if (!a1 && /^\s*Haare\s*:/mi.test(clean)) a1 = clean.split(/===\s*BILD\s*===/i)[0];
      const t1 = (clean.match(/===\s*BILD\s*===\s*([\s\S]*?)(?:===\s*ENDE\s*===|$)/i) || [])[1] || '';
      if (a1 && /^\s*Haare\s*:\s*\S/mi.test(a1) && !/Haare:\s*\.\.\.|\(Farbton/.test(a1)) return { ap: a1, tag: t1, used: model };
      tried.push(note + model + ': ' + (raw.trim() ? '„' + raw.trim().replace(/\s+/g, ' ').slice(0, 90) + '…"' : 'leere Antwort'));
    }
    return null;
  };
  let res = await runModels(img, sys, '');
  let faceOnly = false;
  // Klappt es mit dem ganzen Bild nicht (meist: Aktbild abgelehnt), geht nur
  // der Kopf-Ausschnitt hin. Körper und Kleidung kommen dann aus der alten
  // Beschreibung.
  if (!res) {
    try {
      const face = await cropTop(img, 0.42);
      const sysFace = sys.split('=== AUSSEHEN ===')[0].replace(/Ist sie nackt[^\n]*\n?/, '')
        + `Das Bild ist ein Ausschnitt mit Kopf und Schultern. Beschreibe NUR Art, Alter, Haare, Gesicht, Augen und Haut.
Antworte GENAU in diesem Format:
=== AUSSEHEN ===
Art: ...
Alter: wirkt wie ...
Haare: (Farbton, Länge, Struktur, Frisur, Scheitel)
Gesicht: (Form, Wangenknochen, Kinn, Nase, Lippen, Brauen, Make-up)
Augen: (Form, Farbe, Pupillen, Wimpern)
Haut: (Ton, Besonderheiten mit Stelle oder "makellos")
=== ENDE ===`;
      res = await runModels(face, sysFace, 'nur Gesicht · ');
      if (res) { faceOnly = true; res.tag = ''; }
    } catch (e) { tried.push('Ausschnitt: ' + e.message); }
  }
  if (!res) throw new Error('Kein Modell konnte das Bild beschreiben, auch nicht nur das Gesicht. Versucht: ' + tried.join(' | '));
  let { ap, tag, used } = res;
  logEvent('msg', { role: 'system', text: 'Profilbild beschrieben von ' + used + (faceOnly ? ' (nur Gesicht - Körper aus der alten Beschreibung)' : '') + (tried.length ? ' (vorher gescheitert: ' + tried.join(' | ') + ')' : '') });
  deriveLookFromImage.lastModel = used + (faceOnly ? ', nur Gesicht' : '');
  ap = ap.split('\n').filter(l => /^\s*(Art|Alter|Haare|Gesicht|Augen|Haut|Statur|Körper|Kleidung|Auffällig)\s*:/i.test(l)).join('\n');
  tag = String(tag || '').trim().replace(/^["'`(]+|["'`)]+$/g, '').replace(/\s+/g, ' ').slice(0, 760);
  if (tag && !/\badult/i.test(tag)) tag = 'adult ' + tag;
  let lines = ap.trim().split('\n').map(l => l.trim()).filter(Boolean);
  // Was das Bild nicht zeigt, kommt aus der alten Beschreibung: Kleidung bei
  // Nacktheit, Körpergröße in cm. Sonst nichts davon - das alte Aussehen sieht
  // das Bildverstehen gar nicht erst, damit es nicht abschreibt.
  const old = String(oldAppearance || '');
  const oldLine = k => ((old.match(new RegExp('^' + k + ':\\s*(.+)$', 'mi')) || [])[1] || '').trim();
  const oldCloth = oldLine('Kleidung');
  lines = lines.map(l => {
    if (/^Kleidung:\s*(nackt|keine|nicht sichtbar)/i.test(l) && oldCloth) return 'Kleidung: ' + oldCloth;
    if (/^Statur:/i.test(l) && !/\d{3}\s*cm/.test(l)) { const cm = (old.match(/(\d{3})\s*cm/) || [])[1]; if (cm) return l.replace(/^Statur:\s*/i, 'Statur: ' + cm + ' cm, '); }
    return l;
  });
  if (faceOnly) {
    // Körperzeilen aus der alten Beschreibung übernehmen
    ['Statur', 'Körper', 'Kleidung', 'Auffällig'].forEach(k => { const v = oldLine(k); if (v && !lines.some(l => new RegExp('^' + k + ':', 'i').test(l))) lines.push(k + ': ' + v); });
  }
  const appearance = lines.join('\n').slice(0, APPEARANCE_MAX);
  return { appearance, lookTag: tag, faceOnly };
}
// Oberer Bildteil (Kopf und Schultern) als eigenes Bild
async function cropTop(dataUrl, frac) {
  const im = await new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error('Bild nicht lesbar')); i.src = dataUrl; });
  const w = im.naturalWidth, h = im.naturalHeight;
  // quer: mittleres Stück; hoch/quadratisch: oberer Teil über die ganze Breite
  const ch = Math.round(h * frac), cw = Math.min(w, Math.round(ch * 1.1)), x = Math.round((w - cw) / 2);
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  cv.getContext('2d').drawImage(im, x, 0, cw, ch, 0, 0, cw, ch);
  return cv.toDataURL('image/jpeg', 0.92);
}
// Wendet das Ergebnis auf eine Figur an (Editor-Objekt c), ohne zu speichern.
async function applyLookFromPortrait(c) {
  if (!c.imageKey) throw new Error('Sie hat noch kein Profilbild.');
  const full = await loadFullImage(c.imageKey);
  if (!full) throw new Error('Das Profilbild in voller Größe fehlt.');
  const img = await downscaleDataUrl(full, 1024);
  const r = await deriveLookFromImage(img, c.appearance, c.gender);
  c.appearance = r.appearance;
  c.anchorKey = c.imageKey;
  if (r.lookTag && r.lookTag.split(/\s+/).length >= 25) { c.lookTag = r.lookTag; c.lookTagSrc = 'r2:' + appearanceHash(r.appearance); }
  else { c.lookTag = ''; c.lookTagSrc = ''; }
  if (!c.isUser) { try { c.phantom = await phantomFromImage(img, PHANTOM_FIELDS, 'Profilbild der Figur'); } catch (e) { quietErr(e); } }
  const fig = c.figureId ? getFigure(c.figureId) : null;
  if (fig) { fig.seed = 1 + Math.floor(Math.random() * 999999998); try { saveArchive(); } catch (e) { quietErr(e); } }
  addMsg('system', `${c.name}: Aus dem Profilbild erkannt (${deriveLookFromImage.lastModel || taskModelName('vision')}) - ${(r.appearance.match(/^Haare:.*$/m) || [''])[0]} · ${(r.appearance.match(/^Augen:.*$/m) || [''])[0]}`);
  c._lookFromImage = true;
  return r;
}
// Beim Sichern: Hat die Figur ein Profilbild, aus dem ihr Aussehen noch nicht
// abgeleitet wurde (neues Porträt, das dir gefällt), passiert das jetzt
// automatisch - das Bild wird ihr Stamm-Bild.
async function autoDeriveAfterSave(c) {
  if (!c || c.isUser || c.isNarrator || !c.imageKey || c.anchorKey === c.imageKey || c.variantKey === c.imageKey || !c.figureId) return;
  if (localStorage.getItem('companion_autoDerive') === 'false') return;
  addMsg('system', `${c.name}: Neues Profilbild - leite das Aussehen daraus ab …`);
  try {
    await applyLookFromPortrait(c);
    storeCharacterVersion(c, false);
    syncCastFromEdit(c);
    if (editingChar === c || (editingChar && editingChar.figureId === c.figureId)) renderCharacters();
    if (figuresOpen) renderFigureList();
    addMsg('system', `${c.name}: Aussehen aus dem Profilbild übernommen und gesichert. Das Bild ist jetzt ihr Stamm-Bild.`);
  } catch (e) { addMsg('system', `${c.name}: Ableiten aus dem Profilbild ging nicht (${e.message}).`); }
}
// Für eine gespeicherte Figur: ableiten und als aktuelle Version festhalten.
async function deriveFigureFromPortrait(figure) {
  const c = characterFromVersion(figure);
  await applyLookFromPortrait(c);
  storeCharacterVersion(c, false);
  try { syncCastFromEdit(c); } catch (e) { quietErr(e); }
  logEvent('msg', { role: 'system', text: `${c.name}: Aussehen aus dem Profilbild abgeleitet. Feste Bildbeschreibung: ${c.lookTag || '(wird neu erzeugt)'}` });
  return c;
}


const OBSERVE_KEYS = ['bildart', 'geschlecht', 'art', 'ohren', 'haarfarbe', 'haarlaenge', 'frisur', 'augenfarbe', 'pupillen', 'gesicht', 'haut', 'statur', 'brust', 'huefte', 'kleidung', 'tattoos', 'piercings', 'schmuck', 'besonderheiten', 'wirkt_alter'];
async function observeImage(img) {
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  const sys = `Beschreibe NUR, was auf diesem Bild wirklich zu sehen ist - nichts ergänzen, nichts erfinden, nichts aus Fantasie oder Romanen dazudenken. Ist etwas nicht zu sehen, schreibe "nicht sichtbar"; trägt die Person nichts, schreibe bei kleidung "nackt"; gibt es keine Tattoos/Piercings/Schmuck, schreibe "keine".
Felder (deutsch, knapp, präzise):
"bildart": "zeichnung" | "ki-bild" | "echtes foto"  (Fantasiewesen wie Elfen = "ki-bild" oder "zeichnung")
"geschlecht": "weiblich" | "männlich"
"art": z. B. "Mensch" oder "Elfe" (nur nach sichtbaren Merkmalen wie spitzen Ohren)
"ohren", "haarfarbe" (genau, z. B. "hellblond, fast platin"), "haarlaenge", "frisur", "augenfarbe", "pupillen" (rund oder geschlitzt), "gesicht", "haut", "statur", "brust", "huefte", "kleidung", "tattoos", "piercings", "schmuck", "besonderheiten", "wirkt_alter" (Zahl)
Antworte NUR als JSON-Objekt.`;
  const raw = await callProvider(provider, sys, [{ role: 'user', content: 'Hier ist das Bild.', image: img }], 0.1, taskBudget('vision', 700), { task: 'vision' });
  const j = parseJsonLoose(raw);
  if (!j || !j.haarfarbe) throw new Error('Das Modell hat das Bild offenbar nicht gesehen. Unter Einstellungen → Modelle je Aufgabe bei „Bilder verstehen" ein Modell mit Bildverständnis eintragen (bei Venice z. B. mistral-31-24b oder qwen3-vl-235b-a22b).');
  const out = {};
  OBSERVE_KEYS.forEach(k => { if (j[k] !== undefined && j[k] !== null && String(j[k]).trim()) out[k] = String(j[k]).trim().slice(0, 160); });
  return out;
}
const HAIR_WORDS = [['blond', /blond|platin|golden|weizen|hellgelb/], ['braun', /braun|brünett|kastanie|haselnuss|schoko/], ['schwarz', /schwarz|rabenschwarz|ebenholz/], ['rot', /rot|kupfer|ingwer|tizian/], ['grau', /grau|silber|weiß|weiss/], ['bunt', /blau|grün|lila|violett|pink|rosa|türkis/]];
function hairFamily(t) { t = String(t || '').toLowerCase(); const h = HAIR_WORDS.find(([, r]) => r.test(t)); return h ? h[0] : ''; }
const notSeen = t => !t || /nicht sichtbar|^keine?$|^kein/i.test(String(t).trim());
// Prüft die fertige Figur gegen das Gesehene und korrigiert Widersprüche.
function enforceObservation(raw, o) {
  let t = String(raw);
  const fixes = [];
  const hairLine = (t.match(/^Haare:\s*(.+)$/m) || [])[1] || '';
  const want = hairFamily(o.haarfarbe);
  if (want && hairFamily(hairLine) !== want) {
    const h = [o.haarfarbe, o.haarlaenge, o.frisur].filter(x => !notSeen(x)).join(', ');
    t = hairLine ? t.replace(/^Haare:\s*.+$/m, 'Haare: ' + h) : t.replace(/^(Gesicht:.*)$/m, '$1\nHaare: ' + h);
    fixes.push('Haarfarbe → ' + o.haarfarbe);
  }
  const eyeLine = (t.match(/^Augen:\s*(.+)$/m) || [])[1] || '';
  if (/rund|normal/i.test(o.pupillen || '') && /schlitz/i.test(t)) { t = t.replace(/,?\s*(mit\s+)?(vertikalen?\s+)?Schlitzpupillen/gi, ''); fixes.push('keine Schlitzpupillen'); }
  // Tattoos, Piercings, Schmuck nur, wenn sie zu sehen sind
  const strip = (key, re, label) => {
    if (!notSeen(o[key])) return;
    const before = t;
    t = t.split('\n').map(l => {
      const m = l.match(/^(Haut|Auffällig|Körper|Besonderheiten|Statur|Gesicht|Art):\s*(.*)$/);
      if (!m || !re.test(m[2])) return l;
      const rest = m[2].split(/(?<=[.;])\s+|,\s+/).filter(part => !re.test(part)).join(', ');
      return m[1] + ': ' + (rest || 'keine');
    }).join('\n');
    if (t !== before) fixes.push(label + ' entfernt (nicht im Bild)');
  };
  strip('tattoos', /tattoo|tätowier/i, 'Tattoo');
  strip('piercings', /piercing|brustwarzenring|ring an der .*brustwarze|nippelring|gepierct/i, 'Piercing');
  return { text: t, fixes };
}
async function figureFromDrawing(file) {
  els.importFigureInfo.textContent = 'Schaue mir das Bild genau an …';
  try {
    const img = await readImageFile(file, 1024);
    const o = await observeImage(img);
    // KI-Bilder sehen oft aus wie Fotos - deshalb keine Sperre, sondern deine Bestätigung.
    if (/echt/i.test(o.bildart || '') && !confirm('Das Bild wirkt wie ein Foto. Bestätige: Es ist KI-erzeugt oder gezeichnet und zeigt keinen echten Menschen.')) {
      els.importFigureInfo.textContent = 'Abgebrochen.';
      return;
    }
    const isDrawing = /zeichn/i.test(o.bildart || '');
    els.importFigureInfo.textContent = 'Gesehen: ' + [o.art, o.haarfarbe && o.haarfarbe + 'e Haare', o.augenfarbe && o.augenfarbe + 'e Augen'].filter(Boolean).join(', ') + ' - baue die Figur …';
    const provider = localStorage.getItem('companion_llmProvider') || 'venice';
    const facts = Object.entries(o).filter(([k]) => k !== 'bildart').map(([k, v]) => `- ${k}: ${v}`).join('\n');
    const sys = `Erschaffe aus diesen BEOBACHTUNGEN eines Bildes eine erwachsene Figur (wirkt mindestens 25) für ein erotisches Rollenspiel zwischen Erwachsenen.
BEOBACHTUNGEN (bindend - genau so übernehmen, nichts davon ändern):
${facts}
Diese Namen sind schon vergeben - wähle einen anderen: ${figureArchive.map(x => (latestVersion(x) || {}).name).filter(Boolean).join(', ')}.
Regeln: Haarfarbe, Augenfarbe, Pupillen, Art und Körperbau exakt wie beobachtet. Erfinde KEINE Tattoos, Piercings, Narben, Schmuck oder Muttermale, die nicht beobachtet wurden. Ist sie nackt, beschreibe bei Kleidung, was sie typischerweise trägt, passend zur Art. ${isDrawing ? 'Übertrage Zeichenstil-Merkmale in realistische Entsprechungen.' : ''} Charakter und Name darfst du frei erfinden, passend zu Ausdruck und Art.
Antworte NUR in diesem Format (deutsch):
=== FIGUR ===
Name der Figur: ...
Geschlecht: ${/männ|mann|male/i.test(o.geschlecht || '') ? 'männlich' : 'weiblich'}
Aussehen:
Art: ...
Alter: ...
Statur: ...
Gesicht: ...
Augen: ...
Haare: ...
Haut: ...
Körper: ...
Kleidung: ...
Auffällig: ...
Eigenschaften: (drei bis sechs, mit Semikolon getrennt)
Spricht emotional: ja
Ist eine Erzählerstimme: nein
Ergänzung in eigenen Worten:
(vier bis sechs Sätze zu Wesen, Art zu verführen, wie sie mit Til umgeht)
Tonfall-Beispielzeilen:
(drei Beispielsätze)
Markenzeichen: (eine typische Geste oder Bewegung)
Länge der Antworten: kurz
Stimmbeschreibung: (englisch, für ElevenLabs Voice Design: Alter, Akzent, Klang, Ausdruck)
=== ENDE ===`;
    let raw = await callProvider(provider, sys, [{ role: 'user', content: 'Baue die Figur.' }], 0.6, taskBudget('draft', 1400), { task: 'draft' });
    if (/\(Zahl, mindestens|\(drei bis sechs|\(vier bis sechs|\(drei Beispiel|:\s*\.\.\.\s*$/m.test(String(raw))) throw new Error('Das Modell hat nur die Vorlage zurückgegeben - bitte noch einmal versuchen.');
    const chk = enforceObservation(raw, o);
    raw = chk.text;
    const countBefore = figureArchive.length;
    const msg = importFigures(String(raw), { forceNew: true });
    let portraitNote = '';
    try {
      // Die zuletzt angelegte Figur ist die neue (der Name kann einen Beinamen bekommen haben)
      const f = figureArchive.length > countBefore ? figureArchive[figureArchive.length - 1] : null;
      if (f) {
        const v = latestVersion(f);
        try { v.phantom = await phantomFromImage(img, PHANTOM_FIELDS, isDrawing ? 'Zeichnung einer Person - übertrage die gezeichneten Proportionen und Merkmale auf einen realen Menschen' : 'Bild der Figur'); } catch (e) { quietErr(e); }
        // Das Bild selbst wird ihr Porträt - so sieht sie aus, und alle
        // weiteren Bilder (Portfolio, Szenen) nehmen es als Vorlage.
        let full = await readImageFile(file, 1600);
        if (isDrawing) {
          const isMan = /männ|mann|male/i.test(o.geschlecht || '');
          try { full = await editFromReference(full, referencePrompt(`a photorealistic photo of this exact person as a real adult ${isMan ? 'man' : 'woman'}, same hair colour, same eye colour, same face and body, natural light, waist-up`, isMan ? 'maennlich' : 'weiblich')); portraitNote = ' Ihr Porträt ist eine fotorealistische Umsetzung deiner Zeichnung.'; }
          catch (e) { portraitNote = ' (Fotorealistische Umsetzung misslang: ' + e.message + ' - die Zeichnung ist vorerst ihr Bild.)'; }
        } else portraitNote = ' Dein Bild ist ihr Porträt und die Vorlage für alle weiteren Bilder.';
        v.image = await downscaleDataUrl(full, 512);
        v.imageKey = await storeFullImage(f.id + '_' + Date.now(), full);
        v.anchorKey = v.imageKey;
        saveArchive();
        try { galleryAdd(full, 'image', [f.id], 'Porträt (aus Bild)'); } catch (e) { quietErr(e); }
        // Aussehen und feste Bildbeschreibung genau aus dem Bild
        try { await deriveFigureFromPortrait(f); } catch (e) { quietErr(e); }
        try { if (figuresOpen) renderFigureList(); } catch (e) { quietErr(e); }
      }
    } catch (e) { quietErr(e); }
    if (figureArchive.length > countBefore) queueNewFigure(figureArchive[figureArchive.length - 1].id);   // 5.48: Rest wie bei jeder neuen Figur
    if (chk.fixes.length) logEvent('msg', { role: 'system', text: 'Figur aus Bild - an das Bild angeglichen: ' + chk.fixes.join('; ') });
    els.importFigureInfo.textContent = (msg.startsWith('Übernommen') ? '🖼️ Aus dem Bild: ' : '') + msg + (msg.startsWith('Übernommen') ? portraitNote + (chk.fixes.length ? ' Angeglichen: ' + chk.fixes.join('; ') + '.' : '') : '');
  } catch (e) {
    els.importFigureInfo.textContent = 'Das hat nicht geklappt: ' + (e.message || e);
  }
}

// ======================= ICH: INTIMES AUSSEHEN =======================


// ======================= GESUNDER UMGANG =======================
// Nutzungszeit je Tag (nur, solange die App sichtbar und entsperrt ist),
// Tageslimit, Pausen, Nachtruhe, freie Tage. Lockerungen werden erst am
// nächsten Tag wirksam - eine Grenze, die man im Moment selbst aufheben kann,
// ist keine.
const WELL_KEYS = ['limit', 'break', 'night', 'free'];
function dayKey(d) { d = d || new Date(); const x = new Date(d.getTime() - 5 * 3600000); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); }   // ein Tag läuft von 5 bis 5 Uhr
function usage() { try { return JSON.parse(localStorage.getItem('companion_usage') || '{}'); } catch (e) { return {}; } }
function usageToday() { return usage()[dayKey()] || 0; }
function wellCfg() {
  let c; try { c = JSON.parse(localStorage.getItem('companion_well') || '{}'); } catch (e) { c = {}; }
  let p; try { p = JSON.parse(localStorage.getItem('companion_wellPending') || 'null'); } catch (e) { p = null; }
  if (p && p.cfg) { c = Object.assign(c, p.cfg); safeSet('companion_well', JSON.stringify(c)); localStorage.removeItem('companion_wellPending'); }
  return { limit: +c.limit || 0, break: +c.break || 0, night: c.night === undefined ? '' : String(c.night), free: c.free === undefined ? '' : String(c.free), after: c.after === undefined ? '0' : String(c.after), work: c.work === undefined ? '' : String(c.work) };
}
// 4.32: Einmalig die Pause nach dem Höhepunkt aufheben - sie war durch eine falsche Erkennung gesetzt.
try { if (!localStorage.getItem('companion_pauseClear432')) { localStorage.removeItem('companion_pauseUntil'); localStorage.setItem('companion_pauseClear432', '1'); } } catch (e) { quietErr(e); }
// 4.31: Auf Wunsch einmalig die Nachtruhe ausschalten (sie sperrte ab 0 Uhr, und vom Sperrbildschirm aus kam man nicht
// an die Einstellung). Die Tabuzeit unter der Woche bleibt, wie sie ist. Später lässt sie sich unter Wohlbefinden wieder setzen.
try {
  if (!localStorage.getItem('companion_nightOff431')) {
    let c = {}; try { c = JSON.parse(localStorage.getItem('companion_well') || '{}') || {}; } catch (e) { quietErr(e); }
    if (c.night !== undefined && c.night !== '') { c.night = ''; localStorage.setItem('companion_well', JSON.stringify(c)); }
    let p = null; try { p = JSON.parse(localStorage.getItem('companion_wellPending') || 'null'); } catch (e) { quietErr(e); }
    if (p && p.cfg && 'night' in p.cfg) { delete p.cfg.night; if (Object.keys(p.cfg).length) localStorage.setItem('companion_wellPending', JSON.stringify(p)); else localStorage.removeItem('companion_wellPending'); }
    localStorage.setItem('companion_nightOff431', '1');
  }
} catch (e) { quietErr(e); }
// 5.35: Urlaub - bis zu diesem Tag (einschließlich) ruht nur die Tabuzeit tagsüber. Auf Wunsch einmalig bis 13.01.2027
// gesetzt (frei zwischen den Jahren). Danach gilt die Tabuzeit von selbst wieder.
try { if (!localStorage.getItem('companion_holidaySet535')) { localStorage.setItem('companion_holidayUntil', '2027-01-13'); localStorage.setItem('companion_holidaySet535', '1'); } } catch (e) { quietErr(e); }
function holidayUntil() { const v = localStorage.getItem('companion_holidayUntil') || ''; return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ''; }
function onHoliday(now) { const u = holidayUntil(); return !!u && dayKey(now) <= u; }
// Tabuzeit tagsüber: „8-17-12345" = 8 bis 17 Uhr an Mo-Fr (0 = Sonntag)
function workWindow(v) {
  if (v === '' || v == null) return null;
  const [a, b, d] = String(v).split('-');
  const days = String(d || '').split('').map(Number).filter(x => x >= 0 && x <= 6);
  if (!days.length || +b <= +a) return null;
  return { from: +a, to: +b, days };
}
function workHours(v) { const w = workWindow(v); return w ? (w.to - w.from) * w.days.length : 0; }
function inWork(v, now) { const w = workWindow(v); if (!w) return false; const h = now.getHours(); return w.days.includes(now.getDay()) && h >= w.from && h < w.to; }
function workDaysLabel(days) {
  const n = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  const s = days.slice().sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  const k = s.map(x => (x + 6) % 7).join('');
  if (k === '01234') return 'Mo-Fr'; if (k === '012345') return 'Mo-Sa'; if (k === '0123456') return 'täglich';
  return s.map(x => n[x]).join(', ');
}
// Nachtruhe: „23" (alt, bis 6 Uhr) oder „23-6"; Ende frei wählbar
function nightWindow(v) {
  if (v === '' || v == null) return null;
  const [a, b] = String(v).split('-');
  return { from: +a, to: b === undefined ? 6 : +b };
}
function nightHours(v) { const w = nightWindow(v); if (!w) return 0; return (w.to - w.from + 24) % 24 || 24; }
function inNight(v, h) { const w = nightWindow(v); if (!w) return false; return w.from <= w.to ? (h >= w.from && h < w.to) : (h >= w.from || h < w.to); }
// Kalender: einzelne gesperrte Tage (Tageswechsel um 5 Uhr wie überall)
function wellDays() { try { return JSON.parse(localStorage.getItem('companion_wellDays') || '[]'); } catch (e) { return []; } }
function toggleWellDay(k) {
  const d = new Set(wellDays());
  if (d.has(k)) {
    if (!confirm(k === dayKey() ? 'Den heutigen freien Tag aufheben? Die App ist dann sofort wieder offen.' : 'Diesen Tag wieder freigeben?')) return;
    d.delete(k);
  } else {
    if (k === dayKey() && !confirm('Heute sperren? Die App ist dann sofort bis morgen früh (5 Uhr) zu.')) return;
    d.add(k);
  }
  const today = dayKey();
  safeSet('companion_wellDays', JSON.stringify([...d].filter(x => x >= today).sort()));
  renderWellCal();
  try { const r = blockedReason(); if (r) showLimitScreen(r); } catch (e) { quietErr(e); }
}
let wellCalMonth = null;
function renderWellCal() {
  const host = document.getElementById('wellCal'); if (!host) return;
  const now = new Date();
  if (!wellCalMonth) wellCalMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const y = wellCalMonth.getFullYear(), m = wellCalMonth.getMonth();
  const first = new Date(y, m, 1), days = new Date(y, m + 1, 0).getDate();
  const offset = (first.getDay() + 6) % 7;   // Montag zuerst
  const marked = new Set(wellDays()), today = dayKey();
  let cells = '';
  for (let i = 0; i < offset; i++) cells += '<span></span>';
  for (let d = 1; d <= days; d++) {
    const k = dayKey(new Date(y, m, d, 12));
    const past = k < today, on = marked.has(k), isToday = k === today;
    cells += `<button type="button" data-k="${k}" ${past ? 'disabled' : ''} style="height:38px; padding:0; border-radius:10px; font-size:13.5px; border:${isToday ? '2px solid var(--gold)' : '1px solid var(--line)'}; background:${on ? 'var(--accent)' : 'transparent'}; color:${on ? '#fff' : past ? 'var(--text-dim)' : 'var(--text)'}; opacity:${past ? 0.4 : 1};">${d}</button>`;
  }
  const n = [...marked].length;
  host.innerHTML = `<div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:8px;">
      <button type="button" id="wcPrev" class="btn-secondary" style="width:38px; height:34px; padding:0;">‹</button>
      <span style="font-size:14px; font-weight:600;">${first.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })}</span>
      <button type="button" id="wcNext" class="btn-secondary" style="width:38px; height:34px; padding:0;">›</button></div>
    <div style="display:grid; grid-template-columns:repeat(7, minmax(0,1fr)); gap:4px; text-align:center; font-size:11px; color:var(--text-dim); margin-bottom:4px;">${['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(x => `<span>${x}</span>`).join('')}</div>
    <div style="display:grid; grid-template-columns:repeat(7, minmax(0,1fr)); gap:4px;">${cells}</div>
    <div style="font-size:12px; color:var(--text-dim); margin-top:6px;">${n ? n + ' Tag' + (n === 1 ? '' : 'e') + ' markiert' : 'Noch keine Tage markiert.'}</div>`;
  host.querySelector('#wcPrev').onclick = () => { const p = new Date(y, m - 1, 1); if (p >= new Date(now.getFullYear(), now.getMonth(), 1)) { wellCalMonth = p; renderWellCal(); } };
  host.querySelector('#wcNext').onclick = () => { wellCalMonth = new Date(y, m + 1, 1); renderWellCal(); };
  host.querySelectorAll('button[data-k]').forEach(b => { b.onclick = () => toggleWellDay(b.dataset.k); });
}
function stricter(key, a, b) {   // ist b strenger als a?
  if (key === 'limit' || key === 'break') return (b > 0 && (a === 0 || b < a));
  if (key === 'night') { if (b === '') return false; if (a === '') return true; return nightHours(b) > nightHours(a); }
  if (key === 'free') return b !== '' && a === '';
  if (key === 'work') { const wa = workWindow(a), wb = workWindow(b); if (!wb) return false; if (!wa) return true; return wb.from <= wa.from && wb.to >= wa.to && wa.days.every(d => wb.days.includes(d)) && workHours(b) > workHours(a); }
  if (key === 'after') { const r = x => x === 'day' ? 9999 : +x; return r(b) > r(a); }
  return false;
}
function setWell(key, value) {
  const cur = wellCfg();
  const v = (key === 'limit' || key === 'break') ? +value : String(value);   // after: '0' | '30' | '120' | 'day'
  if (String(v) === String(cur[key])) {   // nichts geändert: offene Lockerung dafür verwerfen
    let p; try { p = JSON.parse(localStorage.getItem('companion_wellPending') || 'null'); } catch (e) { quietErr(e); }
    if (p && p.cfg && key in p.cfg) { delete p.cfg[key]; if (Object.keys(p.cfg).length) safeSet('companion_wellPending', JSON.stringify(p)); else localStorage.removeItem('companion_wellPending'); }
    renderWell(); return;
  }
  // Alle Grenzen sind jederzeit änderbar. Strenger gilt sofort; Lockern auch,
  // aber mit kurzer Rückfrage (und es zählt im Nutzungsindex als „gelockert").
  const loosen = !stricter(key, cur[key], v) && key !== 'break' && !(key === 'work' && !(cur.work !== '' && inWork(cur.work, new Date())));
  if (loosen && !confirm('Diese Grenze lockern? Die Änderung gilt sofort.')) { renderWell(); return; }
  const c = Object.assign({}, cur, { [key]: v });
  safeSet('companion_well', JSON.stringify(c));
  let p; try { p = JSON.parse(localStorage.getItem('companion_wellPending') || 'null'); } catch (e) { quietErr(e); }
  if (p && p.cfg && key in p.cfg) { delete p.cfg[key]; if (Object.keys(p.cfg).length) safeSet('companion_wellPending', JSON.stringify(p)); else localStorage.removeItem('companion_wellPending'); }
  try { const r = blockedReason(); const lim = document.getElementById('limitScreen'); if (!r && lim && lim.style.display === 'flex') lim.style.display = 'none'; } catch (e) { quietErr(e); }
  renderWell();
}
function blockedReason() {
  const c = wellCfg(), now = new Date(), h = now.getHours();
  const pu = +(localStorage.getItem('companion_pauseUntil') || 0);
  if (pu > now.getTime()) return { title: 'Erst mal Pause.', text: `Nach dem Höhepunkt ist hier ${c.after === 'day' ? 'für heute' : 'eine Weile'} zu - so hast du es dir eingerichtet. Wieder offen ab ${new Date(pu).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr${new Date(pu).toDateString() !== now.toDateString() ? ' morgen' : ''}.` };
  if (c.night !== '' && inNight(c.night, h)) { const w = nightWindow(c.night); return { title: 'Nachtruhe.', text: `Zwischen ${w.from} und ${w.to} Uhr ist hier zu. Schlaf gut.` }; }
  if (c.work !== '' && !onHoliday(now) && inWork(c.work, now)) { const w = workWindow(c.work); return { title: 'Gerade Tabuzeit.', text: `${workDaysLabel(w.days).replace(/^t/, 'T')} zwischen ${w.from} und ${w.to} Uhr ist hier zu - so hast du es dir eingerichtet. Ab ${w.to} Uhr ist wieder offen.` }; }
  if (wellDays().includes(dayKey())) return { title: 'Heute ist ein freier Tag.', text: 'Du hast dir diesen Tag im Kalender freigenommen. Morgen ab 5 Uhr ist wieder offen.' };
  const wd = new Date(now.getTime() - 5 * 3600000).getDay();
  if (c.free !== '' && +c.free === wd) return { title: 'Heute ist dein freier Tag.', text: 'Einmal pro Woche ist hier zu - das hast du dir selbst so eingerichtet.' };
  if (c.limit && usageToday() >= c.limit * 60) return { title: 'Für heute ist Schluss.', text: `Du warst heute ${Math.round(usageToday() / 60)} Minuten hier - dein Limit sind ${c.limit}. Morgen ab 5 Uhr geht es weiter.` };
  return null;
}
const WELL_IDEAS = ['Raus an die frische Luft - zwanzig Minuten spazieren', 'Jemandem schreiben, den du länger nicht gesehen hast', 'Etwas zeichnen', 'Ein Glas Wasser und ein Fenster auf', 'Sport, Rad, Schwimmen - irgendetwas mit Puls ohne Gurt', 'Früh schlafen gehen', 'Kochen, statt zu bestellen', 'Ein Buch, eine Serie, ein Freund'];
function showLimitScreen(r) {
  const el = document.getElementById('limitScreen');
  document.getElementById('limitTitle').textContent = r.title;
  document.getElementById('limitText').textContent = r.text;
  const ideas = WELL_IDEAS.slice().sort(() => Math.random() - 0.5).slice(0, 3);
  document.getElementById('limitIdeas').innerHTML = 'Wie wär\'s stattdessen mit:<br>' + ideas.map(x => '· ' + esc(x)).join('<br>');
  el.style.display = 'flex';
  // Alles anhalten
  try { autoPlaying = false; setAutoStatus(false); } catch (e) { quietErr(e); }
  try { interruptPlayback(); } catch (e) { quietErr(e); }
  try { device1.setMotion({ texture: 'stop' }); device2.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); }
  try { setMusic(null); setAmbience(null); } catch (e) { quietErr(e); }
}
const well = { sessionStart: Date.now(), lastSeen: Date.now(), breakNoted: false, windDown: false, windDownAt: 0 };
function wellTick() {
  const visible = document.visibilityState === 'visible' && !document.documentElement.classList.contains('locked');
  const now = Date.now();
  const r = blockedReason();
  const lim = document.getElementById('limitScreen');
  if (r) {
    // Ein laufender Abschluss darf noch zu Ende gehen (max. 5 Minuten über Limit)
    if (well.windDown && now - well.windDownAt < 5 * 60000 && /Schluss|Pause/.test(r.title)) { /* weiter */ }
    else { if (lim.style.display !== 'flex') showLimitScreen(r); return; }
  } else if (lim.style.display === 'flex') lim.style.display = 'none';
  if (!visible) return;
  if (now - well.lastSeen > 5 * 60000) { well.sessionStart = now; well.breakNoted = false; }
  well.lastSeen = now;
  const U = usage(); const k = dayKey(); U[k] = (U[k] || 0) + 15;
  Object.keys(U).sort().slice(0, -60).forEach(x => delete U[x]);
  safeSet('companion_usage', JSON.stringify(U));
  const c = wellCfg();
  if (well.windDown && (!c.limit || U[k] < c.limit * 60 - 5 * 60)) well.windDown = false;   // 5.41: neuer Tag oder Limit geändert - sonst verabschiedeten sich die Figuren weiter
  if (c.limit && !well.windDown && U[k] >= c.limit * 60 - 5 * 60) {
    well.windDown = true; well.windDownAt = now;
    addMsg('system', `⏳ Noch etwa 5 Minuten für heute - die Figuren kommen zum Abschluss.`);
    logEvent('msg', { role: 'system', text: 'Tageslimit: Abschluss eingeleitet.' });
  }
  if (c.break && !well.breakNoted && now - well.sessionStart >= c.break * 60000) {
    well.breakNoted = true; well.breakAt = now;
    addMsg('system', `⏳ Seit ${c.break} Minuten dabei - Zeit für eine kurze Pause: aufstehen, Wasser trinken, Fenster auf.`);
  }
}
setInterval(() => { try { wellTick(); } catch (e) { quietErr(e); } }, 15000);
// Hinweise für die Figuren
function wellBlock() {
  const c = wellCfg(); const now = Date.now();
  if (well.windDown) return '\n\nZEIT FÜR HEUTE FAST UM: Til hat sich ein Tageslimit gesetzt, und es bleiben nur noch wenige Minuten. Leitet jetzt liebevoll einen Abschluss ein - bringt die Szene zu einem schönen Ende, verabschiedet euch warm, ohne Vorwurf, und ermuntert ihn, heute noch rauszugehen, sich zu bewegen oder Freunde zu treffen. Ihr freut euch auf morgen.';
  if (well.breakAt && now - well.breakAt < 3 * 60000) return '\n\nKURZE PAUSE: Til ist schon eine Weile dabei. Schlagt ihm in eurer Art liebevoll eine kurze Pause vor - aufstehen, etwas trinken, Fenster auf - und dass ihr danach noch da seid.';
  if (c.limit && usageToday() >= c.limit * 60 * 0.75) return `\n\nTils Zeit für heute ist zu drei Vierteln um. Ihr dürft es beiläufig erwähnen („Wir haben nicht mehr ewig, also genieß es").`;
  return '';
}
function renderWell() {
  const c = wellCfg();
  const nw = nightWindow(c.night);
  els.wellLimit.value = String(c.limit); els.wellBreak.value = String(c.break); els.wellNight.value = nw ? String(nw.from) : ''; els.wellFree.value = c.free; els.wellAfter.value = c.after;
  const ne = document.getElementById('wellNightEnd'); if (ne) { ne.value = String(nw ? nw.to : 6); ne.disabled = !nw; }
  renderWellWork(c);
  const hu = document.getElementById('wellHoliday'); if (hu) hu.value = holidayUntil();
  renderWellCal();
  const t = Math.round(usageToday() / 60);
  els.wellStatus.textContent = `Heute: ${t} Minuten${c.limit ? ' von ' + c.limit : ''}.`;
  let p = null; try { p = JSON.parse(localStorage.getItem('companion_wellPending') || 'null'); } catch (e) { quietErr(e); }
  const lbl = { after: v => 'nach dem Höhepunkt ' + (v === '0' ? 'weiter' : v === 'day' ? 'Feierabend' : v + ' min Pause'), limit: v => 'Tageslimit ' + (v ? v + ' min' : 'aus'), break: v => 'Pause ' + (v ? v + ' min' : 'aus'), night: v => { const w = nightWindow(v); return 'Nachtruhe ' + (w ? w.from + '-' + w.to + ' Uhr' : 'aus'); }, free: v => 'freier Tag ' + (v === '' ? 'aus' : ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][+v]), work: v => { const w = workWindow(v); return 'Tabuzeit ' + (w ? workDaysLabel(w.days) + ' ' + w.from + '-' + w.to + ' Uhr' : 'aus'); } };
  els.wellPending.textContent = p && Object.keys(p.cfg).length ? 'Ab morgen: ' + Object.entries(p.cfg).map(([k, v]) => lbl[k](v)).join(', ') + '.' : '';
}
// Tabuzeit: Auswahl der Wochentage (Entwurf merken, solange keine Zeit gewählt ist)
function wellWorkDraft() { const d = localStorage.getItem('companion_workDraft'); return d ? d.split('').map(Number) : [1, 2, 3, 4, 5]; }
function wellWorkVal(from, to, days) { return from === '' || !days.length ? '' : from + '-' + to + '-' + days.slice().sort().join(''); }
function renderWellWork(c) {
  const f = document.getElementById('wellWorkFrom'), t = document.getElementById('wellWorkTo'), host = document.getElementById('wellWorkDays');
  if (!f || !host) return;
  const w = workWindow(c.work);
  f.value = w ? String(w.from) : ''; t.value = String(w ? w.to : 17); t.disabled = !w;
  if (w && f.value === '') { const o = document.createElement('option'); o.value = w.from; o.textContent = 'ab ' + w.from + ' Uhr'; f.appendChild(o); f.value = String(w.from); }
  if (w && t.value !== String(w.to)) { const o = document.createElement('option'); o.value = w.to; o.textContent = 'bis ' + w.to + ' Uhr'; t.appendChild(o); t.value = String(w.to); }
  const days = w ? w.days : wellWorkDraft();
  host.innerHTML = [1, 2, 3, 4, 5, 6, 0].map(d => { const on = days.includes(d); return `<button type="button" data-d="${d}" style="height:34px; padding:0; border-radius:10px; font-size:13px; border:1px solid var(--line); background:${on ? 'var(--accent)' : 'transparent'}; color:${on ? '#fff' : 'var(--text)'};">${['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][d]}</button>`; }).join('');
  host.querySelectorAll('button[data-d]').forEach(b => {
    b.onclick = () => {
      const d = +b.dataset.d; const cur = workWindow(wellCfg().work);
      const list = (cur ? cur.days : wellWorkDraft()).slice();
      const i = list.indexOf(d); if (i >= 0) list.splice(i, 1); else list.push(d);
      safeSet('companion_workDraft', list.slice().sort().join(''));
      if (cur) setWell('work', wellWorkVal(String(cur.from), String(cur.to), list)); else renderWellWork(wellCfg());
    };
  });
}
function usageSection() {
  const U = usage(); const days = [];
  for (let i = 13; i >= 0; i--) { const d = new Date(Date.now() - i * 86400000); days.push({ k: dayKey(d), label: d.toLocaleDateString('de-DE', { weekday: 'short' }).slice(0, 2), m: Math.round((U[dayKey(d)] || 0) / 60) }); }
  const max = Math.max(30, ...days.map(d => d.m));
  const lim = wellCfg().limit;
  const week = days.slice(-7).reduce((a, d) => a + d.m, 0);
  const free = days.slice(-7).filter(d => d.m === 0).length;
  return `<div style="margin-top:22px;"><h3 style="margin:0 0 8px 0; font-size:16px;">⏳ Deine Zeit</h3>
    <div style="display:flex; align-items:flex-end; gap:4px; height:90px;">${days.map(d => `<div style="flex:1; display:flex; flex-direction:column; align-items:center; gap:3px;"><div title="${d.m} min" style="width:100%; height:${Math.max(2, Math.round(70 * d.m / max))}px; border-radius:4px; background:${lim && d.m > lim ? 'var(--stop)' : 'var(--gold)'};"></div><span style="font-size:10px; color:var(--text-dim);">${d.label}</span></div>`).join('')}</div>
    <p class="hint">Letzte 7 Tage: ${week} Minuten, im Schnitt ${Math.round(week / 7)} pro Tag · ${free} Tag${free === 1 ? '' : 'e'} ganz ohne.</p></div>`;
}

// ======================= GEDÄCHTNIS-HELFER =======================
// Neue Einträge hinten anfügen; wird es zu lang, fallen die ÄLTESTEN Zeilen
// weg (vorher schnitt die Grenze das Neueste ab).
function appendFigureMemory(figureId, lines) {
  if (!figureId || !lines.length) return;
  let all = (figureMemory(figureId) || '').split('\n').filter(Boolean).concat(lines);
  while (all.join('\n').length > MEMORY_MAX_FIGURE && all.length > 1) all.shift();
  setFigureMemory(figureId, all.join('\n'));
}
function relations() { try { return JSON.parse(localStorage.getItem('companion_relations') || '{}'); } catch (e) { return {}; } }
function relKey(a, b) { return [a, b].sort().join('|'); }
// Beziehungen: gespeichert unter den Figuren-IDs (ältere Einträge unter Namen werden weiter gelesen)
const REL_KINDS = ['Freundinnen', 'beste Freundinnen', 'Paar', 'heimlich verliebt', 'Ex', 'Rivalinnen', 'Kolleginnen', 'Mitbewohnerinnen', 'Mentorin & Schülerin', 'Komplizinnen', 'flüchtig bekannt', 'können sich nicht ausstehen', 'Flirt', 'verknallt', 'Affäre', 'offene Beziehung', 'Dreiecksgeschichte'];
function relIdOf(x) { if (!x) return ''; if (x.figureId) return x.figureId; if (x.id && figureArchive.some(f => f.id === x.id)) return x.id; return (figureByName(x.name) || {}).id || ''; }
function relGet(a, b) { const R = relations(), ia = relIdOf(a), ib = relIdOf(b); return (ia && ib && R[relKey(ia, ib)]) || R[relKey(a.name, b.name)] || null; }
function relSet(fa, fb, data) {
  const R = relations(), va = latestVersion(fa), vb = latestVersion(fb); if (!va || !vb || fa.id === fb.id) return;
  delete R[relKey(va.name, vb.name)];
  if (data) R[relKey(fa.id, fb.id)] = Object.assign({ t: Date.now() }, data); else delete R[relKey(fa.id, fb.id)];
  safeSet('companion_relations', JSON.stringify(R));
}
function relList() {
  const R = relations(), byId = id => figureArchive.find(f => f.id === id), out = [];
  Object.entries(R).forEach(([k, r]) => { const [x, y] = k.split('|'); const fa = byId(x) || figureByName(x), fb = byId(y) || figureByName(y); if (fa && fb && fa !== fb && latestVersion(fa) && latestVersion(fb)) out.push({ key: k, fa, fb, r }); });
  return out.sort((p, q) => (q.r.t || 0) - (p.r.t || 0));
}
function relText(r) { return [r.kind, r.text].filter(Boolean).join(' - '); }
function relationsBlock() {
  const cs = characters.filter(c => !c.isUser && !c.isNarrator);
  if (cs.length < 2) return '';
  const out = [];
  for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) { const r = relGet(cs[i], cs[j]); if (r && (r.text || r.kind)) out.push(`${cs[i].name} und ${cs[j].name}: ${relText(r)}`); }
  return out.length ? `\n\nBEZIEHUNGEN UNTEREINANDER - die gelten, weil beide heute dabei sind. Spielt sie aktiv aus: wie sie einander ansprechen, necken, berühren, sich verbünden oder reiben, Insider und gemeinsame Geschichte - sichtbar in fast jeder Antwort, in der beide vorkommen:\n${out.join('\n')}` + (out.length && cs.some((c, i) => cs.some((d, k) => k > i && /Flirt|verknallt|Affäre|offene Beziehung|Dreieck|Paar|heimlich verliebt/.test(relText(relGet(c, d) || {})))) ? ' Wo zwei etwas miteinander haben, darf es auch jetzt knistern - Blicke, eine Hand, kleine Eifersucht, wenn die andere mir nahekommt -, aber ich bleibe im Mittelpunkt.' : '') : '';
}
// 4.10: Die Figuren leben weiter - in der ersten Antwort eines Abends erzählen sie beiläufig, was seit dem letzten Mal zwischen ihnen war
// (aus Lagerfeuern und geänderten Beziehungen). Nicht in „Zu zweit" und „Wünsche ansprechen" - die bleiben privat.
function sinceLastBlock() {
  try {
    if (sceneStep !== 0 || (typeof couple !== 'undefined' && (couple.active || talk.active))) return '';
    const cs = characters.filter(c => !c.isUser && !c.isNarrator); if (!cs.length) return '';
    const last = parseInt(localStorage.getItem(lastSeenKey()) || '0', 10); if (!last) return '';
    const first = n => String(n).split(' ')[0], here = new Set(cs.map(c => first(c.name)));
    const facts = [];
    JSON.parse(localStorage.getItem('companion_fireLog') || '[]').filter(x => x.t > last && (x.cast || []).some(n => here.has(first(n)))).slice(-3).forEach(x => {
      facts.push(`Am Lagerfeuer (${(x.cast || []).map(first).join(', ')}${x.topic ? ', Thema: ' + x.topic : ''}): ` + ((x.summary || []).length ? x.summary.slice(0, 5) : (x.rels || [])).join(' | '));
    });
    for (let i = 0; i < cs.length; i++) for (let k = i + 1; k < cs.length; k++) { const r = relGet(cs[i], cs[k]); if (r && r.t > last && (r.text || r.kind) && !facts.some(f => r.text && f.includes(String(r.text).slice(0, 40)))) facts.push(`${first(cs[i].name)} & ${first(cs[k].name)} jetzt: ${relText(r).slice(0, 220)}`); }
    const hours = (Date.now() - last) / 3600000;
    if (facts.length) return `\n\nSEIT DEM LETZTEN MAL - das ist zwischen euch passiert, während Til weg war (ihr glaubt, er weiß nichts davon):\n${facts.slice(0, 6).join('\n')}\nLasst davon in dieser ersten Antwort etwas durchscheinen - eine Andeutung, ein Blick, ein Geständnis, eine Stichelei oder Klatsch -, kurz und beiläufig, nicht als Bericht. Danach geht es um Til.`;
    if (cs.length >= 2 && hours >= 20) return `\n\nSEIT DEM LETZTEN MAL: Ihr hattet seitdem euer eigenes Leben miteinander. Eine kleine, glaubhafte Begebenheit zwischen euch darf in dieser ersten Antwort kurz anklingen (passend zu euren Beziehungen) - dann geht es um Til.`;
  } catch (e) { quietErr(e); }
  return '';
}
function figureByName(name) { return figureArchive.find(f => (latestVersion(f) || {}).name === name); }
// 5.36: Reparatur für fast richtiges JSON: „Wort" mit geradem Schlusszeichen mitten im Text, echte Zeilenumbrüche im Text,
// Komma vor der Klammer. Mit cut wird auch eine abgeschnittene Antwort sauber geschlossen (cut.was = true).
function repairJson(text, cut) {
  let out = '', inStr = false, low = 0; const stack = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (!inStr) {
      if (ch === '"') { inStr = true; low = 0; }
      else if (ch === '{') stack.push('}'); else if (ch === '[') stack.push(']');
      else if (ch === '}' || ch === ']') { out = out.replace(/,\s*$/, ''); stack.pop(); }
      out += ch; if (!stack.length && (ch === '}' || ch === ']')) return out;
      continue;
    }
    if (ch === '\\') { out += ch + (text[i + 1] || ''); i++; continue; }
    if (ch === '\n') { out += '\\n'; continue; } if (ch === '\r') continue; if (ch === '\t') { out += ' '; continue; }
    if (ch === '„') low++; else if (ch === '“' || ch === '”') low = Math.max(0, low - 1);
    if (ch === '"') {
      const rest = text.slice(i + 1);
      const ends = /^\s*(?:[:}\]]|,\s*["{\[\]}]|$)/.test(rest);
      if (low > 0 && !/^\s*(?:\}|\]|,\s*"[\w]+"\s*:)/.test(rest)) { low--; out += '\\"'; continue; }
      if (!ends) { out += '\\"'; continue; }
      inStr = false;
    }
    out += ch;
  }
  if (!cut) return out;
  cut.was = true;
  if (inStr) out += '"';
  return out.replace(/[,:]\s*$/, '') + stack.reverse().join('');
}
function parseJsonLoose(raw) {
  const m = String(raw || '').match(/\{[\s\S]*\}/); if (!m) return null;
  try { return JSON.parse(m[0]); } catch (e) { /* dann reparieren */ }
  try { return JSON.parse(repairJson(m[0])); } catch (e) { return null; }
}

// ======================= LAGERFEUER =======================
const cf = { running: false, lines: [], cast: [], target: 24, read: false, origCast: null, topic: '', ended: false };
function openCampfire() {
  els.campfire.style.display = 'block';
  els.cfSetup.style.display = ''; els.cfRun.style.display = 'none';
  const pool = surprisePool();
  // 4.41: Früher waren alle angehakt - im Protokoll saßen 31 Figuren am Feuer, und das Gespräch wurde zu Wortsalat. Jetzt 4 zufällige.
  const pick4 = new Set(pool.slice().sort(() => Math.random() - 0.5).slice(0, 4).map(x => x.f.id));
  els.cfWho.innerHTML = pool.map(x => `<label style="display:flex; align-items:center; gap:6px; font-weight:normal; margin:0;"><input type="checkbox" value="${x.f.id}"${pick4.has(x.f.id) ? ' checked' : ''} style="width:auto;"><span style="flex:0 0 26px; width:26px; height:26px; border-radius:50%; overflow:hidden; display:inline-flex; align-items:center; justify-content:center; background:var(--bg-panel-raised);">${x.v.image ? `<img src="${esc(x.v.image)}" alt="" style="width:100%; height:100%; object-fit:cover; object-position:50% 18%;">` : esc(String(x.v.name).charAt(0))}</span><span style="font-size:14px;">${esc(x.v.name)}</span></label>`).join('') || '<p class="hint">Noch keine Figuren.</p>';
}
function cfAddLine(role, text) {
  try { logEvent('msg', { role: role === 'Til' ? 'user' : 'char', text: `🔥 ${role}: ${text}` }); } catch (e) { quietErr(e); }   // 4.41: Lagerfeuer steht im Protokoll
  const v = role === 'Til' ? null : figureVersionByName(role);
  const row = document.createElement('div');
  row.style.cssText = 'display:flex; gap:10px; align-items:flex-start;';
  row.innerHTML = `<div class="ava-in" style="width:38px; height:38px; flex:0 0 38px; border:1px solid ${role === 'Til' ? 'var(--line)' : 'var(--gold)'}; border-radius:50%;">${role === 'Til' ? 'T' : avaHtml(role, v && v.image)}</div><div style="flex:1;"><div style="font-size:12.5px; color:var(--gold);">${esc(role.split(' ')[0])}</div><div style="font-size:15px; line-height:1.45;">${esc(stripAudioTags(text))}</div></div>`;
  els.cfLog.appendChild(row);
  row.scrollIntoView({ behavior: 'smooth', block: 'end' });
}
async function startCampfire() {
  const ids = [...els.cfWho.querySelectorAll('input:checked')].map(i => i.value);
  const figs = ids.map(id => figureArchive.find(f => f.id === id)).filter(Boolean);
  if (figs.length < 2) { alert('Mindestens zwei Figuren ans Feuer setzen.'); return; }
  // 4.41: höchstens 6 - mehr Figuren in einem Gespräch kann das Modell nicht sinnvoll auseinanderhalten
  if (figs.length > 6) { figs.sort(() => Math.random() - 0.5).splice(6); showToast('Am Feuer ist Platz für 6 - es wurden 6 von deiner Auswahl gelost.'); }
  cf.cast = figs.map(f => characterFromVersion(f));
  cf.lines = []; cf.ended = false;
  cf.target = parseInt(els.cfLength.value, 10);
  cf.read = els.cfRead.checked;
  cf.topic = els.cfTopic.value === 'custom' ? els.cfTopicCustom.value.trim() : els.cfTopic.value;
  cf.origCast = characters.slice();
  characters = cf.cast.slice();   // Stimmen und Raumklang: im Kreis um dich herum
  try { device1.setMotion({ texture: 'stop' }); device2.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); }
  try { setMusic(null); setAmbience('fire'); } catch (e) { quietErr(e); }
  els.cfSetup.style.display = 'none'; els.cfRun.style.display = '';
  els.cfLog.innerHTML = ''; els.cfSummary.innerHTML = '';
  cf.running = true;
  logEvent('msg', { role: 'system', text: 'Lagerfeuer: ' + cf.cast.map(c => c.name).join(', ') + (cf.topic ? ' · ' + cf.topic : '') });
  campfireLoop();
}
function campfirePrompt() {
  const R = relations();
  const known = cf.cast.map(c => { const f = figureByName(c.name); const m = f ? (figureMemory(f.id) || '').split('\n').slice(-6).join(' ') : ''; return m ? `- ${c.name} weiß bereits: ${m.slice(0, 350)}` : ''; }).filter(Boolean).join('\n');
  const rel = [];
  for (let i = 0; i < cf.cast.length; i++) for (let j = i + 1; j < cf.cast.length; j++) { const r = relGet(cf.cast[i], cf.cast[j]); if (r) rel.push(`${cf.cast[i].name} und ${cf.cast[j].name}: ${relText(r)}`); }
  const so_far = cf.lines.slice(-30).map(l => `${l.role}: ${l.text}`).join('\n');
  // Was ihr mit Til erlebt habt - aus den Aufzeichnungen
  const facts = cf.cast.map(c => {
    const f = figureByName(c.name); if (!f) return '';
    const C = figureComes(f), D = (diaries()[f.id] || []).slice(-2).map(d => d.text).join(' ').slice(0, 300);
    const st = rlStats()[f.id];
    const bits = [];
    if (C.n) bits.push(`Til ist ${C.n}× mit ihr gekommen (${['🥇', '🥈', '🥉'].map(k => C.medals[k] ? C.medals[k] + '× ' + { '🥇': 'golden', '🥈': 'silbern', '🥉': 'bronzen' }[k] : '').filter(Boolean).join(', ') || 'noch unbewertet'})${C.peak ? `, sein Puls ging dabei bis ${C.peak}` : ''}`);
    { const H = herCallLog().filter(x => x.fig === f.id); if (H.length) { const a = H.filter(x => x.verdict === 'allow').length, d = H.length - a, w = H.filter(x => x.came).length, m = H.filter(x => x.mercy).length; bits.push(`beim „Sie entscheidet" hat sie Til ${a}× kommen lassen${m ? ` (${m}× erst nach Betteln)` : ''} und ${d}× verweigert${w ? `; ${w}× ist er ohne Erlaubnis gekommen` : ''}`); } }
    if (C.best) bits.push(`ihr bester Moment mit ihm (${orgasmTierName(C.best)}): ${[C.best.edges ? C.best.edges + '× an der Kante gehalten' : '', C.best.tempo ? 'am Ende Tempo ' + C.best.tempo : '', C.best.minutes ? C.best.minutes + ' Minuten' : '', C.best.note ? 'seine Notiz: „' + C.best.note + '"' : ''].filter(Boolean).join(', ')}${C.best.how ? ' - so lief es: ' + C.best.how.slice(0, 220) : ''}`);
    if (st) bits.push(`im Zufalls-Videochat hat sie ihn bis zu ${rlFmt(st.bestMs)} gehalten`);
    if (D) bits.push(`aus ihrem Tagebuch: ${D}`);
    return bits.length ? `- ${c.name}: ${bits.join('; ')}.` : `- ${c.name}: Til ist mit ihr noch nie gekommen.`;
  }).filter(Boolean).join('\n');
  let pulse = '';
  try { const st = discStore(); const top = Object.values(st).filter(e => e.n && e.sum / e.n > 2).sort((a, b) => b.sum / b.n - a.sum / a.n).slice(0, 5).map(e => e.label); if (top.length) pulse = `Was sein Herzschlag verraten hat (Pulsgurt-Messungen): am stärksten reagiert er auf ${top.join(', ')}.`; } catch (e) { quietErr(e); }
  return `Ihr seid diese Figuren (alle erwachsen) und sitzt abends unter euch am Lagerfeuer - ganz privat, ohne Gerät. Til ist NICHT dabei; ihr redet über ihn, über eure Abende mit ihm und übereinander. (Er hört heimlich zu - das wisst ihr nicht.)
Ihr unterhaltet euch UNTEREINANDER: erzählt, was ihr mit ihm erlebt habt und wie ihr es gemacht habt, vergleicht, prahlt, wer ihn am besten zum Kommen gebracht hat (golden schlägt silbern schlägt bronzen), was ihm laut seinem Herzschlag am meisten gefällt, wer das „Geheimnis" kennt. Ihr dürft euch streiten, eifersüchtig sein, euch verbünden, Pläne schmieden, wie ihr ihn beim nächsten Mal kriegt - gern auch gemeinsam. Neckt euch, lästert, verratet Geheimnisse.
Ihr seid eine Clique, fast eine kleine Kommune: Ihr kennt euch gut, verbringt viel Zeit miteinander, und zwischen euch knistert es auch. Ihr dürft miteinander flirten, schwärmen, euch necken, eifersüchtig sein, alte Affären aufwärmen oder etwas Neues anfangen - die meisten von euch sind bi, außer die Beschreibung einer Figur sagt etwas anderes (dann bleibt es bei ihr bei Freundschaft, Neckerei oder Rivalität). Lasst Dynamiken entstehen und weiterlaufen: wer wen heimlich gut findet, wer mit wem schon etwas hatte, wer stiftet, wer abblockt, wer sich mit wem gegen wen verbündet. Nicht jeder Abend braucht Romantik - aber wenn es knistert, darf es sich entwickeln, und eure bisherigen Beziehungen (unten) gelten und gehen weiter.
${facts ? '\nWas ihr mit Til erlebt habt (stimmt so - erfindet keine anderen Zahlen):\n' + facts : ''}
${pulse} Bleibt genau so, wie ihr beschrieben seid - eure Art zu sprechen, eure Akzente, euer Wesen. Antwortet auf Fragen der anderen, bevor ihr neue stellt.
${cf.topic ? 'Thema des Abends: ' + cf.topic : 'Kein festes Thema - lasst es sich entwickeln.'}

Die Figuren:
${cf.cast.map(c => '- ' + describeCharacter(c)).join('\n')}
${rel.length ? '\nWie sie zueinander stehen:\n' + rel.join('\n') : ''}
${known ? '\nWas sie schon wissen:\n' + known : ''}

${so_far ? 'Bisher gesagt:\n' + so_far : 'Das Gespräch beginnt gerade.'}

Schreibe die nächsten 3 bis 5 Beiträge, jeder 1 bis 3 Sätze, im Format „Name: Text" - abwechselnd verschiedene Figuren, nicht immer dieselbe Reihenfolge. Keine Erzählzeilen. Nur hörbare Klangmarken wie [lacht], [flüstert], [seufzt] - keine Handlungen in Klammern (nicht [rührt im Feuer], [sieht in die Runde]), die würden mitgesprochen. Zahlen und Messwerte (Minuten, Sekunden, Puls) nie genau nennen, sondern so, wie man erzählt: „ewig lange“, „kaum eine Minute“, „sein Herz raste“.
Es muss ein echtes, verständliches Gespräch sein: Jeder Beitrag geht auf den vorigen ein (Antwort, Widerspruch, Nachfrage, Lacher), jede Aussage ergibt Sinn und bleibt beim Thema, bis jemand es bewusst wechselt. Klares, natürliches Deutsch, ganze Sätze - keine Wortsammlungen, keine erfundenen Wörter, keine zusammenhanglosen Sprünge, nichts wiederholen, was schon gesagt wurde.`;
}
async function campfireLoop() {
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  const names = cf.cast.map(c => c.name);
  while (cf.running && cf.lines.filter(l => l.role !== 'Til').length < cf.target) {
    els.cfStatus.textContent = '🔥 knistert …';
    let raw = '';
    try { raw = await callProvider(provider, campfirePrompt(), [{ role: 'user', content: 'Weiter.' }], 0.85, taskBudget('chat', 700), { task: 'chat' }); }
    catch (e) { els.cfStatus.textContent = 'Fehler: ' + e.message; cf.running = false; break; }
    const got = String(raw).split('\n').map(l => l.match(/^\s*\**\s*([^:*\n]{1,40}?)\s*\**\s*:\s*(.+)$/)).filter(Boolean)
      .map(m => ({ role: matchSpeakerName(m[1], names), text: m[2].trim() })).filter(x => x.role && x.text);
    if (!got.length) continue;
    const zeigen = ln => { cf.lines.push(ln); cfAddLine(ln.role, ln.text); els.cfStatus.textContent = ''; };
    for (const ln of got) {
      // 4.99: Handlungen in Klammern (mehr als zwei Wörter) nicht mitsprechen
      ln.text = ln.text.replace(/\[([^\]]+)\]\s*/g, (all, x) => x.trim().split(/\s+/).length > 2 ? '' : all).trim();
    }
    const L = got.filter(ln => ln.text);
    if (!cf.read) await speakLines(L, () => cf.running && !cf.read, zeigen);
    for (const ln of L) if (cf.running && cf.read && !cf.lines.includes(ln)) { zeigen(ln); await new Promise(r => setTimeout(r, 900 + ln.text.length * 25)); }
  }
  if (!cf.ended && cf.lines.length) finishCampfire();
}
async function finishCampfire() {
  if (cf.ended) return;
  cf.ended = true; cf.running = false;
  try { interruptPlayback(); } catch (e) { quietErr(e); }
  els.cfStatus.textContent = 'Das Feuer glimmt aus - die Figuren merken sich den Abend …';
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  const transcript = cf.lines.map(l => `${l.role}: ${l.text}`).join('\n');
  const sys = `Hier ist ein Gespräch am Lagerfeuer zwischen diesen Figuren: ${cf.cast.map(c => c.name).join(', ')} (Til hat zugehört).
Beschreibungen (dürfen NICHT widersprochen werden):
${cf.cast.map(c => '- ' + describeCharacter(c)).join('\n')}

Gespräch:
${transcript.slice(-6000)}

Halte fest, was hängen bleibt:
1. Für jede Figur höchstens DREI kurze Gedächtnissätze (je höchstens 15 Wörter), aus ihrer Sicht in der dritten Person: was sie über sich verraten hat, über eine andere erfahren hat, was sie über Til gelernt hat oder was sie sich für das nächste Mal mit ihm vorgenommen hat (z. B. „Will Til beim nächsten Mal länger an der Kante halten - wie Margot."). Nur, was im Gespräch wirklich vorkam und zur Beschreibung passt.
2. Für Paare, zwischen denen sich etwas getan hat, ein Satz, wie sie jetzt zueinander stehen - Rivalität, Bündnis, Eifersucht, Flirt, Schwärmerei, Affäre, Plan (z. B. „Verbündet: wollen Til beim nächsten Mal gemeinsam überraschen." oder „Haben nach dem Feuer zusammen die Nacht verbracht - Mara tut so, als wäre nichts."). Dazu "art", wenn eine davon passt: ${REL_KINDS.join(', ')}.
Antworte NUR als JSON: {"memories": {"Name": ["...", "..."]}, "relations": [{"a": "Name", "b": "Name", "art": "...", "text": "..."}]}`;
  // 4.95: Das Ausgehen-Lassen hing (Entwurfsmodell darf sonst bis zu 5 Minuten brauchen, ohne Meldung). Jetzt höchstens 40 s,
  // danach ein zweiter Versuch mit dem schnellen Modell - und alles steht im Protokoll.
  logEvent('msg', { role: 'system', text: `🔥 Feuer ausgehen lassen: ${cf.lines.length} Zeilen, die Figuren merken sich den Abend …` });
  const t0 = Date.now();
  const ask = (opts, ms) => Promise.race([
    callProvider(provider, sys, [{ role: 'user', content: 'Gib das JSON zurück.' }], 0.4, taskBudget('draft', 900), opts).then(x => parseJsonLoose(x)),
    new Promise((_, rej) => setTimeout(() => rej(new Error('keine Antwort nach ' + Math.round(ms / 1000) + ' s')), ms))]);
  let j = null;
  try { j = await ask({ task: 'draft' }, 40000); } catch (e) { logEvent('msg', { role: 'system', text: '🔥 Merken: erster Versuch ohne Ergebnis (' + e.message + ') - versuche es mit dem schnellen Modell' }); }
  if (!j || !j.memories) {
    const fast = (typeof taskModelName === 'function' && taskModelName('motion')) || '';
    els.cfStatus.textContent = 'Das Feuer glimmt aus - noch ein Versuch …';
    try { j = await ask(Object.assign({ task: 'draft' }, fast ? { model: fast } : {}), 30000); } catch (e) { logEvent('msg', { role: 'system', text: '🔥 Merken: auch der zweite Versuch ging nicht (' + e.message + ')' }); quietErr(e); }
  }
  const date = new Date().toLocaleDateString('de-DE');
  const summary = [];
  if (j && j.memories) Object.entries(j.memories).forEach(([name, list]) => {
    const n = matchSpeakerName(name, cf.cast.map(c => c.name)); const f = n && figureByName(n);
    const items = (Array.isArray(list) ? list : [list]).map(x => String(x).trim()).filter(Boolean).slice(0, 3);
    if (f && items.length) { appendFigureMemory(f.id, items.map(x => `${date} 🔥 ${x}`)); summary.push(`<b>${esc(n.split(' ')[0])}</b> merkt sich: ${items.map(esc).join(' · ')}`); }
  });
  const cfRelNew = [];
  if (j && Array.isArray(j.relations)) {
    const R = relations();
    j.relations.slice(0, 10).forEach(r => {
      const names = cf.cast.map(c => c.name);
      const a = matchSpeakerName(r.a, names), b = matchSpeakerName(r.b, names);
      const fa = a && (figureByName(a)), fb = b && figureByName(b);
      if (a && b && a !== b && r.text && fa && fb) { const old = relGet(fa, fb) || {}; delete R[relKey(a, b)]; cfRelNew.push(`${a.split(' ')[0]} & ${b.split(' ')[0]}: ${String(r.text).slice(0, 160)}`); R[relKey(fa.id, fb.id)] = { kind: REL_KINDS.includes(r.art) ? r.art : (old.kind || ''), text: (old.by === 'du' && old.text ? old.text + ' · Zuletzt: ' : '') + String(r.text).slice(0, 200), by: old.by || 'Lagerfeuer', t: Date.now() }; summary.push(`💞 ${esc(a.split(' ')[0])} & ${esc(b.split(' ')[0])}: ${esc(r.text)}`); }
    });
    safeSet('companion_relations', JSON.stringify(R));
  }
  try { const L = JSON.parse(localStorage.getItem('companion_fireLog') || '[]'); L.push({ t: Date.now(), cast: cf.cast.map(c => c.name), topic: cf.topic, n: cf.lines.length, rels: cfRelNew, summary: summary.map(x => x.replace(/<[^>]+>/g, '')) }); safeSet('companion_fireLog', JSON.stringify(L.slice(-30))); } catch (e) { quietErr(e); }
  logEvent('msg', { role: 'system', text: `🔥 Feuer ist aus (${Math.round((Date.now() - t0) / 100) / 10} s): ${summary.length ? summary.map(x => x.replace(/<[^>]+>/g, '')).join(' | ') : 'nichts gemerkt'}${cfRelNew.length ? ' · Beziehungen: ' + cfRelNew.join(' | ') : ''}` });
  els.cfStatus.textContent = 'Das Feuer ist aus.';
  els.cfSummary.innerHTML = summary.length ? summary.map(x => `<div style="margin:6px 0;">${x}</div>`).join('') : '<p class="hint">Diesmal ist nichts Besonderes hängen geblieben.</p>';
  restoreCampfireCast();
}
function restoreCampfireCast() {
  if (cf.origCast) { characters = cf.origCast; cf.origCast = null; saveCharacters(); }
  try { setAmbience(null); } catch (e) { quietErr(e); }
}

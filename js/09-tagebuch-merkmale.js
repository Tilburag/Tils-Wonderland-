// ======================= TAGEBUCH =======================
function diaries() { try { return JSON.parse(localStorage.getItem('companion_diary') || '{}'); } catch (e) { return {}; } }
async function writeDiaries(snapshot, force) {
  if (typeof testConvOn === 'function' && testConvOn()) return 0;   // 5.05: Testgespräch
  // 4.39: Tagebuch abgeschaltet - die Figuren lernen stattdessen nach jeder Begegnung selbst (siehe „lernt" beim Merken)
  if (true) return 0;
  try { if (cpPrivate()) return 0; } catch (e) { quietErr(e); }
  const msgs = (snapshot || history).filter(m => typeof m.content === 'string');
  const sig = msgs.length + ':' + (msgs[msgs.length - 1] || {}).content?.slice(0, 40);
  if (!force && (msgs.filter(m => m.role === 'assistant').length < 4 || localStorage.getItem('companion_diarySig') === sig)) return;
  const cast = characters.filter(c => !c.isUser && !c.isNarrator && c.figureId);
  if (!cast.length) return;
  safeSet('companion_diarySig', sig);
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  const text = msgs.slice(-24).map(m => (m.role === 'user' ? 'Til: ' : '') + String(m.content).replace(/<<[^>]*>>/g, '')).join('\n').slice(-6000);
  const sys = `Nach einem Treffen mit Til schreibt jede dieser Figuren ein paar Zeilen in ihr privates Tagebuch - in ihrer eigenen Stimme, Ich-Form, ehrlich, mit Gefühlen, kleinen Geheimnissen und Gedanken über Til und die anderen. Erwachsene, erotisch darf es sein.
Figuren:
${cast.map(c => '- ' + describeCharacter(c)).join('\n')}

Was passiert ist:
${text}

Für jede Figur: "entry" = 3 bis 5 Sätze Tagebuch; "memory" = EIN kurzer Satz (höchstens 15 Wörter, dritte Person), was sie sich daraus merkt.
Antworte NUR als JSON: {"Name": {"entry": "...", "memory": "..."}}`;
  try {
    const j = parseJsonLoose(await callProvider(provider, sys, [{ role: 'user', content: 'Gib das JSON zurück.' }], 0.9, taskBudget('draft', 1400), { task: 'draft' }));
    if (!j) return;
    const D = diaries(); const date = new Date().toLocaleDateString('de-DE'); let n = 0;
    Object.entries(j).forEach(([name, val]) => {
      const nm = matchSpeakerName(name, cast.map(c => c.name)); const c = nm && cast.find(x => x.name === nm);
      if (!c || !val || !val.entry) return;
      (D[c.figureId] = D[c.figureId] || []).push({ t: Date.now(), text: String(val.entry).slice(0, 900) });
      D[c.figureId] = D[c.figureId].slice(-40);
      if (val.memory) appendFigureMemory(c.figureId, [`${date} 📖 ${String(val.memory).slice(0, 160)}`]);
      n++;
    });
    safeSet('companion_diary', JSON.stringify(D));
    if (n) logEvent('msg', { role: 'system', text: `Tagebuch: ${n} Einträge geschrieben.` });
    return n;
  } catch (e) { return 0; }
}
function renderDiary(host, figure) {
  const list = (diaries()[figure.id] || []).slice().reverse();
  if (!list.length) { host.innerHTML = ''; return; }
  host.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:baseline; margin:18px 0 8px;"><span style="font-size:11px; letter-spacing:0.12em; text-transform:uppercase; color:var(--gold);">Tagebuch</span><span style="font-size:12px; color:var(--text-dim);">${list.length} Einträge</span></div>`
    + list.slice(0, 3).map(e => `<div style="padding:10px 12px; border-radius:14px; background:var(--bg); border:1px solid var(--line); margin-bottom:6px;"><div style="font-size:11.5px; color:var(--text-dim);">${new Date(e.t).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' })}</div><div style="font-family:var(--font-display); font-size:17px; line-height:1.45; font-style:italic;">${esc(e.text)}</div></div>`).join('')
    + (list.length > 3 ? `<details><summary style="cursor:pointer; font-size:13px; color:var(--text-dim);">Ältere Einträge</summary>${list.slice(3).map(e => `<div style="padding:8px 0; border-top:1px solid var(--line);"><div style="font-size:11.5px; color:var(--text-dim);">${new Date(e.t).toLocaleDateString('de-DE')}</div><div style="font-size:14px; line-height:1.45;">${esc(e.text)}</div></div>`).join('')}</details>` : '');
}

// ======================= WOCHEN-RÜCKBLICK =======================
function weekKey(d) { d = new Date(d); const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return t.getUTCFullYear() + '-' + Math.ceil(((t - y) / 86400000 + 1) / 7); }
function recapDue() {
  const last = localStorage.getItem('companion_recapWeek');
  const now = new Date();
  if (last === weekKey(now)) return false;
  const since = Date.now() - 7 * 86400000;
  const any = (hrLogLoad().sessions || []).some(S => S.start > since) || Object.values(diaries()).some(l => l.some(e => e.t > since)) || JSON.parse(localStorage.getItem('companion_fireLog') || '[]').some(x => x.t > since);
  return any && (now.getDay() === 0 || !last);
}
// Wer war dabei, wer hat ihn zum Höhepunkt gebracht, was ist zwischen den Figuren passiert - aus Höhepunkten und Gedächtnis der Woche
function weekStoryFacts(since) {
  const out = [];
  try {
    const O = orgasmLog().filter(o => o.t > since);
    if (O.length) out.push('Seine Höhepunkte diese Woche (wer dabei war und wie es dazu kam): ' + O.slice(-5).map(o => `${new Date(o.t).toLocaleDateString('de-DE', { weekday: 'long' })}: mit ${(o.cast || []).join(' & ') || '?'}${o.edges ? ', vorher ' + o.edges + '× kurz davor' : ''}${o.how ? ' - „…' + String(o.how).slice(-160) + '"' : ''}`).join(' | '));
    const cutoff = new Date(since); const lines = [], seen = {};
    figureArchive.forEach(f => { const v = latestVersion(f); if (!v || v.isUser || v.isNarrator) return;
      (figureMemory(f.id) || '').split('\n').forEach(l => { const m = l.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})\s*(.*)$/); if (!m) return; const d = new Date(+m[3], +m[2] - 1, +m[1]); if (d >= new Date(cutoff.getFullYear(), cutoff.getMonth(), cutoff.getDate())) { seen[v.name] = (seen[v.name] || 0) + 1; lines.push(`${v.name}: ${m[4].replace(/^[^\wÄÖÜäöü]+/, '').slice(0, 120)}`); } }); });
    if (Object.keys(seen).length) out.push('Wer diese Woche mit ihm zusammen war (Anzahl Erinnerungen): ' + Object.entries(seen).sort((a, b) => b[1] - a[1]).map(([n, c]) => n + ' ' + c).join(', '));
    if (lines.length) out.push('Was die Figuren sich gemerkt haben: ' + lines.slice(-12).join(' | '));
    const R = relations(); const rl = Object.values(R).filter(x => x && x.t && x.t > since).slice(-6).map(x => `${x.a || ''} & ${x.b || ''}: ${x.text || x.kind || ''}`).filter(x => x.length > 6);
    if (rl.length) out.push('Zwischen den Figuren: ' + rl.join(' | '));
  } catch (e) { quietErr(e); }
  return out;
}
function weekFacts() {
  const since = Date.now() - 7 * 86400000;
  const S = (hrLogLoad().sessions || []).filter(x => x.start > since);
  const mins = Math.round(S.reduce((a, x) => a + (x.rows[x.rows.length - 1][0] - x.rows[0][0]) / 60, 0));
  const edges = S.reduce((a, x) => a + (x.events || []).filter(e => e.type === 'edge').length, 0);
  const comes = S.reduce((a, x) => a + (x.events || []).filter(e => e.type === 'came').length, 0);
  const maxHr = S.length ? Math.max(...S.map(x => Math.max(...x.rows.map(r => r[1])))) : null;
  const org = orgasmLog().filter(o => o.t > since && o.intensity);
  const D = diaries(); const diaryLines = [];
  Object.entries(D).forEach(([fid, l]) => l.filter(e => e.t > since).slice(-1).forEach(e => { const v = latestVersion(figureArchive.find(f => f.id === fid) || { versions: [] }); if (v) diaryLines.push(`${v.name} schrieb: ${e.text.slice(0, 200)}`); }));
  const fires = JSON.parse(localStorage.getItem('companion_fireLog') || '[]').filter(x => x.t > since);
  const r = gameRecords();
  return [
    S.length ? `${S.length} Sitzungen mit Pulsgurt, zusammen ${mins} Minuten, ${edges} Mal kurz davor, ${comes} Mal gekommen, höchster Puls ${maxHr}.` : 'Keine Sitzung mit Pulsgurt.',
    org.length ? `Höhepunkte bewertet: im Schnitt ${(org.reduce((a, o) => a + o.intensity, 0) / org.length).toFixed(1)} von 4.` : '',
    Object.keys(r.duelWins || {}).length ? 'Duell-Siege insgesamt: ' + Object.entries(r.duelWins).map(([n, c]) => n.split(' ')[0] + ' ' + c).join(', ') : '',
    fires.length ? 'Lagerfeuer: ' + fires.map(x => (x.summary || []).slice(0, 3).join(' / ')).join(' | ') : '',
    diaryLines.length ? 'Aus den Tagebüchern: ' + diaryLines.join(' | ') : '',
    ...weekStoryFacts(since),
  ].filter(Boolean).join('\n');
}
async function makeRecap() {
  const fid = els.recapFigure.value; const f = figureArchive.find(x => x.id === fid);
  if (!f) return null;
  // Schon für diese Woche und diese Figur aufgenommen: dieselbe Nachricht noch einmal, statt eine neue zu erzeugen
  try { const L0 = JSON.parse(localStorage.getItem('companion_recaps') || '[]'); const last = L0[L0.length - 1]; if (last && last.q === 2 && last.week === weekKey(new Date()) && last.fid === fid) return { c: characterFromVersion(f), text: last.text }; } catch (e) { quietErr(e); }
  safeSet('companion_recapFigure', fid);
  const c = characterFromVersion(f);
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  // 4.43: Der Rückblick war ein einziger Wortschwall - Regieanweisung am Anfang (*Samtige Stimme …*), ein Dutzend Figuren in einem
  // Atemzug, schiefe Wörter („LaborTierchen", „mein Müdes") und erfundene Namen. Jetzt: wenige Höhepunkte, klar erzählt, nur echte Namen.
  const names = figureArchive.map(x => latestVersion(x)).filter(v => v && !v.isUser && !v.isNarrator).map(v => v.name);
  const facts = weekFacts();
  const sys = `Du bist ${c.name}. ${describeCharacter(c)}

Du schickst Til eine kurze Sprachnachricht: dein persönlicher Rückblick auf seine Woche - wie eine gute Freundin, die frech klatscht. Es wird VORGELESEN.

SO GEHT ES:
- Wähle aus den Fakten unten die 3 bis 4 spannendsten Dinge aus (der beste Höhepunkt, eine Rivalität oder ein Bündnis zwischen Figuren, ein Rekord, etwas Lustiges) - den Rest lässt du weg. Lieber wenig, aber lebendig erzählt.
- Erzähl sie nacheinander, jedes Ding in ein, zwei Sätzen, mit deiner eigenen Meinung oder einer Stichelei dazu. Ein kurzer Einstieg, ein Ausblick oder eine Herausforderung für nächste Woche zum Schluss.
- Insgesamt 6 bis 9 Sätze, höchstens 130 Wörter. Kurze, klare Sätze - jeder ergibt für sich Sinn.
- Klares, natürliches Deutsch, wie man es spricht. Keine erfundenen oder zusammengeklebten Wörter, keine schiefen Bilder, keine Fachbegriffe.
- Nenne nur Figuren, die in den Fakten vorkommen, und schreibe ihre Namen genau so: ${names.join(', ')}. Erfinde keine Personen, Zahlen oder Ereignisse dazu.
- Höchstens zwei Zahlen. Jeden Gedanken nur einmal.
- Keine Regieanweisungen, keine Sternchen, keine Beschreibung deiner Stimme - nur das, was du sagst. Klangmarken in eckigen Klammern wie [lacht] höchstens zweimal.

Was diese Woche passiert ist:
${facts}`;
  let text = String(await callProvider(provider, sys, [{ role: 'user', content: 'Deine Sprachnachricht:' }], 0.75, taskBudget('chat', 700), { task: 'chat' })).trim();
  // Regieanweisungen (*…*) und Anführungszeichen außen herum entfernen
  text = text.replace(/\*[^*]{0,200}\*/g, ' ').replace(/^["„“»«]+|["„“»«]+$/g, '').replace(/[ \t]{2,}/g, ' ').replace(/\s+([,.!?])/g, '$1').trim();
  const L = JSON.parse(localStorage.getItem('companion_recaps') || '[]'); L.push({ t: Date.now(), by: c.name, fid, week: weekKey(new Date()), text, q: 2 }); safeSet('companion_recaps', JSON.stringify(L.slice(-20)));
  safeSet('companion_recapWeek', weekKey(new Date()));
  return { c, text };
}
// Doppelte Sätze am Ende (das Modell oder die Stimme wiederholte sich) entfernen
function dedupeSentences(text) {
  const parts = String(text || '').match(/[^.!?…]+[.!?…]+["“”»«]*\s*|[^.!?…]+$/g) || [String(text || '')]; const seen = new Set(); const out = [];
  parts.forEach(p => { const k = p.toLowerCase().replace(/[^a-zäöüß0-9]+/g, ' ').trim(); if (k.length > 12 && seen.has(k)) return; seen.add(k); out.push(p); });
  return out.join('').trim();
}
const recap = { token: 0, playing: false };
async function playRecap(speak) {
  if (recap.playing) { recap.token++; recap.playing = false; try { interruptPlayback(); } catch (e) { quietErr(e); } els.recapPlay.textContent = '▶ Anhören'; return; }   // zweiter Tipp = Stopp
  const my = ++recap.token;
  els.recapPlay.disabled = els.recapRead.disabled = true;
  els.recapText.style.display = ''; els.recapText.textContent = 'Wird aufgenommen …';
  try {
    const r = await makeRecap();
    if (!r) { els.recapText.textContent = 'Bitte eine Figur wählen.'; return; }
    r.text = dedupeSentences(r.text);
    els.recapText.textContent = stripAudioTags(r.text);
    if (speak && my === recap.token) {
      recap.playing = true; els.recapPlay.disabled = false; els.recapPlay.textContent = '■ Stopp';
      // in kurzen Stücken sprechen: lange Texte am Stück ließ die Stimme am Ende Teile wiederholen
      const pieces = splitIntoPieces(r.text, 260).map(x => (typeof x === 'string' ? x : x.text)).filter(Boolean);
      const orig = characters; characters = [r.c];
      try {
        const prep = pieces.map(() => null); const get = i => prep[i] || (prep[i] = prepareSpeech(pieces[i], r.c.name, false, { level: 0 }));
        for (let i = 0; i < pieces.length && my === recap.token; i++) { get(i); if (i + 1 < pieces.length) get(i + 1); await get(i).play(); }
      } finally { characters = orig; }
    }
  } catch (e) { els.recapText.textContent = 'Das hat nicht geklappt: ' + e.message; }
  finally { if (my === recap.token) { recap.playing = false; els.recapPlay.textContent = '▶ Anhören'; } els.recapPlay.disabled = els.recapRead.disabled = false; }
}
function renderRecapCard() {
  const due = recapDue();
  els.homeRecap.style.display = due ? '' : 'none';
  if (!due) return;
  const pool = surprisePool();
  const saved = localStorage.getItem('companion_recapFigure');
  els.recapFigure.innerHTML = pool.map(x => `<option value="${x.f.id}">${esc(x.v.name)}</option>`).join('');
  if (saved && pool.some(x => x.f.id === saved)) els.recapFigure.value = saved;
}

// ======================= PHANTOMBILD =======================
// Feste Merkmale mit dem Wortschatz, den Bildmodelle kennen. Daraus entsteht
// immer derselbe englische Satz - das macht Figuren (und dich) von Bild zu
// Bild wiedererkennbar. Maße in cm verstehen Bildmodelle nicht, relative
// Begriffe schon.
const PHANTOM_FIELDS = [
  { k: 'face', label: 'Gesichtsform', opts: [['oval face', 'oval'], ['round face', 'rund'], ['heart-shaped face', 'herzförmig'], ['square jaw face', 'kantig'], ['long narrow face', 'schmal, lang'], ['high cheekbones', 'hohe Wangenknochen']] },
  { k: 'eyes', label: 'Augenform', opts: [['almond-shaped eyes', 'mandelförmig'], ['large round eyes', 'groß, rund'], ['hooded eyes', 'mit Schlupflid'], ['upturned cat eyes', 'Katzenaugen'], ['deep-set eyes', 'tiefliegend']] },
  { k: 'eyeColor', label: 'Augenfarbe', opts: [['blue eyes', 'blau'], ['grey-blue eyes', 'graublau'], ['green eyes', 'grün'], ['hazel eyes', 'haselnuss'], ['light brown eyes', 'hellbraun'], ['dark brown eyes', 'dunkelbraun']] },
  { k: 'nose', label: 'Nase', opts: [['small button nose', 'klein, Stupsnase'], ['straight narrow nose', 'gerade, schmal'], ['slightly aquiline nose', 'leicht gebogen'], ['wide nose', 'breit']] },
  { k: 'lips', label: 'Lippen', opts: [['thin lips', 'schmal'], ['medium lips', 'mittel'], ['full lips', 'voll'], ['very full pouty lips', 'sehr voll']] },
  { k: 'hair', label: 'Haare', opts: [['long straight hair', 'lang, glatt'], ['long wavy hair', 'lang, gewellt'], ['long curly hair', 'lang, lockig'], ['shoulder-length hair', 'schulterlang'], ['bob haircut', 'Bob'], ['pixie cut', 'sehr kurz'], ['hair in a ponytail', 'Pferdeschwanz'], ['braided hair', 'geflochten']] },
  { k: 'hairColor', label: 'Haarfarbe', opts: [['platinum blonde', 'platinblond'], ['golden blonde', 'goldblond'], ['dark blonde', 'dunkelblond'], ['light brown hair', 'hellbraun'], ['chestnut brown hair', 'kastanienbraun'], ['black hair', 'schwarz'], ['auburn hair', 'kupfer'], ['fiery red hair', 'feuerrot'], ['silver hair', 'silbern']] },
  { k: 'skin', label: 'Haut', opts: [['pale porcelain skin', 'sehr hell'], ['fair skin', 'hell'], ['olive skin', 'oliv'], ['sun-tanned skin', 'gebräunt'], ['brown skin', 'braun'], ['dark skin', 'dunkel']] },
  { k: 'height', label: 'Größe', opts: [['petite', 'zierlich, klein'], ['average height', 'mittelgroß'], ['tall', 'groß'], ['very tall', 'sehr groß']] },
  { k: 'body', label: 'Figur', opts: [['slim body', 'schlank'], ['slender toned body', 'schlank, trainiert'], ['athletic fit body', 'sportlich'], ['curvy body', 'kurvig'], ['voluptuous hourglass figure', 'üppig, Sanduhr'], ['soft thick body', 'weich, kräftig'], ['muscular body', 'muskulös']] },
  { k: 'breasts', label: 'Brust (Größe)', female: true, opts: [['small breasts', 'klein'], ['medium breasts', 'mittel'], ['large breasts', 'groß'], ['very large breasts', 'sehr groß']] },
  { k: 'breastShape', label: 'Brust (Form)', female: true, opts: [['perky breasts', 'straff, hoch'], ['round full breasts', 'rund, voll'], ['natural teardrop-shaped breasts', 'natürlich, tropfenförmig'], ['wide-set breasts', 'weit auseinander'], ['small puffy nipples', 'kleine Brustwarzen'], ['large areolas', 'große Vorhöfe']] },
  { k: 'hips', label: 'Hüfte', opts: [['narrow hips', 'schmal'], ['medium hips', 'mittel'], ['wide hips', 'breit'], ['very wide curvy hips', 'sehr breit']] },
  { k: 'butt', label: 'Po', opts: [['small firm butt', 'klein, fest'], ['round butt', 'rund'], ['big round butt', 'groß, rund'], ['bubble butt', 'sehr rund, prall']] },
  { k: 'marks', label: 'Besonderheit', opts: [['freckles', 'Sommersprossen'], ['beauty mark on the cheek', 'Muttermal'], ['small tattoo on the shoulder', 'kleines Tattoo'], ['sleeve tattoo', 'tätowierter Arm'], ['navel piercing', 'Bauchnabelpiercing'], ['glasses', 'Brille']] },
];
const INTIM_FIELDS = [
  { k: 'length', label: 'Länge (relativ)', opts: [['small penis', 'eher klein'], ['average-sized penis', 'durchschnittlich'], ['above-average penis', 'über dem Durchschnitt'], ['large penis', 'groß'], ['very large penis', 'sehr groß']] },
  { k: 'girth', label: 'Dicke', opts: [['slim shaft', 'schlank'], ['average girth', 'durchschnittlich'], ['thick shaft', 'dick'], ['very thick shaft', 'sehr dick']] },
  { k: 'shape', label: 'Form', opts: [['straight', 'gerade'], ['slightly curved upward', 'leicht nach oben'], ['slightly curved to the left', 'leicht nach links'], ['slightly curved to the right', 'leicht nach rechts'], ['slightly curved downward', 'leicht nach unten']] },
  { k: 'cut', label: 'Beschnitten', opts: [['circumcised', 'ja'], ['uncircumcised with foreskin', 'nein']] },
  { k: 'glans', label: 'Eichel', opts: [['small glans', 'klein'], ['average glans', 'mittel'], ['large prominent glans', 'groß, ausgeprägt'], ['mushroom-shaped glans', 'pilzförmig']] },
  { k: 'veins', label: 'Adern', opts: [['smooth, barely visible veins', 'kaum sichtbar'], ['visible veins', 'sichtbar'], ['prominent veins', 'deutlich']] },
  { k: 'balls', label: 'Hoden', opts: [['tight small testicles', 'klein, eng'], ['average testicles', 'mittel'], ['large hanging testicles', 'groß, hängend']] },
  { k: 'hair', label: 'Behaarung', opts: [['fully shaved', 'rasiert'], ['neatly trimmed pubic hair', 'getrimmt'], ['natural pubic hair', 'natürlich'], ['dense natural pubic hair', 'kräftig']] },
  { k: 'tone', label: 'Hautton dort', opts: [['same skin tone as body', 'wie der Körper'], ['slightly darker skin tone', 'etwas dunkler'], ['pinkish skin tone', 'rosiger']] },
];
function phantomPhrase(fields, defs) {
  return defs.map(d => fields && fields[d.k]).filter(Boolean).join(', ');
}
// Die schrittweise verfeinerte Beschreibung (aus mehreren Ansichten) ist
// genauer als die Stichwörter - sie hat Vorrang, die Stichwörter sind Ersatz.
// 2.54: Die Intim-Beschreibung ist komplett entfernt - sie kam auf den Bildern
// nicht zuverlässig heraus. Es wird nichts mehr davon verwendet oder gespeichert.
function intimatePhrase(c) { return ''; }


// Eine Auswahl-Tabelle für den Editor

function phantomPrefs() { try { return JSON.parse(localStorage.getItem('companion_phantomPrefs') || '{}'); } catch (e) { return {}; } }
function phantomMode() { return localStorage.getItem('companion_phantomMode') || 'prefs'; }
function renderConfigurator() {
  const host = document.getElementById('cfgFields'); if (!host) return;
  const P = phantomPrefs();
  host.innerHTML = '';
  PHANTOM_FIELDS.filter(d => d.k !== 'marks').forEach(d => {
    const wrap = document.createElement('div'); wrap.style.cssText = 'margin:10px 0 0;';
    wrap.innerHTML = `<div style="font-size:13px; color:var(--text-dim); margin-bottom:4px;">${esc(d.label)}</div>`;
    const chips = document.createElement('div'); chips.style.cssText = 'display:flex; flex-wrap:wrap; gap:6px;';
    d.opts.forEach(([en, de]) => {
      const b = document.createElement('button'); b.type = 'button';
      const on = (P[d.k] || []).includes(en);
      b.className = on ? 'btn-primary' : 'btn-secondary';
      b.style.cssText = 'width:auto; height:32px; padding:0 12px; font-size:12.5px;';
      b.textContent = de;
      b.onclick = () => { const Q = phantomPrefs(); const arr = new Set(Q[d.k] || []); arr.has(en) ? arr.delete(en) : arr.add(en); Q[d.k] = [...arr]; if (!Q[d.k].length) delete Q[d.k]; safeSet('companion_phantomPrefs', JSON.stringify(Q)); renderConfigurator(); };
      chips.appendChild(b);
    });
    wrap.appendChild(chips); host.appendChild(wrap);
  });
}
// ---------- Automatisch: Merkmale aus Porträt oder Beschreibung ----------
// Du füllst nichts aus. Gibt es ein Porträt, liest das Bildverstehen die
// Merkmale daraus (so sieht sie tatsächlich aus); sonst ordnet das Textmodell
// die Aussehens-Beschreibung den festen Begriffen zu.
async function phantomFromText(v) {
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  const sys = `Ordne diese Beschreibung einer erwachsenen Person festen Merkmalen zu - je Feld GENAU EINE der erlaubten Optionen (wörtlich) oder weglassen, wenn die Beschreibung dazu nichts sagt. Nichts erfinden.
Geschlecht: ${v.gender || '?'}
Aussehen:
${v.appearance || ''}
${optionsList(PHANTOM_FIELDS)}
Antworte NUR als JSON-Objekt.`;
  const j = parseJsonLoose(await callProvider(provider, sys, [{ role: 'user', content: 'Gib das JSON zurück.' }], 0.1, taskBudget('draft', 500), { task: 'draft' })) || {};
  const out = {};
  PHANTOM_FIELDS.forEach(d => { if (d.opts.some(o => o[0] === j[d.k])) out[d.k] = j[d.k]; });
  return out;
}
const autoPhantomBusy = new Set();
async function autoPhantom(figureId, why) {
  if (autoPhantomBusy.has(figureId)) return;
  const f = figureArchive.find(x => x.id === figureId); const v = f && latestVersion(f);
  if (!v || v.isUser || v.isNarrator) return;
  autoPhantomBusy.add(figureId);
  try {
    let ph = {};
    // Gibt es ein Profilbild, gilt nur das Bild - Text und Bild gemischt
    // ergab widersprüchliche Merkmale (Text braun, Bild blond).
    if (v.imageKey) {
      try { const u = await loadFullImage(v.imageKey); if (u) ph = await phantomFromImage(u, PHANTOM_FIELDS, 'Porträt der Figur'); } catch (e) { quietErr(e); }
    }
    if (!Object.keys(ph).length && (v.appearance || '').trim()) { try { ph = await phantomFromText(v); } catch (e) { quietErr(e); } }
    if (Object.keys(ph).length) {
      const cur = latestVersion(f); cur.phantom = ph; saveArchive();
      logEvent('msg', { role: 'system', text: `Bild-Merkmale für ${v.name} automatisch erkannt (${why}): ${phantomPhrase(ph, PHANTOM_FIELDS)}` });
      try { if (figuresOpen) renderFigureList(); } catch (e) { quietErr(e); }
    }
  } finally { autoPhantomBusy.delete(figureId); }
}


// Bildverstehen füllt das Formular statt frei zu formulieren
async function phantomFromImage(img, defs, kind) {
  const many = await Promise.all((Array.isArray(img) ? img : [img]).map(u => asDataUrl(u, 1024)));
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  const sys = `Du bekommst ${many.length > 1 ? many.length + ' Bilder derselben Person aus verschiedenen Blickwinkeln' : 'ein Bild'} (${kind}). ${many.length > 1 ? 'Nutze alle Ansichten zusammen (von vorn, von der Seite, von oben/unten), um jedes Merkmal möglichst sicher zu bestimmen. ' : ''}Fülle dieses Merkmalsformular aus - wähle je Feld GENAU EINE der erlaubten Optionen (wörtlich, englisch) oder lass das Feld weg, wenn es nicht sichtbar ist. Keine Wertung.
${defs.map(d => `"${d.k}": ${d.opts.map(o => '"' + o[0] + '"').join(' | ')}`).join('\n')}
Antworte NUR als JSON-Objekt, z. B. {"${defs[0].k}": "${defs[0].opts[1][0]}"}.`;
  const raw = await callProvider(provider, sys, [{ role: 'user', content: many.length > 1 ? 'Hier die Bilder.' : 'Hier das Bild.', images: many }], 0.1, taskBudget('vision', 500), { task: 'vision' });
  const j = parseJsonLoose(raw) || {};
  const out = {};
  defs.forEach(d => { const v = j[d.k]; if (v && d.opts.some(o => o[0] === v)) out[d.k] = v; });
  if (!Object.keys(out).length) throw new Error('Das Modell hat das Formular nicht ausgefüllt (sieht es Bilder? Einstellungen → Modelle je Aufgabe → „Bilder verstehen").');
  return out;
}

// ======================= HOCHAUFLÖSENDE PORTRÄTS =======================
// In der Liste lag bisher nur ein Vorschaubild (192 px). Für Karten und
// große Ansichten wird jetzt das gespeicherte Original nachgeladen.
const hiResCache = new Map();
async function hiResUrl(v) {
  if (!v || !v.imageKey) return v && v.image || '';
  if (hiResCache.has(v.imageKey)) return hiResCache.get(v.imageKey);
  const u = await loadFullImage(v.imageKey).catch(() => null);
  const url = u || v.image || '';
  if (u) hiResCache.set(v.imageKey, url);
  return url;
}
function upgradeImg(img, v) { if (!img || !v || !v.imageKey) return; hiResUrl(v).then(u => { if (u) img.src = u; }); }

// Charakter schärfen: aus allem, was über die Figur bekannt ist, einen kräftigen, eigenen Kern schreiben (überschreibt den alten)
async function sharpenCharacter(c, hint) {
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  let mem = ''; try { mem = figureMemory(c.figureId); } catch (e) { quietErr(e); }
  const sys = `Hier ist eine Figur aus einem erotischen Rollenspiel zwischen Erwachsenen (alle volljährig, alles einvernehmlich). Schreibe ihr einen KRÄFTIGEN, UNVERWECHSELBAREN Charakterkern, der zu allem Bisherigen passt und sie deutlich von anderen Figuren abhebt - keine Allerweltsfigur, keine Floskeln.${hint ? '\nRICHTUNG: ' + hint : ''}
${describeCharacter(Object.assign({}, c, { core: '' }))}
${mem ? 'Was sie mit Til schon erlebt hat:\n' + mem.slice(0, 1500) : ''}
${(() => { const o = figureArchive.map(f => latestVersion(f)).filter(v => v && !v.isUser && !v.isNarrator && v.name !== c.name && (v.core || '').trim()).slice(0, 8).map(v => `- ${v.name}: ${(v.core.match(/Motiv:[^\n]*/) || [''])[0]} ${(v.core.match(/Eigenheiten:[^\n]*/) || [''])[0]}`.slice(0, 220)); return o.length ? 'SO SIND DIE ANDEREN FIGUREN - sie soll sich deutlich davon unterscheiden (anderes Motiv, andere Eigenheiten, anderer Ton):\n' + o.join('\n') : ''; })()}

Gib NUR Zeilen in genau diesem Format zurück (deutsch, je 1-2 Sätze):
Motiv: …
Eigenheiten: …; …; …
Sprechweise: …
Was sie von Til will: …
Vorlieben und Fetische: … (was sie besonders reizt - z. B. Kontrolle, Fesseln, Peitsche, Rollenspiel, Öl, Zuschauen, Langsamkeit - und was sie mit Til einmal ausprobieren möchte; zu ihr passend, einvernehmlich)
Wie sie die Geschichte lenkt: … (mit Spannungsbogen: sie baut auf, probiert Neues behutsam aus, steigert erst später)
Wiederkehrende Motive: …
Innere Spannung: …`;
  const out = String(await callProvider(provider, sys, [{ role: 'user', content: 'Schreibe den Charakterkern.' }], 0.85, taskBudget('draft', 900), { task: 'draft' }) || '').trim();
  const lines = out.split('\n').map(l => l.trim()).filter(l => /^(Motiv|Eigenheiten|Sprechweise|Was sie von Til will|Vorlieben und Fetische|Wie sie die Geschichte lenkt|Wiederkehrende Motive|Innere Spannung)\s*:/i.test(l));
  if (lines.length < 4) throw new Error('Keine brauchbare Antwort vom Modell');
  return lines.join('\n').slice(0, 2000);
}
// ======================= FIGUR AUF AKTUELLEN STAND =======================
function optionsList(defs) { return defs.map(d => `"${d.k}": ${d.opts.map(o => '"' + o[0] + '"').join(' | ')}`).join('\n'); }
async function upgradeFigure(figure, quiet, sameVersion) {
  const v = latestVersion(figure); if (!v || v.isUser) return null;
  const c = characterFromVersion(figure);
  const missing = [];
  if (!v.isNarrator && (!v.phantom || !Object.keys(v.phantom).length)) { setTimeout(() => autoPhantom(figure.id, 'Aktualisierung'), 0); }
  if (!v.isNarrator && (v.signature || '').trim().length < 40) missing.push('signature');   // fehlt oder zu dünn
  if (!(v.styleExamples || '').trim()) missing.push('styleExamples');
  if (!(v.voiceDescription || '').trim()) missing.push('voiceDescription');
  if (!v.isNarrator && !(v.core || '').trim()) missing.push('core');
  if (!missing.length) return { name: v.name, changed: [] };
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  const sys = `Hier ist eine Figur aus einem erotischen Rollenspiel zwischen Erwachsenen. Ergänze NUR die fehlenden Felder, passend zu allem, was schon da ist - nichts Widersprüchliches erfinden.
${describeCharacter(c)}
Aussehen: ${v.appearance || '(keins)'}

Fehlend: ${missing.join(', ')}
- "signature": ihr Markenzeichen (Signature Move) - eine konkrete, frech-sinnliche Handlung, die sie im intimen Zusammenspiel MIT Til tut, mit ihrem typischen kurzen Satz dabei und einem Rhythmus, den man am Gerät spürt; unverwechselbar, aus ihren Vorlieben abgeleitet (1-2 Sätze).
- "styleExamples": drei bis vier typische Sätze von ihr, je eine Zeile, in ihrer Sprechweise.
- "voiceDescription": englische Stimmbeschreibung für ElevenLabs Voice Design (Alter, Akzent, Klangfarbe, Ausdruck; 1-2 Sätze).
- "core": ihr Charakterkern als kurze Zeilen: Motiv (was sie antreibt); Eigenheiten (2-3 unverwechselbare Angewohnheiten); Sprechweise (Wortwahl, Rhythmus, Lieblingswörter); Was sie von Til will; Vorlieben und Fetische (was sie besonders reizt und mit Til einmal ausprobieren möchte); Wie sie die Geschichte lenkt (welche Wendungen sie anstößt); Wiederkehrende Motive (Rituale, Spiele, Sätze); Innere Spannung (was sie reizt oder unsicher macht). Kräftig und eigen, nicht beliebig - eine erwachsene Figur, alles einvernehmlich.
- "phantom": Objekt mit Merkmalen, je Feld genau eine der erlaubten Optionen oder weglassen, wenn das Aussehen nichts dazu sagt:
${optionsList(PHANTOM_FIELDS)}
Antworte NUR als JSON mit genau den fehlenden Schlüsseln.`;
  const j = parseJsonLoose(await callProvider(provider, sys, [{ role: 'user', content: 'Gib das JSON zurück.' }], 0.6, taskBudget('draft', 1200), { task: 'draft' })) || {};
  Object.assign(c, characterFromVersion(figure));   // 5.48: Stand von jetzt - was während der Antwort dazukam (Bild, Stimme, deine Änderung), bleibt
  const changed = [];
  if (missing.includes('phantom')) {
    let ph = {};
    if (j.phantom && typeof j.phantom === 'object') PHANTOM_FIELDS.forEach(d => { if (d.opts.some(o => o[0] === j.phantom[d.k])) ph[d.k] = j.phantom[d.k]; });
    // Gibt es ein Porträt, ist das Bild die bessere Quelle
    try { if (v.imageKey) { const u = await loadFullImage(v.imageKey); if (u) ph = Object.assign(ph, await phantomFromImage(u, PHANTOM_FIELDS, 'Porträt der Figur')); } } catch (e) { quietErr(e); }
    if (Object.keys(ph).length) { c.phantom = ph; changed.push('Phantombild'); }
  }
  if (missing.includes('signature') && j.signature) { c.signature = String(j.signature).slice(0, 400); changed.push('Markenzeichen'); }
  if (missing.includes('styleExamples') && j.styleExamples) { c.styleExamples = (Array.isArray(j.styleExamples) ? j.styleExamples.join('\n') : String(j.styleExamples)).slice(0, 1200); changed.push('Tonfall-Beispiele'); }
  if (missing.includes('core') && j.core) { c.core = (typeof j.core === 'object' ? Object.entries(j.core).map(([k, x]) => k + ': ' + (Array.isArray(x) ? x.join('; ') : x)).join('\n') : String(j.core)).slice(0, 2000); changed.push('Charakterkern'); }
  if (missing.includes('voiceDescription') && j.voiceDescription) { c.voiceDescription = String(j.voiceDescription).slice(0, 500); changed.push('Stimmbeschreibung'); }
  if (changed.length) { storeCharacterVersion(c, !sameVersion); saveArchive(); }
  return { name: v.name, changed };
}
// 4.39: Neue Figur aus deiner Beschreibung ganz fertig machen - Charakterkern, Markenzeichen samt Bewegung am Gerät
async function finishNewFigure(figId) {
  try {
    const f = getFigure(figId); if (!f) return;
    const r = await upgradeFigure(f, true, true);
    const v = latestVersion(f);
    if (v && (v.signature || '').trim() && !(v.sigMotion || '').trim()) {
      try { const m = await sigMotionFor(characterFromVersion(f)); if (m) { const now = latestVersion(f); now.sigMotion = String(m).slice(0, 500); if (sigMotionFor.lastWords) now.sigWords = String(sigMotionFor.lastWords).slice(0, 600); saveArchive(); } } catch (e) { quietErr(e); }
    }
    figureSpread(figId, ['signature', 'styleExamples', 'voiceDescription', 'core', 'sigMotion', 'sigWords', 'phantom']);
    try { renderFigureList(); } catch (e) { quietErr(e); }
    logEvent('msg', { role: 'system', text: `✨ ${(v || {}).name || 'Neue Figur'} ist fertig eingerichtet${r && r.changed && r.changed.length ? ': ' + r.changed.join(', ') : ''}.` });
  } catch (e) { logEvent('msg', { role: 'system', text: 'Neue Figur fertig einrichten: ' + e.message }); }
}
// Was im Archiv dazukam, auch in die laufende Besetzung und den offenen Editor - aber nur in leere Felder, nie über etwas, das du gerade schreibst
function figureSpread(figId, keys) {
  const f = getFigure(figId), v = f && latestVersion(f); if (!v) return;
  const leer = x => !x || (typeof x === 'object' && !Object.keys(x).length); let cast = false, edit = false;
  const fill = o => { let n = 0; keys.forEach(k => { if (leer(o[k]) && !leer(v[k])) { o[k] = typeof v[k] === 'object' ? JSON.parse(JSON.stringify(v[k])) : v[k]; n++; } }); return n > 0; };
  characters.forEach(ch => { if (ch.figureId === figId && fill(ch)) cast = true; });
  if (editingChar && editingChar.figureId === figId) edit = fill(editingChar);
  if (cast) { try { saveCharacters(); refreshCastViews(); } catch (e) { quietErr(e); } }
  const a = document.activeElement, tippt = a && els.charList.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
  if (edit && !tippt) { try { renderCharacters(); } catch (e) { quietErr(e); } }
}

// ======================= 5.48: PROFILBILD UND EINRICHTUNG NEUER FIGUREN =======================
// Profilbild für eine Figur ohne Bild: zuerst ein vorhandenes Porträt aus ihrer Galerie (kostet nichts), sonst aus der Beschreibung erzeugt.
// Ergebnis: 'da' (hatte schon eins), 'galerie', 'neu', '' (geht hier nicht: kein Schlüssel oder keine Beschreibung). Fehler werden geworfen.
const portraitBusy = new Map();
function needsPortrait(v) { return !!v && !v.isUser && !v.isNarrator && !v.image && !v.imageKey; }
function galleryPortrait(figId) { return galleryFor(figId).find(g => g.type === 'image' && /Porträt/.test(g.note || '')) || null; }
function hasLookText(v) { return !!((v.appearance || '').trim() || (v.notes || '').trim()); }
function autoPortrait(figId) {
  if (!portraitBusy.has(figId)) portraitBusy.set(figId, makeAutoPortrait(figId).finally(() => portraitBusy.delete(figId)));
  return portraitBusy.get(figId);
}
async function makeAutoPortrait(figId) {
  const f = getFigure(figId), v = f && latestVersion(f); if (!v || v.isUser || v.isNarrator) return '';
  if (!needsPortrait(v)) return 'da';
  let full = '', how = '';
  const g = galleryPortrait(figId);
  if (g) { try { const b = await dbGet(STORE_IMAGES, g.key); if (b) { const u = URL.createObjectURL(b); try { full = await asDataUrl(u, 1600); how = 'galerie'; } finally { URL.revokeObjectURL(u); } } } catch (e) { quietErr(e); } }
  if (!full) {
    const key = apiKeyFor('companion_apiKey_venice'), c = characterFromVersion(f);
    if (!key || !hasLookText(v) || ageIssue(c)) return '';
    try { full = await portraitFromText(c, key); }
    catch (e) { if (/^(401|402|403)\b/.test(e.message)) throw e; full = await portraitFromText(c, key); }   // einmal neu - außer bei Schlüssel oder Guthaben
    how = 'neu';
  }
  const image = await downscaleDataUrl(full, 512), stored = await storeFullImage(figId + '_' + Date.now(), full);
  if (!getFigure(figId)) { if (stored) await dbDelete(STORE_IMAGES, stored).catch(quietErr); return ''; }   // inzwischen gelöscht
  if (how === 'neu') await galleryAdd(full, 'image', [figId], 'Porträt');
  const now = latestVersion(getFigure(figId));
  if (now && needsPortrait(now)) {
    // variantKey: beim Sichern wird daraus nichts abgeleitet - deine Beschreibung bleibt maßgeblich
    now.image = image; now.imageKey = stored; now.variantKey = stored; saveArchive();
    figureSpread(figId, ['image', 'imageKey', 'variantKey']);
    logEvent('msg', { role: 'system', text: `🖼️ Profilbild für ${now.name}: ${how === 'neu' ? 'neu erzeugt' : 'aus der Galerie übernommen'}.` });
    try { if (figuresOpen) renderFigureList(); } catch (e) { quietErr(e); }
    try { if (typeof avkAutoAnime === 'function') setTimeout(() => avkAutoAnime(figId), 1500); } catch (e) { quietErr(e); }
  }
  return how;
}
// Warteliste neuer Figuren, eine nach der anderen. Sie steht im Speicher: Wird die App mittendrin geschlossen, geht es beim nächsten Start weiter.
const newFig = { busy: false, seen: new Set() };
function newFigList() { try { const m = JSON.parse(localStorage.getItem('companion_newFigs') || '{}'); return m && typeof m === 'object' ? m : {}; } catch (e) { return {}; } }
function newFigPut(id, x) { const m = newFigList(); if (x) m[id] = x; else delete m[id]; safeSet('companion_newFigs', JSON.stringify(m)); }
function queueNewFigure(id) { newFigPut(id, { n: 0 }); newFig.seen.delete(id); newFigRun(); }
// „+ Neue Figur" beginnt leer - eingerichtet wird sie, sobald du sie mit Inhalt sicherst
function newFigureSaved(id) { const x = newFigList()[id]; if (x && x.leer) queueNewFigure(id); }
async function newFigRun() {
  if (newFig.busy) return; newFig.busy = true;
  try {
    for (;;) {
      const m = newFigList(), id = Object.keys(m).find(k => !newFig.seen.has(k)); if (!id) break;
      newFig.seen.add(id);
      const v = latestVersion(getFigure(id)); if (!v || v.isUser) { newFigPut(id, null); continue; }
      if (!hasLookText(v)) { newFigPut(id, { n: 0, leer: 1 }); continue; }
      const n = (m[id].n || 0) + 1; newFigPut(id, { n });
      const ok = await setupNewFigure(id);
      if (newFig.seen.has(id) && (ok || n >= 3)) newFigPut(id, null);
    }
  } catch (e) { quietErr(e); } finally { newFig.busy = false; }
}
async function setupNewFigure(id) {
  let ok = true; const cur = () => latestVersion(getFigure(id));
  try { await ensureVoiceReady(id); } catch (e) { quietErr(e); }
  if (!cur() || cur().isNarrator) return true;
  try { await autoPortrait(id); }
  catch (e) { ok = false; const v = cur(); if (v) addMsg('system', `Profilbild für ${v.name} ging nicht (${e.message}). Beim nächsten Start versuche ich es noch einmal.`); }
  if (cur() && !Object.keys(cur().phantom || {}).length) { try { await autoPhantom(id, 'neue Figur'); } catch (e) { quietErr(e); } }
  const provider = localStorage.getItem('companion_llmProvider') || 'venice', venice = !!apiKeyFor('companion_apiKey_venice');
  if (cur() && (provider !== 'venice' || venice)) await finishNewFigure(id);
  if (cur() && (provider !== 'venice' || venice) && !ageIssue(characterFromVersion(getFigure(id))) && introStale(getFigure(id))) { try { await writeIntro(getFigure(id)); } catch (e) { quietErr(e); } }
  if (cur() && ok && venice && !portfolioImages(getFigure(id)).length) queuePortfolio(id);
  return ok;
}
setTimeout(() => { try { newFigRun(); } catch (e) { quietErr(e); } }, 20000);
// Neue Figur: fehlt die Stimmbeschreibung, wird sie geschrieben; fehlt eine
// ElevenLabs-Stimme, wird eine passende aus deinen vorhandenen gewürfelt
// (Geschlecht passend, möglichst noch nicht vergeben). Keine neue Stimme wird
// erzeugt - das bleibt der Knopf im Editor.
const voiceReadyBusy = new Set();
function voiceUsage(exceptFigId) { const m = {}; figureArchive.forEach(x => { const v = latestVersion(x); if (v && v.elevenVoice && x.id !== exceptFigId) m[v.elevenVoice] = (m[v.elevenVoice] || 0) + 1; }); return m; }
function voicePool(v) {
  const want = v.gender === 'weiblich' ? 'female' : v.gender === 'maennlich' ? 'male' : '';
  const g = vc => String(((vc.labels || {}).gender) || '').toLowerCase();
  const da = elevenVoiceCache.filter(vc => !goneVoices.has(vc.voice_id));
  const pool = da.filter(vc => !want || g(vc) === want || (!g(vc) && new RegExp(want === 'female' ? 'frau|female|woman|weib' : 'mann|male|man\\b', 'i').test((vc.name || '') + ' ' + (vc.description || ''))));
  return pool.length ? pool : da;
}
function pickVoiceFor(v, pool, figId) {
  pool = pool || voicePool(v); if (!pool.length) return null;
  const use = voiceUsage(figId), age = +v.age || 30, wantAge = age < 30 ? /young/ : age > 42 ? /middle|old|mature/ : /young|middle/;
  const score = vc => (use[vc.voice_id] || 0) * 10 - (wantAge.test(String((vc.labels || {}).age || '')) ? 1 : 0) + Math.random() * 0.5;
  return pool.slice().sort((a, b) => score(a) - score(b))[0];
}
// Gibt es im Konto eine passende Stimme, die noch niemand hat? Ohne freie Stimme bringt ein Wechsel nichts - dann wird auch nichts angemahnt.
function freeVoiceFor(v) { const use = voiceUsage(); return voicePool(v).some(x => !use[x.voice_id]); }
// Wie viele Figuren bekämen wirklich eine bessere Stimme? (keine bisher, oder doppelt und eine freie passt)
function voicesToSpread() {
  const use = voiceUsage(), seen = new Set(), taken = new Set(Object.keys(use)); let n = 0;
  figureArchive.map(latestVersion).filter(v => v && !v.isUser && !v.isNarrator).forEach(v => { if (v.elevenVoice && !seen.has(v.elevenVoice)) { seen.add(v.elevenVoice); return; } const p = voicePool(v), x = p.find(y => !taken.has(y.voice_id)); if (x) { taken.add(x.voice_id); n++; } else if (!v.elevenVoice && p.length) n++; });
  return n;
}
// Alle Figuren: doppelt vergebene Stimmen neu verteilen, damit möglichst jede anders klingt
async function spreadVoices(btn, silent) {
  if (!apiKeyFor('companion_elevenKey')) { if (!silent) showToast('Erst den ElevenLabs-Schlüssel eintragen', true); return 0; }
  if (!elevenVoiceCache.length) { try { await loadElevenVoices(true); } catch (e) { quietErr(e); } }
  if (!elevenVoiceCache.length) { showToast('Keine Stimmen im ElevenLabs-Konto gefunden', true); return; }
  const figs = figureArchive.filter(f => { const v = latestVersion(f); return v && !v.isUser && !v.isNarrator; });
  const byVoice = {}; figs.forEach(f => { const id = latestVersion(f).elevenVoice || '-'; (byVoice[id] = byVoice[id] || []).push(f); });
  const dups = Object.entries(byVoice).filter(([id, l]) => id === '-' || l.length > 1).flatMap(([id, l]) => id === '-' ? l : l.slice(1));
  if (!dups.length) { if (!silent) showToast('Jede Figur hat schon ihre eigene Stimme'); return 0; }
  if (!silent && !confirm(`${dups.length} Figuren teilen sich eine Stimme mit einer anderen (oder haben keine). Neue Stimmen aus deinem Konto verteilen - unbenutzte zuerst?`)) return;
  let n = 0;
  for (const f of dups) { const v = latestVersion(f), pick = pickVoiceFor(v, voicePool(v), f.id); if (pick && pick.voice_id !== v.elevenVoice && (!v.elevenVoice || !voiceUsage()[pick.voice_id])) { v.elevenVoice = pick.voice_id; n++; characters.forEach(ch => { if (ch.figureId === f.id) ch.elevenVoice = pick.voice_id; }); } }
  saveArchive(); try { saveCharacters(); } catch (e) { quietErr(e); }
  const left = Object.values(voiceUsage()).filter(k => k > 1).length;
  if (silent) { logEvent('msg', { role: 'system', text: `Stimmen verteilt: ${n} neu, ${left} noch doppelt, ${elevenVoiceCache.length} Stimmen im Konto.` }); return n; }
  showToast(`${n} Figuren neu vertont${left ? ` - ${left} Stimmen sind noch doppelt: dein Konto hat zu wenige. In ElevenLabs aus der Stimmbibliothek welche hinzufügen oder im Editor eigene erzeugen` : ''}`, !!left);
  logEvent('msg', { role: 'system', text: `Stimmen verteilt: ${n} neu, ${left} noch doppelt, ${elevenVoiceCache.length} Stimmen im Konto.` });
}
async function ensureVoiceReady(figureId) {
  if (voiceReadyBusy.has(figureId)) return;
  const f = getFigure(figureId); const v = f && latestVersion(f);
  if (!v || v.isUser) return;
  if (!(v.notes || '').trim() && !(v.appearance || '').trim()) return;   // leere Vorlage - erst wenn sie etwas hat
  voiceReadyBusy.add(figureId);
  const done = [];
  try {
    if (!(v.voiceDescription || '').trim()) {
      try {
        const provider = localStorage.getItem('companion_llmProvider') || 'venice';
        const raw = await callProvider(provider, `Schreibe für ElevenLabs Voice Design eine englische Stimmbeschreibung (1-2 Sätze: Alter, Akzent, Klangfarbe, Tempo, Ausdruck) für diese erwachsene Figur. Sie spricht Deutsch.
Name: ${v.name}
Geschlecht: ${v.gender || 'offen'}${v.isNarrator ? '\nRolle: Erzählerstimme' : ''}
Eigenschaften: ${(v.traits || []).join(', ')}
Wesen: ${String(v.notes || '').slice(0, 700)}
Antworte NUR mit der Beschreibung.`, [{ role: 'user', content: 'Gib die Beschreibung zurück.' }], 0.6, taskBudget('draft', 300), { task: 'draft' });
        const d = String(raw || '').trim().replace(/^["'`]+|["'`]+$/g, '').slice(0, 500);
        if (d && !looksLikeThinking(d)) { latestVersion(f).voiceDescription = d; done.push('Stimmbeschreibung'); }
      } catch (e) { quietErr(e); }
    }
    const cur = latestVersion(f);
    if (!cur.elevenVoice && apiKeyFor('companion_elevenKey')) {
      if (!elevenVoiceCache.length) { try { await loadElevenVoices(true); } catch (e) { quietErr(e); } }
      if (elevenVoiceCache.length) {
        const want = cur.gender === 'weiblich' ? 'female' : cur.gender === 'maennlich' ? 'male' : '';
        const used = new Set(figureArchive.map(x => (latestVersion(x) || {}).elevenVoice).filter(Boolean));
        const g = vc => String(((vc.labels || {}).gender) || '').toLowerCase();
        let pool = elevenVoiceCache.filter(vc => !want || g(vc) === want || (!g(vc) && new RegExp(want === 'female' ? 'frau|female|woman|weib' : 'mann|male|man\\b', 'i').test((vc.name || '') + ' ' + (vc.description || ''))));
        if (!pool.length) pool = elevenVoiceCache.slice();
        const pick = pickVoiceFor(cur, pool);   // unbenutzte zuerst, sonst die am seltensten vergebene (passendes Alter bevorzugt)
        if (pick) { cur.elevenVoice = pick.voice_id; done.push('Stimme „' + pick.name + '" (gewürfelt)'); }
      }
    }
    if (done.length) {
      saveArchive();
      const now = latestVersion(f);
      characters.forEach(ch => { if (ch.figureId === figureId) { ch.voiceDescription = now.voiceDescription; ch.elevenVoice = now.elevenVoice; } });
      try { saveCharacters(); } catch (e) { quietErr(e); }
      if (editingChar && editingChar.figureId === figureId) { editingChar.voiceDescription = now.voiceDescription; editingChar.elevenVoice = now.elevenVoice; try { renderCharacters(); } catch (e) { quietErr(e); } }
      try { if (figuresOpen) renderFigureList(); } catch (e) { quietErr(e); }
      addMsg('system', `${now.name} ist einsatzbereit: ${done.join(', ')}. Eine eigene Stimme kannst du im Editor jederzeit erzeugen.`);
    }
  } finally { voiceReadyBusy.delete(figureId); }
}
// Für alle Figuren mit Profilbild: Aussehen daraus ableiten, Bild wird Stamm-Bild
async function deriveAllFromPortraits(btn) {
  const all = figureArchive.filter(f => { const v = latestVersion(f); return v && !v.isUser && !v.isNarrator && v.imageKey; });
  if (!all.length) { alert('Keine Figur hat ein Profilbild.'); return; }
  let list = all.filter(f => { const v = latestVersion(f); return v.anchorKey !== v.imageKey && v.variantKey !== v.imageKey; });
  if (!list.length) {
    if (!confirm(`Alle ${all.length} Figuren sind schon aus ihrem aktuellen Profilbild abgeleitet. Trotzdem alle noch einmal?`)) return;
    list = all;
  } else if (!confirm(`${list.length} Figuren: Aussehen aus dem Profilbild ableiten? Das Bild wird jeweils ihr Stamm-Bild, das Aussehen wird neu geschrieben (Kleidung und Größe bleiben, wenn das Bild sie nicht zeigt).${all.length > list.length ? `\n\n${all.length - list.length} sind schon abgeleitet und werden übersprungen.` : ''}\n\nDauert etwa 10-20 Sekunden je Figur.`)) return;
  const label = btn ? btn.textContent : '';
  if (btn) btn.disabled = true;
  const ok = [], bad = [];
  for (let i = 0; i < list.length; i++) {
    const name = latestVersion(list[i]).name;
    if (btn) btn.textContent = `🖼️ ${i + 1} von ${list.length}: ${name} …`;
    try { await deriveFigureFromPortrait(list[i]); ok.push(name); }
    catch (e) { bad.push(`${name}: ${String(e.message || e).slice(0, 120)}`); }
  }
  if (btn) { btn.textContent = label; btn.disabled = false; }
  try { renderFigureList(); } catch (e) { quietErr(e); }
  alert(`Abgeleitet: ${ok.length ? ok.join(', ') : 'keine'}${bad.length ? '\n\nNicht geklappt:\n' + bad.join('\n') : ''}`);
}
// ---------- Markenzeichen (Signature Move): spicy, unverwechselbar, aus Kern und Vorlieben ----------
async function freshSignature(c, othersSigs) {
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  const sys = `Erotisches Rollenspiel zwischen Erwachsenen (alle über 21, alles einvernehmlich). Schreibe für ${c.name} ein neues MARKENZEICHEN (Signature Move) - das, woran Til sie im Bett sofort erkennt, auch mit geschlossenen Augen.
So soll es sein:
- eine konkrete, körperliche, frech-sinnliche Handlung im intimen Zusammenspiel mit Til - kein Haarezwirbeln oder Lippenlecken, sondern etwas, das sie MIT IHM tut und das richtig heiß ist
- dazu ihr typischer kurzer Satz dabei (in Anführungszeichen)
- und ein Rhythmus, den man am Gerät spürt (z. B. Pause - Zählen - drei harte Stöße, ganz langsames Herausziehen bis zur Spitze, Zittern oben, Kreisen) - so beschrieben, dass die Bewegung eindeutig ist
- abgeleitet aus ihrem Charakter, ihrem Motiv und ihren Vorlieben/Fetischen; unverwechselbar und deutlich anders als die Markenzeichen der anderen
1-2 Sätze, höchstens 320 Zeichen, in der dritten Person ("Sie ...").
Dazu "geraet": genau diese Bewegung als Folge für das Gerät - ${SIG_FIT} ${SIG_LIVELY} ${SIG_SHAPE} ${isMagicalFigure(c) ? '' : MOTION_COURSE.trim() + '\n'}${SIG_MOTION_SYNTAX}
${SIG_WORDS_ASK}
${describeCharacter(c)}
${othersSigs.length ? 'MARKENZEICHEN DER ANDEREN (nichts davon wiederholen, auch nicht ähnlich):\n' + othersSigs.map(x => '- ' + x).join('\n') : ''}
Antworte NUR als JSON: {"signature": "...", "geraet": "...", "worte": [{"bei": 0, "text": "..."}]}`;
  let j = null, sig = '', why = 'keine brauchbare Antwort';
  for (let k = 0; k < 3 && !sig; k++) {
    let raw = ''; try { raw = String(await callProvider(provider, sys + (k ? '\nNur das JSON-Objekt, nichts davor oder danach.' : ''), [{ role: 'user', content: 'Gib das JSON zurück.' }], 0.9, Math.max(900, taskBudget('draft', 900)), { task: 'draft' }) || ''); } catch (e) { why = e.message; continue; }
    j = parseJsonLoose(raw);
    let cand = j && String(j.signature || j.markenzeichen || '').trim();
    if (!cand && raw && !/^\s*[{\[]/.test(raw)) cand = raw.replace(/^["'„]+|["'“”]+$/g, '').split(/\n\s*(geraet|gerät)\s*:/i)[0].trim();   // ohne JSON: Fließtext nehmen
    if (!cand || cand.length < 25) { why = 'Antwort war leer oder kein lesbares JSON (' + raw.slice(0, 60) + ' …)'; continue; }
    if (ageIssue(Object.assign({}, c, { signature: cand }))) { why = 'Entwurf wirkte nicht erwachsen - verworfen'; continue; }
    sig = cand;
  }
  if (!sig) throw new Error(why);
  let motion = j && j.geraet && String(j.geraet).length <= 500 && sigMotionFine(Object.assign({}, c, { sigMotion: j.geraet })) ? String(j.geraet).trim() : '', words = motion ? sigWordsFrom(j.worte, parseSigMotion(motion)) : '';
  if (!motion) { try { motion = await sigMotionFor(Object.assign({}, c, { signature: sig })); words = sigMotionFor.lastWords || ''; } catch (e) { quietErr(e); } }
  return { signature: sig.slice(0, 400), motion: motion.slice(0, 500), words };
}
const SIG_SHAPE = 'Ein MOTIV, das man wiedererkennt, gebaut wie eine kleine Szene: Auftakt (wie sie sich nähert), Kern (ihre unverwechselbare Geste, darf wiederkehren), Ausklang (wie sie ihn zurücklässt). 5-10 Schritte durch | getrennt, zusammen 15-25 Sekunden, höchstens 40. Ein eigener Rhythmus oder eine eigene Geste, die sich deutlich von gewöhnlichen Hüben abhebt (z. B. dreimal kurz an der Spitze, eine Sekunde Stille, ein einziger langer Zug bis ganz unten). Die Beispiele unten zeigen nur die Schreibweise.';
// 5.49: Was sich echt anfühlt - aus den Aufnahmen gelernt
const SIG_LIVELY = 'Es soll sich wie eine echte Berührung anfühlen, nicht wie eine Maschine: weich anfahren und abbremsen, Hublänge und Tempo wechseln leicht, Pausen sind verschieden lang, nichts läuft stur gleich. Mindestens ein weicher, natürlicher Teil gehört hinein, passend zu dem, was sie tut: "wiegen 200-800@35 3s" (rund), "gleiten 100-900@25 4s" (lange Züge), "zu 60 in 2,5s abbremsend" (auslaufen), abbremsen, brandung, schaukeln, atem, kaskade - oder ein echter, aus Aufnahmen gelernter Ablauf mit Dauer: "reiten 6s" (sie sitzt auf ihm, untere zwei Drittel), "von_hinten 6s" (lang und tief, wird schneller), "umschlossen 6s" (zügig, ganze Länge), "wechselspiel 7s" (Tiefe und Tempo wechseln). Harte Stöße, Zittern und Stillstand bleiben erlaubt, wo sie zu ihr gehören.';
// 5.50: Charakter, Text, Bewegung und Worte sollen aus einem Guss sein - vorher kannte die KI beim Übersetzen in Bewegung nur Name und Markenzeichen
const SIG_MIN_S = 12;
const SIG_FIT = 'Die Bewegung kommt aus IHREM WESEN: Tempo, Druck, Geduld und Pausen verraten, wer sie ist - die Beherrschte lässt warten, die Übermütige stolpert vor Freude, die Zarte tastet sich vor, die Strenge zählt. Wer nur die Bewegung spürt und ihre Worte hört, soll sie erkennen.';
function sigEssence(c) { return `Wesen: ${figureGist(c)}\n${(c.core || '').trim() ? 'Charakterkern: ' + String(c.core).replace(/\s*\n\s*/g, ' | ').slice(0, 1400) : 'Beschreibung: ' + cleanNotes(c.notes, c.name).notes.slice(0, 900)}`; }
// Der Text des Markenzeichens darf mitwachsen, wenn die Bewegung Auftakt und Ausklang bekommt - ihr typischer Satz muss aber stehen bleiben
function sigTextFrom(j, c) {
  const t = String(j && j.signature || '').trim(), old = String(c.signature || '').trim(); if (t.length < 40 || t.length > 400 || !old || t === old) return '';
  const nur = x => x.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim(), satz = [...old.matchAll(/["„“»]([^"„“”«»]{6,})["“”«]/g)].map(m => nur(m[1]));
  return satz.every(s => nur(t).includes(s)) && !ageIssue(Object.assign({}, c, { signature: t })) ? t : '';
}
const SIG_WORDS_ASK = 'Dazu "worte": 3-5 kurze Sätze oder Laute, die SIE genau dabei von sich gibt (je 3-10 Wörter, ihr Ton, Deutsch, du-Form an Til), jeweils mit "bei" = Sekunde im Ablauf, an der sie fällt - passend zum Moment der Bewegung (beim Stillstand ein Flüstern, beim harten Stoß ein Wort, am Ende ein Laut oder ihr Satz). Keine Kommandos und keine Ansagen („los", „jetzt", „auf"), sondern was sie dabei fühlt, genießt oder ihm zuflüstert, dazu ihre Laute („mmh", „ahh"). Keine Regieanweisungen, nur gesprochene Worte.';
function sigWordsFrom(arr, steps) {
  if (!Array.isArray(arr) || !steps) return ''; const total = steps.reduce((t, x) => t + (x.ms || 0), 0);
  const w = arr.map(x => ({ t: Math.round(Math.max(0, Math.min(total - 600, parseFloat(String(x && (x.bei ?? x.t ?? 0)).replace(',', '.')) * 1000 || 0))), x: String(x && (x.text || x.x) || '').replace(/\*[^*]*\*|\([^)]*\)/g, '').trim().slice(0, 90) })).filter(x => x.x).slice(0, 6).sort((a, b) => a.t - b.t);
  return w.length ? JSON.stringify(w) : '';
}
function sigWordsOf(v) { try { const w = JSON.parse(v && v.sigWords || '[]'); return Array.isArray(w) ? w.filter(x => x && x.x) : []; } catch (e) { return []; } }
const SIG_MOTION_SYNTAX = `Positionen 0 = ganz tief, 999 = ganz an der Spitze. Schritte: "zu 950 in 1,5s" (fahren), "halten 1s" (stillhalten), "pendeln 100-900@60 3s" (Hübe von-bis @ Takt pro Minute, Dauer), "stoßen 100-900@150 2s" (stoßend), "wiegen 100-900@40 3s" (weich und rund wie eine Sinuskurve - an den Enden sanft bremsen; gut für Zärtliches, Reiten, lange Züge), "zu 950 in 2s weich" bzw. "zu 50 in 3s abbremsend" (einzelne runde oder auslaufende Fahrt), "zittern 880-960@200 2s" (zittern), "rampe 100-950@40-180 4s" (immer schneller), oder ein Muster mit Dauer: ${Object.keys(PATTERN_INFO).filter(k => !/^(markenzeichen|duett|necken_bis_finale)$/.test(k)).join(', ')} (z. B. "spitze_necken mittel 3s"). Beispiele: "zu 960 in 2s weich | halten 0,8s | wiegen 500-900@40 5s | zittern 900-980@200 1,5s | halten 1,2s | zu 60 in 2,5s abbremsend | halten 1,5s | wiegen 100-600@30 4s" oder "gleiten 300-900@25 4s | halten 1s | reiten 8s | stoßen 0-500@130 2s | halten 1,5s | gleiten 100-800@25 4s"`;
// keep: vorhandene Bewegung lebendiger machen statt neu erfinden - ihr Rhythmus ist ja schon bekannt
async function sigMotionFor(c, keep) {
  const old = keep && parseSigMotion(c.sigMotion) ? String(c.sigMotion).trim() : '', magic = isMagicalFigure(c) || MAGIC_RE.test(c.signature || '');
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  const sys = `Übersetze das Markenzeichen dieser Figur in eine Bewegungsfolge für ein Gerät (Erwachsenen-App). Die Folge soll sich unverwechselbar nach IHR anfühlen - Rhythmus, Pausen, Überraschung genau wie beschrieben.
Figur: ${c.name}
${sigEssence(c)}
Markenzeichen: ${c.signature}
Art am Gerät: ${(c.deviceStyle || '').trim() || deviceStyleAuto(c)}
${old ? `BISHERIGE BEWEGUNG: ${old}\nTil kennt sie so. Behalte ihre Geste, ihre Pausen und die Überraschung als Kern. Mach sie lebendiger (steife Fahrten und gleichförmige Teile werden weich und natürlich) und gib ihr Auftakt und Ausklang, damit sie Zeit hat zu wirken.\n` : ''}${SIG_FIT} ${SIG_LIVELY}
${magic ? 'Sie ist ein magisches, übernatürliches Wesen: nimm mindestens ein ÜBERNATÜRLICH-Muster (wellenhub, huebchen, wellen_hoch, wellen_runter, schwebung) - eine Bewegung, die keine Hand kann.\n' : ''}${SIG_SHAPE} ${magic ? '' : MOTION_COURSE.trim() + '\n'}${SIG_MOTION_SYNTAX}
${SIG_WORDS_ASK}
${old ? 'Dazu "signature": ihr Markenzeichen-Text, behutsam an die Bewegung angepasst - dieselbe Handlung, ihr typischer Satz WÖRTLICH erhalten, Auftakt und Ausklang ergänzt, dritte Person, höchstens 380 Zeichen.\n' : ''}Antworte NUR als JSON: {${old ? '"signature": "...", ' : ''}"geraet": "...", "worte": [{"bei": 0, "text": "..."}]}`;
  let best = null; const sec = m => rvSigInfo(m, magic).sec, nat = m => rvSigInfo(m, magic).natural; sigMotionFor.lastWords = sigMotionFor.lastSig = '';
  const take = b => { sigMotionFor.lastWords = b.w; sigMotionFor.lastSig = old ? b.t : ''; return b.m; };
  for (let k = 0; k < 3; k++) {
    const j = parseJsonLoose(await callProvider(provider, sys + (k ? `\nWICHTIG: genau diese Schreibweise, 5-10 Schritte, zusammen mindestens ${SIG_MIN_S + 3} Sekunden, mindestens ein weicher, natürlicher Teil.` : ''), [{ role: 'user', content: 'Gib das JSON zurück.' }], 0.6, Math.max(800, taskBudget('draft', 800)), { task: 'draft' }));
    const m = j && String(j.geraet || '').trim(); if (!m || m.length > 500 || !parseSigMotion(m)) continue;
    const b = { m, w: sigWordsFrom(j.worte, parseSigMotion(m)), t: sigTextFrom(j, c) };
    if (nat(m) && sec(m) >= SIG_MIN_S) return take(b);
    if (!best || (nat(m) && !nat(best.m)) || (nat(m) === nat(best.m) && sec(m) > sec(best.m))) best = b;
  }
  // Nichts ganz Passendes: das Beste nehmen, aber nie etwas Schlechteres als das, was sie schon hat
  if (best && (!old || (nat(best.m) && (!nat(old) || sec(best.m) > sec(old))))) return take(best);
  if (old) return old;
  throw new Error('keine gültige Bewegungsfolge');
}
function playSigMotion(c, quiet) {
  const steps = parseSigMotion(c.sigMotion); if (!steps) { if (!quiet) showToast('Noch keine gültige Gerätebewegung', true); return false; }
  if (!device1.isConnected()) { if (!quiet) showToast('Gerät 1 ist nicht verbunden', true); return false; }
  device1.runSequence(steps.concat([{ type: 'stop' }])); logEvent('msg', { role: 'system', text: `Markenzeichen am Gerät vorgeführt: ${c.name} - ${c.sigMotion}` });
  sigBar(c.name, steps); return true;
}
// Markenzeichen-Moment: Bewegung am Gerät + ihre Worte genau an den passenden Stellen (Vorstellen, Durchwischen, Übersicht)
const sigMoment = { token: 0, audios: [], timers: [] };
function stopSigMoment(stopDevice) {
  sigMoment.token++; sigMoment.timers.forEach(clearTimeout); sigMoment.timers = [];
  sigMoment.audios.forEach(a => { try { a.pause(); } catch (e) { quietErr(e); } }); sigMoment.audios = [];
  try { speechSynthesis.cancel(); } catch (e) { quietErr(e); }
  if (stopDevice && sigBarEl && document.body.contains(sigBarEl)) { try { if (device1.isConnected()) device1.runSequence([{ type: 'stop' }]); } catch (e) { quietErr(e); } sigBarEl.remove(); sigBarEl = null; }
}
// Sie hat ausgeredet: den laufenden Schritt noch zu Ende führen (höchstens gut 4 s), dann Ruhe - kein Abbruch mitten in der Bewegung
function endSigMoment(sofort) {
  const L = sigMoment.lauf; sigMoment.lauf = null; if (!L) return; if (sofort) { stopSigMoment(true); return; }
  const e = (Date.now() - L.t0) % L.runde; let t = 0, rest = 4000; for (const s of L.steps.concat(L.steps)) { t += s.ms || 0; if (t - e >= 800) { rest = Math.min(4200, t - e); break; } }
  sigMoment.timers.push(setTimeout(() => stopSigMoment(true), rest));
}
async function sigWordAudio(v, figId, text) {
  const source = localStorage.getItem('companion_ttsSource') || 'browser';
  if (!(source === 'elevenlabs' && v.elevenVoice && apiKeyFor('companion_elevenKey'))) return null;
  const key = 'sigw:' + (figId || v.name) + ':' + v.elevenVoice + ':' + text;
  let blob = await dbGet(STORE_AUDIO, key).catch(() => null);
  if (!blob) { blob = await elevenIntroAudio(text, v); try { await dbPut(STORE_AUDIO, key, blob); } catch (e) { quietErr(e); } }
  return blob;
}
// Die Schritte ab einer Stelle mitten in der Runde. Eine angeschnittene Fahrt bekommt mindestens 0,8 s, damit sie nicht ruckt.
function sigAb(steps, phase) {
  let t = 0; const out = [];
  steps.forEach(s => { const a = t; t += s.ms || 0; if (t <= phase) return; if (a >= phase) { out.push(s); return; }
    const rest = t - phase; if (s.type === 'move' ? rest >= 100 : rest >= 300) out.push(Object.assign({}, s, { ms: s.type === 'move' ? Math.max(800, rest) : rest })); });
  return out;
}
async function playSigMoment(v, figId, opts) {
  opts = opts || {}; const steps = parseSigMotion(v.sigMotion); if (!steps) { if (!opts.quiet) showToast('Noch keine gültige Gerätebewegung', true); return false; }
  // endlos: läuft weiter, bis endSigMoment es ausklingen lässt (sie spricht noch) - höchstens etwa vier Minuten
  // bis: in so vielen ms kommentiert sie es - dann soll die Runde genau von vorn beginnen, also entsprechend später in der Runde einsteigen
  const runde = steps.reduce((t, x) => t + (x.ms || 0), 0), n = opts.endlos && runde ? Math.ceil(240000 / runde) : 1, voll = Array.from({ length: n }, () => steps).flat();
  const bis = opts.endlos && runde && opts.bis >= 500 ? opts.bis : 0, phase = bis ? (runde - bis % runde) % runde : 0, lauf = phase ? sigAb(steps, phase).concat(voll) : voll;
  stopSigMoment(false); const my = ++sigMoment.token;
  const words = opts.noWords ? [] : sigWordsOf(v);
  let blobs = [];
  if (words.length) { try { blobs = await Promise.all(words.map(w => sigWordAudio(v, figId, w.x).catch(() => null))); } catch (e) { quietErr(e); } }
  if (my !== sigMoment.token) return false;
  const onDev = device1.isConnected();
  if (onDev) { device1.runSequence(lauf.concat([{ type: 'stop' }])); logEvent('msg', { role: 'system', text: `Markenzeichen vorgeführt: ${v.name}` }); }
  else if (!opts.quiet && !playSigMoment.told) { playSigMoment.told = true; showToast('Gerät 1 ist nicht verbunden - du hörst und siehst das Markenzeichen nur'); }
  sigMoment.lauf = opts.endlos ? { t0: Date.now() - phase, steps, runde } : null; sigBar(v.name, steps, !!opts.endlos, phase);
  // An der Marke noch einmal exakt ansetzen: das Gerät ist da gerade am Rundenende, kleine Abweichungen unterwegs sind damit weg
  if (bis) sigMoment.timers.push(setTimeout(() => {
    if (my !== sigMoment.token || !sigMoment.lauf) return;
    sigMoment.lauf.t0 = Date.now(); if (device1.isConnected()) device1.runSequence(voll.concat([{ type: 'stop' }])); sigBar(v.name, steps, true);
  }, bis));
  words.forEach((w, i) => sigMoment.timers.push(setTimeout(() => {
    if (my !== sigMoment.token) return;
    if (blobs[i]) { const a = new Audio(URL.createObjectURL(blobs[i])); sigMoment.audios.push(a); a.play().catch(quietErr); }
    else speakWithBrowser(w.x, v);
  }, w.t)));
  return true;
}
// Sichtbar machen, dass (und was) das Gerät gerade vorführt: Leiste mit Ablauf und Fortschritt
let sigBarEl = null, sigBarTimer = null;
function sigBar(name, steps, endlos, phase) {
  try {
    const total = steps.reduce((t, x) => t + (x.ms || 0), 0); if (!total) return;
    if (sigBarEl) sigBarEl.remove(); clearInterval(sigBarTimer);
    const el = document.createElement('div'); sigBarEl = el;
    el.style.cssText = 'position:fixed; left:12px; right:12px; bottom:calc(env(safe-area-inset-bottom,0px) + 14px); z-index:5000; background:rgba(20,12,16,0.94); border:1px solid rgba(217,178,107,0.5); border-radius:14px; padding:10px 12px; color:#fff; font-size:13px; box-shadow:0 6px 24px rgba(0,0,0,0.5);';
    const segs = []; let t = 0; steps.forEach(st => { const a = t; t += st.ms || 0; const col = st.type === 'hold' ? '#555' : st.type === 'move' ? '#8fb8ff' : st.texture === 'pulse' ? '#ff6a5a' : st.texture === 'tremor' || st.texture === 'zitterhub' ? '#d39bff' : st.texture === 'accel' ? '#ffa86b' : '#f2a7c3'; segs.push(`<div style="position:absolute; left:${a / total * 100}%; width:${(st.ms || 0) / total * 100}%; top:0; bottom:0; background:${col}; opacity:0.75;"></div>`); });
    el.innerHTML = `<div style="display:flex; align-items:center; gap:8px;"><b style="flex:1;">🎛️ ${esc(name)}${/Duett/.test(name) ? '' : ' - Markenzeichen am Gerät'}</b><span class="sb-t"></span><button type="button" class="sb-x" style="background:none; border:0; color:#fff; font-size:16px; padding:0 4px;">✕</button></div>
      <div style="position:relative; height:10px; border-radius:5px; overflow:hidden; margin-top:6px; background:#222;">${segs.join('')}<div class="sb-p" style="position:absolute; top:-2px; bottom:-2px; width:2px; background:#fff; left:0;"></div></div>
      <div class="sb-now" style="margin-top:4px; opacity:0.8; font-size:12px;"></div>`;
    document.body.appendChild(el);
    const human = sigMotionHuman(steps).split(' · ');
    const t0 = Date.now() - (phase || 0); const tick = () => { const e = endlos ? (Date.now() - t0) % total : Date.now() - t0; if (e >= total || !document.body.contains(el)) { clearInterval(sigBarTimer); if (document.body.contains(el)) setTimeout(() => el.remove(), 600); return; }
      el.querySelector('.sb-p').style.left = (e / total * 100) + '%'; el.querySelector('.sb-t').textContent = endlos ? '' : Math.ceil((total - e) / 1000) + ' s';
      const cur = human.find(h => { const m = h.match(/^([\d,]+)-([\d,]+) s/); return m && e / 1000 >= parseFloat(m[1].replace(',', '.')) && e / 1000 < parseFloat(m[2].replace(',', '.')); }); el.querySelector('.sb-now').textContent = cur ? cur.replace(/^[\d,]+-[\d,]+ s /, '') : ''; };
    tick(); sigBarTimer = setInterval(tick, 200);
    el.querySelector('.sb-x').onclick = () => { try { device1.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); } clearInterval(sigBarTimer); el.remove(); };
  } catch (e) { quietErr(e); }
}
function otherSignatures(exceptId) { return figureArchive.filter(f => f.id !== exceptId).map(f => latestVersion(f)).filter(v => v && !v.isUser && !v.isNarrator && (v.signature || '').trim()).map(v => v.name + ': ' + v.signature.trim().slice(0, 160)).slice(0, 30); }
// ---------- Alles auf einen Knopf: bunter Mix + alle Ableitungen ----------
// Plan: Wo sich zu viele auf einer Seite eines Merkmals drängen (z. B. 22 von 28 „erfahren"), wandern die,
// die ohnehin nahe der Mitte liegen, auf die schwach besetzte Seite; Doppelgänger werden auseinandergezogen.
function diversityPlan(D) {
  const N = D.length, K = Object.keys(CM_DIMS), plan = new Map(), add = (d, k, side) => { const p = plan.get(d) || { dims: {}, twin: null }; if (Object.keys(p.dims).length >= 2 || p.dims[k] !== undefined) return false; p.dims[k] = side; plan.set(d, p); return true; };
  const maxMoved = Math.ceil(N * 0.6);
  // Runde für Runde je Merkmal eine Figur - so verteilt sich der Umbau über alle Merkmale, und erst bekommt jede höchstens eine Richtung
  const st = K.map(k => { const neg = D.filter(d => d.d[k] < -0.15), pos = D.filter(d => d.d[k] > 0.15), minSide = neg.length <= pos.length ? 0 : 1; return { k, minSide, need: Math.ceil(N * 0.33) - (minSide ? pos : neg).length }; }).filter(x => x.need > 0).sort((a, b) => b.need - a.need);
  for (let round = 0; round < N && st.some(x => x.need > 0); round++) {
    let progress = false;
    st.forEach(x => { if (x.need <= 0) return;
      const onMajor = d => x.minSide ? d.d[x.k] <= 0.15 : d.d[x.k] >= -0.15, dims = d => plan.has(d) ? Object.keys(plan.get(d).dims).length : 0;
      const cand = D.filter(d => onMajor(d) && dims(d) < 2 && !(plan.get(d) || { dims: {} }).dims.hasOwnProperty(x.k) && (plan.has(d) || plan.size < maxMoved))
        .sort((a, b) => dims(a) - dims(b) || Math.abs(a.d[x.k]) - Math.abs(b.d[x.k]))[0];
      if (cand && add(cand, x.k, x.minSide)) { x.need--; progress = true; } });
    if (!progress) break;
  }
  try { const sim = cmSimilarity(D); sim.close.concat(sim.clusters.flatMap(c => c.members.slice(1).map(m => ({ a: c.members[0], b: m })))).forEach(pr => { if (plan.size >= maxMoved && !plan.has(pr.b)) return; const p = plan.get(pr.b) || { dims: {}, twin: null }; p.twin = pr.a; plan.set(pr.b, p); }); } catch (e) { quietErr(e); }
  return [...plan.entries()].map(([d, p]) => {
    const dir = Object.entries(p.dims).map(([k, side]) => CM_DIMS[k][side ? 3 : 2]);
    const hint = (dir.length ? `Verändere ihren Charakter deutlich in diese Richtung: ${dir.join('; ')}.` : '') + (p.twin ? ` Sie ähnelt ${p.twin.v.name} zu sehr - mach sie klar anders (anderes Motiv, anderer Ton, andere Vorlieben).` : '');
    return { d, hint: hint.trim(), dirs: Object.entries(p.dims).map(([k, side]) => CM_DIMS[k][side]), twin: p.twin && p.twin.v.name };
  }).filter(x => x.hint);
}
async function reshapeCharacter(c, hint) {
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  const T = TRAIT_GROUPS.flatMap(g => g.traits.map(([id, t]) => `${id} (${t})`)).join(', ');
  const sys = `Erotisches Rollenspiel zwischen Erwachsenen (alle über 21, alles einvernehmlich). Til hat viele Figuren, die sich zu sehr ähneln - diese hier soll einen deutlich anderen CHARAKTER bekommen.
RICHTUNG: ${hint}
Sie ist und bleibt eine erwachsene Frau (${c.age ? c.age + ' Jahre' : 'deutlich über 21'}) - schreibe sie auch so: erwachsene Wortwahl, keine Wörter oder Vergleiche, die jung, kindlich oder schülerhaft wirken.
Bleibt gleich: Name, Aussehen, Alter, Herkunft, Beruf und äußere Fakten. Ändert sich: Persönlichkeit, Verhalten im Bett, Sprechweise, Motive, Vorlieben - glaubwürdig, als wäre sie schon immer so gewesen.
${describeCharacter(c)}

Gib zurück:
- "notes": ihre Beschreibung neu geschrieben (gleiche Länge wie bisher, gleiche äußeren Fakten, neue Persönlichkeit; keine anderen Figuren namentlich nennen)
- "traits": 4-8 Eigenschafts-IDs aus dieser Liste, passend zum neuen Charakter: ${T}
- "core": Zeilen "Motiv: …", "Eigenheiten: …; …; …", "Sprechweise: …", "Was sie von Til will: …", "Vorlieben und Fetische: …", "Wie sie die Geschichte lenkt: …", "Wiederkehrende Motive: …", "Innere Spannung: …" (je 1-2 Sätze, durch Zeilenumbruch getrennt)
- "styleExamples": 3-4 typische Sätze von ihr in der neuen Sprechweise, je eine Zeile
Antworte NUR als JSON: {"notes": "...", "traits": ["..."], "core": "...", "styleExamples": "..."}`;
  const ids = new Set(TRAIT_GROUPS.flatMap(g => g.traits.map(([id]) => id)));
  const join = x => Array.isArray(x) ? x.join('\n') : typeof x === 'object' ? Object.entries(x).map(([k, y]) => k + ': ' + y).join('\n') : String(x);
  let lastErr = 'keine brauchbare Antwort';
  for (let k = 0; k < 3; k++) {
    // Die Altersprüfung bleibt streng: wirkt der neue Text nicht erwachsen, wird neu geschrieben (mit Hinweis), nicht gespeichert
    const extra = k ? '\nWICHTIG: Der letzte Entwurf klang an einer Stelle nicht erwachsen. Schreib sie eindeutig als erwachsene Frau.' : '';
    let j = null; try { j = parseJsonLoose(await callProvider(provider, sys + extra, [{ role: 'user', content: 'Gib das JSON zurück.' }], 0.85, Math.max(1800, taskBudget('draft', 1800)), { task: 'draft' })); } catch (e) { lastErr = e.message; continue; }
    if (!j || !j.core || !j.notes) continue;
    const traits = (Array.isArray(j.traits) ? j.traits : []).map(String).filter(t => ids.has(t));
    const out = { notes: cleanNotes(j.notes, c.name).notes.slice(0, 3000), core: join(j.core).slice(0, 2000), styleExamples: j.styleExamples ? join(j.styleExamples).slice(0, 1200) : c.styleExamples, traits: traits.length >= 3 ? traits : c.traits };
    const issue = ageIssue(Object.assign({}, c, out)); if (!issue) return out;
    lastErr = 'Entwurf wirkte nicht erwachsen (' + issue + ') - verworfen'; logEvent('msg', { role: 'system', text: `Umbau ${c.name}: ${lastErr}, neuer Versuch` });
  }
  throw new Error(lastErr);
}
let fullRefresh = null;
// Generationen: Ändert sich an einem Schritt etwas Grundsätzliches (z. B. wie Markenzeichen-Bewegungen gebaut werden),
// wird hier die Zahl erhöht - dann fasst „Alle auf aktuellen Stand" nur diesen Teil bei allen Figuren neu an.
// WICHTIG: Kommt etwas Neues dazu, das Figuren betrifft, gehört es auch in „Alle auf aktuellen Stand" (refreshAllFigures) und in setupNewFigure.
const GEN = { mix: 1, sig: 2, sigMotion: 5 };   // 3: prägnante Motive mit gesprochenen Worten · 4: mit natürlicher Bewegung · 5: länger, mit Auftakt und Ausklang, aus dem Charakter
function genAll() { try { return JSON.parse(localStorage.getItem('companion_gen') || '{}'); } catch (e) { return {}; } }
function genOf(id) { return genAll()[id] || {}; }
function genSet(id, patch) { const g = genAll(); g[id] = Object.assign(g[id] || {}, patch); safeSet('companion_gen', JSON.stringify(g)); }
// 5.47: Fehlt bei einer Figur ein Vermerk, zählt, was in ihr steht. Vorher galt jede Figur ohne Vermerk (also jede, die nach dem ersten
// großen Durchgang entstand) als veraltet: neues Markenzeichen und Umbau des Charakters, obwohl sie frisch war.
function genFill() {
  const g = genAll(); let n = 0;
  figureArchive.forEach(f => {
    const v = latestVersion(f); if (!v || v.isUser || v.isNarrator) return;
    const e = g[f.id] = g[f.id] || {}, put = (k, x) => { if (e[k] !== x) { e[k] = x; n++; } };
    if (e.mix === undefined) put('mix', GEN.mix);   // umgebaut wird ein Charakter nie mehr von selbst
    if (!((e.sig || 0) >= GEN.sig)) put('sig', (v.signature || '').trim().length >= 40 ? GEN.sig : 0);
    if (!((e.sigMotion || 0) >= GEN.sigMotion)) put('sigMotion', sigMotionFine(v) && v.sigWords ? GEN.sigMotion : 0);
  });
  if (n) safeSet('companion_gen', JSON.stringify(g));
}
// Markenzeichen am Gerät: gültig, mit mindestens einem natürlichen (bei magischen Wesen auch übernatürlichen) Teil und lang genug, um zu wirken
function sigMotionFine(v) { const i = rvSigInfo(v.sigMotion, isMagicalFigure(v)); return i.ok && i.natural && i.sec >= SIG_MIN_S; }
// 5.47: Zeilen, die es im Charakterkern erst später gab. Nur bei Kernen in Zeilenform - frei geschriebene bleiben, wie sie sind.
const CORE_LATER = [
  ['Vorlieben und Fetische', /vorlieben|fetisch/i, 'was sie besonders reizt und mit Til einmal ausprobieren möchte; zu ihr passend, einvernehmlich'],
  ['Wie sie die Geschichte lenkt', /geschichte[ _]lenkt|lenkt (?:sie )?die geschichte|lenkung/i, 'mit Spannungsbogen: sie baut auf, probiert Neues behutsam aus, steigert erst später'],
  ['Innere Spannung', /innere[ _]?spannung/i, 'ein Widerspruch in ihr, der sie lebendig macht'],
];
function coreMissing(v) { const c = String(v.core || ''); return !v.isNarrator && /^\s*[-•*]?\s*\**Motiv/mi.test(c) && c.length < 1500 ? CORE_LATER.filter(x => !x[1].test(c)) : []; }
async function completeCore(c) {
  const miss = coreMissing(c); if (!miss.length) return '';
  const raw = await callProvider(localStorage.getItem('companion_llmProvider') || 'venice', `Hier ist eine Figur aus einem Rollenspiel zwischen Erwachsenen (alle mindestens ${MIN_AGE}, alles einvernehmlich). Ihrem Charakterkern fehlen Zeilen. Ergänze NUR diese, passend zu allem, was schon da ist, je 1-2 Sätze auf Deutsch:
${miss.map(x => `${x[0]}: … (${x[2]})`).join('\n')}

${describeCharacter(c)}
Antworte NUR mit ${miss.length === 1 ? 'dieser Zeile' : 'diesen Zeilen'}, ohne Überschrift.`, [{ role: 'user', content: 'Gib die fehlenden Zeilen zurück.' }], 0.6, taskBudget('draft', 700), { task: 'draft' });
  const lines = String(raw || '').split(/\n+/).map(l => l.replace(/^[\s\-•*]+/, '').replace(/\*\*/g, '').trim());
  const add = miss.map(x => { const l = lines.find(y => y.toLowerCase().startsWith(x[0].toLowerCase() + ':')); return l && l.length > x[0].length + 12 ? l.slice(0, 400) : ''; }).filter(Boolean);
  return add.length ? String(c.core).trim() + '\n' + add.join('\n') : '';
}
function missingFieldsOf(v) { const m = []; if (!v.isNarrator && (v.signature || '').trim().length < 40) m.push('Markenzeichen'); if (!(v.styleExamples || '').trim()) m.push('Tonfall'); if (!(v.voiceDescription || '').trim()) m.push('Stimmbeschreibung'); if (!v.isNarrator && !(v.core || '').trim()) m.push('Kern'); return m; }
async function refreshAllFigures(btn) {
  if (fullRefresh) { if (confirm('Den laufenden Durchgang anhalten? Beim nächsten Mal geht es mit dem weiter, was noch offen ist.')) { fullRefresh.stop = true; btn.textContent = 'Hält nach diesem Schritt an …'; } return; }
  genFill();
  const figs = () => figureArchive.map(f => ({ f, v: latestVersion(f) })).filter(x => x.v && !x.v.isUser && !x.v.isNarrator);
  const label = btn.dataset.label || btn.textContent; btn.dataset.label = label;
  fullRefresh = { stop: false }; const step = t => { btn.textContent = t; }, stopped = () => fullRefresh.stop;
  const upd = (f, patch) => { const c = characterFromVersion(f); Object.assign(c, patch); storeCharacterVersion(c, true); saveArchive(); characters = characters.map(x => x.figureId === f.id ? Object.assign(x, patch) : x); };
  try {
    // Vorab (günstig): einschätzen, was noch nicht eingeschätzt ist - dann steht fest, was wirklich zu tun ist
    const stale = () => charMapData().filter(d => !d.ai).map(d => ({ f: d.f, v: d.v }));
    const mixOpen = figs().some(x => (genOf(x.f.id).mix || 0) < GEN.mix);   // 5.47: nur einschätzen, wenn überhaupt ein Umbau ansteht
    if (mixOpen && stale().length) await rateFigures(stale(), (i, n) => step(`Prüfe … ${Math.min(n, i + 6)}/${n}`));
    let D = charMapData().filter(d => d.ai);
    const mixPlan = mixOpen && D.length >= 3 ? diversityPlan(D).filter(x => (genOf(x.d.f.id).mix || 0) < GEN.mix) : [];
    const fieldList = figs().filter(x => missingFieldsOf(x.v).length && !mixPlan.some(m => m.d.f === x.f));
    const sigList = () => figs().filter(x => (genOf(x.f.id).sig || 0) < GEN.sig);
    const motionList = () => figs().filter(x => (genOf(x.f.id).sig || 0) >= GEN.sig && ((genOf(x.f.id).sigMotion || 0) < GEN.sigMotion || !parseSigMotion(x.v.sigMotion)));
    // 5.47: die neueren Regeln - von selbst nur, was den Charakter nicht verändert; der Rest kommt danach zur Auswahl (openReviseFigures)
    const RV_SAFE = ['looks', 'art', 'foreign'], rv = rvCheck();
    const ruleList = rv.map(x => Object.assign({}, x, { iss: x.iss.filter(i => RV_SAFE.includes(i.k)) })).filter(x => x.iss.length && !mixPlan.some(m => m.d.f.id === x.id));
    const decide = rvDecide();
    const coreList = figs().filter(x => coreMissing(x.v).length && !mixPlan.some(m => m.d.f === x.f));
    const faceList = figs().filter(x => needsPortrait(x.v) && (galleryPortrait(x.f.id) || (apiKeyFor('companion_apiKey_venice') && hasLookText(x.v) && !ageIssue(characterFromVersion(x.f))))), faceNew = faceList.filter(x => !galleryPortrait(x.f.id)).length;
    const lookList = figs().filter(x => (!x.v.phantom || !Object.keys(x.v.phantom).length) && (x.v.imageKey || (x.v.appearance || '').trim()) && !genOf(x.f.id).look);
    // 5.50: Vorstellung fürs Durchwischen - auch bei allen, deren Text oder Markenzeichen gleich neu wird
    const introList = () => figs().filter(x => introStale(x.f) && !ageIssue(characterFromVersion(x.f)));
    const introIds = new Set(introList().concat(sigList(), motionList(), fieldList, coreList).map(x => x.f.id).concat(ruleList.filter(x => x.iss.some(i => i.k !== 'art')).map(x => x.id), mixPlan.map(m => m.d.f.id)));
    const mentions = relMentions(), wantRel = relList().length < Math.ceil(figs().length / 3) && Date.now() - (+localStorage.getItem('companion_relSuggestAt') || 0) > 7 * 86400000;
    if (apiKeyFor('companion_elevenKey') && !elevenVoiceCache.length) { try { await loadElevenVoices(true); } catch (e) { quietErr(e); } }
    const dupVoices = apiKeyFor('companion_elevenKey') ? voicesToSpread() : 0;
    const nm = l => l.slice(0, 6).map(x => (x.v || x.d.v).name.split(' ')[0]).join(', ') + (l.length > 6 ? ' …' : '');
    const lines = [
      mixPlan.length ? `• ${mixPlan.length} Charaktere für den bunten Mix umbauen (${mixPlan.slice(0, 6).map(x => x.d.v.name.split(' ')[0] + (x.dirs.length ? ' → ' + x.dirs.join('/') : '')).join(', ')}${mixPlan.length > 6 ? ' …' : ''})` : '',
      fieldList.length ? `• ${fieldList.length} Figuren: fehlende Felder ergänzen (${nm(fieldList)})` : '',
      ruleList.length ? `• ${ruleList.length} Figuren an die neuen Regeln anpassen:\n${ruleList.slice(0, 5).map(x => `   ${x.name.split(' ')[0]}: ${x.iss.map(i => i.t).join(', ')}`).join('\n')}${ruleList.length > 5 ? '\n   …' : ''}` : '',
      coreList.length ? `• ${coreList.length} Charakterkerne um fehlende Zeilen ergänzen (${nm(coreList)})` : '',
      faceList.length ? `• ${faceList.length} Figuren ohne Profilbild (${nm(faceList)}): ${faceNew ? `${faceNew} neue Bilder bei Venice (kosten Guthaben)` : ''}${faceNew && faceNew < faceList.length ? ', ' : ''}${faceNew < faceList.length ? `${faceList.length - faceNew} aus der Galerie` : ''}` : '',
      lookList.length ? `• ${lookList.length} Figuren: Bild-Merkmale erkennen` : '',
      sigList().length || mixPlan.length ? `• ${sigList().length + mixPlan.filter(m => (genOf(m.d.f.id).sig || 0) >= GEN.sig).length} neue Markenzeichen mit Gerätebewegung` : '',
      motionList().length ? `• ${motionList().length} Markenzeichen länger und natürlicher ausbauen, Geste und Satz bleiben (${nm(motionList())})` : '',
      introIds.size ? `• ${introIds.size} ausführliche Vorstellungen fürs Durchwischen schreiben${localStorage.getItem('companion_ttsSource') === 'elevenlabs' ? ` (vertont wird jede einmal beim ersten Anhören, je etwa 750 Zeichen)` : ''}` : '',
      mentions.length ? `• ${mentions.length} Namen aus Beschreibungen in Beziehungen verschieben` : '',
      wantRel ? '• ein paar neue Beziehungen vorschlagen lassen' : '',
      dupVoices ? `• ${dupVoices} doppelte/fehlende Stimmen neu verteilen` : '',
    ].filter(Boolean);
    const own = decide.length ? `\n\nDanach zeige ich dir ${decide.length === 1 ? 'eine Figur' : decide.length + ' Figuren'}, bei denen du selbst entscheidest (z. B. gleicher Name).` : '';
    if (!lines.length) { if (!openReviseFigures()) alert('Alles ist auf dem aktuellen Stand - nichts zu tun.'); return; }
    if (!confirm(`Das ist zu tun - nur Neues und Geändertes, alles andere bleibt unberührt:\n\n${lines.join('\n')}${own}\n\nBildschirm bitte anlassen. Alte Versionen bleiben erhalten; nochmal tippen hält an.`)) return;
    const rep = [];
    // 1. bunter Mix (nur, wer in dieser Generation noch nicht umgebaut wurde)
    let ok = 0;
    for (let i = 0; i < mixPlan.length && !stopped(); i++) {
      const x = mixPlan[i]; step(`Charakter ${i + 1}/${mixPlan.length}: ${x.d.v.name} …`);
      try { const r = await reshapeCharacter(characterFromVersion(x.d.f), x.hint); upd(x.d.f, Object.assign(r, { deviceStyle: '' })); genSet(x.d.f.id, { mix: GEN.mix, sig: 0, sigMotion: 0 }); ok++; rep.push(`${x.d.v.name}: ${x.dirs.length ? '→ ' + x.dirs.join(', ') : ''}${x.twin ? (x.dirs.length ? ', ' : '') + 'anders als ' + x.twin : ''}`); }
      catch (e) { rep.push(`${x.d.v.name}: Umbau ging nicht (${e.message})`); }
    }
    if (ok && !stopped()) { logEvent('msg', { role: 'system', text: `Bunter Mix: ${ok} von ${mixPlan.length} umgebaut. ` + rep.join(' · ') }); await rateFigures(stale(), (i, n) => step(`Neu einschätzen … ${Math.min(n, i + 6)}/${n}`)); }
    // 2. fehlende Felder
    const filled = [];
    for (let i = 0; i < fieldList.length && !stopped(); i++) { step(`Felder ${i + 1}/${fieldList.length} …`); try { const r = await upgradeFigure(fieldList[i].f, true); if (r && r.changed.length) filled.push(`${r.name}: ${r.changed.join(', ')}`); } catch (e) { quietErr(e); } }
    // 2b. neuere Regeln, fehlende Kernzeilen, Bild-Merkmale
    for (let i = 0; i < ruleList.length && !stopped(); i++) { step(`Regeln ${i + 1}/${ruleList.length}: ${ruleList[i].name} …`); try { const r = await rvFix(ruleList[i]); if (r && r.done.length) { filled.push(`${r.name}: ${r.done.join(', ')}`); const f = getFigure(ruleList[i].id), nv = f && latestVersion(f); if (nv) characters = characters.map(x => x.figureId === f.id ? Object.assign(x, { notes: nv.notes, appearance: nv.appearance }) : x); } } catch (e) { quietErr(e); } }
    for (let i = 0; i < coreList.length && !stopped(); i++) { const f = coreList[i].f; step(`Kern ${i + 1}/${coreList.length} …`); try { const core = await completeCore(characterFromVersion(f)); if (core) { upd(f, { core }); filled.push(`${latestVersion(f).name}: Kernzeilen`); } } catch (e) { quietErr(e); } }
    let faces = 0; const faceFail = [];
    for (let i = 0; i < faceList.length && !stopped(); i++) { const x = faceList[i]; step(`Profilbild ${i + 1}/${faceList.length}: ${x.v.name} …`); try { if (/galerie|neu/.test(await autoPortrait(x.f.id))) faces++; } catch (e) { faceFail.push(x.v.name + ' (Profilbild): ' + e.message); if (/^(401|402|403)\b/.test(e.message)) break; } }
    for (let i = 0; i < lookList.length && !stopped(); i++) { step(`Bild-Merkmale ${i + 1}/${lookList.length} …`); try { await autoPhantom(lookList[i].f.id, 'Aktualisierung'); } catch (e) { quietErr(e); } genSet(lookList[i].f.id, { look: 1 }); }
    // 3. Markenzeichen (ganz neu) und 4. nur Gerätebewegung
    let sigs = 0, motions = 0; const sigFail = faceFail;
    const SL = sigList();
    for (let i = 0; i < SL.length && !stopped(); i++) { const f = SL[i].f, n = latestVersion(f).name; step(`Markenzeichen ${i + 1}/${SL.length}: ${n} …`); try { const r = await freshSignature(characterFromVersion(f), otherSignatures(f.id)); upd(f, { signature: r.signature, sigMotion: r.motion, sigWords: r.words || '' }); genSet(f.id, { sig: GEN.sig, sigMotion: r.motion ? GEN.sigMotion : 0 }); sigs++; } catch (e) { sigFail.push(n + ': ' + e.message); } }
    const ML = motionList();
    for (let i = 0; i < ML.length && !stopped(); i++) { const f = ML[i].f, n = latestVersion(f).name; step(`Bewegung ${i + 1}/${ML.length}: ${n} …`); try { const was = latestVersion(f), m = await sigMotionFor(characterFromVersion(f), true), w = sigMotionFor.lastWords || was.sigWords || ''; if (m !== was.sigMotion || w !== was.sigWords) { upd(f, Object.assign({ sigMotion: m, sigWords: w }, sigMotionFor.lastSig ? { signature: sigMotionFor.lastSig } : {})); motions++; } genSet(f.id, { sigMotion: GEN.sigMotion }); } catch (e) { sigFail.push(n + ' (Bewegung): ' + e.message); } }
    // 5. Beziehungen
    let relTaken = 0, relNew = 0;
    if (!stopped()) {
      step('Beziehungen …');
      relMentions().forEach(m => { const { text, clean } = relExtract(m); if (!text) return; upd(m.f, clean); const old = relGet(m.f, m.g) || {}; relSet(m.f, m.g, { kind: old.kind || '', text: [old.text, text].filter(Boolean).join(' ').slice(0, 600), by: old.by || 'du' }); relTaken++; });
      if (wantRel) { safeSet('companion_relSuggestAt', String(Date.now())); try { (await relSuggest()).forEach(x => { if (!relGet(x.fa, x.fb)) { relSet(x.fa, x.fb, { kind: x.kind, text: x.text, by: 'Vorschlag' }); relNew++; } }); } catch (e) { quietErr(e); } }
    }
    // 5b. Vorstellungen - erst jetzt, wenn Charakter und Markenzeichen feststehen
    let intros = 0; const IL = introList();
    for (let i = 0; i < IL.length && !stopped(); i++) { step(`Vorstellung ${i + 1}/${IL.length}: ${IL[i].v.name} …`); try { await writeIntro(IL[i].f); intros++; } catch (e) { sigFail.push(IL[i].v.name + ' (Vorstellung): ' + e.message); } }
    // 6. Stimmen
    let voices = 0; if (!stopped() && dupVoices) { step('Stimmen …'); try { voices = await spreadVoices(null, true) || 0; } catch (e) { quietErr(e); } }
    try { renderFigureList(); } catch (e) { quietErr(e); }
    const Dn = charMapData().filter(d => d.ai), sim = Dn.length > 2 ? cmSimilarity(Dn) : null;
    const msg = `${stopped() ? 'Angehalten - beim nächsten Tippen geht es mit dem Rest weiter. ' : 'Fertig. '}\n${ok ? `Charaktere umgebaut: ${ok}\n${rep.join('\n')}\n` : ''}${filled.length ? `Felder ergänzt: ${filled.join('; ')}\n` : ''}${faces ? `Profilbilder: ${faces}\n` : ''}${sigs ? `Markenzeichen neu: ${sigs}\n` : ''}${motions ? `Markenzeichen ausgebaut: ${motions}\n` : ''}${intros ? `Vorstellungen: ${intros}\n` : ''}${sigFail.length ? `Nicht geklappt: ${sigFail.join('; ')}\n` : ''}${relTaken + relNew ? `Beziehungen: ${relTaken} übernommen, ${relNew} neu\n` : ''}${voices ? `Stimmen neu verteilt: ${voices}\n` : ''}${sim ? `\nKarte jetzt: ${sim.clusters.length} Grüppchen, ${sim.close.length} fast Doppelgänger` : ''}`;
    logEvent('msg', { role: 'system', text: 'Alle auf aktuellen Stand: ' + msg.replace(/\n+/g, ' · ') });
    alert(msg); if (!stopped()) openReviseFigures();
  } catch (e) { alert('Abgebrochen: ' + e.message); }
  finally { fullRefresh = null; btn.textContent = label; }
}


// ======================= FRÜHERE VERSIONEN =======================
// Das Originalbild einer älteren Version finden: über ihren eigenen Schlüssel
// oder - falls der inzwischen überschrieben wurde - über das Porträt in der
// Galerie, das vor der neueren Version entstanden ist.
async function fullImageKeyFor(figure, old, newer) {
  if (old.imageKey && (!newer || old.imageKey !== newer.imageKey)) { const u = await loadFullImage(old.imageKey).catch(() => null); if (u) return old.imageKey; }
  const before = newer && newer.created ? Date.parse(newer.created) : Date.now();
  const g = galleryFor(figure.id).filter(x => x.type === 'image' && /Porträt/.test(x.note || '') && x.t <= before + 60000).sort((a, b) => b.t - a.t)[0];
  if (!g) return '';
  const blob = await dbGet(STORE_IMAGES, g.key).catch(() => null);
  if (!blob) return '';
  const key = 'img_' + figure.id + '_r' + Date.now();
  await dbPut(STORE_IMAGES, key, blob);
  return key;
}
// Nur das Bild einer älteren Version in die aktuelle übernehmen
async function restoreImageFrom(figure, vnum) {
  const cur = latestVersion(figure), old = findVersion(figure, vnum);
  if (!old || !old.image) return false;
  const newerThanOld = figure.versions.filter(x => x.v > old.v).sort((a, b) => a.v - b.v)[0];
  const key = await fullImageKeyFor(figure, old, newerThanOld);
  cur.image = old.image; cur.imageKey = key || '';
  cur.lookTag = ''; cur.lookTagSrc = '';
  saveArchive();
  hiResCache.clear();
  setTimeout(() => autoPhantom(figure.id, 'Bild zurückgeholt'), 300);
  return true;
}
// Ganze ältere Version wiederherstellen - neue Felder aus der aktuellen ergänzen
async function restoreVersion(figure, vnum) {
  const cur = latestVersion(figure), old = findVersion(figure, vnum);
  if (!old) return false;
  const c = characterFromVersion(figure, vnum, old.isUser);
  ['signature', 'styleExamples', 'voiceDescription', 'userStyle'].forEach(k => { if (!(c[k] || '').trim() && (cur[k] || '').trim()) c[k] = cur[k]; });
  if ((!c.phantom || !Object.keys(c.phantom).length) && cur.phantom) c.phantom = Object.assign({}, cur.phantom);
  if (!c.elevenVoice && cur.elevenVoice) c.elevenVoice = cur.elevenVoice;
  if (old.image) { const newer = figure.versions.filter(x => x.v > old.v).sort((a, b) => a.v - b.v)[0]; c.image = old.image; c.imageKey = await fullImageKeyFor(figure, old, newer); }
  c.lookTag = ''; c.lookTagSrc = '';
  storeCharacterVersion(c, true);
  saveArchive(); hiResCache.clear();
  return true;
}
// ---------- Heute zurücksetzen und neu aufbereiten ----------
// Für jede Figur: alle heute entstandenen Versionen verwerfen, vom letzten
// Stand davor ausgehen (samt dessen Porträt), Gutes von heute übernehmen
// (Markenzeichen, Tonfall, Stimmbeschreibung - wo der alte Stand nichts hatte)
// und die Bild-Merkmale aus dem alten Porträt neu erkennen.
function startOfToday() { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); }
function todaysVersions(f) { const cut = startOfToday(); return f.versions.filter(x => x.created && Date.parse(x.created) >= cut); }
function rollbackCandidates() {
  const cut = startOfToday();
  return figureArchive.filter(f => { const v = latestVersion(f); if (!v || v.isUser) return false; const t = todaysVersions(f); return t.length && f.versions.some(x => !x.created || Date.parse(x.created) < cut); });
}
async function rollbackAndRefresh(btn) {
  const cand = rollbackCandidates();
  if (!cand.length) { alert('Heute wurde keine Figur verändert, die es schon vorher gab.'); return 0; }
  const cut = startOfToday();
  let n = 0; const report = [];
  for (const f of cand) {
    if (btn) btn.textContent = `Setze zurück … ${n + 1}/${cand.length}`;
    try {
      const today = todaysVersions(f).sort((a, b) => b.v - a.v);
      const newestToday = today[0];
      const base = f.versions.filter(x => !x.created || Date.parse(x.created) < cut).sort((a, b) => b.v - a.v)[0];
      // Originalporträt von vorher sichern, bevor die heutigen Versionen verschwinden
      let key = '';
      if (base.image) {
        const sameKey = today.some(x => x.imageKey && x.imageKey === base.imageKey);
        if (base.imageKey && !sameKey && await loadFullImage(base.imageKey).catch(() => null)) key = base.imageKey;
        else {
          const g = galleryFor(f.id).filter(x => x.type === 'image' && /Porträt/.test(x.note || '') && x.t < cut).sort((a, b) => b.t - a.t)[0];
          const blob = g && await dbGet(STORE_IMAGES, g.key).catch(() => null);
          if (blob) { key = 'img_' + f.id + '_r' + Date.now(); await dbPut(STORE_IMAGES, key, blob); }
        }
      }
      // Heutige Versionen verwerfen (ihre Bilder bleiben in der Galerie)
      f.versions = f.versions.filter(x => !today.includes(x));
      const c = characterFromVersion(f, base.v, false);
      ['signature', 'styleExamples', 'voiceDescription'].forEach(k => { if (!(c[k] || '').trim() && (newestToday[k] || '').trim()) c[k] = newestToday[k]; });
      if (!c.elevenVoice && newestToday.elevenVoice) c.elevenVoice = newestToday.elevenVoice;
      c.image = base.image; c.imageKey = key;
      c.lookTag = ''; c.lookTagSrc = ''; c.phantom = {};
      storeCharacterVersion(c, true);
      saveArchive();
      // Besetzung auf den neuen Stand bringen
      characters = characters.map(x => x.figureId === f.id ? characterFromVersion(f) : x);
      n++; report.push(`${base.name}: Stand vom ${new Date(base.created || Date.now()).toLocaleDateString('de-DE')}${key ? ', Porträt in voller Größe' : (base.image ? ', Porträt nur als Vorschau' : '')}`);
    } catch (e) { report.push(`${(latestVersion(f) || {}).name}: Fehler (${e.message})`); }
  }
  saveCharacters(); hiResCache.clear();
  // Fehlende Felder ergänzen und Merkmale aus dem (alten) Porträt erkennen
  for (let i = 0; i < cand.length; i++) {
    if (btn) btn.textContent = `Bereite neu auf … ${i + 1}/${cand.length}`;
    try { await upgradeFigure(cand[i], true); } catch (e) { quietErr(e); }
    try { await autoPhantom(cand[i].id, 'zurückgesetzt'); } catch (e) { quietErr(e); }
  }
  if (btn) btn.textContent = '↩︎ Heute zurücksetzen & neu aufbereiten';
  try { renderFigureList(); } catch (e) { quietErr(e); }
  alert(`${n} Figuren auf den Stand vor heute zurückgesetzt und neu aufbereitet:\n` + report.join('\n'));
  return n;
}


function renderVersions(host, figure) {
  const vs = figure.versions.slice().sort((a, b) => b.v - a.v);
  if (vs.length < 2) { host.innerHTML = ''; return; }
  host.innerHTML = `<details style="margin-top:18px;"><summary style="cursor:pointer; font-size:11px; letter-spacing:0.12em; text-transform:uppercase; color:var(--gold);">🕘 Frühere Versionen (${vs.length - 1})</summary><div id="verList"></div></details>`;
  const list = host.querySelector('#verList');
  vs.slice(1).forEach(old => {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex; align-items:center; gap:10px; padding:8px 0; border-top:1px solid var(--line);';
    const date = old.created ? new Date(old.created).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '';
    row.innerHTML = `${old.image ? `<img src="${esc(old.image)}" alt="" style="width:48px; height:64px; object-fit:cover; border-radius:8px;">` : '<div style="width:48px; height:64px; border-radius:8px; background:var(--bg);"></div>'}<div style="flex:1; font-size:13px;">Version ${old.v}${date ? ' · ' + date : ''}<div style="font-size:12px; color:var(--text-dim);">${old.image && old.image !== vs[0].image ? 'anderes Porträt' : 'gleiches Porträt'}</div></div>`;
    const mk = (t, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-secondary'; b.style.cssText = 'width:auto; padding:6px 10px; font-size:12.5px;'; b.textContent = t; b.onclick = fn; return b; };
    if (old.image && old.image !== vs[0].image) row.appendChild(mk('Nur Bild', async (e) => { e.currentTarget.disabled = true; await restoreImageFrom(figure, old.v); showFigureCard(figure); }));
    row.appendChild(mk('Wiederherstellen', async (e) => { if (!confirm(`Version ${old.v} als neue Version wiederherstellen? Neuere Felder (Markenzeichen, Stimme …) werden ergänzt, wo die alte Version nichts hatte.`)) return; e.currentTarget.disabled = true; await restoreVersion(figure, old.v); showFigureCard(figure); }));
    list.appendChild(row);
  });
}

// ======================= PORTFOLIO =======================

async function generateImageDirect(prompt, seed, noRetry) {
  const key = apiKeyFor('companion_apiKey_venice');
  if (!key) throw new Error('Kein Venice-Schlüssel.');
  const model = modelFor('companion_imageModel') || 'venice-sd35';
  const res = await fetchWithRetry('https://api.venice.ai/api/v1/image/generate', {
    method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, prompt: prompt.slice(0, 1400), negative_prompt: 'child, teen, minor, young-looking, childlike, text, watermark, distorted face, extra limbs, deformed hands'
      + (/\b(nude|naked)\b/i.test(prompt) ? ', clothes, clothing, bra, panties' : ''), width: 832, height: 1216, format: 'webp', safe_mode: false, hide_watermark: true, ...(seed ? { seed } : {}) }),
  });
  if (!res.ok) {
    let d = ''; try { d = JSON.stringify(await res.json()).slice(0, 200); } catch (e) { quietErr(e); }
    if (res.status === 400 && seed && !noRetry) return generateImageDirect(prompt, 0, true);
    throw new Error('Bildfehler ' + res.status + (d ? ': ' + d : ''));
  }
  if (res.headers.get('x-venice-is-blurred') === 'true' || res.headers.get('x-venice-is-content-violation') === 'true') throw new Error('Vom Anbieter unkenntlich gemacht.');
  const body = await res.json();
  const b64 = (Array.isArray(body.images) && body.images[0]) || (body.data && body.data[0] && body.data[0].b64_json);
  if (!b64) throw new Error('Kein Bild erhalten.');
  return 'data:image/webp;base64,' + b64;
}
// ---------- Porträt als Vorlage (Venice /image/edit) ----------
// Nur qwen-edit-uncensored erlaubt laut Venice Aktbilder; die anderen
// Bearbeitungsmodelle lehnen ab oder machen unkenntlich. Ein früher
// eingetragenes zensiertes Modell wird deshalb auf das offene umgestellt.
function refModel() {
  const set = (localStorage.getItem('companion_refModel') || '').trim();
  if (!set || /^(qwen-image-2-edit|qwen-image-2-pro-edit|firered-image-edit)$/.test(set)) return 'qwen-edit-uncensored';
  return set;
}
// 4.73: Szenenbilder nutzen das Porträt jetzt standardmäßig als Vorlage (gleiches Gesicht in jedem Bild);
// nur wer es ausdrücklich abgeschaltet hat, bekommt weiter Bilder allein aus der Beschreibung.
function refOn(kind) { return localStorage.getItem(kind === 'scene' ? 'companion_refScenes' : 'companion_refPortfolio') !== 'false'; }
// Bilder aus der Datenbank kommen als blob:-Adresse - die kennt nur dieser
// Browser. Für Venice muss daraus echtes Base64 werden (vorher ging statt des
// Bildes nichts mit: „image: Required").
async function asDataUrl(u, max) {
  u = String(u || '');
  if (!u) return '';
  if (!u.startsWith('data:')) {
    const blob = await (await fetch(u)).blob();
    u = await new Promise((r, j) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.onerror = j; fr.readAsDataURL(blob); });
  }
  return max ? await downscaleDataUrl(u, max) : u;
}
async function editFromReference(refDataUrl, prompt) {
  const key = apiKeyFor('companion_apiKey_venice');
  if (!key) throw new Error('Kein Venice-Schlüssel.');
  refDataUrl = await asDataUrl(refDataUrl, 1536);
  if (!refDataUrl.includes(',') || refDataUrl.length < 1000) throw new Error('Vorlage nicht lesbar');
  const res = await fetchWithRetry('https://api.venice.ai/api/v1/image/edit', {
    method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    // safe_mode steht bei Venice standardmäßig an - dann wird jedes Aktbild
    // abgelehnt oder unkenntlich gemacht und die App fiel still auf Text zurück.
    body: JSON.stringify({ model: refModel(), prompt: prompt.slice(0, 1400), image: String(refDataUrl).split(',')[1], safe_mode: false, aspect_ratio: '2:3', output_format: 'webp' }),
  });
  if (!res.ok) { let d = ''; try { d = (await res.text()).slice(0, 200); } catch (e) { quietErr(e); } throw new Error('Bearbeitung ' + res.status + (d ? ': ' + d : '')); }
  if (res.headers.get('x-venice-is-blurred') === 'true' || res.headers.get('x-venice-is-content-violation') === 'true') throw new Error('vom Anbieter unkenntlich gemacht');
  const ct = res.headers.get('content-type') || '';
  let blob;
  if (/json/.test(ct)) { const j = await res.json(); const b64 = (j.images && j.images[0]) || (j.data && j.data[0] && j.data[0].b64_json); if (!b64) throw new Error('kein Bild in der Antwort'); blob = await (await fetch('data:image/png;base64,' + b64)).blob(); }
  else blob = await res.blob();
  if (!blob || blob.size < 2000) throw new Error('leeres Bild');
  return await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
}
// Mehrere Personen: Venice „multi-edit" nimmt bis zu 3 Bilder. Jede Person
// bekommt ihr eigenes Vorlagenbild; der Prompt sagt, wer auf welchem ist.
async function multiEditFromReferences(refs, prompt) {
  const key = apiKeyFor('companion_apiKey_venice');
  if (!key) throw new Error('Kein Venice-Schlüssel.');
  const images = [];
  for (const r of refs.slice(0, 3)) images.push(await asDataUrl(r.url, 1280));
  const res = await fetchWithRetry('https://api.venice.ai/api/v1/image/multi-edit', {
    method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ modelId: refModel(), prompt: prompt.slice(0, 1490), images, safe_mode: false, aspect_ratio: '2:3', output_format: 'webp' }),
  });
  if (!res.ok) { let d = ''; try { d = (await res.text()).slice(0, 200); } catch (e) { quietErr(e); } throw new Error('Mehrfach-Bearbeitung ' + res.status + (d ? ': ' + d : '')); }
  if (res.headers.get('x-venice-is-blurred') === 'true' || res.headers.get('x-venice-is-content-violation') === 'true') throw new Error('vom Anbieter unkenntlich gemacht');
  const blob = await res.blob();
  if (!blob || blob.size < 2000) throw new Error('leeres Bild');
  return await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
}
function multiReferencePrompt(refs, scene) {
  const who = refs.map((r, i) => `image ${i + 1} shows ${r.who}`).join('; ');
  return `Reference photos: ${who}. Create ONE new photorealistic photo showing all ${refs.length} of these people together, each one exactly as in their own reference image - same face, facial features, ears, eye colour, hair colour and hairstyle, skin tone, body shape and proportions. Do not merge or swap their features. Scene: ${scene}. Adults only.`;
}
function referencePrompt(shot, gender) {
  const man = /^m(ae|ä)nnlich|^male|^man$/i.test(String(gender || ''));
  return man
    ? `Use the man in the reference image as the exact same person: keep his face, facial features, beard or stubble, eye colour, hair colour and hairstyle, skin tone, body shape and proportions identical. He stays clearly male. Create a new photorealistic photo of him: ${shot}. Adults only.`
    : `Use the woman in the reference image as the exact same person: keep her face, facial features, ears, eye colour, hair colour and hairstyle, skin tone, body shape and proportions identical. Create a new photorealistic photo of her: ${shot}. Adults only.`;
}

const PORTFOLIO_SHOTS = [
  ['Porträt', 'professional portrait photo, head and shoulders, wearing {outfit}, {place0}, soft natural light, shallow depth of field, looking into the camera'],
  ['Outfit', 'full body photo, standing, wearing {outfit}, {pose}, {place1}, natural light'],
  ['Akt', 'artistic nude photo, fully naked, {nudepose}, {place3}, soft cinematic light, full body visible'],
];
// Orte, die zur Figur passen (Elfe: Wald, Lichtung, Bach; Feuerwehrfrau:
// Kletterhalle, Hafen …). Einmal je Figur erfunden, dann gespeichert; jeder
// Portfolio-Durchgang zieht daraus neu - so wiederholen sich die Orte nicht.
async function portfolioPlaces(figure) {
  const v = latestVersion(figure);
  const src = appearanceHash((v.appearance || '') + '|' + (v.notes || ''));
  if (!(Array.isArray(v.places) && v.places.length >= 4 && v.placesSrc === src)) {
    try {
      const provider = localStorage.getItem('companion_llmProvider') || 'venice';
      const raw = await callProvider(provider, `Nenne 8 unterschiedliche Orte für Fotos dieser Figur - passend zu ihrer Art, Herkunft, ihrem Beruf und Wesen (eine Waldelfe gehört in Wald, Lichtung, Bachlauf, Baumhaus, Mondlicht; eine Feuerwehrfrau in Kletterhalle, Hafen, Wache …). Abwechslungsreich: drinnen und draußen, Tag und Nacht. Schlafzimmer oder Schloss nur, wenn es wirklich zu ihr passt.
Name: ${v.name}
Aussehen: ${String(v.appearance || '').slice(0, 600)}
Wesen: ${String(v.notes || '').slice(0, 700)}
Jeder Ort als kurze englische Bildbeschreibung (6 bis 14 Wörter, mit Licht und Stimmung), z. B. "on a mossy rock beside a forest stream, dappled morning sunlight".
Antworte NUR als JSON-Array mit 8 Strings.`, [{ role: 'user', content: 'Gib das JSON-Array zurück.' }], 0.9, taskBudget('draft', 700), { task: 'draft' });
      const m = String(raw || '').match(/\[[\s\S]*\]/);
      const arr = m ? JSON.parse(m[0]).map(x => String(x).replace(/["„“”]/g, '').trim()).filter(x => x.length > 8).slice(0, 10) : [];
      if (arr.length >= 4) { v.places = arr; v.placesSrc = src; saveArchive(); }
    } catch (e) { quietErr(e); }
  }
  const pool = (Array.isArray(v.places) && v.places.length >= 4) ? v.places.slice() : ['in a sunlit loft apartment', 'on a quiet beach at golden hour', 'in a cozy cabin by the fireplace', 'in a lush garden with soft evening light', 'on a rooftop terrace at dusk'];
  for (let k = pool.length - 1; k > 0; k--) { const r = Math.floor(Math.random() * (k + 1)); [pool[k], pool[r]] = [pool[r], pool[k]]; }
  return pool;
}
async function makePortfolio(figure, btn, opts) {
  opts = opts || {};
  const v = latestVersion(figure); if (!v || v.isNarrator || (v.isUser && !opts.allowMe)) return 0;
  const man = /^m(ae|ä)nnlich|^male|^man$/i.test(String(v.gender || ''));
  const want = opts.max == null ? PORTFOLIO_SHOTS.length : opts.max;
  if (want <= 0) return 0;
  const c = characterFromVersion(figure);
  try { await ensureLookTag(c); } catch (e) { quietErr(e); }
  const st = figureStats(figure);
  const look = [c.lookTag || '', phantomPhrase(c.phantom, PHANTOM_FIELDS)].filter(Boolean).join(', ');
  const outfit = ((String(v.appearance || '').match(/Kleidung\s*:\s*(.+)/i) || [])[1] || 'a stylish outfit').slice(0, 120);
  const pose = man ? 'relaxed confident pose' : st.dom >= 60 ? 'confident pose, hands on hips' : st.soft >= 60 ? 'relaxed gentle pose, soft smile' : 'playful pose, looking over the shoulder';
  const nudepose = man ? 'standing relaxed, facing the camera, full frontal, full body' : st.dom >= 60 ? 'standing confidently, one hand on her hip, dominant gaze' : st.soft >= 60 ? 'lying on her side, tender look' : 'kneeling, playful smile';
  if (btn) btn.textContent = 'Suche passende Orte …';
  const places = await portfolioPlaces(figure);
  const fill = t => t.replace('{outfit}', outfit).replace('{pose}', pose).replace('{nudepose}', nudepose).replace(/\{place(\d)\}/g, (_, k) => places[+k % places.length]);
  let n = 0;
  // Das vorhandene Porträt als Vorlage - das erste Bild (Porträt) ist es dann selbst
  let ref = null, refLow = false;
  if ((refOn('portfolio') || v.anchorKey) && hasRef(v)) { try { const r = await refInfo(v); ref = r.url || null; refLow = r.low; } catch (e) { quietErr(e); } }
  // Ein pixeliges Vorschaubild kommt nicht selbst als Porträt in die Galerie - das Porträt wird dann neu gemacht
  if (ref && !refLow && n < want) { try { if (!galleryFor(figure.id).some(g => /Porträt/.test(g.note || ''))) { await galleryAdd(ref, 'image', [figure.id], 'Portfolio · Porträt'); n++; } } catch (e) { quietErr(e); } }
  // Welche Aufnahmen fehlen noch? Erst die Arten, die es von ihr noch nicht gibt,
  // dann der Reihe nach weiter - so wiederholt sich beim Auffüllen nichts.
  const have = portfolioImages(figure).map(g => String(g.note || '').replace(/^Portfolio · /, ''));
  const order = PORTFOLIO_SHOTS.map((s, i) => i).filter(i => !(ref && !refLow && i === 0)).sort((a, b) => (have.includes(PORTFOLIO_SHOTS[a][0]) ? 1 : 0) - (have.includes(PORTFOLIO_SHOTS[b][0]) ? 1 : 0));
  for (let j = 0; j < order.length && n < want; j++) {
    const i = order[j];
    if (opts.stop && opts.stop()) break;
    if (btn) btn.textContent = `Fotografiere ${n + 1}/${want} …`;
    const [label, tpl0] = PORTFOLIO_SHOTS[i];
    // Männer-Akt: Die Bildmodelle glätten den Intimbereich sonst gern weg
    // („artistic nude" wird zur Puppe ohne Penis) - deshalb ausdrücklich benennen.
    const tpl = man ? tpl0.replace(/\bher\b/g, 'his').replace('seductive look', 'confident look').replace('artistic nude photo, fully naked', 'realistic nude photo, fully naked, anatomically correct adult man, his penis and testicles clearly and naturally visible, realistic genitals, not censored, not smoothed') : tpl0;
    // Hinterlegte Beschreibung des Intimbereichs (beim Ich: Penis) gehört in jedes
    // Akt- und Halbakt-Bild - auch in den Auftrag über die Vorlage, sonst erfindet
    // das Modell etwas oder lässt es weg.
    const intim = /Akt/.test(label) && typeof intimatePhrase === 'function' ? intimatePhrase(c) : '';
    const shot = fill(tpl) + (intim ? `. Intimate area, exactly as described: ${intim}` : '');
    const prompt = `Photorealistic, adult ${man ? 'man' : 'woman'}. ${look}. ${shot}. Adults only.`;
    let url = null, how = 'Beschreibung';
    if (ref) {
      try { url = await editFromReference(ref, referencePrompt(shot, v.gender)); how = 'Vorlage (' + refModel() + (refLow ? ', nur Vorschaubild - Original fehlt' : '') + ')'; }
      catch (e) { const t = `Portfolio ${v.name} (${label}): Vorlage ging nicht (${e.message}) - erzeuge aus der Beschreibung.`; if (v.anchorKey) addMsg('system', t); else logEvent('msg', { role: 'system', text: t }); }
    }
    try {
      // Jedes Mal ein neuer Seed - sonst kamen bei jedem Druck dieselben Bilder
      if (!url) url = await generateImageDirect(prompt, 1 + Math.floor(Math.random() * (SEED_MAX - 1)));
      await galleryAdd(url, 'image', [figure.id], 'Portfolio · ' + label);
      logEvent('msg', { role: 'system', text: `Portfolio ${v.name} (${label}) über ${how}${intim ? ', mit hinterlegter Intim-Beschreibung' : ''}.` });
      n++;
    } catch (e) { logEvent('msg', { role: 'system', text: `Portfolio ${v.name} (${label}): ${e.message}` }); }
  }
  if (btn) btn.textContent = n ? `✓ ${n} Bilder in der Galerie` : 'Fehlgeschlagen';
  return n;
}
const portfolioQueue = [];
let portfolioBusy = false;
function queuePortfolio(id) {
  if (localStorage.getItem('companion_autoPortfolio') === 'false') return;
  portfolioQueue.push(id);
  if (portfolioBusy) return;
  portfolioBusy = true;
  (async () => { while (portfolioQueue.length) { const f = figureArchive.find(x => x.id === portfolioQueue.shift()); if (f) { try { await makePortfolio(f); } catch (e) { quietErr(e); } } } portfolioBusy = false; })();
}
function portfolioImages(figure) { return galleryFor(figure.id).filter(g => g.type === 'image' && /Portfolio/.test(g.note || '')).reverse(); }

// ======================= DURCHSWIPEN =======================
const sw = { list: [], i: 0, img: 0, urls: [] };
function swipePairs() {
  const out = [], seen = new Set(), key = (a, b) => [a.id, b.id].sort().join('|');
  relList().forEach(x => { const k = key(x.fa, x.fb); if (seen.has(k)) return; seen.add(k); out.push({ pair: true, fa: x.fa, fb: x.fb, kind: x.r.kind || 'Beziehung', text: x.r.text || '' }); });
  try { const D = charMapData().filter(d => d.ai); if (D.length >= 3) cmSimilarity(D).far.slice(0, 3).concat(cmSimilarity(D).far.slice(3, 6) || []).forEach(p => { const k = key(p.a.f, p.b.f); if (seen.has(k)) return; seen.add(k); out.push({ pair: true, fa: p.a.f, fb: p.b.f, kind: 'Gegensätze', text: `Laut Charakter-Karte liegen die beiden besonders weit auseinander - ${p.a.top} trifft ${p.b.top}.` }); }); } catch (e) { quietErr(e); }
  return out.sort(() => Math.random() - 0.5);
}
async function openSwipe() {
  const btn = document.getElementById('swPairs'); if (btn) { btn.style.borderColor = sw.pairMode ? 'var(--gold)' : ''; btn.textContent = sw.pairMode ? '👤 Einzeln' : '👥 Paare'; }
  if (sw.pairMode) { sw.list = swipePairs(); sw.i = 0; els.swipeView.style.display = 'flex'; if (!sw.list.length) { showToast('Noch keine Paare - lege unter „💞 Beziehungen" welche an oder öffne einmal die Charakter-Karte'); sw.pairMode = false; return openSwipe(); } return renderSwipe(); }
  sw.list = figureArchive.filter(f => { const v = latestVersion(f); return v && !v.isUser && !v.isNarrator; }).sort(() => Math.random() - 0.5);
  sw.i = 0;
  els.swipeView.style.display = 'flex';
  renderSwipe();
}
// Galeriebilder zuerst, das Profilbild ganz hinten - und nur einmal (die
// Portfolio-Kopie des Porträts wird übersprungen).
async function swImages(figure) {
  const v = latestVersion(figure); const urls = [];
  const pics = galleryFor(figure.id).filter(g => g.type === 'image' && !/Porträt/.test(g.note || '')).slice().reverse().slice(0, 6);
  for (const g of pics) { const b = await dbGet(STORE_IMAGES, g.key).catch(() => null); if (b) urls.push(URL.createObjectURL(b)); }
  const main = await hiResUrl(v); if (main) urls.push(main);
  return urls;
}
async function renderPairCard(stage, P) {
  const va = latestVersion(P.fa), vb = latestVersion(P.fb);
  const card = document.createElement('div'); card.className = 'sw-card';
  const [ua, ub] = await Promise.all([hiResUrl(va).catch(() => va.image), hiResUrl(vb).catch(() => vb.image)]);
  card.innerHTML = `<div style="position:absolute; inset:0; display:flex;"><img alt="" src="${esc(ua || va.image || '')}" style="width:50%; height:100%; object-fit:cover; object-position:50% 20%;"><img alt="" src="${esc(ub || vb.image || '')}" style="width:50%; height:100%; object-fit:cover; object-position:50% 20%; border-left:2px solid var(--bg);"></div>
    <div class="sw-info"><div style="font-family:var(--font-display); font-size:28px; font-weight:600;">${esc(va.name.split(' ')[0])} & ${esc(vb.name.split(' ')[0])}</div><div style="font-size:13px; color:var(--gold); margin:2px 0 6px;">${esc(P.kind)}</div><div style="font-size:14px; line-height:1.45;">${esc(P.text).slice(0, 260)}</div><div style="font-size:12px; opacity:0.65; margin-top:8px;">→ beide in die Szene · ↑ jetzt mit beiden · ← weiter</div></div>`;
  stage.appendChild(card);
  let x0 = 0, y0 = 0, dx = 0, dy = 0, down = false;
  card.addEventListener('pointerdown', e => { down = true; x0 = e.clientX; y0 = e.clientY; dx = dy = 0; card.style.transition = 'none'; card.setPointerCapture(e.pointerId); });
  card.addEventListener('pointermove', e => { if (!down) return; dx = e.clientX - x0; dy = e.clientY - y0; card.style.transform = `translate(${dx}px, ${Math.min(0, dy)}px) rotate(${dx / 20}deg)`; });
  card.addEventListener('pointerup', () => { down = false; card.style.transition = ''; if (dx > 110) return swipeAct('yes'); if (dx < -110) return swipeAct('no'); if (dy < -120) return swipeAct('chat'); card.style.transform = ''; });
}
async function renderSwipe() {
  const stage = els.swStage; stage.innerHTML = '';
  if (sw.list[sw.i] && sw.list[sw.i].pair) { els.swCount.textContent = `${sw.i + 1}/${sw.list.length}`; return renderPairCard(stage, sw.list[sw.i]); }
  if (sw.i >= sw.list.length) { stage.innerHTML = '<div style="position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:10px; text-align:center;"><div style="font-size:40px;">✨</div><div>Alle durch.</div><button type="button" class="btn-secondary" id="swAgain" style="width:auto;">Nochmal von vorn</button></div>'; document.getElementById('swAgain').onclick = openSwipe; els.swCount.textContent = ''; return; }
  const f = sw.list[sw.i], v = latestVersion(f), st = figureStats(f);
  els.swCount.textContent = `${sw.i + 1}/${sw.list.length}`;
  const card = document.createElement('div'); card.className = 'sw-card';
  card.innerHTML = `<img alt="" src="${esc(v.image || '')}"><div class="sw-dots"></div><div class="sw-info"><div style="font-family:var(--font-display); font-size:32px; font-weight:600;">${esc(v.name)}</div><div style="font-size:13.5px; color:var(--text-dim); margin:2px 0 8px;">${esc(figureGist(v))}</div>${statRow('Dominant', st.dom, 'var(--accent)')}${statRow('Zärtlich', st.soft, '#b98fd6')}${st.pref != null ? statRow('Puls-Wert', 40 + st.pref * 6, 'var(--gold)') : ''}<div style="font-size:12px; color:var(--text-dim); margin-top:8px;">Tippen: Rückseite · Seiten antippen: Bilder · ← weiter · → in die Szene · ↑ allein mit ihr</div></div>`;
  stage.appendChild(card);
  const img = card.querySelector('img'), dots = card.querySelector('.sw-dots');
  sw.urls = await swImages(f); sw.img = 0;
  const showImg = () => { if (sw.urls[sw.img]) img.src = sw.urls[sw.img]; dots.innerHTML = sw.urls.length > 1 ? sw.urls.map((_, k) => `<span class="${k === sw.img ? 'on' : ''}"></span>`).join('') : ''; };
  showImg();
  if (!portfolioImages(f).length && localStorage.getItem('companion_autoPortfolio') !== 'false') {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-secondary'; b.textContent = '📸 Portfolio erstellen';
    b.style.cssText = 'position:absolute; top:22px; right:14px; width:auto; padding:8px 12px; font-size:13px; z-index:2;';
    b.onclick = async (e) => { e.stopPropagation(); b.disabled = true; await makePortfolio(f, b); sw.urls = await swImages(f); showImg(); };
    card.appendChild(b);
  }
  stopSigMoment(true);
  if (parseSigMotion(v.sigMotion)) {
    // Häkchen „Markenzeichen spüren": an = beim Weiterwischen startet es auf jeder Karte von selbst; ▶ spielt es jetzt
    const auto = () => localStorage.getItem('companion_swipeSigAuto') !== '0';
    const box = document.createElement('div');
    box.style.cssText = 'position:absolute; top:22px; left:14px; z-index:2; display:flex; gap:6px; align-items:center;';
    box.innerHTML = `<label class="btn-secondary" style="display:flex; align-items:center; gap:6px; width:auto; padding:7px 10px; font-size:13px; margin:0; cursor:pointer;"><input type="checkbox" style="width:auto; margin:0;"${auto() ? ' checked' : ''}>🎛️ Markenzeichen</label><button type="button" class="btn-secondary" style="width:auto; padding:7px 11px; font-size:13px;" title="Jetzt abspielen">▶</button>`;
    ['pointerdown', 'pointerup'].forEach(ev => box.addEventListener(ev, e => e.stopPropagation()));
    const cb = box.querySelector('input');
    cb.onchange = (e) => { e.stopPropagation(); safeSet('companion_swipeSigAuto', cb.checked ? '1' : '0'); if (cb.checked) swvPlay(f, card, true, true); else stopSigMoment(true); };
    box.querySelector('button').onclick = (e) => { e.stopPropagation(); swvPlay(f, card, true, true); };   // springt gleich zu der Stelle, an der es losgeht
    card.appendChild(box);
    // stellt sie sich selbst vor, bringt die Vorstellung das Markenzeichen mit (swvPlay)
    if (auto() && !swv.on) setTimeout(() => { if (sw.list[sw.i] === f && els.swipeView.style.display !== 'none') playSigMoment(v, f.id, { quiet: true }); }, 450);
  }
  // Gesten
  let x0 = 0, y0 = 0, dx = 0, dy = 0, down = false, moved = false;
  card.addEventListener('pointerdown', e => { down = true; moved = false; x0 = e.clientX; y0 = e.clientY; dx = dy = 0; card.style.transition = 'none'; card.setPointerCapture(e.pointerId); });
  card.addEventListener('pointermove', e => { if (!down) return; dx = e.clientX - x0; dy = e.clientY - y0; if (Math.abs(dx) + Math.abs(dy) > 8) moved = true; card.style.transform = `translate(${dx}px, ${Math.min(0, dy)}px) rotate(${dx / 20}deg)`; });
  card.addEventListener('pointerup', e => {
    down = false; card.style.transition = '';
    if (dx > 110) return swipeAct('yes'); if (dx < -110) return swipeAct('no'); if (dy < -120) return swipeAct('chat');
    card.style.transform = '';
    if (!moved) {
      const r = card.getBoundingClientRect(), rel = (e.clientX - r.left) / r.width;
      if (rel < 0.28 && sw.img > 0) { sw.img--; showImg(); }
      else if (rel > 0.72 && sw.img < sw.urls.length - 1) { sw.img++; showImg(); }
      else flipSwipe(card, f);
    }
  });
}
function flipSwipe(card, f) {
  const ex = card.querySelector('.sw-back'); if (ex) { ex.remove(); return; }
  const v = latestVersion(f); const rel = relList().filter(x => x.fa === f || x.fb === f).map(x => `${latestVersion(x.fa === f ? x.fb : x.fa).name}: ${relText(x.r)}`);
  const diary = (diaries()[f.id] || []).slice(-1)[0];
  const back = document.createElement('div'); back.className = 'sw-back';
  back.innerHTML = `<div style="font-family:var(--font-display); font-size:28px; font-weight:600;">${esc(v.name)}</div>
    ${v.signature ? `<div style="margin-top:12px;"><div style="font-size:11px; letter-spacing:0.12em; text-transform:uppercase; color:var(--gold);">Markenzeichen</div><div style="font-size:14.5px; line-height:1.5;">${esc(v.signature)}</div>${parseSigMotion(v.sigMotion) ? `<div style="font-size:12.5px; line-height:1.45; opacity:0.75; margin-top:4px;">🎛️ ${esc(sigMotionHuman(parseSigMotion(v.sigMotion)))}</div>` : ''}</div>` : ''}
    ${!v.isUser && !v.isNarrator ? `<div style="margin-top:12px;"><div style="font-size:11px; letter-spacing:0.12em; text-transform:uppercase; color:var(--gold);">Handschrift am Gerät</div><div style="font-size:14.5px; line-height:1.5;">${esc((v.deviceStyle || '').trim() || deviceStyleAuto(v))}</div></div>` : ''}
    ${v.styleExamples ? `<div style="margin-top:12px;"><div style="font-size:11px; letter-spacing:0.12em; text-transform:uppercase; color:var(--gold);">So spricht sie</div>${v.styleExamples.split('\n').filter(Boolean).slice(0, 3).map(l => `<div style="font-family:var(--font-display); font-style:italic; font-size:17px; margin:4px 0;">„${esc(l)}"</div>`).join('')}</div>` : ''}
    ${rel.length ? `<div style="margin-top:12px;"><div style="font-size:11px; letter-spacing:0.12em; text-transform:uppercase; color:var(--gold);">Was andere über sie sagen</div>${rel.map(r => `<div style="font-size:14px; margin:4px 0;">${esc(r)}</div>`).join('')}</div>` : ''}
    ${(v.learned || '').trim() ? `<div style="margin-top:12px;"><div style="font-size:11px; letter-spacing:0.12em; text-transform:uppercase; color:var(--gold);">Was sie bei dir gelernt hat</div><div style="font-size:14px; line-height:1.5;">${esc(v.learned.slice(0, 500)).replace(/\n/g, '<br>')}</div></div>` : ''}
    <div class="hint" style="margin-top:14px;">Tippen zum Umdrehen</div>`;
  back.onclick = (e) => { e.stopPropagation(); back.remove(); };
  card.appendChild(back);
}
// 4.34: Direkt ins Gespräch mit einer Figur (du + sie, Live-Gespräch startet sofort) - aus dem Durchswipen und der Figurenkarte
// 5.41: Mit jemand anderem reden = neues Gespräch. Vorher lief der alte Verlauf weiter, und die Neue „erinnerte" sich an Fremdes.
function freshTalkFor(ids) {
  const now = characters.filter(c => !c.isUser && !c.isNarrator && c.figureId).map(c => c.figureId);
  if (!history.length || (now.length === ids.length && ids.every(id => now.includes(id)))) return;
  resetSession('neue Besetzung'); try { els.transcript.innerHTML = ''; } catch (e) { quietErr(e); }
}
function chatWithFigure(f) {
  if (!f) return;
  try { const v = latestVersion(f); const issue = ageIssue(characterFromVersion(f)); if (issue) { showToast(`${v.name} kann nicht mitspielen (${issue})`); return; } } catch (e) { quietErr(e); }
  try { stopSigMoment(true); } catch (e) { quietErr(e); }
  const meFig = archiveMeFigure();
  freshTalkFor([f.id]);
  switchMode('live');
  characters = [meFig ? characterFromVersion(meFig) : null, characterFromVersion(f)].filter(Boolean);
  saveCharacters(); renderLivePanel();
  els.swipeView.style.display = 'none';
  try { els.figCard.style.display = 'none'; } catch (e) { quietErr(e); }
  els.liveStartBtn.click();
}
function swipeAct(kind) {
  if (sw.busy) return;   // Doppelwisch übersprang sonst eine Figur
  const f = sw.list[sw.i]; if (!f) return;
  sw.busy = true; setTimeout(() => { sw.busy = false; }, 300);
  const card = els.swStage.querySelector('.sw-card');
  if (card) { card.style.transform = kind === 'yes' ? 'translateX(140%) rotate(18deg)' : kind === 'no' ? 'translateX(-140%) rotate(-18deg)' : 'translateY(-140%)'; card.style.opacity = '0'; }
  setTimeout(() => {
    if (f.pair) {
      if (kind === 'yes') { [f.fa, f.fb].forEach(x => { if (!characters.some(c => c.figureId === x.id)) addFigureToCast(x.id); }); saveCharacters(); showToast(`${latestVersion(f.fa).name.split(' ')[0]} & ${latestVersion(f.fb).name.split(' ')[0]} sind in der Szene`); }
      if (kind === 'chat') { const meFig = archiveMeFigure(); freshTalkFor([f.fa.id, f.fb.id]); switchMode('live'); characters = [meFig ? characterFromVersion(meFig) : null, characterFromVersion(f.fa), characterFromVersion(f.fb)].filter(Boolean); saveCharacters(); renderLivePanel(); els.swipeView.style.display = 'none'; els.liveStartBtn.click(); return; }
      sw.i++; renderSwipe(); return;
    }
    if (kind === 'yes') { addFigureToCast(f.id); saveCharacters(); }
    if (kind === 'chat') { chatWithFigure(f); return; }
    sw.i++; renderSwipe();
  }, 260);
}

// ======================= ZUFALLSBEGEGNUNG =======================
// Wie ein Zufalls-Videochat: Du landest bei einer Figur, sie hat dich gerade
// "gesehen" und will dich halten - redet, verführt, provoziert, bewegt das
// Gerät, schickt Bilder. Gefällt es dir nicht, wischst du weiter. Kein
// Gesprächsverlauf als Zeilen, nur ihr Bild. Von hier direkt ins Live-Gespräch.
// Einstieg: was sie tut, wenn du reinkommst - und wie das erste Bild aussieht
// (wie ein Webcam-Standbild, kein Porträt).
const RL_OPENERS = [
  { t: 'Du wurdest mitten beim Umziehen erwischt - und machst einfach weiter, als wäre er nicht da. Fast.', img: 'webcam view from a laptop on her bed, she is caught mid-undress pulling her top over her head, surprised half-smile at the camera, bedroom lamp light' },
  { t: 'Du sitzt ganz nah vor dem Laptop und schaust in die Kamera, als hättest du nur auf ihn gewartet.', img: 'close webcam view, she leans in towards the laptop camera, face lit by the blue screen glow, dark cozy room behind her, intense eye contact, slightly distorted wide-angle webcam look' },
  { t: 'Du liegst bäuchlings auf dem Bett, das Handy vor dir, die Beine in der Luft, und tust gelangweilt - bis du ihn siehst.', img: 'phone selfie video-call view, she lies on her stomach on the bed, legs up behind her, chin on her hand, playful bored expression turning curious, soft evening light' },
  { t: 'Du kommst gerade aus der Dusche, nur ein Handtuch, und hast vergessen, dass der Chat noch an ist.', img: 'webcam view of a steamy bathroom, she just stepped out of the shower wrapped only in a small towel, wet hair, caught off guard, looking into the camera with a mischievous grin' },
  { t: 'Du sagst kein Wort, sondern zeigst ihm sofort etwas - und lachst dann über sein Gesicht.', img: 'webcam view, she holds her top open towards the camera with a cheeky laugh, lingerie visible, messy room behind her' },
  { t: 'Du flüsterst, als dürfte niemand mitbekommen, dass du gerade online bist - vielleicht ist jemand nebenan.', img: 'dim webcam view at night, she hides under a blanket with the laptop, finger on her lips in a shush gesture, only the screen light on her face' },
  { t: 'Du begrüßt ihn mit einer frechen Wette, bevor er Hallo sagen kann.', img: 'webcam view, she sits cross-legged on a desk chair in a tank top and panties, holding up one finger in a challenge, confident smirk' },
  { t: 'Du hast dich gerade zurechtgemacht und posierst vor der Kamera, als wärst du allein vor dem Spiegel.', img: 'webcam view, she stands in front of a mirror in her room, posing in tight lingerie, glancing over her shoulder at the camera, warm fairy lights' },
  { t: 'Du tust so, als hättest du ihn mit jemand anderem verwechselt - und entscheidest dann, dass er auch reicht.', img: 'webcam view, she is lying back on pillows, waving at the camera with a surprised then amused face, loose shirt slipping off one shoulder' },
  { t: 'Du startest einen Countdown und versprichst ihm, was passiert, wenn er bis null bleibt.', img: 'webcam view, she holds up ten fingers towards the camera, kneeling on her bed in a short nightie, teasing smile' },
  { t: 'Du bist mitten in einem Selbstgespräch über ihn - als hättest du ihn schon eine Weile beobachtet.', img: 'webcam view, she sits close to the screen biting her finger, studying the viewer with curious, hungry eyes, candlelight' },
  { t: 'Du bist gerade dabei, dich selbst zu berühren, und hörst nicht auf, als er reinkommt.', img: 'webcam view from the foot of the bed, she lies back with one hand slipping under her panties, eyes half closed, looking at the camera, dim warm light' },
];
const RL_SCENE = 'Zufalls-Videochat: Til und die Figur sehen sich über die Kamera. Sie ist bei sich zuhause oder an ihrem Lieblingsort, er bei sich. Sie kennen sich nicht - noch nicht.';
const rl = { prep: null, shown: [], pos: 0, manual: 0, imgCount: 0, opener: '', active: false, list: [], i: 0, fig: null, fig2: null, hrStart: 0, hrPeak: 0, token: 0, start: 0, backup: null, imgBusy: false, lastImg: 0, galTimer: null, imgTimer: null, uiTimer: null, front: 'A', gotImage: false, lastUser: 0, caption: false };
function rlStats() { try { return JSON.parse(localStorage.getItem('companion_rlStats') || '{}'); } catch (e) { return {}; } }
function rlFmt(ms) { const s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
function rlView() {
  let v = document.getElementById('rouletteView');
  if (v) return v;
  v = document.createElement('div');
  v.id = 'rouletteView';
  // Spalte: oben Leiste, Mitte Bild, unten Bedienung - nichts ragt über den Rand
  v.style.cssText = 'display:none; position:fixed; inset:0; z-index:2045; background:#000; color:#fff; overflow:hidden; flex-direction:column;';
  v.innerHTML = `<style>
      #rouletteView *, #rouletteView *::before { box-sizing:border-box; }
      #rouletteView button, #rouletteView input { margin:0; min-width:0; max-width:none; font-family:inherit; }
      #rouletteView .rl-round { flex:0 0 auto; border:none; border-radius:50%; display:flex; align-items:center; justify-content:center; color:#fff; padding:0; }
    </style>
    <div id="rlStage" style="position:relative; flex:1 1 auto; min-height:0; overflow:hidden;">
      <img id="rlImgA" alt="" draggable="false" style="position:absolute; inset:0; width:100%; height:100%; object-fit:cover; object-position:50% 22%; transition:opacity 1s ease; opacity:0; z-index:0;">
      <img id="rlImgB" alt="" draggable="false" style="position:absolute; inset:0; width:100%; height:100%; object-fit:cover; object-position:50% 22%; transition:opacity 1s ease; opacity:0; z-index:0;">
      <div style="position:absolute; inset:0; z-index:1; pointer-events:none; background:linear-gradient(180deg, rgba(0,0,0,0.6) 0%, rgba(0,0,0,0) 20%, rgba(0,0,0,0) 70%, rgba(0,0,0,0.75) 100%);"></div>
      <div id="rlDots" style="position:absolute; z-index:2; top:calc(env(safe-area-inset-top, 0px) + 6px); left:10px; right:10px; display:flex; gap:3px;"></div>
      <div style="position:absolute; z-index:2; left:0; right:0; top:calc(env(safe-area-inset-top, 0px) + 14px); display:flex; align-items:center; gap:8px; padding:0 10px;">
        <button type="button" id="rlClose" class="rl-round" aria-label="Beenden" style="width:40px; height:40px; background:rgba(0,0,0,0.5); font-size:18px;">✕</button>
        <div style="flex:1 1 auto; min-width:0;">
          <div id="rlName" style="font-family:var(--font-display); font-size:22px; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; text-shadow:0 2px 8px #000;"></div>
          <div id="rlMeta" style="font-size:12px; color:#eaddd8; text-shadow:0 1px 4px #000; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;"></div>
        </div>
        <span style="flex:0 0 auto; font-size:11px; padding:4px 8px; border-radius:999px; background:#c0394b; font-weight:700; letter-spacing:0.06em;">● LIVE</span>
        <button type="button" id="rlCC" class="rl-round" aria-label="Untertitel" style="width:40px; height:40px; background:rgba(0,0,0,0.5); font-size:12px; font-weight:700;">CC</button>
      </div>
      <div id="rlStatus" style="position:absolute; z-index:2; left:0; right:0; top:calc(env(safe-area-inset-top, 0px) + 62px); text-align:center; font-size:12.5px; color:#f2e6e1; text-shadow:0 1px 4px #000;"></div>
      <div id="rlTapL" style="position:absolute; z-index:1; left:0; top:20%; bottom:12%; width:33%;"></div>
      <div id="rlTapR" style="position:absolute; z-index:1; right:0; top:20%; bottom:12%; width:33%;"></div>
      ${reactionStackHtml()}
      <div id="rlCaption" style="display:none; position:absolute; z-index:2; left:14px; right:14px; bottom:14px; text-align:center; font-family:var(--font-display); font-size:18px; font-style:italic; line-height:1.35; text-shadow:0 2px 8px #000;"></div>
    </div>
    <div style="flex:0 0 auto; padding:10px 12px calc(env(safe-area-inset-bottom, 0px) + 12px); background:#000;">
      <div style="display:flex; gap:8px; align-items:center; width:100%;">
        <input id="rlInput" type="text" placeholder="Sag etwas …" autocomplete="off" style="flex:1 1 auto; width:0; height:44px; border-radius:22px; border:1px solid rgba(255,255,255,0.25); background:#141012; color:#fff; padding:0 14px; font-size:15px;">
        <button type="button" id="rlMic" class="rl-round" aria-label="Anruf starten" style="width:44px; height:44px; background:#241c1f; font-size:18px;">📞</button>
        <button type="button" id="rlSend" class="rl-round" aria-label="Senden" style="width:44px; height:44px; background:#241c1f; font-size:18px;">➤</button>
      </div>
      <div style="display:flex; justify-content:center; align-items:center; gap:26px; margin-top:12px;">
        <button type="button" id="rlNext" class="rl-round" aria-label="Weiter" style="width:64px; height:64px; background:#1d1719; border:2px solid #e0526b; color:#e0526b; font-size:28px;">✕</button>
        <button type="button" id="rlLiveBtn" class="rl-round" aria-label="Ins Gespräch" style="width:52px; height:52px; background:#1d1719; border:2px solid #d9b26b; font-size:22px;">💬</button>
        <button type="button" id="rlPic" class="rl-round" aria-label="Neues Bild" style="width:52px; height:52px; background:#1d1719; border:2px solid #8fb3d9; font-size:22px;">📸</button>
      </div>
      <div style="text-align:center; font-size:11px; color:#a8968f; margin-top:6px;">Wischen: → gefällt · ← nö · ↑ neutral · ✕ nächste · 💬 ins Gespräch · 📸 neues Bild · Bild links/rechts antippen = blättern · <a href="#" id="rlSetLink" style="color:#d9b26b;">Bilder &amp; Kosten</a></div>
      <div id="rlSettings" style="display:none; margin-top:8px; padding:10px 12px; border-radius:14px; background:#141012; font-size:13px; line-height:1.4;">
        <label style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin:0 0 8px;">Neues Bild alle
          <select id="rlSetSec" style="width:auto; height:34px;"><option value="30">30 s</option><option value="60">60 s</option><option value="90">90 s</option><option value="0">nur auf 📸</option></select></label>
        <label style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin:0 0 8px;">Ähnlichkeit über Stamm-Bild (4 ¢)
          <select id="rlSetEdit" style="width:auto; height:34px;"><option value="all">alle Bilder</option><option value="first">nur Einstiegsbild</option><option value="never">nie (alles 1 ¢)</option></select></label>
        <label style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin:0;">Nächste Begegnung vorbereiten
          <select id="rlSetPrep" style="width:auto; height:34px;"><option value="true">ja, nach 20 s</option><option value="false">nein</option></select></label>
      </div>
    </div>`;
  document.body.appendChild(v);
  v.querySelector('#rlClose').onclick = () => closeRoulette(false);
  v.querySelector('#rlNext').onclick = () => rlNextFigure();
  v.querySelector('#rlLiveBtn').onclick = () => closeRoulette(true);
  v.querySelector('#rlSetLink').onclick = (e) => { e.preventDefault(); const box = v.querySelector('#rlSettings'); box.style.display = box.style.display === 'none' ? 'block' : 'none'; };
  const ss = v.querySelector('#rlSetSec'), se = v.querySelector('#rlSetEdit'), sp = v.querySelector('#rlSetPrep');
  ss.value = localStorage.getItem('companion_rlImageSec') ?? '60'; se.value = rlEditMode(); sp.value = localStorage.getItem('companion_rlPrep') === 'false' ? 'false' : 'true';
  ss.onchange = () => safeSet('companion_rlImageSec', ss.value);
  se.onchange = () => safeSet('companion_rlEdit', se.value);
  sp.onchange = () => { safeSet('companion_rlPrep', sp.value); if (sp.value === 'false') rl.prep = null; };
  v.querySelector('#rlPic').onclick = () => rlImage(rl.token, 'Er möchte mehr von ihr sehen - noch gewagter als eben.');
  v.querySelector('#rlCC').onclick = () => { rl.caption = !rl.caption; safeSet('companion_rlCaption', rl.caption ? 'true' : 'false'); v.querySelector('#rlCaption').style.display = rl.caption ? 'block' : 'none'; v.querySelector('#rlCC').style.background = rl.caption ? 'var(--accent)' : 'rgba(0,0,0,0.5)'; };
  const send = () => { const inp = v.querySelector('#rlInput'); const t = inp.value.trim(); if (!t || !rl.active) return; inp.value = ''; inp.blur(); rl.lastUser = Date.now(); addUserMsg(t); askActive(t); };
  v.querySelector('#rlSend').onclick = send;
  v.querySelector('#rlInput').onkeydown = (e) => { if (e.key === 'Enter') send(); };
  // 4.30: Statt einmal ins Mikrofon zu sprechen, läuft hier ein richtiger Anruf - du redest live mit, auch dazwischen
  // (wie im Live-Gespräch, mit denselben Einstellungen bei 🎧). Nochmal tippen = auflegen.
  v.querySelector('#rlMic').onclick = () => { if (!recognizer) { alert('Dieser Browser kann keine Spracherkennung.'); return; } rl.lastUser = Date.now(); rl.callHere = !callActive; els.talkBtn.onclick(); };
  // Blättern durch die Bilder dieser Begegnung (kein Wischen - das war zu leicht ausgelöst)
  rlBindSwipe(v);
  v.querySelector('#rlTapL').onclick = () => { if (rl.pos > 0) { rl.manual = Date.now(); rl.pos--; rlPaint(); } };
  v.querySelector('#rlTapR').onclick = () => { if (rl.pos < rl.shown.length - 1) { rl.manual = Date.now(); rl.pos++; rlPaint(); } };
  return v;
}
function rlPaint() {
  const v = rlView(), url = rl.shown[rl.pos];
  v.querySelector('#rlDots').innerHTML = rl.shown.length > 1 ? rl.shown.map((_, k) => `<span style="flex:1; height:3px; border-radius:2px; background:${k === rl.pos ? '#fff' : 'rgba(255,255,255,0.35)'};"></span>`).join('') : '';
  if (!url) return;
  const next = v.querySelector(rl.front === 'A' ? '#rlImgB' : '#rlImgA');
  const prev = v.querySelector(rl.front === 'A' ? '#rlImgA' : '#rlImgB');
  next.onload = () => { next.style.opacity = '1'; prev.style.opacity = '0'; };
  next.src = url;
  rl.front = rl.front === 'A' ? 'B' : 'A';
}
// Neues Bild anhängen; springt nur dorthin, wenn du nicht gerade selbst blätterst
function rlShow(url, isNew) {
  if (!url) return;
  rl.shown.push(url);
  if (!isNew || !rl.manual || Date.now() - rl.manual > 12000 || rl.pos === rl.shown.length - 2) rl.pos = rl.shown.length - 1;
  rlPaint();
}
async function rlGalleryUrls(f) {
  const out = [];
  const pics = galleryFor(f.id).filter(g => g.type === 'image').slice().sort(() => Math.random() - 0.5).slice(0, 8);
  for (const g of pics) { const b = await dbGet(STORE_IMAGES, g.key).catch(() => null); if (b) { const u = URL.createObjectURL(b); (rl.ownUrls || (rl.ownUrls = new Set())).add(u); out.push(u); } }
  if (!out.length) { const u = await hiResUrl(latestVersion(f)); if (u) out.push(u); }
  return out;
}
// Galeriebilder einer vorigen Begegnung freigeben - vorher blieben pro
// Begegnung bis zu 16 große Bilder im Speicher des Handys liegen.
function rlFreeShown() {
  const keep = new Set([rl.prep && rl.prep.url].filter(Boolean));
  (rl.shown || []).forEach(u => {
    if (rl.ownUrls && rl.ownUrls.has(u) && !keep.has(u)) { setTimeout(() => { try { URL.revokeObjectURL(u); } catch (e) { quietErr(e); } }, 3000); rl.ownUrls.delete(u); }
  });
}
function openRoulette() {
  try { const r = blockedReason(); if (r) { showLimitScreen(r); return; } } catch (e) { quietErr(e); }
  const all = figureArchive.filter(f => { const v = latestVersion(f); return v && !v.isUser && !v.isNarrator && !ageIssue(characterFromVersion(f)); });
  if (!all.length) { alert('Keine Figuren zum Begegnen.'); return; }
  try { interruptPlayback(); } catch (e) { quietErr(e); }
  autoPlaying = false; try { setAutoStatus(false); } catch (e) { quietErr(e); }
  memFlush(); rl.backup = { characters: characters.slice(), history: history.slice(), scene: localStorage.getItem('companion_sceneDesc'), sceneStep, readyGate };
  // Wen du länger nicht gesehen hast, kommt eher dran
  const st = rlStats();
  rl.list = all.map(f => ({ f, k: Math.random() * 3 - ((st[f.id] && st[f.id].visits) || 0) * 0.4 })).sort((a, b) => b.k - a.k).map(x => x.f);
  rl.i = -1; rl.active = true; rl.halted = false;
  rl.caption = localStorage.getItem('companion_rlCaption') === 'true';
  const v = rlView();
  bindReactions(v);
  try { startMicSense(); } catch (e) { quietErr(e); }
  v.querySelector('#rlCaption').style.display = rl.caption ? 'block' : 'none';
  v.querySelector('#rlCC').style.background = rl.caption ? 'var(--accent)' : 'rgba(0,0,0,0.5)';
  v.style.display = 'flex';
  safeSet('companion_sceneDesc', RL_SCENE);
  clearInterval(rl.uiTimer);
  rl.uiTimer = setInterval(rlTick, 500);
  rlNextFigure();
}
// Schlüssel für die Statistik: eine Figur allein oder ein Paar
function rlKey() { return rl.fig2 ? [rl.fig.id, rl.fig2.id].sort().join('+') : rl.fig.id; }
function rlName() { return rl.fig2 ? `${latestVersion(rl.fig).name} & ${latestVersion(rl.fig2).name}` : latestVersion(rl.fig).name; }
function rlRecord() {
  if (!rl.fig || !rl.start) return;
  const ms = Date.now() - rl.start, st = rlStats(), key = rlKey(), e = st[key] || { visits: 0, totalMs: 0, bestMs: 0 };
  e.visits += 1; e.totalMs += ms; e.bestMs = Math.max(e.bestMs, ms); e.name = rlName(); e.duo = !!rl.fig2;
  const rise = rl.hrStart && rl.hrPeak ? Math.round(rl.hrPeak - rl.hrStart) : 0;
  if (rise > 0) e.bestRise = Math.max(e.bestRise || 0, rise);
  st[key] = e; try { safeSet('companion_rlStats', JSON.stringify(st)); } catch (err) { logEvent('msg', { role: 'system', text: 'Zufallsbegegnung: Statistik nicht gespeichert (' + err.message + ').' }); }
  logEvent('msg', { role: 'system', text: `Zufallsbegegnung: ${e.name} ${rlFmt(ms)} gehalten${rise ? `, Puls +${rise}` : ''}.` });
}
// Puls: aktueller Wert, Veränderung der letzten halben Minute
function rlPulse() {
  try {
    if (!hr.connected || !hr.bpm) return null;
    const now = Date.now();
    const past = hrMean(now - 40000, now - 25000);
    return { bpm: Math.round(hr.bpm), d: past ? Math.round(hr.bpm - past) : 0, rise: rl.hrStart ? Math.round(hr.bpm - rl.hrStart) : 0 };
  } catch (e) { return null; }
}
function rlHalt() {
  rl.token++;
  clearInterval(rl.galTimer); clearInterval(rl.imgTimer);
  // Läuft noch das vorbereitete Einstiegsbild der nächsten, darf der Abbruch es
  // nicht mitreißen - laufende Anfragen enden dann von selbst und werden verworfen.
  if (rl.prep && !rl.prep.done) { const keep = inFlight; inFlight = new Set(); try { interruptPlayback(); } catch (e) { quietErr(e); } inFlight = keep; }
  else { try { interruptPlayback(); } catch (e) { quietErr(e); } }
  try { device1.setMotion({ texture: 'stop' }); device2.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); }
}
// Wischen wie bei Tinder: rechts = gefiel mir, links = nicht meins, hoch =
// neutral - immer weiter zur Nächsten. Die Karte folgt dem Finger, ein Stempel
// zeigt, was beim Loslassen passiert, und ab der Schwelle vibriert es kurz.
// Bewusst nur Bedienung - das Wischen fließt nicht ins Lernen ein.
function rlBindSwipe(v) {
  const stage = v.querySelector('#rlStage');
  if (!stage || stage._swipe) return;
  stage._swipe = true;
  stage.style.touchAction = 'none';
  const stamp = (dir, text, color, pos) => `<div class="sw-stamp" data-dir="${dir}" style="position:absolute; z-index:4; ${pos} padding:8px 16px; border:4px solid ${color}; color:${color}; border-radius:12px; font-size:30px; font-weight:800; letter-spacing:0.06em; background:rgba(0,0,0,0.25); opacity:0; pointer-events:none; text-shadow:0 2px 8px #000;">${text}</div>`;
  stage.insertAdjacentHTML('beforeend',
    stamp('right', 'GEFÄLLT ❤', '#5fd38a', 'top:22%; left:18px; transform:rotate(-14deg);')
    + stamp('left', 'NÖ ✕', '#ff5a6e', 'top:22%; right:18px; transform:rotate(14deg);')
    + stamp('up', 'WEITER ↑', '#e8d9a8', 'bottom:22%; left:50%; transform:translateX(-50%);'));
  const stamps = [...stage.querySelectorAll('.sw-stamp')];
  let sx = 0, sy = 0, dx = 0, dy = 0, active = false, moved = false, armed = null, pid = null, busy = false;
  const thX = () => stage.clientWidth * 0.26, thY = () => stage.clientHeight * 0.16;
  const dirOf = () => {
    if (Math.abs(dx) > thX() && Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
    if (-dy > thY() && -dy > Math.abs(dx)) return 'up';
    return null;
  };
  const paint = () => {
    const r = Math.max(0, Math.min(1, dx / thX())), l = Math.max(0, Math.min(1, -dx / thX())), u = Math.max(0, Math.min(1, -dy / thY()));
    const horiz = Math.abs(dx) >= Math.abs(dy);
    stamps.forEach(s => { const d = s.dataset.dir; s.style.opacity = String(d === 'right' ? (horiz ? r : 0) : d === 'left' ? (horiz ? l : 0) : (!horiz ? u : 0)); });
  };
  const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { quietErr(e); } };
  const reset = (anim) => {
    stage.style.transition = anim ? 'transform 0.28s cubic-bezier(.2,.9,.3,1.3)' : 'none';
    stage.style.transform = '';
    stamps.forEach(s => { s.style.transition = anim ? 'opacity 0.2s' : 'none'; s.style.opacity = '0'; });
  };
  stage.addEventListener('pointerdown', e => {
    if (busy || e.target.closest('button, a, input, .react-stack')) return;
    active = true; moved = false; armed = null; pid = e.pointerId;
    sx = e.clientX; sy = e.clientY; dx = dy = 0;
    stage.style.transition = 'none';
    stamps.forEach(s => { s.style.transition = 'none'; });
  });
  stage.addEventListener('pointermove', e => {
    if (!active || e.pointerId !== pid) return;
    dx = e.clientX - sx; dy = e.clientY - sy;
    if (!moved && Math.hypot(dx, dy) > 12) { moved = true; try { stage.setPointerCapture(pid); } catch (err) { quietErr(err); } }
    if (!moved) return;
    const ty = Math.min(dy, 0) + Math.max(dy, 0) * 0.25;
    stage.style.transform = `translate(${dx}px, ${ty}px) rotate(${dx / 20}deg)`;
    paint();
    const d = dirOf();
    if (d && d !== armed) buzz(14);
    armed = d;
  });
  const end = e => {
    if (!active || (e && e.pointerId !== pid)) return;
    active = false;
    if (!moved) return;                       // ein Antippen bleibt ein Antippen (Bilder blättern)
    stage._suppressClick = Date.now();
    const d = dirOf();
    if (!d) { reset(true); return; }
    busy = true;
    buzz([10, 40, 22]);
    const W = stage.clientWidth * 1.5, H = stage.clientHeight * 1.2;
    const tx = d === 'right' ? W : d === 'left' ? -W : dx * 0.3, ty = d === 'up' ? -H : dy * 0.3;
    stage.style.transition = 'transform 0.32s ease-in, opacity 0.32s ease-in';
    stage.style.transform = `translate(${tx}px, ${ty}px) rotate(${d === 'up' ? 0 : tx / 28}deg)`;
    stage.style.opacity = '0';
    setTimeout(() => {
      reset(false);
      stage.style.transform = 'scale(0.94)';
      requestAnimationFrame(() => requestAnimationFrame(() => {
        stage.style.transition = 'transform 0.35s ease-out, opacity 0.35s ease-out';
        stage.style.transform = ''; stage.style.opacity = '1';
      }));
      busy = false;
      logEvent('msg', { role: 'system', text: `Zufallsbegegnung weggewischt (${d === 'right' ? 'gefiel mir' : d === 'left' ? 'nicht meins' : 'neutral'}).` });
      // 4.42: Wisch-Urteil geht ins Selbstlernen der Figur (vor dem Wechsel, damit es beim Merken dabei ist)
      try { if (rl.fig && d !== 'up') { const nm = [rl.fig, rl.fig2].filter(Boolean).map(f => latestVersion(f).name).join(' & '); const secs = Math.round((Date.now() - (rl.start || Date.now())) / 1000); sessReacts.push({ t: Date.now(), icon: d === 'right' ? '💖 gefiel ihm' : '✖ nicht seins', fig: nm, line: `Zufallsbegegnung, nach ${secs} s weitergewischt` }); } } catch (e) { quietErr(e); }
      rlNextFigure();
    }, 320);
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', e => { if (active) { active = false; reset(true); } });
  // Nach einem Wisch kein versehentliches Blättern
  stage.addEventListener('click', e => { if (Date.now() - (stage._suppressClick || 0) < 450) { e.stopPropagation(); e.preventDefault(); } }, true);
}
async function rlNextFigure() {
  if (!rl.active) return;
  rlRecord();
  rlHalt();
  // Die nächste Begegnung ist meist schon vorbereitet (Figur, Einstieg, erstes Bild)
  const prep = rl.prep && rl.prep.i === (rl.i + 1) % rl.list.length ? rl.prep : null;
  rl.prep = null;
  if (prep) { rl.i = prep.i; } else { rl.i++; if (rl.i >= rl.list.length) { rl.list.sort(() => Math.random() - 0.5); rl.i = 0; } }
  const f = rl.fig = rl.list[rl.i];
  const pick = prep || rlPickPair(f);
  rl.fig2 = pick.fig2;
  // Ohne eigene Stimme sprach sie mit der Android-Stimme - jetzt wird eine gewürfelt
  [f, rl.fig2].filter(Boolean).forEach(x => { const xv = latestVersion(x); if (!xv.elevenVoice && apiKeyFor('companion_elevenKey')) ensureVoiceReady(x.id).then(() => { const ch = characters.find(c => c.figureId === x.id); if (ch) ch.elevenVoice = latestVersion(x).elevenVoice; }); });
  const v = latestVersion(f);
  const my = rl.token;
  const meFig = archiveMeFigure();
  memFlush();   // 4.42: VOR dem Besetzungswechsel - vorher wurde das alte Gespräch unter der neuen Figur gemerkt
  characters = [meFig ? characterFromVersion(meFig) : null, characterFromVersion(f), rl.fig2 ? characterFromVersion(rl.fig2) : null].filter(Boolean);
  rl.hrPeak = 0; rl.hrStart = 0;
  try { if (hr.connected && hr.bpm) { rl.hrStart = hrMean(Date.now() - 20000, Date.now()) || hr.bpm; rl.hrPeak = rl.hrStart; } } catch (e) { quietErr(e); }
  history = [];
  sceneStep = INTRO_STEPS + 1;   // kein Kennenlern-Stillstand - sie darf sofort
  readyGate = 'ready';
  rl.start = Date.now(); rl.gotImage = false; rl.lastImg = 0; rl.lastUser = 0;   // erstes neues Bild sofort
  rlFreeShown();
  rl.shown = []; rl.pos = 0; rl.manual = 0; rl.imgCount = 0; rl.pendingPhoto = null;
  rl.opener = pick.opener;
  const view = rlView();
  view.querySelector('#rlName').textContent = rlName();
  const st = rlStats()[rlKey()];
  view.querySelector('#rlMeta').textContent = (rl.fig2 ? 'Zu zweit · ' : '') + (st ? `Dein Rekord ${rl.fig2 ? 'bei den beiden' : 'bei ihr'}: ${rlFmt(st.bestMs)} · ${st.visits}× getroffen` : 'Neue Begegnung');
  view.querySelector('#rlCaption').textContent = '';
  view.querySelector('#rlCaption').style.display = rl.caption ? 'block' : 'none';
  if (rl.halted) { rlCreditsEmpty(); return; }
  view.querySelector('#rlImgA').style.opacity = '0'; view.querySelector('#rlImgB').style.opacity = '0';
  // Erst Galeriebilder, die sich langsam abwechseln - bis ihr erstes neues Bild da ist
  let urls = await rlGalleryUrls(f);
  if (rl.fig2) { const u2 = await rlGalleryUrls(rl.fig2); urls = urls.flatMap((u, k) => [u, u2[k]]).concat(u2.slice(urls.length)).filter(Boolean); }
  if (my !== rl.token) return;
  // Ihre Galerie zum Durchblättern; bis das erste neue Bild da ist, wechselt sie von selbst
  rl.shown = urls.slice(); rl.pos = 0;
  // Vorbereitetes Einstiegsbild zuerst - du „erwischst" sie bei etwas
  const firstUrl = prep && prep.url ? await prep.url.catch(() => null) : null;
  if (my !== rl.token) return;
  if (firstUrl) { rl.shown.unshift(firstUrl); rl.gotImage = true; rl.imgCount = 1; rl.lastImg = Date.now(); }
  rlPaint();
  rl.galTimer = setInterval(() => { if (rl.gotImage || rl.shown.length < 2 || (rl.manual && Date.now() - rl.manual < 12000)) return; rl.pos = (rl.pos + 1) % rl.shown.length; rlPaint(); }, 7000);
  rl.imgTimer = setInterval(() => {
    if (rl.imgCount === 0 && !rl.imgBusy && !rl.gotImage && Date.now() - rl.lastImg > 8000) rlImage(my, rl.opener.img);
    else if (Date.now() - rl.lastImg > rlImageGap()) rlImage(my, '');
    else if (!rl.prep && rl.gotImage && !rl.imgBusy && localStorage.getItem('companion_rlPrep') !== 'false' && Date.now() - rl.start > 20000) rlPrepareNext();
  }, 3000);
  rlLoop(my);
}
function rlPickPair(f) {
  const duoShare = +(localStorage.getItem('companion_rlDuo') ?? 25) / 100;
  let fig2 = null;
  if (rl.list.length >= 2 && Math.random() < duoShare) { const others = rl.list.filter(x => x !== f); fig2 = others[Math.floor(Math.random() * others.length)]; }
  return { fig2, opener: RL_OPENERS[Math.floor(Math.random() * RL_OPENERS.length)] };
}
// Während du bei einer bist, entsteht schon das Einstiegsbild der nächsten
function rlPrepareNext() {
  if (!rl.active || !apiKeyFor('companion_apiKey_venice')) return;
  const i = (rl.i + 1) % rl.list.length, f = rl.list[i];
  if (!f || f === rl.fig) return;
  const pick = rlPickPair(f);
  [f, pick.fig2].filter(Boolean).forEach(x => { if (!latestVersion(x).elevenVoice && apiKeyFor('companion_elevenKey')) ensureVoiceReady(x.id); });
  const cast = [characterFromVersion(f), pick.fig2 ? characterFromVersion(pick.fig2) : null].filter(Boolean);
  const names = cast.map(c => c.name).join(' und ');
  rl.imgBusy = true;
  const url = (async () => {
    try {
      const res = await rlMakeImage(`Standbild aus einem Zufalls-Videochat, aus Sicht seiner Kamera: ${names}${cast.length > 1 ? ' zusammen' : ''}. ${pick.opener.img}${cast.length > 1 ? ', both women in frame' : ''}.`, cast, true);
      return res && res.dataUrl;
    } finally { rl.imgBusy = false; if (prep) prep.done = true; }
  })();
  url.catch(quietErr);
  const prep = rl.prep = { i, fig2: pick.fig2, opener: pick.opener, url, done: false };
}
// Venice-Guthaben leer: nicht weiter alle paar Sekunden anfragen, sondern anhalten und es sagen
function rlCreditsEmpty() {
  if (!rl.active) return;
  rl.token++; clearInterval(rl.imgTimer); clearInterval(rl.galTimer); rl.prep = null;
  try { device1.setMotion({ texture: 'stop' }); device2.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); }
  rl.halted = true;
  const v = rlView();
  v.querySelector('#rlCaption').style.display = 'block';
  v.querySelector('#rlCaption').innerHTML = '<span style="font-style:normal; font-family:inherit; font-size:15px; background:rgba(0,0,0,0.65); padding:10px 14px; border-radius:14px; display:inline-block;">💳 Dein Venice-Guthaben ist aufgebraucht - Antworten und Bilder gehen gerade nicht. Auf venice.ai unter Einstellungen → API aufladen, dann ✕ und neu starten.</span>';
}
// Kosten: Bearbeitung über das Stamm-Bild (qwen-edit) kostet bei Venice 4 Cent,
// ein normal erzeugtes Bild 1 Cent. Standard: nur das Einstiegsbild über die
// Vorlage (Ähnlichkeit zählt dort am meisten), alles danach günstig.
function rlEditMode() { return localStorage.getItem('companion_rlEdit') || 'all'; }   // first | all | never
function rlMakeImage(moment, cast, isOpener) {
  const mode = rlEditMode();
  const useRef = mode === 'all' || (mode === 'first' && isOpener);
  return useRef ? makeSceneImage(moment, cast) : makeSceneImageText(moment, cast);
}
function rlImageGap() { const v = +(localStorage.getItem('companion_rlImageSec') ?? 60); return v > 0 ? v * 1000 : Infinity; }   // 0 = nur auf 📸
// Versprochenes Foto: läuft gerade ein anderes Bild, wird es danach sofort gemacht
// (vorher ging es in dem Fall einfach verloren) - und es wird auf jeden Fall gezeigt.
function rlPromisedPhoto(line) {
  if (!rl.active) return;
  const why = 'Das Foto, das sie ihm gerade zeigt bzw. schickt: ' + String(line).slice(0, 260);
  if (rl.imgBusy) { rl.pendingPhoto = why; return; }
  const since = Date.now() - rl.lastImg, my = rl.token;
  if (since < 10000) { setTimeout(() => rlImage(my, why, true), 10000 - since); return; }   // nicht zwei Bilder direkt hintereinander
  rlImage(my, why, true);
}
async function rlImage(my, why, promised) {
  if (rl.imgBusy || my !== rl.token || !apiKeyFor('companion_apiKey_venice')) { if (promised && my === rl.token) rl.pendingPhoto = why; return; }
  rl.imgBusy = true; rl.lastImg = Date.now();
  try {
    const last = history.slice().reverse().find(m => m.role === 'assistant');
    // Die Bilder werden schnell gewagter - sie will dich halten
    const STAGES = ['flirty selfie for the camera, teasing look, revealing outfit', 'pulling her top down, showing cleavage and lingerie, seductive', 'topless, breasts bare, biting her lip, inviting look', 'fully nude, posing explicitly for the camera, touching herself', 'fully nude, explicit close-up pose, legs apart, aroused, intense eye contact'];
    const stage = STAGES[Math.min(STAGES.length - 1, rl.imgCount + (Date.now() - rl.start > 90000 ? 1 : 0))];
    const moment = `${rlName()} im Videochat, ${rl.fig2 ? 'zu zweit' : 'allein'} vor der Webcam oder Handykamera bei sich zuhause, ${rl.fig2 ? 'sie schauen' : 'sie schaut'} direkt in die Kamera, Bild wie aus einem Videoanruf. Bildinhalt: ${rl.imgCount === 0 && rl.opener ? rl.opener.img : stage}. ${why && why !== rl.opener.img ? why : ''} ${last ? 'Was sie gerade sagt: ' + String(last.content).slice(0, 300) : ''}`;
    const res = await rlMakeImage(moment, characters.filter(c => !c.isUser), rl.imgCount === 0);
    if (my === rl.token && res && res.dataUrl) { rl.gotImage = true; rl.imgCount++; if (promised) rl.manual = 0; rlShow(res.dataUrl, true); }
  } catch (e) {
    logEvent('msg', { role: 'system', text: 'Zufallsbegegnung: Bild ging nicht (' + e.message + ').' });
    if (/\b402\b|insufficient .*balance/i.test(String(e.message || ''))) { creditsEmptyAt = Date.now(); rlCreditsEmpty(); }
  }
  finally {
    rl.imgBusy = false; rl.lastImg = Date.now();
    if (rl.pendingPhoto && my === rl.token) { const w = rl.pendingPhoto; rl.pendingPhoto = null; setTimeout(() => rlImage(my, w, true), 50); }
  }
}
function rlPrompt(n) {
  const dev = (() => { try { return device1.isConnected() && deviceAware(); } catch (e) { return false; } })();
  const devLine = dev ? 'Sein Gerät ist mit dir verbunden - du darfst es sofort bewegen, wann und wie du willst; das ist eine deiner Waffen.' : '';
  const st = rlStats()[rlKey()];
  const P = rlPulse();
  const pulseLine = !P ? '' : `Sein Puls (Pulsgurt, er weiß nicht, dass ${rl.fig2 ? 'ihr ihn seht' : 'du ihn siehst'}): ${P.bpm}${P.rise ? `, ${P.rise > 0 ? '+' : ''}${P.rise} seit er da ist` : ''}. ${P.d >= 4 ? 'Er steigt gerade - was ihr tut, wirkt: dranbleiben und steigern.' : P.d <= -4 ? 'Er sinkt - ihr verliert ihn gerade, wechselt die Taktik.' : 'Kaum Veränderung - noch habt ihr ihn nicht gepackt.'}`.replace(/ihr tut|ihr verliert|wechselt|habt ihr/g, m => rl.fig2 ? m : ({ 'ihr tut': 'du tust', 'ihr verliert': 'du verlierst', 'wechselt': 'wechsle', 'habt ihr': 'hast du' })[m]);
  if (rl.fig2) {
    const a = latestVersion(rl.fig).name, b = latestVersion(rl.fig2).name;
    if (n === 1) return `(ZUFALLS-VIDEOCHAT ZU ZWEIT. Til landet in einem Videochat, in dem ${a} und ${b} schon zusammen vor der Kamera sind - er ist ein Fremder für euch beide. Er kann jederzeit wegwischen. Euer Ziel: dass er bleibt. Euer Einstieg diesmal: ${rl.opener.t.replace(/^Du /, 'Ihr ')} Ihr dürft schnell offen sexuell werden. Spielt euch die Bälle zu, neckt euch gegenseitig, wetteifert ein bisschen, wer ihn mehr fesselt - und überrascht ihn gemeinsam. Beide sprechen, abwechselnd, kurz. ${devLine} Ihr könnt ihm jederzeit ein Foto zeigen - sagt es einfach. ${pulseLine}${st ? ` Er war schon ${st.visits}× bei euch beiden, am längsten ${rlFmt(st.bestMs)}.` : ''})`;
    const spoke2 = rl.lastUser && Date.now() - rl.lastUser < 20000;
    return `(Videochat zu zweit läuft seit ${rlFmt(Date.now() - rl.start)}. ${spoke2 ? 'Er hat euch eben geantwortet - geht darauf ein.' : 'Er sagt nichts, schaut nur zu - er könnte jeden Moment weiterwischen.'} Haltet ihn: steigert, wechselt euch ab, überrascht ihn. ${pulseLine} ${devLine} Kurz.)`;
  }
  if (n === 1) return `(ZUFALLS-VIDEOCHAT. Til ist eben in deinem Videochat aufgetaucht - ein Fremder, ihr kennt euch nicht. Er sieht dich über die Kamera und kann dich jederzeit wegwischen, dann ist er weg und kommt vielleicht nie wieder. Dein einziges Ziel: dass er bleibt. Überrasche, verführe, provoziere, bring ihn zum Lachen, zeig ihm etwas - ganz so, wie es zu dir passt. Sprich ihn direkt an, kurz: ein bis drei Sätze, kein Vorgeplänkel. Dein Einstieg diesmal: ${rl.opener.t} Du darfst schnell offen sexuell werden - zeigen, ausziehen, berühren -, alles, was ihn hält. ${devLine} Du kannst ihm jederzeit ein Foto von dir zeigen - sag es einfach („Warte, ich zeig dir was …").${st ? ` Er war schon ${st.visits}× bei dir, am längsten ${rlFmt(st.bestMs)} - das willst du schlagen.` : ''} ${pulseLine})`;
  const since = rlFmt(Date.now() - rl.start);
  const spoke = rl.lastUser && Date.now() - rl.lastUser < 20000;
  return `(Videochat läuft seit ${since}. ${spoke ? 'Er hat dir eben geantwortet - geh darauf ein.' : 'Er sagt nichts, schaut nur zu - er könnte jeden Moment weiterwischen.'} Halte ihn: steigere, wechsle die Taktik, überrasche ihn. ${pulseLine} ${devLine} Kurz.)`;
}
async function rlLoop(my) {
  let n = 0;
  while (rl.active && my === rl.token) {
    if (activeReplies > 0) { await new Promise(r => setTimeout(r, 500)); continue; }
    n++;
    const ok = await askActive(rlPrompt(n), { silent: true, autoStep: n, speak: true });
    if (my !== rl.token || !rl.active) return;
    if (!ok) {
      if (Date.now() - creditsEmptyAt < 15000) { rlCreditsEmpty(); return; }
      await new Promise(r => setTimeout(r, 4000)); continue;
    }
    const last = history.slice().reverse().find(m => m.role === 'assistant');
    const txt = last ? String(last.content) : '';
    if (rl.caption) rlView().querySelector('#rlCaption').textContent = txt.replace(/^[^:]{1,30}:\s*/gm, '').replace(/\s+/g, ' ').slice(0, 220);
    // Versprochene Fotos prüft maybeSendPromisedPhoto bei jeder Antwort - auch bei denen auf dich
    // Kurze Pause, wie im echten Gespräch - antwortest du, geht es sofort weiter
    const wait = 2500 + Math.random() * 4500, t0 = Date.now(), lu = rl.lastUser;
    while (Date.now() - t0 < wait && my === rl.token && rl.lastUser === lu) await new Promise(r => setTimeout(r, 250));
  }
}
function rlTick() {
  if (!rl.active || rl.halted) return;
  const v = rlView();
  const P = rlPulse();
  if (P && rl.fig) { if (!rl.hrStart) rl.hrStart = P.bpm; rl.hrPeak = Math.max(rl.hrPeak || 0, P.bpm); }
  v.querySelector('#rlStatus').textContent = rl.fig ? `${rlFmt(Date.now() - rl.start)} ${rl.fig2 ? 'bei den beiden' : 'bei ihr'}${P ? ` · ♥ ${P.bpm}${P.d >= 4 ? ' ↑' : P.d <= -4 ? ' ↓' : ''}` : ''}${activeReplies > 0 ? ' · …' : ''}` : '';
}
function closeRoulette(toLive) {
  if (!rl.active) return;
  rlRecord();
  rl.active = false; rl.prep = null;
  try { rlFreeShown(); } catch (e) { quietErr(e); }
  clearInterval(rl.uiTimer);
  const v = rlView(); v.style.display = 'none';
  if (toLive && rl.fig) {
    // Weiter im Live-Gespräch: Besetzung und Verlauf bleiben, wie sie sind
    rl.token++; clearInterval(rl.galTimer); clearInterval(rl.imgTimer);
    rl.fig = null;
    switchMode('live');
    saveCharacters(); renderLivePanel();
    const names = characters.filter(c => !c.isUser).map(c => c.name).join(' und ');
    els.liveScene.value = `Aus dem Zufalls-Videochat ist ein echtes Treffen geworden: Til ist jetzt bei ${names} zuhause, ihr seid im selben Raum - kein Bildschirm mehr dazwischen.`;
    try { sceneImageMemory.state = ''; } catch (e) { quietErr(e); }
    els.liveStartBtn.click();
    return;
  }
  rlHalt();
  rl.fig = null;
  try { if (rl.callHere && callActive) endCall('Anruf beendet.'); } catch (e) { quietErr(e); }
  rl.callHere = false;
  const b = rl.backup; rl.backup = null;
  if (b) {
    memFlush();
    characters = b.characters; history = b.history; sceneStep = b.sceneStep; readyGate = b.readyGate;
    if (b.scene === null) localStorage.removeItem('companion_sceneDesc'); else safeSet('companion_sceneDesc', b.scene);
    try { saveCharacters(); } catch (e) { quietErr(e); }
  }
}

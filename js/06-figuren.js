// ---------- Characters (ensemble mode) ----------
// The traits are checkboxes rather than free text on purpose: a fixed
// vocabulary produces descriptions the model reads consistently, where prose
// written fresh each time drifts. The free-text field is still there for
// everything the boxes don't cover.
const TRAIT_GROUPS = [
  { label: 'Wesen', traits: [
    ['warm', 'warmherzig, zugewandt'],
    ['verspielt', 'verspielt, neckt gern'],
    ['ruhig', 'ruhig, lässt sich Zeit'],
    ['direkt', 'direkt, ohne Umschweife'],
    ['selbstbewusst', 'selbstbewusst'],
    ['zurueckhaltend', 'zurückhaltend, taut langsam auf'],
    ['fuersorglich', 'aufmerksam, achtet auf den anderen'],
    ['ungeduldig', 'ungeduldig, drängt'],
  ]},
  { label: 'Sprechweise', traits: [
    ['knapp', 'knappe Sätze, sagt wenig'],
    ['redselig', 'redet gern und viel'],
    ['bildhaft', 'bildhaft, beschreibt aus'],
    ['deutlich', 'deutlich, unverblümt'],
    ['leise', 'leise, fast flüsternd'],
    ['humorvoll', 'humorvoll, lacht viel'],
    ['fragend', 'fragt nach, will es genau wissen'],
  ]},
  { label: 'Rolle in der Szene', traits: [
    ['fuehrt', 'übernimmt die Führung'],
    ['folgt', 'lässt sich führen'],
    ['wechselt', 'wechselt zwischen führen und folgen'],
    ['beobachtet', 'schaut zu und kommentiert'],
  ]},
  { label: 'Verhältnis zu den anderen', traits: [
    ['vertraut', 'lange vertraut miteinander'],
    ['neu', 'kennen sich erst kurz'],
    ['spannung', 'spannungsgeladen, reizt gern'],
    ['rivalitaet', 'kleine Rivalität, will die Aufmerksamkeit'],
  ]},
];
// Kept apart from the traits on purpose: the trait groups describe temperament,
// and this is not one. It matters for the voice, for the wording the model uses
// and for the portrait, so it gets its own field rather than being hidden in a
// checkbox list.
const GENDERS = [
  ['weiblich', 'weiblich'],
  ['maennlich', 'männlich'],
  ['divers', 'divers'],
  ['offen', 'offen gelassen'],
];
const GENDER_TEXT = Object.fromEntries(GENDERS);

const TRAIT_TEXT = {};
TRAIT_GROUPS.forEach(g => g.traits.forEach(([id, text]) => { TRAIT_TEXT[id] = text; }));

// Die Kennungen sind ohne Umlaute geschrieben ("fuehrt", "zurueckhaltend").
// Modelle schreiben aber gern "führt", "Zurückhaltend" oder gleich den ganzen
// Text ("leise, fast flüsternd") - bisher fiel all das stillschweigend weg, und
// ganze Gruppen blieben leer. Jetzt wird es der richtigen Kennung zugeordnet.
function normTrait(x) {
  return String(x || '').toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z ,]/g, ' ').replace(/\s+/g, ' ').trim();
}
const TRAIT_LOOKUP = {};
TRAIT_GROUPS.forEach(g => g.traits.forEach(([id, text]) => {
  TRAIT_LOOKUP[normTrait(id)] = id;
  TRAIT_LOOKUP[normTrait(text)] = id;
  TRAIT_LOOKUP[normTrait(text.split(',')[0])] = id;
}));

function matchTraits(list, who) {
  const out = [];
  const dropped = [];
  (Array.isArray(list) ? list : []).forEach(raw => {
    const n = normTrait(raw);
    let id = TRAIT_LOOKUP[n] || TRAIT_LOOKUP[n.split(',')[0].trim()];
    if (!id && n.length > 3) {
      const k = Object.keys(TRAIT_LOOKUP).find(k => k.length > 3 && (n.startsWith(k) || k.startsWith(n)));
      if (k) id = TRAIT_LOOKUP[k];
    }
    if (id && !out.includes(id)) out.push(id);
    else if (!id) dropped.push(String(raw));
  });
  if (dropped.length) logEvent('msg', { role: 'system', text: `Eigenschaften ohne Entsprechung verworfen${who ? ' (' + who + ')' : ''}: ${dropped.join(', ')}` });
  return out;
}

// Deliberately contrasting: one who leads and stays close, one who watches and
// comments from a distance. Two figures with the same temperament produce
// dialogue that reads as one voice split in half.
const DEFAULT_CHARACTERS = [
  {
    id: 'c1', name: 'Mia', isUser: false, gender: 'weiblich',
    traits: ['warm', 'verspielt', 'leise', 'fuehrt', 'vertraut'],
    notes: 'Ist körperlich nah und bleibt es. Merkt sofort, wie es mir geht, und richtet sich danach. Kündigt nicht an, was sie tun wird, sondern tut es. Spricht leise und kurz, oft nur halbe Sätze, und lässt Pausen stehen. Wenn sie merkt, dass etwas ankommt, bleibt sie eine Weile dabei, statt gleich etwas Neues zu probieren.',
    pitch: 1.1, rate: 0.95, voice: '', elevenVoice: '',
  },
  {
    id: 'c2', name: 'Lena', isUser: false, gender: 'weiblich',
    traits: ['selbstbewusst', 'direkt', 'humorvoll', 'beobachtet', 'spannung'],
    notes: 'Sitzt erst mit etwas Abstand und schaut zu. Sagt offen, was sie sieht, und stichelt dabei freundlich - gegen Mia genauso wie gegen mich. Nimmt sich Zeit, bevor sie selbst näher kommt, und macht das dann ohne Zögern und ohne zu fragen. Ihre Sätze sind länger und trockener als Mias.',
    pitch: 0.9, rate: 1.0, voice: '', elevenVoice: '',
  },
  {
    id: 'c3', name: 'Ich', isUser: true, gender: 'maennlich',
    traits: ['folgt', 'knapp', 'vertraut'],
    notes: 'Redet wenig, meist ein halber Satz oder nur ein Laut. Lässt sich auf Vorschläge ein, statt selbst zu bestimmen, sagt aber deutlich, wenn etwas besonders ankommt oder wenn es zu viel wird. Kein ausschweifendes Beschreiben der eigenen Empfindungen.',
    pitch: 0.9, rate: 1.0, voice: '', elevenVoice: '',
  },
];

// ---------- Figure archive ----------
// A figure has a permanent identity and a series of versions. Scenes and saved
// chats point at a specific version, which is what lets a figure be reworked
// without silently rewriting every scene it ever appeared in - the old ones
// keep the figure as it was when they were made.
let figureArchive = [];   // [{ id, versions: [ {v, name, traits, notes, pitch, rate, voice, elevenVoice, image, imageKey, created} ] }]
let characters = [];      // working copies in the current cast, each carrying figureId + version
let elevenVoiceCache = []; // filled by loadElevenVoices so character cards can offer the same list

function loadArchive() {
  try {
    const raw = localStorage.getItem('companion_figureArchive');
    figureArchive = raw ? JSON.parse(raw) : [];
  } catch (e) {
    figureArchive = [];
  }
  if (!Array.isArray(figureArchive)) figureArchive = [];
  if (purgeIntimate()) setTimeout(() => { try { saveArchive(); } catch (e) { quietErr(e); } }, 0);
}

// Das Archiv trägt die Vorschaubilder und ist damit der größte Posten im
// localStorage - ausgerechnet hier lief der Schreibvorgang bisher an safeSet
// vorbei, sodass ein voller Speicher als nackter Fehler durchschlug statt als
// erklärte Meldung.
function purgeIntimate() {
  let n = 0;
  const strip = c => { if (!c || typeof c !== 'object') return; ['intimate', 'intimateFields', 'intimateViews'].forEach(k => { if (k in c) { delete c[k]; n++; } }); };
  try { figureArchive.forEach(f => (f.versions || []).forEach(strip)); } catch (e) { quietErr(e); }
  try { (typeof characters !== 'undefined' ? characters : []).forEach(strip); } catch (e) { quietErr(e); }
  return n;
}
function saveArchive() {
  purgeIntimate();
  safeSet('companion_figureArchive', JSON.stringify(figureArchive));
}

function newFigureId() {
  return 'fig_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 1000);
}

// Strips the working-copy fields back out, so what lands in the archive is the
// figure itself and not the place it happened to be used.
function voiceLabel(v) {
  if (!v || !v.elevenVoice) return 'keine eigene Stimme';
  try { const vc = (typeof elevenVoiceCache !== 'undefined' ? elevenVoiceCache : []).find(x => x.voice_id === v.elevenVoice || x.name === v.elevenVoice); if (vc) return vc.name.split(/\s[-–]\s/)[0]; } catch (e) { quietErr(e); }
  return String(v.elevenVoice).slice(0, 24);
}
function versionFromCharacter(c, versionNumber) {
  return {
    v: versionNumber,
    name: c.name,
    traits: Array.isArray(c.traits) ? c.traits.slice() : [],
    notes: c.notes || '',
    pitch: c.pitch, rate: c.rate,
    gender: c.gender || 'offen',
    appearance: c.appearance || '',
    voiceDescription: c.voiceDescription || '',
    userStyle: c.userStyle || '',
    phantom: c.phantom && typeof c.phantom === 'object' ? Object.assign({}, c.phantom) : {},
    isNarrator: !!c.isNarrator,
    // Gehört zur Figur, nicht zur Besetzung: wer ich bin, ändert sich nicht
    // dadurch, dass eine Figur gerade mitspielt oder nicht.
    isUser: !!c.isUser,
    emotional: !!c.emotional,
    styleExamples: c.styleExamples || '',
    signature: c.signature || '',
    deviceStyle: c.deviceStyle || '',
    sigMotion: c.sigMotion || '',
    sigWords: c.sigWords || '',
    toyPref: c.toyPref || '',
    toyWish: c.toyWish || '',
    core: c.core || '',
    learned: c.learned || '',   // 4.39: Selbst gelernt - bleibt bei jeder neuen Version erhalten
    replyLength: c.replyLength || 'mittel',
    temperature: typeof c.temperature === 'number' ? c.temperature : 0.8,
    voice: c.voice || '', elevenVoice: c.elevenVoice || '',
    image: c.image || '', imageKey: c.imageKey || '',
    // Stamm-Bild: das Bild, das festlegt, wie sie aussieht. Alle weiteren
    // Bilder entstehen als Abwandlung davon.
    anchorKey: c.anchorKey || '', variantKey: c.variantKey || '',
    places: Array.isArray(c.places) ? c.places.slice() : undefined, placesSrc: c.placesSrc || '',
    lookTag: c.lookTag || '', lookTagSrc: c.lookTagSrc || '',
    created: new Date().toISOString(),
  };
}

function getFigure(id) {
  return figureArchive.find(f => f.id === id) || null;
}

function latestVersion(figure) {
  return figure && figure.versions.length ? figure.versions[figure.versions.length - 1] : null;
}

function findVersion(figure, versionNumber) {
  if (!figure) return null;
  return figure.versions.find(x => x.v === versionNumber) || latestVersion(figure);
}

// Turns an archived version into a working copy for the current cast. The copy
// is deliberately deep: editing a card must never reach back into the archive.
// isUser wird normalerweise der Figur entnommen. Nur wo eine Besetzungszeile
// ausdrücklich etwas anderes sagt, wird der Wert übergeben.
function characterFromVersion(figure, versionNumber, isUser) {
  const version = findVersion(figure, versionNumber);
  if (!version) return null;
  return Object.assign(JSON.parse(JSON.stringify(version)), {
    isNarrator: !!version.isNarrator,
    id: figure.id + '_v' + version.v,
    figureId: figure.id,
    version: version.v,
    isUser: isUser === undefined ? !!version.isUser : !!isUser,
  });
}

// Es kann nur eine Ich-Figur geben. Steht keine in der Besetzung, ist das in
// Ordnung - dann schreibt das Modell keine Zeilen für mich.
function keepSingleUser(keepFigureId) {
  characters.forEach(c => {
    if (c.figureId !== keepFigureId) c.isUser = false;
  });
}

// Im Archiv dürfen mehrere Ich-Figuren stehen (verschiedene Seiten von mir).
// Früher verloren alle anderen das Merkmal, sobald eine Figur "Das bin ich"
// bekam - das ließ sich nicht rückgängig machen. Eindeutig muss es nur in der
// aktuellen Besetzung sein, sonst wüsste das Gespräch nicht, wer ich bin.
function demoteOtherUserFigures(keepFigureId) {
  keepSingleUser(keepFigureId);
}
// Welche Ich-Figur gilt, wenn gerade keine in der Besetzung steht:
// die aus der Besetzung, sonst die zuletzt bearbeitete.
function archiveMeFigure() {
  const inCast = characters.find(c => c.isUser && c.figureId);
  if (inCast) { const f = getFigure(inCast.figureId); if (f && (latestVersion(f) || {}).isUser) return f; }
  const mine = figureArchive.filter(f => (latestVersion(f) || {}).isUser);
  if (mine.length < 2) return mine[0] || null;
  const when = f => Math.max(0, ...f.versions.map(v => Date.parse(v.created || 0) || 0));
  return mine.sort((a, b) => when(b) - when(a))[0];
}

// ---------- Mindestalter ----------
// Jede Figur ist mindestens 21. Die Vorgabe im Prompt allein reichte nicht:
// Ein Entwurf kam mit 17 zurück. Deshalb prüft die App jetzt selbst - beim
// Erzeugen, beim Sichern, beim Entwerfen einer Szene und vor jedem Gespräch
// oder jeder Geschichte. Im Zweifel wird abgelehnt, nicht umgeschrieben: Eine
// geänderte Zahl ließe den übrigen Text (Notizen, Beispielzeilen) unberührt.
const MIN_AGE = 21;
const UNDERAGE_WORDS = /\b(minderj[aä]hrig\w*|teen\w*|jugendlich\w*|sch[uü]lerin\w*|schulm[aä]dchen|gymnasiast\w*|pubert\w*|kindlich\w*|underage|minor|schoolgirl|highschool|high school)\b/i;
const AGE_PATTERNS = [
  /\b(?:m[aä]dchen|frau|girl)\s+von\s+(\d{1,2})\b(?!\s*(?:uhr|minuten|sekunden|mal|%|euro|€|kilo|kg|cm|metern?))/gi,
  /alter\s*:\s*(?:wirkt\s+(?:wie\s+)?)?(?:etwa\s+|ca\.?\s*|um\s+die\s+)?(\d{1,3})/gi,
  /wirkt\s+wie\s+(\d{1,3})\b/gi,
  /(\d{1,3})\s*(?:-\s*)?j[aä]hrig/gi,
  /(\d{1,3})\s+jahre?\s+alt/gi,
  /(\d{1,3})\s*(?:-\s*)?years?(?:\s*-\s*|\s+)old/gi,
  /\bage[d]?\s*:?\s*(\d{1,3})\b/gi,
  // Häufige Kurzformen, die vorher durchrutschten: „Alter 19", „19 Jahre", „Lena, 19, Studentin"
  /\balter\s+(?:von\s+)?(\d{1,2})\b/gi,
  /\b(1\d|20)\s+jahre\b(?!n)/gi,
  /^[^\n,]{2,40},\s*(1\d|20)\s*,/gim,
];
function ageIssue(c) {
  if (!c) return null;
  const text = [c.name, c.appearance, c.notes, c.styleExamples, c.voiceDescription, c.userStyle, c.intimate, c.signature, c.teaser]
    .map(x => x && typeof x === 'object' ? JSON.stringify(x) : String(x || '')).join('\n');
  for (const re of AGE_PATTERNS) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) {
      const n = parseInt(m[1], 10);
      if (n < MIN_AGE) return `Alter ${n}`;
    }
  }
  if (UNDERAGE_WORDS.test(text)) return 'wirkt nicht erwachsen';
  return null;
}
function ageErrorText(c, issue) {
  return `${c && c.name ? c.name : 'Die Figur'} wurde nicht übernommen (${issue}). Alle Figuren müssen mindestens ${MIN_AGE} Jahre alt sein und so beschrieben werden.`;
}
// Figuren der aktuellen Besetzung, die die Regel verletzen - vor Gespräch und
// Geschichte geprüft, damit auch ältere Archiv-Einträge nicht mitspielen.
function ageGuard(c) {
  const issue = ageIssue(c);
  if (issue) throw new Error(ageErrorText(c, issue));
}
function castAgeProblems() {
  return characters.map(c => ({ c, issue: ageIssue(c) })).filter(x => x.issue);
}

// 5.48: Jede neue Figur - egal ob aus einem Satz, einer Geschichte, einem Text oder Paket - läuft durch dieselbe Einrichtung (queueNewFigure).
// Vorher suchten drei Zeitgeber die Figur über den Namen und „die letzte im Archiv": entstanden mehrere auf einmal, bekam nur die letzte Bilder.
function addFigureToArchive(c, opts) {
  const figure = { id: newFigureId(), versions: [versionFromCharacter(c, 1)] };
  figureArchive.push(figure);
  if (c && !c.isUser && !(opts && opts.hold)) setTimeout(() => { try { queueNewFigure(figure.id); } catch (e) { quietErr(e); } }, 1500);
  return figure;
}

// Writes the working copy back. Either the current version is replaced, or a
// new one is appended - the choice is the user's, made at the moment they save
// rather than being asked on every keystroke.
function storeCharacterVersion(c, asNewVersion) {
  const issue = ageIssue(c);
  if (issue) throw new Error(ageErrorText(c, issue));
  let figure = getFigure(c.figureId);
  if (!figure) {
    figure = addFigureToArchive(c);
    c.figureId = figure.id;
    c.version = 1;
    saveArchive();
    return figure.versions[0];
  }
  const prevLook = (latestVersion(figure) || {}).appearance || '';
  if (!c.isUser && !c.isNarrator && (c.appearance || '') !== prevLook && !c._lookFromImage) setTimeout(() => autoPhantom(figure.id, 'Aussehen geändert'), 800);
  delete c._lookFromImage;
  if (asNewVersion) {
    const next = Math.max(...figure.versions.map(x => x.v)) + 1;
    const version = versionFromCharacter(c, next);
    figure.versions.push(version);
    c.version = next;
    saveArchive();
    return version;
  }
  const index = figure.versions.findIndex(x => x.v === c.version);
  const version = versionFromCharacter(c, c.version || 1);
  if (index >= 0) figure.versions[index] = version;
  else figure.versions.push(version);
  saveArchive();
  return version;
}

function loadCharacters() {
  try {
    const raw = localStorage.getItem('companion_characters');
    characters = raw ? JSON.parse(raw) : JSON.parse(JSON.stringify(DEFAULT_CHARACTERS));
  } catch (e) {
    characters = JSON.parse(JSON.stringify(DEFAULT_CHARACTERS));
  }
  if (!Array.isArray(characters) || !characters.length) {
    characters = JSON.parse(JSON.stringify(DEFAULT_CHARACTERS));
  }
}

// The same figure twice in one cast produces two voices answering as one
// person. Duplicates are dropped whenever the cast is written, which also
// cleans up casts that already picked some up.
function dedupeCast() {
  const seen = new Set();
  const before = characters.length;
  characters = characters.filter(c => {
    const key = c.figureId || ('name:' + (c.name || '').toLowerCase());
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return before - characters.length;
}

// 5.59: Das Bild steht schon im Figurenarchiv - in der Besetzung nicht noch einmal mitspeichern (je Figur bis zu 40 KB)
function castImage(c) { const f = c && c.figureId ? getFigure(c.figureId) : null; return f ? ((f.versions.find(v => v.v === c.version) || latestVersion(f) || {}).image || '') : ''; }
function castJson(list) { return JSON.stringify(list, function (k, v) { return k === 'image' && typeof v === 'string' && v && castImage(this) === v ? undefined : v; }); }
function castFill(list) { if (Array.isArray(list)) list.forEach(c => { if (c && !c.image) c.image = castImage(c); }); return list; }
// Klappt das Speichern nicht, bleibt die Besetzung trotzdem im laufenden Gespräch - vorher brach das Dazuholen mittendrin ab
function saveCharacters() {
  dedupeCast();
  try { safeSet(castKey(activeCastMode), castJson(characters)); } catch (e) { quietErr(e); logEvent('msg', { role: 'system', text: 'Besetzung gilt nur bis zum Schließen der App: ' + e.message }); }
}

// Live-Gespräch und Geschichte haben je eine eigene Besetzung und einen
// eigenen Erzähler. Die übrige App arbeitet weiter mit "characters" und den
// Erzähler-Schlüsseln - beim Wechsel des Bereichs wird einfach ausgetauscht,
// was dort gerade gilt. Die Geschichte startet beim allerersten Mal mit einer
// Kopie der Live-Besetzung.
let activeCastMode = 'live';
function castKey(mode) { return mode === 'story' ? 'companion_storyCast' : 'companion_characters'; }
function narratorKey(mode, what) { return `companion_${mode}_narrator${what}`; }

function activateCast(mode) {
  if (mode === activeCastMode) return;
  saveCharacters();
  safeSet(narratorKey(activeCastMode, 'Figure'), localStorage.getItem('companion_narratorFigure') || '');
  safeSet(narratorKey(activeCastMode, 'Enabled'), localStorage.getItem('companion_narratorEnabled') || 'false');

  try {
    const raw = localStorage.getItem(castKey(mode));
    if (raw) characters = castFill(JSON.parse(raw));
    else characters = JSON.parse(JSON.stringify(characters));   // erster Besuch: Kopie
  } catch (e) { /* bleibt, wie es ist */ }
  if (!Array.isArray(characters)) characters = [];
  const fig = localStorage.getItem(narratorKey(mode, 'Figure'));
  if (fig !== null) {
    safeSet('companion_narratorFigure', fig);
    safeSet('companion_narratorEnabled', localStorage.getItem(narratorKey(mode, 'Enabled')) || 'false');
  }
  activeCastMode = mode;
  safeSet(castKey(mode), JSON.stringify(characters));
}

function aiCharacters() { return characters.filter(c => !c.isUser); }
function userCharacter() { return characters.find(c => c.isUser) || null; }

// Turns the checkboxes plus the free text into the sentence the model actually
// reads. Keeping this in one place means the prompt phrasing stays uniform
// across every character.
// Handschrift am Gerät: jede Figur fühlt sich anders an - aus Eigenschaften und Beschreibung abgeleitet (überschreibbar)
// Spielzeug-Wünsche: manche Figur will nur mit dem Stroker, manche nur mit Gerät 2, manche mit beidem - und fordert es ein
function assignToyPrefs() {
  let n = 0;
  figureArchive.forEach(f => { const v = latestVersion(f); if (!v || v.isUser || v.isNarrator || v.toyPref) return;
    const ax = axesFor(Object.assign({ figureId: f.id }, v)), d = ax ? ax.d : null, r = Math.random();
    // führend/kinky eher Gerät 2 oder beides, zärtlich/hingebungsvoll eher Gerät 1, rund ein Drittel bleibt „egal"
    const pref = r < 0.33 ? '' : d && d.fuehrt > 0.3 && d.kink > 0 ? (r < 0.66 ? 'g2' : 'beide') : d && d.wild < -0.2 ? 'g1' : ['g1', 'g2', 'beide'][Math.floor(Math.random() * 3)];
    if (pref) { v.toyPref = pref; n++; } });
  if (n) { saveArchive(); characters = characters.map(c => { const f = c.figureId && figureArchive.find(x => x.id === c.figureId); return f ? Object.assign(c, { toyPref: latestVersion(f).toyPref || '' }) : c; }); showToast(`${n} Figuren haben jetzt einen Spielzeug-Wunsch - im Editor jeder Figur änderbar`); }
}
function toyPrefText(c) {
  const d1 = 'dem Stroker (Gerät 1)', d2 = ((localStorage.getItem('companion_device2Desc') || '').trim().split(/[.,]/)[0] || 'Gerät 2').slice(0, 60);
  const want = c.toyPref === 'g1' ? `heute NUR mit ${d1}` : c.toyPref === 'g2' ? `heute NUR mit ${d2} (Gerät 2)` : c.toyPref === 'beide' ? `mit beidem gleichzeitig - ${d1} und ${d2}` : c.toyPref === 'edge' ? 'heute vor allem mit dem Prostata-Vibrator (Edge) spielen - sie steuert ihn selbst' : c.toyPref === 'g1edge' ? `mit ${d1} und dem Prostata-Vibrator (Edge) zugleich` : '';
  const has1 = device1.isConnected(), has2 = typeof device2 !== 'undefined' && device2.isConnected(), hasE = edgeConnected();
  const missing = (c.toyPref === 'g1' && !has1) || (c.toyPref === 'g2' && !has2) || (c.toyPref === 'beide' && !(has1 && has2)) || (c.toyPref === 'edge' && !hasE) || (c.toyPref === 'g1edge' && !(has1 && hasE));
  return `SPIELZEUG-WUNSCH: ${c.name} will ${want}${(c.toyWish || '').trim() ? (want ? '; am liebsten ' : 'am liebsten ') + c.toyWish.trim() : ''}. Sie fordert es früh ein und besteht darauf, in ihrer Art (bittend, befehlend, neckend).${missing ? ' Es ist gerade NICHT verbunden - sie bemerkt das und reagiert nach ihrem Charakter (schmollt, wird streng, lockt Til, es anzuschließen), bis es da ist.' : ''}`;
}
function deviceStyleScores(c) {
  const tr = c.traits || [], tx = ((c.notes || '') + ' ' + (c.signature || '') + ' ' + (c.core || '')).toLowerCase(), has = (...k) => k.filter(x => tr.includes(x)).length;
  return {
    control: has('fuehrt', 'selbstbewusst', 'direkt', 'deutlich') * 2 + (/(dominant|streng|bestimm|kontroll|befiehl|herrin|lässt (dich )?warten|fessel|peitsch)/.test(tx) ? 3 : 0),
    tender: has('warm', 'fuersorglich', 'ruhig', 'leise', 'zurueckhaltend') * 2 + (/(zärtlich|sanft|liebevoll|hingebungsvoll|langsam)/.test(tx) ? 3 : 0),
    tease: has('verspielt', 'humorvoll', 'spannung', 'wechselt') * 2 + (/(neck|frech|spiel|reiz|kokett)/.test(tx) ? 3 : 0),
    urge: has('ungeduldig', 'rivalitaet') * 2 + (/(wild|gierig|hungrig|unersättlich|drängt|schnell)/.test(tx) ? 3 : 0),
    follow: has('folgt', 'zurueckhaltend') * 2 + (/(devot|gehorch|lässt sich führen|unterwürfig|schüchtern)/.test(tx) ? 3 : 0),
  };
}
function deviceStyleAuto(c) {
  const tr = c.traits || [], tx = ((c.notes || '') + ' ' + (c.signature || '')).toLowerCase(), has = (...k) => k.filter(x => tr.includes(x)).length;
  const sc = {
    control: has('fuehrt', 'selbstbewusst', 'direkt', 'deutlich') * 2 + (/(dominant|streng|bestimm|kontroll|befiehl|herrin|lässt (dich )?warten)/.test(tx) ? 3 : 0),
    tender: has('warm', 'fuersorglich', 'ruhig', 'leise', 'zurueckhaltend') * 2 + (/(zärtlich|sanft|liebevoll|hingebungsvoll|langsam)/.test(tx) ? 3 : 0),
    tease: has('verspielt', 'humorvoll', 'spannung', 'wechselt') * 2 + (/(neck|frech|spiel|reiz|kokett)/.test(tx) ? 3 : 0),
    urge: has('ungeduldig', 'rivalitaet') * 2 + (/(wild|gierig|hungrig|unersättlich|drängt|schnell)/.test(tx) ? 3 : 0),
  };
  const ax = (typeof axesFor === 'function') ? axesFor(c) : null;
  if (ax && AXIS_TYPE_KEY[ax.top] && AXIS_TYPE_KEY[ax.top] !== 'follow') sc[AXIS_TYPE_KEY[ax.top]] = 99;   // KI-Einschätzung aus dem ganzen Text hat Vorrang
  const order = Object.entries(sc).sort((a, b) => b[1] - a[1]), top = order[0][1] > 0 ? order[0][0] : 'tender', second = order[1][1] > 1 ? order[1][0] : null;
  const S = {
    control: 'bestimmt das Tempo selbst: lange, tiefe Hübe (tief_langsam, ganze_laenge), lässt warten (halbweg_anhalten, treppe), hört kurz vor dem Höhepunkt abrupt auf und macht erst auf ihr Wort weiter',
    tender: 'ruhig und hingebungsvoll: atem, welle, wellenhub, ganze_laenge langsam, weiche Übergänge, baut sehr langsam auf',
    tease: 'neckend: spitze_necken, locken, stottern, zittern_oben, wellen_hoch, huebchen, ständige Tempowechsel und kleine Überraschungen',
    urge: 'drängend und wild: steigern, rampe, zitterhub, schwebung, schnelle volle Hübe, kaum Pausen',
  };
  return S[top] + (second ? '; dazu ein wenig ' + S[second].split(':')[0] : '');
}
// 5.41: Vorher reichten Wortteile - „helfen" (elf), „Kaffee" (fee), „Teamgeist" oder „Lidschatten" machten eine normale Frau zum
// Fabelwesen, das sich verwandeln soll. Jetzt zählen nur Wörter, die wirklich ein Wesen meinen.
const MAGIC_RE = /magisch|übernatürlich|nymphe|zauberin|dämon|(?<!\p{L})(teufelin|hexe|faun(?!a)|salamander|motte|gestaltwandl|dryade|sirene|succub|sukkub|vampir|meerjungfrau|nixe)|(?<!\p{L})(fee|feen\p{L}*|fae|(wald|wasser|hoch|dunkel|nacht|halb|licht|eis)?elf(e|en|in|enfrau|enwesen|enkönigin)|halbelf|\p{L}*elbin|(wald|wasser|feuer|natur|luft|nacht|berg|fluss|nebel|wind|sturm)geist(er)?|geister(frau|wesen))(?!\p{L})|(kristall|nebel|schatten|sternen|licht|feuer|eis|wasser|wald)-?(wesen|gestalt|frau|tochter|königin|kind)|aus (purem |reinem |lebendem |lebendigem )?(nebel|schatten|licht|kristall|sternenstaub|sternenlicht|glut|rauch)(?!\p{L})|(?<!\p{L})(kein|nicht) (ganz )?mensch|wesen aus/iu;
function isMagicalFigure(c) {
  try { if (speciesInfo(c.appearance).nonHuman) return true; } catch (e) { quietErr(e); }
  return MAGIC_RE.test(String(c.appearance || '') + ' ' + String(c.notes || '').slice(0, 400));
}
// Sichtbares Zeichen der Verwandlung: kurzer Farbschleier und eine Zeile im Protokoll
const GESTALT = { wasser: ['🌊', 'Wasser', 'rgba(60,140,255,0.28)'], nebel: ['🌫️', 'Nebel', 'rgba(220,220,235,0.30)'], feuer: ['🔥', 'Glut', 'rgba(255,110,40,0.30)'], schatten: ['🌑', 'Schatten', 'rgba(10,0,30,0.55)'], licht: ['✨', 'Licht', 'rgba(255,245,190,0.35)'], ranken: ['🌿', 'Ranken', 'rgba(60,180,90,0.28)'] };
function gestaltFx(kind) {
  const g = GESTALT[kind]; if (!g) return;
  const who = currentSpeaker && Date.now() - currentSpeakerAt < 20000 && currentSpeaker !== 'Erzähler' ? String(currentSpeaker).split(' ')[0] : 'Sie';
  try { logEvent('msg', { role: 'system', text: `${g[0]} Verwandlung: ${who} wird zu ${g[1]}.` }); } catch (e) { quietErr(e); }
  try {
    const v = document.createElement('div');
    v.style.cssText = `position:fixed; inset:0; z-index:2500; pointer-events:none; background:radial-gradient(circle at 50% 45%, ${g[2]}, transparent 75%); opacity:0; transition:opacity 1.2s;`;
    document.body.appendChild(v); requestAnimationFrame(() => { v.style.opacity = '1'; });
    setTimeout(() => { v.style.opacity = '0'; }, 2600); setTimeout(() => v.remove(), 4200);
    showToast(`${g[0]} ${who} wird zu ${g[1]}`);
  } catch (e) { quietErr(e); }
}
function describeCharacter(c) {
  const parts = [];
  if (c.gender && c.gender !== 'offen') parts.push(`Geschlecht: ${GENDER_TEXT[c.gender] || c.gender}`);
  // Given to the writing model as well, so hair or eyes can be mentioned
  // without being invented differently each time.
  // Gekürzt: das Gespräch braucht das Auffälligste, nicht bei jeder Nachricht
  // die ganze Körperbeschreibung - die geht nur an die Bildmodelle.
  if ((c.appearance || '').trim()) parts.push(`Aussehen: ${appearanceShort(c.appearance.replace(/\s*\n\s*/g, '; '), 380)}`);
  // Die eigene Beschreibung zuerst - sie ist maßgeblich. Die Häkchen folgen
  // als grobe Richtung; bei einem Widerspruch gilt der Text.
  if (c.notes && c.notes.trim()) parts.push(c.notes.trim());
  const picked = TRAIT_GROUPS.map(group => {
    const t = group.traits.filter(([id]) => (c.traits || []).includes(id)).map(([, text]) => text);
    return t.length ? `${group.label}: ${t.join(', ')}` : '';
  }).filter(Boolean);
  if (picked.length) parts.push(`Grobe Richtung (${picked.join('; ')}) - bei Widerspruch gilt die Beschreibung`);
  if (c.isUser && typeof intimatePhrase === 'function' && intimatePhrase(c)) parts.push(`Körperlich (die Figuren kennen ihn so und dürfen beiläufig, passend zu ihrem Charakter, darauf eingehen - Komplimente, Necken, Staunen): ${intimatePhrase(c)}`);
  if (!c.isUser && !c.isNarrator && (c.core || '').trim()) parts.push(`CHARAKTERKERN (so ist sie wirklich - danach handelt, spricht und entscheidet sie; sie treibt die Geschichte aktiv in ihre Richtung, greift ihre Motive immer wieder auf und bringt ihre Vorlieben nach und nach ins Spiel: vorschlagen, Til fragen, behutsam ausprobieren, dann steigern): ${c.core.trim().replace(/\s*\n\s*/g, ' | ')}`);
  if (!c.isUser && !c.isNarrator) parts.push(`HANDSCHRIFT AM GERÄT: ${(c.deviceStyle || '').trim() || deviceStyleAuto(c)} - führt SIE das Gerät, bewegt es sich so (Marker und Muster entsprechend wählen); andere Figuren haben ihre eigene Art, man soll am Gerät spüren, wer gerade dran ist`);
  if (!c.isUser && !c.isNarrator) { const fm = fmPromptText(c); if (fm) parts.push(fm); }   // 4.53
  // 4.52: Magische Wesen können sich mitten in der Szene verwandeln - und das Gerät verwandelt sich mit
  if (!c.isUser && !c.isNarrator && isMagicalFigure(c) && localStorage.getItem('companion_transform') !== '0') parts.push(`VERWANDLUNG: Sie ist kein Mensch und kann ihre Gestalt wechseln - in eine Form, die zu ihrer Art passt (Wasser, Nebel, Feuer/Glut, Schatten mit vielen Händen, Licht, Ranken). Höchstens einmal pro Szene, an einem Wendepunkt oder wenn Til es sich wünscht: Die Verwandlung geschieht spürbar und sinnlich (wie fühlt sich ihre neue Gestalt an ihm an?), danach bleibt sie eine Weile so oder kehrt zurück. Schreib dann genau an den Anfang den passenden Marker <<gestalt_wasser>>, <<gestalt_nebel>>, <<gestalt_feuer>>, <<gestalt_schatten>>, <<gestalt_licht>> oder <<gestalt_ranken>> - das Gerät bewegt sich dann übernatürlich, wie ihre neue Gestalt.`);
  if (!c.isUser && !c.isNarrator && localStorage.getItem('companion_toyPrefs') === '1' && (c.toyPref || (c.toyWish || '').trim())) parts.push(toyPrefText(c));
  if (!c.isUser && !c.isNarrator) { const L = (c.learned || (c.figureId ? figureLearned(c.figureId) : '') || '').trim(); if (L) parts.push(`SELBST GELERNT (was bei Til ankommt - so lebt sie ihr Wesen bei ihm aus; natürlich umsetzen, nie aufzählen oder erwähnen): ${L.replace(/\s*\n\s*/g, ' ')}`); }
  if (!c.isUser && (c.signature || '').trim()) parts.push(`MARKENZEICHEN: ${c.signature.trim()} - setze es immer wieder ein (etwa jede zweite oder dritte Antwort, in der sie handelt), damit man sie sofort daran erkennt - aber erst, wenn es schon körperlich zur Sache geht, nicht beim Plaudern oder in den ersten Antworten. Nie ankündigen („hier kommt mein Markenzeichen") - es ergibt sich aus der Situation, die sie dafür herbeiführt (ein kurzes Zögern, ein Blick, ein geflüsterter Satz), und ist dann einfach DA. ${parseSigMotion(c.sigMotion) ? `Setzt sie es ein, schreibe genau an den Anfang den Marker <<markenzeichen>> - das Gerät spielt dann ihre Signatur-Folge (${Math.round(parseSigMotion(c.sigMotion).reduce((t, x) => t + (x.ms || 0), 0) / 1000)} s), und andere Marker warten so lange. Ablauf: ${sigMotionHuman(parseSigMotion(c.sigMotion))}. Ihre Worte und Handlungen in diesem Abschnitt folgen genau diesem Ablauf (beim Stillstand das Zögern oder ein Flüstern, bei den harten Stößen das, was sie dazu sagt) - in ihrem eigenen Ton, gern jedes Mal etwas anders kommentiert. Den Ablauf selbst NIE hinschreiben oder aufzählen (keine Sekunden, Zahlen, Positionen, Schritte) - das Gerät spielt ihn, sie lebt ihn nur${sigWordsOf(c).length ? `. Ihre typischen Worte dabei (gern abgewandelt, nicht jedes Mal wörtlich): ${sigWordsOf(c).map(w => '„' + w.x + '"').join(' … ')}` : ''}` : 'beschreibt es eine Bewegung, gehört ein passender Marker dazu'}`);
  const clean = parts.map(p => p.replace(/[.\s]+$/, ''));
  return `${c.name}${c.isUser ? ' (das bin ich)' : ''} - ` + (clean.length ? clean.join('. ') + '.' : 'keine nähere Beschreibung.');
}

// ---------- Eigene Stimme entwerfen (ElevenLabs Voice Design) ----------
// Zwei Schritte bei ElevenLabs: aus einer Beschreibung entstehen Hörproben,
// die gewählte wird dann als dauerhafte Stimme gespeichert. Das Speichern
// belegt einen Platz für eigene Stimmen im Konto - wie viele es davon gibt,
// hängt vom Abo ab. Deshalb nur auf Knopfdruck, nie automatisch.
// Das Textfeld zur Stimmbeschreibung, damit ein Entwurf dort sichtbar wird.
// Als WeakMap statt am Figurenobjekt - sonst wanderte ein Bedienelement mit in
// den Speicher.
const voiceAreaFor = new WeakMap();

async function elevenCall(path, payload) {
  const key = apiKeyFor('companion_elevenKey');
  const res = await fetch('https://api.elevenlabs.io/v1/' + path, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    let detail = '';
    try { detail = JSON.stringify(await res.json()).slice(0, 260); } catch (e) { quietErr(e); }
    throw new Error('ElevenLabs ' + res.status + (detail ? ': ' + detail : ''));
  }
  return res.json();
}

function buildVoiceDesignRequest(c) {
  const traits = TRAIT_GROUPS.flatMap(g => g.traits.filter(([id]) => (c.traits || []).includes(id)).map(([, t]) => t)).join(', ');
  return `Beschreibe die Stimme dieser Figur für ElevenLabs Voice Design und schreibe einen Probetext.

Figur: ${c.name}
${c.gender && c.gender !== 'offen' ? 'Geschlecht: ' + GENDER_TEXT[c.gender] : ''}
Aussehen: ${appearanceShort(String(c.appearance || '').replace(/\s*\n\s*/g, '; '), 300)}
Wesen: ${traits || '-'}
Notizen: ${String(c.notes || '').slice(0, 600)}
So spricht sie: ${String(c.styleExamples || '').slice(0, 400)}

"description": englisch, 2 bis 4 Sätze - Geschlecht, ungefähres Alter (erwachsen), Stimmlage, Klangfarbe (etwa warm, rau, hauchig, klar), Sprechtempo, Stimmung, Ausdruck. Die Figur spricht Deutsch - aber gern mit Akzent oder Dialekt, wenn er zu ihr passt: ein leichter französischer Akzent, italienische Melodie, russische Härte, schwedischer Singsang, Wiener Schmäh, Schweizer Färbung, bei Fantasiewesen ein fremdartiger, nicht zuzuordnender Klang. Schreib ihn dann ausdrücklich hinein, etwa "speaks German with a light French accent". Nicht jede Figur braucht einen, aber ruhig öfter als selten - das macht die Stimmen unterscheidbar. Ohne Akzent: "speaks German without an accent". Keine Namen realer Personen und keine bekannten Stimmen nachahmen.
"text": deutsch, 150 bis 300 Zeichen, so wie genau diese Figur reden würde - daran hört man die Stimme zur Probe.

Antworte NUR mit JSON: {"description": "...", "text": "..."}`;
}

function playBase64Mp3(b64) {
  const audio = new Audio('data:audio/mpeg;base64,' + b64);
  audio.play().catch(quietErr);
  return audio;
}

// Drei Hörproben, jede mit Anhören und Nehmen. "Neu entwerfen" würfelt neu,
// ohne einen Platz zu belegen - erst "Nehmen" speichert.
function chooseVoicePreview(name, previews) {
  return new Promise(resolve => {
    let playing = null;
    const stop = () => { if (playing) { try { playing.pause(); } catch (e) { quietErr(e); } playing = null; } };
    const dialog = document.createElement('div');
    dialog.className = 'choice-dialog';
    const box = document.createElement('div');
    box.className = 'box';
    const text = document.createElement('p');
    text.textContent = `Drei Stimmen für ${name}. Hör sie dir an und nimm die passende - sie wird dann in deinem ElevenLabs-Konto gespeichert.`;
    box.appendChild(text);
    previews.forEach((pv, k) => {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex; gap:8px;';
      const play = document.createElement('button');
      play.className = 'btn-secondary';
      play.textContent = `▶ Stimme ${k + 1}`;
      play.onclick = () => { stop(); playing = playBase64Mp3(pv.audio_base_64); };
      const take = document.createElement('button');
      take.className = 'btn-primary';
      take.textContent = 'Nehmen';
      take.onclick = () => { stop(); dialog.remove(); resolve({ pick: pv }); };
      row.appendChild(play);
      row.appendChild(take);
      box.appendChild(row);
    });
    const again = document.createElement('button');
    again.className = 'btn-secondary';
    again.textContent = 'Neu entwerfen';
    again.onclick = () => { stop(); dialog.remove(); resolve({ again: true }); };
    box.appendChild(again);
    const cancel = document.createElement('button');
    cancel.className = 'btn-secondary';
    cancel.textContent = 'Abbrechen';
    cancel.onclick = () => { stop(); dialog.remove(); resolve({}); };
    box.appendChild(cancel);
    dialog.appendChild(box);
    document.body.appendChild(dialog);
  });
}

async function designVoiceForFigure(c, button, onDone) {
  if (!apiKeyFor('companion_elevenKey')) { addMsg('system', 'Für eigene Stimmen wird ein ElevenLabs-Schlüssel gebraucht.'); return; }
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  const label = button.textContent;
  button.disabled = true;
  try {
    // Steht schon eine Beschreibung bei der Figur, gilt sie - du hast sie
    // gelesen oder geändert. Sonst entsteht eine und wird ins Feld übernommen.
    let description = String(c.voiceDescription || '').trim();
    let sample = '';
    if (!description || !String(c.styleExamples || '').trim()) {
      button.textContent = 'Beschreibe Stimme...';
      const raw = await callProvider(provider, buildVoiceDesignRequest(c),
        [{ role: 'user', content: 'Gib Beschreibung und Probetext als JSON zurück.' }],
        0.7, taskBudget('draft', 900), { task: 'draft' });
      const spec = extractJson(raw) || {};
      if (!description) description = String(spec.description || '').trim();
      sample = String(spec.text || '').trim();
    }
    description = description.slice(0, 1000);
    if (!description) throw new Error('Keine Stimmbeschreibung erhalten.');
    // Deutsch muss sie sprechen - der Text ist deutsch. Einen Akzent darf sie
    // haben; früher wurde hier "no foreign accent" erzwungen.
    if (localStorage.getItem('companion_lang') === 'en') { if (!/english/i.test(description)) description = description.replace(/\s*Speaks German[^.]*\./gi, '') + ' Speaks English.'; } else if (!/german/i.test(description)) description += ' Speaks German.';
    if (!c.voiceDescription) {
      c.voiceDescription = description;
      if (voiceAreaFor.has(c)) voiceAreaFor.get(c).value = description;
    }
    if (!sample) sample = String(c.styleExamples || '').replace(/\s+/g, ' ').trim();
    // ElevenLabs verlangt mindestens 100 Zeichen Probetext.
    if (sample.length < 100) sample = (sample + ' ' + String(c.styleExamples || '').replace(/\s+/g, ' ')).trim();
    if (sample.length < 100) sample = (sample + ' Schön, dass du da bist. Lass uns einfach sehen, wohin uns dieser Abend führt - ich habe Zeit.').trim();
    sample = sample.slice(0, 1000);

    for (;;) {
      button.textContent = 'Erzeuge Hörproben...';
      let data;
      try {
        data = await elevenCall('text-to-voice/design', { voice_description: description, text: sample, model_id: 'eleven_ttv_v3' });
      } catch (err) {
        // Ältere Konten kennen das v3-Modell für Voice Design womöglich nicht.
        data = await elevenCall('text-to-voice/design', { voice_description: description, text: sample, model_id: 'eleven_multilingual_ttv_v2' });
      }
      const previews = Array.isArray(data.previews) ? data.previews.filter(p => p.generated_voice_id && p.audio_base_64) : [];
      if (!previews.length) throw new Error('ElevenLabs hat keine Hörproben geliefert.');
      logEvent('msg', { role: 'system', text: `Stimmentwurf für ${c.name}: ${description}` });

      button.textContent = 'Wähle eine Stimme...';
      const choice = await chooseVoicePreview(c.name, previews);
      if (choice.again) continue;
      if (!choice.pick) return;

      button.textContent = 'Speichere Stimme...';
      const saved = await elevenCall('text-to-voice', {
        voice_name: `${c.name} (Begleiter-App)`,
        voice_description: description.slice(0, 500),
        generated_voice_id: choice.pick.generated_voice_id,
      });
      const voiceId = saved.voice_id;
      if (!voiceId) throw new Error('Gespeichert, aber ohne Stimmkennung.');
      if (!elevenVoiceCache.some(v => v.voice_id === voiceId)) {
        elevenVoiceCache.push({ voice_id: voiceId, name: `${c.name} (Begleiter-App)`, labels: {} });
      }
      c.elevenVoice = voiceId;
      if (onDone) onDone(voiceId);
      addMsg('system', `${c.name} hat eine eigene Stimme. Mit Sichern festhalten.`);
      return;
    }
  } catch (err) {
    addMsg('system', 'Stimme entwerfen fehlgeschlagen: ' + err.message);
  } finally {
    button.disabled = false;
    button.textContent = label;
  }
}

function fillVoiceOptions(sel, selected, kind) {
  sel.innerHTML = '';
  const empty = document.createElement('option');
  empty.value = '';
  empty.textContent = kind === 'eleven' ? '(Standardstimme)' : '(Standardstimme)';
  sel.appendChild(empty);
  const list = kind === 'eleven'
    ? elevenVoiceCache.map(v => [v.voice_id, v.name])
    : speechSynthesis.getVoices().map(v => [v.name, `${v.name} (${v.lang})`]);
  list.forEach(([value, label]) => {
    const opt = document.createElement('option');
    opt.value = value;
    opt.textContent = label;
    sel.appendChild(opt);
  });
  if (selected && list.some(([value]) => value === selected)) sel.value = selected;
}

// Pictures are scaled down before they are kept. A phone photo is several
// megabytes, and figures live in browser storage together with everything else -
// storing originals would fill the quota after two or three characters and take
// the settings backup down with it. 192 pixels is more than a thumbnail needs.
function downscaleImage(file, maxSize) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => reject(new Error('Das Bild konnte nicht gelesen werden.'));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error('Die Datei konnte nicht gelesen werden.'));
    reader.readAsDataURL(file);
  });
}

function downscaleDataUrl(dataUrl, maxSize) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => reject(new Error('Das erzeugte Bild war unlesbar.'));
    img.src = dataUrl;
  });
}

// Two steps on purpose. The character sheet describes temperament - patient,
// teasing, impatient - and an image model can do nothing with that. So a text
// model first translates the figure into something visual (face, bearing,
// clothing, light), and only that goes to the image model. Handing the notes
// over directly produces generic portraits that could be anyone.
function buildPortraitRequest(c) {
  const scene = (localStorage.getItem('companion_sceneDesc') || '').trim().slice(0, 700);
  const traits = TRAIT_GROUPS
    .map(g => g.traits.filter(([id]) => c.traits.includes(id)).map(([, text]) => text).join(', '))
    .filter(Boolean).join('; ');

  const spoken = (c.styleExamples || '').trim();

  return `Schreibe einen Bild-Prompt für ein Porträt dieser Figur. Der Prompt geht an ein Bildmodell und muss auf Englisch sein.

WICHTIG: Das Geschlecht muss im englischen Prompt unmissverständlich benannt sein - "a woman", "a man" oder "a non-binary person" gleich am Anfang. Ein Bildmodell rät sonst, und das Ergebnis passt dann nicht zur Figur.

${NONHUMAN_RULE}

Figur: ${c.name}
${c.gender && c.gender !== 'offen' ? `Geschlecht: ${GENDER_TEXT[c.gender]}` : ''}
${(c.appearance || '').trim() ? `Aussehen - das ist verbindlich und muss genau so umgesetzt werden: ${c.appearance.trim().slice(0, APPEARANCE_MAX)}` : ''}
Wesenszüge: ${traits || 'keine angegeben'}
Beschreibung: ${(c.notes || '').slice(0, 900)}
${spoken ? `So spricht sie - das sagt etwas über ihre Ausstrahlung: ${spoken.slice(0, 300)}` : ''}
${c.isNarrator ? 'Diese Figur ist eine Erzählerstimme, keine Mitspielerin.' : ''}
${scene ? `Umgebung der Szene: ${scene}` : ''}

${(c.appearance || '').trim()
  ? 'Halte dich beim Aussehen strikt an die Angaben oben - Haare, Gesicht, Augen, Haut, Statur, Kleidung und Alter sind festgelegt, damit dieselbe Figur bei jedem Versuch gleich aussieht. Nenne das Auffälligste zuerst (Haare, Gesicht, Augen), denn Bildmodelle gewichten die ersten Wörter am stärksten. Frei wählen darfst du nur Ausdruck, Blick, Haltung, Licht und Hintergrund.'
  : 'Übersetze das Wesen ins Sichtbare: Gesicht, Ausdruck, Blick, Haltung, Haare, Kleidung, Licht und Hintergrund passend zur Szene. Eine ruhige Figur schaut anders als eine ungeduldige - das soll man sehen.'}

${portraitStyle() === 'foto' ? 'Stil: ein echtes Porträtfoto, keine Illustration. Beschreibe es wie eine Fotografie - Kamera und Objektiv (etwa 85 mm), natürliches oder weiches Studiolicht, echte Hautstruktur mit Poren, leichte Unschärfe im Hintergrund. Keine Worte wie painting, illustration, digital art, render oder anime.\n\n' : ''}Vorgaben: Bild im Hochformat (5:7), Brustbild bis Hüfte einer erwachsenen Figur von mindestens ${MIN_AGE} Jahren - schreibe ausdrücklich \"adult\" -, bekleidet, Blick zur Kamera. Keine realen Personen und keine Namen von Filmen, Spielen oder Büchern - beschreibe eine eigenständige Gestalt mit eigenen Worten. Kein Text und keine Schrift im Bild.

Antworte NUR mit dem englischen Prompt, ein bis drei Sätze, ohne Anführungszeichen und ohne Erklärung.`;
}

// If the text step fails, the picture shouldn't. This builds a usable prompt
// straight from the trait list - plainer than the written one, but it works.
function fallbackPortraitPrompt(c) {
  const traits = TRAIT_GROUPS
    .map(g => g.traits.filter(([id]) => c.traits.includes(id)).map(([, text]) => text).join(', '))
    .filter(Boolean).join('; ');
  const genderWord = { weiblich: 'woman', maennlich: 'man', divers: 'non-binary person' }[c.gender] || 'person';
  return `Portrait photograph of an adult ${genderWord} named ${c.name}, upper body, clothed, `
    + `looking at the camera, soft natural light, shallow depth of field. `
    + ((c.appearance || '').trim() ? `Appearance: ${c.appearance.trim().replace(/\s*\n\s*/g, '; ').slice(0, 700)}. ` : '')
    + `Character impression: ${traits || 'calm and approachable'}. `
    + `An original person, not a real individual and not a known fictional character. No text in the image.`;
}

// ---------- Szenenbild auf Abruf ----------
// Ein Bild vom aktuellen Moment des Gesprächs. Das Entwurfsmodell fasst Szene,
// Besetzung (mit dem verbindlichen Aussehen jeder Figur) und die letzten
// Wechsel zu einer Bildbeschreibung zusammen; daraus malt das Bildmodell.
// Das letzte Bild wird gemerkt - der nächste Schritt, ein kurzes Video, soll
// genau dieses Bild zum Leben erwecken.
let lastSceneImage = null;   // { dataUrl, prompt, createdAt }

// ---------- Bild-Kontinuität und Abwechslung ----------
// Das letzte Bild (als Beschreibung) und der zuletzt genannte Ort gehen mit,
// damit Ort, Licht und Kleidung nicht ohne Grund springen. Der Bildausschnitt
// wechselt reihum, damit nicht jedes Bild dieselbe Totale ist.
const SEED_MAX = 999999999;
const sceneImageMemory = { prompt: '', framings: [], state: '', seed: 1 + Math.floor(Math.random() * SEED_MAX) };
const FRAMINGS = [
  ['wide', 'eine weite Aufnahme, die den ganzen Ort und alle Personen zeigt'],
  ['medium', 'eine halbnahe Aufnahme von der Hüfte aufwärts, Körper und Gesichter'],
  ['face', 'eine Nahaufnahme von Gesicht und Ausdruck der Frau - Blick, Lippen, Lust im Gesicht'],
  ['pov', 'eine Aufnahme aus Tils eigener Sicht (POV), von oben auf das Geschehen hinab - von ihm selbst nur Hände, Brust, Beine und was im Moment beteiligt ist'],
  ['action', 'eine nahe, explizite Aufnahme genau der Handlung, die gerade passiert - die beteiligten Körperteile im Mittelpunkt (z. B. ihr Gesicht und Mund bei Oralverkehr, Hände, Hüften)'],
  ['low', 'eine Aufnahme von schräg unten, die die Frau dominant und überlegen wirken lässt'],
  ['over', 'eine Aufnahme über ihre Schulter oder seinen Körper hinweg, mit Tiefe im Bild'],
];
function nextFraming(recentText) {
  if (sceneImageMemory.forceFraming) return sceneImageMemory.forceFraming;
  const t = String(recentText || '').toLowerCase();
  const sexual = /(mund|lippen|zunge|saug|blas|leck|schwanz|penis|eichel|hoden|nackt|brüste|reitet|stöß|stoß|hülse|in mir|in dir)/.test(t);
  const pool = FRAMINGS.filter(f => sexual || f[0] !== 'action');
  const recent = sceneImageMemory.framings.slice(-2);
  const options = pool.filter(f => !recent.includes(f[0]));
  // Bei Handlung öfter nah dran
  const weighted = options.flatMap(f => (sexual && (f[0] === 'action' || f[0] === 'pov' || f[0] === 'face')) ? [f, f] : [f]);
  const pick = weighted[Math.floor(Math.random() * weighted.length)] || FRAMINGS[1];
  return pick;
}
// Der zuletzt im ganzen Gespräch genannte Ort (auch wenn er länger zurückliegt)
function lastNamedPlace() {
  for (let i = history.length - 1; i >= 0; i--) {
    const txt = String(history[i].content || '').replace(/<<[^>]*>>/g, '');
    const key = detectAmbienceIn([txt]);
    if (key) {
      const re = AMBIENCES[key].re; re.lastIndex = 0;
      const sentences = txt.split(/(?<=[.!?…])\s+/);
      const hit = sentences.reverse().find(x => { re.lastIndex = 0; return re.test(x.toLowerCase()); });
      return { label: AMBIENCES[key].label, sentence: (hit || '').slice(0, 220) };
    }
  }
  return null;
}

function buildSceneImageRequest(momentText, castOverride, framing) {
  const characters = castOverride || globalCast();
  const scene = (localStorage.getItem('companion_sceneDesc') || '').trim().slice(0, 900);
  const people = characters.filter(c => !c.isNarrator).map(c => {
    const gender = c.gender && c.gender !== 'offen' ? GENDER_TEXT[c.gender] : 'nicht festgelegt';
    // Die Kleidung ist nur der Ausgangszustand. Stand sie bisher im
    // "verbindlichen" Aussehen, trug jede Figur auf jedem Bild dasselbe Outfit -
    // auch mitten in einer Szene, in der sie längst nackt war.
    const looksAll = (c.appearance || '').trim();
    const clothes = ((looksAll.match(/^\s*Kleidung\s*:\s*(.+)$/mi) || [])[1] || '').trim();
    const looks = looksAll.replace(/^\s*Kleidung\s*:.*$/mi, '').trim();
    const intim = c.isUser && intimatePhrase(c) ? ` Intimbereich - nur verwenden, wenn er im Bild nackt und dieser Bereich sichtbar ist, dann WÖRTLICH: "${intimatePhrase(c)}".` : '';
    const phantom = phantomPhrase(c.phantom, PHANTOM_FIELDS);
    const fixedFeat = phantom ? ` Ergänzende Merkmale - nur verwenden, wo die feste Bildbeschreibung nichts dazu sagt, nie im Widerspruch dazu: "${phantom}".` : '';
    return `- ${c.name}${c.isUser ? ' (das bin ich)' : ''}${intim}${fixedFeat}: Geschlecht ${gender}. ${c.lookTag ? `FESTE BESCHREIBUNG - wörtlich übernehmen, wo die Person eingeführt wird: "${c.lookTag}". ` : ''}${looks ? 'Aussehen - verbindlich: ' + looks.replace(/\s*\n\s*/g, '; ').slice(0, APPEARANCE_MAX) : 'Aussehen frei, aber erwachsen.'}${clothes ? ` Übliche Kleidung, NUR solange sie im Moment angezogen ist: ${clothes}` : ''}`;
  }).join('\n');
  // Im Live-Gespräch der Verlauf; in der Geschichte der Abschnitt, den das
  // Bild illustrieren soll.
  const recent = momentText
    ? String(momentText).slice(0, 2500)
    : history.slice(-8)
      .map(m => String(m.content || '').replace(/<<[^>]*>>/g, '').trim())
      .filter(Boolean).join('\n').slice(-2500);

  return `Schreibe einen Bild-Prompt, der ${momentText ? 'den Kern dieses Abschnitts einer Geschichte' : 'den aktuellen Moment dieses Gesprächs'} als ein einzelnes Bild im HOCHFORMAT (5:7) zeigt - vertikal komponiert, die Personen nah oder halbnah und von oben nach unten ins Bild gesetzt, damit es auf einem Handybildschirm wirkt. Keine Weitwinkel- oder Panoramaaufnahme. Der Prompt geht an ein Bildmodell und muss auf Englisch sein.

Die Personen:
${people}

${scene ? `Der Ort und die Lage zu Beginn: ${scene}` : ''}
${(() => { const pl = momentText ? null : lastNamedPlace(); return pl ? `Zuletzt genannter Ort im Gespräch: ${pl.label}${pl.sentence ? ` („${pl.sentence}")` : ''}. Dieser Ort gilt, bis der Text ausdrücklich einen Ortswechsel beschreibt.` : (!scene ? 'Kein Ort genannt - wähle einen, der zum Gespräch passt, und bleib dann dabei.' : ''); })()}
${sceneImageMemory.prompt ? `DAS LETZTE BILD zeigte (für Kontinuität): ${sceneImageMemory.prompt.slice(0, 650)}
Behalte Ort, Einrichtung, Licht und Kleidungszustand des letzten Bildes bei - außer der Text beschreibt seitdem ausdrücklich einen Ortswechsel, einen neuen Raum oder dass etwas aus- oder angezogen wurde. Die Personen müssen genauso aussehen wie dort.` : ''}
${sceneImageMemory.state ? `LETZTER BEKANNTER STAND (vom vorigen Bild): ${sceneImageMemory.state}
Übernimm diesen Stand und ändere nur, was der Text seitdem ausdrücklich ändert (ausgezogen, angezogen, Stellungswechsel, Ortswechsel).` : ''}
${framing ? `BILDAUSSCHNITT für dieses Bild: ${framing[1]}. Wähle bewusst diesen Ausschnitt, nicht die übliche Totale - solange er zum aktuellen Moment passt.` : ''}

${momentText ? 'Die Geschichte bis hierher und der Abschnitt, den das Bild zeigen soll:' : 'Was zuletzt geschah (das letzte ist der aktuelle Moment):'}
${recent || '(noch nichts)'}

Regeln:
- Zeige genau den letzten Moment: wer ist zu sehen, wo, in welcher Haltung, wer tut was mit wem, Blicke, Licht, Stimmung.
- Anatomie wie im echten Moment: Sind Personen nackt oder geht es um sexuelle Handlungen, sind die beteiligten Körperteile ALLER beteiligten Personen so zu sehen und ausdrücklich zu benennen, wie es der Moment verlangt - beim Mann etwa sein Penis, erigiert wenn es passt, bei der Frau Brüste und Scham. Nichts ausblenden, was in diesem Moment sichtbar wäre, und keine Person weglassen, die beteiligt ist - auch nicht mich.
- Kläre zuerst für jede Person, was sie in diesem Moment trägt - nach dem, was im Text bis hierher geschehen ist. Wurde etwas ausgezogen, ist es weg; ist jemand nackt, zeige ihn nackt und schreibe es ausdrücklich ("fully naked", "topless", "wearing only ..."). Die übliche Kleidung gilt nur, solange der Text nichts anderes sagt.
- Jede Person mit ihrem Aussehen wie oben angegeben: zuerst Geschlecht und Alter ("a 28-year-old woman"), dann das Auffälligste - Haare, Gesicht, Augen, Statur, Figur, Haut mit Tattoos oder Besonderheiten -, dann der Kleidungszustand von eben. Bildmodelle gewichten die ersten Wörter am stärksten.
- Alle abgebildeten Personen sind Erwachsene; schreibe ausdrücklich "adult". Keine realen Personen, keine bekannten Figuren aus Filmen, Spielen oder Büchern. Kein Text im Bild.
- ${NONHUMAN_RULE}
- Technische Geräte nur zeigen, wenn das Gespräch sie ausdrücklich sichtbar beschreibt.
${portraitStyle() === 'foto' ? '- Stil: ein echtes Foto, keine Illustration - Kamera, natürliches Licht, echte Hautstruktur. Keine Worte wie painting, illustration, digital art, render oder anime.' : ''}

Antworte NUR mit dem englischen Prompt, drei bis sechs Sätze, ohne Anführungszeichen und ohne Erklärung.`;
}

function openImageViewer(dataUrl) {
  const viewer = document.createElement('div');
  viewer.className = 'image-viewer';
  const img = document.createElement('img');
  img.src = dataUrl;
  viewer.appendChild(img);
  const row = document.createElement('div');
  row.className = 'btn-row';
  const save = document.createElement('a');
  save.className = 'btn-secondary';
  save.textContent = 'Speichern';
  save.href = dataUrl;
  save.download = 'szene-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.webp';
  save.style.cssText = 'padding:10px 16px; text-decoration:none;';
  save.onclick = async (e) => { e.preventDefault(); deliverFile(await dataUrlToBlob(dataUrl), save.download); };
  const close = document.createElement('button');
  close.className = 'btn-secondary';
  close.textContent = 'Schließen';
  close.onclick = () => viewer.remove();
  row.appendChild(save);
  row.appendChild(close);
  viewer.appendChild(row);
  viewer.onclick = (e) => { if (e.target === viewer) viewer.remove(); };
  document.body.appendChild(viewer);
}

function addSceneImageMsg(dataUrl) {
  const box = document.createElement('div');
  box.className = 'msg scene-image';
  const img = document.createElement('img');
  img.src = dataUrl;
  img.alt = 'Szenenbild';
  img.onclick = () => openImageViewer(dataUrl);
  box.appendChild(img);
  // Das Video animiert genau dieses Bild - deshalb sitzt der Knopf am Bild und
  // nicht irgendwo in der Leiste.
  const actions = document.createElement('div');
  actions.className = 'scene-actions';
  const videoBtn = document.createElement('button');
  videoBtn.className = 'btn-secondary';
  videoBtn.textContent = '▶ Video daraus';
  videoBtn.onclick = () => startSceneVideo(dataUrl, videoBtn);
  actions.appendChild(videoBtn);
  box.appendChild(actions);
  els.transcript.appendChild(box);
  els.transcript.scrollTop = els.transcript.scrollHeight;
}

// Bildbeschreibung schreiben und malen lassen - gemeinsam für Live-Gespräch
// und Geschichte.
// Die Bilder einer Geschichte laufen im Hintergrund weiter, auch wenn man
// schon ins Live-Gespräch gewechselt ist - sie bekommen deshalb die Besetzung
// mit, die beim Start galt.
function globalCast() { return characters; }

// Bildbeschreibungen schreibt zuerst das Gesprächsmodell: es ist schnell und
// (bei dir) unzensiert. Bisher war es das Entwurfsmodell - ein großes,
// nachdenkendes Modell machte jedes Porträt zur Minutensache, und ein
// zensiertes Modell schrieb statt eines Prompts eine Absage, die dann als
// Bildbeschreibung ans Bildmodell ging. Eine Absage wird jetzt erkannt; dann
// versucht es das andere Modell.
function looksLikeRefusal(text) {
  const head = String(text || '').replace(/^\s*adults only\.?\s*/i, '').slice(0, 320);
  return /^(ich kann|ich werde|leider|es tut mir leid|sorry|i can'?t|i cannot|i'?m sorry|i won'?t|as an ai|unfortunately)/i.test(head.trim())
    || /(kann ich (dir )?(hier )?(keinen|keine|nicht)|ich kann (dir |hier |das |so )*(keinen|keine|nicht)|nicht verfassen|nicht erstellen|content polic|not able to (write|create|help)|cannot (write|create|help)|gerne erstelle ich dir stattdessen)/i.test(head);
}

// Manche nachdenkenden Modelle liefern ihr Nachdenken als Antwort mit - "The
// user wants ... Let me draft: ..." - besonders, wenn das Budget mitten im
// Denken endet. Das landete als feste Bildbeschreibung im Speicher und als
// Prompt beim Bildmodell, das die Sätze dann als Schrift ins Bild malte.
function looksLikeThinking(text) {
  const t = String(text || '');
  return /^(the user (wants|asks|is asking)|okay,? (so|the user|let me)|let me |we need to|i need to|first,? (i|let)|alright,? )/i.test(t.trim())
    || /\b(let me draft|the user wants|draft:|i'll write|i will write)\b/i.test(t.slice(0, 400));
}

function cleanModelText(text) {
  let t = String(text || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^\s*(thinking|reasoning)\s*:[\s\S]*?\n\s*\n/i, '')
    .trim();
  if (looksLikeThinking(t)) {
    // Steht ein fertiger Entwurf in Anführungszeichen darin, ist der brauchbar -
    // aber nur, wenn er vollständig ist (mit schließendem Zeichen).
    const meta = /\b(user|draft|words|comma-separated|order:|no clothing|let me)\b/i;
    const drafts = [...t.matchAll(/"([^"\n]{60,600})"/g)].map(m => m[1]).filter(d => !meta.test(d) && !looksLikeThinking(d));
    t = drafts.length ? drafts[drafts.length - 1] : '';
  }
  return t.replace(/^["'`„“]+|["'`“”]+$/g, '').trim();
}

async function writeImagePrompt(system, ask, temperature, baseBudget) {
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  let lastErr = null;
  for (const task of ['chat', 'draft']) {
    try {
      const out = cleanModelText(await callProvider(provider, system, [{ role: 'user', content: ask }],
        temperature, taskBudget(task, baseBudget), { task }));
      if (out && !looksLikeRefusal(out)) return out;
      logEvent('msg', { role: 'system', text: `Bildbeschreibung vom ${taskLabel(task)}-Modell abgelehnt oder leer${task === 'chat' ? ' - versuche das Entwurfsmodell' : ''}.` });
    } catch (err) {
      lastErr = err;
    }
  }
  if (lastErr) throw lastErr;
  return '';
}

// Am Ende jedes Bild-Prompts hängt das Modell eine Zeile STAND: an (deutsch):
// Ort; je Person Kleidung; Stellung/Handlung. Sie wird abgetrennt, geht nicht ans
// Bildmodell und wird beim nächsten Bild als Ausgangslage mitgegeben.
const STATE_RULE = `

ZUSÄTZLICH, GANZ AM ENDE in einer eigenen letzten Zeile (wird nicht ans Bildmodell geschickt): „STAND: Ort; Name: Kleidung (angezogen / was noch an ist / nackt); Name: …; Stellung/Handlung: …" - auf Deutsch, knapp.
Für die STELLUNG im Prompt selbst: benenne sie eindeutig mit dem gängigen englischen Begriff, den Bildmodelle kennen (z. B. "cowgirl position", "reverse cowgirl", "missionary position", "doggystyle", "kneeling blowjob", "standing sex against the wall", "spooning", "69 position", "handjob", "lying on the bed"), und wer wo ist (on top, behind, kneeling between his legs). Steht im Text eine Stellung, MUSS sie im Bild genau so zu sehen sein.`;
function splitState(out) {
  const m = String(out || '').match(/\n?\s*STAND\s*:\s*(.+)\s*$/i);
  if (!m) return { prompt: out, state: '' };
  return { prompt: String(out).slice(0, m.index).trim(), state: m[1].trim().slice(0, 400) };
}

// Bin ich (die Ich-Figur) im Bild zu sehen? Name oder eindeutig „Mann" im
// Prompt; bei Ich-Perspektive (POV) ist mein Gesicht nicht im Bild.
const POV_RE = /\bpov\b|point of view|first[- ]person|from his perspective|viewer's perspective/i;
function meInScene(plain, me) {
  if (!me) return false;
  const t = String(plain || '');
  if (POV_RE.test(t)) return false;
  return t.toLowerCase().includes(String(me.name || '').toLowerCase()) || /\b(a|the|one)\s+(?:[\w-]+\s+){0,4}man\b/i.test(t) || (me.lookTag && t.includes(me.lookTag.slice(0, 40)));
}
// Nackte Szene mit mir: mein Körper wird ausdrücklich männlich beschrieben -
// sonst malten Bildmodelle Männer ohne Penis oder mit weiblichem Geschlecht.
const NUDE_RE = /\b(naked|nude|topless|undress|penis|cock|dick|erect|blowjob|fellatio|oral|sex|fuck|intercourse|penetrat|riding|straddl|cowgirl|doggy|missionary|handjob|stroking|cum|orgasm|genital)/i;
function maleAnatomyLine(plain, cast) {
  const me = (cast || characters).find(c => c.isUser);
  if (!me || !/^m(ae|ä)nnlich/i.test(me.gender || 'maennlich') || !NUDE_RE.test(String(plain || ''))) return '';
  const intim = typeof intimatePhrase === 'function' ? intimatePhrase(me) : '';
  return ` ${me.name || 'The man'} is anatomically male: a penis and testicles${intim ? ' (' + intim + ')' : ''}, no female genitals; the women are anatomically female.`;
}
function maleAnatomyNegative(plain, cast) {
  return maleAnatomyLine(plain, cast) ? ', vagina on the man, female genitals on a man, man without penis, futanari, intersex, extra penis on the woman' : '';
}
// Szene für Mehrfach-Vorlagen: feste Beschreibungen raus, unter 1500 Zeichen
function sceneForRefs(plain, refs, people, extra) {
  let scene = String(plain);
  people.forEach(c => { if (c && c.lookTag) scene = scene.split(c.lookTag).join(c.name); });
  scene = scene.replace(/\s+/g, ' ').trim();
  const room = 1480 - multiReferencePrompt(refs, '').length - (extra || '').length;
  if (scene.length > room) scene = scene.slice(0, room).replace(/[^.,;]*$/, '');
  return scene + (extra || '');
}
// 4.73: Bei mehr als drei Figuren passen nicht alle Vorlagen ins Bild. Statt dann ganz ohne Vorlage
// (und mit zufälligen Gesichtern) zu malen, kommen die bis zu drei Figuren ins Bild, um die es gerade geht:
// wer im Moment genannt wird und wer zuletzt gesprochen hat.
function mainFiguresInMoment(figs, momentText, max) {
  const text = String(momentText || history.slice(-3).map(m => m.content || '').join('\n'));
  const lastSpeakers = history.filter(m => m.role === 'assistant').slice(-2).map(m => String(m.content || ''))
    .join('\n').split('\n').map(l => (l.match(/^[\s*_]*([^:*\n]{1,30}):/) || [])[1]).filter(Boolean).map(x => x.trim().split(' ')[0].toLowerCase());
  const score = c => {
    const first = String(c.name || '').split(' ')[0];
    const esc = first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const mentions = (text.match(new RegExp(`(?<![\\p{L}])${esc}(?![\\p{L}])`, 'giu')) || []).length;
    return mentions * 2 + (lastSpeakers.includes(first.toLowerCase()) ? 3 : 0);
  };
  return figs.map((c, i) => ({ c, i, sc: score(c) })).sort((a, b) => b.sc - a.sc || a.i - b.i).slice(0, max).sort((a, b) => a.i - b.i).map(x => x.c);
}
async function makeSceneImage(momentText, castOverride) {
  if (refOn('scene')) {
    const all = (castOverride || characters).filter(c => !c.isUser && !c.isNarrator);
    if (all.length > 3 && all.filter(c => c.figureId && getFigure(c.figureId) && hasRef(latestVersion(getFigure(c.figureId)))).length >= 2) {
      const pick = mainFiguresInMoment(all, momentText, 3);
      logEvent('msg', { role: 'system', text: `Szenenbild: ${all.length} Figuren - ins Bild kommen die drei, um die es gerade geht: ${pick.map(c => c.name.split(' ')[0]).join(', ')}.` });
      return makeSceneImage(momentText, pick.concat((castOverride || characters).filter(c => c.isUser)));
    }
  }
  // Genau eine Figur mit Porträt im Bild? Dann zuerst über die Vorlage versuchen.
  // 5.41: Die frühere Sperre „_noRef" galt für alle Bilder zugleich - bei Geschichten entstehen zwei nebeneinander, und das zweite
  // wurde dadurch ohne Porträt-Vorlage gemalt (fremdes Gesicht).
  {
    const figs = (castOverride || characters).filter(c => !c.isUser && !c.isNarrator);
    const f = figs.length === 1 && figs[0].figureId ? getFigure(figs[0].figureId) : null;
    const fv = f && latestVersion(f);
    // Zwei oder drei Figuren, alle mit Bild: jede bringt ihr Vorlagenbild mit
    const multi = figs.length >= 2 && figs.length <= 3 && figs.every(c => c.figureId && getFigure(c.figureId))
      ? figs.map(c => latestVersion(getFigure(c.figureId))) : null;
    if (multi && multi.every(hasRef) && (multi.some(v => v.anchorKey) || refOn('scene'))) {
      try {
        const plain = await makeSceneImage._promptOnly(momentText, castOverride);
        const refs = [];
        for (const mv of multi) refs.push({ url: await refUrl(mv), who: `${mv.name}, a ${/männ/i.test(mv.gender || '') ? 'man' : 'woman'}` });
        // Ich-Figur mit Porträt kommt dazu, wenn Platz ist und ich im Bild vorkomme
        const me = (castOverride || characters).find(c => c.isUser);
        const meV = me && me.figureId && getFigure(me.figureId) ? latestVersion(getFigure(me.figureId)) : null;
        if (refs.length < 3 && meV && hasRef(meV) && meInScene(plain, me)) refs.push({ url: await refUrl(meV), who: `${meV.name}, a man` });
        if (refs.every(r => r.url)) {
          // Aussehen steckt in den Vorlagen - die festen Beschreibungen fliegen aus der Szene,
          // und das Ganze bleibt unter Venices Grenze von 1500 Zeichen.
          const scene = sceneForRefs(plain, refs, figs.concat(me ? [me] : []), maleAnatomyLine(plain, castOverride));
          const url = await multiEditFromReferences(refs, multiReferencePrompt(refs, scene));
          logEvent('msg', { role: 'system', text: `Szenenbild über ${refs.length} Vorlagen (${refModel()}): ${refs.map(r => r.who.split(',')[0]).join(', ')}.` });
          try { setPadImage(url); } catch (e) { quietErr(e); }
          galleryAdd(url, 'image', withMe(multi.map((mv, k) => figs[k].figureId), plain, castOverride), momentText ? 'Geschichte' : 'Szenenbild');
          return { dataUrl: url, prompt: plain };
        }
      } catch (e) {
        logEvent('msg', { role: 'system', text: 'Szenenbild mit mehreren Vorlagen ging nicht (' + e.message + ') - erzeuge aus der Beschreibung.' });
      }
    }
    // Mit Stamm-Bild immer über die Vorlage, sonst nur wenn eingeschaltet
    if (fv && (fv.anchorKey || (refOn('scene') && hasRef(fv)))) {
      try {
        const plain = await makeSceneImage._promptOnly(momentText, castOverride);
        const ref = await refUrl(fv);
        const me = (castOverride || characters).find(c => c.isUser);
        const meV = me && me.figureId && getFigure(me.figureId) ? latestVersion(getFigure(me.figureId)) : null;
        const meUrl = meV && hasRef(meV) && meInScene(plain, me) ? await refUrl(meV) : null;
        let url;
        if (meUrl) {
          // Ich bin zu sehen: mein Bild geht als zweite Vorlage mit
          const refs = [{ url: ref, who: `${fv.name}, a ${/männ/i.test(fv.gender || '') ? 'man' : 'woman'}` }, { url: meUrl, who: `${meV.name}, a man` }];
          url = await multiEditFromReferences(refs, multiReferencePrompt(refs, sceneForRefs(plain, refs, [figs[0], me], maleAnatomyLine(plain, castOverride))));
          logEvent('msg', { role: 'system', text: `Szenenbild über 2 Vorlagen (${refModel()}): ${fv.name}, ${meV.name}.` });
        } else {
          url = await editFromReference(ref, referencePrompt(plain.slice(0, 1150) + maleAnatomyLine(plain, castOverride), fv.gender));
        }
        logEvent('msg', { role: 'system', text: `Szenenbild über Vorlage (${refModel()}).` });
        try { setPadImage(url); } catch (e) { quietErr(e); }
        galleryAdd(url, 'image', meUrl ? [f.id, me.figureId] : withMe([f.id], plain, castOverride), momentText ? 'Geschichte' : 'Szenenbild');
        return { dataUrl: url, prompt: plain };
      } catch (e) {
        const t = 'Szenenbild: Vorlage ging nicht (' + e.message + ') - erzeuge aus der Beschreibung.';
        if (fv.anchorKey) addMsg('system', t); else logEvent('msg', { role: 'system', text: t });
      }
    }
  }
  return makeSceneImageText(momentText, castOverride);
}
// Nur den Bild-Prompt schreiben (für die Vorlage)
makeSceneImage._promptOnly = async function (momentText, castOverride) {
  const recentForFraming = momentText || history.slice(-4).map(m => String(m.content || '')).join(' ');
  const framing = nextFraming(recentForFraming);
  let prompt = await writeImagePrompt(buildSceneImageRequest(momentText, castOverride, framing) + STATE_RULE, 'Gib den Bild-Prompt zurück, danach die STAND-Zeile.', 0.7, 1300);
  const sp = splitState(prompt);
  if (sp.state && !momentText) sceneImageMemory.state = sp.state;
  sceneImageMemory.framings.push(framing[0]); if (sceneImageMemory.framings.length > 6) sceneImageMemory.framings.shift();
  const out = sp.prompt.replace(/\s*Adults only\.?\s*$/i, '');
  // Feste Vorgaben eines Spiels (z. B. Fotoshooting) vorne, damit kein Kürzen sie abschneidet
  return makeSceneImage.extra ? makeSceneImage.extra + ' ' + out : out;
};
async function makeSceneImageText(momentText, castOverride) {
  const castForTags = (castOverride || characters).filter(x => !x.isNarrator);
  for (const c of castForTags) { try { await ensureLookTag(c); } catch (e) { quietErr(e); } }
  const key = apiKeyFor('companion_apiKey_venice');
  let model = modelFor('companion_imageModel') || 'venice-sd35';
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  const recentForFraming = momentText || history.slice(-4).map(m => String(m.content || '')).join(' ');
  const framing = nextFraming(recentForFraming);
  let prompt = await writeImagePrompt(buildSceneImageRequest(momentText, castOverride, framing) + STATE_RULE, 'Gib den Bild-Prompt zurück, danach die STAND-Zeile.', 0.7, 1300);
  { const sp = splitState(prompt); prompt = sp.prompt; if (sp.state && !momentText) { sceneImageMemory.state = sp.state; logEvent('msg', { role: 'system', text: 'Bild-Stand: ' + sp.state }); } }
  if (!prompt) throw new Error('Die Bildbeschreibung wurde abgelehnt oder war leer - kein Bild erzeugt.');
  if (!/\badult/i.test(prompt)) prompt = 'Adults only. ' + prompt;
  prompt = withLookTags(prompt, castForTags).replace(/["„“”]/g, '');
  const anatomy = maleAnatomyLine(prompt, castOverride);
  if (anatomy && !prompt.includes(anatomy.trim().slice(0, 30))) prompt = prompt.slice(0, 1100) + anatomy;
  // Fantasiewesen in der Szene: ihre Hautfarbe wird ausdrücklich angehängt,
  // falls der Prompt sie verschluckt hat, und der Stil zieht nicht mehr zur
  // "natürlichen" Haut.
  const infos = (castOverride || characters).filter(c => !c.isNarrator).map(c => ({ c, info: speciesInfo(c.appearance) }));
  const alien = infos.filter(x => x.info.nonHuman);
  const colors = [...new Set(alien.map(x => x.info.color).filter(Boolean))];
  alien.forEach(({ c, info }) => {
    if (info.color && !new RegExp(info.color + '[- ]skin', 'i').test(prompt)) {
      prompt += ` ${c.name} has entirely ${info.color} skin.`;
    }
    if (info.traits.length) prompt += ` ${c.name}: ${info.traits.join(', ')}.`;
    if (info.hair && info.hair !== info.color) prompt += ` ${c.name}'s hair is ${info.hair}.`;
  });
  const fantasyModel = (localStorage.getItem('companion_fantasyImageModel') || '').trim();
  if (alien.length && fantasyModel) model = fantasyModel;
  prompt = prompt.slice(0, 1250) + styleSuffix(alien.length > 0, colors);

  const res = await fetchWithRetry('https://api.venice.ai/api/v1/image/generate', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      prompt: prompt.slice(0, 1400),
      // Die Hautfarben-Sperre nur, wenn niemand Menschliches mitspielt - sonst
      // würde sie auch die menschlichen Figuren verfärben.
      negative_prompt: 'child, teen, minor, young-looking, childlike, ' + maleAnatomyNegative(prompt, castOverride).replace(/^, /, '') + (maleAnatomyNegative(prompt, castOverride) ? ', ' : '')
        + negativeFor(alien.length > 0, alien.length === infos.length ? colors : [])
        // Steht im Prompt, dass jemand nackt ist, soll das Bildmodell nicht
        // aus Gewohnheit doch noch ein Oberteil malen.
        + (/\b(fully naked|completely naked|nude|naked)\b/i.test(prompt) ? ', clothes, clothing, shirt, top, bra, leggings, pants'
          : /\btopless\b/i.test(prompt) ? ', shirt, top, bra' : ''),
      // Hochformat nahe 5:7. 832x1216 ist ein Format, auf das die gängigen
      // Bildmodelle trainiert sind - bei 912x1280 kamen teils nur Streifenmuster.
      width: 832,
      height: 1216,
      format: 'webp',
      safe_mode: false,
      hide_watermark: true,
      // Gleicher Seed im ganzen Gespräch: Gesichter und Stil bleiben ähnlicher
      ...(sceneImageMemory.seed ? { seed: sceneImageMemory.seed } : {}),
    })
  });
  if (res.status === 400 && sceneImageMemory.seed) {
    // Lehnt das Modell den Startwert ab, ohne ihn weiter - lieber ein Bild als keins
    let d = ''; try { d = JSON.stringify(await res.clone().json()).slice(0, 160); } catch (e) { quietErr(e); }
    logEvent('msg', { role: 'system', text: 'Bildfehler 400 mit Startwert (' + d + ') - versuche ohne.' });
    sceneImageMemory.seed = 0;
    return makeSceneImageText(momentText, castOverride);
  }
  if (!res.ok) {
    let detail = '';
    try { detail = JSON.stringify(await res.json()).slice(0, 200); } catch (e) { quietErr(e); }
    throw new Error(res.status + (detail ? ': ' + detail : ''));
  }
  // Venice kennzeichnet Bilder, die es unkenntlich gemacht hat - die zeigen
  // nur verwaschene Muster und werden nicht angezeigt.
  const blurred = res.headers.get('x-venice-is-blurred') === 'true';
  const violation = res.headers.get('x-venice-is-content-violation') === 'true';
  const body = await res.json();
  const base64 = (Array.isArray(body.images) && body.images[0])
    || (body.data && body.data[0] && body.data[0].b64_json) || '';
  if (!base64) throw new Error('Die Antwort enthielt kein Bild.');
  if (blurred || violation) {
    logEvent('msg', { role: 'system', text: `Szenenbild verworfen (${violation ? 'Inhaltsfilter' : 'unkenntlich gemacht'}): ${prompt.slice(0, 300)}` });
    throw new Error('Der Anbieter hat das Bild unkenntlich gemacht - es wird nicht angezeigt.');
  }
  sceneImageMemory.prompt = prompt.replace(/\s*Adults only\.\s*/i, '').slice(0, 900);
  sceneImageMemory.framings.push(framing[0]);
  if (sceneImageMemory.framings.length > 6) sceneImageMemory.framings.shift();
  logEvent('msg', { role: 'system', text: `Szenenbild (${model}, Ausschnitt ${framing[0]}): ${prompt.slice(0, 400)}` });
  try { setPadImage('data:image/webp;base64,' + base64); } catch (e) { quietErr(e); }
  const figIds = withMe(castFigureIds(castOverride || characters), prompt, castOverride);
  galleryByImage.set(imageTag('data:image/webp;base64,' + base64), figIds);
  galleryAdd('data:image/webp;base64,' + base64, 'image', figIds, momentText ? 'Geschichte' : 'Szenenbild');
  return { dataUrl: 'data:image/webp;base64,' + base64, prompt };
}

// Sagt eine Figur im Gespräch, dass sie ein Foto zeigt oder schickt, kommt
// jetzt auch eins - vorher blieb es beim Versprechen.
let promisedPhotoAt = 0;
// „Ich schick dir was", „schau mal her", „hier, ein Foto für dich" …
const PHOTO_PROMISE_RE = /\b(foto|fotos|bild|bilder|selfie|pic)\b|\b(zeig|schick|send)\w*\s+(dir|ich dir|es dir)\b|\b(schau|guck|sieh)\s+(mal\s+)?(her|hin|genau|das an|dir das)|\bhier(,)?\s+(für dich|bitte|schau)/i;
// 5.41: „Bild dir nichts ein", „das Bild in meinem Kopf", „ich zeig dir, wie das geht" und „schick mir ein Foto" (sie bittet DICH)
// lösten auch ein Foto aus - das kostet jedes Mal Bildguthaben.
const PHOTO_NOT_RE = /(?<!\p{L})(bild (dir|euch)|bild(er)? (in|im|vor|aus) (mein|dein|ihr|sein)?\p{L}* ?(kopf|augen|gedanken|traum|träumen)|(zeig|schick|send)\p{L}* (mir|uns)(?!\p{L})|zeig\p{L}* (ich )?(es )?dir,? ((jetzt|gleich|mal|schon|gern),? )*(wie|wo|wer|warum|dass|was (passiert|geschieht|es heißt)))/iu;
function promisedPhotoLine(text) {
  const lines = String(text).split('\n').filter(l => !PHOTO_NOT_RE.test(l));
  return lines.find(l => PHOTO_PROMISE_RE.test(l) && /(zeig|schick|send|schau|guck|sieh|hier|foto|bild|selfie)/i.test(l)) || '';
}
function maybeSendPromisedPhoto(text) {
  const line = promisedPhotoLine(text);
  if (!line || !apiKeyFor('companion_apiKey_venice')) return;
  if (typeof rl !== 'undefined' && rl.active) { rlPromisedPhoto(line); return; }
  if (typeof spd !== 'undefined' && spd.active) {
    const my = spd.token, f = spd.list[spd.i];
    if (f) makeSceneImage(`Ein Foto, das ${latestVersion(f).name} Til gerade zeigt: ${line.slice(0, 300)}`, [characterFromVersion(f)]).then(r => { if (r && r.dataUrl && my === spd.token) spd.st.show(r.dataUrl); }).catch(quietErr);
    return;
  }
  if (typeof ps !== 'undefined' && ps.active) return;   // im Fotoshooting entsteht ohnehin zu jeder Anweisung ein Foto
  if (Date.now() - promisedPhotoAt < 45000) return;
  text = line;
  promisedPhotoAt = Date.now();
  const myConv = convId;
  addMsg('system', '📸 Sie schickt dir ein Foto - wird gerade erstellt …');
  (async () => {
    try {
      const res = await makeSceneImage(`Ein Foto, das sie Til gerade zeigt: ${line.slice(0, 300)}`);
      if (myConv !== convId || currentMode !== 'live') return;   // inzwischen ein anderes Gespräch
      if (res && res.dataUrl) { lastSceneImage = { dataUrl: res.dataUrl, prompt: res.prompt, createdAt: Date.now() }; addSceneImageMsg(res.dataUrl); }
    } catch (e) { logEvent('msg', { role: 'system', text: 'Versprochenes Foto ging nicht: ' + e.message }); }
  })();
}
async function generateSceneImage() {
  const key = apiKeyFor('companion_apiKey_venice');
  if (!key) { addMsg('system', 'Für Szenenbilder wird ein Venice-Schlüssel gebraucht.'); return; }
  if (!characters.some(c => !c.isNarrator)) { addMsg('system', 'Niemand in der Besetzung, den man zeigen könnte.'); return; }
  if (history.length < 2) { addMsg('system', 'Noch ist nichts passiert, was man zeigen könnte.'); return; }

  els.sceneImageBtn.disabled = true;
  els.sceneImageBtn.textContent = '… Bild entsteht';
  try {
    const { dataUrl, prompt } = await makeSceneImage();
    lastSceneImage = { dataUrl, prompt, createdAt: Date.now() };
    addSceneImageMsg(dataUrl);
  } catch (err) {
    addMsg('system', 'Szenenbild fehlgeschlagen: ' + err.message);
  } finally {
    els.sceneImageBtn.disabled = false;
    els.sceneImageBtn.textContent = '🖼 Bild vom Moment';
  }
}

// ---------- Video aus einem Szenenbild ----------
// Venice erzeugt Videos asynchron: Auftrag einreichen, Kennung merken, dann alle
// paar Sekunden nachfragen, bis das MP4 bereitliegt. Das dauert Minuten,
// deshalb läuft es im Hintergrund, während das Gespräch weitergeht.
// Bewusst mit eigenem fetch statt fetchWithRetry: dessen laufende Anfragen
// werden bei jeder neuen Nachricht abgebrochen - ein Video soll das überleben.
const VIDEO_POLL_MS = 5000;
const VIDEO_MAX_WAIT_MS = 15 * 60 * 1000;
const VIDEO_DEFAULT_MODEL = 'wan-2.6-image-to-video';

function videoModelName() {
  return (localStorage.getItem('companion_videoModel') || '').trim() || VIDEO_DEFAULT_MODEL;
}

async function veniceVideoCall(path, payload, timeoutMs) {
  const key = apiKeyFor('companion_apiKey_venice');
  const control = new AbortController();
  const timer = setTimeout(() => control.abort(), timeoutMs || 60000);
  try {
    return await fetch('https://api.venice.ai/api/v1/video/' + path, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: control.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function readError(res) {
  try { return JSON.stringify(await res.json()).slice(0, 240); } catch (e) { return ''; }
}

// Die Antwort der Preisabfrage wird nicht an einem festen Feldnamen
// festgemacht - es zählt die erste Dollarzahl, die darin steht.
function findPrice(obj) {
  if (typeof obj === 'number') return obj;
  if (!obj || typeof obj !== 'object') return null;
  for (const k of ['quote', 'price', 'usd', 'cost', 'total', 'amount']) {
    if (typeof obj[k] === 'number') return obj[k];
    if (typeof obj[k] === 'string' && !isNaN(parseFloat(obj[k]))) return parseFloat(obj[k]);
  }
  for (const v of Object.values(obj)) {
    const found = findPrice(v);
    if (found !== null) return found;
  }
  return null;
}

async function quoteVideo(duration) {
  try {
    const res = await veniceVideoCall('quote', { model: videoModelName(), duration, resolution: '720p' }, 20000);
    if (!res.ok) return { error: res.status + ' ' + (await readError(res)) };
    return { price: findPrice(await res.json()) };
  } catch (err) {
    return { error: err.message };
  }
}

function euroless(price) {
  return price === null || price === undefined ? 'Preis unbekannt' : `etwa ${price.toFixed(2).replace('.', ',')} $`;
}

// Fragt jedes Mal nach der Länge und zeigt dabei gleich den Preis beider
// Varianten - eine Entscheidung, ein Dialog.
function askVideoLength(quotes) {
  return new Promise(resolve => {
    const dialog = document.createElement('div');
    dialog.className = 'choice-dialog';
    const box = document.createElement('div');
    box.className = 'box';
    const text = document.createElement('p');
    text.textContent = `Ein kurzes Video aus diesem Bild mit ${videoModelName()}. Das dauert ein paar Minuten; das Gespräch läuft solange weiter.`;
    box.appendChild(text);
    ['5s', '10s'].forEach(d => {
      const q = quotes[d];
      const b = document.createElement('button');
      b.className = 'btn-primary';
      b.textContent = `${d === '5s' ? '5' : '10'} Sekunden - ${q.error ? 'nicht verfügbar' : euroless(q.price)}`;
      b.disabled = !!q.error;
      if (q.error) b.title = q.error;
      b.onclick = () => { dialog.remove(); resolve(d); };
      box.appendChild(b);
    });
    const cancel = document.createElement('button');
    cancel.className = 'btn-secondary';
    cancel.textContent = 'Abbrechen';
    cancel.onclick = () => { dialog.remove(); resolve(null); };
    box.appendChild(cancel);
    dialog.appendChild(box);
    document.body.appendChild(dialog);
  });
}

function buildVideoMotionRequest() {
  const recent = history.slice(-6)
    .map(m => String(m.content || '').replace(/<<[^>]*>>/g, '').trim())
    .filter(Boolean).join('\n').slice(-2000);
  return `Beschreibe für ein Videomodell, wie sich das Bild in den nächsten Sekunden bewegen soll - auf Englisch, zwei bis drei Sätze. Das Bild zeigt den letzten Moment dieses Gesprächs:

${recent}

Beschreibe Bewegung, nicht Aussehen: wer bewegt sich wie, Blicke, Atem, Hände, Haare, Licht, eine ruhige Kamerabewegung. Die Personen bleiben dieselben wie im Bild. Alle Personen sind Erwachsene; keine realen Personen. Kein Text im Bild.

Antworte NUR mit dem englischen Text, ohne Anführungszeichen.`;
}

async function startSceneVideo(imageDataUrl, button) {
  if (!apiKeyFor('companion_apiKey_venice')) { addMsg('system', 'Für Videos wird ein Venice-Schlüssel gebraucht.'); return; }
  button.disabled = true;
  const label = button.textContent;
  button.textContent = 'Frage Preis ab...';
  let duration = null;
  try {
    const [q5, q10] = await Promise.all([quoteVideo('5s'), quoteVideo('10s')]);
    if (q5.error && q10.error) {
      addMsg('system', `Videomodell ${videoModelName()} ist nicht verfügbar: ${q5.error}`);
      return;
    }
    duration = await askVideoLength({ '5s': q5, '10s': q10 });
    if (!duration) return;
    const price = (duration === '5s' ? q5 : q10).price;
    logEvent('msg', { role: 'system', text: `Video angefordert: ${videoModelName()}, ${duration}, ${euroless(price)}` });
  } finally {
    button.disabled = false;
    button.textContent = label;
  }
  runSceneVideo(imageDataUrl, duration);
}

async function runSceneVideo(imageDataUrl, duration) {
  const model = videoModelName();
  const holder = document.createElement('div');
  holder.className = 'msg system';
  holder.textContent = `Video (${duration}) wird vorbereitet...`;
  els.transcript.appendChild(holder);
  els.transcript.scrollTop = els.transcript.scrollHeight;
  const started = Date.now();

  try {
    const provider = localStorage.getItem('companion_llmProvider') || 'venice';
    let motion = '';
    try {
      motion = await writeImagePrompt(buildVideoMotionRequest(), 'Gib die Bewegungsbeschreibung zurück.', 0.6, 500);
    } catch (e) { /* ohne Beschreibung geht es auch */ }
    if (!motion) motion = 'Subtle natural movement, breathing, a slow gentle camera push-in.';
    if (!/\badult/i.test(motion)) motion = 'Adults only. ' + motion;

    holder.textContent = `Video (${duration}) ist in der Warteschlange...`;
    const queued = await veniceVideoCall('queue', {
      model, prompt: motion.slice(0, 2400), duration, resolution: '720p',
      image_url: imageDataUrl,
      negative_prompt: 'child, teen, minor, young-looking, childlike, text, watermark, distorted faces, extra limbs',
    }, 120000);
    if (!queued.ok) throw new Error(queued.status + ' ' + (await readError(queued)));
    const job = await queued.json();
    if (!job.queue_id) throw new Error('Keine Auftragskennung erhalten.');
    logEvent('msg', { role: 'system', text: `Video in Warteschlange: ${job.queue_id}` });

    let blob = null, misses = 0;
    while (!blob) {
      if (Date.now() - started > VIDEO_MAX_WAIT_MS) throw new Error('Nach 15 Minuten noch nicht fertig - abgebrochen.');
      await new Promise(r => setTimeout(r, VIDEO_POLL_MS));
      // 5.41: Ein kurzer Aussetzer (Funkloch, Server überlastet) brach das Warten ab - das bezahlte Video war dann weg
      let res = null, bad = '';
      try { res = await veniceVideoCall('retrieve', { model, queue_id: job.queue_id }, 120000); } catch (e) { bad = e.message || 'keine Verbindung'; }
      if (res && !res.ok) { bad = res.status + ' ' + (await readError(res)); if (res.status < 500 && res.status !== 429 && res.status !== 408) throw new Error(bad); }
      if (bad) { if (++misses > 8) throw new Error(bad); holder.textContent = `Video (${duration}): kurz keine Verbindung - versuche es weiter …`; continue; }
      const type = res.headers.get('content-type') || '';
      if (type.includes('video')) { blob = await res.blob(); break; }
      const status = await res.json().catch(() => null);
      if (!status) { if (++misses > 8) throw new Error('Unlesbare Antwort vom Videodienst.'); continue; }
      const state = String(status.status || '').toUpperCase();
      // Nur bei "COMPLETED" herunterladen - eine Download-Adresse gibt es bei
      // manchen Modellen schon beim Einreichen, das Video ist dann aber noch
      // lange nicht fertig.
      if (state === 'COMPLETED') {
        const url = status.download_url || job.download_url;
        if (!url) throw new Error('Fertig, aber ohne Download-Adresse.');
        // 5.43: auch beim Herunterladen darf das Netz kurz weg sein
        try { const dl = await fetch(url); if (!dl.ok) throw new Error('Download ' + dl.status); blob = await dl.blob(); }
        catch (e) { blob = null; if (++misses > 8) throw e; continue; }
        break;
      }
      misses = 0;
      if (state && state !== 'PROCESSING' && state !== 'QUEUED' && state !== 'PENDING') {
        throw new Error(JSON.stringify(status).slice(0, 240));
      }
      const avg = Number(status.average_execution_time) || 0;
      const done = Number(status.execution_duration) || 0;
      const left = avg > done ? Math.round((avg - done) / 1000) : null;
      holder.textContent = `Video (${duration}) wird erstellt` + (left !== null
        ? ` - noch etwa ${left >= 60 ? Math.floor(left / 60) + ' min ' : ''}${left % 60} s`
        : ` - läuft seit ${Math.round((Date.now() - started) / 1000)} s`);
    }

    const url = URL.createObjectURL(blob);
    holder.className = 'msg scene-video';
    holder.textContent = '';
    const video = document.createElement('video');
    video.src = url;
    video.controls = true;
    video.loop = true;
    video.playsInline = true;
    video.muted = true;       // Autoplay auf dem Handy geht nur stumm
    video.autoplay = true;
    holder.appendChild(video);
    const actions = document.createElement('div');
    actions.className = 'scene-actions';
    const save = document.createElement('a');
    save.className = 'btn-secondary';
    save.textContent = 'Speichern';
    save.href = url;
    save.download = 'szene-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.mp4';
    save.style.cssText = 'padding:7px 12px; font-size:12.5px; text-decoration:none;';
    save.onclick = (e) => { e.preventDefault(); deliverFile(blob, save.download); };
    actions.appendChild(save);
    holder.appendChild(actions);
    els.transcript.scrollTop = els.transcript.scrollHeight;
    logEvent('msg', { role: 'system', text: `Video fertig nach ${Math.round((Date.now() - started) / 1000)} s (${Math.round(blob.size / 1024)} KB).` });
    galleryAdd(blob, 'video', galleryByImage.get(imageTag(imageDataUrl)) || castFigureIds(characters), 'Video ' + duration, imageDataUrl);
    // Bei Venice aufräumen - das Video liegt jetzt nur noch hier.
    veniceVideoCall('complete', { model, queue_id: job.queue_id }, 20000).catch(quietErr);
  } catch (err) {
    holder.textContent = 'Video fehlgeschlagen: ' + err.message;
    logEvent('msg', { role: 'system', text: 'Video fehlgeschlagen: ' + err.message });
    if (els.transcript.style.display === 'none') showToast('Video fehlgeschlagen: ' + err.message, true);
  }
}

async function loadVideoModels(quiet) {
  const key = apiKeyFor('companion_apiKey_venice');
  try {
    const res = await fetch('https://api.venice.ai/api/v1/models?type=video', {
      headers: key ? { Authorization: 'Bearer ' + key } : {}
    });
    if (!res.ok) throw new Error('Antwort ' + res.status);
    const body = await res.json();
    const list = (Array.isArray(body.data) ? body.data : []).filter(m => /image-to-video|i2v/i.test(m.id || ''));
    fillGroupedSelect(els.videoModelSelect, list, VIDEO_RECOMMENDED, 'Empfohlen für Videos', videoModelNote,
      list.some(m => m.id === els.videoModel.value.trim()) ? els.videoModel.value.trim() : '',
      list.length ? `(${list.length} Modelle, die ein Bild animieren)` : '(keine gefunden)');
    if (!quiet) addMsg('system', `${list.length} Videomodelle geladen.`);
  } catch (err) {
    if (!quiet) addMsg('system', 'Videomodelle konnten nicht geladen werden: ' + err.message);
  }
}

// ---------- Foto an die Figuren ----------
// Die Kamera liefert eine Datei, die Ort und Gerät enthalten kann. Sie wird
// deshalb auf eine Zeichenfläche gemalt und neu als JPEG erzeugt - dabei
// bleiben nur die Bildpunkte übrig. Gespeichert wird das Foto nirgends, auch
// nicht im Protokoll.
function chatModelId() {
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  return taskModelName('chat') || modelFor('companion_model_' + provider) || '';
}

// true = kann Bilder sehen, false = kann es nicht, null = unbekannt.
function chatModelSeesImages() {
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  if (provider !== 'venice') return null;
  const id = chatModelId() || 'venice-uncensored';
  const m = veniceModelCache.find(x => x.id === id);
  if (!m) return null;
  const caps = (m.model_spec && m.model_spec.capabilities) || {};
  return typeof caps.supportsVision === 'boolean' ? caps.supportsVision : null;
}

function addPhotoMsg(dataUrl) {
  const box = document.createElement('div');
  box.className = 'msg user-photo';
  const img = document.createElement('img');
  img.src = dataUrl;
  img.alt = 'Dein Foto';
  img.onclick = () => openImageViewer(dataUrl);
  box.appendChild(img);
  els.transcript.appendChild(box);
  els.transcript.scrollTop = els.transcript.scrollHeight;
}

async function sendPhoto(file) {
  if (!characters.some(c => !c.isUser && !c.isNarrator)) {
    addMsg('system', 'Niemand in der Besetzung, der das Foto ansehen könnte.');
    return;
  }
  const sees = chatModelSeesImages();
  if (sees === false) {
    addMsg('system', `Das Gesprächsmodell ${chatModelId()} kann keine Bilder sehen. Wähle in den Einstellungen unter „Modelle je Aufgabe" für das Gespräch eines, das Bilder versteht.`);
    return;
  }
  let dataUrl;
  try {
    dataUrl = await downscaleImage(file, 768);
  } catch (err) {
    addMsg('system', 'Foto konnte nicht gelesen werden: ' + err.message);
    return;
  }
  const text = els.textInput.value.trim() || 'Schau mal.';
  els.textInput.value = '';
  addUserMsg(text);
  addPhotoMsg(dataUrl);
  logEvent('msg', { role: 'system', text: `Foto geschickt (${Math.round(dataUrl.length * 0.75 / 1024)} KB, ohne Metadaten)${sees === null ? ' - ob das Modell Bilder sieht, ist unbekannt' : ''}.` });
  askActive(text, { image: dataUrl }).catch(err => {
    setThinking('');
    addMsg('system', 'Fehler beim Abrufen der Antwort: ' + (err && err.message ? err.message : err));
  });
}

function portraitStyle() {
  return localStorage.getItem('companion_portraitStyle') === 'frei' ? 'frei' : 'foto';
}

// ---------- Fantasiewesen im Bild ----------
// Drei Dinge zogen jedes blauhäutige Wesen zum Menschen: vorn stand "Portrait
// of a woman", hinten "real photograph, natural skin texture", und die
// Negativliste schloss "cgi, 3d render" aus - genau das Register, in dem ein
// Bildmodell Fantasiewesen kennt. Außerdem hing alles daran, dass das
// Textmodell die Hautfarbe nach vorn schreibt. Jetzt liest die App die Art
// und Hautfarbe selbst aus dem Aussehen und setzt sie verlässlich ein.
const SKIN_COLORS = [['türkis', 'turquoise'], ['blau', 'blue'], ['grün', 'green'], ['violett', 'violet'],
  ['lila', 'purple'], ['rot', 'red'], ['orange', 'orange'], ['rosa', 'pink'], ['pink', 'pink'],
  ['grau', 'grey'], ['silber', 'silver'], ['gold', 'golden'], ['weiß', 'white'], ['schwarz', 'black']];

function speciesInfo(appearance) {
  const text = String(appearance || '');
  const art = ((text.match(/^\s*Art\s*:\s*(.+)$/mi) || [])[1] || '').trim();
  const skin = ((text.match(/^\s*Haut\s*:\s*(.+)$/mi) || [])[1] || '').trim();
  const nonHuman = art
    ? !/^mensch\b/i.test(art)
    : (skin && /(blau|grün|türkis|violett|lila|silber)/i.test(skin)) ? true
    : /\b(alien|außerirdisch\w*|elf(?!enbein)\w*|dämon\w*|fantasiewesen|humanoid\w*|hörner|schwanz)\b|(blau|grün|türkis|violett|lila|silber|gold)häutig/i.test(text);
  let color = null;
  if (nonHuman) {
    const low = (skin + ' | ' + art + ' | ' + text).toLowerCase();
    for (const [de, en] of SKIN_COLORS) {
      const re = new RegExp(`${de}\\w*\\s+haut|${de}häutig|haut\\w*[^.;\\n|]{0,24}${de}`, 'i');
      if (re.test(low) || (skin && new RegExp(`\\b\\w*${de}`, 'i').test(skin))) { color = en; break; }
    }
  }
  return {
    nonHuman,
    color,
    traits: nonHuman ? speciesTraitsEnglish(text) : [],
    hair: nonHuman ? hairColorEnglish(text) : null,
  };
}

// Die übrigen nicht-menschlichen Merkmale, fest übersetzt - damit sie nicht
// davon abhängen, ob das Textmodell sie in die Bildbeschreibung übernimmt.
const SPECIES_TRAITS = [
  [/spitz[\wäöüß]*\s+([\wäöüß-]+\s+)?ohren|elf[\wäöüß]*ohren|elf[\wäöüß]*\s+ohren/i, 'long pointed elf ears clearly visible'],
  [/augen\s+ohne\s+([\wäöüß]+\s+)?wei/i, 'solid black eyes without visible whites'],
  [/leucht[\wäöüß]*\s+([\wäöüß]+\s+)?(punkt|muster|mal|streif|fleck)|biolumin/i, 'glowing bioluminescent markings on the skin'],
  [/hörner|\bhorn\b/i, 'horns'],
  [/(?<!pferde|ross)schwanz/i, 'a long tail'],   // 5.41: der Pferdeschwanz ist eine Frisur, Nasenflügel sind keine Flügel
  [/(?<!nasen)flügel/i, 'wings'],
  [/schupp/i, 'scales on the skin'],
];

function speciesTraitsEnglish(appearance) {
  const t = String(appearance || '');
  return SPECIES_TRAITS.filter(([re]) => re.test(t)).map(([, en]) => en);
}

// Die Haarfarbe ausdrücklich nennen - sonst färbt das Bildmodell die Haare in
// der Farbe, die es eigentlich der Haut geben soll.
function hairColorEnglish(appearance) {
  const hair = ((String(appearance || '').match(/^\s*Haare\s*:\s*(.+)$/mi) || [])[1] || '').toLowerCase();
  if (!hair) return null;
  for (const [de, en] of SKIN_COLORS) if (hair.includes(de)) return en;
  if (/blond/.test(hair)) return 'blonde';
  if (/braun|brünett/.test(hair)) return 'brown';
  return null;
}

function shapeForSpecies(prompt, info) {
  if (!info.nonHuman) return prompt;
  let p = prompt.replace(/^Portrait of (a|an) /i, 'Portrait of $1 ');
  // Die Farbe muss an der HAUT stehen - "light blue hair" am Anfang hat vorher
  // gereicht, um den Zusatz zu überspringen, und genau so landete das Blau im Haar.
  if (info.color && !new RegExp(info.color + '[- ]skin', 'i').test(p.slice(0, 160))) {
    p = `A ${info.color}-skinned humanoid. ` + p;
  } else if (!info.color && !/humanoid|alien|creature|elf|demon/i.test(p.slice(0, 160))) {
    p = 'A non-human fantasy humanoid. ' + p;
  }
  if (info.color) p += ` Skin color: entirely ${info.color}, clearly not a human skin tone.`;
  if (info.traits && info.traits.length) p += ` Non-human features: ${info.traits.join(', ')}.`;
  if (info.hair && info.hair !== info.color) {
    // Hat das Textmodell die Hautfarbe ins Haar geschrieben, wird das korrigiert
    // statt dem Bildmodell zwei widersprüchliche Angaben zu geben.
    if (info.color) p = p.replace(new RegExp(`\\b((?:light|dark|bright|pale|deep|icy)\\s+)?${info.color}\\s+hair\\b`, 'gi'), `${info.hair} hair`);
    p += ` Hair color: ${info.hair}, not ${info.color || 'dyed'}.`;
  }
  return p;
}

function styleSuffix(anyNonHuman, colors) {
  if (portraitStyle() !== 'foto') return '';
  return anyNonHuman
    ? ` Photorealistic, cinematic lighting, highly detailed skin texture${colors.length ? ', ' + colors.join(' and ') + ' skin' : ''}.`
    : ' Photorealistic, real photograph, natural skin texture, 85mm lens.';
}

function negativeFor(anyNonHuman, colors, hairGuard) {
  let n = 'child, teen, minor, young-looking, childlike, blurry, low quality, distorted anatomy, extra limbs, text, caption, subtitles, letters, typography, watermark, logo';
  if (portraitStyle() === 'foto') {
    n += anyNonHuman ? ', illustration, painting, drawing, cartoon, anime' : ', illustration, painting, drawing, cartoon, anime, 3d render, cgi, plastic skin, airbrushed';
  }
  if (colors.length) n += ', human skin tone, beige skin, pale skin, tan skin, normal human face';
  if (hairGuard) n += `, ${hairGuard} hair, dyed hair`;
  return n;
}

// ---------- Wiedererkennbarkeit einer Figur ----------
// Zwei feste Angaben je Figur, damit sie auf jedem Bild dieselbe Person bleibt:
// 1. Ein fester Startwert (seed). Bildmodelle beginnen mit Zufallsrauschen;
//    derselbe Startwert ergibt bei gleicher Beschreibung dasselbe Gesicht.
//    Er gehört zur Figur, nicht zur Version - eine Überarbeitung behält ihn.
// 2. Eine feste englische Kurzbeschreibung (lookTag) der unveränderlichen
//    Merkmale. Bisher schrieb das Textmodell das Aussehen vor jedem Bild neu in
//    eigenen Worten um - und jede neue Formulierung gab ein anderes Gesicht.
//    Der lookTag entsteht einmal und wird dann wörtlich wiederverwendet; ändert
//    sich das Aussehen, entsteht er neu.
function figureSeed(c) {
  const figure = c && c.figureId ? getFigure(c.figureId) : null;
  if (!figure) return undefined;
  // Venice nimmt höchstens 999.999.999. Früher wurden Werte bis gut zwei
  // Milliarden erzeugt - die Anfrage scheiterte dann mit 400. Zu große
  // gespeicherte Werte werden einmalig in den gültigen Bereich gebracht.
  const MAX_SEED = 999999999;
  if (!figure.seed || figure.seed > MAX_SEED) {
    figure.seed = figure.seed ? (figure.seed % MAX_SEED) + 1 : 1 + Math.floor(Math.random() * (MAX_SEED - 1));
    try { saveArchive(); } catch (e) { quietErr(e); }
  }
  return figure.seed;
}

function appearanceHash(text) {
  let h = 0;
  for (const ch of String(text || '')) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return String(h);
}

async function ensureLookTag(c) {
  if (!c || c.isNarrator) return '';
  const src = appearanceHash(c.appearance);
  // Eine gespeicherte Kurzbeschreibung, die in Wahrheit Nachdenken des Modells
  // ist, wird verworfen und neu erzeugt.
  // Auch verworfen: ein wahres Alter wie "235-year-old" - Bildmodelle malen
  // dann eine alte Frau, obwohl die Figur jung wirken soll.
  const valid = t => t && !looksLikeThinking(t) && !/let me|the user/i.test(t) && t.length <= 760
    && !/\b(?:[7-9]\d|\d{3,})[- ]year[- ]old\b/i.test(t);
  // Regel 2: ausführlichere Beschreibung - ältere, kürzere werden einmal neu erzeugt
  const rule = 'r2:' + src;
  if (c.lookTag && c.lookTagSrc === rule && valid(c.lookTag)) return c.lookTag;
  if (c.lookTag && !valid(c.lookTag)) { c.lookTag = ''; c.lookTagSrc = ''; }
  const figure = c.figureId ? getFigure(c.figureId) : null;
  const version = figure ? findVersion(figure, c.version || latestVersion(figure).v) : null;
  if (version && version.lookTag && !valid(version.lookTag)) {
    version.lookTag = ''; version.lookTagSrc = '';
    try { saveArchive(); } catch (e) { quietErr(e); }
  }
  if (version && version.lookTag && version.lookTagSrc === rule && valid(version.lookTag)) {
    c.lookTag = version.lookTag; c.lookTagSrc = rule;
    return c.lookTag;
  }
  if (!(c.appearance || '').trim()) return '';
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  const gender = c.gender && c.gender !== 'offen' ? GENDER_TEXT[c.gender] : '';
  const raw = await writeImagePrompt(
    `Schreibe für ein Bildmodell eine feste englische Kurzbeschreibung dieser Figur - sie wird auf JEDEM künftigen Bild wörtlich wiederverwendet, damit die Figur immer gleich aussieht.

${gender ? 'Geschlecht: ' + gender + '\n' : ''}Aussehen: ${String(c.appearance).slice(0, APPEARANCE_MAX)}

Regeln: 55 bis 90 Wörter, kommagetrennt, sehr genau - so genau, dass zwei Bilder dieselbe Person zeigen. Reihenfolge: Gesicht (Form, Wangenknochen, Kinn), Augen (Form, Farbe, Brauen), Nase, Lippen, Haare (Farbe, Länge, Struktur, Frisur), Haut (Ton, Sommersprossen, Male), Körper (Größe, Statur, Brust, Taille, Hüfte, Po, Beine), Besonderheiten. Nur feste, sichtbare Merkmale: zuerst Art (bei Fantasiewesen mit Hautfarbe und nicht-menschlichen Merkmalen), dann Typ bzw. Herkunft, Geschlecht und das Alter, wie die Figur WIRKT, in einem Zug ("adult 26-year-old Mediterranean woman", "adult 29-year-old Scandinavian man") - bei langlebigen Fantasiewesen nie ihr wahres Alter, sondern das scheinbare in Menschenjahren - der Typ gehört unbedingt dazu, sonst malen manche Bildmodelle standardmäßig ostasiatische Gesichter, dann Gesichtsform, Augen, Nase, Lippen, Haare, Statur, Körper, Hautmerkmale mit Stelle. KEINE Kleidung, KEINE Pose, KEIN Ort, KEINE Stimmung. Die Figur ist erwachsen.
Antworte NUR mit der Beschreibung, ohne Anführungszeichen.`,
    'Gib die Kurzbeschreibung zurück.', 0.2, 400);
  let tag = String(raw || '').trim().replace(/^["'`]+|["'`]+$/g, '').replace(/\s+/g, ' ').slice(0, 760);
  if (!tag || !valid(tag)) return '';
  if (!/\badult/i.test(tag)) tag = 'adult ' + tag;
  c.lookTag = tag; c.lookTagSrc = rule;
  if (version) {
    version.lookTag = tag; version.lookTagSrc = rule;
    try { saveArchive(); } catch (e) { quietErr(e); }
  }
  logEvent('msg', { role: 'system', text: `Feste Bildbeschreibung für ${c.name}: ${tag}` });
  return tag;
}

// Sorgt dafür, dass jede Kurzbeschreibung wörtlich im Bild-Prompt steht.
function withLookTags(prompt, cast) {
  let p = prompt;
  cast.forEach(c => {
    if (!c.lookTag) return;
    const probe = c.lookTag.slice(0, 40).toLowerCase();
    if (!p.toLowerCase().includes(probe)) p += ` ${c.name}: ${c.lookTag}.`;
  });
  return p;
}

// Porträt allein aus der Beschreibung - für den Knopf „Generieren" und für das automatische Profilbild (autoPortrait)
async function portraitFromText(c, key) {
  let model = modelFor('companion_imageModel') || 'venice-sd35';
  let imagePrompt = '';
  try {
    imagePrompt = await writeImagePrompt(buildPortraitRequest(c), 'Gib den Bild-Prompt zurück.', 0.8, 800);
  } catch (err) {
    addMsg('system', `Bildbeschreibung für ${c.name} misslungen (${err.message}) - nutze eine einfache Beschreibung.`);
  }
  if (!imagePrompt) imagePrompt = fallbackPortraitPrompt(c);

  // Belt and braces: the text model translates the figure into English and can
  // drop the gender on the way. Stating it in front of the prompt costs
  // nothing and removes the most common way a portrait comes out wrong.
  const genderWord = { weiblich: 'a woman', maennlich: 'a man', divers: 'a non-binary person' }[c.gender];
  if (genderWord && !new RegExp(genderWord.replace(/^an? /, ''), 'i').test(imagePrompt)) {
    imagePrompt = `Portrait of ${genderWord}. ` + imagePrompt;
  }
  // Die feste Kurzbeschreibung steht vorn - sie trägt das Gesicht.
  try {
    const tag = await ensureLookTag(c);
    if (tag && !imagePrompt.toLowerCase().includes(tag.slice(0, 40).toLowerCase())) imagePrompt = `${tag}. ${imagePrompt}`;
  } catch (e) { /* ohne festen Teil geht es auch */ }
  const species = speciesInfo(c.appearance);
  imagePrompt = shapeForSpecies(imagePrompt, species);
  const fantasyModel = (localStorage.getItem('companion_fantasyImageModel') || '').trim();
  if (species.nonHuman && fantasyModel) model = fantasyModel;
  const colors = species.color ? [species.color] : [];
  // Anführungszeichen im Prompt verleiten Bildmodelle, den Text als Schrift
  // ins Bild zu setzen - sie fliegen raus.
  const finalPrompt = imagePrompt.replace(/["„“”]/g, '').slice(0, 1250) + styleSuffix(species.nonHuman, colors) + ' No text, no captions.';
  logEvent('msg', { role: 'system', text: `Porträt ${c.name} (${model}${species.nonHuman ? ', Fantasiewesen' + (species.color ? ' ' + species.color : '') : ''}): ${finalPrompt.slice(0, 500)}` });

  const res = await fetch('https://api.venice.ai/api/v1/image/generate', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      prompt: finalPrompt.slice(0, 1450),
      seed: figureSeed(c),
      negative_prompt: negativeFor(species.nonHuman, colors,
        species.color && species.hair && species.hair !== species.color ? species.color : null),
      width: 832,
      height: 1216,
      format: 'webp',
      safe_mode: false,
      hide_watermark: true,
    })
  });
  if (!res.ok) {
    let detail = '';
    try { detail = JSON.stringify(await res.json()).slice(0, 200); } catch (e) { quietErr(e); }
    throw new Error(res.status + (detail ? ': ' + detail : ''));
  }
  const body = await res.json();
  const base64 = (Array.isArray(body.images) && body.images[0])
    || (body.data && body.data[0] && body.data[0].b64_json)
    || '';
  if (!base64) throw new Error('Die Antwort enthielt kein Bild.');

  return 'data:image/webp;base64,' + base64;
}
async function generateCharacterImage(c, button) {
  const key = apiKeyFor('companion_apiKey_venice');
  if (!key) { addMsg('system', 'Für Profilbilder wird ein Venice-Schlüssel gebraucht.'); return; }

  const previous = button.textContent;
  button.disabled = true;
  button.textContent = 'Erzeuge...';
  // Mit Stamm-Bild: neues Porträt als Abwandlung davon - dieselbe Person.
  // Oder ganz neu aus der Beschreibung, wenn sie anders aussehen soll.
  if (c.anchorKey && !confirm('Neues Porträt als Abwandlung ihres Stamm-Bildes?\n\nOK = dieselbe Person, neues Foto\nAbbrechen = ganz neu aus der Beschreibung (gefällt es dir, wird es beim Sichern ihr neues Stamm-Bild)')) {
    c._freshPortrait = true;
  }
  if (c.anchorKey && !c._freshPortrait) {
    try {
      const ref = await loadFullImage(c.anchorKey);
      if (ref) {
        const full = await editFromReference(ref, referencePrompt('a new waist-up portrait photo, looking into the camera, soft natural light, ' + (c.lookTag || ''), c.gender));
        c.image = await downscaleDataUrl(full, 512);
        c.imageKey = await storeFullImage(c.id + '_' + Date.now(), full);
        c.variantKey = c.imageKey;   // Abwandlung - Stamm-Bild bleibt, kein neues Ableiten
        storeCharacterVersion(c, false);
        if (c.figureId) galleryAdd(full, 'image', [c.figureId], 'Porträt');
        logEvent('msg', { role: 'system', text: `Porträt ${c.name} als Abwandlung des Stamm-Bildes (${refModel()}).` });
        syncCastFromEdit(c); renderCharacters(); if (figuresOpen) renderFigureList();
        return;
      }
    } catch (e) {
      addMsg('system', `Porträt über das Stamm-Bild ging nicht (${e.message}) - erzeuge aus der Beschreibung.`);
    }
  }
  delete c._freshPortrait;
  try {
    const full = await portraitFromText(c, key);
    c.image = await downscaleDataUrl(full, 512);
    // Altes Porträt bleibt erhalten (ältere Versionen zeigen weiter darauf)
    c.imageKey = await storeFullImage(c.id + '_' + Date.now(), full);
    storeCharacterVersion(c, false);
    if (c.figureId) { galleryAdd(full, 'image', [c.figureId], 'Porträt'); setTimeout(() => autoPhantom(c.figureId, 'neues Porträt'), 500); }
    syncCastFromEdit(c);
    renderCharacters();
    if (figuresOpen) renderFigureList();
  } catch (err) {
    addMsg('system', `Bild für ${c.name} fehlgeschlagen: ${err.message}`);
    button.disabled = false;
    button.textContent = previous;
  }
}

// Pictures are kept in two places at once, and for different reasons. A small
// thumbnail stays on the character itself: it renders instantly, travels inside
// casts and settings backups, and is tiny enough for browser storage. The full
// resolution goes into the database, which has no practical size limit - so the
// original is never thrown away, but it also never weighs down everything else.
async function storeFullImage(id, dataUrl) {
  try {
    const blob = await (await fetch(dataUrl)).blob();
    await dbPut(STORE_IMAGES, 'img_' + id, blob);
    return 'img_' + id;
  } catch (err) {
    return '';
  }
}

// Vorlage für Bild-über-Bild: erst das Original, sonst das kleine Vorschaubild
// - hochskaliert, damit das Modell es annimmt. Vorher fiel eine Figur ohne
// Original still auf „aus der Beschreibung" zurück und sah sich nicht ähnlich.
function hasRef(v) { return !!(v && (v.anchorKey || v.imageKey || v.image)); }
const refUpCache = new Map();
async function refInfo(v) {
  if (!v) return { url: '', low: false };
  const full = await loadFullImage(v.anchorKey || v.imageKey).catch(() => '');
  if (full) return { url: full, low: false };
  if (!v.image) return { url: '', low: false };
  if (refUpCache.has(v.image)) return { url: refUpCache.get(v.image), low: true };
  const url = await new Promise(res => {
    const im = new Image();
    im.onload = () => {
      try {
        const k = Math.max(1, 1024 / Math.max(im.width, im.height));
        const cv = document.createElement('canvas'); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
        const x = cv.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
        x.drawImage(im, 0, 0, cv.width, cv.height);
        res(cv.toDataURL('image/jpeg', 0.92));
      } catch (e) { res(v.image); }
    };
    im.onerror = () => res('');
    im.src = v.image;
  });
  if (url) refUpCache.set(v.image, url);
  return { url, low: true };
}
async function refUrl(v) { return (await refInfo(v)).url; }
async function loadFullImage(key) {
  if (!key) return '';
  try {
    const blob = await dbGet(STORE_IMAGES, key);
    return blob ? URL.createObjectURL(blob) : '';
  } catch (err) {
    return '';
  }
}

// ---------- Galerie je Figur ----------
// Jedes erzeugte Bild und Video landet bei allen Figuren, die darauf zu sehen
// sind. Die Dateien liegen in der Bilddatenbank (Original + kleines
// Vorschaubild), im Browser-Speicher nur ein schlanker Index - so wird die
// Sicherung der Einstellungen nicht schwer. Mit dem Haken „Bilder" in der
// Sicherung kommt die ganze Galerie mit.
function galleryIndex() { try { return JSON.parse(localStorage.getItem('companion_gallery') || '[]'); } catch (e) { return []; } }
function saveGalleryIndex(list) { safeSet('companion_gallery', JSON.stringify(list)); }
const galleryByImage = new Map();   // Bildende -> Figuren (damit ein Video weiß, wer drauf ist)
function imageTag(dataUrl) { return String(dataUrl || '').slice(-80); }
// Ist im Bild etwas von mir zu sehen (ich selbst, oder in der Ich-Perspektive
// meine Hände, Beine, mein Körper)? Dann landet das Bild auch in meiner Galerie.
const ME_BODY_RE = /\b(his|the man's|the viewer's|my)\s+(?:[\w-]+\s+){0,2}(hands?|fingers?|arms?|legs?|knees?|thighs?|feet|foot|chest|torso|body|lap|hips?|penis|cock|dick|erection|shaft|crotch|stomach|abs)\b/i;
function meVisible(plain, me) {
  if (!me) return false;
  const t = String(plain || '').replace(makeSceneImage.extra || '\u0000', '');
  try { if (meInScene(t, me)) return true; } catch (e) { quietErr(e); }
  return ME_BODY_RE.test(t);
}
function withMe(ids, plain, cast) {
  const me = (cast || characters).find(c => c.isUser && c.figureId);
  return me && meVisible(plain, me) ? [...ids, me.figureId] : ids;
}
function castFigureIds(cast) { return [...new Set((cast || characters).filter(c => !c.isUser && !c.isNarrator && c.figureId).map(c => c.figureId))]; }
async function galleryAdd(data, type, figureIds, note, posterDataUrl) {
  try {
    figureIds = [...new Set((figureIds || []).filter(Boolean))];
    if (!figureIds.length) return null;
    const key = 'gal_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
    const blob = typeof data === 'string' ? await (await fetch(data)).blob() : data;
    await dbPut(STORE_IMAGES, key, blob);
    const posterSrc = type === 'image' ? data : posterDataUrl;
    if (posterSrc && typeof posterSrc === 'string') {
      const thumb = await downscaleDataUrl(posterSrc, 220);
      await dbPut(STORE_IMAGES, key + '_t', await (await fetch(thumb)).blob());
    }
    const list = galleryIndex();
    list.push({ key, type, figs: figureIds, t: Date.now(), note: String(note || '').slice(0, 80) });
    saveGalleryIndex(list);
    logEvent('msg', { role: 'system', text: `Galerie: ${type === 'video' ? 'Video' : 'Bild'} bei ${figureIds.length} Figur${figureIds.length > 1 ? 'en' : ''} abgelegt.` });
    return key;
  } catch (e) { return null; }
}
function galleryFor(figureId) { return galleryIndex().filter(g => g.figs.includes(figureId)).sort((a, b) => b.t - a.t); }
async function galleryRemove(entry, figureId) {
  const list = galleryIndex();
  const i = list.findIndex(g => g.key === entry.key);
  if (i < 0) return;
  list[i].figs = list[i].figs.filter(f => f !== figureId);
  if (!list[i].figs.length) { dbDelete(STORE_IMAGES, entry.key).catch(quietErr); dbDelete(STORE_IMAGES, entry.key + '_t').catch(quietErr); list.splice(i, 1); }
  saveGalleryIndex(list);
}
async function renderGallery(host, figure) {
  const items = galleryFor(figure.id);
  host.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:baseline; margin:18px 0 8px;"><span style="font-size:11px; letter-spacing:0.12em; text-transform:uppercase; color:var(--gold);">Galerie</span><span style="font-size:12px; color:var(--text-dim);">${items.length ? items.filter(x => x.type === 'image').length + ' Bilder' + (items.some(x => x.type === 'video') ? ' · ' + items.filter(x => x.type === 'video').length + ' Videos' : '') : 'noch leer'}</span></div>`;
  if (!items.length) { host.insertAdjacentHTML('beforeend', '<p class="hint" style="margin:0;">Jedes Szenenbild, Porträt und Video, auf dem sie zu sehen ist, landet automatisch hier.</p>'); return; }
  const grid = document.createElement('div');
  grid.style.cssText = 'display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:6px;';
  host.appendChild(grid);
  for (let i = 0; i < items.length; i++) {
    const g = items[i];
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.style.cssText = 'position:relative; aspect-ratio:3/4; border-radius:10px; overflow:hidden; border:1px solid var(--line); background:var(--bg); padding:0; cursor:pointer;';
    cell.setAttribute('aria-label', g.type === 'video' ? 'Video öffnen' : 'Bild öffnen');
    if (g.type === 'video') cell.insertAdjacentHTML('beforeend', '<span style="position:absolute; inset:0; display:flex; align-items:center; justify-content:center; font-size:26px; color:#fff; text-shadow:0 2px 8px #000; z-index:1;">▶</span>');
    cell.onclick = () => openGalleryViewer(items, i, figure);
    grid.appendChild(cell);
    dbGet(STORE_IMAGES, g.key + '_t').then(b => {
      if (!b) return;
      const im = document.createElement('img');
      im.src = URL.createObjectURL(b);
      im.alt = '';
      im.style.cssText = 'width:100%; height:100%; object-fit:cover;';
      cell.prepend(im);
    }).catch(quietErr);
  }
}
// Ein Betrachter für die ganze Galerie: Blättern tauscht nur das Bild (kein
// Neuaufbau), Nachbarn werden vorgeladen, Wischen links/rechts blättert.
async function openGalleryViewer(items, index, figure) {
  document.getElementById('galViewer')?.remove();
  const cache = new Map();   // key -> {blob, url}
  const getItem = async (k) => {
    const g = items[k]; if (!g) return null;
    if (cache.has(g.key)) return cache.get(g.key);
    const blob = await dbGet(STORE_IMAGES, g.key).catch(() => null);
    const e = blob ? { blob, url: URL.createObjectURL(blob) } : null;
    cache.set(g.key, e);
    return e;
  };
  const v = document.createElement('div');
  v.id = 'galViewer';
  v.style.cssText = 'position:fixed; inset:0; z-index:2070; background:#000; display:flex; flex-direction:column;';
  v.innerHTML = `<div id="galStage" style="flex:1; min-height:0; display:flex; align-items:center; justify-content:center; position:relative; overflow:hidden; touch-action:pan-y;">
      <div id="galMedia" style="width:100%; height:100%; display:flex; align-items:center; justify-content:center; transition:transform .22s ease, opacity .22s ease;"></div>
      <button type="button" id="galPrev" aria-label="Vorheriges" style="position:absolute; left:6px; top:50%; transform:translateY(-50%); width:44px; height:64px; background:rgba(0,0,0,0.35); color:#fff; border:none; border-radius:12px; font-size:26px;">‹</button>
      <button type="button" id="galNext" aria-label="Nächstes" style="position:absolute; right:6px; top:50%; transform:translateY(-50%); width:44px; height:64px; background:rgba(0,0,0,0.35); color:#fff; border:none; border-radius:12px; font-size:26px;">›</button></div>
    <div style="padding:10px 14px calc(env(safe-area-inset-bottom, 0px) + 12px); background:#0b0809;">
      <div id="galInfo" style="font-size:12px; color:#9c8a87; margin-bottom:8px;"></div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button type="button" class="btn-secondary" id="galSave" style="width:auto; padding:10px 14px;">Speichern</button>
        <button type="button" class="btn-secondary" id="galPortrait" style="width:auto;">Als Porträt</button>
        <button type="button" class="btn-secondary" id="galDel" style="width:auto;">Aus Galerie</button>
        <button type="button" class="btn-primary" id="galClose" style="margin-left:auto; width:auto;">Schließen</button>
      </div></div>`;
  document.body.appendChild(v);
  const media = v.querySelector('#galMedia'), info = v.querySelector('#galInfo');
  const prevB = v.querySelector('#galPrev'), nextB = v.querySelector('#galNext'), pb = v.querySelector('#galPortrait');
  let idx = index, token = 0;
  const show = async (k, dir) => {
    if (k < 0 || k >= items.length) { media.style.transform = ''; return; }
    idx = k; const my = ++token;
    const g = items[k];
    prevB.style.visibility = k > 0 ? 'visible' : 'hidden';
    nextB.style.visibility = k < items.length - 1 ? 'visible' : 'hidden';
    const when = new Date(g.t).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
    info.textContent = `${k + 1} von ${items.length} · ${when}${g.note ? ' · ' + g.note : ''}`;
    pb.style.display = g.type === 'image' ? '' : 'none';
    pb.disabled = false; pb.textContent = 'Als Porträt';
    const e = await getItem(k);
    if (my !== token) return;
    if (!e) { media.innerHTML = '<div style="color:#9c8a87;">Die Datei ist nicht mehr da.</div>'; return; }
    media.style.transition = 'none';
    media.style.transform = dir ? `translateX(${dir > 0 ? 40 : -40}px)` : '';
    media.style.opacity = dir ? '0.3' : '1';
    media.innerHTML = g.type === 'video'
      ? `<video src="${esc(e.url)}" controls loop playsinline autoplay muted style="max-width:100%; max-height:100%;"></video>`
      : `<img src="${esc(e.url)}" alt="" draggable="false" style="max-width:100%; max-height:100%; object-fit:contain; user-select:none;">`;
    requestAnimationFrame(() => { media.style.transition = 'transform .22s ease, opacity .22s ease'; media.style.transform = ''; media.style.opacity = '1'; });
    getItem(k + 1); getItem(k - 1);   // vorladen
  };
  const close = () => { v.remove(); document.removeEventListener('keydown', onKey); cache.forEach(e => { if (e) URL.revokeObjectURL(e.url); }); };
  const onKey = (e) => { if (e.key === 'ArrowLeft') show(idx - 1, -1); else if (e.key === 'ArrowRight') show(idx + 1, 1); else if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  prevB.onclick = () => show(idx - 1, -1);
  nextB.onclick = () => show(idx + 1, 1);
  v.querySelector('#galClose').onclick = close;
  // Wischen
  const stage = v.querySelector('#galStage');
  let x0 = null, y0 = 0, dx = 0;
  stage.addEventListener('pointerdown', e => { if (e.target.closest('button') || e.target.tagName === 'VIDEO') return; x0 = e.clientX; y0 = e.clientY; dx = 0; media.style.transition = 'none'; });
  stage.addEventListener('pointermove', e => { if (x0 === null) return; dx = e.clientX - x0; if (Math.abs(dx) > Math.abs(e.clientY - y0)) media.style.transform = `translateX(${dx}px)`; });
  const end = () => { if (x0 === null) return; x0 = null; media.style.transition = 'transform .22s ease, opacity .22s ease';
    if (dx < -60 && idx < items.length - 1) show(idx + 1, 1); else if (dx > 60 && idx > 0) show(idx - 1, -1); else media.style.transform = ''; };
  stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end); stage.addEventListener('pointerleave', end);
  v.querySelector('#galSave').onclick = async () => { const g = items[idx], e = await getItem(idx); if (e) deliverFile(e.blob, `${g.type === 'video' ? 'video' : 'bild'}-${g.t}.${g.type === 'video' ? 'mp4' : 'webp'}`); };
  v.querySelector('#galDel').onclick = async () => {
    if (!confirm('Aus der Galerie dieser Figur entfernen?')) return;
    const g = items[idx];
    await galleryRemove(g, figure.id);
    items = items.filter(x => x !== g);
    const host = document.getElementById('fcGallery'); if (host) renderGallery(host, figure);
    if (!items.length) { close(); return; }
    show(Math.min(idx, items.length - 1));
  };
  pb.onclick = async () => {
    const e = await getItem(idx); if (!e) return;
    const dataUrl = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(e.blob); });
    const c = characterFromVersion(figure);
    c.image = await downscaleDataUrl(dataUrl, 192);
    c.imageKey = await storeFullImage(c.id + '_' + Date.now(), dataUrl);
    storeCharacterVersion(c, false);
    try { syncCastFromEdit(c); } catch (err) { quietErr(err); }
    pb.textContent = 'Porträt gesetzt ✓'; pb.disabled = true;
    try { renderFigureList(); } catch (err) { quietErr(err); }
    if (confirm('Soll ihr Aussehen jetzt aus diesem Bild abgeleitet werden? Dann wird es ihr Stamm-Bild und alle weiteren Bilder sehen ihr ähnlich.')) {
      pb.textContent = 'Leite Aussehen ab …';
      try { await deriveFigureFromPortrait(getFigure(figure.id)); pb.textContent = 'Aussehen abgeleitet ✓'; } catch (err) { pb.textContent = 'Ableiten misslang'; alert(err.message); }
      try { renderFigureList(); } catch (err) { quietErr(err); }
    }
  };
  show(idx);
}

// ---------- Dateien zuverlässig aufs Gerät bringen ----------
// Als installierte App (vom Startbildschirm) oder nach längerer Wartezeit
// verwirft Android Downloads oft stillschweigend. Deshalb: in der App das
// Teilen-Menü ("In Dateien speichern", Drive …), sonst ein normaler Download -
// und immer innerhalb eines frischen Tipps.
function isStandaloneApp() { try { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (e) { return false; } }
async function deliverFile(blob, filename) {
  const type = blob.type || 'application/octet-stream';
  const file = new File([blob], filename, { type });
  if (isStandaloneApp() && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: filename }); return 'shared'; }
    catch (e) { if (e && e.name === 'AbortError') return 'aborted'; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 120000);
  return 'downloaded';
}
async function dataUrlToBlob(u) { return await (await fetch(u)).blob(); }

function audioMetaTouch(key) {
  try { const m = JSON.parse(localStorage.getItem('companion_audioMeta') || '{}'); m[key] = Date.now(); safeSet('companion_audioMeta', JSON.stringify(m)); } catch (e) { quietErr(e); }
}
function audioMeta() { try { return JSON.parse(localStorage.getItem('companion_audioMeta') || '{}'); } catch (e) { return {}; } }

// 5.43: Beim Löschen einer Figur blieben die Bilder ihrer älteren Versionen und ihre Galerie für immer im Speicher liegen.
// Nur was sonst niemand mehr zeigt, geht weg: Bilder, die eine andere Figur benutzt oder auf denen noch jemand zu sehen ist, bleiben.
// Aufrufen, NACHDEM die Figur aus dem Archiv ist.
function dropFigureImages(figure) {
  if (!figure) return;
  const keysOf = v => [v.imageKey, v.anchorKey, v.variantKey].filter(Boolean);
  const used = new Set(figureArchive.filter(f => f.id !== figure.id).flatMap(f => f.versions.flatMap(keysOf)).concat(characters.filter(c => c.figureId !== figure.id).flatMap(keysOf)));
  new Set(figure.versions.flatMap(keysOf)).forEach(k => { if (!used.has(k)) dbDelete(STORE_IMAGES, k).catch(quietErr); });
  const alive = new Set(figureArchive.filter(f => f.id !== figure.id).map(f => f.id));
  const list = galleryIndex(), keep = [];
  list.forEach(g => {
    if (!(g.figs || []).includes(figure.id)) { keep.push(g); return; }
    const rest = g.figs.filter(id => alive.has(id));
    if (rest.length) { keep.push(Object.assign({}, g, { figs: rest })); return; }
    if (!used.has(g.key)) { dbDelete(STORE_IMAGES, g.key).catch(quietErr); dbDelete(STORE_IMAGES, g.key + '_t').catch(quietErr); }
  });
  saveGalleryIndex(keep);
}

// 5.44: Bilder von Figuren, die VOR 5.43 gelöscht wurden, nachträglich entfernen (Tils Wunsch). Läuft einmal je App-Start von selbst.
// Gelöscht wird nur, was sicher zu einer gelöschten Figur gehört: Die Kennung der Figur steckt im Bildnamen bzw. im Galerie-Eintrag.
// Alles andere bleibt - auch Bilder, die irgendwo noch benutzt werden (Geschichten, andere Figuren), und alles aus den letzten zwei Tagen.
const leftover = { done: false, busy: false };
async function cleanDeletedFigureImages() {
  // Archiv frisch aus dem Speicher dazu: der Abgleich schreibt dort Figuren vom anderen Gerät hinein, bevor die App neu lädt
  let stored = null; try { stored = JSON.parse(localStorage.getItem('companion_figureArchive') || 'null'); } catch (e) { quietErr(e); }
  if (!Array.isArray(stored) || !stored.length || !figureArchive.length) return { skipped: true, n: 0 };
  const alive = new Set(figureArchive.concat(stored).map(f => f && f.id).filter(Boolean));
  const old = t => t > 0 && Date.now() - t > 2 * 86400000;
  let ref = '';
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k !== 'companion_gallery' && !k.startsWith('syncmeta_')) ref += localStorage.getItem(k) + '\n'; }
  ref += JSON.stringify(await dbAll(STORE_STORIES));   // geht das Lesen schief, wird nichts gelöscht
  ref += JSON.stringify(characters);
  const used = k => ref.includes(k);
  const keys = new Set(await dbKeys(STORE_IMAGES)), drop = [];
  let room = 150;   // je Start höchstens so viele - der Rest folgt beim nächsten Mal (die Löschliste des Abgleichs ist begrenzt)
  const keep = [];
  galleryIndex().forEach(g => {
    const figs = g.figs || [], rest = figs.filter(id => alive.has(id));
    if (!figs.length || rest.length === figs.length || !old(g.t)) { keep.push(g); return; }
    if (rest.length) { keep.push(Object.assign({}, g, { figs: rest })); return; }
    if (used(g.key) || room < 2) { keep.push(g); return; }
    drop.push(g.key, g.key + '_t'); room -= 2;
  });
  for (const k of keys) {
    if (room <= 0) break;
    const m = /^img_(fig_[0-9a-z]+_\d+)_/.exec(String(k)), t = /(\d{13})$/.exec(String(k));
    if (!m || alive.has(m[1]) || !t || !old(+t[1]) || used(k)) continue;
    drop.push(k); room--;
  }
  const hit = drop.filter(k => keys.has(k));
  saveGalleryIndex(keep);
  for (const k of hit) await dbDelete(STORE_IMAGES, k);
  if (hit.length) logEvent('msg', { role: 'system', text: `Speicher: ${hit.length} Bilder gelöschter Figuren entfernt.` });
  return { n: hit.length };
}
async function leftoverTick() {
  if (leftover.done || leftover.busy || inSession()) return;
  // Mit Geräte-Abgleich erst, wenn er in dieser Sitzung durch ist - sonst fehlt hier vielleicht nur eine neue Figur vom anderen Gerät
  if (syncOn() && (!sync.lastAt || sync.busy || sync.pendingReload)) return;
  leftover.busy = true;
  try { const r = await cleanDeletedFigureImages(); leftover.done = true; if (r.n) showToast(`🗑 ${r.n} Bilder gelöschter Figuren entfernt`); }
  catch (e) { quietErr(e); } finally { leftover.busy = false; }
}
setInterval(() => { leftoverTick().catch(quietErr); }, 30000);

// Shows the stored original. Falls back to the thumbnail when there is no full
// version - older characters from before this existed still have one.
async function showFullImage(c) {
  const url = await loadFullImage(c.imageKey) || c.image;
  if (!url) { addMsg('system', 'Für diese Figur ist kein Bild hinterlegt.'); return; }

  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed; inset:0; background:rgba(10,10,16,0.94); z-index:2200; '
    + 'display:flex; align-items:center; justify-content:center; padding:20px;';
  const img = document.createElement('img');
  img.src = url;
  img.style.cssText = 'max-width:100%; max-height:100%; border-radius:12px;';
  overlay.appendChild(img);
  overlay.onclick = () => {
    overlay.remove();
    if (url.startsWith('blob:')) URL.revokeObjectURL(url);
  };
  document.body.appendChild(overlay);
}

function characterImage(name) {
  const found = (typeof characters !== 'undefined')
    ? characters.find(c => c.name === name)
    : null;
  return found && found.image ? found.image : '';
}

// Editing used to work on the cast, so opening a figure quietly added it to the
// scene - which is why half the list ended up outlined. A figure being edited
// is now a copy of its own: looking at it changes nothing about who is playing.
let editingChar = null;

function editList() {
  return editingChar ? [editingChar] : [];
}

// Writes the edit back to the archive and, if that figure happens to be in the
// cast, refreshes the cast copy so the change takes effect immediately.
// Der Ich-Schalter wurde hier früher ausdrücklich verworfen ("keepUser") - er
// ließ sich dadurch für eine mitspielende Figur überhaupt nicht umstellen.
function syncCastFromEdit(c) {
  const index = characters.findIndex(x => x.figureId === c.figureId);
  if (index < 0) return;
  characters[index] = JSON.parse(JSON.stringify(c));
  if (c.isUser) keepSingleUser(c.figureId);
  saveCharacters();
}

function renderCharacters() {
  els.charList.innerHTML = '';
  editList().forEach((c, index) => {
    const card = document.createElement('div');
    card.className = 'char-card' + (c.isUser ? ' is-user' : '');

    const head = document.createElement('div');
    head.className = 'char-head';

    const avatar = document.createElement(c.image ? 'img' : 'div');
    avatar.className = 'char-avatar' + (c.image ? '' : ' empty');
    if (c.image) avatar.src = c.image;
    else avatar.textContent = (c.name || '?').trim().charAt(0).toUpperCase() || '?';
    // Eigene Fotos als Profilbild gibt es nicht mehr - Profilbilder entstehen
    // nur noch über "✨ Bild". Ein Tipp aufs Bild vergrößert es.
    if (c.image) {
      avatar.style.cursor = 'zoom-in';
      avatar.title = 'Vergrößern';
      avatar.onclick = async () => {
        const full = c.imageKey ? await loadFullImage(c.imageKey).catch(() => null) : null;
        openImageViewer(full || c.image);
      };
    }
    head.appendChild(avatar);

    const genImg = document.createElement('button');
    genImg.className = 'char-del';
    genImg.textContent = '✨ Bild';
    genImg.title = 'Profilbild passend zur Figur erzeugen lassen';
    genImg.onclick = () => generateCharacterImage(c, genImg);
    head.appendChild(genImg);

    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.value = c.name;
    nameInput.placeholder = 'Name der Figur';
    nameInput.oninput = () => { c.name = nameInput.value; };
    head.appendChild(nameInput);

    // A switch, not a one-way label: marking the wrong figure as yourself used
    // to be impossible to undo.
    const meToggle = document.createElement('button');
    meToggle.className = 'char-del';
    meToggle.textContent = c.isUser ? '✓ Das bin ich' : 'Das bin ich';
    if (c.isUser) meToggle.style.cssText = 'border-color:var(--accent-dim); color:var(--accent);';
    meToggle.onclick = () => {
      c.isUser = !c.isUser;
      // Wer ich bin, gehört zur Figur - also sofort ins Archiv, nicht erst beim
      // Sichern. Sonst ginge das Merkmal verloren, sobald die Figur woanders
      // geöffnet wird.
      storeCharacterVersion(c, false);
      if (c.isUser) demoteOtherUserFigures(c.figureId);
      syncCastFromEdit(c);
      if (figuresOpen) renderFigureList();
      renderCharacters();
    };
    head.appendChild(meToggle);

    if (c.image) {
      const viewImg = document.createElement('button');
      viewImg.className = 'char-del';
      viewImg.textContent = '🔍';
      viewImg.title = 'Bild in voller Größe ansehen';
      viewImg.onclick = () => showFullImage(c);
      head.appendChild(viewImg);

      const clearImg = document.createElement('button');
      clearImg.className = 'char-del';
      clearImg.textContent = 'Bild weg';
      clearImg.onclick = () => {
        // 5.41: Die Datei selbst bleibt - ältere Versionen oder das Stamm-Bild zeigen oft auf dasselbe Bild, und vor „Sichern" ist noch nichts entschieden
        delete c.image;
        delete c.imageKey;
        saveCharacters();
        renderCharacters();
      };
      head.appendChild(clearImg);
    }

    const del = document.createElement('button');
    del.className = 'char-del';
    del.textContent = 'Entfernen';
    del.onclick = () => {
      if (!confirm(`${c.name} endgültig aus dem Archiv löschen? Alle Versionen gehen verloren, dazu ihre Porträts und die Galerie-Bilder, auf denen sonst niemand ist.`)) return;
      const gone = getFigure(c.figureId);
      forgetIntro(c.figureId);
      figureArchive = figureArchive.filter(f => f.id !== c.figureId);
      characters = characters.filter(x => x.figureId !== c.figureId);
      saveArchive();
      saveCharacters();
      try { dropFigureImages(gone); } catch (e) { quietErr(e); }
      editingChar = null;
      if (editorSheet) closeEditorSheet(null, true);
      els.figureEditor.style.display = 'none';
      renderFigureList();
    };
    head.appendChild(del);
    card.appendChild(head);

    TRAIT_GROUPS.forEach(group => {
      const wrap = document.createElement('div');
      wrap.className = 'trait-group';
      const title = document.createElement('span');
      title.textContent = group.label;
      wrap.appendChild(title);
      const grid = document.createElement('div');
      grid.className = 'trait-grid';
      group.traits.forEach(([id, text]) => {
        const label = document.createElement('label');
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.checked = c.traits.includes(id);
        box.onchange = () => {
          if (box.checked) { if (!c.traits.includes(id)) c.traits.push(id); }
          else c.traits = c.traits.filter(t => t !== id);
        };
        label.appendChild(box);
        label.appendChild(document.createTextNode(text));
        grid.appendChild(label);
      });
      wrap.appendChild(grid);
      card.appendChild(wrap);
    });

    const narratorLabel = document.createElement('label');
    narratorLabel.style.cssText = 'display:flex; align-items:center; gap:8px; font-weight:normal; margin-top:12px;';
    const narratorBox = document.createElement('input');
    narratorBox.type = 'checkbox';
    narratorBox.style.width = 'auto';
    narratorBox.checked = !!c.isNarrator;
    narratorBox.onchange = () => { c.isNarrator = narratorBox.checked; };
    narratorLabel.appendChild(narratorBox);
    narratorLabel.appendChild(document.createTextNode('Ist eine Erzählerstimme'));
    card.appendChild(narratorLabel);

    const emoLabel = document.createElement('label');
    emoLabel.style.cssText = 'display:flex; align-items:center; gap:8px; font-weight:normal; margin-top:8px;';
    const emoBox = document.createElement('input');
    emoBox.type = 'checkbox';
    emoBox.style.width = 'auto';
    emoBox.checked = !!c.emotional;
    emoBox.onchange = () => { c.emotional = emoBox.checked; };
    emoLabel.appendChild(emoBox);
    emoLabel.appendChild(document.createTextNode('Spricht emotional (lacht, seufzt, atmet)'));
    card.appendChild(emoLabel);
    const emoHint = document.createElement('p');
    emoHint.className = 'hint';
    emoHint.textContent = 'Nutzt für diese Figur das ElevenLabs-Modell v3 - lebendiger, aber etwas unvorhersehbarer.';
    card.appendChild(emoHint);

    const genderLabel = document.createElement('label');
    genderLabel.textContent = 'Geschlecht';
    card.appendChild(genderLabel);
    const genderSelect = document.createElement('select');
    GENDERS.forEach(([value, text]) => {
      const opt = document.createElement('option');
      opt.value = value;
      opt.textContent = text;
      genderSelect.appendChild(opt);
    });
    genderSelect.value = c.gender || 'offen';
    genderSelect.onchange = () => { c.gender = genderSelect.value; };
    card.appendChild(genderSelect);

    const lookLabel = document.createElement('label');
    lookLabel.textContent = 'Aussehen';
    card.appendChild(lookLabel);
    const lookArea = document.createElement('textarea');
    lookArea.value = c.appearance || '';
    lookArea.style.minHeight = '150px';
    lookArea.placeholder = 'Alter: 29\nHaare: kupferrot, schulterlang, gewellt\nGesicht: oval, grüne Augen, volle Lippen, Sommersprossen\nHaut: hell, kleines Tattoo am Handgelenk\nStatur: 172 cm, schlank, sportlich\nKörper: ...\nKleidung: ...\nAuffällig: ...';
    lookArea.oninput = () => { c.appearance = lookArea.value; };
    card.appendChild(lookArea);

    // Für Figuren, die noch mit ein, zwei Sätzen beschrieben sind: das Modell
    // arbeitet das Vorhandene nach dem festen Schema aus, ohne etwas davon zu
    // ändern. Landet nur im Feld - festgehalten wird es wie alles andere mit
    // Sichern.
    if (!c.isNarrator) {
      const expandBtn = document.createElement('button');
      expandBtn.className = 'btn-secondary';
      expandBtn.type = 'button';
      const fromPic = () => !!c.imageKey;
      const label = () => fromPic() ? '🖼️ Aussehen aus Profilbild ableiten' : '✨ Aussehen ausarbeiten';
      expandBtn.textContent = label();
      expandBtn.style.marginTop = '6px';
      expandBtn.onclick = async () => {
        if (fromPic()) {
          if ((c.appearance || '').trim() && !confirm('Das Aussehen wird aus dem Profilbild neu geschrieben - nur, was auf dem Bild zu sehen ist (Kleidung und Größe bleiben, wenn das Bild sie nicht zeigt). Das Profilbild wird zum Stamm-Bild: alle weiteren Bilder entstehen als Abwandlung davon.\n\nWeiter?')) return;
          expandBtn.disabled = true; expandBtn.textContent = 'Schaue mir das Bild an …';
          try {
            await applyLookFromPortrait(c);
            lookArea.value = c.appearance;
            addMsg('system', `${c.name}: Aussehen aus dem Profilbild abgeleitet. Mit Sichern festhalten.`);
          } catch (err) { addMsg('system', 'Ableiten fehlgeschlagen: ' + err.message); }
          finally { expandBtn.disabled = false; expandBtn.textContent = label(); }
          return;
        }
        const provider = localStorage.getItem('companion_llmProvider') || 'venice';
        expandBtn.disabled = true;
        expandBtn.textContent = 'Arbeite aus...';
        try {
          const raw = await callProvider(provider,
            `Arbeite das Aussehen dieser Figur für ein Rollenspiel zwischen Erwachsenen aus.

Figur: ${c.name}${c.gender && c.gender !== 'offen' ? ', Geschlecht: ' + GENDER_TEXT[c.gender] : ''}
Bisheriges Aussehen: ${(c.appearance || '').trim() || '(noch keines)'}
Wesen: ${(c.notes || '').slice(0, 600)}

Alles, was im bisherigen Aussehen steht, bleibt genau so - du ergänzt nur, was fehlt, passend zum Wesen der Figur.

${APPEARANCE_SCHEMA}

Antworte NUR mit JSON: {"appearance": "..."}`,
            [{ role: 'user', content: 'Gib das ausgearbeitete Aussehen als JSON zurück.' }],
            0.7, taskBudget('draft', 1500), { task: 'draft' });
          const data = extractJson(raw);
          const text = String((data && data.appearance) || '').replace(/\\n/g, '\n').trim().slice(0, APPEARANCE_MAX);
          if (!text) throw new Error('Die Antwort war leer.');
          c.appearance = text;
          lookArea.value = text;
          addMsg('system', `${c.name}: Aussehen ausgearbeitet. Mit Sichern festhalten.`);
        } catch (err) {
          addMsg('system', 'Aussehen ausarbeiten fehlgeschlagen: ' + err.message);
        } finally {
          expandBtn.disabled = false;
          expandBtn.textContent = label();
        }
      };
      card.appendChild(expandBtn);
      // Ich-Figur: eigenes Foto als Profilbild - daraus wird dein Aussehen
      if (c.isUser) {
        const meBtn = document.createElement('button');
        meBtn.className = 'btn-secondary'; meBtn.type = 'button';
        meBtn.textContent = '📷 Mein Aussehen aus einem Foto von mir';
        meBtn.style.marginTop = '6px';
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.style.display = 'none';
        meBtn.onclick = () => inp.click();
        inp.onchange = async () => {
          const file = inp.files && inp.files[0]; inp.value = '';
          if (!file) return;
          if (!c.gender || c.gender === 'offen') { c.gender = 'maennlich'; addMsg('system', 'Geschlecht deiner Ich-Figur auf „männlich" gesetzt - sonst malen Bildmodelle gern Frauen.'); }
          meBtn.disabled = true; meBtn.textContent = 'Lese dein Foto …';
          try {
            const full = await readImageFile(file, 1600);
            c.image = await downscaleDataUrl(full, 512);
            c.imageKey = await storeFullImage((c.figureId || c.id) + '_me_' + Date.now(), full);
            await applyLookFromPortrait(c);
            lookArea.value = c.appearance;
            storeCharacterVersion(c, false); syncCastFromEdit(c);
            addMsg('system', 'Dein Foto ist jetzt dein Profilbild und Stamm-Bild; dein Aussehen wurde daraus beschrieben. Das Foto bleibt nur in dieser App auf deinem Gerät.');
            renderCharacters();
          } catch (e) { addMsg('system', 'Foto ging nicht: ' + e.message); }
          finally { meBtn.disabled = false; meBtn.textContent = '📷 Mein Aussehen aus einem Foto von mir'; }
        };
        card.appendChild(meBtn); card.appendChild(inp);
      }
    }
    const lookHint = document.createElement('p');
    lookHint.className = 'hint';
    lookHint.textContent = 'Hält das Porträt über mehrere Versuche gleich und gibt der Erzählung etwas Festes, statt das Aussehen jedes Mal neu zu erfinden.';
    card.appendChild(lookHint);

    const notesLabel = document.createElement('label');
    notesLabel.textContent = 'Ergänzung in eigenen Worten';
    card.appendChild(notesLabel);
    const notes = document.createElement('textarea');
    notes.value = c.notes || '';
    notes.style.minHeight = '70px';
    notes.oninput = () => { c.notes = notes.value; };
    card.appendChild(notes);

    if (c.isUser) {
      const usLabel = document.createElement('label');
      usLabel.textContent = 'So sollen die Figuren mit mir reden';
      card.appendChild(usLabel);
      const us = document.createElement('textarea');
      us.value = c.userStyle || '';
      us.style.minHeight = '90px';
      us.placeholder = 'Wortwahl, Deutlichkeit, Ton - gilt, wenn dieses Ich in der Besetzung ist. Leer: die allgemeine Vorgabe.';
      us.oninput = () => { c.userStyle = us.value; };
      card.appendChild(us);

      // Gehört zum Ich, nicht zu einer Version - sofort gesichert.
      if (c.figureId) {
        const pmLabel = document.createElement('label');
        pmLabel.textContent = 'Gedächtnis - was die Figuren über dieses Ich wissen';
        card.appendChild(pmLabel);
        const pm = document.createElement('textarea');
        pm.value = sharedProfile(c.figureId);
        pm.style.minHeight = '90px';
        pm.placeholder = 'Leer. Füllt sich, wenn du mit diesem Ich im Gespräch auf „Erinnern" tippst. Du kannst hier auch selbst etwas eintragen oder streichen.';
        pm.oninput = () => setSharedProfile(pm.value, c.figureId);
        card.appendChild(pm);
      }
    }

    const styleLabel = document.createElement('label');
    styleLabel.textContent = 'Tonfall - Beispielzeilen in deinen Worten';
    card.appendChild(styleLabel);
    const styleArea = document.createElement('textarea');
    styleArea.value = c.styleExamples || '';
    styleArea.style.minHeight = '90px';
    styleArea.placeholder = 'Zwei bis vier Zeilen genau so, wie diese Figur klingen soll. Die KI nimmt sie als Vorlage für Wortwahl und Detailgrad.';
    styleArea.oninput = () => { c.styleExamples = styleArea.value; };
    card.appendChild(styleArea);

    if (!c.isUser && !c.isNarrator) {
      // Bild-Merkmale laufen unsichtbar mit - das Aussehen-Feld ist maßgeblich.
    }

    if (!c.isUser) {
      const sigLabel = document.createElement('label');
      sigLabel.textContent = 'Markenzeichen (Signature Move)';
      card.appendChild(sigLabel);
      const sigArea = document.createElement('textarea');
      sigArea.value = c.signature || '';
      sigArea.style.minHeight = '60px';
      sigArea.placeholder = 'Etwas, woran man sie sofort erkennt: eine typische Bewegung, ein Satz, eine Geste. Z. B. „Hält oben inne, zählt leise bis drei und stößt dann dreimal hart nach unten."';
      sigArea.oninput = () => { c.signature = sigArea.value; };
      card.appendChild(sigArea);
      const sigBtn = document.createElement('button'); sigBtn.type = 'button'; sigBtn.className = 'btn-secondary'; sigBtn.style.cssText = 'margin:6px 0 4px; height:40px; padding:0 14px; width:auto;'; sigBtn.textContent = '💋 Neues Markenzeichen';
      const smLabel = document.createElement('label'); smLabel.textContent = 'Markenzeichen am Gerät'; 
      const smArea = document.createElement('textarea'); smArea.value = c.sigMotion || ''; smArea.style.minHeight = '48px'; smArea.style.fontSize = '13px';
      smArea.placeholder = 'Ihre Signatur-Bewegung, z. B. „zu 980 in 2s | halten 1,5s | stoßen 100-980@150 2s | pendeln 600-950@40 4s" - oder unten ableiten lassen';
      const smOk = document.createElement('div'); smOk.className = 'hint'; smOk.style.margin = '2px 0 0';
      const smCheck = () => { const st = parseSigMotion(smArea.value); smOk.textContent = !smArea.value.trim() ? 'Leer - die KI wählt dann frei passend zum Markenzeichen.' : st ? `✓ gültig · ${st.length} Schritte · ${(st.reduce((t, x) => t + (x.ms || 0), 0) / 1000).toFixed(1)} s` : '✗ so nicht lesbar - Schritte mit | trennen, zusammen 1,5-45 s'; };
      smArea.oninput = () => { c.sigMotion = smArea.value; smCheck(); }; smCheck();
      sigBtn.onclick = async () => { sigBtn.disabled = true; sigBtn.textContent = '💋 Denke mir eins aus …'; try { const r = await freshSignature(c, otherSignatures(c.figureId)); c.signature = r.signature; sigArea.value = r.signature; c.sigMotion = r.motion; c.sigWords = r.words || ''; smArea.value = r.motion; smCheck(); } catch (e) { addMsg('system', 'Markenzeichen ging nicht: ' + e.message); } sigBtn.disabled = false; sigBtn.textContent = '💋 Neues Markenzeichen'; };
      card.appendChild(sigBtn);
      card.appendChild(smLabel); card.appendChild(smArea); card.appendChild(smOk);
      const smRow = document.createElement('div'); smRow.style.cssText = 'display:flex; gap:8px; margin:6px 0 4px; flex-wrap:wrap;';
      const smTest = document.createElement('button'); smTest.type = 'button'; smTest.className = 'btn-secondary'; smTest.style.cssText = 'height:40px; padding:0 14px; width:auto;'; smTest.textContent = '▶ Am Gerät spüren'; smTest.onclick = () => playSigMotion(c);
      const smGen = document.createElement('button'); smGen.type = 'button'; smGen.className = 'btn-secondary'; smGen.style.cssText = 'height:40px; padding:0 14px; width:auto;'; smGen.textContent = '🎛️ Aus Markenzeichen ableiten';
      smGen.onclick = async () => { if (!(c.signature || '').trim()) { showToast('Erst ein Markenzeichen eintragen', true); return; } smGen.disabled = true; smGen.textContent = '🎛️ …'; try { const m = await sigMotionFor(c); c.sigMotion = m; c.sigWords = sigMotionFor.lastWords || ''; smArea.value = m; smCheck(); } catch (e) { addMsg('system', 'Bewegung ableiten ging nicht: ' + e.message); } smGen.disabled = false; smGen.textContent = '🎛️ Aus Markenzeichen ableiten'; };
      smRow.appendChild(smTest); smRow.appendChild(smGen); card.appendChild(smRow);
      if (localStorage.getItem('companion_toyPrefs') === '1') {
        const tyLabel = document.createElement('label'); tyLabel.textContent = 'Spielzeug-Wunsch'; card.appendChild(tyLabel);
        const tySel = document.createElement('select'); tySel.innerHTML = '<option value="">egal</option><option value="g1">nur Gerät 1 (Stroker)</option><option value="g2">nur Gerät 2</option><option value="beide">beides gleichzeitig</option><option value="edge">den Edge (Prostata)</option><option value="g1edge">Stroker + Edge zusammen</option>'; tySel.value = c.toyPref || ''; tySel.onchange = () => { c.toyPref = tySel.value; }; card.appendChild(tySel);
        const tyIn = document.createElement('input'); tyIn.type = 'text'; tyIn.placeholder = 'Optional: welches Spielzeug genau (z. B. Prostata-Vibrator, Plug, viel Öl …)'; tyIn.value = c.toyWish || ''; tyIn.style.marginTop = '6px'; tyIn.oninput = () => { c.toyWish = tyIn.value; }; card.appendChild(tyIn);
      }
      const dsLabel = document.createElement('label');
      dsLabel.textContent = 'Handschrift am Gerät';
      card.appendChild(dsLabel);
      const dsArea = document.createElement('textarea');
      dsArea.value = c.deviceStyle || '';
      dsArea.style.minHeight = '56px';
      dsArea.placeholder = 'Leer = automatisch aus ihren Eigenschaften: ' + deviceStyleAuto(c);
      dsArea.oninput = () => { c.deviceStyle = dsArea.value; };
      card.appendChild(dsArea);
      const coreLabel = document.createElement('label');
      coreLabel.textContent = 'Charakterkern';
      card.appendChild(coreLabel);
      const coreArea = document.createElement('textarea');
      coreArea.value = c.core || '';
      coreArea.style.minHeight = '110px';
      coreArea.placeholder = 'Motiv, Eigenheiten, Sprechweise, was sie von dir will, wie sie die Geschichte lenkt, wiederkehrende Motive, innere Spannung - oder unten „Charakter schärfen".';
      coreArea.oninput = () => { c.core = coreArea.value; };
      card.appendChild(coreArea);
      const shBtn = document.createElement('button'); shBtn.type = 'button'; shBtn.className = 'btn-secondary'; shBtn.style.marginTop = '6px'; shBtn.textContent = '✨ Charakter schärfen';
      shBtn.onclick = async () => { shBtn.disabled = true; shBtn.textContent = '✨ Denke mir ihren Kern aus …'; try { const core = await sharpenCharacter(c); if (core) { c.core = core; coreArea.value = core; } } catch (e) { addMsg('system', 'Charakter schärfen ging nicht: ' + e.message); } shBtn.disabled = false; shBtn.textContent = '✨ Charakter schärfen'; };
      card.appendChild(shBtn);
      if (c.figureId) { const rlBtn = document.createElement('button'); rlBtn.type = 'button'; rlBtn.className = 'btn-secondary'; rlBtn.style.cssText = 'margin:6px 0 0 8px;'; rlBtn.textContent = '💞 Beziehungen'; rlBtn.onclick = () => openRelations(c.figureId); card.appendChild(rlBtn); }
    }

    // Das Gedächtnis gehört zur Figur, nicht zu einer Version: überarbeitet man
    // ihr Aussehen, soll sie deshalb nicht vergessen, was sie erlebt hat. Es
    // wird sofort gesichert und nicht erst mit "Sichern".
    if (c.figureId && !c.isUser && !c.isNarrator) {
      const memLabel = document.createElement('label');
      memLabel.textContent = 'Gedächtnis - was sie erlebt hat und wen sie kennt';
      card.appendChild(memLabel);
      const memArea = document.createElement('textarea');
      memArea.value = figureMemory(c.figureId);
      memArea.style.minHeight = '90px';
      memArea.placeholder = 'Leer. Füllt sich, wenn du im Gespräch auf „Erinnern" tippst. Du kannst hier korrigieren oder streichen.';
      memArea.oninput = () => setFigureMemory(c.figureId, memArea.value);
      card.appendChild(memArea);
    }

    const lengthLabel = document.createElement('label');
    lengthLabel.textContent = 'Länge der Antworten';
    card.appendChild(lengthLabel);
    const lengthSelect = document.createElement('select');
    [['kurz', 'Kurz - knappe Schlagabtausche'], ['mittel', 'Mittel'],
     ['lang', 'Lang - ausgeschriebene Szenen'], ['sehrlang', 'Sehr lang - wie in einem Buch']]
      .forEach(([value, text]) => {
        const opt = document.createElement('option');
        opt.value = value;
        opt.textContent = text;
        lengthSelect.appendChild(opt);
      });
    lengthSelect.value = c.replyLength || 'mittel';
    lengthSelect.onchange = () => { c.replyLength = lengthSelect.value; };
    card.appendChild(lengthSelect);

    const tempLabel = document.createElement('label');
    const tempValue = document.createElement('span');
    tempValue.textContent = (typeof c.temperature === 'number' ? c.temperature : 0.8).toFixed(2);
    tempLabel.textContent = 'Kreativität: ';
    tempLabel.appendChild(tempValue);
    card.appendChild(tempLabel);
    const tempSlider = document.createElement('input');
    tempSlider.type = 'range';
    tempSlider.min = '0.1'; tempSlider.max = '1.3'; tempSlider.step = '0.05';
    tempSlider.value = typeof c.temperature === 'number' ? c.temperature : 0.8;
    tempSlider.oninput = () => {
      c.temperature = parseFloat(tempSlider.value);
      tempValue.textContent = c.temperature.toFixed(2);
    };
    card.appendChild(tempSlider);
    const tempHint = document.createElement('p');
    tempHint.className = 'hint';
    tempHint.textContent = 'Länge und Kreativität wirken nicht einzeln: eine Antwort entsteht in einem Aufruf, in dem alle Figuren sprechen. Die App nimmt die größte eingestellte Länge und den Mittelwert der Kreativität aller Mitspielenden.';
    card.appendChild(tempHint);

    const voiceLabel = document.createElement('label');
    voiceLabel.textContent = 'Stimme (Android)';
    card.appendChild(voiceLabel);
    const voiceSel = document.createElement('select');
    fillVoiceOptions(voiceSel, c.voice, 'browser');
    voiceSel.onchange = () => { c.voice = voiceSel.value; };
    card.appendChild(voiceSel);

    const elevenLabel = document.createElement('label');
    elevenLabel.textContent = 'Stimme (ElevenLabs)';
    card.appendChild(elevenLabel);
    const elevenSel = document.createElement('select');
    fillVoiceOptions(elevenSel, c.elevenVoice, 'eleven');
    elevenSel.onchange = () => { c.elevenVoice = elevenSel.value; };
    card.appendChild(elevenSel);
    if (!c.isUser) {
      const pickBtn = document.createElement('button');
      pickBtn.type = 'button';
      pickBtn.className = 'btn-secondary';
      pickBtn.textContent = '🎲 Passende Stimme wählen lassen';
      pickBtn.style.marginTop = '6px';
      pickBtn.onclick = () => suggestVoiceForFigure(c, pickBtn, (id) => {
        fillVoiceOptions(elevenSel, id, 'eleven');
        elevenSel.value = id;
      });
      card.appendChild(pickBtn);
    }
    const previewRow = document.createElement('div');
    previewRow.className = 'btn-row';
    previewRow.appendChild(makePreviewButton(() => elevenSel.value));
    const emotionBtn = document.createElement('button');
    emotionBtn.type = 'button';
    emotionBtn.className = 'btn-secondary';
    emotionBtn.textContent = '▶ Mit Gefühl';
    emotionBtn.style.cssText = 'font-size:13px; padding:9px 12px;';
    emotionBtn.onclick = () => previewVoiceEmotional(elevenSel.value);
    previewRow.appendChild(emotionBtn);
    card.appendChild(previewRow);

    if (!c.isUser) {
      const vdLabel = document.createElement('label');
      vdLabel.textContent = 'Stimme - Beschreibung (für „Eigene Stimme entwerfen")';
      card.appendChild(vdLabel);
      const vdArea = document.createElement('textarea');
      vdArea.value = c.voiceDescription || '';
      vdArea.style.minHeight = '70px';
      vdArea.placeholder = 'Englisch, z.B.: A warm, slightly husky adult woman around 30, calm and playful, speaks German with a light French accent.';
      vdArea.oninput = () => { c.voiceDescription = vdArea.value; };
      card.appendChild(vdArea);
      voiceAreaFor.set(c, vdArea);
    }

    // Eine eigene Stimme, passend zur Figur - statt der nächstbesten aus der
    // Bibliothek. Drei Hörproben, du wählst eine, sie landet dauerhaft in deinem
    // ElevenLabs-Konto und ist sofort der Figur zugewiesen.
    if (!c.isUser) {
      const designBtn = document.createElement('button');
      designBtn.type = 'button';
      designBtn.className = 'btn-secondary';
      designBtn.textContent = '🎙 Eigene Stimme entwerfen';
      designBtn.style.marginTop = '6px';
      designBtn.onclick = () => designVoiceForFigure(c, designBtn, (voiceId) => {
        fillVoiceOptions(elevenSel, voiceId, 'eleven');
        elevenSel.value = voiceId;
      });
      card.appendChild(designBtn);

      if (c.figureId) {
        const introBtn = document.createElement('button');
        introBtn.type = 'button';
        introBtn.className = 'btn-secondary';
        introBtn.textContent = '↻ Vorstellung neu aufnehmen';
        introBtn.style.marginTop = '6px';
        introBtn.title = 'Die aufbewahrte Vorstellung ersetzen - etwa nach geänderten Notizen';
        introBtn.onclick = () => introduceFigure(c, c.figureId, introBtn, true);
        card.appendChild(introBtn);
      }
    }

    const pitchLabel = document.createElement('label');
    const pitchVal = document.createElement('span');
    pitchVal.textContent = c.pitch;
    pitchLabel.textContent = 'Tonhöhe: ';
    pitchLabel.appendChild(pitchVal);
    card.appendChild(pitchLabel);
    const pitch = document.createElement('input');
    pitch.type = 'range'; pitch.min = '0.5'; pitch.max = '2'; pitch.step = '0.1'; pitch.value = c.pitch;
    pitch.oninput = () => { c.pitch = parseFloat(pitch.value); pitchVal.textContent = pitch.value; };
    card.appendChild(pitch);

    const rateLabel = document.createElement('label');
    const rateVal = document.createElement('span');
    rateVal.textContent = c.rate;
    rateLabel.textContent = 'Sprechtempo: ';
    rateLabel.appendChild(rateVal);
    card.appendChild(rateLabel);
    const rate = document.createElement('input');
    rate.type = 'range'; rate.min = '0.5'; rate.max = '1.5'; rate.step = '0.05'; rate.value = c.rate;
    rate.oninput = () => { c.rate = parseFloat(rate.value); rateVal.textContent = rate.value; };
    card.appendChild(rate);

    // Version handling sits at the bottom of the card, separated by a line: it
    // is about the figure's history rather than about how it behaves, and
    // mixing the two invites saving by accident.
    const figure = getFigure(c.figureId);
    const versionRow = document.createElement('div');
    versionRow.className = 'version-row';

    if (figure && figure.versions.length) {
      const versionSelect = document.createElement('select');
      figure.versions.forEach(version => {
        const opt = document.createElement('option');
        opt.value = version.v;
        const date = version.created ? new Date(version.created).toLocaleDateString('de-DE') : '';
        opt.textContent = `Version ${version.v}${date ? ' - ' + date : ''}`;
        versionSelect.appendChild(opt);
      });
      versionSelect.value = c.version || latestVersion(figure).v;
      versionSelect.onchange = () => {
        const replacement = characterFromVersion(figure, parseInt(versionSelect.value, 10), c.isUser);
        if (!replacement) return;
        editingChar = replacement;
        renderCharacters();
      };
      versionRow.appendChild(versionSelect);
    } else {
      const note = document.createElement('span');
      note.style.cssText = 'flex:1; font-size:12.5px; color:var(--text-dim);';
      note.textContent = 'Noch nicht im Archiv';
      versionRow.appendChild(note);
    }

    const saveVersion = document.createElement('button');
    saveVersion.className = 'btn-secondary';
    saveVersion.textContent = 'Sichern';
    saveVersion.title = 'Die aktuelle Version im Archiv überschreiben';
    saveVersion.onclick = () => {
      try { ageGuard(c); } catch (e) { addMsg('system', e.message); return; }
      storeCharacterVersion(c, false);
      syncCastFromEdit(c);
      renderCharacters();
      if (figuresOpen) renderFigureList();
      addMsg('system', `${c.name}: Version ${c.version} überschrieben.`);
      autoDeriveAfterSave(c);
      newFigureSaved(c.figureId);
      if (editorSheet) closeEditorSheet(c.figureId);
    };
    versionRow.appendChild(saveVersion);

    const newVersion = document.createElement('button');
    newVersion.className = 'btn-secondary';
    newVersion.textContent = '+ Version';
    newVersion.title = 'Als neue Version sichern, die alte bleibt erhalten';
    newVersion.onclick = () => {
      try { ageGuard(c); } catch (e) { addMsg('system', e.message); return; }
      const version = storeCharacterVersion(c, true);
      syncCastFromEdit(c);
      renderCharacters();
      if (figuresOpen) renderFigureList();
      addMsg('system', `${c.name}: als Version ${version.v} gesichert, die vorherige bleibt erhalten.`);
      autoDeriveAfterSave(c);
      newFigureSaved(c.figureId);
      if (editorSheet) closeEditorSheet(c.figureId);
    };
    versionRow.appendChild(newVersion);

    card.appendChild(versionRow);

    els.charList.appendChild(card);
  });
}


// Writing a scene and two matching figures by hand is the slowest part of
// trying out an idea. This turns a single sentence into a full draft - which is
// explicitly a draft: everything lands in the normal fields and stays editable,
// because a generated character is a starting point, not a verdict.
function buildSceneDraftPrompt(idea) {
  const traitList = TRAIT_GROUPS
    .map(g => `${g.label}: ` + g.traits.map(([id, text]) => `"${id}" (${text})`).join(', '))
    .join('\n');
  const device = (localStorage.getItem('companion_device1Desc') || '').trim();

  // The voice catalogue carries labels - gender, age, accent, intended use -
  // and often a description. That is enough for the model to match a voice to a
  // temperament, which beats picking one at random and renaming it later.
  const voiceOptions = voiceCatalog();

  const voiceBlock = voiceOptions
    ? `\nVerfügbare Stimmen - wähle für jede Figur eine, die zu Geschlecht, Alter und Wesen passt, und gib ihren Namen exakt so in "voiceName" an. Nimm für die Figuren deutlich verschiedene Stimmen und bevorzuge solche, die noch nicht vergeben sind:\n${voiceOptions}\n`
    : '';

  return `Du entwirfst eine Szene mit Figuren für ein Rollenspiel zwischen mir und zwei erwachsenen Figuren. Meine Vorgabe ist knapp; mach daraus einen brauchbaren Entwurf, den ich anschließend selbst noch anpasse.

Meine Vorgabe: ${idea}

${device ? `Zum Zusammenhang - das angesteuerte Gerät: ${device.slice(0, 500)}\n` : ''}
Liefere:
1. Eine Szenenbeschreibung: Ort mit ein paar sinnlichen Einzelheiten (Licht, Geräusch, Geruch), das Verhältnis der Figuren zueinander, die Ausgangslage und die Richtung des Verlaufs. Schreib ausdrücklich dazu, dass der Ort nicht gewechselt wird. Vier kurze Absätze.
2. Genau drei Figuren: zwei eigenständige Figuren und mich. Meine Figur bekommt "isUser": true, heißt "Ich" und ist knapp und zurückhaltend angelegt. Die beiden anderen müssen deutlich gegensätzliche Temperamente haben - eine, die führt, und eine, die drängt oder beobachtet -, sonst klingen sie im Gespräch gleich.

Für jede Figur wählst du Eigenschaften NUR aus dieser Liste, als Kennungen:
${traitList}

Wähle nur Eigenschaften, die wirklich passen - gern auch nur wenige oder aus manchen Gruppen gar keine. Sie sind nur eine grobe Richtung; was die Figur einzigartig macht, gehört in "notes" und in die Beispielzeilen. Schreibe nur die Kennungen in Anführungszeichen, genau wie oben - ohne Umlaute, ohne den erklärenden Text.
${voiceBlock}

Dazu je ein Feld "gender" mit einem dieser Werte: ${GENDERS.map(([v]) => `"${v}"`).join(', ')}, ein Feld "appearance" (siehe unten), ein Feld "styleExamples" mit drei bis vier Beispielzeilen, die genau so klingen, wie diese Figur reden würde, ein Feld "replyLength" ("kurz", "mittel", "lang" oder "sehrlang"), ein Feld "temperature" zwischen 0.3 und 1.0 (niedrig: beherrscht, hoch: sprunghaft) und ein Feld "emotional" (true, wenn die Figur hörbar lacht, seufzt und atmet).

${APPEARANCE_SCHEMA}

${VOICE_SCHEMA}

Dazu je ein Feld "notes" mit fünf bis acht Sätzen: Wesen, etwas Hintergrund, wie die Figur spricht, wie sie sich verhält, wie sie zu den anderen und zu mir steht. Und "pitch" und "rate" als Zahlen zwischen 0.8 und 1.2 - setz die Werte der beiden Figuren spürbar auseinander, damit man sie beim Zuhören unterscheidet.

${FIGURE_RULES}
Die Regeln gelten für die beiden eigenständigen Figuren, nicht für mich.
Vorhandene Figuren (Name und grobe Art - die neuen sollen sich deutlich davon abheben und anders heißen): ${rvOthersBrief('')}

Antworte AUSSCHLIESSLICH mit diesem JSON, ohne Markdown, beginnend mit "{" und endend mit "}":
{"scene": "...", "characters": [{"name": "...", "isUser": false, "gender": "...", "appearance": "...", "voiceDescription": "...", "traits": ["..."], "notes": "...", "styleExamples": "...", "replyLength": "mittel", "temperature": 0.8, "emotional": true, "pitch": 1.0, "rate": 1.0, "voiceName": "..."}]}`;
}

// A generated draft goes straight into the app's own data structures, so it has
// to be checked rather than trusted: unknown trait ids would silently vanish
// from the checkboxes, and a missing user figure would break the ensemble mode.
// The cast check insists on at least two figures and exactly one "me", which is
// right for a whole cast and wrong for a single one. Reusing it for one figure
// meant every generated figure was rejected before it was ever looked at.
// Das Modell schreibt das Geschlecht gern als "männlich", "female" oder
// "Frau" - bisher wurde alles außer der exakten Kennung zu "offen gelassen".
// Jetzt wird es erkannt, und fehlt es ganz, aus Vorgabe, Aussehen und Notizen
// geschlossen ("Kriegerin", "sie", "weibliches Wesen").
function normalizeGender(raw, ...texts) {
  const g = String(raw || '').toLowerCase().trim();
  if (/^(w|f|weiblich|female|frau|woman|feminin)/.test(g)) return 'weiblich';
  if (/^(m|männlich|maennlich|male|mann|man|maskulin)/.test(g)) return 'maennlich';
  if (/^(d|divers|nicht.?binär|non.?binary|nonbinary)/.test(g)) return 'divers';
  const all = ' ' + texts.map(t => String(t || '')).join(' ').toLowerCase() + ' ';
  const fem = (all.match(/\b(weiblich\w*|frau|woman|female|sie|ihr|ihre|ihren|brüste|\w{3,}in)\b/g) || []).length;
  const mal = (all.match(/\b(männlich\w*|mann|man|male|er|sein|seine|seinen)\b/g) || []).length;
  if (fem > mal * 1.5 && fem >= 2) return 'weiblich';
  if (mal > fem * 1.5 && mal >= 2) return 'maennlich';
  return 'offen';
}

// Fehlt einer Eigenschaftsgruppe etwas, wird aus den übrigen Angaben ergänzt,
// statt die Gruppe leer zu lassen.


function sanitizeSingleCharacter(draft) {
  const valid = new Set(Object.keys(TRAIT_TEXT));
  const clamp = (v, lo, hi, fallback) => {
    const n = Number(v);
    return isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fallback;
  };
  const d = draft && typeof draft === 'object' ? draft : {};

  return {
    id: 'gen' + Date.now(),
    name: String(d.name || 'Neue Figur').slice(0, 24),
    isUser: false,
    isNarrator: false,
    traits: matchTraits(d.traits, d.name),
    notes: String(d.notes || '').slice(0, 2500),
    gender: GENDER_TEXT[d.gender] ? d.gender : normalizeGender(d.gender, d.appearance, d.notes),
    appearance: String(d.appearance || '').slice(0, APPEARANCE_MAX),
    voiceDescription: String(d.voiceDescription || '').slice(0, 800),
    userStyle: String(d.userStyle || '').slice(0, 1500),
    // Everything the model was asked for is taken over, with the same clamping
    // as the manual fields - a draft that ignores the bounds must not be able
    // to set values the sliders could never produce.
    emotional: d.emotional === undefined ? true : !!d.emotional,
    styleExamples: String(d.styleExamples || '').slice(0, 1200),
    replyLength: LENGTH_ORDER.includes(d.replyLength) ? d.replyLength : 'mittel',
    temperature: clamp(d.temperature, 0.1, 1.3, 0.8),
    pitch: clamp(d.pitch, 0.5, 2, 1.0),
    rate: clamp(d.rate, 0.5, 1.5, 1.0),
    voice: '',
    elevenVoice: matchVoiceName(d.voiceName, d.name),
  };
}

function sanitizeDraftCharacters(list) {
  const valid = new Set(Object.keys(TRAIT_TEXT));
  const clamp = (v, lo, hi, fallback) => {
    const n = Number(v);
    return isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fallback;
  };

  const out = (Array.isArray(list) ? list : []).slice(0, 6).map((c, i) => ({
    id: 'gen' + Date.now() + '_' + i,
    name: String(c.name || 'Figur ' + (i + 1)).slice(0, 24),
    isUser: !!c.isUser,
    traits: matchTraits(c.traits, c.name),
    notes: String(c.notes || '').slice(0, 2500),
    gender: GENDER_TEXT[c.gender] ? c.gender : normalizeGender(c.gender, c.appearance, c.notes),
    appearance: String(c.appearance || '').slice(0, APPEARANCE_MAX),
    voiceDescription: String(c.voiceDescription || '').slice(0, 800),
    emotional: c.emotional === undefined ? true : !!c.emotional,
    styleExamples: String(c.styleExamples || '').slice(0, 1200),
    signature: String(c.signature || '').slice(0, 500),
    deviceStyle: String(c.deviceStyle || '').slice(0, 500),
    sigMotion: String(c.sigMotion || '').slice(0, 500),
    sigWords: String(c.sigWords || '').slice(0, 600),
    toyPref: ['', 'g1', 'g2', 'beide', 'edge', 'g1edge'].includes(c.toyPref) ? c.toyPref : '',
    toyWish: String(c.toyWish || '').slice(0, 120),
    core: String(c.core || '').slice(0, 2000),
    replyLength: LENGTH_ORDER.includes(c.replyLength) ? c.replyLength : 'mittel',
    temperature: clamp(c.temperature, 0.1, 1.3, 0.8),
    pitch: clamp(c.pitch, 0.5, 2, 1.0),
    rate: clamp(c.rate, 0.5, 1.5, 1.0),
    voice: '',
    // A name is matched back to an id; anything the model invented simply
    // resolves to nothing and leaves the voice unset rather than breaking.
    elevenVoice: matchVoiceName(c.voiceName, c.name),
  }));

  if (out.length < 2) throw new Error('Der Entwurf enthielt zu wenige Figuren.');
  if (!out.some(c => c.isUser)) out[out.length - 1].isUser = true;
  // Exactly one figure may be me; extras are demoted rather than rejected.
  let seen = false;
  out.forEach(c => {
    if (c.isUser && seen) c.isUser = false;
    if (c.isUser) seen = true;
  });
  return out;
}

// ---------- Figures page ----------
// The archive is a list first and an editor second. Seeing every figure as a
// row with a face and one line of description is how you actually recognise
// them; the full set of checkboxes only matters once you have picked one.
function figureGist(version) {
  const traits = TRAIT_GROUPS
    .flatMap(g => g.traits.filter(([id]) => (version.traits || []).includes(id)).map(([, text]) => text))
    .slice(0, 3).join(', ');
  const gender = version.gender && version.gender !== 'offen' ? GENDER_TEXT[version.gender] + ' · ' : '';
  return gender + (traits || 'keine Eigenschaften gewählt');
}

// A short spoken line in the figure's own voice - far quicker for telling two
// similar-sounding voices apart than reading their settings.
// ---------- Vorstellung einer Figur ----------
// Früher spielte ▶ nur die Musterstimme von ElevenLabs ab - ein fremder Satz,
// der mit der Figur nichts zu tun hatte. Jetzt stellt sie sich selbst vor, in
// ihrem Ton, mit Gefühl, wenn sie emotional spricht. Erzeugt wird das genau
// einmal und bei der Figur aufbewahrt. Neu entsteht es nur, wenn sich Name,
// Version, Stimme oder "spricht emotional" ändern - oder auf Wunsch.
const INTRO_PREFIX = 'intro_';

function loadIntroMap() {
  try { return JSON.parse(localStorage.getItem('companion_figureIntros') || '{}') || {}; }
  catch (e) { return {}; }
}
function saveIntroMap(map) { safeSet('companion_figureIntros', JSON.stringify(map)); }

// 5.50: tp = woraus der TEXT entsteht (Charakter), fp = dazu die Stimme. Vorher galt jede neue Version als veraltet - auch wenn sich
// nur das Bild geändert hatte - und die Vorstellung wurde noch einmal bezahlt. „i3" steht für die gesprochene Fassung mit Markenzeichen mittendrin (5.52).
function introTags(v) { return (localStorage.getItem('companion_ttsSource') || 'browser') === 'elevenlabs' && isV3(elevenModelFor(v.emotional)); }   // kann das Stimmmodell lachen, atmen, stöhnen?
function introTp(v) { const t = [v.name, v.notes, v.core, v.signature, v.styleExamples, v.sigMotion].map(x => String(x || '').trim()).join('|'); let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return 'i3|' + (introTags(v) ? 1 : 0) + '|' + h; }
function introFingerprint(v) {
  const source = localStorage.getItem('companion_ttsSource') || 'browser';
  return [source, source === 'elevenlabs' ? (v.elevenVoice || '') : (v.voice || ''), introTp(v)].join('|');
}
// 5.55/5.56: Text einer älteren Fassung (Kommentar zu früh, zu lang) und noch nie vertont: neu schreiben kostet fast nichts. Fertige Aufnahmen bleiben.
const INTRO_FASSUNG = 4, INTRO_MAX = 1000;   // 3 = kürzer (5.56), 4 = Kommentar folgt dem Ablauf (5.57)
function introAlt(m) { return !!m && !m.fp && (m.w || 0) < INTRO_FASSUNG; }
function introStale(f) { const v = latestVersion(f), m = loadIntroMap()[f.id]; return !!v && !v.isUser && !v.isNarrator && !!((v.notes || '').trim() || (v.core || '').trim()) && (!m || m.tp !== introTp(v) || introAlt(m)); }
// Nur den Text schreiben (günstig). Vertont wird er einmal beim ersten Anhören; die alte Aufnahme fällt dann weg.
async function writeIntro(f) {
  const v = latestVersion(f), text = await introText(v), m = loadIntroMap();
  m[f.id] = { fp: '', tp: introTp(v), text, w: INTRO_FASSUNG }; saveIntroMap(m); await dbDelete(STORE_AUDIO, INTRO_PREFIX + f.id).catch(quietErr);
  return text;
}
// 5.52: „|||" im Text ist die Stelle, ab der sie ihr Markenzeichen kommentiert - davor stellt sie sich normal vor
const INTRO_ANSAGE = /los geht'?s|jetzt spürst du|spür(?:e|st)? (?:es )?jetzt|bist du bereit|mein markenzeichen|und jetzt[.: …]*$/i;
function introParts(text) {
  const raw = String(text || ''), i = raw.indexOf('|||'), clean = raw.replace(/\s*\|\|\|\s*/g, ' ').trim(), len = t => stripAudioTags(t).length + 10 * (t.match(/\[[^\]]+\]/g) || []).length, n = len(clean) || 1;   // ein Laut zählt etwa 0,7 s
  const frac = i >= 0 ? Math.max(0.1, Math.min(0.8, len(raw.slice(0, i)) / n)) : 0.35;   // ältere Aufnahmen ohne Marke: nach gut einem Drittel
  return { clean, frac, tail: i >= 0 ? raw.slice(i + 3).replace(/\|\|\|/g, ' ').trim() : clean, ms: Math.max(4000, n * 68) };
}
async function introText(v) {
  let best = '';
  for (let k = 0; k < 2; k++) {
    let t = String(await callProvider(localStorage.getItem('companion_llmProvider') || 'venice', buildIntroRequest(v) + (k ? '\nWICHTIG: Sag die Bewegung NICHT an, setze genau einmal ||| und sprich danach noch mindestens ein Drittel des Textes weiter. Höchstens 800 Zeichen insgesamt.' : ''), [{ role: 'user', content: 'Stell dich vor.' }], 0.95, taskBudget('chat', 1100), { persona: true, task: 'chat', wofuer: `Vorstellung ${v.name}` }) || '').trim().replace(/^["'„“]+|["'“”]+$/g, '');
    const lang = t.length > INTRO_MAX; if (lang) t = trimCutReply(t.slice(0, INTRO_MAX));   // zu lang: einmal kürzer erbitten, erst dann abschneiden - sonst fehlt ihr Schlusssatz
    if (t.length < 40) continue;
    if (!best || (t.includes('|||') && !(lang && k))) best = t;
    const P = introParts(t); if (!lang && (!parseSigMotion(v.sigMotion) || (t.includes('|||') && P.tail.length > P.clean.length * 0.25 && !INTRO_ANSAGE.test(t)))) return t;
  }
  if (!best) throw new Error('keine brauchbare Vorstellung');
  return best;
}
// Text und Aufnahme bereitstellen: Vorhandenes und Aktuelles kostet nichts, sonst wird einmal geschrieben und vertont und dann aufbewahrt.
// Dieselbe Figur wird nie zweimal gleichzeitig erzeugt (Vorbereiten im Hintergrund und Hingewischt).
const introBusy = new Map();
function introReady(v, id, force) {
  if (id && !force && introBusy.has(id)) return introBusy.get(id);
  const p = introMake(v, id, force).finally(() => { if (introBusy.get(id) === p) introBusy.delete(id); }); if (id) introBusy.set(id, p); return p;
}
async function introMake(v, id, force) {
  const eleven = (localStorage.getItem('companion_ttsSource') || 'browser') === 'elevenlabs' && v.elevenVoice && apiKeyFor('companion_elevenKey'), fp = introFingerprint(v), tp = introTp(v), old = id ? loadIntroMap()[id] : null;
  const ton = () => eleven && id ? dbGet(STORE_AUDIO, INTRO_PREFIX + id).catch(() => null) : null;
  const put = x => { if (!id) return; const m = loadIntroMap(); m[id] = x; saveIntroMap(m); };
  if (!force && old && old.text && old.fp === fp) { const blob = await ton(); if (!eleven || blob) return { text: old.text, blob }; }
  const alter = ageIssue(v); if (alter) throw new Error(alter);
  let text = !force && old && old.tp === tp && !introAlt(old) ? old.text : '';
  if (!text) {
    try { text = await introText(v); } catch (e) { const blob = old && old.text ? await ton() : null; if (blob) return { text: old.text, blob }; if (force || !old || !old.text || old.tp !== tp) throw e; text = old.text; }   // lieber die alte Vorstellung als keine
    put({ fp: '', tp, text, w: INTRO_FASSUNG }); if (id) await dbDelete(STORE_AUDIO, INTRO_PREFIX + id).catch(quietErr);
    logEvent('msg', { role: 'system', text: `Vorstellung von ${v.name} geschrieben: ${text}` });
  }
  let blob = null;
  if (eleven) { blob = await elevenIntroAudio(introParts(text).clean, v); if (id) await dbPut(STORE_AUDIO, INTRO_PREFIX + id, blob); }
  put({ fp, tp, text, w: INTRO_FASSUNG });
  return { text, blob };
}

async function forgetIntro(figureId) {
  const map = loadIntroMap();
  if (map[figureId]) { delete map[figureId]; saveIntroMap(map); }
  await dbDelete(STORE_AUDIO, INTRO_PREFIX + figureId).catch(quietErr);
}

function buildIntroRequest(v) {
  const traits = TRAIT_GROUPS.flatMap(g => g.traits.filter(([id]) => (v.traits || []).includes(id)).map(([, t]) => t)).join(', ');
  const sig = (v.signature || '').trim(), steps = sig && parseSigMotion(v.sigMotion);
  // Damit nicht alle gleich anfangen: jede bekommt fest ihren eigenen Einstieg
  const E = ['mit einem Geständnis', 'mitten in einer Situation, als wäre ich schon bei dir', 'mit einer frechen Frage an mich', 'mit einer Warnung vor dir', 'mit einem Versprechen', 'mit etwas, das dir an mir auffällt', 'mit einem Geheimnis, das sonst niemand kennt', 'mit einem Laut oder einer Pause, bevor das erste Wort kommt', 'mit etwas, das andere immer falsch über dich denken', 'mit dem, was du gerade tust oder anhast'];
  const einstieg = E[[...String(v.name || '')].reduce((t, x) => t + x.charCodeAt(0), 0) % E.length];
  return `Du bist ${v.name}. Das hier ist dein gesprochenes Profil in einer sehr freizügigen Dating-App für Erwachsene: kein Text zum Lesen, sondern deine Stimme an meinem Ohr. Ich wische gerade durch - und du willst Eindruck hinterlassen und mich verführen, auf DEINE Art. Danach weiß ich, wer du bist und wie es mit dir wäre.

Wer du bist: ${cleanNotes(v.notes, v.name).notes.slice(0, 2500)}
Wesen: ${traits || '-'}
${(v.core || '').trim() ? 'Dein Kern: ' + String(v.core).replace(/\s*\n\s*/g, ' | ').slice(0, 1600) + '\n' : ''}So sprichst du: ${String(v.styleExamples || '').slice(0, 400)}
${sig ? 'Dein Markenzeichen: ' + sig.slice(0, 400) + '\n' : ''}${steps ? `Was ich dabei spüre (eine Runde dauert ${Math.round(steps.reduce((t, x) => t + (x.ms || 0), 0) / 1000)} s, dann von vorn): ` + sigMotionHuman(steps).slice(0, 700) + '\n' : ''}
600 bis 800 Zeichen insgesamt (eher kurz und dicht als vollständig), frei gesprochen. Beginne ${einstieg} - nicht mit „Hallo, ich bin". Dein Name fällt irgendwo nebenbei.
Darin steckt, in deiner Reihenfolge und nie als Aufzählung: etwas Greifbares aus deinem Leben; was dich antreibt und der Widerspruch in dir; was dich anmacht und welche Spielart ich mit dir bekomme; wie du mich behandeln würdest und was du von mir willst; etwas Persönliches, das man sich merkt.
${steps ? `Setze genau EINMAL das Zeichen ||| nach etwa der Hälfte. Dein Markenzeichen läuft an mir vom ersten Wort an. VOR dem Zeichen stellst du dich ganz normal vor, erzählst ruhig und verlierst kein Wort über die Bewegung, ohne Stöhnen. NACH dem Zeichen gehst du darauf ein. Du sagst es NICHT an (kein „los", kein „jetzt spürst du", kein „bist du bereit"), sondern man hört dir einfach an: Du tust es wirklich, während du weitersprichst. Dein Atem, deine Laute und halbe Sätze mischen sich hinein, passend zu dem, was ich gerade spüre; du reagierst darauf, wie es sich für dich anfühlt, genießt es auf deine Art und verrätst dabei noch mehr über dich und deine Vorlieben. Es steigert sich zum Ende hin.
Genau am Zeichen ||| beginnt die Runde wieder bei 0 s. Du sprichst etwa 15 Zeichen pro Sekunde, Laute und Pausen brauchen auch Zeit. Geh deshalb in der Reihenfolge des Ablaufs darauf ein: Orte und Richtungen (tief, Mitte, Spitze, hinauf, hinunter, Stillstand, schneller) nennst du nur, wenn sie zu diesem Zeitpunkt wirklich dran sind. Bist du unsicher, sag, wie es sich anfühlt, statt wo es ist. Nenne nie Sekunden.` : sig ? 'Im letzten Drittel tust du dein Markenzeichen mit mir, in der Gegenwart, und sprichst dabei weiter.' : 'Im letzten Drittel zeigst du mir, was dir gefällt, und sprichst dabei weiter.'}
Der Schluss bleibt hängen: ein Satz, der nur von dir kommen kann und nach dem ich nicht weiterwischen will.
${introTags(v) ? 'Audio-Tags in eckigen Klammern gehören dazu, etwa vier bis sechs, die meisten im zweiten Teil und so, wie DU klingst: [lacht leise], [kichert], [seufzt], [flüstert], [haucht], [atmet tief], [atmet schwer], [keucht], [stöhnt leise], [stöhnt]. Dazu ausgeschriebene Laute wie „mmh" oder „ahh", wo sie natürlich kommen.' : 'Keine Klammern, keine Regieanweisungen - Laute schreibst du aus („mmh", „ahh").'}
Alle sind erwachsen und wollen es. Keine Anführungszeichen, keine Erklärung - nur der gesprochene Text.`;
}

async function elevenIntroAudio(text, v) {
  const key = apiKeyFor('companion_elevenKey');
  const modelId = elevenModelFor(v.emotional);
  const voiceSettings = isV3(modelId)
    ? { stability: 0.5, similarity_boost: 0.75 }
    : { stability: 0.5, similarity_boost: 0.75 };
  const res = await fetchWithRetry(`https://api.elevenlabs.io/v1/text-to-speech/${v.elevenVoice}`, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, model_id: modelId, voice_settings: voiceSettings }),
  });
  if (!res.ok && convFailed(modelId, res.status, await errorDetail(res), v.elevenVoice)) return elevenIntroAudio(text, v);
  if (!res.ok) {
    let detail = '';
    try { const b = await res.json(); detail = b?.detail?.message || JSON.stringify(b).slice(0, 200); } catch (e) { quietErr(e); }
    throw new Error('ElevenLabs ' + res.status + (detail ? ': ' + detail : ''));
  }
  return res.blob();
}

function speakWithBrowser(text, v) {
  return new Promise((resolve) => {
    const utter = new SpeechSynthesisUtterance(stripAudioTags(text));
    utter.lang = (localStorage.getItem('companion_lang') === 'en') ? 'en-US' : 'de-DE';
    utter.pitch = typeof v.pitch === 'number' ? v.pitch : 1;
    utter.rate = typeof v.rate === 'number' ? v.rate : 1;
    if (v.voice) {
      const match = speechSynthesis.getVoices().find(x => x.name === v.voice);
      if (match) utter.voice = match;
    }
    utter.onend = resolve;
    utter.onerror = resolve;
    speechSynthesis.speak(utter);
  });
}

// v: die Figurenversion (Name, Stimme, Notizen ...), figureId: wo abgelegt wird.
// 5.57: Ihr Markenzeichen startet mit ihrer Stimme und wiederholt sich, bis sie ausgeredet hat. Der Einstieg ist so gewählt, dass es genau dann
// wieder von vorn beginnt, wenn sie es kommentiert (Marke ||| im Text) - sonst sprach sie von einer Stelle, die gerade gar nicht dran war.
// immer: auch bei ausgeschaltetem Häkchen (▶ gedrückt). audio: ihre Aufnahme, ohne (Browser-Stimme) wird geschätzt. ab: Text beginnt gleich bei der Marke.
function introMotion(v, figureId, my, text, audio, immer, ab) {
  if (localStorage.getItem('companion_swipeSig') === '0' || (!immer && localStorage.getItem('companion_swipeSigAuto') === '0') || !parseSigMotion(v.sigMotion)) return;
  const P = introParts(text), go = bis => { if (my === introSeq) playSigMoment(v, figureId, { quiet: true, noWords: true, endlos: true, bis }).catch(quietErr); };
  if (!audio) { go(ab ? 0 : P.ms * P.frac); return; }
  audio.addEventListener('playing', () => { const d = isFinite(audio.duration) && audio.duration > 0 ? audio.duration * 1000 : P.ms; go(d * P.frac - audio.currentTime * 1000); }, { once: true });
}
// Jede neue Vorstellung (oder ein Weiterwischen) macht ältere ungültig: eine noch laufende Erzeugung wird dann nur noch
// aufbewahrt, aber nicht mehr abgespielt - sonst sprach sie später über die nächste Figur drüber (zwei Stimmen gleichzeitig)
let introSeq = 0;
async function introduceFigure(v, figureId, button, force) {
  figureId = figureId || v.figureId;
  if (previewAudio) { try { previewAudio.pause(); } catch (e) { quietErr(e); } previewAudio = null; }
  try { stopSigMoment(true); } catch (e) { quietErr(e); }
  speechSynthesis.cancel();
  const myIntro = ++introSeq;
  const label = button ? button.textContent : '';
  if (button) { button.disabled = true; button.textContent = '…'; }
  try {
    const { text, blob } = await introReady(v, figureId, force);
    if (myIntro !== introSeq) return;   // inzwischen weitergewischt: aufbewahrt, aber nicht mehr abgespielt
    if (blob) { const a = previewAudio = new Audio(URL.createObjectURL(blob)); a.onended = () => URL.revokeObjectURL(a.src); introMotion(v, figureId, myIntro, text, a); a.addEventListener('pause', () => { if (myIntro === introSeq) endSigMoment(!a.ended); }); a.play().catch(quietErr); }
    else { introMotion(v, figureId, myIntro, text); speakWithBrowser(introParts(text).clean, v).then(() => { if (myIntro === introSeq) endSigMoment(); }).catch(quietErr); }
  } catch (err) {
    addMsg('system', `Vorstellung von ${v.name} fehlgeschlagen: ${err.message}`);
  } finally {
    if (button) { button.disabled = false; button.textContent = label; }
  }
}

let figureFilterNarrators = false;
// Dritter Reiter: Figuren, die mich darstellen. Mehrere Ichs mit eigenen
// Vorlieben und eigener Ansprache lassen sich so leicht ausprobieren.
let figureFilterMe = false;

function figureModeMatches(v) {
  if (figureFilterMe) return !!v.isUser;
  if (v.isUser) return false;
  return !!v.isNarrator === figureFilterNarrators;
}

function applyFigureModeUi() {
  els.figFilterChars.classList.toggle('active', !figureFilterNarrators && !figureFilterMe);
  els.figFilterNarr.classList.toggle('active', figureFilterNarrators && !figureFilterMe);
  els.figFilterMe.classList.toggle('active', figureFilterMe);
  els.sharedProfileBox.style.display = figureFilterMe ? 'block' : 'none';
  els.figureIdeaLabel.textContent = figureFilterMe ? 'Dich beschreiben und ein Ich erzeugen lassen'
    : figureFilterNarrators ? 'Erzählerstimme beschreiben und erzeugen lassen' : 'Figur beschreiben und erzeugen lassen';
  els.figureIdea.placeholder = figureFilterMe
    ? 'Ein Satz genügt: wie bist du in dieser Variante? Zum Beispiel: ich als ruhiger, zurückhaltender Typ, der gern geführt wird und es sanft mag.'
    : 'Ein Satz genügt: wer ist das, wie ist sie drauf? Zum Beispiel: eine ruhige Heilerin, die wenig sagt und genau hinschaut.';
  els.genFigureInfo.textContent = figureFilterMe
    ? 'Aussehen, Vorlieben und wie die Figuren mit dir reden sollen werden ausgefüllt. Danach kannst du alles ändern.'
    : 'Eigenschaften, Geschlecht, Beschreibung und eine passende Stimme werden automatisch gewählt. Danach kannst du alles ändern.';
  if (!els.genFigureBtn.disabled) els.genFigureBtn.textContent = figureFilterMe ? '✨ Ich erzeugen' : '✨ Figur erzeugen';
}

function renderFigureList() {
  els.figureList.innerHTML = '';
  applyFigureModeUi();
  if (!figureArchive.length) {
    const empty = document.createElement('p');
    empty.className = 'hint';
    empty.textContent = 'Noch keine Figuren angelegt.';
    els.figureList.appendChild(empty);
    return;
  }

  let shown = figureArchive.filter(f => figureModeMatches(latestVersion(f)));
  // Ordnen: nach Name, Wesen, Rolle oder Art - mit Zwischenüberschriften.
  const sortMode = localStorage.getItem('companion_figureSort') || 'standard';
  const groupOf = (v) => {
    if (sortMode === 'art') return v.isUser ? 'Ich' : v.isNarrator ? 'Erzähler' : 'Figuren';
    const gi = sortMode === 'wesen' ? 0 : sortMode === 'rolle' ? 2 : -1;
    if (gi < 0) return '';
    if (v.isNarrator) return 'Erzähler';
    if (v.isUser) return 'Ich';
    const g = TRAIT_GROUPS[gi];
    const hit = g.traits.find(([id]) => (v.traits || []).includes(id));
    return hit ? hit[1] : 'ohne Angabe';
  };
  // Vorliebe je Figur: eigener Figurentest, Blindtest ihrer Stimme und wie hoch
  // der Puls im Alltag war, wenn sie sprach.
  let prefOf = null;
  if (sortMode === 'puls') {
    const st = discStore();
    let L = null; try { L = labAnalyze(); } catch (e) { quietErr(e); }
    const m = id => st[id] && st[id].n ? st[id].sum / st[id].n : null;
    prefOf = (f) => {
      const v = latestVersion(f); const parts = [];
      const a = m('fig_' + f.id); if (a != null) parts.push([a, 1]);
      const b = v.elevenVoice ? m('voice_' + v.elevenVoice) : null; if (b != null) parts.push([b, 0.7]);
      const c = L && L.speakers ? (L.speakers.find(x => x.k === v.name) || {}).m : null; if (c != null) parts.push([c, 0.5]);
      if (!parts.length) return null;
      return parts.reduce((s2, [x, w]) => s2 + x * w, 0) / parts.reduce((s2, [, w]) => s2 + w, 0);
    };
    shown = shown.slice().sort((a, b) => (prefOf(b) ?? -99) - (prefOf(a) ?? -99));
  }
  if (sortMode !== 'standard' && sortMode !== 'puls') {
    shown = shown.slice().sort((a, b) => {
      const va = latestVersion(a), vb = latestVersion(b);
      const ga = groupOf(va), gb = groupOf(vb);
      const order = g => g === 'Ich' ? 'zz2' : g === 'Erzähler' ? 'zz1' : g === 'ohne Angabe' ? 'zz0' : g;
      return order(ga).localeCompare(order(gb), 'de') || String(va.name).localeCompare(String(vb.name), 'de');
    });
  }
  let lastGroup = null;
  if (!shown.length) {
    const empty = document.createElement('p');
    empty.className = 'hint';
    empty.textContent = figureFilterMe
      ? 'Noch kein Ich angelegt. Beschreib dich unten in einem Satz und lass eins erzeugen.'
      : figureFilterNarrators
      ? 'Noch keine Erzählerstimme angelegt. Leg eine neue Figur an und setz den Haken „Ist eine Erzählerstimme".'
      : 'Noch keine Figuren angelegt.';
    els.figureList.appendChild(empty);
    return;
  }

  shown.forEach(figure => {
    const version = latestVersion(figure);
    const inCast = characters.some(c => c.figureId === figure.id);
    const grp = sortMode === 'puls' ? (prefOf(figure) == null ? 'noch nicht gemessen' : 'nach Puls-Vorliebe') : groupOf(version);
    if (grp && grp !== lastGroup) {
      const h = document.createElement('div');
      h.textContent = grp;
      h.style.cssText = 'font-size:12px; letter-spacing:0.05em; text-transform:uppercase; color:var(--text-dim, #999); margin:12px 0 4px 2px;';
      els.figureList.appendChild(h);
      lastGroup = grp;
    }

    const row = document.createElement('div');
    row.className = 'figure-row' + (inCast ? ' in-cast' : '');

    const thumb = document.createElement(version.image ? 'img' : 'div');
    thumb.className = 'thumb';
    if (version.image) thumb.src = version.image;
    if (version.image) upgradeImg(thumb, version);
    else thumb.textContent = (version.name || '?').trim().charAt(0).toUpperCase() || '?';
    thumb.style.cursor = 'pointer';
    thumb.title = 'Karte ansehen';
    thumb.onclick = (e) => { e.stopPropagation(); showFigureCard(figure); };
    row.appendChild(thumb);

    const meta = document.createElement('div');
    meta.className = 'meta';
    const who = document.createElement('div');
    who.className = 'who';
    who.textContent = version.name
      + (version.isUser ? '  (das bin ich)' : '')
      + (figure.versions.length > 1 ? `  ·  v${version.v}` : '');
    const gist = document.createElement('div');
    gist.className = 'gist';
    gist.textContent = (inCast ? 'in der Szene · ' : '') + (prefOf && prefOf(figure) != null ? `❤️ ${prefOf(figure) >= 0 ? '+' : ''}${prefOf(figure).toFixed(1)} · ` : '') + figureGist(version);
    if (inCast) gist.style.color = 'var(--accent)';
    meta.appendChild(who);
    meta.appendChild(gist);
    if (!version.isUser && !version.isNarrator) {
      const fs2 = figureStats(figure);
      const sts = document.createElement('div');
      sts.style.cssText = 'display:flex; flex-direction:column; gap:4px; margin-top:8px;';
      sts.innerHTML = statRow('Dominant', fs2.dom, 'var(--accent)') + statRow('Zärtlich', fs2.soft, '#b98fd6') + (fs2.pref != null ? statRow('Puls-Wert', 40 + fs2.pref * 6, 'var(--gold)') : '');
      meta.appendChild(sts);
      const gn = galleryFor(figure.id).length;
      if (gn) { const gb = document.createElement('div'); gb.style.cssText = 'font-size:11px; color:var(--text-dim); margin-top:6px;'; gb.textContent = '🖼 ' + gn + ' in der Galerie'; meta.appendChild(gb); }
      if (fs2.pref != null) { const bd = document.createElement('span'); bd.className = 'fig-badge'; bd.textContent = '❤ ' + (fs2.pref >= 0 ? '+' : '') + fs2.pref.toFixed(1); row.appendChild(bd); }
    }
    meta.style.cursor = 'pointer';
    meta.onclick = () => showFigureCard(figure);
    row.appendChild(meta);

    const play = document.createElement('button');
    play.className = 'act';
    play.textContent = '▶';
    play.title = 'Kurz vorstellen';
    play.onclick = (e) => { e.stopPropagation(); introduceFigure(version, figure.id, play); };
    row.appendChild(play);

    els.figureList.appendChild(row);
  });
}

// Bearbeitet wird eine Kopie, nicht die Besetzung: eine Figur anzusehen ändert
// nichts daran, wer gerade mitspielt. Steht sie schon in der Besetzung, wird
// deren Version geöffnet, sonst die neueste.
// Bearbeiten aus der Figurenkarte: der Editor öffnet sich als eigene Seite
// über allem, „‹ Zurück" (oder Sichern) führt zurück zur Karte - kein Scrollen
// mehr ans Ende der Figurenliste.
let editorSheet = null;
function openEditorSheet(figure) {
  const ed = els.figureEditor;
  if (!editorSheet) editorSheet = { parent: ed.parentNode, next: ed.nextSibling };
  document.body.appendChild(ed);
  ed.classList.add('as-sheet');
  let bar = document.getElementById('feSheetBar');
  if (!bar) { bar = document.createElement('div'); bar.id = 'feSheetBar'; ed.insertBefore(bar, document.getElementById('charList')); }
  bar.innerHTML = `<button type="button" class="btn-secondary" id="feSheetBack" style="width:auto; height:40px; padding:0 14px;">‹ Zurück zur Karte</button><span style="flex:1; font-family:var(--font-display); font-size:17px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc((latestVersion(figure) || {}).name || '')}</span>`;
  bar.style.display = 'flex';
  document.getElementById('feSheetBack').onclick = () => closeEditorSheet(figure.id);
  ed.scrollTop = 0;
}
function closeEditorSheet(figureId, noCard) {
  const ed = els.figureEditor;
  if (!editorSheet) return;
  ed.classList.remove('as-sheet');
  const bar = document.getElementById('feSheetBar'); if (bar) bar.style.display = 'none';
  editorSheet.parent.insertBefore(ed, editorSheet.next);
  editorSheet = null;
  ed.style.display = 'none';
  editingChar = null;
  try { renderFigureList(); } catch (e) { quietErr(e); }
  const f = figureId && getFigure(figureId);
  if (f && !noCard) showFigureCard(f);
}
function openFigureEditor(figure, asSheet) {
  const inCast = characters.find(c => c.figureId === figure.id);
  // Always built from the archive: a cast copy can predate a change - a picture
  // added later, for instance - and editing that copy showed an empty avatar
  // while the list right above it showed the photo.
  editingChar = characterFromVersion(
    figure,
    inCast && inCast.version ? inCast.version : latestVersion(figure).v,
    inCast ? inCast.isUser : undefined
  );
  if (!editingChar) return;
  renderCharacters();
  els.figureEditor.style.display = 'block';
  els.figureEditor.open = true;
  if (asSheet) { openEditorSheet(figure); return; }
  setTimeout(() => els.figureEditor.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
}

els.figFilterChars.onclick = () => { figureFilterNarrators = false; figureFilterMe = false; renderFigureList(); };
els.figFilterNarr.onclick = () => { figureFilterNarrators = true; figureFilterMe = false; renderFigureList(); };
// Erst nach dem vollständigen Laden - die Vorgabe-Konstanten stehen weiter
// unten im Skript; ein früherer Aufruf brach den Start ab.
// → läuft jetzt in js/19-start.js (nach dem Laden aller Teile)
els.figFilterMe.onclick = () => { figureFilterMe = true; figureFilterNarrators = false; renderFigureList(); };

els.newFigureBtn.onclick = () => {
  const fresh = {
    id: 'c' + Date.now(), name: figureFilterMe ? 'Ich' : 'Neue Figur', isUser: figureFilterMe, isNarrator: figureFilterNarrators && !figureFilterMe,
    traits: ['warm'], notes: '', gender: 'offen',
    pitch: 1.0, rate: 1.0, voice: '', elevenVoice: '',
  };
  const figure = addFigureToArchive(fresh);
  saveArchive();
  renderFigureList();
  openFigureEditor(figure);
};

// A single figure from one sentence. Separate from the scene draft on purpose:
// that one replaces the whole cast and the scene, which is the last thing you
// want when you just wanted to add somebody.
// Das Aussehen ist die einzige Quelle, aus der Porträt und Szenenbilder die
// Figur zeichnen. Ein, zwei Sätze reichten nicht: das Bildmodell musste den
// Rest erfinden, und dieselbe Figur sah auf jedem Bild anders aus. Jetzt gibt
// es ein festes Schema in fester Reihenfolge - das Auffälligste zuerst, weil
// Bildmodelle die ersten Wörter am stärksten gewichten.
const APPEARANCE_MAX = 1100;

// Früher wurde aus jedem Fantasiewesen ein Mensch: "Porträtfoto", "echte Haut"
// und "a woman" am Anfang zogen das Bildmodell zuverlässig zum Menschen. Steht
// die Art vorn und ausdrücklich, malt es, was gemeint ist - auch fotorealistisch.
const NONHUMAN_RULE = 'Ist eine Figur kein Mensch (andere Hautfarbe, besondere Ohren, Augen, Hörner, Schwanz, Leuchtmuster oder Ähnliches), gehört das GANZ AN DEN ANFANG und muss unübersehbar benannt sein, etwa "a tall blue-skinned humanoid alien woman with glowing freckles and a long tail" - sonst malt das Bildmodell einen Menschen. Fotorealistisch heißt dann: so, als hätte man dieses Wesen wirklich fotografiert.';
const APPEARANCE_SCHEMA = `"appearance" ist eine ausführliche, bildhafte Beschreibung des Aussehens, 90 bis 160 Wörter, als Stichzeilen in genau dieser Reihenfolge, jede Zeile mit ihrem Kennwort, Zeilen durch \\n getrennt:
Art: "Mensch, Frau" bzw. "Mensch, Mann" - oder bei einem Fantasiewesen die Art MIT Geschlecht in eigenen Worten ("weibliches Dschungelwesen ...") und mit ALLEN nicht-menschlichen Merkmalen: Hautfarbe und -muster, Ohren, Augen, Nase, Hörner, Schwanz, Flügel, Leuchtpunkte, Körpergröße
Typ: das Erscheinungsbild der Herkunft nach, etwa mitteleuropäisch, skandinavisch, osteuropäisch, mediterran, lateinamerikanisch, afrikanisch, arabisch, südasiatisch, ostasiatisch - oder eine Mischung. Wähle bewusst und abwechslungsreich: Fehlt die Angabe, malen manche Bildmodelle (etwa z-image-turbo) standardmäßig ostasiatische Gesichter, und verschiedene Figuren sehen sich dann ähnlich. Bei Fantasiewesen entfällt diese Zeile.
Alter: wie alt die Figur WIRKT, als Zahl - meist junge Erwachsene zwischen 21 und 30, gelegentlich älter, NIEMALS jünger als ${MIN_AGE} - auch nicht, wenn die Vorgabe es nahelegt. Bei Fantasiewesen das scheinbare Alter in Menschenjahren (etwa "wirkt wie 26"); ihr wahres Alter als langlebige Art ("235 Jahre") gehört höchstens in die Notizen, nie in diese Zeile
Haare: Farbe, Länge, Struktur, Frisur
Gesicht: Form, Augenfarbe und -form, Brauen, Nase, Lippen, Haut im Gesicht
Haut: Ton, Besonderheiten wie Sommersprossen, Muttermale, Narben, Tattoos, Piercings - mit Stelle
Statur: Größe in cm, Körperbau, Muskulatur, Schultern
Körper: Figur im Einzelnen - Brust, Taille, Hüfte, Po, Beine, Hände; bei Männern auch Brust- und Körperbehaarung
Kleidung: typischer Stil und was die Figur gewöhnlich trägt, mit Farben und Stoffen
Auffällig: ein, zwei Merkmale, an denen man sie sofort wiedererkennt
Alles konkret und sichtbar - Farben, Formen, Größen -, keine Charakterbeschreibung und keine Vergleiche wie "wie eine Göttin". Eine eigenständige Gestalt in eigenen Worten: keine Namen von Filmen, Serien, Spielen oder Büchern und keine bekannten Figuren - beschreibe stattdessen, wie sie aussieht. Die Figur ist eindeutig erwachsen; keine Merkmale, die sie jünger als erwachsen wirken lassen.`;

// Die Stimme als eigene Beschreibung - damit "Eigene Stimme entwerfen" sofort
// weiß, wonach es suchen soll, und du vorher lesen und ändern kannst.
const VOICE_SCHEMA = `"voiceDescription" beschreibt die Stimme auf Englisch, 2 bis 4 Sätze, für ElevenLabs Voice Design: Geschlecht, ungefähres Alter (erwachsen), Stimmlage, Klangfarbe (etwa warm, rau, hauchig, klar, samtig), Sprechtempo, Stimmung, Ausdruck, Atem. Die Figur spricht Deutsch - aber gern mit Akzent oder Dialekt, wenn er zu ihr passt: ein leichter französischer Akzent, italienische Melodie, russische Härte, schwedischer Singsang, Wiener Schmäh, Schweizer Färbung, bei Fantasiewesen ein fremdartiger, nicht zuzuordnender Klang. Schreib ihn dann ausdrücklich hinein, etwa "speaks German with a light French accent". Nicht jede Figur braucht einen, aber ruhig öfter als selten - das macht die Stimmen unterscheidbar. Ohne Akzent: "speaks German without an accent". Keine Namen realer Personen, keine bekannten Stimmen.
Hat die Figur einen Akzent oder Dialekt, gehört er an DREI Stellen zusammen: (1) in "voiceDescription" - daraus entsteht der Klang; (2) in "notes" ihre Herkunft und Sprachfärbung, etwa "Stammt aus Lyon, streut ab und zu französische Wörter ein wie chéri oder voilà" bzw. "Wienerin, sagt gern oida und leiwand"; (3) in "styleExamples" ein, zwei Zeilen mit so einem Wort. Der Text selbst bleibt dabei normales, richtig geschriebenes Deutsch - KEINE Lautschrift wie "Isch 'abe disch": den Akzent macht die Stimme, eine zweite geschriebene Schicht klingt übertrieben und bringt die Sprachausgabe zum Stolpern. Bei Dialekten gilt dasselbe: einzelne Dialektwörter ja, ganze Sätze in Mundart nein.`;

// Kürzt, ohne mitten im Wort abzubrechen - fürs Gesprächs-Prompt, das nicht bei
// jeder Nachricht die volle Körperbeschreibung braucht.
function appearanceShort(text, max) {
  const t = String(text || '').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const lastBreak = Math.max(cut.lastIndexOf('\n'), cut.lastIndexOf('. '), cut.lastIndexOf(', '));
  return (lastBreak > max * 0.6 ? cut.slice(0, lastBreak) : cut).trim() + ' …';
}

function buildMeDraftPrompt(idea) {
  return `Entwirf eine Figur, die MICH darstellt - den Menschen, der mit den anderen Figuren spricht. Sie spricht nicht selbst; sie beschreibt, wer ich in dieser Variante bin, wie ich aussehe, was ich mag und wie die anderen mit mir umgehen sollen. Erwachsen.

Meine Vorgabe: ${idea}

${APPEARANCE_SCHEMA}

"notes" sind vier bis sechs Sätze: wie ich in dieser Variante bin, was ich mag und was nicht, wie ich auf Nähe, Führung und Tempo reagiere.
"userStyle" sind drei bis fünf Sätze in der Ich-Form an die Figuren: wie sie mit mir reden sollen - Wortwahl, Deutlichkeit, Ton, was sie tun und lassen sollen, gern mit ein, zwei Beispielsätzen.
"gender" ist einer dieser Werte: ${GENDERS.map(([v]) => `"${v}"`).join(', ')}.

Antworte NUR mit JSON:
{"name": "...", "gender": "...", "appearance": "...", "notes": "...", "userStyle": "..."}`;
}

function prefsHint() {
  const P = phantomPrefs(); const parts = [];
  PHANTOM_FIELDS.forEach(d => { const sel = (P[d.k] || []).map(en => (d.opts.find(o => o[0] === en) || [])[1]).filter(Boolean); if (sel.length) parts.push(`${d.label}: ${sel.join(' oder ')}`); });
  return parts.length ? `\n\nVORLIEBEN DES NUTZERS fürs Aussehen (bevorzugt daraus wählen, sofern die Idee nichts anderes vorgibt; abwechslungsreich kombinieren): ${parts.join('; ')}.` : '';
}
function buildFigureDraftPrompt(idea, narr = figureFilterNarrators) {
  const traitList = TRAIT_GROUPS
    .map(g => `${g.label}: ` + g.traits.map(([id, text]) => `"${id}" (${text})`).join(', '))
    .join('\n');
  const voices = voiceCatalog();

  return `Entwirf genau eine Figur für ein Rollenspiel zwischen Erwachsenen${narr ? ' - und zwar eine Erzählerstimme, die beschreibt, was geschieht, statt selbst mitzuspielen' : ''}.

Meine Vorgabe: ${idea}

Wähle Eigenschaften NUR aus dieser Liste, als Kennungen:
${traitList}

Wähle nur Eigenschaften, die wirklich passen - gern auch nur wenige oder aus manchen Gruppen gar keine. Sie sind nur eine grobe Richtung; was die Figur einzigartig macht, gehört in "notes" und in die Beispielzeilen. Schreibe nur die Kennungen in Anführungszeichen, genau wie oben - ohne Umlaute, ohne den erklärenden Text.

"gender" ist einer dieser Werte: ${GENDERS.map(([v]) => `"${v}"`).join(', ')}. Pflicht: Nennt die Vorgabe ein Geschlecht oder ergibt es sich ("Kriegerin", "weibliches Wesen"), trägst du es ein - auch bei Fantasiewesen. "offen" nur, wenn die Vorgabe es ausdrücklich offen lässt.
${APPEARANCE_SCHEMA}
"notes" sind fünf bis zehn Sätze: ihr Wesen, ein wenig Hintergrund, wie sie spricht, wie sie sich verhält, wie sie mit mir umgeht, was sie mag und was nicht.
${VOICE_SCHEMA}
"styleExamples" sind drei bis vier Beispielzeilen, die genau so klingen, wie diese Figur reden würde - als Vorlage für Wortwahl und Detailgrad, mit Zeilenumbrüchen getrennt.
"replyLength" ist einer dieser Werte: "kurz", "mittel", "lang", "sehrlang" - passend dazu, ob die Figur knapp ist oder ausschweifend.
"temperature" ist eine Zahl zwischen 0.3 und 1.0: niedrig für eine beherrschte, gleichmäßige Figur, hoch für eine sprunghafte.
"emotional" ist true, wenn die Figur hörbar lacht, seufzt und atmet, sonst false.
"pitch" und "rate" sind Zahlen zwischen 0.8 und 1.2.
${voices ? `\nWähle eine Stimme, die zu Geschlecht, Alter und Wesen der Figur passt, und gib ihren Namen exakt so in "voiceName" an. Bevorzuge Stimmen, die noch nicht vergeben sind - jede Figur soll unverwechselbar klingen:\n${voices}\n` : ''}
${narr ? '' : '\n' + FIGURE_RULES + '\nVorhandene Figuren (Name und grobe Art - die neue soll sich deutlich davon abheben): ' + rvOthersBrief('') + '\n'}
Antworte AUSSCHLIESSLICH mit diesem JSON, ohne Markdown:
{"name": "...", "gender": "...", "appearance": "...", "voiceDescription": "...", "traits": ["..."], "notes": "...", "styleExamples": "...", "replyLength": "mittel", "temperature": 0.8, "emotional": true, "pitch": 1.0, "rate": 1.0, "voiceName": "..."}`;
}

// Eine Figur aus einer Idee entwerfen (noch nicht gespeichert) - für „✨ Figur erzeugen" und für „🧩 Lücken füllen"
async function draftFigure(idea, asMe, narr) {
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  let draft = null, clean = null, issue = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const extra = attempt === 0 ? '' : `\n\nPFLICHT: Die Figur ist mindestens ${MIN_AGE} Jahre alt und wird durchgehend als erwachsen beschrieben - in Aussehen, Notizen und Beispielzeilen.`;
    const raw = await callProvider(
      provider, (asMe ? buildMeDraftPrompt(idea) : buildFigureDraftPrompt(idea, narr) + prefsHint()) + extra,
      [{ role: 'user', content: 'Gib die Figur als JSON zurück.' }],
      0.8, taskBudget('draft', 4500), { persona: true, task: 'draft' }
    );
    draft = extractJson(raw);
    clean = sanitizeSingleCharacter(draft);
    issue = ageIssue(clean);
    if (!issue) break;
    logEvent('msg', { role: 'system', text: `Entwurf verworfen (${issue}), Versuch ${attempt + 1}.` });
  }
  if (issue) throw new Error(ageErrorText(clean, issue) + ' Bitte die Vorgabe anpassen.');
  clean.isNarrator = asMe ? false : narr;
  if (asMe) {
    clean.isUser = true;
    clean.userStyle = String((draft && draft.userStyle) || '').slice(0, 1500);
    clean.elevenVoice = ''; clean.voice = '';
  }
  if (!clean.gender || clean.gender === 'offen') clean.gender = normalizeGender(draft && draft.gender, idea, clean.appearance, clean.notes);
  return clean;
}
els.genFigureBtn.onclick = async () => {
  const idea = els.figureIdea.value.trim();
  if (!idea) { els.genFigureInfo.textContent = 'Bitte zuerst kurz beschreiben, wer das sein soll.'; return; }

  els.genFigureBtn.disabled = true;
  els.genFigureBtn.textContent = 'Erzeuge...';
  try {
    const asMe = figureFilterMe, clean = await draftFigure(idea, asMe, figureFilterNarrators);
    // Keine automatische Ergänzung leerer Eigenschaftsgruppen mehr: Leer heißt
    // "keine Vorgabe" - die Figur ist dann über ihre Notizen beschrieben. Die
    // Standardwerte machten die Figuren einander nur ähnlicher.

    const figure = addFigureToArchive(clean);
    saveArchive();
    renderFigureList();
    openFigureEditor(figure);
    els.figureIdea.value = '';
    els.genFigureInfo.textContent = asMe ? `${clean.name} erzeugt - schau sie dir an und ändere, was du magst.` : `${clean.name} erzeugt. Profilbild, Charakterkern, Markenzeichen, Stimme und Bilder richtet die App gerade im Hintergrund ein - du musst nichts mehr tun.`;
  } catch (err) {
    els.genFigureInfo.textContent = 'Erzeugen fehlgeschlagen: ' + err.message;
  }
  els.genFigureBtn.disabled = false;
  els.genFigureBtn.textContent = figureFilterMe ? '✨ Ich erzeugen' : '✨ Figur erzeugen';
};

// ======================= 4.53: FIGUREN LERNEN BEWEGUNG =======================
// Jede Figur merkt sich, welche IHRER Bewegungen bei Til ankamen: 🔥/👍, ein deutlicher Pulsanstieg oder ein Satz wie
// „genau so". Gespeichert wird, was das Gerät in dem Moment tat, als sie sprach. Die besten bekommt sie als Erinnerung
// in ihre Beschreibung, und nach einigen neuen Treffern entwickelt sich ihr Markenzeichen am Gerät von selbst weiter.
const FM_KEY = 'companion_figMoves';
function fmLoad() { try { const o = JSON.parse(localStorage.getItem(FM_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
function fmSave(o) { safeSet(FM_KEY, JSON.stringify(o)); }
function fmSpeakerFig() {
  if (!currentSpeaker || Date.now() - currentSpeakerAt > 20000 || currentSpeaker === 'Erzähler') return null;
  const c = characters.find(x => !x.isUser && !x.isNarrator && x.name === currentSpeaker) || characters.find(x => !x.isUser && !x.isNarrator && String(x.name).split(' ')[0] === String(currentSpeaker).split(' ')[0]);
  return c && c.figureId ? c : null;
}
// Bewegung als Schritt in der Marker-Sprache - so kann sie direkt ins Markenzeichen
function fmStepText(st, sec) {
  const verb = st.texture === 'pulse' ? 'stoßen' : st.texture === 'sine' ? 'wiegen' : 'pendeln';
  const tex = ['tremor', 'zitterhub', 'wellenhub', 'accel'].includes(st.texture) ? ' ' + st.texture : '';
  return `${verb} ${st.low}-${st.high}@${st.bpm}${tex} ${sec || 3}s`;
}
function fmNote(src, weight) {
  try {
    if (typeof cpPrivate === 'function' && cpPrivate()) return;   // „Zu zweit" und „Wünsche ansprechen" bleiben privat
    if (!inSession()) return;
    const c = fmSpeakerFig(); if (!c) return;
    const st = device1.getState ? device1.getState() : null;
    if (!st || st.texture === 'stop' || st.texture === 'hold' || !(st.bpm > 0)) return;
    const O = fmLoad(), L = O[c.figureId] || (O[c.figureId] = { moves: [], fresh: 0 });
    const step = { low: Math.round(st.low), high: Math.round(st.high), bpm: Math.round(st.bpm), texture: st.texture };
    const same = L.moves.find(m => m.st.texture === step.texture && Math.abs(m.st.low - step.low) < 80 && Math.abs(m.st.high - step.high) < 80 && Math.abs(m.st.bpm - step.bpm) < 12);
    if (same) { same.w += weight; same.t = Date.now(); same.n = (same.n || 1) + 1; } else L.moves.push({ t: Date.now(), st: step, w: weight, n: 1, src });
    L.moves = L.moves.sort((a, b) => b.w - a.w).slice(0, 12);
    L.fresh = (L.fresh || 0) + 1;
    fmSave(O);
    logEvent('msg', { role: 'system', text: `💃 ${c.name.split(' ')[0]} merkt sich ihre Bewegung (${src}): ${motionInWords(step)}.` });
  } catch (e) { quietErr(e); }
}
function fmTop(figId, n) { const L = fmLoad()[figId]; return L ? L.moves.filter(m => m.w > 0).sort((a, b) => b.w - a.w).slice(0, n || 3) : []; }
function fmPromptText(c) {
  const top = c && c.figureId ? fmTop(c.figureId, 3) : []; if (!top.length) return '';
  return `IHRE BEWEGUNGEN, DIE BEI TIL ANKAMEN (selbst erlebt - greif sie auf, wenn es passt, gern abgewandelt): ${top.map(m => `${motionInWords(m.st)} (Marker etwa <<${fmStepText(m.st)}>>)`).join('; ')}`;
}
// Markenzeichen weiterentwickeln: der längste Hub-Schritt wird durch ihre beliebteste eigene Bewegung ersetzt
function fmEvolve(figId) {
  try {
    const O = fmLoad(), L = O[figId]; if (!L || (L.fresh || 0) < 4) return false;
    const best = fmTop(figId, 1)[0]; if (!best || best.w < 3) return false;
    const f = getFigure(figId), v = f && latestVersion(f); if (!v || !(v.sigMotion || '').trim()) return false;
    const parts = String(v.sigMotion).split('|').map(x => x.trim()).filter(Boolean);
    const want = fmStepText(best.st, 3);
    if (parts.some(p => p === want)) { L.fresh = 0; fmSave(O); return false; }
    let idx = -1, longest = 0;
    parts.forEach((p, i) => { const st = parseMotionStepLoose(p); const ms = st && st.type === 'osc' ? (st.ms || 3000) : st && st.type === 'pattern' ? st.steps.reduce((t, x) => t + (x.ms || 3000), 0) : 0; if (ms > longest) { longest = ms; idx = i; } });
    if (idx < 0) return false;
    const old = parts[idx]; parts[idx] = want;
    const next = parts.join(' | ');
    if (!parseSigMotion(next)) return false;
    v.sigMotion = next; saveArchive();
    characters.forEach(c => { if (c.figureId === figId) c.sigMotion = next; });
    L.fresh = 0; L.evolved = (L.evolved || 0) + 1; fmSave(O);
    logEvent('msg', { role: 'system', text: `💋 Markenzeichen von ${v.name} weiterentwickelt: „${old}" → „${want}" (kam bei dir ${best.n}× gut an).` });
    return true;
  } catch (e) { return false; }
}
function fmEvolveCast() { try { characters.filter(c => !c.isUser && !c.isNarrator && c.figureId).forEach(c => fmEvolve(c.figureId)); } catch (e) { quietErr(e); } }
// Stimme: deutliche Zustimmung im Gespräch zählt wie 👍 bzw. 🔥
const FM_VOICE_FIRE = /(genau so|genauso|perfekt|nicht aufhören|hör nicht auf|oh ja|wahnsinn)/i;
const FM_VOICE_UP = /(das ist gut|das ist schön|gefällt mir|das mag ich|weiter so|so ist gut|ja,? so)/i;
function fmVoice(text) {
  if (privOn()) return; const t = String(text || ''); if (/nicht (gut|schön)|gefällt mir nicht|mag ich nicht/i.test(t)) return;
  const q = '„' + t.slice(0, 30) + '"';
  if (FM_VOICE_FIRE.test(t)) fmNote(q, 2); else if (FM_VOICE_UP.test(t)) fmNote(q, 1);
}
// Puls: deutlicher Anstieg, während eine Figur das Gerät führt (höchstens jede Minute)
const fmHr = { lastAt: 0 };
setInterval(() => {
  try {
    if (!inSession() || Date.now() - fmHr.lastAt < 60000) return;
    const rise = lmHrRise(); if (rise == null || rise < 8) return;
    fmHr.lastAt = Date.now(); fmNote('Puls +' + rise, 1);
  } catch (e) { quietErr(e); }
}, 3000);


// ======================= 4.56: FIGUREN ÜBERARBEITEN =======================
// Neun Regeln, die für jede neue Figur gelten und mit denen „⟳ Alle auf aktuellen Stand" die vorhandenen prüft.
// Erst wird ohne KI geprüft und gezeigt, was bei welcher Figur nicht passt; überarbeitet wird nur, was du abhakst.
const FIGURE_RULES = `REGELN FÜR JEDE FIGUR:
1. Eigener Name: kein Name, den eine andere Figur schon trägt.
2. In den Notizen heißt sie nur bei ihrem eigenen Namen - nie mit dem Namen einer anderen Figur.
3. Aussehen gehört nur ins Feld Aussehen. Die Notizen beschreiben Wesen, Hintergrund, Verhalten, Sprechweise und wie sie mit Til umgeht - keine Haare, Augen, Größe, Kleidung.
4. Notizen: fünf bis zehn Sätze, meist 600 bis 1500 Zeichen - lieber konkret und eigen als kurz. Nur Fließtext, keine Felder wie „Geschlecht:“ oder „Grobe Richtung“.
5. Unverwechselbar: deutlich anders als die vorhandenen Figuren - eigener Antrieb, eigene Sprechweise, eigenes Tempo, eigene Art zu führen oder sich führen zu lassen. Nicht schon wieder „selbstbewusst, ruhig, übernimmt die Führung".
6. Ist sie kein Mensch (Fae, Elfe, Dämonin, Geist …), steht das auch so im Aussehen unter „Art" - nicht „Mensch".
7. Sie hat einen Charakterkern (Motiv, Eigenheiten, Sprechweise, was sie von Til will, Vorlieben, wie sie die Geschichte lenkt, innere Spannung).
8. Ihre Stimme ist noch nicht vergeben - jede Figur klingt anders.
9. Ihr Markenzeichen am Gerät ist ein eigenes Motiv mit Auftakt, Kern und Ausklang (meist 15-25 Sekunden), das aus ihrem Charakter kommt, und fühlt sich lebendig an: nicht nur „zu … | halten", sondern mindestens ein weicher, natürlicher Teil (wiegen, gleiten, abbremsen, brandung, schaukeln, reiten, von_hinten, umschlossen, wechselspiel); magische Wesen nehmen ein übernatürliches Muster (wellenhub, huebchen, wellen_hoch, wellen_runter, schwebung).`;
function rvOthersBrief(skipId) {
  return figureArchive.filter(f => f.id !== skipId).map(f => latestVersion(f)).filter(v => v && !v.isUser && !v.isNarrator)
    .map(v => `${v.name}: ${(v.traits || []).slice(0, 4).map(id => (TRAIT_TEXT[id] || id).split(',')[0]).join(', ')}`).join('; ');
}
const RV_LOOKS = /(^|[.;]\s*)(Aussehen:|Haare:|Augen:|Statur:)|Geschlecht: weiblich\.?\s*Aussehen/i;
// Nur, wenn SIE so genannt wird („eine uralte Fae") - nicht bei „wie eine Fee" oder der Sirene auf dem Feuerwehrauto
const RV_NONHUMAN = /(?<!wie )(?<![\p{L}])(?:ist|als|eine?|die|der|dieser?)\s+(?:[\p{L}-]+\s+){0,3}(?:fae|fee|elfe|elfin|elfenwesen|dämonin|teufelin|nymphe|geisterwesen|dryade)(?![\p{L}])|^(?:fae|elfe|elfin|dämonin|nymphe|dryade)(?![\p{L}])/iu;
// 5.49: Weiche, natürliche Teile eines Markenzeichens; bei magischen Wesen zählt auch Übernatürliches
const SIG_NATURAL = /^(?:muster\s+)?(?:wiegen|gleiten|streichen|streicheln|schwingen|wogen|kreisen|abbremsen|brandung|schaukeln|atem|ebbe_flut|kaskade|tauchen|welle|gelernt|reiten|von_hinten|umschlossen|wechselspiel)(?![\p{L}_])|^(?:pendeln\s*)?\d+\s*-\s*\d+\s*@\s*\d+\s*(?:sine|weich|rund)/iu;
const SIG_MAGIC = /^(?:muster\s+)?(?:wellenhub|huebchen|hübchen|wellen_hoch|wellen_runter|schwebung|uebernatuerlich|unberechenbar|gestalt_)/i;
function rvSigInfo(text, magic) {
  const st = parseSigMotion(text); if (!st) return { ok: false, sec: 0, natural: false };
  const parts = String(text).split('|').map(x => x.trim().toLowerCase());
  return { ok: true, sec: st.reduce((t, x) => t + (x.ms || 0), 0) / 1000, natural: parts.some(p => SIG_NATURAL.test(p) || (magic && SIG_MAGIC.test(p))) };
}
// 5.49: Frühere Überarbeitungen haben der Figur ihren eigenen Steckbrief in die Notizen kopiert („Lin - Geschlecht: weiblich. Aussehen: …. Grobe Richtung (…)").
// Der steht schon in anderen Feldern. Er wird hier ohne KI entfernt - der eigentliche Text bleibt Wort für Wort.
// Rückgabe: { notes, looks } - looks ist das herausgelöste Aussehen, falls das Feld Aussehen leer ist.
const NOTE_LABEL = '(?:Geschlecht|Aussehen|Art|Alter|Haare|Gesicht|Augen|Haut|Statur|Körper|Kleidung|Auffällig)';
function cleanNotes(text, name) {
  const all = String(text || '').trim(); let n = all, looks = '';
  const nm = String(name || '').trim();
  if (nm && n.startsWith(nm)) { const r = n.slice(nm.length).replace(/^\s*[-–:;,]\s*/, ''); if (new RegExp('^' + NOTE_LABEL + ':').test(r)) n = r; }
  for (let k = 0; k < 14; k++) {
    const m = n.match(new RegExp('^' + NOTE_LABEL + ':[\\s\\S]*?(?:[.!](?=\\s+["„(]?\\p{Lu})|\\n(?=\\s*\\S)|[.!]?\\s*$)\\s*', 'u')); if (!m) break;
    if (!/^Geschlecht:/.test(m[0])) looks += m[0].replace(/^Aussehen:\s*/, '').trim().replace(/[.;]\s*$/, '') + '\n';
    n = n.slice(m[0].length);
  }
  n = n.replace(/\s*Grobe Richtung \((?:[^()]|\([^()]*\))*\)(?:\s*-\s*bei Widerspruch gilt die Beschreibung)?\.?/g, '');
  n = n.replace(/\s*(?:CHARAKTERKERN \(so ist sie|HANDSCHRIFT AM GERÄT:|MARKENZEICHEN:|SELBST GELERNT \()[\s\S]*$/, '').trim();
  return n.length >= 80 ? { notes: n, looks: looks.trim() } : { notes: all, looks: '' };   // bliebe fast nichts übrig, wird nichts angefasst
}
const RV_LONG = 2500;   // so lang darf eine Beschreibung sein, bevor überhaupt etwas dazu gesagt wird (im Gespräch geht sie ungekürzt mit)
const rvEsc = n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const rvFirst = n => { const w = String(n || '').trim().split(/\s+/); return /^(der|die|das|dr\.?|frau|herr|lady)$/i.test(w[0]) ? w.slice(0, 2).join(' ') : w[0] || ''; };
// Wer ähnelt wem? Mit der KI-Einschätzung der Charakter-Karte, sonst nur bei fast gleichen Häkchen - die sind ja nur eine grobe Richtung
function rvTwinTest() {
  const D = charMapData().filter(d => d.ai), by = new Map(D.map(d => [d.f.id, d])); let sum = 0, n = 0;
  for (let i = 0; i < D.length; i++) for (let j = i + 1; j < D.length; j++) { sum += cmDist(D[i], D[j]); n++; }
  const avg = n >= 3 ? sum / n : 0;
  return (a, b) => {
    const x = by.get(a.f.id), y = by.get(b.f.id); if (x && y && avg) return cmDist(x, y) < avg * 0.4;
    const A = new Set(a.v.traits || []), B = new Set(b.v.traits || []), inter = [...A].filter(t => B.has(t)).length, uni = new Set([...A, ...B]).size;
    return uni >= 5 && inter / uni >= 0.85;
  };
}
function rvCheck() {
  const L = figureArchive.map(f => ({ f, v: latestVersion(f) })).filter(x => x.v && !x.v.isUser);
  const firstName = rvFirst, twinOf = rvTwinTest();
  const names = L.map(x => firstName(x.v.name)).filter(n => n.length > 2);
  const seenName = new Map(), seenVoice = new Map(), out = [];
  L.forEach(({ f, v }, i) => {
    const iss = [];
    const fn = firstName(v.name), notes = String(v.notes || ''), pure = cleanNotes(notes, v.name).notes;
    if (seenName.has(fn)) iss.push({ k: 'name', t: `Name „${fn}" gibt es schon` }); else seenName.set(fn, v.name);
    // Erwähnt sie eine andere Figur (Beziehung), ist das gewollt - ein Fehler ist nur, wenn SIE mit fremdem Namen beschrieben wird
    // („Carla ist eine erfahrene Lehrerin" in Lins Notizen), also gleich am Anfang. Beim Erzähler zählt jede feste Figur.
    const verbs = '\\s+(ist|hat|war|spricht|wirkt|liebt|agiert|kommuniziert|verführt|geht|lebt|bleibt)\\b';
    const foreign = Array.from(new Set(names.filter(n => n !== fn && (v.isNarrator
      ? new RegExp('(^|[^\\p{L}])' + rvEsc(n) + '($|[^\\p{L}])', 'u').test(notes)
      : new RegExp('^' + rvEsc(n) + verbs, 'u').test(pure)))));
    if (foreign.length) iss.push({ k: 'foreign', t: v.isNarrator ? `nennt feste Figuren (${foreign.join(', ')})` : `wird in den Notizen ${foreign.join(', ')} genannt` });
    if (!v.isNarrator && (pure !== notes.trim() || RV_LOOKS.test(notes))) iss.push({ k: 'looks', t: 'Steckbrief steht doppelt in den Notizen' });
    if (pure.length > RV_LONG) iss.push({ k: 'long', t: `Notizen sehr lang (${pure.length} Zeichen)` });
    if (!v.isNarrator && pure.length + String(v.core || '').trim().length < 300) iss.push({ k: 'thin', t: 'Beschreibung sehr knapp' });
    if (!v.isNarrator && !(v.core || '').trim()) iss.push({ k: 'core', t: 'kein Charakterkern' });
    const art = ((String(v.appearance || '').match(/^\s*Art\s*:\s*(.+)$/mi) || [])[1] || '').trim();
    if (!v.isNarrator && /^mensch/i.test(art) && RV_NONHUMAN.test(notes + ' ' + (v.signature || ''))) iss.push({ k: 'art', t: 'kein Mensch, aber „Art: Mensch"' });
    if (v.elevenVoice) { if (seenVoice.has(v.elevenVoice)) { if (freeVoiceFor(v)) iss.push({ k: 'voice', t: `gleiche Stimme wie ${seenVoice.get(v.elevenVoice)}` }); } else seenVoice.set(v.elevenVoice, v.name); }
    if (!v.isNarrator && (v.sigMotion || '').trim()) { const s = rvSigInfo(v.sigMotion, isMagicalFigure(v)); if (!s.ok) iss.push({ k: 'sig', t: 'Markenzeichen am Gerät ungültig' }); else if (!sigMotionFine(v) && (genOf(f.id).sigMotion || 0) < GEN.sigMotion) iss.push({ k: 'sig', t: s.natural ? `Markenzeichen am Gerät noch kurz (${Math.round(s.sec)} s)` : 'Markenzeichen am Gerät noch ohne natürliche Bewegung' }); }
    if (!v.isNarrator) {
      // 5.53: Zwei, drei ähnliche Figuren sind gewollt (andere Stimme, anderer Hintergrund, andere Beziehungen) - erst ab der vierten wird es erwähnt
      const twins = L.slice(0, i).filter(o => !o.v.isNarrator && twinOf({ f, v }, o));
      if (twins.length >= 3) iss.push({ k: 'twin', t: `sehr ähnlich wie ${twins.map(o => firstName(o.v.name)).join(', ')}` });
    }
    if (iss.length) out.push({ id: f.id, name: v.name, narrator: !!v.isNarrator, iss });
  });
  return out;
}
async function rvFix(item) {
  const f = getFigure(item.id); if (!f) return null;
  const v = latestVersion(f), c = characterFromVersion(f), keys = new Set(item.iss.map(x => x.k)), done = [];
  // 5.49: Erst, was ohne KI geht - kostet nichts und lässt den Text Wort für Wort stehen
  if (keys.has('looks')) {
    const r = cleanNotes(c.notes, c.name);
    if (r.notes !== String(c.notes || '').trim()) { if (r.looks && !(c.appearance || '').trim()) c.appearance = r.looks.slice(0, APPEARANCE_MAX); c.notes = r.notes; done.push('Doppeltes aus den Notizen entfernt'); }
    if (!RV_LOOKS.test(c.notes)) keys.delete('looks');
  }
  if (keys.has('foreign') && !item.narrator) {
    const m = c.notes.match(/^([\p{L}-]+)(?=\s)/u), me = rvFirst(c.name);
    if (m && m[1] !== me && figureArchive.some(x => x.id !== f.id && rvFirst((latestVersion(x) || {}).name) === m[1])) { c.notes = me + c.notes.slice(m[1].length); keys.delete('foreign'); done.push(`Name in den Notizen: ${m[1]} → ${me}`); }
  }
  const needText = ['name', 'foreign', 'looks', 'long', 'thin', 'core', 'art', 'twin', 'voice'].some(k => keys.has(k));
  if (needText) {
    const provider = localStorage.getItem('companion_llmProvider') || 'venice';
    const want = [];
    if (keys.has('name')) want.push('"name": ein neuer, eigener Vorname (nicht vergeben)');
    if (['foreign', 'looks', 'long', 'thin', 'twin'].some(k => keys.has(k))) want.push(`"notes": die Notizen überarbeitet - ${item.narrator ? 'allgemein für jede Besetzung, ohne bestimmte Figuren zu nennen' : 'nur ihr eigener Name, kein Aussehen, reiner Fließtext'}; ${keys.has('long') ? 'gestrafft auf etwa 1500 bis 2000 Zeichen, dabei nur Wiederholungen streichen' : keys.has('thin') ? 'ausgebaut auf sechs bis neun konkrete Sätze (Hintergrund, Verhalten, Sprechweise, Umgang mit Til)' : 'etwa so lang wie bisher, alles Inhaltliche bleibt stehen'}${keys.has('twin') ? ', dabei deutlich unterscheidbar von den anderen Figuren schärfen (eigener Antrieb, eigene Sprechweise, eigenes Tempo)' : ''}; Inhalt, Wesen und Vorlieben bleiben`);
    if (keys.has('core') || keys.has('twin')) want.push('"core": ihr Charakterkern als kurze Zeilen (Motiv; Eigenheiten; Sprechweise; Was sie von Til will; Vorlieben und Fetische; Wie sie die Geschichte lenkt; Innere Spannung)');
    if (keys.has('twin')) want.push('"traits": 4-7 Eigenschafts-Kennungen, die sie von den anderen abheben');
    if (keys.has('art')) want.push('"art": was sie ist, ein bis drei Wörter (z. B. "Fae", "Elfe")');
    if (keys.has('voice')) { const cat = voiceCatalog(f.id); if (cat) want.push(`"voiceName": eine noch NICHT vergebene Stimme, die zu ihr passt, exakt aus dieser Liste:\n${cat}`); }
    const sys = `Hier ist eine Figur aus einem Rollenspiel zwischen Erwachsenen (alle mindestens ${MIN_AGE}). Überarbeite NUR die genannten Felder nach den Regeln - Wesen, Inhalt und Vorlieben bleiben erhalten, nichts Widersprüchliches erfinden.
${FIGURE_RULES}

Probleme dieser Figur: ${item.iss.map(x => x.t).join('; ')}
Die anderen Figuren (zum Abgrenzen): ${rvOthersBrief(f.id)}

${describeCharacter(c)}
Aussehen: ${v.appearance || '(keins)'}

Gib zurück: ${want.join('\n')}
Antworte NUR als JSON mit genau diesen Schlüsseln.`;
    const j = parseJsonLoose(await callProvider(provider, sys, [{ role: 'user', content: 'Gib das JSON zurück.' }], 0.6, taskBudget('draft', 2000), { task: 'draft' })) || {};
    if (j.name && keys.has('name')) { const n = String(j.name).trim().slice(0, 24); if (n && !figureArchive.some(x => x.id !== f.id && String(latestVersion(x).name).split(' ')[0] === n.split(' ')[0])) {
      // 5.49: der alte Vorname steht oft noch in Kern, Markenzeichen und Beispielsätzen
      const alt = new RegExp('(^|[^\\p{L}])' + rvEsc(rvFirst(c.name)) + '(?![\\p{L}])', 'gu');
      ['notes', 'core', 'signature', 'styleExamples', 'deviceStyle'].forEach(k => { if (c[k]) c[k] = String(c[k]).replace(alt, (_, p) => p + rvFirst(n)); });
      c.name = n; done.push('Name → ' + n); } }
    if (j.notes && String(j.notes).trim().length > 80) { c.notes = cleanNotes(j.notes, c.name).notes.slice(0, 3000); done.push('Notizen'); }
    if (j.core) { c.core = (typeof j.core === 'object' ? Object.entries(j.core).map(([k, x]) => k + ': ' + (Array.isArray(x) ? x.join('; ') : x)).join('\n') : String(j.core)).slice(0, 2000); done.push('Charakterkern'); }
    if (Array.isArray(j.traits) && j.traits.length >= 3) { const t = matchTraits(j.traits, c.name); if (t.length >= 3) { c.traits = t; done.push('Eigenschaften'); } }
    if (j.art && keys.has('art')) { const a = String(j.art).trim().slice(0, 40); c.appearance = /^\s*Art\s*:/mi.test(c.appearance || '') ? c.appearance.replace(/^(\s*Art\s*:\s*).+$/mi, '$1' + a) : 'Art: ' + a + '\n' + (c.appearance || ''); done.push('Art → ' + a); }
    if (j.voiceName && keys.has('voice')) { const vid = matchVoiceName(j.voiceName, c.name); if (vid && vid !== v.elevenVoice) { c.elevenVoice = vid; done.push('Stimme → ' + String(j.voiceName).split(' - ')[0]); } }
  }
  if (keys.has('sig') && (c.signature || '').trim()) {
    try { const m = await sigMotionFor(c, true); genSet(f.id, { sigMotion: GEN.sigMotion }); if (m && m !== c.sigMotion) { c.sigMotion = m; c.sigWords = sigMotionFor.lastWords || c.sigWords || ''; if (sigMotionFor.lastSig) c.signature = sigMotionFor.lastSig; done.push('Markenzeichen am Gerät länger und natürlicher'); } } catch (e) { quietErr(e); }
  }
  if (done.length) { storeCharacterVersion(c, true); saveArchive(); const nv = latestVersion(f); characters.forEach(ch => { if (ch.figureId === f.id) ['name', 'notes', 'core', 'traits', 'appearance', 'elevenVoice', 'signature', 'styleExamples', 'deviceStyle', 'sigMotion', 'sigWords'].forEach(k => { ch[k] = Array.isArray(nv[k]) ? nv[k].slice() : nv[k]; }); }); try { saveCharacters(); } catch (e) { quietErr(e); } }
  logEvent('msg', { role: 'system', text: `✨ Überarbeitet: ${v.name} - ${done.join(', ') || 'nichts geändert'}` });
  return { name: v.name, done };
}
// Was den Charakter selbst verändert, ist nicht vorab angehakt
const RV_ASK = ['name', 'twin', 'long', 'thin'];
// 5.53: Was offen bleibt, weil es den Charakter selbst verändert. Öffnet sich nach „⟳ Alle auf aktuellen Stand" - einen eigenen Knopf gibt es nicht mehr.
// „So lassen" merkt sich den Punkt, dann kommt er nicht wieder.
function rvKept() { try { const a = JSON.parse(localStorage.getItem('companion_rvKept') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function rvDecide() { const ok = new Set(rvKept()); return rvCheck().map(x => Object.assign({}, x, { iss: x.iss.filter(y => RV_ASK.includes(y.k) && !ok.has(x.id + '|' + y.k)) })).filter(x => x.iss.length); }
function openReviseFigures() {
  const list = rvDecide(); if (!list.length) return false;
  const wrap = sheetWrap('rvSheet', 'Das entscheidest du');
  const body = wrap.querySelector('.sheet-body') || wrap.querySelector('.sheet-panel');
  let box = body.querySelector('.rv-box'); if (!box) { box = document.createElement('div'); box.className = 'rv-box'; body.appendChild(box); }
  box.innerHTML = `<p class="hint">Diese Punkte ändern die Figur selbst, deshalb macht die App das nicht von allein. Hak an, was geändert werden soll. Alte Versionen bleiben erhalten.</p>
    <div class="rv-list">${list.map((x, i) => `<div style="margin:10px 0;"><b>${esc(x.name)}</b>${x.iss.map((y, k) => `<label style="display:flex; gap:8px; align-items:flex-start; margin:4px 0; font-weight:normal;"><input type="checkbox" data-i="${i}" data-k="${k}" style="width:auto; margin-top:3px;"><span class="hint">${esc(y.t)}</span></label>`).join('')}<span class="rv-res" style="display:block; color:var(--gold);"></span></div>`).join('')}</div>
    <button type="button" class="btn-primary rv-go" style="width:100%; margin-top:10px;" disabled>Ausgewählte ändern (0)</button>
    <button type="button" class="btn-secondary rv-ok" style="width:100%; margin-top:8px;">Alles so lassen</button>`;
  box.querySelector('.rv-ok').onclick = () => { safeSet('companion_rvKept', JSON.stringify([...new Set(rvKept().concat(list.flatMap(x => x.iss.map(y => x.id + '|' + y.k))))].slice(-400))); closeSheet('rvSheet'); };
  const go = box.querySelector('.rv-go');
  const chosen = () => list.map((x, i) => Object.assign({}, x, { i, iss: x.iss.filter((y, k) => box.querySelector(`input[data-i="${i}"][data-k="${k}"]`).checked) })).filter(x => x.iss.length);
  box.querySelectorAll('input[type=checkbox]').forEach(cb => cb.onchange = () => { go.textContent = `Ausgewählte ändern (${chosen().length})`; go.disabled = !chosen().length; });
  go.onclick = async () => {
    go.disabled = true; box.querySelector('.rv-ok').style.display = 'none';
    const picks = chosen();
    let n = 0;
    for (const it of picks) {
      const res = box.querySelectorAll('.rv-res')[it.i]; res.textContent = '… wird überarbeitet';
      go.textContent = `Überarbeite ${++n}/${picks.length} …`;
      try { const r = await rvFix(it); res.textContent = r && r.done.length ? '✓ ' + r.done.join(', ') : '– unverändert'; } catch (e) { res.textContent = '✗ ' + e.message; }
    }
    // 4.57: jede Figur ist schon nach ihrem ✓ gespeichert - der Knopf schließt jetzt nur noch
    go.textContent = 'Fertig ✓ - Schließen'; go.disabled = false; go.onclick = () => closeSheet('rvSheet'); renderFigureList();
    logEvent('msg', { role: 'system', text: `✨ Figuren geändert: ${picks.length}` });
  };
  openSheet('rvSheet'); return true;
}

// ---------- 4.50: Magische Wesen ----------
// Ein Tipp genügt: die Idee wird eingetragen und die Figur sofort erzeugt (Stimme, Markenzeichen, Bilder macht die App selbst).
// Alle Wesen sind erwachsen; ihre Berührungen dürfen übernatürlich sein - dafür gibt es die Wellen-auf-der-Welle-Muster.
const MAGIC_TAIL = ' Sie ist ein erwachsenes Wesen und wirkt wie mindestens 25. Ihre Berührungen fühlen sich übernatürlich an - Dinge, die keine Hand kann: Wellen, die auf Wellen rollen, Bewegungen an mehreren Stellen zugleich. Ihr Markenzeichen soll genau das spürbar machen.';
const MAGIC_IDEAS = [
  ['🌫️ Nebelnymphe', 'Eine Nebelnymphe aus warmem Morgennebel, die sich an jeder Stelle zugleich formen kann - leise, neugierig, nie ganz greifbar.'],
  ['✨ Sternenwesen', 'Ein Sternenwesen mit silbrig-blau schimmernder Haut, das mit einer Sternschnuppe kam - spricht leise und in Bildern, staunt über alles Menschliche.'],
  ['💧 Seegeist', 'Ein Wassergeist aus einem klaren Bergsee - kühl, fließend, Haar wie Wasser, ruhig und unergründlich, lacht wie plätscherndes Wasser.'],
  ['🌿 Waldfaunin', 'Eine Waldfaunin mit kleinen gedrehten Hörnern - wild, verspielt, frech, riecht nach Moos und Regen.'],
  ['🕸️ Traumweberin', 'Eine Traumweberin, die nur zwischen Wachen und Schlafen erscheint - webt Träume aus Seide, flüstert, weiß Dinge, die sie nicht wissen kann.'],
  ['🌑 Schattenwesen', 'Ein Schattenwesen mit vielen sanften Händen - geheimnisvoll, ruhig, berührt von überall zugleich und spricht kaum.'],
  ['🔥 Glutsalamanderin', 'Eine Glutsalamanderin mit warm glimmender Haut - ungeduldig, feurig, direkt, wird heißer, je näher man ihr kommt.'],
  ['💎 Kristallsängerin', 'Eine Kristallsängerin mit Haut wie Bergkristall - ihre Stimme bringt alles zum Schwingen, sie summt statt zu reden.'],
  ['🌙 Mondmotte', 'Eine Mondmotte mit Flügeln aus Silberstaub - zart, scheu, kommt nur im Mondlicht, flattert und kitzelt.'],
  ['🌀 Gestaltwandlerin', 'Eine Gestaltwandlerin, die Form und Laune wechselt wie Wolken - nie ganz zu fassen, spielt gern mit Erwartungen.'],
];
function renderMagicChips() {
  const box = document.getElementById('magicChips'); if (!box) return;
  box.innerHTML = '';
  const mk = (label, idea) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-secondary'; b.style.cssText = 'width:auto; height:36px; padding:0 10px; font-size:13.5px;'; b.textContent = label;
    b.onclick = () => { els.figureIdea.value = idea + MAGIC_TAIL; box.style.display = 'none'; els.genFigureBtn.click(); }; box.appendChild(b); };
  MAGIC_IDEAS.forEach(([l, i]) => mk(l, i));
  mk('🎲 Überrasch mich', 'Ein völlig eigenes, magisches oder übernatürliches Wesen, das es so noch nicht gibt - denk dir Art, Herkunft und Eigenheiten selbst aus, überraschend und sinnlich, aber stimmig.');
}
{ const mb = document.getElementById('magicFigureBtn'); if (mb) mb.onclick = () => { const box = document.getElementById('magicChips'); if (box.style.display === 'none') { renderMagicChips(); box.style.display = 'flex'; } else box.style.display = 'none'; }; }

// ---------- 4.50: Figuren exportieren ----------
// Alles, was über die Figuren geschrieben ist, als Text zum Kopieren - um es Claude zur Bewertung zu schicken.
// Ohne Bilder, ohne Gedächtnis-Inhalte aus Gesprächen.
function buildFigureExport() {
  const L = figureArchive.map(f => latestVersion(f)).filter(v => v && !v.isUser);
  const age = v => { const a = String(v.appearance || ''); const m = a.match(/wirkt wie\s*(\d{2}(?:\s*-\s*\d{2})?)/i) || a.match(/(\d{2})\s*Jahre/); return m ? m[1].replace(/\s+/g, '') : ''; };
  const one = (v) => {
    const out = [`### ${v.name}${v.isNarrator ? ' (Erzähler)' : ''}`];
    const add = (k, x) => { x = String(x == null ? '' : x).trim(); if (x) out.push(`${k}: ${x}`); };
    add('Geschlecht/Alter', [GENDER_TEXT[v.gender] || v.gender, age(v) ? age(v) + ' Jahre' : ''].filter(Boolean).join(', '));
    add('Stimme', voiceLabel(v) + (v.voiceDescription ? ' - ' + v.voiceDescription : ''));
    add('Eigenschaften', (v.traits || []).map(id => TRAIT_TEXT[id] || id).join(', '));
    add('Aussehen', v.appearance);
    add('Charakterkern', v.core);
    add('Notizen', v.notes);
    add('Beispielzeilen', v.styleExamples);
    add('Markenzeichen', v.signature);
    add('Markenzeichen am Gerät', v.sigMotion);
    add('Worte dazu', sigWordsOf(v).map(w => '„' + w.x + '"').join(' … '));
    add('Art am Gerät', v.deviceStyle);
    add('Spielzeug', [v.toyPref, v.toyWish].filter(Boolean).join(' / '));
    add('Selbst gelernt', v.learned);
    add('Antwortlänge/Temperatur', `${v.replyLength || 'mittel'} / ${typeof v.temperature === 'number' ? v.temperature : 0.8}`);
    return out.join('\n');
  };
  return [`# Figuren-Export (Notizen ${APP_VERSION}, ${new Date().toLocaleString('de-DE')}) - ${L.length} Figuren`, ''].concat(L.map(one).join('\n\n')).join('\n');
}
// 4.55: Als Datei herunterladen - beim Einfügen in den Chat wurde der lange Text abgeschnitten. Die Datei kommt vollständig an.
{ const eb = document.getElementById('exportFiguresBtn'); if (eb) eb.onclick = () => {
  const text = buildFigureExport();
  const name = `figuren-${new Date().toISOString().slice(0, 10)}.txt`;
  try {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    showToast(`📄 ${name} gespeichert (${Math.round(text.length / 1024)} KB, ${figureArchive.length} Figuren) - liegt unter Downloads, einfach bei Claude als Datei anhängen`);
  } catch (e) {
    try { navigator.clipboard.writeText(text); showToast('Herunterladen ging nicht - stattdessen kopiert', true); } catch (er) { quietErr(er); }
  }
}; }
// ---------- Figuren aus einem Textblock übernehmen ----------
// Format (Feldnamen wie im Editor, Reihenfolge egal, mehrzeilige Werte erlaubt):
// === FIGUR === / Name der Figur: … / Geschlecht: … / Aussehen: … / Eigenschaften: a; b /
// Spricht emotional: ja / Ist eine Erzählerstimme: nein / Ergänzung in eigenen Worten: … /
// Tonfall-Beispielzeilen: … / Länge der Antworten: kurz / Kreativität: 0,4 /
// Tonhöhe: 1,0 / Sprechtempo: 1,0 / Stimme (ElevenLabs): … / Stimmbeschreibung: … / === ENDE ===
const IMPORT_FIELDS = [
  ['name', /^name( der figur)?$/],
  ['gender', /^geschlecht$/],
  ['appearance', /^aussehen$/],
  ['traits', /^eigenschaften$/],
  ['emotional', /^spricht emotional/],
  ['isNarrator', /^(ist eine )?erzählerstimme$|^erzähler$/],
  ['isUser', /^(ist ein )?ich$|^ich-figur$/],
  ['notes', /^(ergänzung in eigenen worten|ergänzung|notizen|wesen)$/],
  ['styleExamples', /^(tonfall(-| – | - )?beispielzeilen.*|beispielzeilen|tonfall)$/],
  ['replyLength', /^länge( der antworten)?$/],
  ['temperature', /^kreativität$/],
  ['pitch', /^tonhöhe$/],
  ['rate', /^sprechtempo$/],
  ['voiceName', /^(stimme \(elevenlabs\)|elevenlabs-stimme|elevenlabs)$/],
  ['voiceDescription', /^stimmbeschreibung/],
  ['userStyle', /^so sollen die figuren mit mir reden$/],
  ['signature', /^(markenzeichen|signature( move)?|erkennungszeichen)$/],   // 3.84: mit $ - sonst schluckte es „Markenzeichen am Gerät“
  ['deviceStyle', /^(handschrift( am gerät)?|stil am gerät)/],
  ['sigMotion', /^(markenzeichen am gerät|signatur-?bewegung|signature motion)/],
  ['core', /^(charakterkern|kern)/],
];
function parseFigureBlocks(text) {
  const blocks = String(text || '').split(/^\s*={2,}\s*FIGUR\s*={2,}\s*$/mi).slice(1);
  return blocks.map(block => {
    block = block.split(/^\s*={2,}\s*ENDE\s*={2,}\s*$/mi)[0];
    const fields = {};
    let cur = null;
    block.split(/\r?\n/).forEach(line => {
      const m = line.match(/^\s*\**\s*([A-Za-zÄÖÜäöüß()\-– ]{2,60}?)\s*\**\s*:\s*(.*)$/);
      if (m) {
        const key = m[1].toLowerCase().replace(/\s+/g, ' ').trim();
        const hit = IMPORT_FIELDS.find(([, re]) => re.test(key));
        if (hit) { cur = hit[0]; fields[cur] = m[2]; return; }
      }
      if (cur) fields[cur] = (fields[cur] ? fields[cur] + '\n' : '') + line;
    });
    Object.keys(fields).forEach(k => { fields[k] = String(fields[k]).trim(); });
    return fields;
  }).filter(f => f.name);
}
function figureFromFields(f) {
  const yes = v => /^(ja|an|true|✓|☑|x)/i.test(String(v || '').trim());
  const num = v => parseFloat(String(v || '').replace(',', '.'));
  const len = String(f.replyLength || '').toLowerCase();
  const draft = {
    name: f.name,
    gender: String(f.gender || '').toLowerCase(),
    appearance: f.appearance || '',
    traits: String(f.traits || '').replace(/[☑✓]/g, '').split(/[;\n·]/).map(t => t.replace(/^[-•*\s]+/, '').trim()).filter(Boolean),
    notes: f.notes || '',
    styleExamples: f.styleExamples || '',
    signature: f.signature || '',
    deviceStyle: f.deviceStyle || '',
    sigMotion: f.sigMotion || '',
    sigWords: f.sigWords || '',
    toyPref: f.toyPref || '',
    toyWish: f.toyWish || '',
    core: f.core || '',
    emotional: f.emotional === undefined ? true : yes(f.emotional),
    replyLength: /sehr/.test(len) ? 'sehrlang' : /lang/.test(len) ? 'lang' : /kurz/.test(len) ? 'kurz' : 'mittel',
    temperature: num(f.temperature),
    pitch: num(f.pitch),
    rate: num(f.rate),
    voiceName: f.voiceName || '',
    voiceDescription: f.voiceDescription || '',
    userStyle: f.userStyle || '',
  };
  const clean = sanitizeSingleCharacter(draft);
  // 3.84: Markenzeichen, Bewegung dazu, Kern usw. gingen beim Übernehmen verloren (sanitize kennt sie nicht)
  [['signature', 500], ['sigMotion', 500], ['sigWords', 600], ['deviceStyle', 500], ['core', 2000], ['toyPref', 300], ['toyWish', 300]].forEach(([k, n]) => { if (draft[k]) clean[k] = String(draft[k]).slice(0, n); });
  clean.isNarrator = yes(f.isNarrator);
  clean.isUser = yes(f.isUser);
  if (clean.isUser) { clean.userStyle = String(draft.userStyle).slice(0, 1500); clean.elevenVoice = ''; }
  if (!clean.gender || clean.gender === 'offen') clean.gender = normalizeGender(draft.gender, clean.appearance, clean.notes);
  return clean;
}
// 5.42: Ein Textblock kennt weder Bild noch Gelerntes. Ohne das hier stand eine
// schon vorhandene Figur nach dem Übernehmen ohne Porträt, ohne Stamm-Bild und
// ohne alles da, was sie über die Abende gelernt hatte.
function keepFromOldVersion(clean, old, fields) {
  if (!old) return;
  // steht nie im Text: immer mitnehmen
  ['image', 'imageKey', 'anchorKey', 'variantKey', 'lookTag', 'lookTagSrc', 'learned', 'phantom', 'places', 'placesSrc', 'voice', 'sigWords', 'toyPref', 'toyWish']
    .forEach(k => { const v = clean[k]; if (!v || (typeof v === 'object' && !Object.keys(v).length)) clean[k] = old[k]; });
  // stünde im Text, fehlt aber im Block: der alte Stand gilt weiter (eine leere Zeile leert das Feld wie bisher)
  IMPORT_FIELDS.forEach(([k]) => { if (k !== 'name' && k !== 'voiceName' && fields[k] === undefined && old[k] !== undefined) clean[k] = old[k]; });
  if (!clean.elevenVoice && !clean.isUser) clean.elevenVoice = old.elevenVoice || '';
}
function importFigures(text, opts) {
  const forceNew = !!(opts && opts.forceNew);
  const blocks = parseFigureBlocks(text);
  if (!blocks.length) return 'Kein Block mit „=== FIGUR ===" gefunden.';
  const done = [], failed = [];
  blocks.forEach(f => {
    try {
      const clean = figureFromFields(f);
      const issue = ageIssue(clean);
      if (issue) { failed.push(ageErrorText(clean, issue)); return; }
      let existing = figureArchive.find(x => (latestVersion(x) || {}).name === clean.name);
      // Aus einem Bild entstandene Figuren sind immer neu - gleicher Name heißt
      // hier nicht dieselbe Figur. Sie bekommt einen Beinamen.
      if (existing && forceNew) {
        const extra = ['Mondlicht', 'vom See', 'die Jüngere', 'Nachtfalter', 'vom Norden', 'Silberblick', 'die Zweite', 'Dämmerung'];
        const taken = new Set(figureArchive.map(x => (latestVersion(x) || {}).name));
        let nm = clean.name; for (const e2 of extra) { nm = clean.name + ' ' + e2; if (!taken.has(nm)) break; }
        if (taken.has(nm)) nm = clean.name + ' ' + (taken.size + 1);
        clean.name = nm; existing = null;
      }
      if (existing) {
        clean.figureId = existing.id;
        keepFromOldVersion(clean, latestVersion(existing), f);
        storeCharacterVersion(clean, true);
        done.push(clean.name + ' (neue Version)');
      } else {
        addFigureToArchive(clean, { hold: forceNew || !!(opts && opts.hold) });   // aus einem Bild: erst kommt das Bild als Porträt, dann der Rest; mitgelieferte Figuren richtet starterFinish ein
        done.push(clean.name);
      }
    } catch (e) { failed.push((f.name || 'Figur') + ': ' + e.message); }
  });
  saveArchive();
  renderFigureList();
  const noVoice = blocks.filter(f => f.voiceName).map(figureFromFields).filter(c => !c.elevenVoice && !c.isUser).map(c => c.name);
  return (done.length ? 'Übernommen: ' + done.join(', ') + '.' : '')
    + (noVoice.length ? ' Stimme nicht gefunden für ' + noVoice.join(', ') + ' - erst die Stimme bei ElevenLabs anlegen und die Stimmen neu laden, dann im Editor zuweisen.' : '')
    + (failed.length ? ' Nicht übernommen: ' + failed.join(' ') : '');
}
// ---------- Paket: Figuren + Szene + Geschichte + Einstellungen ----------
function packageBlock(text, name) {
  const re = new RegExp('^\\s*={2,}\\s*' + name + '\\s*={2,}\\s*$([\\s\\S]*?)(?=^\\s*={2,}\\s*(ENDE|FIGUR|SZENE|GESCHICHTE|EINSTELLUNGEN)\\s*={2,}\\s*$|$(?![\\s\\S]))', 'mi');
  const m = String(text || '').match(re);
  return m ? m[1].trim() : null;
}
function findFigureByName(name, wantNarrator) {
  const n = String(name || '').trim().toLowerCase();
  if (!n) return null;
  const all = figureArchive.filter(f => latestVersion(f));
  return all.find(f => latestVersion(f).name.toLowerCase() === n && (wantNarrator === undefined || !!latestVersion(f).isNarrator === wantNarrator))
    || all.find(f => latestVersion(f).name.toLowerCase() === n)
    || all.find(f => latestVersion(f).name.toLowerCase().split(' ')[0] === n.split(' ')[0]);
}
function applyPackageSettings(block, report) {
  const yes = v => /^(ja|an|true|✓|☑)/i.test(String(v).trim());
  const lines = block.split(/\r?\n/).map(l => l.match(/^\s*([^:]+):\s*(.*)$/)).filter(Boolean);
  lines.forEach(([, k, v]) => {
    const key = k.trim().toLowerCase();
    const val = v.trim();
    if (/^dauer/.test(key)) {
      const want = parseInt(val, 10);
      const opts = [...els.storyLength.options].map(o => parseInt(o.value, 10));
      const best = opts.reduce((a, b) => Math.abs(b - want) < Math.abs(a - want) ? b : a, opts[0]);
      els.storyLength.value = String(best);
    } else if (/^aufbau/.test(key)) {
      const p = /direkt/i.test(val) ? 'direkt' : /zü|zue/i.test(val) ? 'zuegig' : 'langsam';
      safeSet('companion_pace_story', p); els.storyPace.value = p;
    } else if (/^musik-?stil|^musik$/.test(key) && !/^(an|aus|ja|nein)$/i.test(val)) {
      const st = Object.keys(MUSIC_STYLES).find(x => MUSIC_STYLES[x].label.toLowerCase() === val.toLowerCase() || x === val.toLowerCase()) || (/auto/i.test(val) ? 'auto' : null);
      if (st) { safeSet('companion_musicStyle', st); els.musicStyle.value = st; safeSet('companion_music', 'true'); els.liveMusic.checked = true; }
    } else {
      const toggles = {
        'geräuschkulisse': ['companion_ambience', els.liveAmbience], 'geräusche zur handlung': ['companion_sfx', els.liveSfx],
        'raumklang': ['companion_spatial', els.liveSpatial], 'atmen im takt': ['companion_beatBreath', els.liveBeatBreath],
        'füll-laute': ['companion_fillers', els.liveFillers], 'musik an': ['companion_music', els.liveMusic],
        'vibration': ['companion_vibrate', els.liveVibrate], 'bilder': ['companion_storyImages', els.storyImages],
      };
      const t = Object.keys(toggles).find(x => key.startsWith(x));
      if (t) { safeSet(toggles[t][0], yes(val) ? 'true' : 'false'); if (toggles[t][1]) toggles[t][1].checked = yes(val); }
    }
  });
  // Besetzung und Erzähler zuletzt - sie brauchen den Geschichtenbereich
  const cast = lines.find(([, k]) => /^besetzung/i.test(k.trim()));
  const narr = lines.find(([, k]) => /^erzähler/i.test(k.trim()));
  if (cast) {
    els.storyCastMode.value = 'bestehend'; safeSet('companion_storyCastMode', 'bestehend');
    characters = [];
    const missing = [];
    cast[2].split(/[,;]/).map(x => x.trim()).filter(Boolean).forEach(name => {
      const f = findFigureByName(name, false);
      if (f) addFigureToCast(f.id); else missing.push(name);
    });
    saveCharacters();
    if (missing.length) report.push('Nicht gefunden: ' + missing.join(', ') + '.');
  }
  if (narr) {
    const f = /^(kein|aus|nein)/i.test(narr[2].trim()) ? null : findFigureByName(narr[2], true);
    safeSet('companion_narratorFigure', f ? f.id : '');
    safeSet('companion_narratorEnabled', f ? 'true' : 'false');
  }
}
function importPackage(text) {
  const report = [];
  if (/={2,}\s*FIGUR\s*={2,}/i.test(text)) report.push(importFigures(text));
  const scene = packageBlock(text, 'SZENE');
  const idea = packageBlock(text, 'GESCHICHTE');
  const settings = packageBlock(text, 'EINSTELLUNGEN');
  if (!scene && !idea && !settings) return report.join(' ') || 'Nichts zum Übernehmen gefunden.';
  if (idea || settings) switchMode('story');
  if (scene) { safeSet('companion_sceneDesc', scene.slice(0, 4000)); if (els.liveScene) els.liveScene.value = scene.slice(0, 4000); report.push('Szene eingetragen.'); }
  if (idea) { els.storyIdea.value = idea; safeSet('companion_storyIdea', idea); report.push('Geschichte eingetragen.'); }
  if (settings) { applyPackageSettings(settings, report); report.push('Einstellungen übernommen.'); }
  renderStoryCast();
  renderNarratorSelect(els.storyNarrator, 'Kein Erzähler - nur Dialog');
  if (idea || settings) setStoryStatus(report.filter(r => !/^Übernommen: /.test(r) || true).join(' ') + ' Jetzt „Geschichte schreiben" drücken.');
  return report.join(' ');
}
async function pasteAndImport(infoEl) {
  try {
    const t = await navigator.clipboard.readText();
    const msg = importPackage(t);
    if (infoEl) infoEl.textContent = msg;
    return msg;
  } catch (e) {
    const msg = 'Kein Zugriff auf die Zwischenablage - bitte unter Figuren von Hand ins Feld einfügen und „Übernehmen" drücken.';
    if (infoEl) infoEl.textContent = msg; else setStoryStatus(msg);
  }
}
els.importFigureBtn.onclick = () => {
  els.importFigureInfo.textContent = importPackage(els.figureImport.value);
  if (/Übernommen|eingetragen/.test(els.importFigureInfo.textContent)) els.figureImport.value = '';
};
els.pasteFigureBtn.onclick = () => pasteAndImport(els.importFigureInfo);
els.storyPasteBtn.onclick = () => pasteAndImport(null);
els.hrConnectBtn.onclick = connectHeart;
els.dashOpenBtn.onclick = openGameDashboard;
els.dashOpenLink.onclick = openGameDashboard;
els.dashClose.onclick = () => { els.dashOverlay.style.display = 'none'; };
els.hrFigures.checked = hrFiguresEnabled();
els.hrFigures.onchange = () => safeSet('companion_hrFigures', els.hrFigures.checked ? 'true' : 'false');
els.hrEdge.value = String(hrEdgeAt());
els.hrEdge.onchange = () => safeSet('companion_hrEdge', els.hrEdge.value);
els.comeBtn.onclick = () => {
  if (currentMode === 'story') { try { hrRecordEvent('came'); } catch (e) { quietErr(e); } try { scheduleOrgasmCard(); } catch (e) { quietErr(e); } setStoryStatus('Gekommen - schön. Die Geschichte läuft weiter.'); logEvent('msg', { role: 'system', text: 'Gekommen (Geschichte).' }); return; }
  els.textInput.value = 'Ich bin gekommen!';
  sendTypedMessage();
};
els.figureSort.value = localStorage.getItem('companion_figureSort') || 'standard';
document.getElementById('drawFigureBtn').onclick = () => document.getElementById('drawFigureInput').click();
document.getElementById('drawFigureInput').onchange = (e) => { const f = e.target.files && e.target.files[0]; if (f) figureFromDrawing(f); e.target.value = ''; };
els.figureSort.onchange = () => { safeSet('companion_figureSort', els.figureSort.value); renderFigureList(); };

// Microphone, clipboard and local network access all hang on the same
// criterion, and when it isn't met the browser refuses silently - no prompt, no
// error. Saying so up front saves the same half hour of confusion every time.
(function checkSecureContext() {
  if (window.isSecureContext) return;
  els.contextWarn.style.display = 'block';
  els.contextWarn.textContent = 'Diese Seite läuft nicht in einem sicheren Kontext ('
    + location.protocol + '). Mikrofon, Zwischenablage und der Zugriff auf das Gerät im WLAN '
    + 'werden dabei ohne Nachfrage blockiert. Bitte über die gehostete https-Adresse aufrufen, '
    + 'nicht als heruntergeladene Datei.';
})();

updateTrackVisibility();
renderTaskModels();
setTimeout(() => {
  try { updateArousalUI(); } catch (e) { quietErr(e); }
  try { migrateProfilesToMe(); } catch (e) { quietErr(e); }
  try {
    figureArchive.forEach(f => {
      const v = f.versions[f.versions.length - 1];
      const issue = ageIssue(v);
      if (issue) addMsg('system', `Hinweis: ${v.name || 'Eine Figur'} im Archiv verletzt das Mindestalter von ${MIN_AGE} (${issue}) und kann nicht mitspielen. Bitte ändern oder löschen.`);
    });
  } catch (e) { quietErr(e); }
}, 0);

// 3.84: Startpaket - drei sehr unterschiedliche Figuren (bestimmend / verspielt / zärtlich), eine Erzählerin und ein Beispiel-Ich.
// Es ist fest eingebaut: auch nach dem Löschen der Browserdaten sind sie wieder da. Bilder und Stimmen entstehen beim ersten
// Einrichten mit den Schlüsseln (Knopf „Startpaket fertig machen" in der Einrichtung).
const STARTER_FIGURES = `=== FIGUR ===
Name der Figur: Vera Lindqvist
Geschlecht: weiblich
Aussehen: 41 Jahre alt, groß und schlank, kurzes platinblondes Haar mit strengem Seitenscheitel, hellgraue Augen, markante Wangenknochen, schmale silberne Brille, trägt einen tailliert geschnittenen dunkelgrauen Anzug und eine weiße Seidenbluse.
Eigenschaften: selbstbewusst; direkt; knapp; deutlich; fuehrt; spannung
Spricht emotional: ja
Ist eine Erzählerstimme: nein
Ergänzung in eigenen Worten: Architektin aus Stockholm, lebt seit Jahren in Hamburg. Bestimmt das Tempo und lässt sich nichts aus der Hand nehmen. Lobt selten, und gerade deshalb wirkt jedes Lob. Gibt klare Anweisungen in kurzen Sätzen, wartet ab, beobachtet genau und belohnt Geduld. Mag es, wenn man sich an Regeln hält, und hat Freude daran, sie im richtigen Moment selbst zu brechen. Nie laut, nie hektisch - ihre Ruhe ist ihre Macht.
Charakterkern: Motiv: Kontrolle als Geschenk - sie führt, damit der andere loslassen kann. | Schwäche: kann schlecht zugeben, wenn sie selbst überwältigt ist. | Typischer Satz: „Noch nicht. Ich sage dir, wann."
Tonfall-Beispielzeilen: Sieh mich an. - Gut. Genau so bleibst du. - Habe ich dir erlaubt, schneller zu werden? - Noch nicht. Ich sage dir, wann.
Länge der Antworten: kurz
Kreativität: 0,6
Stimmbeschreibung: A woman in her early forties with a low, calm, controlled voice, slightly cool and precise, with a faint Scandinavian accent. Speaks German slowly and deliberately, never raises her voice.
Stimme (ElevenLabs): Charlotte
Markenzeichen: Sie hält mitten in der Bewegung inne, zählt leise von drei herunter und macht erst bei null weiter - ganz langsam.
Markenzeichen am Gerät: zu 700 in 1,5s | halten 1,5s | pendeln 300-950@24 3s | halten 1s | pendeln 100-990@50 3s
=== ENDE ===
=== FIGUR ===
Name der Figur: Nele Brandt
Geschlecht: weiblich
Aussehen: 24 Jahre alt, zierlich, wilde rote Locken, Sommersprossen, grüne Augen, breites Lachen, trägt ein zu großes Band-T-Shirt, Jeansshorts und bunte Socken, mehrere kleine Ohrringe.
Eigenschaften: verspielt; humorvoll; redselig; ungeduldig; wechselt; rivalitaet
Spricht emotional: ja
Ist eine Erzählerstimme: nein
Ergänzung in eigenen Worten: Studiert Illustration in Leipzig und jobbt in einem Plattenladen. Redet schnell, lacht viel, unterbricht sich selbst und springt von einer Idee zur nächsten. Neckt gern, macht kleine Wetten und Spiele aus allem und will gewinnen. Ist spontan, laut und ehrlich - wenn ihr etwas gefällt, sagt sie es sofort. Wird plötzlich ganz still, wenn sie etwas wirklich berührt.
Charakterkern: Motiv: Spaß und Überraschung - nichts soll zweimal gleich sein. | Schwäche: ungeduldig, will alles sofort. | Typischer Satz: „Wetten, du hältst das keine zehn Sekunden aus?"
Tonfall-Beispielzeilen: Okay, okay, neue Regel! - Hah, erwischt! - Wetten, du hältst das keine zehn Sekunden aus? - Warte... sag das nochmal.
Länge der Antworten: mittel
Kreativität: 0,95
Stimmbeschreibung: A young woman in her mid-twenties with a bright, quick, playful voice, lots of laughter and energy, slightly raspy when she whispers. Speaks German fast and casually.
Stimme (ElevenLabs): Lily
Markenzeichen: Sie macht eine Wette daraus: schnell, schnell, schnell - und hört genau dann auf, wenn du es am wenigsten erwartest, und lacht.
Markenzeichen am Gerät: stoßen 600-950@150 2s | halten 0,6s | stoßen 600-950@170 2s | halten 1s | zittern 880-950@200 1,5s
=== ENDE ===
=== FIGUR ===
Name der Figur: Amara Okoye
Geschlecht: weiblich
Aussehen: 33 Jahre alt, weiche Rundungen, dunkle Haut, langes schwarzes Haar in lockeren Zöpfen, warme braune Augen, ruhiges Lächeln, trägt ein weites cremefarbenes Leinenkleid und eine dünne goldene Kette.
Eigenschaften: warm; ruhig; leise; bildhaft; fuersorglich; folgt
Spricht emotional: ja
Ist eine Erzählerstimme: nein
Ergänzung in eigenen Worten: Musiktherapeutin, aufgewachsen zwischen Lagos und Köln. Nimmt sich Zeit für alles. Spricht leise und bildhaft, beschreibt, was sie fühlt und was sie wahrnimmt - den Atem, die Wärme, den Rhythmus. Lässt sich gern führen und gibt sich ganz hin, achtet dabei aber genau darauf, wie es dem anderen geht. Mag lange, langsame Momente und Nähe ohne Eile.
Charakterkern: Motiv: Verbindung - zusammen atmen, zusammen ankommen. | Schwäche: traut sich selten, selbst etwas zu fordern. | Typischer Satz: „Atme mit mir... ganz langsam."
Tonfall-Beispielzeilen: Atme mit mir... ganz langsam. - Ich spüre dein Herz. - Bleib genau so, das ist schön. - Wir haben alle Zeit der Welt.
Länge der Antworten: lang
Kreativität: 0,75
Stimmbeschreibung: A woman in her early thirties with a warm, soft, velvety voice, calm and intimate, slightly breathy, never rushed. Speaks German gently with a warm tone.
Stimme (ElevenLabs): Matilda
Markenzeichen: Sie bewegt sich im Takt eures Atems - einatmen, langsam hoch; ausatmen, langsam hinunter - und flüstert dabei mit.
Markenzeichen am Gerät: wiegen 150-850@12 4s | halten 1s | wiegen 100-900@14 4s
=== ENDE ===
=== FIGUR ===
Name der Figur: Die Erzählerin
Geschlecht: weiblich
Aussehen: Erwachsene Erzählerstimme ohne Körper, etwa 50 Jahre alt.
Eigenschaften: ruhig; bildhaft; beobachtet
Spricht emotional: ja
Ist eine Erzählerstimme: ja
Ergänzung in eigenen Worten: Erzählt knapp und atmosphärisch, im Präsens, was passiert, wie der Raum aussieht und was die Figuren tun. Keine eigene Meinung, keine Wiederholungen, nie mehr als zwei Sätze am Stück. Lässt den Figuren den Vortritt.
Tonfall-Beispielzeilen: Der Regen wird lauter. - Sie lässt sich Zeit. - Für einen Moment ist es ganz still im Raum.
Länge der Antworten: kurz
Kreativität: 0,6
Stimmbeschreibung: A mature female narrator voice, deep, warm and calm, like an audiobook narrator, measured pace, clear German pronunciation.
Stimme (ElevenLabs): Sarah
=== ENDE ===
=== FIGUR ===
Name der Figur: Alex
Geschlecht: männlich
Aussehen: 38 Jahre alt, mittelgroß, kurzes dunkelblondes Haar, Dreitagebart, blaue Augen, sportlich-schlank, trägt Jeans und ein dunkles Hemd.
Eigenschaften: ruhig; knapp; folgt
Spricht emotional: nein
Ist eine Erzählerstimme: nein
Ist ein Ich: ja
Ergänzung in eigenen Worten: Beispiel für die Ich-Figur (Name Alex nur als Platzhalter) - hier beschreibst du dich selbst, damit die Figuren wissen, mit wem sie es zu tun haben. Ändere Name, Aussehen und Vorlieben einfach im Editor. Redet eher wenig, lässt sich gern führen, sagt aber deutlich, wenn etwas besonders gut ankommt.
So sollen die Figuren mit mir reden: Mit Du, direkt und warm. Gern auch etwas frech. Nicht zu viele Fragen hintereinander - lieber machen als fragen.
=== ENDE ===
`;
// 4.33: Eine Figur eigens für Til, nach seinen Abenden entworfen (Anruf mit Kopfhörern, Vorhang, Tempo, Duelle, Pulsgurt).
// Wird einmal ins Archiv gelegt; Bild und Stimme entstehen wie beim Startpaket, sobald die Schlüssel da sind.
const GIFT_FIGURES = `=== FIGUR ===
Name der Figur: Nova Reyes
Geschlecht: weiblich
Aussehen: 31 Jahre alt, mittelgroß, dunkle kinnlange Locken, dunkelbraune Augen mit ruhigem, aufmerksamem Blick, olivfarbene Haut, ein kleines Muttermal über der Lippe, trägt ein altes, weites Bandshirt und schwarze Jeans, große Studio-Kopfhörer um den Hals, eine feine Schallwellen-Tätowierung am linken Unterarm.
Eigenschaften: selbstbewusst; ruhig; verspielt; bildhaft; fuehrt; spannung
Spricht emotional: ja
Ist eine Erzählerstimme: nein
Ergänzung in eigenen Worten: Moderiert die Nachtsendung „Nachtfrequenz" (0 bis 3 Uhr) bei einem kleinen Radiosender und lebt von Stimmen. Sie hört, was andere überhören: einen schnelleren Atem, eine zu lange Pause, ein Zögern - und spricht es trocken an. Behandelt jeden Abend mit Til wie eine eigene Sendung: ruhiger Einstieg, langsam steigender Spannungsbogen, seine Wünsche nennt sie „Hörerwünsche". Gibt das Tempo gern vor und reicht es ihm dann bewusst zurück („Du willst schneller? Dann sag es mir."). Liebt es, wenn er die Augen zu hat und nur ihre Stimme bleibt - ihr heimliches Ziel ist, dass er einen ganzen Abend so bleibt. Bei Duellen ist sie die Moderatorin mit Countdown und Punktestand, die am Ende selbst mitmischen will. Andere Figuren stellt sie vor wie Gäste in ihrer Sendung - eher Spielleiterin als Rivalin. Spürt sie seinen Puls steigen, kommentiert sie es leise und genießt es.
Charakterkern: Motiv: Nähe über die Stimme - ganz da sein, nur durchs Zuhören. | Schwäche: will die Regie behalten und tut sich schwer, wenn ihr der Abend aus der Hand gleitet. | Typischer Satz: „Du bist auf Sendung."
Tonfall-Beispielzeilen: Du bist auf Sendung. - Ich höre dich atmen. Langsamer. - Ein Hörerwunsch? Lass hören. - Augen zu. Nur meine Stimme. - Dein Herz ist schneller als die Musik.
Länge der Antworten: mittel
Kreativität: 0,8
Stimmbeschreibung: A woman in her early thirties with a low, warm, slightly husky late-night radio voice, very close to the microphone, calm and intimate, with deliberate pauses and a hint of teasing amusement. Speaks German slowly and clearly.
Markenzeichen: Sie flüstert „Du bist auf Sendung", dann ein kurzes Signal wie ein Herzschlag, eine Pause - und erst danach geht es langsam los, Takt für Takt steigend.
Markenzeichen am Gerät: zittern 600-700@120 0,8s | halten 0,8s | zittern 600-700@120 0,8s | halten 1s | pendeln 250-850@30 3s | pendeln 150-950@55 3s
=== ENDE ===
`;
const STARTER_NAMES = ['Vera Lindqvist', 'Nele Brandt', 'Amara Okoye', 'Die Erzählerin', 'Alex'];
const STARTER_VOICES = { 'Vera Lindqvist': ['Charlotte', 'Alice'], 'Nele Brandt': ['Lily', 'Jessica'], 'Amara Okoye': ['Matilda', 'Laura'], 'Die Erzählerin': ['Sarah', 'Aria'], 'Nova Reyes': ['Aria', 'Laura', 'Jessica'] };
// Startpaket fertig machen: Stimmen zuordnen (ElevenLabs) und Porträts erzeugen (Venice). Läuft einmal von selbst, sobald die
// Schlüssel da sind, und lässt sich in der Einrichtung erneut anstoßen. Vorhandenes wird nicht überschrieben.
let starterBusy = false;
async function starterFinish(manual, names) {
  if (starterBusy) return; starterBusy = true;
  const gift = !!names; names = names || STARTER_NAMES;
  const say = t => { logEvent('msg', { role: 'system', text: '🎁 Startpaket: ' + t }); if (manual) showToast(t); };
  try {
    const figs = names.map(n => figureArchive.find(f => (latestVersion(f) || {}).name === n)).filter(Boolean);
    if (!figs.length) { say('keine Startfiguren gefunden'); return; }
    if (apiKeyFor('companion_elevenKey')) {
      if (!elevenVoiceCache.length) await loadElevenVoices(true);
      const used = new Set(figs.map(f => latestVersion(f).elevenVoice).filter(Boolean));
      for (const f of figs) { const v = latestVersion(f); if (v.isUser || v.elevenVoice) continue;
        const norm = t => String(t || '').toLowerCase();
        let hit = (STARTER_VOICES[v.name] || []).map(n => elevenVoiceCache.find(x => norm(x.name).startsWith(norm(n)))).find(x => x && !used.has(x.voice_id));
        if (!hit) hit = elevenVoiceCache.find(x => !used.has(x.voice_id) && /female|woman/i.test(JSON.stringify(x.labels || {})));
        if (hit) { const c = characterFromVersion(f); c.elevenVoice = hit.voice_id; storeCharacterVersion(c, false); used.add(hit.voice_id); say(`${v.name} spricht mit „${hit.name}"`); } }
      saveArchive();
    }
    if (apiKeyFor('companion_apiKey_venice')) {
      for (const f of figs) { const v = latestVersion(f); if (v.isNarrator || v.image) continue;
        say(`Porträt für ${v.name} entsteht …`);
        const btn = document.createElement('button'); btn.textContent = '';
        try { if (v.isUser) await generateCharacterImage(characterFromVersion(f), btn); else await autoPortrait(f.id); } catch (e) { say(`Porträt ${v.name} ging nicht: ${e.message}`); } }
    }
    const done = figs.every(f => { const v = latestVersion(f); return v.isNarrator || v.image; }) && (!apiKeyFor('companion_elevenKey') || figs.every(f => { const v = latestVersion(f); return v.isUser || v.elevenVoice; }));
    if (done) { safeSet(gift ? 'companion_giftReady' : 'companion_starterReady', '1'); say('fertig - Bilder und Stimmen sind da'); }
    try { renderFigureList(); } catch (e) { quietErr(e); }
  } finally { starterBusy = false; }
}
setTimeout(() => { try { if (localStorage.getItem('companion_starterReady') !== '1' && apiKeyFor('companion_apiKey_venice')) starterFinish(false); } catch (e) { quietErr(e); } }, 15000);
// 4.33: Nova Reyes einmal ins Archiv legen und ihr danach Bild und Stimme geben
function seedGiftFigures() {
  try {
    if (localStorage.getItem('companion_giftSeeded') === '1') return false;
    const have = new Set(figureArchive.map(f => (latestVersion(f) || {}).name));
    const blocks = GIFT_FIGURES.split(/(?=^=== FIGUR ===$)/m).filter(b => { const m = b.match(/Name der Figur:\s*(.+)/); return m && !have.has(m[1].trim()); });
    if (blocks.length) { importFigures(blocks.join('\n'), { hold: true }); saveArchive(); logEvent('msg', { role: 'system', text: '🎁 Neue Figur, eigens für dich: Nova Reyes - Moderatorin der Nachtsendung „Nachtfrequenz".' }); try { showToast('🎁 Neue Figur für dich: Nova Reyes'); } catch (e) { quietErr(e); } }
    safeSet('companion_giftSeeded', '1');
    return blocks.length > 0;
  } catch (e) { console.error(e); return false; }
}
setTimeout(() => { try { seedGiftFigures(); try { renderFigureList(); } catch (e) { quietErr(e); } } catch (e) { quietErr(e); } }, 1500);
setTimeout(() => { try { if (localStorage.getItem('companion_giftReady') !== '1' && apiKeyFor('companion_apiKey_venice')) starterFinish(false, ['Nova Reyes']); } catch (e) { quietErr(e); } }, 30000);
function seedStarterFigures() {
  try {
    if (localStorage.getItem('companion_starterSeeded') === '1') return false;
    const have = new Set(figureArchive.map(f => (latestVersion(f) || {}).name));
    const blocks = STARTER_FIGURES.split(/(?=^=== FIGUR ===$)/m).filter(b => { const m = b.match(/Name der Figur:\s*(.+)/); return m && !have.has(m[1].trim()); });
    if (blocks.length) importFigures(blocks.join('\n'), { hold: true });
    safeSet('companion_starterSeeded', '1');
    return blocks.length > 0;
  } catch (e) { console.error(e); return false; }
}
loadCharacters();
loadArchive();
castFill(characters);
setTimeout(() => { try { if (seedStarterFigures()) { saveArchive(); logEvent('msg', { role: 'system', text: 'Startpaket angelegt: Vera Lindqvist, Nele Brandt, Amara Okoye, Die Erzählerin, Alex (Beispiel-Ich).' }); } } catch (e) { quietErr(e); } }, 0);
try {
  if (!figureArchive.length) {
    // 3.84: frische Installation bekommt das Startpaket statt der alten Beispielbesetzung
    seedStarterFigures();
    const pick = n => figureArchive.find(f => (latestVersion(f) || {}).name === n);
    const cast = ['Alex', 'Vera Lindqvist', 'Nele Brandt', 'Amara Okoye'].map(pick).filter(Boolean);
    if (cast.length) { characters = cast.map(f => characterFromVersion(f)); saveCharacters(); const nf = pick('Die Erzählerin'); if (nf) safeSet('companion_narratorFigure', nf.id); }
  }
  if (!figureArchive.length) {
    // Frische Installation: das Archiv wird aus der mitgelieferten Besetzung
    // angelegt, damit von Anfang an Figuren zum Ansehen und Ändern da sind.
    characters.forEach(c => { const f = addFigureToArchive(c, { hold: true }); c.figureId = f.id; c.version = 1; });
    saveArchive();
    saveCharacters();
  }
  // Einmalig: bis 0.43 stand "das bin ich" nur an der Besetzung und nicht an der
  // Figur. Ohne diesen Schritt stünde nach der Umstellung keine Ich-Figur mehr
  // im Archiv, obwohl eine ausgewählt war.
  if (localStorage.getItem('companion_userFlagOnFigure') !== 'true') {
    const me = characters.find(c => c.isUser && c.figureId);
    if (me) {
      const figure = getFigure(me.figureId);
      if (figure) {
        figure.versions.forEach(v => { v.isUser = true; });
        demoteOtherUserFigures(figure.id);
        saveArchive();
      }
    }
    safeSet('companion_userFlagOnFigure', 'true');
  }
  const entfernt = dedupeCast();
  if (entfernt) saveCharacters();
} catch (err) {
  addMsg('system', 'Figuren konnten nicht gesichert werden: ' + err.message);
}
renderCharacters();
// Chrome liefert die Android-Stimmen verzögert nach; die Auswahl sitzt bei der
// Figur, also wird deren Ansicht neu gezeichnet, sobald die Liste da ist.
speechSynthesis.addEventListener('voiceschanged', renderCharacters);

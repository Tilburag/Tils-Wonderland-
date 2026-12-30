// ---------- Ensemble: several figures in one scene ----------
// The reply is written as a small screenplay - "Name: line" for speech and
// *asterisks* for action - which is a format models handle reliably. Parsing it
// back produces exactly the same {role, text} pieces the rest of the app
// already works with, so speech, motion and pacing need no special casing:
// 'role' simply carries a character's name instead of the word 'character'.
// One mode axis instead of two. Who takes part follows from the cast, so it
// needs no switch of its own - the old split between a single-character mode
// and an ensemble mode was the reason the same figure had to be described
// twice, in two places that could disagree.
let currentMode = 'live';  // 'live' | 'story'

// Pulls the marker off a line and turns it into the same object shape the
// separate call produces, so everything downstream stays unchanged.
const MOTION_MARKER = /<<\s*(\d{1,3})\s*-\s*(\d{1,3})\s*@\s*(\d{1,3})\s*([a-z]+)\s*>>/i;



// ---------- Bewegungswortschatz ----------
// Fertige, erprobte Abläufe, die die KI beim Namen abrufen kann. Jedes Muster
// wird zu Schritten der Marker-Sprache ausgeklappt; der letzte Schritt läuft
// dauerhaft weiter, bis etwas Neues kommt. Positionen auf der 0-999-Skala.
function motionVocabOn() {
  return (localStorage.getItem('companion_motionVocab') ?? 'true') === 'true';
}

const PATTERN_INFO = {
  markenzeichen: 'die ganz eigene Signatur-Bewegung der Figur, die gerade spricht',
  duett: 'die Markenzeichen aller anwesenden Figuren im schnellen Wechsel ineinander verflochten - für ein gemeinsames Finale',
  spitze_necken: 'kurze, schnelle Hübe nur ganz oben, kurz innehalten, weiter',
  tief_langsam: 'lange, langsame Hübe bis ganz unten',
  ganze_laenge: 'gleichmäßige Hübe über die ganze Länge',
  welle: 'der Hub wird allmählich länger und wieder kürzer',
  stottern: 'kurze harte Stöße und Stopps im Wechsel',
  zittern_oben: 'feines Zittern an der Spitze',
  zittern_unten: 'feines Zittern ganz unten',
  halbweg_anhalten: 'in die Mitte fahren, zwei Sekunden verharren, weiter',
  steigern: 'Tempo zieht in Stufen bis zum Höhepunkt an',
  rampe: 'jeder Hub beginnt langsam und wird bis oben immer schneller',
  hochfahren: 'einmal langsam beschleunigend ganz nach oben, dann oben weiter',
  zitterhub: 'Hub über die ganze Länge, dabei zittert es die ganze Zeit (wie Zunge und Hand zugleich)',
  wellenhub: 'ÜBERNATÜRLICH: weicher langer Hub, auf dem kleine schnelle Wellen mitrollen - jedes Mal an einer anderen Stelle',
  unberechenbar: 'ÜBERNATÜRLICH: völlig unvorhersehbar - Tiefe, Tempo und Pausen wechseln ständig: mal ein Zucken oben, ein tiefer harter Zug, kurz Stillstand, ein Zittern, dann wieder schnell. Nimm das, wenn Til „unberechenbar", „chaotisch" oder „überrasch mich" will',
  huebchen: 'ÜBERNATÜRLICH: langer Hub, mitten auf dem Weg kleine Gegenhübe - wie mehrere Bewegungen in einer',
  wellen_hoch: 'ÜBERNATÜRLICH: nur auf dem Weg nach oben rollen kleine Wellen mit, runter glatt',
  wellen_runter: 'ÜBERNATÜRLICH: nur auf dem Weg nach unten rollen kleine Wellen mit, hoch glatt',
  schwebung: 'ÜBERNATÜRLICH: zwei Wellen überlagern sich - die Hübe schwellen langsam an und ab, mal lang, mal fast nichts',
  uebernatuerlich: 'ÜBERNATÜRLICH: wechselt durch alle Wellen-auf-der-Welle-Bewegungen - für Magisches, Fremdes, Unmögliches',
  gestalt_wasser: 'VERWANDLUNG in Wasser: fließend, kühle Wellen, die über ihn rollen und abwärts ziehen',
  gestalt_nebel: 'VERWANDLUNG in Nebel: zart, kaum greifbar, kleine Wellen steigen an der Spitze auf',
  gestalt_feuer: 'VERWANDLUNG in Glut: heiß und unruhig, Gegenhübe, dann harte Stöße',
  gestalt_schatten: 'VERWANDLUNG in Schatten mit vielen Händen: Gegenhübe von überall, Hübe schwellen an und ab',
  gestalt_licht: 'VERWANDLUNG in Licht: flirrend, zitternd an der Spitze, dann Zittern über die ganze Länge',
  gestalt_ranken: 'VERWANDLUNG in Ranken: umschlingen langsam von oben nach unten, ziehen sich zusammen und lassen locker',
  treppe: 'von der Spitze aus Stufe für Stufe tiefer, mit kurzen Pausen, bis zur ganzen Länge',
  locken: 'necken an der Spitze, dann plötzlich ein paar ganze Hübe, wieder necken',
  atem: 'ganz ruhige lange Hübe im Atemrhythmus',
  // neu (3.38)
  herzschlag: 'Doppelschlag oben wie ein Herzschlag - zwei schnelle kurze Stöße, kurze Pause, immer wieder',
  kaskade: 'beginnt oben an der Spitze, jeder Hub reicht ein Stück tiefer, bis zur ganzen Länge',
  spirale: 'beginnt lang und langsam, wird immer kürzer, höher und schneller - zieht sich zur Spitze zusammen',
  ebbe_flut: 'lange langsame Züge wechseln mit kurzen schnellen an der Spitze',
  tauchen: 'ganz hinunter, dort verharren, tief kreisen, dann langsam auftauchen',
  verweigern: 'zieht schnell an bis kurz vor dem Höhepunkt - dann abrupter Stopp, Stille, ganz langsam wieder anfangen',
  schaukeln: 'kurzes, weiches Wiegen in der Mitte',
  wirbel: 'harte Stöße und Zittern an der Spitze im schnellen Wechsel',
  // neu (3.62): weich und rund
  wiegen: 'weiche, runde Bögen in der Mitte, die langsam immer weiter ausholen - wie ein wiegendes Becken',
  gleiten: 'einzelne lange, weiche Fahrten ganz hoch und ganz runter, an den Enden sanft abbremsen und kurz verweilen',
  brandung: 'lange weiche Wellen über fast die ganze Länge, dazwischen bricht oben kurz eine schnellere Welle',
  abbremsen: 'schnell hochziehen, dann ganz langsam auslaufend hinunter gleiten - wie ein tiefer Atemzug',
  stampfen: 'harte, kurze Stöße nur tief unten am Ansatz',
  beben_mitte: 'feines Beben in der Mitte des Schafts',
  tief_steigern: 'tief unten weich beginnen, dann immer schneller, bis es unten hart stößt',
  // 5.38: aus den FapTap-Mitschnitten abgeleitet (Tempo, Tiefe, Wechsel und Pausen gemessen)
  necken_bis_finale: 'ECHTER VERLAUF, etwa 100 Sekunden: langsam necken, kurze Hübe mal oben, mal unten, dann in Stufen schnell und lang, zuletzt ruhig ausklingen',
  reiten: 'ECHT: gleichmäßige Hübe in den unteren zwei Dritteln, dazwischen kurz innehalten - wie wenn sie auf ihm sitzt',
  von_hinten: 'ECHT: lange, sehr gleichmäßige Hübe bis ganz unten, die in Stufen schneller werden',
  umschlossen: 'ECHT: zügige, gleichmäßige Hübe über die ganze Länge mit kurzen Pausen - weich umschlossen, etwa zwischen ihren Brüsten',
  wechselspiel: 'ECHT: Tiefe und Tempo wechseln ständig - wie zwei, die sich abwechseln, oder Mund und Hand zusammen',
  tief_ueberraschung: 'ruhige weiche Züge tief unten - plötzlich ganz runter, Stille, dann harte Stöße und Zittern am Ansatz',
};

function expandPattern(name, tempo) {
  if (/^(markenzeichen|signature|signatur)$/i.test(String(name || ''))) return [{ type: 'sigref' }];
  if (/^(duett|finale|zusammen)$/i.test(String(name || ''))) return [{ type: 'duettref' }];   // wird beim Abspielen zur Bewegung der sprechenden Figur
  const t = tempo === 'langsam' ? 0 : tempo === 'schnell' ? 2 : 1;
  const pick = (a, b, c) => [a, b, c][t];
  const osc = (low, high, bpm, texture, ms, vib) => ({ type: 'osc', low, high, bpm, texture: texture || 'smooth', ms: ms || 0, vib });
  const hold = (ms) => ({ type: 'hold', ms });
  const move = (to, ms, ease) => ({ type: 'move', to, ms, ease: ease === 'sine' || ease === 'out' ? ease : !!ease });
  // Wellenhub: Grundhub low-high in bpm, rate kleine Wellen je Minute, amp ihre Weite (0-999), side nur hoch/runter
  const wh = (low, high, bpm, rate, amp, side, ms) => ({ type: 'osc', low, high, bpm, texture: 'wellenhub', ms: ms || 0, vib: rate, amp, side: side || undefined });
  const b = pick(30, 55, 90);
  // 4.52: Verwandlung - der erste Schritt trägt das Zeichen, beim Abspielen erscheint der Farbschleier
  const gfx = (kind, steps) => { steps[0] = Object.assign({}, steps[0], { fx: kind }); return steps; };
  const patterns = {
    gelernt: () => lmPatternSteps(t) || [osc(280, 720, b, 'sine', 2000), osc(80, 920, b, 'sine')],   // 4.46: von FapTap gemerkt
    spitze_necken: () => [osc(760, 950, pick(90, 140, 190), 'smooth', 2500), hold(900), osc(760, 950, pick(90, 140, 190), 'smooth', 2500), hold(700), osc(760, 950, pick(90, 140, 190))],
    tief_langsam: () => [osc(50, 550, pick(14, 26, 42), 'sine')],
    ganze_laenge: () => [osc(50, 950, pick(20, 42, 75))],
    welle: () => [osc(420, 580, b, 'sine', 2000), osc(280, 720, b, 'sine', 2000), osc(80, 920, b, 'sine', 3000), osc(280, 720, b, 'sine', 2000), osc(420, 580, b, 'sine')],
    stottern: () => [osc(200, 850, pick(60, 90, 130), 'pulse', 1500), hold(700), osc(200, 850, pick(60, 90, 130), 'pulse', 1500), hold(700), osc(200, 850, pick(60, 90, 130), 'pulse')],
    zittern_oben: () => [osc(880, 950, pick(80, 150, 220), 'tremor')],
    zittern_unten: () => [osc(50, 120, pick(80, 150, 220), 'tremor')],
    halbweg_anhalten: () => [move(500, 1000), hold(2000), osc(250, 750, b)],
    steigern: () => [osc(200, 800, pick(20, 30, 45), 'smooth', 3000), osc(200, 800, pick(40, 60, 80), 'smooth', 3000), osc(250, 850, pick(60, 100, 130), 'smooth', 3000), osc(300, 900, pick(90, 140, 190), 'pulse')],
    rampe: () => [osc(50, 950, pick(18, 32, 55), 'accel')],
    hochfahren: () => [move(950, pick(4000, 2500, 1500), true), osc(700, 950, b, 'sine')],
    // neu (3.21)
    zitterhub: () => [osc(60, 960, pick(24, 40, 65), 'zitterhub', 0, pick(120, 170, 220))],
    // 4.52: Verwandlungen - jede Gestalt fühlt sich am Gerät anders an
    gestalt_wasser: () => gfx('wasser', [wh(60, 940, pick(12, 18, 26), pick(100, 130, 170), 70, null, 7000), wh(60, 940, pick(14, 20, 30), pick(110, 140, 180), 90, 'down')]),
    gestalt_nebel: () => gfx('nebel', [wh(500, 960, pick(18, 26, 36), pick(140, 180, 230), 45, 'up', 6000), wh(250, 960, pick(14, 22, 32), pick(130, 170, 220), 60, null)]),
    gestalt_feuer: () => gfx('feuer', [wh(120, 940, pick(26, 40, 60), pick(90, 130, 170), 140, null, 5000), osc(300, 950, pick(70, 110, 150), 'pulse', 3000), wh(80, 950, pick(30, 45, 65), pick(100, 140, 180), 150)]),
    gestalt_schatten: () => gfx('schatten', [wh(80, 920, pick(12, 18, 28), pick(70, 100, 140), 190, null, 7000), wh(260, 740, pick(26, 38, 55), Math.round(pick(26, 38, 55) * 1.12), 210)]),
    gestalt_licht: () => gfx('licht', [osc(860, 960, pick(120, 170, 220), 'tremor', 2500), wh(400, 960, pick(20, 30, 45), pick(180, 220, 280), 50, null, 5000), osc(60, 960, pick(24, 40, 60), 'zitterhub', 0, pick(140, 180, 220))]),
    gestalt_ranken: () => gfx('ranken', [wh(60, 940, pick(10, 16, 24), pick(80, 110, 150), 100, 'down', 7000), wh(150, 850, pick(16, 24, 34), Math.round(pick(16, 24, 34) * 1.1), 200)]),
    // 4.49: Welle auf der Welle - übernatürliche Bewegungen
    wellenhub: () => [wh(60, 940, pick(14, 22, 34), pick(110, 150, 200), 60)],
    huebchen: () => [wh(80, 920, pick(12, 18, 28), pick(70, 100, 140), 150)],
    wellen_hoch: () => [wh(60, 940, pick(14, 22, 34), pick(120, 160, 210), 90, 'up')],
    wellen_runter: () => [wh(60, 940, pick(14, 22, 34), pick(120, 160, 210), 90, 'down')],
    schwebung: () => [wh(260, 740, pick(26, 38, 55), Math.round(pick(26, 38, 55) * 1.12), 210)],
    uebernatuerlich: () => [wh(60, 940, pick(14, 22, 34), pick(110, 150, 200), 60, null, 9000), wh(60, 940, pick(14, 22, 34), pick(120, 160, 210), 90, 'up', 9000), wh(80, 920, pick(12, 18, 28), pick(70, 100, 140), 150, null, 9000), wh(260, 740, pick(26, 38, 55), Math.round(pick(26, 38, 55) * 1.12), 210, null, 9000), wh(60, 940, pick(14, 22, 34), pick(120, 160, 210), 90, 'down')],
    herzschlag: () => { const beat = () => [move(950, pick(260, 200, 160)), move(760, pick(220, 170, 140)), move(950, pick(220, 170, 140)), move(760, pick(260, 200, 160)), hold(pick(900, 650, 420))]; return [move(760, 800)].concat(beat(), beat(), beat(), beat(), beat(), beat()); },
    kaskade: () => [800, 650, 480, 300, 120, 40].map(lo => osc(lo, 960, pick(30, 50, 80), 'smooth', 2200)).concat([osc(40, 960, pick(30, 50, 80))]),
    spirale: () => [[40, 960, 0.5], [250, 960, 0.75], [450, 960, 1], [620, 965, 1.35], [760, 970, 1.7]].map(([lo, hi, f], i, arr) => osc(lo, hi, Math.round(pick(28, 45, 70) * f), 'smooth', i < arr.length - 1 ? 3000 : 0)),
    ebbe_flut: () => [osc(40, 960, pick(16, 24, 34), 'sine', 6000), osc(760, 960, pick(110, 150, 200), 'smooth', 3000), osc(40, 960, pick(16, 24, 34), 'sine', 6000), osc(760, 960, pick(110, 150, 200), 'smooth', 3000), osc(40, 960, pick(16, 24, 34), 'sine')],
    tauchen: () => [move(30, 1600), hold(1800), osc(30, 260, pick(30, 45, 65), 'sine', 4000), move(950, pick(3500, 2500, 1800), true), hold(900), move(30, 1600), hold(1500), osc(30, 260, pick(30, 45, 65))],
    verweigern: () => [osc(150, 900, pick(60, 90, 120), 'accel', 2500), osc(300, 950, pick(110, 150, 190), 'smooth', 3000), move(500, 400), hold(pick(4500, 3500, 2500)), osc(500, 950, pick(10, 14, 20))],
    schaukeln: () => [osc(400, 600, pick(36, 55, 85), 'sine')],
    // 5.08: Unberechenbar - jedes Mal neu ausgewürfelt (im Test sprach die Figur von Zucken und harten Zügen, das Gerät lief aber gleichmäßig)
    unberechenbar: () => {
      const r = (a, b) => Math.round(a + Math.random() * (b - a)), steps = [];
      const sp = pick(1.4, 1, 0.65);   // langsam = längere Fahrten
      for (let k = 0; k < 16; k++) {
        const x = Math.random();
        if (x < 0.45) steps.push(move(r(30, 970), r(140 * sp, 900 * sp), Math.random() < 0.4 ? 'sine' : false));
        else if (x < 0.6) steps.push(hold(r(250, 1100)));
        else if (x < 0.75) { const lo = r(30, 700); steps.push(osc(lo, Math.min(970, lo + r(120, 300)), r(90, 200), 'pulse', r(900, 1800))); }
        else if (x < 0.85) { const lo = Math.random() < 0.5 ? r(30, 120) : r(820, 900); steps.push(osc(lo, lo + 70, r(120, 220), 'tremor', r(700, 1400))); }   // Zittern als Akzent
        else steps.push(osc(r(30, 300), r(700, 970), r(30, 90) / sp, 'smooth', r(1200, 2600)));
      }
      steps.push(osc(r(80, 300), r(700, 940), pick(22, 34, 50), 'sine'));
      return steps;
    },
    wirbel: () => { const r = []; for (let k = 0; k < 4; k++) r.push(osc(150, 900, pick(90, 120, 160), 'pulse', 1500), osc(860, 960, pick(160, 200, 240), 'tremor', 1200)); r.push(osc(150, 900, pick(90, 120, 160), 'pulse')); return r; },
    treppe: () => [osc(650, 950, b, 'smooth', 2500), hold(500), osc(450, 950, b, 'smooth', 2500), hold(500), osc(250, 950, b, 'smooth', 2500), hold(500), osc(50, 950, b)],
    locken: () => [osc(820, 960, pick(70, 110, 150), 'smooth', 3000), osc(60, 960, pick(30, 45, 70), 'smooth', 1500), osc(820, 960, pick(70, 110, 150), 'smooth', 3000), osc(60, 960, pick(30, 45, 70))],
    atem: () => [osc(150, 850, pick(10, 14, 18), 'sine')],
    // neu (3.62): weich und rund - und die vier Lücken tief unten bzw. in der Mitte
    wiegen: () => [osc(420, 580, pick(26, 38, 55), 'sine', 3000), osc(320, 680, pick(26, 38, 55), 'sine', 3500), osc(200, 800, pick(24, 34, 50), 'sine', 4000), osc(120, 880, pick(22, 30, 45), 'sine')],
    gleiten: () => { const up = pick(3200, 2200, 1400), r = []; for (let k = 0; k < 3; k++) r.push(move(960, up, 'sine'), hold(pick(500, 350, 200)), move(40, up, 'sine'), hold(pick(500, 350, 200))); r.push(osc(40, 960, Math.round(60000 / (up * 2.4)), 'sine')); return r; },
    brandung: () => { const r = []; for (let k = 0; k < 2; k++) r.push(osc(80, 900, pick(14, 22, 32), 'sine', 6000), osc(650, 970, pick(80, 110, 150), 'sine', 2200)); r.push(osc(80, 900, pick(14, 22, 32), 'sine')); return r; },
    abbremsen: () => [move(960, pick(1400, 1000, 700), true), move(60, pick(2600, 1900, 1300), 'out'), hold(pick(700, 500, 300)), move(960, pick(1400, 1000, 700), true), move(60, pick(2600, 1900, 1300), 'out'), hold(pick(700, 500, 300)), osc(60, 960, pick(24, 36, 55), 'sine')],
    stampfen: () => [osc(40, 380, pick(55, 85, 120), 'pulse', 3000), hold(pick(700, 500, 350)), osc(40, 380, pick(55, 85, 120), 'pulse')],
    beben_mitte: () => [osc(450, 560, pick(100, 160, 220), 'tremor')],
    tief_steigern: () => [osc(40, 420, pick(18, 30, 45), 'sine', 3000), osc(40, 420, pick(35, 55, 80), 'accel', 3000), osc(40, 420, pick(60, 90, 120), 'accel', 3000), osc(30, 450, pick(90, 130, 170), 'pulse')],
    // 5.38: aus den Mitschnitten vom 29.12.
    necken_bis_finale: () => { const q = n => Math.round(n * pick(0.75, 1, 1.15)); return [osc(500, 960, q(65), 'sine', 9000), osc(40, 900, q(55), 'sine', 8000), osc(650, 960, q(75), 'smooth', 7000), osc(180, 420, q(90), 'smooth', 6000), osc(660, 900, q(105), 'smooth', 6000), osc(100, 780, q(125), 'smooth', 12000), osc(100, 880, q(160), 'smooth', 14000), osc(640, 900, q(95), 'smooth', 4000), osc(80, 780, q(180), 'smooth', 18000), osc(350, 950, q(75), 'sine', 9000), osc(300, 900, q(45), 'sine')]; },
    // 5.39 korrigiert: In dem Skript bestehen viele Hübe aus Teilfahrten - gemessen sind etwa 110, höchstens 150 Hübe/min
    reiten: () => { const q = n => Math.round(n * pick(0.65, 0.88, 1)); return [osc(0, 640, q(75), 'sine', 6000), osc(0, 600, q(108), 'smooth', 9000), hold(1200), osc(0, 460, q(140), 'smooth', 7000), osc(150, 690, q(95), 'sine', 5000), osc(0, 620, q(125), 'smooth', 9000), osc(0, 600, q(100), 'smooth')]; },
    von_hinten: () => { const q = n => Math.round(n * pick(0.6, 0.85, 1)); return [osc(20, 890, q(88), 'smooth', 5000), osc(20, 880, q(122), 'smooth', 7000), osc(20, 850, q(157), 'smooth', 9000), osc(20, 830, q(183), 'smooth', 9000), osc(20, 880, q(100), 'smooth')]; },
    umschlossen: () => { const q = n => Math.round(n * pick(0.55, 0.8, 1)); return [osc(10, 960, q(110), 'smooth', 6000), hold(1300), osc(10, 980, q(125), 'smooth', 12000), hold(1800), osc(10, 980, q(135), 'smooth')]; },
    wechselspiel: () => { const q = n => Math.round(n * pick(0.65, 1, 1.25)); return [osc(560, 920, q(85), 'smooth', 5000), osc(250, 900, q(60), 'sine', 5000), osc(700, 960, q(90), 'smooth', 4000), osc(40, 940, q(80), 'smooth', 7000), hold(900), osc(60, 650, q(100), 'smooth', 6000), osc(20, 780, q(68), 'sine', 6000), osc(420, 940, q(75), 'smooth')]; },
    tief_ueberraschung: () => [osc(60, 360, pick(16, 24, 34), 'sine', 4000), move(30, 600), hold(pick(1600, 1200, 800)), osc(30, 330, pick(110, 150, 190), 'pulse', 1800), osc(40, 140, pick(120, 170, 220), 'tremor', 1500), osc(60, 360, pick(16, 24, 34), 'sine')],
  };
  const key = String(name || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z_]/g, '');
  if (patterns[key]) return patterns[key]();
  if (/^gelernt_/.test(key)) { const x = lmByKey(key); return x ? lmSteps(x, t) : patterns.gelernt(); }   // 5.59: eine bestimmte, von dir benannte Bewegung
  // 4.90: Kleiner Tippfehler der KI („halbeweg_anhalten") - der nächste bekannte Name mit höchstens einem Zeichen Unterschied
  const near = key.length >= 8 ? Object.keys(patterns).find(k => Math.abs(k.length - key.length) <= 1 && editDist1(k, key)) : null;
  return near ? patterns[near]() : null;
}
// Unterscheiden sich a und b um höchstens ein Zeichen (eingefügt, gelöscht oder ersetzt)?
function editDist1(a, b) {
  if (a === b) return true;
  if (a.length < b.length) [a, b] = [b, a];
  let i = 0; while (i < b.length && a[i] === b[i]) i++;
  return a.length === b.length ? a.slice(i + 1) === b.slice(i + 1) : a.slice(i + 1) === b.slice(i);
}

// 5.59: Wie so etwas bei Menschen abläuft - gilt für jede Bewegung, auch für frei erfundene. Stufen, Serien und Ermüdung sind in
// Tils Mitschnitten gemessen, der Rest ist allgemeines Wissen.
const MOTION_COURSE = `
SO LÄUFT ES BEI MENSCHEN AB - trag das im Kopf, auch wenn du eine Bewegung selbst erfindest:
- Ankommen: erst berühren, wenige langsame, noch nicht ganz tiefe Züge, kurz verharren. - Rhythmus finden: dieselbe Bewegung läuft eine Weile (etwa 5 bis 15 Hübe), dann ändern sich ein oder zwei Dinge (Tiefe, Tempo oder Stelle), selten alles auf einmal - das ist dann eine Überraschung. - Steigern: zwei Stufen schneller, eine zurück; kurz vor dem Höhepunkt gleichmäßig bleiben oder bewusst aufhören. - Ausklingen: langsamer, weicher, stillhalten.
- Griff- oder Stellungswechsel: 1 bis 2 Sekunden Halt, dann langsam neu ansetzen, nie im vollen Tempo weiter. Nach langem schnellem Teil werden Menschen kurz langsamer. Schnell heißt kürzer, tief und lang heißt langsamer.`;
function vocabBlock(format) {
  if (!motionVocabOn()) return '';
  const list = Object.entries(PATTERN_INFO).map(([k, v]) => `${k} (${v})`).join('; ');
  const how = format === 'marker'
    ? 'Im Marker so: <<muster welle schnell>> - auch mitten in einer Folge: <<zu 500 in 1s | muster zittern_oben mittel>>.'
    : 'Statt low/high/bpm/texture kannst du dann schreiben: {"muster": "welle", "tempo": "schnell"}.';
  return `\n\nBEWEGUNGSWORTSCHATZ - Wechselst du Tempo oder Tiefe, dann deutlich spürbar (mindestens ein Viertel mehr oder weniger) - kleinere Änderungen spürt man nicht. Zittern ist ein Akzent: gern kurz und gezielt eingesetzt, nicht dauernd. Dazu fertige, erprobte Abläufe, die du beim Namen abrufen kannst, mit Tempo langsam, mittel oder schnell: ${list}. ${how} Nutze ein Muster, wenn es genau zur Situation passt; sonst beschreibe die Bewegung frei.
SO BEWEGEN SICH ECHTE MENSCHEN (gemessen, als Maßstab für freie Bewegungen): neckend 45-75 Hübe/min, mittlerer Zug 80-110, treibend 120-180. Kurze Hübe (Abstand 200-300) sitzen fast immer am oberen oder unteren Ende, selten in der Mitte, und sind dabei schneller als lange. Beim Wechsel bleibt oft ein Umkehrpunkt gleich, nur der andere wandert. Gesteigert wird in klaren Stufen mit kleinen Rückschritten, nicht gleichmäßig. Einzelne Hübe variierst du nicht selbst, das macht die App. Übernatürliche Muster dürfen davon bewusst abweichen, wenn es zur Figur oder Szene passt. Verlangt der Text ausdrücklich langsam, bleibt es langsam.${MOTION_COURSE}`;
}

function patternLabel(item) {
  return `Muster ${item.muster}${item.tempo ? ' ' + item.tempo : ''}`;
}

// Wendet einen Bewegungseintrag an - Zustand oder Muster.
// ---------- Lovense Edge 2: zwei Motoren per Web Bluetooth ----------
// Protokoll: ASCII-Befehle an die TX-Charakteristik, z. B. "Vibrate1:12;" (Kopf) und "Vibrate2:5;" (Arm), Stufen 0-20.
const EDGE_SERVICES = ['5a300001-0023-4bd4-bbd5-a6920e4c5653', '5a300001-0024-4bd4-bbd5-a6920e4c5653', '5a300001-0025-4bd4-bbd5-a6920e4c5653', '50300001-0023-4bd4-bbd5-a6920e4c5653', '50300001-0024-4bd4-bbd5-a6920e4c5653', '53300001-0023-4bd4-bbd5-a6920e4c5653', '53300001-0024-4bd4-bbd5-a6920e4c5653', '55300001-0023-4bd4-bbd5-a6920e4c5653', '57300001-0023-4bd4-bbd5-a6920e4c5653', '45300001-0023-4bd4-bbd5-a6920e4c5653', '6e400001-b5a3-f393-e0a9-e50e24dcca9e'];
const edge = { dev: null, tx: null, on: false, last: [-1, -1], sentAt: 0, queue: Promise.resolve(), phase: 0, t: 0, override: null, busy: false };
function edgeBleConnected() { return !!(edge.dev && edge.dev.gatt && edge.dev.gatt.connected && edge.tx); }
// 5.16: Eigenbau „Welle“ (ESP32, WLAN, 4 Motoren) zählt wie ein Edge - Kopf = innen, Arm = Damm-Polster und Schale
// 5.58: ab Firmware 2.0 auch per Bluetooth und mit 7 Motoren - siehe js/07b-welle.js
const welle = { ws: null, want: false, last: '', sentAt: 0, info: '', retry: null, v2: false, dev: null, tx: null, wantBle: false, queue: [], want7: '', koppel: '' };
function welleConnected() { return !!welle.tx || !!(welle.ws && welle.ws.readyState === 1); }
function edgeConnected() { return edgeBleConnected() || welleConnected(); }
function welleUi() {
  const st = document.getElementById('welleStatus'), b = document.getElementById('welleConnBtn');
  if (st) { st.textContent = welleConnected() ? 'verbunden' + (welle.info ? ' · ' + welle.info : '') : (welle.want ? 'verbinde …' : 'getrennt'); st.className = 'pill ' + (welleConnected() ? 'on' : 'off'); }
  if (b) b.textContent = welle.want ? 'WLAN trennen' : 'Über WLAN verbinden';
  if (st && welle.wantBle && !welle.tx) st.textContent = 'verbinde …';
  const bb = document.getElementById('welleBleBtn'); if (bb) bb.textContent = welle.tx ? 'Welle trennen' : '➕ Welle hinzufügen (Bluetooth)';
}
async function welleConnect() {
  const ip = (localStorage.getItem('companion_welleIp') || '').trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!ip) { showToast('Erst die Adresse der Welle eintragen (z. B. 192.168.178.60 oder welle.local)', true); welle.want = false; welleUi(); return; }
  try { await fetch('http://' + ip + '/', { mode: 'no-cors', cache: 'no-store', signal: AbortSignal.timeout(3000) }); } catch (e) { /* nur Anklopfen (Freigabe fürs Heimnetz) */ }
  if (!welle.want) return;
  let ws; try { ws = new WebSocket('ws://' + ip + '/ws'); } catch (e) { showToast('Welle: ungültige Adresse', true); welle.want = false; welleUi(); return; }
  welle.ws = ws; welle.last = ''; welle.v2 = false; welle.want7 = '';
  ws.onopen = () => { if (welle.ws !== ws) return; welleUi(); logEvent('msg', { role: 'system', text: 'Welle verbunden (' + ip + ')' }); showToast('Welle verbunden'); try { ws.send('D0\n'); ws.send('XB\n'); } catch (e) { quietErr(e); } };
  ws.onmessage = (ev) => welleOnReply(String(ev.data || ''));
  ws.onclose = () => { if (welle.ws !== ws) return; welle.ws = null; welle.v2 = !!welle.tx; welle.laeuft = false; welleUi(); if (welle.want) { clearTimeout(welle.retry); welle.retry = setTimeout(welleConnect, 3000); } };
  ws.onerror = () => {};
  welleUi();
}
function welleToggle() {
  if (welle.want) { welle.want = false; clearTimeout(welle.retry); try { if (welleConnected()) welle.ws.send('DSTOP\n'); welle.ws && welle.ws.close(); } catch (e) { quietErr(e); } welle.ws = null; welleUi(); return; }
  if (welle.tx) welleTrennen();
  welle.want = true; welleConnect();
}
// 5.20: Muster als Funktion von Lage p (0 = Hoden/Mulde, 1 = Kopf) und Zeit e - dieselben Formeln wie in der Firmware.
// Die Welle hat 4 Motoren auf p = 1 / 0,63 / 0,35 / 0; der Edge 2 bekommt Kopf (p = 1) und Arm (p = 0,2).
// 5.22: 5 Motoren - Kopf, Wölbung, Damm, Ei links, Ei rechts ([Lage, Seite])
const WELLE_CH = [[1.0, 0], [0.63, 0], [0.35, 0], [0.0, -1], [0.0, 1]];
function wpWave(p, ph, w) { const x = (p - ph) / w; return Math.exp(-x * x); }
function wpTri(x) { x = ((x % 1) + 1) % 1; return 1 - Math.abs(2 * x - 1); }
function wpSwellPhase(e) { const t1 = Math.min(e, 20); return (0.4 * t1 + 1.6 * t1 * t1 * t1 / 1200) / 1.6 + Math.max(0, e - 20) * 2 / 1.6; }
const WELLE_KINDS = { 'links-rechts': 1, 'seiten': 1, 'zickzack': 1, 'aufwärts': 1, 'aufwaerts': 1, 'hoch': 1, 'abwärts': 1, 'abwaerts': 1, 'runter': 1, 'brandung': 1, 'pulskette': 1, 'anschwellen': 1, 'atem': 1, 'pingpong': 1, 'wechsel': 1 };
function wellePattern(kind, p, e, s) {
  s = s || 0;
  if (kind === 'links-rechts' || kind === 'seiten') return s === 0 ? 0.15 : (((Math.floor(e / 0.45) % 2 === 0) === (s < 0)) ? 1 : 0);
  if (kind === 'zickzack') { if (s !== 0 && ((Math.floor(e / 1.6) % 2 === 0) !== (s < 0))) return 0; return wpWave(p, ((e / 1.6) % 1) * 1.5 - 0.25, 0.22); }
  if (/aufw|hoch/.test(kind)) return wpWave(p, ((e / 1.6) % 1) * 1.5 - 0.25, 0.22);
  if (/abw|runter/.test(kind)) return wpWave(p, 1.25 - ((e / 1.6) % 1) * 1.5, 0.22);
  if (kind === 'brandung') return wpWave(p, wpTri(e / 3.2) * 1.4 - 0.2, 0.3);
  if (kind === 'pingpong' || kind === 'wechsel') return ((Math.floor(e / 0.6) % 2 === 0) === (p > 0.5)) ? 1 : 0;
  if (kind === 'pulskette') { const k = Math.max(0, Math.min(3, Math.round(p * 3))), c = e % 1.6; return Math.abs(c - (0.15 + 0.2 * k)) < 0.08 ? 0.45 + 0.55 * k / 3 : 0; }
  if (kind === 'anschwellen') return (0.25 + 0.75 * Math.min(1, e / 20)) * wpWave(p, (wpSwellPhase(e) % 1) * 1.5 - 0.25, 0.22);
  if (kind === 'atem') return (0.5 - 0.5 * Math.cos(2 * Math.PI * e / 5)) * (0.6 + 0.4 * p);
  return null;
}
// 4 Kanäle für die Welle: bei einem Wellen-Muster echt über alle 4 Motoren; im Folgemodus „Welle" wandert jede Bewegung hinauf
function welleLevels4(a, b) {
  const k = (+localStorage.getItem('companion_edgeStrength') || 70) / 100, ov = edge.override && Date.now() < edge.override.until ? edge.override : null;
  if (ov && ov.kind === 'zones') return zoneValue(ov.z, ov.zone, (Date.now() - ov.t0) / 1000).map(x => 20 * k * x);
  if (w7Eigen(ov)) return w7Werte(ov, Date.now()).slice(0, 5).map(x => 20 * k * (ov.amp || 1) * x);
  if (ov && WELLE_KINDS[ov.kind]) { const e = (Date.now() - (ov.t0 || 0)) / 1000; return WELLE_CH.map(([p, s]) => 20 * k * (ov.amp || 1) * (wellePattern(ov.kind, p, e, s) || 0)); }
  try {
    const info = !ov && device1.motionInfo ? device1.motionInfo() : null;
    if (info && info.running && info.texture !== 'stop' && (localStorage.getItem('companion_edgeFollow') || 'takt') === 'welle' && !/tremor|zitterhub|hold/.test(info.texture)) {
      const L = Math.max(0, Math.min(1, info.level));
      return WELLE_CH.map(([p]) => 20 * k * (0.1 + 0.9 * L * wpWave(p, edge.phase * 1.5 - 0.25, 0.25)));
    }
  } catch (e) { quietErr(e); }
  return [a, (a + b) / 2, b, b, b];
}
function welleSend(a, b, force) {
  if (!welleConnected()) return;
  if (welle.v2) { welleTakt(a, b, force); return; }
  // Kopf (innen) = a, Wölbung = Mitte zwischen beiden, Damm-Polster und Schale = Arm (b). Stufen 0-20 -> 0000-9999
  const q = x => String(Math.round(Math.max(0, Math.min(20, x)) / 20 * 9999)).padStart(4, '0');
  const L4 = welleLevels4(a, b);
  const line = `V0${q(L4[0])} V1${q(L4[1])} V2${q(L4[2])} V3${q(L4[3])} V4${q(L4[4])}`;
  const now = Date.now();
  if (!force && line === welle.last && now - welle.sentAt < 1000) return;   // die Firmware schaltet nach 2,5 s ohne Befehl ab
  if (welle.ws.bufferedAmount > 4096) return;
  try { welle.ws.send(line + '\n'); welle.last = line; welle.sentAt = now; } catch (e) { quietErr(e); }
  if (now - (welle.infoAt || 0) > 60000) { welle.infoAt = now; try { welle.ws.send('XB\n'); } catch (e) { quietErr(e); } }
}
setTimeout(() => { try { const el = document.getElementById('welleIp'); if (el) el.value = localStorage.getItem('companion_welleIp') || ''; welleUi(); } catch (e) { quietErr(e); } }, 0);
function edgeUi() {
  const st = document.getElementById('edgeStatus'), b = document.getElementById('edgeConnBtn');
  if (st) { st.textContent = edgeBleConnected() ? 'verbunden' : 'getrennt'; st.className = 'pill ' + (edgeBleConnected() ? 'on' : 'off'); }
  if (b) b.textContent = edgeBleConnected() ? 'Edge trennen' : 'Edge verbinden';
}
async function edgeToggle() {
  if (edgeBleConnected()) { await edgeSend(0, 0, true); try { edge.dev.gatt.disconnect(); } catch (e) { quietErr(e); } edge.tx = null; edgeUi(); return; }
  if (!navigator.bluetooth) { showToast('Dieser Browser kann kein Bluetooth - bitte Chrome auf Android oder am Rechner', true); return; }
  try {
    const dev = await navigator.bluetooth.requestDevice({ filters: [{ namePrefix: 'LVS' }], optionalServices: EDGE_SERVICES });
    edge.dev = dev; dev.addEventListener('gattserverdisconnected', () => { edge.tx = null; edgeUi(); logEvent('msg', { role: 'system', text: 'Edge: Verbindung getrennt' }); });
    const server = await dev.gatt.connect(); let tx = null;
    for (const sid of EDGE_SERVICES) { try { const svc = await server.getPrimaryService(sid); const txId = sid.replace(/^(\w{4})0001/, '$10002'); tx = await svc.getCharacteristic(sid.startsWith('6e40') ? '6e400002-b5a3-f393-e0a9-e50e24dcca9e' : txId); if (tx) break; } catch (e) { quietErr(e); } }
    if (!tx) throw new Error('kein passender Lovense-Dienst gefunden');
    edge.tx = tx; edge.last = [-1, -1]; edgeUi(); logEvent('msg', { role: 'system', text: `Edge verbunden: ${dev.name || 'Lovense'}` }); showToast('Edge verbunden');
  } catch (e) { if (!/cancel|abgebrochen|chosen/i.test(e.message)) showToast('Edge: ' + e.message, true); edgeUi(); }
}
function edgeWrite(cmd) {
  edge.queue = edge.queue.then(async () => { if (!edgeBleConnected()) return; try { const data = new TextEncoder().encode(cmd); if (edge.tx.writeValueWithoutResponse) await edge.tx.writeValueWithoutResponse(data); else await edge.tx.writeValue(data); } catch (e) { quietErr(e); } await new Promise(r => setTimeout(r, 60)); });
  return edge.queue;
}
function edgeSend(a, b, force) {
  a = Math.max(0, Math.min(20, Math.round(a))); b = Math.max(0, Math.min(20, Math.round(b)));
  const m1 = document.getElementById('edgeM1'), m2 = document.getElementById('edgeM2'); if (m1) m1.textContent = a; if (m2) m2.textContent = b;
  welleSend(a, b, force);
  if (!edgeBleConnected()) return Promise.resolve();
  const swap = localStorage.getItem('companion_edgeSwap') === '1', ka = swap ? 2 : 1, kb = swap ? 1 : 2; let p = Promise.resolve();
  if (force || a !== edge.last[0]) { edge.last[0] = a; p = edgeWrite(`Vibrate${ka}:${a};`); }
  if (force || b !== edge.last[1]) { edge.last[1] = b; p = edgeWrite(`Vibrate${kb}:${b};`); }
  return p;
}
// Anweisung der Figur: feste Stufen, Wechsel oder Welle für eine Weile (dann wieder der Bewegung folgen)
function edgeCommand(inner) {
  const t = String(inner || '').toLowerCase().trim(); let m; const dur = (x, d) => Math.max(1, Math.min(60, parseFloat(String(x || d).replace(',', '.')))) * 1000;
  if (/^edge\s*(aus|stopp|stop|0)$/.test(t)) { edge.override = { kind: 'fix', a: 0, b: 0, until: Date.now() + 8000 }; return true; }
  if ((m = t.match(/^edge\s*(\d{1,2})\s*[\/,]\s*(\d{1,2})(?:\s+(\d+(?:[.,]\d+)?)\s*s\w*)?$/))) { edge.override = { kind: 'fix', a: +m[1], b: +m[2], until: Date.now() + dur(m[3], 8) }; return true; }
  if (w7Command(t)) return true;   // 5.58: alles Neue der Welle (rein/raus, Orte, Klopfzeichen, Akzente, weitere Muster)
  // 5.21: optional mit Stärke - „edge brandung stark 10s", „edge pulskette sanft"
  if ((m = t.match(/^edge\s*(wechsel|pingpong|welle|puls|kopf|arm|beide|necken|aufwärts|aufwaerts|hoch|abwärts|abwaerts|runter|treppe|herzschlag|kitzeln|sturm|echo|brandung|pulskette|anschwellen|atem|links-rechts|seiten|zickzack)(?:\s+(sanft|leicht|zart|mittel|stark|fest|heftig|voll))?(?:\s+(\d+(?:[.,]\d+)?)\s*s\w*)?(?:\s+(sanft|leicht|zart|mittel|stark|fest|heftig|voll))?$/))) { edge.override = { kind: m[1], until: Date.now() + dur(m[3], 10), t0: Date.now(), amp: edgeAmp(m[2] || m[4]) }; return true; }
  return false;
}
function edgeAmp(w) { return !w ? 1 : /sanft|leicht|zart/.test(w) ? 0.45 : /mittel/.test(w) ? 0.7 : 1; }
// 5.21: Stellen am Körper, von denen im Gespräch die Rede ist (Eier, Damm, Po/Prostata) - die Welle/der Edge vibriert genau dort
const EDGE_ZONE_WORDS = [
  { zone: 'ei-links', re: /(?<![\p{L}])(?:link\p{L}* (?:ei|hoden)|(?:ei|hoden) links)(?![\p{L}])/giu },
  { zone: 'ei-rechts', re: /(?<![\p{L}])(?:recht\p{L}* (?:ei|hoden)|(?:ei|hoden) rechts)(?![\p{L}])/giu },
  { zone: 'mulde', re: /(?<![\p{L}])(?:eier\p{L}*|hoden|sack|beutel|kraul\p{L}*)(?![\p{L}])/giu },
  { zone: 'damm', re: /(?<![\p{L}])(?:damm|dammes|perineum)(?![\p{L}])/giu },
  { zone: 'anal', re: /(?<![\p{L}])(?:anal\p{L}*|po|poloch|hintern|arsch\p{L}*|prostata|rosette|hintereingang|in (?:dich|dir) (?:rein|hinein|drin)|finger in (?:dich|dir))(?![\p{L}])/giu },
];
function edgeZoneCues(text) {
  const out = [];
  EDGE_ZONE_WORDS.forEach(w => { w.re.lastIndex = 0; let mm; while ((mm = w.re.exec(text))) out.push({ at: mm.index, zone: w.zone, word: mm[0] }); });
  out.sort((a, b) => a.at - b.at);
  return out.filter((z, i) => !(i > 0 && out[i - 1].zone === z.zone && z.at - out[i - 1].at < 80));
}
function edgeZone(cue) {
  if (!edgeConnected() || welleStumm()) return;
  const ov = edge.override;
  if (ov && Date.now() < ov.until && ov.kind !== 'zones' && Date.now() - (ov.t0 || 0) < 4000) return;   // ein frischer Befehl der Figur hat Vorrang
  const a = cue.amp || 0.75, z = { kopf: 0, woelb: 0, damm: 0, eiL: 0, eiR: 0 };
  if (cue.zone === 'mulde') { z.eiL = a; z.eiR = a; } else if (cue.zone === 'ei-links') { z.eiL = a; z.eiR = a * 0.15; } else if (cue.zone === 'ei-rechts') { z.eiR = a; z.eiL = a * 0.15; }
  else if (cue.zone === 'damm') { z.damm = a; z.eiL = z.eiR = a * 0.3; } else { z.kopf = a; z.woelb = a * 0.75; }
  edge.override = { kind: 'zones', z, zone: cue.zone, until: Date.now() + 6000, t0: Date.now() };
  logEvent('msg', { role: 'system', text: `Edge/Welle folgt dem Wort „${cue.word}": ${cue.zone === 'mulde' ? 'Hoden (Mulde/Arm)' : cue.zone === 'ei-links' ? 'linkes Ei' : cue.zone === 'ei-rechts' ? 'rechtes Ei' : cue.zone === 'damm' ? 'Damm' : 'innen (Kopf und Wölbung)'}${cue.amp && cue.amp !== 0.75 ? (cue.amp < 0.6 ? ', sanft' : ', fest') : ''}` });
}
function zoneValue(z, zone, e) {
  // kraulen/Hoden: lebendig flatternd; innen: ruhiges Wogen; Damm: gleichmäßig mit leichtem Puls
  const mod = /mulde|ei-/.test(zone) ? 0.65 + 0.35 * Math.abs(Math.sin(e * 5.3) * Math.sin(e * 2.1)) : zone === 'damm' ? 0.8 + 0.2 * Math.sin(e * 4) : 0.75 + 0.25 * Math.sin(e * 1.7);
  return [z.kopf * mod, z.woelb * mod, z.damm * mod, z.eiL * mod, z.eiR * mod];
}
function edgeFollowLevels(dt) {
  const ov0 = edge.override && Date.now() < edge.override.until ? edge.override : null;
  if (ov0 && ov0.kind === 'zones') { const k = (+localStorage.getItem('companion_edgeStrength') || 70) / 100, v = zoneValue(ov0.z, ov0.zone, (Date.now() - ov0.t0) / 1000); return [20 * k * Math.max(v[0], v[1]), 20 * k * Math.max(v[2], v[3], v[4])]; }
  const r = edgeFollowLevelsRaw(dt), amp = ov0 && ov0.amp ? ov0.amp : 1;
  return amp === 1 ? r : [r[0] * amp, r[1] * amp];
}
function edgeFollowLevelsRaw(dt) {
  const info = device1.motionInfo ? device1.motionInfo() : null; const k = (+localStorage.getItem('companion_edgeStrength') || 70) / 100;
  const ov = edge.override && Date.now() < edge.override.until ? edge.override : null;
  if (ov) { const e = (Date.now() - (ov.t0 || 0)) / 1000;
    if (ov.kind === 'fix') return [ov.a, ov.b];
    if (w7Eigen(ov)) { const v = w7Werte(ov, Date.now()); return [20 * k * Math.max(v[0], v[1]), 20 * k * Math.max(v[2], v[3], v[4], v[5])]; }
    if (ov.kind === 'wechsel' || ov.kind === 'pingpong') return Math.floor(e / 0.8) % 2 ? [4, 18 * k] : [18 * k, 4];
    if (ov.kind === 'welle') { const w = 0.5 + 0.5 * Math.sin(e * 1.4); return [20 * k * w, 20 * k * (1 - w)]; }
    if (ov.kind === 'puls') return [(e % 1) < 0.35 ? 20 * k : 3, (e % 1) < 0.35 ? 20 * k : 3];
    if (ov.kind === 'kopf') return [20 * k, 0]; if (ov.kind === 'arm') return [0, 20 * k]; if (ov.kind === 'beide') return [20 * k, 20 * k];
    if (ov.kind === 'necken') return [(e % 3) < 0.4 ? 16 * k : 0, (e % 3) > 1.5 && (e % 3) < 1.8 ? 14 * k : 0];
    // Welle von unten (Arm: Damm/Eier) nach oben (Kopf: innen, Prostata) - und umgekehrt
    if (/aufw|hoch/.test(ov.kind)) { const ph = (e / 1.6) % 1; return [20 * k * Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, (ph - 0.3) / 0.7)))), 20 * k * Math.max(0, Math.sin(Math.PI * Math.min(1, ph / 0.65)))]; }
    if (/abw|runter/.test(ov.kind)) { const ph = (e / 1.6) % 1; return [20 * k * Math.max(0, Math.sin(Math.PI * Math.min(1, ph / 0.65))), 20 * k * Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, (ph - 0.3) / 0.7))))]; }
    if (ov.kind === 'links-rechts' || ov.kind === 'seiten') return [20 * k * 0.15, 20 * k * wellePattern('links-rechts', 0, e, -1)];
    if (ov.kind === 'zickzack') return [20 * k * wellePattern('zickzack', 1, e, 0), 20 * k * wpWave(0.2, ((e / 1.6) % 1) * 1.5 - 0.25, 0.22)];
    if (/^(brandung|pulskette|anschwellen|atem)$/.test(ov.kind)) return [20 * k * wellePattern(ov.kind, 1.0, e), 20 * k * wellePattern(ov.kind, 0.2, e)];
    if (ov.kind === 'treppe') { const st = Math.min(5, Math.floor(e / 1.5)); return [4 * k * st, 4 * k * st]; }
    if (ov.kind === 'herzschlag') { const x = e % 1.1; const on = x < 0.18 || (x > 0.3 && x < 0.48); return [on ? 18 * k : 2, on ? 14 * k : 1]; }
    if (ov.kind === 'kitzeln') return [6 * k, (Math.sin(e * 23) + Math.sin(e * 9.3)) > 0.6 ? 12 * k : 2 * k];
    if (ov.kind === 'sturm') { edge.st = (edge.st && Math.random() > 0.25) ? edge.st : [8 + Math.random() * 12, 8 + Math.random() * 12]; return [edge.st[0] * k, edge.st[1] * k]; }
    if (ov.kind === 'echo') { const ph = (e / 0.9) % 1; return [ph > 0.45 && ph < 0.75 ? 18 * k : 3, ph < 0.3 ? 18 * k : 3]; } }
  if (edge.override && Date.now() >= edge.override.until) edge.override = null;
  if (document.hidden && !(bgAudioWanted() && bgSessionActive())) return [0, 0];
  if (!info || !info.running || info.texture === 'stop') return [0, 0];
  const L = Math.max(0, Math.min(1, info.level));
  edge.phase = (edge.phase + dt * Math.max(0, info.bpm) / 60) % 1;   // Takt der Hübe nachbilden
  const depth = 0.5 - 0.5 * Math.cos(edge.phase * Math.PI * 2);
  const fm = localStorage.getItem('companion_edgeFollow') || 'takt';
  if (info.texture === 'tremor' || info.texture === 'zitterhub') return [20 * k * (0.4 + 0.6 * L), 20 * k * L];
  if (info.texture === 'hold') return [5 * k, 3 * k];
  if (fm === 'welle') {
    // jede Bewegung schickt eine Welle von unten nach oben: unten am Hub (tief) der Arm an Damm und Eiern, auf dem Weg nach oben wandert sie zum Kopf
    const ph = edge.phase, arm = Math.max(0, Math.cos(ph * Math.PI * 2)), head = Math.max(0, Math.sin((ph - 0.08) * Math.PI * 2));
    return [20 * k * (0.12 + 0.88 * L * head), 20 * k * (0.12 + 0.88 * L * arm)];
  }
  if (fm === 'ruhig') return [20 * k * (0.1 + 0.6 * L), 20 * k * 0.25 * L];
  const head = 20 * k * (0.15 + 0.85 * L);
  const arm = 20 * k * L * (0.25 + 0.75 * depth);
  return [head, arm];
}
setInterval(() => { try { if (!edgeConnected() && !document.getElementById('edgeM1')) return; const now = Date.now(), dt = edge.t ? (now - edge.t) / 1000 : 0.15; edge.t = now; const [a, b] = edgeFollowLevels(dt); edgeSend(a, b); } catch (e) { quietErr(e); } }, 150);
document.addEventListener('visibilitychange', () => { if (document.hidden && edgeConnected() && !(bgAudioWanted() && bgSessionActive())) edgeSend(0, 0, true); });
async function edgeTest() {
  if (!edgeConnected()) { showToast('Edge ist nicht verbunden', true); return; }
  const k = (+localStorage.getItem('companion_edgeStrength') || 70) / 100;
  edge.override = { kind: 'kopf', until: Date.now() + 2500, t0: Date.now() }; showToast('Kopf …');
  setTimeout(() => { edge.override = { kind: 'arm', until: Date.now() + 2500, t0: Date.now() }; showToast('Arm …'); }, 2600);
  setTimeout(() => { edge.override = { kind: 'wechsel', until: Date.now() + 3500, t0: Date.now() }; showToast('Wechsel …'); }, 5200);
  setTimeout(() => { edge.override = { kind: 'aufwärts', until: Date.now() + 5000, t0: Date.now() }; showToast('Welle nach oben …'); }, 8800);
  setTimeout(() => { edge.override = { kind: 'fix', a: 0, b: 0, until: Date.now() + 1000 }; }, 14000);
}
function edgeBlock() {
  if (!edgeConnected()) return '';
  if (welle.v2 && !edgeBleConnected()) return welleBlock();
  return `\n\nPROSTATA-VIBRATOR (${welleConnected() && !edgeBleConnected() ? 'Eigenbau „Welle“' : 'Lovense Edge 2'}) ist verbunden - zwei Motoren, getrennt steuerbar: der KOPF (innen, an der Prostata) und der ARM (außen - liegt an Damm und Eiern an und krault sie fast). Ohne Anweisung folgen sie der Bewegung (Kopf = Intensität, Arm pulsiert im Takt). Eine Figur kann ihn gezielt einsetzen - als Necken, Strafe, Belohnung, Überraschung - mit Markern: <<edge 15/5>> (Kopf 15, Arm 5 von 20, gilt 8 s), <<edge 20/20 4s>>, <<edge wechsel 8s>> (Kopf und Arm im Wechsel), <<edge welle>> (gegeneinander), <<edge aufwärts>> (Wellen von Damm und Eiern hinauf zur Prostata), <<edge abwärts>>, <<edge echo>> (erst unten, dann innen nachhallend), <<edge treppe>> (Stufe für Stufe stärker), <<edge herzschlag>>, Stärke anhängen: sanft / mittel / stark (z. B. <<edge brandung stark 10s>>, <<edge pulskette sanft>>), <<edge brandung>> (Welle hinauf und wieder hinunter), <<edge pulskette>> (kurze Stöße wandern von unten nach oben, jeder stärker), <<edge anschwellen 20s>> (wird immer schneller und stärker), <<edge atem>> (langsames An- und Abschwellen), <<edge links-rechts>> (die Eier abwechselnd links und rechts - nur Eigenbau-Welle, Edge: Arm pulsiert), <<edge zickzack>> (Welle hinauf, unten abwechselnd vom linken und rechten Ei), <<edge kitzeln>> (der Arm krault die Eier, der Kopf ruhig), <<edge sturm>> (wild durcheinander), <<edge puls>>, <<edge necken>> (kurze Stöße, dann nichts), <<edge kopf>>, <<edge arm>>, <<edge aus>>. Dazu: <<edge rein 2s>> (Puls läuft von außen nach innen - beim Einführen), <<edge raus 2s>>, <<edge rein-raus 10s>>, <<edge klopf 3>> (Klopfzeichen), <<edge roulette 8s>>, <<edge countdown 6s>>, <<edge duell 12s>>, <<edge schnurren>>, <<edge dein herz>>, <<edge akzent funkeln 1s>>. Beschreiben, was der Arm an den Eiern tut, ist ausdrücklich erlaubt. Ganz von selbst vibriert die passende Stelle, wenn ihr sie im Gespräch berührt oder nennt - Eier/kraulen: unten (beim Eigenbau beide Eier, „linkes/rechtes Ei" nur das eine), Damm: Damm, Po/anal/Prostata: innen; „sanft"/„fest" im selben Satz bestimmt die Stärke. Die Marker braucht ihr nur für Muster und Überraschungen. Nicht dauernd - gezielt, wenn es zur Handlung passt (eine Figur „drückt den Knopf", flüstert, was sie tut).`;
}
// ---------- 🌙 Geführter Abend: Ankommen → Vorspiel → Spiel → Finale → Nachglühen ----------
const guided = { startAt: 0, readyAt: 0, came: false, afterN: -1, devKey: '', nudgeAt: 0, endShown: false, phaseLogged: '' };
function guidedOn() { return currentMode === 'live' && localStorage.getItem('companion_guided') === '1'; }
function guidedMin() { return Math.max(20, +localStorage.getItem('companion_guidedMin') || 60); }
function guidedReset() { Object.assign(guided, { startAt: Date.now(), readyAt: 0, came: false, afterN: -1, devKey: guidedDevKey(), nudgeAt: 0, endShown: false, phaseLogged: '' }); }
function guidedDevKey() { return [device1.isConnected() ? 'g1' : '', typeof device2 !== 'undefined' && device2.isConnected() ? 'g2' : '', edgeConnected() ? 'edge' : '', typeof hr !== 'undefined' && hr.connected ? 'puls' : ''].filter(Boolean).join(','); }
function guidedPhase() {
  if (!guided.startAt) return '';
  try { if (hostHold()) return 'ankommen'; } catch (e) { quietErr(e); }   // im Salon beginnt der Abend erst, wenn Til gewählt hat
  if (guided.came) return 'nachglühen';
  if (!guided.readyAt) return 'ankommen';
  const total = guidedMin() * 60000, play = Math.max(10 * 60000, total - Math.max(0, guided.readyAt - guided.startAt)), f = (Date.now() - guided.readyAt) / play;
  return f < 0.28 ? 'vorspiel' : f < 0.72 ? 'spiel' : f < 1 ? 'finale' : 'nachglühen';
}
function guidedRemainMin() { if (!guided.startAt) return 0; return Math.max(0, Math.round((guided.startAt + guidedMin() * 60000 - Date.now()) / 60000)); }
function guidedBlock() {
  if (!guidedOn() || !guided.startAt) return '';
  const ph = guidedPhase(), rest = guidedRemainMin();
  const wantsEdge = !!localStorage.getItem('companion_edgeUsed'), wantsHr = !!localStorage.getItem('companion_hrUsed');
  if (ph === 'ankommen' && typeof hostHold === 'function' && hostHold()) return '\n\nGEFÜHRTER ABEND: Die Gastgeberin führt gerade durch Empfang und Vorstellung (siehe ABENDBEGLEITUNG) - das hat Vorrang. Noch keine Bewegung; Geräte nur ganz beiläufig, höchstens ein Halbsatz.';
  if (ph === 'ankommen') {
    const todo = [!device1.isConnected() ? 'den Stroker (Gerät 1) anschließen und verbinden' : '', wantsEdge && !edgeConnected() ? 'den Edge einsetzen und verbinden' : '', wantsHr && !(typeof hr !== 'undefined' && hr.connected) ? 'den Pulsgurt anlegen' : '', 'es sich bequem machen: hinlegen, Kopfhörer auf, Licht gedämpft'].filter(Boolean);
    return `\n\nGEFÜHRTER ABEND - ANKOMMEN (Til ist noch nicht bereit, noch KEINE Bewegung): Führt ein einleitendes Gespräch, als würde der Abend gerade beginnen - Begrüßung, wie es ihm geht, Vorfreude, ein kleiner Vorgeschmack auf heute. Begleitet ihn dabei Schritt für Schritt beim Vorbereiten - immer nur den nächsten Schritt, mit Charme, nicht als Liste: ${todo.join('; dann ')}. Verbunden ist gerade: ${guidedDevKey().replace('g1', 'Stroker').replace('g2', 'Gerät 2').replace('edge', 'Edge').replace('puls', 'Pulsgurt') || 'noch nichts'}. Was verbunden ist, bemerkt ihr und kommentiert es. Ist alles vorbereitet, fragt ihn, ob er bereit ist - erst nach seinem „bereit" geht es los. Der ganze Abend dauert etwa ${guidedMin()} Minuten.`;
  }
  const T = {
    vorspiel: 'VORSPIEL - langsam beginnen: Berührungen, Necken, Spannung aufbauen; das Gerät zart und mit viel Abwechslung, noch nicht schnell. Vorlieben nur andeuten.',
    spiel: 'SPIEL - die Hauptzeit: Vorlieben und Markenzeichen ausleben, Wendungen, Wechsel zwischen den Figuren, Spannung rauf und wieder runter (Hinhalten).',
    finale: 'FINALE - jetzt steuert ihr gemeinsam auf den Höhepunkt zu: steigern, alles geben (Markenzeichen, Duett, alle Geräte), Til zum Kommen bringen. Wenn er kommt, sagt er es.',
    nachglühen: 'NACHGLÜHEN - der Höhepunkt ist vorbei: Gerät ganz langsam ausklingen lassen und dann anhalten (<<stopp>>), zärtlich, wenige Worte, kuscheln, kurz nachspüren, was heute schön war; eine Figur deutet an, was sie sich für das nächste Mal wünscht. Nach zwei, drei Antworten verabschiedet ihr euch liebevoll.',
  };
  return `\n\nGEFÜHRTER ABEND - ${T[ph]}${ph !== 'nachglühen' ? ` (noch etwa ${rest} Minuten - teilt die Zeit so ein, dass das Finale rechtzeitig kommt)` : ''}`;
}
// Geräte-Wächter: während des Ankommens reagieren die Figuren von selbst, wenn etwas angeschlossen wird
setInterval(() => {
  try {
    if (edgeConnected()) safeSet('companion_edgeUsed', '1');
    if (typeof hr !== 'undefined' && hr.connected) safeSet('companion_hrUsed', '1');
    if (!guidedOn() || !guided.startAt || !inSession()) return;
    if (!guided.readyAt && typeof readyGate !== 'undefined' && readyGate === 'ready') { guided.readyAt = Date.now(); logEvent('msg', { role: 'system', text: `🌙 Abend: bereit - los geht's (noch ${guidedRemainMin()} min)` }); }
    const ph = guidedPhase(); if (ph && ph !== guided.phaseLogged) { guided.phaseLogged = ph; logEvent('msg', { role: 'system', text: `🌙 Abend: Phase ${ph}` }); if (ph === 'nachglühen' && guided.afterN < 0) guided.afterN = replyCount(); }
    const k = guidedDevKey();
    if (k !== guided.devKey) {
      const added = k.split(',').filter(x => x && !guided.devKey.split(',').includes(x)); guided.devKey = k;
      if (ph === 'ankommen' && added.length && activeReplies === 0 && Date.now() - guided.nudgeAt > 12000) {
        guided.nudgeAt = Date.now(); const what = added.map(x => ({ g1: 'den Stroker verbunden', g2: 'Gerät 2 verbunden', edge: 'den Edge verbunden', puls: 'den Pulsgurt angelegt' })[x]).join(' und ');
        askActive(`(Til hat gerade ${what}. Reagiert kurz und charmant darauf und sagt ihm, was als Nächstes kommt - oder fragt, ob er bereit ist, wenn alles da ist.)`, { silent: true, autoStep: 1, speak: true });
      }
    }
    if (ph === 'nachglühen' && guided.afterN >= 0 && replyCount() - guided.afterN >= 3 && !guided.endShown && activeReplies === 0) { guided.endShown = true; setTimeout(guidedEndCard, 2500); }
    guidedChip(ph);
  } catch (e) { quietErr(e); }
}, 1000);
// Im geführten Abend läuft alles von selbst weiter - auch nach deiner Antwort; nur „Stopp" hält an, bis du wieder etwas sagst
function guidedResumeAuto() {
  if (!guidedOn() || !inSession() || guided.userStopped || autoPlaying || game.running) return;
  try { if (hostActive() && ((host.stage === 'present' && (host.introIdx || 0) >= host.current.length) || (host.stage === 'scene' && host.cards && host.cards.length && host.chosenCard < 0))) return; } catch (e) { quietErr(e); }   // Madame hat gefragt - auf Tils Antwort warten
  if (guidedPhase() === 'nachglühen' && guided.afterN >= 0 && replyCount() - guided.afterN >= 3) return;   // Abschluss steht an
  clearTimeout(guided.resumeT);
  // Im Anruf erst Til zu Wort kommen lassen: ohne Kopfhörer ist das Mikrofon nur zu, während sie spricht - lief es gleich weiter, kam er nie dazwischen
  const callWait = typeof callActive !== 'undefined' && callActive ? 14000 : 1200;
  guided.resumeT = setTimeout(function go() { if (!guidedOn() || !inSession() || guided.userStopped || autoPlaying) return; if (typeof callActive !== 'undefined' && callActive && (callBusy || (typeof speechBuffer !== 'undefined' && speechBuffer.length) || Date.now() - (window.__lastUserAskAt || 0) < 12000)) { guided.resumeT = setTimeout(go, 4000); return; } autoPlaying = true; autoStepCount = 0; setAutoStatus(true); runAutoLoop(); }, callWait);
}
const GUIDED_ARRIVE_PROMPTS = [
  '(Til bereitet sich noch vor. Plaudert weiter mit ihm - kurz und unterhaltsam: ein neues Thema, eine kleine Geschichte, ein Kompliment, eine neckische Frage. Erinnert ihn höchstens beiläufig an den nächsten Schritt. Keine Bewegung.)',
  '(Til ist noch nicht ganz bereit. Unterhaltet ihn: erzählt etwas von euch, neckt euch gegenseitig, macht ihm Vorfreude auf heute. Kurz halten.)',
  '(Er braucht noch einen Moment. Stimmt ihn ein - mit Worten, Andeutungen, einer kleinen Fantasie, was gleich passieren könnte. Kurz.)',
];
function guidedChip(ph) {
  let el = document.getElementById('guidedChip');
  if (!guidedOn() || !inSession() || !ph) { if (el) el.style.display = 'none'; return; }
  if (!el) { el = document.createElement('div'); el.id = 'guidedChip'; el.style.cssText = 'position:fixed; left:10px; top:calc(env(safe-area-inset-top,0px) + 150px); z-index:1500; background:rgba(15,9,12,0.78); border:1px solid rgba(217,178,107,0.35); border-radius:14px; padding:5px 10px; font-size:12px; color:#fff; pointer-events:none;'; document.body.appendChild(el); }
  el.style.display = '';
  const name = { ankommen: 'Ankommen', vorspiel: 'Vorspiel', spiel: 'Spiel', finale: 'Finale', 'nachglühen': 'Nachglühen' }[ph];
  el.textContent = `🌙 ${name}${ph === 'ankommen' ? ' · ' + (guidedDevKey() ? '✓ ' + guidedDevKey().replace('g1', 'Stroker').replace('g2', 'Gerät 2').replace('edge', 'Edge').replace('puls', 'Puls') : 'noch nichts verbunden') : ph !== 'nachglühen' ? ' · noch ' + guidedRemainMin() + ' min' : ''}`;
}
function guidedEndCard() {
  const mins = Math.round((Date.now() - guided.startAt) / 60000), cast = aiCharacters().filter(c => !c.isNarrator).map(c => c.name.split(' ')[0]);
  const tw = [...(twistState.used || [])].map(id => (TWISTS.find(t => t.id === id) || {}).name).filter(Boolean);
  const v = document.createElement('div'); v.id = 'guidedEnd';
  v.style.cssText = 'position:fixed; inset:0; z-index:4000; background:rgba(8,5,7,0.92); color:#fff; display:flex; align-items:center; justify-content:center; padding:24px;';
  v.innerHTML = `<div style="max-width:360px; width:100%; text-align:center;"><div style="font-size:44px;">🌙</div><h2 style="font-family:var(--font-display); font-size:28px; margin:6px 0 4px;">Was heute war</h2>
    <p class="hint" style="margin:0 0 14px;">${mins} Minuten mit ${esc(cast.join(', ') || 'deinen Figuren')}</p>
    <div style="text-align:left; font-size:14px; line-height:1.6; background:rgba(255,255,255,0.05); border-radius:14px; padding:12px 14px;">
      ${guided.came ? '<div>💫 Höhepunkt erreicht</div>' : ''}${tw.length ? `<div>🎲 Wendungen: ${esc(tw.join(', '))}</div>` : ''}
      <div>🎬 Die Geschichte geht beim nächsten Mal weiter - auf der Startseite unter „Nächste Folge".</div></div>
    <div style="display:flex; gap:10px; margin-top:16px;"><button type="button" class="btn-secondary ge-more" style="flex:1;">Noch ein bisschen</button><button type="button" class="btn-primary ge-end" style="flex:1;">Abend beenden</button></div></div>`;
  document.body.appendChild(v);
  v.querySelector('.ge-more').onclick = () => { v.remove(); guided.afterN = replyCount(); guided.endShown = false; };
  v.querySelector('.ge-end').onclick = () => { v.remove(); [device1, device2].forEach(d => { try { d.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); } }); try { edgeSend(0, 0, true); } catch (e) { quietErr(e); } guided.startAt = 0; leaveSession(); };
}
// ---------- 🌙 Abendbegleitung: eine Gastgeberin führt durch den Abend ----------
const host = { id: null, stage: '', queue: [], current: [], chosen: [], cards: null, chosenCard: -1, note: '', startN: 0, presented: 0 };
function hostFigure() {
  const pool = surprisePool(); if (!pool.length) return null;
  const id = localStorage.getItem('companion_hostId'); const f = id && pool.find(x => x.f.id === id);
  if (f) return f.f;
  // gern eine, die führt - sonst irgendeine
  const lead = pool.filter(x => { const a = axesFor(Object.assign({ figureId: x.f.id }, x.v)); return a && a.d.fuehrt > 0.3; });
  const pick = (lead.length ? lead : pool)[Math.floor(Math.random() * (lead.length ? lead : pool).length)].f;
  safeSet('companion_hostId', pick.id); return pick;
}
function hostNext() { const pool = surprisePool(); if (!pool.length) return; const id = localStorage.getItem('companion_hostId'); const i = pool.findIndex(x => x.f.id === id); safeSet('companion_hostId', pool[(i + 1) % pool.length].f.id); }
// Wer vorgestellt wird: selten gesehene zuerst, und je zwei, die sich deutlich unterscheiden
function hostQueue(hostId) {
  let seen = {}; try { seen = JSON.parse(localStorage.getItem('companion_pitchCast') || '{}'); } catch (e) { quietErr(e); }
  const pool = surprisePool().filter(x => x.f.id !== hostId && x.v.gender !== 'maennlich').map(x => ({ x, w: (seen[x.v.name] || 0) + Math.random() * 1.5, ax: axesFor(Object.assign({ figureId: x.f.id }, x.v)) })).sort((a, b) => a.w - b.w);
  const out = [];
  while (pool.length) { const a = pool.shift(); out.push(a.x.f.id); if (!pool.length) break; let bi = 0, best = -1; pool.forEach((b, k) => { const d = a.ax && b.ax ? cmDist({ d: a.ax.d }, { d: b.ax.d }) : Math.random(); if (d > best) { best = d; bi = k; } }); out.push(pool.splice(bi, 1)[0].x.f.id); }
  return out;
}
async function startHostEvening(hf) {
  const hv = latestVersion(hf); const meFig = archiveMeFigure();
  resetSession('Abendbegleitung'); try { els.transcript.innerHTML = ''; } catch (e) { quietErr(e); }   // 5.41: sonst ging das vorige Gespräch ungemerkt verloren
  safeSet('companion_guided', '1'); safeSet('companion_conductor', '0');   // die Gastgeberin mischt selbst
  Object.assign(host, { id: hf.id, stage: 'smalltalk', queue: hostQueue(hf.id), current: [], chosen: [], cards: null, chosenCard: -1, note: '', startN: 0, presented: 0, ideaBusy: false, ideaTries: 0 });
  switchMode('live'); history = [];
  characters = [meFig ? characterFromVersion(meFig) : null, characterFromVersion(hf)].filter(Boolean); saveCharacters();
  safeSet('companion_sceneDesc', `Ein elegantes, diskretes Haus am Abend - gedämpftes Licht, Samt, leise Musik. ${hv.name} ist die Gastgeberin, die Madame des Hauses: sie empfängt Til persönlich, plaudert mit ihm und stellt ihm dann nach und nach die Damen des Hauses vor, bis er findet, mit wem er den Abend verbringen will.`);
  try { renderLivePanel(); } catch (e) { quietErr(e); }
  logEvent('msg', { role: 'system', text: `🌙 Abendbegleitung: ${hv.name} empfängt dich` }); try { noteRecent('salon'); } catch (e) { quietErr(e); }
  try { els.liveStartBtn.click(); } catch (e) { enterLive({}); }
}
// Solange die Madame empfängt, vorstellt oder die Ideen anbietet: nur Gespräch, keine Bewegung, kein Weiterlaufen ohne Tils Antwort
function hostHold() { return hostActive() && (host.stage === 'smalltalk' || host.stage === 'present' || (host.stage === 'scene' && host.cards && host.cards.length && host.chosenCard < 0)); }
function hostActive() { return !!host.id && !!host.stage && host.stage !== 'done' && currentMode === 'live' && characters.some(c => c.figureId === host.id); }
function hostPresentNext(n) {
  const ids = []; while (ids.length < (n || 2) && host.queue.length) { const id = host.queue.shift(); if (!characters.some(c => c.figureId === id)) ids.push(id); }
  if (!ids.length) { host.note += '\nEs sind heute keine weiteren Damen da - sie bietet ihm an, sich doch für eine der Vorgestellten zu entscheiden, oder sie selbst bleibt bei ihm.'; return; }
  host.current = host.keepCurrent ? host.current.concat(ids) : ids; host.introIdx = host.keepCurrent ? host.current.length - ids.length : 0; host.keepCurrent = false; host.presented += ids.length; host.stage = 'present';
  ids.forEach(id => { const f = getFigure(id); if (f) { addFigureToCast(id); try { ensureVoiceReady(id); } catch (e) { quietErr(e); } } });
  logEvent('msg', { role: 'system', text: '🌙 Vorgestellt: ' + ids.map(id => latestVersion(getFigure(id)).name).join(' & ') });
}
function hostDismiss(ids, why) { ids.forEach(id => { const c = characters.find(x => x.figureId === id); if (c) conductorExit(c, why || 'die Madame schickt sie mit einem Lächeln wieder hinaus'); }); host.current = host.current.filter(id => !ids.includes(id)); }
// Tils Antwort deuten: wen will er, wen nicht, will er mehr sehen
// Tils Antwort deuten: wen will er, wen nicht, will er mehr sehen - erst kurz die KI fragen (versteht „singe weiter" nicht als „die nächsten"), sonst einfache Regeln
async function hostClassify(text, cur) {
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  const all = figureArchive.map(f => latestVersion(f)).filter(v => v && !v.isUser && !v.isNarrator).map(v => v.name);
  const sys = `In einem Rollenspiel stellt eine Gastgeberin Til gerade Damen vor: ${cur.map(c => c.name).join(' und ')}. Til hat gesagt: „${String(text).slice(0, 300)}"
Ordne seine Antwort ein. Nur Namen aus dieser Liste verwenden: ${all.join(', ')}.
Antworte NUR als JSON: {"waehlt": ["Namen, die er ausdrücklich will"], "beide": true/false (will er die Vorgestellten alle), "lehnt_ab": ["Namen, die er ausdrücklich nicht will"], "mehr_sehen": true/false (will er ANDERE Damen statt dieser sehen), "noch_eine": true/false (will er die Vorgestellten behalten UND noch eine weitere dazu sehen), "zurueck": ["Namen anderer Figuren, die er ausdrücklich anspricht oder haben will, obwohl sie nicht vorgestellt sind"], "unklar": true/false (keine Entscheidung, z. B. nur Smalltalk oder ein anderer Wunsch)}`;
  const j = parseJsonLoose(await Promise.race([callProvider(provider, sys, [{ role: 'user', content: 'Gib das JSON zurück.' }], 0.1, 300, { task: 'draft' }), new Promise((_, rej) => setTimeout(() => rej(new Error('Zeit')), 9000))]));
  if (!j || typeof j !== 'object' || !['waehlt', 'beide', 'lehnt_ab', 'mehr_sehen', 'noch_eine', 'zurueck', 'unklar'].some(k => k in j)) throw new Error('keine Einordnung');
  return j;
}
async function hostBefore(userText) {
  if (!hostActive()) return;
  const t = String(userText || '').toLowerCase(), n = replyCount();
  if (host.stage === 'smalltalk') { if (n >= 2 || /(zeig|stell|vorstell|wer ist (da|heute)|damen|mädels|wen hast du)/.test(t)) hostPresentNext(2); return; }
  if (host.stage === 'present' && t) {
    const cur = host.current.map(id => ({ id, name: latestVersion(getFigure(id)).name, first: latestVersion(getFigure(id)).name.split(' ')[0].toLowerCase() }));
    let d = null; try { d = await hostClassify(userText, cur); logEvent('msg', { role: 'system', text: '🌙 Verstanden: ' + JSON.stringify(d).slice(0, 200) }); } catch (e) { quietErr(e); }
    if (!d) {   // Regeln als Notnagel - „weiter" allein heißt NICHT „die nächsten"
      const named = cur.filter(c => t.includes(c.first));
      const yes = /(gefällt mir|gefallen mir|nehm|nimm|die (will|möchte)|bleib|behalt|genau die|beide|alle (beide|zwei|drei))/.test(t) || (named.length && /(ja|gern|mag|will)/.test(t));
      const no = /(nein danke|nicht (so )?mein|eher nicht|lieber (jemand )?andere|zeig (mir )?(noch )?(andere|mehr|weitere)|wer (ist )?(noch|sonst) (da|hier)|die nächsten|noch (jemand|eine|andere))/.test(t);
      const plus = /(noch (eine|jemand)( dritte| weitere)? dazu|dazu holen|zusätzlich|eine dritte)/.test(t);
      d = { waehlt: yes ? (named.length ? named.map(c => c.name) : []) : [], beide: yes && (!named.length || /(beide|alle)/.test(t)), lehnt_ab: [], mehr_sehen: no && !plus, noch_eine: plus, zurueck: [], unklar: !yes && !no && !plus };
    }
    const nm = x => String(x || '').toLowerCase().split(' ')[0];
    const pick = cur.filter(c => d.beide || (d.waehlt || []).some(x => nm(x) === c.first));
    const back = (d.zurueck || []).map(x => figureByName(x) || figureArchive.find(f => nm((latestVersion(f) || {}).name) === nm(x))).filter(f => f && f.id !== host.id && !cur.some(c => c.id === f.id));
    back.forEach(f => { if (!characters.some(c => c.figureId === f.id)) { addFigureToCast(f.id); try { ensureVoiceReady(f.id); } catch (e) { quietErr(e); } } if (!host.chosen.includes(f.id)) host.chosen.push(f.id); logEvent('msg', { role: 'system', text: '🌙 Til will ' + latestVersion(f).name + ' - sie kommt dazu' }); });
    if (d.noch_eine && !pick.length) { host.keepCurrent = true; hostPresentNext(1); return; }
    if (pick.length || back.length) {
      pick.forEach(c => { if (!host.chosen.includes(c.id)) host.chosen.push(c.id); });
      hostDismiss(cur.filter(c => !pick.includes(c)).map(c => c.id));
      if (d.mehr_sehen || d.noch_eine) { host.keepCurrent = !!d.noch_eine; hostPresentNext(d.noch_eine ? 1 : 2); return; }
      host.stage = 'scene'; host.current = []; hostIdeas();
      logEvent('msg', { role: 'system', text: '🌙 Gewählt: ' + host.chosen.map(id => latestVersion(getFigure(id)).name).join(' & ') });
      return;
    }
    if (d.mehr_sehen || (d.lehnt_ab || []).length >= cur.length) { hostDismiss(cur.map(c => c.id)); hostPresentNext(2); return; }
    return;   // unklar: die Madame fragt in ihrer Antwort einfach noch einmal nach
  }
  // 5.41: Kamen keine Ideen (Netz, unlesbare Antwort), hing der Abend hier fest: die Madame überlegte bis zum Schluss
  if (host.stage === 'scene' && !(host.cards && host.cards.length) && !host.ideaBusy && t) {
    if ((host.ideaTries || 0) < 2) hostIdeas();
    else {
      host.note += '\nDie Madame verabschiedet sich jetzt mit einem letzten Satz und überlässt Til den Gewählten - sie gestalten den Abend selbst.';
      const hc = characters.find(x => x.figureId === host.id); if (hc && !host.chosen.includes(host.id)) conductorExit(hc, 'überlässt ihn den Damen');
      host.stage = 'done'; logEvent('msg', { role: 'system', text: '🌙 Keine Ideen bekommen - der Abend geht frei weiter' });
    }
    return;
  }
  if (host.stage === 'scene' && host.cards && t) {
    const i = hostMatch(t); if (i >= 0 || /(überrasch|egal|du entscheidest|such du)/.test(t)) hostTakeIdea(i >= 0 ? i : Math.floor(Math.random() * host.cards.length));
  }
}
async function hostIdeas() {
  host.ideaBusy = true; host.ideaTries = (host.ideaTries || 0) + 1;
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  const cast = host.chosen.map(id => latestVersion(getFigure(id))).filter(Boolean);
  const sys = `Erotische Rollenspiel-App für Erwachsene (alle über 21, einvernehmlich). Til hat sich für den Abend entschieden für: ${cast.map(v => v.name + ' (' + figureGist(v) + ((v.core || '').match(/Vorlieben[^\\n]*/) ? ' | ' + v.core.match(/Vorlieben[^\\n]*/)[0].slice(0, 120) : '') + ')').join('; ')}. Schlage drei deutlich verschiedene Ideen vor, was sie heute miteinander erleben (Ort, Stimmung, Spiel). ALLES AUF DEUTSCH.
Antworte NUR als JSON: {"ideen": [{"titel": "2-4 Wörter", "teaser": "ein verführerischer Satz", "szene": "3 Sätze Szenenbeschreibung, Til mit du"}]}`;
  try { const j = parseJsonLoose(await callProvider(provider, sys, [{ role: 'user', content: 'Gib das JSON zurück.' }], 0.95, Math.max(700, taskBudget('draft', 700)), { task: 'draft' }));
    host.cards = ((j && j.ideen) || []).slice(0, 3).map(x => ({ title: String(x.titel || ''), teaser: String(x.teaser || ''), scene: String(x.szene || ''), cast: cast.map(v => v.name) })).filter(c => c.title && c.scene);
    if (host.cards.length) logEvent('msg', { role: 'system', text: '🌙 Ideen: ' + host.cards.map(c => c.title).join(' · ') });
  } catch (e) { quietErr(e); } finally { host.ideaBusy = false; }
}
function hostTakeIdea(i) {
  const c = host.cards[i]; if (!c) return; host.chosenCard = i; safeSet('companion_sceneDesc', c.scene);
  host.note += `\nTil hat sich entschieden: „${c.title}". Die Madame verabschiedet sich jetzt mit einem letzten Satz und überlässt ihn den Damen; leitet in die Szene über (Ortswechsel erlaubt): ${c.scene}`;
  const hc = characters.find(x => x.figureId === host.id); if (hc && !host.chosen.includes(host.id)) conductorExit(hc, 'überlässt ihn den Damen');
  host.stage = 'done'; logEvent('msg', { role: 'system', text: `🌙 Abend: „${c.title}"` });
}
function hostMatch(text) {
  if (!host.cards || host.chosenCard >= 0) return -1; const t = String(text || '').toLowerCase();
  const ord = [/\b(erste|1\.?|eins|nummer eins)\b/, /\b(zweite|2\.?|zwei|nummer zwei)\b/, /\b(dritte|3\.?|drei|nummer drei)\b/];
  for (let i = 0; i < host.cards.length; i++) if (ord[i].test(t)) return i;
  for (let i = 0; i < host.cards.length; i++) { const w = host.cards[i].title.toLowerCase().split(/\s+/).filter(x => x.length > 4); if (w.some(x => t.includes(x))) return i; }
  return -1;
}
function hostBlock() {
  if (!host.id || !host.stage) return '';
  const hc = characters.find(x => x.figureId === host.id); if (!hc && host.stage !== 'done') return '';
  const hv = hc ? hc.name : ''; let t = '';
  const portrait = id => { const v = latestVersion(getFigure(id)); const core = String(v.core || ''); return `${v.name}: ${figureGist(v)}${(core.match(/Motiv:[^\n]*/) || [''])[0] ? ' | ' + core.match(/Motiv:[^\n]*/)[0].slice(0, 120) : ''}${(core.match(/Vorlieben[^\n]*/) || [''])[0] ? ' | ' + core.match(/Vorlieben[^\n]*/)[0].slice(0, 140) : ''}${v.signature ? ' | Markenzeichen: ' + v.signature.slice(0, 120) : ''}`; };
  if (host.stage === 'smalltalk') t = `\n\nABENDBEGLEITUNG - EMPFANG: ${hv} ist die Gastgeberin, die Madame dieses Hauses. Sie empfängt Til persönlich: Begrüßung, Smalltalk, ein bisschen Necken und Quatsch, wie war sein Tag, was ihm heute gefallen würde. Noch niemand anderes ist da. Noch KEINE körperlichen Handlungen mit Til und keine Gerätebewegung - nur Gespräch. Am Ende kündigt sie an, dass sie ihm gleich die Damen des Hauses vorstellt.`;
  else if (host.stage === 'present') { const i = host.introIdx || 0, cur = host.current, now = cur[i];
    t = now ? `\n\nABENDBEGLEITUNG - VORSTELLUNG ${i + 1}/${cur.length}: ${hv} stellt Til jetzt NUR EINE Dame ordentlich vor - ${latestVersion(getFigure(now)).name}: wer sie ist, woher sie kommt, wie sie ist, was sie gern mag und was sie heute Abend hier mit ihm anstellen würde - mit Charme und Witz, wie eine Madame, die ihre Damen präsentiert. ${latestVersion(getFigure(now)).name} sagt selbst ein, zwei Sätze zu Til und zeigt sich in ihrer Art (ihr Markenzeichen darf sie in Worten andeuten).${i > 0 ? ' Die schon Vorgestellte(n) dürfen dazwischenrufen, sticheln, sich messen.' : ''} Noch KEINE Frage, mit wem er gehen will - ${i + 1 < cur.length ? 'gleich kommt die nächste' : 'die Frage kommt in der nächsten Antwort'}. Keine körperlichen Handlungen, keine Gerätebewegung.\nÜber sie: ${portrait(now)}`
      : `\n\nABENDBEGLEITUNG - DIE FRAGE: Alle sind vorgestellt (${cur.map(id => latestVersion(getFigure(id)).name).join(', ')}). Die Damen werben noch ein letztes Mal kurz um ihn, dann fragt ${hv} ihn ausdrücklich: Mit wem von ihnen möchte er gehen - oder soll sie noch eine weitere hereinholen, oder will er gleich alle? Die Antwort ENDET mit dieser Frage; dann wartet sie und erfindet seine Antwort nicht. Keine körperlichen Handlungen, keine Gerätebewegung.${host.chosen.length ? '\nSchon gewählt: ' + host.chosen.map(id => latestVersion(getFigure(id)).name).join(', ') : ''}`; }
  else if (host.stage === 'scene') t = `\n\nABENDBEGLEITUNG - DER ABEND: Til hat gewählt: ${host.chosen.map(id => latestVersion(getFigure(id)).name).join(' & ')}. ${host.cards && host.cards.length ? `${hv} schlägt ihm jetzt verführerisch drei Ideen vor, was sie heute erleben (erzählen, nicht als Liste): ${host.cards.map((c, i) => `${i + 1}) „${c.title}" - ${c.teaser}`).join(' ')}. Er wählt eine - oder sagt „überrasch mich". Bis er gewählt hat, noch keine körperlichen Handlungen und keine Gerätebewegung; die Antwort endet mit ihrer Frage.` : `${hv} lässt die Gewählten mit Til ein wenig plaudern, während sie sich überlegt, was der Abend bringen soll.`}`;
  if (host.note) { t += host.note; host.note = ''; }
  return t;
}
function hostChips() { const el = document.getElementById('hostChips'); if (el) el.remove(); }   // Auswahl jetzt im Gespräch, nicht mehr als kleine Karten
// ---------- 🎧 Hörspiel: mitten in einer Geschichte, die einfach weiterläuft ----------
const HS_WORLDS = [
  ['🏰', 'Schlossintrige', 'Ein Maskenball in einem alten Schloss, Intrigen, Geheimgänge, ein verbotener Brief'],
  ['🚀', 'Raumschiff', 'An Bord eines Forschungsschiffs weit draußen - ein Signal, ein Defekt, zu wenig Platz in den Kabinen'],
  ['🕵️', 'Noir', 'Regnerische Großstadt 1947, eine Bar, ein verschwundener Ring, alle haben etwas zu verbergen'],
  ['🏝️', 'Insel', 'Gestrandet auf einer warmen Insel nach einem Sturm, Dschungel, eine verlassene Villa'],
  ['🧙', 'Fantasy', 'Eine Taverne am Rand eines verzauberten Waldes, ein Auftrag, eine Wette, Magie mit Nebenwirkungen'],
  ['🚗', 'Roadtrip', 'Ein alter Wagen, eine lange Straße durch die Nacht, Motels, Umwege, Geständnisse'],
  ['🎭', 'Theater', 'Hinter den Kulissen einer Premiere - Lampenfieber, Rivalinnen, eine Garderobe mit abschließbarer Tür'],
  ['❄️', 'Hütte', 'Eingeschneit in einer Berghütte, Kaminfeuer, der Strom fällt aus, Geschichten im Dunkeln'],
];
const hsp = { active: false, joined: false, world: null, userStopped: false, invitedAt: 0, plot: null, decided: {}, perAct: 5, baseN: 0, group: false };
const HS_PROMPTS = [
  '(Erzählt die Geschichte weiter - die nächste kleine Szene: etwas passiert, jemand reagiert, die Welt ist hörbar. Kurz halten.)',
  '(Weiter im Hörspiel: bringt die Handlung einen Schritt voran, mit Spannung und einem kleinen Cliffhanger am Ende.)',
  '(Lasst die Geschichte weiterlaufen: Dialog zwischen euch, ein Ereignis, eine Entscheidung. Til ist dabei, muss aber nichts sagen.)',
];
function hsHold() { return hsp.active && !hsp.joined && currentMode === 'live'; }
function hsBlock() {
  if (!hsp.active || currentMode !== 'live') return '';
  if (hsp.joined) return `\n\nHÖRSPIEL - TIL IST EINGESTIEGEN: Jetzt dreht sich alles um ihn (die normalen Regeln oben gelten wieder, auch die Bewegung), aber ihr bleibt in der Welt der Geschichte (${hsp.world ? hsp.world[1] : 'wie bisher'}) - Ort, Stimmung und das bisher Erlebte bleiben. Ist der Moment vorbei, kann die Geschichte weitergehen.`;
  return hsPlotText() + `\n\nHÖRSPIEL (hat Vorrang vor „Wer im Mittelpunkt steht" oben): Ihr erzählt und erlebt gemeinsam eine fortlaufende Geschichte wie in einem Hörspiel - Welt: ${hsp.world ? hsp.world[1] + ' - ' + hsp.world[2] : 'frei'}. Til ist mittendrin, als Begleiter in dieser Welt, muss aber nichts sagen: Ihr redet vor allem MITEINANDER, handelt, erkundet, streitet, flirtet, erlebt etwas. Macht die Welt hörbar (Geräusche, Wetter, Orte, Schritte, Stimmen von Nebenfiguren werden beschrieben, sprechen aber nicht selbst). Jede Antwort bringt die Handlung ein Stück weiter, mit Spannung und kleinen Cliffhangern; jede Figur bleibt in ihrem Charakter und bringt die Geschichte in ihre Richtung. Ab und zu wendet sich eine an Til (eine Frage, ein Blick, eine Hand) - er kann antworten oder die Richtung vorgeben, dann folgt die Geschichte ihm. Gelegentlich - nicht ständig - knistert es, und die Handlung wird sinnlich: dann ladet ihr Til ein, einzusteigen, und setzt dafür den Marker <<einladung>>. Bis er einsteigt, keine Gerätebewegung.${hsp.group ? ' GRUPPE: Ihr seid eine Gruppe mit eigener Dynamik - Paare, Flirts, Eifersucht, alte Geschichten untereinander; die Männer der Gruppe flirten mit den Frauen und kommen ihnen näher, und gemeinsam bezieht ihr Til nach und nach ein und ladet ihn ein.' : ''}${aiCharacters().some(c => c.isNarrator) ? ' ERZÄHLER (Zeilen „Erzähler:"): erzählt wie ein großer Hörbuch-Erzähler - bildhaft, rhythmisch und sinnlich, mit Sinn für Pausen und Atmosphäre; konkrete Eindrücke (Licht, Geruch, Haut, Geräusche) statt allgemeiner Worte; lange fließende Sätze wechseln mit ganz kurzen; ein leises Augenzwinkern, nie hölzern oder neutral; er erzählt, die Figuren sprechen - er nimmt ihnen ihre Sätze nicht weg.' : ''}`;
}
// Handlungsbogen: zu Beginn einmal geplant - damit die Geschichte irgendwohin führt
async function hsPlan() {
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  const cast = aiCharacters().filter(c => !c.isNarrator).map(c => c.name + ' (' + (c.gender === 'maennlich' ? 'Mann, ' : '') + figureGist(c) + ')').join('; ');
  const sys = `Plane eine erotisch knisternde Hörspiel-Folge für Erwachsene (alle über 21, alles einvernehmlich) - wie eine gute Serie: mit Ziel, Geheimnis, Wendungen und einem befriedigenden Ende.
Welt: ${hsp.world ? hsp.world[1] + ' - ' + hsp.world[2] : 'frei'}
Figuren: ${cast}. Til ist mittendrin dabei (Hörer und Mitspieler).
Handwerk wie bei einer richtig guten Serie: konkrete Ziele und Einsätze, Figuren mit eigenen Wünschen, die sich reiben, Humor zwischen den Spannungsmomenten, Orte, die wechseln, Nebenfiguren mit Namen und Eigenart, echte Wendungen statt immer derselben Bedrohung. Keine Endlosschleifen aus Dunkelheit und Klopfen an der Tür.
ALLES AUF DEUTSCH. Gib zurück:
- "titel": Titel der Folge
- "ziel": worum es geht und was auf dem Spiel steht (1 Satz)
- "geheimnis": was erst in Akt 4 herauskommt (1 Satz)
- "wuensche": je Figur ein Satz, was SIE in dieser Folge will (auch von den anderen oder von Til)
- "akte": genau 5 Akte, je {"name": "...", "ort": "wo", "was": "was passiert (1-2 Sätze)", "beats": ["drei konkrete Ereignisse in Reihenfolge"]} - 1 Auftakt/Auftrag, 2 Komplikation, 3 Annäherung (erstes deutliches Knistern, auch zwischen den Figuren), 4 Zuspitzung (das Geheimnis, eine Wendung), 5 Auflösung (sinnlicher Höhepunkt, dann ein Ausblick auf die nächste Folge)
- "entscheidungen": 2 Momente, in denen Til wählt, je {"akt": 2-4, "frage": "Frage an Til in der Du-Form", "a": "Möglichkeit A aus Tils Sicht, kurz, Du-Form oder Ich-Form", "b": "Möglichkeit B, ebenso"}
Antworte NUR als JSON.`;
  try {
    const j = parseJsonLoose(await callProvider(provider, sys, [{ role: 'user', content: 'Gib das JSON zurück.' }], 0.9, Math.max(1100, taskBudget('draft', 1100)), { task: 'draft' }));
    if (j && Array.isArray(j.akte) && j.akte.length >= 3) { hsp.plot = j; hsp.decided = {}; setTimeout(hsSave, 4000); logEvent('msg', { role: 'system', text: `🎧 Folge: „${j.titel || ''}" - ${j.akte.map(a => a.name).join(' → ')}` }); }
  } catch (e) { quietErr(e); }
}
function hsAct() { const n = replyCount() - (hsp.baseN || 0); return Math.min((hsp.plot ? hsp.plot.akte.length : 5) - 1, Math.floor(Math.max(0, n) / (hsp.perAct || 5))); }
function hsPlotText() {
  const P = hsp.plot; if (!P || hsp.joined) return '';
  const k = hsAct(), A = P.akte[k], nxt = P.akte[k + 1], dec = (P.entscheidungen || []).find(d => +d.akt === k + 1 && !hsp.decided[k]);
  const lastAct = k === P.akte.length - 1, n = replyCount() - (hsp.baseN || 0), inAct = n - k * (hsp.perAct || 5);
  const per = hsp.perAct || 5, beats = Array.isArray(A.beats) ? A.beats : [], bi = beats.length ? Math.min(beats.length - 1, Math.floor(inAct * beats.length / per)) : -1;
  const wishes = P.wuensche ? (typeof P.wuensche === 'object' && !Array.isArray(P.wuensche) ? Object.entries(P.wuensche).map(([k2, v2]) => k2 + ': ' + v2).join('; ') : [].concat(P.wuensche).join('; ')) : '';
  return `\n\nHANDLUNGSBOGEN dieser Folge „${P.titel || ''}": Ziel: ${P.ziel || ''} Geheimnis (erst in Akt 4 lüften): ${P.geheimnis || ''}${wishes ? '\nWas jede will: ' + wishes : ''}\nJETZT Akt ${k + 1}/${P.akte.length} „${A.name}"${A.ort ? ' (' + A.ort + ')' : ''}: ${A.was}${bi >= 0 ? `\nIN DIESER ANTWORT passiert konkret: ${beats[bi]}${beats[bi + 1] ? ` (danach: ${beats[bi + 1]})` : ''}` : ''}${nxt ? `\nDanach kommt Akt „${nxt.name}" - steuert darauf zu.` : ''}\nREGELN: Jede Antwort bringt ein NEUES konkretes Ereignis - kein Motiv (Dunkelheit, Klopfen, Kälte …) mehr als zweimal. Humor und Wortgefechte zwischen den Spannungsmomenten. Der Erzähler beschreibt nie, was Til tut oder fühlt - Til entscheidet selbst; erzählt wird, was um ihn herum und mit ihm geschieht. Zwischen den Figuren darf es knistern; mit Til selbst bleibt es bei Andeutungen, bis er einsteigt.`
    + `${dec && inAct >= 1 ? ` ENTSCHEIDUNG für Til in diesem Akt: ${dec.frage} (A: ${dec.a} / B: ${dec.b}) - stellt ihm die Frage in der Szene und wartet kurz; entscheidet er nicht, wählt eine Figur nach ihrem Charakter.` : ''}${lastAct && inAct >= per - 2 ? ' Die Folge geht zu Ende: Auflösung, ein letzter Moment, dann ein Ausblick, wie es nächstes Mal weitergeht.' : ''}`;
}
function hsChoiceChips() {
  let el = document.getElementById('hsChoice'); const P = hsp.plot;
  const k = P && !hsp.joined ? hsAct() : -1, dec = P && k >= 0 ? (P.entscheidungen || []).find(d => +d.akt === k + 1 && !hsp.decided[k]) : null;
  const show = hsp.active && inSession() && dec && (replyCount() - (hsp.baseN || 0)) - k * (hsp.perAct || 5) >= 1;
  if (!show) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'hsChoice'; el.style.cssText = 'position:fixed; left:10px; right:10px; bottom:calc(env(safe-area-inset-bottom,0px) + 178px); z-index:1600; display:flex; flex-direction:column; gap:6px;'; document.body.appendChild(el); }
  const key = k + dec.a; if (el.dataset.k === key) return; el.dataset.k = key;
  el.innerHTML = `<div style="font-size:12px; opacity:0.8; background:rgba(20,12,16,0.9); border-radius:10px; padding:6px 10px;">🔀 ${esc(dec.frage)}</div>` + [dec.a, dec.b].map((o, i) => `<button type="button" class="btn-secondary" data-o="${i}" style="height:auto; padding:9px 12px; text-align:left; background:rgba(20,12,16,0.92);">${i ? 'B' : 'A'} · ${esc(o)}</button>`).join('');
  el.querySelectorAll('button').forEach(b => b.onclick = () => { hsp.decided[k] = true; el.remove(); const o = b.dataset.o === '1' ? dec.b : dec.a; logEvent('msg', { role: 'system', text: '🔀 Entscheidung: ' + o }); autoPlaying = false; setAutoStatus(false); hsp.userStopped = false; const said = 'Ich entscheide mich: ' + o; try { addUserMsg(said); } catch (e) { quietErr(e); } askActive(said); });
}
setInterval(() => { try { hsChoiceChips(); } catch (e) { quietErr(e); } }, 800);
function hsResume() {
  if (!hsp.active || hsp.userStopped || autoPlaying || !inSession() || currentMode !== 'live' || game.running) return;
  const callWait = typeof callActive !== 'undefined' && callActive ? 12000 : 900;
  clearTimeout(hsp.resumeT); hsp.resumeT = setTimeout(function go() { if (!hsp.active || hsp.userStopped || autoPlaying) return; if (typeof callActive !== 'undefined' && callActive && (callBusy || (typeof speechBuffer !== 'undefined' && speechBuffer.length))) { hsp.resumeT = setTimeout(go, 4000); return; } autoPlaying = true; autoStepCount = 0; setAutoStatus(true); runAutoLoop(); }, callWait);
}
function hsChips() {
  let el = document.getElementById('hsChips');
  if (!hsp.active || !inSession() || currentMode !== 'live') { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'hsChips'; el.style.cssText = 'position:fixed; right:10px; bottom:calc(env(safe-area-inset-bottom,0px) + 132px); z-index:1600; display:flex; gap:6px;'; document.body.appendChild(el); }
  const invited = !hsp.joined && Date.now() - hsp.invitedAt < 120000;
  const html = hsp.joined ? '<button type="button" class="btn-secondary hs-back" style="height:38px; padding:0 12px; font-size:13px; background:rgba(20,12,16,0.92);">📖 Zurück zur Geschichte</button>'
    : `<button type="button" class="${invited ? 'btn-primary' : 'btn-secondary'} hs-join" style="height:38px; padding:0 12px; font-size:13px;${invited ? ' box-shadow:0 0 18px rgba(255,90,120,0.6);' : ' background:rgba(20,12,16,0.92);'}">🔥 Einsteigen</button>`;
  if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; const j = el.querySelector('.hs-join'), bk = el.querySelector('.hs-back'); if (j) j.onclick = () => hsJoin(true); if (bk) bk.onclick = () => hsJoin(false); }
}
function hsInvite() { if (!hsp.active || hsp.joined) return; hsp.invitedAt = Date.now(); logEvent('msg', { role: 'system', text: '🎧 Einladung: die Geschichte wird sinnlich - „🔥 Einsteigen" leuchtet' }); try { navigator.vibrate && navigator.vibrate([40, 60, 40]); } catch (e) { quietErr(e); } hsChips(); }
function hsJoin(on) {
  hsp.joined = on; hsChips(); hsSave();
  logEvent('msg', { role: 'system', text: on ? '🎧 Til steigt ein' : '🎧 zurück zur Geschichte' });
  if (on && device1.isConnected() && typeof readyGate !== 'undefined') readyGate = 'ready';
  if (!on) { [device1, device2].forEach(d => { try { d.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); } }); try { edgeSend(0, 0, true); } catch (e) { quietErr(e); } }
  autoPlaying = false; setAutoStatus(false); hsp.userStopped = false;
  askActive(on ? '(Ich steige ein - ich bin jetzt ganz bei euch.)' : '(Erzählt die Geschichte weiter - wo waren wir?)');
}
// Besetzung abwechslungsreich: wer zuletzt oft dran war (Karten, Hörspiele), kommt seltener
function hsPickCast(group) {
  const pool = surprisePool(); let seen = {}; try { seen = JSON.parse(localStorage.getItem('companion_pitchCast') || '{}'); } catch (e) { quietErr(e); }
  const w = f => (seen[(latestVersion(f) || {}).name] || 0);
  const cands = [];
  relList().forEach(x => cands.push([x.fa, x.fb]));
  try { const D = charMapData().filter(d => d.ai); if (D.length >= 3) cmSimilarity(D).far.forEach(p => cands.push([p.a.f, p.b.f])); } catch (e) { quietErr(e); }
  const women = pool.filter(x => x.v.gender !== 'maennlich').map(x => x.f);
  for (let k = 0; k < 8 && women.length >= 2; k++) { const sh = women.slice().sort(() => Math.random() - 0.5); cands.push([sh[0], sh[1]]); }
  let pair = cands.filter(p => p[0] && p[1] && p[0] !== p[1]).map(p => ({ p, sc: w(p[0]) + w(p[1]) + Math.random() * 2 })).sort((a, b) => a.sc - b.sc)[0];
  pair = pair ? pair.p : pool.slice(0, 2).map(x => x.f);
  if (group) {
    const men = pool.filter(x => x.v.gender === 'maennlich').map(x => x.f).sort((a, b) => w(a) - w(b) + Math.random() - 0.5);
    pair = pair.filter(f => (latestVersion(f) || {}).gender !== 'maennlich').slice(0, 2);
    if (men.length) pair.push(men[0]); else showToast('Noch keine männlichen Figuren - unter Figuren anlegen, dann mischen sie mit');
  }
  Object.keys(seen).forEach(k => seen[k] *= 0.9); pair.forEach(f => { const n = (latestVersion(f) || {}).name; if (n) seen[n] = (seen[n] || 0) + 1; }); safeSet('companion_pitchCast', JSON.stringify(seen));
  return pair.filter((f, i, a) => f && a.indexOf(f) === i);
}
function startHoerspiel(world, group) {
  const pool = surprisePool(); if (!pool.length) { showToast('Erst ein paar Figuren anlegen', true); return; }
  try { localStorage.removeItem('companion_hsState'); } catch (e) { quietErr(e); }
  resetSession('Hörspiel'); try { els.transcript.innerHTML = ''; } catch (e) { quietErr(e); }   // 5.41
  const cast = hsPickCast(group);
  hsp.world = world || HS_WORLDS[Math.floor(Math.random() * HS_WORLDS.length)];
  Object.assign(hsp, { active: true, joined: false, userStopped: false, invitedAt: 0, startedAt: Date.now(), group: !!group, plot: null, decided: {}, perAct: 5, baseN: 0 });
  safeSet('companion_guided', '0'); safeSet('companion_conductor', '1');
  const meFig = archiveMeFigure(); switchMode('live'); history = [];
  characters = [meFig ? characterFromVersion(meFig) : null].concat(cast.map(f => characterFromVersion(f))).filter(Boolean); saveCharacters();
  safeSet('companion_sceneDesc', `${hsp.world[1]}: ${hsp.world[2]}. Til ist mitten in dieser Geschichte dabei.`);
  try { renderLivePanel(); } catch (e) { quietErr(e); }
  logEvent('msg', { role: 'system', text: `🎧 Hörspiel: ${hsp.world[1]} mit ${aiCast().map(c => c.name).join(' & ')}` });
  try { localStorage.setItem('companion_spatial', 'true'); } catch (e) { quietErr(e); }
  try { noteRecent('hoerspiel'); } catch (e) { quietErr(e); }
  // Die Geschichte fängt von selbst an - vorher blieb es still, bis Til etwas sagte
  hsPlan().finally(() => {
    try { els.liveStartBtn.click(); } catch (e) { enterLive({}); }
    // Die Sitzung ist nicht immer im selben Augenblick bereit - ein paar Sekunden lang erneut anstoßen
    let tries = 0;
    (function kick() {
      if (!hsp.active || autoPlaying || history.length || ++tries > 8) { if (tries > 8) whyLog('Hörspiel: Start nicht angelaufen (' + (inSession() ? 'Sitzung offen' : 'keine Sitzung') + ', Modus ' + currentMode + ')'); return; }
      try { hsResume(); } catch (e) { quietErr(e); }
      setTimeout(kick, 1500);   // länger als die 0,9 s, die hsResume selbst wartet
    })();
  });
}
async function hsNarratorVoice(btn) {
  let id = localStorage.getItem('companion_narratorFigure'); let f = id && getFigure(id);
  if (!f) { f = figureArchive.find(x => (latestVersion(x) || {}).isNarrator); }
  if (!f) { showToast('Lege zuerst unter Figuren → Erzähler einen Erzähler an', true); return; }
  const c = characterFromVersion(f);
  const female = c.gender === 'weiblich' || /erzählerin/i.test(c.name || '');
  c.voiceDescription = female
    ? 'Mature German female audiobook narrator in her forties, warm velvety alto with a slightly smoky timbre, theatrical yet intimate storytelling, slow deliberate pacing with meaningful pauses, expressive dynamics from hushed whisper to dramatic emphasis, a hint of wry humour, sensual and atmospheric, like a celebrated fantasy audiobook reader. Speaks German.'
    : 'Mature German male audiobook narrator in his forties, deep warm resonant baritone, rich and slightly smoky, theatrical yet intimate storytelling, slow deliberate pacing with meaningful pauses, expressive dynamics from hushed whisper to dramatic emphasis, a hint of wry humour, sensual and atmospheric, like a celebrated fantasy audiobook reader. Speaks German.';
  if (!c.styleExamples || c.styleExamples.length < 100) c.styleExamples = 'Es war eine Nacht, in der selbst der Regen leiser fiel, als wollte er nicht stören. Und doch - irgendwo zwischen dem Knistern des Feuers und dem Atem der anderen begann etwas, das keiner von ihnen je wieder vergessen sollte.';
  await designVoiceForFigure(c, btn, (voiceId) => { c.elevenVoice = voiceId; c.emotional = true; storeCharacterVersion(c, true); saveArchive(); safeSet('companion_narratorFigure', f.id); safeSet('companion_narratorEnabled', 'true'); showToast('Neue Erzählerstimme gesetzt'); });
}
function openHoerspielPicker() {
  const v = document.createElement('div'); v.id = 'hsPick';
  v.style.cssText = 'position:fixed; inset:0; z-index:3000; background:rgba(8,5,7,0.94); color:#fff; overflow:auto; padding:calc(env(safe-area-inset-top,0px) + 18px) 16px 24px;';
  v.innerHTML = `<div style="display:flex; align-items:center;"><h2 style="flex:1; margin:0; font-size:24px;">🎧 Hörspiel</h2><button type="button" class="btn-secondary hp-x" style="width:44px; height:44px; padding:0;">✕</button></div>
    <p class="hint" style="margin:6px 0 14px;">Du bist mitten in einer Geschichte, die einfach weiterläuft - die Figuren erzählen und erleben sie miteinander, mit Raumklang (Kopfhörer!). Du kannst zuhören, mitreden oder die Richtung vorgeben. Wird es sinnlich, leuchtet „🔥 Einsteigen". Den Bildschirm kannst du ausschalten - es spricht weiter, Pause und Weiter gehen über den Sperrbildschirm.</p>
    <label style="display:flex; align-items:center; gap:8px; font-weight:normal; margin:0 0 10px;"><input type="checkbox" class="hp-g" style="width:auto;"><span style="font-size:13.5px;">👥 Gruppe (drei, gern mit einem Mann, der mit den Frauen etwas anfängt und dich einlädt)</span></label>
    <button type="button" class="btn-primary hp-r" style="width:100%; margin-bottom:12px;">🎲 Überrasch mich</button>
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">${HS_WORLDS.map((w, i) => `<button type="button" class="btn-secondary hp-w" data-i="${i}" style="height:auto; padding:12px; text-align:left;"><div style="font-size:22px;">${w[0]}</div><b>${esc(w[1])}</b><div style="font-size:12px; opacity:0.7; margin-top:2px;">${esc(w[2]).slice(0, 70)}…</div></button>`).join('')}</div>`;
  document.body.appendChild(v);
  v.querySelector('.hp-x').onclick = () => v.remove();
  const grp = () => v.querySelector('.hp-g').checked;
  v.querySelector('.hp-r').onclick = () => { const g = grp(); v.remove(); startHoerspiel(null, g); };
  v.querySelectorAll('.hp-w').forEach(b => b.onclick = () => { const g = grp(); v.remove(); startHoerspiel(HS_WORLDS[+b.dataset.i], g); });
  const nb = document.createElement('button'); nb.type = 'button'; nb.className = 'btn-secondary'; nb.style.cssText = 'width:100%; margin-top:14px;'; nb.textContent = '🎙️ Erzählerstimme wie im großen Fantasy-Hörbuch erzeugen';
  nb.onclick = () => hsNarratorVoice(nb); v.appendChild(nb);
  const nh = document.createElement('p'); nh.className = 'hint'; nh.style.marginTop = '6px'; nh.textContent = 'Entwirft bei ElevenLabs eine tiefe, warme, theatralische Erzählstimme (du hörst Proben und wählst) und setzt sie beim Erzähler ein. Der Erzähler muss in der Live-Einrichtung eingeschaltet sein.'; v.appendChild(nh);
}
// Hörspiel-Zustand merken: beim Weitermachen oder nach dem Neuöffnen der App geht es als Hörspiel weiter
function hsHistKey() { const m = (typeof history !== 'undefined' ? history : []).find(x => typeof x.content === 'string'); return m ? String(m.content).slice(0, 80) : ''; }
function hsSave() { try { if (!hsp.world) return; safeSet('companion_hsState', JSON.stringify({ world: hsp.world, plot: hsp.plot, group: hsp.group, joined: hsp.joined, baseN: hsp.baseN || 0, decided: hsp.decided || {}, perAct: hsp.perAct || 5, key: hsHistKey() })); } catch (e) { quietErr(e); } }
function hsRestore() {
  try { const st = JSON.parse(localStorage.getItem('companion_hsState') || 'null'); if (!st || !st.world || !history.length || st.key !== hsHistKey()) return false;
    Object.assign(hsp, { active: true, world: st.world, plot: st.plot, group: st.group, joined: !!st.joined, baseN: st.baseN || 0, decided: st.decided || {}, perAct: st.perAct || 5, userStopped: false, startedAt: Date.now() });
    logEvent('msg', { role: 'system', text: `🎧 Hörspiel fortgesetzt: ${st.world[1]}${st.plot && st.plot.titel ? ' - „' + st.plot.titel + '"' : ''}` }); return true; } catch (e) { return false; }
}
setInterval(() => { try {
  if (hsp.active && !inSession() && Date.now() - (hsp.startedAt || 0) > 5000) { hsSave(); hsp.active = false; }
  if (!hsp.active && inSession() && currentMode === 'live' && Date.now() - (hsp.triedAt || 0) > 4000) { hsp.triedAt = Date.now(); if (hsRestore()) hsResume(); }
  if (hsp.active && Date.now() - (hsp.savedAt || 0) > 10000) { hsp.savedAt = Date.now(); hsSave(); }
  hsChips(); } catch (e) { quietErr(e); } }, 700);
// ---------- 📱 Weitersprechen bei ausgeschaltetem Bildschirm (wie eine Hörbuch-App) ----------
const bgAudio = { el: null, url: null, on: false };
function bgNoiseUrl() {
  if (bgAudio.url) return bgAudio.url;
  const sr = 8000, n = sr * 6, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const w = (o, str) => { for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  let last = 0; for (let i = 0; i < n; i++) { last = last * 0.97 + (Math.random() * 2 - 1) * 0.03; v.setInt16(44 + i * 2, Math.round(last * 40), true); }
  bgAudio.url = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' })); return bgAudio.url;
}
function bgSessionActive() { return inSession() && currentMode === 'live' && ((typeof hsp !== 'undefined' && hsp.active) || guidedOn() || autoPlaying || activeReplies > 0 || (typeof callActive !== 'undefined' && callActive)); }   // 4.25: auch im Anruf - hält die App am Leben, wenn der Bildschirm ausgeht
function bgAudioTick() {
  const want = bgAudioWanted() && bgSessionActive();
  if (want && !bgAudio.on) {
    try { if (!bgAudio.el) { bgAudio.el = new Audio(bgNoiseUrl()); bgAudio.el.loop = true; bgAudio.el.volume = 1; } bgAudio.el.play().then(() => { bgAudio.on = true; logEvent('msg', { role: 'system', text: '📱 Hintergrund-Wiedergabe an - spricht auch bei ausgeschaltetem Bildschirm weiter' }); }).catch(quietErr); } catch (e) { quietErr(e); }
  } else if (!want && bgAudio.on && !inSession()) { try { bgAudio.el.pause(); } catch (e) { quietErr(e); } bgAudio.on = false; }
  if ('mediaSession' in navigator && want) {
    try {
      const cast = aiCharacters().filter(c => !c.isNarrator).map(c => c.name.split(' ')[0]).join(' & ');
      const title = hsp.active && hsp.world ? `Hörspiel · ${hsp.world[1]}` : guidedOn() ? `Abend · ${guidedPhase() || ''}` : 'Live-Gespräch';
      if (!navigator.mediaSession.metadata || navigator.mediaSession.metadata.title !== title || navigator.mediaSession.metadata.artist !== cast) navigator.mediaSession.metadata = new MediaMetadata({ title, artist: cast || 'Notizen', album: 'Notizen' });
      navigator.mediaSession.playbackState = autoPlaying || activeReplies > 0 ? 'playing' : 'paused';
      if (!bgAudio.handlers) {
        bgAudio.handlers = true;
        navigator.mediaSession.setActionHandler('pause', () => { autoPlaying = false; setAutoStatus(false); try { guided.userStopped = true; hsp.userStopped = true; } catch (e) { quietErr(e); } try { if (currentElevenAudio) currentElevenAudio.pause(); } catch (e) { quietErr(e); } [device1, device2].forEach(d => { try { d.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); } }); navigator.mediaSession.playbackState = 'paused'; logEvent('msg', { role: 'system', text: '⏸ Pause über den Sperrbildschirm' }); });
        navigator.mediaSession.setActionHandler('play', () => { try { guided.userStopped = false; hsp.userStopped = false; } catch (e) { quietErr(e); } try { if (currentElevenAudio && currentElevenAudio.paused) currentElevenAudio.play(); } catch (e) { quietErr(e); } if (!autoPlaying) { autoPlaying = true; autoStepCount = 0; setAutoStatus(true); runAutoLoop(); } navigator.mediaSession.playbackState = 'playing'; logEvent('msg', { role: 'system', text: '▶ Weiter über den Sperrbildschirm' }); });
        try { navigator.mediaSession.setActionHandler('nexttrack', () => { if (!autoPlaying) { autoPlaying = true; autoStepCount = 0; setAutoStatus(true); runAutoLoop(); } }); } catch (e) { quietErr(e); }
      }
    } catch (e) { quietErr(e); }
  }
}
setInterval(() => { try { bgAudioTick(); } catch (e) { quietErr(e); } }, 1500);
// ---------- Raumkarte: wo sitzt wer, wer spricht, wer führt gerade das Gerät ----------
function roomMapTick() {
  let el = document.getElementById('roomMap');
  const show = inSession() && currentMode === 'live' && spatialEnabled() && localStorage.getItem('companion_roomMap') !== '0' && aiCharacters().filter(c => !c.isNarrator).length >= 1;
  if (!show) { if (el) el.style.display = 'none'; return; }
  if (!el) { el = document.createElement('div'); el.id = 'roomMap'; el.title = 'Raumkarte - antippen zum Ausblenden';
    // 4.01: Die Karte sitzt jetzt in der Kopfzeile der Bühne (neben dem Namen) statt frei über dem Text - dort verdeckte sie Zeilen.
    el.style.cssText = 'position:relative; flex:none; align-self:center; width:112px; height:112px; transform:scale(0.62); margin:-21px -21px -21px 0; border-radius:50%; background:rgba(15,9,12,0.72); border:1px solid rgba(255,255,255,0.14); pointer-events:auto;';
    el.onclick = () => { safeSet('companion_roomMap', '0'); el.style.display = 'none'; showToast('Raumkarte aus - im Einrichtungsblatt unter „Regeln & Szene" wieder einschaltbar'); };
    const stage = document.getElementById('liveStage');
    if (stage) stage.appendChild(el); else { el.style.position = 'fixed'; el.style.right = '22px'; el.style.top = '150px'; el.style.zIndex = '1500'; document.body.appendChild(el); } }
  el.style.display = '';
  const cast = aiCharacters().filter(c => !c.isNarrator), speak = window.__lastVoiceRole, drive = leadVoice() || motionTint.who;
  const dots = cast.map(c => { const P = posFor(c.name, 'normal'), r = Math.PI / 180, R = P.st === 'oben' || P.st === 'unten' ? 22 : 40, az = P.st === 'hinten' || P.st === 'neben' ? P.az : seatOf(c.name);
    const x = 56 + Math.sin(az * r) * R, y = 56 - Math.cos(az * r) * R, on = c.name === speak, dv = c.name === drive && device1.isConnected && (device1.motionInfo ? device1.motionInfo().running : false);
    return `<div style="position:absolute; left:${x - 11}px; top:${y - 11}px; width:22px; height:22px; border-radius:50%; background:${on ? '#d9b26b' : '#4a3a42'}; color:#fff; font-size:11px; font-weight:700; display:flex; align-items:center; justify-content:center; box-shadow:${dv ? '0 0 0 3px #ff6a5a' : 'none'}; transition:all .3s;">${esc(String(c.name)[0])}</div>${P.st === 'oben' || P.st === 'unten' ? `<div style="position:absolute; left:${x + 8}px; top:${y - 16}px; font-size:10px;">${P.st === 'oben' ? '⬆' : '⬇'}</div>` : ''}`; }).join('');
  el.innerHTML = `<div style="position:absolute; left:51px; top:51px; width:10px; height:10px; border-radius:50%; background:#fff; opacity:0.8;"></div><div style="position:absolute; left:0; right:0; top:2px; text-align:center; font-size:9px; opacity:0.55;">vorn</div>${dots}`;
}
setInterval(() => { try { roomMapTick(); } catch (e) { quietErr(e); } try { if (document.getElementById('hostChips') && (!inSession() || !hostActive() || host.chosen >= 0)) hostChips(); } catch (e) { quietErr(e); } }, 500);
// ---------- Lebendige Bewegung: läuft dieselbe Bewegung lange, atmet sie leicht in Tempo und Länge ----------
const lively = { base: null, at: 0, lastVary: 0, logged: false };
function livelyNote(num, req) { if (num !== 1) return; if (!req || req.muster || req.texture === 'stop' || req.texture === 'hold' || !Number.isFinite(req.low)) { lively.base = null; return; } lively.base = Object.assign({}, req); lively.at = Date.now(); lively.lastVary = 0; lively.logged = false; }
setInterval(() => {
  try {
    if (localStorage.getItem('companion_lively') === '0' || !lively.base || currentMode !== 'live') return;
    if ((typeof ar !== 'undefined' && ar.active) || (typeof g3 !== 'undefined' && g3.active) || Date.now() < sigLockUntil || !device1.isConnected()) return;
    // nur, wenn das Gerät gerade wirklich diese Bewegung fährt - nie nach einem Stopp, im Hörspiel oder beim Warten auf „bereit"
    // (vorher lebte eine alte Bewegung weiter und das Gerät lief im Hörspiel plötzlich los)
    const mi = device1.motionInfo ? device1.motionInfo() : null;
    if (!inSession() || !mi || !mi.running || mi.texture === 'stop' || mi.texture === 'hold' || (typeof hsHold === 'function' && hsHold()) || (typeof readyHoldActive === 'function' && readyHoldActive())) { lively.base = null; return; }
    const now = Date.now(); if (now - lively.at < 18000 || now - lively.lastVary < 8000 + Math.random() * 5000) return;
    const b = lively.base, len = b.high - b.low, f = 1 + (Math.random() * 0.28 - 0.14), lf = 1 + (Math.random() * 0.2 - 0.1), shift = (Math.random() * 2 - 1) * Math.min(60, len * 0.1);
    const nl = Math.max(30, Math.min(990, len * lf)), mid = Math.max(nl / 2, Math.min(999 - nl / 2, (b.low + b.high) / 2 + shift));
    const v = Object.assign({}, b, { bpm: Math.max(8, Math.round((b.bpm || 40) * f)), low: Math.round(mid - nl / 2), high: Math.round(mid + nl / 2) });
    lively.lastVary = now; device1.setMotion(Object.assign(v, { lively: true }));
    if (!lively.logged) { lively.logged = true; logEvent('msg', { role: 'system', text: 'Lebendige Bewegung: dieselbe Bewegung läuft schon eine Weile - sie atmet jetzt leicht in Tempo und Länge.' }); }
  } catch (e) { quietErr(e); }
}, 1000);
function applyMotionItem(num, item) {
  const dev = num === 2 ? device2 : device1;
  if (!item) return;
  if (!/^(markenzeichen|signature|signatur|duett|finale|zusammen)$/i.test(item.muster || '') && sigLocked(num, item.texture === 'stop', item.muster ? 'Muster ' + item.muster : '')) return;
  if (item.muster) {
    const steps = expandPattern(item.muster, item.tempo);
    if (steps) {
      dev.runSequence(tintSteps(steps, num)); tintLog(num); livelyNote(num, null);
      logEvent('msg', { role: 'system', text: `Gerät ${num} ${patternLabel(item)}` });
      return;
    }
    logEvent('msg', { role: 'system', text: `Gerät ${num}: unbekanntes Muster "${item.muster}" - Bewegung läuft weiter wie bisher.` });
    return;
  }
  item = tintMotion(zoneDampMotion(item, num), num);
  dev.setMotion(item); livelyNote(num, item);
  logMotionChoice(num, item);
}

// ---------- Marker-Sprache ----------
// Ein Marker ist ein ZUSTAND (<<low-high@bpm art>>) oder eine FOLGE einmaliger
// Schritte, durch | getrennt: "zu 950 in 2s | zittern 900-950@200 3s |
// halten 1,5s | pendeln 300-800@40". Kommazahlen dürfen deutsch sein.
const MARKER_ANY = /<<([^<>]{1,400})>>/g;
const SEQ_MAX_STEPS = 12;
const secs = (x) => parseFloat(String(x).replace(',', '.'));
const clampMs = (x, lo, hi) => Math.round(Math.max(lo, Math.min(hi, secs(x) * 1000)));
const pos999 = (x) => Math.max(0, Math.min(999, parseInt(x, 10)));

function parseMotionStep(raw) {
  const t = String(raw).trim().toLowerCase().replace(/\s+/g, ' ');
  let m;
  if ((m = t.match(/^(?:zittern|zitter|tremor|vibrieren|vibration|flattern|beben)\s*(\d{1,3})\s*-\s*(\d{1,3})\s*(?:@\s*(\d{1,3}))?\s*(?:(\d+(?:[.,]\d+)?)\s*s\w*)?$/))) {
    return { type: 'osc', low: pos999(m[1]), high: pos999(m[2]), bpm: m[3] ? parseInt(m[3], 10) : 180, texture: 'tremor', ms: m[4] ? clampMs(m[4], 300, 60000) : 0 };
  }
  if ((m = t.match(/^(?:halten|halt|verharren|warten|pause|pausieren|stopp|stop)\s*(\d+(?:[.,]\d+)?)\s*s\w*$/))) {
    return { type: 'hold', ms: clampMs(m[1], 100, 30000) };
  }
  if (/^(?:stopp|stop|aus|ende)$/.test(t)) return { type: 'stop' };
  if ((m = t.match(/^(?:(pendeln|pendel|gleiten|streichen|streicheln|stoßen|stossen|pumpen|welle|wiegen|schwingen|wogen|kreisen|weich)\s*)?(\d{1,3})\s*-\s*(\d{1,3})\s*@\s*(\d{1,3})\s*([a-z]+)?\s*(?:(\d+(?:[.,]\d+)?)\s*s\w*)?$/))) {
    const verb = m[1] || '';
    let texture = m[5] && ['smooth', 'pulse', 'tremor', 'hold', 'stop', 'accel', 'sine', 'zitterhub', 'wellenhub'].includes(m[5]) ? m[5] : m[5] === 'weich' || m[5] === 'rund' ? 'sine' : (/^(sto|pump)/.test(verb) ? 'pulse' : /^(wieg|schwing|wog|kreis|weich|gleit|streich|welle)/.test(verb) ? 'sine' : 'smooth');
    return { type: 'osc', low: pos999(m[2]), high: pos999(m[3]), bpm: parseInt(m[4], 10), texture, ms: m[6] ? clampMs(m[6], 300, 60000) : 0 };
  }
  if ((m = t.match(/^(?:zu|zur|zum|auf|nach|bis|hoch(?:\s+(?:auf|zu|bis))?|runter(?:\s+(?:auf|zu|bis))?|hinauf|hinunter|fahr\w*|gleit\w*)?\s*(\d{1,3})\s*(?:in\s*)?(\d+(?:[.,]\d+)?)\s*s\w*(?:\s+(beschleunigend|schneller\s+werdend|rampe|immer\s+schneller|weich|sanft|rund|abbremsend|bremsend|langsamer\s+werdend))?$/))) {
    return { type: 'move', to: pos999(m[1]), ms: clampMs(m[2], 130, 20000), ease: !m[3] ? false : /weich|sanft|rund/.test(m[3]) ? 'sine' : /brems|langsamer/.test(m[3]) ? 'out' : true };
  }
  // Ein Muster aus dem Bewegungswortschatz: "muster welle schnell"
  // Auch ohne das Wort "muster" ("<<rampe>>") oder vertippt ("mustern").
  if ((m = t.match(/^(muster[n:]?\s+)?([a-zäöüß_]+)(?:\s+(langsam|mittel|schnell))?$/))) {
    const steps = expandPattern(m[2], m[3]);
    if (steps) return { type: 'pattern', steps };
    if (m[1]) return null;
  }
  return null;
}

// Nachsichtig: Füllwörter vorn werden überlesen ("sehr kurze spitze_necken"),
// "lang" heißt "langsam", ein unbekanntes Wort hinter dem Tempo wird zu
// "smooth" - und ein einzelner unverständlicher Schritt fällt allein weg, statt
// die ganze Folge mitzureißen.
function parseMotionStepLoose(raw) {
  let t = String(raw).trim().toLowerCase().replace(/\s+/g, ' ')
    .replace(/\blang\b/g, 'langsam').replace(/\bzügig\b/g, 'mittel').replace(/\bwild\b/g, 'schnell')
    .replace(/\b(\d{4,})\b/g, '999')   // „zu 1000" - die Strecke endet bei 999
    .replace(/^(zu ?halten|stillhalten|still halten|festhalten)\b/, 'halten').replace(/^(verlegt|verlegen|verlege|wechseln|wechsle)\b/, 'pendeln')
    .replace(/^pendulum\b/, 'pendeln').replace(/^(holding|hold|halt|pausiere|pause)\b/, 'halten').replace(/^(slittern|zittern_\b|zitter)\b/, 'zittern').replace(/^(mustern|muttern)\b/, 'muster');
  // Rampe mit steigendem Tempo: "rampe 100-950@40-180 4s" - vier Stufen, jede
  // mit beschleunigenden Hüben, das Tempo zieht von Stufe zu Stufe an.
  let r = t.match(/^(?:rampe|beschleunigen|steigern)\s*(\d{1,3})\s*-\s*(\d{1,3})\s*@\s*(\d{1,3})\s*-\s*(\d{1,3})\s*(?:(\d+(?:[.,]\d+)?)\s*s\w*)?$/);
  if (r) {
    const total = r[5] ? clampMs(r[5], 1000, 60000) : 6000;
    const a = parseInt(r[3], 10), b = parseInt(r[4], 10);
    const steps = [0, 1, 2, 3].map(k => ({ type: 'osc', low: pos999(r[1]), high: pos999(r[2]), bpm: Math.round(a + (b - a) * k / 3), texture: 'accel', ms: k < 3 ? Math.round(total / 4) : 0 }));
    return { type: 'pattern', steps };
  }
  // Ein Muster mit Dauer ("zittern_oben langsam 2s"): die Dauer gilt dem Ganzen.
  r = t.match(/^(?:muster\s+)?([a-zäöüß_]+)(?:\s+(langsam|mittel|schnell))?\s+(\d+(?:[.,]\d+)?)\s*s\w*$/);
  if (r && expandPattern(r[1], r[2])) {
    const steps = expandPattern(r[1], r[2]);
    const last = steps[steps.length - 1];
    if (last && last.type === 'osc' && !last.ms) last.ms = clampMs(r[3], 300, 60000);
    return { type: 'pattern', steps };
  }
  let step = parseMotionStep(t);
  if (step) return step;
  const fixed = t.replace(/(@\s*\d{1,3})\s+[a-zäöüß]+(\s|$)/, (all, bpm, end) => /(smooth|pulse|tremor|accel|hold|stop|zitterhub|wellenhub|sine|weich|rund)/.test(all) ? all : bpm + ' smooth' + end);
  if (fixed !== t && (step = parseMotionStep(fixed))) return step;
  const words = t.split(' ');
  for (let k = 1; k < words.length && k <= 3; k++) {
    step = parseMotionStep(words.slice(k).join(' '));
    if (step) return step;
  }
  return null;
}

function parseMotionCue(content) {
  if (/^\s*edge\b/i.test(String(content))) return { kind: 'edge', inner: String(content).trim(), label: String(content).trim() };
  if (/^\s*(akzent|ort|klopf|morse|rein-?(und-?)?raus)\s+\S/i.test(String(content))) return { kind: 'edge', inner: 'edge ' + String(content).trim(), label: String(content).trim() };   // 5.61: „edge" vorn vergessen
  if (/^\s*(einladung|einsteigen)\s*$/i.test(String(content))) return { kind: 'invite', label: 'einladung' };
  const parts = String(content).split(/\s*[|;]\s*/).filter(Boolean).slice(0, SEQ_MAX_STEPS);
  let steps = parts.map(parseMotionStepLoose);
  const failed = parts.filter((p, k) => !steps[k]);
  steps = steps.filter(Boolean);
  if (!steps.length) return null;
  if (failed.length) logEvent('msg', { role: 'system', text: 'Bewegungsschritt überlesen: ' + failed.join(' | ') });
  // Muster werden zu ihren Schritten ausgeklappt.
  steps = steps.flatMap(x => x.type === 'pattern' ? x.steps : [x]);
  if (steps.length === 1) {
    const st = steps[0];
    if (st.type === 'osc' && !st.ms) return { kind: 'state', motion: { low: st.low, high: st.high, bpm: st.bpm, texture: st.texture } };
    if (st.type === 'stop') return { kind: 'state', motion: { low: 350, high: 650, bpm: 0, texture: 'stop' } };
  }
  return { kind: 'seq', steps, label: parts.join(' | ') };
}

// Die letzte greifbare Position einer Folge - für Rückmeldung und Verlauf.
function cueSummary(cue) {
  if (!cue) return null;
  if (cue.kind === 'state') return cue.motion;
  if (!Array.isArray(cue.steps)) return null;
  for (let k = cue.steps.length - 1; k >= 0; k--) {
    const st = cue.steps[k];
    if (st.type === 'osc') return { low: st.low, high: st.high, bpm: st.bpm, texture: st.texture };
    if (st.type === 'move') return { low: st.to, high: st.to, bpm: 0, texture: 'hold' };
  }
  return null;
}

// Marker werden im Text durch unsichtbare Platzhalter ersetzt, die jede
// weitere Zerlegung (Sternchen, lange Zeilen) unbeschadet überstehen. Erst
// ganz am Ende werden sie zu Positionen im fertigen Text.
const CUE_BASE = 0xE000;
let cueRegistry = [];
function placeholderFor(cue) {
  cueRegistry.push(cue);
  return String.fromCharCode(CUE_BASE + cueRegistry.length - 1);
}
function takeCues(text) {
  const cues = [];
  let clean = '';
  for (const ch of String(text)) {
    const code = ch.charCodeAt(0);
    if (code >= CUE_BASE && code < CUE_BASE + 6000) {
      const cue = cueRegistry[code - CUE_BASE];
      if (cue) cues.push({ at: clean.length, cue });
    } else if (/\s/.test(ch) && (clean === '' || /\s$/.test(clean))) {
      // doppelte Leerzeichen (wo ein Marker stand) gleich hier zusammenfassen,
      // damit die Positionen nicht verrutschen
      continue;
    } else {
      clean += ch;
    }
  }
  const out = clean.replace(/\s+$/, '');
  return { text: out, cues: cues.map(c => ({ at: Math.min(out.length, c.at), cue: c.cue })) };
}

function looksTechnical(line) {
  const body = line.replace(/^[^:{\[\n]{1,24}:\s*/, '').trim();
  // Nur echte Datenstrukturen - "[schmatzt] Text [saugt]" sind Regieanweisungen
  // und wurden vorher samt Text verworfen.
  // 3.94: nur echtes JSON - „[atmet schwer] … [seufzt]" mit einem „ist's" darin flog sonst ganz raus
  if (/^[\[{][\s\S]*[\]}]$/.test(body) && /"[\w ]{1,30}"\s*:|\b(device|position|speed|low|high|bpm|texture)\b\s*:/.test(body)) return true;
  if (/"(device_\d|position|speed|low|high|bpm|texture)"\s*:/.test(body)) return true;
  if (/^```/.test(body)) return true;
  return false;
}

// Bei langen Zeilen schreibt das Modell öfter halbe Marker: "<<zu 200 in 3s}}",
// "<>>>", ">>> lang und tief <<<", "\; \;". Die gültigen werden gerettet, der
// Rest verschwindet, bevor er angezeigt oder vorgelesen wird.
function repairMarkers(line) {
  return String(line)
    .replace(/<<([^<>{}]{1,400})\}\}/g, '<<$1>>')          // "<<zu 200 in 3s}}"
    .replace(/<<\s*>>|<\s*>+|<+\s*>/g, ' ')                 // leere Klammern
    .replace(/>{3,}\s*([^<>]{0,80}?)\s*<{3,}/g, ' $1 ')     // ">>> lang und tief <<<" - nur mit drei Klammern, zwei schließen echte Marker
    .replace(/\\;|::/g, ' ');
}
// Platzhalter der Marker gehören nicht in die Anzeige.
function cleanDisplayText(text) {
  return String(text).replace(/[\uE000-\uF76F]/g, '').replace(/[ \t]{2,}/g, ' ').trim();
}
function stripMarkerDebris(line) {
  return String(line)
    // Bewegungsschritte, die ohne Klammern im Text gelandet sind:
    // "zu 100 in 1s | halten 2s", "pendeln 300-600@40 smooth 3s", "300-700@15"
    .replace(/\b(zu \d{1,3} in [\d.,]+ ?s|halten [\d.,]+ ?s|(?:pendeln|stoßen|stossen|zittern|rampe) \d{1,3}-\d{1,3}@\d{1,3}(?:-\d{1,3})?(?: [a-z]+)?(?: [\d.,]+ ?s)?|\d{1,3}-\d{1,3}@\d{1,3}(?: (?:smooth|pulse|tremor|hold|stop|accel|zitterhub|wellenhub|sine))?|[a-zäöü]+_[a-zäöü_]+(?: (?:langsam|mittel|schnell))?(?: [\d.,]+ ?s)?)\b/gi, ' ')
    .replace(/\bedge \d{1,2}\s*\/\s*\d{1,2}(?: [\d.,]+ ?s)?\b/gi, ' ')
    // ein mitgeschriebener Ablauf: "0-3 s hoch zur Spitze · 3-5 s Stillstand"
    .replace(/\(?\b\d+(?:,\d)?\s?-\s?\d+(?:,\d)?\s?s\b[^·.\n]{0,60}(?:·\s*\d+(?:,\d)?\s?-\s?\d+(?:,\d)?\s?s\b[^·.\n]{0,60})*\)?/g, ' ')
    .replace(/\s·\s/g, ' ')
    .replace(/\s\|\s/g, ' ')
    .replace(/<{1,}|>{1,}|\{\{|\}\}/g, ' ').replace(/[ \t]{2,}/g, ' ');
}

function matchSpeakerName(raw, names) {
  const want = String(raw || '').trim().toLowerCase();
  if (!want) return null;
  const exact = names.find(n => n.toLowerCase() === want);
  if (exact) return exact;
  // Ohne Versionszusatz ("V2", "2.0", "(neu)") und nur der Vorname.
  const base = n => n.toLowerCase().replace(/\([^)]*\)/g, '').replace(/\s+(v\d+|\d+(\.\d+)?)$/i, '').trim();
  const hits = names.filter(n => base(n) === want || base(n).split(/\s+/)[0] === want);
  return hits.length === 1 ? hits[0] : null;   // bei Mehrdeutigkeit lieber nichts raten
}

// Doppeltes aus der Antwort entfernen, bevor es gesprochen wird: manche Modelle wiederholen eine Zeile
// (gleicher Satz einmal als Erzählung, einmal als Rede; oder dieselbe Zeile zweimal) oder einen Satz
// direkt hintereinander. Bewegungsmarker der entfernten Zeile wandern in die vorige.
function dedupeLines(lines, current) {
  const norm = t => String(t || '').replace(/[\uE000-\uF76F]/g, '').replace(/\[[^\]]*\]/g, '').toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();
  const out = [], carry = []; let dropped = 0;
  // auch: Zeile wörtlich schon in der vorigen Antwort (Modell wiederholt sich über die Runden)
  const asst = history.filter(m => m.role === 'assistant' && m.content !== current);
  // 3.84: die letzten vier Antworten, und auch fast gleiche Zeilen (3/4 der Wörter gleich) - die Erzählung wiederholte
  // ganze Sätze nach einigen Runden („Sie gleitet beinahe schmerzhaft langsam …")
  const prevLines = asst.slice(-4).flatMap(m => String(m.content || '').split(/\n+/)).map(l => norm(l.replace(/<<[^>]*>>/g, '').replace(/^[^:*\n]{1,24}:/, ''))).filter(x => x.length >= 20);
  const prevSet = new Set(prevLines);
  const prevWords = prevLines.filter(x => x.split(' ').length >= 8).map(x => new Set(x.split(' ').filter(w => w.length > 3)));
  const nearDup = t => { const w = t.split(' ').filter(x => x.length > 3); if (w.length < 6) return false; return prevWords.some(S => w.filter(x => S.has(x)).length / w.length >= 0.75); };
  for (const ln of lines || []) {
    if (ln && (prevSet.has(norm(ln.text)) || ((lines || []).length > 1 && nearDup(norm(ln.text))))) {
      // 5.41: Die Bewegung der weggelassenen Zeile gilt trotzdem - sie wandert ans Ende der vorigen oder an den Anfang der nächsten
      if (Array.isArray(ln.cues) && ln.cues.length) { const p = out[out.length - 1]; if (p) p.cues = (p.cues || []).concat(ln.cues.map(c => Object.assign({}, c, { at: String(p.text).length }))); else carry.push(...ln.cues.map(c => Object.assign({}, c, { at: 0 }))); }
      dropped++; continue;
    }
    // Satz direkt doppelt in derselben Zeile („Komm her. Komm her." bleibt bei sehr kurzen Sätzen erlaubt)
    if (ln && typeof ln.text === 'string') {
      const sents = ln.text.match(/[^.!?…]+[.!?…]+["“”»«)*]*\s*|[^.!?…]+$/g);
      if (sents && sents.length > 1) {
        const keep = []; sents.forEach(s => { const n = norm(s), prev = keep.length ? norm(keep[keep.length - 1]) : ''; if (n && n === prev && n.split(' ').length >= 4) dropped++; else keep.push(s); });
        ln.text = keep.join('').trim();
      }
    }
    const n = norm(ln && ln.text);
    const dup = n.length >= 14 && out.slice(-4).find(o => { const m = norm(o.text); return m === n || (m.length >= n.length && m.includes(n)); });
    if (dup) { dropped++; if (Array.isArray(ln.cues) && ln.cues.length) { dup.cues = (dup.cues || []).concat(ln.cues.map(c => Object.assign({}, c, { at: String(dup.text).length }))); if (!dup.motion) dup.motion = ln.motion; } continue; }
    if (carry.length && ln) { ln.cues = carry.splice(0).concat(ln.cues || []); }
    out.push(ln);
  }
  if (dropped) logEvent('msg', { role: 'system', text: `Antwort: ${dropped} doppelte Stelle(n) nicht vorgelesen.` });
  return out;
}
// 5.05: Satz-Prüfung vor der Stimme (Forschungsbericht: billiges Sicherheitsnetz statt teurer Nachprüfung).
// Englische Füllwörter werden eingedeutscht, Wörter aus den Anweisungen gestrichen, „Ein Moderatorin" zu „Eine Moderatorin".
// Verdächtige Bindestrich-Fantasiewörter werden nur gezählt und gemeldet (nicht geändert - sonst träfe es echte Wörter).
const LINE_EN = { meanwhile: 'derweil', simply: 'einfach', actually: 'eigentlich', anyway: 'jedenfalls', however: 'aber', maybe: 'vielleicht', really: 'wirklich', directly: 'direkt', honestly: 'ehrlich', finally: 'endlich', slowly: 'langsam', softly: 'sanft', gently: 'sanft', exactly: 'genau', suddenly: 'plötzlich', almost: 'fast', always: 'immer', never: 'nie', perhaps: 'vielleicht', instead: 'stattdessen' };
const LINE_EN_RE = new RegExp('(^|[^\\p{L}])(' + Object.keys(LINE_EN).join('|') + ')(?=$|[^\\p{L}])', 'giu');
// 5.13: Figuren mit englischem/amerikanischem Akzent dürfen englische Wörter einstreuen - das gehört zu ihnen
function speaksEnglishFlavour(name) {
  try { const c = characters.find(x => x.name === name); const a = c && typeof accentOf === 'function' ? accentOf(c) : ''; return /^(English|American|British|Australian|Irish|Scottish|Canadian|Texan|Southern)/i.test(a || ''); } catch (e) { return false; }
}
function fixLine(text, keepEnglish) {
  let s = String(text || ''), notes = [];
  if (!keepEnglish) s = s.replace(LINE_EN_RE, (all, pre, w) => { const de = LINE_EN[w.toLowerCase()]; notes.push(w + '→' + de); return pre + (w[0] === w[0].toUpperCase() ? de[0].toUpperCase() + de.slice(1) : de); });
  s = s.replace(/(^|[^\p{L}])(explizite?[nmrs]?|explicit)(?=$|[^\p{L}])\s?/giu, (all, pre, w) => { notes.push('„' + w + '" gestrichen'); return pre; });
  s = s.replace(/(^|[^\p{L}])([Ee])in (\p{Lu}\p{Ll}+(?:erin|orin|ung|heit|keit|schaft|tät))(?=$|[^\p{L}])/gu, (all, pre, e, noun) => { notes.push(e + 'in ' + noun + '→' + e + 'ine'); return pre + e + 'ine ' + noun; });
  const odd = s.match(/(^|[^\p{L}])(\p{Ll}{3,}-\p{Ll}{2,})(?=$|[^\p{L}])/u);
  if (odd) notes.push('verdächtiges Wort „' + odd[2] + '"');
  if (notes.length) { try { whyLog('Satz-Prüfung: ' + notes.join(', ')); } catch (e) { quietErr(e); } fixLine.count = (fixLine.count || 0) + notes.length; }
  return s.replace(/\s{2,}/g, ' ').trim();
}
function parseEnsembleText(text) {
  // 5.59: Spricht in der ganzen Antwort nur, wer gar nicht dabei ist, kommen diese Figuren dazu. Vorher flogen alle Zeilen
  // raus, und eine Ersatzstimme las die komplette Antwort samt Namen am Stück vor.
  let nurAbwesende = false;
  try {
    const da = characters.map(c => c.name), wer = [...String(text || '').matchAll(/^[^\p{L}\n]*([\p{L}][^:*\n]{1,23}):\s*\S/gmu)].map(m => m[1]);
    nurAbwesende = currentMode === 'live' && !(typeof cpPrivate === 'function' && cpPrivate()) && wer.length > 0 && !wer.some(n => matchSpeakerName(n, da));
  } catch (e) { quietErr(e); }
  const names = characters.map(c => c.name).filter(Boolean);
  const out = [];

  cueRegistry = [];
  text.split(/\n+/).forEach(rawLine => {
    // Alle Marker der Zeile - auch mitten im Satz - werden zu Platzhaltern.
    // Steht nur ein einziger am Zeilenende (die alte Schreibweise), gilt er wie
    // bisher für die ganze Zeile und rückt an ihren Anfang.
    const trimmedLine = repairMarkers(rawLine).trim();
    const found = [...trimmedLine.matchAll(MARKER_ANY)];
    let line = trimmedLine;
    let leadCue = '';
    if (found.length) {
      const onlyAtEnd = found.length === 1 && trimmedLine.slice(found[0].index + found[0][0].length).trim() === '';
      line = trimmedLine.replace(MARKER_ANY, (all, inner) => {
        // 3.94: Wort für Wort aus der Anleitung abgeschriebene Beispiel-Folge - passt fast nie zum Text
        if (shownMotionExamples.has(normMarker(inner))) {
          logEvent('msg', { role: 'system', text: 'Beispiel aus der Anleitung abgeschrieben - verworfen (das Gerät folgt stattdessen den Worten): ' + all.slice(0, 100) });
          return ' ';
        }
        const cue = parseMotionCue(inner);
        if (!cue) {
          // 4.89: Ein erfundenes Steuerwort in Großbuchstaben (<<CITADEL_INVITE>>) ist keine Bewegung - nur erklären, nicht melden
          if (/^\s*[A-Z][A-Z0-9_]{3,}\s*$/.test(inner)) whyLog('Steuerwort der KI ohne Bedeutung entfernt: ' + all.slice(0, 60));
          else logEvent('msg', { role: 'system', text: 'Bewegungsmarker nicht verstanden: ' + all.slice(0, 120) });
          // Steht darin offensichtlich Sprache statt Bewegung ("<< für einen
          // Moment fallen lasse >>"), bleibt der Text erhalten.
          // Nur echte Sprache bleibt stehen ("für einen Moment fallen lasse").
          // Einzelwörter mit Unterstrich ("schnell_oben") sind verunglückte
          // Musternamen und wurden sonst vorgelesen.
          // 5.17: Bewegungswörter („halber Weg, halten", „ganz tief, langsam") sind eine missglückte Anweisung, keine Sprache
          const motionish = /\b(halt(en)?|weg|hub|tempo|takt|tief|hoch|oben|unten|mitte|langsam|schnell\w*|stopp?|pause|zittern|pulse?n?|kurz|lang|voll\w*|halb\w*|ganz)\b/i.test(inner) && inner.trim().split(/\s+/).length <= 5;
          const looksSpoken = !motionish && !/\d/.test(inner) && !/_/.test(inner) && /\S\s+\S/.test(inner.trim());
          return looksSpoken ? ' ' + inner.trim() + ' ' : ' ';
        }
        const ph = placeholderFor(cue);
        if (onlyAtEnd) { leadCue = ph; return ''; }
        return ph;
      }).replace(/[ \t]{2,}/g, ' ').trim();
    }
    line = stripMarkerDebris(line).trim();
    // 3.94: Das Modell plapperte die Spielanweisung nach („DURCHHALTE-CHALLENGE: 3:45 von 10:00 …") -
    // das wurde alle paar Sekunden als Rede der Figur vorgelesen.
    {
      const bodyOnly = line.replace(/[\uE000-\uF76F]/g, '').replace(/^[^:*\n]{1,24}:\s*/, '').trim();
      if (/^\(?\s*(DURCHHALTE-CHALLENGE|DUELL|TURNIER|SPIEL|WETTE|ABSTIMMUNG)\b/.test(bodyOnly) || /^\((?:[^()]*[A-ZÄÖÜ]{6,}[^()]*)\)$/.test(bodyOnly)) {
        logEvent('msg', { role: 'system', text: 'Spielansage aus dem Text entfernt: ' + bodyOnly.slice(0, 80) });
        const keep = line.match(/[\uE000-\uF76F]/g);
        if (keep && out.length) keep.forEach(ch => { const c = takeCues(ch).cues[0]; if (c) out[out.length - 1].cues.push({ at: out[out.length - 1].text.length, cue: c.cue }); });
        return;
      }
    }
    // Platzhalter vor dem Namen würden die Zuordnung zur Figur verhindern.
    const lead = line.match(new RegExp('^[\\uE000-\\uF76F\\s]+'));
    if (lead) { leadCue = lead[0].replace(/\s/g, '') + leadCue; line = line.slice(lead[0].length); }
    const lineMotion = null;
    if (!line.replace(new RegExp('[\\uE000-\\uF76F]', 'g'), '').trim()) return;
    // Manche Modelle schreiben Steuerwerte als JSON mitten in den Dialog, weil
    // die Gerätebeschreibung von Positionen spricht. Das ist kein Gesprochenes
    // und würde vorgelesen - also weg damit, bevor es eine Figur zugeteilt
    // bekommt. Die eigentliche Steuerung kommt ohnehin aus dem Bewegungsaufruf.
    if (looksTechnical(line)) {
      logEvent('msg', { role: 'system', text: 'Technische Zeile aus dem Text entfernt: ' + line.slice(0, 120) });
      return;
    }

    const m = line.match(/^([^:*\n]{1,24}):\s*(.+)$/);
    // Das Modell kürzt Namen gern ab: "Fenja:" für "Fenja Sturm", "Vela:" für
    // "Vela V2". Bisher blieb so eine Zeile unerkannt - der Name stand dann im
    // Text und wurde mit der falschen Stimme vorgelesen.
    let matchedName = m ? matchSpeakerName(m[1], names) : null;
    // Das Modell schreibt manchmal auch Zeilen für mich ("Til: Was meinst du
    // damit?"). Die spreche ich selbst - sie fliegen raus.
    const meName = (characters.find(c => c.isUser) || {}).name;
    if (m && meName && matchSpeakerName(m[1], [meName])) {
      logEvent('msg', { role: 'system', text: 'Zeile für dich verworfen: ' + line.slice(0, 100) });
      return;
    }
    // Spricht eine bekannte Figur, die gar nicht in der Besetzung ist, fliegt
    // die Zeile raus - sonst las sie die erste Figur mit ihrer Stimme vor.
    if (m && !matchedName) {
      const archiveNames = figureArchive.map(f => (latestVersion(f) || {}).name).filter(Boolean);
      // 4.99: Gibt es „Nova" mehrfach im Archiv (Nova, Nova Reyes), ist sie trotzdem abwesend - vorher las Sommer „Nova : …" mit vor
      const want = String(m[1] || '').trim().toLowerCase();
      const absent = matchSpeakerName(m[1], archiveNames) || (want.length >= 3 && !/\s/.test(want) ? archiveNames.find(n => n.toLowerCase().split(/\s+/)[0] === want) : null) || null;
      // 4.27: Hat Til sie gerade selbst gerufen („Felurian rein"), kommt sie jetzt dazu und spricht - statt dass
      // alle ihre Zeilen verworfen werden und er nichts von ihr hört
      if (absent && (absentWanted(absent) || nurAbwesende)) {
        const f = figureArchive.find(x => (latestVersion(x) || {}).name === absent);
        if (f && !characters.some(c => c.figureId === f.id)) { addFigureToCast(f.id); try { ensureVoiceReady(f.id); saveCharacters(); refreshCastViews(); } catch (e) { quietErr(e); } logEvent('msg', { role: 'system', text: `Besetzung: ${absent} ${nurAbwesende ? 'dazugeholt - in der ganzen Antwort sprach niemand aus der Besetzung' : 'auf deinen Wunsch dazugeholt (sie sprach schon mit)'}.` }); showToast(absent.split(' ')[0] + ' ist jetzt dabei'); }
        if (!names.includes(absent)) names.push(absent);
        matchedName = absent;
      } else if (absent) {
        logEvent('msg', { role: 'system', text: 'Zeile einer abwesenden Figur entfernt (' + absent + '): ' + line.slice(0, 100) });
        try { offerAbsentFigure(absent); } catch (e) { quietErr(e); }
        return;
      }
    }
    const body = leadCue + (matchedName ? m[2] : line);
    const speaker = matchedName || 'character';

    // Action can appear inside a character's line too, so the asterisk split
    // still runs on the remainder and wins over the speaker attribution.
    splitIntoSegments(body).forEach(seg => {
      const { text: segText, cues } = takeCues(seg.text);
      if (!segText) {
        // Nur Marker, kein Text: an das vorige Stück hängen, ans Ende.
        const prev = out[out.length - 1];
        if (prev && cues.length) cues.forEach(c => prev.cues.push({ at: prev.text.length, cue: c.cue }));
        return;
      }
      const last = [...cues].reverse().map(c => cueSummary(c.cue)).find(Boolean) || null;
      out.push({
        role: seg.role === 'narrator' ? 'narrator' : speaker,
        text: fixLine(segText, seg.role !== 'narrator' && speaksEnglishFlavour(speaker)),
        motion: last || lineMotion,
        cues,
      });
    });
  });

  return out.length ? out : [{ role: 'character', text: text.trim().replace(/^[\p{L}][^:*\n]{1,23}:\s*/gmu, '') }];   // nie die Namen vorlesen
}

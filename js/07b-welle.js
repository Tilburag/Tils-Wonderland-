// ---------- 5.58: Eigenbau „Welle“ 2.0 - 7 Motoren, Bluetooth oder WLAN, an den Stroker gekoppelt ----------
// Die Muster rechnet der ESP selbst (100-mal pro Sekunde). Hier stehen dieselben Formeln noch einmal: für die Vorschau,
// für den Edge 2 und für die alte Firmware. Reihenfolge der Motoren: Kopf, Wölbung, Damm, Ei links, Ei rechts, Damm vorn, Hinten.
const W7_POS = [1, 0.66, 0.33, 0, 0, 0.16, 0.45], W7_SEITE = [0, 0, 0, -1, 1, 0, 0], W7_RING = [0.7, 0.86, 0.3, 0, 0, 0.15, 0.48];
const W7_AUSGLEICH = [0.2, 0.9, 0.22, 0.77, 0.77, 0.23, 1], W7_BREITE = 0.2;
const W7_NAMEN = ['Kopf', 'Wölbung', 'Damm', 'Ei links', 'Ei rechts', 'Damm vorn', 'Hinten'];
const W7_ORTE = { kopf: [0], innen: [0, 1], wölbung: [1], damm: [2, 5], links: [3], rechts: [4], hoden: [3, 4], eier: [3, 4], vorn: [5], hinten: [6], eingang: [6], überall: [0, 1, 2, 3, 4, 5, 6] };
// Name im Marker -> [Nummer in der Firmware, Beschreibung]
const W7_MUSTER = {
  aufwärts: [1, 'Welle von außen nach innen'], abwärts: [2, 'Welle von innen nach außen'], brandung: [3, 'Welle hinauf und wieder hinunter'], pingpong: [4, 'innen und außen im Wechsel'],
  pulskette: [5, 'kurze Stöße wandern nach innen, jeder stärker'], anschwellen: [6, 'Wellen werden über 20 s schneller und stärker'], herzschlag: [7, 'Doppelschlag wie ein Herz'], atem: [8, 'langsames An- und Abschwellen'],
  funkeln: [9, 'kleine zufällige Funken überall'], necken: [10, 'kurz antippen, lange Pause, ein Stoß'], dauer: [11, 'alles gleichmäßig'], gewitter: [12, 'leises Grollen mit plötzlichen Schlägen'],
  'links-rechts': [13, 'die Eier abwechselnd'], zickzack: [14, 'Welle nach innen, unten abwechselnd links und rechts'], kreisen: [15, 'läuft ohne Pause im Kreis'], regen: [16, 'einzelne Tropfen, die immer dichter werden'],
  zusammenlaufen: [17, 'von außen und innen aufeinander zu, dann ein Schlag'], aufblühen: [18, 'breitet sich von der Mitte nach beiden Seiten aus'], doppelwelle: [19, 'zwei Wellen direkt hintereinander'], echo: [20, 'außen ein Stoß, innen hallt er nach'],
  treppe: [21, 'Stufe für Stufe stärker'], kraulen: [22, 'nur außen, lebendig flatternd'], sturm: [23, 'wild durcheinander'], puls: [24, 'alles gemeinsam im Sekundentakt'],
  roulette: [25, 'rennt herum, wird langsamer und bleibt irgendwo stehen'], countdown: [26, 'drei Schläge, kurze Stille, dann voll'], schnurren: [27, 'leises Schnurren'], vortasten: [28, 'jedes Mal ein Stück weiter hinein, dann ganz'], duell: [29, 'innen gegen außen, immer schneller'],
};
const W7_ALIAS = { aufwaerts: 'aufwärts', hoch: 'aufwärts', abwaerts: 'abwärts', runter: 'abwärts', welle: 'aufwärts', wechsel: 'pingpong', kitzeln: 'kraulen', beide: 'dauer', seiten: 'links-rechts', aufbluehen: 'aufblühen', regentropfen: 'regen', kreis: 'kreisen' };
const w7Name = k => W7_MUSTER[k] ? k : W7_ALIAS[k] || '';
const w7NurNeu = k => !!W7_MUSTER[k] && W7_MUSTER[k][0] >= 15 && !/^(echo|treppe|sturm|puls)$/.test(k) || /^(funkeln|dauer|gewitter)$/.test(k);
const w7Rnd = s => { s >>>= 0; s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return (s % 1000) / 1000; };
const w7Mul = (a, b) => Math.imul(a >>> 0, b) >>> 0;
function w7Muster(nr, ch, t) {
  const p = W7_POS[ch], s = W7_SEITE[ch], w = W7_BREITE, fr = x => ((x % 1) + 1) % 1, F = Math.floor, g = (x, m, b) => wpWave(x, m, b);
  switch (nr) {
    case 1: return g(p, fr(t / 1.6) * 1.5 - 0.25, w);
    case 2: return g(p, 1.25 - fr(t / 1.6) * 1.5, w);
    case 3: return g(p, wpTri(t / 3.2) * 1.4 - 0.2, w * 1.35);
    case 4: return (F(t / 0.6) % 2 === 0) === (p > 0.5) ? 1 : 0;
    case 5: { const k = Math.round(p * 3); return Math.abs(t % 1.6 - (0.15 + 0.2 * k)) < 0.08 ? 0.45 + 0.55 * k / 3 : 0; }
    case 6: return (0.25 + 0.75 * Math.min(1, t / 20)) * g(p, fr(wpSwellPhase(t)) * 1.5 - 0.25, w);
    case 7: { const b = t % 1.1; return (b < 0.12 || (b > 0.25 && b < 0.37) ? 1 : 0.05) * (0.5 + 0.5 * p); }
    case 8: return (0.5 - 0.5 * Math.cos(t * 2 * Math.PI / 5)) * (0.6 + 0.4 * p);
    case 9: return w7Rnd(w7Mul(F(t * 9), 7919) + ch * 104729 + 1) > 0.7 ? 1 : 0.08;
    case 10: { const b = t % 4; return b > 3.2 ? 1 : b < 0.3 ? 0.5 : 0; }
    case 11: return 1;
    case 12: return w7Rnd(w7Mul(F(t * 1.5), 2654435761) + 3) > 0.8 ? 1 : Math.max(0, 0.1 + 0.2 * Math.sin(t * 3 + ch));
    case 13: return s === 0 ? 0 : (F(t / 0.45) % 2 === 0) === (s < 0) ? 1 : 0;
    case 14: return s !== 0 && (F(t / 1.6) % 2 === 0) !== (s < 0) ? 0 : g(p, fr(t / 1.6) * 1.5 - 0.25, w);
    case 15: { let d = Math.abs(W7_RING[ch] - fr(t / 1.8)); d = Math.min(d, 1 - d); return g(d, 0, 0.13); }
    case 16: { const n = F(t / 0.22); if (w7Rnd(w7Mul(n, 6151) + 7) > 0.25 + 0.6 * wpTri(t / 12)) return 0; return F(w7Rnd(w7Mul(n, 12289) + 5) * 7) === ch && t % 0.22 < 0.13 ? 1 : 0; }
    case 17: { const c = fr(t / 2.4); if (c > 0.72) return c < 0.92 ? 1 : 0; const a = c / 0.72 * 0.42; return Math.max(g(p, a, 0.16), g(p, 1 - a * 1.38, 0.16)) * 0.7; }
    case 18: { const c = fr(t / 2); return (1 - 0.5 * c) * g(Math.abs(p - 0.42), c * 0.75 - 0.05, 0.15); }
    case 19: { const c = fr(t / 2.4); return Math.max(g(p, c * 1.5 - 0.25, 0.16), g(p, fr(c + 0.5) * 1.5 - 0.25, 0.16)); }
    case 20: { const c = t % 1.4; if (p < 0.4) return c < 0.25 ? 1 : 0; return c > 0.45 && c < 0.7 ? 0.7 : c > 0.9 && c < 1.1 ? 0.35 : 0; }
    case 21: return 0.2 * Math.min(5, F(t / 1.5) + 1);
    case 22: return p < 0.3 ? Math.min(1, 0.35 + 0.65 * Math.abs(Math.sin(t * 5.3 + ch * 2.1) * Math.sin(t * 2.1 + ch))) : 0;
    case 23: return w7Rnd(w7Mul(F(t / 0.3), 7919) + ch * 104729 + 9) * 0.85 + 0.15;
    case 24: return t % 1 < 0.35 ? 1 : 0.08;
    case 25: { const c = t % 8, x = Math.min(c, 5) / 5, ziel = F(w7Rnd(w7Mul(F(t / 8), 7741) + 11) * 6), schritt = F(23.999 * (1 - (1 - x) * (1 - x))), hier = ((ziel + schritt - 23) % 6 + 6) % 6; if (c > 7.2 || [3, 5, 2, 6, 1, 0][hier] !== (ch === 4 ? 3 : ch)) return 0; return c > 5 ? 1 : 0.6; }
    case 26: { const c = t % 6; if (c < 3) return c % 1 < 0.18 ? 0.4 + 0.2 * F(c) : 0; if (c < 3.3) return 0; return c < 5.3 ? 1 : 0; }
    case 27: return (0.3 + 0.4 * wpTri(t / 2.2)) * (0.55 + 0.45 * Math.sin(t * 2 * Math.PI * 6)) * (p < 0.5 ? 1 : 0.7);
    case 28: { const c = t % 9, k = F(c / 1.8), x = fr(c / 1.8); if (k === 4) return x < 0.6 ? Math.max(0, Math.min(1, (x / 0.6 * 1.2 - p) / 0.15)) : 1 - (x - 0.6) / 0.4; return g(p, 0.2 * (k + 1) * wpTri(x), 0.17) * (0.5 + 0.12 * k); }
    case 29: { const c = t % 12, T = c < 4 ? 0.8 : c < 8 ? 0.5 : 0.3; if (c > 11) return 1; return (F(c / T) % 2 === 0) === (p > 0.5) ? 0.55 + 0.035 * c : 0; }
  }
  return 0;
}
function w7Hub(ch, vorn) { const p = W7_POS[ch], m = vorn * 1.1 - 0.05; return Math.min(1, wpWave(p, m, W7_BREITE * 1.1) + 0.22 * Math.max(0, Math.min(1, (m - p) / 0.15))); }
// Morse: Punkt kurz, Strich lang, / Pause zwischen Buchstaben
const W7_MORSE = { a: '.-', b: '-...', c: '-.-.', d: '-..', e: '.', f: '..-.', g: '--.', h: '....', i: '..', j: '.---', k: '-.-', l: '.-..', m: '--', n: '-.', o: '---', p: '.--.', q: '--.-', r: '.-.', s: '...', t: '-', u: '..-', v: '...-', w: '.--', x: '-..-', y: '-.--', z: '--..', ä: '.-.-', ö: '---.', ü: '..--' };
function w7MorseCode(wort) { return [...String(wort).toLowerCase()].map(c => W7_MORSE[c] || '').filter(Boolean).slice(0, 10).join('/').slice(0, 46); }
function w7Klopf(code, ms) { for (const c of code) { const an = c === '.' ? 130 : c === '-' ? 390 : 0, aus = c === '/' ? 420 : 240; if (ms < an) return 1; ms -= an; if (ms < aus) return 0; ms -= aus; } return 0; }
const w7KlopfMs = code => [...code].reduce((s, c) => s + (c === '.' ? 370 : c === '-' ? 630 : 420), 0);
// Lage 0 (außen) … 1 (ganz innen) einer Rein-und-Raus-Anweisung zur Zeit ms: [Lage jetzt, Ziel des Abschnitts, Dauer, Nummer des Abschnitts]
function w7Fahrt(ov, ms) {
  if (ov.kind === 'rein') return [Math.min(1, ms / ov.ms), 1, ov.ms, 0];
  if (ov.kind === 'raus') return [1 - Math.min(1, ms / ov.ms), 0, ov.ms, 0];
  const n = Math.floor(ms / ov.ms), x = ms / ov.ms - n; return n % 2 ? [1 - x, 0, ov.ms, n] : [x, 1, ov.ms, n];
}
const w7Eigen = ov => !!ov && (/^(rein|raus|reinraus|ort|klopf|deinherz)$/.test(ov.kind) || w7NurNeu(ov.kind));
function w7Tempo(ov) { return ov.kind === 'deinherz' ? Math.max(0.6, Math.min(3, ((typeof hr !== 'undefined' && hr.connected && hr.bpm) || 72) * 1.1 / 60)) : ov.tempo || 1; }
// 7 Stärken 0..1 für eine Anweisung (Vorschau, Edge 2, alte Firmware)
function w7Werte(ov, now) {
  const ms = now - (ov.t0 || now);
  if (/^(rein|raus|reinraus)$/.test(ov.kind)) { const l = w7Fahrt(ov, ms)[0]; return W7_POS.map((p, i) => w7Hub(i, l)); }
  if (ov.kind === 'ort') return W7_POS.map((p, i) => (W7_ORTE[ov.ort] || []).includes(i) ? 0.8 + 0.2 * Math.sin(ms / 250) : 0);
  if (ov.kind === 'klopf') return W7_POS.map(() => w7Klopf(ov.code, ms));
  const nr = ov.kind === 'deinherz' ? 7 : (W7_MUSTER[w7Name(ov.kind)] || [0])[0], t = ms / 1000 * w7Tempo(ov); return W7_POS.map((p, i) => Math.max(0, Math.min(1, w7Muster(nr, i, t))));
}
// Anweisungen, die über die alten Edge-Marker hinausgehen
function w7Command(t) {
  let m; const w = '(?:\\s+(sanft|leicht|zart|mittel|stark|fest|heftig|voll))?', z = '(?:\\s+(\\d+(?:[.,]\\d+)?)\\s*s\\w*)?', num = x => parseFloat(String(x).replace(',', '.')), now = Date.now();
  const setz = (o, ms, amp) => { edge.override = Object.assign({ t0: now, until: now + ms, amp: edgeAmp(amp) }, o); return true; };
  if ((m = t.match(new RegExp('^edge\\s+(rein|hinein|raus|heraus)' + w + z + w + '$')))) return w7Sweep(/rein|hinein/.test(m[1]) ? 'rein' : 'raus', Math.max(0.5, Math.min(8, m[3] ? num(m[3]) : 1.6)) * 1000, edgeAmp(m[2] || m[4]), true);
  if ((m = t.match(new RegExp('^edge\\s+(?:rein[- ]?(?:und[- ])?raus|stoß|stoss|stöße)(?:\\s+(langsam|mittel|schnell))?' + w + z + '$')))) return setz({ kind: 'reinraus', ms: m[1] === 'langsam' ? 1600 : m[1] === 'schnell' ? 420 : 850 }, Math.max(2, Math.min(60, m[3] ? num(m[3]) : 10)) * 1000, m[2]);
  if ((m = t.match(new RegExp('^edge\\s+ort\\s+([a-zäöüß]+)' + w + z + w + '$')))) return W7_ORTE[m[1]] ? setz({ kind: 'ort', ort: m[1] }, Math.max(0.5, Math.min(30, m[3] ? num(m[3]) : 3)) * 1000, m[2] || m[4]) : false;
  if ((m = t.match(new RegExp('^edge\\s+klopf\\w*\\s+(\\d{1,2})' + w + '$')))) { const code = '.'.repeat(Math.max(1, Math.min(12, +m[1]))); return setz({ kind: 'klopf', code }, w7KlopfMs(code) + 600, m[2]); }
  if ((m = t.match(/^edge\s+morse\s+"?„?([a-zäöüß]+)["“]?(?:\s+(sanft|mittel|stark))?$/))) { const code = w7MorseCode(m[1]); return code ? setz({ kind: 'klopf', code }, w7KlopfMs(code) + 600, m[2]) : false; }
  if ((m = t.match(new RegExp('^edge\\s+(?:dein|sein)\\s?herz' + w + z + '$')))) return setz({ kind: 'deinherz' }, Math.max(1, Math.min(60, m[2] ? num(m[2]) : 12)) * 1000, m[1]);
  if ((m = t.match(/^edge\s+(?:kopplung|koppeln)\s+(mit|gegen|gegenläufig|echo|antwort|aus|an)$/))) { if (welleKoppelWahl() === 'aus') return true; welle.koppel = /gegen/.test(m[1]) ? 'gegen' : /echo|antwort/.test(m[1]) ? 'echo' : m[1] === 'aus' ? 'aus' : 'mit'; return true; }
  if ((m = t.match(new RegExp('^edge\\s+(akzent\\s+)?([a-zäöüß-]+)(?:\\s+(langsam|schnell))?' + w + z + w + '$')))) {
    const k = w7Name(m[2]); if (!k) return false;
    const sek = m[5] ? num(m[5]) : m[1] ? 1.5 : 10, amp = m[4] || m[6];
    if (m[1]) return w7Akzent(k, Math.max(0.2, Math.min(8, sek)) * 1000, edgeAmp(amp));
    return setz({ kind: /^(welle|wechsel|kitzeln|beide)$/.test(m[2]) ? m[2] : k, tempo: m[3] === 'langsam' ? 0.6 : m[3] === 'schnell' ? 1.6 : 1 }, Math.max(1, Math.min(60, sek)) * 1000, amp);
  }
  return false;
}
const welleKraft = () => (+localStorage.getItem('companion_edgeStrength') || 70) / 100;
const w7Pct = x => Math.max(0, Math.min(100, Math.round(100 * x)));
// Akzent: legt ein Muster kurz über das, was gerade läuft. Startet nichts aus dem Stand, wenn er nur vom Wort kommt.
function w7Akzent(k, ms, amp, nurLaufend) {
  if (nurLaufend && welleStumm()) return false;
  if (nurLaufend && (!welle.v2 || !welle.laeuft)) return false;
  if (welle.v2 && welleConnected()) { welleLine(`XO${W7_MUSTER[k][0]}:${Math.round(ms)}:${w7Pct(welleKraft() * amp)}`); if (!edgeBleConnected()) return true; }
  if (nurLaufend) return false;
  edge.override = { kind: k, t0: Date.now(), until: Date.now() + ms, amp }; return true;
}
// „hinein“/„heraus“: der Puls läuft einmal durch, und der Stroker fährt - wenn er gerade läuft - genau im selben Tempo mit
function w7Sweep(dir, ms, amp, mitStroker) {
  const now = Date.now(); edge.override = { kind: dir, ms, amp, t0: now, until: now + ms + (dir === 'rein' ? 1800 : 250) };
  try {
    const st = device1.getState() || {}, info = device1.motionInfo(), mode = welleKoppel();
    if (mitStroker && mode !== 'aus' && device1.isConnected() && info.running && st.bpm > 0 && !/tremor|zitterhub|hold|stop/.test(st.texture || '') && st.high - st.low >= 60 && !sigLocked(1, false, 'Mitgehen') && now - (quickRep.stopAt || 0) > 45000)
      device1.runSequence([{ type: 'move', to: (dir === 'rein') === (mode !== 'gegen') ? st.high : st.low, ms, ease: 'sine' }]);
  } catch (e) { quietErr(e); }
  return true;
}
// Wörter im gesprochenen Text: „schiebt … hinein“, „zieht … heraus“
const W7_REIN = /(?<![\p{L}])(?:schieb|steck|gleit|dring|drück|drueck|führ|fuehr|stoß|stöß|stoss|press)\p{L}*(?:\s+[\p{L}-]+){0,7}?\s+(?:rein|hinein)(?![\p{L}])|(?<![\p{L}])führ(?:e|t|st)?(?:\s+[\p{L}-]+){1,5}?\s+ein(?=\s*[.,!?…-]|$)|(?<![\p{L}])(?:dringt?|dringe) (?:in|langsam in|tief in)(?![\p{L}])/giu;
const W7_RAUS = /(?<![\p{L}])(?:zieh|gleit|rutsch)\p{L}*(?:\s+[\p{L}-]+){0,7}?\s+(?:raus|heraus|hinaus)(?![\p{L}])/giu;
function w7WordCues(text) {
  if (!edgeConnected() || localStorage.getItem('companion_welleWorte') === '0') return [];
  const out = []; [['rein', W7_REIN], ['raus', W7_RAUS]].forEach(([dir, re]) => { re.lastIndex = 0; let m; while ((m = re.exec(text))) if (!/(?<![\p{L}])(?:nicht|nie|kein\p{L}*)(?![\p{L}])/iu.test(m[0])) out.push({ at: m.index, dir, word: m[0] }); });
  return out.sort((a, b) => a.at - b.at).filter((x, i, a) => !i || x.at - a[i - 1].at > 25).slice(0, 4);
}
function w7Word(cue) {
  if (!edgeConnected() || welleStumm() || Date.now() - (quickRep.stopAt || 0) < 45000) return;
  const ov = edge.override; if (ov && Date.now() < ov.until && !/zones|rein|raus/.test(ov.kind) && Date.now() - (ov.t0 || 0) < 4000) return;
  w7Sweep(cue.zone, cue.slow ? 2800 : 1500, cue.amp || 0.8, true);
  logEvent('msg', { role: 'system', text: `Welle folgt den Worten „${String(cue.word).slice(0, 40)}": Puls ${cue.zone === 'rein' ? 'von außen nach innen' : 'von innen nach außen'}` });
}
// ---------- Verbindung ----------
const welleKoppelWahl = () => localStorage.getItem('companion_welleKoppel') || 'mit';
const welleKoppel = () => welleKoppelWahl() === 'aus' ? 'aus' : welle.koppel || welleKoppelWahl();
const WELLE_BLE = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
// 5.60: Alles Wichtige zur Welle steht im Protokoll: Antwort des ESP, Grund einer Trennung, Motortest, gestartete Muster
const welleLog = t => logEvent('msg', { role: 'system', text: '〰 Welle: ' + t });
// 5.61: „Bediene bitte die Welle" - die Figur redete nur darüber. Fehlt in der Antwort der Befehl, startet die App ihr Lieblingsmuster.
// „Welle aus" gilt, bis du sie wieder verlangst: Bis dahin starten weder Figuren noch Wörter sie neu.
function welleWunsch(text) {
  const t = String(text || '').toLowerCase().replace(/probier\p{L}*(\s+\p{L}+){0,2}\s+aus(?!\p{L})/gu, 'probiere'); if (!edgeConnected() || !/(?<!\p{L})(welle|plug|vibrator|edge)(?!\p{L})/u.test(t)) return '';
  if (/(?<!\p{L})(aus|ausmachen|ausschalten|stopp?|stoppen|aufhören|anhalten|ruhig stellen)(?!\p{L})/u.test(t)) return 'aus';
  if (/(?<!\p{L})(nicht|kein\p{L}*|ohne|nie)(?!\p{L})/u.test(t)) return '';
  return /(?<!\p{L})(bedien|benutz|start|schalt|mach|nimm|lass|spiel|steuer|aktivier|anmach|anschalt|einschalt|setz|probier)\p{L}*|(?<!\p{L})(an|ein)\s*[.!]?$/u.test(t) ? 'an' : '';
}
const welleStumm = () => Date.now() < (welle.ausBis || 0);
function welleNutzer(text) {   // sofort, noch vor der Antwort
  const w = welleWunsch(text); if (w === 'aus') { welle.ausBis = Date.now() + 3600e3; edge.override = { kind: 'fix', a: 0, b: 0, t0: Date.now(), until: welle.ausBis }; welleLog('auf deinen Wunsch aus, bis du sie wieder verlangst'); }
  else if (w === 'an' && welle.ausBis) { welle.ausBis = 0; edge.override = null; }
  return w;
}
function welleErfuellen(text, lines) {
  if (welleWunsch(text) !== 'an' || !lines.length || lines.some(l => (l.cues || []).some(c => c.cue && c.cue.kind === 'edge' && !/aus$/.test(c.cue.inner)))) return;
  const l = lines.find(x => characters.some(c => c.name === x.role)) || lines[0], m = w7Lieblinge(l.role)[0];
  edgeCommand(`edge ${m} 25s`); welleLog(`${l.role} hat nur davon gesprochen - ihr Lieblingsmuster „${m}" startet trotzdem`);
}
function welleProtokoll() {
  return `Welle: ${welleConnected() ? `verbunden (${welle.tx ? 'Bluetooth' : 'WLAN'}), ${welle.antwort || 'noch keine Antwort'}${welle.info ? ', ' + welle.info : ''}` : 'nicht verbunden'}, Kraft ${Math.round(welleKraft() * 100)} %, Kopplung ${welleKoppelWahl()}, Trennung ${localStorage.getItem('companion_welleTrenn') || '80'}, Verzögerung ${localStorage.getItem('companion_welleLag') || '0'} ms, von allein abgebrochen: ${welle.abbruch || 0}×, gesendet: ${welle.zahl || 0} Bewegungsbefehle${welle.letzte ? ' (zuletzt ' + welle.letzte + ')' : ''}`;
}
function welleOnReply(text) {
  if (/Welle \d/.test(text) && !welle.gemeldet) { welle.gemeldet = true; welle.antwort = text.trim().slice(0, 40); welleLog('antwortet - ' + welle.antwort); }
  let m; if ((m = text.match(/Welle (\d+)\.(\d+)/))) { if (!welle.v2) { welle.v2 = +m[1] >= 2; welle.want7 = ''; if (welle.v2) { welleLine('XT' + (localStorage.getItem('companion_welleTrenn') || '80')); logEvent('msg', { role: 'system', text: 'Welle erkannt: Version ' + m[1] + '.' + m[2] + ', 7 Motoren' }); } } welleUi(); }
  if ((m = text.match(/XB\s+([\d.]+V\s+\d+%)/))) { welle.info = 'Akku ' + m[1]; welleUi(); } else if (/XB\s+Powerbank/.test(text)) { welle.info = 'Powerbank'; welleUi(); }
}
// Zeile senden. Über Bluetooth in Häppchen zu 20 Zeichen; staut es sich, zählt nur der neueste Befehl derselben Art.
function welleLine(line) {
  if (/^(X[GFPOMS]|W(?!0+$))/.test(line)) { welle.zahl = (welle.zahl || 0) + 1; welle.letzte = line.slice(0, 30); }
  welle.sentAt = Date.now();
  if (welle.tx) {
    const art = /^W/.test(line) ? 'W' : line.slice(0, 2); if (/^(XG|XF|XK|W)/.test(line)) welle.queue = welle.queue.filter(l => !l.startsWith(art) || l.includes(' '));
    welle.queue.push(line); if (welle.queue.length > 20) welle.queue.splice(0, welle.queue.length - 20); wellePump(); return true;
  }
  if (!(welle.ws && welle.ws.readyState === 1) || welle.ws.bufferedAmount > 4096) return false;
  try { welle.ws.send(line + '\n'); return true; } catch (e) { quietErr(e); return false; }
}
async function wellePump() {
  if (welle.pumping) return; welle.pumping = true;
  try {
    while (welle.tx && welle.queue.length) {
      const d = new TextEncoder().encode(welle.queue.shift() + '\n');
      for (let a = 0; a < d.length; a += 20) { const tx = welle.tx; if (!tx) break; const teil = d.slice(a, a + 20); if (tx.writeValueWithoutResponse) await tx.writeValueWithoutResponse(teil); else await tx.writeValue(teil); }
    }
  } catch (e) { quietErr(e); } finally { welle.pumping = false; }
}
async function welleBleLink() {
  const dev = welle.dev, server = await dev.gatt.connect(), svc = await server.getPrimaryService(WELLE_BLE);
  const tx = await svc.getCharacteristic(WELLE_BLE.replace('0001', '0002')), rx = await svc.getCharacteristic(WELLE_BLE.replace('0001', '0003'));
  let puffer = ''; const dec = new TextDecoder(); rx.addEventListener('characteristicvaluechanged', ev => { puffer += dec.decode(ev.target.value); let i; while ((i = puffer.indexOf('\n')) >= 0) { welleOnReply(puffer.slice(0, i)); puffer = puffer.slice(i + 1); } if (puffer.length > 500) puffer = ''; });
  await rx.startNotifications(); welle.queue = []; welle.v2 = true; welle.want7 = ''; welle.tx = tx; welle.gemeldet = false; welle.seit = Date.now(); welleLine('D0');
  setTimeout(() => { if (welle.tx === tx && !welle.gemeldet) welleLog('verbunden, antwortet aber nicht - läuft das richtige Programm auf dem ESP?'); }, 4000);
  welleLine('XT' + (localStorage.getItem('companion_welleTrenn') || '80')); welleLine('XB'); welleUi();
}
async function welleAddBle() {
  if (welle.tx) { welleTrennen(); return; }
  if (!navigator.bluetooth) { showToast('Dieser Browser kann kein Bluetooth. Nimm Chrome auf Android oder am Rechner - oder „Im WLAN suchen“.', true); return; }
  try {
    const dev = await navigator.bluetooth.requestDevice({ filters: [{ namePrefix: 'Welle' }], optionalServices: [WELLE_BLE] });
    if (welle.dev !== dev) { welle.dev = dev; dev.addEventListener('gattserverdisconnected', () => { welle.tx = null; welle.queue = []; welle.laeuft = false; welleUi();
      const sek = Math.round((Date.now() - (welle.seit || Date.now())) / 1000), tat = welle.zuletzt ? `, zuletzt: ${welle.zuletzt}` : '';
      if (welle.wantBle) { welle.abbruch = (welle.abbruch || 0) + 1; welleLog(`Verbindung nach ${sek} s von allein abgebrochen${tat} - verbinde neu. Passiert das beim Anlaufen der Motoren, bricht meist die Spannung ein.`); welleBleRetry(0); } else welleLog(`in der App getrennt (nach ${sek} s)`); }); }
    if (welle.want) { welle.want = false; clearTimeout(welle.retry); try { welle.ws && welle.ws.close(); } catch (e) { quietErr(e); } welle.ws = null; }
    welle.wantBle = true; welleUi(); await welleBleLink(); logEvent('msg', { role: 'system', text: 'Welle verbunden (Bluetooth)' }); showToast('Welle verbunden - die Figuren können sie jetzt benutzen');
    welleHallo();
  } catch (e) { welle.wantBle = !!welle.tx; welleUi(); if (!/cancel|abgebrochen|chosen/i.test(e.message)) { showToast('Welle: ' + e.message, true); welleLog('Verbinden fehlgeschlagen - ' + e.message); } }
}
function welleBleRetry(n) {
  if (!welle.wantBle || welle.tx || n > 20) { if (n > 20) { welle.wantBle = false; welleUi(); welleLog('nicht wiedergefunden, Suche beendet'); } return; }
  clearTimeout(welle.bleRetry); welle.bleRetry = setTimeout(async () => { if (!welle.wantBle || welle.tx) return; try { await welleBleLink(); welleLog('wieder verbunden'); showToast('Welle wieder verbunden'); } catch (e) { welleBleRetry(n + 1); } }, Math.min(8000, 1000 + n * 700));
}
function welleTrennen() {
  welle.wantBle = false; clearTimeout(welle.bleRetry); const d = welle.dev;
  if (welle.tx) { welle.queue = []; welleLine('DSTOP'); setTimeout(() => { try { d.gatt.disconnect(); } catch (e) { quietErr(e); } }, 250); }
  welle.koppel = ''; if (welle.want) welleToggle(); welleUi();
}
// kleine Begrüßung: einmal kurz von außen nach innen und zurück, damit man merkt, dass sie da ist
function welleHallo() { welle.zuletzt = 'Begrüßung'; edge.override = { kind: 'reinraus', ms: 700, amp: 0.4, t0: Date.now(), until: Date.now() + 1400 }; }
// Im WLAN suchen: letzte Adresse, welle.local, dann das Heimnetz (gleiches Netz wie Gerät 1)
function welleProbe(ip, ms) {
  return new Promise(ok => {
    let ws, fertig = false; const ende = v => { if (fertig) return; fertig = true; clearTimeout(t); try { ws && ws.close(); } catch (e) { quietErr(e); } ok(v); };
    const t = setTimeout(() => ende(false), ms); try { ws = new WebSocket('ws://' + ip + '/ws'); } catch (e) { ende(false); return; }
    ws.onopen = () => { try { ws.send('D0\n'); } catch (e) { quietErr(e); } }; ws.onmessage = ev => { if (/Welle/.test(String(ev.data || ''))) ende(true); }; ws.onerror = () => ende(false); ws.onclose = () => ende(false);
  });
}
async function welleSuchen() {
  if (welle.sucht) { welle.sucht = false; return; }
  welle.sucht = true; const st = t => { const el = document.getElementById('welleSuchStatus'); if (el) el.textContent = t; }, knopf = document.getElementById('welleSuchBtn');
  if (knopf) knopf.textContent = 'Suche abbrechen';
  const alt = (localStorage.getItem('companion_welleIp') || '').trim(), andere = ['d1', 'd2'].map(d => (localStorage.getItem(`companion_${d}_ip`) || '').trim()); let fund = '';
  try {
    st('Suche an den üblichen Adressen …');
    for (const ip of [alt, 'welle.local', '192.168.4.1'].filter((x, i, a) => x && a.indexOf(x) === i)) { if (!welle.sucht) break; if (await welleProbe(ip, 2500)) { fund = ip; break; } }
    const netz = [alt, ...andere].map(x => (x.match(/^(\d+\.\d+\.\d+)\.\d+/) || [])[1]).filter(Boolean)[0];
    if (!fund && netz && welle.sucht) {
      const liste = []; for (let i = 2; i < 255; i++) if (!andere.some(a => a.startsWith(netz + '.' + i) && !/\d/.test(a[(netz + '.' + i).length] || ''))) liste.push(netz + '.' + i);
      let n = 0; const arbeiter = async () => { while (liste.length && !fund && welle.sucht) { const ip = liste.shift(); st(`Suche im Heimnetz … ${Math.round(++n / 253 * 100)} %`); if (await welleProbe(ip, 1500)) fund = ip; } };
      await Promise.all(Array.from({ length: 16 }, arbeiter));
    }
    if (fund) { safeSet('companion_welleIp', fund); const el = document.getElementById('welleIp'); if (el) el.value = fund; st('Gefunden: ' + fund); if (!welle.want) { welle.want = true; welleConnect(); } }
    else st(welle.sucht ? 'Nicht gefunden. Ist die Welle an und im selben WLAN? Einfacher geht es mit Bluetooth.' : 'Suche abgebrochen.');
  } finally { welle.sucht = false; if (knopf) knopf.textContent = 'Im WLAN suchen'; }
}
// ---------- Senden ----------
const w7Hex = v => 'W' + v.map(x => Math.round(255 * Math.max(0, Math.min(1, x))).toString(16).toUpperCase().padStart(2, '0')).join('');
// Alle 150 ms: Was soll die Welle gerade tun? Gesendet wird nur, wenn sich etwas ändert - sonst reicht das Lebenszeichen.
function welleTakt(a, b, force) {
  if (!welleConnected()) return;
  const now = Date.now(), k = welleKraft(), ov = edge.override && now < edge.override.until ? edge.override : null; let want = '', line = '';
  const setz = (key, l) => { want = key; line = l; };
  if (force && !ov && !a && !b) { welle.stopAt = now; welle.want7 = 'aus'; welle.laeuft = false; welle.echoT && clearTimeout(welle.echoT); welleLine('DSTOP'); return; }
  if (ov) {
    const amp = k * (ov.amp || 1), id = ov.kind + (ov.t0 || 0);
    if (ov.kind === 'fix') { const x = ov.a / 20, y = ov.b / 20, l = w7Hex([x, (x + y) / 2, y, y, y, y, y]); setz(l, l); }
    else if (ov.kind === 'zones') { const v = zoneValue(ov.z, ov.zone, (now - ov.t0) / 1000).map(x => x * k); const l = w7Hex([v[0], v[1], v[2], v[3], v[4], v[2], Math.max(v[0], v[1]) * 0.8]); setz(l, l); }
    else if (ov.kind === 'ort' || ov.kind === 'kopf' || ov.kind === 'arm') { const l = w7Hex((ov.kind === 'ort' ? w7Werte(ov, now) : W7_POS.map((p, i) => (ov.kind === 'kopf') === (i < 2) ? 1 : 0)).map(x => x * amp)); setz(l, l); }
    else if (ov.kind === 'klopf') setz(id, `W00000000000000 XM${ov.code}:${w7Pct(amp)}`);
    else if (/^(rein|raus|reinraus)$/.test(ov.kind)) { const [l, ziel, ms, n] = w7Fahrt(ov, now - ov.t0), rest = Math.max(0, Math.round(ms * (n + 1) - (now - ov.t0))); setz(id + '#' + n, `${n ? '' : `XG${Math.round(l * 999)}:0:${w7Pct(amp)} `}XG${ziel * 999}:${rest}:${w7Pct(amp)}`); }
    else { const nr = ov.kind === 'deinherz' ? 7 : (W7_MUSTER[w7Name(ov.kind)] || [11])[0], tempo = Math.round(w7Tempo(ov) * 20) * 5; setz(id + ':' + tempo, `${welle.want7.startsWith(id) ? '' : 'XP0 '}XS${tempo} XA${w7Pct(amp)} XP${nr}`); }
  } else {
    const info = device1.motionInfo ? device1.motionInfo() : null, L = info ? Math.max(0, Math.min(1, info.level)) : 0, fm = localStorage.getItem('companion_edgeFollow') || 'takt';
    const hub = welleKoppel() !== 'aus' && now - (welle.strokeAt || 0) < Math.max(2500, (welle.strokeMs || 0) + 1200) && now - (welle.stopAt || 0) > 1500 && ((info && info.texture !== 'stop') || now - (welle.passAt || 0) < 2500);
    if (document.hidden && !(bgAudioWanted() && bgSessionActive())) setz('aus', 'W00000000000000');
    else if (hub && !(info && info.running && /tremor|zitterhub/.test(info.texture))) want = 'hub';
    else if (!info || !info.running || info.texture === 'stop') setz('aus', 'W00000000000000');
    else { const art = /tremor|zitterhub/.test(info.texture) ? 0 : info.texture === 'hold' ? 2 : welleKoppel() !== 'aus' || fm === 'welle' ? 1 : fm === 'ruhig' ? 2 : 0; const l = `XF${art}:${Math.round(info.bpm)}:${Math.round(L * 10) * 10}:${w7Pct(k)}`; setz(l, l); }
  }
  welle.laeuft = !!want && want !== 'aus' && !/^W0+$/.test(want);
  if (line && want !== welle.want7) { if (welleLine(line)) welle.want7 = want; } else { welle.want7 = want || welle.want7; if (now - (welle.sentAt || 0) > 800) welleLine('XK'); }
  if (now - (welle.infoAt || 0) > 60000) { welle.infoAt = now; welleLine('XB'); }
}
// Kommt bei JEDER Fahrt des Strokers (js/02, flushTCode): gleiches Ziel, gleiche Dauer. from/to in Gerätelage.
function welleStroke(from, to, ms, minPos, maxPos) {
  if (!welle.v2 || !welleConnected()) return;
  const now = Date.now(), mode = welleKoppel(); if (mode === 'aus' || now - (welle.stopAt || 0) < 1500) return;
  if (edge.override && now < edge.override.until) return;                      // eine Anweisung der Figur läuft gerade
  if (document.hidden && !(bgAudioWanted() && bgSessionActive())) return;
  const info = device1.motionInfo(), pass = now - (welle.passAt || 0) < 400; if (!pass && info.texture === 'stop') return;
  if (/tremor|zitterhub/.test(info.texture) && !pass) return;                 // Zittern ist zu schnell für eine wandernde Welle - läuft als Dauerton über XF
  // Auch ein kurzer Hub schickt die Welle durch den ganzen Weg: gerechnet wird im Bereich, in dem der Stroker gerade fährt
  const r = info.req, eng = !pass && info.running && r && r.high - r.low >= 60, span = Math.max(1, maxPos - minPos), lo = eng ? minPos + r.low / 999 * span : minPos, hi = eng ? minPos + r.high / 999 * span : maxPos;
  let x = Math.max(0, Math.min(1, (to - lo) / Math.max(1, hi - lo))); if (mode === 'gegen') x = 1 - x;
  const staerke = w7Pct(welleKraft() * (0.55 + 0.45 * Math.max(0, Math.min(1, info.level || 0.5)))), line = `XG${Math.round(x * 999)}:${Math.max(0, Math.round(ms))}:${staerke}`;
  const warte = Math.max(0, Math.min(800, +localStorage.getItem('companion_welleLag') || 0)) + (mode === 'echo' ? Math.min(700, ms) : 0);
  welle.strokeAt = now; welle.strokeMs = ms;
  const los = () => { if (!welle.v2 || !welleConnected() || Date.now() - (welle.stopAt || 0) < 1500 || (edge.override && Date.now() < edge.override.until)) return; welleLine(line); welle.want7 = 'hub'; welle.laeuft = true; };
  if (warte) welle.echoT = setTimeout(los, warte); else los();
}
// ---------- Bedienung ----------
async function welleProbe7() {
  if (!welleConnected()) { showToast('Die Welle ist nicht verbunden', true); return; }
  const orte = ['kopf', 'wölbung', 'hinten', 'damm', 'vorn', 'links', 'rechts'], amp = 0.8, lauf = welle.probe = {}, hin = ms => new Promise(r => setTimeout(r, ms));
  const st = t => { const el = document.getElementById('welleProbeStatus'); if (el) el.textContent = t; };
  welleLog('Motortest gestartet');
  if (welle.v2) for (const i of [0, 1, 6, 2, 5, 3, 4]) { if (welle.probe !== lauf || !welleConnected()) { welleLog('Motortest abgebrochen vor ' + W7_NAMEN[i]); return; } welle.zuletzt = 'Motortest ' + W7_NAMEN[i]; st(`Jetzt: ${W7_NAMEN[i]}`); edge.override = { kind: 'ort', ort: '_' + i, t0: Date.now(), until: Date.now() + 1500, amp }; await hin(1700); }
  if (welle.probe !== lauf) return; st('Jetzt: hinein und heraus'); edge.override = { kind: 'reinraus', ms: 1500, amp, t0: Date.now(), until: Date.now() + 6000 }; await hin(6200); if (welle.probe === lauf) { st('Fertig'); welle.probe = null; welleLog('Motortest bis zum Ende gelaufen'); }
}
W7_NAMEN.forEach((n, i) => { W7_ORTE['_' + i] = [i]; });
function welleMusterStart() { const s = document.getElementById('welleMuster'); if (!s) return; if (!edgeConnected()) { showToast('Die Welle ist nicht verbunden', true); return; } welle.zuletzt = 'Muster ' + s.value; welleLog('Muster ' + s.value + ' von Hand gestartet'); edgeCommand('edge ' + s.value + ' 30s'); }
function welleStop() { welle.probe = null; edge.override = null; edgeSend(0, 0, true); }
setTimeout(() => { try {
  const s = document.getElementById('welleMuster'); if (s) s.innerHTML = Object.entries(W7_MUSTER).map(([k, v]) => `<option value="${k}">${k} - ${v[1]}</option>`).join('');
  const f = (id, key, d) => { const el = document.getElementById(id); if (!el) return; if (el.type === 'checkbox') el.checked = localStorage.getItem(key) !== '0'; else el.value = localStorage.getItem(key) || d; };
  f('welleKoppelSel', 'companion_welleKoppel', 'mit'); f('welleTrenn', 'companion_welleTrenn', '80'); f('welleLag', 'companion_welleLag', '0'); f('welleKraftR', 'companion_edgeStrength', '70'); f('welleWorte', 'companion_welleWorte', '');
} catch (e) { quietErr(e); } }, 0);
// Jede Figur hat von selbst zwei Lieblingsmuster (aus dem Namen gerechnet - gilt auch für alte und neue Figuren)
function w7Lieblinge(name) { const k = Object.keys(W7_MUSTER).filter(x => !/^(dauer|puls)$/.test(x)); let h = 7; for (const c of String(name)) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0; const a = h % k.length, b = (a + 1 + (h >>> 8) % (k.length - 1)) % k.length; return [k[a], k[b]]; }
function welleBlock() {
  const wer = characters.filter(c => !c.isUser && !c.isNarrator).slice(0, 6).map(c => `${c.name}: ${w7Lieblinge(c.name).join(', ')}`).join(' · '), kop = welleKoppel();
  return `\n\nVIBRATOR (Eigenbau „Welle“) ist verbunden - ihr bedient ihn komplett. 7 Motoren von außen nach innen: links und rechts (an den Eiern), vorn und damm (am Damm), eingang, wölbung, kopf (ganz innen).
${kop === 'aus' ? 'Ohne Anweisung läuft er im Takt des Strokers mit.' : `KOPPLUNG: Jede Bewegung des Strokers schickt den Puls von selbst durch den Körper - gleiches Tempo, gleiche Dauer (${kop === 'gegen' ? 'gegenläufig: Hülse runter = Puls nach innen' : kop === 'echo' ? 'als Echo: erst der Stroker, dann antwortet die Welle' : 'Hülse hoch = Puls nach innen, Hülse runter = Puls nach außen'}). Dafür ist kein Marker nötig. Umschalten: <<edge kopplung mit>>, <<edge kopplung gegen>>, <<edge kopplung echo>> (Stroker und Welle antworten sich), <<edge kopplung aus>>.`}
HINEIN/HERAUS: <<edge rein 2s>> genau dort, wo etwas eingeführt wird (Puls läuft von außen nach innen), <<edge raus 2s>> beim Herausziehen; der Stroker geht im selben Tempo mit. <<edge rein-raus langsam|mittel|schnell 10s>> für einen ganzen Rhythmus. Klare Wörter wie „schiebt ihn hinein“ oder „zieht ihn heraus“ lösen das auch von selbst aus.
MUSTER (starten; Stärke sanft/mittel/stark, Tempo langsam/schnell, Dauer bis 60s anhängen, z. B. <<edge kreisen schnell sanft 15s>>): ${Object.entries(W7_MUSTER).map(([k, v]) => `${k} (${v[1]})`).join('; ')}. Beenden: <<edge aus>>.
AKZENT (kurz über das Laufende gelegt): <<edge akzent zusammenlaufen stark 2s>>, <<edge akzent funkeln 1s>>.
EINE STELLE: <<edge ort links 3s>>, auch rechts, hoden, damm, vorn, eingang, wölbung, kopf, überall.
SPIELE damit: „Rate, wo“ (eine Stelle kurz antippen und Til raten lassen) · Klopfzeichen <<edge klopf 3>> (zählen lassen, geheime Zeichen verabreden: einmal = ja, zweimal = warte) · Geheimwort <<edge morse ja>> (höchstens 10 Buchstaben) · Roulette (<<edge roulette 8s>> - wo es stehen bleibt, geht es weiter) · <<edge countdown 6s>> (3, 2, 1, dann voll) · Duell zweier Figuren innen gegen außen (<<edge duell 12s>>) · <<edge dein herz 12s>> (schlägt in Tils echtem Puls${typeof hr !== 'undefined' && hr.connected ? '' : ', sobald der Pulsgurt verbunden ist'}) · <<edge schnurren 10s>> fürs Kuscheln.
Lieblingsmuster: ${wer}. Nicht dauernd, sondern passend zur Handlung: ankündigen oder überraschen, danach darauf eingehen, wie Til reagiert. Zwischen Reizen auch mal Ruhe lassen.`;
}

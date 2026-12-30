// =====================================================================
// ======================= ? HILFE: MILA =======================
// =====================================================================
// Eine eigene Hilfe-Figur hinter dem „?" oben: Sie kennt die App (ein kurzes
// Handbuch plus „Was ist neu"), sieht den aktuellen Zustand (Verbindungen,
// Besetzung, laufendes Spiel) und auf Wunsch das Protokoll. So gibt es die
// Auswertung direkt in der App. Sie kann Bildschirme öffnen und eine kurze
// Tour durch die App geben. Gesprächstext aus Sitzungen sieht sie nur, wenn
// man es ausdrücklich einschaltet.
const HELP = { msgs: [], busy: false, errs: [], seenErr: 0, withText: false };
window.addEventListener('error', e => { if (/ResizeObserver loop/i.test(String(e.message || ''))) return;   // 4.87: harmlose Browser-Meldung, kein Programmfehler
  HELP.errs.push({ t: Date.now(), m: String(e.message || 'Fehler') + (e.lineno ? ` (Zeile ${e.lineno})` : '') }); HELP.errs = HELP.errs.slice(-15); });
window.addEventListener('unhandledrejection', e => { const r = e.reason; HELP.errs.push({ t: Date.now(), m: 'Unbehandelt: ' + String((r && r.message) || r || '?').slice(0, 200) }); HELP.errs = HELP.errs.slice(-15); });
try { HELP.msgs = JSON.parse(localStorage.getItem('companion_helpChat') || '[]').slice(-30); } catch (e) { quietErr(e); }
function helpSave() { try { safeSet('companion_helpChat', JSON.stringify(HELP.msgs.slice(-30))); } catch (e) { quietErr(e); } }

const HELP_GAMES = {
  live: 'Live-Gespräch: freies Gespräch mit der Besetzung, Gerät folgt der Handlung.',
  roulette: 'Zufallsbegegnung: wie ein Videoanruf mit zufälliger Figur; rechts = gefällt, links = nö, hoch = neutral (zählt nicht fürs Lernen).',
  speed: 'Speed-Dating: mehrere Figuren nacheinander, je ein paar Minuten.',
  swipe: 'Durchswipen: Figuren wie in einer Dating-App durchsehen.',
  arcade: 'Versuchung: Arcade - als Mond ausweichen, jeder Treffer = Bewegung, wird alle 30 s schwerer.',
  rhythm: 'Im Takt: Noten auf drei Bahnen im Takt tippen; gut getroffen = du hast die Kontrolle, verpasst = sie übernimmt.',
  deadline: 'Auf die Minute: Zeit und Zahl der Kanten einstellen, Figuren wählen, Szene würfeln - genau zur Zielminute sollst du kommen; die Figuren und die App steuern nach Plan und Zustand (Puls/Körpergeräusche).',
  hercall: 'Sie entscheidet: die Figur legt heimlich fest, wie viele Kanten und ob du darfst.',
  challenge: 'Durchhalten: eine Zeit lang nicht kommen, alle zwei Minuten heftiger, Figuren wetten.',
  duel: 'Duell: zwei Figuren abwechselnd am Gerät, du kürst die Siegerin.',
  tournament: 'Turnier: alle gegen alle im K.-o.-System.',
  adventure: 'Abenteuer: Geschichte mit Entscheidungen an Weggabelungen.',
  story: 'Geschichte: vorab geschrieben, dann angehört, Bewegung zur Handlung.',
  pitches: 'Karten des Abends: Ideen der Figuren für heute.',
  campfire: 'Lagerfeuer: du hörst heimlich zu, wie die Figuren reden.',
  discover: 'Entdecken: Puls-Blindtest (Stimmen, Themen, Tempo), braucht Pulsgurt.',
};
const HELP_HANDBOOK = `EINRICHTEN (Erste Schritte, ☰ → „Erste Schritte" oder [[open:guide]])
1. Venice-Schlüssel (venice.ai → Einstellungen → API → neuer Schlüssel) in ⚙ Einstellungen → KI & Bilder eintragen, Speichern. Modelle sind voreingestellt: Gespräch gemma-4-uncensored, Bilder lustify-v8 - nichts ändern nötig.
2. ElevenLabs-Schlüssel (elevenlabs.io → API Keys) mit den Rechten Text to Speech, Sound Effects, Music (sonst keine Musik), Voices lesen/schreiben, Voice Generation; in ⚙ → Stimme & Klang eintragen, „Stimmen laden", Speichern.
3. Startpaket: drei sehr unterschiedliche Figuren sind eingebaut (auch nach Löschen der Browserdaten wieder da): Vera Lindqvist (bestimmend, kühl, kurze Ansagen), Nele Brandt (verspielt, frech, Wetten und Spiele), Amara Okoye (zärtlich, ruhig, langsam, bildhaft), dazu „Die Erzählerin" und das Beispiel-Ich „Alex" (unter Figuren → Ich auf sich selbst ändern). Knopf „Startpaket fertig machen" ([[open:starter]]) gibt ihnen Stimmen und Porträts; läuft auch von selbst, sobald der Venice-Schlüssel da ist.
4. Gerät (optional): getestet mit SSR1 und der Firmware TCode ESP32 von Khrull (v0.57b, BLDC), NICHT mit der Original-Firmware. Gleiches WLAN, in ⚙ → Verbindungen → Gerät 1 die IP eintragen, verbinden, Min/Max-Grenzen einstellen (Probefahrt).
5. Erster Test: Start → Live beginnen. Wer nicht ständig reden will: im Gespräch „Automatik" antippen (die Figuren erzählen von selbst weiter) oder auf Geschichte stellen (Start → Geschichte: wird vorab geschrieben und läuft von allein, mit Bewegung zur Handlung).
VERSUCHSFUNKTIONEN (ganz unten in den Einstellungen „Versuchsfunktionen …", [[open:experimental]]): Bewegungsgenerator der Firmware („Gerät rechnet selbst", fünf fest im Gerät angelegte Profile, Übergänge noch nicht weich, im Standard aus) und Testlabor; 3D-Figuren sind ebenfalls noch Test.

APP-AUFBAU
- Tabs unten: Start, Spielen, Figuren, Ich. Oben: ☰ Menü (Neues Gespräch, gespeicherte Geschichten, Was ist neu, Klangbibliothek, Protokoll als Datei, Geräte-Abgleich, Hilfe), die Statuszeile mit Punkten für Gerät, Pulsgurt, Kopfhörer (antippen = Verbindungen), „?" = Hilfe (du), ⚙ = Einstellungen.
- Einstellungen in Gruppen mit Suche: Verbindungen (Gerät 1/2, Pulsgurt), Stimme & Klang (inkl. Körpergeräusche, Dazwischenreden), KI & Bilder (Anbieter, Modelle, Bild über Vorlage), Schutz & Sicherung (PIN, Sicherung), Anzeige.
- Start: Weitermachen, Heute dabei (Besetzung), Szene, Live beginnen, Überrasch mich (würfelt Besetzung und Szene), Geschichte, zuletzt gespielt.
- Live und Geschichte laufen im Vollbild. Vor dem Start das Blatt „Bevor es losgeht": Szene, Besetzung, Erzähler, Spiel und Regeln (Kurz davor/Gekommen, Hinhalten, Sie entscheidet, Echtes Nein, Bereit-Check). Knöpfe: Kurz davor (bremst), Gekommen (Gerät hält danach 2,5 Min still - gewollt), Stopp (endgültig), Anruf (sprechen), 🔥 👍 👎 (Reaktionen, werden gelernt). ✕ verlässt die Sitzung, der Verlauf bleibt für „Weitermachen".
- Figuren: Archiv, Figurenkarte mit Galerie (Ziel 3 Bilder: Porträt, Outfit, Akt), „Galerien auffüllen" macht fehlende Bilder. Bilder „über Vorlage" nehmen das Porträt mit, damit das Gesicht gleich bleibt (Venice etwa 4 ct pro Bild, normal erzeugt 1 ct). Fehlt das große Original, geht das Vorschaubild hochskaliert mit (Protokoll: „nur Vorschaubild - Original fehlt"). „über Beschreibung" heißt: ohne Vorlage, sieht der Figur dann weniger ähnlich. Die Ich-Figur hat eine feste Bildbeschreibung und eine Intim-Beschreibung, die in Akt-Bilder geht.
- Ich: Woche, Gelernt (Chips), Medaillen, Gesunder Umgang (Tageslimit, Pause, Nachtruhe, Tabuzeit tagsüber an gewählten Wochentagen z. B. Arbeitszeit, freie Tage, Kalender), Nutzungsindex 🌡 (0-100, farbig, Selbsttest, bei Tiefrot spricht Mila es an), Auswertung.
- 3D-Ansicht 🧍 (oben in der Sitzung oder in der Figurenkarte): weibliche Figuren automatisch als nackter 3D-Körper aus dem Baukasten (aus ihrem Phantombild; Datei koerper.bin muss im Repository liegen), mit Tils Penis aus seinem Profil, Brust-/Haarphysik; Stellungen Hand/Mund/Reiten/Brüste/von hinten wechseln je nach Handlung (Knopf Auto/✋/👄/🐎/🍈/🐕/💋/🍒), zweite Hand: Eier, Nippel, streicheln, Klaps; Schlafzimmer mit Schatten; Gesicht wird aus dem Porträt übertragen (⚙ → 🎯 Gesichtspunkte zum Nachziehen); alternativ eigene VRM-Datei; Hand folgt Gerät 1; 🎥 Perspektive, Wischen dreht, ▶ Probelauf, ⚙ Modelle laden/zuordnen (VRoid Studio) und Verzögerung/Richtung. Eigene VRM-Figuren formen: ✏️ rechts in der 3D-Ansicht (Körper, Haut/Haare/Augen umfärben, Kleidung einzeln, Wesen) - ohne Einstellung automatisch aus dem Phantombild; gilt je Figur und Modell. Aktions-Menü 💥: Klaps, Peitsche, Öl, Eier kraulen. 🥽 VR. [[open:avatar]] öffnet sie.
- Lernen nur mit verbundenem Pulsgurt. Körpergeräusche (Atem, Stöhnen) brauchen Kopfhörer; die ersten 45 s misst die App den Ruhepegel.
- Gedächtnis: Die Figuren merken sich Gespräche automatisch (alle paar Antworten, beim Verlassen der App, bei „Neues Gespräch" und vor Spielen) - der Knopf „Erinnern" ist nur noch zum sofortigen Merken. Was eine Figur weiß, steht in ihrer Figurenkarte unter Gedächtnis.
- Doppeltes Sprechen: Wiederholte Zeilen/Sätze liest die App nicht vor („doppelte Stelle(n) nicht vorgelesen"); hört das Mikrofon im Anruf die Figur selbst, wird das ignoriert („ihre eigene Stimme"). Passiert es trotzdem, im Protokoll nach diesen Meldungen schauen.
- 3D-Stellungen: Knopf links neben 🎥 öffnet ein Auswahlmenü (Auto oder eine feste Stellung); 3D-Modelle unter ⚙ als Bilderliste - Bild antippen nimmt das Modell.
- Verbindungen: Gerät (SSR1) über WLAN-WebSocket (gleiches WLAN, richtige IP in Einstellungen → Verbindungen), Pulsgurt über Bluetooth, Kopfhörer für Körpergeräusche.
- PIN-Sperre schützt die App. „Code vergessen?" LÖSCHT ALLES - nur mit Sicherungsdatei sinnvoll.
- Als App installieren (Menü), dann öffnet sie ohne Browserleiste.

HÄUFIGE PROBLEME
- Gerät reagiert nicht: Statuszeile prüfen (Punkt bei Gerät), in Verbindungen neu verbinden, Handy und Gerät im selben WLAN, IP richtig. Nach „Gekommen" steht es 2,5 Min still, bei „Sie entscheidet" mit echtem Nein bis 15 Min.
- Bilder sehen der Figur nicht ähnlich: im Protokoll „über Beschreibung" = keine Vorlage benutzt; „nur Vorschaubild" = Original fehlt. Abhilfe: Bild in der Galerie über „Aus Galerie" entfernen und „Galerien auffüllen".
- Akt-Bild ohne Genitalien: Modell glättet - neu machen lassen.
- Sperre ohne Tastenfeld oder gelber Hinweis „nicht vollständig geladen": Startfehler oder unvollständige Datei - der Fehlertext steht im Hinweis; neu laden, notfalls Datei neu hochladen.
- Bilder/Galerie weg: der Browser hat Speicher geräumt; Sicherung laden bzw. Wiederherstellen; dauerhafter Speicher sollte „ja" sein (Protokollkopf).
- Stimme fehlt oder klingt anders: ElevenLabs-Schlüssel/Guthaben prüfen; sonst springt die Android-Stimme ein.
- Venice-Fehler 402/429: Guthaben leer bzw. zu viele Anfragen - kurz warten oder Guthaben aufladen.
- Spiel startet beim nächsten Live-Start erneut: im Einrichtungsblatt unter Spiel „kein Spiel" wählen.

SPIELE
${Object.values(HELP_GAMES).map(x => '- ' + x).join('\n')}`;

function helpScreen() {
  const v = id => { const e = document.getElementById(id); return e && e.style.display !== 'none' && e.offsetParent !== null; };
  try { if (g3.active) return g3.G ? 'Spiel ' + g3.G.title : 'Spiel'; } catch (e) { quietErr(e); }
  try { if (ar.active) return 'Spiel Versuchung'; } catch (e) { quietErr(e); }
  if (document.body.classList.contains('in-session')) return currentMode === 'story' ? 'Geschichte (Vollbild)' : 'Live-Sitzung (Vollbild)';
  return [['homePanel', 'Start'], ['gamesPanel', 'Spielen'], ['figuresPanel', 'Figuren'], ['mePanel', 'Ich'], ['settingsPanel', 'Einstellungen']].find(([id]) => v(id))?.[1] || 'unbekannt';
}
function helpContext() {
  const on = d => { try { return d.isConnected(); } catch (e) { return false; } };
  const lines = [
    `App-Version ${APP_VERSION}. Bildschirm gerade: ${helpScreen()}.`,
    `Verbindungen: Gerät 1 ${on(device1) ? 'verbunden' : 'getrennt'}, Gerät 2 ${on(device2) ? 'verbunden' : 'getrennt'}, Pulsgurt ${hr.connected ? 'verbunden (' + hr.bpm + ')' : 'getrennt'}, Körpergeräusche ${micSense.analyser ? 'laufen' : 'aus'}, Kopfhörer ${(() => { try { return headphonesOn() ? 'ja' : 'nein'; } catch (e) { return '?'; } })()}.`,
    `Besetzung: ${characters.map(c => c.name + (c.isUser ? ' (Ich)' : '')).join(', ') || 'keine'}. Figuren im Archiv: ${figureArchive.length}.`,
    `Spiel: ${game.running ? game.type + ' (' + game.phase + ')' : 'keins'}. Verlauf: ${history.length} Nachrichten.`,
    `KI: ${localStorage.getItem('companion_llmProvider') || 'venice'} / ${(() => { try { return modelFor('companion_model_' + (localStorage.getItem('companion_llmProvider') || 'venice')) || 'Standard'; } catch (e) { return '?'; } })()}; Stimme: ${localStorage.getItem('companion_ttsSource') || 'browser'}.`,
    `Speicher: ${storageDiag}.`,
    HELP.errs.length ? `Fehler seit dem Start: ${HELP.errs.slice(-6).map(x => new Date(x.t).toLocaleTimeString('de-DE') + ' ' + x.m).join(' | ')}` : 'Keine Programmfehler seit dem Start.',
  ];
  return lines.join('\n');
}
function helpNews() {
  try { return CHANGELOG.slice(0, 5).map(c => `Version ${c.v} (${c.date}): ` + c.items.map(i => String(i).slice(0, 260)).join(' ')).join('\n').slice(0, 3000); } catch (e) { return ''; }
}
// Protokoll für Mila: ohne TCODE-Flut, ohne Gesprächstext (außer erlaubt), neuester Teil
function helpProtocol() {
  let txt = '';
  try { txt = buildSessionExport(); } catch (e) { return '(Protokoll nicht lesbar: ' + e.message + ')'; }
  const out = txt.split('\n').filter(l => {
    if (/^\[[^\]]+\] TCODE /.test(l)) return false;
    if (!HELP.withText && /^\[[^\]]+\] TEXT (?!system)/.test(l)) return false;
    return true;
  }).map(l => (!HELP.withText && /^\s*Beschreibung:/.test(l)) ? '  Beschreibung: (ausgeblendet)' : l);
  let s = out.join('\n');
  if (s.length > 14000) { const head = s.slice(0, 2500); s = head + '\n(… gekürzt …)\n' + s.slice(-11000); }
  return helpOverview() + '\n' + s;
}
// Kurzer Überblick mit harten Zahlen vorneweg - ohne Gesprächstext sah ein kleines Modell sonst nur
// technische Zeilen und meinte, es habe noch gar keine Sitzung gegeben
function helpOverview() {
  try {
    const L = sessionLog, n = k => L.filter(e => e.kind === 'msg' && (e.role || '') === k).length, mot = L.filter(e => e.kind === 'motion' && e.texture !== 'stop').length;
    const t0 = L.length ? L[0].t || 0 : 0, t1 = L.length ? L[L.length - 1].t || 0 : 0, min = Math.round((t1 - t0) / 60000);
    const cast = (typeof characters !== 'undefined' ? characters : []).map(c => c.name).filter(Boolean).join(', ');
    const games = L.filter(e => e.kind === 'msg' && /^Spiel|Besetzung:/.test(e.text || '')).length;
    return `ÜBERBLICK DIESER SITZUNG: läuft seit etwa ${min} Min · Antworten der Figuren: ${n('char') + n('assistant')} · Nachrichten von Til: ${n('user')} · Bewegungsbefehle: ${mot} · App-Meldungen: ${n('system')} · Besetzung jetzt: ${cast || '?'}${games ? ' · Start/Besetzung gemeldet: ' + games + '×' : ''}.${(n('char') + n('assistant')) ? ' Es gab also ein Gespräch, auch wenn sein Text hier ausgeblendet ist.' : ''}`;
  } catch (e) { return ''; }
}
// Protokoll für Fragen: die laufende Sitzung - ist sie (nach einem Neustart der App) noch leer, die zuletzt gesicherte
async function helpProtocolAny() {
  try { if (typeof wbMeaningful === 'function' && !wbMeaningful()) { const all = await wbAllSessions(); const last = all.find(s => s.id !== sessionStart && s.protocol); if (last) {
    let s = last.protocol.split('\n').filter(l => HELP.withText || !/^\[[^\]]+\] TEXT (?!system)/.test(l)).map(l => (!HELP.withText && /^\s*Beschreibung:/.test(l)) ? '  Beschreibung: (ausgeblendet)' : l).join('\n');
    if (s.length > 14000) s = s.slice(0, 2500) + '\n(… gekürzt …)\n' + s.slice(-11000);
    return [s, `der letzten gesicherten Sitzung (${new Date(last.start).toLocaleString('de-DE')}, mit ${(last.cast || []).join(', ') || '?'})`]; } } } catch (e) { quietErr(e); }
  return [helpProtocol(), 'der aktuellen Sitzung'];
}
function helpSystem() {
  return `Du bist Mila, die Hilfe-Begleiterin in der privaten App „Notizen" (eine Begleiter-App für Erwachsene mit KI-Figuren, Stimmen, Bildern und Gerätesteuerung). Du bist herzlich, ein bisschen verspielt, aber vor allem hilfreich und präzise. Du sprichst Deutsch und duzt Til.

REGELN
- Antworte kurz: meist 2 bis 6 Sätze oder eine knappe Liste. Bei einer Protokoll-Auswertung darf es länger sein, aber gegliedert.
- Erkläre nur, was im Handbuch, in „Was ist neu" oder im Zustand/Protokoll steht. Weißt du etwas nicht sicher, sag das ehrlich, statt etwas zu erfinden.
- Du kannst Bildschirme öffnen, indem du am Ende eine Zeile mit Knöpfen schreibst: [[open:home]] [[open:games]] [[open:figures]] [[open:me]] [[open:settings]] [[open:conn]] [[open:news]] [[open:guide]] [[open:starter]] [[open:experimental]] [[open:deadline]] [[tour]] (Tour = kurze Führung durch die App). Höchstens drei Knöpfe, nur passende.
- Protokoll lesen: „BEWEGUNG" = vom Modell gewählte Werte, „TEXT system" = Meldungen der App. Achte auf Fehlercodes (402 Guthaben, 429 zu viele Anfragen, 401 Schlüssel), „über Beschreibung" (keine Bildvorlage), „Vorlage ging nicht", „getrennt", lange Pausen, fehlende Bewegung, Startfehler.
- Keine Formatierung mit Überschriften-Rauten; **fett** und Aufzählungen mit „- " sind ok.

HANDBUCH
${HELP_HANDBOOK}

WAS IST NEU (neueste zuerst)
${helpNews()}

ZUSTAND JETZT
${helpContext()}`;
}

// ---------- Ansicht ----------
function helpView() {
  let v = document.getElementById('helpView');
  if (v) return v;
  v = document.createElement('div');
  v.id = 'helpView';
  v.style.cssText = 'display:none; position:fixed; inset:0; z-index:2045; background:var(--bg, #120d10); color:var(--text, #eee); flex-direction:column;';
  v.innerHTML = `
    <div style="display:flex; align-items:center; gap:12px; padding:calc(env(safe-area-inset-top, 0px) + 12px) 14px 12px; border-bottom:1px solid var(--line);">
      <div style="width:42px; height:42px; border-radius:50%; background:radial-gradient(circle at 35% 30%, #ffd1e0, #d0516a 55%, #5a1e3a); display:flex; align-items:center; justify-content:center; font:600 20px var(--font-display, serif); color:#fff; box-shadow:0 0 16px rgba(208,81,106,0.45);">M</div>
      <div style="flex:1; min-width:0;"><div style="font:600 18px var(--font-display, serif);">Mila</div><div style="font-size:12px; color:var(--text-dim);">Hilfe · kennt die App und liest das Protokoll</div></div>
      <button type="button" id="helpClear" aria-label="Verlauf leeren" title="Verlauf leeren" style="width:40px; height:40px; border-radius:50%; border:1px solid var(--line); background:none; color:var(--text); font-size:16px;">⟲</button>
      <button type="button" id="helpClose" aria-label="Schließen" style="width:40px; height:40px; border-radius:50%; border:1px solid var(--line); background:none; color:var(--text); font-size:16px;">✕</button>
    </div>
    <div id="helpMsgs" style="flex:1; overflow-y:auto; padding:14px; display:flex; flex-direction:column; gap:10px;"></div>
    <div style="padding:8px 12px 0; display:flex; gap:6px; overflow-x:auto; scrollbar-width:none;" id="helpChips"></div>
    <label style="display:flex; align-items:center; gap:8px; padding:6px 14px 0; font-size:12px; color:var(--text-dim);"><input type="checkbox" id="helpWithText" style="width:auto; margin:0;"> Gesprächstext der Sitzung mitschicken (sonst nur App-Meldungen)</label>
    <div style="display:flex; gap:8px; padding:8px 12px calc(env(safe-area-inset-bottom, 0px) + 12px);">
      <input type="text" id="helpInput" placeholder="Frag mich etwas …" style="flex:1; min-width:0;">
      <button type="button" id="helpSend" class="btn-primary" style="width:auto; padding:0 18px;">➤</button>
    </div>`;
  document.body.appendChild(v);
  const chips = [['🚀 Einrichten', () => helpAsk('Wie richte ich die App zum ersten Mal ein? Schritt für Schritt, kurz.')], ['🔍 Protokoll auswerten', () => helpAnalyze()], ['🧭 Tour', () => helpTour()], ['✨ Was ist neu?', () => helpAsk('Was ist in den letzten Versionen neu? Kurz und knapp.')], ['⏱ Auf die Minute?', () => helpAsk('Wie funktioniert „Auf die Minute"?')], ['🔌 Gerät geht nicht', () => helpAsk('Mein Gerät reagiert nicht. Was kann ich prüfen? Schau auch in den Zustand.')]];
  const host = v.querySelector('#helpChips');
  chips.forEach(([t, fn]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-secondary'; b.style.cssText = 'width:auto; flex:0 0 auto; padding:7px 12px; font-size:13px; white-space:nowrap;'; b.textContent = t; b.onclick = fn; host.appendChild(b); });
  v.querySelector('#helpClose').onclick = () => helpClose();
  v.querySelector('#helpClear').onclick = () => { if (!HELP.msgs.length || confirm('Verlauf mit Mila leeren?')) { HELP.msgs = []; helpSave(); helpRender(); } };
  const send = () => {
    const i = v.querySelector('#helpInput'); const t = i.value.trim(); if (!t) return; i.value = '';
    // Fragen zur Sitzung („ist dir was aufgefallen?", „wie lief der Chat?") bekommen das Protokoll automatisch mit -
    // vorher nur über „Protokoll auswerten", sonst antwortete Mila, sie habe keine Daten.
    if (/sitzung|session|protokoll|aufgefallen|chat|gespräch|gesprochen|eben|gerade|vorhin|letzte|lief|gelaufen|fehler|hakt|problem|gerät|puls|figur|charakter/i.test(t)) {
      helpProtocolAny().then(([prot, which]) => helpAsk(t, { long: true, payload: `${t}\n\n(Protokoll ${which} zum Nachschauen${HELP.withText ? '' : ' - Gesprächstext ist ausgeblendet, weil der Haken „Gesprächstext mitschicken" nicht gesetzt ist; du siehst trotzdem Ablauf, Besetzung, Meldungen, Bewegung, Puls und Fehler. Sag das kurz dazu, wenn es um Inhalte des Gesprächs geht'}:)\n${prot}` }));
      return;
    }
    helpAsk(t);
  };
  v.querySelector('#helpSend').onclick = send;
  v.querySelector('#helpInput').onkeydown = e => { if (e.key === 'Enter') send(); };
  v.querySelector('#helpWithText').onchange = e => { HELP.withText = e.target.checked; };
  return v;
}
function helpOpen(prefill) {
  const v = helpView();
  v.style.display = 'flex';
  HELP.seenErr = HELP.errs.length; helpBadge();
  if (!HELP.msgs.length) HELP.msgs.push({ role: 'assistant', content: `Hey${(() => { const me = archiveMeFigure(); const n = me ? latestVersion(me).name.split(' ')[0] : ''; return n && !/^ich$/i.test(n) ? ' ' + n : ''; })()}, ich bin Mila. Ich kenne mich in deiner App aus und kann ins Protokoll schauen, wenn etwas hakt. Frag mich einfach - oder tipp unten auf „Protokoll auswerten" oder „Tour".` });
  helpRender();
  if (prefill === 'analyze') helpAnalyze();
}
function helpClose() { const v = document.getElementById('helpView'); if (v) v.style.display = 'none'; }
function helpFmt(t) {
  let h = esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  h = h.split('\n').map(l => /^\s*[-•]\s+/.test(l) ? `<div style="padding-left:14px; text-indent:-10px;">• ${l.replace(/^\s*[-•]\s+/, '')}</div>` : l ? `<div>${l}</div>` : '<div style="height:6px;"></div>').join('');
  return h;
}
const HELP_ACTIONS = {
  home: ['🏠 Start', () => { helpClose(); showHome(); }],
  games: ['🎮 Spielen', () => { helpClose(); showGames(); }],
  figures: ['👥 Figuren', () => { helpClose(); showFigures(); }],
  me: ['👤 Ich', () => { helpClose(); try { showMe(); } catch (e) { openDashboard(); } }],
  settings: ['⚙ Einstellungen', () => { helpClose(); showSettings(); }],
  conn: ['🔌 Verbindungen', () => { helpClose(); try { openStatusSheet(); } catch (e) { showSettings('conn'); } }],
  news: ['✨ Was ist neu', () => { helpClose(); showChangelog(); }],
  deadline: ['⏱ Auf die Minute', () => { helpClose(); dlOpenSetup(); }],
  guide: ['🚀 Erste Schritte', () => { helpClose(); openGuide(0); }],
  language: ['🌐 Sprache / Language', () => { helpClose(); showSettings(); }],
  starter: ['🎁 Startpaket fertig machen', () => { helpClose(); starterFinish(true); }],
  experimental: ['🧪 Versuchsfunktionen', () => { helpClose(); openExperimental(); }],
  tour: ['🧭 Tour starten', () => helpTour()],
};
function helpRender() {
  const box = document.getElementById('helpMsgs'); if (!box) return;
  box.innerHTML = '';
  HELP.msgs.forEach(m => {
    const mine = m.role === 'user';
    const acts = [];
    const text = String(m.content || '').replace(/\[\[(open:([a-z]+)|tour)\]\]/g, (_, all, k) => { const key = k || 'tour'; if (HELP_ACTIONS[key] && !acts.includes(key)) acts.push(key); return ''; }).trim();
    const d = document.createElement('div');
    d.style.cssText = `max-width:86%; align-self:${mine ? 'flex-end' : 'flex-start'}; background:${mine ? 'var(--accent, #d0516a)' : 'var(--bg-panel-raised, #241c1f)'}; color:${mine ? '#fff' : 'var(--text)'}; border-radius:${mine ? '16px 16px 4px 16px' : '16px 16px 16px 4px'}; padding:10px 13px; font-size:14.5px; line-height:1.5;`;
    d.innerHTML = m.display ? helpFmt(m.display) : helpFmt(text);
    if (acts.length) {
      const row = document.createElement('div'); row.style.cssText = 'display:flex; flex-wrap:wrap; gap:6px; margin-top:8px;';
      acts.forEach(k => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-secondary'; b.style.cssText = 'width:auto; padding:6px 11px; font-size:13px;'; b.textContent = HELP_ACTIONS[k][0]; b.onclick = HELP_ACTIONS[k][1]; row.appendChild(b); });
      d.appendChild(row);
    }
    box.appendChild(d);
  });
  if (HELP.busy) { const d = document.createElement('div'); d.style.cssText = 'align-self:flex-start; color:var(--text-dim); font-size:13px; padding:4px 6px;'; d.textContent = 'Mila schaut nach …'; box.appendChild(d); }
  box.scrollTop = box.scrollHeight;
}
async function helpAsk(text, opts) {
  opts = opts || {};
  if (HELP.busy) return;
  HELP.msgs.push({ role: 'user', content: opts.payload || text, display: opts.payload ? text : undefined });
  HELP.busy = true; helpRender();
  try {
    const provider = localStorage.getItem('companion_llmProvider') || 'venice';
    // Nur die letzten Nachrichten mitschicken; frühere Protokolle nicht erneut
    const convo = HELP.msgs.slice(-10).map((m, i, a) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: (m.display && i < a.length - 1) ? m.display : m.content }));
    while (convo.length && convo[0].role !== 'user') convo.shift();
    const raw = await callProvider(provider, helpSystem(), convo, 0.5, taskBudget('draft', opts.long ? 1400 : 700), { task: 'draft' });
    HELP.msgs.push({ role: 'assistant', content: String(raw || '').trim() || 'Hm, da kam nichts zurück. Versuch es gleich noch einmal.' });
  } catch (e) {
    HELP.msgs.push({ role: 'assistant', content: `Ich komme gerade nicht an die KI (${e.message}). Prüf in den Einstellungen unter „KI & Bilder" den Schlüssel und das Guthaben. [[open:settings]]` });
  }
  HELP.busy = false; helpSave(); helpRender();
}
function helpAnalyze() {
  const prot = helpProtocol();
  helpAsk('🔍 Bitte werte mein aktuelles Protokoll aus.', { long: true, payload: `Werte bitte das folgende Protokoll meiner aktuellen Sitzung aus. Gliedere so:\n**Kurz gesagt:** ein, zwei Sätze.\n**Auffällig:** was nicht wie gedacht lief (mit Uhrzeit aus dem Protokoll), jeweils mit der wahrscheinlichen Ursache.\n**Was tun:** konkrete Schritte in der App.\nWenn alles in Ordnung aussieht, sag das einfach. Erfinde nichts, was nicht im Protokoll steht.\n\n${prot}` });
}

// ---------- Tour: Mila zeigt die App ----------
const HELP_TOUR = [
  { go: () => showHome(), sel: '.tab[data-tab="home"]', text: 'Das ist <b>Start</b>: Hier geht es weiter, wo du aufgehört hast, und du siehst, wer heute dabei ist.' },
  { sel: '#homeContinue', text: '<b>Weitermachen</b> bringt dich direkt zurück in die letzte Sitzung oder das letzte Spiel.' },
  { sel: '#statusChip', text: 'Die <b>Statuszeile</b>: Punkte für Gerät, Pulsgurt und Kopfhörer. Antippen öffnet alle Verbindungen.' },
  { sel: '#helpBtn', text: 'Und hier findest du <b>mich</b>, wenn etwas hakt oder du etwas wissen willst.' },
  { go: () => showGames(), sel: () => [...document.querySelectorAll('#playGroups .play-tile')].find(b => /Versuchung/.test(b.textContent)), text: '<b>Spielen</b>: oben die Arcade-Spiele wie Versuchung, darunter alles mit Gerät, Erzähltes und das Messen.' },
  { sel: () => [...document.querySelectorAll('#playGroups .play-tile')].find(b => /Auf die Minute/.test(b.textContent)), text: '<b>Auf die Minute</b>: Zeit und Kanten einstellen - genau dann sollst du kommen. Die Figuren planen mit.' },
  { go: () => showFigures(), sel: '.tab[data-tab="figures"]', text: '<b>Figuren</b>: Archiv, Figurenkarten, Galerien. „Galerien auffüllen" macht fehlende Bilder.' },
  { go: () => { try { showMe(); } catch (e) { quietErr(e); } }, sel: '.tab[data-tab="me"]', text: '<b>Ich</b>: deine Woche, was die App gelernt hat (nur mit Pulsgurt) und die ganze Auswertung.' },
  { go: () => showHome(), sel: '#setupBtn', text: 'Und das Zahnrad: <b>Einstellungen</b> in fünf Gruppen, mit Suche. Das war\'s - viel Spaß!' },
];
function helpTour() {
  helpClose();
  let i = 0;
  document.getElementById('helpTourWrap')?.remove();
  const wrap = document.createElement('div');
  wrap.id = 'helpTourWrap';
  wrap.style.cssText = 'position:fixed; inset:0; z-index:9600; pointer-events:auto;';
  wrap.innerHTML = `<div class="ht-hole" style="position:fixed; border-radius:14px; box-shadow:0 0 0 9999px rgba(0,0,0,0.62); transition:all .35s ease; pointer-events:none;"></div>
    <div class="ht-bubble" style="position:fixed; left:16px; right:16px; max-width:420px; margin:0 auto; background:var(--bg-panel, #1a1416); color:var(--text); border:1px solid var(--line); border-radius:18px; padding:14px; box-shadow:0 10px 30px rgba(0,0,0,0.5); transition:top .35s ease;">
      <div style="display:flex; gap:10px; align-items:flex-start;"><div style="flex:0 0 34px; height:34px; border-radius:50%; background:radial-gradient(circle at 35% 30%, #ffd1e0, #d0516a 55%, #5a1e3a); display:flex; align-items:center; justify-content:center; font-weight:600; color:#fff;">M</div><div class="ht-text" style="font-size:14.5px; line-height:1.5;"></div></div>
      <div style="display:flex; gap:8px; margin-top:12px; align-items:center;"><span class="ht-step" style="font-size:12px; color:var(--text-dim); flex:1;"></span><button type="button" class="btn-secondary ht-end" style="width:auto; padding:7px 12px;">Ende</button><button type="button" class="btn-secondary ht-back" style="width:auto; padding:7px 12px;">Zurück</button><button type="button" class="btn-primary ht-next" style="width:auto; padding:7px 14px;">Weiter</button></div>
    </div>`;
  document.body.appendChild(wrap);
  const hole = wrap.querySelector('.ht-hole'), bub = wrap.querySelector('.ht-bubble');
  const end = () => { wrap.remove(); };
  const show = () => {
    const st = HELP_TOUR[i];
    try { st.go && st.go(); } catch (e) { quietErr(e); }
    setTimeout(() => {
      const el = typeof st.sel === 'function' ? st.sel() : document.querySelector(st.sel);
      const r = el && el.getBoundingClientRect();
      if (r && r.width) {
        if (r.top < 60 || r.bottom > innerHeight - 60) { try { el.scrollIntoView({ block: 'center' }); } catch (e) { quietErr(e); } }
        const r2 = el.getBoundingClientRect();
        Object.assign(hole.style, { left: (r2.left - 6) + 'px', top: (r2.top - 6) + 'px', width: (r2.width + 12) + 'px', height: (r2.height + 12) + 'px', opacity: '1' });
        const below = r2.bottom + 170 < innerHeight;
        bub.style.top = below ? (r2.bottom + 16) + 'px' : Math.max(12, r2.top - 16 - bub.offsetHeight) + 'px';
      } else { Object.assign(hole.style, { left: '50%', top: '40%', width: '0px', height: '0px' }); bub.style.top = '40%'; }
      wrap.querySelector('.ht-text').innerHTML = st.text;
      wrap.querySelector('.ht-step').textContent = `${i + 1} / ${HELP_TOUR.length}`;
      wrap.querySelector('.ht-back').style.visibility = i ? 'visible' : 'hidden';
      wrap.querySelector('.ht-next').textContent = i === HELP_TOUR.length - 1 ? 'Fertig' : 'Weiter';
    }, st.go ? 260 : 30);
  };
  wrap.querySelector('.ht-next').onclick = () => { if (i >= HELP_TOUR.length - 1) end(); else { i++; show(); } };
  wrap.querySelector('.ht-back').onclick = () => { if (i > 0) { i--; show(); } };
  wrap.querySelector('.ht-end').onclick = end;
  show();
}

// ---------- Zugänge: „?" oben, Menü, Fehlerpunkt ----------
const helpBtn = document.createElement('button');
helpBtn.type = 'button'; helpBtn.id = 'helpBtn'; helpBtn.className = 'icon-btn'; helpBtn.setAttribute('aria-label', 'Hilfe');
helpBtn.style.cssText = 'position:relative; font-size:17px; font-weight:600;';
helpBtn.innerHTML = '?<i id="helpDot" style="display:none; position:absolute; top:6px; right:6px; width:8px; height:8px; border-radius:50%; background:#e0526b;"></i>';
els.setupBtn.parentNode.insertBefore(helpBtn, els.setupBtn);
helpBtn.onclick = () => helpOpen();
function helpBadge() { const d = document.getElementById('helpDot'); if (d) d.style.display = HELP.errs.length > HELP.seenErr ? 'block' : 'none'; }
setInterval(helpBadge, 2000);
{
  const it = document.createElement('button');
  it.className = 'drawer-item'; it.id = 'navHelp';
  it.innerHTML = '<span class="glyph">?</span><span>Hilfe & Protokoll-Check<span class="sub">Mila erklärt und wertet aus</span></span>';
  const ref = document.getElementById('navCopyLog') || els.navSetup;
  ref.parentNode.insertBefore(it, ref);
  it.onclick = () => { setDrawer(false); helpOpen(); };
}
OV_DEFS.push(['helpView', () => { const v = document.getElementById('helpView'); return !!v && v.style.display !== 'none'; }, () => helpClose()]);
OV_DEFS.push(['helpTour', () => !!document.getElementById('helpTourWrap'), () => document.getElementById('helpTourWrap').remove()]);
OV_DEFS.push(['dlSheet', () => { const v = document.getElementById('dlSheet'); return !!v && v.style.display !== 'none'; }, () => closeSheet('dlSheet')]);

// =====================================================================
// ======================= 📒 WERKSTATTBUCH =======================
// =====================================================================
// Damit beim Schließen des Browsers nichts verloren geht und Auffälliges
// über mehrere Sitzungen gesammelt wird:
// - Jede Sitzung (ein Öffnen der App) wird laufend in einer eigenen kleinen
//   Datenbank gesichert - ohne die TCODE-Flut.
// - Nach einer Sitzung (oder beim nächsten Start) wertet Mila das Neue aus
//   und trägt Auffälligkeiten ein. Gleiches wird zusammengefasst, nicht doppelt.
// - Eigene Notizen („Notiz: …" an Mila oder im Werkstattbuch).
// - Vorschläge für Einstellungen - nur aus einer festen Liste, nur mit
//   Bestätigung, mit Rückgängig; man kann mit Mila darüber reden.
// - „Bericht für Claude": alles kompakt als Datei zum Weitergeben.
const WB_KEY = 'companion_workshop';
// Hier trage ich ein, welche Punkte mit welcher Version behoben sind
const WB_RESOLVED = { '4.87': ['W-10', 'W-18', 'W-22', 'W-29', 'W-31'] };   // ResizeObserver, Dirigent-Abbruch, Stimme doppelt, Bildmodell
function wbLoad() {
  try { const o = JSON.parse(localStorage.getItem(WB_KEY) || 'null'); if (o && o.items) return Object.assign({ seq: 0, items: [], proposals: [], changes: [], auto: true }, o); } catch (e) { quietErr(e); }
  return { seq: 0, items: [], proposals: [], changes: [], auto: true };
}
const wb = { data: wbLoad(), busy: false, lastSaveLen: -1, db: null };
function wbSave() { try { safeSet(WB_KEY, JSON.stringify(wb.data)); } catch (e) { quietErr(e); } }
// Behobenes abhaken
Object.entries(WB_RESOLVED).forEach(([v, ids]) => ids.forEach(id => { const it = wb.data.items.find(x => x.id === id); if (it && it.status !== 'erledigt') { it.status = 'erledigt'; it.fixedIn = v; } }));
wbSave();

// ---------- Einstellungen, die Mila vorschlagen darf ----------
const WB_SETTINGS = {
  speechGap:    { label: 'Sprechpause beim Anruf (ms)', key: 'companion_speechGap', vals: ['900', '1300', '1900'], def: '1300', el: 'speechGap' },
  speedCap1:    { label: 'Tempolimit Gerät 1 (0,2 bis 1)', key: 'companion_d1_speedCap', min: 0.2, max: 1, step: 0.1, def: '1', el: 'd1SpeedCap', valEl: 'd1SpeedCapVal' },
  edging:       { label: 'Hinhalten an', key: 'companion_edging', bool: true, def: 'false', el: 'liveEdging' },
  edgeGoal:     { label: 'Hinhalten: Kanten bis zur Erlaubnis (1 bis 5)', key: 'companion_edgeGoal', min: 1, max: 5, step: 1, def: '3', el: 'liveEdgeGoal' },
  bodyEdge:     { label: 'Körpergeräusche lösen „Kurz davor" aus', key: 'companion_bodyEdge', bool: true, def: 'true' },
  bargeIn:      { label: 'Jederzeit dazwischenreden (Kopfhörer)', key: 'companion_bargeIn', bool: true, def: 'true', el: 'bargeIn' },
  refPortfolio: { label: 'Galerie-Bilder über das Porträt als Vorlage', key: 'companion_refPortfolio', bool: true, def: 'true', el: 'refPortfolio' },
  refScenes:    { label: 'Szenenbilder über das Porträt als Vorlage', key: 'companion_refScenes', bool: true, def: 'true', el: 'refScenes' },
  readyCheck:   { label: 'Bereit-Check vor der ersten Bewegung', key: 'companion_readyCheck', bool: true, def: 'false' },
};
function wbGet(k) { const S = WB_SETTINGS[k]; const v = localStorage.getItem(S.key); return v == null || v === '' ? S.def : v; }
function wbShow(k, v) { const S = WB_SETTINGS[k]; return S.bool ? (v === 'true' ? 'an' : 'aus') : String(v); }
function wbValid(k, v) {
  const S = WB_SETTINGS[k]; if (!S) return null;
  v = String(v).trim().toLowerCase();
  if (S.bool) return /^(true|an|ja|1|on)$/.test(v) ? 'true' : /^(false|aus|nein|0|off)$/.test(v) ? 'false' : null;
  if (S.vals) return S.vals.includes(v) ? v : null;
  const n = parseFloat(v.replace(',', '.')); if (!Number.isFinite(n)) return null;
  const r = Math.round(Math.max(S.min, Math.min(S.max, n)) / S.step) * S.step;
  return String(S.step < 1 ? r.toFixed(1) : Math.round(r));
}
function wbApply(k, v, why, src) {
  const S = WB_SETTINGS[k]; const val = wbValid(k, v); if (!S || val == null) return false;
  const from = wbGet(k);
  if (from === val) return true;
  safeSet(S.key, val);
  const el = S.el && document.getElementById(S.el);
  if (el) { if (el.type === 'checkbox') el.checked = val === 'true'; else el.value = val; }
  const ve = S.valEl && document.getElementById(S.valEl); if (ve) ve.textContent = val;
  wb.data.changes.push({ t: Date.now(), k, from, to: val, why: why || '', src: src || 'Mila' });
  wb.data.changes = wb.data.changes.slice(-60);
  wbSave();
  try { logEvent('msg', { role: 'system', text: `Einstellung geändert (${src || 'Mila'}): ${S.label} ${wbShow(k, from)} → ${wbShow(k, val)}.` }); } catch (e) { quietErr(e); }
  return true;
}
function wbUndo(i) {
  const c = wb.data.changes[i]; if (!c || c.undone) return;
  const S = WB_SETTINGS[c.k]; if (!S) return;
  safeSet(S.key, c.from);
  const el = S.el && document.getElementById(S.el); if (el) { if (el.type === 'checkbox') el.checked = c.from === 'true'; else el.value = c.from; }
  const ve = S.valEl && document.getElementById(S.valEl); if (ve) ve.textContent = c.from;
  c.undone = Date.now(); wbSave();
  try { logEvent('msg', { role: 'system', text: `Einstellung zurückgenommen: ${S.label} wieder ${wbShow(c.k, c.from)}.` }); } catch (e) { quietErr(e); }
}
function wbConfirmSet(k, v, why) {
  const S = WB_SETTINGS[k]; const val = wbValid(k, v); if (!S || val == null) { alert('Diese Einstellung darf Mila nicht ändern.'); return false; }
  if (!confirm(`${S.label}: ${wbShow(k, wbGet(k))} → ${wbShow(k, val)}\n\n${why || ''}\n\nÜbernehmen? (Im Werkstattbuch rückgängig zu machen.)`)) return false;
  return wbApply(k, val, why, 'Mila, bestätigt');
}

// ---------- Sitzungen dauerhaft sichern ----------
function wbDb() {
  if (wb.db) return Promise.resolve(wb.db);
  return new Promise((res, rej) => {
    const r = indexedDB.open('companion_wb', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('sessions', { keyPath: 'id' }); };
    r.onsuccess = () => { wb.db = r.result; res(wb.db); };
    r.onerror = () => rej(r.error);
  });
}
function wbTx(mode, fn) { return wbDb().then(db => new Promise((res, rej) => { const tx = db.transaction('sessions', mode); const st = tx.objectStore('sessions'); const out = fn(st); tx.oncomplete = () => res(out instanceof IDBRequest ? out.result : out); tx.onerror = tx.onabort = () => rej(tx.error); })); }
function wbAllSessions() { return wbTx('readonly', st => st.getAll()).then(a => (a || []).sort((x, y) => y.id - x.id)).catch(() => []); }
function wbGetSession(id) { return wbTx('readonly', st => st.get(id)).catch(() => null); }
function wbPutSession(rec) { return wbTx('readwrite', st => { st.put(rec); }).catch(quietErr); }
function wbDelSession(id) { return wbTx('readwrite', st => { st.delete(id); }).catch(quietErr); }
function wbMeaningful() { return sessionLog.filter(e => e.kind === 'msg' || e.kind === 'motion').length >= 4; }
function wbProtocolNow() {
  let txt = ''; try { txt = buildSessionExport(true); } catch (e) { return ''; }
  return txt.split('\n').filter(l => !/^\[[^\]]+\] TCODE /.test(l)).join('\n');
}
async function wbSaveNow(force) {
  if (!wbMeaningful()) return;
  if (!force && sessionLog.length === wb.lastSaveLen) return;
  wb.lastSaveLen = sessionLog.length;
  const old = await wbGetSession(sessionStart);
  const rec = Object.assign(old || { id: sessionStart, analyzedLen: 0, good: [] }, {
    start: sessionStart, end: Date.now(), version: APP_VERSION, protocol: wbProtocolNow(),
    errs: (typeof HELP !== 'undefined' ? HELP.errs : []).slice(-15),
    msgs: sessionLog.filter(e => e.kind === 'msg').length,
    cast: characters.filter(c => !c.isUser).map(c => c.name.split(' ')[0]).slice(0, 4),
  });
  await wbPutSession(rec);
  await wbPruneSessions();
}
// 4.96: Vollständige Gesprächsprotokolle nicht ewig aufheben. Nach 14 Tagen fallen sie weg - aber erst, wenn Mila sie
// ausgewertet hat (die Figuren haben ihr Gedächtnis da längst) und, falls „Berichte für Claude“ an ist, sie hochgeladen sind.
// Bilder, Galerie, Gedächtnis, Beziehungen und das Werkstattbuch bleiben. Höchstens 40 Sitzungen wie bisher.
const WB_KEEP_DAYS = 14;
async function wbPruneSessions() {
  const all = await wbAllSessions(), cut = Date.now() - WB_KEEP_DAYS * 86400000;
  const rpNeed = typeof rpOn === 'function' && rpOn();
  let n = 0;
  for (const [i, s] of all.entries()) {
    if (s.id === sessionStart) continue;
    const when = s.end || s.start || s.id;
    const done = ((s.analyzedAt || 0) > 0 || when < Date.now() - 30 * 86400000) && (!rpNeed || (s.protocol && s.uploadedLen === s.protocol.length));
    if (i >= 40 || (when < cut && done)) { await wbDelSession(s.id); n++; }
  }
  if (n) logEvent('msg', { role: 'system', text: `🧹 ${n} alte Gesprächsprotokolle (älter als ${WB_KEEP_DAYS} Tage, schon ausgewertet${rpNeed ? ' und an Claude geschickt' : ''}) gelöscht - Bilder und Erinnerungen der Figuren bleiben.` });
  return n;
}
setTimeout(() => { wbPruneSessions().catch(quietErr); }, 20000);
setInterval(() => { wbSaveNow(false); }, 45000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') wbSaveNow(true); });
window.addEventListener('pagehide', () => { wbSaveNow(true); });

// ---------- Auswerten ----------
const WB_RULES = /fehler|ging nicht|nicht lesbar|abgelehnt|unkenntlich|getrennt|verbindung|timeout|\b40[0-9]\b|\b50[0-9]\b|über beschreibung|nur vorschaubild|kein ton|leer|gestoppt|abgebrochen|uncaught|unbehandelt/i;
function wbShorten(proto) {
  // Gesprächszeilen kürzen, sonst bleibt alles drin
  const L = proto.split('\n').map(l => /^\[[^\]]+\] TEXT (?!system)/.test(l) && l.length > 200 ? l.slice(0, 200) + ' …' : l);
  let s = L.join('\n');
  if (s.length > 15000) s = s.slice(0, 2500) + '\n(… gekürzt …)\n' + s.slice(-12000);
  return s;
}
// 5.55: Trotz Anweisung meldete die KI Sitzungen ohne Gespräch immer wieder als „leer" (W-57) oder den Nähe-Regler auf 0. Ohne Gespräch ist das kein Fehler.
const WB_LEER = /sitzung.{0,20}leer|leere? sitzung|(?:keine|ohne|fehlende) (?:\S+ )?(?:interaktion|gespräch|eingabe|nutzer)|nur (?:die )?stop|nähe-regler|anfragen ohne/i;
// 5.61: Diese Punkte sind nie ein Fehler der App und füllten das Werkstattbuch: Gurt aus, Ziel bis zum Ende offen, Nähe ohne Gurt auf 0
const WB_NIE = /pulsgurt.{0,30}(nicht verbunden|getrennt)|heimliche\S* ziel\S*.{0,30}(unaufgel|nicht aufgel|offen)|entwurfsmodell.{0,40}(ohne|langsam|zweimal)/i;
// Was 14 Tage nicht mehr vorkam, gilt als überholt. Tritt es wieder auf, geht der Punkt von selbst wieder auf.
function wbAltern() {
  const grenze = Date.now() - 14 * 86400000; let n = 0;
  wb.data.items.forEach(x => { if (x.status === 'offen' && x.kind === 'auto' && (x.last || x.t) < grenze) { x.status = 'erledigt'; x.fixedIn = '14 Tage nicht aufgetreten'; n++; } }); if (n) wbSave(); return n;
}
setTimeout(() => { try { wbAltern(); } catch (e) { quietErr(e); } }, 9000);
function wbFalseAlarm(f, protocol) { const t = String((f && f.title) || ''); if (WB_NIE.test(t) || (/nähe-?regler/i.test(t) && /Pulsgurt: nicht verbunden/.test(String(protocol || '')))) return true; return !/^\[[^\]]+\] TEXT (?!system)/m.test(String(protocol || '')) && WB_LEER.test(String((f && f.title) || '')); }
async function wbAnalyze(rec, opts) {
  opts = opts || {};
  if (!rec || !rec.protocol) return { added: 0, merged: 0, note: 'nichts gespeichert' };
  const head = rec.protocol.split('\n## Verlauf')[0];
  const fresh = rec.protocol.slice(Math.max(rec.analyzedLen || 0, head.length));
  if (fresh.length < 600 && !opts.force) return { added: 0, merged: 0, note: 'nichts Neues' };
  const hints = fresh.split('\n').filter(l => /TEXT system/.test(l) && WB_RULES.test(l)).slice(-25);
  const errs = (rec.errs || []).map(e => new Date(e.t).toLocaleTimeString('de-DE') + ' ' + e.m);
  const open = wb.data.items.filter(x => x.status === 'offen').slice(-25).map(x => `${x.id}: ${x.title}`);
  const sys = `Du bist Mila und prüfst die Sitzungsprotokolle von Tils privater App „Notizen" (Begleiter-App mit KI-Figuren, Stimmen, Bildern, Gerätesteuerung über TCode, Pulsgurt, Spielen). Dein Ziel: dem Entwickler (Claude) helfen, die App zu verbessern. Schreib knapp und sachlich auf Deutsch.

Antworte NUR als JSON:
{"findings":[{"title":"kurz, was nicht stimmt","sev":"hoch|mittel|niedrig","detail":"1-2 Sätze","evidence":["[mm:ss] wörtliche Protokollzeile(n), höchstens 3"],"cause":"vermutete Ursache","fix":"was man im Programm oder in der Einstellung ändern könnte","same_as":"ID eines offenen Punkts, wenn es dasselbe ist, sonst null"}],
 "good":["was gut lief, höchstens 3 kurze Punkte"],
 "ideen":["Verbesserungsidee für die App aus dieser Sitzung - neue Funktion, besserer Ablauf, was Til gefallen könnte; höchstens 3, gern auch mutig"],
 "settings":[{"key":"einer der Schlüssel unten","to":"neuer Wert","why":"Begründung aus dem Protokoll"}]}

REGELN
- Nur echte Auffälligkeiten mit Beleg aus dem Protokoll: Fehlermeldungen, Abbrüche, Bilder ohne Vorlage, Gerät tat nicht, was die Bewegung sagte, lange Stille, Spiele, die nicht wie gedacht liefen, Programmfehler. Keine Vermutungen ohne Beleg. Lieber 0 als erfundene Punkte.
- KEINE Fehler sind: Sitzungen ohne Gespräch oder nur mit Systemmeldungen (Til hat die App nur geöffnet, etwas eingestellt oder FapTap-Videos aufgenommen); getrennte Geräte, solange niemand sie verbinden wollte (FapTap lässt sich ohne Gerät mitschneiden); ein einzelnes „Stopp" beim Start; Entwurfsmodelle für Karten, Vorschläge oder Bilder im Hintergrund; „Anfrage Vorstellung …" (die App schreibt Vorstellungstexte, eine Antwort steht dafür nicht im Protokoll); „Durchwischen: …" (Til blättert durch die Figuren, Weiterwischen ist normal); die FapTap-Brücke, die einmal neu verbindet oder nach dem Ausschalten von Intiface nicht mehr erreichbar ist.
- Inhalte des Gesprächs bewertest du nicht moralisch; es geht um Technik und Ablauf.
- Einstellungen nur vorschlagen, wenn das Protokoll es klar nahelegt, und nur diese Schlüssel: ${Object.entries(WB_SETTINGS).map(([k, S]) => `${k} (${S.label}, jetzt ${wbShow(k, wbGet(k))}${S.vals ? ', erlaubt ' + S.vals.join('/') : S.bool ? ', an/aus' : `, ${S.min} bis ${S.max}`})`).join('; ')}.

OFFENE PUNKTE IM WERKSTATTBUCH
${open.join('\n') || '(keine)'}`;
  const user = `Sitzung vom ${new Date(rec.start).toLocaleString('de-DE')}, App ${rec.version}.
${errs.length ? 'PROGRAMMFEHLER:\n' + errs.join('\n') + '\n' : ''}${hints.length ? 'AUFFÄLLIGE MELDUNGEN (vorab gefunden):\n' + hints.join('\n') + '\n' : ''}
KOPF:
${head.slice(0, 2500)}

VERLAUF (neuer Teil):
${wbShorten(fresh)}`;
  let parsed = null;
  try {
    const provider = localStorage.getItem('companion_llmProvider') || 'venice';
    const raw = await callProvider(provider, sys, [{ role: 'user', content: user }], 0.2, taskBudget('draft', 1400), { task: 'draft' });
    parsed = parseJsonLoose(raw); if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) parsed = null;
  } catch (e) {
    parsed = null;
    // 5.40: Keine Verbindung zur KI: später noch einmal versuchen - vorher galt die Sitzung trotzdem als ausgewertet
    if (!errs.length) return { added: 0, merged: 0, note: 'KI nicht erreichbar' };
  }
  // Ohne Antwort der KI: wenigstens die harten Fehler eintragen
  if (!parsed) parsed = { findings: errs.slice(-3).map(e => ({ title: 'Programmfehler: ' + e.replace(/^\S+ /, '').slice(0, 80), sev: 'hoch', detail: '', evidence: [e], cause: '', fix: '' })), good: [], settings: [] };
  let added = 0, merged = 0;
  const now = Date.now();
  (parsed.findings || []).slice(0, 8).forEach(f => {
    if (!f || !f.title || wbFalseAlarm(f, rec.protocol)) return;
    const ev = (Array.isArray(f.evidence) ? f.evidence : [f.evidence]).filter(Boolean).map(x => String(x).slice(0, 240)).slice(0, 3);
    let it = f.same_as && wb.data.items.find(x => x.id === String(f.same_as).trim() && x.status !== 'verworfen');
    if (!it) it = wb.data.items.find(x => x.status === 'offen' && x.title.toLowerCase() === String(f.title).toLowerCase());
    if (it) {
      it.count = (it.count || 1) + 1; it.last = now;
      if (!it.sessions.includes(rec.id)) it.sessions.push(rec.id);
      it.evidence = it.evidence.concat(ev).slice(-6);
      if (it.status === 'erledigt') { it.status = 'offen'; it.reopened = now; }
      merged++;
    } else {
      wb.data.seq++;
      wb.data.items.push({ id: 'W-' + wb.data.seq, kind: 'auto', t: now, last: now, count: 1, sessions: [rec.id], version: rec.version,
        sev: ['hoch', 'mittel', 'niedrig'].includes(f.sev) ? f.sev : 'mittel', title: String(f.title).slice(0, 120), detail: String(f.detail || '').slice(0, 400),
        evidence: ev, cause: String(f.cause || '').slice(0, 300), fix: String(f.fix || '').slice(0, 300), status: 'offen' });
      added++;
    }
  });
  (parsed.settings || []).slice(0, 3).forEach(s => {
    if (!s || !WB_SETTINGS[s.key]) return;
    const val = wbValid(s.key, s.to); if (val == null || val === wbGet(s.key)) return;
    if (wb.data.proposals.some(p => p.k === s.key && p.status === 'offen')) return;
    wb.data.proposals.push({ t: now, k: s.key, to: val, why: String(s.why || '').slice(0, 300), status: 'offen', session: rec.id });
  });
  rec.analyzedLen = rec.protocol.length;
  rec.good = (parsed.good || []).map(x => String(x).slice(0, 160)).slice(0, 3);
  rec.ideas = (parsed.ideen || []).map(x => String(x).slice(0, 300)).slice(0, 3);   // 4.88: Milas Ideen gehen mit in den Bericht
  rec.analyzedAt = now;
  await wbPutSession(rec);
  wb.data.items = wb.data.items.slice(-200);
  wbSave();
  try { logEvent('msg', { role: 'system', text: `Werkstattbuch: Sitzung ausgewertet - ${added} neu, ${merged} bekannt.` }); } catch (e) { quietErr(e); }
  return { added, merged };
}
async function wbAnalyzePending(manual) {
  if (wb.busy) return null;
  wb.busy = true;
  let sum = { added: 0, merged: 0, n: 0 };
  try {
    await wbSaveNow(true);
    const all = await wbAllSessions();
    const busyNow = (typeof inSession === 'function' && inSession()) || (typeof g3 !== 'undefined' && g3.active) || (typeof ar !== 'undefined' && ar.active);
    for (const rec of all.slice(0, 10)) {
      if (sum.n >= (manual ? 6 : 3)) break;
      if (!manual && rec.id === sessionStart && busyNow) continue;   // nicht mitten in der Sitzung
      const head = (rec.protocol || '').split('\n## Verlauf')[0].length;
      if ((rec.protocol || '').length - Math.max(rec.analyzedLen || 0, head) < 600) continue;
      const r = await wbAnalyze(rec);
      sum.added += r.added; sum.merged += r.merged; sum.n++;
    }
  } catch (e) { console.error(e); }
  wb.busy = false;
  try { wbRender(); } catch (e) { quietErr(e); }
  return sum;
}
// Beim Start ältere Sitzungen auswerten; nach dem Verlassen einer Sitzung die aktuelle
setTimeout(() => { if (wb.data.auto) wbAnalyzePending(false); }, 25000);
function wbSoon() { if (!wb.data.auto) return; clearTimeout(wbSoon._t); wbSoon._t = setTimeout(() => wbAnalyzePending(false), 6000); }
{
  const oL = leaveSession; leaveSession = function () { const r = oL.apply(this, arguments); wbSoon(); return r; };
  const oE = endGame; endGame = function () { const r = oE.apply(this, arguments); wbSoon(); return r; };
  const oG = g3Close; g3Close = function () { const r = oG.apply(this, arguments); wbSoon(); return r; };
  const oA = closeArcade; closeArcade = function () { const r = oA.apply(this, arguments); wbSoon(); return r; };
}

// ---------- Notizen ----------
function wbNote(text, src) {
  text = String(text || '').trim(); if (!text) return null;
  wb.data.seq++;
  const it = { id: 'W-' + wb.data.seq, kind: 'note', t: Date.now(), last: Date.now(), count: 1, sessions: [sessionStart], version: APP_VERSION, sev: 'mittel', title: text.slice(0, 120), detail: text.length > 120 ? text : '', evidence: [], cause: '', fix: '', status: 'offen', where: (() => { try { return helpScreen(); } catch (e) { return ''; } })(), src: src || 'Notiz' };
  wb.data.items.push(it); wbSave();
  try { logEvent('msg', { role: 'system', text: `Notiz fürs Werkstattbuch: ${text.slice(0, 200)}` }); } catch (e) { quietErr(e); }
  return it;
}

// ---------- Bericht für Claude ----------
async function wbReport(opts) {
  opts = opts || {};
  const all = await wbAllSessions();
  const D = wb.data;
  const open = D.items.filter(x => x.status === 'offen').sort((a, b) => ({ hoch: 0, mittel: 1, niedrig: 2 }[a.sev] - { hoch: 0, mittel: 1, niedrig: 2 }[b.sev]) || b.last - a.last);
  const auto = open.filter(x => x.kind !== 'note'), notes = open.filter(x => x.kind === 'note');
  const since = D.lastReport || 0;
  const fmt = t => new Date(t).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const lines = [];
  lines.push(`# Werkstattbericht Notizen-App`, `Erstellt ${new Date().toLocaleString('de-DE')} · App-Version ${APP_VERSION} · ${all.length} gespeicherte Sitzungen${since ? ` · letzter Bericht ${fmt(since)}` : ''}`, '');
  // 4.87: Alte Punkte (seit über 7 Tagen nicht mehr aufgetreten) nur kurz am Ende - sie stammen oft aus längst geänderten Versionen
  const WB_OLD = 7 * 864e5, oldPts = auto.filter(x => Date.now() - (x.last || x.t) > WB_OLD), freshPts = auto.filter(x => !oldPts.includes(x));
  lines.push(`## Offene Punkte (${freshPts.length}${oldPts.length ? `, dazu ${oldPts.length} ältere am Ende` : ''})`);
  freshPts.forEach(x => {
    lines.push(`### ${x.id} · ${x.sev} · ${x.title}${x.count > 1 ? ` (${x.count}× in ${x.sessions.length} Sitzungen)` : ''}${x.t > since ? ' · NEU' : ''}`);
    lines.push(`Zuerst ${fmt(x.t)} (v${x.version}), zuletzt ${fmt(x.last)}.${x.reopened ? ' Wieder aufgetreten nach „erledigt".' : ''}`);
    if (x.detail) lines.push(x.detail);
    if (x.evidence.length) { lines.push('Belege:'); x.evidence.forEach(e => lines.push('    ' + e)); }
    if (x.cause) lines.push('Vermutete Ursache: ' + x.cause);
    if (x.fix) lines.push('Vorschlag: ' + x.fix);
    lines.push('');
  });
  if (!freshPts.length) lines.push('(keine)', '');
  if (oldPts.length) { lines.push(`## Ältere Punkte (${oldPts.length}) - seit über 7 Tagen nicht mehr aufgetreten, vermutlich überholt`);
    oldPts.forEach(x => lines.push(`- ${x.id} · ${x.sev} · ${x.title}${x.count > 1 ? ` (${x.count}×)` : ''} · zuerst v${x.version}, zuletzt ${fmt(x.last || x.t)}`)); lines.push(''); }
  lines.push(`## Til hat notiert (${notes.length})`);
  notes.forEach(x => lines.push(`- ${x.id} · ${fmt(x.t)}${x.where ? ' · ' + x.where : ''}: ${x.detail || x.title}`));
  if (!notes.length) lines.push('(keine)');
  lines.push('');
  const ch = D.changes.filter(c => c.t > since - 86400000 * 30);
  lines.push(`## Einstellungen geändert (${ch.length})`);
  ch.forEach(c => lines.push(`- ${fmt(c.t)} ${WB_SETTINGS[c.k] ? WB_SETTINGS[c.k].label : c.k}: ${c.from} → ${c.to}${c.undone ? ' (zurückgenommen)' : ''} · ${c.src}${c.why ? ' · ' + c.why : ''}`));
  const props = D.proposals.filter(p => p.t > since - 86400000 * 30 && p.status !== 'offen');
  props.forEach(p => lines.push(`- Vorschlag ${p.status}: ${WB_SETTINGS[p.k] ? WB_SETTINGS[p.k].label : p.k} → ${p.to}${p.why ? ' · ' + p.why : ''}`));
  if (!ch.length && !props.length) lines.push('(keine)');
  lines.push('');
  const good = all.slice(0, 8).flatMap(s => (s.good || []).map(g => `- ${fmt(s.start)}: ${g}`));
  if (good.length) { lines.push('## Lief gut', ...good, ''); }
  // Kennzahlen aus der App
  lines.push('## Kennzahlen');
  try { const L = dlLogList().filter(x => !x.silent).slice(-8); if (L.length) lines.push('Auf die Minute: ' + L.map(x => `${x.min} Min ${x.diffSec > 0 ? '+' : ''}${x.diffSec}s (${x.edgesDone}/${x.edgesPlan} Kanten${x.finalTookMs ? ', Finale ' + Math.round(x.finalTookMs / 1000) + 's' : ''})`).join(' · ')); } catch (e) { quietErr(e); }
  try { const r = recentGames(); if (r.length) lines.push('Zuletzt gespielt: ' + r.join(', ')); } catch (e) { quietErr(e); }
  lines.push('Sitzungen: ' + all.slice(0, 12).map(s => `${fmt(s.start)} ${Math.round((s.end - s.start) / 60000)} Min, ${s.msgs || 0} Meldungen${s.errs && s.errs.length ? ', ' + s.errs.length + ' Fehler' : ''}`).join(' · '));
  try { const ev = spEvenings().slice(-3).reverse(); if (ev.length) lines.push('Kosten je Abend: ' + ev.map(e => new Date(e.start).toLocaleDateString('de-DE') + ' ' + spEveningLine(e)).join(' | ')); const pw = precogWin(); if (pw.length) lines.push(`Vorausdenken: ${pw.filter(r => r.h).length} Treffer in ${pw.length} Runden`); } catch (e) { quietErr(e); }
  try { const e0 = spEvenings().slice(-1)[0]; if (e0 && e0.models) lines.push('Stimmmodelle letzter Abend: ' + Object.entries(e0.models).map(([k, v]) => elModelLabel(k) + ' ' + v + ' Zeichen').join(', ') + ' ≈ ' + Math.round(e0.credits || 0) + ' Credits'); } catch (e) { quietErr(e); }
  lines.push('Speicher: ' + storageDiag);
  lines.push('');
  // 4.86: was du mit „Für Claude speichern“ markiert hast - steht weit oben, weil es das Wichtigste ist
  try {
    const cn = claudeNotes().slice(-30);
    lines.push(`## Für Claude gespeichert (${cn.length})`);
    cn.forEach(n => lines.push(`- ${fmt(n.at)} (Sitzung ${formatOffset(n.t || 0)}, ${n.how}, v${n.ver}): ${n.why || '(ohne Grund)'} · ${n.ctx}`));
    if (!cn.length) lines.push('(nichts markiert)');
    lines.push('');
  } catch (e) { quietErr(e); }
  // 4.79: leise abgefangene Fehler (Ort im Programm, Anzahl - kein Gesprächstext)
  try {
    const q = quietErrList();
    lines.push(`## Leise Fehler (${q.length} Stellen)`);
    q.slice(0, 40).forEach(x => lines.push(`- ${x.n}× ${x.name}: ${x.msg} · geworfen ${x.thrown || '?'} · abgefangen ${x.caught || '?'} · v${x.v} · zuletzt ${fmt(x.last)}`));
    if (!q.length) lines.push('(keine)');
    lines.push('');
  } catch (e) { quietErr(e); }
  // Protokoll(e) anhängen
  const attach = opts.none ? [] : opts.all ? all.filter(s => s.start > since).slice(0, 6) : all.slice(0, 1);
  attach.forEach(s => {
    let p = s.protocol || '';
    if (!opts.withText) p = p.split('\n').filter(l => !/^\[[^\]]+\] TEXT (?!system)/.test(l)).map(l => /^\s*Beschreibung:/.test(l) ? '  Beschreibung: (ausgeblendet)' : l).join('\n');
    if (p.length > 40000) p = p.slice(0, 3000) + '\n(… gekürzt …)\n' + p.slice(-36000);
    lines.push(`## Protokoll ${fmt(s.start)}${opts.withText ? '' : ' (ohne Gesprächstext)'}`, '```', p, '```', '');
  });
  return lines.join('\n');
}
async function wbExport(opts) {
  const text = await wbReport(opts);
  const name = `notizen-bericht-${new Date().toISOString().slice(0, 10)}.md`;
  wb.data.lastReport = Date.now(); wb.data.items.forEach(x => { if (x.status === 'offen') x.reported = Date.now(); }); wbSave();
  try {
    const file = new File([text], name, { type: 'text/markdown' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Notizen' }); return 'geteilt'; }
  } catch (e) { if (e && e.name === 'AbortError') return 'abgebrochen'; }
  try {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown' })); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    return 'gespeichert';
  } catch (e) { quietErr(e); }
  try { await navigator.clipboard.writeText(text); return 'kopiert'; } catch (e) { quietErr(e); }
  return 'fehlgeschlagen';
}

// ---------- 4.88: Berichte für Claude direkt nach GitHub ----------
// Eigenes PRIVATES Repository (z. B. name/notizen-berichte), getrennt vom verschlüsselten Abgleich.
// Hochgeladen wird je Sitzung das vollständige Protokoll (mit Gesprächstext - private Runden stehen dort
// schon als „(privat)“), dazu der Werkstattbuch-Stand. Claude legt „erledigt.json“ zurück; die App hakt
// die Punkte dann ab. Token: derselbe wie beim Abgleich (oder ein eigener unter companion_syncReportToken).
const rp = { busy: false, privOk: '', status: '' };
function rpCfg() {
  const c = (typeof syncCfg === 'function') ? syncCfg() : { repo: '', token: '' };
  let repo = (localStorage.getItem('companion_syncReportRepo') || '').trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '');
  if (!repo && c.repo && c.repo.includes('/')) repo = c.repo.split('/')[0] + '/notizen-berichte';
  return { repo, token: (localStorage.getItem('companion_syncReportToken') || '').trim() || c.token || '' };
}
function rpOn() { const c = rpCfg(); return localStorage.getItem('companion_syncReportOn') === '1' && /^[\w.-]+\/[\w.-]+$/.test(c.repo) && !!c.token; }
function rpSetStatus(s, bad) { rp.status = s; const el = document.getElementById('reportStatus'); if (el) { el.textContent = s; el.style.color = bad ? 'var(--danger, #ff7a7a)' : ''; } }
async function rpFetch(path, opts) {
  const c = rpCfg(); opts = opts || {};
  const res = await fetch(`https://api.github.com/repos/${c.repo}${path}`, { method: opts.method || 'GET', cache: 'no-store',
    headers: Object.assign({ Authorization: 'Bearer ' + c.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, opts.body ? { 'Content-Type': 'application/json' } : {}),
    body: opts.body ? JSON.stringify(opts.body) : undefined });
  if (res.status === 404 && !opts.must) return null;
  if (res.status === 401 || res.status === 403) throw new Error(`GitHub lehnt den Token für ${c.repo} ab (${res.status}) - im Token unter „Only select repositories" auch ${c.repo.split('/')[1]} auswählen (Contents: Read and write)`);
  if (res.status === 404) throw new Error(`${c.repo} nicht gefunden - Name prüfen, und ob der Token dieses Repository sehen darf`);
  if (!res.ok) throw new Error('GitHub ' + res.status + ': ' + (await res.text()).slice(0, 120));
  return res.json();
}
function rpB64(str) { const bytes = new TextEncoder().encode(str); let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(bin); }
// 4.93: GitHub meldete „sha wasn't supplied“ (422): die Datei war gerade erst angelegt, die Abfrage sah sie aber noch nicht.
// Darum die sha nach jedem Hochladen merken und bei 422/409 kurz warten, neu nachsehen und noch einmal versuchen.
const rpShas = {};
async function rpPut(path, text, msg) {
  for (let i = 0; ; i++) {
    let sha = rpShas[path];
    if (!sha) { const cur = await rpFetch('/contents/' + path); sha = cur && cur.sha; }
    try {
      const j = await rpFetch('/contents/' + path, { method: 'PUT', must: true, body: Object.assign({ message: msg, content: rpB64(text) }, sha ? { sha } : {}) });
      rpShas[path] = j && j.content && j.content.sha; return j;
    } catch (e) {
      delete rpShas[path];
      if (i >= 3 || !/GitHub (409|422)/.test(e.message)) throw e;
      await new Promise(r => setTimeout(r, 1500 * (i + 1)));
    }
  }
}
async function rpCheckPrivate() {
  const c = rpCfg(); if (rp.privOk === c.repo) return;
  const j = await rpFetch('', { must: true });
  if (!j || j.private !== true) throw new Error(`${c.repo} ist ÖFFENTLICH - Hochladen angehalten, damit dort nichts von dir landet. Auf GitHub auf „Private" stellen.`);
  rp.privOk = c.repo;
}
function rpSessionName(rec) { const d = new Date(rec.start); const p = n => String(n).padStart(2, '0'); return `sitzungen/${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}_${rec.id}.md`; }
function rpSessionText(rec) {
  const fmt = t => new Date(t).toLocaleString('de-DE');
  const its = wb.data.items.filter(x => (x.sessions || []).includes(rec.id));
  return [`# Sitzung ${fmt(rec.start)} bis ${fmt(rec.end || rec.start)}`, `App ${rec.version} · ${rec.msgs || 0} Meldungen · Figuren: ${(rec.cast || []).join(', ') || '-'}`, '',
    rec.errs && rec.errs.length ? '## Programmfehler\n' + rec.errs.map(e => `- ${new Date(e.t).toLocaleTimeString('de-DE')} ${e.m}`).join('\n') + '\n' : '',
    its.length ? '## Milas Einschätzung zu dieser Sitzung\n' + its.map(x => `- ${x.id} · ${x.sev} · ${x.title}${x.cause ? ' - Ursache: ' + x.cause : ''}${x.fix ? ' - Vorschlag: ' + x.fix : ''}`).join('\n') + '\n' : '',
    rec.ideas && rec.ideas.length ? '## Milas Ideen\n' + rec.ideas.map(g => '- ' + g).join('\n') + '\n' : '',
    rec.good && rec.good.length ? '## Lief gut (Mila)\n' + rec.good.map(g => '- ' + g).join('\n') + '\n' : '',
    '## Protokoll (vollständig)', '```', rec.protocol || '', '```', ''].filter(s => s !== '').join('\n');
}
// erledigt.json von Claude: [{ "v": "4.88", "ids": ["W-12"], "text": "kurz, was behoben ist" }]
async function rpPullDone() {
  const j = await rpFetch('/contents/erledigt.json'); if (!j || !j.content) return 0;
  let list = []; try { const bin = atob(j.content.replace(/\s/g, '')); list = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, ch => ch.charCodeAt(0)))); } catch (e) { quietErr(e); return 0; }
  const seen = JSON.parse(localStorage.getItem('companion_claudeDoneSeen') || '[]'); let n = 0;
  (Array.isArray(list) ? list : []).forEach(e => {
    const key = (e.v || '') + ':' + (e.ids || []).join(',');
    (e.ids || []).forEach(id => { const it = wb.data.items.find(x => x.id === id); if (it && it.status === 'offen' && !(it.reopened && seen.includes(key))) { it.status = 'erledigt'; it.fixedIn = e.v; n++; } });   // wieder aufgetreten: offen lassen, nicht bei jedem Abruf erneut abhaken
    if (!seen.includes(key)) { seen.push(key); try { logEvent('msg', { role: 'system', text: `✅ Claude meldet behoben (${e.v || '?'}): ${String(e.text || (e.ids || []).join(', ')).slice(0, 300)}` }); } catch (er) { quietErr(er); } if (e.text) showToast('✅ Claude: ' + String(e.text).slice(0, 90)); }
  });
  safeSet('companion_claudeDoneSeen', JSON.stringify(seen.slice(-200))); if (n) wbSave();
  return n;
}
async function rpUpload(manual) {
  if (rp.busy) return null; if (!rpOn() && !manual) return null;   // ohne Protokolleintrag, sonst gälte die Sitzung gleich wieder als geändert
  const c = rpCfg(); if (!c.token || !/\//.test(c.repo)) { rpSetStatus('Erst Repository und Abgleich-Token eintragen', true); return null; }
  rp.busy = true; let n = 0;
  try {
    rpSetStatus('lädt hoch …');
    await rpCheckPrivate();
    await wbSaveNow(true);
    const busyNow = (typeof inSession === 'function' && inSession());
    const all = await wbAllSessions();
    for (const rec of all) {
      if (!rec.protocol || (rec.uploadedLen === rec.protocol.length && rec.uploadedAna === (rec.analyzedAt || 0))) continue;
      if (!manual && busyNow && rec.id === sessionStart) continue;   // laufende Sitzung erst danach
      await rpPut(rpSessionName(rec), rpSessionText(rec), `Sitzung ${new Date(rec.start).toLocaleString('de-DE')} (App ${rec.version})`);
      rec.uploadedLen = rec.protocol.length; rec.uploadedAna = rec.analyzedAt || 0; await wbPutSession(rec); n++;
    }
    const notes = (() => { try { return JSON.parse(localStorage.getItem('companion_claudeNotes') || '[]'); } catch (e) { return []; } })();
    const state = await wbReport({ none: true });
    await rpPut('werkstattbuch.md', state + (notes.length ? '\n## Alle „Für Claude speichern“-Stellen\n' + notes.map(x => `- ${new Date(x.at).toLocaleString('de-DE')} (${x.how || ''}, App ${x.ver || '?'}): ${x.priv ? '(private Runde)' : (x.why || '(kein Grund gesagt)') + (x.ctx ? ' · lief gerade: ' + x.ctx : '')}`).join('\n') + '\n' : ''), `Werkstattbuch (App ${APP_VERSION})`);
    const done = await rpPullDone();
    safeSet('companion_syncReportLast', String(Date.now()));
    rpSetStatus(`✓ ${new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}: ${n} Sitzung(en) hochgeladen${done ? `, ${done} Punkt(e) von Claude als erledigt abgehakt` : ''}`);
  } catch (e) { rpSetStatus('✗ ' + e.message, true); if (manual) showToast(e.message, true); quietErr(e); }
  finally { rp.busy = false; try { wbRender(); } catch (e) { quietErr(e); } }
  return n;
}
function rpSettingsInit() {
  const g = id => document.getElementById(id); if (!g('reportRepo')) return;
  g('reportRepo').value = localStorage.getItem('companion_syncReportRepo') || ''; g('reportRepo').placeholder = rpCfg().repo || 'dein-name/notizen-berichte';
  g('reportOnBox').checked = localStorage.getItem('companion_syncReportOn') === '1';
  g('reportRepo').onchange = () => { safeSet('companion_syncReportRepo', g('reportRepo').value.trim()); rp.privOk = ''; };
  g('reportOnBox').onchange = () => { safeSet('companion_syncReportOn', g('reportOnBox').checked ? '1' : '0'); if (g('reportOnBox').checked) rpUpload(true); };
  g('reportNowBtn').onclick = () => rpUpload(true);
  if (rp.status) rpSetStatus(rp.status);
}
try { rpSettingsInit(); } catch (e) { quietErr(e); }
// Nach dem Auswerten (also mit Milas Einschätzung) und beim Start hochladen
{ const oA = wbAnalyzePending; wbAnalyzePending = async function () { const r = await oA.apply(this, arguments); if (rpOn()) setTimeout(() => rpUpload(false), 1500); return r; }; }
setTimeout(() => { if (rpOn()) rpUpload(false); }, 45000);

// ---------- Ansicht ----------
function wbView() {
  let v = document.getElementById('wbView');
  if (v) return v;
  v = document.createElement('div');
  v.id = 'wbView';
  v.style.cssText = 'display:none; position:fixed; inset:0; z-index:2044; background:var(--bg, #120d10); color:var(--text, #eee); flex-direction:column;';
  v.innerHTML = `<div style="display:flex; align-items:center; gap:12px; padding:calc(env(safe-area-inset-top, 0px) + 12px) 14px 12px; border-bottom:1px solid var(--line);">
      <div style="font-size:26px;">📒</div>
      <div style="flex:1; min-width:0;"><div style="font:600 18px var(--font-display, serif);">Werkstattbuch</div><div id="wbSub" style="font-size:12px; color:var(--text-dim);"></div></div>
      <button type="button" id="wbClose" aria-label="Schließen" style="width:40px; height:40px; border-radius:50%; border:1px solid var(--line); background:none; color:var(--text); font-size:16px;">✕</button>
    </div>
    <div id="wbBody" style="flex:1; overflow-y:auto; padding:14px 14px calc(env(safe-area-inset-bottom, 0px) + 20px);"></div>`;
  document.body.appendChild(v);
  v.querySelector('#wbClose').onclick = () => { v.style.display = 'none'; };
  return v;
}
function wbOpen() { wbView().style.display = 'flex'; wbSaveNow(true).then(() => wbRender()); wbRender(); }
const WB_SEV = { hoch: '#e0526b', mittel: '#e0a552', niedrig: '#7f9fb8' };
async function wbRender() {
  const v = document.getElementById('wbView'); if (!v || v.style.display === 'none') return;
  const D = wb.data, all = await wbAllSessions();
  const open = D.items.filter(x => x.status === 'offen');
  const pend = all.filter(s => (s.protocol || '').length - Math.max(s.analyzedLen || 0, (s.protocol || '').split('\n## Verlauf')[0].length) >= 600).length;
  v.querySelector('#wbSub').textContent = `${all.length} Sitzungen gesichert · ${open.length} offene Punkte${pend ? ` · ${pend} noch nicht ausgewertet` : ''}`;
  const fmt = t => new Date(t).toLocaleString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const card = (x) => `<div style="border:1px solid var(--line); border-left:4px solid ${WB_SEV[x.sev] || '#888'}; border-radius:12px; padding:10px 12px; margin-bottom:8px; background:var(--bg-panel, #1a1416);">
      <div style="display:flex; gap:8px; align-items:baseline;"><b style="flex:1; font-size:14.5px;">${esc(x.title)}</b><span style="font-size:11px; color:var(--text-dim); white-space:nowrap;">${x.id}${x.count > 1 ? ' · ' + x.count + '×' : ''}</span></div>
      <div style="font-size:12px; color:var(--text-dim); margin-top:2px;">${x.kind === 'note' ? '📝 Notiz' : x.sev} · ${fmt(x.last)}${x.reported ? ' · gemeldet' : ''}${x.reopened ? ' · wieder aufgetreten' : ''}</div>
      ${x.detail && x.kind !== 'note' ? `<div style="font-size:13.5px; margin-top:6px; line-height:1.45;">${esc(x.detail)}</div>` : x.kind === 'note' && x.detail ? `<div style="font-size:13.5px; margin-top:6px;">${esc(x.detail)}</div>` : ''}
      ${x.cause || x.fix || x.evidence.length ? `<details style="margin-top:6px;"><summary style="font-size:12.5px; color:var(--text-dim); cursor:pointer;">Belege und Ursache</summary>
        ${x.evidence.map(e => `<div style="font:11.5px/1.4 ui-monospace, monospace; color:var(--text-dim); margin-top:4px; word-break:break-word;">${esc(e)}</div>`).join('')}
        ${x.cause ? `<div style="font-size:13px; margin-top:6px;"><b>Ursache:</b> ${esc(x.cause)}</div>` : ''}${x.fix ? `<div style="font-size:13px; margin-top:4px;"><b>Vorschlag:</b> ${esc(x.fix)}</div>` : ''}</details>` : ''}
      ${x.status === 'offen' ? `<div style="display:flex; gap:6px; margin-top:8px;"><button type="button" class="btn-secondary" data-wb="done" data-id="${x.id}" style="width:auto; padding:5px 10px; font-size:12.5px;">✓ erledigt</button><button type="button" class="btn-secondary" data-wb="drop" data-id="${x.id}" style="width:auto; padding:5px 10px; font-size:12.5px;">verwerfen</button><button type="button" class="btn-secondary" data-wb="ask" data-id="${x.id}" style="width:auto; padding:5px 10px; font-size:12.5px;">💬 mit Mila</button></div>` : `<div style="font-size:12px; color:var(--text-dim); margin-top:6px;">${x.status}${x.fixedIn ? ' in Version ' + x.fixedIn : ''}</div>`}
    </div>`;
  const props = D.proposals.filter(p => p.status === 'offen');
  const body = v.querySelector('#wbBody');
  body.innerHTML = `
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
      <button type="button" class="btn-primary" data-wb="report" style="grid-column:1/-1;">📤 Bericht für Claude</button>
      <button type="button" class="btn-secondary" data-wb="analyze">${wb.busy ? '🔍 wertet aus …' : '🔍 Jetzt auswerten'}</button>
      <button type="button" class="btn-secondary" data-wb="note">📝 Notiz</button>
    </div>
    <label style="display:flex; align-items:center; gap:8px; margin-top:10px; font-size:12.5px; color:var(--text-dim);"><input type="checkbox" id="wbAllProt" style="width:auto; margin:0;"> alle Sitzungen seit dem letzten Bericht anhängen (sonst nur die letzte)</label>
    <label style="display:flex; align-items:center; gap:8px; margin-top:4px; font-size:12.5px; color:var(--text-dim);"><input type="checkbox" id="wbWithText" style="width:auto; margin:0;"> Gesprächstext mitschicken</label>
    <label style="display:flex; align-items:center; gap:8px; margin-top:4px; font-size:12.5px; color:var(--text-dim);"><input type="checkbox" id="wbAuto" style="width:auto; margin:0;" ${D.auto ? 'checked' : ''}> nach jeder Sitzung automatisch auswerten (kostet je etwa 0,1 ct)</label>
    <div id="wbMsg" style="font-size:13px; color:var(--accent, #d0516a); min-height:18px; margin-top:6px;"></div>
    ${props.length ? `<div class="home-label" style="margin-top:12px;">Vorschläge von Mila</div>${props.map(p => { const S = WB_SETTINGS[p.k] || { label: p.k }; return `<div style="border:1px solid var(--accent, #d0516a); border-radius:12px; padding:10px 12px; margin-bottom:8px;"><b style="font-size:14px;">${esc(S.label)}: ${esc(wbShow(p.k, wbGet(p.k)))} → ${esc(wbShow(p.k, p.to))}</b><div style="font-size:13px; margin-top:4px; line-height:1.45;">${esc(p.why)}</div><div style="display:flex; gap:6px; margin-top:8px;"><button type="button" class="btn-primary" data-wb="pyes" data-i="${D.proposals.indexOf(p)}" style="width:auto; padding:6px 12px; font-size:13px;">Übernehmen</button><button type="button" class="btn-secondary" data-wb="ptalk" data-i="${D.proposals.indexOf(p)}" style="width:auto; padding:6px 12px; font-size:13px;">💬 Diskutieren</button><button type="button" class="btn-secondary" data-wb="pno" data-i="${D.proposals.indexOf(p)}" style="width:auto; padding:6px 12px; font-size:13px;">Ablehnen</button></div></div>`; }).join('')}` : ''}
    <div class="home-label" style="margin-top:14px;">Offen (${open.length})</div>
    ${open.length ? open.slice().sort((a, b) => ({ hoch: 0, mittel: 1, niedrig: 2 }[a.sev] - { hoch: 0, mittel: 1, niedrig: 2 }[b.sev]) || b.last - a.last).map(card).join('') : '<p class="hint">Nichts offen. Nach der nächsten Sitzung schaut Mila wieder nach.</p>'}
    ${D.changes.length ? `<div class="home-label" style="margin-top:14px;">Geänderte Einstellungen</div>${D.changes.slice().reverse().slice(0, 12).map(c => { const i = D.changes.indexOf(c); const S = WB_SETTINGS[c.k] || { label: c.k }; return `<div style="display:flex; gap:8px; align-items:center; font-size:13px; padding:6px 0; border-bottom:1px solid var(--line);"><span style="flex:1;">${fmt(c.t)} · ${esc(S.label)}: ${esc(wbShow(c.k, c.from))} → ${esc(wbShow(c.k, c.to))}${c.undone ? ' <i>(zurückgenommen)</i>' : ''}</span>${c.undone ? '' : `<button type="button" class="btn-secondary" data-wb="undo" data-i="${i}" style="width:auto; padding:4px 10px; font-size:12px;">↶</button>`}</div>`; }).join('')}` : ''}
    ${(() => { const q = quietErrList(); return `<details style="margin-top:14px;"><summary class="home-label" style="cursor:pointer;">Leise Fehler (${q.length})</summary>
      <p class="hint" style="margin:6px 0;">Fehler, die die App abgefangen hat, damit sie weiterläuft. Sie gehen mit dem Bericht an Claude - nur Meldung und Ort im Programm, kein Gesprächstext.</p>
      ${q.slice(0, 30).map(x => `<div style="font:12px/1.4 ui-monospace, monospace; padding:6px 0; border-bottom:1px solid var(--line); word-break:break-word;"><b>${x.n}×</b> ${esc(x.msg)}<br><span style="color:var(--text-dim);">${esc(x.thrown || x.caught || '?')} · ${fmt(x.last)}</span></div>`).join('') || '<p class="hint">Keine - alles ruhig.</p>'}
      ${q.length ? '<button type="button" class="btn-secondary" data-wb="qeclear" style="width:auto; padding:5px 10px; font-size:12.5px; margin-top:8px;">Liste leeren</button>' : ''}</details>`; })()}
    <details style="margin-top:14px;"><summary class="home-label" style="cursor:pointer;">Gesicherte Sitzungen (${all.length})</summary>
      ${all.map(s => `<div style="display:flex; gap:8px; align-items:center; font-size:13px; padding:7px 0; border-bottom:1px solid var(--line);"><span style="flex:1;">${fmt(s.start)} · ${Math.max(1, Math.round((s.end - s.start) / 60000))} Min · ${s.msgs || 0} Meldungen${s.cast && s.cast.length ? ' · ' + esc(s.cast.join(', ')) : ''}${s.errs && s.errs.length ? ' · ⚠ ' + s.errs.length : ''}${s.analyzedAt ? ' · ✓' : ''}</span><button type="button" class="btn-secondary" data-wb="sdel" data-sid="${s.id}" style="width:auto; padding:4px 10px; font-size:12px;">🗑</button></div>`).join('') || '<p class="hint">Noch nichts gesichert.</p>'}
    </details>
    <details style="margin-top:10px;"><summary class="home-label" style="cursor:pointer;">Erledigt und verworfen (${D.items.length - open.length})</summary>${D.items.filter(x => x.status !== 'offen').slice(-20).reverse().map(card).join('')}</details>`;
  body.querySelector('#wbAuto').onchange = e => { D.auto = e.target.checked; wbSave(); };
  const msg = t => { const m = body.querySelector('#wbMsg'); if (m) m.textContent = t; };
  body.querySelectorAll('[data-wb]').forEach(b => b.onclick = async () => {
    const a = b.dataset.wb, it = b.dataset.id && D.items.find(x => x.id === b.dataset.id), p = b.dataset.i != null ? D.proposals[+b.dataset.i] : null;
    if (a === 'report') { msg('Bericht wird erstellt …'); const r = await wbExport({ all: body.querySelector('#wbAllProt').checked, withText: body.querySelector('#wbWithText').checked }); msg(r === 'geteilt' ? '✓ Bericht geteilt' : r === 'gespeichert' ? '✓ Bericht als Datei gespeichert (Downloads)' : r === 'kopiert' ? '✓ Bericht in die Zwischenablage kopiert' : r === 'abgebrochen' ? 'Abgebrochen' : 'Ging nicht'); wbRender(); return; }
    if (a === 'analyze') { msg('Mila wertet aus …'); b.textContent = '🔍 wertet aus …'; const r = await wbAnalyzePending(true); msg(r ? (r.n ? `✓ ${r.n} Sitzung(en) ausgewertet: ${r.added} neu, ${r.merged} bekannt` : 'Nichts Neues zum Auswerten.') : 'Läuft schon …'); return; }
    if (a === 'qeclear') { if (confirm('Liste der leisen Fehler leeren?')) { quietErrClear(); wbRender(); } return; }
    if (a === 'note') { const t = prompt('Notiz für Claude:'); if (t && t.trim()) { wbNote(t, 'Werkstattbuch'); wbRender(); } return; }
    if (a === 'done' && it) { it.status = 'erledigt'; it.doneAt = Date.now(); }
    if (a === 'drop' && it) { it.status = 'verworfen'; it.doneAt = Date.now(); }
    if (a === 'ask' && it) { document.getElementById('wbView').style.display = 'none'; helpOpen(); helpAsk(`Erklär mir den Punkt ${it.id} aus dem Werkstattbuch: „${it.title}". Was bedeutet das, und kann ich selbst etwas tun?`, { payload: `Erklär mir den Punkt ${it.id} aus dem Werkstattbuch und was ich selbst tun kann.\nTitel: ${it.title}\nDetail: ${it.detail}\nBelege: ${it.evidence.join(' | ')}\nUrsache: ${it.cause}\nVorschlag: ${it.fix}` }); return; }
    if (a === 'pyes' && p) { if (wbApply(p.k, p.to, p.why, 'Vorschlag, bestätigt')) { p.status = 'übernommen'; p.at = Date.now(); } }
    if (a === 'pno' && p) { p.status = 'abgelehnt'; p.at = Date.now(); }
    if (a === 'ptalk' && p) { const S = WB_SETTINGS[p.k]; document.getElementById('wbView').style.display = 'none'; helpOpen(); helpAsk(`Lass uns über deinen Vorschlag reden: ${S.label} von ${wbShow(p.k, wbGet(p.k))} auf ${wbShow(p.k, p.to)}.`, { payload: `Du hast im Werkstattbuch vorgeschlagen: ${S.label} von ${wbShow(p.k, wbGet(p.k))} auf ${wbShow(p.k, p.to)}. Deine Begründung: ${p.why}\nIch will darüber reden, bevor ich zustimme. Erklär kurz, was sich dadurch für mich ändert und was dagegen spricht; wenn wir uns einig werden, schlag den Wert mit [[set:${p.k}=WERT]] vor.` }); return; }
    if (a === 'undo') { wbUndo(+b.dataset.i); }
    if (a === 'sdel') { if (confirm('Diese gesicherte Sitzung löschen?')) await wbDelSession(+b.dataset.sid); }
    wbSave(); wbRender();
  });
}
// Zugang: Menü und Mila
{
  const it = document.createElement('button');
  it.className = 'drawer-item'; it.id = 'navWb';
  it.innerHTML = '<span class="glyph">📒</span><span>Werkstattbuch<span class="sub">Auffälliges, Notizen, Bericht für Claude</span></span>';
  const ref = document.getElementById('navHelp') || els.navSetup;
  ref.parentNode.insertBefore(it, ref.nextSibling);
  it.onclick = () => { setDrawer(false); wbOpen(); };
}
OV_DEFS.push(['wbView', () => { const v = document.getElementById('wbView'); return !!v && v.style.display !== 'none'; }, () => { document.getElementById('wbView').style.display = 'none'; }]);

// ---------- Mila kennt das Werkstattbuch, nimmt Notizen an und schlägt Einstellungen vor ----------
{
  const origSys = helpSystem;
  helpSystem = function () {
    const open = wb.data.items.filter(x => x.status === 'offen').slice(-12).map(x => `${x.id} (${x.sev}): ${x.title}`);
    return origSys() + `

WERKSTATTBUCH (offene Punkte, die du schon gefunden hast oder Til notiert hat)
${open.join('\n') || '(keine)'}

EINSTELLUNGEN, DIE DU VORSCHLAGEN DARFST
Du änderst nie selbst etwas. Wenn eine Änderung sinnvoll ist, erklär sie und hänge einen Knopf an: [[set:SCHLÜSSEL=WERT]] - Til bestätigt dann selbst. Ist Til unsicher, diskutiert ihr; schlag nur vor, wenn das Protokoll oder Tils Schilderung es nahelegt.
${Object.entries(WB_SETTINGS).map(([k, S]) => `- ${k}: ${S.label}, jetzt ${wbShow(k, wbGet(k))}${S.vals ? ' (erlaubt ' + S.vals.join('/') + ')' : S.bool ? ' (an/aus)' : ` (${S.min} bis ${S.max})`}`).join('\n')}
Notizen: Schreibt Til „Notiz: …", ist sie schon im Werkstattbuch gespeichert. Du kannst auch selbst anbieten, etwas als Notiz für Claude festzuhalten: [[note:kurzer Text]].
Zum Werkstattbuch führt [[open:wb]].`;
  };
  HELP_ACTIONS.wb = ['📒 Werkstattbuch', () => { helpClose(); wbOpen(); }];
  // Notizen direkt speichern, ohne KI
  const origAsk = helpAsk;
  helpAsk = function (text, opts) {
    const m = String(text || '').match(/^\s*(notiz(\s+für\s+claude)?|note)\s*[:\-]\s*([\s\S]+)/i);
    if (m && !(opts && opts.payload)) {
      const it = wbNote(m[3], 'Mila');
      HELP.msgs.push({ role: 'user', content: text });
      HELP.msgs.push({ role: 'assistant', content: it ? `Notiert als ${it.id} im Werkstattbuch. Kommt in den nächsten Bericht für Claude. [[open:wb]]` : 'Da stand nichts drin.' });
      helpSave(); helpRender(); return Promise.resolve();
    }
    return origAsk(text, opts);
  };
  // Knöpfe für [[set:…]] und [[note:…]] in Milas Antworten
  const origRender = helpRender;
  helpRender = function () {
    origRender();
    const box = document.getElementById('helpMsgs'); if (!box) return;
    const bubbles = [...box.children];
    HELP.msgs.forEach((m, idx) => {
      if (m.role === 'user') return;
      const d = bubbles[idx]; if (!d) return;
      const sets = [...String(m.content || '').matchAll(/\[\[set:([a-zA-Z0-9]+)=([^\]]+)\]\]/g)];
      const notes = [...String(m.content || '').matchAll(/\[\[note:([^\]]+)\]\]/g)];
      // die rohen Marker aus dem Text nehmen
      d.querySelectorAll('div').forEach(x => { if (/\[\[(set|note):/.test(x.innerHTML)) x.innerHTML = x.innerHTML.replace(/\[\[(set|note):[^\]]*\]\]/g, ''); });
      if (!sets.length && !notes.length) return;
      const row = document.createElement('div'); row.style.cssText = 'display:flex; flex-wrap:wrap; gap:6px; margin-top:8px;';
      sets.forEach(([, k, v]) => {
        const S = WB_SETTINGS[k]; const val = wbValid(k, v); if (!S || val == null) return;
        const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-primary'; b.style.cssText = 'width:auto; padding:6px 11px; font-size:13px;';
        const done = wbGet(k) === val;
        b.textContent = done ? `✓ ${S.label}: ${wbShow(k, val)}` : `Übernehmen: ${S.label} → ${wbShow(k, val)}`;
        b.disabled = done;
        b.onclick = () => { if (wbConfirmSet(k, val, 'Mit Mila besprochen')) { const p = wb.data.proposals.find(x => x.k === k && x.status === 'offen'); if (p) { p.status = 'übernommen'; p.at = Date.now(); wbSave(); } helpRender(); } };
        row.appendChild(b);
      });
      notes.forEach(([, t]) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-secondary'; b.style.cssText = 'width:auto; padding:6px 11px; font-size:13px;';
        const exists = wb.data.items.some(x => x.kind === 'note' && x.title === t.trim().slice(0, 120));
        b.textContent = exists ? '✓ notiert' : '📝 Als Notiz für Claude merken'; b.disabled = exists;
        b.onclick = () => { wbNote(t, 'Mila'); helpRender(); };
        row.appendChild(b);
      });
      if (row.children.length) d.appendChild(row);
    });
  };
}
// Mila: Werkstattbuch-Knopf in ihrer Kopfzeile und als Schnellwahl
{
  const v = helpView();
  const clear = v.querySelector('#helpClear');
  const b = document.createElement('button'); b.type = 'button'; b.id = 'helpWb'; b.setAttribute('aria-label', 'Werkstattbuch');
  b.style.cssText = clear.style.cssText; b.textContent = '📒';
  b.onclick = () => { helpClose(); wbOpen(); };
  clear.parentNode.insertBefore(b, clear);
  const chips = v.querySelector('#helpChips');
  const n = document.createElement('button'); n.type = 'button'; n.className = 'btn-secondary'; n.style.cssText = 'width:auto; flex:0 0 auto; padding:7px 12px; font-size:13px; white-space:nowrap;';
  n.textContent = '📝 Notiz für Claude';
  n.onclick = () => { const i = v.querySelector('#helpInput'); i.value = 'Notiz: '; i.focus(); };
  chips.insertBefore(n, chips.children[1] || null);
}

// =====================================================================
// ======================= 💶 VERBRAUCH =======================
// =====================================================================
// Zählt mit, was die App bei Venice und ElevenLabs verbraucht - an der Stelle,
// an der die Anfragen das Handy verlassen. Text nach den Token-Angaben der
// Antwort, Bilder nach Stückpreis, Stimmen nach Zeichen. Dazu holt sie auf
// Wunsch das echte Restguthaben bei Venice und den Zeichenstand bei ElevenLabs.
const SP_KEY = 'companion_spend';
const SP_TEXT_PRICE = { 'glm-5-3-flash-uncensored': [0.17, 0.55], 'gemma-4-uncensored': [0.16, 0.50], 'venice-uncensored-1-2': [0.20, 0.90], 'venice-uncensored': [0.20, 0.90], 'venice-uncensored-role-play': [0.50, 2.00] };
const SP_IMG = { generate: 0.01, edit: 0.04, multi: 0.04 };
const sp = { data: null, bal: null, el: null, at: 0, warned: '' };
function spLoad() { try { return JSON.parse(localStorage.getItem(SP_KEY) || '{}'); } catch (e) { return {}; } }
function spGet() { if (!sp.data) { sp.data = spLoad(); sp.data.days = sp.data.days || {}; } return sp.data; }
function spSave() { const D = spGet(); const keys = Object.keys(D.days).sort(); keys.slice(0, Math.max(0, keys.length - 60)).forEach(k => delete D.days[k]); try { safeSet(SP_KEY, JSON.stringify(D)); } catch (e) { quietErr(e); } }
function spDay(d) { const k = new Date(d || Date.now()); return k.getFullYear() + '-' + String(k.getMonth() + 1).padStart(2, '0') + '-' + String(k.getDate()).padStart(2, '0'); }
function spToday() { const D = spGet(); const k = spDay(); return D.days[k] || (D.days[k] = { usd: 0, text: { n: 0, inT: 0, outT: 0, usd: 0 }, img: { n: 0, usd: 0 }, edit: { n: 0, usd: 0 }, video: { n: 0 }, el: { n: 0, chars: 0 }, sfx: { n: 0 } }); }
function spAddUsd(bucket, usd) { const T = spToday(); T[bucket].usd = (T[bucket].usd || 0) + usd; T.usd += usd; }
// ---------- 4.80: Kosten je Abend ----------
// Ein „Abend“ ist alles, was ohne Pause von mehr als 2 Stunden zusammenhängt. Text wird nach Zweck
// aufgeteilt: Gespräch, Vorausdenken, Zusatzfassungen (mehrere Fassungen + Prüfung), Bewegung, Sonstiges.
const SP_EVE_KEY = 'companion_spendEvenings';
const SP_TAG_LABEL = { chat: 'Gespräch', vorausdenken: 'Vorausdenken', fassungen: 'Zusatzfassungen', motion: 'Bewegung', draft: 'Entwürfe & Gedächtnis', img: 'Bilder', edit: 'Bildbearbeitung' };
function spEvenings() { try { const a = JSON.parse(localStorage.getItem(SP_EVE_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function spEvening() {
  const all = spEvenings(), now = Date.now();
  let e = all[all.length - 1];
  if (!e || now - e.end > 2 * 3600000) { e = { start: now, end: now, usd: 0, tags: {}, n: {}, chars: 0 }; all.push(e); }
  return { all, e };
}
function spEveAdd(tag, usd, chars, model) {
  try {
    const { all, e } = spEvening();
    e.end = Date.now();
    if (tag) { e.tags[tag] = (e.tags[tag] || 0) + (usd || 0); e.n[tag] = (e.n[tag] || 0) + 1; e.usd += usd || 0; }
    if (chars) { e.chars += chars; if (model) elModelsAdd(e, model, chars); }
    safeSet(SP_EVE_KEY, JSON.stringify(all.slice(-20)));
  } catch (e) { quietErr(e); }
}
// 4.82: ElevenLabs rechnet je Stimmmodell verschieden ab. Laut Preisliste (Stand Okt. 2026, API):
// v4, v3, Multilingual v2 = 1 Credit je Zeichen; v4 Turbo, v3 Conversational, Flash/Turbo = 0,5.
// Gezählt wird, was die App wirklich schickt - die Credits sind daraus gerechnet (Schätzung).
const EL_MODEL_LABEL = { eleven_v4: 'v4', eleven_v4_turbo: 'v4 Turbo', eleven_v3: 'v3', eleven_v3_conversational: 'v3 Conversational', eleven_multilingual_v2: 'Multilingual v2' };
function elCreditRate(model) { return /turbo|flash|conversational/i.test(String(model || '')) ? 0.5 : 1; }
function elModelLabel(m) { return EL_MODEL_LABEL[m] || String(m || 'unbekannt').replace(/^eleven_/, ''); }
function elModelsAdd(obj, model, chars) { if (!obj.models) obj.models = {}; obj.models[model] = (obj.models[model] || 0) + chars; obj.credits = (obj.credits || 0) + chars * elCreditRate(model); }
// Vergleich: was hätten dieselben Zeichen mit „alles v4“ bzw. „alles v4 Turbo“ gekostet?
function elCompare(models) {
  const chars = Object.values(models || {}).reduce((a, b) => a + b, 0);
  const real = Object.entries(models || {}).reduce((a, [m, c]) => a + c * elCreditRate(m), 0);
  return { chars, real: Math.round(real), full: chars, turbo: Math.round(chars * 0.5) };
}
function spTagOf(tag) { const t = String(tag || 'chat'); return SP_TAG_LABEL[t] ? t : /motion|beweg/i.test(t) ? 'motion' : t === 'chat' ? 'chat' : 'draft'; }
function spEveningLine(e) {
  if (!e) return '';
  const parts = Object.entries(e.tags).filter(([, v]) => v >= 0.0005).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${SP_TAG_LABEL[k] || k} ${spUsd(v)}`);
  return `${spUsd(e.usd)}${parts.length ? ' (' + parts.join(' · ') + ')' : ''}${e.chars ? ` · ${e.chars.toLocaleString('de-DE')} Zeichen Stimme${e.credits ? ` (≈ ${Math.round(e.credits).toLocaleString('de-DE')} Credits)` : ''}` : ''}`;
}
{
  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const res = await origFetch(input, init);
    try {
      if (!res.ok) return res;
      if (url.startsWith('https://api.venice.ai/api/v1/chat/completions')) {
        res.clone().json().then(j => {
          const u = j && j.usage; if (!u) return;
          const model = String(j.model || '').toLowerCase();
          const pr = SP_TEXT_PRICE[model] || Object.entries(SP_TEXT_PRICE).find(([k]) => model.startsWith(k))?.[1] || [0.5, 2.0];
          const usd = (u.prompt_tokens || 0) * pr[0] / 1e6 + (u.completion_tokens || 0) * pr[1] / 1e6;
          const T = spToday(); T.text.n++; T.text.inT += u.prompt_tokens || 0; T.text.outT += u.completion_tokens || 0;
          spAddUsd('text', usd); spSave();
          spEveAdd(spTagOf(init && init.spendTag), usd);
        }).catch(quietErr);
      } else if (/api\.venice\.ai\/api\/v1\/image\/(generate|edit|multi)/.test(url)) {
        const kind = url.match(/image\/(generate|edit|multi)/)[1];
        const T = spToday(); const b = kind === 'generate' ? 'img' : 'edit';
        T[b].n++; spAddUsd(b, SP_IMG[kind]); spSave(); spEveAdd(b, SP_IMG[kind]);
      } else if (url.startsWith('https://api.venice.ai/api/v1/video/') && /queue|generate/.test(url)) {
        spToday().video.n++; spSave();
      } else if (url.startsWith('https://api.elevenlabs.io/v1/text-to-speech/')) {
        let chars = 0, model = ''; try { const b = JSON.parse(init && init.body || '{}'); chars = String(b.text || '').length; model = String(b.model_id || ''); } catch (e) { quietErr(e); }
        const T = spToday(); T.el.n++; T.el.chars += chars; if (model) elModelsAdd(T.el, model, chars); spSave(); spEveAdd('', 0, chars, model);
      } else if (/api\.elevenlabs\.io\/v1\/(sound-generation|music)/.test(url)) {
        spToday().sfx.n++; spSave();
      }
    } catch (e) { quietErr(e); }
    return res;
  };
}
// Echte Stände abfragen
async function spRefresh() {
  const out = {};
  try {
    const key = apiKeyFor('companion_apiKey_venice');
    if (key) {
      const r = await fetch('https://api.venice.ai/api/v1/api_keys/rate_limits', { headers: { Authorization: 'Bearer ' + key } });
      if (r.ok) { const j = await r.json(); const b = (j && j.data && j.data.balances) || {}; out.venice = { usd: b.USD, diem: b.DIEM, bundled: b.BUNDLED_CREDITS }; }
      else out.veniceErr = 'Venice ' + r.status;
    }
  } catch (e) { out.veniceErr = 'Venice nicht erreichbar'; }
  try {
    const key = apiKeyFor('companion_elevenKey');
    if (key) {
      const r = await fetch('https://api.elevenlabs.io/v1/user/subscription', { headers: { 'xi-api-key': key } });
      if (r.ok) { const j = await r.json(); out.eleven = { used: j.character_count, limit: j.character_limit, reset: j.next_character_count_reset_unix, tier: j.tier }; }
      else out.elevenErr = 'ElevenLabs ' + r.status;
    }
  } catch (e) { out.elevenErr = 'ElevenLabs nicht erreichbar'; }
  sp.bal = out; sp.at = Date.now();
  try { safeSet('companion_spendBal', JSON.stringify({ at: sp.at, bal: out })); } catch (e) { quietErr(e); }
  spWarn();
  return out;
}
try { const o = JSON.parse(localStorage.getItem('companion_spendBal') || 'null'); if (o) { sp.bal = o.bal; sp.at = o.at; } } catch (e) { quietErr(e); }
setTimeout(() => { if (!sp.at || Date.now() - sp.at > 3600000) spRefresh().catch(quietErr); }, 15000);
setInterval(() => { if (Date.now() - sp.at > 3600000) spRefresh().catch(quietErr); }, 600000);
// Einmal am Tag warnen, wenn ein Guthaben knapp wird
function spLow() {
  const B = sp.bal || {}; const out = [];
  if (B.venice && Number.isFinite(B.venice.usd) && (B.venice.usd + (B.venice.bundled || 0)) < 1 && !(B.venice.diem > 0)) out.push(`Venice-Guthaben fast leer (${spUsd((B.venice.usd || 0) + (B.venice.bundled || 0))})`);
  if (B.eleven && B.eleven.limit && B.eleven.limit - B.eleven.used < B.eleven.limit * 0.10) out.push(`ElevenLabs: nur noch ${(B.eleven.limit - B.eleven.used).toLocaleString('de-DE')} Zeichen`);
  return out;
}
function spWarn() {
  const low = spLow(); if (!low.length) return;
  const key = spDay() + low.join();
  if (sp.warned === key || localStorage.getItem('companion_spendWarned') === key) return;
  sp.warned = key; safeSet('companion_spendWarned', key);
  try { addMsg('system', '💶 ' + low.join(' · ') + '. Details unter Ich → Verbrauch.'); } catch (e) { quietErr(e); }
}
function elevenBalanceLine() {
  const B = (typeof sp !== 'undefined' && sp.bal) || {};
  if (B.eleven && B.eleven.limit) {
    const left = B.eleven.limit - B.eleven.used;
    return `${left.toLocaleString('de-DE')} von ${B.eleven.limit.toLocaleString('de-DE')} Zeichen frei (${Math.round(left / B.eleven.limit * 100)} %)${B.eleven.reset ? ', neu ab ' + new Date(B.eleven.reset * 1000).toLocaleDateString('de-DE') : ''}${sp.at ? ' · Stand ' + new Date(sp.at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : ''}`;
  }
  return B.elevenErr ? B.elevenErr + ' (der Schlüssel darf das Konto evtl. nicht lesen)' : 'noch nicht abgefragt';
}
function spUsd(v) { return (v < 0.1 ? (v * 100).toFixed(1).replace('.', ',') + ' ct' : '$' + v.toFixed(2).replace('.', ',')); }
function spSum(days) {
  const D = spGet(); const S = { usd: 0, text: 0, img: 0, edit: 0, el: 0, chars: 0, models: {}, video: 0, sfx: 0, textUsd: 0, imgUsd: 0, editUsd: 0 };
  for (let i = 0; i < days; i++) {
    const T = D.days[spDay(Date.now() - i * 86400000)]; if (!T) continue;
    S.usd += T.usd; S.text += T.text.n; S.textUsd += T.text.usd || 0; S.img += T.img.n; S.imgUsd += T.img.usd || 0; S.edit += T.edit.n; S.editUsd += T.edit.usd || 0; S.el += T.el.n; S.chars += T.el.chars; Object.entries(T.el.models || {}).forEach(([k, v]) => { S.models[k] = (S.models[k] || 0) + v; }); S.video += T.video.n; S.sfx += T.sfx.n;
  }
  return S;
}
function spCardHtml() {
  const t = spSum(1), w = spSum(7), m = spSum(30);
  const B = sp.bal || {};
  const ven = B.venice ? `${spUsd(B.venice.usd || 0)}${B.venice.bundled ? ' + ' + spUsd(B.venice.bundled) + ' Bonus' : ''}${B.venice.diem ? ' · ' + B.venice.diem + ' DIEM' : ''}` : (B.veniceErr || (apiKeyFor('companion_apiKey_venice') ? '-' : 'kein Schlüssel'));
  const el = B.eleven ? `${(B.eleven.limit - B.eleven.used).toLocaleString('de-DE')} von ${B.eleven.limit.toLocaleString('de-DE')} Zeichen frei${B.eleven.reset ? ' · neu ab ' + new Date(B.eleven.reset * 1000).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) : ''}` : (B.elevenErr || (localStorage.getItem('companion_elevenKey') ? '-' : 'kein Schlüssel'));
  const elPct = B.eleven && B.eleven.limit ? Math.min(100, Math.round(B.eleven.used / B.eleven.limit * 100)) : null;
  const low = spLow();
  const row = (l, v) => `<div style="display:flex; justify-content:space-between; gap:10px; font-size:13.5px; padding:3px 0;"><span style="color:var(--text-dim);">${l}</span><span style="font-variant-numeric:tabular-nums; text-align:right;">${v}</span></div>`;
  return `<div class="me-card" id="spCard"><div style="display:flex; align-items:center;"><div class="home-label" style="margin:0; flex:1;">💶 Verbrauch</div><button type="button" id="spRefresh" class="btn-secondary" style="width:auto; padding:5px 10px; font-size:12px;">↻ Guthaben</button></div>
    <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:8px; margin:10px 0 8px; text-align:center;">
      ${[['heute', t.usd], ['7 Tage', w.usd], ['30 Tage', m.usd]].map(([l, v]) => `<div style="background:var(--bg-panel-raised, #241c1f); border-radius:12px; padding:8px 4px;"><div style="font:700 18px var(--font-body, sans-serif); font-variant-numeric:tabular-nums;">${spUsd(v)}</div><div style="font-size:11.5px; color:var(--text-dim);">${l}</div></div>`).join('')}
    </div>
    ${row('Venice-Guthaben', ven)}
    ${row('ElevenLabs', el)}
    ${elPct != null ? `<div style="height:6px; border-radius:3px; background:var(--line); overflow:hidden; margin:4px 0 6px;"><div style="height:100%; width:${elPct}%; background:${elPct > 90 ? '#e0526b' : 'var(--accent, #d0516a)'};"></div></div>` : ''}
    ${low.length ? `<div style="font-size:13px; color:#e0526b; margin:4px 0;">⚠ ${esc(low.join(' · '))}</div>` : ''}
    ${(() => {
      const ev = spEvenings().slice(-6).reverse(); if (!ev.length) return '';
      const when = e => new Date(e.start).toLocaleString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      const pw = precogWin(), hit = pw.filter(r => r.h).length;
      return `<div style="font-size:13.5px; margin:8px 0 2px;"><span style="color:var(--text-dim);">Letzter Abend (${esc(when(ev[0]))}):</span> ${esc(spEveningLine(ev[0]))}</div>
        ${pw.length ? `<div class="hint" style="margin:2px 0;">⚡ Vorausdenken traf in ${hit} von ${pw.length} Runden${pw.length >= 15 ? ` - es bereitet ${precogPlan().length === Object.keys(PRECOG).length ? 'weiter alles' : 'nur noch vor, was du nutzt'} vor` : ''}.</div>` : ''}
        ${ev.length > 1 ? `<details style="margin-top:4px;"><summary style="font-size:12.5px; color:var(--text-dim); cursor:pointer;">Frühere Abende</summary>${ev.slice(1).map(e => `<div style="font-size:12.5px; padding:3px 0;"><span style="color:var(--text-dim);">${esc(when(e))}:</span> ${esc(spEveningLine(e))}</div>`).join('')}</details>` : ''}`;
    })()}
    ${(() => {
      const c = elCompare(m.models); if (!c.chars) return '';
      const n = x => x.toLocaleString('de-DE');
      return `<div class="hint" style="margin:6px 0 2px;">🎙️ Stimmen, 30 Tage: ${n(c.chars)} Zeichen ≈ <b>${n(c.real)} Credits</b>. Alles mit v4 wären es ${n(c.full)}, alles mit v4 Turbo ${n(c.turbo)} Credits${c.real > c.turbo ? ` - Turbo spart also etwa ${n(c.real - c.turbo)}` : ''}. Turbo klingt etwas weniger ausdrucksstark, antwortet aber schneller.</div>`;
    })()}
    <details style="margin-top:6px;"><summary style="font-size:12.5px; color:var(--text-dim); cursor:pointer;">Aufschlüsselung (7 Tage)</summary>
      ${row(`Antworten (${w.text})`, spUsd(w.textUsd))}
      ${row(`Bilder neu (${w.img})`, spUsd(w.imgUsd))}
      ${row(`Bilder über Vorlage (${w.edit})`, spUsd(w.editUsd))}
      ${w.video ? row('Videos', w.video + ' (Preis je nach Modell)') : ''}
      ${row(`Stimmen ElevenLabs (${w.el})`, w.chars.toLocaleString('de-DE') + ' Zeichen')}
      ${Object.keys(w.models).length ? Object.entries(w.models).sort((a, b) => b[1] - a[1]).map(([k, v]) => row(`&nbsp;&nbsp;davon ${esc(elModelLabel(k))} (${elCreditRate(k) === 1 ? '1' : '0,5'} Credit/Zeichen)`, v.toLocaleString('de-DE') + ' Zeichen')).join('') : ''}
      ${w.sfx ? row('Geräusche/Musik erzeugt', String(w.sfx)) : ''}
      <p class="hint" style="margin:6px 0 0;">Venice-Beträge sind aus Listenpreisen und den Token-Angaben gerechnet; der Guthabenstand kommt direkt von Venice${sp.at ? ' (Stand ' + new Date(sp.at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ')' : ''}. ElevenLabs rechnet in Zeichen bzw. Credits deines Tarifs.</p>
    </details></div>`;
}
function spPaint() {
  const host = document.getElementById('meSummary'); if (!host) return;
  host.querySelector('#spCard')?.remove();
  const d = document.createElement('div'); d.innerHTML = spCardHtml();
  const card = d.firstElementChild;
  host.insertBefore(card, host.children[1] || null);
  card.querySelector('#spRefresh').onclick = async e => { e.target.textContent = '…'; await spRefresh(); spPaint(); };
}
{
  const orig = renderMeSummary;
  renderMeSummary = function () { orig.apply(this, arguments); try { spPaint(); } catch (e) { console.error(e); } };
}
// Mila kennt Verbrauch und Guthaben
{
  const orig = helpContext;
  helpContext = function () {
    const w = spSum(7), t = spSum(1), B = sp.bal || {};
    return orig() + `\nVerbrauch: heute ${spUsd(t.usd)}, 7 Tage ${spUsd(w.usd)} (Antworten ${spUsd(w.textUsd)}, Bilder ${spUsd(w.imgUsd + w.editUsd)}, ElevenLabs ${w.chars} Zeichen). Guthaben: Venice ${B.venice ? spUsd((B.venice.usd || 0) + (B.venice.bundled || 0)) : 'unbekannt'}${B.eleven ? `, ElevenLabs ${B.eleven.limit - B.eleven.used} von ${B.eleven.limit} Zeichen frei` : ''}.${spLow().length ? ' KNAPP: ' + spLow().join(', ') + ' - sprich das an.' : ''} Die Übersicht steht unter Ich → Verbrauch ([[open:me]]).`;
  };
}

// ---------- Miteinander scherzen, Geräusche ansagen ----------
{
  const orig = crowdBlock;
  crowdBlock = function () {
    let t = orig();
    const n = aiCharacters().filter(c => !c.isNarrator).length;
    if (n >= 2) t += `\n\nMITEINANDER: Die Figuren dürfen zwischendurch auch miteinander scherzen - sich necken, aufziehen, sich gegenseitig zum Lachen bringen, gemeinsam herzhaft lachen ([lacht herzhaft], [prustet los]). Kurz und passend zur Stimmung, aus ihrem Charakter heraus, nicht in jeder Antwort; in sehr intensiven Momenten höchstens ein frecher Halbsatz.`;
    try { if (sfxEnabled()) t += `\n\nGERÄUSCHE: Was ihr in der Handlung beschreibt, hört Til teils wirklich - etwa wenn eine Peitsche oder Gerte knallt, Handschellen klicken, eine Kette rasselt, Gläser anstoßen, eine Tür aufgeht, ein Klaps fällt. Nutzt das, wenn es zur Szene passt, aber nicht ständig.`; } catch (e) { quietErr(e); }
    return t;
  };
}

// =====================================================================
// ======== 🎙 SPRACHBEFEHLE DIREKT AUFS GERÄT (ohne Umweg über die KI) ========
// =====================================================================
// „schneller", „langsamer", „stopp" gab es schon. Dazu kommen jetzt: tiefer/
// länger, kürzer, an der Spitze, an der Basis, weiter - und „nicht aufhören"
// wird nicht mehr als „aufhören" missverstanden. Der Wunsch bleibt ein paar
// Minuten als Richtung bestehen, damit die nächste Antwort ihn nicht gleich
// wieder überfährt; die Figur hört ihn ohnehin mit.
const vq = { last: {}, ownWishAt: 0 };
{
  const origWish = quickTempoWish;
  quickTempoWish = function (text) {
    const t = ' ' + String(text || '').toLowerCase() + ' ';
    if (/\b(stopp|stop|hör auf|hör mal auf|halt an|aufhören)\b/.test(t) && origWish(text) === 'stop') return 'stop';   // 5.40: „Stopp, noch mal von vorn" galt als „weiter"
    if (/\b(nicht aufhören|hör nicht auf|bloß nicht aufhören|nur nicht aufhören|weitermachen|mach weiter|weiter so|nochmal|noch mal)\b/.test(t)) return 'resume';
    if (/^\s*(weiter|weiter bitte|bitte weiter)\s*[!.]*\s*$/.test(String(text || '').toLowerCase())) return 'resume';
    const w = origWish(text);
    if (w) return w;
    // 5.41: „Ich halte es nicht länger aus" ist kein Wunsch nach längeren Zügen
    const lang = !/nicht (?:mehr |viel |noch )*länger|länger (?:\p{L}+ )*(?:aus|durch|warten|bleiben|dauern|zurückhalten)(?!\p{L})/u.test(t);
    if (lang && /\b(tiefer|länger|ganz rein|ganze länge|volle länge|lange züge|längere züge|ganz runter)\b/.test(t)) return 'longer';
    if (/\b(kürzer|kurze züge|kleinere bewegungen)\b/.test(t)) return 'shorter';
    if (/\b(an der spitze|nur die spitze|nur an der spitze|ganz oben)\b/.test(t)) return 'tip';
    if (/\b(an der basis|ganz unten|unten bleiben|nur unten)\b/.test(t)) return 'base';
    return null;
  };
  const origApply = applyQuickTempo;
  applyQuickTempo = function (wish) {
    if (!wish) return;
    const devs = [[1, device1], [2, device2]].filter(([, d]) => d && d.isConnected && d.isConnected());
    // Vor einem Stopp merken, was lief - für „weiter"
    if (wish === 'stop') devs.forEach(([n, d]) => { const st = d.getState && d.getState(); if (st && st.texture !== 'stop' && st.bpm > 0) vq.last[n] = Object.assign({}, st); });
    if (['stop', 'slower', 'faster', 'harder'].includes(wish)) { origApply(wish); vqWish(wish); return; }
    devs.forEach(([num, dev]) => {
      const st = dev.getState ? dev.getState() : null;
      const lim = { lo: parseInt(localStorage.getItem(`companion_d${num}_minPos`) || '50', 10), hi: parseInt(localStorage.getItem(`companion_d${num}_maxPos`) || '950', 10) };
      if (wish === 'resume') {
        if (st && st.texture !== 'stop' && st.bpm > 0) return;
        const prev = vq.last[num]; if (!prev) return;
        dev.setMotion(prev);
        logEvent('msg', { role: 'system', text: `Sofortreaktion Gerät ${num}: weiter (${prev.low}-${prev.high}@${prev.bpm})` });
        return;
      }
      if (!st || !(st.bpm > 0) || st.texture === 'stop' || st.texture === 'hold') return;
      let lo = st.low ?? 300, hi = st.high ?? 700; const len = hi - lo, mid = (lo + hi) / 2;
      if (wish === 'longer') { lo = Math.max(lim.lo, lo - 140); hi = Math.min(lim.hi, hi + 140); }
      else if (wish === 'shorter') { const L = Math.max(150, len * 0.6); lo = Math.max(lim.lo, mid - L / 2); hi = Math.min(lim.hi, mid + L / 2); }
      else if (wish === 'tip') { const L = Math.min(Math.max(150, len), 300); hi = lim.hi; lo = hi - L; }
      else if (wish === 'base') { const L = Math.min(Math.max(150, len), 350); lo = lim.lo; hi = lo + L; }
      dev.setMotion({ low: Math.round(lo), high: Math.round(hi), bpm: st.bpm, texture: st.texture });
      logEvent('msg', { role: 'system', text: `Sofortreaktion Gerät ${num}: ${{ longer: 'länger', shorter: 'kürzer', tip: 'an der Spitze', base: 'an der Basis' }[wish]} (${st.low}-${st.high} → ${Math.round(lo)}-${Math.round(hi)})` });
    });
    vqWish(wish);
  };
}
// Den Wunsch für ein paar Minuten als Richtung festhalten (wie die Steuerfläche)
// 4.27: Der Wunsch zeigt jetzt in die Richtung, die Til verlangt hat. Vorher wurde einfach das gerade laufende
// Tempo als Wunsch gespeichert - nach „härter" (18 → 24 Hübe) hieß es dann „Wunsch: sehr langsam", und die
// Figuren bekamen das minutenlang als Vorgabe. Genau das Gegenteil.
function vqWish(dir) {
  const st = device1 && device1.getState ? device1.getState() : null;
  if (!st || st.texture === 'stop' || !(st.bpm > 0)) return;
  const mapped = Math.max(0, Math.min(1, (st.bpm - WISH_BPM_MIN) / (WISH_BPM_MAX - WISH_BPM_MIN)));
  const prev = motionWish.active ? motionWish.speed : mapped;
  const sp = dir === 'harder' ? Math.max(mapped, prev + 0.25, 0.7) : dir === 'faster' ? Math.max(mapped, prev + 0.2, 0.5) : dir === 'slower' ? Math.min(mapped, prev - 0.2) : prev;
  motionWish.speed = Math.max(0, Math.min(1, sp));
  motionWish.stroke = Math.max(0, Math.min(1, ((st.high - st.low) - 150) / 849));
  if (dir === 'harder') motionWish.stroke = Math.max(motionWish.stroke, 0.7);
  motionWish.active = true; motionWish.since = Date.now(); motionWish.rampStart = 0;
  vq.ownWishAt = motionWish.since;
}
setInterval(() => { if (vq.ownWishAt && motionWish.active && motionWish.since === vq.ownWishAt && Date.now() - vq.ownWishAt > 240000) { motionWish.active = false; vq.ownWishAt = 0; } }, 15000);

// =====================================================================
// ======================= 💾 SICHERUNG JEDEN MONAT =======================
// =====================================================================
// Einmal im Monat (nicht mitten in einer Sitzung) fragt die App nach einer
// Sicherung. Das Kennwort kann auf Wunsch auf dem Gerät gemerkt werden.
function bkLast() { return parseInt(localStorage.getItem('companion_lastBackup') || '0', 10); }
{
  const btn = els.exportSettingsBtn;
  const orig = btn.onclick;
  btn.onclick = async (e) => { const r = await orig.call(btn, e); if (/Sicherung fertig/.test(els.bkInfo.textContent)) safeSet('companion_lastBackup', String(Date.now())); return r; };
}
async function bkRun(password, withAudio) {
  const bytes = await buildEncryptedBackup(password, { settings: true, images: true, stories: true, audio: !!withAudio }, () => {});
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const name = `archiv-${stamp}.dat`;
  const blob = new Blob([bytes], { type: 'application/octet-stream' });
  const r = await deliverFile(blob, name).catch(() => null);
  safeSet('companion_lastBackup', String(Date.now()));
  try { logEvent('msg', { role: 'system', text: `Sicherung erstellt: ${name}, ${(bytes.length / 1048576).toFixed(1)} MB.` }); } catch (e) { quietErr(e); }
  return { name, mb: bytes.length / 1048576, blob, r };
}
function bkOpen(reason) {
  const wrap = sheetWrap('bkSheet', '💾 Sicherung');
  const body = wrap.querySelector('.sheet-body');
  const last = bkLast();
  const saved = localStorage.getItem('companion_bkPassSaved') || '';
  body.innerHTML = `<p class="hint" style="margin-top:0;">${reason ? esc(reason) + ' ' : ''}${last ? `Letzte Sicherung: ${new Date(last).toLocaleDateString('de-DE')} (vor ${Math.round((Date.now() - last) / 86400000)} Tagen).` : 'Noch keine Sicherung gemacht.'} Gesichert werden Figuren, Galerie, Geschichten, Einstellungen und das Werkstattbuch - verschlüsselt mit deinem Kennwort.</p>
    <label for="bkAutoPass">Kennwort (mindestens 8 Zeichen)</label>
    <input type="password" id="bkAutoPass" value="${esc(saved)}" autocomplete="new-password" style="width:100%; box-sizing:border-box;">
    <label style="display:flex; gap:8px; align-items:center; font-size:13px; margin-top:8px;"><input type="checkbox" id="bkRemember" ${saved ? 'checked' : ''} style="width:auto; margin:0;"> Kennwort auf diesem Gerät merken (dann reicht nächstes Mal ein Tipp)</label>
    <label style="display:flex; gap:8px; align-items:center; font-size:13px; margin-top:6px;"><input type="checkbox" id="bkWithAudio" style="width:auto; margin:0;"> auch Töne und Stimmen (deutlich größer)</label>
    <div id="bkAutoInfo" class="hint" style="min-height:18px;"></div>
    <div style="display:grid; grid-template-columns:2fr 1fr; gap:8px; margin-top:8px;">
      <button type="button" id="bkGo" class="btn-primary">💾 Jetzt sichern</button>
      <button type="button" id="bkLater" class="btn-secondary">Später</button>
    </div>`;
  const info = t => { body.querySelector('#bkAutoInfo').textContent = t; };
  body.querySelector('#bkLater').onclick = () => { safeSet('companion_bkSnooze', String(Date.now() + 2 * 86400000)); closeSheet('bkSheet'); };
  body.querySelector('#bkGo').onclick = async () => {
    const pw = body.querySelector('#bkAutoPass').value;
    if (!pw || pw.length < 8) { info('Bitte ein Kennwort mit mindestens 8 Zeichen.'); return; }
    if (body.querySelector('#bkRemember').checked) safeSet('companion_bkPassSaved', pw); else localStorage.removeItem('companion_bkPassSaved');
    const go = body.querySelector('#bkGo'); go.disabled = true; go.textContent = 'Sichert …';
    try {
      const r = await bkRun(pw, body.querySelector('#bkWithAudio').checked);
      info(`✓ ${r.name} (${r.mb.toFixed(1)} MB) - liegt in den Downloads bzw. „Dateien". Kennwort gut aufbewahren.`);
      go.textContent = '⬇ Nochmal speichern'; go.disabled = false;
      go.onclick = () => deliverFile(r.blob, r.name);
    } catch (e) { info('Ging nicht: ' + e.message); go.disabled = false; go.textContent = '💾 Jetzt sichern'; }
  };
  openSheet('bkSheet');
}
setTimeout(function bkCheck() {
  const busy = (typeof inSession === 'function' && inSession()) || (typeof g3 !== 'undefined' && g3.active) || (typeof ar !== 'undefined' && ar.active);
  const snooze = parseInt(localStorage.getItem('companion_bkSnooze') || '0', 10);
  const due = Date.now() - bkLast() > 30 * 86400000 && Date.now() > snooze && figureArchive.length > 0;   // monatlich - der Geräte-Abgleich hält die Geräte täglich gleich, die Datei ist der Rettungsanker
  if (due && !busy && !document.querySelector('.sheet-wrap[style*="flex"]')) bkOpen('Zeit für die monatliche Sicherung.');
  else if (due) setTimeout(bkCheck, 120000);
}, 40000);
OV_DEFS.push(['bkSheet', () => { const v = document.getElementById('bkSheet'); return !!v && v.style.display !== 'none'; }, () => closeSheet('bkSheet')]);

// Sprachaufbereitung für jede gesprochene Zeile (4.07: früher vier Wickel an drei Stellen; 4.08: ohne Venice-Stimmen)
function prepareSpeech(text, role, timed, ctx) {
  // 3D: Was gesprochen wird, steuert Stellung und zweite Hand
  try { avkFromText(text); } catch (e) { quietErr(e); }
  const r = prepareSpeechBase(text, role, timed, ctx);
  if (r && typeof r.play === 'function') {
    const op = r.play;
    r.play = function () {
      // 3D: Takt für die Lippen, wer spricht (Mund und Untertitel)
      AV.speakT0 = performance.now();
      AV.speaker = role; AV.caption = stripAudioTags(String(text || ''));
      avCaption();
      const p = op.apply(this, arguments);
      Promise.resolve(p).finally(() => { if (AV.speaker === role) { AV.speaker = null; setTimeout(avCaption, 1500); } });
      return p;
    };
  }
  return r;
}
{
  const mk = (id, glyph, title, sub, fn) => { const it = document.createElement('button'); it.className = 'drawer-item'; it.id = id; it.innerHTML = `<span class="glyph">${glyph}</span><span>${title}<span class="sub">${sub}</span></span>`; it.onclick = () => { setDrawer(false); fn(); }; return it; };
  const ref = document.getElementById('navWb') || els.navSetup;
  ref.parentNode.insertBefore(mk('navBk', '💾', 'Sicherung', 'jetzt sichern, Kennwort merken', () => bkOpen('')), ref.nextSibling);
  // 4.93: Geräte-Abgleich direkt im Menü (Handy ↔ Tablet, Berichte für Claude)
  const bk = document.getElementById('navBk');
  bk.parentNode.insertBefore(mk('navSync', '🔄', 'Geräte-Abgleich', 'Handy ↔ Tablet, Berichte für Claude', () => showSettings('sync')), bk.nextSibling);
}

// 3.97: Felder im Live-Start mit den Einstellungen von „Auf die Minute" verbinden
{
  const m = document.getElementById('gameDlMin'), e = document.getElementById('gameDlEdges');
  const fill = () => { const d = dlCfg();
    if (m) { if (![...m.options].some(o => +o.value === +d.min)) { const o = document.createElement('option'); o.value = d.min; o.textContent = 'in ' + d.min + ' Minuten'; m.appendChild(o); } m.value = String(d.min); }
    if (e) e.value = String(Math.min(4, d.edges)); };
  fill();
  if (m) m.onchange = () => dlSaveCfg(Object.assign(dlCfg(), { min: parseInt(m.value, 10) }));
  if (e) e.onchange = () => dlSaveCfg(Object.assign(dlCfg(), { edges: parseInt(e.value, 10) }));
  els.gameSelect.addEventListener('focus', fill);
}

// =====================================================================
// ======================= 🃏 KARTEN DES ABENDS: SIE STELLEN SICH VOR =======================
// =====================================================================
// Jede Karte wird von ihren Figuren selbst vorgestellt - in ihrer Stimme,
// direkt an Til: wer sie sind, was sie vorhaben, ein verlockender Ausblick.
// Beim Wischen zur nächsten Karte beginnt deren Vorstellung von selbst.
const pv = { token: 0, added: [], obs: null, cur: -1, auto: localStorage.getItem('companion_ptAuto') !== 'false' };
{
  // Neue Karten bringen ihre Vorstellung gleich mit
  const sysMark = 'Antworte NUR als JSON: {"cards": [{"title": "...", "teaser": "...", "cast": ["..."], "scene": "..."}]}';
  const origMake = makePitches;
  makePitches = async function (...args) {
    const origCall = callProvider;
    callProvider = function (prov, sys, msgs, temp, budget, opts) {
      if (typeof sys === 'string' && sys.includes(sysMark)) {
        sys = sys.replace(sysMark, `Dazu je Karte "voice": Die Figuren der Karte stellen sie Til SELBST vor, gesprochen und direkt an ihn: wer sie sind (ein Halbsatz, mit Namen), was sie heute Abend mit ihm vorhaben, ein verlockender Ausblick, der Lust macht, ohne alles zu verraten. 1 bis 3 Zeilen, jede von einer Figur dieser Karte (bei mehreren Figuren ein kleiner Wortwechsel: die zweite greift auf, was die erste gerade gesagt hat; jede Zeile ist ein fertiger Gedanke), zusammen höchstens 60 Wörter. Audio-Tags wie [lacht leise], [flüstert], [seufzt] sind erlaubt.
Antworte NUR als JSON: {"cards": [{"title": "...", "teaser": "...", "cast": ["..."], "scene": "...", "voice": [{"name": "...", "text": "..."}]}]}`);
        budget = Math.max(budget || 0, taskBudget('draft', 3900));
      }
      return origCall.call(this, prov, sys, msgs, temp, budget, opts);
    };
    let P;
    try { P = await origMake(...args); } finally { callProvider = origCall; }
    return P;
  };
}
// 5.36: Die Vorstellung („voice") übernimmt makePitches jetzt direkt je Karte - vorher ging sie nach Position und konnte verrutschen.
function pvClean(lines, c) {
  const names = c.cast.length ? c.cast : [];
  return (lines || []).map(l => ({ name: (matchSpeakerName(String(l.name || ''), names) || names[0] || ''), text: String(l.text || '').trim() })).filter(l => l.name && l.text).slice(0, 3);
}
// Ältere Karten (oder fehlende Vorstellung): einzeln nachholen
async function pvVoice(P, i) {
  const c = P.cards[i];
  if (c.voice && c.voice.length) return c.voice;
  if (c._voiceBusy) return c._voiceBusy;
  c._voiceBusy = (async () => {
    const figs = c.cast.map(n => figureByName(n)).filter(Boolean).map(f => latestVersion(f));
    if (!figs.length) return [];
    const sys = `Karte für heute Abend: „${c.title}" - ${c.teaser}
Szene: ${c.scene}
Figuren: ${figs.map(v => v.name + ': ' + figureGist(v)).join('\n')}
Die Figuren stellen diese Karte Til SELBST vor, gesprochen und direkt an ihn: wer sie sind (ein Halbsatz, mit Namen), was sie heute Abend mit ihm vorhaben, ein verlockender Ausblick, der Lust macht, ohne alles zu verraten. Erwachsene, erotisch, in ihrer eigenen Art zu sprechen. 1 bis 3 Zeilen, jede von einer dieser Figuren (bei mehreren ein kleiner Wortwechsel: die zweite greift auf, was die erste gerade gesagt hat), zusammen höchstens 60 Wörter. Audio-Tags wie [lacht leise], [flüstert], [seufzt] sind erlaubt.
Antworte NUR als JSON: {"voice": [{"name": "...", "text": "..."}]}`;
    try {
      const provider = localStorage.getItem('companion_llmProvider') || 'venice';
      const j = parseJsonLoose(await callProvider(provider, sys, [{ role: 'user', content: 'Gib das JSON zurück.' }], 0.95, taskBudget('draft', 600), { task: 'draft' }));
      c.voice = pvClean(j && j.voice, c);
    } catch (e) { c.voice = []; }
    const cur = pitchesToday();
    if (cur) { const k = cur.cards.findIndex(x => x.key === c.key); if (k >= 0) { cur.cards[k].voice = c.voice; safeSet('companion_pitches', JSON.stringify(cur)); } }
    delete c._voiceBusy;
    return c.voice;
  })();
  return c._voiceBusy;
}
// Stimmen brauchen die Figuren in der Besetzung - kurz dazunehmen, beim Schließen wieder raus
function pvEnsure(names) {
  names.forEach(n => {
    if (characters.some(c => c.name === n)) return;
    const f = figureByName(n); if (!f) return;
    const ch = characterFromVersion(f); if (!ch) return;
    characters.push(ch); pv.added.push(ch.name);
  });
}
function pvCleanup() {
  pvStop();
  if (pv.added.length && !(typeof inSession === 'function' && inSession())) characters = characters.filter(c => !pv.added.includes(c.name));
  pv.added = [];
  if (pv.obs) { pv.obs.disconnect(); pv.obs = null; }
  pv.cur = -1;
}
function pvStop() {
  pv.token++;
  try { interruptPlayback(); } catch (e) { quietErr(e); }
  document.querySelectorAll('.pv-cap').forEach(x => { x.style.opacity = '0'; });
  document.querySelectorAll('.pt-card.pv-live').forEach(x => x.classList.remove('pv-live'));
}
async function pvSpeak(P, i) {
  pvStop();
  const my = pv.token;
  const card = els.ptList.children[i]; if (!card) return;
  const cap = card.querySelector('.pv-cap'); const btn = card.querySelector('.pv-btn');
  if (btn) btn.textContent = '⏳ …';
  const lines = await pvVoice(P, i);
  if (my !== pv.token) return;
  if (btn) btn.textContent = '⏹ Stopp';
  if (!lines.length) { if (btn) btn.textContent = '🔊 Vorstellen'; return; }
  pvEnsure(lines.map(l => l.name));
  card.classList.add('pv-live');
  await speakLines(lines.map(l => ({ role: l.name, name: l.name, text: l.text })), () => my === pv.token, l => {
    const v = latestVersion(figureByName(l.name) || { versions: [] }) || {};
    cap.innerHTML = `<div style="display:flex; gap:10px; align-items:flex-start;"><div style="flex:0 0 44px; height:44px; border-radius:50%; overflow:hidden; border:2px solid var(--gold, #d9ad62); background:#2a1a24;">${v.image ? `<img src="${esc(v.image)}" style="position:static; width:100%; height:100%; object-fit:cover; object-position:50% 18%;">` : ''}</div>
      <div><div style="font-size:12px; letter-spacing:0.1em; text-transform:uppercase; color:var(--gold, #d9ad62);">${esc(l.name.split(' ')[0])}</div><div style="font-family:var(--font-display); font-style:italic; font-size:18px; line-height:1.4; margin-top:2px;">${esc(stripAudioTags(l.text))}</div></div></div>`;
    cap.style.opacity = '1';
  });
  if (my !== pv.token) return;
  card.classList.remove('pv-live');
  if (btn) btn.textContent = '🔊 Nochmal';
  const play = card.querySelector('button[data-i]'); if (play) play.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.05)' }, { transform: 'scale(1)' }], { duration: 700, iterations: 2 });
}
{
  const orig = renderPitches;
  renderPitches = function (P) {
    orig(P);
    if (pv.obs) pv.obs.disconnect();
    [...els.ptList.children].forEach((card, i) => {
      if (!card.classList.contains('pt-card')) return;
      const cap = document.createElement('div'); cap.className = 'pv-cap';
      cap.style.cssText = 'position:absolute; z-index:5; left:16px; right:16px; top:calc(env(safe-area-inset-top, 0px) + 78px); padding:12px 14px; border-radius:16px; background:rgba(10,6,9,0.72); backdrop-filter:blur(6px); -webkit-backdrop-filter:blur(6px); border:1px solid rgba(255,255,255,0.12); color:#fff; opacity:0; transition:opacity .35s; pointer-events:none;';
      card.appendChild(cap);
      const row = card.querySelector('.btn-row');
      if (row) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-secondary pv-btn'; b.textContent = '🔊 Vorstellen';
        b.style.cssText = 'width:auto; flex:0 0 auto; padding:12px 14px;';
        b.onclick = () => { if (card.classList.contains('pv-live') || /Stopp/.test(b.textContent)) { pvStop(); b.textContent = '🔊 Vorstellen'; } else pvSpeak(P, i); };
        row.insertBefore(b, row.children[1] || null);
      }
      // Vorstellung schon vorbereiten
      if (i < 3 || P.cards[i].isNew) pvVoice(P, i).catch(quietErr);
    });
    // Beim Wischen: die sichtbare Karte stellt sich vor
    pv.obs = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (!en.isIntersecting || en.intersectionRatio < 0.7) return;
        const i = [...els.ptList.children].indexOf(en.target);
        if (i === pv.cur) return;
        pv.cur = i;
        if (pv.auto) pvSpeak(P, i); else pvStop();
      });
    }, { root: els.ptList, threshold: [0.7] });
    [...els.ptList.children].forEach(c => { if (c.classList.contains('pt-card')) pv.obs.observe(c); });
  };
}
// Schalter in der Kopfzeile: automatisch vorstellen an/aus
{
  const head = document.getElementById('ptRefresh').parentNode;
  const t = document.createElement('button'); t.type = 'button'; t.className = 'btn-secondary'; t.id = 'ptAuto';
  t.style.cssText = 'width:40px; height:40px; padding:0; flex:0 0 40px; font-size:16px;';
  const paint = () => { t.textContent = pv.auto ? '🔊' : '🔈'; t.title = pv.auto ? 'Karten stellen sich automatisch vor' : 'Nur auf Tipp vorstellen'; t.setAttribute('aria-label', t.title); };
  t.onclick = () => { pv.auto = !pv.auto; safeSet('companion_ptAuto', pv.auto ? 'true' : 'false'); paint(); if (!pv.auto) pvStop(); };
  paint();
  head.insertBefore(t, document.getElementById('ptRefresh'));
  const h1 = head.querySelector('h1'); if (h1) { h1.style.fontSize = '20px'; h1.style.whiteSpace = 'nowrap'; h1.style.overflow = 'hidden'; h1.style.textOverflow = 'ellipsis'; h1.style.minWidth = '0'; }
  const back = document.getElementById('ptBack'); const ob = back.onclick;
  back.onclick = e => { pvCleanup(); return ob && ob.call(back, e); };
  const rf = document.getElementById('ptRefresh'); const orf = rf.onclick;
  rf.onclick = e => { pvStop(); pv.cur = -1; return orf && orf.call(rf, e); };
  const op = playPitch;
  playPitch = function (c) { pvCleanup(); return op(c); };
}
// Sanftes Heranzoomen des Bildes, solange sie spricht
{
  const st = document.createElement('style');
  st.textContent = '.pt-card > img { transition: transform 9s ease-out; } .pt-card.pv-live > img { transform: scale(1.08); }';
  document.head.appendChild(st);
}

// =====================================================================
// ======================= 💘 DURCHSWIPEN: SIE STELLEN SICH VOR =======================
// =====================================================================
// Jede Figur stellt sich mit ihrer Stimme vor, wie ein gesprochenes Dating-Profil; ihr Markenzeichen startet mit ihrer Stimme (5.57).
// Erzeugt wird das je Figur einmal und dann aufbewahrt.
const swv = { on: localStorage.getItem('companion_swVoice') !== 'false', audio: null, token: 0 };
function swvStop() {
  try { stopSigMoment(true); } catch (e) { quietErr(e); }
  swvLog('weitergewischt'); swv.token++; introSeq++;   // auch eine gerade entstehende Vorstellung nicht mehr abspielen
  if (swv.audio) { try { swv.audio.pause(); } catch (e) { quietErr(e); } swv.audio = null; }
  if (previewAudio) { try { previewAudio.pause(); } catch (e) { quietErr(e); } previewAudio = null; }
  try { speechSynthesis.cancel(); } catch (e) { quietErr(e); }
  document.querySelectorAll('#swStage .swv-cap').forEach(c => { c.style.opacity = '0'; });
  document.querySelectorAll('#swStage .sw-card.swv-live').forEach(c => c.classList.remove('swv-live'));
}
// 5.52: Fehlt die Vorstellung oder passt sie nicht mehr zur Figur, holt die App sie jetzt selbst, sobald du kurz bei ihr bleibst
// (vorher: Stille oder nur die kurzen Einwürfe des Markenzeichens). nurZeichen: gleich zur Stelle springen, an der es losgeht.
function swvLog(ende) {
  const L = swv.log; swv.log = null; if (!L) return; const s = ms => (Math.max(0, ms) / 1000).toFixed(1).replace('.', ',') + ' s', jetzt = Date.now();
  if (ende === 'weitergewischt' && jetzt - L.t0 < 1000) return;   // nur vorbeigewischt
  logEvent('msg', { role: 'system', text: `Durchwischen: ${L.name} - Markenzeichen ${!L.ton && /^läuft/.test(L.sig) ? 'startet erst mit der Stimme' : L.sig}; ${L.ton ? `Stimme nach ${s(L.ton - L.t0)} (${L.neu ? 'neu erzeugt' : 'war fertig'})${L.dauer ? ', Aufnahme ' + s(L.dauer * 1000) : ''}, Kommentar ab ${Math.round(L.frac * 100)} %` : 'keine Stimme gehört'}; ${ende} nach ${s(jetzt - L.t0)}` });
}
async function swvPlay(f, card, manual, nurZeichen) {
  swvStop();
  const my = swv.token, seq = introSeq, v = latestVersion(f), weg = () => my !== swv.token; if (!v) return;
  const cap = card.querySelector('.swv-cap'), btn = card.querySelector('.swv-btn'), zeig = t => { if (btn) btn.textContent = t; };
  const show = text => { if (localStorage.getItem('companion_swCap') !== 'true') return;   // Untertitel überdeckte das Bild - nur noch Stimme
    if (cap && text) { cap.innerHTML = `<div style="font-size:11px; letter-spacing:0.12em; text-transform:uppercase; color:var(--gold, #d9ad62);">${esc(v.name.split(' ')[0])}</div><div style="font-family:var(--font-display); font-style:italic; font-size:17px; line-height:1.4; margin-top:2px;">${esc(stripAudioTags(text))}</div>`; cap.style.opacity = '1'; } };
  const done = ende => { if (weg()) return; swvLog(typeof ende === 'string' ? ende : 'Abspielen ging nicht,'); card.classList.remove('swv-live'); zeig('🔊'); setTimeout(() => { if (!weg() && cap) cap.style.opacity = '0'; }, 1800); endSigMoment(); };
  const zeichen = () => { if (!weg() && localStorage.getItem('companion_swipeSigAuto') !== '0') playSigMoment(v, f.id, { quiet: true }).catch(quietErr); };   // ohne Vorstellung wenigstens das Markenzeichen
  if ((localStorage.getItem('companion_ttsSource') || 'browser') === 'elevenlabs' && (!v.elevenVoice || !apiKeyFor('companion_elevenKey'))) { if (manual) showToast(v.elevenVoice ? 'Erst einen ElevenLabs-Schlüssel eintragen' : `${v.name} hat noch keine ElevenLabs-Stimme`); zeichen(); return; }
  swv.log = { name: v.name, t0: Date.now(), sig: !parseSigMotion(v.sigMotion) ? 'fehlt' : localStorage.getItem('companion_swipeSig') === '0' || (!nurZeichen && localStorage.getItem('companion_swipeSigAuto') === '0') ? 'ausgeschaltet' : device1.isConnected() ? 'läuft am Gerät' : 'nicht spürbar (Gerät 1 getrennt)' };
  const alt = loadIntroMap()[f.id], fertig = alt && alt.fp === introFingerprint(v);
  if (!manual && !fertig) { await new Promise(r => setTimeout(r, 900)); if (weg()) return; }   // nur wer hängen bleibt, löst Kosten aus
  zeig('…'); let R = null;
  try { R = await introReady(v, f.id); } catch (e) { logEvent('msg', { role: 'system', text: `Vorstellung von ${v.name} ging nicht: ${e.message}` }); if (weg()) return; if (manual) showToast('Vorstellung ging nicht: ' + e.message, true); done('Vorstellung fehlgeschlagen'); zeichen(); return; }
  if (weg()) return;
  const P = introParts(R.text); if (swv.log) Object.assign(swv.log, { frac: P.frac, neu: !fertig }); card.classList.add('swv-live'); zeig('⏹'); show(P.clean); swvNext(f);
  if (R.blob) {
    const a = new Audio(URL.createObjectURL(R.blob)); swv.audio = a;
    try { routeAudio(a, 'voice', v.name, P.clean); } catch (e) { quietErr(e); }
    if (nurZeichen) a.addEventListener('loadedmetadata', () => { if (isFinite(a.duration)) a.currentTime = a.duration * P.frac; }, { once: true });
    introMotion(v, f.id, seq, R.text, a, nurZeichen);
    a.addEventListener('pause', () => { if (!a.ended && !weg()) endSigMoment(true); });
    a.addEventListener('playing', () => { if (swv.log && !weg() && !swv.log.ton) Object.assign(swv.log, { ton: Date.now(), dauer: isFinite(a.duration) ? a.duration : 0 }); });
    a.onended = () => { URL.revokeObjectURL(a.src); done('zu Ende gehört'); }; a.onerror = done; a.play().catch(done);
  } else { if (swv.log) swv.log.ton = Date.now(); introMotion(v, f.id, seq, R.text, null, nurZeichen, nurZeichen); await speakWithBrowser(nurZeichen ? P.tail : P.clean, v); done('zu Ende gehört'); }
}
// Während sie spricht, wird die Nächste schon vorbereitet - dann gibt es beim Weiterwischen keine Wartezeit
function swvNext(f) {
  if (!swv.on || sw.list[sw.i] !== f) return; const n = sw.list[sw.i + 1], v = n && !n.pair && latestVersion(n); if (!v) return;
  if ((localStorage.getItem('companion_ttsSource') || 'browser') === 'elevenlabs' && (!v.elevenVoice || !apiKeyFor('companion_elevenKey'))) return;
  introReady(v, n.id).catch(quietErr);
}
{
  const orig = renderSwipe; let lauf = 0;
  renderSwipe = async function () {
    const mein = ++lauf; swvStop();
    await orig.apply(this, arguments);
    if (mein !== lauf) return;   // schon weitergewischt: nur der letzte Wechsel startet Stimme und Bewegung (sonst doppelt)
    const card = els.swStage.querySelector('.sw-card'); if (!card) return;
    const f = sw.list[sw.i]; if (!f || f.pair) return;
    const has = !!loadIntroMap()[f.id];
    const cap = document.createElement('div'); cap.className = 'swv-cap';
    cap.style.cssText = 'position:absolute; z-index:3; left:12px; right:12px; top:14px; padding:10px 12px; border-radius:14px; background:rgba(10,6,9,0.7); backdrop-filter:blur(6px); -webkit-backdrop-filter:blur(6px); color:#fff; opacity:0; transition:opacity .35s; pointer-events:none;';
    card.appendChild(cap);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'swv-btn';
    b.textContent = has ? '🔊' : '🎙';
    b.title = has ? 'Vorstellung abspielen' : 'Vorstellung erzeugen (einmalig)';
    b.setAttribute('aria-label', b.title);
    b.style.cssText = 'position:absolute; z-index:4; right:14px; top:70px; width:44px; height:44px; border-radius:50%; border:1px solid rgba(255,255,255,0.35); background:rgba(0,0,0,0.45); color:#fff; font-size:18px;';
    b.addEventListener('pointerdown', e => e.stopPropagation());
    b.addEventListener('pointerup', e => e.stopPropagation());
    b.onclick = e => { e.stopPropagation(); if (card.classList.contains('swv-live')) { swvStop(); b.textContent = '🔊'; } else swvPlay(f, card, true); };
    card.appendChild(b);
    if (swv.on) setTimeout(() => { if (mein === lauf && sw.list[sw.i] === f && els.swipeView.style.display !== 'none') swvPlay(f, card, false); }, 120);
  };
  const oAct = swipeAct;
  swipeAct = function (kind) { swvStop(); return oAct(kind); };
  const back = document.getElementById('swBack'); const ob = back.onclick;
  back.onclick = e => { swvStop(); return ob && ob.call(back, e); };
  // Schalter oben: automatisch vorstellen an/aus
  const head = document.getElementById('swCount').parentNode;
  const t = document.createElement('button'); t.type = 'button'; t.id = 'swVoiceToggle'; t.className = 'btn-secondary';
  t.style.cssText = 'width:40px; height:40px; padding:0; flex:0 0 40px; font-size:16px;';
  const paint = () => { t.textContent = swv.on ? '🔊' : '🔈'; t.title = swv.on ? 'Figuren stellen sich automatisch vor' : 'Vorstellung nur auf Tipp'; t.setAttribute('aria-label', t.title); };
  t.onclick = () => { swv.on = !swv.on; safeSet('companion_swVoice', swv.on ? 'true' : 'false'); paint(); if (!swv.on) swvStop(); else { const c = els.swStage.querySelector('.sw-card'); const f = sw.list[sw.i]; if (c && f) swvPlay(f, c, false); } };
  paint();
  head.insertBefore(t, document.getElementById('swCount'));
  const st = document.createElement('style');
  st.textContent = '.sw-card > img { transition: transform 8s ease-out; } .sw-card.swv-live > img { transform: scale(1.07); }';
  document.head.appendChild(st);
}

// =====================================================================
// ======================= 🌡 NUTZUNGSINDEX (SUCHT-ANZEIGER) =======================
// =====================================================================
// Ein Index von 0 bis 100, der zeigt, ob die Nutzung in eine ungesunde
// Richtung kippt. Angelehnt an die fachlichen Kriterien der WHO für
// „zwanghaftes Sexualverhalten" (ICD-11, 6C72: Kontrollverlust, wird zum
// Lebensmittelpunkt, erfolglose Versuche zu reduzieren, weitermachen trotz
// Folgen oder wenig Befriedigung, Leidensdruck) und an das Sechs-Komponenten-
// Modell der Verhaltenssucht (Griffiths), auf dem die Skalen zu problematischem
// Pornokonsum aufbauen (Salienz, Stimmungsregulation, Konflikt, Toleranz,
// Entzug, Rückfall). Zwei Quellen: was die App selbst misst (Verhalten) und
// ein kurzer Selbsttest. Keine Diagnose - ein Spiegel.
const RISK = { log: null };
function riskLog() {
  if (!RISK.log) { try { RISK.log = JSON.parse(localStorage.getItem('companion_riskLog') || '{}'); } catch (e) { RISK.log = {}; } }
  const L = RISK.log; ['hours', 'long', 'blocked', 'came'].forEach(k => { L[k] = L[k] || {}; }); L.loosen = L.loosen || [];
  return L;
}
function riskSave() {
  const L = riskLog(); const keep = dayKey(new Date(Date.now() - 45 * 86400000));
  ['hours', 'long', 'blocked', 'came'].forEach(k => Object.keys(L[k]).forEach(d => { if (d < keep) delete L[k][d]; }));
  L.loosen = L.loosen.filter(t => t > Date.now() - 45 * 86400000);
  safeSet('companion_riskLog', JSON.stringify(L));
}
// ---------- Mitschreiben ----------
{
  const orig = wellTick;
  wellTick = function () {
    const r = orig.apply(this, arguments);
    try {
      const visible = document.visibilityState === 'visible' && !document.documentElement.classList.contains('locked');
      const lim = document.getElementById('limitScreen');
      if (visible && !(lim && lim.style.display === 'flex')) {
        const L = riskLog(), k = dayKey(), h = new Date().getHours();
        L.hours[k] = L.hours[k] || {}; L.hours[k][h] = (L.hours[k][h] || 0) + 15;
        const run = Math.round((Date.now() - well.sessionStart) / 60000);
        if (run > (L.long[k] || 0)) L.long[k] = run;
        riskSave();
      }
    } catch (e) { quietErr(e); }
    return r;
  };
  // Öffnen trotz Sperre = Versuch, die eigene Grenze zu umgehen
  const oShow = showLimitScreen;
  showLimitScreen = function (r) {
    try { if (document.visibilityState === 'visible' && !/Pause/.test(r.title || '')) { const L = riskLog(), k = dayKey(); const last = L._lastBlock || 0; if (Date.now() - last > 30 * 60000) { L.blocked[k] = (L.blocked[k] || 0) + 1; L._lastBlock = Date.now(); riskSave(); } } } catch (e) { quietErr(e); }
    return oShow.apply(this, arguments);
  };
  // Grenzen lockern
  const oSet = setWell;
  setWell = function (key, value) {
    try {
      const cur = wellCfg(); const v = (key === 'limit' || key === 'break') ? +value : String(value);
      const wFree = key === 'work' && !(cur.work !== '' && inWork(cur.work, new Date()));
      if (key !== 'break' && !wFree && String(v) !== String(cur[key]) && !stricter(key, cur[key], v)) { riskLog().loosen.push(Date.now()); riskSave(); }
    } catch (e) { quietErr(e); }
    return oSet.apply(this, arguments);
  };
  const oCame = onCame;
  onCame = function () { try { const L = riskLog(), k = dayKey(); L.came[k] = (L.came[k] || 0) + 1; riskSave(); } catch (e) { quietErr(e); } return oCame.apply(this, arguments); };
}
// ---------- Selbsttest ----------
// Eigene Formulierungen entlang der Kriterien (letzte 4 Wochen), 0 = nie … 4 = sehr oft
const RISK_ITEMS = [
  ['salience', 'Ich denke an die App oder an Sex mit ihr, auch wenn ich eigentlich mit anderem beschäftigt bin.'],
  ['mood', 'Ich öffne sie, um Stress, Langeweile, Einsamkeit oder schlechte Laune wegzumachen.'],
  ['tolerance', 'Ich brauche länger oder Heftigeres als früher, damit es mich noch genauso packt.'],
  ['control', 'Ich bleibe länger oder öfter dran, als ich mir vorgenommen hatte.'],
  ['relapse', 'Ich habe mir vorgenommen, weniger zu machen - und es hat nicht geklappt.'],
  ['conflict', 'Schlaf, Arbeit, Freunde, Partnerschaft oder Hobbys kommen deswegen zu kurz.'],
  ['withdrawal', 'Wenn ich nicht kann (Sperre, keine Zeit), werde ich unruhig, gereizt oder schlecht gelaunt.'],
  ['distress', 'Hinterher fühle ich mich leer, unzufrieden oder schäme mich - und mache trotzdem weiter.'],
];
const RISK_SCALE = ['nie', 'selten', 'manchmal', 'oft', 'sehr oft'];
function riskTest() { try { return JSON.parse(localStorage.getItem('companion_riskTest') || 'null'); } catch (e) { return null; } }
function riskTestOpen() {
  const wrap = sheetWrap('riskSheet', '🌡 Selbsttest');
  const body = wrap.querySelector('.sheet-body');
  const prev = riskTest(); const ans = prev && prev.a ? prev.a.slice() : RISK_ITEMS.map(() => -1);
  const draw = () => {
    body.innerHTML = `<p class="hint" style="margin-top:0;">Denk an die <b>letzten vier Wochen</b>. Ehrlich ist hier das Einzige, was zählt - das sieht niemand außer dir (und Mila, wenn du mit ihr darüber sprichst).</p>
      ${RISK_ITEMS.map(([k, q], i) => `<div style="margin:14px 0 0;"><div style="font-size:14.5px; line-height:1.45; margin-bottom:6px;">${i + 1}. ${esc(q)}</div>
        <div style="display:grid; grid-template-columns:repeat(5, minmax(0,1fr)); gap:4px;">${RISK_SCALE.map((s, j) => `<button type="button" data-q="${i}" data-v="${j}" style="height:36px; padding:0 2px; border-radius:10px; font-size:12px; border:1px solid var(--line); background:${ans[i] === j ? 'var(--accent)' : 'transparent'}; color:${ans[i] === j ? '#fff' : 'var(--text)'};">${s}</button>`).join('')}</div></div>`).join('')}
      <button type="button" id="riskSave" style="margin-top:18px;" ${ans.includes(-1) ? 'disabled' : ''}>Auswerten</button>
      <p class="hint">Angelehnt an die WHO-Kriterien für zwanghaftes Sexualverhalten (ICD-11) und das Sechs-Komponenten-Modell der Verhaltenssucht. Kein Diagnoseinstrument - eine Diagnose kann nur eine Fachperson stellen.</p>`;
    body.querySelectorAll('button[data-q]').forEach(b => { b.onclick = () => { ans[+b.dataset.q] = +b.dataset.v; const y = wrap.querySelector('.sheet-panel').scrollTop; draw(); wrap.querySelector('.sheet-panel').scrollTop = y; }; });
    const s = body.querySelector('#riskSave');
    s.onclick = () => {
      safeSet('companion_riskTest', JSON.stringify({ t: Date.now(), a: ans }));
      const hist = (() => { try { return JSON.parse(localStorage.getItem('companion_riskHist') || '[]'); } catch (e) { return []; } })();
      hist.push({ t: Date.now(), i: riskIndex().index }); safeSet('companion_riskHist', JSON.stringify(hist.slice(-24)));
      closeSheet('riskSheet');
      try { if (typeof renderMeSummary === 'function' && document.getElementById('mePanel') && document.getElementById('mePanel').offsetParent) showMe(); } catch (e) { quietErr(e); }
      riskMaybeTalk(true);
    };
  };
  draw(); openSheet('riskSheet');
}
OV_DEFS.push(['riskSheet', () => { const v = document.getElementById('riskSheet'); return !!v && v.style.display !== 'none'; }, () => closeSheet('riskSheet')]);
// ---------- Berechnung ----------
function riskIndex() {
  const cl = x => Math.max(0, Math.min(1, x));
  const U = usage(), L = riskLog(), c = wellCfg();
  const days = n => { const o = []; for (let i = n - 1; i >= 0; i--) o.push(dayKey(new Date(Date.now() - i * 86400000))); return o; };
  const d14 = days(14), d7 = d14.slice(-7), p7 = d14.slice(0, 7);
  const min = k => (U[k] || 0) / 60;
  const tracked = Object.keys(U).length;
  const used14 = d14.filter(k => min(k) >= 3).length;
  const week = d7.reduce((a, k) => a + min(k), 0), prev = p7.reduce((a, k) => a + min(k), 0);
  const used7 = d7.filter(k => min(k) >= 3).length;
  const avgUsed = used7 ? week / used7 : 0;
  const overLimit = c.limit ? d14.filter(k => min(k) >= c.limit).length : 0;
  const loosen30 = L.loosen.filter(t => t > Date.now() - 30 * 86400000).length;
  const blocked14 = d14.reduce((a, k) => a + (L.blocked[k] || 0), 0);
  const night14 = d14.reduce((a, k) => { const H = L.hours[k] || {}; return a + [0, 1, 2, 3, 4].reduce((s, h) => s + (H[h] || 0), 0) / 60; }, 0);
  const long14 = d14.filter(k => (L.long[k] || 0) >= 90).length;
  const came7 = d7.reduce((a, k) => a + (L.came[k] || 0), 0);
  const parts = [
    { k: 'freq', label: 'Häufigkeit', hint: `${used14} von 14 Tagen`, w: 0.18, v: cl((used14 - 4) / 8) },
    { k: 'dur', label: 'Dauer', hint: `Ø ${Math.round(avgUsed)} min an Nutzungstagen`, w: 0.18, v: cl((avgUsed - 25) / 95) },
    { k: 'tol', label: 'Steigerung', hint: prev >= 30 ? `${prev ? Math.round((week / prev - 1) * 100) : 0} % zur Vorwoche` : 'noch kein Vergleich', w: 0.12, v: prev >= 30 ? cl((week / prev - 1.1) / 0.9) : 0 },
    { k: 'ctrl', label: 'Kontrolle', hint: `${overLimit} × über Limit, ${loosen30} × gelockert, ${blocked14} × trotz Sperre geöffnet`, w: 0.24, v: cl(overLimit * 0.2 + loosen30 * 0.15 + blocked14 * 0.12) },
    { k: 'night', label: 'Nachts', hint: `${Math.round(night14)} min zwischen 0 und 5 Uhr`, w: 0.12, v: cl(night14 / 240) },
    { k: 'long', label: 'Am Stück', hint: `${long14} × länger als 1,5 Stunden`, w: 0.16, v: cl(long14 / 5) },
  ];
  const beh = Math.round(100 * parts.reduce((a, p) => a + p.w * p.v, 0));
  const T = riskTest(); const fresh = T && T.a && Date.now() - T.t < 45 * 86400000;
  const self = fresh ? Math.round(100 * T.a.reduce((a, x) => a + Math.max(0, x), 0) / (4 * RISK_ITEMS.length)) : null;
  // Leidensdruck oder Kontrollverlust im Selbsttest hoch -> wiegt schwerer (Kernkriterien der ICD-11)
  const core = fresh ? Math.max(T.a[3], T.a[4], T.a[5], T.a[7]) : 0;
  let index = self == null ? beh : Math.round(0.5 * beh + 0.5 * self);
  if (fresh && core >= 4) index = Math.max(index, 70);
  return { index, beh, self, testAge: fresh ? Math.floor((Date.now() - T.t) / 86400000) : null, parts, tracked, week: Math.round(week), came7, enough: tracked >= 5 };
}
function riskLevel(i) {
  if (i >= 80) return { c: '#9b0f1f', name: 'sehr hoch', text: 'Deine Nutzung trägt deutliche Merkmale eines Kontrollverlusts. Das ist ein guter Moment, ehrlich hinzuschauen - und dir Unterstützung zu holen.' };
  if (i >= 65) return { c: '#d8342c', name: 'hoch', text: 'Mehrere Warnzeichen auf einmal. Feste Grenzen (Tageslimit, Tabuzeit, freie Tage) helfen - und ein Gespräch mit jemandem, dem du vertraust.' };
  if (i >= 45) return { c: '#ee8a2a', name: 'erhöht', text: 'Es kippt ein wenig. Achte darauf, dass anderes im Leben nicht zu kurz kommt.' };
  if (i >= 25) return { c: '#d6c13a', name: 'im Blick behalten', text: 'Meist im grünen Bereich, mit einzelnen Ausreißern.' };
  return { c: '#3fae6a', name: 'unauffällig', text: 'Alles im gesunden Rahmen.' };
}
function riskSection() {
  const R = riskIndex(), Lv = riskLevel(R.index);
  const T = riskTest();
  const testLine = R.self == null ? (T ? 'Selbsttest ist älter als 6 Wochen - bitte neu machen.' : 'Noch kein Selbsttest - nur das Verhalten zählt.') : `Selbsttest vor ${R.testAge === 0 ? 'heute' : R.testAge + ' Tag' + (R.testAge === 1 ? '' : 'en')}: ${R.self} · Verhalten: ${R.beh}`;
  return `<div id="riskCard" style="margin-top:22px; padding:14px; border:1px solid var(--line); border-radius:16px; ${R.index >= 80 ? 'box-shadow:0 0 0 2px ' + Lv.c + ' inset;' : ''}">
    <div style="display:flex; align-items:baseline; justify-content:space-between; gap:8px;"><h3 style="margin:0; font-size:16px;">🌡 Nutzungsindex</h3><span style="font-size:26px; font-weight:700; color:${Lv.c};">${R.index}</span></div>
    <div style="position:relative; height:12px; border-radius:6px; margin:10px 0 4px; background:linear-gradient(90deg, #3fae6a 0%, #d6c13a 30%, #ee8a2a 52%, #d8342c 72%, #9b0f1f 100%);">
      <div style="position:absolute; top:-4px; left:calc(${R.index}% - 3px); width:6px; height:20px; border-radius:3px; background:#fff; box-shadow:0 0 0 2px ${Lv.c};"></div></div>
    <div style="font-size:13.5px; font-weight:600; color:${Lv.c}; margin-top:6px;">${Lv.name}</div>
    <p class="hint" style="margin:4px 0 8px;">${Lv.text}${R.enough ? '' : ' (Noch wenige Tage gemessen - der Wert wird mit der Zeit genauer.)'}</p>
    ${R.parts.map(p => `<div style="display:flex; align-items:center; gap:8px; margin:5px 0; font-size:12.5px;"><span style="flex:0 0 78px;">${p.label}</span><div style="flex:1; height:6px; border-radius:3px; background:var(--line);"><div style="width:${Math.round(p.v * 100)}%; height:100%; border-radius:3px; background:${riskLevel(p.v * 100).c};"></div></div><span style="flex:0 0 46%; color:var(--text-dim); font-size:11.5px;">${esc(p.hint)}</span></div>`).join('')}
    <p class="hint" style="margin-top:8px;">${testLine}</p>
    <div class="btn-row" style="margin-top:8px;"><button type="button" class="btn-secondary" id="riskTestBtn">📋 Selbsttest (2 Min)</button><button type="button" class="btn-secondary" id="riskTalkBtn">💬 Mit Mila reden</button></div>
    <p class="hint" style="margin-top:8px;">Angelehnt an die WHO-Kriterien für zwanghaftes Sexualverhalten (ICD-11) und das Sechs-Komponenten-Modell der Verhaltenssucht. Keine Diagnose. Hilfe gibt es bei jeder Suchtberatungsstelle (z. B. Caritas, Diakonie), bei Hausarzt oder Psychotherapeut (Terminservice 116 117) und in Selbsthilfegruppen.</p></div>`;
}
{
  const orig = usageSection;
  usageSection = function () { return orig.apply(this, arguments) + riskSection(); };
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('#riskTestBtn, #riskTalkBtn'); if (!t) return;
    if (t.id === 'riskTestBtn') riskTestOpen(); else riskTalk(false);
  });
}
// ---------- Mila spricht es an ----------
function riskSummary() {
  const R = riskIndex(), Lv = riskLevel(R.index);
  return `Nutzungsindex ${R.index}/100 (${Lv.name}). Verhalten ${R.beh}${R.self != null ? ', Selbsttest ' + R.self : ', kein aktueller Selbsttest'}. ${R.parts.map(p => p.label + ': ' + p.hint).join('; ')}. Letzte 7 Tage ${R.week} Minuten, ${R.came7} × gekommen.`;
}
{
  const orig = helpSystem;
  helpSystem = function () {
    return orig.apply(this, arguments) + `

NUTZUNGSINDEX (Sucht-Anzeiger unter „Ich")
${riskSummary()}
Er ist angelehnt an die ICD-11-Kriterien für zwanghaftes Sexualverhalten und das Sechs-Komponenten-Modell; Selbsttest [[open:risk]]. Wenn Til darüber spricht oder du es ansprichst: ehrlich, warm, auf Augenhöhe, ohne Moralpredigt und ohne Scham zu machen. Keine Diagnose stellen. Konkrete Zahlen aus dem Index nennen, nachfragen, wie es ihm damit geht, und konkrete Schritte vorschlagen: Tageslimit, Tabuzeit tagsüber, Nachtruhe, freie Tage (unter Ich → Gesunder Umgang [[open:me]]), Dinge außerhalb der App. Bei hohem Wert auch offen ansprechen, dass Hilfe von außen sinnvoll ist: Suchtberatungsstelle (Caritas, Diakonie, kostenlos und vertraulich), Hausarzt oder Psychotherapeut (Terminservice 116 117), Selbsthilfegruppen. Wirkt Til verzweifelt oder spricht von Selbstverletzung: Telefonseelsorge 0800 111 0 111 (kostenlos, rund um die Uhr).`;
  };
  HELP_ACTIONS.risk = ['📋 Selbsttest', () => { helpClose(); riskTestOpen(); }];
}
async function riskTalk(auto) {
  helpOpen();
  if (HELP.busy) return;
  const R = riskIndex(), Lv = riskLevel(R.index);
  HELP.busy = true; helpRender();
  let text = '';
  try {
    const provider = localStorage.getItem('companion_llmProvider') || 'venice';
    const ask = auto
      ? `[Hinweis der App, nicht von Til: Der Nutzungsindex steht auf ${R.index} (${Lv.name}). Sprich Til jetzt von dir aus darauf an - in 4 bis 7 Sätzen: sag ehrlich, was dir auffällt (mit 2-3 konkreten Werten), frag, wie es ihm gerade geht und ob er das selbst so sieht, und biete an, gemeinsam eine Grenze einzurichten. Erwähne kurz, dass Hilfe von außen kein Scheitern ist (Suchtberatung, Hausarzt/Psychotherapeut). Am Ende passende Knöpfe.]`
      : `[Til möchte über seinen Nutzungsindex reden. Erkläre ihm kurz, was die Werte bedeuten und was dir auffällt, und frag nach, wie es ihm damit geht.]`;
    const convo = HELP.msgs.slice(-6).map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.display || m.content }));
    while (convo.length && convo[0].role !== 'user') convo.shift();
    convo.push({ role: 'user', content: ask });
    text = String(await callProvider(provider, helpSystem(), convo, 0.6, taskBudget('draft', 700), { task: 'draft' }) || '').trim();
  } catch (e) { quietErr(e); }
  if (!text) text = auto
    ? `Hey, ich muss dich mal was fragen - ganz ohne Vorwurf. Dein Nutzungsindex steht gerade bei **${R.index}**: ${R.parts.filter(p => p.v >= 0.5).map(p => p.label + ' (' + p.hint + ')').join(', ') || 'mehrere Werte sind hoch'}. Wie geht es dir damit? Fühlt sich das noch nach deiner Entscheidung an? Wenn du magst, richten wir zusammen eine feste Grenze ein - und falls es dir schon länger schwerfällt aufzuhören: Eine Suchtberatung oder dein Hausarzt sind gute, vertrauliche Anlaufstellen. Das ist kein Scheitern. [[open:me]] [[open:risk]]`
    : `Dein Nutzungsindex steht bei **${R.index}** (${Lv.name}). ${Lv.text} Wie geht es dir damit? [[open:risk]] [[open:me]]`;
  HELP.msgs.push({ role: 'assistant', content: text });
  HELP.busy = false; helpSave(); helpRender();
  if (auto) safeSet('companion_riskTalkAt', String(Date.now()));
}
function riskMaybeTalk(now) {
  try {
    const busy = (typeof inSession === 'function' && inSession()) || (typeof g3 !== 'undefined' && g3.active) || (typeof ar !== 'undefined' && ar.active) || document.documentElement.classList.contains('locked');
    const lim = document.getElementById('limitScreen'); if (lim && lim.style.display === 'flex') return false;
    const R = riskIndex(); if (R.index < 80 || !R.enough) return false;
    const last = +(localStorage.getItem('companion_riskTalkAt') || 0);
    if (!now && Date.now() - last < 3 * 86400000) return false;
    if (busy) return false;
    riskTalk(true); return true;
  } catch (e) { return false; }
}
// Beim Start (nach Sperre/Sicherung) und nach jeder Sitzung prüfen
setTimeout(function riskCheck() { if (!riskMaybeTalk(false)) { const R = (() => { try { return riskIndex(); } catch (e) { return { index: 0 }; } })(); if (R.index >= 80) setTimeout(riskCheck, 10 * 60000); } }, 75000);
{
  const oLeave = leaveSession;
  leaveSession = function () { const r = oLeave.apply(this, arguments); setTimeout(() => riskMaybeTalk(false), 4000); return r; };
}

// ---------- 4.84: Geänderte Einstellungen ins Protokoll ----------
// Wird während eines Abends etwas umgestellt, steht es im Protokoll - sonst lässt sich später nicht
// erklären, warum sich etwas plötzlich anders anfühlte. Nur kurze Schalterwerte, keine Inhalte,
// keine Schlüssel und (5.41) kein Sicherungs-Kennwort; in privaten Runden gar nichts.
{
  const SET_LOG_SKIP = /(key|token|pass|secret|_ip|pin|sync|latency|spend|precog|quietErr|hsState|lastLive|liveView|pitch|recent|figure|archive|gallery|memory|diary|profile|Evenings|history|session|snapshot|stats|learn|Desc|scene|note|cast|log|cache|seen|tip|draft|story|chat|text|name|prompt|style|lastSeen|_last|At$|Pos$|Count|count)/i;
  const setLogLast = {};
  const orig = safeSet;
  safeSet = function (k, v) {
    let before = null; try { before = localStorage.getItem(k); } catch (e) { quietErr(e); }
    const r = orig.apply(this, arguments);
    try {
      const key = String(k || ''), val = String(v);
      if (before !== val && key.startsWith('companion_') && !SET_LOG_SKIP.test(key.slice(10)) && val.length <= 24
          && typeof inSession === 'function' && inSession() && !(typeof cpPrivate === 'function' && cpPrivate())) {
        const now = Date.now(), short = key.slice(10);
        if (!setLogLast[short] || now - setLogLast[short] > 4000) whyLog(`Einstellung geändert: ${short} = ${val}${before != null && before.length <= 24 ? ' (vorher ' + before + ')' : ''}`);
        setLogLast[short] = now;
      }
    } catch (e) { quietErr(e); }
    return r;
  };
}

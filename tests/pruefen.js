#!/usr/bin/env node
// Automatische Prüfungen für die App.
//
// Startet einen kleinen Webserver, öffnet die App in einem unsichtbaren Browser
// (Handy-Größe) und spielt typische Abläufe durch. Fremde Dienste werden nie
// erreicht: Venice wird durch eine Attrappe ersetzt, alles andere blockiert.
//
// Aufruf:   node tests/pruefen.js            (alle Prüfungen)
//           node tests/pruefen.js live       (nur Prüfungen mit "live" im Namen)
// Ergebnis: ✓ bzw. ✗ je Prüfung, bei ✗ mit Begründung.
// Rückgabewert 0 = alles in Ordnung, 1 = mindestens eine Prüfung fehlgeschlagen.

const http = require('http');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

let playwright;
try { playwright = require('playwright'); } catch (e) {
  console.error('Playwright fehlt. Einmalig: npm install --no-save playwright && npx playwright install chromium');
  process.exit(2);
}

const ROOT = path.resolve(__dirname, '..');
const filter = (process.argv[2] || '').toLowerCase();

// ---------- kleiner Webserver ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2', '.bin': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8' };
function startServer() {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(ROOT, p);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r(server)));
}

// ---------- Venice-Attrappe ----------
// Antwortet wie Venice, aber mit festen Sätzen. Wer antwortet, legt die
// jeweilige Prüfung fest (fake.name), passend zur aktuellen Besetzung.
const fakeLog = [];
const fake = { name: 'Vera', reply: null };
function fakeVenice(route) {
  let body = {};
  try { body = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
  fakeLog.push(body);
  const lastUser = String(([...(body.messages || [])].reverse().find(m => m.role === 'user') || {}).content || '').replace(/^[^:]{1,30}:\s*/, '');
  const sys = String(((body.messages || [])[0] || {}).content || '');
  const content = fake.reply ? fake.reply(body)
    : /^Du bist Lektorin/.test(sys) ? JSON.stringify({ beste: fake.judge || 'B', grund: 'Prüfung' })
    : `${fake.name}: Schön, dass du da bist. Du sagst „${lastUser.slice(0, 40)}“ - erzähl mir mehr. (t=${body.temperature})`;
  route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ model: body.model || 'test', choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content } }], usage: { prompt_tokens: 1000, completion_tokens: 200 } }) });
}

// Ein kleiner Ersatz für die GitHub-Schnittstelle (nur, was der Geräte-Abgleich braucht) - alles im Speicher.
function fakeGitHub(store, opts = {}) {
  return route => {
    const req = route.request(), url = new URL(req.url());
    const m = url.pathname.match(/^\/repos\/([^/]+\/[^/]+)(?:\/contents\/(.+))?$/);
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (!m) return json(404, { message: 'Not Found' });
    if (!m[2]) return json(200, { full_name: m[1], private: opts.public ? false : true });
    const path = decodeURIComponent(m[2]);
    store.calls = (store.calls || 0) + 1;
    if (req.method() === 'GET') { const f = store.files[path]; return f ? json(200, { sha: f.sha, encoding: 'base64', content: f.content, size: 1 }) : json(404, { message: 'Not Found' }); }
    if (req.method() === 'PUT') {
      const b = JSON.parse(req.postData() || '{}'), f = store.files[path];
      if (f && b.sha !== f.sha) return json(409, { message: 'sha mismatch' });
      const sha = 's' + (++store.seq);
      store.files[path] = { sha, content: b.content }; store.puts = (store.puts || 0) + 1;
      return json(200, { content: { sha } });
    }
    if (req.method() === 'DELETE') { delete store.files[path]; store.dels = (store.dels || 0) + 1; return json(200, {}); }
    return json(405, {});
  };
}

// ---------- Hilfen ----------
function expect(cond, msg) { if (!cond) throw new Error(msg); }
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function newPage(browser, base, opts = {}) {
  const ctx = await browser.newContext({ ...playwright.devices['Pixel 7'], serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  const foreign = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route(/^https?:\/\//, route => {
    const url = route.request().url();
    if (url.startsWith(base)) return route.continue();
    foreign.push(url);
    if (opts.venice && url.startsWith('https://api.venice.ai/api/v1/chat/completions')) return fakeVenice(route);
    if (opts.github && url.startsWith('https://api.github.com/')) return opts.github(route);
    return route.abort();
  });
  await page.addInitScript((o) => {
    localStorage.setItem('companion_readyCheck', 'false');
    localStorage.setItem('companion_incomingCalls', '0');
    localStorage.setItem('companion_pinHint', '1');   // einmalige PIN-Frage beim ersten Start: traf sonst zufällig auf das Schließen der Seite
    // Nur ein Platzhalter für die Attrappe - kein echter Schlüssel.
    if (o.venice) localStorage.setItem('companion_apiKey_venice', 'test-attrappe');
    // Das Test-Chromium stürzt ab, sobald die Spracherkennung startet (auch in alten Versionen) - für Tests aus
    if (o.noSpeech) { try { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; } catch (e) {} }
    for (const [k, v] of Object.entries(o.store || {})) localStorage.setItem(k, v);
  }, { venice: !!opts.venice, noSpeech: !!opts.noSpeech, store: opts.store || {} });
  await page.goto(base + 'index.html');
  await page.waitForFunction(() => typeof APP_VERSION === 'string' && typeof showOnly === 'function', null, { timeout: 15000 });
  await sleep(opts.settle ?? 1500);
  // Mit QE_BERICHT=datei: beim Schließen die leisen Fehler der Seite dort anhängen (zur Fehlersuche)
  if (process.env.QE_BERICHT) {
    const close = ctx.close.bind(ctx);
    ctx.close = async () => { try { const l = await page.evaluate(() => typeof quietErrList === 'function' ? quietErrList() : []); fs.appendFileSync(process.env.QE_BERICHT, JSON.stringify(l) + '\n'); } catch (e) {} return close(); };
  }
  return { ctx, page, errors, foreign };
}

// ---------- die Prüfungen ----------
const html = () => fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
// Ausgelagerte Programmteile (js/*.js) in Ladereihenfolge
const jsFiles = () => { const d = path.join(ROOT, 'js'); return fs.existsSync(d) ? fs.readdirSync(d).filter(f => f.endsWith('.js')).sort().map(f => path.join(d, f)) : []; };
// Der ganze Programmtext: index.html und alle js/-Dateien
const allSource = () => [html(), ...jsFiles().map(f => fs.readFileSync(f, 'utf8'))].join('\n');
const T = [];
const test = (name, fn) => T.push({ name, fn });

test('Syntax: alle Skriptteile lassen sich einlesen', async () => {
  const s = html();
  const blocks = [...s.matchAll(/<script(?![^>]*(?:importmap|src=))[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  expect(blocks.length + jsFiles().length >= 2, 'Skriptteile nicht gefunden');
  const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'pruef-'));
  blocks.forEach((b, i) => {
    const f = path.join(tmp, `teil${i}.js`);
    fs.writeFileSync(f, b);
    try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); }
    catch (e) { throw new Error(`Skriptteil ${i}: ` + String(e.stderr).split('\n').slice(0, 5).join(' ')); }
  });
  for (const f of jsFiles()) {
    try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); }
    catch (e) { throw new Error(`${path.basename(f)}: ` + String(e.stderr).split('\n').slice(0, 5).join(' ')); }
  }
});

test('Sicherheit: keine Schlüssel, keine E-Mail, Schutzregeln vorhanden', async () => {
  const s = html();
  const files = [s, ...jsFiles().map(f => fs.readFileSync(f, 'utf8'))].join('\n');
  expect(/const PRESET_KEYS = \{\s*venice:\s*'',\s*elevenlabs:\s*'',\s*\}/.test(files), 'PRESET_KEYS ist nicht leer');
  expect(!/\b(sk|xi)[-_][A-Za-z0-9]{20,}/.test(files), 'sieht aus wie ein API-Schlüssel');
  expect(!/gh[pousr]_[A-Za-z0-9]{30,}/.test(files), 'sieht aus wie ein GitHub-Token');
  expect(!/[A-Za-z0-9._%+-]+@(web|gmx|gmail|outlook|hotmail|t-online|yahoo)\.[a-z]{2,}/i.test(files), 'enthält eine E-Mail-Adresse');
  expect(/<meta name="referrer" content="no-referrer">/.test(s), 'Referrer-Schutz fehlt');
  expect(/object-src 'none'/.test(s) && /base-uri 'none'/.test(s) && /form-action 'none'/.test(s), 'Schutzregeln (CSP) fehlen');
  expect(!/fonts\.googleapis|fonts\.gstatic/.test(s), 'Schriften kommen wieder von Google');
});

test('Version: APP_VERSION passt zum obersten Änderungseintrag', async () => {
  const s = allSource();
  const v = (s.match(/const APP_VERSION = '([\d.]+)'/) || [])[1];
  const top = (s.match(/\{ v: '([\d.]+)', date: '/) || [])[1];
  expect(v && v === top, `APP_VERSION ${v} ≠ oberster Eintrag ${top}`);
});

test('Aufteilung: alle Programmteile eingebunden, in Reihenfolge, Start-Datei zuletzt', async () => {
  const s = html();
  const tags = [...s.matchAll(/<script src="(js\/[^"]+)"><\/script>/g)].map(m => m[1]);
  const files = jsFiles().map(f => 'js/' + path.basename(f));
  expect(JSON.stringify(tags) === JSON.stringify(files), 'index.html bindet nicht genau die js/-Dateien in Reihenfolge ein: ' + tags.join(' ') + ' ≠ ' + files.join(' '));
  if (files.length) expect(/19-start\.js$/.test(files[files.length - 1]), 'js/19-start.js muss als letzte Datei laufen');
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const missing = files.concat(['css/app.css']).filter(f => !sw.includes(`'${f}'`));
  expect(!missing.length, 'sw.js speichert diese Dateien nicht für ohne Netz: ' + missing.join(', '));
  // Die PIN-Sperre darf nie von einer nachgeladenen Datei abhängen
  expect(/<script>[\s\S]*?classList\.add\('locked'\)[\s\S]*?<\/script>/.test(s) && /html\.locked body > \*:not\(#lockScreen\)/.test(s), 'PIN-Sperre steht nicht mehr direkt in index.html');
});

// Falle: Jeder Name, den eine Datei oben deklariert, meldet sich, wenn er gelesen wird, bevor
// seine Datei geladen ist. Mit „alles an" laufen auch die Zweige, die nur bei
// eingeschalteten Einstellungen starten (so fiel 4.80 „Sie entscheidet" auf).
async function earlyAccessTrap(browser, base, settings) {
  const decl = {};
  for (const f of jsFiles()) {
    const src = fs.readFileSync(f, 'utf8');
    // var-Namen sind ab Datei 01 vorab deklariert und dürfen früh „undefined" sein
    decl[path.basename(f)] = [...src.matchAll(/^(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z_$][\w$]*)/gm)].map(m => m[1]);
  }
  const ctx = await browser.newContext({ ...playwright.devices['Pixel 7'], serviceWorkers: 'block' });
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route(/^https?:\/\//, async route => {
    const url = route.request().url();
    if (!url.startsWith(base)) return route.abort();
    if (/\/js\//.test(url)) await sleep(100 + Math.random() * 400);   // langsames Netz: zwischen den Dateien laufen andere Aufgaben
    return route.continue();
  });
  await page.addInitScript(([D, S]) => {
    Object.entries(S).forEach(([k, v]) => localStorage.setItem(k, v));
    localStorage.setItem('companion_readyCheck', 'false'); localStorage.setItem('companion_incomingCalls', '0');
    const hits = window.__hits = [];
    Object.entries(D).forEach(([file, names]) => names.forEach(name => {
      if (name in window) return;
      Object.defineProperty(window, name, { configurable: true,
        get() { const cs = document.currentScript; hits.push(`${name} (aus ${file}) gelesen in ${cs ? cs.src.split('/').pop() : 'zeitversetzter Aufgabe'}`); return undefined; },
        set(v) { Object.defineProperty(window, name, { value: v, writable: true, configurable: true, enumerable: true }); } });
    }));
  }, [decl, settings || {}]);
  try {
    await page.goto(base + 'index.html');
    await page.waitForFunction(() => window.__appLoading === false, null, { timeout: 30000 });
    await sleep(2500);
    // dlRunning fängt den frühen Blick auf „game" selbst ab (war schon immer so)
    const hits = (await page.evaluate(() => window.__hits)).filter(h => !/^game \(/.test(h));
    expect(!hits.length, 'Zu früher Zugriff: ' + [...new Set(hits)].slice(0, 5).join(' | '));
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
}

test('Aufteilung: beim Laden greift keine Datei auf Namen aus einer späteren Datei zu (auch bei langsamem Netz)', async ({ browser, base }) => {
  await earlyAccessTrap(browser, base);
});

test('Aufteilung: dasselbe mit allen Schaltern auf „an"', async ({ browser, base }) => {
  const S = {}, skip = /^companion_(pinHash|syncOn|sync|readyCheck|incomingCalls|experimental)/;
  for (const m of allSource().matchAll(/getItem\('(companion_\w+)'\)\s*===\s*'(true|1)'/g)) if (!skip.test(m[1])) S[m[1]] = m[2];
  expect(Object.keys(S).length > 20, 'zu wenige Schalter gefunden: ' + Object.keys(S).length);
  await earlyAccessTrap(browser, base, S);
});

test('Aufteilung: jede var auf oberster Ebene späterer Dateien ist in Datei 01 vorab deklariert', async () => {
  const files = jsFiles(), first = fs.readFileSync(files[0], 'utf8');
  const missing = [];
  files.slice(1).forEach(f => {
    for (const m of fs.readFileSync(f, 'utf8').matchAll(/^var\s+([A-Za-z_$][\w$]*)/gm))
      if (!new RegExp('^var\\s+(?:[\\w$]+\\s*,\\s*)*' + m[1].replace(/\$/g, '\\$') + '\\b', 'm').test(first)) missing.push(m[1] + ' (' + path.basename(f) + ')');
  });
  expect(!missing.length, 'nicht vorab deklariert: ' + missing.join(', '));
});

test('Start: App lädt ohne Fehler und spricht mit keinem fremden Server', async ({ browser, base }) => {
  const { ctx, errors, foreign, page } = await newPage(browser, base, { settle: 3000 });
  try {
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
    expect(!foreign.length, 'Fremde Adressen beim Start: ' + foreign.slice(0, 3).join(', '));
    const v = await page.evaluate(() => APP_VERSION);
    expect(/^\d+\.\d+$/.test(v), 'Version fehlt');
  } finally { await ctx.close(); }
});

test('Seiten: Start, Spielen, Figuren, Ich, Einstellungen, Änderungen öffnen sich', async ({ browser, base }) => {
  const { ctx, errors, page } = await newPage(browser, base);
  try {
    const steps = [['Start', 'showHome()', '#homePanel'], ['Spielen', 'showGames()', '#gamesPanel'], ['Figuren', 'showFigures()', '#figuresPanel'],
      ['Einstellungen', 'openSetup()', '#settingsPanel'], ['Änderungen', 'showChangelog()', '#changelogPanel']];
    for (const [label, call, sel] of steps) {
      await page.evaluate(c => { (0, eval)(c); }, call);
      await sleep(300);
      const vis = await page.$eval(sel, el => getComputedStyle(el).display !== 'none').catch(() => false);
      expect(vis, `${label}: Bereich ${sel} nicht sichtbar`);
    }
    // Doppelte Kennungen führen dazu, dass ein Knopf die Aufgabe eines anderen übernimmt
    const dup = await page.evaluate(() => { const seen = {}, d = []; document.querySelectorAll('[id]').forEach(e => { if (seen[e.id]) d.push(e.id); seen[e.id] = 1; }); return d; });
    expect(!dup.length, 'Doppelte Kennungen: ' + dup.join(', '));
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('Spielen: Filter, Lieblinge und FapTap', async ({ browser, base }) => {
  const { ctx, errors, page } = await newPage(browser, base, { store: { companion_playFilter: '' } });
  try {
    await page.evaluate(() => showGames());
    await sleep(300);
    const chips = await page.$$eval('.pl-chip', a => a.map(x => x.textContent.trim()));
    expect(chips[0] === 'Alle' && chips.includes('Mit Gerät'), 'Filter-Knöpfe fehlen: ' + chips.join(','));
    await page.click('.pl-chip:text("Mit Gerät")');
    await sleep(300);
    const rows = await page.$$eval('.pl-row', a => a.map(x => x.textContent));
    expect(rows.some(t => /FapTap/.test(t)), 'FapTap fehlt unter „Mit Gerät“');
    await page.click('.pl-chip:text("Alle")');
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('Live: Nachricht schreiben, Antwort erscheint als Sprechblase mit Namen', async ({ browser, base }) => {
  const { ctx, errors, page } = await newPage(browser, base, { venice: true, store: { companion_muted: 'true', companion_streamReply: 'false' } });
  try {
    await page.evaluate(() => { enterLive(); document.querySelectorAll('.sheet-wrap').forEach(s => s.style.display = 'none'); });
    await sleep(600);
    expect(await page.$$eval('.tc-ava', a => a.length) > 0, 'Besetzung oben fehlt');
    fake.name = await page.evaluate(() => castNames()[0]);
    await page.fill('#textInput', 'Hallo, wie geht es euch?');
    await page.press('#textInput', 'Enter');
    await page.waitForSelector('.msg-row .msg.char', { timeout: 20000 });
    const row = await page.$eval('.msg-row', r => ({ name: r.querySelector('.mr-name').textContent, text: r.querySelector('.msg.char').textContent }));
    expect(row.name && /Schön, dass du da bist/.test(row.text), 'Antwort sieht falsch aus: ' + JSON.stringify(row));
    expect(fakeLog.length > 0, 'Venice wurde nicht gefragt');
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('Live: „Kurz davor“ meldet sich bei der Figur, Stopp und Gekommen ohne Fehler', async ({ browser, base }) => {
  const { ctx, errors, page } = await newPage(browser, base, { venice: true, store: { companion_muted: 'true', companion_streamReply: 'false' } });
  try {
    await page.evaluate(() => { enterLive(); document.querySelectorAll('.sheet-wrap').forEach(s => s.style.display = 'none'); });
    fake.name = await page.evaluate(() => castNames()[0]);
    await sleep(500);
    await page.click('#edgeBtn', { force: true });
    await page.waitForFunction(() => [...document.querySelectorAll('.msg.user')].some(m => /kurz davor/i.test(m.textContent)), null, { timeout: 15000 });
    expect(await page.evaluate(() => arousal) >= 90, 'Erregung wurde nicht hochgesetzt');
    for (const id of ['#comeBtn', '#stopBtn']) { await page.click(id, { force: true }); await sleep(300); }
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('Altersprüfung: unter 21 wird erkannt, 21 und älter nicht', async ({ browser, base }) => {
  const { ctx, page } = await newPage(browser, base);
  try {
    const r = await page.evaluate(() => ({
      min: MIN_AGE,
      young: ageIssue({ name: 'Test', notes: 'Sie ist 19 Jahre alt.' }),
      ok: ageIssue({ name: 'Test', notes: 'Sie ist 34 Jahre alt.' }),
    }));
    expect(r.min >= 21, 'MIN_AGE wurde gesenkt: ' + r.min);
    expect(r.young, '19 Jahre wurde nicht erkannt');
    expect(!r.ok, '34 Jahre wurde fälschlich bemängelt: ' + r.ok);
  } finally { await ctx.close(); }
});

test('Sprachbefehle: lauter, Pause, schneller (Gerät) werden verstanden', async ({ browser, base }) => {
  const { ctx, page } = await newPage(browser, base);
  try {
    const r = await page.evaluate(() => ({
      lauter: handsFreeCommand('lauter bitte'), pause: handsFreeCommand('Pause'), satz: handsFreeCommand('ich mag den Abend mit euch'),
      tempo: !!quickTempoWish('schneller'), sprich: quickTempoWish('sprich langsamer'),
    }));
    expect(r.lauter && r.pause, 'Befehle nicht erkannt: ' + JSON.stringify(r));
    expect(!r.satz, 'normaler Satz wurde als Befehl gedeutet');
    expect(r.tempo, '„schneller“ nicht als Gerätewunsch erkannt');
    expect(r.sprich == null, '„sprich langsamer“ darf das Gerät nicht ändern');
  } finally { await ctx.close(); }
});

test('FapTap: Bewegungsbalken funktioniert ohne Gerät', async ({ browser, base }) => {
  const { ctx, errors, page } = await newPage(browser, base);
  try {
    await page.evaluate(() => { openFapTapBridge(); ftbHandle('L0800I400'); });
    await sleep(600);
    const st = await page.evaluate(() => ({ to: ftbViz.to, txt: (document.getElementById('ftbSheet') || {}).textContent || '' }));
    expect(Math.abs(st.to - 800) <= 5 || Math.abs(st.to - 0.8) < 0.01, 'Balken-Ziel falsch: ' + st.to);
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('Antwortzeit: Messung wird gespeichert und in der Auswertung gezeigt', async ({ browser, base }) => {
  const { ctx, errors, page } = await newPage(browser, base);
  try {
    const r = await page.evaluate(async () => {
      const w = ms => new Promise(res => setTimeout(res, ms));
      lat.voiceAt = Date.now(); lat.voiceWait = 300;
      latStart(); await w(60); latMark('anfrage'); await w(120); latMark('text'); await w(80); latMark('satz'); await w(100); latHeard();
      const row = latLoad().slice(-1)[0];
      return { row, html: latDashHtml() };
    });
    expect(r.row && r.row.kind === 'Sprache' && r.row.ton >= 600 && r.row.ton < 2000, 'Messung falsch: ' + JSON.stringify(r.row));
    expect(r.row.anfrage < r.row.text && r.row.text < r.row.satz && r.row.satz < r.row.ton, 'Reihenfolge der Abschnitte falsch');
    expect(/Erstes Wort nach/.test(r.html) && /Sprechpause/.test(r.html), 'Auswertung zeigt die Messung nicht');
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('Antwortzeit: Anweisung an die KI beginnt jede Runde gleich (mindestens 80 %)', async ({ browser, base }) => {
  const { ctx, errors, page } = await newPage(browser, base);
  try {
    const r = await page.evaluate(async () => {
      enterLive();
      const p1 = buildEnsemblePrompt(false, false, false);
      history.push({ role: 'user', content: 'Alex: Hallo' }, { role: 'assistant', content: castNames()[0] + ': Schön, dass du da bist.' });
      sceneStep += 1; try { setArousal(45, 'Prüfung'); } catch (e) {}
      const p2 = buildEnsemblePrompt(false, false, false);
      let i = 0; while (i < p1.length && p1[i] === p2[i]) i++;
      return { share: i / p1.length, len: p1.length, at: p1.slice(i - 60, i + 40) };
    });
    expect(r.share >= 0.8, `nur ${Math.round(r.share * 100)} % gleich, Bruch bei: …${r.at}…`);
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('Vorausdenken: „Ja, mehr davon“ bekommt die vorbereitete Antwort ohne neue Anfrage', async ({ browser, base }) => {
  const { ctx, errors, page } = await newPage(browser, base, { venice: true, store: { companion_muted: 'true', companion_streamReply: 'false' } });
  try {
    await page.evaluate(() => { enterLive(); document.querySelectorAll('.sheet-wrap').forEach(s => s.style.display = 'none'); });
    fake.name = await page.evaluate(() => castNames()[0]);
    await page.fill('#textInput', 'Hallo ihr!');
    await page.press('#textInput', 'Enter');
    await page.waitForSelector('.msg-row .msg.char', { timeout: 20000 });
    // warten, bis die drei Vorbereitungen fertig sind
    await page.waitForFunction(() => Object.keys(precog.items).length === 3 && Object.values(precog.items).every(i => i.text), null, { timeout: 15000 });
    await page.fill('#textInput', 'Ja, mehr davon!');
    await page.press('#textInput', 'Enter');
    await page.waitForFunction(() => document.querySelectorAll('.msg-row .msg.char').length >= 2, null, { timeout: 15000 });
    const last = await page.$$eval('.msg-row .msg.char', a => a[a.length - 1].textContent);
    expect(/Ja, mehr davon/.test(last), 'Nicht die vorbereitete Antwort: ' + last);
    expect(await page.evaluate(() => precog.hits) === 1, 'kein Treffer gezählt');
    // Ein ganz anderer Satz darf keine vorbereitete Antwort bekommen
    await page.waitForFunction(() => Object.values(precog.items).length === 3, null, { timeout: 15000 });
    await page.fill('#textInput', 'Erzähl mir von deiner Wohnung');
    await page.press('#textInput', 'Enter');
    await page.waitForFunction(() => document.querySelectorAll('.msg-row .msg.char').length >= 3, null, { timeout: 15000 });
    const third = await page.$$eval('.msg-row .msg.char', a => a[a.length - 1].textContent);
    expect(/Wohnung/.test(third), 'Frage wurde nicht frisch beantwortet: ' + third);
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('Antwortqualität „Beste“: drei Fassungen, Prüf-KI wählt, gewählte Fassung wird verwendet', async ({ browser, base }) => {
  const { ctx, errors, page } = await newPage(browser, base, { venice: true, store: { companion_muted: 'true', companion_bestOf: 'beste', companion_precog: 'false' } });
  try {
    await page.evaluate(() => { enterLive(); document.querySelectorAll('.sheet-wrap').forEach(s => s.style.display = 'none'); });
    fake.name = await page.evaluate(() => castNames()[0]);
    const n0 = fakeLog.length;
    await page.fill('#textInput', 'Was machen wir heute?');
    await page.press('#textInput', 'Enter');
    await page.waitForSelector('.msg-row .msg.char', { timeout: 20000 });
    const calls = fakeLog.slice(n0);
    const sysOf = b => String(((b.messages || [])[0] || {}).content || '');
    const chats = calls.filter(b => /Schreibe den nächsten Ausschnitt/.test(sysOf(b)));
    const judges = calls.filter(b => /^Du bist Lektorin/.test(sysOf(b)));
    expect(chats.length === 3, `${chats.length} Fassungen statt 3`);
    expect(judges.length === 1, `${judges.length} Prüfanfragen statt 1`);
    const tB = chats.map(b => b.temperature).sort((a, b) => a - b)[2];   // B = höchste Temperatur
    const shown = await page.$eval('.msg-row .msg.char', e => e.textContent);
    expect(shown.includes(`t=${tB}`), `nicht Fassung B angezeigt: ${shown} (B hatte t=${tB})`);
    // 4.80: Kosten nach Zweck - 1 Fassung zählt als Gespräch, 2 weitere + Prüfung als Zusatzfassungen
    await sleep(400);
    const ev = await page.evaluate(() => spEvenings().slice(-1)[0]);
    expect(ev && ev.n.chat === 1 && ev.n.fassungen === 3, 'Kosten nicht nach Zweck verbucht: ' + JSON.stringify(ev && ev.n));
    expect(calls.every(b => !('__spend' in b) && !('spendTag' in b)), 'internes Kosten-Etikett wurde an Venice geschickt');
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('Szenenbilder: Porträts als Vorlage, bei fünf Figuren die drei aus dem Moment', async ({ browser, base }) => {
  const { ctx, errors, page } = await newPage(browser, base);
  try {
    const r = await page.evaluate(async () => {
      // Fünf Figuren mit Porträt vortäuschen; Bildanfragen abfangen statt sie zu schicken
      const names = ['Vera Lind', 'Nele Hart', 'Amara Ost', 'Mira Sand', 'Jana Berg'];
      const figs = names.map((n, i) => ({ name: n, figureId: 'test' + i }));
      const map = Object.fromEntries(figs.map(f => [f.figureId, { id: f.figureId, versions: [{ name: f.name, gender: 'weiblich', image: 'data:image/png;base64,AAAA' }] }]));
      getFigure = id => map[id]; latestVersion = f => f.versions[0];
      characters.length = 0; characters.push(...figs);
      refUrl = async v => 'ref:' + v.name;
      makeSceneImage._promptOnly = async () => 'a cosy room';
      let sent = null;
      multiEditFromReferences = async (refs) => { sent = refs.map(x => x.url); return 'data:image/webp;base64,BBBB'; };
      galleryAdd = () => {}; setPadImage = () => {};
      history.length = 0;
      history.push({ role: 'assistant', content: 'Mira: Komm her.\nJana: Ich halte dich.' });
      const res = await makeSceneImage('Mira und Jana ziehen dich zu sich, Vera schaut zu.');
      return { sent, ok: !!(res && res.dataUrl), def: refOn('scene') };
    });
    expect(r.def, 'Vorlagen für Szenenbilder sind nicht standardmäßig an');
    expect(r.ok && r.sent, 'kein Bild über Vorlagen');
    expect(r.sent.length === 3, `${r.sent.length} Vorlagen statt 3`);
    expect(['Mira Sand', 'Jana Berg', 'Vera Lind'].every(n => r.sent.includes('ref:' + n)), 'falsche Figuren gewählt: ' + r.sent.join(', '));
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('Bewegungsprofil: Kurz davor merkt die Bewegung davor, Phase zählt, Kompass für die KI', async ({ browser, base }) => {
  const { ctx, errors, page } = await newPage(browser, base);
  try {
    const r = await page.evaluate(() => {
      // Gerät läuft: schnell, kurzer Hub oben, gleichmäßig
      device1.getState = () => ({ texture: 'smooth', bpm: 130, low: 700, high: 900 });
      device1.isConnected = () => true;
      const t = Date.now();
      prof.recent = [];
      for (let i = 0; i < 8; i++) { profSnapshot(); prof.recent[prof.recent.length - 1].t = t - (8 - i) * 5000; }
      hrRecordEvent('edge'); hrRecordEvent('edge');
      // Puls-Lernen in der Phase „mittendrin“: langsam wirkt, sehr schnell eher nicht
      const S = llGet().stats;
      S['ph:mittel|tempo:langsam'] = { sum: 60, n: 20, likes: 0, lk: 0 };
      S['ph:mittel|tempo:sehr schnell'] = { sum: -50, n: 20, likes: 0, lk: 0 };
      ll.cache = null;
      arousal = 55;
      const P = profSummary();
      return { trig: P.triggers.edge, hint: profileHint(), dash: profileDashHtml(), motion: buildMotionPromptForDevice ? true : false };
    });
    expect(r.trig.n === 2 && r.trig.top.tempo && r.trig.top.tempo.label === 'schnell', 'Kurz-davor-Muster falsch: ' + JSON.stringify(r.trig));
    expect(/jetzigen Phase \(mittendrin\).*Tempo langsam/.test(r.hint), 'Phasen-Kompass fehlt: ' + r.hint);
    expect(/Weniger: Tempo sehr schnell/.test(r.hint), 'Gegenrichtung fehlt: ' + r.hint);
    expect(/Bis kurz vor den Höhepunkt.*Tempo schnell \(2 von 2/.test(r.hint), 'Kurz-davor-Kompass fehlt: ' + r.hint);
    expect(/Vor „Kurz davor“ \(2×\)/.test(r.dash), 'Auswertung zeigt das Profil nicht');
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('Bewegungsprofil: ohne verbundenes Gerät wird nichts gemerkt', async ({ browser, base }) => {
  const { ctx, page } = await newPage(browser, base);
  try {
    const n = await page.evaluate(() => {
      device1.getState = () => ({ texture: 'smooth', bpm: 130, low: 700, high: 900 });
      device1.isConnected = () => false;
      prof.recent = []; for (let i = 0; i < 8; i++) profSnapshot();
      hrRecordEvent('edge');
      return profLoad().events.length;
    });
    expect(n === 0, 'Testlauf ohne Gerät wurde gemerkt');
  } finally { await ctx.close(); }
});

test('Gerät im Takt der Stimme: Akzente bei Stöhnen und „Jetzt!“, langer Zug beim Atem, nichts im Stand', async ({ browser, base }) => {
  const { ctx, errors, page } = await newPage(browser, base);
  try {
    const r = await page.evaluate(() => {
      const pieces = [{ text: 'Vera: [stöhnt] Ja, so ist es gut. Bleib genau so, ich will dich spüren. Jetzt! Gib mir alles, lass einfach los und bleib ganz bei mir. [atmet tief ein] Ganz ruhig.', cues: [] }];
      const n = addVoiceAccents(pieces);
      const cues = pieces[0].cues.map(c => c.cue.what + '@' + c.at);
      const seqs = [];
      device1.runSequence = steps => seqs.push(steps);
      device1.getState = () => ({ texture: 'smooth', bpm: 80, low: 300, high: 700 });
      applyAnchor.accentAt = 0;
      applyAnchor(pieces[0].cues[0].cue);                  // Akzent
      applyAnchor(pieces[0].cues[1].cue);                  // zu kurz danach: ausgelassen
      applyAnchor.accentAt = 0;
      applyAnchor(pieces[0].cues.find(c => c.cue.what === 'breath').cue);
      const moving = seqs.length;
      device1.getState = () => ({ texture: 'stop', bpm: 0, low: 0, high: 0 });
      applyAnchor.accentAt = 0;
      applyAnchor(pieces[0].cues[0].cue);
      return { n, cues, seqs, moving, after: seqs.length };
    });
    expect(r.n === 3 && r.cues[0].startsWith('accent') && r.cues.some(c => c.startsWith('breath')), 'Akzente falsch eingeplant: ' + r.cues.join(', '));
    expect(r.moving === 2, `${r.moving} Abläufe statt 2 (Abstand von 2,5 s nicht eingehalten?)`);
    const acc = r.seqs[0];
    expect(acc[0].type === 'move' && acc[0].to === 260 && acc[acc.length - 1].type === 'osc' && acc[acc.length - 1].low === 300 && acc[acc.length - 1].high === 700 && acc[acc.length - 1].bpm === 80, 'Akzent kehrt nicht zur alten Bewegung zurück: ' + JSON.stringify(acc));
    expect(r.after === r.moving, 'Akzent hat ein stehendes Gerät bewegt');
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('Weiter wie letztes Mal: Besetzung, Szene und Schalter kommen mit einem Tipp zurück', async ({ browser, base }) => {
  const { ctx, errors, page } = await newPage(browser, base);
  try {
    const r = await page.evaluate(async () => {
      const figs = figureArchive.filter(f => !(latestVersion(f) || {}).isUser).slice(0, 3);
      if (figs.length < 3) return { skip: 'zu wenige Figuren: ' + figs.length };
      switchMode('live');
      characters = characters.filter(c => c.isUser || c.isNarrator);
      figs.slice(0, 2).forEach(f => addFigureToCast(f.id));
      els.liveScene.value = 'Eine Dachterrasse in der Nacht, warmer Wind';
      const pace = document.getElementById('livePace');
      const paceOld = pace.value, paceNew = [...pace.options].map(o => o.value).find(v => v !== paceOld);
      pace.value = paceNew; pace.dispatchEvent(new Event('change', { bubbles: true }));
      const bg = document.getElementById('bgAudioOn'); const bgWas = bg.checked;
      bg.checked = !bgWas; bg.dispatchEvent(new Event('change', { bubbles: true }));
      els.liveStartBtn.click();
      const snap = lastLiveSnapshot();
      // alles verstellen, Gespräch leeren
      history.length = 0;
      characters = characters.filter(c => c.isUser || c.isNarrator); addFigureToCast(figs[2].id);
      els.liveScene.value = 'Etwas ganz anderes';
      pace.value = paceOld; bg.checked = bgWas;
      renderHomeExtras();
      const card = document.getElementById('homeAgain');
      const label = card ? card.textContent : '';
      if (card) card.click();
      await new Promise(r => setTimeout(r, 300));
      return {
        snapFigs: snap && snap.figs.length, label,
        names: castNames(), want: figs.slice(0, 2).map(f => latestVersion(f).name.split(' ')[0]),
        scene: els.liveScene.value, paceOk: pace.value === paceNew, bgOk: bg.checked === !bgWas, mode: currentMode,
      };
    });
    if (r.skip) throw new Error(r.skip);
    expect(r.snapFigs >= 2, 'Beim Start wurde kein Abbild gemerkt');
    expect(/Weiter wie letztes Mal/.test(r.label), 'Startseite zeigt den Knopf nicht: ' + r.label);
    expect(JSON.stringify(r.names) === JSON.stringify(r.want), `Besetzung ${r.names} statt ${r.want}`);
    expect(r.scene === 'Eine Dachterrasse in der Nacht, warmer Wind', 'Szene nicht zurück: ' + r.scene);
    expect(r.paceOk && r.bgOk, 'Schalter nicht zurück');
    expect(r.mode === 'live', 'nicht im Live-Gespräch gelandet');
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('Einstellungen: „Einfach“ blendet Feinschalter aus, „Mehr“ und die Suche zeigen alles', async ({ browser, base }) => {
  const { ctx, errors, page } = await newPage(browser, base);
  try {
    const vis = id => page.evaluate(i => { const e = document.getElementById(i); return !!e && !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length); }, id);
    await page.evaluate(() => showSettings('voice'));
    expect(await vis('ttsSource'), 'Hauptschalter (Stimme) fehlt in „Einfach“');
    expect(!(await vis('speechGap')), 'Feinschalter Sprechpause ist in „Einfach“ sichtbar');
    const more = await page.evaluate(() => { const b = [...document.querySelectorAll('.set-more')].find(x => x.offsetParent); return b ? b.textContent : ''; });
    expect(/\+ \d+ weitere/.test(more), 'Hinweis „+ N weitere“ fehlt');
    await page.evaluate(() => { [...document.querySelectorAll('.set-more')].find(x => x.offsetParent).click(); });
    expect(await vis('speechGap'), 'Nach „Mehr“ fehlt die Sprechpause');
    await page.evaluate(() => { localStorage.setItem('companion_settingsView', 'einfach'); showSettings(); const s = document.getElementById('settingsSearch'); s.value = 'Antwortqualität'; s.dispatchEvent(new Event('input')); });
    expect(await vis('liveBestOf'), 'Suche findet die ausgeblendete Antwortqualität nicht');
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('Leise Fehler: abgefangene Fehler werden mit Ort gemerkt, harmlose nicht, Bericht nennt sie', async ({ browser, base }) => {
  const { ctx, errors, page } = await newPage(browser, base);
  try {
    const r = await page.evaluate(async () => {
      quietErrClear();
      for (let i = 0; i < 3; i++) { try { null.x; } catch (e) { quietErr(e); } }
      try { JSON.parse('{kaputt'); } catch (e) { quietErr(e); }
      const ab = new Error('x'); ab.name = 'AbortError'; quietErr(ab);
      const list = quietErrList();
      const rep = await wbReport({});
      return { n: list.length, first: list[0], rep: /## Leise Fehler \(1 Stellen\)/.test(rep) && /3× TypeError/.test(rep) };
    });
    expect(r.n === 1, `${r.n} gemerkte Fehler statt 1 (harmlose sollten fehlen)`);
    expect(r.first.n === 3 && /:\d+$/.test(r.first.caught), 'Anzahl oder Ort fehlt: ' + JSON.stringify(r.first));
    expect(r.rep, 'Bericht für Claude nennt die leisen Fehler nicht');
    await page.evaluate(() => wbOpen()); await sleep(600);
    const ui = await page.evaluate(() => (document.getElementById('wbBody') || {}).textContent || '');
    expect(/Leise Fehler \(1\)/.test(ui), 'Werkstattbuch zeigt den Abschnitt „Leise Fehler“ nicht');
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('Sparbremse: Vorausdenken bereitet nur vor, was vorkommt; ohne Treffer nur jede dritte Runde eine Probe', async ({ browser, base }) => {
  const { ctx, errors, page } = await newPage(browser, base);
  try {
    const r = await page.evaluate(() => {
      const set = w => localStorage.setItem('companion_precogWin', JSON.stringify(w));
      const rounds = (n, hitAt, k) => Array.from({ length: n }, (_, i) => ({ p: ['weiter', 'davor', 'sanfter'], h: hitAt.includes(i) ? k : '' }));
      set(rounds(10, [], '')); const early = precogPlan();
      set(rounds(20, [3, 9], 'davor')); const some = precogPlan();
      set(rounds(20, [], '')); const none20 = precogPlan();
      set(rounds(21, [], '')); const none21 = precogPlan();
      // Runde wird gemerkt, wenn vorbereitet war
      localStorage.removeItem('companion_precogWin');
      precog.items = { weiter: { p: Promise.resolve(null) } }; precog.key = precogKey();
      precogTake('Erzähl mir was ganz anderes');
      return { early, some, none20, none21, win: precogWin() };
    });
    expect(r.early.length === 3, 'unter 15 Runden sollte alles vorbereitet werden: ' + r.early);
    expect(JSON.stringify(r.some) === '["davor"]', 'nur „davor“ erwartet: ' + r.some);
    expect(r.none20.length === 0 && JSON.stringify(r.none21) === '["weiter"]', `ohne Treffer: ${r.none20} / ${r.none21}`);
    expect(r.win.length === 1 && r.win[0].h === '', 'Runde ohne Treffer nicht gemerkt: ' + JSON.stringify(r.win));
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('Stimmkosten: Zeichen je Modell, v4 Turbo zählt halb, Vergleich in der Verbrauchskarte', async ({ browser, base }) => {
  const { ctx, errors, page } = await newPage(browser, base, { store: { companion_spendEvenings: '[]' } });
  try {
    await page.route('https://api.elevenlabs.io/**', r => r.fulfill({ status: 200, contentType: 'audio/mpeg', body: Buffer.alloc(16) }));
    const r = await page.evaluate(async () => {
      const say = (model, n) => fetch('https://api.elevenlabs.io/v1/text-to-speech/test', { method: 'POST', body: JSON.stringify({ text: 'x'.repeat(n), model_id: model }) });
      await say('eleven_v4', 1000); await say('eleven_v4_turbo', 1000); await say('eleven_multilingual_v2', 200);
      const e = spEvenings().slice(-1)[0], c = elCompare(spSum(1).models);
      return { chars: e.chars, credits: e.credits, models: e.models, c, html: spCardHtml() };
    });
    expect(r.chars === 2200 && Math.round(r.credits) === 1700, 'Credits falsch: ' + JSON.stringify(r.models) + ' ' + r.credits);
    expect(r.c.full === 2200 && r.c.turbo === 1100 && r.c.real === 1700, 'Vergleich falsch: ' + JSON.stringify(r.c));
    expect(/alles mit v4 Turbo/.test(r.html) && /v4 Turbo \(0,5 Credit/.test(r.html), 'Vergleich fehlt in der Karte');
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('Akzente: aus der Stimmbeschreibung erkannt, bei v4 als Regieanweisung, Stärke steuert Text und Stimme', async ({ browser, base }) => {
  const { ctx, errors, page } = await newPage(browser, base, { store: { companion_elevenModel: 'v4' } });
  try {
    const r = await page.evaluate(() => {
      const a = accentOf({ voiceDescription: 'A warm woman around 30, speaks German with a light French accent.' });
      const b = accentOf({ voiceDescription: 'Speaks German with no foreign accent.' });
      const c = accentOf({ voiceDescription: 'calm voice', notes: 'Hat einen russischen Akzent.' });
      characters.push({ name: 'Testa', voiceDescription: 'Speaks German with a strong Russian accent.' });
      const p = {}; ['leicht', 'deutlich', 'stark'].forEach(st => { localStorage.setItem('companion_accentStrength', st); p[st] = [accentPrefix('Testa', 'eleven_v4'), accentPrefix('Testa', 'eleven_multilingual_v2'), accentPrefix('narrator', 'eleven_v4'), accentTextRule().length]; });
      characters.pop();
      return { a, b, c, p };
    });
    expect(r.a === 'French' && r.b === '' && r.c === 'Russian', 'Akzent falsch erkannt: ' + JSON.stringify(r));
    expect(r.p.leicht[0] === '' && r.p.deutlich[0] === '[Russian accent] ' && r.p.stark[0] === '[strong Russian accent] ', 'Regieanweisung falsch: ' + JSON.stringify(r.p));
    expect(r.p.stark[1] === '' && r.p.stark[2] === '', 'v2 oder Erzähler bekamen eine Anweisung');
    expect(r.p.stark[3] > r.p.deutlich[3] && r.p.deutlich[3] > r.p.leicht[3], 'Schreibregel ändert sich nicht mit der Stärke');
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('Protokoll: WARUM-Zeilen für Anfrage, Stimme und geänderte Einstellungen', async ({ browser, base }) => {
  const { ctx, errors, page } = await newPage(browser, base, { venice: true, store: { companion_muted: 'true', companion_streamReply: 'false', companion_elevenModel: 'v4' } });
  try {
    await page.evaluate(() => { enterLive(); els.liveStartBtn.click(); document.querySelectorAll('.sheet-wrap').forEach(s => s.style.display = 'none'); });
    fake.name = await page.evaluate(() => castNames()[0]);
    await page.fill('#textInput', 'Hallo, wie geht es euch?');
    await page.press('#textInput', 'Enter');
    await page.waitForSelector('.msg-row .msg.char', { timeout: 20000 });
    const out = await page.evaluate(() => {
      safeSet('companion_bestOf', 'beste');
      characters.push({ name: 'Testa', voiceDescription: 'Speaks German with a French accent.' });
      voiceWhy('Testa', 'eleven_v4', '[French accent] '); voiceWhy('Testa', 'eleven_v4', '[French accent] [breathless] ');
      characters.pop();
      return buildSessionExport();
    });
    const why = out.split('\n').filter(l => /WARUM:/.test(l));
    if (process.env.WARUM_ZEIGEN) console.log(why.join('\n'));
    expect(why.some(l => /Anfrage Gespräch: Modell .*Temperatur .*aktive Teile: /.test(l)), 'keine Anfrage-Zeile mit aktiven Teilen');
    expect(why.some(l => /Einstellung geändert: bestOf = beste/.test(l)), 'Einstellungsänderung fehlt');
    expect(why.filter(l => /Stimme Testa: v4, Anweisung \[French accent\]/.test(l)).length === 1, 'Stimmzeile fehlt oder doppelt');
    expect(!/companion_apiKey|test-attrappe/.test(out), 'Schlüssel im Protokoll');
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('Gerät: fragt beim Verbinden die TCode-Version ab; v0.3 schaltet weiche Bewegung aus, v0.4 gibt einen Hinweis', async ({ browser, base }) => {
  for (const [ver, smooth] of [['0.3', 'true'], ['0.4', 'false']]) {
    const { ctx, errors, page } = await newPage(browser, base, { store: { companion_d1_ip: '10.9.9.9', companion_smoothMotion: smooth } });
    try {
      await page.route('http://10.9.9.9/**', r => r.fulfill({ status: 200, body: 'ok' }));
      const r = await page.evaluate(async (ver) => {
        const sent = [];
        window.WebSocket = class { constructor() { this.readyState = 0; setTimeout(() => { this.readyState = 1; this.onopen && this.onopen(); }, 50); }
          send(x) { sent.push(String(x).trim()); if (/^D1/.test(x)) setTimeout(() => this.onmessage && this.onmessage({ data: JSON.stringify({ message: 'TCode v' + ver }) }), 30); }
          close() { this.readyState = 3; } };
        window.WebSocket.OPEN = 1;
        els.connectBtn.click();
        await new Promise(res => setTimeout(res, 2500));
        return { sent, smooth: localStorage.getItem('companion_smoothMotion'), log: sessionLog.map(e => e.text || '').filter(t => /TCode/.test(t)) };
      }, ver);
      expect(r.sent.includes('D1'), 'D1 nicht gesendet: ' + JSON.stringify(r.sent));
      expect(r.log.some(t => new RegExp('TCode v' + ver.replace('.', '\\.')).test(t)), 'Version nicht im Protokoll: ' + JSON.stringify(r.log));
      if (ver === '0.3') expect(r.smooth === 'false', 'weiche Bewegung bei v0.3 nicht ausgeschaltet');
      else expect(r.log.some(t => /kann TCode v0\.4/.test(t)), 'kein Hinweis bei v0.4');
      expect(!errors.length, 'Fehler: ' + errors.join(' | '));
    } finally { await ctx.close(); }
  }
});

test('Für Claude speichern: nur der genaue Satz markiert, der Grund danach geht nicht an die Figuren, steht im Protokoll und Bericht', async ({ browser, base }) => {
  const { ctx, errors, page } = await newPage(browser, base, { venice: true, store: { companion_muted: 'true', companion_streamReply: 'false' } });
  try {
    await page.evaluate(() => { enterLive(); els.liveStartBtn.click(); document.querySelectorAll('.sheet-wrap').forEach(s => s.style.display = 'none'); });
    const calls0 = fakeLog.length;
    const r = await page.evaluate(async () => {
      const a = claudeNoteTake('ich will das für morgen speichern', 'Sprache');         // kein Befehl
      const b = claudeNoteTake('Für Claude speichern', 'Sprache');                        // Markierung
      const c = claudeNoteTake('das Tempo war plötzlich viel zu hoch', 'Sprache');       // Grund
      const d = claudeNoteTake('und wie geht es dir', 'Sprache');                         // wieder normal
      const e = claudeNoteTake('für Klod speichern, Akzent war weg', 'Sprache');          // Variante + Grund gleich dabei
      els.textInput.value = 'Für Claude speichern'; sendTypedMessage();
      const typedCleared = els.textInput.value === '';
      document.getElementById('claudeNoteBtn').click();
      const rep = await wbReport();
      return { a, b, c, d, e, typedCleared, notes: claudeNotes(), exp: buildSessionExport(), rep: typeof rep === 'string' ? rep : JSON.stringify(rep) };
    });
    expect(!r.a && r.b && r.c && !r.d && r.e && r.typedCleared, 'Erkennung falsch: ' + JSON.stringify({ a: r.a, b: r.b, c: r.c, d: r.d, e: r.e, t: r.typedCleared }));
    expect(r.notes.length === 4 && r.notes[0].why === 'das Tempo war plötzlich viel zu hoch' && r.notes[1].why === 'Akzent war weg', 'Notizen falsch: ' + JSON.stringify(r.notes.map(n => n.why)));
    expect(/FÜR CLAUDE GESPEICHERT/.test(r.exp) && /Grund: das Tempo war plötzlich/.test(r.exp), 'nicht im Protokoll');
    expect(/## Für Claude gespeichert \(4\)/.test(r.rep), 'nicht im Bericht');
    expect(fakeLog.length === calls0, 'Grund ging an die KI');
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('Testabend-Check im Testlabor: ohne Gerät rot, mit Gerät (v0.3 + weich an) Warnung, Ergebnis im Protokoll', async ({ browser, base }) => {
  const { ctx, errors, page } = await newPage(browser, base, { store: { companion_d1_ip: '10.9.9.9', companion_smoothMotion: 'true', companion_accentStrength: 'stark' } });
  try {
    await page.route('http://10.9.9.9/**', r => r.fulfill({ status: 200, body: 'ok' }));
    const r1 = await page.evaluate(async () => { openLab(); document.querySelector('#labView .eve-run').click(); await new Promise(res => setTimeout(res, 1500)); return { rows: eveCheckLast().rows, html: document.querySelector('#labView .eve-out').textContent }; });
    expect(r1.rows.some(x => x[1] === 'Gerät 1' && x[0] === 'bad'), 'fehlendes Gerät nicht rot: ' + JSON.stringify(r1.rows));
    expect(/Gerät 1/.test(r1.html) && /Spracherkennung/.test(r1.html), 'Ergebnis nicht angezeigt');
    const r2 = await page.evaluate(async () => {
      window.WebSocket = class { constructor() { this.readyState = 0; setTimeout(() => { this.readyState = 1; this.onopen && this.onopen(); }, 50); }
        send(x) { if (/^D1/.test(x)) setTimeout(() => this.onmessage && this.onmessage({ data: 'TCode v0.3' }), 30); } close() { this.readyState = 3; } };
      window.WebSocket.OPEN = 1;
      localStorage.setItem('companion_smoothMotion', 'true');
      device1.tcodeVersion = (orig => () => '')(device1.tcodeVersion);   // so tun, als hätte das Verbinden keine Version geliefert -> der Check fragt selbst
      els.connectBtn.click(); await new Promise(res => setTimeout(res, 1200));
      localStorage.setItem('companion_smoothMotion', 'true');
      await runEveCheck();
      return { rows: eveCheckLast().rows, log: buildSessionExport() };
    });
    expect(r2.rows.some(x => x[1] === 'TCode-Version' && /v0\.3/.test(x[2])), 'Version nicht abgefragt: ' + JSON.stringify(r2.rows));
    expect(r2.rows.some(x => x[1] === 'Weiche Bewegung' && x[0] === 'bad'), 'v0.3 + weich nicht als Fehler erkannt');
    expect(/Testabend-Check: /.test(r2.log), 'nicht im Protokoll');
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('Testlabor ohne Versuchsfunktionen erreichbar, Bildmodell ohne Bildeingabe weicht aus, ResizeObserver kein Programmfehler', async ({ browser, base }) => {
  const { ctx, errors, page } = await newPage(browser, base, { venice: true, store: { companion_experimental: '0', companion_taskModel_vision: 'blindes-modell' } });
  try {
    const seen = [];
    await page.route('https://api.venice.ai/api/v1/chat/completions', r => { const b = JSON.parse(r.request().postData() || '{}'); seen.push(b.model);
      if (b.model === 'blindes-modell') return r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'At most 0 image(s) may be provided in one prompt. (parameter=image)' }) });
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }) }); });
    const r = await page.evaluate(async () => {
      const nl = document.getElementById('navLab'); const navShown = !!nl && getComputedStyle(nl).display !== 'none';
      openLab(); const hasCheck = !!document.querySelector('#labView .eve-run'); const hasExp = !!document.querySelector('#labView .lab-card'); closeLab();
      const out = await callProvider('venice', 'Test', [{ role: 'user', content: 'Bild', image: 'data:image/jpeg;base64,AAAA' }], 0, 100, { task: 'vision' });
      const out2 = await callProvider('venice', 'Test', [{ role: 'user', content: 'Bild', image: 'data:image/jpeg;base64,AAAA' }], 0, 100, { task: 'vision' });
      window.dispatchEvent(new ErrorEvent('error', { message: 'ResizeObserver loop completed with undelivered notifications.' }));
      return { navShown, hasCheck, hasExp, out, out2, help: HELP.errs.map(e => e.m), log: buildSessionExport() };
    });
    expect(r.navShown && r.hasCheck, 'Testlabor/Check nicht erreichbar');
    expect(!r.hasExp, 'Versuche sichtbar, obwohl Versuchsfunktionen aus');
    expect(/ok/.test(r.out) && /ok/.test(r.out2), 'kein Ausweichen: ' + r.out);
    expect(seen.filter(m => m === 'blindes-modell').length === 1, 'blindes Modell nicht gemerkt: ' + seen.join(','));
    expect(/sieht keine Bilder/.test(r.log), 'Hinweis fehlt im Protokoll');
    expect(!r.help.some(m => /ResizeObserver/.test(m)), 'ResizeObserver als Programmfehler gezählt');
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('Protokoll ruhiger: doppelte Stopps einmal, Scribe-Ende gezählt, erfundenes Steuerwort still', async ({ browser, base }) => {
  const { ctx, errors, page } = await newPage(browser, base, {});
  try {
    const r = await page.evaluate(() => {
      const n0 = sessionLog.filter(e => e.kind === 'motion').length;
      for (let i = 0; i < 3; i++) device1.setMotion({ texture: 'stop' });
      const stops = sessionLog.filter(e => e.kind === 'motion').length - n0;
      const e0 = mic.ends; scribe.open = true; scribeStop();
      return { stops, ends: mic.ends - e0, nova: GIFT_FIGURES.includes('Stimme (ElevenLabs): Aria') };
    });
    expect(r.stops === 1, 'Stopps im Protokoll: ' + r.stops);
    expect(r.ends === 1, 'Scribe-Ende nicht gezählt');
    expect(!r.nova, 'Nova hat noch fest Aria');
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('Spiele: alle Spiele öffnen sich ohne Fehler (auch ohne leise Fehler)', async ({ browser, base }) => {
  const { ctx, errors, page } = await newPage(browser, base, { venice: true, noSpeech: true, store: { companion_muted: 'true' } });
  const bad = [];
  page.on('dialog', d => d.dismiss().catch(() => {}));
  try {
    const keys = await page.evaluate(() => Object.keys(GAME_INFO));
    expect(keys.length >= 20, 'Spieleliste zu kurz: ' + keys.length);
    for (const k of keys) {
      errors.length = 0;
      await page.reload(); await page.waitForFunction(() => window.__appLoading === false, null, { timeout: 20000 }); await sleep(400);
      await page.evaluate(() => quietErrClear());
      let thrown = '';
      try { await page.evaluate(k => Promise.race([Promise.resolve(GAME_INFO[k].go()), new Promise(r => setTimeout(r, 1500))]), k); } catch (e) { thrown = e.message.split('\n')[0]; }
      await sleep(1200);
      const q = await page.evaluate(() => quietErrList().map(x => x.msg + ' @' + (x.thrown || x.caught)));
      if (thrown || errors.length || q.length) bad.push(`${k}: ${[thrown, ...errors, ...q].filter(Boolean).join(' | ').slice(0, 200)}`);
    }
    expect(!bad.length, 'Probleme: ' + bad.join(' ;; '));
  } finally { await ctx.close(); }
});

test('Sicherung: verschlüsseln, mit richtigem Kennwort lesen, falsches ablehnen, wiederherstellen', async ({ browser, base }) => {
  const { ctx, errors, page } = await newPage(browser, base);
  try {
    const r = await page.evaluate(async () => {
      safeSet('companion_testWert', 'vorher');
      const bytes = await buildEncryptedBackup('richtiges-kennwort', { settings: true, images: false, stories: true, audio: false, models: false }, () => {});
      const plain = new TextDecoder().decode(bytes);
      let wrong = '';
      try { await readEncryptedBackup(bytes.buffer || bytes, 'falsches-kennwort'); } catch (e) { wrong = e.message || 'abgelehnt'; }
      const bundle = await readEncryptedBackup(bytes.buffer || bytes, 'richtiges-kennwort');
      const figsBefore = localStorage.getItem('companion_figureArchive');
      safeSet('companion_testWert', 'nachher');
      const rep = await restoreBackup(bundle);
      return { size: bytes.length, leak: /companion_testWert|vorher/.test(plain), wrong, hasKey: bundle.settings && bundle.settings.companion_testWert, back: localStorage.getItem('companion_testWert'), figsSame: localStorage.getItem('companion_figureArchive') === figsBefore, rep };
    });
    expect(r.size > 100 && !r.leak, 'Sicherung ist nicht verschlüsselt (Klartext gefunden)');
    expect(r.wrong, 'falsches Kennwort wurde nicht abgelehnt');
    expect(r.hasKey === 'vorher', 'Einstellung fehlt in der Sicherung');
    expect(r.back === 'vorher' && r.figsSame, 'Wiederherstellen hat den alten Stand nicht zurückgebracht: ' + r.back);
    expect(/Einstellungen/.test(r.rep), 'Bericht der Wiederherstellung fehlt: ' + r.rep);
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('Keine doppelten Namen über die Programmteile hinweg', async () => {
  const dir = path.join(__dirname, '..', 'js');
  const seen = new Map(), doppelt = [];
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js')).sort()) {
    for (const m of fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/^(?:(?:async\s+)?function\*?\s+|const\s+|let\s+|class\s+)([A-Za-z_$][\w$]*)/gm)) {
      if (seen.has(m[1])) doppelt.push(`${m[1]} (${seen.get(m[1])} + ${f})`); else seen.set(m[1], f);
    }
  }
  expect(!doppelt.length, 'doppelt: ' + doppelt.join(', '));
});

test('5.37: FapTap-Mitschnitt - bewertet und kommentiert geht sofort raus, Vorspulen wird vermerkt', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300 });
  try {
    const r = await page.evaluate(async () => {
      const raus = []; rpOn = () => true; rpCheckPrivate = async () => {}; rpPut = async (n, csv) => { raus.push([n, csv]); };
      const neu = extra => { const now = Date.now(), rows = Array.from({ length: 60 }, (_, i) => [i * 500, i % 2 ? 900 : 100, 450, '', '']); rows.slice(30).forEach(z => { z[0] += 2000; }); rows.splice(10, 0, [4600, 500, 400, '', '']); ftbFull.cur = Object.assign({ start: now - 60000 - raus.length * 5000, lastAt: now, rows, marks: [], good: false, dev: false }, extra); };
      const warte = ms => new Promise(f => setTimeout(f, ms));
      neu({ good: true, comment: 'Probe', commentOpen: 0 }); ftbFullFinish('Test'); await warte(700); const sofort = raus.length;
      neu({}); ftbFullFinish('Test'); await warte(700); const wartet = raus.length;
      neu({ good: true, commentOpen: Date.now() }); ftbFullFinish('Test'); await warte(700); const offen = raus.length;
      return { sofort, wartet, offen, kopf: raus[0] && raus[0][1].split('\n').find(z => z.includes('vorgespult')) };
    });
    expect(r.sofort === 1 && r.wartet === 1 && r.offen === 1, 'Hochladen: ' + JSON.stringify(r));
    expect(/pause 2050/.test(r.kopf) && /4600 sprung/.test(r.kopf), 'Vorspulen: ' + r.kopf);
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.36: Karten des Abends - unsauberes JSON, abgeschnitten, zweiter Versuch, Meldung, kein Doppeltippen', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300 });
  try {
    const r = await page.evaluate(async () => {
      const o = {};
      o.heil = parseJsonLoose('{"cards":[{"title":"A","scene":"ok"}]}').cards[0].title;
      o.zitat = parseJsonLoose('{"cards":[{"title":"A","teaser":"Mia: „Komm her", sagt sie.","cast":["Mia"],"scene":"Zeile\n"zwei" hier",}]}');
      o.zitatEnde = parseJsonLoose('{"title":"Das „Tor"","scene":"Sie sagt „Ja"."}');
      o.schnitt = pitchCards('{"cards":[{"title":"A","scene":"eins"},{"title":"B","scene":"zwei"},{"title":"C","sce').map(c => c.title);
      const fig = { f: { id: 'x' }, v: { name: 'Mia', core: '' } };
      surprisePool = () => [fig]; figureGist = () => ''; renderPitches = () => {};
      const toasts = []; showToast = m => toasts.push(m);
      let n = 0; const antw = [];
      const basis = callProvider; callProvider = async () => { n++; const a = antw.shift(); if (a instanceof Error) throw a; await new Promise(res => setTimeout(res, 60)); return a; };
      antw.push('Tut mir leid', '{"cards":[{"title":"Neu 1","teaser":"t","cast":["Mia"],"scene":"s","voice":[{"name":"Mia","text":"Hallo"}]}]}');
      await openPitches(true, 1); o.versuche = n; o.nach = pitchesToday().cards.map(c => c.title); o.stimme = pitchesToday().cards[0].voice;
      n = 0; antw.push('{"cards":[{"title":"Neu 1","cast":["Mia"],"scene":"s"}]}', new Error('Zeit um')); await openPitches(true, 1); o.fehl = toasts.slice(); o.bleibt = pitchesToday().cards.length;
      n = 0; antw.push('{"cards":[{"title":"Neu 2","cast":["Mia"],"scene":"s"}]}'); await Promise.all([openPitches(true, 1), openPitches(true, 1)]); o.doppelt = n; o.am = pitchesToday().cards.map(c => c.title);
      callProvider = basis; return o;
    });
    expect(r.heil === 'A' && r.zitat && r.zitat.cards[0].teaser.includes('sagt sie') && r.zitat.cards[0].scene.includes('zwei') && r.zitatEnde && r.zitatEnde.title.includes('Tor'), 'Reparatur: ' + JSON.stringify(r));
    expect(r.schnitt.join() === 'A,B', 'abgeschnitten: ' + r.schnitt);
    expect(r.versuche === 2 && r.nach[0] === 'Neu 1' && r.stimme && r.stimme[0].text === 'Hallo', 'zweiter Versuch: ' + JSON.stringify(r));
    expect(r.bleibt === 1 && r.fehl.some(x => x.includes('Keine neuen Karten')), 'Meldung: ' + JSON.stringify(r));
    expect(r.doppelt === 1 && r.am.join() === 'Neu 2,Neu 1', 'Doppeltippen: ' + JSON.stringify(r));
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.35: Urlaub - Tabuzeit ruht bis zum Datum und gilt danach wieder', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300 });
  try {
    const r = await page.evaluate(() => {
      const gesetzt = holidayUntil();
      safeSet('companion_well', JSON.stringify({ work: '0-24-0123456' }));
      localStorage.setItem('companion_holidayUntil', '2099-01-01'); const frei = blockedReason();
      localStorage.setItem('companion_holidayUntil', '2000-01-01'); const zu = blockedReason();
      return { gesetzt, frei: frei && frei.title, zu: zu && zu.title, a: onHoliday(new Date(2027, 0, 1)) };
    });
    expect(r.gesetzt === '2027-01-13', 'einmalig gesetzt: ' + r.gesetzt);
    expect(!r.frei && r.zu === 'Gerade Tabuzeit.', 'Sperre: ' + JSON.stringify(r));
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.34: Puls-Momente halten die Lage fest, aber nicht bei Testgesprächen', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300 });
  try {
    const r = await page.evaluate(() => {
      const now = Date.now(); hr.connected = true; hr.bpm = 105;
      hr.history = []; for (let i = 40; i >= 0; i--) hr.history.push({ t: now - i * 1000, bpm: i <= 8 ? 105 : 80 });
      wr.on = true; wr.cards = [{ key: 'pi' }]; wr.at = 0;
      const e = pmCheck(); const n = pmList().length; const nochmal = pmCheck();
      pm.lastAt = 0; window.__testConvId = convId; const test = pmCheck(); wr.on = false; hr.connected = false;
      return { e, n, nochmal, test };
    });
    expect(r.e && r.e.spiel === 'Wisch-Rausch' && r.e.bewegung === 'pi' && r.e.delta >= 8 && r.n === 1, 'Moment: ' + JSON.stringify(r));
    expect(!r.nochmal && !r.test, 'Pause und Testgespräch: ' + JSON.stringify(r));
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.33: Karten-Mischung - jede Karte eigene Welt, Spiel und Wendung', async ({ browser, base }) => {
  const { ctx, page } = await newPage(browser, base, { noSpeech: true, settle: 300 });
  try {
    const r = await page.evaluate(() => { const m = pitchMix(5); return { w: new Set(m.map(x => x.world)).size, g: new Set(m.map(x => x.game)).size, t: new Set(m.map(x => x.twist)).size, block: pitchWildBlock(3) }; });
    expect(r.w === 5 && r.g === 5 && r.t === 5, 'alles verschieden: ' + JSON.stringify(r));
    expect(r.block.includes('Karte 3:') && !r.block.includes('undefined') && r.block.includes('erwachsen'), 'Anweisung: ' + r.block);
  } finally { await ctx.close(); }
});

test('5.32: Live-Daten, Zucht-Muster und Einfach quatschen', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300 });
  try {
    const r = await page.evaluate(async () => {
      const antwort = url => url.includes('usgs') ? { features: [{ properties: { mag: 5.6, place: 'Testort' } }] }
        : url.includes('marine') ? { current: { wave_height: 2, wave_period: 7 } } : url.includes('open-meteo') ? { current: { wind_speed_10m: 40, wind_gusts_10m: 70 } }
        : [{ time_tag: 'x', Kp: 4.3 }];
      const echt = window.fetch; window.fetch = async url => ({ ok: true, json: async () => antwort(String(url)) });
      const live = {};
      for (const k of ['beben', 'wind', 'wellen', 'sonne']) { const next = WR_PATTERNS[k].make(); await new Promise(res => setTimeout(res, 60)); const a = []; for (let i = 0; i < 40; i++) a.push(next()); live[k] = { txt: a[5].txt, ok: a.every(s => s.p >= 0 && s.p <= 1 && s.ms > 0) }; }
      window.fetch = async () => { throw new Error('kein Netz'); };
      const offline = WR_PATTERNS.wind.make(); await new Promise(res => setTimeout(res, 60)); const off = offline().txt;
      window.fetch = echt;
      const kind = wrBreed([]); const enkel = wrBreed([kind, wrBreed([])]);
      localStorage.setItem('companion_wrMode', 'zucht'); openScrollGame(); wrLike(); const pool = wrPool().length; wrStop();
      localStorage.setItem('companion_wrMode', 'live'); const picks = new Set(Array.from({ length: 60 }, () => wrPick(null)));
      freeTalk.conv = convId; const block = freeTalkBlock().includes('QUATSCHEN'); const geraet = deviceAware(); noteTestConv('erzähl mir was'); const bleibt = freeTalkOn(); noteTestConv('küss mich'); const ende = !freeTalkOn();
      return { live, off, gen: enkel.gen, len: enkel.g.length, pool, picks: [...picks], block, geraet, bleibt, ende };
    });
    expect(r.live.beben.txt.includes('Testort') && r.live.wind.txt.includes('km/h') && r.live.wellen.txt.includes(' m ') && r.live.sonne.txt === 'Kp 4.3', 'Live-Daten: ' + JSON.stringify(r.live));
    expect(Object.values(r.live).every(x => x.ok), 'gültige Punkte');
    expect(r.off.includes('Ersatzmuster'), 'ohne Netz: ' + r.off);
    expect(r.gen >= 2 && r.len >= 4 && r.len <= 16 && r.pool === 1, 'Zucht: ' + JSON.stringify(r));
    expect(r.picks.every(k => ['beben', 'wind', 'wellen', 'sonne', 'wiki'].includes(k)), 'Live-Auswahl: ' + r.picks);
    expect(r.block && !r.geraet && r.bleibt && r.ende, 'Quatschen: ' + JSON.stringify(r));
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.31: Wisch-Rausch - alle Muster liefern gültige Punkte, Wischen, Liken, Stopp', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300 });
  try {
    const r = await page.evaluate(async () => {
      const bad = [], flat = [];
      for (const k of Object.keys(WR_PATTERNS)) {
        if (WR_PATTERNS[k].need && !WR_PATTERNS[k].need()) continue;
        if (WR_PATTERNS[k].live) continue;   // Live-Daten prüft 5.32 mit Attrappe
        const next = WR_PATTERNS[k].make(); let lo = 1, hi = 0;
        for (let i = 0; i < 1500; i++) { const s = wrShape(next(), 1, 9999); if (!(s.p >= 0 && s.p <= 1 && s.ms >= 130 && s.ms < 8000)) { bad.push(k + ' ' + s.p + ' ' + s.ms); break; } lo = Math.min(lo, s.p); hi = Math.max(hi, s.p); }
        if (hi - lo < 0.4) flat.push(k);
      }
      const moves = []; device1.isConnected = () => true; device1.passMove = (p, ms) => { moves.push(p); return ms; };
      openScrollGame(); await new Promise(res => setTimeout(res, 1200));
      const first = wr.cards[0].key; wrGo(1); const second = wr.cards[1].key; wrLike(); wrGo(-1);
      const back = wr.at, liked = wrLikes()[second];
      document.querySelector('#wrSheet .wr-stop').click(); const n = moves.length; await new Promise(res => setTimeout(res, 800));
      return { bad, flat, first, second, back, liked, n, after: moves.length - n, on: wr.on };
    });
    expect(!r.bad.length, 'ungültig: ' + r.bad.join(', '));
    expect(!r.flat.length, 'kaum Bewegung: ' + r.flat.join(', '));
    expect(r.first !== r.second && r.back === 0 && r.liked === 1, 'wischen/liken: ' + JSON.stringify(r));
    expect(r.n > 1 && r.after === 0 && !r.on, 'Stopp hält an: ' + JSON.stringify(r));
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.40: Stopp - auch in der Handwechsel-Pause, bei weichen Hüben, bei FapTap, Vibrator und Spielen; verneinte Wünsche', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300, store: { companion_d1_ip: '10.9.8.6' } });
  try {
    const r = await page.evaluate(async () => {
      const o = {}, warte = ms => new Promise(f => setTimeout(f, ms));
      const sent = [], socks = [];
      window.WebSocket = class { constructor(u) { this.url = u; this.readyState = 0; this.bufferedAmount = 0; socks.push(this); setTimeout(() => { if (this.readyState) return; this.readyState = 1; this.onopen && this.onopen({}); }, 30); }
        send(x) { sent.push([Date.now(), String(x)]); } close() { this.readyState = 3; } };
      Object.assign(window.WebSocket, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 });
      document.getElementById('connectBtn').click();
      for (let i = 0; i < 60 && !device1.isConnected(); i++) await warte(50);
      o.verbunden = device1.isConnected();
      const fahrten = ab => sent.filter(x => x[0] >= ab && /L0\d/.test(x[1])).length;
      // weicher langer Hub, dann Stopp: nach kurzer Zeit kommt nichts mehr
      device1.setMotion({ low: 0, high: 900, bpm: 12, texture: 'sine' }); await warte(900); o.lief = fahrten(0);
      device1.setMotion({ texture: 'stop' }); await warte(300); let t = Date.now(); await warte(900); o.nachStopp = fahrten(t);
      // Stopp während der Pause: danach darf nichts wieder anlaufen
      device1.setMotion({ low: 0, high: 900, bpm: 60, texture: 'smooth' }); await warte(400);
      device1.pauseFor(700); await warte(150); device1.setMotion({ texture: 'stop' }); await warte(1000); t = Date.now(); await warte(700);
      o.nachPause = fahrten(t); o.zustand = device1.getState().texture;
      // Pause ohne Stopp: läuft danach weiter
      device1.setMotion({ low: 0, high: 900, bpm: 60, texture: 'smooth' }); await warte(300); device1.pauseFor(400); await warte(900); t = Date.now(); await warte(900); o.weiter = fahrten(t);
      device1.setMotion({ texture: 'stop' });
      // gesprochenes Stopp hält FapTap fest, bis FapTap selbst pausiert hat
      const durch = []; device1.passMove = (p, ms) => { durch.push(p); return ms; }; ftb.on = true;
      ftbHandle('L0800I400'); const vorher = durch.length; applyQuickTempo(quickTempoWish('Stopp!')); o.gehalten = ftb.held; ftbHandle('L0100I400'); o.faptap = [vorher, durch.length];
      ftb.lastAt = Date.now() - 5000; ftbHandle('L0700I400'); o.frei = durch.length;
      ftb.on = false; ftb.lastAt = 0;
      // nach „Stopp" startet ein einzelnes Wort im Text das Gerät nicht
      device1.setMotion({ texture: 'stop' }); let folgen = 0; const rs = device1.runSequence; device1.runSequence = () => { folgen++; };
      applyAnchor({ what: 'up', word: 'Spitze', label: 'x' }); o.wort = folgen; quickRep.stopAt = 0; applyAnchor({ what: 'up', word: 'Spitze', label: 'x' }); o.wortFrei = folgen; device1.runSequence = rs;
      device1.setMotion({ texture: 'stop' });
      // Wisch-/Ohne-Worte-Spiele enden mit
      let aus = 0; const alt = owStop; owStop = () => { aus++; }; owState.on = true; stopEverythingElse(); owState.on = false; owStop = alt; o.spiel = aus;
      o.wunsch = ['nicht langsamer', 'bitte nicht schneller', 'nicht noch härter', 'schneller, nicht langsamer', 'nicht so schnell', 'langsamer bitte', 'härter', 'nicht aufhören', 'Stopp, noch mal von vorn', 'Pause vorbei, mach weiter'].map(x => quickTempoWish(x));
      return o;
    });
    expect(r.verbunden && r.lief > 0, 'läuft nicht: ' + JSON.stringify(r));
    expect(r.nachStopp === 0, 'weicher Hub läuft nach dem Stopp weiter: ' + r.nachStopp);
    expect(r.nachPause === 0 && r.zustand === 'stop' && r.weiter > 0, 'Pause: ' + JSON.stringify(r));
    expect(r.gehalten === true && r.faptap[0] === r.faptap[1] && r.frei === r.faptap[1] + 1, 'FapTap: ' + JSON.stringify(r));
    expect(r.wort === 0 && r.wortFrei === 1 && r.spiel === 1, 'Wort/Spiel: ' + JSON.stringify(r));
    expect(JSON.stringify(r.wunsch) === JSON.stringify([null, null, null, 'faster', 'slower', 'slower', 'harder', 'resume', 'stop', 'resume']), 'Wünsche: ' + JSON.stringify(r.wunsch));
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.40: Verbindungen - FapTap-Brücke nie doppelt, hängender Verbindungsversuch und Stau werden erneuert', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300, store: { companion_d1_ip: '10.9.8.6' } });
  try {
    const r = await page.evaluate(async () => {
      const o = {}, warte = ms => new Promise(f => setTimeout(f, ms)), socks = []; let tot = false;
      window.WebSocket = class { constructor(u) { this.url = u; this.readyState = 0; this.bufferedAmount = 0; socks.push(this); if (!tot) setTimeout(() => { if (this.readyState) return; this.readyState = 1; this.onopen && this.onopen({}); }, 30); }
        send() {} close() { if (this.readyState > 1) return; this.readyState = 3; setTimeout(() => this.onclose && this.onclose({ code: 1000 }), 60); } };
      Object.assign(window.WebSocket, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 });
      ftbStart(); await warte(100); ftbStop(); ftbStart(); ftbConnect(); await warte(400);
      o.offen = socks.filter(s => /54817/.test(s.url) && s.readyState === 1).length; o.on = !!ftb.ws; ftbStop();
      socks.length = 0; tot = true;
      document.getElementById('connectBtn').click(); await warte(9600);
      o.ersterZu = socks[0] && socks[0].readyState === 3; tot = false;
      for (let i = 0; i < 120 && !device1.isConnected(); i++) await warte(100);
      o.wieder = device1.isConnected(); const s = socks[socks.length - 1], n = socks.length; s.bufferedAmount = 500;
      for (let i = 0; i < 160 && socks.length === n; i++) await warte(100);
      o.stau = s.readyState === 3 && socks.length > n;
      return o;
    });
    expect(r.offen === 1 && r.on, 'Brücke doppelt oder weg: ' + JSON.stringify(r));
    expect(r.ersterZu && r.wieder, 'hängender Versuch: ' + JSON.stringify(r));
    expect(r.stau, 'Stau: ' + JSON.stringify(r));
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.40: Geräte-Abgleich - gelöschte Geschichten und Bilder kommen nicht zurück, neu angelegte bleiben', async ({ browser, base }) => {
  const store = { files: {}, seq: 0 };
  const cfg = { companion_syncRepo: 'test/abgleich', companion_syncToken: 'test-attrappe', companion_syncPass: 'gemeinsam-123', companion_syncOn: '1', companion_syncImages: '1' };
  const A = await newPage(browser, base, { github: fakeGitHub(store), store: cfg }), B = await newPage(browser, base, { github: fakeGitHub(store), store: cfg });
  // „location.reload" nach dem Übernehmen kann den Aufruf abbrechen - deshalb danach neu warten und die Datenbank lesen
  const lauf = async P => { await P.page.waitForFunction(() => typeof sync !== 'undefined' && !sync.busy, null, { timeout: 20000 }); await P.page.evaluate(() => syncNow('test')).catch(() => {}); await sleep(3500); await P.page.waitForFunction(() => typeof sync !== 'undefined' && !sync.busy, null, { timeout: 20000 }); };
  const stand = P => P.page.evaluate(async () => ({ s: (await dbKeys(STORE_STORIES)).filter(k => /^test/.test(k)).sort(), i: (await dbKeys(STORE_IMAGES)).filter(k => /^test/.test(k)).sort() }));
  try {
    await A.page.evaluate(async () => { for (const k of ['test1', 'test2']) { await dbPut(STORE_STORIES, k, { name: k, chunks: [] }); await dbPut(STORE_IMAGES, k, new Blob(['bild-' + k], { type: 'image/png' })); } });
    await lauf(A); await lauf(B);
    let b = await stand(B); expect(b.s.join() === 'test1,test2' && b.i.join() === 'test1,test2', 'B hat nicht alles: ' + JSON.stringify(b));
    const vorher = Object.keys(store.files).filter(f => /^img\//.test(f)).length;
    await A.page.evaluate(async () => { await dbDelete(STORE_STORIES, 'test1'); await dbDelete(STORE_IMAGES, 'test1'); });
    await lauf(A); const a = await stand(A);
    expect(a.s.join() === 'test2' && a.i.join() === 'test2', 'kam bei A zurück: ' + JSON.stringify(a));
    expect(Object.keys(store.files).filter(f => /^img\//.test(f)).length === vorher - 1, 'Bild liegt noch auf GitHub');
    await lauf(B); b = await stand(B);
    expect(b.s.join() === 'test2' && b.i.join() === 'test2', 'bei B nicht gelöscht: ' + JSON.stringify(b));
    // auf B neu angelegt: bleibt und kommt zu A
    await B.page.evaluate(async () => { await dbPut(STORE_STORIES, 'test1', { name: 'neu', chunks: [] }); await dbPut(STORE_IMAGES, 'test1', new Blob(['neu'], { type: 'image/png' })); });
    await lauf(B); await lauf(A);
    const c = await stand(A), d = await stand(B);
    expect(c.s.join() === 'test1,test2' && c.i.join() === 'test1,test2' && d.i.length === 2, 'neu Angelegtes fehlt: ' + JSON.stringify([c, d]));
  } finally { await A.ctx.close(); await B.ctx.close(); }
});

test('5.40: Werkstattbuch - ohne KI-Verbindung gilt die Sitzung nicht als ausgewertet', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300 });
  try {
    const r = await page.evaluate(async () => {
      const alt = callProvider, o = {}, rec = () => ({ id: 4711, start: Date.now(), end: Date.now(), version: 'x', errs: [], analyzedLen: 0, good: [], protocol: 'Kopf\n## Verlauf\n' + '[00:01] TEXT system Test\n'.repeat(60) });
      let sys = ''; const A = rec(), B = rec();
      callProvider = async () => { throw new Error('weg'); }; await wbAnalyze(A); o.weg = [A.analyzedLen, !!A.analyzedAt];
      callProvider = async (p, s) => { sys = s; return '{"findings":[],"good":["gut"],"settings":[]}'; }; await wbAnalyze(B); o.da = [B.analyzedLen === B.protocol.length, !!B.analyzedAt]; o.sys = /KEINE Fehler sind/.test(sys);
      callProvider = alt; await wbDelSession(4711); return o;
    });
    expect(r.weg[0] === 0 && !r.weg[1] && r.da[0] && r.da[1] && r.sys, JSON.stringify(r));
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.40: Ohne Worte - Stopp wirkt auch beim Ausklingen; „Auf die Minute" zeigt keine Runden ohne Worte; Mikrofon nach schnellem Auflegen zu', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300, store: { companion_silentMic: '0', companion_silentArt: '' } });
  try {
    const r = await page.evaluate(async () => {
      const o = {}, warte = ms => new Promise(f => setTimeout(f, ms)), stopps = [], alt = device1.setMotion;
      device1.setMotion = q => { stopps.push(q && q.texture); };
      openSilentGame(); await owStart(5); owCame('Knopf'); stopps.length = 0; owStop('Stopp gedrückt'); o.stopp = stopps.includes('stop'); device1.setMotion = alt;
      localStorage.setItem('companion_deadlineLog', JSON.stringify([{ t: 1, min: 20, edgesPlan: 2, edgesDone: 2, diffSec: 10 }, { at: 2, silent: true, diffSec: 1, finalTookMs: 60000 }]));
      dlOpenSetup(); await warte(50); const t = document.getElementById('dlSheet').textContent; o.letztes = /undefined/.test(t) ? 'undefined' : (t.match(/Letztes Mal:[^)]*\)[^)]*\)/) || [''])[0]; closeSheet('dlSheet'); o.kachel = gameSub('deadline');
      // Auflegen, während das Mikrofon noch angefragt wird
      let zu = 0; const spur = { readyState: 'live', label: 'x', stop() { zu++; }, addEventListener() {}, getSettings: () => ({}) }; const md = navigator.mediaDevices, gum = md.getUserMedia;
      md.getUserMedia = async () => { await warte(200); return { getTracks: () => [spur], getAudioTracks: () => [spur] }; };
      callActive = true; const p = scribeStart(); await warte(50); callActive = false; scribeStop(); await p; o.mikro = [zu, scribe.stream, scribe.connecting]; md.getUserMedia = gum;
      return o;
    });
    expect(r.stopp, 'Stopp beim Ausklingen wirkt nicht');
    expect(/20 Min, 2\/2/.test(r.letztes) && /10 s/.test(r.kachel), 'Auf die Minute: ' + JSON.stringify(r));
    expect(r.mikro[0] === 1 && r.mikro[1] === null && r.mikro[2] === false, 'Mikrofon: ' + JSON.stringify(r.mikro));
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.41: Private Runden bleiben privat - kein Gedächtnis, kein Protokoll, Besetzung und Szene kommen zurück', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 400 });
  try {
    const r = await page.evaluate(async () => {
      const o = {}, warte = ms => new Promise(f => setTimeout(f, ms)); let ki = 0;
      callProvider = async (p, sys, msgs) => { if (/Gedächtnis als JSON/.test(((msgs || []).slice(-1)[0] || {}).content || '')) ki++; return '{}'; };
      localStorage.removeItem('companion_memPending');
      const figs = figureArchive.filter(f => { const v = latestVersion(f); return v && !v.isUser && !v.isNarrator; });
      characters = [characterFromVersion(figs[0])]; safeSet('companion_sceneDesc', 'Alte Szene');
      const gespräch = t => { history = [{ role: 'user', content: t }, { role: 'assistant', content: 'Antwort auf ' + t }]; memAuto.n++; memCastNote(); };
      // private Runde: Schließen der App, neues Gespräch und Spielstart merken nichts
      privSceneSave(); couple.active = true; couple.cfg = { na: 'A', nb: 'B', min: 30, a: {}, b: {} }; characters = [characterFromVersion(figs[1])]; safeSet('companion_sceneDesc', 'Privat');
      gespräch('geheim'); memPendingSave(); memAutoCheck(true); memFlush(); o.nichtsAbgelegt = localStorage.getItem('companion_memPending') === null && ki === 0;
      logEvent('msg', { role: 'user', text: 'geheimer Satz' }); o.protokoll = sessionLog.slice(-1)[0].text;
      const m0 = currentMode; currentMode = 'story'; logEvent('msg', { role: 'user', text: 'geheimer Satz' }); o.andereAnsicht = sessionLog.slice(-1)[0].text; currentMode = m0;
      cpEnd(); o.schluss = couple.active && characters[0].figureId === figs[1].id;   // Schlussworte: noch dieselbe Besetzung
      ki = 0; resetSession('Test'); await warte(50);
      o.danach = { ki, leer: history.length, aktiv: privOn(), figur: characters[0].figureId === figs[0].id, szene: localStorage.getItem('companion_sceneDesc'), abgelegt: localStorage.getItem('companion_memPending') };
      // eine Antwort, die beim Beenden noch entsteht, rutscht nicht ins nächste Gespräch
      { const alt = callProvider; callProvider = async () => { await warte(300); return 'Nele: Noch etwas Privates zum Schluss.'; };
        talk.active = true; talk.cfg = {}; const p = askActive('geheim', { silent: true }); await warte(60); privEnd(); await Promise.race([p.catch(() => 0), warte(2500)]); await warte(100);
        o.nachzuegler = history.length; callProvider = alt; }
      // normales Gespräch: gemerkt wird es bei der Figur, die wirklich gesprochen hat
      let wer = null; rememberConversation = async op => { wer = (op.figures || []).map(c => c.figureId); };
      memAuto.done = memAuto.n; memAuto.cast = []; gespräch('normal'); memPendingSave(); o.normal = !!localStorage.getItem('companion_memPending');
      characters = [characterFromVersion(figs[1])]; memFlush(); o.werGemerkt = JSON.stringify(wer) === JSON.stringify([figs[0].id]);
      // andere Figur antippen: neues Gespräch, dieselbe Figur: weiter
      characters = [characterFromVersion(figs[1])]; history = [{ role: 'user', content: 'x' }]; freshTalkFor([figs[1].id]); o.gleich = history.length; freshTalkFor([figs[0].id]); o.anders = history.length;
      // Testgespräch übersteht ein Spiel
      window.__testConvId = convId; const b = stageBackup(); o.imSpiel = testConvOn(); stageRestore(b); o.nachSpiel = testConvOn(); window.__testConvId = null;
      // Sicherungs-Kennwort steht nie im Protokoll
      const vor = sessionLog.length; document.body.classList.add('in-session'); safeSet('companion_bkPassSaved', 'test-attrappe'); document.body.classList.remove('in-session'); localStorage.removeItem('companion_bkPassSaved');
      o.kennwort = JSON.stringify(sessionLog.slice(vor)).includes('test-attrappe');
      return o;
    });
    expect(r.nichtsAbgelegt, 'privat landete im Gedächtnis');
    expect(r.protokoll === '(privat)' && r.andereAnsicht === '(privat)', 'Protokoll: ' + r.protokoll + ' / ' + r.andereAnsicht);
    expect(r.schluss, 'Besetzung wechselt schon bei den Schlussworten');
    expect(r.danach.ki === 0 && r.danach.leer === 0 && !r.danach.aktiv && r.danach.figur && r.danach.szene === 'Alte Szene' && r.danach.abgelegt === null, 'nach der Runde: ' + JSON.stringify(r.danach));
    expect(r.nachzuegler === 0, 'verspätete private Antwort im nächsten Gespräch: ' + r.nachzuegler);
    expect(r.normal && r.werGemerkt, 'normales Gespräch: ' + JSON.stringify(r));
    expect(r.gleich === 1 && r.anders === 0, 'Figur gewechselt: ' + r.gleich + '/' + r.anders);
    expect(!r.imSpiel && r.nachSpiel, 'Testgespräch: ' + r.imSpiel + '/' + r.nachSpiel);
    expect(!r.kennwort, 'Kennwort im Protokoll');
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.41: Versteht richtig - „ich komme aus Berlin", „das ist halt so", „nicht länger", Musikstil, Wesen, Foto-Versprechen', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 400 });
  try {
    const r = await page.evaluate(() => {
      const o = {};
      o.komme = ['Ich komme!', 'oh ja ich komme', 'ich komme gleich', 'ich bin kurz davor', 'ich komme aus Berlin', 'ich komme gleich zu dir', 'ich komme noch nicht'].map(arousalSaid);
      o.halt = ['Halt!', 'warte', 'stopp', 'das ist halt so', 'im Moment ist es schön', 'ich warte auf dich'].map(hardBargeWords);
      localStorage.setItem('companion_musicStyle', 'auto');
      o.musik = ['das macht spaß', 'im spa', 'barfuß laufen wir', 'in der bar', 'am strand'].map(t => { history = [{ role: 'user', content: t }]; localStorage.setItem('companion_sceneDesc', ''); return currentMusicStyle(); }); history = [];
      o.wunsch = ['ich halte es nicht länger aus', 'ich kann nicht mehr länger warten', 'länger bitte', 'tiefer'].map(t => quickTempoWish(t));
      o.mensch = ['Sie will allen helfen und trinkt Kaffee', 'Teamgeist', 'Lidschatten', 'elf Jahre Ärztin'].filter(t => MAGIC_RE.test(t));
      o.wesen = ['Eine Waldelfe', 'eine Fee', 'Wassergeist', 'geformt aus Nebel', 'Dämonin', 'Sternentochter'].filter(t => !MAGIC_RE.test(t));
      o.merkmale = speciesInfo('Art: Elfe\nHaare: Pferdeschwanz\nGesicht: feine Nasenflügel').traits; o.elfenbein = speciesInfo('elfenbeinfarbener Teint').nonHuman;
      o.keinFoto = ['Mia: Bild dir nichts ein.', 'Mia: Das Bild in meinem Kopf', 'Mia: Ich zeig dir, wie das geht', 'Mia: Schick mir ein Foto von dir'].filter(t => promisedPhotoLine(t));
      o.foto = ['Mia: Ich schick dir ein Foto.', 'Mia: Hier, ein Bild für dich'].filter(t => !promisedPhotoLine(t));
      // eine schon gesagte Zeile fällt weg, ihre Bewegung nicht
      const t = 'Nova: Ich lehne mich ganz langsam an deine Schulter.\nNova: Bleib noch ein wenig hier bei mir sitzen.';
      history = [{ role: 'assistant', content: t }, { role: 'user', content: 'ja' }];
      const d = dedupeLines([{ role: 'Nova', text: 'Ich lehne mich ganz langsam an deine Schulter.', cues: [{ at: 3, m: 1 }] }, { role: 'Nova', text: 'Etwas völlig Neues kommt jetzt.', cues: [] }], 'neu');
      o.zeilen = d.map(x => [x.text, (x.cues || []).length]);
      // Erinnerungen bleiben frisch, auch wenn viele Wörter einzeln schon fielen
      const mem = '- Til und Nova haben am See gewettet, wer länger stillhalten kann, Nova hat verloren\n- Sie schuldet ihm noch eine Massage mit warmem Öl';
      history = ['Nova lächelt langsam.', 'Komm näher, das Wasser am See ist warm.', 'Länger halte ich das nicht aus.', 'Du hast verloren, sagt sie.', 'Die Massage dauert noch.'].map(content => ({ role: 'assistant', content }));
      o.gedaechtnis = /gewettet/.test(memFresh('x', mem)); history = [];
      return o;
    });
    expect(JSON.stringify(r.komme) === JSON.stringify(['jetzt', 'jetzt', 'bald', 'bald', '', '', '']), 'komme: ' + JSON.stringify(r.komme));
    expect(JSON.stringify(r.halt) === JSON.stringify([true, true, true, false, false, false]), 'halt: ' + JSON.stringify(r.halt));
    expect(r.musik[0] === 'lounge' && r.musik[1] === 'spa' && r.musik[2] === 'lounge' && r.musik[3] === 'jazz' && r.musik[4] === 'strand', 'Musik: ' + r.musik);
    expect(JSON.stringify(r.wunsch) === JSON.stringify([null, null, 'longer', 'longer']), 'länger: ' + JSON.stringify(r.wunsch));
    expect(!r.mensch.length && !r.wesen.length && !r.merkmale.length && !r.elfenbein, 'Wesen: ' + JSON.stringify([r.mensch, r.wesen, r.merkmale, r.elfenbein]));
    expect(!r.keinFoto.length && !r.foto.length, 'Foto: ' + JSON.stringify([r.keinFoto, r.foto]));
    expect(r.zeilen.length === 1 && r.zeilen[0][1] === 1, 'Zeilen: ' + JSON.stringify(r.zeilen));
    expect(r.gedaechtnis, 'Erinnerung gilt zu früh als erzählt');
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.42: Figur aus Text übernehmen behält Bild, Stimme und Gelerntes', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300 });
  try {
    const r = await page.evaluate(() => {
      const block = extra => `=== FIGUR ===\nName: Tessa Probe\nGeschlecht: weiblich\nAussehen: 34 Jahre alt, braune Haare\n${extra}=== ENDE ===`;
      importFigures(block('Ergänzung: ruhig\nCharakterkern: geduldig\n'));
      const f = figureArchive.find(x => latestVersion(x).name === 'Tessa Probe');
      Object.assign(latestVersion(f), { imageKey: 'bild1', anchorKey: 'stamm1', learned: 'mag Regen', elevenVoice: 'stimme1', sigWords: 'na du' });
      importFigures(block('Ergänzung: lebhaft\n'));
      const v = latestVersion(f);
      return { n: f.versions.length, notes: v.notes, core: v.core, imageKey: v.imageKey, anchorKey: v.anchorKey, learned: v.learned, voice: v.elevenVoice, words: v.sigWords };
    });
    expect(r.n === 2 && /lebhaft/.test(r.notes), 'neue Version mit neuem Text ' + JSON.stringify(r));
    expect(r.imageKey === 'bild1' && r.anchorKey === 'stamm1' && r.learned === 'mag Regen', 'Bild und Gelerntes bleiben ' + JSON.stringify(r));
    expect(r.voice === 'stimme1' && /geduldig/.test(r.core) && r.words === 'na du', 'Stimme, Kern und Worte bleiben ' + JSON.stringify(r));
    expect(!errors.length, 'keine Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});
test('5.42: Nach falschem Kennwort bleibt „nur Porträts" nicht hängen', async ({ browser, base }) => {
  const { ctx, page } = await newPage(browser, base, { noSpeech: true, settle: 300 });
  try {
    const r = await page.evaluate(async () => {
      const texte = []; window.confirm = t => { texte.push(t); return true; };
      const dt = new DataTransfer(); dt.items.add(new File([new Uint8Array(200)], 'x.bak')); els.bkFile.files = dt.files;
      els.bkPass.value = 'test-attrappe';
      document.getElementById('importPortraitsBtn').click();
      for (let i = 0; i < 80 && els.importSettingsBtn.disabled; i++) await new Promise(r => setTimeout(r, 50));
      window.confirm = t => { texte.push(t); return false; };
      els.importSettingsBtn.click();
      return texte;
    });
    expect(r.length === 2 && /nur die Porträts/.test(r[0]) && /überschreibt/.test(r[1]), 'zweites Laden ist wieder das volle: ' + JSON.stringify(r));
  } finally { await ctx.close(); }
});
test('5.43: Abgeschnittene Antwort endet mit einem ganzen Satz; Bewegungsdaten bleiben unangetastet', async ({ browser, base }) => {
  const { ctx, page } = await newPage(browser, base, { noSpeech: true, settle: 300, store: { companion_apiKey_venice: 'test-attrappe' } });
  try {
    const r = await page.evaluate(async () => {
      const t = ['Vera: Komm her. Setz dich zu mir und', 'Vera: Komm her zu mir. <<GERÄT low=1', 'Vera: Komm her. [flüstert', 'Vera: ein sehr langer Satz ohne', 'Vera: Fertig.', 'Vera: „Ja!“'].map(trimCutReply);
      let sent = null;
      window.fetch = async (u, o) => { sent = JSON.parse(o.body); return new Response(JSON.stringify({ model: 'x', choices: [{ finish_reason: 'length', message: { content: 'Vera: Schön hier. Und jetzt will' } }] }), { status: 200, headers: { 'content-type': 'application/json' } }); };
      const chat = await callProvider('venice', 'S', [{ role: 'user', content: 'x' }], 0.5, 300, { persona: true, task: 'chat' });
      const other = await callProvider('venice', 'S', [{ role: 'user', content: 'x' }], 0.5, 300, { task: 'motion' });
      return { t, chat, other, leak: Object.keys(sent).filter(k => k.startsWith('__')) };
    });
    expect(r.t[0] === 'Vera: Komm her.' && r.t[1] === 'Vera: Komm her zu mir.' && r.t[2] === 'Vera: Komm her.', 'halber Satz, Befehl und Klammer fallen weg ' + JSON.stringify(r.t));
    expect(r.t[3] === 'Vera: ein sehr langer Satz ohne …' && r.t[4] === 'Vera: Fertig.' && r.t[5] === 'Vera: „Ja!“', 'ohne Satzende „…", Fertiges unverändert ' + JSON.stringify(r.t));
    expect(r.chat === 'Vera: Schön hier.' && r.other === 'Vera: Schön hier. Und jetzt will', 'nur das Gespräch wird gekürzt ' + JSON.stringify(r));
    expect(!r.leak.length, 'interne Angaben gehen nicht an den Dienst: ' + r.leak);
  } finally { await ctx.close(); }
});
test('5.43: Musik versucht es nach einem Fehler erneut, höchstens dreimal, und spielt nach Stilwechsel nicht doppelt', async ({ browser, base }) => {
  const { ctx, page } = await newPage(browser, base, { noSpeech: true, settle: 300, store: { companion_elevenKey: 'test-attrappe', companion_music: 'true' } });
  try {
    const r = await page.evaluate(async () => {
      const out = {}, echt = window.fetch; let n = 0;
      music.suspended = false; els.liveMusic.checked = true;
      history.push({ role: 'user', content: 'Hallo' });
      window.fetch = async u => /\/v1\/music/.test(String(u)) ? (n++, new Response('{}', { status: 503 })) : echt(u);
      await setMusic('calm');
      out.fail = [music.fails, !!music.failedAt];
      out.due = [musicRetryDue(music.failedAt + 30000), musicRetryDue(music.failedAt + 61000)];
      const vorher = n; music.failedAt = Date.now() - 61000;
      for (let i = 0; i < 30 && n === vorher; i++) await new Promise(r => setTimeout(r, 200));
      await new Promise(r => setTimeout(r, 200));
      out.retry = [n - vorher, music.fails];
      music.fails = 4; out.genug = musicRetryDue(Date.now() + 1e9);
      music.fails = 1; music.blocked = true; out.gesperrt = musicRetryDue(Date.now() + 1e9); music.blocked = false;
      // langsames altes Stück kommt nach dem Stilwechsel an
      const loops = []; loopMusic = (u, m) => { loops.push(m); };
      const warten = []; musicBlob = () => new Promise(r => warten.push(r));
      safeSet('companion_musicStyle', 'jazz'); const a = setMusic('sensual');
      safeSet('companion_musicStyle', 'latin'); const b = setMusic('sensual');
      warten[1](new Blob(['neu'])); await b; warten[0](new Blob(['alt'])); await a;
      out.loops = loops.length; await setMusic(null);
      return out;
    });
    expect(r.fail[0] === 1 && r.fail[1] && !r.due[0] && r.due[1], 'nach einer Minute neuer Versuch ' + JSON.stringify(r));
    expect(r.retry[0] === 1 && r.retry[1] === 2, 'genau ein neuer Versuch, Fehler gezählt ' + JSON.stringify(r));
    expect(!r.genug && !r.gesperrt, 'irgendwann ist Ruhe ' + JSON.stringify(r));
    expect(r.loops === 1, 'das alte Stück spielt nicht zusätzlich ' + JSON.stringify(r));
  } finally { await ctx.close(); }
});
test('5.43: Figur löschen entfernt ihre Bilder, gemeinsame Bilder bleiben', async ({ browser, base }) => {
  const { ctx, page } = await newPage(browser, base, { noSpeech: true, settle: 300 });
  try {
    const r = await page.evaluate(async () => {
      for (const n of ['Anke Probe', 'Britta Probe']) importFigures(`=== FIGUR ===\nName: ${n}\nGeschlecht: weiblich\nAussehen: 35 Jahre alt\n=== ENDE ===`);
      const [a, b] = ['Anke Probe', 'Britta Probe'].map(n => figureArchive.find(f => latestVersion(f).name === n));
      const B = new Blob(['x'], { type: 'image/jpeg' });
      for (const k of ['alt', 'neu', 'stamm', 'geteilt', 'gal_a', 'gal_a_t', 'gal_ab', 'gal_b']) await dbPut(STORE_IMAGES, k, B);
      Object.assign(latestVersion(a), { imageKey: 'alt', anchorKey: 'stamm', variantKey: 'geteilt' });
      a.versions.push(Object.assign({}, latestVersion(a), { v: 2, imageKey: 'neu' }));
      latestVersion(b).imageKey = 'geteilt';
      saveGalleryIndex([{ key: 'gal_a', type: 'image', figs: [a.id], t: 1 }, { key: 'gal_ab', type: 'image', figs: [a.id, b.id], t: 2 }, { key: 'gal_b', type: 'image', figs: [b.id], t: 3 }]);
      figureArchive = figureArchive.filter(f => f.id !== a.id);
      dropFigureImages(a);
      await new Promise(r => setTimeout(r, 400));
      const keys = (await dbKeys(STORE_IMAGES)).filter(k => /^(alt|neu|stamm|geteilt|gal_)/.test(k)).sort();
      return { keys, gal: galleryIndex().map(g => g.key + ':' + g.figs.length) };
    });
    expect(r.keys.join() === 'gal_ab,gal_b,geteilt', 'nur gemeinsame Bilder bleiben ' + JSON.stringify(r));
    expect(r.gal.join() === 'gal_ab:1,gal_b:1', 'Galerie angepasst ' + JSON.stringify(r));
  } finally { await ctx.close(); }
});
test('5.43: „leiser" und „nochmal" als Antwort auf ihre Frage sind kein Befehl an die App', async ({ browser, base }) => {
  const { ctx, page } = await newPage(browser, base, { noSpeech: true, settle: 300 });
  try {
    const r = await page.evaluate(async () => {
      const f = async (sie, ich) => { history.length = 0; history.push({ role: 'assistant', content: sie }); return await handsFree(ich); };
      return {
        antwort: [await f('Vera: Soll ich leiser sein?', 'Leiser.'), await f('Vera: Schön. Nochmal?', 'nochmal'), await f('Vera: Magst du es lauter oder leiser?', 'lauter bitte')],
        befehl: [await f('Vera: Schön hier.', 'leiser'), await f('Vera: Soll ich leiser sein?', 'Sprich leiser'), await f('Vera: Wie geht es dir?', 'lauter'), await f('Vera: War das zu laut? Egal. Magst du Wein?', 'lauter')],
      };
    });
    expect(r.antwort.every(x => x === false), 'geht als Antwort an sie ' + JSON.stringify(r));
    expect(r.befehl.every(x => x === true), 'bleibt ein Befehl ' + JSON.stringify(r));
  } finally { await ctx.close(); }
});
test('5.43: Video übersteht Funklöcher beim Warten und beim Herunterladen, echter Fehler bricht ab', async ({ browser, base }) => {
  const { ctx, page } = await newPage(browser, base, { noSpeech: true, settle: 300, store: { companion_apiKey_venice: 'test-attrappe' } });
  try {
    const r = await page.evaluate(async () => {
      const echtST = window.setTimeout; window.setTimeout = (f, ms, ...a) => echtST(f, ms === 5000 ? 5 : ms, ...a);
      writeImagePrompt = async () => 'Adult woman breathing.'; let abgelegt = 0; galleryAdd = async () => { abgelegt++; };
      const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json' } });
      const lauf = async folge => {
        let i = 0, dl = 0;
        window.fetch = async u => {
          u = String(u);
          if (/video\/queue/.test(u)) return J({ queue_id: 'q1' });
          if (/video\/retrieve/.test(u)) { const x = folge[Math.min(i++, folge.length - 1)]; if (x === 'weg') throw new TypeError('Failed to fetch'); return x; }
          if (/fertig\.mp4/.test(u)) { if (dl++ === 0) throw new TypeError('Failed to fetch'); return new Response(new Blob(['video'])); }
          return J({});
        };
        els.transcript.innerHTML = ''; await runSceneVideo('data:image/png;base64,AA==', '5s');
        return { video: !!els.transcript.querySelector('video'), text: els.transcript.textContent, dl };
      };
      const fertig = () => J({ status: 'COMPLETED', download_url: 'https://beispiel.invalid/fertig.mp4' });
      const gut = await lauf(['weg', J({}, 503), J({}, 429), new Response('<html>', { status: 200 }), J({ status: 'PROCESSING' }), fertig(), fertig(), fertig()]);
      const n = abgelegt, schlecht = await lauf([J({ error: 'nein' }, 400)]);
      return { gut, n, schlecht };
    });
    expect(r.gut.video && r.gut.dl === 2 && r.n === 1, 'Video kommt trotz Aussetzern an ' + JSON.stringify(r));
    expect(!r.schlecht.video && /fehlgeschlagen: 400/.test(r.schlecht.text), 'echte Ablehnung wird gemeldet ' + JSON.stringify(r));
  } finally { await ctx.close(); }
});
test('5.43: Empfang startet nicht von selbst, wenn du noch etwas sagst; „Stopp" beendet die Markenzeichen-Vorführung', async ({ browser, base }) => {
  const { ctx, page } = await newPage(browser, base, { noSpeech: true, settle: 300 });
  try {
    const r = await page.evaluate(async () => {
      const out = {};
      foyerSay = async () => {}; callProvider = () => new Promise(() => {});
      openFoyer(); foyer.busy = false;
      foyer.plan = { ids: ['x'], scene: '' }; let los = 0;
      foyer.goTimer = setTimeout(() => { los++; }, 300);
      foyerHear('nein, lieber jemand anderes');
      await new Promise(r => setTimeout(r, 500)); out.start = los; out.timer = foyer.goTimer;
      closeFoyer();
      const gespielt = []; inSession = () => true; playSigMoment = async c => { gespielt.push(c.name); };
      parseSigMotion = () => [{ ms: -2300 }];
      characters = [{ name: 'A', sigMotion: 'x' }, { name: 'B', sigMotion: 'x' }, { name: 'C', sigMotion: 'x' }];
      sigShowAll(); await new Promise(r => setTimeout(r, 50)); stopEverythingElse();
      await new Promise(r => setTimeout(r, 700)); out.stopp = gespielt.join();
      gespielt.length = 0; await sigShowAll(); out.ganz = gespielt.join();
      return out;
    });
    expect(r.start === 0 && !r.timer, 'Start abgeblasen ' + JSON.stringify(r));
    expect(r.stopp === 'A' && r.ganz === 'A,B,C', 'Stopp hält die Reihe an ' + JSON.stringify(r));
  } finally { await ctx.close(); }
});
test('5.43: Zwei Szenenbilder gleichzeitig nutzen beide die Porträt-Vorlage', async ({ browser, base }) => {
  const { ctx, page } = await newPage(browser, base, { noSpeech: true, settle: 300 });
  try {
    const r = await page.evaluate(async () => {
      importFigures('=== FIGUR ===\nName: Carla Probe\nGeschlecht: weiblich\nAussehen: 35 Jahre alt\n=== ENDE ===');
      const f = figureArchive.find(x => latestVersion(x).name === 'Carla Probe'); Object.assign(latestVersion(f), { imageKey: 'p', anchorKey: 'p' });
      let mit = 0, ohne = 0;
      makeSceneImage._promptOnly = async () => 'Adult woman by the window.';
      refUrl = async () => 'data:image/png;base64,AA==';
      editFromReference = async () => { mit++; await new Promise(r => setTimeout(r, 100)); return 'data:image/png;base64,AA=='; };
      makeSceneImageText = async () => { ohne++; return {}; }; galleryAdd = async () => {}; setPadImage = () => {};
      const cast = [characterFromVersion(f)];
      await Promise.all([makeSceneImage('Szene eins', cast), makeSceneImage('Szene zwei', cast)]);
      return { mit, ohne };
    });
    expect(r.mit === 2 && r.ohne === 0, 'beide mit Vorlage ' + JSON.stringify(r));
  } finally { await ctx.close(); }
});
test('5.44: Bilder früher gelöschter Figuren gehen weg - Lebende, Neues, Benutztes und Unklares bleiben', async ({ browser, base }) => {
  const { ctx, page } = await newPage(browser, base, { noSpeech: true, settle: 300 });
  try {
    const r = await page.evaluate(async () => {
      importFigures('=== FIGUR ===\nName: Dora Probe\nGeschlecht: weiblich\nAussehen: 35 Jahre alt\n=== ENDE ===');
      const id = figureArchive.find(f => latestVersion(f).name === 'Dora Probe').id, alt = Date.now() - 9 * 86400000, neu = Date.now() - 3600000, tot = 'fig_weg1_77';
      const K = { weg1: `img_${tot}_v2_${alt}`, weg2: `img_${tot}_r${alt}`, frisch: `img_${tot}_${neu}`, lebt: `img_${id}_v1_${alt}`, story: `img_${tot}_v3_${alt}`, unklar: `img_char_5_${alt}`, vom_anderen: `img_fig_fern_8_v1_${alt}`, pitch: 'pitch_x' };
      const B = new Blob(['x'], { type: 'image/jpeg' });
      for (const k of Object.values(K).concat('gal_1', 'gal_1_t', 'gal_2', 'gal_3', 'gal_4')) await dbPut(STORE_IMAGES, k, B);
      await dbPut(STORE_STORIES, 's1', { cast: [{ imageKey: K.story }] });
      saveGalleryIndex([{ key: 'gal_1', figs: [tot], t: alt }, { key: 'gal_2', figs: [tot, id], t: alt }, { key: 'gal_3', figs: [tot], t: neu }, { key: 'gal_4', figs: [id], t: alt }]);
      const da = async () => new Set(await dbKeys(STORE_IMAGES));
      // Abgleich an, aber noch nicht durch: nichts anfassen
      const on = syncOn; syncOn = () => true; sync.lastAt = 0; await leftoverTick(); const wartet = (await da()).has(K.weg1); syncOn = on;
      // Figur, die der Abgleich gerade erst in den Speicher geschrieben hat
      localStorage.setItem('companion_figureArchive', JSON.stringify(figureArchive.concat({ id: 'fig_fern_8', versions: [] })));
      const erg = await cleanDeletedFigureImages(), s = await da();
      const bleibt = Object.fromEntries(Object.entries(K).map(([n, k]) => [n, s.has(k)]));
      const gal = galleryIndex().map(g => g.key + ':' + g.figs.length).join(), files = ['gal_1', 'gal_1_t', 'gal_2', 'gal_3', 'gal_4'].map(k => +s.has(k)).join('');
      localStorage.setItem('companion_figureArchive', 'kaputt'); const leer = await cleanDeletedFigureImages();
      return { wartet, n: erg.n, bleibt, gal, files, leer };
    });
    expect(r.wartet, 'wartet auf den Abgleich');
    const b = r.bleibt;
    expect(!b.weg1 && !b.weg2 && r.n === 4, 'Bilder der gelöschten Figur sind weg ' + JSON.stringify(r));
    expect(b.frisch && b.lebt && b.story && b.unklar && b.vom_anderen && b.pitch, 'alles andere bleibt ' + JSON.stringify(b));
    expect(r.gal === 'gal_2:1,gal_3:1,gal_4:1' && r.files === '00111', 'Galerie stimmt ' + JSON.stringify(r));
    expect(r.leer.skipped, 'unlesbares Archiv: nichts löschen');
  } finally { await ctx.close(); }
});
test('5.45: kürzere Anweisung - aus bleibt alles gleich, an deutlich kürzer und nichts Wichtiges fehlt', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300 });
  try {
    const r = await page.evaluate(() => {
      device1.isConnected = () => true;
      characters = [{ name: 'Vera Lind', gender: 'weiblich', appearance: 'Frau, 34 Jahre', notes: 'ruhig, warm', traits: [] }, { name: 'Til', isUser: true, gender: 'männlich', appearance: 'Mann, 40', notes: '', traits: [] }];
      history.length = 0; history.push({ role: 'user', content: 'Hallo du.' }, { role: 'assistant', content: 'Vera Lind: Schön, dass du da bist.' }, { role: 'user', content: 'Mach bitte langsamer.' });
      const o = { std: shortPromptOn(), box: document.getElementById('shortPrompt').checked };
      const lang = buildEnsemblePrompt(false, false, false);
      const sp = document.getElementById('shortPrompt'); sp.checked = true; sp.onchange();
      const kurz = buildEnsemblePrompt(false, false, false);
      const story = inlineMotionBlock(); sp.checked = false; sp.onchange();
      o.gleich = buildEnsemblePrompt(false, false, false) === lang; o.voll = lang.includes(MOTION_PRIORITY) && lang.includes(vocabBlock('marker')) && lang.includes(SENSUAL_RULE);
      o.story = story.includes(MOTION_PRIORITY);
      o.lang = lang.length; o.kurz = kurz.length;
      o.muster = Object.keys(PATTERN_INFO).filter(k => !new RegExp('(^|[\\s;])' + k + '($|[ ;.])', 'm').test(shortVocab()));
      o.unbekannt = Object.keys(SHORT_PATTERNS).filter(k => !(k in PATTERN_INFO));
      const kern = [buildCastBlock().split('\n\n')[0], 'mindestens ' + MIN_AGE, castReminderBlock().trim(), userPriorityBlock(false).trim(), ensembleFormatBlock(), 'MARKER-DICHTE', '<<low-high@bpm art>>', allowedTexturesFor('d1').join('|')];
      o.fehlt = kern.filter(k => !k || !lang.includes(k) || !kurz.includes(k)).map(k => String(k).slice(0, 50));
      // Alles nach den Bewegungsregeln ist bis auf die drei getauschten Bausteine wortgleich
      o.ende = kurz.slice(-1500) === lang.slice(-1500);
      return o;
    });
    expect(!r.std && !r.box && r.gleich && r.voll, 'aus = unverändert: ' + JSON.stringify(r));
    expect(r.kurz < r.lang * 0.72 && r.lang - r.kurz > 7000, 'deutlich kürzer: ' + r.lang + ' → ' + r.kurz);
    expect(!r.fehlt.length && !r.muster.length && !r.unbekannt.length && r.ende && r.story, 'nichts Wichtiges fehlt: ' + JSON.stringify(r));
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.45: Bewegungen im Zeitraffer - kein Ruck im Langsamen, weicher Beginn bei Zittern und Wellen, Stöße nicht endlos gleich', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300 });
  try {
    const r = await page.evaluate(() => {
      const o = {}, rT = window.setTimeout, rC = window.clearTimeout, rD = Date.now; let now = rD(), id = 1e9; const q = new Map(), alt = window.motionHook; let rows = [];
      try {
        window.setTimeout = (f, ms) => { const i = id++; q.set(i, { at: now + Math.max(0, Math.round(ms || 0)), f }); return i; }; window.clearTimeout = i => { if (!q.delete(i)) rC(i); }; Date.now = () => now;
        const run = ms => { const end = now + ms; for (;;) { let bi = null, ba = Infinity; for (const [i, x] of q) if (x.at < ba) { ba = x.at; bi = i; } if (bi == null || ba > end) break; const x = q.get(bi); q.delete(bi); now = Math.max(now, ba); x.f(); } now = end; };
        window.motionHook = (l, pos, ms) => { if (/1/.test(l)) rows.push([pos, ms]); };
        const rec = (f, ms) => { device1.setMotion({ texture: 'stop' }); run(3000); rows = [[500, 1]]; f(); run(ms); return rows.map((x, i) => i ? Math.abs(x[0] - rows[i - 1][0]) / x[1] * 1000 : 0); };
        // Freie langsame Hübe: 30 Minuten je Tempo, kein Weg schneller als gut das Doppelte des Verlangten
        o.frei = [15, 25, 40].map(bpm => { const v = rec(() => device1.setMotion({ low: 0, high: 999, bpm, texture: 'smooth' }), 1800000); return Math.max(...v) / (900 * bpm / 30); });
        o.start = ['zittern_oben', 'zittern_unten', 'wellenhub', 'zitterhub', 'gestalt_nebel', 'gestalt_wasser'].map(n => [n, Math.round(Math.max(...rec(() => device1.runSequence(expandPattern(n, 'langsam')), 1000).slice(1, 3)))]);
        rec(() => device1.setMotion({ low: 100, high: 900, bpm: 80, texture: 'pulse' }), 240000);
        const z = rows.slice(1), unten = z.filter(x => x[0] < 500).map(x => x[0]); o.erste = new Set(unten.slice(0, 5)).size; o.tiefen = new Set(unten).size; o.oben = new Set(z.filter(x => x[0] > 500).map(x => x[0])).size;
        let s = 0, mx = 0; unten.forEach((p, i) => { s = i && p === unten[i - 1] ? s + 1 : 0; mx = Math.max(mx, s); }); o.serie = mx; o.n = unten.length;
        localStorage.setItem('companion_natural', '0'); rec(() => device1.setMotion({ low: 100, high: 900, bpm: 80, texture: 'pulse' }), 60000); o.aus = new Set(rows.slice(1).filter(x => x[0] < 500).map(x => x[0])).size; localStorage.removeItem('companion_natural');
        device1.setMotion({ texture: 'stop' }); run(2000);
      } finally { window.setTimeout = rT; window.clearTimeout = rC; Date.now = rD; window.motionHook = alt; }
      return o;
    });
    expect(r.frei.every(x => x > 0.5 && x < 1.7), 'Ruck im Langsamen: ' + r.frei.map(x => x.toFixed(2)));
    expect(r.start.every(x => x[1] < 1700), 'weicher Beginn: ' + JSON.stringify(r.start));
    expect(r.erste === 1 && r.tiefen > 5 && r.oben === 1 && r.serie < 120 && r.n > 250 && r.aus === 1, 'Stöße: ' + JSON.stringify(r));
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.46: Werkzeuge für alle Figuren - aufgeräumt, nichts abgeschnitten, Knöpfe tun etwas', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300 });
  page.on('dialog', d => d.dismiss().catch(() => {}));
  try {
    const r = await page.evaluate(() => {
      showFigures(); figToolsBox.open = true; const zu = !figRareBox.open; figRareBox.open = true;
      const ids = ['upgradeAllBtn', 'memCleanBtn', 'charMapBtn', 'relBtn', 'gapBtn', 'movesBtn', 'deriveAllBtn', 'portfolioAllBtn', 'samplesAllBtn'], el = i => document.getElementById(i);
      return { zu, fehlt: ids.filter(i => !el(i)), eng: ids.filter(i => el(i) && (el(i).scrollWidth > el(i).clientWidth + 1 || el(i).clientHeight < 40)), weg: ['reviseAllBtn', 'spreadVoicesBtn', 'sigAllBtn', 'sharpenAllBtn'].filter(el), ohne: ids.filter(i => i !== 'memCleanBtn' && !el(i).onclick), einzeln: typeof sharpenCharacter === 'function' && typeof freshSignature === 'function' && typeof spreadVoices === 'function' };
    });
    expect(r.zu && !r.fehlt.length && !r.eng.length && !r.weg.length && !r.ohne.length && r.einzeln, JSON.stringify(r));
    await page.evaluate(() => { document.getElementById('memCleanBtn').click(); }); expect(await page.evaluate(() => !!document.getElementById('memCleanModal')), 'Gedächtnis aufräumen öffnet nicht');
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.47: Alle auf aktuellen Stand - fertige neue Figur bleibt, neuere Regeln greifen, danach nichts mehr zu tun', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, venice: true, settle: 300 });
  try {
    const r = await page.evaluate(async () => {
      const o = { confirms: [], alerts: [], calls: [] }; window.confirm = t => { o.confirms.push(t); return true; }; window.alert = t => { o.alerts.push(t); };
      const kern = 'Motiv: Sie will verstehen.\nEigenheiten: summt; zählt Schritte.\nSprechweise: ruhig.\nVorlieben und Fetische: Langsamkeit.\nWie sie die Geschichte lenkt: Schritt für Schritt.\nInnere Spannung: Nähe und Freiheit.';
      const basis = { gender: 'weiblich', appearance: 'Art: Mensch\nAlter: 34 Jahre\nHaare: braun', styleExamples: 'Komm, setz dich zu mir.', voiceDescription: 'warm adult voice', image: 'data:image/png;base64,iVBORw0KGgo=', phantom: { a: 'b' }, signature: 'Sie legt ihm die Hand auf die Brust, wartet drei Atemzüge und sagt leise: Jetzt.', sigMotion: 'wiegen 300-800@30 12s | halten 1s', sigWords: '[{"t":0,"x":"Jetzt."}]', core: kern, isUser: false, isNarrator: false };
      const mk = (id, name, traits, x) => ({ id, versions: [Object.assign({ v: 1, name, traits, notes: 'Sie ist Ärztin und denkt gern lange nach, bevor sie etwas sagt. '.repeat(5).trim(), created: new Date().toISOString() }, basis, x)] });
      figureArchive = [mk('neu', 'Berta', ['a1'], {}), mk('alt', 'Cora', ['b1'], { image: '', notes: 'Haare: braun. ' + 'Sie ist Gärtnerin und mag Regen. '.repeat(40), core: 'Motiv: Sie will wachsen.\nEigenheiten: lacht viel.', sigMotion: 'zu 900 in 2s | halten 2s' }), mk('frei', 'Dora', ['c1'], { core: 'Eine freie Beschreibung ohne Zeilen, von Hand geschrieben.' })];
      relSet(figureArchive[0], figureArchive[1], { kind: 'Freundinnen', text: 'kennen sich', by: 'du' }); localStorage.removeItem('companion_gen'); localStorage.setItem('companion_genMigrated', '1'); localStorage.setItem('companion_relSuggestAt', String(Date.now()));
      saveIntroMap(Object.fromEntries([0, 2].map(i => [figureArchive[i].id, { tp: introTp(latestVersion(figureArchive[i])), fp: '', w: INTRO_FASSUNG, text: 'Ich bin da.' }])));
      const alt = JSON.stringify(figureArchive[0]), frei = JSON.stringify(figureArchive[2]), echt = callProvider;
      callProvider = async (p, sys) => { const k = /fehlen Zeilen/.test(sys) ? 'kern' : /Überarbeite NUR/.test(sys) ? 'regeln' : /Übersetze das Markenzeichen/.test(sys) ? 'bewegung' : /gesprochenes Profil/.test(sys) ? 'vorstellung' : 'anderes'; o.calls.push(k); if (k === 'vorstellung') { o.vor = o.vor || sys; return 'Meine Hände riechen fast immer nach Erde. ||| Mmh, setz dich zu mir. Ich bin Cora, und ich lasse mir gern Zeit.'; }
        return k === 'kern' ? '- Vorlieben und Fetische: Sie mag lange Abende und Geduld.\n**Wie sie die Geschichte lenkt:** Sie baut langsam auf und fragt nach.\nInnere Spannung: Sie will Halt und zugleich frei sein.' : k === 'regeln' ? JSON.stringify({ notes: 'Cora ist Gärtnerin, mag Regen und redet am liebsten mit den Händen in der Erde. Sie ist geduldig und direkt.' }) : k === 'bewegung' ? JSON.stringify({ geraet: 'wiegen 200-700@35 11s | stoßen 100-900@70 2s', worte: [{ bei: 0, text: 'Warte.' }] }) : '{}'; };
      const cv = document.createElement('canvas'); cv.width = cv.height = 20; portraitFromText = async () => { o.bilder = (o.bilder || 0) + 1; return cv.toDataURL('image/png'); };
      const btn = document.getElementById('upgradeAllBtn'), label = btn.textContent;
      await refreshAllFigures(btn); o.neuGleich = JSON.stringify(figureArchive[0]) === alt; o.freiGleich = JSON.stringify(figureArchive[2]) === frei;
      const c = latestVersion(figureArchive[1]); o.cora = { n: c.notes.length, text: c.notes === 'Sie ist Gärtnerin und mag Regen. '.repeat(40).trim(), core: c.core, sig: c.sigMotion, art: c.signature === basis.signature, versionen: figureArchive[1].versions.length, bild: !!(c.image && c.imageKey) };
      const vorher = o.calls.length; await refreshAllFigures(btn); o.zweiter = o.calls.length - vorher; o.zettel = !!document.querySelector('#rvSheet .rv-go');
      const n = latestVersion(figureArchive[2]); n.name = 'Berta'; await writeIntro(figureArchive[2]); const al = o.alerts.length; await refreshAllFigures(btn); o.wahl = o.alerts.length === al && /Name „Berta/.test((document.querySelector('#rvSheet .rv-list') || {}).textContent); o.label = btn.textContent === label; callProvider = echt;
      return o;
    });
    expect(r.neuGleich && r.freiGleich, 'fertige Figuren unverändert: ' + JSON.stringify(r));
    expect(r.confirms.length === 1 && /Cora/.test(r.confirms[0]) && !/Berta|Dora/.test(r.confirms[0]) && !/bunten Mix/.test(r.confirms[0]), 'Liste: ' + r.confirms);
    expect(/1 Figuren ohne Profilbild \(Cora\): 1 neue Bilder/.test(r.confirms[0]) && r.cora.bild && r.bilder === 1, 'Profilbild: ' + JSON.stringify([r.confirms, r.cora, r.bilder]));
    expect(r.cora.n > 1000 && r.cora.text && /1 Markenzeichen länger und natürlicher/.test(r.confirms[0]) && /1 ausführliche Vorstellungen/.test(r.confirms[0]) && /^Motiv: Sie will wachsen/.test(r.cora.core) && /Vorlieben und Fetische: Sie mag/.test(r.cora.core) && /Wie sie die Geschichte lenkt: Sie baut/.test(r.cora.core) && /Innere Spannung/.test(r.cora.core) && /stoßen/.test(r.cora.sig) && r.cora.art && r.cora.versionen > 1, 'Cora: ' + JSON.stringify(r.cora));
    expect(r.calls.slice(0, 3).sort().join() === 'bewegung,kern,vorstellung' && /Sie will wachsen/.test(r.vor) && /Innere Spannung/.test(r.vor) && r.zweiter === 0 && !r.zettel && r.wahl && /nichts zu tun/.test(r.alerts[r.alerts.length - 1]) && r.label, 'Aufrufe: ' + JSON.stringify([r.calls, r.zweiter, r.zettel, r.wahl, r.alerts]));
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.47: PIN-Fehlversuche überstehen Neuladen, Bewegung fragt einmal nach, Mitschnitt-Upload versucht es erneut', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300 });
  try {
    const falsch = () => page.evaluate(async () => { lock.entry = '9999'; await lockTry(); return [lock.fails, lock.until - Date.now()]; });
    await page.evaluate(async () => { await pinSave('1234'); safeSet('companion_pinLen', '4'); lockNow(); }); for (let i = 0; i < 5; i++) await falsch();
    await page.reload(); await page.waitForFunction(() => window.__appLoading === false, null, { timeout: 20000 });
    const p = await page.evaluate(async () => { const o = { f: lock.fails, w: lock.until - Date.now(), nurHier: SYNC_SKIP_RE.test('companion_pinFails') && !('companion_pinFails' in collectSettings()) && !!localStorage.getItem('companion_pinFails') }; lock.entry = '1234'; await lockTry(); o.zu = document.documentElement.classList.contains('locked');
      lock.until = 0; lock.fails = 40; lock.entry = '9999'; await lockTry(); o.max = lock.until - Date.now(); lock.until = 0; lock.entry = '1234'; await lockTry(); o.auf = !document.documentElement.classList.contains('locked'); o.rest = localStorage.getItem('companion_pinFails'); return o; });
    expect(p.nurHier && p.f === 5 && p.w > 15000 && p.w <= 30000 && p.zu && p.max <= 3600000 && p.max > 3500000 && p.auf && p.rest === null, 'PIN: ' + JSON.stringify(p));
    const r = await page.evaluate(async () => {
      const o = {}; let n = 0; const ask = L => { n = 0; return async () => { const x = L[n++]; if (x instanceof Error) throw x; return x; }; };
      o.gut = [await motionJson(ask(['[{"low":1}]']), () => true, 1), n]; o.zweit = [await motionJson(ask(['Leider nein', '[{"low":2}]']), () => true, 1), n];
      o.leer = [await motionJson(ask(['', '']), () => true, 1).catch(e => 'Fehler'), n]; o.netz = [await motionJson(ask([new Error('402'), '[1]']), () => true, 1).catch(e => e.message), n]; o.vorbei = [await motionJson(ask(['x', '[1]']), () => false, 1).catch(e => 'Fehler'), n];
      const sT = window.setTimeout, on = rpOn, pr = rpCheckPrivate, put = rpPut; const w = []; let ok = false, hoch = 0;
      rpOn = () => true; rpCheckPrivate = async () => {}; rpPut = async () => { if (!ok) throw new Error('Failed to fetch'); hoch++; }; window.setTimeout = (f, ms) => { if (f === ftbFullUpload) { w.push(ms); return 0; } return sT(f, ms); };
      const now = Date.now(); ftbFull.queue.push({ start: now - 60000, lastAt: now, rows: [[0, 100, 400, '', ''], [500, 900, 400, '', '']], marks: [] });
      for (let i = 0; i < 4; i++) await ftbFullUpload(); o.w = w.slice(); ok = true; window.dispatchEvent(new Event('online')); await new Promise(z => sT(z, 100)); o.hoch = hoch; o.q = ftbFull.queue.length;
      window.setTimeout = sT; rpOn = on; rpCheckPrivate = pr; rpPut = put; return o;
    });
    expect(r.gut[1] === 1 && r.zweit[0][0].low === 2 && r.zweit[1] === 2 && r.leer[0] === 'Fehler' && r.leer[1] === 2 && r.netz[0] === '402' && r.netz[1] === 1 && r.vorbei[1] === 1, 'Bewegung: ' + JSON.stringify(r));
    expect(r.w.join() === '60000,180000,600000' && r.hoch === 1 && r.q === 0, 'Upload: ' + JSON.stringify(r));
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.48: Neue Figuren bekommen ein Profilbild - Geschichte nach denselben Regeln, leere Vorlage erst beim Sichern, Fehler wird nachgeholt', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, venice: true, settle: 300 });
  try {
    const r = await page.evaluate(async () => {
      const o = {}, warte = async (f, ms) => { const t = Date.now(); while (!f() && Date.now() - t < (ms || 9000)) await new Promise(z => setTimeout(z, 40)); return !!f(); };
      const cv = document.createElement('canvas'); cv.width = 40; cv.height = 60; cv.getContext('2d').fillRect(0, 0, 40, 60); const bild = cv.toDataURL('image/png');
      const echt = [callProvider, portraitFromText, queuePortfolio, autoPhantom]; let kaputt = 0; const bilder = [], mappen = [], anweisung = []; let jung = 1;
      const fig = (name, x) => Object.assign({ name, gender: 'weiblich', appearance: 'Art: Mensch\\nAlter: 36 Jahre\\nHaare: rot', voiceDescription: 'adult voice', traits: [], notes: 'Sie ist Kapitänin und liebt den Wind.', styleExamples: 'Halt dich fest.' }, x);
      portraitFromText = async c => { bilder.push(c.name); if (kaputt) { kaputt--; throw new Error('500: weg'); } return bild; };
      queuePortfolio = id => { mappen.push(latestVersion(getFigure(id)).name); }; autoPhantom = async id => { latestVersion(getFigure(id)).phantom = { a: 'b' }; };
      callProvider = async (p, sys) => { if (/Du entwirfst eine Szene/.test(sys)) { anweisung.push(sys); const a = jung ? 'Alter: 17 Jahre' : 'Alter: 36 Jahre'; jung = 0; return JSON.stringify({ scene: 'Ein Hafen.', characters: [fig('Runa Test', { appearance: a }), fig('Mara Test'), { name: 'Ich', isUser: true, gender: 'maennlich', notes: 'ruhig' }] }); }
        if (/Ergänze NUR die fehlenden/.test(sys)) return JSON.stringify({ signature: 'Sie zieht ihn am Kragen zu sich und flüstert: Kurs halten, bis ich etwas anderes sage.', core: 'Motiv: Freiheit.' }); if (/Übersetze das Markenzeichen/.test(sys)) return JSON.stringify({ geraet: 'wiegen 200-700@35 4s | stoßen 100-900@70 2s', worte: [] }); return ''; };
      { const t = Date.now(); await warte(() => Date.now() - t > 1800 && !newFig.busy && !Object.keys(newFigList()).length); bilder.length = mappen.length = 0; }   // erst die Startfiguren fertig werden lassen
      const vor = new Set(figureArchive.map(f => f.id)), neu = n => { const f = figureArchive.find(x => !vor.has(x.id) && latestVersion(x).name === n); return f && latestVersion(f); };
      await draftSceneAndCast('venice', 'Hafen');
      const fertig = v => v && v.image && v.imageKey && v.core && v.sigMotion; await warte(() => fertig(neu('Runa Test')) && fertig(neu('Mara Test')) && mappen.length === 2);
      o.geschichte = ['Runa Test', 'Mara Test'].map(n => !!fertig(neu(n))); o.ich = !neu('Ich').image; o.besetzung = characters.filter(c => !c.isUser).every(c => c.image && c.core); o.versuche = anweisung.length; o.regeln = anweisung.every(a => a.includes(FIGURE_RULES)) && /PFLICHT/.test(anweisung[1]); o.mappen = mappen.slice().sort().join();
      o.warteliste = Object.keys(newFigList()).length; o.bilder = bilder.length; o.fassungen = figureArchive.filter(f => !vor.has(f.id)).every(f => f.versions.length === 1);
      // leere Vorlage: nichts, bis sie mit Inhalt gesichert ist
      els.newFigureBtn.click(); await warte(() => Object.values(newFigList()).some(x => x.leer)); o.leer = bilder.length === o.bilder; const c = editingChar; Object.assign(c, { name: 'Leni Test', appearance: 'Alter: 41 Jahre', notes: 'Sie ist Schmiedin.' }); storeCharacterVersion(c, false); newFigureSaved(c.figureId); await warte(() => fertig(neu('Leni Test'))); o.vorlage = !!fertig(neu('Leni Test')) && neu('Leni Test').notes === 'Sie ist Schmiedin.'; o.editor = !!editingChar.image;
      // beide Versuche scheitern -> bleibt auf der Liste, nächster Start holt es nach
      kaputt = 2; const f = addFigureToArchive(sanitizeSingleCharacter(fig('Ida Test'))); await warte(() => newFigList()[f.id] && latestVersion(f).sigMotion && !newFig.busy); o.ohne = !latestVersion(f).image && newFigList()[f.id].n === 1; newFig.seen.clear(); await newFigRun(); o.nachgeholt = !!latestVersion(f).image && !newFigList()[f.id];
      // Porträt nur in der Galerie -> wird ohne neues Bild übernommen, gleichzeitig nur einmal
      const n = bilder.length, h = { id: 'galtest', versions: [Object.assign({ v: 1 }, sanitizeSingleCharacter(fig('Gala Test')))] }; figureArchive.push(h); await galleryAdd(bild, 'image', ['galtest'], 'Portfolio · Porträt'); o.galerie = (await Promise.all([autoPortrait('galtest'), autoPortrait('galtest')])).join() + (bilder.length - n) + !!latestVersion(h).image; o.nochmal = await autoPortrait('galtest');
      [callProvider, portraitFromText, queuePortfolio, autoPhantom] = echt; return o;
    });
    expect(r.geschichte.join() === 'true,true' && r.ich && r.besetzung && r.bilder === 2 && r.mappen === 'Mara Test,Runa Test' && r.fassungen && r.warteliste === 0, 'Geschichte: ' + JSON.stringify(r));
    expect(r.versuche === 2 && r.regeln, 'Regeln: ' + JSON.stringify(r));
    expect(r.leer && r.vorlage && r.editor && r.ohne && r.nachgeholt, 'Vorlage/Nachholen: ' + JSON.stringify(r));
    expect(r.galerie === 'galerie,galerie0true' && r.nochmal === 'da', 'Galerie: ' + JSON.stringify(r));
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.51: Lücken füllen - findet unbesetzte Bereiche, erstellt nur die gewählten, vollständig eingerichtet und erwachsen', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, venice: true, settle: 300 });
  try {
    const r = await page.evaluate(async () => {
      const o = { sys: [] }, warte = async f => { for (let i = 0; i < 100 && !f(); i++) await new Promise(z => setTimeout(z, 40)); return !!f(); };
      const K = Object.keys(CM_DIMS), D = Array.from({ length: 8 }, (_, i) => ({ d: Object.fromEntries(K.map((k, n) => [k, 0.6 - ((i + n) % 3) * 0.1])) })), p = gapProfiles(D, 4);
      o.fern = p.every(x => Math.min(...D.map(d => cmDist(d, x))) > 1.5) && cmDist(p[0], p[1]) > 1 && p.every(x => x.text && x.kurz);
      figureArchive = ['Anna', 'Berta', 'Clara'].map((name, i) => ({ id: 'f' + i, versions: [{ v: 1, name, gender: 'weiblich', appearance: 'Art: Mensch', notes: 'Sie ist erwachsen und kocht gern.', traits: [], core: 'Motiv: x' + i }] }));
      rateFigures = async () => 0; const ein = []; queueNewFigure = id => ein.push(id);
      const L = (bereich, idee, x) => Object.assign({ bereich, art: 'Vorliebe', warum: 'Das fehlt bisher.', idee }, x), lang = ' Sie lebt am Meer, repariert Boote und lacht viel dabei.';
      callProvider = async (pr, sys) => { o.sys.push(sys); if (/blinde Flecken/.test(sys)) return JSON.stringify({ abgedeckt: [{ bereich: 'Köchinnen', namen: ['Anna', 'Niemand'] }], luecken: [L('Handwerk', 'Eine Bootsbauerin mit ruhigen Händen.' + lang), L('Bühne', 'Eine Zauberkünstlerin.' + lang), L('handwerk', 'Doppelt.' + lang), L('Zu jung', 'Eine 17 Jahre alte Seglerin.' + lang), L('Nacht', 'Eine Sternwartin.' + lang, { art: 'Quatsch' }), L('Leer', '')] });
        const name = /gibt es schon - nimm/.test(sys) ? 'Runa' : /Bootsbauerin/.test(sys) ? 'Anna' : 'Zoe'; return JSON.stringify({ name, gender: 'weiblich', appearance: 'Art: Mensch, Frau\nAlter: 34 Jahre', traits: [], notes: 'Sie ist erwachsen und mag klare Worte.', styleExamples: 'Na dann.', voiceDescription: 'adult', temperature: 0.8 }); };
      document.getElementById('gapBtn').onclick(); await warte(() => document.querySelector('.gap-go')); const box = document.querySelector('.gap-box');
      o.titel = gap.res.lücken.map(x => x.bereich + ':' + x.art).join(); o.voll = gap.res.abgedeckt[0].namen.join(); o.knopf = box.querySelector('.gap-go').textContent;
      const cb = box.querySelectorAll('input[data-i]'); cb[2].checked = false; cb[2].onchange(); o.knopf2 = box.querySelector('.gap-go').textContent;
      await box.querySelector('.gap-go').onclick(); o.namen = figureArchive.map(f => latestVersion(f).name).join(); await warte(() => ein.length === 2); o.ein = ein.length; o.fertig = [cb[0].disabled, cb[1].disabled, cb[2].disabled].join(); o.regeln = /Bühne \(Vorliebe\)/.test(o.sys[o.sys.length - 1]);
      return o;
    });
    expect(r.fern, 'gerechnete Lücken liegen zu nah'); expect(r.titel === 'Handwerk:Vorliebe,Bühne:Vorliebe,Nacht:Charakter' && r.voll === 'Anna', 'Lücken: ' + JSON.stringify([r.titel, r.voll]));
    expect(r.knopf === '3 Figuren erstellen' && r.knopf2 === '2 Figuren erstellen' && r.namen === 'Anna,Berta,Clara,Runa,Zoe' && r.ein === 2 && r.fertig === 'true,true,false' && r.regeln, 'Erstellen: ' + JSON.stringify(Object.assign(r, { sys: 0 })));
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.50: Karten des Abends - jede Karte andere Figuren und anderes Thema, falsche Besetzung wird neu gemacht', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, venice: true, settle: 300 });
  try {
    const r = await page.evaluate(async () => {
      const o = { sys: [] }, N = ['Sarah', 'Anna', 'Berta', 'Clara', 'Dana', 'Eva', 'Fina', 'Gesa', 'Hedi', 'Inga', 'Jule', 'Kira']; renderPitches = () => {};
      figureArchive = N.map((name, i) => ({ id: 'f' + i, versions: [{ v: 1, name, gender: 'weiblich', appearance: 'Art: Mensch\nAlter: 34 Jahre', notes: 'Sie ist erwachsen.', traits: [], core: 'Motiv: x' + i }] }));
      ['Anna', 'Berta', 'Clara'].forEach((n, i) => relSet(figureArchive[0], figureArchive[i + 1], { kind: 'Rivalinnen', text: 'x', by: 'du' }));   // Sarah hat zu allen eine Beziehung
      localStorage.removeItem('companion_pitches'); localStorage.removeItem('companion_pitchCast'); localStorage.removeItem('companion_pitchThemes');
      // Auslosung allein: 60 Runden je drei Karten
      o.doppelt = 0; o.arten = 0; o.stimmung = 0; let deck = [], seen = {}, max = 0; const zahl = {};
      for (let k = 0; k < 60; k++) { const p = pitchPlan(3, surprisePool(), deck, seen), all = p.flatMap(s => s.names); if (new Set(all).size !== all.length) o.doppelt++; if (new Set(p.map(s => s.mix.kind)).size < 3) o.arten++; if (new Set(p.map(s => s.mix.mood)).size < 3) o.stimmung++; all.forEach(n => { zahl[n] = (zahl[n] || 0) + 1; seen[n] = (seen[n] || 0) + 1; }); Object.keys(seen).forEach(n => seen[n] *= 0.85); deck = p.map(s => ({ cast: s.names })).concat(deck).slice(0, 30); }
      o.zahl = [Math.min(...N.map(n => zahl[n] || 0)), Math.max(...N.map(n => zahl[n] || 0))];
      o.einzeln = 0; let vor = []; deck = []; for (let k = 0; k < 30; k++) { const s = pitchPlan(1, surprisePool(), deck, {})[0]; if (s.names.some(n => vor.includes(n))) o.einzeln++; vor = s.names; deck.unshift({ cast: s.names }); }
      o.themen = (() => { const w = []; for (let k = 0; k < 5; k++) { const m = pitchMix(3); m.forEach(x => w.push(x.world)); safeSet('companion_pitchThemes', JSON.stringify(pitchUsed().concat(m.flatMap(x => [x.world, x.game, x.twist, x.mood])))); } localStorage.removeItem('companion_pitchThemes'); return new Set(w).size; })();
      // Die KI will dreimal Sarah
      const echt = callProvider; let n = 0;
      const soll = sys => [...sys.matchAll(/Karte \d+: Besetzung: (.+?) \(genau/g)].map(m => m[1].split(' und '));
      callProvider = async (p, sys) => { o.sys.push(sys); n++; const S = soll(sys); return JSON.stringify({ cards: S.map((c, i) => ({ title: 'T' + n + i, teaser: 't', cast: n === 1 && i ? ['Sarah'] : c, scene: 'Szene ' + n + i })) }); };
      const P = await makePitches(3); o.n = n; o.cards = P.cards.map(c => c.cast); o.offen = soll(o.sys[1] || '').length; o.gemerkt = pitchUsed().length;
      o.gleich = [pitchSame('Der Leuchtturm steht im Sturm, Wellen schlagen gegen Mauern, Lampen flackern, Treppen knarren überall', 'Der Leuchtturm steht im Sturm, Wellen schlagen gegen Mauern, Lampen flackern, Treppen knarren leise') > 0.5, pitchSame('Der Leuchtturm steht im Sturm, Wellen schlagen gegen Mauern, Lampen flackern, Treppen knarren', 'Zwischen seltenen Blüten im Gewächshaus tropft warmes Wasser, Scheiben beschlagen, Moospolster duften') > 0.5];
      callProvider = echt; return o;
    });
    expect(r.doppelt === 0 && r.arten === 0 && r.stimmung === 0 && r.einzeln === 0 && r.themen >= 14, 'Auslosung: ' + JSON.stringify(r));
    expect(r.zahl[0] >= 20 && r.zahl[1] <= 40, 'gerecht verteilt: ' + r.zahl);
    const alle = r.cards.flat(); expect(r.cards.length === 3 && new Set(alle).size === alle.length && r.n === 2 && r.offen >= 1 && r.offen < 3 && r.gemerkt === 12, 'Karten: ' + JSON.stringify([r.cards, r.n, r.offen, r.gemerkt]));
    expect(r.gleich[0] && !r.gleich[1], 'Ähnlichkeit: ' + r.gleich); expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.57: Markenzeichen und Worte passen zusammen - an der Kommentarstelle beginnt die Runde von vorn', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, venice: true, settle: 300 });
  try {
    const r = await page.evaluate(async () => {
      const o = {}, warte = ms => new Promise(z => setTimeout(z, ms)), S = [{ type: 'move', to: 900, ms: 2000 }, { type: 'hold', ms: 1000 }, { type: 'osc', low: 100, high: 300, bpm: 60, texture: 'smooth', ms: 3000 }];
      o.ab = [0, 1500, 2000, 2900, 4500].map(p => sigAb(S, p).map(x => x.type[0] + x.ms).join('+')).join(' ');
      const v = { name: 'Uta', sigMotion: 'wiegen 200-800@30 2s | halten 1s', notes: 'x', signature: 'y'.repeat(50), core: 'z', emotional: true }; const lauf = []; let t0 = Date.now(); device1.isConnected = () => true;
      device1.runSequence = s => lauf.push([Date.now() - t0, s.length, s.slice(0, 2).map(x => x.type + (x.ms || '')).join('+')]);
      await playSigMoment(v, 'u', { quiet: true, noWords: true, endlos: true, bis: 1400 }); await warte(1700); o.lauf = lauf.slice(); stopSigMoment(true); lauf.length = 0;
      await playSigMoment(v, 'u', { quiet: true, noWords: true, endlos: true, bis: 0 }); o.null0 = lauf.length === 1 && /^osc2000/.test(lauf[0][2]); lauf.length = 0;
      await playSigMoment(v, 'u', { quiet: true, noWords: true, endlos: true, bis: 700 }); endSigMoment(); lauf.length = 0; await warte(1000); o.nachEnde = lauf.filter(x => x[1] > 1).length; stopSigMoment(true);   // ausgeredet, bevor die Marke kam: nicht neu anfangen
      // erst mit der Stimme, nicht schon beim Erzeugen
      lauf.length = 0; const a = new EventTarget(); a.duration = 10; a.currentTime = 0; const T = 'x'.repeat(50) + '|||' + 'y'.repeat(50); introMotion(v, 'u', introSeq, T, a); await warte(50); const vor = lauf.length, g = []; const ps = playSigMoment; playSigMoment = async (x, i, p) => { g.push(Math.round(p.bis / 100)); };
      a.dispatchEvent(new Event('playing')); a.dispatchEvent(new Event('playing')); const b = new EventTarget(); b.duration = 10; b.currentTime = 5; introMotion(v, 'u', introSeq, T, b, true); b.dispatchEvent(new Event('playing')); playSigMoment = ps; o.start = [vor, ...g].join();
      o.laut = introParts('aaaaaaaaaa ||| [seufzt] bbbbbbbbb').frac < 0.4; const q = buildIntroRequest(v); o.plan = /Runde dauert 3 s/.test(q) && /beginnt die Runde wieder bei 0 s/.test(q); return o;
    });
    expect(/^m2000\+h1000\+o3000 m800\+h1000\+o3000 h1000\+o3000 o3000 o1500$/.test(r.ab), 'Einstieg: ' + r.ab);
    expect(r.lauf.length === 2 && r.lauf[0][2] === 'osc400+hold1000' && Math.abs(r.lauf[1][0] - 1400) < 150 && r.lauf[1][2] === 'osc2000+hold1000', 'Marke: ' + JSON.stringify(r.lauf));
    expect(r.null0 && r.nachEnde === 0 && r.start === '0,50,0' && r.laut && r.plan, 'Start: ' + JSON.stringify(r)); expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.59: Sprecherwechsel - die nächste setzt kurz nach dem letzten Wort ein, nie davor; gestoppt ist gestoppt', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, venice: true, settle: 300, store: { companion_ttsSource: 'elevenlabs', companion_elevenKey: 'test-attrappe' } });
  try {
    await page.mouse.click(5, 5);
    const r = await page.evaluate(async () => {
      const o = {}, warte = ms => new Promise(z => setTimeout(z, ms));
      // Aufnahme: ton Sekunden Klang, danach stille Sekunden Ruhe
      const wav = (ton, stille) => { const R = 22050, n = Math.round(R * (ton + stille)), b = new ArrayBuffer(44 + n * 2), v = new DataView(b), w = (p, s) => [...s].forEach((c, i) => v.setUint8(p + i, c.charCodeAt(0)));
        w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, R, true); v.setUint32(28, R * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
        for (let i = 0; i < R * ton; i++) v.setInt16(44 + i * 2, Math.sin(i / 12) * 9000, true); return URL.createObjectURL(new Blob([b], { type: 'audio/wav' })); };
      o.stille = Math.abs(await clipTail(wav(1, 0.8)) - 800) < 60 && await clipTail(wav(1, 0)) < 60;
      const N = ['Uta', 'Wilma']; characters = N.map(n => ({ name: n, figureId: n }));
      let ton = 1.6, ruhe = 0.9; fetchElevenAudio = async () => wav(ton, ruhe); const start = [], pn = playElevenUrlNow; playElevenUrlNow = (u, f, ...x) => pn(u, () => { start.push(performance.now()); if (f) f(); }, ...x);
      const satz = 'Das ist ein ganz normaler, vollständiger Satz ohne Eile.', Z = (r, t) => ({ role: r, text: t || satz });
      const abstand = async (L, zuf) => { start.length = 0; overlapFor.lastAt = 0; const m = Math.random; if (zuf != null) Math.random = () => zuf; try { await speakLines(L, () => true); } finally { Math.random = m; } return start.slice(1).map((x, i) => Math.round(x - start[i])); };
      o.wechsel = await abstand([Z('Uta'), Z('Wilma')], 0); o.gleiche = await abstand([Z('Uta'), Z('Uta')]); 
      const iP = introPhase; introPhase = () => false; safeSet('companion_spatial', 'true'); o.an = overlapOn(); o.satz = overlapFor(Z('Uta'), Z('Wilma')); o.einwurf = await abstand([Z('Uta'), Z('Wilma', 'Oh ja, genau.')], 0); introPhase = iP;
      let k = 0; start.length = 0; const p = speakLines([Z('Uta'), Z('Wilma')], () => k === 0); await warte(700); k = 1; interruptPlayback(); await p; await warte(1500); o.stopp = start.length;
      return o;
    });
    expect(r.stille, 'Stille messen'); expect(r.wechsel[0] > 1640 && r.wechsel[0] < 2100, 'Wechsel nach ' + r.wechsel); expect(r.gleiche[0] > 2350, 'Gleiche Stimme: ' + r.gleiche);
    expect(r.an && r.satz === 0 && r.einwurf[0] > 1150 && r.einwurf[0] < 1600, 'Einwurf: ' + JSON.stringify(r)); expect(r.stopp === 1, 'Nach Stopp: ' + r.stopp); expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.59: Gelernte Bewegungen einzeln, benennen macht sie abrufbar; Ablauf und eigene Aufnahmen stehen in den Anweisungen', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, venice: true, settle: 300 });
  try {
    const r = await page.evaluate(async () => {
      const o = {}, zug = (lo, hi, ms, n) => Array.from({ length: n || 10 }, (_, i) => [i % 2 ? hi : lo, ms]), mk = (t, k, s) => ({ t, kind: k, strokes: s, stats: lmStats(s), weight: 1 });
      lmSave([mk(1000, 'fire', zug(100, 900, 500)), mk(2000, 'up', zug(600, 900, 250))]);
      figureArchive = [{ id: 'u1', versions: [{ v: 1, name: 'Uta Test' }] }]; fmSave({ u1: { moves: [{ t: 1, st: { low: 100, high: 500, bpm: 60, texture: 'sine' }, w: 3, n: 2 }], fresh: 0 } });
      openMoves('gelernt'); const v = () => document.getElementById('mvView'), namen = () => mvItems().map(x => x.name).join('|'); o.anzahl = mvItems().length; o.fig = /💃 Uta/.test(namen()) && /🎞 reiten/.test(namen()); o.erste = mvItems()[0].id;
      window.prompt = () => 'Sanfter Übergang!'; v().querySelector('.mv-name').click(); o.name = Object.keys(PATTERN_INFO).filter(k => /^gelernt/.test(k)).join(); o.ruf = v().innerText.includes('gelernt_sanfter_uebergang');
      const s = expandPattern('gelernt_sanfter_übergang', 'mittel'); o.genau = s.filter(x => x.type === 'move').every(x => x.to >= 600); o.marker = !!parseMotionStep && !!parseMotionStep('muster gelernt_sanfter_uebergang schnell'); o.muster = (mv.tab = 'muster', mvItems().some(x => /^gelernt/.test(x.id))); mv.tab = 'gelernt'; mvRender();
      window.confirm = () => true; v().querySelector('.mv-del').click(); o.weg = lmLoad().length === 1 && !Object.keys(PATTERN_INFO).some(k => /^gelernt_/.test(k)); closeMoves();
      lmSave([Object.assign(mk(1, 'up', zug(1, 900, 300)), { name: 'Alt' })].concat(Array.from({ length: 34 }, (_, i) => mk(10 + i, 'up', zug(1, 900, 300))))); o.bleibt = lmLoad().length === 30 && lmLoad()[0].name === 'Alt';
      o.ablauf = [vocabBlock('json'), shortVocab()].every(x => x.includes('SO LÄUFT ES BEI MENSCHEN AB')) && Object.values(BODY).every(b => b.lauf);
      // Mitschnitt: am Anfang langsam und kurz, am Ende schnell und lang; Fahrten in zwei Teilen
      const rows = []; let t = 0; [[600, 300], [400, 500], [250, 800]].forEach(([ms, hub]) => { const e = t + 30000; let up = false; while (t < e) { for (const f of [0.5, 1]) { rows.push([t, Math.round(up ? 50 + hub * f : 50 + hub * (1 - f)), ms / 2]); t += ms / 2; } up = !up; } });
      o.kurs = flCourse([{ art: 'mund', rows }]); localStorage.setItem('companion_flCourse', JSON.stringify(o.kurs)); Object.assign(bodyNow, { key: 'mund', at: Date.now(), conv: bodyConv() }); o.hint = bodyHint();
      return o;
    });
    expect(r.anzahl >= 8 && r.fig && r.erste === 'lm2000', 'Liste: ' + JSON.stringify(r)); expect(r.name.includes('gelernt_sanfter_uebergang') && r.ruf && r.genau && r.marker && !r.muster, 'Name: ' + JSON.stringify(r)); expect(r.weg && r.bleibt, 'Löschen/Behalten');
    const k = r.kurs.mund.v; expect(Math.abs(k[0][0] - 50) < 5 && Math.abs(k[2][0] - 120) < 10 && Math.abs(k[0][1] - 300) < 20 && Math.abs(k[2][1] - 800) < 30, 'Verlauf: ' + JSON.stringify(k));
    expect(r.ablauf && /Üblicher Ablauf: oben beginnen.*In Tils eigenen Aufnahmen dazu \(1\): Anfang etwa/.test(r.hint), 'Anweisung: ' + r.hint); expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.59: Voller Speicher - Platz schaffen, Besetzung bleibt vollständig, Bilder schrumpfen nur mit Original', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, venice: true, settle: 300 });
  try {
    const r = await page.evaluate(async () => {
      const o = {}, bild = (w, k) => { const c = document.createElement('canvas'); c.width = w; c.height = w * 1.4; const g = c.getContext('2d'), d = g.createImageData(w, w * 1.4); for (let i = 0; i < d.data.length; i++) d.data[i] = i % 4 === 3 ? 255 : (i * k * 7919) % 256; g.putImageData(d, 0, 0); return c.toDataURL('image/jpeg', 0.9); };
      const B = bild(384, 3); figureArchive = []; activeCastMode = 'live';
      for (let i = 0; i < 8; i++) { const mk = (v, key) => ({ v, name: 'Figur' + i, gender: 'weiblich', traits: [], image: B, imageKey: key }); figureArchive.push({ id: 'f' + i, versions: [mk(1, 'alt' + i), mk(2, i === 7 ? 'fehlt' : 'neu' + i)] }); await dbPut(STORE_IMAGES, 'alt' + i, new Blob([new Uint8Array(30000)])); await dbPut(STORE_IMAGES, 'neu' + i, new Blob([new Uint8Array(30000)])); }
      saveArchive(); characters = [0, 1, 2].map(i => characterFromVersion(figureArchive[i])); localStorage.setItem('companion_characters', JSON.stringify(characters)); saveCharacters();
      o.ohneBild = !/data:image/.test(localStorage.getItem('companion_characters')); loadCharacters(); castFill(characters); o.gefuellt = characters.length === 3 && characters.every(c => c.image === B);
      // Bis zum Rand füllen
      const fill = () => { let n = 1 << 20, s = localStorage.getItem('zz_fuell') || ''; while (n > 64) { try { localStorage.setItem('zz_fuell', s + 'x'.repeat(n)); s += 'x'.repeat(n); } catch (e) { n >>= 1; } } };
      thumbSafe = new Set(await dbKeys(STORE_IMAGES)); shrinking = true; fill();
      characters.push(characterFromVersion(figureArchive[3])); let fehler = ''; try { saveCharacters(); } catch (e) { fehler = e.message; }
      o.vier = !fehler && JSON.parse(localStorage.getItem('companion_characters')).length === 4; o.altWeg = figureArchive.every(f => !f.versions[0].image && f.versions[1].image);
      fill(); try { o.beiwerk = safeSet('companion_phrases', 'y'.repeat(5000)) === false; } catch (e) { o.beiwerk = e.message; } try { safeSet('companion_wichtig', 'y'.repeat(5000)); o.wichtig = false; } catch (e) { o.wichtig = /Speicher voll/.test(e.message); }
      localStorage.setItem('zz_fuell', 'x'.repeat(4.05 * 1048576)); shrinking = false; const vor = localStorageBytes(); await storageShrink(); o.kleiner = localStorageBytes() < vor - 100000; o.nurMitOriginal = figureArchive[7].versions[1].image === B && figureArchive[0].versions[1].image.length < B.length * 0.6 && characters[0].image === figureArchive[0].versions[1].image; localStorage.removeItem('zz_fuell');
      return o;
    });
    expect(Object.values(r).every(x => x === true), 'Speicher: ' + JSON.stringify(r)); expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.59: Eine Stimme liest nie für alle - Abwesende kommen dazu, alte Szene fällt weg, abgeschaltete Stimme wird ersetzt', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, venice: true, settle: 300, store: { companion_ttsSource: 'elevenlabs', companion_elevenKey: 'test-attrappe' } });
  try {
    const r = await page.evaluate(async () => {
      const o = {}, mk = (id, name, x) => ({ id, versions: [Object.assign({ v: 1, name, gender: 'weiblich', traits: [], notes: 'Sie ist erwachsen.', elevenVoice: 'st' + id }, x)] });
      figureArchive = [mk('a', 'Carla'), mk('b', 'Marivel'), mk('c', 'Felurian'), mk('d', 'Sommer')]; const setz = () => { characters = [characterFromVersion(figureArchive[0])]; currentMode = 'live'; };
      setz(); const T = 'Marivel: Hallo Til!\nFelurian: Hey, wie geht es dir?\nMarivel: Gut siehst du aus.'; o.rollen = parseEnsembleText(T).map(x => x.role).join(); o.dabei = characters.map(c => c.name).join();
      setz(); o.gemischt = parseEnsembleText('Carla: Hallo Til!\nMarivel: Hey.').map(x => x.role).join(); setz(); currentMode = 'story'; o.namenlos = parseEnsembleText('Marivel: Hallo du!').map(x => x.text).join('|') + '|' + characters.length; currentMode = 'live';
      o.szene = [sceneStrangers('Marivel steigt aus dem Wasser, Felurian wartet am Ufer.'), sceneStrangers('Carla und Marivel sitzen am Ufer.'), sceneStrangers('Ein Abend im Sommer am See.')].join('|');
      // Stimme abgeschaltet: nur diese Figur wechselt, das Modell bleibt
      elevenVoiceCache = [{ voice_id: 'stb', name: 'Weg', labels: { gender: 'female' } }, { voice_id: 'neu', name: 'Neu - warm', labels: { gender: 'female' } }]; const modell = elevenModelFor(true), m = "Voice 'stb' has been disabled by the owner.";
      o.ersetzt = [convFailed(modell, 403, m, 'stb'), convFailed(modell, 403, m, 'stb'), latestVersion(figureArchive[1]).elevenVoice, latestVersion(figureArchive[0]).elevenVoice, elevenModelFor(true) === modell].join();
      o.pool = voicePool(latestVersion(figureArchive[1])).map(x => x.voice_id).join(); let n = 0; while (convFailed(modell, 403, m, 'stb') && n < 50) n++; o.endlich = n < 50;
      const vorher = elevenModelFor(true); o.modellfehler = convFailed(vorher, 403, 'Model not available on your plan', 'sta') === true && elevenModelFor(true) !== vorher;
      // Venice: Inhalt abgelehnt gilt nur für diese Anfrage
      const f = window.fetch, gesehen = []; let art = 'Your prompt violates the content policy of Venice.ai or the model provider'; const M = Object.keys(VENICE_SUCCESSOR).find(k => VENICE_SUCCESSOR[k] && !veniceSwapped[k]);
      window.fetch = async (u, x) => { const mo = JSON.parse(x.body).model; gesehen.push(mo === M ? 'eins' : 'zwei'); return mo === M ? new Response(JSON.stringify({ error: art }), { status: 422 }) : new Response(JSON.stringify({ choices: [{ message: { content: 'gut' } }] }), { headers: { 'content-type': 'application/json' } }); };
      const ruf = () => callOpenAiCompatible('x', 'https://api.venice.ai/api/v1/chat/completions', 'companion_apiKey_venice', 'companion_model_venice', M, {}, [{ role: 'user', content: 'x' }], 0.5, 100, M, 5000, 'chat');
      await ruf(); await ruf(); o.inhalt = gesehen.join(); gesehen.length = 0; art = 'model not found'; await ruf(); await ruf(); o.weg = gesehen.join(); delete veniceSwapped[M]; window.fetch = f;
      return o;
    });
    expect(r.rollen === 'Marivel,Felurian,Marivel' && r.dabei === 'Carla,Marivel,Felurian', 'Dazuholen: ' + JSON.stringify(r)); expect(r.gemischt === 'Carla' && r.namenlos === 'Hallo du!|1', 'Gemischt: ' + JSON.stringify([r.gemischt, r.namenlos]));
    expect(r.szene === 'Marivel, Felurian||', 'Szene: ' + r.szene); expect(r.ersetzt === 'true,true,neu,sta,true' && r.pool === 'neu' && r.endlich && r.modellfehler, 'Stimme: ' + JSON.stringify(r));
    expect(r.inhalt === 'eins,zwei,eins,zwei' && r.weg === 'eins,zwei,zwei', 'Venice: ' + r.inhalt + ' / ' + r.weg); expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.55: Bericht - Durchwischen steht drin, Unvertontes wird neu geschrieben, keine Fehlalarme ohne Gespräch', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, venice: true, settle: 300 });
  try {
    const r = await page.evaluate(async () => {
      const o = {}, warte = ms => new Promise(z => setTimeout(z, ms));
      const mk = (id, name) => ({ id, versions: [{ v: 1, name, gender: 'weiblich', appearance: 'Art: Mensch', notes: 'Sie ist erwachsen.', traits: [], core: 'x', signature: 'y'.repeat(50), sigMotion: 'wiegen 200-800@30 2s | halten 1s' }] });
      figureArchive = ['Uta', 'Wilma', 'Zita'].map((n, i) => mk('u' + i, n)); localStorage.setItem('companion_ttsSource', 'browser');
      const [a, b, c] = figureArchive, tp = f => introTp(latestVersion(f)), fp = f => introFingerprint(latestVersion(f)), T = 'Ich bin da und erzähle dir etwas. ||| Mmh, bleib noch ein wenig hier bei mir.';
      saveIntroMap({ u0: { fp: '', tp: tp(a), text: T }, u1: { fp: fp(b), tp: tp(b), text: T }, u2: { fp: '', tp: tp(c), w: INTRO_FASSUNG, text: T } }); o.alt = figureArchive.map(introStale).map(Number).join('');
      let n = 0; const it = introText; introText = async () => { n++; throw new Error('weg'); }; o.netz = (await introReady(latestVersion(a), 'u0')).text === T && n === 1;   // Neuschreiben ging nicht: alter Text statt Stille
      introText = async () => { n++; return T + ' Neu.'; }; saveIntroMap({ u0: { fp: '', tp: tp(a), text: T } }); await writeIntro(a); o.danach = introStale(a); introText = it;
      { const cp = callProvider, S = 'Ich erzähle dir ein wenig von mir und meinem Tag. ', sys = []; const lauf = async (...L) => { sys.length = 0; callProvider = async (p, s) => { sys.push(s); return L[sys.length - 1]; }; const t = await introText(latestVersion(a)); return [t.length, sys.length, t.includes('|||')].join(); };
        const kurz = S.repeat(8) + '||| ' + S.repeat(6), lang = S.repeat(14) + '||| ' + S.repeat(14); o.lang = [await lauf(kurz), await lauf(lang, kurz), (await lauf(lang, lang)).replace(/^\d+/, x => x <= 1000 ? 'ok' : x)].join(' '); o.soll = kurz.trim().length; o.vorgabe = /600 bis 800 Zeichen/.test(sys[0]) && /Höchstens 800/.test(sys[1]); callProvider = cp; }
      device1.isConnected = () => false; let reden = 1500; speakWithBrowser = async () => { await warte(reden); }; saveIntroMap({ u0: { fp: fp(a), tp: tp(a), text: T }, u1: { fp: fp(b), tp: tp(b), text: T } });
      const z = () => sessionLog.filter(e => /^Durchwischen:/.test(e.text || '')).map(e => e.text); swv.on = true; sw.pairMode = false; await openSwipe(); await warte(100); sw.list = figureArchive.slice(0, 2); sw.i = 0; await renderSwipe(); await warte(1900);
      reden = 9000; sw.i = 1; await renderSwipe(); await warte(1500); swvStop(); await renderSwipe(); await warte(300); swvStop(); o.z = z(); els.swipeView.style.display = 'none';
      const leer = '# x\n[00:02.6] TEXT system: Speicher', voll = leer + '\n[01:00.0] TEXT Uta: Hallo', F = t => ({ title: t });
      o.fa = ['Sitzung praktisch leer: keine Interaktion, nur Stop-Bewegungen', 'Nähe-Regler blieb über die gesamte Sitzung bei 0', '~35 Gesprächs-Anfragen ohne sichtbare Antworten', 'Geräte bleiben getrennt trotz verbundener Brücke', 'Mitschnitt-Upload fehlgeschlagen', 'Vorstellung von Uta ging nicht'].map(t => +wbFalseAlarm(F(t), leer)).join('') + '/' + +wbFalseAlarm(F('Nähe-Regler blieb bei 0'), voll);
      return o;
    });
    expect(r.lang === `${r.soll},1,true ${r.soll},2,true ok,2,true` && r.vorgabe, 'Länge: ' + JSON.stringify([r.lang, r.soll, r.vorgabe]));
    expect(r.alt === '100' && r.netz && r.danach === false, 'Neu schreiben: ' + JSON.stringify(r));
    expect(r.z.length === 2 && /Uta - Markenzeichen nicht spürbar \(Gerät 1 getrennt\); Stimme nach .*war fertig.*zu Ende gehört nach/.test(r.z[0]) && /Wilma .*weitergewischt nach 1,/.test(r.z[1]), 'Zeilen: ' + JSON.stringify(r.z));
    expect(r.fa === '111000/0', 'Fehlalarme: ' + r.fa); expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.54: Durchwischen - gesprochenes Profil, Markenzeichen läuft ab dem ersten Wort mit, Fehlendes wird geholt, Weiterwischen bricht ab', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, venice: true, settle: 300 });
  try {
    const r = await page.evaluate(async () => {
      const o = { ab: [], sys: [] }, warte = ms => new Promise(z => setTimeout(z, ms)), t0 = () => Math.round(performance.now());
      const mk = (id, name, x) => ({ id, versions: [Object.assign({ v: 1, name, gender: 'weiblich', appearance: 'Art: Mensch', notes: 'Sie ist erwachsen und baut Uhren.', traits: [], core: 'Motiv: Geduld.', signature: 'Sie zählt leise bis drei und sagt dann: „Jetzt gehörst du mir.“ Danach wartet sie.', sigMotion: 'wiegen 200-800@30 2s | halten 1s', sigWords: '[{"t":0,"x":"Los."}]' }, x)] });
      const A = 'Ich baue Uhren, seit ich denken kann, und ich hasse Eile. ', Z = 'Mmh, bleib so. Wer mich hetzt, verliert, und wer wartet, bekommt alles von mir, langsam und bis zum letzten Schlag.';
      figureArchive = ['Uta', 'Wilma', 'Zita'].map((n, i) => mk('u' + i, n)); localStorage.setItem('companion_ttsSource', 'browser'); saveIntroMap({ u0: { fp: 'alt', tp: 'alt', text: 'Uralt.' } });
      const lauf = []; device1.isConnected = () => true; device1.runSequence = s => { lauf.push(s); o.ab.push(s.length > 1 ? 'Bewegung' : 'Ruhe'); };
      let reden = 4500; speakWithBrowser = async t => { o.ab.push('spricht'); o.text = t; await warte(reden); o.ab.push('fertig'); };
      const echt = callProvider; callProvider = async (p, s) => { o.sys.push(s); return o.sys.length === 1 ? A + '||| Jetzt spürst du mich.' : A + '||| ' + Z; };
      o.teile = introParts(A + '||| ' + Z); o.ohne = introParts('Hallo du.').frac;
      sw.pairMode = false; swv.on = true; await openSwipe(); sw.list = figureArchive.slice(); sw.i = 0; o.ab = []; const b0 = Date.now(); renderSwipe(); while (!o.ab.includes('Bewegung') && Date.now() - b0 < 3000) await warte(20); o.nach = Date.now() - b0; await warte(9000);
      { const st = [], sT = setTimeout; for (const e of [500, 2460]) { sigMoment.lauf = { t0: Date.now() - e, runde: 3000, steps: [{ ms: 2000 }, { ms: 1000 }] }; window.setTimeout = (fn, ms) => { st.push(Math.round(ms / 100)); return 0; }; endSigMoment(); window.setTimeout = sT; } o.ausklang = st.join(); }
      o.erst = o.ab.join(); o.gesagt = o.text; o.runden = lauf.length && lauf[lauf.length - 1].length; await warte(200);
      o.vorbereitet = !introStale(figureArchive[0]) && !introStale(figureArchive[1]) && introStale(figureArchive[2]); o.anfragen = o.sys.length;
      o.ab = []; sw.i = 1; await renderSwipe(); await warte(700); const vor = o.ab.join(); o.ab.push('weg'); swvStop(); await warte(4500); o.abbruch = vor + '/' + o.ab.join();
      const n = o.sys.length; sw.i = 2; await renderSwipe(); await warte(600); swvStop(); await warte(900); o.kurz = o.sys.length - n;   // nur vorbeigewischt: nichts erzeugt
      o.ab = []; reden = 100; const card = els.swStage.querySelector('.sw-card'); sw.i = 0; const c0 = figureArchive[0]; await swvPlay(c0, card, true, true); await warte(300); o.sprung = o.text === Z && o.ab.join();
      swvStop(); const v = latestVersion(c0); v.v = 2; v.image = 'x'; o.nurBild = introStale(c0); v.notes = 'Sie ist Pilotin.'; o.neu = introStale(c0);
      o.sys0 = o.sys[0]; const a1 = buildIntroRequest(latestVersion(figureArchive[1])), a2 = buildIntroRequest(latestVersion(figureArchive[2])); o.einstieg = a1.match(/Beginne (.+?) - nicht/)[1] !== a2.match(/Beginne (.+?) - nicht/)[1];
      o.sig = [sigTextFrom({ signature: 'Sie nähert sich langsam, zählt leise bis drei und sagt: „Jetzt gehörst du mir!“ Dann lässt sie ihn warten.' }, v) !== '', sigTextFrom({ signature: 'Sie nähert sich langsam, zählt leise bis drei und schweigt danach sehr lange und lächelt.' }, v)];
      const sys = []; callProvider = async (p, s) => { sys.push(s); return JSON.stringify({ geraet: 'gleiten 100-900@25 14s | halten 1s', worte: [] }); }; await sigMotionFor(characterFromVersion(c0), true); o.wesen = /Motiv: Geduld/.test(sys[0]) && /Auftakt/.test(sys[0]) && sys.length === 1;
      // Mit Aufnahme: genau eine Vertonung je Figur, die Marke wird nicht vorgelesen
      localStorage.setItem('companion_ttsSource', 'elevenlabs'); v.elevenVoice = 's1'; let ton = 0; const gesagt = []; localStorage.setItem('companion_elevenKey', 'test-attrappe'); elevenIntroAudio = async t => { ton++; gesagt.push(t); await warte(60); return new Blob(['x']); };
      callProvider = async () => A + '||| ' + Z; await Promise.all([introReady(v, 'u0'), introReady(v, 'u0')]); await introReady(v, 'u0'); o.ton = ton; o.marke = gesagt[0].includes('|');
      callProvider = echt; els.swipeView.style.display = 'none'; return o;
    });
    expect(r.erst === 'Bewegung,spricht,Bewegung,fertig,Ruhe' && r.nach < 2500 && r.runden === 1 && r.ausklang === '15,25' && !r.gesagt.includes('|') && /Mmh, bleib so/.test(r.gesagt), 'Ablauf: ' + JSON.stringify([r.erst, r.nach, r.runden, r.ausklang, r.gesagt]));
    expect(r.teile.frac > 0.2 && r.teile.frac < 0.45 && r.ohne === 0.35 && r.vorbereitet && r.anfragen === 3, 'Holen und vorbereiten: ' + JSON.stringify([r.teile, r.vorbereitet, r.anfragen]));
    expect(r.abbruch === 'Bewegung,spricht/Bewegung,spricht,weg,Ruhe,fertig' && r.kurz === 0 && r.sprung === 'Bewegung,spricht,fertig', 'Abbruch/Sprung: ' + JSON.stringify([r.abbruch, r.kurz, r.sprung]));
    expect(/\|\|\|/.test(r.sys0) && /NICHT an/.test(r.sys0) && /ganz normal vor/.test(r.sys0) && /Motiv: Geduld/.test(r.sys0) && r.einstieg, 'Anweisung: ' + r.sys0);
    expect(!r.nurBild && r.neu && r.sig[0] && r.sig[1] === '' && r.wesen && r.ton === 1 && !r.marke, 'Texte: ' + JSON.stringify([r.nurBild, r.neu, r.sig, r.wesen, r.ton, r.marke])); expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.49: Figuren-Prüfung - lange Markenzeichen und Texte sind in Ordnung, Doppeltes geht ohne KI weg, Bewegung wird natürlicher', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, venice: true, settle: 300 });
  try {
    const r = await page.evaluate(async () => {
      const o = { calls: [] }, basis = { gender: 'weiblich', appearance: 'Art: Mensch', core: 'motiv: x\nvorlieben_und_fetische: y\nwie_sie_die_geschichte_lenkt: z\ninnere_spannung: ' + 'w'.repeat(300), signature: 'Sie legt ihm die Hand auf die Brust und wartet drei Atemzüge.', styleExamples: 'Komm.', voiceDescription: 'adult', phantom: { a: 'b' }, image: 'data:image/png;base64,iVBORw0KGgo=', isUser: false, isNarrator: false };
      const text = 'Sie ist Ärztin in einem Bergdorf und denkt gern lange nach. Berührung ist für sie ein Gespräch ohne Worte, das Zeit braucht.', lang = 'zu 900 in 2s | halten 2s | wiegen 200-800@30 8s | halten 2s | zu 50 in 4s weich';
      const mk = (id, name, x) => ({ id, versions: [Object.assign({ v: 1, name, traits: [id], notes: text, sigMotion: lang }, basis, x)] }), iss = id => { const x = rvCheck().find(y => y.id === id); return x ? x.iss.map(i => i.k).join() : ''; }, v = i => latestVersion(figureArchive[i]);
      const doppelt = 'Dana - Geschlecht: weiblich. Aussehen: Art: Mensch; Haare: rot; Statur: ca. 170 cm. ' + text + ' Grobe Richtung (Wesen: ruhig; Rolle: führt (sanft)).';
      figureArchive = [mk('a', 'Anna', { notes: (text + ' ').repeat(14).trim() }), mk('b', 'Berta', { notes: text + ' Anna ist ihre Schwester. Ihr Auto hat eine Sirene, sie tanzt wie eine Elfe.' }), mk('c', 'Clara', { notes: 'Anna ist eine ruhige Frau vom See. ' + text }), mk('d', 'Dana', { notes: doppelt }), mk('e', 'Eva', { sigMotion: 'zu 900 in 2s | halten 3s | zittern 900-980@200 2s' }), mk('f', 'Fina', { notes: (text + ' ').repeat(30).trim() }), mk('g', 'Gesa', { appearance: 'Art: Mensch', notes: 'Gesa ist eine uralte Fae. ' + text })];
      localStorage.removeItem('companion_gen'); elevenVoiceCache = [{ voice_id: 's1', name: 'A', labels: { gender: 'female' } }]; v(0).elevenVoice = v(1).elevenVoice = 's1';
      o.iss = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(iss).join('|'); elevenVoiceCache.push({ voice_id: 's2', name: 'B', labels: { gender: 'female' } }); o.stimme = iss('b') + voicesToSpread(); v(1).elevenVoice = '';
      openReviseFigures(); o.haken = [...document.querySelectorAll('#rvSheet input[type=checkbox]')].map(c => +c.checked).join(''); o.knopf = document.querySelector('#rvSheet .rv-go').textContent; document.querySelector('#rvSheet .rv-ok').onclick(); o.gelassen = openReviseFigures() === false;
      { const alle = figureArchive, z = n => Array.from({ length: n }, (_, i) => mk('z' + i, 'Zoe' + i, { traits: ['p', 'q', 'r', 's', 't'] })), tw = n => { figureArchive = z(n); return rvCheck().filter(x => x.iss.some(i => i.k === 'twin')).length; }; o.drei = tw(3); o.vier = tw(4); figureArchive = alle; }
      const echt = callProvider; let antwort = ['wiegen 100-800@30 5s | halten 1s', 'zu 900 in 2s weich | halten 2s | reiten 9s']; callProvider = async (p, sys) => { o.calls.push(sys); return JSON.stringify({ geraet: antwort.shift() || 'zu 1 in 2s | halten 2s', worte: [] }); };
      const fix = async id => rvFix(rvCheck().find(x => x.id === id));
      await fix('d'); o.dana = v(3).notes === text; await fix('c'); o.clara = v(2).notes.startsWith('Clara ist eine ruhige'); o.ohneKi = o.calls.length;
      await fix('e'); o.eva = v(4).sigMotion; o.basis = /BISHERIGE BEWEGUNG: zu 900 in 2s \| halten 3s \| zittern/.test(o.calls[0]) && /echte Berührung/.test(o.calls[0]); o.n = o.calls.length; o.danach = iss('e');
      const c = characterFromVersion(figureArchive[4]); c.sigMotion = 'zu 900 in 2s | halten 3s'; o.bleibt = await sigMotionFor(c, true); callProvider = echt; o.calls = o.calls.length;
      const st = parseSigMotion('reiten 6s | halten 1s'), st2 = parseSigMotion('zu 900 in 2s | zu 0 in 0,3s'); o.dauer = st.reduce((t, x) => t + x.ms, 0); o.tief = Math.max(...st.filter(x => x.high).map(x => x.high)); o.weich = st2[0].ease + ',' + !!st2[1].ease;
      return o;
    });
    expect(r.iss === '||foreign|looks|sig|long|art', 'Befunde: ' + JSON.stringify(r));
    expect(r.stimme === 'voice6' && r.haken === '0' && /\(0\)/.test(r.knopf) && r.gelassen && r.drei === 0 && r.vier === 1, 'Stimme/Haken: ' + JSON.stringify(r));
    expect(r.dana && r.clara && r.ohneKi === 0, 'ohne KI: ' + JSON.stringify(r));
    expect(/reiten 9s/.test(r.eva) && r.basis && r.n === 2 && r.danach === '' && r.bleibt === 'zu 900 in 2s | halten 3s', 'Bewegung: ' + JSON.stringify(r));
    expect(Math.abs(r.dauer - 7000) < 60 && r.tief < 720 && r.weich === 'sine,false', 'Abspielen: ' + JSON.stringify(r));
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.39: Körpermodell - Stellung aus dem Text, Grenzen je Körper, Übernatürliche und Tils Wunsch frei', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300 });
  try {
    const r = await page.evaluate(() => {
      const o = {}, S = [
        ['Ich setze mich langsam auf dich und beginne mich zu bewegen.', 'reiten'], ['Sie reitet ihn ruhig.', 'reiten'], ['Er nimmt sie von hinten.', 'doggy'],
        ['Sie umarmt ihn von hinten und legt die Arme um ihn.', null], ['Von hinten schmiegt sie sich an.', null], ['Meine Hand gleitet am Schaft entlang.', 'hand'],
        ['Meine Lippen schließen sich um die Spitze.', 'mund'], ['Meine Zunge an der Spitze, meine Hand am Schaft.', 'mund'], ['Soll ich mich auf dich setzen?', null],
        ['Später reite ich dich.', null], ['Zwischen meinen weichen Brüsten ist es warm.', 'busen'], ['Ich schlinge die Beine fest um deine Hüfte.', 'missionar'],
        ['Erst die Hand am Schaft. Dann setze ich mich auf dich.', 'reiten'], ['Schön, dass du da bist. Wie war dein Tag?', null], ['Sie küsst ihn auf den Mund.', null], ['Wir liegen in der Löffelchenstellung.', 'loeffel'],
      ];
      o.text = S.map(([s, w]) => [s, w, bodyDetect(s)]).filter(x => x[1] !== x[2]);
      o.max = Object.fromEntries(Object.keys(BODY).map(k => [k, [150, 450, 800].map(l => Math.round(bodyMaxBpm(BODY[k], l)))]));
      const alt = characters.slice(); characters.push({ name: 'Testfigur', appearance: 'Frau, 30', notes: '' }, { name: 'Testnixe', appearance: 'Nymphe, 300 Jahre, erwachsen', notes: '' });
      bodyHear('Testfigur', 'Ich setze mich auf dich.');
      const w = { low: 0, high: 900, bpm: 190, texture: 'smooth' };
      const a = bodyShape(w); o.reiten = a.req; o.hint = /Reiten/.test(bodyHint()); o.tremor = bodyShape({ low: 800, high: 850, bpm: 220, texture: 'tremor' }).req.bpm;
      bodyHear('Testfigur', 'Schön ist das.'); o.bleibt = bodyNow.key;
      device1.setMotion(w); o.geraet = device1.getState(); device1.setMotion({ texture: 'stop' });
      bodyHear('Testnixe', 'Ich setze mich auf dich.'); o.magisch = bodyShape(w).req.bpm;
      bodyHear('Testfigur', 'Ich setze mich auf dich.'); const tf = tempoFloorActive; tempoFloorActive = () => true; o.wunsch = bodyShape(w).req.bpm; tempoFloorActive = tf;
      localStorage.setItem('companion_bodyModel', '0'); o.aus = bodyShape(w).body; localStorage.removeItem('companion_bodyModel');
      characters.length = 0; characters.push(...alt); bodyNow.key = null; o.ohne = bodyShape(w).req.bpm;
      // Ermüdung: an der Grenze gibt es ab und zu langsamere Hübe
      const lauf = (B, ms) => { const m = { target: { low: 0, high: 600, bpm: 1, texture: 'smooth' }, body: B }; let ruhe = 0; for (let i = 0; i < 1200; i++) { naturalStroke(m, 0, 600, i % 2 === 0, ms); if (m.rest > 0) ruhe++; } return ruhe / 1200; };
      o.muede = lauf(BODY.reiten, 210); o.frisch = lauf(BODY.reiten, 600);
      return o;
    });
    expect(!r.text.length, 'Stellung falsch erkannt: ' + JSON.stringify(r.text));
    expect(r.max.hand[1] > r.max.doggy[1] && r.max.doggy[1] > r.max.missionar[1] && r.max.missionar[1] > r.max.reiten[1] && r.max.reiten[2] < 130, 'Höchsttempo: ' + JSON.stringify(r.max));
    expect(r.reiten.bpm <= 150 && r.reiten.high < 900 && r.reiten.low === 0 && r.hint && r.tremor === 220, 'Reiten begrenzt: ' + JSON.stringify(r.reiten));
    expect(r.bleibt === 'reiten' && r.geraet.bpm === r.reiten.bpm && r.geraet.high === r.reiten.high, 'am Gerät: ' + JSON.stringify(r.geraet));
    expect(r.magisch === 190 && r.wunsch === 190 && r.aus === null && r.ohne === 190, 'frei: ' + JSON.stringify(r));
    expect(r.muede > 0.005 && r.muede < 0.3 && r.frisch === 0, 'Ermüdung: ' + r.muede + ' / ' + r.frisch);
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.39: Ohne Worte - wie bisher unverändert, Original, ähnlich gemischt, Körpermodell, Stopp hält alles an', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300 });
  try {
    const r = await page.evaluate(async () => {
      const o = {}, warte = ms => new Promise(f => setTimeout(f, ms));
      const mach = (n, hoch, ms) => { let t = 0; const z = ['# Kommentar von Til: Blowjob Probe', 't_ms,pos,dauer_ms,puls,atmung']; for (let i = 0; i < n; i++) { const d = ms + (i % 60) * 4; z.push(`${t},${i % 2 ? hoch : 100},${d},,`); t += d; } return z.join('\n'); };
      const R = flApplySorting([flParse('a_gut.csv', mach(400, 900, 150)), flParse('b.csv', mach(300, 600, 400).replace('Blowjob Probe', '-')), flParse('c.csv', mach(200, 500, 300).replace('Blowjob Probe', 'Reiterstellung'))], { 'b.csv': [{ art: 'mund', von: 0, bis: 60, titel: 'Teil 1' }, { art: 'doggy', von: 60, titel: 'Teil 2' }] });
      o.arten = R.map(x => x.art + ':' + x.titel);
      const B = flBlocks(R).filter(b => b.art === 'mund'); o.bau = B.length; const q = L => { let s = 0; for (let i = 0; i < 60; i++) s += flPickBlock(B, L, 0.5, []).energy; return s / 60; }; o.ruhig = q(0.05); o.wild = q(0.95);
      const v = flVary(B[0]); o.vary = v.every(x => x.p >= 0 && x.p <= 1 && x.ms > 0 && x.gap > 0);
      for (const k of Object.keys(BODY)) { const g = bodyGenerator(k), P = []; for (let i = 0; i < 8000; i++) P.push(g(i < 4000 ? 0.1 : 0.95)); const m = L => L.reduce((s, x) => s + x.ms, 0) / L.length; if (!(P.every(x => x.p >= 0 && x.p <= 1 && x.ms >= 100) && m(P.slice(4000)) < m(P.slice(0, 4000)) * 0.75)) (o.genFehler = o.genFehler || []).push(k); }
      const soft = owsSoft([{ p: 1, ms: 1200, gap: 1200 }], 0); o.soft = soft.length === 10 && Math.abs(soft[9].p - 1) < 1e-6 && Math.abs(soft.reduce((s, x) => s + x.gap, 0) - 1200) < 2;
      // echter Lauf mit Attrappe: Gerät zählt Fahrten
      const fahrten = [], folgen = [], stopps = []; flLoad = async () => (fapLib.recs = R); startMicSense = async () => {};
      const alt = { c: device1.isConnected, p: device1.passMove, r: device1.runSequence, s: device1.setMotion };
      device1.isConnected = () => true; device1.passMove = (p, ms) => { fahrten.push([Date.now(), p, ms]); return ms; }; device1.runSequence = s => folgen.push(s); device1.setMotion = s => stopps.push(s);
      localStorage.setItem('companion_silentMic', '0');
      const lauf = async (art, src, ms) => { fahrten.length = folgen.length = stopps.length = 0; localStorage.setItem('companion_silentArt', art); localStorage.setItem('companion_silentSrc', src); openSilentGame(); await warte(30); const sel = document.querySelector('.owState-src').value; await owStart(2); const T = owState.T; await warte(ms); const n = fahrten.length, f = folgen.length, name = owState.segName; owStop('Test'); const nach = fahrten.length; await warte(500); return { sel, T, n, f, name, still: fahrten.length === nach, L: device1.limits() }; };
      o.bisher = await lauf('', '', 700); o.orig = await lauf('mund', 'a_gut.csv', 3000); o.origPos = fahrten.slice(0, 4).map(x => Math.round(x[1]));
      o.mix = await lauf('mund', '', 3000); o.hand = await lauf('hand', '', 3000); o.wechsel = await lauf('wechsel', '', 2500);
      o.grenzen = fahrten.every(x => x[1] >= o.wechsel.L.minPos && x[1] <= o.wechsel.L.maxPos);
      Object.assign(device1, { isConnected: alt.c, passMove: alt.p, runSequence: alt.r, setMotion: alt.s });
      return o;
    });
    expect(r.arten.join() === 'mund:Blowjob,mund:Teil 1,doggy:Teil 2,reiten:Reiten', 'Einordnung: ' + r.arten);
    expect(r.bau >= 6 && r.wild > r.ruhig * 1.3 && r.vary && !r.genFehler && r.soft, 'Bausteine: ' + JSON.stringify(r));
    expect(r.bisher.f === 1 && r.bisher.n === 0 && r.bisher.T === 120000, 'wie bisher: ' + JSON.stringify(r.bisher));
    expect(r.orig.sel === 'a_gut.csv' && r.orig.n > 5 && r.orig.f === 0 && r.orig.T > 60000 && r.orig.T !== 120000, 'Original: ' + JSON.stringify(r.orig));
    expect(r.origPos[0] < r.origPos[1] && r.origPos[0] === r.origPos[2], 'Original-Verlauf: ' + r.origPos);
    for (const k of ['orig', 'mix', 'hand', 'wechsel']) expect(r[k].n > 2 && r[k].still, k + ' läuft und hält: ' + JSON.stringify(r[k]));
    expect(r.mix.name === 'Blowjob' && r.hand.name === 'Handjob' && r.grenzen, 'Art: ' + JSON.stringify([r.mix, r.hand]));
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.38: natürliche Hübe - Serien mit Wechseln, erste Serie wie verlangt, Grenzen und Tempo bleiben', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300 });
  try {
    const r = await page.evaluate(() => {
      const lauf = (low, high, ms, n) => {
        const m = { target: { low, high, bpm: 50, texture: 'smooth' } }, z = [];
        for (let i = 0; i < n; i++) z.push(Object.assign({ up: i % 2 === 0 }, naturalStroke(m, low, high, i % 2 === 0, ms)));
        return z;
      };
      const o = {};
      for (const [k, ms] of [['schnell', 180], ['mittel', 400], ['langsam', 900]]) {
        const z = lauf(100, 900, ms, 12000), tief = z.filter(x => !x.up).map(x => x.pos);
        let gleich = 0, klein = 0; tief.forEach((p, i) => { if (i && Math.abs(p - tief[i - 1]) < 90) gleich++; if (p > 400) klein++; });
        o[k] = { drin: z.every(x => x.pos >= 100 && x.pos <= 900), gleich: gleich / tief.length, klein: klein / tief.length, mittel: z.reduce((s, x) => s + x.ms + x.dwell, 0) / z.length / ms, pausen: z.filter(x => x.dwell).length / z.length, erste: z.slice(0, 5).every(x => x.up ? x.pos > 850 : x.pos < 150) };
      }
      // Eine neue Vorgabe beginnt wieder genau so, wie verlangt
      const m = { target: { low: 100, high: 900, bpm: 50, texture: 'smooth' } }; for (let i = 0; i < 301; i++) naturalStroke(m, 100, 900, i % 2 === 0, 400);
      m.target = { low: 600, high: 950, bpm: 90, texture: 'smooth' }; o.neu = [false, true, false, true].map(u => Math.round(naturalStroke(m, 600, 950, u, 300).pos));
      const eng = lauf(850, 900, 200, 400); o.eng = Math.max(...eng.filter(x => !x.up).map(x => x.pos)) - 850;
      o.aus = NATURAL_TEXTURES.includes('tremor') || NATURAL_TEXTURES.includes('pulse') || NATURAL_TEXTURES.includes('wellenhub');
      o.muster = ['necken_bis_finale', 'reiten', 'von_hinten', 'umschlossen', 'wechselspiel'].map(n => ['langsam', 'mittel', 'schnell'].every(t => { const s = expandPattern(n, t); return PATTERN_INFO[n] && s && s[s.length - 1].type === 'osc' && !s[s.length - 1].ms && s.every(x => x.type === 'hold' || (x.low >= 0 && x.high <= 999 && x.high - x.low >= 200 && x.bpm > 0 && x.bpm <= 230)); }));
      o.regel = /ECHTE MENSCHEN/.test(vocabBlock('json')) && /ECHTE MENSCHEN/.test(vocabBlock('marker'));
      return o;
    });
    for (const k of ['schnell', 'mittel', 'langsam']) {
      expect(r[k].drin && r[k].erste, k + ': Grenzen/erste Serie: ' + JSON.stringify(r[k]));
      expect(r[k].gleich > 0.45 && r[k].gleich < 0.95 && r[k].klein > 0.02, k + ': Serien mit Wechseln: ' + JSON.stringify(r[k]));
      expect(r[k].mittel > 0.88 && r[k].mittel < 1.12, k + ': Tempo im Schnitt: ' + JSON.stringify(r[k]));
      expect(r[k].pausen < 0.04, k + ': selten Pausen: ' + JSON.stringify(r[k]));
    }
    expect(r.neu[0] < 640 && r.neu[1] > 910 && r.neu[2] < 640 && r.neu[3] > 910, 'neue Vorgabe: ' + r.neu);
    expect(r.eng < 20 && !r.aus && r.muster.every(Boolean) && r.regel, 'Rest: ' + JSON.stringify(r));
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

test('5.27: fertiger FapTap-Mitschnitt wird sofort gesichert (übersteht Neuladen) und nach dem Hochladen entfernt', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300 });
  const r = await page.evaluate(() => {
    const now = Date.now();
    ftbFull.cur = { start: now - 60000, lastAt: now, rows: Array.from({ length: 60 }, (_, i) => [i * 500, i % 2 ? 900 : 100, 450, '', '']), marks: [], good: false, dev: true };
    ftbFullFinish('Test');
    const L = ftbPendingList();
    const name = L[0] && L[0].name, hasCsv = !!(L[0] && /t_ms,pos,dauer_ms/.test(L[0].csv));
    ftbPendingDrop(name);
    return { n: L.length, name, hasCsv, after: ftbPendingList().length };
  });
  expect(r.n === 1 && r.hasCsv && /^faptap\//.test(r.name), 'nicht gesichert: ' + JSON.stringify(r));
  expect(r.after === 0, 'nicht entfernt');
  expect(!errors.length, errors.join(' | '));
  await ctx.close();
});

test('5.25: Hub einrichten - Schieber speichern unten/oben und fahren hin, Ganz runter/hoch', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300, store: { companion_d1_minPos: '150', companion_d1_maxPos: '860' } });
  const r = await page.evaluate(async () => {
    const seqs = []; const o1 = device1.isConnected, o2 = device1.passMove;
    device1.isConnected = () => true; device1.passMove = (pos, ms) => { seqs.push({ to: pos, ms }); return ms; };
    try {
      openStrokeSetup();
      const b = document.getElementById('strokeSheet'), mi = b.querySelector('.st-min'), ma = b.querySelector('.st-max');
      b.querySelector('.st-down').click(); await new Promise(res => setTimeout(res, 250));
      mi.value = 80; mi.dispatchEvent(new Event('input'));
      ma.value = 100; ma.dispatchEvent(new Event('input'));   // zu nah an unten -> wird auf unten+60 gehoben
      await new Promise(res => setTimeout(res, 400));
      b.querySelector('.st-up').click(); await new Promise(res => setTimeout(res, 250));
      return { seqs, min: localStorage.getItem('companion_d1_minPos'), max: localStorage.getItem('companion_d1_maxPos'), shown: b.style.display };
    } finally { device1.isConnected = o1; device1.passMove = o2; }
  });
  expect(r.shown === 'flex', 'Blatt nicht offen');
  expect(r.seqs[0].to === 150 && r.seqs[0].ms < 1500, 'Ganz runter: ' + JSON.stringify(r.seqs[0]));
  expect(r.min === '80' && r.max === '140', 'gespeichert: ' + r.min + '/' + r.max);
  expect(r.seqs.some(s => s.to === 140), 'Schieber fährt nicht hin: ' + JSON.stringify(r.seqs));
  expect(r.seqs[r.seqs.length - 1].to === 140, 'Ganz hoch: ' + JSON.stringify(r.seqs[r.seqs.length - 1]));
  expect(!errors.length, errors.join(' | '));
  await ctx.close();
});

test('5.23: Ohne Worte - Muster vorhanden, Kurve steigt und reagiert auf den Körper, Ablauf bis Ausklingen', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300, store: { companion_silentMic: '0' } });
  const r = await page.evaluate(async () => {
    const missing = OW_POOL.flat().filter(n => { try { const s = expandPattern(n, 'mittel'); return !s || !s.length; } catch (e) { return true; } });
    const T = 600000, F = 150000;
    const curve = [0, 120000, 300000, 449000, 520000, 599000].map(e => owIntensity(e, T, F, null));
    const early = [owIntensity(200000, T, F, 20), owIntensity(200000, T, F, 80)];   // gemessen niedrig vs. hoch
    const plans = [0.15, 0.45, 0.7, 0.95].map(L => { const p = owPlan(L); return { band: owBand(L), name: p.name, n: p.steps.length, maxBpm: Math.max(0, ...p.steps.map(s => s.bpm || 0)) }; });
    openSilentGame();
    const sheetShown = document.getElementById('owSheet').style.display === 'flex';
    await owStart(1);
    const running = owState.on && !!owState.segName;
    owCame('Knopf');
    const log = owLogList().slice(-1)[0];
    owStop('Test');
    return { missing, curve, early, plans, sheetShown, running, log, off: !owState.on, tile: typeof GAME_INFO.silent };
  });
  expect(!r.missing.length, 'fehlende Muster: ' + r.missing.join(', '));
  expect(r.curve.every((v, i, a) => i === 0 || v >= a[i - 1]) && r.curve[0] < 0.2 && r.curve[5] > 0.95, 'Kurve: ' + JSON.stringify(r.curve));
  expect(r.early[0] > r.early[1], 'Körper-Rückmeldung wirkt nicht: ' + JSON.stringify(r.early));
  expect(r.plans.every(p => p.n > 0) && r.plans[0].maxBpm < r.plans[3].maxBpm, 'Pläne: ' + JSON.stringify(r.plans));
  expect(r.sheetShown && r.running && r.off, 'Ablauf: ' + JSON.stringify(r));
  expect(r.log && r.log.came && r.log.min === 1, 'Protokoll: ' + JSON.stringify(r.log));
  expect(r.tile === 'object', 'Kachel fehlt');
  expect(!errors.length, errors.join(' | '));
  await ctx.close();
});

test('5.22: Welle mit 5 Motoren - Links-Rechts wechselt die Eier, „rechtes Ei" nur rechts', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300, store: { companion_edgeStrength: '100', companion_wordAnchors: '1' } });
  const r = await page.evaluate(() => {
    welle.ws = { readyState: 1, bufferedAmount: 0, send() {}, close() {} };
    const now = Date.now();
    edge.override = { kind: 'links-rechts', until: now + 9000, t0: now - 100 }; const a = welleLevels4(0, 0);
    edge.override = { kind: 'links-rechts', until: now + 9000, t0: now - 550 }; const b = welleLevels4(0, 0);
    edge.override = null;
    const p = [{ text: 'Ich nehme dein rechtes Ei ganz sanft in den Mund.' }]; addWordAnchors(p);
    const zc = (p[0].cues || []).filter(c => c.cue.what === 'zone').map(c => c.cue); if (zc[0]) applyAnchor(zc[0]);
    const z = welleLevels4(0, 0);
    edge.override = null; welle.ws = null;
    return { a, b, zc, z };
  });
  expect(r.a.length === 5 && r.a[3] > 15 && r.a[4] < 1, 'erst links: ' + JSON.stringify(r.a));
  expect(r.b[4] > 15 && r.b[3] < 1, 'dann rechts: ' + JSON.stringify(r.b));
  expect(r.zc.length && r.zc[0].zone === 'ei-rechts', 'Zone: ' + JSON.stringify(r.zc));
  expect(r.z[4] > r.z[3] * 3 && r.z[0] === 0, 'nur rechts: ' + JSON.stringify(r.z));
  expect(!errors.length, errors.join(' | '));
  await ctx.close();
});

test('5.21: Edge/Welle folgt Körperstellen im Gespräch (Eier unten, Po innen) und Muster mit Stärke', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300, store: { companion_edgeStrength: '100', companion_wordAnchors: '1' } });
  const r = await page.evaluate(() => {
    welle.ws = { readyState: 1, bufferedAmount: 0, send() {}, close() {} };
    const p1 = [{ text: 'Ich krault sanft deine Eier, ganz langsam.' }]; addWordAnchors(p1);
    const zc = (p1[0].cues || []).filter(c => c.cue.what === 'zone').map(c => c.cue);
    if (zc[0]) applyAnchor(zc[0]);
    const low = welleLevels4(0, 0), lowEdge = edgeFollowLevels(0.1);
    edge.override = null;
    const p2 = [{ text: 'Mein Finger gleitet fest in deinen Po.' }]; addWordAnchors(p2);
    const zc2 = (p2[0].cues || []).filter(c => c.cue.what === 'zone').map(c => c.cue);
    if (zc2[0]) applyAnchor(zc2[0]);
    const high = welleLevels4(0, 0);
    edgeCommand('edge brandung stark 10s'); const a1 = edge.override.amp;
    edgeCommand('edge pulskette sanft'); const a2 = edge.override.amp;
    edge.override = null; welle.ws = null;
    return { zc, zc2, low, lowEdge, high, a1, a2 };
  });
  expect(r.zc.length && r.zc[0].zone === 'mulde' && r.zc[0].amp < 0.6, 'Eier/sanft: ' + JSON.stringify(r.zc));
  expect(r.low[3] > r.low[0] && r.low[0] === 0, 'Welle unten: ' + JSON.stringify(r.low));
  expect(r.lowEdge[1] > 0 && r.lowEdge[0] === 0, 'Edge Arm: ' + JSON.stringify(r.lowEdge));
  expect(r.zc2.length && r.zc2[0].zone === 'anal' && r.zc2[0].amp === 1, 'Po/fest: ' + JSON.stringify(r.zc2));
  expect(r.high[0] > r.high[3], 'Welle innen: ' + JSON.stringify(r.high));
  expect(r.a1 === 1 && r.a2 === 0.45, 'Stärken: ' + r.a1 + ' / ' + r.a2);
  expect(!errors.length, errors.join(' | '));
  await ctx.close();
});

test('5.20: Welle-Muster wandern über 4 Motoren (hoch: erst Mulde, dann Kopf), Edge bekommt Pulskette', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300, store: { companion_edgeStrength: '100' } });
  const r = await page.evaluate(() => {
    const now = Date.now();
    edge.override = { kind: 'aufwärts', until: now + 9000, t0: now - 100 };     // Welle startet unten
    const early = welleLevels4(0, 0);
    edge.override = { kind: 'aufwärts', until: now + 9000, t0: now - 1150 };    // gut eine Sekunde später: oben
    const late = welleLevels4(0, 0);
    edge.override = { kind: 'pulskette', until: now + 9000, t0: now - 1000 * 0.75 };  // Kopf-Puls bei 0,75 s
    const two = edgeFollowLevels(0.1);
    const ok = edgeCommand('edge anschwellen 20s') && edge.override.kind === 'anschwellen';
    edge.override = null;
    return { early, late, two, ok, block: typeof edgeBlock === 'function' };
  });
  const iMax = a => a.indexOf(Math.max(...a));
  expect(iMax(r.early) === 3, 'früh sollte die Mulde (Kanal 3) am stärksten sein: ' + JSON.stringify(r.early));
  expect(iMax(r.late) === 0, 'später sollte der Kopf (Kanal 0) am stärksten sein: ' + JSON.stringify(r.late));
  expect(r.two[0] > 15 && r.two[1] < 1, 'Edge Pulskette: ' + JSON.stringify(r.two));
  expect(r.ok, 'Befehl „edge anschwellen" nicht erkannt');
  expect(!errors.length, errors.join(' | '));
  await ctx.close();
});

test('5.19: getippte Nachricht unterbricht laufende Antwort statt zu warten', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300 });
  const r = await page.evaluate(async () => {
    const calls = []; const orig = window.askActive; const mode0 = currentMode; currentMode = 'live';
    window.askActive = async (text, opts) => { calls.push({ text, opts: opts || null }); };
    try {
      activeReplies = 0; els.textInput.value = 'Hallo'; sendTypedMessage();
      activeReplies = 1; els.textInput.value = 'Und jetzt?'; sendTypedMessage();
      await new Promise(res => setTimeout(res, 50));
    } finally { activeReplies = 0; window.askActive = orig; currentMode = mode0; }
    return calls;
  });
  expect(r.length === 2, 'Aufrufe: ' + JSON.stringify(r));
  expect(!r[0].opts, 'ruhig: ' + JSON.stringify(r[0]));
  expect(r[1].opts && r[1].opts.interrupt === true, 'beschäftigt: ' + JSON.stringify(r[1]));
  expect(!errors.length, errors.join(' | '));
  await ctx.close();
});

test('5.17: missglückte Bewegungsanweisung wird nicht vorgelesen, echte Sprache in Klammern bleibt', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300 });
  const r = await page.evaluate(() => {
    const name = characters.find(c => !c.isUser) ? characters.find(c => !c.isUser).name : 'Vanessa';
    const a = parseEnsembleText(`${name}: Dann wette ich eben mit Herz. <<halber Weg, halten>> Noch nicht, Til.`).map(x => x.text).join(' ');
    const b = parseEnsembleText(`${name}: Ich will dich << für einen Moment fallen lasse >> spüren.`).map(x => x.text).join(' ');
    return { a, b };
  });
  expect(!/halber Weg|halten/.test(r.a) && /Noch nicht/.test(r.a), 'vorgelesen: ' + r.a);
  expect(/für einen Moment/.test(r.b), 'Sprache verloren: ' + r.b);
  expect(!errors.length, errors.join(' | '));
  await ctx.close();
});

test('5.16: Eigenbau „Welle" über WLAN - wie ein Edge, 4 Kanäle, Lebenszeichen, Prompt', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300, store: { companion_welleIp: '10.9.8.7', companion_edgeStrength: '100' } });
  const r = await page.evaluate(async () => {
    const sent = []; let url = '';
    window.WebSocket = class { constructor(u) { url = u; this.readyState = 0; this.bufferedAmount = 0; setTimeout(() => { this.readyState = 1; this.onopen && this.onopen(); setTimeout(() => this.onmessage && this.onmessage({ data: 'XB 3.95V 72%\n' }), 50); }, 50); }
      send(x) { sent.push(String(x)); } close() { this.readyState = 3; } };
    welleToggle();
    for (let i = 0; i < 50 && !welleConnected(); i++) await new Promise(res => setTimeout(res, 100));
    const ok = edgeConnected();
    edge.override = { kind: 'fix', a: 20, b: 10, until: Date.now() + 5000 };
    await new Promise(res => setTimeout(res, 1500));
    const lines = sent.filter(s => /^V0/.test(s));
    return { url, ok, lines, block: edgeBlock(), status: document.getElementById('welleStatus').textContent };
  });
  expect(r.url === 'ws://10.9.8.7/ws', 'Adresse: ' + r.url);
  expect(r.ok, 'Welle zählt nicht als Edge');
  expect(r.lines.some(l => /^V09999 V17499 V25000 V35000 V45000\n$/.test(l)), 'Befehle: ' + JSON.stringify(r.lines.slice(-3)));
  expect(r.lines.filter(l => l.startsWith('V09999')).length >= 2, 'kein Lebenszeichen (Wiederholung nach 1 s): ' + r.lines.length);
  expect(/Eigenbau „Welle“/.test(r.block), 'Prompt: ' + r.block.slice(0, 80));
  expect(/Akku 3\.95V 72%/.test(r.status), 'Status: ' + r.status);
  expect(!errors.length, errors.join(' | '));
  await ctx.close();
});

test('5.58: Welle 2.0 über Bluetooth - hinzufügen, Muster, rein/raus, Kopplung an den Stroker, Stopp', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300, store: { companion_edgeStrength: '100', companion_d1_ip: '10.9.8.6' } });
  const r = await page.evaluate(async () => {
    const warte = ms => new Promise(res => setTimeout(res, ms)); let puffer = '', zeilen = [], notify = null, maxTeil = 0;
    const stroker = []; window.WebSocket = class { constructor() { this.readyState = 0; this.bufferedAmount = 0; setTimeout(() => { this.readyState = 1; this.onopen && this.onopen({}); }, 30); } send(x) { stroker.push(String(x)); } close() { this.readyState = 3; } }; window.WebSocket.OPEN = 1; window.WebSocket.CONNECTING = 0;
    const tx = { writeValueWithoutResponse: async d => { maxTeil = Math.max(maxTeil, d.length); puffer += new TextDecoder().decode(d); let i; while ((i = puffer.indexOf('\n')) >= 0) { const l = puffer.slice(0, i); puffer = puffer.slice(i + 1); zeilen.push(l); if (l === 'D0' && notify) notify({ target: { value: new TextEncoder().encode('Welle 2.0 7 Motoren\n') } }); if (l === 'XB' && notify) notify({ target: { value: new TextEncoder().encode('XB Powerbank\n') } }); } } };
    const rx = { addEventListener: (n, f) => { notify = f; }, startNotifications: async () => {} }; const horcher = {};
    const dev = { name: 'Welle', addEventListener: (n, f) => { horcher[n] = f; }, gatt: { connected: true, connect: async () => ({ getPrimaryService: async () => ({ getCharacteristic: async id => id.startsWith('6e400002') ? tx : rx }) }), disconnect() { horcher.gattserverdisconnected(); } } };
    let filter = null; Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: { requestDevice: async o => { filter = o.filters; return dev; } } });
    await welleAddBle(); await warte(1700); const o = { filter: JSON.stringify(filter), verbunden: welleConnected(), status: document.getElementById('welleStatus').textContent, knopf: document.getElementById('welleBleBtn').textContent, block: edgeBlock() };
    const nimm = async (cmd, ms) => { zeilen = []; const ok = edgeCommand(cmd); await warte(ms); return ok + ' ' + zeilen.join(' | '); };
    o.kreis = await nimm('edge kreisen schnell sanft 5s', 400); o.leben = await nimm('edge schnurren 5s', 2100); o.akzent = await nimm('edge akzent funkeln stark 1s', 100); o.rein = await nimm('edge rein 1s', 400); o.raus = await nimm('edge raus 1s', 400);
    o.reinraus = await nimm('edge rein-raus schnell 5s', 1500); o.klopf = await nimm('edge klopf 3', 300); o.morse = await nimm('edge morse ja', 300); o.ort = await nimm('edge ort links 3s', 200); o.quatsch = await nimm('edge blabla 3s', 50); o.aus = await nimm('edge aus', 300);
    edge.override = null; device1.connectNow(); await warte(500); zeilen = []; stroker.length = 0; device1.setMotion({ low: 200, high: 800, bpm: 40, texture: 'smooth' }); await warte(6500);
    o.kopp = zeilen.filter(l => /^XG/.test(l)); o.l0 = stroker.filter(l => /^L0/.test(l)).length; welle.koppel = 'gegen'; zeilen = []; welleStroke(100, 900, 500, 50, 950); o.gegen = zeilen.concat(welle.queue).join('|'); await warte(50); o.gegen += zeilen.join('|');
    zeilen = []; stopEverythingElse(); await warte(60); o.stopp = zeilen.join('|'); device1.setMotion({ texture: 'stop' }); await warte(1000); zeilen = []; await warte(900); o.nachStopp = zeilen.join('|');
    o.maxTeil = maxTeil; const pk = () => buildSessionExport(true); o.p1 = pk().split('\n').find(l => /^Welle: /.test(l)); welleTrennen(); await warte(400); o.getrennt = !welleConnected(); o.pHand = /in der App getrennt/.test(pk());
    await welleAddBle(); await warte(200); dev.gatt.disconnect(); await warte(1500); o.wieder = welleConnected(); const p = pk(); o.pAb = /von allein abgebrochen, zuletzt: Begrüßung/.test(p) && /wieder verbunden/.test(p) && (p.match(/antwortet - Welle 2\.0/g) || []).length === 3; o.p2 = p.split('\n').find(l => /^Welle: /.test(l)); return o;
  });
  expect(/Welle/.test(r.filter) && r.verbunden && /verbunden · Powerbank/.test(r.status) && /trennen/.test(r.knopf), 'Verbinden: ' + JSON.stringify([r.filter, r.verbunden, r.status, r.knopf]));
  expect(r.maxTeil <= 20, 'Bluetooth-Häppchen zu groß: ' + r.maxTeil);
  expect(/^true .*XS160 XA45 XP15/.test(r.kreis), 'Muster: ' + r.kreis); expect((r.leben.match(/XK/g) || []).length >= 1 && (r.leben.match(/XP27/g) || []).length === 1, 'Lebenszeichen: ' + r.leben);
  expect(/^true XO9:1000:100/.test(r.akzent), 'Akzent: ' + r.akzent); expect(/XG\d{1,3}:0:100 XG999:\d{3,4}:100/.test(r.rein), 'rein: ' + r.rein); expect(/XG\d{3}:0:100 XG0:\d{3,4}:100/.test(r.raus), 'raus: ' + r.raus);
  expect((r.reinraus.match(/XG999:/g) || []).length >= 2 && (r.reinraus.match(/XG0:/g) || []).length >= 1, 'rein-raus: ' + r.reinraus);
  expect(/XM\.\.\.:100/.test(r.klopf), 'Klopfen: ' + r.klopf); expect(/XM\.---\/\.-:100/.test(r.morse), 'Morse: ' + r.morse); expect(/W000000[0-9A-F]{2}000000/.test(r.ort), 'Ort: ' + r.ort); expect(/^false/.test(r.quatsch) && /W00000000000000/.test(r.aus), 'aus: ' + r.quatsch + ' / ' + r.aus);
  expect(r.l0 >= 3 && r.kopp.length >= 3 && r.kopp.some(l => /^XG9\d\d:/.test(l)) && r.kopp.some(l => /^XG\d{1,2}:/.test(l)), 'Kopplung: ' + r.l0 + ' ' + r.kopp.join('|')); expect(/XG0:500:/.test(r.gegen), 'gegenläufig: ' + r.gegen);
  expect(/DSTOP/.test(r.stopp) && !/XG|XP|XF/.test(r.nachStopp), 'Stopp: ' + r.stopp + ' / ' + r.nachStopp);
  expect(/Eigenbau „Welle“/.test(r.block) && /edge rein/.test(r.block) && /Lieblingsmuster/.test(r.block), 'Prompt fehlt'); expect(r.getrennt, 'Trennen');
  expect(/verbunden \(Bluetooth\), Welle 2\.0 7 Motoren, Powerbank, Kraft 100 %/.test(r.p1) && /abgebrochen: 1×/.test(r.p2) && r.pHand && r.pAb && r.wieder, 'Protokoll: ' + JSON.stringify([r.p1, r.p2, r.pHand, r.pAb, r.wieder]));
  expect(!errors.length, errors.join(' | ')); await ctx.close();
});

test('5.61: Welle auf Wunsch - Lieblingsmuster ohne Marker, aus bleibt aus, grüner Punkt, alte Szene fällt weg', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, venice: true, settle: 300 });
  fake.reply = () => 'Sylvara: Schön brav gebeten, dann lasse ich sie langsam durch dich ziehen.';
  const r = await page.evaluate(async () => {
    const warte = ms => new Promise(x => setTimeout(x, ms)), o = {}, zeilen = []; renderStatusChip(); o.vorher = /Welle/.test(statusChip.textContent);
    welle.ws = { readyState: 1, bufferedAmount: 0, send: l => zeilen.push(String(l).trim()) }; welle.v2 = true; renderStatusChip(); o.punkt = /<i class="sdot on"><\/i>Welle/.test(statusChip.innerHTML);
    o.wunsch = ['Bediene bitte die Welle', 'Mach die Welle an!', 'Kannst du den Plug starten?', 'Hi siehst du den Plug?', 'Mach die Welle aus', 'Bitte nicht die Welle benutzen', 'Mach das Licht an', 'Ich probiere es aus mit der Welle'].map(x => welleWunsch(x) || '-').join();
    figureArchive = [['s', 'Sylvara'], ['m', 'Marivel']].map(([id, name]) => ({ id, versions: [{ v: 1, name, gender: 'weiblich', traits: [], notes: 'Sie ist erwachsen.' }] })); switchMode('live'); characters = [characterFromVersion(figureArchive[0])]; history = [];
    els.liveScene.value = 'Marivel steigt aus dem Wasser.'; els.liveStartBtn.click(); o.szene = els.liveScene.value; els.liveScene.value = 'Marivel wartet am Ufer.'; els.liveScene.oninput(); sceneAufraeumen(); o.hand = els.liveScene.value;
    const muster = w7Lieblinge('Sylvara')[0]; await askActive('Bediene bitte die Welle'); for (let i = 0; i < 40 && !(edge.override && edge.override.kind === muster); i++) await warte(100); await warte(400);
    o.laeuft = !!edge.override && edge.override.kind === muster && zeilen.some(l => l.includes('XP' + W7_MUSTER[muster][0])); o.zaehlt = /gesendet: [1-9]\d* Bewegungsbefehle/.test(welleProtokoll());
    const L = [{ role: 'Sylvara', text: 'x', cues: [{ at: 0, cue: { kind: 'edge', inner: 'edge regen 5s' } }] }]; edge.override = null; welleErfuellen('Mach die Welle an', L); o.eigener = !edge.override;
    welleNutzer('Mach die Welle aus'); await warte(400); zeilen.length = 0; applyCue(1, { kind: 'edge', inner: 'edge regen 5s' }); w7Word({ zone: 'rein', word: 'x' }); edgeZone({ zone: 'damm' }); await warte(400); o.aus = zeilen.every(l => /^(XK|XB|W0+)$/.test(l)) && edge.override.kind === 'fix';
    welleNutzer('Mach die Welle an'); applyCue(1, { kind: 'edge', inner: 'edge regen 5s' }); o.wieder = edge.override.kind === 'regen'; const c = parseMotionCue('akzent funkeln 2s'); o.akzent = c && c.kind === 'edge' && edgeCommand(c.inner); welle.ws = null;
    const alt = Date.now() - 15 * 864e5; wb.data.items = [{ id: 'W-1', kind: 'auto', t: alt, last: alt, status: 'offen', title: 'alt' }, { id: 'W-2', kind: 'auto', t: alt, last: Date.now(), status: 'offen', title: 'neu' }, { id: 'W-3', kind: 'note', t: alt, last: alt, status: 'offen', title: 'Notiz' }]; wbAltern();
    o.buch = wb.data.items.map(x => x.status).join() + [wbFalseAlarm({ title: 'Pulsgurt nicht verbunden trotz Raumklang' }, 'TEXT user'), wbFalseAlarm({ title: 'Stimme brach ab' }, '[00:01.0] TEXT user: x')].join(); return o;
  });
  expect(r.buch === 'erledigt,offen,offentrue,false', 'Werkstattbuch: ' + r.buch);
  expect(!r.vorher && r.punkt, 'Punkt: ' + JSON.stringify(r)); expect(r.wunsch === 'an,an,an,-,aus,-,-,an', 'Wunsch: ' + r.wunsch); expect(r.szene === '' && r.hand === 'Marivel wartet am Ufer.', 'Szene: ' + JSON.stringify([r.szene, r.hand]));
  expect(r.laeuft && r.zaehlt && r.eigener, 'Muster: ' + JSON.stringify(r)); expect(r.aus && r.wieder && r.akzent, 'Aus/an: ' + JSON.stringify(r)); expect(!errors.length, errors.join(' | ')); await ctx.close();
});

test('5.58: Welle - „hinein"/„heraus" im Text, Muster-Vorschau, Edge 2 kann die neuen Muster auch', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300, store: { companion_edgeStrength: '100' } });
  const r = await page.evaluate(() => {
    welle.ws = { readyState: 1, bufferedAmount: 0, send() {} };
    const w = t => w7WordCues(t).map(x => x.dir).join(',');
    const o = { a: w('Ich schiebe ihn ganz langsam hinein. Dann ziehe ich ihn wieder heraus.'), b: w('Ich drücke dir ein Glas in die Hand und ziehe mich aus.'), c: w('Nein, ich schiebe ihn noch nicht hinein.'), d: w('Vorsichtig führe ich ihn ein.') };
    const stumm = Object.keys(W7_MUSTER).filter(k => { let m = 0; for (let t = 0; t < 14; t += 0.05) for (let c = 0; c < 7; c++) { const v = w7Muster(W7_MUSTER[k][0], c, t); if (!(v >= -0.2 && v <= 1.05)) return true; m = Math.max(m, v); } return m < 0.3; });
    edgeCommand('edge kreisen 5s'); const l = []; for (let i = 0; i < 18; i++) { edge.override.t0 = Date.now() - i * 100; l.push(edgeFollowLevels(0.1)); } o.edge2 = Math.max(...l.map(x => x[0])) > 10 && Math.max(...l.map(x => x[1])) > 10;
    edgeCommand('edge welle 5s'); o.alt = edge.override.kind; edge.override = null; const p = mvEdgeSim('rein', 4000); o.sim = p[0][1] < p[p.length - 1][1]; o.lieb = w7Lieblinge('Vanessa').length === 2 && w7Lieblinge('Vanessa').join() === w7Lieblinge('Vanessa').join(); o.liste = document.querySelectorAll('#welleMuster option').length; welle.ws = null; return Object.assign(o, { stumm });
  });
  expect(r.a === 'rein,raus' && r.b === '' && r.c === '' && r.d === 'rein', 'Worte: ' + JSON.stringify(r)); expect(!r.stumm.length, 'Muster: ' + r.stumm); expect(r.edge2 && r.alt === 'welle' && r.sim && r.lieb && r.liste === 29, 'Edge/Vorschau: ' + JSON.stringify(r));
  expect(!errors.length, errors.join(' | ')); await ctx.close();
});

test('The Handy (Cloud): Verbindung, HDSP-Modus, Position aus TCode, Aufsatz im Protokoll', async ({ browser, base }) => {
  const calls = [];
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, settle: 300, store: { companion_d1_ip: 'handy:TestKey123', companion_d1_sleeve: 'handy-truegrip2' } });
  await page.route('https://www.handyfeeling.com/**', route => {
    const req = route.request(), path = new URL(req.url()).pathname.replace('/api/handy/v2/', '');
    calls.push({ m: req.method(), path, key: req.headers()['x-connection-key'], body: req.postData() });
    const body = path === 'connected' ? { connected: true } : path === 'info' ? { fwVersion: '3.2.3', fwStatus: 0 } : path === 'mode' ? { result: 0 } : path === 'hdsp/xpt' ? { result: 0 } : {};
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  const r = await page.evaluate(async () => {
    device1.connectNow();
    for (let i = 0; i < 40 && !device1.isConnected(); i++) await new Promise(res => setTimeout(res, 100));
    const ok = device1.isConnected();
    device1.passMove(750, 400);
    await new Promise(res => setTimeout(res, 600));
    return { ok, proto: buildSessionExport(true).split('\n').find(l => /^Gerät 1:/.test(l)) };
  });
  const xpt = calls.filter(c => c.path === 'hdsp/xpt').map(c => JSON.parse(c.body));
  expect(r.ok, 'nicht verbunden; Aufrufe: ' + calls.map(c => c.m + ' ' + c.path).join(', '));
  expect(calls.some(c => c.path === 'mode' && /"mode":2/.test(c.body)) && calls.every(c => c.key === 'TestKey123'), 'Modus/Schlüssel: ' + JSON.stringify(calls.slice(0, 5)));
  expect(xpt.length >= 1 && xpt.some(b => b.position > 0 && b.duration > 0 && b.stopOnTarget === true), 'xpt: ' + JSON.stringify(xpt));
  expect(/The Handy über Cloud/.test(r.proto) && /Aufsatz: The Handy TrueGrip Gen 2/.test(r.proto), 'Protokoll: ' + r.proto);
  expect(!errors.length, errors.join(' | '));
  await ctx.close();
});

test('5.12: Sprechproben (4 Sätze, geprüft), Steckbrief am Ende der Anweisung', async ({ browser, base }) => {
  fake.reply = () => '1. Na, da bist du ja endlich.\n2. Ein Moderatorin wie ich wartet meanwhile nicht gern.\n- Komm näher, ich beiße nur ein bisschen.\n„Sag mir, was du willst."';
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true, venice: true });
  const r = await page.evaluate(async () => {
    const s = await samplesFor({ name: 'Vera Test', notes: 'frech', styleExamples: '' });
    characters.push({ name: 'Vera Test', core: 'Frech und direkt. Liebt Kontrolle.', styleExamples: 'Na, Kleiner?\nKomm her.' });
    const b = castReminderBlock();
    characters.pop();
    return { s, b };
  });
  fake.reply = null;
  expect(r.s.split('\n').length === 4 && /Eine Moderatorin wie ich wartet derweil/.test(r.s) && !/^\d/.test(r.s), 'Proben: ' + r.s);
  expect(/SO BLEIBT IHR EUCH TREU/.test(r.b) && /Vera: Frech und direkt\./.test(r.b) && /Na, Kleiner\?/.test(r.b), 'Steckbrief: ' + r.b);
  expect(!errors.length, errors.join(' | '));
  await ctx.close();
});

test('Gedächtnis aufräumen: findet Test/Technik und Doppeltes, behält verbundene Augen', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true });
  const r = await page.evaluate(() => {
    setFigureMemory('fx1', '1.12. Til hat heute nur ein Testgespräch geführt\n2.12. Band ihm mit verbundenen Augen eine Seidenbinde um\n3.12. Band ihm die Augen mit einer Seidenbinde zu, verbundenen Augen\n4.12. Til mag langsame Musik');
    const f = memCleanFind().filter(x => x.id === 'fx1').map(x => x.why + ':' + x.line.slice(0, 12));
    return f;
  });
  expect(r.length === 2 && /Test\/Technik:1\.12/.test(r[0]) && /doppelt:3\.12/.test(r[1]), 'gefunden: ' + r.join(' | '));
  expect(!errors.length, errors.join(' | '));
  await ctx.close();
});

test('5.05: Zustimmungslaute, Satz-Prüfung, Testgespräch, schon erwähnte Erinnerungen, Regie', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true });
  const r = await page.evaluate(() => {
    const out = {};
    out.bc = [isBackchannel('Mhm.'), isBackchannel('ja genau'), isBackchannel('Nein, komm her'), hardBargeWords('Nein!')];
    out.fix = fixLine('Ein Moderatorin wartet meanwhile, explizit.');
    history.length = 0;
    history.push({ role: 'assistant', content: 'Vera: Weißt du noch, die schwarze Seidenbinde über deinen Augen?' });
    history.push({ role: 'user', content: 'Til: Erzähl mir vom Strandausflug' });
    out.mem = memFresh('fx-test', '1.12. Band ihm eine schwarze Seidenbinde über die Augen\n2.12. Strandausflug mit Picknick und Sonnenuntergang\n3.12. Mag langsame Musik');
    const before = characters.slice();
    characters.push({ name: 'Anna Test', figureId: 'a1' }, { name: 'Bea Test', figureId: 'b1' });
    history.push({ role: 'user', content: 'Til: Anna, komm her' });
    out.regie = regieBlock(false);
    characters.length = 0; before.forEach(c => characters.push(c));
    addUserMsg('Das ist ein Testgespräch');
    out.test = testConvOn();
    return out;
  });
  expect(r.bc.join() === 'true,true,false,true', 'Zustimmung/Nein: ' + r.bc.join());
  expect(r.fix === 'Eine Moderatorin wartet derweil,.' || /^Eine Moderatorin wartet derweil/.test(r.fix), 'Satz-Prüfung: ' + r.fix);
  expect(!/Seidenbinde/.test(r.mem) && /^2\.12\. Strandausflug/.test(r.mem), 'Erinnerungen: ' + r.mem);
  expect(/höchstens (zwei|drei)/.test(r.regie) && /Anna angesprochen/.test(r.regie), 'Regie: ' + r.regie);
  expect(r.test === true, 'Testgespräch nicht erkannt');
  expect(!errors.length, errors.join(' | '));
  await ctx.close();
});

test('FapTap: vollständiger Mitschnitt mit Markierung und ⭐, als CSV', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true });
  const r = await page.evaluate(() => {
    for (let i = 0; i < 80; i++) ftbHandle(`L0${i % 2 ? '900' : '100'}I400`);
    ftbFullMark('fire'); ftbFull.cur.good = true;
    const c = ftbFull.cur; ftbFullFinish('Test');
    return { rows: c.rows.length, csv: ftbFullCsv(c), name: ftbFullName(c), last: ftbFull.last === c };
  });
  expect(r.rows === 80 && r.last, 'Zeilen: ' + r.rows);
  expect(/t_ms,pos,dauer_ms,puls,atmung\n0,100,400,,\n/.test(r.csv), 'CSV-Anfang: ' + r.csv.slice(0, 400));
  expect(/fire/.test(r.csv) && /ganzes Video gut: ja/.test(r.csv), 'Markierungen fehlen');
  expect(/^faptap\/\d{4}-\d\d-\d\d_\d{6}_gut\.csv$/.test(r.name), 'Name: ' + r.name);
  expect(!errors.length, errors.join(' | '));
  await ctx.close();
});

test('Anrede: „Nennt mich nicht Surfbube" wird dauerhaft gemerkt und aus dem Gedächtnis gefiltert', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true });
  const r = await page.evaluate(() => {
    history.push({ role: 'user', content: 'Til: Nennt mich nicht surfbube' });
    const rule = addressRule();
    const mem = dropBanned('Nennt ihn goldblonder Surfbube.\nMag es langsam.');
    history.push({ role: 'user', content: 'Til: keine Kosenamen bitte' }); addressRule();
    return { rule, mem, list: bannedNames() };
  });
  expect(/NIE „surfbube“/.test(r.rule), 'Regel: ' + r.rule);
  expect(r.mem === 'Mag es langsam.', 'Gedächtnis: ' + r.mem);
  expect(r.list.includes('*'), 'Liste: ' + r.list.join(','));
  expect(!errors.length, errors.join(' | '));
  await ctx.close();
});

test('Aufräumen: alte, ausgewertete Gesprächsprotokolle werden nach 14 Tagen gelöscht, neue und unausgewertete bleiben', async ({ browser, base }) => {
  const { ctx, page, errors } = await newPage(browser, base, { noSpeech: true });
  const r = await page.evaluate(async () => {
    const d = 86400000, now = Date.now();
    await wbPutSession({ id: now - 20 * d, start: now - 20 * d, end: now - 20 * d, protocol: 'alt', analyzedAt: now - 19 * d });
    await wbPutSession({ id: now - 18 * d, start: now - 18 * d, end: now - 18 * d, protocol: 'alt, nicht ausgewertet' });
    await wbPutSession({ id: now - 3 * d, start: now - 3 * d, end: now - 3 * d, protocol: 'neu', analyzedAt: now - 3 * d });
    const n = await wbPruneSessions();
    return { n, left: (await wbAllSessions()).map(s => s.protocol) };
  });
  expect(r.n === 1, 'gelöscht: ' + r.n);
  expect(r.left.includes('neu') && r.left.includes('alt, nicht ausgewertet') && !r.left.includes('alt'), 'übrig: ' + r.left.join(', '));
  expect(!errors.length, errors.join(' | '));
  await ctx.close();
});

test('Berichte für Claude: Sitzung mit Gesprächstext ins private Repo, öffentliches abgelehnt, erledigt.json hakt ab', async ({ browser, base }) => {
  const store = { files: {}, seq: 0 };
  const done = Buffer.from(JSON.stringify([{ v: '9.99', ids: ['W-1'], text: 'Testpunkt behoben' }])).toString('base64');
  store.files['erledigt.json'] = { sha: 's0', content: done };
  const cfg = { companion_syncRepo: 'test/notizen-daten', companion_syncToken: 'test-attrappe', companion_syncReportOn: '0' };
  const { ctx, errors, page } = await newPage(browser, base, { github: fakeGitHub(store), store: cfg });
  try {
    const r = await page.evaluate(async () => {
      wb.data.items.push({ id: 'W-1', kind: 'auto', sev: 'hoch', title: 'Test', status: 'offen', t: Date.now(), last: Date.now(), count: 1, sessions: [], version: '1', evidence: [] });
      enterLive({}); for (let i = 0; i < 6; i++) logEvent('msg', { role: i % 2 ? 'assistant' : 'user', text: 'Gesprächszeile Nummer ' + i });
      await wbSaveNow(true);
      const repo = rpCfg().repo; const n = await rpUpload(true);
      return { repo, n, status: rp.status, item: wb.data.items.find(x => x.id === 'W-1').status, log: buildSessionExport() };
    });
    expect(r.repo === 'test/notizen-berichte', 'Repo nicht abgeleitet: ' + r.repo);
    expect(r.n >= 1, 'nichts hochgeladen: ' + r.status);
    const sess = Object.keys(store.files).find(k => /^sitzungen\/.*\.md$/.test(k));
    expect(sess, 'Sitzungsdatei fehlt: ' + Object.keys(store.files).join(','));
    const txt = Buffer.from(store.files[sess].content, 'base64').toString('utf8');
    expect(/Gesprächszeile Nummer 3/.test(txt), 'Gesprächstext fehlt im Upload');
    expect(store.files['werkstattbuch.md'], 'Werkstattbuch fehlt');
    expect(r.item === 'erledigt', 'erledigt.json nicht angewendet');
    expect(/Claude meldet behoben/.test(r.log), 'Rückmeldung nicht im Protokoll');
    const again = await page.evaluate(() => { localStorage.setItem('companion_syncReportOn', '1'); return rpUpload(false); });
    expect(again === 0, 'laufende/unveränderte Sitzung erneut hochgeladen: ' + again);
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
  const P = await newPage(browser, base, { github: fakeGitHub({ files: {}, seq: 0 }, { public: true }), store: cfg });
  try {
    const s = await P.page.evaluate(async () => { await rpUpload(true); return rp.status; });
    expect(/ÖFFENTLICH/.test(s), 'öffentliches Repo nicht abgelehnt: ' + s);
  } finally { await P.ctx.close(); }
});

test('Geräte-Abgleich: zwei Geräte gleichen verschlüsselt ab; öffentliches Repository und falsches Kennwort werden abgelehnt', async ({ browser, base }) => {
  const store = { files: {}, seq: 0 };
  const cfg = (pass, extra) => Object.assign({ companion_syncRepo: 'test/abgleich', companion_syncToken: 'test-attrappe', companion_syncPass: pass, companion_syncOn: '1', companion_syncImages: '0' }, extra || {});
  const waitSync = page => page.waitForFunction(() => typeof sync !== 'undefined' && !sync.busy && (sync.lastAt > 0 || /ging nicht|ÖFFENTLICH|passt nicht/.test(sync.status || '')), null, { timeout: 30000 });
  // Gerät A legt einen Wert an und lädt hoch
  const A = await newPage(browser, base, { github: fakeGitHub(store), store: cfg('gemeinsam-123', { companion_testWert: 'von-A' }) });
  try {
    await A.page.evaluate(() => syncNow('test')); await waitSync(A.page);
    expect(store.files['core.bin'] && store.files['check.bin'], 'A hat nichts hochgeladen: ' + (await A.page.evaluate(() => sync.status)));
    const raw = Buffer.from(store.files['core.bin'].content, 'base64').toString('latin1');
    expect(!/von-A|companion_/.test(raw), 'Abgleich-Datei auf GitHub ist nicht verschlüsselt');
    expect(!A.errors.length, 'Fehler A: ' + A.errors.join(' | '));
  } finally { await A.ctx.close(); }
  // Gerät B holt ihn sich
  const B = await newPage(browser, base, { github: fakeGitHub(store), store: cfg('gemeinsam-123') });
  try {
    await B.page.evaluate(() => syncNow('test')).catch(() => {});
    await sleep(3500);   // nach dem Übernehmen lädt die App neu
    await B.page.waitForFunction(() => typeof APP_VERSION === 'string', null, { timeout: 20000 });
    expect(await B.page.evaluate(() => localStorage.getItem('companion_testWert')) === 'von-A', 'B hat den Wert von A nicht übernommen');
  } finally { await B.ctx.close(); }
  // Öffentliches Repository: nichts schreiben
  const puts = store.puts;
  const C = await newPage(browser, base, { github: fakeGitHub(store, { public: true }), store: cfg('gemeinsam-123') });
  try {
    await C.page.evaluate(() => { sync.privOk = ''; return syncNow('test'); }); await waitSync(C.page);
    expect(/ÖFFENTLICH/.test(await C.page.evaluate(() => sync.status)) && store.puts === puts, 'Abgleich in ein öffentliches Repository wurde nicht verhindert');
  } finally { await C.ctx.close(); }
  // Falsches Kennwort: ablehnen, nichts überschreiben
  const D = await newPage(browser, base, { github: fakeGitHub(store), store: cfg('anderes-456') });
  try {
    await D.page.evaluate(() => syncNow('test')); await waitSync(D.page);
    expect(/passt nicht/.test(await D.page.evaluate(() => sync.status)) && store.puts === puts, 'falsches Abgleich-Kennwort wurde nicht erkannt');
  } finally { await D.ctx.close(); }
});

test('Geschichte: aus der Besetzung eine kurze Geschichte schreiben und anzeigen', async ({ browser, base }) => {
  const { ctx, errors, page } = await newPage(browser, base, { venice: true, store: { companion_muted: 'true', companion_storyImages: 'false' } });
  try {
    fake.reply = () => 'Erzähler: Es war spät, und der Regen klopfte leise ans Fenster.\n' + fake.name + ': Bleib noch ein bisschen, ja?\nErzähler: Sie lächelte und rückte näher.';
    await page.evaluate(() => { enterStory(); document.querySelectorAll('.sheet-wrap').forEach(s => s.style.display = 'none'); });
    fake.name = await page.evaluate(() => castNames()[0]);
    await page.evaluate(() => { els.storyIdea.value = 'Ein ruhiger Abend zu zweit.'; els.storyLength.value = '1'; els.storyCastMode.value = 'bestehend'; if (els.storyImages) els.storyImages.checked = false; els.genStoryBtn.click(); });
    await page.waitForFunction(() => story.chunks && story.chunks.length >= 2, null, { timeout: 20000 });
    const r = await page.evaluate(() => ({ n: story.chunks.length, roles: [...new Set(story.chunks.map(c => c.role))], shown: els.storyText.textContent.length }));
    expect(r.n >= 2 && r.shown > 40, 'Geschichte nicht entstanden/angezeigt: ' + JSON.stringify(r));
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { fake.reply = null; await ctx.close(); }
});

test('Hörspiel: startet mit Welt und Besetzung, die Figuren sprechen', async ({ browser, base }) => {
  const { ctx, errors, page } = await newPage(browser, base, { venice: true, noSpeech: true, store: { companion_muted: 'true' } });
  try {
    await page.evaluate(() => startHoerspiel());
    fake.name = await page.evaluate(() => aiCast()[0].name);   // die Ersatz-KI spricht als jemand aus der Besetzung
    await page.waitForFunction(() => hsp.active && document.querySelector('.msg-row .msg.char'), null, { timeout: 25000 });
    const r = await page.evaluate(() => ({ world: hsp.world && hsp.world[1], cast: aiCast().length, mode: currentMode }));
    expect(r.world && r.cast >= 1 && r.mode === 'live', 'Hörspiel nicht richtig gestartet: ' + JSON.stringify(r));
    expect(!errors.length, 'Fehler: ' + errors.join(' | '));
  } finally { await ctx.close(); }
});

// ---------- Ablauf ----------
(async () => {
  const server = await startServer();
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await playwright.chromium.launch();
  let ok = 0, bad = 0;
  const t0 = Date.now();
  const teil = (process.env.TEIL || '1/1').split('/').map(Number);   // z. B. TEIL=2/3: nur jeder dritte Test, für parallele Läufe
  for (const t of T.filter(t => !filter || t.name.toLowerCase().includes(filter)).filter((_, i) => i % teil[1] === teil[0] - 1)) {
    const s = Date.now();
    try {
      await t.fn({ browser, base });
      ok++; console.log(`  ✓ ${t.name}  (${((Date.now() - s) / 1000).toFixed(1)} s)`);
    } catch (e) {
      bad++; console.log(`  ✗ ${t.name}\n      → ${String(e.message || e).slice(0, 400)}`);
    }
  }
  await browser.close();
  server.close();
  console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  process.exit(bad ? 1 : 0);
})();

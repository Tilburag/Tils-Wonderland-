// =====================================================================
// ======================= 🌠 VERSUCHUNG (Arcade) =======================
// =====================================================================
// Ein echtes Spiel: Du bist der Mond am unteren Rand, sie steht oben und
// wirft dir ihre Versuchungen entgegen - Küsse, Hände, Zungen, Federn,
// Flammen. Weich aus oder schieß sie mit kühlen Tropfen weg. Jeder Treffer
// wird sofort zur Bewegung des Geräts, und Treffer kurz hintereinander
// stapeln sich zu immer wilderen Folgen. Alle 30 Sekunden wird es schneller,
// dichter und verrückter. Das Spiel endet erst, wenn du gekommen bist -
// gezählt wird, wie lange und wie gut du durchgehalten hast.
const AR_TYPES = {
  feather: { emoji: '🪶', name: 'Necken', hp: 1, r: 17, from: 1, w: 3, dur: 2600,
    move: L => ({ low: 520, high: 820, bpm: Math.min(80, 26 + L * 5), texture: 'smooth' }) },
  kiss: { emoji: '💋', name: 'Küsse an der Spitze', hp: 1, r: 18, from: 1, w: 5, dur: 2300,
    move: L => ({ low: 720, high: 985, bpm: Math.min(200, 85 + L * 12), texture: 'smooth' }) },
  hand: { emoji: '🖐️', name: 'Ihre Hand', hp: 2, r: 20, from: 1, w: 4, dur: 3000,
    move: L => ({ low: 60, high: 960, bpm: Math.min(170, 48 + L * 11), texture: 'smooth' }) },
  heart: { emoji: '💗', name: 'Pulsieren', hp: 1, r: 17, from: 2, w: 3, dur: 2600,
    move: L => ({ low: 300, high: 900, bpm: Math.min(170, 70 + L * 9), texture: 'pulse' }) },
  tongue: { emoji: '👅', name: 'Zunge', hp: 1, r: 17, from: 2, w: 3, dur: 1900,
    move: L => ({ low: 830, high: 990, bpm: Math.min(230, 150 + L * 10), texture: 'tremor' }) },
  fire: { emoji: '🔥', name: 'Vollgas', hp: 3, r: 22, from: 3, w: 2, dur: 3600,
    move: L => ({ low: 30, high: 990, bpm: Math.min(220, 115 + L * 12), texture: 'smooth' }) },
};
const AR_POWERS = {
  ice: { emoji: '❄️', name: 'Eisatem', ms: 9000 },
  shield: { emoji: '🛡️', name: 'Schutzschild', ms: 6500 },
  slow: { emoji: '⏳', name: 'Zeitlupe', ms: 6500 },
  moon: { emoji: '🌙', name: 'Mondbombe', ms: 0 },
};
const AR_LINES = {
  start: ['Na komm. Weich mir aus, wenn du kannst.', 'Mal sehen, wie lange du mir entkommst.', 'Ich hab heute ziemlich viel für dich.'],
  hit: ['Erwischt.', 'Da hab ich dich.', 'Zu langsam.', 'Spürst du das?', 'Noch einer …', 'Du kannst mir nicht ausweichen.', 'Mmh, genau da.', 'Und wieder.'],
  combo: ['Hör nicht auf zu zappeln.', 'Das ist erst der Anfang.', 'Gleich noch mal.', 'So schnell hintereinander … hältst du das aus?'],
  dodge: ['Nicht schlecht … noch.', 'Du weichst mir aus? Frech.', 'Wie lange hältst du das durch?', 'Irgendwann krieg ich dich.'],
  level: ['Jetzt wird es ernst.', 'Ich werde schneller.', 'Mehr davon.', 'Bereit für die nächste Runde?'],
  power: ['Ein Schild? Das hält nicht lange.', 'Eis? Mir wird nur heißer.', 'Schummeln gilt nicht.'],
  boss: ['Jetzt komm ich selbst.', 'Halt still für mich.', 'Alles auf einmal.'],
  edge: ['Schon kurz davor? Ich warte.', 'Atme. Noch nicht.'],
  end: ['Da bist du ja gekommen. Gut gemacht.', 'Ich hab gewonnen. Aber du auch.', 'So lange hast du durchgehalten … nicht schlecht.'],
};
const ar = { active: false };
function arScores() { try { return JSON.parse(localStorage.getItem('companion_arcade') || '[]'); } catch (e) { return []; } }
function arBest() { return arScores().reduce((a, x) => Math.max(a, x.score || 0), 0); }

function arChoose() {
  try { const r = blockedReason(); if (r) { showLimitScreen(r); return; } } catch (e) { quietErr(e); }
  const pool = pickFigures(999).sort((a, b) => latestVersion(a).name.localeCompare(latestVersion(b).name));
  if (!pool.length) { alert('Keine Figur für das Spiel.'); return; }
  openFigurePicker({
    title: '🌠 Wer wirft dir ihre Versuchungen zu?', hint: 'Weich aus oder schieß sie weg - jeder Treffer bewegt das Gerät. Es endet, wenn du gekommen bist.',
    items: pool.map(f => figurePickItem(f)), random: () => [pickFigures(1)[0]].filter(Boolean).map(f => f.id),
    onDone: ids => { const f = getFigure(ids[0]); if (f) openArcade(f); },
  });
}

function arView() {
  let v = document.getElementById('arcadeView');
  if (v) return v;
  v = document.createElement('div');
  v.id = 'arcadeView';
  v.style.cssText = 'display:none; position:fixed; inset:0; z-index:2046; background:#07040a; color:#fff; overflow:hidden; touch-action:none; user-select:none; -webkit-user-select:none; font-family:var(--font-body, sans-serif);';
  v.innerHTML = `
    <canvas id="arCanvas" style="position:absolute; inset:0; width:100%; height:100%; display:block;"></canvas>
    <div style="position:absolute; left:0; right:0; top:0; padding:calc(env(safe-area-inset-top, 0px) + 10px) 12px 0; display:flex; align-items:center; gap:8px; pointer-events:none;">
      <button type="button" id="arClose" aria-label="Pause" style="pointer-events:auto; width:40px; height:40px; border-radius:50%; border:1px solid rgba(255,255,255,0.25); background:rgba(0,0,0,0.45); color:#fff; font-size:16px;">❚❚</button>
      <div style="flex:1; min-width:0;">
        <div id="arScore" style="font:700 22px/1 var(--font-body, sans-serif); font-variant-numeric:tabular-nums; text-shadow:0 2px 8px #000;">0</div>
        <div id="arMeta" style="font-size:11.5px; color:#e9d6dc; text-shadow:0 1px 4px #000; margin-top:3px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;"></div>
      </div>
      <div id="arPowers" style="display:flex; gap:4px; font-size:18px;"></div>
    </div>
    <div id="arToast" style="position:absolute; left:0; right:0; top:38%; text-align:center; font:700 20px var(--font-display, serif); text-shadow:0 2px 12px #000; pointer-events:none; opacity:0; transition:opacity .3s;"></div>
    <div style="position:absolute; left:0; right:0; bottom:0; padding:0 12px calc(env(safe-area-inset-bottom, 0px) + 12px); display:flex; gap:8px; pointer-events:none;">
      <button type="button" id="arEdge" style="pointer-events:auto; flex:1; height:46px; border-radius:23px; border:1px solid rgba(255,255,255,0.25); background:rgba(20,10,16,0.7); color:#fff; font-size:14px;">🔥 Kurz davor</button>
      <button type="button" id="arCame" style="pointer-events:auto; flex:1; height:46px; border-radius:23px; border:1px solid #d0516a; background:rgba(208,81,106,0.85); color:#fff; font-size:14px; font-weight:600;">💦 Gekommen</button>
    </div>
    <div id="arPanel" style="display:none; position:absolute; inset:0; background:rgba(7,4,10,0.86); align-items:center; justify-content:center; padding:24px; box-sizing:border-box;"></div>`;
  document.body.appendChild(v);
  return v;
}

async function openArcade(figure) {
  if (ar.active) return;
  try { interruptPlayback(); } catch (e) { quietErr(e); }
  const v = arView();
  const fv = latestVersion(figure);
  const me = meFigure();
  ar.backup = stageBackup();
  characters = [me ? characterFromVersion(me) : null, characterFromVersion(figure)].filter(Boolean);
  memFlush();
  history = []; readyGate = 'ready'; sceneStep = INTRO_STEPS + 1;
  Object.assign(ar, {
    active: true, paused: false, over: false, fig: figure, name: fv.name, me: me ? latestVersion(me).name.split(' ')[0] : '',
    canvas: v.querySelector('#arCanvas'), t: 0, last: 0, score: 0, mult: 1, multT: 0, hits: 0, kills: 0, level: 1,
    enemies: [], shots: [], parts: [], powers: [], floats: [], stars: [], player: null, target: null,
    spawnT: 0.8, shotT: 0, powT: 9, bossT: 75, boss: null, ice: 0, shield: 0, slow: 0, edgeSlow: 0,
    burstUntil: 0, burstLevel: 0, burstTimer: null, lastLine: 0, shake: 0, flash: 0, heat: 0, noHitT: 0, img: null, raf: 0,
  });
  // Ihr Porträt oben als Quelle der Versuchungen
  try { const u = await hiResUrl(fv); if (u) { const im = new Image(); im.onload = () => { ar.img = im; }; im.src = u; } } catch (e) { quietErr(e); }
  v.style.display = 'block';
  arResize();
  for (let i = 0; i < 90; i++) ar.stars.push({ x: Math.random(), y: Math.random(), z: 0.3 + Math.random() * 0.7 });
  ar.player = { x: ar.W / 2, y: ar.H * 0.8 };
  ar.target = { x: ar.player.x, y: ar.player.y };
  arBind(v);
  [device1, device2].forEach(d => { try { d.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); } });
  noteRecent('arcade'); noteSession('arcade', 'Versuchung mit ' + fv.name, [fv.name.split(' ')[0]]);
  arToast(`${fv.name.split(' ')[0]} wartet …`, 1600);
  setTimeout(() => arSay('start'), 600);
  ar.last = performance.now();
  ar.raf = requestAnimationFrame(arLoop);
}

function arResize() {
  const c = ar.canvas; if (!c) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  ar.W = c.clientWidth || innerWidth; ar.H = c.clientHeight || innerHeight; ar.dpr = dpr;
  c.width = Math.round(ar.W * dpr); c.height = Math.round(ar.H * dpr);
  ar.ctx = c.getContext('2d'); ar.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', () => { if (ar.active) arResize(); });

function arBind(v) {
  if (v._bound) return; v._bound = true;
  const c = v.querySelector('#arCanvas');
  const move = e => {
    if (!ar.active || ar.paused) return;
    const r = c.getBoundingClientRect();
    // Finger etwas unter dem Mond - so verdeckt der Daumen ihn nicht
    ar.target = { x: e.clientX - r.left, y: Math.max(ar.H * 0.45, Math.min(ar.H - 110, e.clientY - r.top - 70)) };
  };
  c.addEventListener('pointerdown', e => { try { c.setPointerCapture(e.pointerId); } catch (x) { quietErr(x); } move(e); });
  c.addEventListener('pointermove', move);
  v.querySelector('#arClose').onclick = () => arPause();
  v.querySelector('#arEdge').onclick = () => arEdge();
  v.querySelector('#arCame').onclick = () => arEnd(true);
}

// ---------- Spielschleife ----------
function arLoop(now) {
  if (!ar.active) return;
  let dt = Math.min(0.05, (now - ar.last) / 1000); ar.last = now;
  if (!ar.paused && !ar.over) arStep(dt);
  arDraw();
  ar.raf = requestAnimationFrame(arLoop);
}
function arRand(a, b) { return a + Math.random() * (b - a); }
function arStep(dt) {
  const slowF = (ar.slow > 0 || ar.edgeSlow > 0) ? 0.38 : 1;
  const gdt = dt * slowF;
  ar.t += dt;
  ['ice', 'shield', 'slow', 'edgeSlow'].forEach(k => { if (ar[k] > 0) ar[k] = Math.max(0, ar[k] - dt * 1000); });
  // Level alle 30 s
  const L = 1 + Math.floor(ar.t / 30);
  if (L > ar.level) { ar.level = L; arToast(`Stufe ${L}`, 1400); arSay('level'); }
  // Punkte: Überleben, Multiplikator ohne Treffer
  ar.noHitT += dt;
  ar.multT += dt;
  if (ar.multT >= 10) { ar.multT = 0; ar.mult = Math.min(5, ar.mult + 0.5); }
  ar.score += dt * 10 * ar.mult;
  // Mond folgt dem Finger
  const p = ar.player;
  p.x += (ar.target.x - p.x) * Math.min(1, dt * 14);
  p.y += (ar.target.y - p.y) * Math.min(1, dt * 14);
  // Schießen
  ar.shotT -= dt;
  if (ar.shotT <= 0) {
    ar.shotT = ar.ice > 0 ? 0.16 : 0.28;
    const spread = ar.ice > 0 ? [-0.28, 0, 0.28] : [0];
    spread.forEach(a => ar.shots.push({ x: p.x, y: p.y - 18, vx: Math.sin(a) * 520, vy: -Math.cos(a) * 520, ice: ar.ice > 0 }));
  }
  ar.shots.forEach(s => { s.x += s.vx * dt; s.y += s.vy * dt; });
  ar.shots = ar.shots.filter(s => s.y > -20 && s.x > -20 && s.x < ar.W + 20);
  // Gegner erzeugen
  ar.spawnT -= gdt;
  if (ar.spawnT <= 0) {
    ar.spawnT = Math.max(0.22, 1.25 - 0.11 * L) * arRand(0.7, 1.2);
    arSpawn(L);
    if (L >= 4 && Math.random() < 0.18) arFormation(L);
  }
  // Ihr großer Auftritt (Boss-Salve)
  ar.bossT -= dt;
  if (ar.bossT <= 0 && L >= 2) { ar.bossT = Math.max(40, 70 - L * 4); ar.boss = { t: 0, dur: 7 + L * 0.5 }; arToast(`${ar.name.split(' ')[0]} kommt selbst`, 1500); arSay('boss'); }
  if (ar.boss) {
    ar.boss.t += gdt;
    if ((ar.boss.k = (ar.boss.k || 0) + gdt) > Math.max(0.09, 0.22 - L * 0.012)) {
      ar.boss.k = 0;
      const ang = ar.boss.t * 3.1;
      ['heart', 'kiss'].forEach((ty, i) => {
        const a = ang + i * Math.PI;
        ar.enemies.push(arEnemy(ty, ar.W / 2, 78, Math.cos(a) * 110, 150 + L * 12, 'straight', L));
      });
    }
    if (ar.boss.t > ar.boss.dur) ar.boss = null;
  }
  // Power-ups
  ar.powT -= dt;
  if (ar.powT <= 0) {
    ar.powT = arRand(11, 17);
    const keys = Object.keys(AR_POWERS).filter(k => k !== 'moon' || Math.random() < 0.35);
    const k = keys[Math.floor(Math.random() * keys.length)];
    ar.powers.push({ k, x: arRand(30, ar.W - 30), y: -20, vy: 110, r: 18 });
  }
  ar.powers.forEach(o => { o.y += o.vy * gdt; o.x += Math.sin((ar.t + o.y / 50) * 2) * 30 * gdt; });
  ar.powers = ar.powers.filter(o => {
    if (Math.hypot(o.x - p.x, o.y - p.y) < o.r + 20) { arPower(o.k); return false; }
    return o.y < ar.H + 30;
  });
  // Gegner bewegen
  ar.enemies.forEach(e => {
    e.age += gdt;
    if (e.kind === 'zigzag') { e.x = e.x0 + Math.sin(e.age * e.freq) * e.amp; e.y += e.vy * gdt; }
    else if (e.kind === 'homing') {
      const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
      e.vx += (dx / d) * 90 * gdt; e.vy += (dy / d) * 40 * gdt;
      const sp = Math.hypot(e.vx, e.vy), max = 170 + L * 14; if (sp > max) { e.vx *= max / sp; e.vy *= max / sp; }
      e.x += e.vx * gdt; e.y += e.vy * gdt;
    } else { e.x += e.vx * gdt; e.y += e.vy * gdt; }
    e.rot += e.spin * gdt;
  });
  // Treffer durch Schüsse
  for (const s of ar.shots) {
    for (const e of ar.enemies) {
      if (e.dead || Math.hypot(s.x - e.x, s.y - e.y) > e.r + 6) continue;
      s.y = -999; e.hp -= s.ice ? 2 : 1; e.flash = 0.12;
      if (e.hp <= 0) {
        e.dead = true; ar.kills++; ar.score += 25 * ar.mult;
        arBurstParts(e.x, e.y, e.type === 'fire' ? '#ffb347' : '#ff7aa2', 14);
        if (e.split && L >= 4) for (let k = -1; k <= 1; k += 2) ar.enemies.push(arEnemy('kiss', e.x, e.y, k * 120, e.vy * 0.9, 'straight', L, 0.7));
      }
    }
  }
  // Treffer am Mond
  for (const e of ar.enemies) {
    if (e.dead) continue;
    if (Math.hypot(e.x - p.x, e.y - p.y) < e.r * 0.8 + 13) {
      e.dead = true;
      if (ar.shield > 0) { arBurstParts(e.x, e.y, '#9fd8ff', 10); continue; }
      arHit(e);
    }
  }
  ar.enemies = ar.enemies.filter(e => !e.dead && e.y < ar.H + 40 && e.y > -80 && e.x > -60 && e.x < ar.W + 60);
  // Ausweich-Lob
  if (ar.noHitT > 25 && ar.t - ar.lastLine > 12) { ar.noHitT = 0; arSay('dodge'); }
  // Partikel
  ar.parts.forEach(q => { q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 120 * dt; q.life -= dt; });
  ar.parts = ar.parts.filter(q => q.life > 0);
  ar.floats.forEach(f => { f.y -= 30 * dt; f.life -= dt; });
  ar.floats = ar.floats.filter(f => f.life > 0);
  ar.shake = Math.max(0, ar.shake - dt * 2.5);
  ar.flash = Math.max(0, ar.flash - dt * 2);
  ar.heat = Math.max(0, ar.heat - dt * 0.02);
  arHud();
}
function arPickType(L) {
  const avail = Object.entries(AR_TYPES).filter(([, d]) => L >= d.from);
  const tot = avail.reduce((a, [, d]) => a + d.w, 0);
  let r = Math.random() * tot;
  for (const [k, d] of avail) { if ((r -= d.w) <= 0) return k; }
  return avail[0][0];
}
function arEnemy(type, x, y, vx, vy, kind, L, scale) {
  const d = AR_TYPES[type];
  return { type, x, y, x0: x, vx, vy, kind, age: 0, hp: d.hp, r: d.r * (scale || 1), rot: arRand(-0.4, 0.4), spin: arRand(-1.2, 1.2), freq: arRand(1.6, 3.2), amp: arRand(30, 80), flash: 0, split: type === 'kiss' && Math.random() < 0.3 };
}
function arSpawn(L) {
  const type = arPickType(L);
  const speed = (120 + L * 20) * arRand(0.85, 1.2);
  const kinds = ['straight'].concat(L >= 2 ? ['zigzag'] : []).concat(L >= 3 ? ['homing'] : []).concat(L >= 5 ? ['zigzag', 'homing'] : []);
  const kind = type === 'feather' ? 'zigzag' : kinds[Math.floor(Math.random() * kinds.length)];
  const x = arRand(26, ar.W - 26);
  const aim = kind === 'straight' && Math.random() < 0.35 ? (ar.player.x - x) / (ar.H * 0.8 / speed) : arRand(-30, 30);
  ar.enemies.push(arEnemy(type, x, 70, aim, speed, kind, L));
}
function arFormation(L) {
  const type = arPickType(L), n = 5, cx = arRand(80, ar.W - 80), sp = 130 + L * 16;
  for (let i = 0; i < n; i++) { const off = i - (n - 1) / 2; ar.enemies.push(arEnemy(type, cx + off * 34, 60 - Math.abs(off) * 26, 0, sp, 'straight', L, 0.85)); }
}

// ---------- Treffer = Bewegung ----------
function arHit(e) {
  const d = AR_TYPES[e.type];
  ar.hits++; ar.mult = 1; ar.multT = 0; ar.noHitT = 0;
  ar.shake = 1; ar.flash = 1; ar.heat = Math.min(1, ar.heat + 0.12);
  arBurstParts(ar.player.x, ar.player.y, '#ff4f7a', 18);
  try { navigator.vibrate && navigator.vibrate([30, 40, 60]); } catch (x) { quietErr(x); }
  const now = Date.now();
  // Treffer während einer laufenden Bewegung stapeln sich: länger, schneller, wilder
  const stacked = now < ar.burstUntil;
  ar.burstLevel = stacked ? Math.min(6, ar.burstLevel + 1) : 0;
  const base = d.move(ar.level);
  const boost = 1 + ar.burstLevel * 0.14;
  let req = Object.assign({}, base, { bpm: Math.min(230, Math.round(base.bpm * boost)) });
  // Überlagern statt ersetzen: trifft ein Zittern (Zunge) auf einen laufenden Hub (Hand, Vollgas) oder umgekehrt,
  // läuft der Hub über den ganzen Bereich weiter und zittert dabei (vorher sprang das Gerät in den kleinen Bereich)
  const prev = stacked ? ar.curReq : null, isVib = r => r && (r.texture === 'tremor' || r.texture === 'zitterhub'), isStroke = r => r && r.texture !== 'tremor' && (r.high - r.low) >= 250;
  if (prev && ((isVib(req) && (isStroke(prev) || prev.texture === 'zitterhub')) || (isStroke(req) && isVib(prev)))) {
    const st = isStroke(req) ? req : prev, vb = isVib(req) ? req : prev;
    req = { low: Math.min(st.low, vb.low), high: Math.max(st.high, vb.high), bpm: Math.min(200, Math.round(Math.max(st.bpm, 40) * boost)), texture: 'zitterhub', vib: Math.max(vb.vib || vb.bpm || 150, 150) };
  } else if (ar.burstLevel >= 3 && Math.random() < 0.5) req.texture = ['pulse', 'tremor', 'accel'][Math.floor(Math.random() * 3)];
  ar.curReq = req;
  const dur = Math.round(d.dur * (stacked ? 1 + ar.burstLevel * 0.35 : 1) * (1 + (ar.level - 1) * 0.06));
  ar.burstUntil = now + dur;
  ar.floats.push({ x: ar.player.x, y: ar.player.y - 40, text: d.name + (ar.burstLevel ? ` ×${ar.burstLevel + 1}` : ''), life: 1.4 });
  if (ar.edgeSlow <= 0) {
    [device1].forEach(dv => { try { dv.setMotion(req); } catch (x) { quietErr(x); } });
    clearTimeout(ar.burstTimer);
    ar.burstTimer = setTimeout(() => { if (ar.active && Date.now() >= ar.burstUntil - 50) { try { device1.setMotion({ texture: 'stop' }); } catch (x) { quietErr(x); } ar.burstLevel = 0; } }, dur);
  }
  logEvent('msg', { role: 'system', text: `Versuchung: Treffer ${d.name}${ar.burstLevel ? ' ×' + (ar.burstLevel + 1) : ''} (Stufe ${ar.level}) → ${req.low}-${req.high}@${req.bpm} ${req.texture}, ${(dur / 1000).toFixed(1)} s` });
  arSay(ar.burstLevel >= 2 ? 'combo' : 'hit');
}
function arPower(k) {
  const P = AR_POWERS[k];
  arToast(`${P.emoji} ${P.name}`, 1100);
  if (k === 'moon') {
    ar.enemies.forEach(e => { arBurstParts(e.x, e.y, '#ffe9a8', 6); ar.score += 10 * ar.mult; ar.kills++; });
    ar.enemies = [];
  } else ar[k] = P.ms;
  if (Math.random() < 0.6) arSay('power');
}
function arEdge() {
  if (!ar.active || ar.over) return;
  ar.edgeSlow = 7000;
  ar.enemies.forEach(e => { e.vy *= 0.6; });
  try { device1.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); }
  ar.burstUntil = 0;
  arToast('Durchatmen …', 1500);
  arSay('edge');
  try { hrRecordEvent('edge'); } catch (e) { quietErr(e); }
}
function arBurstParts(x, y, col, n) {
  for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = arRand(60, 220); ar.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, life: arRand(0.4, 0.9), col }); }
}

// ---------- Ihre Stimme ----------
function arSay(kind) {
  if (!ar.active) return;
  const now = ar.t;
  if (kind !== 'start' && kind !== 'end' && now - ar.lastLine < 5.5) return;
  if ((kind === 'hit') && Math.random() < 0.45) return;
  ar.lastLine = now;
  const list = AR_LINES[kind] || []; if (!list.length) return;
  let line = list[Math.floor(Math.random() * list.length)];
  if (ar.me && Math.random() < 0.3 && kind !== 'end') line = line.replace(/\.$/, ', ' + ar.me + '.');
  arToast(`„${line}"`, 1800, true);
  try { prepareSpeech(line, ar.name, false, { level: Math.min(2, Math.floor(ar.level / 2)) }).play().catch(quietErr); } catch (e) { quietErr(e); }
}

// ---------- Zeichnen ----------
function arDraw() {
  const c = ar.ctx; if (!c) return;
  const W = ar.W, H = ar.H;
  c.save();
  if (ar.shake > 0) c.translate(arRand(-6, 6) * ar.shake, arRand(-6, 6) * ar.shake);
  // Himmel: kühles Nachtblau, das mit Stufe und Treffern ins Glühen kippt
  const heat = Math.min(1, (ar.level - 1) * 0.09 + ar.heat);
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, `rgb(${Math.round(12 + 70 * heat)}, ${Math.round(8 + 6 * heat)}, ${Math.round(28 - 8 * heat)})`);
  g.addColorStop(1, `rgb(${Math.round(6 + 30 * heat)}, ${Math.round(4)}, ${Math.round(14)})`);
  c.fillStyle = g; c.fillRect(-10, -10, W + 20, H + 20);
  // Sterne, drei Tiefen
  const sp = (ar.slow > 0 || ar.edgeSlow > 0) ? 0.3 : 1;
  ar.stars.forEach(s => {
    if (!ar.paused && !ar.over) { s.y += (0.02 + s.z * 0.06) * sp * (1 + ar.level * 0.08) / 60; if (s.y > 1) { s.y = 0; s.x = Math.random(); } }
    c.globalAlpha = 0.25 + s.z * 0.6; c.fillStyle = '#fff';
    c.fillRect(s.x * W, s.y * H, s.z * 1.8, s.z * 1.8 + (ar.level > 4 ? s.z * 4 : 0));
  });
  c.globalAlpha = 1;
  // Sie, oben
  const pulse = 1 + Math.sin(ar.t * 3) * 0.04 + (ar.boss ? 0.08 : 0);
  const R = 34 * pulse, cx = W / 2, cy = 82;
  c.save();
  c.shadowColor = ar.boss ? '#ff4f7a' : '#d9ad62'; c.shadowBlur = 24;
  c.beginPath(); c.arc(cx, cy, R + 3, 0, Math.PI * 2); c.fillStyle = ar.boss ? '#ff4f7a' : '#d9ad62'; c.fill();
  c.restore();
  c.save(); c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.clip();
  if (ar.img) { const s = Math.max(2 * R / ar.img.width, 2 * R / ar.img.height); const iw = ar.img.width * s, ih = ar.img.height * s; c.drawImage(ar.img, cx - iw / 2, cy - R - (ih - 2 * R) * 0.15, iw, ih); }
  else { c.fillStyle = '#5a2a36'; c.fillRect(cx - R, cy - R, 2 * R, 2 * R); c.fillStyle = '#fff'; c.font = '600 28px serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ar.name[0], cx, cy); }
  c.restore();
  // Power-ups
  c.textAlign = 'center'; c.textBaseline = 'middle';
  ar.powers.forEach(o => {
    c.save(); c.shadowColor = '#ffe9a8'; c.shadowBlur = 16;
    c.beginPath(); c.arc(o.x, o.y, o.r, 0, Math.PI * 2); c.strokeStyle = '#ffe9a8'; c.lineWidth = 2; c.stroke();
    c.font = '20px sans-serif'; c.fillText(AR_POWERS[o.k].emoji, o.x, o.y + 1); c.restore();
  });
  // Versuchungen
  ar.enemies.forEach(e => {
    c.save(); c.translate(e.x, e.y); c.rotate(e.rot);
    c.shadowColor = e.type === 'fire' ? '#ff9a3c' : '#ff5c8a'; c.shadowBlur = e.flash > 0 ? 30 : 14;
    if (e.flash > 0) e.flash -= 1 / 60;
    c.font = `${Math.round(e.r * 1.75)}px sans-serif`; c.fillText(AR_TYPES[e.type].emoji, 0, 2);
    c.restore();
  });
  // Schüsse: kühle Tropfen
  ar.shots.forEach(s => {
    c.save(); c.shadowColor = s.ice ? '#bfe8ff' : '#7fd4ff'; c.shadowBlur = 10;
    c.fillStyle = s.ice ? '#e6f7ff' : '#9fe3ff';
    c.beginPath(); c.ellipse(s.x, s.y, 3, 7, Math.atan2(s.vx, -s.vy), 0, Math.PI * 2); c.fill(); c.restore();
  });
  // Partikel
  ar.parts.forEach(q => { c.globalAlpha = Math.max(0, q.life); c.fillStyle = q.col; c.fillRect(q.x, q.y, 3, 3); });
  c.globalAlpha = 1;
  // Der Mond (du)
  const p = ar.player;
  if (p) {
    // Der Mond: leuchtende Scheibe mit weichem Licht und ein paar Kratern
    c.save();
    c.shadowColor = ar.shield > 0 ? '#9fd8ff' : '#fff2c8'; c.shadowBlur = 28;
    const mg = c.createRadialGradient(p.x - 5, p.y - 6, 2, p.x, p.y, 18);
    mg.addColorStop(0, '#fffbe9'); mg.addColorStop(0.7, '#f3dfa6'); mg.addColorStop(1, '#d9b46a');
    c.beginPath(); c.arc(p.x, p.y, 17, 0, Math.PI * 2); c.fillStyle = mg; c.fill();
    c.shadowBlur = 0; c.fillStyle = 'rgba(160,120,60,0.28)';
    [[-6, 4, 3.2], [5, -4, 2.4], [6, 7, 2], [-2, -9, 1.6]].forEach(([dx, dy, r]) => { c.beginPath(); c.arc(p.x + dx, p.y + dy, r, 0, Math.PI * 2); c.fill(); });
    c.restore();
    if (ar.shield > 0) { c.save(); c.strokeStyle = 'rgba(159,216,255,0.8)'; c.lineWidth = 2; c.beginPath(); c.arc(p.x, p.y, 28 + Math.sin(ar.t * 8) * 2, 0, Math.PI * 2); c.stroke(); c.restore(); }
  }
  // Schwebende Texte
  ar.floats.forEach(f => { c.globalAlpha = Math.min(1, f.life); c.fillStyle = '#ffd1dc'; c.font = '600 14px sans-serif'; c.fillText(f.text, f.x, f.y); });
  c.globalAlpha = 1;
  // Rotes Aufblitzen bei Treffer, blauer Schleier bei Zeitlupe
  if (ar.flash > 0) { c.fillStyle = `rgba(255,40,90,${ar.flash * 0.28})`; c.fillRect(-10, -10, W + 20, H + 20); }
  if (ar.slow > 0 || ar.edgeSlow > 0) { c.fillStyle = 'rgba(80,140,255,0.08)'; c.fillRect(-10, -10, W + 20, H + 20); }
  c.restore();
}
function arHud() {
  const v = document.getElementById('arcadeView'); if (!v) return;
  v.querySelector('#arScore').textContent = Math.round(ar.score).toLocaleString('de-DE');
  const mm = Math.floor(ar.t / 60), ss = String(Math.floor(ar.t % 60)).padStart(2, '0');
  const hrTxt = (typeof hr !== 'undefined' && hr.connected && hr.bpm) ? ` · ❤ ${hr.bpm}` : '';
  v.querySelector('#arMeta').textContent = `Stufe ${ar.level} · ${mm}:${ss} · ×${ar.mult.toFixed(1)} · ${ar.hits} Treffer${hrTxt} · Rekord ${Math.round(Math.max(arBest(), 0)).toLocaleString('de-DE')}`;
  const pw = [['ice', '❄️'], ['shield', '🛡️'], ['slow', '⏳']].filter(([k]) => ar[k] > 0).map(([k, e]) => `<span title="${AR_POWERS[k].name}" style="opacity:${0.5 + 0.5 * Math.min(1, ar[k] / 2000)}">${e}</span>`).join('');
  v.querySelector('#arPowers').innerHTML = pw;
}
function arToast(text, ms, quote) {
  const el = document.getElementById('arToast'); if (!el) return;
  el.textContent = text; el.style.fontStyle = quote ? 'italic' : 'normal'; el.style.opacity = '1';
  clearTimeout(arToast._t); arToast._t = setTimeout(() => { el.style.opacity = '0'; }, ms || 1200);
}

// ---------- Pause, Ende, Bestenliste ----------
function arPause() {
  if (!ar.active || ar.over) return;
  ar.paused = true;
  try { device1.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); }
  const panel = document.getElementById('arPanel');
  panel.style.display = 'flex';
  panel.innerHTML = `<div style="width:100%; max-width:340px; text-align:center;">
    <div style="font:600 30px var(--font-display, serif);">Pause</div>
    <p style="color:#d9c7cc; font-size:14px;">Das Gerät steht still, solange du pausierst.</p>
    <div style="display:grid; gap:10px; margin-top:16px;">
      <button type="button" id="arResume" class="btn-primary">Weiter</button>
      <button type="button" id="arQuit" class="btn-secondary">Spiel beenden, ohne zu werten</button>
    </div></div>`;
  panel.querySelector('#arResume').onclick = () => { panel.style.display = 'none'; ar.paused = false; ar.last = performance.now(); };
  panel.querySelector('#arQuit').onclick = () => closeArcade();
}
function arEnd(came) {
  if (!ar.active || ar.over) return;
  ar.over = true;
  clearTimeout(ar.burstTimer);
  try { device1.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); }
  if (came) { try { hrRecordEvent('came'); } catch (e) { quietErr(e); } try { scheduleOrgasmCard(); } catch (e) { quietErr(e); } }
  const entry = { score: Math.round(ar.score), time: Math.round(ar.t), hits: ar.hits, kills: ar.kills, level: ar.level, fig: ar.fig.id, name: ar.name, t: Date.now() };
  const list = arScores(); const best = list.reduce((a, x) => Math.max(a, x.score), 0);
  list.push(entry); list.sort((a, b) => b.score - a.score);
  try { safeSet('companion_arcade', JSON.stringify(list.slice(0, 50))); } catch (e) { quietErr(e); }
  const rank = list.indexOf(entry) + 1;
  arSay('end');
  const panel = document.getElementById('arPanel');
  panel.style.display = 'flex';
  setTimeout(() => { const t = document.getElementById('arToast'); if (t) t.style.opacity = '0'; }, 50);
  const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  panel.innerHTML = `<div style="width:100%; max-width:360px; text-align:center;">
    <div style="font-size:12px; letter-spacing:0.14em; text-transform:uppercase; color:#d9ad62;">${entry.score > best ? '✨ Neuer Rekord' : rank <= 3 ? 'Platz ' + rank : 'Gekommen'}</div>
    <div style="font:700 46px/1.1 var(--font-body, sans-serif); font-variant-numeric:tabular-nums; margin:6px 0;">${entry.score.toLocaleString('de-DE')}</div>
    <div style="color:#e9d6dc; font-size:14px;">${fmt(entry.time)} durchgehalten · Stufe ${entry.level} · ${entry.hits} Treffer · ${entry.kills} abgewehrt</div>
    <div style="margin:18px 0 6px; font-size:12px; letter-spacing:0.12em; text-transform:uppercase; color:#a8968f;">Bestenliste</div>
    <div style="text-align:left; font-size:14px;">${list.slice(0, 5).map((x, i) => `<div style="display:flex; justify-content:space-between; gap:10px; padding:6px 10px; border-radius:10px; ${x === entry ? 'background:rgba(208,81,106,0.25);' : ''}"><span>${i + 1}. ${esc(String(x.name).split(' ')[0])} · ${fmt(x.time)}</span><span style="font-variant-numeric:tabular-nums;">${x.score.toLocaleString('de-DE')}</span></div>`).join('')}</div>
    <div style="display:grid; gap:10px; margin-top:18px;">
      <button type="button" id="arAgain" class="btn-primary">Nochmal - gegen ${esc(ar.name.split(' ')[0])}</button>
      <button type="button" id="arDone" class="btn-secondary">Fertig</button>
    </div></div>`;
  panel.querySelector('#arAgain').onclick = () => { const f = ar.fig; closeArcade(); setTimeout(() => openArcade(f), 50); };
  panel.querySelector('#arDone').onclick = () => closeArcade();
}
function closeArcade() {
  if (!ar.active) return;
  ar.active = false;
  cancelAnimationFrame(ar.raf);
  clearTimeout(ar.burstTimer);
  try { device1.setMotion({ texture: 'stop' }); device2.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); }
  try { interruptPlayback(); } catch (e) { quietErr(e); }
  const v = document.getElementById('arcadeView');
  if (v) { v.style.display = 'none'; v.querySelector('#arPanel').style.display = 'none'; }
  stageRestore(ar.backup); ar.backup = null;
  try { renderHome(); } catch (e) { quietErr(e); }
}

// In „Spielen" einhängen, Zurück-Taste = Pause bzw. schließen
OV_DEFS.push(['arcadeView', () => ar.active, () => { if (ar.over || ar.paused) closeArcade(); else arPause(); }]);

// =====================================================================
// ============ 🎮 Spiele-Hülle für Im Takt ============
// =====================================================================
// Alle drei Spiele teilen sich eine Vollbild-Bühne: Leinwand, Kopfzeile,
// Sprechblase, „Kurz davor" / „Gekommen" unten und ein Blatt für Pause und
// Ende. Jedes Spiel bringt nur seine eigenen step/draw/Eingabe-Teile mit.
const g3 = { active: false, G: null };
function g3Rand(a, b) { return a + Math.random() * (b - a); }
function g3Clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function g3First(name) { return String(name || '').split(' ')[0]; }

function g3View() {
  let v = document.getElementById('g3View');
  if (v) return v;
  v = document.createElement('div');
  v.id = 'g3View';
  v.style.cssText = 'display:none; position:fixed; inset:0; z-index:2046; background:#05030a; color:#fff; overflow:hidden; touch-action:none; user-select:none; -webkit-user-select:none; font-family:var(--font-body, sans-serif);';
  v.innerHTML = `
    <canvas id="g3Canvas" style="position:absolute; inset:0; width:100%; height:100%; display:block;"></canvas>
    <div id="g3Top" style="position:absolute; left:0; right:0; top:0; padding:calc(env(safe-area-inset-top, 0px) + 10px) 12px 0; display:flex; align-items:center; gap:8px; pointer-events:none;">
      <button type="button" id="g3Pause" aria-label="Pause" style="pointer-events:auto; flex:0 0 40px; width:40px; height:40px; border-radius:50%; border:1px solid rgba(255,255,255,0.25); background:rgba(0,0,0,0.45); color:#fff; font-size:16px;">❚❚</button>
      <div style="flex:1; min-width:0;">
        <div id="g3Score" style="font:700 20px/1.05 var(--font-body, sans-serif); font-variant-numeric:tabular-nums; text-shadow:0 2px 8px #000; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;"></div>
        <div id="g3Meta" style="font-size:11.5px; color:#e9d6dc; text-shadow:0 1px 4px #000; margin-top:3px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;"></div>
      </div>
      <div id="g3Right" style="display:flex; gap:6px; align-items:center; pointer-events:auto;"></div>
    </div>
    <div id="g3Toast" style="position:absolute; left:16px; right:16px; top:30%; text-align:center; font:700 20px/1.3 var(--font-display, serif); text-shadow:0 2px 12px #000, 0 0 2px #000; pointer-events:none; opacity:0; transition:opacity .3s;"></div>
    <div id="g3Actions" style="position:absolute; left:0; right:0; bottom:calc(env(safe-area-inset-bottom, 0px) + 66px); padding:0 12px; display:none; pointer-events:none;"></div>
    <div id="g3Bottom" style="position:absolute; left:0; right:0; bottom:0; padding:0 12px calc(env(safe-area-inset-bottom, 0px) + 12px); display:flex; gap:8px; pointer-events:none;">
      <button type="button" id="g3Edge" style="pointer-events:auto; flex:1; height:46px; border-radius:23px; border:1px solid rgba(255,255,255,0.25); background:rgba(20,10,16,0.72); color:#fff; font-size:14px;">🔥 Kurz davor</button>
      <button type="button" id="g3Came" style="pointer-events:auto; flex:1; height:46px; border-radius:23px; border:1px solid #d0516a; background:rgba(208,81,106,0.85); color:#fff; font-size:14px; font-weight:600;">💦 Gekommen</button>
    </div>
    <div id="g3Panel" style="display:none; position:absolute; inset:0; background:rgba(5,3,10,0.88); align-items:center; justify-content:center; padding:24px; box-sizing:border-box; overflow-y:auto;"></div>
    <style>
      #g3View .g3-btn { pointer-events:auto; border-radius:16px; border:1px solid rgba(255,255,255,0.22); background:linear-gradient(180deg, rgba(40,22,44,0.92), rgba(18,10,22,0.92)); color:#fff; font:600 14px/1.2 var(--font-body, sans-serif); padding:10px 8px; box-shadow:0 6px 18px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.08); }
      #g3View .g3-btn small { display:block; font-weight:400; font-size:11px; color:#d8c2cc; margin-top:3px; }
      #g3View .g3-btn:disabled { opacity:0.38; }
      #g3View .g3-btn.hot { border-color:#ff7aa2; box-shadow:0 0 18px rgba(255,90,140,0.45), inset 0 1px 0 rgba(255,255,255,0.1); }
      #g3View .g3-chip { pointer-events:auto; height:34px; padding:0 12px; border-radius:17px; border:1px solid rgba(255,255,255,0.22); background:rgba(0,0,0,0.45); color:#fff; font-size:13px; }
    </style>`;
  document.body.appendChild(v);
  const c = v.querySelector('#g3Canvas');
  const pos = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  c.addEventListener('pointerdown', e => { if (!g3.active || g3.paused || g3.over) return; try { c.setPointerCapture(e.pointerId); } catch (x) { quietErr(x); } const [x, y] = pos(e); g3.G.down && g3.G.down(x, y, e); });
  c.addEventListener('pointermove', e => { if (!g3.active || g3.paused || g3.over) return; const [x, y] = pos(e); g3.G.move && g3.G.move(x, y, e); });
  const up = e => { if (!g3.active) return; const [x, y] = pos(e); g3.G.up && g3.G.up(x, y, e); };
  c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  v.querySelector('#g3Pause').onclick = () => g3Pause();
  v.querySelector('#g3Edge').onclick = () => g3Edge();
  v.querySelector('#g3Came').onclick = () => g3End(true);
  return v;
}

// Bild einer Figur: erst das große, sonst das Vorschaubild
const g3ImgCache = {};
function g3Img(figure) {
  if (!figure) return Promise.resolve(null);
  if (g3ImgCache[figure.id]) return g3ImgCache[figure.id];
  const v = latestVersion(figure) || {};
  const load = src => new Promise(res => { if (!src) return res(null); const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  return (g3ImgCache[figure.id] = (async () => {
    let u = null; try { u = await hiResUrl(v); } catch (e) { quietErr(e); }
    return (await load(u)) || (await load(v.image));
  })());
}

async function g3Open(G) {
  if (g3.active) return;
  try { const r = blockedReason(); if (r) { showLimitScreen(r); return; } } catch (e) { quietErr(e); }
  try { interruptPlayback(); } catch (e) { quietErr(e); }
  if (typeof ar !== 'undefined' && ar.active) { try { closeArcade(); } catch (e) { quietErr(e); } }
  const v = g3View();
  const me = meFigure();
  g3.backup = stageBackup();
  characters = [me ? characterFromVersion(me) : null].concat((G.figs || []).map(f => characterFromVersion(f))).filter(Boolean);
  memFlush();
  history = []; readyGate = 'ready'; sceneStep = INTRO_STEPS + 1;
  Object.assign(g3, { active: true, paused: false, over: false, G, t: 0, last: performance.now(), parts: [], floats: [], rings: [], shake: 0, flash: 0, flashCol: '255,40,90',
    edgeUntil: 0, burstUntil: 0, burstTimer: null, lastLine: -99, me: me ? g3First(latestVersion(me).name) : '', meFig: me, canvas: v.querySelector('#g3Canvas') });
  v.querySelector('#g3Panel').style.display = 'none';
  v.querySelector('#g3Actions').style.display = 'none';
  v.querySelector('#g3Actions').innerHTML = '';
  v.querySelector('#g3Right').innerHTML = '';
  v.querySelector('#g3Score').textContent = ''; v.querySelector('#g3Meta').textContent = '';
  v.style.display = 'block';
  g3Resize();
  [device1, device2].forEach(d => { try { d.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); } });
  noteRecent(G.key);
  try { await (G.init && G.init()); } catch (e) { console.error(e); }
  g3.last = performance.now();
  g3.raf = requestAnimationFrame(g3Loop);
}
function g3Resize() {
  const c = g3.canvas; if (!c) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  g3.W = c.clientWidth || innerWidth; g3.H = c.clientHeight || innerHeight; g3.dpr = dpr;
  c.width = Math.round(g3.W * dpr); c.height = Math.round(g3.H * dpr);
  g3.ctx = c.getContext('2d'); g3.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  try { g3.G && g3.G.resize && g3.G.resize(); } catch (e) { quietErr(e); }
}
window.addEventListener('resize', () => { if (g3.active) g3Resize(); });

function g3Loop(now) {
  if (!g3.active) return;
  const dt = Math.min(0.05, (now - g3.last) / 1000); g3.last = now;
  if (!g3.paused && !g3.over) {
    g3.t += dt;
    try { g3.G.step && g3.G.step(dt); } catch (e) { console.error(e); }
    g3.parts.forEach(q => { q.x += q.vx * dt; q.y += q.vy * dt; q.vy += (q.grav ?? 120) * dt; q.vx *= (1 - (q.drag || 0) * dt); q.life -= dt; });
    g3.parts = g3.parts.filter(q => q.life > 0);
    g3.floats.forEach(f => { f.y -= (f.vy || 34) * dt; f.life -= dt; });
    g3.floats = g3.floats.filter(f => f.life > 0);
    g3.rings.forEach(r => { r.r += r.vr * dt; r.life -= dt; });
    g3.rings = g3.rings.filter(r => r.life > 0);
    g3.shake = Math.max(0, g3.shake - dt * 2.5);
    g3.flash = Math.max(0, g3.flash - dt * 2);
  }
  const c = g3.ctx;
  if (c) {
    c.save();
    if (g3.shake > 0) c.translate(g3Rand(-7, 7) * g3.shake, g3Rand(-7, 7) * g3.shake);
    try { g3.G.draw && g3.G.draw(c, g3.W, g3.H); } catch (e) { console.error(e); }
    if (!g3.G.noFx) g3DrawFx(c);
    if (g3.flash > 0) { c.fillStyle = `rgba(${g3.flashCol},${g3.flash * 0.26})`; c.fillRect(-10, -10, g3.W + 20, g3.H + 20); }
    if (g3.edgeUntil > Date.now()) { c.fillStyle = 'rgba(80,140,255,0.08)'; c.fillRect(-10, -10, g3.W + 20, g3.H + 20); }
    c.restore();
  }
  g3.raf = requestAnimationFrame(g3Loop);
}
function g3DrawFx(c) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  g3.rings.forEach(r => { c.globalAlpha = Math.max(0, r.life / r.max) * (r.a || 0.8); c.strokeStyle = r.col; c.lineWidth = r.w || 3; c.beginPath(); c.arc(r.x, r.y, Math.max(0, r.r), 0, Math.PI * 2); c.stroke(); });
  g3.parts.forEach(q => {
    const a = Math.max(0, q.life / q.max);
    c.globalAlpha = a; c.fillStyle = q.col;
    const s = (q.size || 3) * (q.shrink ? a : 1);
    if (q.heart) { g3Heart(c, q.x, q.y, s * 2.2); c.fill(); }
    else { c.beginPath(); c.arc(q.x, q.y, s, 0, Math.PI * 2); c.fill(); }
  });
  c.restore();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  g3.floats.forEach(f => {
    c.globalAlpha = Math.min(1, f.life * 1.5);
    c.font = f.font || '700 15px sans-serif';
    c.lineWidth = 4; c.strokeStyle = 'rgba(0,0,0,0.6)'; c.strokeText(f.text, f.x, f.y);
    c.fillStyle = f.col || '#ffd1dc'; c.fillText(f.text, f.x, f.y);
  });
  c.globalAlpha = 1;
}
function g3Heart(c, x, y, s) {
  c.beginPath();
  c.moveTo(x, y + s * 0.35);
  c.bezierCurveTo(x - s * 0.9, y - s * 0.25, x - s * 0.45, y - s * 0.95, x, y - s * 0.45);
  c.bezierCurveTo(x + s * 0.45, y - s * 0.95, x + s * 0.9, y - s * 0.25, x, y + s * 0.35);
  c.closePath();
}
function g3Burst(x, y, col, n, o) {
  o = o || {};
  for (let i = 0; i < n; i++) {
    const a = o.ang != null ? o.ang + g3Rand(-(o.spread || 0.6), o.spread || 0.6) : Math.random() * Math.PI * 2;
    const s = g3Rand(o.min || 60, o.max || 240);
    const life = g3Rand(0.45, o.life || 1);
    g3.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (o.up || 30), life, max: life, col: Array.isArray(col) ? col[i % col.length] : col, size: g3Rand(1.5, o.size || 3.5), grav: o.grav, drag: o.drag || 0.8, heart: o.heart && Math.random() < 0.6, shrink: true });
  }
}
function g3Ring(x, y, col, o) { o = o || {}; g3.rings.push({ x, y, r: o.r0 || 10, vr: o.vr || 260, life: o.life || 0.7, max: o.life || 0.7, col, w: o.w || 3, a: o.a }); }
function g3Toast(text, ms, quote) {
  const el = document.getElementById('g3Toast'); if (!el) return;
  el.textContent = text; el.style.fontStyle = quote ? 'italic' : 'normal'; el.style.opacity = '1';
  clearTimeout(g3Toast._t); g3Toast._t = setTimeout(() => { el.style.opacity = '0'; }, ms || 1300);
}
function g3Hud(score, meta) {
  const v = document.getElementById('g3View'); if (!v) return;
  if (score != null) v.querySelector('#g3Score').textContent = score;
  if (meta != null) v.querySelector('#g3Meta').textContent = meta;
}
function g3HrText() { return (typeof hr !== 'undefined' && hr.connected && hr.bpm) ? ` · ❤ ${hr.bpm}` : ''; }

// Eine Figur spricht einen festen Satz - in ihrer Stimme, ohne eigene Bewegung
function g3Say(name, line, o) {
  o = o || {};
  if (!g3.active || !name || !line) return;
  if (!o.force && g3.t - g3.lastLine < (o.gap || 5)) return;
  g3.lastLine = g3.t;
  if (g3.me && !/^ich$/i.test(g3.me) && !o.noName && Math.random() < 0.28) line = line.replace(/([.!?…])$/, ', ' + g3.me + '$1');
  if (!o.silentToast) g3Toast(`„${line}"`, o.ms || 2000, true);
  try { prepareSpeech(line, name, false, { level: o.level || 0 }).play().catch(quietErr); } catch (e) { quietErr(e); }
}
function g3Pick(list) { return list[Math.floor(Math.random() * list.length)]; }

// Gerät: eine Bewegung für eine bestimmte Zeit, danach still
function g3Move(req, ms, label) {
  if (!g3.active) return;
  if (g3.edgeUntil > Date.now() && req.texture !== 'stop') return;
  try { device1.setMotion(req); } catch (e) { quietErr(e); }
  clearTimeout(g3.burstTimer);
  g3.burstUntil = ms ? Date.now() + ms : 0;
  if (ms) g3.burstTimer = setTimeout(() => { if (g3.active && Date.now() >= g3.burstUntil - 50) { try { device1.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); } } }, ms);
  if (label) { try { logEvent('msg', { role: 'system', text: `${g3.G.title}: ${label} → ${req.texture === 'stop' ? 'Stopp' : `${req.low}-${req.high}@${req.bpm} ${req.texture}`}${ms ? ', ' + (ms / 1000).toFixed(1) + ' s' : ''}` }); } catch (e) { quietErr(e); } }
}
function g3Stop() { clearTimeout(g3.burstTimer); g3.burstUntil = 0; try { device1.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); } }

function g3Edge() {
  if (!g3.active || g3.over) return;
  g3.edgeUntil = Date.now() + 8000;
  g3Stop();
  g3Toast('Durchatmen …', 1500);
  try { hrRecordEvent('edge'); } catch (e) { quietErr(e); }
  try { g3.G.edge && g3.G.edge(); } catch (e) { quietErr(e); }
}
function g3Pause() {
  if (!g3.active || g3.over || g3.paused) return;
  g3.paused = true;
  g3Stop();
  try { g3.G.pause && g3.G.pause(); } catch (e) { quietErr(e); }
  const panel = document.getElementById('g3Panel');
  panel.style.display = 'flex';
  panel.innerHTML = `<div style="width:100%; max-width:340px; text-align:center;">
    <div style="font:600 30px var(--font-display, serif);">Pause</div>
    <p style="color:#d9c7cc; font-size:14px;">Das Gerät steht still, solange du pausierst.</p>
    ${g3.G.pauseHtml ? g3.G.pauseHtml() : ''}
    <div style="display:grid; gap:10px; margin-top:16px;">
      <button type="button" id="g3Resume" class="btn-primary">Weiter</button>
      <button type="button" id="g3Quit" class="btn-secondary">${esc(g3.G.quitLabel || 'Beenden, ohne zu werten')}</button>
    </div></div>`;
  panel.querySelector('#g3Resume').onclick = () => g3Resume();
  panel.querySelector('#g3Quit').onclick = () => { try { g3.G.quit && g3.G.quit(); } catch (e) { quietErr(e); } g3Close(); };
}
function g3Resume() {
  if (!g3.active) return;
  document.getElementById('g3Panel').style.display = 'none';
  g3.paused = false; g3.last = performance.now();
  try { g3.G.resume && g3.G.resume(); } catch (e) { quietErr(e); }
}
function g3End(came) {
  if (!g3.active || g3.over) return;
  g3.over = true;
  g3Stop();
  if (came) { try { hrRecordEvent('came'); } catch (e) { quietErr(e); } try { scheduleOrgasmCard(); } catch (e) { quietErr(e); } }
  let R = null;
  try { R = g3.G.end ? g3.G.end(came) : null; } catch (e) { console.error(e); }
  R = R || { label: 'Gekommen', big: '', sub: '' };
  const panel = document.getElementById('g3Panel');
  panel.style.display = 'flex';
  panel.innerHTML = `<div style="width:100%; max-width:360px; text-align:center;">
    <div style="font-size:12px; letter-spacing:0.14em; text-transform:uppercase; color:#d9ad62;">${esc(R.label || '')}</div>
    <div style="font:700 44px/1.1 var(--font-body, sans-serif); font-variant-numeric:tabular-nums; margin:6px 0;">${R.big || ''}</div>
    <div style="color:#e9d6dc; font-size:14px; line-height:1.5;">${R.sub || ''}</div>
    ${R.html || ''}
    <div style="display:grid; gap:10px; margin-top:18px;">
      ${R.again ? `<button type="button" id="g3Again" class="btn-primary">${esc(R.againLabel || 'Nochmal')}</button>` : ''}
      <button type="button" id="g3Done" class="btn-secondary">Fertig</button>
    </div></div>`;
  const a = panel.querySelector('#g3Again'); if (a) a.onclick = () => { g3Close(); setTimeout(() => R.again(), 60); };
  panel.querySelector('#g3Done').onclick = () => g3Close();
}
function g3Close() {
  if (!g3.active) return;
  g3.active = false;
  cancelAnimationFrame(g3.raf);
  clearTimeout(g3.burstTimer);
  try { g3.G.cleanup && g3.G.cleanup(); } catch (e) { quietErr(e); }
  try { device1.setMotion({ texture: 'stop' }); device2.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); }
  try { interruptPlayback(); } catch (e) { quietErr(e); }
  const v = document.getElementById('g3View');
  if (v) { v.style.display = 'none'; v.querySelector('#g3Panel').style.display = 'none'; }
  stageRestore(g3.backup); g3.backup = null; g3.G = null;
  try { renderHome(); } catch (e) { quietErr(e); }
}
function g3Actions(html) {
  const el = document.getElementById('g3Actions'); if (!el) return null;
  el.innerHTML = html || ''; el.style.display = html ? 'block' : 'none';
  return el;
}
function g3Bestlist(list, fmt, mark) {
  return `<div style="margin:18px 0 6px; font-size:12px; letter-spacing:0.12em; text-transform:uppercase; color:#a8968f;">Bestenliste</div>
    <div style="text-align:left; font-size:14px;">${list.slice(0, 5).map((x, i) => `<div style="display:flex; justify-content:space-between; gap:10px; padding:6px 10px; border-radius:10px; ${x === mark ? 'background:rgba(208,81,106,0.25);' : ''}"><span>${i + 1}. ${fmt(x)}</span><span style="font-variant-numeric:tabular-nums;">${Number(x.score).toLocaleString('de-DE')}</span></div>`).join('')}</div>`;
}
function g3Scores(key) { try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch (e) { return []; } }
function g3Save(key, entry) {
  const list = g3Scores(key); const best = list.reduce((a, x) => Math.max(a, x.score || 0), 0);
  list.push(entry); list.sort((a, b) => b.score - a.score);
  try { safeSet(key, JSON.stringify(list.slice(0, 50))); } catch (e) { quietErr(e); }
  return { list, best, rank: list.indexOf(entry) + 1 };
}
// Porträt rund oder als Karte zeichnen
function g3DrawPortrait(c, img, x, y, w, h, o) {
  o = o || {};
  c.save();
  c.beginPath();
  if (o.round) c.arc(x + w / 2, y + h / 2, w / 2, 0, Math.PI * 2);
  else if (c.roundRect) c.roundRect(x, y, w, h, o.radius || 14); else c.rect(x, y, w, h);
  c.clip();
  if (img) {
    const s = Math.max(w / img.width, h / img.height); const iw = img.width * s, ih = img.height * s;
    c.drawImage(img, x + (w - iw) / 2, y - (ih - h) * (o.top ?? 0.15), iw, ih);
  } else {
    const g = c.createLinearGradient(x, y, x, y + h); g.addColorStop(0, '#5a2a46'); g.addColorStop(1, '#1d0f1e');
    c.fillStyle = g; c.fillRect(x, y, w, h);
    c.fillStyle = 'rgba(255,255,255,0.85)'; c.font = `600 ${Math.round(Math.min(w, h) * 0.42)}px serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText((o.letter || '?').charAt(0), x + w / 2, y + h / 2);
  }
  if (o.tint) { c.fillStyle = o.tint; c.fillRect(x, y, w, h); }
  c.restore();
}
function g3RR(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); }

// Kleiner Synthesizer für Klänge (und den Takt)
const g3Snd = { ctx: null };
function g3Audio() {
  try {
    if (!g3Snd.ctx) { g3Snd.ctx = new (window.AudioContext || window.webkitAudioContext)(); g3Snd.master = g3Snd.ctx.createGain(); g3Snd.master.gain.value = 0.55; g3Snd.master.connect(g3Snd.ctx.destination); }
    if (g3Snd.ctx.state === 'suspended') g3Snd.ctx.resume();
  } catch (e) { return null; }
  return g3Snd.ctx;
}
function g3Tone(freq, dur, o) {
  const ac = g3Audio(); if (!ac) return;
  o = o || {};
  const t = o.at || ac.currentTime;
  const os = ac.createOscillator(), g = ac.createGain();
  os.type = o.type || 'sine'; os.frequency.setValueAtTime(freq, t);
  if (o.to) os.frequency.exponentialRampToValueAtTime(o.to, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.vol || 0.2, t + (o.att || 0.01)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let node = os;
  if (o.lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; os.connect(f); node = f; }
  node.connect(g); g.connect(o.dest || g3Snd.master);
  os.start(t); os.stop(t + dur + 0.05);
}
function g3Noise(dur, o) {
  const ac = g3Audio(); if (!ac) return;
  o = o || {};
  const t = o.at || ac.currentTime;
  if (!g3Snd.noise) { const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; g3Snd.noise = b; }
  const s = ac.createBufferSource(); s.buffer = g3Snd.noise;
  const f = ac.createBiquadFilter(); f.type = o.ftype || 'highpass'; f.frequency.value = o.freq || 6000;
  const g = ac.createGain(); g.gain.setValueAtTime(o.vol || 0.12, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(o.dest || g3Snd.master);
  s.start(t); s.stop(t + dur + 0.02);
}
const g3Sfx = {
  tap() { g3Tone(660, 0.08, { type: 'triangle', vol: 0.08 }); },
  good() { g3Tone(880, 0.12, { type: 'triangle', vol: 0.1 }); g3Tone(1320, 0.16, { type: 'sine', vol: 0.06, at: (g3Snd.ctx ? g3Snd.ctx.currentTime : 0) + 0.06 }); },
  hit() { g3Tone(180, 0.35, { type: 'sawtooth', to: 70, vol: 0.12, lp: 900 }); },
  win() { const ac = g3Audio(); if (!ac) return; [523, 659, 784, 1047].forEach((f, i) => g3Tone(f, 0.35, { type: 'triangle', vol: 0.09, at: ac.currentTime + i * 0.11 })); },
  flip() { g3Noise(0.25, { freq: 2500, vol: 0.08 }); g3Tone(420, 0.25, { type: 'sine', to: 900, vol: 0.06 }); },
  alarm() { const ac = g3Audio(); if (!ac) return; [0, 0.18].forEach(d => g3Tone(740, 0.14, { type: 'square', vol: 0.06, lp: 2000, at: ac.currentTime + d })); },
  key() { const ac = g3Audio(); if (!ac) return; [988, 1319, 1976].forEach((f, i) => g3Tone(f, 0.25, { type: 'sine', vol: 0.08, at: ac.currentTime + i * 0.07 })); },
};
// Zurück-Taste: erst das Spiel fragen (z. B. Bezirk → Karte), sonst Pause
OV_DEFS.push(['g3View', () => g3.active, () => { if (g3.over || g3.paused) { g3Close(); return; } if (g3.G && g3.G.back && g3.G.back()) return; g3Pause(); }]);

// =====================================================================
// ======================= 🎵 IM TAKT =======================
// =====================================================================
// Drei Neon-Bahnen laufen auf sie zu. Tippe die Noten genau im Takt - die
// Musik entsteht live im Handy, und das Gerät bewegt sich synchron dazu.
// Solange du sauber triffst, behältst du die Kontrolle und sie bleibt sanft.
// Verpasst du Noten, übernimmt sie: schneller, voller, wilder. Alle acht
// Takte zieht das Tempo an. Es endet, wenn du gekommen bist.
const RT_LANES = [
  { col: '#ff4f9a', glow: 'rgba(255,79,154,' },
  { col: '#b45cff', glow: 'rgba(180,92,255,' },
  { col: '#3fe0ff', glow: 'rgba(63,224,255,' },
];
const RT_LINES = {
  start: ['Hör auf meinen Takt.', 'Bleib bei mir. Im Takt.', 'Lass uns tanzen.'],
  faster: ['Schneller.', 'Halt mit.', 'Jetzt zieh ich an.', 'Kommst du noch mit?'],
  combo: ['Perfekt. Genau so.', 'Du hast Rhythmus.', 'Mmh, schön gleichmäßig.', 'Nicht aufhören.'],
  lost: ['Jetzt gehörst du mir.', 'Aus dem Takt? Dann bestimme ich.', 'Zu spät. Jetzt mach ich das.'],
  back: ['Na gut, du hast sie wieder.', 'Wieder im Takt? Mal sehen, wie lange.'],
  edge: ['Atme. Ich warte auf dich.', 'Noch nicht.'],
  end: ['Was für ein Rhythmus.', 'Du warst so schön im Takt … bis zum Schluss.'],
};
// Am - F - C - G (Grundton, Terz, Quinte als Halbtonschritte über A2)
const RT_CHORDS = [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]];
const rt = {};
function rtFreq(semi, oct) { return 110 * Math.pow(2, semi / 12 + (oct || 0)); }

function rtChoose() {
  const pool = pickFigures(999).sort((a, b) => latestVersion(a).name.localeCompare(latestVersion(b).name));
  if (!pool.length) { alert('Keine Figur für das Spiel.'); return; }
  openFigurePicker({
    title: '🎵 Mit wem tanzt du im Takt?', hint: 'Triff die Noten - solange du im Takt bleibst, hast du die Kontrolle. Verpasst du, übernimmt sie.',
    items: pool.map(f => figurePickItem(f)), random: () => [pickFigures(1)[0]].filter(Boolean).map(f => f.id),
    onDone: ids => { const f = getFigure(ids[0]); if (f) rtStart(f); },
  });
}
function rtStart(f) {
  const fv = latestVersion(f);
  g3Open({ key: 'rhythm', title: 'Im Takt', figs: [f], noFx: false,
    init: () => rtInit(f), step: rtStep, draw: rtDraw, down: rtDown, up: rtUp, end: rtEnd, edge: rtEdge,
    pause: () => { try { g3Snd.ctx && g3Snd.ctx.suspend(); } catch (e) { quietErr(e); } },
    resume: () => { try { g3Snd.ctx && g3Snd.ctx.resume(); } catch (e) { quietErr(e); } rt.devKey = ''; },
    cleanup: () => { try { rt.bus && rt.bus.disconnect(); } catch (e) { quietErr(e); } rt.bus = null; },
  });
  noteSession('rhythm', 'Im Takt mit ' + fv.name, [g3First(fv.name)]);
}
async function rtInit(f) {
  const ac = g3Audio();
  const fv = latestVersion(f);
  Object.assign(rt, { fig: f, name: fv.name, img: null, notes: [], held: {}, judge: [], combo: 0, maxCombo: 0, score: 0, P: 0, G: 0, M: 0,
    ctrl: 70, section: 0, bpm: 84, step8: 0, genT: 0.0, t0: 0, lastLane: 1, holdUntil: [0, 0, 0], pressed: [0, 0, 0], beatEnv: 0, lastBeatSeen: -1,
    devKey: '', mode: 'soft', lostSaid: false, spectrum: new Array(48).fill(0), lineAt: 0, lat: 0, grid: 0, started: false, flashLane: [0, 0, 0], kicks: [] });
  g3Img(f).then(im => { rt.img = im; });
  if (!ac) { g3Toast('Kein Ton verfügbar', 2000); }
  rt.bus = ac ? ac.createGain() : null;
  if (rt.bus) { rt.bus.gain.value = 0.9; rt.bus.connect(g3Snd.master); }
  rt.lat = ac ? Math.min(0.25, (ac.outputLatency || 0) + (ac.baseLatency || 0)) : 0;
  rt.t0 = (ac ? ac.currentTime : performance.now() / 1000) + 2.4;
  g3Toast(`${g3First(rt.name)} zählt an …`, 2000);
  setTimeout(() => g3Say(rt.name, g3Pick(RT_LINES.start), { force: true }), 300);
  rt.started = true;
}
function rtNow() { const ac = g3Snd.ctx; return ac ? ac.currentTime - rt.t0 - rt.lat : g3.t - 2.4; }
function rtApproach() { return Math.max(1.05, 1.6 - (rt.secShown || 0) * 0.07); }

// ---------- Musik und Noten erzeugen ----------
function rtGenerate() {
  const ac = g3Snd.ctx;
  const horizon = rtNow() + rt.lat + 2.2;
  while (rt.genT < horizon) {
    const st = rt.step8, T = rt.genT, at = rt.t0 + T;
    const beat8 = st % 8;          // Position im Takt (Achtel)
    const bar = Math.floor(st / 8);
    const chord = RT_CHORDS[bar % 4];
    const sec = rt.section;
    const isBeat = st % 2 === 0;
    const spb = 60 / rt.bpm;
    if (ac && rt.bus) rtMusic(ac, at, beat8, chord, sec, spb);
    if (isBeat) rt.kicks.push(T);
    // Noten
    if (T > 0.01) {
      const pBeat = sec === 0 ? 0.62 : 0.86;
      const pOff = Math.min(0.5, sec * 0.13);
      const want = isBeat ? Math.random() < pBeat || beat8 === 0 : Math.random() < pOff;
      if (want) {
        const lanes = [0, 1, 2].filter(l => rt.holdUntil[l] <= T + 0.01);
        if (lanes.length) {
          let lane = lanes[Math.floor(Math.random() * lanes.length)];
          if (lane === rt.lastLane && lanes.length > 1 && Math.random() < 0.6) lane = lanes.filter(l => l !== rt.lastLane)[Math.floor(Math.random() * (lanes.length - 1))];
          let len = 0;
          if (sec >= 1 && beat8 === 0 && Math.random() < 0.32) { len = spb * (Math.random() < 0.5 ? 2 : 3); rt.holdUntil[lane] = T + len + spb * 0.5; }
          rt.notes.push({ t: T, lane, len, hit: 0, done: false });
          rt.lastLane = lane;
          if (sec >= 3 && beat8 === 0 && Math.random() < 0.22) {
            const others = [0, 1, 2].filter(l => l !== lane && rt.holdUntil[l] <= T + 0.01);
            if (others.length) rt.notes.push({ t: T, lane: g3Pick(others), len: 0, hit: 0, done: false, dbl: true });
          }
        }
      }
    }
    rt.genT += spb / 2;
    rt.step8++;
    if (rt.step8 % 64 === 0) { rt.prevBpm = rt.bpm; rt.section++; rt.bpm = Math.min(168, 84 + rt.section * 8); rt.secAt = rt.genT; }
  }
}
function rtMusic(ac, at, beat8, chord, sec, spb) {
  const D = rt.bus;
  const isBeat = beat8 % 2 === 0;
  // Bassdrum
  if (isBeat) g3Tone(150, 0.28, { at, to: 42, vol: 0.55, type: 'sine', dest: D });
  // Snare auf 2 und 4
  if (beat8 === 2 || beat8 === 6) { g3Noise(0.16, { at, ftype: 'bandpass', freq: 1900, vol: 0.22, dest: D }); g3Tone(210, 0.1, { at, vol: 0.08, type: 'triangle', dest: D }); }
  // Hi-Hats auf Achteln
  g3Noise(isBeat ? 0.035 : (sec >= 2 ? 0.12 : 0.05), { at, freq: 8500, vol: isBeat ? 0.04 : 0.065, dest: D });
  // Bass
  if (beat8 === 0 || beat8 === 3 || beat8 === 4 || beat8 === 7) g3Tone(rtFreq(chord[0], -1), spb * 0.45, { at, type: 'sawtooth', vol: 0.13, lp: 380, dest: D });
  // Flächenakkord pro Takt
  if (beat8 === 0) chord.forEach(n => [-4, 4].forEach(dt => g3Tone(rtFreq(n, 1) * Math.pow(2, dt / 1200), spb * 3.8, { at, type: 'sawtooth', vol: 0.025, att: 0.25, lp: 1100, dest: D })));
  // Arpeggio ab dem zweiten Abschnitt
  if (sec >= 1) {
    const seq = [0, 1, 2, 1];
    const n = chord[seq[beat8 % 4]];
    g3Tone(rtFreq(n, 2), spb * 0.4, { at, type: 'triangle', vol: sec >= 3 ? 0.05 : 0.035, dest: D });
    if (sec >= 4) g3Tone(rtFreq(chord[(beat8 + 1) % 3], 3), spb * 0.2, { at: at + spb / 4, type: 'square', vol: 0.015, lp: 3000, dest: D });
  }
}

// ---------- Eingabe ----------
function rtLaneAt(x) { return g3Clamp(Math.floor(x / g3.W * 3), 0, 2); }
function rtDown(x, y, e) {
  if (!rt.started) return;
  const lane = rtLaneAt(x);
  rt.pressed[lane] = 1;
  const now = rtNow();
  let best = null, bd = 9;
  rt.notes.forEach(n => { if (n.done || n.hit || n.lane !== lane) return; const d = Math.abs(n.t - now); if (d < bd) { bd = d; best = n; } });
  if (!best || bd > 0.17) { g3Sfx.tap(); return; }
  const q = bd < 0.055 ? 'P' : 'G';
  best.hit = q;
  if (best.len > 0) { rt.held[e.pointerId] = best; best.holding = true; }
  else best.done = true;
  rtJudge(q, lane);
}
function rtUp(x, y, e) {
  const n = rt.held[e.pointerId];
  delete rt.held[e.pointerId];
  [0, 1, 2].forEach(l => { if (!Object.values(rt.held).some(h => h.lane === l)) rt.pressed[l] = 0; });
  if (n && !n.done) {
    n.holding = false; n.done = true;
    const now = rtNow();
    if (now < n.t + n.len - 0.12) { rt.ctrl = Math.max(0, rt.ctrl - 6); rt.combo = 0; rtPop(n.lane, 'LOSGELASSEN', '#ff6b6b'); }
  }
}
function rtLaneX(lane, s) { return g3.W / 2 + (lane - 1) * (g3.W * 0.3) * s; }
function rtPop(lane, text, col) { rt.judge.push({ lane, text, col, t: g3.t }); }
function rtJudge(q, lane) {
  const hy = rtHitY();
  const x = rtLaneX(lane, 1);
  const L = RT_LANES[lane];
  if (q === 'M') {
    rt.M++; rt.combo = 0; rt.ctrl = Math.max(0, rt.ctrl - 9);
    rtPop(lane, 'VERPASST', '#ff5a6a');
    return;
  }
  if (q === 'P') { rt.P++; rt.ctrl = Math.min(100, rt.ctrl + 3); } else { rt.G++; rt.ctrl = Math.min(100, rt.ctrl + 1.4); }
  rt.combo++; rt.maxCombo = Math.max(rt.maxCombo, rt.combo);
  rt.score += (q === 'P' ? 300 : 120) * rtMult();
  rtPop(lane, q === 'P' ? 'PERFEKT' : 'GUT', q === 'P' ? '#ffe066' : '#7fe8ff');
  g3Burst(x, hy, [L.col, '#fff'], q === 'P' ? 22 : 12, { max: q === 'P' ? 300 : 200, up: 120, grav: 300, size: 3 });
  g3Ring(x, hy, L.col, { r0: 18, vr: 220, life: 0.4, w: q === 'P' ? 4 : 2 });
  rt.flashLane[lane] = 1;
  if (rt.combo > 0 && rt.combo % 25 === 0) { g3Toast(`${rt.combo}er Kombo!`, 1000); g3Say(rt.name, g3Pick(RT_LINES.combo), { gap: 6 }); }
}
function rtMult() { return 1 + Math.min(3, Math.floor(rt.combo / 20) * 0.5); }
function rtHitY() { return g3.H - 66 - 112; }
function rtHorizon() { return Math.max(150, g3.H * 0.25); }

// ---------- Gerät im Takt ----------
function rtDevice(force) {
  const c = rt.ctrl;
  const mode = c >= 70 ? 'soft' : c >= 40 ? 'even' : c >= 15 ? 'hers' : 'wild';
  const key = mode + '|' + (rt.curBpm || rt.bpm) + '|' + (rt.section >= 4 ? 1 : 0);
  if (!force && key === rt.devKey) return;
  if (g3.edgeUntil > Date.now()) return;
  rt.devKey = key;
  const B = rt.curBpm || rt.bpm;
  let req;
  if (mode === 'soft') req = { low: 320, high: 820, bpm: Math.round(B / 2), texture: 'smooth' };
  else if (mode === 'even') req = { low: 120, high: 940, bpm: Math.round(B * 0.75), texture: 'smooth' };
  else if (mode === 'hers') req = { low: 40, high: 985, bpm: Math.min(220, B), texture: rt.section >= 3 ? 'accel' : 'smooth' };
  else req = { low: 450, high: 995, bpm: Math.min(230, Math.round(B * 1.35)), texture: 'tremor' };
  if (mode !== rt.mode) {
    const was = rt.mode; rt.mode = mode;
    if ((mode === 'hers' || mode === 'wild') && (was === 'soft' || was === 'even')) { g3Toast(`${g3First(rt.name)} übernimmt`, 1400); g3Say(rt.name, g3Pick(RT_LINES.lost), { gap: 4, level: 2 }); g3.flash = 0.7; }
    if ((mode === 'soft' || mode === 'even') && (was === 'hers' || was === 'wild')) { g3Toast('Du hast die Kontrolle zurück', 1400); g3Say(rt.name, g3Pick(RT_LINES.back), { gap: 4 }); }
  }
  g3Move(req, 0, `Im Takt ${B} bpm, Kontrolle ${Math.round(c)} (${mode})`);
}
function rtEdge() {
  rt.ctrl = Math.max(rt.ctrl, 75); rt.devKey = '';
  g3Say(rt.name, g3Pick(RT_LINES.edge), { force: true });
}

// ---------- Schleife ----------
function rtStep(dt) {
  if (!rt.started) return;
  rtGenerate();
  const now = rtNow();
  rt.curBpm = now >= (rt.secAt || 0) ? rt.bpm : (rt.prevBpm || rt.bpm);
  // Verpasste Noten
  rt.notes.forEach(n => {
    if (!n.done && !n.hit && now > n.t + 0.17) { n.done = true; rtJudge('M', n.lane); }
    if (n.holding) {
      // Gehaltene Note: laufend Punkte, am Ende sauber abschließen
      rt.score += dt * 160 * rtMult();
      if (Math.random() < dt * 30) g3Burst(rtLaneX(n.lane, 1), rtHitY(), [RT_LANES[n.lane].col], 1, { max: 140, up: 160, grav: 200 });
      if (now >= n.t + n.len) { n.holding = false; n.done = true; rt.ctrl = Math.min(100, rt.ctrl + 2); rtPop(n.lane, 'GEHALTEN', '#ffe066'); g3Sfx.good(); Object.keys(rt.held).forEach(k => { if (rt.held[k] === n) delete rt.held[k]; }); }
    }
  });
  rt.notes = rt.notes.filter(n => !(n.done && now > n.t + n.len + 0.6));
  rt.judge = rt.judge.filter(j => g3.t - j.t < 0.7);
  // Takt-Hüllkurve für Puls und Spektrum
  while (rt.kicks.length && rt.kicks[0] <= now) { rt.kicks.shift(); rt.beatEnv = 1; }
  rt.beatEnv = Math.max(0, rt.beatEnv - dt * 4);
  rt.spectrum = rt.spectrum.map((v, i) => Math.max(v * 0.86, (rt.beatEnv * (0.5 + 0.5 * Math.sin(i * 1.7 + g3.t * 3))) * (0.5 + Math.random() * 0.5) + (rt.mode === 'wild' ? 0.3 : 0) * Math.random()));
  rt.flashLane = rt.flashLane.map(v => Math.max(0, v - dt * 4));
  // Neuer Abschnitt
  if (rt.section !== rt.secShown && now >= (rt.secAt || 0)) {
    if (rt.secShown != null) { g3Toast(`Tempo ${rt.curBpm}`, 1200); g3Say(rt.name, g3Pick(RT_LINES.faster), { gap: 5 }); }
    rt.secShown = rt.section;
  }
  // Kontrolle zieht langsam zur Mitte
  if (now > 0) rtDevice(false);
  if (g3.edgeUntil && g3.edgeUntil <= Date.now()) { g3.edgeUntil = 0; rtDevice(true); }
  rt.grid = (rt.grid + dt * (rt.curBpm || rt.bpm) / 60) % 1;
  const acc = rt.P + rt.G + rt.M ? Math.round((rt.P + rt.G * 0.6) / (rt.P + rt.G + rt.M) * 100) : 100;
  g3Hud(Math.round(rt.score).toLocaleString('de-DE'), `${rt.curBpm || rt.bpm} bpm · Kombo ${rt.combo} · ${acc}%${g3HrText()} · Rekord ${g3Scores('companion_rhythm').reduce((a, x) => Math.max(a, x.score || 0), 0).toLocaleString('de-DE')}`);
}

// ---------- Zeichnen ----------
function rtDraw(c, W, H) {
  const t = g3.t;
  const hy = rtHitY(), hz = rtHorizon();
  const danger = rt.ctrl < 40 ? (40 - rt.ctrl) / 40 : 0;
  // Hintergrund
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, `rgb(${18 + danger * 50},${6},${34 - danger * 10})`); g.addColorStop(0.5, `rgb(${10 + danger * 30},4,${22})`); g.addColorStop(1, '#030106');
  c.fillStyle = g; c.fillRect(-10, -10, W + 20, H + 20);
  // Sonnen-Streifen hinter ihr
  const sunR = Math.min(W * 0.42, 170);
  const sg = c.createLinearGradient(0, hz - sunR, 0, hz + sunR * 0.2);
  sg.addColorStop(0, `rgba(255,${120 - danger * 80},${200 - danger * 140},0.55)`); sg.addColorStop(1, 'rgba(255,60,120,0.05)');
  c.save(); c.beginPath(); c.arc(W / 2, hz, sunR, Math.PI, 0); c.fillStyle = sg; c.fill();
  c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 7; i++) { const y = hz - sunR * 0.1 - i * sunR * 0.13; c.fillRect(W / 2 - sunR, y, sunR * 2, 2 + i * 0.6); }
  c.restore();
  // Spektrum-Ring
  const pr = Math.min(64, W * 0.15) * (1 + rt.beatEnv * 0.08);
  const px = W / 2, py = hz - pr * 0.55;
  c.save(); c.globalCompositeOperation = 'lighter';
  rt.spectrum.forEach((v, i) => {
    const a = (i / rt.spectrum.length) * Math.PI * 2 - Math.PI / 2;
    const l = 6 + v * 34;
    c.strokeStyle = `hsla(${300 + i * 2 - danger * 300},90%,${60 + v * 20}%,${0.5 + v * 0.5})`; c.lineWidth = 3;
    c.beginPath(); c.moveTo(px + Math.cos(a) * (pr + 6), py + Math.sin(a) * (pr + 6)); c.lineTo(px + Math.cos(a) * (pr + 6 + l), py + Math.sin(a) * (pr + 6 + l)); c.stroke();
  });
  c.restore();
  // Highway
  const laneW = W * 0.3;
  const s0 = 0.16;
  const yAt = s => hz + (hy - hz) * ((s - s0) / (1 - s0));
  const road = c.createLinearGradient(0, hz, 0, H);
  road.addColorStop(0, 'rgba(30,8,50,0.2)'); road.addColorStop(1, 'rgba(30,8,50,0.85)');
  c.fillStyle = road;
  c.beginPath(); c.moveTo(W / 2 - laneW * 1.5 * s0, hz); c.lineTo(W / 2 + laneW * 1.5 * s0, hz); c.lineTo(W / 2 + laneW * 1.5 * 1.25, H); c.lineTo(W / 2 - laneW * 1.5 * 1.25, H); c.fill();
  // Querlinien, die im Takt heranrollen
  c.strokeStyle = 'rgba(200,120,255,0.25)'; c.lineWidth = 1;
  for (let i = 0; i < 10; i++) {
    const p = ((i + rt.grid) / 10);
    const s = s0 + (1 - s0) * Math.pow(p, 1.45);
    const y = yAt(s);
    c.globalAlpha = p; c.beginPath(); c.moveTo(W / 2 - laneW * 1.5 * s, y); c.lineTo(W / 2 + laneW * 1.5 * s, y); c.stroke();
  }
  c.globalAlpha = 1;
  // Bahnränder
  c.save(); c.globalCompositeOperation = 'lighter';
  for (let i = 0; i <= 3; i++) {
    const off = (i - 1.5) * laneW;
    const col = i === 0 || i === 3 ? '#ff4f9a' : 'rgba(180,92,255,0.6)';
    c.strokeStyle = col; c.lineWidth = i === 0 || i === 3 ? 3 : 1.5; c.shadowColor = col; c.shadowBlur = 12;
    c.beginPath(); c.moveTo(W / 2 + off * s0, hz); c.lineTo(W / 2 + off * 1.25, H); c.stroke();
  }
  // Bahn leuchtet beim Drücken
  [0, 1, 2].forEach(l => {
    const a = Math.max(rt.pressed[l] ? 0.35 : 0, rt.flashLane[l] * 0.5);
    if (a <= 0) return;
    const L = RT_LANES[l];
    const gg = c.createLinearGradient(0, hz, 0, hy); gg.addColorStop(0, L.glow + '0)'); gg.addColorStop(1, L.glow + a + ')');
    c.fillStyle = gg;
    c.beginPath(); c.moveTo(W / 2 + (l - 1.5) * laneW * s0, hz); c.lineTo(W / 2 + (l - 0.5) * laneW * s0, hz); c.lineTo(W / 2 + (l - 0.5) * laneW, hy); c.lineTo(W / 2 + (l - 1.5) * laneW, hy); c.fill();
  });
  c.restore();
  // Ihr Porträt
  c.save(); c.shadowColor = danger > 0 ? '#ff2d55' : '#ff7ad9'; c.shadowBlur = 24 + rt.beatEnv * 20;
  c.beginPath(); c.arc(px, py, pr + 3, 0, Math.PI * 2); c.fillStyle = danger > 0 ? '#ff2d55' : '#ff7ad9'; c.fill(); c.restore();
  g3DrawPortrait(c, rt.img, px - pr, py - pr, pr * 2, pr * 2, { round: true, letter: rt.name });
  // Noten
  const now = rtNow(), A = rtApproach();
  const proj = tt => { const p = 1 - (tt - now) / A; const s = s0 + (1 - s0) * Math.pow(Math.max(0, p), 1.45); return { p, s, y: yAt(s) }; };
  rt.notes.slice().sort((a, b) => b.t - a.t).forEach(n => {
    if (n.done && !n.holding && n.len === 0) return;
    const head = proj(Math.max(n.t, n.holding ? now : n.t));
    if (head.p < 0) return;
    const L = RT_LANES[n.lane];
    // Haltebalken
    if (n.len > 0) {
      const tail = proj(n.t + n.len);
      if (tail.p > -0.2) {
        const ts = Math.max(s0, tail.s), ty = tail.p < 0 ? hz : tail.y;
        const hs = head.s, hyy = head.y;
        c.save(); c.globalCompositeOperation = 'lighter';
        c.fillStyle = L.glow + (n.holding ? '0.75)' : n.done ? '0.15)' : '0.45)');
        c.beginPath();
        c.moveTo(rtLaneX(n.lane, ts) - 12 * (0.3 + 0.7 * ts), ty); c.lineTo(rtLaneX(n.lane, ts) + 12 * (0.3 + 0.7 * ts), ty);
        c.lineTo(rtLaneX(n.lane, hs) + 12 * (0.3 + 0.7 * hs), hyy); c.lineTo(rtLaneX(n.lane, hs) - 12 * (0.3 + 0.7 * hs), hyy); c.fill();
        c.restore();
      }
    }
    if (n.done && !n.holding) return;
    const x = rtLaneX(n.lane, head.s), y = head.y, r = 25 * (0.32 + 0.68 * head.s);
    c.save();
    c.shadowColor = L.col; c.shadowBlur = 18 * head.s + 6;
    const ng = c.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    ng.addColorStop(0, '#fff'); ng.addColorStop(0.35, L.col); ng.addColorStop(1, 'rgba(0,0,0,0.4)');
    c.fillStyle = ng;
    if (n.lane === 1) { g3Heart(c, x, y + r * 0.2, r * 1.4); c.fill(); }
    else { c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); c.fill(); }
    if (n.dbl) { c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke(); }
    c.restore();
  });
  // Trefferzone
  [0, 1, 2].forEach(l => {
    const x = rtLaneX(l, 1), L = RT_LANES[l];
    c.save();
    c.shadowColor = L.col; c.shadowBlur = 16 + (rt.pressed[l] ? 20 : 0) + rt.beatEnv * 10;
    c.strokeStyle = L.col; c.lineWidth = 3;
    c.beginPath(); c.arc(x, hy, 26 + (rt.pressed[l] ? 3 : 0), 0, Math.PI * 2); c.stroke();
    c.fillStyle = L.glow + (0.12 + (rt.pressed[l] ? 0.3 : 0) + rt.flashLane[l] * 0.4) + ')'; c.fill();
    c.restore();
  });
  // Urteile
  c.textAlign = 'center'; c.textBaseline = 'middle';
  rt.judge.forEach(j => {
    const a = 1 - (g3.t - j.t) / 0.7;
    c.globalAlpha = Math.max(0, a); c.font = `800 ${16 + (1 - a) * 6}px sans-serif`; c.fillStyle = j.col;
    c.fillText(j.text, rtLaneX(j.lane, 1), hy - 48 - (1 - a) * 24);
  });
  c.globalAlpha = 1;
  // Kombo
  if (rt.combo >= 5) { c.font = `800 ${34 + rt.beatEnv * 6}px sans-serif`; c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillText(rt.combo, W / 2, (hz + hy) / 2 + 30); c.font = '600 12px sans-serif'; c.fillText('KOMBO ×' + rtMult().toFixed(1), W / 2, (hz + hy) / 2 + 58); }
  // Kontrolle
  const bw = W - 120, bx = 60, byy = 74;
  g3RR(c, bx, byy, bw, 10, 5); c.fillStyle = 'rgba(0,0,0,0.5)'; c.fill();
  const cg = c.createLinearGradient(bx, 0, bx + bw, 0); cg.addColorStop(0, '#ff2d55'); cg.addColorStop(0.4, '#ffb34f'); cg.addColorStop(0.7, '#7fe8ff'); cg.addColorStop(1, '#5dff9a');
  g3RR(c, bx, byy, bw * rt.ctrl / 100, 10, 5); c.fillStyle = cg; c.fill();
  c.font = '600 11px sans-serif'; c.fillStyle = '#fff'; c.textAlign = 'center';
  c.fillText(rt.mode === 'soft' ? 'Du hast die Kontrolle' : rt.mode === 'even' ? 'Im Gleichgewicht' : rt.mode === 'hers' ? `${g3First(rt.name)} übernimmt` : `${g3First(rt.name)} lässt dich nicht mehr los`, W / 2, byy + 22);
  // Anzählen
  if (now < 0) { c.font = '800 64px sans-serif'; c.fillStyle = '#fff'; c.globalAlpha = 0.85; c.fillText(Math.ceil(-now), W / 2, H * 0.55); c.globalAlpha = 1; }
  // Gefahr: roter Puls an den Rändern
  if (danger > 0) { const v = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.7); v.addColorStop(0, 'rgba(255,0,60,0)'); v.addColorStop(1, `rgba(255,0,60,${danger * 0.35 * (0.6 + 0.4 * rt.beatEnv)})`); c.fillStyle = v; c.fillRect(0, 0, W, H); }
}

function rtEnd(came) {
  const total = rt.P + rt.G + rt.M;
  const acc = total ? (rt.P + rt.G * 0.6) / total : 0;
  const grade = acc >= 0.92 ? 'S' : acc >= 0.8 ? 'A' : acc >= 0.65 ? 'B' : acc >= 0.5 ? 'C' : 'D';
  try { if (rt.bus) { const ac = g3Snd.ctx; rt.bus.gain.setTargetAtTime(0.0001, ac.currentTime, 0.4); } } catch (e) { quietErr(e); }
  g3Say(rt.name, g3Pick(RT_LINES.end), { force: true });
  const entry = { score: Math.round(rt.score), name: rt.name, fig: rt.fig.id, grade, combo: rt.maxCombo, bpm: rt.bpm, t: Date.now(), time: Math.round(Math.max(0, rtNow())) };
  const S = g3Save('companion_rhythm', entry);
  return {
    label: entry.score > S.best ? '✨ Neuer Rekord' : came ? 'Gekommen' : 'Beendet',
    big: `<span style="color:#ffe066;">${grade}</span> · ${entry.score.toLocaleString('de-DE')}`,
    sub: `${Math.round(acc * 100)}% Treffer · ${rt.P} perfekt · ${rt.G} gut · ${rt.M} verpasst<br>Beste Kombo ${rt.maxCombo} · bis ${rt.bpm} bpm`,
    html: g3Bestlist(S.list, x => `${esc(g3First(x.name))} · ${x.grade || ''}`, entry),
    again: () => rtStart(rt.fig), againLabel: `Nochmal mit ${g3First(rt.name)}`,
  };
}

// ---------- Die Arcade-Spiele in „Spielen" einhängen ----------

// =====================================================================
// ======================= ⏱ AUF DIE MINUTE =======================
// =====================================================================
// Ein Live-Gespräch mit Ziel: Ich stelle eine Zeit ein (z. B. 20 Minuten) und
// wie viele Kanten ich unterwegs erleben will. Genau zur eingestellten Minute
// soll ich kommen. Die Figuren kennen den Plan, die verbleibende Zeit und
// meinen Zustand (Puls, Körpergeräusche) und steuern Worte und Tempo darauf
// hin. Die App selbst passt das Gerät an den Plan an: zu früh zu hoch → sie
// bremst, hinterher → sie legt zu. Am Ende zählt, wie genau es gepasst hat.
const DL_KEY = 'companion_deadline';
const DL_LOG = 'companion_deadlineLog';
function dlCfg() { try { return Object.assign({ min: 20, edges: 2 }, JSON.parse(localStorage.getItem(DL_KEY) || '{}')); } catch (e) { return { min: 20, edges: 2 }; } }
function dlSaveCfg(c) { safeSet(DL_KEY, JSON.stringify(c)); }
function dlLogList() { try { return JSON.parse(localStorage.getItem(DL_LOG) || '[]'); } catch (e) { return []; } }
function dlClock(ms) { return new Date(ms).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }); }
// Wie lange braucht Til vom Beginn des Finales bis zum Kommen? Wird mit jeder
// Runde gelernt (Mittelwert der letzten fünf), bis dahin ein Viertel der Zeit.
function dlFinalMs(totalMs) {
  const past = dlLogList().filter(x => x.finalTookMs > 30000 && x.finalTookMs < 900000).slice(-5).map(x => x.finalTookMs);
  const base = past.length >= 2 ? past.reduce((a, b) => a + b, 0) / past.length * 1.1 : totalMs * 0.25;
  return Math.round(Math.max(90000, Math.min(480000, Math.min(totalMs * 0.5, base))));
}
// Aktueller Zustand 0-100: Körpergeräusche (mit Puls kombiniert) oder Puls allein
function dlLevel() {
  try { if (micSense.analyser && Date.now() - micSense.startedAt > 45000 && Number.isFinite(micSense.score)) return Math.round(micSense.score); } catch (e) { quietErr(e); }
  try { const h = hrScore(); if (h != null) return Math.round(h); } catch (e) { quietErr(e); }
  return null;
}
// Auch beim Laden sicher (game existiert erst später - typeof hilft bei const nicht)
function dlState() {
  const D = game.dl, now = Date.now();
  const el = now - game.startedAt, T = game.durationMs, F = D.finalMs;
  const done = edgeCount - game.edgesAtStart;
  let phase;
  if (game.phase === 'over') phase = 'over';
  else if (el >= T) phase = 'due';
  else if (el >= T - F) phase = 'final';
  else if (inDanger || now - D.lastEdgeAt < 45000) phase = 'cool';
  else if (done < D.edges) phase = el >= D.slots[done] - 60000 ? 'edge' : 'build';
  else phase = 'hold';
  // Ziel-Zustand laut Plan
  let target;
  if (phase === 'due') target = 100;
  else if (phase === 'final') target = Math.round(62 + 38 * Math.min(1, (el - (T - F)) / F));
  else if (phase === 'cool') target = 50;
  else if (phase === 'edge') target = 92;
  else if (phase === 'hold') target = 62;
  else {
    const from = done ? D.slots[done - 1] + 45000 : 0, to = D.slots[done] - 60000;
    target = Math.round(30 + 50 * Math.max(0, Math.min(1, (el - from) / Math.max(1, to - from))));
  }
  const level = dlLevel();
  return { el, T, F, left: T - el, done, phase, target, level, diff: level == null ? null : level - target, nextEdgeIn: done < D.edges ? D.slots[done] - el : null };
}
const DL_PHASE = { build: 'Aufbau', edge: 'Kante', cool: 'Durchatmen', hold: 'Halten', final: 'Finale', due: 'Jetzt!', over: 'Vorbei' };

// ---------- Einrichtung: Zeit, Kanten, Besetzung, Szene (mit Würfel) ----------
const dl = { cast: null, scene: null, rolling: false };
function dlOpenSetup() {
  try { const r = blockedReason(); if (r) { showLimitScreen(r); return; } } catch (e) { quietErr(e); }
  const cfg = dlCfg();
  if (!dl.cast) dl.cast = aiCharacters().filter(c => !c.isNarrator && c.figureId).map(c => c.figureId).slice(0, 3);
  if (!dl.cast.length) dl.cast = pickFigures(1).map(f => f.id);
  if (dl.scene == null) dl.scene = (localStorage.getItem('companion_sceneDesc') || '').trim();
  const wrap = sheetWrap('dlSheet', '⏱ Auf die Minute');
  const body = wrap.querySelector('.sheet-body');
  const paint = () => {
    const c = dlCfg();
    const target = Date.now() + c.min * 60000;
    const maxEdges = Math.max(0, Math.floor((c.min * 60000 - dlFinalMs(c.min * 60000)) / 150000));
    if (c.edges > maxEdges) { c.edges = maxEdges; dlSaveCfg(c); }
    const figs = dl.cast.map(getFigure).filter(Boolean);
    const last = dlLogList().filter(x => !x.silent).slice(-1)[0];   // 5.40: Runden aus „Ohne Worte" zählen nur fürs Lernen
    body.innerHTML = `
      <p class="hint" style="margin-top:0;">Du stellst die Zeit ein - genau dann sollst du kommen. Die Figuren kennen den Plan, die Restzeit und (mit Pulsgurt oder Kopfhörer) deinen Zustand und steuern Worte und Tempo so, dass es auf die Minute passt.</p>
      <div style="display:flex; align-items:baseline; justify-content:space-between; margin-top:14px;"><b>Zeit</b><span style="font-size:22px; font-weight:700; font-variant-numeric:tabular-nums;">${c.min} Min <span style="font-size:13px; font-weight:400; color:var(--text-dim);">→ Ziel ${dlClock(target)}</span></span></div>
      <input type="range" id="dlMin" min="5" max="60" step="1" value="${c.min}" style="width:100%; margin:8px 0 4px;">
      <div style="display:flex; align-items:center; justify-content:space-between; margin-top:12px;">
        <div><b>Kanten unterwegs</b><div class="hint" style="margin:2px 0 0;">bei ${c.min} Min höchstens ${maxEdges}</div></div>
        <div style="display:flex; align-items:center; gap:10px;">
          <button type="button" id="dlEdgeMinus" class="btn-secondary" style="width:44px; padding:8px 0;">−</button>
          <span style="font-size:22px; font-weight:700; min-width:22px; text-align:center;">${c.edges}</span>
          <button type="button" id="dlEdgePlus" class="btn-secondary" style="width:44px; padding:8px 0;">+</button>
        </div>
      </div>
      <div style="margin-top:16px;"><b>Wer ist dabei?</b></div>
      <div style="display:flex; gap:10px; flex-wrap:wrap; margin-top:8px;">
        ${figs.map(f => { const v = latestVersion(f) || {}; return `<div style="width:62px; text-align:center;"><div style="width:58px; height:58px; border-radius:50%; overflow:hidden; margin:0 auto; background:var(--bg-panel-raised); border:2px solid var(--accent);">${v.image ? `<img src="${esc(v.image)}" style="width:100%; height:100%; object-fit:cover; object-position:50% 18%;">` : ''}</div><div style="font-size:12px; margin-top:4px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc((v.name || '').split(' ')[0])}</div></div>`; }).join('')}
        <button type="button" id="dlCastBtn" style="width:58px; height:58px; border-radius:50%; border:1px dashed var(--line); background:none; color:var(--text-dim); font-size:22px;">✎</button>
      </div>
      <div style="display:flex; align-items:center; justify-content:space-between; margin-top:16px;"><b>Szene</b><button type="button" id="dlDice" class="btn-secondary" style="width:auto; padding:7px 14px;">${dl.rolling ? '🎲 würfelt …' : '🎲 Würfeln'}</button></div>
      <textarea id="dlScene" rows="4" style="width:100%; margin-top:8px; box-sizing:border-box;" placeholder="Leer lassen oder würfeln - dann wählen die Figuren selbst.">${esc(dl.scene)}</textarea>
      ${last ? `<p class="hint">Letztes Mal: ${esc(dlVerdict(last.diffSec))} (${last.min} Min, ${last.edgesDone}/${last.edgesPlan} Kanten).</p>` : ''}
      <button type="button" id="dlGo" class="btn-primary" style="margin-top:14px;" ${figs.length ? '' : 'disabled'}>Los - Ziel ${dlClock(target)}</button>`;
    body.querySelector('#dlMin').oninput = e => { const c2 = dlCfg(); c2.min = parseInt(e.target.value, 10); dlSaveCfg(c2); paint(); };
    body.querySelector('#dlEdgeMinus').onclick = () => { const c2 = dlCfg(); c2.edges = Math.max(0, c2.edges - 1); dlSaveCfg(c2); paint(); };
    body.querySelector('#dlEdgePlus').onclick = () => { const c2 = dlCfg(); c2.edges = Math.min(maxEdges, c2.edges + 1); dlSaveCfg(c2); paint(); };
    body.querySelector('#dlScene').oninput = e => { dl.scene = e.target.value; };
    body.querySelector('#dlCastBtn').onclick = () => {
      const pool = pickFigures(999).sort((a, b) => latestVersion(a).name.localeCompare(latestVersion(b).name));
      openFigurePicker({ title: 'Wer ist dabei?', hint: 'Bis zu drei Figuren.', items: pool.map(f => figurePickItem(f)), multi: true, max: 3, selected: dl.cast,
        random: () => pickFigures(1 + Math.floor(Math.random() * 2)).map(f => f.id), onDone: ids => { dl.cast = ids; paint(); } });
    };
    body.querySelector('#dlDice').onclick = () => dlRollScene(paint);
    body.querySelector('#dlGo').onclick = () => { closeSheet('dlSheet'); dlLaunch(); };
  };
  paint();
  openSheet('dlSheet');
}
async function dlRollScene(paint) {
  if (dl.rolling) return;
  const figs = dl.cast.map(getFigure).filter(Boolean);
  if (!figs.length) return;
  dl.rolling = true; paint();
  try {
    const setting = SURPRISE_SETTINGS[Math.floor(Math.random() * SURPRISE_SETTINGS.length)];
    const sys = `Du schreibst die Ausgangsszene für ein erotisches Live-Rollenspiel zwischen Erwachsenen (alle über 21). Ich bin Til.
Ort bzw. Rahmen (frei und überraschend ausgestalten): ${setting}.
Es spielen mit:
${figs.map(f => '- ' + describeCharacter(characterFromVersion(f))).join('\n')}

Schreibe eine Szenenbeschreibung in drei bis vier Sätzen, wie man sie ins Feld „Szene" schreibt: Ort mit Atmosphäre (Licht, Geräusche, Geruch), wie die Figuren dort sind und zueinander stehen, und warum ich dabei bin. Antworte NUR mit diesen Sätzen.`;
    const provider = localStorage.getItem('companion_llmProvider') || 'venice';
    const raw = await callProvider(provider, sys, [{ role: 'user', content: 'Schreib die Szene.' }], 1.0, taskBudget('draft', 500), { task: 'draft' });
    dl.scene = String(raw || '').replace(/^["„]|["“]$/g, '').trim();
  } catch (e) { alert('Würfeln ging nicht: ' + e.message); }
  dl.rolling = false; paint();
}
function dlLaunch() {
  const figs = dl.cast.map(getFigure).filter(Boolean);
  if (!figs.length) return;
  // Laufendes Spiel oder Gespräch sauber beenden, dann neu aufsetzen
  try { if (game.running) endGame('neues Spiel'); } catch (e) { quietErr(e); }
  try { if (history.length) writeDiaries(history.slice()); } catch (e) { quietErr(e); }
  try { resetSession('Auf die Minute'); els.transcript.innerHTML = ''; } catch (e) { quietErr(e); }
  switchMode('live');
  const meFig = archiveMeFigure();
  const me = characters.find(c => c.isUser) || (meFig ? characterFromVersion(meFig) : null);
  characters = [me, ...figs.map(f => characterFromVersion(f))].filter(Boolean);
  saveCharacters();
  // switchMode hat noch die alte Besetzung angesagt
  try { if (!history.length) els.transcript.innerHTML = ''; } catch (e) { quietErr(e); }
  safeSet('companion_sceneDesc', (dl.scene || '').trim());
  try { els.liveScene.value = (dl.scene || '').trim(); } catch (e) { quietErr(e); }
  try { renderLivePanel(); } catch (e) { quietErr(e); }
  if (!els.gameSelect.querySelector('option[value="deadline"]')) { const o = document.createElement('option'); o.value = 'deadline'; o.textContent = 'Auf die Minute'; els.gameSelect.appendChild(o); }
  els.gameSelect.value = 'deadline';
  els.liveStartBtn.click();
  // Der allgemeine Start-Handler merkt sich sonst „Live" bzw. „Sie entscheidet"
  noteRecent('deadline'); noteSession('deadline', 'Auf die Minute', figs.map(f => latestVersion(f).name.split(' ')[0]));
  try { updateSessionTitle(); } catch (e) { quietErr(e); }
  // Danach nicht hängen bleiben: Der nächste Live-Start ist wieder frei
  els.gameSelect.value = ''; safeSet('companion_game', '');
}

// ---------- Start, Takt, Ende ----------
// 4.06: Die Spiel-Funktionen (startGame, gameTick, …) rufen diese Teile direkt auf - früher waren es Wickel
function dlStart() {
    const cast = aiCharacters().filter(c => !c.isNarrator);
    if (!cast.length) { addMsg('system', 'Für „Auf die Minute" braucht es mindestens eine Figur.'); return; }
    clearInterval(game.timer);
    const cfg = dlCfg();
    const T = cfg.min * 60000, F = dlFinalMs(T);
    const avail = T - F;
    const n = Math.max(0, Math.min(cfg.edges, Math.floor(avail / 150000)));
    const slots = Array.from({ length: n }, (_, k) => Math.round(avail * (k + 1) / (n + 0.5)));
    Object.assign(game, { type: 'deadline', running: true, phase: 'play', startedAt: Date.now(), durationMs: T, choices: [], result: 0, resultWon: false, bets: [], betWinner: null, edgesAtStart: edgeCount });
    game.dl = { edges: n, slots, finalMs: F, lastEdgeAt: 0, lastDone: 0, lastPhase: '', lastReapply: 0, finalAt: 0, dueSaid: false, cast: cast.map(c => c.name) };
    releaseForced = false;
    if (sceneStep <= INTRO_STEPS) sceneStep = INTRO_STEPS + 1;
    const target = game.startedAt + T;
    addMsg('system', `⏱ Auf die Minute: Ziel ${dlClock(target)} (${cfg.min} Min)${n ? `, ${n} Kante${n > 1 ? 'n' : ''} unterwegs` : ''}. Das Finale beginnt etwa ${Math.round(F / 60000 * 10) / 10} Min vorher.${dlLevel() == null ? ' Ohne Pulsgurt oder Kopfhörer plant die App nur nach der Zeit.' : ''}`);
    logEvent('msg', { role: 'system', text: `Auf die Minute gestartet: ${cfg.min} Min, Ziel ${dlClock(target)}, Kanten geplant bei ${slots.map(s => fmtTime(s)).join(', ') || '-'}, Finale ab ${fmtTime(T - F)}.` });
    noteRecent('deadline'); noteSession('deadline', 'Auf die Minute', cast.map(c => c.name.split(' ')[0]));
    startAutoForGame();
    game.timer = setInterval(gameTick, 1000);
    renderGameHud();
}
function dlTick() {
    if (game.phase === 'over') { renderGameHud(); return; }
    const D = game.dl, S = dlState(), now = Date.now();
    if (S.done > D.lastDone) { D.lastDone = S.done; D.lastEdgeAt = now; addMsg('system', `✓ Kante ${S.done}${D.edges ? '/' + D.edges : ''} nach ${fmtTime(S.el)}${D.slots[S.done - 1] ? ` (geplant ${fmtTime(D.slots[S.done - 1])})` : ''}.`); }
    if (S.phase !== D.lastPhase) {
      const prev = D.lastPhase; D.lastPhase = S.phase;
      if (S.phase === 'final' && !D.finalAt) {
        D.finalAt = now; releaseForced = true;
        if (inDanger) endEdge('Finale');
        if (S.done < D.edges) logEvent('msg', { role: 'system', text: `Auf die Minute: ${D.edges - S.done} Kante(n) ausgelassen - die Zeit reicht nicht mehr.` });
        addMsg('system', `🔥 Finale - noch ${fmtTime(S.left)} bis ${dlClock(game.startedAt + game.durationMs)}.`);
      }
      if (S.phase === 'due' && !D.dueSaid) { D.dueSaid = true; releaseForced = true; addMsg('system', '⏰ Jetzt!'); try { ringBell(2); } catch (e) { quietErr(e); } }
      if (prev) logEvent('msg', { role: 'system', text: `Auf die Minute: ${DL_PHASE[S.phase]} (${fmtTime(S.el)}, Zustand ${S.level ?? '?'} / Plan ${S.target}).` });
      D.lastReapply = 0;
    }
    // Gerät regelmäßig an den Plan anpassen
    if (now - D.lastReapply > 12000) { D.lastReapply = now; [device1, device2].forEach(d => { try { d.reapply(); } catch (e) { quietErr(e); } }); }
    renderGameHud();
}
// Gerät: an den Plan anpassen - zu früh zu hoch → bremsen, hinterher → zulegen
function dlShapeRequest(req) {
    if (game.phase === 'over' || !req) return req;
    const tex = req.texture || 'smooth';
    if (tex === 'stop' || tex === 'hold') return req;
    const S = dlState();
    let low = req.low ?? 300, high = req.high ?? 700, bpm = req.bpm || 60;
    const minLen = len => { if (high - low < len) { const mid = (low + high) / 2; low = Math.max(0, Math.round(mid - len / 2)); high = Math.min(999, low + len); low = Math.max(0, high - len); } };
    const ahead = S.diff != null && S.diff > 10, behind = S.diff != null && S.diff < -15;
    if (S.phase === 'cool') bpm = Math.min(bpm, 40);
    else if (S.phase === 'due') { bpm = Math.max(bpm, 150); minLen(800); }
    else if (S.phase === 'final') {
      const p = Math.min(1, (S.el - (S.T - S.F)) / S.F);
      if (ahead && S.left > 60000) bpm = Math.min(bpm, 70);
      else { bpm = Math.max(bpm, 55 + 110 * p + (behind ? 25 : 0)); minLen(350 + 550 * p); }
    } else if (S.phase === 'edge') { bpm = Math.max(bpm, 90 + (behind ? 30 : 0)); minLen(600); }
    else {
      if (ahead) bpm = Math.min(bpm, 60);
      else if (behind) bpm = Math.max(bpm, 75);
      if (S.phase === 'hold') bpm = Math.min(bpm, 95);
    }
    return Object.assign({}, req, { bpm: Math.round(Math.min(230, bpm)), low: Math.round(low), high: Math.round(high) });
}
// Kommen erst im Finale erlaubt; „Sie entscheidet" ruht während des Spiels (steht in releaseAllowed/herCallEnabled)
// ---------- Was die Figuren wissen ----------
function dlPromptBody(short) {
  const D = game.dl, S = dlState();
  const target = dlClock(game.startedAt + game.durationMs);
  const body = S.level == null ? '' : ` Sein Zustand gerade: ${S.level} von 100 (Plan: ${S.target})${typeof hr !== 'undefined' && hr.connected && hr.bpm ? `, Puls ${hr.bpm}` : ''}.`;
  const pace = S.diff == null ? '' : S.diff > 10 ? ' Er ist dem Plan VORAUS - zu erregt für diesen Zeitpunkt: bremst, werdet langsamer und sanfter, lenkt ab, haltet ihn hin.' : S.diff < -15 ? ' Er ist HINTER dem Plan: legt zu, werdet direkter, schneller und verführerischer.' : ' Er liegt genau im Plan - so weitermachen.';
  const edges = D.edges ? ` Geplant: ${D.edges} Kante${D.edges > 1 ? 'n' : ''}, geschafft: ${S.done}.` : '';
  let what;
  if (S.phase === 'build') what = `Baut langsam auf.${S.nextEdgeIn != null ? ` Die nächste Kante ist in etwa ${fmtTime(S.nextEdgeIn)} geplant - steigert bis dahin.` : ''}`;
  else if (S.phase === 'edge') what = 'JETZT ist eine Kante dran: Bringt ihn bis kurz vor den Höhepunkt - aber nicht darüber. Er soll „Kurz davor" sagen; dann sofort bremsen.';
  else if (S.phase === 'cool') what = 'Er war gerade an der Kante: bremst, lasst ihn runterkommen, lobt ihn - aber haltet ihn warm.';
  else if (S.phase === 'hold') what = `Alle Kanten geschafft. Haltet ihn auf mittlerer Höhe, nicht mehr - das Finale beginnt in ${fmtTime(S.T - S.F - S.el)}.`;
  else if (S.phase === 'final') what = `FINALE: noch ${fmtTime(S.left)}. Steigert gleichmäßig, sodass er GENAU um ${target} kommt - nicht früher. Nennt ihm die Restzeit ab und zu.`;
  else if (S.phase === 'due') what = `DIE ZEIT IST DA (${target}). Er soll JETZT kommen - zählt runter, gebt alles, erlaubt es ihm ausdrücklich.`;
  else return '';
  if (short) return `(AUF DIE MINUTE - ${DL_PHASE[S.phase]}, noch ${fmtTime(Math.max(0, S.left))}: ${what}${pace})`;
  return `\n\nSPIEL: AUF DIE MINUTE. Til soll genau um ${target} kommen - in ${S.left > 0 ? fmtTime(S.left) : 'diesem Moment'}. Ihr alle arbeitet zusammen darauf hin und steuert Tempo, Worte und Steigerung so, dass es auf die Minute passt; die App passt das Gerät an den Plan an.${edges} Phase: ${DL_PHASE[S.phase]}. ${what}${body}${pace} Kommt er vor dem Finale an die Grenze, bremst sofort - zu früh zählt als verfehlt.`;
}
function dlGameBlock() {
  if (game.phase === 'over') return `\n\nSPIEL VORBEI (Auf die Minute): Til ist gekommen - ${dlVerdict(game.dlDiffSec)}. Reagiert darauf, lobt oder neckt ihn, und lasst ihn sanft ausklingen.`;
  return dlPromptBody(false);
}
// ---------- Anzeige ----------
function dlHud() {
    els.gameHud.style.display = '';
    const S = dlState(), D = game.dl;
    const key = 'deadline|' + game.phase;
    if (key !== gameHudKey) {
      gameHudKey = key;
      els.gameButtons.innerHTML = '';
      if (game.phase !== 'over') els.gameButtons.appendChild(gameButton('💦 Gekommen', () => { els.textInput.value = 'Ich bin gekommen!'; sendTypedMessage(); }, true));
      els.gameButtons.appendChild(gameButton(game.phase === 'over' ? 'Schließen' : 'Beenden', () => endGame('beendet')));
    }
    if (game.phase === 'over') { els.gameStatus.textContent = `⏱ ${dlVerdict(game.dlDiffSec)}`; return; }
    const lv = S.level == null ? '' : ` · ${hr.connected && hr.bpm ? '❤ ' + hr.bpm + ' ' : ''}${S.level}/${S.target}`;
    els.gameStatus.textContent = `⏱ ${S.left > 0 ? 'noch ' + fmtTime(S.left) : 'JETZT'} · Ziel ${dlClock(game.startedAt + game.durationMs)} · ${DL_PHASE[S.phase]}${D.edges ? ` · Kante ${Math.min(S.done, D.edges)}/${D.edges}` : ''}${lv}`;
}
// ---------- Gekommen: wie genau war es? ----------
function dlVerdict(sec) {
  if (sec == null) return '';
  const a = Math.abs(sec), t = a < 60 ? `${a} s` : `${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')} Min`;
  if (a <= 20) return `Punktlandung (${sec === 0 ? 'genau' : t + (sec < 0 ? ' früher' : ' später')})`;
  return sec < 0 ? `${t} zu früh` : `${t} zu spät`;
}
function dlFinish() {
  if (!dlRunning() || game.phase === 'over') return;
  const D = game.dl, now = Date.now();
  const target = game.startedAt + game.durationMs;
  const diffSec = Math.round((now - target) / 1000);
  const done = edgeCount - game.edgesAtStart;
  game.dlDiffSec = diffSec;
  game.phase = 'over';
  const entry = { t: now, min: Math.round(game.durationMs / 60000), edgesPlan: D.edges, edgesDone: done, diffSec, finalTookMs: D.finalAt ? now - D.finalAt : null, cast: D.cast.map(n => n.split(' ')[0]) };
  const list = dlLogList(); list.push(entry);
  try { safeSet(DL_LOG, JSON.stringify(list.slice(-60))); } catch (e) { quietErr(e); }
  const a = Math.abs(diffSec);
  const best = list.filter(x => x !== entry && !x.silent).reduce((m, x) => Math.min(m, Math.abs(x.diffSec)), Infinity);
  addMsg('system', `⏱ ${dlVerdict(diffSec)} · ${done}/${D.edges} Kanten${a < best && list.length > 1 ? ' · neuer Bestwert' : ''}${D.finalAt ? ` · Finale dauerte ${fmtTime(now - D.finalAt)}` : ''}.`);
  logEvent('msg', { role: 'system', text: `Auf die Minute: gekommen ${dlVerdict(diffSec)}, Kanten ${done}/${D.edges}.` });
  autoPlaying = false; setAutoStatus(false);
  renderGameHud();
}

// =====================================================================
// ======================= 🤫 OHNE WORTE (5.23) =======================
// =====================================================================
// Handy weglegen, Augen zu: keine Figuren, keine Stimme, keine Musik. Ich wähle nur die Zeit (1-30 min),
// das Gerät übernimmt - gemütlich anfangen, steigern, viel Abwechslung (auch die übermenschlichen
// Bewegungen), und zur eingestellten Zeit soll ich kommen. Puls und Körpergeräusche (wenn vorhanden)
// zeigen, wie weit ich bin: zu früh zu hoch → etwas zurück, hinterher → mehr. Danach sanft ausklingen.
const OW_LOG = 'companion_silentLog';
const owState = { on: false, startAt: 0, T: 0, F: 0, timer: null, nextAt: 0, segL: -1, segName: '', L: 0, level: null, peak: 0, peakAt: 0, cameAt: 0, endAt: 0, lastNames: [], audio: null, wake: null, finalAt: 0, edgeAt: 0, micByUs: false };
function owLogList() { try { return JSON.parse(localStorage.getItem(OW_LOG) || '[]'); } catch (e) { return []; } }
// 5.39: Auswahl, wie es sich anfühlen soll. '' = wie bisher (Stand 5.25, unverändert)
const OW_ARTS = [['', '🤫 Wie bisher - bunt gemischt'], ['mund', '👄 Blowjob'], ['hand', '✋ Handjob'], ['busen', '🍒 Zwischen den Brüsten'], ['reiten', '🐎 Reiten'], ['doggy', '🍑 Von hinten'], ['missionar', '🛏 Missionar'], ['wechsel', '🔀 Stellungswechsel - alles nacheinander']];
// Bewegungs-Bausteine je Stufe (Namen aus der Musterbibliothek). Stufe 1 gemütlich … 4 Finale.
const OW_POOL = [
  ['tief_langsam', 'gleiten', 'wiegen', 'welle', 'schaukeln', 'ganze_laenge', 'tauchen', 'herzschlag', 'wellen_runter'],
  ['ebbe_flut', 'kaskade', 'spirale', 'wellenhub', 'huebchen', 'wellen_hoch', 'brandung', 'spitze_necken', 'steigern', 'abbremsen', 'stottern', 'gelernt'],
  ['zitterhub', 'uebernatuerlich', 'schwebung', 'wirbel', 'tief_steigern', 'zittern_oben', 'stampfen', 'beben_mitte', 'ebbe_flut', 'unberechenbar', 'gelernt'],
  ['ganze_laenge', 'zitterhub', 'rampe', 'wirbel', 'uebernatuerlich', 'tief_steigern', 'steigern', 'spirale'],
];
function owBand(L) { return L < 0.32 ? 0 : L < 0.6 ? 1 : L < 0.84 ? 2 : 3; }
// Geplante Intensität (0-1) zur Zeit e, angepasst an den gemessenen Zustand (0-100 oder null)
function owIntensity(e, T, F, level) {
  const B = Math.max(1, T - F);
  let base, tgt;
  if (e < B) { const x = e / B; base = 0.12 + 0.62 * Math.pow(x, 1.15); tgt = 10 + 62 * x; }
  else { const x = Math.min(1, (e - B) / Math.max(1, F)); base = 0.76 + 0.24 * x; tgt = 72 + 28 * x; }
  if (e >= T) { base = 1; tgt = 100; }
  if (level != null) {
    const d = level - tgt;
    if (e < B) base -= Math.max(-0.18, Math.min(0.22, d / 160));          // zu früh zu hoch → zurück, hinterher → mehr
    else if (d < -15) base += 0.12;                                       // im Finale noch weit weg → nachlegen
    else if (d > 12 && T - e > 60000) base -= 0.06;                       // fast da, aber noch über eine Minute → kurz halten
  }
  return Math.max(0.08, Math.min(1, base));
}
// Ein Abschnitt: Muster aus der passenden Stufe, Tempo innerhalb der Stufe fein nachgestellt
function owPlan(L) {
  const band = owBand(L), pool = OW_POOL[band].filter(n => !owState.lastNames.includes(n));
  const name = (pool.length ? pool : OW_POOL[band])[Math.floor(Math.random() * (pool.length || OW_POOL[band].length))];
  const tempo = band === 0 ? 'langsam' : band === 1 ? (L < 0.46 ? 'langsam' : 'mittel') : band === 2 ? (L < 0.72 ? 'mittel' : 'schnell') : 'schnell';
  let steps = [];
  try { steps = expandPattern(name, tempo) || []; } catch (e) { quietErr(e); }
  const lo = [0, 0.32, 0.6, 0.84][band], hi = [0.32, 0.6, 0.84, 1.01][band];
  const f = 0.85 + 0.35 * Math.max(0, Math.min(1, (L - lo) / (hi - lo)));
  steps = steps.filter(s => s && !/sigref|duettref/.test(s.type)).map(s => { const c = Object.assign({}, s); delete c.fx; if (Number.isFinite(c.bpm)) c.bpm = Math.max(8, Math.min(MOTION_LIMITS.maxBpm, Math.round(c.bpm * f))); return c; });
  if (!steps.length) steps = [{ type: 'osc', low: 80, high: 920, bpm: Math.round(20 + L * 150), texture: 'sine', ms: 0 }];
  const dur = Math.round((band === 0 ? 30000 : band === 1 ? 24000 : band === 2 ? 18000 : 14000) * (0.75 + Math.random() * 0.5));
  return { name, tempo, steps, dur };
}
function owFmt(ms) { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
function owSheet() {
  let m = document.getElementById('owSheet'); if (m) return m;
  m = document.createElement('div'); m.id = 'owSheet';
  m.style.cssText = 'position:fixed;inset:0;z-index:9000;background:#07060a;color:#d9cfe0;display:none;flex-direction:column;align-items:center;justify-content:center;padding:24px;text-align:center;font-family:inherit;';
  m.innerHTML = `
    <div class="owState-setup" style="max-width:420px;width:100%;">
      <div style="font-size:40px;">🤫</div><h2 style="margin:6px 0 4px;">Ohne Worte</h2>
      <p class="hint" style="color:#a99bb5;">Handy weglegen, Augen zu. Nur das Gerät - erst gemütlich, dann immer mehr, viel Abwechslung. Zur eingestellten Zeit sollst du kommen.</p>
      <div style="font-size:44px;margin:18px 0 4px;" class="owState-minv">10 min</div>
      <input type="range" class="owState-min" min="1" max="30" step="1" style="width:100%;">
      <div style="display:flex;justify-content:space-between;font-size:12px;color:#8a7d96;"><span>1 min</span><span>30 min</span></div>
      <label style="display:block;text-align:left;margin:16px 0 4px;font-size:13px;">Wie soll es sich anfühlen?</label>
      <select class="owState-art" style="width:100%;">${OW_ARTS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select>
      <div class="owState-more" style="display:none;">
        <select class="owState-src" style="width:100%;margin-top:8px;"></select>
        <label style="display:flex;align-items:center;gap:8px;justify-content:center;margin:12px 0 0;font-weight:normal;"><input type="checkbox" class="owState-fx" style="width:auto;"> Zwischendurch übernatürliche Effekte</label>
        <p class="hint owState-srcinfo" style="color:#a99bb5;margin:6px 0 0;"></p>
      </div>
      <label style="display:flex;align-items:center;gap:8px;justify-content:center;margin:16px 0 4px;font-weight:normal;"><input type="checkbox" class="owState-mic" style="width:auto;"> Körpergeräusche auswerten (Mikrofon)</label>
      <p class="hint owState-state" style="color:#a99bb5;"></p>
      <button type="button" class="btn-primary owState-start" style="width:100%;margin-top:14px;font-size:18px;padding:14px;">▶ Start</button>
      <button type="button" class="btn-secondary owState-close" style="width:100%;margin-top:8px;">Zurück</button>
    </div>
    <div class="owState-run" style="display:none;max-width:420px;width:100%;">
      <div class="owState-left" style="font-size:64px;font-variant-numeric:tabular-nums;opacity:.55;">10:00</div>
      <div class="owState-phase" style="font-size:15px;opacity:.45;margin-top:4px;"></div>
      <div style="height:6px;background:#1c1622;border-radius:3px;margin:22px 0;overflow:hidden;"><div class="owState-bar" style="height:100%;width:0;background:#7a3b6a;"></div></div>
      <div class="owState-info" style="font-size:12.5px;opacity:.4;min-height:18px;"></div>
      <button type="button" class="owState-came" style="width:100%;margin-top:30px;padding:22px;font-size:20px;border-radius:16px;border:0;background:#3a1f35;color:#e9d9ef;">💦 Gekommen</button>
      <button type="button" class="owState-stop" style="width:100%;margin-top:12px;padding:14px;font-size:16px;border-radius:12px;border:1px solid #3a2f42;background:transparent;color:#a99bb5;">■ Stopp</button>
    </div>`;
  document.body.appendChild(m);
  const minIn = m.querySelector('.owState-min'), minV = m.querySelector('.owState-minv');
  minIn.oninput = () => { minV.textContent = minIn.value + ' min'; safeSet('companion_silentMin', minIn.value); };
  m.querySelector('.owState-mic').onchange = (e) => safeSet('companion_silentMic', e.target.checked ? '1' : '0');
  m.querySelector('.owState-art').onchange = (e) => { safeSet('companion_silentArt', e.target.value); owSources(); };
  m.querySelector('.owState-src').onchange = (e) => { safeSet('companion_silentSrc', e.target.value); owSources(); };
  m.querySelector('.owState-fx').onchange = (e) => safeSet('companion_silentFx', e.target.checked ? '1' : '0');
  m.querySelector('.owState-start').onclick = () => owStart(+minIn.value);
  m.querySelector('.owState-close').onclick = () => { m.style.display = 'none'; };
  m.querySelector('.owState-came').onclick = () => owCame('Knopf');
  m.querySelector('.owState-stop').onclick = () => owStop('Stopp gedrückt');
  return m;
}
function openSilentGame() {
  const m = owSheet();
  const mins = Math.max(1, Math.min(30, +(localStorage.getItem('companion_silentMin') || 10)));
  m.querySelector('.owState-min').value = mins; m.querySelector('.owState-minv').textContent = mins + ' min';
  m.querySelector('.owState-mic').checked = localStorage.getItem('companion_silentMic') !== '0';
  m.querySelector('.owState-fx').checked = localStorage.getItem('companion_silentFx') !== '0';
  m.querySelector('.owState-art').value = OW_ARTS.some(x => x[0] === localStorage.getItem('companion_silentArt')) ? localStorage.getItem('companion_silentArt') : '';
  owSources(); try { flLoad(true).then(owSources).catch(quietErr); } catch (e) { quietErr(e); }
  const parts = [];
  try { parts.push(device1.isConnected() ? '✓ Gerät 1 verbunden' : '⚠ Gerät 1 ist nicht verbunden - erst unter Einstellungen → Gerät verbinden'); } catch (e) { quietErr(e); }
  try { parts.push(hr.connected ? `✓ Pulsgurt (${hr.bpm || '…'} /min)` : 'Pulsgurt nicht verbunden (geht auch ohne)'); } catch (e) { quietErr(e); }
  try { if (edgeConnected()) parts.push('✓ Edge/Welle macht mit'); } catch (e) { quietErr(e); }
  const last = owLogList().slice(-1)[0];
  if (last) parts.push(`Zuletzt: ${last.min} min${last.came ? `, gekommen ${last.diffSec >= 0 ? last.diffSec + ' s nach' : -last.diffSec + ' s vor'} der Zeit` : ''}`);
  m.querySelector('.owState-state').innerHTML = parts.map(esc).join('<br>');
  m.querySelector('.owState-setup').style.display = ''; m.querySelector('.owState-run').style.display = 'none';
  m.style.display = 'flex';
}
async function owStart(min) {
  if (owState.on) return;
  const art = localStorage.getItem('companion_silentArt') || '', orig = art ? owOriginal(art) : null;
  if (orig) min = Math.max(0.5, flPoints(orig).reduce((s, x) => s + x.gap, 0) / 60000);   // Original: so lange, wie der Mitschnitt ist
  const T = orig ? min * 60000 : Math.max(1, Math.min(30, min)) * 60000;
  let F = T * 0.3; try { F = Math.min(T * 0.45, Math.max(T * 0.2, dlFinalMs(T))); } catch (e) { quietErr(e); }
  Object.assign(owState, { on: true, startAt: Date.now(), T, F, nextAt: 0, segL: -1, segName: '', L: 0, level: null, peak: 0, peakAt: 0, cameAt: 0, endAt: 0, lastNames: [], finalAt: 0, edgeAt: 0, hist: [], segAt: 0, art, orig: !!orig });
  const m = owSheet(); m.querySelector('.owState-setup').style.display = 'none'; m.querySelector('.owState-run').style.display = '';
  logEvent('msg', { role: 'system', text: `🤫 Ohne Worte${art ? ' · ' + OW_ARTS.find(x => x[0] === art)[1] + (orig ? ' · Original „' + orig.titel + '"' : ' · ähnlich') : ''}: ${Math.round(min * 10) / 10} min, Finale etwa ${Math.round(F / 1000)} s vor Schluss${hr.connected ? ', mit Puls' : ''}.` });
  // wach bleiben: Bildschirm an (gedimmt) + leiser Hintergrundton, damit das Handy die Steuerung nicht schlafen legt
  try { if (navigator.wakeLock) owState.wake = await navigator.wakeLock.request('screen'); } catch (e) { quietErr(e); }
  try { if (!owState.audio) { owState.audio = new Audio(bgNoiseUrl()); owState.audio.loop = true; } owState.audio.play().catch(() => {}); } catch (e) { quietErr(e); }
  if (localStorage.getItem('companion_silentMic') !== '0') { try { if (!micSense.analyser) { owState.micByUs = true; await startMicSense(); } } catch (e) { quietErr(e); } }
  if (!owState.on) return;   // während des Wartens gestoppt
  clearInterval(owState.timer); owState.timer = setInterval(owTick, 1000); owTick();
  if (art) owsStart(art, orig);
}
// 5.24: geglättet - Median der letzten Sekunden (seit 5.25: 5 s). Im Test am 20.12. sprang der Wert zwischen 0 und 55 hin und her
// (Pulsgurt meldete 63 → 187 → 111 in einer Minute, wohl schlechter Hautkontakt) und die Muster wechselten im Sekundentakt.
function owLevel() {
  let v = null; try { v = dlLevel(); } catch (e) { return null; }
  const now = Date.now(); owState.hist = (owState.hist || []).filter(x => now - x.t < 5000);   // 5.25: 5 s statt 20 (Til: 20 s reagiert zu träge)
  if (v != null) owState.hist.push({ t: now, v });
  if (!owState.hist.length) return null;
  const s = owState.hist.map(x => x.v).sort((a, b) => a - b); return s[Math.floor(s.length / 2)];
}
// Edge/Welle: ab und zu ein eigenes Muster passend zur Stufe
function owEdge(L, now) {
  try {
    if (edgeConnected() && now - owState.edgeAt > 25000 && Math.random() < (owState.art ? 0.05 : 0.5)) {
      const opts = [['welle', 'atem'], ['aufwärts', 'brandung', 'links-rechts'], ['pulskette', 'zickzack', 'brandung stark'], ['anschwellen stark', 'pulskette stark', 'aufwärts stark']][owBand(L)];
      edgeCommand('edge ' + opts[Math.floor(Math.random() * opts.length)] + ' 12s'); owState.edgeAt = now;
    }
  } catch (err) { quietErr(err); }
}
// ---------- 5.39: Ohne Worte nach echten Mitschnitten ----------
// Entweder das Original oder ähnlich neu gemischt: Bausteine aus den Mitschnitten, gewählt nach der gewünschten Intensität.
// Gibt es zu einer Art noch keinen Mitschnitt, erzeugt das Körpermodell die Bewegung.
const ows = { token: 0, timer: null, queue: [], blocks: [], used: [], gens: {}, orig: false, L: 0, p: 0.5, art: '', artAt: 0, fxAt: 0, first: 0, name: '' };
function owsRecs(art) { return (fapLib.recs || []).filter(r => art === 'wechsel' ? true : r.art === art); }
function owOriginal(art) { const id = localStorage.getItem('companion_silentSrc') || ''; return id ? owsRecs(art).find(r => r.id === id) || null : null; }
function owSources() {
  const m = document.getElementById('owSheet'); if (!m) return;
  const art = m.querySelector('.owState-art').value, more = m.querySelector('.owState-more'); more.style.display = art ? '' : 'none';
  const recs = art ? owsRecs(art) : [], src = m.querySelector('.owState-src'), cur = localStorage.getItem('companion_silentSrc') || '';
  src.innerHTML = '<option value="">✨ Ähnlich, immer neu gemischt</option>' + recs.map(r => { const s = Math.round(flPoints(r).reduce((a, x) => a + x.gap, 0) / 1000); return `<option value="${esc(r.id)}">🎞 Original: ${esc(r.titel)} (${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')})${r.good ? ' ⭐' : ''}</option>`; }).join('');
  src.value = recs.some(r => r.id === cur) ? cur : '';
  const orig = !!src.value; m.querySelector('.owState-fx').parentElement.style.display = orig ? 'none' : 'flex';
  m.querySelector('.owState-min').disabled = !!(art && orig);
  m.querySelector('.owState-srcinfo').textContent = !art ? '' : orig ? 'Läuft einmal so ab wie aufgenommen. Die Zeit oben gilt dann nicht. Vorspul-Pausen sind gekürzt.'
    : art === 'wechsel' ? 'Wechselt etwa jede Minute die Stellung.' : recs.length ? `Aus ${recs.length} Mitschnitt${recs.length === 1 ? '' : 'en'} neu zusammengesetzt.` : 'Dazu gibt es noch keinen Mitschnitt - die Bewegung kommt aus dem Körpermodell (geschätzt).';
}
function owsStart(art, orig) {
  const token = ows.token + 1;
  Object.assign(ows, { token, queue: orig ? flPoints(orig) : [], blocks: flBlocks((fapLib.recs || []).filter(r => r.art)), used: [], gens: {}, orig: !!orig, L: owState.L, p: 0.5, art: art === 'wechsel' ? '' : art, mix: art === 'wechsel', artAt: 0, fxAt: Date.now(), first: Date.now(), name: orig ? orig.titel : '' });
  try { device1.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); }
  clearTimeout(ows.timer); ows.timer = setTimeout(() => owsStep(token), 800);
}
// Weich fahren: lange Fahrten als Sinusbogen in kleinen Schritten, kurze gerade
function owsSoft(pts, from) {
  const out = []; let a = from;
  pts.forEach(x => {
    const n = x.ms >= 380 && x.gap >= x.ms * 0.8 ? Math.min(10, Math.round(x.ms / 120)) : 1;
    if (n < 2) out.push(x);
    else for (let i = 1; i <= n; i++) { const f = 0.5 - 0.5 * Math.cos(Math.PI * i / n), ms = x.ms / n; out.push({ p: a + (x.p - a) * f, ms, gap: i === n ? Math.max(ms, x.gap - x.ms * (n - 1) / n) : ms }); }
    a = x.p;
  });
  return out;
}
function owsFill() {
  const L = ows.L = owState.L, now = Date.now();
  if (ows.mix && (now - ows.artAt > 45000 + Math.random() * 45000 || !ows.art)) {
    const opts = Object.keys(BODY).filter(k => k !== ows.art && k !== 'loeffel' && (L < 0.8 || k !== 'missionar')); ows.art = opts[Math.floor(Math.random() * opts.length)]; ows.artAt = now;
  }
  const mine = ows.blocks.filter(b => b.art === ows.art);
  let pts;
  if (mine.length >= 3) { const b = flPickBlock(mine, L, ows.p, ows.used.slice(-Math.floor(mine.length / 2))); ows.used = ows.used.concat(b).slice(-40); pts = flVary(b); }
  else { const g = ows.gens[ows.art] = ows.gens[ows.art] || bodyGenerator(ows.art); pts = []; let t = 0; while (t < 8000) { const x = g(L); pts.push(x); t += x.gap; } }
  const name = FL_ART[ows.art] || ows.art;
  if (name !== ows.name) { ows.name = name; logEvent('msg', { role: 'system', text: `🤫 ${owFmt(now - owState.startAt)} · ${name} (${mine.length >= 3 ? 'aus Mitschnitten gemischt' : 'Körpermodell'}) · Intensität ${Math.round(L * 100)}` }); }
  owState.segName = name; ows.queue = owsSoft(pts, ows.p);
}
const OWS_FX = ['zitterhub', 'wellenhub', 'huebchen', 'schwebung', 'wellen_hoch', 'wellen_runter', 'zittern_oben'];
function owsStep(token) {
  if (!owState.on || owState.cameAt || token !== ows.token) return;
  const now = Date.now();
  if (!ows.queue.length) {
    ows.orig = false;
    if (localStorage.getItem('companion_silentFx') !== '0' && owState.L > 0.35 && now - ows.fxAt > 50000 && Math.random() < 0.5) {
      ows.fxAt = now; const n = OWS_FX[Math.floor(Math.random() * OWS_FX.length)], dur = 5000 + Math.random() * 4000;
      let s = null; try { s = (expandPattern(n, owState.L > 0.7 ? 'schnell' : 'mittel') || [])[0]; } catch (e) { quietErr(e); }
      if (s) {
        try { if (device1.isConnected()) device1.runSequence([Object.assign({}, s, { ms: 0, fx: undefined })]); } catch (e) { quietErr(e); }
        logEvent('msg', { role: 'system', text: `🤫 ✨ Effekt: ${n}` });
        ows.timer = setTimeout(() => { if (!owState.on || owState.cameAt || token !== ows.token) return; try { device1.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); } ows.p = 0.5; ows.timer = setTimeout(() => owsStep(token), 1300); }, dur);
        return;
      }
    }
    owsFill();
  }
  const x = ows.queue.shift(); let ms = x.ms, wait = x.gap;
  if (now - ows.first < 4000) { ms *= 1.6; wait *= 1.6; }   // sanfter Anfang
  try { if (device1.isConnected()) { const g = device1.limits(), real = device1.passMove(Math.round(g.minPos + x.p * (g.maxPos - g.minPos)), Math.round(ms)) || ms; if (real > ms) wait = Math.max(wait, real); } } catch (e) { quietErr(e); }
  ows.p = x.p;
  ows.timer = setTimeout(() => owsStep(token), Math.max(40, wait));
}
function owTick() {
  if (!owState.on) return;
  const now = Date.now(), e = now - owState.startAt;
  const m = document.getElementById('owSheet');
  // nach dem Kommen: sanft ausklingen, dann aus
  if (owState.cameAt) {
    const k = (now - owState.cameAt) / 40000;
    if (k >= 1) { owStop('ausgeklungen'); return; }
    if (m) { m.querySelector('.owState-phase').textContent = 'ausklingen'; m.querySelector('.owState-bar').style.width = Math.round((1 - k) * 30) + '%'; }
    return;
  }
  owState.level = owLevel();
  if (owState.level != null && owState.level > owState.peak) { owState.peak = owState.level; owState.peakAt = now; }
  // von selbst erkennen: Körper war ganz oben und fällt deutlich ab (nur im Finale / danach)
  if (owState.level != null && e > owState.T - owState.F && owState.peak >= 90 && now - owState.peakAt > 8000 && now - owState.peakAt < 60000 && owState.level < owState.peak - 32) { owCame('Körpersignale'); return; }
  if (e > owState.T + 4 * 60000) { owStop('Zeit weit überschritten'); return; }
  if (!owState.finalAt && e >= owState.T - owState.F) { owState.finalAt = now; logEvent('msg', { role: 'system', text: '🤫 Ohne Worte: Finale beginnt.' }); }
  const L = owIntensity(e, owState.T, owState.F, owState.level); owState.L = L;
  const bandChange = owState.segL >= 0 && owBand(L) !== owBand(owState.segL);
  // 5.24: ein Muster läuft mindestens 10 s (vorher wechselte es bei springenden Werten nach 2 s schon wieder)
  const age = now - (owState.segAt || 0), drop = owState.segL >= 0 && L < owState.segL - 0.2;
  if (owState.art) { if (L < ows.L - 0.2 && !ows.orig) ows.queue = []; owEdge(L, now); }   // Skript-Modus: owsStep fährt selbst
  else if (now >= owState.nextAt || ((bandChange || Math.abs(L - owState.segL) > 0.14) && (age >= 10000 || (drop && age >= 5000)))) {
    owState.segAt = now;
    const p = owPlan(L);
    owState.lastNames = owState.lastNames.concat([p.name]).slice(-3); owState.segL = L; owState.segName = p.name; owState.nextAt = now + p.dur;
    try { if (device1.isConnected()) device1.runSequence(p.steps); } catch (err) { quietErr(err); }
    logEvent('msg', { role: 'system', text: `🤫 ${owFmt(e)} · Stufe ${owBand(L) + 1} · ${p.name} (${p.tempo}) · Intensität ${Math.round(L * 100)}${owState.level != null ? ' · Körper ' + owState.level : ''}` });
    owEdge(L, now);
  }
  if (m) {
    const left = owState.T - e;
    m.querySelector('.owState-left').textContent = left >= 0 ? owFmt(left) : '+' + owFmt(-left);
    m.querySelector('.owState-phase').textContent = left < 0 ? 'Zugabe' : e >= owState.T - owState.F ? 'Finale' : ['gemütlich', 'steigern', 'mehr', 'Finale'][owBand(L)];
    m.querySelector('.owState-bar').style.width = Math.round(L * 100) + '%';
    m.querySelector('.owState-info').textContent = owState.level != null ? `Körper ${owState.level}/100` : '';
  }
}
function owCame(how) {
  if (!owState.on || owState.cameAt) return;
  const now = Date.now(), e = now - owState.startAt;
  owState.cameAt = now;
  const diffSec = Math.round((e - owState.T) / 1000);
  try { device1.runSequence([{ type: 'osc', low: 120, high: 880, bpm: 22, texture: 'sine', ms: 12000 }, { type: 'osc', low: 250, high: 700, bpm: 12, texture: 'sine', ms: 14000 }, { type: 'osc', low: 350, high: 600, bpm: 8, texture: 'sine', ms: 12000 }, { type: 'stop' }]); } catch (err) { quietErr(err); }
  try { if (edgeConnected()) edgeCommand('edge atem sanft 30s'); } catch (err) { quietErr(err); }
  const entry = { at: now, min: Math.round(owState.T / 60000), came: true, how, diffSec, finalTookMs: owState.finalAt ? now - owState.finalAt : null, peak: owState.peak || null };
  const L = owLogList(); L.push(entry); safeSet(OW_LOG, JSON.stringify(L.slice(-50)));
  // dieselbe Lernkurve wie „Auf die Minute": wie lange das Finale bei mir dauert
  try { if (entry.finalTookMs && !owState.orig) { const D = dlLogList(); D.push({ at: now, silent: true, diffSec, finalTookMs: entry.finalTookMs }); safeSet(DL_LOG, JSON.stringify(D.slice(-50))); } } catch (err) { quietErr(err); }
  logEvent('msg', { role: 'system', text: `🤫 Ohne Worte: gekommen (${how}) ${diffSec >= 0 ? diffSec + ' s nach' : -diffSec + ' s vor'} der Zielzeit - klingt jetzt aus.` });
}
function owStop(why) {
  if (!owState.on) return;
  owState.on = false; clearInterval(owState.timer); owState.timer = null;
  ows.token++; clearTimeout(ows.timer); ows.queue = [];
  try { device1.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); }   // 5.40: auch beim Ausklingen - vorher lief es nach „Stopp" bis zu 38 s weiter
  try { if (edgeConnected()) edgeCommand('edge aus'); } catch (e) { quietErr(e); }
  try { if (owState.wake) owState.wake.release(); } catch (e) { quietErr(e); } owState.wake = null;
  try { if (owState.audio) owState.audio.pause(); } catch (e) { quietErr(e); }
  try { if (owState.micByUs) { stopMicSense(); owState.micByUs = false; } } catch (e) { quietErr(e); }
  if (!owState.cameAt) { const L = owLogList(); L.push({ at: Date.now(), min: Math.round(owState.T / 60000), came: false, why }); safeSet(OW_LOG, JSON.stringify(L.slice(-50))); }
  logEvent('msg', { role: 'system', text: `🤫 Ohne Worte beendet (${why}).` });
  const m = document.getElementById('owSheet'); if (m) m.style.display = 'none';
  try { showToast(owState.cameAt ? '🤫 Schön war\'s.' : '🤫 Beendet'); } catch (e) { quietErr(e); }
}

// ============================================================
// 5.31: 🌀 Wisch-Rausch - endlos nach oben wischen, jede Karte ist ein anderes Bewegungsmuster (aus Mathematik,
// Physik und echten FapTap-Schnipseln) mit Farbpuls. ❤ (oder nach rechts wischen) = davon kommt mehr.
// Jedes Muster ist eine endlose Folge von Punkten { p: Lage 0-1, ms: Fahrzeit, txt?: Anzeige }.
// ============================================================
const WR_PI = '14159265358979323846264338327950288419716939937510582097494459230781640628620899862803482534211706798214808651328230664709384460955058223172535940812848111745028410270193852110555964462294895493038196';
const WR_PHI = 1.618033988749895;
const WR_MORSE = { A: '.-', E: '.', H: '....', I: '..', J: '.---', M: '--', N: '-.', O: '---', R: '.-.', T: '-', U: '..-', C: '-.-.', K: '-.-', L: '.-..', S: '...', W: '.--', Z: '--..', B: '-...', G: '--.', D: '-..', F: '..-.' };
const WR_WORDS = ['MEHR', 'NOCH', 'JA', 'WEITER', 'TIEF', 'LANGSAM', 'JETZT'];
const wrClamp = v => Math.max(0, Math.min(1, v));

const WR_PATTERNS = {
  chaos: { titles: ['Schmetterlings-Chaos', 'Wetterleuchten', 'Unberechenbar'], info: 'Lorenz-Attraktor - läuft nie zweimal gleich', hue: 280,
    make() { let x = Math.random() * 4 + 1, y = 1, z = 20; return () => {
      for (let i = 0; i < 9; i++) { const dx = 10 * (y - x), dy = x * (28 - z) - y, dz = x * y - (8 / 3) * z; x += dx * 0.004; y += dy * 0.004; z += dz * 0.004; }
      return { p: wrClamp(0.5 + x / 36), ms: 150 + Math.abs(z - 25) * 9 }; }; } },
  doppelpendel: { titles: ['Doppelpendel', 'Wilder Schwung', 'Schleuder'], info: 'echtes Doppelpendel - physikalisch chaotisch', hue: 200,
    make() { let a = 2.2 + Math.random() * 0.8, b = 2.6 + Math.random(), va = 0, vb = 0; return () => {
      for (let i = 0; i < 16; i++) {
        const d = a - b, den = 2 * (2 - Math.cos(d) * Math.cos(d));
        const aa = (-19.62 * Math.sin(a) - 9.81 * (Math.sin(a - 2 * b)) - 2 * Math.sin(d) * (vb * vb + va * va * Math.cos(d))) / den;
        const ab = (4 * Math.sin(d) * (va * va + 9.81 * Math.cos(a) + vb * vb * Math.cos(d) / 2)) / den;
        va = Math.max(-14, Math.min(14, va + aa * 0.01)); vb = Math.max(-14, Math.min(14, vb + ab * 0.01)); a += va * 0.01; b += vb * 0.01;   // 5.40: Tempo begrenzt - die Rechnung lief sonst nach einigen Minuten ins Unendliche
      }
      return { p: wrClamp(0.5 + (Math.sin(a) + Math.sin(b)) / 4), ms: 160 }; }; } },
  pendelwelle: { titles: ['Pendelwelle', 'Drei Schaukeln', 'Zusammen und auseinander'], info: 'drei Pendel, die sich treffen und wieder trennen', hue: 170,
    make() { let t = 0; return () => { t += 0.17; const v = (Math.sin(t * 5.0) + Math.sin(t * 5.6) + Math.sin(t * 6.3)) / 3; return { p: wrClamp(0.5 + v * 0.55), ms: 170 }; }; } },
  polyrhythmus: { titles: ['Drei gegen vier', 'Zwei Takte', 'Verzahnt'], info: 'zwei Takte übereinander, die sich nur selten treffen', hue: 30,
    make() { const [a, b] = [[3, 4], [5, 7], [4, 5]][Math.floor(Math.random() * 3)]; let t = 0; return () => { t += 0.13;
      const v = 0.6 * Math.sin(t * a * 1.6) + 0.4 * Math.sin(t * b * 1.6); return { p: wrClamp(0.5 + v * 0.5), ms: 140, txt: a + ' : ' + b }; }; } },
  pi: { titles: ['π - endlos', 'Kreiszahl', '3,14159…'], info: 'jede Ziffer von π ist ein Hub: groß = tief und schnell, 9 = Akzent', hue: 320,
    make() { let i = 0, up = false, acc = 0; return () => { const d = +WR_PI[i % WR_PI.length]; const txt = '3,' + WR_PI.slice(Math.max(0, i - 11), i + 1);
      if (acc > 0) { acc--; return { p: acc % 2 ? 0.75 : 0.98, ms: 130, txt }; }
      up = !up; const p = up ? 0.55 + d * 0.05 : 0.45 - d * 0.05; if (!up) i++; if (d === 9 && !up) acc = 4;
      return { p: wrClamp(p), ms: 190 + (9 - d) * 55, txt }; }; } },
  schnecke: { titles: ['Schneckenhaus', 'Goldene Spirale', 'Strudel'], info: 'logarithmische Spirale: dreht sich auf (weiter, langsamer) und wieder zu (eng, schnell)', hue: 45,
    make() { let th = 0, dir = 1; return () => { th += dir * 0.55; if (th > 13) dir = -1; if (th < 0.5) dir = 1;
      const r = Math.pow(WR_PHI, th / (Math.PI / 2)) / Math.pow(WR_PHI, 13 / (Math.PI / 2)); const rr = Math.pow(r, 0.45);
      return { p: wrClamp(0.5 + 0.5 * rr * Math.sin(th * 2.4)), ms: 130 + rr * 120, spiral: th }; }; } },
  fraktal: { titles: ['Mandelbrot-Zoom', 'Fraktal', 'Ins Unendliche'], info: 'Zoom in die Mandelbrot-Menge - immer neue Muster aus sich selbst', hue: 250,
    make() { let k = 0, scale = 0.02; return () => { const cr = -0.743643 + (k % 40 - 20) / 20 * scale, ci = 0.131825;
      let x = 0, y = 0, n = 0; while (n < 300 && x * x + y * y < 4) { const t = x * x - y * y + cr; y = 2 * x * y + ci; x = t; n++; }
      k++; if (k % 40 === 0) scale = scale < 0.0002 ? 0.02 : scale * 0.6;
      return { p: wrClamp((n % 60) / 59), ms: 190 }; }; } },
  morse: { titles: ['Morsen', 'Geheime Nachricht', 'Funkspruch'], info: 'ein Wort im Morsecode: Punkt = kurzer Stoß, Strich = langer Zug', hue: 130,
    make() { const q = []; return () => { if (!q.length) { const w = WR_WORDS[Math.floor(Math.random() * WR_WORDS.length)];
      [...w].forEach((ch, i) => { const shown = w.slice(0, i + 1); [...WR_MORSE[ch]].forEach(s => {
        if (s === '.') q.push({ p: 0.95, ms: 140, txt: shown + ' ·' }, { p: 0.55, ms: 160, txt: shown + ' ·' });
        else q.push({ p: 1, ms: 420, txt: shown + ' —' }, { p: 0.1, ms: 520, txt: shown + ' —' }); });
        q.push({ p: 0.4, ms: 450, txt: shown }); }); q.push({ p: 0.1, ms: 1100, txt: w + ' !' }); }
      return q.shift(); }; } },
  glitch: { titles: ['Glitch', 'Kurzschluss', 'Ruckler'], info: 'friert ein, stottert, springt woanders hin', hue: 350,
    make() { let up = false, mode = 0, left = 0, at = 0.5; return () => {
      if (left <= 0) { mode = Math.floor(Math.random() * 4); left = 4 + Math.floor(Math.random() * 9); at = 0.15 + Math.random() * 0.7; }
      left--; up = !up;
      if (mode === 0) return { p: up ? 0.95 : 0.05, ms: 330 };
      if (mode === 1) return { p: at + (up ? 0.09 : -0.09), ms: 130, txt: 'stottert' };
      if (mode === 2) { left = 0; return { p: at, ms: 500 + Math.random() * 700, txt: '⏸' }; }
      return { p: Math.random(), ms: 150 + Math.random() * 200, txt: 'springt' }; }; } },
  drop: { titles: ['Der Drop', 'Aufbau', 'Festival'], info: 'lange Steigerung, Stille, dann voll', hue: 15,
    make() { let t = 0, up = false; return () => { const c = t % 34000; up = !up; let r;
      if (c < 18000) { const k = c / 18000; r = { p: up ? 0.55 + 0.45 * k : 0.45 - 0.3 * k, ms: 700 - 520 * k, txt: 'Aufbau…' }; }
      else if (c < 20500) r = { p: 0.05, ms: 2400, txt: '…' };
      else r = { p: up ? 1 : 0, ms: c < 29000 ? 260 : 520, txt: 'DROP' };
      t += r.ms; return r; }; } },
  geister: { titles: ['Geisterzittern', 'Unter Strom', 'Schwirren'], info: 'lange Züge mit feinem Zittern obendrauf - fast unmenschlich', hue: 190,
    make() { let t = 0, s = 1; return () => { t += 0.135; s = -s; return { p: wrClamp(0.5 - 0.4 * Math.cos(t * 1.5) + s * 0.08), ms: 135 }; }; } },
  herz: { titles: ['Herzschlag', 'Dein Puls', 'Poch poch'], info: 'im Takt deines Herzens (mit Pulsgurt), sonst 70 pro Minute', hue: 355,
    make() { let i = 0; return () => { const bpm = (typeof hr !== 'undefined' && hr.connected && hr.bpm >= 40 && hr.bpm <= 190) ? hr.bpm : 70; const beat = 60000 / bpm;
      const q = [[0.95, 0.14], [0.45, 0.16], [0.75, 0.14], [0.15, 0.56]][i++ % 4]; return { p: q[0], ms: Math.max(130, beat * q[1]), txt: '♥ ' + Math.round(bpm) }; }; } },
  echt: { titles: ['Echter Moment', 'Aus FapTap', 'Wie von Hand'], info: 'ein Schnipsel aus deinen markierten FapTap-Stellen', hue: 100, need: () => lmLoad().length > 0,
    make() { const L = lmLoad(); const item = L[Math.floor(Math.random() * L.length)]; let i = 0; return () => { const [p, ms] = item.strokes[i++ % item.strokes.length]; return { p: wrClamp(p / 999), ms }; }; } },
};

// 5.32: 🌍 Live-Daten - echte, öffentliche Messwerte steuern das Gerät. Ohne Netz läuft ein Ersatz (in der Anzeige vermerkt).
// Es wird nichts über dich mitgeschickt: feste Messpunkte (Zugspitze, Nordsee), kein Standort, kein Schlüssel.
function wrLive(url, pick, play) {
  let data = null, fail = false;
  const load = () => fetch(url, { cache: 'no-store' }).then(r => r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status))).then(j => { const d = pick(j); if (d == null) throw new Error('leer'); data = d; fail = false; }).catch(() => { fail = true; });   // kein Netz ist kein Programmfehler
  load();
  const gen = play(); let n = 0, up = false;
  return () => {
    if (++n % 400 === 0) load();
    if (data != null) return gen(data);
    up = !up; return { p: up ? 0.7 : 0.3, ms: 700, txt: fail ? 'keine Daten - Ersatzmuster' : 'lade Daten…' };
  };
}
Object.assign(WR_PATTERNS, {
  beben: { titles: ['Erdbeben weltweit', 'Die Erde bebt', 'Seismograph'], info: 'die echten Beben der letzten 24 Stunden - je stärker, desto wuchtiger', hue: 20, live: true,
    make: () => wrLive('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson',
      j => { const L = (j.features || []).map(f => ({ mag: +f.properties.mag, ort: String(f.properties.place || '') })).filter(q => q.mag > 0).reverse(); return L.length ? L : null; },
      () => { let i = 0, k = 0, up = false; return L => { const q = L[i % L.length], s = wrClamp((q.mag - 2.5) / 4.5); up = !up;
        const shakes = 6 + Math.round(s * 14); if (++k >= shakes) { k = 0; i++; return { p: 0.1, ms: 900, txt: `M ${q.mag.toFixed(1)} · ${q.ort}` }; }
        const amp = (0.15 + 0.35 * s) * (1 - 0.6 * k / shakes); return { p: wrClamp(0.5 + (up ? amp : -amp)), ms: 140 + (1 - s) * 160, txt: `M ${q.mag.toFixed(1)} · ${q.ort}` }; }; }) },
  wind: { titles: ['Sturm auf der Zugspitze', 'Gipfelwind', 'Böen'], info: 'echter Wind auf dem höchsten Berg Deutschlands', hue: 205, live: true,
    make: () => wrLive('https://api.open-meteo.com/v1/forecast?latitude=47.421&longitude=10.985&current=wind_speed_10m,wind_gusts_10m',
      j => j.current && j.current.wind_speed_10m != null ? { w: +j.current.wind_speed_10m, g: +j.current.wind_gusts_10m || +j.current.wind_speed_10m } : null,
      () => { let t = 0, up = false; return d => { t += 0.21; up = !up; const gust = Math.max(0, Math.sin(t) * Math.sin(t * 0.37)); const v = d.w + (d.g - d.w) * gust; const s = wrClamp(v / 70);
        return { p: up ? 0.55 + 0.45 * Math.max(0.15, s) : 0.45 - 0.45 * Math.max(0.15, s), ms: 620 - 470 * s, txt: Math.round(v) + ' km/h' }; }; }) },
  wellen: { titles: ['Nordsee', 'Seegang', 'Brandung live'], info: 'echte Wellen auf der Nordsee: Höhe = Hub, Abstand = Tempo', hue: 185, live: true,
    make: () => wrLive('https://marine-api.open-meteo.com/v1/marine?latitude=54.5&longitude=6.5&current=wave_height,wave_period',
      j => j.current && j.current.wave_height != null ? { h: +j.current.wave_height, t: +j.current.wave_period || 6 } : null,
      () => { let t = 0; return d => { const dt = 0.17; t += dt; const big = 0.75 + 0.25 * Math.sin(t / 3.3); const a = (0.2 + 0.3 * wrClamp(d.h / 3)) * big;
        return { p: wrClamp(0.5 - a * Math.cos(2 * Math.PI * t / Math.max(2, d.t * 0.5))), ms: dt * 1000, txt: `${d.h.toFixed(1)} m · alle ${Math.round(d.t)} s` }; }; }) },
  sonne: { titles: ['Sonnensturm', 'Polarlicht', 'Weltraumwetter'], info: 'die Unruhe im Erdmagnetfeld (Kp-Index) der letzten Tage', hue: 140, live: true,
    make: () => wrLive('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json',
      j => { const L = (Array.isArray(j) ? j : []).map(r => +(Array.isArray(r) ? r[1] : r.Kp != null ? r.Kp : r.kp)).filter(v => v >= 0 && v <= 9); return L.length ? L : null; },
      () => { let n = 0; return L => { const i = Math.floor(n / 14) % L.length, k = L[i], s = wrClamp(k / 7), phase = (n++ % 14) / 14;
        return { p: wrClamp(0.5 - (0.2 + 0.3 * s) * Math.cos(phase * Math.PI * 2 * (1 + Math.round(s * 2)))), ms: 260 - 110 * s, txt: 'Kp ' + k.toFixed(1) }; }; }) },
  wiki: { titles: ['Wikipedia live', 'Die Welt tippt', 'Geprassel'], info: 'jede Änderung an Wikipedia weltweit ist ein Stoß - große Änderungen gehen tiefer', hue: 265, live: true,
    make() { const q = []; let es = null, last = Date.now(), up = false;
      return () => {
        if (!es && typeof EventSource !== 'undefined') {
          try { es = new EventSource('https://stream.wikimedia.org/v2/stream/recentchange');
            es.onmessage = e => { if (!wr.on || !wr.cards[wr.at] || wr.cards[wr.at].key !== 'wiki' || Date.now() - last > 5000) { es.close(); es = null; return; }
              try { const d = JSON.parse(e.data); if (d.length && q.length < 6) q.push({ n: Math.abs((d.length.new || 0) - (d.length.old || 0)), w: String(d.wiki || '') }); } catch (x) {} };
          } catch (x) { quietErr(x); }
        }
        last = Date.now(); up = !up;
        const c = q.shift(); if (!c) return { p: up ? 0.55 : 0.45, ms: 300, txt: '…' };
        const s = wrClamp(Math.log10(c.n + 1) / 4);
        return { p: up ? 0.5 + 0.5 * s : 0.5 - 0.5 * s, ms: 150 + 250 * s, txt: `${c.w} · ${c.n} Zeichen` };
      }; } },
});
// 5.32: 🧬 Zucht-Muster - jedes Muster hat „Gene" (Folge aus Ziel und Zeit). ❤ macht es zum Elternteil, neue Karten sind
// gekreuzte und leicht veränderte Kinder der gelikten. So entstehen Bewegungen, die niemand programmiert hat.
const WR_GENE_KEY = 'companion_wrGenes';
function wrPool() { try { const L = JSON.parse(localStorage.getItem(WR_GENE_KEY) || '[]'); return Array.isArray(L) ? L.filter(x => x && Array.isArray(x.g) && x.g.length >= 4) : []; } catch (e) { return []; } }
function wrGene(r) { return [Math.round(r() * 100) / 100, 130 + Math.round(Math.pow(r(), 2) * 700)]; }
function wrBreed(pool, rnd) {
  const r = rnd || Math.random;
  if (!pool.length) return { gen: 1, g: Array.from({ length: 6 + Math.floor(r() * 6) }, () => wrGene(r)) };
  const a = pool[Math.floor(r() * pool.length)], b = pool[Math.floor(r() * pool.length)];
  const g = a.g.slice(0, 1 + Math.floor(r() * (a.g.length - 1))).concat(b.g.slice(Math.floor(r() * (b.g.length - 1))));
  for (let i = 0; i < g.length; i++) if (r() < 0.18) g[i] = wrGene(r);                 // Mutation
  if (r() < 0.25 && g.length < 16) g.splice(Math.floor(r() * g.length), 0, wrGene(r));
  return { gen: Math.max(a.gen || 1, b.gen || 1) + 1, g: g.slice(0, 16) };
}
WR_PATTERNS.zucht = { titles: ['Neuzüchtung', 'Mutant', 'Nachwuchs'], info: 'gezüchtet: ❤ = darf sich fortpflanzen', hue: 80, zucht: true,
  make() { const kid = wrBreed(wrPool()); let i = 0; const next = () => { const [p, ms] = kid.g[i++ % kid.g.length]; return { p, ms, txt: 'Generation ' + kid.gen }; }; next.genome = kid; return next; } };

const wr = { on: false, cards: [], at: -1, timer: null, token: 0, wake: null, p: 0.3, from: 0.3, t0: 0, ms: 500, pt: null, startAt: 0, cardAt: 0, raf: 0 };
function wrLikes() { try { return JSON.parse(localStorage.getItem('companion_wrLikes') || '{}') || {}; } catch (e) { return {}; } }
function wrWild() { const v = parseInt(localStorage.getItem('companion_wrWild'), 10); return (v >= 0 && v <= 100 ? v : 40) / 100; }
// nächstes Muster: Gelikte kommen öfter, nie zweimal hintereinander dasselbe
function wrMode() { const v = localStorage.getItem('companion_wrMode'); return v === 'live' || v === 'zucht' ? v : 'alle'; }
function wrPick(prev, rnd) {
  const likes = wrLikes(), bag = [], mode = wrMode();
  if (mode === 'zucht') return 'zucht';
  Object.keys(WR_PATTERNS).forEach(k => { if (mode === 'live' && !WR_PATTERNS[k].live) return; if (k === prev || (WR_PATTERNS[k].need && !WR_PATTERNS[k].need())) return; for (let i = 0; i <= Math.min(4, likes[k] || 0); i++) bag.push(k); });
  return bag[Math.floor((rnd || Math.random)() * bag.length)];
}
function wrCard(key) { const P = WR_PATTERNS[key]; return { key, title: P.titles[Math.floor(Math.random() * P.titles.length)], next: P.make() }; }
// Punkt nach Wildheit umrechnen: wenig = kleiner Ausschlag und langsamer, viel = voller Bereich und schneller
function wrShape(pt, wild, sinceMs) {
  const soft = Math.min(1, 0.4 + (sinceMs || 0) / 5000 * 0.6);   // weich anfangen
  const range = (0.55 + 0.45 * wild) * soft;
  const p = wrClamp(0.5 + (wrClamp(pt.p) - 0.5) * range);
  return { p, ms: Math.max(130, Math.round(pt.ms * (1.55 - wild))), txt: pt.txt || '', spiral: pt.spiral };
}
function wrSheet() {
  let m = document.getElementById('wrSheet'); if (m) return m;
  m = document.createElement('div'); m.id = 'wrSheet';
  m.style.cssText = 'position:fixed;inset:0;z-index:9000;background:#07060a;color:#fff;display:none;touch-action:none;user-select:none;';
  m.innerHTML = `<canvas style="position:absolute;inset:0;width:100%;height:100%;"></canvas>
    <div style="position:absolute;top:16px;left:0;right:0;text-align:center;pointer-events:none;text-shadow:0 1px 8px #000;">
      <div class="wr-title" style="font-size:24px;font-weight:700;"></div>
      <div class="wr-info" style="font-size:13px;opacity:.7;margin:4px 30px 0;"></div>
      <div class="wr-txt" style="font-size:26px;margin-top:14px;font-variant-numeric:tabular-nums;min-height:32px;"></div>
      <div class="wr-state" style="font-size:12.5px;opacity:.75;margin-top:6px;"></div>
    </div>
    <button type="button" class="wr-like" style="position:absolute;right:14px;bottom:150px;width:60px;height:60px;border-radius:50%;border:0;background:#0007;color:#fff;font-size:28px;">🤍</button>
    <button type="button" class="wr-next" style="position:absolute;right:14px;bottom:220px;width:60px;height:60px;border-radius:50%;border:0;background:#0007;color:#fff;font-size:26px;">⬆</button>
    <div style="position:absolute;left:16px;right:16px;bottom:18px;">
      <div class="wr-modes" style="display:flex;gap:6px;justify-content:center;margin-bottom:8px;">${[['alle', '🌀 Alle'], ['live', '🌍 Live-Daten'], ['zucht', '🧬 Zucht']].map(([k, l]) => `<button type="button" data-mode="${k}" style="padding:7px 12px;border-radius:20px;border:1px solid #fff6;background:#0006;color:#fff;font-size:13px;">${l}</button>`).join('')}</div>
      <div style="display:flex;justify-content:space-between;font-size:12px;opacity:.75;"><span>zahm</span><span>Wildheit</span><span>wild</span></div>
      <input type="range" class="wr-wild" min="0" max="100" step="5" style="width:100%;">
      <p style="text-align:center;font-size:12px;opacity:.6;margin:2px 0 8px;">nach oben wischen: nächstes · nach unten: zurück · nach rechts: ❤</p>
      <button type="button" class="wr-stop" style="width:100%;padding:16px;font-size:18px;border-radius:14px;border:0;background:#c0334d;color:#fff;">■ Stopp</button>
    </div>`;
  document.body.appendChild(m);
  m.querySelector('.wr-wild').oninput = e => safeSet('companion_wrWild', e.target.value);
  m.querySelector('.wr-stop').onclick = () => wrStop();
  m.querySelectorAll('[data-mode]').forEach(b => { b.onclick = () => { safeSet('companion_wrMode', b.dataset.mode); wrModeUI(); wr.cards = wr.cards.slice(0, wr.at + 1); wrGo(1); }; });
  m.querySelector('.wr-like').onclick = () => wrLike();
  m.querySelector('.wr-next').onclick = () => wrGo(1);
  let down = null;
  const c = m.querySelector('canvas');
  c.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; try { c.setPointerCapture(e.pointerId); } catch (x) {} });
  c.addEventListener('pointerup', e => { if (!down) return; const dx = e.clientX - down[0], dy = e.clientY - down[1]; down = null;
    if (dy < -50 && Math.abs(dy) > Math.abs(dx)) wrGo(1); else if (dy > 50 && Math.abs(dy) > Math.abs(dx)) wrGo(-1); else if (dx > 60) wrLike(); });
  return m;
}
function wrModeUI() { wrSheet().querySelectorAll('[data-mode]').forEach(b => { b.style.background = b.dataset.mode === wrMode() ? '#c0334d' : '#0006'; }); }
function openScrollGame() {
  const m = wrSheet(); m.style.display = 'block'; wrModeUI();
  m.querySelector('.wr-wild').value = Math.round(wrWild() * 100);
  Object.assign(wr, { on: true, cards: [], at: -1, p: 0.3, from: 0.3, startAt: Date.now() });
  try { device1.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); }
  try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(w => { if (wr.on) wr.wake = w; else w.release(); }).catch(() => {}); } catch (e) { quietErr(e); }
  logEvent('msg', { role: 'system', text: '🌀 Wisch-Rausch gestartet.' });
  wrGo(1);
  cancelAnimationFrame(wr.raf); wrDraw();
}
function wrGo(dir) {
  if (!wr.on) return;
  if (dir < 0) { if (wr.at <= 0) return; wr.at--; }
  else { wr.at++; if (wr.at >= wr.cards.length) wr.cards.push(wrCard(wrPick(wr.cards.length ? wr.cards[wr.cards.length - 1].key : null))); }
  const card = wr.cards[wr.at], P = WR_PATTERNS[card.key], m = wrSheet();
  wr.cardAt = Date.now();
  m.querySelector('.wr-title').textContent = card.title;
  m.querySelector('.wr-info').textContent = P.info;
  m.querySelector('.wr-like').textContent = card.liked ? '❤️' : '🤍';
  let conn = false; try { conn = device1.isConnected(); } catch (e) { quietErr(e); }
  m.querySelector('.wr-state').textContent = conn ? '' : 'Gerät nicht verbunden - nur Anzeige';
  logEvent('msg', { role: 'system', text: `🌀 Wisch-Rausch: ${card.title} (${card.key})` });
  try { if (edgeConnected()) edgeCommand('edge ' + ['welle', 'brandung', 'pulskette', 'zickzack', 'links-rechts'][Math.floor(Math.random() * 5)] + (wrWild() > 0.7 ? ' stark' : '') + ' 30s'); } catch (e) { quietErr(e); }
  clearTimeout(wr.timer); const token = ++wr.token; wr.timer = setTimeout(() => wrStep(token), 150);
}
function wrStep(token) {
  if (!wr.on || token !== wr.token) return;
  if (Date.now() - wr.startAt > 30 * 60000) { wrStop(); return; }
  const card = wr.cards[wr.at];
  const s = wrShape(card.next(), wrWild(), Date.now() - wr.cardAt);
  let ms = s.ms;
  try { if (device1.isConnected()) { const g = device1.limits(); ms = device1.passMove(g.minPos + s.p * (g.maxPos - g.minPos), s.ms) || s.ms; } } catch (e) { quietErr(e); }
  wr.from = wr.p; wr.p = s.p; wr.t0 = performance.now(); wr.ms = ms; wr.pt = s;
  wr.timer = setTimeout(() => wrStep(token), ms);
}
// Farbpuls: Farbe je Muster, Helligkeit und Größe folgen der Bewegung; mit Pulsgurt wird es bei hohem Puls röter
function wrDraw() {
  if (!wr.on) return;
  const m = wrSheet(), c = m.querySelector('canvas'), x = c.getContext('2d');
  const W = c.clientWidth, H = c.clientHeight; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const card = wr.cards[wr.at];
  if (card) {
    const k = Math.min(1, (performance.now() - wr.t0) / Math.max(1, wr.ms)), v = wr.from + (wr.p - wr.from) * k;
    let hue = WR_PATTERNS[card.key].hue;
    try { if (hr.connected && hr.bpm > 90) { const f = Math.min(1, (hr.bpm - 90) / 60); hue = hue > 180 ? hue + (360 - hue) * f : hue * (1 - f); } } catch (e) {}
    x.fillStyle = `hsl(${hue} 70% ${4 + v * 22}%)`; x.fillRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2, R = Math.min(W, H) * (0.1 + v * 0.32);
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, R * 1.6); g.addColorStop(0, `hsla(${hue} 95% 70% / .95)`); g.addColorStop(1, `hsla(${hue + 40} 95% 50% / 0)`);
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, R * 1.6, 0, 7); x.fill();
    if (wr.pt && wr.pt.spiral != null) {
      x.strokeStyle = `hsla(${hue} 100% 85% / .8)`; x.lineWidth = 3; x.beginPath();
      for (let th = 0; th <= wr.pt.spiral; th += 0.12) { const r = Math.min(W, H) * 0.42 * Math.pow(WR_PHI, (th - 13) / (Math.PI / 2) * 0.45); const a = th + performance.now() / 900; x[th ? 'lineTo' : 'moveTo'](cx + r * Math.cos(a), cy + r * Math.sin(a)); }
      x.stroke();
    }
    m.querySelector('.wr-txt').textContent = wr.pt ? wr.pt.txt : '';
  }
  wr.raf = requestAnimationFrame(wrDraw);
}
function wrLike() {
  const card = wr.cards[wr.at]; if (!card || card.liked) return;
  card.liked = true; const L = wrLikes(); L[card.key] = (L[card.key] || 0) + 1; safeSet('companion_wrLikes', JSON.stringify(L));
  wrSheet().querySelector('.wr-like').textContent = '❤️';
  if (card.next.genome) safeSet(WR_GENE_KEY, JSON.stringify(wrPool().concat(card.next.genome).slice(-12)));
  logEvent('msg', { role: 'system', text: `🌀 ❤ ${card.title} (${card.key}) - davon kommt öfter etwas.` });
}
function wrStop() {
  const was = wr.on; wr.on = false; wr.token++; clearTimeout(wr.timer); cancelAnimationFrame(wr.raf);
  const m = document.getElementById('wrSheet'); if (m) m.style.display = 'none';
  if (!was) return;
  try { device1.setMotion({ texture: 'stop' }); } catch (e) { quietErr(e); }
  try { if (edgeConnected()) edgeCommand('edge aus'); } catch (e) { quietErr(e); }
  try { if (wr.wake) wr.wake.release(); } catch (e) { quietErr(e); } wr.wake = null;
  logEvent('msg', { role: 'system', text: `🌀 Wisch-Rausch beendet (${wr.cards.length} Muster).` });
}
document.addEventListener('visibilitychange', () => { if (document.hidden) wrStop(); });
OV_DEFS.push(['wrSheet', () => { const v = document.getElementById('wrSheet'); return !!v && v.style.display !== 'none'; }, () => wrStop()]);

// ============================================================
// 5.34: 📈 Puls-Momente - wenn der Puls deutlich steigt oder fällt, wird die ganze Lage festgehalten (Spiel, Bewegung,
// letzte Worte), nicht nur die Bewegung. Die App ändert dadurch noch nichts - es wird erst gesammelt und ausgewertet.
// Nie bei „Zu zweit", „Wünsche ansprechen" oder Testgesprächen.
// ============================================================
const PM_KEY = 'companion_pulsMomente';
const pm = { lastAt: 0 };
function pmList() { try { const L = JSON.parse(localStorage.getItem(PM_KEY) || '[]'); return Array.isArray(L) ? L : []; } catch (e) { return []; } }
function pmContext() {
  let spiel = 'keins', bewegung = '';
  if (wr.on && wr.cards[wr.at]) { spiel = 'Wisch-Rausch'; bewegung = wr.cards[wr.at].key; }
  else if (owState.on) { spiel = 'Ohne Worte'; bewegung = owState.segName || ''; }
  else {
    try { if (game.running) spiel = 'Spiel ' + (game.type || ''); else if (inSession()) spiel = currentMode === 'live' ? 'Gespräch' : currentMode; } catch (e) { quietErr(e); }
    try { const s = device1.getState(); if (s && s.texture && s.texture !== 'stop') bewegung = `${s.texture} ${Math.round(s.bpm || 0)}/min ${Math.round(s.low)}-${Math.round(s.high)}`; } catch (e) { quietErr(e); }
  }
  let worte = '';
  try { if (!wr.on && !owState.on) worte = history.slice(-2).map(x => String(x.content || '').replace(/<<[^>]*>>/g, '').replace(/\s+/g, ' ').trim().slice(-160)).join(' / '); } catch (e) { quietErr(e); }
  return { spiel, bewegung, worte };
}
function pmCheck() {
  try {
    if (typeof cpPrivate === 'function' && cpPrivate()) return null;
    if (testConvOn()) return null;
    const now = Date.now(); if (now - pm.lastAt < 60000) return null;
    const d = lmHrRise(); if (d == null || Math.abs(d) < 8) return null;
    const c = pmContext(); if (c.spiel === 'keins' && !c.bewegung) return null;
    pm.lastAt = now;
    const e = Object.assign({ t: now, puls: hr.bpm, delta: d }, c);
    safeSet(PM_KEY, JSON.stringify(pmList().concat(e).slice(-200)));
    logEvent('msg', { role: 'system', text: `📈 Puls ${d > 0 ? '+' : ''}${d} (${hr.bpm}) · ${c.spiel}${c.bewegung ? ' · ' + c.bewegung : ''}${c.worte ? ' · „' + c.worte + '"' : ''}` });
    return e;
  } catch (err) { quietErr(err); return null; }
}
setInterval(pmCheck, 5000);

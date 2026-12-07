// =====================================================================
// ======================= 🧍 3D-BAUKASTEN: KÖRPER AUS DEN FIGUREN =======================
// =====================================================================
// Jede (weibliche, erwachsene) Figur bekommt automatisch einen 3D-Körper aus
// dem Baukasten (koerper.bin, CC0-Daten von MakeHuman): Die Regler kommen aus
// ihrem Phantombild (Figur, Brust, Po, Hüfte, Haut, Haare, Augen …), dein
// Penis aus deinem Profil. Brust- und Haarphysik, Blick, Blinzeln, Mund.
// Eine eigene VRM-Datei pro Figur hat weiterhin Vorrang.
const MH = (() => {
// Körper-Baukasten: baut aus kit.bin + Reglern einen gerigten, nackten
// Frauenkörper (three.js SkinnedMesh) mit Augen, Haut-Textur und Brust-Physik.
// Knochen haben weltachsen-ausgerichtete Ruhelagen (Drehungen wie bei
// normalisierten VRM-Knochen).
async function mhLoadKit(url) {
  const buf = await (await fetch(url)).arrayBuffer();
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x314B484D) throw new Error('kein Körper-Baukasten');
  const hl = dv.getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl)));
  const base = 8 + hl;
  const arr = (T, b) => new T(buf.slice(base + b[0], base + b[0] + b[1]));
  const K = { head, N: head.N, base: arr(Float32Array, head.base), rv: arr(Uint16Array, head.rv), ruv: arr(Float32Array, head.ruv), tris: arr(Uint16Array, head.tris), si: arr(Uint8Array, head.si), sw: arr(Uint8Array, head.sw), rig: head.rig, morphs: {} };
  head.morphs.forEach(m => { K.morphs[m.n] = { i: arr(Uint16Array, m.i), d: arr(Int16Array, m.d), s: m.s }; });
  const e = head.eye;
  K.eye = { ref: arr(Uint16Array, e.ref), w: arr(Float32Array, e.w), o: arr(Float32Array, e.o), scales: e.scales, rv: arr(Uint16Array, e.rv), uv: arr(Float32Array, e.uv), tris: arr(Uint16Array, e.tris), side: arr(Uint8Array, e.side), bones: e.bones };
  K.eyeTex = new Blob([arr(Uint8Array, head.eyeTex)], { type: 'image/png' });
  K.masks = new Blob([arr(Uint8Array, head.masks)], { type: 'image/png' });
  if (head.tone) K.tone = new Blob([arr(Uint8Array, head.tone)], { type: 'image/png' });
  if (head.make) K.make = new Blob([arr(Uint8Array, head.make)], { type: 'image/png' });
  K.expr = {}; (head.expr || []).forEach(m => { K.expr[m.n] = { i: arr(Uint16Array, m.i), d: arr(Int16Array, m.d), s: m.s }; });
  K.lash = (head.lash || []).map(b => arr(Uint16Array, b));
  if (head.ao) K.ao = new Blob([arr(Uint8Array, head.ao)], { type: 'image/png' });
  if (head.face) { const f = head.face; K.face = { size: f.size, lm: f.lm, c: f.c, idx: arr(Uint32Array, f.idx), pos: arr(Int16Array, f.pos), w: arr(Uint8Array, f.w) }; }
  return K;
}
// Regler (alle 0..1 bzw. -1..1) -> Gewichte der Formen
function mhWeights(p) {
  const w = {};
  const pm = (k, v) => { if (v > 0) w[k + 'Up'] = v; else if (v < 0) w[k + 'Dn'] = -v; };
  const pm2 = (up, dn, v) => { if (v > 0) w[up] = v; else if (v < 0) w[dn] = -v; };
  if (p.male) {
    // Mann: eigene Grundform, Brust-/Make-up-Formen entfallen
    w.male = 1;
    // die Männer-Formen für Figur/Muskeln sind im Baukasten sehr schwach (max. ~3-5 cm) - verstärkt, sonst sah man die Regler kaum
    const AMP = (typeof window !== 'undefined' && window.__mhAmp) || 2.2, AMPM = (typeof window !== 'undefined' && window.__mhAmpM) || 1.4;
    pm2('mWeightMax', 'mWeightMin', (p.weight || 0) * AMP);
    pm2('mMuscleMax', 'mMuscleMin', (p.muscle || 0) * AMPM);
    // Größe: die Formen sind sehr stark (+68 / -35 cm) - so skaliert, dass ±1 etwa ±20 cm ergibt (Regler zeigt 157-197 cm)
    { const hv = p.height || 0; pm2('mHeightMax', 'mHeightMin', hv > 0 ? hv * 0.29 : hv * 0.57); }
    w.mOlder = Math.max(0.04, Math.min(0.6, p.older || 0.1));
  } else {
  pm2('weightMax', 'weightMin', p.weight || 0);
  pm2('muscleMax', 'muscleMin', p.muscle || 0);
  pm2('heightMax', 'heightMin', p.height || 0);
  pm2('cupMax', 'cupMin', p.cup || 0);
  pm2('firmMax', 'firmMin', p.firm || 0);
  // Alter: nur aufwärts ab Mitte 20 (0 = ca. 25, 0.3 = ca. 45)
  w.older = Math.max(0.04, Math.min(0.45, p.older || 0.08));
  }
  ['caucasian', 'african', 'asian'].forEach(r => { if (p.race && p.race[r] !== undefined) w['race_' + r] = p.race[r] - 1 / 3; });
  w.idealProp = p.ideal === undefined ? 0.6 : p.ideal;
  ['butt', 'hips', 'waist', 'torsoW', 'headFat', 'noseW', 'noseH', 'mouthW', 'lipLow', 'lipUp', 'chinW', 'chinProm', 'thigh', 'neckW', 'stomach'].forEach(k => pm(k, p[k] || 0));
  pm2('eyesUp', 'eyesDn', p.eyes || 0);
  pm2('cheekUp', 'cheekDn', p.cheek || 0);
  if (p.face) w['head_' + p.face] = p.faceAmt === undefined ? 0.6 : p.faceAmt;
  w.mouthSmileRest = p.smileRest === undefined ? 0.25 : p.smileRest;
  if (p.noseUp) w.noseUp = p.noseUp;
  ['browUp', 'browAngleUp', 'jawNarrow'].forEach(k => { if (p[k]) w[k] = p[k]; });
  return w;
}
function shape(K, weights) {
  const P = new Float32Array(K.base);
  for (const [k, w] of Object.entries(weights)) {
    const m = K.morphs[k]; if (!m || !w) continue;
    const f = w * m.s;
    for (let j = 0; j < m.i.length; j++) { const v = m.i[j] * 3; P[v] += m.d[j * 3] * f; P[v + 1] += m.d[j * 3 + 1] * f; P[v + 2] += m.d[j * 3 + 2] * f; }
  }
  return P;
}
const hexRGB = h => { const n = parseInt(String(h).replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
// Affine Abbildung 3D-Gesicht (x,y) -> Bildpunkte, kleinste Quadrate aus Orientierungspunkten
function fitAffine(src, dst) {
  // löst [u v] = [x y 1] * M (3x2)
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], Bu = [0, 0, 0], Bv = [0, 0, 0];
  src.forEach((p, i) => { const r = [p[0], p[1], 1]; for (let a = 0; a < 3; a++) { for (let b = 0; b < 3; b++) A[a][b] += r[a] * r[b]; Bu[a] += r[a] * dst[i][0]; Bv[a] += r[a] * dst[i][1]; } });
  const solve = (M, y) => { const m = M.map((r, i) => r.concat([y[i]])); for (let i = 0; i < 3; i++) { let p = i; for (let k = i + 1; k < 3; k++) if (Math.abs(m[k][i]) > Math.abs(m[p][i])) p = k; [m[i], m[p]] = [m[p], m[i]]; for (let k = 0; k < 3; k++) if (k !== i) { const f = m[k][i] / m[i][i]; for (let j = i; j < 4; j++) m[k][j] -= f * m[i][j]; } } return m.map((r, i) => r[3] / r[i]); };
  return { u: solve(A, Bu), v: solve(A, Bv) };
}
async function portraitLayer(K, pt, size) {
  // pt: { img (Bild/Bitmap), lm: { eyeImgLeft, eyeImgRight, mouth, nose, chin } in 0..1 }
  const F = K.face; if (!F || !pt || !pt.img || !pt.lm) return null;
  const iw = pt.img.width, ih = pt.img.height;
  const src = document.createElement('canvas'); src.width = iw; src.height = ih; const sg = src.getContext('2d'); sg.drawImage(pt.img, 0, 0);
  const sd = sg.getImageData(0, 0, iw, ih).data;
  const L3 = F.lm, P2 = (k) => [pt.lm[k][0] * iw, pt.lm[k][1] * ih];
  // Bild-links = ihr rechtes Auge
  const pairs = [[L3.eyeR, P2('eyeImgLeft')], [L3.eyeL, P2('eyeImgRight')], [L3.mouth, P2('mouth')]];
  if (pt.lm.nose) pairs.push([L3.nose, P2('nose')]);
  if (pt.lm.chin) pairs.push([L3.chin, P2('chin')]);
  const M = fitAffine(pairs.map(p => [p[0][0], p[0][1]]), pairs.map(p => p[1]));
  const map = (x, y) => [M.u[0] * x + M.u[1] * y + M.u[2], M.v[0] * x + M.v[1] * y + M.v[2]];
  // mittlere Bildhelligkeit fürs Glätten des Porträtlichts
  const out = document.createElement('canvas'); out.width = out.height = F.size; const og = out.getContext('2d'); const od = og.createImageData(F.size, F.size);
  let sum = [0, 0, 0], n = 0; const cols = new Float32Array(F.idx.length * 3); const ok = new Uint8Array(F.idx.length);
  for (let k = 0; k < F.idx.length; k++) {
    const x = F.c[0] + F.pos[k * 3] * 4e-6, y = F.c[1] + F.pos[k * 3 + 1] * 4e-6;
    const [u, v] = map(x, y); const ui = u | 0, vi = v | 0;
    if (ui < 0 || vi < 0 || ui >= iw || vi >= ih) continue;
    const o = (vi * iw + ui) * 4; ok[k] = 1;
    cols[k * 3] = sd[o]; cols[k * 3 + 1] = sd[o + 1]; cols[k * 3 + 2] = sd[o + 2];
    if (F.w[k] > 200) { sum[0] += sd[o]; sum[1] += sd[o + 1]; sum[2] += sd[o + 2]; n++; }
  }
  const avg = n ? sum.map(v => v / n) : [200, 160, 140];
  for (let k = 0; k < F.idx.length; k++) {
    if (!ok[k]) continue;
    const i = F.idx[k] * 4;
    for (let c = 0; c < 3; c++) od.data[i + c] = Math.max(0, Math.min(255, avg[c] + (cols[k * 3 + c] - avg[c]) * 0.85));
    // Fremdes (Haare, Hintergrund) erkennen: weit weg von der mittleren Hautfarbe -> ausblenden
    const dc = Math.hypot(cols[k * 3] - avg[0], cols[k * 3 + 1] - avg[1], cols[k * 3 + 2] - avg[2]);
    const keep = Math.max(0, Math.min(1, 1 - (dc - 48) / 40));
    od.data[i + 3] = F.w[k] * keep * (pt.strength === undefined ? 0.92 : pt.strength);
  }
  og.putImageData(od, 0, 0);
  return { canvas: out, avg };
}
async function skinTexture(K, look) {
  const portrait = look.portrait ? await portraitLayer(K, look.portrait).catch(() => null) : null;
  if (portrait && look.portraitSkin !== false) { const a = portrait.avg, s0 = hexRGB(look.skin || '#e8b9a0'); look = Object.assign({}, look, { skin: '#' + [0, 1, 2].map(i => Math.round(s0[i] * 0.35 + a[i] * 0.65).toString(16).padStart(2, '0')).join('') }); }
  const img = await createImageBitmap(K.masks);
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const id = g.getImageData(0, 0, c.width, c.height); const d = id.data;
  // Rötungen und leichte Unregelmäßigkeit der Haut
  const W = c.width, Hh = c.height;
  const aux = document.createElement('canvas'); aux.width = W; aux.height = Hh; const ag = aux.getContext('2d');
  let red = null;
  if (K.tone) { const ti = await createImageBitmap(K.tone); ag.drawImage(ti, 0, 0, W, Hh); red = ag.getImageData(0, 0, W, Hh).data; }
  const sm = document.createElement('canvas'); sm.width = 96; sm.height = 96; const sg = sm.getContext('2d'); const sd = sg.createImageData(96, 96);
  for (let i = 0; i < sd.data.length; i += 4) { const v = 110 + Math.random() * 40; sd.data[i] = sd.data[i + 1] = sd.data[i + 2] = v; sd.data[i + 3] = 255; }
  sg.putImageData(sd, 0, 0); ag.imageSmoothingEnabled = true; ag.clearRect(0, 0, W, Hh); ag.drawImage(sm, 0, 0, W, Hh);
  const blot = ag.getImageData(0, 0, W, Hh).data;
  const rc = [0.93, 0.66, 0.64];
  let shadow = null;
  if (K.make && !look.male) { const mi = await createImageBitmap(K.make); ag.clearRect(0, 0, W, Hh); ag.drawImage(mi, 0, 0, W, Hh); shadow = ag.getImageData(0, 0, W, Hh).data; }
  const shc = hexRGB(look.shadow || '#8a5a5a');
  const sk = hexRGB(look.skin || '#e8b9a0'), lip = hexRGB(look.lips || '#b0606a'), nip = hexRGB(look.nipples || '#b9705f'), br = hexRGB(look.brows || '#4a3022'), ln = hexRGB(look.liner || '#2a1a14');
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, a = 0;
    let o = sk.slice();
    const bv = (blot[i] - 130) / 130 * 0.06 + (Math.random() - 0.5) * 0.035;
    o[0] *= 1 + bv; o[1] *= 1 + bv * 1.1; o[2] *= 1 + bv * 1.1;
    if (red) { const t = red[i] / 255 * 0.6; o[0] += (sk[0] * rc[0] - o[0]) * t; o[1] += (sk[1] * rc[1] - o[1]) * t; o[2] += (sk[2] * rc[2] - o[2]) * t; }
    const mix = (col, t) => { o[0] += (col[0] - o[0]) * t; o[1] += (col[1] - o[1]) * t; o[2] += (col[2] - o[2]) * t; };
    if (shadow && shadow[i]) mix(shc, shadow[i] / 255 * 0.42);
    if (gg) mix(nip, Math.min(1, gg * (look.male ? 0.6 : 1.1)));
    if (r) mix(lip, Math.min(1, r * (look.male ? 0.22 : 0.55)));
    if (b) mix(br, Math.min(1, b * 0.92));
    if (a) mix(ln, Math.min(1, a * 0.75));
    d[i] = o[0]; d[i + 1] = o[1]; d[i + 2] = o[2]; d[i + 3] = 255;
  }
  g.putImageData(id, 0, 0);
  if (portrait) { g.save(); g.filter = 'blur(1px)'; g.imageSmoothingEnabled = true; g.drawImage(portrait.canvas, 0, 0, W, Hh); g.restore(); }
  if (K.ao) { const ai = await createImageBitmap(K.ao); g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.3; g.drawImage(ai, 0, 0, W, Hh); g.restore(); }
  if (look.freckles && red) {
    g.fillStyle = 'rgba(125,72,48,0.32)';
    for (let n = 0; n < 5000; n++) { const x = Math.random() * W | 0, y = Math.random() * Hh | 0; const rv = red[(y * W + x) * 4]; if (rv > 60 && rv < 200 && y < Hh * 0.6) { g.beginPath(); g.arc(x, y, 0.7 + Math.random() * 1.1, 0, 6.283); g.fill(); } }
  }
  return c;
}
async function eyeTexture(K, iris) {
  const img = await createImageBitmap(K.eyeTex);
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  if (iris) {
    const id = g.getImageData(0, 0, c.width, c.height), d = id.data, t = hexRGB(iris);
    for (let i = 0; i < d.length; i += 4) {
      const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
      const sat = mx ? (mx - mn) / mx : 0;
      const px = (i / 4) % c.width, py = Math.floor(i / 4 / c.width);
      if (px > c.width * 0.85 && py > c.height * 0.85) continue;
      if (sat > 0.18) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3 / 255; const k = Math.min(1, (sat - 0.18) * 3); for (let j = 0; j < 3; j++) d[i + j] = d[i + j] * (1 - k) + Math.min(255, t[j] * l * 1.9) * k; }
    }
    g.putImageData(id, 0, 0);
  }
  return c;
}
// Elfenohren: Ohrmuschel läuft nach oben-hinten in eine Spitze aus (nur Form, Haut/UV bleiben)
function mhElfEars(P, K, amt) {
  const hi = K.rig.findIndex(r => r.n === 'head'); if (hi < 0 || !(amt > 0)) return null;
  const info = { verts: [], sides: [] };
  const N = K.N, head = [];
  for (let v = 0; v < N; v++) { let bw = 0, bi = -1; for (let j = 0; j < 4; j++) { const w = K.sw[v * 4 + j]; if (w > bw) { bw = w; bi = K.si[v * 4 + j]; } } if (bi === hi && bw > 150) head.push(v); }
  let n = 0;
  const eyeR = K.rig.find(r => r.n === 'eye.L'); let ey = 0, ez = 0; if (eyeR) { eyeR.h.forEach(v => { ey += P[v * 3 + 1]; ez += P[v * 3 + 2]; }); ey /= eyeR.h.length; ez /= eyeR.h.length; }
  for (const sg of [1, -1]) {
    // nur die Ohrregion: Höhe um die Augen, deutlich hinter dem Gesicht
    const side = head.filter(v => P[v * 3] * sg > 0 && (!eyeR || (P[v * 3 + 1] > ey - 0.07 && P[v * 3 + 1] < ey + 0.018 && P[v * 3 + 2] < ez - 0.045 && P[v * 3 + 2] > ez - 0.15)));
    let xm = 0; side.forEach(v => { xm = Math.max(xm, P[v * 3] * sg); });
    const ear = side.filter(v => P[v * 3] * sg > xm - 0.014);
    if (ear.length < 10) continue;
    let cy = 0, cz = 0; ear.forEach(v => { cy += P[v * 3 + 1]; cz += P[v * 3 + 2]; }); cy /= ear.length; cz /= ear.length;
    let ytop = -1e9, ybot = 1e9; ear.forEach(v => { ytop = Math.max(ytop, P[v * 3 + 1]); ybot = Math.min(ybot, P[v * 3 + 1]); });
    const H = Math.max(0.01, ytop - cy);
    const base = [sg * xm, cy, cz];
    ear.forEach(v => {
      const y = P[v * 3 + 1], x = P[v * 3] * sg, z = P[v * 3 + 2];
      const t = Math.max(0, (y - (cy - 0.2 * H)) / (1.2 * H)), out = Math.min(1, Math.max(0, (x - (xm - 0.014)) / 0.014));
      const w = t * t * (0.35 + 0.65 * out) * amt;
      P[v * 3 + 1] += 0.05 * w; P[v * 3 + 2] -= 0.016 * w; P[v * 3] += sg * 0.042 * w; n++; info.verts.push(v);
    });
    let tip = null, ty = -1e9; ear.forEach(v => { if (P[v * 3 + 1] > ty) { ty = P[v * 3 + 1]; tip = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]; } });
    info.sides.push({ base, tip });
  }
  return info;
}
async function mhBuild(THREE, K, params, look) {
  const P = shape(K, mhWeights(params));
  const earInfo = params && params.elfEars > 0 ? mhElfEars(P, K, params.elfEars) : null;
  const N = K.N;
  const jp = idx => { let x = 0, y = 0, z = 0; for (const v of idx) { x += P[v * 3]; y += P[v * 3 + 1]; z += P[v * 3 + 2]; } const n = idx.length; return new THREE.Vector3(x / n, y / n, z / n); };
  // Knochen
  const bones = [], byName = {};
  K.rig.forEach((r, i) => {
    const b = new THREE.Bone(); b.name = r.n;
    const h = jp(r.h); b.userData.head = h; b.userData.tail = jp(r.t);
    if (r.p >= 0) { bones[r.p].add(b); b.position.copy(h).sub(bones[r.p].userData.head); } else b.position.copy(h);
    bones.push(b); byName[r.n] = b;
  });
  // Normalen auf der Grundtopologie (keine Kanten an UV-Nähten)
  const nb = new Float32Array(N * 3);
  const T = K.tris, rv = K.rv;
  const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
  for (let i = 0; i < T.length; i += 3) {
    const a = rv[T[i]], b = rv[T[i + 1]], c = rv[T[i + 2]];
    va.fromArray(P, a * 3); vb.fromArray(P, b * 3); vc.fromArray(P, c * 3);
    vb.sub(va); vc.sub(va); vb.cross(vc);
    for (const v of [a, b, c]) { nb[v * 3] += vb.x; nb[v * 3 + 1] += vb.y; nb[v * 3 + 2] += vb.z; }
  }
  const R = rv.length;
  const pos = new Float32Array(R * 3), nor = new Float32Array(R * 3), si = new Uint16Array(R * 4), sw = new Float32Array(R * 4);
  for (let i = 0; i < R; i++) {
    const v = rv[i];
    pos[i * 3] = P[v * 3]; pos[i * 3 + 1] = P[v * 3 + 1]; pos[i * 3 + 2] = P[v * 3 + 2];
    const n = Math.hypot(nb[v * 3], nb[v * 3 + 1], nb[v * 3 + 2]) || 1;
    nor[i * 3] = nb[v * 3] / n; nor[i * 3 + 1] = nb[v * 3 + 1] / n; nor[i * 3 + 2] = nb[v * 3 + 2] / n;
    for (let j = 0; j < 4; j++) { si[i * 4 + j] = K.si[v * 4 + j]; sw[i * 4 + j] = K.sw[v * 4 + j] / 255; }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(K.ruv), 2));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  geo.setIndex(new THREE.BufferAttribute(new Uint16Array(K.tris), 1));
  // Mimik als Morph-Ziele (relativ), dazu dichte Deltas für die Wimpern
  const exprNames = Object.keys(K.expr || {}), exprDense = {};
  geo.morphAttributes.position = exprNames.map(n => {
    const m = K.expr[n], dense = new Float32Array(N * 3);
    for (let j = 0; j < m.i.length; j++) { const v = m.i[j] * 3; dense[v] = m.d[j * 3] * m.s; dense[v + 1] = m.d[j * 3 + 1] * m.s; dense[v + 2] = m.d[j * 3 + 2] * m.s; }
    exprDense[n] = dense;
    const a = new Float32Array(R * 3);
    for (let i = 0; i < R; i++) { const v = rv[i] * 3; a[i * 3] = dense[v]; a[i * 3 + 1] = dense[v + 1]; a[i * 3 + 2] = dense[v + 2]; }
    return new THREE.BufferAttribute(a, 3);
  });
  geo.morphTargetsRelative = true;
  const tex = new THREE.CanvasTexture(await skinTexture(K, look || {}));
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const nz = document.createElement('canvas'); nz.width = nz.height = 512; const ng = nz.getContext('2d'); const nd = ng.createImageData(512, 512);
  for (let i = 0; i < nd.data.length; i += 4) { const v = 128 + (Math.random() - 0.5) * 70; nd.data[i] = nd.data[i + 1] = nd.data[i + 2] = v; nd.data[i + 3] = 255; }
  ng.putImageData(nd, 0, 0);
  const bump = new THREE.CanvasTexture(nz); bump.wrapS = bump.wrapT = THREE.RepeatWrapping; bump.repeat.set(6, 6);
  let aoTex = null; if (K.ao) { const ai = await createImageBitmap(K.ao); const ac = document.createElement('canvas'); ac.width = ai.width; ac.height = ai.height; ac.getContext('2d').drawImage(ai, 0, 0); aoTex = new THREE.CanvasTexture(ac); }
  const mat = new THREE.MeshPhysicalMaterial({ map: tex, aoMap: aoTex, aoMapIntensity: 1, roughness: 0.52, metalness: 0, sheen: 0.55, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xff8c78), specularIntensity: 0.45, specularColor: new THREE.Color(0xffe2d6), clearcoat: 0.06, clearcoatRoughness: 0.45, bumpMap: bump, bumpScale: 0.25, envMapIntensity: 0.6 });
  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.morphTargetDictionary = Object.fromEntries(exprNames.map((n, i) => [n, i])); mesh.morphTargetInfluences = exprNames.map(() => 0);
  mesh.add(bones[0]);
  mesh.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  mesh.bind(skeleton);
  mesh.frustumCulled = false;
  // Augen
  const E = K.eye, ER = E.rv.length;
  const sc = {};
  for (const ax of ['x', 'y', 'z']) { const s = E.scales[ax]; if (!s) { sc[ax] = 1; continue; } const i = 'xyz'.indexOf(ax); sc[ax] = Math.abs(P[s[0] * 3 + i] - P[s[1] * 3 + i]) / (s[2] * 0.1); }
  const ePosV = new Float32Array(E.ref.length * 3);
  for (let v = 0; v < E.ref.length; v++) for (let i = 0; i < 3; i++) {
    let x = 0; for (let j = 0; j < 3; j++) x += P[E.ref[v * 3 + j] * 3 + i] * E.w[v * 3 + j];
    ePosV[v * 3 + i] = x + E.o[v * 3 + i] * sc['xyz'[i]] * 0.1;
  }
  const epos = new Float32Array(ER * 3), esi = new Uint16Array(ER * 4), esw = new Float32Array(ER * 4);
  for (let i = 0; i < ER; i++) { const v = E.rv[i]; epos.set(ePosV.subarray(v * 3, v * 3 + 3), i * 3); esi[i * 4] = E.side[v] ? E.bones[0] : E.bones[1]; esw[i * 4] = 1; }
  const eg = new THREE.BufferGeometry();
  eg.setAttribute('position', new THREE.BufferAttribute(epos, 3));
  eg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(E.uv), 2));
  eg.setAttribute('skinIndex', new THREE.BufferAttribute(esi, 4));
  eg.setAttribute('skinWeight', new THREE.BufferAttribute(esw, 4));
  // Hornhaut (UV-Ecke unten rechts) als eigene, durchsichtige Schicht
  const et0 = E.tris, ball = [], corn = [];
  for (let i = 0; i < et0.length; i += 3) { const u = E.uv[et0[i] * 2], v = E.uv[et0[i] * 2 + 1]; (u > 0.85 && v < 0.15 ? corn : ball).push(et0[i], et0[i + 1], et0[i + 2]); }
  eg.setIndex(new THREE.BufferAttribute(new Uint16Array(ball.concat(corn)), 1));
  eg.addGroup(0, ball.length, 0); eg.addGroup(ball.length, corn.length, 1);
  eg.computeVertexNormals();
  const et = new THREE.CanvasTexture(await eyeTexture(K, look && look.iris)); et.colorSpace = THREE.SRGBColorSpace;
  const eyes = new THREE.SkinnedMesh(eg, [new THREE.MeshPhysicalMaterial({ map: et, roughness: 0.25, emissive: 0xffffff, emissiveMap: et, emissiveIntensity: 0.12, envMapIntensity: 0.8 }), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, roughness: 0.02, clearcoat: 1, clearcoatRoughness: 0.02, depthWrite: false })]);
  eyes.bind(skeleton, mesh.bindMatrix); eyes.frustumCulled = false;
  // Wimpern: Band entlang des Oberlidrands, folgt Haut und Lidschluss
  let lashes = null;
  if (K.lash && K.lash.length && K.lash[0].length > 2) {
    const lp = [], li = [], lsi = [], lsw = [], luv = [], lm = exprNames.map(() => []);
    const SEGS = 22;
    K.lash.forEach((roots, side) => {
      const pts = Array.from(roots).map(v => new THREE.Vector3(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]));
      const curve = new THREE.CatmullRomCurve3(pts);
      const eyeC = byName[side ? 'eye.R' : 'eye.L'].userData.head;
      const base0 = lp.length / 3;
      for (let k = 0; k <= SEGS; k++) {
        const t = k / SEGS, pt = curve.getPoint(t);
        // Morph/Haut vom nächstgelegenen Wurzelpunkt (linear zwischen Nachbarn)
        const f = t * (roots.length - 1), a0 = Math.floor(f), a1 = Math.min(roots.length - 1, a0 + 1), w1 = f - a0, w0 = 1 - w1;
        const out = pt.clone().sub(eyeC).setY(0).normalize();
        const len = 0.0055 * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, t * 1.15))) * (side ? (t < 0.5 ? 1.1 : 0.9) : (t < 0.5 ? 0.9 : 1.1));
        const dir = new THREE.Vector3(out.x * 0.35, 0.75, 0.55 + out.z * 0.3).normalize();
        const tip = pt.clone().addScaledVector(dir, len).add(new THREE.Vector3(0, len * 0.25, 0));
        for (const q of [pt, tip]) {
          lp.push(q.x, q.y, q.z);
          const vr = w0 >= w1 ? roots[a0] : roots[a1];
          for (let j = 0; j < 4; j++) { lsi.push(K.si[vr * 4 + j]); lsw.push(K.sw[vr * 4 + j] / 255); }
          exprNames.forEach((n, mi) => { const D = exprDense[n]; for (let c = 0; c < 3; c++) lm[mi].push(D[roots[a0] * 3 + c] * w0 + D[roots[a1] * 3 + c] * w1); });
        }
        luv.push(t, 0, t, 1);
        if (k < SEGS) { const o = base0 + k * 2; li.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
      }
    });
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); lg.setAttribute('uv', new THREE.Float32BufferAttribute(luv, 2));
    lg.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(lsi, 4)); lg.setAttribute('skinWeight', new THREE.Float32BufferAttribute(lsw, 4));
    lg.setIndex(li); lg.computeVertexNormals();
    lg.morphAttributes.position = lm.map(a => new THREE.Float32BufferAttribute(a, 3)); lg.morphTargetsRelative = true;
    const lc = document.createElement('canvas'); lc.width = 256; lc.height = 32; const lgc = lc.getContext('2d');
    for (let i = 0; i < 150; i++) { const x = Math.random() * 256; lgc.strokeStyle = `rgba(20,12,10,${0.6 + Math.random() * 0.4})`; lgc.lineWidth = 0.8 + Math.random() * 0.8; lgc.beginPath(); lgc.moveTo(x, 0); lgc.quadraticCurveTo(x + 4, 18, x + 7 + Math.random() * 5, 30 * (0.7 + Math.random() * 0.3)); lgc.stroke(); }
    const lt = new THREE.CanvasTexture(lc);
    lashes = new THREE.SkinnedMesh(lg, new THREE.MeshStandardMaterial({ map: lt, transparent: true, alphaTest: 0.2, side: THREE.DoubleSide, color: 0x1a100c, roughness: 0.6 }));
    lashes.morphTargetDictionary = mesh.morphTargetDictionary; lashes.morphTargetInfluences = mesh.morphTargetInfluences;
    lashes.bind(skeleton, mesh.bindMatrix); lashes.frustumCulled = false;
  }
  const root = new THREE.Group(); root.add(mesh); root.add(eyes);
  if (lashes) root.add(lashes);
  let minY = Infinity; for (let i = 1; i < pos.length; i += 3) minY = Math.min(minY, pos[i]);
  root.position.y = -minY;
  // Brustwarzen: vorderster Punkt im Einflussbereich des Brustknochens (relativ zum Knochen)
  ['L', 'R'].forEach(sd => {
    const bi = K.rig.findIndex(r => r.n === 'breast.' + sd), bone = byName['breast.' + sd]; if (bi < 0 || !bone) return;
    let best = -1, bz = -1e9;
    for (let v = 0; v < N; v++) if (K.si[v * 4] === bi && K.sw[v * 4] > 140 && P[v * 3 + 2] > bz) { bz = P[v * 3 + 2]; best = v; }
    if (best >= 0) bone.userData.nipple = new THREE.Vector3(P[best * 3], P[best * 3 + 1], P[best * 3 + 2]).sub(bone.userData.head);
  });
  // Ruhelagen merken
  bones.forEach(b => { b.userData.rest = b.position.clone(); });
  const expr = (n, v) => { const i = mesh.morphTargetDictionary[n]; if (i !== undefined) mesh.morphTargetInfluences[i] = v; };
  // Elfenohren: Kennzeichnung der Ohr-Vertices (für die Haare: Ohren bleiben frei)
  let ears = null;
  if (earInfo && earInfo.sides.length) { const set = new Set(earInfo.verts), flag = new Uint8Array(K.rv.length); for (let i = 0; i < K.rv.length; i++) if (set.has(K.rv[i])) flag[i] = 1; ears = { flag, sides: earInfo.sides }; }
  return { root, mesh, eyes, lashes, bones: byName, skeleton, P, expr, ears };
}
// Federphysik für Brüste (und weitere weiche Teile): Knochen schwingen ihrer
// Ruhelage nach, angetrieben von der Bewegung des Elternknochens.
function mhJiggle(THREE, body, opts) {
  const parts = (opts && opts.parts) || [['breast.L', 1], ['breast.R', 1]];
  const S = parts.map(([n, amt]) => ({ b: body.bones[n], amt, x: new THREE.Vector3(), v: new THREE.Vector3(), last: null, lastV: new THREE.Vector3() })).filter(s => s.b);
  const k = (opts && opts.k) || 160, c = (opts && opts.c) || 7, lim = (opts && opts.lim) || 0.03;
  const tmp = new THREE.Vector3(), acc = new THREE.Vector3(), q = new THREE.Quaternion();
  let pokeT = 0;
  function step(dt) {
    if (!dt) return;
    dt = Math.min(dt, 1 / 30);
    pokeT = Math.max(0, pokeT - dt);
    const cc = pokeT > 0 ? c * 0.38 : c, ll = pokeT > 0 ? lim * 1.5 : lim;
    for (const s of S) {
      const p = s.b.parent; p.updateWorldMatrix(true, false);
      const wp = s.b.userData.rest.clone().applyMatrix4(p.matrixWorld);
      if (!s.last) { s.last = wp.clone(); continue; }
      const vel = tmp.copy(wp).sub(s.last).divideScalar(dt);
      acc.copy(vel).sub(s.lastV).divideScalar(dt);
      s.last.copy(wp); s.lastV.copy(vel);
      // Trägheit: Beschleunigung des Körpers wirkt entgegengesetzt; in Eltern-Raum
      q.copy(p.getWorldQuaternion(new THREE.Quaternion())).invert();
      const a = acc.clone().applyQuaternion(q).multiplyScalar(-1);
      a.y -= 0.6;   // ein wenig Schwerkraft-Durchhängen bei Bewegung
      const f = a.multiplyScalar(s.amt).sub(s.x.clone().multiplyScalar(k)).sub(s.v.clone().multiplyScalar(cc));
      s.v.addScaledVector(f, dt); s.x.addScaledVector(s.v, dt);
      if (s.x.length() > ll * s.amt) s.x.setLength(ll * s.amt);
      s.b.position.copy(s.b.userData.rest).add(s.x);
    }
  }
  // Antippen: Stoß auf die weichen Teile, danach schwingen sie länger nach
  step.poke = (str = 1, side = 0) => {
    pokeT = 1.6;
    S.forEach((s, i) => {
      const own = side ? (((i % 2) ? -1 : 1) === side ? 1 : 0.55) : 1;
      s.v.add(new THREE.Vector3((Math.random() - 0.5) * 0.25 + side * 0.12, -0.55 - Math.random() * 0.15, -0.18).multiplyScalar(str * own * s.amt));
    });
  };
  return step;
}

// Haltung, Hand-IK, Gesicht, Haare (mit Physik) und Penis für den Baukasten-Körper.
// Alle Knochen haben weltachsen-ausgerichtete Ruhelagen: rotation.x > 0 kippt
// nach vorn/unten, Figur schaut nach +Z.
function mhAim(THREE, bone, fromLocal, target) {
  // dreht 'bone' so, dass der Punkt fromLocal (im Knochenraum) auf target zeigt
  bone.updateWorldMatrix(true, false);
  const bp = bone.getWorldPosition(new THREE.Vector3());
  const cp = fromLocal.clone().applyMatrix4(bone.matrixWorld);
  const cur = cp.sub(bp).normalize(), want = target.clone().sub(bp).normalize();
  const dq = new THREE.Quaternion().setFromUnitVectors(cur, want);
  const pq = bone.parent.getWorldQuaternion(new THREE.Quaternion());
  bone.quaternion.premultiply(pq.clone().invert().multiply(dq).multiply(pq));
  bone.updateWorldMatrix(false, true);
}
const local = (b, name) => b.userData[name];
function mhRigHelpers(THREE, B) {
  const bn = n => B.bones[n];
  // Gelenkpunkte im Knochenraum (Ruhe): Abstand Kopf->Kindkopf
  const off = (from, to) => bn(to).userData.head.clone().sub(bn(from).userData.head);
  return {
    bn,
    limb(upper, lower, end, target, pole) {
      const U = bn(upper), L = bn(lower), E = bn(end);
      U.quaternion.identity(); L.quaternion.identity(); U.updateWorldMatrix(true, true);
      const A = U.getWorldPosition(new THREE.Vector3()), Ep = L.getWorldPosition(new THREE.Vector3()), W = E.getWorldPosition(new THREE.Vector3());
      const l1 = A.distanceTo(Ep), l2 = Ep.distanceTo(W);
      const toT = target.clone().sub(A); let d = toT.length();
      d = Math.max(Math.abs(l1 - l2) + 0.005, Math.min(l1 + l2 - 0.003, d));
      const dir = toT.normalize();
      const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
      const pd = pole.clone().sub(A); pd.sub(dir.clone().multiplyScalar(pd.dot(dir))).normalize();
      const elbow = A.clone().add(dir.clone().multiplyScalar(a)).add(pd.multiplyScalar(h));
      mhAim(THREE, U, off(upper, lower), elbow);
      // Zwischenknochen (…02) liegen auf der Strecke: Unterarm/Unterschenkel zielen über ihr Ende
      const lowEndLocal = E.userData.head.clone().sub(L.userData.head);
      mhAim(THREE, L, lowEndLocal, A.clone().add(dir.multiplyScalar(d)));
    },
    off,
  };
}
// ---------- Penis ----------
// Achse: z von der Wurzel (0) zur Spitze (length); Krümmung nach oben (curve) und seitlich (side)
function mhPenis(THREE, o) {
  o = Object.assign({ length: 0.155, girth: 0.122, curve: 0.03, side: 0, circ: true, glansSize: 1.04, veins: 0.3, balls: 1, skin: '#d9a48f', glans: '#c46f72' }, o || {});
  const r = o.girth / (2 * Math.PI);
  const segs = 64, rad = 32;
  const gS = o.glansSize, gStart = 0.82;
  const prof = t => {
    if (t < 0) return r * (1.03 + 1.6 * t * t * 10);                                            // Wurzel: läuft breiter in den Körper hinein (keine offene Kante)
    if (t < gStart - 0.03) return r * (1.03 - 0.06 * t) * (o.circ ? 1 : 1 + 0.07 * Math.max(0, Math.sin(Math.max(0, (t - (gStart - 0.12)) / 0.09) * Math.PI)));
    if (t < gStart) return r * (0.97 - (t - (gStart - 0.03)) / 0.03 * 0.05);                 // Furche unter dem Kranz
    if (t < gStart + 0.03) return r * (0.92 + (t - gStart) / 0.03 * (0.16 * gS));              // Kranz
    const g = (t - gStart - 0.03) / (1 - gStart - 0.03); return r * (0.92 + 0.16 * gS) * Math.sqrt(Math.max(0, 1 - g * g)) * (1 - 0.18 * g);
  };
  const P = [], C = [], I = [];
  const sk = new THREE.Color(o.skin), gl = new THREE.Color(o.glans), dk = sk.clone().multiplyScalar(0.82);
  // Adern: zwei geschwungene Linien auf Ober- und Seitenseite
  const veinAt = (t, a) => {
    if (t > gStart - 0.05 || t < 0.06) return 0;
    let v = 0;
    for (const [a0, f, ph] of [[1.75, 2.2, 0.3], [0.9, 3.1, 1.7], [2.6, 1.6, 2.4]]) { const ac = a0 + 0.35 * Math.sin(t * f * 6.28 + ph); const d = Math.abs(((a - ac + Math.PI * 3) % (Math.PI * 2)) - Math.PI); v = Math.max(v, Math.max(0, 1 - d / 0.11)); }
    return v * o.veins;
  };
  const i0 = -8;   // 8 Ringe hinter der Wurzel (stecken in seinem Becken)
  for (let i = i0; i <= segs; i++) {
    const t = i / segs, z = t * o.length;
    const up = t > 0 ? o.curve * o.length * t * t : 0, lat = t > 0 ? o.side * o.length * t * t : 0;
    let rr = prof(t);
    for (let j = 0; j <= rad; j++) {
      const a = j / rad * Math.PI * 2;
      const flat = 1 - 0.07 * Math.max(0, -Math.sin(a));
      const vv = veinAt(t, a);
      const R = rr * (1 + 0.06 * vv);
      P.push(Math.cos(a) * R + lat, Math.sin(a) * R * flat + up, z);
      const k = t > gStart + 0.005 ? Math.min(1, (t - gStart) / 0.025) : 0;
      const col = sk.clone().lerp(dk, 0.35 * vv).lerp(gl, k * 0.92);
      if (!o.circ && t > gStart - 0.06 && t < gStart + 0.05) col.lerp(sk, 0.5);
      C.push(col.r, col.g, col.b);
    }
  }
  for (let i = 0; i < segs - i0; i++) for (let j = 0; j < rad; j++) { const a = i * (rad + 1) + j, b = a + rad + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }   // Außenseite zeigt nach außen
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  geo.setIndex(I); geo.computeVertexNormals();
  const mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, sheen: 0.4, sheenColor: new THREE.Color(0xff9a8a), clearcoat: 0.12 });
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, mat));
  // Vorhaut (unbeschnitten): zurückgezogener, leicht wulstiger Ring im Profil (siehe prof)
  // Hoden: zwei weiche Ellipsoide unter der Wurzel
  const sc = new THREE.MeshPhysicalMaterial({ color: sk.clone().multiplyScalar(0.92), roughness: 0.65, sheen: 0.3, sheenColor: new THREE.Color(0xff9a8a) });
  // Hodensack: weiche Hülle, darin zwei Wölbungen (leicht unterschiedlich hoch, wie echt)
  const sack = new THREE.Mesh(new THREE.SphereGeometry(0.022 * o.balls, 24, 16), sc);
  sack.scale.set(1.4, 1.22, 1.05); sack.position.set(0, -r - 0.024 * o.balls, -0.004); g.add(sack);
  for (const sd of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.0175 * o.balls, 20, 14), sc);
    b.scale.set(1, 1.22, 1.05); b.position.set(sd * 0.016 * o.balls, -r - (sd > 0 ? 0.029 : 0.025) * o.balls, 0.004); g.add(b);
  }
  g.userData.radius = r; g.userData.length = o.length; g.userData.curve = o.curve; g.userData.side = o.side; g.userData.prof = prof;
  return g;
}
// ---------- Haare ----------
function strandTexture(THREE, col, opaque) {
  col = col.clone().convertLinearToSRGB();   // Farbwerte für die Leinwand (sRGB), sonst wird alles viel zu dunkel
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const g = c.getContext('2d'); g.clearRect(0, 0, 128, 256);
  if (opaque) { g.fillStyle = `rgb(${col.r * 200 | 0},${col.g * 200 | 0},${col.b * 200 | 0})`; g.fillRect(0, 0, 128, 256); }
  for (let i = 0; i < 620; i++) {
    const x = Math.random() * 128, w = 0.5 + Math.random() * 1.2, l = 0.7 + Math.random() * 0.3;
    const sh = Math.random() < 0.12 ? 1.35 + Math.random() * 0.4 : 0.7 + Math.random() * 0.5;
    g.strokeStyle = `rgba(${Math.min(255, col.r * 255 * sh) | 0},${Math.min(255, col.g * 255 * sh) | 0},${Math.min(255, col.b * 255 * sh) | 0},${0.7 + Math.random() * 0.3})`;
    g.lineWidth = w; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + (Math.random() - 0.5) * 4, 90, x + (Math.random() - 0.5) * 5, 170, x + (Math.random() - 0.5) * 6, 256 * l); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function mhHair(THREE, B, o) {
  o = Object.assign({ color: '#4a2a1a', length: 0.42, style: 'long', count: 640, bangs: false }, o || {});
  const head = B.bones.head; const hc = head.userData.head; // Kopfgelenk (Halsansatz)
  const P = B.P, rv = null;
  const col = new THREE.Color(o.color);
  const group = new THREE.Group();
  // Kopfkugel aus den Kopf-Vertices schätzen
  const eyeL = B.bones['eye.L'].userData.head, eyeR = B.bones['eye.R'].userData.head;
  const eyeY = (eyeL.y + eyeR.y) / 2, eyeZ = eyeL.z;
  const center = new THREE.Vector3(0, eyeY + 0.012, eyeZ - 0.075);
  const R = 0.098; const RR = { r: R };
  // Haarkappe: die Kopfhaut des Körpers, leicht nach außen versetzt, gleich gerigt
  const bg = B.mesh.geometry, bp = bg.attributes.position, bnrm = bg.attributes.normal, bi = bg.index.array;
  // Haaransatz als Höhenlinie (m); Abstand darüber = positiv
  const lineY = (x, z) => {
    const dz = z - eyeZ, ax = Math.abs(x);
    const fr = eyeY + (o.hairline === undefined ? 0.062 : o.hairline) + 0.005 * Math.max(0, 1 - ax / 0.014) - 0.03 * Math.pow(Math.min(1, ax / 0.065), 2) + 0.0025 * Math.sin(x * 420) * Math.sin(x * 170 + 1);
    const tm = eyeY + 0.012;
    const bk = eyeY - 0.06 + Math.max(0, ax - 0.03) * 0.5;
    if (dz > -0.03) return fr;
    if (dz > -0.09) { const k = (-0.03 - dz) / 0.06; return fr + (tm - fr) * Math.min(1, k * 1.4) - (ax > 0.055 ? 0.02 * k : 0); }
    const k = Math.min(1, (-0.09 - dz) / 0.04); return tm + (bk - tm) * k;
  };
  const marg = new Float32Array(bp.count);
  for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i); marg[i] = (y > eyeY - 0.075 && Math.hypot(x, y - eyeY - 0.01, z - eyeZ + 0.075) < 0.14) ? y - lineY(x, z) : -1; }
  const inHair = { length: 0 };
  const map = new Map(), cpos = [], cnor = [], csi = [], csw = [], cidx = [], calpha = [];
  const sia = bg.attributes.skinIndex, swa = bg.attributes.skinWeight;
  const vid = i => { if (map.has(i)) return map.get(i); const k = cpos.length / 3; map.set(i, k); const n = [bnrm.getX(i), bnrm.getY(i), bnrm.getZ(i)]; cpos.push(bp.getX(i) + n[0] * 0.0045, bp.getY(i) + n[1] * 0.0045, bp.getZ(i) + n[2] * 0.0045); cnor.push(...n); csi.push(sia.getX(i), sia.getY(i), sia.getZ(i), sia.getW(i)); csw.push(swa.getX(i), swa.getY(i), swa.getZ(i), swa.getW(i)); calpha.push(Math.max(0, Math.min(1, 0.5 + marg[i] / 0.014))); return k; };
  const earF = B.ears && B.ears.flag;
  for (let t = 0; t < bi.length; t += 3) { const a = bi[t], b = bi[t + 1], c = bi[t + 2]; if (earF && (earF[a] || earF[b] || earF[c])) continue; if (Math.max(marg[a], marg[b], marg[c]) > -0.004 && Math.min(marg[a], marg[b], marg[c]) > -0.5) cidx.push(vid(a), vid(b), vid(c)); }
  const capGeo = new THREE.BufferGeometry();
  capGeo.setAttribute('position', new THREE.Float32BufferAttribute(cpos, 3)); capGeo.setAttribute('normal', new THREE.Float32BufferAttribute(cnor, 3));
  capGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(csi, 4)); capGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(csw, 4));
  capGeo.setIndex(cidx);
  const cc = []; calpha.forEach(a => cc.push(1, 1, 1, a)); capGeo.setAttribute('color', new THREE.Float32BufferAttribute(cc, 4));
  // Haarrichtung als feine Streifen in der Farbe
  const ctex = strandTexture(THREE, col, true); ctex.wrapS = ctex.wrapT = THREE.RepeatWrapping;
  // Haar-Fluss: Strähnen laufen vom Wirbel (oben, leicht hinten) strahlenförmig nach unten
  const cc0 = new THREE.Vector3(0, eyeY + 0.012, eyeZ - 0.075), crown = new THREE.Vector3(0, 0.62, 0.78).normalize();
  const ax1 = new THREE.Vector3(1, 0, 0), ax2 = crown.clone().cross(ax1).normalize();
  const cuv = [], dv = new THREE.Vector3();
  for (let k = 0; k < cpos.length; k += 3) { dv.set(cpos[k], cpos[k + 1], cpos[k + 2]).sub(cc0).normalize(); const th = Math.acos(Math.max(-1, Math.min(1, dv.dot(crown)))); const ph = Math.atan2(dv.dot(ax1), dv.dot(ax2)); cuv.push(ph / Math.PI * 4 * Math.min(1, th * 1.6 + 0.15), th * 2.2); }
  capGeo.setAttribute('uv', new THREE.Float32BufferAttribute(cuv, 2));
  const capMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: ctex, vertexColors: true, alphaTest: 0.5, roughness: 0.82, sheen: 0.35, sheenColor: col.clone().offsetHSL(0, -0.2, 0.15), sheenRoughness: 0.5, specularIntensity: 0.25 });
  const cap = new THREE.SkinnedMesh(capGeo, capMat); cap.bind(B.skeleton, B.mesh.bindMatrix); cap.frustumCulled = false;
  B.root.add(cap);
  // Deckschichten mit einzelnen Strähnen: lockern die Kappe auf (kein Helm)
  const shells = [], capKeys = [...map.keys()];
  for (let L = 1; L <= (o.shells === undefined ? 2 : o.shells); L++) {
    const g2 = capGeo.clone(); const ps = g2.attributes.position, ns = g2.attributes.normal;
    for (let i = 0; i < ps.count; i++) ps.setXYZ(i, ps.getX(i) + ns.getX(i) * 0.0035 * L, ps.getY(i) + ns.getY(i) * 0.0035 * L, ps.getZ(i) + ns.getZ(i) * 0.0035 * L);
    const uvs = g2.attributes.uv; for (let i = 0; i < uvs.count; i++) uvs.setX(i, uvs.getX(i) + 0.37 * L);
    // am Haaransatz ausblenden, damit kein Rand (Topfschnitt) entsteht
    const ca = g2.attributes.color; for (let i = 0; i < ca.count; i++) ca.setW(i, Math.max(0, (ca.getW(i) - 0.85) / 0.15) * (marg[capKeys[i]] > 0.02 ? 1 : 0));
    const st = strandTexture(THREE, col.clone().multiplyScalar(1 + 0.12 * L)); st.wrapS = st.wrapT = THREE.RepeatWrapping;
    const sm = new THREE.SkinnedMesh(g2, new THREE.MeshPhysicalMaterial({ map: st, vertexColors: true, transparent: false, alphaTest: 0.45, roughness: 0.75, sheen: 0.4, sheenColor: col.clone().offsetHSL(0, -0.2, 0.2), specularIntensity: 0.3, side: THREE.DoubleSide }));
    sm.bind(B.skeleton, B.mesh.bindMatrix); sm.frustumCulled = false; B.root.add(sm); shells.push(sm);
  }
  const scalp = []; for (let k = 0; k < cpos.length; k += 3) if (calpha[k / 3] > 0.8) scalp.push(new THREE.Vector3(cpos[k], cpos[k + 1], cpos[k + 2]));
  { const c = new THREE.Vector3(); scalp.forEach(p => c.add(p)); c.divideScalar(scalp.length); c.y -= 0.035; c.z -= 0.005; let r = 0; scalp.forEach(p => { r += p.distanceTo(c); }); center.copy(c); RR.r = r / scalp.length; }
  // Strähnen: Ketten mit Verlet-Physik
  const tex = strandTexture(THREE, col);
  const mat = new THREE.MeshPhysicalMaterial({ map: tex, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide, roughness: 0.5, sheen: 0.5, sheenColor: col.clone().offsetHSL(0, -0.2, 0.15), depthWrite: true });
  const strands = [];
  const SEG = 7;
  const len = o.style === 'bob' ? 0.2 : o.style === 'pixie' ? 0.075 : o.style === 'short' ? 0 : o.length;
  let guard = 0;
  for (let s = 0; s < (len ? o.count : 0) && guard < o.count * 20; s++, guard++) {
    // Wurzel auf der Kopfhaut; Strähnen legen sich nach hinten/seitlich und fallen
    const root = scalp[(Math.random() * scalp.length) | 0].clone();
    // Elfenohren: vor und über dem Ohr keine Strähnen (Haar hinter die Ohren gestrichen)
    if (B.ears && B.ears.sides.some(e => Math.sign(root.x) === Math.sign(e.base[0]) && Math.abs(root.x) > 0.03 && root.z > e.base[2] - 0.035 && root.y < e.tip[1] + 0.05)) { s--; continue; }
    const dir = root.clone().sub(center).normalize();
    const front = dir.z > 0.1;
    const pts = [root.clone()];
    let L;
    const Rr = RR.r * 1.04;
    if (dir.z > -0.05 && Math.abs(dir.x) < 0.62) {
      if (o.bangs && dir.z > 0.3 && dir.y < 0.85) {
        // Pony: kurz nach vorn-unten bis zu den Augenbrauen
        L = 0.075 + Math.random() * 0.02;
        const fall = new THREE.Vector3(dir.x * 0.25, -1, 0.42).normalize();
        for (let i = 1; i <= SEG; i++) pts.push(root.clone().addScaledVector(dir, 0.006 * Math.min(1, i / 2)).addScaledVector(fall, L / SEG * i));
      } else if (!o.combed) { s--; continue; } else {
        // nach hinten über den Kopf gekämmt, dann fallend
        L = len * (0.9 + Math.random() * 0.25);
        const back = new THREE.Vector3(dir.x * 0.7 + (Math.random() - 0.5) * 0.15, -0.15, -1).normalize();
        const q = new THREE.Quaternion().setFromUnitVectors(dir, back);
        const arc = dir.angleTo(back) * Rr;
        for (let i = 1; i <= SEG; i++) {
          const sl = L / SEG * i;
          if (sl <= arc) { const qi = new THREE.Quaternion().slerp(q, sl / arc); pts.push(center.clone().add(dir.clone().applyQuaternion(qi).multiplyScalar(Rr))); }
          else pts.push(center.clone().add(back.clone().multiplyScalar(Rr)).add(new THREE.Vector3(back.x * 0.2, -1, -0.15).normalize().multiplyScalar(sl - arc)));
        }
      }
    } else {
      L = len * (0.85 + Math.random() * 0.3);
      const fall = new THREE.Vector3(dir.x * 0.35, -1, dir.z * 0.3 - 0.12).normalize();
      for (let i = 1; i <= SEG; i++) pts.push(root.clone().addScaledVector(dir, 0.008).addScaledVector(fall, L / SEG * i));
    }
    if (o.wave) { const ph = Math.random() * 6.28; for (let i = 2; i < pts.length; i++) { pts[i].x += Math.sin(i * 1.25 + ph) * 0.011 * o.wave; pts[i].z += Math.cos(i * 1.25 + ph) * 0.007 * o.wave; } }
    strands.push({ rootLocal: root, dirLocal: dir, rest: pts.map(p => p.clone()), p: pts.map(p => p.clone()), prev: pts.map(p => p.clone()), w: 0.008 + Math.random() * 0.009, seg: L / SEG });
  }
  const nS = strands.length;
  const pos = new Float32Array(nS * (SEG + 1) * 2 * 3), uv = new Float32Array(nS * (SEG + 1) * 2 * 2), idx = [];
  strands.forEach((s, k) => { const o0 = k * (SEG + 1) * 2; const u0 = Math.random() * 0.7; for (let i = 0; i <= SEG; i++) { uv.set([u0, 1 - i / SEG, u0 + 0.3, 1 - i / SEG], (o0 + i * 2) * 2); if (i < SEG) { const a = o0 + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } });
  const sg = new THREE.BufferGeometry();
  const nrm = new Float32Array(pos.length);
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); sg.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); sg.setIndex(idx);
  const sMesh = new THREE.Mesh(sg, mat); sMesh.frustumCulled = false;
  // Kappe hängt am Kopf; Strähnen werden in Weltkoordinaten simuliert
  const capHolder = new THREE.Group(); head.add(capHolder);
  capHolder.position.copy(center.clone().sub(hc));
  const tmpM = new THREE.Matrix4(), v = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3();
  const headLocal = p => p.clone().sub(hc);   // Ruhe-Weltpunkt -> Kopfraum
  strands.forEach(s => { s.restLocal = s.rest.map(headLocal); s.init = false; });
  const bodyColliders = () => {
    const c = [];
    const hp = new THREE.Vector3(); capHolder.getWorldPosition(hp); c.push([hp, RR.r * 1.06]);
    const hq = head.getWorldQuaternion(new THREE.Quaternion());
    c.push([hp.clone().add(new THREE.Vector3(0, -0.045, 0.07).applyQuaternion(hq)), 0.075]);   // Gesicht frei halten
    c.push([hp.clone().add(new THREE.Vector3(0, -0.12, 0.06).applyQuaternion(hq)), 0.06]);
    const sp = B.bones.spine01.getWorldPosition(new THREE.Vector3()); c.push([sp.clone().add(new THREE.Vector3(0, -0.02, -0.02)), 0.13]);
    const sp2 = B.bones.spine03.getWorldPosition(new THREE.Vector3()); c.push([sp2.clone().add(new THREE.Vector3(0, 0, -0.01)), 0.13]);
    const nk = B.bones.neck01.getWorldPosition(new THREE.Vector3()); c.push([nk, 0.065]);
    ['clavicle.L', 'clavicle.R'].forEach(n => { const q = B.bones[n].getWorldPosition(new THREE.Vector3()); c.push([q.add(new THREE.Vector3(Math.sign(q.x) * 0.06, 0.0, 0)), 0.07]); });
    // Elfenohren schauen durch die Haare: Kugeln entlang des Ohrs schieben die Strähnen beiseite
    if (B.ears) B.ears.sides.forEach(e => { const b0 = new THREE.Vector3(...e.base), t0 = new THREE.Vector3(...e.tip); [[0.25, 0.017], [0.55, 0.014], [0.8, 0.01]].forEach(([k, r]) => { const pl = b0.clone().lerp(t0, k).sub(hc).applyMatrix4(head.matrixWorld); c.push([pl, r]); }); });
    return c;
  };
  function step(dt, cam) {
    head.updateWorldMatrix(true, false);
    const M = head.matrixWorld;
    const cols = bodyColliders();
    const g = -9.8 * dt * dt;
    for (const s of strands) {
      if (!s.init) { s.p.forEach((p, i) => { p.copy(s.restLocal[i]).applyMatrix4(M); s.prev[i].copy(p); }); s.init = true; }
      // Wurzel + erstes Glied folgen dem Kopf fest
      for (let i = 0; i < 2; i++) { s.prev[i].copy(s.p[i]); s.p[i].copy(s.restLocal[i]).applyMatrix4(M); }
      for (let i = 2; i < s.p.length; i++) {
        const p = s.p[i], q = s.prev[i];
        v.copy(p).sub(q).multiplyScalar(0.9); if (v.lengthSq() > 0.0009) v.setLength(0.03); q.copy(p); p.add(v); p.y += g;
        // sanft zur Ruheform zurück (Steifigkeit)
        const rp = s.restLocal[i].clone().applyMatrix4(M); p.lerp(rp, 0.012 + 0.04 / (i * i));
      }
      for (let it = 0; it < 2; it++) {
        for (let i = 1; i < s.p.length; i++) {
          const a = s.p[i - 1], b = s.p[i];
          v.copy(b).sub(a); const d = v.length() || 1e-6; const diff = (d - s.seg) / d;
          if (i < 2) b.addScaledVector(v, -diff); else { a.addScaledVector(v, diff * (i === 2 ? 0 : 0.5)); b.addScaledVector(v, -diff * (i === 2 ? 1 : 0.5)); }
        }
        for (let i = 2; i < s.p.length; i++) for (const [c, r] of cols) { v.copy(s.p[i]).sub(c); const d = v.length(); if (d < r) s.p[i].copy(c).addScaledVector(v, r / (d || 1)); }
      }
    }
    // Bänder aufbauen (zur Kamera gedreht, aber um die Strangachse)
    let o = 0;
    for (const s of strands) {
      for (let i = 0; i < s.p.length; i++) {
        const p = s.p[i];
        const t = (i < s.p.length - 1 ? s.p[i + 1].clone().sub(p) : p.clone().sub(s.p[i - 1])).normalize();
        side.copy(p).sub(cam).cross(t).normalize();
        // Strähnen eher flach am Kopf: Seitenrichtung mit der Kopfoberfläche mischen
        up.copy(p).sub(cols[0][0]).normalize().cross(t).normalize();
        side.lerp(up, 0.92).normalize();
        const w = s.w * (1 - 0.3 * i / s.p.length);
        pos[o++] = p.x - side.x * w; pos[o++] = p.y - side.y * w; pos[o++] = p.z - side.z * w;
        pos[o++] = p.x + side.x * w; pos[o++] = p.y + side.y * w; pos[o++] = p.z + side.z * w;
      }
    }
    sg.attributes.position.needsUpdate = true;
    const hc0 = cols[0][0]; let q = 0;
    for (let k = 0; k < pos.length; k += 3) { const nx = pos[k] - hc0.x, ny = (pos[k + 1] - hc0.y) * 0.6 + 0.04, nz = pos[k + 2] - hc0.z; const l = Math.hypot(nx, ny, nz) || 1; nrm[k] = nx / l; nrm[k + 1] = ny / l; nrm[k + 2] = nz / l; }
    sg.attributes.normal.needsUpdate = true;
  }
  group.add(sMesh);
  const reset = () => strands.forEach(s => { s.init = false; });
  return { group, step, cap, shells, reset };
}

// ---------- Szene pro Bild: Haltung, Hand am Penis, Gesicht ----------
function mhRig(THREE, B, opts) {
  const H = mhRigHelpers(THREE, B), bn = H.bn;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const all = Object.values(B.bones);
  const st = { blinkT: -1, blinkAt: 1, t: 0, look: V(0, 1.5, 1), lookCur: V(0, 1.5, 1), glance: null, glanceAt: 3, fistR: 0, wristOff: null };
  // Ruhe-Basis der rechten Hand (Welt): Finger-Richtung, Handrücken-Normale
  const hp = n => bn(n).userData.head.clone();
  const handBasis = side => {
    const w = hp('wrist.' + side), m = hp('finger3-1.' + side), i = hp('finger2-1.' + side), l = hp('finger5-1.' + side);
    const x = m.clone().sub(w).normalize();
    let y = i.clone().sub(l).cross(x).normalize();       // Normale der Handfläche
    if (side === 'L') y.negate();
    const z = x.clone().cross(y).normalize(); y = z.clone().cross(x).normalize();
    return new THREE.Matrix4().makeBasis(x, y, z);
  };
  const restR = handBasis('R'), restRinv = restR.clone().invert();
  const restInv = { R: restRinv, L: handBasis('L').invert() };
  // Hand flach auflegen: Finger zeigen 'along', Handfläche zeigt nach 'palm' (Richtung Fläche)
  function orientHand(sd, along, palm) {
    const x = along.clone().normalize(); let y = palm.clone(); y.sub(x.clone().multiplyScalar(y.dot(x))).normalize();
    const z = x.clone().cross(y).normalize();
    const qW = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z).multiply(restInv[sd]));
    const w = bn('wrist.' + sd); const pq = w.parent.getWorldQuaternion(new THREE.Quaternion());
    w.quaternion.copy(pq.invert().multiply(qW)); w.updateWorldMatrix(false, true);
  }
  // Hand auf eine Fläche legen: Handballen kurz vor dem Ziel, Ellbogen nach außen/unten
  function place(sd, target, along, palm, gesture) {
    const sg = sd === 'L' ? 1 : -1;
    const sh = bn('upperarm01.' + sd).getWorldPosition(V());
    const al = along.clone().normalize();
    const wrist = target.clone().addScaledVector(al, -0.075).addScaledVector(palm, -0.022);
    H.limb('upperarm01.' + sd, 'lowerarm01.' + sd, 'wrist.' + sd, wrist, sh.clone().add(V(sg * 0.55, -0.45, -0.25)));
    orientHand(sd, al, palm);
    const c = { relax: [[0.18, 0.22, 0.15], 0.25], flat: [[0.06, 0.08, 0.05], 0.15], cup: [[0.75, 0.8, 0.5], 0.6] }[gesture || 'flat'];
    curl(sd, c[0], c[1]);
  }
  const fingerAxis = {};
  ['R', 'L'].forEach(sd => {
    const Mb = handBasis(sd); const e = Mb.elements; const yb = V(e[4], e[5], e[6]); // Handflächen-Normale
    for (let f = 1; f <= 5; f++) for (let k = 1; k <= 3; k++) {
      const b = bn(`finger${f}-${k}.${sd}`); if (!b) continue;
      const dir = b.userData.tail.clone().sub(b.userData.head).normalize();
      fingerAxis[b.name] = dir.clone().cross(yb).normalize();
    }
  });
  const curl = (sd, amts, thumb) => {
    for (let f = 1; f <= 5; f++) for (let k = 1; k <= 3; k++) {
      const b = bn(`finger${f}-${k}.${sd}`); if (!b) continue;
      const a = f === 1 ? -(thumb || 0) * [0.4, 0.5, 0.4][k - 1] : amts[k - 1];
      b.quaternion.setFromAxisAngle(fingerAxis[b.name], a);
    }
  };
  const fistCircle = () => {
    const a = bn('finger3-1.R').getWorldPosition(V()), b = bn('finger3-2.R').getWorldPosition(V()), c = bn('finger3-3.R').getWorldPosition(V());
    const tip = bn('finger3-3.R').userData.tail.clone().sub(bn('finger3-3.R').userData.head).applyMatrix4(bn('finger3-3.R').matrixWorld);
    const ab = b.clone().sub(a), ac = tip.clone().sub(a), n = ab.clone().cross(ac); const nn = n.lengthSq(); if (nn < 1e-12) return null;
    const off = n.clone().cross(ab).multiplyScalar(ac.lengthSq()).add(ac.clone().cross(n).multiplyScalar(ab.lengthSq())).multiplyScalar(1 / (2 * nn));
    return { c: a.clone().add(off), r: off.length() };
  };
  // Wichtige Punkte (Welt): Mund, Schritt, Brustwarzen
  const keyPoints = () => {
    const w = n => bn(n).getWorldPosition(V());
    const mouth = w('oris01').add(w('oris05')).multiplyScalar(0.5).add(V(0, 0, 0.006));
    const crotch = w('upperleg01.L').add(w('upperleg01.R')).multiplyScalar(0.5).add(V(0, -0.075, 0.035));
    const nip = side => { const b = bn('breast.' + side); const loc = b.userData.nipple ? b.userData.nipple.clone() : b.userData.tail.clone().sub(b.userData.head); return loc.applyMatrix4(b.matrixWorld); };
    const hd = bn('head'), hq = hd.getWorldQuaternion(new THREE.Quaternion());
    return { mouth, crotch, nipL: nip('L'), nipR: nip('R'), head: w('head'), headTop: V(0, 0.13, -0.03).applyQuaternion(hq).add(w('head')), hipL: w('pelvis.L').add(V(0.07, 0.02, 0)), hipR: w('pelvis.R').add(V(-0.07, 0.02, 0)) };
  };
  function legs(pose) {
    ['L', 'R'].forEach((sd, i) => {
      const sg = i ? -1 : 1;
      if (pose === 'ride') {
        bn('upperleg01.' + sd).rotation.set(-1.15, 0, sg * 0.62);
        bn('lowerleg01.' + sd).rotation.set(2.45, 0, 0);
        bn('foot.' + sd).rotation.set(-0.6, 0, 0);
      } else {
        bn('upperleg01.' + sd).rotation.set(pose === 'blow' ? -0.45 : -0.22, 0, sg * 0.08);
        bn('lowerleg01.' + sd).rotation.set(pose === 'blow' ? 2.1 : 1.85, 0, 0);
        bn('foot.' + sd).rotation.set(-0.5, 0, 0);
      }
    });
  }
  // Handgriff um eine Achse (rechte Hand)
  function gripR(g) {
    curl('R', [1.05, 1.25, 0.9], 1.7);
    const z = g.axis.clone();
    const upW = g.up ? g.up.clone() : V(-0.3, 1, 0); const y = upW.sub(z.clone().multiplyScalar(upW.dot(z))).normalize();
    const x = y.clone().cross(z).normalize();
    const qW = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z).multiply(restRinv));
    let wrist = st.wristOff ? g.point.clone().add(st.wristOff) : g.point.clone().add(V(-0.07, 0.03, 0));
    const pole = bn('upperarm01.R').getWorldPosition(V()).add(V(-0.45, -0.4, -0.3));
    for (let it = 0; it < 3; it++) {
      H.limb('upperarm01.R', 'lowerarm01.R', 'wrist.R', wrist, pole);
      const w = bn('wrist.R'); const pq = w.parent.getWorldQuaternion(new THREE.Quaternion());
      w.quaternion.copy(pq.invert().multiply(qW)); w.updateWorldMatrix(false, true);
      const fc = fistCircle(); if (!fc) break;
      st.fistR = fc.r;
      const corr = g.point.clone().sub(fc.c); corr.sub(z.clone().multiplyScalar(corr.dot(z)));
      wrist.add(corr);
    }
    st.wristOff = wrist.clone().sub(g.point);
  }
  // Freie Hand (L oder R) zu einem Punkt, Finger je nach Geste
  function reach(sd, target, gesture, approach) {
    const sg = sd === 'L' ? 1 : -1;
    const sh = bn('upperarm01.' + sd).getWorldPosition(V());
    const dir = (approach ? approach.clone() : target.clone().sub(sh)).normalize();
    const reachLen = gesture === 'pinch' ? 0.085 : gesture === 'flat' ? 0.06 : 0.055;
    const wrist = target.clone().addScaledVector(dir, -reachLen);
    H.limb('upperarm01.' + sd, 'lowerarm01.' + sd, 'wrist.' + sd, wrist, sh.clone().add(V(sg * 0.5, -0.5, -0.15)));
    // Hand zeigt mit den Fingern auf das Ziel
    const w = bn('wrist.' + sd); mhAim(THREE, w, bn('finger3-1.' + sd).userData.head.clone().sub(w.userData.head), target);
    const c = { relax: [[0.25, 0.3, 0.2], 0.2], cup: [[0.75, 0.8, 0.5], 0.6], pinch: [[0.35, 1.0, 0.9], 1.2], flat: [[0.05, 0.05, 0.05], 0.1], fist: [[1.1, 1.3, 0.9], 1.5] }[gesture] || [[0.25, 0.3, 0.2], 0.2];
    curl(sd, c[0], c[1]);
    if (gesture === 'pinch') { const b = bn(`finger2-1.${sd}`); if (b) b.quaternion.setFromAxisAngle(fingerAxis[b.name], 0.7); }
  }
  function frame(dt, s) {
    st.t += dt; const t = st.t;
    const pose = s.pose || 'hand';
    all.forEach(b => { b.quaternion.identity(); b.position.copy(b.userData.rest); });
    legs(pose);
    const p = s.p, ar = s.arousal || 0;
    const breath = Math.sin(t * Math.PI * 2 * ((s.bpm || 70) / 60) / 4.2);
    st.pv = st.pv === undefined ? p : st.pv; const vel = (p - st.pv) / Math.max(dt, 1e-3); st.pv = p;
    const vv = Math.max(-1, Math.min(1, vel * 0.3));
    // Blasen: der ganze Oberkörper beugt sich mit (Biegung b), Hüfte wiegt leicht, Schultern rollen
    const sway = Math.sin(t * 0.7), sway2 = Math.sin(t * 0.43 + 1);
    const setBlow = b => {
      bn('spine05').rotation.set(0.12 + 0.42 * b, 0.03 * sway2, 0.03 * sway);
      bn('spine04').rotation.set(0.06 + 0.24 * b + 0.03 * vv, -0.02 * sway2, -0.015 * sway);
      bn('spine03').rotation.set(0.03 + 0.14 * b + 0.012 * breath, 0, 0);
      bn('spine01').rotation.set(-0.1 - 0.1 * b, 0, 0);
      bn('neck01').rotation.set(-0.15 * b, 0, 0); bn('neck02').rotation.set(-0.12 * b, 0, 0);
      ['L', 'R'].forEach((sd, i) => { const sg = i ? -1 : 1; bn('clavicle.' + sd).rotation.set(0.04 * vv, 0, sg * (0.03 * b + 0.02 * vv)); });
    };
    if (pose === 'blow') {
      setBlow(st.bb === undefined ? 0.5 : st.bb);
    } else if (pose === 'ride') {
      // aufrecht, Becken kippt beim Auf und Ab, leichtes Hohlkreuz
      // Becken kippt (rollt) mit, der Oberkörper bleibt aufrecht und schwingt nur wenig nach
      const tilt = 0.22 * (p - 0.5);
      bn('root').rotation.set(tilt, 0, 0.02 * Math.sin(t * 0.9));
      bn('spine05').rotation.set(-0.08 - tilt * 0.85, 0.03 * Math.sin(t * 0.5), 0.02 * Math.sin(t * 0.9));
      bn('spine04').rotation.set(-0.05 - 0.04 * vv, 0, 0);
      bn('spine03').rotation.set(0.04 + 0.015 * breath * (1 + ar), 0, 0);
      bn('spine01').rotation.set(0.05, 0, 0);
    } else {
      bn('spine05').rotation.set((s.him ? 0.13 : 0.1) + 0.07 * (p - 0.5) + 0.02 * Math.sin(t * 0.6), 0.03 * Math.sin(t * 0.5) - 0.06 * (p - 0.5), 0.02 * Math.sin(t * 0.7));
      bn('spine04').rotation.set(0.02 * vv, -0.04 * (p - 0.5), 0);
      bn('spine03').rotation.set(0.05 + 0.012 * breath * (1 + ar), 0, 0);
      bn('spine01').rotation.set(-0.06, 0, 0);
    }
    B.root.updateMatrixWorld(true);
    // Platzierung
    const pen = s.pen;
    if (s.measure || !pen) {
      let minY = Infinity; ['lowerleg02.L', 'lowerleg02.R', 'foot.L', 'foot.R', 'toe1-1.L'].forEach(n => { const b = bn(n); if (b) minY = Math.min(minY, b.getWorldPosition(V()).y); });
      B.root.position.y -= minY - 0.05; B.root.position.x = 0; B.root.position.z = 0; B.root.updateMatrixWorld(true);
      if (s.measure) return keyPoints();
    } else if (pose === 'blow') {
      // Mund fährt am Schaft entlang: von der Spitze bis zur Tiefe je nach Position.
      // Die Bewegung kommt aus dem Oberkörper (Biegung), die Hüfte bleibt fast ruhig.
      const depth = 0.12 + 0.5 * p;
      const want = pen.base.clone().addScaledVector(pen.axis, pen.L * (1.0 - depth));
      const face = pen.axis.clone().negate();
      const aimHead = () => { const h = bn('head'); h.rotation.set(0, 0, 0); B.root.updateMatrixWorld(true); const hp = h.getWorldPosition(V()); mhAim(THREE, h, V(0, 0, 0.1), hp.clone().add(face.clone().add(V(0, -0.12, 0)))); };
      const mouthAt = b => { setBlow(b); B.root.updateMatrixWorld(true); aimHead(); return keyPoints().mouth; };
      if (!st.blowRoot || st.blowKey !== pen.base) {
        st.bb = 0.5; const m = mouthAt(0.5); B.root.position.add(want.clone().sub(m)); st.blowRoot = B.root.position.clone(); st.blowKey = pen.base;
      }
      B.root.position.copy(st.blowRoot);
      let b = st.bb;
      for (let it = 0; it < 3; it++) {
        const m0 = mouthAt(b), m1 = mouthAt(b + 0.04), d = m1.sub(m0).divideScalar(0.04);
        const db = want.clone().sub(m0).dot(d) / Math.max(1e-6, d.lengthSq());
        b = Math.max(-0.3, Math.min(1.4, b + db * 0.9));
      }
      st.bb = b;
      const m = mouthAt(b);
      B.root.position.add(want.clone().sub(m)); B.root.updateMatrixWorld(true);
      st.blowRoot.lerp(B.root.position, Math.min(1, dt * 0.3));
      st.headLocked = bn('head').quaternion.clone();
    } else if (pose === 'ride') {
      // Schritt sitzt auf dem Schaft: oben (p=1) nur die Spitze, unten ganz
      const depth = 0.25 + 0.62 * (1 - p);
      const want = pen.base.clone().addScaledVector(pen.axis, pen.L * (1 - depth) + 0.01);
      const kp = keyPoints();
      B.root.position.add(want.sub(kp.crotch)); B.root.updateMatrixWorld(true);
      // Knie und Füße bleiben auf dem Bett: nur Becken und Oberkörper bewegen sich
      if (!st.rideKnees || st.rideKey !== pen.base) {
        st.rideKey = pen.base; st.rideKnees = {};
        ['L', 'R'].forEach(sd => { st.rideKnees[sd] = { k: bn('lowerleg01.' + sd).getWorldPosition(V()), f: bn('foot.' + sd).getWorldPosition(V()) }; });
      }
      ['L', 'R'].forEach(sd => {
        const K = st.rideKnees[sd];
        mhAim(THREE, bn('upperleg01.' + sd), H.off('upperleg01.' + sd, 'lowerleg01.' + sd), K.k);
        mhAim(THREE, bn('lowerleg01.' + sd), H.off('lowerleg01.' + sd, 'foot.' + sd), K.f);
      });
      B.root.updateMatrixWorld(true);
    } else {
      let minY = Infinity; ['lowerleg02.L', 'lowerleg02.R', 'foot.L', 'foot.R', 'toe1-1.L'].forEach(n => { const b = bn(n); if (b) minY = Math.min(minY, b.getWorldPosition(V()).y); });
      B.root.position.y -= minY - 0.05; B.root.updateMatrixWorld(true);
    }
    const kp = keyPoints();
    // Rechte Hand
    if (pose === 'hand' && s.grip) gripR(s.grip);
    else if (pose === 'blow' && pen) gripR({ point: pen.base.clone().addScaledVector(pen.axis, pen.L * 0.2), axis: pen.axis });
    const him = s.him;
    // Flächen-Punkte: bei ihm (liegend: Bauch/Brust oben; stehend: Oberschenkel vorn), bei ihr (Oberschenkel oben)
    const ownThigh = sd => { const a = bn('upperleg01.' + sd).getWorldPosition(V()), k = bn('lowerleg01.' + sd).getWorldPosition(V()); return { p: a.lerp(k, 0.55).add(V(0, 0.075, 0)), along: k.clone().sub(bn('upperleg01.' + sd).getWorldPosition(V())).setY(0) }; };
    const rest = sd => {
      if (him && pose === 'ride') { const sg = sd === 'L' ? 1 : -1; const c = him.belly.clone().lerp(him.chest, 0.35); return place(sd, c.add(V(sg * 0.09, 0.105, 0)), V(-sg * 0.25, 0, 1), V(0, -1, 0), 'flat'); }
      if (him && pose === 'blow') { const th = (sd === 'L') === (him.thighL.x > him.thighR.x) ? him.thighL : him.thighR; return place(sd, th.clone().add(V(0, 0.02, -0.075)), V(0, 1, -0.15), V(0, 0, 1), 'relax'); }
      const o = ownThigh(sd); place(sd, o.p, o.along.lengthSq() > 1e-4 ? o.along : V(0, 0, 1), V(0, -1, 0), 'relax');
    };
    if (pose === 'hand' && s.grip) gripR(s.grip);
    else if (pose === 'blow' && pen) gripR({ point: pen.base.clone().addScaledVector(pen.axis, pen.L * (0.14 + 0.08 * p)), axis: pen.axis });
    else rest('R');
    // Linke Hand: je nach Handlung
    const act = s.hand2 || (pose === 'ride' ? (him ? 'rest' : 'stroke') : 'thigh');
    let tgt, ges = 'relax';
    let appr = null;
    if (act === 'balls' && s.balls) { tgt = s.balls.clone().add(V(0.0, -0.02, 0)); ges = 'cup'; tgt.y += 0.008 * Math.sin(t * 2.2); appr = V(-0.2, 0.25, 1); }
    else if (act === 'nipple') { tgt = kp.nipL.clone().add(V(0.004, 0.0, 0.012)); ges = 'pinch'; tgt.x += 0.003 * Math.sin(t * 3); appr = V(-0.35, 0.35, -1); }
    else if (act === 'stroke') { const a = t * 0.9; tgt = kp.nipL.clone().add(V(-0.02 + 0.05 * Math.sin(a), -0.03 - 0.07 * (0.5 + 0.5 * Math.sin(a * 0.7)), 0.01)); ges = 'flat'; appr = V(-0.3, -0.5, -1); }
    else if (act === 'slap' && pen) {
      const ph = (t % 1.4) / 1.4; // ausholen, zuschlagen, zurück
      const hit = pen.base.clone().add(V(0.16, -0.04, 0.06));
      const wind = hit.clone().add(V(0.06, 0.22, -0.12));
      const k = ph < 0.6 ? ph / 0.6 : ph < 0.7 ? 1 - (ph - 0.6) / 0.1 : (ph - 0.7) / 0.3 * 0.0;
      tgt = ph < 0.6 ? hit.clone().lerp(wind, Math.min(1, ph / 0.25)) : ph < 0.7 ? wind.clone().lerp(hit, (ph - 0.6) / 0.1) : hit.clone();
      ges = 'flat'; st.slapHit = ph >= 0.68 && ph < 0.72;
    }
    if (tgt) reach('L', tgt, ges, appr); else rest('L');
    // Kopf und Augen: Blick zu dir; beim Blasen bleibt der Kopf am Schaft, nur die Augen schauen hoch
    if (!(opts && opts.noGlance) && t > st.glanceAt) { st.glance = Math.random() < 0.3 ? V((Math.random() - 0.5) * 0.4, -0.18 - Math.random() * 0.17, 0) : null; st.glanceAt = t + (st.glance ? 0.8 + Math.random() * 0.7 : 4 + Math.random() * 6); }
    const want = s.cam.clone(); if (st.glance) want.add(st.glance);
    st.lookCur.lerp(want, Math.min(1, dt * 6));
    const hd = bn('head').getWorldPosition(V()).add(V(0, 0.08, 0.05));
    const dv = st.lookCur.clone().sub(hd);
    const yaw = Math.atan2(dv.x, dv.z), pitch = Math.atan2(dv.y, Math.hypot(dv.x, dv.z));
    const PS = opts && opts.pitchSign !== undefined ? opts.pitchSign : -1;
    const hk = pose === 'blow' ? 0.15 : 1;
    if (pose === 'blow' && st.headLocked) { bn('head').quaternion.copy(st.headLocked); bn('head').rotateZ(0.05 * Math.sin(t * 0.33)); }
    else ['neck01', 'neck02', 'head'].forEach((n, i) => bn(n).rotation.set(PS * pitch * [0.2, 0.25, 0.3][i] * hk + (pose === 'ride' ? 0.05 * Math.sin(t * 1.3) * ar : 0), yaw * [0.2, 0.25, 0.3][i] * hk, 0.04 * Math.sin(t * 0.33) * (i === 2)));
    B.root.updateMatrixWorld(true);
    ['eye.L', 'eye.R'].forEach(n => { const e = bn(n); const ep = e.getWorldPosition(V()); const d = st.lookCur.clone().sub(ep); const pq = e.parent.getWorldQuaternion(new THREE.Quaternion()).invert(); d.applyQuaternion(pq); e.rotation.set(Math.max(-0.45, Math.min(0.35, PS * Math.atan2(d.y, d.z))), Math.max(-0.5, Math.min(0.5, Math.atan2(d.x, d.z))), 0); });
    // Blinzeln, Mund
    if (st.blinkT < 0 && t > st.blinkAt) st.blinkT = 0;
    let bl = 0;
    if (st.blinkT >= 0) { st.blinkT += dt; bl = st.blinkT < 0.08 ? st.blinkT / 0.08 : st.blinkT < 0.2 ? 1 - (st.blinkT - 0.08) / 0.12 : 0; if (st.blinkT >= 0.2) { st.blinkT = -1; st.blinkAt = t + 2 + Math.random() * 4; } }
    const E = (n, v) => { if (B.expr) B.expr(n, Math.max(0, Math.min(1, v))); };
    E('blinkL', bl); E('blinkR', bl);
    const slit = 0.18 + 0.4 * ar + (pose === 'ride' ? 0.12 : 0);
    E('slitL', slit * (1 - bl)); E('slitR', slit * (1 - bl));
    const talkO = s.talking && pose !== 'blow' ? 0.12 + 0.5 * Math.abs(Math.sin(t * 13.1) * Math.sin(t * 7.7 + 1)) : 0;
    const mo = pose === 'blow' ? 0.75 : pose === 'ride' ? 0.06 + 0.25 * ar * (0.5 + 0.5 * Math.sin(t * 2)) : 0;
    E('open', talkO + mo + (s.mouthOpen || 0));
    E('part', 0.12 + 0.4 * ar);
    E('smile', pose === 'blow' ? 0 : s.talking ? 0.2 : 0.5 * (1 - ar * 0.6));
    E('browInL', 0.3 * ar); E('browInR', 0.3 * ar);
    E('purse', pose === 'blow' ? 0.45 : (s.purse || 0));
    bn('jaw').rotation.x = (opts && opts.jawSign || 1) * (talkO * 0.08 + (pose === 'blow' ? 0.2 : 0) + (s.mouthOpen || 0) * 0.18);
    B.root.updateMatrixWorld(true);
    st.kp = kp;
    return st;
  }
  return frame;
}
// ---------- Er (Ich-Figur): steht/kniet vor ihr oder liegt unter ihr ----------
// Kopf wird ausgeblendet (Kamera sitzt in seinen Augen). Becken sitzt an der Penis-Wurzel.
function mhManRig(THREE, B, opts) {
  const H = mhRigHelpers(THREE, B), bn = H.bn;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const all = Object.values(B.bones);
  // Schambein-Punkt (vorn, Mitte) im Raum des Wurzelknochens
  const P = B.P, rb = bn('root'), ul = bn('upperleg01.L').userData.head, ur = bn('upperleg01.R').userData.head;
  const hy = (ul.y + ur.y) / 2 + 0.035;
  let fz = -1e9; for (let v = 0; v < P.length / 3; v++) { const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; if (Math.abs(x) < 0.025 && Math.abs(y - hy) < 0.03 && z > fz) fz = z; }
  const pubLocal = V(0, hy, fz - 0.012).sub(rb.userData.head);
  const eyeLocal = bn('eye.L').userData.head.clone().add(bn('eye.R').userData.head).multiplyScalar(0.5).sub(bn('head').userData.head);
  const st = { t: 0 };
  const qq = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
  function frame(dt, s) {
    st.t += dt; const t = st.t;
    all.forEach(b => { b.quaternion.identity(); b.position.copy(b.userData.rest); b.scale.set(1, 1, 1); });
    const lie = s.pose === 'ride' || s.pose === 'blowLie' || s.pose === 'titsLie';
    const spread = s.pose === 'blowLie' || s.pose === 'titsLie' ? 1 : 0;
    // Atmen nach Puls und Erregung, kleine Eigenbewegung, Gewicht verlagern
    const ar = s.arousal || 0, bpm = s.bpm || 70;
    st.bph = (st.bph || 0) + dt * Math.PI * 2 * (bpm / 60) / (4.6 - 1.6 * ar);
    const breath = Math.sin(st.bph), bAmp = 0.012 + 0.02 * ar;
    const nzz = (a, b, o) => Math.sin(t * a + o) * 0.6 + Math.sin(t * b + o * 1.7) * 0.4;
    st.vv = (st.vv || 0) + ((s.vv || 0) - (st.vv || 0)) * Math.min(1, dt * 4);
    if (lie) {
      // auf dem Rücken, Kopf Richtung +Z, Oberkörper auf Kissen etwas erhöht
      B.root.quaternion.copy(qq(Math.PI / 2, 0, 0)).multiply(qq(0, Math.PI, 0));
      bn('spine05').rotation.set(0.04 - 0.04 * st.vv, 0, 0.015 * nzz(0.2, 0.31, 1)); bn('spine04').rotation.set(0.1, 0, 0); bn('spine03').rotation.set(0.1 + bAmp * breath, 0, 0); bn('spine02').rotation.set(0.08 + 0.5 * bAmp * breath, 0, 0);
      // Kopf aufs Kissen gestützt; schaut an sich herab, wenn sie unten ist
      const look = (spread ? 0.22 : 0) + 0.08 * ar + 0.03 * st.vv;
      bn('neck01').rotation.set(0.38 + look, 0.02 * nzz(0.17, 0.29, 2), 0); bn('neck02').rotation.set(0.32 + look * 0.8, 0, 0); bn('head').rotation.set(0.22 + look * 0.6, 0, 0);
      ['L', 'R'].forEach((sd, i) => {
        const sg = i ? -1 : 1;
        if (spread) { bn('upperleg01.' + sd).rotation.set(-0.32, 0, sg * 0.42); bn('lowerleg01.' + sd).rotation.set(0.62, 0, 0); bn('foot.' + sd).rotation.set(0.5, sg * 0.35, 0); }
        else { bn('upperleg01.' + sd).rotation.set(-0.06, 0, sg * 0.16); bn('lowerleg01.' + sd).rotation.set(0.12, 0, 0); bn('foot.' + sd).rotation.set(0.6, sg * 0.35, 0); }
      });
    } else if (s.kneel) {
      // kniet hinter ihr (von hinten), leicht über sie gebeugt, schaut auf ihren Rücken
      B.root.quaternion.copy(qq(0, Math.PI, 0));
      const ms = s.pose === 'mission' ? 1 : 0;   // zwischen ihren Beinen: weiter über sie gebeugt
      bn('spine05').rotation.set(0.1 + 0.07 * ms + 0.05 * st.vv, 0, 0.02 * nzz(0.19, 0.27, 3)); bn('spine04').rotation.set(0.05 + 0.06 * ms, 0, 0); bn('spine03').rotation.set(0.06 + 0.05 * ms + bAmp * breath, 0, 0);
      bn('neck01').rotation.set(0.45 + 0.05 * st.vv, 0.03 * nzz(0.15, 0.23, 1), 0); bn('neck02').rotation.set(0.4 + 0.03 * st.vv, 0, 0);
    } else {
      // aufrecht vor ihr, schaut zu ihr (Richtung -Z), leicht zurückgelehnt
      B.root.quaternion.copy(qq(0, Math.PI, 0));
      // stehend: Gewicht wandert langsam von Bein zu Bein, Oberkörper atmet und federt beim Hub etwas mit
      const cy = s.pose === 'carry' ? 1 : 0;   // trägt sie: lehnt sich gegen ihr Gewicht zurück
      bn('spine05').rotation.set(-0.06 - 0.2 * cy + 0.03 * st.vv, 0.02 * nzz(0.13, 0.21, 0), 0.025 * nzz(0.11, 0.19, 2)); bn('spine03').rotation.set(0.04 + bAmp * breath, 0, 0); bn('spine02').rotation.set(0.5 * bAmp * breath, 0, 0);
      bn('neck01').rotation.set(0.35 - 0.2 * cy + 0.035 * st.vv, 0.03 * nzz(0.17, 0.27, 4), 0.01 * nzz(0.2, 0.3, 5)); bn('neck02').rotation.set(0.3 - 0.15 * cy + 0.02 * st.vv, 0, 0);
    }
    B.root.updateMatrixWorld(true);
    // Becken an die Wurzel
    const pub = pubLocal.clone().applyMatrix4(rb.matrixWorld);
    B.root.position.add(s.base.clone().sub(pub)); B.root.updateMatrixWorld(true);
    // Beine: stehen auf dem Boden bzw. knien, wenn er zu groß ist
    if (!lie) ['L', 'R'].forEach((sd, i) => {
      const sg = i ? -1 : 1;
      const hip = bn('upperleg01.' + sd).getWorldPosition(V());
      const fl = s.floor === undefined ? -0.34 : s.floor;
      if (s.kneel) {
        // Knie unter der Hüfte auf der Matratze, Unterschenkel liegen nach hinten
        const sh = bn('foot.' + sd).userData.rest.length() || 0.42;
        // Knie eng (innen zwischen ihren Knien), Fuß gestreckt: Spann liegt auf, Zehen zeigen nach hinten
        // zwischen ihren Beinen (sie liegt): Knie weit, Becken tiefer - fast auf den Fersen
        const ms = s.pose === 'mission' ? 1 : 0, out = Math.sign(hip.x - s.base.x) || sg;
        const foot = V(hip.x - sg * 0.02 * (1 - ms) + out * 0.1 * ms, fl + 0.05, hip.z + sh * (0.92 - 0.2 * ms));
        H.limb('upperleg01.' + sd, 'lowerleg01.' + sd, 'foot.' + sd, foot, hip.clone().add(V(sg * 0.02 * (1 - ms) + out * 0.8 * ms, -0.5, -1.2)));
        const fb = bn('foot.' + sd); B.root.updateMatrixWorld(true);
        const kn = bn('lowerleg01.' + sd).getWorldPosition(V()), fp = fb.getWorldPosition(V());
        const dir = fp.clone().sub(kn).setY(0).normalize(), tgt = fp.clone().addScaledVector(dir, 0.14); tgt.y = Math.min(fp.y - 0.03, fl + 0.015);
        const toe = bn('toe3-1.' + sd) || bn('toe1-1.' + sd);
        if (toe) mhAim(THREE, fb, toe.userData.head.clone().sub(fb.userData.head), tgt);
      } else {
        // Titten im Knien: breiter stehen, Füße etwas zurück - deine Knie bleiben außen neben ihren Oberschenkeln
        const wide = s.pose === 'tits' ? 1 : 0;
        const foot = V(hip.x - sg * (0.04 + 0.11 * wide), fl + 0.09, hip.z + 0.06 + 0.1 * wide);
        H.limb('upperleg01.' + sd, 'lowerleg01.' + sd, 'foot.' + sd, foot, hip.clone().add(V(0, -0.4, -1)));
        const fb = bn('foot.' + sd); fb.updateWorldMatrix(true, false);
        const pq = fb.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
        fb.quaternion.copy(pq.multiply(B.root.quaternion));
      }
    });
    B.root.updateMatrixWorld(true);
    // Hände
    const handTo = (sd, tgt, palmDown) => {
      const sg = sd === 'L' ? 1 : -1;
      const sh = bn('upperarm01.' + sd).getWorldPosition(V());
      const pole = lie ? sh.clone().add(V(-sg * 0.6, -0.6, 0)) : sh.clone().add(V(-sg * 0.6, -0.3, 0.6));
      const wrist = tgt.clone().add(V(0, 0.03, 0)).addScaledVector(tgt.clone().sub(sh).normalize(), -0.07);
      H.limb('upperarm01.' + sd, 'lowerarm01.' + sd, 'wrist.' + sd, wrist, pole);
      const w = bn('wrist.' + sd); mhAim(THREE, w, bn('finger3-1.' + sd).userData.head.clone().sub(w.userData.head), tgt);
    };
    if (s.hands && s.hands.L && s.hands.R) {
      // nie über Kreuz greifen: jede Hand zum Ziel auf ihrer Seite
      const shL = bn('upperarm01.L').getWorldPosition(V()), shR = bn('upperarm01.R').getWorldPosition(V());
      if ((shL.x - shR.x) * (s.hands.L.x - s.hands.R.x) < 0) s.hands = Object.assign({}, s.hands, { L: s.hands.R, R: s.hands.L });
    }
    if (s.hands) { if (s.hands.L) handTo('L', s.hands.L); if (s.hands.R) handTo('R', s.hands.R); }
    B.root.updateMatrixWorld(true);
    const hands = Object.assign({}, s.hands || {});
    // freie Hände: stehend locker neben den Oberschenkeln, liegend neben dem Becken auf dem Laken
    ['L', 'R'].forEach(sd => {
      if (hands[sd]) return;
      const sgW = sd === 'L' ? 1 : -1;
      const side = V(sgW * 0.2, 0, 0).applyQuaternion(B.root.quaternion);
      const th = bn('upperleg02.' + sd).getWorldPosition(V());
      if (lie) { const sh = bn('upperarm01.' + sd).getWorldPosition(V()); const tg = sh.clone().lerp(th, 0.85).add(side.clone().multiplyScalar(1.1)); tg.y = th.y - 0.04; H.limb('upperarm01.' + sd, 'lowerarm01.' + sd, 'wrist.' + sd, tg, sh.clone().add(side.clone().multiplyScalar(3)).add(V(0, -0.2, 0))); }
      else { const tg = th.clone().add(side.clone().multiplyScalar(0.62)).add(V(0, 0.06, 0)).addScaledVector(V(0, 0, 1).applyQuaternion(B.root.quaternion), 0.04); const sh = bn('upperarm01.' + sd).getWorldPosition(V()); H.limb('upperarm01.' + sd, 'lowerarm01.' + sd, 'wrist.' + sd, tg, sh.clone().add(side.clone().multiplyScalar(1.5)).addScaledVector(V(0, 0, 1).applyQuaternion(B.root.quaternion), -0.6)); }
    });
    // Glätten: Arme, Hände, Rücken, Kopf laufen gefedert nach (Wechsel und Ellbogen-Sprünge werden weich)
    if (!st.q) st.q = {};
    const aS = 1 - Math.exp(-dt * 9), aF = 1 - Math.exp(-dt * 12);
    all.forEach(b => {
      const n = b.name || ''; if (!n || /^root$|upperleg|lowerleg|foot|toe/.test(n)) return;
      const a = /finger|metacarpal|wrist/.test(n) ? aF : aS;
      const q0 = st.q[n]; if (q0 && dt > 0) { q0.slerp(b.quaternion, a); b.quaternion.copy(q0); } else st.q[n] = b.quaternion.clone();
    });
    B.root.updateMatrixWorld(true);
    // Finger locker
    // Griff: je schneller es geht, desto fester greifen die Finger zu
    st.grip = (st.grip || 0) + (Math.min(1, Math.abs(st.vv) * 2.2 + 0.25 * ar) - (st.grip || 0)) * Math.min(1, dt * 3);
    for (const sd of ['L', 'R']) { const on = !!(s.hands && s.hands[sd]); for (let f = 2; f <= 5; f++) for (let k = 1; k <= 3; k++) { const b = bn(`finger${f}-${k}.${sd}`); if (b) b.rotation.set((on ? 0.36 + 0.22 * st.grip : 0.22) + f * 0.03 + 0.04 * Math.sin(t * 0.7 + f + (sd === 'L' ? 1 : 0)), k === 1 ? (sd === 'L' ? -1 : 1) * 0.22 * (f - 3.5) : 0, 0); } }   // Finger locker zusammen statt gespreizt
    B.root.updateMatrixWorld(true);
    const hd = bn('head');
    const eye = eyeLocal.clone().applyQuaternion(hd.getWorldQuaternion(new THREE.Quaternion())).add(hd.getWorldPosition(V()));
    const fwd = V(0, 0, 1).applyQuaternion(hd.getWorldQuaternion(new THREE.Quaternion()));
    // Kopf unsichtbar (Kamera sitzt darin)
    // Kamera sitzt im Kopf: einseitige Flächen werden von innen nicht gezeichnet, der Kopf stört also nicht
    if (s.hideHead) { hd.scale.setScalar(0.001); B.root.updateMatrixWorld(true); }
    return { eye: eye.addScaledVector(fwd, -0.02), fwd, neck: bn('neck01').getWorldPosition(V()), chest: bn('spine02').getWorldPosition(V()), belly: bn('spine04').getWorldPosition(V()), thighL: bn('upperleg02.L').getWorldPosition(V()), thighR: bn('upperleg02.R').getWorldPosition(V()), kneeL: bn('lowerleg01.L').getWorldPosition(V()), kneeR: bn('lowerleg01.R').getWorldPosition(V()) };
  }
  // ---------- Kontakt: Hand liegt flach auf ihrer Haut, Finger folgen der Rundung ----------
  // surf(p) liefert den nächsten Hautpunkt {p, n} (n zeigt aus ihr heraus).
  const palmI = {}, cw = {}, cq = {}, cr = {};
  frame.cw = cw;
  const palmInfo = sd => {
    if (palmI[sd]) return palmI[sd];
    const w = bn('wrist.' + sd), m = bn('finger3-1.' + sd);
    const u = m.userData.head.clone().sub(w.userData.head), fl = u.clone().normalize();
    const fd = m.userData.tail.clone().sub(m.userData.head).normalize();
    // Handflächen-Normale aus der Knöchellinie (Zeige- bis Kleinfinger) und der Handrichtung; Seite = Beugerichtung der Finger
    const kI0 = bn('finger2-1.' + sd).userData.head, kL0 = bn('finger5-1.' + sd).userData.head;
    const flex = V(1, 0, 0).cross(fd);
    const n = kI0.clone().sub(kL0).cross(fl); if (n.dot(flex) < 0) n.negate(); n.sub(fl.clone().multiplyScalar(n.dot(fl))).normalize();
    // Spreizrichtung: Zeigefinger weg vom kleinen Finger (sonst überkreuzen sie sich)
    const spreadSign = Math.sign(n.clone().cross(fl).dot(kI0.clone().sub(kL0))) || 1;
    return (palmI[sd] = { u, fl, n, spreadSign });
  };
  const segTip = b => { const c = b.children.find(x => x.isBone && x.userData && x.userData.head); const loc = c ? c.userData.head.clone().sub(b.userData.head) : b.userData.tail.clone().sub(b.userData.head); return { loc, w: loc.clone().applyMatrix4(b.matrixWorld) }; };
  // bei knapper Rechenzeit: Ergebnis des letzten Bildes wiederverwenden (Hand bleibt, wie sie lag)
  frame.contactReuse = tg => { if (!frame.lastQ) return; ['L', 'R'].forEach(sd => { if (!tg || !tg[sd] || !frame.lastQ[sd]) return; frame.lastQ[sd].forEach(([n, q]) => { const b = bn(n); if (b && q) b.quaternion.copy(q); }); }); B.root.updateMatrixWorld(true); };
  frame.contact = (tg, surf0, lie) => {
    const out = {};
    ['L', 'R'].forEach(sd => {
      // Abstand über der Haut (z. B. Haare auf dem Kopf): Fläche um lift nach außen versetzt
      const lift = (tg && tg.lift && tg.lift[sd]) || 0, sph = tg && tg.sphere && tg.sphere[sd];
      const surf = sph ? (p => { const d = p.clone().sub(sph.c); if (d.lengthSq() < 1e-8) d.set(0, 1, 0); d.normalize(); const sp = { p: sph.c.clone().addScaledVector(d, sph.r), n: d };
          // ragt ihre echte Haut (Ohr, Stirn, Wange) über die Kugel hinaus, gilt die Haut
          const q0 = surf0(p); if (q0 && q0.p.distanceTo(p) < 0.08 && q0.p.distanceTo(sph.c) > sph.r + 0.004 && q0.n.dot(d) > 0.2) return q0; return sp; })
        : lift ? (p => { const q = surf0(p); return q && Object.assign({}, q, { p: q.p.clone().addScaledVector(q.n, lift) }); }) : surf0;
      const T = tg && tg[sd]; if (!T) { cw[sd] = Math.max(0, (cw[sd] || 0) - (tg.dt || 0.03) * 4); if (!cw[sd]) Object.keys(cq).forEach(k => { if (k.includes('.' + sd + '|')) delete cq[k]; }); return; }
      let q = surf(T); if (!q || q.p.distanceTo(T) > 0.12) { cw[sd] = Math.max(0, (cw[sd] || 0) - (tg.dt || 0.03) * 4); return; }
      cw[sd] = Math.min(1, (cw[sd] || 0) + (tg.dt || 0.03) * 3.5);
      const names = ['upperarm01.' + sd, 'lowerarm01.' + sd, 'wrist.' + sd, 'metacarpal1.' + sd, 'metacarpal3.' + sd, 'metacarpal4.' + sd]; for (let fi = 1; fi <= 5; fi++) for (let k = 1; k <= 3; k++) names.push(`finger${fi}-${k}.${sd}`);
      const saved = names.map(n => bn(n) ? bn(n).quaternion.clone() : null);
      const sg = sd === 'L' ? 1 : -1, P = palmInfo(sd);
      const sh = bn('upperarm01.' + sd).getWorldPosition(V());
      // Reichweite: liegt der Punkt zu weit weg, rutscht die Hand auf der Haut Richtung Schulter (sonst steckte sie in ihr)
      const el = bn('lowerarm01.' + sd).getWorldPosition(V()), wr0 = bn('wrist.' + sd).getWorldPosition(V()), reach = sh.distanceTo(el) + el.distanceTo(wr0) + P.u.length() * 0.55;
      let Tq = T.clone();
      for (let it = 0; it < 4; it++) { const d = q.p.distanceTo(sh); if (d < reach * 0.94) break; Tq.addScaledVector(sh.clone().sub(Tq).normalize(), d - reach * 0.9); const q2 = surf(Tq); if (!q2) break; q = q2; }
      const nS = q.n.clone().normalize();
      // Fingerrichtung: Verlängerung des Arms, in die Hautebene gelegt
      let f = q.p.clone().sub(sh); f.sub(nS.clone().multiplyScalar(f.dot(nS))); if (f.lengthSq() < 1e-6) f = V(0, -1, 0).sub(nS.clone().multiplyScalar(-nS.y)); f.normalize();
      // Finger nicht gegen eine ansteigende Rundung richten (sonst stecken die Spitzen in ihr): Richtung auf der Haut drehen,
      // bis die Haut vor den Fingern nicht steigt - mit Vorliebe für die bisherige Richtung (kein Hin- und Herspringen)
      {
        const prevA = (frame.fyaw || {})[sd] || 0; let bestA = 0, bestC = 1e9;
        for (const ang of [0, -0.3, 0.3, -0.6, 0.6, -0.9, 0.9, -1.2, 1.2]) {
          const fa = f.clone().applyAxisAngle(nS, ang), qa = surf(q.p.clone().addScaledVector(fa, 0.07)), qb2 = surf(q.p.clone().addScaledVector(fa, 0.13)); if (!qa || !qb2) continue;
          const rise = Math.max(qa.p.clone().sub(q.p).dot(nS), qb2.p.clone().sub(q.p).dot(nS) * 0.8);
          const c = Math.max(0, rise - 0.004) * 45 + Math.abs(ang) * 0.35 + Math.abs(ang - prevA) * 0.25;
          if (c < bestC) { bestC = c; bestA = ang; }
        }
        const A0 = prevA + (bestA - prevA) * Math.min(1, (tg.dt || 0.03) * 6);
        (frame.fyaw = frame.fyaw || {})[sd] = A0; f.applyAxisAngle(nS, A0).normalize();
      }
      const pin = nS.clone().negate();
      const Ml = new THREE.Matrix4().makeBasis(P.fl, P.n, P.fl.clone().cross(P.n).normalize());
      const Mw = new THREE.Matrix4().makeBasis(f, pin, f.clone().cross(pin).normalize());
      const qw0 = new THREE.Quaternion().setFromRotationMatrix(Mw.multiply(Ml.transpose()));
      // Hand um die Fingerachse kippen, bis Zeige- und Kleinfingerknöchel gleich aufliegen (auf runden Stellen wie Po/Hüfte)
      const kI = bn('finger2-1.' + sd).userData.head.clone().sub(bn('wrist.' + sd).userData.head), kL = bn('finger5-1.' + sd).userData.head.clone().sub(bn('wrist.' + sd).userData.head);
      // Lage der Hand: kippen (Rolle um die Fingerachse) und neigen (Nicken um die Knöchellinie), bis
      // Knöchel, Handballen und die gestreckte Mittelfingerspitze bestmöglich auf der Haut liegen - auch in Mulden (Taille)
      const f3 = bn('finger3-3.' + sd), tipLoc = f3.userData.tail.clone().sub(bn('wrist.' + sd).userData.head), heelLoc = P.u.clone().multiplyScalar(0.1);
      const sideAx = f.clone().cross(pin).normalize();
      const cost = qx => {
        const c0 = P.u.clone().multiplyScalar(0.55).applyQuaternion(qx); const wP = q.p.clone().sub(c0).addScaledVector(nS, 0.013); let c = 0;
        const sdist = loc => { const pt = wP.clone().add(loc.clone().applyQuaternion(qx)); const qq = surf(pt); return qq ? pt.sub(qq.p).dot(qq.n) : 0.05; };
        [kI, kL].forEach(k => { const d = sdist(k) - 0.011; c += d < 0 ? -d * 4 : d; });
        const dh = sdist(heelLoc) - 0.012; c += dh < 0 ? -dh * 4 : dh * 0.6;
        const dt = sdist(tipLoc) - 0.008; c += dt < 0 ? -dt * 5 : dt * 0.25;
        return c;
      };
      cr[sd] = cr[sd] || { r: 0, p: 0 };
      const mk = (r, pch) => new THREE.Quaternion().setFromAxisAngle(sideAx, pch).multiply(new THREE.Quaternion().setFromAxisAngle(f, r)).multiply(qw0);
      let best = { r: cr[sd].r, p: cr[sd].p, c: 1e9 };
      [[0, 0], [0.06, 0], [-0.06, 0], [0, 0.1], [0, -0.1], [0, 0.22], [0, -0.22]].forEach(([dr, dp]) => { const r = Math.max(-0.25, Math.min(0.25, cr[sd].r + dr)), pch = Math.max(-0.6, Math.min(0.6, cr[sd].p + dp)); const c = cost(mk(r, pch)) + 0.004 * (Math.abs(r) + Math.abs(pch)); if (c < best.c) best = { r, p: pch, c }; });
      const kk = Math.min(1, (tg.dt || 0.03) * 10); cr[sd].r += (best.r - cr[sd].r) * kk; cr[sd].p += (best.p - cr[sd].p) * kk;
      if (frame.grid && sd === 'R') { frame.grid = []; for (let r = -0.6; r <= 0.61; r += 0.3) for (let pc = -0.4; pc <= 0.41; pc += 0.2) frame.grid.push([+r.toFixed(1), +pc.toFixed(1), +cost(mk(r, pc)).toFixed(3)]); frame.grid.push(['cur', +cr[sd].r.toFixed(2), +cr[sd].p.toFixed(2)]); }
      const qw = mk(cr[sd].r, cr[sd].p);
      const center = P.u.clone().multiplyScalar(0.55).applyQuaternion(qw);
      const wristP = q.p.clone().sub(center).addScaledVector(nS, 0.013);
      const outW = V(-sg, 0, 0).applyQuaternion(B.root.quaternion).setY(0).normalize();   // nach außen (seine Seite)
      const pole = lie ? sh.clone().addScaledVector(outW, 0.8).add(V(0, -0.05, 0)) : sh.clone().add(V(-sg * 0.6, -0.3, 0.6)).addScaledVector(nS, 0.3);
      const w = bn('wrist.' + sd);
      for (let it = 0; it < 3; it++) {
        H.limb('upperarm01.' + sd, 'lowerarm01.' + sd, 'wrist.' + sd, wristP, pole);
        const pq = w.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
        w.quaternion.copy(pq.multiply(qw)); bn('upperarm01.' + sd).updateWorldMatrix(false, true);
        // Handballen, Mitte und Knöchel prüfen: steckt etwas in ihr (z. B. an einer Falte), Hand herausschieben
        const wp = w.getWorldPosition(V()), pts = [0.12, 0.55, 1.0].map(k => wp.clone().add(P.u.clone().multiplyScalar(k).applyQuaternion(qw)).addScaledVector(nS, -0.013));
        const push = V(0, 0, 0); let worst = 0;
        pts.forEach(pt => { const qq = surf(pt); if (!qq) return; const dd = pt.clone().sub(qq.p).dot(qq.n); if (dd < -0.002) { push.addScaledVector(qq.n, -dd); worst = Math.max(worst, -dd); } });
        if (worst < 0.002) break;
        wristP.add(push.normalize().multiplyScalar(worst));
      }
      // Handgelenk nicht unnatürlich abknicken: zuerst den Ellbogen so stellen, dass der Unterarm zur Hand passt,
      // reicht das nicht, hebt sich der Handballen (Hand kippt über die Knöchel), bis höchstens ~50° bleiben
      {
        const lim = 0.87, axSW = wristP.clone().sub(sh).normalize();
        const bendFor = qx => { const el2 = bn('lowerarm01.' + sd).getWorldPosition(V()), wp2 = w.getWorldPosition(V()); return wp2.clone().sub(el2).normalize().angleTo(P.fl.clone().applyQuaternion(qx)); };
        const solve = (pl, qx, wpX) => { H.limb('upperarm01.' + sd, 'lowerarm01.' + sd, 'wrist.' + sd, wpX, pl); const pq = w.parent.getWorldQuaternion(new THREE.Quaternion()).invert(); w.quaternion.copy(pq.multiply(qx)); bn('upperarm01.' + sd).updateWorldMatrix(false, true); };
        // Unterarm/Ellbogen dürfen nicht durch sie gehen (z. B. beim Reiten an ihrem Oberschenkel vorbei)
        const armIn = () => { const el2 = bn('lowerarm01.' + sd).getWorldPosition(V()), wp2 = w.getWorldPosition(V()); let s2 = 0; [el2, el2.clone().lerp(wp2, 0.5), el2.clone().lerp(wp2, 0.8)].forEach(pt => { const qq = surf0(pt); if (qq && qq.p.distanceTo(pt) < 0.15) s2 += Math.max(0, 0.01 - pt.clone().sub(qq.p).dot(qq.n)); }); return s2; };
        // Ellbogenrichtung mit Trägheit: bevorzugt die bisherige Richtung und dreht nur schrittweise dorthin
        // (vorher sprang der Unterarm bis ~90° pro Bild zwischen zwei gleich guten Lösungen)
        const pA = (frame.poleA = frame.poleA || {}), prevA = pA[sd] == null ? 0 : pA[sd], plAt = a => sh.clone().add(pole.clone().sub(sh).applyAxisAngle(axSW, a));
        let bestA = prevA, bestC = 1e9;
        for (const a of [prevA, 0, -0.6, 0.6, -1.2, 1.2, -1.8, 1.8]) { solve(plAt(a), qw, wristP); const c = bendFor(qw) + armIn() * 40 + Math.abs(a - prevA) * 0.05; if (c < bestC - 0.01) { bestC = c; bestA = a; } }
        const A1 = prevA + (bestA - prevA) * Math.min(1, (tg.dt || 0.03) * 9);   // in wenigen Bildern hingleiten statt springen
        pA[sd] = A1; const bestPole = plAt(A1);
        solve(bestPole, qw, wristP); const bestB = bendFor(qw);
        if (bestB > lim) {
          const K0 = wristP.clone().add(P.u.clone().applyQuaternion(qw)), sideA = P.fl.clone().applyQuaternion(qw).cross(nS).normalize();
          let done = false;
          for (const sgn of [1, -1]) {
            if (done) break;
            for (let phi = 0.1; phi <= 0.4; phi += 0.1) {   // höchstens ~23° Handballen anheben, sonst tauchen die Finger in sie ein (Kralle)
              const qx = new THREE.Quaternion().setFromAxisAngle(sideA, sgn * phi).multiply(qw), wp = K0.clone().sub(P.u.clone().applyQuaternion(qx));
              if (wp.clone().sub(wristP).dot(nS) < 0) break;   // nur anheben, nie in sie hinein
              solve(bestPole, qx, wp);
              if (bendFor(qx) <= lim || phi > 0.35) { qw.copy(qx); wristP.copy(wp); done = true; break; }
            }
          }
          solve(bestPole, qw, wristP);
        }
      }
      // Hohlhand: Mittelhandknochen von Zeige-, Ring- und Kleinfinger wölben sich, bis ihre Knöchel aufliegen (runde Stellen)
      [['metacarpal1.' + sd, 'finger2-1.' + sd], ['metacarpal3.' + sd, 'finger4-1.' + sd], ['metacarpal4.' + sd, 'finger5-1.' + sd]].forEach(([mn, kn]) => {
        const mc = bn(mn), kb = bn(kn); if (!mc || !kb) return;
        const dAt = a => { mc.quaternion.setFromAxisAngle(P.fl, a); mc.updateWorldMatrix(false, true); const pt = kb.getWorldPosition(V()), qq = surf(pt); return qq ? pt.sub(qq.p).dot(qq.n) - 0.011 : 0; };
        let bestA = 0, bestE = 1e9;
        for (let a = -0.6; a <= 0.61; a += 0.2) { const e = dAt(a), err = e < 0 ? -e * 3 : e; if (err < bestE) { bestE = err; bestA = a; } }
        for (const da of [-0.1, 0.1, -0.05, 0.05]) { const e = dAt(bestA + da), err = e < 0 ? -e * 3 : e; if (err < bestE) { bestE = err; bestA += da; } }
        mc.quaternion.setFromAxisAngle(P.fl, bestA); mc.updateWorldMatrix(false, true);
      });
      // Finger folgen der Krümmung der Haut: Neigung der Hautnormale vom Knöchel bis vor die Fingerspitze,
      // verteilt auf die drei Glieder - nur in Beugerichtung, nie seitlich, kein Überstrecken.
      for (let fi = 2; fi <= 5; fi++) {
        const b1 = bn(`finger${fi}-1.${sd}`), b2 = bn(`finger${fi}-2.${sd}`), b3 = bn(`finger${fi}-3.${sd}`); if (!b1 || !b2 || !b3) continue;
        // Spreizen um die Handflächen-Normale (bleibt in der Handebene), Beugen um die Querachse
        const spread = -(fi - 3.3) * 0.025 * P.spreadSign, X = V(1, 0, 0), ang = {};
        const setF = (b, a, spr) => { ang[b.name] = a; b.quaternion.setFromAxisAngle(P.n, spr || 0).multiply(new THREE.Quaternion().setFromAxisAngle(X, a)); };
        setF(b1, 0.06, spread); setF(b2, 0.06); setF(b3, 0.06); b1.updateWorldMatrix(true, true);
        const A = b1.getWorldPosition(V()), tipW = segTip(b3).w, Lf = tipW.distanceTo(A);
        const dirF = tipW.clone().sub(A).normalize();
        const qbP = A.clone().addScaledVector(dirF, Lf * 0.9), qa = surf(A), qb = surf(qbP); if (!qa || !qb || qb.p.distanceTo(qbP) > 0.05) { setF(b1, 0.35, spread); setF(b2, 0.45); setF(b3, 0.3); b1.updateWorldMatrix(false, true); continue; }   // über den Rand hinaus: locker gebeugt statt steif gestreckt
        let th = qa.n.angleTo(qb.n); const convex = qb.n.dot(dirF) > qa.n.dot(dirF); th = convex ? th : -th;
        const dTip = tipW.clone().sub(qb.p).dot(qb.n) - 0.009; th += Math.atan2(dTip, Lf) * 1.6;
        const a1 = Math.max(-0.42, Math.min(0.85, 0.06 + 0.42 * th)), a2 = Math.max(0.03, Math.min(0.95, 0.06 + 0.34 * th)), a3 = Math.max(0.03, Math.min(0.8, 0.05 + 0.24 * th));
        setF(b1, a1, spread); setF(b2, a2); setF(b3, a3); b1.updateWorldMatrix(false, true);
        [[b1, -0.5, spread], [b2, -0.28, 0], [b3, -0.25, 0]].forEach(([b, lo, spr]) => {
          for (let it = 0; it < 12; it++) { b.updateWorldMatrix(false, true); const tw = segTip(b).w, qq = surf(tw); const dd = qq ? tw.clone().sub(qq.p).dot(qq.n) : 9; if (fi === 2 && sd === (frame.dbgSd || 'R')) (frame.dbg = frame.dbg || []).push([b.name, it, +ang[b.name].toFixed(2), +(dd * 1000).toFixed(1)]); if (!qq || dd >= 0.007 || ang[b.name] <= lo) break; setF(b, Math.max(lo, ang[b.name] - 0.07), spr); }
          b.updateWorldMatrix(false, true);
        });
        // steckt eine Spitze trotzdem noch in ihr (Hand seitlich gekippt, Beugen hilft dann nicht): Glied direkt aus der Haut herausdrehen
        [b1, b2, b3].forEach(b => {
          let tot = 0;
          for (let it = 0; it < 5 && tot < 0.42; it++) {
            b.updateWorldMatrix(false, true);
            const J = b.getWorldPosition(V()), tw = segTip(b).w, qq = surf(tw); if (!qq) break;
            const dd = tw.clone().sub(qq.p).dot(qq.n); if (dd >= -0.002 || -dd < 0.7 * tw.distanceTo(qq.p)) break;
            const dir = tw.clone().sub(J), L0 = dir.length(); if (L0 < 1e-4) break;
            // nur um die Beugeachse des Glieds drehen (sonst fächern die Finger seitlich auf)
            const ang = Math.min(0.42 - tot, (0.002 - dd) / L0); tot += ang;
            const q0 = b.quaternion.clone();
            const tryA = s2 => { b.quaternion.copy(q0).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), s2 * ang)); b.updateWorldMatrix(false, true); const t2 = segTip(b).w, q2 = surf(t2); return q2 ? t2.clone().sub(q2.p).dot(q2.n) : -9; };
            const dp = tryA(1), dm = tryA(-1); if (Math.max(dp, dm) <= dd) { b.quaternion.copy(q0); break; } tryA(dp >= dm ? 1 : -1);
          }
          b.updateWorldMatrix(false, true);
        });
      }
      // Daumen: locker leicht abgespreizt und gebeugt (liegt seitlich an, steht nicht ab)
      for (let k = 1; k <= 3; k++) {
        const b = bn(`finger1-${k}.${sd}`); if (!b) continue;
        b.updateWorldMatrix(true, false);
        const st0 = segTip(b);
        // Ziel: neben dem Zeigefinger auf der Haut, in Fingerrichtung - nicht der nächste Hautpunkt (der lag oft hinter dem Daumen, dann stand er hoch)
        const wq = bn('wrist.' + sd).getWorldPosition(V()), k2 = bn('finger2-1.' + sd).getWorldPosition(V()), k5 = bn('finger5-1.' + sd).getWorldPosition(V());
        const fdir = k2.clone().lerp(k5, 0.5).sub(wq).normalize(), side = k2.clone().sub(k5).normalize();
        const guess = st0.w.clone().lerp(wq.clone().addScaledVector(fdir, 0.05 + 0.025 * k).addScaledVector(side, 0.035), 0.6);
        const q2 = surf(guess); const off = !q2 || q2.p.distanceTo(guess) > 0.04;   // über den Rand: Daumen legt sich an den Zeigefinger statt abzustehen
        const want = off ? wq.clone().addScaledVector(fdir, 0.05 + 0.025 * k).addScaledVector(side, 0.02).addScaledVector(fdir.clone().cross(side).normalize(), (sd === 'L' ? 1 : -1) * 0.012) : q2.p.clone().addScaledVector(q2.n, 0.011), J = b.getWorldPosition(V());
        // höchstens ~26° pro Glied von der lockeren Haltung weg (sonst steht der Daumen an Mulden wie der Taille weit ab)
        const cur = st0.w.clone().sub(J).normalize(); let dW = want.sub(J).normalize(); const angD = cur.angleTo(dW);
        const lim = off ? 1.1 : 0.45; if (angD > lim) { const ax = cur.clone().cross(dW); if (ax.lengthSq() > 1e-8) dW = cur.clone().applyAxisAngle(ax.normalize(), lim); }
        if (angD > 1e-3) mhAim(THREE, b, st0.loc, J.clone().add(dW.multiplyScalar(st0.loc.length())));
        b.updateWorldMatrix(false, true);
      }
      B.root.updateMatrixWorld(true);
      // zeitlich glätten: Finger zittern nicht, wenn der nächste Hautpunkt springt
      const aA = 1 - Math.exp(-(tg.dt || 0.03) * 32), aFi = 1 - Math.exp(-(tg.dt || 0.03) * 24);
      const raw = names.map(n => bn(n) ? bn(n).quaternion.clone() : null);
      names.forEach(n => { const b = bn(n); if (!b) return; const k = n + '|c'; if (cq[k]) { cq[k].slerp(b.quaternion, /finger/.test(n) ? aFi : aA); b.quaternion.copy(cq[k]); } else cq[k] = b.quaternion.clone(); });
      B.root.updateMatrixWorld(true);
      // bewegt sie sich schnell (Stoß), darf die Glättung die Hand nicht in sie hineinziehen: dann ungeglättet
      {
        const chk = []; const wq = w.getWorldQuaternion(new THREE.Quaternion()), wp = w.getWorldPosition(V());
        [0.12, 0.55, 1.0].forEach(k => chk.push(wp.clone().add(P.u.clone().multiplyScalar(k).applyQuaternion(wq))));
        for (let fi = 1; fi <= 5; fi++) { const b3 = bn(`finger${fi}-3.${sd}`); if (b3) chk.push(segTip(b3).w); }
        let inside = false; for (const pt of chk) { const qq = surf(pt); if (qq && pt.clone().sub(qq.p).dot(qq.n) < -0.006) { inside = true; break; } }
        if (inside) { names.forEach((n, i) => { const b = bn(n); if (b && raw[i]) { b.quaternion.copy(raw[i]); cq[n + '|c'] = raw[i].clone(); } }); B.root.updateMatrixWorld(true); }
      }
      // weich ein- und ausblenden (kein Schnappen, wenn die Hand die Haut erreicht oder verlässt)
      const wgt = cw[sd] * cw[sd] * (3 - 2 * cw[sd]);
      if (wgt < 0.999) names.forEach((n, i) => { const b = bn(n); if (b && saved[i]) b.quaternion.copy(saved[i].slerp(b.quaternion, wgt)); });
      frame.lastQ = frame.lastQ || {}; frame.lastQ[sd] = names.map(n => [n, bn(n) ? bn(n).quaternion.clone() : null]);
      out[sd] = q.p;
    });
    B.root.updateMatrixWorld(true);
    return out;
  };
  return frame;
}

return { mhLoadKit, mhWeights, mhElfEars, mhBuild, mhJiggle, mhAim, mhRigHelpers, mhPenis, mhHair, mhRig, mhManRig };
})();

const AVK = { pose: 'hand', poseMode: 'auto', hand2: null, hand2Until: 0, poseAt: 0, pen3: null, K: null, B: null, rig: null, jig: null, hair: null, pen: null, figId: null, base: null, on: false, lights: null, spec: null, build: 0, frames: 0 };
const AVK_KIT_VER = 'mhk4';
async function avkKit() {
  if (AVK.K) return AVK.K;
  let blob = null, old = null;
  try { const r = await avGet('__kit'); if (r && r.blob) { if (r.ver === AVK_KIT_VER) blob = r.blob; else old = r.blob; } } catch (e) { quietErr(e); }
  if (!blob) {
    const res = await fetch('koerper.bin', { cache: 'no-cache' }).catch(() => null);
    if (!res || !res.ok) { if (!old) throw new Error('nokit'); blob = old; avkLog('alter Körper-Baukasten (ohne deinen Körper) - neue koerper.bin hochladen'); }
    else blob = await res.blob();
    try { await avPut('__kit', { ver: AVK_KIT_VER, blob, name: 'Körper-Baukasten' }); } catch (e) { quietErr(e); }
  }
  const url = URL.createObjectURL(blob);
  try { AVK.K = await MH.mhLoadKit(url); } finally { URL.revokeObjectURL(url); }
  return AVK.K;
}
// Phantombild -> Regler
const AVK_HAIR = { 'platinum blonde': '#e8dcc0', 'golden blonde': '#d4b884', 'dark blonde': '#a68a62', 'light brown hair': '#7a5536', 'chestnut brown hair': '#5a321e', 'black hair': '#141010', 'auburn hair': '#6e3220', 'fiery red hair': '#9a3a20', 'silver hair': '#c8c8cc' };
const AVK_SKIN = { 'pale porcelain skin': '#f4d9cc', 'fair skin': '#eec3ab', 'olive skin': '#c99a72', 'sun-tanned skin': '#c98c66', 'brown skin': '#94603f', 'dark skin': '#5e3a28' };
const AVK_EYES = { 'blue eyes': '#3f78b8', 'grey-blue eyes': '#6c8aa0', 'green eyes': '#4c8a4a', 'hazel eyes': '#8a6a32', 'light brown eyes': '#8a5a2e', 'dark brown eyes': '#3a2414' };
function avkFromPhantom(v) {
  const ph = (v && v.phantom) || {};
  const txt = ((v && v.appearance) || '').toLowerCase();
  const has = (k, re) => (ph[k] && re.test(ph[k])) || (!ph[k] && re.test(txt));
  // Grundwerte für ein ebenmäßiges, attraktives Gesicht; das Phantombild verschiebt davon aus
  const p = { smileRest: 0.2, ideal: 0.85, older: 0.08, noseW: -0.3, noseH: -0.15, noseUp: 0.2, eyes: 0.25, cheek: 0.4, jawNarrow: 0.45, chinW: -0.2, browUp: 0.3, browAngleUp: 0.25, firm: 0.2, waist: -0.2 };
  const look = {}, hair = { length: 0.45 };
  // Körper
  const body = ph.body || '';
  if (/slim|slender/.test(body) || /schlank|zierlich/.test(txt)) { p.weight = -0.35; p.waist = -0.25; }
  if (/athletic|toned|muscular/.test(body) || /sportlich|trainiert/.test(txt)) { p.muscle = /muscular/.test(body) ? 0.6 : 0.3; p.weight = (p.weight || 0) - 0.1; }
  if (/curvy|hourglass/.test(body) || /kurvig|sanduhr/.test(txt)) { p.hips = 0.4; p.waist = -0.35; p.butt = 0.4; }
  if (/voluptuous/.test(body) || /üppig/.test(txt)) { p.weight = 0.2; p.cup = 0.5; }
  if (/soft thick/.test(body) || /mollig|kräftig/.test(txt)) { p.weight = 0.55; p.butt = 0.5; p.hips = 0.4; }
  const br = ph.breasts || (/sehr große brüste|riesige/.test(txt) ? 'very large' : /große brüste|großbusig/.test(txt) ? 'large' : /kleine brüste/.test(txt) ? 'small' : '');
  p.cup = /very large/.test(br) ? 0.95 : /large/.test(br) ? 0.6 : /small/.test(br) ? -0.2 : /medium/.test(br) ? 0.25 : (p.cup || 0.25);
  const bs = ph.breastShape || '';
  p.firm = /perky/.test(bs) ? 0.55 : /teardrop/.test(bs) ? -0.2 : /round full/.test(bs) ? 0.3 : 0.2;
  const hp = ph.hips || ''; if (hp) p.hips = /very wide/.test(hp) ? 0.8 : /wide/.test(hp) ? 0.5 : /narrow/.test(hp) ? -0.35 : (p.hips || 0.1);
  const bt = ph.butt || ''; if (bt) p.butt = /bubble/.test(bt) ? 0.9 : /big/.test(bt) ? 0.7 : /round/.test(bt) ? 0.35 : -0.1;
  const ht = ph.height || ''; p.height = /very tall/.test(ht) ? 0.7 : /tall/.test(ht) ? 0.4 : /petite/.test(ht) ? -0.4 : 0;
  // Gesicht
  const fc = ph.face || ''; p.face = /round/.test(fc) ? 'round' : /heart/.test(fc) ? 'invertedtriangular' : /square/.test(fc) ? 'square' : 'oval'; p.faceAmt = 0.5;
  if (/high cheekbones/.test(fc)) p.cheek = 0.7;
  const lp = ph.lips || ''; const lv = /very full/.test(lp) ? 0.65 : /full/.test(lp) ? 0.4 : /thin/.test(lp) ? -0.25 : 0.25; p.lipUp = lv * 0.9; p.lipLow = lv;
  const ns = ph.nose || ''; if (/button/.test(ns)) { p.noseW = -0.2; p.noseH = -0.3; p.noseUp = 0.4; } else if (/wide/.test(ns)) p.noseW = 0.5; else if (/narrow/.test(ns)) p.noseW = -0.3;
  if (/large round/.test(ph.eyes || '')) p.eyes = 0.45;
  // Haut und Herkunft (nur leicht, prägt Gesichtszüge)
  const sk = ph.skin || (/dunkle haut|schwarze haut/.test(txt) ? 'dark skin' : /braune haut/.test(txt) ? 'brown skin' : /gebräunt/.test(txt) ? 'sun-tanned skin' : /olive/.test(txt) ? 'olive skin' : /blass|porzellan/.test(txt) ? 'pale porcelain skin' : 'fair skin');
  look.skin = AVK_SKIN[sk] || '#eec3ab';
  if (/dark|brown skin/.test(sk)) p.race = { african: 0.75, caucasian: 0.25, asian: 0 };
  else if (/asiat/.test(txt)) p.race = { asian: 0.8, caucasian: 0.2, african: 0 };
  else p.race = { caucasian: 0.75, african: 0.1, asian: 0.15 };
  const dark = /dark|brown skin/.test(sk);
  look.nipples = dark ? '#3e2218' : /olive|tanned/.test(sk) ? '#7a4632' : '#b06a5c';
  look.lips = dark ? '#5a2e2c' : '#b0606a';
  look.iris = AVK_EYES[ph.eyeColor] || (/blaue augen|blue/.test(txt) ? '#3f78b8' : /grüne augen/.test(txt) ? '#4c8a4a' : '#5a3a1e');
  // Haare
  const hc = ph.hairColor || (/platin/.test(txt) ? 'platinum blonde' : /blond/.test(txt) ? 'golden blonde' : /schwarz/.test(txt) ? 'black hair' : /rot/.test(txt) ? 'fiery red hair' : /kastanie|brünett|braun/.test(txt) ? 'chestnut brown hair' : 'chestnut brown hair');
  hair.color = AVK_HAIR[hc] || '#5a321e';
  look.brows = new (AV.T.Color)(hair.color).multiplyScalar(/blonde|silver/.test(hc) ? 0.7 : 0.85).getStyle();
  if (/blonde|silver/.test(hc)) look.brows = '#8a6a44';
  const hs = ph.hair || (/kurz|pixie/.test(txt) ? 'pixie cut' : /bob/.test(txt) ? 'bob haircut' : /schulterlang/.test(txt) ? 'shoulder-length hair' : 'long straight hair');
  if (/pixie/.test(hs)) hair.style = 'pixie'; else if (/bob/.test(hs)) hair.style = 'bob'; else if (/shoulder/.test(hs)) hair.length = 0.28; else hair.length = 0.46;
  if (/wavy/.test(hs)) hair.wave = 0.6; if (/curly/.test(hs)) hair.wave = 1;
  if (/pony|fringe|bangs/.test(txt)) hair.bangs = true;
  if (ph.marks && /freckles/.test(ph.marks) || /sommersprossen/.test(txt)) look.freckles = true;
  // Elfen: spitze Ohren (aus dem Phantombild, der Beschreibung oder der Art der Figur)
  const spec = [ph.ears, ph.species, ph.race, v && v.species, v && v.description, v && v.personality].filter(Boolean).join(' ').toLowerCase() + ' ' + txt;
  if (/pointed ears|elf ears|\b(?!elfenbein)(elf|elfe|elfin|elfen|elven|elvish|elbin|elbe|elben)\w*|spitze ohren|spitzohr/.test(spec)) p.elfEars = 1;
  return { params: p, look, hair };
}
// Erwachsen bleibt erwachsen: harte Grenzen für alle Regler
function avkClamp(p) {
  const c = (x, a, b) => Math.max(a, Math.min(b, +x || 0));
  const q = Object.assign({}, p);
  ['weight', 'muscle', 'height', 'firm', 'butt', 'hips', 'waist', 'lipUp', 'lipLow', 'noseW', 'noseH', 'cheek', 'eyes', 'jawNarrow', 'chinW', 'browUp', 'browAngleUp', 'noseUp'].forEach(k => { if (q[k] !== undefined) q[k] = c(q[k], -1, 1); });
  q.cup = c(q.cup === undefined ? 0.25 : q.cup, -0.3, 1);
  q.height = c(q.height, -0.5, 1);
  q.eyes = c(q.eyes, -0.6, 0.5);
  q.ideal = c(q.ideal === undefined ? 0.6 : q.ideal, 0.4, 1);
  q.older = c(q.older === undefined ? 0.08 : q.older, 0.04, 0.45);
  if (q.elfEars !== undefined) q.elfEars = c(q.elfEars, 0, 1);
  return q;
}
function avkStore() { try { return JSON.parse(localStorage.getItem('companion_body3d') || '{}'); } catch (e) { return {}; } }
function avkSpec(figId) {
  const f = getFigure(figId), v = f && latestVersion(f);
  const auto = avkFromPhantom(v);
  const o = avkStore()[figId] || {};
  return { params: avkClamp(Object.assign({}, auto.params, o.params || {})), look: Object.assign({}, auto.look, o.look || {}), hair: Object.assign({}, auto.hair, o.hair || {}) };
}
function avkSetOverride(figId, part, key, val) {
  const S = avkStore(); S[figId] = S[figId] || {}; S[figId][part] = S[figId][part] || {}; S[figId][part][key] = val;
  safeSet('companion_body3d', JSON.stringify(S));
}
// Dein Penis aus deinem Profil (Phantombild Intimbereich / Beschreibung)
function avkPenisSpec() {
  const me = typeof archiveMeFigure === 'function' ? archiveMeFigure() : null;
  const c = me ? latestVersion(me) : null;
  const f = {};   // keine Intim-Beschreibung mehr (2.54) - nur noch die Regler unter ⚙
  const txt = '';
  const o = {};
  const cm = txt.match(/(\d{2}(?:[.,]\d)?)\s*cm/);
  o.length = cm ? Math.max(0.09, Math.min(0.24, parseFloat(cm[1].replace(',', '.')) / 100)) : ({ 'small penis': 0.12, 'average-sized penis': 0.145, 'above-average penis': 0.165, 'large penis': 0.185, 'very large penis': 0.205 }[f.length] || (/very large|huge/.test(txt) ? 0.205 : /large|big/.test(txt) ? 0.185 : /above/.test(txt) ? 0.165 : /small/.test(txt) ? 0.12 : 0.155));
  o.girth = { 'slim shaft': 0.105, 'average girth': 0.12, 'thick shaft': 0.135, 'very thick shaft': 0.15 }[f.girth] || (/very thick/.test(txt) ? 0.15 : /thick/.test(txt) ? 0.135 : /slim|thin/.test(txt) ? 0.105 : 0.122);
  const sh = f.shape || txt;
  o.curve = /upward/.test(sh) ? 0.12 : /downward/.test(sh) ? -0.08 : 0.03;
  o.side = /to the left/.test(sh) ? 0.08 : /to the right/.test(sh) ? -0.08 : 0;
  o.circ = /uncircumcised|foreskin/.test(f.cut || txt) ? false : /circumcised/.test(f.cut || txt) ? true : true;
  o.glansSize = /mushroom/.test(f.glans || txt) ? 1.2 : /large/.test(f.glans || '') ? 1.12 : /small/.test(f.glans || '') ? 0.95 : 1.04;
  o.veins = /prominent/.test(f.veins || txt) ? 1 : /visible/.test(f.veins || txt) ? 0.6 : 0.2;
  o.balls = /large hanging/.test(f.balls || txt) ? 1.25 : /tight small/.test(f.balls || txt) ? 0.85 : 1;
  const mySkin = c && c.phantom && AVK_SKIN[c.phantom.skin] || '#dcae94';
  const sk = new AV.T.Color(mySkin);
  if (/darker/.test(f.tone || '')) sk.multiplyScalar(0.86);
  if (/pinkish/.test(f.tone || '')) sk.lerp(new AV.T.Color('#e09a98'), 0.3);
  o.skin = '#' + sk.getHexString();
  o.glans = '#' + sk.clone().lerp(new AV.T.Color('#c25a66'), 0.55).getHexString();
  const ov = (() => { try { return JSON.parse(localStorage.getItem('companion_pen3d') || '{}'); } catch (e) { return {}; } })();
  return Object.assign(o, ov);
}
// Dein Körper (Ich-Figur): Mann aus deinem Profil
function avkMeSpec() {
  const me = typeof archiveMeFigure === 'function' ? archiveMeFigure() : null;
  const v = me ? latestVersion(me) : null;
  const ph = (v && v.phantom) || {};
  const txt = ((v && v.appearance) || '').toLowerCase();
  const p = { male: true, ideal: 0.6, smileRest: 0 };
  const body = ph.body || '';
  if (/athletic|muscular|toned/.test(body) || /sportlich|trainiert|muskulös/.test(txt)) { p.muscle = 0.45; p.weight = -0.1; }
  if (/slim|slender/.test(body) || /schlank|hager/.test(txt)) p.weight = -0.35;
  if (/soft thick|voluptuous/.test(body) || /bauch|kräftig|mollig|stämmig|korpulent/.test(txt)) p.weight = 0.5;
  const cm = txt.match(/\b(1[5-9]\d|20\d)\s*cm/);
  p.height = cm ? Math.max(-1, Math.min(1, (+cm[1] - 177) / 20)) : /very tall/.test(ph.height || '') || /sehr groß/.test(txt) ? 0.7 : /tall/.test(ph.height || '') ? 0.35 : /petite/.test(ph.height || '') ? -0.4 : 0.1;
  const age = +(v && v.age) || 35;
  p.older = Math.max(0.04, Math.min(0.6, (age - 25) / 65));
  const sk = ph.skin || (/dunkle haut|schwarze haut/.test(txt) ? 'dark skin' : /braune haut/.test(txt) ? 'brown skin' : /gebräunt/.test(txt) ? 'sun-tanned skin' : /olive/.test(txt) ? 'olive skin' : 'fair skin');
  p.race = /dark|brown skin/.test(sk) ? { african: 0.75, caucasian: 0.25, asian: 0 } : { caucasian: 0.8, african: 0.1, asian: 0.1 };
  const look = { male: true, skin: AVK_SKIN[sk] || '#dcae94', nipples: /dark|brown/.test(sk) ? '#3e2218' : '#a8705e', lips: '#a86a66', iris: AVK_EYES[ph.eyeColor] || (/blaue augen/.test(txt) ? '#3f78b8' : /grüne augen/.test(txt) ? '#4c8a4a' : '#5a3a1e') };
  const hc = ph.hairColor || (/blond/.test(txt) ? 'dark blonde' : /schwarz/.test(txt) ? 'black hair' : /grau|silber/.test(txt) ? 'silver hair' : 'chestnut brown hair');
  const hair = { style: 'pixie', color: AVK_HAIR[hc] || '#4a2c1a', bald: /glatze|kahl/.test(txt) };
  look.brows = new (AV.T.Color)(hair.color).multiplyScalar(0.8).getStyle();
  const o = avkStore().__me || {};
  Object.assign(hair, o.hair || {});
  if (o.hair && o.hair.color) look.brows = new (AV.T.Color)(hair.color).multiplyScalar(0.8).getStyle();
  return { params: Object.assign(p, o.params || {}), look: Object.assign(look, o.look || {}), hair };
}
async function avkMeBuild(K) {
  if (!K.morphs.male) return null;
  const spec = avkMeSpec(), key = JSON.stringify(spec);
  if (AVK.me && AVK.me.key === key) return AVK.me;
  const B = await MH.mhBuild(AV.T, K, spec.params, spec.look);
  if (AVK.me) avkMeUnload();   // erst nach dem Bauen tauschen (sonst sah man im Editor kurz die Figur statt dich)
  if (B.lashes) B.lashes.visible = false;
  AVK.me = { B, key, rig: MH.mhManRig(AV.T, B, {}), hair: null, kp: null };
  if (!spec.hair.bald) try { AVK.me.hair = MH.mhHair(AV.T, B, { style: 'short', color: spec.hair.color, shells: 1 }); } catch (e) { quietErr(e); }
  return AVK.me;
}
function avkMeUnload() {
  const m = AVK.me; if (!m) return;
  [m.B.root, m.hair && m.hair.group].forEach(o => { if (o) { if (o.parent) o.parent.remove(o); o.traverse(x => { if (x.geometry) x.geometry.dispose(); if (x.isSkinnedMesh && x.skeleton) { try { x.skeleton.dispose(); } catch (e) { quietErr(e); } } if (x.material) [].concat(x.material).forEach(mm => { Object.values(mm).forEach(v => { if (v && v.isTexture) v.dispose(); }); mm.dispose(); }); }); } });   // alle Texturen (Bump, AO, Toon …), nicht nur die Hauptfarbe
  AVK.me = null;
}
// ---------- Gesicht aus dem Porträt: Orientierungspunkte ----------
function avkLmCache() { try { return JSON.parse(localStorage.getItem('companion_faceLm') || '{}'); } catch (e) { return {}; } }
function avkLmKey(v) { return (v && (v.imageKey || v.anchorKey || String(v.image || '').slice(-60))) || ''; }
async function avkLoadImg(url) { return await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; }); }
async function avkFaceLm(v, force) {
  const key = avkLmKey(v); if (!key) return null;
  const url = await refUrl(v).catch(() => ''); if (!url) return null;
  const img = await avkLoadImg(url).catch(() => null); if (!img) return null;
  const c = avkLmCache();
  if (c[key] && !force) return { img, lm: c[key] };
  // Bild mit feinem Koordinatengitter an die Bild-KI (hilft beim genauen Ablesen)
  const k = Math.min(1, 768 / Math.max(img.width, img.height));
  const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
  const g = cv.getContext('2d'); g.drawImage(img, 0, 0, cv.width, cv.height);
  g.strokeStyle = 'rgba(0,255,255,0.35)'; g.fillStyle = 'rgba(0,255,255,0.9)'; g.font = '11px sans-serif'; g.lineWidth = 1;
  for (let i = 1; i < 10; i++) { const x = cv.width * i / 10, y = cv.height * i / 10; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, cv.height); g.moveTo(0, y); g.lineTo(cv.width, y); g.stroke(); g.fillText('0.' + i, x + 2, 11); g.fillText('0.' + i, 2, y - 2); }
  const data = cv.toDataURL('image/jpeg', 0.88);
  const sys = `Du bekommst das Porträt einer erwachsenen Figur mit einem feinen Koordinatengitter (Linien bei 0.1, 0.2 … 0.9; Ursprung oben links, x nach rechts, y nach unten). Bestimme möglichst genau die Mitte der Pupille des Auges auf der LINKEN Bildseite, die Mitte der Pupille des Auges auf der RECHTEN Bildseite, die Nasenspitze, die Mitte des Mundes (zwischen den Lippen) und die Kinnspitze. Werte als Anteil von Breite und Höhe mit drei Nachkommastellen.
Antworte NUR als JSON: {"eyeImgLeft":[x,y],"eyeImgRight":[x,y],"nose":[x,y],"mouth":[x,y],"chin":[x,y],"frontal":true}
"frontal" ist false, wenn der Kopf deutlich zur Seite gedreht ist.`;
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  for (const model of (typeof visionCandidates === 'function' ? visionCandidates() : []).concat([undefined]).slice(0, 3)) {
    try {
      const raw = await callProvider(provider, sys, [{ role: 'user', content: 'Hier das Porträt.', image: data }], 0, taskBudget('vision', 300), model ? { task: 'vision', model } : { task: 'vision' });
      const j = parseJsonLoose(raw) || {};
      const ok = ['eyeImgLeft', 'eyeImgRight', 'mouth'].every(k => Array.isArray(j[k]) && j[k].length === 2 && j[k].every(n => n >= 0 && n <= 1));
      if (!ok) continue;
      const [l, r, m] = [j.eyeImgLeft, j.eyeImgRight, j.mouth];
      const ed = Math.hypot(r[0] - l[0], r[1] - l[1]);
      if (r[0] <= l[0] || ed < 0.04 || ed > 0.7 || m[1] <= Math.max(l[1], r[1]) || Math.abs(l[1] - r[1]) > 0.15) continue;
      const lm = { eyeImgLeft: l, eyeImgRight: r, mouth: m };
      if (Array.isArray(j.nose) && j.nose[1] > Math.min(l[1], r[1]) && j.nose[1] < m[1]) lm.nose = j.nose;
      if (Array.isArray(j.chin) && j.chin[1] > m[1]) lm.chin = j.chin;
      lm.frontal = j.frontal !== false;
      const c2 = avkLmCache(); c2[key] = lm; safeSet('companion_faceLm', JSON.stringify(c2));
      return { img, lm };
    } catch (e) { quietErr(e); }
  }
  return null;
}
// Punkte von Hand nachziehen (optional)
async function avkLmEditor(figId) {
  const v = latestVersion(getFigure(figId)); const r = await avkFaceLm(v); 
  const wrap = sheetWrap('avkLmSheet', '🎯 Gesichtspunkte');
  const body = wrap.querySelector('.sheet-body');
  if (!r) { body.innerHTML = '<p class="hint">Für dieses Porträt konnten keine Gesichtspunkte bestimmt werden.</p>'; openSheet('avkLmSheet'); return; }
  const lm = JSON.parse(JSON.stringify(r.lm));
  body.innerHTML = `<p class="hint" style="margin-top:0;">Zieh die Punkte auf Pupillen, Nasenspitze, Mund und Kinn. Danach wird ihr Gesicht neu aufgetragen.</p><div style="position:relative;"><canvas id="avkLmCv" style="width:100%; border-radius:12px; touch-action:none;"></canvas></div><div class="btn-row" style="margin-top:10px;"><button type="button" class="btn-primary" id="avkLmOk">Übernehmen</button><button type="button" class="btn-secondary" id="avkLmAi">🪄 Neu bestimmen</button></div>`;
  const cv = body.querySelector('#avkLmCv'); const im = r.img;
  const k = Math.min(1, 900 / Math.max(im.width, im.height)); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
  const g = cv.getContext('2d'); const keys = ['eyeImgLeft', 'eyeImgRight', 'nose', 'mouth', 'chin'].filter(x => lm[x]);
  const col = { eyeImgLeft: '#4af', eyeImgRight: '#4af', nose: '#fd4', mouth: '#f46', chin: '#4f8' };
  const draw = () => { g.drawImage(im, 0, 0, cv.width, cv.height); keys.forEach(x => { g.fillStyle = col[x]; g.strokeStyle = '#000'; g.beginPath(); g.arc(lm[x][0] * cv.width, lm[x][1] * cv.height, Math.max(5, cv.width / 90), 0, 6.283); g.fill(); g.stroke(); }); };
  draw();
  let drag = null;
  const pt = e => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height]; };
  cv.onpointerdown = e => { const q = pt(e); let best = null, bd = 0.05; keys.forEach(x => { const d = Math.hypot(lm[x][0] - q[0], lm[x][1] - q[1]); if (d < bd) { bd = d; best = x; } }); drag = best; if (drag) cv.setPointerCapture(e.pointerId); };
  cv.onpointermove = e => { if (!drag) return; lm[drag] = pt(e).map(x => Math.max(0, Math.min(1, x))); draw(); };
  cv.onpointerup = () => { drag = null; };
  body.querySelector('#avkLmOk').onclick = () => { const c = avkLmCache(); c[avkLmKey(v)] = lm; safeSet('companion_faceLm', JSON.stringify(c)); closeSheet('avkLmSheet'); avkShow(figId); };
  body.querySelector('#avkLmAi').onclick = async (e) => { e.currentTarget.disabled = true; e.currentTarget.textContent = 'Schaue …'; await avkFaceLm(v, true); avkLmEditor(figId); };
  openSheet('avkLmSheet');
}
OV_DEFS.push(['avkLmSheet', () => { const v = document.getElementById('avkLmSheet'); return !!v && v.style.display !== 'none'; }, () => closeSheet('avkLmSheet')]);
// ---------- Ansicht ----------
// ---------- Grafikstufe: hoch / mittel / einfach (sinkt automatisch, wenn das Handy überfordert ist) ----------
function avkQ() { return localStorage.getItem('companion_av3dQ') || 'mittel'; }
function avkLog(t) { try { logEvent('msg', { role: 'system', text: '3D: ' + t }); } catch (e) { quietErr(e); } }
// ---------- Zimmer, Licht und Schatten ----------
function avkTex(w, h, draw, rep) { const T = AV.T; const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } t.anisotropy = 4; return t; }
function avkNoise(g, w, h, n, a, col) { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${col},${Math.random() * a})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3); } }
function avkRoom() {
  if (AVK.room) return AVK.room;
  const T = AV.T, R = new T.Group(), M = (o) => new T.MeshStandardMaterial(o);
  const wood = avkTex(512, 512, (g, w, h) => { for (let y = 0; y < h; y += 32) { const b = 60 + Math.random() * 25; g.fillStyle = `rgb(${b + 40},${b + 18},${b})`; g.fillRect(0, y, w, 31); for (let k = 0; k < 40; k++) { g.strokeStyle = `rgba(30,15,8,${Math.random() * 0.25})`; g.beginPath(); const yy = y + Math.random() * 31; g.moveTo(0, yy); g.bezierCurveTo(w * 0.3, yy + 3, w * 0.6, yy - 3, w, yy + 1); g.stroke(); } g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, y + 31, w, 1); g.fillRect((Math.random() * w) | 0, y, 1, 32); } }, [4, 4]);
  const wall = avkTex(256, 256, (g, w, h) => { g.fillStyle = '#3a2a2c'; g.fillRect(0, 0, w, h); avkNoise(g, w, h, 4000, 0.06, '255,240,230'); avkNoise(g, w, h, 3000, 0.08, '0,0,0'); }, [6, 3]);
  const linen = avkTex(512, 512, (g, w, h) => { g.fillStyle = '#efe6e0'; g.fillRect(0, 0, w, h); for (let i = 0; i < w; i += 2) { g.fillStyle = `rgba(120,100,95,${0.05 + Math.random() * 0.05})`; g.fillRect(i, 0, 1, h); g.fillRect(0, i, w, 1); } avkNoise(g, w, h, 3000, 0.06, '90,70,70'); }, [3, 3]);
  const floor = new T.Mesh(new T.PlaneGeometry(9, 9), M({ map: wood, roughness: 0.55, color: 0xb08870 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.34; floor.receiveShadow = true; R.add(floor);
  const back = new T.Mesh(new T.PlaneGeometry(9, 3.4), M({ map: wall, roughness: 0.95, color: 0xb59a9a })); back.position.set(0, 1.36, -2.4); back.receiveShadow = true; R.add(back);
  for (const sx of [-1, 1]) { const w = new T.Mesh(new T.PlaneGeometry(9, 3.4), M({ map: wall, roughness: 0.95, color: 0xa89090 })); w.position.set(sx * 2.6, 1.36, 0); w.rotation.y = -sx * Math.PI / 2; w.receiveShadow = true; R.add(w); }
  // Bett (verschiebbar je Stellung)
  const bed = new T.Group(); R.add(bed);
  const frame = new T.Mesh(new T.BoxGeometry(1.95, 0.16, 2.25), M({ map: wood, color: 0x6a4030, roughness: 0.5 })); frame.position.y = -0.3; frame.castShadow = frame.receiveShadow = true; bed.add(frame);
  const matt = new T.Mesh(new T.BoxGeometry(1.85, 0.24, 2.15, 1, 1, 1), M({ color: 0xf2ece6, roughness: 0.9 })); matt.position.y = -0.12; matt.receiveShadow = true; bed.add(matt);
  // Laken mit leichten Falten
  const sg = new T.PlaneGeometry(1.9, 2.2, 90, 100); const sp = sg.attributes.position;
  for (let i = 0; i < sp.count; i++) { const x = sp.getX(i), y = sp.getY(i); sp.setZ(i, 0.006 * Math.sin(x * 9 + Math.sin(y * 3) * 2) * Math.sin(y * 7) + 0.004 * Math.sin(x * 23 + y * 17)); }
  sg.computeVertexNormals();
  const sheet = new T.Mesh(sg, new T.MeshPhysicalMaterial({ map: linen, color: 0xffffff, roughness: 0.85, sheen: 0.6, sheenColor: new T.Color(0xffffff), sheenRoughness: 0.8 })); sheet.rotation.x = -Math.PI / 2; sheet.position.y = 0.002; sheet.receiveShadow = true; bed.add(sheet);
  const head = new T.Mesh(new T.BoxGeometry(1.95, 0.9, 0.08), M({ map: wood, color: 0x5a3426, roughness: 0.45 })); head.position.set(0, 0.2, -1.12); head.castShadow = head.receiveShadow = true; bed.add(head); bed.userData.headboard = head;
  const pil = new T.MeshPhysicalMaterial({ map: linen, color: 0xfbf3ee, roughness: 0.9, sheen: 0.5, sheenColor: new T.Color(0xffffff) });
  for (const px of [-0.45, 0.45]) { const p = new T.Mesh(new T.SphereGeometry(0.3, 32, 16), pil); p.scale.set(1.25, 0.32, 0.65); p.position.set(px, 0.08, -0.85); p.castShadow = p.receiveShadow = true; bed.add(p); }
  // Nachttisch, Lampe, Kerzen
  const tbl = new T.Mesh(new T.BoxGeometry(0.45, 0.55, 0.4), M({ map: wood, color: 0x6a4030, roughness: 0.5 })); tbl.position.set(-1.3, -0.065, -0.85); tbl.castShadow = tbl.receiveShadow = true; bed.add(tbl);
  const shade = new T.Mesh(new T.CylinderGeometry(0.11, 0.16, 0.2, 24, 1, true), new T.MeshStandardMaterial({ color: 0xffd0a0, emissive: 0xffa860, emissiveIntensity: 1.4, side: T.DoubleSide })); shade.position.set(-1.3, 0.48, -0.85); bed.add(shade);
  const flames = [];
  for (const [x, y, z] of [[-1.2, 0.28, -0.7], [-1.38, 0.3, -0.75], [1.25, -0.06, -0.6]]) {
    const cd = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, 0.12 + Math.random() * 0.06, 16), M({ color: 0xf5ece0, roughness: 0.6 })); cd.position.set(x, y - 0.07, z); cd.castShadow = true; bed.add(cd);
    const fl = new T.Mesh(new T.SphereGeometry(0.012, 10, 8), new T.MeshBasicMaterial({ color: 0xffc070 })); fl.scale.set(1, 2, 1); fl.position.set(x, y + 0.01, z); bed.add(fl);
    let pl = null; if (avkQ() === 'hoch' || (avkQ() === 'mittel' && !flames.length)) { pl = new T.PointLight(0xff9a4a, 0.5, 3, 2); pl.position.set(x, y + 0.04, z); bed.add(pl); } flames.push([fl, pl]);
  }
  // Licht
  const key = new T.DirectionalLight(0xffd2a8, 2.3); key.position.set(-1.3, 2.3, 1.5); key.castShadow = true;
  key.castShadow = avkQ() !== 'einfach'; key.shadow.mapSize.set(avkQ() === 'hoch' ? 2048 : 1024, avkQ() === 'hoch' ? 2048 : 1024); const sc = key.shadow.camera; sc.left = -1.2; sc.right = 1.2; sc.top = 1.6; sc.bottom = -1.0; sc.near = 0.5; sc.far = 7; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.015; key.shadow.radius = 4;
  R.add(key); R.add(key.target);
  const fill = new T.DirectionalLight(0x9fb0ff, 0.45); fill.position.set(1.8, 1.2, 1.2); R.add(fill);
  const rim = new T.DirectionalLight(0xffa080, 1.3); rim.position.set(0.8, 1.9, -2); R.add(rim);
  const hemi = new T.HemisphereLight(0xffe2d0, 0x2a1810, 0.45); R.add(hemi); AVK.roomHemi = hemi;
  // Sein Körper (beim Reiten unter ihr): Becken, Bauch, Oberschenkel, Decke über den Beinen
  const his = new T.Group(); R.add(his);
  AVK.room = { R, bed, his, flames, key, hemi };
  return AVK.room;
}
function avkHisBody() {
  const T = AV.T, his = AVK.room.his; his.clear();
  if (AVK.pose !== 'ride' || !AVK.pen3) return;
  if (AVK.me) return;   // echter Körper vorhanden
  const b = AVK.pen3.base;
  const pen = avkPenisSpec();
  const skin = new T.MeshStandardMaterial({ color: new T.Color(pen.skin), roughness: 0.6 });
  const caps = (r, len, pos, rot, sc) => { const m = new T.Mesh(new T.CapsuleGeometry(r, len, 8, 20), skin); m.position.copy(pos); if (rot) m.rotation.set(...rot); if (sc) m.scale.set(...sc); m.castShadow = m.receiveShadow = true; his.add(m); return m; };
  caps(0.16, 0.42, b.clone().add(new T.Vector3(0, -0.11, 0.42)), [Math.PI / 2, 0, 0], [1.15, 1, 0.55]);   // Bauch/Brust
  caps(0.17, 0.05, b.clone().add(new T.Vector3(0, -0.1, 0.02)), [0, 0, Math.PI / 2], [1, 1.05, 0.6]);     // Becken
  for (const sx of [-1, 1]) caps(0.085, 0.42, b.clone().add(new T.Vector3(sx * 0.11, -0.11, -0.32)), [Math.PI / 2, 0, sx * 0.08], [1, 1, 0.8]);
  const linen = AVK.room.bed.children.find(c => c.geometry && c.geometry.type === 'PlaneGeometry');
  const dg = new T.PlaneGeometry(1.1, 0.9, 40, 30); const dp = dg.attributes.position;
  for (let i = 0; i < dp.count; i++) { const x = dp.getX(i), y = dp.getY(i); dp.setZ(i, 0.13 * Math.exp(-(x * x) / 0.05) + 0.02 * Math.sin(x * 11 + y * 5) + 0.015 * Math.sin(y * 13)); }
  dg.computeVertexNormals();
  const duvet = new T.Mesh(dg, linen ? linen.material : skin); duvet.rotation.x = -Math.PI / 2; duvet.position.copy(b.clone().add(new T.Vector3(0, -0.12, -0.75))); duvet.castShadow = duvet.receiveShadow = true; his.add(duvet);
}
function avkPlaceRoom() {
  const r = AVK.room; if (!r || !AVK.pen3) return;
  const b = AVK.pen3.base;
  const lyingP = AVK.pose === 'ride' || AVK.pose === 'blowLie' || AVK.pose === 'titsLie';
  if (r.bed.userData.headboard) r.bed.userData.headboard.visible = !lyingP;   // Kopfteil würde im Liegen die Sicht verdecken
  if (lyingP) { r.bed.position.set(0, Math.min(b.y - 0.13, 0.03), b.z - 0.05); r.bed.rotation.set(0, Math.PI, 0); }
  else if (AVK.pose === 'doggy' || AVK.pose === 'mission') { r.bed.position.set(0, 0, b.z + 0.62 - 1.07); r.bed.rotation.set(0, 0, 0); }
  else if (AVK.pose === 'carry') { r.bed.position.set(-1.45, 0, b.z - 0.7); r.bed.rotation.set(0, 0, 0); }
  else if (AVK.pose === 'tits') { r.bed.position.set(0, b.y + 0.34 - 0.46 > 0 ? 0 : 0, b.z - 1.95); r.bed.rotation.set(0, 0, 0); }
  else { r.bed.position.set(0, 0, b.z - 0.1 - 1.12); r.bed.rotation.set(0, 0, 0); }
  avkHisBody();
  // Schatten-Kamera auf sie richten
  const c = AVK.chest || b; r.key.target.position.set(0, c.y - 0.25, c.z); r.key.position.set(c.x - 1.3, c.y + 1.8, c.z + 1.6);
}
function avkLights(on) {
  const T = AV.T;
  const room = avkRoom();
  if (!room.R.parent) AV.scene.add(room.R);
  room.R.visible = on;
  if (!AVK.envReq && avkQ() === 'hoch') {
    AVK.envReq = true;
    import('three/addons/environments/RoomEnvironment.js').then(m => { try { const pm = new T.PMREMGenerator(AV.renderer); AVK.env = pm.fromScene(new m.RoomEnvironment(), 0.04).texture; if (AVK.on) { AV.scene.environment = AVK.env; AV.scene.environmentIntensity = 0.18; } } catch (e) { quietErr(e); } }).catch(quietErr);
  }
  // die VRM-Lichter und den VRM-Boden ausblenden, solange das Zimmer zu sehen ist
  AV.scene.children.forEach(c => { if ((c.isLight || (c.isMesh && c.geometry && c.geometry.type === 'CircleGeometry')) && c.parent === AV.scene) c.visible = !on; });
  AV.renderer.toneMapping = on ? T.ACESFilmicToneMapping : T.NoToneMapping;
  AV.renderer.toneMappingExposure = 0.95;
  const q = avkQ();
  AV.renderer.shadowMap.enabled = q !== 'einfach'; AV.renderer.shadowMap.type = q === 'hoch' ? T.PCFSoftShadowMap : T.PCFShadowMap;
  AV.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, on ? (q === 'hoch' ? 1.6 : q === 'mittel' ? 1.25 : 1) : 1.75));
  if (on && room.hemi) room.hemi.intensity = q === 'hoch' ? 0.45 : 0.75;
  AV.scene.environment = on && AVK.env ? AVK.env : null; AV.scene.environmentIntensity = 0.18;
  AV.scene.background = on ? new T.Color(0x120a0b) : null;
  AV.scene.fog = on ? new T.FogExp2(0x120a0b, 0.12) : null;
  // weiches Licht von dir aus (sonst ist ihr Gesicht von unten oft im Schatten)
  if (on && !AVK.camFill) { AVK.camFill = new T.PointLight(0xffd6bc, 0.7, 2.4, 1.4); AVK.camFill.position.set(0, 0.12, -0.45); AV.camera.add(AVK.camFill); if (!AV.camera.parent) AV.scene.add(AV.camera); }
  if (AVK.camFill) AVK.camFill.visible = on;
  const v = document.getElementById('av3dView');
  if (v) { let vg = document.getElementById('avkVignette'); if (!vg) { vg = document.createElement('div'); vg.id = 'avkVignette'; vg.style.cssText = 'position:absolute; inset:0; pointer-events:none; background:radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.55) 100%);'; v.insertBefore(vg, v.children[1]); } vg.style.display = on ? '' : 'none'; }
}
// Für mittel/einfach: aufwendige Physik-Materialien gegen einfachere tauschen (kürzere Shader)
function avkSimplify(obj) {
  if (avkQ() === 'hoch' || !obj) return;
  const T = AV.T;
  obj.traverse(o => {
    if (!o.material) return;
    const conv = m => {
      if (!m || !m.isMeshPhysicalMaterial) return m;
      const n = new T.MeshStandardMaterial();
      ['map', 'aoMap', 'aoMapIntensity', 'bumpMap', 'bumpScale', 'color', 'roughness', 'metalness', 'vertexColors', 'transparent', 'alphaTest', 'side', 'emissive', 'emissiveMap', 'emissiveIntensity', 'depthWrite', 'opacity', 'envMapIntensity'].forEach(k => { if (m[k] !== undefined && m[k] !== null) n[k] = (m[k] && m[k].isColor) ? m[k].clone() : m[k]; });
      m.dispose(); return n;
    };
    o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
  });
}
function avkShadows(obj) { obj.traverse(o => { if (o.isMesh) { o.castShadow = !(o.material && o.material.transparent && !o.material.alphaTest); o.receiveShadow = true; } }); }
function avkUnload() {
  if (!AVK.B) return;
  const s = AV.scene;
  if (AVK.B.isVrm) { if (AVK.pen) { s.remove(AVK.pen); AVK.pen.traverse(x => { if (x.geometry) x.geometry.dispose(); }); } if (AV.sleeve) AV.sleeve.visible = true; if (AV.vrm) { AV.vrm.scene.traverse(o => { if (o.isMesh) o.visible = true; }); } }
  else [AVK.B.root, AVK.hair && AVK.hair.group, AVK.pen].forEach(o => { if (o) { s.remove(o); o.traverse(x => { if (x.geometry) x.geometry.dispose(); if (x.material) [].concat(x.material).forEach(m => { if (m.map) m.map.dispose(); m.dispose(); }); }); } });
  if (AVK.me && AVK.me.B.root.parent) AVK.me.B.root.parent.remove(AVK.me.B.root);
  AVK.B = AVK.rig = AVK.jig = AVK.hair = AVK.pen = null; AVK.on = false; AVK.base = null; AVK.pen3 = null; AVK.vrmMode = false;
  avkLights(false);
}
async function avkShow(figId) {
  const f = getFigure(figId), v = f && latestVersion(f);
  if (v && v.gender === 'maennlich') { avkUnload(); avMsg('Männliche Figuren gibt es im Baukasten noch nicht.<br><span style="font-size:13px; color:rgba(255,255,255,0.75);">Du kannst ihr unter ⚙ eine eigene VRM-Datei geben.</span>'); return; }
  const my = ++AVK.build;
  // Noch kein Phantombild? Dann jetzt aus dem Porträt bestimmen lassen (einmalig)
  if (v && (!v.phantom || !Object.keys(v.phantom).length) && typeof autoPhantom === 'function') {
    avMsg('<span style="color:rgba(255,255,255,0.75);">Ich schaue mir ihr Porträt an …</span>');
    try { await autoPhantom(figId, '3D-Körper'); } catch (e) { quietErr(e); }
    if (my !== AVK.build) return;
  }
  avMsg('<span style="color:rgba(255,255,255,0.75);">Körper wird gebaut …</span>');
  let K;
  try { K = await avkKit(); }
  catch (e) {
    avMsg(`Der Körper-Baukasten fehlt noch.<br><span style="font-size:13px; color:rgba(255,255,255,0.75);">Lade die Datei <b>koerper.bin</b> in dein GitHub-Repository neben die index.html - oder wähle sie hier einmal aus, dann bleibt sie auf diesem Gerät.</span><div style="margin-top:14px;"><button type="button" class="btn-secondary" id="avkPick">📂 koerper.bin auswählen</button></div>`);
    const b = document.getElementById('avkPick');
    if (b) b.onclick = () => { const i = document.createElement('input'); i.type = 'file'; i.onchange = async () => { const fl = i.files && i.files[0]; if (!fl) return; await avPut('__kit', { ver: AVK_KIT_VER, blob: fl, name: 'Körper-Baukasten' }); AVK.K = null; avkShow(figId); }; i.click(); };
    return;
  }
  if (my !== AVK.build) return;
  avUnload();
  avkUnload();
  const spec = avkSpec(figId);
  if (localStorage.getItem('companion_av3dFace') === 'true') {
    avMsg('<span style="color:rgba(255,255,255,0.75);">Ich übertrage ihr Gesicht …</span>');
    try { const r = await avkFaceLm(v); if (r && r.lm) spec.look.portrait = { img: r.img, lm: r.lm, strength: r.lm.frontal === false ? 0.55 : 0.92 }; } catch (e) { quietErr(e); }
    if (my !== AVK.build) return;
    avMsg('<span style="color:rgba(255,255,255,0.75);">Körper wird gebaut …</span>');
  }
  const B = await MH.mhBuild(AV.T, K, spec.params, spec.look);
  if (my !== AVK.build) return;
  AVK.spec = spec; AVK.figId = figId; AVK.B = B;
  AV.scene.add(B.root);
  AVK.rig = MH.mhRig(AV.T, B, {});
  AVK.jig = MH.mhJiggle(AV.T, B);
  AVK.pen = MH.mhPenis(AV.T, avkPenisSpec()); AV.scene.add(AVK.pen);
  // dein Körper
  if (localStorage.getItem('companion_av3dMe') !== 'false') {
    try { const me = await avkMeBuild(K); if (my !== AVK.build) return; if (me) AV.scene.add(me.B.root); } catch (e) { avkLog('Ich-Körper: ' + (e && e.message)); avkMeUnload(); }
  } else avkMeUnload();
  // erste Haltung, dann Haare (setzen auf die gestellte Figur)
  AVK.pen3 = null; AVK.frames = 0;
  avkSetPose(AVK.poseMode === 'auto' ? (AVK.pose || 'hand') : AVK.poseMode);
  avkPlace(0.5, 1 / 60);
  avkCamera(0);
  for (let i = 0; i < 30; i++) avkPlace(0.5, 1 / 30);
  AVK.hair = MH.mhHair(AV.T, B, spec.hair); AV.scene.add(AVK.hair.group);
  for (let i = 0; i < 60; i++) avkPlace(0.5, 1 / 60, true);
  avkLights(true);
  if (AVK.room) AVK.room.key.intensity = 2.3; if (AVK.camFill) AVK.camFill.intensity = 0.7;
  if (AVK.me && !AVK.me.simple) { AVK.me.simple = true; avkSimplify(AVK.me.B.root); avkShadows(AVK.me.B.root); }
  avkSimplify(B.root); if (AVK.hair) avkSimplify(AVK.hair.group); avkSimplify(AVK.pen); avkSimplify(AVK.room && AVK.room.R);
  avkShadows(B.root); if (AVK.hair) avkShadows(AVK.hair.group); avkShadows(AVK.pen); if (B.eyes) B.eyes.castShadow = false; if (B.lashes) B.lashes.castShadow = false;
  avkPlaceRoom();
  // Shader vorab im Hintergrund übersetzen (kein Ruckeln/Absturz beim ersten Bild)
  try { if (AV.renderer.compileAsync) { avMsg('<span style="color:rgba(255,255,255,0.75);">Grafik wird vorbereitet …</span>'); await AV.renderer.compileAsync(AV.scene, AV.camera); avMsg(''); } } catch (e) { quietErr(e); }
  if (my !== AVK.build) return;
  AVK.on = true; AV.key = '__kit';
  avMsg('');
  avHint((v ? v.name : '') + ' · aus ihrem Phantombild gebaut');
}
// Stellung festlegen: Penis-Lage aus ihrer Haltung messen
function avkSetPose(pose) {
  const T = AV.T, B = AVK.B; if (!B) return;
  if (!B.isVrm && /tits|doggy|Lie|mission|carry/.test(pose)) pose = 'hand';   // neue Stellungen nur mit VRM-Figuren
  AVK.pose = pose; AVK.poseAt = performance.now();
  const kp = AVK.rig(0.016, { p: 0.5, cam: AV.camera.position.clone(), pose, measure: true });
  const L = AVK.pen.userData.length;
  let base, axis;
  if (pose === 'blow') { axis = new T.Vector3(0, -0.04, -1).normalize(); base = kp.mouth.clone().addScaledVector(axis, -L * 0.85); }
  else if (pose === 'ride') { axis = new T.Vector3(0, 1, B.isVrm ? -0.04 : 0.12).normalize(); base = new T.Vector3(kp.crotch.x, kp.crotch.y - 0.475 * L, kp.crotch.z); }
  else if (pose === 'tits' && B.isVrm) {
    axis = new T.Vector3(0, 0.6, -1).normalize();
    const nm = kp.nipL.clone().add(kp.nipR).multiplyScalar(0.5), ch = kp.chestP || nm, fw = nm.clone().sub(ch).setY(0).normalize();
    const cp = nm.addScaledVector(fw, -0.035 * kp.s).add(new T.Vector3(0, -0.03 * kp.s, 0));
    base = cp.addScaledVector(axis, -L * 0.57).add(new T.Vector3(0, -0.34 + 0.06, 0));   // sie kniet vor dem Bett auf dem Boden
  }
  else if ((pose === 'blowLie' || pose === 'titsLie') && B.isVrm) {
    // du liegst auf dem Rücken, sie kniet zwischen deinen Beinen
    axis = new T.Vector3(0, 1, pose === 'blowLie' ? -0.55 : -0.1).normalize(); base = new T.Vector3(0, 0.13, 0.35);
  }
  else if (pose === 'doggy' && B.isVrm) {
    axis = new T.Vector3(0, 0.1, -1).normalize();
    const H = (kp.thighLen || 0.42) * 0.97 - (kp.crotchDrop || 0.07) + 0.05 * (kp.s || 1);
    base = new T.Vector3(0, H, 0.3).addScaledVector(axis, -L * 0.05);
  }
  else if (pose === 'mission' && B.isVrm) {
    // sie liegt auf dem Rücken (Kissen unter dem Po), du kniest zwischen ihren Beinen
    axis = new T.Vector3(0, -0.2, -1).normalize();
    base = new T.Vector3(0, 0.25 * (kp.s || 1) + 0.02, 0.3);
  }
  else if (pose === 'carry' && B.isVrm) {
    // du stehst und trägst sie: Hände unter ihrem Po, ihre Beine um deine Hüfte
    axis = new T.Vector3(0, 0.5, -1).normalize();
    base = new T.Vector3(0, -0.34 + avkHisCrotchH() * 0.9, 0.3);
  }
  else if (B.isVrm && kp.shR && kp.arm) {
    // Hand: so nah, dass ihr Arm den ganzen Hub bequem erreicht (Anime-Figuren haben kurze Arme)
    axis = new T.Vector3(0, 0.05, -1).normalize();
    const bl = kp.nipL.clone(), y = bl.y - (AVK.me ? 0.08 : 0.03), sh = kp.shR;
    const dx = sh.x, dy = sh.y - y, r = 0.84 * kp.arm;
    const dz = Math.sqrt(Math.max(0.02 * 0.02, r * r - dx * dx - dy * dy));
    const zReach = sh.z + dz + 0.22 * L, zMin = bl.z + 0.05 + 0.74 * L;
    base = new T.Vector3(0, y, Math.max(zReach, zMin));
  }
  else { const bl = B.isVrm ? kp.nipL.clone() : B.bones['breast.L'].getWorldPosition(new T.Vector3()); base = new T.Vector3(0, bl.y - (AVK.me ? 0.08 : 0.03), bl.z + (AVK.me ? 0.37 : 0.37)); axis = new T.Vector3(0, 0.05, -1).normalize(); }
  AVK.pen3 = { base, axis, L };
  AVK.base = base; AVK.chest = (B.isVrm ? kp.nipL.clone() : B.bones['breast.L'].getWorldPosition(new T.Vector3())).setX(0); AVK.head = kp.head.clone(); AVK.mouth = kp.mouth.clone();
  AVK.pen.position.copy(base);
  const x = new T.Vector3(0, 1, 0).cross(axis); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize();
  AVK.pen.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, axis.clone().cross(x), axis));
  AVK.pen.updateMatrixWorld(true);
  // Kamera-Bezug nach dem ersten Bild neu (Brust/Kopf sitzen nach dem Platzieren anders)
  AVK.refresh = 3;
  if (AVK.room) avkPlaceRoom();
}
// Ihre Haare (Federknochen) stoßen an deinem Körper an statt durch ihn hindurchzugehen:
// Kapseln an deinen Knochen, als Kollisionsgruppe an jeden Federknochen gehängt
function avkHairColliders() {
  const vrm = AV.vrm, me = AVK.me, Vm = AV.V; if (!vrm || !vrm.springBoneManager || !Vm || !Vm.VRMSpringBoneCollider) return;
  const T = AV.T; let C = AVK.hairCol;
  if (!C || C.vrm !== vrm) {
    const grp = new T.Group(); grp.name = 'avkHimColliders'; vrm.scene.add(grp);
    const defs = [['spine05', 'spine03', 0.13], ['spine03', 'neck01', 0.13], ['neck01', 'head', 0.06], ['head', null, 0.11], ['upperleg01.L', 'lowerleg01.L', 0.08], ['upperleg01.R', 'lowerleg01.R', 0.08], ['lowerleg01.L', 'foot.L', 0.055], ['lowerleg01.R', 'foot.R', 0.055], ['upperarm01.L', 'lowerarm01.L', 0.05], ['upperarm01.R', 'lowerarm01.R', 0.05], ['lowerarm01.L', 'wrist.L', 0.042], ['lowerarm01.R', 'wrist.R', 0.042]];
    const cols = defs.map(([a, b, r]) => { const sh = b ? new Vm.VRMSpringBoneColliderShapeCapsule({ radius: r, offset: new T.Vector3(), tail: new T.Vector3() }) : new Vm.VRMSpringBoneColliderShapeSphere({ radius: r, offset: new T.Vector3() }); const c = new Vm.VRMSpringBoneCollider(sh); c.position.set(0, -1000, 0); grp.add(c); return { c, a, b, sh }; });
    const group = { colliders: cols.map(x => x.c), name: 'him' };
    vrm.springBoneManager.joints.forEach(j => { if (Array.isArray(j.colliderGroups)) j.colliderGroups = j.colliderGroups.concat([group]); });
    vrm.springBoneManager._isSortedJointsDirty = true;
    C = AVK.hairCol = { vrm, grp, cols };
  }
  const H = me && me.B && me.B.bones, on = !!(H && me.B.root.visible !== false && AVK.vrmMode && !AVKE.on);
  C.grp.updateWorldMatrix(true, false);
  const wp = n => H[n].getWorldPosition(new T.Vector3());
  C.cols.forEach(x => {
    if (!on || !H[x.a] || (x.b && !H[x.b])) { x.c.position.set(0, -1000, 0); x.c.updateWorldMatrix(false, false); return; }
    const a = C.grp.worldToLocal(wp(x.a)); x.c.position.copy(a);
    if (x.b) x.sh.tail.copy(C.grp.worldToLocal(wp(x.b)).sub(a));
    x.c.updateWorldMatrix(false, false);
  });
}
// Dein Körper im Anime-Stil: flache Licht-Stufen (Toon) und dunkle Kontur wie bei den VRM-Figuren
function avkMeToon() {
  const me = AVK.me, T = AV.T; if (!me || !me.B || !me.B.mesh) return;
  const want = localStorage.getItem('companion_av3dMeToon') !== 'false' && AVK.vrmMode, m = me.B.mesh, U = m.userData;
  if (!!U.toonOn === want) return;
  if (!AVK.toonGrad) { const d = new Uint8Array([90, 170, 255]); const g = new T.DataTexture(d, 3, 1, T.RedFormat); g.minFilter = g.magFilter = T.NearestFilter; g.needsUpdate = true; AVK.toonGrad = g; }
  if (want) {
    U.matStd = m.material;
    const mk = o => { const t = new T.MeshToonMaterial({ color: o.color ? o.color.clone().multiplyScalar(1.08) : 0xffffff, map: o.map || null, gradientMap: AVK.toonGrad }); t.name = (o.name || '') + '_toon'; return t; };
    m.material = Array.isArray(U.matStd) ? U.matStd.map(mk) : mk(U.matStd);
    // Kontur: Rückseiten leicht aufgebläht und dunkel (gleiches Skelett, bewegt sich mit)
    if (!U.outline) {
      const om = new T.MeshBasicMaterial({ color: 0x1a0f0c, side: T.BackSide });
      om.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', 'transformed += normalize(objectNormal) * 0.0024 * clamp(length(cameraPosition - (modelMatrix * vec4(transformed, 1.0)).xyz), 0.2, 2.0);\n#include <project_vertex>'); };
      const o = new T.SkinnedMesh(m.geometry, om); o.bind(m.skeleton, m.bindMatrix); o.frustumCulled = false; o.name = 'avkMeOutline'; o.castShadow = false;
      m.parent.add(o); o.position.copy(m.position); o.quaternion.copy(m.quaternion); o.scale.copy(m.scale); U.outline = o;
    }
    U.outline.visible = true;
    // Haare: flach eingefärbt (Toon) statt glänzend
    const hs = me.hair ? [me.hair.cap].concat(me.hair.shells || []).filter(Boolean) : [];
    hs.forEach(h => { if (!h.material || h.userData.matStd) return; h.userData.matStd = h.material; const o2 = h.material; const t2 = new T.MeshToonMaterial({ color: o2.color ? o2.color.clone() : 0x553322, map: o2.map || null, alphaMap: o2.alphaMap || null, transparent: !!o2.transparent, alphaTest: o2.alphaTest || 0, side: o2.side, depthWrite: o2.depthWrite, gradientMap: AVK.toonGrad }); h.material = t2; });
  } else {
    if (U.matStd) m.material = U.matStd;
    if (U.outline) U.outline.visible = false;
    const hs = me.hair ? [me.hair.cap].concat(me.hair.shells || []).filter(Boolean) : [];
    hs.forEach(h => { if (h.userData.matStd) { h.material = h.userData.matStd; delete h.userData.matStd; } });
  }
  U.toonOn = want;
}
// Schritthöhe im Stehen (für das Tragen): aus seinem Modell, sonst ein Durchschnittswert
function avkHisCrotchH() {
  const me = AVK.me; if (!me || !me.B || !me.B.bones) return 0.86;
  try { const H = me.B.bones, P = me.B.P; let lo = Infinity; for (let i = 1; i < P.length; i += 3) lo = Math.min(lo, P[i]); const hy = (H['upperleg01.L'].userData.head.y + H['upperleg01.R'].userData.head.y) / 2 + 0.035; const h = hy - lo; return h > 0.5 && h < 1.2 ? h : 0.86; } catch (e) { return 0.86; }
}
function avkPlace(p, dt) {
  const T = AV.T, B = AVK.B;
  AVK.surfTick = (AVK.surfTick || 0) + 1; AVK.surfSlow = true;   // frühe Abfragen (vor ihrer neuen Haltung) einzeln, das Raster erst für den Hand-Kontakt
  if (!AVK.pen3) avkSetPose(AVK.pose);
  const P3 = AVK.pen3, show = avCfg().sleeve;
  AVK.pen.visible = show;
  // Griff gleitet über die ganze Länge: von der Wurzel (Handbreite frei) bis über die Eichel - passt sich jeder Länge an
  const ud = AVK.pen.userData, hg = AVK.handGeom, hw = hg ? hg.width * 0.5 + hg.fr : 0.032;
  const sp = AVK.gripSpan || [-hw, hw];
  const z0 = Math.min(P3.L * 0.45, -sp[0] + 0.005), z1 = Math.max(z0 + 0.02, P3.L - sp[1] * 0.5), tg = (z0 + (z1 - z0) * p) / P3.L;
  const gp = new T.Vector3(ud.side * P3.L * tg * tg, ud.curve * P3.L * tg * tg, P3.L * tg).applyMatrix4(AVK.pen.matrixWorld);
  const gAx = new T.Vector3(2 * ud.side * tg, 2 * ud.curve * tg, 1).normalize().transformDirection(AVK.pen.matrixWorld);
  const balls = new T.Vector3(0, -ud.radius - 0.026, 0.006).applyMatrix4(AVK.pen.matrixWorld);
  const fv = latestVersion(getFigure(AVK.figId) || { versions: [] }) || {};
  const talking = !!(AV.speaker && fv.name && AV.speaker === fv.name && someoneSpeaking());
  const aro = Math.max(0, Math.min(1, (typeof arousal === 'number' ? arousal : 0) / 100));
  const bpm = (typeof hr !== 'undefined' && hr.connected && hr.bpm) ? hr.bpm : 72;
  const hand2 = AVK.hand2 && performance.now() < AVK.hand2Until ? AVK.hand2 : null;
  let him = null;
  if (AVK.me) {
    const me = AVK.me, hk = AVK.herKp;
    let hands = null;
    try { hands = hk ? avkHisHands(hk, dt) : null; } catch (e) { hands = null; }
    // nie über Kreuz greifen: jede Hand zum Ziel auf ihrer Seite (gilt auch für den Haut-Kontakt danach)
    if (hands && hands.L && hands.R && me.B && me.B.bones['upperarm01.L']) {
      const shL = me.B.bones['upperarm01.L'].getWorldPosition(new T.Vector3()), shR = me.B.bones['upperarm01.R'].getWorldPosition(new T.Vector3());
      if (hands.L.clone().sub(hands.R).dot(shL.sub(shR)) < 0) { const lf = hands.lift || {}, sp = hands.sphere || {}; const nc = hands.noContact || {}; hands = Object.assign({}, hands, { L: hands.R, R: hands.L, lift: { L: lf.R, R: lf.L }, sphere: { L: sp.R, R: sp.L }, noContact: { L: nc.R, R: nc.L } }); }
    }
    if (!hands && hk && AVK.pose === 'ride') hands = { L: hk.hipL, R: hk.hipR };
    else if (!hands && hk && AVK.pose === 'blow' && hk.fwd) hands = { R: hk.headTop.clone().addScaledVector(hk.fwd, -0.08 * (hk.s || 1)) };
    // freie Hand steckt in ihr (sie ist zu nah): Hand ein paar Sekunden auf sie legen statt durch sie hindurch
    try {
      const now = performance.now() / 1000, hb = AV.vrm && AV.vrm.humanoid.getNormalizedBoneNode('hips'), HB = me.B.bones; AVK.ownRest = AVK.ownRest || {};
      if (hb && B.isVrm && !AVK.blend) ['L', 'R'].forEach(sd => {
        if (hands && hands[sd]) { AVK.ownRest[sd] = null; return; }
        const R = AVK.ownRest[sd];
        if (R && now < R.until) { hands = Object.assign({}, hands || {}); hands[sd] = R.self ? R.self.clone() : hb.localToWorld(R.loc.clone()); if (R.self) { hands.noContact = Object.assign({}, hands.noContact || {}); hands.noContact[sd] = true; } return; }
        const f3 = HB['finger3-3.' + sd], tip = f3.userData.tail.clone().sub(f3.userData.head).applyMatrix4(f3.matrixWorld), qt = avkSurfQuery(tip);
        const pc = HB['wrist.' + sd].getWorldPosition(new T.Vector3()).lerp(HB['finger3-1.' + sd].getWorldPosition(new T.Vector3()), 0.6), q = avkSurfQuery(pc);
        const tipIn = qt && qt.p.distanceTo(tip) < 0.2 && -tip.clone().sub(qt.p).dot(qt.n) > 0.7 * qt.p.distanceTo(tip) && qt.p.distanceTo(tip) > 0.005;
        if (q && q.p.distanceTo(pc) < 0.2 && (pc.clone().sub(q.p).dot(q.n) < 0.004 || tipIn)) {
          // liegt die Stelle ihm zugewandt, Hand auf sie legen - sonst (Arm müsste durch sie hindurch) Hand an die eigene Hüfte, außen an ihr vorbei
          const shp = HB['upperarm01.' + sd].getWorldPosition(new T.Vector3());
          if (shp.clone().sub(q.p).dot(q.n) > 0.02) AVK.ownRest[sd] = { loc: hb.worldToLocal(q.p.clone().addScaledVector(q.n, 0.012)), until: now + 5 + Math.random() * 3 };
          else { const mk = me.kp || {}, th = (sd === 'L' ? mk.thighL : mk.thighR) || shp.clone().add(new T.Vector3(0, -0.45, 0)); const hc = (AVK.herKp && AVK.herKp.hips) || th; const out = th.clone().sub(hc).setY(0); if (out.lengthSq() < 1e-6) out.set(1, 0, 0); out.normalize(); AVK.ownRest[sd] = { self: th.clone().addScaledVector(out, 0.16).add(new T.Vector3(0, 0.06, 0)), until: now + 4 + Math.random() * 3 }; }
        }
      });
    } catch (e) { quietErr(e); }
    const bedY = AVK.room ? AVK.room.bed.position.y : 0, kneel = AVK.pose === 'doggy' || AVK.pose === 'mission';
    const floor = kneel ? bedY : bedY - 0.34;
    const vvH = AVK.pPrev === undefined ? 0 : Math.max(-1, Math.min(1, (p - AVK.pPrev) / Math.max(dt, 1e-3) * 0.3)); AVK.pPrev = p;
    him = me.rig(dt, { pose: AVK.pose, base: P3.base, hands, floor, kneel, bpm, arousal: aro, vv: vvH, hideHead: AV.camMode === 0 && !AVKE.on });
    AVK.hisTargets = hands;
    me.kp = him;
    if (me.B.eyes) me.B.eyes.visible = AV.camMode !== 0;
    if (me.hair) { const hv = AV.camMode !== 0; if (me.hair.cap) me.hair.cap.visible = hv; (me.hair.shells || []).forEach(x => { x.visible = hv; }); }
  }
  try { avkStripStep(dt); } catch (e) { AVK.strip = null; }
  const st = AVK.rig(dt, { strip: AVK.strip ? { t: AVK.strip.t, mode: AVK.strip.mode, dur: AVK.strip.dur } : null, p, cam: AV.camera.position.clone(), grip: show ? { point: gp, axis: gAx } : null, pen: show ? P3 : null, pose: show ? AVK.pose : 'hand', balls, hand2, bpm, arousal: aro, talking, him, lip: talking ? AV.lip : null, bedY: AVK.room ? AVK.room.bed.position.y : 0 });
  if (st && st.kp) AVK.herKp = st.kp;
  avkKneelPad(st && AVK.pose === 'tits' && show ? st.titPad : null);
  try { avkHipPillow(st && AVK.pose === 'mission' && show && st.kp ? st.kp : null); } catch (e) { quietErr(e); }
  if (AVK.refresh && st && st.kp) { AVK.refresh--; AVK.chest = st.kp.nipL.clone().add(st.kp.nipR).multiplyScalar(0.5); AVK.head = st.kp.head.clone(); }
  AVK.herSt = st;
  try { avkCollide(); } catch (e) { quietErr(e); }
  try { avkBlendApply(dt); } catch (e) { AVK.blend = null; }
  try { avkHairColliders(); } catch (e) { quietErr(e); }
  try { if (AVK.me && AVK.me.B && AVK.me.B.mesh && !!AVK.me.B.mesh.userData.toonOn !== (localStorage.getItem('companion_av3dMeToon') !== 'false' && !!AVK.vrmMode)) avkMeToon(); } catch (e) { quietErr(e); }
  if (AVK.jig) AVK.jig(dt);
  B.root.updateMatrixWorld(true);
  // deine Hände: flach auf ihrer echten Haut (Oberfläche aus ihrem Modell), Finger folgen der Rundung
  if (AVK.me && AVK.me.rig.contact && B.isVrm && !AVK.blend && localStorage.getItem('companion_av3dContact') !== 'false') {
    AVK.surfTick++; AVK.surfSlow = false;   // ihre Haut neu abtasten: sie hat sich in diesem Bild bewegt (frühere Abfragen sahen noch die alte Haltung)
    try {
      const tg = Object.assign({ dt }, AVK.hisTargets || {}); if (tg.noContact) Object.keys(tg.noContact).forEach(sd => { if (tg.noContact[sd]) delete tg[sd]; });
      // Bildrate knapp (unter ~28 Bilder/s): Kontakt nur jedes zweite Bild neu rechnen, dazwischen das letzte Ergebnis halten
      AVK.dtAvg = (AVK.dtAvg || dt) + (dt - (AVK.dtAvg || dt)) * 0.05; AVK.cPar = !AVK.cPar;
      if (AVK.dtAvg > 1 / 28 && AVK.cPar && AVK.me.rig.contactReuse && !AVK.blend && !window.__noReuse) AVK.me.rig.contactReuse(tg);
      else AVK.me.rig.contact(tg, avkSurfQuery, /ride|Lie/.test(AVK.pose));
    } catch (e) { console.warn(e); }
    // Sicherheitsnetz: steckt deine Hand oder dein Unterarm trotzdem in ihr (Stelle nicht sauber erreichbar), Stelle eine Weile meiden
    try {
      const HB = AVK.me.B.bones, now = performance.now() / 1000, Sx = AVK.hisH; AVK.hisBlock = AVK.hisBlock || {};
      if (Sx) ['L', 'R'].forEach(sd => {
        const S = Sx[sd]; if (!S || !S.kind || S.kind === 'own' || !AVK.hisTargets || !AVK.hisTargets[sd]) return;
        const w = HB['wrist.' + sd].getWorldPosition(new T.Vector3()), el = HB['lowerarm01.' + sd].getWorldPosition(new T.Vector3()), f3 = HB['finger3-3.' + sd];
        const pts = [w, el.clone().lerp(w, 0.5)]; [2, 3, 4, 5].forEach(fi => { const fb = HB['finger' + fi + '-3.' + sd]; if (fb) pts.push(fb.userData.tail.clone().sub(fb.userData.head).applyMatrix4(fb.matrixWorld)); });
        let worst = 0; pts.forEach(pt => { const q = avkSurfQuery(pt); if (!q) return; const dd = pt.clone().sub(q.p).dot(q.n); if (q.p.distanceTo(pt) < 0.15 && -dd > 0.7 * q.p.distanceTo(pt)) worst = Math.min(worst, dd); });
        S.bad = worst < -0.018 ? (S.bad || 0) + dt : Math.max(0, (S.bad || 0) - dt);
        if (S.bad > 0.3) { AVK.hisBlock[sd + S.kind] = now + 15; S.until = now; S.bad = 0; }
      });
    } catch (e) { quietErr(e); }
  }
  if (AVK.hair) AVK.hair.step(dt, AV.camera.position);
}
// Handlung -> Stellung und zweite Hand (aus dem, was gerade gesagt/erzählt wird)
const AVK_POSE_RX = [
  ['blowLie', /((du liegst|auf dem rücken|leg dich hin|legst dich|im liegen|zwischen deine(n)? beine)[^.!?]{0,80}(blas\w*|bläs\w*|lutsch\w*|mund|zunge|lippen|leckt)|(blas\w*|bläs\w*|lutsch\w*|leckt)[^.!?]{0,60}(während du liegst|im liegen|zwischen deinen beinen))/i],
  ['titsLie', /((du liegst|auf dem rücken|im liegen|zwischen deine(n)? beine)[^.!?]{0,80}(brüste|titten|busen))/i],
  ['doggy', /\b(doggy|von hinten|auf allen vieren|vierfüßler\w*|hündchen\w*|streckt (dir )?(ihren|den) (po|hintern|arsch) entgegen|nimm mich von hinten|nimmst mich von hinten|nimmt (sie|dich) von hinten)/i],
  ['carry', /\b(hebst (sie|mich) hoch|hebt (sie|dich|mich) hoch|trägst (sie|mich)|im stehen|auf (deinen|den) arm(en)?|(schlingt|schlinge|legt) (sie )?(ihre|die|meine) beine um (dich|deine hüfte|deine taille)|beine um deine (hüfte|taille)|gegen die wand)/i],
  ['mission', /\b(leg dich auf mich|komm auf mich|nimm mich von vorn\w*|missionar\w*|(liegt|legt sich|lege mich|liege) (auf den|auf dem) rücken|spreizt (ihre|die|meine) beine|zwischen (ihre|meine) (beine|schenkel)|du (liegst|kniest) (auf|über) (ihr|mir)|über ihr|auf ihr liegst|kniest (dich )?zwischen)/i],
  ['tits', /\b(titten\w*fick|tittenfick|zwischen (ihre|ihren|meine|meinen|deine|deinen|die) (brüste|titten)|zwischen den brüsten|mit (ihren|meinen) (brüsten|titten) (um|reib|massier|verwöhn)|busen\w* (um|reib))/i],
  ['ride', /\b(reit\w*|setz\w* (mich|sich)( \S+){0,3} auf (dich|ihn|deinen|deinem)|setzt sich auf (dich|ihn|deinen)|auf dir|auf dich drauf|lässt sich (auf|in) |in (sich|mich) (hinein|rein)|cowgirl|auf deinem schoß|nimmt dich in sich|sinkt auf dich)/i],
  ['blow', /\b(nehm\w* (dich|ihn)( \S+){0,2} in (den|meinen|ihren) mund|blas\w*|bläs\w*|lutsch\w*|in den mund|in ihren mund|in meinen mund|mit (den|ihren|meinen) lippen|leckt (an )?(dir|dich|deinem|deine|ihn|die spitze|die eichel)|zunge (um|an|über) (die eichel|die spitze|deinen|dich)|saugt|schluck\w*|deepthroat|tief in (ihren|den) hals)/i],
  ['hand', /\b(wichs\w*|mit der hand|in die hand|in ihre hand|in seine hand|ihre hand (um|an)|umfasst (dich|ihn|deinen)|massiert (dich|ihn|deinen schwanz)|streichelt (dich|ihn|deinen schwanz)|reibt (dich|ihn|deinen))/i],
];
const AVK_HAND_RX = [
  ['oil', /\b(öl|öle|ölt|ölen|einöl\w*|eingeölt\w*|massageöl\w*|ölig\w*|ölflasche\w*|ölfläschchen)\b/i],
  ['balls', /\b(eier|hoden|sack)\b/i],
  ['nipple', /\b(nippel|brustwarze\w*)\b.*\b(kneif|zwirbel|zieht|zupf|dreht)|\b(kneif|zwirbel)\w*\b.*\b(nippel|brustwarze)/i],
  ['stroke', /\b(streichelt|streicht|fährt|massiert|knetet|berührt)\b.*\b(sich|ihre (brust|brüste|titten|haut|hüfte|schenkel))/i],
  ['whip', /\b(peitsch\w*|auspeitsch\w*|gerte|flogger|reitgerte)\b/i],
  ['slap', /\b(klaps\w*|schlägt|schlag(e|en|t)?|klatsch\w*|haut dir|gibt dir einen|ohrfeig\w*|spank\w*|versohl\w*)\b/i],
];
function avkFromText(text, fromUser) {
  if (!text || !AVK.on) return;
  const tx = String(text);
  // Stellung folgt der Handlung - auch nach einer Auswahl im Menü (die gilt als Start, nicht als Sperre: vorher blieb die App
  // danach für immer dabei). Dein eigener Wunsch („Reite mich") wirkt sofort, sonst frühestens alle 20 s (Menü-Wahl: 45 s).
  {
    const hit = AVK_POSE_RX.find(([, rx]) => rx.test(tx)), since = performance.now() - (AVK.poseAt || 0);
    const wait = fromUser ? 2500 : AVK.poseMode === 'auto' ? 20000 : 45000;
    if (hit && hit[0] !== AVK.pose && since > wait && (AVK.vrmMode || !/tits|doggy|Lie|mission|carry/.test(hit[0]))) { avkSwitch(hit[0]); try { logEvent('msg', { role: 'system', text: '3D: Stellung ' + hit[0] + (fromUser ? ' (dein Wunsch)' : ' (aus der Handlung)') }); } catch (e) { quietErr(e); } }
  }
  if (fromUser) return;
  // Kleidung nach dem Gespräch: ausziehen / anziehen (mit kleiner Bewegung)
  try { const sx = avkStripFromText(tx); if (sx) avkStripStart(sx.mode, sx.parts); } catch (e) { quietErr(e); }
  const h = AVK_HAND_RX.find(([, rx]) => rx.test(tx));
  if (h) { AVK.hand2 = h[0]; AVK.hand2Until = performance.now() + (h[0] === 'oil' ? 32000 : /slap|whip/.test(h[0]) ? 16000 : 12000); }
}
function avkSwitch(pose) {
  // kurz schwarz, neue Stellung einrichten und einschwingen lassen, dann wieder aufblenden (kein Überblenden mehr - das sah verdreht aus)
  const v = avView ? avView() : null, names = { hand: 'Mit der Hand', blow: 'Mit dem Mund', ride: 'Sie reitet dich', tits: 'Zwischen ihren Brüsten', doggy: 'Von hinten', blowLie: 'Du liegst - sie bläst', titsLie: 'Du liegst - zwischen ihren Brüsten', mission: 'Sie liegt - du kniest zwischen ihren Beinen', carry: 'Du trägst sie im Stehen' };
  let f = document.getElementById('avkFade');
  if (!f && v) { f = document.createElement('div'); f.id = 'avkFade'; f.style.cssText = 'position:absolute; inset:0; background:#000; opacity:0; pointer-events:none; transition:opacity .22s ease; z-index:5;'; const c = document.getElementById('av3dCanvas'); if (c && c.parentNode === v) c.insertAdjacentElement('afterend', f); else v.appendChild(f); }
  AVK.blend = null;
  const fade = localStorage.getItem('companion_av3dBlend') !== 'false';
  if (f && fade) f.style.opacity = '1';
  clearTimeout(AVK.switchT);
  AVK.switchT = setTimeout(() => {
    try {
      avkSetPose(pose);
      if (AVK.hair && AVK.hair.reset) AVK.hair.reset();
      for (let i = 0; i < 45; i++) avkPlace(0.5, 1 / 30);
      if (AVK.B && AVK.B.isVrm) { try { AVK.B.vrm.springBoneManager.reset(); } catch (e) { quietErr(e); } for (let i = 0; i < 15; i++) avkPlace(0.5, 1 / 30); }
      AVK.camS = null;
    } catch (e) { console.warn(e); }
    if (f) setTimeout(() => { f.style.opacity = '0'; }, 60);
    avHint(names[pose]);
  }, fade ? 240 : 0);
}
function avkCamera(t) {
  const T = AV.T, cam = AV.camera, b = AVK.base, ch = AVK.chest || b, hd = AVK.head || b;
  let pos, at;
  const pose = AVK.pose;
  const eye = AVK.me && AVK.me.kp && AVK.me.kp.eye;
  if (AV.camMode === 0 && eye) {
    pos = eye.clone();
    at = pose === 'ride' ? b.clone().add(new T.Vector3(0, 0.5, -0.05)) : pose === 'blowLie' ? b.clone().add(new T.Vector3(0, 0.16, -0.1)) : pose === 'titsLie' ? b.clone().add(new T.Vector3(0, 0.24, -0.12)) : pose === 'blow' ? b.clone().add(new T.Vector3(0, -0.12, -0.25)) : pose === 'tits' ? b.clone().add(new T.Vector3(0, 0.08, -0.22)) : pose === 'doggy' ? b.clone().add(new T.Vector3(0, -0.06, -0.38)) : pose === 'mission' ? b.clone().add(new T.Vector3(0, -0.08, -0.42)) : pose === 'carry' ? hd.clone().add(new T.Vector3(0, 0.03, 0)) : b.clone().lerp(hd, 0.72);
  } else if (AV.camMode === 2 && AVK.me) {
    const c = ch.clone().lerp(b, 0.5); c.y = (Math.max(hd.y, b.y) + Math.min(ch.y, b.y)) / 2 - 0.05; c.x = 0;
    pos = c.clone().add(new T.Vector3(1.75, 0.25, pose === 'ride' || /Lie/.test(pose) ? 0.35 : 0.1)); at = c;
  } else if (AV.camMode === 1 && AVK.me && (pose === 'blowLie' || pose === 'titsLie')) { pos = hd.clone().add(new T.Vector3(-0.42, pose === 'blowLie' ? 0.2 : 0.06, 0.55)); at = hd.clone().add(new T.Vector3(0, pose === 'blowLie' ? -0.08 : -0.1, 0)); }
  else if (AV.camMode === 1 && AVK.me && pose === 'mission') { pos = hd.clone().add(new T.Vector3(0.18, 0.38, 0.42)); at = hd.clone().add(new T.Vector3(0, -0.02, 0.04)); }
  else if (AV.camMode === 1 && AVK.me && pose === 'carry') { pos = hd.clone().add(new T.Vector3(0.7, 0.04, -0.22)); at = hd.clone().add(new T.Vector3(0, -0.08, 0.02)); }
  else if (AV.camMode === 1 && AVK.me && pose === 'doggy') { const fw = (AVK.herKp && AVK.herKp.fwd) || new T.Vector3(0, 0, -1); pos = hd.clone().addScaledVector(fw, 0.55).add(new T.Vector3(0.18, -0.12, 0)); at = hd.clone().add(new T.Vector3(0, -0.06, 0)); }
  else if (AV.camMode === 1 && AVK.me && pose !== 'ride') { pos = hd.clone().add(new T.Vector3(0.48, 0.12, 0.3)); at = hd.clone().add(new T.Vector3(0, 0.0, 0.05)); }
  else if (AV.camMode === 0) {
    if (pose === 'ride') { pos = b.clone().add(new T.Vector3(0, 0.3, 0.8)); at = b.clone().add(new T.Vector3(0, 0.48, 0)); }
    else if (pose === 'blow') { pos = b.clone().add(new T.Vector3(0, 0.45, 0.14)); at = b.clone().add(new T.Vector3(0, -0.06, -0.3)); }
    else { pos = b.clone().add(new T.Vector3(0, 0.62, 0.2)); at = b.clone().add(new T.Vector3(0, 0.02, -0.38)); }
  } else if (AV.camMode === 1) { pos = hd.clone().add(new T.Vector3(0.14, 0.06, 0.4)); at = hd.clone().add(new T.Vector3(0, 0.03, 0)); }
  else { pos = ch.clone().add(new T.Vector3(1.2, 0.15, 0.55)); at = ch.clone().add(new T.Vector3(0, -0.15, 0.15)); }
  if (AV.camMode === 0 && eye) {
    // aus deinen Augen: Ziehen bzw. Handy drehen = umschauen (der Kopf dreht sich, die Kamera bleibt in dir)
    const g = AVK.gyro && AVK.gyro.on ? AVK.gyro : { yaw: 0, pitch: 0 };
    const dir = at.clone().sub(pos); const len = dir.length() || 1; dir.normalize();
    const yaw = (AVK.lookYaw || 0) + g.yaw, pitch = Math.max(-1.2, Math.min(1.2, (AVK.lookPitch || 0) + g.pitch));
    dir.applyAxisAngle(new T.Vector3(0, 1, 0), yaw);
    const side = new T.Vector3(0, 1, 0).cross(dir).normalize(); if (side.lengthSq() > 1e-6) dir.applyAxisAngle(side, -pitch);
    at = pos.clone().addScaledVector(dir, len);
  } else {
    const piv = new T.Vector3(0, 0, ch.z);
    const rel = pos.clone().sub(piv); rel.applyAxisAngle(new T.Vector3(0, 1, 0), AV.yaw); pos = piv.add(rel);
  }
  // eigener Zoom (zwei Finger / Mausrad), je Kameraansicht gemerkt: außen rückt die Kamera vor/zurück, aus deinen Augen ändert sich das Sichtfeld
  const zm = avZoomGet(AV.camMode), pov = AV.camMode === 0 && eye;
  if (!pov && Math.abs(zm - 1) > 0.01) pos = at.clone().add(pos.clone().sub(at).multiplyScalar(zm));
  pos.y += Math.sin(t * 0.4) * 0.004;
  // aus deinen Augen etwas weiter (wie echtes Sehen), sonst normal; nahe Ebene klein, damit nichts abgeschnitten wird
  const fov = AV.camMode === 0 && eye ? Math.max(38, Math.min(100, 64 * zm)) : 50, near = AV.camMode === 0 && eye ? 0.085 : 0.05;   // aus seinen Augen: sein eigener Kopf liegt vor der nahen Ebene und bleibt unsichtbar
  if (cam.fov !== fov || cam.near !== near) { cam.fov = fov; cam.near = near; cam.updateProjectionMatrix(); }
  // weich nachführen: kleine Zitter aus Körper und Takt verschwinden, große Wechsel springen sofort
  const C = AVK.camS || (AVK.camS = { p: pos.clone(), a: at.clone(), t, m: AV.camMode });
  const cdt = Math.max(0, Math.min(0.1, t - C.t)); C.t = t;
  if (C.m !== AV.camMode || (C.p.distanceTo(pos) > 0.6 && !AVK.blend) || AVKE.on || (AVK.gyro && AVK.gyro.on) || AV.xr) { C.p.copy(pos); C.a.copy(at); C.m = AV.camMode; }
  else { const pov = AV.camMode === 0 && eye, bl = AVK.blend ? 0.25 : 1, kp = 1 - Math.exp(-cdt * (pov ? 16 : 6) * bl), ka = 1 - Math.exp(-cdt * (pov ? 12 : 5) * bl); C.p.lerp(pos, kp); C.a.lerp(at, ka); }
  cam.position.copy(C.p); cam.lookAt(C.a);
}
// ---------- Eigene VRM-Figuren im Zimmer: Stellungen, dein Körper, Penis ----------
// Normalisierte VRM-Knochen haben (wie der Baukasten) achsen-ausgerichtete Ruhelagen.
// VRM 0.x ist nach rotateVRM0 um 180° gedreht: dort X- und Z-Drehungen umkehren (k0).
const AVK_CLOTH_RX = /CLOTH|Shoes|Accessory|Socks|Glove|Tops|Bottoms|Onepiece|Underwear|Inner|Bra|Pants|Skirt|Jacket|Coat|Dress|Shirt/i;
function avkVrmNudeMap() { try { return JSON.parse(localStorage.getItem('companion_vrmNude') || '{}'); } catch (e) { return {}; } }
// an/aus gilt je Figur und Modell (vorher je Modell - teilten sich Figuren ein Modell, zog die eine die andere mit aus)
function avkNudeKey(key, fig) { return (fig || AV.figId || '') + '|' + key; }
function avkVrmNude(key, meta, fig) { const m = avkVrmNudeMap(); if (meta && meta.sexual === false) return false; const fk = avkNudeKey(key, fig); const v = m[fk] !== undefined ? m[fk] : m[key]; return v === undefined ? AVK.intact !== false : !!v; }
function avkSetNude(key, val, fig) { const m = avkVrmNudeMap(); m[avkNudeKey(key, fig)] = !!val; safeSet('companion_vrmNude', JSON.stringify(m)); }
// Ist unter der Kleidung ein ganzer Körper? Viele Modelle sparen die verdeckten
// Stellen ein - ausgezogen fehlen dann Bauch, Hüfte oder Beine. Geprüft wird,
// ob die Haut rund um Rumpf und Oberschenkel lückenlos ist.
function avkVrmBodyIntact(vrm) {
  try {
    const T = AV.T, V = (x, y, z) => new T.Vector3(x, y, z), B = n => vrm.humanoid.getNormalizedBoneNode(n);
    vrm.humanoid.resetNormalizedPose(); vrm.update(0); vrm.scene.updateMatrixWorld(true);
    const wp = n => B(n).getWorldPosition(V());
    const hips = wp('hips'), chest = wp(B('upperChest') ? 'upperChest' : 'chest'), ul = wp('leftUpperLeg'), ur = wp('rightUpperLeg'), kl = wp('leftLowerLeg'), kr = wp('rightLowerLeg');
    const y0 = Math.min(ul.y, ur.y) - 0.02, y1 = chest.y, NS = 6, NA = 16, bins = new Set();
    const thigh = [{ c: ul.clone().lerp(kl, 0.5), n: 0 }, { c: ur.clone().lerp(kr, 0.5), n: 0 }];
    const v = V(0, 0, 0);
    vrm.scene.traverse(o => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
      const ms = [].concat(o.material);
      if (ms.some(m => m && (/HAIR|FACE|EYE|Mouth|Brow/i.test(m.name || '') || (AVK_CLOTH_RX.test(m.name || '') && !/SKIN|BODY/i.test(m.name || ''))))) return;
      const n = o.geometry.attributes.position.count, step = Math.max(1, Math.floor(n / 30000));
      for (let i = 0; i < n; i += step) {
        o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld);
        thigh.forEach(t => { if (Math.abs(v.y - t.c.y) < 0.04 && Math.hypot(v.x - t.c.x, v.z - t.c.z) < 0.12) t.n++; });
        if (v.y < y0 || v.y > y1) continue;
        const dx = v.x - hips.x, dz = v.z - hips.z; if (Math.hypot(dx, dz) > 0.3) continue;
        const sl = Math.min(NS - 1, Math.floor((v.y - y0) / (y1 - y0) * NS)), an = Math.floor(((Math.atan2(dz, dx) + Math.PI) / (2 * Math.PI)) * NA) % NA;
        bins.add(sl * NA + an);
      }
    });
    const cov = bins.size / (NS * NA);
    return { intact: cov >= 0.85 && thigh.every(t => t.n >= 12), cov };
  } catch (e) { return { intact: true, cov: -1 }; }
}
function avkVrmClothes(vrm, nude) {
  let n = 0;
  vrm.scene.traverse(o => { if (!o.isMesh) return; const ms = [].concat(o.material); const cloth = ms.length && ms.every(m => m && AVK_CLOTH_RX.test(m.name || '') && !/SKIN|FACE|HAIR|EYE/i.test(m.name || '')); if (cloth) { o.visible = !nude; n++; } });
  return n;
}
function avkVrmCalib(vrm) {
  const T = AV.T, V = (x, y, z) => new T.Vector3(x, y, z), B = n => vrm.humanoid.getNormalizedBoneNode(n);
  vrm.humanoid.resetNormalizedPose(); vrm.scene.position.set(0, 0, 0); vrm.update(0); vrm.scene.updateMatrixWorld(true);
  const wp = n => B(n).getWorldPosition(V());
  const head = wp('head'), hips = wp('hips');
  const s = Math.max(0.6, (head.y - hips.y) / 0.62);
  // Mund: Mitte der Mundinnen-Fläche (VRoid: FaceMouth), sonst Schätzung vor dem Kopf
  let sum = V(0, 0, 0), cnt = 0; const v = V(0, 0, 0);
  vrm.scene.traverse(o => {
    if (!o.isSkinnedMesh) return;
    const mats = [].concat(o.material), g = o.geometry, idx = g.index;
    const groups = g.groups && g.groups.length ? g.groups : [{ start: 0, count: idx ? idx.count : g.attributes.position.count, materialIndex: 0 }];
    groups.forEach(gr => {
      const m = mats[gr.materialIndex || 0]; if (!m || !/FaceMouth|Mouth/i.test(m.name || '')) return;
      const seen = new Set();
      for (let i = gr.start; i < gr.start + gr.count && seen.size < 4000; i++) { const vi = idx ? idx.getX(i) : i; if (seen.has(vi)) continue; seen.add(vi); o.getVertexPosition(vi, v); v.applyMatrix4(o.matrixWorld); sum.add(v); cnt++; }
    });
  });
  let mouth = cnt ? sum.divideScalar(cnt).add(V(0, 0, 0.012 * s)) : head.clone().add(V(0, 0.035 * s, 0.075 * s));
  if (mouth.distanceTo(head) > 0.25 * s) mouth = head.clone().add(V(0, 0.035 * s, 0.075 * s));
  // Brustwarzen: VRoid-Brustknochen (J_Sec_L_Bust2), sonst Schätzung
  const chestN = B('upperChest') ? 'upperChest' : 'chest';
  const cpos = wp(chestN);
  let bl = null, br = null;
  vrm.scene.traverse(o => { const n = o.name || ''; if (/Bust.?2/i.test(n) || /Bust2/i.test(n)) { const p = o.getWorldPosition(V()); if (p.x > 0) bl = bl || p; else br = br || p; } });
  const nipL = bl ? bl.add(V(0, -0.005, 0.02 * s)) : cpos.clone().add(V(0.07 * s, -0.03 * s, 0.1 * s));
  const nipR = br ? br.add(V(0, -0.005, 0.02 * s)) : cpos.clone().add(V(-0.07 * s, -0.03 * s, 0.1 * s));
  const ul = wp('leftUpperLeg'), ur = wp('rightUpperLeg');
  const crotch = ul.clone().add(ur).multiplyScalar(0.5).add(V(0, -0.075 * s, 0.0));
  const loc = (n, p) => p.clone().applyMatrix4(B(n).matrixWorld.clone().invert());
  const arm = B('rightLowerArm') && B('rightHand') ? wp('rightUpperArm').distanceTo(wp('rightLowerArm')) + wp('rightLowerArm').distanceTo(wp('rightHand')) : 0.45 * s;
  const thighLen = wp('leftUpperLeg').distanceTo(wp('leftLowerLeg')), shinLen = wp('leftLowerLeg').distanceTo(wp('leftFoot'));
  const crotchDrop = ul.clone().add(ur).multiplyScalar(0.5).y - crotch.y;
  return {
    s, chestN, arm, thighLen, shinLen, crotchDrop,
    mouth: loc('head', mouth), top: loc('head', head.clone().add(V(0, 0.16 * s, -0.02 * s))),
    nipL: loc(chestN, nipL), nipR: loc(chestN, nipR), crotch: loc('hips', crotch),
    hipL: loc('hips', hips.clone().add(V(0.13 * s, 0.0, 0))), hipR: loc('hips', hips.clone().add(V(-0.13 * s, 0.0, 0))),
  };
}
// Eigenheiten einer Figur: aus ihren Eigenschaften (forsch, zart, verspielt) plus
// einem festen Zufall je Figur - so bewegt sich jede ein bisschen anders.
function avkPersona(figId) {
  let dom = 0, soft = 0, play = 0;
  try {
    const f = getFigure(figId), v = f && latestVersion(f);
    if (v && typeof traitScore === 'function') {
      const sc = w => Math.max(0, Math.min(1, (traitScore(v, w) - 18) / 54));
      dom = sc(['führ', 'fuehrt', 'dominant', 'streng', 'selbstbewusst', 'fordernd', 'befiehl', 'herrin', 'bestimmt', 'direkt', 'ungeduldig']);
      soft = sc(['zärtlich', 'zaertlich', 'warm', 'sanft', 'leise', 'liebevoll', 'flüster', 'zurueckhaltend', 'zurückhaltend', 'schüchtern', 'fuersorglich', 'fürsorglich']);
      play = sc(['verspielt', 'frech', 'humor', 'neck', 'lustig', 'albern', 'kokett']);
    }
  } catch (e) { quietErr(e); }
  let h = 2166136261; String(figId || 'x').split('').forEach(c => { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; });
  const rnd = () => { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return (h % 100000) / 100000; };
  return {
    dom, soft, play,
    energy: 0.85 + 0.35 * dom + 0.25 * play - 0.25 * soft + 0.15 * rnd(),
    gest: 0.4 + 0.35 * play + 0.25 * dom - 0.2 * soft + 0.15 * rnd(),
    gaze: Math.min(0.92, 0.6 + 0.25 * dom - 0.2 * soft + 0.1 * rnd()),
    tiltSide: rnd() < 0.5 ? -1 : 1, tiltAmt: 0.07 + 0.08 * play + 0.06 * soft + 0.04 * rnd(),
    smile: 0.15 + 0.25 * play + 0.1 * soft - 0.08 * dom + 0.1 * rnd(),
    blink: 2.6 + 2.2 * rnd(), sway: 0.7 + 0.6 * rnd(), ph: rnd() * 10,
    pref: { ownThigh: 0.6 + rnd(), hip: 0.5 + rnd(), breast: 0.4 + rnd() + 0.4 * play, himThigh: 0.6 + rnd(), himChest: 0.7 + rnd(), himBelly: 0.5 + rnd(), himKnee: 0.4 + rnd() * 0.8 },
  };
}
function avkVrmRig(vrm, cal) {
  const T = AV.T, V = (x, y, z) => new T.Vector3(x, y, z), B = n => vrm.humanoid.getNormalizedBoneNode(n);
  const k0 = (vrm.meta && vrm.meta.metaVersion === '0') ? -1 : 1, s0 = cal.s;
  const R = (n, x, y, z) => { const b = B(n); if (b) b.rotation.set(x * k0, y, z * k0); };
  const Radd = (n, x, y, z) => { const b = B(n); if (b) { const q = new T.Quaternion().setFromEuler(new T.Euler(x * k0, y, z * k0)); b.quaternion.multiply(q); } };
  const W = (n, l) => l.clone().applyMatrix4(B(n).matrixWorld);
  const mid = (a, b, k) => B(a).getWorldPosition(V()).lerp(B(b).getWorldPosition(V()), k);
  const keyPoints = () => ({
    mouth: W('head', cal.mouth), head: B('head').getWorldPosition(V()), headTop: W('head', cal.top), crotch: W('hips', cal.crotch),
    nipL: W(cal.chestN, cal.nipL), nipR: W(cal.chestN, cal.nipR), hipL: W('hips', cal.hipL), hipR: W('hips', cal.hipR),
    shR: B('rightUpperArm').getWorldPosition(V()), shL: B('leftUpperArm').getWorldPosition(V()), arm: cal.arm, thighLen: cal.thighLen, shinLen: cal.shinLen, crotchDrop: cal.crotchDrop,
    thighL: mid('leftUpperLeg', 'leftLowerLeg', 0.45), thighR: mid('rightUpperLeg', 'rightLowerLeg', 0.45),
    hips: B('hips').getWorldPosition(V()), chestP: B(cal.chestN).getWorldPosition(V()), s: s0,
  });
  const sceneQ = () => vrm.scene.getWorldQuaternion(new T.Quaternion());
  const aim = (bone, child, target) => { if (!bone || !child) return; bone.updateWorldMatrix(true, true); const bp = bone.getWorldPosition(V()), cp = child.getWorldPosition(V()); const dq = new T.Quaternion().setFromUnitVectors(cp.sub(bp).normalize(), target.clone().sub(bp).normalize()); const pq = bone.parent.getWorldQuaternion(new T.Quaternion()); bone.quaternion.premultiply(pq.clone().invert().multiply(dq).multiply(pq)); bone.updateWorldMatrix(false, true); };
  const limb = (u, l, e, target, pole) => {
    const U = B(u), L = B(l), E = B(e); if (!U || !L || !E) return;
    U.quaternion.identity(); L.quaternion.identity(); U.updateWorldMatrix(true, true);
    const A = U.getWorldPosition(V()), E0 = L.getWorldPosition(V()), W0 = E.getWorldPosition(V());
    const l1 = A.distanceTo(E0), l2 = E0.distanceTo(W0);
    const toT = target.clone().sub(A); let d = toT.length(); d = Math.max(Math.abs(l1 - l2) + 0.01, Math.min(l1 + l2 - 0.004, d));
    const dir = toT.normalize(); const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const pd = pole.clone().sub(A); pd.sub(dir.clone().multiplyScalar(pd.dot(dir))).normalize();
    aim(U, L, A.clone().addScaledVector(dir, a).addScaledVector(pd, h)); aim(L, E, A.clone().addScaledVector(dir, d));
  };
  const FING = ['Index', 'Middle', 'Ring', 'Little'], SEG = ['Proximal', 'Intermediate', 'Distal'];
  const fist = (sd, amt) => FING.forEach((f, i) => SEG.forEach((sg, j) => R(sd + f + sg, 0, 0, (sd === 'right' ? 1 : -1) * amt[j] * (1 + i * 0.04))));
  // lockere Finger: jede Hand leicht unterschiedlich gekrümmt, kleine Eigenbewegung
  const softFingers = (sd, c, t) => FING.forEach((f, i) => SEG.forEach((sg, j) => R(sd + f + sg, 0, 0, (sd === 'right' ? 1 : -1) * (c * [1, 1.25, 0.75][j] * (0.85 + i * 0.12) + 0.04 * Math.sin(t * 0.9 + i * 0.7 + (sd === 'left' ? 1 : 0))))));
  const thumb = (sd, a) => { const m = sd === 'right' ? 1 : -1; R(sd + 'ThumbMetacarpal', 0, m * 0.55 * a, m * 0.25 * a); R(sd + 'ThumbProximal', 0, m * 0.5 * a, 0); R(sd + 'ThumbDistal', 0, m * 0.4 * a, 0); };
  const fistCircle = sd => { const n1 = B(sd + 'MiddleProximal'), n2 = B(sd + 'MiddleIntermediate'), n3 = B(sd + 'MiddleDistal'); if (!n1 || !n2 || !n3) return null; const a = n1.getWorldPosition(V()), b = n2.getWorldPosition(V()), c = n3.getWorldPosition(V()); const tip = n3.children[0] ? n3.children[0].getWorldPosition(V()) : c.clone().add(c.clone().sub(b).multiplyScalar(0.8)); const ab = b.clone().sub(a), ac = tip.clone().sub(a), n = V(0, 0, 0).crossVectors(ab, ac); const nn = n.lengthSq(); if (nn < 1e-10) return null; const off = V(0, 0, 0).crossVectors(n, ab).multiplyScalar(ac.lengthSq()).add(V(0, 0, 0).crossVectors(ac, n).multiplyScalar(ab.lengthSq())).multiplyScalar(1 / (2 * nn)); return { c: a.clone().add(off), r: off.length() }; };
  const P = avkPersona(AVK.figId);
  let s_pen = null;
  const st = { t: 0, blinkAt: 2, blinkT: -1, look: null, glanceAt: 3, glance: null, wristOff: {}, pokeT: 0, fistR: 0, q: {}, ex: {}, P }; AVK.vst = st;
  // ---------- Glätten: jedes Gelenk läuft gefedert hinter seinem Ziel her ----------
  const smooth = (names, rate, dt) => {
    const a = 1 - Math.exp(-dt * rate);
    names.forEach(n => {
      const b = B(n); if (!b) return;
      const prev = st.q[n];
      if (prev) { prev.slerp(b.quaternion, a); b.quaternion.copy(prev); }
      else st.q[n] = b.quaternion.clone();
    });
  };
  // zweistufig geglättet (wie eine gedämpfte Feder): neue Ziele starten sanft statt mit einem Ruck
  const smooth2 = (names, rate, dt) => {
    const a1 = 1 - Math.exp(-dt * rate * 1.7);
    st.q2 = st.q2 || {};
    names.forEach(n => {
      const b = B(n); if (!b) return;
      const m = st.q2[n], o = st.q[n];
      if (m && o) { m.slerp(b.quaternion, a1); o.slerp(m, a1); b.quaternion.copy(o); }
      else { st.q2[n] = b.quaternion.clone(); st.q[n] = b.quaternion.clone(); }
    });
  };
  const ARM = sd => [sd + 'Shoulder', sd + 'UpperArm', sd + 'LowerArm', sd + 'Hand'];
  const FINGERS = sd => FING.flatMap(f => SEG.map(s => sd + f + s)).concat([sd + 'ThumbMetacarpal', sd + 'ThumbProximal', sd + 'ThumbDistal']);
  // ---------- Greifen (rechts: am Penis; links: beidhändig an der Wurzel) ----------
  // ---------- Greifen: Finger liegen bündig um den Schaft (jedes Glied auf dem Umfang) ----------
  // Fingerlängen einmal messen; Krümmung je Glied aus dem Schaftradius: ein Glied der Länge l auf einem
  // Kreis mit Radius rho überspannt 2·asin(l/2rho) - so liegen alle Gelenke genau auf dem Umfang.
  const fingerGeom = sd => {
    st.fg = st.fg || {}; if (st.fg[sd]) return st.fg[sd];
    const o = {};
    FING.forEach(f => { const a = B(sd + f + 'Proximal'), b = B(sd + f + 'Intermediate'), c = B(sd + f + 'Distal'); if (!a || !b || !c) return; const pa = a.getWorldPosition(V()), pb = b.getWorldPosition(V()), pc = c.getWorldPosition(V()); const l1 = pa.distanceTo(pb), l2 = pb.distanceTo(pc); const l3 = c.children[0] ? c.children[0].getWorldPosition(V()).distanceTo(pc) : 0.85 * l2; o[f] = [l1, l2, l3]; });
    const ip = B(sd + 'IndexProximal'), lp = B(sd + 'LittleProximal');
    o.width = ip && lp ? ip.getWorldPosition(V()).distanceTo(lp.getWorldPosition(V())) : 0.05 * s0;
    o.fr = Math.max(0.0055 * s0, Math.min(0.0095 * s0, (o.Middle ? o.Middle[1] : 0.025 * s0) * 0.34));
    const tp = B(sd + 'ThumbProximal'), td = B(sd + 'ThumbDistal'); o.thumb = tp && td ? tp.getWorldPosition(V()).distanceTo(td.getWorldPosition(V())) : 0.03 * s0;
    st.fg[sd] = o; AVK.handGeom = o; return o;
  };
  const wrapFingers = (sd, rho) => {
    const G = fingerGeom(sd), m = sd === 'right' ? 1 : -1;
    FING.forEach((f, i) => {
      const L = G[f]; if (!L) return;
      const r = rho * (1 + 0.02 * i);   // kleiner Finger etwas weiter außen (Hand ist leicht schräg)
      const th = L.map(l => 2 * Math.asin(Math.min(0.999, l / (2 * r))));
      const tot = th[0] + th[1] + th[2], k = tot > Math.PI * 1.75 ? Math.PI * 1.75 / tot : 1;
      const ang = [th[0] / 2 * k, (th[0] + th[1]) / 2 * k, (th[1] + th[2]) / 2 * k];
      SEG.forEach((sg, j) => R(sd + f + sg, 0, 0, m * ang[j]));
    });
  };
  const circ3 = (a, b, c) => { const ab = b.clone().sub(a), ac = c.clone().sub(a), n = V(0, 0, 0).crossVectors(ab, ac); const nn = n.lengthSq(); if (nn < 1e-12) return null; const off = V(0, 0, 0).crossVectors(n, ab).multiplyScalar(ac.lengthSq()).add(V(0, 0, 0).crossVectors(ac, n).multiplyScalar(ab.lengthSq())).multiplyScalar(1 / (2 * nn)); return { c: a.clone().add(off), r: off.length() }; };
  const fingerCircle = sd => { const a = B(sd + 'MiddleProximal'), b = B(sd + 'MiddleIntermediate'), c = B(sd + 'MiddleDistal'); if (!a || !b || !c) return null; return circ3(a.getWorldPosition(V()), b.getWorldPosition(V()), c.getWorldPosition(V())); };
  // Schaftradius an einer Stelle (aus dem Penis-Profil; Eichel ist dicker)
  const shaftR = (pt, pen) => { const ud = AVK.pen && AVK.pen.userData; if (!ud || !pen) return (st.fistR || 0.02); const tt = Math.max(0, Math.min(1, pt.clone().sub(pen.base).dot(pen.axis) / pen.L)); return ud.prof ? ud.prof(tt) : ud.radius; };
  function grip(sd, point, axis, twist) {
    const m = sd === 'right' ? 1 : -1, G = fingerGeom(sd);
    const pen = s_pen; const rS = shaftR(point, pen), rho = rS + G.fr;
    wrapFingers(sd, rho); thumb(sd, 0.6);
    const zW = axis.clone().normalize();
    const base0 = V(-0.35 * m, 1, 0); base0.sub(zW.clone().multiplyScalar(base0.dot(zW))).normalize();
    const sh = B(sd + 'UpperArm').getWorldPosition(V()), pole = sh.clone().add(V(-0.35 * m * s0, -0.45 * s0, -0.25 * s0)), hand = B(sd + 'Hand');
    st.gr = st.gr || {}; const S = st.gr[sd] || (st.gr[sd] = { roll: 0, tilt: 0 });
    // eine Lage ausprobieren: Rollen um den Schaft + leichtes Schrägstellen in der Handfläche
    const place = (roll, tilt) => {
      const yW = base0.clone().applyAxisAngle(zW, roll + (twist || 0)), xW = V(0, 0, 0).crossVectors(yW, zW).normalize();
      let qW = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(xW, yW, zW));
      if (tilt) qW = new T.Quaternion().setFromAxisAngle(yW, tilt).multiply(qW);
      qW.multiply(sceneQ());
      const wo = st.wristOff[sd];
      const wrist = wo ? point.clone().add(wo) : point.clone().add(V(-0.06 * m * s0, 0.03 * s0, 0));
      for (let it = 0; it < 4; it++) {
        limb(sd + 'UpperArm', sd + 'LowerArm', sd + 'Hand', wrist, pole);
        const pq = hand.parent.getWorldQuaternion(new T.Quaternion()); hand.quaternion.copy(pq.invert().multiply(qW)); hand.updateWorldMatrix(false, true);
        const fc = fingerCircle(sd); if (!fc) break;
        const corr = point.clone().sub(fc.c); corr.sub(zW.clone().multiplyScalar(corr.dot(zW))); wrist.add(corr);
      }
      // Kosten: wie stark das Handgelenk abknickt/verdreht + Arm durch den eigenen Körper
      const w = Math.abs(hand.quaternion.w), bend = 2 * Math.acos(Math.min(1, w));
      return { cost: bend + 6 * Math.max(0, torsoHit(armPts(sd))) / s0 + 0.15 * Math.abs(roll) + 0.3 * Math.abs(tilt), wrist };
    };
    const cands = [[S.roll, S.tilt], [S.roll + 0.12, S.tilt], [S.roll - 0.12, S.tilt], [S.roll, S.tilt + 0.1], [S.roll, S.tilt - 0.1]];
    let best = null, bi = 0;
    cands.forEach(([r, tl], i) => { r = Math.max(-1.3, Math.min(1.3, r)); tl = Math.max(-0.45, Math.min(0.45, tl)); const res = place(r, tl); if (!best || res.cost < best.cost - 0.005) { best = res; bi = i; best.r = r; best.tl = tl; } });
    // langsam zur besseren Lage wandern (kein Springen), dann endgültig setzen
    const dtg = Math.min(0.1, st.dtg || 0.033);
    S.roll += (best.r - S.roll) * Math.min(1, dtg * 3); S.tilt += (best.tl - S.tilt) * Math.min(1, dtg * 3);
    const fin = place(S.roll, S.tilt);
    st.wristOff[sd] = fin.wrist.clone().sub(point);
    const fc = fingerCircle(sd); if (fc && sd === 'right') st.fistR = fc.r;
    // Feinschliff: jedes Fingerglied genau auf den Umfang legen (auch an der dickeren Eichel)
    exactFingers(sd, pen, zW, G);
    if (sd === 'right') { let lo = 0, hi = 0; FING.forEach(f => { const b = B(sd + f + 'Proximal'); if (b) { const o = b.getWorldPosition(V()).sub(point).dot(zW); lo = Math.min(lo, o); hi = Math.max(hi, o); } }); AVK.gripSpan = [lo - G.fr, hi + G.fr]; }
    // Daumen legt sich von der anderen Seite um den Schaft
    wrapThumb(sd, pen, rS + G.fr * 1.1, zW);
  }
  // Glied so drehen, dass seine Richtung (aktuell 'cur') auf 'want' zeigt
  const aimDir = (bone, cur, want) => { const dq = new T.Quaternion().setFromUnitVectors(cur.clone().normalize(), want.clone().normalize()); const pq = bone.parent.getWorldQuaternion(new T.Quaternion()); bone.quaternion.premultiply(pq.clone().invert().multiply(dq).multiply(pq)); bone.updateWorldMatrix(false, true); };
  // Fingerspitze: Endglied hat keinen Kindknochen - Richtung wie das Glied davor (Ruhelage: Versatz zum Elternknochen)
  const tipOf = (sd, bone, len) => { const d = bone.position.lengthSq() > 1e-10 ? bone.position.clone().normalize() : V(sd === 'right' ? -1 : 1, 0, 0); return d.applyQuaternion(bone.getWorldQuaternion(new T.Quaternion())).multiplyScalar(len).add(bone.getWorldPosition(V())); };
  function exactFingers(sd, pen, ax, G) {
    if (!pen || !AVK.pen) return;
    const ud = AVK.pen.userData, prof = ud.prof || (() => ud.radius);
    const C = p => pen.base.clone().addScaledVector(ax, p.clone().sub(pen.base).dot(ax));
    const rAt = p => prof(Math.max(0, Math.min(1, p.clone().sub(pen.base).dot(ax) / pen.L)));
    const a0 = B(sd + 'MiddleProximal').getWorldPosition(V()), c0 = B(sd + 'MiddleDistal').getWorldPosition(V());
    const sf = Math.sign(V(0, 0, 0).crossVectors(a0.clone().sub(C(a0)), c0.clone().sub(C(c0))).dot(ax)) || 1;
    // nächster Punkt auf dem Umfang (Radius rho) im Abstand l von K, in Umlaufrichtung; Längsversatz bleibt wie er ist
    const next = (K, cur, l, rho) => {
      const axial = cur.clone().sub(K).dot(ax), lp = Math.sqrt(Math.max(1e-8, l * l - axial * axial));
      const c = C(K), dv = K.clone().sub(c), dK = dv.length(); if (dK < 1e-6) return cur;
      const cs = Math.max(-1, Math.min(1, (dK * dK + rho * rho - lp * lp) / (2 * dK * rho)));
      const u = dv.normalize().applyAxisAngle(ax, sf * Math.acos(cs));
      return c.addScaledVector(u, rho).addScaledVector(ax, axial);
    };
    B(sd + 'Hand').updateWorldMatrix(true, true);
    FING.forEach(f => {
      const L = G[f]; if (!L) return;
      const b1 = B(sd + f + 'Proximal'), b2 = B(sd + f + 'Intermediate'), b3 = B(sd + f + 'Distal'); if (!b1 || !b2 || !b3) return;
      const K = b1.getWorldPosition(V());
      const j1 = next(K, b2.getWorldPosition(V()), L[0], rAt(K) + G.fr); aim(b1, b2, j1);
      const J1 = b2.getWorldPosition(V());
      const j2 = next(J1, b3.getWorldPosition(V()), L[1], rAt(J1) + G.fr); aim(b2, b3, j2);
      const J2 = b3.getWorldPosition(V()), tip = tipOf(sd, b3, L[2]);
      const j3 = next(J2, tip, L[2], rAt(J2) + G.fr * 0.9);
      aimDir(b3, tip.clone().sub(J2), j3.clone().sub(J2));
    });
  }
  // nächster Punkt auf dem Umfang (Radius rho) im Abstand l von K, in Umlaufrichtung sg; Längsversatz wie bei 'cur'
  const cylNext = (pen, ax, K, cur, l, rho, sg) => {
    const C = p => pen.base.clone().addScaledVector(ax, p.clone().sub(pen.base).dot(ax));
    const axial = cur.clone().sub(K).dot(ax), lp = Math.sqrt(Math.max(1e-8, l * l - axial * axial));
    const c = C(K), dv = K.clone().sub(c), dK = dv.length(); if (dK < 1e-6) return cur;
    const cs = Math.max(-1, Math.min(1, (dK * dK + rho * rho - lp * lp) / (2 * dK * rho)));
    return c.addScaledVector(dv.normalize().applyAxisAngle(ax, sg * Math.acos(cs)), rho).addScaledVector(ax, axial);
  };
  function wrapThumb(sd, pen, rt0, ax) {
    const tm = B(sd + 'ThumbMetacarpal'), tp = B(sd + 'ThumbProximal'), td = B(sd + 'ThumbDistal'); if (!tm || !tp || !td || !pen || !AVK.pen) return;
    const ud = AVK.pen.userData, prof = ud.prof || (() => ud.radius), fr = (AVK.handGeom && AVK.handGeom.fr) || 0.008 * s0;
    const axialT = p => p.clone().sub(pen.base).dot(ax) / pen.L;
    // Daumen bleibt auf dem Schaft (an der Spitze legt er sich über die Eichel)
    const clampAx = p => { const k = axialT(p); const kc = Math.max(0.04, Math.min(0.93, k)); return p.clone().addScaledVector(ax, (kc - k) * pen.L); };
    const rAt = p => prof(Math.max(0, Math.min(1, axialT(p)))) + fr * 1.1;
    const C = p => pen.base.clone().addScaledVector(ax, p.clone().sub(pen.base).dot(ax));
    const onCyl = p => { p = clampAx(p); const c = C(p); const d = p.clone().sub(c); if (d.lengthSq() < 1e-10) return p.clone(); return c.add(d.normalize().multiplyScalar(rAt(p))); };
    const a = B(sd + 'MiddleProximal').getWorldPosition(V()), c = B(sd + 'MiddleDistal').getWorldPosition(V());
    const sf = Math.sign(V(0, 0, 0).crossVectors(a.clone().sub(C(a)), c.clone().sub(C(c))).dot(ax)) || 1;
    const idx = B(sd + 'IndexProximal').getWorldPosition(V()), lit = B(sd + 'LittleProximal').getWorldPosition(V());
    const toLit = Math.sign(lit.clone().sub(idx).dot(ax)) || 1;
    tm.updateWorldMatrix(true, true);
    aim(tm, tp, onCyl(tp.getWorldPosition(V())));
    const L = AVK.handGeom ? AVK.handGeom.thumb : 0.03 * s0, Ld = L * 0.8;
    // Daumen läuft schräg über den Schaft Richtung Mittelfinger (gegen die Umlaufrichtung der Finger)
    const P1 = tp.getWorldPosition(V());
    const want2 = cylNext(pen, ax, P1, clampAx(P1.clone().addScaledVector(ax, toLit * 0.35 * L)), L, rAt(P1), -sf);
    aim(tp, td, want2);
    const D = td.getWorldPosition(V()), tip = tipOf(sd, td, Ld);
    const want3 = cylNext(pen, ax, D, clampAx(D.clone().addScaledVector(ax, toLit * 0.3 * Ld)), Ld, rAt(D) * 0.98, -sf);
    aimDir(td, tip.clone().sub(D), want3.clone().sub(D));
    st.thumbTip = tipOf(sd, td, Ld);
  }
  // ---------- Hand ablegen ----------
  // Handfläche zur Fläche hin; Ellbogen so, dass der Arm nicht durch ihren Rumpf geht
  // (zuletzt gewählte Ellbogen-Stellung zuerst - das verhindert Hin-und-her-Kippen).
  // Körper-Hüllen: Rumpf, Brüste, Oberschenkel (Kapseln a–b mit Radius r, Kugeln mit a=b)
  const segDist = (pt, a, b) => { const ab = b.clone().sub(a), l2 = ab.lengthSq(); const k = l2 > 1e-9 ? Math.max(0, Math.min(1, pt.clone().sub(a).dot(ab) / l2)) : 0; const c = a.clone().addScaledVector(ab, k); return { c, d: pt.distanceTo(c) }; };
  const torsoHit = pts => {
    const cols = st.cols || [{ a: B('hips').getWorldPosition(V()), b: (B('neck') || B(cal.chestN)).getWorldPosition(V()), r: 0.125 * s0 }];
    let worst = 0;
    pts.forEach(pt => cols.forEach(C => { if (C.noArm) return; const { d } = segDist(pt, C.a, C.b); worst = Math.max(worst, C.r - d); }));
    return worst;
  };
  const armPts = sd => { const e = B(sd + 'LowerArm').getWorldPosition(V()), w = B(sd + 'Hand').getWorldPosition(V()), u = B(sd + 'UpperArm').getWorldPosition(V()); return [e, e.clone().lerp(w, 0.5), w, u.clone().lerp(e, 0.6)]; };
  function setHand(sd, fingerDir, palmDir) {
    const h = B(sd + 'Hand'); if (!h) return;
    const sQ = sceneQ();
    const f0 = V(sd === 'right' ? -1 : 1, 0, 0).applyQuaternion(sQ), n0 = V(0, -1, 0).applyQuaternion(sQ);
    const pd = palmDir.clone().sub(fingerDir.clone().multiplyScalar(palmDir.dot(fingerDir))); if (pd.lengthSq() < 1e-6) return; pd.normalize();
    const Ms = new T.Matrix4().makeBasis(f0, n0, f0.clone().cross(n0)), Mt = new T.Matrix4().makeBasis(fingerDir, pd, fingerDir.clone().cross(pd));
    const q = new T.Quaternion().setFromRotationMatrix(Mt.multiply(Ms.transpose())).multiply(sQ);
    h.updateWorldMatrix(true, false);
    const pq = h.parent.getWorldQuaternion(new T.Quaternion());
    h.quaternion.copy(pq.invert().multiply(q));
  }
  const POLES = [[0.5, -0.5, -0.2], [0.85, -0.25, -0.35], [0.55, -0.05, -0.75], [0.9, -0.7, 0.1], [0.2, -0.4, -0.9]];
  const POLES_LIE = [[0.25, -1, 0], [0.55, -0.8, 0.25], [0.55, -0.8, -0.25]];
  st.poleIdx = { left: 0, right: 0 };
  function rest(sd, target, curl, palm) {
    const sg = sd === 'left' ? 1 : -1, sh = B(sd + 'UpperArm').getWorldPosition(V());
    const FW = st.fwd || V(0, 0, 1), LW = st.leftW || V(1, 0, 0), UP = V(0, 1, 0);
    const pd = (palm || V(0, -1, 0)).clone().normalize();
    let fd = target.clone().sub(sh); fd.sub(pd.clone().multiplyScalar(fd.dot(pd))); if (fd.lengthSq() < 1e-6) fd = FW.clone(); fd.normalize();
    const wrist = target.clone().addScaledVector(pd, -0.028 * s0).addScaledVector(fd, -0.06 * s0);
    const side = LW.clone().multiplyScalar(sg);
    const PL = st.lyingBack ? POLES_LIE : POLES;   // auf dem Rücken: Ellbogen zeigt ins Bett (kein Umklappen beim Armschwung)
    const tryPole = i => { const [a, b, c] = PL[Math.min(i, PL.length - 1)]; const pole = sh.clone().addScaledVector(side, a).addScaledVector(UP, b).addScaledVector(FW, c); limb(sd + 'UpperArm', sd + 'LowerArm', sd + 'Hand', wrist, pole); B(sd + 'UpperArm').updateWorldMatrix(true, true); return torsoHit(armPts(sd)); };
    const prev = st.poleIdx[sd] || 0;
    let hit = tryPole(prev);
    // während die Hand umgesetzt wird, Ellbogen-Stellung halten (Umklappen mitten im Weg sah ruckartig aus) - nur bei deutlichem Durchdringen wechseln
    st.poleAt = st.poleAt || {};
    const lockP = (st.transit && st.transit[sd] > st.t) || (st.t - (st.poleAt[sd] || -9) < 0.8);   // nach einem Wechsel eine Weile halten (kein Hin- und Herklappen)
    if (hit > (lockP ? 0.03 * s0 : 0)) {
      let best = { i: prev, hit };
      for (let i = 0; i < PL.length; i++) { if (i === prev) continue; const h2 = tryPole(i); if (h2 < best.hit - 0.004) best = { i, hit: h2 }; if (h2 <= 0) break; }
      if (best.i !== st.poleIdx[sd]) { tryPole(best.i); st.poleAt[sd] = st.t; }
      st.poleIdx[sd] = best.i;
    }
    // Ellbogen-Ebene mit Trägheit: liegt die Hand nah an der Schulter (z. B. an der eigenen Brust), kippt die IK-Lösung
    // sonst um die Achse Schulter-Hand (Ellbogen schwang ~10 Bilder lang mit 2-3 cm/Bild, obwohl die Hand ruhig lag)
    {
      st.elD = st.elD || {}; st.elT = st.elT || {}; if (!window.__noElD) {
      const ax = wrist.clone().sub(sh), L = ax.length(); if (L > 1e-4) { ax.normalize();
        const perpOf = p => { const d = p.clone().sub(sh); d.sub(ax.clone().multiplyScalar(d.dot(ax))); return d.lengthSq() > 1e-8 ? d.normalize() : null; };
        const cur = perpOf(B(sd + 'LowerArm').getWorldPosition(V())), prevD = st.elD[sd] ? perpOf(sh.clone().add(st.elD[sd])) : null;
        const dtE = Math.max(0, Math.min(0.1, st.t - (st.elT[sd] == null ? st.t : st.elT[sd]))); st.elT[sd] = st.t;
        if (cur && prevD) {
          const ang = prevD.angleTo(cur), mx = Math.max(0.02, dtE * 3);
          if (ang > mx) { const rax = prevD.clone().cross(cur); if (rax.lengthSq() > 1e-10) { const nd = prevD.clone().applyAxisAngle(rax.normalize(), mx);
            limb(sd + 'UpperArm', sd + 'LowerArm', sd + 'Hand', wrist, sh.clone().addScaledVector(ax, L * 0.5).addScaledVector(nd, 0.5 * s0)); B(sd + 'UpperArm').updateWorldMatrix(true, true); st.elD[sd] = nd; } else st.elD[sd] = cur; }
          else st.elD[sd] = cur;
        } else if (cur) st.elD[sd] = cur;
      } }
    }
    // Finger halb Richtung Unterarm, halb zur Fläche - so knickt das Handgelenk nicht unnatürlich
    const fa =B(sd + 'Hand').getWorldPosition(V()).sub(B(sd + 'LowerArm').getWorldPosition(V())).normalize();
    const fdir = fa.clone().multiplyScalar(0.55).add(fd.clone().multiplyScalar(0.45)).normalize();
    setHand(sd, fdir, pd);
    softFingers(sd, curl === undefined ? 0.2 : curl, st.t);
    thumb(sd, (curl || 0) > 0.9 ? 0.3 : Math.min(1, 0.25 + (curl || 0.2)));   // Faust: Daumen liegt an statt abzustehen
    // Fingerspitzen nicht in ihrem eigenen Körper (Oberschenkel, Brust): dann Hand flacher, Daumen anlegen
    if (typeof avkSurfQuery === 'function' && AVK.surf && !window.__noTipFix) {
      let worst = null;
      const tipIn = () => { worst = null; B(sd + 'Hand').updateWorldMatrix(true, true); for (const f of ['Thumb', 'Index', 'Middle', 'Ring', 'Little']) { const b = B(sd + f + 'Distal'); if (!b) continue; const pt = b.getWorldPosition(V()), q = avkSurfQuery(pt); if (!q || q.p.distanceTo(pt) > 0.12) continue; const d = pt.clone().sub(q.p).dot(q.n); if (d < -0.004 && (!worst || d < worst.d)) worst = { d, n: q.n.clone() }; } return !!worst; };
      if (tipIn()) { softFingers(sd, (curl === undefined ? 0.2 : curl) * 0.3, st.t); thumb(sd, 0.15); if (tipIn()) { softFingers(sd, 0, st.t); thumb(sd, 0); }
        // immer noch drin: ganze Hand entlang der Hautnormale heraus (einmal je Bild)
        if (!st.tipLift && tipIn()) { st.tipLift = true; try { rest(sd, target.clone().addScaledVector(worst.n, -worst.d + 0.006), 0, palm); } finally { st.tipLift = false; } } }
    }
  }
  // Fuß gestreckt und flach: Spann liegt auf der Unterlage, Zehen zeigen nach hinten (wie beim echten Knien)
  const footFlat = (sd, y) => {
    const f = B(sd + 'Foot'), tz = B(sd + 'Toes'), kn = B(sd + 'LowerLeg'); if (!f || !kn) return;
    vrm.scene.updateMatrixWorld(true);
    const fp = f.getWorldPosition(V()), dir = fp.clone().sub(kn.getWorldPosition(V())).setY(0); if (dir.lengthSq() < 1e-6) return; dir.normalize();
    const L = tz ? tz.getWorldPosition(V()).distanceTo(fp) : 0.12 * s0;
    const tgt = fp.clone().addScaledVector(dir, L); tgt.y = Math.min(fp.y - 0.02 * s0, y + 0.015 * s0);
    if (tz) aim(f, tz, tgt);
    else { const fq = f.getWorldQuaternion(new T.Quaternion()); const cur = V(0, 0, k0).applyQuaternion(fq); const dq = new T.Quaternion().setFromUnitVectors(cur.normalize(), tgt.sub(fp).normalize()); const pq = f.parent.getWorldQuaternion(new T.Quaternion()); f.quaternion.premultiply(pq.clone().invert().multiply(dq).multiply(pq)); f.updateWorldMatrix(false, true); }
  };
  function legs(pose) {
    if (pose === 'tits') { R('leftUpperLeg', -0.08, 0, 0.24); R('rightUpperLeg', -0.08, 0, -0.24); R('leftLowerLeg', 1.52, 0, 0); R('rightLowerLeg', 1.52, 0, 0); R('leftFoot', -0.75, 0, 0); R('rightFoot', -0.75, 0, 0); return; }
    if (pose === 'blowLie' || pose === 'titsLie') {
      // auf dem Bauch zwischen deinen Beinen, Unterschenkel spielerisch in der Luft
      const kick = 0.25 * Math.sin(st.t * 0.9), kick2 = 0.25 * Math.sin(st.t * 0.9 + 2.2);
      R('leftUpperLeg', 0.04, 0, 0.1); R('rightUpperLeg', 0.04, 0, -0.1); R('leftLowerLeg', 0.95 + kick, 0, 0); R('rightLowerLeg', 0.75 + kick2, 0, 0); R('leftFoot', 0.3, 0, 0); R('rightFoot', 0.3, 0, 0); return;
    }
    if (pose === 'mission') { R('leftUpperLeg', -1.2, 0, 0.5); R('rightUpperLeg', -1.2, 0, -0.5); R('leftLowerLeg', 1.4, 0, 0); R('rightLowerLeg', 1.4, 0, 0); return; }
    if (pose === 'carry') { R('leftUpperLeg', -1.45, 0, 0.55); R('rightUpperLeg', -1.45, 0, -0.55); R('leftLowerLeg', 1.6, 0, 0); R('rightLowerLeg', 1.6, 0, 0); R('leftFoot', -0.5, 0, 0); R('rightFoot', -0.5, 0, 0); return; }
    if (pose === 'doggy') { R('leftUpperLeg', -1.3, 0, 0.1); R('rightUpperLeg', -1.3, 0, -0.1); R('leftLowerLeg', 1.6, 0, 0); R('rightLowerLeg', 1.6, 0, 0); return; }
    if (pose === 'ride') { R('leftUpperLeg', -1.15, 0, 0.62); R('rightUpperLeg', -1.15, 0, -0.62); R('leftLowerLeg', 2.45, 0, 0); R('rightLowerLeg', 2.45, 0, 0); R('leftFoot', -0.6, 0, 0); R('rightFoot', -0.6, 0, 0); }
    else { const u = pose === 'blow' ? -0.45 : -0.3; R('leftUpperLeg', u, 0, 0.06); R('rightUpperLeg', u, 0, -0.06); R('leftLowerLeg', pose === 'blow' ? 2.1 : 1.85, 0, 0); R('rightLowerLeg', pose === 'blow' ? 2.1 : 1.85, 0, 0); R('leftFoot', -0.4, 0, 0); R('rightFoot', -0.4, 0, 0); }
  }
  const floorLow = () => { let m = Infinity; ['leftLowerLeg', 'rightLowerLeg', 'leftFoot', 'rightFoot', 'leftToes', 'rightToes'].forEach(n => { const b = B(n); if (b) m = Math.min(m, b.getWorldPosition(V()).y); }); return isFinite(m) ? m : 0; };
  const nz = (t, a, b, c, o) => Math.sin(t * a + o) * 0.5 + Math.sin(t * b + o * 1.7 + 1.3) * 0.3 + Math.sin(t * c + o * 2.3 + 2.1) * 0.2;
  const ease5 = k => k * k * k * (k * (k * 6 - 15) + 10);
  // Wechsel eines Werts mit Zeitplan (Stil, Technik): hält ein paar Sekunden, wechselt dann
  const pick = (list) => { let r = Math.random() * list.reduce((a, [, w]) => a + w, 0); for (const [k, w] of list) { r -= w; if (r <= 0) return k; } return list[0][0]; };
  function frame(dt, s) {
    st.t += dt; const t = st.t, pose = s.pose || 'hand', p = s.p, ar = s.arousal || 0, pen = s.pen, him = s.him;
    s_pen = pen; st.dtg = dt;
    const E = P.energy * (0.85 + 0.3 * ar);
    st.lvS = st.lvS || 0;
    vrm.humanoid.resetNormalizedPose();
    // Doggy: sie dreht dir den Rücken zu
    const U0 = vrm.scene.userData; if (U0.yaw0 === undefined) U0.yaw0 = vrm.scene.rotation.y;
    vrm.scene.rotation.set(0, U0.yaw0 + (pose === 'doggy' ? Math.PI : 0), 0);
    legs(pose);
    st.pv = st.pv === undefined ? p : st.pv; const vel = (p - st.pv) / Math.max(dt, 1e-3); st.pv = p; const vv = Math.max(-1, Math.min(1, vel * 0.3));
    st.spd = (st.spd || 0) + (Math.abs(vel) - (st.spd || 0)) * Math.min(1, dt * 1.5);   // Tempo des Hubs, geglättet
    const breath = Math.sin(t * Math.PI * 2 * ((s.bpm || 70) / 60) / 4.2);
    const chestN = cal.chestN;
    // ---------- Stile, die alle paar Sekunden wechseln ----------
    if (st.posePrev !== pose) { st.posePrev = pose; st.styleAt = 0; st.techAt = 0; }
    if (pose === 'ride' && t > (st.styleAt || 0)) {
      st.rstyle = pick([['upright', 1.2], ['forward', 1.1 + 0.4 * P.soft], ['back', 0.7 + 0.4 * P.dom], ['grind', 0.8 + 0.4 * P.play]].filter(([k]) => k !== st.rstyle));
      st.styleAt = t + 14 + Math.random() * 16;
    }
    if (pose === 'hand' && t > (st.techAt || 0)) {
      st.tech = pick([['classic', 1.4], ['twist', 0.9 + 0.3 * P.play], ['twohand', 0.7 + 0.3 * P.dom], ['balls', 0.6], ['tease', 0.5 + 0.5 * P.soft]].filter(([k]) => k !== st.tech));
      st.techAt = t + 10 + Math.random() * 14;
    }
    // weich überblendete Stil-Gewichte (0..1)
    const blendTo = (k, on, rate) => { st[k] = (st[k] || 0) + ((on ? 1 : 0) - (st[k] || 0)) * Math.min(1, dt * (rate || 0.8)); return st[k]; };
    const wFwd = blendTo('wFwd', pose === 'ride' && st.rstyle === 'forward'), wBack = blendTo('wBack', pose === 'ride' && st.rstyle === 'back'), wGrind = blendTo('wGrind', pose === 'ride' && st.rstyle === 'grind');
    const wTwist = blendTo('wTwist', pose === 'hand' && st.tech === 'twist', 1.2);
    // ---------- Haltung ----------
    const sw = P.sway, ph0 = P.ph;
    const setBlow = b => { R('spine', 0.15 + 0.5 * b, 0.03 * Math.sin(t * 0.43), 0.03 * Math.sin(t * 0.7)); R('chest', 0.05 + 0.25 * b + 0.03 * vv, 0, 0); if (B('upperChest')) R('upperChest', 0.03 + 0.1 * b + 0.012 * breath, 0, 0); R('neck', -0.2 * b, 0, 0); };
    if (pose === 'doggy' && t > (st.dogAt || 0)) { st.dstyle = pick([['hands', 1.6], ['elbows', 0.9 + 0.4 * P.soft], ['arch', 1 + 0.4 * P.play], ['lookBack', 0.9 + 0.5 * P.dom]].filter(([k]) => k !== st.dstyle)); st.dogAt = t + 14 + Math.random() * 14; }
    const wElb = blendTo('wElb', pose === 'doggy' && st.dstyle === 'elbows'), wArch = blendTo('wArch', pose === 'doggy' && st.dstyle === 'arch'), wBackLook = blendTo('wBackLook', pose === 'doggy' && st.dstyle === 'lookBack', 1.2);
    const lieBend = b => {
      // auf dem Bauch: Körper liegt flach, b hebt den Oberkörper (Hohlkreuz, auf die Ellbogen gestützt)
      R('hips', 1.5, 0.02 * Math.sin(t * 0.3 * sw + ph0), 0.03 * Math.sin(t * 0.23 * sw));
      R('spine', -0.12 - 0.3 * b, 0.02 * Math.sin(t * 0.41), 0.015 * Math.sin(t * 0.6));
      R('chest', -0.08 - 0.22 * b + 0.012 * breath * (1 + ar), 0, 0);
      if (B('upperChest')) R('upperChest', -0.05 * b + 0.01 * breath, 0, 0);
    };
    // auf dem Rücken: Becken auf dem Kissen (b kippt es), Oberkörper liegt, wiegt mit dem Stoß
    if (pose === 'mission' && t > (st.misAt || 0)) { st.mstyle = pick([['open', 1.3], ['wrap', 1 + 0.4 * P.soft], ['up', 0.8 + 0.4 * P.play]].filter(([k]) => k !== st.mstyle)); st.misAt = t + 14 + Math.random() * 14; }
    const wOpen = blendTo('wOpen', pose === 'mission' && st.mstyle === 'open', 0.6), wWrap = blendTo('wWrap', pose === 'mission' && st.mstyle === 'wrap', 0.6), wUp = blendTo('wUp', pose === 'mission' && st.mstyle === 'up', 0.6);
    const backBend = b => {
      R('hips', -1.57 + b, 0.025 * Math.sin(t * 0.3 * sw + ph0), 0.03 * Math.sin(t * 0.23 * sw));
      R('spine', 0.06 + 0.05 * (st.rip || 0) + 0.03 * (st.pLag === undefined ? 0 : p - st.pLag) - 0.1 * (st.archW || 0), 0.02 * Math.sin(t * 0.41), 0.015 * Math.sin(t * 0.6));
      R('chest', 0.05 + 0.012 * breath * (1 + ar) + 0.06 * (st.rip || 0) - 0.08 * (st.archW || 0), 0, 0);
      if (B('upperChest')) R('upperChest', 0.04 + 0.01 * breath, 0, 0);
    };
    st.lyingBack = pose === 'mission';
    if (pose === 'mission') backBend(st.mb === undefined ? -0.3 : st.mb);
    else if (pose === 'carry') {
      // getragen: Becken zu dir gekippt, Oberkörper leicht zurück, federt mit jedem Stoß
      st.cph = (st.cph || 0) + dt * (1.0 + Math.min(2.5, st.spd * 1.6));
      R('hips', -0.12 + 0.16 * (p - 0.5), 0.03 * Math.sin(st.cph * 0.5), 0.025 * Math.sin(st.cph));
      R('spine', -0.1 - 0.1 * (p - 0.5) + 0.03 * Math.sin(t * 0.17 + ph0), 0.02 * Math.sin(t * 0.4), 0.015 * Math.sin(t * 0.6));
      R('chest', -0.06 + 0.015 * breath * (1 + ar) - 0.04 * vv, 0, 0);
      if (B('upperChest')) R('upperChest', (0.012 + 0.02 * ar) * breath, 0, 0);
    }
    else if (pose === 'blowLie' || pose === 'titsLie') lieBend(st.lb === undefined ? 0.5 : st.lb);
    else if (pose === 'doggy') {
      // auf allen vieren: Oberkörper nach vorn, Hohlkreuz, Po hoch; wiegt mit dem Hub
      st.dph = (st.dph || 0) + dt * (0.9 + Math.min(2, st.spd * 1.4));
      R('hips', 1.38 + 0.05 * (p - 0.5) + 0.15 * wElb, 0.03 * Math.sin(st.dph * 0.5) - 0.12 * wBackLook, 0.03 * Math.sin(st.dph));
      R('spine', -0.2 - 0.12 * wArch + 0.1 * wElb, 0.02 * Math.sin(t * 0.4) - 0.1 * wBackLook, 0.02 * Math.sin(st.dph + 1));
      R('chest', -0.1 - 0.1 * wArch + 0.25 * wElb + 0.012 * breath * (1 + ar), -0.08 * wBackLook, 0);
      if (B('upperChest')) R('upperChest', (0.012 + 0.02 * ar) * breath, 0, 0);
    } else if (pose === 'tits') {
      R('hips', 0.05, 0.02 * Math.sin(t * 0.3), 0.015 * Math.sin(t * 0.27));
      R('spine', 0.14 + 0.03 * (p - 0.5), 0.02 * Math.sin(t * 0.4), 0.01 * Math.sin(t * 0.6));
      R('chest', 0.06 + 0.012 * breath * (1 + ar), 0, 0);
      if (B('upperChest')) R('upperChest', (0.012 + 0.02 * ar) * breath, 0, 0);
    } else if (pose === 'blow') { R('hips', 0.015 * Math.sin(t * 0.3 * sw), 0.03 * Math.sin(t * 0.21 * sw + ph0), 0.02 * Math.sin(t * 0.17 * sw)); setBlow(st.bb === undefined ? 0.5 : st.bb); }
    else if (pose === 'ride') {
      // Becken wippt mit dem Hub; je nach Stil mehr Kreisen (grind) oder Vor-/Zurücklehnen
      st.rph = (st.rph || 0) + dt * (1.0 + Math.min(2.5, st.spd * 1.6)) * (0.8 + 0.25 * E);
      const tilt = (0.22 + 0.08 * wGrind) * (p - 0.5);
      const circ = 0.04 + 0.06 * wGrind;
      R('hips', tilt + 0.05 * wGrind * Math.sin(st.rph * 1.0 + 1.6), circ * Math.sin(st.rph), circ * 0.8 * Math.cos(st.rph) + 0.02 * Math.sin(t * 0.9 * sw));
      const lean = 0.32 * wFwd - 0.22 * wBack;
      R('spine', -0.06 - tilt * 0.85 + lean * 0.6 + 0.04 * Math.sin(t * 0.13 + ph0), 0.03 * Math.sin(t * 0.5) - circ * Math.sin(st.rph), 0.02 * Math.sin(t * 0.9) - circ * 0.6 * Math.cos(st.rph));
      R('chest', 0.03 + lean * 0.4 + 0.015 * breath * (1 + ar) - 0.04 * vv, 0, 0);
      if (B('upperChest')) R('upperChest', (0.012 + 0.02 * ar) * breath, 0, 0);
    } else {
      // Hand: Oberkörper geht mit dem Arm mit, Schulter holt aus, Gewicht verlagert sich langsam
      const pump = 0.05 + 0.04 * Math.min(1, st.spd);
      R('hips', 0.02 * Math.sin(t * 0.21 * sw + ph0), 0.035 * Math.sin(t * 0.17 * sw + 1 + ph0), 0.025 * Math.sin(t * 0.23 * sw));
      R('spine', (him ? 0.14 : 0.2) + pump * (p - 0.5) + 0.04 * (st.tech === 'tease' ? 1 : 0), 0.04 * Math.sin(t * 0.5) - 0.07 * (p - 0.5), 0.015 * Math.sin(t * 0.7) + 0.02 * vv);
      R('chest', 0.06 + 0.02 * breath * (1 + ar), -0.035 * (p - 0.5), 0);
      if (B('upperChest')) R('upperChest', (0.012 + 0.02 * ar) * breath, 0, 0);
      if (s.grip) R('rightShoulder', 0, 0.09 * (0.5 - p) * E, 0.03 * (p - 0.5));
    }
    // ---------- Schwung: der Oberkörper folgt der Hüfte verzögert, jeder Stoß läuft als gedämpfte Welle nach oben ----------
    if (!s.measure) {
      const g = { ride: 1, doggy: 1, mission: 0.8, carry: 1, tits: 0.6, titsLie: 0.35, hand: 0.35 }[pose] || 0;
      const acc = (vv - (st.vvPrev === undefined ? vv : st.vvPrev)) / Math.max(dt, 1e-3); st.vvPrev = vv;
      st.accS = Math.max(-14, Math.min(14, acc));
      // Landen: unten geben die Oberschenkel kurz nach (Becken sinkt 1-2 cm tiefer und federt zurück)
      const wl = 15, zl = 0.42; st.land = st.land || 0; st.landV = st.landV || 0;
      st.landV += (-wl * wl * st.land - 2 * zl * wl * st.landV - Math.max(0, st.accS) * 0.9) * dt; st.land = Math.max(-0.02, Math.min(0.012, st.land + st.landV * dt));
      const wn = 8.5, zt = 0.32;
      st.rip = st.rip || 0; st.ripV = st.ripV || 0;
      st.ripV += (-wn * wn * st.rip - 2 * zt * wn * st.ripV - Math.max(-12, Math.min(12, acc)) * 0.55) * dt; st.rip = Math.max(-0.14, Math.min(0.14, st.rip + st.ripV * dt));
      st.pLag = st.pLag === undefined ? p : st.pLag + (p - st.pLag) * Math.min(1, dt * 4.5);
      const lag = p - st.pLag;
      // ab und zu: Rücken durchstrecken, Kopf leicht zurück (häufiger bei Erregung)
      if (!st.archAt) st.archAt = t + 15 + Math.random() * 20;
      if (t > st.archAt && g > 0.3 && !st.arch) { st.arch = { t0: t, d: 1.6 + Math.random() * 1.2 }; st.archAt = t + (30 - 18 * ar) * (0.6 + Math.random() * 0.8); }
      let aw = 0; if (st.arch) { const u = (t - st.arch.t0) / st.arch.d; if (u >= 1) st.arch = null; else aw = Math.sin(Math.PI * u) ** 2; }
      st.archW = aw;
      if (g > 0) {
        Radd('spine', g * (0.035 * st.rip + 0.02 * lag) - 0.12 * aw * (pose === 'doggy' ? 1.3 : 1), 0, 0);
        Radd('chest', g * (0.06 * st.rip + 0.05 * lag) - 0.06 * aw, 0, 0);
        if (B('upperChest')) Radd('upperChest', g * 0.03 * st.rip, 0, 0);
      }
    }
    if (!s.measure && pose !== 'blow' && pose !== 'blowLie' && pose !== 'titsLie' && pose !== 'mission') smooth(['hips', 'spine', 'chest', 'upperChest'].concat(s.grip && pose === 'hand' ? ['rightShoulder'] : []), 9, dt);
    vrm.scene.updateMatrixWorld(true);
    // ---------- Platzierung ----------
    if (s.measure || !pen || pose === 'hand') {
      vrm.scene.position.y -= floorLow() - 0.04; if (s.measure) { vrm.scene.position.x = 0; vrm.scene.position.z = 0; } vrm.scene.updateMatrixWorld(true);
      if (s.measure) return keyPoints();
    } else if (pose === 'blow') {
      const depth = 0.12 + 0.5 * p;
      const want = pen.base.clone().addScaledVector(pen.axis, pen.L * (1.0 - depth));
      const face = pen.axis.clone().negate();
      // leichtes Drehen des Kopfes beim Blasen (mal mehr, mal weniger)
      st.blowRollAmp = (st.blowRollAmp || 0) + (((Math.sin(t * 0.11 + ph0) > 0.2) ? 0.16 : 0.04) * (0.7 + 0.5 * P.play) - (st.blowRollAmp || 0)) * Math.min(1, dt * 0.5);
      const roll = st.blowRollAmp * Math.sin(t * 1.3 * sw + p * 1.5);
      const aimHead = () => { const h = B('head'); h.quaternion.identity(); vrm.scene.updateMatrixWorld(true); const hp = h.getWorldPosition(V()); MH.mhAim(T, h, V(0, 0, 0.1 * k0), hp.clone().add(face.clone().add(V(0, -0.12, 0)))); h.rotateOnAxis(V(0, 0, k0), roll); h.updateWorldMatrix(false, true); };
      const mouthAt = b => { setBlow(b); vrm.scene.updateMatrixWorld(true); aimHead(); return keyPoints().mouth; };
      if (!st.blowRoot || st.blowKey !== pen.base) { st.bb = 0.5; const m = mouthAt(0.5); vrm.scene.position.add(want.clone().sub(m)); st.blowRoot = vrm.scene.position.clone(); st.blowKey = pen.base; }
      vrm.scene.position.copy(st.blowRoot);
      let b = st.bb;
      for (let it = 0; it < 3; it++) { const m0 = mouthAt(b), m1 = mouthAt(b + 0.04), d = m1.sub(m0).divideScalar(0.04); const db = want.clone().sub(m0).dot(d) / Math.max(1e-6, d.lengthSq()); b = Math.max(-0.3, Math.min(1.4, b + db * 0.9)); }
      st.bb = b; const m = mouthAt(b);
      vrm.scene.position.add(want.clone().sub(m)); vrm.scene.updateMatrixWorld(true);
      st.blowRoot.lerp(vrm.scene.position, Math.min(1, dt * 0.3));
    } else if (pose === 'tits') {
      // Titten: die Brüste umschließen ihn; sie gleitet mit dem Hub auf und ab, Knie bleiben stehen
      const depth = 0.15 + 0.55 * p;
      const want = pen.base.clone().addScaledVector(pen.axis, pen.L * (1 - depth));
      const cleav = () => { const k = keyPoints(); const f = k.nipL.clone().add(k.nipR).multiplyScalar(0.5); const c = B(cal.chestN).getWorldPosition(V()); const fw = f.clone().sub(c).setY(0).normalize(); return f.addScaledVector(fw, -0.035 * s0).add(V(0, -0.03 * s0, 0)); };
      if (!st.titFix || st.titKey !== pen.base) { vrm.scene.position.y -= floorLow() - 0.04 - ((s.bedY || 0) - 0.34 - 0); vrm.scene.updateMatrixWorld(true); st.titKey = pen.base; st.titFix = {}; ['left', 'right'].forEach(sd => { st.titFix[sd] = { k: B(sd + 'LowerLeg').getWorldPosition(V()), f: B(sd + 'Foot').getWorldPosition(V()) }; }); }
      vrm.scene.position.add(want.clone().sub(cleav())); vrm.scene.updateMatrixWorld(true);
      ['left', 'right'].forEach(sd => { const K = st.titFix[sd]; aim(B(sd + 'UpperLeg'), B(sd + 'LowerLeg'), K.k); aim(B(sd + 'LowerLeg'), B(sd + 'Foot'), K.f); });
      vrm.scene.updateMatrixWorld(true);
      // Kniekissen: liegt dort, wo die Knie landen (Knie sinken leicht ein)
      { const kl = B('leftLowerLeg').getWorldPosition(V()), kr = B('rightLowerLeg').getWorldPosition(V()), fl = B('leftFoot').getWorldPosition(V()), fr = B('rightFoot').getWorldPosition(V());
        if (!st.titPad || st.titPadKey !== pen.base) { st.titPadKey = pen.base; const c = kl.clone().add(kr).add(fl).add(fr).multiplyScalar(0.25); st.titPad = { x: c.x, z: c.z, top: Math.min(kl.y, kr.y) - 0.055 * s0, ry: Math.atan2(kl.x - kr.x, kl.z - kr.z) }; }
        ['left', 'right'].forEach(sd => footFlat(sd, st.titPad.top)); }
      vrm.scene.updateMatrixWorld(true);
    } else if (pose === 'blowLie' || pose === 'titsLie') {
      // Du liegst: sie kniet zwischen deinen Beinen. Becken bleibt auf Kniehöhe, die Beuge (b) bringt
      // Mund bzw. Brüste genau an die Stelle am Penis; Knie bleiben fest auf dem Bett.
      const tl = pose === 'titsLie';
      const depth = tl ? 0.15 + 0.55 * p : 0.12 + 0.5 * p;
      const want = pen.base.clone().addScaledVector(pen.axis, pen.L * (1 - depth));
      const bedY = s.bedY === undefined ? 0 : s.bedY, Hk = bedY + 0.1 * s0;
      const face = pen.axis.clone().negate();
      const aimHead = () => { const h = B('head'); h.quaternion.identity(); vrm.scene.updateMatrixWorld(true); const hp = h.getWorldPosition(V()); MH.mhAim(T, h, V(0, 0, 0.1 * k0), hp.clone().add(face.clone().add(V(0, 0.1, 0.55)))); h.updateWorldMatrix(false, true); };
      const point = () => { const k = keyPoints(); if (!tl) return k.mouth; const f = k.nipL.clone().add(k.nipR).multiplyScalar(0.5); const c = B(cal.chestN).getWorldPosition(V()); const dn = f.clone().sub(c).normalize(); return f.addScaledVector(dn, -0.035 * s0); };
      const at = b => { lieBend(b); vrm.scene.updateMatrixWorld(true); if (!tl) aimHead(); const hy = B('hips').getWorldPosition(V()).y; vrm.scene.position.y += Hk - hy; vrm.scene.updateMatrixWorld(true); return point(); };
      let b = st.lb === undefined ? 0.5 : st.lb;
      for (let it = 0; it < 3; it++) { const m0 = at(b), m1 = at(b + 0.05); const dy = (m1.y - m0.y) / 0.05; if (Math.abs(dy) > 1e-4) b = Math.max(-0.6, Math.min(2.2, b + (want.y - m0.y) / dy * 0.9)); }
      st.lb = b; const m = at(b);
      vrm.scene.position.x += want.x - m.x; vrm.scene.position.z += want.z - m.z; vrm.scene.updateMatrixWorld(true);
      st.lieBedY = bedY;
    } else if (pose === 'doggy') {
      // Doggy: Becken an ihm, Knie und Hände fest auf dem Bett - der Körper schaukelt dazwischen
      const depth = 0.2 + 0.5 * (1 - p);
      const want = pen.base.clone().addScaledVector(pen.axis, pen.L * (1 - depth) + 0.01);
      vrm.scene.position.add(want.sub(keyPoints().crotch)); vrm.scene.updateMatrixWorld(true);
      const bedY = s.bedY === undefined ? 0 : s.bedY;
      const kq = keyPoints(), fwD = kq.nipL.clone().add(kq.nipR).multiplyScalar(0.5).sub(B('hips').getWorldPosition(V())).setY(0).normalize(), lwD = kq.nipL.clone().sub(kq.nipR).setY(0).normalize();
      if (!st.dogFix || st.dogKey !== pen.base) {
        st.dogKey = pen.base; st.dogFix = {};
        ['left', 'right'].forEach(sd => {
          const sg = sd === 'left' ? 1 : -1, hip = B(sd + 'UpperLeg').getWorldPosition(V()), sh = B(sd + 'UpperArm').getWorldPosition(V());
          // Knie weit auseinander: er kniet dazwischen, seine Beine liegen innen
          const k = hip.clone().addScaledVector(fwD, 0.04 * s0).addScaledVector(lwD, sg * 0.2 * s0); k.y = bedY + 0.05 * s0;
          const f = k.clone().addScaledVector(fwD, -cal.shinLen * 0.93).addScaledVector(lwD, sg * 0.09 * s0); f.y = bedY + 0.035 * s0;
          const h = sh.clone().addScaledVector(fwD, 0.08 * s0).addScaledVector(lwD, sg * 0.03 * s0); h.y = bedY + 0.025 * s0;
          st.dogFix[sd] = { k, f, h };
        });
      }
      ['left', 'right'].forEach(sd => {
        const F = st.dogFix[sd], hip = B(sd + 'UpperLeg').getWorldPosition(V());
        limb(sd + 'UpperLeg', sd + 'LowerLeg', sd + 'Foot', F.f, F.k.clone().addScaledVector(fwD, 0.25).add(V(0, -0.1, 0)));
        footFlat(sd, bedY);
      });
      vrm.scene.updateMatrixWorld(true);
      st.dogFw = fwD; st.dogLw = lwD;
    } else if (pose === 'mission') {
      // Becken am Penis, Schultern auf dem Bett: die Kippung b wird so gesucht, dass der Nacken aufliegt
      const depth = 0.2 + 0.5 * (1 - p);
      const want = pen.base.clone().addScaledVector(pen.axis, pen.L * (1 - depth) + 0.01);
      const bedY = s.bedY === undefined ? 0 : s.bedY, Ht = bedY + 0.14 * s0;   // Nacken liegt auf einem flachen Kissen
      const at = b => { backBend(b); vrm.scene.updateMatrixWorld(true); vrm.scene.position.add(want.clone().sub(keyPoints().crotch)); vrm.scene.updateMatrixWorld(true); return (B('neck') || B(cal.chestN)).getWorldPosition(V()).y; };
      let b = st.mb === undefined ? -0.3 : st.mb;
      for (let it = 0; it < 3; it++) { const y0 = at(b), y1 = at(b + 0.05), dy = (y1 - y0) / 0.05; if (Math.abs(dy) > 1e-4) b = Math.max(-0.9, Math.min(0.5, b + (Ht - y0) / dy * 0.9)); }
      st.mb = b; at(b);
      const hp = B('hips').getWorldPosition(V()), nk = (B('neck') || B(cal.chestN)).getWorldPosition(V());
      const D = hp.clone().sub(nk).setY(0).normalize(), kq = keyPoints(), lwM = kq.nipL.clone().sub(kq.nipR).setY(0).normalize(), UP = V(0, 1, 0);
      const wS = Math.max(1e-3, wOpen + wWrap + wUp);
      ['left', 'right'].forEach(sd => {
        const sg = sd === 'left' ? 1 : -1, hip = B(sd + 'UpperLeg').getWorldPosition(V());
        // Füße aufgestellt (neben deinen Knien), um dich geschlungen (gekreuzt hinter deinem Po) oder hoch in der Luft
        const fO = hip.clone().addScaledVector(D, 0.4 * s0).addScaledVector(lwM, sg * 0.38 * s0); fO.y = bedY + 0.05 * s0;
        const pO = hip.clone().addScaledVector(D, 0.35).addScaledVector(lwM, sg * 0.35).addScaledVector(UP, 0.8);
        const fW = pen.base.clone().addScaledVector(D, 0.22 * s0).addScaledVector(lwM, -sg * 0.05 * s0).addScaledVector(UP, 0.1 * s0);
        const pW = hip.clone().addScaledVector(lwM, sg * 0.7).addScaledVector(UP, 0.5).addScaledVector(D, 0.2);
        const fU = hip.clone().addScaledVector(D, 0.3 * s0).addScaledVector(UP, 0.6 * s0).addScaledVector(lwM, sg * 0.44 * s0);
        const pU = hip.clone().addScaledVector(UP, 1).addScaledVector(D, -0.4).addScaledVector(lwM, sg * 0.2);
        const f = fO.multiplyScalar(wOpen).addScaledVector(fW, wWrap).addScaledVector(fU, wUp).divideScalar(wS);
        const pl = pO.multiplyScalar(wOpen).addScaledVector(pW, wWrap).addScaledVector(pU, wUp).divideScalar(wS);
        f.addScaledVector(D, 0.025 * s0 * (st.rip || 0) / 0.14).add(V(0, 0.01 * s0 * Math.sin(t * 1.1 + sg), 0));
        limb(sd + 'UpperLeg', sd + 'LowerLeg', sd + 'Foot', f, pl);
        R(sd + 'Foot', -0.1 * wOpen / wS - 0.75 * (wWrap + wUp) / wS, 0, 0);
      });
      vrm.scene.updateMatrixWorld(true);
      st.misD = D;
    } else if (pose === 'carry') {
      const depth = 0.2 + 0.5 * (1 - p);
      const want = pen.base.clone().addScaledVector(pen.axis, pen.L * (1 - depth) + 0.01);
      const wantC = want.clone(); vrm.scene.position.add(want.sub(keyPoints().crotch)); vrm.scene.position.y += (st.land || 0) * s0; vrm.scene.updateMatrixWorld(true);
      // Köpfe nicht ineinander: ist ihr Kopf zu nah an deinem, lehnt sie sich weiter zurück
      if (him && him.eye) for (let it = 0; it < 3; it++) { const d = B('head').getWorldPosition(V()).distanceTo(him.eye); if (d > 0.24 * s0) break; st.cLean = Math.min(0.6, (st.cLean || 0) + (0.24 * s0 - d) * 2.5); Radd('spine', -(0.24 * s0 - d) * 1.6, 0, 0); Radd('chest', -(0.24 * s0 - d) * 1.0, 0, 0); vrm.scene.updateMatrixWorld(true); vrm.scene.position.add(wantC.clone().sub(keyPoints().crotch)); vrm.scene.updateMatrixWorld(true); }
      const kq = keyPoints(), fwC = kq.nipL.clone().add(kq.nipR).multiplyScalar(0.5).sub(B('hips').getWorldPosition(V())).setY(0).normalize(), lwC = kq.nipL.clone().sub(kq.nipR).setY(0).normalize();
      // Beine um deine Hüfte, Füße hinter deinem Rücken gekreuzt
      const back = him && him.belly ? him.belly.clone().addScaledVector(fwC, 0.17).add(V(0, -0.12, 0)) : pen.base.clone().addScaledVector(fwC, 0.2).add(V(0, 0.08, 0));
      ['left', 'right'].forEach(sd => {
        const sg = sd === 'left' ? 1 : -1, hip = B(sd + 'UpperLeg').getWorldPosition(V());
        const f = back.clone().addScaledVector(lwC, -sg * 0.05 * s0).add(V(0, 0.015 * s0 * Math.sin(t * 0.9 + sg), 0));
        limb(sd + 'UpperLeg', sd + 'LowerLeg', sd + 'Foot', f, hip.clone().addScaledVector(lwC, sg * 0.6).addScaledVector(fwC, 0.4).add(V(0, -0.1, 0)));
      });
      vrm.scene.updateMatrixWorld(true);
    } else if (pose === 'ride') {
      const depth = 0.2 + 0.5 * (1 - p);
      const want = pen.base.clone().addScaledVector(pen.axis, pen.L * (1 - depth) + 0.01);
      vrm.scene.position.add(want.sub(keyPoints().crotch)); vrm.scene.position.y += (st.land || 0) * s0; vrm.scene.updateMatrixWorld(true);
      // Knie neben seiner Hüfte auf dem Bett, Unterschenkel liegen flach nach hinten (außen an seinen Oberschenkeln vorbei)
      const bedY = s.bedY === undefined ? 0 : s.bedY;
      const kq = keyPoints(), fwR = kq.nipL.clone().add(kq.nipR).multiplyScalar(0.5).sub(B('hips').getWorldPosition(V())).setY(0).normalize(), lwR = kq.nipL.clone().sub(kq.nipR).setY(0).normalize();
      if (!st.rideKnees || st.rideKey !== pen.base) {
        st.rideKey = pen.base; st.rideKnees = {};
        ['left', 'right'].forEach(sd => {
          const sg = sd === 'left' ? 1 : -1, hip = B(sd + 'UpperLeg').getWorldPosition(V());
          const k = hip.clone().addScaledVector(fwR, 0.1 * s0).addScaledVector(lwR, sg * 0.2 * s0); k.y = bedY + 0.06 * s0;
          const f = k.clone().addScaledVector(fwR, -cal.shinLen * 0.92).addScaledVector(lwR, sg * 0.05 * s0); f.y = bedY + 0.04 * s0;
          st.rideKnees[sd] = { k, f };
        });
      }
      ['left', 'right'].forEach(sd => { const K = st.rideKnees[sd]; limb(sd + 'UpperLeg', sd + 'LowerLeg', sd + 'Foot', K.f, K.k.clone().addScaledVector(fwR, 0.3).add(V(0, -0.05, 0)).addScaledVector(lwR, (sd === 'left' ? 1 : -1) * 0.1)); footFlat(sd, bedY); });
      vrm.scene.updateMatrixWorld(true);
    }
    const kp = keyPoints();
    // ---------- Bezug: vorn, links, Rumpf ----------
    const hipsP = kp.hips, topP = (B('neck') || B(cal.chestN)).getWorldPosition(V()), chestP = kp.chestP;
    const nipMid = kp.nipL.clone().add(kp.nipR).multiplyScalar(0.5);
    const fwd = (pose === 'doggy' && st.dogFw) ? st.dogFw.clone() : (pose === 'mission' && st.misD) ? st.misD.clone() : /Lie/.test(pose) ? topP.clone().sub(hipsP).setY(0) : nipMid.clone().sub(chestP).setY(0); if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, 1); fwd.normalize();
    const leftW = kp.nipL.clone().sub(kp.nipR).setY(0).normalize();
    st.fwd = fwd; st.leftW = leftW; kp.fwd = fwd; kp.leftW = leftW;
    kp.waistL = hipsP.clone().lerp(chestP, 0.45).addScaledVector(leftW, 0.1 * s0); kp.waistR = hipsP.clone().lerp(chestP, 0.45).addScaledVector(leftW, -0.1 * s0);
    const bc = sd => (sd === 'L' ? kp.nipL : kp.nipR).clone().addScaledVector(fwd, -0.045 * s0);
    st.cols = [
      { a: hipsP.clone(), b: topP.clone(), r: 0.125 * s0, torso: true },
      { a: bc('L'), b: bc('L'), r: 0.068 * s0 }, { a: bc('R'), b: bc('R'), r: 0.068 * s0 },
      { a: B('leftUpperLeg').getWorldPosition(V()), b: B('leftLowerLeg').getWorldPosition(V()), r: 0.075 * s0, noArm: pose === 'ride' },
      { a: B('rightUpperLeg').getWorldPosition(V()), b: B('rightLowerLeg').getWorldPosition(V()), r: 0.075 * s0, noArm: pose === 'ride' },
    ];
    // Punkt aus allen Hüllen herausschieben; r skaliert den Rumpf (für Bögen etwas weiter)
    const pushOut = (pt, r) => {
      for (let pass = 0; pass < 2; pass++) st.cols.forEach(C => {
        const R0 = C.torso ? (r || 0.115) * s0 : C.r + 0.012 * s0;
        const { c, d } = segDist(pt, C.a, C.b);
        if (d < R0) { const dir = pt.clone().sub(c); if (dir.lengthSq() < 1e-8) dir.copy(C.torso ? fwd : V(0, 1, 0)); dir.normalize(); pt.copy(c.addScaledVector(dir, R0)); }
      });
      return pt;
    };
    const keepHead = q => { if (pose === 'mission') return q; const d = q.clone().sub(kp.head), Rr = 0.17 * s0; if (d.length() < Rr) { if (d.lengthSq() < 1e-6) d.copy(leftW); d.normalize(); q.copy(kp.head).addScaledVector(d, Rr); } const fd = q.clone().sub(kp.head).dot(fwd); if (fd > 0.02 * s0 && q.y > kp.head.y - 0.14 * s0) q.y = kp.head.y - 0.14 * s0; return q; };
    const sgOf = sd => sd === 'left' ? 1 : -1;
    const thighPt = sd => { const a = B(sd + 'UpperLeg').getWorldPosition(V()), k = B(sd + 'LowerLeg').getWorldPosition(V()); return a.lerp(k, 0.55).add(V(0, 0.07 * s0, 0)); };
    const sideOf = (a, b, sd) => ((sd === 'left') === (a.clone().dot(leftW) > b.clone().dot(leftW))) ? a : b;
    const himThigh = sd => him ? (/Lie/.test(pose) ? sideOf(him.thighL, him.thighR, sd).clone().add(V(0, 0.07, 0)) : sideOf(him.thighL, him.thighR, sd).clone().add(V(0, 0.02, 0)).addScaledVector(fwd, -0.075)) : null;
    const TGT = {
      ownThigh: sd => ({ p: thighPt(sd), curl: 0.2, rub: 0.02, palm: V(0, -1, 0), ownThigh: true }),
      hip: sd => ({ p: (sd === 'left' ? kp.hipL : kp.hipR).clone().addScaledVector(leftW, sgOf(sd) * 0.035 * s0).add(V(0, 0.02 * s0, 0)), curl: 0.3, rub: 0.01, own: true, palm: leftW.clone().multiplyScalar(-sgOf(sd)).add(V(0, -0.4, 0)) }),
      waist: sd => ({ p: (sd === 'left' ? kp.waistL : kp.waistR).clone().addScaledVector(leftW, sgOf(sd) * 0.03 * s0), curl: 0.25, rub: 0.015, own: true, palm: leftW.clone().multiplyScalar(-sgOf(sd)) }),
      breast: sd => pose === 'mission' ? ({ p: (sd === 'left' ? kp.nipL : kp.nipR).clone().add(V(0, 0.04 * s0, 0)), curl: 0.55, rub: 0.012, own: true, palm: V(0, -1, 0) }) : ({ p: (sd === 'left' ? kp.nipL : kp.nipR).clone().addScaledVector(fwd, 0.045 * s0).add(V(0, 0.01 * s0, 0)), curl: 0.55, rub: 0.012, own: true, palm: fwd.clone().negate().add(V(0, 0.2, 0)) }),
      gesture: sd => ({ p: chestP.clone().addScaledVector(fwd, 0.24 * s0).addScaledVector(leftW, sgOf(sd) * 0.13 * s0).add(V(0, -0.1 * s0, 0)), curl: 0.08, rub: 0.035, gest: true, palm: V(0, 0.7, 0).addScaledVector(fwd, 0.3).addScaledVector(leftW, -sgOf(sd) * 0.4) }),
      himThigh: sd => { const q = himThigh(sd); return q ? { p: q, curl: 0.25, rub: 0.03, palm: (pose === 'ride' || /Lie/.test(pose)) ? V(0, -1, 0) : fwd.clone().add(V(0, -0.3, 0)) } : null; },
      himBelly: sd => him ? ({ p: him.belly.clone().addScaledVector(leftW, sgOf(sd) * 0.06).add(V(0, pose === 'ride' ? 0.1 : 0.02, 0)).addScaledVector(fwd, pose === 'ride' ? 0 : -0.09), curl: 0.2, rub: 0.035, palm: pose === 'ride' ? V(0, -1, 0) : fwd.clone() }) : null,
      himChest: sd => him ? ({ p: him.belly.clone().lerp(him.chest, 0.85 + 0.25 * wFwd).addScaledVector(leftW, sgOf(sd) * 0.09).add(V(0, 0.105, 0)), curl: 0.2, rub: 0.04, palm: V(0, -1, 0) }) : null,
      himKnee: sd => (him && him.kneeL) ? { p: sideOf(him.thighL, him.thighR, sd).clone().lerp(sideOf(him.kneeL, him.kneeR, sd), 0.35).add(V(0, 0.07, 0)), curl: 0.3, rub: 0.01, palm: V(0, -1, 0) } : null,
      crotch: sd => ({ p: kp.crotch.clone().addScaledVector(fwd, 0.06 * s0).add(V(0, 0.035 * s0, 0)).addScaledVector(leftW, sgOf(sd) * 0.015 * s0), curl: 0.35, rub: 0, circle: 0.018, own: true, palm: fwd.clone().negate().add(V(0, -0.6, 0)) }),
      kiss: sd => ({ p: kp.mouth.clone().addScaledVector(fwd, (0.05 + 0.12 * Math.max(0, (t - (st.evt ? st.evt.t0 : t)) - 0.9)) * s0).addScaledVector(leftW, sgOf(sd) * 0.015 * s0), curl: 0.3, rub: 0, palm: fwd.clone().negate(), kiss: true }),
      sheet: sd => { const q = kp.hips.clone().addScaledVector(leftW, sgOf(sd) * 0.27 * s0).addScaledVector(fwd, -0.06 * s0); q.y = (s.bedY || 0) + 0.025 * s0; return { p: q, curl: 0.75, rub: 0.006, palm: V(0, -1, 0) }; },
      overhead: sd => { const q = kp.head.clone().addScaledVector(fwd, -0.13 * s0).addScaledVector(leftW, sgOf(sd) * 0.15 * s0); q.y = (s.bedY || 0) + 0.04 * s0; return { p: q, curl: 0.45, rub: 0.004, palm: V(0, 1, 0) }; },
      himNeck: sd => him && him.neck ? { p: him.neck.clone().addScaledVector(fwd, 0.07).addScaledVector(leftW, sgOf(sd) * 0.06), curl: 0.45, rub: 0.012, palm: fwd.clone().negate(), noHead: true } : null,
      himShoulder: sd => him && him.neck ? { p: him.neck.clone().add(V(0, -0.06, 0)).addScaledVector(leftW, sgOf(sd) * 0.15).addScaledVector(fwd, 0.02), curl: 0.3, rub: 0.012, palm: V(0, -1, 0).addScaledVector(fwd, 0.5), noHead: true } : null,
      balls: sd => s.balls ? { p: s.balls.clone().add(V(0, -0.025, 0)).addScaledVector(fwd, -0.01), curl: 0.55, rub: 0.012, palm: V(0, 1, 0).addScaledVector(fwd, 0.4) } : null,
    };
    // ihre Hände auf dir: Ziel auf deine echte Haut legen, Handfläche zur Haut (statt in der Luft oder in dir)
    ['himThigh', 'himBelly', 'himChest', 'himKnee'].forEach(k => { const f0 = TGT[k]; if (!f0) return; TGT[k] = sd => { if (st.himBlock && st.himBlock[sd] > t) return TGT.ownThigh(sd); const t0 = f0(sd); if (!t0 || typeof avkSurfQueryHim !== 'function') return t0; try { const q = avkSurfQueryHim(t0.p); if (q && q.p.distanceTo(t0.p) < 0.15 * s0) { st.himCorr = st.himCorr || {}; const c = st.himCorr[sd] || 0; t0.p = q.p.clone().addScaledVector(q.n, 0.004 * s0 - c); t0.palm = q.n.clone().negate(); t0.himN = q.n.clone(); st.himTgt = st.himTgt || {}; st.himTgt[sd] = t; } } catch (e) { quietErr(e); } return t0; }; });
    const pw = k => (P.pref[k] || 1);
    const MENU = {
      hand: [['ownThigh', 2.6 * pw('ownThigh')], ['hip', 1.1 * pw('hip')], ['waist', 0.6], ['breast', 1 * pw('breast')], ['himThigh', 1.4 * pw('himThigh')], ['crotch', 0.9 * ar], ['gesture', 0]],
      blow: [['himThigh', 4 * pw('himThigh')], ['himBelly', 1.2 * pw('himBelly')], ['ownThigh', 0.7]],
      ride: st.rstyle === 'forward' ? [['himChest', 6]] : st.rstyle === 'back' ? [['himKnee', 3 * pw('himKnee')], ['ownThigh', 1]] :
        [['himChest', 2 * pw('himChest')], ['ownThigh', 1.6 * pw('ownThigh')], ['breast', 1.4 * pw('breast')], ['waist', 0.7], ['crotch', 1.4 * ar], ['gesture', 0]],
      mission: [['sheet', 2.2], ['overhead', 1.3 + 0.5 * P.soft], ['breast', 1.1 * pw('breast')], ['crotch', 1.2 * ar], ['gesture', 0]],
      carry: [['himNeck', 3], ['himShoulder', 2]],
    };
    st.hands = st.hands || {};
    const choose = (sd, avoid) => {
      const menu = (MENU[pose] || MENU.hand).map(([k, w]) => [k, k === 'gesture' ? (s.talking ? 2.2 * P.gest : 0) : w]).filter(([k, w]) => w > 0 && k !== avoid && !(st.himBlock && st.himBlock[sd] > t && /^him/.test(k)) && TGT[k](sd));
      return menu.length ? pick(menu) : 'ownThigh';
    };
    // Eine Hand an ein Ziel führen - mit weichem Bogen beim Wechsel
    const guide = (sd, g, H) => {
      const q = g.p.clone();
      const ph = t * (g.gest ? 2.1 : 0.9) * (0.8 + 0.3 * E) + H.ph;
      if (g.circle) { q.addScaledVector(leftW, Math.cos(ph * 2.2) * g.circle * s0).add(V(0, Math.sin(ph * 2.2) * g.circle * 0.7 * s0, 0)).addScaledVector(fwd, Math.sin(ph * 2.2) * g.circle * 0.4 * s0); }
      else { q.addScaledVector(leftW, Math.sin(ph) * g.rub * s0).add(V(0, Math.sin(ph * 0.7 + 1) * g.rub * 0.4 * s0, 0)); }
      if (g.gest) { q.addScaledVector(fwd, Math.sin(ph * 1.3) * 0.02 * s0).add(V(0, st.lvS * 0.04 * s0 * Math.sin(t * 6.1), 0)); }
      if (g.own || g.gest || g.ownThigh) pushOut(q, g.gest ? 0.16 : 0.115);
      // eigene Haut (Oberschenkel, Hüfte, Brust): Hand liegt wirklich auf, Handfläche zur Haut
      let palmS = null;
      if ((g.own || g.ownThigh) && !s.measure && !window.__noOwnProj && typeof avkSurfQuery === 'function') { try { const qs = avkSurfQuery(q); if (qs && qs.p.distanceTo(q) < 0.1 * s0) {
        // Korrektur und Hautnormale weich nachführen (sonst zittert der Arm, wenn der nächste Hautpunkt springt)
        const corr = qs.p.clone().addScaledVector(qs.n, 0.016 * s0).sub(q), kk = 1 - Math.exp(-dt * 7);
        H.sc = H.sc && H.scKind === H.kind ? H.sc.lerp(corr, kk) : corr.clone(); H.sn = H.sn && H.scKind === H.kind ? H.sn.lerp(qs.n, kk).normalize() : qs.n.clone(); H.scKind = H.kind;
        q.add(H.sc); palmS = H.sn.clone().negate(); } } catch (e) { quietErr(e); } }
      if (!g.kiss && !g.noHead) keepHead(q);
      if (H.k < 1 && H.from) {
        st.transit = st.transit || {}; st.transit[sd] = t + 0.1;
        if (!H.dur) H.dur = Math.max(0.55, Math.min(1.5, (0.5 + H.from.distanceTo(q) / (0.5 * s0)) / (0.7 + 0.3 * E))) * (pose === 'mission' ? 2.0 : 1);
        H.k = Math.min(1, H.k + dt / H.dur); const e = ease5(H.k), arc = Math.sin(Math.PI * e);
        const r = H.from.clone().lerp(q, e).add(V(0, arc * 0.07 * s0, 0)).addScaledVector(fwd, arc * 0.04 * s0); if (pose === 'mission') r.addScaledVector(leftW, sgOf(sd) * arc * 0.34 * s0);   // liegend: Bogen nach außen, Ellbogen kippt nicht durch
        pushOut(r, 0.13 + 0.06 * arc); if (!g.kiss && !g.noHead) keepHead(r); q.copy(r);
      }
      H.last = q.clone();
      // Handfläche beim Wechsel weich mitdrehen (sonst springt das Handgelenk und der Ellbogen klappt um)
      let palm = palmS ? palmS.clone() : g.palm ? g.palm.clone().normalize() : g.palm;
      if (palm && H.from && H.palm0For !== H.from) { H.palm0 = H.lastPalm ? H.lastPalm.clone() : null; H.palm0For = H.from; }
      if (palm && H.k < 1 && H.palm0) { const e = ease5(H.k); const pw2 = palm.clone(); palm = H.palm0.clone().lerp(pw2, e); if (palm.lengthSq() < 1e-4) palm = pw2; palm.normalize(); }
      if (palm) H.lastPalm = palm.clone();
      rest(sd, q, g.curl, palm);
    };
    const handState = (sd, kind) => { let H = st.hands[sd]; if (!H || H.pose !== pose) { H = st.hands[sd] = { pose, kind: kind || choose(sd), from: null, k: 1, until: t + 2 + Math.random() * 4, ph: Math.random() * 6 }; } return H; };
    const moveTo = (H, kind) => { if (H.kind !== kind) { H.from = H.last ? H.last.clone() : null; H.kind = kind; H.k = 0; H.dur = 0; } };
    // kleine Einlagen: Luftkuss (verspielte Figuren öfter), nur wenn sie gerade nicht redet
    if (!st.evtAt) st.evtAt = t + 20 + Math.random() * 25;
    if (!st.evt && t > st.evtAt && !s.talking && pose !== 'blow' && pose !== 'doggy' && pose !== 'tits' && pose !== 'carry' && pose !== 'mission' && !/Lie/.test(pose) && !s.hand2) { st.evt = { k: 'kiss', t0: t, sd: pose === 'hand' && s.grip ? 'left' : (Math.random() < 0.5 ? 'left' : 'right') }; }
    if (st.evt && t - st.evt.t0 > 2.6) { st.evt = null; st.evtAt = t + (30 + Math.random() * 40) / (0.6 + P.play); }
    const freeHand = sd => {
      const H = handState(sd);
      if (st.evt && st.evt.k === 'kiss' && st.evt.sd === sd) { moveTo(H, 'kiss'); H.until = t + 0.4; guide(sd, TGT.kiss(sd), H); return; }
      if (t > H.until || !TGT[H.kind] || ((pose === 'ride' || pose === 'carry') && !MENU[pose].some(([k]) => k === H.kind) && H.kind !== 'gesture')) {
        const other = st.hands[sd === 'left' ? 'right' : 'left'];
        let next = choose(sd, H.kind === 'gesture' ? 'gesture' : (Math.random() < 0.6 ? H.kind : null));
        if (other && other.kind === next && /breast|balls/.test(next)) next = H.kind;
        moveTo(H, next);
        H.until = t + (H.kind === 'gesture' ? 1.4 + Math.random() * 1.4 : (3 + Math.random() * 6) / (0.75 + 0.35 * E)) * (pose === 'mission' ? 1.6 : 1);   // liegend seltener umgreifen
      }
      guide(sd, (TGT[H.kind] && TGT[H.kind](sd)) || TGT.ownThigh(sd), H);
    };
    // ---------- Aktionen: Klaps, Peitsche, Öl ----------
    const act = s.hand2, striking = (act === 'slap' || act === 'whip') && pose !== 'doggy', oiling = act === 'oil' && pose !== 'doggy';
    const busySd = pose === 'hand' && s.grip ? 'left' : 'right';
    st.strikeLook = null; AVK.whipSide = null; AVK.oilHand = null;
    const strike = sd => {
      const Wp = act === 'whip';
      const g = (pose === 'ride' ? TGT.himChest(sd) : TGT.himThigh(sd)) || TGT.ownThigh(sd);
      let tgt = g.p.clone(); const palm = Wp ? leftW.clone().multiplyScalar(-sgOf(sd)) : g.palm.clone();
      if (Wp) tgt.add(V(0, 0.3 * s0, 0)).addScaledVector(leftW, sgOf(sd) * 0.08 * s0);
      const per = (Wp ? 1.7 : 1.2) / (0.8 + 0.25 * E); st.sk = (st.sk || 0) + dt; const u = (st.sk % per) / per;
      const wind = g.p.clone().add(V(0, (Wp ? 0.42 : 0.26) * s0, 0)).addScaledVector(fwd, -(Wp ? 0.05 : 0.1) * s0).addScaledVector(leftW, sgOf(sd) * (Wp ? 0.26 : 0.14) * s0);
      const recoil = tgt.clone().add(V(0, 0.07 * s0, 0)).addScaledVector(fwd, -0.04 * s0);
      const sm = x => x * x * (3 - 2 * x);
      let pt;
      if (u < 0.55) pt = recoil.clone().lerp(wind, sm(u / 0.55));
      else if (u < 0.63) { const e = (u - 0.55) / 0.08; pt = wind.clone().lerp(tgt, e * e); }
      else if (u < 0.7) { pt = tgt.clone(); if (!st.hitDone) { st.hitDone = true; st.react = { k: 'hitGive', t }; try { AVK.onHit && AVK.onHit(Wp); } catch (e) { quietErr(e); } } }
      else pt = tgt.clone().lerp(recoil, sm((u - 0.7) / 0.3));
      if (u < 0.5) st.hitDone = false;
      pushOut(pt, 0.13);
      rest(sd, pt, Wp ? 0.95 : 0.04, palm);
      st.strikeLook = g.p.clone();
      if (Wp) AVK.whipSide = sd;
      const H = handState(sd); H.last = pt.clone(); H.k = 1; H.until = Math.max(H.until, t + 0.6);
    };
    // Öl: erst aus der Flasche auf die Stelle träufeln, dann mit kreisenden Händen einreiben
    if (oiling && !st.oil) { const onHer = window.__oilHer !== undefined ? window.__oilHer : Math.random() < (pose === 'hand' ? 0.6 : pose === 'ride' ? 0.4 : 0); st.oil = { t0: t, onHer }; }
    if (!oiling) st.oil = null;
    const oilTarget = sd => {
      if (st.oil && st.oil.onHer) return TGT.breast(sd);
      return (pose === 'ride' ? TGT.himChest(sd) : pose === 'blow' ? TGT.himThigh(sd) : (TGT.himBelly(sd) || TGT.himThigh(sd))) || TGT.ownThigh(sd);
    };
    const oilHand = (sd, pourSd) => {
      const ot = t - st.oil.t0, H = handState(sd), g0 = oilTarget(sd);
      const g = Object.assign({}, g0, { rub: 0, circle: 0.045, curl: 0.15 });
      if (sd === pourSd && ot < 3.6) {
        // Flasche über der Stelle, leicht schräg
        const ot0 = oilTarget(sd).p.clone();
        const c = ot0.clone().add(V(0, 0.14 * s0, 0)).addScaledVector(leftW, sgOf(sd) * 0.03 * s0).addScaledVector(fwd, (st.oil.onHer ? 0.12 : -0.1) * s0);
        if (H.kind !== 'oilPour') { H.from = H.last ? H.last.clone() : null; H.kind = 'oilPour'; H.k = 0; H.dur = 0; }
        guide(sd, { p: c, curl: 0.9, rub: 0.004, palm: leftW.clone().multiplyScalar(-sgOf(sd)), oil: true }, H);
        AVK.oilHand = { sd, pour: ot > 0.9 && ot < 3.4, target: oilTarget(sd).p.clone() };
        st.oilLook = oilTarget(sd).p.clone();
      } else {
        if (H.kind !== 'oilRub') { H.from = H.last ? H.last.clone() : null; H.kind = 'oilRub'; H.k = 0; H.dur = 0; }
        guide(sd, g, H);
        AVK.oilRub = { her: !!st.oil.onHer, k: 1 };
        st.oilLook = g.p.clone();
      }
      H.until = Math.max(H.until, t + 1);
    };
    // ---------- Hände verteilen ----------
    const tech = pose === 'hand' ? st.tech : null;
    if (pose === 'doggy' && st.dogFix) {
      // abgestützt: Hände (bzw. Unterarme) auf dem Bett; ab und zu greift eine Hand nach hinten an den Po
      if (!st.reachAt) st.reachAt = t + 12 + Math.random() * 12;
      if (!st.reach && t > st.reachAt && wElb < 0.3) st.reach = { t0: t, sd: Math.random() < 0.5 ? 'left' : 'right' };
      if (st.reach && t - st.reach.t0 > 4.5) { st.reach = null; st.reachAt = t + 15 + Math.random() * 20; }
      ['left', 'right'].forEach(sd => {
        const sg = sgOf(sd), F = st.dogFix[sd], sh = B(sd + 'UpperArm').getWorldPosition(V());
        let tgt = F.h.clone().addScaledVector(fwd, 0.07 * s0 * wElb);
        let palm = V(0, -1, 0), curl = 0.12;
        if (st.reach && st.reach.sd === sd) {
          const rt = t - st.reach.t0, e = rt < 1 ? ease5(rt) : rt > 3.5 ? ease5(Math.max(0, 1 - (rt - 3.5))) : 1;
          const butt = (sd === 'left' ? kp.hipL : kp.hipR).clone().addScaledVector(fwd, -0.06 * s0).add(V(0, 0.05 * s0, 0));
          tgt = tgt.lerp(butt, e).add(V(0, Math.sin(Math.PI * e) * 0.08 * s0, 0)); palm = V(0, -1, 0).lerp(fwd.clone(), e * 0.6); curl = 0.12 + 0.3 * e;
        }
        const pole = sh.clone().addScaledVector(fwd, -0.3).addScaledVector(leftW, sg * 0.35).add(V(0, 0.05 - 0.25 * wElb, 0));
        const wrist = tgt.clone().add(V(0, 0.03 * s0, 0)).addScaledVector(fwd, -0.055 * s0);
        limb(sd + 'UpperArm', sd + 'LowerArm', sd + 'Hand', wrist, pole); B(sd + 'UpperArm').updateWorldMatrix(true, true);
        setHand(sd, fwd.clone().add(V(0, -0.15, 0)).normalize().addScaledVector(leftW, sg * 0.15).normalize(), palm.normalize());
        softFingers(sd, curl, t); thumb(sd, 0.3);
        const H = handState(sd); H.last = tgt.clone(); H.k = 1;
      });
    } else if (pose === 'blowLie' && !striking && !oiling) {
      // Hände auf deinen Oberschenkeln - oder eine hält dich an der Wurzel
      if (!st.blAt || t > st.blAt) { st.blStyle = Math.random() < 0.45 + 0.2 * P.dom ? 'grip' : 'thighs'; st.blAt = t + 10 + Math.random() * 12; }
      ['left', 'right'].forEach(sd => {
        const H = handState(sd);
        if (sd === 'right' && st.blStyle === 'grip' && pen) {
          const gp = pen.base.clone().addScaledVector(pen.axis, pen.L * 0.12);
          if (H.kind !== 'grip') { H.from = H.last ? H.last.clone() : null; H.kind = 'grip'; H.k = 0; H.dur = 0; }
          if (H.k < 1 && H.from) { H.k = Math.min(1, H.k + dt / 0.8); const e = ease5(H.k); const q = H.from.clone().lerp(gp, e).add(V(0, Math.sin(Math.PI * e) * 0.05 * s0, 0)); H.last = q.clone(); rest(sd, q, 0.6, V(0, -1, 0)); }
          else { grip(sd, gp, pen.axis, 0.15 * Math.sin(t * 1.3)); H.last = gp.clone(); }
          return;
        }
        // auf die Ellbogen gestützt, Hände auf deinen Oberschenkeln
        const shp = B(sd + 'UpperArm').getWorldPosition(V()), bedY = st.lieBedY || 0;
        let th = him ? sideOf(him.thighL, him.thighR, sd).clone().add(V(0, 0.06, 0)) : shp.clone().addScaledVector(fwd, 0.25);
        if (th.distanceTo(shp) > 0.5 * s0) th = shp.clone().lerp(th, 0.5 * s0 / th.distanceTo(shp));
        th.y = Math.max(th.y, bedY + 0.05);
        if (H.kind !== 'thighL') { H.from = H.last ? H.last.clone() : null; H.kind = 'thighL'; H.k = 0; H.dur = 0; }
        H.until = t + 1;
        guide(sd, { p: th, curl: 0.3, rub: 0.02, palm: V(0, -1, 0) }, H);
      });
    } else if ((pose === 'tits' || pose === 'titsLie') && !striking && !oiling) {
      // beide Hände drücken die Brüste zusammen - im Takt etwas fester
      ['left', 'right'].forEach(sd => {
        const sg = sgOf(sd), bcx = (sd === 'left' ? kp.nipL : kp.nipR).clone().addScaledVector(fwd, -0.045 * s0);
        const sq = 0.012 * s0 * (0.5 + 0.5 * Math.sin((p - 0.5) * Math.PI * 2 + t));
        const tgt = bcx.addScaledVector(leftW, sg * (0.088 * s0 - sq)).addScaledVector(fwd, 0.015 * s0);
        const H = handState(sd);
        if (H.kind !== 'press') { H.from = H.last ? H.last.clone() : null; H.kind = 'press'; H.k = 0; H.dur = 0; }
        H.until = t + 1;
        guide(sd, { p: tgt, curl: 0.3, rub: 0, palm: leftW.clone().multiplyScalar(-sg).addScaledVector(fwd, -0.2), press: true }, H);
      });
    } else
    if (pose === 'hand' && s.grip) {
      const twist = wTwist * 0.38 * Math.sin((p - 0.5) * Math.PI * 1.6 + t * 0.6);
      grip('right', s.grip.point, s.grip.axis, twist);
    } else if (striking && busySd === 'right') strike('right');
    else if (oiling && st.oil) oilHand('right', 'right');
    else freeHand('right');
    if (pose === 'doggy' && st.dogFix) {}
    else if ((pose === 'tits' || pose === 'titsLie' || pose === 'blowLie') && !striking && !oiling) {}
    else if (act === 'nipple' || act === 'stroke') rest('left', pushOut(kp.nipL.clone().addScaledVector(fwd, 0.035 * s0).add(V(0, act === 'stroke' ? -0.04 - 0.03 * Math.sin(t) : 0, 0)), 0.115), 0.5, fwd.clone().negate());
    else if (act === 'balls' && s.balls && pose !== 'ride') { const H = handState('left'); moveTo(H, 'balls'); guide('left', TGT.balls('left'), H); }
    else if (striking && busySd === 'left') strike('left');
    else if (oiling && st.oil) oilHand('left', pose === 'hand' && s.grip ? 'left' : 'right');
    else if (pose === 'hand' && s.grip && tech === 'twohand' && pen) {
      // beidhändig: die linke Hand hält die Wurzel
      const H = handState('left'); H.until = t + 1;
      const gp = pen.base.clone().addScaledVector(pen.axis, pen.L * 0.08);
      if (H.kind !== 'base') { H.from = H.last ? H.last.clone() : null; H.kind = 'base'; H.k = 0; H.dur = 0; }
      if (H.k < 1 && H.from) { st.transit = st.transit || {}; st.transit.left = t + 0.1; H.k = Math.min(1, H.k + dt / 0.9); const e = ease5(H.k), arc = Math.sin(Math.PI * e); const q = H.from.clone().lerp(gp, e).add(V(0, arc * 0.06 * s0, 0)); pushOut(q, 0.14); H.last = q.clone(); rest('left', q, 0.6, V(0, -1, 0)); }
      else { grip('left', gp, pen.axis, 0); H.last = gp.clone(); }
    }
    else if (pose === 'hand' && tech === 'balls' && s.balls) { const H = handState('left'); moveTo(H, 'balls'); H.until = t + 1; guide('left', TGT.balls('left'), H); }
    else freeHand('left');
    // ---------- Jubel: wenn du „Gekommen" drückst, reißt sie die freie(n) Hand/Hände hoch ----------
    if (st.react && st.react.k === 'come' && !s.measure) {
      const rt = t - st.react.t;
      if (rt < 3.6 && !/doggy|blow|tits|carry/.test(pose)) {
        const env = Math.min(1, rt / 0.35) * Math.min(1, Math.max(0, (3.6 - rt) / 0.6));
        const sides = pose === 'hand' && s.grip ? ['left'] : ['left', 'right'];
        sides.forEach((sd, i) => {
          const sg = sgOf(sd), sh = B(sd + 'UpperArm').getWorldPosition(V());
          const pump = 0.05 * s0 * Math.max(0, Math.sin(rt * 8.5 + i * 0.7));
          const up = sh.clone().add(V(0, 0.34 * s0 + pump, 0)).addScaledVector(leftW, sg * 0.2 * s0).addScaledVector(fwd, 0.02 * s0);
          const cur = B(sd + 'Hand').getWorldPosition(V());
          rest(sd, cur.lerp(up, env), 0.12, fwd.clone().negate());   // offene Hände beim Jubeln (Faust sah nach Zeigen aus)
        });
      }
    }
    // ---------- Nachführen: liegt ihre Hand auf dir zu hoch/zu tief, Ziel im nächsten Bild entsprechend versetzen ----------
    if (!s.measure && st.himTgt && typeof avkSurfQueryHim === 'function') ['left', 'right'].forEach(sd => {
      if (st.himTgt[sd] !== t) { if (st.himCorr) st.himCorr[sd] = (st.himCorr[sd] || 0) * 0.9; return; }
      const hp = B(sd + 'Hand').getWorldPosition(V()).lerp((B(sd + 'MiddleProximal') || B(sd + 'Hand')).getWorldPosition(V()), 0.6), q = avkSurfQueryHim(hp); if (!q) return;
      const d = hp.clone().sub(q.p).dot(q.n) - 0.013 * s0; st.himCorr[sd] = Math.max(-0.03 * s0, Math.min(0.12 * s0, (st.himCorr[sd] || 0) + d * 0.35));
      // nicht erreichbar (Arm zu kurz): Hand eine Weile woanders hinlegen statt in der Luft zu hängen
      st.himFar = st.himFar || {}; st.himFar[sd] = d > 0.035 * s0 ? (st.himFar[sd] || 0) + dt : 0;
      if (st.himFar[sd] > 0.8) { st.himBlock = st.himBlock || {}; st.himBlock[sd] = t + 12; st.himFar[sd] = 0; st.himCorr[sd] = 0; const Hh = st.hands[sd]; if (Hh && /^him/.test(Hh.kind)) { Hh.from = Hh.last ? Hh.last.clone() : null; Hh.kind = 'ownThigh'; Hh.k = 0; Hh.dur = 0; Hh.until = t + 4 + Math.random() * 4; } }
    });
    // ---------- Ausziehen/Anziehen: Hände führen die Kleidung, Hüfte wiegt sich dabei ----------
    if (s.strip && !s.measure && !/doggy|blow|mission|carry/.test(pose)) {
      const u = s.strip.t, D = s.strip.dur || 5, env = Math.min(1, u / 0.4) * Math.min(1, Math.max(0, (D - u) / 0.6));
      const sides = pose === 'hand' && s.grip ? ['left'] : ['left', 'right'];
      sides.forEach((sd, i) => {
        const sg = sgOf(sd), sh = B(sd + 'UpperArm').getWorldPosition(V()), cur = B(sd + 'Hand').getWorldPosition(V());
        let tg;
        if (u < D * 0.4) { const k = u / (D * 0.4); const chest = kp.chestP.clone().addScaledVector(fwd, 0.1 * s0).addScaledVector(leftW, sg * 0.07 * s0); const over = sh.clone().add(V(0, 0.28 * s0, 0)).addScaledVector(leftW, -sg * 0.05 * s0).addScaledVector(fwd, 0.04 * s0); tg = chest.lerp(over, Math.sin(k * Math.PI * 0.5) ** 2); }
        else if (u < D * 0.78) { const k = (u - D * 0.4) / (D * 0.38); const hip = (sd === 'left' ? kp.hipL : kp.hipR).clone().addScaledVector(leftW, sg * 0.03 * s0); const th = (sd === 'left' ? kp.thighL : kp.thighR).clone().addScaledVector(leftW, sg * 0.05 * s0).addScaledVector(fwd, 0.03 * s0); tg = hip.lerp(th, k); }
        else tg = (sd === 'left' ? kp.thighL : kp.thighR).clone().addScaledVector(leftW, sg * 0.05 * s0).add(V(0, 0.06 * s0, 0));
        rest(sd, cur.lerp(pushOut(tg, 0.1), env), 0.55, fwd.clone().negate());
      });
      const sw2 = env * (s.strip.mode === 'off' ? 1 : 0.6);
      Radd('hips', 0, 0.09 * sw2 * Math.sin(u * 3.2), 0.05 * sw2 * Math.sin(u * 6.4));
      Radd('spine', 0, -0.06 * sw2 * Math.sin(u * 3.2 + 0.4), -0.03 * sw2 * Math.sin(u * 6.4 + 0.3));
      st.stripLook = true;
    } else st.stripLook = false;
    // ---------- Kopf und Blick ----------
    if (t > st.glanceAt) {
      const r = Math.random(); st.glance = null; st.glanceAction = false;
      const away = (1 - P.gaze) * 0.55, act2 = 0.18 + 0.1 * P.soft;
      if (r < away) st.glance = V((Math.random() - 0.5) * 0.5, -0.12 - Math.random() * 0.2, (Math.random() - 0.5) * 0.2);
      else if (r < away + act2 && pose !== 'blow') st.glanceAction = true;
      st.glanceAt = t + (st.glance || st.glanceAction ? 0.8 + Math.random() * 1.4 : (2.5 + Math.random() * 5) * (0.7 + P.gaze * 0.6));
      if (Math.random() < 0.5) st.blinkAt = Math.min(st.blinkAt, t + 0.05);   // beim Blickwechsel blinzeln
    }
    let want = s.cam.clone(); if (st.glance) want.add(st.glance);
    if (st.glanceAction) {
      if (!st.gTarget || st.gTargetAt !== st.glanceAt) { st.gTargetAt = st.glanceAt; st.gTarget = Math.random() < 0.5 ? 'body' : 'chest'; }
      want = (pose === 'hand' && s.grip ? s.grip.point.clone() : pose === 'ride' && him ? (st.gTarget === 'chest' ? him.chest.clone() : him.belly.clone()) : (pose === 'tits' || pose === 'titsLie') && pen ? pen.base.clone().addScaledVector(pen.axis, pen.L) : him && pose !== 'doggy' ? him.chest.clone() : want);
    }
    if (st.strikeLook && Math.sin(t * 0.9) > -0.2) want = st.strikeLook.clone();
    if (st.oil && st.oilLook && Math.sin(t * 0.7) > -0.4) want = st.oilLook.clone();
    if (st.react && t - st.react.t < (/edge|come/.test(st.react.k) ? 4 : 1.6) && /user|come|edge/.test(st.react.k)) want = s.cam.clone();
    if (st.evt && st.evt.k === 'kiss') want = s.cam.clone();
    if (st.stripLook) want = s.cam.clone();
    if (pose === 'doggy') {
      const hp0 = B('head').getWorldPosition(V()), fw0 = st.dogFw || fwd;
      const ahead = hp0.clone().addScaledVector(fw0, 1).add(V(0, -0.15 + 0.25 * wArch, 0));
      const back = (wBackLook > 0.5 || (st.react && t - st.react.t < 2)) || Math.sin(t * 0.21 + ph0) > 0.75;
      want = back ? s.cam.clone() : ahead;
    }
    if ((pose === 'tits' || pose === 'titsLie') && !st.glance && Math.sin(t * 0.17 + ph0) > -0.5) want = s.cam.clone();
    if ((pose === 'mission' || pose === 'carry') && !st.glance && !st.glanceAction && Math.sin(t * 0.19 + ph0) > -0.6) want = s.cam.clone();
    if (pose === 'blowLie') want = s.cam.clone();   // Blickkontakt beim Blasen
    st.look = st.look ? st.look.lerp(want, Math.min(1, dt * 4.5)) : want.clone();
    if (!st.tiltAt || t > st.tiltAt) { st.tiltTo = Math.random() < 0.55 ? (Math.random() < 0.7 ? P.tiltSide : -P.tiltSide) * (P.tiltAmt + Math.random() * 0.08) : 0; st.tiltAt = t + 3 + Math.random() * 7; }
    st.tilt = (st.tilt || 0) + (st.tiltTo - (st.tilt || 0)) * Math.min(1, dt * 1.4);
    const lip = s.lip || null, lv = lip ? lip.level : (s.talking ? 0.5 : 0);
    st.lvS = st.lvS + (lv - st.lvS) * Math.min(1, dt * 8);
    st.vvLag = (st.vvLag || 0) + (vv - (st.vvLag || 0)) * Math.min(1, dt * 3);
    if (pose !== 'blow' && pose !== 'blowLie') {
      const hp = B('head').getWorldPosition(V()); const dv = st.look.clone().sub(hp);
      // Blickrichtung im Raum des Brustkorbs (stimmt auch, wenn sie liegt oder auf allen vieren ist)
      const par = B('neck') ? B('neck').parent : B(cal.chestN);
      const dl = dv.clone().applyQuaternion(par.getWorldQuaternion(new T.Quaternion()).invert());
      let yaw = Math.atan2(dl.x * k0, dl.z * k0), pitch = Math.atan2(dl.y, Math.hypot(dl.x, dl.z));
      const yMax = pose === 'doggy' ? 1.5 : 1.2; yaw = Math.max(-yMax, Math.min(yMax, yaw)); pitch = Math.max(-0.9, Math.min(0.8, pitch));
      const yk = pose === 'doggy' ? 0.45 : 0.35;
      // Nicken beim Reden, Zustimmung wenn du schreibst, Nachfedern beim Reiten
      let nod = s.talking ? 0.05 * Math.sin(t * 4.3) * (0.3 + st.lvS) + 0.03 * st.lvS : 0;
      if (st.react && st.react.k === 'user' && t - st.react.t < 1.2) nod += 0.09 * Math.sin((t - st.react.t) * 9) * (1 - (t - st.react.t) / 1.2);
      if (st.react && st.react.k === 'edge' && t - st.react.t < 2) nod += 0.1 * Math.sin((t - st.react.t) * 11) * (1 - (t - st.react.t) / 2);   // „ja, ja"
      if (st.react && st.react.k === 'come') { const rt = t - st.react.t; st.comeBob = rt < 1.4 ? -0.2 * Math.sin(Math.PI * rt / 1.4) : 0; if (rt < 1.4) {} else if (rt < 3.6) nod += 0.08 * Math.sin((rt - 1.4) * 9) * (1 - (rt - 1.4) / 2.2); }
      let bob = (pose === 'ride' || pose === 'carry' ? -0.07 * st.vvLag : 0) - 0.16 * (st.archW || 0) + 0.04 * (st.rip || 0) * (/doggy|ride|mission|carry/.test(pose) ? 1 : 0.4);
      if (st.react && st.react.k === 'come') bob += st.comeBob || 0;
      // kurz vor dem Höhepunkt: Kopf in den Nacken (Reiten), Augen öfter zu
      if (ar > 0.8) { const k = (ar - 0.8) / 0.2; st.climaxPh = (st.climaxPh || 0) + dt * 0.35; const w = Math.max(0, Math.sin(st.climaxPh)) * k; bob -= (pose === 'ride' ? 0.22 : 0.08) * w; st.eyesShut = w; } else st.eyesShut = 0;
      const a = 0.8 + 0.4 * E;
      const ny = 0.07 * a * nz(t, 0.31, 0.53, 0.87, ph0), np = 0.045 * a * nz(t, 0.41, 0.67, 1.1, 2 + ph0), nr = 0.04 * a * nz(t, 0.23, 0.37, 0.71, 4 + ph0);
      R('neck', -(pitch * 0.35) - 0.03 + np * 0.5 + bob, yaw * yk + ny * 0.5, (nr + st.tilt) * 0.5);
      R('head', -(pitch * 0.35) - 0.03 + np * 0.5 + nod + bob * 0.5, yaw * yk + ny * 0.5, (nr + st.tilt) * 0.6);
    }
    // Augen: kleine Blicksprünge um den Blickpunkt (Sakkaden)
    if (!st.sacAt || t > st.sacAt) { st.sac = V((Math.random() - 0.5) * 0.05, (Math.random() - 0.5) * 0.035, 0); st.sacAt = t + 0.25 + Math.random() * (st.glance ? 0.5 : 1.3); }
    if (AV.look) AV.look.position.copy(st.look).add(st.sac);
    // ---------- Glätten der Arme, Hände, Finger und des Kopfes ----------
    if (!s.measure) {
      const gripping = pose === 'hand' && s.grip;
      if (!gripping) { if (striking && busySd === 'right') smooth(ARM('right'), 22, dt); else smooth2(ARM('right'), 11, dt); } else { st.q2 = st.q2 || {}; ARM('right').forEach(n => { const b = B(n); if (b) { st.q2[n] = b.quaternion.clone(); st.q[n] = b.quaternion.clone(); } }); }
      if (striking && busySd === 'left') smooth(ARM('left'), 22, dt); else smooth2(ARM('left'), tech === 'twohand' ? 18 : 11, dt);
      if (!gripping) smooth(FINGERS('right'), 14, dt);
      smooth(FINGERS('left'), 14, dt);
      if (pose !== 'blow' && pose !== 'blowLie') smooth(['neck', 'head'], 10, dt);
    }
    // ---------- Mimik ----------
    const em = vrm.expressionManager;
    if (em) {
      if (st.blinkT < 0 && t > st.blinkAt) st.blinkT = 0;
      let bl = 0; if (st.blinkT >= 0) { st.blinkT += dt; bl = st.blinkT < 0.07 ? st.blinkT / 0.07 : st.blinkT < 0.17 ? 1 - (st.blinkT - 0.07) / 0.1 : 0; if (st.blinkT >= 0.17) { st.blinkT = -1; st.blinkAt = t + (Math.random() < 0.15 + 0.15 * ar ? 0.12 : P.blink * (0.5 + Math.random()) * (1 - 0.35 * ar)); } }
      if (!st.winkAt) st.winkAt = t + 30 + Math.random() * 40;
      let wink = 0; if (s.talking && t > st.winkAt && P.play > 0.15) { st.winkT = (st.winkT || 0) + dt; wink = st.winkT < 0.12 ? st.winkT / 0.12 : st.winkT < 0.45 ? 1 : Math.max(0, 1 - (st.winkT - 0.45) / 0.12); if (st.winkT > 0.6) { st.winkT = 0; st.winkAt = t + 35 + Math.random() * 50; } }
      // Ziele, dann weich nachführen (Mund schnell, Rest langsamer)
      const X = { aa: 0, oh: 0, ih: 0, ee: 0, ou: 0, relaxed: 0.25 + 0.45 * ar, happy: 0, surprised: 0, angry: 0 };
      if (pose === 'blow' || pose === 'blowLie') { X.aa = 0.72; X.oh = 0.35; X.happy = pose === 'blowLie' ? 0.08 : 0; }
      else if (s.talking) {
        const sh = lip && lip.shape ? lip.shape : { aa: 0.6, oh: 0.2, ih: 0.1, ee: 0.1, ou: 0.1 };
        const o = Math.min(1, st.lvS * 1.6);
        X.aa = o * sh.aa; X.oh = o * sh.oh; X.ih = o * sh.ih; X.ee = o * sh.ee; X.ou = o * sh.ou;
        X.happy = P.smile * 0.8 + 0.1 * Math.sin(t * 0.7);
      } else {
        // Lust: Mund leicht offen, beim Reiten im Takt
        X.aa = /^(ride|doggy|mission|carry)$/.test(pose) ? 0.1 * ar + 0.14 * ar * Math.max(0, pose === 'doggy' ? -vv : vv) + (pose === 'doggy' ? 0.06 : 0) : pose === 'tits' ? 0.12 + 0.05 * ar : 0.04 * ar;
        X.oh = 0.03 + 0.14 * ar + (pose === 'ride' ? 0.1 * ar * Math.max(0, -vv) : 0) + 0.08 * Math.min(1, st.spd) * (0.4 + ar);
        X.happy = (P.smile * (1 - ar)) + 0.07 * Math.max(0, nz(t, 0.2, 0.33, 0.5, 7));
      }
      if (P.dom > 0.4 && !s.talking && pose !== 'blow') X.angry = 0.06 * P.dom;
      // Lust: Brauen innen hoch (sad), steigt mit der Erregung; beim Durchstrecken Mund weiter auf
      X.sad = (0.05 + 0.3 * ar) * (s.talking ? 0.4 : 1) + 0.25 * (st.archW || 0);
      if (!s.talking && pose !== 'blow' && pose !== 'blowLie') { X.aa += 0.18 * (st.archW || 0); X.oh += 0.12 * (st.archW || 0); }
      st.squint = Math.max((st.squint || 0) - dt * 2.5, Math.min(1, Math.abs(st.rip || 0) * 8) * (0.3 + ar));
      if (st.evt && st.evt.k === 'kiss') { const et = t - st.evt.t0; const f = et < 0.5 ? et / 0.5 : et < 1.6 ? 1 : Math.max(0, 1 - (et - 1.6) / 0.6); X.ou = Math.max(X.ou, 0.75 * f * (et < 1.3 ? 1 : 0.3)); X.happy = Math.max(X.happy, 0.4 * f * (et > 1.2 ? 1 : 0.3)); X.aa = 0; }   // forsche Figuren: etwas strengerer Blick
      // Reaktionen
      if (st.react) {
        const rt = t - st.react.t, f = rt < 0.15 ? rt / 0.15 : Math.max(0, 1 - (rt - 0.15) / 1.2);
        if (st.react.k === 'hit' || st.react.k === 'poke') { X.surprised = 0.45 * f; X.oh += 0.2 * f; }
        else if (st.react.k === 'user') X.happy = Math.max(X.happy, 0.5 * f);
        else if (st.react.k === 'come') { X.surprised = 0.4 * Math.max(0, 1 - rt / 0.6); X.happy = Math.max(X.happy, 0.95 * Math.min(1, rt / 0.4) * Math.max(0, 1 - (rt - 3) / 2)); X.aa = Math.max(X.aa, 0.45 * Math.min(1, rt / 0.3) * Math.max(0, 1 - (rt - 2.2) / 1.2)); X.sad = 0; }
        else if (st.react.k === 'edge') { const f2 = Math.min(1, rt / 0.25) * Math.max(0, 1 - (rt - 3.2) / 1); X.surprised = 0.3 * Math.max(0, 1 - rt / 0.8); X.oh = Math.max(X.oh, 0.35 * f2); X.sad = Math.max(X.sad || 0, 0.45 * f2); X.happy = Math.max(X.happy, 0.25 * f2); }
        else if (st.react.k === 'hitGive') X.happy = Math.max(X.happy, 0.25 * f * (0.5 + P.dom));
        if (rt > 5.2) st.react = null;
      }
      const set = (n, x) => { try { em.setValue(n, Math.max(0, Math.min(1, x))); } catch (e) { quietErr(e); } };
      Object.keys(X).forEach(n => { const k = /^(aa|oh|ih|ee|ou)$/.test(n) ? 20 : 5; st.ex[n] = (st.ex[n] === undefined ? X[n] : st.ex[n] + (X[n] - st.ex[n]) * Math.min(1, dt * k)); set(n, st.ex[n]); });
      const lids = 0.22 * ar + (X.happy > 0.4 ? 0.1 : 0) + 0.7 * (st.eyesShut || 0) + 0.25 * (st.squint || 0) + 0.35 * (st.archW || 0);
      set('blink', Math.max(bl, lids - X.surprised * 0.4)); set('blinkLeft', wink);
    }
    // ---------- Brüste: jede schwingt für sich (andere Federhärte, Anstoß zeitversetzt), im Takt angestoßen ----------
    if (busts.length && !s.measure && dt > 0) {
      if (!st.bustInit) { st.bustInit = true; busts.forEach(j => { const sd = /_L_|Left|\.L/i.test(j.bone.name) ? 1 : -1; if (j.settings) { j.settings.stiffness *= sd > 0 ? 0.76 : 1.22; j.settings.dragForce = Math.max(0.05, j.settings.dragForce * (sd > 0 ? 0.85 : 1.12)); } }); }
      const H = st.accH || (st.accH = []); H.push([t, st.accS || 0]); while (H.length > 2 && H[0][0] < t - 0.2) H.shift();
      const late = (H.find(h => h[0] >= t - 0.11) || H[0])[1];
      const dir = pose === 'doggy' || pose === 'mission' ? (st.dogFw && pose === 'doggy' ? st.dogFw : fwd).clone() : pose === 'tits' || pose === 'titsLie' ? V(0, 1, 0) : V(0, 1, 0);
      const g = { ride: 1, doggy: 0.9, mission: 0.9, carry: 1, tits: 0.6, titsLie: 0.5, hand: 0.25, blow: 0.2, blowLie: 0.35 }[pose] || 0.3;
      const mag = 0.0008 * s0 * g * (0.7 + 0.6 * ar), lw = leftW || V(1, 0, 0);
      busts.forEach(j => {
        if (!j._prevTail || !j._currentTail) return;
        const sd = /_L_|Left|\.L/i.test(j.bone.name) ? 1 : -1, a = sd > 0 ? (st.accS || 0) : late;
        j._prevTail.addScaledVector(dir, a * mag * (sd > 0 ? 1 : 0.85)).addScaledVector(lw, -sd * Math.abs(a) * mag * 0.45);
        // kleine Eigenbewegung je Seite (Atmung/Gewicht), damit sie nie im Gleichschritt laufen
        j._prevTail.x += 0.00012 * s0 * Math.sin(t * (sd > 0 ? 2.1 : 2.6) + (sd > 0 ? 0 : 1.3));
      });
    }
    st.kp = kp;
    return st;
  }
  // Antippen: nur die Brust (VRoid: J_Sec_*_Bust-Federknochen) bekommt einen Schubs nach unten
  const busts = []; try { vrm.springBoneManager.joints.forEach(j => { if (j && j.bone && /bust/i.test(j.bone.name || '')) busts.push(j); }); } catch (e) { quietErr(e); }
  frame.poke = (amt, side) => {
    st.react = { k: 'poke', t: st.t };
    if (!busts.length) return false;
    busts.forEach(j => {
      if (!j._currentTail || !j._prevTail) return;
      const sd = /_L_|Left|\.L/i.test(j.bone.name) ? 1 : -1; const k = side ? (sd === side ? 1 : 0.55) : 1;
      j._prevTail.copy(j._currentTail).add(V(0, 0.022 * (amt || 1) * k, 0.006));
    });
    return true;
  };
  frame.react = k => { st.react = { k, t: st.t }; };
  frame.hasBust = busts.length > 0;
  frame.state = st;
  return frame;
}
async function avkVrmShow(figId) {
  const vrm = AV.vrm; if (!vrm) return;
  // 4.58: von Claude gebaute Figuren bleiben in der normalen 3D-Ansicht (angezogen, keine Stellungen - so steht es in ihrer Lizenz)
  if (/^claude_/.test(AV.key || '')) return;
  const my = ++AVK.build, T = AV.T;
  const rec = AV.key ? await avGet(AV.key).catch(() => null) : null;
  const meta = (rec && rec.meta) || {};
  if (AV.sleeve) AV.sleeve.visible = false;
  const bi = avkVrmBodyIntact(vrm); AVK.intact = bi.intact; AVK.lic = meta.sexual === false;
  { const lk = (AV.key || '?') + (bi.intact ? 'v' : 'l'); AVK.intactLogged = AVK.intactLogged || {}; if (!AVK.intactLogged[lk]) { AVK.intactLogged[lk] = 1; avkLog(`Körper unter der Kleidung: ${bi.intact ? 'vollständig' : 'lückenhaft'} (${Math.round(bi.cov * 100)} %)`); } }   // einmal je Modell (sonst füllte die Zeile das Protokoll)
  avkVrmClothes(vrm, avkVrmNude(AV.key, meta));
  const cal = avkVrmCalib(vrm);
  AVK.B = { root: vrm.scene, isVrm: true, vrm, bones: {} }; AVK.vrmMode = true; AVK.figId = figId; AVK.spec = null;
  AVK.rig = avkVrmRig(vrm, cal);
  AVK.jig = dt => { vrm.update(dt); }; AVK.jig.poke = (a, sd) => AVK.rig.poke(a, sd);
  AVK.hair = null;
  AVK.pen = MH.mhPenis(T, avkPenisSpec()); AV.scene.add(AVK.pen);
  let K = null; try { K = await avkKit(); } catch (e) { quietErr(e); }
  if (my !== AVK.build) return;
  if (K && localStorage.getItem('companion_av3dMe') !== 'false') { try { const me = await avkMeBuild(K); if (me) AV.scene.add(me.B.root); } catch (e) { avkMeUnload(); } } else avkMeUnload();
  // Penis im Hautton seines Körpers (aus der Textur gemittelt), damit kein Farbsprung an der Wurzel ist
  try {
    if (AVK.me && AVK.pen) {
      let map = null; AVK.me.B.root.traverse(x => { if (!map && x.isSkinnedMesh && x.material && x.material.map) map = x.material.map; });
      if (map) {
        const av = avkTexAvg(map), c = new T.Color().setRGB(av[0], av[1], av[2], T.SRGBColorSpace);
        const spec = Object.assign(avkPenisSpec(), { skin: '#' + c.getHexString(), glans: '#' + c.clone().lerp(new T.Color('#c25a66'), 0.5).getHexString() });
        const np = MH.mhPenis(T, spec); AV.scene.remove(AVK.pen); AVK.pen = np; AV.scene.add(np);
      }
    }
  } catch (e) { avkLog('Penis-Hautton: ' + e.message); }
  if (my !== AVK.build) return;
  AVK.pen3 = null; AVK.frames = 0;
  avkSetPose(AVK.poseMode === 'auto' ? (AVK.pose || 'hand') : AVK.poseMode);
  avkPlace(0.5, 1 / 60); avkCamera(0);
  for (let i = 0; i < 30; i++) avkPlace(0.5, 1 / 30);
  try { vrm.springBoneManager && vrm.springBoneManager.reset(); } catch (e) { quietErr(e); }
  avkLights(true);
  AV.renderer.toneMapping = T.NoToneMapping;   // Anime-Materialien (MToon) sind für ungefilterte Farben gemacht
  if (AVK.room) { AVK.room.key.intensity = 1.25; if (AVK.room.hemi) AVK.room.hemi.intensity = 0.45; } if (AVK.camFill) AVK.camFill.intensity = 0.35;
  if (AVK.me && !AVK.me.simple) { AVK.me.simple = true; avkSimplify(AVK.me.B.root); avkShadows(AVK.me.B.root); }
  avkSimplify(AVK.pen); avkSimplify(AVK.room && AVK.room.R); avkShadows(AVK.pen);
  vrm.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  avkPlaceRoom();
  try { if (AV.renderer.compileAsync) await AV.renderer.compileAsync(AV.scene, AV.camera); } catch (e) { quietErr(e); }
  if (my !== AVK.build) return;
  AVK.on = true; avMsg('');
}
{
  const oShow = avShowFigure;
  avShowFigure = async function (figId) {
    AV.figId = figId;
    await avClaudeAuto(figId);
    if (avMap()[figId]) { avkUnload(); AV.key = null; const r = await oShow.call(this, figId); if (AV.vrm && localStorage.getItem('companion_vrmRoom') !== 'false') { try { await avkVrmShow(figId); } catch (e) { avkLog('VRM-Zimmer: ' + (e && e.message)); avkUnload(); } } return r; }
    return avkShow(figId);
  };
  const oFrame = avFrame;
  avFrame = function () {
    if (!AVK.on || !AVK.B) return oFrame.apply(this, arguments);
    if (AV.sleeve && AVK.vrmMode) AV.sleeve.visible = false;   // alter Zylinder aus der einfachen Ansicht
    const dt = Math.min(0.05, AV.clock.getDelta()), t = AV.clock.elapsedTime;
    const cfg = avCfg();
    let p = AV.probe ? avProbeP(t, dt) : avPosAt(performance.now() - cfg.delay + 30);
    if (cfg.invert) p = 1 - p;
    p = avkPFilter(p, dt);
    avkCamera(t);
    avLipFrame(dt);
    avkPlace(p, dt);
    try { avk2Frame(dt, t); } catch (e) { if (!AVK2.err) { AVK2.err = 1; avkLog('Zweite Figur: ' + e.message); } }
    if (AVK.room) AVK.room.flames.forEach(([fl, pl], i) => { const f = 0.85 + 0.15 * Math.sin(t * 11 + i * 2) * Math.sin(t * 7.3 + i) + 0.05 * Math.random(); if (pl) pl.intensity = 0.5 * f * (AVK.moodFlame === undefined ? 1 : AVK.moodFlame); fl.scale.set(1, 2 * f, 1); });
    try { avkBedDip(dt); } catch (e) { quietErr(e); }
    avRender();
    avkBlendRestore();
    try { avkPerf(dt); } catch (e) { quietErr(e); }
  };
  const oClose = avClose;
  avClose = function () { const r = oClose.apply(this, arguments); return r; };
  // Einstellungen: Körper-Regler für den Baukasten
  const oSheet = avSheet;
  avSheet = async function () {
    await oSheet.apply(this, arguments);
    if (AV.vrm && AV.key) {
      const body0 = document.querySelector('#av3dSheet .sheet-body'); if (!body0) return;
      const rec = await avGet(AV.key).catch(() => null), meta = (rec && rec.meta) || {};
      const vb = document.createElement('div');
      const lic = meta.sexual === false;
      vb.innerHTML = `<h3 style="font-size:15px; margin:0 0 6px;">Eigene Figur (VRM)</h3>
        <label style="display:flex; gap:10px; align-items:center; font-size:13px;"><input type="checkbox" id="avkVrmRoom" ${localStorage.getItem('companion_vrmRoom') !== 'false' ? 'checked' : ''}> Im Zimmer mit Stellungen (Hand, Mund, Reiten) und dir</label>
        <label style="display:flex; gap:10px; align-items:center; font-size:13px; margin-top:6px; ${lic ? 'opacity:.5;' : ''}"><input type="checkbox" id="avkVrmNude" ${avkVrmNude(AV.key, meta) ? 'checked' : ''} ${lic ? 'disabled' : ''}> Kleidung ausziehen (soweit das Modell es zulässt)</label>
        ${lic ? '<p class="hint">Die Lizenz dieses Modells erlaubt keine sexuelle Darstellung - deshalb bleibt es angezogen.</p>' : '<p class="hint" style="margin-top:4px;">Was der Ersteller direkt in die Haut gemalt hat (z. B. Unterwäsche), bleibt sichtbar.</p>'}
        <label style="display:flex; gap:10px; align-items:center; margin-top:6px; font-size:13px;"><input type="checkbox" id="avkMeOn2" ${localStorage.getItem('companion_av3dMe') !== 'false' ? 'checked' : ''}> Mich mit anzeigen</label>
        <label style="display:flex; gap:10px; align-items:center; margin-top:6px; font-size:13px;"><input type="checkbox" id="avkMeToon" ${localStorage.getItem('companion_av3dMeToon') !== 'false' ? 'checked' : ''}> Mich im Anime-Stil zeichnen (passt besser zu VRM-Figuren)</label>
        <label style="display:flex; gap:10px; align-items:center; margin-top:6px; font-size:13px;"><input type="checkbox" id="avkSecond" ${localStorage.getItem('companion_av3dSecond') === 'true' ? 'checked' : ''}> Zweite Figur zeigen (Test) - wer aus dem Chat zuletzt gesprochen hat, kniet neben dir</label>
        <label style="display:flex; gap:10px; align-items:center; margin-top:6px; font-size:13px;"><input type="checkbox" id="avkHandsLive" ${localStorage.getItem('companion_av3dHands') === 'live' ? 'checked' : ''}> Meine Hände lebhaft (wandern, streicheln) - sonst ruhig an einer Stelle</label>
        <div class="btn-row" style="margin-top:8px;"><button type="button" class="btn-secondary" id="avkVrmSave">⤓ VRM-Datei speichern</button></div>
        <hr style="border:0; border-top:1px solid var(--line); margin:16px 0;">`;
      body0.insertBefore(vb, body0.firstChild);
      const reshow = () => { const f = AV.figId; AV.key = null; avkUnload(); avShowFigure(f); };
      vb.querySelector('#avkVrmRoom').onchange = e => { safeSet('companion_vrmRoom', e.target.checked ? 'true' : 'false'); reshow(); };
      const nu = vb.querySelector('#avkVrmNude'); if (!lic) nu.onchange = e => { avkSetNude(AV.key, e.target.checked); if (AV.vrm) avkVrmClothes(AV.vrm, e.target.checked && !!AVK.vrmMode); };
      vb.querySelector('#avkMeOn2').onchange = e => { safeSet('companion_av3dMe', e.target.checked ? 'true' : 'false'); reshow(); };
      vb.querySelector('#avkMeToon').onchange = e => { safeSet('companion_av3dMeToon', e.target.checked ? 'true' : 'false'); try { avkMeToon(); } catch (er) { quietErr(er); } }; vb.querySelector('#avkHandsLive').onchange = e => { safeSet('companion_av3dHands', e.target.checked ? 'live' : 'calm'); AVK.hisH = null; }; vb.querySelector('#avkSecond').onchange = e => { safeSet('companion_av3dSecond', e.target.checked ? 'true' : 'false'); if (!e.target.checked) avk2Unload(); };
      vb.querySelector('#avkVrmSave').onclick = () => { if (!rec || !rec.blob) return; const a = document.createElement('a'); a.href = URL.createObjectURL(rec.blob); a.download = (rec.name || 'figur').replace(/[^\w\-äöüÄÖÜß ]+/g, '_') + '.vrm'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); };
      return;
    }
    if (!AVK.on || !AVK.figId) return;
    const body = document.querySelector('#av3dSheet .sheet-body');
    const f = getFigure(AVK.figId), v = f && latestVersion(f);
    const sp = avkSpec(AVK.figId);
    const box = document.createElement('div');
    box.innerHTML = `<h3 style="font-size:15px; margin:0 0 6px;">Körper von ${esc(v ? v.name.split(' ')[0] : '')}</h3>
      <p class="hint" style="margin-top:0;">Automatisch aus ihrem Phantombild. Hier kannst du nachschärfen - das gilt nur für 3D.</p>
      ${[['cup', 'Oberweite', -0.3, 1], ['firm', 'Brust straff', -1, 1], ['butt', 'Po', -1, 1], ['hips', 'Hüfte', -1, 1], ['waist', 'Taille', -1, 1], ['weight', 'Figur (schlank ↔ kräftig)', -1, 1], ['muscle', 'Muskeln', -1, 1], ['height', 'Größe', -0.5, 1], ['lipUp', 'Lippen', -1, 1], ['elfEars', 'Elfenohren', 0, 1]].map(([k, l, a, b]) => `<label style="display:block; font-size:13px; margin-top:8px;">${l}<input type="range" data-p="${k}" min="${a}" max="${b}" step="0.05" value="${sp.params[k] || 0}" style="width:100%;"></label>`).join('')}
      <div style="display:flex; gap:10px; flex-wrap:wrap; margin-top:10px; font-size:13px;">
        <label>Haut <input type="color" data-l="skin" value="${sp.look.skin}"></label>
        <label>Augen <input type="color" data-l="iris" value="${sp.look.iris}"></label>
        <label>Haare <input type="color" data-h="color" value="${sp.hair.color}"></label>
      </div>
      <label style="display:block; font-size:13px; margin-top:8px;">Haarlänge<input type="range" data-h="length" min="0.1" max="0.6" step="0.02" value="${sp.hair.length || 0.45}" style="width:100%;"></label>
      <label style="display:flex; gap:10px; align-items:center; margin-top:6px; font-size:13px;"><input type="checkbox" data-h="bangs" ${sp.hair.bangs ? 'checked' : ''}> Pony</label>
      <label style="display:block; font-size:13px; margin-top:10px;">Grafik <select id="avkQual" style="width:auto; margin-left:6px;"><option value="hoch">hoch (Schatten weich, Reflexe)</option><option value="mittel">mittel</option><option value="einfach">einfach (ohne Schatten)</option></select></label>
      <label style="display:flex; gap:10px; align-items:center; margin-top:10px; font-size:13px;"><input type="checkbox" id="avkFace" ${localStorage.getItem('companion_av3dFace') === 'true' ? 'checked' : ''}> Gesicht aus ihrem Porträt übernehmen (experimentell)</label>
      <div class="btn-row" style="margin-top:10px;"><button type="button" class="btn-secondary" id="avkReset">↺ Wieder aus dem Phantombild</button><button type="button" class="btn-secondary" id="avkLm">🎯 Gesichtspunkte</button></div>
      <h3 style="font-size:15px; margin:16px 0 6px;">Dein Penis</h3>
      <p class="hint" style="margin-top:0;">Aus deinem Profil (Phantombild Intimbereich). Feinjustierung:</p>
      ${(() => { const ps = avkPenisSpec(); return `<label style="display:block; font-size:13px;">Länge: <span id="avkPL">${Math.round(ps.length * 100)}</span> cm<input type="range" id="avkPLen" min="0.09" max="0.24" step="0.005" value="${ps.length}" style="width:100%;"></label>
      <label style="display:block; font-size:13px; margin-top:6px;">Umfang: <span id="avkPG">${Math.round(ps.girth * 100)}</span> cm<input type="range" id="avkPGir" min="0.09" max="0.17" step="0.005" value="${ps.girth}" style="width:100%;"></label>`; })()}
      <h3 style="font-size:15px; margin:16px 0 6px;">Dein Körper</h3>
      <label style="display:flex; gap:10px; align-items:center; font-size:13px;"><input type="checkbox" id="avkMeOn" ${localStorage.getItem('companion_av3dMe') !== 'false' ? 'checked' : ''}> Mich mit anzeigen (aus meinem Profil)</label>
      ${(() => { const mp = avkMeSpec().params; return [['weight', 'Figur (schlank ↔ kräftig)', -1, 1], ['muscle', 'Muskeln', -1, 1], ['height', 'Größe', -1, 1]].map(([k, l, a, b]) => `<label style="display:block; font-size:13px; margin-top:8px;">${l}<input type="range" data-m="${k}" min="${a}" max="${b}" step="0.05" value="${mp[k] || 0}" style="width:100%;"></label>`).join(''); })()}
      <hr style="border:0; border-top:1px solid var(--line); margin:16px 0;">`;
    body.insertBefore(box, body.firstChild);
    let tmr = 0;
    const rebuild = () => { clearTimeout(tmr); tmr = setTimeout(() => { avkShow(AVK.figId); }, 500); };
    box.querySelectorAll('input[data-p]').forEach(i => i.oninput = () => { avkSetOverride(AVK.figId, 'params', i.dataset.p, +i.value); rebuild(); });
    box.querySelectorAll('input[data-l]').forEach(i => i.onchange = () => { avkSetOverride(AVK.figId, 'look', i.dataset.l, i.value); rebuild(); });
    box.querySelectorAll('input[data-h]').forEach(i => i[i.type === 'range' ? 'oninput' : 'onchange'] = () => { avkSetOverride(AVK.figId, 'hair', i.dataset.h, i.type === 'checkbox' ? i.checked : i.type === 'range' ? +i.value : i.value); rebuild(); });
    const qs = box.querySelector('#avkQual'); qs.value = avkQ(); qs.onchange = () => { safeSet('companion_av3dQ', qs.value); avkLog('Grafikstufe ' + qs.value); const fig = AVK.figId; closeSheet('av3dSheet'); avkHardReset(); avOpen(fig); };
    box.querySelector('#avkFace').onchange = e => { safeSet('companion_av3dFace', e.target.checked ? 'true' : 'false'); rebuild(); };
    box.querySelector('#avkLm').onclick = () => { closeSheet('av3dSheet'); avkLmEditor(AVK.figId); };
    box.querySelector('#avkReset').onclick = () => { const S = avkStore(); delete S[AVK.figId]; safeSet('companion_body3d', JSON.stringify(S)); avSheet(); avkShow(AVK.figId); };
    const pen = (k, id, lab) => { const i = box.querySelector(id); i.oninput = () => { const o = (() => { try { return JSON.parse(localStorage.getItem('companion_pen3d') || '{}'); } catch (e) { return {}; } })(); o[k] = +i.value; safeSet('companion_pen3d', JSON.stringify(o)); box.querySelector(lab).textContent = Math.round(+i.value * 100); clearTimeout(tmr); tmr = setTimeout(() => { if (!AVK.B) return; AV.scene.remove(AVK.pen); AVK.pen = MH.mhPenis(AV.T, avkPenisSpec()); avkSimplify(AVK.pen); avkShadows(AVK.pen); AV.scene.add(AVK.pen); avkSetPose(AVK.pose); }, 300); }; };
    pen('length', '#avkPLen', '#avkPL'); pen('girth', '#avkPGir', '#avkPG');
    box.querySelector('#avkMeOn').onchange = e => { safeSet('companion_av3dMe', e.target.checked ? 'true' : 'false'); rebuild(); };
    box.querySelectorAll('input[data-m]').forEach(i => i.oninput = () => { avkSetOverride('__me', 'params', i.dataset.m, +i.value); rebuild(); });
  };
}

{
  // Was gesprochen wird, steuert Stellung und zweite Hand (gesprochene Zeilen: in prepareSpeech)
  if (typeof addMsg === 'function') { const oa = addMsg; addMsg = function (role, text) { try { if (role !== 'system') avkFromText(text, role === 'user'); } catch (e) { quietErr(e); } return oa.apply(this, arguments); }; }
  // Knopf: Stellung (Auto / Hand / Mund / Reiten)
  const v = avView();
  const b = document.createElement('button'); b.type = 'button'; b.id = 'av3dPose'; b.className = 'btn-secondary';
  b.style.cssText = 'width:44px; height:44px; padding:0; flex:0 0 44px; background:rgba(20,14,17,0.6); font-size:12px;';
  const LBL = { auto: 'Auto', hand: '✋', blow: '👄', ride: '🐎', tits: '🍈', doggy: '🐕', blowLie: '💋', titsLie: '🍒', mission: '🛏️', carry: '🫂' };
  const paint = () => { if (!LBL[AVK.poseMode]) AVK.poseMode = 'auto'; b.textContent = LBL[AVK.poseMode]; b.title = { auto: 'Stellung folgt der Handlung', hand: 'Mit der Hand', blow: 'Mit dem Mund', ride: 'Sie reitet dich', tits: 'Zwischen ihren Brüsten', doggy: 'Von hinten', blowLie: 'Du liegst - sie bläst und schaut dich an', titsLie: 'Du liegst - zwischen ihren Brüsten', mission: 'Sie liegt - du kniest zwischen ihren Beinen', carry: 'Du trägst sie im Stehen' }[AVK.poseMode]; b.setAttribute('aria-label', b.title); };
  b.onclick = (ev) => {
    ev.stopPropagation();
    let m = document.getElementById('av3dPoseMenu'); if (m) { m.remove(); return; }
    const order = AVK.vrmMode ? ['auto', 'hand', 'blow', 'ride', 'tits', 'doggy', 'blowLie', 'titsLie', 'mission', 'carry'] : ['auto', 'hand', 'blow', 'ride'];
    const TT = { auto: 'Automatisch (folgt der Handlung)', hand: 'Mit der Hand', blow: 'Mit dem Mund', ride: 'Sie reitet dich', tits: 'Zwischen ihren Brüsten', doggy: 'Von hinten', blowLie: 'Du liegst - sie bläst', titsLie: 'Du liegst - zwischen ihren Brüsten', mission: 'Sie liegt - du kniest', carry: 'Du trägst sie im Stehen' };
    m = document.createElement('div'); m.id = 'av3dPoseMenu';
    m.style.cssText = 'position:absolute; z-index:30; top:64px; left:50%; transform:translateX(-50%); width:min(320px,calc(100% - 32px)); max-height:70%; overflow:auto; background:rgba(20,14,17,0.94); border:1px solid rgba(255,255,255,0.12); border-radius:14px; padding:6px; box-shadow:0 8px 30px rgba(0,0,0,0.5);';
    order.forEach(k => { const it = document.createElement('button'); it.type = 'button'; it.style.cssText = 'display:flex; align-items:center; gap:12px; width:100%; padding:10px 12px; border:0; border-radius:10px; background:' + (AVK.poseMode === k ? 'rgba(201,162,39,0.25)' : 'transparent') + '; color:inherit; font-size:15px; text-align:left; cursor:pointer;'; it.innerHTML = '<span style="width:30px; text-align:center; font-size:20px">' + (k === 'auto' ? '🔄' : LBL[k]) + '</span><span>' + TT[k] + '</span>'; it.onclick = e2 => { e2.stopPropagation(); m.remove(); AVK.poseMode = k; safeSet('companion_av3dPose', k); paint(); avHint(TT[k]); if (AVK.on && k !== 'auto' && k !== AVK.pose) avkSwitch(k); }; m.appendChild(it); });
    v.appendChild(m);
    setTimeout(() => document.addEventListener('pointerdown', function off(e3) { if (!m.contains(e3.target) && e3.target !== b) { m.remove(); document.removeEventListener('pointerdown', off, true); } }, true), 0);
  };
  AVK.poseMode = localStorage.getItem('companion_av3dPose') || 'auto'; paint();
  const cam = v.querySelector('#av3dCam'); cam.parentNode.insertBefore(b, cam);
}

{ const st = document.createElement('style'); st.textContent = '#av3dSheet, #avkLmSheet { z-index: 2500 !important; }'; document.head.appendChild(st); }

function avkHardReset() {
  try { AV.renderer && AV.renderer.dispose(); } catch (e) { quietErr(e); }
  const old = document.getElementById('av3dCanvas');
  if (old) { const c = old.cloneNode(false); c.__avkOwnDrag = true; old.parentNode.replaceChild(c, old); avkWatchCanvas(c); }
  cancelAnimationFrame(AV.raf); AV.raf = 0;
  AV.renderer = null; AV.scene = null; AV.camera = null; AV.vrm = null; AV.key = null;
  AVK.room = null; AVK.env = null; AVK.envReq = false; AVK.B = null; AVK.me = null; AVK.camFill = null; AVK.on = false; AVK.hair = null; AVK.pen = null; AVK.pen3 = null; AVK.rig = null;
}
function avkWatchCanvas(c) {
  if (!c || c.__avkWatch) return; c.__avkWatch = true;
  // Antippen: Brüste wippen. Ziehen dreht weiter die Ansicht.
  let down = null;
  c.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now(), yaw: AV.yaw }; });
  c.addEventListener('pointerdown', e => { down && (down.ly = AVK.lookYaw || 0, down.lp = AVK.lookPitch || 0); });
  c.addEventListener('pointermove', e => {
    if (!down) return;
    if (AVK.on && AV.camMode === 0 && AVK.me) { AVK.lookYaw = down.ly + (e.clientX - down.x) / 240; AVK.lookPitch = Math.max(-1.2, Math.min(1.2, down.lp + (e.clientY - down.y) / 240)); AV.yaw = 0; return; }
    if (c.__avkOwnDrag) AV.yaw = Math.max(-0.9, Math.min(0.9, down.yaw - (e.clientX - down.x) / 260));
  });
  c.addEventListener('pointerup', e => {
    if (!down) return; const d = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t; down = null;
    if (d < 12 && dt < 450 && AVK.on && AVK.jig && AVK.jig.poke) { const r = c.getBoundingClientRect(); const side = (e.clientX - r.left) / r.width < 0.5 ? -1 : 1; AVK.jig.poke(1.1, side); }
  });
  ['pointercancel', 'pointerleave'].forEach(n => c.addEventListener(n, () => { down = null; }));
  c.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    const q = avkQ(), nq = q === 'hoch' ? 'mittel' : 'einfach';
    avkLog(`Grafik-Kontext verloren (Stufe ${q}) - starte mit Stufe ${nq} neu`);
    safeSet('companion_av3dQ', nq);
    const fig = AV.figId;
    setTimeout(() => { avkHardReset(); if (AV.open) { avMsg(`<span style="color:rgba(255,255,255,0.8);">Die Grafik war zu viel für das Handy - ich starte mit einfacherer Stufe (${nq}) neu …</span>`); avOpen(fig); } }, 400);
  });
}
{
  const oInit = avInit;
  avInit = async function () {
    const first = !AV.renderer;
    const r = await oInit.apply(this, arguments);
    avkWatchCanvas(document.getElementById('av3dCanvas'));
    if (first && AV.renderer) {
      try { const gl = AV.renderer.getContext(); const ext = gl.getExtension('WEBGL_debug_renderer_info'); const gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); avkLog(`gestartet - GPU ${gpu}, Stufe ${avkQ()}, Pixel ${window.devicePixelRatio}`); } catch (e) { quietErr(e); }
      AV.renderer.debug.onShaderError = (gl, prog, vs, fs) => { avkLog('Shader-Fehler: ' + String(gl.getProgramInfoLog(prog) || gl.getShaderInfoLog(fs) || '').slice(0, 200)); };
    }
    return r;
  };
}

function avkSideCol() {
  let c = document.getElementById('av3dSideCol');
  if (!c) { c = document.createElement('div'); c.id = 'av3dSideCol'; c.style.cssText = 'position:absolute; right:14px; top:calc(env(safe-area-inset-top, 0px) + 74px); display:flex; flex-direction:column; gap:8px; z-index:3;'; avView().appendChild(c); }
  return c;
}
// ---------- Rundumblick: KI-Umgebung aus der Geschichte + Umschauen mit dem Handy ----------
// Die KI beschreibt den Ort der aktuellen Geschichte, Venice malt daraus ein
// 360°-Panorama (2:1). Das liegt als Kugel um deinen Kopf; Bett, du und sie
// bleiben echte 3D-Körper davor. Umschauen: Handy drehen oder ziehen.
AVK.gyro = { on: false, yaw: 0, pitch: 0, base: null };
function avkGyroHandler(e) {
  const G = AVK.gyro; if (e.alpha == null || e.beta == null) return;
  if (!G.base) G.base = [e.alpha, e.beta];
  let da = e.alpha - G.base[0]; if (da > 180) da -= 360; if (da < -180) da += 360;
  const tY = da * Math.PI / 180, tP = -(e.beta - G.base[1]) * Math.PI / 180;
  G.yaw += (tY - G.yaw) * 0.35; G.pitch += (tP - G.pitch) * 0.35;
}
async function avkGyro(on) {
  const G = AVK.gyro;
  if (on) {
    try { if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) { const r = await DeviceOrientationEvent.requestPermission(); if (r !== 'granted') return false; } } catch (e) { quietErr(e); }
    G.base = null; G.yaw = G.pitch = 0; G.on = true; window.addEventListener('deviceorientation', avkGyroHandler); return true;
  }
  G.on = false; G.yaw = G.pitch = 0; window.removeEventListener('deviceorientation', avkGyroHandler); return false;
}
async function avkPanoLocation() {
  const scene = (localStorage.getItem('companion_sceneDesc') || '').trim().slice(0, 600);
  const recent = (typeof history !== 'undefined' ? history.slice(-8) : []).map(m => String(m.content || '').replace(/<<[^>]*>>/g, '').trim()).filter(Boolean).join('\n').slice(-2000);
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  const sys = 'Du beschreibst Orte für ein 360-Grad-Panoramabild. Antworte NUR mit einem englischen Satz (max. 40 Wörter): wo die Szene gerade spielt, Raum oder Landschaft, Tageszeit, Licht, Stimmung, auffällige Einrichtung. KEINE Personen, keine Körper, nichts Sexuelles. Wenn unklar: ein gemütliches, warm beleuchtetes Schlafzimmer am Abend.';
  try { const out = await callProvider(provider, sys, [{ role: 'user', content: `Szene: ${scene || '-'}\nVerlauf:\n${recent || '-'}` }], 0.5, 200, { task: 'draft' }); const t = cleanModelText(out || '').replace(/["„“”]/g, '').trim(); if (t && !looksLikeRefusal(t)) return t.slice(0, 300); } catch (e) { quietErr(e); }
  return 'a cozy bedroom in the evening, warm candle light, soft fabrics, wooden furniture, large window with city lights';
}
// Naht schließen: linker und rechter Rand laufen auf denselben Mittelwert zu
function avkPanoSeam(img) {
  const W = img.width, H = img.height, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const id = g.getImageData(0, 0, W, H), d = id.data, n = Math.max(8, Math.round(W * 0.03));
  for (let y = 0; y < H; y++) {
    const L = (y * W) * 4, R = (y * W + W - 1) * 4, avg = [0, 1, 2].map(k => (d[L + k] + d[R + k]) / 2);
    for (let i = 0; i < n; i++) { const t = i / n, a = (y * W + i) * 4, b = (y * W + W - 1 - i) * 4; for (let k = 0; k < 3; k++) { d[a + k] = avg[k] * (1 - t) + d[a + k] * t; d[b + k] = avg[k] * (1 - t) + d[b + k] * t; } }
  }
  // Pole etwas glätten (oben/unten verzerren sonst stark)
  g.putImageData(id, 0, 0);
  const top = Math.round(H * 0.06);
  [[0, top], [H - top, top]].forEach(([y0, h]) => { const sl = document.createElement('canvas'); sl.width = W; sl.height = h; const sg = sl.getContext('2d'); sg.filter = 'blur(6px)'; sg.drawImage(c, 0, y0, W, h, 0, 0, W, h); g.drawImage(sl, 0, y0); });
  return c;
}
async function avkPanoMake(onMsg) {
  const key = apiKeyFor('companion_apiKey_venice'); if (!key) throw new Error('Für das Rundumbild brauchst du den Venice-Schlüssel.');
  onMsg && onMsg('Ich schaue, wo ihr gerade seid …');
  const loc = await avkPanoLocation();
  const model = modelFor('companion_imageModel') || 'venice-sd35';
  const prompt = `360 degree equirectangular panorama photo, seamless wraparound, full spherical view from eye level, ${loc}. Photorealistic, natural perspective, soft cinematic lighting, high detail, empty scene without people.`;
  onMsg && onMsg('Das Rundumbild wird gemalt …');
  const gen = async (w, h) => fetchWithRetry('https://api.venice.ai/api/v1/image/generate', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ model, prompt, negative_prompt: 'people, person, man, woman, body, nude, text, watermark, frame, border, split screen, collage, fisheye circle, vignette', width: w, height: h, format: 'webp', safe_mode: false, hide_watermark: true }) });
  let res = await gen(1280, 640);
  if (!res.ok) res = await gen(1024, 512);
  if (!res.ok) { let d = ''; try { d = JSON.stringify(await res.json()).slice(0, 160); } catch (e) { quietErr(e); } throw new Error('Bildfehler ' + res.status + (d ? ': ' + d : '')); }
  const body = await res.json();
  let b64 = (Array.isArray(body.images) && body.images[0]) || (body.data && body.data[0] && body.data[0].b64_json) || '';
  if (!b64) throw new Error('Die Antwort enthielt kein Bild.');
  let blob = await (await fetch('data:image/webp;base64,' + b64)).blob();
  // schärfer machen (falls der Anbieter das kann)
  try {
    onMsg && onMsg('Rundumbild wird geschärft …');
    const up = await fetch('https://api.venice.ai/api/v1/image/upscale', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ image: b64, scale: 2 }) });
    if (up.ok) { const ct = up.headers.get('content-type') || ''; if (/image/.test(ct)) blob = await up.blob(); else { const j = await up.json().catch(() => null); const u = j && ((j.images && j.images[0]) || j.image); if (u) blob = await (await fetch('data:image/png;base64,' + u)).blob(); } }
  } catch (e) { quietErr(e); }
  const bmp = await createImageBitmap(blob);
  const seam = avkPanoSeam(bmp);
  const out = await new Promise(r => seam.toBlob(r, 'image/jpeg', 0.9));
  await avPut('__pano', { blob: out, name: 'Rundumbild', meta: { loc, t: Date.now() }, added: Date.now() });
  avkLog('Rundumbild: ' + loc);
  return out;
}
function avkPanoApply(blob) {
  const T = AV.T; if (!AV.scene) return;
  avkPanoRemove();
  const url = URL.createObjectURL(blob);
  new T.TextureLoader().load(url, tex => {
    URL.revokeObjectURL(url);
    tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
    const sph = new T.Mesh(new T.SphereGeometry(12, 64, 32), new T.MeshBasicMaterial({ map: tex, side: T.BackSide, fog: false, depthWrite: false }));
    sph.scale.x = -1;   // von innen nicht spiegelverkehrt
    sph.renderOrder = -10; sph.name = 'avkPano';
    AV.scene.add(sph); AVK.pano = sph;
    avkPanoRoom(true);
  });
}
function avkPanoRemove() { if (AVK.pano) { AV.scene.remove(AVK.pano); AVK.pano.geometry.dispose(); if (AVK.pano.material.map) AVK.pano.material.map.dispose(); AVK.pano.material.dispose(); AVK.pano = null; } avkPanoRoom(false); }
// Zimmer-Wände/Boden/Möbel ausblenden, Bett (Matratze, Laken, Kissen) bleibt
function avkPanoRoom(on) {
  const r = AVK.room; if (!r) return;
  r.R.children.forEach(o => { if (o === r.bed || o.isLight || o === r.his) return; if (o.isMesh) o.visible = !on; });
  r.bed.children.forEach(o => { if (!o.isMesh) return; const g = o.geometry && o.geometry.type; const keep = g === 'PlaneGeometry' || (g === 'SphereGeometry' && o.scale.y < 0.5) || (g === 'BoxGeometry' && o.geometry.parameters.width > 1.5 && o.position.y > -0.2 && o.position.y < 0); if (!keep && o !== r.bed.userData.headboard) o.visible = !on; });
  if (r.bed.userData.headboard) r.bed.userData.headboard.visible = !on && AVK.pose !== 'ride';
  if (!AV.scene) return;
  AV.scene.fog = on ? null : (AVK.on ? new AV.T.FogExp2(0x120a0b, 0.12) : AV.scene.fog);
  AV.scene.background = on ? new AV.T.Color(0x000000) : (AVK.on ? new AV.T.Color(0x120a0b) : AV.scene.background);
}
// Panorama folgt deinem Kopf (keine Verschiebung beim Umschauen)
{
  const oCam = avkCamera;
  avkCamera = function () { const r = oCam.apply(this, arguments); if (AVK.pano && AV.camera) AVK.pano.position.copy(AV.camera.position); return r; };
}
async function avkPanoAuto() {
  if (localStorage.getItem('companion_av3dEnv') !== 'pano' || !AVK.on) return;
  try { const r = await avGet('__pano'); if (r && r.blob) { avkPanoApply(r.blob); return; } } catch (e) { quietErr(e); }
  try { const b = await avkPanoMake(t => avHint(t)); if (AVK.on) avkPanoApply(b); } catch (e) { avHint('Rundumbild ging nicht: ' + e.message); avkLog('Rundumbild-Fehler: ' + e.message); }
}
{
  // nach dem Aufbau einer Figur: Umgebung anwenden
  const oS = avkShow; avkShow = async function () { const r = await oS.apply(this, arguments); avkPanoAuto(); return r; };
  const oV = avkVrmShow; avkVrmShow = async function () { const r = await oV.apply(this, arguments); avkPanoAuto(); return r; };
  const oU = avkUnload; avkUnload = function () { avkPanoRemove(); return oU.apply(this, arguments); };
  const oR = avkHardReset; avkHardReset = function () { AVK.pano = null; return oR.apply(this, arguments); };
  // Knopf: Umschauen mit dem Handy
  const v = avView();
  const b = document.createElement('button'); b.type = 'button'; b.id = 'av3dGyro'; b.className = 'btn-secondary';
  b.style.cssText = 'width:44px; height:44px; padding:0; flex:0 0 44px; background:rgba(20,14,17,0.6); font-size:18px;';
  b.textContent = '📱'; b.title = 'Umschauen: Handy drehen'; b.setAttribute('aria-label', b.title);
  b.onclick = async () => { const on = await avkGyro(!AVK.gyro.on); b.style.background = on ? 'rgba(160,60,90,0.75)' : 'rgba(20,14,17,0.6)'; if (on) { AV.camMode = 0; AVK.lookYaw = AVK.lookPitch = 0; } avHint(on ? 'Dreh dich mit dem Handy - du schaust dich um' : 'Umschauen aus'); };
  avkSideCol().appendChild(b);
  const oClose = avClose; avClose = function () { avkGyro(false); b.style.background = 'rgba(20,14,17,0.6)'; return oClose.apply(this, arguments); };
  // Einstellungen: Umgebung
  const oSheet = avSheet;
  avSheet = async function () {
    await oSheet.apply(this, arguments);
    const body = document.querySelector('#av3dSheet .sheet-body'); if (!body || !AVK.on) return;
    const env = localStorage.getItem('companion_av3dEnv') || 'room';
    const box = document.createElement('div');
    box.innerHTML = `<h3 style="font-size:15px; margin:0 0 6px;">Umgebung</h3>
      <label style="display:flex; gap:10px; align-items:center; font-size:13px;"><input type="radio" name="avkEnv" value="room" ${env === 'room' ? 'checked' : ''}> Schlafzimmer</label>
      <label style="display:flex; gap:10px; align-items:center; font-size:13px; margin-top:4px;"><input type="radio" name="avkEnv" value="pano" ${env === 'pano' ? 'checked' : ''}> Rundumbild aus der Geschichte (KI)</label>
      <div class="btn-row" style="margin-top:8px;"><button type="button" class="btn-secondary" id="avkPanoNew">🔄 Neues Rundumbild malen</button></div>
      <p class="hint" style="margin-top:4px;">Der Ort wird aus dem Gespräch bestimmt. Umschauen: 📱 oben antippen und das Handy drehen, oder mit dem Finger ziehen.</p>
      <hr style="border:0; border-top:1px solid var(--line); margin:16px 0;">`;
    body.insertBefore(box, body.firstChild);
    box.querySelectorAll('input[name=avkEnv]').forEach(i => i.onchange = () => { safeSet('companion_av3dEnv', i.value); if (i.value === 'pano') avkPanoAuto(); else avkPanoRemove(); });
    box.querySelector('#avkPanoNew').onclick = async () => { const bt = box.querySelector('#avkPanoNew'); bt.disabled = true; safeSet('companion_av3dEnv', 'pano'); box.querySelector('input[value=pano]').checked = true; try { const bl = await avkPanoMake(t => { bt.textContent = t; }); avkPanoApply(bl); bt.textContent = '✓ Fertig'; } catch (e) { bt.textContent = '🔄 Neues Rundumbild malen'; alert('Rundumbild ging nicht: ' + e.message); } bt.disabled = false; };
  };
}

// ---------- „Sie sieht dich": Kopf-Verfolgung über die Frontkamera ----------
// Die Frontkamera erkennt dein Gesicht (MediaPipe, läuft komplett auf dem Handy,
// es verlässt kein Bild das Gerät). Bewegst du den Kopf, verschiebt sich die
// 3D-Ansicht wie ein Fenster - und sie hält Blickkontakt. Schaust du weg, merkt sie es.
const HT = { on: false, ok: false, x: 0, y: 0, z: 1, raw: null, base: null, det: null, stream: null, video: null, timer: 0, lost: 0, n: 0 };
const HT_MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21';
const HT_MODEL = 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';
async function htStart(onMsg) {
  if (HT.on) return true;
  try {
    onMsg && onMsg('Frontkamera wird gestartet …');
    HT.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 24 } }, audio: false });
    const v = HT.video = document.createElement('video'); v.muted = true; v.playsInline = true; v.srcObject = HT.stream; await v.play();
    if (!HT.det) {
      onMsg && onMsg('Gesichtserkennung wird geladen (einmalig, klein) …');
      const mp = await import(HT_MP + '/vision_bundle.mjs');
      const files = await mp.FilesetResolver.forVisionTasks(HT_MP + '/wasm');
      const mk = d => mp.FaceDetector.createFromOptions(files, { baseOptions: { modelAssetPath: HT_MODEL, delegate: d }, runningMode: 'VIDEO', minDetectionConfidence: 0.5 });
      try { HT.det = await mk('GPU'); } catch (e) { HT.det = await mk('CPU'); }
    }
    HT.on = true; HT.base = null; HT.n = 0; HT.lost = 0;
    let last = -1;
    const tick = () => {
      if (!HT.on) return;
      HT.timer = setTimeout(tick, 60);
      const v = HT.video; if (!v || v.readyState < 2 || v.currentTime === last) return; last = v.currentTime;
      let r = null; try { r = HT.det.detectForVideo(v, performance.now()); } catch (e) { return; }
      const d = r && r.detections && r.detections[0];
      if (!d || !d.boundingBox) { HT.lost += 0.06; if (HT.lost > 0.5) HT.ok = false; return; }
      const b = d.boundingBox, vw = v.videoWidth || 320, vh = v.videoHeight || 240;
      const cx = (b.originX + b.width / 2) / vw, cy = (b.originY + b.height / 2) / vh, sz = b.width / vw;
      const raw = [-(cx - 0.5) * 2, (cy - 0.5) * 2, sz];
      // Ausgangslage: die ersten Bilder sind „geradeaus"
      if (!HT.base) { HT.n++; HT.acc = HT.acc && HT.n > 1 ? HT.acc.map((a, i) => a + raw[i]) : raw.slice(); if (HT.n >= 8) { HT.base = HT.acc.map(a => a / HT.n); } return; }
      const tx = Math.max(-1.5, Math.min(1.5, (raw[0] - HT.base[0]) * 1.6)), ty = Math.max(-1.5, Math.min(1.5, (raw[1] - HT.base[1]) * 1.6)), tz = Math.max(0.6, Math.min(1.6, raw[2] / HT.base[2]));
      HT.x += (tx - HT.x) * 0.35; HT.y += (ty - HT.y) * 0.35; HT.z += (tz - HT.z) * 0.25; HT.ok = true; HT.lost = 0;
    };
    tick();
    return true;
  } catch (e) {
    htStop();
    throw new Error(/Permission|NotAllowed/i.test(String(e && e.name || e)) ? 'Kamera nicht erlaubt' : 'Gesichtserkennung ging nicht (' + String(e && e.message || e).slice(0, 80) + ')');
  }
}
function htStop() {
  HT.on = false; HT.ok = false; clearTimeout(HT.timer); HT.x = HT.y = 0; HT.z = 1;
  if (HT.stream) { HT.stream.getTracks().forEach(t => t.stop()); HT.stream = null; }
  if (HT.video) { HT.video.srcObject = null; HT.video = null; }
}
{
  // Kamera der 3D-Ansicht: Kopf-Verschiebung wie bei einem Fenster
  const oCam = avkCamera;
  avkCamera = function () {
    const r = oCam.apply(this, arguments);
    if (HT.on && HT.ok && AV.camera) {
      const cam = AV.camera, T = AV.T;
      const fwd = new T.Vector3(); cam.getWorldDirection(fwd);
      const right = fwd.clone().cross(new T.Vector3(0, 1, 0)).normalize(), up = right.clone().cross(fwd).normalize();
      const at = cam.position.clone().addScaledVector(fwd, 0.6);
      const k = AV.camMode === 0 ? 0.09 : 0.22;
      cam.position.addScaledVector(right, HT.x * k).addScaledVector(up, -HT.y * k * 0.7).addScaledVector(fwd, (HT.z - 1) * k * 0.8);
      cam.lookAt(at);
      if (AVK.pano) AVK.pano.position.copy(cam.position);
    }
    return r;
  };
  // Wegschauen bemerken
  setInterval(() => {
    if (!HT.on || !AV.open || !AVK.on) return;
    if (!HT.ok) { HT.away = (HT.away || 0) + 1; if (HT.away === 5) { const f = getFigure(AVK.figId), v = f && latestVersion(f); avHint(`${v ? v.name.split(' ')[0] : 'Sie'} merkt, dass du wegschaust …`); if (AVK.rig && AVK.jig && AVK.jig.poke) {} } }
    else { if ((HT.away || 0) >= 5) avHint('Da bist du wieder 🙂'); HT.away = 0; }
  }, 1000);
  // Knopf 👁 in der 3D-Ansicht
  const v = avView();
  const b = document.createElement('button'); b.type = 'button'; b.id = 'av3dEye'; b.className = 'btn-secondary';
  b.style.cssText = 'width:44px; height:44px; padding:0; flex:0 0 44px; background:rgba(20,14,17,0.6); font-size:18px;';
  b.textContent = '👁'; b.title = 'Sie sieht dich (Frontkamera, bleibt auf dem Handy)'; b.setAttribute('aria-label', b.title);
  const paint = () => { b.style.background = HT.on ? 'rgba(160,60,90,0.75)' : 'rgba(20,14,17,0.6)'; };
  b.onclick = async () => {
    if (HT.on) { htStop(); paint(); avHint('Kopf-Verfolgung aus'); return; }
    try { await htStart(t => avHint(t)); paint(); avHint('Halt das Handy wie sonst und beweg den Kopf - sie folgt dir mit dem Blick'); }
    catch (e) { paint(); avHint(e.message); avkLog('Kopf-Verfolgung: ' + e.message); }
  };
  avkSideCol().appendChild(b);
  const oClose = avClose; avClose = function () { htStop(); paint(); return oClose.apply(this, arguments); };
}

{
  // 👗 Kleidung an/aus - direkt in der 3D-Ansicht, gilt je Modell
  const b = document.createElement('button'); b.type = 'button'; b.id = 'av3dCloth'; b.className = 'btn-secondary';
  b.style.cssText = 'width:44px; height:44px; padding:0; flex:0 0 44px; background:rgba(20,14,17,0.6); font-size:18px; display:none;';
  const paint = () => {
    const on = !!(AVK.on && AVK.vrmMode && AV.vrm && !AVK.lic);
    b.style.display = on ? '' : 'none'; if (!on) return;
    const nude = avkVrmNude(AV.key, {});
    b.textContent = nude ? '👙' : '👗'; b.title = nude ? 'Ausgezogen - antippen zum Anziehen' : 'Angezogen - antippen zum Ausziehen'; b.setAttribute('aria-label', b.title);
  };
  b.onclick = () => {
    if (!AV.vrm || !AV.key) return;
    const nude = !avkVrmNude(AV.key, {});
    avkSetNude(AV.key, nude);
    const n = avkVrmClothes(AV.vrm, nude); paint();
    avHint(nude ? (AVK.intact === false ? 'Ausgezogen - Achtung: bei diesem Modell fehlen unter der Kleidung Körperteile' : 'Ausgezogen') : (n ? 'Angezogen' : 'Dieses Modell hat keine abnehmbare Kleidung'));
  };
  avkSideCol().appendChild(b);
  setInterval(paint, 700);
}

// ---------- Mund zur Stimme ----------
// ElevenLabs-Stimme: die App hört beim Abspielen mit (Lautstärke und grob die
// Klangfarbe - dunkel = o/u, hell = i/e, dazwischen a). Android-Stimme: der Mund
// folgt den Vokalen im Text, so schnell, wie gesprochen wird.
function avLipAttach(el) {
  try {
    if (!AV.open || !el) return;
    const ctx = typeof ensureAudioCtx === 'function' ? ensureAudioCtx() : null; if (!ctx || ctx.state !== 'running') return;
    let src = el.__avSrc;
    if (!src) { src = ctx.createMediaElementSource(el); src.connect(ctx.destination); el.__avSrc = src; }
    const an = ctx.createAnalyser(); an.fftSize = 1024; an.smoothingTimeConstant = 0.35; src.connect(an);
    AV.lipAn = an; AV.lipBuf = new Float32Array(an.fftSize); AV.lipF = new Uint8Array(an.frequencyBinCount); AV.lipRate = ctx.sampleRate;
    const off = () => { try { src.disconnect(an); } catch (e) { quietErr(e); } if (AV.lipAn === an) AV.lipAn = null; };
    el.addEventListener('ended', off); el.addEventListener('error', off);
  } catch (e) { quietErr(e); }
}
function avLipFrame(dt) {
  const L = AV.lip || (AV.lip = { level: 0, shape: { aa: 0.6, oh: 0.2, ih: 0.1, ee: 0.1, ou: 0.1 } });
  let level = 0, shape = null;
  if (AV.lipAn && AV.speaker) {
    const an = AV.lipAn; an.getFloatTimeDomainData(AV.lipBuf); let sum = 0; for (let i = 0; i < AV.lipBuf.length; i++) sum += AV.lipBuf[i] * AV.lipBuf[i];
    level = Math.min(1, Math.sqrt(sum / AV.lipBuf.length) * 6);
    an.getByteFrequencyData(AV.lipF); const hz = AV.lipRate / an.fftSize, band = (a, b) => { let s = 0, n = 0; for (let i = Math.floor(a / hz); i < Math.min(AV.lipF.length, b / hz); i++) { s += AV.lipF[i]; n++; } return n ? s / n : 0; };
    const lo = band(250, 900), mid = band(900, 1800), hi = band(1800, 3500), tot = lo + mid + hi + 1;
    const l = lo / tot, h = hi / tot;
    shape = { aa: Math.max(0.15, 1 - Math.abs(l - 0.45) * 2.5 - h), oh: Math.max(0, (l - 0.5) * 2), ou: Math.max(0, (l - 0.6) * 2.2), ih: Math.max(0, (h - 0.28) * 2.5), ee: Math.max(0, (h - 0.22) * 2) };
  } else if (AV.speaker && AV.caption && someoneSpeaking()) {
    const txt = String(AV.caption).toLowerCase(), i = Math.floor((performance.now() - (AV.speakT0 || performance.now())) / 1000 * 14);
    const ch = txt[Math.min(txt.length - 1, Math.max(0, i))] || ' ';
    const V = { a: 'aa', ä: 'ee', e: 'ee', i: 'ih', o: 'oh', ö: 'oh', u: 'ou', ü: 'ou', y: 'ih' };
    if (V[ch]) { shape = { aa: 0, oh: 0, ou: 0, ih: 0, ee: 0 }; shape[V[ch]] = 1; level = 0.75; }
    else if (/[a-zß]/.test(ch)) { shape = L.shape; level = /[mbp]/.test(ch) ? 0.02 : 0.3; }
    else { shape = L.shape; level = 0.05; }
  }
  const k = Math.min(1, dt * 18);
  L.level += (level - L.level) * k;
  if (shape) Object.keys(L.shape).forEach(n => { L.shape[n] += ((shape[n] || 0) - L.shape[n]) * k; });
}
{
  if (typeof routeAudio === 'function') {
    const oR = routeAudio;
    routeAudio = function (el, kind) { const r = oR.apply(this, arguments); if (kind === 'voice') avLipAttach(el); return r; };
  }
}

// ---------- Klaps & Peitsche: Ton, Erschütterung, Peitsche in ihrer Hand ----------
function avHitSound(whip) {
  try {
    const ctx = typeof ensureAudioCtx === 'function' ? ensureAudioCtx() : null; if (!ctx || ctx.state !== 'running') return;
    const dur = whip ? 0.09 : 0.14, n = Math.floor(ctx.sampleRate * dur), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) { const x = i / n; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - x, whip ? 6 : 3.5) * (x < 0.004 ? x / 0.004 : 1); }
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = whip ? 'highpass' : 'bandpass'; f.frequency.value = whip ? 2600 : 1500; f.Q.value = whip ? 0.7 : 0.9;
    const g = ctx.createGain(); g.gain.value = whip ? 0.9 : 0.75;
    src.connect(f); f.connect(g); g.connect(ctx.destination); src.start();
  } catch (e) { quietErr(e); }
}
AVK.onHit = whip => { AVK.shake = whip ? 0.22 : 0.16; avHitSound(whip); if (navigator.vibrate) try { navigator.vibrate(whip ? 40 : 25); } catch (e) { quietErr(e); } };
function avkWhipStep(dt) {
  const T = AV.T, vrm = AV.vrm, sd = AVK.whipSide;
  if (!AVK.whip && sd && vrm) {
    // Peitsche: Griff + 7 Riemen, die der Bewegung frei nachschwingen
    const g = new T.Group(), mat = new T.MeshStandardMaterial({ color: 0x1b1214, roughness: 0.55 });
    const handle = new T.Mesh(new T.CylinderGeometry(0.014, 0.012, 1, 10), mat); g.add(handle);
    const seg = new T.CylinderGeometry(0.0045, 0.0035, 1, 5);
    const tails = []; for (let i = 0; i < 7; i++) { const pts = [], prev = [], ms = []; for (let k = 0; k < 9; k++) { pts.push(new T.Vector3()); prev.push(new T.Vector3()); if (k) { const m = new T.Mesh(seg, mat); g.add(m); ms.push(m); } } tails.push({ pts, prev, ms, init: false }); }
    AV.scene.add(g); AVK.whip = { g, handle, tails };
  }
  const W = AVK.whip; if (!W) return;
  W.g.visible = !!sd; if (!sd || !vrm) { W.tails.forEach(tl => { tl.init = false; }); return; }
  const B = n => vrm.humanoid.getNormalizedBoneNode(n);
  const hand = B(sd + 'Hand').getWorldPosition(new T.Vector3()), elb = B(sd + 'LowerArm').getWorldPosition(new T.Vector3());
  // Griff liegt in der Faust: quer durch die Hand (Kleinfinger -> Zeigefinger), ragt über den Daumen hinaus
  const ip = B(sd + 'IndexProximal'), lp = B(sd + 'LittleProximal'), mp = B(sd + 'MiddleProximal');
  let dir = hand.clone().sub(elb).normalize(), fist = hand.clone().addScaledVector(dir, 0.03);
  if (ip && lp && mp) { const iw = ip.getWorldPosition(new T.Vector3()), lw2 = lp.getWorldPosition(new T.Vector3()); fist = hand.clone().lerp(mp.getWorldPosition(new T.Vector3()), 0.85); const ax = lw2.sub(iw); if (ax.lengthSq() > 1e-8) dir = ax.normalize(); }
  const HL = 0.2;
  const base = fist.clone().addScaledVector(dir, -0.04), tip = base.clone().addScaledVector(dir, HL);
  W.handle.position.copy(base.clone().lerp(tip, 0.5)); W.handle.scale.set(1, HL, 1); W.handle.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir);
  const SL = 0.055, G = new T.Vector3(0, -9.8, 0), h = Math.min(dt, 1 / 30);
  const side = new T.Vector3(0, 1, 0).cross(dir); if (side.lengthSq() < 1e-6) side.set(1, 0, 0); side.normalize(); const side2 = dir.clone().cross(side).normalize();
  W.tails.forEach((tl, i) => {
    const a = i / 7 * Math.PI * 2, off = side.clone().multiplyScalar(Math.cos(a) * 0.008).addScaledVector(side2, Math.sin(a) * 0.008);
    const root = tip.clone().add(off);
    if (!tl.init) { tl.pts.forEach((p, k) => { p.copy(root).addScaledVector(dir, k * SL); tl.prev[k].copy(p); }); tl.init = true; }
    tl.pts[0].copy(root); tl.prev[0].copy(root);
    for (let k = 1; k < tl.pts.length; k++) { const p = tl.pts[k], v = p.clone().sub(tl.prev[k]).multiplyScalar(0.985); tl.prev[k].copy(p); p.add(v).addScaledVector(G, h * h); }
    for (let it = 0; it < 4; it++) for (let k = 1; k < tl.pts.length; k++) { const a0 = tl.pts[k - 1], b0 = tl.pts[k], d = b0.clone().sub(a0), L = d.length() || 1e-6; b0.copy(a0).addScaledVector(d, SL / L); }
    tl.ms.forEach((m, k) => { const a0 = tl.pts[k], b0 = tl.pts[k + 1], d = b0.clone().sub(a0), L = d.length() || 1e-6; m.position.copy(a0).addScaledVector(d, 0.5); m.scale.set(1, L, 1); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.divideScalar(L)); });
  });
}
{
  // nach jedem Bild: Peitsche nachführen, Kamera bei Treffern kurz erschüttern
  const oPlace = avkPlace;
  avkPlace = function (p, dt) {
    const r = oPlace.apply(this, arguments);
    try { if (AVK.B && AVK.B.isVrm) avkWhipStep(dt || 1 / 60); } catch (e) { quietErr(e); }

    return r;
  };
  const oCam = avkCamera;
  avkCamera = function (t) {
    const r = oCam.apply(this, arguments);
    if (AVK.shake > 0 && AV.camera) { const k = AVK.shake * 0.03; AV.camera.position.add(new AV.T.Vector3((Math.random() - 0.5) * k, (Math.random() - 0.5) * k, (Math.random() - 0.5) * k)); AVK.shake = Math.max(0, AVK.shake - 1 / 60); }
    return r;
  };
  const oUn = avkUnload;
  avkUnload = function () { if (AVK.whip) { AV.scene && AV.scene.remove(AVK.whip.g); AVK.whip = null; } return oUn.apply(this, arguments); };
  // Knopf 💥: Klaps → Peitsche → aus (zum Ausprobieren; sonst kommt es aus der Handlung)
  const b = document.createElement('button'); b.type = 'button'; b.id = 'av3dHit'; b.className = 'btn-secondary';
  b.style.cssText = 'width:44px; height:44px; padding:0; flex:0 0 44px; background:rgba(20,14,17,0.6); font-size:18px;';
  b.textContent = '💥'; b.title = 'Klaps / Peitsche'; b.setAttribute('aria-label', b.title);
  // Aktions-Menü: Klaps, Peitsche, Öl, Eier kraulen - jeweils eine Weile, dann wieder frei
  const ACTS = [['slap', '👋', 'Klaps', 16000], ['whip', '🪢', 'Peitsche', 16000], ['oil', '💧', 'Öl', 32000], ['balls', '🥚', 'Eier kraulen', 14000], ['', '✕', 'Aus', 0]];
  let menu = null;
  const closeMenu = () => { if (menu) { menu.remove(); menu = null; } };
  b.onclick = e => {
    e.stopPropagation();
    if (menu) { closeMenu(); return; }
    menu = document.createElement('div');
    menu.style.cssText = 'position:absolute; right:66px; top:0; display:flex; flex-direction:column; gap:6px; z-index:4;';
    const cur = AVK.hand2 && performance.now() < AVK.hand2Until ? AVK.hand2 : '';
    ACTS.forEach(([k, ic, lbl, ms]) => {
      const x = document.createElement('button'); x.type = 'button'; x.className = 'btn-secondary';
      x.style.cssText = `width:auto; height:40px; padding:0 12px; font-size:14px; white-space:nowrap; background:${k && k === cur ? 'rgba(160,60,90,0.85)' : 'rgba(20,14,17,0.82)'};`;
      x.textContent = ic + ' ' + lbl;
      x.onclick = ev => { ev.stopPropagation(); AVK.hand2 = k || null; AVK.hand2Until = k ? performance.now() + ms : 0; closeMenu(); paintB(); avHint(k ? lbl + (k === 'oil' ? ' - sie nimmt die Flasche …' : '') : 'Aus'); };
      menu.appendChild(x);
    });
    b.after(menu); menu.style.top = b.offsetTop + 'px';
  };
  document.addEventListener('pointerdown', ev => { if (menu && !menu.contains(ev.target) && ev.target !== b) closeMenu(); });
  const paintB = () => { const cur = AVK.hand2 && performance.now() < AVK.hand2Until ? AVK.hand2 : ''; const A = ACTS.find(([k]) => k && k === cur); b.textContent = A ? A[1] : '💥'; b.style.background = A ? 'rgba(160,60,90,0.75)' : 'rgba(20,14,17,0.6)'; };
  setInterval(paintB, 800);
  avkSideCol().appendChild(b);
}

// ---------- 🥽 VR: VR-Brille (WebXR) oder Handy in einer Cardboard-Halterung ----------
// VR-Brille (z. B. Quest-Browser): echte VR-Sitzung, du bist in seinem Körper,
// dein Kopf bewegt die Ansicht frei, sie schaut dich an, wo immer du bist.
// Handy: Bild für beide Augen nebeneinander, Umschauen über die Lagesensoren -
// Handy quer in eine Cardboard-/VR-Halterung stecken. Beenden: zweimal tippen.
AVK.vr = { mode: null };
function avRender() {
  const V = AVK.vr;
  if (V.mode === 'cardboard' && V.effect) V.effect.render(AV.scene, AV.camera);
  else if (V.mode === 'xr' && V.cam) AV.renderer.render(AV.scene, V.cam);
  else AV.renderer.render(AV.scene, AV.camera);
}
async function avXrSupported() { try { return !!(navigator.xr && await navigator.xr.isSessionSupported('immersive-vr')); } catch (e) { return false; } }
async function avXrStart() {
  const r = AV.renderer, T = AV.T;
  const sess = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] });
  r.xr.enabled = true; r.xr.setReferenceSpaceType('local');
  const rig = new T.Group(), cam = new T.PerspectiveCamera(70, 1, 0.085, 40); rig.add(cam); AV.scene.add(rig);
  AVK.vr = { mode: 'xr', rig, cam, sess, pose: null };
  AV.camMode = 0; AVK.lookYaw = AVK.lookPitch = 0; try { avkGyro(false); } catch (e) { quietErr(e); } try { htStop(); } catch (e) { quietErr(e); }
  await r.xr.setSession(sess);
  cancelAnimationFrame(AV.raf); AV.raf = 0;
  r.setAnimationLoop(() => { try { avFrame(); } catch (e) { console.warn(e); } });
  sess.addEventListener('end', () => { r.setAnimationLoop(null); r.xr.enabled = false; AV.scene.remove(rig); AVK.vr = { mode: null }; if (AV.open) avLoop(); try { avFitRenderer(); } catch (e) { quietErr(e); } });
  avkLog('VR-Sitzung gestartet');
}
function avCbOri(e) { if (e.alpha == null) return; AVK.vr.ori = [e.alpha, e.beta, e.gamma]; }
async function avCardboardStart() {
  const T = AV.T;
  const { StereoEffect } = await import('three/addons/effects/StereoEffect.js');
  const eff = new StereoEffect(AV.renderer); eff.setEyeSeparation(0.064);
  try { if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) await DeviceOrientationEvent.requestPermission(); } catch (e) { quietErr(e); }
  const v = avView();
  AVK.vr = { mode: 'cardboard', effect: eff, ori: null, align: null };
  AV.camMode = 0; AVK.lookYaw = AVK.lookPitch = 0; try { avkGyro(false); } catch (e) { quietErr(e); }
  v.classList.add('avCb');
  try { await (v.requestFullscreen ? v.requestFullscreen() : v.webkitRequestFullscreen && v.webkitRequestFullscreen()); } catch (e) { quietErr(e); }
  try { await screen.orientation.lock('landscape'); } catch (e) { quietErr(e); }
  window.addEventListener('deviceorientation', avCbOri);
  const fit = () => { const w = window.innerWidth, h = window.innerHeight; eff.setSize(w, h); AV.camera.aspect = w / h; AV.camera.updateProjectionMatrix(); AVK.vr.align = null; };
  AVK.vr.fit = fit; window.addEventListener('resize', fit); setTimeout(fit, 300); fit();
  let last = 0; AVK.vr.tap = e => { const n = performance.now(); if (n - last < 350) avCardboardStop(); last = n; };
  v.addEventListener('pointerdown', AVK.vr.tap);
  AVK.vr.fsx = () => { if (!document.fullscreenElement && AVK.vr.mode === 'cardboard') avCardboardStop(); };
  document.addEventListener('fullscreenchange', AVK.vr.fsx);
  const h = document.createElement('div'); h.id = 'avCbHint'; h.textContent = 'Handy quer in die VR-Halterung stecken · Beenden: zweimal tippen'; v.appendChild(h); setTimeout(() => h.remove(), 5000);
}
function avCardboardStop() {
  const V = AVK.vr; if (V.mode !== 'cardboard') return;
  const v = avView(); v.classList.remove('avCb');
  window.removeEventListener('deviceorientation', avCbOri); window.removeEventListener('resize', V.fit);
  v.removeEventListener('pointerdown', V.tap); document.removeEventListener('fullscreenchange', V.fsx);
  try { screen.orientation.unlock(); } catch (e) { quietErr(e); }
  try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) { quietErr(e); }
  AVK.vr = { mode: null };
  const c = document.getElementById('av3dCanvas'); if (c) { c.style.width = '100%'; c.style.height = '100%'; }
  setTimeout(() => { try { avFitRenderer(); } catch (e) { quietErr(e); } }, 200);
}
{
  const st = document.createElement('style');
  st.textContent = `#av3dView.avCb > *:not(#av3dCanvas):not(#avCbHint) { display: none !important; }
    #av3dView.avCb #av3dCanvas { width: 100% !important; height: 100% !important; }
    #avCbHint { position:absolute; left:0; right:0; top:42%; text-align:center; color:#fff; font-size:15px; text-shadow:0 1px 4px #000; pointer-events:none; }`;
  document.head.appendChild(st);
  // Kamera für VR: aus seinen Augen, Blickrichtung kommt vom Kopf bzw. Handy
  const zee = () => new AV.T.Vector3(0, 0, 1);
  const devQ = (a, b, g, o) => { const T = AV.T, d = Math.PI / 180; const q = new T.Quaternion().setFromEuler(new T.Euler(b * d, a * d, -g * d, 'YXZ')); q.multiply(new T.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5))); q.multiply(new T.Quaternion().setFromAxisAngle(zee(), -o * d)); return q; };
  const oCam = avkCamera;
  avkCamera = function (t) {
    const V = AVK.vr;
    if (V.mode) AV.camMode = 0;
    const r = oCam.apply(this, arguments);
    const T = AV.T, cam = AV.camera;
    if (V.mode === 'cardboard') {
      if (cam.fov !== 80) { cam.fov = 80; cam.updateProjectionMatrix(); }
      if (V.ori) {
        const so = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
        const q = devQ(V.ori[0], V.ori[1], V.ori[2], so);
        if (!V.align) {
          const want = cam.getWorldDirection(new T.Vector3()), have = new T.Vector3(0, 0, -1).applyQuaternion(q);
          V.align = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), Math.atan2(-want.x, -want.z) - Math.atan2(-have.x, -have.z));
        }
        cam.quaternion.copy(V.align).multiply(q);
      }
    } else if (V.mode === 'xr' && V.rig) {
      // Auge des Mannes = Ursprung der VR-Sitzung; Ausrichtung nur beim Stellungswechsel neu
      V.rig.position.copy(cam.position);
      if (V.pose !== AVK.pose) { const d = cam.getWorldDirection(new T.Vector3()); V.rig.rotation.set(0, Math.atan2(-d.x, -d.z), 0); V.pose = AVK.pose; }
      // sie schaut dorthin, wo dein Kopf wirklich ist
      try { const xc = AV.renderer.xr.getCamera(); if (xc) cam.position.copy(xc.getWorldPosition(new T.Vector3())); } catch (e) { quietErr(e); }
    }
    return r;
  };
  // Knopf 🥽
  const b = document.createElement('button'); b.type = 'button'; b.id = 'av3dVr'; b.className = 'btn-secondary';
  b.style.cssText = 'width:44px; height:44px; padding:0; flex:0 0 44px; background:rgba(20,14,17,0.6); font-size:18px;';
  b.textContent = '🥽'; b.title = 'VR: Brille oder Handy-Halterung'; b.setAttribute('aria-label', b.title);
  b.onclick = async () => {
    if (!AVK.on || !AVK.me) { avHint('VR geht im Zimmer mit dir (⚙ → „Mich mit anzeigen")'); return; }
    // Handys melden oft WebXR, zeigen dann aber nichts Brauchbares (Tils Handy: „VR-Sitzung gestartet", aber kein Bild) -
    // auf Handys daher direkt Handy-VR; echte Brillen (Quest, Pico …) nutzen WebXR, ohne Bild nach 3 s geht es auf Handy-VR
    const headset = /OculusBrowser|Quest|Pico|Wolvic|VR\b/i.test(navigator.userAgent || ''), phone = !headset && matchMedia('(pointer: coarse)').matches;
    if (!phone && await avXrSupported()) {
      try { await avXrStart(); let frames = 0; const S = AVK.vr.sess; const cnt = () => { frames++; if (frames < 5 && AVK.vr.sess === S) S.requestAnimationFrame(cnt); }; try { S.requestAnimationFrame(cnt); } catch (e) { quietErr(e); }
        setTimeout(async () => { if (AVK.vr.sess === S && frames < 3) { avkLog('VR: keine Bilder von der Brille - wechsle auf Handy-VR'); try { await S.end(); } catch (e) { quietErr(e); } try { await avCardboardStart(); } catch (e) { quietErr(e); } } }, 3000);
      } catch (e) { avHint('VR-Brille ging nicht - starte Handy-VR'); avkLog('VR-Fehler: ' + e.message); try { await avCardboardStart(); } catch (e2) { avkLog('Cardboard-Fehler: ' + e2.message); } }
      return;
    }
    if (!phone && !confirm('Keine VR-Brille gefunden.\n\nHandy-VR starten? Das Bild wird für beide Augen geteilt - Handy quer in eine Cardboard- oder VR-Halterung stecken und den Kopf drehen. Beenden: zweimal tippen.')) return;
    try { await avCardboardStart(); } catch (e) { avHint('Handy-VR ging nicht: ' + e.message); avkLog('Cardboard-Fehler: ' + e.message); }
  };
  avkSideCol().appendChild(b);
  const oClose = avClose;
  avClose = function () { try { if (AVK.vr.mode === 'cardboard') avCardboardStop(); if (AVK.vr.mode === 'xr' && AVK.vr.sess) AVK.vr.sess.end(); } catch (e) { quietErr(e); } return oClose.apply(this, arguments); };
}


// ---------- Geräte-Position weich filtern (gefedert, kaum Verzögerung) ----------
// Die Befehle ans Gerät kommen in Stücken; jedes Stück beginnt und endet mit
// Tempo 0. Ein kritisch gedämpfter Filter macht daraus eine fließende Bewegung.
function avkPFilter(p, dt) {
  const F = AVK.pf || (AVK.pf = { x: p, v: 0 });
  if (!isFinite(F.x) || Math.abs(p - F.x) > 0.9) { F.x = p; F.v = 0; }
  const w = 26, n = 4, h = Math.min(0.05, dt) / n;
  for (let i = 0; i < n; i++) { const a = w * w * (p - F.x) - 2 * w * F.v; F.v += a * h; F.x += F.v * h; }
  // weicher gefiltert, aber mit Vorhalt: die Verzögerung (2/w) wird über die Geschwindigkeit ausgeglichen
  return Math.max(0, Math.min(1, F.x + F.v * 0.6 * (2 / w)));
}
// ---------- Deine Hände: wandern auch (Hüfte, Oberschenkel, Taille, Brust, Kopf) ----------
function avkHisHands(hk, dt) {
  const T = AV.T, V = (x, y, z) => new T.Vector3(x, y, z), pose = AVK.pose, now = performance.now() / 1000;
  const me = AVK.me, mk = me && me.kp; if (!hk.fwd) return null;
  const fwd = hk.fwd, lw = hk.leftW, s = hk.s || 1;
  // „frei": keine Vorgabe - seine Hand hängt locker (die Bewegung dorthin glättet sein Körper selbst)
  const own = () => null;
  // Kopf: Hand oben auf dem Scheitel bzw. seitlich hinten an den Haaren - nie vorn übers Gesicht
  const headPt = () => hk.head.clone().add(V(0, 0.085 * s, 0)).addScaledVector(fwd, -0.035 * s);
  const shPt = sd => (sd === 'L' ? hk.shL : hk.shR).clone().addScaledVector(lw, (sd === 'L' ? 1 : -1) * 0.04 * s).addScaledVector(fwd, -0.035 * s).add(V(0, 0.045 * s, 0));   // oben auf der Schulter, nicht vorn am Hals
  const hairPt = sd => hk.head.clone().addScaledVector(lw, (sd === 'L' ? 1 : -1) * 0.065 * s).addScaledVector(fwd, -0.085 * s).add(V(0, 0.095 * s, 0));   // hinten-oben am Hinterkopf, Finger im Haar - nicht an Schläfe/Auge
  const opts = {
    ride: { hip: sd => (sd === 'L' ? hk.hipL : hk.hipR).clone().addScaledVector(lw, (sd === 'L' ? 1 : -1) * 0.03 * s), thigh: sd => (sd === 'L' ? hk.thighL : hk.thighR).clone().add(V(0, 0.06 * s, 0)), waist: sd => (sd === 'L' ? hk.waistL : hk.waistR).clone(), breast: sd => (sd === 'L' ? hk.nipL : hk.nipR).clone().addScaledVector(fwd, 0.05 * s).add(V(0, -0.09 * s, 0)) },
    blow: { head: () => headPt(), hair: sd => hairPt(sd), shoulder: sd => shPt(sd), own },
    hand: { own, shoulder: sd => shPt(sd), head: () => headPt() },
    tits: { own, shoulder: sd => shPt(sd), head: () => headPt() },
    blowLie: { head: () => headPt(), hair: sd => hairPt(sd), shoulder: sd => shPt(sd), own },
    titsLie: { shoulder: sd => shPt(sd), head: () => headPt(), hair: sd => hairPt(sd) },
    doggy: { hip: sd => (sd === 'L' ? hk.hipL : hk.hipR).clone().addScaledVector(lw, (sd === 'L' ? 1 : -1) * 0.03 * s).add(V(0, 0.045 * s, 0)), waist: sd => (sd === 'L' ? hk.waistL : hk.waistR).clone().add(V(0, 0.05 * s, 0)), butt: sd => (sd === 'L' ? hk.hipL : hk.hipR).clone().addScaledVector(fwd, -0.07 * s).add(V(0, 0.04 * s, 0)), back: sd => hk.hips.clone().lerp(hk.chestP, 0.62).addScaledVector(lw, (sd === 'L' ? 1 : -1) * 0.075 * s).add(V(0, 0.09 * s, 0)) },
    mission: { thigh: sd => (sd === 'L' ? hk.thighL : hk.thighR).clone().add(V(0, 0.05 * s, 0)), hip: sd => (sd === 'L' ? hk.hipL : hk.hipR).clone().addScaledVector(lw, (sd === 'L' ? 1 : -1) * 0.04 * s).add(V(0, 0.03 * s, 0)), waist: sd => (sd === 'L' ? hk.waistL : hk.waistR).clone().add(V(0, 0.05 * s, 0)), breast: sd => (sd === 'L' ? hk.nipL : hk.nipR).clone().add(V(0, 0.04 * s, 0)) },
    carry: { butt: sd => (sd === 'L' ? hk.hipL : hk.hipR).clone().addScaledVector(fwd, -0.075 * s).add(V(0, -0.06 * s, 0)), thigh: sd => (sd === 'L' ? hk.thighL : hk.thighR).clone().add(V(0, -0.05 * s, 0)) },
  }[pose];
  if (!opts) return null;
  const W = {
    ride: { L: [['hip', 3], ['thigh', 2.2], ['waist', 1.4], ['breast', 0.6]], R: [['hip', 3], ['thigh', 2.2], ['waist', 1.4], ['breast', 0.6]] },
    blow: AV.camMode === 0 ? { L: [['own', 3], ['shoulder', 1.2]], R: [['own', 2.5], ['hair', 1.2], ['shoulder', 1]] } : { L: [['own', 3], ['shoulder', 1], ['hair', 1]], R: [['head', 2], ['hair', 1.5], ['own', 2]] },
    hand: AV.camMode === 0 ? { L: [['own', 1]], R: [['own', 1]] } : { L: [['own', 4], ['shoulder', 0.6]], R: [['own', 3], ['shoulder', 1.2], ['head', 0.7]] },
    tits: AV.camMode === 0 ? { L: [['own', 1]], R: [['own', 1]] } : { L: [['own', 4], ['shoulder', 0.6]], R: [['own', 3], ['shoulder', 1], ['head', 1]] },
    blowLie: AV.camMode === 0 ? { L: [['own', 2], ['shoulder', 1]], R: [['own', 2], ['hair', 1.2], ['shoulder', 1]] } : { L: [['shoulder', 1], ['hair', 1], ['own', 1.5]], R: [['head', 2], ['hair', 1.5], ['own', 2]] },
    titsLie: AV.camMode === 2 ? { L: [['shoulder', 2], ['hair', 0.6]], R: [['shoulder', 2], ['head', 1]] } : { L: [['shoulder', 2]], R: [['shoulder', 2]] },
    doggy: { L: [['hip', 4], ['waist', 1.8], ['butt', 0.5], ['back', 0.4]], R: [['hip', 4], ['waist', 1.8], ['butt', 0.5], ['back', 0.4]] },
    mission: { L: [['thigh', 3], ['hip', 2.5], ['waist', 1.2], ['breast', 0.4]], R: [['thigh', 3], ['hip', 2.5], ['waist', 1.2], ['breast', 0.4]] },
    carry: { L: [['butt', 1]], R: [['butt', 1]] },
  }[pose];   // aus deinen Augen keine Arme quer durchs Bild
  // ruhig (Standard): je Stellung eine natürliche Stelle, die Hand bleibt dort - kein Umherwandern, kaum Streicheln
  const calm = localStorage.getItem('companion_av3dHands') !== 'live';
  if (calm) { const C = { ride: [['hip', 1]], doggy: [['hip', 1]], mission: [['hip', 1]], carry: [['butt', 1]], titsLie: [['shoulder', 1]] }[pose]; Object.assign(W, C ? { L: C, R: C } : { L: [['own', 1]], R: [['own', 1]] }); }
  const S = AVK.hisH && AVK.hisH.pose === pose ? AVK.hisH : (AVK.hisH = { pose });
  const out = {};
  const act = AVK.hand2 && performance.now() < AVK.hand2Until ? AVK.hand2 : null;
  if (pose === 'doggy' && act) {
    const sgn = sd => (sd === 'L' ? 1 : -1);
    if (act === 'slap' || act === 'whip') {
      // du versohlst ihr den Po (rechte Hand), die linke hält die Hüfte
      S.sk = (S.sk || 0) + dt; const per = 1.15, u = (S.sk % per) / per;
      const butt = hk.hipR.clone().addScaledVector(fwd, -0.08 * s).add(V(0, 0.05 * s, 0));
      const wind = butt.clone().add(V(0, 0.32 * s, 0)).addScaledVector(fwd, -0.18 * s).addScaledVector(lw, -0.12 * s);
      const sm = x => x * x * (3 - 2 * x);
      let pt; if (u < 0.55) pt = butt.clone().add(V(0, 0.06, 0)).lerp(wind, sm(u / 0.55)); else if (u < 0.63) { const e = (u - 0.55) / 0.08; pt = wind.clone().lerp(butt, e * e); } else if (u < 0.7) { pt = butt.clone(); if (!S.hitDone) { S.hitDone = true; try { AVK.onHit && AVK.onHit(false); AVK.react && AVK.react('hit'); AVK.jig && AVK.jig.poke && AVK.jig.poke(0.6, 0); } catch (e) { quietErr(e); } } } else pt = butt.clone().lerp(butt.clone().add(V(0, 0.06, 0)), sm((u - 0.7) / 0.3));
      if (u < 0.5) S.hitDone = false;
      out.R = pt; out.L = hk.hipL.clone().add(V(0, 0.06 * s, 0)); S.R = null; S.L = null;
      return out;
    }
    if (act === 'oil') {
      // du reibst ihren Rücken mit Öl ein
      const c = hk.hips.clone().lerp(hk.chestP, 0.5).add(V(0, 0.1 * s, 0)); const ph = now * 2.2;
      ['L', 'R'].forEach((sd, i) => { out[sd] = c.clone().addScaledVector(lw, sgn(sd) * (0.07 + 0.03 * Math.cos(ph + i * 3)) * s).addScaledVector(fwd, 0.05 * Math.sin(ph + i * 3) * s); });
      AVK.oilRub = { her: true, k: 1 }; S.L = null; S.R = null;
      return out;
    }
  }
  const curHand = sd => { try { const B2 = me && me.B && me.B.bones; if (!B2 || !B2['wrist.' + sd]) return null; return B2['wrist.' + sd].getWorldPosition(V()).lerp(B2['finger3-1.' + sd].getWorldPosition(V()), 0.6); } catch (e) { return null; } };
  ['L', 'R'].forEach(sd => {
    let H = S[sd];
    const pick = (avoid) => { const l = W[sd].filter(([k]) => k !== avoid && !(AVK.hisBlock && AVK.hisBlock[sd + k] > now) && opts[k] && (k === 'own' || opts[k](sd))); let r = Math.random() * l.reduce((a, [, w]) => a + w, 0); for (const [k, w] of l) { r -= w; if (r <= 0) return k; } return l[0] ? l[0][0] : null; };
    if (!H) { H = S[sd] = { kind: pick(), k: 1, from: null, until: now + 3 + Math.random() * 5, ph: Math.random() * 6 }; }
    if (calm && W[sd].some(([k]) => k === H.kind)) H.until = Math.max(H.until, now + 5);   // ruhig: an der Stelle bleiben
    if (now > H.until) {
      const other = S[sd === 'L' ? 'R' : 'L'];
      let nk = Math.random() < 0.55 && !(AVK.hisBlock && AVK.hisBlock[sd + H.kind] > now) ? H.kind : pick(H.kind);
      if (other && other.kind === nk && /breast|head|back/.test(nk)) nk = H.kind;
      if (nk !== H.kind) { H.from = H.last ? H.last.clone() : curHand(sd); H.prevKind = H.kind; H.kind = nk; H.k = 0; }
      H.until = now + 3.5 + Math.random() * 6;
    }
    if (!W[sd].some(([k]) => k === H.kind)) { const nk = pick(); if (nk && nk !== H.kind) { H.from = H.last ? H.last.clone() : curHand(sd); H.prevKind = H.kind; H.kind = nk; H.k = 0; } }
    // aus deinen Augen: Hand lieber seitlich an Haaren/Ohr als oben auf dem Kopf (Arm quer durchs Bild)
    if (AV.camMode === 0 && H.kind === 'head' && opts.hair) H.kind = 'hair';
    let f = H.kind && opts[H.kind] ? opts[H.kind](sd) : null;
    // Kopf/Haare: nur eine Weile, dann nimmst du die Hand wieder weg
    if (/head|hair/.test(H.kind) && now > H.until - 0.01 && Math.random() < 0.5) { H.from = H.last ? H.last.clone() : curHand(sd); H.prevKind = H.kind; H.kind = 'own'; H.k = 0; H.until = now + 2.5 + Math.random() * 4; f = null; }
    // aus deinen Augen: nie die Sicht auf ihr Gesicht verdecken
    if (f && (AV.camMode === 0 || AV.camMode === 1) && hk.head) {
      const c = AV.camera.position, fc = (hk.mouth || hk.head).clone(), ab = fc.clone().sub(c), L2 = ab.lengthSq();
      const chk = pt => { const k = Math.max(0, Math.min(1, pt.clone().sub(c).dot(ab) / L2)); return k > 0.15 && k < 0.92 && pt.distanceTo(c.clone().addScaledVector(ab, k)) < 0.11 * s; };
      const shW = me && me.B && me.B.bones['upperarm01.' + sd] ? me.B.bones['upperarm01.' + sd].getWorldPosition(V()) : c;
      const arm = f.clone().lerp(shW, 0.3), arm2 = f.clone().lerp(shW, 0.6);
      if (chk(f) || chk(arm) || chk(arm2) || (H.last && chk(H.last))) { H.from = H.last ? H.last.clone() : curHand(sd); H.kind = 'own'; H.k = 0; H.until = now + 3 + Math.random() * 4; f = null; }
    }
    if (!f) { H.last = null; H.k = 1; return; }   // eigene Ablage: nichts zu überblenden
    const ph = now * 0.9 + H.ph;
    { const am = calm ? 0.25 : 1; f.addScaledVector(lw, Math.sin(ph) * 0.02 * s * am).add(V(0, Math.sin(ph * 0.7) * 0.01 * s * am, 0)); }   // leicht streicheln (ruhig: kaum)
    if (H.k < 1 && H.from) { H.k = Math.min(1, H.k + dt / 0.9); const e = H.k * H.k * H.k * (H.k * (H.k * 6 - 15) + 10); const a = Math.sin(Math.PI * e); f.copy(H.from.clone().lerp(f, e).add(V(0, a * 0.06, 0)));
      // unterwegs nicht durch sie hindurch: Weg aus ihrem Körper herausdrücken (Abstand wächst zur Mitte des Wegs)
      try { const q = avkSurfQuery(f); if (q && q.p.distanceTo(f) < 0.25) { const d = f.clone().sub(q.p).dot(q.n), want = 0.012 + 0.05 * a; if (d < want) f.addScaledVector(q.n, want - d); } } catch (e) { quietErr(e); }
      // Kopf: unter den Haaren fehlt oft die Kopfhaut - Weg auch aus der Kugel um Kopf und Haare heraushalten
      if (hk.head) { const c = hk.head.clone().add(V(0, 0.07 * s, 0)).addScaledVector(fwd, -0.015 * s), rr = (0.112 + 0.03 + 0.04 * a) * s, dv = f.clone().sub(c), dl = dv.length(); if (dl < rr) { if (dl < 1e-4) dv.set(0, 1, 0); f.copy(c).addScaledVector(dv.normalize(), rr); } } }
    H.last = f.clone(); out[sd] = f;
    // beim Umsetzen hebt sich die Hand etwas von der Haut (sonst streifen die Finger durch sie hindurch)
    if (H.k < 1 && H.from) { out.lift = out.lift || {}; out.lift[sd] = 0.03 * s * Math.sin(Math.PI * Math.min(1, H.k)); }
    // unterwegs zur neuen Stelle frei bewegen (Weg liegt außerhalb von ihr), erst kurz vor dem Ziel wieder an die Haut legen
    if (H.k < 0.72 && H.from && (/head|hair/.test(H.kind) || /head|hair/.test(H.prevKind || ''))) { out.noContact = out.noContact || {}; out.noContact[sd] = true; }
    // Kopf: unter den Haaren fehlt bei vielen Modellen die Kopfhaut - die Hand legt sich daher auf eine Kugel um Kopf und Haare (nie aufs Gesicht)
    if (/head|hair/.test(H.kind)) { out.sphere = out.sphere || {}; out.sphere[sd] = { c: hk.head.clone().add(V(0, 0.07 * s, 0)).addScaledVector(fwd, -0.015 * s), r: 0.112 * s }; }
  });
  return out;
}
// ---------- Öl: Flasche, Tropfen, Glanz auf der Haut ----------
AVK.oilG = { her: 0, him: 0 };
function avkOilMatcap() {
  if (AVK.oilCap) return AVK.oilCap;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
  const spot = (x, y, r, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(255,250,240,${a})`); gr.addColorStop(0.35, `rgba(255,240,225,${a * 0.45})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); };
  spot(88, 76, 70, 1); spot(170, 60, 40, 0.55); spot(128, 30, 90, 0.35); spot(70, 190, 50, 0.25); spot(92, 80, 14, 1);
  const t = new AV.T.CanvasTexture(c); t.colorSpace = AV.T.SRGBColorSpace; AVK.oilCap = t; return t;
}
function avkGlossApply(root, g, isHer) {
  if (!root) return;
  const key = isHer ? '_oilHer' : '_oilHim';
  if (AVK[key + 'V'] !== undefined && Math.abs(AVK[key + 'V'] - g) < 0.008) return;
  AVK[key + 'V'] = g;
  root.traverse(o => {
    if (!o.isMesh) return;
    [].concat(o.material).forEach(m => {
      if (!m) return; const nm = m.name || '';
      if (/HAIR|EYE|Iris|Brow|Lash|Mouth|Teeth|Tongue|Highlight|FACE|Outline/i.test(nm)) return;
      if (typeof AVK_CLOTH_RX !== 'undefined' && AVK_CLOTH_RX.test(nm) && !/SKIN|BODY/i.test(nm)) return;
      if (!m.userData.oil) m.userData.oil = {
        cap: m.isMToonMaterial ? m.matcapTexture : null, capF: m.isMToonMaterial && m.matcapFactor ? m.matcapFactor.clone() : null,
        rim: m.isMToonMaterial && m.parametricRimColorFactor ? m.parametricRimColorFactor.clone() : null, rimP: m.isMToonMaterial ? m.parametricRimFresnelPowerFactor : 0,
        rough: m.roughness, cc: m.clearcoat, ccr: m.clearcoatRoughness,
      };
      const O = m.userData.oil;
      if (m.isMToonMaterial) {
        // Glanz-Matcap (viele Modelle haben schon eins - meist schwarz/neutral): ab etwas Öl ersetzen, bei 0 zurück
        const cap = avkOilMatcap(), want = g > 0.02 ? cap : O.cap;
        if (m.matcapTexture !== want) { m.matcapTexture = want; m.needsUpdate = true; }
        if (m.matcapFactor) { if (want === cap) m.matcapFactor.setRGB(0.85 * g, 0.8 * g, 0.74 * g); else if (O.capF) m.matcapFactor.copy(O.capF); }
        if (O.rim && m.parametricRimColorFactor) { m.parametricRimColorFactor.copy(O.rim).add(new AV.T.Color(0.3 * g, 0.28 * g, 0.25 * g)); m.parametricRimFresnelPowerFactor = O.rimP + (3.2 - O.rimP) * Math.min(1, g * 1.5); }
      } else if (m.roughness !== undefined && O.rough !== undefined) {
        m.roughness = O.rough * (1 - 0.72 * g);
        if (m.clearcoat !== undefined && O.cc !== undefined) { m.clearcoat = O.cc + (0.9 - O.cc) * g; m.clearcoatRoughness = O.ccr + (0.12 - O.ccr) * g; }
      }
    });
  });
}
function avkOilStep(dt) {
  const T = AV.T, V = (x, y, z) => new T.Vector3(x, y, z);
  const G = AVK.oilG;
  if (AVK.oilRub) { if (AVK.oilRub.her) G.her = Math.min(1, G.her + dt * 0.07); else G.him = Math.min(1, G.him + dt * 0.07); AVK.oilRub = null; }
  G.her = Math.max(0, G.her - dt * 0.0025); G.him = Math.max(0, G.him - dt * 0.0025);
  const aro = Math.max(0, Math.min(1, (typeof arousal === 'number' ? arousal : 0) / 100));
  if (AV.vrm) avkGlossApply(AV.vrm.scene, Math.min(1, G.her + 0.18 * aro), true);   // bei Erregung glänzt die Haut etwas (Schweiß)
  if (AVK.me && AVK.me.B) avkGlossApply(AVK.me.B.root, G.him, false);
  // Flasche in ihrer Hand
  const oh = AVK.oilHand;
  if (oh && !AVK.bottle && AV.vrm) {
    const g = new T.Group();
    const glass = new T.MeshPhysicalMaterial({ color: 0xd9a24a, roughness: 0.08, metalness: 0, transmission: 0.0, transparent: true, opacity: 0.78, clearcoat: 1 });
    const body = new T.Mesh(new T.CylinderGeometry(0.024, 0.026, 0.1, 18), glass); body.position.y = 0.05; g.add(body);
    const sh = new T.Mesh(new T.CylinderGeometry(0.009, 0.022, 0.025, 14), glass); sh.position.y = 0.112; g.add(sh);
    const cap = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 0.018, 12), new T.MeshStandardMaterial({ color: 0x1d1d1d, roughness: 0.4 })); cap.position.y = 0.133; g.add(cap);
    const drop = new T.MeshPhysicalMaterial({ color: 0xe0a84e, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.85 });
    const stream = new T.Mesh(new T.CylinderGeometry(0.0038, 0.003, 1, 8), drop); stream.visible = false;
    const drops = []; for (let i = 0; i < 24; i++) { const d = new T.Mesh(new T.SphereGeometry(0.006, 8, 6), drop); d.visible = false; drops.push({ m: d, v: V(0, 0, 0), live: false }); AV.scene.add(d); }
    AV.scene.add(g); AV.scene.add(stream);
    AVK.bottle = { g, stream, drops, spawn: 0, vis: 0 };
  }
  const Bt = AVK.bottle; if (!Bt) return;
  Bt.vis = Math.max(0, Math.min(1, Bt.vis + (oh ? 1 : -1) * dt * 3));
  Bt.g.visible = Bt.vis > 0.02;
  if (oh && AV.vrm) {
    const B = n => AV.vrm.humanoid.getNormalizedBoneNode(n);
    const hand = B(oh.sd + 'Hand').getWorldPosition(V()), mid = B(oh.sd + 'MiddleProximal') ? B(oh.sd + 'MiddleProximal').getWorldPosition(V()) : hand;
    const c = hand.clone().lerp(mid, 0.8);
    const down = oh.target.clone().sub(c).normalize();
    // gehalten: aufrecht; beim Gießen kippt der Hals Richtung Ziel
    Bt.tilt = (Bt.tilt || 0) + ((oh.pour ? 1 : 0) - (Bt.tilt || 0)) * Math.min(1, dt * 3);
    const axis = V(0, 1, 0).lerp(down, 0.85 * Bt.tilt).normalize();
    Bt.g.position.copy(c).addScaledVector(axis, -0.05);
    Bt.g.quaternion.setFromUnitVectors(V(0, 1, 0), axis);
    Bt.g.scale.setScalar(Math.max(0.01, Bt.vis));
    const mouth = Bt.g.position.clone().addScaledVector(axis, 0.135);
    if (oh.pour && Bt.tilt > 0.6) {
      Bt.stream.visible = true;
      const tgt = oh.target.clone().add(V(Math.sin(performance.now() / 180) * 0.004, 0, Math.cos(performance.now() / 230) * 0.004));
      const d = tgt.clone().sub(mouth), L = d.length();
      Bt.stream.position.copy(mouth).addScaledVector(d, 0.5); Bt.stream.scale.set(1, L, 1); Bt.stream.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
      Bt.spawn += dt;
      while (Bt.spawn > 0.07) { Bt.spawn -= 0.07; const f = Bt.drops.find(x => !x.live); if (f) { f.live = true; f.m.visible = true; f.m.position.copy(tgt).add(V((Math.random() - 0.5) * 0.03, 0.005, (Math.random() - 0.5) * 0.03)); f.v.set((Math.random() - 0.5) * 0.12, 0.05, (Math.random() - 0.5) * 0.12); f.life = 0.5 + Math.random() * 0.6; } }
      const who = AVK.rig && AVK.rig.state && AVK.rig.state.oil && AVK.rig.state.oil.onHer ? 'her' : 'him';
      G[who] = Math.min(1, G[who] + dt * 0.04);
    } else Bt.stream.visible = false;
  } else { Bt.stream.visible = false; }
  // Spritzer, die beim Auftreffen über die Haut laufen und verschwinden
  Bt.drops.forEach(d => { if (!d.live) return; d.life -= dt; d.v.y -= 2.5 * dt; d.v.multiplyScalar(0.9); d.m.position.addScaledVector(d.v, dt); d.m.scale.setScalar(Math.max(0.2, d.life * 1.5)); if (d.life <= 0) { d.live = false; d.m.visible = false; } });
}
{
  const oPlace = avkPlace;
  avkPlace = function (p, dt) { const r = oPlace.apply(this, arguments); try { if (AVK.B && AVK.B.isVrm) avkOilStep(dt || 1 / 60); } catch (e) { console.warn(e); } return r; };
  const oUn = avkUnload;
  avkUnload = function () {
    if (AVK.bottle) { [AVK.bottle.g, AVK.bottle.stream].concat(AVK.bottle.drops.map(d => d.m)).forEach(o => AV.scene && AV.scene.remove(o)); AVK.bottle = null; }
    AVK.oilG = { her: 0, him: 0 }; AVK._oilHerV = AVK._oilHimV = undefined; AVK.hisH = null; AVK.pf = null;
    return oUn.apply(this, arguments);
  };
  // Reaktionen: wenn du schreibst/sprichst, wenn du kommst
  AVK.react = k => { try { if (AVK.on && AVK.rig && AVK.rig.react) AVK.rig.react(k); } catch (e) { quietErr(e); } };
  if (typeof addUserMsg === 'function') { const oU = addUserMsg; addUserMsg = function () { AVK.react('user'); return oU.apply(this, arguments); }; }
  try { const cb = document.getElementById('comeBtn'); if (cb) cb.addEventListener('click', () => AVK.react('come')); } catch (e) { quietErr(e); }
  try { ['edgeBtn', 'padEdge', 'arEdge', 'g3Edge'].forEach(id => { const b = document.getElementById(id); if (b) b.addEventListener('click', () => AVK.react('edge')); }); } catch (e) { quietErr(e); }
  // auch per Sprache/Text: „kurz davor", „gleich komm ich" bzw. „ich komme", „gekommen"
  if (typeof addUserMsg === 'function') { const oU2 = addUserMsg; addUserMsg = function (txt) { try { const s = String(txt || '').toLowerCase(); if (/kurz davor|gleich komm/.test(s)) setTimeout(() => AVK.react('edge'), 50); else if (/\b(ich komme|ich komm|gekommen|ich spritz)/.test(s)) setTimeout(() => AVK.react('come'), 50); } catch (e) { quietErr(e); } return oU2.apply(this, arguments); }; }
}

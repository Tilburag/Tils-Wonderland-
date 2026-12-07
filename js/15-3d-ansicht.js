// =====================================================================
// ======================= 🧍 3D-ANSICHT (VRM-AVATAR) =======================
// =====================================================================
// Eine Figur als 3D-Avatar (VRM-Format, z. B. aus VRoid Studio). Ihre Hand
// folgt genau den Positionen, die an Gerät 1 gehen - Bild und Gerät laufen
// aus derselben Quelle. Sie schaut dich an, blinzelt, atmet (mit deinem Puls),
// Haare und Kleidung schwingen (Federknochen), der Mund bewegt sich, wenn sie
// spricht. three.js und three-vrm werden erst beim ersten Öffnen geladen.
const AV = {
  open: false, T: null, V: null, renderer: null, scene: null, camera: null, clock: null,
  vrm: null, key: null, figId: null, raf: 0, segs: [], probe: false, speaker: null, caption: '',
  blinkAt: 0, blinkT: -1, glanceAt: 0, glance: null, yaw: 0, camMode: 0, ground: 0, sleeve: null,
  look: null, loading: false, err: '', dbp: null, lastP: 0.5, vel: 0,
};
const AV_CAMS = ['Blick von oben', 'Nah', 'Von der Seite'];
function avCfg() {
  let c = {}; try { c = JSON.parse(localStorage.getItem('companion_av3d') || '{}'); } catch (e) { quietErr(e); }
  return { delay: c.delay === undefined ? 80 : +c.delay, invert: !!c.invert, sleeve: c.sleeve !== false, cam: +c.cam || 0 };
}
function avSetCfg(k, v) { const c = avCfg(); c[k] = v; safeSet('companion_av3d', JSON.stringify(c)); }
// ---------- Positionen von Gerät 1 mitschreiben ----------
window.motionHook = function (label, pos, ms) {
  if (label !== 'Gerät 1') return;
  const now = performance.now();
  const from = avPosAt(now);
  AV.segs.push({ from, to: Math.max(0, Math.min(1, pos / 999)), at: now, ms: Math.max(16, ms) });
  if (AV.segs.length > 40) AV.segs.splice(0, AV.segs.length - 40);
};
// Probelauf: ruhiges Auf und Ab, Tempo schwankt sanft zwischen ca. 30 und 48 Takten pro Minute.
// (Bis 2.53 wurde die Frequenz mit der Laufzeit multipliziert - nach ein, zwei
// Minuten raste die Figur. Jetzt wird die Phase aufsummiert.)
function avProbeP(t, dt) {
  const f = 0.65 + 0.15 * Math.sin(t * 0.13);
  AV.probePh = ((AV.probePh || 0) + Math.min(0.05, dt || 0) * Math.PI * 2 * f) % (Math.PI * 2);
  return 0.5 + 0.5 * Math.sin(AV.probePh);
}
function avPosAt(t) {
  let s = null;
  for (let i = AV.segs.length - 1; i >= 0; i--) if (AV.segs[i].at <= t) { s = AV.segs[i]; break; }
  if (!s) return AV.segs.length ? AV.segs[0].from : 0.5;
  const k = Math.max(0, Math.min(1, (t - s.at) / s.ms));
  const e = k * k * (3 - 2 * k);
  return s.from + (s.to - s.from) * e;
}
// Wer spricht gerade (für Mund und Untertitel): steht in prepareSpeech
// ---------- Modell-Speicher (eigene Datenbank, nicht in der Sicherung) ----------
function avDb() {
  return AV.dbp || (AV.dbp = new Promise((res, rej) => {
    const r = indexedDB.open('companion_3d', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('models');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
}
async function avTx(mode, fn) {
  const db = await avDb();
  return new Promise((res, rej) => {
    const tx = db.transaction('models', mode); const req = fn(tx.objectStore('models'));
    tx.oncomplete = () => res(req ? req.result : undefined); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error);
  });
}
const avGet = k => avTx('readonly', s => s.get(k));
const avPut = (k, v) => avTx('readwrite', s => s.put(v, k));
const avDel = k => avTx('readwrite', s => s.delete(k));
function avMap() { try { return JSON.parse(localStorage.getItem('companion_av3dMap') || '{}'); } catch (e) { return {}; } }
function avSetMap(figId, key) { const m = avMap(); if (key) m[figId] = key; else delete m[figId]; safeSet('companion_av3dMap', JSON.stringify(m)); }
function avDefault() { return localStorage.getItem('companion_av3dDefault') || ''; }
// Lizenz und Name direkt aus der Datei lesen (GLB-Kopf)
function avReadMeta(buf) {
  try {
    const dv = new DataView(buf);
    if (dv.getUint32(0, true) !== 0x46546C67) return null;
    const len = dv.getUint32(12, true);
    const j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, len)));
    const ext = j.extensions || {};
    if (ext.VRMC_vrm) { const m = ext.VRMC_vrm.meta || {}; return { title: m.name || '', author: (m.authors || []).join(', '), sexual: m.allowExcessivelySexualUsage === true, v: 1 }; }
    if (ext.VRM) { const m = ext.VRM.meta || {}; return { title: m.title || '', author: m.author || '', sexual: m.sexualUssageName === 'Allow', v: 0 }; }
    return { title: '', author: '', sexual: null, v: -1 };
  } catch (e) { return null; }
}
// 4.58: von Claude in Blender gebaute Figuren - liegen im Projekt, bleiben angezogen (Lizenz im Modell)
const CLAUDE_3D = [];   // 4.59: wieder leer - Til konzentriert sich auf den Sprachmodus
// 4.59: ein schon geladenes Claude-Modell wieder entfernen
(async () => { try {
  const m = avMap(); let ch = false; Object.keys(m).forEach(id => { if (/^claude_/.test(m[id])) { delete m[id]; ch = true; } });
  if (ch) safeSet('companion_av3dMap', JSON.stringify(m));
  if (/^claude_/.test(avDefault())) localStorage.removeItem('companion_av3dDefault');
  if (await avGet('claude_sylvara').catch(() => null)) await avDel('claude_sylvara');
} catch (e) { quietErr(e); } })();
async function avLoadClaude3d(it, onProgress) {
  const old = await avGet(it.key).catch(() => null);
  if (!old || !old.blob || (old.claudeVer || 0) < it.ver) {
    const r = await fetch(it.url, { cache: 'no-cache' }); if (!r.ok) throw new Error('Download fehlgeschlagen (' + r.status + ')');
    const buf = await r.arrayBuffer(); const meta = avReadMeta(buf);
    if (!meta || meta.v < 0) throw new Error('Datei beschädigt');
    await avPut(it.key, { name: it.name, blob: new Blob([buf]), meta, added: Date.now(), claudeVer: it.ver, thumb: old && old.thumb });
  }
  // der passenden Figur zuordnen (falls es sie gibt)
  const f = figureArchive.find(x => { const v = latestVersion(x); return v && !v.isUser && it.re.test(v.name || ''); });
  if (f) avSetMap(f.id, it.key);
  return f ? f.id : null;
}
// beim ersten Öffnen einer passenden Figur einmal automatisch laden und zuordnen (danach entscheidet Til selbst)
async function avClaudeAuto(figId) {
  if (avMap()[figId]) return;
  const fv0 = latestVersion(getFigure(figId) || { versions: [] }) || {}, it = CLAUDE_3D.find(x => x.re.test(fv0.name || ''));
  if (!it) return;
  const flag = 'companion_claude3d_' + it.key + '_' + figId; if (localStorage.getItem(flag)) return;
  avMsg(`<span style="color:rgba(255,255,255,0.8);">✨ ${esc(it.name)} wird geladen …</span>`);
  try { await avLoadClaude3d(it); avSetMap(figId, it.key); safeSet(flag, '1'); } catch (e) { console.warn('Claude-Modell', e); }
}
const AV_TEST_URL = 'https://cdn.jsdelivr.net/gh/pixiv/three-vrm@v3.5.5/packages/three-vrm/examples/models/VRM1_Constraint_Twist_Sample.vrm';

async function avImport(file) {
  const buf = await file.arrayBuffer();
  const meta = avReadMeta(buf);
  if (!meta || meta.v < 0) { alert('Das ist keine VRM-Datei. In VRoid Studio: Kamera/Exporter → „VRMエクスポート" bzw. „Als VRM exportieren".'); return null; }
  const key = 'm' + Date.now().toString(36);
  await avPut(key, { name: meta.title || file.name.replace(/\.vrm$/i, ''), blob: new Blob([buf]), meta, added: Date.now() });
  if (!avDefault()) safeSet('companion_av3dDefault', key);
  return key;
}
// ---------- Ansicht ----------
function avView() {
  let v = document.getElementById('av3dView'); if (v) return v;
  v = document.createElement('div'); v.id = 'av3dView';
  v.style.cssText = 'position:fixed; inset:0; z-index:2400; display:none; background:radial-gradient(ellipse at 50% 35%, #3a2230 0%, #170e13 60%, #0b0709 100%); color:#fff; touch-action:none;';
  v.innerHTML = `<canvas id="av3dCanvas" style="position:absolute; inset:0; width:100%; height:100%; display:block;"></canvas>
    <div style="position:absolute; left:0; right:0; top:0; padding:calc(env(safe-area-inset-top, 0px) + 10px) 12px 10px; display:flex; gap:8px; align-items:center; background:linear-gradient(rgba(0,0,0,0.55), transparent);">
      <button type="button" id="av3dBack" class="btn-secondary" aria-label="Zurück" style="width:44px; height:44px; padding:0; flex:0 0 44px; background:rgba(20,14,17,0.6);">‹</button>
      <select id="av3dFig" style="flex:1; min-width:0; height:44px; background:rgba(20,14,17,0.6); color:#fff;"></select>
      <button type="button" id="av3dCam" class="btn-secondary" aria-label="Kamera" style="width:44px; height:44px; padding:0; flex:0 0 44px; background:rgba(20,14,17,0.6);">🎥</button>
      <button type="button" id="av3dProbe" class="btn-secondary" aria-label="Probelauf" style="width:44px; height:44px; padding:0; flex:0 0 44px; background:rgba(20,14,17,0.6);">▶</button>
      <button type="button" id="av3dSet" class="btn-secondary" aria-label="Modelle und Einstellungen" style="width:44px; height:44px; padding:0; flex:0 0 44px; background:rgba(20,14,17,0.6);">⚙</button>
    </div>
    <div id="av3dMsg" style="position:absolute; left:20px; right:20px; top:40%; transform:translateY(-50%); text-align:center; font-size:15px; line-height:1.5; display:none;"></div>
    <div id="av3dCap" style="position:absolute; left:14px; right:14px; bottom:calc(env(safe-area-inset-bottom, 0px) + 18px); padding:10px 14px; border-radius:14px; background:rgba(10,6,9,0.62); backdrop-filter:blur(6px); -webkit-backdrop-filter:blur(6px); font-family:var(--font-display); font-style:italic; font-size:17px; line-height:1.4; opacity:0; transition:opacity .35s; pointer-events:none;"></div>
    <div id="av3dHint" style="position:absolute; left:0; right:0; top:calc(env(safe-area-inset-top, 0px) + 64px); text-align:center; font-size:12px; color:rgba(255,255,255,0.65); transition:opacity .6s;"></div>`;
  document.body.appendChild(v);
  v.querySelector('#av3dBack').onclick = avClose;
  v.querySelector('#av3dSet').onclick = avSheet;
  v.querySelector('#av3dProbe').onclick = e => { AV.probe = !AV.probe; e.currentTarget.textContent = AV.probe ? '⏸' : '▶'; avHint(AV.probe ? 'Probelauf - nur das Bild bewegt sich, nicht das Gerät' : ''); };
  v.querySelector('#av3dCam').onclick = () => { AV.camMode = (AV.camMode + 1) % AV_CAMS.length; AV.yaw = 0; avSetCfg('cam', AV.camMode); avHint('Kamera: ' + AV_CAMS[AV.camMode]); };
  v.querySelector('#av3dFig').onchange = e => avShowFigure(e.target.value);
  // Wischen dreht die Kamera ein Stück um sie herum
  let drag = null;
  const cv = v.querySelector('#av3dCanvas');
  cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, yaw: AV.yaw }; });
  cv.addEventListener('pointermove', e => { if (drag) AV.yaw = Math.max(-0.9, Math.min(0.9, drag.yaw - (e.clientX - drag.x) / 260)); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => cv.addEventListener(n, () => { drag = null; }));
  return v;
}
let avHintT = 0;
function avHint(t) { const h = document.getElementById('av3dHint'); if (!h) return; h.textContent = t || ''; h.style.opacity = t ? '1' : '0'; clearTimeout(avHintT); if (t) avHintT = setTimeout(() => { h.style.opacity = '0'; }, 2600); }
function avMsg(html) { const m = document.getElementById('av3dMsg'); if (!m) return; m.style.display = html ? 'block' : 'none'; m.innerHTML = html || ''; }
function avCaption() {
  const c = document.getElementById('av3dCap'); if (!c) return;
  if (AV.speaker && AV.caption) { c.innerHTML = `<div style="font-family:inherit; font-style:normal; font-size:11px; letter-spacing:0.12em; text-transform:uppercase; color:var(--gold, #d9ad62);">${esc(String(AV.speaker).split(' ')[0])}</div>${esc(AV.caption)}`; c.style.opacity = '1'; }
  else c.style.opacity = '0';
}
function avFigOptions(prefer) {
  const sel = document.getElementById('av3dFig');
  const cast = characters.filter(c => !c.isUser && !c.isNarrator && c.figureId).map(c => c.figureId);
  const ids = [...new Set([prefer, ...cast].filter(Boolean))];
  figureArchive.forEach(f => { const v = latestVersion(f); if (v && !v.isUser && !v.isNarrator && !ids.includes(f.id)) ids.push(f.id); });
  sel.innerHTML = ids.map(id => { const f = getFigure(id); const v = f && latestVersion(f); return v ? `<option value="${esc(id)}">${esc(v.name)}${cast.includes(id) ? ' · in der Szene' : ''}</option>` : ''; }).join('');
  if (prefer) sel.value = prefer;
  return sel.value;
}
async function avOpen(figId) {
  const v = avView();
  v.style.display = 'block'; AV.open = true;
  AV.camMode = avCfg().cam % AV_CAMS.length;
  const id = avFigOptions(figId || (characters.find(c => !c.isUser && !c.isNarrator && c.figureId) || {}).figureId);
  try { await avInit(); } catch (e) { avMsg(`3D konnte nicht starten: ${esc(e.message)}<br><span style="font-size:13px; color:rgba(255,255,255,0.7);">Beim ersten Öffnen wird three.js aus dem Netz geladen - ist Internet da?</span>`); return; }
  await avShowFigure(id);
  avLoop();
}
function avClose() {
  const v = document.getElementById('av3dView'); if (v) v.style.display = 'none';
  AV.open = false; AV.probe = false; cancelAnimationFrame(AV.raf); AV.raf = 0;
  const p = document.getElementById('av3dProbe'); if (p) p.textContent = '▶';
}
OV_DEFS.push(['av3dView', () => AV.open, avClose]);
OV_DEFS.push(['av3dSheet', () => { const v = document.getElementById('av3dSheet'); return !!v && v.style.display !== 'none'; }, () => closeSheet('av3dSheet')]);
async function avInit() {
  if (AV.renderer) return;
  const T = AV.T = await import('three');
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  AV.V = await import('@pixiv/three-vrm');
  AV.GLTFLoader = GLTFLoader;
  const canvas = document.getElementById('av3dCanvas');
  const r = AV.renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  r.outputColorSpace = T.SRGBColorSpace;
  const s = AV.scene = new T.Scene();
  AV.camera = new T.PerspectiveCamera(50, 1, 0.05, 30);
  s.add(new T.HemisphereLight(0xffe6ee, 0x2a1820, 1.6));
  const key = new T.DirectionalLight(0xfff0e8, 1.9); key.position.set(0.8, 2.2, 1.6); s.add(key);
  const rim = new T.DirectionalLight(0xff7aa8, 1.1); rim.position.set(-1.4, 1.6, -1.2); s.add(rim);
  // Weicher Boden-Schimmer
  const g = new T.Mesh(new T.CircleGeometry(1.4, 48), new T.MeshBasicMaterial({ color: 0x5a2c40, transparent: true, opacity: 0.35 }));
  g.rotation.x = -Math.PI / 2; s.add(g);
  AV.look = new T.Object3D(); s.add(AV.look);
  AV.clock = new T.Clock();
  const onResize = () => { const w = window.innerWidth, h = window.innerHeight; r.setSize(w, h, false); AV.camera.aspect = w / h; AV.camera.updateProjectionMatrix(); };
  window.addEventListener('resize', onResize); onResize();
}
function avModelKeyFor(figId) { return avMap()[figId] || avDefault() || ''; }
async function avShowFigure(figId) {
  AV.figId = figId;
  await avClaudeAuto(figId);
  const key = avModelKeyFor(figId);
  if (!key) { avUnload(); avMsg(`Noch kein 3D-Modell für diese Figur.<br><span style="font-size:13px; color:rgba(255,255,255,0.75);">Lade eine VRM-Datei einer erwachsenen Figur.</span><div style="display:flex; flex-direction:column; gap:8px; margin-top:16px;"><button type="button" class="btn-secondary" id="avFileBtn">📂 VRM-Datei laden</button>${(() => { const fv0 = latestVersion(getFigure(figId) || { versions: [] }) || {}; const it = CLAUDE_3D.find(x => x.re.test(fv0.name || '')); return it ? `<button type="button" class="btn-primary" id="avClaudeBtn">✨ ${esc(it.name)} laden</button>` : ''; })()}</div>`);
    document.getElementById('avFileBtn').onclick = () => avPickFile(k => { if (!avMap()[figId]) avSetMap(figId, k); avShowFigure(figId); });
    { const cb = document.getElementById('avClaudeBtn'); if (cb) cb.onclick = async () => { const fv0 = latestVersion(getFigure(figId) || { versions: [] }) || {}; const it = CLAUDE_3D.find(x => x.re.test(fv0.name || '')); cb.disabled = true; cb.textContent = '⏳ lädt …';
      try { await avLoadClaude3d(it); avSetMap(figId, it.key); AV.key = null; await avShowFigure(figId); } catch (e) { cb.disabled = false; cb.textContent = '✨ ' + it.name + ' laden'; alert('Ging nicht: ' + e.message); } }; }
    return;
  }
  if (AV.key === key && AV.vrm) { avMsg(''); return; }
  avMsg('<span style="color:rgba(255,255,255,0.75);">Lädt …</span>');
  try {
    const rec = await avGet(key);
    if (!rec || !rec.blob) { avSetMap(figId, null); if (avDefault() === key) localStorage.removeItem('companion_av3dDefault'); throw new Error('Modell fehlt'); }
    await avLoadVrm(rec.blob);
    AV.key = key; avMsg('');
    const f = getFigure(figId), v = f && latestVersion(f);
    const lic = rec.meta && rec.meta.sexual === false ? ' · Achtung: Lizenz dieses Modells erlaubt keine sexuelle Darstellung' : '';
    avHint((v ? v.name : '') + ' · ' + (rec.name || 'Modell') + lic);
  } catch (e) { avMsg('Modell ließ sich nicht laden: ' + esc(e.message)); }
}
function avUnload() {
  if (!AV.vrm) return;
  AV.scene.remove(AV.vrm.scene);
  try { AV.V.VRMUtils.deepDispose(AV.vrm.scene); } catch (e) { quietErr(e); }
  if (AV.sleeve) { AV.scene.remove(AV.sleeve); AV.sleeve = null; }
  AV.vrm = null; AV.key = null;
}
async function avLoadVrm(blob) {
  const T = AV.T, V = AV.V;
  const loader = new AV.GLTFLoader();
  loader.register(p => new V.VRMLoaderPlugin(p));
  const url = URL.createObjectURL(blob);
  let gltf; try { gltf = await loader.loadAsync(url); } finally { URL.revokeObjectURL(url); }
  const vrm = gltf.userData.vrm; if (!vrm) throw new Error('keine VRM-Daten');
  avUnload();
  try { V.VRMUtils.removeUnnecessaryVertices(gltf.scene); V.VRMUtils.combineSkeletons(gltf.scene); } catch (e) { quietErr(e); }
  V.VRMUtils.rotateVRM0(vrm);
  vrm.scene.traverse(o => { o.frustumCulled = false; });
  AV.scene.add(vrm.scene);
  AV.vrm = vrm;
  if (vrm.lookAt) vrm.lookAt.target = AV.look;
  // Gerät in ihrer Hand: schlichter, weicher Zylinder
  const sl = new T.Mesh(new T.CylinderGeometry(0.036, 0.036, 0.17, 28, 1, false), new T.MeshStandardMaterial({ color: 0xd9a7b8, roughness: 0.45, metalness: 0.05 }));
  const capTop = new T.Mesh(new T.SphereGeometry(0.036, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), sl.material); capTop.position.y = 0.085; sl.add(capTop);
  AV.sleeve = sl; AV.scene.add(sl);
  avBasePose();
}
// Grundhaltung: aufrecht kniend, linke Hand auf dem Oberschenkel
function avBone(n) { return AV.vrm && AV.vrm.humanoid.getNormalizedBoneNode(n); }
function avBasePose() {
  const vrm = AV.vrm; const B = avBone;
  vrm.humanoid.resetNormalizedPose();
  vrm.scene.position.set(0, 0, 0);
  // VRM 0.x: normalisierte Knochen sind nach rotateVRM0 um 180° gedreht -> X und Z umkehren
  const k0 = AV.k0 = (vrm.meta && vrm.meta.metaVersion === '0') ? -1 : 1;
  const set = (n, x, y, z) => { const b = B(n); if (b) b.rotation.set(x * k0, y, z * k0); };
  set('leftUpperLeg', -0.32, 0, 0.04); set('rightUpperLeg', -0.32, 0, -0.04);
  set('leftLowerLeg', 1.85, 0, 0); set('rightLowerLeg', 1.85, 0, 0);
  set('leftFoot', -0.2, 0, 0); set('rightFoot', -0.2, 0, 0);
  set('spine', 0.2, 0, 0); set('chest', 0.06, 0, 0);
  set('leftUpperArm', 0, 0, -1.2); set('leftLowerArm', 0, -0.9, 0); set('leftHand', 0, 0, 0);
  // Finger: rechte Hand zur Faust (umschließt das Gerät), linke locker
  ['Index', 'Middle', 'Ring', 'Little'].forEach((f, i) => {
    ['Proximal', 'Intermediate', 'Distal'].forEach((s, j) => {
      const r = B('right' + f + s); if (r) r.rotation.set(0, 0, k0 * ([0.95, 1.15, 0.85][j] + i * 0.04));
      const l = B('left' + f + s); if (l) l.rotation.set(0, 0, -k0 * [0.25, 0.3, 0.2][j]);
    });
  });
  set('rightThumbMetacarpal', 0, 0.55, 0.25); set('rightThumbProximal', 0, 0.5, 0); set('rightThumbDistal', 0, 0.4, 0);
  AV.fistR = 0; AV.wristOff = null;
  vrm.update(0); vrm.scene.updateMatrixWorld(true);
  // Auf den Boden stellen: tiefster Punkt (Knie, Füße) auf 0
  const T = AV.T, w = new T.Vector3();
  let min = Infinity;
  ['leftLowerLeg', 'rightLowerLeg', 'leftFoot', 'rightFoot', 'leftToes', 'rightToes'].forEach(n => { const b = B(n); if (b) { b.getWorldPosition(w); min = Math.min(min, w.y); } });
  vrm.scene.position.y = -(isFinite(min) ? min : 0) + 0.04;
  vrm.scene.updateMatrixWorld(true);
  const h = B('head').getWorldPosition(new T.Vector3());
  const c = B('chest').getWorldPosition(new T.Vector3());
  const sh = B('rightUpperArm').getWorldPosition(new T.Vector3());
  const hip = B('hips').getWorldPosition(new T.Vector3());
  AV.ref = { head: h, chest: c, shoulder: sh, hips: hip, scale: Math.max(0.6, (h.y - hip.y) / 0.62) };
}
// Mittelpunkt der Faust: Kreis durch die Glieder des Mittelfingers
function avFistCircle() {
  const T = AV.T, B = avBone;
  const n1 = B('rightMiddleProximal'), n2 = B('rightMiddleIntermediate'), n3 = B('rightMiddleDistal');
  if (!n1 || !n2 || !n3) return null;
  const a = n1.getWorldPosition(new T.Vector3()), b = n2.getWorldPosition(new T.Vector3()), c = n3.getWorldPosition(new T.Vector3());
  const tip = n3.children[0] ? n3.children[0].getWorldPosition(new T.Vector3()) : c.clone().add(c.clone().sub(b).multiplyScalar(0.8));
  const ab = b.clone().sub(a), ac = tip.clone().sub(a), n = new T.Vector3().crossVectors(ab, ac);
  const nn = n.lengthSq(); if (nn < 1e-10) return null;
  const off = new T.Vector3().crossVectors(n, ab).multiplyScalar(ac.lengthSq()).add(new T.Vector3().crossVectors(ac, n).multiplyScalar(ab.lengthSq())).multiplyScalar(1 / (2 * nn));
  return { c: a.clone().add(off), r: off.length() };
}
// Zwei-Knochen-IK: Oberarm und Unterarm so drehen, dass die Hand das Ziel erreicht
function avAim(bone, child, target) {
  const T = AV.T;
  bone.updateMatrixWorld(true);
  const bp = bone.getWorldPosition(new T.Vector3()), cp = child.getWorldPosition(new T.Vector3());
  const cur = cp.sub(bp).normalize(), want = target.clone().sub(bp).normalize();
  const dq = new T.Quaternion().setFromUnitVectors(cur, want);
  const pq = bone.parent.getWorldQuaternion(new T.Quaternion());
  bone.quaternion.premultiply(pq.clone().invert().multiply(dq).multiply(pq));
  bone.updateMatrixWorld(true);
}
function avArmIK(target, pole) {
  const T = AV.T, B = avBone;
  const up = B('rightUpperArm'), lo = B('rightLowerArm'), ha = B('rightHand');
  up.rotation.set(0, 0, 0); lo.rotation.set(0, 0, 0); up.updateMatrixWorld(true);
  const A = up.getWorldPosition(new T.Vector3()), E0 = lo.getWorldPosition(new T.Vector3()), W0 = ha.getWorldPosition(new T.Vector3());
  const l1 = A.distanceTo(E0), l2 = E0.distanceTo(W0);
  const toT = target.clone().sub(A); let d = toT.length();
  d = Math.max(Math.abs(l1 - l2) + 0.01, Math.min(l1 + l2 - 0.005, d));
  const dir = toT.normalize();
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const pd = pole.clone().sub(A); pd.sub(dir.clone().multiplyScalar(pd.dot(dir))).normalize();
  const E = A.clone().add(dir.clone().multiplyScalar(a)).add(pd.multiplyScalar(h));
  const W = A.clone().add(dir.multiplyScalar(d));
  avAim(up, lo, E); avAim(lo, ha, W);
}
function avCamera(t) {
  const T = AV.T, R = AV.ref, cam = AV.camera; const s = R.scale;
  const face = R.head.clone().add(new T.Vector3(0, 0.06 * s, 0));
  let pos, at;
  if (window.__avDebugCam) { pos = new T.Vector3(...window.__avDebugCam[0]); at = new T.Vector3(...window.__avDebugCam[1]); }
  else if (AV.camMode === 0) { pos = new T.Vector3(0, R.head.y + 0.5 * s, 1.2 * s); at = new T.Vector3(0, R.chest.y + 0.06 * s, 0.15 * s); }
  else if (AV.camMode === 1) { pos = new T.Vector3(0, R.head.y + 0.1 * s, 0.95 * s); at = new T.Vector3(0, R.head.y - 0.12 * s, 0.05 * s); }
  else { pos = new T.Vector3(1.35 * s, R.chest.y + 0.25 * s, 1.0 * s); at = new T.Vector3(0, R.chest.y - 0.1 * s, 0.2 * s); }
  // Wischen: um sie herum drehen
  const rel = pos.clone().sub(new T.Vector3(0, pos.y, 0)); rel.applyAxisAngle(new T.Vector3(0, 1, 0), AV.yaw); pos = new T.Vector3(rel.x, pos.y, rel.z);
  pos.y += Math.sin(t * 0.4) * 0.006;   // leichtes Atmen der Kamera
  cam.position.copy(pos); cam.lookAt(at);
  return face;
}
function avLoop() {
  cancelAnimationFrame(AV.raf);
  const step = () => {
    if (!AV.open) return;
    AV.raf = requestAnimationFrame(step);
    if (document.visibilityState !== 'visible') return;
    try { avFrame(); } catch (e) { console.warn(e); }
  };
  AV.raf = requestAnimationFrame(step);
}
function avFrame() {
  const T = AV.T, vrm = AV.vrm, dt = Math.min(0.05, AV.clock.getDelta()), t = AV.clock.elapsedTime;
  if (!vrm || !AV.ref) { AV.renderer.render(AV.scene, AV.camera); return; }
  const cfg = avCfg(), R = AV.ref, s = R.scale, B = avBone;
  // Position 0..1 (zeitversetzt wie das Gerät)
  let p = AV.probe ? avProbeP(t, dt) : avPosAt(performance.now() - cfg.delay);
  if (cfg.invert) p = 1 - p;
  AV.vel = AV.vel * 0.85 + ((p - AV.lastP) / Math.max(dt, 0.001)) * 0.15; AV.lastP = p;
  // Körper: atmen (Puls), mit der Bewegung leicht mitgehen
  const bpm = (typeof hr !== 'undefined' && hr.connected && hr.bpm) ? hr.bpm : 72;
  const breath = Math.sin(t * Math.PI * 2 * (bpm / 60) / 4.2);
  const aro = Math.max(0, Math.min(1, (typeof arousal === 'number' ? arousal : 0) / 100));
  const k0 = AV.k0 || 1;
  B('spine').rotation.set(k0 * (0.2 + 0.05 * (p - 0.5)), 0.04 * Math.sin(t * 0.5), k0 * 0.015 * Math.sin(t * 0.7));
  B('chest').rotation.set(k0 * (0.06 + 0.02 * breath * (1 + aro)), 0, 0);
  if (R.hipY === undefined) R.hipY = B('hips').position.y;
  B('hips').position.y = R.hipY + 0.006 * s * Math.sin(t * 0.9);
  // Hand am Gerät: Achse von dir (vorn) zu ihr
  const base = new T.Vector3(-0.02 * s, R.chest.y - 0.13 * s, 0.40 * s);
  const axis = new T.Vector3(0, 0.12, -1).normalize();
  const stroke = 0.15 * s;
  const grip = base.clone().add(axis.clone().multiplyScalar(stroke * p));
  if (AV.sleeve) {
    AV.sleeve.visible = cfg.sleeve;
    const rr = AV.fistR ? Math.max(0.6, Math.min(1.4, AV.fistR * 0.82 / 0.036)) : s;
    AV.sleeve.scale.set(rr, s, rr);
    AV.sleeve.position.copy(grip);
    AV.sleeve.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), axis.clone().negate());
  }
  // Faust um das Gerät: Hand von oben, Finger greifen darunter; Handgelenk so
  // nachführen, dass die Mitte der Faust genau auf dem Griffpunkt liegt
  const pole = R.shoulder.clone().add(new T.Vector3(-0.35 * s, -0.45 * s, -0.25 * s));
  const hand = B('rightHand');
  const zW = axis.clone();
  const upW = new T.Vector3(-0.35, 1, 0); const yW = upW.sub(zW.clone().multiplyScalar(upW.dot(zW))).normalize();
  const xW = new T.Vector3().crossVectors(yW, zW).normalize();
  const qW = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(xW, yW, zW));
  let wrist = AV.wristOff ? grip.clone().add(AV.wristOff) : grip.clone().add(new T.Vector3(-0.06 * s, 0.03 * s, 0));
  for (let it = 0; it < 2; it++) {
    avArmIK(wrist, pole);
    const pq = hand.parent.getWorldQuaternion(new T.Quaternion());
    hand.quaternion.copy(pq.invert().multiply(qW)); hand.updateMatrixWorld(true);
    const fc = avFistCircle(); if (!fc) break;
    if (!AV.fistR) AV.fistR = fc.r;
    const corr = grip.clone().sub(fc.c);
    corr.sub(zW.clone().multiplyScalar(corr.dot(zW)));   // entlang der Achse egal
    wrist.add(corr);
  }
  AV.wristOff = wrist.clone().sub(grip);
  // Kopf zu dir, ab und zu ein Blick zur Seite oder nach unten
  const face = avCamera(t);
  if (t > AV.glanceAt) { AV.glance = Math.random() < 0.45 ? new T.Vector3((Math.random() - 0.5) * 0.6, -0.35 - Math.random() * 0.2, 0.2) : null; AV.glanceAt = t + (AV.glance ? 1.2 + Math.random() : 4 + Math.random() * 7); }
  const lookPos = AV.camera.position.clone(); if (AV.glance) lookPos.add(AV.glance);
  AV.look.position.lerp(lookPos, 0.12);
  const hp = R.head; const dv = AV.look.position.clone().sub(hp);
  const yaw = Math.atan2(dv.x, dv.z), pitch = Math.atan2(dv.y, Math.hypot(dv.x, dv.z));
  const nk = B('neck'), hd = B('head');
  const k = 0.75; const tilt = 0.06 * Math.sin(t * 0.33);
  // Achtung Vorzeichen: positive X-Drehung hebt hier den Blick (gegen die Vorneigung von Rücken/Brust)
  if (nk) nk.rotation.set(k0 * (pitch * k * 0.5 - 0.05), yaw * k * 0.5, k0 * tilt * 0.5);
  if (hd) hd.rotation.set(k0 * (pitch * k * 0.5 - 0.05), yaw * k * 0.5, k0 * tilt);
  // Gesicht: blinzeln, Mund, Stimmung
  const em = vrm.expressionManager;
  if (em) {
    if (AV.blinkT < 0 && t > AV.blinkAt) AV.blinkT = 0;
    let bl = 0;
    if (AV.blinkT >= 0) { AV.blinkT += dt; bl = AV.blinkT < 0.08 ? AV.blinkT / 0.08 : AV.blinkT < 0.18 ? 1 - (AV.blinkT - 0.08) / 0.1 : 0; if (AV.blinkT >= 0.18) { AV.blinkT = -1; AV.blinkAt = t + 2 + Math.random() * 4; } }
    const v = latestVersion(getFigure(AV.figId) || { versions: [] }) || {};
    const talking = AV.speaker && v.name && AV.speaker === v.name && someoneSpeaking();
    const mouth = talking ? 0.12 + 0.55 * Math.abs(Math.sin(t * 13.1) * Math.sin(t * 7.7 + 1)) : 0;
    const set = (n, x) => { try { em.setValue(n, x); } catch (e) { quietErr(e); } };
    set('blink', bl); set('aa', mouth); set('oh', talking ? 0.15 * Math.abs(Math.sin(t * 5.3)) : 0.04 + 0.12 * aro);
    set('relaxed', 0.25 + 0.45 * aro); set('happy', talking ? 0.12 : 0.18 * (1 - aro));
  }
  vrm.update(dt);
  AV.renderer.render(AV.scene, AV.camera);
}
// ---------- Modelle & Einstellungen ----------
async function avSheet() {
  const wrap = sheetWrap('av3dSheet', '🧍 3D-Modelle');
  const body = wrap.querySelector('.sheet-body');
  const f = getFigure(AV.figId), fv = f && latestVersion(f);
  const list = await avList(); const map = avMap(), def = avDefault(), cfg = avCfg();
  const mine = map[AV.figId];
  body.innerHTML = `
    <p class="hint" style="margin-top:0;">${fv ? `Für <b>${esc(fv.name)}</b>: ${mine ? 'eigenes Modell' : def ? 'Standardmodell' : 'noch keins'}.` : ''} Eigene Figuren baust du kostenlos in <b>VRoid Studio</b> (PC, Mac, iPad) und exportierst sie als VRM. Die Modelle bleiben nur auf diesem Gerät und sind nicht in der Sicherung.</p>
    <div style="display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:10px;">${list.length ? list.map(m => `<div style="border:${mine === m.key ? '2px solid var(--accent)' : '1px solid var(--line)'}; border-radius:14px; overflow:hidden; display:flex; flex-direction:column; min-width:0;">
        <button type="button" data-act="use" data-k="${esc(m.key)}" title="${fv ? 'Für ' + esc(fv.name.split(' ')[0]) + ' nehmen' : ''}" style="position:relative; display:block; width:100%; aspect-ratio:1; border:0; padding:0; background:rgba(255,255,255,0.06); cursor:pointer; font-size:44px; color:inherit;">${m.thumb ? `<img src="${esc(m.thumb)}" alt="" style="width:100%; height:100%; object-fit:cover; display:block;">` : '🧍'}${mine === m.key ? `<span style="position:absolute; left:6px; top:6px; background:var(--accent); color:#fff; font-size:11.5px; padding:2px 7px; border-radius:9px;">✓ ${esc(fv ? fv.name.split(' ')[0] : '')}</span>` : ''}${m.key === def ? '<span style="position:absolute; right:6px; top:6px; background:rgba(0,0,0,0.6); color:#fff; font-size:11px; padding:2px 6px; border-radius:9px;">Standard</span>' : ''}</button>
        <div style="padding:8px 9px; display:flex; flex-direction:column; gap:3px; min-width:0;">
          <b style="font-size:13px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(m.name)}</b>
          <span style="font-size:11px; color:var(--text-dim);">${(m.size / 1048576).toFixed(1)} MB · ${m.meta.sexual === true ? 'erotisch erlaubt' : m.meta.sexual === false ? '⚠ bleibt angezogen' : 'Lizenz unklar'}</span>
          <div style="display:flex; gap:4px; flex-wrap:wrap; margin-top:4px;">
            <button type="button" class="btn-secondary" data-act="def" data-k="${esc(m.key)}" title="Als Standard" style="width:auto; padding:5px 8px; font-size:12px;" ${m.key === def ? 'disabled' : ''}>⭐</button>
            <button type="button" class="btn-secondary" data-act="ren" data-k="${esc(m.key)}" title="Umbenennen" style="width:auto; padding:5px 8px; font-size:12px;">✏</button>
            <button type="button" class="btn-secondary" data-act="pic" data-k="${esc(m.key)}" title="Eigenes Bild" style="width:auto; padding:5px 8px; font-size:12px;">🖼</button>
            ${AV.key === m.key && AV.vrm ? `<button type="button" class="btn-secondary" data-act="snap" data-k="${esc(m.key)}" title="Foto aus der 3D-Ansicht" style="width:auto; padding:5px 8px; font-size:12px;">📸</button>` : ''}
            <button type="button" class="btn-secondary" data-act="del" data-k="${esc(m.key)}" title="Löschen" style="width:auto; padding:5px 8px; font-size:12px;">🗑</button>
          </div></div></div>`).join('') : '<p class="hint" style="grid-column:1 / -1;">Noch keine Modelle gespeichert.</p>'}</div>
    <p class="hint" style="margin-top:6px;">Bild antippen = für ${fv ? esc(fv.name.split(' ')[0]) : 'die Figur'} nehmen.</p>
    <div class="btn-row" style="margin-top:10px;"><button type="button" class="btn-secondary" id="avsFile">📂 VRM-Datei laden</button></div>
    ${CLAUDE_3D.map((it, i) => `<button type="button" class="btn-secondary" data-claude3d="${i}" style="margin-top:8px;">✨ ${esc(it.name)} laden</button>`).join('')}
    ${mine ? `<button type="button" class="btn-secondary" id="avsUnset" style="margin-top:8px;">${esc(fv.name.split(' ')[0])}: wieder Standardmodell nehmen</button>` : ''}
    <h3 style="font-size:15px; margin:18px 0 6px;">Gleichlauf mit dem Gerät</h3>
    <label for="avsDelay">Verzögerung des Bildes: <span id="avsDelayVal">${cfg.delay}</span> ms</label>
    <input type="range" id="avsDelay" min="-200" max="600" step="10" value="${cfg.delay}">
    <p class="hint">Läuft ihre Hand dem Gerät voraus, Wert erhöhen; hinkt sie hinterher, verringern.</p>
    <label style="display:flex; gap:10px; align-items:center; margin-top:8px;"><input type="checkbox" id="avsInvert" ${cfg.invert ? 'checked' : ''}> Richtung umkehren</label>
    <label style="display:flex; gap:10px; align-items:center; margin-top:8px;"><input type="checkbox" id="avsSleeve" ${cfg.sleeve ? 'checked' : ''}> Gerät in ihrer Hand zeigen</label>
    <p class="hint" style="margin-top:12px;">Wischen über das Bild dreht die Kamera um sie herum, 🎥 wechselt die Perspektive, ▶ lässt sie zur Probe bewegen, ohne das Gerät.</p>`;
  const re = () => avSheet();
  body.querySelectorAll('button[data-claude3d]').forEach(b => {
    b.onclick = async () => {
      const it = CLAUDE_3D[+b.dataset.claude3d]; b.disabled = true; b.textContent = '⏳ lädt …';
      try {
        const figId = await avLoadClaude3d(it);
        if (figId) { closeSheet('av3dSheet'); AV.key = null; await avShowFigure(figId); showToast('✨ ' + it.name.split(' ')[0] + ' ist da'); }
        else { re(); alert('Geladen. Es gibt noch keine Figur namens ' + it.name.split(' ')[0] + ' - tipp das Bild an, um sie einer Figur zu geben.'); }
      } catch (e) { b.disabled = false; b.textContent = '✨ ' + it.name + ' laden'; alert('Ging nicht: ' + e.message); }
    };
  });
  body.querySelectorAll('button[data-act]').forEach(b => {
    b.onclick = async () => {
      const k = b.dataset.k;
      if (b.dataset.act === 'use') { if (!fv) return; avSetMap(AV.figId, k); AV.key = null; closeSheet('av3dSheet'); await avShowFigure(AV.figId); return; }
      if (b.dataset.act === 'ren') { const r0 = await avGet(k); const n = prompt('Name für dieses Modell:', (r0 && r0.name) || ''); if (n === null || !n.trim()) return; await avSetRec(k, { name: n.trim().slice(0, 60) }); }
      if (b.dataset.act === 'pic') { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.onchange = async () => { const f2 = inp.files && inp.files[0]; if (!f2) return; try { await avSetRec(k, { thumb: await avSmallImg(f2, 160), thumbTried: true }); re(); } catch (e) { alert('Bild ging nicht: ' + e.message); } }; inp.click(); return; }
      if (b.dataset.act === 'snap') { const t = avSnapThumb(); if (t) await avSetRec(k, { thumb: t, thumbTried: true }); }
      if (b.dataset.act === 'def') { safeSet('companion_av3dDefault', k); if (!avMap()[AV.figId]) { AV.key = null; await avShowFigure(AV.figId); } }
      if (b.dataset.act === 'del') {
        if (!confirm('Dieses Modell löschen?')) return;
        await avDel(k);
        const m = avMap(); Object.keys(m).forEach(id => { if (m[id] === k) delete m[id]; }); safeSet('companion_av3dMap', JSON.stringify(m));
        if (avDefault() === k) localStorage.removeItem('companion_av3dDefault');
        if (AV.key === k) { avUnload(); await avShowFigure(AV.figId); }
      }
      re();
    };
  });
  body.querySelector('#avsFile').onclick = () => avPickFile(async k => { if (AV.figId && !avMap()[AV.figId]) avSetMap(AV.figId, k); AV.key = null; await avShowFigure(AV.figId); re(); });
  const un = body.querySelector('#avsUnset'); if (un) un.onclick = async () => { avSetMap(AV.figId, null); AV.key = null; await avShowFigure(AV.figId); re(); };
  const dl = body.querySelector('#avsDelay');
  dl.oninput = () => { body.querySelector('#avsDelayVal').textContent = dl.value; avSetCfg('delay', +dl.value); };
  body.querySelector('#avsInvert').onchange = e => avSetCfg('invert', e.target.checked);
  body.querySelector('#avsSleeve').onchange = e => avSetCfg('sleeve', e.target.checked);
  openSheet('av3dSheet');
  // fehlende Vorschaubilder einmalig aus der VRM-Datei holen und die Liste dann neu zeichnen
  (async () => { let ch = false; for (const m of list) { if (m.thumb) continue; try { const r = await avGet(m.key); if (!r || !r.blob || r.thumbTried) continue; const t = await avThumbFromBuf(await r.blob.arrayBuffer()); await avSetRec(m.key, { thumb: t || '', thumbTried: true }); if (t) { const bt = document.querySelector(`#av3dSheet button[data-act="use"][data-k="${CSS.escape(m.key)}"]`); if (bt) { const im = document.createElement('img'); im.src = t; im.alt = ''; im.style.cssText = 'width:100%; height:100%; object-fit:cover; display:block;'; bt.firstChild && bt.firstChild.nodeType === 3 ? bt.replaceChild(im, bt.firstChild) : bt.prepend(im); } } } catch (e) { quietErr(e); } } })();
}
// Das frühere Testmodell wirkt zu jung für diese Szene - entfernen
(async () => { try { if (await avGet('test')) { await avDel('test'); const m = avMap(); Object.keys(m).forEach(id => { if (m[id] === 'test') delete m[id]; }); safeSet('companion_av3dMap', JSON.stringify(m)); if (avDefault() === 'test') localStorage.removeItem('companion_av3dDefault'); } } catch (e) { quietErr(e); } })();
// ---------- Einstiege ----------
{
  // In der Sitzung: 🧍 oben
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'icon-btn sess-only'; b.id = 'sessAv3d'; b.setAttribute('aria-label', '3D-Ansicht'); b.textContent = '🧍';
  const x = document.getElementById('sessClose'); x.parentNode.insertBefore(b, x);
  b.onclick = () => avOpen();
  // In der Figurenkarte
  const orig = showFigureCard;
  showFigureCard = function (figure) {
    const r = orig.apply(this, arguments);
    try {
      const v = latestVersion(figure);
      if (v && !v.isUser && !v.isNarrator) {
        const row = els.figCard.querySelector('.fc-actions');
        const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn-secondary'; btn.id = 'fcAv3d';
        btn.setAttribute('aria-label', '3D-Ansicht'); btn.textContent = '🧍'; btn.style.cssText = 'flex:0 0 52px; padding:0;';
        btn.onclick = () => avOpen(figure.id);
        row.insertBefore(btn, row.children[1] || null);
      }
    } catch (e) { quietErr(e); }
    return r;
  };
  // Sitzung verlassen schließt auch die 3D-Ansicht
  const oLeave = leaveSession;
  leaveSession = function () { if (AV.open) avClose(); return oLeave.apply(this, arguments); };
  HELP_ACTIONS.avatar = ['🧍 3D-Ansicht', () => { helpClose(); avOpen(); }];
}

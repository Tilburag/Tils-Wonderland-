// =====================================================================
// ======================= ✏️ FIGUREN-EDITOR (VRM) =======================
// =====================================================================
// Aus einem VRM-Modell eine eigene Figur formen: Körperform (über Knochen-
// Skalierung, örtlich begrenzt), Haut-, Haar- und Augenfarbe (Texturen werden
// umgefärbt, Schattierung bleibt), Kleidung Stück für Stück, und wie sie sich
// bewegt (Temperament, Blickkontakt, Verspieltheit, Lächeln).
// Gespeichert je Figur UND Modell - aus einem Modell werden so mehrere Figuren.
// Ohne eigene Einstellungen wird alles automatisch aus ihrem Phantombild abgeleitet.
const LOOK_DEF = { height: 1, head: 1, bust: 1, waist: 1, hips: 1, butt: 1, thigh: 1, calf: 1, arm: 1, shoulder: 1,
  tone: 0.2, toneAmt: 0, skinWarm: 0, hairHue: 30, hairSat: 0.5, hairLight: 0, hairAmt: 0, eyeHue: 210, eyeSat: 0.6, eyeAmt: 0,
  cloth: {}, energy: 0, gaze: 0, play: 0, smile: 0, elf: 0, outfit: [], auto: true };
function avkLookAll() { try { return JSON.parse(localStorage.getItem('companion_vrmLook') || '{}'); } catch (e) { return {}; } }
function avkLookKey(figId, key) { return (figId || '_') + '|' + (key || ''); }
function avkLookGet(figId, key) {
  const a = avkLookAll(), s = a[avkLookKey(figId, key)];
  // Umstellung 3.08: Figuren aus „Anime aus Bild" waren als „ausgezogen" markiert und trugen das Outfit trotzdem -
  // jetzt heißt das: angezogen (im Outfit), eigene Kleidung des Modells aus
  try { if (s && s.fromImage && s.ownClothOff === undefined) { s.ownClothOff = true; avkLookSet(figId, key, s); const m = avkVrmNudeMap(); if (m[avkNudeKey(key, figId)] === undefined && (s.outfit || []).length) avkSetNude(key, false, figId); } } catch (e) { quietErr(e); }
  if (s && !s.auto) return Object.assign({}, LOOK_DEF, s, { cloth: Object.assign({}, s.cloth || {}) });
  return Object.assign({}, LOOK_DEF, avkLookFromPhantom(figId), { auto: true, cloth: Object.assign({}, (s && s.cloth) || {}) });
}
function avkLookSet(figId, key, look) { const a = avkLookAll(); a[avkLookKey(figId, key)] = look; safeSet('companion_vrmLook', JSON.stringify(a)); }
// Phantombild → Werte
function avkLookFromPhantom(figId) {
  const f = getFigure(figId), v = f && latestVersion(f);
  return avkLookFromPhantomPh((v && v.phantom) || {}, v);
}
function avkLookFromPhantomPh(ph, v) {
  const out = {};
  try {
    const has = (k, rx) => rx.test(String(ph[k] || ''));
    if (ph.height) out.height = has('height', /very tall/) ? 1.07 : has('height', /^tall/) ? 1.04 : has('height', /petite/) ? 0.95 : 1;
    const B = ph.body || '';
    if (/slim body/.test(B)) Object.assign(out, { waist: 0.92, thigh: 0.92, hips: 0.95, arm: 0.93 });
    else if (/slender toned/.test(B)) Object.assign(out, { waist: 0.93, thigh: 0.96, arm: 0.96 });
    else if (/athletic/.test(B)) Object.assign(out, { waist: 0.95, shoulder: 1.05, thigh: 1.04, arm: 1.03 });
    else if (/curvy/.test(B)) Object.assign(out, { waist: 0.93, hips: 1.1, thigh: 1.08, butt: 1.08, bust: 1.15 });
    else if (/voluptuous|hourglass/.test(B)) Object.assign(out, { waist: 0.88, hips: 1.17, thigh: 1.12, butt: 1.15, bust: 1.3 });
    else if (/soft thick/.test(B)) Object.assign(out, { waist: 1.08, hips: 1.12, thigh: 1.16, butt: 1.12, arm: 1.1, calf: 1.08 });
    else if (/muscular/.test(B)) Object.assign(out, { shoulder: 1.08, arm: 1.12, thigh: 1.08, waist: 0.97 });
    if (ph.breasts) out.bust = (out.bust || 1) * ({ 'small breasts': 0.82, 'medium breasts': 1, 'large breasts': 1.28, 'very large breasts': 1.5 }[ph.breasts] || 1);
    if (ph.hips) out.hips = (out.hips || 1) * ({ 'narrow hips': 0.94, 'medium hips': 1, 'wide hips': 1.08, 'very wide curvy hips': 1.15 }[ph.hips] || 1);
    if (ph.butt) out.butt = (out.butt || 1) * ({ 'small firm butt': 0.96, 'round butt': 1.04, 'big round butt': 1.12, 'bubble butt': 1.18 }[ph.butt] || 1);
    const HC = String(ph.hairColor || '');
    const hc = [[/platinum/, 48, 0.2, 0.42], [/golden blonde/, 43, 0.65, 0.25], [/dark blonde/, 38, 0.45, 0.05], [/light brown/, 30, 0.42, -0.08], [/chestnut/, 20, 0.55, -0.2], [/black/, 220, 0.12, -0.55], [/auburn/, 14, 0.7, -0.1], [/red/, 4, 0.8, -0.02], [/silver|grey|gray/, 220, 0.06, 0.3], [/pink/, 330, 0.55, 0.15], [/blue/, 215, 0.6, -0.05], [/purple|violet/, 275, 0.5, -0.05]].find(([rx]) => rx.test(HC));
    if (hc) Object.assign(out, { hairHue: hc[1], hairSat: hc[2], hairLight: hc[3], hairAmt: 0.9 });
    const EC = String(ph.eyeColor || '');
    const ec = [[/grey-blue/, 205, 0.3], [/blue/, 212, 0.65], [/green/, 125, 0.55], [/hazel/, 40, 0.5], [/light brown/, 30, 0.55], [/dark brown/, 22, 0.6]].find(([rx]) => rx.test(EC));
    if (ec) Object.assign(out, { eyeHue: ec[1], eyeSat: ec[2], eyeAmt: 0.85 });
    const SK = String(ph.skin || '');
    const sk = [[/pale/, 0.02, -0.1], [/fair/, 0.2, 0], [/olive/, 0.42, 0.2], [/tanned/, 0.58, 0.2], [/brown/, 0.8, 0.1], [/dark/, 0.97, 0]].find(([rx]) => rx.test(SK));
    if (sk && !/fair/.test(SK)) Object.assign(out, { tone: sk[1], skinWarm: sk[2], toneAmt: 0.9 });
    const spec = [ph.ears, ph.species, v && v.appearance, v && v.description].filter(Boolean).join(' ').toLowerCase();
    if (/pointed ears|elf ears|\b(?!elfenbein)(elf|elfe|elfin|elfen|elven|elvish|elbin|elbe|elben)\w*|spitze ohren|spitzohr/.test(spec)) out.elf = 1;
  } catch (e) { quietErr(e); }
  const cl = (k, a, b) => { if (out[k] !== undefined) out[k] = Math.max(a, Math.min(b, out[k])); };
  cl('bust', 0.7, 1.5); cl('hips', 0.9, 1.2); cl('butt', 0.9, 1.22); cl('thigh', 0.88, 1.2); cl('waist', 0.85, 1.1);
  return out;
}
// ---------- Körperform über Knochen ----------
function avkLookBones(vrm, L) {
  const raw = n => vrm.humanoid.getRawBoneNode(n);
  const U = vrm.scene.userData; U.bodyRest = null; (U.lookTouched || []).forEach(b => { if (b.userData.lookS0) b.scale.copy(b.userData.lookS0); });
  const touched = U.lookTouched = [];
  const mul = (b, sx, sy, sz) => { if (!b) return; if (!b.userData.lookS0) b.userData.lookS0 = b.scale.clone(); if (!touched.includes(b)) touched.push(b); b.scale.x *= sx; b.scale.y *= sy; b.scale.z *= sz; };
  // örtlich: Knochen skalieren, direkte Kind-Knochen gegen-skalieren
  const local = (b, sx, sy, sz) => { if (!b) return; mul(b, sx, sy, sz); b.children.forEach(c => { if (c.isBone) mul(c, 1 / sx, 1 / sy, 1 / sz); }); };
  if (!U.lookScale0) U.lookScale0 = vrm.scene.scale.clone();
  vrm.scene.scale.copy(U.lookScale0).multiplyScalar(L.height || 1);
  mul(raw('head'), L.head, L.head, L.head);
  local(raw('spine'), L.waist, 1, L.waist);
  local(raw('hips'), L.hips, 1, L.butt);
  local(raw('upperChest') || raw('chest'), L.shoulder, 1, 1);
  ['left', 'right'].forEach(sd => {
    local(raw(sd + 'UpperLeg'), L.thigh, 1, L.thigh);
    local(raw(sd + 'LowerLeg'), L.calf, 1, L.calf);
    local(raw(sd + 'UpperArm'), 1, L.arm, L.arm);
    local(raw(sd + 'LowerArm'), 1, L.arm, L.arm);
  });
  // Brust: VRoid-Brustknochen; sonst Brustkorb leicht nach vorn
  const busts = []; vrm.scene.traverse(o => { if (o.isBone && /Bust1$|Bust_1$|Bust1_/i.test(o.name || '')) busts.push(o); });
  if (busts.length) busts.forEach(b => mul(b, L.bust, L.bust, L.bust));
  else { const c = raw('upperChest') || raw('chest'); if (c && L.bust !== 1) local(c, 1 + (L.bust - 1) * 0.25, 1, 1 + (L.bust - 1) * 0.5); }
  U.lookHasBust = busts.length > 0;
  vrm.scene.updateMatrixWorld(true);
  try { vrm.springBoneManager && vrm.springBoneManager.setInitState(); vrm.springBoneManager.reset(); } catch (e) { quietErr(e); }
}
// ---------- Umfärben (Schattierung bleibt erhalten) ----------
const AVK_RECOLOR = new Map();
function avkRgb2Hsl(r, g, b) { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0; if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; } return [h, s, l]; }
function avkHue2(p, q, t) { if (t < 0) t += 1; if (t > 1) t -= 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }
function avkHsl2Rgb(h, s, l) { if (s <= 0) return [l, l, l]; const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q; return [avkHue2(p, q, h + 1 / 3), avkHue2(p, q, h), avkHue2(p, q, h - 1 / 3)]; }
function avkRecolorTex(tex, key, fn) {
  if (!tex || !tex.image) return tex;
  const ck = tex.uuid + '|' + key; if (AVK_RECOLOR.has(ck)) return AVK_RECOLOR.get(ck);
  const img = tex.image, w0 = img.width || img.videoWidth, h0 = img.height || img.videoHeight; if (!w0 || !h0) return tex;
  const k = Math.min(1, 1024 / Math.max(w0, h0)), w = Math.round(w0 * k), h = Math.round(h0 * k);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
  try { g.drawImage(img, 0, 0, w, h); } catch (e) { return tex; }
  const id = g.getImageData(0, 0, w, h), d = id.data;
  for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 8) continue; const o = fn(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255); d[i] = o[0] * 255; d[i + 1] = o[1] * 255; d[i + 2] = o[2] * 255; }
  g.putImageData(id, 0, 0);
  const T = AV.T, nt = new T.CanvasTexture(c);
  ['flipY', 'colorSpace', 'wrapS', 'wrapT', 'magFilter', 'minFilter', 'channel', 'anisotropy', 'generateMipmaps'].forEach(p => { if (tex[p] !== undefined) nt[p] = tex[p]; });
  nt.repeat.copy(tex.repeat); nt.offset.copy(tex.offset); nt.rotation = tex.rotation; nt.center.copy(tex.center);
  nt.needsUpdate = true;
  if (AVK_RECOLOR.size > 40) { const first = AVK_RECOLOR.keys().next().value; const t0 = AVK_RECOLOR.get(first); AVK_RECOLOR.delete(first); try { t0.dispose(); } catch (e) { quietErr(e); } }
  AVK_RECOLOR.set(ck, nt); return nt;
}
function avkLookColors(vrm, L) {
  const kind = nm => /EyeIris|IRIS/i.test(nm) ? 'eye' : /HAIR/i.test(nm) ? 'hair' : /SKIN|_Body_|Body_00|_Face_00/i.test(nm) && !/CLOTH/i.test(nm) ? 'skin' : null;
  const seen = new Set();
  vrm.scene.traverse(o => {
    if (!o.isMesh) return;
    [].concat(o.material).forEach(m => {
      if (!m || seen.has(m)) return; seen.add(m);
      const K = kind(m.name || ''); if (!K) return;
      if (!m.userData.look0) m.userData.look0 = { map: m.map || null, shade: m.shadeColorFactor ? m.shadeColorFactor.clone() : null, shadeTex: m.shadeMultiplyTexture || null };
      const O = m.userData.look0;
      let fn = null, key = '';
      if (K === 'hair' && L.hairAmt > 0.01) {
        const th = L.hairHue / 360, ts = L.hairSat, tl = L.hairLight, a = L.hairAmt;
        key = `h${th.toFixed(3)}_${ts.toFixed(2)}_${tl.toFixed(2)}_${a.toFixed(2)}`;
        fn = (r, g, b) => { let [h, s, l] = avkRgb2Hsl(r, g, b); let dh = th - h; if (dh > 0.5) dh -= 1; if (dh < -0.5) dh += 1; h = (h + dh * a + 1) % 1; s = s + (ts - s) * a; l = l + tl * a * (tl > 0 ? (1 - l) : l); return avkHsl2Rgb(h, Math.max(0, Math.min(1, s)), Math.max(0, Math.min(1, l))); };
      } else if (K === 'eye' && L.eyeAmt > 0.01) {
        const th = L.eyeHue / 360, ts = L.eyeSat, a = L.eyeAmt;
        key = `e${th.toFixed(3)}_${ts.toFixed(2)}_${a.toFixed(2)}`;
        fn = (r, g, b) => { let [h, s, l] = avkRgb2Hsl(r, g, b); if (s < 0.06 && (l > 0.85 || l < 0.08)) return [r, g, b]; let dh = th - h; if (dh > 0.5) dh -= 1; if (dh < -0.5) dh += 1; h = (h + dh * a + 1) % 1; s = s + (ts - s) * a; return avkHsl2Rgb(h, Math.max(0, Math.min(1, s)), l); };
      } else if (K === 'skin' && (L.toneAmt > 0.01 || Math.abs(L.skinWarm) > 0.02)) {
        // Hautton: Verhältnis Zielfarbe / mittlere Hautfarbe der Textur - Zeichnung und Schattierung bleiben
        const ref = O.map ? avkTexAvg(O.map) : [0.98, 0.84, 0.78], tg = avkSkinTone(L.tone), a = L.toneAmt, wm = L.skinWarm;
        const rt = [0, 1, 2].map(i => Math.max(0.15, Math.min(1.35, tg[i] / Math.max(0.05, ref[i])))), wmul = [1 + wm * 0.06, 1, 1 - wm * 0.12];
        const mul = [0, 1, 2].map(i => (1 + (rt[i] - 1) * a) * wmul[i]);
        key = `s${mul.map(x => x.toFixed(3)).join('_')}`;
        fn = (r, g, b) => [Math.min(1, r * mul[0]), Math.min(1, g * mul[1]), Math.min(1, b * mul[2])];
      }
      // eigene Haut-Ebenen (VRoid-Texturen: Körper bzw. Gesicht) zuerst einmischen, dann umfärben
      const tgt = /_Face_|Face_00/i.test(m.name || '') ? 'face' : 'body';
      const baseMap = K === 'skin' && O.map ? avkLayeredMap(O.map, (L.layers || []).filter(x => x.on !== false && (x.target || 'body') === tgt)) : O.map;
      if (baseMap !== O.map) key = 'L' + baseMap.uuid.slice(0, 8) + key;
      const want = fn && baseMap ? avkRecolorTex(baseMap, key, fn) : baseMap;
      // Normal-Map für die Körperform (nur Körperhaut)
      if (K === 'skin' && tgt === 'body' && 'normalMap' in m) { const nm = L.normal && L.normal.on !== false ? avkLayerTex(L.normal.id, true) : null; if (m.normalMap !== nm) { m.normalMap = nm; m.needsUpdate = true; } if (nm && m.normalScale) m.normalScale.set(L.normal.k || 1, L.normal.k || 1); }
      if (m.map !== want) { m.map = want; if (m.uniforms && m.uniforms.map) m.uniforms.map.value = want; m.needsUpdate = true; }
      // Schattenfarbe mitziehen
      if (O.shade && m.shadeColorFactor) {
        m.shadeColorFactor.copy(O.shade);
        if (fn) { const [r, g, b] = fn(O.shade.r, O.shade.g, O.shade.b); m.shadeColorFactor.setRGB(r, g, b); }
      }
      if (O.shadeTex && m.shadeMultiplyTexture !== undefined) { const wt = fn ? avkRecolorTex(O.shadeTex, key, fn) : O.shadeTex; if (m.shadeMultiplyTexture !== wt) { m.shadeMultiplyTexture = wt; m.needsUpdate = true; } }
    });
  });
}
// Mittlere Farbe einer Textur (helle, deckende Pixel) - Bezug fürs Umfärben der Haut
const AVK_TEXAVG = new Map();
function avkTexAvg(tex) {
  if (AVK_TEXAVG.has(tex.uuid)) return AVK_TEXAVG.get(tex.uuid);
  let out = [0.98, 0.84, 0.78];
  try {
    const img = tex.image, c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 128, 128);
    const d = g.getImageData(0, 0, 128, 128).data; let r = 0, gg = 0, b = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 200) continue; const R = d[i] / 255, G = d[i + 1] / 255, Bb = d[i + 2] / 255, l = (Math.max(R, G, Bb) + Math.min(R, G, Bb)) / 2; if (l < 0.35 || l > 0.985) continue; if (R < G || R < Bb) continue; r += R; gg += G; b += Bb; n++; }
    if (n > 50) out = [r / n, gg / n, b / n];
  } catch (e) { quietErr(e); }
  AVK_TEXAVG.set(tex.uuid, out); return out;
}
// Hautfarben von sehr hell (0) bis dunkel (1)
function avkSkinTone(t) {
  const P = [[1.0, 0.9, 0.86], [0.98, 0.84, 0.76], [0.86, 0.68, 0.53], [0.78, 0.56, 0.4], [0.55, 0.36, 0.24], [0.36, 0.23, 0.16]];
  const x = Math.max(0, Math.min(1, t)) * (P.length - 1), i = Math.min(P.length - 2, Math.floor(x)), f = x - i;
  return [0, 1, 2].map(k => P[i][k] + (P[i + 1][k] - P[i][k]) * f);
}
// ---------- Kleidung Stück für Stück ----------
const AVK_CLOTH_DE = { onepiece: 'Kleid', tops: 'Oberteil', top: 'Oberteil', bottoms: 'Unterteil', shoes: 'Schuhe', socks: 'Strümpfe', accessory: 'Accessoire', inner: 'Unterwäsche', underwear: 'Unterwäsche', bra: 'BH', pants: 'Hose', skirt: 'Rock', jacket: 'Jacke', coat: 'Mantel', dress: 'Kleid', shirt: 'Hemd', gloves: 'Handschuhe', glove: 'Handschuhe' };
function avkClothName(nm) {
  let s = String(nm || '').replace(/\s*\(Instance\)|\s*\(Outline\)/g, '').replace(/^N\d+_\d+_\d+_/, '').replace(/_CLOTH.*$/i, '').replace(/_+/g, ' ').replace(/(\s\d+)+$/, '').trim();
  s = s.split(' ').map(w => AVK_CLOTH_DE[w.toLowerCase()] || w).join(' ');
  return s || 'Kleidung';
}
function avkClothList(vrm) {
  const out = new Map();
  vrm.scene.traverse(o => { if (!o.isMesh) return; const ms = [].concat(o.material); if (!ms.length || !ms.every(m => m && AVK_CLOTH_RX.test(m.name || '') && !/SKIN|FACE|HAIR|EYE/i.test(m.name || ''))) return; const n = avkClothName(ms[0].name); if (!out.has(n)) out.set(n, []); out.get(n).push(o); });
  return out;
}
function avkLookCloth(vrm, L) {
  if (!vrm) return;
  // aus der Figur abgeleitet: Tierohren, -schwänze & Co. des Modells nur, wenn ihre Beschreibung so etwas hergibt
  avkClothList(vrm).forEach((meshes, n) => { if (avkClothHidden(L, n)) meshes.forEach(o => { o.visible = false; }); });
}
function avkClothHidden(L, n) {
  let desc = ''; try { const f = getFigure(AV.figId), v = f && latestVersion(f); desc = ((v && (v.appearance || '')) + ' ' + ((v && v.style) || '')).toLowerCase(); } catch (e) { quietErr(e); }
  const accOk = /hase|häschen|bunny|ohren|katze|kitty|fuchs|tier|schwanz|cosplay|kostüm|elfe|teufel|hörner|engel|flügel|haarreif|schleife/.test(desc);
  const explicitOn = L.cloth && L.cloth[n] === true;
  return (L.cloth && L.cloth[n] === false) || (L.ownClothOff && !explicitOn) || (/^Accessoire/.test(n) && !accOk && !explicitOn);
}
function avkApplyLook(vrm, L, parts) {
  if (!vrm || !L) return;
  if (!parts || parts.bones) avkLookBones(vrm, L);
  if (!parts || parts.colors) avkLookColors(vrm, L);
  if (!parts || parts.cloth) avkLookCloth(vrm, L);
  if (!parts || parts.bones || parts.elf) { try { avkElfEarsVrm(vrm, L.elf || 0); } catch (e) { avkLog('Elfenohren: ' + e.message); } }
  if (!parts || parts.outfit) { try { avkOutfitApply(vrm, L.outfit || []); } catch (e) { avkLog('Kleidung: ' + e.message); } }
}
// ---------- Elfenohren für VRM-Figuren: eigene, spitz zulaufende Ohren am Kopf (Hautmaterial des Gesichts) ----------
function avkElfEarsVrm(vrm, amt) {
  const T = AV.T, V = (x, y, z) => new T.Vector3(x, y, z), U = vrm.scene.userData;
  (U.elfEars || []).forEach(m => { if (m.parent) m.parent.remove(m); m.geometry.dispose(); });
  U.elfEars = [];
  if (!(amt > 0.02)) return;
  const head = vrm.humanoid.getRawBoneNode('head'); if (!head) return;
  // in Ruhehaltung vermessen
  const pose = vrm.humanoid.getNormalizedPose ? vrm.humanoid.getNormalizedPose() : null;
  vrm.humanoid.resetNormalizedPose(); vrm.update(0); vrm.scene.updateMatrixWorld(true);
  const hp = head.getWorldPosition(V()), eL = vrm.humanoid.getRawBoneNode('leftEye'), eR = vrm.humanoid.getRawBoneNode('rightEye');
  const pts = []; let skinMat = null;
  vrm.scene.traverse(o => {
    if (!o.isSkinnedMesh) return; const m0 = [].concat(o.material)[0] || {}; const nm = m0.name || '';
    if (/HAIR|EYE|Iris|Brow|Lash|Highlight|Mouth|Teeth|Tongue|CLOTH|Outline/i.test(nm)) return;
    const hi = o.skeleton.bones.indexOf(head); if (hi < 0) return;
    const g = o.geometry, P = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight; if (!si) return;
    if (!skinMat && /FACE|Face|SKIN|Skin/.test(nm)) skinMat = m0;
    for (let i = 0; i < P.count; i += 2) { let bw = 0, bi = -1; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; bi = si.getComponent(i, k); } } if (bi !== hi || bw < 0.6) continue; const p = V().fromBufferAttribute(P, i); o.applyBoneTransform(i, p); p.applyMatrix4(o.matrixWorld); p.uv = g.attributes.uv && m0 === skinMat ? [g.attributes.uv.getX(i), g.attributes.uv.getY(i)] : null; pts.push(p); }
  });
  if (pts.length < 20) { if (pose) vrm.humanoid.setNormalizedPose(pose); return; }
  const eye = eL && eR ? eL.getWorldPosition(V()).add(eR.getWorldPosition(V())).multiplyScalar(0.5) : hp.clone().add(V(0, 0.06, 0.05));
  let fwd = eye.clone().sub(hp).setY(0); if (fwd.lengthSq() < 1e-8) fwd = V(0, 0, 1); fwd.normalize();
  const side0 = V(0, 1, 0).cross(fwd).normalize();   // zeigt zu einer Seite
  // Kopfbreite in Augenhöhe
  let hw = 0, zc = 0, n = 0, top = -1e9;
  pts.forEach(p => { top = Math.max(top, p.y); if (Math.abs(p.y - eye.y) < 0.03) { const d = p.clone().sub(hp); hw = Math.max(hw, Math.abs(d.dot(side0))); zc += d.dot(fwd); n++; } });
  zc = n ? zc / n : 0;
  const s = Math.max(0.6, (top - hp.y) / 0.2);   // Kopfgröße
  const mat = (skinMat || new T.MeshStandardMaterial({ color: 0xf0d2c0 })).clone(); mat.side = T.DoubleSide;
  const L = (0.04 + 0.05 * amt) * s, W = 0.022 * s;
  [1, -1].forEach(sg => {
    const out = side0.clone().multiplyScalar(sg), up = V(0, 1, 0);
    const base = hp.clone().addScaledVector(out, hw * 0.9).add(V(0, eye.y - hp.y - 0.012 * s, 0)).addScaledVector(fwd, zc - 0.012 * s);
    const D = out.clone().multiplyScalar(0.72).add(up.clone().multiplyScalar(0.62)).addScaledVector(fwd, -0.28).normalize();
    let N = out.clone().multiplyScalar(0.55).addScaledVector(fwd, 0.85); N.sub(D.clone().multiplyScalar(N.dot(D))).normalize();
    const S = D.clone().cross(N).normalize();
    const NU = 12, NV = 8, pos = [], idx = [];
    for (let face = 0; face < 2; face++) for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) {
      const u = i / NU, v = j / NV * 2 - 1;
      const w = W * Math.pow(1 - u, 0.85) * (0.75 + 0.9 * u * (1 - u));
      const bend = -0.18 * u * u * L;   // Spitze biegt leicht nach hinten
      const cup = 0.35 * w * (1 - v * v), th = 0.0035 * s * (1 - u) * (1 - v * v);
      const p = base.clone().addScaledVector(D, L * u).addScaledVector(fwd, bend).addScaledVector(S, w * v).addScaledVector(N, face ? -cup * 0.6 - th : -cup * 0.6 + 0.0005);
      pos.push(p.x, p.y, p.z);
    }
    const row = NV + 1, off = (NU + 1) * row;
    for (let face = 0; face < 2; face++) for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
      const a = face * off + i * row + j, b = a + row, c = a + 1, d = b + 1;
      if (face) idx.push(a, b, c, c, b, d); else idx.push(a, c, b, c, d, b);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    // UV: mittlere Hautstelle der Gesichtstextur (einfarbig wirkend)
    let uv0 = [0.5, 0.5], bd = 1e9; pts.forEach(p => { if (!p.uv) return; const d = p.distanceTo(base); if (d < bd) { bd = d; uv0 = p.uv; } });
    const uvs = []; for (let k = 0; k < pos.length / 3; k++) uvs.push(uv0[0], uv0[1]); g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    g.applyMatrix4(head.matrixWorld.clone().invert());
    const m = new T.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.name = 'ElfEar';
    head.add(m); U.elfEars.push(m);
  });
  if (pose) vrm.humanoid.setNormalizedPose(pose); vrm.update(0);
}
{
  // Laden: Aussehen anwenden, bevor vermessen wird
  const oShow = avkVrmShow;
  avkVrmShow = async function (figId) {
    try { if (AV.vrm) { AVK.look = avkLookGet(figId, AV.key); avkApplyLook(AV.vrm, AVK.look); } } catch (e) { avkLog('Aussehen: ' + e.message); }
    return oShow.apply(this, arguments);
  };
  // Kleidung: einzelne Stücke bleiben aus, auch wenn sie „angezogen" ist
  const oCl = avkVrmClothes;
  avkVrmClothes = function (vrm, nude) { const n = oCl.apply(this, arguments); try { if (AVK.look) avkLookCloth(vrm, AVK.look); } catch (e) { quietErr(e); } try { const om = (vrm.scene.userData.outfitMeshes || []); om.forEach(m => { m.visible = !nude; }); return n + om.length; } catch (e) { quietErr(e); } return n; };
  // Wesen: Werte aus dem Editor fließen in die Eigenheiten
  const oP = avkPersona;
  avkPersona = function (figId) {
    const P = oP.apply(this, arguments), L = AVK.look || LOOK_DEF;
    P.energy = Math.max(0.5, P.energy + 0.45 * (L.energy || 0)); P.gaze = Math.max(0.2, Math.min(0.97, P.gaze + 0.3 * (L.gaze || 0)));
    P.play = Math.max(0, Math.min(1, P.play + 0.6 * (L.play || 0))); P.gest = Math.max(0.1, P.gest + 0.5 * (L.play || 0) + 0.2 * (L.energy || 0));
    P.smile = Math.max(0, Math.min(0.8, P.smile + 0.35 * (L.smile || 0))); P.tiltAmt = Math.max(0.02, P.tiltAmt + 0.04 * (L.play || 0));
    return P;
  };
}
// ---------- Editor-Ansicht: Studio, Stand-Pose, Kamera ----------
const AVKE = { on: false, figId: null, L: null, tab: 'body', yaw: 0, zoom: 'full', t: 0, dirty: false };
function avkStudio(on) {
  const T = AV.T;
  if (on && !AVKE.studio) {
    const g = new T.Group();
    const fc = document.createElement('canvas'); fc.width = fc.height = 256; const fg = fc.getContext('2d'); const gr = fg.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, 'rgba(120,80,95,0.9)'); gr.addColorStop(0.6, 'rgba(60,35,45,0.6)'); gr.addColorStop(1, 'rgba(20,12,16,0)'); fg.fillStyle = gr; fg.fillRect(0, 0, 256, 256);
    const ft = new T.CanvasTexture(fc); ft.colorSpace = T.SRGBColorSpace;
    const floor = new T.Mesh(new T.CircleGeometry(1.6, 48), new T.MeshBasicMaterial({ map: ft, transparent: true, depthWrite: false })); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.001; g.add(floor);
    const bc = document.createElement('canvas'); bc.width = 64; bc.height = 256; const bg = bc.getContext('2d'); const g2 = bg.createLinearGradient(0, 0, 0, 256); g2.addColorStop(0, '#2b1820'); g2.addColorStop(0.7, '#1a0f14'); g2.addColorStop(1, '#120a0d'); bg.fillStyle = g2; bg.fillRect(0, 0, 64, 256);
    const bt = new T.CanvasTexture(bc); bt.colorSpace = T.SRGBColorSpace;
    const back = new T.Mesh(new T.CylinderGeometry(4, 4, 6, 40, 1, true), new T.MeshBasicMaterial({ map: bt, side: T.BackSide })); back.position.y = 2.5; g.add(back);
    const key = new T.DirectionalLight(0xfff0e6, 2.1); key.position.set(1.2, 2.4, 2.2); g.add(key); g.add(key.target);
    const fill = new T.DirectionalLight(0xd6e2ff, 0.7); fill.position.set(-2, 1.2, 1.5); g.add(fill); g.add(fill.target);
    const rim = new T.DirectionalLight(0xff9fc0, 1.3); rim.position.set(-0.6, 2, -2.2); g.add(rim); g.add(rim.target);
    g.add(new T.HemisphereLight(0xfff2f4, 0x40252e, 1.1));
    AV.scene.add(g); AVKE.studio = g;
  }
  if (AVKE.studio) AVKE.studio.visible = on;
  if (!on && AV.vrm) AV.vrm.scene.visible = true;
  if (AVK.room && AVK.room.R) AVK.room.R.visible = !on;
  if (AVK.pano) AVK.pano.visible = !on;
  if (AVK.me && AVK.me.B) AVK.me.B.root.visible = !on;
  if (AVK.pen) AVK.pen.visible = !on;
  if (AVK.whip) AVK.whip.g.visible = false;
  if (AVK.bottle) { AVK.bottle.g.visible = false; AVK.bottle.stream.visible = false; }
  if (AVK.camFill) AVK.camFill.visible = !on;
  AV.scene.fog = on ? null : AV.scene.fog;
  if (on) AV.scene.background = new T.Color(0x1a0f14);
  const vg = document.getElementById('avkVignette'); if (vg) vg.style.display = on ? 'none' : '';
}
function avkEditFrame(dt, t) {
  const T = AV.T, vrm = AV.vrm; if (!vrm) return;
  const showMe = AVKE.tab === 'me' && AVK.me && AVK.me.B;
  vrm.scene.visible = !showMe;
  if (AVK.me && AVK.me.B) AVK.me.B.root.visible = !!showMe;
  if (AVK.me && AVK.me.hair && AVK.me.hair.group) AVK.me.hair.group.visible = !!showMe;
  if (AVK.pen) AVK.pen.visible = !!showMe;
  if (showMe) { avkEditMeFrame(dt); return; }
  const V = (x, y, z) => new T.Vector3(x, y, z), B = n => vrm.humanoid.getNormalizedBoneNode(n);
  const k0 = (vrm.meta && vrm.meta.metaVersion === '0') ? -1 : 1;
  const R = (n, x, y, z) => { const b = B(n); if (b) b.rotation.set(x * k0, y, z * k0); };
  AVKE.t += dt; const tt = AVKE.t, L = AVKE.L || LOOK_DEF;
  const P = AVKE.P || (AVKE.P = avkPersona(AVKE.figId));
  vrm.humanoid.resetNormalizedPose();
  // lockerer Stand: Gewicht auf einem Bein, Arme hängen, leichtes Wiegen und Atmen
  const sw = Math.sin(tt * 0.5 * (0.8 + 0.3 * P.energy)), br = Math.sin(tt * 1.6);
  R('hips', 0, 0.06 * Math.sin(tt * 0.23), 0.045 + 0.012 * sw);
  R('spine', 0.02, -0.03 * Math.sin(tt * 0.23), -0.04 - 0.01 * sw);
  R('chest', 0.01 + 0.012 * br, 0, -0.01);
  if (B('upperChest')) R('upperChest', 0.008 * br, 0, 0);
  R('leftUpperLeg', 0, 0, 0.05); R('rightUpperLeg', -0.08, 0, -0.08); R('rightLowerLeg', 0.16, 0, 0); R('rightFoot', -0.06, 0, 0);
  R('leftUpperArm', 0.05, 0.1, -1.3 - 0.02 * br); R('rightUpperArm', 0.05, -0.1, 1.3 + 0.02 * br);
  R('leftLowerArm', 0, -0.32, 0); R('rightLowerArm', 0, 0.32, 0);
  R('leftHand', 0, 0, -0.12); R('rightHand', 0, 0, 0.12);
  ['Index', 'Middle', 'Ring', 'Little'].forEach((f, i) => ['Proximal', 'Intermediate', 'Distal'].forEach((s, j) => { R('left' + f + s, 0, 0, -(0.18 + i * 0.05) * [1, 1.2, 0.8][j]); R('right' + f + s, 0, 0, (0.18 + i * 0.05) * [1, 1.2, 0.8][j]); }));
  const tilt = P.tiltSide * P.tiltAmt * (0.5 + 0.5 * Math.sin(tt * 0.31));
  R('neck', 0, 0.04 * Math.sin(tt * 0.37), tilt * 0.4); R('head', -0.03 + 0.02 * Math.sin(tt * 0.5), 0.05 * Math.sin(tt * 0.29), tilt * 0.6);
  vrm.scene.rotation.y = (vrm.scene.userData.yaw0 === undefined ? (vrm.scene.userData.yaw0 = vrm.scene.rotation.y) : vrm.scene.userData.yaw0) + AVKE.yaw;
  vrm.scene.position.set(0, 0, 0); vrm.scene.updateMatrixWorld(true);
  let low = Infinity; ['leftFoot', 'rightFoot', 'leftToes', 'rightToes'].forEach(n => { const b = B(n); if (b) low = Math.min(low, b.getWorldPosition(V()).y); });
  vrm.scene.position.y = -(isFinite(low) ? low : 0) + 0.035; vrm.scene.updateMatrixWorld(true);
  // Gesicht
  const em = vrm.expressionManager;
  if (em) {
    AVKE.blinkAt = AVKE.blinkAt || tt + 2; let bl = 0; if (tt > AVKE.blinkAt) { const u = tt - AVKE.blinkAt; bl = u < 0.07 ? u / 0.07 : u < 0.17 ? 1 - (u - 0.07) / 0.1 : 0; if (u > 0.17) AVKE.blinkAt = tt + P.blink * (0.5 + Math.random()); }
    const set = (n, x) => { try { em.setValue(n, Math.max(0, Math.min(1, x))); } catch (e) { quietErr(e); } };
    set('blink', bl); set('happy', P.smile + 0.08 * Math.sin(tt * 0.4)); set('relaxed', 0.25); ['aa', 'oh', 'ih', 'ee', 'ou', 'surprised', 'angry', 'blinkLeft'].forEach(n => set(n, 0));
  }
  // Kamera
  const head = B('head').getWorldPosition(V()), hips = B('hips').getWorldPosition(V()), chest = B('chest').getWorldPosition(V());
  const H = head.y + 0.12;
  let at, dist;
  if (AVKE.zoom === 'face') { at = head.clone().add(V(0, 0.02, 0)); dist = 0.6; }
  else if (AVKE.zoom === 'body') { at = chest.clone().lerp(hips, 0.5); dist = 1.15; }
  else { at = V(0, H * 0.52, 0); dist = H * 1.75 + 0.3; }
  AVKE.cam = AVKE.cam ? AVKE.cam.lerp(at, Math.min(1, dt * 4)) : at.clone();
  AVKE.dist = AVKE.dist ? AVKE.dist + (dist - AVKE.dist) * Math.min(1, dt * 4) : dist;
  const cam = AV.camera; cam.fov = 35; cam.near = 0.05; cam.updateProjectionMatrix();
  cam.position.copy(AVKE.cam).add(V(0, AVKE.zoom === 'full' ? 0.15 : 0.03, AVKE.dist)); cam.lookAt(AVKE.cam);
  if (AV.look) AV.look.position.copy(cam.position);
  vrm.update(dt);
}
// ---------- Editor-Oberfläche ----------
function avkEdOpen(mode) {
  if (!AVK.on || !AVK.vrmMode || !AV.vrm) { avHint('Der Editor geht mit einem eigenen VRM-Modell im Zimmer'); return; }
  const meOnly = mode === 'me'; AVKE.meOnly = meOnly;
  if (meOnly) AVKE.tab = 'me'; else if (AVKE.tab === 'me') AVKE.tab = 'body';
  const v = avView(); document.getElementById('avkEd')?.remove();
  AVKE.on = true; AVKE.figId = AV.figId; AVKE.key = AV.key; AVKE.t = 0; AVKE.yaw = 0; AVKE.zoom = 'full'; AVKE.cam = null; AVKE.dist = null; AVKE.P = null; AVKE.dirty = false;
  AVKE.L = avkLookGet(AVKE.figId, AVKE.key);
  AVK.look = AVKE.L;
  avkStudio(true);
  const f = getFigure(AVKE.figId), fv = f && latestVersion(f), name = fv ? fv.name.split(' ')[0] : 'Figur';
  const ed = document.createElement('div'); ed.id = 'avkEd';
  ed.style.cssText = 'position:absolute; left:0; right:0; bottom:0; height:50%; z-index:5; background:rgba(16,10,13,0.94); border-top-left-radius:20px; border-top-right-radius:20px; display:flex; flex-direction:column; color:#fff; touch-action:pan-y;';
  ed.innerHTML = `<div style="display:flex; align-items:center; gap:8px; padding:10px 14px 6px;">
      <b style="flex:1; font-size:16px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${meOnly ? '🙋 Dich formen' : '✏️ ' + esc(name) + ' formen'}</b>
      <button type="button" class="btn-secondary" data-ed="anime" style="width:auto; padding:6px 10px; font-size:12.5px;" title="Anime aus ihrem Bild ableiten">🪄</button>
      <button type="button" class="btn-secondary" data-ed="phantom" style="width:auto; padding:6px 10px; font-size:12.5px;" title="Aus ihrem Phantombild">🧩</button>
      <button type="button" class="btn-secondary" data-ed="random" style="width:auto; padding:6px 10px; font-size:12.5px;" title="Zufällig">🎲</button>
      <button type="button" class="btn-secondary" data-ed="reset" style="width:auto; padding:6px 10px; font-size:12.5px;" title="Zurück zum Modell">↺</button>
      <button type="button" class="btn-primary" data-ed="done" style="width:auto; padding:6px 14px; font-size:13.5px;">Fertig</button>
    </div>
    <div id="avkEdTabs" style="display:flex; gap:6px; padding:0 14px 8px; overflow-x:auto;"></div>
    <div id="avkEdBody" style="flex:1; overflow-y:auto; padding:2px 16px 18px; -webkit-overflow-scrolling:touch;"></div>`;
  v.appendChild(ed);
  // Zoom-Knöpfe oben
  const zb = document.createElement('div'); zb.id = 'avkEdZoom';
  zb.style.cssText = 'position:absolute; left:50%; transform:translateX(-50%); top:calc(env(safe-area-inset-top, 0px) + 66px); display:flex; gap:6px; z-index:5;';
  [['full', 'Ganz'], ['body', 'Körper'], ['face', 'Gesicht']].forEach(([k, l]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-secondary'; b.dataset.z = k; b.textContent = l; b.style.cssText = 'width:auto; padding:6px 12px; font-size:12.5px; background:rgba(20,14,17,0.7);'; b.onclick = () => { AVKE.zoom = k; paintZ(); }; zb.appendChild(b); });
  const paintZ = () => zb.querySelectorAll('button').forEach(b => { b.style.background = b.dataset.z === AVKE.zoom ? 'rgba(160,60,90,0.85)' : 'rgba(20,14,17,0.7)'; });
  v.appendChild(zb); paintZ();
  v.classList.add('avkEditing');
  const TABS = meOnly ? [['me', 'Dein Körper']] : [['body', 'Körper'], ['color', 'Farben'], ['cloth', 'Kleidung'], ['soul', 'Wesen']];
  if (meOnly) ['anime', 'phantom', 'random', 'reset'].forEach(k => { const x = ed.querySelector(`[data-ed=${k}]`); if (x) x.style.display = 'none'; });
  const tabs = ed.querySelector('#avkEdTabs');
  TABS.forEach(([k, l]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-secondary'; b.dataset.t = k; b.textContent = l; b.style.cssText = 'width:auto; padding:6px 14px; font-size:13.5px; flex:0 0 auto;'; b.onclick = () => { AVKE.tab = k; AVKE.cam = null; AVKE.dist = null; render(); }; tabs.appendChild(b); });
  let tmrC = 0, tmrS = 0;
  const changed = parts => {
    AVKE.L.auto = false; AVKE.dirty = true;
    if (parts.bones) avkApplyLook(AV.vrm, AVKE.L, { bones: true });
    if (parts.cloth) { avkVrmClothes(AV.vrm, avkVrmNude(AV.key, {})); }
    if (parts.colors) { clearTimeout(tmrC); tmrC = setTimeout(() => avkApplyLook(AV.vrm, AVKE.L, { colors: true }), 180); }
    if (parts.soul) AVKE.P = null;
    if (parts.elf) { clearTimeout(AVKE.tmrE); AVKE.tmrE = setTimeout(() => avkApplyLook(AV.vrm, AVKE.L, { elf: true }), 150); }
    clearTimeout(tmrS); tmrS = setTimeout(() => avkLookSet(AVKE.figId, AVKE.key, AVKE.L), 400);
  };
  const slider = (k, label, min, max, step, fmt, part) => {
    const w = document.createElement('label'); w.style.cssText = 'display:block; font-size:13px; margin-top:10px;';
    const val = () => fmt ? fmt(AVKE.L[k]) : '';
    w.innerHTML = `<span style="display:flex; justify-content:space-between;"><span>${label}</span><span class="v" style="color:rgba(255,255,255,0.6);">${val()}</span></span><input type="range" min="${min}" max="${max}" step="${step}" value="${AVKE.L[k]}" style="width:100%;">`;
    const inp = w.querySelector('input'); inp.oninput = () => { AVKE.L[k] = +inp.value; w.querySelector('.v').textContent = val(); changed({ [part]: true }); };
    return w;
  };
  const pct = x => (x >= 1 ? '+' : '') + Math.round((x - 1) * 100) + ' %';
  const sign = x => (x > 0 ? '+' : '') + Math.round(x * 100);
  const swatches = (list, onPick) => { const r = document.createElement('div'); r.style.cssText = 'display:flex; gap:8px; flex-wrap:wrap; margin-top:8px;'; list.forEach(([lbl, col, vals]) => { const b = document.createElement('button'); b.type = 'button'; b.title = lbl; b.setAttribute('aria-label', lbl); b.style.cssText = `width:34px; height:34px; border-radius:50%; border:2px solid rgba(255,255,255,0.35); background:${col}; padding:0; flex:0 0 34px;`; b.onclick = () => { Object.assign(AVKE.L, vals); onPick(); render(); }; r.appendChild(b); }); return r; };
  const head = t => { const h = document.createElement('h3'); h.textContent = t; h.style.cssText = 'font-size:14px; margin:14px 0 2px; color:var(--gold, #d9ad62);'; return h; };
  const hint = t => { const p = document.createElement('p'); p.className = 'hint'; p.textContent = t; p.style.margin = '6px 0 0'; return p; };
  function render() {
    tabs.querySelectorAll('button').forEach(b => { b.style.background = b.dataset.t === AVKE.tab ? 'rgba(160,60,90,0.85)' : ''; });
    const body = ed.querySelector('#avkEdBody'); body.innerHTML = '';
    if (AVKE.L.auto && AVKE.tab !== 'me') body.appendChild(hint('Gerade automatisch aus ihrem Phantombild. Sobald du etwas änderst, gilt deine Einstellung.'));
    if (AVKE.tab === 'body') {
      body.appendChild(slider('height', 'Größe', 0.9, 1.12, 0.005, pct, 'bones'));
      body.appendChild(slider('head', 'Kopf (kleiner wirkt erwachsener)', 0.82, 1.08, 0.005, pct, 'bones'));
      body.appendChild(slider('elf', 'Elfenohren', 0, 1, 0.05, x => Math.round(x * 100) + ' %', 'elf'));
      body.appendChild(slider('bust', AV.vrm.scene.userData.lookHasBust === false ? 'Brust (Modell ohne Brustknochen - nur leicht)' : 'Brust', 0.65, 1.7, 0.01, pct, 'bones'));
      body.appendChild(slider('shoulder', 'Schultern', 0.88, 1.15, 0.005, pct, 'bones'));
      body.appendChild(slider('waist', 'Taille', 0.82, 1.18, 0.005, pct, 'bones'));
      body.appendChild(slider('hips', 'Hüfte', 0.88, 1.25, 0.005, pct, 'bones'));
      body.appendChild(slider('butt', 'Po / Becken', 0.88, 1.3, 0.005, pct, 'bones'));
      body.appendChild(slider('thigh', 'Oberschenkel', 0.85, 1.3, 0.005, pct, 'bones'));
      body.appendChild(slider('calf', 'Waden', 0.85, 1.25, 0.005, pct, 'bones'));
      body.appendChild(slider('arm', 'Arme', 0.85, 1.25, 0.005, pct, 'bones'));
      body.appendChild(hint('Formen gelten für Rundungen und Umfang. Längen (Beine, Arme) bleiben, damit Hände und Stellungen genau passen.'));
    } else if (AVKE.tab === 'color') {
      body.appendChild(head('Haut'));
      body.appendChild(swatches([['sehr hell', '#ffe6db', { tone: 0.02, toneAmt: 0.9, skinWarm: -0.1 }], ['hell', '#fad6c2', { tone: 0.2, toneAmt: 0.9, skinWarm: 0 }], ['oliv', '#dbad87', { tone: 0.42, toneAmt: 0.9, skinWarm: 0.2 }], ['gebräunt', '#c78f66', { tone: 0.58, toneAmt: 0.9, skinWarm: 0.2 }], ['braun', '#8c5c3d', { tone: 0.8, toneAmt: 0.9, skinWarm: 0.1 }], ['dunkel', '#5c3b29', { tone: 0.97, toneAmt: 0.9, skinWarm: 0 }], ['Original', 'conic-gradient(#ffe6db,#c78f66,#5c3b29,#ffe6db)', { toneAmt: 0, skinWarm: 0 }]], () => changed({ colors: true })));
      body.appendChild(slider('tone', 'Hautton (hell ↔ dunkel)', 0, 1, 0.01, x => Math.round(x * 100), 'colors'));
      body.appendChild(slider('toneAmt', 'Stärke (0 = Original)', 0, 1, 0.01, x => Math.round(x * 100) + ' %', 'colors'));
      body.appendChild(slider('skinWarm', 'Wärme (rosig ↔ golden)', -0.4, 0.5, 0.01, sign, 'colors'));
      body.appendChild(head('Haare'));
      body.appendChild(swatches([['platinblond', '#efe6cf', { hairHue: 48, hairSat: 0.2, hairLight: 0.42, hairAmt: 0.9 }], ['goldblond', '#e2b65c', { hairHue: 43, hairSat: 0.65, hairLight: 0.25, hairAmt: 0.9 }], ['hellbraun', '#9a6b43', { hairHue: 30, hairSat: 0.42, hairLight: -0.08, hairAmt: 0.9 }], ['kastanie', '#6b3a22', { hairHue: 20, hairSat: 0.55, hairLight: -0.2, hairAmt: 0.9 }], ['schwarz', '#1d1a1c', { hairHue: 220, hairSat: 0.12, hairLight: -0.55, hairAmt: 0.95 }], ['kupfer', '#a8502c', { hairHue: 14, hairSat: 0.7, hairLight: -0.1, hairAmt: 0.9 }], ['feuerrot', '#c22a1c', { hairHue: 4, hairSat: 0.8, hairLight: -0.02, hairAmt: 0.9 }], ['silber', '#c9cbd2', { hairHue: 220, hairSat: 0.06, hairLight: 0.3, hairAmt: 0.95 }], ['rosa', '#e79ab8', { hairHue: 330, hairSat: 0.55, hairLight: 0.15, hairAmt: 0.9 }], ['lila', '#7d4ca8', { hairHue: 275, hairSat: 0.5, hairLight: -0.05, hairAmt: 0.9 }], ['Original', 'conic-gradient(red,yellow,lime,cyan,blue,magenta,red)', { hairAmt: 0 }]], () => changed({ colors: true })));
      body.appendChild(slider('hairHue', 'Farbton', 0, 360, 1, x => Math.round(x) + '°', 'colors'));
      body.appendChild(slider('hairSat', 'Sättigung', 0, 1, 0.01, x => Math.round(x * 100) + ' %', 'colors'));
      body.appendChild(slider('hairLight', 'Helligkeit', -0.6, 0.5, 0.01, sign, 'colors'));
      body.appendChild(slider('hairAmt', 'Stärke (0 = Original)', 0, 1, 0.01, x => Math.round(x * 100) + ' %', 'colors'));
      body.appendChild(head('Augen'));
      body.appendChild(swatches([['blau', '#3d7bd6', { eyeHue: 212, eyeSat: 0.65, eyeAmt: 0.85 }], ['graublau', '#7f97ad', { eyeHue: 205, eyeSat: 0.3, eyeAmt: 0.85 }], ['grün', '#3e9a55', { eyeHue: 125, eyeSat: 0.55, eyeAmt: 0.85 }], ['haselnuss', '#9a7a3a', { eyeHue: 40, eyeSat: 0.5, eyeAmt: 0.85 }], ['braun', '#6b4428', { eyeHue: 25, eyeSat: 0.6, eyeAmt: 0.85 }], ['violett', '#8b4fc4', { eyeHue: 278, eyeSat: 0.6, eyeAmt: 0.85 }], ['rot', '#c0283c', { eyeHue: 352, eyeSat: 0.7, eyeAmt: 0.85 }], ['Original', 'conic-gradient(red,yellow,lime,cyan,blue,magenta,red)', { eyeAmt: 0 }]], () => changed({ colors: true })));
      body.appendChild(slider('eyeAmt', 'Stärke (0 = Original)', 0, 1, 0.01, x => Math.round(x * 100) + ' %', 'colors'));
      body.appendChild(hint('Umgefärbt wird die Textur des Modells - Schattierung und Zeichnung bleiben erhalten.'));
      // ---------- eigene Texturen (VRoid-Modelle) ----------
      body.appendChild(head('Eigene Haut-Texturen'));
      body.appendChild(hint('Für VRoid-Modelle: PNG-Ebenen (z. B. Körper- oder Gesichtstexturen, Details) werden über die Haut gelegt; eine Normal-Map gibt der Haut mehr Form. Die Bilder bleiben nur auf diesem Gerät.'));
      AVKE.L.layers = AVKE.L.layers || [];
      const reapply = () => { AVKE.L.auto = false; AVKE.dirty = true; avkLayersLoad(AVKE.L).then(() => { avkApplyLook(AV.vrm, AVKE.L, { colors: true }); avkLookSet(AVKE.figId, AVKE.key, AVKE.L); }); };
      const addRow = document.createElement('div'); addRow.className = 'btn-row'; addRow.style.cssText = 'margin-top:8px; flex-wrap:wrap; gap:6px;';
      addRow.innerHTML = `<button type="button" class="btn-secondary" data-l="body" style="width:auto; padding:6px 10px; font-size:12.5px;">＋ Körper-Ebene</button><button type="button" class="btn-secondary" data-l="face" style="width:auto; padding:6px 10px; font-size:12.5px;">＋ Gesichts-Ebene</button><button type="button" class="btn-secondary" data-l="normal" style="width:auto; padding:6px 10px; font-size:12.5px;">＋ Normal-Map</button>`;
      addRow.querySelectorAll('button').forEach(bt => bt.onclick = () => { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/png,image/jpeg,image/webp'; inp.multiple = bt.dataset.l !== 'normal'; inp.onchange = async () => { for (const f of inp.files || []) { try { const id = await avkLayerAdd(f); if (bt.dataset.l === 'normal') AVKE.L.normal = { id, k: 1, name: f.name }; else AVKE.L.layers.push({ id, name: f.name, target: bt.dataset.l, op: 1 }); } catch (e) { alert('Bild ging nicht: ' + e.message); } } reapply(); render(); }; inp.click(); });
      body.appendChild(addRow);
      AVKE.L.layers.forEach((x, i) => {
        const row = document.createElement('div'); row.style.cssText = 'display:flex; gap:8px; align-items:center; margin-top:8px; font-size:12.5px; flex-wrap:wrap;';
        row.innerHTML = `<label style="display:flex; gap:6px; align-items:center; flex:1 1 140px; min-width:0;"><input type="checkbox" ${x.on !== false ? 'checked' : ''}><span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${x.target === 'face' ? '🙂' : '🧍'} ${esc(x.name || 'Ebene')}</span></label><input type="range" min="0.1" max="1" step="0.05" value="${x.op === undefined ? 1 : x.op}" style="flex:1 1 90px;"><button type="button" class="btn-secondary" style="width:auto; padding:4px 8px;">✕</button>`;
        row.querySelector('input[type=checkbox]').onchange = e => { x.on = e.target.checked; reapply(); };
        row.querySelector('input[type=range]').onchange = e => { x.op = +e.target.value; reapply(); };
        row.querySelector('button').onclick = () => { AVKE.L.layers.splice(i, 1); reapply(); render(); };
        body.appendChild(row);
      });
      if (AVKE.L.normal) {
        const row = document.createElement('div'); row.style.cssText = 'display:flex; gap:8px; align-items:center; margin-top:8px; font-size:12.5px;';
        row.innerHTML = `<label style="display:flex; gap:6px; align-items:center; flex:1;"><input type="checkbox" ${AVKE.L.normal.on !== false ? 'checked' : ''}> Normal-Map: ${esc(AVKE.L.normal.name || '')}</label><input type="range" min="0.2" max="2" step="0.1" value="${AVKE.L.normal.k || 1}" style="flex:1;"><button type="button" class="btn-secondary" style="width:auto; padding:4px 8px;">✕</button>`;
        row.querySelector('input[type=checkbox]').onchange = e => { AVKE.L.normal.on = e.target.checked; reapply(); };
        row.querySelector('input[type=range]').onchange = e => { AVKE.L.normal.k = +e.target.value; reapply(); };
        row.querySelector('button').onclick = () => { AVKE.L.normal = null; reapply(); render(); };
        body.appendChild(row);
      }
    } else if (AVKE.tab === 'cloth') {
      const list = avkClothList(AV.vrm), lic = AVK.lic;
      if (!list.size) body.appendChild(hint('Dieses Modell hat keine abnehmbare Kleidung (sie ist in die Haut gemalt).'));
      else {
        const nude = avkVrmNude(AV.key, {});
        const all = document.createElement('div'); all.className = 'btn-row'; all.style.marginTop = '8px';
        all.innerHTML = `<button type="button" class="btn-secondary" data-a="on">Alles an</button><button type="button" class="btn-secondary" data-a="off" ${lic ? 'disabled' : ''}>Alles aus</button>`;
        all.querySelector('[data-a=on]').onclick = () => { avkSetNude(AV.key, false); AVKE.L.cloth = {}; AVKE.L.ownClothOff = false; changed({ cloth: true }); render(); };
        all.querySelector('[data-a=off]').onclick = () => { avkSetNude(AV.key, true); changed({ cloth: true }); render(); };
        body.appendChild(all);
        if (nude) body.appendChild(hint('Gerade ganz ausgezogen (👙). „Alles an" zieht sie wieder an, danach kannst du einzelne Stücke weglassen.'));
        list.forEach((meshes, n) => {
          const on = !nude && !avkClothHidden(AVKE.L, n);
          const w = document.createElement('label'); w.style.cssText = 'display:flex; gap:10px; align-items:center; font-size:13.5px; margin-top:8px;';
          w.innerHTML = `<input type="checkbox" ${on ? 'checked' : ''} ${nude || (lic && on) ? 'disabled' : ''}> ${esc(n)}`;
          w.querySelector('input').onchange = e => { AVKE.L.cloth[n] = e.target.checked; if (e.target.checked && !AVKE.L.ownClothOff && !/^Accessoire/.test(n)) delete AVKE.L.cloth[n]; changed({ cloth: true }); };
          body.appendChild(w);
        });
        if (lic) body.appendChild(hint('Die Lizenz dieses Modells erlaubt keine sexuelle Darstellung - es bleibt angezogen.'));
        if (AVK.intact === false) body.appendChild(hint('Achtung: Unter der Kleidung fehlen bei diesem Modell Teile des Körpers.'));
      }
      // ---------- eigene Kleidung entwerfen ----------
      body.appendChild(head('Eigene Kleidung entwerfen'));
      body.appendChild(hint('Liegt eng am Körper und bewegt sich mit. Farbe, Muster und Durchsichtigkeit je Stück.'));
      AVKE.L.outfit = AVKE.L.outfit || [];
      const ofChanged = () => { AVKE.L.auto = false; AVKE.dirty = true; clearTimeout(AVKE.tmrO); AVKE.tmrO = setTimeout(() => { avkApplyLook(AV.vrm, AVKE.L, { outfit: true }); avkLookSet(AVKE.figId, AVKE.key, AVKE.L); }, 200); };
      const presets = document.createElement('div'); presets.className = 'btn-row'; presets.style.cssText = 'margin-top:8px; flex-wrap:wrap; gap:6px;';
      const PRE = { 'Spitze schwarz': [['bra', '#141414', 'lace'], ['panties', '#141414', 'lace'], ['stockings', '#121212', 'net']], 'Weiß unschuldig': [['bra', '#f4f1ee', 'lace'], ['panties', '#f4f1ee', 'lace'], ['stockings', '#f4f1ee', 'plain', 0.6]], 'Rot Satin': [['bodysuit', '#8a0f22', 'satin'], ['choker', '#8a0f22']], 'Bluse & Rock': [['top', '#f2f2f2', 'plain'], ['skirt', '#2a2f4a', 'plain'], ['stockings', '#151515', 'plain', 0.75]], 'Elfe': [['top', '#2f5a34', 'satin'], ['skirt', '#3a6b3f', 'satin', 1, 0.34], ['gloves', '#c9a54a', 'satin']], 'Nichts': [] };
      Object.keys(PRE).forEach(k => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-secondary'; b.style.cssText = 'width:auto; padding:6px 10px; font-size:12.5px;'; b.textContent = k; b.onclick = () => { AVKE.L.outfit = PRE[k].map(([t, c, p, o, len]) => ({ t, c, p: p || 'plain', o: o === undefined ? 1 : o, len })); ofChanged(); render(); }; presets.appendChild(b); });
      body.appendChild(presets);
      AVK_GARMENTS.forEach(([t, label]) => {
        const cur = AVKE.L.outfit.find(x => x.t === t);
        const row = document.createElement('div'); row.style.cssText = 'display:flex; gap:8px; align-items:center; margin-top:8px; font-size:13px; flex-wrap:wrap;';
        row.innerHTML = `<label style="display:flex; gap:8px; align-items:center; min-width:120px;"><input type="checkbox" ${cur ? 'checked' : ''}> ${label}</label>
          <input type="color" value="${cur ? cur.c : '#1a1a1a'}" style="width:38px; height:28px; padding:0; border:0; background:none;">
          <select style="width:auto; padding:4px; font-size:12.5px;">${AVK_PATTERNS.map(([k, l]) => `<option value="${k}" ${cur && cur.p === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
          <input type="range" min="0.3" max="1" step="0.05" value="${cur && cur.o !== undefined ? cur.o : 1}" title="Deckkraft" style="flex:1; min-width:70px;">`;
        const [cb, col, sel, op] = [row.querySelector('input[type=checkbox]'), row.querySelector('input[type=color]'), row.querySelector('select'), row.querySelector('input[type=range]')];
        const upd = () => { AVKE.L.outfit = AVKE.L.outfit.filter(x => x.t !== t); if (cb.checked) AVKE.L.outfit.push({ t, c: col.value, p: sel.value, o: +op.value, len: t === 'skirt' ? (cur && cur.len) || 0.28 : undefined }); ofChanged(); };
        cb.onchange = upd; col.oninput = () => { if (!cb.checked) cb.checked = true; upd(); }; sel.onchange = () => { if (!cb.checked) cb.checked = true; upd(); }; op.oninput = () => { if (cb.checked) upd(); };
        body.appendChild(row);
      });
    } else if (AVKE.tab === 'me') {
      const spec = avkMeSpec(), pp = spec.params, ps = avkPenisSpec();
      if (!AVK.me && !AVKE.meBusy) { AVKE.meBusy = true; avkEdMeRebuild().finally(() => { AVKE.meBusy = false; }); }
      const meSl = (k, label, min, max, step, val, fmt, apply) => { const w = document.createElement('label'); w.style.cssText = 'display:block; font-size:13px; margin-top:10px;'; w.innerHTML = `<span style="display:flex; justify-content:space-between;"><span>${label}</span><span class="v" style="color:rgba(255,255,255,0.6);">${fmt(val)}</span></span><input type="range" min="${min}" max="${max}" step="${step}" value="${val}" style="width:100%;">`; const inp = w.querySelector('input'); inp.oninput = () => { w.querySelector('.v').textContent = fmt(+inp.value); apply(+inp.value); }; return w; };
      const meChanged = () => { AVKE.dirty = true; clearTimeout(AVKE.meT); AVKE.meT = setTimeout(avkEdMeRebuild, 450); };
      { const gb = document.createElement('button'); gb.type = 'button'; gb.className = 'btn-primary'; gb.style.cssText = 'width:100%; margin-top:6px; padding:9px 12px; font-size:14px;'; gb.textContent = '🪄 Gestalte mich (aus meinem Profilbild)';
        gb.onclick = async () => { gb.disabled = true; gb.textContent = '🪄 Ich schaue mir dein Bild an …'; try { const r = await avkMeFromImage(); avHint(r); await avkEdMeRebuild(); avkEdOpen('me'); } catch (e) { alert('Gestalten ging nicht: ' + e.message); gb.disabled = false; gb.textContent = '🪄 Gestalte mich (aus meinem Profilbild)'; } };
        body.appendChild(gb); }
      body.appendChild(hint('Dein Körper - gilt für alle Figuren. Größe in cm, Figur und Muskeln wirken nach etwa einer halben Sekunde.'));
      body.appendChild(meSl('weight', 'Figur (schlank ↔ kräftig)', -1, 1, 0.02, pp.weight || 0, sign, v => { avkSetOverride('__me', 'params', 'weight', v); meChanged(); }));
      body.appendChild(meSl('muscle', 'Muskeln', -0.2, 1, 0.02, pp.muscle || 0, x => Math.round(x * 100), v => { avkSetOverride('__me', 'params', 'muscle', v); meChanged(); }));
      body.appendChild(meSl('height', 'Größe', -1, 1, 0.02, pp.height || 0, x => Math.round(177 + x * 20) + ' cm', v => { avkSetOverride('__me', 'params', 'height', v); meChanged(); }));
      body.appendChild(meSl('older', 'Alter (jünger ↔ reifer)', 0.04, 0.7, 0.01, pp.older || 0.2, x => Math.round(25 + x * 65) + ' J.', v => { avkSetOverride('__me', 'params', 'older', v); meChanged(); }));
      body.appendChild(head('Haut'));
      body.appendChild(swatches(Object.values(AVK_SKIN).map((c, i) => [['Sehr hell', 'Hell', 'Oliv', 'Gebräunt', 'Braun', 'Dunkel'][i], c, {}]), () => {}));
      body.lastChild.querySelectorAll('button').forEach((b, i) => { const c = Object.values(AVK_SKIN)[i]; b.onclick = () => { avkSetOverride('__me', 'look', 'skin', c); avkSetOverride('__me', 'look', 'nipples', i >= 4 ? '#3e2218' : '#a8705e'); meChanged(); }; });
      body.appendChild(head('Haare'));
      body.appendChild(swatches(Object.values(AVK_HAIR).map((c, i) => [['Platinblond', 'Goldblond', 'Dunkelblond', 'Hellbraun', 'Kastanie', 'Schwarz', 'Rotbraun', 'Rot', 'Grau'][i], c, {}]).concat([['Glatze', 'radial-gradient(#d8b9a2,#a07a62)', {}]]), () => {}));
      body.lastChild.querySelectorAll('button').forEach((b, i) => { const c = Object.values(AVK_HAIR)[i]; b.onclick = () => { if (c) { avkSetOverride('__me', 'hair', 'color', c); avkSetOverride('__me', 'hair', 'bald', false); } else avkSetOverride('__me', 'hair', 'bald', true); meChanged(); }; });
      body.appendChild(head('Penis'));
      const penSet = (k, v) => { let o = {}; try { o = JSON.parse(localStorage.getItem('companion_pen3d') || '{}'); } catch (e) { quietErr(e); } o[k] = v; safeSet('companion_pen3d', JSON.stringify(o)); AVKE.dirty = true; clearTimeout(AVKE.penT); AVKE.penT = setTimeout(avkEdPenRebuild, 250); };
      body.appendChild(meSl('plen', 'Länge', 0.09, 0.24, 0.005, ps.length, x => (x * 100).toFixed(1) + ' cm', v => penSet('length', v)));
      body.appendChild(meSl('pgir', 'Umfang', 0.09, 0.17, 0.005, ps.girth, x => (x * 100).toFixed(1) + ' cm', v => penSet('girth', v)));
      body.appendChild(meSl('pcur', 'Krümmung (nach unten ↔ oben)', -0.1, 0.15, 0.005, ps.curve, x => Math.round(x * 100), v => penSet('curve', v)));
      const cc = document.createElement('label'); cc.style.cssText = 'display:flex; gap:10px; align-items:center; font-size:13.5px; margin-top:10px;';
      cc.innerHTML = `<input type="checkbox" ${ps.circ ? 'checked' : ''}> Beschnitten`; cc.querySelector('input').onchange = e => penSet('circ', e.target.checked); body.appendChild(cc);
    } else {
      { const P0 = avkPersona(AVKE.figId), pc = x => Math.round(x * 100) + ' %', lv = (x, a, m, b2) => x < 0.34 ? a : x < 0.67 ? m : b2;
        const nm = (getFigure(AVKE.figId) || {}).name || 'ihrer Figurenkarte';
        const box = document.createElement('div'); box.style.cssText = 'margin:8px 0 4px; padding:9px 11px; border-radius:10px; background:rgba(255,255,255,0.06); font-size:12.5px; line-height:1.45;';
        box.innerHTML = `<b>Aus der Karte von ${esc(nm)}:</b> forsch ${pc(P0.dom)} · zart ${pc(P0.soft)} · verspielt ${pc(P0.play)}<br>→ Temperament ${lv((P0.energy - 0.6) / 0.9, 'eher ruhig', 'mittel', 'lebhaft')}, Blickkontakt ${lv((P0.gaze - 0.4) / 0.5, 'eher scheu', 'mittel', 'direkt')}, Gesten ${lv((P0.gest - 0.2) / 0.8, 'wenig', 'mittel', 'viel')}, Lächeln ${lv((P0.smile) / 0.55, 'ernst', 'freundlich', 'strahlend')}.<br><span style="color:rgba(255,255,255,0.6);">Die Regler stehen in der Mitte auf diesem Wert - nach links/rechts verschiebst du davon aus. Änderst du die Karte, ändert sich auch das hier.</span>`;
        body.appendChild(box); }
      body.appendChild(slider('energy', 'Temperament (ruhig ↔ lebhaft)', -1, 1, 0.05, sign, 'soul'));
      body.appendChild(slider('gaze', 'Blickkontakt (scheu ↔ direkt)', -1, 1, 0.05, sign, 'soul'));
      body.appendChild(slider('play', 'Verspieltheit (Gesten, Zwinkern, Luftküsse)', -1, 1, 0.05, sign, 'soul'));
      body.appendChild(slider('smile', 'Lächeln (ernst ↔ strahlend)', -1, 1, 0.05, sign, 'soul'));
    }
  }
  render();
  ed.querySelector('[data-ed=done]').onclick = () => avkEdClose(true);
  ed.querySelector('[data-ed=reset]').onclick = () => { const cl = AVKE.L.cloth; AVKE.L = Object.assign({}, LOOK_DEF, { auto: false, cloth: cl }); AVK.look = AVKE.L; changed({ bones: true, colors: true, soul: true }); render(); };
  ed.querySelector('[data-ed=anime]').onclick = async () => {
    const b = ed.querySelector('[data-ed=anime]'); b.disabled = true; b.textContent = '…';
    try { const fig = AVKE.figId; await avkEdClose(true); await avkAnimeFromImage(fig, t => avHint(t)); } catch (e) { alert('Anime aus Bild ging nicht: ' + e.message); }
    b.disabled = false; b.textContent = '🪄';
  };
  ed.querySelector('[data-ed=phantom]').onclick = () => { const cl = AVKE.L.cloth; AVKE.L = Object.assign({}, LOOK_DEF, avkLookFromPhantom(AVKE.figId), { cloth: cl }); AVK.look = AVKE.L; changed({ bones: true, colors: true, soul: true }); render(); avHint('Aus ihrem Phantombild übernommen'); };
  ed.querySelector('[data-ed=random]').onclick = () => {
    const r = (a, b) => a + Math.random() * (b - a);
    const hairs = [[48, 0.2, 0.42], [43, 0.65, 0.25], [30, 0.42, -0.08], [20, 0.55, -0.2], [220, 0.12, -0.55], [14, 0.7, -0.1], [4, 0.8, -0.02], [330, 0.55, 0.15], [275, 0.5, -0.05]];
    const h = hairs[(Math.random() * hairs.length) | 0], eh = [212, 125, 40, 25, 278, 205][(Math.random() * 6) | 0];
    Object.assign(AVKE.L, { height: r(0.95, 1.08), head: r(0.86, 1), bust: r(0.8, 1.5), shoulder: r(0.95, 1.06), waist: r(0.88, 1.04), hips: r(0.98, 1.18), butt: r(0.98, 1.2), thigh: r(0.95, 1.18), calf: r(0.95, 1.1), arm: r(0.95, 1.08),
      hairHue: h[0], hairSat: h[1], hairLight: h[2], hairAmt: Math.random() < 0.8 ? 0.9 : 0, eyeHue: eh, eyeSat: 0.6, eyeAmt: Math.random() < 0.7 ? 0.85 : 0, tone: r(0, 0.85), toneAmt: Math.random() < 0.7 ? 0.9 : 0, skinWarm: r(-0.1, 0.3),
      energy: r(-0.6, 0.6), gaze: r(-0.5, 0.6), play: r(-0.5, 0.8), smile: r(-0.4, 0.7) });
    changed({ bones: true, colors: true, soul: true }); render();
  };
  // Drehen der Figur mit dem Finger
  const cv = document.getElementById('av3dCanvas');
  let d0 = null;
  AVKE.down = e => { d0 = { x: e.clientX, yaw: AVKE.yaw }; };
  AVKE.move = e => { if (d0) AVKE.yaw = d0.yaw + (e.clientX - d0.x) / 140; };
  AVKE.up = () => { d0 = null; };
  cv.addEventListener('pointerdown', AVKE.down); cv.addEventListener('pointermove', AVKE.move); ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => cv.addEventListener(n, AVKE.up));
  avHint('Mit dem Finger drehen · oben: Ganz / Körper / Gesicht');
}
async function avkEdClose(save) {
  if (!AVKE.on) return;
  AVKE.on = false;
  if (save && AVKE.L) avkLookSet(AVKE.figId, AVKE.key, AVKE.L);
  document.getElementById('avkEd')?.remove(); document.getElementById('avkEdZoom')?.remove();
  const v = avView(); v.classList.remove('avkEditing');
  const cv = document.getElementById('av3dCanvas');
  if (cv && AVKE.down) { cv.removeEventListener('pointerdown', AVKE.down); cv.removeEventListener('pointermove', AVKE.move); ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => cv.removeEventListener(n, AVKE.up)); }
  avkStudio(false);
  if (AV.vrm) { AV.vrm.scene.rotation.y = AV.vrm.scene.userData.yaw0 !== undefined ? AV.vrm.scene.userData.yaw0 : AV.vrm.scene.rotation.y; }
  // neu vermessen und ins Zimmer zurück (Hände, Mund, Stellungen passen zur neuen Form)
  avMsg('<span style="color:rgba(255,255,255,0.75);">Wird übernommen …</span>');
  try { const fig = AVKE.figId; avkUnload(); await avkVrmShow(fig); } catch (e) { avkLog('Editor: ' + e.message); }
  avMsg('');
  if (AVKE.dirty) avHint('Gespeichert - gilt für diese Figur mit diesem Modell');
}
{
  // Bild für Bild: im Editor eigene Haltung und Kamera
  const oFrame = avFrame;
  avFrame = function () {
    if (!AVKE.on || !AV.vrm) return oFrame.apply(this, arguments);
    const dt = Math.min(0.05, AV.clock.getDelta()), t = AV.clock.elapsedTime;
    try { avkEditFrame(dt, t); } catch (e) { console.warn(e); }
    AV.renderer.render(AV.scene, AV.camera);
  };
  const st = document.createElement('style');
  st.textContent = `#av3dView.avkEditing #av3dSideCol, #av3dView.avkEditing #av3dCap { display:none !important; }
    #avkEd input[type=range] { accent-color: #c0577d; }`;
  document.head.appendChild(st);
  // Knopf ✏️ in der 3D-Ansicht
  const b = document.createElement('button'); b.type = 'button'; b.id = 'av3dEdit'; b.className = 'btn-secondary';
  b.style.cssText = 'width:44px; height:44px; padding:0; flex:0 0 44px; background:rgba(20,14,17,0.6); font-size:18px;';
  b.textContent = '✏️'; b.title = 'Figur formen (Körper, Farben, Kleidung, Wesen)'; b.setAttribute('aria-label', b.title);
  b.onclick = () => avkEdOpen();
  avkSideCol().insertBefore(b, avkSideCol().firstChild);
  // eigener Knopf für dich selbst - du bist keine Eigenschaft der Figur
  const bm = document.createElement('button'); bm.type = 'button'; bm.id = 'av3dEditMe'; bm.className = 'btn-secondary';
  bm.style.cssText = b.style.cssText; bm.textContent = '🙋'; bm.title = 'Dich formen (dein Körper, gilt für alle Figuren)'; bm.setAttribute('aria-label', bm.title);
  bm.onclick = () => avkEdOpen('me');
  avkSideCol().insertBefore(bm, b.nextSibling);
  setInterval(() => { b.style.display = AVK.on && AVK.vrmMode ? '' : 'none'; bm.style.display = AVK.on && AVK.vrmMode ? '' : 'none'; }, 800);
  const oClose = avClose; avClose = function () { if (AVKE.on) { AVKE.on = false; document.getElementById('avkEd')?.remove(); document.getElementById('avkEdZoom')?.remove(); avView().classList.remove('avkEditing'); try { avkStudio(false); } catch (e) { quietErr(e); } } return oClose.apply(this, arguments); };
  // Wechsel des Modells/der Figur: alten Umfärbe-Speicher behalten, Aussehen neu
  const oUn = avkUnload; avkUnload = function () { AVK.look = null; return oUn.apply(this, arguments); };
}

// ---------- Editor: dich zeigen (Reiter „Du") ----------
function avkEditMeFrame(dt) {
  const T = AV.T, V = (x, y, z) => new T.Vector3(x, y, z), me = AVK.me;
  if (!AVKE.meH) {
    // Schritthöhe einmal ausmessen: Beine gestreckt, Füße am Boden
    me.rig(0, { pose: 'hand', base: V(0, 1.2, 0), floor: -5, hands: null });
    const f = me.B.bones['foot.L'].getWorldPosition(V());
    AVKE.meH = 1.2 - f.y + 0.06;
  }
  AVKE.t += dt;
  const base = V(0, AVKE.meH, 0);
  const kp = me.rig(dt, { pose: 'hand', base, floor: 0, hands: null, bpm: 66, arousal: 0, vv: 0 });
  // er schaut Richtung -Z: Kamera dorthin; drehen mit dem Finger
  me.B.root.rotation.y += 0; 
  const yaw = AVKE.yaw;
  if (AVK.pen) {
    const axis = V(0, 0.32, -1).normalize().applyAxisAngle(V(0, 1, 0), 0);
    const x = V(0, 1, 0).cross(axis).normalize();
    AVK.pen.position.copy(base); AVK.pen.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, axis.clone().cross(x), axis));
  }
  const H = kp && kp.eye ? kp.eye.y + 0.12 : 1.8;
  let at, dist;
  if (AVKE.zoom === 'face') { at = kp.eye.clone().add(V(0, -0.03, 0)); dist = 0.65; }
  else if (AVKE.zoom === 'body') { at = base.clone().add(V(0, -0.14, 0)); dist = 1.5; }
  else { at = V(0, H * 0.4, 0); dist = H * 2.3 + 0.3; }
  AVKE.cam = AVKE.cam ? AVKE.cam.lerp(at, Math.min(1, dt * 4)) : at.clone();
  AVKE.dist = AVKE.dist ? AVKE.dist + (dist - AVKE.dist) * Math.min(1, dt * 4) : dist;
  const cam = AV.camera; cam.fov = 35; cam.near = 0.05; cam.updateProjectionMatrix();
  const off = V(Math.sin(yaw) * AVKE.dist, AVKE.zoom === 'full' ? 0.15 : 0.03, -Math.cos(yaw) * AVKE.dist);
  cam.position.copy(AVKE.cam).add(off); cam.lookAt(AVKE.cam);
  if (me.hair && me.hair.step) me.hair.step(dt, cam.position);
}
async function avkEdMeRebuild() {
  try {
    const K = await avkKit();
    const m = await avkMeBuild(K); if (m) { AV.scene.add(m.B.root); if (m.hair && m.hair.group && !m.hair.group.parent) AV.scene.add(m.hair.group); }
    AVKE.meH = null; avkEdPenRebuild();
  } catch (e) { avkLog('Du-Editor: ' + e.message); }
}
function avkEdPenRebuild() {
  try {
    const T = AV.T; let spec = avkPenisSpec();
    if (AVK.me) { let map = null; AVK.me.B.root.traverse(x => { if (!map && x.isSkinnedMesh && x.material && x.material.map) map = x.material.map; }); if (map) { const av = avkTexAvg(map), c = new T.Color().setRGB(av[0], av[1], av[2], T.SRGBColorSpace); spec = Object.assign(spec, { skin: '#' + c.getHexString(), glans: '#' + c.clone().lerp(new T.Color('#c25a66'), 0.5).getHexString() }); } }
    const np = MH.mhPenis(T, spec); if (AVK.pen) { AV.scene.remove(AVK.pen); AVK.pen.traverse(x => { if (x.geometry) x.geometry.dispose(); if (x.material) [].concat(x.material).forEach(m => m.dispose()); }); } AVK.pen = np; AV.scene.add(np);   // alten freigeben (blieb bei jeder Änderung im Grafikspeicher)
  } catch (e) { avkLog('Penis: ' + e.message); }
}

// ---------- Kniekissen (Titten im Knien vor dir): ihre Knie liegen weich statt in der Luft ----------
// Kissen unter ihrem Po (sie liegt auf dem Rücken): hebt das Becken auf deine Höhe
function avkHipPillow(kp) {
  const T = AV.T, r = AVK.room;
  if (!kp || AVKE.on || !r) { if (AVK.pillow) AVK.pillow.visible = false; if (AVK.pillow2) AVK.pillow2.visible = false; return; }
  const bedY = r.bed.position.y, s = kp.s || 1, top = kp.hips.y - 0.085 * s, h = top - bedY;
  if (h < 0.035) { if (AVK.pillow) AVK.pillow.visible = false; if (AVK.pillow2) AVK.pillow2.visible = false; return; }
  if (!AVK.pillow) {
    const g = new T.SphereGeometry(0.5, 40, 20); const P = g.attributes.position;
    // weiches Kissen: flache Oberseite, runde Kanten, leichte Delle in der Mitte
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); const sq = v => Math.sign(v) * Math.pow(Math.abs(v * 2), 0.35) / 2; P.setXYZ(i, sq(x), y > 0 ? 0.5 * Math.pow(y * 2, 0.5) - 0.06 * Math.exp(-(x * x + z * z) * 10) : sq(y), sq(z)); }
    g.translate(0, 0.5, 0); g.computeVertexNormals();
    const linen = r.bed.children.find(c => c.geometry && c.geometry.type === 'PlaneGeometry');
    const mat = linen && linen.material ? linen.material.clone() : new T.MeshStandardMaterial({ color: 0xe8ddd4, roughness: 0.9 });
    if (mat.vertexColors) { mat.vertexColors = false; mat.needsUpdate = true; }
    AVK.pillow = new T.Mesh(g, mat); AVK.pillow.castShadow = AVK.pillow.receiveShadow = true; AV.scene.add(AVK.pillow);
  }
  const c = kp.hips.clone(); const P0 = AVK.pillow, ry = kp.leftW ? -Math.atan2(kp.leftW.z, kp.leftW.x) : 0;
  P0.visible = true; P0.position.set(c.x, bedY - 0.01, c.z); P0.scale.set(0.5 * s, h + 0.01, 0.36 * s); P0.rotation.y = ry;
  // flaches Kissen unter Schultern und Kopf
  if (!AVK.pillow2) { AVK.pillow2 = new T.Mesh(P0.geometry, P0.material); AVK.pillow2.castShadow = AVK.pillow2.receiveShadow = true; AV.scene.add(AVK.pillow2); }
  const nk = kp.head.clone().lerp(kp.chestP, 0.28), h2 = Math.max(0.03, Math.min(kp.head.y - 0.075 * s, kp.chestP.y - 0.07 * s) - bedY);
  AVK.pillow2.visible = true; AVK.pillow2.position.set(nk.x, bedY - 0.01, nk.z); AVK.pillow2.scale.set(0.62 * s, h2 + 0.01, 0.48 * s); AVK.pillow2.rotation.y = ry;
}
function avkKneelPad(pad) {
  const T = AV.T;
  if (!pad || AVKE.on || !AVK.room) { if (AVK.pad) AVK.pad.visible = false; return; }
  const floorY = (AVK.room.bed ? AVK.room.bed.position.y : 0) - 0.34;
  const h = pad.top - floorY; if (h < 0.03) { if (AVK.pad) AVK.pad.visible = false; return; }
  if (!AVK.pad || Math.abs(AVK.pad.userData.h - h) > 0.01) {
    if (AVK.pad) { AV.scene.remove(AVK.pad); AVK.pad.geometry.dispose(); }
    const w = 0.62, d = 0.5, r = 0.09, bev = Math.min(0.05, h * 0.3), sh = new T.Shape();
    sh.moveTo(-w / 2 + r, -d / 2); sh.lineTo(w / 2 - r, -d / 2); sh.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r); sh.lineTo(w / 2, d / 2 - r); sh.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2); sh.lineTo(-w / 2 + r, d / 2); sh.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r); sh.lineTo(-w / 2, -d / 2 + r); sh.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);
    const g = new T.ExtrudeGeometry(sh, { depth: Math.max(0.005, h - 2 * bev), bevelEnabled: true, bevelThickness: bev, bevelSize: bev * 0.8, bevelSegments: 5, curveSegments: 8 });
    g.rotateX(-Math.PI / 2); g.translate(0, bev, 0); g.computeVertexNormals();
    const mat = AVK.padMat || (AVK.padMat = new T.MeshStandardMaterial({ color: 0x6e1f30, roughness: 0.82, metalness: 0, sheen: 1 }));
    AVK.pad = new T.Mesh(g, mat); AVK.pad.castShadow = AVK.pad.receiveShadow = true; AVK.pad.userData.h = h; AV.scene.add(AVK.pad);
  }
  AVK.pad.visible = true; AVK.pad.position.set(pad.x, floorY, pad.z); AVK.pad.rotation.y = pad.ry + Math.PI / 2;
}

// =================== Feinschliff: Übergänge, Kollision, Bett, Licht, Leistung ===================
// ---------- Weicher Stellungswechsel ----------
function avkBlendApply(dt) {
  const Bl = AVK.blend; if (!Bl) return;
  Bl.t += dt; let k = Math.min(1, Bl.t / Bl.dur); k = k * k * k * (k * (k * 6 - 15) + 10);
  if (k >= 1) { AVK.blend = null; return; }
  Bl.live = [];
  Bl.snap.forEach(([o, p0, q0]) => {
    Bl.live.push([o, o.position.clone(), o.quaternion.clone()]);
    o.position.copy(p0).lerp(Bl.live[Bl.live.length - 1][1], k);
    o.quaternion.copy(q0).slerp(Bl.live[Bl.live.length - 1][2], k);
  });
  if (AV.vrm) AV.vrm.scene.updateMatrixWorld(true);
  if (AVK.me && AVK.me.B) AVK.me.B.root.updateMatrixWorld(true);
  if (AVK.room) AVK.room.bed.updateMatrixWorld(true);
  if (AVK.pen) AVK.pen.updateMatrixWorld(true);
}
function avkBlendRestore() {
  const Bl = AVK.blend; if (!Bl || !Bl.live) return;
  Bl.live.forEach(([o, p, q]) => { o.position.copy(p); o.quaternion.copy(q); });
  Bl.live = null;
}
// ---------- Kollision: ihre Beine weichen deinem Körper aus (Kapseln, sanft herausgedreht) ----------
function avkCollide() {
  if (!AV.vrm || !AVK.me || !AVK.me.B || !AVK.vrmMode || AVKE.on || AVK.pose === 'carry') return;
  const T = AV.T, V = (x, y, z) => new T.Vector3(x, y, z), N = n => AV.vrm.humanoid.getNormalizedBoneNode(n), H = AVK.me.B.bones;
  const s0 = (AVK.herKp && AVK.herKp.s) || 1, w = o => o.getWorldPosition(V());
  AV.vrm.scene.updateMatrixWorld(true); AVK.me.B.root.updateMatrixWorld(true);
  const his = [];
  const hc = (a, b, r) => { if (H[a] && H[b]) his.push([w(H[a]), w(H[b]), r]); };
  ['L', 'R'].forEach(sd => { hc('upperleg01.' + sd, 'lowerleg01.' + sd, 0.075); hc('lowerleg01.' + sd, 'foot.' + sd, 0.05); hc('upperarm01.' + sd, 'lowerarm01.' + sd, 0.045); });
  hc('spine05', 'spine02', 0.12); hc('spine02', 'neck01', 0.13);
  // nächstgelegene Punkte zweier Strecken
  const closest = (p1, q1, p2, q2) => {
    const d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2);
    const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r); let s, t;
    if (a < 1e-9 && e < 1e-9) { s = t = 0; }
    else if (a < 1e-9) { s = 0; t = Math.max(0, Math.min(1, f / e)); }
    else { const c = d1.dot(r); if (e < 1e-9) { t = 0; s = Math.max(0, Math.min(1, -c / a)); } else { const b = d1.dot(d2), den = a * e - b * b; s = den > 1e-9 ? Math.max(0, Math.min(1, (b * f - c * e) / den)) : 0; t = (b * s + f) / e; if (t < 0) { t = 0; s = Math.max(0, Math.min(1, -c / a)); } else if (t > 1) { t = 1; s = Math.max(0, Math.min(1, (b - c) / a)); } } }
    return [p1.clone().addScaledVector(d1, s), p2.clone().addScaledVector(d2, t), s];
  };
  const turn = (bone, child, target) => { bone.updateWorldMatrix(true, true); const bp = w(bone), cp = w(child); const dq = new T.Quaternion().setFromUnitVectors(cp.sub(bp).normalize(), target.clone().sub(bp).normalize()); const pq = bone.parent.getWorldQuaternion(new T.Quaternion()); bone.quaternion.premultiply(pq.clone().invert().multiply(dq).multiply(pq)); bone.updateWorldMatrix(false, true); };
  const segs = [];
  ['left', 'right'].forEach(sd => { segs.push([sd + 'UpperLeg', sd + 'LowerLeg', 0.062 * s0]); segs.push([sd + 'LowerLeg', sd + 'Foot', 0.043 * s0]); });
  let moved = 0;
  for (let pass = 0; pass < 2; pass++) for (const [an, bn, r] of segs) {
    const A = N(an), Bc = N(bn); if (!A || !Bc) continue;
    const p = w(A), q = w(Bc); let push = null, best = 0, sAt = 1;
    for (const [hp, hq, hr] of his) {
      const [cp, ch, s] = closest(p, q, hp, hq); const d = cp.distanceTo(ch), pen = r + hr - d;
      if (pen > best) { best = pen; push = d > 1e-5 ? cp.clone().sub(ch).normalize() : V(0, 1, 0); sAt = s; }
    }
    if (push && best > 0.004 && sAt > 0.3) {   // nahe am Hüftgelenk ist Berührung gewollt (Becken an Becken)
      const amt = Math.min(0.12, best / Math.max(0.35, sAt));
      turn(A, Bc, q.clone().addScaledVector(push, amt)); moved++;
    }
  }
  AVK.collideN = moved;
}
// ---------- Bett: Matratze gibt unter Knien, Händen und Körpern nach, Kontaktschatten auf dem Laken ----------
function avkBedPrep() {
  const r = AVK.room; if (!r || r.dip) return r && r.dip;
  const T = AV.T, bed = r.bed;
  const sheet = bed.children.find(c => c.isMesh && c.geometry && c.geometry.type === 'PlaneGeometry' && c.geometry.attributes.position.count > 5000);
  const matt = bed.children.find(c => c.isMesh && c.geometry && c.geometry.type === 'BoxGeometry' && Math.abs((c.geometry.parameters || {}).width - 1.85) < 0.01);
  if (!sheet) return null;
  const P = sheet.geometry.attributes.position, n = P.count, z0 = new Float32Array(n);
  const hw = 0.95, hd = 1.1;
  for (let i = 0; i < n; i++) {
    const x = P.getX(i), y = P.getY(i);
    // Rand hängt über die Matratzenkante (die Matratze liegt dafür etwas tiefer)
    const ex = Math.max(0, Math.abs(x) - (hw - 0.04)) / 0.04, ey = Math.max(0, Math.abs(y) - (hd - 0.04)) / 0.04;
    z0[i] = P.getZ(i) - 0.05 * Math.min(1, Math.max(ex, ey)) ** 1.5;
    P.setZ(i, z0[i]);
  }
  P.needsUpdate = true; sheet.geometry.computeVertexNormals();
  if (matt) matt.position.y -= 0.045;
  const col = new Float32Array(n * 3).fill(1); sheet.geometry.setAttribute('color', new T.BufferAttribute(col, 3));
  sheet.material.vertexColors = true; sheet.material.needsUpdate = true;
  r.dip = { sheet, z0, col, on: false };
  return r.dip;
}
function avkBedDip(dt) {
  const D = avkBedPrep(); if (!D || !AVK.vrmMode || !AV.vrm || AVKE.on) return;
  const T = AV.T, V = (x, y, z) => new T.Vector3(x, y, z), sheet = D.sheet, N = n => AV.vrm.humanoid.getNormalizedBoneNode(n);
  sheet.updateWorldMatrix(true, false);
  const inv = sheet.matrixWorld.clone().invert();
  const pts = [];
  const add = (o, rad, depth, lift) => { if (!o) return; const p = o.getWorldPosition(V()).applyMatrix4(inv); const h = p.z - (lift || 0); const k = 1 - Math.max(0, h) / 0.16; if (k > 0) pts.push([p.x, p.y, rad, depth * Math.min(1, k)]); };
  ['leftLowerLeg', 'rightLowerLeg'].forEach(n => add(N(n), 0.14, 0.03));
  ['leftHand', 'rightHand', 'leftFoot', 'rightFoot'].forEach(n => add(N(n), 0.1, 0.018));
  ['hips', 'chest'].forEach(n => add(N(n), 0.22, 0.03, 0.06));
  if (AVK.me && AVK.me.B) { const H = AVK.me.B.bones; ['lowerleg01.L', 'lowerleg01.R'].forEach(n => add(H[n], 0.14, 0.03)); ['spine05', 'spine02', 'head'].forEach(n => add(H[n], n === 'head' ? 0.16 : 0.24, 0.035, 0.08)); ['foot.L', 'foot.R', 'upperleg02.L', 'upperleg02.R'].forEach(n => add(H[n], 0.13, 0.018, 0.04)); }
  const P = sheet.geometry.attributes.position, n = P.count, C = D.col, z0 = D.z0;
  if (!pts.length) { if (D.on) { for (let i = 0; i < n; i++) P.setZ(i, z0[i]); C.fill(1); P.needsUpdate = true; sheet.geometry.attributes.color.needsUpdate = true; D.on = false; } return; }
  const rip = (AVK.herSt && AVK.herSt.rip) || 0, pulse = 1 + Math.min(0.5, Math.abs(rip) * 4);
  for (let i = 0; i < n; i++) {
    const x = P.getX(i), y = P.getY(i); let dz = 0, ao = 0;
    for (let j = 0; j < pts.length; j++) { const q = pts[j], dx = x - q[0], dy = y - q[1], d2 = dx * dx + dy * dy, r2 = q[2] * q[2]; if (d2 > 4 * r2) continue; const g = Math.exp(-d2 / r2); dz += q[3] * g; ao += g * (q[3] / 0.03); }
    P.setZ(i, z0[i] - Math.min(0.045, dz * pulse));
    const c = 1 - Math.min(0.5, ao * 0.4); C[i * 3] = c; C[i * 3 + 1] = c * 0.98; C[i * 3 + 2] = c * 0.97;
  }
  P.needsUpdate = true; sheet.geometry.attributes.color.needsUpdate = true; D.on = true;
  D.nT = (D.nT || 0) + dt; if (D.nT > 0.25) { D.nT = 0; sheet.geometry.computeVertexNormals(); }
}
// ---------- Stimmung: Abend (Standard), Kerzenlicht, Morgenlicht ----------
const AVK_MOODS = {
  abend: { key: [0xffd2a8, 2.3], fill: [0x9fb0ff, 0.45], rim: [0xffa080, 1.3], hemi: [0xffe2d0, 0x2a1810, 0.45], fog: 0x120a0b, bg: 0x120a0b, flame: 1, exp: 0.95, lamp: 1.4, name: 'Abend' },
  kerzen: { key: [0xff9a50, 1.1], fill: [0x6a5aa0, 0.2], rim: [0xff7a40, 1.0], hemi: [0xffb080, 0x1a0c06, 0.25], fog: 0x0b0503, bg: 0x0a0503, flame: 2.6, exp: 1.05, lamp: 0.25, name: 'Kerzenlicht' },
  morgen: { key: [0xf4f6ff, 2.8], fill: [0xbfd4ff, 0.9], rim: [0xfff0d8, 1.1], hemi: [0xf0f4ff, 0x5a4a40, 0.9], fog: 0xb8c0cc, bg: 0x9aa4b4, flame: 0, exp: 0.9, lamp: 0, name: 'Morgenlicht' },
};
function avkMood() { return localStorage.getItem('companion_av3dMood') || 'abend'; }
function avkMoodApply() {
  const r = AVK.room; if (!r || !AVK.on) return;
  const T = AV.T, M = AVK_MOODS[avkMood()] || AVK_MOODS.abend;
  r.key.color.setHex(M.key[0]); r.key.intensity = M.key[1];
  r.R.children.forEach(c => { if (c.isDirectionalLight && c !== r.key) { if (c.position.z < 0) { c.color.setHex(M.rim[0]); c.intensity = M.rim[1]; } else { c.color.setHex(M.fill[0]); c.intensity = M.fill[1]; } } });
  if (r.hemi) { r.hemi.color.setHex(M.hemi[0]); r.hemi.groundColor.setHex(M.hemi[1]); r.hemi.intensity = M.hemi[2] * (avkQ() === 'hoch' ? 1 : 1.6); }
  if (AV.scene.fog) AV.scene.fog.color.setHex(M.fog);
  if (!AVK.pano || !AVK.pano.visible) AV.scene.background = new T.Color(M.bg);
  AV.renderer.toneMappingExposure = M.exp; AVK.moodFlame = M.flame;
  r.flames.forEach(([fl]) => { fl.visible = M.flame > 0; });
  r.bed.traverse(o => { if (o.isMesh && o.material && o.material.emissive && o.material.emissiveIntensity > 0.5 && o.geometry.type === 'CylinderGeometry') { o.material.emissiveIntensity = Math.max(0.15, M.lamp); } });
  if (AVK.camFill) AVK.camFill.intensity = M.flame > 2 ? 0.5 : 0.7;
}
{
  const oL = avkLights; avkLights = function (on) { const r = oL.apply(this, arguments); if (on) try { avkMoodApply(); } catch (e) { quietErr(e); } return r; };
  const oSheet = avSheet;
  avSheet = async function () {
    await oSheet.apply(this, arguments);
    const body = document.querySelector('#av3dSheet .sheet-body'); if (!body || !AVK.on) return;
    const cur = avkMood(), box = document.createElement('div');
    box.innerHTML = `<h3 style="font-size:15px; margin:0 0 6px;">Anime-Figur</h3><div class="btn-row"><button type="button" class="btn-secondary" id="avkAnimeBtn">🪄 Anime aus ihrem Bild ableiten</button></div><label style="display:flex; gap:10px; align-items:center; font-size:13px; margin-top:8px;"><input type="checkbox" id="avkAutoAnimeOn" ${localStorage.getItem('companion_av3dAutoAnime') !== 'false' ? 'checked' : ''}> Bei neuem Porträt automatisch</label><p class="hint" style="margin-top:4px;">Wählt unter deinen VRM-Modellen die passendste Frisur, übernimmt Haar-, Augen- und Hautfarbe, Figur, Elfenohren und die Kleidung aus dem Bild. Danach mit ✏️ fein einstellen.</p><hr style="border:0; border-top:1px solid var(--line); margin:14px 0;">
      <h3 style="font-size:15px; margin:0 0 6px;">Licht & Stimmung</h3>` + Object.entries(AVK_MOODS).map(([k, m]) => `<label style="display:flex; gap:10px; align-items:center; font-size:13px; margin-top:4px;"><input type="radio" name="avkMood" value="${k}" ${cur === k ? 'checked' : ''}> ${m.name}</label>`).join('') +
      `<label style="display:flex; gap:10px; align-items:center; font-size:13px; margin-top:10px;"><input type="checkbox" id="avkDof" ${localStorage.getItem('companion_av3dDof') === 'true' ? 'checked' : ''}> Tiefenunschärfe in der Nahansicht (braucht etwas mehr Leistung)</label>
       <label style="display:flex; gap:10px; align-items:center; font-size:13px; margin-top:6px;"><input type="checkbox" id="avkContactOn" ${localStorage.getItem('companion_av3dContact') !== 'false' ? 'checked' : ''}> Deine Hände liegen genau auf ihrer Haut (braucht etwas Rechenleistung)</label>
       <label style="display:flex; gap:10px; align-items:center; font-size:13px; margin-top:6px;"><input type="checkbox" id="avkCapOn" ${localStorage.getItem('companion_av3dCap') === 'true' ? 'checked' : ''}> Gesprochenen Text im Bild einblenden</label>
       <label style="display:flex; gap:10px; align-items:center; font-size:13px; margin-top:6px;"><input type="checkbox" id="avkBlendOn" ${localStorage.getItem('companion_av3dBlend') !== 'false' ? 'checked' : ''}> Stellungswechsel mit kurzem Abblenden</label>
       <hr style="border:0; border-top:1px solid var(--line); margin:16px 0;">`;
    body.insertBefore(box, body.firstChild);
    box.querySelectorAll('input[name=avkMood]').forEach(i => i.onchange = () => { safeSet('companion_av3dMood', i.value); avkMoodApply(); });
    box.querySelector('#avkDof').onchange = e => { safeSet('companion_av3dDof', e.target.checked ? 'true' : 'false'); };
    box.querySelector('#avkAnimeBtn').onclick = async () => { const bt = box.querySelector('#avkAnimeBtn'); bt.disabled = true; try { const fig = AV.figId || AVK.figId; closeSheet('av3dSheet'); const r = await avkAnimeFromImage(fig, t => avHint(t)); avHint('Modell: ' + r.model); } catch (e) { alert('Anime aus Bild ging nicht: ' + e.message); } bt.disabled = false; };
    box.querySelector('#avkAutoAnimeOn').onchange = e => safeSet('companion_av3dAutoAnime', e.target.checked ? 'true' : 'false');
    box.querySelector('#avkContactOn').onchange = e => { safeSet('companion_av3dContact', e.target.checked ? 'true' : 'false'); };
    box.querySelector('#avkCapOn').onchange = e => { safeSet('companion_av3dCap', e.target.checked ? 'true' : 'false'); try { avCaption(); } catch (x) { quietErr(x); } };
    box.querySelector('#avkBlendOn').onchange = e => { safeSet('companion_av3dBlend', e.target.checked ? 'true' : 'false'); };
  };
}
// ---------- Leistung: Auflösung passt sich der Bildrate an (flüssig vor scharf) ----------
function avkPerf(dt) {
  const mk = avkMood() + '|' + AVK.build; if (AVK.moodK !== mk) { AVK.moodK = mk; avkMoodApply(); }
  // Aufhelllicht an der Kamera: ganz nah am Gesicht schwächer (sonst wirkt sie überstrahlt)
  if (AVK.camFill && AVK.herKp && AVK.herKp.head) { const d = AV.camera.position.distanceTo(AVK.herKp.head), base = (AVK.moodFlame || 1) > 2 ? 0.5 : 0.7; AVK.camFill.intensity = base * Math.min(1, Math.pow(d / 0.95, 1.6)); }
  const r = AV.renderer; if (!r || AVK.vr.mode) return;
  const P = AVK.perf || (AVK.perf = { ema: 1 / 60, at: 0, good: 0, max: r.getPixelRatio() });
  if (P.qMax !== avkQ()) { P.qMax = avkQ(); P.max = r.getPixelRatio(); }
  P.ema += (dt - P.ema) * 0.05; P.at += dt;
  if (P.at < 2) return;
  const pr = r.getPixelRatio();
  // zweite Figur (Test): ist die Auflösung schon ganz unten und es ruckelt trotzdem, schaltet sie sich ab
  if (AVK2 && AVK2.vrm && P.ema > 1 / 20 && pr <= 0.62) { P.slow2 = (P.slow2 || 0) + P.at; if (P.slow2 > 6) { P.slow2 = 0; safeSet('companion_av3dSecond', 'false'); avk2Unload(); avHint('Zweite Figur ausgeschaltet - das Handy kam mit zwei Figuren nicht flüssig mit'); avkLog('Zweite Figur abgeschaltet (Bildrate ' + Math.round(1 / P.ema) + ' fps)'); } } else if (P) P.slow2 = 0;
  if (P.ema > 1 / 26 && pr > 0.62) { r.setPixelRatio(Math.max(0.6, pr * 0.85)); P.at = 0; P.good = 0; avkDofResize(); }
  else if (P.ema < 1 / 50) { P.good += dt; if (P.good > 4 && pr < P.max - 0.01) { r.setPixelRatio(Math.min(P.max, pr * 1.12)); P.at = 0; P.good = 0; avkDofResize(); } }
  else P.good = 0;
}
// ---------- Tiefenunschärfe (optional): nur in der Nahansicht, Fokus auf ihrem Gesicht ----------
function avkDofResize() { const D = AVK.dof; if (!D || !D.comp) return; const r = AV.renderer, s = r.getSize(new AV.T.Vector2()); D.comp.setPixelRatio(r.getPixelRatio()); D.comp.setSize(s.x, s.y); }
{
  const oR = avRender;
  avRender = function () {
    const want = localStorage.getItem('companion_av3dDof') === 'true' && AVK.on && AV.camMode === 1 && !AVK.vr.mode && !AVKE.on;
    if (!want) return oR.apply(this, arguments);
    const D = AVK.dof || (AVK.dof = { loading: false, comp: null });
    if (!D.comp) {
      if (!D.loading) { D.loading = true; Promise.all([import('three/addons/postprocessing/EffectComposer.js'), import('three/addons/postprocessing/RenderPass.js'), import('three/addons/postprocessing/BokehPass.js'), import('three/addons/postprocessing/OutputPass.js')]).then(([E, Rp, Bp, Op]) => {
        const r = AV.renderer, comp = new E.EffectComposer(r); D.rp = new Rp.RenderPass(AV.scene, AV.camera); comp.addPass(D.rp);
        D.bokeh = new Bp.BokehPass(AV.scene, AV.camera, { focus: 0.8, aperture: 0.004, maxblur: 0.008 }); comp.addPass(D.bokeh); comp.addPass(new Op.OutputPass());
        D.comp = comp; avkDofResize();
      }).catch(e => { avkLog('Unschärfe: ' + e.message); safeSet('companion_av3dDof', 'false'); }); }
      return oR.apply(this, arguments);
    }
    const s = AV.renderer.getSize(new AV.T.Vector2()); if (D.w !== s.x || D.h !== s.y || D.pr !== AV.renderer.getPixelRatio()) { D.w = s.x; D.h = s.y; D.pr = AV.renderer.getPixelRatio(); avkDofResize(); }
    D.rp.camera = AV.camera; D.bokeh.camera = AV.camera;
    const f = AVK.herKp && AVK.herKp.head ? AV.camera.position.distanceTo(AVK.herKp.head) : 0.8;
    D.bokeh.uniforms.focus.value = f; D.bokeh.uniforms.aperture.value = 0.0035 / Math.max(0.4, f);
    D.comp.render();
  };
}
// ---------- Öl glänzt dort mehr, wo es sich gerade bewegt (Takt verstärkt den Glanz) ----------
{
  const oG = avkGlossApply;
  avkGlossApply = function (root, g, isHer) {
    const sp = Math.min(1, (AVK.herSt && AVK.herSt.spd) || 0);
    const g2 = g > 0.02 ? Math.min(1, g * (0.85 + 0.3 * sp)) : g;
    return oG.call(this, root, Math.round(g2 * 50) / 50, isHer);
  };
}

// ---------- Ihre Haut als Oberfläche: Stichproben aus dem Modell, je Bild mitbewegt (CPU-Skinning nur in der Nähe) ----------
function avkSurfInit() {
  const vrm = AV.vrm; if (!vrm) return null;
  if (AVK.surf && AVK.surf.vrm === vrm) return AVK.surf;
  const meshes = [];
  vrm.scene.traverse(o => { if (!o.isSkinnedMesh || !o.geometry || !o.geometry.attributes.position) return; const nm = (([].concat(o.material)[0] || {}).name) || ''; if (/EYE|Iris|Teeth|Tongue|Mouth|Lash|Brow|Highlight|FaceEye|HAIR|avkGarment/i.test(nm)) return; meshes.push(o); });
  AVK.surf = avkSurfBuild(meshes, /Hand|Thumb|Index|Middle|Ring|Little|Finger|LowerArm|Forearm/i); AVK.surf.vrm = vrm; return AVK.surf;   // ohne ihre Hände/Unterarme (sonst legt sich ihre Hand auf sich selbst)
}
// Oberfläche aus beliebigen gehäuteten Netzen (sie oder dein Körper)
function avkSurfBuild(meshes, skipBone) {
  const T = AV.T, S = { list: [], frame: -1, pos: null, nrm: null, stamp: null };
  const total = meshes.reduce((s, o) => s + o.geometry.attributes.position.count, 0), stride = Math.max(1, Math.ceil(total / (AVK.surfN || 9000)));
  meshes.forEach(o => {
    const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, si = g.attributes.skinIndex, sw = g.attributes.skinWeight; if (!si || !sw) return;
    // Kleidung merken: liegt sie über der Haut, legt sich deine Hand auf den Stoff, nicht darunter
    try { const nm = (o.name || '') + ' ' + ([].concat(o.material).map(m => (m && m.name) || '').join(' ')); o.userData.avkCloth = typeof AVK_CLOTH_RX !== 'undefined' && AVK_CLOTH_RX.test(nm) && !/body|skin|Accessory|Acce/i.test(nm) ? (/Skirt|Onepiece|Dress|Bottoms|Coat|Jacket/i.test(nm) ? 0.09 : 0.035) : 0; } catch (e) { quietErr(e); }
    for (let i = 0; i < P.count; i += stride) { let bi = 0, bw = -1; const ix = [], wt = []; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > 0.001) { ix.push(si.getComponent(i, k)); wt.push(w); } if (w > bw) { bw = w; bi = si.getComponent(i, k); } } if (skipBone && skipBone.test(o.skeleton.bones[bi].name || '')) continue; S.list.push({ o, i, cloth: o.userData.avkCloth, bone: o.skeleton.bones[bi], hasN: !!N, ix, wt, lp: [P.getX(i), P.getY(i), P.getZ(i)], ln: N ? [N.getX(i), N.getY(i), N.getZ(i)] : null }); }
  });
  S.hasCloth = S.list.some(s => s.cloth);
  S.pos = new Float32Array(S.list.length * 3); S.nrm = new Float32Array(S.list.length * 3); S.stamp = new Int32Array(S.list.length).fill(-1);
  return S;
}
function avkSurfQuery(p) { return avkSurfQ(avkSurfInit(), p); }
// dein Körper als Oberfläche (für ihre Hände auf dir)
function avkSurfQueryHim(p) {
  const me = AVK.me; if (!me || !me.B || !me.B.mesh) return null;
  if (!AVK.surfHim || AVK.surfHim.B !== me.B) { AVK.surfHim = avkSurfBuild([me.B.mesh]); AVK.surfHim.B = me.B; }
  return avkSurfQ(AVK.surfHim, p);
}
function avkSurfQ(S, p) {
  if (!S || !S.list.length) return null;
  const T = AV.T, fr = AVK.surfTick || 0;
  if (!S.groups) { S.groups = new Map(); S.list.forEach((s, j) => { let g = S.groups.get(s.bone); if (!g) S.groups.set(s.bone, g = { bone: s.bone, idx: [], bp: new T.Vector3(), st: -1, r2: 0 }); g.idx.push(j); }); S.G = [...S.groups.values()]; }
  const v = S.v || (S.v = new T.Vector3()), v2 = S.v2 || (S.v2 = new T.Vector3()), nv = S.nv || (S.nv = new T.Vector3());
  // eigenes Skinning: je Netz und Bild die fertigen Knochen-Matrizen (Welt·bindInv·Knochen·Inverse·bind) einmal rechnen
  const mats = S.mats || (S.mats = new Map());
  const boneM = (o, k) => {
    let M = mats.get(o); if (!M || M.fr !== fr) { M = { fr, m: [] }; mats.set(o, M); }
    let e = M.m[k]; if (e) return e;
    const sk = o.skeleton, tmp = new T.Matrix4().multiplyMatrices(o.matrixWorld, o.bindMatrixInverse).multiply(sk.bones[k].matrixWorld).multiply(sk.boneInverses[k]).multiply(o.bindMatrix);
    e = M.m[k] = tmp.elements; return e;
  };
  const skin = (j, g) => {
    const s = S.list[j];
    let x = 0, y = 0, z = 0, nx = 0, ny = 0, nz = 0; const [px, py, pz] = s.lp, N = s.ln;
    for (let k = 0; k < s.ix.length; k++) { const e = boneM(s.o, s.ix[k]), w = s.wt[k];
      x += w * (e[0] * px + e[4] * py + e[8] * pz + e[12]); y += w * (e[1] * px + e[5] * py + e[9] * pz + e[13]); z += w * (e[2] * px + e[6] * py + e[10] * pz + e[14]);
      if (N) { nx += w * (e[0] * N[0] + e[4] * N[1] + e[8] * N[2]); ny += w * (e[1] * N[0] + e[5] * N[1] + e[9] * N[2]); nz += w * (e[2] * N[0] + e[6] * N[1] + e[10] * N[2]); } }
    v.set(x, y, z);
    S.pos[j * 3] = x; S.pos[j * 3 + 1] = y; S.pos[j * 3 + 2] = z;
    if (N) { v2.set(nx, ny, nz); if (v2.x * (x - g.bp.x) + v2.y * (y - g.bp.y) + v2.z * (z - g.bp.z) < 0) v2.negate(); v2.normalize(); }
    else v2.set(x - g.bp.x, y - g.bp.y, z - g.bp.z).normalize();
    S.nrm[j * 3] = v2.x; S.nrm[j * 3 + 1] = v2.y; S.nrm[j * 3 + 2] = v2.z; S.stamp[j] = fr;
  };
  // schnell: je Bild alle Stichproben einmal häuten und in ein Raster (3,5 cm) sortieren - eine Abfrage sieht dann nur die Nachbarzellen
  if (!S.noGrid && (!AVK.surfSlow || S.grid)) {   // frühe Abfragen nutzen das Raster des letzten Bildes (sahen ohnehin die alte Haltung)
    const C = 0.035, key = (x, y, z) => ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);
    if (S.gridFr !== fr && !AVK.surfSlow) {
      S.gridFr = fr; const G = S.grid || (S.grid = new Map()); G.forEach(l => { l.length = 0; });
      for (const g of S.G) { g.bone.getWorldPosition(g.bp); g.st = fr; for (const j of g.idx) { const s = S.list[j]; if (!s.o.visible || (s.o.parent && !s.o.parent.visible)) continue; skin(j, g); const k = key(Math.floor(S.pos[j * 3] / C), Math.floor(S.pos[j * 3 + 1] / C), Math.floor(S.pos[j * 3 + 2] / C)); let l = G.get(k); if (!l) G.set(k, l = []); l.push(j); } }
    }
    const G = S.grid, cx = Math.floor(p.x / C), cy = Math.floor(p.y / C), cz = Math.floor(p.z / C);
    const each = (r, fn) => { for (let x = cx - r; x <= cx + r; x++) for (let y = cy - r; y <= cy + r; y++) for (let z = cz - r; z <= cz + r; z++) { const l = G.get(key(x, y, z)); if (l) for (let i = 0; i < l.length; i++) fn(l[i]); } };
    let bj = -1, bd2 = 1e9, r = 1;
    const look = j => { const dx = S.pos[j * 3] - p.x, dy = S.pos[j * 3 + 1] - p.y, dz = S.pos[j * 3 + 2] - p.z, dd = dx * dx + dy * dy + dz * dz; if (dd < bd2) { bd2 = dd; bj = j; } };
    each(1, look); if (bj < 0) { each(3, look); r = 3; } if (bj < 0) { each(7, look); r = 7; }
    if (bj < 0) return null;
    const dmin = Math.sqrt(bd2), band = 0.025, rr = Math.max(r, Math.ceil((dmin + band) / C)), pa = new T.Vector3(), n = new T.Vector3(); let ws = 0;
    if (rr > r) { bd2 = 1e9; bj = -1; each(rr, look); }
    const dm = Math.sqrt(bd2), cand = [];
    each(rr, j => { const dx = S.pos[j * 3] - p.x, dy = S.pos[j * 3 + 1] - p.y, dz = S.pos[j * 3 + 2] - p.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) - dm; if (d > band) return; const w = (1 - d / band) ** 2; ws += w; pa.x += S.pos[j * 3] * w; pa.y += S.pos[j * 3 + 1] * w; pa.z += S.pos[j * 3 + 2] * w; n.x += S.nrm[j * 3] * w; n.y += S.nrm[j * 3 + 1] * w; n.z += S.nrm[j * 3 + 2] * w; });
    if (ws <= 0 || n.lengthSq() < 1e-10) return { p: new T.Vector3(S.pos[bj * 3], S.pos[bj * 3 + 1], S.pos[bj * 3 + 2]), n: new T.Vector3(S.nrm[bj * 3], S.nrm[bj * 3 + 1], S.nrm[bj * 3 + 2]) };
    pa.multiplyScalar(1 / ws); n.normalize();
    const pr = p.clone().addScaledVector(n, -p.clone().sub(pa).dot(n));
    if (S.hasCloth && !S.list[bj].cloth) {
      let up = -1;
      each(Math.max(rr, 2), j => { const s = S.list[j]; if (!s.cloth) return; const dx = S.pos[j * 3] - pr.x, dy = S.pos[j * 3 + 1] - pr.y, dz = S.pos[j * 3 + 2] - pr.z, al = dx * n.x + dy * n.y + dz * n.z; if (al < -0.004 || al > s.cloth) return; const lx = dx - n.x * al, ly = dy - n.y * al, lz = dz - n.z * al; if (lx * lx + ly * ly + lz * lz > 0.03 * 0.03) return; if (al > up) up = al; });
      if (up > 0.002) return { p: pr.addScaledVector(n, up), n, cloth: true };
    }
    return { p: pr, n };
  }
  // Knochen-Gruppen in der Nähe (Reichweite der Gruppe einmalig gemessen)
  let best = -1, bd = 1e9; const near = [];
  for (const g of S.G) {
    if (g.st !== fr) { g.bone.getWorldPosition(g.bp); g.st = fr; }
    if (!g.r2) { let m = 0; g.idx.forEach(j => { skin(j, g); const dx = S.pos[j * 3] - g.bp.x, dy = S.pos[j * 3 + 1] - g.bp.y, dz = S.pos[j * 3 + 2] - g.bp.z; m = Math.max(m, dx * dx + dy * dy + dz * dz); }); g.r2 = Math.sqrt(m) + 0.02; }
    const d = g.bp.distanceTo(p); if (d - g.r2 > 0.12) continue;
    near.push(g);
    for (const j of g.idx) {
      const s = S.list[j]; if (!s.o.visible || (s.o.parent && !s.o.parent.visible)) continue;
      if (S.stamp[j] !== fr) skin(j, g);
      const dx = S.pos[j * 3] - p.x, dy = S.pos[j * 3 + 1] - p.y, dz = S.pos[j * 3 + 2] - p.z, dd = dx * dx + dy * dy + dz * dz;
      if (dd < bd) { bd = dd; best = j; }
    }
  }
  if (best < 0) return null;
  // glatte Fläche: gewichtetes Mittel aller Punkte knapp hinter dem nächsten (stetig, kein Springen zwischen Stichproben)
  const dmin = Math.sqrt(bd), band = 0.025, pa = new T.Vector3(), n = new T.Vector3(); let ws = 0;
  for (const g of near) for (const j of g.idx) { if (S.stamp[j] !== fr) continue; const dx = S.pos[j * 3] - p.x, dy = S.pos[j * 3 + 1] - p.y, dz = S.pos[j * 3 + 2] - p.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) - dmin; if (d > band) continue; const w = (1 - d / band) ** 2; ws += w; pa.x += S.pos[j * 3] * w; pa.y += S.pos[j * 3 + 1] * w; pa.z += S.pos[j * 3 + 2] * w; n.x += S.nrm[j * 3] * w; n.y += S.nrm[j * 3 + 1] * w; n.z += S.nrm[j * 3 + 2] * w; }
  if (ws <= 0 || n.lengthSq() < 1e-10) return { p: new T.Vector3(S.pos[best * 3], S.pos[best * 3 + 1], S.pos[best * 3 + 2]), n: new T.Vector3(S.nrm[best * 3], S.nrm[best * 3 + 1], S.nrm[best * 3 + 2]) };
  pa.multiplyScalar(1 / ws); n.normalize();
  const pr = p.clone().addScaledVector(n, -p.clone().sub(pa).dot(n));
  // Stoff knapp über dieser Stelle (z. B. Kleid über der Hüfte): dann gilt der Stoff als Oberfläche
  if (!S.list[best].cloth) {
    let up = -1, cn = null;
    for (const g of near) for (const j of g.idx) {
      const s = S.list[j]; if (!s.cloth || S.stamp[j] !== fr) continue;
      const dx = S.pos[j * 3] - pr.x, dy = S.pos[j * 3 + 1] - pr.y, dz = S.pos[j * 3 + 2] - pr.z, al = dx * n.x + dy * n.y + dz * n.z;
      if (al < -0.004 || al > s.cloth) continue;
      const lx = dx - n.x * al, ly = dy - n.y * al, lz = dz - n.z * al; if (lx * lx + ly * ly + lz * lz > 0.03 * 0.03) continue;
      if (al > up) { up = al; cn = j; }
    }
    if (cn !== null && up > 0.002) return { p: pr.addScaledVector(n, up), n, cloth: true };
  }
  return { p: pr, n };
}

// ---------- Gesprochener Text im Bild: standardmäßig aus (verdeckt sonst das Bild), unter ⚙ einschaltbar ----------
{
  const oC = avCaption;
  avCaption = function () { if (localStorage.getItem('companion_av3dCap') !== 'true') { const c = document.getElementById('av3dCap'); if (c) { c.style.opacity = '0'; c.style.display = 'none'; } return; } const c = document.getElementById('av3dCap'); if (c) c.style.display = ''; return oC.apply(this, arguments); };
}

// =================== Kleidung entwerfen (VRM): hautenge Stücke aus der Körperhaut + Rock ===================
// Jedes Stück ist eine dünne Schicht über einem Hautbereich (gleiches Skelett, bewegt sich exakt mit).
const AVK_GARMENTS = [
  ['bra', 'BH'], ['top', 'Top / Bandeau'], ['bodysuit', 'Body'], ['panties', 'Slip'], ['shorts', 'Hotpants'],
  ['skirt', 'Rock'], ['stockings', 'Strümpfe'], ['gloves', 'Handschuhe'], ['choker', 'Halsband'],
];
const AVK_PATTERNS = [['plain', 'Uni'], ['lace', 'Spitze'], ['net', 'Netz'], ['stripes', 'Streifen'], ['satin', 'Satin']];
function avkPatternTex(kind) {
  AVK.patTex = AVK.patTex || {}; if (AVK.patTex[kind]) return AVK.patTex[kind];
  const T = AV.T, c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128); g.fillStyle = '#fff'; g.strokeStyle = '#fff';
  if (kind === 'net') { g.lineWidth = 3.2; for (let i = -128; i < 256; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.stroke(); g.beginPath(); g.moveTo(i + 128, 0); g.lineTo(i, 128); g.stroke(); } }
  else if (kind === 'lace') {
    g.fillRect(0, 0, 128, 128); g.globalCompositeOperation = 'destination-out';
    for (let y = 0; y <= 128; y += 32) for (let x = ((y / 32) % 2) * 16; x <= 128; x += 32) { for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; g.beginPath(); g.ellipse(x + Math.cos(a) * 8, y + Math.sin(a) * 8, 5, 2.6, a, 0, Math.PI * 2); g.fill(); } g.beginPath(); g.arc(x + 16, y + 16, 3, 0, Math.PI * 2); g.fill(); }
    g.globalCompositeOperation = 'source-over';
  } else g.fillRect(0, 0, 128, 128);
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.userData.rep = kind === 'net' ? 48 : 75;
  AVK.patTex[kind] = t; return t;
}
function avkStripeTex(hex) {
  const T = AV.T, c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const col = new T.Color(hex), lt = col.clone().lerp(new T.Color('#ffffff'), 0.75);
  for (let i = 0; i < 8; i++) { g.fillStyle = (i % 2 ? col : lt).getStyle(); g.fillRect(0, i * 8, 64, 8); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.userData.repV = 40; return t;
}
// Ruhehaltung vermessen: Weltpunkte aller Körper-Vertices + Orientierung
function avkBodyRest(vrm) {
  const U = vrm.scene.userData; if (U.bodyRest) return U.bodyRest;
  const T = AV.T, V = (x, y, z) => new T.Vector3(x, y, z), N = n => vrm.humanoid.getNormalizedBoneNode(n);
  const pose = vrm.humanoid.getNormalizedPose ? vrm.humanoid.getNormalizedPose() : null;
  vrm.humanoid.resetNormalizedPose(); vrm.update(0); vrm.scene.updateMatrixWorld(true);
  const w = n => N(n) ? N(n).getWorldPosition(V()) : null;
  const L = { hips: w('hips'), spine: w('spine'), chest: w('chest'), upper: w('upperChest') || w('chest'), neck: w('neck'), head: w('head'),
    hipL: w('leftUpperLeg'), hipR: w('rightUpperLeg'), kneeL: w('leftLowerLeg'), footL: w('leftFoot'), shL: w('leftUpperArm'), shR: w('rightUpperArm'), elL: w('leftLowerArm'), handL: w('leftHand') };
  const eL = w('leftEye'), eR = w('rightEye'); let fwd = eL && eR ? eL.clone().add(eR).multiplyScalar(0.5).sub(L.head).setY(0) : V(0, 0, 1); if (fwd.lengthSq() < 1e-8) fwd = V(0, 0, 1); fwd.normalize();
  const side = V(0, 1, 0).cross(fwd).normalize(), s = (L.head.y - L.hips.y) / 0.62;
  const meshes = [];
  vrm.scene.traverse(o => {
    if (!o.isSkinnedMesh || !o.geometry.attributes.skinIndex) return;
    const mats = [].concat(o.material), m0 = mats[0] || {};
    if (!/SKIN|BODY|Body/i.test(m0.name || '') || /FACE|Face_/i.test(m0.name || '')) return;
    const P = o.geometry.attributes.position, wp = new Float32Array(P.count * 3), v = V();
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld); wp[i * 3] = v.x; wp[i * 3 + 1] = v.y; wp[i * 3 + 2] = v.z; }
    meshes.push({ o, wp });
  });
  if (pose) vrm.humanoid.setNormalizedPose(pose); vrm.update(0);
  return (U.bodyRest = { L, fwd, side, s, meshes });
}
// Bereich je Kleidungsstück als stetiges Feld (> 0 = bedeckt): Kanten werden daran sauber abgeschnitten
function avkGarmentField(kind, R) {
  const { L, s } = R, H = L.hips.y, ub = L.chest.y - 0.035 * s, bt = L.upper.y + 0.075 * s, crotch = Math.min(L.hipL.y, L.hipR.y) - 0.07 * s;
  const shoulderY = L.shL.y, hw = Math.abs(L.hipL.clone().sub(L.hipR).dot(R.side)) * 0.5 + 0.06 * s;
  const legCut = x => crotch + 0.11 * s * Math.min(1, Math.pow(Math.abs(x) / hw, 2));
  const isArm = b => /arm|hand|shoulder|thumb|index|middle|ring|little/i.test(b), isLeg = b => /upperleg|lowerleg|foot|toes/i.test(b);
  const shW = Math.abs(L.shL.clone().sub(L.shR).dot(R.side)) * 0.5;
  const armLen = L.shL.distanceTo(L.elL);
  const cupTop = x => bt - 0.012 * s - 0.02 * s * Math.max(0, 1 - Math.abs(x) / (0.035 * s));   // Herzausschnitt in der Mitte
  switch (kind) {
    case 'bra': return (x, y, f, b) => { if (isArm(b)) return -1; const band = Math.min(y - ub, ub + 0.028 * s - y); const cups = Math.min(y - ub, cupTop(x) - y, f + 0.004 * s); const strap = Math.min(0.0065 * s - Math.abs(Math.abs(x) - 0.052 * s), y - (cupTop(x) - 0.01 * s), shoulderY + 0.035 * s - y); return Math.max(band, cups, strap); };
    case 'top': return (x, y, f, b) => isArm(b) ? -1 : Math.min(y - (ub - 0.025 * s), bt + 0.004 * s - y);
    case 'bodysuit': return (x, y, f, b) => { if (isArm(b)) return -1; const neck = bt + 0.012 * s - 0.02 * s * Math.max(0, 1 - Math.abs(x) / (0.05 * s)) * (f > 0 ? 1 : 0); return Math.min(neck - y, y - legCut(x)); };
    case 'panties': return (x, y, f, b) => isArm(b) ? -1 : Math.min(H + 0.025 * s - y, y - legCut(x));
    case 'shorts': return (x, y, f, b) => isArm(b) ? -1 : Math.min(H + 0.05 * s - y, y - (crotch - 0.085 * s));
    case 'stockings': return (x, y, f, b) => isLeg(b) ? (L.kneeL.y + (L.hipL.y - L.kneeL.y) * 0.6) - y : -1;
    case 'gloves': return (x, y, f, b) => { if (!isArm(b) || /shoulder/i.test(b)) return -1; return Math.abs(x) - (shW + armLen * 0.75); };
    case 'choker': return (x, y, f, b) => /neck|head|upperchest/i.test(b) ? Math.min(y - (L.neck.y + 0.002 * s), L.neck.y + 0.03 * s - y) : -1;
  }
  return () => -1;
}
function avkOutfitApply(vrm, outfit) {
  const T = AV.T, U = vrm.scene.userData;
  (U.outfitMeshes || []).forEach(m => { if (m.parent) m.parent.remove(m); m.geometry.dispose(); });
  U.outfitMeshes = [];
  if (!outfit || !outfit.length) return;
  setTimeout(() => { try { if (AV.vrm === vrm && avkVrmNude(AV.key, {})) (U.outfitMeshes || []).forEach(m => { m.visible = false; }); } catch (e) { quietErr(e); } }, 0);   // ausgezogen: auch das Outfit
  const R = avkBodyRest(vrm), V = (x, y, z) => new T.Vector3(x, y, z);
  outfit.forEach((g, gi) => {
    if (!g || !g.t || g.on === false) return;
    if (g.t === 'skirt') { const m = avkSkirt(vrm, R, g); if (m) U.outfitMeshes.push(m); return; }
    const field = avkGarmentField(g.t, R), off = (g.t === 'stockings' || g.t === 'gloves' ? 0.0026 : g.t === 'bra' || g.t === 'panties' ? 0.0028 : 0.0034) * R.s + gi * 0.0004;
    R.meshes.forEach(({ o, wp }) => {
      const geo = o.geometry, P = geo.attributes.position, Nn = geo.attributes.normal, idx = geo.index ? geo.index.array : null; if (!idx || !Nn) return;
      const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, bones = o.skeleton.bones, UVa = geo.attributes.uv;
      const val = new Float32Array(P.count), d = V();
      for (let i = 0; i < P.count; i++) {
        let bw = 0, bi = 0; for (let k = 0; k < 4; k++) { const ww = sw.getComponent(i, k); if (ww > bw) { bw = ww; bi = si.getComponent(i, k); } }
        d.set(wp[i * 3], wp[i * 3 + 1], wp[i * 3 + 2]).sub(R.L.hips);
        val[i] = field(d.dot(R.side), wp[i * 3 + 1], d.dot(R.fwd), avkHumanName(vrm, bones[bi]) || '');
      }
      const pos = [], nor = [], uv = [], ski = [], skw = [], ind = [], cache = new Map(), wpos = [];
      const base = i => { const nx = Nn.getX(i), ny = Nn.getY(i), nz = Nn.getZ(i); const sk = {}; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > 0) sk[si.getComponent(i, k)] = (sk[si.getComponent(i, k)] || 0) + w; } return { p: [P.getX(i), P.getY(i), P.getZ(i)], n: [nx, ny, nz], uv: UVa ? [UVa.getX(i), UVa.getY(i)] : [0, 0], sk, w: [wp[i * 3], wp[i * 3 + 1], wp[i * 3 + 2]] }; };
      const emit = vtx => { const k = pos.length / 3; const n = vtx.n, l = Math.hypot(n[0], n[1], n[2]) || 1; pos.push(vtx.p[0] + n[0] / l * off, vtx.p[1] + n[1] / l * off, vtx.p[2] + n[2] / l * off); nor.push(n[0] / l, n[1] / l, n[2] / l); uv.push(vtx.uv[0], vtx.uv[1]); wpos.push(vtx.w[0], vtx.w[1], vtx.w[2]); const e = Object.entries(vtx.sk).sort((x, y) => y[1] - x[1]).slice(0, 4); const sum = e.reduce((a, [, w]) => a + w, 0) || 1; for (let k = 0; k < 4; k++) { ski.push(e[k] ? +e[k][0] : 0); skw.push(e[k] ? e[k][1] / sum : 0); } return k; };
      const vOf = i => { if (cache.has(i)) return cache.get(i); const k = emit(base(i)); cache.set(i, k); return k; };
      const mix = (i, j) => { const t = val[i] / (val[i] - val[j]); const A = base(i), Bv = base(j); const sk = {}; Object.entries(A.sk).forEach(([b, w]) => { sk[b] = (sk[b] || 0) + w * (1 - t); }); Object.entries(Bv.sk).forEach(([b, w]) => { sk[b] = (sk[b] || 0) + w * t; }); return emit({ p: A.p.map((x, q) => x + (Bv.p[q] - x) * t), n: A.n.map((x, q) => x + (Bv.n[q] - x) * t), uv: A.uv.map((x, q) => x + (Bv.uv[q] - x) * t), sk, w: A.w.map((x, q) => x + (Bv.w[q] - x) * t) }); };
      const edgeKey = (i, j) => i < j ? i + '_' + j : j + '_' + i, ecache = new Map();
      const cut = (i, j) => { const k = edgeKey(i, j); if (ecache.has(k)) return ecache.get(k); const r = mix(i, j); ecache.set(k, r); return r; };
      for (let t = 0; t < idx.length; t += 3) {
        const tri = [idx[t], idx[t + 1], idx[t + 2]], ins = tri.map(i => val[i] > 0), n = ins.filter(Boolean).length;
        if (n === 0) continue;
        if (n === 3) { ind.push(vOf(tri[0]), vOf(tri[1]), vOf(tri[2])); continue; }
        // Dreieck an der Kante abschneiden (Reihenfolge bleibt erhalten)
        const poly = [];
        for (let q = 0; q < 3; q++) { const a = tri[q], b = tri[(q + 1) % 3]; if (val[a] > 0) poly.push(vOf(a)); if ((val[a] > 0) !== (val[b] > 0)) poly.push(cut(a, b)); }
        for (let q = 1; q + 1 < poly.length; q++) ind.push(poly[0], poly[q], poly[q + 1]);
      }
      if (!ind.length) return;
      const g2 = new T.BufferGeometry();
      g2.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g2.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g2.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g2.setAttribute('skinIndex', new T.Uint16BufferAttribute(ski, 4)); g2.setAttribute('skinWeight', new T.Float32BufferAttribute(skw, 4)); g2.setIndex(ind);
      const gm = avkGarmentMat(o, g);
      // Muster in echter Größe: UVs um Bein/Arm bzw. den Rumpf herum abgewickelt (gleich große Maschen überall)
      if (gm.map && (gm.map.userData.rep || gm.map.userData.repV)) avkGarmentUV(g2, wpos, g, R);
      const mesh = new T.SkinnedMesh(g2, gm); mesh.name = 'avkGen' + gi; mesh.userData.garment = g.t; mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true;
      o.parent.add(mesh); mesh.bind(o.skeleton, o.bindMatrix); mesh.position.copy(o.position); mesh.quaternion.copy(o.quaternion); mesh.scale.copy(o.scale);
      U.outfitMeshes.push(mesh);
    });
  });
}
function avkHumanName(vrm, bone) {
  const U = vrm.scene.userData;
  if (!U.humanNames) { U.humanNames = new Map(); try { const hb = vrm.humanoid.humanBones || vrm.humanoid.rawHumanBones; Object.entries(hb).forEach(([k, v]) => { if (v && v.node) U.humanNames.set(v.node, k); }); } catch (e) { quietErr(e); } }
  // nicht-menschliche Knochen (z. B. Brust-Federn): Name des nächsten menschlichen Elternknochens
  let b = bone; while (b && !U.humanNames.has(b)) b = b.parent;
  return b ? U.humanNames.get(b) : '';
}
function avkGarmentMat(src, g) {
  const T = AV.T, base = [].concat(src.material)[0];
  let m;
  try { m = base.clone(); } catch (e) { m = new T.MeshStandardMaterial(); }
  m.userData = {};   // Merker der Haut (Öl, Umfärben) nicht mitnehmen - sonst rechnet der Glanz mit kaputten Werten
  m.name = 'avkGarment';
  const col = new T.Color(g.c || '#202020');
  m.map = g.p === 'stripes' ? avkStripeTex(g.c || '#202020') : null;
  if (m.isMToonMaterial) {
    m.color.copy(g.p === 'stripes' ? new T.Color('#ffffff') : col); if (m.shadeColorFactor) m.shadeColorFactor.copy(col.clone().multiplyScalar(0.55));
    if ('shadeMultiplyTexture' in m) m.shadeMultiplyTexture = null; if ('matcapTexture' in m) { m.matcapTexture = null; }
    if (m.matcapFactor) m.matcapFactor.setRGB(g.p === 'satin' ? 0.45 : 0, g.p === 'satin' ? 0.45 : 0, g.p === 'satin' ? 0.45 : 0);
    if (g.p === 'satin' && AVK.oilCap) m.matcapTexture = avkOilMatcap();
    if ('rimMultiplyTexture' in m) m.rimMultiplyTexture = null; if ('emissiveMap' in m) m.emissiveMap = null; if (m.emissive) m.emissive.setRGB(0, 0, 0);
  } else { m.color = col; m.roughness = g.p === 'satin' ? 0.25 : 0.6; }
  const pat = g.p === 'lace' || g.p === 'net' ? avkPatternTex(g.p) : null;
  if (pat) { m.map = pat; m.alphaTest = 0.5; m.side = T.DoubleSide; } else m.alphaTest = 0;
  const op = g.o === undefined ? 1 : g.o;
  m.transparent = op < 0.99; m.opacity = op; m.depthWrite = op >= 0.99;
  if (!pat) m.side = T.FrontSide; m.needsUpdate = true;
  return m;
}
// Rock: Kegel von der Taille, an Hüfte und Oberschenkeln aufgehängt (schwingt mit den Beinen)
function avkSkirt(vrm, R, g) {
  const T = AV.T, V = (x, y, z) => new T.Vector3(x, y, z), { L, s, fwd, side } = R;
  const body = R.meshes[0]; if (!body) return null;
  const o = body.o, bones = o.skeleton.bones;
  const raw = n => vrm.humanoid.getRawBoneNode(n), bi = n => bones.indexOf(raw(n));
  const iH = bi('hips'), iL = bi('leftUpperLeg'), iR = bi('rightUpperLeg'); if (iH < 0) return null;
  const top = L.hips.y + 0.06 * s, len = (g.len || 0.28) * s;
  // Hüftumfang in Rockhöhe messen
  let rMax = 0.11 * s; body.wp && (() => { let m = 0; for (let i = 0; i < body.wp.length; i += 3) { const y = body.wp[i + 1]; if (y < top - 0.12 * s || y > top) continue; const d = V(body.wp[i] - L.hips.x, 0, body.wp[i + 2] - L.hips.z).length(); if (d < 0.25 * s) m = Math.max(m, d); } if (m > 0) rMax = m; })();
  const NA = 40, NY = 10, pos = [], ski = [], skw = [], ind = [], uv = [];
  const c0 = V(L.hips.x, 0, L.hips.z);
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NA; i++) {
    const u = i / NA, v = j / NY, a = u * Math.PI * 2;
    const r = (rMax + 0.008 * s) * (1 + v * (g.flare === undefined ? 0.24 : g.flare)) + 0.011 * s * Math.sin(a * 11) * Math.pow(v, 1.3);
    const dir = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(fwd, Math.sin(a));
    const p = c0.clone().addScaledVector(dir, r); p.y = top - len * v;
    pos.push(p.x, p.y, p.z); uv.push(u * 4, v);
    // Gewichte: oben Hüfte, nach unten zunehmend das Bein auf dieser Seite (vorn/seitlich), hinten bleibt Hüfte
    const sideAmt = Math.cos(a), legW = Math.min(0.92, v * 1.15) * (0.4 + 0.6 * Math.max(0, Math.sin(a) * 0.5 + 0.5));
    const leg = sideAmt >= 0 ? iL : iR;
    ski.push(iH, leg >= 0 ? leg : iH, 0, 0); skw.push(1 - (leg >= 0 ? legW : 0), leg >= 0 ? legW : 0, 0, 0);
  }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + NA + 1; ind.push(a, b, a + 1, a + 1, b, b + 1); }
  // in den Bind-Raum des Körpers: je Vertex die Skinning-Matrix (Ruhehaltung) umkehren
  const pose = vrm.humanoid.getNormalizedPose ? vrm.humanoid.getNormalizedPose() : null;
  vrm.humanoid.resetNormalizedPose(); vrm.update(0); vrm.scene.updateMatrixWorld(true);
  const BM = k => new T.Matrix4().multiplyMatrices(o.matrixWorld, o.bindMatrixInverse).multiply(bones[k].matrixWorld).multiply(o.skeleton.boneInverses[k]).multiply(o.bindMatrix);
  const cache = {};
  for (let k = 0, vi = 0; k < pos.length; k += 3, vi++) {
    const M = new T.Matrix4().set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    for (let q = 0; q < 2; q++) { const w = skw[vi * 4 + q], bk = ski[vi * 4 + q]; if (!w) continue; const Mk = cache[bk] || (cache[bk] = BM(bk)); for (let e = 0; e < 16; e++) M.elements[e] += Mk.elements[e] * w; }
    const p = V(pos[k], pos[k + 1], pos[k + 2]).applyMatrix4(M.invert()); pos[k] = p.x; pos[k + 1] = p.y; pos[k + 2] = p.z;
  }
  if (pose) vrm.humanoid.setNormalizedPose(pose); vrm.update(0);
  const g2 = new T.BufferGeometry(); g2.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g2.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g2.setAttribute('skinIndex', new T.Uint16BufferAttribute(ski, 4)); g2.setAttribute('skinWeight', new T.Float32BufferAttribute(skw, 4)); g2.setIndex(ind); g2.computeVertexNormals();
  const mat = avkGarmentMat(o, g); mat.side = T.DoubleSide;
  const mesh = new T.SkinnedMesh(g2, mat); mesh.name = 'avkGenR'; mesh.userData.garment = 'skirt'; mesh.frustumCulled = false; mesh.castShadow = true;
  o.parent.add(mesh); mesh.bind(o.skeleton, o.bindMatrix); mesh.position.copy(o.position); mesh.quaternion.copy(o.quaternion); mesh.scale.copy(o.scale);
  return mesh;
}

// =================== Anime aus dem Originalbild ableiten ===================
// Das Bild der Figur und die Vorschaubilder deiner VRM-Modelle gehen an das Bild-Modell: es wählt das Modell mit
// der passendsten Frisur und liest Haar-, Augen-, Hautfarbe, Figur, Elfenohren und die Kleidung auf dem Bild aus.
function avkHexRgb(hex) { const n = parseInt(String(hex).replace('#', ''), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
function avkHexToHsl(hex) { const [r, g, b] = avkHexRgb(hex); const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0; if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; } return { h, s, l }; }
// Ein Blatt aus Porträt (links) und nummerierten Vorschaubildern (rechts, Raster)
async function avkSheet(main, thumbs) {
  const load = src => new Promise((res) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  const H = 768, mi = await load(main); const mw = mi ? Math.round(H * mi.width / mi.height) : H;
  const n = thumbs.length, cols = n > 6 ? 3 : n > 2 ? 2 : n ? 1 : 0, rows = cols ? Math.ceil(n / cols) : 0, cell = rows ? Math.floor(H / rows) : 0;
  const c = document.createElement('canvas'); c.width = Math.min(2048, mw + cols * cell); c.height = H; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, H);
  if (mi) g.drawImage(mi, 0, 0, mw, H);
  for (let i = 0; i < n; i++) { const im = await load(thumbs[i]); const x = mw + (i % cols) * cell, y = Math.floor(i / cols) * cell; if (im) { const s = Math.min(cell / im.width, cell / im.height); g.drawImage(im, x + (cell - im.width * s) / 2, y + (cell - im.height * s) / 2, im.width * s, im.height * s); } g.strokeStyle = '#888'; g.strokeRect(x + 0.5, y + 0.5, cell - 1, cell - 1); g.fillStyle = '#d00'; g.font = `bold ${Math.max(18, cell * 0.16 | 0)}px sans-serif`; g.fillText(String(i + 1), x + 6, y + Math.max(20, cell * 0.17)); }
  return c.toDataURL('image/jpeg', 0.85);
}
async function avkAnimeFromImage(figId, onMsg, opts) {
  opts = opts || {};
  const say = t => { try { onMsg && onMsg(t); } catch (e) { quietErr(e); } };
  const f = getFigure(figId), v = f && latestVersion(f); if (!v) throw new Error('Figur nicht gefunden');
  const url = v.imageKey ? await loadFullImage(v.imageKey).catch(() => null) : (v.image || null);
  if (!url) throw new Error('Diese Figur hat noch kein Bild');
  const recs = [];
  for (const m of await avList()) { if (m.key === '__kit') continue; const r = await avGet(m.key).catch(() => null); if (r && r.blob) recs.push({ key: m.key, name: r.name || m.name || 'Modell', thumb: r.thumb || '', sexual: (r.meta || {}).sexual }); }
  if (!recs.length) throw new Error('Lade zuerst mindestens ein VRM-Modell (⚙ → 3D-Modelle)');
  // Modelle ohne Vorschaubild: eingebautes Bild aus der VRM-Datei holen
  for (const r of recs) { if (r.thumb) continue; try { const rec = await avGet(r.key); const t = await avThumbFromBuf(await rec.blob.arrayBuffer()); if (t) { r.thumb = t; await avSetRec(r.key, { thumb: t, thumbTried: true }); } } catch (e) { quietErr(e); } }
  const cands = recs.filter(r => r.thumb).slice(0, 10);
  say('Ich schaue mir ihr Bild an …');
  // viele Bild-Modelle nehmen nur EIN Bild je Anfrage: Porträt links, nummerierte Modelle rechts auf ein Blatt
  const imgs = [await avkSheet(url, cands.map(c => c.thumb))];
  const G = AVK_GARMENTS.map(g => g[0]).join('|'), Pt = AVK_PATTERNS.map(p => p[0]).join('|');
  const sys = `Du bekommst ein Bild. Links (großes Feld) ist eine erwachsene Person, nach der eine Anime-Figur (VRM) gestaltet wird - im Folgenden „Bild 1".${cands.length ? ` Rechts daneben stehen kleine, rot nummerierte Vorschaubilder vorhandener Anime-Modelle (Nr. 1 bis ${cands.length}): ${cands.map((c, i) => `Nr. ${i + 1} ${c.sexual === false ? '(bleibt immer angezogen)' : '(frei)'}`).join(', ')}. Bei ähnlicher Frisur bevorzuge ein „(frei)"-Modell.` : ''}
Lies aus Bild 1 ab und antworte NUR als JSON-Objekt:
{"hairColor":"#rrggbb","eyeColor":"#rrggbb","skin":"pale|fair|olive|tan|brown|dark","elf":true|false,"bust":"small|medium|large|very large","body":"slim|athletic|curvy|voluptuous","hips":"narrow|medium|wide","outfit":[{"t":"${G}","c":"#rrggbb","p":"${Pt}","o":0.3-1}],${cands.length ? '"model":Nummer des Modells mit der ähnlichsten Frisur (Länge, Form, Pony, Zöpfe),' : ''}"reason":"kurz"}
Regeln: Farben als Hex so, wie sie wirken (Haare: Mittelton, nicht Glanzlichter). "elf": true nur bei spitzen Ohren. "outfit": nur Kleidungsstücke, die im Bild zu sehen sind, sonst []; ein Kleid = "bodysuit" + "skirt"; Unterwäsche aus Spitze = "lace", Netzstrümpfe = "net", glänzend = "satin"; "o" < 1 nur bei durchsichtigem Stoff.`;
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  const raw = await callProvider(provider, sys, [{ role: 'user', content: 'Hier die Bilder.', images: imgs }], 0.2, taskBudget('vision', 700), { task: 'vision' });
  const j = parseJsonLoose(raw) || {};
  if (!j.hairColor && !j.eyeColor) throw new Error('Das Bild-Modell hat nicht geantwortet (Einstellungen → Modelle je Aufgabe → „Bilder verstehen")');
  // Modell wählen
  let pick = cands[(+j.model || 1) - 1] || cands[0] || recs[0];
  const curKey = avMap()[figId]; if (!j.model && curKey) pick = recs.find(r => r.key === curKey) || pick;
  // Aussehen
  const L = Object.assign({}, LOOK_DEF, { auto: false, cloth: {} });
  if (/^#[0-9a-f]{6}$/i.test(j.hairColor || '')) {
    // nächstgelegene benannte Haarfarbe -> bewährte Einstellung (direkte Werte färbten zu kräftig)
    const want = avkHexRgb(j.hairColor); let best = null, bd = 1e9;
    Object.entries(AVK_HAIR).forEach(([name, hex]) => { const c = avkHexRgb(hex), d = (c[0] - want[0]) ** 2 + (c[1] - want[1]) ** 2 + (c[2] - want[2]) ** 2; if (d < bd) { bd = d; best = name; } });
    const tmp = avkLookFromPhantomPh({ hairColor: best });
    if (tmp.hairAmt) Object.assign(L, { hairHue: tmp.hairHue, hairSat: tmp.hairSat, hairLight: tmp.hairLight, hairAmt: tmp.hairAmt });
  }
  if (/^#[0-9a-f]{6}$/i.test(j.eyeColor || '')) { const h = avkHexToHsl(j.eyeColor); Object.assign(L, { eyeHue: Math.round(h.h * 360), eyeSat: Math.max(0.2, Math.min(0.85, h.s)), eyeAmt: 0.85 }); }
  const sk = { pale: [0.02, -0.1], olive: [0.42, 0.2], tan: [0.58, 0.2], brown: [0.8, 0.1], dark: [0.97, 0] }[j.skin];
  if (sk) Object.assign(L, { tone: sk[0], skinWarm: sk[1], toneAmt: 0.9 });
  L.bust = { small: 0.85, medium: 1, large: 1.28, 'very large': 1.45 }[j.bust] || 1;
  if (j.body === 'slim') Object.assign(L, { waist: 0.92, thigh: 0.93, hips: 0.96, arm: 0.94 });
  else if (j.body === 'athletic') Object.assign(L, { waist: 0.95, shoulder: 1.04, thigh: 1.03 });
  else if (j.body === 'curvy') Object.assign(L, { waist: 0.92, hips: 1.1, thigh: 1.08, butt: 1.08 });
  else if (j.body === 'voluptuous') Object.assign(L, { waist: 0.88, hips: 1.15, thigh: 1.1, butt: 1.12 });
  if (j.hips === 'wide') L.hips = (L.hips || 1) * 1.06; else if (j.hips === 'narrow') L.hips = (L.hips || 1) * 0.95;
  L.elf = j.elf ? 1 : 0;
  const okT = new Set(AVK_GARMENTS.map(g => g[0])), okP = new Set(AVK_PATTERNS.map(p => p[0]));
  L.outfit = (Array.isArray(j.outfit) ? j.outfit : []).filter(g => g && okT.has(g.t)).slice(0, 6).map(g => ({ t: g.t, c: /^#[0-9a-f]{6}$/i.test(g.c || '') ? g.c : '#222222', p: okP.has(g.p) ? g.p : 'plain', o: Math.max(0.3, Math.min(1, +g.o || 1)), len: g.t === 'skirt' ? 0.3 : undefined }));
  // anwenden: Modell zuordnen, eigene Kleidung des Modells aus (sofern erlaubt), Aussehen speichern, anzeigen
  avSetMap(figId, pick.key);
  // eigene Kleidung des Modells weg (die Figur trägt das Outfit aus ihrem Bild) - „angezogen“ heißt dann: im Outfit
  if (pick.sexual !== false) { L.ownClothOff = true; avkSetNude(pick.key, false, figId); }
  L.fromImage = v.imageKey || (v.image || '').slice(-40);
  avkLookSet(figId, pick.key, L);
  if (opts.show !== false && AV.open) { say('Anime-Figur wird gebaut …'); AV.key = null; await avShowFigure(figId); }
  try { logEvent('msg', { role: 'system', text: `3D: Anime aus Bild für ${v.name}: Modell „${pick.name}"${j.reason ? ' - ' + j.reason : ''}` }); } catch (e) { quietErr(e); }
  say('Fertig - mit ✏️ kannst du alles weiter anpassen');
  return { model: pick.name, look: L, reason: j.reason || '' };
}

// =================== Kleidung nach dem Gespräch: ausziehen und wieder anziehen ===================
const AVK_STRIP_OFF = /\b(zieht|zog|streift|streifte|schlüpft|schlüpfte|lässt|ließ|knöpft|knöpfte|öffnet|öffnete|hakt|hakte|reißt|riss)\b[^.!?]{0,60}\b(aus|ab|herunter|runter|hinunter|fallen|auf|von sich)\b|\b(nackt|splitterfasernackt|entkleidet sich|zieht sich aus|ausgezogen|oben ohne|ohne bh|ohne höschen|ohne slip)\b/i;
const AVK_STRIP_ON = /\b(zieht|zog|streift|streifte|schlüpft|schlüpfte)\b[^.!?]{0,60}\b(an|über|wieder an|hinein|rein)\b|\b(zieht sich (wieder )?an|angezogen|bekleidet sich)\b/i;
const AVK_STRIP_PART = [['top', /\b(bh|oberteil|top|bluse|shirt|hemd|korsett|korsage|büstenhalter|träger)\b/i], ['bottom', /\b(höschen|slip|string|tanga|unterhose|rock|hose|shorts|hotpants|panty|panties)\b/i], ['legs', /\b(strümpf\w*|strumpf\w*|socken|schuhe|stiefel|strapse)\b/i], ['all', /\b(kleid|alles|komplett|ganz|nackt|kleidung|klamotten|sachen)\b/i]];
function avkStripFromText(tx) {
  if (!AVK.on || !AVK.vrmMode || !AV.vrm) return null;
  const off = AVK_STRIP_OFF.test(tx), on = !off && AVK_STRIP_ON.test(tx);
  if (!off && !on) return null;
  // nur wenn von Kleidung die Rede ist (sonst z. B. „zieht dich aus" = deine Kleidung, „lässt los")
  if (!/\b(sich|ihr|ihre|ihren|ihrem|den|das|die)\b/i.test(tx) && !/nackt|oben ohne/i.test(tx)) return null;
  if (/\b(dich|dir|deine|deinen|dein)\b[^.!?]{0,25}\b(aus|an)\b/i.test(tx) && !/\bsich\b/i.test(tx)) return null;
  const parts = AVK_STRIP_PART.filter(([, rx]) => rx.test(tx)).map(([k]) => k);
  // ohne Kleidungswort nur bei eindeutigen Wendungen (sonst z. B. „zieht dich an sich")
  if (!parts.length && !(off ? /nackt|zieht sich aus|entkleidet sich|ausgezogen|oben ohne/i : /zieht sich (wieder )?an|angezogen|bekleidet sich/i).test(tx)) return null;
  return { mode: off ? 'off' : 'on', parts: parts.length && !parts.includes('all') ? parts : ['top', 'bottom', 'legs'] };
}
// Kleidungsstücke der Figur nach Bereich (Modell-eigene und selbst entworfene)
function avkStripPieces(vrm) {
  const out = [], part = n => /bra|top|shirt|jacket|coat|onepiece|dress|kleid|tops|choker|glove/i.test(n) ? 'top' : /under|pant|skirt|bottom|short|slip/i.test(n) ? 'bottom' : /sock|shoe|boot|stocking|leg/i.test(n) ? 'legs' : 'other';
  try { avkClothList(vrm).forEach((meshes, n) => { if (/accessor|ear|tail|horn|hat|ribbon/i.test(n)) return; const p = /onepiece|dress|kleid/i.test(n) ? 'dress' : part(n); out.push({ name: n, meshes, part: p, gen: false }); }); } catch (e) { quietErr(e); }
  (vrm.scene.userData.outfitMeshes || []).forEach(m => { const g = m.userData.garment || ''; const p = /bra|top|bodysuit|choker|gloves/.test(g) ? (g === 'bodysuit' ? 'dress' : 'top') : /panties|shorts|skirt/.test(g) ? 'bottom' : 'legs'; out.push({ name: g, meshes: [m], part: p, gen: true }); });
  return out;
}
function avkStripStart(mode, parts) {
  const vrm = AV.vrm; if (!vrm || AVK.strip || AVKE.on) return;
  if (mode === 'off' && AVK.lic) { avHint('Die Lizenz dieses Modells erlaubt kein Ausziehen'); return; }
  const want = new Set(parts || ['top', 'bottom', 'legs']); if (want.has('top') || want.has('bottom')) want.add('dress');
  const order = { dress: 0, top: 0, bottom: 1, legs: 2, other: 3 };
  let pcs = avkStripPieces(vrm).filter(p => want.has(p.part));
  pcs = pcs.filter(p => mode === 'off' ? p.meshes.some(m => m.visible) : p.meshes.some(m => !m.visible));
  // Anziehen: auch Stücke, die gerade über „ausgezogen" versteckt sind
  if (mode === 'on' && !pcs.length) { if (avkVrmNude(AV.key, {})) avkSetNude(AV.key, false); pcs = avkStripPieces(vrm).filter(p => want.has(p.part) && p.meshes.some(m => !m.visible)); }
  if (!pcs.length) return;
  // Anziehen: hat sie selbst entworfene Kleidung, kommt nur diese wieder an (nicht doppelt mit der Modell-Kleidung)
  if (mode === 'on' && pcs.some(p => p.gen)) pcs = pcs.filter(p => p.gen);
  pcs.sort((x, y) => mode === 'off' ? order[x.part] - order[y.part] : order[y.part] - order[x.part]);
  const D = 5.2, slots = pcs.length;
  pcs.forEach((p, i) => { p.at = 0.9 + (D - 2.2) * (slots > 1 ? i / (slots - 1) : 0.5); p.done = false; p.meshes.forEach(m => { if (!m.userData.stripMat) { m.material = [].concat(m.material).map(x => x.clone()); if (m.material.length === 1) m.material = m.material[0]; m.userData.stripMat = true; } [].concat(m.material).forEach(mm => { mm.userData.op0 = mm.userData.op0 === undefined ? (mm.opacity === undefined ? 1 : mm.opacity) : mm.userData.op0; }); if (mode === 'on') { m.visible = true; [].concat(m.material).forEach(mm => { mm.transparent = true; mm.opacity = 0; mm.needsUpdate = true; }); } }); });
  AVK.strip = { mode, pcs, t: 0, dur: D };
  try { if (AVK.react) AVK.react(mode === 'off' ? 'user' : 'user'); } catch (e) { quietErr(e); }
}
function avkStripStep(dt) {
  const S = AVK.strip; if (!S) return;
  S.t += dt;
  S.pcs.forEach(p => {
    const k = Math.max(0, Math.min(1, (S.t - p.at) / 0.8)), op = S.mode === 'off' ? 1 - k : k;
    p.meshes.forEach(m => [].concat(m.material).forEach(mm => { const o0 = mm.userData.op0 === undefined ? 1 : mm.userData.op0; if (k > 0 && k < 1) { mm.transparent = true; mm.depthWrite = false; mm.opacity = o0 * op; } }));
    if (k >= 1 && !p.done) {
      p.done = true;
      p.meshes.forEach(m => { m.visible = S.mode === 'on'; [].concat(m.material).forEach(mm => { const o0 = mm.userData.op0 === undefined ? 1 : mm.userData.op0; mm.opacity = o0; mm.transparent = o0 < 0.99; mm.depthWrite = o0 >= 0.99; mm.needsUpdate = true; }); });
      // merken: Modell-Kleidung über die Ausgezogen-Einstellung bzw. das Stück, eigene Kleidung über „an/aus" im Aussehen
      try {
        if (!p.gen) { const L = AVK.look || {}; L.cloth = L.cloth || {}; if (S.mode === 'off') L.cloth[p.name] = false; else delete L.cloth[p.name]; }
        else { const L = AVK.look; if (L && L.outfit) L.outfit.forEach(g => { if (g.t === p.name) g.on = S.mode === 'on'; }); }
        if (AVK.look && AV.key) avkLookSet(AV.figId || AVK.figId, AV.key, Object.assign({}, AVK.look, { auto: false }));
      } catch (e) { quietErr(e); }
    }
  });
  if (S.t > S.dur) {
    AVK.strip = null;
    if (S.mode === 'off' && avkStripPieces(AV.vrm).every(p => !p.meshes.some(m => m.visible))) avkSetNude(AV.key, true);
  }
}

// Zylinder-Abwicklung um die passende Körperachse: u = Umfangsweg, v = Länge (in Musterkacheln)
function avkGarmentUV(geo, wpos, g, R) {
  const T = AV.T, V = (x, y, z) => new T.Vector3(x, y, z), L = R.L, s = R.s;
  const cell = g.p === 'net' ? 0.011 * s : g.p === 'lace' ? 0.045 * s : g.p === 'stripes' ? 0.08 * s : 0.05 * s;   // Größe einer Kachel
  const tile = g.p === 'net' ? 8 : 1;   // Netz-Kachel enthält 8 Maschen
  const ua = geo.attributes.uv, n = ua.count, per = new Float32Array(n);
  const axes = [];
  const leg = sg => { const hip = sg > 0 ? L.hipL : L.hipR; const knee = sg > 0 ? L.kneeL : L.kneeL.clone().setX(2 * L.hips.x - L.kneeL.x); const foot = sg > 0 ? L.footL : L.footL.clone().setX(2 * L.hips.x - L.footL.x); return { a: hip, b: foot }; };
  if (/stockings/.test(g.t)) { axes.push(leg(1), leg(-1)); }
  else if (/gloves/.test(g.t)) { const sh = L.shL, hd = L.handL; axes.push({ a: sh, b: hd }, { a: L.shR, b: hd.clone().add(L.shR.clone().sub(sh)) }); }
  else axes.push({ a: L.neck, b: L.hips.clone().add(V(0, -0.15 * s, 0)) });
  const fwd = R.fwd;
  for (let i = 0; i < n; i++) {
    const p = V(wpos[i * 3], wpos[i * 3 + 1], wpos[i * 3 + 2]);
    // nächste Achse
    let best = null, bd = 1e9;
    axes.forEach(ax => { const d = ax.b.clone().sub(ax.a), k = Math.max(0, Math.min(1, p.clone().sub(ax.a).dot(d) / d.lengthSq())); const c = ax.a.clone().addScaledVector(d, k); const dist = c.distanceTo(p); if (dist < bd) { bd = dist; best = { ax, d, k, c }; } });
    const dir = best.d.clone().normalize(), rad = p.clone().sub(best.c); rad.sub(dir.clone().multiplyScalar(rad.dot(dir)));
    const e1 = fwd.clone().sub(dir.clone().multiplyScalar(fwd.dot(dir))).normalize(), e2 = dir.clone().cross(e1);
    const ang = Math.atan2(rad.dot(e2), rad.dot(e1)), r = Math.max(0.01 * s, rad.length());
    const u = ang * r / (cell * tile), v = best.k * best.d.length() / (cell * tile);
    ua.setXY(i, u, v); per[i] = 2 * Math.PI * r / (cell * tile);
  }
  // Naht hinten: Dreiecke, die über die Naht laufen, bekommen eigene Vertices mit verschobenem u (kein Schmierstreifen)
  const idx = geo.index.array, names = Object.keys(geo.attributes), arrs = {}, add = [];
  names.forEach(k => { arrs[k] = Array.from(geo.attributes[k].array); });
  let next = n;
  const dup = (i, du) => { names.forEach(k => { const at = geo.attributes[k], sz = at.itemSize; for (let c = 0; c < sz; c++) arrs[k].push(arrs[k][i * sz + c]); }); arrs.uv[next * 2] += du; return next++; };
  const newIdx = Array.from(idx);
  for (let t = 0; t < newIdx.length; t += 3) {
    const tri = [newIdx[t], newIdx[t + 1], newIdx[t + 2]], us = tri.map(i => arrs.uv[i * 2]), P0 = per[tri[0]] || 1;
    if (Math.max(...us) - Math.min(...us) > P0 * 0.5) tri.forEach((i, q) => { if (us[q] < 0) newIdx[t + q] = dup(i, per[i]); });
  }
  if (next > n) {
    names.forEach(k => { const at = geo.attributes[k]; const A = at.array.constructor; geo.setAttribute(k, new T.BufferAttribute(new A(arrs[k]), at.itemSize, at.normalized)); });
    geo.setIndex(newIdx);
  }
  geo.attributes.uv.needsUpdate = true;
}

// =================== Eigene Texturen: Haut-Ebenen und Normal-Map (für VRoid-Modelle) ===================
// Die Bilder liegen in der Modell-Datenbank (IndexedDB) unter „__layer_<id>"; geladen werden sie einmal als Bild.
AVK.layerImg = AVK.layerImg || {};
async function avkLayersLoad(L) {
  const ids = (L.layers || []).map(x => x.id).concat(L.normal ? [L.normal.id] : []);
  let loaded = false;
  for (const id of ids) {
    if (AVK.layerImg[id]) continue;
    try { const r = await avGet('__layer_' + id); if (r && r.blob) { AVK.layerImg[id] = await createImageBitmap(r.blob); loaded = true; } } catch (e) { quietErr(e); }
  }
  return loaded;
}
const AVK_LAYERED = new Map();
function avkLayeredMap(base, layers) {
  const use = layers.filter(x => AVK.layerImg[x.id]);
  if (!use.length || !base || !base.image) return base;
  const sig = base.uuid + '|' + use.map(x => x.id + ':' + (x.op === undefined ? 1 : x.op).toFixed(2)).join(',');
  if (AVK_LAYERED.has(sig)) return AVK_LAYERED.get(sig);
  const img = base.image, w = img.width || 2048, h = img.height || 2048;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.drawImage(img, 0, 0, w, h);
  use.forEach(x => { g.globalAlpha = x.op === undefined ? 1 : x.op; g.drawImage(AVK.layerImg[x.id], 0, 0, w, h); });
  g.globalAlpha = 1;
  const t = new AV.T.CanvasTexture(c); t.flipY = base.flipY; t.colorSpace = base.colorSpace; t.wrapS = base.wrapS; t.wrapT = base.wrapT; t.anisotropy = base.anisotropy || 4; t.needsUpdate = true;
  AVK_LAYERED.set(sig, t); return t;
}
const AVK_LAYERTEX = {};
function avkLayerTex(id, normal) {
  if (!AVK.layerImg[id]) return null;
  if (AVK_LAYERTEX[id]) return AVK_LAYERTEX[id];
  const t = new AV.T.Texture(AVK.layerImg[id]); t.flipY = false; t.colorSpace = normal ? AV.T.NoColorSpace : AV.T.SRGBColorSpace; t.needsUpdate = true;
  return (AVK_LAYERTEX[id] = t);
}
async function avkLayerAdd(file, kind) {
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  await avPut('__layer_' + id, { blob: file, name: file.name || 'Ebene', layer: true });
  AVK.layerImg[id] = await createImageBitmap(file);
  return id;
}
{
  // beim Anwenden: fehlende Ebenen nachladen und dann die Farben noch einmal setzen
  const oA = avkApplyLook;
  avkApplyLook = function (vrm, L, parts) {
    const r = oA.apply(this, arguments);
    if (L && ((L.layers && L.layers.length) || L.normal) && (!parts || parts.colors)) avkLayersLoad(L).then(ch => { if (ch && AV.vrm === vrm) oA.call(this, vrm, L, { colors: true }); }).catch(quietErr);
    return r;
  };
}

// =================== Neues Porträt -> passende Anime-Figur automatisch ===================
// Nach „Generieren" (oder Aussehen aus dem Bild): aus deinen VRM-Modellen das passendste wählen und an die Person anpassen.
async function avkAutoAnime(figId) {
  try {
    if (!figId || localStorage.getItem('companion_av3dAutoAnime') === 'false') return;
    const f = getFigure(figId), v = f && latestVersion(f); if (!v || v.isUser || v.isNarrator || !(v.imageKey || v.image)) return;
    if (v.gender && v.gender !== 'weiblich') return;
    const models = (await avList()).filter(m => m.key !== '__kit'); if (!models.length) return;
    // schon für genau dieses Bild gemacht? Dann nicht noch einmal
    const key = avMap()[figId]; const cur = key ? avkLookAll()[avkLookKey(figId, key)] : null;
    const tag = v.imageKey || (v.image || '').slice(-40); if (cur && cur.fromImage === tag) return;
    const r = await avkAnimeFromImage(figId, null, { show: false });
    try { logEvent('msg', { role: 'system', text: `3D: ${v.name} hat jetzt eine passende Anime-Figur (${r.model})` }); } catch (e) { quietErr(e); }
  } catch (e) { try { logEvent('msg', { role: 'system', text: '3D: Anime-Figur nicht abgeleitet - ' + e.message }); } catch (x) { quietErr(x); } }
}
{
  if (typeof generateCharacterImage === 'function') { const o = generateCharacterImage; generateCharacterImage = async function (c) { const r = await o.apply(this, arguments); try { if (c && c.figureId) setTimeout(() => avkAutoAnime(c.figureId), 1500); } catch (e) { quietErr(e); } return r; }; }
  if (typeof deriveFigureFromPortrait === 'function') { const o = deriveFigureFromPortrait; deriveFigureFromPortrait = async function (figure) { const r = await o.apply(this, arguments); try { if (figure && figure.id) setTimeout(() => avkAutoAnime(figure.id), 1500); } catch (e) { quietErr(e); } return r; }; }
}

// Mehrere VRM-Modelle auf einmal hinzufügen
function avPickFile(done) {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.vrm,model/gltf-binary,application/octet-stream'; inp.multiple = true;
  inp.onchange = async () => {
    const fs = [...(inp.files || [])]; if (!fs.length) return; let last = null, n = 0;
    for (const f of fs) { avHint(`Wird gespeichert … (${++n}/${fs.length})`); try { last = await avImport(f) || last; } catch (e) { alert(`${f.name}: konnte nicht gespeichert werden - ${e.message}`); } }
    if (last && done) done(last);
    if (fs.length > 1) avHint(`${fs.length} Modelle gespeichert`);
  };
  inp.click();
}


// ---------- Zweite Figur (Test) ----------
// Ist mehr als eine Figur im Chat, kniet die, die zuletzt gesprochen hat (außer der Hauptfigur), neben dir:
// atmet, blinzelt, schaut die Sprecherin an (oder dich, wenn sie selbst spricht), Mund nur zu ihrer eigenen Stimme.
// Eigene, schlanke Steuerung - die Hauptfigur mit Gerät, Händen und Stellungen bleibt unverändert.
const AVK2 = { vrm: null, figId: null, key: null, loading: false, checkAt: 0, t: 0, blinkAt: 2, blinkT: -1, last: {}, look: null };
function avk2Enabled() { return localStorage.getItem('companion_av3dSecond') === 'true'; }
function avk2Unload() {
  if (!AVK2.vrm) { AVK2.figId = AVK2.key = null; return; }
  try { AV.scene.remove(AVK2.vrm.scene); AV.V.VRMUtils.deepDispose(AVK2.vrm.scene); } catch (e) { quietErr(e); }
  AVK2.vrm = null; AVK2.figId = AVK2.key = null;
}
function avk2Pick() {
  if (typeof characters === 'undefined') return null;
  const main = AVK.figId || AV.figId;
  const fid = c => c.figureId || c.id;
  const cand = characters.filter(c => !c.isUser && !c.isNarrator && fid(c) && fid(c) !== main && avModelKeyFor(fid(c))).map(c => ({ id: fid(c), name: c.name }));
  if (!cand.length) return null;
  const sp = AV.speaker || '';
  const now = cand.find(c => c.name === sp || (c.name || '').split(' ')[0] === sp.split(' ')[0]);
  if (now) { AVK2.last[now.id] = Date.now(); }
  cand.sort((a, b) => (AVK2.last[b.id] || 0) - (AVK2.last[a.id] || 0));
  return cand[0];
}
async function avk2Load(figId, key) {
  AVK2.loading = true;
  try {
    const rec = await avGet(key); if (!rec || !rec.blob) throw new Error('Modell fehlt');
    const loader = new AV.GLTFLoader(); loader.register(p => new AV.V.VRMLoaderPlugin(p));
    const url = URL.createObjectURL(rec.blob); let gltf; try { gltf = await loader.loadAsync(url); } finally { URL.revokeObjectURL(url); }
    const vrm = gltf.userData.vrm; if (!vrm) throw new Error('keine VRM-Daten');
    try { AV.V.VRMUtils.removeUnnecessaryVertices(gltf.scene); AV.V.VRMUtils.combineSkeletons(gltf.scene); } catch (e) { quietErr(e); }
    AV.V.VRMUtils.rotateVRM0(vrm);
    vrm.scene.traverse(o => { o.frustumCulled = false; if (o.isMesh) { o.castShadow = true; } });
    if (!avk2Enabled() || !AVK.on) { try { AV.V.VRMUtils.deepDispose(vrm.scene); } catch (e) { quietErr(e); } return; }
    avk2Unload();
    AV.scene.add(vrm.scene); AVK2.vrm = vrm; AVK2.figId = figId; AVK2.key = key; AVK2.t = 0;
    AVK2.k0 = (vrm.meta && vrm.meta.metaVersion === '0') ? -1 : 1;
    AVK2.look = AVK2.look || new AV.T.Object3D(); if (!AVK2.look.parent) AV.scene.add(AVK2.look);
    if (vrm.lookAt) vrm.lookAt.target = AVK2.look;
    // Kleidung wie bei ihr eingestellt (je Figur)
    // Aussehen wie bei ihr eingestellt (Farben, Körperform, Elfenohren, Outfit) - teilen sich zwei Figuren ein Modell, sehen sie trotzdem verschieden aus
    try {
      const nude = avkVrmNude(key, rec.meta || {}, figId), L = avkLookGet(figId, key);
      try { avkApplyLook(vrm, L, { bones: true, colors: true, elf: true, outfit: true }); } catch (e) { avkLog('Zweite Figur, Aussehen: ' + e.message); }
      avkVrmClothes(vrm, nude); avkClothList(vrm).forEach((ms, n) => { if (avkClothHidden(L, n)) ms.forEach(o => { o.visible = false; }); });
      (vrm.scene.userData.outfitMeshes || []).forEach(m => { m.visible = !nude; });
    } catch (e) { quietErr(e); }
    const f = getFigure(figId), v = f && latestVersion(f); AVK2.name = v ? v.name : '';
    avkLog('Zweite Figur: ' + (AVK2.name || '?') + ' (' + (rec.name || 'Modell') + ')');
  } catch (e) { avkLog('Zweite Figur ließ sich nicht laden: ' + e.message); AVK2.failKey = key; }
  finally { AVK2.loading = false; }
}
function avk2Frame(dt, t) {
  if (!avk2Enabled() || !AVK.on || !AVK.vrmMode || !AVK.me || !AVK.me.B) { if (AVK2.vrm) avk2Unload(); return; }
  if (t > AVK2.checkAt && !AVK2.loading) {
    AVK2.checkAt = t + 1.5;
    const c = avk2Pick(), key = c && avModelKeyFor(c.id);
    if (!c) { if (AVK2.vrm) avk2Unload(); }
    else if ((c.id !== AVK2.figId || key !== AVK2.key) && key !== AVK2.failKey) avk2Load(c.id, key);
  }
  const vrm = AVK2.vrm; if (!vrm) return;
  const T = AV.T, V = (x, y, z) => new T.Vector3(x, y, z), k0 = AVK2.k0, Bn = n => vrm.humanoid.getNormalizedBoneNode(n);
  const R = (n, x, y, z) => { const b = Bn(n); if (b) b.rotation.set(x * k0, y, z * k0); };
  AVK2.t += dt; const tt = AVK2.t;
  // Haltung: kniend auf den Fersen, Hände auf den Oberschenkeln, leicht zu dir geneigt
  vrm.humanoid.resetNormalizedPose();
  const br = Math.sin(tt * 1.6) * 0.025;
  R('leftUpperLeg', -1.45, 0, 0.12); R('rightUpperLeg', -1.45, 0, -0.12); R('leftLowerLeg', 2.95, 0, 0); R('rightLowerLeg', 2.95, 0, 0);   // Schienbeine flach nach hinten (auf den Fersen)
  R('leftFoot', 0.9, 0, 0); R('rightFoot', 0.9, 0, 0);
  const lean = AVK2.lean || 0;   // liegt er, beugt sie sich zu ihm vor (sonst kommt ihre Hand nicht an seine Brust)
  R('spine', 0.12 + br + lean * 0.55, 0, 0); R('chest', 0.06 + br * 0.6 + lean * 0.35, 0, 0);
  { const A = window.__a2 || [0.35, -1.2, -1.1]; R('leftUpperArm', A[0], 0, A[1]); R('rightUpperArm', A[0], 0, -A[1]); R('leftLowerArm', 0, A[2], 0); R('rightLowerArm', 0, -A[2], 0); }
  // Platz: neben deiner Brust, auf der Seite, auf der die Hauptfigur nicht ist; Blick zu dir
  const HB = AVK.me.B.bones, wp = b => b ? b.getWorldPosition(V()) : null;
  const head = wp(HB['head']) || wp(Object.values(HB).find(b => /^head/.test(b.name))), uaL = wp(HB['upperarm01.L']), uaR = wp(HB['upperarm01.R']), hip = wp(HB['root']) || wp(Object.values(HB)[0]);
  if (!head || !uaL || !uaR) return;
  const chest = uaL.clone().lerp(uaR, 0.5).lerp(hip || uaL, 0.35);
  let side = uaL.clone().sub(uaR).setY(0); if (side.lengthSq() < 1e-6) side.set(1, 0, 0); side.normalize();
  const herHips = AV.vrm ? AV.vrm.humanoid.getNormalizedBoneNode('hips').getWorldPosition(V()) : null;
  if (herHips && herHips.clone().sub(chest).dot(side) > 0) side.negate();
  if (AVK2.sideSign === undefined) AVK2.sideSign = 1; const want = side.clone();
  AVK2.side = AVK2.side ? AVK2.side.lerp(want, Math.min(1, dt * 1.5)).normalize() : want;
  const bedY = AVK.room ? AVK.room.bed.position.y : 0;
  const spineDir = head.clone().sub(hip || chest); const lying = spineDir.lengthSq() > 1e-6 ? spineDir.normalize().y < 0.75 : chest.y - bedY < 0.4;;   // er liegt (oder lehnt): Wirbelsäule flacher als ~50°
  // Plätze je Stellung (wie man zwei Partnerinnen üblicherweise anordnet) - die Nebenfigur tut etwas statt nur dazuknien
  const mB = n => AV.vrm ? AV.vrm.humanoid.getNormalizedBoneNode(n) : null, mh = mB('head') ? mB('head').getWorldPosition(V()) : null, mhip = mB('hips') ? mB('hips').getWorldPosition(V()) : null;
  const along = head.clone().sub(hip || chest).setY(0); if (along.lengthSq() < 1e-6) along.set(0, 0, 1); along.normalize();
  const pov = AV.camMode === 0, ps = AVK.pose;
  let base, face = chest, leanT = lying ? 0.95 : 0.1, handOk = true, look0 = head;
  if (ps === 'ride' && !pov) { base = head.clone().addScaledVector(AVK2.side, 0.3).addScaledVector(along, -0.12); face = head; leanT = 1.05; }   // kniet an deinem Kopf, beugt sich zum Küssen herunter
  else if (ps === 'ride') { base = chest.clone().lerp(hip || chest, 0.5).addScaledVector(AVK2.side, 0.5); leanT = 0.3; }   // aus deinen Augen: neben deiner Brust (nicht vor der Kamera)
  else if (/Lie$/.test(ps)) { base = chest.clone().addScaledVector(AVK2.side, 0.33).addScaledVector(along, 0.05); face = head; leanT = 0.95; }   // neben deiner Brust, Gesicht zu deinem Hals
  else if (ps === 'doggy' && mh && mhip) { const mf = mh.clone().sub(mhip).setY(0); if (mf.lengthSq() < 1e-6) mf.set(0, 0, 1); mf.normalize(); base = mh.clone().addScaledVector(mf, 0.55); face = mh; leanT = 0.35; handOk = false; look0 = mh; }   // kniet vor der Hauptfigur, Gesicht zu ihr
  else if (ps === 'mission' && mh) { base = mh.clone().addScaledVector(AVK2.side, 0.38); face = mh; leanT = 0.6; handOk = false; look0 = mh; }   // neben ihrem Kopf
  else if (ps === 'carry') { base = chest.clone().addScaledVector(AVK2.side, 0.65); leanT = 0; handOk = false; }
  else base = chest.clone().addScaledVector(AVK2.side, lying ? 0.33 : 0.42);
  // aus deinen Augen nie direkt vor der Kamera
  if (pov && AV.camera) { const c = AV.camera.position, d = base.clone().sub(c).setY(0), L0 = d.length(); if (L0 < 0.5) base.add((L0 > 1e-3 ? d.multiplyScalar(1 / L0) : AVK2.side.clone()).multiplyScalar(0.5 - L0)); }
  // Boden unter ihr: auf dem Bett oder - stehst du davor - auf deiner Fußhöhe (vorher schwebte sie dann in Betthöhe neben dir)
  { const feet = Object.values(HB).filter(b => /^(foot|toe)/i.test(b.name)).map(b => b.getWorldPosition(V()).y); const footY = feet.length ? Math.min(...feet) : bedY; AVK2.ground = Math.min(bedY, footY - 0.02); }
  base.y = AVK2.ground;
  AVK2.pos = AVK2.pos && AVK2.posPose === ps ? AVK2.pos.lerp(base, Math.min(1, dt * 3)) : base.clone(); AVK2.posPose = ps;
  AVK2.lean = (AVK2.lean || 0) + (leanT - (AVK2.lean || 0)) * Math.min(1, dt * 2); AVK2.handOk = handOk; AVK2.look0 = look0;
  const pos = AVK2.pos.clone();
  vrm.scene.position.copy(pos);
  const toHim = face.clone().sub(pos).setY(0); vrm.scene.rotation.set(0, Math.atan2(toHim.x, toHim.z) + Math.PI, 0);
  // aus deinen Augen: ihr Kopf (nach dem Vorbeugen) mindestens 0,6 m von der Kamera - sonst rückt sie weiter weg
  if (pov && AV.camera) { vrm.scene.updateMatrixWorld(true); const hb = Bn('head'); if (hb) { const hp = hb.getWorldPosition(V()), c = AV.camera.position, d = hp.distanceTo(c); if (d < 0.6) { const dir = hp.clone().sub(c).setY(0); if (dir.lengthSq() < 1e-6) dir.copy(AVK2.side); dir.normalize(); const add = dir.multiplyScalar(0.6 - d + 0.05); AVK2.pos.add(add); vrm.scene.position.add(add); } } }
  vrm.scene.updateMatrixWorld(true);
  // Knie auf die Matratze
  { const ys = ['leftLowerLeg', 'rightLowerLeg', 'leftFoot', 'rightFoot', 'leftToes', 'rightToes'].map(n => Bn(n)).filter(Boolean).map(b => b.getWorldPosition(V()).y); if (ys.length) vrm.scene.position.y += (AVK2.ground !== undefined ? AVK2.ground : bedY) - Math.min(...ys) + 0.035; }   // nicht in der Hauptfigur: kommen deren Beine/Körper ihrem Rumpf oder Kopf zu nah (z. B. beim Tragen), rückt sie nach außen
  if (AV.vrm) { const mb = ['leftLowerLeg', 'rightLowerLeg', 'leftFoot', 'rightFoot'].map(n => AV.vrm.humanoid.getNormalizedBoneNode(n)).filter(Boolean).map(b => b.getWorldPosition(V()));
    const sb = ['hips', 'spine', 'chest', 'neck', 'head'].map(n => Bn(n)).filter(Boolean).map(b => b.getWorldPosition(V()));
    let need = -1; for (const a of mb) for (const b of sb) need = Math.max(need, 0.14 - a.distanceTo(b));
    AVK2.push = (AVK2.push || 0) + (need > 0 ? need : need < -0.06 ? -0.03 : 0) * Math.min(1, dt * 6); AVK2.push = Math.max(0, Math.min(0.5, AVK2.push));
    if (AVK2.push > 0.001) { vrm.scene.position.addScaledVector(AVK2.side, AVK2.push); vrm.scene.updateMatrixWorld(true); } }
  // Knie und Füße auf die Matratze
  // Hand auf seiner Brust: die ihm nähere Hand legt sich locker auf (nur wenn erreichbar), streichelt leicht
  try { avk2Hand(vrm, Bn, chest, head, dt, tt); } catch (e) { if (!AVK2.handErr) { AVK2.handErr = 1; avkLog('Zweite Figur, Hand: ' + e.message); } }
  // Blick: spricht sie selbst, schaut sie dich an - sonst die Sprecherin
  const mainName = (latestVersion(getFigure(AVK.figId) || { versions: [] }) || {}).name;
  const mineTalking = !!(AVK2.name && AV.speaker === AVK2.name && typeof someoneSpeaking === 'function' && someoneSpeaking());
  const lookAt = !mineTalking && AV.speaker === mainName && AV.vrm ? AV.vrm.humanoid.getNormalizedBoneNode('head').getWorldPosition(V()) : mineTalking ? head : (AVK2.look0 || head);
  AVK2.look.position.lerp(lookAt, Math.min(1, dt * 4));
  const hd = Bn('head'); if (hd) { hd.updateWorldMatrix(true, false); const lp = hd.parent.worldToLocal(AVK2.look.position.clone()), yaw = Math.atan2(lp.x, lp.z) * k0; hd.rotation.y = Math.max(-0.6, Math.min(0.6, yaw * 0.6)); hd.rotation.x = 0.1; }
  // Mimik
  const em = vrm.expressionManager;
  if (em) {
    if (AVK2.blinkT < 0 && tt > AVK2.blinkAt) AVK2.blinkT = 0;
    let bl = 0; if (AVK2.blinkT >= 0) { AVK2.blinkT += dt; bl = AVK2.blinkT < 0.07 ? AVK2.blinkT / 0.07 : AVK2.blinkT < 0.17 ? 1 - (AVK2.blinkT - 0.07) / 0.1 : 0; if (AVK2.blinkT >= 0.17) { AVK2.blinkT = -1; AVK2.blinkAt = tt + 2 + Math.random() * 4; } }
    const lip = AV.lip, o = mineTalking && lip ? Math.min(1, lip.level * 1.6) : 0, sh = (lip && lip.shape) || {};
    const set = (n, v) => { try { em.setValue(n, v); } catch (e) { quietErr(e); } };
    set('blink', bl); ['aa', 'oh', 'ih', 'ee', 'ou'].forEach(n => set(n, o * (sh[n] || 0)));
    set('happy', mineTalking ? 0.3 : 0.15); set('relaxed', 0.3);
  }
  vrm.update(dt);
}

function avk2Hand(vrm, Bn, chest, head, dt, tt) {
  const T = AV.T, V = (x, y, z) => new T.Vector3(x, y, z);
  vrm.scene.updateMatrixWorld(true);
  const side = AVK2.side, up = V(0, 1, 0);
  // Ziel: Brust, etwas zu ihr hin, auf seiner Haut; Streicheln entlang seines Körpers
  const along = head.clone().sub(chest).normalize();
  let tgt = chest.clone().addScaledVector(side, 0.07).addScaledVector(along, 0.03 * Math.sin(tt * 0.8)), n = side.clone();
  const q = typeof avkSurfQueryHim === 'function' ? avkSurfQueryHim(tgt) : null;
  if (q && q.p.distanceTo(tgt) < 0.25) { tgt = q.p.clone(); n = q.n.clone(); }
  // welche Hand: die ihm nähere
  const pick = ['left', 'right'].map(sd => ({ sd, sh: Bn(sd + 'UpperArm').getWorldPosition(V()) })).sort((a, b) => a.sh.distanceTo(tgt) - b.sh.distanceTo(tgt))[0];
  const sd = AVK2.handSd || (AVK2.handSd = pick.sd);
  const U = Bn(sd + 'UpperArm'), L = Bn(sd + 'LowerArm'), H = Bn(sd + 'Hand'); if (!U || !L || !H) return;
  const S = U.getWorldPosition(V()), E0 = L.getWorldPosition(V()), W0 = H.getWorldPosition(V()), a = S.distanceTo(E0), b = E0.distanceTo(W0);
  // Handgelenk: über der Haut, Handballen zurück, damit die Handfläche aufliegt
  const toT = tgt.clone().sub(S); const fdir = toT.clone().sub(n.clone().multiplyScalar(toT.dot(n))).normalize();
  const W = tgt.clone().addScaledVector(n, 0.035).addScaledVector(fdir, -0.06);
  const reach = AVK2.handOk !== false && S.distanceTo(W) < (a + b) * 0.96; AVK2.dbg = { d: +S.distanceTo(W).toFixed(2), ab: +(a + b).toFixed(2), dy: +(S.y - W.y).toFixed(2) };
  AVK2.handW = Math.max(0, Math.min(1, (AVK2.handW || 0) + (reach ? dt / 0.8 : -dt / 0.5)));
  const w = AVK2.handW * AVK2.handW * (3 - 2 * AVK2.handW); if (w < 0.01) return;
  const Wt = W0.clone().lerp(W, w), d = Math.min(S.distanceTo(Wt), (a + b) * 0.999), dir = Wt.clone().sub(S).normalize();
  const x = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x));
  const awayFromHim = side.clone(); const P = S.clone().add(V(0, -0.35, 0)).addScaledVector(awayFromHim, 0.25);
  let pp = P.sub(S); pp.sub(dir.clone().multiplyScalar(pp.dot(dir))); if (pp.lengthSq() < 1e-8) pp = V(0, -1, 0); pp.normalize();
  const E = S.clone().addScaledVector(dir, x).addScaledVector(pp, h);
  const aim = (bone, child, target) => { bone.updateWorldMatrix(true, false); child.updateWorldMatrix(true, false); const bp = bone.getWorldPosition(V()), cur = child.getWorldPosition(V()).sub(bp).normalize(), want = target.clone().sub(bp).normalize(); const dq = new T.Quaternion().setFromUnitVectors(cur, want); const wq = bone.getWorldQuaternion(new T.Quaternion()), pq = bone.parent.getWorldQuaternion(new T.Quaternion()).invert(); bone.quaternion.copy(pq.multiply(dq.multiply(wq))); bone.updateWorldMatrix(false, true); };
  const solve = (Wt2) => {
    const d2 = Math.min(S.distanceTo(Wt2), (a + b) * 0.999), dir2 = Wt2.clone().sub(S).normalize();
    const x2 = (a * a - b * b + d2 * d2) / (2 * d2), h2 = Math.sqrt(Math.max(0, a * a - x2 * x2));
    let pp2 = S.clone().add(V(0, -0.35, 0)).addScaledVector(side, 0.25).sub(S); pp2.sub(dir2.clone().multiplyScalar(pp2.dot(dir2))); if (pp2.lengthSq() < 1e-8) pp2 = V(0, -1, 0); pp2.normalize();
    aim(U, L, S.clone().addScaledVector(dir2, x2).addScaledVector(pp2, h2)); aim(L, H, Wt2);
    const mid = Bn(sd + 'MiddleProximal'); if (mid) aim(H, mid, Wt2.clone().addScaledVector(fdir, 0.09).addScaledVector(n, -0.015 * w));
  };
  solve(Wt);
  // steckt die Hand (Handballen, Mitte, Fingerspitzen) in ihm: Handgelenk entlang seiner Hautnormale heraus
  let Wc = Wt.clone();
  for (let it = 0; it < 4; it++) {
    const pts = [H.getWorldPosition(V()).lerp(Wc.clone().addScaledVector(fdir, 0.06), 0.5), Wc.clone().addScaledVector(fdir, 0.06)];
    const mid = Bn(sd + 'MiddleDistal'); if (mid) pts.push(mid.getWorldPosition(V()));
    let worst = 0, nn = null; pts.forEach(pt => { const qq = typeof avkSurfQueryHim === 'function' ? avkSurfQueryHim(pt) : null; if (!qq || qq.p.distanceTo(pt) > 0.15) return; const g = pt.clone().sub(qq.p).dot(qq.n) - 0.015; if (g < worst) { worst = g; nn = qq.n; } });
    if (!nn) break; Wc.addScaledVector(nn, -worst); solve(Wc);
  }
  AVK2.handPt = Wc.clone().addScaledVector(fdir, 0.06);
}

// ---------- Rollentausch (Test, ruhige Variante): nur bei ausdrücklichem Wechsel ----------
// true, wenn die Zeile sagt, dass die Nebenfigur jetzt übernimmt
function avk2Takeover(role, text, mainName, secName) {
  if (!secName || !text) return false;
  const t = String(text).toLowerCase().replace(/\[[^\]]*\]/g, ' '), first = n => String(n || '').split(' ')[0].toLowerCase();
  const sec = first(secName), main = first(mainName), who = first(role);
  if (who === sec && /\b(jetzt bin ich dran|ich bin dran|jetzt ich|ich übernehme|lass mich (mal |jetzt )?(ran|übernehmen)|rutsch (mal )?rüber|mach (mal |mir )?platz|meine runde)\b/.test(t)) return true;
  const esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (sec && new RegExp('\\b' + esc(sec) + '\\b[^.!?]{0,40}(übernimmt|ist (jetzt )?dran|setzt sich auf (dich|ihn|til)|nimmt (ihren|deren) platz ein|löst \\S+ ab|tauscht mit)').test(t)) return true;
  if (main && new RegExp('\\b' + esc(main) + '\\b[^.!?]{0,40}(macht (ihr |für \\S+ )?platz|rutscht zur seite|überlässt (dich|ihn|til) )').test(t)) return true;
  if (who === main && sec && new RegExp('\\b' + esc(sec) + '\\b[^.!?]{0,30}(du bist dran|jetzt du|übernimm)').test(t)) return true;
  return false;
}
async function avk2MaybeSwap(role, text) {
  if (!avk2Enabled() || !AV.open || !AVK.on || !AVK2.vrm || !AVK2.figId || AVK2.swapping) return;
  if (AVK2.swapAt && performance.now() - AVK2.swapAt < 20000) return;
  const mainId = AVK.figId || AV.figId, mainName = (latestVersion(getFigure(mainId) || { versions: [] }) || {}).name;
  if (!avk2Takeover(role, text, mainName, AVK2.name)) return;
  AVK2.swapping = true; AVK2.swapAt = performance.now();
  const newMain = AVK2.figId, pose = AVK.pose, v = avView ? avView() : null;
  let f = document.getElementById('avkFade');
  if (!f && v) { f = document.createElement('div'); f.id = 'avkFade'; f.style.cssText = 'position:absolute; inset:0; background:#000; opacity:0; pointer-events:none; transition:opacity .22s ease; z-index:5;'; v.appendChild(f); }
  try {
    if (f) { f.style.opacity = '1'; await new Promise(r => setTimeout(r, 260)); }
    AVK2.last[mainId] = Date.now(); avk2Unload();
    const sel = document.getElementById('av3dFig'); if (sel) sel.value = newMain;
    AV.key = null; avkUnload(); await avShowFigure(newMain);
    for (let i = 0; i < 60 && !AVK.on; i++) await new Promise(r => setTimeout(r, 100));
    if (pose) { try { avkSetPose(pose); for (let i = 0; i < 30; i++) avkPlace(0.5, 1 / 30); } catch (e) { quietErr(e); } }
    avkLog('Rollentausch: ' + (AVK2.name || '?') + ' übernimmt');
  } catch (e) { avkLog('Rollentausch: ' + e.message); }
  finally { if (f) setTimeout(() => { f.style.opacity = '0'; }, 80); AVK2.swapping = false; }
}

// ---------- Zoom mit zwei Fingern / Mausrad ----------
function avZoomAll() { try { return JSON.parse(localStorage.getItem('companion_av3dZoom') || '{}'); } catch (e) { return {}; } }
function avZoomGet(m) { const z = +avZoomAll()[m]; return z > 0 ? z : 1; }
function avZoomSet(m, z) { const a = avZoomAll(); a[m] = Math.max(0.55, Math.min(2.2, z)); safeSet('companion_av3dZoom', JSON.stringify(a)); AVK.camS = null; }
function avkZoomBind() {
  const cv = document.getElementById('av3dCanvas'); if (!cv || cv.__zoomBound) return; cv.__zoomBound = true;
  cv.style.touchAction = 'none';
  const pts = new Map(); let pinch = null;
  const dist = () => { const a = [...pts.values()]; return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); };
  cv.addEventListener('pointerdown', e => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2) { pinch = { d: dist(), z: avZoomGet(AV.camMode), yaw: AV.yaw }; } }, true);
  cv.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size >= 2) { e.stopImmediatePropagation(); AV.yaw = pinch.yaw; const d = dist(); if (d > 10) { const z = pinch.z * pinch.d / d; avZoomSet(AV.camMode, z); avHint('Zoom ' + Math.round(100 / avZoomGet(AV.camMode)) + ' %'); } }
  }, true);
  const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; };
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => cv.addEventListener(n, up, true));
  cv.addEventListener('wheel', e => { e.preventDefault(); avZoomSet(AV.camMode, avZoomGet(AV.camMode) * Math.exp(e.deltaY * 0.0012)); avHint('Zoom ' + Math.round(100 / avZoomGet(AV.camMode)) + ' %'); }, { passive: false });
  // Doppeltippen: Zoom zurücksetzen
  let lastTap = 0; cv.addEventListener('pointerup', e => { const n = performance.now(); if (n - lastTap < 300 && pts.size === 0) { avZoomSet(AV.camMode, 1); avHint('Zoom zurückgesetzt'); } lastTap = n; });
}
setInterval(() => { try { if (AV.open) avkZoomBind(); } catch (e) { quietErr(e); } }, 1000);

// ---------- „Gestalte mich": dein Körper aus deinem Profilbild ----------
async function avkMeFromImage() {
  const me = typeof archiveMeFigure === 'function' ? archiveMeFigure() : null, v = me ? latestVersion(me) : null;
  if (!v) throw new Error('Lege zuerst dein Profil an (Ich → Profil)');
  const url = v.imageKey ? await loadFullImage(v.imageKey).catch(() => null) : (v.image || null);
  const st = avkStore(); delete st.__me; safeSet('companion_body3d', JSON.stringify(st));   // frisch ableiten statt alter Regler
  if (!url) return 'Kein Profilbild - aus deiner Beschreibung abgeleitet';
  const sys = `Du bekommst ein Bild eines erwachsenen Mannes (der Nutzer selbst). Lies sein Aussehen ab und antworte NUR als JSON:
{"build":"slim|average|athletic|muscular|heavy","age":30,"skin":"pale|fair|olive|tan|brown|dark","hair":"platinum blonde|golden blonde|dark blonde|light brown|chestnut brown|black|auburn|red|silver|bald","eyes":"blue|green|brown|grey"}
Schätze nur, was zu sehen ist; ist etwas nicht erkennbar, lass das Feld weg.`;
  const provider = localStorage.getItem('companion_llmProvider') || 'venice';
  const raw = await callProvider(provider, sys, [{ role: 'user', content: 'Hier das Bild.', images: [url] }], 0.2, taskBudget('vision', 300), { task: 'vision' });
  const j = parseJsonLoose(raw) || {};
  if (!j.build && !j.skin && !j.hair) throw new Error('Das Bild-Modell hat nicht geantwortet (Einstellungen → Modelle je Aufgabe → „Bilder verstehen")');
  const B = { slim: [-0.5, 0], average: [0, 0.1], athletic: [-0.15, 0.5], muscular: [0, 0.85], heavy: [0.7, 0.1] }[j.build];
  if (B) { avkSetOverride('__me', 'params', 'weight', B[0]); avkSetOverride('__me', 'params', 'muscle', B[1]); }
  if (+j.age >= 18) avkSetOverride('__me', 'params', 'older', Math.max(0.04, Math.min(0.7, (+j.age - 25) / 65)));
  const SK = { pale: 'pale porcelain skin', fair: 'fair skin', olive: 'olive skin', tan: 'sun-tanned skin', brown: 'brown skin', dark: 'dark skin' }[j.skin];
  if (SK && AVK_SKIN[SK]) { avkSetOverride('__me', 'look', 'skin', AVK_SKIN[SK]); avkSetOverride('__me', 'look', 'nipples', /brown|dark/.test(SK) ? '#3e2218' : '#a8705e'); }
  const H = { 'platinum blonde': 'platinum blonde', 'golden blonde': 'golden blonde', 'dark blonde': 'dark blonde', 'light brown': 'light brown hair', 'chestnut brown': 'chestnut brown hair', black: 'black hair', auburn: 'auburn hair', red: 'fiery red hair', silver: 'silver hair' }[j.hair];
  if (j.hair === 'bald') avkSetOverride('__me', 'hair', 'bald', true); else if (H && AVK_HAIR[H]) { avkSetOverride('__me', 'hair', 'color', AVK_HAIR[H]); avkSetOverride('__me', 'hair', 'bald', false); }
  const EY = { blue: '#3f78b8', green: '#4c8a4a', brown: '#5a3a1e', grey: '#7a8088' }[j.eyes]; if (EY) avkSetOverride('__me', 'look', 'iris', EY);
  try { logEvent('msg', { role: 'system', text: `3D: Gestalte mich - ${[j.build, j.age && j.age + ' J.', j.skin, j.hair, j.eyes].filter(Boolean).join(', ')}` }); } catch (e) { quietErr(e); }
  return 'Aus deinem Bild: ' + [{ slim: 'schlank', average: 'normal', athletic: 'sportlich', muscular: 'muskulös', heavy: 'kräftig' }[j.build], j.hair === 'bald' ? 'Glatze' : null].filter(Boolean).join(', ') + ' - mit den Reglern feinjustieren';
}

{
  const one = document.getElementById('ptOne');
  if (one) one.onclick = () => { try { pvStop(); pv.cur = -1; } catch (e) { quietErr(e); } openPitches(true, 1); };
}

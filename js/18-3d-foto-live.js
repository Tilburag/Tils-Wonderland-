// =====================================================================
// ======================= 🌀 3D-FOTO: BILDER MIT TIEFE =======================
// =====================================================================
// Aus einem Bild schätzt ein kleines KI-Modell (Depth Anything V2, läuft im
// Browser, einmalig ca. 27 MB) eine Tiefenkarte. Beim Kippen des Handys (oder
// Ziehen) verschieben sich nahe und ferne Teile gegeneinander. Die Schärfe-
// ebene liegt auf ihrem Gesicht: das Gesicht bleibt stehen, der Rest bewegt
// sich - so wirkt es, als würde sie dich ansehen und dir folgen.
const DP = { model: null, loading: null, raf: 0, gl: null };
async function dpHash(img) {
  const c = document.createElement('canvas'); c.width = c.height = 24; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 24, 24);
  const d = g.getImageData(0, 0, 24, 24).data; let h = 2166136261 >>> 0;
  for (let i = 0; i < d.length; i += 4) { h ^= (d[i] >> 3) | ((d[i + 1] >> 3) << 5) | ((d[i + 2] >> 3) << 10); h = Math.imul(h, 16777619) >>> 0; }
  return 'depth:' + h.toString(36) + ':' + img.width + 'x' + img.height;
}
async function dpModel(onProg) {
  if (DP.model) return DP.model;
  if (DP.loading) return DP.loading;
  DP.loading = (async () => {
    const TF = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.5/dist/transformers.min.js');
    TF.env.allowLocalModels = false;
    const opts = d => ({ device: d, dtype: d === 'webgpu' ? 'fp16' : 'q8', progress_callback: p => { if (onProg && p && p.status === 'progress' && p.total) onProg(p.loaded / p.total); } });
    let m = null;
    if (navigator.gpu) { try { m = await TF.pipeline('depth-estimation', 'onnx-community/depth-anything-v2-small', opts('webgpu')); } catch (e) { m = null; } }
    if (!m) m = await TF.pipeline('depth-estimation', 'onnx-community/depth-anything-v2-small', opts('wasm'));
    DP.model = m; return m;
  })();
  try { return await DP.loading; } finally { DP.loading = null; }
}
// Ersatz, falls das Modell nicht geladen werden kann: grobe Tiefe (Mitte nah, Rand fern)
function dpFallbackDepth(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  const r = g.createRadialGradient(w / 2, h * 0.32, 0, w / 2, h * 0.45, Math.max(w, h) * 0.55); r.addColorStop(0, '#fff'); r.addColorStop(0.45, '#999'); r.addColorStop(1, '#111');
  g.fillStyle = r; g.fillRect(0, 0, w, h); return c;
}
async function dpDepth(img, key, msg) {
  try { const r = await avGet(key); if (r && r.blob) return { canvas: await createImageBitmap(r.blob), cached: true }; } catch (e) { quietErr(e); }
  let canvas = null, fallback = false;
  try {
    msg('Lade das Tiefen-Modell (einmalig ca. 27 MB) …');
    const m = await dpModel(f => msg(`Lade das Tiefen-Modell … ${Math.round(f * 100)} %`));
    msg('Berechne die Tiefe …');
    const src = document.createElement('canvas'); const k = Math.min(1, 768 / Math.max(img.width, img.height));
    src.width = Math.round(img.width * k); src.height = Math.round(img.height * k); src.getContext('2d').drawImage(img, 0, 0, src.width, src.height);
    const out = await m(src.toDataURL('image/jpeg', 0.92));
    canvas = out.depth.toCanvas();
  } catch (e) {
    try { avkLog('3D-Foto: Tiefen-Modell nicht verfügbar (' + String(e && e.message || e).slice(0, 80) + ')'); } catch (e2) { quietErr(e2); }
    canvas = dpFallbackDepth(256, Math.round(256 * img.height / img.width)); fallback = true;
  }
  if (!fallback) { try { const blob = await new Promise(r => canvas.toBlob(r, 'image/png')); await avPut(key, { blob, name: '3D-Foto-Tiefe', meta: { depth: true }, added: Date.now() }); } catch (e) { quietErr(e); } }
  return { canvas, fallback };
}
// Schärfeebene: Tiefe des Gesichts (nächster Bereich im oberen Bilddrittel)
function dpFocus(depthCanvas) {
  const w = 64, h = Math.max(8, Math.round(64 * depthCanvas.height / depthCanvas.width));
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(depthCanvas, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data, vals = [];
  for (let y = Math.round(h * 0.08); y < Math.round(h * 0.5); y++) for (let x = Math.round(w * 0.2); x < Math.round(w * 0.8); x++) vals.push(d[(y * w + x) * 4]);
  vals.sort((a, b) => a - b); return (vals[Math.floor(vals.length * 0.9)] || 200) / 255;
}
// ---------- Ebenen: Vordergrund freistellen, Hintergrund dahinter auffüllen ----------
// Bis 2.53 wurde ein einziges Bild verschoben. An Kanten (Körper vor Wand)
// zog es dabei Streifen. Jetzt: Tiefen-Sprung finden, Vordergrund (sie) als
// eigene Ebene mit weichem Rand, dahinter der Hintergrund, in dem die Lücke
// aus der Umgebung aufgefüllt ist. Beide Ebenen bewegen sich mit ihrer eigenen
// Tiefe - so entsteht keine verschmierte Kante mehr.
function dpPushPull(vals, wt, w, h, ch) {
  // vals: Float32Array(w*h*ch), wt: Float32Array(w*h) 0..1 - füllt Stellen mit wt=0 aus der Umgebung
  const lv = [{ v: vals, m: wt, w, h }];
  while (lv[lv.length - 1].w > 2 || lv[lv.length - 1].h > 2) {
    const p = lv[lv.length - 1], W = Math.max(1, p.w >> 1), H = Math.max(1, p.h >> 1);
    const v = new Float32Array(W * H * ch), m = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let sm = 0; const acc = new Array(ch).fill(0);
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const sx = Math.min(p.w - 1, x * 2 + dx), sy = Math.min(p.h - 1, y * 2 + dy), si = sy * p.w + sx, ww = p.m[si];
        sm += ww; for (let c = 0; c < ch; c++) acc[c] += p.v[si * ch + c] * ww;
      }
      const i = y * W + x; m[i] = Math.min(1, sm);
      for (let c = 0; c < ch; c++) v[i * ch + c] = sm > 0 ? acc[c] / sm : 0;
    }
    lv.push({ v, m, w: W, h: H });
  }
  for (let L = lv.length - 2; L >= 0; L--) {
    const p = lv[L], q = lv[L + 1];
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
      const i = y * p.w + x, a = p.m[i]; if (a >= 1) continue;
      // bilinear aus der gröberen Stufe
      const fx = Math.min(q.w - 1, Math.max(0, (x + 0.5) / 2 - 0.5)), fy = Math.min(q.h - 1, Math.max(0, (y + 0.5) / 2 - 0.5));
      const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(q.w - 1, x0 + 1), y1 = Math.min(q.h - 1, y0 + 1), ax = fx - x0, ay = fy - y0;
      for (let c = 0; c < ch; c++) {
        const g = (xx, yy) => q.v[(yy * q.w + xx) * ch + c];
        const up = (g(x0, y0) * (1 - ax) + g(x1, y0) * ax) * (1 - ay) + (g(x0, y1) * (1 - ax) + g(x1, y1) * ax) * ay;
        p.v[i * ch + c] = p.v[i * ch + c] * a + up * (1 - a);
      }
      p.m[i] = 1;
    }
  }
  return lv[0].v;
}
function dpMorph(m, w, h, r, dilate) {
  // Quadratisches Erweitern (max) bzw. Schrumpfen (min), getrennt nach Achsen
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h), f = dilate ? Math.max : Math.min;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = m[y * w + x]; for (let k = -r; k <= r; k++) { const xx = Math.min(w - 1, Math.max(0, x + k)); v = f(v, m[y * w + xx]); } tmp[y * w + x] = v; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = tmp[y * w + x]; for (let k = -r; k <= r; k++) { const yy = Math.min(h - 1, Math.max(0, y + k)); v = f(v, tmp[yy * w + x]); } out[y * w + x] = v; }
  return out;
}
function dpBlur(m, w, h, r) {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h), n = 2 * r + 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let k = -r; k <= r; k++) s += m[y * w + Math.min(w - 1, Math.max(0, x + k))]; tmp[y * w + x] = s / n; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let k = -r; k <= r; k++) s += tmp[Math.min(h - 1, Math.max(0, y + k)) * w + x]; out[y * w + x] = s / n; }
  return out;
}
function dpLayers(ic, depthSrc) {
  // Arbeitsgröße ~ 512 an der langen Seite
  const k = Math.min(1, 512 / Math.max(depthSrc.width, depthSrc.height));
  const w = Math.max(16, Math.round(depthSrc.width * k)), h = Math.max(16, Math.round(depthSrc.height * k));
  const dc = document.createElement('canvas'); dc.width = w; dc.height = h; const dg = dc.getContext('2d', { willReadFrequently: true }); dg.drawImage(depthSrc, 0, 0, w, h);
  const dd = dg.getImageData(0, 0, w, h).data, N = w * h, d = new Float32Array(N);
  for (let i = 0; i < N; i++) d[i] = dd[i * 4] / 255;
  // Schwelle nach Otsu: trennt nah (sie) von fern (Raum)
  const hist = new Array(64).fill(0); for (let i = 0; i < N; i++) hist[Math.min(63, Math.floor(d[i] * 64))]++;
  let sum = 0; for (let i = 0; i < 64; i++) sum += i * hist[i];
  let sB = 0, wB = 0, best = 0, th = 32;
  for (let t = 0; t < 64; t++) { wB += hist[t]; if (!wB) continue; const wF = N - wB; if (!wF) break; sB += t * hist[t]; const mB = sB / wB, mF = (sum - sB) / wF; const v = wB * wF * (mB - mF) * (mB - mF); if (v > best) { best = v; th = t + 0.5; } }
  const T = th / 64;
  let mask = new Float32Array(N), fg = 0; for (let i = 0; i < N; i++) { if (d[i] > T) { mask[i] = 1; fg++; } }
  // Kleine Inseln weg (öffnen), Löcher zu (schließen)
  mask = dpMorph(dpMorph(mask, w, h, 2, false), w, h, 2, true);
  mask = dpMorph(dpMorph(mask, w, h, 3, true), w, h, 3, false);
  const frac = fg / N;
  // Nur wenn es eine klare Stufe gibt; sonst eine Ebene wie bisher (aber mit glatter Tiefe)
  const split = frac > 0.04 && frac < 0.9 && best / (N * N) > 0.0004;
  if (!split) mask.fill(0);
  // Tiefe je Ebene: aus ihrer eigenen Fläche nach außen fortsetzen
  const bgW = new Float32Array(N), fgW = new Float32Array(N);
  const grow = dpMorph(mask, w, h, 3, true), core = dpMorph(mask, w, h, 1, false);
  for (let i = 0; i < N; i++) { bgW[i] = grow[i] > 0.5 ? 0 : 1; fgW[i] = core[i] > 0.5 ? 1 : 0; }
  const bgD = split ? dpPushPull(Float32Array.from(d), Float32Array.from(bgW), w, h, 1) : Float32Array.from(d);
  const fgD = split ? dpPushPull(Float32Array.from(d), Float32Array.from(fgW), w, h, 1) : Float32Array.from(d);
  // Hintergrundfarbe: Lücke hinter ihr aus der Umgebung auffüllen
  const sc = document.createElement('canvas'); sc.width = w; sc.height = h; const sg = sc.getContext('2d', { willReadFrequently: true }); sg.drawImage(ic, 0, 0, w, h);
  const id = sg.getImageData(0, 0, w, h), col = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { col[i * 3] = id.data[i * 4]; col[i * 3 + 1] = id.data[i * 4 + 1]; col[i * 3 + 2] = id.data[i * 4 + 2]; }
  // Glatte Tiefe, aber Kanten nicht über den Sprung hinweg verwischen
  const sbg = dpBlur(bgD, w, h, 2), sfg = dpBlur(fgD, w, h, 1);
  const alpha = dpBlur(mask, w, h, 1);
  // Hilfstextur: R = Tiefe Vordergrund, G = Tiefe Hintergrund, B = Deckkraft Vordergrund
  const aux = document.createElement('canvas'); aux.width = w; aux.height = h; const ag = aux.getContext('2d'); const ad = ag.createImageData(w, h);
  for (let i = 0; i < N; i++) { ad.data[i * 4] = Math.round(sfg[i] * 255); ad.data[i * 4 + 1] = Math.round(sbg[i] * 255); ad.data[i * 4 + 2] = Math.round(alpha[i] * 255); ad.data[i * 4 + 3] = 255; }
  ag.putImageData(ad, 0, 0);
  // Hintergrund in voller Auflösung: Original, nur in der Lücke die Füllung
  const bg = document.createElement('canvas'); bg.width = ic.width; bg.height = ic.height; const bgg = bg.getContext('2d');
  if (split) {
    const fill = dpPushPull(col, Float32Array.from(bgW), w, h, 3);
    const fc = document.createElement('canvas'); fc.width = w; fc.height = h; const fcg = fc.getContext('2d'); const fd = fcg.createImageData(w, h);
    for (let i = 0; i < N; i++) { fd.data[i * 4] = fill[i * 3]; fd.data[i * 4 + 1] = fill[i * 3 + 1]; fd.data[i * 4 + 2] = fill[i * 3 + 2]; fd.data[i * 4 + 3] = 255; }
    fcg.putImageData(fd, 0, 0);
    // Lückenmaske (etwas größer als sie, weich) als Alpha
    const hole = dpBlur(grow, w, h, 2);
    const mc = document.createElement('canvas'); mc.width = w; mc.height = h; const mcg = mc.getContext('2d'); const md = mcg.createImageData(w, h);
    for (let i = 0; i < N; i++) { md.data[i * 4 + 3] = Math.round(Math.min(1, hole[i] * 1.4) * 255); }
    mcg.putImageData(md, 0, 0);
    bgg.drawImage(ic, 0, 0);
    bgg.globalCompositeOperation = 'destination-out'; bgg.drawImage(mc, 0, 0, bg.width, bg.height);
    bgg.globalCompositeOperation = 'destination-over'; bgg.filter = 'blur(' + Math.max(1, Math.round(bg.width / w)) + 'px)'; bgg.drawImage(fc, 0, 0, bg.width, bg.height);
    bgg.filter = 'none'; bgg.globalCompositeOperation = 'source-over';
  } else bgg.drawImage(ic, 0, 0);
  return { aux, bg, split };
}
function dpGL(cv, img, bg, aux) {
  const gl = cv.getContext('webgl', { antialias: false, premultipliedAlpha: false }); if (!gl) throw new Error('kein WebGL');
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 p; varying vec2 uv; uniform vec2 sc; void main(){ uv = vec2(p.x*0.5+0.5, 0.5-p.y*0.5); gl_Position = vec4(p*sc, 0.0, 1.0); }'));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, `precision highp float; varying vec2 uv; uniform sampler2D img, bgi, aux; uniform vec2 tilt; uniform float focus, amt, zoom;
    void main(){ vec2 base = (uv - 0.5) / zoom + 0.5;
      vec2 qb = base; for (int i = 0; i < 8; i++) { float d = texture2D(aux, qb).g; qb = base + tilt * (d - focus) * amt; }
      vec2 qf = base; for (int i = 0; i < 8; i++) { float d = texture2D(aux, qf).r; qf = base + tilt * (d - focus) * amt; }
      vec3 b = texture2D(bgi, clamp(qb, 0.001, 0.999)).rgb;
      float a = texture2D(aux, clamp(qf, 0.001, 0.999)).b;
      vec2 qfc = clamp(qf, 0.001, 0.999); a *= step(abs(qf.x - qfc.x) + abs(qf.y - qfc.y), 0.0);
      vec3 f = texture2D(img, qfc).rgb;
      gl_FragColor = vec4(mix(b, f, a), 1.0); }`));
  gl.linkProgram(pr); gl.useProgram(pr);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const tex = (unit, src) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); return t; };
  tex(0, img); tex(1, bg); tex(2, aux);
  gl.uniform1i(gl.getUniformLocation(pr, 'img'), 0); gl.uniform1i(gl.getUniformLocation(pr, 'bgi'), 1); gl.uniform1i(gl.getUniformLocation(pr, 'aux'), 2);
  const U = n => gl.getUniformLocation(pr, n);
  return { draw(tilt, focus, amt, zoom, sc) { gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(U('tilt'), tilt[0], tilt[1]); gl.uniform1f(U('focus'), focus); gl.uniform1f(U('amt'), amt); gl.uniform1f(U('zoom'), zoom); gl.uniform2f(U('sc'), sc[0], sc[1]); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } };
}
async function dpOpen(url, title) {
  document.getElementById('dpView')?.remove();
  const v = document.createElement('div'); v.id = 'dpView';
  v.style.cssText = 'position:fixed; inset:0; z-index:2460; background:#000; touch-action:none; color:#fff;';
  v.innerHTML = `<canvas id="dpCv" style="position:absolute; inset:0; width:100%; height:100%;"></canvas>
    <div style="position:absolute; left:12px; right:12px; top:calc(env(safe-area-inset-top, 0px) + 10px); display:flex; gap:8px; align-items:center;">
      <button type="button" class="btn-secondary" id="dpClose" style="width:44px; height:44px; padding:0; flex:0 0 44px; background:rgba(20,14,17,0.6);">‹</button>
      <div style="flex:1; font-size:14px; opacity:.85; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(title || '3D-Foto')}</div>
      <button type="button" class="btn-secondary" id="dpEye" style="width:auto; height:44px; padding:0 12px; background:rgba(20,14,17,0.6); font-size:13px;">👁 Kopf</button>
      <button type="button" class="btn-secondary" id="dpGyro" style="width:auto; height:44px; padding:0 12px; background:rgba(20,14,17,0.6); font-size:13px;">📱 Kippen</button>
    </div>
    <div id="dpMsg" style="position:absolute; left:20px; right:20px; top:45%; text-align:center; font-size:15px; color:rgba(255,255,255,0.85);"></div>
    <div style="position:absolute; left:16px; right:16px; bottom:calc(env(safe-area-inset-bottom, 0px) + 14px);"><input type="range" id="dpAmt" min="0" max="0.10" step="0.005" value="0.035" style="width:100%;" aria-label="Stärke"></div>`;
  document.body.appendChild(v);
  const msg = t => { const m = v.querySelector('#dpMsg'); if (m) m.textContent = t || ''; };
  let open = true, gyro = null, drag = null, dragT = [0, 0], base = null;
  let myHT = false;
  const close = () => { open = false; cancelAnimationFrame(DP.raf); window.removeEventListener('deviceorientation', onOri); if (myHT) htStop(); v.remove(); };
  v._close = close;
  v.querySelector('#dpClose').onclick = close;
  const onOri = e => { if (e.beta == null) return; if (!base) base = [e.beta, e.gamma]; gyro = [Math.max(-1, Math.min(1, (e.gamma - base[1]) / 22)), Math.max(-1, Math.min(1, (e.beta - base[0]) / 22))]; };
  const startGyro = async () => { try { if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) { const r = await DeviceOrientationEvent.requestPermission(); if (r !== 'granted') return; } window.addEventListener('deviceorientation', onOri); base = null; } catch (e) { quietErr(e); } };
  v.querySelector('#dpGyro').onclick = () => { startGyro(); avHintSafe('Handy langsam kippen'); };
  const eb = v.querySelector('#dpEye');
  eb.onclick = async () => {
    if (typeof HT === 'undefined') return;
    if (HT.on) { if (myHT) htStop(); myHT = false; eb.style.background = 'rgba(20,14,17,0.6)'; return; }
    try { await htStart(t => avHintSafe(t)); myHT = true; eb.style.background = 'rgba(160,60,90,0.75)'; avHintSafe('Beweg den Kopf - sie schaut dir nach'); } catch (e) { avHintSafe(e.message); }
  };
  startGyro();
  const cv = v.querySelector('#dpCv');
  cv.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; });
  cv.addEventListener('pointermove', e => { if (!drag) return; dragT = [Math.max(-1, Math.min(1, (e.clientX - drag[0]) / 160)), Math.max(-1, Math.min(1, (e.clientY - drag[1]) / 160))]; });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => cv.addEventListener(n, () => { drag = null; }));
  msg('Bild wird geladen …');
  let img;
  try { img = await new Promise((res, rej) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = rej; im.src = url; }); }
  catch (e) { msg('Das Bild konnte nicht geladen werden.'); return; }
  if (!open) return;
  const key = await dpHash(img);
  const dres = await dpDepth(img, key, msg);
  if (!open) return;
  msg(dres.fallback ? '' : '');
  if (dres.fallback) avHintSafe('Ohne Tiefen-Modell (offline?) - nur grobe Tiefe');
  // Bild in Texturgröße (max. 2048)
  const k = Math.min(1, 2048 / Math.max(img.width, img.height));
  const ic = document.createElement('canvas'); ic.width = Math.round(img.width * k); ic.height = Math.round(img.height * k); ic.getContext('2d').drawImage(img, 0, 0, ic.width, ic.height);
  msg('Ebenen werden getrennt …'); await new Promise(r => setTimeout(r, 30));
  let L; try { L = dpLayers(ic, dres.canvas); } catch (e) { L = null; }
  if (!open) return;
  const focus = dpFocus(dres.canvas);
  let R;
  try { R = L ? dpGL(cv, ic, L.bg, L.aux) : (() => { const a = document.createElement('canvas'); a.width = dres.canvas.width; a.height = dres.canvas.height; const g = a.getContext('2d'); g.drawImage(dres.canvas, 0, 0); return dpGL(cv, ic, ic, a); })(); } catch (e) { msg('3D-Foto geht auf diesem Gerät nicht: ' + e.message); return; }
  DP.last = L;
  msg('');
  const amtEl = v.querySelector('#dpAmt');
  let cur = [0, 0]; const t0 = performance.now();
  const loop = () => {
    if (!open) return; DP.raf = requestAnimationFrame(loop);
    const dpr = Math.min(window.devicePixelRatio || 1, 2); const W = Math.round(cv.clientWidth * dpr), H = Math.round(cv.clientHeight * dpr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const t = (performance.now() - t0) / 1000;
    // Ziel: Kippen > Ziehen > sanftes Pendeln
    const head = (typeof HT !== 'undefined' && HT.on && HT.ok) ? [HT.x * 0.9, HT.y * 0.9] : null;
    const want = drag ? dragT : head ? head : gyro ? gyro : [0.55 * Math.sin(t * 0.7), 0.25 * Math.sin(t * 0.5 + 1)];
    cur = [cur[0] + (want[0] - cur[0]) * 0.12, cur[1] + (want[1] - cur[1]) * 0.12];
    const ia = ic.width / ic.height, va = W / H; const sc = ia > va ? [1, va / ia] : [ia / va, 1];
    const amt = +amtEl.value; R.draw([-cur[0], -cur[1]], focus, amt, 1.02 + amt * 0.9, sc);
  };
  loop();
}
try { OV_DEFS.push(['dpView', () => !!document.getElementById('dpView'), () => { const v = document.getElementById('dpView'); if (v && v._close) v._close(); else if (v) v.remove(); }]); } catch (e) { quietErr(e); }
function avHintSafe(t) { try { const v = document.getElementById('dpView'); if (!v) return; let h = v.querySelector('#dpHint'); if (!h) { h = document.createElement('div'); h.id = 'dpHint'; h.style.cssText = 'position:absolute; left:0; right:0; bottom:calc(env(safe-area-inset-bottom, 0px) + 56px); text-align:center; font-size:13px; color:rgba(255,255,255,0.8); transition:opacity .4s;'; v.appendChild(h); } h.textContent = t; h.style.opacity = '1'; clearTimeout(h._t); h._t = setTimeout(() => { h.style.opacity = '0'; }, 2500); } catch (e) { quietErr(e); } }
{
  // Knopf in der Figurenkarte und in der Galerie
  const oCard = showFigureCard;
  showFigureCard = function (figure) {
    const r = oCard.apply(this, arguments);
    try {
      const v = latestVersion(figure);
      if (v && v.image) {
        const row = els.figCard.querySelector('.fc-actions');
        const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn-secondary'; btn.id = 'fcDepth';
        btn.setAttribute('aria-label', '3D-Foto'); btn.title = '3D-Foto (kippen)'; btn.textContent = '🌀'; btn.style.cssText = 'flex:0 0 52px; padding:0;';
        btn.onclick = async () => { const u = await refUrl(v).catch(() => '') || v.image; dpOpen(u, v.name + ' · 3D-Foto'); };
        row.insertBefore(btn, row.children[1] || null);
      }
    } catch (e) { quietErr(e); }
    return r;
  };
  const oGal = openGalleryViewer;
  openGalleryViewer = async function () {
    const r = await oGal.apply(this, arguments);
    try {
      const gv = document.getElementById('galViewer'), row = gv && gv.querySelector('#galSave').parentNode;
      if (row && !gv.querySelector('#galDepth')) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-secondary'; b.id = 'galDepth'; b.style.width = 'auto'; b.textContent = '🌀 3D';
        b.onclick = () => { const im = gv.querySelector('#galMedia img'); if (im) dpOpen(im.src, '3D-Foto'); else alert('3D-Foto geht nur bei Bildern.'); };
        row.insertBefore(b, gv.querySelector('#galClose'));
      }
    } catch (e) { quietErr(e); }
    return r;
  };
}


// =====================================================================
// ======================= 🧍 LIVE MIT 3D-FIGUR (TEST) =======================
// =====================================================================
// Testweise statt Bild und Verlauf: die 3D-Figur im Live-Gespräch. Sie spricht
// (Mund und Untertitel), ihre Bewegung folgt dem Takt an Gerät 1. Die untere
// Leiste (Eingabe, Anruf, Kurz davor, Stopp) bleibt darunter bedienbar.
// Auswahl: Szene & Regeln → „Darstellung (Test)", oder ⋯ → „🧍 3D-Figur".
// Die 3D-Figur startet nie von selbst: die Wahl gilt nur bis zum nächsten Öffnen der App (Til wählt sie nur zum Testen)
try { localStorage.removeItem('companion_liveView'); } catch (e) { quietErr(e); }
function live3dWanted() { return localStorage.getItem('companion_liveView') === '3d'; }
function live3dFit() {
  const v = document.getElementById('av3dView'), bar = document.getElementById('bottomBar');
  if (!v || !document.body.classList.contains('live3d')) return;
  const r = bar && getComputedStyle(bar).display !== 'none' ? bar.getBoundingClientRect() : null; const top = r && r.height ? r.top : window.innerHeight;
  const nb = Math.max(0, Math.round(window.innerHeight - top)) + 'px';
  if (v.style.bottom === nb) return;   // nichts geändert - nicht neu aufbauen (sonst zuckt das Bild)
  v.style.bottom = nb;
  avFitRenderer();
}
// Zeichenfläche an die tatsächliche Größe der Ansicht anpassen - nur wenn sie sich ändert
function avFitRenderer() {
  const v = document.getElementById('av3dView'); if (!v || !AV.renderer || !AV.camera) return;
  const w = v.clientWidth || window.innerWidth, h = v.clientHeight || window.innerHeight;
  const sz = AV.renderer.getSize(new AV.T.Vector2());
  if (Math.abs(sz.x - w) < 1 && Math.abs(sz.y - h) < 1) return;
  AV.renderer.setSize(w, h, false); AV.camera.aspect = w / h; AV.camera.updateProjectionMatrix();
}
async function live3dOpen() {
  if (typeof currentMode !== 'undefined' && currentMode !== 'live') return;
  document.body.classList.add('live3d');
  live3dFit();
  if (!AV.open) await avOpen();
  live3dFit();
  avHint('Testansicht: 3D-Figur im Gespräch · ‹ zurück zum Verlauf');
}
{
  const st = document.createElement('style');
  st.textContent = `body.live3d #bottomBar { z-index: 2450; }
    body.live3d #av3dView { height: auto !important; }
    body.live3d #av3dCap { bottom: 12px !important; }`;
  document.head.appendChild(st);
  // Wie hoch der Renderer zeichnet, richtet sich nach dem Fenster - im Live-Modus
  // nach der freien Fläche über der Leiste.
  const oInit = avInit;
  avInit = async function () {
    const first = !AV.renderer;
    const r = await oInit.apply(this, arguments);
    if (first && AV.renderer) { window.addEventListener('resize', avFitRenderer); avFitRenderer(); }
    return r;
  };
  const bar = document.getElementById('bottomBar');
  // Die Leiste ändert ihre Höhe (z. B. „denkt nach …"): nur dann nachziehen, höchstens einmal pro Bild
  let fitQ = 0; const q = () => { if (!fitQ) fitQ = requestAnimationFrame(() => { fitQ = 0; live3dFit(); }); };
  if (bar && typeof ResizeObserver !== 'undefined') new ResizeObserver(q).observe(bar);
  window.addEventListener('resize', q);
  const oClose = avClose;
  avClose = function () {
    const r = oClose.apply(this, arguments);
    if (document.body.classList.contains('live3d')) {
      document.body.classList.remove('live3d');
      const v = document.getElementById('av3dView'); if (v) v.style.bottom = '0px';
      avFitRenderer();
    }
    return r;
  };
  // Auswahl in „Szene & Regeln"
  const gs = document.getElementById('gameSelect');
  if (gs) {
    const box = document.createElement('div');
    box.innerHTML = `<label for="liveView" style="margin-top:12px;">Darstellung <span style="font-size:11px; color:var(--text-dim, #999);">(Test)</span></label>
      <select id="liveView">
        <option value="">Bild und Verlauf (Standard)</option>
        <option value="3d">🧍 3D-Figur - spricht und bewegt sich im Takt</option>
      </select>
      <p class="hint">Nur zum Ausprobieren. Die Figur braucht ein 3D-Modell (VRM) - einrichten über 🧍 in der Figurenkarte. Zurück zum Verlauf jederzeit mit ‹ oben links.</p>`;
    const anchor = document.getElementById('gameOptChallenge') || gs;
    anchor.parentNode.insertBefore(box, anchor);
    const sel = box.querySelector('#liveView');
    sel.value = live3dWanted() ? '3d' : '';
    sel.onchange = () => { safeSet('companion_liveView', sel.value); if (sel.value === '3d' && inSession() && currentMode === 'live' && history.length) live3dOpen(); else if (!sel.value && document.body.classList.contains('live3d')) avClose(); };
  }
  // ⋯ im Gespräch
  const more = document.getElementById('moreSheet');
  if (more) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-secondary'; b.id = 'live3dBtn';
    b.textContent = '🧍 3D-Figur (Test)'; b.title = 'Die Figur in 3D statt Bild und Verlauf';
    b.onclick = () => { if (document.body.classList.contains('live3d')) avClose(); else live3dOpen(); };
    more.insertBefore(b, more.querySelector('#photoBtn'));
  }
  // Beim Start eines Live-Gesprächs automatisch, wenn ausgewählt
  const go = () => { if (live3dWanted() && inSession() && currentMode === 'live') setTimeout(live3dOpen, 350); };
  els.liveStartBtn.addEventListener('click', go);
  const oEnter = enterLive;
  enterLive = function () { const r = oEnter.apply(this, arguments); if (history.length) go(); return r; };
  GAME_INFO.live.go = () => enterLive();
}


// =====================================================================
// ======================= 🖼 VORSCHAUBILDER FÜR 3D-MODELLE =======================
// =====================================================================
// Jedes Modell in der Liste bekommt ein Bild: das im VRM eingebaute Vorschau-
// bild, sonst ein Porträt, das die App beim ersten Anzeigen selbst aufnimmt.
// Dazu: umbenennen, neues Foto aus der 3D-Ansicht, eigenes Bild wählen.
// Außerdem tauchen 3D-Foto-Tiefen und Rundumbilder (liegen im selben Speicher)
// nicht mehr als „Modelle" in der Liste auf.
function avIsModelRec(k, r) { return !!r && !!r.blob && !String(k).startsWith('depth:') && !String(k).startsWith('__') && !(r.meta && r.meta.depth); }
async function avList() {
  const keys = await avTx('readonly', s => s.getAllKeys());
  const out = [];
  for (const k of keys) { const r = await avGet(k); if (avIsModelRec(k, r)) out.push({ key: k, name: r.name, meta: r.meta || {}, size: r.blob ? r.blob.size : 0, thumb: r.thumb || '' }); }
  return out;
}
async function avSmallImg(src, size) {
  const bmp = await createImageBitmap(src);
  const k = size / Math.min(bmp.width, bmp.height), w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
  g.drawImage(bmp, (size - w) / 2, (size - h) / 2, w, h);
  return c.toDataURL('image/jpeg', 0.85);
}
// Im VRM eingebautes Vorschaubild (VRM 1: meta.thumbnailImage, VRM 0: meta.texture)
async function avThumbFromBuf(buf) {
  try {
    const dv = new DataView(buf); if (dv.getUint32(0, true) !== 0x46546C67) return '';
    const len = dv.getUint32(12, true);
    const j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, len)));
    const ext = j.extensions || {};
    let img = null;
    if (ext.VRMC_vrm && ext.VRMC_vrm.meta && ext.VRMC_vrm.meta.thumbnailImage !== undefined) img = ext.VRMC_vrm.meta.thumbnailImage;
    else if (ext.VRM && ext.VRM.meta && ext.VRM.meta.texture !== undefined && ext.VRM.meta.texture >= 0) { const t = (j.textures || [])[ext.VRM.meta.texture]; img = t ? t.source : null; }
    if (img === null || img === undefined) return '';
    const im = (j.images || [])[img]; if (!im || im.bufferView === undefined) return '';
    const bv = j.bufferViews[im.bufferView];
    const binStart = 20 + len + 8;
    const blob = new Blob([new Uint8Array(buf, binStart + (bv.byteOffset || 0), bv.byteLength)], { type: im.mimeType || 'image/png' });
    return await avSmallImg(blob, 160);
  } catch (e) { return ''; }
}
// Porträt aus der 3D-Ansicht: Kopf von vorn, ohne dich und ohne Gerät
function avSnapThumb() {
  try {
    const vrm = AV.vrm, T = AV.T, r = AV.renderer; if (!vrm || !r) return '';
    const head = vrm.humanoid.getNormalizedBoneNode('head'); if (!head) return '';
    vrm.scene.updateMatrixWorld(true);
    const h = head.getWorldPosition(new T.Vector3());
    const fwd = new T.Vector3(0, 0, 1).applyQuaternion(vrm.scene.getWorldQuaternion(new T.Quaternion())); fwd.y = 0; if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, 1); fwd.normalize();
    const hide = [AVK && AVK.me && AVK.me.B && AVK.me.B.root, AVK && AVK.pen, AV.sleeve].filter(Boolean); const vis = hide.map(o => o.visible); hide.forEach(o => { o.visible = false; });
    const sz = r.getSize(new T.Vector2());
    const cam = new T.PerspectiveCamera(26, sz.x / sz.y, 0.02, 30);
    cam.position.copy(h).addScaledVector(fwd, 0.62).add(new T.Vector3(0, 0.02, 0)); cam.lookAt(h.clone().add(new T.Vector3(0, -0.04, 0)));
    r.render(AV.scene, cam);
    const src = r.domElement, s = Math.min(src.width, src.height);
    const c = document.createElement('canvas'); c.width = c.height = 160; c.getContext('2d').drawImage(src, (src.width - s) / 2, (src.height - s) / 2, s, s, 0, 0, 160, 160);
    hide.forEach((o, i) => { o.visible = vis[i]; });
    return c.toDataURL('image/jpeg', 0.85);
  } catch (e) { return ''; }
}
async function avSetRec(k, patch) { const r = await avGet(k); if (!r) return; await avPut(k, Object.assign(r, patch)); }
{
  // Beim ersten Anzeigen eines Modells ohne Bild: eingebautes Bild, sonst Porträt aufnehmen
  const oShow = avShowFigure;
  avShowFigure = async function () {
    const res = await oShow.apply(this, arguments);
    const key = AV.key;
    if (key && AV.vrm) setTimeout(async () => {
      try {
        if (AV.key !== key || !AV.vrm) return;
        const r = await avGet(key); if (!avIsModelRec(key, r) || r.thumb) return;
        let t = r.thumbTried ? '' : await avThumbFromBuf(await r.blob.arrayBuffer());
        if (!t && AV.open && AV.key === key) t = avSnapThumb();
        await avSetRec(key, { thumb: t || '', thumbTried: true });
      } catch (e) { quietErr(e); }
    }, 2500);
    return res;
  };
  // (Bilder, Umbenennen und Foto stehen jetzt direkt in der Modell-Liste)
}

window.__appReady = true;

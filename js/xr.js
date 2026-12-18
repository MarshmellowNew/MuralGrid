/* Mural Grid XR: картинка на стене в очках (WebXR, immersive-ar). Проверить без очков нельзя:
   страница работает по описанию спецификации WebXR (hit-test), математика проверена отдельно. */
(function () {
  const $ = s => document.querySelector(s), M = XRM, v3 = M.v3;
  const S = { img: null, name: '', wcm: 100, n: 1, k: 0, cell: 0, op: 0.85, dim: true, grid: true, corner: false, pl: null, p1: null };
  const KEY = 'mural-xr';
  const msg = t => { $('#msg').textContent = t; };

  /* ---------- хранение: настройки в localStorage, картинка в IndexedDB ---------- */
  function idb() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('mural-xr', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  const idbGet = () => idb().then(d => new Promise(res => { const q = d.transaction('kv').objectStore('kv').get('img'); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); })).catch(() => null);
  const idbPut = b => idb().then(d => { d.transaction('kv', 'readwrite').objectStore('kv').put(b, 'img'); }).catch(() => {});
  const saveCfg = () => { try { localStorage.setItem(KEY, JSON.stringify({ wcm: S.wcm, n: S.n, k: S.k, cell: S.cell, name: S.name })); } catch (e) {} };

  function syncFields() { $('#xW').value = S.wcm; $('#xN').value = S.n; $('#xK').value = S.k + 1; $('#xCell').value = S.cell; }
  function readFields() {
    S.wcm = Math.max(10, parseFloat($('#xW').value) || 100);
    S.n = Math.max(1, Math.min(12, parseInt($('#xN').value) || 1));
    S.k = Math.max(0, Math.min(S.n * S.n - 1, (parseInt($('#xK').value) || 1) - 1));
    S.cell = Math.max(0, parseFloat($('#xCell').value) || 0);
    saveCfg();
  }
  ['#xW', '#xN', '#xK', '#xCell'].forEach(s => $(s).addEventListener('input', readFields));

  async function setImage(blob, name) {
    const bmp = await createImageBitmap(blob);
    const k = Math.min(1, 4096 / Math.max(bmp.width, bmp.height));
    S.img = k < 1 ? await createImageBitmap(blob, { resizeWidth: Math.round(bmp.width * k), resizeHeight: Math.round(bmp.height * k), resizeQuality: 'high' }) : bmp;
    S.name = name || 'картинка';
    const t = $('#thumb'); t.src = URL.createObjectURL(blob); t.hidden = false;
    $('#xInfo').hidden = false; $('#xName').textContent = `${S.name}, ${bmp.width}×${bmp.height}`;
    S.pl = null; S.p1 = null;
    checkSupport();
  }

  $('#xOpen').onclick = () => $('#xFile').click();
  $('#xFile').onchange = async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try {
      if (/json/.test(f.type) || /\.(json|mural)$/i.test(f.name)) {
        const d = JSON.parse(await f.text());
        if (!d.image) throw 0;
        const blob = await (await fetch(d.image)).blob();
        const s = d.state || {};
        if (s.wcm > 0) S.wcm = s.wcm;
        if (s.n > 0) S.n = s.n;
        S.k = Math.min(s.k || 0, S.n * S.n - 1);
        if (s.cellCm > 0 && s.cells) S.cell = s.cellCm;
        syncFields();
        await setImage(blob, 'проект'); idbPut(blob);
      } else { await setImage(f, f.name); idbPut(f); }
      readFields();
    } catch (err) { msg('Не удалось открыть файл'); }
  };

  /* ---------- проверка поддержки ---------- */
  async function checkSupport() {
    const go = $('#xGo');
    if (!navigator.xr) { msg('Этот браузер не поддерживает WebXR. Откройте страницу в браузере Meta Quest.'); go.disabled = true; return; }
    let ok = false;
    try { ok = await navigator.xr.isSessionSupported('immersive-ar'); } catch (e) {}
    if (!ok) { msg('AR с проходом камеры недоступен на этом устройстве.'); go.disabled = true; return; }
    if (!S.img) { msg('Сначала откройте картинку.'); go.disabled = true; return; }
    msg(''); go.disabled = false;
  }

  /* ---------- графика ---------- */
  const VS = `#version 300 es
in vec2 p; uniform mat4 uM, uV, uP; out vec2 vP;
void main(){ vP = p; gl_Position = uP * uV * uM * vec4(p, 0., 1.); }`;
  const FS = `#version 300 es
precision mediump float; in vec2 vP; out vec4 o;
uniform int uMode; uniform sampler2D uT; uniform float uA, uDim; uniform vec4 uF; uniform vec2 uG; uniform vec4 uC;
void main(){
  vec2 uv = vec2(vP.x + .5, .5 - vP.y);
  if (uMode == 0) {
    vec4 c = texture(uT, uv); float a = uA;
    bool inside = uv.x >= uF.x && uv.x <= uF.z && uv.y >= uF.y && uv.y <= uF.w;
    if (uDim < 1. && !inside) a *= uDim;
    if (uG.x > 0.) {
      vec2 g = uv / uG, w = fwidth(g) * 1.2, f = abs(fract(g - .5) - .5);
      float ln = max(1. - smoothstep(0., w.x, f.x), 1. - smoothstep(0., w.y, f.y));
      c.rgb = mix(c.rgb, vec3(1., .84, .04), ln * .9);
    }
    vec2 e = min(uv - uF.xy, uF.zw - uv); vec2 fw = fwidth(uv) * 2.5;
    if (uDim < 1. && (e.x > -fw.x && e.y > -fw.y) && (e.x < fw.x || e.y < fw.y)) { c.rgb = vec3(.2, 1., .45); a = 1.; }
    o = vec4(c.rgb, a);
  } else if (uMode == 1) { o = texture(uT, uv); }
  else if (uMode == 2) { float d = length(vP); if (d > .5) discard; o = vec4(uC.rgb, d > .34 ? 1. : .35); }
  else { o = uC; }
}`;

  function build(gl) {
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    gl.useProgram(pr);
    const u = {}; ['uM', 'uV', 'uP', 'uMode', 'uT', 'uA', 'uDim', 'uF', 'uG', 'uC'].forEach(n => u[n] = gl.getUniformLocation(pr, n));
    const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-.5, -.5, .5, -.5, -.5, .5, .5, .5]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc);
    const tex = img => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    return { gl, u, quad, loc, tex, pr };
  }

  /* ---------- сеанс ---------- */
  let sess = null;
  async function start() {
    readFields();
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { xrCompatible: true, alpha: true, antialias: true });
    if (!gl) { msg('WebGL2 недоступен'); return; }
    let session;
    try {
      session = await navigator.xr.requestSession('immersive-ar', { requiredFeatures: ['local-floor'], optionalFeatures: ['hit-test', 'plane-detection', 'anchors'] });
    } catch (e) { msg('Не удалось начать AR: ' + (e.message || e)); return; }
    const G = build(gl), { u } = G;
    let ref;
    try {
      session.updateRenderState({ baseLayer: new XRWebGLLayer(session, gl) });
      ref = await session.requestReferenceSpace('local-floor');
    } catch (e) { msg('Ошибка AR: ' + (e.message || e)); session.end(); return; }
    const imgTex = G.tex(S.img);
    // панель состояния, привязанная к голове
    const hc = Object.assign(document.createElement('canvas'), { width: 640, height: 160 }), hx = hc.getContext('2d');
    gl.activeTexture(gl.TEXTURE1);
    const hudTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, hudTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE0);
    let hudKey = '', hudUntil = 0;
    const aspect = S.img.height / S.img.width;

    const src = new Map();            // inputSource -> {hit, prev, ...}
    const hitSrc = new Map();
    function addSource(is) {
      if (is.targetRayMode !== 'tracked-pointer' || hitSrc.has(is)) return;
      hitSrc.set(is, null);
      if (session.requestHitTestSource) session.requestHitTestSource({ space: is.targetRaySpace }).then(h => hitSrc.set(is, h)).catch(() => {});
    }
    session.addEventListener('inputsourceschange', e => {
      e.added.forEach(addSource);
      e.removed.forEach(is => { const h = hitSrc.get(is); if (h && h.cancel) h.cancel(); hitSrc.delete(is); src.delete(is); });
    });
    session.inputSources.forEach(addSource);

    const hud = (t, ms) => { S.hud = t; hudUntil = performance.now() + (ms || 2500); };
    hud('Наведите луч на стену и нажмите курок', 6000);

    const place = (hit) => {
      if (!hit) { hud('Стена не найдена. Проведите лучом по ней'); return; }
      if (S.corner) {
        if (!S.p1) { S.p1 = hit; hud('Верхний левый угол отмечен. Теперь нижний правый'); return; }
        const r = M.cornerPlace(S.p1.p, hit.p, S.p1.n, aspect);
        S.p1 = null;
        if (!r) { hud('Углы заданы неверно: второй должен быть ниже и правее'); return; }
        S.pl = { c: r.c, n: r.n, roll: 0, w: r.w, h: r.h };
        hud(`Ширина ${Math.round(r.w * 100)} см`);
        return;
      }
      const w = S.pl ? S.pl.w : S.wcm / 100;
      S.pl = { c: hit.p, n: hit.n, roll: S.pl ? S.pl.roll : 0, w, h: w * aspect };
    };
    session.addEventListener('select', e => { const h = (src.get(e.inputSource) || {}).hit; place(h); });

    function frame(t, f) {
      session.requestAnimationFrame(frame);
      const dt = Math.min(0.1, (t - (frame.t || t)) / 1000); frame.t = t;
      const vp = f.getViewerPose(ref); if (!vp) return;
      const squeezers = [];
      // луч, попадание и кнопки
      session.inputSources.forEach(is => {
        const st = src.get(is) || { b: [], hit: null }; src.set(is, st);
        st.hit = null;
        const hs = hitSrc.get(is);
        if (hs) { const r = f.getHitTestResults(hs)[0]; if (r) { const p = r.getPose(ref); if (p) { const m = p.transform.matrix; st.hit = { p: [m[12], m[13], m[14]], n: [m[4], m[5], m[6]] }; } } }
        const rp = f.getPose(is.targetRaySpace, ref); st.ray = rp ? rp.transform : null;
        const gp = is.gamepad; if (!gp) return;
        const B = gp.buttons.map(b => b.pressed), ax = gp.axes, R = is.handedness === 'right', L = is.handedness === 'left';
        const was = i => !!st.b[i];
        const sx = ax[2] || 0, sy = ax[3] || 0;
        if (R && S.pl) {
          if (Math.abs(sy) > .2) { const k = Math.exp(-sy * dt * 0.9); S.pl.w = Math.min(30, Math.max(.05, S.pl.w * k)); S.pl.h = S.pl.w * aspect; }
          if (Math.abs(sx) > .2) S.pl.roll += sx * dt * 0.8;
        }
        if (L && Math.abs(sy) > .2) { S.op = Math.min(1, Math.max(.05, S.op - sy * dt * .6)); hud('Прозрачность ' + Math.round(S.op * 100) + '%', 800); }
        if (R && B[4] && !was(4)) { S.k = (S.k + 1) % (S.n * S.n); hud(`Фрагмент ${S.k + 1} из ${S.n * S.n}`); }
        if (R && B[5] && !was(5)) { S.k = (S.k + S.n * S.n - 1) % (S.n * S.n); hud(`Фрагмент ${S.k + 1} из ${S.n * S.n}`); }
        if (L && B[4] && !was(4)) { S.corner = !S.corner; S.p1 = null; hud(S.corner ? 'Режим двух углов: верх-лево, затем низ-право' : 'Режим: центр картинки'); }
        if (L && B[5] && !was(5)) { S.grid = !S.grid; hud(S.grid ? 'Клетки включены' : 'Клетки выключены'); }
        if (R && B[3] && !was(3)) { S.dim = !S.dim; hud(S.dim ? 'Подсветка фрагмента' : 'Вся картинка ярко'); }
        if (B[1]) squeezers.push({ is, st });
        st.b = B;
      });
      // грип: тащить одной рукой, растягивать двумя
      if (S.pl && squeezers.length === 2) {
        const a = squeezers[0].st.ray, b = squeezers[1].st.ray;
        if (a && b) {
          const d = v3.len(v3.sub([a.position.x, a.position.y, a.position.z], [b.position.x, b.position.y, b.position.z]));
          if (S.d0 && d > .02) { S.pl.w = Math.min(30, Math.max(.05, S.pl.w * d / S.d0)); S.pl.h = S.pl.w * aspect; }
          S.d0 = d;
        }
      } else {
        S.d0 = 0;
        if (S.pl && squeezers.length === 1 && squeezers[0].st.hit) { const h = squeezers[0].st.hit; S.pl.c = h.p; S.pl.n = h.n; }
      }

      // рисуем
      const layer = session.renderState.baseLayer;
      gl.bindFramebuffer(gl.FRAMEBUFFER, layer.framebuffer);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST);
      const ident = M.scale(1, 1, 1);
      // обновление панели
      const lines = [S.pl ? `Ширина ${Math.round(S.pl.w * 100)} см · фрагмент ${S.k + 1}/${S.n * S.n} · ${Math.round(S.op * 100)}%` : 'Картинка не поставлена', (S.corner ? 'Режим двух углов' : 'Режим центра') + (S.hud && performance.now() < hudUntil ? ' · ' + S.hud : '')];
      const key = lines.join('|');
      if (key !== hudKey) {
        hudKey = key; hx.clearRect(0, 0, 640, 160); hx.fillStyle = 'rgba(0,0,0,.6)';
        hx.beginPath(); hx.roundRect ? hx.roundRect(0, 0, 640, 160, 40) : hx.rect(0, 0, 640, 160); hx.fill();
        hx.fillStyle = '#fff'; hx.font = '600 30px sans-serif'; hx.textAlign = 'center';
        hx.fillText(lines[0], 320, 62); hx.font = '26px sans-serif'; hx.fillStyle = 'rgba(255,255,255,.8)'; hx.fillText(lines[1], 320, 112);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, hudTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, hc); gl.activeTexture(gl.TEXTURE0);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, G.quad); gl.vertexAttribPointer(G.loc, 2, gl.FLOAT, false, 0, 0);
      const fr = M.fragRect(S.n, S.k);
      vp.views.forEach(view => {
        const vpt = layer.getViewport(view); gl.viewport(vpt.x, vpt.y, vpt.width, vpt.height);
        gl.uniformMatrix4fv(u.uV, false, view.transform.inverse.matrix); gl.uniformMatrix4fv(u.uP, false, view.projectionMatrix);
        if (S.pl) {
          gl.uniform1i(u.uMode, 0); gl.uniform1i(u.uT, 0); gl.bindTexture(gl.TEXTURE_2D, imgTex);
          gl.uniformMatrix4fv(u.uM, false, M.model(S.pl.c, S.pl.n, S.pl.roll, S.pl.w, S.pl.h, .002));
          gl.uniform1f(u.uA, S.op); gl.uniform1f(u.uDim, S.dim && S.n > 1 ? .28 : 1);
          gl.uniform4f(u.uF, fr[0], fr[1], fr[2], fr[3]);
          const cmW = S.pl.w * 100; gl.uniform2f(u.uG, S.grid && S.cell > 0 ? S.cell / cmW : 0, S.grid && S.cell > 0 ? S.cell / (cmW * aspect) : 0);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
        // точки попадания и лучи
        src.forEach((st, is) => {
          if (st.hit) {
            gl.uniform1i(u.uMode, 2); gl.uniform4f(u.uC, 1, 1, 1, 1);
            gl.uniformMatrix4fv(u.uM, false, M.model(st.hit.p, st.hit.n, 0, .035, .035, .003)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          }
          if (st.ray) {   // луч: тонкая полоска из руки до точки попадания
            const o = [st.ray.position.x, st.ray.position.y, st.ray.position.z], m = st.ray.matrix, dir = v3.norm([-m[8], -m[9], -m[10]]);
            const L = st.hit ? v3.len(v3.sub(st.hit.p, o)) : 1.2, mid = v3.add(o, v3.mul(dir, L / 2));
            const eye = view.transform.position, side = v3.norm(v3.cross(dir, v3.sub([eye.x, eye.y, eye.z], mid)));
            gl.uniform1i(u.uMode, 3); gl.uniform4f(u.uC, 1, 1, 1, .55);
            const X = v3.mul(dir, L), Y = v3.mul(side, .003);
            gl.uniformMatrix4fv(u.uM, false, [X[0], X[1], X[2], 0, Y[0], Y[1], Y[2], 0, 0, 0, 1, 0, mid[0], mid[1], mid[2], 1]);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          }
        });
        // панель состояния перед лицом
        gl.bindBuffer(gl.ARRAY_BUFFER, G.quad); gl.vertexAttribPointer(G.loc, 2, gl.FLOAT, false, 0, 0);
        gl.uniform1i(u.uMode, 1); gl.uniform1i(u.uT, 1);
        gl.uniformMatrix4fv(u.uM, false, M.mul(vp.transform.matrix, M.mul(M.trans(0, -.28, -.8), M.scale(.34, .085, 1))));
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, hudTex); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.activeTexture(gl.TEXTURE0);
      });
    }
    sess = session;
    session.addEventListener('end', () => { sess = null; msg('Сеанс завершён'); });
    session.requestAnimationFrame(frame);
  }

  $('#xGo').onclick = start;
  window.MGXR = { S };

  /* ---------- запуск ---------- */
  try { const c = JSON.parse(localStorage.getItem(KEY) || '{}'); ['wcm', 'n', 'k', 'cell'].forEach(k => { if (c[k] != null) S[k] = c[k]; }); } catch (e) {}
  syncFields();
  idbGet().then(b => { if (b) setImage(b, 'последняя картинка').catch(() => {}); else checkSupport(); });
})();

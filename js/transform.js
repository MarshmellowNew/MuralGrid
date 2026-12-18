/* Быстрая трансформация изображения: размер, поворот, позиция (кнопки и ползунки),
   магниты масштаба (каждые 25%) и угла (каждые 90°), возврат в исходное положение, подсказка при жесте.
   100% = размер, при котором фрагмент помещается на экран. */
(function () {
  const { $, st, toast } = MG;
  const body = document.body;
  const TAU = Math.PI * 2, RAD = Math.PI / 180;
  const wrap = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };   // в (-π, π]
  const normDeg = r => { let d = Math.round(wrap(r) / RAD); return d === -180 ? 180 : d; };
  const pct = () => st.s / MG.fitScale() * 100;

  /* ---------- магниты ---------- */
  // масштаб: к ближайшим 25%, 50%, 75%, 100%, 125%…
  function snapScale(raw) {
    const fit = MG.fitScale(), p = raw / fit * 100, nearest = Math.round(p / 25) * 25;
    const thr = Math.max(2.5, nearest * 0.03);
    if (nearest >= 25 && Math.abs(p - nearest) <= thr) return { v: nearest / 100 * fit, hit: true };
    return { v: raw, hit: false };
  }
  // угол: к ближайшим 90°
  function snapAngle(raw) {
    const q = Math.PI / 2, nearest = Math.round(raw / q) * q;
    if (Math.abs(raw - nearest) <= 4 * RAD) return { v: nearest, hit: true };
    return { v: raw, hit: false };
  }

  /* ---------- подсказка ---------- */
  const hud = $('#hud');
  let hudT;
  function showHud(html, ms) {
    hud.innerHTML = html;
    hud.classList.add('show');
    clearTimeout(hudT);
    hudT = setTimeout(() => hud.classList.remove('show'), ms || 900);
  }
  function hudPose(sHit, rHit) {
    showHud(`<b class="${sHit ? 'snap' : ''}">${Math.round(pct())}%</b>&nbsp;·&nbsp;<b class="${rHit ? 'snap' : ''}">${normDeg(st.r)}°</b>`);
  }

  /* ---------- плавный переход ---------- */
  let tw = 0;
  function cancelTween() { if (tw) { cancelAnimationFrame(tw); tw = 0; } }
  function tween(to, dur) {
    cancelTween();
    const from = { x: st.x, y: st.y, s: st.s, r: st.r };
    const t0 = performance.now(), d = dur || 260;
    const dr = wrap(to.r - from.r);
    (function f(now) {
      let t = Math.min(1, (now - t0) / d);
      const e = 1 - Math.pow(1 - t, 3);
      st.x = from.x + (to.x - from.x) * e;
      st.y = from.y + (to.y - from.y) * e;
      st.s = from.s + (to.s - from.s) * e;
      st.r = from.r + dr * e;
      MG.apply();
      tw = t < 1 ? requestAnimationFrame(f) : 0;
    })(t0);
  }

  /* ---------- «исходное положение» ---------- */
  const pose = () => ({ x: st.x, y: st.y, s: st.s, r: st.r });
  // фиксируется при нажатии замка
  function markHome() { st.home = pose(); MG.store && MG.store.saveState(); }
  function goHome() {
    if (!st.src) return;
    const t = st.home || { x: 0, y: 0, s: MG.fitScale(), r: 0 };
    tween(t, 280);
    showHud(st.home ? 'Положение замка' : 'Исходное положение', 1100);
  }

  /* ---------- быстрая панель ---------- */
  const tSize = $('#tSize'), tRot = $('#tRot'), tX = $('#tX'), tY = $('#tY');
  const setVal = (el, v) => { if (document.activeElement !== el && +el.value !== v) el.value = v; };

  function sync() {
    if (!body.classList.contains('tf')) return;
    const p = Math.round(pct()), d = normDeg(st.r);
    $('#tSizeV').textContent = p + '%';
    $('#tRotV').textContent = d + '°';
    setVal(tSize, Math.max(10, Math.min(400, p)));
    setVal(tRot, d);
    setVal(tX, Math.max(-500, Math.min(500, Math.round(st.x))));
    setVal(tY, Math.max(-500, Math.min(500, Math.round(st.y))));
  }
  MG.syncTf = sync;

  const needImg = () => { if (st.src) return true; toast('Сначала откройте картинку'); return false; };
  const redraw = () => MG.apply();

  const ACT = {
    's+': k => { st.s = Math.min(60, st.s * (1 + 0.01 * k)); },
    's-': k => { st.s = Math.max(0.01, st.s / (1 + 0.01 * k)); },
    'r+': k => { st.r += k * RAD; },
    'r-': k => { st.r -= k * RAD; },
    up: k => { st.y -= k; }, down: k => { st.y += k; },
    left: k => { st.x -= k; }, right: k => { st.x += k; }
  };

  // нажатие и удержание: сначала шаг 1, затем быстрее
  function bindHold(btn) {
    const act = ACT[btn.dataset.act];
    let timer = 0, n = 0;
    const stop = () => { clearTimeout(timer); timer = 0; };
    const tick = () => {
      n++;
      const k = n < 6 ? 1 : n < 14 ? 2 : n < 26 ? 4 : 7;
      act(k); redraw();
      timer = setTimeout(tick, 55);
    };
    btn.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (!needImg()) return;
      cancelTween(); stop(); n = 0;
      try { btn.setPointerCapture(e.pointerId); } catch (x) {}
      act(1); redraw();
      timer = setTimeout(tick, 380);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => btn.addEventListener(t, stop));
    btn.addEventListener('contextmenu', e => e.preventDefault());
  }
  document.querySelectorAll('#tf .hold').forEach(bindHold);

  tSize.oninput = () => { if (!needImg()) return; cancelTween(); st.s = Math.max(0.01, MG.fitScale() * tSize.value / 100); redraw(); };
  tRot.oninput = () => { if (!needImg()) return; cancelTween(); st.r = (+tRot.value) * RAD; redraw(); };
  tX.oninput = () => { if (!needImg()) return; cancelTween(); st.x = +tX.value; redraw(); };
  tY.oninput = () => { if (!needImg()) return; cancelTween(); st.y = +tY.value; redraw(); };

  $('#tf').addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act;
    if (b.classList.contains('hold')) return;
    if (!needImg()) return;
    if (a === 'center') tween({ x: 0, y: 0, s: st.s, r: st.r }, 220);
    else if (a === 's100') tween({ x: st.x, y: st.y, s: MG.fitScale(), r: st.r }, 220);
    else if (a === 'r90') tween({ x: st.x, y: st.y, s: st.s, r: (Math.round(st.r / (Math.PI / 2)) + 1) * Math.PI / 2 }, 240);
    else if (a === 'home') goHome();
  });

  $('#bMove').onclick = () => {
    body.classList.remove('panel');
    body.classList.toggle('tf');
    sync();
  };

  MG.tf = { snapScale, snapAngle, hudPose, showHud, cancelTween, goHome, markHome, tween, wrap, sync };
})();

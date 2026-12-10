/* Жесты: один палец двигает, два пальца масштабируют и вращают (с магнитами 25% и 90°),
   три пальца листают фрагменты, двойной тап возвращает положение, короткое касание фокусирует,
   касание у направляющей перетаскивает её */
(function () {
  const { $, st } = MG;
  const touch = $('#touch');
  let G = null, tap = null, gd = null, sw = null, lastTap = null, tapTimer = 0;
  let sHit = false, rHit = false, pS = false, pR = false, od = null;

  // что двигаем: изображение или рамку калибровки
  const target = () => MG.calibOn ? MG.cal : st;
  const redraw = () => MG.calibOn ? MG.applyCal() : MG.apply();
  const canMove = () => MG.calibOn || (!st.locked && !!st.src);

  function snap(t) {
    const n = t.length, o = target();
    let mx = t[0].clientX, my = t[0].clientY, d = 1, a = 0;
    if (n > 1) {
      mx = (t[0].clientX + t[1].clientX) / 2;
      my = (t[0].clientY + t[1].clientY) / 2;
      d = Math.hypot(t[1].clientX - t[0].clientX, t[1].clientY - t[0].clientY) || 1;
      a = Math.atan2(t[1].clientY - t[0].clientY, t[1].clientX - t[0].clientX);
    }
    // rs, rr: «сырые» масштаб и угол без магнита, чтобы магнит отпускал, когда пальцы уходят дальше
    return { n: Math.min(n, 2), mx, my, d, a, rs: o.s, rr: o.r };
  }
  const avg3 = t => ({
    x: (t[0].clientX + t[1].clientX + t[2].clientX) / 3,
    y: (t[0].clientY + t[1].clientY + t[2].clientY) / 3
  });

  touch.addEventListener('touchstart', e => {
    e.preventDefault();
    MG.tf && MG.tf.cancelTween();
    const n = e.touches.length;
    pS = pR = false;
    // свайп вверх/вниз у правого края меняет прозрачность (работает и при замке)
    if (n === 1 && !MG.calibOn && !st.proj && st.src) {
      const t0 = e.touches[0];
      if (t0.clientX > innerWidth - 22 && t0.clientY > 112 && t0.clientY < innerHeight - 130) {
        od = { y: t0.clientY, o: st.opacity }; G = null; tap = null; gd = null;
        return;
      }
    }
    if (n === 3) {                       // свайп тремя пальцами
      const a = avg3(e.touches);
      sw = { x: a.x, y: a.y, done: false };
      G = null; tap = null; gd = null;
      return;
    }
    if (n === 1 && st.guides && !st.proj && !MG.calibOn) {
      const t = e.touches[0];
      const dx = Math.abs(t.clientX - st.gx), dy = Math.abs(t.clientY - st.gy);
      if (Math.min(dx, dy) < 16) { gd = dx < dy ? 'v' : 'h'; tap = null; G = null; return; }
    }
    tap = n === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() } : null;
    sHit = rHit = false;
    if (!canMove()) return;
    G = snap(e.touches);
  }, { passive: false });

  touch.addEventListener('touchmove', e => {
    e.preventDefault();
    if (od) {
      const t0 = e.touches[0];
      st.opacity = Math.min(1, Math.max(0.05, od.o + (od.y - t0.clientY) / (innerHeight * 0.55)));
      $('#opacity').value = Math.round(st.opacity * 100);
      MG.apply(); MG.save();
      MG.tf.showHud(`Прозрачность ${Math.round(st.opacity * 100)}%`, 700);
      return;
    }
    if (sw) {
      if (e.touches.length >= 3 && !sw.done) {
        const a = avg3(e.touches), dx = a.x - sw.x, dy = a.y - sw.y;
        if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy)) { MG.step(dx < 0 ? 1 : -1); sw.done = true; }
        else if (Math.abs(dy) > 70 && st.n > 1) { MG.step(dy < 0 ? st.n : -st.n); sw.done = true; }
      }
      return;
    }
    if (gd) {
      const t = e.touches[0];
      if (gd === 'v') st.gx = Math.max(0, Math.min(innerWidth, t.clientX));
      else st.gy = Math.max(0, Math.min(innerHeight, t.clientY));
      MG.updateGuides();
      return;
    }
    if (tap && Math.hypot(e.touches[0].clientX - tap.x, e.touches[0].clientY - tap.y) > 10) tap = null;
    if (e.touches.length > 1) tap = null;
    if (!G) return;
    const c = snap(e.touches);
    if (c.n !== G.n) { G = c; return; }
    const o = target();
    const cx = innerWidth / 2, cy = innerHeight / 2;

    let ns = o.s, nr = o.r;
    if (c.n === 2) {
      let dr = MG.tf.wrap(c.a - G.a);                 // без скачка на границе ±180°
      if (st.mirror && st.proj && !MG.calibOn) dr = -dr;
      G.rs *= c.d / G.d;
      G.rr += dr;
      G.rs = Math.min(60, Math.max(0.01, G.rs));
      if (MG.calibOn) { ns = G.rs; nr = G.rr; }
      else {
        const ss = MG.tf.snapScale(G.rs), sr = MG.tf.snapAngle(G.rr);
        ns = Math.min(60, Math.max(0.01, ss.v)); nr = sr.v;
        sHit = ss.hit; rHit = sr.hit;
        if ((sHit && !pS) || (rHit && !pR)) MG.extras && MG.extras.tick();
        pS = sHit; pR = rHit;
      }
    }
    const k = ns / o.s, dr = nr - o.r;
    const co = Math.cos(dr), si = Math.sin(dr);
    const vx = o.x - (G.mx - cx), vy = o.y - (G.my - cy);
    o.x = (c.mx - cx) + k * (vx * co - vy * si);
    o.y = (c.my - cy) + k * (vx * si + vy * co);
    o.s = ns; o.r = nr;
    G.n = c.n; G.mx = c.mx; G.my = c.my; G.d = c.d; G.a = c.a;
    redraw();
    if (c.n === 2 && !MG.calibOn) MG.tf.hudPose(sHit, rHit);
  }, { passive: false });

  function onSingleTap(x, y) {
    if (MG.calibOn) return;
    if (MG.pipette) { MG.pickAt(x, y); return; }
    // двойной тап: вернуть положение (только если замок открыт)
    if (lastTap && Date.now() - lastTap.t < 320 && Math.hypot(x - lastTap.x, y - lastTap.y) < 40) {
      clearTimeout(tapTimer); lastTap = null;
      if (canMove()) MG.tf.goHome();
      return;
    }
    lastTap = { x, y, t: Date.now() };
    clearTimeout(tapTimer);
    // фокус по касанию срабатывает с небольшой задержкой, чтобы двойной тап не вызывал его
    tapTimer = setTimeout(() => { lastTap = null; MG.onTap && MG.onTap(x, y); }, 300);
  }

  const end = e => {
    e.preventDefault();
    if (od) { if (!e.touches.length) od = null; return; }
    if (sw) { if (e.touches.length === 0) sw = null; return; }
    if (gd) { if (e.touches.length === 0) { gd = null; MG.save(); } return; }
    if (tap && e.touches.length === 0 && Date.now() - tap.t < 320) onSingleTap(tap.x, tap.y);
    tap = null;
    G = e.touches.length && canMove() ? snap(e.touches) : null;
    if (!e.touches.length) { sHit = rHit = false; }
  };
  touch.addEventListener('touchend', end, { passive: false });
  touch.addEventListener('touchcancel', e => { e.preventDefault(); tap = null; G = null; gd = null; sw = null; od = null; }, { passive: false });
})();

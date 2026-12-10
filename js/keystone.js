/* Подгонка углов для проектора: четыре угла экрана переносятся в точки на стене (гомография).
   Углы хранятся долями экрана st.kp = [TL, TR, BR, BL]. Матрица применяется к #stage в режиме проектора. */
(function () {
  const { $, st } = MG;
  const ID = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const pts = () => (Array.isArray(st.kp) && st.kp.length === 4 ? st.kp : ID);
  const isId = () => pts().every((p, i) => Math.abs(p[0] - ID[i][0]) < 1e-4 && Math.abs(p[1] - ID[i][1]) < 1e-4);

  // гомография по четырём парам точек (решение системы 8×8)
  function solve(src, dst) {
    const A = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = src[i], [u, v] = dst[i];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
    }
    for (let c = 0; c < 8; c++) {
      let m = c;
      for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[m][c])) m = r;
      [A[c], A[m]] = [A[m], A[c]];
      if (Math.abs(A[c][c]) < 1e-12) return null;
      for (let r = 0; r < 8; r++) {
        if (r === c) continue;
        const f = A[r][c] / A[c][c];
        for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k];
      }
    }
    return A.map((row, i) => row[8] / row[i]);   // h11..h32, h33 = 1
  }

  // CSS-преобразование для #stage (начало координат в центре экрана)
  function css() {
    const mir = st.mirror ? ' scaleX(-1)' : '';
    if (isId()) return st.mirror ? 'scaleX(-1)' : 'none';
    const W = innerWidth, H = innerHeight, p = pts();
    const src = [[-W / 2, -H / 2], [W / 2, -H / 2], [W / 2, H / 2], [-W / 2, H / 2]];
    const dst = p.map(q => [(q[0] - .5) * W, (q[1] - .5) * H]);
    const h = solve(src, dst);
    if (!h) return st.mirror ? 'scaleX(-1)' : 'none';
    return `matrix3d(${h[0]},${h[3]},0,${h[6]},${h[1]},${h[4]},0,${h[7]},0,0,1,0,${h[2]},${h[5]},0,1)${mir}`;
  }

  /* ---------- редактор ---------- */
  const box = $('#kp'), hs = [...box.querySelectorAll('.kh')];
  let on = false;
  function place() {
    const p = pts();
    $('#kpGrid').style.transform = css();
    hs.forEach((h, i) => { const cl = (v, m) => Math.max(34, Math.min(m - 34, v));   // ручку не уводим за край экрана
      h.style.left = cl(p[i][0] * innerWidth, innerWidth) + 'px'; h.style.top = cl(p[i][1] * innerHeight, innerHeight) + 'px'; });
  }
  function setOn(v) {
    on = v; box.hidden = !v; document.body.classList.toggle('kp', v);
    if (v) {
      if (!st.proj) { st.proj = true; document.body.classList.add('proj'); document.querySelector('.sw[data-k=proj]').classList.add('on'); MG.apply(); }
      if (!Array.isArray(st.kp)) st.kp = ID.map(p => p.slice());
      place();
    } else MG.save();
  }
  hs.forEach((h, i) => {
    let t0 = null;
    h.addEventListener('touchstart', e => {
      e.preventDefault(); e.stopPropagation();
      const t = e.touches[0]; t0 = { x: t.clientX, y: t.clientY, p: pts()[i].slice() };
      h.classList.add('on');
    }, { passive: false });
    h.addEventListener('touchmove', e => {
      e.preventDefault(); e.stopPropagation();
      if (!t0) return;
      const t = e.touches[0], k = st.kp.map(p => p.slice());
      k[i][0] = Math.max(-.3, Math.min(1.3, t0.p[0] + (t.clientX - t0.x) / innerWidth));
      k[i][1] = Math.max(-.3, Math.min(1.3, t0.p[1] + (t.clientY - t0.y) / innerHeight));
      st.kp = k; place();
    }, { passive: false });
    const end = e => { e.stopPropagation(); t0 = null; h.classList.remove('on'); MG.save(); };
    h.addEventListener('touchend', end); h.addEventListener('touchcancel', end);
  });
  const reset = () => { st.kp = ID.map(p => p.slice()); place(); MG.save(); };
  $('#kpOk').onclick = () => setOn(false);
  $('#kpReset').onclick = reset;
  $('#kpBtn').onclick = () => { $('#panel').classList.remove('open'); document.body.classList.remove('menu', 'panel'); setOn(true); };
  $('#kpClr').onclick = () => { reset(); MG.toast('Углы сброшены'); };
  addEventListener('resize', () => { if (on) place(); });

  MG.kp = { css, isId, solve, setOn };
})();

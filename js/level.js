/* Уровень и компенсация наклона (гомография при повороте камеры вокруг оптического центра) */
(function () {
  const { $, st } = MG;
  const rad = Math.PI / 180;
  const stage = $('#stage'), lvl = $('#lvl'), dot = $('#dot'), deg = $('#deg');

  function onOri(e) {
    if (e.beta == null || e.gamma == null) return;
    if (!st.gotOri) { st.b = e.beta; st.g = e.gamma; st.gotOri = true; }
    const a = 0.3;                         // лёгкое сглаживание
    st.b += (e.beta - st.b) * a;
    st.g += (e.gamma - st.g) * a;
  }

  function mmul(A, B) {
    const R = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) R[i][j] += A[i][k] * B[k][j];
    return R;
  }

  function homography() {
    if (st.proj) return MG.kp ? MG.kp.css() : (st.mirror ? 'scaleX(-1)' : 'none');
    if (!st.comp || !st.gotOri) return 'none';
    const sgn = st.inv ? -1 : 1, lim = 40 * rad;
    const b = Math.max(-lim, Math.min(lim, st.b * rad * sgn));
    const g = Math.max(-lim, Math.min(lim, st.g * rad * sgn));
    const cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g);
    const Rx = [[1, 0, 0], [0, cb, -sb], [0, sb, cb]];
    const Ry = [[cg, 0, sg], [0, 1, 0], [-sg, 0, cg]];
    const R = mmul(Rx, Ry);                // устройство -> мир
    const c = [1, -1, -1];                 // устройство -> камера (y вниз, z вперёд)
    const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) M[i][j] = c[i] * R[j][i] * c[j];   // C·Rᵀ·C
    const f = (innerHeight / 2) / Math.tan(st.fov * rad / 2);                                  // фокус в px
    const H00 = M[0][0], H01 = M[0][1], H02 = f * M[0][2];
    const H10 = M[1][0], H11 = M[1][1], H12 = f * M[1][2];
    const H20 = M[2][0] / f, H21 = M[2][1] / f, H22 = M[2][2];
    return `matrix3d(${H00},${H10},0,${H20},${H01},${H11},0,${H21},0,0,1,0,${H02},${H12},0,${H22})`;
  }

  function loop() {
    stage.style.transform = homography();
    const lim = 10, cl = v => Math.max(-lim, Math.min(lim, v));
    dot.setAttribute('cx', (cl(st.g) / lim * 20).toFixed(2));
    dot.setAttribute('cy', (cl(st.b) / lim * 20).toFixed(2));
    deg.textContent = (st.gotOri ? Math.hypot(st.b, st.g) : 0).toFixed(1) + '°';
    lvl.classList.toggle('ok', st.gotOri && Math.abs(st.b) < 1 && Math.abs(st.g) < 1);
    requestAnimationFrame(loop);
  }
  loop();

  MG.listenOrientation = () => window.addEventListener('deviceorientation', onOri, true);
})();

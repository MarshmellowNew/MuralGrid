/* Разбиение на фрагменты n×n (пропорции фрагмента = пропорции оригинала), клетки, реальный размер */
(function () {
  const { $, st, SHEETS } = MG;
  const frame = $('#frame'), cv = $('#ov'), ctx = cv.getContext('2d'), cells = $('#cells');
  const fileIn = $('#file');

  fileIn.onchange = () => {
    const f = fileIn.files[0];
    if (f) MG.img.loadFile(f);
    fileIn.value = '';
  };
  $('#pick').onclick = $('#bFile').onclick = () => fileIn.click();

  function renderTile(fit) {
    if (!st.view) return;
    const n = st.n, W = st.view.width, H = st.view.height;
    if (st.k >= n * n) st.k = 0;
    // если разрешение обработанной картинки изменилось, сохраняем размер на экране
    if (!fit && st.lastW && st.lastW !== W) st.s *= st.lastW / W;
    st.lastW = W;

    const col = st.k % n, row = Math.floor(st.k / n);
    const sx = Math.round(col * W / n), ex = Math.round((col + 1) * W / n);
    const sy = Math.round(row * H / n), ey = Math.round((row + 1) * H / n);
    const tw = ex - sx, th = ey - sy;
    cv.width = tw; cv.height = th;
    ctx.drawImage(st.view, sx, sy, tw, th, 0, 0, tw, th);
    drawWall(sx, sy);
    frame.style.width = tw + 'px';
    frame.style.height = th + 'px';
    if (fit) {
      st.s = fitScale();
      st.x = 0; st.y = 0; st.r = 0;
    }
    apply();
    updateCells();
    updateGeo();
  }

  // приглушённая вся стена вокруг фрагмента (проектор)
  const wall = $('#wall');
  function drawWall(sx, sy) {
    const on = st.proj && st.dimAll && st.view;
    wall.style.display = on ? 'block' : 'none';
    if (!on) return;
    const W = st.view.width, H = st.view.height;
    if (wall.width !== W || wall.height !== H) { wall.width = W; wall.height = H; }
    wall.getContext('2d').drawImage(st.view, 0, 0);
    Object.assign(wall.style, { position: 'absolute', left: -sx + 'px', top: -sy + 'px', width: W + 'px', height: H + 'px', opacity: .28, pointerEvents: 'none' });
  }
  // реальный размер на стене: фрагмент получает ширину wcm/n см при ширине проекции projCm
  function projReal() {
    if (!st.src || !(st.wcm > 0)) { MG.toast('Нужна ширина стены в «Сетка»'); return; }
    if (!(st.projCm > 0)) { MG.toast('Введите ширину проекции, см'); return; }
    st.s = (st.wcm / st.n) * (innerWidth / st.projCm) / cv.width; st.r = 0;
    apply(); MG.toast('Реальный размер');
  }
  // масштаб, при котором фрагмент помещается на экран: это «100%» в быстрой панели и магнитах
  function fitScale() {
    if (!cv.width || !cv.height) return 1;
    return Math.min(innerWidth * 0.9 / cv.width, innerHeight * 0.62 / cv.height);
  }

  function apply() {
    frame.style.transform =
      `translate(${st.x}px,${st.y}px) rotate(${st.r}rad) scale(${st.s}) translate(-50%,-50%)`;
    frame.style.setProperty('--u', (1 / st.s).toFixed(5) + 'px');
    cv.style.opacity = st.proj ? 1 : st.opacity;
    MG.syncTf && MG.syncTf();
    MG.store && MG.store.saveState();
  }

  /* Клетки поверх фрагмента. Линии лежат на кратных шагу сантиметрах всей стены,
     поэтому на стыках фрагментов они продолжают друг друга. */
  function updateCells() {
    if (!st.cells || !st.view || st.wcm <= 0 || st.cellCm <= 0) { cells.style.display = 'none'; return; }
    const n = st.n, W = st.view.width, H = st.view.height, tw = cv.width, th = cv.height;
    const tWcm = st.wcm / n, tHcm = tWcm * H / W;
    const col = st.k % n, row = Math.floor(st.k / n);
    const pxcm = tw / tWcm, step = st.cellCm * pxcm;
    if (step < 6) { cells.style.display = 'none'; return; }
    const offX = ((st.cellCm - ((col * tWcm) % st.cellCm)) % st.cellCm) * pxcm;
    const offY = ((st.cellCm - ((row * tHcm) % st.cellCm)) % st.cellCm) * (th / tHcm);
    const c = 'rgba(255,214,10,.85)', t = 'calc(1.2*var(--u))';
    cells.style.display = 'block';
    cells.style.backgroundImage =
      `linear-gradient(to right,${c} 0,${c} ${t},transparent ${t}),linear-gradient(to bottom,${c} 0,${c} ${t},transparent ${t})`;
    cells.style.backgroundSize = `${step}px 100%,100% ${step * (th / tHcm) / pxcm}px`;
    cells.style.backgroundPosition = `${offX}px 0,0 ${offY}px`;
  }

  // подобрать n так, чтобы фрагмент помещался на выбранный лист
  function fitSheet() {
    const d = st.sheet && MG.sheetDims(st.sheet);
    if (!d || !st.src || !st.wcm) return;
    const [a, b] = d, r = st.src.height / st.src.width;
    // лист можно положить любой стороной: берём вариант с меньшим числом листов
    const need = (SW, SH) => { let n = 1; for (; n < 24; n++) { const tw = st.wcm / n; if (tw <= SW && tw * r <= SH) break; } return n; };
    const n = Math.min(need(a, b), need(b, a));
    if (n !== st.n) { st.n = n; st.k = 0; st.done = {}; st.poses = {}; st.ref = null; renderTile(true); }
  }

  // масштаб 1:1: размер фрагмента на экране = его размеру на стене (по калибровке)
  function realSize() {
    if (!st.pxcm || !st.view || !cv.width) return false;
    const tWcm = st.wcm / st.n;
    if (!(tWcm > 0)) return false;
    st.s = st.pxcm * tWcm / cv.width;
    st.x = 0; st.y = 0;
    apply();
    return true;
  }

  function setN(n) {
    n = Math.max(1, Math.min(24, n));
    if (n === st.n) return;
    st.n = n; st.k = 0; st.done = {}; st.poses = {}; st.ref = null;
    renderTile(true);
    MG.ui();
  }

  // переход к фрагменту k: положение уходящего запоминается, у уже виденного восстанавливается
  function goTo(k) {
    if (k < 0 || k >= st.n * st.n || k === st.k) return;
    if (st.fragPose) st.poses[st.k] = { x: st.x, y: st.y, s: st.s, r: st.r };
    st.k = k;
    // эталон: каждый фрагмент открывается с тем же положением и масштабом, что запомнен
    const p = st.refOn && st.ref ? st.ref : st.fragPose && st.poses[k];
    if (p) Object.assign(st, { x: p.x, y: p.y, s: p.s, r: p.r });
    renderTile(false);   // иначе масштаб и положение сохраняются
    MG.ui();
  }
  function step(d) { goTo(st.k + d); }
  // запомнить текущее положение как эталон для всех фрагментов
  function setRef() {
    if (!st.view) return;
    st.ref = { x: st.x, y: st.y, s: st.s, r: st.r }; st.refOn = true;
    MG.save(); MG.store.saveState(); MG.ui(); MG.toast('Эталон запомнен');
  }
  function clearRef() { st.ref = null; st.refOn = false; MG.save(); MG.store.saveState(); MG.ui(); MG.toast('Эталон сброшен'); }

  /* Вспомогательные сетки поверх всего изображения: золотое сечение и диагонали */
  const geo = $('#geo');
  function updateGeo() {
    if (!geo) return;
    const n = st.n, col = st.k % n, row = Math.floor(st.k / n);
    let s = '';
    if (st.golden) {
      for (const f of [0.382, 0.618]) {
        const x = (f * n - col) * 100, y = (f * n - row) * 100;
        s += `<line class="g" x1="${x}" y1="-1000" x2="${x}" y2="1100"/><line class="g" x1="-1000" y1="${y}" x2="1100" y2="${y}"/>`;
      }
    }
    if (st.diag) {
      const a = -col * 100, b = -row * 100, c = (n - col) * 100, d = (n - row) * 100;
      s += `<line class="d" x1="${a}" y1="${b}" x2="${c}" y2="${d}"/><line class="d" x1="${c}" y1="${b}" x2="${a}" y2="${d}"/>`;
    }
    geo.innerHTML = s;
  }

  /* Экспорт текущего фрагмента в PNG: картинка, метки по углам и клетки, если они включены */
  function tileCanvas() {
    if (!st.view || !cv.width) return null;
    const k = Math.min(1, 3000 / Math.max(cv.width, cv.height)), w = Math.round(cv.width * k), h = Math.round(cv.height * k);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
    x.drawImage(cv, 0, 0, w, h);
    const lw = Math.max(1, w / 500);
    if (st.cells && st.wcm > 0 && st.cellCm > 0) {
      const n = st.n, W = st.view.width, H = st.view.height, tWcm = st.wcm / n, tHcm = tWcm * H / W;
      const col = st.k % n, row = Math.floor(st.k / n), pxx = w / tWcm, pxy = h / tHcm;
      x.strokeStyle = 'rgba(255,214,10,.9)'; x.lineWidth = lw; x.beginPath();
      for (let cm = Math.ceil(col * tWcm / st.cellCm) * st.cellCm; cm < (col + 1) * tWcm; cm += st.cellCm) { const px = (cm - col * tWcm) * pxx; x.moveTo(px, 0); x.lineTo(px, h); }
      for (let cm = Math.ceil(row * tHcm / st.cellCm) * st.cellCm; cm < (row + 1) * tHcm; cm += st.cellCm) { const py = (cm - row * tHcm) * pxy; x.moveTo(0, py); x.lineTo(w, py); }
      x.stroke();
    }
    // метки по углам
    // рамка фрагмента (по ней обрезают лист)
    const bw = Math.max(2, lw * 1.5);
    x.strokeStyle = '#000'; x.lineWidth = bw; x.strokeRect(bw / 2, bw / 2, w - bw, h - bw);
    return c;
  }
  async function exportTile() {
    const c = tileCanvas();
    if (!c) { MG.toast('Сначала откройте картинку'); return; }
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    const f = new File([blob], `fragment-${st.k + 1}-of-${st.n * st.n}.png`, { type: 'image/png' });
    MG.shareFile(f);
  }

  Object.assign(MG, { renderTile, apply, setN, step, goTo, updateGeo, exportTile, updateCells, projReal, setRef, clearRef, fitSheet, realSize, fitScale });
})();

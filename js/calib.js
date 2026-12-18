/* Калибровка масштаба по листу известного размера.
   Рамка в миллиметрах (1 см = 10 единиц), поэтому px экрана на см = масштаб рамки × 10. */
(function () {
  const { $, st, toast, save, SHEETS } = MG;
  const el = $('#calib'), body = document.body;
  const cal = MG.cal = { x: 0, y: 0, s: 1, r: 0 };
  let land = false;

  const key = () => st.sheet || 'A4';
  const name = () => MG.sheetTitle(key());
  function dims() { const d = MG.sheetDims(key()) || SHEETS.A4; return land ? [d[1], d[0]] : [d[0], d[1]]; }

  function size() {
    const [w, h] = dims();
    el.style.width = w * 10 + 'px';
    el.style.height = h * 10 + 'px';
    $('#calLabel').textContent = `${name()} · ${+w.toFixed(1)} × ${+h.toFixed(1)} см`;
    $('#caltxt').textContent = `Совместите рамку с листом ${name()} на камере. Держите телефон на рабочей высоте`;
  }
  function fit() {
    const [w, h] = dims();
    cal.x = 0; cal.y = 0; cal.r = 0;
    cal.s = Math.min(innerWidth * 0.8 / (w * 10), innerHeight * 0.5 / (h * 10));
    MG.applyCal();
  }

  MG.applyCal = () => {
    el.style.transform = `translate(${cal.x}px,${cal.y}px) rotate(${cal.r}rad) scale(${cal.s}) translate(-50%,-50%)`;
    el.style.setProperty('--u', (1 / cal.s).toFixed(5) + 'px');
  };

  function start() {
    MG.setMenu(false);
    land = false;
    size(); fit();
    MG.calibOn = true;
    body.classList.add('calib');
  }
  function stop() { MG.calibOn = false; body.classList.remove('calib'); }

  $('#calRot').onclick = () => { land = !land; size(); fit(); };
  $('#calCancel').onclick = stop;
  $('#calOk').onclick = () => {
    st.pxcm = cal.s * 10;
    save();
    stop();
    if (st.src && MG.realSize()) toast(`1 см = ${st.pxcm.toFixed(1)} px. Реальный размер включён`);
    else toast(`1 см = ${st.pxcm.toFixed(1)} px`);
    MG.ui();
  };

  MG.calib = { start };
})();

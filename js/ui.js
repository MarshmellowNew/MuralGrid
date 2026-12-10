/* Интерфейс: меню, вкладки настроек, замок, фокус, сетка, вид, переключатели */
(function () {
  const { $, st, toast, save } = MG;
  const body = document.body;
  const reticle = $('#reticle');
  const $$ = s => document.querySelectorAll(s);

  /* ---------- меню и вкладки ---------- */
  function setMenu(v) {
    body.classList.toggle('menu', v);
    if (!v) body.classList.remove('panel', 'tf');
    $('#fabUse').setAttribute('href', v ? '#i-plus' : '#i-dots');
  }
  MG.setMenu = setMenu;
  $('#fab').onclick = () => setMenu(!body.classList.contains('menu'));
  $('#bTune').onclick = () => {
    body.classList.remove('tf');
    body.classList.toggle('panel');
    $('#focusInfo').textContent = MG.cam.info();
  };
  function setTab(t) {
    st.tab = t;
    $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
    $$('.sec').forEach(s => s.classList.toggle('on', s.dataset.s === t));
    save();
  }
  $('#tabs').onclick = e => { const b = e.target.closest('button'); if (b) setTab(b.dataset.t); };

  $('#opacity').oninput = e => { st.opacity = e.target.value / 100; MG.apply(); save(); };

  /* ---------- замок: изображение и фокус ---------- */
  /* автоскрытие интерфейса: через 10 с после фиксации, пока не коснутся экрана */
  let idleT, wakeT = 0;
  const IDLE_MS = 10000;
  function armIdle() {
    clearTimeout(idleT);
    if (st.locked && st.src) idleT = setTimeout(() => {
      body.classList.remove('menu', 'panel', 'tf');
      $('#fabUse').setAttribute('href', '#i-dots');
      $('#mapPop').hidden = true; $('#mapBtn').classList.remove('on'); $('#projPop').hidden = true;
      body.classList.add('idle');
    }, IDLE_MS);
  }
  function wake(e) {
    if (body.classList.contains('idle')) {
      body.classList.remove('idle');
      wakeT = Date.now();                 // это касание только показывает интерфейс
      if (e && e.cancelable) e.preventDefault();
    }
    armIdle();
  }
  ['touchstart', 'pointerdown'].forEach(t => document.addEventListener(t, wake, { capture: true, passive: false }));
  MG.justWoke = () => Date.now() - wakeT < 600;

  $('#bLock').onclick = async () => {
    st.locked = !st.locked;
    if (st.locked && st.src) MG.tf.markHome();      // двойной тап вернёт к этому положению
    $('#bLock').classList.toggle('on', st.locked);
    $('#lockUse').setAttribute('href', st.locked ? '#i-lock' : '#i-unlock');
    armIdle();
    if (!st.locked) body.classList.remove('idle');
    if (!st.lockFocus) { toast(st.locked ? 'Положение зафиксировано' : 'Фиксация снята'); return; }
    st.focusLocked = st.locked;
    const ok = await MG.cam.lockFocus(st.locked);
    if (st.locked) toast(ok ? 'Положение и фокус зафиксированы' : 'Положение зафиксировано. Фокус в Safari заблокировать нельзя');
    else toast('Фиксация снята');
  };

  /* ---------- фокус ---------- */
  function showReticle(x, y, fail) {
    reticle.style.left = x + 'px';
    reticle.style.top = y + 'px';
    reticle.classList.remove('show', 'fail');
    void reticle.offsetWidth;
    reticle.classList.toggle('fail', !!fail);
    reticle.classList.add('show');
  }
  // Всё делается незаметно: камера не перезапускается, фонарик и настройки не сбрасываются.
  // Касание экрана показывает рамку только если камера действительно приняла запрос фокуса.
  async function doFocus(x, y, explicit) {
    if (st.focusLocked || MG.justWoke()) return;
    const px = x != null ? x : innerWidth / 2, py = y != null ? y : innerHeight / 2;
    const r = await MG.cam.refocus(x, y);
    if (explicit || r === 'native') showReticle(px, py, false);
  }
  $('#focusBtn').onclick = () => doFocus(null, null, true);
  MG.onTap = (x, y) => doFocus(x, y, false);

  /* ---------- фонарик ---------- */
  $('#torch').onclick = async () => {
    const r = await MG.cam.torch();
    if (r === 'unsupported') toast('Safari на iPhone не даёт управлять фонариком. Включите его в Пункте управления');
    else $('#torch').classList.toggle('on', r === 'on');
  };

  /* ---------- сетка ---------- */
  $('#nMinus').onclick = () => { st.sheet = ''; MG.setN(st.n - 1); save(); };
  $('#nPlus').onclick = () => { st.sheet = ''; MG.setN(st.n + 1); save(); };
  $('#prev').onclick = () => MG.step(-1);
  $('#next').onclick = () => MG.step(1);
  $('#done').onclick = () => {
    if (st.done[st.k]) delete st.done[st.k]; else st.done[st.k] = true;
    ui(); MG.store.saveState();
  };
  $('#wcm').oninput = e => {
    st.wcm = parseFloat(e.target.value) || 0;
    MG.fitSheet(); MG.updateCells(); ui(); save();
  };
  $('#sheets').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    st.sheet = st.sheet === b.dataset.sh ? '' : b.dataset.sh;
    MG.fitSheet(); ui(); save();
  };
  ['customW', 'customH'].forEach(id => {
    $('#' + id).oninput = e => { st[id] = parseFloat(e.target.value) || 0; MG.fitSheet(); ui(); save(); };
  });
  $('#cellCm').oninput = e => { st.cellCm = parseFloat(e.target.value) || 0; MG.updateCells(); save(); };
  $('#realBtn').onclick = () => {
    if (MG.realSize()) toast('Фрагмент в реальном размере');
    else toast('Сначала откройте картинку и сделайте калибровку');
  };
  $('#map').onclick = e => {
    const b = e.target.closest('.mc'); if (!b) return;
    MG.goTo(+b.dataset.i); MG.store.saveState();
  };
  $('#expTile').onclick = () => MG.exportTile();
  $('#map2').onclick = e => {
    const b = e.target.closest('.mc'); if (!b) return;
    setMapPop(false); MG.goTo(+b.dataset.i); MG.store.saveState();
  };
  function setMapPop(v) { $('#mapPop').hidden = !v; $('#mapBtn').classList.toggle('on', v); }
  $('#mapBtn').onclick = e => { e.stopPropagation(); setMapPop($('#mapPop').hidden); };
  document.addEventListener('pointerdown', e => {
    if (!$('#mapPop').hidden && !e.target.closest('#mapPop,#mapBtn')) setMapPop(false);
  }, true);

  /* ---------- вид ---------- */
  $('#modes').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    st.mode = b.dataset.m; ui(); MG.img.rebuildSoon(); save();
  };
  [['bright', 'bv'], ['contrast', 'cv'], ['thr', 'tv'], ['toneN', 'nv']].forEach(([k, v]) => {
    $('#' + k).oninput = e => { st[k] = +e.target.value; $('#' + v).textContent = st[k]; MG.img.rebuildSoon(); save(); };
  });
  $('#rotBtn').onclick = () => MG.img.rotate();
  $('#flipBtn').onclick = () => MG.img.flip();
  $('#resetView').onclick = () => {
    Object.assign(st, { mode: 'color', bright: 0, contrast: 0, thr: 35, toneN: 4, invertImg: false });
    ui(); MG.img.rebuildSoon(); save();
  };

  /* ---------- камера ---------- */
  $('#fov').oninput = e => { st.fov = +e.target.value; $('#fovv').textContent = st.fov + '°'; save(); };
  $('#calBtn').onclick = () => MG.calib.start();

  /* ---------- направляющие ---------- */
  MG.updateGuides = () => {
    $('#gv').style.left = st.gx + 'px';
    $('#gh').style.top = st.gy + 'px';
    body.classList.toggle('guides', st.guides);
  };

  /* ---------- карта фрагментов ---------- */
  let thumb = null, thumbSrc = null;
  function getThumb() {
    if (thumbSrc !== st.view) {
      const k = Math.min(1, 360 / Math.max(st.view.width, st.view.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(st.view.width * k));
      c.height = Math.max(1, Math.round(st.view.height * k));
      c.getContext('2d').drawImage(st.view, 0, 0, c.width, c.height);
      thumb = c.toDataURL('image/jpeg', .7); thumbSrc = st.view;
    }
    return thumb;
  }
  function renderMap() {
    const n = st.n, cs = Math.min(30, Math.floor(270 / n));
    fillMap($('#map2'), n, cs); fillMap($('#map'), n, 0);
  }
  function fillMap(m, n, cs) {
    const asp = st.view ? st.view.height / st.view.width : 1;
    const ch = Math.max(8, Math.round(cs * asp));
    const url = st.view ? getThumb() : '';
    if (!cs) { m.style.gridTemplateColumns = `repeat(${n},1fr)`; m.style.width = `min(100%,${n * 70}px)`; }
    else m.style.gridTemplateColumns = `repeat(${n},${cs}px)`;
    m.innerHTML = '';
    for (let i = 0; i < n * n; i++) {
      const b = document.createElement('button');
      b.className = 'mc' + (i === st.k ? ' cur' : '') + (st.done[i] ? ' dn' : '');
      if (cs) { b.style.width = cs + 'px'; b.style.height = ch + 'px'; } else b.style.aspectRatio = `${1 / asp}`;
      if (url) {
        b.style.backgroundImage = `url(${url})`;
        b.style.backgroundSize = `${n * 100}% ${n * 100}%`;
        b.style.backgroundPosition = `${n > 1 ? (i % n) / (n - 1) * 100 : 0}% ${n > 1 ? Math.floor(i / n) / (n - 1) * 100 : 0}%`;
      }
      b.dataset.i = i;
      if (st.done[i]) b.textContent = '✓';
      m.appendChild(b);
    }
  }

  function ui() {
    const n = st.n, t = n * n, col = st.k % n, row = Math.floor(st.k / n);
    const dn = Object.keys(st.done).length;
    body.classList.toggle('grid', n > 1 && !!st.src);
    $('#nVal').textContent = n;
    $('#tcount').textContent = t === 1 ? '1 фрагмент' : `${n}×${n} = ${t} фрагм.` + (dn ? `, готово ${dn} (${Math.round(dn / t * 100)}%)` : '');
    $('#tlabel').textContent = `${st.k + 1} / ${t}` + (st.done[st.k] ? ' ✓' : '');
    $('#nlabel').textContent = `${row + 1}·${col + 1}`;
    $('#prev').disabled = st.k === 0;
    $('#next').disabled = st.k === t - 1;
    $('#done').classList.toggle('on', !!st.done[st.k]);
    if (st.src && st.wcm > 0) {
      const w = st.wcm / n, h = w * st.src.height / st.src.width;
      $('#tsize').textContent = `фрагмент ≈ ${w.toFixed(1)} × ${h.toFixed(1)} см; стена ≈ ${st.wcm.toFixed(0)} × ${(st.wcm * st.src.height / st.src.width).toFixed(0)} см`;
    } else $('#tsize').textContent = 'откройте картинку';
    $('#refInfo').textContent = st.ref ? `Запомнен: масштаб ${Math.round(st.ref.s * 100)}%, поворот ${Math.round(st.ref.r * 180 / Math.PI)}°` : 'Поставьте первый фрагмент и нажмите «Запомнить»: остальные откроются так же';
    $$('#sheets .chip').forEach(b => b.classList.toggle('on', b.dataset.sh === st.sheet));
    {
      const d = st.sheet && MG.sheetDims(st.sheet);
      let h = 'Сетка подберётся сама';
      if (d && st.src && st.wcm > 0) {
        const w = st.wcm / n, fh = w * st.src.height / st.src.width, fit = Math.max(Math.min(d[0] / w, d[1] / fh), Math.min(d[1] / w, d[0] / fh));
        h = fit >= 1 ? `${t} лист. ${MG.sheetTitle(st.sheet)}, фрагмент ${w.toFixed(1)}×${fh.toFixed(1)} см, запас по листу ${Math.round((1 - 1 / fit / fit) * 100)}%` : 'Фрагмент больше листа: уменьшите ширину стены или выберите формат крупнее';
      } else if (d) h = 'Введите ширину стены';
      $('#sheetHint').textContent = h;
    }
    $('#customRow').hidden = st.sheet !== 'custom';
    $$('#modes button').forEach(b => b.classList.toggle('on', b.dataset.m === st.mode));
    $('#thrRow').hidden = st.mode !== 'edge';
    $('#toneRow').hidden = st.mode !== 'tone';
    $('#toneN').value = st.toneN; $('#nv').textContent = st.toneN;
    $('#bright').value = st.bright; $('#bv').textContent = st.bright;
    $('#contrast').value = st.contrast; $('#cv').textContent = st.contrast;
    $('#thr').value = st.thr; $('#tv').textContent = st.thr;
    $$('.sw[data-k]').forEach(el => el.classList.toggle('on', !!st[el.dataset.k]));
    $('#realBtn').disabled = !st.pxcm || !st.src;
    $('#pxInfo').textContent = st.pxcm ? `Калибровка: 1 см = ${st.pxcm.toFixed(1)} px (на той высоте, где её делали)` : 'Не выполнена';
    $('#mapWrap').hidden = !st.src || n < 2;
    const pr = t ? Object.keys(st.done).length / t * 100 : 0;
    $('#progI').style.width = $('#progI2').style.width = pr + '%';
    $('#hRow').hidden = !st.hOn;
    $('#hInfo').textContent = st.pxcm ? 'Красная линия на экране' : 'Нужна калибровка';
    if (st.src && n > 1) renderMap();
    MG.extras && MG.extras.hline();
  }
  MG.ui = ui;

  /* ---------- переключатели ---------- */
  $$('.sw[data-k]').forEach(el => {
    const k = el.dataset.k;
    el.onclick = () => {
      st[k] = !st[k];
      el.classList.toggle('on', st[k]);
      if (k === 'proj') {
        body.classList.toggle('proj', st.proj);
        if (st.proj) toast('Режим проектора. Выведите экран через AirPlay или кабель');
      }
      if (k === 'af') MG.cam.setAuto(st.af);
      if (k === 'invertImg') MG.img.rebuildSoon();
      if (k === 'cells') MG.updateCells();
      if (k === 'dimAll' || k === 'proj') MG.renderTile(false);
      if (k === 'guides') MG.updateGuides();
      if (k === 'golden' || k === 'diag') MG.updateGeo();
      if (k === 'hOn') { MG.extras.hline(); ui(); }
      if (k === 'haptic' && st.haptic) MG.extras.tick();
      if (k === 'autoDim') MG.extras.dim();
      MG.apply(); save();
    };
  });

  /* начальные значения из сохранённых настроек */
  if (!st.gx) st.gx = Math.round(innerWidth / 2);
  if (!st.gy) st.gy = Math.round(innerHeight / 2);
  $('#opacity').value = Math.round(st.opacity * 100);
  $('#fov').value = st.fov; $('#fovv').textContent = st.fov + '°';
  $('#wcm').value = st.wcm;
  $('#projCm').value = st.projCm || '';
  $('#projCm').oninput = e => { st.projCm = parseFloat(e.target.value) || 0; save(); };
  $('#projReal').onclick = () => MG.projReal();
  $('#refSet').onclick = () => MG.setRef();
  $('#refClr').onclick = () => MG.clearRef();
  $('#cellCm').value = st.cellCm;
  $('#hCm').value = st.hCm; $('#hCenter').value = st.hCenter;
  ['hCm', 'hCenter'].forEach(id => { $('#' + id).oninput = e => { st[id] = parseFloat(e.target.value) || 0; MG.extras.hline(); save(); }; });
  $('#customW').value = st.customW; $('#customH').value = st.customH;
  MG.updateGuides();
  setTab(st.tab || 'grid');
  ui();
})();

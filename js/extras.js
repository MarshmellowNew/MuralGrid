/* Дополнения: линия высоты, палитра и пипетка, отклик при магните, автоприглушение */
(function () {
  // адрес страницы XR для браузера очков
  setTimeout(() => {
    const b = document.getElementById('xrLink'); if (!b) return;
    b.onclick = async () => {
      const url = new URL('xr.html', location.href).href;
      try { await navigator.clipboard.writeText(url); MG.toast('Адрес скопирован'); } catch (e) { MG.toast(url, 4000); }
    };
  }, 0);
  const { $, st, toast } = MG;
  const body = document.body;

  /* ---------- линия высоты от пола ---------- */
  // y на экране = центр − (высота линии − высота центра экрана) × пикселей на см (по калибровке)
  function hline() {
    const el = $('#hline');
    if (st.hOn && !st.pxcm) { st.hOn = false; toast('Сначала калибровка по листу: Камера → Масштаб'); }
    el.hidden = !st.hOn;
    if (st.hOn) {
      el.style.top = (innerHeight / 2 - (st.hCm - st.hCenter) * st.pxcm) + 'px';
      el.firstElementChild.textContent = Math.round(st.hCm * 10) / 10 + ' см';
    }
  }

  /* ---------- цвета ---------- */
  const hex = (r, g, b) => '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  function copy(t) {
    const done = () => toast(`${t} скопирован`);
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, () => toast(t));
    else toast(t);
  }
  // основные цвета текущего фрагмента: корзины по 4 бита на канал, близкие цвета не повторяются
  function palette() {
    if (!st.src) { toast('Сначала откройте картинку'); return; }
    const n = st.n, W = st.src.width, H = st.src.height, col = st.k % n, row = Math.floor(st.k / n);
    const sw = W / n, sh = H / n, c = document.createElement('canvas');
    c.width = 48; c.height = Math.max(1, Math.round(48 * sh / sw));
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(st.src, col * sw, row * sh, sw, sh, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height).data, bins = new Map();
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) continue;
      const k = (d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | (d[i + 2] >> 4);
      const b = bins.get(k) || { n: 0, r: 0, g: 0, b: 0 };
      b.n++; b.r += d[i]; b.g += d[i + 1]; b.b += d[i + 2];
      bins.set(k, b);
    }
    const out = [];
    [...bins.values()].sort((a, b) => b.n - a.n).forEach(b => {
      const r = b.r / b.n, g = b.g / b.n, bl = b.b / b.n;
      if (out.length < 6 && out.every(o => Math.hypot(o[0] - r, o[1] - g, o[2] - bl) > 55)) out.push([r, g, bl]);
    });
    const box = $('#pal');
    box.innerHTML = '';
    out.forEach(o => {
      const h = hex(...o), b = document.createElement('button');
      b.innerHTML = `<i style="background:${h}"></i>${h}`;
      b.onclick = () => copy(h);
      box.appendChild(b);
    });
  }
  $('#palBtn').onclick = palette;

  // пипетка: следующее касание берёт цвет изображения под пальцем (с учётом наклона)
  $('#pipBtn').onclick = () => {
    if (!st.src) { toast('Сначала откройте картинку'); return; }
    MG.pipette = true; body.classList.add('pipette');
    MG.setMenu(false);
    MG.tf.showHud('Коснитесь точки на картинке', 2500);
  };
  MG.pickAt = (px, py) => {
    MG.pipette = false; body.classList.remove('pipette');
    const cv = $('#ov'), st0 = getComputedStyle($('#stage')).transform, fr = getComputedStyle($('#frame')).transform;
    let p;
    try {
      const M = new DOMMatrix().translate(innerWidth / 2, innerHeight / 2)
        .multiply(new DOMMatrix(st0 === 'none' ? undefined : st0)).multiply(new DOMMatrix(fr));
      p = M.inverse().transformPoint(new DOMPoint(px, py, 0, 1));
    } catch (e) { return; }
    const X = p.x / p.w, Y = p.y / p.w;
    if (!(X >= 0 && Y >= 0 && X < cv.width && Y < cv.height)) { MG.tf.showHud('Точка вне картинки', 1200); return; }
    const n = st.n, col = st.k % n, row = Math.floor(st.k / n);
    const W = st.src.width / n, H = st.src.height / n;
    const c = document.createElement('canvas'); c.width = c.height = 1;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(st.src, col * W + X / cv.width * W, row * H + Y / cv.height * H, 1, 1, 0, 0, 1, 1);
    const d = x.getImageData(0, 0, 1, 1).data, h = hex(d[0], d[1], d[2]);
    MG.tf.showHud(`<span class="dot" style="background:${h}"></span>${h}`, 2600);
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(h).catch(() => {});
  };

  /* ---------- отклик при магните ---------- */
  let ac;
  function tick() {
    if (!st.haptic) return;
    try { if (navigator.vibrate) navigator.vibrate(8); } catch (e) {}
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
      o.frequency.value = 1700;
      g.gain.setValueAtTime(.05, t); g.gain.exponentialRampToValueAtTime(.0001, t + .03);
      o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + .04);
    } catch (e) {}
  }

  /* ---------- автоприглушение в тёмном помещении ---------- */
  let dimT;
  function dim() {
    clearInterval(dimT);
    if (!st.autoDim) { body.classList.remove('dim'); return; }
    const c = document.createElement('canvas'); c.width = 16; c.height = 12;
    const x = c.getContext('2d', { willReadFrequently: true });
    dimT = setInterval(() => {
      const v = $('#cam');
      if (!v || !v.videoWidth) return;
      try { x.drawImage(v, 0, 0, 16, 12); } catch (e) { return; }
      const d = x.getImageData(0, 0, 16, 12).data;
      let s = 0;
      for (let i = 0; i < d.length; i += 4) s += .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2];
      s /= 192;
      const on = body.classList.contains('dim');
      if (!on && s < 45) body.classList.add('dim');
      else if (on && s > 70) body.classList.remove('dim');
    }, 1500);
  }

  MG.extras = { hline, tick, dim, palette };
  hline(); dim();
})();

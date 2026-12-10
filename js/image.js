/* Обработка изображения: поворот/отражение, яркость и контраст, Ч/Б, контур (фильтр Собеля) */
(function () {
  const { $, st, toast } = MG;
  let tmr;

  function decode(blob) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(blob), im = new Image();
      im.onload = () => {
        // iOS ограничивает размер canvas: уменьшаем до 4096 по длинной стороне
        const k = Math.min(1, 4096 / Math.max(im.width, im.height));
        const c = document.createElement('canvas');
        c.width = Math.round(im.width * k);
        c.height = Math.round(im.height * k);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        res(c);
      };
      im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('decode')); };
      im.src = url;
    });
  }

  // base -> src: поворот на 90° и отражение по горизонтали (в системе экрана)
  function buildSrc() {
    const b = st.base, r = st.rot % 4, sw = r % 2 === 1;
    const c = document.createElement('canvas');
    c.width = sw ? b.height : b.width;
    c.height = sw ? b.width : b.height;
    const x = c.getContext('2d');
    x.translate(c.width / 2, c.height / 2);
    x.scale(st.flip ? -1 : 1, 1);
    x.rotate(r * Math.PI / 2);
    x.drawImage(b, -b.width / 2, -b.height / 2);
    st.src = c;
  }

  // src -> view
  function rebuildView() {
    if (!st.src) return;
    const plain = st.mode === 'color' && !st.bright && !st.contrast && !st.invertImg;
    if (plain) { st.view = st.src; return; }

    const k = Math.min(1, 2560 / Math.max(st.src.width, st.src.height));
    const w = Math.round(st.src.width * k), h = Math.round(st.src.height * k), N = w * h;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(st.src, 0, 0, w, h);
    const id = x.getImageData(0, 0, w, h), d = id.data;

    const f = (259 * (st.contrast + 255)) / (255 * (259 - st.contrast));
    const bo = st.bright * 1.28;
    const adj = v => { v = f * (v - 128) + 128 + bo; return v < 0 ? 0 : v > 255 ? 255 : v; };

    if (st.mode === 'edge') {
      let g = new Float32Array(N);
      for (let i = 0, p = 0; i < N; i++, p += 4) g[i] = adj(0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]);
      // лёгкое сглаживание [1 2 1], чтобы не ловить шум
      const t = new Float32Array(N);
      for (let y = 0; y < h; y++) {
        const o = y * w;
        t[o] = g[o]; t[o + w - 1] = g[o + w - 1];
        for (let xx = 1; xx < w - 1; xx++) t[o + xx] = (g[o + xx - 1] + 2 * g[o + xx] + g[o + xx + 1]) / 4;
      }
      for (let y = 1; y < h - 1; y++) {
        const o = y * w;
        for (let xx = 0; xx < w; xx++) g[o + xx] = (t[o - w + xx] + 2 * t[o + xx] + t[o + w + xx]) / 4;
      }
      const th = st.thr * 3, soft = th * 0.6 + 8, col = st.invertImg ? 255 : 0;
      for (let p = 0; p < N * 4; p += 4) { d[p] = d[p + 1] = d[p + 2] = col; d[p + 3] = 0; }
      for (let y = 1; y < h - 1; y++) {
        for (let xx = 1; xx < w - 1; xx++) {
          const i = y * w + xx;
          const gx = (g[i - w + 1] + 2 * g[i + 1] + g[i + w + 1]) - (g[i - w - 1] + 2 * g[i - 1] + g[i + w - 1]);
          const gy = (g[i + w - 1] + 2 * g[i + w] + g[i + w + 1]) - (g[i - w - 1] + 2 * g[i - w] + g[i - w + 1]);
          let a = (Math.sqrt(gx * gx + gy * gy) - th) / soft;
          d[i * 4 + 3] = (a < 0 ? 0 : a > 1 ? 255 : a * 255);
        }
      }
    } else if (st.mode === 'tone') {
      // тональный разбор: яркость делится на N ступеней с равной площадью
      const n = Math.max(3, Math.min(5, st.toneN | 0 || 4)), L = new Uint8Array(N), hist = new Uint32Array(256);
      for (let i = 0, p = 0; i < N; i++, p += 4) { const v = adj(0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]) | 0; L[i] = v; hist[v]++; }
      const th = []; let acc = 0, j = 1;
      for (let v = 0; v < 256 && j < n; v++) { acc += hist[v]; while (j < n && acc >= N * j / n) { th.push(v); j++; } }
      while (th.length < n - 1) th.push(255);
      for (let i = 0, p = 0; i < N; i++, p += 4) {
        let q = 0; while (q < n - 1 && L[i] > th[q]) q++;
        let o = Math.round(255 * q / (n - 1)); if (st.invertImg) o = 255 - o;
        d[p] = d[p + 1] = d[p + 2] = o;
      }
    } else {
      const gray = st.mode === 'gray', inv = st.invertImg;
      for (let p = 0; p < N * 4; p += 4) {
        let r = d[p], g2 = d[p + 1], b = d[p + 2];
        if (gray) r = g2 = b = 0.299 * r + 0.587 * g2 + 0.114 * b;
        r = adj(r); g2 = adj(g2); b = adj(b);
        if (inv) { r = 255 - r; g2 = 255 - g2; b = 255 - b; }
        d[p] = r; d[p + 1] = g2; d[p + 2] = b;
      }
    }
    x.putImageData(id, 0, 0);
    st.view = c;
  }

  // пересчёт с задержкой, пока двигают ползунок
  function rebuildSoon() {
    clearTimeout(tmr);
    tmr = setTimeout(() => {
      rebuildView();
      MG.renderTile(false);
      MG.store.saveState();
    }, 150);
  }

  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function makeThumb() {
    const k = Math.min(1, 140 / Math.max(st.src.width, st.src.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(st.src.width * k)); c.height = Math.max(1, Math.round(st.src.height * k));
    c.getContext('2d').drawImage(st.src, 0, 0, c.width, c.height);
    st.thumb = c.toDataURL('image/jpeg', .6);
  }

  async function loadFile(file) {
    if (st.src) MG.store.saveNow();
    try {
      st.base = await decode(file);
    } catch (e) { toast('Не удалось открыть изображение'); return; }
    Object.assign(st, { rot: 0, flip: false, n: 1, k: 0, done: {}, cdone: {}, clog: [], poses: {}, ref: null, lastW: 0, home: null, pid: newId(), blob: file });
    buildSrc(); rebuildView(); makeThumb();
    $('#empty').hidden = true;
    MG.renderTile(true);
    MG.ui();
    await MG.store.saveBlob(file);
    await MG.store.saveNow();
    await MG.store.trim();
    MG.proj && MG.proj.render();
  }

  // adopt: проект без идентификатора (старый или импортированный) получает его и попадает в список
  async function restore(blob, s, adopt) {
    try {
      st.base = await decode(blob);
    } catch (e) { toast('Не удалось открыть сохранённое изображение'); return; }
    Object.assign(st, {
      rot: s.rot || 0, flip: !!s.flip, n: s.n || 1, k: s.k || 0, done: s.done || {}, cdone: s.cdone || {}, clog: s.clog || [],
      x: s.x || 0, y: s.y || 0, s: s.s || 1, r: s.r || 0, home: s.home || null,
      poses: s.poses || {}, ref: s.ref || null, pid: s.pid || newId(), blob
    });
    buildSrc(); rebuildView(); makeThumb();
    st.lastW = s.lw || st.view.width;
    $('#empty').hidden = true;
    MG.renderTile(false);
    MG.ui();
    await MG.store.saveBlob(blob);        // текущий проект и запись в списке
    await MG.store.saveNow();
    if (adopt) await MG.store.trim();
    MG.proj && MG.proj.render();
  }

  function transformed() {
    st.done = {}; st.cdone = {}; st.clog = []; st.home = null; st.poses = {}; st.ref = null;
    buildSrc(); rebuildView();
    MG.renderTile(true);
    MG.ui();
    MG.store.saveState();
  }
  function rotate() { if (!st.base) return; st.rot = (st.rot + 1) % 4; transformed(); }
  function flip() { if (!st.base) return; st.flip = !st.flip; transformed(); }

  MG.img = { loadFile, restore, rotate, flip, rebuildSoon, rebuildView };
})();

/* Наборы приборов (маркеры, карандаши), подбор ближайшего цвета (CIEDE2000) и разбор изображения на цвета */
(function () {
  const KEY = 'mural-sets';
  const clone = o => JSON.parse(JSON.stringify(o));
  let sets = [];

  function load() {
    try { sets = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { sets = null; }
    if (!Array.isArray(sets)) sets = [];
    // встроенные наборы добавляются, если их ещё нет; изменённые пользователем не трогаются
    (MG.DEFAULT_SETS || []).forEach(d => { if (!sets.some(s => s.id === d.id)) sets.push(Object.assign(clone(d), { on: !d.off })); });
  }
  // порядок по номерам: сначала числа по возрастанию, затем буквенные коды (BG, CG, GG, WG) по группам
  function codeKey(code) {
    const m = String(code).match(/^([A-Za-zА-Яа-я]*)\s*([\d.]*)/), pre = (m[1] || '').toUpperCase(), n = parseFloat(m[2]);
    return [pre ? 1 : 0, pre, isNaN(n) ? 0 : n];
  }
  function cmpCode(a, b) {
    const x = codeKey(a), y = codeKey(b);
    return x[0] - y[0] || (x[1] < y[1] ? -1 : x[1] > y[1] ? 1 : 0) || x[2] - y[2] || String(a).localeCompare(String(b));
  }
  function sortAll() { sets.forEach(s => s.items.sort((p, q) => cmpCode(p.c, q.c))); }
  function save() { sortAll(); try { localStorage.setItem(KEY, JSON.stringify(sets)); } catch (e) {} }
  load(); sortAll();

  /* ---------- цвет ---------- */
  const hex2rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) || 0);
  const rgb2hex = (r, g, b) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  function lab(r, g, b) {
    r = lin(r); g = lin(g); b = lin(b);
    let x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047;
    let y = 0.2126729 * r + 0.7151522 * g + 0.0721750 * b;
    let z = (0.0193339 * r + 0.1191920 * g + 0.9503041 * b) / 1.08883;
    const f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
    x = f(x); y = f(y); z = f(z);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  }
  // CIEDE2000
  const D2R = Math.PI / 180;
  function dE(a, b) {
    const [L1, a1, b1] = a, [L2, a2, b2] = b;
    const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), Cb = (C1 + C2) / 2;
    const G = 0.5 * (1 - Math.sqrt(Math.pow(Cb, 7) / (Math.pow(Cb, 7) + 6103515625)));
    const ap1 = (1 + G) * a1, ap2 = (1 + G) * a2;
    const Cp1 = Math.hypot(ap1, b1), Cp2 = Math.hypot(ap2, b2);
    let h1 = Math.atan2(b1, ap1) / D2R; if (h1 < 0) h1 += 360;
    let h2 = Math.atan2(b2, ap2) / D2R; if (h2 < 0) h2 += 360;
    const dL = L2 - L1, dC = Cp2 - Cp1;
    let dh = 0;
    if (Cp1 * Cp2 !== 0) { dh = h2 - h1; if (dh > 180) dh -= 360; else if (dh < -180) dh += 360; }
    const dH = 2 * Math.sqrt(Cp1 * Cp2) * Math.sin(dh * D2R / 2);
    const Lb = (L1 + L2) / 2, Cpb = (Cp1 + Cp2) / 2;
    let hb = h1 + h2;
    if (Cp1 * Cp2 === 0) hb = h1 + h2;
    else if (Math.abs(h1 - h2) <= 180) hb = hb / 2;
    else hb = (hb < 360 ? hb + 360 : hb - 360) / 2;
    const T = 1 - 0.17 * Math.cos((hb - 30) * D2R) + 0.24 * Math.cos(2 * hb * D2R) + 0.32 * Math.cos((3 * hb + 6) * D2R) - 0.20 * Math.cos((4 * hb - 63) * D2R);
    const dTh = 30 * Math.exp(-Math.pow((hb - 275) / 25, 2));
    const Rc = 2 * Math.sqrt(Math.pow(Cpb, 7) / (Math.pow(Cpb, 7) + 6103515625));
    const Sl = 1 + 0.015 * Math.pow(Lb - 50, 2) / Math.sqrt(20 + Math.pow(Lb - 50, 2));
    const Sc = 1 + 0.045 * Cpb, Sh = 1 + 0.015 * Cpb * T;
    const Rt = -Math.sin(2 * dTh * D2R) * Rc;
    const x = dL / Sl, y = dC / Sc, z = dH / Sh;
    return Math.sqrt(x * x + y * y + z * z + Rt * y * z);
  }
  const labCache = new Map();
  function labOf(h) {
    let l = labCache.get(h);
    if (!l) { l = lab(...hex2rgb(h)); labCache.set(h, l); }
    return l;
  }
  // насколько точно прибор передаёт цвет
  function quality(d) {
    return d < 3 ? 'почти точно' : d < 6 ? 'близко' : d < 12 ? 'приблизительно' : 'далеко';
  }

  /* ---------- приборы ---------- */
  // доступные для подбора: набор включён, цвет рисует (не блендер), прибор в наличии
  function tools(types) {
    const out = [];
    sets.forEach(s => {
      if (!s.on || !types.includes(s.type)) return;
      s.items.forEach(it => { if (!it.x && !it.m) out.push({ s, it, lab: labOf(it.h) }); });
    });
    return out;
  }
  // лучший прибор среди выключенных наборов (каталог): что докупить
  function catalogNearest(rgb, types) {
    const l = lab(...rgb); let best = null;
    sets.forEach(s => {
      if (s.on || !types.includes(s.type)) return;
      s.items.forEach(it => { if (it.x) return; const d = dE(l, labOf(it.h)); if (!best || d < best.d) best = { s, it, d }; });
    });
    return best;
  }
  // ближайшие приборы к цвету: отдельно маркеры и карандаши
  function nearest(rgb, types, k) {
    const l = lab(...rgb), res = {};
    types.forEach(t => {
      res[t] = tools([t]).map(o => ({ o, d: dE(l, o.lab) })).sort((a, b) => a.d - b.d).slice(0, k || 3);
    });
    return res;
  }

  /* ---------- разбор изображения ----------
     Все цвета сводятся к ближайшим приборам. Если приборов получилось больше max,
     наименее используемые по очереди заменяются ближайшими из оставшихся. */
  function analyze(src, types, max) {
    const tl = tools(types);
    if (!tl.length) return null;
    const k = Math.min(1, 120 / Math.max(src.width, src.height));
    const w = Math.max(1, Math.round(src.width * k)), h = Math.max(1, Math.round(src.height * k));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(src, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data;

    const binOf = new Map(), pixBin = new Int32Array(w * h).fill(-1), B = [];
    for (let i = 0, p = 0; i < w * h; i++, p += 4) {
      if (d[p + 3] < 128) continue;
      const key = (d[p] >> 3) << 10 | (d[p + 1] >> 3) << 5 | (d[p + 2] >> 3);
      let bi = binOf.get(key);
      if (bi === undefined) { bi = B.length; binOf.set(key, bi); B.push({ r: 0, g: 0, b: 0, n: 0 }); }
      const q = B[bi]; q.r += d[p]; q.g += d[p + 1]; q.b += d[p + 2]; q.n++;
      pixBin[i] = bi;
    }
    const nb = B.length, nt = tl.length, D = new Float32Array(nb * nt);
    B.forEach((q, bi) => {
      q.r /= q.n; q.g /= q.n; q.b /= q.n;
      const l = lab(q.r, q.g, q.b);
      for (let t = 0; t < nt; t++) D[bi * nt + t] = dE(l, tl[t].lab);
    });
    const assign = new Int32Array(nb), cnt = new Float64Array(nt), allowed = new Uint8Array(nt);
    const nearestIn = bi => {
      let best = -1, bd = 1e9;
      for (let t = 0; t < nt; t++) if (allowed[t] && D[bi * nt + t] < bd) { bd = D[bi * nt + t]; best = t; }
      return best;
    };
    allowed.fill(1);
    for (let bi = 0; bi < nb; bi++) { assign[bi] = nearestIn(bi); cnt[assign[bi]] += B[bi].n; }
    for (let t = 0; t < nt; t++) allowed[t] = cnt[t] > 0 ? 1 : 0;
    let used = allowed.reduce((a, v) => a + v, 0);
    max = Math.max(1, max | 0);
    while (used > max) {
      let ws = -1, wc = 1e18;
      for (let t = 0; t < nt; t++) if (allowed[t] && cnt[t] < wc) { wc = cnt[t]; ws = t; }
      allowed[ws] = 0; used--;
      cnt.fill(0);
      for (let bi = 0; bi < nb; bi++) { if (assign[bi] === ws) assign[bi] = nearestIn(bi); cnt[assign[bi]] += B[bi].n; }
    }
    // итоговый список
    const idx = [], total = pixBin.reduce((a, v) => a + (v >= 0 ? 1 : 0), 0) || 1;
    for (let t = 0; t < nt; t++) if (cnt[t] > 0) idx.push(t);
    idx.sort((a, b) => cnt[b] - cnt[a]);
    const pos = new Map(idx.map((t, i) => [t, i]));
    const list = idx.map(t => ({ tool: tl[t], count: cnt[t], share: cnt[t] / total * 100, r: 0, g: 0, b: 0, e: 0 }));
    B.forEach((q, bi) => {
      const e = list[pos.get(assign[bi])];
      e.r += q.r * q.n; e.g += q.g * q.n; e.b += q.b * q.n; e.e += D[bi * nt + assign[bi]] * q.n;
    });
    list.forEach(e => { e.r /= e.count; e.g /= e.count; e.b /= e.count; e.e /= e.count; e.avg = rgb2hex(e.r, e.g, e.b); });
    const pix = new Int16Array(w * h);
    for (let i = 0; i < w * h; i++) pix[i] = pixBin[i] < 0 ? -1 : pos.get(assign[pixBin[i]]);
    return { list, pix, w, h };
  }

  /* ---------- правка наборов ---------- */
  const uid = () => 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const api = {
    get sets() { return sets; }, save, cmpCode, hex2rgb, rgb2hex, quality, nearest, catalogNearest, analyze, tools,
    addSet(name, type) { const s = { id: uid(), type, name: name || 'Новый набор', on: true, items: [] }; sets.push(s); save(); return s; },
    removeSet(id) { sets = sets.filter(s => s.id !== id); save(); },
    setById: id => sets.find(s => s.id === id),
    // сбросить встроенные наборы к исходным цветам (свои наборы остаются)
    resetBuiltin() {
      sets = sets.filter(s => !MG.DEFAULT_SETS.some(d => d.id === s.id));
      load(); save();
    }
  };
  MG.colors = api;
})();

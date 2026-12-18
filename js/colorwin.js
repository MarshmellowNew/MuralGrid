/* Окно «Цвета и приборы»: разбор изображения на цвета с подбором маркеров и карандашей,
   выбор точки с лупой, редактор наборов */
(function () {
  const { $, st, toast } = MG;
  const C = MG.colors, $$ = s => document.querySelectorAll(s);
  const KEY = 'mural-cw';
  const cfg = Object.assign({ scope: 'tile', types: 'both', max: 12, view: 'photo', sort: 'num' },
    (() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } })());
  const saveCfg = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {} };
  const typesArr = () => cfg.types === 'both' ? ['marker', 'pencil'] : [cfg.types];
  const KIND = { marker: 'Маркер', pencil: 'Карандаш' };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const cw = $('#cw'), cv = $('#cwCv'), ctx = cv.getContext('2d', { willReadFrequently: true });
  const ring = $('#cwRing'), loupe = $('#cwLoupe'), lctx = loupe.getContext('2d');
  let src = null, res = null, sel = -1, last = null, pane = 'main', openSetId = null;

  /* ---------- источник: фрагмент или всё изображение ---------- */
  function region(frag, size) {
    if (!st.src) return null;
    let sx = 0, sy = 0, sw = st.src.width, sh = st.src.height;
    const kk = frag != null ? frag : st.k, tile = frag != null || cfg.scope === 'tile';
    if (tile && st.n > 1) {
      const n = st.n, col = kk % n, row = Math.floor(kk / n);
      sw /= n; sh /= n; sx = col * sw; sy = row * sh;
    }
    const k = Math.min(1, (size || 900) / Math.max(sw, sh)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(sw * k)); c.height = Math.max(1, Math.round(sh * k));
    c.getContext('2d').drawImage(st.src, sx, sy, sw, sh, 0, 0, c.width, c.height);
    return c;
  }

  /* ---------- отрисовка ---------- */
  function draw() {
    if (!src) return;
    cv.width = src.width; cv.height = src.height;
    if (cfg.view === 'poster' && res) {
      const t = document.createElement('canvas'); t.width = res.w; t.height = res.h;
      const tx = t.getContext('2d'), id = tx.createImageData(res.w, res.h);
      res.list.forEach((e, i) => { e.rgb = C.hex2rgb(e.tool.it.h); });
      for (let i = 0; i < res.w * res.h; i++) {
        const k = res.pix[i], o = i * 4;
        if (k < 0) { id.data[o + 3] = 0; continue; }
        const rgb = res.list[k].rgb, dim = sel >= 0 && sel !== k;
        id.data[o] = rgb[0]; id.data[o + 1] = rgb[1]; id.data[o + 2] = rgb[2]; id.data[o + 3] = dim ? 70 : 255;
      }
      tx.putImageData(id, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(t, 0, 0, cv.width, cv.height);
    } else {
      ctx.drawImage(src, 0, 0);
      if (res && sel >= 0) {                       // подсветить область выбранного цвета
        const t = document.createElement('canvas'); t.width = res.w; t.height = res.h;
        const tx = t.getContext('2d'), id = tx.createImageData(res.w, res.h);
        for (let i = 0; i < res.w * res.h; i++) { if (res.pix[i] !== sel) { id.data[i * 4 + 3] = 150; } }
        tx.putImageData(id, 0, 0);
        ctx.imageSmoothingEnabled = false; ctx.drawImage(t, 0, 0, cv.width, cv.height);
      }
    }
  }

  function renderList() {
    const box = $('#cwList');
    if (!res) { box.innerHTML = `<div class="hint">${src ? 'Нет доступных приборов: включите набор в «Наборах».' : 'Сначала откройте картинку.'}</div>`; return; }
    const order = res.list.map((e, i) => i);
    if (cfg.sort === 'num') order.sort((a, b) => {
      const p = res.list[a].tool, q = res.list[b].tool;
      return (p.s.type === q.s.type ? 0 : p.s.type === 'marker' ? -1 : 1) || C.cmpCode(p.it.c, q.it.c) || (p.s.name < q.s.name ? -1 : 1);
    });
    let lpos = null;
    if (cfg.sort === 'layers') {   // от светлых к тёмным, внутри уровня от больших пятен к мелким
      const lum = h => { const c = C.hex2rgb(h); return .299 * c[0] + .587 * c[1] + .114 * c[2]; };
      order.sort((a, b) => { const x = res.list[a], y = res.list[b], bx = Math.floor(lum(x.avg) / 51), by = Math.floor(lum(y.avg) / 51); return by - bx || y.share - x.share; });
      lpos = {}; order.forEach((i, p) => { lpos[i] = p + 1; });
    }
    const checks = cfg.scope === 'tile' || st.n < 2, cd = (st.cdone && st.cdone[st.k]) || {};
    box.innerHTML = order.map(i => {
      const e = res.list[i], t = e.tool, name = t.it.n ? ' ' + esc(t.it.n) : '';
      const ok = checks && cd[keyOf(t)];
      return `<button class="cwrow${i === sel ? ' on' : ''}${ok ? ' dn' : ''}" data-i="${i}">
        <i class="sq" style="background:${e.avg}"></i><i class="ar">›</i><i class="sq" style="background:${t.it.h}"></i>
        <span class="t"><b>${lpos ? lpos[i] + '. ' : ''}${esc(t.it.c)}</b>${name}<small>${KIND[t.s.type]} · ${esc(t.s.name)} · ${C.quality(e.e)}</small></span>
        <em>${e.share >= 1 ? Math.round(e.share) : '<1'}%</em>${checks ? `<i class="ck${ok ? ' on' : ''}" data-ck="${i}">✓</i>` : ''}</button>`;
    }).join('');
  }

  /* ---------- отметки «закрасил» и прогресс ---------- */
  const keyOf = t => t.s.id + ':' + t.it.c;
  const sig = () => [st.pid, cfg.types, cfg.max, st.n, C.sets.filter(s => s.on).map(s => s.id + s.items.length).join()].join('|');
  let kc = { sig: '', m: {} }, calcId = 0;
  function fragKeys(k) {
    const s = sig();
    if (kc.sig !== s) kc = { sig: s, m: {} };
    if (!kc.m[k]) {
      const r = C.analyze(region(k, 160), typesArr(), cfg.max);
      kc.m[k] = r ? r.list.map(e => ({ k: keyOf(e.tool), w: e.share })) : [];
    }
    return kc.m[k];
  }
  function fragProg(k) {
    const keys = fragKeys(k), cd = (st.cdone && st.cdone[k]) || {};
    let dw = 0, tw = 0;
    keys.forEach(x => { tw += x.w; if (cd[x.k]) dw += x.w; });
    return { d: keys.filter(x => cd[x.k]).length, t: keys.length, dw, tw };
  }
  // оценка по вашему темпу: доля работы за активное время (перерывы дольше 30 минут не считаются)
  function etaText(remain) {
    const L = (st.clog || []).slice().sort((a, b) => a[0] - b[0]);
    if (L.length < 3) return 'Время: отметьте хотя бы три цвета, и я оценю срок';
    let act = 0, work = 0;
    for (let i = 1; i < L.length; i++) { const g = L[i][0] - L[i - 1][0]; if (g <= 1800000) { act += g; work += L[i][1]; } }
    if (act < 60000 || work <= 0) return 'Время: пока мало данных о темпе';
    const ms = remain / (work / act), m = Math.round(ms / 60000);
    if (m < 1) return 'Осталось меньше минуты';
    return 'Осталось ≈ ' + (m >= 60 ? Math.floor(m / 60) + ' ч ' + (m % 60) + ' мин' : m + ' мин') + ' по вашему темпу';
  }
  function renderProg() {
    const box = $('#cwProg'); if (!res || !st.src) { box.hidden = true; return; }
    const id = ++calcId, T = st.n * st.n; let d = 0, t = 0, k = 0, rem = 0;
    const cur = fragProg(st.k);
    const here = st.n > 1 && cfg.scope === 'tile' ? `Фрагмент ${st.k + 1}: закрашено ${cur.d} из ${cur.t}` : '';
    const paint = fin => {
      const pc = t ? Math.round(d / t * 100) : 0;
      const eta = (fin || st.n < 2) ? '<br>' + etaText(st.n < 2 ? (cur.tw ? (cur.tw - cur.dw) / cur.tw : 0) : rem / T) : '';
      box.innerHTML = `${here ? here + '<br>' : ''}${st.n > 1 ? 'Вся работа: ' + pc + ' %' + (fin ? '' : '…') : `Закрашено ${cur.d} из ${cur.t}`}${eta}<div class="prog"><i style="width:${st.n > 1 ? pc : (cur.t ? cur.d / cur.t * 100 : 0)}%"></i></div>`;
    };
    box.hidden = false; paint(false);
    if (st.n < 2) return;
    (function step() {
      if (id !== calcId) return;
      const p = fragProg(k); d += p.d; t += p.t; rem += p.tw ? (p.tw - p.dw) / p.tw : 0; k++;
      if (k < T) { setTimeout(step, 0); paint(false); } else paint(true);
    })();
  }

  $('#cwList').addEventListener('click', e => {
    const c = e.target.closest('.ck'); if (!c) return;
    e.stopPropagation();
    const t = res.list[+c.dataset.ck].tool, kk = keyOf(t);
    const cd = st.cdone[st.k] = st.cdone[st.k] || {};
    st.clog = st.clog || [];
    if (cd[kk]) { delete cd[kk]; const j = st.clog.findIndex(x => x[2] === st.k && x[3] === kk); if (j >= 0) st.clog.splice(j, 1); }
    else { cd[kk] = 1; st.clog.push([Date.now(), res.list[+c.dataset.ck].share / 100 / (st.n * st.n), st.k, kk]); if (st.clog.length > 600) st.clog.shift(); }
    MG.store.saveState(); renderList(); renderProg();
  }, true);

  /* ---------- что докупить ---------- */
  let buyRows = [];
  const fullCanvas = () => { const k = Math.min(1, 900 / Math.max(st.src.width, st.src.height)), c = document.createElement('canvas');
    c.width = Math.round(st.src.width * k); c.height = Math.round(st.src.height * k); c.getContext('2d').drawImage(st.src, 0, 0, c.width, c.height); return c; };
  function calcBuy() {
    const r = C.analyze(fullCanvas(), typesArr(), Math.max(cfg.max, 16)), rows = [];
    if (r) r.list.forEach(e => {
      if (e.e < 8 || e.share < 0.5) return;
      const cand = C.catalogNearest(C.hex2rgb(e.avg), typesArr());
      rows.push({ e, cand: cand && cand.d < e.e - 2 ? cand : null });
    });
    return rows.sort((a, b) => b.e.share * b.e.e - a.e.share * a.e.e);
  }
  const buyLine = b => { const t = b.e.tool, c = b.cand;
    return `  ${b.e.avg} (${b.e.share >= 1 ? Math.round(b.e.share) : '<1'}%): сейчас ${t.it.c}, ΔE ${b.e.e.toFixed(1)} → ` + (c ? `${c.s.name} ${c.it.c}${c.it.n ? ' ' + c.it.n : ''}, ΔE ${c.d.toFixed(1)}` : 'в каталоге ничего лучше'); };

  /* ---------- сводка по всей работе ---------- */
  function summary() {
    if (!st.src) return;
    MG.toast('Считаю сводку…');
    setTimeout(() => {
      const T = st.n * st.n, use = new Map(), asp = st.src.height / st.src.width;
      const fArea = st.wcm > 0 ? (st.wcm / st.n) * (st.wcm / st.n) * asp : 0;
      let dn = 0, tot = 0;
      for (let k = 0; k < T; k++) {
        const r = C.analyze(region(k, 300), typesArr(), cfg.max); if (!r) continue;
        const cd = (st.cdone && st.cdone[k]) || {};
        r.list.forEach(e => {
          const key = keyOf(e.tool); tot++; if (cd[key]) dn++;
          const u = use.get(key) || { t: e.tool, f: [], a: 0, d: 0 };
          u.f.push(k + 1); u.a += e.share / 100 * fArea; if (cd[key]) u.d++;
          use.set(key, u);
        });
      }
      const ord = [...use.values()].sort((p, q) => (p.t.s.type === q.t.s.type ? 0 : p.t.s.type === 'marker' ? -1 : 1) || C.cmpCode(p.t.it.c, q.t.it.c));
      const lines = ['Mural Grid: сводка по работе', '', `Фрагментов: ${T}${st.wcm > 0 ? `, стена ${st.wcm} см` : ''}`, `Отмечено цветов: ${dn} из ${tot}`, ''];
      let cur = '';
      ord.forEach(u => {
        const g = u.t.s.type === 'marker' ? 'Маркеры:' : 'Карандаши:'; if (g !== cur) { cur = g; lines.push(g); }
        lines.push(`  ${u.t.it.c}${u.t.it.n ? ' ' + u.t.it.n : ''} (${u.t.s.name}): фрагменты ${u.f.join(', ')}` + (fArea ? `, ≈ ${Math.round(u.a)} см²` : '') + (u.d ? `, закрашено в ${u.d} из ${u.f.length}` : ''));
      });
      const buy = calcBuy();
      if (buy.length) { lines.push('', 'Не хватает:'); buy.forEach(b => lines.push(buyLine(b))); }
      MG.shareFile(new File([lines.join('\n')], 'Mural Grid - сводка.txt', { type: 'text/plain' }));
    }, 30);
  }
  $('#cwSum').onclick = summary;
  function renderBuy() {
    $('#cwTitle').textContent = 'Что докупить';
    const box = $('#cwBuyPane');
    const hasCat = C.sets.some(x => !x.on && typesArr().includes(x.type));
    buyRows = calcBuy();
    box.innerHTML = `<div class="chips"><button class="chip" id="byBk">‹ Назад</button>${buyRows.length ? '<button class="chip" id="byShare"><svg><use href="#i-share"/></svg>Сохранить список</button>' : ''}</div>
      <div class="hint">Цвета всего изображения, для которых в ваших наборах нет близкого прибора (ΔE от 8). Справа предложение из выключенных наборов каталога.${hasCat ? '' : ' Каталожных наборов нет или они все включены.'}</div>
      <div class="buy">${buyRows.length ? buyRows.map(b => {
        const t = b.e.tool, c = b.cand;
        return `<div class="cwrow"><i class="sq" style="background:${b.e.avg}"></i><i class="ar">›</i><i class="sq" style="background:${t.it.h}"></i>
          <span class="t"><b>Сейчас: ${esc(t.it.c)}</b><small>${C.quality(b.e.e)} · ΔE ${b.e.e.toFixed(1)} · ${b.e.share >= 1 ? Math.round(b.e.share) : '<1'}% изображения</small></span>
          ${c ? `<i class="sq" style="background:${c.it.h}"></i>` : ''}
          <div class="sub">${c ? `Купить: <b>${esc(c.it.c)}${c.it.n ? ' ' + esc(c.it.n) : ''}</b> · ${esc(c.s.name)} · ΔE ${c.d.toFixed(1)}` : 'В каталоге ничего заметно лучше. Можно смешать слоями.'}</div></div>`;
      }).join('') : '<div class="hint">Всё изображение хорошо закрывается вашими приборами.</div>'}</div>`;
    box.onclick = e => {
      if (e.target.closest('#byBk')) { setPane('main'); refresh(); return; }
      if (e.target.closest('#byShare')) {
        const lines = ['Что докупить', ''].concat(buyRows.map(buyLine));
        MG.shareFile(new File([lines.join('\n')], 'Mural Grid - что докупить.txt', { type: 'text/plain' }));
      }
    };
  }
  /* кнопка «ниже»: видна, пока содержимое уходит за нижний край */
  const down = $('#cwDown'), curPane = () => [...document.querySelectorAll('#cwBox .cwpane')].find(p => !p.hidden);
  let dq = 0;
  function checkDown() {
    dq = 0; const p = curPane();
    down.hidden = !p || $('#cw').hidden || p.scrollTop + p.clientHeight >= p.scrollHeight - 12;
  }
  const qDown = () => { if (!dq) dq = requestAnimationFrame(checkDown); };
  $('#cw').addEventListener('scroll', qDown, true);
  addEventListener('resize', qDown);
  new MutationObserver(qDown).observe($('#cw'), { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'style'] });
  down.onclick = () => { const p = curPane(); if (p) p.scrollBy({ top: p.clientHeight * 0.7, behavior: 'smooth' }); };
  $('#cwBuy').onclick = () => { if (!st.src) return; setPane('buy'); renderBuy(); };

  function refresh() {
    $('#cwMaxV').textContent = cfg.max;
    $('#cwMax').value = cfg.max;
    $$('#cwScope button').forEach(b => b.classList.toggle('on', b.dataset.v === cfg.scope));
    $$('#cwTypes button').forEach(b => b.classList.toggle('on', b.dataset.v === cfg.types));
    $$('#cwSort button').forEach(b => b.classList.toggle('on', b.dataset.v === cfg.sort));
    $$('#cwView button').forEach(b => b.classList.toggle('on', b.dataset.v === cfg.view));
    $('#cwScope').hidden = st.n < 2;
    $('#cwTitle').textContent = st.n > 1 && cfg.scope === 'tile' ? `Цвета: фрагмент ${st.k + 1} из ${st.n * st.n}` : 'Цвета и приборы';
    src = region(); sel = -1; ring.style.display = 'none';
    if (!src) { cv.width = 4; cv.height = 3; res = null; renderList(); $('#cwPick').hidden = true; return; }
    res = C.analyze(src, typesArr(), cfg.max);
    draw(); renderList(); renderProg();
    if (last) showPick(last.rgb, last.rel);
  }

  /* ---------- выбор точки и лупа ---------- */
  function toSrc(cx, cy) {
    const r = cv.getBoundingClientRect();
    return { x: Math.max(0, Math.min(src.width - 1, (cx - r.left) / r.width * src.width)),
             y: Math.max(0, Math.min(src.height - 1, (cy - r.top) / r.height * src.height)), r };
  }
  function colorAt(sx, sy) {
    const x0 = Math.max(0, Math.round(sx) - 2), y0 = Math.max(0, Math.round(sy) - 2);
    const w = Math.min(5, src.width - x0), h = Math.min(5, src.height - y0);
    const sctx = src.getContext('2d', { willReadFrequently: true }), d = sctx.getImageData(x0, y0, w, h).data;
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
    return n ? [r / n, g / n, b / n] : null;
  }
  function showLoupe(cx, cy) {
    const p = toSrc(cx, cy), Z = 24;                       // окно лупы в пикселях источника
    lctx.imageSmoothingEnabled = false;
    lctx.fillStyle = '#000'; lctx.fillRect(0, 0, 240, 240);
    lctx.drawImage(src, p.x - Z / 2, p.y - Z / 2, Z, Z, 0, 0, 240, 240);
    lctx.lineWidth = 5; lctx.strokeStyle = 'rgba(0,0,0,.7)';
    [[120, 80, 120, 108], [120, 132, 120, 160], [80, 120, 108, 120], [132, 120, 160, 120]].forEach(([a, b, c, d]) => { lctx.beginPath(); lctx.moveTo(a, b); lctx.lineTo(c, d); lctx.stroke(); });
    lctx.lineWidth = 2.2; lctx.strokeStyle = '#fff';
    [[120, 80, 120, 108], [120, 132, 120, 160], [80, 120, 108, 120], [132, 120, 160, 120]].forEach(([a, b, c, d]) => { lctx.beginPath(); lctx.moveTo(a, b); lctx.lineTo(c, d); lctx.stroke(); });
    const left = Math.max(8, Math.min(innerWidth - 128, cx - 60));
    let top = cy - 160; if (top < 8) top = cy + 50;
    loupe.style.left = left + 'px'; loupe.style.top = top + 'px'; loupe.hidden = false;
  }
  let hold = null;
  cv.addEventListener('pointerdown', e => {
    if (!src) return;
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch (x) {}
    hold = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, loupe: false };
    hold.t = setTimeout(() => { if (hold) { hold.loupe = true; showLoupe(hold.x, hold.y); } }, 300);
  });
  cv.addEventListener('pointermove', e => {
    if (!hold) return;
    hold.x = e.clientX; hold.y = e.clientY;
    if (!hold.loupe && Math.hypot(hold.x - hold.x0, hold.y - hold.y0) > 6) { hold.loupe = true; }
    if (hold.loupe) showLoupe(hold.x, hold.y);
  });
  const endHold = pick => {
    if (!hold) return;
    clearTimeout(hold.t); loupe.hidden = true;
    const h = hold; hold = null;
    if (pick) pickAt(h.x, h.y);
  };
  cv.addEventListener('pointerup', () => endHold(true));
  cv.addEventListener('pointercancel', () => endHold(false));
  cv.addEventListener('contextmenu', e => e.preventDefault());

  function pickAt(cx, cy) {
    const p = toSrc(cx, cy), rgb = colorAt(p.x, p.y);
    if (!rgb) return;
    const rel = { x: p.x / src.width, y: p.y / src.height };
    last = { rgb, rel };
    showPick(rgb, rel);
  }
  // если приборов с одинаковым номером несколько наборов, добавляем метку набора
  const tag = s => C.sets.filter(x => x.type === s.type && x.on).length > 1 ? ' (' + esc(s.name.split(' ').pop()) + ')' : '';
  function showPick(rgb, rel) {
    const hex = C.rgb2hex(...rgb), box = $('#cwPick'), n = C.nearest(rgb, typesArr(), 3);
    ring.style.left = rel.x * 100 + '%'; ring.style.top = rel.y * 100 + '%'; ring.style.display = 'block';
    let html = `<div class="pk"><i class="sq" style="background:${hex}"></i><span class="t"><b>${hex}</b><small>RGB ${rgb.map(Math.round).join(' · ')}</small></span><button class="chip" id="cwAdd">+ в набор</button></div>`;
    typesArr().forEach(t => {
      const a = n[t]; if (!a || !a.length) return;
      const b = a[0], it = b.o.it;
      html += `<div class="pk"><i class="sq" style="background:${it.h}"></i><span class="t"><span class="kind">${KIND[t]} · ${esc(b.o.s.name)}</span><br><b>${esc(it.c)}</b>${it.n ? ' ' + esc(it.n) : ''}<small>${C.quality(b.d)} (ΔE ${b.d.toFixed(1)})${a.length > 1 ? ' · ещё: ' + a.slice(1).map(x => esc(x.o.it.c) + tag(x.o.s)).join(', ') : ''}</small></span></div>`;
    });
    if (!typesArr().some(t => n[t] && n[t].length)) html += '<div class="hint">Нет доступных приборов. Включите набор в «Наборах».</div>';
    box.innerHTML = html; box.hidden = false;
    $('#cwAdd').onclick = () => itemDialog(null, { hex });
  }

  /* ---------- управление ---------- */
  $('#cwScope').onclick = e => { const b = e.target.closest('button'); if (!b) return; cfg.scope = b.dataset.v; saveCfg(); last = null; refresh(); };
  $('#cwTypes').onclick = e => { const b = e.target.closest('button'); if (!b) return; cfg.types = b.dataset.v; saveCfg(); refresh(); };
  $('#cwView').onclick = e => { const b = e.target.closest('button'); if (!b) return; cfg.view = b.dataset.v; saveCfg(); refresh(); };
  $('#cwSort').onclick = e => { const b = e.target.closest('button'); if (!b) return; cfg.sort = b.dataset.v; saveCfg(); $$('#cwSort button').forEach(x => x.classList.toggle('on', x.dataset.v === cfg.sort)); renderList(); };
  $('#cwMax').oninput = e => { cfg.max = +e.target.value; $('#cwMaxV').textContent = cfg.max; clearTimeout(mt); mt = setTimeout(() => { saveCfg(); refresh(); }, 120); };
  let mt;
  $('#cwList').onclick = e => {
    const b = e.target.closest('.cwrow'); if (!b) return;
    const i = +b.dataset.i; sel = sel === i ? -1 : i; draw(); renderList();
  };
  function open() {
    if (!st.src) { toast('Сначала откройте картинку'); return; }
    cw.hidden = false; setPane('main'); last = null; $('#cwPick').hidden = true; refresh();
  }
  function close() { cw.hidden = true; loupe.hidden = true; $('#cwDlg').hidden = true; }
  $('#bColors').onclick = () => { MG.setMenu(false); open(); };
  $('#cwClose').onclick = close;
  $('#cwSetsBtn').onclick = () => { if (pane === 'main') { setPane('sets'); renderSets(); } else { setPane('main'); refresh(); } };
  function setPane(p) {
    pane = p;
    $('#cwMain').hidden = p !== 'main'; $('#cwSetsPane').hidden = p !== 'sets'; $('#cwBuyPane').hidden = p !== 'buy';
    $('#cwSetsBtn').classList.toggle('on', p === 'sets');
    if (p === 'sets') $('#cwTitle').textContent = 'Наборы приборов';
  }

  /* ---------- наборы ---------- */
  const kindName = t => t === 'marker' ? 'Маркеры' : 'Карандаши';
  function renderSets() {
    openSetId = null;
    $('#cwTitle').textContent = 'Наборы приборов';
    const box = $('#cwSetsPane');
    box.innerHTML = '<div class="sets">' + C.sets.map(s => `<div class="cwrow" data-id="${s.id}">
        <i class="sq" style="background:${s.items[0] ? s.items[0].h : '#555'}"></i>
        <span class="t"><b>${esc(s.name)}</b><small>${kindName(s.type)} · ${s.items.length} цветов</small></span>
        <div class="sw${s.on ? ' on' : ''}" data-sw="${s.id}"></div></div>`).join('') + `</div>
      <div class="chips"><button class="chip" id="nsM">+ Набор маркеров</button><button class="chip" id="nsP">+ Набор карандашей</button></div>
      <div class="hint">Включённые наборы участвуют в подборе. Нажмите набор, чтобы посмотреть и изменить цвета.</div>
      <div class="chips"><button class="chip" id="nsReset">Вернуть встроенные цвета</button></div>`;
    box.onclick = e => {
      const sw = e.target.closest('[data-sw]');
      if (sw) { const s = C.setById(sw.dataset.sw); s.on = !s.on; C.save(); sw.classList.toggle('on', s.on); return; }
      const row = e.target.closest('.cwrow');
      if (row) { openSet(row.dataset.id); return; }
      if (e.target.id === 'nsM') newSet('marker');
      if (e.target.id === 'nsP') newSet('pencil');
      if (e.target.id === 'nsReset') dlg('Вернуть встроенные цвета?', '<div class="hint">Встроенные наборы вернутся к исходным цветам, ваши правки в них пропадут. Свои наборы останутся.</div>',
        [{ l: 'Отмена' }, { l: 'Вернуть', c: 'red', f: () => { C.resetBuiltin(); renderSets(); } }]);
    };
  }
  function openSet(id) {
    openSetId = id;
    const s = C.setById(id), box = $('#cwSetsPane');
    $('#cwTitle').textContent = s.name;
    box.innerHTML = `<div class="chips"><button class="chip" id="bk">‹ Наборы</button><button class="chip" id="ren">Переименовать</button><button class="chip" id="del">Удалить набор</button></div>
      <div class="hint">${kindName(s.type)} · ${s.items.length} цветов. Перечёркнутые не участвуют в подборе (нет в наличии).</div>
      <div class="cgrid">${s.items.map((it, i) => `<button class="sc${it.m ? ' m' : ''}${it.x ? ' x' : ''}" data-i="${i}"><i style="background:${it.h}"></i>${esc(it.c)}</button>`).join('')}</div>
      <div class="chips"><button class="chip pri" id="addc">+ Цвет</button></div>`;
    box.onclick = e => {
      if (e.target.id === 'bk') return renderSets();
      if (e.target.id === 'addc') return itemDialog(null, { setId: id });
      if (e.target.id === 'ren') return dlg('Название набора', `<input type="text" id="dn" value="${esc(s.name)}">`, [{ l: 'Отмена' }, { l: 'Сохранить', c: 'pri', f: () => { s.name = $('#dn').value.trim() || s.name; C.save(); openSet(id); } }]);
      if (e.target.id === 'del') return dlg('Удалить набор?', `<div class="hint">«${esc(s.name)}» и все его цвета будут удалены.</div>`, [{ l: 'Отмена' }, { l: 'Удалить', c: 'red', f: () => { C.removeSet(id); renderSets(); } }]);
      const b = e.target.closest('.sc'); if (b) itemDialog(+b.dataset.i, { setId: id });
    };
  }
  function newSet(type) {
    dlg(type === 'marker' ? 'Новый набор маркеров' : 'Новый набор карандашей', '<input type="text" id="dn" placeholder="Название, например: Touch 120">',
      [{ l: 'Отмена' }, { l: 'Создать', c: 'pri', f: () => { const s = C.addSet($('#dn').value.trim(), type); openSet(s.id); } }]);
  }

  /* ---------- диалоги ---------- */
  function dlg(title, body, buttons) {
    const d = $('#cwDlg');
    d.innerHTML = `<div class="card"><h3>${esc(title)}</h3>${body}<div class="btns"></div></div>`;
    const bt = d.querySelector('.btns');
    buttons.forEach(b => {
      const el = document.createElement('button');
      el.className = 'chip' + (b.c ? ' ' + b.c : ''); el.textContent = b.l;
      el.onclick = () => { d.hidden = true; b.f && b.f(); };
      bt.appendChild(el);
    });
    d.hidden = false;
  }
  // карточка цвета: i — индекс при правке, иначе новый цвет (opts.hex — предзаполнение)
  function itemDialog(i, opts) {
    let s = opts.setId ? C.setById(opts.setId) : null, it = i != null ? s.items[i] : null;
    const hex = it ? it.h : opts.hex || (last ? C.rgb2hex(...last.rgb) : '#808080');
    const sel = !s ? `<select id="dset">${C.sets.map(x => `<option value="${x.id}">${esc(x.name)} (${kindName(x.type)})</option>`).join('')}</select>` : '';
    const body = `${sel}
      <div class="rowc"><input type="text" id="dc" placeholder="Номер или код" value="${esc(it ? it.c : '')}" style="flex:1"><input type="color" id="dcol" value="${hex}"></div>
      <input type="text" id="dn" placeholder="Название (необязательно)" value="${esc(it ? it.n : '')}">
      <div class="rowc"><input type="text" id="dh" value="${hex}" style="flex:1" maxlength="7">${last ? '<button class="chip" id="dpick">С картинки</button>' : ''}</div>
      <div class="row"><div>Нет в наличии<small>Не участвует в подборе</small></div><div class="sw${it && it.m ? ' on' : ''}" id="dm"></div></div>`;
    const btns = [{ l: 'Отмена' }];
    if (it) btns.push({ l: 'Удалить', c: 'red', f: () => { s.items.splice(i, 1); C.save(); openSet(s.id); } });
    btns.push({ l: 'Сохранить', c: 'pri', f: () => {
      const code = $('#dc').value.trim(); let h = $('#dh').value.trim();
      if (!/^#[0-9a-fA-F]{6}$/.test(h)) h = $('#dcol').value;
      if (!code) { toast('Введите номер или код'); return; }
      const tgt = s || C.setById($('#dset').value);
      const o = it || {}; o.c = code; o.n = $('#dn').value.trim(); o.h = h.toLowerCase();
      if ($('#dm').classList.contains('on')) o.m = 1; else delete o.m;
      if (!it) tgt.items.push(o);
      C.save();
      if (pane === 'sets') openSet(tgt.id); else { toast(`Добавлено в «${tgt.name}»`); refresh(); }
    } });
    dlg(it ? 'Цвет ' + it.c : 'Новый цвет', body, btns);
    const d = $('#cwDlg');
    $('#dcol').oninput = e => { $('#dh').value = e.target.value; };
    $('#dh').oninput = e => { if (/^#[0-9a-fA-F]{6}$/.test(e.target.value)) $('#dcol').value = e.target.value; };
    $('#dm').onclick = e => e.target.classList.toggle('on');
    if ($('#dpick')) $('#dpick').onclick = () => { const h = C.rgb2hex(...last.rgb); $('#dh').value = h; $('#dcol').value = h; };
  }

  MG.colorWin = { open, close, refresh };
})();

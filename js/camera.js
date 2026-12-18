/* Камера: поток, автофокус, «найти фокус», фиксация фокуса, фонарик.
   Важно: поток никогда не перезапускается, иначе гаснет фонарик и дёргается изображение.
   Любое изменение настроек идёт через applyConstraints и всегда сохраняет текущее состояние фонарика. */
(function () {
  const { $, st } = MG;
  const video = $('#cam');
  const CONS = {
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
    audio: false
  };
  let stream = null, track = null, caps = {}, supported = {};

  const has = (arr, v) => Array.isArray(arr) && arr.indexOf(v) >= 0;
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function readCaps() {
    try { caps = track && track.getCapabilities ? track.getCapabilities() : {}; } catch (e) { caps = {}; }
    try { supported = navigator.mediaDevices.getSupportedConstraints() || {}; } catch (e) { supported = {}; }
  }

  // применить настройку, не трогая фонарик
  async function adv(c) {
    if (!track) return false;
    const o = Object.assign({}, c);
    if (st.torch && caps.torch) o.torch = true;
    try { await track.applyConstraints({ advanced: [o] }); return true; } catch (e) { return false; }
  }

  // состояние кнопки фонарика всегда берём у камеры, а не из своей переменной
  function syncTorch() {
    let on = false;
    try { on = !!(track && track.getSettings && track.getSettings().torch); } catch (e) { on = st.torch; }
    if (track && caps.torch && st.torch && !on) {      // вдруг сбросился: возвращаем свет
      track.applyConstraints({ advanced: [{ torch: true }] }).catch(() => {});
      on = true;
    }
    $('#torch').classList.toggle('on', st.torch && on);
  }

  // страховка: камера всегда на весь экран, что бы ни сделал iOS с размером видео
  // На iPhone после запуска иногда считается меньшая область окна (пока не повернуть экран).
  // В установленном приложении берём полный размер экрана и задаём его всему документу.
  function fullSize() {
    let w = innerWidth, h = innerHeight;
    if (navigator.standalone && window.screen) {
      const a = Math.min(screen.width, screen.height), b = Math.max(screen.width, screen.height);
      if (innerHeight >= innerWidth) { w = Math.max(w, a); h = Math.max(h, b); } else { w = Math.max(w, b); h = Math.max(h, a); }
    }
    return [w, h];
  }
  function fitVideo() {
    const [w, h] = fullSize();
    if (navigator.standalone) {
      const de = document.documentElement;
      de.style.height = document.body.style.height = h + 'px'; de.style.width = document.body.style.width = w + 'px';
    }
    video.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px;object-fit:cover;transform:none;zoom:1;margin:0;padding:0;border:0`;
  }
  fitVideo();
  ['resize', 'orientationchange', 'pageshow'].forEach(e => addEventListener(e, fitVideo));
  document.addEventListener('visibilitychange', fitVideo);
  video.addEventListener('loadedmetadata', fitVideo);
  video.addEventListener('resize', fitVideo);
  [300, 1000, 2500].forEach(t => setTimeout(fitVideo, t));   // после запуска раскладка iOS ещё меняется
  setInterval(() => {
    const r = video.getBoundingClientRect();
    const [w, h] = fullSize();
    if (Math.abs(r.width - w) > 2 || Math.abs(r.height - h) > 2) fitVideo();
  }, 1500);

  function attach(s) {
    stream = s;
    track = s.getVideoTracks()[0];
    video.srcObject = s;
    video.play().catch(() => {});
    fitVideo(); [200, 800].forEach(t => setTimeout(fitVideo, t));
    readCaps();
  }

  const nativeFocus = () => has(caps.focusMode, 'single-shot') || has(caps.focusMode, 'manual') || has(caps.focusMode, 'continuous');

  async function setAuto(on) {
    if (!track) return;
    if (on && has(caps.focusMode, 'continuous')) return adv({ focusMode: 'continuous' });
    if (!on && has(caps.focusMode, 'manual')) return adv({ focusMode: 'manual' });
  }

  async function start() {
    attach(await navigator.mediaDevices.getUserMedia(CONS));
    await setAuto(st.af);
  }

  // экранная точка -> нормализованные координаты кадра (video: object-fit: cover)
  function mapPoint(x, y) {
    const vw = video.videoWidth || innerWidth, vh = video.videoHeight || innerHeight;
    const sc = Math.max(innerWidth / vw, innerHeight / vh);
    const ox = (innerWidth - vw * sc) / 2, oy = (innerHeight - vh * sc) / 2;
    const cl = v => Math.max(0, Math.min(1, v));
    return { x: cl((x - ox) / sc / vw), y: cl((y - oy) / sc / vh) };
  }

  // «найти фокус»: возвращает 'native' (камера приняла запрос) | 'auto' (камера и так сама держит) | 'locked' | 'none'
  async function refocus(x, y) {
    if (!track) return 'none';
    if (st.focusLocked) return 'locked';
    if (has(caps.focusMode, 'single-shot')) {
      const c = { focusMode: 'single-shot' };
      if (x != null && supported.pointsOfInterest && has(caps.focusMode, 'single-shot')) c.pointsOfInterest = [mapPoint(x, y)];
      if (await adv(c)) {
        if (st.af) { await sleep(700); await adv({ focusMode: 'continuous' }); }
        return 'native';
      }
    }
    // Safari не отдаёт ручной запрос фокуса: его выполняет сама камера в непрерывном режиме.
    // Ничего не перезапускаем, чтобы не гас фонарик и не дёргалось окно.
    if (has(caps.focusMode, 'continuous')) await adv({ focusMode: 'continuous' });
    return 'auto';
  }

  // true, если камера действительно заблокировала фокус
  async function lockFocus(on) {
    if (!track) return false;
    if (!on) { await setAuto(st.af); return true; }
    if (has(caps.focusMode, 'manual')) {
      const c = { focusMode: 'manual' };
      try {
        const s = track.getSettings();
        if (caps.focusDistance && s.focusDistance != null) c.focusDistance = s.focusDistance;
      } catch (e) {}
      return adv(c);
    }
    return false;
  }

  // фонарик: 'on' | 'off' | 'unsupported'
  async function torch() {
    if (!track || !caps.torch) return 'unsupported';
    const want = !st.torch;
    try {
      await track.applyConstraints({ advanced: [{ torch: want }] });
      st.torch = want;
      syncTorch();
      return want ? 'on' : 'off';
    } catch (e) { return 'unsupported'; }
  }

  function info() {
    if (!track) return 'Камера не запущена.';
    if (has(caps.focusMode, 'single-shot') || has(caps.focusMode, 'manual'))
      return 'Камера отдаёт управление фокусом: автофокус, фокус по касанию и блокировка работают напрямую.';
    return 'Safari не даёт управлять фокусом напрямую. Камера сама держит резкость, а замок фиксирует только изображение.';
  }

  // после возврата в приложение камера могла сбросить свет
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(syncTorch, 400); });

  MG.cam = { start, refocus, lockFocus, setAuto, torch, info, nativeFocus, syncTorch };
})();

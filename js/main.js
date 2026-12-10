/* Запуск: разрешения, камера, экран не гаснет, продолжение работы, офлайн */
(function () {
  const { $, st, toast } = MG;

  async function keepAwake() {
    try { if (navigator.wakeLock) await navigator.wakeLock.request('screen'); } catch (e) {}
  }

  $('#go').onclick = async () => {
    // iOS спрашивает доступ к датчикам только по нажатию
    try {
      if (window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission) {
        const r = await DeviceOrientationEvent.requestPermission();
        if (r !== 'granted') toast('Датчики не разрешены: уровень не работает');
      }
    } catch (e) {}
    MG.listenOrientation();
    try { await MG.cam.start(); }
    catch (e) { toast('Нет доступа к камере. Разрешите её в настройках Safari'); }
    keepAwake();
    $('#start').hidden = true;
    $('#empty').hidden = false;
    MG.store.hasProject().then(ok => { $('#cont').hidden = !ok; });
    MG.proj.render();
  };

  $('#cont').onclick = async () => {
    const blob = await MG.store.loadBlob(), s = MG.store.loadState();
    if (!blob || !s) { toast('Сохранённой работы нет'); $('#cont').hidden = true; return; }
    await MG.img.restore(blob, s, !s.pid);
    toast('Продолжаем с прошлого места');
  };

  document.addEventListener('visibilitychange', () => { if (!document.hidden) keepAwake(); });

  // удержание пальца не должно выделять текст, открывать меню или лупу, а щипок не должен масштабировать страницу
  const inField = e => e.target && e.target.tagName === 'INPUT' && (e.target.type === 'number' || e.target.type === 'text');
  document.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('selectstart', e => { if (!inField(e)) e.preventDefault(); });
  document.addEventListener('dragstart', e => e.preventDefault());
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(t =>
    document.addEventListener(t, e => e.preventDefault(), { passive: false }));
  document.addEventListener('dblclick', e => e.preventDefault());

  if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();

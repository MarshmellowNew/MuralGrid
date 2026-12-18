/* Сохранение проектов: картинки в IndexedDB, положение и сетка в localStorage и в списке проектов */
(function () {
  const { st } = MG;
  const KEY = 'mural-grid-project', MAXP = 10;

  function idb() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('mural-grid', 2);
      r.onupgradeneeded = () => {
        const d = r.result;
        ['kv', 'meta', 'blobs'].forEach(n => { if (!d.objectStoreNames.contains(n)) d.createObjectStore(n); });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  // одна операция над хранилищем; fn возвращает запрос, результат читается по завершении
  function op(store, mode, fn) {
    return idb().then(d => new Promise((res, rej) => {
      const t = d.transaction(store, mode), req = fn(t.objectStore(store));
      t.oncomplete = () => res(req && req.result !== undefined ? req.result : null);
      t.onerror = () => rej(t.error);
    }));
  }

  async function saveBlob(b) {
    try {
      await op('kv', 'readwrite', s => s.put(b, 'blob'));
      if (st.pid) await op('blobs', 'readwrite', s => s.put(b, st.pid));
    } catch (e) {}
  }
  async function loadBlob() { try { return await op('kv', 'readonly', s => s.get('blob')); } catch (e) { return null; } }

  function stateObj() {
    return {
      pid: st.pid, n: st.n, k: st.k, x: st.x, y: st.y, s: st.s, r: st.r, poses: st.poses, ref: st.ref,
      done: st.done, cdone: st.cdone, clog: st.clog, rot: st.rot, flip: st.flip, lw: st.lastW, home: st.home
    };
  }
  function writeNow() {
    if (!st.src) return;
    const o = stateObj();
    try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {}
    if (st.pid) return op('meta', 'readwrite', s => s.put({ id: st.pid, t: Date.now(), thumb: st.thumb, state: o }, st.pid)).catch(() => {});
  }
  let tmr;
  function saveState() { clearTimeout(tmr); tmr = setTimeout(writeNow, 400); }
  function saveNow() { clearTimeout(tmr); return writeNow(); }
  function loadState() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  async function hasProject() { return !!loadState() && !!(await loadBlob()); }

  /* список проектов */
  async function list() {
    try {
      const a = await op('meta', 'readonly', s => s.getAll());
      return (a || []).sort((p, q) => q.t - p.t);
    } catch (e) { return []; }
  }
  async function open(id) {
    try {
      const m = await op('meta', 'readonly', s => s.get(id));
      const b = await op('blobs', 'readonly', s => s.get(id));
      return m && b ? { state: m.state, blob: b } : null;
    } catch (e) { return null; }
  }
  async function remove(id) {
    try {
      await op('meta', 'readwrite', s => s.delete(id));
      await op('blobs', 'readwrite', s => s.delete(id));
    } catch (e) {}
  }
  async function trim() {
    const l = await list();
    for (const p of l.slice(MAXP)) if (p.id !== st.pid) await remove(p.id);
  }

  MG.store = { saveBlob, loadBlob, saveState, saveNow, stateObj, loadState, hasProject, list, open, remove, trim };
})();

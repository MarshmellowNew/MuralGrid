/* Общее состояние и вспомогательные функции */
(function () {
  const $ = s => document.querySelector(s);

  const st = {
    // положение изображения (px от центра экрана), масштаб (px экрана на px изображения), поворот
    x: 0, y: 0, s: 1, r: 0,
    locked: false,        // замок: изображение (и фокус) неподвижны
    focusLocked: false,   // фокус зафиксирован
    n: 1, k: 0,           // сетка n×n, текущий фрагмент
    done: {},             // отмеченные готовыми фрагменты {индекс: true}
    opacity: 0.6,
    // изображение: base (исходное) -> src (с поворотом/отражением) -> view (с яркостью/контуром)
    base: null, src: null, view: null, lastW: 0,
    rot: 0, flip: false,
    mode: 'color',        // color | gray | edge
    bright: 0, contrast: 0, thr: 35, toneN: 4, invertImg: false, cdone: {}, clog: [],
    // сетка и размеры
    wcm: 100, sheet: '', customW: 15, customH: 20, cells: false, cellCm: 10, pxcm: 0,
    home: null,           // положение на момент последнего нажатия замка (для двойного тапа)
    guides: false, gx: 0, gy: 0,
    // камера и перспектива
    comp: true, inv: false, fov: 68,
    af: true, lockFocus: true,
    proj: false, mirror: false, dimAll: false, projCm: 0, kp: null,
    torch: false,
    // дополнительно
    poses: {},            // положение каждого фрагмента {индекс: {x,y,s,r}}
    fragPose: true, refOn: false, ref: null, golden: false, diag: false,
    hOn: false, hCm: 150, hCenter: 100,
    haptic: false, autoDim: false,
    pid: '', thumb: '', blob: null,
    tab: 'grid',
    b: 0, g: 0, gotOri: false
  };

  // Размеры листов, см (книжная ориентация)
  const SHEETS = {
    A6: [10.5, 14.8], A5: [14.8, 21], A4: [21, 29.7], A3: [29.7, 42], A2: [42, 59.4], A1: [59.4, 84.1], A0: [84.1, 118.9],
    '10×15': [10, 15], '13×18': [13, 18], Letter: [21.6, 27.9]
  };
  // размер листа по имени; 'custom' берёт введённые значения
  function sheetDims(name) {
    if (name === 'custom') return [Math.max(1, st.customW || 1), Math.max(1, st.customH || 1)];
    return SHEETS[name] || null;
  }
  const sheetTitle = name => name === 'custom' ? 'Свой' : name;

  const SAVED = ['comp', 'inv', 'fov', 'wcm', 'af', 'lockFocus', 'mirror', 'opacity',
    'mode', 'bright', 'contrast', 'thr', 'toneN', 'invertImg', 'cells', 'cellCm', 'guides', 'gx', 'gy',
    'sheet', 'customW', 'customH', 'pxcm', 'tab',
    'fragPose', 'refOn', 'golden', 'diag', 'hCm', 'hCenter', 'haptic', 'autoDim', 'kp', 'dimAll', 'projCm'];
  const KEY = 'mural-grid-settings';

  function save() {
    try {
      const o = {};
      SAVED.forEach(k => o[k] = st[k]);
      localStorage.setItem(KEY, JSON.stringify(o));
    } catch (e) {}
  }
  function load() {
    try {
      const o = JSON.parse(localStorage.getItem(KEY) || '{}');
      SAVED.forEach(k => { if (o[k] !== undefined) st[k] = o[k]; });
    } catch (e) {}
  }

  let toastT;
  function toast(text) {
    const e = $('#toast');
    e.textContent = text;
    e.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => e.classList.remove('show'), 2200);
  }

  // отправить файл: лист «Поделиться» на iPhone, иначе обычная загрузка
  function shareFile(f) {
    if (navigator.canShare && navigator.canShare({ files: [f] })) {
      navigator.share({ files: [f] }).catch(() => {});
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(f); a.download = f.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  window.MG = { shareFile, $, st, SHEETS, sheetDims, sheetTitle, save, load, toast };
  load();
})();

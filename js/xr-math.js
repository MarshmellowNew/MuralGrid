/* Геометрия режима XR (без DOM, чтобы можно было проверять отдельно). Матрицы 4×4 по столбцам, как в WebGL/WebXR. */
(function (root) {
  const v3 = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: a => Math.hypot(a[0], a[1], a[2]),
    norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  };

  // оси картинки на плоскости с нормалью n: «верх» — проекция вертикали (на полу и потолке — направление вперёд)
  function axes(n, roll) {
    n = v3.norm(n);
    let up = [0, 1, 0];
    if (Math.abs(n[1]) > 0.95) up = [0, 0, -1];
    up = v3.norm(v3.sub(up, v3.mul(n, v3.dot(up, n))));
    let right = v3.norm(v3.cross(up, n));
    if (roll) {
      const c = Math.cos(roll), s = Math.sin(roll), r0 = right, u0 = up;
      right = v3.add(v3.mul(r0, c), v3.mul(u0, s));
      up = v3.add(v3.mul(u0, c), v3.mul(r0, -s));
    }
    return { right, up, n };
  }

  // два угла по диагонали (верх-лево, низ-право) на одной стене: центр, ширина и высота картинки
  function cornerPlace(p1, p2, n, aspect) {
    const a = axes(n, 0), d = v3.sub(p2, p1);
    const w = v3.dot(d, a.right);
    if (!(w > 0.02)) return null;
    const h = w * aspect;
    const c = v3.add(p1, v3.add(v3.mul(a.right, w / 2), v3.mul(a.up, -h / 2)));
    return { c, n: a.n, roll: 0, w, h };
  }

  // матрица модели единичного квадрата (-0.5..0.5) в мировых координатах
  function model(c, n, roll, w, h, lift) {
    const a = axes(n, roll), p = v3.add(c, v3.mul(a.n, lift || 0));
    return [a.right[0] * w, a.right[1] * w, a.right[2] * w, 0, a.up[0] * h, a.up[1] * h, a.up[2] * h, 0, a.n[0], a.n[1], a.n[2], 0, p[0], p[1], p[2], 1];
  }

  function mul(a, b) {
    const o = new Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  }
  const trans = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
  const scale = (x, y, z) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];

  // доля прямоугольника текущего фрагмента в координатах картинки
  function fragRect(n, k) {
    const col = k % n, row = Math.floor(k / n);
    return [col / n, row / n, (col + 1) / n, (row + 1) / n];
  }

  const api = { v3, axes, cornerPlace, model, mul, trans, scale, fragRect };
  if (typeof module !== 'undefined') module.exports = api; else root.XRM = api;
})(typeof window !== 'undefined' ? window : globalThis);

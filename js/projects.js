/* Проекты: список последних работ с миниатюрами, резервная копия одним файлом */
(function () {
  const { $, st, toast } = MG;
  const pop = $('#projPop'), fileIn = $('#file');
  let askT = 0;

  const plus = '<svg viewBox="0 0 24 24"><path d="M6 12h12M12 6v12"/></svg>';

  async function render() {
    const l = await MG.store.list();
    const lists = [['.plist', true], ['#projRow', false]];
    lists.forEach(([sel, withNew]) => {
      const box = sel === '.plist' ? pop.querySelector(sel) : $(sel);
      box.innerHTML = '';
      if (withNew) {
        const b = document.createElement('button');
        b.className = 'pj new glass'; b.dataset.new = '1'; b.innerHTML = plus;
        box.appendChild(b);
      }
      l.forEach(p => {
        const b = document.createElement('button');
        b.className = 'pj' + (p.id === st.pid ? ' cur' : '');
        b.style.backgroundImage = `url(${p.thumb})`;
        b.dataset.id = p.id;
        b.innerHTML = `<i class="px" data-del="${p.id}">×</i>`;
        box.appendChild(b);
      });
    });
    // на стартовом экране показываем только если есть из чего выбирать
    $('#projRow').hidden = !l.length;
    pop.dataset.count = l.length;
  }

  function close() { pop.hidden = true; }
  async function openProject(id) {
    close();
    if (id === st.pid) return;
    MG.store.saveNow();
    const r = await MG.store.open(id);
    if (!r) { toast('Не удалось открыть проект'); return; }
    r.state.pid = id;
    await MG.img.restore(r.blob, r.state);
    MG.setMenu(false);
  }

  function onClick(e) {
    const del = e.target.closest('[data-del]');
    if (del) {
      e.stopPropagation();
      // удаление в два касания: сначала крестик краснеет
      if (!del.classList.contains('ask')) {
        document.querySelectorAll('.px.ask').forEach(x => x.classList.remove('ask'));
        del.classList.add('ask'); clearTimeout(askT);
        askT = setTimeout(() => del.classList.remove('ask'), 2500);
        return;
      }
      MG.store.remove(del.dataset.del).then(render);
      return;
    }
    const b = e.target.closest('.pj'); if (!b) return;
    if (b.dataset.new) { close(); fileIn.click(); return; }
    openProject(b.dataset.id);
  }
  pop.addEventListener('click', onClick);
  $('#projRow').addEventListener('click', onClick);

  // кнопка «файл» в меню: если проект один, сразу выбор картинки
  $('#bFile').onclick = () => {
    if (+pop.dataset.count > 1) { pop.hidden = !pop.hidden; }
    else fileIn.click();
  };
  document.addEventListener('pointerdown', e => {
    if (!pop.hidden && !e.target.closest('#projPop,#bFile')) close();
  }, true);

  /* ---------- резервная копия ---------- */
  const toDataURL = b => new Promise((res, rej) => {
    const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b);
  });
  $('#projExp').onclick = async () => {
    const blob = st.blob || await MG.store.loadBlob();
    if (!st.src || !blob) { toast('Сначала откройте картинку'); return; }
    MG.store.saveNow();
    const data = { app: 'mural-grid', v: 1, image: await toDataURL(blob), state: MG.store.stateObj() };
    MG.shareFile(new File([JSON.stringify(data)], 'mural-project.json', { type: 'application/json' }));
  };
  $('#projImp').onclick = () => $('#projFile').click();
  $('#projFile').onchange = async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (d.app !== 'mural-grid' || !d.image || !d.state) throw 0;
      const blob = await (await fetch(d.image)).blob();
      if (st.src) MG.store.saveNow();
      d.state.pid = '';                    // импорт всегда отдельный проект
      await MG.img.restore(blob, d.state, true);
      toast('Проект загружен');
    } catch (x) { toast('Это не файл проекта Mural Grid'); }
  };

  MG.proj = { render };
  render();
})();

/* global uni */
(function barra() {
  const $ = (id) => document.getElementById(id);
  // En una pestaña de la suite (ventana aparte) la barra muestra «Tiempo real» y su número; «Backtester» trae la
  // ventana principal con App 1
  const tab = new URLSearchParams(location.search).get('pestana');
  if (tab) {
    $('tab-suite').firstChild.textContent = `Tiempo real · pestaña ${tab}`;
    $('tab-app1').title = 'Abre el Backtester en la ventana principal (Ctrl+2)';
  }
  // «Altagracia» y «Ver»: los menus de la app, abiertos bajo su boton
  for (const [id, label] of [['m-app', 'Altagracia'], ['m-ver', 'Ver']]) {
    $(id).onclick = () => { const r = $(id).getBoundingClientRect(); uni.appMenu(label, r.left, r.bottom); };
  }
  // ☰ Altagracia ▾: el modulo, los procesos y los menus, todo plegado en un menu (04/12)
  $('m-main').onclick = () => { const r = $('m-main').getBoundingClientRect(); uni.mainMenu(r.left, r.bottom); };
  $('tab-suite').onclick = () => uni.show('suite');
  $('tab-app1').onclick = () => uni.show('app1');
  // Un clic en un proceso abre su menu: lanzar, reiniciar, detener, su registro y que hacer con el al salir
  for (const name of ['suite', 'app1', 'bot']) $(`p-${name}`).onclick = () => uni.menu(name);
  function render(s) {
    window.__state = s;
    const active = tab ? 'suite' : s.active;
    const ready = s.ready[active];
    $('mod').textContent = tab ? `Tiempo real · pestaña ${tab}` : (active === 'suite' ? 'Tiempo real' : 'Backtester');
    if (!ready) $('mod').textContent += ' · preparando';
    for (const name of ['suite', 'app1']) {
      $(`tab-${name}`).classList.toggle('on', active === name);
      $(`tab-${name}`).setAttribute('aria-selected', active === name ? 'true' : 'false');
      $(`wait-${name}`).textContent = s.ready[name] ? '' : '·';
    }
    for (const name of ['suite', 'app1', 'bot']) {
      const p = s.procs[name];
      const el = $(`p-${name}`);
      el.querySelector('.dot').className = `dot ${uniText.dotClass(p.state)}`;
      el.classList.toggle('old', !!p.codeOld);
      el.title = `${uniText.procTitle(p)}${p.codeOld ? '\nTiene código nuevo: reinícialo desde su menú' : ''}\nAl salir: ${p.onExit === 'cerrar' ? 'se cierra' : 'sigue corriendo'}\nClic: su menú`;
    }
  }
  uni.onState(render);
  uni.get().then(render);
}());

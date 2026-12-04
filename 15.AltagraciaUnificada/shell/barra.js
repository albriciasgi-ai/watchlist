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
  // La barra solo dice el estado; para el detalle, un clic en un proceso abre su estado (la pagina de estado)
  $('tab-suite').onclick = () => uni.show('suite');
  $('tab-app1').onclick = () => uni.show('app1');
  for (const name of ['suite', 'app1', 'bot']) {
    $(`p-${name}`).onclick = () => {
      // Un proceso caido o apagado se vuelve a intentar; uno en linea abre su registro
      const s = window.__state;
      const p = s && s.procs[name];
      if (p && p.state !== 'en linea') uni.retry(name);
      else uni.log(name);
    };
  }
  function render(s) {
    window.__state = s;
    const active = tab ? 'suite' : s.active;
    for (const name of ['suite', 'app1']) {
      $(`tab-${name}`).classList.toggle('on', active === name);
      $(`tab-${name}`).setAttribute('aria-selected', active === name ? 'true' : 'false');
      $(`wait-${name}`).textContent = s.ready[name] ? '' : '·';
    }
    for (const name of ['suite', 'app1', 'bot']) {
      const p = s.procs[name];
      const el = $(`p-${name}`);
      el.querySelector('.dot').className = `dot ${uniText.dotClass(p.state)}`;
      el.title = `${uniText.procTitle(p)}\n${p.state === 'en linea' ? 'Clic: abrir su registro' : 'Clic: volver a intentarlo'}`;
    }
  }
  uni.onState(render);
  uni.get().then(render);
}());

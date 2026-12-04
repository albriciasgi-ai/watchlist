/* global uni, uniText */
// Pagina de estado: se ve en lugar del modulo elegido mientras su pagina o sus procesos no estan listos
(function estado() {
  const $ = (id) => document.getElementById(id);
  const PAGE_TXT = { pendiente: 'por armar', armando: 'armando…', lista: 'lista', error: 'no se pudo armar' };

  function stepRow(what, dot, detail, bad, buttons) {
    const row = document.createElement('div');
    row.className = 'step';
    const d = document.createElement('span');
    d.className = `dot ${dot}`;
    const w = document.createElement('span');
    w.className = 'what';
    w.textContent = what;
    const t = document.createElement('span');
    t.className = `detail${bad ? ' bad' : ''}`;
    t.textContent = detail;
    row.append(d, w, t);
    for (const [label, fn] of buttons) {
      const b = document.createElement('button');
      b.textContent = label;
      b.onclick = fn;
      row.append(b);
    }
    return row;
  }

  function pageRow(s, name) {
    const st = s.pages[name];
    const dot = st === 'lista' ? 'ok' : st === 'error' ? 'bad' : 'warn';
    return stepRow('Página', dot, `${PAGE_TXT[st] || st}${s.pageMsg[name] ? ` · ${s.pageMsg[name]}` : ''}`, st === 'error',
      st === 'error' ? [['Volver a intentar', () => uni.retry(name)]] : []);
  }

  function procRow(s, name) {
    const p = s.procs[name];
    const bad = p.state === 'error' || p.state === 'caido';
    const btns = [];
    if (p.state !== 'en linea' && p.state !== 'arrancando' && p.state !== 'buscando') btns.push([p.canLaunch ? 'Lanzar' : 'Volver a buscar', () => uni.retry(name)]);
    btns.push(['Registro', () => uni.log(name)]);
    return stepRow(p.label, uniText.dotClass(p.state), `${uniText.state(p.state)}${p.detail ? ` · ${p.detail}` : ''}`, bad, btns);
  }

  function render(s) {
    const name = s.active;
    const held = s.procs[name].state === 'detenido';
    $('title').textContent = name === 'suite'
      ? (held ? 'Tiempo real · el servidor de la suite está detenido' : 'Tiempo real · preparando la suite')
      : (held ? 'Backtester · el backend de App 1 está detenido' : 'Backtester · preparando App 1');
    $('lead').textContent = held
      ? 'Lo detuviste desde la app y queda así hasta «Lanzar» (aquí o en su menú de la barra). El otro módulo sigue disponible arriba.'
      : 'El módulo aparece solo cuando su página y su proceso están listos. El otro módulo sigue disponible arriba.';
    const steps = $('steps');
    steps.replaceChildren();
    steps.append(pageRow(s, name));
    if (name === 'suite') {
      steps.append(procRow(s, 'suite'));
    } else {
      steps.append(procRow(s, 'app1'));
      steps.append(stepRow('Servidor de la página', s.web.up ? 'ok' : s.web.error ? 'bad' : 'warn',
        s.web.up ? s.web.origin : (s.web.error || 'esperando a la página'), !!s.web.error, s.web.error ? [['Volver a intentar', () => uni.retry('app1')]] : []));
    }
    // El bot no frena ningún módulo, pero se dice cómo está
    steps.append(procRow(s, 'bot'));
    const pre = $('log');
    const atEnd = pre.scrollTop + pre.clientHeight >= pre.scrollHeight - 20;
    pre.textContent = s.log || '(sin salida todavía)';
    if (atEnd) pre.scrollTop = pre.scrollHeight;
    if ((s.pages[name] === 'armando' || s.pages[name] === 'error') && !$('logbox').dataset.touched) $('logbox').open = true;
  }
  $('logbox').addEventListener('toggle', () => { $('logbox').dataset.touched = '1'; });
  uni.onState(render);
  uni.get().then(render);
}());

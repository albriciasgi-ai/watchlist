/* global uni */
// Visor del registro de un proceso: las ultimas lineas, al dia cada 2 s, con filtro
(function registro() {
  const $ = (id) => document.getElementById(id);
  const name = new URLSearchParams(location.search).get('proceso') || 'app';
  const TITLES = { suite: 'Servidor de la suite', app1: 'Backend de App 1', bot: 'Bot', app: 'Esta app' };
  $('title').textContent = `Registro · ${TITLES[name] || name}`;
  document.title = `Registro · ${TITLES[name] || name}`;
  $('open').onclick = () => uni.openLogFile(name);
  let last = '';

  async function load() {
    const r = await uni.readLog(name);
    $('file').textContent = r.file || '';
    $('file').title = r.file || '';
    const note = $('note');
    if (r.missing) {
      note.hidden = false;
      note.textContent = name === 'bot' || name === 'suite' || name === 'app1'
        ? 'Todavía no hay registro: esta app solo escribe el de los procesos que lanza ella. Uno lanzado por otra app escribe en la suya.'
        : 'Todavía no hay registro.';
    } else {
      note.hidden = !r.cut;
      note.textContent = r.cut ? `Se muestran los últimos 400 KB de ${(r.size / 1048576).toFixed(1)} MB.` : '';
    }
    const q = $('find').value.trim().toLowerCase();
    let text = r.text || '';
    if (q) text = text.split(/\r?\n/).filter((l) => l.toLowerCase().includes(q)).join('\n');
    if (text === last) return;
    last = text;
    const pre = $('log');
    pre.textContent = text || (q ? '(ninguna línea con ese texto)' : '');
    if ($('follow').checked) pre.scrollTop = pre.scrollHeight;
  }
  $('find').addEventListener('input', () => { last = null; load(); });
  load();
  setInterval(load, 2000);
}());

// Pasar los ajustes de App 1 de un navegador (u origen) a otro (04/12/2026): la app unificada (carpeta 15) abre App 1
// en otra direccion, que no ve lo que App 1 guardo en el navegador de siempre (estilo, dibujos, indicadores, ajustes
// de la simulacion...). «Exportar» guarda todo lo de este origen en un archivo; «Importar» lo pone en otro.
// Las sesiones, el Observador y las estrategias viven en el backend: no hace falta pasarlos.

const FORMAT = 'app1-ajustes';

export function exportSettings(storage = window.localStorage) {
  const items = {};
  for (let i = 0; i < storage.length; i += 1) {
    const k = storage.key(i);
    if (k !== null) items[k] = storage.getItem(k);
  }
  return { format: FORMAT, version: 1, origin: typeof location !== 'undefined' ? location.origin : '', exportedAt: new Date().toISOString(), items };
}

/** Lee el archivo exportado. Devuelve { items } o lanza un error con el motivo. */
export function parseSettings(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('El archivo no es un JSON válido.');
  }
  if (!data || data.format !== FORMAT || typeof data.items !== 'object' || data.items === null) {
    throw new Error('El archivo no es una exportación de ajustes de App 1.');
  }
  const items = {};
  for (const [k, v] of Object.entries(data.items)) if (typeof v === 'string') items[k] = v;
  return { items, origin: data.origin || '', exportedAt: data.exportedAt || '' };
}

/** Escribe los ajustes. Lo que ya habia con la misma clave se reemplaza; lo demas queda. Devuelve cuantas claves. */
export function importSettings(items, storage = window.localStorage) {
  let n = 0;
  for (const [k, v] of Object.entries(items)) {
    storage.setItem(k, v);
    n += 1;
  }
  return n;
}

export function downloadSettings() {
  const data = exportSettings();
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `app1-ajustes-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  return Object.keys(data.items).length;
}

/** Abre el selector de archivos, importa y recarga la pagina. */
export function pickAndImport() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.onchange = async () => {
    const file = input.files && input.files[0];
    if (!file) return;
    try {
      const { items, origin, exportedAt } = parseSettings(await file.text());
      const n = Object.keys(items).length;
      const from = origin ? ` de ${origin}` : '';
      const when = exportedAt ? ` (exportados el ${exportedAt.slice(0, 16).replace('T', ' ')})` : '';
      if (!window.confirm(`¿Importar ${n} ajustes${from}${when}? Reemplazan los de aquí con el mismo nombre; la página se recarga.`)) return;
      importSettings(items);
      window.location.reload();
    } catch (e) {
      window.alert(e.message);
    }
  };
  input.click();
}

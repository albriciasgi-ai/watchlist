/**
 * El manual tal como lo arma Vite: el texto de docs/manual entra con la página, sin pedir nada al servidor ni a internet.
 * Así la ayuda funciona aunque el backend esté caído. La ruta es relativa a este archivo, que la Suite también importa
 * (@app1): las dos apps leen la misma carpeta.
 */
import { buildIndex } from './helpIndex.js';

const pageFiles = import.meta.glob(['../../../../../../docs/manual/**/*.md', '!../../../../../../docs/manual/LEEME.md', '!../../../../../../docs/manual/img/**'], { query: '?raw', import: 'default', eager: true });
const diagFiles = import.meta.glob('../../../../../../docs/manual/diagnostico/*.json', { import: 'default', eager: true });
const markFiles = import.meta.glob('../../../../../../docs/manual/img/*.marks.json', { import: 'default', eager: true });
const imageFiles = import.meta.glob('../../../../../../docs/manual/img/*.png', { query: '?url', import: 'default', eager: true });
const listFiles = import.meta.glob('../../../../../../docs/manual/img/LISTA.json', { import: 'default', eager: true });

const name = (path) => path.split('/').pop();

export const HELP = buildIndex({
  pages: Object.entries(pageFiles).map(([path, src]) => ({ path: path.replace(/^(\.\.\/)+/, ''), src })),
  diagnoses: Object.entries(diagFiles).map(([path, data]) => ({ path: path.replace(/^(\.\.\/)+/, ''), data })),
  marks: Object.fromEntries(Object.entries(markFiles).map(([path, data]) => [name(path).replace(/\.marks\.json$/, '.png'), data])),
  images: Object.fromEntries(Object.entries(imageFiles).map(([path, url]) => [name(path), url])),
  lista: Object.values(listFiles)[0]?.capturas || []
});

export default HELP;

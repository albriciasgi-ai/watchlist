// Escribe el kit para armar estrategias con otra IA (kitchenKit.js) en docs/KIT_COCINA_SONNET.md, en la raíz del repo.
// Uso, desde la carpeta frontend: node tests/kitchen_kit.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { kitText } from '../src/components/kitchen/kitchenKit.js';

const target = fileURLToPath(new URL('../../../../docs/KIT_COCINA_SONNET.md', import.meta.url));
writeFileSync(target, `${kitText()}\n`, 'utf8');
console.log(`Kit escrito en ${target}`);

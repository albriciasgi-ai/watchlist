// El cálculo del indicador Contexto OI del gráfico (oiContext.js) sobre unas velas, para compararlo con oi_context.py
// (test_oi_context.py). Uso: node tests/oi_context_parity.mjs <archivo.json>  → JSON { state, weak, liq, swing }
import { readFileSync } from 'node:fs';
import { computeOIContext, OI_CONTEXT_DEFAULTS } from '../../frontend/src/components/indicators/oiContext.js';

const { rows, cfg } = JSON.parse(readFileSync(process.argv[2], 'utf-8'));
const out = computeOIContext(rows.map(r => ({ ...r, realDelta: r.realDelta ?? null })), { ...OI_CONTEXT_DEFAULTS, ...(cfg || {}) });
console.log(JSON.stringify({
  state: out.map(r => r.state),
  weak: out.map(r => (r.weak ? r.weak : 0)),
  liq: out.map(r => (r.liq ? r.liq.bias : 0)),
  swing: out.map(r => (r.liq?.swing ? r.liq.swing.index : -1))
}));

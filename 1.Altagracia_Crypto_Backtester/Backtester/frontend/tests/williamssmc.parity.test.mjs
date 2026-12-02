// Paridad: williams.js y smcStructure.js (navegador) contra backend/williams.py y backend/smc.py (probador de reglas).
// Mismas velas, mismos números al bit. Python: BACKEND_PYTHON, el .venv de esta copia o el de la copia principal.
// Uso: node tests/williamssmc.parity.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { barsOf, computeWilliams } from '../src/components/indicators/williams.js';
import { computeSmc } from '../src/components/indicators/smcStructure.js';

const MAIN_PYTHON = 'C:\\Users\\inven\\OneDrive\\Documentos\\GitHub\\watchlist\\1.Altagracia_Crypto_Backtester\\Backtester\\backend\\.venv\\Scripts\\python.exe';
const LOCAL_PYTHON = fileURLToPath(new URL(process.platform === 'win32' ? '../../backend/.venv/Scripts/python.exe' : '../../backend/.venv/bin/python', import.meta.url));
const BACKEND = fileURLToPath(new URL('../../backend', import.meta.url));

function backendPython() {
  if (process.env.BACKEND_PYTHON) return process.env.BACKEND_PYTHON;
  // El .venv de esta copia sirve solo si está completo (un worktree puede traer uno sin pyvenv.cfg)
  if (existsSync(LOCAL_PYTHON) && existsSync(join(LOCAL_PYTHON, '..', '..', 'pyvenv.cfg'))) return LOCAL_PYTHON;
  if (existsSync(MAIN_PYTHON)) return MAIN_PYTHON;
  throw new Error('No encuentro el Python del backend: indícalo en BACKEND_PYTHON');
}

function randomCandles(n, seed, start = 100, step = 14400000) {
  let s = seed;
  const rand = () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
  const out = [];
  let price = start;
  for (let i = 0; i < n; i += 1) {
    const open = price;
    const close = open * (1 + (rand() - 0.5) * 0.04);
    out.push({ timestamp: 1600000000000 + i * step, open, high: Math.max(open, close) * (1 + rand() * 0.015), low: Math.min(open, close) * (1 - rand() * 0.015), close, volume: 100 + rand() * 900 });
    price = close;
  }
  return out;
}

const SCRIPT = `
import json, math, sys
sys.path.insert(0, sys.argv[1])
import williams, smc
candles = json.load(open(sys.argv[2], encoding="utf-8"))
o = [k["open"] for k in candles]; h = [k["high"] for k in candles]; l = [k["low"] for k in candles]; c = [k["close"] for k in candles]; v = [k["volume"] for k in candles]
def clean(x):
    if isinstance(x, float) and x != x: return None
    if isinstance(x, list): return [clean(v) for v in x]
    if isinstance(x, dict): return {k: clean(v) for k, v in x.items()}
    return x
w = williams.compute(h, l, c, v=v)
wise = williams.wise_men(o, h, l, c, w)
# Motores 10 y 12 apagados: las reglas de antes, que siguen como opciones
before = williams.wise_men(o, h, l, c, w, {"minAngle": 0, "secondAfterFirst": False, "thirdClose": False, "thirdAfterSecond": False, "minDistAtr": 0, "minWick": 0})
# Motor 12 apagado (lo del 10 sigue)
before12 = williams.wise_men(o, h, l, c, w, {"minDistAtr": 0, "minWick": 0})
# El sabio breakout (motor 12): de fábrica, y con 2 velas y sin pedir volumen
breaks = williams.breakouts(h, l, c, v, w)
breaks2 = williams.breakouts(h, l, c, v, w, {"wbBars": 2, "wbVol": 0})
# Motor 13 apagado (con la distancia de antes), y el breakout sin las líneas casi horizontales o con otra franja
before13 = williams.wise_men(o, h, l, c, w, {"minDistAtr": 1.0, "openMouth": False, "secondAoSide": False})
breaks13 = williams.breakouts(h, l, c, v, w, {"wbFlatAtr": 0})
breaks3 = williams.breakouts(h, l, c, v, w, {"wbFlatBars": 8, "wbFlatAtr": 1.5, "wbVol": 0})
# Motor 14 apagado (la barra divergente sin el swing ni la tendencia), solo el swing, otra tendencia, y el breakout con los
# labios por fuera (sin las líneas casi horizontales ni volumen, para que haya más)
before14 = williams.wise_men(o, h, l, c, w, {"firstSwing": False, "minTrendBars": 0})
swing14 = williams.wise_men(o, h, l, c, w, {"minTrendBars": 0})
trend5 = williams.wise_men(o, h, l, c, w, {"minTrendBars": 5, "minDistAtr": 0.5})
breaksAll = williams.breakouts(h, l, c, v, w, {"wbFlatAtr": 0, "wbVol": 0})
breaks14 = williams.breakouts(h, l, c, v, w, {"wbFlatAtr": 0, "wbVol": 0, "wbLipsOut": True})
s = smc.compute(o, h, l, c)
out = {"w": {k: w[k] for k in ("jaw", "teeth", "lips", "ao", "ac", "zone", "aoDir", "acDir", "state", "fractals", "gUp", "gDown", "gUpDir", "gDownDir", "mfi", "mfiType")}, "wise": wise, "before": before, "before12": before12, "breaks": breaks, "breaks2": breaks2, "before13": before13, "breaks13": breaks13, "breaks3": breaks3, "before14": before14, "swing14": swing14, "trend5": trend5, "breaksAll": breaksAll, "breaks14": breaks14, "smc": s}
print(json.dumps(clean(out)))
`;

const tests = [];
const test = (name, run) => tests.push([name, run]);
const num = (x) => (Number.isNaN(x) ? null : x);

for (const [seed, n] of [[3, 1500], [17, 3000]]) {
  test(`velas al azar ${seed} (${n}): Williams y SMC dan lo mismo en Python`, () => {
    const candles = randomCandles(n, seed);
    const dir = mkdtempSync(join(tmpdir(), 'wsmc-'));
    const file = join(dir, 'velas.json');
    writeFileSync(file, JSON.stringify(candles));
    let py;
    try {
      py = JSON.parse(execFileSync(backendPython(), ['-B', '-c', SCRIPT, BACKEND, file], { encoding: 'utf-8', maxBuffer: 256 * 1024 * 1024 }));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    const bars = barsOf(candles);
    const js = computeWilliams(bars);
    for (const key of ['jaw', 'teeth', 'lips', 'ao', 'ac', 'zone']) {
      const a = [...js[key]].map(num);
      assert.deepEqual(a, py.w[key], `${key}`);
    }
    for (const key of ['aoDir', 'acDir', 'state']) assert.deepEqual([...js[key]], py.w[key], key);
    // Gator y MFI (21/11, filtros del probador): el gráfico dibuja la barra de abajo negativa, el probador la guarda positiva
    assert.deepEqual([...js.gUp].map(num), py.w.gUp, 'gUp');
    assert.deepEqual([...js.gDown].map(x => num(-x)), py.w.gDown, 'gDown');
    assert.deepEqual([...js.mfi].map(num), py.w.mfi, 'mfi');
    for (const key of ['gUpDir', 'gDownDir', 'mfiType']) assert.deepEqual([...js[key]], py.w[key], key);
    assert.deepEqual(js.fractals, py.w.fractals, 'fractales');
    // Sabios 1 y 2: la vela de la señal, la entrada y el stop. El 3.º: el fractal, su nivel y la vela que lo pasa
    const core12 = (s) => [s.wise, s.dir, s.index, s.entry, s.stop];
    assert.deepEqual(js.signals.filter(s => s.wise < 3).map(core12), py.wise.filter(s => s.wise < 3).map(core12), 'sabios 1 y 2');
    const core3 = (s) => [s.dir, s.fractal, s.entry, s.wise === 3 && s.hit !== undefined ? s.hit : s.index];
    const js3 = js.signals.filter(s => s.wise === 3).map(core3).sort((a, b) => a[3] - b[3] || a[0] - b[0]);
    const py3 = py.wise.filter(s => s.wise === 3).map(core3).sort((a, b) => a[3] - b[3] || a[0] - b[0]);
    assert.deepEqual(js3, py3, 'sabio 3');
    // Motor 10: la angulación de cada barra divergente, y las reglas de antes (siguen como opciones)
    // El atan2 de Python y el de JavaScript pueden diferir en la última cifra: el ángulo se compara con tolerancia (las
    // señales, arriba, al bit)
    const jsAngles = js.signals.filter(s => s.wise === 1).map(s => s.angle);
    const pyAngles = py.wise.filter(s => s.wise === 1).map(s => s.angle);
    assert.equal(jsAngles.length, pyAngles.length, 'angulación: cuántas');
    jsAngles.forEach((a, i) => assert.ok(Math.abs(a - pyAngles[i]) < 1e-9, `angulación ${i}: ${a} contra ${pyAngles[i]}`));
    const old = computeWilliams(bars, { wise: { minAngle: 0, secondAfterFirst: false, thirdClose: false, thirdAfterSecond: false, minDistAtr: 0, minWick: 0 } });
    assert.deepEqual(old.signals.filter(s => s.wise < 3).map(core12), py.before.filter(s => s.wise < 3).map(core12), 'sabios 1 y 2, sin el motor 10');
    const sort3 = (list) => list.filter(s => s.wise === 3).map(core3).sort((a, b) => a[3] - b[3] || a[0] - b[0]);
    assert.deepEqual(sort3(old.signals), sort3(py.before), 'sabio 3, sin el motor 10');
    // Motor 12: la cauchera de cada barra divergente (con tolerancia, como el ángulo), y el motor 12 apagado
    const jsFirsts = js.signals.filter(s => s.wise === 1);
    const pyFirsts = py.wise.filter(s => s.wise === 1);
    jsFirsts.forEach((s, i) => {
      assert.ok(Math.abs(s.dist - pyFirsts[i].dist) < 1e-9 && Math.abs(s.wick - pyFirsts[i].wick) < 1e-9, `cauchera ${i}`);
      assert.ok(s.dist >= 1 && s.wick >= 0.33, `cauchera ${i}: de fábrica`);
    });
    const old12 = computeWilliams(bars, { wise: { minDistAtr: 0, minWick: 0 } });
    assert.deepEqual(old12.signals.filter(s => s.wise < 3).map(core12), py.before12.filter(s => s.wise < 3).map(core12), 'sabios 1 y 2, sin el motor 12');
    assert.deepEqual(sort3(old12.signals), sort3(py.before12), 'sabio 3, sin el motor 12');
    // Motor 13: la boca de cada barra divergente (con tolerancia, como la cauchera), y el motor 13 apagado
    jsFirsts.forEach((s, i) => assert.ok(Math.abs(s.mouth - pyFirsts[i].mouth) < 1e-9 && s.mouth > 0 && s.dist >= 1.3, `boca ${i}`));
    const old13 = computeWilliams(bars, { wise: { minDistAtr: 1, openMouth: false, secondAoSide: false } });
    assert.deepEqual(old13.signals.filter(s => s.wise < 3).map(core12), py.before13.filter(s => s.wise < 3).map(core12), 'sabios 1 y 2, sin el motor 13');
    assert.deepEqual(sort3(old13.signals), sort3(py.before13), 'sabio 3, sin el motor 13');
    // El sabio breakout: la vela de la ruptura, el fractal y su nivel, el volumen y (motor 13) la franja de las líneas
    const coreB = (s) => [s.dir, s.index, s.entry, s.fractal, s.fractalKnown];
    const same = (a, b) => a === b || Math.abs(a - b) < 1e-9;
    for (const [cfg, key] of [[{ breakout: true }, 'breaks'], [{ breakout: true, breakoutBars: 2, breakoutVol: 0 }, 'breaks2'],
      [{ breakout: true, breakoutFlatAtr: 0 }, 'breaks13'], [{ breakout: true, breakoutFlatBars: 8, breakoutFlatAtr: 1.5, breakoutVol: 0 }, 'breaks3']]) {
      const jsB = computeWilliams(bars, { wise: cfg }).signals.filter(s => s.wise === 'B');
      assert.deepEqual(jsB.map(coreB), py[key].map(coreB), `sabio breakout (${key})`);
      jsB.forEach((s, i) => assert.ok(same(s.volume, py[key][i].volume) && same(s.flat, py[key][i].flat), `volumen y franja ${key} ${i}`));
    }
    assert.ok(py.breaks2.length > py.breaks.length, 'con menos velas y sin volumen, más breakouts');
    assert.ok(py.breaks13.length >= py.breaks.length, 'sin las líneas casi horizontales, los mismos breakouts o más');
    // Motor 14: la barra divergente como swing (la vela con que se sabe) y la tendencia de la que viene, con el motor 14 de
    // fábrica, apagado, solo con el swing y con otra tendencia; y el breakout con los labios por fuera
    const first14 = (s) => [s.dir, s.index, s.known, s.trend];
    for (const [cfg, key, list] of [[{}, 'wise', js.signals], [{ firstSwing: false, minTrendBars: 0 }, 'before14'], [{ minTrendBars: 0 }, 'swing14'],
      [{ minTrendBars: 5, minDistAtr: 0.5 }, 'trend5']]) {
      const mine = (list || computeWilliams(bars, { wise: cfg }).signals).filter(s => s.wise === 1);
      assert.deepEqual(mine.map(first14), py[key].filter(s => s.wise === 1).map(first14), `barra divergente del motor 14 (${key})`);
      if (key !== 'before14') {
        const all = computeWilliams(bars, { wise: { ...cfg, firstSwing: false, minTrendBars: 0 } }).signals.filter(s => s.wise === 1).map(s => s.index);
        mine.forEach(s => assert.ok(s.known >= s.index + 2 && all.includes(s.index), `swing ${key} ${s.index}: se sabe ${s.known - s.index} velas después`));
      }
      const all2 = computeWilliams(bars, { wise: cfg });
      assert.deepEqual(all2.signals.filter(s => s.wise < 3).map(core12), py[key].filter(s => s.wise < 3).map(core12), `sabios 1 y 2 (${key})`);
      assert.deepEqual(sort3(all2.signals), sort3(py[key]), `sabio 3 (${key})`);
    }
    py.before14.filter(s => s.wise === 1).forEach(s => assert.equal(s.known, s.index, 'sin el swing se sabe en su vela'));
    assert.ok(py.swing14.filter(s => s.wise === 1).length <= py.before14.filter(s => s.wise === 1).length, 'con el swing, menos barras o las mismas');
    const jsAll = computeWilliams(bars, { wise: { breakout: true, breakoutFlatAtr: 0, breakoutVol: 0 } }).signals.filter(s => s.wise === 'B');
    const js14 = computeWilliams(bars, { wise: { breakout: true, breakoutFlatAtr: 0, breakoutVol: 0, breakoutLipsOut: true } }).signals.filter(s => s.wise === 'B');
    assert.deepEqual(jsAll.map(coreB), py.breaksAll.map(coreB), 'sabio breakout sin franja ni volumen');
    assert.deepEqual(js14.map(coreB), py.breaks14.map(coreB), 'sabio breakout con los labios por fuera');
    js14.forEach(s => assert.ok(s.dir > 0 ? js.lips[s.index] > Math.max(js.teeth[s.index], js.jaw[s.index]) : js.lips[s.index] < Math.min(js.teeth[s.index], js.jaw[s.index]), `labios por fuera ${s.index}`));
    assert.ok(js14.length < jsAll.length && js14.length > 0, `con los labios por fuera, menos breakouts (${js14.length} de ${jsAll.length})`);
    const count = (list, wise) => list.filter(s => s.wise === wise).length;
    console.log(`     sabios con el motor 14: ${count(js.signals, 1)}, ${count(js.signals, 2)} y ${count(js.signals, 3)}; solo el swing: ${count(py.swing14, 1)}; sin el 14: ${count(py.before14, 1)}, ${count(py.before14, 2)} y ${count(py.before14, 3)}; sin el 12: ${count(old12.signals, 1)}, ${count(old12.signals, 2)} y ${count(old12.signals, 3)}; sin el 10 ni el 12: ${count(old.signals, 1)}, ${count(old.signals, 2)} y ${count(old.signals, 3)}; breakouts ${py.breaks.length} y ${py.breaks2.length}; con los labios ${js14.length} de ${jsAll.length}`);
    const smc = computeSmc(bars);
    assert.deepEqual(smc.breaks, py.smc.breaks, 'rupturas');
    const ob = (x) => [x.scope, x.dir, x.index, x.top, x.bottom, x.known, x.touched, x.half, x.broken, x.breakerTouched, x.breakerEnd];
    assert.deepEqual(smc.obs.map(ob), py.smc.obs.map(ob), 'order blocks');
    const eq = (x) => [x.dir, x.first, x.index, x.level, x.known, x.swept, x.reclaimed];
    assert.deepEqual(smc.equals.map(eq), py.smc.equals.map(eq), 'iguales');
    for (const key of ['top', 'bottom']) assert.deepEqual([...smc[key]].map(num), py.smc[key], key);
    assert.deepEqual([...smc.bias], py.smc.bias, 'tendencia');
    console.log(`     ${js.signals.length} señales de los sabios, ${smc.breaks.length} rupturas, ${smc.obs.length} OB, ${smc.equals.length} iguales`);
  });
}

let failed = 0;
for (const [name, run] of tests) {
  try {
    await run();
    console.log(`ok  ${name}`);
  } catch (error) {
    failed++;
    console.error(`FALLA  ${name}\n${error.stack}`);
  }
}
console.log(`\n${tests.length - failed} de ${tests.length} pruebas pasaron`);
process.exit(failed ? 1 : 0);

// Colores de las piezas del Bot, el Journal y los Semáforos (29/11/2026), sacados del estilo elegido de App 1 (THEME):
// con Nítido, Oscuro, Personalizado o Muhammad cambian solos. Van como variables --ux-* en la raíz de cada pantalla y
// en la capa de las confirmaciones. Con el Clásico usan la paleta de fábrica (la de Nítido).
import { THEME, readableOn } from '@app1/components/uiTheme.js';
import { TONES } from '@app1/components/kitchen/kitchenDoc.js';
import { semPalette, semVars } from './semMap.js';

const HEX = /^#[0-9a-f]{6}$/i;
const rgb = (hex) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const hex2 = (n) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0');

/** a mezclado con b: t = 0 da a, t = 1 da b */
export function mix(a, b, t) {
  if (!HEX.test(a) || !HEX.test(b)) return a;
  const x = rgb(a);
  const y = rgb(b);
  return `#${x.map((v, i) => hex2(v + (y[i] - v) * t)).join('')}`.toUpperCase();
}

const readable = (hex, background) => (HEX.test(hex) && HEX.test(background) ? readableOn(hex, background, 4.5) : hex);
/** Un tono de la cocina ('41, 98, 255') como color #RRGGBB */
const toneHex = (tone) => `#${String(tone).split(',').map(v => hex2(Number(v))).join('')}`.toUpperCase();

/** Las variables de color de las piezas nuevas, con el estilo de ahora */
export function uxVars() {
  const dark = !!THEME.dark;
  const text = THEME.text || '#1F2328';
  const card = (dark ? THEME.surface : THEME.chartBg) || '#FFFFFF';
  const page = dark ? (THEME.chartBg || '#131722') : mix(card, text, 0.04);
  const accent = THEME.accent || '#2962FF';
  const up = THEME.up || '#089981';
  const down = THEME.down || '#F23645';
  const warn = THEME.divergence || '#F59E0B';
  const soft = (color, light, heavy) => mix(card, color, dark ? heavy : light);
  const accentSoft = soft(accent, 0.1, 0.22);
  const upSoft = soft(up, 0.1, 0.2);
  const downSoft = soft(down, 0.09, 0.2);
  const warnSoft = soft(warn, 0.17, 0.22);
  const chip = mix(card, text, dark ? 0.1 : 0.055);
  // Las etapas de los Semáforos (contexto, zona y gatillo): un fondo suave de su color y un texto que se lea encima
  const ctx = toneHex(TONES.context);
  const zone = toneHex(TONES.zone);
  const step = toneHex(TONES.step);
  const ctxBg = soft(ctx, 0.1, 0.24);
  const zoneBg = soft(zone, 0.15, 0.3);
  const stepBg = soft(step, 0.15, 0.24);
  return {
    '--ux-page': page,
    '--ux-card': card,
    '--ux-text': text,
    '--ux-muted': THEME.textMuted || '#5F6670',
    '--ux-faint': THEME.textFaint || '#9FA3A9',
    '--ux-line': THEME.line || '#E4E5E5',
    '--ux-line-soft': mix(card, text, dark ? 0.1 : 0.06),
    '--ux-control': THEME.control || '#D2D3D4',
    '--ux-hover': THEME.hover || '#F2F2F3',
    '--ux-chip': chip,
    '--ux-chip-text': mix(text, card, 0.16),
    '--ux-well': mix(card, text, dark ? 0.06 : 0.03),
    '--ux-accent': accent,
    '--ux-accent-soft': accentSoft,
    '--ux-accent-text': readable(accent, accentSoft),
    '--ux-up': up,
    '--ux-up-soft': upSoft,
    '--ux-up-bar': soft(up, 0.27, 0.4),
    '--ux-up-text': readable(up, upSoft),
    '--ux-down': down,
    '--ux-down-soft': downSoft,
    '--ux-down-bar': soft(down, 0.28, 0.4),
    '--ux-down-edge': soft(down, 0.36, 0.5),
    '--ux-down-text': readable(down, downSoft),
    '--ux-warn': warn,
    '--ux-warn-soft': warnSoft,
    '--ux-warn-text': readable(mix(warn, text, 0.25), warnSoft),
    '--ux-shadow': dark ? 'rgba(0, 0, 0, 0.45)' : 'rgba(31, 35, 40, 0.08)',
    '--ux-overlay': dark ? 'rgba(0, 0, 0, 0.55)' : 'rgba(31, 35, 40, 0.38)',
    '--ux-on-accent': '#FFFFFF',
    // Las capas de una estrategia, con los colores de las filas que la cocina pinta bajo las velas
    '--ux-ctx': `rgb(${TONES.context})`,
    '--ux-ctx-soft': `rgba(${TONES.context}, 0.3)`,
    '--ux-zone': `rgb(${TONES.zone})`,
    '--ux-zone-soft': `rgba(${TONES.zone}, 0.3)`,
    '--ux-step': `rgb(${TONES.step})`,
    '--ux-step-soft': `rgba(${TONES.step}, 0.3)`,
    // El borde de una luz vacía (la capa no se cumple): se ve, pero no compite con las llenas
    '--ux-ctx-edge': `rgba(${TONES.context}, ${dark ? 0.6 : 0.5})`,
    '--ux-zone-edge': `rgba(${TONES.zone}, ${dark ? 0.7 : 0.5})`,
    '--ux-step-edge': `rgba(${TONES.step}, ${dark ? 0.6 : 0.5})`,
    '--ux-signal': dark ? text : `rgb(${TONES.signal})`,
    '--ux-ctx-bg': ctxBg,
    '--ux-ctx-text': readable(ctx, ctxBg),
    '--ux-zone-bg': zoneBg,
    '--ux-zone-text': readable(zone, zoneBg),
    '--ux-step-bg': stepBg,
    '--ux-step-text': readable(mix(step, text, dark ? 0 : 0.3), stepBg),
    '--ux-block': `rgb(${TONES.block})`,
    // El semáforo de los Semáforos (29/11): verde, fucsia y blanco (desde el 01/12: el «verde semáforo» y el fucsia que eligió
    // el usuario, mezclados con el fondo de las tarjetas)
    ...semVars(semPalette({ up, warn, card, text, line: THEME.line || '#E4E5E5', dark })),
    colorScheme: dark ? 'dark' : 'light',
    fontFamily: THEME.font || "'Segoe UI', system-ui, sans-serif",
  };
}

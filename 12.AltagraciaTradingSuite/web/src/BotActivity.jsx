// La actividad del bot (29/11/2026, fase 2 del rediseño): órdenes, cierres, alertas y avisos en una sola lista con
// palabras (botCabin.js). La lista corta va en la cabina; la pestaña «Actividad» la da completa, con su ventana de
// tiempo, sus filtros y la búsqueda por moneda. La ventana va de 4 horas a 6 meses, o todo el historial (pedido del
// usuario el 29/11: 7 días era muy poco), y la lista se muestra de a 300.
import React, { useEffect, useMemo, useState } from 'react';
import { usePoll, usePulse } from './botPulse.js';
import { ACTIVITY_WINDOWS, activityFeed, activityQuery } from './botCabin.js';
import { TAB } from './tabs.js';
import { clockText, colombiaDay, shortDate } from './ux.js';
import { EmptyState } from './uxParts.jsx';
import { IconArrow, IconBan, IconBolt, IconCheck, IconInfo, IconTarget, IconWarn, IconX } from './uxIcons.jsx';

const ICONS = { warn: IconWarn, bolt: IconBolt, ban: IconBan, arrow: IconArrow, check: IconCheck, x: IconX, target: IconTarget, info: IconInfo };
const FILTERS = [
  ['todo', 'Todo', (x) => !x.dup],
  ['orden', 'Órdenes', (x) => x.kind === 'orden'],
  ['cierre', 'Cierres', (x) => x.kind === 'cierre'],
  ['alerta', 'Alertas', (x) => x.kind === 'alerta'],
  ['aviso', 'Avisos', (x) => x.kind === 'aviso'],
];

/**
 * Una lista de actividad con sus filtros. compact: la de la cabina (sin «Cierres» aparte, que van en «Órdenes»).
 * page: cuántas se muestran de una vez (con «Mostrar más»); resetKey: al cambiar, se vuelve a la primera tanda
 */
export function ActivityList({ items, title = 'Actividad', note = '', compact = false, now = Date.now(), toolbar = null, page = null, resetKey = '' }) {
  const [filter, setFilter] = useState('todo');
  const [count, setCount] = useState(page || Infinity);
  useEffect(() => { setCount(page || Infinity); }, [filter, resetKey, page]);
  const filters = compact ? FILTERS.filter(([id]) => id !== 'cierre') : FILTERS;
  const test = (filters.find(([id]) => id === filter) || FILTERS[0])[2];
  const shown = items.filter(x => (compact && filter === 'orden' ? x.kind === 'orden' || x.kind === 'cierre' : test(x)));
  const visible = page ? shown.slice(0, count) : shown;
  const left = shown.length - visible.length;
  const today = colombiaDay(now);
  return (
    <div className="ux-col ux-activity-list">
      <div className="ux-row ux-gap-6 ux-wrap">
        <h2 className="ux-h2">{title}</h2>
        {note && <span className="ux-small ux-muted">{note}</span>}
        <span className="ux-grow" />
        {toolbar}
        {filters.map(([id, text, fn]) => {
          const count = compact ? null : items.filter(fn).length;
          return (
            <button key={id} type="button" className={`ux-chip-btn ${filter === id ? 'on' : ''}`} onClick={() => setFilter(id)}>
              {text}{count !== null ? ` ${count}` : ''}
            </button>
          );
        })}
      </div>
      <div className="ux-feed">
        {shown.length === 0 && (
          <EmptyState icon={IconInfo} compact title="Nada en este tiempo" text={filter === 'todo' ? 'Cuando el bot reciba alertas u opere, aparece aquí.' : 'Prueba con «Todo» o con más tiempo.'} />
        )}
        {visible.map(x => {
          const Icon = ICONS[x.icon] || IconInfo;
          return (
            <div key={x.key} className={`ux-feed-item ${compact ? '' : 'wide'}`}>
              <span className={`ux-feed-icon tone-${x.tone}`}><Icon size={13} /></span>
              <div className="ux-col ux-grow">
                <span className={`ux-feed-title ${x.kind === 'aviso' ? 'ux-down' : ''}`}>{x.title}</span>
                <span className="ux-small ux-muted">{x.detail}</span>
              </div>
              <span className="ux-small ux-muted ux-nowrap" title={shortDate(x.at)}>{colombiaDay(x.at) === today ? clockText(x.at) : shortDate(x.at)}</span>
            </div>
          );
        })}
        {left > 0 && (
          <button type="button" className="ux-btn ux-btn-sm ux-feed-more" onClick={() => setCount(c => c + page)}>
            Mostrar {Math.min(page, left)} más · quedan {left.toLocaleString('en-US')}
          </button>
        )}
      </div>
    </div>
  );
}

const PAGE = 300;   // cuántas se muestran de una vez: con todo el historial son miles
const WINDOW_KEY = `suite_bot_activity_hours_${TAB}`;
const loadHours = () => {
  try {
    const value = JSON.parse(localStorage.getItem(WINDOW_KEY));
    return ACTIVITY_WINDOWS.some(([h]) => h === value) ? value : 24;
  } catch {
    return 24;
  }
};

/** La pestaña «Actividad»: todo lo que pasó con el bot, con su ventana de tiempo y la búsqueda por moneda */
export default function BotActivity({ active = true }) {
  const pulse = usePulse(active);
  const [hours, setHoursState] = useState(loadHours);
  const setHours = (h) => {
    setHoursState(h);
    try { localStorage.setItem(WINDOW_KEY, JSON.stringify(h)); } catch { /* sin almacenamiento */ }
  };
  const [query, setQuery] = useState('');
  const want = activityQuery(hours);
  const [alerts] = usePoll(want.alerts, want.every, active);
  const [orders] = usePoll(want.orders, want.every, active);
  const [journal] = usePoll(want.journal, Math.max(60000, want.every), active);
  const [config] = usePoll('/api/bot/config', 120000, active);
  const now = Date.now();
  const ticks = useMemo(() => Object.fromEntries((config.data?.coins || []).map(c => [c.symbol, c.tick_size])), [config.data]);
  // Mientras llega lo de la ventana elegida, sigue lo anterior con «leyendo…»; antes de la primera respuesta, las
  // últimas 50 órdenes del pulso
  const reading = alerts.path !== want.alerts || orders.path !== want.orders;
  const feed = useMemo(() => activityFeed({
    orders: orders.data?.orders || pulse.overview?.orders, alerts: alerts.data?.alerts, critical: pulse.overview?.critical,
    trades: journal.data?.trades || pulse.trades, now, hours, ticks,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [orders.data, alerts.data, journal.data, pulse.overview, pulse.trades, hours, ticks, Math.floor(now / 30000)]);
  const q = query.trim().toUpperCase();
  const items = q ? feed.filter(x => String(x.symbol || '').includes(q)) : feed;
  const total = pulse.overview?.orders_total ?? orders.data?.total;
  return (
    <div className="ux-scroll">
      <section className="ux-card ux-section ux-activity-full">
        <ActivityList
          items={items}
          title="Todo lo que pasó con el bot"
          note={[total !== undefined && total !== null ? `${Number(total).toLocaleString('en-US')} órdenes en su historial` : '',
            reading ? 'leyendo el historial…' : `${items.length.toLocaleString('en-US')} en este tiempo`].filter(Boolean).join(' · ')}
          now={now}
          page={PAGE}
          resetKey={`${hours}|${q}`}
          toolbar={(
            <>
              <input className="ux-input ux-input-sm" placeholder="Moneda (BTC, ETH…)" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Buscar por moneda" />
              <select className="ux-input ux-select-sm" value={hours} onChange={(e) => setHours(Number(e.target.value))} aria-label="Ventana de tiempo">
                {ACTIVITY_WINDOWS.map(([h, text]) => <option key={h} value={h}>{text}</option>)}
              </select>
            </>
          )}
        />
        <div className="ux-small ux-muted ux-note">
          Las alertas «ejecutadas» van solo en «Alertas»: su orden ya está en «Órdenes». Un cierre dice por TP o por SL cuando la salida quedó junto a ellos
          (Bybit no dice qué orden cerró la posición). Los avisos críticos son los de desde que arrancó el bot. La lista se muestra de a {PAGE}. Las horas son
          de Colombia.
        </div>
      </section>
    </div>
  );
}

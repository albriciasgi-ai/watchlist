// La actividad del bot (29/11/2026, fase 2 del rediseño): órdenes, cierres, alertas y avisos en una sola lista con
// palabras (botCabin.js). La lista corta va en la cabina; la pestaña «Actividad» la da completa, con su ventana de
// tiempo, sus filtros y la búsqueda por moneda.
import React, { useMemo, useState } from 'react';
import { usePoll, usePulse } from './botPulse.js';
import { activityFeed } from './botCabin.js';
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

/** Una lista de actividad con sus filtros. compact: la de la cabina (sin «Cierres» aparte, que van en «Órdenes») */
export function ActivityList({ items, title = 'Actividad', note = '', compact = false, now = Date.now(), toolbar = null }) {
  const [filter, setFilter] = useState('todo');
  const filters = compact ? FILTERS.filter(([id]) => id !== 'cierre') : FILTERS;
  const test = (filters.find(([id]) => id === filter) || FILTERS[0])[2];
  const shown = items.filter(x => (compact && filter === 'orden' ? x.kind === 'orden' || x.kind === 'cierre' : test(x)));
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
        {shown.map(x => {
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
      </div>
    </div>
  );
}

const WINDOWS = [[4, 'Últimas 4 horas'], [24, 'Últimas 24 horas'], [168, 'Últimos 7 días']];

/** La pestaña «Actividad»: todo lo que pasó con el bot, con su ventana de tiempo y la búsqueda por moneda */
export default function BotActivity({ active = true }) {
  const pulse = usePulse(active);
  const [hours, setHours] = useState(24);
  const [query, setQuery] = useState('');
  const [alerts] = usePoll(`/api/bot/alerts?minutes=${hours * 60}`, 30000, active);
  const [journal] = usePoll(`/api/bot/journal?days=${Math.max(1, Math.ceil(hours / 24))}`, 60000, active);
  const [config] = usePoll('/api/bot/config', 120000, active);
  const now = Date.now();
  const ticks = useMemo(() => Object.fromEntries((config.data?.coins || []).map(c => [c.symbol, c.tick_size])), [config.data]);
  const feed = activityFeed({
    orders: pulse.overview?.orders, alerts: alerts.data?.alerts, critical: pulse.overview?.critical, trades: journal.data?.trades || pulse.trades,
    now, hours, ticks,
  });
  const q = query.trim().toUpperCase();
  const items = q ? feed.filter(x => String(x.symbol || '').includes(q)) : feed;
  const total = pulse.overview?.orders_total;
  return (
    <div className="ux-scroll">
      <section className="ux-card ux-section ux-activity-full">
        <ActivityList
          items={items}
          title="Todo lo que pasó con el bot"
          note={total !== undefined ? `${total} órdenes en su historial · aquí, las últimas ${pulse.overview?.orders?.length ?? 0} y los avisos críticos recientes` : ''}
          now={now}
          toolbar={(
            <>
              <input className="ux-input ux-input-sm" placeholder="Moneda (BTC, ETH…)" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Buscar por moneda" />
              <select className="ux-input ux-select-sm" value={hours} onChange={(e) => setHours(Number(e.target.value))} aria-label="Ventana de tiempo">
                {WINDOWS.map(([h, text]) => <option key={h} value={h}>{text}</option>)}
              </select>
            </>
          )}
        />
        <div className="ux-small ux-muted ux-note">
          Las alertas «ejecutadas» van solo en «Alertas»: su orden ya está en «Órdenes». Un cierre dice por TP o por SL cuando la salida quedó junto a ellos
          (Bybit no dice qué orden cerró la posición). Las horas son de Colombia.
        </div>
      </section>
    </div>
  );
}

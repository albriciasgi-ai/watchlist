// Íconos de línea de la interfaz nueva (29/11/2026), del mismo trazo que los de App 1. Toman el color del texto.
import React from 'react';

const Line = ({ size = 14, width = 1.6, children, label = null }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={width}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden={label ? undefined : true} role={label ? 'img' : undefined} aria-label={label || undefined}>
    {children}
  </svg>
);

export const IconChart = (p) => <Line {...p}><path d="M4.5 2v12M11.5 2v12" /><rect x="3" y="5" width="3" height="5" rx=".6" /><rect x="10" y="4" width="3" height="6" rx=".6" /></Line>;
export const IconGrid = (p) => <Line {...p}><rect x="2" y="2" width="5" height="5" rx="1" /><rect x="9" y="2" width="5" height="5" rx="1" /><rect x="2" y="9" width="5" height="5" rx="1" /><rect x="9" y="9" width="5" height="5" rx="1" /></Line>;
export const IconLights = (p) => <Line {...p}><rect x="5" y="1.5" width="6" height="13" rx="3" /><circle cx="8" cy="4.6" r="1.1" /><circle cx="8" cy="8" r="1.1" /><circle cx="8" cy="11.4" r="1.1" /></Line>;
export const IconBook = (p) => <Line {...p}><path d="M3 2.5h7.5a2 2 0 0 1 2 2v9H5a2 2 0 0 1-2-2z" /><path d="M3 11.5a2 2 0 0 1 2-2h7.5" /></Line>;
export const IconBot = (p) => <Line {...p}><rect x="3" y="5" width="10" height="8" rx="2" /><path d="M8 2.5V5M6 9v.01M10 9v.01" /></Line>;
export const IconDown = (p) => <Line {...p}><path d="M4.5 6.5L8 10l3.5-3.5" /></Line>;
export const IconPause = (p) => <Line width={1.8} {...p}><path d="M6 3.5v9M10 3.5v9" /></Line>;
export const IconPlay = (p) => <Line width={1.8} {...p}><path d="M5 3.5l7 4.5-7 4.5z" /></Line>;
export const IconTabs = (p) => <Line {...p}><rect x="2" y="3" width="12" height="10" rx="1.5" /><path d="M2 6h12M6 3v3" /></Line>;
export const IconTheme = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
    <circle cx="8" cy="8" r="5.5" /><path d="M8 2.5a5.5 5.5 0 0 1 0 11z" fill="currentColor" />
  </svg>
);
export const IconWarn = (p) => <Line width={1.8} {...p}><path d="M8 2.2l6.2 11H1.8z" /><path d="M8 6.5v3.2M8 11.6v.01" /></Line>;
export const IconCheck = (p) => <Line width={1.9} {...p}><path d="M3.5 8.5l3 3 6-7" /></Line>;
export const IconX = (p) => <Line width={1.9} {...p}><path d="M4.5 4.5l7 7M11.5 4.5l-7 7" /></Line>;
export const IconBolt = (p) => <Line width={1.7} {...p}><path d="M9 1.5L3.5 9H8l-1 5.5L12.5 7H8z" /></Line>;
export const IconBan = (p) => <Line width={1.7} {...p}><circle cx="8" cy="8" r="5.5" /><path d="M4.2 11.8l7.6-7.6" /></Line>;
export const IconArrow = (p) => <Line width={1.7} {...p}><path d="M3 8h9M8.5 4.5L12 8l-3.5 3.5" /></Line>;
export const IconTarget = (p) => <Line width={1.7} {...p}><circle cx="8" cy="8" r="5.5" /><circle cx="8" cy="8" r="2.2" /></Line>;
export const IconInfo = (p) => <Line width={1.7} {...p}><circle cx="8" cy="8" r="6" /><path d="M8 7.2v4M8 4.8v.01" /></Line>;
export const IconCalendar = (p) => <Line width={1.2} {...p}><rect x="2" y="3" width="12" height="11" rx="1.5" /><path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3" /></Line>;
export const IconExternal = (p) => <Line {...p}><path d="M9.5 2.5h4v4M13.5 2.5L8 8M12 9.5v3a1 1 0 0 1-1 1H3.5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3" /></Line>;
export const IconRefresh = (p) => <Line {...p}><path d="M13 3.5v3h-3M3 12.5v-3h3" /><path d="M12.6 6.5A5 5 0 0 0 3.8 5M3.4 9.5a5 5 0 0 0 8.8 1.5" /></Line>;
export const IconNote = (p) => <Line {...p}><path d="M3 2.5h10v8l-3 3H3z" /><path d="M10 13.5v-3h3M5.5 6h5M5.5 8.5h3" /></Line>;
export const IconImage = (p) => <Line {...p}><rect x="2" y="3" width="12" height="10" rx="1.5" /><circle cx="6" cy="6.5" r="1.2" /><path d="M2.5 11.5l3.5-3 2.5 2 2-1.5 3 2.5" /></Line>;
export const IconFilter = (p) => <Line {...p}><path d="M2.5 3.5h11l-4.2 5v4l-2.6 1.2V8.5z" /></Line>;
export const IconGear = (p) => <Line {...p}><circle cx="8" cy="8" r="2.2" /><path d="M8 1.8v1.8M8 12.4v1.8M1.8 8h1.8M12.4 8h1.8M3.6 3.6l1.3 1.3M11.1 11.1l1.3 1.3M3.6 12.4l1.3-1.3M11.1 4.9l1.3-1.3" /></Line>;
export const IconPlus = (p) => <Line width={1.8} {...p}><path d="M8 3v10M3 8h10" /></Line>;
export const IconShield = (p) => <Line {...p}><path d="M8 1.8l5 2v4c0 3-2.2 5.4-5 6.4-2.8-1-5-3.4-5-6.4v-4z" /></Line>;
export const IconBell = (p) => <Line {...p}><path d="M4 11V7a4 4 0 0 1 8 0v4l1 1.5H3z" /><path d="M6.5 14h3" /></Line>;
export const IconCoins = (p) => <Line {...p}><ellipse cx="8" cy="4.5" rx="5" ry="2" /><path d="M3 4.5v7c0 1.1 2.2 2 5 2s5-.9 5-2v-7M3 8c0 1.1 2.2 2 5 2s5-.9 5-2" /></Line>;
export const IconWallet = (p) => <Line {...p}><rect x="2" y="4" width="12" height="9" rx="1.5" /><path d="M10 8.5h2M4 4l6-2" /></Line>;
export const IconPhone = (p) => <Line {...p}><rect x="4.5" y="1.5" width="7" height="13" rx="1.5" /><path d="M7 12.5h2" /></Line>;
export const IconSearch = (p) => <Line {...p}><circle cx="7" cy="7" r="4.5" /><path d="M10.5 10.5L14 14" /></Line>;

/** El logo de la suite: el perfil de volumen azul y oro del ícono de la app */
export const Logo = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 22 22" aria-hidden="true">
    <rect x="2" y="3" width="9" height="2.6" rx="1.3" fill="var(--ux-accent)" />
    <rect x="2" y="7" width="14" height="2.6" rx="1.3" fill="var(--ux-accent)" />
    <rect x="2" y="11" width="18" height="2.6" rx="1.3" fill="#C9A05C" />
    <rect x="2" y="15" width="12" height="2.6" rx="1.3" fill="var(--ux-accent)" />
    <rect x="2" y="19" width="6" height="2" rx="1" fill="var(--ux-accent)" />
  </svg>
);

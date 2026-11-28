/**
 * Avisos de Windows de la central de estrategias (28/11/2026): cada señal que anota el servidor, con lo que se hizo con
 * ella. Como los del bot: solo los da la pestaña principal, y lo anterior a abrir la página no se avisa.
 */
import { useEffect } from 'react';
import { getJson } from './api.js';
import { TAB } from './tabs.js';
import { actionText, freshSignals } from './central.js';

function show(title, body) {
  try {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    new Notification(title, { body, icon: '/icon.svg' });
  } catch {
    // Sin avisos del sistema: lo mismo se ve en los semáforos
  }
}

export function useCentralNotifications() {
  useEffect(() => {
    if (TAB !== 1 || typeof Notification === 'undefined') return undefined;
    let alive = true;
    let lastSeen = null;
    const read = async () => {
      try {
        const d = await getJson('/api/central/log?limit=30');
        if (!alive) return;
        const out = freshSignals(d.signals, lastSeen);
        lastSeen = out.lastSeen;
        for (const signal of out.fresh.slice(-5)) show(signal.text, `Cierre ${signal.close} · ${actionText(signal)}`);
      } catch {
        // El servidor no responde: la barra de estado lo dice
      }
    };
    read();
    const timer = setInterval(read, 10000);
    return () => { alive = false; clearInterval(timer); };
  }, []);
}

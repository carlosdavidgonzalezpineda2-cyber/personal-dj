// Pesos del motor. Los valores por defecto están en config.js; el usuario puede
// cambiarlos en Ajustes (se guardan en settings).
//
// Puntuación = afinidad + contexto + energía + género + novedad
//              − repetición − exclusión − transición (esta última en el secuenciador)

import { config } from '../config.js';
import { settings } from '../storage/settings.js';

export const WEIGHT_INFO = {
  afinidad: 'Cuánto se parece a lo que ya escuchas',
  contexto: 'Ajuste al ánimo y a la actividad que pediste',
  energia: 'Ajuste a la energía pedida',
  genero: 'Ajuste al género pedido',
  novedad: 'Cumplir cuánta música nueva quieres',
  repeticion: 'Castigo por repetir canciones o artistas',
  exclusion: 'Castigo por lo que pediste evitar',
  transicion: 'Castigo por saltos bruscos entre canciones',
};

export function getWeights() {
  return { ...config.defaultWeights, ...(settings.get('weights') ?? {}) };
}

export function setWeight(key, value) {
  if (!(key in config.defaultWeights)) return;
  const current = settings.get('weights') ?? {};
  settings.set('weights', { ...current, [key]: Math.max(0, Math.min(3, Number(value) || 0)) });
}

export function resetWeights() {
  settings.set('weights', {});
}

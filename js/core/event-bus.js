// Bus de eventos mínimo: los módulos se comunican sin importarse entre sí.
// Convención de nombres: "dominio:acción", p. ej. "auth:changed", "chat:submit".

const listeners = new Map();

export function on(event, handler) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event).add(handler);
  return () => off(event, handler);
}

export function off(event, handler) {
  listeners.get(event)?.delete(handler);
}

export function emit(event, payload) {
  const handlers = listeners.get(event);
  if (!handlers) return;
  for (const handler of [...handlers]) {
    try {
      handler(payload);
    } catch (error) {
      // Un suscriptor roto no debe tumbar a los demás.
      console.error(`[event-bus] Error en el manejador de "${event}"`, error);
    }
  }
}

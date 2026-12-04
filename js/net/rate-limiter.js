// Cola que espacia las peticiones a un servicio. MusicBrainz, por ejemplo,
// pide como máximo una por segundo por cliente.

export function createRateLimiter({ minIntervalMs }) {
  let last = 0;
  let chain = Promise.resolve();

  return function schedule(task) {
    const run = chain.then(async () => {
      const wait = last + minIntervalMs - Date.now();
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      last = Date.now();
      return task();
    });
    // Un fallo no debe bloquear la cola para las tareas siguientes.
    chain = run.catch(() => {});
    return run;
  };
}

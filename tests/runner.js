// Ejecutor de pruebas mínimo, en el navegador y sin dependencias.

const results = [];
const queue = [];

export function test(name, fn) {
  queue.push({ name, fn });
}

export function assertEqual(actual, expected, message = '') {
  if (actual !== expected) {
    throw new Error(`${message} esperado ${JSON.stringify(expected)}, obtenido ${JSON.stringify(actual)}`);
  }
}

export function assert(condition, message = 'la condición es falsa') {
  if (!condition) throw new Error(message);
}

export async function run() {
  for (const { name, fn } of queue) {
    try {
      await fn();
      results.push({ name, ok: true });
    } catch (error) {
      results.push({ name, ok: false, error: error.message });
    }
  }
  const list = document.getElementById('results');
  for (const r of results) {
    const li = document.createElement('li');
    li.className = r.ok ? 'ok' : 'fail';
    li.textContent = r.ok ? `✓ ${r.name}` : `✗ ${r.name}: ${r.error}`;
    list.append(li);
  }
  const failed = results.filter((r) => !r.ok).length;
  const summary = document.getElementById('summary');
  summary.textContent = `${results.length - failed} de ${results.length} pruebas pasan`;
  summary.dataset.failed = String(failed);
  window.__TEST_RESULTS__ = { total: results.length, failed, results };
}

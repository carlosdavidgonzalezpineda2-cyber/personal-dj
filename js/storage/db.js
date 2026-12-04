// Envoltorio mínimo de IndexedDB.
// Almacenes:
//   kv       → pares clave-valor pequeños (refresh token, marcas de sincronización)
//   cache    → respuestas de Spotify con caducidad (fase 4)
//   profile  → datos del perfil musical (fase 6)
//   history  → reproducciones y valoraciones dentro de la app (fase 6+)
// Para añadir almacenes en el futuro: subir DB_VERSION y crearlos en onupgradeneeded.

let DB_NAME = 'personal-dj';
const DB_VERSION = 1;
const STORES = ['kv', 'cache', 'profile', 'history'];

let dbPromise = null;

// Solo para las pruebas: usar otra base de datos y no tocar la de la app.
export function useDatabase(name) {
  DB_NAME = name;
  dbPromise = null;
}

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('Este navegador no tiene IndexedDB'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const name of STORES) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('IndexedDB bloqueada por otra pestaña'));
  });
  dbPromise.catch(() => { dbPromise = null; });
  return dbPromise;
}

function run(storeName, mode, operation) {
  return open().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const request = operation(store);
    tx.oncomplete = () => resolve(request?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  }));
}

export const db = {
  get: (store, key) => run(store, 'readonly', (s) => s.get(key)),
  set: (store, key, value) => run(store, 'readwrite', (s) => s.put(value, key)),
  delete: (store, key) => run(store, 'readwrite', (s) => s.delete(key)),
  clear: (store) => run(store, 'readwrite', (s) => s.clear()),
  keys: (store) => run(store, 'readonly', (s) => s.getAllKeys()),
  values: (store) => run(store, 'readonly', (s) => s.getAll()),
};

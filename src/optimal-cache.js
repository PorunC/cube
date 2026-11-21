const chunkSize = 4 * 1024 * 1024;

function result(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function openTableCache() {
  if (!globalThis.indexedDB) return;
  try {
    const request = indexedDB.open('cubelab-cube48opt2-1733d1f', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('chunks');
    return await result(request);
  } catch { return undefined; }
}

export async function readTable(db, engine, threads) {
  if (!db) return false;
  const size = Number(engine.get_table_size());
  const start = engine._get_mem_ptr();
  try {
    const store = db.transaction('chunks').objectStore('chunks');
    for (let offset = 0; offset < size; offset += chunkSize) {
      const bytes = await result(store.get(offset));
      if (!(bytes instanceof Uint8Array) || bytes.length !== Math.min(chunkSize, size - offset)) return false;
      engine.HEAPU8.set(bytes, start + offset);
    }
    return engine.init(0, threads) === 0;
  } catch { return false; }
}

export async function writeTable(db, engine) {
  if (!db) return;
  const start = engine._get_mem_ptr();
  const size = Number(engine.get_table_size());
  try {
    // A single atomic transaction makes an interrupted or quota-limited first
    // initialization invisible to later workers.
    const tx = db.transaction('chunks', 'readwrite');
    const committed = new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
    });
    const store = tx.objectStore('chunks');
    for (let offset = 0; offset < size; offset += chunkSize) {
      store.put(engine.HEAPU8.slice(start + offset, start + Math.min(offset + chunkSize, size)), offset);
    }
    await committed;
  } catch { /* Storage is optional; the initialized in-memory table is ready. */ }
}

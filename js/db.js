(() => {
  'use strict';
  const DB_NAME = 'meuleitor-scholar';
  const DB_VERSION = 2;
  let dbPromise;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('books')) db.createObjectStore('books', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('files')) db.createObjectStore('files', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('texts')) db.createObjectStore('texts', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('annotations')) {
          const s = db.createObjectStore('annotations', { keyPath: 'id' });
          s.createIndex('bookId', 'bookId', { unique: false });
        }
        if (!db.objectStoreNames.contains('stats')) db.createObjectStore('stats', { keyPath: 'date' });
        if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings', { keyPath: 'key' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  async function tx(store, mode, fn) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const t = db.transaction(store, mode);
      const s = t.objectStore(store);
      let result;
      try { result = fn(s); } catch (e) { reject(e); return; }
      t.oncomplete = () => resolve(result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error || new Error('Transação abortada'));
    });
  }

  function reqPromise(req) {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  const api = {
    async put(store, value) { const db = await openDB(); return reqPromise(db.transaction(store, 'readwrite').objectStore(store).put(value)); },
    async get(store, key) { const db = await openDB(); return reqPromise(db.transaction(store).objectStore(store).get(key)); },
    async getAll(store) { const db = await openDB(); return reqPromise(db.transaction(store).objectStore(store).getAll()); },
    async del(store, key) { const db = await openDB(); return reqPromise(db.transaction(store, 'readwrite').objectStore(store).delete(key)); },
    async clear(store) { const db = await openDB(); return reqPromise(db.transaction(store, 'readwrite').objectStore(store).clear()); },
    async byIndex(store, index, value) { const db = await openDB(); return reqPromise(db.transaction(store).objectStore(store).index(index).getAll(value)); },
    async setting(key, fallback = null) { const v = await this.get('settings', key); return v ? v.value : fallback; },
    async setSetting(key, value) { return this.put('settings', { key, value }); },
    openDB,
    tx
  };
  window.MLDB = api;
})();

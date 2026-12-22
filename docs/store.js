// All storage goes through load() and save(), so Firebase can replace this file later.
const db = new Promise((res, rej) => {
  const r = indexedDB.open('pureref-advanced', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('state');
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
db.catch(() => {});

export async function load() {
  const d = await db;
  return new Promise((res, rej) => {
    const r = d.transaction('state').objectStore('state').get('main');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

export async function save(data) {
  const d = await db;
  return new Promise((res, rej) => {
    const t = d.transaction('state', 'readwrite');
    t.objectStore('state').put(data, 'main');
    t.oncomplete = res;
    t.onerror = t.onabort = () => rej(t.error);
  });
}

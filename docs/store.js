// Offline-first IndexedDB storage + optional Cloud Firestore autosave/sync when signed in with Google.
const dbPromise = new Promise((res, rej) => {
  const r = indexedDB.open('pureref-advanced', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('state');
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
dbPromise.catch(() => {});

async function idbGet(key) {
  const d = await dbPromise;
  return new Promise((res, rej) => {
    const r = d.transaction('state').objectStore('state').get(key);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

async function idbPut(key, data) {
  const d = await dbPromise;
  return new Promise((res, rej) => {
    const t = d.transaction('state', 'readwrite');
    t.objectStore('state').put(data, key);
    t.oncomplete = res;
    t.onerror = t.onabort = () => rej(t.error);
  });
}

export const load = () => idbGet('main');
export const save = data => idbPut('main', data);
export const saveBackupLocal = data => idbPut('backup-pre-sync', { ...data, backedUpAt: Date.now() });

/* =====================================================================
   Lazy Firebase Loader (keeps app 100% functional offline if CDN blocked)
   ===================================================================== */

let fbPromise = null;
export function getFirebase() {
  if (!fbPromise) {
    fbPromise = import('./firebase-config.js').catch(err => {
      fbPromise = null;
      throw err;
    });
  }
  return fbPromise;
}

/* =====================================================================
   Cloud Firestore Sync (Board doc + chunked image assets subcollection)
   Path: users/{uid}/boards/main
         users/{uid}/boards/main/assets/{assetId}
         users/{uid}/boards/main/assets/{assetId}/chunks/{index}
   ===================================================================== */

const CHUNK_SIZE = 700000; // Stay comfortably under Firestore's 1 MiB document limit
const syncedAssetHashes = new Map(); // assetId -> hash string for incremental uploads

function fingerprint(str) {
  const s = String(str || '');
  return `${s.length}:${s.slice(0, 32)}:${s.slice(-32)}`;
}

export function resetSyncCache() {
  syncedAssetHashes.clear();
}

export async function signInWithGoogle() {
  const fb = await getFirebase();
  // Firebase Auth pre-authorizes localhost, not 127.0.0.1
  if (location.hostname === '127.0.0.1') {
    const u = new URL(location.href);
    u.hostname = 'localhost';
    location.replace(u.toString());
    return null;
  }
  const res = await fb.signInWithPopup(fb.auth, fb.googleProvider);
  return res.user;
}

export async function signOutUser() {
  const fb = await getFirebase();
  resetSyncCache();
  await fb.signOut(fb.auth);
}

export async function watchAuth(callback) {
  const fb = await getFirebase();
  return fb.onAuthStateChanged(fb.auth, callback);
}

const boardDocRef = (fb, uid) => fb.doc(fb.db, 'users', uid, 'boards', 'main');
const assetsColRef = (fb, uid) => fb.collection(fb.db, 'users', uid, 'boards', 'main', 'assets');
const assetDocRef = (fb, uid, assetId) => fb.doc(fb.db, 'users', uid, 'boards', 'main', 'assets', assetId);
const chunksColRef = (fb, uid, assetId) => fb.collection(fb.db, 'users', uid, 'boards', 'main', 'assets', assetId, 'chunks');

function serializeBoardMeta(uid, data) {
  const assets = data.assets || {};
  const assetIds = Object.keys(assets);
  return {
    ownerId: uid,
    version: data.version || 3,
    theme: data.theme || 'dark',
    grid: data.grid || 'lines',
    items: data.items || [],
    links: data.links || [],
    panels: data.panels || [],
    tasks: data.tasks || [],
    logs: data.logs || [],
    reminders: data.reminders || [],
    assetIds,
    updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : Date.now()
  };
}

export async function loadCloud(uid) {
  const fb = await getFirebase();
  const path = `users/${uid}/boards/main`;
  let snap;
  try {
    snap = await fb.getDoc(boardDocRef(fb, uid));
  } catch (err) {
    fb.handleFirestoreError(err, fb.OperationType.GET, path);
  }
  if (!snap || !snap.exists()) return null;

  const meta = snap.data();
  const assets = {};
  const assetsPath = `${path}/assets`;
  let assetSnaps;
  try {
    assetSnaps = await fb.getDocs(assetsColRef(fb, uid));
  } catch (err) {
    fb.handleFirestoreError(err, fb.OperationType.LIST, assetsPath);
  }

  for (const d of assetSnaps.docs) {
    const a = d.data();
    let value = '';
    if (a.chunked && a.chunkCount > 0) {
      let chunkSnaps;
      try {
        chunkSnaps = await fb.getDocs(chunksColRef(fb, uid, d.id));
      } catch (err) {
        fb.handleFirestoreError(err, fb.OperationType.LIST, `${assetsPath}/${d.id}/chunks`);
      }
      const ordered = chunkSnaps.docs
        .map(c => ({ idx: Number(c.id), data: c.data()?.data || '' }))
        .sort((x, y) => x.idx - y.idx);
      value = ordered.map(x => x.data).join('');
    } else {
      value = a.data || '';
    }
    if (value) {
      assets[d.id] = value;
      syncedAssetHashes.set(d.id, fingerprint(value));
    }
  }

  return {
    version: meta.version || 3,
    theme: meta.theme || 'dark',
    grid: meta.grid || 'lines',
    items: Array.isArray(meta.items) ? meta.items : [],
    links: Array.isArray(meta.links) ? meta.links : [],
    panels: Array.isArray(meta.panels) ? meta.panels : [],
    tasks: Array.isArray(meta.tasks) ? meta.tasks : [],
    logs: Array.isArray(meta.logs) ? meta.logs : [],
    reminders: Array.isArray(meta.reminders) ? meta.reminders : [],
    assets,
    updatedAt: typeof meta.updatedAt === 'number' ? meta.updatedAt : 0
  };
}

export async function saveCloud(uid, data) {
  const fb = await getFirebase();
  const path = `users/${uid}/boards/main`;
  const assets = data.assets || {};
  const assetIds = Object.keys(assets);

  // 1. Upload only new or changed assets first so board doc never references missing images
  for (const assetId of assetIds) {
    const raw = String(assets[assetId] || '');
    if (!raw) continue;
    const hash = fingerprint(raw);
    if (syncedAssetHashes.get(assetId) === hash) continue;

    const aPath = `${path}/assets/${assetId}`;
    try {
      if (raw.length <= CHUNK_SIZE) {
        await fb.setDoc(assetDocRef(fb, uid, assetId), {
          ownerId: uid,
          chunked: false,
          chunkCount: 0,
          data: raw,
          updatedAt: Date.now()
        });
      } else {
        const chunkCount = Math.ceil(raw.length / CHUNK_SIZE);
        for (let i = 0; i < chunkCount; i++) {
          const slice = raw.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
          await fb.setDoc(fb.doc(fb.db, 'users', uid, 'boards', 'main', 'assets', assetId, 'chunks', String(i)), {
            ownerId: uid,
            index: i,
            data: slice
          });
        }
        await fb.setDoc(assetDocRef(fb, uid, assetId), {
          ownerId: uid,
          chunked: true,
          chunkCount,
          data: '',
          updatedAt: Date.now()
        });
      }
      syncedAssetHashes.set(assetId, hash);
    } catch (err) {
      fb.handleFirestoreError(err, fb.OperationType.WRITE, aPath);
    }
  }

  // 2. Delete orphaned assets that were removed from local state
  const keepSet = new Set(assetIds);
  for (const cachedId of [...syncedAssetHashes.keys()]) {
    if (keepSet.has(cachedId)) continue;
    try {
      const existing = await fb.getDoc(assetDocRef(fb, uid, cachedId));
      if (existing.exists() && existing.data()?.chunked) {
        const cSnaps = await fb.getDocs(chunksColRef(fb, uid, cachedId));
        for (const c of cSnaps.docs) await fb.deleteDoc(c.ref);
      }
      await fb.deleteDoc(assetDocRef(fb, uid, cachedId));
      syncedAssetHashes.delete(cachedId);
    } catch (err) {
      fb.handleFirestoreError(err, fb.OperationType.DELETE, `${path}/assets/${cachedId}`);
    }
  }

  // 3. Save compact board document (JSON payload)
  const payload = serializeBoardMeta(uid, data);
  try {
    await fb.setDoc(boardDocRef(fb, uid), payload);
  } catch (err) {
    fb.handleFirestoreError(err, fb.OperationType.WRITE, path);
  }
  return payload.updatedAt;
}

const hasContent = d =>
  !!d && (
    (d.items?.length || 0) > 0 ||
    (d.panels?.length || 0) > 0 ||
    (d.tasks?.length || 0) > 0 ||
    (d.logs?.length || 0) > 0 ||
    (d.reminders?.length || 0) > 0
  );

export async function syncOnSignIn(uid, localData) {
  resetSyncCache();
  const cloud = await loadCloud(uid);
  const localHas = hasContent(localData);
  const cloudHas = hasContent(cloud);

  if (cloudHas && !localHas) {
    return { action: 'pulled', data: cloud };
  }
  if (localHas && !cloudHas) {
    const stamp = Date.now();
    const stamped = { ...localData, updatedAt: localData.updatedAt || stamp };
    await saveCloud(uid, stamped);
    return { action: 'pushed', data: stamped };
  }
  if (cloudHas && localHas) {
    const localTime = localData.updatedAt || 0;
    const cloudTime = cloud.updatedAt || 0;
    if (cloudTime > localTime) {
      await saveBackupLocal(localData).catch(() => {});
      return { action: 'pulled', data: cloud };
    }
    if (localTime > cloudTime) {
      await saveCloud(uid, localData);
      return { action: 'pushed', data: localData };
    }
    return { action: 'in-sync', data: localData };
  }
  return { action: 'empty', data: localData };
}

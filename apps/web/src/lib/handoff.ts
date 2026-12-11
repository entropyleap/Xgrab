export const HANDOFF_DB = 'tools37-handoff';
export const HANDOFF_STORE = 'pending';
export const HANDOFF_KEY = 'latest';
export const MEME4U_URL = '../meme4u/';
export const MEME4U_HANDOFF_URL = '../meme4u/?from=xgrab';

export interface HandoffPayload {
  blob: Blob;
  filename: string;
  mimeType: string;
  source: 'xgrab';
  createdAt: number;
}

function openHandoffDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(HANDOFF_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(HANDOFF_STORE)) {
        db.createObjectStore(HANDOFF_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

/**
 * Store a downloaded image or GIF Blob in a same-origin IndexedDB slot so sibling tool
 * meme4u can pick it up locally without uploading or passing large payloads through URLs.
 */
export async function writeHandoffMedia(blob: Blob, filename: string): Promise<void> {
  if (typeof indexedDB === 'undefined') {
    throw new Error('IndexedDB unavailable');
  }
  const db = await openHandoffDb();
  try {
    const payload: HandoffPayload = {
      blob,
      filename,
      mimeType: blob.type || 'image/png',
      source: 'xgrab',
      createdAt: Date.now(),
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(HANDOFF_STORE, 'readwrite');
      tx.objectStore(HANDOFF_STORE).put(payload, HANDOFF_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB write aborted'));
    });
  } finally {
    db.close();
  }
}

export async function sendBlobToMeme4u(blob: Blob, filename: string): Promise<void> {
  await writeHandoffMedia(blob, filename);
  window.location.assign(MEME4U_HANDOFF_URL);
}

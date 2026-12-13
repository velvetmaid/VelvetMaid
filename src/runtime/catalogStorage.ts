const storeName = 'catalog';
const snapshotMaxAge = 24 * 60 * 60 * 1000;
const maxSnapshotBytes = 4 * 1024 * 1024;

type StoredCatalog = { checkedAt: number; data?: string };

function openDatabase() {
  return new Promise<IDBDatabase | undefined>((resolve) => {
    try {
      const request = indexedDB.open('velvetmaid-runtime-mdx', 2);
      let abandoned = false;
      function abandon() {
        abandoned = true;
        clearTimeout(timer);
        resolve(undefined);
      }
      const timer = setTimeout(abandon, 750);
      request.onupgradeneeded = ({ oldVersion }) => {
        // Version 2 rebuilds the catalog for the single Entries namespace.
        if (oldVersion === 0) request.result.createObjectStore(storeName);
        else request.transaction!.objectStore(storeName).clear();
      };
      request.onblocked = request.onerror = abandon;
      request.onsuccess = () => {
        clearTimeout(timer);
        const database = request.result;
        if (abandoned) {
          database.close();
          return;
        }
        database.onversionchange = () => database.close();
        resolve(database);
      };
    } catch {
      resolve(undefined);
    }
  });
}

export async function readCatalog(key = 'active') {
  const database = await openDatabase();
  if (!database) return;
  try {
    return await new Promise<{ data: string; checkedAt: number } | undefined>((resolve) => {
      const request = database.transaction(storeName).objectStore(storeName).get(key);
      request.onerror = () => resolve(undefined);
      request.onsuccess = () => {
        const value: StoredCatalog | undefined = request.result;
        resolve(typeof value?.data === 'string' &&
          Date.now() - value.checkedAt <= snapshotMaxAge ? { data: value.data, checkedAt: value.checkedAt } : undefined);
      };
    });
  } catch {
    return undefined;
  } finally {
    database.close();
  }
}

export async function storeCatalog(checkedAt: number, snapshot: object, key = 'active') {
  const database = await openDatabase();
  if (!database) return;
  try {
    const data = JSON.stringify(snapshot);
    const fits = data.length <= maxSnapshotBytes && new TextEncoder().encode(data).length <= maxSnapshotBytes;
    const transaction = database.transaction(storeName, 'readwrite');
    const store = transaction.objectStore(storeName);
    const request = store.get(key);
    request.onsuccess = () => {
      if (request.result?.checkedAt > checkedAt) return;
      // Replace the previous snapshot even when this one exceeds the budget.
      store.put({ checkedAt, data: fits ? data : undefined }, key);
    };
    await new Promise<void>((resolve) => {
      transaction.oncomplete = transaction.onabort = transaction.onerror = () => resolve();
    });
  } catch {
    // Private browsing, quota failures and policy restrictions leave memory caching available.
  } finally {
    database.close();
  }
}

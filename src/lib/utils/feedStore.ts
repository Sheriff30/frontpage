import type { FeedPage } from '@app-types';

/** What the feeds said, kept in this browser: the page is there at once, and there without a network. Where a browser won't keep anything, nothing breaks. */
const NAME = 'frontpage';
const TABLE = 'pages';

let opened: Promise<IDBDatabase | null> | undefined;
const open = () =>
  (opened ??= new Promise((resolve) => {
    try {
      const request = indexedDB.open(NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(TABLE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  }));
const run = async <T>(mode: IDBTransactionMode, work: (table: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> => {
  const database = await open();
  if (!database) return;
  return new Promise((resolve) => {
    try {
      const request = work(database.transaction(TABLE, mode).objectStore(TABLE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
};

export const feedStore = {
  read: (url: string) => run<FeedPage | undefined>('readonly', (table) => table.get(url) as IDBRequest<FeedPage | undefined>),
  write: (url: string, page: FeedPage) => run('readwrite', (table) => table.put(page, url)),
  forget: (url: string) => run('readwrite', (table) => table.delete(url)),
};

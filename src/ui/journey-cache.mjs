// Large citywide comparisons can exceed localStorage's per-origin quota.
// Queue IndexedDB transactions in action order, including a rider clearing a trip.
let database;
function open() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("runninglate-journeys", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("journeys");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return database;
}
export async function cachedJourney(key, operation, value) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(
      "journeys",
      operation === "get" ? "readonly" : "readwrite",
    );
    const store = tx.objectStore("journeys");
    const request =
      operation === "get"
        ? store.get(key)
        : operation === "put"
          ? store.put(value, key)
          : store.delete(key);
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
    tx.onerror = () => reject(tx.error);
  });
}

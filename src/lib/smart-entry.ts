export const smartEntryEnabled = import.meta.env?.VITE_ENABLE_SMART_ENTRY === "true";
export const measurements = [
  { key: "mortality", title: "Mortality", tamil: "இறப்பு", unit: "birds", tamilUnit: "பறவைகள்", integer: true },
  { key: "feedKg", title: "Feed consumed", tamil: "தீவன நுகர்வு", unit: "kg", tamilUnit: "கிலோ", integer: false },
  { key: "waterLitres", title: "Water consumed", tamil: "நீர் நுகர்வு", unit: "L", tamilUnit: "லி", integer: false },
  { key: "weightKg", title: "Average body weight", tamil: "சராசரி உடல் எடை", unit: "kg", tamilUnit: "கிலோ", integer: false },
  { key: "eggs", title: "Eggs collected", tamil: "சேகரித்த முட்டைகள்", unit: "eggs", tamilUnit: "முட்டைகள்", integer: true },
] as const;
export type Measurement = typeof measurements[number]["key"];
export type Fields = Partial<Record<Measurement, string>>;
export type Entry = { farm: string; batch: string; date: string; values: Fields };
export type ReviewedEntry = { key: string; entry: Entry; values: Partial<Record<Measurement, number>> };
export const farmToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

export function buildValues(entry: Entry, today: string) {
  if (!entry.farm || !entry.batch || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date) || entry.date > today ||
      Number.isNaN(Date.parse(entry.date)) || new Date(entry.date).toISOString().slice(0, 10) !== entry.date) throw new Error("context");
  const result: ReviewedEntry["values"] = {};
  for (const field of measurements) {
    const raw = entry.values[field.key]?.trim();
    if (!raw) continue;
    const amount = Number(raw);
    if (!/^\d+(?:\.\d{1,3})?$/.test(raw) || amount > 1000000 ||
      (field.integer && !Number.isInteger(amount)) || (field.key === "weightKg" && amount === 0)) throw new Error("amount");
    if ((field.key === "mortality" || field.key === "weightKg") && entry.date !== today) throw new Error("today");
    result[field.key] = amount;
  }
  if (Object.keys(result).length === 0) throw new Error("empty");
  return result;
}

function dbOpen() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("poultra-smart-entry", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("drafts");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
type Draft = { entry: Entry; reviewed: ReviewedEntry | null; sent?: boolean };
export async function draftRead(user: string): Promise<Draft | undefined> {
  const db = await dbOpen();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction("drafts").objectStore("drafts").get(user);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}
export async function draftWrite(user: string, draft?: Draft) {
  const db = await dbOpen();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("drafts", "readwrite");
      const store = transaction.objectStore("drafts");
      if (draft) store.put(draft, user); else store.delete(user);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally { db.close(); }
}

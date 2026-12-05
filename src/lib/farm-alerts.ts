export type Daily = { farm: string; date: string; value: number };
export type Climate = { farm: string; date: string; temperature: number | null; humidity: number | null; source: string };
export const planned = "[planned] ";
export function dayOffset(date: string, offset: number) {
  return new Date(Date.parse(date + "T00:00:00Z") + offset * 86400000).toISOString().slice(0, 10);
}
export function compare(rows: Daily[], farm: string, date: string) {
  const totals = new Map<string, number>();
  const start = dayOffset(date, -7);
  for (const row of rows) {
    if (row.farm !== farm || row.date < start || row.date > date || !Number.isFinite(row.value) || row.value < 0) continue;
    totals.set(row.date, (totals.get(row.date) ?? 0) + row.value);
  }
  const actual = totals.get(date);
  totals.delete(date);
  if (actual === undefined || totals.size < 3) return null;
  const average = [...totals.values()].reduce((total, value) => total + value, 0) / totals.size;
  if (average <= 0) return null;
  return { actual, average, days: totals.size, low: actual < average * 0.85 };
}
export function climateFlags({ temperature, humidity }: Climate) {
  const flags: string[] = [];
  if (temperature !== null && Number.isFinite(temperature) && (temperature < 18 || temperature > 35)) flags.push(temperature + "°C");
  if (humidity !== null && Number.isFinite(humidity) && humidity >= 0 && humidity <= 100 && (humidity < 40 || humidity > 85)) flags.push(humidity + "% humidity");
  return flags;
}
export function outlook(intake: ReturnType<typeof compare>, readings: Climate[]) {
  const signals = [...new Set(readings.flatMap(reading => climateFlags(reading).map(flag => reading.source + ": " + flag)))];
  return intake?.low && signals.length ? { intake, signals } : null;
}

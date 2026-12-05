export const intakePrefix = (userId: string) => "poultra_daily_intake:" + userId + ":";
const intakeKey = (userId: string, farmId: string, date: string) => intakePrefix(userId) + farmId + ":" + date;

export function readFeedIntake(userId: string, farmId: string, date: string) {
  const saved = localStorage.getItem(intakeKey(userId, farmId, date));
  if (saved === null || saved.trim() === "") return null;
  const value = Number(saved);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

export function saveFeedIntake(userId: string, farmId: string, date: string, kilograms: number) {
  if (!Number.isFinite(kilograms) || kilograms < 0) throw new Error("Enter a valid amount of feed.");
  localStorage.setItem(intakeKey(userId, farmId, date), String(kilograms));
}
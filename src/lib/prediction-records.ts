import { supabase } from "@/integrations/supabase/client";
import { dayOffset, type Climate } from "@/lib/farm-alerts";
import { readFeedIntake } from "@/lib/feed-intake";
import { smartEntryEnabled } from "@/lib/smart-entry";
import { predictFarm } from "@/lib/predictions";

const farmDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
});

async function allRows<T>(load: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const rows: T[] = [];
  for (let from = 0; ; from += 500) {
    const { data, error } = await load(from, from + 499);
    if (error || !data) throw error ?? new Error("Records unavailable");
    rows.push(...data);
    if (data.length < 500) return rows;
  }
}

export function predictionFarms(owner: string) {
  return allRows((from, to) => supabase.from("farms").select("id, name")
    .eq("owner_id", owner).order("name").order("id").range(from, to));
}

export async function loadFarmPrediction(owner: string, farmId: string, date: string) {
  const { data: farm, error } = await supabase.from("farms").select("id, name, breed_type, bird_count")
    .eq("owner_id", owner).eq("id", farmId).single();
  if (error || !farm) throw error ?? new Error("Farm unavailable");
  const first = dayOffset(date, -13);
  const startTime = first + "T00:00:00+05:30";
  const endTime = dayOffset(date, 1) + "T00:00:00+05:30";
  const [eggs, batches, health, indoor, outdoor, entries] = await Promise.all([
    allRows((a, b) => supabase.from("egg_production").select("production_date, egg_count")
      .eq("owner_id", owner).eq("farm_id", farmId).gte("production_date", first).lte("production_date", date).order("id").range(a, b)),
    allRows((a, b) => supabase.from("bird_batches").select("bird_count, age_weeks, health_status")
      .eq("owner_id", owner).eq("farm_id", farmId).order("id").range(a, b)),
    allRows((a, b) => supabase.from("health_records").select("disease, symptoms, notes, recovered")
      .eq("owner_id", owner).eq("farm_id", farmId).gte("record_date", first).lte("record_date", date).order("id").range(a, b)),
    allRows((a, b) => supabase.from("environment_readings").select("recorded_at, temperature_c, humidity_pct")
      .eq("owner_id", owner).eq("farm_id", farmId).gte("recorded_at", startTime).lt("recorded_at", endTime).order("id").range(a, b)),
    allRows((a, b) => supabase.from("climate_logs").select("created_at, temperature, humidity, weather_condition")
      .eq("farm_id", farmId).gte("created_at", startTime).lt("created_at", endTime).order("id").range(a, b)),
    smartEntryEnabled ? allRows((a, b) => supabase.from("smart_entry_submissions").select("operational_date, measurements")
      .eq("owner_id", owner).eq("farm_id", farmId).gte("operational_date", first).lte("operational_date", date).order("id").range(a, b)) : Promise.resolve([]),
  ]);
  const climate: (Climate & { timestamp: string })[] = [
    ...indoor.map(row => ({
      farm: farmId, date: farmDate.format(new Date(row.recorded_at)), timestamp: row.recorded_at,
      temperature: row.temperature_c, humidity: row.humidity_pct, source: "Indoor sensor",
    })),
    ...outdoor.map(row => ({
      farm: farmId, date: farmDate.format(new Date(row.created_at)), timestamp: row.created_at,
      temperature: row.temperature, humidity: row.humidity,
      source: row.weather_condition === "Manual Override Log" ? "Manual climate log" : "Outdoor weather log",
    })),
  ];
  const onsite = new Set(climate.filter(row => row.source !== "Outdoor weather log").map(row => row.date));
  const readings = climate.filter(row => row.source !== "Outdoor weather log" || !onsite.has(row.date));
  const latest = readings.filter(row => row.temperature !== null || row.humidity !== null)
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))[0];
  const intake: { date: string; value: number }[] = [];
  const mortality: { date: string; value: number }[] = [];
  for (const entry of entries) {
    const data = entry.measurements;
    if (!data || typeof data !== "object" || Array.isArray(data)) continue;
    if (typeof data.feedKg === "number") intake.push({ date: entry.operational_date, value: data.feedKg });
    if (typeof data.mortality === "number") mortality.push({ date: entry.operational_date, value: data.mortality });
  }
  const canonicalDates = new Set(intake.map(entry => entry.date));
  let deviceIntake = false;
  for (let offset = -13; offset <= 0; offset++) {
    const day = dayOffset(date, offset);
    if (canonicalDates.has(day)) continue;
    const value = readFeedIntake(owner, farmId, day);
    if (value !== null) {
      intake.push({ date: day, value });
      deviceIntake = true;
    }
  }
  return {
    farm, latest, deviceIntake,
    result: predictFarm({
      date, eggs: eggs.map(row => ({ date: row.production_date, value: row.egg_count })),
      intake, climate: readings, batches, health, mortality,
    }),
  };
}

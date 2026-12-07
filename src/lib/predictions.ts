import { climateFlags, dayOffset, type Climate } from "./farm-alerts.ts";

type Reading = { date: string; value: number };
type Batch = { bird_count: number; age_weeks: number; health_status: string };
type Health = { disease: string | null; symptoms: string | null; notes: string | null; recovered: boolean };
type Risk = "high" | "watch" | "low" | "unknown";

function dailyTotals(records: Reading[]) {
  const days = new Map<string, number>();
  for (const row of records) {
    if (Number.isFinite(row.value) && row.value >= 0) days.set(row.date, (days.get(row.date) ?? 0) + row.value);
  }
  return days;
}

function average(values: number[]) {
  return values.length >= 3 ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

export function predictFarm(input: {
  date: string;
  eggs: Reading[];
  intake: Reading[];
  climate: Climate[];
  batches: Batch[];
  health: Health[];
  mortality: Reading[];
}) {
  const eggs = dailyTotals(input.eggs);
  const feed = dailyTotals(input.intake);
  const deaths = dailyTotals(input.mortality);
  const recentStart = dayOffset(input.date, -6);
  const previousStart = dayOffset(input.date, -13);
  const inWindow = (date: string, start: string, end: string) => date >= start && date <= end;
  const values = (records: Map<string, number>, start: string, end: string) =>
    [...records].filter(([date]) => inWindow(date, start, end)).map(([, value]) => value);
  const recentEggs = values(eggs, recentStart, input.date);
  const recentFeed = values(feed, recentStart, input.date);
  const eligibleClimate = input.climate.filter(row => row.date === input.date && (row.temperature !== null || row.humidity !== null));
  const climateAlerts = [...new Set(eligibleClimate.flatMap(climateFlags))];
  const eggAverage = average(recentEggs);
  const feedAverage = average(recentFeed);
  const baselineFeed = average(values(feed, previousStart, dayOffset(input.date, -1)));
  const todayFeed = feed.get(input.date) ?? null;
  const lowFeed = todayFeed !== null && baselineFeed !== null && baselineFeed > 0 && todayFeed < baselineFeed * 0.85;
  const stressedDates = new Set(input.climate.filter(row => climateFlags(row).length).map(row => row.date));
  const comparableEggs = [...eggs].filter(([date]) => date >= previousStart && date < input.date && feed.has(date));
  const outputDuringStress = average(comparableEggs.filter(([date]) =>
    stressedDates.has(date) && baselineFeed !== null && baselineFeed > 0 && feed.get(date)! < baselineFeed * 0.85,
  ).map(([, value]) => value));
  const useStressEstimate = lowFeed && climateAlerts.length > 0 && outputDuringStress !== null;
  const eggForecast = useStressEstimate ? outputDuringStress : eggAverage;
  const activeHealth = input.health.filter(row => !row.recovered && !row.notes?.startsWith("[planned] ")
    && !!(row.disease?.trim() || row.symptoms?.trim())).length;
  const affectedBatches = input.batches.filter(batch => /sick|critical|quarantine/i.test(batch.health_status)).length;
  const recentMortality = values(deaths, recentStart, input.date);
  const recentDeaths = recentMortality.reduce((total, value) => total + value, 0);
  const diseaseRisk: Risk = activeHealth || affectedBatches ? "high"
    : climateAlerts.length ? "watch" : eligibleClimate.length && input.batches.length ? "low" : "unknown";
  const mortalityRisk: Risk = recentDeaths > 0 && (climateAlerts.length || affectedBatches) ? "high"
    : recentDeaths > 0 || climateAlerts.length || affectedBatches || lowFeed ? "watch"
    : recentMortality.length && eligibleClimate.length ? "low" : "unknown";
  const weightedAge = input.batches.filter(row => row.age_weeks > 0 && row.bird_count > 0);
  const ageBirds = weightedAge.reduce((sum, row) => sum + row.bird_count, 0);
  return {
    actualEggs: eggs.get(input.date) ?? null, todayFeed, lowFeed, climateAlerts,
    eggDays: recentEggs.length, feedDays: recentFeed.length, eggForecast, feedAverage,
    useStressEstimate, activeHealth, affectedBatches, diseaseRisk, mortalityRisk,
    recentDeaths: recentMortality.length ? recentDeaths : null,
    weightedAge: ageBirds ? weightedAge.reduce((sum, row) => sum + row.age_weeks * row.bird_count, 0) / ageBirds : null,
    nextWeek: Array.from({ length: 7 }, (_, i) => ({
      date: dayOffset(input.date, i + 1), eggs: eggForecast, feed: feedAverage,
    })),
  };
}

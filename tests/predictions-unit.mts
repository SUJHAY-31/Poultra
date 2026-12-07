import assert from "node:assert/strict";
import { predictFarm } from "../src/lib/predictions.ts";

const date = "2026-12-07";
const record = (day: number, value: number) => ({ date: `2026-12-0${day}`, value });
const neutral = { date, eggs: [], intake: [], climate: [], batches: [], health: [], mortality: [] };
const empty = predictFarm(neutral);
assert.equal(empty.eggForecast, null);
assert.equal(empty.feedAverage, null);
assert.equal(empty.diseaseRisk, "unknown");
assert.equal(empty.mortalityRisk, "unknown");
assert.deepEqual(empty.nextWeek.map(day => day.date), [
  "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14",
]);

const healthy = predictFarm({ ...neutral,
  eggs: [record(5, 40), record(5, 10), record(6, 60), record(7, 70)],
  intake: [record(5, 15), record(6, 15), record(7, 0)],
  health: [{ disease: null, symptoms: null, notes: "[planned] Vaccine", recovered: false }],
});
assert.equal(healthy.eggForecast, 60);
assert.equal(healthy.feedAverage, 10);
assert.equal(healthy.todayFeed, 0);
assert.equal(healthy.activeHealth, 0);

const stressed = predictFarm({ ...neutral,
  eggs: [record(1, 100), record(2, 100), record(3, 50), record(4, 40), record(5, 30)],
  intake: [record(1, 100), record(2, 100), record(3, 10), record(4, 10), record(5, 10), record(7, 5)],
  climate: [3, 4, 5, 7].map(day => ({ date: record(day, 0).date, farm: "a", temperature: 38, humidity: 90, source: "Indoor sensor" })),
  batches: [{ bird_count: 100, age_weeks: 30, health_status: "sick" }],
  mortality: [record(7, 2)],
});
assert.equal(stressed.eggForecast, 40);
assert.equal(stressed.useStressEstimate, true);
assert.equal(stressed.diseaseRisk, "high");
assert.equal(stressed.mortalityRisk, "high");
assert.equal(stressed.recentDeaths, 2);
console.log("Prediction tests passed.");

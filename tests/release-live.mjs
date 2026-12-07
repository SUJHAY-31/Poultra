import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

const { VITE_SUPABASE_URL: supabase, VITE_SUPABASE_PUBLISHABLE_KEY: apikey, QA_EMAIL,
  QA_PASSWORD, QA_SITE_URL: site, QA_VOICE_CLIP } = process.env;
if (![supabase, apikey, QA_EMAIL, QA_PASSWORD, site].every(Boolean) || !QA_EMAIL.endsWith("@example.com")) {
  throw new Error("Set the QA environment values and use an isolated account with an example.com address");
}
const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
const run = randomUUID().slice(0, 8);
const ids = {};
const statuses = [];

async function check(name, action) {
  try {
    await action();
    statuses.push(true);
    console.log("PASS", name);
  } catch (error) {
    statuses.push(false);
    console.log("FAIL", name, error.message);
  }
}

async function request(path, { method = "GET", body, authenticated = true } = {}) {
  const res = await fetch(supabase + path, {
    method,
    headers: { apikey, Authorization: `Bearer ${authenticated ? token : apikey}`,
      "Content-Type": "application/json", Prefer: "return=representation,resolution=merge-duplicates" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  return { status: res.status, data: await res.json().catch(() => undefined) };
}
async function ok(path, options) {
  const { status, data } = await request(path, options);
  assert.ok(status >= 200 && status < 300, `${status} ${data?.code ?? ""} ${data?.message ?? ""}`);
  return data;
}

const session = await ok("/auth/v1/token?grant_type=password", {
  method: "POST", body: { email: QA_EMAIL, password: QA_PASSWORD }, authenticated: false,
});
const token = session.access_token;
const owner_id = session.user.id;
assert.equal(session.user.email, QA_EMAIL);
console.log("PASS Password sign-in API for isolated test account");

async function record(table, body, edit) {
  const [created] = await ok(`/rest/v1/${table}`, { method: "POST", body });
  ids[table] = created.id;
  const route = `/rest/v1/${table}?id=eq.${created.id}`;
  const [read] = await ok(route);
  assert.equal(read.id, created.id);
  if (edit) {
    const [edited] = await ok(route, { method: "PATCH", body: edit });
    for (const [key, value] of Object.entries(edit)) assert.equal(String(edited[key]), String(value));
  }
}

await check("Farms create, read and update", () => record("farms", {
  owner_id, name: `QA release ${run}`, capacity: 120, bird_count: 100, breed_type: "Layer",
}, { capacity: 140 }));
const farm_id = ids.farms;
await check("Batches create, read and update", () => record("bird_batches", {
  farm_id, owner_id, batch_code: `QA-${run}`, bird_count: 100, age_weeks: 12,
}, { age_weeks: 13 }));
await check("Feed inventory create, read and update", () => record("feed_records", {
  farm_id, owner_id, feed_type: "QA Layer", quantity_kg: 100, consumed_kg: 10, purchase_date: date,
}, { consumed_kg: 15 }));
await check("Egg production create, read and update", () => record("egg_production", {
  farm_id, owner_id, production_date: date, egg_count: 60, broken_count: 3,
}, { broken_count: 4 }));
await check("Health and vaccination create, read and update", () => record("health_records", {
  farm_id, owner_id, batch_id: ids.bird_batches, record_date: date, vaccination: "QA vaccine", recovered: false,
}, { recovered: true }));
await check("Climate history create and read", () => record("climate_logs", {
  farm_id, temperature: 29, humidity: 70, wind_speed: 3, rainfall: 0, weather_condition: "QA clear",
  latitude: 13.09, longitude: 80.27,
}));
await check("Indoor readings create and read", () => record("environment_readings", {
  farm_id, owner_id, temperature_c: 31, humidity_pct: 72,
}));
await check("Expense create and update", () => record("expenses", {
  farm_id, owner_id, expense_date: date, amount: 100, category: "feed",
}, { amount: 120 }));
await check("Income create and update", () => record("income", {
  farm_id, owner_id, income_date: date, amount: 150, category: "egg_sales",
}, { amount: 180 }));
await check("Settings profile save and read", async () => {
  await ok("/rest/v1/profiles", { method: "POST", body: { id: owner_id, display_name: "Poultra QA" } });
  const [profile] = await ok(`/rest/v1/profiles?id=eq.${owner_id}`);
  assert.equal(profile.display_name, "Poultra QA");
});
await check("Anonymous farm records remain private", async () => {
  assert.ok(farm_id);
  const { status, data } = await request(`/rest/v1/farms?id=eq.${farm_id}`, { authenticated: false });
  if (status === 200) assert.deepEqual(data, []);
  else assert.ok(status === 401 || status === 403);
});
await check("Smart Entry updates, retry idempotency, and canonical feed totals", async () => {
  assert.ok(farm_id && ids.bird_batches);
  const body = { p_farm: farm_id, p_batch: ids.bird_batches, p_date: date,
    p_key: randomUUID(), p_values: { mortality: 2, eggs: 20, feedKg: 8, waterLitres: 14, weightKg: 2.1 } };
  const submit = () => ok("/rest/v1/rpc/commit_smart_entry", { method: "POST", body });
  assert.deepEqual(await submit(), await submit());
  const [farm] = await ok(`/rest/v1/farms?id=eq.${farm_id}`);
  const [batch] = await ok(`/rest/v1/bird_batches?id=eq.${ids.bird_batches}`);
  assert.equal(farm.bird_count, 98);
  assert.equal(batch.bird_count, 98);
  assert.equal(Number(batch.avg_weight_kg), 2.1);
  const eggs = await ok(`/rest/v1/egg_production?farm_id=eq.${farm_id}`);
  assert.equal(eggs.filter(entry => entry.egg_count === 20).length, 1);
  const activity = await ok("/rest/v1/rpc/smart_entry_activity", { method: "POST", body: {} });
  assert.equal(activity.filter(entry => entry.farm_id === farm_id).length, 1);
  const totals = await ok("/rest/v1/rpc/smart_feed_totals", { method: "POST", body: { p_start: date, p_end: date } });
  assert.equal(Number(totals.find(entry => entry.farm_id === farm_id)?.kilograms), 8);
});
await check("Climate rows remain private to anonymous requests", async () => {
  assert.ok(ids.climate_logs);
  const { status, data } = await request(`/rest/v1/climate_logs?id=eq.${ids.climate_logs}`, { authenticated: false });
  if (status === 200) assert.deepEqual(data, []);
  else assert.ok(status === 401 || status === 403);
});
await check("Finance deletion removes the two test records", async () => {
  for (const table of ["expenses", "income"]) {
    assert.ok(ids[table]);
    const path = `/rest/v1/${table}?id=eq.${ids[table]}`;
    await ok(path, { method: "DELETE" });
    assert.deepEqual(await ok(path), []);
  }
});
await check("Hosted voice transcription", async () => {
  const without = await fetch(site + "/api/voice-entry", { method: "POST" });
  assert.equal(without.status, 401);
  assert.ok(QA_VOICE_CLIP, "Set QA_VOICE_CLIP to a synthetic WAV fixture");
  const body = readFileSync(QA_VOICE_CLIP);
  const response = await fetch(site + "/api/voice-entry", {
    method: "POST", headers: { "Content-Type": "audio/wav", Authorization: `Bearer ${token}` },
    body, signal: AbortSignal.timeout(45000),
  });
  const data = await response.json();
  assert.equal(response.status, 200, data.code ?? "transcription response");
  assert.match(data.transcript, /feed/i);
});
console.log(`${statuses.filter(Boolean).length}/${statuses.length} checks passed after sign-in`);
process.exitCode = statuses.includes(false) ? 1 : 0;

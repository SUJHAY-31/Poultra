import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { intakePrefix, readFeedIntake } from "@/lib/feed-intake";
import { smartEntryEnabled } from "@/lib/smart-entry";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";
import { formatLocalDate, useDateFilter } from "@/lib/date-filter-context";
import { climateFlags, compare, dayOffset, outlook, planned, type Climate, type Daily } from "@/lib/farm-alerts";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/alerts")({
  head: () => ({ meta: [{ title: "Alerts — POULTRA" }] }),
  component: AlertsPage,
});

type Farm = { id: string; name: string };
type Alert = { title: string; farm: string; date: string; detail: string; source: string };
type ClimateLog = { farm_id: string; created_at: string; temperature: number | null; humidity: number | null; weather_condition: string | null };
type ClimateResult = { data: ClimateLog[] | null; error: unknown };
type ClimateQuery = {
  select(columns: string): { in(column: string, values: string[]): { gte(column: string, value: string): { lt(column: string, value: string): {
    order(column: string): { order(column: string): { range(from: number, to: number): PromiseLike<ClimateResult> } };
  } } } };
};
const fmt = (value: number) => value.toLocaleString(undefined, { maximumFractionDigits: 1 });
async function fetchAlerts(userId: string, selected: string, start: string, end: string, today: string) {
  const warnings: string[] = [];
  async function read<T>(label: string, makePage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
    try {
      const records: T[] = [];
      for (let from = 0; ; from += 500) {
        const { data, error } = await makePage(from, from + 499);
        if (error || !data) throw new Error(label);
        records.push(...data);
        if (data.length < 500) return records;
      }
    } catch { warnings.push(label); return []; }
  }
  const allFarms = await read("farms", (from, to) => supabase.from("farms").select("id, name").order("id").range(from, to));
  const farms = allFarms.filter(f => selected === "All Farms" || selected === f.id || selected === f.name);
  const ids = farms.map(f => f.id);
  const first = dayOffset(start, -7);
  const last = end < today ? end : today;
  const minTime = new Date(first + "T00:00:00").toISOString();
  const maxTime = new Date(dayOffset(last, 1) + "T00:00:00").toISOString();
  const recorded: Alert[] = [], predictions: Alert[] = [];
  if (!ids.length) return { recorded, predictions, warnings, farms, eligible: 0 };
  const [lots, eggs, health, sensors, weather] = await Promise.all([
    read("feed stock", (a,b) => supabase.from("feed_records").select("farm_id, quantity_kg, consumed_kg").in("farm_id", ids).lte("purchase_date", today).order("id").range(a,b)),
    read("egg production", (a,b) => supabase.from("egg_production").select("farm_id, production_date, egg_count").in("farm_id", ids).gte("production_date", first).lte("production_date", last).order("id").range(a,b)),
    read("health records", (a,b) => supabase.from("health_records").select("*").in("farm_id", ids).gte("record_date", start).lte("record_date", end).order("id").range(a,b)),
    read("indoor climate", (a,b) => supabase.from("environment_readings").select("farm_id, recorded_at, temperature_c, humidity_pct").in("farm_id", ids).gte("recorded_at", minTime).lt("recorded_at", maxTime).order("id").range(a,b)),
    read<ClimateLog>("climate logs", (a,b) => (supabase.from("climate_logs" as never) as unknown as ClimateQuery).select("farm_id, created_at, temperature, humidity, weather_condition").in("farm_id", ids).gte("created_at", minTime).lt("created_at", maxTime).order("created_at").order("id").range(a,b)),
  ]);
  const climate: Climate[] = [
    ...sensors.map(row => ({ farm: row.farm_id, date: formatLocalDate(new Date(row.recorded_at)), temperature: row.temperature_c, humidity: row.humidity_pct, source: "Indoor sensor" })),
    ...weather.map(row => ({ farm: row.farm_id, date: formatLocalDate(new Date(row.created_at)), temperature: row.temperature, humidity: row.humidity, source: row.weather_condition === "Manual Override Log" ? "Manual climate log" : "Outdoor weather log" })),
  ];
  const production: Daily[] = eggs.map(row => ({ farm: row.farm_id, date: row.production_date, value: row.egg_count }));
  const dbEggDays = new Set(production.map(row => row.farm + ":" + row.date));
  const canonical = smartEntryEnabled ? await supabase.rpc("smart_feed_totals", { p_start: first, p_end: last }) : null;
  if (canonical?.error) warnings.push("Smart Entry feed totals");
  const intake: Daily[] = (canonical?.data ?? []).filter(row => ids.includes(row.farm_id))
    .map(row => ({ farm: row.farm_id, date: row.operational_date, value: Number(row.kilograms) }));
  const canonicalKeys = new Set(intake.map(row => row.farm + ":" + row.date));
  const intakeSources = new Map(intake.map(row => [row.farm + ":" + row.date, "Smart Entry"]));
  const dates = new Set<string>([today]);
  const prefix = "poultra_register_" + userId + "_";
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    const date = key?.split(":").at(-1);
    if (key?.startsWith(prefix)) dates.add(key.slice(prefix.length));
    if (key?.startsWith(intakePrefix(userId)) && date) dates.add(date);
  }
  for (const date of dates) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < first || date > last) continue;
    let rows: { shedName?: string; feedConsumed?: number; eggProduction?: number }[] = [];
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(prefix + date) ?? "[]");
      if (Array.isArray(saved)) rows = saved;
    } catch { /* Skip an unreadable local register. */ }
    for (const farm of farms) {
      const name = farm.name.trim().toLowerCase();
      const matches = allFarms.filter(item => item.name.trim().toLowerCase() === name);
      const entries = matches.length === 1 ? rows.filter(row => row && row.shedName?.trim().toLowerCase() === name) : [];
      const direct = readFeedIntake(userId, farm.id, date);
      const key = farm.id + ":" + date;
      if (!canonicalKeys.has(key) && direct !== null) {
        intake.push({ farm: farm.id, date, value: direct });
        intakeSources.set(key, "Feed · Daily intake");
      } else if (!canonicalKeys.has(key)) for (const row of entries) {
        if (typeof row.feedConsumed === "number") {
          intake.push({ farm: farm.id, date, value: row.feedConsumed });
          intakeSources.set(key, "Operations Register");
        }
      }
      if (!dbEggDays.has(key)) for (const row of entries) {
        if (typeof row.eggProduction === "number") production.push({ farm: farm.id, date, value: row.eggProduction });
      }
    }
  }
  const todayVisible = today >= start && today <= end;
  let eligible = 0;
  for (const farm of farms) {
    const add = (title: string, date: string, source: string, detail: string) => recorded.push({ title, farm: farm.name, date, source, detail });
    const stock = lots.filter(row => row.farm_id === farm.id);
    const purchased = stock.reduce((sum, row) => sum + row.quantity_kg, 0);
    const remaining = stock.reduce((sum, row) => sum + row.quantity_kg - row.consumed_kg, 0);
    if (todayVisible && purchased > 0 && remaining <= purchased * 0.15) {
      add("Low feed stock", today, "Feed inventory", fmt(remaining) + " kg net remaining across recorded purchases. Alert threshold is 15% of recorded purchases.");
    }
    const days = new Set([...intake, ...production].filter(row => row.farm === farm.id && row.date >= start && row.date <= last).map(row => row.date));
    for (const date of days) {
      const key = farm.id + ":" + date;
      for (const [rows, title, unit, source] of [
        [intake, "Low recorded feed intake", "kg", intakeSources.get(key) ?? "Feed · Daily intake"],
        [production, "Low recorded egg production", "eggs", dbEggDays.has(key) ? "Egg Production" : "Operations Register"],
      ] as const) {
        const result = compare(rows, farm.id, date);
        if (result?.low) add(title, date, source, fmt(result.actual) + " " + unit + " logged versus " + fmt(result.average) + " " + unit + " average across " + result.days + " prior recorded days. Incomplete daily logs can affect this comparison.");
      }
    }
    const readings = climate.filter(row => row.farm === farm.id);
    const groups = new Map<string, Set<string>>();
    for (const row of readings) {
      const flags = climateFlags(row);
      if (row.date < start || row.date > last || !flags.length) continue;
      const key = row.date + "|" + row.source;
      const group = groups.get(key) ?? new Set<string>();
      flags.forEach(flag => group.add(flag));
      groups.set(key, group);
    }
    for (const [key, flags] of groups) {
      const [date, source] = key.split("|");
      add("Climate outside watch range", date, source, [...flags].slice(0,6).join(", ") + " recorded. Watch ranges are 18–35°C and 40–85% humidity.");
    }
    for (const row of health) {
      if (row.farm_id !== farm.id) continue;
      const vaccine = row.vaccination?.trim();
      if (vaccine?.startsWith(planned)) {
        add(row.record_date === today ? "Vaccination due today" : row.record_date < today ? "Planned vaccination date passed" : "Vaccination scheduled", row.record_date, "Health Records", vaccine.slice(planned.length));
      } else if (vaccine && row.record_date <= today) add("Vaccination recorded", row.record_date, "Health Records", vaccine);
      if (row.record_date > today) continue;
      const mortality = "mortality" in row ? Number(row.mortality) : 0;
      const sick = "sick_birds" in row ? Number(row.sick_birds) : 0;
      if (mortality > 0 || sick > 0) add("Bird health observation", row.record_date, "Health Records", (mortality > 0 ? mortality : 0) + " deaths · " + (sick > 0 ? sick : 0) + " sick birds recorded.");
      else if (!row.recovered && (row.disease || row.symptoms)) add("Open health record", row.record_date, "Health Records", [row.disease,row.symptoms].filter(Boolean).join(" · "));
    }
    if (!todayVisible) continue;
    const feed = compare(intake, farm.id, today);
    const current = readings.filter(row => row.date === today && (row.temperature !== null || row.humidity !== null));
    if (feed && current.length) eligible++;
    const risk = outlook(feed, current);
    if (risk) predictions.push({ farm: farm.name, date: dayOffset(today,1), source: "Rule-based outlook", title: "Risk of lower egg production",
      detail: "If conditions persist, egg production could be lower tomorrow. Today's intake: " + fmt(risk.intake.actual) + " kg versus " + fmt(risk.intake.average) + " kg average. Recorded signals: " + risk.signals.slice(0,4).join("; ") + ". Outdoor weather describes conditions near the farm." });
  }
  return { recorded: recorded.sort((a,b) => b.date.localeCompare(a.date)), predictions, warnings, farms, eligible };
}

function AlertList({ entries, empty }: { entries: Alert[]; empty: string }) {
  if (!entries.length) return <p className="p-4 text-sm text-muted-foreground">{empty}</p>;
  return <ul className="divide-y divide-border">{entries.map((alert, index) =>
    <li key={[alert.farm, alert.date, alert.title, index].join(":")} className="p-4">
      <h3 className="font-medium">{alert.title}</h3>
      <p className="text-sm">{alert.detail}</p>
      <p className="mt-1 text-xs text-muted-foreground">{alert.farm} · {alert.date} · {alert.source}</p>
    </li>)}</ul>;
}

function AlertsPage() {
  const { user } = useAuth();
  const { rangeType, startDate, endDate, selectedFarm, setFilter } = useDateFilter();
  const today = formatLocalDate(new Date());
  const start = rangeType === "Today" ? today : startDate;
  const end = rangeType === "Today" ? today : endDate;
  const query = useQuery({
    queryKey: ["alerts", user?.id, selectedFarm, start, end, today],
    enabled: Boolean(user?.id),
    queryFn: () => fetchAlerts(user!.id, selectedFarm, start, end, today),
    refetchInterval: 60_000,
  });
  const data = query.data;
  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="font-display text-3xl font-semibold">Alerts</h1><p className="text-sm text-muted-foreground">{selectedFarm} · {start === end ? start : start + " to " + end}</p></div>
      <div className="flex gap-2">
        {rangeType !== "Today" && <Button variant="outline" onClick={() => setFilter({ rangeType: "Today" })}>Today</Button>}
        <Button variant="outline" onClick={() => query.refetch()} disabled={query.isFetching}>Refresh</Button>
      </div>
    </header>
    {query.isLoading && <p role="status">Loading farm records…</p>}
    {query.isError && <p role="alert">Alerts could not load. Refresh to retry.</p>}
    {!!data?.warnings.length && <p role="alert">Some records could not load ({data.warnings.join(", ")}). Alerts may be incomplete.</p>}
    {data && <>
      <div className="grid gap-5 xl:grid-cols-2">
        <section className="min-w-0 rounded-2xl border bg-card">
          <h2 className="border-b p-4 font-semibold">Recorded alerts and reminders</h2>
          <AlertList entries={data.recorded} empty={data.farms.length ? "No issues matched the available records in this period." : "No matching farms. Add a farm or change the farm filter."} />
          <nav className="flex flex-wrap gap-3 border-t p-4 text-sm" aria-label="Record sources">
            <Link className="underline" to="/feed">Feed stock</Link><Link className="underline" to="/register">Operations Register</Link>
            <Link className="underline" to="/climate">Climate</Link><Link className="underline" to="/eggs">Egg Production</Link><Link className="underline" to="/health">Health Records</Link>
          </nav>
        </section>
        <section className="min-w-0 rounded-2xl border bg-card">
          <h2 className="border-b p-4 font-semibold">Tomorrow's production outlook</h2>
          <AlertList entries={data.predictions} empty={today < start || today > end ? "Select Today to see the current outlook." : data.eligible ? "Available records did not trigger the combined low-intake and climate rule." : "Record today’s climate and enter intake in Feed for the same farm. The outlook also needs three prior intake days within the last seven."} />
          <p className="border-t p-4 text-sm text-muted-foreground">The outlook is a conditional estimate. Check that your daily logs are complete before acting.</p>
        </section>
      </div>
      <p className="text-sm text-muted-foreground">Manage daily intake in {smartEntryEnabled ? <Link className="underline" to="/smart-entry">Smart Entry</Link> : <Link className="underline" to="/feed" hash="daily-intake">Feed → Daily feed intake</Link>}.</p>
    </>}
  </div>;
}

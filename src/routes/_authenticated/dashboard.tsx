import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, AlertTriangle, ArrowUpRight, Bell, Bird, ClipboardList, Droplets, Egg, Plus, Thermometer, TrendingUp, Wheat } from "lucide-react";
import { AreaChart, Area, BarChart, Bar, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/stat-card";
import { useDateFilter, type DateRangeType } from "@/lib/date-filter-context";
import { useAuth } from "@/lib/auth-context";
import { smartEntryEnabled } from "@/lib/smart-entry";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — POULTRA" }] }),
  component: Dashboard,
});
type RecordedClimate = { temperature_c: number | null; humidity_pct: number | null; recorded_at: string; source: string };
type ClimateLogQuery = PromiseLike<{ data: { temperature: number | null; humidity: number | null; created_at: string; weather_condition: string | null }[] | null }> & {
  select(columns: string): ClimateLogQuery;
  order(column: string, options: { ascending: boolean }): ClimateLogQuery;
  limit(count: number): ClimateLogQuery;
  eq(column: string, value: string): ClimateLogQuery;
};

const ranges = ["Today", "Yesterday", "Last 7 Days", "Last 30 Days", "Custom Range"] as const;
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const dateLabel = (value: string) => new Date(value + "T12:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

function Dashboard() {
  const { user } = useAuth();
  const { startDate, endDate, selectedFarm: sharedFarm, rangeType, setFilter } = useDateFilter();
  const [farmFilter, setFarmFilter] = useState<string>();
  const selectedFarm = farmFilter ?? sharedFarm;
  const farms = useQuery({
    enabled: !!user,
    queryKey: ["overview-farms", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("farms").select("id, name, bird_count").order("name");
      if (error) throw error;
      return data;
    },
  });
  const farm = farms.data?.find(item => item.id === selectedFarm || item.name === selectedFarm);
  const invalidFarm = !!farms.data && selectedFarm !== "All Farms" && !farm;
  const data = useQuery({
    enabled: !!farms.data && !invalidFarm && startDate <= endDate,
    queryKey: ["dashboard", user?.id, farm?.id, startDate, endDate],
    queryFn: async () => {
      let batches = supabase.from("bird_batches").select("bird_count, health_status");
      let eggs = supabase.from("egg_production").select("production_date, egg_count").gte("production_date", startDate).lte("production_date", endDate).order("production_date");
      let feed = supabase.from("feed_records").select("quantity_kg, consumed_kg").lte("purchase_date", endDate);
      let health = supabase.from("health_records").select("id").eq("recovered", false).gte("record_date", startDate).lte("record_date", endDate);
      let climate = supabase.from("environment_readings").select("temperature_c, humidity_pct, recorded_at").order("recorded_at", { ascending: false }).limit(96);
      if (farm) {
        batches = batches.eq("farm_id", farm.id);
        eggs = eggs.eq("farm_id", farm.id);
        feed = feed.eq("farm_id", farm.id);
        health = health.eq("farm_id", farm.id);
        climate = climate.eq("farm_id", farm.id);
      }
      const [batch, egg, stock, cases, sensor] = await Promise.all([batches, eggs, feed, health, climate]);
      if (batch.error || egg.error || stock.error || cases.error || sensor.error) throw new Error("Could not load dashboard records.");
      let latest: RecordedClimate | undefined;
      if (sensor.data[0]) latest = { ...sensor.data[0], source: "Indoor sensor reading" };
      if (!latest) {
        let logs = (supabase.from("climate_logs" as never) as unknown as ClimateLogQuery)
          .select("temperature, humidity, created_at, weather_condition").order("created_at", { ascending: false }).limit(1);
        if (farm) logs = logs.eq("farm_id", farm.id);
        const reading = (await logs).data?.[0];
        if (reading) latest = { temperature_c: reading.temperature, humidity_pct: reading.humidity, recorded_at: reading.created_at,
          source: reading.weather_condition === "Manual Override Log" ? "Manual climate log" : "Outdoor weather log" };
      }
      return { batches: batch.data, eggs: egg.data, stock: stock.data, cases: cases.data, sensor: latest, climateHistory: sensor.data };
    },
  });
  const records = data.data;
  const totals = new Map<string, number>();
  for (const row of records?.eggs ?? []) totals.set(row.production_date, (totals.get(row.production_date) ?? 0) + row.egg_count);
  const chart = [...totals].map(([date, eggs]) => ({ day: dateLabel(date), eggs }));
  const eggCount = chart.reduce((sum, row) => sum + row.eggs, 0);
  const flock = (farm ? [farm] : farms.data ?? []).reduce((sum, row) => sum + (row.bird_count ?? 0), 0);
  const healthy = records?.batches.filter(row => row.health_status === "healthy").reduce((sum, row) => sum + (row.bird_count ?? 0), 0) ?? 0;
  const atRisk = records?.batches.filter(row => row.health_status !== "healthy").reduce((sum, row) => sum + (row.bird_count ?? 0), 0) ?? 0;
  const stock = records?.stock.reduce((sum, row) => sum + Number(row.quantity_kg) - Number(row.consumed_kg), 0) ?? 0;
  const sensor = records?.sensor;
  const recentClimate = (records?.climateHistory ?? []).filter(reading =>
    reading.temperature_c != null && Date.parse(reading.recorded_at) >= Date.now() - 86400000)
    .reverse().map(reading => ({
      time: new Date(reading.recorded_at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }),
      temperature: reading.temperature_c,
    }));
  const busy = farms.isPending || (data.isPending && !invalidFarm && !farms.isError && startDate <= endDate);

  return <div className="space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-3xl font-semibold">Dashboard</h1>
        <p className="text-sm text-muted-foreground">Real-time view of your farms and flock.</p>
      </div>
      <Button asChild><Link to={smartEntryEnabled ? "/smart-entry" : "/register"}><Plus size={16} /> {smartEntryEnabled ? "Smart Entry" : "Operations Register"}</Link></Button>
    </header>

    <section aria-label="Dashboard filters" className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-3 shadow-card sm:px-4">
      <label className="grid min-w-[135px] flex-1 gap-1 text-xs font-semibold text-muted-foreground sm:flex-none">
        Farm<select className="overview-select" value={farm?.id ?? (invalidFarm ? "" : "All Farms")} onChange={event => setFarmFilter(event.target.value)}>
          {invalidFarm && <option value="">Choose a farm</option>}
          <option value="All Farms">All farms</option>
          {farms.data?.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      <label className="grid min-w-[135px] flex-1 gap-1 text-xs font-semibold text-muted-foreground sm:flex-none">
        Period<select className="overview-select" value={rangeType} onChange={event => setFilter({ rangeType: event.target.value as DateRangeType })}>
          {!ranges.some(range => range === rangeType) && <option value={rangeType}>{rangeType}</option>}
          {ranges.map(range => <option key={range}>{range}</option>)}
        </select>
      </label>
      {rangeType === "Custom Range" && <>
        <label className="grid gap-1 text-xs font-semibold text-muted-foreground">From<input className="overview-select" type="date" value={startDate} max={endDate} onChange={event => { if (event.target.value) setFilter({ startDate: event.target.value }); }} /></label>
        <label className="grid gap-1 text-xs font-semibold text-muted-foreground">To<input className="overview-select" type="date" value={endDate} min={startDate} onChange={event => { if (event.target.value) setFilter({ endDate: event.target.value }); }} /></label>
      </>}
      <p className="mb-2 ml-auto text-xs tabular-nums text-muted-foreground">{dateLabel(startDate)}{startDate !== endDate && " – " + dateLabel(endDate)}</p>
    </section>

    {(data.isError || farms.isError) && <div className="rounded-2xl border border-destructive/30 bg-card p-4 text-sm" role="alert">
      Could not load dashboard records. <button type="button" className="font-semibold text-primary underline" onClick={() => { if (farms.isError) void farms.refetch(); else void data.refetch(); }}>Retry</button>
    </div>}
    {invalidFarm && <p className="rounded-2xl border bg-card p-4 text-sm">Select an available farm to view its records.</p>}
    {busy && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" role="status" aria-label="Loading dashboard">
      {[0,1,2,3,4,5,6,7].map(item => <div key={item} className="h-28 animate-pulse rounded-2xl border bg-muted" />)}
    </div>}
    {records && <>
      <section aria-label="Key farm metrics" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Bird} label="Total Birds" value={number.format(flock)} hint={farm ? farm.name : number.format(farms.data?.length ?? 0) + " registered farms"} delay={0.02} />
        <StatCard icon={Activity} label="Healthy Birds" value={records.batches.length ? number.format(healthy) : "—"} hint={records.batches.length ? undefined : "No batch records"} tone="success" delay={0.04} />
        <StatCard icon={AlertTriangle} label="Sick / At-risk" value={records.batches.length ? number.format(atRisk) : "—"} tone={atRisk > 0 ? "warning" : "default"} delay={0.06} />
        <StatCard icon={Wheat} label="Feed Available" value={records.stock.length ? number.format(stock) + " kg" : "—"} hint={records.stock.length ? "From recorded stock" : "No feed records"} delay={0.08} />
        <StatCard icon={Egg} label="Eggs Collected" value={chart.length ? number.format(eggCount) : "—"} hint={chart.length ? "Selected period" : "No production records"} tone="success" delay={0.10} />
        <StatCard icon={TrendingUp} label="Avg Eggs / Recorded Day" value={chart.length ? number.format(eggCount / chart.length) : "—"} delay={0.12} />
        <StatCard icon={Thermometer} label="Temperature" value={sensor?.temperature_c == null ? "—" : number.format(sensor.temperature_c) + " °C"} hint={sensor?.source} delay={0.14} />
        <StatCard icon={Droplets} label="Humidity" value={sensor?.humidity_pct == null ? "—" : number.format(sensor.humidity_pct) + "%"} hint={sensor?.source} delay={0.16} />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="min-w-0 rounded-2xl border bg-card p-4 shadow-card sm:p-6">
          <div className="mb-5 flex flex-wrap items-start justify-between gap-2">
            <div><h2 className="font-display text-xl font-semibold">Egg production trends</h2><p className="text-sm text-muted-foreground">Recorded daily totals</p></div>
            <Link className="overview-link" to="/eggs">View production <ArrowUpRight size={15} /></Link>
          </div>
          {chart.length > 0 ? <div className="h-56 min-w-0 overflow-hidden" role="img" aria-label={"Recorded egg production totaled " + number.format(eggCount)}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chart} margin={{ top: 8, right: 12, left: -22, bottom: 2 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 5" />
                <XAxis dataKey="day" axisLine={false} tickLine={false} fontSize={11} stroke="var(--muted-foreground)" minTickGap={24} />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} fontSize={11} stroke="var(--muted-foreground)" />
                <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid var(--border)", background: "var(--card)", color: "var(--foreground)" }} />
                <Area type="monotone" name="Eggs" dataKey="eggs" stroke="var(--primary)" strokeWidth={2.5} fill="var(--accent)" dot={chart.length === 1} />
              </AreaChart>
            </ResponsiveContainer>
          </div> : <div className="overview-empty"><Egg size={24} /><p>No egg production records for this period.</p></div>}
        </section>
        <section className="min-w-0 rounded-2xl border bg-card p-5 shadow-card">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
            <div><h2 className="font-display text-lg font-semibold">24-hour climate</h2><p className="text-xs text-muted-foreground">Recorded indoor temperature (°C)</p></div>
            <Link className="overview-link" to="/climate">View full climate <ArrowUpRight size={15} /></Link>
          </div>
          {recentClimate.length ? <div className="h-56 min-w-0 overflow-hidden" role="img" aria-label="Recorded temperature over the last 24 hours">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={recentClimate} margin={{ top: 8, right: 12, left: -18, bottom: 2 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
                <XAxis dataKey="time" fontSize={11} minTickGap={26} />
                <YAxis fontSize={11} />
                <Tooltip contentStyle={{ borderRadius: 12, background: "var(--card)" }} />
                <Bar dataKey="temperature" maxBarSize={32} name="Temperature (°C)" fill="var(--success)" radius={[3,3,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </div> : <div className="overview-empty"><Thermometer size={24} /><p>No indoor sensor readings in the last 24 hours.</p></div>}
        </section>
      </div>
      <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
        <section className="rounded-2xl border bg-card p-5 shadow-card">
          <h2 className="font-display font-semibold">Zone Status</h2>
          <p className="mt-2 text-sm text-muted-foreground">{sensor ? sensor.source + " · " + new Date(sensor.recorded_at).toLocaleString() : "No climate readings available."}</p>
          <Link className="overview-link" to="/climate">Climate details <ArrowUpRight size={14} /></Link>
        </section>
        <section className="rounded-2xl border bg-card p-5 shadow-card">
          <h2 className="font-display font-semibold">Feed Inventory</h2>
          <p className="mt-2 text-sm text-muted-foreground">{records.stock.length ? number.format(stock) + " kg available" : "No feed records in this view."}</p>
          <Link className="overview-link" to="/feed">Manage feed <ArrowUpRight size={14} /></Link>
        </section>
        <section className="rounded-2xl border bg-card p-5 shadow-card">
          <h2 className="font-display font-semibold">Predictive Analytics</h2>
          <p className="mt-2 text-sm text-muted-foreground">Review the production outlook from feed and climate records.</p>
          <Link className="overview-link" to="/predictions">Production outlook <ArrowUpRight size={14} /></Link>
        </section>
        <section className="rounded-2xl border bg-card p-5 shadow-card">
          <h2 className="flex items-center gap-2 font-display font-semibold"><Bell size={16} />Live Alerts</h2>
          <p className="mt-2 text-sm text-muted-foreground">{number.format(records.cases.length)} open health records in this period</p>
          <Link className="overview-link" to="/alerts">All alerts <ArrowUpRight size={14} /></Link>
        </section>
      </div>
    </>}
  </div>;
}

import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Bird, Activity, Egg, Wheat, Thermometer, Droplets, AlertTriangle, TrendingUp, Bell, ArrowRight } from "lucide-react";
import { AreaChart, Area, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar } from "recharts";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { StatCard } from "@/components/stat-card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useDateFilter, formatLocalDate } from "@/lib/date-filter-context";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — PoultryOps" }] }),
  component: Dashboard,
});

// We will dynamically generate alerts and feed silo data from our queries
// Predictive analytics and COOP_TEMPS mock constants removed

function alertDot(level: string) {
  if (level === "alert") return "bg-destructive";
  if (level === "warn")  return "bg-warning";
  return "bg-success";
}
function alertBadge(level: string) {
  if (level === "alert") return "destructive" as const;
  if (level === "warn")  return "secondary"   as const;
  return "default" as const;
}
function alertLabel(level: string) {
  if (level === "alert") return "ALERT";
  if (level === "warn")  return "WATCH";
  return "RESOLVED";
}

function siloBg(tone: "ok" | "mid" | "low") {
  if (tone === "ok")  return "bg-success";
  if (tone === "mid") return "bg-warning";
  return "bg-destructive";
}
function siloText(tone: "ok" | "mid" | "low") {
  if (tone === "ok")  return "text-success";
  if (tone === "mid") return "text-warning";
  return "text-destructive";
}

function predBadge(tone: "success" | "warning" | "danger" | "default") {
  if (tone === "success") return "default"     as const;
  if (tone === "danger")  return "destructive" as const;
  return "secondary" as const;
}

function Dashboard() {
  const { startDate, endDate, selectedFarm } = useDateFilter();
  const isSingleDay = startDate === endDate;

  const { data, isLoading } = useQuery({
    queryKey: ["dashboard", startDate, endDate, selectedFarm],
    queryFn: async () => {
      // Build queries with date filters
      let farmsQuery = supabase.from("farms").select("bird_count, capacity");
      let batchesQuery = supabase.from("bird_batches").select("bird_count, health_status");
      let eggsQuery = supabase.from("egg_production").select("production_date, egg_count").order("production_date", { ascending: false });
      let feedQuery = supabase.from("feed_records").select("quantity_kg, consumed_kg, purchase_date");
      let healthQuery = supabase.from("health_records").select("recovered, record_date").eq("recovered", false);
      let envQuery = supabase.from("environment_readings").select("temperature_c, humidity_pct, recorded_at").order("recorded_at", { ascending: false }).limit(1);

      if (startDate && endDate) {
        eggsQuery = eggsQuery.gte("production_date", startDate).lte("production_date", endDate);
        feedQuery = feedQuery.gte("purchase_date", startDate).lte("purchase_date", endDate);
        healthQuery = healthQuery.gte("record_date", startDate).lte("record_date", endDate);
        // Note: env readings are generally real-time so we fetch last reading, but can filter if needed
      }

      let climateLogRes: { data: any[] | null } = { data: null };
      try {
        const { data, error } = await supabase.from("climate_logs").select("temperature, humidity, created_at").order("created_at", { ascending: false }).limit(1);
        if (!error && data) {
          climateLogRes.data = data;
        }
      } catch (err) {
        console.warn("Failed to fetch climate_logs inside dashboard:", err);
      }

      const [farms, batches, eggs, feed, health, env] = await Promise.all([
        farmsQuery,
        batchesQuery,
        eggsQuery,
        feedQuery,
        healthQuery,
        envQuery
      ]);

      let latestClimate: { temperature_c: number | null; humidity_pct: number | null; recorded_at: string | null } = {
        temperature_c: null,
        humidity_pct: null,
        recorded_at: null
      };

      if (climateLogRes.data && climateLogRes.data.length > 0) {
        const cLog = climateLogRes.data[0];
        latestClimate = {
          temperature_c: cLog.temperature,
          humidity_pct: cLog.humidity,
          recorded_at: cLog.created_at
        };
      } else if (env.data && env.data.length > 0) {
        const eRead = env.data[0];
        latestClimate = {
          temperature_c: eRead.temperature_c,
          humidity_pct: eRead.humidity_pct,
          recorded_at: eRead.recorded_at
        };
      }

      return {
        farms: farms.data ?? [],
        batches: batches.data ?? [],
        eggs: eggs.data ?? [],
        feed: feed.data ?? [],
        sickRecords: health.data ?? [],
        env: latestClimate
      };
    },
  });

  const totalBirds   = data?.farms.reduce((s, f) => s + (f.bird_count ?? 0), 0) ?? 0;
  const healthyBirds = data?.batches.filter((b) => b.health_status === "healthy").reduce((s, b) => s + (b.bird_count ?? 0), 0) ?? 0;
  const sickBirds    = data?.batches.filter((b) => b.health_status !== "healthy").reduce((s, b) => s + (b.bird_count ?? 0), 0) ?? 0;
  
  // Calculate feed available
  let feedAvail = data?.feed.reduce((s, f) => s + Number(f.quantity_kg ?? 0) - Number(f.consumed_kg ?? 0), 0) ?? 0;

  // Calculate egg statistics based on filtered data
  const totalEggs = data?.eggs.reduce((s, e) => s + e.egg_count, 0) ?? 0;
  const eggsCount = data?.eggs.length ?? 0;
  const avgEggs = eggsCount > 0 ? totalEggs / eggsCount : 0;
  const mortality = totalBirds > 0 ? ((sickBirds / totalBirds) * 100).toFixed(1) : "0";

  // Build dynamic chart points for egg production
  const start = new Date(startDate);
  const end = new Date(endDate);
  const diffDays = Math.ceil(Math.abs(end.getTime() - start.getTime()) / (86400000)) + 1;
  
  const chartData = [];
  const curr = new Date(start);
  const step = Math.max(1, Math.ceil(diffDays / 15)); // max 15 points on chart

  while (curr <= end) {
    const key = formatLocalDate(curr);
    
    // Find count in query data
    let c = data?.eggs.filter((e) => e.production_date === key).reduce((s, e) => s + e.egg_count, 0) ?? 0;

    chartData.push({
      day: curr.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      eggs: c
    });
    
    curr.setDate(curr.getDate() + step);
  }

  // Simulated 24-hr climate for the summary chart (removed mock data)
  const climateChart: any[] = [];

  return (
    <div className="space-y-6">
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex justify-between items-center">
        <div>
          <h1 className="font-display text-3xl font-semibold">Dashboard</h1>
          <p className="text-sm text-muted-foreground">Real-time view of your farms and flock.</p>
        </div>
        <div className="text-xs bg-muted border border-border px-3 py-1 rounded font-mono text-muted-foreground">
          Global filter: {startDate} to {endDate}
        </div>
      </motion.div>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-muted" />)}
        </div>
      ) : (
        <>
          {/* KPI row */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <StatCard icon={Bird}          label="Total Birds"        value={totalBirds.toLocaleString()}                                   tone="default"  delay={0.02} />
            <StatCard icon={Activity}      label="Healthy Birds"      value={healthyBirds.toLocaleString()}                                tone="success"  delay={0.04} />
            <StatCard icon={AlertTriangle} label="Sick / At-risk"     value={sickBirds.toLocaleString()}                                         tone="warning"  delay={0.06} />
            <StatCard icon={Wheat}         label="Feed Available"     value={`${feedAvail.toFixed(0)} kg`}                                             tone="default"  delay={0.08} />
            <StatCard icon={Egg}           label={isSingleDay ? "Eggs Today" : "Total Eggs Collected"} value={totalEggs.toLocaleString()} tone="success"  delay={0.10} />
            <StatCard icon={TrendingUp}    label={isSingleDay ? "Eggs This Month" : "Avg Eggs / Day"}  value={Math.round(avgEggs).toLocaleString()}                                 tone="default"  delay={0.12} />
            <StatCard icon={Thermometer}   label="Temperature"        value={data?.env?.temperature_c != null ? `${data.env.temperature_c}°C` : "N/A"} hint={tempStatus(data?.env?.temperature_c ?? null)} tone={tempTone(data?.env?.temperature_c ?? null)} delay={0.14} />
            <StatCard icon={Droplets}      label="Humidity"           value={data?.env?.humidity_pct  != null ? `${data.env.humidity_pct}%`  : "N/A"} hint={`Mortality ${mortality}%`} tone="default" delay={0.16} />
          </div>

          {/* Charts row */}
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Egg production chart */}
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="rounded-2xl border border-border bg-card p-5 shadow-card">
              <div className="mb-4">
                <h2 className="font-display text-lg font-semibold">Egg production trends</h2>
                <p className="text-xs text-muted-foreground">Daily egg counts filtered for the selected timeline</p>
              </div>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="eggGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%"   stopColor="oklch(0.62 0.18 145)" stopOpacity={0.5} />
                        <stop offset="100%" stopColor="oklch(0.62 0.18 145)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.90 0.02 140)" />
                    <XAxis dataKey="day" stroke="oklch(0.50 0.02 150)" fontSize={11} />
                    <YAxis stroke="oklch(0.50 0.02 150)" fontSize={11} />
                    <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid oklch(0.90 0.02 140)", fontSize: 12 }} />
                    <Area type="monotone" dataKey="eggs" stroke="oklch(0.36 0.08 150)" fill="url(#eggGrad)" strokeWidth={2} dot={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </motion.div>

            {/* 24-hr climate chart */}
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className="rounded-2xl border border-border bg-card p-5 shadow-card">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-semibold">24-hr climate — all coops</h2>
                  <p className="text-xs text-muted-foreground">Temperature trend (°C)</p>
                </div>
                <Link to="/climate" className="flex items-center gap-1 text-xs text-primary hover:underline">
                  View full climate <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={climateChart.filter((_, i) => i % 3 === 0)}>
                    <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.90 0.02 140)" />
                    <XAxis dataKey="hr" stroke="oklch(0.50 0.02 150)" fontSize={11} />
                    <YAxis domain={[18, 36]} stroke="oklch(0.50 0.02 150)" fontSize={11} />
                    <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid oklch(0.90 0.02 140)", fontSize: 12 }} formatter={(v: number) => [`${v}°C`, "Temp"]} />
                    <Bar dataKey="temp" fill="oklch(0.62 0.18 145)" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </motion.div>
          </div>

          {/* Zone status + Feed silos + Predictions + Alerts */}
          <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-4">

            {/* Coop zone status */}
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="rounded-2xl border border-border bg-card p-5 shadow-card">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-base font-semibold">Zone Status</h2>
                <Link to="/climate" className="text-xs text-primary hover:underline">Details</Link>
              </div>
              <div className="space-y-3">
                <div className="text-sm text-muted-foreground">No zone data available.</div>
              </div>
            </motion.div>

            {/* Feed silos */}
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }} className="rounded-2xl border border-border bg-card p-5 shadow-card">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-base font-semibold">Feed Inventory</h2>
                <Link to="/feed" className="text-xs text-primary hover:underline">Manage</Link>
              </div>
              <div className="space-y-4">
                {data?.feed.length === 0 ? (
                   <div className="text-sm text-muted-foreground">No feed data available.</div>
                ) : (
                  <div className="text-sm">Total Feed Available: <span className="font-semibold">{feedAvail} kg</span></div>
                )}
              </div>
            </motion.div>

            {/* Predictive analytics */}
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }} className="rounded-2xl border border-border bg-card p-5 shadow-card">
              <h2 className="font-display mb-4 text-base font-semibold">Predictive Analytics</h2>
              <div className="space-y-3">
                <div className="text-sm text-muted-foreground">Not enough historical data to generate predictions.</div>
              </div>
            </motion.div>

            {/* Live alerts */}
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45 }} className="rounded-2xl border border-border bg-card p-5 shadow-card">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-base font-semibold">Live Alerts</h2>
                <Link to="/alerts" className="flex items-center gap-1 text-xs text-primary hover:underline">
                  All alerts <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
              <div className="space-y-0">
                {data?.sickRecords && data.sickRecords.length > 0 ? (
                  <div className="flex gap-3 border-b border-border py-2.5 last:border-0">
                    <div className="pt-1.5">
                      <span className="block h-2 w-2 rounded-full bg-warning" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm">Unrecovered health records found</p>
                    </div>
                    <Badge variant="secondary" className="mt-1 shrink-0 text-xs">WATCH</Badge>
                  </div>
                ) : (
                   <div className="text-sm text-muted-foreground">No active alerts.</div>
                )}
              </div>
            </motion.div>
          </div>
        </>
      )}
    </div>
  );
}

function tempStatus(t?: number | null) {
  if (t == null) return "no reading";
  if (t < 18 || t > 30) return "Critical";
  if (t < 20 || t > 28) return "Warning";
  return "Normal";
}
function tempTone(t?: number | null): "default" | "success" | "warning" | "danger" {
  if (t == null) return "default";
  if (t < 18 || t > 30) return "danger";
  if (t < 20 || t > 28) return "warning";
  return "success";
}

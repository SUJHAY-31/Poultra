import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { useState, useEffect, useRef, useCallback } from "react";
import { Thermometer, Droplets, Wind, Plus, RefreshCw, Sun, CloudSun, Cloud, CloudRain, CloudLightning, CloudSnow } from "lucide-react";
import { LineChart, Line, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/climate")({
  head: () => ({ meta: [{ title: "Climate — PoultryOps" }] }),
  component: ClimatePage,
});

interface LocationData {
  formatted_address: string;
  latitude: number;
  longitude: number;
}

const parseCoordinates = (locationStr: string | null) => {
  if (!locationStr) return null;
  try {
    const parsed: LocationData = JSON.parse(locationStr);
    if (Number.isFinite(parsed.latitude) && Math.abs(parsed.latitude) <= 90 && Number.isFinite(parsed.longitude) && Math.abs(parsed.longitude) <= 180) {
      return { lat: parsed.latitude, lng: parsed.longitude };
    }
  } catch (e) {
    const parts = locationStr.split(",");
    if (parts.length === 2) {
      const lat = parseFloat(parts[0]);
      const lng = parseFloat(parts[1]);
      if (Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lng) && Math.abs(lng) <= 180) return { lat, lng };
    }
  }
  return null;
};

const getWeatherCondition = (code: number): string => {
  if (code === 0) return "Clear Sky";
  if (code >= 1 && code <= 3) return "Partly Cloudy";
  if (code === 45 || code === 48) return "Foggy";
  if (code >= 51 && code <= 55) return "Drizzle";
  if (code >= 61 && code <= 65) return "Rainy";
  if (code >= 71 && code <= 77) return "Snowy";
  if (code >= 80 && code <= 82) return "Rain Showers";
  if (code >= 95 && code <= 99) return "Thunderstorm";
  return "Cloudy";
};

const calculateComfortScore = (temp: number, hum: number) => {
  let score = 100;
  if (temp < 24) {
    score -= (24 - temp) * 8;
  } else if (temp > 28) {
    score -= (temp - 28) * 10;
  }
  if (hum < 60) {
    score -= (60 - hum) * 1.5;
  } else if (hum > 70) {
    score -= (hum - 70) * 2;
  }
  score = Math.max(0, Math.min(100, Math.round(score)));
  
  let status: "excellent" | "moderate" | "critical" = "excellent";
  let label = "Excellent";
  
  if (score < 60) {
    status = "critical";
    label = "Critical";
  } else if (score < 85) {
    status = "moderate";
    label = "Moderate";
  }
  
  return { score, status, label };
};

const WeatherIcon = ({ condition, className }: { condition: string; className?: string }) => {
  const c = condition.toLowerCase();
  if (c.includes("clear") || c.includes("sun")) return <Sun className={className} />;
  if (c.includes("partly") || c.includes("mainly")) return <CloudSun className={className} />;
  if (c.includes("rain") || c.includes("drizzle")) return <CloudRain className={className} />;
  if (c.includes("thunder")) return <CloudLightning className={className} />;
  if (c.includes("snow")) return <CloudSnow className={className} />;
  return <Cloud className={className} />;
};

function statusBadge(s: "excellent" | "moderate" | "critical") {
  if (s === "excellent") return "default" as const;
  if (s === "moderate") return "secondary" as const;
  return "destructive" as const;
}

/* ─── Gauge component ───────────────────────────────────────────────────── */
function Gauge({ temp, status }: { temp: number; status: "excellent" | "moderate" | "critical" }) {
  const CIRC = 2 * Math.PI * 72;
  const pct = Math.min(1, Math.max(0, (temp - 10) / 30));
  const offset = CIRC - pct * CIRC;

  const arcColor =
    status === "excellent" ? "oklch(0.62 0.18 145)" :
    status === "moderate"  ? "oklch(0.78 0.16 80)"  :
                             "oklch(0.58 0.22 25)";

  return (
    <svg viewBox="0 0 160 160" width="160" height="160" className="mx-auto">
      <circle cx="80" cy="80" r="72" fill="none" stroke="oklch(0.90 0.02 140)" strokeWidth="10" />
      <circle
        cx="80" cy="80" r="72"
        fill="none"
        stroke={arcColor}
        strokeWidth="10"
        strokeLinecap="round"
        strokeDasharray={CIRC}
        strokeDashoffset={offset}
        transform="rotate(-90 80 80)"
        style={{ transition: "stroke-dashoffset 0.8s ease, stroke 0.4s" }}
      />
      {Array.from({ length: 40 }).map((_, i) => {
        const angle  = (i / 40) * Math.PI * 2 - Math.PI / 2;
        const rOuter = 62, rInner = i % 5 === 0 ? 55 : 58;
        return (
          <line key={i}
            x1={80 + Math.cos(angle) * rOuter} y1={80 + Math.sin(angle) * rOuter}
            x2={80 + Math.cos(angle) * rInner} y2={80 + Math.sin(angle) * rInner}
            stroke="oklch(0.70 0.02 140)" strokeWidth={i % 5 === 0 ? 1.5 : 0.8}
          />
        );
      })}
      <text x="80" y="76" textAnchor="middle" className="font-mono" fontSize="22" fontWeight="700" fill="currentColor">
        {temp.toFixed(1)}
      </text>
      <text x="80" y="94" textAnchor="middle" fontSize="11" fill="oklch(0.50 0.02 150)">°C</text>
    </svg>
  );
}

/* ─── Main page ─────────────────────────────────────────────────────────── */
function ClimatePage() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [activeFarmId, setActiveFarmId] = useState<string | null>(null);
  const [chartTimeRange, setChartTimeRange] = useState<"24h" | "7d" | "30d" | "monthly" | "yearly">("24h");
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [open, setOpen] = useState(false);
  
  // Sync state
  const [syncState, setSyncState] = useState<"Live" | "Syncing" | "Offline" | "Cached">("Cached");
  const [lastSyncedTime, setLastSyncedTime] = useState<Date | null>(null);
  const [nextRefreshTime, setNextRefreshTime] = useState<Date | null>(null);
  const [refreshCountdown, setRefreshCountdown] = useState<number>(15 * 60);

  // Online/Offline listener
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      toast.success("Connection restored. Synchronizing weather...");
    };
    const handleOffline = () => {
      setIsOnline(false);
      setSyncState("Offline");
      toast.error("Internet connection lost. Displaying cached weather.");
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Fetch all farms from Supabase
  const { data: farms = [], isLoading: farmsLoading } = useQuery({
    queryKey: ["farms"],
    queryFn: async () => {
      const { data, error } = await supabase.from("farms").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    }
  });

  // Set first active farm initially
  useEffect(() => {
    if (farms.length > 0 && !activeFarmId) {
      setActiveFarmId(farms[0].id);
    }
  }, [farms, activeFarmId]);

  // Query climate_logs table for selected farm history (charts)
  const { data: dbLogs = [], isLoading: logsLoading, isError: logsError, refetch: reloadLogs } = useQuery({
    queryKey: ["climate_logs", activeFarmId, chartTimeRange],
    queryFn: async () => {
      if (!activeFarmId) return [];
      
      const boundaryDate = new Date();
      if (chartTimeRange === "24h") boundaryDate.setHours(boundaryDate.getHours() - 24);
      else if (chartTimeRange === "7d") boundaryDate.setDate(boundaryDate.getDate() - 7);
      else if (chartTimeRange === "30d") boundaryDate.setDate(boundaryDate.getDate() - 30);
      else if (chartTimeRange === "monthly") boundaryDate.setMonth(boundaryDate.getMonth() - 1);
      else if (chartTimeRange === "yearly") boundaryDate.setFullYear(boundaryDate.getFullYear() - 1);

      const { data, error } = await supabase
        .from("climate_logs")
        .select("*")
        .eq("farm_id", activeFarmId)
        .gte("created_at", boundaryDate.toISOString())
        .order("created_at", { ascending: true });

      if (error) throw error;
      return data ?? [];
    },
    enabled: !!activeFarmId
  });

  // Query last cached weather logs for each farm
  const { data: cachedReadings = [], isLoading: cacheLoading } = useQuery({
    queryKey: ["last_climate_logs", farms],
    queryFn: async () => {
      const results = [];
      for (const farm of farms) {
        try {
          const { data, error } = await supabase
            .from("climate_logs")
            .select("*")
            .eq("farm_id", farm.id)
            .order("created_at", { ascending: false })
            .limit(1);
          if (!error && data && data.length > 0) {
            results.push(data[0]);
          }
        } catch (e) {
          console.warn("Could not fetch cached log for farm", farm.name, e);
        }
      }
      return results;
    },
    enabled: farms.length > 0
  });

  // Centralized Weather Synchronization Function (Triggered if older than 15 mins)
  const runSync = useCallback(async () => {
    if (farms.length === 0) return;
    if (!navigator.onLine) {
      setSyncState("Offline");
      return;
    }

    setSyncState("Syncing");
    let hasSyncedAny = false;
    let syncFailed = false;
    const now = new Date();

    for (const farm of farms) {
      let isExpired = true;
      try {
        const { data, error } = await supabase
          .from("climate_logs")
          .select("created_at")
          .eq("farm_id", farm.id)
          .order("created_at", { ascending: false })
          .limit(1);
        
        if (!error && data && data.length > 0) {
          const cachedTime = new Date(data[0].created_at);
          isExpired = (now.getTime() - cachedTime.getTime()) > 15 * 60 * 1000;
        }
      } catch (err) {
        console.warn("Could not check status for farm, forcing sync", err);
      }

      if (isExpired) {
        const coords = parseCoordinates(farm.location);
        if (!coords) { syncFailed = true; continue; }
        try {
          const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lng}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation,weather_code`;
          const res = await fetch(url);
          if (res.ok) {
            const w = await res.json();
            const weatherCondition = getWeatherCondition(w.current.weather_code);
            
            const { error } = await supabase.from("climate_logs").insert({
              farm_id: farm.id,
              temperature: w.current.temperature_2m,
              humidity: w.current.relative_humidity_2m,
              wind_speed: w.current.wind_speed_10m,
              rainfall: w.current.precipitation,
              weather_condition: weatherCondition,
              latitude: coords?.lat ?? null,
              longitude: coords.lng
            });
            if (error) throw error;
            hasSyncedAny = true;
          } else { syncFailed = true; }
        } catch (e) {
          syncFailed = true;
          console.error(`Failed to fetch weather from Open-Meteo for ${farm.name}:`, e);
        }
      }
    }

    if (hasSyncedAny) {
      qc.invalidateQueries({ queryKey: ["last_climate_logs"] });
      qc.invalidateQueries({ queryKey: ["climate_logs"] });
    }
    
    setSyncState(syncFailed ? "Cached" : "Live");
  }, [farms, qc]);

  // Sync effect trigger
  useEffect(() => {
    if (farms.length > 0 && !cacheLoading) {
      runSync();
    }
  }, [farms, cacheLoading, runSync]);

  // Re-run sync silently if network returns
  useEffect(() => {
    if (isOnline && farms.length > 0) {
      runSync();
    }
  }, [isOnline, farms.length, runSync]);

  // Track next refresh and syncing countdown
  useEffect(() => {
    if (cachedReadings && cachedReadings.length > 0) {
      const currentLatest = cachedReadings[0];
      const lastSynced = new Date(currentLatest.created_at);
      setLastSyncedTime(lastSynced);
      setNextRefreshTime(new Date(lastSynced.getTime() + 15 * 60 * 1000));
    } else {
      setLastSyncedTime(new Date());
      setNextRefreshTime(new Date(Date.now() + 15 * 60 * 1000));
    }
  }, [cachedReadings]);

  // 15-minute countdown silent refresh tracker
  useEffect(() => {
    const timer = setInterval(() => {
      if (nextRefreshTime && isOnline) {
        const diff = Math.max(0, Math.ceil((nextRefreshTime.getTime() - Date.now()) / 1000));
        setRefreshCountdown(diff);
        if (diff === 0) {
          runSync();
        }
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [nextRefreshTime, runSync, isOnline]);

  // Override manual reading dialog logging
  const addReading = useMutation({
    mutationFn: async (r: { farm_id: string; temperature: number; humidity: number }) => {
      const farm = farms.find(f => f.id === r.farm_id);
      const coords = parseCoordinates(farm?.location || null);
      
      const { error } = await supabase.from("climate_logs").insert({
        farm_id: r.farm_id,
        temperature: r.temperature,
        humidity: r.humidity,
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
        weather_condition: "Manual Override Log",
        wind_speed: null,
        rainfall: null
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["climate_logs"] });
      qc.invalidateQueries({ queryKey: ["last_climate_logs"] });
      setOpen(false);
      toast.success("Manual reading logged successfully");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const submitReading = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    addReading.mutate({
      farm_id: String(fd.get("farm_id")),
      temperature: Number(fd.get("temperature_c")),
      humidity: Number(fd.get("humidity_pct")),
    });
  };

  // Merge farms with live or cached weather readings
  const mergedFarms = farms.map(farm => {
    const cached = cachedReadings.find(c => c.farm_id === farm.id);
    
    // Always query from local cache log to obey "dashboards read weather only from Supabase"
    const temperature = cached ? cached.temperature : 25.5;
    const humidity = cached ? cached.humidity : 62;
    const wind_speed = cached ? cached.wind_speed : 4.5;
    const rainfall = cached ? cached.rainfall : 0;
    const weather_condition = cached ? cached.weather_condition : "Clear Sky";
    const updatedTime = cached 
      ? new Date(cached.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) 
      : "No Data";
    
    const comfort = calculateComfortScore(temperature, humidity);
    
    return {
      ...farm,
      hasReading: !!cached,
      temperature,
      humidity,
      wind_speed,
      rainfall,
      weather_condition,
      updatedTime,
      comfort,
    };
  });

  const activeFarm = mergedFarms.find(f => f.id === activeFarmId);
  const activeFarmData = activeFarm?.hasReading ? activeFarm : undefined;

  // Loading States
  if (farmsLoading || (cacheLoading && mergedFarms.length === 0)) {
    return (
      <div className="space-y-6">
        <div className="h-20 animate-pulse rounded-2xl bg-muted" />
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="h-80 animate-pulse rounded-2xl bg-muted" />
          <div className="h-80 animate-pulse rounded-2xl bg-muted lg:col-span-2" />
        </div>
        <div className="h-72 animate-pulse rounded-2xl bg-muted" />
      </div>
    );
  }

  // Empty State if no farms exist
  if (farms.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card p-12 text-center">
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-accent text-accent-foreground"><Thermometer className="h-6 w-6" /></div>
        <h3 className="mt-4 font-display text-lg font-semibold">No farms found</h3>
        <p className="mt-1 text-sm text-muted-foreground">Please create a farm first to enable automated climate and weather monitoring.</p>
      </div>
    );
  }

  // Format chart points
  const formatChartDate = (dateStr: string) => {
    const d = new Date(dateStr);
    if (chartTimeRange === "24h") {
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    if (chartTimeRange === "7d" || chartTimeRange === "30d") {
      return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
    }
    if (chartTimeRange === "monthly") {
      return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
    }
    return d.toLocaleDateString([], { year: '2-digit', month: 'short' });
  };

  const chartData = dbLogs.map((log: any) => ({
    hr: formatChartDate(log.created_at),
    temp: log.temperature,
    hum: log.humidity,
    wind: log.wind_speed,
    rain: log.rainfall,
  }));

  // Format sync countdown timer
  const formatCountdown = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="space-y-6">
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">Climate Monitoring</h1>
          <p className="text-sm text-muted-foreground">Automated live weather monitoring using coordinates.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => runSync()} disabled={syncState === "Syncing"}>
            <RefreshCw className={cn("mr-1.5 h-4 w-4", syncState === "Syncing" && "animate-spin")} /> Refresh
          </Button>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm"><Plus className="mr-1.5 h-4 w-4" />Log override</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Log manual override reading</DialogTitle></DialogHeader>
              <form onSubmit={submitReading} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-3">
                    <Label>Farm</Label>
                    <Select name="farm_id" defaultValue={farms[0]?.id} required>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{farms.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Temperature (°C)</Label>
                    <Input name="temperature_c" type="number" step="0.1" required placeholder="26.5" />
                  </div>
                  <div>
                    <Label>Humidity (%)</Label>
                    <Input name="humidity_pct" type="number" step="0.1" min={0} max={100} required placeholder="62" />
                  </div>
                </div>
                <DialogFooter><Button type="submit" disabled={addReading.isPending}>Save override</Button></DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </motion.div>

      {/* Weather cards */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Gauge card */}
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="rounded-2xl border border-border bg-card p-5 shadow-card">
          <div className="mb-4 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Comfort Index</span>
            {activeFarmData && (
              <Badge variant={statusBadge(activeFarmData.comfort.status)}>
                {activeFarmData.comfort.label}
              </Badge>
            )}
          </div>

          {/* Farms selector buttons */}
          <div className="mb-4 grid grid-cols-2 gap-2">
            {mergedFarms.map((f) => (
              <button 
                key={f.id} 
                onClick={() => setActiveFarmId(f.id)} 
                className={cn(
                  "rounded-lg border py-2 text-center text-xs font-semibold transition-all px-2 flex flex-col items-center justify-center min-h-[56px]",
                  activeFarmId === f.id
                    ? "border-primary bg-accent text-accent-foreground shadow-sm"
                    : "border-border text-muted-foreground hover:bg-muted",
                )}
              >
                <span className={cn(
                  "mb-1 block h-1.5 w-1.5 rounded-full",
                  !f.hasReading ? "bg-muted-foreground" : f.comfort.status === "excellent" ? "bg-success" : f.comfort.status === "moderate" ? "bg-warning" : "bg-destructive"
                )} />
                <span className="truncate max-w-[85px]">{f.name}</span>
              </button>
            ))}
          </div>

          {activeFarmData ? <><Gauge
            temp={activeFarmData?.temperature ?? 25.5} 
            status={activeFarmData?.comfort.status ?? "excellent"} 
          />
          <p className="mt-2 text-center text-xs text-muted-foreground">
            {activeFarmData?.name} · {activeFarmData?.comfort.score}/100 Score
          </p>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-muted/50 p-3 text-center">
              <Droplets className="mx-auto mb-1 h-4 w-4 text-muted-foreground" />
              <div className="font-mono text-base font-bold">{activeFarmData ? `${activeFarmData.humidity}%` : "—"}</div>
              <div className="text-xs text-muted-foreground">Humidity</div>
            </div>
            <div className="rounded-lg bg-muted/50 p-3 text-center">
              <Wind className="mx-auto mb-1 h-4 w-4 text-muted-foreground" />
              <div className="font-mono text-base font-bold">{activeFarmData?.wind_speed == null ? "—" : `${activeFarmData.wind_speed} km/h`}</div>
              <div className="text-xs text-muted-foreground">Wind Speed</div>
            </div>
          </div></> : <p role="status" className="py-8 text-center text-sm text-muted-foreground">No readings for this farm.</p>}
        </motion.div>

        {/* Central Sync card */}
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="rounded-2xl border border-border bg-card p-5 shadow-card">
          <div className="mb-4 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Weather Source Status</span>
            <Badge className={cn(
              "text-xs font-medium",
              syncState === "Live" && "bg-success/10 text-success border-success/20",
              syncState === "Syncing" && "bg-warning/10 text-warning border-warning/20 animate-pulse",
              syncState === "Offline" && "bg-destructive/10 text-destructive border-destructive/20",
              syncState === "Cached" && "bg-muted text-muted-foreground"
            )}>
              {syncState === "Live" && "🟢 Live"}
              {syncState === "Syncing" && "🟡 Syncing"}
              {syncState === "Offline" && "🔴 Offline"}
              {syncState === "Cached" && "⚪ Cached"}
            </Badge>
          </div>

          <div className="space-y-3 text-sm">
            <div className="flex justify-between border-b border-border/50 pb-2">
              <span className="text-muted-foreground">Weather Source</span>
              <span className="font-medium flex items-center gap-1.5">
                {isOnline ? (
                  <>
                    <span className="h-2 w-2 rounded-full bg-success" />
                    Open-Meteo Live
                  </>
                ) : (
                  <>
                    <span className="h-2 w-2 rounded-full bg-destructive" />
                    Offline
                  </>
                )}
              </span>
            </div>
            <div className="flex justify-between border-b border-border/50 pb-2">
              <span className="text-muted-foreground">Status</span>
              <span className="font-medium">
                {isOnline ? (syncState === "Syncing" ? "Synchronizing..." : "Connected") : "Using Cached Weather"}
              </span>
            </div>
            <div className="flex justify-between border-b border-border/50 pb-2">
              <span className="text-muted-foreground">Last Synced</span>
              <span className="font-medium">
                {lastSyncedTime 
                  ? lastSyncedTime.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) + " • " + lastSyncedTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                  : "Never"}
              </span>
            </div>
            <div className="flex justify-between border-b border-border/50 pb-2">
              <span className="text-muted-foreground">Next Refresh</span>
              <span className="font-medium">
                {isOnline 
                  ? `${formatCountdown(refreshCountdown)} min`
                  : "Waiting for Connection"}
              </span>
            </div>
            <div className="flex justify-between border-b border-border/50 pb-2">
              <span className="text-muted-foreground">Refresh Interval</span>
              <span className="font-medium">Every 15 Minutes</span>
            </div>
            <div className="flex justify-between pb-1">
              <span className="text-muted-foreground">Data Source</span>
              <span className="font-medium">
                {isOnline ? "Live Weather API" : "Local Database Cache"}
              </span>
            </div>
          </div>
        </motion.div>

        {/* Selected Farm Detail info */}
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="rounded-2xl border border-border bg-card p-5 shadow-card">
          <div className="mb-4 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Current Condition</span>
            {activeFarmData && (
              <Badge variant="outline" className="flex items-center gap-1">
                <WeatherIcon condition={activeFarmData.weather_condition} className="h-3 w-3" />
                {activeFarmData.weather_condition}
              </Badge>
            )}
          </div>
          <div className="space-y-4 pt-2">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-muted rounded-xl">
                <Thermometer className="h-6 w-6 text-primary" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Current Temp</div>
                <div className="font-mono text-xl font-bold">{activeFarmData ? `${activeFarmData.temperature.toFixed(1)}°C` : "—"}</div>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="p-3 bg-muted rounded-xl">
                <Droplets className="h-6 w-6 text-primary" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Relative Humidity</div>
                <div className="font-mono text-xl font-bold">{activeFarmData ? `${activeFarmData.humidity}%` : "—"}</div>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="p-3 bg-muted rounded-xl">
                <Wind className="h-6 w-6 text-primary" />
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Wind speed</div>
                <div className="font-mono text-xl font-bold">{activeFarmData?.wind_speed == null ? "—" : `${activeFarmData.wind_speed} km/h`}</div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      {/* All farms list */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="rounded-2xl border border-border bg-card p-5 shadow-card w-full">
        <div className="mb-4 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Farms Climate Status</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {mergedFarms.map((f) => {
            const cs = f.comfort.status === "excellent" ? "ok" : f.comfort.status === "moderate" ? "warn" : "alert";
            return (
              <button key={f.id} onClick={() => setActiveFarmId(f.id)} className={cn(
                "rounded-xl border p-4 text-left transition-all hover:shadow-card flex flex-col justify-between min-h-[140px]",
                activeFarmId === f.id ? "border-primary bg-accent/40" : "border-border bg-muted/30 hover:bg-muted/50",
              )}>
                <div className="w-full flex items-start justify-between gap-1">
                  <div className="truncate flex-1">
                    <div className="flex items-center gap-2">
                      <span className={cn("h-2 w-2 rounded-full shrink-0", !f.hasReading ? "bg-muted-foreground" : f.comfort.status === "excellent" ? "bg-success" : f.comfort.status === "moderate" ? "bg-warning" : "bg-destructive")} />
                      <span className="font-semibold truncate">{f.name}</span>
                    </div>
                    <div className="mt-0.5 text-xs text-muted-foreground flex items-center gap-1 truncate">
                      <WeatherIcon condition={f.weather_condition} className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{f.hasReading ? f.weather_condition : "No readings"}</span>
                    </div>
                  </div>
                  {f.hasReading && <Badge variant={statusBadge(f.comfort.status)} className="text-xs shrink-0">{f.comfort.label}</Badge>}
                </div>
                <div className="w-full mt-3 flex justify-between">
                  <div>
                    <div className="flex items-center gap-1 text-[10px] text-muted-foreground"><Thermometer className="h-3 w-3" /> Temp</div>
                    <div className="font-mono text-base font-bold">{f.hasReading ? `${f.temperature.toFixed(1)}°C` : "—"}</div>
                  </div>
                  <div>
                    <div className="flex items-center gap-1 text-[10px] text-muted-foreground"><Droplets className="h-3 w-3" /> Hum</div>
                    <div className="font-mono text-base font-bold">{f.hasReading ? `${f.humidity}%` : "—"}</div>
                  </div>
                  <div>
                    <div className="flex items-center gap-1 text-[10px] text-muted-foreground"><Wind className="h-3 w-3" /> Wind</div>
                    <div className="font-mono text-base font-bold">{f.hasReading ? f.wind_speed ?? "—" : "—"}</div>
                  </div>
                </div>
                <div className="w-full mt-2 text-[10px] text-muted-foreground text-right">
                  Updated: {f.updatedTime}
                </div>
              </button>
            );
          })}
        </div>
      </motion.div>

      {/* Historical charts */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="rounded-2xl border border-border bg-card p-5 shadow-card">
        <div className="mb-4 flex items-center justify-between flex-wrap gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold">Climate History & Trends — {activeFarm?.name}</h2>
            <p className="text-xs text-muted-foreground">Historical records from climate logs table</p>
          </div>
          <div className="flex items-center gap-2">
            <Select value={chartTimeRange} onValueChange={(val: any) => setChartTimeRange(val)}>
              <SelectTrigger className="w-[120px] h-8 text-xs">
                <SelectValue placeholder="Timeframe" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="24h">24 Hours</SelectItem>
                <SelectItem value="7d">7 Days</SelectItem>
                <SelectItem value="30d">30 Days</SelectItem>
                <SelectItem value="monthly">Monthly</SelectItem>
                <SelectItem value="yearly">Yearly</SelectItem>
              </SelectContent>
            </Select>
            <div className="flex gap-4 text-xs text-muted-foreground hidden sm:flex pl-2">
              <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-[oklch(0.62 0.18 145)]" />Temp (°C)</span>
              <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-[oklch(0.50 0.12 220)]" />Humidity (%)</span>
            </div>
          </div>
        </div>
        <div className="h-72">
          {logsError ? <div role="alert" className="flex h-full items-center justify-center gap-3 text-sm">
            <span>Climate history could not be loaded.</span><Button type="button" variant="outline" onClick={() => void reloadLogs()}>Retry</Button>
          </div> : logsLoading || chartData.length === 0 ? <div role="status" className="grid h-full place-items-center text-sm text-muted-foreground">
            {logsLoading ? "Loading climate history…" : "No recorded climate readings in this period."}
          </div> : <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.90 0.02 140)" />
              <XAxis dataKey="hr" stroke="oklch(0.50 0.02 150)" fontSize={11} />
              <YAxis yAxisId="temp" orientation="left" domain={[15, 45]} stroke="oklch(0.50 0.02 150)" fontSize={11} />
              <YAxis yAxisId="hum" orientation="right" domain={[20, 100]} stroke="oklch(0.50 0.02 150)" fontSize={11} />
              <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid oklch(0.90 0.02 140)", fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line yAxisId="temp" type="monotone" dataKey="temp" name="Temp °C" stroke="oklch(0.62 0.18 145)" strokeWidth={2.5} dot={false} />
              <Line yAxisId="hum" type="monotone" dataKey="hum" name="Humidity %" stroke="oklch(0.50 0.12 220)" strokeWidth={2} strokeDasharray="4 4" dot={false} />
            </LineChart>
          </ResponsiveContainer>}
        </div>
      </motion.div>

      {/* DB logs list table */}
      {dbLogs.length > 0 && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <h2 className="font-display text-base font-semibold">Climate Logs History ({activeFarmData?.name})</h2>
            <span className="text-xs text-muted-foreground">{dbLogs.length} records</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                  <th className="px-5 py-3 text-left">Timestamp</th>
                  <th className="px-5 py-3 text-left">Temperature</th>
                  <th className="px-5 py-3 text-left">Humidity</th>
                  <th className="px-5 py-3 text-left">Wind Speed</th>
                  <th className="px-5 py-3 text-left">Rainfall</th>
                  <th className="px-5 py-3 text-left">Condition</th>
                </tr>
              </thead>
              <tbody>
                {dbLogs.slice().reverse().slice(0, 15).map((r: any) => {
                  return (
                    <tr key={r.id} className="border-b border-border/50 last:border-0 hover:bg-muted/30">
                      <td className="px-5 py-3 font-mono text-xs">{new Date(r.created_at || r.recorded_at).toLocaleString()}</td>
                      <td className="px-5 py-3 font-mono font-semibold">{r.temperature != null ? `${r.temperature.toFixed(1)}°C` : "—"}</td>
                      <td className="px-5 py-3 font-mono">{r.humidity != null ? `${r.humidity}%` : "—"}</td>
                      <td className="px-5 py-3 font-mono">{r.wind_speed != null ? `${r.wind_speed} km/h` : "—"}</td>
                      <td className="px-5 py-3 font-mono">{r.rainfall != null ? `${r.rainfall} mm` : "—"}</td>
                      <td className="px-5 py-3">{r.weather_condition || "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </motion.div>
      )}
    </div>
  );
}

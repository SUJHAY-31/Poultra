import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Plus, Egg } from "lucide-react";
import { toast } from "sonner";
import { BarChart, Bar, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatCard } from "@/components/stat-card";
import { useDateFilter, formatLocalDate } from "@/lib/date-filter-context";

export const Route = createFileRoute("/_authenticated/eggs")({
  head: () => ({ meta: [{ title: "Egg Production — PoultryOps" }] }),
  component: EggsPage,
});

type EggRow = { id: string; production_date: string; egg_count: number; broken_count: number; farm_id: string; notes: string | null };

function EggsPage() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const { startDate, endDate, selectedFarm } = useDateFilter();
  const isSingleDay = startDate === endDate;

  const { data: rows = [] } = useQuery({
    queryKey: ["eggs", startDate, endDate, selectedFarm],
    queryFn: async () => {
      let q = supabase.from("egg_production").select("*").order("production_date", { ascending: false });
      if (startDate && endDate) {
        q = q.gte("production_date", startDate).lte("production_date", endDate);
      }
      const { data, error } = await q;
      if (error) throw error;
      return data as EggRow[];
    },
  });

  const { data: farms = [] } = useQuery({ queryKey: ["farms"], queryFn: async () => (await supabase.from("farms").select("id, name")).data ?? [] });

  const add = useMutation({
    mutationFn: async (r: Partial<EggRow>) => {
      const { error } = await supabase.from("egg_production").insert({ ...r, owner_id: user!.id, farm_id: r.farm_id!, production_date: r.production_date!, egg_count: r.egg_count ?? 0 });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["eggs"] }); qc.invalidateQueries({ queryKey: ["dashboard"] }); setOpen(false); toast.success("Logged"); },
    onError: (e: Error) => toast.error(e.message),
  });

  const today = formatLocalDate(new Date());
  
  // Calculate aggregate values based on current filtered range
  const totalInPeriod = rows.reduce((s, r) => s + r.egg_count, 0);
  const brokenInPeriod = rows.reduce((s, r) => s + r.broken_count, 0);
  const avgInPeriod = rows.length > 0 ? Math.round(totalInPeriod / Math.max(1, new Set(rows.map((r) => r.production_date)).size)) : 0;
  
  // Build chart points dynamically based on selected date range
  const start = new Date(startDate);
  const end = new Date(endDate);
  const diffDays = Math.ceil(Math.abs(end.getTime() - start.getTime()) / (86400000)) + 1;
  
  const chartData = [];
  const curr = new Date(start);
  const step = Math.max(1, Math.ceil(diffDays / 14)); // max 14 points

  while (curr <= end) {
    const key = formatLocalDate(curr);
    const c = rows.filter((r) => r.production_date === key).reduce((s, r) => s + r.egg_count, 0);
    

    chartData.push({
      day: curr.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      eggs: c
    });
    curr.setDate(curr.getDate() + step);
  }

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    add.mutate({
      farm_id: String(fd.get("farm_id")),
      production_date: String(fd.get("production_date")),
      egg_count: Number(fd.get("egg_count") || 0),
      broken_count: Number(fd.get("broken_count") || 0),
      notes: String(fd.get("notes") || ""),
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">Egg Production</h1>
          <p className="text-sm text-muted-foreground">Daily logging and trend analytics.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="text-xs bg-muted border border-border px-3 py-1.5 rounded font-mono text-muted-foreground">
            Filter: {startDate} to {endDate}
          </div>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild><Button disabled={farms.length === 0}><Plus className="mr-1 h-4 w-4" />Log production</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Log egg production</DialogTitle></DialogHeader>
              <form onSubmit={submit} className="space-y-3">
                <div>
                  <Label>Farm</Label>
                  <Select name="farm_id" defaultValue={farms[0]?.id} required>
                    <SelectTrigger><SelectValue placeholder="Choose farm" /></SelectTrigger>
                    <SelectContent>{farms.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div><Label>Date</Label><Input name="production_date" type="date" defaultValue={today} required /></div>
                  <div><Label>Eggs</Label><Input name="egg_count" type="number" min={0} required defaultValue={0} /></div>
                  <div><Label>Broken</Label><Input name="broken_count" type="number" min={0} defaultValue={0} /></div>
                </div>
                <div><Label>Notes</Label><Input name="notes" /></div>
                <DialogFooter><Button type="submit" disabled={add.isPending}>Save</Button></DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Egg} label={isSingleDay ? "Selected Day Eggs" : "Total in Range"} value={totalInPeriod.toLocaleString()} tone="success" />
        <StatCard icon={Egg} label="Cracked Eggs" value={brokenInPeriod.toLocaleString()} delay={0.04} />
        <StatCard icon={Egg} label="Total Records" value={rows.length.toLocaleString()} delay={0.08} />
        <StatCard icon={Egg} label="Daily Average" value={Math.round(avgInPeriod).toLocaleString()} tone="default" delay={0.12} />
      </div>

      {/* Egg tray visual — CoopSense feature */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="rounded-2xl border border-border bg-card p-5 shadow-card">
        <div className="mb-4 flex flex-wrap items-center gap-6">
          <div>
            <div className="font-mono text-2xl font-bold text-success">{rows.length > 0 ? Math.round(totalInPeriod / Math.max(1, rows.length)).toLocaleString() : "0"}</div>
            <div className="text-xs text-muted-foreground">Average collected per log</div>
          </div>
          <div>
            <div className="font-mono text-xl font-bold">{rows.length > 0 ? ((1 - (brokenInPeriod / Math.max(1, totalInPeriod))) * 100).toFixed(1) : "0.0"}%</div>
            <div className="text-xs text-muted-foreground">Lay rate (est.)</div>
          </div>
          <div>
            <div className="font-mono text-xl font-bold text-destructive">{brokenInPeriod}</div>
            <div className="text-xs text-muted-foreground">Cracked / rejected</div>
          </div>
        </div>
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">Tray Status Preview — 30 positions</h3>
        <div className="grid grid-cols-10 gap-1.5">
          {Array.from({ length: 30 }).map((_, i) => {
            const isCracked  = i >= 25 && i < 27;
            const isPending  = i >= 27;
            return (
              <div key={i} className="flex aspect-square items-center justify-center rounded-full bg-muted/50">
                <div className={[
                  "h-[75%] w-[70%] rounded-[50%_50%_50%_50%_/_60%_60%_42%_42%] transition-transform hover:scale-105",
                  isPending  ? "bg-muted opacity-30" :
                  isCracked  ? "bg-destructive/80 shadow-sm" :
                               "bg-success shadow-sm",
                ].join(" ")} />
              </div>
            );
          })}
        </div>
        <div className="mt-3 flex gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-success" />Good</span>
          <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-destructive/80" />Cracked</span>
          <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-muted opacity-40 border border-border" />Pending</span>
        </div>
      </motion.div>

      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl border border-border bg-card p-5 shadow-card">
        <h2 className="mb-3 font-display text-lg font-semibold">Production Timeline trends</h2>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.90 0.02 140)" />
              <XAxis dataKey="day" stroke="oklch(0.50 0.02 150)" fontSize={12} />
              <YAxis stroke="oklch(0.50 0.02 150)" fontSize={12} />
              <Tooltip contentStyle={{ borderRadius: 12 }} />
              <Bar dataKey="eggs" fill="oklch(0.36 0.08 150)" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </motion.div>
    </div>
  );
}

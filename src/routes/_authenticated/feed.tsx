import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Plus, Wheat, AlertTriangle, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatCard } from "@/components/stat-card";
import { formatLocalDate, useDateFilter } from "@/lib/date-filter-context";
import { smartEntryEnabled } from "@/lib/smart-entry";
import { readFeedIntake, saveFeedIntake } from "@/lib/feed-intake";

export const Route = createFileRoute("/_authenticated/feed")({
  head: () => ({ meta: [{ title: "Feed — PoultryOps" }] }),
  component: FeedPage,
});

type Feed = { id: string; feed_type: string; quantity_kg: number; cost: number; supplier: string | null; purchase_date: string; consumed_kg: number; farm_id: string };

function DailyFeedIntake({ farms, userId, preferredFarm }: { farms: { id: string; name: string }[]; userId: string; preferredFarm: string }) {
  const qc = useQueryClient();
  const today = formatLocalDate(new Date());
  const [farmId, setFarmId] = useState(() => farms.find(farm => farm.id === preferredFarm || farm.name === preferredFarm)?.id ?? farms[0]?.id ?? "");
  const [date, setDate] = useState(today);
  const [feedback, setFeedback] = useState("");
  const farm = farms.find(item => item.id === farmId) ?? farms[0];
  const { data: saved } = useQuery({
    queryKey: ["feed-intake", userId, farm?.id, date],
    queryFn: () => farm ? readFeedIntake(userId, farm.id, date) : null,
  });

  function submitIntake(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const raw = new FormData(event.currentTarget).get("intake_kg");
    if (!farm || typeof raw !== "string" || !raw.trim() || !date || date > today) return;
    try {
      const kilograms = Number(raw);
      saveFeedIntake(userId, farm.id, date, kilograms);
      qc.setQueryData(["feed-intake", userId, farm.id, date], kilograms);
      void qc.invalidateQueries({ queryKey: ["alerts", userId] });
      setFeedback("Intake saved. Alerts now use this total.");
    } catch {
      setFeedback("Could not save intake. Check the amount and try again.");
    }
  }

  return (
    <section id="daily-intake" className="scroll-mt-24 rounded-2xl border bg-card p-4">
      <h2 className="font-semibold">Daily feed intake</h2>
      <p className="mb-3 text-sm text-muted-foreground">Enter the farm’s actual daily total for Alerts. Totals are saved on this device.</p>
      <form onSubmit={submitIntake} className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">Farm
          <select className="h-10 rounded-md border bg-background px-3" value={farm?.id ?? ""} required onChange={event => { setFeedback(""); setFarmId(event.target.value); }}>
            {farms.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">Intake date
          <Input type="date" value={date} max={today} required onChange={event => { setFeedback(""); setDate(event.target.value); }} />
        </label>
        <label className="grid gap-1 text-sm">Consumed (kg)
          <Input key={farm?.id + ":" + date + ":" + (saved ?? "")} type="number" name="intake_kg" min="0" step="0.001" defaultValue={saved ?? ""} required />
        </label>
        <Button type="submit">Save intake</Button>
      </form>
      {feedback && <p role="status" className="mt-2 text-sm">{feedback}</p>}
    </section>
  );
}

function FeedPage() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);

  const { startDate, endDate, selectedFarm } = useDateFilter();

  const { data: rows = [] } = useQuery({
    queryKey: ["feed", startDate, endDate],
    queryFn: async () => {
      let q = supabase.from("feed_records").select("*").order("purchase_date", { ascending: false });
      if (startDate && endDate) {
        q = q.gte("purchase_date", startDate).lte("purchase_date", endDate);
      }
      return (await q).data as Feed[] ?? [];
    },
  });
  const { data: farms = [] } = useQuery({ queryKey: ["farms"], queryFn: async () => (await supabase.from("farms").select("id, name")).data ?? [] });

  const add = useMutation({
    mutationFn: async (r: Partial<Feed>) => {
      const { error } = await supabase.from("feed_records").insert({ ...r, owner_id: user!.id, farm_id: r.farm_id!, feed_type: r.feed_type!, purchase_date: r.purchase_date! });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["feed"] }); qc.invalidateQueries({ queryKey: ["dashboard"] }); qc.invalidateQueries({ queryKey: ["alerts"] }); setOpen(false); toast.success("Saved"); },
    onError: (e: Error) => toast.error(e.message),
  });
  const del = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("feed_records").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["feed"] }); qc.invalidateQueries({ queryKey: ["dashboard"] }); qc.invalidateQueries({ queryKey: ["alerts"] }); },
  });

  const totalKg = rows.reduce((s, r) => s + Number(r.quantity_kg), 0);
  const consumedKg = rows.reduce((s, r) => s + Number(r.consumed_kg), 0);
  const available = totalKg - consumedKg;
  const totalCost = rows.reduce((s, r) => s + Number(r.cost), 0);
  const lowFeed = available < 100;

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    add.mutate({
      farm_id: String(fd.get("farm_id")), feed_type: String(fd.get("feed_type")),
      quantity_kg: Number(fd.get("quantity_kg") || 0), cost: Number(fd.get("cost") || 0),
      supplier: String(fd.get("supplier") || ""), purchase_date: String(fd.get("purchase_date")),
      consumed_kg: Number(fd.get("consumed_kg") || 0),
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">Feed Management</h1>
          <p className="text-sm text-muted-foreground">Inventory, consumption and supplier costs.</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button disabled={farms.length === 0}><Plus className="mr-1 h-4 w-4" />Add stock</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Add feed stock</DialogTitle></DialogHeader>
            <form onSubmit={submit} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Farm</Label>
                  <Select name="farm_id" defaultValue={farms[0]?.id} required>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{farms.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div><Label>Feed type</Label><Input name="feed_type" required placeholder="Starter / Grower / Layer" /></div>
                <div><Label>Quantity (kg)</Label><Input name="quantity_kg" type="number" step="0.1" min={0} required /></div>
                <div><Label>Cost</Label><Input name="cost" type="number" step="0.01" min={0} /></div>
                <div><Label>Supplier</Label><Input name="supplier" /></div>
                <div><Label>Purchase date</Label><Input name="purchase_date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required /></div>
                <div className="sm:col-span-2"><Label>Consumed so far (kg)</Label><Input name="consumed_kg" type="number" step="0.1" min={0} defaultValue={0} /></div>
              </div>
              <DialogFooter><Button type="submit" disabled={add.isPending}>Save</Button></DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {smartEntryEnabled ? <section id="daily-intake" className="rounded-2xl border bg-card p-4"><h2 className="font-semibold">Daily feed intake</h2><Link className="overview-link" to="/smart-entry">Record intake with Smart Entry</Link></section> : user && farms.length > 0 && <DailyFeedIntake key={user.id + ":" + selectedFarm} farms={farms} userId={user.id} preferredFarm={selectedFarm} />}

      {lowFeed && rows.length > 0 && (
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-3 rounded-xl border border-warning/40 bg-warning/10 p-4 text-warning-foreground">
          <AlertTriangle className="h-5 w-5 text-warning" />
          <div className="text-sm"><span className="font-medium">Low feed alert.</span> Only {available.toFixed(0)} kg available — restock soon.</div>
        </motion.div>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Wheat} label="Total purchased" value={`${totalKg.toFixed(0)} kg`} />
        <StatCard icon={Wheat} label="Consumed" value={`${consumedKg.toFixed(0)} kg`} delay={0.04} />
        <StatCard icon={Wheat} label="Available" value={`${available.toFixed(0)} kg`} tone={lowFeed ? "warning" : "success"} delay={0.08} />
        <StatCard icon={Wheat} label="Total spend" value={`$${totalCost.toFixed(2)}`} delay={0.12} />
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
        <Table>
          <TableHeader><TableRow>
            <TableHead>Date</TableHead><TableHead>Type</TableHead><TableHead>Qty</TableHead>
            <TableHead>Consumed</TableHead><TableHead>Cost</TableHead><TableHead>Supplier</TableHead><TableHead></TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {rows.length === 0 ? <TableRow><TableCell colSpan={7} className="py-8 text-center text-muted-foreground">No feed records yet.</TableCell></TableRow> :
              rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>{r.purchase_date}</TableCell>
                  <TableCell className="font-medium">{r.feed_type}</TableCell>
                  <TableCell>{Number(r.quantity_kg).toFixed(1)} kg</TableCell>
                  <TableCell>{Number(r.consumed_kg).toFixed(1)} kg</TableCell>
                  <TableCell>${Number(r.cost).toFixed(2)}</TableCell>
                  <TableCell>{r.supplier ?? "—"}</TableCell>
                  <TableCell className="text-right"><Button variant="ghost" size="icon" className="text-destructive" onClick={() => del.mutate(r.id)}><Trash2 className="h-4 w-4" /></Button></TableCell>
                </TableRow>
              ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

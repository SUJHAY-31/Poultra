import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Plus, Trash2, Pencil, Search } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Batch = {
  id: string; batch_code: string; breed: string | null; age_weeks: number;
  bird_count: number; avg_weight_kg: number | null; vaccination_status: string | null;
  health_status: "healthy" | "sick" | "recovering" | "critical"; farm_id: string; notes: string | null;
};

export const Route = createFileRoute("/_authenticated/batches")({
  head: () => ({ meta: [{ title: "Bird Batches — PoultryOps" }] }),
  component: BatchesPage,
});

const healthColor: Record<Batch["health_status"], "default" | "secondary" | "destructive"> = {
  healthy: "default", recovering: "secondary", sick: "destructive", critical: "destructive",
};

function BatchesPage() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Batch | null>(null);

  const { data: batches = [] } = useQuery({
    queryKey: ["batches"],
    queryFn: async () => {
      const { data, error } = await supabase.from("bird_batches").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data as Batch[];
    },
  });
  const { data: farms = [] } = useQuery({
    queryKey: ["farms"],
    queryFn: async () => (await supabase.from("farms").select("id, name")).data ?? [],
  });

  const upsert = useMutation({
    mutationFn: async (b: Partial<Batch>) => {
      if (editing) {
        const { error } = await supabase.from("bird_batches").update(b).eq("id", editing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("bird_batches").insert({ ...b, owner_id: user!.id, batch_code: b.batch_code!, farm_id: b.farm_id! });
        if (error) throw error;
      }
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["batches"] }); qc.invalidateQueries({ queryKey: ["dashboard"] }); setOpen(false); setEditing(null); toast.success("Saved"); },
    onError: (e: Error) => toast.error(e.message),
  });
  const del = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("bird_batches").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["batches"] }); qc.invalidateQueries({ queryKey: ["dashboard"] }); toast.success("Deleted"); },
  });

  const filtered = batches.filter((b) => [b.batch_code, b.breed].some((v) => (v ?? "").toLowerCase().includes(q.toLowerCase())));

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    upsert.mutate({
      batch_code: String(fd.get("batch_code")),
      farm_id: String(fd.get("farm_id")),
      breed: String(fd.get("breed") || ""),
      age_weeks: Number(fd.get("age_weeks") || 0),
      bird_count: Number(fd.get("bird_count") || 0),
      avg_weight_kg: Number(fd.get("avg_weight_kg") || 0),
      vaccination_status: String(fd.get("vaccination_status") || ""),
      health_status: fd.get("health_status") as Batch["health_status"],
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">Bird Batches</h1>
          <p className="text-sm text-muted-foreground">Track every flock batch across your farms.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input className="w-64 pl-9" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setEditing(null); }}>
            <DialogTrigger asChild><Button disabled={farms.length === 0}><Plus className="mr-1 h-4 w-4" />New batch</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>{editing ? "Edit batch" : "New batch"}</DialogTitle></DialogHeader>
              <form onSubmit={submit} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div><Label>Batch code</Label><Input name="batch_code" required defaultValue={editing?.batch_code} /></div>
                  <div>
                    <Label>Farm</Label>
                    <Select name="farm_id" defaultValue={editing?.farm_id ?? farms[0]?.id} required>
                      <SelectTrigger><SelectValue placeholder="Choose farm" /></SelectTrigger>
                      <SelectContent>{farms.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div><Label>Breed</Label><Input name="breed" defaultValue={editing?.breed ?? ""} /></div>
                  <div><Label>Age (weeks)</Label><Input name="age_weeks" type="number" min={0} defaultValue={editing?.age_weeks ?? 0} /></div>
                  <div><Label>Bird count</Label><Input name="bird_count" type="number" min={0} defaultValue={editing?.bird_count ?? 0} /></div>
                  <div><Label>Avg weight (kg)</Label><Input name="avg_weight_kg" type="number" step="0.01" min={0} defaultValue={editing?.avg_weight_kg ?? 0} /></div>
                  <div className="sm:col-span-2"><Label>Vaccination</Label><Input name="vaccination_status" defaultValue={editing?.vaccination_status ?? ""} placeholder="e.g. Newcastle, IB done" /></div>
                  <div className="sm:col-span-2">
                    <Label>Health status</Label>
                    <Select name="health_status" defaultValue={editing?.health_status ?? "healthy"}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="healthy">Healthy</SelectItem>
                        <SelectItem value="recovering">Recovering</SelectItem>
                        <SelectItem value="sick">Sick</SelectItem>
                        <SelectItem value="critical">Critical</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <DialogFooter><Button type="submit" disabled={upsert.isPending}>{editing ? "Save" : "Create"}</Button></DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {farms.length === 0 && (
        <div className="rounded-xl border border-dashed border-border bg-card p-6 text-sm text-muted-foreground">
          Create a farm first to add batches.
        </div>
      )}

      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Code</TableHead><TableHead>Breed</TableHead><TableHead>Age</TableHead>
              <TableHead>Birds</TableHead><TableHead>Weight</TableHead><TableHead>Vaccination</TableHead>
              <TableHead>Health</TableHead><TableHead></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow><TableCell colSpan={8} className="py-8 text-center text-muted-foreground">No batches yet.</TableCell></TableRow>
            ) : filtered.map((b) => (
              <TableRow key={b.id}>
                <TableCell className="font-medium">{b.batch_code}</TableCell>
                <TableCell>{b.breed ?? "—"}</TableCell>
                <TableCell>{b.age_weeks}w</TableCell>
                <TableCell>{b.bird_count.toLocaleString()}</TableCell>
                <TableCell>{b.avg_weight_kg ?? "—"} kg</TableCell>
                <TableCell className="max-w-[180px] truncate">{b.vaccination_status ?? "—"}</TableCell>
                <TableCell><Badge variant={healthColor[b.health_status]}>{b.health_status}</Badge></TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="icon" onClick={() => { setEditing(b); setOpen(true); }}><Pencil className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" className="text-destructive" onClick={() => { if (confirm("Delete batch?")) del.mutate(b.id); }}><Trash2 className="h-4 w-4" /></Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </motion.div>
    </div>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Stethoscope, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { formatLocalDate, useDateFilter } from "@/lib/date-filter-context";
import { planned } from "@/lib/farm-alerts";

export const Route = createFileRoute("/_authenticated/health")({
  head: () => ({ meta: [{ title: "Health Records — PoultryOps" }] }),
  component: HealthPage,
});

type Rec = { id: string; record_date: string; disease: string | null; symptoms: string | null; treatment: string | null; vaccination: string | null; recovered: boolean; farm_id: string; notes: string | null };

function HealthPage() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);

  const { startDate, endDate } = useDateFilter();

  const { data: rows = [] } = useQuery({
    queryKey: ["health", startDate, endDate],
    queryFn: async () => {
      let q = supabase.from("health_records").select("*").order("record_date", { ascending: false });
      if (startDate && endDate) {
        q = q.gte("record_date", startDate).lte("record_date", endDate);
      }
      return (await q).data as Rec[] ?? [];
    },
  });
  const { data: farms = [] } = useQuery({ queryKey: ["farms"], queryFn: async () => (await supabase.from("farms").select("id, name")).data ?? [] });

  const add = useMutation({
    mutationFn: async (r: Partial<Rec>) => {
      const { error } = await supabase.from("health_records").insert({ ...r, owner_id: user!.id, farm_id: r.farm_id!, record_date: r.record_date! });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["health"] }); qc.invalidateQueries({ queryKey: ["dashboard"] }); qc.invalidateQueries({ queryKey: ["alerts"] }); setOpen(false); toast.success("Saved"); },
    onError: (e: Error) => toast.error(e.message),
  });
  const complete = useMutation({
    mutationFn: async (record: Rec) => {
      const vaccine = record.vaccination;
      if (!vaccine?.startsWith(planned)) return;
      const { error } = await supabase.from("health_records").update({ vaccination: vaccine.slice(planned.length) }).eq("id", record.id).eq("vaccination", vaccine);
      if (error) throw error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["health"] });
      void qc.invalidateQueries({ queryKey: ["alerts"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const toggle = useMutation({
    mutationFn: async ({ id, recovered }: { id: string; recovered: boolean }) => {
      const { error } = await supabase.from("health_records").update({ recovered }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["health"] }); void qc.invalidateQueries({ queryKey: ["alerts"] }); },
  });
  const del = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("health_records").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["health"] }); void qc.invalidateQueries({ queryKey: ["alerts"] }); },
  });

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const vaccine = String(fd.get("vaccination") || "").trim();
    const isPlanned = fd.has("planned_vaccination");
    if (isPlanned && !vaccine) { toast.error("Enter the vaccine name to schedule it."); return; }
    add.mutate({
      farm_id: String(fd.get("farm_id")), record_date: String(fd.get("record_date")),
      disease: String(fd.get("disease") || ""), symptoms: String(fd.get("symptoms") || ""),
      treatment: String(fd.get("treatment") || ""), vaccination: isPlanned ? planned + vaccine : vaccine,
      notes: String(fd.get("notes") || ""),
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="font-display text-3xl font-semibold">Health Records</h1><p className="text-sm text-muted-foreground">Diseases, treatments, vaccinations and recovery.</p></div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button disabled={farms.length === 0}><Plus className="mr-1 h-4 w-4" />New record</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>New health record</DialogTitle></DialogHeader>
            <form onSubmit={submit} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Farm</Label>
                  <Select name="farm_id" defaultValue={farms[0]?.id} required>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{farms.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div><Label>Date</Label><Input name="record_date" type="date" required defaultValue={formatLocalDate(new Date())} /></div>
                <div><Label>Disease</Label><Input name="disease" /></div>
                <div><Label htmlFor="health-vaccine">Vaccination</Label><Input id="health-vaccine" name="vaccination" /></div>
                <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="planned_vaccination" /> Schedule vaccination for the selected date</label>
                <div className="sm:col-span-2"><Label>Symptoms</Label><Textarea name="symptoms" rows={2} /></div>
                <div className="sm:col-span-2"><Label>Treatment</Label><Textarea name="treatment" rows={2} /></div>
                <div className="sm:col-span-2"><Label>Notes</Label><Input name="notes" /></div>
              </div>
              <DialogFooter><Button type="submit" disabled={add.isPending}>Save</Button></DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card p-12 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-accent text-accent-foreground"><Stethoscope className="h-6 w-6" /></div>
          <h3 className="mt-4 font-display text-lg font-semibold">No health records</h3>
          <p className="mt-1 text-sm text-muted-foreground">Log diseases, treatments and vaccinations to track flock health.</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {rows.map((r) => (
            <div key={r.id} className="rounded-2xl border border-border bg-card p-5 shadow-card">
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-xs text-muted-foreground">{r.record_date}</div>
                  <h3 className="mt-1 font-semibold">{r.disease || r.vaccination?.replace(/^\[planned\] /, "") || "Record"}</h3>
                </div>
                <Badge variant={r.recovered ? "default" : "secondary"}>{r.recovered ? "Recovered" : "Active"}</Badge>
              </div>
              {r.symptoms && <p className="mt-2 text-sm"><span className="text-muted-foreground">Symptoms:</span> {r.symptoms}</p>}
              {r.treatment && <p className="mt-1 text-sm"><span className="text-muted-foreground">Treatment:</span> {r.treatment}</p>}
              {r.vaccination && <p className="mt-1 text-sm"><span className="text-muted-foreground">{r.vaccination.startsWith(planned) ? "Scheduled vaccination:" : "Vaccination:"}</span> {r.vaccination.replace(/^\[planned\] /, "")}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {r.vaccination?.startsWith(planned) && <Button size="sm" variant="outline" disabled={complete.isPending || r.record_date > formatLocalDate(new Date())} onClick={() => complete.mutate(r)}>Mark vaccination given</Button>}
                <Button size="sm" variant="outline" onClick={() => toggle.mutate({ id: r.id, recovered: !r.recovered })}>
                  Mark {r.recovered ? "active" : "recovered"}
                </Button>
                <Button size="sm" variant="ghost" className="text-destructive" onClick={() => del.mutate(r.id)}><Trash2 className="h-4 w-4" /></Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

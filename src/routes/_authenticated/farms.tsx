import { createFileRoute } from "@tanstack/react-router";
import * as React from "react";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Plus, Pencil, Trash2, Warehouse, MapPin, Search } from "lucide-react";
import { toast } from "sonner";
import { LocationPicker } from "@/components/location-picker";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/_authenticated/farms")({
  head: () => ({ meta: [{ title: "Farms — PoultryOps" }] }),
  component: FarmsPage,
});

type Farm = {
  id: string; name: string; location: string | null; capacity: number;
  breed_type: string | null; bird_count: number; status: "active" | "inactive" | "maintenance";
};

function FarmsPage() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Farm | null>(null);
  const [locationVal, setLocationVal] = useState("");

  React.useEffect(() => {
    if (open) {
      setLocationVal(editing?.location ?? "");
    }
  }, [open, editing]);

  const { data: farms = [], isLoading } = useQuery({
    queryKey: ["farms"],
    queryFn: async () => {
      const { data, error } = await supabase.from("farms").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data as Farm[];
    },
  });

  const upsert = useMutation({
    mutationFn: async (f: Partial<Farm>) => {
      if (editing) {
        const { error } = await supabase.from("farms").update(f).eq("id", editing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("farms").insert({ ...f, owner_id: user!.id, name: f.name!, capacity: f.capacity ?? 0, bird_count: f.bird_count ?? 0 });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["farms"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      setOpen(false); setEditing(null);
      toast.success(editing ? "Farm updated" : "Farm added");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("farms").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["farms"] }); qc.invalidateQueries({ queryKey: ["dashboard"] }); toast.success("Farm deleted"); },
    onError: (e: Error) => toast.error(e.message),
  });

  const filtered = farms.filter((f) =>
    [f.name, f.location, f.breed_type].some((v) => (v ?? "").toLowerCase().includes(q.toLowerCase())),
  );

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    upsert.mutate({
      name: String(fd.get("name")),
      location: String(fd.get("location") || ""),
      capacity: Number(fd.get("capacity") || 0),
      breed_type: String(fd.get("breed_type") || ""),
      bird_count: Number(fd.get("bird_count") || 0),
      status: fd.get("status") as Farm["status"],
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">Farms</h1>
          <p className="text-sm text-muted-foreground">Manage all your poultry farms.</p>
        </div>
        <div className="flex flex-1 items-center justify-end gap-2 md:flex-none">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input className="w-full pl-9 md:w-64" placeholder="Search farms…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setEditing(null); }}>
            <DialogTrigger asChild><Button><Plus className="mr-1 h-4 w-4" />Add farm</Button></DialogTrigger>
            <DialogContent className="max-h-[calc(100dvh-1rem)] overflow-y-auto">
              <DialogHeader><DialogTitle>{editing ? "Edit farm" : "Add new farm"}</DialogTitle></DialogHeader>
              <form onSubmit={submit} className="space-y-3">
                <div><Label>Farm name</Label><Input name="name" required defaultValue={editing?.name} /></div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <Label>Location</Label>
                    <div className="mt-1">
                      <LocationPicker value={locationVal} onChange={setLocationVal} />
                    </div>
                  </div>
                  <div><Label>Breed type</Label><Input name="breed_type" defaultValue={editing?.breed_type ?? ""} placeholder="e.g. Layer, Broiler" /></div>
                  <div><Label>Capacity</Label><Input name="capacity" type="number" min={0} defaultValue={editing?.capacity ?? 0} /></div>
                  <div><Label>Bird count</Label><Input name="bird_count" type="number" min={0} defaultValue={editing?.bird_count ?? 0} /></div>
                </div>
                <div>
                  <Label>Status</Label>
                  <Select name="status" defaultValue={editing?.status ?? "active"}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="inactive">Inactive</SelectItem>
                      <SelectItem value="maintenance">Maintenance</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <DialogFooter><Button type="submit" disabled={upsert.isPending}>{editing ? "Save" : "Create"}</Button></DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-40 animate-pulse rounded-2xl bg-muted" />)}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState onAdd={() => setOpen(true)} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((f, i) => (
            <motion.div key={f.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="rounded-2xl border border-border bg-card p-5 shadow-card">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <div className="grid h-9 w-9 place-items-center rounded-lg bg-accent text-accent-foreground"><Warehouse className="h-4 w-4" /></div>
                    <div>
                      <h3 className="font-semibold leading-none">{f.name}</h3>
                      {f.location && (
                        <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                          <MapPin className="h-3 w-3" />
                          {(() => {
                            try { return JSON.parse(f.location).formatted_address; } 
                            catch { return f.location; }
                          })()}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <Badge variant={f.status === "active" ? "default" : "secondary"}>{f.status}</Badge>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-muted/60 p-2"><div className="text-xs text-muted-foreground">Birds</div><div className="font-semibold">{f.bird_count.toLocaleString()}</div></div>
                <div className="rounded-lg bg-muted/60 p-2"><div className="text-xs text-muted-foreground">Capacity</div><div className="font-semibold">{f.capacity.toLocaleString()}</div></div>
                <div className="rounded-lg bg-muted/60 p-2"><div className="text-xs text-muted-foreground">Breed</div><div className="truncate font-semibold">{f.breed_type || "—"}</div></div>
              </div>
              <div className="mt-4 flex gap-2">
                <Button variant="outline" size="sm" className="flex-1" onClick={() => { setEditing(f); setOpen(true); }}><Pencil className="mr-1 h-3.5 w-3.5" />Edit</Button>
                <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => { if (confirm(`Delete ${f.name}?`)) del.mutate(f.id); }}><Trash2 className="h-4 w-4" /></Button>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}

function EmptyState({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-card p-12 text-center">
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-accent text-accent-foreground"><Warehouse className="h-6 w-6" /></div>
      <h3 className="mt-4 font-display text-lg font-semibold">No farms yet</h3>
      <p className="mt-1 text-sm text-muted-foreground">Add your first farm to start tracking birds and production.</p>
      <Button className="mt-4" onClick={onAdd}><Plus className="mr-1 h-4 w-4" />Add farm</Button>
    </div>
  );
}

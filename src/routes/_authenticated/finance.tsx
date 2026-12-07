import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { Plus, Wallet, TrendingUp, TrendingDown, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatCard } from "@/components/stat-card";
import { useDateFilter } from "@/lib/date-filter-context";

export const Route = createFileRoute("/_authenticated/finance")({
  head: () => ({ meta: [{ title: "Finance — PoultryOps" }] }),
  component: FinancePage,
});

const COLORS = ["oklch(0.36 0.08 150)", "oklch(0.62 0.18 145)", "oklch(0.78 0.16 80)", "oklch(0.58 0.22 25)", "oklch(0.50 0.10 200)"];

function FinancePage() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [openExpense, setOpenExpense] = useState(false);
  const [openIncome, setOpenIncome] = useState(false);
  const { startDate, endDate } = useDateFilter();

  const { data: expenses = [] } = useQuery({
    queryKey: ["expenses", startDate, endDate],
    queryFn: async () => {
      let q = supabase.from("expenses").select("*").order("expense_date", { ascending: false });
      if (startDate && endDate) {
        q = q.gte("expense_date", startDate).lte("expense_date", endDate);
      }
      return (await q).data ?? [];
    }
  });

  const { data: incomes = [] } = useQuery({
    queryKey: ["incomes", startDate, endDate],
    queryFn: async () => {
      let q = supabase.from("income").select("*").order("income_date", { ascending: false });
      if (startDate && endDate) {
        q = q.gte("income_date", startDate).lte("income_date", endDate);
      }
      return (await q).data ?? [];
    }
  });

  const { data: farms = [] } = useQuery({ queryKey: ["farms"], queryFn: async () => (await supabase.from("farms").select("id, name")).data ?? [] });

  const totalExp = expenses.reduce((s, e: { amount: number }) => s + Number(e.amount), 0);
  const totalInc = incomes.reduce((s, i: { amount: number }) => s + Number(i.amount), 0);
  const profit = totalInc - totalExp;

  const expBy = Object.entries(expenses.reduce<Record<string, number>>((acc, e: { category: string; amount: number }) => { acc[e.category] = (acc[e.category] ?? 0) + Number(e.amount); return acc; }, {})).map(([name, value]) => ({ name, value }));
  const incBy = Object.entries(incomes.reduce<Record<string, number>>((acc, i: { category: string; amount: number }) => { acc[i.category] = (acc[i.category] ?? 0) + Number(i.amount); return acc; }, {})).map(([name, value]) => ({ name, value }));

  const addExp = useMutation({
    mutationFn: async (r: { category: string; amount: number; expense_date: string; description: string; farm_id?: string }) => {
      const { error } = await supabase.from("expenses").insert({ ...r, owner_id: user!.id, category: r.category as "feed" | "medicine" | "electricity" | "labour" | "misc" });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["expenses"] }); setOpenExpense(false); toast.success("Logged"); },
    onError: (e: Error) => toast.error(e.message),
  });

  const addInc = useMutation({
    mutationFn: async (r: { category: string; amount: number; income_date: string; description: string; farm_id?: string }) => {
      const { error } = await supabase.from("income").insert({ ...r, owner_id: user!.id, category: r.category as "egg_sales" | "bird_sales" | "other" });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["incomes"] }); setOpenIncome(false); toast.success("Logged"); },
    onError: (e: Error) => toast.error(e.message),
  });

  const delExp = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("expenses").delete().eq("id", id).select("id").single();
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["expenses"] }),
    onError: () => toast.error("Could not delete the expense. Refresh and try again."),
  });
  const delInc = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("income").delete().eq("id", id).select("id").single();
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["incomes"] }),
    onError: () => toast.error("Could not delete the income record. Refresh and try again."),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold">Finance</h1>
          <p className="text-sm text-muted-foreground">Expenses, income and profit analysis.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="text-xs bg-muted border border-border px-3 py-1.5 rounded font-mono text-muted-foreground">
            Filter: {startDate} to {endDate}
          </div>
          <Dialog open={openExpense} onOpenChange={setOpenExpense}>
            <DialogTrigger asChild><Button variant="outline"><Plus className="mr-1 h-4 w-4" />Expense</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Log expense</DialogTitle></DialogHeader>
              <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); addExp.mutate({ category: String(fd.get("category")), amount: Number(fd.get("amount") || 0), expense_date: String(fd.get("expense_date")), description: String(fd.get("description") || ""), farm_id: String(fd.get("farm_id") || "") || undefined }); }} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div><Label>Category</Label>
                    <Select name="category" defaultValue="feed">
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{["feed","medicine","electricity","labour","misc"].map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div><Label>Amount</Label><Input name="amount" type="number" step="0.01" min={0} required /></div>
                  <div><Label>Date</Label><Input name="expense_date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required /></div>
                  <div><Label>Farm (optional)</Label>
                    <Select name="farm_id">
                      <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                      <SelectContent>{farms.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="sm:col-span-2"><Label>Description</Label><Input name="description" /></div>
                </div>
                <DialogFooter><Button type="submit">Save</Button></DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
          <Dialog open={openIncome} onOpenChange={setOpenIncome}>
            <DialogTrigger asChild><Button><Plus className="mr-1 h-4 w-4" />Income</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Log income</DialogTitle></DialogHeader>
              <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); addInc.mutate({ category: String(fd.get("category")), amount: Number(fd.get("amount") || 0), income_date: String(fd.get("income_date")), description: String(fd.get("description") || ""), farm_id: String(fd.get("farm_id") || "") || undefined }); }} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div><Label>Category</Label>
                    <Select name="category" defaultValue="egg_sales">
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{["egg_sales","bird_sales","other"].map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div><Label>Amount</Label><Input name="amount" type="number" step="0.01" min={0} required /></div>
                  <div><Label>Date</Label><Input name="income_date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required /></div>
                  <div><Label>Farm (optional)</Label>
                    <Select name="farm_id">
                      <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                      <SelectContent>{farms.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="sm:col-span-2"><Label>Description</Label><Input name="description" /></div>
                </div>
                <DialogFooter><Button type="submit">Save</Button></DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard icon={TrendingUp} label="Total Income" value={`$${totalInc.toFixed(2)}`} tone="success" />
        <StatCard icon={TrendingDown} label="Total Expenses" value={`$${totalExp.toFixed(2)}`} tone="warning" delay={0.04} />
        <StatCard icon={Wallet} label="Net Profit" value={`$${profit.toFixed(2)}`} tone={profit >= 0 ? "success" : "danger"} delay={0.08} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <motion.div className="rounded-2xl border border-border bg-card p-5 shadow-card" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <h3 className="mb-3 font-display text-lg font-semibold">Expenses by category</h3>
          <div className="h-64">
            {expBy.length === 0 ? <Empty /> : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={expBy} dataKey="value" nameKey="name" outerRadius={80} label>
                    {expBy.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip /><Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </motion.div>
        <motion.div className="rounded-2xl border border-border bg-card p-5 shadow-card" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <h3 className="mb-3 font-display text-lg font-semibold">Income by category</h3>
          <div className="h-64">
            {incBy.length === 0 ? <Empty /> : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={incBy} dataKey="value" nameKey="name" outerRadius={80} label>
                    {incBy.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip /><Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </motion.div>
      </div>

      <Tabs defaultValue="expenses">
        <TabsList><TabsTrigger value="expenses">Expenses</TabsTrigger><TabsTrigger value="income">Income</TabsTrigger></TabsList>
        <TabsContent value="expenses"><FinanceTable rows={expenses as any} dateField="expense_date" onDelete={(id) => delExp.mutate(id)} /></TabsContent>
        <TabsContent value="income"><FinanceTable rows={incomes as any} dateField="income_date" onDelete={(id) => delInc.mutate(id)} /></TabsContent>
      </Tabs>
    </div>
  );
}

function Empty() { return <div className="grid h-full place-items-center text-sm text-muted-foreground">No data yet</div>; }

function FinanceTable({ rows, dateField, onDelete }: { rows: { id: string; expense_date?: string; income_date?: string; category: string; amount: number; description: string | null }[]; dateField: "expense_date" | "income_date"; onDelete: (id: string) => void }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      <Table>
        <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Category</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Amount</TableHead><TableHead></TableHead></TableRow></TableHeader>
        <TableBody>
          {rows.length === 0 ? <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">No records.</TableCell></TableRow> :
            rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>{r[dateField]}</TableCell>
                <TableCell className="capitalize">{r.category.replace("_", " ")}</TableCell>
                <TableCell>{r.description ?? "—"}</TableCell>
                <TableCell className="text-right font-medium">${Number(r.amount).toFixed(2)}</TableCell>
                <TableCell className="text-right"><Button variant="ghost" size="icon" className="text-destructive" onClick={() => onDelete(r.id)}><Trash2 className="h-4 w-4" /></Button></TableCell>
              </TableRow>
            ))}
        </TableBody>
      </Table>
    </div>
  );
}

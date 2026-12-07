import { SmartEntryVoice } from "@/components/smart-entry-voice";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, ClipboardPlus, Save } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { buildValues, draftRead, draftWrite, farmToday, measurements, smartEntryEnabled, type Entry, type ReviewedEntry } from "@/lib/smart-entry";

export const Route = createFileRoute("/_authenticated/smart-entry")({
  head: () => ({ meta: [{ title: "Smart Entry — POULTRA" }] }),
  component: SmartEntry,
});

const blank = (): Entry => ({ farm: "", batch: "", date: farmToday(), values: {} });

function SmartEntry() {
  const { user } = useAuth();
  if (!smartEntryEnabled) return <section className="rounded-2xl border bg-card p-6"><h1 className="text-2xl font-semibold">Smart Entry</h1><p className="mt-2 text-muted-foreground">Smart Entry needs the database migration and feature flag before it can accept records.</p><Link className="overview-link" to="/register">Open Operations Register</Link></section>;
  return user && <EntryForm key={user.id} userId={user.id} />;
}

function EntryForm({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const [entry, setEntry] = useState<Entry>(blank);
  const [review, setReview] = useState<ReviewedEntry | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [ready, setReady] = useState(false);
  const [tamil, setTamil] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const t = (english: string, tamilText: string) => tamil ? tamilText : english;
  const today = farmToday();

  useEffect(() => {
    let active = true;
    void draftRead(userId).then(saved => {
      if (!active || !saved) return;
      setEntry(saved.entry);
      setReview(saved.reviewed);
      setSent(!!saved.sent);
    }).catch(() => { if (active) setNotice("This browser could not load the local draft."); })
      .finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, [userId]);

  const context = useQuery({
    queryKey: ["smart-entry-context", userId],
    queryFn: async () => {
      const [farms, batches] = await Promise.all([
        supabase.from("farms").select("id, name").eq("owner_id", userId).order("name"),
        supabase.from("bird_batches").select("id, farm_id, batch_code").eq("owner_id", userId).order("batch_code"),
      ]);
      if (farms.error || batches.error) throw new Error("Farm context unavailable");
      return { farms: farms.data, batches: batches.data };
    },
  });
  const farms = context.data?.farms ?? [];
  const activity = useQuery({
    queryKey: ["smart-entry-activity", userId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("smart_entry_activity");
      if (error) throw error;
      return data;
    },
  });
  const activityError = activity.error;
  const databaseUnavailable = migrationMissing || (!!activityError && "code" in activityError && activityError.code === "PGRST202");
  const batches = context.data?.batches.filter(item => item.farm_id === entry.farm) ?? [];
  const authorized = farms.some(item => item.id === entry.farm) && batches.some(item => item.id === entry.batch);
  const labels: Record<string, [string, string]> = {
    context: ["Choose an authorized farm, batch and date.", "அனுமதிக்கப்பட்ட பண்ணை, கூட்டம் மற்றும் தேதியைத் தேர்ந்தெடுக்கவும்."],
    amount: ["Check the amounts and decimal precision.", "அளவுகளையும் தசம இலக்கங்களையும் சரிபார்க்கவும்."],
    today: ["Enter mortality and body weight for today.", "இறப்பு மற்றும் உடல் எடையை இன்றைய தேதிக்குப் பதிவு செய்யவும்."],
    empty: ["Enter at least one measurement.", "குறைந்தது ஒரு அளவை உள்ளிடவும்."],
  };

  async function saveDraft() {
    try {
      await draftWrite(userId, { entry, reviewed: review, sent });
      setError("");
      setNotice(t("Draft saved on this device.", "வரைவு இந்தச் சாதனத்தில் சேமிக்கப்பட்டது."));
    } catch {
      setNotice("");
      setError(t("The browser could not save the draft.", "உலாவியால் வரைவைச் சேமிக்க முடியவில்லை."));
    }
  }

  function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    setError("");
    try {
      if (!authorized) throw new Error("context");
      const values = buildValues(entry, today);
      setReview({ key: crypto.randomUUID(), entry, values });
    } catch (cause) {
      const [en, ta] = labels[cause instanceof Error ? cause.message : "context"] ?? labels.context;
      setError(t(en, ta));
    }
  }

  async function confirm() {
    if (!review || pending || databaseUnavailable) return;
    setPending(true);
    setNotice("");
    setError("");
    try {
      await draftWrite(userId, { entry: review.entry, reviewed: review, sent: true });
      setSent(true);
      const result = await supabase.rpc("commit_smart_entry", {
        p_key: review.key, p_farm: review.entry.farm, p_batch: review.entry.batch,
        p_date: review.entry.date, p_values: review.values,
      });
      if (result.error) {
        if (["22023", "42501", "PGRST202"].includes(result.error.code)) {
          await draftWrite(userId, { entry: review.entry, reviewed: review, sent: false });
          setSent(false);
        }
        if (result.error.code === "PGRST202") {
          setMigrationMissing(true);
          return;
        }
        throw new Error(result.error.message);
      }
      setEntry(blank());
      setReview(null);
      setSent(false);
      setNotice(t("Entry recorded.", "பதிவு சேமிக்கப்பட்டது.") + " " + result.data);
      await draftWrite(userId).catch(() => undefined);
      for (const key of ["dashboard", "overview-farms", "farms", "batches", "alerts", "eggs", "feed", "smart-entry-activity"]) {
        void qc.invalidateQueries({ queryKey: [key] });
      }
    } catch (cause) {
      setError((cause instanceof Error && cause.message ? cause.message + " " : "") +
        t("Retry with the same review if the result is uncertain.", "முடிவு தெரியாவிட்டால் இதே பதிவை மீண்டும் சமர்ப்பிக்கவும்."));
    } finally { setPending(false); }
  }
  return <div className="mx-auto max-w-3xl space-y-4">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="font-display text-3xl font-semibold">{t("Smart Entry", "ஒருங்கிணைந்த பதிவு")}</h1><p className="text-sm text-muted-foreground">{t("Record several farm activities together.", "பல பண்ணைச் செயல்பாடுகளை ஒன்றாகப் பதிவு செய்யவும்.")}</p></div>
      <Button variant="outline" onClick={() => setTamil(value => !value)}>{t("தமிழ்", "English")}</Button>
    </header>
    {!ready && <p role="status">{t("Loading draft…", "வரைவு ஏற்றப்படுகிறது…")}</p>}
    {context.isError && <p role="alert">{t("Farm context could not load. Reconnect to select a farm and batch.", "பண்ணை விவரங்களை ஏற்ற இணையத்துடன் இணைக்கவும்.")}</p>}
    {databaseUnavailable && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-destructive/40 bg-card p-3 text-sm">
      <p className="flex-1">{t("Smart Entry is unavailable on this database. Ask an administrator to apply the Smart Entry migration. You can still save a draft; no farm records were changed by the missing service.", "இந்தத் தரவுத்தளத்தில் ஒருங்கிணைந்த பதிவு கிடைக்கவில்லை. தரவுத்தள மாற்றத்தைச் செயல்படுத்த நிர்வாகியை அணுகவும். வரைவைச் சேமிக்கலாம்.")}</p>
      <Button type="button" variant="outline" size="sm" disabled={activity.isFetching || pending} onClick={async () => {
        const check = await activity.refetch();
        if (check.isSuccess) setMigrationMissing(false);
      }}>{t("Check again", "மீண்டும் சரிபார்")}</Button>
    </div>}
    {notice && <p role="status" className="break-words rounded-xl border bg-accent p-3 text-sm">{notice}</p>}
    {error && <p role="alert" className="rounded-xl border border-destructive/40 bg-card p-3 text-sm">{error}</p>}
    {ready && (review ? <section className="space-y-4 rounded-2xl border bg-card p-5 shadow-card">
      <h2 className="font-display text-xl font-semibold">{t("Confirm your entry", "பதிவை உறுதிசெய்யவும்")}</h2>
      <p className="text-sm">{farms.find(item => item.id === review.entry.farm)?.name ?? review.entry.farm} · {batches.find(item => item.id === review.entry.batch)?.batch_code ?? review.entry.batch} · {review.entry.date}</p>
      <dl className="divide-y rounded-lg border px-3">
        {measurements.map(field => review.values[field.key] !== undefined && <div key={field.key} className="flex justify-between gap-2 py-2 text-sm"><dt>{t(field.title, field.tamil)}</dt><dd>{review.values[field.key]} {t(field.unit, field.tamilUnit)}</dd></div>)}
      </dl>
      <p className="text-sm text-muted-foreground">{t("Mortality adjusts the farm and flock counts. Weight updates the flock. Eggs appear in Production.", "இறப்பு எண்ணிக்கையை மாற்றும். எடை கூட்டத்தில் புதுப்பிக்கப்படும். முட்டைகள் உற்பத்தியில் காணப்படும்.")}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={sent || pending} onClick={() => { setReview(null); setError(""); }}><ArrowLeft size={16} />{t("Edit", "திருத்து")}</Button>
        <Button variant="outline" disabled={pending} onClick={saveDraft}><Save size={16} />{t("Save draft", "வரைவைச் சேமி")}</Button>
        <Button disabled={pending || databaseUnavailable} onClick={confirm}><Check size={16} />{pending ? t("Submitting…", "சமர்ப்பிக்கிறது…") : sent ? t("Retry submission", "மீண்டும் சமர்ப்பி") : t("Confirm and record", "உறுதிசெய்து பதிவு செய்")}</Button>
      </div>
    </section> : <form onSubmit={preview} className="space-y-5 rounded-2xl border bg-card p-5 shadow-card">
      <section className="grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1 text-sm">{t("Farm", "பண்ணை")}<select className="overview-select" required value={entry.farm} onChange={event => setEntry({ ...entry, farm: event.target.value, batch: "" })}>
          <option value="">—</option>{farms.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label className="grid gap-1 text-sm">{t("Batch", "கூட்டம்")}<select className="overview-select" required value={entry.batch} onChange={event => setEntry({ ...entry, batch: event.target.value })}>
          <option value="">—</option>{batches.map(item => <option key={item.id} value={item.id}>{item.batch_code}</option>)}</select></label>
        <label className="grid gap-1 text-sm">{t("Operational date", "பதிவுத் தேதி")}<Input type="date" max={today} value={entry.date} required onChange={event => setEntry({ ...entry, date: event.target.value })} /></label>
      </section>
      <SmartEntryVoice t={t} onApply={values => setEntry(previous => ({ ...previous, values: { ...previous.values, ...values } }))} />
      <div className="grid gap-3 border-t pt-4 sm:grid-cols-2">
        {measurements.map(field => <label key={field.key} className="grid gap-1 text-sm">{t(field.title, field.tamil)} ({t(field.unit, field.tamilUnit)})
          <Input type="number" inputMode={field.integer ? "numeric" : "decimal"} min={field.key === "weightKg" ? "0.001" : "0"} max="1000000" step={field.integer ? "1" : "0.001"} value={entry.values[field.key] ?? ""} onChange={event => setEntry({ ...entry, values: { ...entry.values, [field.key]: event.target.value } })} />
        </label>)}
      </div>
      <p className="text-sm text-muted-foreground">{t("Leave unmeasured fields blank. Enter 0 to report an observed zero.", "அளவிடாத புலங்களை காலியாக விடவும். அளவு பூஜ்ஜியம் என்றால் 0 என உள்ளிடவும்.")}</p>
      <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={saveDraft}><Save size={16} />{t("Save draft", "வரைவைச் சேமி")}</Button>
        <Button type="submit"><ClipboardPlus size={16} />{t("Review entry", "பதிவைச் சரிபார்")}</Button></div>
    </form>)}
    <section className="rounded-2xl border bg-card p-5">
      <h2 className="font-display text-lg font-semibold">{t("Recent Smart Entries", "சமீபத்திய பதிவுகள்")}</h2>
      {activity.isError ? <p className="mt-2 text-sm text-muted-foreground">{t("The activity list is unavailable.", "செயல்பாட்டுப் பட்டியல் கிடைக்கவில்லை.")}</p>
        : activity.isPending ? <p className="mt-2 text-sm">{t("Loading entries…", "பதிவுகள் ஏற்றப்படுகின்றன…")}</p>
        : !activity.data.length ? <p className="mt-2 text-sm text-muted-foreground">{t("No submitted entries yet.", "சமர்ப்பிக்கப்பட்ட பதிவுகள் இல்லை.")}</p>
        : <ul className="mt-2 divide-y">{activity.data.map(item => {
          const values = (item.measurements ?? {}) as ReviewedEntry["values"];
          return <li key={item.id} className="py-3 text-sm">
            <p className="font-semibold">{item.operational_date} · {farms.find(farm => farm.id === item.farm_id)?.name ?? item.farm_id} · {context.data?.batches.find(batch => batch.id === item.batch_id)?.batch_code ?? item.batch_id}</p>
            <p className="text-muted-foreground">{measurements.filter(field => values[field.key] !== undefined).map(field => t(field.title, field.tamil) + ": " + values[field.key] + " " + t(field.unit, field.tamilUnit)).join(" · ")}</p>
          </li>;
        })}</ul>}
    </section>
  </div>;
}

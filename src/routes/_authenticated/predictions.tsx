import { useState, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Egg, HeartPulse, RefreshCw, ShieldAlert, Wheat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";
import { loadFarmPrediction, predictionFarms } from "@/lib/prediction-records";
import { farmToday } from "@/lib/smart-entry";

export const Route = createFileRoute("/_authenticated/predictions")({
  head: () => ({ meta: [{ title: "Predictions — POULTRA" }] }),
  component: PredictionsPage,
});

const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
function measure(value: number | null | undefined, unit: string, missing: string) {
  return value == null ? missing : `${number.format(value)} ${unit}`;
}

function Panel({ icon, title, value, description }: {
  icon: ReactNode; title: string; value: string; description: string;
}) {
  return <section className="min-w-0 rounded-2xl border bg-card p-5 shadow-card">
    <h2 className="flex items-center gap-2 font-semibold">{icon}{title}</h2>
    <p className="mt-4 text-2xl font-semibold">{value}</p>
    <p className="mt-2 text-sm text-muted-foreground">{description}</p>
  </section>;
}

function PredictionsPage() {
  const { user } = useAuth();
  const [selected, setSelected] = useState("");
  const [tamil, setTamil] = useState(false);
  const t = (en: string, ta: string) => tamil ? ta : en;
  const date = farmToday();
  const owner = user?.id ?? "";
  const farms = useQuery({
    queryKey: ["prediction-farms", owner], queryFn: () => predictionFarms(owner), enabled: !!owner,
  });
  const farmId = farms.data?.some(farm => farm.id === selected) ? selected : farms.data?.[0]?.id;
  const prediction = useQuery({
    queryKey: ["farm-prediction", owner, farmId, date],
    queryFn: () => loadFarmPrediction(owner, farmId!, date), enabled: !!owner && !!farmId,
  });
  const model = prediction.data;
  const p = model?.result;
  const missing = t("No record", "பதிவு இல்லை");
  const insufficient = t("Insufficient data", "போதிய தரவு இல்லை");
  const risk = {
    high: t("Elevated", "அதிகம்"), watch: t("Monitor", "கண்காணிக்கவும்"),
    low: t("No signal in available records", "கிடைத்த பதிவுகளில் எச்சரிக்கை இல்லை"), unknown: insufficient,
  };
  return <div className="space-y-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="font-display text-3xl font-semibold">{t("Predictions", "முன்னறிவிப்புகள்")}</h1>
        <p className="text-sm text-muted-foreground">{t(
          "Seven-day production and feed outlook, with flock risk signals from recent records.",
          "சமீபத்திய பதிவுகளிலிருந்து ஏழு நாள் உற்பத்தி, தீவன மதிப்பீடு மற்றும் கோழிக்கூட்ட அபாய அறிகுறிகள்.",
        )}</p>
      </div>
      <Button type="button" variant="outline" onClick={() => setTamil(!tamil)}>{t("தமிழ்", "English")}</Button>
    </div>
    <div className="flex flex-wrap items-end gap-3">
      <label className="grid min-w-0 gap-1 text-sm">{t("Farm", "பண்ணை")}
        <select className="overview-select max-w-full" value={farmId ?? ""} disabled={!farms.data?.length}
          onChange={event => setSelected(event.target.value)}>
          {!farmId && <option value="">—</option>}
          {farms.data?.map(farm => <option key={farm.id} value={farm.id}>{farm.name}</option>)}
        </select>
      </label>
      <Button type="button" variant="outline" disabled={!farmId || prediction.isFetching} onClick={() => void prediction.refetch()}>
        <RefreshCw size={16} aria-hidden className={prediction.isFetching ? "animate-spin" : ""} />
        {t("Re-run prediction", "மீண்டும் கணக்கிடு")}
      </Button>
    </div>
    {(farms.isFetching || prediction.isFetching) && <p role="status">{t("Loading farm records…", "பண்ணைப் பதிவுகள் ஏற்றப்படுகின்றன…")}</p>}
    {(farms.isError || prediction.isError) && <div role="alert" className="flex flex-wrap gap-3">
      <p>{t("Could not load farm records.", "பண்ணைப் பதிவுகளை ஏற்ற முடியவில்லை.")}</p>
      <Button type="button" variant="outline" onClick={() => void (farms.isError ? farms.refetch() : prediction.refetch())}>{t("Retry", "மீண்டும் முயற்சி")}</Button>
    </div>}
    {farms.data?.length === 0 && <p><Link className="underline" to="/farms">{t("Add a farm to start.", "தொடங்க ஒரு பண்ணையைச் சேர்க்கவும்.")}</Link></p>}
    {model && p && !prediction.isError && <>
      <section className="rounded-2xl border bg-card p-5 shadow-card">
        <h2 className="font-semibold">{t("Recorded inputs", "பதிவான உள்ளீடுகள்")}</h2>
        <dl className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-7">
          {[
            [t("Temperature", "வெப்பநிலை"), measure(model.latest?.temperature, "°C", missing)],
            [t("Humidity", "ஈரப்பதம்"), measure(model.latest?.humidity, "%", missing)],
            [t("Feed intake today", "இன்றைய தீவன நுகர்வு"), measure(p.todayFeed, "kg", missing)],
            [t("Flock size", "கோழிகளின் எண்ணிக்கை"), number.format(model.farm.bird_count)],
            [t("Average batch age", "கூட்டத்தின் சராசரி வயது"), measure(p.weightedAge, t("weeks", "வாரங்கள்"), missing)],
            [t("Breed", "இனம்"), model.farm.breed_type || missing],
            [t("Flagged batches", "கவனம் தேவைப்படும் கூட்டங்கள்"), number.format(p.affectedBatches)],
          ].map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-sm text-muted-foreground">{label}</dt><dd className="break-words font-semibold">{value}</dd></div>)}
        </dl>
        <p className="mt-4 text-sm text-muted-foreground">
          {model.latest && <>{t("Latest climate reading", "சமீபத்திய காலநிலைப் பதிவு")} · {model.latest.source} · {model.latest.date}. </>}
          {t("Eggs recorded today", "இன்று பதிவான முட்டைகள்")} · {measure(p.actualEggs, t("eggs", "முட்டைகள்"), missing)}.
          {model.deviceIntake && <> {t("Includes feed entries saved on this device.", "இந்தச் சாதனத்தில் சேமித்த தீவனப் பதிவுகளும் சேர்க்கப்பட்டுள்ளன.")}</>}
        </p>
      </section>
      <div className="grid gap-4 md:grid-cols-2">
        <Panel icon={<Egg size={18} aria-hidden />} title={t("Egg production", "முட்டை உற்பத்தி")}
          value={measure(p.eggForecast === null ? null : Math.round(p.eggForecast), t("eggs / day", "முட்டைகள் / நாள்"), insufficient)}
          description={p.useStressEstimate
            ? t("Estimate from prior days with similar feed and climate stress.", "இதேபோன்ற தீவன மற்றும் காலநிலை அழுத்த நாட்களின் மதிப்பீடு.")
            : t(`Baseline from ${p.eggDays} recorded days in the past week. At least 3 are needed.`, `கடந்த வாரத்தில் பதிவான ${p.eggDays} நாட்கள். குறைந்தது 3 நாட்கள் தேவை.`)} />
        <Panel icon={<Wheat size={18} aria-hidden />} title={t("Feed requirement", "தீவனத் தேவை")}
          value={measure(p.feedAverage, t("kg / day", "கிலோ / நாள்"), insufficient)}
          description={p.feedAverage === null
            ? t("Record intake on at least 3 days to estimate feed needs.", "தீவனத் தேவையை மதிப்பிட குறைந்தது 3 நாட்கள் நுகர்வைப் பதிவு செய்யவும்.")
            : t(`${number.format(p.feedAverage * 7)} kg estimated for 7 days if recent intake continues.`, `சமீபத்திய நுகர்வு தொடர்ந்தால் 7 நாட்களுக்கு ${number.format(p.feedAverage * 7)} கிலோ.`)} />
        <Panel icon={<ShieldAlert size={18} aria-hidden />} title={t("Disease risk signals", "நோய் அபாய அறிகுறிகள்")}
          value={risk[p.diseaseRisk]}
          description={t(`${p.activeHealth} unresolved symptom or disease records and ${p.affectedBatches} flagged batches. Review the Health module for details.`,
            `தீராத அறிகுறி அல்லது நோய்ப் பதிவுகள் ${p.activeHealth}. கவனம் தேவைப்படும் கூட்டங்கள் ${p.affectedBatches}.`)} />
        <Panel icon={<HeartPulse size={18} aria-hidden />} title={t("Mortality risk signals", "இறப்பு அபாய அறிகுறிகள்")}
          value={risk[p.mortalityRisk]}
          description={t(`Recorded deaths this week: ${p.recentDeaths ?? "no record"}. Signals also consider low intake, climate excursions, and flagged batches.`,
            `இந்த வாரம் பதிவான இறப்பு: ${p.recentDeaths ?? "பதிவு இல்லை"}. குறைந்த தீவனம், காலநிலை மற்றும் கூட்ட நிலையும் கணக்கில் கொள்ளப்படும்.`)} />
      </div>
      {(p.lowFeed || p.climateAlerts.length > 0) && <p role="status" className="rounded-xl border p-3 text-sm">
        {p.lowFeed && t("Today’s recorded intake is below its recent baseline. ", "இன்றைய தீவன நுகர்வு சமீபத்திய சராசரியை விட குறைவு. ")}
        {p.climateAlerts.length > 0 && <>{t("Climate signals today", "இன்றைய காலநிலை அறிகுறிகள்")} · {p.climateAlerts.join(", ")}.</>}
      </p>}
      {(p.eggForecast !== null || p.feedAverage !== null) && <section className="overflow-x-auto rounded-2xl border bg-card p-5">
        <h2 className="font-semibold">{t("Seven-day outlook", "ஏழு நாள் முன்னறிவிப்பு")}</h2>
        <table className="mt-3 w-full text-left text-sm">
          <thead><tr><th scope="col">{t("Date", "தேதி")}</th><th scope="col">{t("Estimated eggs", "மதிப்பிட்ட முட்டைகள்")}</th><th scope="col">{t("Estimated feed", "மதிப்பிட்ட தீவனம்")}</th></tr></thead>
          <tbody>{p.nextWeek.map(day => <tr className="border-t" key={day.date}>
            <th scope="row" className="py-2 font-normal">{day.date}</th>
            <td>{day.eggs === null ? "—" : number.format(Math.round(day.eggs))}</td>
            <td>{measure(day.feed, "kg", "—")}</td>
          </tr>)}</tbody>
        </table>
      </section>}
      <p className="text-xs text-muted-foreground">{t(
        "Method: recorded-day averages and farm signal checks. Risk labels are screening signals. The seven-day outlook assumes recent conditions continue.",
        "முறை: பதிவான நாட்களின் சராசரியும் பண்ணை அறிகுறிகளும். அபாய நிலைகள் கண்காணிப்புக்கானவை. சமீபத்திய நிலை தொடரும் என்ற கருதுகோளில் ஏழு நாள் மதிப்பீடு செய்யப்படுகிறது.",
      )}</p>
    </>}
  </div>;
}

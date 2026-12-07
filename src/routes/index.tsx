import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "motion/react";
import { Bird, LineChart, ShieldCheck, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Poultra — Smart Poultry Monitoring" },
      { name: "description", content: "AI-powered poultry farm dashboard: flocks, feed, eggs, health, and finance in one place." },
      { property: "og:title", content: "Poultra — Smart Poultry Monitoring" },
      { property: "og:description", content: "AI-powered poultry farm dashboard: flocks, feed, eggs, health, and finance in one place." },
    ],
  }),
  component: Landing,
});

function Landing() {
  return (
    <div className="min-h-screen bg-hero">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-2">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-gradient-primary text-primary-foreground shadow-elegant">
            <Bird className="h-5 w-5" />
          </div>
          <span className="font-display text-lg font-semibold">Poultra</span>
        </div>
        <div className="flex gap-2">
          <Link to="/auth"><Button variant="ghost">Sign in</Button></Link>
          <Link to="/auth"><Button>Get started</Button></Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 pb-20 pt-12">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground shadow-card">
            <Sparkles className="h-3.5 w-3.5 text-primary" /> AI-powered insights for modern farms
          </span>
          <h1 className="mt-6 font-display text-5xl font-semibold tracking-tight md:text-6xl">
            Smart <span className="bg-gradient-primary bg-clip-text text-transparent">Poultry</span> Monitoring
          </h1>
          <p className="mt-5 text-lg text-muted-foreground">
            Track flocks, feed, eggs, health and finance in one beautiful dashboard. Real-time
            environmental alerts, AI forecasting, and exportable reports.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to="/auth"><Button size="lg" className="shadow-elegant">Launch dashboard</Button></Link>
            <a href="#features"><Button size="lg" variant="outline">Explore features</Button></a>
          </div>
        </motion.div>

        <div id="features" className="mt-20 grid gap-6 md:grid-cols-3">
          {[
            { icon: Bird, title: "Flock & batch management", desc: "Track birds, breeds, vaccinations and health status per batch." },
            { icon: LineChart, title: "Production analytics", desc: "Daily, weekly, monthly egg trends with rich visualisations." },
            { icon: ShieldCheck, title: "Smart alerts", desc: "Temperature, humidity, low-feed and disease alerts in real-time." },
          ].map((f, i) => (
            <motion.div key={f.title} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 * i }} className="rounded-2xl border border-border bg-card p-6 shadow-card">
              <div className="grid h-10 w-10 place-items-center rounded-lg bg-accent text-accent-foreground">
                <f.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-semibold">{f.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{f.desc}</p>
            </motion.div>
          ))}
        </div>
      </main>
    </div>
  );
}

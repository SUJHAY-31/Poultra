import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Settings — PoultryOps" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const { user, roles } = useAuth();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle().then(({ data }) => setName(data?.display_name ?? ""));
    setDark(document.documentElement.classList.contains("dark"));
  }, [user]);

  const saveProfile = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.from("profiles").upsert({ id: user!.id, display_name: name });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Profile saved");
  };

  const changePw = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const password = String(fd.get("password"));
    if (password.length < 8) return toast.error("Use at least 8 characters");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Password updated");
    (e.currentTarget as HTMLFormElement).reset();
  };

  const toggleDark = () => {
    document.documentElement.classList.toggle("dark");
    setDark(document.documentElement.classList.contains("dark"));
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold">Settings</h1>
        <p className="text-sm text-muted-foreground">Profile, password and preferences.</p>
      </div>

      <section className="rounded-2xl border border-border bg-card p-6 shadow-card">
        <h2 className="font-display text-lg font-semibold">Profile</h2>
        <p className="text-xs text-muted-foreground">Signed in as {user?.email} · roles: {roles.join(", ") || "none"}</p>
        <form onSubmit={saveProfile} className="mt-4 space-y-3">
          <div><Label>Display name</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
          <Button type="submit" disabled={busy}>Save</Button>
        </form>
      </section>

      <section className="rounded-2xl border border-border bg-card p-6 shadow-card">
        <h2 className="font-display text-lg font-semibold">Change password</h2>
        <form onSubmit={changePw} className="mt-4 space-y-3">
          <div><Label>New password</Label><Input name="password" type="password" minLength={8} required /></div>
          <Button type="submit" disabled={busy}>Update password</Button>
        </form>
      </section>

      <section className="rounded-2xl border border-border bg-card p-6 shadow-card">
        <h2 className="font-display text-lg font-semibold">Appearance</h2>
        <div className="mt-4 flex items-center justify-between">
          <div>
            <div className="font-medium">Dark mode</div>
            <p className="text-xs text-muted-foreground">Reduce glare in low light.</p>
          </div>
          <Button variant="outline" onClick={toggleDark}>{dark ? "Switch to light" : "Switch to dark"}</Button>
        </div>
      </section>
    </div>
  );
}

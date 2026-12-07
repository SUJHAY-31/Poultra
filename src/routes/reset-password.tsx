import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, LockKeyhole, Mail } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";

export const Route = createFileRoute("/reset-password")({
  validateSearch: (search: Record<string, unknown>) => ({ recovery: search.recovery === 1 || search.recovery === "1" || search.recovery === true }),
  head: () => ({ meta: [{ title: "Reset password — POULTRA" }, { name: "referrer", content: "no-referrer" }] }),
  component: PasswordRecovery,
});

function PasswordRecovery() {
  const { recovery } = Route.useSearch();
  return <main className="grid min-h-dvh place-items-center bg-background px-4 py-8">
    {recovery ? <ChoosePassword /> : <RequestReset />}
  </main>;
}

function RequestReset() {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const [busy, setBusy] = useState(false);
  const [requested, setRequested] = useState(false);
  const [error, setError] = useState("");
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const email = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    if (!email) return;
    setBusy(true);
    setError("");
    try {
      const { error: failure } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: new URL("/reset-password?recovery=1", window.location.origin).href,
      });
      if (failure) {
        setError(failure.status === 429 ? "Too many requests. Wait a few minutes and try again." : "We couldn’t request a reset email. Try again shortly.");
        return;
      }
      setRequested(true);
    } catch {
      setError("We couldn’t reach the sign-in service. Check your connection and try again.");
    } finally { setBusy(false); }
  }
  return <section className="w-full max-w-md space-y-5 rounded-2xl border bg-card p-6 shadow-card sm:p-8">
    <span className="grid size-11 place-items-center rounded-xl bg-accent text-primary"><Mail size={20} aria-hidden="true" /></span>
    <h1 className="font-display text-2xl font-semibold">Reset your password</h1>
    {requested ? <div role="status" className="rounded-xl border bg-accent p-3 text-sm">If an account exists for that email, you’ll receive a reset link. Check your inbox and spam folder.</div>
      : <form className="space-y-4" onSubmit={send}>
        <p className="text-sm text-muted-foreground">Enter the email address you use to sign in to POULTRA.</p>
        <label className="grid gap-2 text-sm font-medium">Email<Input required name="email" type="email" maxLength={254} autoComplete="email" /></label>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="w-full" disabled={!hydrated || busy}>{busy ? "Requesting…" : "Send reset link"}</Button>
      </form>}
    <Link className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline" to="/auth"><ArrowLeft size={16} /> Back to sign in</Link>
  </section>;
}

function ChoosePassword() {
  const { recoveryUserId, user } = useAuth();
  const [status, setStatus] = useState<"checking" | "ready" | "invalid" | "done">("checking");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let recovered = false;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" && session) {
        recovered = true;
        setStatus("ready");
      } else if (event === "INITIAL_SESSION" && !recovered) {
        setStatus("invalid");
      } else if (event === "SIGNED_OUT" && recovered) {
        setStatus(current => current === "done" ? "done" : "invalid");
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  const ready = status === "ready" || (status !== "done" && !!user && user.id === recoveryUserId);

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || busy) return;
    const fields = new FormData(event.currentTarget);
    const password = String(fields.get("password") ?? "");
    if (password.length < 8 || password.length > 128) {
      setError("Use a password with 8 to 128 characters.");
      return;
    }
    if (password !== fields.get("confirm")) {
      setError("The passwords don’t match.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { error: failure } = await supabase.auth.updateUser({ password });
      if (failure) {
        if (failure.status === 401 || failure.code === "session_not_found") setStatus("invalid");
        else setError(failure.message);
        return;
      }
      setStatus("done");
      const { error: signOutFailure } = await supabase.auth.signOut({ scope: "global" });
      if (signOutFailure) {
        await supabase.auth.signOut({ scope: "local" });
        setError("The password was changed. Other sessions may still be signed in.");
      }
    } catch {
      setError("The request could not be completed. Check your connection and try again.");
    } finally { setBusy(false); }
  }

  return <section className="w-full max-w-md space-y-5 rounded-2xl border bg-card p-6 shadow-card sm:p-8">
    <span className="grid size-11 place-items-center rounded-xl bg-accent text-primary"><LockKeyhole size={20} aria-hidden="true" /></span>
    <h1 className="font-display text-2xl font-semibold">Choose a new password</h1>
    {status === "checking" && !ready && <p role="status">Checking your recovery link…</p>}
    {status === "invalid" && !ready && <p role="alert" className="text-sm">This reset link is missing, expired, or already used. Request a new link.</p>}
    {status === "done" && <p role="status" className="rounded-xl border bg-accent p-3 text-sm">Password changed. You can sign in with your new password.</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {ready && <form className="space-y-4" onSubmit={updatePassword}>
      <label className="grid gap-2 text-sm font-medium">New password<Input required name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} /></label>
      <label className="grid gap-2 text-sm font-medium">Confirm password<Input required name="confirm" type="password" autoComplete="new-password" minLength={8} maxLength={128} /></label>
      <Button type="submit" disabled={busy} className="w-full">{busy ? "Saving…" : "Change password"}</Button>
    </form>}
    {status === "invalid" && !ready
      ? <Link className="text-sm font-semibold text-primary underline" to="/reset-password" search={{ recovery: false }}>Request a new reset link</Link>
      : <Link className="text-sm font-semibold text-primary underline" to="/auth">Back to sign in</Link>}
  </section>;
}

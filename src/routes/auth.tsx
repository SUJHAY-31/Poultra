import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import "./auth-motion.css";
import { Eye, EyeOff, Lock, User, ShieldCheck, Pause, Play } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — Poultra" },
      {
        name: "description",
        content:
          "Sign in to Poultra — AI-Powered Poultry Management for a Smarter Tomorrow.",
      },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const nav = useNavigate();
  const { user, loading, recoveryUserId } = useAuth();
  const reduceMotion = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const suggestedEmail = /@gamil\.com$/i.test(email.trim()) ? email.trim().replace(/@gamil\.com$/i, "@gmail.com") : null;

  useEffect(() => {
    if (loading || !user) return;
    if (user.id === recoveryUserId) {
      void nav({ to: "/reset-password", search: { recovery: true }, replace: true });
    } else {
      void nav({ to: "/dashboard", replace: true });
    }
  }, [user, loading, nav, recoveryUserId]);

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setLoginError("");
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) {
      setLoginError(error.code === "invalid_credentials" || error.message === "Invalid login credentials"
        ? "Sign-in failed. Check the exact email address you registered with and your password."
        : error.message);
      return;
    }
    toast.success("Welcome back!");
    nav({ to: "/dashboard", replace: true });
  };

  const handleSignUp = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (password.length < 8) return toast.error("Password must be at least 8 characters");
    setBusy(true);
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/dashboard`,
        data: { display_name: name },
      },
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Account created — signing you in…");
    const { error: e2 } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (!e2) nav({ to: "/dashboard", replace: true });
  };

  const handleGoogleLogin = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/dashboard` },
    });
    if (error) toast.error(error.message);
  };

  return (
    <>
      <style>{`
        .auth-page {
          display: flex;
          width: 100%;
          min-height: 100dvh;
          font-family: 'Inter', ui-sans-serif, system-ui, sans-serif;
          background: var(--background);
        }

        /* LEFT — full image, no crop, white bg matches image edges */
        .auth-left {
          flex: 1 1 52%;
          min-width: 0;
          background: #ffffff;
          display: flex;
          align-items: center;
          justify-content: flex-start;
        }
        .auth-left img {
          width: 100%;
          max-height: 100dvh;
          display: block;
          object-fit: contain;
        }

        /* RIGHT — fills remaining 45%, centres card */
        .auth-right {
          flex: 1 1 48%;
          min-width: 0;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 0;
          overflow-y: auto;
          padding: max(1.5rem, env(safe-area-inset-top)) max(1.5rem, env(safe-area-inset-right)) max(1.5rem, env(safe-area-inset-bottom)) max(1.5rem, env(safe-area-inset-left));
          box-sizing: border-box;
          background: var(--background);
        }

        .auth-card {
          width: 100%;
          max-width: 400px;
          background: #ffffff;
          border-radius: 1.25rem;
          padding: 2.25rem 2rem 2rem;
          box-shadow: 0 2px 32px rgba(0,0,0,0.07);
          border: 1px solid #e8e8e8;
          box-sizing: border-box;
        }

        .auth-card h2 {
          text-align: center;
          font-size: 1.55rem;
          font-weight: 800;
          color: #111;
          margin: 0 0 0.25rem;
          font-family: 'Space Grotesk', ui-sans-serif, sans-serif;
        }
        .auth-card .subtitle {
          text-align: center;
          font-size: 0.82rem;
          color: #999;
          margin: 0 0 1.6rem;
        }

        .field-label {
          display: block;
          font-size: 0.78rem;
          font-weight: 600;
          color: #555;
          margin-bottom: 0.35rem;
        }
        .input-row {
          display: flex;
          align-items: center;
          gap: 0.55rem;
          border: 1.5px solid #e2e2e2;
          border-radius: 0.6rem;
          padding: 0.6rem 0.85rem;
          background: #fafafa;
          margin-bottom: 1rem;
          transition: border-color 0.2s;
        }
        .input-row:focus-within {
          border-color: #3c8c3c;
          background: #fff;
        }
        .input-row input {
          flex: 1;
          border: none;
          background: transparent;
          outline: none;
          font-size: 0.86rem;
          color: #222;
          min-width: 0;
          font-family: inherit;
        }
        .input-row input::placeholder { color: #c0c0c0; }
        .input-icon { color: #c8c8c8; flex-shrink: 0; }
        .eye-btn {
          background: none;
          border: none;
          padding: 0;
          cursor: pointer;
          color: #bbb;
          display: flex;
          align-items: center;
          flex-shrink: 0;
        }

        .submit-btn {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 0.5rem;
          background: #2d7a2d;
          color: #fff;
          border: none;
          border-radius: 0.65rem;
          padding: 0.88rem;
          font-size: 0.95rem;
          font-weight: 700;
          cursor: pointer;
          transition: background 0.2s;
          font-family: inherit;
          margin-bottom: 1.2rem;
        }
        .submit-btn:hover:not(:disabled) { background: #256325; }
        .submit-btn:disabled { background: #78b878; cursor: not-allowed; }

        .divider {
          display: flex;
          align-items: center;
          gap: 0.7rem;
          margin-bottom: 1.1rem;
        }
        .divider-line { flex: 1; height: 1px; background: #ebebeb; }
        .divider-text { font-size: 0.76rem; color: #ccc; }

        .google-btn {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 0.6rem;
          background: #fff;
          border: 1.5px solid #e2e2e2;
          border-radius: 0.65rem;
          padding: 0.78rem;
          font-size: 0.88rem;
          font-weight: 600;
          color: #333;
          cursor: pointer;
          transition: border-color 0.2s, box-shadow 0.2s;
          font-family: inherit;
          margin-bottom: 1.2rem;
        }
        .google-btn:hover {
          border-color: #bbb;
          box-shadow: 0 2px 10px rgba(0,0,0,0.06);
        }

        .switch-text {
          text-align: center;
          font-size: 0.82rem;
          color: #999;
          margin: 0;
        }
        .switch-btn {
          background: none;
          border: none;
          color: #2d7a2d;
          font-weight: 700;
          cursor: pointer;
          font-size: 0.82rem;
          padding: 0;
          font-family: inherit;
        }

        .security-badge {
          display: flex;
          align-items: center;
          gap: 0.45rem;
          margin-top: 1.25rem;
          color: #c0c0c0;
          font-size: 0.75rem;
        }
        .badge-dot { color: #ddd; }
        .auth-mobile-brand { display: none; }
        .auth-page, .auth-left, .auth-right { background: #fff; }
        .auth-left { flex: 0 1 auto; }
        .auth-left img {
          width: auto;
          max-width: 56vw;
          max-height: 100dvh;
        }
        .auth-card { max-width: 428px; border-color: #dae6de; box-shadow: 0 20px 55px -35px #16482b80; }
        .auth-card .subtitle { color: #596b61; }
        .input-row { border-color: #d9e4db; background: #f8fbf8; }
        .input-icon, .eye-btn { color: #537363; }
        .submit-btn { background: #14532d; }
        .switch-text { color: #596b61; }

        @media (max-width: 767px) {
          .auth-left { display: none; }
          .auth-right { justify-content: flex-start; }
          .auth-mobile-brand {
            display: flex;
            align-items: center;
            gap: .6rem;
            margin: 1rem 0 1.25rem;
            color: #14532d;
            font-size: 1.25rem;
            font-weight: 800;
            letter-spacing: .05em;
          }
          .auth-card { padding: 1.5rem clamp(.9rem, 5vw, 1.5rem); }
          .input-row input { font-size: 1rem; }
          .eye-btn { min-width: 32px; min-height: 28px; justify-content: center; }
        }
      `}</style>

      <div className="auth-page">
        {/* ── LEFT: Your exact image, fills full height ── */}
        <div className="auth-left">
          <img src="/farm-bg.png" alt="Poultra — AI-Powered Poultry Management" />
        </div>

        {/* ── RIGHT: Login card ── */}
        <div className="auth-right">
          <div className={paused ? "auth-motion auth-motion-paused" : "auth-motion"} aria-hidden="true">
            <div className="auth-motion-light" />
            <div className="auth-motion-orbits"><i /><i /><i /></div>
            <div className="auth-motion-sphere" />
            <div className="auth-motion-crystal" />
          </div>
          <div className="auth-mobile-brand"><img width={32} height={32} src="/icon-192.png" alt="" />POULTRA</div>
          <motion.div
            className="auth-card"
            initial={reduceMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
          >
            <h2>{mode === "login" ? "Welcome Back!" : "Create Account"}</h2>
            <p className="subtitle">
              {mode === "login"
                ? "Sign in to continue to your account"
                : "Join Poultra and manage your farm smarter"}
            </p>

            <form onSubmit={mode === "login" ? handleLogin : handleSignUp}>
              {/* Full Name — sign-up only */}
              {mode === "signup" && (
                <>
                  <label className="field-label" htmlFor="auth-name">Full Name</label>
                  <div className="input-row">
                    <User className="input-icon" size={15} />
                    <input
                      id="auth-name"
                      autoComplete="name"
                      type="text"
                      placeholder="Enter your full name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                  </div>
                </>
              )}

              {/* Email or Phone */}
              <label className="field-label" htmlFor="auth-email">Email</label>
              <div className="input-row">
                <User className="input-icon" size={15} />
                <input
                  id="auth-email"
                  type="email"
                  placeholder="Enter your email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                />
              </div>

              {suggestedEmail && (
                <button type="button" className="mb-4 rounded-sm text-sm font-semibold text-primary underline" onClick={() => setEmail(suggestedEmail)}>
                  Use @gmail.com
                </button>
              )}

              {/* Password */}
              <label className="field-label" htmlFor="auth-password">Password</label>
              <div className="input-row">
                <Lock className="input-icon" size={15} />
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                />
                <button
                  type="button"
                  className="eye-btn"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <Eye size={15} /> : <EyeOff size={15} />}
                </button>
              </div>

              {mode === "login" && loginError && <p role="alert" className="mb-4 rounded-md border border-destructive/30 bg-destructive/10 p-2.5 text-sm text-destructive">{loginError}</p>}
              {mode === "login" && <div className="mb-3 text-right"><Link to="/reset-password" search={{ recovery: false }} className="text-sm font-semibold text-primary underline">Forgot password?</Link></div>}
              {/* Submit */}
              <button type="submit" className="submit-btn" disabled={busy}>
                {busy ? "Please wait…" : mode === "login" ? "Log In" : "Create Account"}
                {!busy && (
                  <svg width="15" height="15" viewBox="0 0 15 15" fill="none">
                    <path d="M2.5 7.5h10M8.5 3.5l4 4-4 4" stroke="white" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </button>
            </form>

            {/* Divider */}
            <div className="divider">
              <div className="divider-line" />
              <span className="divider-text">or</span>
              <div className="divider-line" />
            </div>

            {/* Google */}
            <button type="button" className="google-btn" onClick={handleGoogleLogin}>
              <svg width="17" height="17" viewBox="0 0 18 18">
                <path d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615Z" fill="#4285F4" />
                <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18Z" fill="#34A853" />
                <path d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332Z" fill="#FBBC05" />
                <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58Z" fill="#EA4335" />
              </svg>
              Continue with Google
            </button>

            {/* Switch mode */}
            <p className="switch-text">
              {mode === "login" ? (
                <>Don&apos;t have an account?{" "}
                  <button type="button" className="switch-btn" onClick={() => setMode("signup")}>Sign up</button>
                </>
              ) : (
                <>Already have an account?{" "}
                  <button type="button" className="switch-btn" onClick={() => setMode("login")}>Log In</button>
                </>
              )}
            </p>
          </motion.div>

          {/* Security badge */}
          <div className="security-badge">
            <ShieldCheck size={13} />
            <span>Secure</span>
            <span className="badge-dot">·</span>
            <span>Reliable</span>
            <span className="badge-dot">·</span>
            <span>Intelligent</span>
          </div>
          <button type="button" className="auth-motion-toggle" onClick={() => setPaused(value => !value)}>
            {paused ? <Play size={13} aria-hidden="true" /> : <Pause size={13} aria-hidden="true" />}
            {paused ? "Resume background motion" : "Pause background motion"}
          </button>
        </div>
      </div>
    </>
  );
}

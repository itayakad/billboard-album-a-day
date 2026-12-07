import { useState } from "react";
import { MIN_PASSWORD, checkForm } from "../lib/account";

export type AuthMode = "signin" | "signup" | "forgot" | "reset";

/** Each action resolves to a message to show, or null on success (the app takes over from there). */
export interface AuthActions {
  google: () => Promise<string | null>;
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (email: string, password: string) => Promise<string | null>;
  forgot: (email: string) => Promise<string>;
  reset: (password: string) => Promise<string | null>;
}

interface Props {
  initialMode?: AuthMode;
  actions: AuthActions;
  /** sign-in/up/reset succeeded */
  onDone: () => void;
}

const COPY: Record<AuthMode, { title: string; sub: string; submit: string }> = {
  signin: { title: "Welcome back", sub: "Sign in to get your ratings on this device.", submit: "Sign in" },
  signup: {
    title: "Create your account",
    sub: "Keep your ratings, streak and game results on every device.",
    submit: "Create account",
  },
  forgot: { title: "Reset your password", sub: "We'll email you a link to set a new one.", submit: "Send link" },
  reset: { title: "Set a new password", sub: "Choose a password for your account.", submit: "Save password" },
};

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  );
}

export function AuthScreen({ initialMode = "signin", actions, onDone }: Props) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null);
  const copy = COPY[mode];
  const needsEmail = mode !== "reset";
  const needsPassword = mode !== "forgot";

  const go = (m: AuthMode) => {
    setMode(m);
    setMsg(null);
    setPassword("");
  };

  const submit = async () => {
    const bad = mode === "reset" ? null : checkForm(email, needsPassword ? password : null);
    if (bad) return setMsg({ text: bad, error: true });
    setBusy(true);
    setMsg(null);
    let res: string | null;
    if (mode === "signin") res = await actions.signIn(email, password);
    else if (mode === "signup") res = await actions.signUp(email, password);
    else if (mode === "reset") res = await actions.reset(password);
    else {
      setMsg({ text: await actions.forgot(email), error: false });
      setBusy(false);
      return;
    }
    setBusy(false);
    if (res === null) return onDone();
    // sign-up's "check your email" is good news, not an error
    setMsg({ text: res, error: !/^Almost done/.test(res) });
  };

  const google = async () => {
    setBusy(true);
    setMsg(null);
    const res = await actions.google();
    setBusy(false);
    if (res) setMsg({ text: res, error: true });
  };

  return (
    <div className="auth">
      <h2 className="auth-title">{copy.title}</h2>
      <p className="auth-sub">{copy.sub}</p>

      {(mode === "signin" || mode === "signup") && (
        <>
          <button type="button" className="auth-google" disabled={busy} onClick={() => void google()}>
            <GoogleLogo />
            Continue with Google
          </button>
          <div className="auth-or">
            <span>or</span>
          </div>
        </>
      )}

      <form
        className="auth-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {needsEmail && (
          <input
            type="email"
            aria-label="Email"
            placeholder="Email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        )}
        {needsPassword && (
          <div className="auth-pw">
            <input
              type={show ? "text" : "password"}
              aria-label="Password"
              placeholder={mode === "signin" ? "Password" : `Password (${MIN_PASSWORD}+ characters)`}
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              className="auth-show"
              aria-label={show ? "Hide password" : "Show password"}
              onClick={() => setShow((s) => !s)}
            >
              {show ? "Hide" : "Show"}
            </button>
          </div>
        )}
        {mode === "signin" && (
          <button type="button" className="link auth-forgot" onClick={() => go("forgot")}>
            Forgot password?
          </button>
        )}
        {msg && (
          <p className={`auth-msg${msg.error ? " error" : ""}`} role={msg.error ? "alert" : "status"}>
            {msg.text}
          </p>
        )}
        <button type="submit" className="auth-submit" disabled={busy}>
          {busy ? "…" : copy.submit}
        </button>
      </form>

      {mode !== "reset" && (
        <p className="auth-switch">
          {mode === "signup" ? (
            <>
              Already have an account?{" "}
              <button type="button" className="link" onClick={() => go("signin")}>
                Sign in
              </button>
            </>
          ) : mode === "forgot" ? (
            <button type="button" className="link" onClick={() => go("signin")}>
              Back to sign in
            </button>
          ) : (
            <>
              Don't have an account?{" "}
              <button type="button" className="link" onClick={() => go("signup")}>
                Create one
              </button>
            </>
          )}
        </p>
      )}
    </div>
  );
}

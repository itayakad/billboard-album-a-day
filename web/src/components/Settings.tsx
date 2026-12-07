import { useState } from "react";
import { PROVIDERS, type AppState, type Provider } from "../types";
import { defaultUnit } from "../lib/units";
import { exportJson, importJson } from "../lib/storage";
import type { Account } from "../lib/account";

interface Props {
  state: AppState;
  onProvider: (p: Provider) => void;
  onUnit: (u: "F" | "C") => void;
  onImport: (s: AppState) => void;
  onReset: () => void;
  /** null until the backup has connected (or if it can't) */
  account?: Account | null;
  /** Each returns an error/status message to show, or null when the page is leaving for Google. */
  onGoogle?: () => Promise<string | null>;
  onEmail?: (email: string) => Promise<string>;
  onSignOut?: () => Promise<void>;
}

export function Settings({
  state,
  onProvider,
  onUnit,
  onImport,
  onReset,
  account,
  onGoogle,
  onEmail,
  onSignOut,
}: Props) {
  const [msg, setMsg] = useState("");
  const [email, setEmail] = useState("");
  const [authMsg, setAuthMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<string | null | void>) => {
    setBusy(true);
    setAuthMsg("");
    const m = await f();
    setAuthMsg(m ?? "");
    setBusy(false);
  };
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="settings">
      <h3>Music provider</h3>
      <div className="row provider-row">
        {(Object.keys(PROVIDERS) as Provider[]).map((p) => (
          <button key={p} className={state.provider === p ? "selected" : "secondary"} onClick={() => onProvider(p)}>
            {PROVIDERS[p].label}
          </button>
        ))}
      </div>

      <h3>Temperature</h3>
      <div className="row provider-row">
        {(["F", "C"] as const).map((u) => (
          <button
            key={u}
            className={(state.unit ?? defaultUnit()) === u ? "selected" : "secondary"}
            onClick={() => onUnit(u)}
          >
            {u === "F" ? "Fahrenheit (°F)" : "Celsius (°C)"}
          </button>
        ))}
      </div>

      <h3>Account</h3>
      {account && !account.anonymous ? (
        <>
          <p className="muted small">
            Signed in{account.email ? ` as ${account.email}` : ""}. Your ratings sync across your devices.
          </p>
          <div className="row">
            <button className="secondary" disabled={busy} onClick={() => onSignOut && void run(onSignOut)}>
              Sign out
            </button>
          </div>
        </>
      ) : account ? (
        <>
          <p className="muted small">Your ratings are backed up. Sign in to keep them on all your devices.</p>
          <div className="row">
            <button disabled={busy} onClick={() => onGoogle && void run(onGoogle)}>
              Continue with Google
            </button>
          </div>
          <form
            className="row account-email"
            onSubmit={(e) => {
              e.preventDefault();
              if (onEmail) void run(() => onEmail(email));
            }}
          >
            <input
              type="email"
              placeholder="you@example.com"
              aria-label="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <button className="secondary" type="submit" disabled={busy || !email}>
              Email me a link
            </button>
          </form>
        </>
      ) : (
        <p className="muted small">Your ratings live in this browser. Sign-in appears once the backup connects.</p>
      )}
      {authMsg && <p className="muted small">{authMsg}</p>}

      <h3>Backup file</h3>
      <p className="muted small">Export your ratings to a file, or import one.</p>
      <div className="row">
        <button onClick={() => exportJson(state)}>Export</button>
        <label className="button secondary">
          Import
          <input
            type="file"
            accept="application/json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                onImport(await importJson(f));
                setMsg("Imported.");
              } catch (err) {
                setMsg((err as Error).message);
              }
              e.target.value = "";
            }}
          />
        </label>
      </div>
      {msg && <p className="muted small">{msg}</p>}

      <h3>Reset</h3>
      {confirmReset ? (
        <div className="row">
          <button
            className="danger"
            onClick={() => {
              onReset();
              setConfirmReset(false);
            }}
          >
            Yes, erase my ratings
          </button>
          <button className="secondary" onClick={() => setConfirmReset(false)}>
            Cancel
          </button>
        </div>
      ) : (
        <button className="secondary" onClick={() => setConfirmReset(true)}>
          Erase my ratings…
        </button>
      )}
    </div>
  );
}

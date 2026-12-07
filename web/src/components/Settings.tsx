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
  /** opens the sign-in / create-account screen */
  onOpenAccount?: () => void;
  onSignOut?: () => Promise<void>;
}

export function Settings({ state, onProvider, onUnit, onImport, onReset, account, onOpenAccount, onSignOut }: Props) {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="settings">
      <h3>Music provider</h3>
      <div className="row provider-row">
        {(Object.keys(PROVIDERS) as Provider[]).map((p) => (
          <button
            key={p}
            className={(state.provider ?? "spotify") === p ? "selected" : "secondary"}
            onClick={() => onProvider(p)}
          >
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
            <button
              className="secondary"
              disabled={busy}
              onClick={() => {
                if (!onSignOut) return;
                setBusy(true);
                void onSignOut().finally(() => setBusy(false));
              }}
            >
              Sign out
            </button>
          </div>
        </>
      ) : account ? (
        <>
          <p className="muted small">Sign in to keep your ratings, streak and game results on all your devices.</p>
          <div className="row">
            <button onClick={onOpenAccount}>Sign in</button>
          </div>
        </>
      ) : (
        <p className="muted small">Your ratings live in this browser. Sign-in appears once the backup connects.</p>
      )}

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

import { useState } from "react";
import { PROVIDERS, type AppState, type Provider } from "../types";
import { defaultUnit } from "../lib/units";
import type { Account } from "../lib/account";
import { ProviderLogo } from "./ProviderLogo";

interface Props {
  state: AppState;
  onProvider: (p: Provider) => void;
  onUnit: (u: "F" | "C") => void;
  /** null until the backup has connected (or if it can't) */
  account?: Account | null;
  /** opens the sign-in screen */
  onOpenAccount?: () => void;
  onSignOut?: () => Promise<void>;
  /** erases this device's ratings and deletes the account and everything stored with it */
  onDeleteAccount: () => Promise<void>;
}

/** Settings: each setting is one row, its label on the left and its choices on the right. */
export function Settings({ state, onProvider, onUnit, account, onOpenAccount, onSignOut, onDeleteAccount }: Props) {
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const run = (f?: () => Promise<void>) => {
    if (!f) return;
    setBusy(true);
    void f().finally(() => setBusy(false));
  };
  const signedIn = !!account && !account.anonymous;
  const provider = state.provider ?? "spotify";
  const unit = state.unit ?? defaultUnit();

  return (
    <div className="settings settings-rows">
      <div className="set-row">
        <h3>Music Provider</h3>
        <div className="set-choices">
          {(Object.keys(PROVIDERS) as Provider[]).map((p) => (
            <button
              key={p}
              className={`set-choice${provider === p ? " selected" : ""}`}
              aria-label={PROVIDERS[p].label}
              aria-pressed={provider === p}
              onClick={() => onProvider(p)}
            >
              <ProviderLogo provider={p} size={24} />
            </button>
          ))}
        </div>
      </div>

      <div className="set-row">
        <h3>Temperature</h3>
        <div className="set-choices">
          {(["F", "C"] as const).map((u) => (
            <button
              key={u}
              className={`set-choice${unit === u ? " selected" : ""}`}
              aria-label={u === "F" ? "Fahrenheit" : "Celsius"}
              aria-pressed={unit === u}
              onClick={() => onUnit(u)}
            >
              °{u}
            </button>
          ))}
        </div>
      </div>

      <div className="set-row set-account">
        <h3>Account</h3>
        <p className="set-sub one-line" title={signedIn ? (account.email ?? undefined) : undefined}>
          {signedIn ? (account.email ?? "Signed in") : account ? "Not signed in" : "Your ratings live in this browser."}
        </p>
      </div>
      {account && (
        <button className="set-wide" disabled={busy} onClick={() => (signedIn ? run(onSignOut) : onOpenAccount?.())}>
          {signedIn ? "Sign out" : "Sign in"}
        </button>
      )}
      {confirmDelete ? (
        <div className="set-confirm">
          <p className="set-sub">Erase your ratings and delete your account? This can't be undone.</p>
          <div className="set-choices">
            <button className="danger" disabled={busy} onClick={() => run(onDeleteAccount)}>
              Delete
            </button>
            <button className="secondary" onClick={() => setConfirmDelete(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button className="set-wide set-danger" onClick={() => setConfirmDelete(true)}>
          Delete account
        </button>
      )}
      {/* TMDB's terms ask apps using its API to credit it */}
      <p className="set-credit">
        Movie images and details from{" "}
        <a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer">
          TMDB
        </a>
        . This product uses the TMDB API but is not endorsed or certified by TMDB.
      </p>
    </div>
  );
}

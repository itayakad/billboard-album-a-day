import { useState } from "react";
import type { AppState } from "../types";
import { exportJson, importJson } from "../lib/storage";

interface Props {
  state: AppState;
  onImport: (s: AppState) => void;
  onReset: () => void;
}

export function Settings({ state, onImport, onReset }: Props) {
  const [msg, setMsg] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="settings">
      <h3>Backup</h3>
      <p className="muted small">Your ratings live only in this browser. Export them to move to another device.</p>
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
          <button className="danger" onClick={() => { onReset(); setConfirmReset(false); }}>Yes, erase my ratings</button>
          <button className="secondary" onClick={() => setConfirmReset(false)}>Cancel</button>
        </div>
      ) : (
        <button className="secondary" onClick={() => setConfirmReset(true)}>Erase my ratings…</button>
      )}
    </div>
  );
}

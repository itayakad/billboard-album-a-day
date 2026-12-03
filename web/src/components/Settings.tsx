import { useState } from "react";
import type { AppState, OrderMode } from "../types";
import { exportJson, importJson } from "../lib/storage";

interface Props {
  state: AppState;
  onMode: (m: OrderMode) => void;
  onImport: (s: AppState) => void;
  onReset: () => void;
}

export function Settings({ state, onMode, onImport, onReset }: Props) {
  const [msg, setMsg] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="settings">
      <h3>Order of upcoming albums</h3>
      <select value={state.mode} onChange={(e) => onMode(e.target.value as OrderMode)}>
        <option value="shuffled">Shuffled</option>
        <option value="best-first">Model rank, #1 first</option>
        <option value="best-last">Model rank, #500 first</option>
      </select>
      <p className="muted small">Only albums you haven't reached yet are reordered.</p>

      <h3>Backup</h3>
      <div className="row">
        <button onClick={() => exportJson(state)}>Export JSON</button>
        <label className="button secondary">
          Import JSON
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
                setMsg(String((err as Error).message));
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
          <button className="danger" onClick={() => { onReset(); setConfirmReset(false); }}>Yes, erase everything</button>
          <button className="secondary" onClick={() => setConfirmReset(false)}>Cancel</button>
        </div>
      ) : (
        <button className="secondary" onClick={() => setConfirmReset(true)}>Start over…</button>
      )}
      <p className="muted small">Started {state.startDate}. Data is stored only in this browser.</p>
    </div>
  );
}

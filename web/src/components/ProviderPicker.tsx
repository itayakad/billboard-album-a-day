import { PROVIDERS, type Provider } from "../types";

export function ProviderPicker({ onPick }: { onPick: (p: Provider) => void }) {
  return (
    <main className="onboarding">
      <h1>Album a Day</h1>
      <p className="muted">One album to listen to, every day.</p>
      <h2>Where do you listen to music?</h2>
      <div className="provider-choices">
        {(Object.keys(PROVIDERS) as Provider[]).map((p) => (
          <button key={p} className={`provider-choice ${p}`} onClick={() => onPick(p)}>
            {PROVIDERS[p].label}
          </button>
        ))}
      </div>
      <p className="muted small">Tapping an album cover opens it there. You can change this in Settings.</p>
    </main>
  );
}

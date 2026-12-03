import type { Album, AppState } from "../types";
import { RatingStars } from "./RatingStars";

export function History({ state, byId, onOpen }: { state: AppState; byId: Map<number, Album>; onOpen: (id: number) => void }) {
  const ids = state.order.slice(0, state.queueIndex + 1).reverse();
  if (ids.length === 0) return <p className="muted">Nothing yet.</p>;
  return (
    <div className="grid">
      {ids.map((id) => {
        const a = byId.get(id)!;
        const r = state.ratings[id];
        return (
          <button key={id} className="tile" onClick={() => onOpen(id)}>
            {a.artwork ? <img src={a.artwork.replace("600x600", "300x300")} alt="" loading="lazy" /> : <div className="cover placeholder small">{a.title}</div>}
            <span className="tile-title">{a.title}</span>
            <span className="tile-artist">{a.performer}</span>
            {r ? <RatingStars value={r.stars} size={14} /> : <span className="muted small">{id in state.skipped ? "skipped" : "unrated"}</span>}
          </button>
        );
      })}
    </div>
  );
}

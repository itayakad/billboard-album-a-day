import type { Album, AppState } from "../types";
import { shortDate } from "../lib/schedule";
import { HeatChip } from "./HeatSlider";

interface Props {
  state: AppState;
  byId: Map<string, Album>;
  todayDate: string;
  onOpen: (date: string) => void;
}

export function History({ state, byId, todayDate, onOpen }: Props) {
  const dates = Object.keys(state.days)
    .filter((d) => d <= todayDate)
    .sort()
    .reverse();
  if (dates.length === 0) return <p className="muted">Your past albums will show up here.</p>;
  return (
    <div className="grid">
      {dates.map((date) => {
        const e = state.days[date];
        const a = byId.get(e.albumId);
        if (!a) return null;
        return (
          <button key={date} className="tile" onClick={() => onOpen(date)}>
            {a.artwork ? (
              <img src={a.artwork.replace("600x600", "300x300")} alt="" loading="lazy" />
            ) : (
              <div className="cover placeholder small">
                <span>{a.title}</span>
              </div>
            )}
            <span className="tile-date">{shortDate(date)}</span>
            <span className="tile-title">{a.title}</span>
            <span className="tile-artist">{a.performer}</span>
            {e.heat !== undefined ? <HeatChip heat={e.heat} /> : <span className="muted small">not rated</span>}
          </button>
        );
      })}
    </div>
  );
}

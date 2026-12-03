import type { Album, AppState } from "../types";
import { daysBetween } from "../lib/schedule";

function streaks(dates: string[], todayDate: string) {
  // dates: rated days, ascending
  let best = 0, run = 0, prev = "";
  for (const d of dates) {
    run = prev && daysBetween(prev, d) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  const last = dates[dates.length - 1];
  const current = last && daysBetween(last, todayDate) <= 1 ? run : 0;
  return { current, best };
}

export function Stats({ state, byId, todayDate }: { state: AppState; byId: Map<string, Album>; todayDate: string }) {
  const rated = Object.entries(state.days)
    .filter(([d, e]) => e.stars && d <= todayDate && byId.has(e.albumId))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, e]) => ({ date, stars: e.stars!, a: byId.get(e.albumId)! }));
  if (rated.length === 0) return <p className="muted">Rate a few albums to see your stats.</p>;

  const avg = rated.reduce((s, x) => s + x.stars, 0) / rated.length;
  const dist = [1, 2, 3, 4, 5].map((n) => rated.filter((x) => x.stars === n).length);
  const maxDist = Math.max(...dist);
  const { current, best } = streaks(rated.map((x) => x.date), todayDate);

  const decades = new Map<string, number[]>();
  for (const x of rated) {
    const d = `${x.a.releaseYear.slice(0, 3)}0s`;
    decades.set(d, [...(decades.get(d) ?? []), x.stars]);
  }
  const favorites = rated.filter((x) => x.stars === 5).reverse().slice(0, 3);

  return (
    <div className="stats-page">
      <div className="kpis">
        <div><b>{rated.length}</b><span>rated</span></div>
        <div><b>{avg.toFixed(1)}</b><span>avg stars</span></div>
        <div><b>{current}</b><span>current streak</span></div>
        <div><b>{best}</b><span>best streak</span></div>
      </div>
      <h3>Rating distribution</h3>
      <div className="bars">
        {dist.map((c, i) => (
          <div key={i} className="bar-row">
            <span>{i + 1}★</span>
            <div className="bar" style={{ width: `${(c / maxDist) * 100}%` }} />
            <span>{c}</span>
          </div>
        ))}
      </div>
      <h3>By decade</h3>
      <table>
        <thead><tr><th>Decade</th><th>Rated</th><th>Avg</th></tr></thead>
        <tbody>
          {[...decades.entries()].sort().map(([d, v]) => (
            <tr key={d}><td>{d}</td><td>{v.length}</td><td>{(v.reduce((s, x) => s + x, 0) / v.length).toFixed(1)}</td></tr>
          ))}
        </tbody>
      </table>
      {favorites.length > 0 && (
        <>
          <h3>Recent 5-star albums</h3>
          <ul>{favorites.map((x) => <li key={x.date}>{x.a.title} · <span className="muted">{x.a.performer}</span></li>)}</ul>
        </>
      )}
    </div>
  );
}

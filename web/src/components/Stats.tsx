import { formatTemp, useUnit } from "../lib/units";
import type { Album, AppState } from "../types";
import { daysBetween } from "../lib/schedule";
import { TIERS, heatColor } from "../lib/heat";
import { HeatChip } from "./HeatSlider";
import { rated as ratedAlbums } from "../lib/collection";

function streaks(dates: string[], todayDate: string) {
  // dates: rated days, ascending
  let best = 0,
    run = 0,
    prev = "";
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
  const unit = useUnit();
  // Every rated album (its latest rating), including ones rated from All Albums.
  const rated = ratedAlbums(state, byId, todayDate)
    .reverse()
    .map((d) => ({ date: d.date, heat: d.heat!, a: d.album }));
  // Streaks count days the user rated their album of the day.
  const ratedDays = Object.keys(state.days)
    .filter((d) => d <= todayDate && state.days[d].heat !== undefined)
    .sort();
  if (rated.length === 0) return <p className="muted">Rate a few albums to see your stats.</p>;

  const avg = Math.round(rated.reduce((s, x) => s + x.heat, 0) / rated.length);
  const dist = TIERS.map((t, i) => ({
    t,
    n: rated.filter((x) => x.heat >= t.min && x.heat < (TIERS[i + 1]?.min ?? 101)).length,
  }));
  const maxDist = Math.max(...dist.map((d) => d.n));
  const { current, best } = streaks(ratedDays, todayDate);

  const decades = new Map<string, number[]>();
  for (const x of rated) {
    const d = `${x.a.releaseYear.slice(0, 3)}0s`;
    decades.set(d, [...(decades.get(d) ?? []), x.heat]);
  }
  const hottest = [...rated].sort((p, q) => q.heat - p.heat).slice(0, 3);

  return (
    <div className="stats-page">
      <div className="kpis">
        <div>
          <b>{rated.length}</b>
          <span>rated</span>
        </div>
        <div>
          <b style={{ color: heatColor(avg) }}>{formatTemp(avg, unit)}</b>
          <span>avg temp</span>
        </div>
        <div>
          <b>{current}</b>
          <span>current streak</span>
        </div>
        <div>
          <b>{best}</b>
          <span>best streak</span>
        </div>
      </div>
      <h3>Temperature</h3>
      <div className="bars">
        {dist.map(({ t, n }) => (
          <div key={t.label} className="bar-row heat-row">
            <span title={t.label}>{t.emoji}</span>
            <div
              className="bar"
              style={{ width: `${maxDist ? (n / maxDist) * 100 : 0}%`, background: heatColor(t.min + 8) }}
            />
            <span>{n}</span>
          </div>
        ))}
      </div>
      <h3>By decade</h3>
      <table>
        <thead>
          <tr>
            <th>Decade</th>
            <th>Rated</th>
            <th>Avg</th>
          </tr>
        </thead>
        <tbody>
          {[...decades.entries()].sort().map(([d, v]) => {
            const m = Math.round(v.reduce((s, x) => s + x, 0) / v.length);
            return (
              <tr key={d}>
                <td>{d}</td>
                <td>{v.length}</td>
                <td style={{ color: heatColor(m) }}>{formatTemp(m, unit)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <h3>Hottest so far</h3>
      <ul>
        {hottest.map((x) => (
          <li key={x.date}>
            {x.a.title} · <span className="muted">{x.a.performer}</span> <HeatChip heat={x.heat} />
          </li>
        ))}
      </ul>
    </div>
  );
}

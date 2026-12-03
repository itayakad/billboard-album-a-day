import type { Album, AppState } from "../types";

export function Stats({ state, byId, onOpen }: { state: AppState; byId: Map<number, Album>; onOpen: (id: number) => void }) {
  const rated = Object.entries(state.ratings).map(([id, r]) => ({ a: byId.get(+id)!, stars: r.stars })).filter((x) => x.a);
  const total = byId.size;
  if (rated.length === 0) return <p className="muted">Rate a few albums to see stats.</p>;

  const avg = rated.reduce((s, x) => s + x.stars, 0) / rated.length;
  const dist = [1, 2, 3, 4, 5].map((n) => rated.filter((x) => x.stars === n).length);
  const maxDist = Math.max(...dist);

  const decades = new Map<string, number[]>();
  for (const x of rated) {
    const d = `${x.a.releaseYear.slice(0, 3)}0s`;
    decades.set(d, [...(decades.get(d) ?? []), x.stars]);
  }

  // Disagreement with the model: compare your star percentile vs. model rank percentile.
  const expected = (a: Album) => 5 - (4 * (a.rank - 1)) / (total - 1); // rank 1 -> 5, last -> 1
  const diffs = rated.map((x) => ({ ...x, diff: x.stars - expected(x.a) })).sort((p, q) => q.diff - p.diff);
  const over = diffs.filter((d) => d.diff > 0.5).slice(0, 5);
  const under = diffs.filter((d) => d.diff < -0.5).slice(-5).reverse();

  const Row = ({ d }: { d: (typeof diffs)[number] }) => (
    <li><button className="link" onClick={() => onOpen(d.a.id)}>{d.a.title}</button> · {d.a.performer} — you {d.stars}★, model #{d.a.rank}</li>
  );

  return (
    <div className="stats-page">
      <div className="kpis">
        <div><b>{rated.length}</b><span>rated</span></div>
        <div><b>{Object.keys(state.skipped).length}</b><span>skipped</span></div>
        <div><b>{avg.toFixed(2)}</b><span>avg stars</span></div>
        <div><b>{total - state.queueIndex - 1}</b><span>to go</span></div>
      </div>
      <h3>Rating distribution</h3>
      <div className="bars">
        {dist.map((c, i) => (
          <div key={i} className="bar-row"><span>{i + 1}★</span><div className="bar" style={{ width: `${(c / maxDist) * 100}%` }} /><span>{c}</span></div>
        ))}
      </div>
      <h3>By decade</h3>
      <table>
        <thead><tr><th>Decade</th><th>Rated</th><th>Avg</th></tr></thead>
        <tbody>
          {[...decades.entries()].sort().map(([d, v]) => (
            <tr key={d}><td>{d}</td><td>{v.length}</td><td>{(v.reduce((s, x) => s + x, 0) / v.length).toFixed(2)}</td></tr>
          ))}
        </tbody>
      </table>
      {over.length > 0 && (<><h3>You like more than the model does</h3><ul>{over.map((d) => <Row key={d.a.id} d={d} />)}</ul></>)}
      {under.length > 0 && (<><h3>You like less than the model does</h3><ul>{under.map((d) => <Row key={d.a.id} d={d} />)}</ul></>)}
    </div>
  );
}

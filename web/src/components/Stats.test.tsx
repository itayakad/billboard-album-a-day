import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { UnitContext } from "../lib/units";
import { ALBUMS } from "../test/fixtures";
import { Stats } from "./Stats";

const byId = new Map(ALBUMS.map((a) => [a.id, a]));

describe("Stats", () => {
  it("prompts when nothing is rated", () => {
    render(
      <Stats state={{ version: 2, days: { "2026-12-02": { albumId: "a1" } } }} byId={byId} todayDate="2026-12-02" />,
    );
    expect(screen.getByText(/Rate a few albums/)).toBeInTheDocument();
  });

  it("averages rated days up to today in the chosen unit", () => {
    const state = {
      version: 2 as const,
      days: {
        "2026-12-01": { albumId: "a1", heat: 40 },
        "2026-12-02": { albumId: "a2", heat: 80 },
        "2026-12-09": { albumId: "a3", heat: 0 }, // future: ignored
      },
    };
    render(
      <UnitContext.Provider value="F">
        <Stats state={state} byId={byId} todayDate="2026-12-02" />
      </UnitContext.Provider>,
    );
    const kpi = screen.getByText("avg temp").parentElement!;
    expect(kpi).toHaveTextContent("75°F"); // avg heat 60
    expect(screen.getByText("rated").parentElement).toHaveTextContent("2");
  });

  it("counts ratings given from All Albums, but not toward the daily streak", () => {
    const { container } = render(
      <Stats
        state={{
          version: 2,
          days: { "2026-12-02": { albumId: "a1" } },
          albumRatings: { a2: { heat: 80, date: "2026-12-02" } },
        }}
        byId={byId}
        todayDate="2026-12-02"
      />,
    );
    expect(screen.queryByText(/Rate a few albums/)).not.toBeInTheDocument();
    expect(container.textContent).toContain("Loose"); // among the hottest
  });
});

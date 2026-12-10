import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RankTitle } from "./RankTitle";

describe("RankTitle", () => {
  it("shows the rank in the list, or Fan Pick for a listener's pick", () => {
    expect(render(<RankTitle item={{ rank: 67 }} total={1000} />).container).toHaveTextContent("No. 67 of 1000");
    expect(render(<RankTitle item={{ rank: 912, community: true }} total={500} />).container.textContent).toBe(
      "Fan Pick",
    );
  });
});

import { describe, expect, it, vi } from "vitest";
import { routes } from "../test/fixtures";
import { startAutoUpdate } from "./autoUpdate";

function mockReload() {
  const reload = vi.fn();
  vi.spyOn(window, "location", "get").mockReturnValue({ ...window.location, reload } as Location);
  return reload;
}

describe("startAutoUpdate", () => {
  it("does nothing in dev builds", async () => {
    startAutoUpdate("dev");
    await new Promise((r) => setTimeout(r, 10));
    expect(fetch).not.toHaveBeenCalled();
  });

  it("reloads when the deployed build id differs", async () => {
    const reload = mockReload();
    routes["version.json"] = { build: "new" };
    routes["./"] = "<html>";
    startAutoUpdate("old");
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  });

  it("stays put when the build id matches", async () => {
    const reload = mockReload();
    routes["version.json"] = { build: "same" };
    startAutoUpdate("same");
    await new Promise((r) => setTimeout(r, 20));
    expect(reload).not.toHaveBeenCalled();
  });
});

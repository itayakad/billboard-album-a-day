import { beforeEach, describe, expect, it } from "vitest";
import { COLLECTION, resetFetch, routes } from "../test/fixtures";
import { dataUrl, loadAlbums } from "./data";

describe("dataUrl", () => {
  it("versions the file by build so a new deploy never reads a cached copy", () => {
    expect(dataUrl("collection.json", "abc123")).toBe("./collection.json?v=abc123");
    expect(dataUrl("collection.json", "abc123")).not.toBe(dataUrl("collection.json", "def456"));
  });
});

describe("loadAlbums", () => {
  beforeEach(resetFetch);

  it("loads collection.json as is, in schedule order", async () => {
    expect(await loadAlbums()).toEqual(COLLECTION);
  });

  it("fails when collection.json is missing", async () => {
    delete routes["collection.json"];
    await expect(loadAlbums()).rejects.toThrow("HTTP 404");
  });
});

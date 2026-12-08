import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import { resetReady, splashLeaving } from "../lib/splash";
import { resetFetch } from "./fixtures";

beforeEach(() => {
  localStorage.clear();
  resetFetch();
  // App tests run without the launch splash (main.tsx mounts it); Splash tests reset this themselves
  resetReady();
  splashLeaving();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

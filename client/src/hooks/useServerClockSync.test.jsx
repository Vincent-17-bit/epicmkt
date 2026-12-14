import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";

const syncServerTime = vi.fn(() => Promise.resolve());
vi.mock("../lib/clock.js", () => ({ getSnapshot: () => 0, isSynced: () => true, subscribe: () => () => {}, syncServerTime: (...a) => syncServerTime(...a) }));

import { useServerClockSync } from "./useCountdown.js";

const wake = () => document.dispatchEvent(new Event("visibilitychange"));

describe("server clock sync on returning to the tab", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-14T10:00:00Z"));
    syncServerTime.mockClear();
  });
  afterEach(() => vi.useRealTimers());

  it("asks the server once for a burst of tab switches, not once per switch", () => {
    const { unmount } = renderHook(() => useServerClockSync());
    syncServerTime.mockClear();
    for (let i = 0; i < 5; i += 1) {
      vi.setSystemTime(Date.now() + 5000);
      wake();
    }
    expect(syncServerTime).not.toHaveBeenCalled();
    unmount();
  });

  it("asks again after a minute away", () => {
    const { unmount } = renderHook(() => useServerClockSync());
    syncServerTime.mockClear();
    vi.setSystemTime(Date.now() + 61_000);
    wake();
    expect(syncServerTime).toHaveBeenCalledTimes(1);
    unmount();
  });
});

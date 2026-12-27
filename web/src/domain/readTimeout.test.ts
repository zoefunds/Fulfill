import { afterEach, describe, expect, it, vi } from "vitest";
import { withReadTimeout } from "./readTimeout";

describe("read timeout", () => {
  afterEach(() => vi.useRealTimers());

  it("returns a completed read and clears its timer", async () => {
    vi.useFakeTimers();
    await expect(
      withReadTimeout(Promise.resolve("current"), 100),
    ).resolves.toBe("current");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("rejects a stalled read with a recoverable message", async () => {
    vi.useFakeTimers();
    const read = withReadTimeout(new Promise(() => {}), 100);
    const assertion = expect(read).rejects.toThrow(/timed out.*refresh/i);
    await vi.advanceTimersByTimeAsync(100);
    await assertion;
    expect(vi.getTimerCount()).toBe(0);
  });
});

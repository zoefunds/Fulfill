import { afterEach, describe, expect, it, vi } from "vitest";
import { readRelayerProgress } from "./relayer";
const order = "01".repeat(32),
  delivery = "02".repeat(32);
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
describe("hosted worker progress", () => {
  it("retains safe worker freshness for an unreported claim", async () => {
    vi.stubEnv("VITE_RELAYER_STATUS_URL", "https://test-worker.example.workers.dev");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({
      found: false, worker: { paused: true, lastCheckAt: 1000, stale: true, needsAttention: false, secret: "hidden" },
    }) }));
    expect(await readRelayerProgress(order, delivery)).toEqual({ found: false, worker: {
      paused: true, lastCheckAt: 1000, stale: true, needsAttention: false,
    } });
  });
  it("accepts valid public progress and ignores unrecognized response fields", async () => {
    vi.stubEnv(
      "VITE_RELAYER_STATUS_URL",
      "https://test-worker.example.workers.dev",
    );
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue({
          ok: true,
          json: async () => ({
            found: true,
            phase: "assessment_submitted",
            assessmentHash: "0x" + "ab".repeat(32),
            privateData: "do not expose",
          }),
        }),
    );
    expect(await readRelayerProgress(order, delivery)).toEqual({
      found: true,
      phase: "assessment_submitted",
      assessmentHash: "0x" + "ab".repeat(32),
    });
  });
  it("rejects an unsafe origin or invalid identifiers before making a request", async () => {
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    vi.stubEnv("VITE_RELAYER_STATUS_URL", "https://example.com");
    await expect(readRelayerProgress(order, delivery)).rejects.toThrow(
      /configured safely/,
    );
    vi.stubEnv(
      "VITE_RELAYER_STATUS_URL",
      "https://test-worker.example.workers.dev",
    );
    await expect(readRelayerProgress("bad", delivery)).rejects.toThrow(
      /identifiers/,
    );
    expect(request).not.toHaveBeenCalled();
  });
});

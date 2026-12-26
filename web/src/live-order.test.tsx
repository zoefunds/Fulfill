// @vitest-environment jsdom
// Opt-in, read-only integration test. It uses the recorded testnet deployment.
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { Detail } from "./App";

vi.mock("@stellar/varial-sdk", () => ({
  getNetworkDetails: vi.fn(),
  requestAccess: vi.fn(),
  signTransaction: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it.skipIf(import.meta.env.VITE_FULFILL_LIVE_TEST !== "1")(
  "renders the recorded public order through testnet RPC without a wallet",
  async () => {
    // Node's TextEncoder and jsdom's Uint8Array otherwise belong to different
    // realms, while the SDK expects them to share one. This is test-only.
    vi.stubGlobal(
      "Uint8Array",
      Object.getPrototypeOf(new TextEncoder().encode("")).constructor,
    );
    vi.stubGlobal("localStorage", { getItem: () => null });
    const id =
      "69aad16017165c1eeb108f82e4308c777d60c35c94cf8b7ae914a7526400f919";
    render(
      <MemoryRouter initialEntries={[`/orders/${id}`]}>
        <Routes>
          <Route
            path="/orders/:id"
            element={<Detail wallet="" connect={() => {}} />}
          />
        </Routes>
      </MemoryRouter>,
    );
    const progress = await screen.findByRole(
      "progressbar",
      { name: "Accepted units" },
      { timeout: 30000 },
    );
    const percent = Number(progress.getAttribute("aria-valuenow"));
    expect(Number.isFinite(percent) && percent >= 0 && percent <= 100).toBe(
      true,
    );
    expect(progress.getAttribute("aria-valuetext")).toMatch(
      /^\d+ of \d+ units accepted$/,
    );
    expect(screen.getByText("Order terms")).toBeTruthy();
    expect(screen.getByText(/ledger \d+/)).toBeTruthy();
  },
  40000,
);

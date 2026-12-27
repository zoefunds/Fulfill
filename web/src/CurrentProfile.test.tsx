// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Profile } from "./Profile";
const m = vi.hoisted(() => ({ get: vi.fn(), save: vi.fn() }));
vi.mock("./stellar/settlementV2", () => ({
  V2_CONTRACT: "current",
  verifySettlementV2: async () => ({ get_order: m.get }),
}));
vi.mock("./stellar/client", () => ({
  CONTRACT: "previous",
  networkCheck: async () => {},
  testnetFunds: async () => ({
    active: true,
    xlm: "10",
    usdc: "2",
    assets: [],
  }),
  testnetAccountActivity: async () => [],
  server: {
    getHealth: async () => ({ oldestLedger: 1, latestLedger: 2000 }),
    getEvents: async () => ({ events: [] }),
  },
}));
vi.mock("./domain/savedOrders", () => ({
  readSavedOrders: () => [{ id: "a".repeat(64), contract: "current" }],
  saveVerifiedOrders: m.save,
}));
beforeEach(() => {
  vi.clearAllMocks();
  m.get.mockResolvedValue({
    result: {
      unwrap: () => ({
        terms: {
          buyer: "buyer",
          supplier: "supplier",
          arbitrator: "arb",
          quantity: 100n,
        },
        batches: 1,
        agreed: true,
        deposited: 10000000n,
        released: 8000000n,
        refunded: 0n,
      }),
    },
  });
});
afterEach(cleanup);
function show(wallet: string) {
  render(
    <MemoryRouter>
      <Profile wallet={wallet} connect={() => {}} />
    </MemoryRouter>,
  );
}
it("includes the agreed arbitrator and links to the current order route", async () => {
  show("arb");
  await screen.findByText("Arbitrator · In progress");
  expect(
    screen.getByRole("link", { name: "View order" }).getAttribute("href"),
  ).toBe(`/orders/${"a".repeat(64)}`);
  expect(screen.getByText(/0.80 USDC paid/)).toBeTruthy();
});
it("does not expose an unrelated wallet's order as its own", async () => {
  show("other");
  await screen.findByText(/No matching orders found/);
  expect(screen.queryByRole("link", { name: "View order" })).toBeNull();
});
it("reports unavailable reads without inventing an order", async () => {
  m.get.mockRejectedValue(Error("RPC unavailable"));
  show("buyer");
  await screen.findByText(/Some order reads were unavailable/);
  expect(screen.queryByRole("link", { name: "View order" })).toBeNull();
});

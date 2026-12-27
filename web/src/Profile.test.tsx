// @vitest-environment jsdom
import React from "react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { nativeToScVal } from "@stellar/stellar-sdk";
import { Profile } from "./Profile";

const m = vi.hoisted(() => ({
  networkCheck: vi.fn(),
  testnetFunds: vi.fn(),
  testnetAccountActivity: vi.fn(),
  getHealth: vi.fn(),
  getEvents: vi.fn(),
  getOrder: vi.fn(),
}));
vi.mock("./stellar/client", async (original) => ({
  ...(await original<typeof import("./stellar/client")>()),
  networkCheck: m.networkCheck,
  testnetFunds: m.testnetFunds,
  testnetAccountActivity: m.testnetAccountActivity,
  server: { getHealth: m.getHealth, getEvents: m.getEvents },
  client: () => ({
    token: async () => ({
      result: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
    }),
    fundedEventFilter: () => [],
    parseEvent: () => ({
      name: "Funded",
      data: { id: new Uint8Array(32).fill(1) },
    }),
    get_order: m.getOrder,
  }),
}));
const wallet = "GC7UJMSYEH4RUBZOBXMFNLW3FOYT5JJD6URWLME2ADI5M2W2V5AVKVWF";
const contract = "CDOSKDFAVCV4JD6PQQLMQSVDZUZGV4UKCXUY2EQ37OHVPUBEOVYJWDOL";
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal(
    "Uint8Array",
    Object.getPrototypeOf(new TextEncoder().encode("")).constructor,
  );
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  });
  m.networkCheck.mockResolvedValue(undefined);
  m.testnetFunds.mockResolvedValue({
    active: true,
    xlm: "10",
    usdc: "2",
    assets: [
      { name: "XLM", balance: "10" },
      { name: "USDC", balance: "2", issuer: "issuer" },
    ],
  });
  m.testnetAccountActivity.mockResolvedValue([
    {
      hash: "ab".repeat(32),
      successful: true,
      createdAt: "2026-12-27T00:00:00Z",
    },
  ]);
  m.getHealth.mockResolvedValue({ oldestLedger: 1, latestLedger: 2000 });
  m.getEvents.mockResolvedValue({
    events: [
      { contractId: { contractId: () => contract }, topic: [], value: "" },
    ],
  });
  m.getOrder.mockResolvedValue({
    result: {
      unwrap: () => ({
        buyer: wallet,
        supplier: "OTHER",
        quantity_accepted: 1n,
        quantity_total: 2n,
        deposited: 20000000n,
        released: 10000000n,
        refunded: 0n,
        status: { tag: "Open" },
      }),
    },
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
describe("wallet profile", () => {
  it("shows balances and only orders whose contract state matches the wallet", async () => {
    render(
      <MemoryRouter>
        <Profile wallet={wallet} connect={() => {}} />
      </MemoryRouter>,
    );
    expect(await screen.findByText(/XLM: 10/)).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "Assets and trustlines" }),
    ).toBeTruthy();
    expect(await screen.findByText(/Buyer · Open/)).toBeTruthy();
    expect(screen.getByText(/Succeeded/)).toBeTruthy();
    expect(screen.getByText(/last 1,000 ledgers/)).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "View order" }).getAttribute("href"),
    ).toContain("/orders/");
  });
  it("does not show an unrelated account's order", async () => {
    m.getOrder.mockResolvedValue({
      result: { unwrap: () => ({ buyer: "OTHER", supplier: "ANOTHER" }) },
    });
    render(
      <MemoryRouter>
        <Profile wallet={wallet} connect={() => {}} />
      </MemoryRouter>,
    );
    expect(await screen.findByText(/No matching orders found/)).toBeTruthy();
    expect(screen.queryByRole("link", { name: "View order" })).toBeNull();
  });
  it("links a discovered evidence claim to its order and delivery IDs", async () => {
    const oracle = "CBJXGDYPYW55PVY2XLZESR6WMXCBN35VUCQWAKYT6YYNRSOVNLNFSNG6";
    const bytes = (n: number) =>
      nativeToScVal(new Uint8Array(32).fill(n), { type: "bytes" });
    m.getEvents.mockResolvedValue({
      events: [
        {
          contractId: { contractId: () => oracle },
          topic: [
            nativeToScVal("claim_opened", { type: "symbol" }),
            nativeToScVal("v1", { type: "symbol" }),
            bytes(1),
            bytes(2),
          ],
          value: "",
        },
      ],
    });
    render(
      <MemoryRouter>
        <Profile wallet={wallet} connect={() => {}} />
      </MemoryRouter>,
    );
    const link = await screen.findByRole("link", { name: /review claim/i });
    expect(link.getAttribute("href")).toContain(
      `order=${"01".repeat(32)}&delivery=${"02".repeat(32)}`,
    );
  });
  it("rechecks saved orders after they disappear from recent events", async () => {
    const first = render(
      <MemoryRouter>
        <Profile wallet={wallet} connect={() => {}} />
      </MemoryRouter>,
    );
    expect(await screen.findByText(/Buyer · Open/)).toBeTruthy();
    first.unmount();
    m.getEvents.mockResolvedValue({ events: [] });
    m.getOrder.mockClear();
    render(
      <MemoryRouter>
        <Profile wallet={wallet} connect={() => {}} />
      </MemoryRouter>,
    );
    expect(await screen.findByText(/Buyer · Open/)).toBeTruthy();
    expect(m.getOrder).toHaveBeenCalled();
  });
  it("still checks a supplied order when recent event discovery fails", async () => {
    m.getEvents.mockRejectedValue(new Error("RPC unavailable"));
    render(
      <MemoryRouter>
        <Profile wallet={wallet} connect={() => {}} />
      </MemoryRouter>,
    );
    expect(
      await screen.findByText(
        /Recent order and claim discovery is unavailable/,
      ),
    ).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Find an older order by ID"), {
      target: { value: "01".repeat(32) },
    });
    fireEvent.click(screen.getByRole("button", { name: "Check order" }));
    expect(await screen.findAllByText(/Buyer · Open/)).toHaveLength(2);
  });
  it("offers a real connection action when disconnected", () => {
    const connect = vi.fn();
    render(
      <MemoryRouter>
        <Profile wallet="" connect={connect} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Connect wallet" }));
    expect(connect).toHaveBeenCalledOnce();
  });
  it("paginates asset balances without losing entries", async () => {
    m.testnetFunds.mockResolvedValue({
      active: true,
      xlm: "10",
      usdc: null,
      assets: Array.from({ length: 7 }, (_, index) => ({
        name: `ASSET${index}`,
        balance: String(index),
      })),
    });
    render(
      <MemoryRouter>
        <Profile wallet={wallet} connect={() => {}} />
      </MemoryRouter>,
    );
    expect(await screen.findByText("ASSET0")).toBeTruthy();
    expect(screen.queryByText("ASSET6")).toBeNull();
    fireEvent.click(
      screen
        .getByRole("navigation", { name: "Asset pagination" })
        .querySelectorAll("button")[1],
    );
    expect(screen.getByText("ASSET6")).toBeTruthy();
    expect(screen.queryByText("ASSET0")).toBeNull();
  });
});

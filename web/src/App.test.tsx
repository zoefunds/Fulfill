// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { Create, Detail } from "./App";

const mocks = vi.hoisted(() => ({
  networkCheck: vi.fn(),
  client: vi.fn(),
  getLatestLedger: vi.fn(),
  getHealth: vi.fn(),
  getEvents: vi.fn(),
  getDelivery: vi.fn(),
}));
vi.mock("./stellar/client", async (importOriginal) => {
  const original = await importOriginal<typeof import("./stellar/client")>();
  return {
    ...original,
    networkCheck: mocks.networkCheck,
    client: mocks.client,
    server: {
      getLatestLedger: mocks.getLatestLedger,
      getHealth: mocks.getHealth,
      getEvents: mocks.getEvents,
    },
  };
});

const buyer = "GBA5ZPQYNQYVJS7D56MCRZJKMAUXLSGXO2MZMEZNHWWEZWQYGRHH5R3I";
const supplier = "GDHHWNMKHZJOXFUHYK3LWWG5LG4WZUZE4IBNGMJOCOEUK4IDRL2M24VU";
const token = "CDTNOGY25O3MGOZIBSPCSVEDAXA5MCRGFWHRZARJZHZYO6YIOAQX5ZUH";
const id = "69aad16017165c1eeb108f82e4308c777d60c35c94cf8b7ae914a7526400f919";

beforeEach(() => {
  vi.resetAllMocks();
  sessionStorage.clear();
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  });
  mocks.networkCheck.mockResolvedValue(undefined);
  mocks.getLatestLedger.mockResolvedValue({ sequence: 123, closeTime: "1" });
  mocks.getHealth.mockResolvedValue({ oldestLedger: 1, latestLedger: 123 });
  mocks.getEvents.mockResolvedValue({ events: [] });
  mocks.getDelivery.mockResolvedValue({
    result: { unwrap: () => ({ quantity: 7n, amount: 70000000n }) },
  });
  mocks.client.mockReturnValue({
    token: async () => ({ result: token }),
    get_order: async () => ({
      result: {
        unwrap: () => ({
          buyer,
          supplier,
          quantity_total: 100n,
          quantity_accepted: 70n,
          unit_price: 10n,
          deposited: 1000n,
          released: 700n,
          refunded: 0n,
          next_sequence: 1n,
          expiry: 2000000000n,
          status: { tag: "Open", values: undefined },
        }),
      },
    }),
    acceptedEventFilter: () => [],
    parseEvent: vi.fn(),
    get_delivery: mocks.getDelivery,
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function fillOrder() {
  fireEvent.change(screen.getByLabelText("Supplier address"), {
    target: { value: supplier },
  });
  fireEvent.change(screen.getByLabelText("Quantity"), {
    target: { value: "100" },
  });
  fireEvent.change(screen.getByLabelText("Price per unit"), {
    target: { value: "10" },
  });
  fireEvent.change(screen.getByLabelText("Expiry · local time"), {
    target: { value: "2030-01-01T00:00" },
  });
  fireEvent.click(screen.getByRole("checkbox"));
}
function renderOrder(wallet = "") {
  return render(
    <MemoryRouter initialEntries={[`/orders/${id}`]}>
      <Routes>
        <Route
          path="/orders/:id"
          element={<Detail wallet={wallet} connect={() => {}} />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("order creation review", () => {
  it("uses ledger time and displays the full parties before signing", async () => {
    render(
      <MemoryRouter>
        <Create wallet={buyer} connect={() => {}} />
      </MemoryRouter>,
    );
    fillOrder();
    fireEvent.click(screen.getByRole("button", { name: /review order/i }));
    expect(await screen.findByText("Review before signing")).toBeTruthy();
    expect(screen.getByText(buyer)).toBeTruthy();
    expect(screen.getByText(supplier)).toBeTruthy();
    expect(mocks.getLatestLedger).toHaveBeenCalled();
  });
  it("rejects an expiry at or before the reported ledger time", async () => {
    mocks.getLatestLedger.mockResolvedValue({
      sequence: 123,
      closeTime: "2000000000",
    });
    render(
      <MemoryRouter>
        <Create wallet={buyer} connect={() => {}} />
      </MemoryRouter>,
    );
    fillOrder();
    fireEvent.click(screen.getByRole("button", { name: /review order/i }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "later than the latest testnet ledger time",
    );
    expect(screen.queryByText("Review before signing")).toBeNull();
  });
});

describe("order detail actions", () => {
  it("looks up a receipt when its form is submitted", async () => {
    renderOrder();
    const input = await screen.findByLabelText("Delivery ID");
    fireEvent.change(input, { target: { value: "ab".repeat(32) } });
    fireEvent.submit(input.closest("form")!);
    expect(await screen.findByText("7 units · 7.00 FULUSD")).toBeTruthy();
    expect(mocks.getDelivery).toHaveBeenCalledTimes(1);
  });
  it("reports a clipboard failure instead of claiming success", async () => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
    });
    try {
      renderOrder();
      fireEvent.click(
        await screen.findByRole("button", { name: "Copy order ID" }),
      );
      expect(await screen.findByText(/Could not copy/)).toBeTruthy();
    } finally {
      Reflect.deleteProperty(navigator, "clipboard");
    }
  });
  it("clears acceptance confirmation when a refreshed ledger reaches expiry", async () => {
    renderOrder(buyer);
    const confirmation = (await screen.findByRole(
      "checkbox",
    )) as HTMLInputElement;
    fireEvent.click(confirmation);
    expect(confirmation.checked).toBe(true);
    mocks.getLatestLedger.mockResolvedValue({
      sequence: 124,
      closeTime: "2000000000",
    });
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(
      await screen.findByRole("button", { name: /sign refund/i }),
    ).toBeTruthy();
    expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(
      false,
    );
  });
});

describe("delivery timeline", () => {
  it("shows an empty result only after the event request succeeds", async () => {
    let finish!: (value: { events: never[] }) => void;
    mocks.getEvents.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    renderOrder();
    expect(
      await screen.findByText("Loading recent delivery events…"),
    ).toBeTruthy();
    expect(screen.queryByText("No recent delivery events found.")).toBeNull();
    await act(async () => finish({ events: [] }));
    expect(
      await screen.findByText("No recent delivery events found."),
    ).toBeTruthy();
  });
  it("shows unavailable rather than an empty result when the event request fails", async () => {
    mocks.getEvents.mockRejectedValue(new Error("RPC unavailable"));
    renderOrder();
    await waitFor(() =>
      expect(
        screen.getByText(/Delivery event history is unavailable/),
      ).toBeTruthy(),
    );
    expect(screen.queryByText("No recent delivery events found.")).toBeNull();
  });
  it("warns when the event response reaches the result limit", async () => {
    mocks.getEvents.mockResolvedValue({
      events: Array.from({ length: 100 }, () => ({})),
    });
    renderOrder();
    expect(await screen.findByText(/100-event limit was reached/)).toBeTruthy();
  });
});

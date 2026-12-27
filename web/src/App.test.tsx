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
  within,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { App, Create, Detail, Faucet } from "./App";

const mocks = vi.hoisted(() => ({
  networkCheck: vi.fn(),
  client: vi.fn(),
  getLatestLedger: vi.fn(),
  getHealth: vi.fn(),
  getEvents: vi.fn(),
  getDelivery: vi.fn(),
  getOrder: vi.fn(),
  acceptDelivery: vi.fn(),
  refundExpired: vi.fn(),
  submit: vi.fn(),
  checkPending: vi.fn(),
  loadPage: vi.fn(),
  testnetFunds: vi.fn(),
  fundTestnetXlm: vi.fn(),
  addUsdcTrustline: vi.fn(),
  oracleClient: vi.fn(),
  createOracleOrder: vi.fn(),
  restoreWallet: vi.fn(),
  connectWallet: vi.fn(),
}));
vi.mock("./navigation", () => ({ loadPage: mocks.loadPage }));
vi.mock("./stellar/oracle", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./stellar/oracle")>()),
  oracleClient: mocks.oracleClient,
}));
vi.mock("./stellar/client", async (importOriginal) => {
  const original = await importOriginal<typeof import("./stellar/client")>();
  return {
    ...original,
    networkCheck: mocks.networkCheck,
    client: mocks.client,
    submit: mocks.submit,
    checkPending: mocks.checkPending,
    restoreWallet: mocks.restoreWallet,
    connectWallet: mocks.connectWallet,
    testnetFunds: mocks.testnetFunds,
    fundTestnetXlm: mocks.fundTestnetXlm,
    addUsdcTrustline: mocks.addUsdcTrustline,
    server: {
      getLatestLedger: mocks.getLatestLedger,
      getHealth: mocks.getHealth,
      getEvents: mocks.getEvents,
    },
  };
});

const buyer = "GBA5ZPQYNQYVJS7D56MCRZJKMAUXLSGXO2MZMEZNHWWEZWQYGRHH5R3I";
const supplier = "GDHHWNMKHZJOXFUHYK3LWWG5LG4WZUZE4IBNGMJOCOEUK4IDRL2M24VU";
const token = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const id = "4ee3cdd73b90a653f5a8cd313eae9574a1f93b3f0723e0c5b63a280d91479697";
const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  sessionStorage.clear();
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  });
  mocks.networkCheck.mockResolvedValue(undefined);
  mocks.restoreWallet.mockResolvedValue("");
  mocks.getLatestLedger.mockResolvedValue({ sequence: 123, closeTime: "1" });
  mocks.getHealth.mockResolvedValue({ oldestLedger: 1, latestLedger: 123 });
  mocks.getEvents.mockResolvedValue({ events: [] });
  mocks.getDelivery.mockResolvedValue({
    result: { unwrap: () => ({ quantity: 7n, amount: 70000000n }) },
  });
  mocks.acceptDelivery.mockResolvedValue({ kind: "accept-tx" });
  mocks.refundExpired.mockResolvedValue({ kind: "refund-tx" });
  mocks.submit.mockResolvedValue("ab".repeat(32));
  mocks.createOracleOrder.mockResolvedValue({ kind: "create-oracle" });
  mocks.oracleClient.mockReturnValue({
    token: async () => ({ result: token }),
    create_order_with_oracle: mocks.createOracleOrder,
  });
  mocks.getOrder.mockResolvedValue({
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
  });
  mocks.client.mockReturnValue({
    token: async () => ({ result: token }),
    get_order: mocks.getOrder,
    acceptedEventFilter: () => [],
    parseEvent: vi.fn(),
    get_delivery: mocks.getDelivery,
    accept_delivery: mocks.acceptDelivery,
    refund_expired: mocks.refundExpired,
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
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
  fireEvent.click(
    screen.getByRole("checkbox", { name: /acceptance is irreversible/i }),
  );
}

describe("wallet connection", () => {
  it("does not let a focus restore supersede an in-flight wallet approval", async () => {
    let approve!: (address: string) => void;
    mocks.connectWallet.mockReturnValue(new Promise<string>((resolve) => { approve = resolve; }));
    render(<MemoryRouter><App /></MemoryRouter>);
    await waitFor(() => expect(mocks.restoreWallet).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: /connect wallet/i }));
    fireEvent.focus(window);
    expect(mocks.restoreWallet).toHaveBeenCalledTimes(1);
    await act(async () => { approve(buyer); });
    expect(await screen.findByText("Wallet connected to Stellar testnet.")).toBeTruthy();
    expect(screen.getByRole("button", { name: /GBA5ZP/i })).toBeTruthy();
  });
});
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

describe("public navigation", () => {
  it("validates order IDs and opens a valid public order", async () => {
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );
    const input = screen.getByLabelText("Order ID");
    fireEvent.change(input, { target: { value: "invalid" } });
    fireEvent.submit(input.closest("form")!);
    expect(screen.getByRole("alert").textContent).toContain(
      "64 hexadecimal characters",
    );
    fireEvent.change(input, { target: { value: id.toUpperCase() } });
    fireEvent.submit(input.closest("form")!);
    expect(mocks.loadPage).toHaveBeenCalledWith(`/orders/${id}`);
  });
  it("opens evidence-enabled orders in the separate evidence workflow", () => {
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText("Order type"), {
      target: { value: "evidence" },
    });
    const input = screen.getByLabelText("Order ID");
    fireEvent.change(input, { target: { value: id.toUpperCase() } });
    fireEvent.submit(input.closest("form")!);
    expect(mocks.loadPage).toHaveBeenCalledWith(`/evidence?order=${id}`);
    expect(
      screen.getByText(/enter the delivery ID or generate a new one/i),
    ).toBeTruthy();
  });
  it("links the evidence walkthrough to its recorded test case", () => {
    render(
      <MemoryRouter initialEntries={["/demo"]}>
        <App />
      </MemoryRouter>,
    );
    const link = screen.getByRole("link", {
      name: /inspect the evidence claim/i,
    });
    expect(link.getAttribute("href")).toContain("assessment=0x337707af");
  });
  it("opens and closes navigation when moving to the demo", () => {
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Open navigation" }));
    expect(
      screen
        .getByRole("button", { name: "Close navigation" })
        .getAttribute("aria-expanded"),
    ).toBe("true");
    const navigation = screen.getByRole("navigation", {
      name: "Main navigation",
    });
    const link = within(navigation).getByRole("link", { name: "Testnet demo" });
    expect(link.getAttribute("href")).toBe("/demo");
    link.addEventListener("click", (event) => event.preventDefault(), {
      once: true,
    });
    fireEvent.click(link);
    expect(
      screen
        .getByRole("button", { name: "Open navigation" })
        .getAttribute("aria-expanded"),
    ).toBe("false");
  });
});

describe("pending transaction banner", () => {
  const pendingRecord = {
    hash: "ab".repeat(32),
    orderId: id,
    kind: "accept",
    deliveryId: "cd".repeat(32),
    sequence: "1",
  };
  it("keeps recovery controls visible when status remains unknown", async () => {
    localStorage.setItem("fulfill.pending.v1", JSON.stringify(pendingRecord));
    mocks.checkPending.mockResolvedValue({
      ...pendingRecord,
      status: "NOT_FOUND",
      source: "Stellar RPC",
    });
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );
    expect(
      screen.getByLabelText("Unconfirmed transaction").textContent,
    ).toContain(pendingRecord.deliveryId);
    expect(screen.getByLabelText("Unconfirmed transaction").textContent).toContain(
      "This can appear briefly while Stellar processes the transaction",
    );
    fireEvent.click(screen.getByRole("button", { name: "Check status" }));
    expect(
      await screen.findByText(/Its status is unknown; do not resubmit/),
    ).toBeTruthy();
    expect(screen.getByLabelText("Unconfirmed transaction")).toBeTruthy();
  });
  it("shows a confirmed failure and removes the resolved banner", async () => {
    localStorage.setItem("fulfill.pending.v1", JSON.stringify(pendingRecord));
    mocks.checkPending.mockImplementation(async () => {
      localStorage.removeItem("fulfill.pending.v1");
      window.dispatchEvent(new Event("fulfill:pending"));
      return { ...pendingRecord, status: "FAILED", source: "Stellar Horizon" };
    });
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Check status" }));
    expect(await screen.findByText(/FAILED \(Stellar Horizon\)/)).toBeTruthy();
    expect(screen.queryByLabelText("Unconfirmed transaction")).toBeNull();
  });
});

describe("order creation review", () => {
  it("requires explicit consent before preparing a trusted oracle order", async () => {
    render(
      <MemoryRouter>
        <Create wallet={buyer} connect={() => {}} />
      </MemoryRouter>,
    );
    fillOrder();
    fireEvent.click(
      screen.getByRole("checkbox", {
        name: /enable experimental evidence review/i,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: /review order/i }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "trusted relayer terms",
    );
    expect(mocks.createOracleOrder).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("checkbox", { name: /accept the trusted relayer/i }),
    );
    fireEvent.click(screen.getByRole("button", { name: /review order/i }));
    expect(await screen.findByText("Review before signing")).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: /sign and fund order/i }),
    );
    await waitFor(() => expect(mocks.createOracleOrder).toHaveBeenCalledOnce());
    expect(mocks.createOracleOrder.mock.calls[0][0]).toMatchObject({
      buyer,
      supplier,
      quantity: 100n,
      unit_price: 100000000n,
      min_review_seconds: 3600n,
      oracle: "GBOQZK7OFMNMKRDGOTA4KAFSUXUCZ7CZ7KND7GYHDOC7DB74NL563WMG",
    });
    await waitFor(() =>
      expect(mocks.loadPage).toHaveBeenCalledWith(
        expect.stringMatching(
          /^\/evidence\?order=[a-f0-9]{64}&delivery=[a-f0-9]{64}&tx=/,
        ),
      ),
    );
  });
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
  it("keeps the newest refresh when an older request resolves later", async () => {
    renderOrder(buyer);
    const progress = await screen.findByRole("progressbar");
    expect(progress.getAttribute("aria-valuenow")).toBe("70");
    const original = (
      await mocks.getOrder.mock.results[0].value
    ).result.unwrap();
    let finishOld!: (value: unknown) => void;
    mocks.getOrder.mockReturnValueOnce(
      new Promise((resolve) => {
        finishOld = resolve;
      }),
    );
    mocks.getOrder.mockResolvedValueOnce({
      result: {
        unwrap: () => ({ ...original, quantity_accepted: 80n, released: 800n }),
      },
    });
    const refresh = screen.getByRole("button", { name: "Refresh" });
    fireEvent.click(refresh);
    fireEvent.click(refresh);
    await waitFor(() =>
      expect(progress.getAttribute("aria-valuenow")).toBe("80"),
    );
    await act(async () => finishOld({ result: { unwrap: () => original } }));
    expect(progress.getAttribute("aria-valuenow")).toBe("80");
  });
  it("does not let an in-flight read clear offline stale state", async () => {
    renderOrder(buyer);
    await screen.findByRole("progressbar");
    const original = (
      await mocks.getOrder.mock.results[0].value
    ).result.unwrap();
    let finishOld!: (value: unknown) => void;
    mocks.getOrder.mockReturnValueOnce(
      new Promise((resolve) => {
        finishOld = resolve;
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(mocks.getOrder).toHaveBeenCalledTimes(2));
    fireEvent(window, new Event("offline"));
    await act(async () => finishOld({ result: { unwrap: () => original } }));
    expect(screen.getByText(/Stale: refresh before signing/)).toBeTruthy();
    expect(
      (
        screen.getByRole("button", {
          name: /review and sign acceptance/i,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });
  it("marks a stalled refresh stale and ignores its late result", async () => {
    renderOrder(buyer);
    const progress = await screen.findByRole("progressbar");
    const original = (
      await mocks.getOrder.mock.results[0].value
    ).result.unwrap();
    let finishLate!: (value: unknown) => void;
    mocks.getOrder.mockReturnValueOnce(
      new Promise((resolve) => {
        finishLate = resolve;
      }),
    );
    vi.useFakeTimers();
    try {
      fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(15000);
      });
      expect(screen.getByText(/timed out.*refresh/i)).toBeTruthy();
      expect(screen.getByText(/Stale: refresh before signing/)).toBeTruthy();
      expect(
        (
          screen.getByRole("button", {
            name: /review and sign acceptance/i,
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(true);
      await act(async () =>
        finishLate({
          result: { unwrap: () => ({ ...original, quantity_accepted: 80n }) },
        }),
      );
      expect(progress.getAttribute("aria-valuenow")).toBe("70");
      expect(screen.getByText(/Stale: refresh before signing/)).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });
  it("submits the accepted quantity, delivery ID, and current sequence", async () => {
    renderOrder(buyer);
    const quantity = await screen.findByLabelText("Units to accept");
    fireEvent.change(quantity, { target: { value: "10" } });
    const delivery = screen.getByLabelText(
      "Stable delivery ID",
    ) as HTMLInputElement;
    const deliveryId = delivery.value;
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(
      screen.getByRole("button", { name: /review and sign acceptance/i }),
    );
    await waitFor(() => expect(mocks.submit).toHaveBeenCalledTimes(1));
    const args = mocks.acceptDelivery.mock.calls[0][0];
    expect(args.quantity).toBe(10n);
    expect(args.sequence).toBe(1n);
    expect(toHex(args.id)).toBe(id);
    expect(toHex(args.delivery_id)).toBe(deliveryId);
    expect(mocks.submit.mock.calls[0][1]).toMatchObject({
      kind: "accept",
      orderId: id,
      deliveryId,
      sequence: "1",
    });
  });
  it("rejects an acceptance exceeding the remaining units", async () => {
    renderOrder(buyer);
    fireEvent.change(await screen.findByLabelText("Units to accept"), {
      target: { value: "31" },
    });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(
      screen.getByRole("button", { name: /review and sign acceptance/i }),
    );
    expect((await screen.findByRole("alert")).textContent).toContain(
      "within the remaining units",
    );
    expect(mocks.acceptDelivery).not.toHaveBeenCalled();
    expect(mocks.submit).not.toHaveBeenCalled();
  });
  it("prepares a refund only after expiry and confirmation", async () => {
    mocks.getLatestLedger.mockResolvedValue({
      sequence: 124,
      closeTime: "2000000000",
    });
    renderOrder(buyer);
    const refund = await screen.findByRole("button", { name: /sign refund/i });
    fireEvent.click(refund);
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Confirm the consequences",
    );
    expect(mocks.refundExpired).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(refund);
    await waitFor(() => expect(mocks.submit).toHaveBeenCalledTimes(1));
    expect(toHex(mocks.refundExpired.mock.calls[0][0].id)).toBe(id);
    expect(mocks.submit.mock.calls[0][1]).toMatchObject({
      kind: "refund",
      orderId: id,
    });
  });
  it("looks up a receipt when its form is submitted", async () => {
    renderOrder();
    const input = await screen.findByLabelText("Delivery ID");
    fireEvent.change(input, { target: { value: "ab".repeat(32) } });
    fireEvent.submit(input.closest("form")!);
    expect(await screen.findByText("7 units · 7.00 USDC")).toBeTruthy();
    expect(mocks.getDelivery).toHaveBeenCalledTimes(1);
    fireEvent.change(input, { target: { value: "cd".repeat(32) } });
    expect(screen.queryByText("7 units · 7.00 USDC")).toBeNull();
  });
  it("discards a receipt response after the delivery ID changes", async () => {
    let finish!: (value: unknown) => void;
    mocks.getDelivery.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    renderOrder();
    const input = await screen.findByLabelText("Delivery ID");
    fireEvent.change(input, { target: { value: "ab".repeat(32) } });
    fireEvent.submit(input.closest("form")!);
    await waitFor(() => expect(mocks.getDelivery).toHaveBeenCalledTimes(1));
    fireEvent.change(input, { target: { value: "cd".repeat(32) } });
    await act(async () =>
      finish({
        result: { unwrap: () => ({ quantity: 7n, amount: 70000000n }) },
      }),
    );
    expect(screen.queryByText("7 units · 7.00 USDC")).toBeNull();
    expect(screen.queryByText("Checking delivery…")).toBeNull();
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
  it("paginates delivery events while keeping every entry accessible", async () => {
    const c = mocks.client();
    c.parseEvent = (_topic: unknown, value: number) => ({ name: "Accepted", data: { quantity: BigInt(value + 1), amount: 10000000n, delivery_id: new Uint8Array(32).fill(value) } });
    mocks.getEvents.mockResolvedValue({ events: Array.from({ length: 7 }, (_, i) => ({ topic: [], value: i, txHash: String(i).repeat(64), ledgerClosedAt: "2026-12-27T00:00:00Z" })) });
    renderOrder();
    const nav = await screen.findByRole("navigation", { name: "Delivery pagination" });
    expect(screen.getByText(/1 units accepted/)).toBeTruthy();
    expect(screen.queryByText(/7 units accepted/)).toBeNull();
    fireEvent.click(within(nav).getByRole("button", { name: "Next" }));
    expect(screen.getByText(/7 units accepted/)).toBeTruthy();
    expect(screen.queryByText(/1 units accepted/)).toBeNull();
  });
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

describe("order total", () => {
  it("explains missing values and calculates a total after entry", () => {
    render(
      <MemoryRouter>
        <Create wallet="" connect={() => {}} />
      </MemoryRouter>,
    );
    expect(screen.getByText("Enter quantity and price")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Quantity"), {
      target: { value: "3" },
    });
    fireEvent.change(screen.getByLabelText("Price per unit"), {
      target: { value: "2.50" },
    });
    expect(screen.getByText("7.50")).toBeTruthy();
  });
});

describe("testnet funds page", () => {
  it("offers trustline signing only after the connected account is active and lacks a trustline", async () => {
    mocks.testnetFunds.mockResolvedValue({
      active: true,
      xlm: "10",
      usdc: null,
    });
    render(
      <MemoryRouter>
        <Faucet wallet={buyer} connect={() => {}} />
      </MemoryRouter>,
    );
    const trust = screen.getByRole("button", {
      name: "Sign USDC trustline",
    }) as HTMLButtonElement;
    await waitFor(() => expect(trust.disabled).toBe(false));
    mocks.addUsdcTrustline.mockResolvedValue("ab".repeat(32));
    mocks.testnetFunds.mockResolvedValue({
      active: true,
      xlm: "10",
      usdc: "0.0000000",
    });
    fireEvent.click(trust);
    await waitFor(() =>
      expect(mocks.addUsdcTrustline).toHaveBeenCalledWith(buyer),
    );
    await screen.findByText(
      "USDC trustline already active. No signature is needed.",
    );
    expect(
      screen.queryByRole("button", { name: "Sign USDC trustline" }),
    ).toBeNull();
    expect(screen.getByRole("status").textContent).toContain(
      "USDC trustline submitted",
    );
  });
  it("does not offer trustline signing for an unfunded account", async () => {
    mocks.testnetFunds.mockResolvedValue({
      active: false,
      xlm: "0",
      usdc: null,
    });
    render(
      <MemoryRouter>
        <Faucet wallet={buyer} connect={() => {}} />
      </MemoryRouter>,
    );
    await screen.findByText(/Account: not active/);
    expect(
      screen.getByText(/Request testnet XLM in step 2 to activate/),
    ).toBeTruthy();
    expect(
      (
        screen.getByRole("button", {
          name: "Sign USDC trustline",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });
  it("explains why faucet actions require a connected wallet", () => {
    render(
      <MemoryRouter>
        <Faucet wallet="" connect={() => {}} />
      </MemoryRouter>,
    );
    expect(
      screen.getByText(/Connect your testnet wallet in step 1/),
    ).toBeTruthy();
    expect(screen.getByText("Connect your wallet first.")).toBeTruthy();
  });
});

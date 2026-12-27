// @vitest-environment jsdom
import React from "react";
import { Buffer } from "buffer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { Evidence } from "./Evidence";

const m = vi.hoisted(() => ({
  networkCheck: vi.fn(),
  getLatestLedger: vi.fn(),
  submit: vi.fn(),
  pending: vi.fn(),
  oracleClient: vi.fn(),
  openClaim: vi.fn(),
  counter: vi.fn(),
  getClaim: vi.fn(),
  getReceipt: vi.fn(),
  acceptDelivery: vi.fn(),
  refundExpired: vi.fn(),
  readRelayerProgress: vi.fn(),
}));
vi.mock("./stellar/relayer", async (original) => ({
  ...(await original<typeof import("./stellar/relayer")>()),
  readRelayerProgress: m.readRelayerProgress,
}));
vi.mock("./stellar/client", async (original) => ({
  ...(await original<typeof import("./stellar/client")>()),
  networkCheck: m.networkCheck,
  server: { getLatestLedger: m.getLatestLedger },
  submit: m.submit,
  pending: m.pending,
}));
vi.mock("./stellar/oracle", async (original) => ({
  ...(await original<typeof import("./stellar/oracle")>()),
  oracleClient: m.oracleClient,
}));
const buyer = "GC7UJMSYEH4RUBZOBXMFNLW3FOYT5JJD6URWLME2ADI5M2W2V5AVKVWF";
const supplier = "GACQMUHGRCF7G4X2TAWPXL2AE45V7FTVFS6OGMOQEVMKGAYDUAYHZZWU";
const oracle = "GBOQZK7OFMNMKRDGOTA4KAFSUXUCZ7CZ7KND7GYHDOC7DB74NL563WMG";
const order = {
  buyer,
  supplier,
  status: { tag: "Open" },
  quantity_total: 10n,
  quantity_accepted: 2n,
  next_sequence: 1n,
  expiry: 2000000000n,
  unit_price: 10000000n,
  deposited: 100000000n,
  released: 20000000n,
  refunded: 0n,
};
const claim = {
  sequence: 1n,
  quantity: 2n,
  review_ends: 1900000000n,
  supplier_manifest: '{"version":1,"links":["https://example.org/"]}',
  buyer_manifest: null,
};
beforeEach(() => {
  vi.clearAllMocks();
  m.readRelayerProgress.mockResolvedValue({ found: false });
  m.networkCheck.mockResolvedValue(undefined);
  m.getLatestLedger.mockResolvedValue({ closeTime: "1800000000" });
  m.pending.mockReturnValue(null);
  m.submit.mockResolvedValue("ab".repeat(32));
  m.getClaim.mockResolvedValue({ result: null });
  m.getReceipt.mockResolvedValue({ result: null });
  m.openClaim.mockResolvedValue({ kind: "claim" });
  m.counter.mockResolvedValue({ kind: "counter" });
  m.acceptDelivery.mockResolvedValue({ kind: "accept" });
  m.refundExpired.mockResolvedValue({ kind: "refund" });
  m.oracleClient.mockReturnValue({
    token: async () => ({
      result: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
    }),
    get_order: async () => ({ result: { unwrap: () => order } }),
    get_oracle_policy: async () => ({
      result: { oracle, min_review_seconds: 60n },
    }),
    get_claim: m.getClaim,
    get_oracle_receipt: m.getReceipt,
    open_claim: m.openClaim,
    submit_counter_evidence: m.counter,
    accept_delivery: m.acceptDelivery,
    refund_expired: m.refundExpired,
  });
});
afterEach(cleanup);
async function load() {
  fireEvent.click(
    screen.getByRole("button", { name: "Use confirmed sample IDs" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Load claim" }));
  await screen.findByRole("heading", { name: "On-chain claim" });
}
function consent() {
  fireEvent.change(screen.getByLabelText("Public HTTPS URLs"), {
    target: { value: "https://example.net/" },
  });
  fireEvent.click(
    screen.getByRole("checkbox", {
      name: /links and their contents are public/i,
    }),
  );
}
describe("evidence actions", () => {
  it("explains the review window without claiming a verdict or payment", async () => {
    m.getClaim.mockResolvedValue({ result: claim });
    render(<Evidence wallet="" connect={() => {}} />);
    await load();
    expect(screen.getByText("Evidence review window is open")).toBeTruthy();
    m.getLatestLedger.mockResolvedValue({ closeTime: "1900000000" });
    fireEvent.click(screen.getByRole("button", { name: "Load claim" }));
    expect(
      await screen.findByText("Evidence review window has closed"),
    ).toBeTruthy();
    expect(
      screen.getByText(/closed window does not mean assessment or payment/i),
    ).toBeTruthy();
  });
  it("shows the hosted report and lets the user check its assessment receipt", async () => {
    m.getClaim.mockResolvedValue({ result: claim });
    m.readRelayerProgress.mockResolvedValue({
      found: true,
      phase: "no_payment",
      assessmentHash: `0x${"ab".repeat(32)}`,
    });
    render(<Evidence wallet="" connect={() => {}} />);
    await load();
    expect(
      await screen.findByText("Relayer did not release a payment"),
    ).toBeTruthy();
    expect(screen.getByText(/does not distinguish an unsupported result/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /refresh claim and worker report/i })).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Use assessment for receipt lookup" }),
    );
    expect(
      (screen.getByLabelText("Assessment transaction hash") as HTMLInputElement)
        .value,
    ).toBe(`0x${"ab".repeat(32)}`);
    const readsBefore = m.getClaim.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: /refresh claim and worker report/i }));
    await waitFor(() => expect(m.getClaim.mock.calls.length).toBeGreaterThan(readsBefore));
  });
  it("distinguishes a claim superseded by another settlement", async () => {
    m.getClaim.mockResolvedValue({ result: { ...claim, sequence: 0n } });
    render(<Evidence wallet="" connect={() => {}} />);
    await load();
    expect(screen.getByText("Claim is no longer current")).toBeTruthy();
  });
  it("recovers from a stalled claim read and ignores a late response", async () => {
    render(<Evidence wallet="" connect={() => {}} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Use confirmed sample IDs" }),
    );
    let finish!: (value: unknown) => void;
    m.getClaim.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    vi.useFakeTimers();
    try {
      fireEvent.click(screen.getByRole("button", { name: "Load claim" }));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(15000);
      });
      expect(screen.getByRole("alert").textContent).toMatch(/timed out/i);
      expect(
        (
          screen.getByRole("button", {
            name: "Load claim",
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(false);
      await act(async () => finish({ result: claim }));
      expect(
        screen.queryByRole("heading", { name: "On-chain claim" }),
      ).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
  it("distinguishes a matching oracle receipt from a missing or unrelated one", async () => {
    render(<Evidence wallet="" connect={() => {}} />);
    await load();
    fireEvent.change(screen.getByLabelText("Assessment transaction hash"), {
      target: { value: "0x" + "aa".repeat(32) },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Check oracle receipt" }),
    );
    expect((await screen.findByRole("status")).textContent).toMatch(
      /No oracle acceptance/,
    );
    const orderId =
      "28aeac2d65a8cdf4258c4d1d6411a95bdcf66299c4d5888a1142ddad0498a4dc";
    const deliveryId =
      "d281e13c41f88a0b9744a447e676a32a814544fe362053b4885eea990339ac95";
    m.getReceipt.mockResolvedValue({
      result: {
        order_id: Buffer.from(orderId, "hex"),
        delivery_id: Buffer.from(deliveryId, "hex"),
        quantity: 1n,
        sequence: 0n,
      },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Check oracle receipt" }),
    );
    expect((await screen.findByRole("status")).textContent).toMatch(
      /oracle accepted 1 units/,
    );
    m.getReceipt.mockResolvedValue({
      result: {
        order_id: Buffer.alloc(32),
        delivery_id: Buffer.from(deliveryId, "hex"),
        quantity: 1n,
        sequence: 0n,
      },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Check oracle receipt" }),
    );
    expect((await screen.findByRole("status")).textContent).toMatch(
      /another order or delivery/,
    );
  });
  it("rejects a malformed assessment hash before querying the receipt", async () => {
    render(<Evidence wallet="" connect={() => {}} />);
    await load();
    fireEvent.change(screen.getByLabelText("Assessment transaction hash"), {
      target: { value: "not-a-hash" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Check oracle receipt" }),
    );
    expect((await screen.findByRole("alert")).textContent).toMatch(
      /64-character assessment/,
    );
    expect(m.getReceipt).not.toHaveBeenCalled();
  });
  it("does not treat a transaction hash in a URL as confirmation", () => {
    const hash = "ab".repeat(32);
    window.history.replaceState({}, "", `/?tx=${hash}`);
    try {
      render(<Evidence wallet="" connect={() => {}} />);
      expect(screen.getByRole("status").textContent).toMatch(
        /verify its status/i,
      );
      expect(screen.queryByText(/confirmed testnet transaction/i)).toBeNull();
      expect(
        screen
          .getByRole("link", { name: /view on stellar expert/i })
          .getAttribute("href"),
      ).toContain(hash);
    } finally {
      window.history.replaceState({}, "", "/");
    }
  });
  it("clears settlement confirmation when the connected wallet changes", async () => {
    const view = render(<Evidence wallet={buyer} connect={() => {}} />);
    await load();
    const checkbox = screen.getByRole("checkbox", {
      name: /buyer-signed action is irreversible/i,
    }) as HTMLInputElement;
    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(true);
    view.rerender(<Evidence wallet={supplier} connect={() => {}} />);
    expect(checkbox.checked).toBe(false);
  });
  it("prepares buyer acceptance with the live sequence and chosen delivery ID", async () => {
    render(<Evidence wallet={buyer} connect={() => {}} />);
    await load();
    fireEvent.change(screen.getByLabelText("Units to accept"), {
      target: { value: "3" },
    });
    expect(screen.getByText("3.00 USDC")).toBeTruthy();
    fireEvent.click(
      screen.getByRole("checkbox", {
        name: /buyer-signed action is irreversible/i,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Sign acceptance" }));
    await waitFor(() => expect(m.acceptDelivery).toHaveBeenCalledOnce());
    expect(m.acceptDelivery.mock.calls[0][0]).toMatchObject({
      sequence: 1n,
      quantity: 3n,
    });
    expect(m.submit).toHaveBeenCalledOnce();
  });
  it("prepares a buyer refund only after ledger expiry", async () => {
    m.getLatestLedger.mockResolvedValue({ closeTime: "2000000000" });
    render(<Evidence wallet={buyer} connect={() => {}} />);
    await load();
    fireEvent.click(
      screen.getByRole("checkbox", {
        name: /buyer-signed action is irreversible/i,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Sign refund" }));
    await waitFor(() => expect(m.refundExpired).toHaveBeenCalledOnce());
    expect(m.acceptDelivery).not.toHaveBeenCalled();
  });
  it("blocks a non-buyer from signing a settlement", async () => {
    render(<Evidence wallet={supplier} connect={() => {}} />);
    await load();
    fireEvent.change(screen.getByLabelText("Units to accept"), {
      target: { value: "1" },
    });
    fireEvent.click(
      screen.getByRole("checkbox", {
        name: /buyer-signed action is irreversible/i,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Sign acceptance" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(
      /Only the buyer/,
    );
    expect(m.submit).not.toHaveBeenCalled();
  });
  it("clears confirmation if expiry is crossed before signing", async () => {
    m.getLatestLedger
      .mockResolvedValueOnce({ closeTime: "1800000000" })
      .mockResolvedValueOnce({ closeTime: "2000000000" });
    render(<Evidence wallet={buyer} connect={() => {}} />);
    await load();
    fireEvent.change(screen.getByLabelText("Units to accept"), {
      target: { value: "1" },
    });
    const checkbox = screen.getByRole("checkbox", {
      name: /buyer-signed action is irreversible/i,
    }) as HTMLInputElement;
    fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole("button", { name: "Sign acceptance" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(
      /expiry status has changed/,
    );
    expect(checkbox.checked).toBe(false);
    expect(m.submit).not.toHaveBeenCalled();
  });
  it("builds a supplier-signed claim using the latest sequence and canonical URLs", async () => {
    render(<Evidence wallet={supplier} connect={() => {}} />);
    await load();
    consent();
    fireEvent.change(screen.getByLabelText("Supplier claim quantity"), {
      target: { value: "2" },
    });
    fireEvent.change(
      screen.getByLabelText("Supplier review end · local time"),
      { target: { value: "2030-01-01T00:00" } },
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Sign supplier claim" }),
    );
    await waitFor(() => expect(m.openClaim).toHaveBeenCalledOnce());
    expect(m.openClaim.mock.calls[0][0]).toMatchObject({
      sequence: 1n,
      quantity: 2n,
      supplier_manifest: '{"version":1,"links":["https://example.net/"]}',
    });
    expect(m.submit).toHaveBeenCalledOnce();
  });
  it("lets only the buyer submit counterevidence before the deadline", async () => {
    m.getClaim.mockResolvedValue({ result: claim });
    render(<Evidence wallet={buyer} connect={() => {}} />);
    await load();
    consent();
    fireEvent.click(
      screen.getByRole("button", { name: "Sign buyer counterevidence" }),
    );
    await waitFor(() => expect(m.counter).toHaveBeenCalledOnce());
    expect(m.counter.mock.calls[0][0].buyer_manifest).toBe(
      '{"version":1,"links":["https://example.net/"]}',
    );
  });
  it("rejects a different wallet without constructing a counterevidence transaction", async () => {
    m.getClaim.mockResolvedValue({ result: claim });
    render(<Evidence wallet={supplier} connect={() => {}} />);
    await load();
    consent();
    fireEvent.click(
      screen.getByRole("button", { name: "Sign buyer counterevidence" }),
    );
    expect((await screen.findByRole("alert")).textContent).toMatch(
      /buyer wallet/,
    );
    expect(m.counter).not.toHaveBeenCalled();
    expect(m.submit).not.toHaveBeenCalled();
  });
  it("does not sign after the review window closes", async () => {
    m.getClaim.mockResolvedValue({ result: claim });
    m.getLatestLedger.mockResolvedValue({ closeTime: "1900000000" });
    render(<Evidence wallet={buyer} connect={() => {}} />);
    await load();
    consent();
    fireEvent.click(
      screen.getByRole("button", { name: "Sign buyer counterevidence" }),
    );
    expect((await screen.findByRole("alert")).textContent).toMatch(
      /review period has closed/,
    );
    expect(m.submit).not.toHaveBeenCalled();
  });
});

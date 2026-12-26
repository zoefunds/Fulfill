// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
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
  m.networkCheck.mockResolvedValue(undefined);
  m.getLatestLedger.mockResolvedValue({ closeTime: "1800000000" });
  m.pending.mockReturnValue(null);
  m.submit.mockResolvedValue("ab".repeat(32));
  m.getClaim.mockResolvedValue({ result: null });
  m.openClaim.mockResolvedValue({ kind: "claim" });
  m.counter.mockResolvedValue({ kind: "counter" });
  m.oracleClient.mockReturnValue({
    token: async () => ({
      result: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
    }),
    get_order: async () => ({ result: { unwrap: () => order } }),
    get_oracle_policy: async () => ({
      result: { oracle, min_review_seconds: 60n },
    }),
    get_claim: m.getClaim,
    open_claim: m.openClaim,
    submit_counter_evidence: m.counter,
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
  fireEvent.click(screen.getByRole("checkbox"));
}
describe("evidence actions", () => {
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

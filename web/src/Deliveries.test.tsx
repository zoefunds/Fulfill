// @vitest-environment jsdom
import React from "react";
import { beforeEach, afterEach, it, expect, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
} from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { Deliveries } from "./Deliveries";
const m = vi.hoisted(() => ({
  read: vi.fn(),
  summary: vi.fn(),
  reconcile: vi.fn(),
  pay: vi.fn(),
  record: vi.fn(),
  submit: vi.fn(),
  revision: vi.fn(),
}));
vi.mock("./stellar/client", () => ({
  CONTRACT: "core",
  TOKEN: "token",
  networkCheck: async () => {},
  pending: () => null,
  submit: m.submit,
  server: { getLatestLedger: async () => ({ closeTime: "100" }) },
  client: () => ({
    token: async () => ({ result: "token" }),
    get_order: async () => ({
      result: {
        unwrap: () => ({
          buyer: "buyer",
          supplier: "supplier",
          quantity_total: 100n,
          quantity_accepted: 0n,
          unit_price: 100000n,
          deposited: 10000000n,
          released: 0n,
          refunded: 0n,
          expiry: 10000n,
          next_sequence: 0n,
          status: { tag: "Open" },
        }),
      },
    }),
  }),
}));
vi.mock("./stellar/ledger", () => ({
  LEDGER_CONTRACT: "ledger",
  ledgerClient: () => ({
    settlement: async () => ({ result: "core" }),
    summary: m.summary,
    batches: m.read,
    reconcile: m.reconcile,
    pay_batch: m.pay,
    record_batch: m.record,
    revision: m.revision,
  }),
}));
const batch = {
  index: 0,
  revision: 2,
  label: "Cartons",
  sent: 100n,
  received: 70n,
  damaged: 10n,
  missing: 5n,
  awaiting: 15n,
  paid: 0n,
  reason: 4,
  response: 0,
  expected_at: 1000n,
  updated_at: 10n,
  author: "buyer",
  action: 1,
  delivery: undefined,
};
const id = "ab".repeat(32);
function view(wallet = "") {
  return render(
    <MemoryRouter initialEntries={[`/orders/${id}/deliveries`]}>
      <Routes>
        <Route
          path="/orders/:id/deliveries"
          element={<Deliveries wallet={wallet} connect={async () => {}} />}
        />
      </Routes>
    </MemoryRouter>,
  );
}
beforeEach(() => {
  vi.resetAllMocks();
  m.read.mockResolvedValue({ result: [batch] });
  m.summary.mockResolvedValue({
    result: { count: 1, allocated: 100n, paid: 0n },
  });
  m.reconcile.mockResolvedValue({ type: "reconcile" });
  m.pay.mockResolvedValue({ type: "pay" });
  m.submit.mockResolvedValue("aa".repeat(32));
  m.revision.mockResolvedValue({ result: { unwrap: () => batch } });
});
afterEach(cleanup);
it("reads shared records without showing unauthorized editing or payment", async () => {
  view();
  await screen.findByText("Cartons");
  expect(screen.queryByText("Reconcile received quantities")).toBeNull();
  expect(screen.queryByText("Sign shipment record")).toBeNull();
  expect(screen.getByText("Download spreadsheet (CSV)")).toBeTruthy();
});
it("validates category conservation before calling the ledger", async () => {
  view("buyer");
  await screen.findByText("Cartons");
  fireEvent.change(screen.getByLabelText("Missing"), {
    target: { value: "6" },
  });
  fireEvent.submit(
    screen
      .getByRole("button", { name: "Sign reconciliation" })
      .closest("form")!,
  );
  expect(screen.getByRole("alert").textContent).toContain("total 100");
  expect(m.reconcile).not.toHaveBeenCalled();
});
it("records receipt without creating a payout", async () => {
  view("buyer");
  await screen.findByText("Cartons");
  fireEvent.submit(
    screen
      .getByRole("button", { name: "Sign reconciliation" })
      .closest("form")!,
  );
  await waitFor(() => expect(m.submit).toHaveBeenCalled());
  expect(m.reconcile).toHaveBeenCalledWith(
    expect.objectContaining({
      received: 70n,
      damaged: 10n,
      missing: 5n,
      awaiting: 15n,
      revision: 2,
    }),
  );
  expect(m.pay).not.toHaveBeenCalled();
});
it("requires separate payment approval and binds the revision and settlement sequence", async () => {
  view("buyer");
  await screen.findByText("Cartons");
  const button = screen.getByRole("button", { name: /Sign payment/ });
  expect((button as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByLabelText(/I approve this quantity/));
  fireEvent.click(button);
  await waitFor(() =>
    expect(m.pay).toHaveBeenCalledWith(
      expect.objectContaining({ index: 0, revision: 2, sequence: 0n }),
    ),
  );
  expect(m.submit).toHaveBeenCalledWith(
    { type: "pay" },
    expect.objectContaining({ kind: "pay-batch" }),
  );
});
it("supplier can record and respond but cannot classify or pay", async () => {
  view("supplier");
  await screen.findByText("Cartons");
  expect(screen.getByText("Sign shipment record")).toBeTruthy();
  expect(screen.getByText("Respond to the buyer")).toBeTruthy();
  expect(screen.queryByText("Reconcile received quantities")).toBeNull();
  expect(screen.queryByRole("button", { name: /Sign payment/ })).toBeNull();
});
it("keeps records read-only when refresh fails", async () => {
  view("buyer");
  await screen.findByText("Cartons");
  m.read.mockRejectedValue(Error("RPC unavailable"));
  fireEvent.click(screen.getByText("Refresh shared ledger"));
  await screen.findByRole("alert");
  expect(
    (screen.getByText("Sign reconciliation") as HTMLButtonElement).disabled,
  ).toBe(true);
  expect(
    (screen.getByText("Download spreadsheet (CSV)") as HTMLButtonElement)
      .disabled,
  ).toBe(true);
});

it("paginates shared batches and resets to matching results when filtering", async () => {
  const rows = Array.from({ length: 13 }, (_, index) => ({
    ...batch,
    index,
    label: `Cartons ${index + 1}`,
  }));
  m.summary.mockResolvedValue({
    result: { count: 13, allocated: 100n, paid: 0n },
  });
  m.read.mockImplementation(async ({ start }) => ({
    result: rows.slice(start, start + 10),
  }));
  view();
  await screen.findByText("Cartons 1");
  expect(screen.queryByText("Cartons 7")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(screen.getByText("Cartons 7")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Search goods"), {
    target: { value: "Cartons 13" },
  });
  expect(screen.getByText("Cartons 13")).toBeTruthy();
  expect(screen.queryByText("Cartons 7")).toBeNull();
});

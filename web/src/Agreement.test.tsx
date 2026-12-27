// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { Agreement } from "./Agreement";
const mock = vi.hoisted(() => ({
  agree: vi.fn(),
  submit: vi.fn(),
  get: vi.fn(),
}));
vi.mock("./stellar/settlementV2", () => ({
  V2_CONTRACT: "test-v2",
  settlementV2Client: () => ({ agree: mock.agree }),
  verifySettlementV2: async () => ({
    get_order: mock.get,
    get_proposal: async () => {
      throw Error("Missing");
    },
  }),
}));
vi.mock("./stellar/client", () => ({
  pending: () => null,
  server: { getLatestLedger: async () => ({ closeTime: 10 }) },
  submit: mock.submit,
}));
const order = {
  agreed: false,
  batches: 0,
  revision: 0n,
  unshipped: 100n,
  deposited: 1000n,
  released: 0n,
  refunded: 0n,
  terms: {
    buyer: "buyer",
    supplier: "supplier",
    arbitrator: "arbitrator",
    quantity: 100n,
    unit_price: 10n,
    accept_by: 100n,
    ship_by: 200n,
    inspection_seconds: 3600n,
    arbitration_seconds: 7200n,
    fallback_supplier_bps: 2500,
  },
};
beforeEach(() => {
  vi.clearAllMocks();
  mock.get.mockResolvedValue({ result: { unwrap: () => order } });
  mock.agree.mockResolvedValue({});
  mock.submit.mockResolvedValue("confirmed-test-hash");
});
afterEach(cleanup);
function page(wallet: string) {
  return render(
    <MemoryRouter initialEntries={[`/agreements/${"a".repeat(64)}`]}>
      <Routes>
        <Route
          path="/agreements/:id"
          element={<Agreement wallet={wallet} connect={async () => {}} />}
        />
      </Routes>
    </MemoryRouter>,
  );
}
it("requires review and explicit consent before supplier accepts", async () => {
  page("supplier");
  const review = await screen.findByRole("button", {
    name: "Review accept order terms",
  });
  fireEvent.click(review);
  const sign = screen.getByRole("button", { name: "Sign reviewed action" });
  expect(sign.hasAttribute("disabled")).toBe(true);
  fireEvent.click(screen.getByLabelText(/I approve these exact terms/));
  expect(sign.hasAttribute("disabled")).toBe(false);
  fireEvent.click(sign);
  await waitFor(() => expect(mock.agree).toHaveBeenCalledOnce());
  expect(mock.agree.mock.calls[0][0].revision).toBe(0n);
  expect(mock.submit.mock.calls[0][1]).toMatchObject({
    kind: "v2:agree",
    contractId: "test-v2",
  });
});
it("does not expose supplier acceptance to a public observer", async () => {
  page("observer");
  await screen.findByText("Awaiting supplier agreement");
  expect(
    screen.queryByRole("button", { name: "Review accept order terms" }),
  ).toBeNull();
});
it("disables signing after a read failure instead of treating unknown state as an empty order", async () => {
  mock.get.mockRejectedValue(Error("RPC unavailable"));
  page("supplier");
  await screen.findByRole("alert");
  expect(
    screen.queryByRole("button", { name: "Review accept order terms" }),
  ).toBeNull();
  expect(mock.submit).not.toHaveBeenCalled();
});

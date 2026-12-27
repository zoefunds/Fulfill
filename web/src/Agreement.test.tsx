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
import { Agreement, NewAgreement } from "./Agreement";
const mock = vi.hoisted(() => ({
  agree: vi.fn(),
  create: vi.fn(),
  submit: vi.fn(),
  get: vi.fn(),
}));
vi.mock("./stellar/settlementV2", () => ({
  V2_CONTRACT: "test-v2",
  settlementV2Client: () => ({ agree: mock.agree, create: mock.create }),
  verifySettlementV2: async () => ({
    get_order: mock.get,
    get_proposal: async () => {
      throw Error("Missing");
    },
  }),
}));
vi.mock("./navigation", () => ({ loadPage: vi.fn() }));
vi.mock("./stellar/client", () => ({
  CONTRACT: "legacy-contract",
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

const buyer = "GBA5ZPQYNQYVJS7D56MCRZJKMAUXLSGXO2MZMEZNHWWEZWQYGRHH5R3I";
const supplier = "GDHHWNMKHZJOXFUHYK3LWWG5LG4WZUZE4IBNGMJOCOEUK4IDRL2M24VU";
const arbitrator = "GC7IOCBH2YQJFDEZDA3NINSWOXDXCC3KXMT7BGYI45TVX62FTLK67KP7";
async function creation() {
  const view = render(
    <MemoryRouter>
      <NewAgreement wallet={buyer} connect={async () => {}} />
    </MemoryRouter>,
  );
  await waitFor(() =>
    expect(
      screen
        .getByRole("button", { name: "Review create order" })
        .closest("fieldset")?.disabled,
    ).toBe(false),
  );
  for (const [label, value] of [
    ["Supplier public wallet address", supplier],
    ["Agreed arbitrator public wallet address", arbitrator],
    ["Total units", "3"],
    ["USDC price per unit", "2.50"],
    ["Supplier acceptance deadline · local time", "2035-01-01T10:00"],
    ["Shipment deadline · local time", "2035-01-02T10:00"],
    ["Inspection duration · whole hours", "24"],
    ["Arbitration duration · whole hours", "48"],
    ["Supplier percentage of disputed funds at timeout", "25"],
  ]) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  return view;
}
it("reviews all parties and the exact new-order amount before allowing funding", async () => {
  await creation();
  expect(screen.getByText("7.50 USDC")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Review create order" }));
  const review = await screen.findByText(/Fund 7.50 testnet USDC/);
  expect(review.textContent).toContain(arbitrator);
  expect(review.textContent).toContain("Fallback supplier share: 25%");
  expect(
    screen
      .getByRole("button", { name: "Sign reviewed action" })
      .hasAttribute("disabled"),
  ).toBe(true);
  expect(mock.create).not.toHaveBeenCalled();
});
it("rejects a fallback share outside the approved percentage range", async () => {
  await creation();
  fireEvent.change(
    screen.getByLabelText("Supplier percentage of disputed funds at timeout"),
    { target: { value: "101" } },
  );
  fireEvent.click(screen.getByRole("button", { name: "Review create order" }));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: "Sign reviewed action" }),
  ).toBeNull();
});
it("invalidates a reviewed order when its quantities change", async () => {
  await creation();
  fireEvent.click(screen.getByRole("button", { name: "Review create order" }));
  await screen.findByText(/Fund 7.50 testnet USDC/);
  fireEvent.click(screen.getByLabelText(/I approve these exact terms/));
  fireEvent.change(screen.getByLabelText("Total units"), {
    target: { value: "4" },
  });
  expect(
    screen.queryByRole("button", { name: "Sign reviewed action" }),
  ).toBeNull();
  expect(mock.create).not.toHaveBeenCalled();
});

it("clears the draft total and review when the connected buyer changes", async () => {
  const view = await creation();
  fireEvent.click(screen.getByRole("button", { name: "Review create order" }));
  await screen.findByText(/Fund 7.50 testnet USDC/);
  view.rerender(
    <MemoryRouter>
      <NewAgreement wallet={supplier} connect={async () => {}} />
    </MemoryRouter>,
  );
  expect(screen.queryByText("7.50 USDC")).toBeNull();
  expect(
    screen.queryByRole("button", { name: "Sign reviewed action" }),
  ).toBeNull();
  expect((screen.getByLabelText("Total units") as HTMLInputElement).value).toBe(
    "",
  );
});

// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Profile } from "./Profile";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it.skipIf(import.meta.env.VITE_FULFILL_LIVE_TEST !== "1")(
  "reads a real account and finds a known buyer-controlled order",
  async () => {
    vi.stubGlobal(
      "Uint8Array",
      Object.getPrototypeOf(new TextEncoder().encode("")).constructor,
    );
    const wallet = "GBA5ZPQYNQYVJS7D56MCRZJKMAUXLSGXO2MZMEZNHWWEZWQYGRHH5R3I";
    const id =
      "f02e1925186f696cb4db97bac2b5186a38614bf429284f1e5a7af77c0be1d0e3";
    render(
      <MemoryRouter>
        <Profile wallet={wallet} connect={() => {}} />
      </MemoryRouter>,
    );
    await screen.findByText(/XLM:/, {}, { timeout: 20000 });
    const input = screen.getByLabelText("Find an older order by ID");
    fireEvent.change(input, { target: { value: id } });
    fireEvent.click(screen.getByRole("button", { name: "Check order" }));
    await screen.findByText(/supplied ID was checked/, {}, { timeout: 20000 });
    const order = await screen.findByText(id, {}, { timeout: 20000 });
    expect(order).toBeTruthy();
    expect(
      screen
        .getAllByRole("link", { name: "View order" })
        .map((link) => link.getAttribute("href")),
    ).toContain(`/orders/${id}`);

  },
  45000,
);

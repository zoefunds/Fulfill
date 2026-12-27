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
  "reads a real account and finds a known sandbox order",
  async () => {
    vi.stubGlobal(
      "Uint8Array",
      Object.getPrototypeOf(new TextEncoder().encode("")).constructor,
    );
    const wallet = "GC7UJMSYEH4RUBZOBXMFNLW3FOYT5JJD6URWLME2ADI5M2W2V5AVKVWF";
    const id =
      "109b03261f007947b09e2c9c3cc1d0dcc14a33e7a148b78024573f4ce27d1606";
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
    ).toContain(`/evidence?order=${id}`);
    const claimLink = screen.getByRole("link", { name: /review claim.*45583d30/i });
    expect(claimLink.getAttribute("href")).toContain(`order=${id}&delivery=45583d30b032ef39a1f20bb25e374b3bb3c37d99a8d9b15235b66e1a8a081a61`);
  },
  45000,
);

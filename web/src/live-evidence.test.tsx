// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Evidence } from "./Evidence";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});
it.skipIf(import.meta.env.VITE_FULFILL_LIVE_TEST !== "1")(
  "reads hosted progress for the public synthetic test claim",
  async () => {
    vi.stubGlobal(
      "Uint8Array",
      Object.getPrototypeOf(new TextEncoder().encode("")).constructor,
    );
    const nativeFetch = globalThis.fetch;
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      headers.set("User-Agent", "Mozilla/5.0 FulfillTestnetViewer/1.0");
      return nativeFetch(input, { ...init, headers });
    });
    window.history.replaceState(
      {},
      "",
      "/?order=2ea96acfe4d9e5a96fe206626c3121e2c44769087142e8887ece40da62c8fe99&delivery=dcd0ed195866a53cc87548ca7131d05ede07faf1f97cd56b096088165951ba14",
    );
    render(<Evidence wallet="" connect={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Load claim" }));
    await screen.findByRole(
      "heading",
      { name: "On-chain claim" },
      { timeout: 20000 },
    );
    expect(
      await screen.findByText(
        "Relayer did not release a payment",
        {},
        { timeout: 15000 },
      ),
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Use assessment for receipt lookup" }),
    );
    expect(
      (screen.getByLabelText("Assessment transaction hash") as HTMLInputElement)
        .value,
    ).toBe(
      "0x4525fa9d99853827498b9fd2022361b42201b4c36b3a539b7a4384602e5f0854",
    );
  },
  35000,
);

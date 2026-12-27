// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, it, expect, vi } from "vitest";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { Agreement } from "./Agreement";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it.skipIf(import.meta.env.VITE_FULFILL_LIVE_TEST !== "1")(
  "reads the confirmed checklist-v2 order through the real frontend",
  async () => {
    vi.stubGlobal(
      "Uint8Array",
      Object.getPrototypeOf(new TextEncoder().encode("")).constructor,
    );
    const id =
      "3a7446e8f933b28a5c9229c19419cf48e1bfa023b0a663786872e53183b41011";
    render(
      <MemoryRouter initialEntries={[`/agreements/${id}`]}>
        <Routes>
          <Route
            path="/agreements/:id"
            element={<Agreement wallet="" connect={async () => {}} />}
          />
        </Routes>
      </MemoryRouter>,
    );
    await screen.findByRole(
      "heading",
      { name: "Deliveries and receipt reports" },
      { timeout: 45000 },
    );
    expect(screen.getByText(/Fallback: 25%/)).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  },
  50000,
);

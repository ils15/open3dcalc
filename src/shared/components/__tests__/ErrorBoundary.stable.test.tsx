import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/shared/config/betaChannel", () => ({ isBetaChannel: false }));

import { ErrorBoundary } from "../ErrorBoundary";

function Thrower(): never {
  throw new Error("synthetic stable boundary failure");
}

const SOURCE_BYTES = {
  open3dcalc_customers_v1: '{ "state" : {"customers": []}, "version": 1 }\n',
  open3dcalc_quotes_v1: '{"state":{"quotes":[]},"version":1}',
  open3dcalc_history_v2: '{"state":{"entries":[]},"version":2}',
} as const;
const CONSENT_RECEIPT_BYTES =
  '{"state":{"withdrawnReceipts":[{"receipt_id":"synthetic-receipt","withdrawn_at":"2026-10-30T00:00:00.000Z"}]},"version":1}';

describe("ErrorBoundary Stable recovery", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    Object.defineProperty(window, "location", {
      value: { reload: vi.fn() },
      writable: true,
      configurable: true,
    });
  });

  it("preserves raw Stable source bytes and the user's theme on reset", () => {
    for (const [key, raw] of Object.entries(SOURCE_BYTES)) {
      window.localStorage.setItem(key, raw);
    }
    window.localStorage.setItem("open3dcalc_theme", "dark");
    window.localStorage.setItem("open3dcalc_onboarded", "true");

    render(
      <ErrorBoundary>
        <Thrower />
      </ErrorBoundary>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Limpar Cache Local" }));

    for (const [key, raw] of Object.entries(SOURCE_BYTES)) {
      expect(window.localStorage.getItem(key)).toBe(raw);
    }
    expect(window.localStorage.getItem("open3dcalc_theme")).toBe("dark");
    expect(window.localStorage.getItem("open3dcalc_onboarded")).toBeNull();
    expect(window.location.reload).toHaveBeenCalledOnce();
  });

  it("preserves the consent withdrawal receipt across recovery", () => {
    window.localStorage.setItem("open3dcalc_consent_v1", CONSENT_RECEIPT_BYTES);

    render(
      <ErrorBoundary>
        <Thrower />
      </ErrorBoundary>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Limpar Cache Local" }));

    expect(window.localStorage.getItem("open3dcalc_consent_v1")).toBe(
      CONSENT_RECEIPT_BYTES,
    );
    expect(window.location.reload).toHaveBeenCalledOnce();
  });
});

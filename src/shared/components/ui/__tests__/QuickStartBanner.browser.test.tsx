import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "@/shared/i18n/i18n";
import { QuickStartBanner } from "../QuickStartBanner";

const QUICK_START_KEY = "open3dcalc_quickstart_dismissed";

afterEach(() => {
  window.localStorage.removeItem(QUICK_START_KEY);
  vi.restoreAllMocks();
});

describe("QuickStart manifest access in an isolated browser profile", () => {
  it("reads and writes the shipped dismissal key without a manifest denial", () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});

    render(<QuickStartBanner />);
    const dismiss = screen.getAllByRole("button")[0];
    if (!dismiss)
      throw new Error("QuickStart dismissal button was not rendered");
    fireEvent.click(dismiss);

    expect(window.localStorage.getItem(QUICK_START_KEY)).toBe("true");
    expect(warning).not.toHaveBeenCalledWith(
      expect.stringContaining(
        `denied unknown storage key "${QUICK_START_KEY}"`,
      ),
    );
  });
});

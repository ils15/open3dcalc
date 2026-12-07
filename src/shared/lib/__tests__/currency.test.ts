import { describe, expect, it } from "vitest";

import {
  formatCurrency,
  INVALID_CURRENCY_MARKER,
  roundCurrency,
} from "@/shared/lib/currency";

describe("formatCurrency", () => {
  it("formats finite zero as a real zero value", () => {
    expect(formatCurrency(0, "BRL")).toContain("0,00");
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    "returns the invalid-value marker for non-finite input (%s)",
    (value) => {
      expect(formatCurrency(value, "BRL")).toBe(INVALID_CURRENCY_MARKER);
    },
  );
});

describe("roundCurrency", () => {
  it("applies fail-high (ceiling) rounding so fractional centavos never underestimate", () => {
    expect(roundCurrency(10.004)).toBe(10.01);
    expect(roundCurrency(10.001)).toBe(10.01);
    expect(roundCurrency(10.005)).toBe(10.01);
    expect(roundCurrency(10 / 3)).toBe(3.34);
  });

  it("preserves exact centavo values despite IEEE-754 representation noise", () => {
    expect(roundCurrency(10.0)).toBe(10);
    expect(roundCurrency(0.14)).toBe(0.14);
    expect(roundCurrency(0.29)).toBe(0.29);
    expect(roundCurrency(0)).toBe(0);
    expect(Object.is(roundCurrency(0), 0)).toBe(true);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    "preserves non-finite input instead of inventing zero (%s)",
    (value) => {
      const rounded = roundCurrency(value);
      if (Number.isNaN(value)) {
        expect(Number.isNaN(rounded)).toBe(true);
      } else {
        expect(rounded).toBe(value);
      }
    },
  );
});

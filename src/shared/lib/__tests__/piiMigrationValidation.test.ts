import { describe, expect, it } from "vitest";
import {
  isValidCustomerName,
  isValidCustomerSnapshot,
  isValidNonNegativeFiniteAmount,
  isValidOptionalTimestamp,
  isValidQuoteItemName,
} from "../piiMigrationValidation";

describe("canonical PII migration name validators", () => {
  it.each([
    ["A", false],
    ["  A  ", false],
    ["  AB  ", true],
    ["\tName\n", true],
    ["  ", false],
    [42, false],
  ])("validates customer names %j", (name, expected) => {
    expect(isValidCustomerName(name)).toBe(expected);
  });

  it("rejects a customer snapshot with a one-character name", () => {
    expect(isValidCustomerSnapshot({ name: "A" })).toBe(false);
    expect(isValidCustomerSnapshot({ name: "  Ada  " })).toBe(true);
  });

  it.each([
    [undefined, true],
    [0, true],
    [Number.MAX_SAFE_INTEGER, true],
    [null, false],
    [-1, false],
    [1.5, false],
    [Number.MAX_SAFE_INTEGER + 1, false],
    ["1700000000000", false],
  ])("validates optional timestamps %j", (timestamp, expected) => {
    expect(isValidOptionalTimestamp(timestamp)).toBe(expected);
  });

  it.each([
    ["Item", true],
    ["  Item  ", true],
    ["", false],
    [" \t\n ", false],
    [42, false],
  ])("validates quote item names %j", (name, expected) => {
    expect(isValidQuoteItemName(name)).toBe(expected);
  });
});

describe("canonical monetary amount validator", () => {
  it.each([
    [0, true],
    [12.5, true],
    [-0.01, false],
    [Number.POSITIVE_INFINITY, false],
    [Number.NaN, false],
    ["12.5", false],
    [undefined, false],
  ])("validates a required amount %j", (amount, expected) => {
    expect(isValidNonNegativeFiniteAmount(amount)).toBe(expected);
  });
});

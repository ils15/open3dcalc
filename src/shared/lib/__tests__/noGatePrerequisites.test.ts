import { describe, expect, it } from "vitest";
import {
  beginPiiSurfaceWrite,
  PII_STORE_KEY,
} from "@/shared/lib/localPiiPersistence";
import {
  resetLocalDataLifecycleForTests,
  setWithdrawalPending,
} from "@/shared/lib/localDataLifecycle";

describe("local customer data uses readable browser storage", () => {
  it("allows browser writes without an additional setup step", () => {
    resetLocalDataLifecycleForTests();
    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value: "Mozilla/5.0",
    });
    expect(beginPiiSurfaceWrite(PII_STORE_KEY.customers)).toBeNull();
  });

  it("refuses Web writes while a withdrawal remains pending", () => {
    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value: "Mozilla/5.0",
    });
    setWithdrawalPending(true);

    expect(beginPiiSurfaceWrite(PII_STORE_KEY.customers)).toBe(
      "withdrawal_pending",
    );
    resetLocalDataLifecycleForTests();
  });
});

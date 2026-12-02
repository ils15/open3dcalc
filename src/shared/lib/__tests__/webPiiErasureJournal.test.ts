import { describe, expect, it } from "vitest";
import {
  WEB_PII_ERASURE_TARGETS,
  createWebPiiErasureJournal,
  isValidWebPiiErasureJournal,
  isWebPiiErasureLocked,
  WEB_PII_ERASURE_CONSENT_KEY,
  WEB_PII_ERASURE_JOURNAL_KEY,
} from "../webPiiErasureJournal";

describe("Web PII erasure journal", () => {
  it("declares only the approved Web stores, exact browser keys, vault, and receipt", () => {
    expect(WEB_PII_ERASURE_TARGETS).toEqual([
      "idb:open3dcalc-web-pii-v1/customers",
      "idb:open3dcalc-web-pii-v1/quotes",
      "idb:open3dcalc-web-pii-v1/history",
      "idb:open3dcalc-web-pii-v1/metadata:state:customers",
      "idb:open3dcalc-web-pii-v1/metadata:state:quotes",
      "idb:open3dcalc-web-pii-v1/metadata:state:history",
      "idb:open3dcalc-web-pii-v1/snapshots",
      "localStorage:open3dcalc_customers_v1",
      "localStorage:open3dcalc_quotes_v1",
      "localStorage:open3dcalc_history_v2",
      "localStorage:open3dcalc_beta_test_customers_v1",
      "localStorage:open3dcalc_beta_test_quotes_v1",
      "localStorage:open3dcalc_beta_test_history_v1",
      "idb:open3dcalc_pii_vault/envelopes",
      "localStorage:open3dcalc_consent_v1",
    ]);
    expect(WEB_PII_ERASURE_TARGETS).not.toContain(
      "localStorage:open3dcalc_settings_v2",
    );
  });

  it("keeps the journal value-free and rejects malformed or widened plans", () => {
    const journal = createWebPiiErasureJournal(
      "synthetic-request",
      new Date(0),
    );
    expect(isValidWebPiiErasureJournal(journal)).toBe(true);
    expect(JSON.stringify(journal)).not.toMatch(/customer-fixture|email|name/i);
    expect(
      isValidWebPiiErasureJournal({
        ...journal,
        targets: [...journal.targets, "localStorage:open3dcalc_settings_v2"],
      }),
    ).toBe(false);
  });

  it("blocks access unless the journal is valid and fully completed", () => {
    const journal = createWebPiiErasureJournal(
      "synthetic-request",
      new Date(0),
    );
    const storage = {
      getItem: (key: string) =>
        key === WEB_PII_ERASURE_JOURNAL_KEY ? JSON.stringify(journal) : null,
    } as Storage;
    expect(isWebPiiErasureLocked(storage)).toBe(true);
    expect(
      isWebPiiErasureLocked({
        getItem: (key: string) =>
          key === WEB_PII_ERASURE_JOURNAL_KEY ? "not-json" : null,
      } as Storage),
    ).toBe(true);
    expect(
      isWebPiiErasureLocked({
        getItem: (key: string) =>
          key === WEB_PII_ERASURE_JOURNAL_KEY
            ? JSON.stringify({ ...journal, state: "completed" })
            : key === WEB_PII_ERASURE_CONSENT_KEY
              ? null
              : null,
      } as Storage),
    ).toBe(false);
  });
});

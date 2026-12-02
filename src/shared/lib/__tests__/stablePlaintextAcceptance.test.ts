import { describe, expect, it } from "vitest";
import stableFixture from "../../../../docs/privacy/SPEC-01-manifest-fixture.json";
import {
  getEntry,
  loadManifest,
  type ManifestDocument,
} from "@/shared/lib/dataManifest";

const APPROVED_PII_KEYS = [
  "open3dcalc_customers_v1",
  "open3dcalc_quotes_v1",
  "open3dcalc_history_v2",
] as const;
const WEB_STORE_BY_KEY = {
  open3dcalc_customers_v1: "customers",
  open3dcalc_quotes_v1: "quotes",
  open3dcalc_history_v2: "history",
} as const;

describe("stable IndexedDB policy", () => {
  it("accepts policy 2.0 and the declared shared customer-data destinations", () => {
    const manifest = loadManifest(stableFixture as ManifestDocument);

    expect(stableFixture.policy_version).toBe("2.0");
    for (const key of APPROVED_PII_KEYS) {
      const store = WEB_STORE_BY_KEY[key];
      expect(getEntry(manifest, key)).toMatchObject({
        key,
        surface: "indexeddb",
        platforms: ["electron", "web", "pwa"],
        class: "user_content",
        pii: true,
        persistence: "plaintext_allowed",
        legal_basis: "contract_performance",
      });
      expect(getEntry(manifest, key)?.platform_destinations).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            platform: "web",
            key: `open3dcalc-web-pii-v1/${store}`,
            surface: "indexeddb",
          }),
          expect.objectContaining({
            platform: "pwa",
            key: `open3dcalc-web-pii-v1/${store}`,
            surface: "indexeddb",
          }),
        ]),
      );
    }
  });

  it("retains the plaintext-at-rest declaration for all PII destinations", () => {
    const manifest = loadManifest(stableFixture as ManifestDocument);
    const otherPiiEntries = [...manifest.values()].filter(
      (entry) =>
        entry.pii &&
        !APPROVED_PII_KEYS.includes(
          entry.key as (typeof APPROVED_PII_KEYS)[number],
        ),
    );

    expect(otherPiiEntries.length).toBeGreaterThan(0);
    expect(
      otherPiiEntries.every(
        (entry) => entry.persistence === "plaintext_allowed",
      ),
    ).toBe(true);
  });
});

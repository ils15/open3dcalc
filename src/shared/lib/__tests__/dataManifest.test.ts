import { describe, it, expect } from "vitest";
import manifestFixture from "../../../../docs/privacy/SPEC-01-manifest-fixture.json";
import manifestSchema from "../../../../docs/privacy/SPEC-01-manifest.schema.json";
import {
  loadManifest,
  validateManifestEntry,
  isKnownKey,
  getEntry,
  findOrphanKeys,
  getPolicyVersion,
  ManifestError,
  SURFACES,
  PLATFORMS,
  PERSISTENCE_MODES,
  SYNC_MODES,
  EXPORT_MODES,
  ERASURE_MODES,
  DATA_CLASSES,
  LEGAL_BASES,
  RETENTION_POLICIES,
  type ManifestDocument,
} from "@/shared/lib/dataManifest";
import { getShippedPolicyVersion } from "@/shared/lib/shippedManifest";

// ---------------------------------------------------------------------------
// Helpers (synthetic data only — never real PII)
// ---------------------------------------------------------------------------

function validEntry(overrides = {}) {
  return {
    key: "synthetic_test_key",
    surface: "localStorage",
    platforms: ["web"],
    class: "user_preference",
    pii: false,
    persistence: "plaintext_allowed",
    sync: "opt_in",
    export: "user_export",
    erasure: "erase_on_delete_all",
    retention: { policy: "user_controlled", max_days: 0 },
    purpose: "Synthetic fixture for contract tests.",
    legal_basis: "not_personal_data",
    owner: "hermes",
    version: "1.0",
    ...overrides,
  };
}

function docWith(entries: unknown[]): ManifestDocument {
  return {
    manifest_version: "1.0",
    policy_version: "1.0",
    keys: entries,
  } as ManifestDocument;
}

// ---------------------------------------------------------------------------
// SPEC-01 §keys + TEST-MATRIX 1.1 — fixture validates against the schema
// ---------------------------------------------------------------------------

describe("dataManifest loader (SPEC-01)", () => {
  it("TEST-MATRIX 1.1: loads the schema fixture document without errors", () => {
    const manifest = loadManifest(manifestFixture as ManifestDocument);
    expect(manifest.size).toBeGreaterThan(0);
    expect(isKnownKey(manifest, "open3dcalc_consent_v1")).toBe(true);
  });

  it("SPEC-01: exposes the full policy record per key", () => {
    const manifest = loadManifest(manifestFixture as ManifestDocument);
    const entry = getEntry(manifest, "open3dcalc_consent_v1");
    expect(entry).toMatchObject({
      key: "open3dcalc_consent_v1",
      surface: "localStorage",
      class: "consent_record",
      pii: false,
      persistence: "plaintext_allowed",
      sync: "never",
      export: "never",
      erasure: "erase_on_delete_all",
      owner: "hermes",
      version: "1.0",
    });
    expect(entry?.platforms).toEqual(["electron", "web", "pwa"]);
  });

  it("SPEC-01: classifies ordinary product inventory as non-PII", () => {
    const manifest = loadManifest(manifestFixture as ManifestDocument);
    expect(getEntry(manifest, "open3dcalc_products")).toMatchObject({
      key: "open3dcalc_products",
      class: "user_content",
      pii: false,
      persistence: "plaintext_allowed",
      legal_basis: "not_personal_data",
    });
  });

  it("SPEC-01: loader enum sets match the normative schema $defs (no drift)", () => {
    const defs = (
      manifestSchema as unknown as { $defs: Record<string, { enum: string[] }> }
    ).$defs;
    expect([...SURFACES].sort()).toEqual([...defs.surface.enum].sort());
    expect([...PLATFORMS].sort()).toEqual([...defs.platform.enum].sort());
    expect([...PERSISTENCE_MODES].sort()).toEqual(
      [...defs.persistenceMode.enum].sort(),
    );
    expect([...SYNC_MODES].sort()).toEqual([...defs.syncMode.enum].sort());
    expect([...EXPORT_MODES].sort()).toEqual([...defs.exportMode.enum].sort());
    expect([...ERASURE_MODES].sort()).toEqual(
      [...defs.erasureMode.enum].sort(),
    );
    expect([...DATA_CLASSES].sort()).toEqual([
      "cache",
      "consent_record",
      "derived_analytics",
      "diagnostic",
      "ephemeral_key",
      "onboarding_flag",
      "snapshot",
      "ui_preference",
      "ui_state",
      "user_content",
      "user_preference",
    ]);
    expect([...LEGAL_BASES].sort()).toEqual([
      "consent",
      "contract_performance",
      "legitimate_interest",
      "not_personal_data",
    ]);
    expect([...RETENTION_POLICIES].sort()).toEqual([
      "fixed",
      "session_only",
      "user_controlled",
    ]);
  });

  it("SPEC-01: accepts every entry of the shipped fixture as valid", () => {
    const doc = manifestFixture as ManifestDocument;
    for (const entry of doc.keys) {
      expect(() => validateManifestEntry(entry)).not.toThrow();
    }
  });

  it("SPEC-01 policy 2.0: declares the shared customer, quote, and history keys", () => {
    const doc = manifestFixture as ManifestDocument;
    const approvedKeys = [
      "open3dcalc_customers_v1",
      "open3dcalc_quotes_v1",
      "open3dcalc_history_v2",
    ];
    const currentSharedPiiEntries = doc.keys.filter((entry) =>
      approvedKeys.includes(entry.key),
    );

    expect(doc.policy_version).toBe("2.0");
    expect(currentSharedPiiEntries.map((entry) => entry.key).sort()).toEqual(
      [...approvedKeys].sort(),
    );
    for (const entry of currentSharedPiiEntries) {
      expect(entry).toMatchObject({
        surface: "indexeddb",
        platforms: ["electron", "web", "pwa"],
        class: "user_content",
        legal_basis: "contract_performance",
      });
    }
    expect(
      doc.keys
        .filter((entry) => entry.pii)
        .every((entry) => entry.persistence === "plaintext_allowed"),
    ).toBe(true);
    expect(
      doc.keys
        .filter(
          (entry) => entry.surface === "sqlite_domain_tables" && entry.pii,
        )
        .every((entry) => entry.persistence === "plaintext_allowed"),
    ).toBe(true);
  });

  it("SPEC-01 policy 2.0: declares the actual desktop and Stable Web destinations", () => {
    const doc = manifestFixture as ManifestDocument;
    const expected = {
      open3dcalc_customers_v1: "open3dcalc_pwless_customers_v1",
      open3dcalc_quotes_v1: "open3dcalc_pwless_quotes_v1",
      open3dcalc_history_v2: "open3dcalc_pwless_history_v1",
    };

    for (const [logicalKey, desktopKey] of Object.entries(expected)) {
      const entry = doc.keys.find((candidate) => candidate.key === logicalKey);
      expect(entry?.platform_destinations).toEqual([
        {
          platform: "electron",
          key: desktopKey,
          surface: "sqlite_storage_table",
        },
        {
          platform: "web",
          key: `open3dcalc-web-pii-v1/${logicalKey.replace("open3dcalc_", "").replace(/_v[0-9]+$/, "")}`,
          surface: "indexeddb",
        },
        {
          platform: "pwa",
          key: `open3dcalc-web-pii-v1/${logicalKey.replace("open3dcalc_", "").replace(/_v[0-9]+$/, "")}`,
          surface: "indexeddb",
        },
      ]);
      expect(entry?.purpose).toContain("snapshots object store");
    }
  });

  it("SPEC-01: accepts the ui_preference class added for V2.0 (policy 1.4)", () => {
    // The three v2.0 keys (layout / share prefs / marketplace comparison) are
    // ui_preference: device-level ergonomic choices, never synced/exported.
    const entry = validEntry({
      key: "open3dcalc_layout_v1",
      class: "ui_preference",
      sync: "never",
      export: "never",
    });
    expect(() => validateManifestEntry(entry)).not.toThrow();
    const loaded = loadManifest(docWith([entry]));
    expect(isKnownKey(loaded, "open3dcalc_layout_v1")).toBe(true);
    expect(getEntry(loaded, "open3dcalc_layout_v1")?.class).toBe(
      "ui_preference",
    );
  });

  // -----------------------------------------------------------------------
  // TEST-MATRIX 1.2–1.3 — shared user-data destinations are explicit
  // -----------------------------------------------------------------------

  it("TEST-MATRIX 1.2: pins shared IndexedDB destinations and permits declared local PII", () => {
    const approved = validEntry({
      key: "open3dcalc_customers_v1",
      surface: "indexeddb",
      platforms: ["electron", "web", "pwa"],
      platform_destinations: [
        {
          platform: "electron",
          key: "open3dcalc_pwless_customers_v1",
          surface: "sqlite_storage_table",
        },
        {
          platform: "web",
          key: "open3dcalc-web-pii-v1/customers",
          surface: "indexeddb",
        },
        {
          platform: "pwa",
          key: "open3dcalc-web-pii-v1/customers",
          surface: "indexeddb",
        },
      ],
      class: "user_content",
      pii: true,
      persistence: "plaintext_allowed",
      legal_basis: "contract_performance",
    });
    expect(() => validateManifestEntry(approved)).not.toThrow();
    expect(() =>
      validateManifestEntry({
        ...approved,
        platform_destinations: [
          {
            platform: "electron",
            key: "open3dcalc_customers_v1",
            surface: "localStorage",
          },
        ],
      }),
    ).toThrow(ManifestError);

    expect(() =>
      validateManifestEntry(
        validEntry({
          key: "declared_customer_archive",
          class: "user_content",
          pii: true,
          persistence: "plaintext_allowed",
          legal_basis: "contract_performance",
        }),
      ),
    ).not.toThrow();
    expect(() =>
      validateManifestEntry({
        ...approved,
        surface: "sqlite_domain_tables",
      }),
    ).toThrow(ManifestError);
    expect(() =>
      validateManifestEntry({ ...approved, platforms: ["electron"] }),
    ).toThrow(ManifestError);
    expect(() =>
      validateManifestEntry({ ...approved, legal_basis: "consent" }),
    ).toThrow(ManifestError);
  });

  it("TEST-MATRIX 1.3: REJECTS legal_basis not_personal_data with pii:true", () => {
    expect(() =>
      validateManifestEntry(
        validEntry({
          pii: true,
          legal_basis: "not_personal_data",
          persistence: "plaintext_allowed",
        }),
      ),
    ).toThrow(ManifestError);
  });

  it("TEST-MATRIX 1.4: REJECTS onboarding_flag with sync:opt_in or export:user_export", () => {
    expect(() =>
      validateManifestEntry(
        validEntry({ class: "onboarding_flag", sync: "opt_in" }),
      ),
    ).toThrow(ManifestError);
    expect(() =>
      validateManifestEntry(
        validEntry({ class: "onboarding_flag", export: "user_export" }),
      ),
    ).toThrow(ManifestError);
  });

  it("TEST-MATRIX 1.5: REJECTS consent_record with export != never", () => {
    expect(() =>
      validateManifestEntry(
        validEntry({
          class: "consent_record",
          export: "user_export",
          sync: "never",
        }),
      ),
    ).toThrow(ManifestError);
  });

  it("TEST-MATRIX 1.6: REJECTS snapshots with sync/export enabled and allows local plaintext", () => {
    expect(() =>
      validateManifestEntry(
        validEntry({
          class: "snapshot",
          pii: true,
          persistence: "plaintext_allowed",
          sync: "opt_in",
          export: "never",
          legal_basis: "consent",
        }),
      ),
    ).toThrow(ManifestError);
    expect(() =>
      validateManifestEntry(
        validEntry({
          class: "snapshot",
          pii: true,
          persistence: "plaintext_allowed",
          sync: "never",
          export: "never",
          legal_basis: "consent",
        }),
      ),
    ).not.toThrow();
  });

  it("TEST-MATRIX 1.7: REJECTS ephemeral_key with persistence != memory_only", () => {
    expect(() =>
      validateManifestEntry(
        validEntry({
          class: "ephemeral_key",
          persistence: "plaintext_allowed",
          sync: "never",
          export: "never",
        }),
      ),
    ).toThrow(ManifestError);
  });

  it("TEST-MATRIX 1.8: REJECTS diagnostic with export:user_export", () => {
    expect(() =>
      validateManifestEntry(
        validEntry({
          class: "diagnostic",
          export: "user_export",
          sync: "never",
        }),
      ),
    ).toThrow(ManifestError);
  });

  it("TEST-MATRIX 1.9: REJECTS unknown persistence/sync/export/erasure values", () => {
    for (const field of ["persistence", "sync", "export", "erasure"] as const) {
      expect(() =>
        validateManifestEntry(validEntry({ [field]: "bogus_value" })),
      ).toThrow(ManifestError);
    }
    expect(() =>
      validateManifestEntry(validEntry({ surface: "floppy_disk" })),
    ).toThrow(ManifestError);
    expect(() =>
      validateManifestEntry(validEntry({ persistence: "encrypted_at_rest" })),
    ).toThrow(ManifestError);
  });

  it("TEST-MATRIX 1.10: REJECTS missing fields, extra fields, and empty platforms", () => {
    const entry = validEntry() as Record<string, unknown>;
    delete entry.purpose;
    expect(() => validateManifestEntry(entry)).toThrow(ManifestError);
    expect(() => validateManifestEntry(validEntry({ extra_field: 1 }))).toThrow(
      ManifestError,
    );
    expect(() => validateManifestEntry(validEntry({ platforms: [] }))).toThrow(
      ManifestError,
    );
  });

  it("TEST-MATRIX 1.11: REJECTS duplicate keys across entries", () => {
    const first = validEntry({ key: "dup_key" });
    const second = validEntry({ key: "dup_key" });
    expect(() => loadManifest(docWith([first, second]))).toThrow(ManifestError);
  });

  // -----------------------------------------------------------------------
  // S1 wiring: unknown-key deny + orphan enumeration
  // -----------------------------------------------------------------------

  it("S1: unknown keys are NOT known (default-deny)", () => {
    const manifest = loadManifest(manifestFixture as ManifestDocument);
    expect(isKnownKey(manifest, "open3dcalc_no_such_key")).toBe(false);
    expect(getEntry(manifest, "open3dcalc_no_such_key")).toBeUndefined();
  });

  it("S1: every runtime storage key written by the app is registered", () => {
    // Mirrors the current active storage writers (persistence-bridge
    // LOCALSTORAGE_KEYS + dataSync KEYS). Retired migration/legacy markers are
    // intentionally absent from policy 1.9 and are not active destinations.
    // A newly introduced writer without a manifest entry still fails closed.
    const manifest = loadManifest(manifestFixture as ManifestDocument);
    const runtimeKeys = [
      "open3dcalc_settings_v2",
      "open3dcalc_sections",
      "open3dcalc_catalog_v1",
      "open3dcalc_consent_v1",
      "open3dcalc_customers_v1",
      "open3dcalc_filaments",
      "open3dcalc_history_v2",
      "open3dcalc_products",
      "open3dcalc_quotes_v1",
      "open3dcalc_tutorial_v1",
      "open3dcalc_theme",
      "open3dcalc_dashboard_v1",
      "open3dcalc_dashboard_goal",
      "open3dcalc_onboarded",
      "open3dcalc_quickstart_dismissed",
      "i18nextLng",
    ];
    expect(findOrphanKeys(manifest, runtimeKeys)).toEqual([]);
  });

  it("S1: enumerates orphan keys (in code, absent from the manifest)", () => {
    const manifest = loadManifest(manifestFixture as ManifestDocument);
    const orphans = findOrphanKeys(manifest, [
      "open3dcalc_consent_v1",
      "open3dcalc_no_such_key_yet",
    ]);
    expect(orphans).toEqual(["open3dcalc_no_such_key_yet"]);
  });

  // -----------------------------------------------------------------------
  // S1: loader edge branches (fail-closed on every malformed input shape)
  // -----------------------------------------------------------------------

  it("S1: rejects malformed documents (non-object, bad versions, extra/empty keys)", () => {
    expect(() => loadManifest(null)).toThrow(ManifestError);
    expect(() => loadManifest("nope")).toThrow(ManifestError);
    expect(() => loadManifest({})).toThrow(ManifestError);
    expect(() => loadManifest(docWith([]))).toThrow(ManifestError);
    expect(() =>
      loadManifest({ ...docWith([validEntry()]), manifest_version: "x" }),
    ).toThrow(ManifestError);
    expect(() =>
      loadManifest({ ...docWith([validEntry()]), policy_version: "v1" }),
    ).toThrow(ManifestError);
    expect(() =>
      loadManifest({ ...docWith([validEntry()]), unexpected: true }),
    ).toThrow(ManifestError);
  });

  it("S1: getPolicyVersion returns the document policy version", () => {
    expect(getPolicyVersion(docWith([validEntry()]))).toBe("1.0");
    expect(getShippedPolicyVersion()).toBe(
      (manifestFixture as ManifestDocument).policy_version,
    );
    expect(() => getPolicyVersion(null)).toThrow(ManifestError);
    expect(() => getPolicyVersion({ policy_version: "bad" })).toThrow(
      ManifestError,
    );
  });

  it("S1: rejects malformed retention objects and duplicate platforms", () => {
    expect(() =>
      validateManifestEntry(validEntry({ retention: null })),
    ).toThrow(ManifestError);
    expect(() =>
      validateManifestEntry(
        validEntry({ retention: { policy: "fixed", max_days: -1 } }),
      ),
    ).toThrow(ManifestError);
    expect(() =>
      validateManifestEntry(
        validEntry({ retention: { policy: "fixed", max_days: 1.5 } }),
      ),
    ).toThrow(ManifestError);
    expect(() =>
      validateManifestEntry(
        validEntry({
          retention: { policy: "fixed", max_days: 1, extra: true },
        }),
      ),
    ).toThrow(ManifestError);
    expect(() =>
      validateManifestEntry(validEntry({ platforms: ["web", "web"] })),
    ).toThrow(ManifestError);
    expect(() =>
      validateManifestEntry(validEntry({ platforms: "web" })),
    ).toThrow(ManifestError);
  });

  it("S1: rejects empty key/purpose/owner and malformed version", () => {
    expect(() => validateManifestEntry(validEntry({ key: "" }))).toThrow(
      ManifestError,
    );
    expect(() => validateManifestEntry(validEntry({ purpose: "" }))).toThrow(
      ManifestError,
    );
    expect(() => validateManifestEntry(validEntry({ owner: "" }))).toThrow(
      ManifestError,
    );
    expect(() => validateManifestEntry(validEntry({ version: "1" }))).toThrow(
      ManifestError,
    );
    expect(() => validateManifestEntry(validEntry({ key: 42 }))).toThrow(
      ManifestError,
    );
  });
});

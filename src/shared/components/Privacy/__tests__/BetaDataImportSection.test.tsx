import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import enUS from "@/shared/i18n/locales/en-US.json";
import ptBR from "@/shared/i18n/locales/pt-BR.json";

const mocks = vi.hoisted(() => ({
  detect: vi.fn(),
  apply: vi.fn(),
  webInspect: vi.fn(),
  webImport: vi.fn(),
  refreshWebStores: vi.fn(),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, values?: Record<string, unknown>) =>
      `${key.replace(/^privacy\./, "")} ${Object.entries(values ?? {})
        .map(([name, value]) => `${name}=${String(value)}`)
        .join(" ")}`,
  }),
}));
vi.mock("@/shared/hooks/useDemoMode", () => ({ useIsDemoMode: () => false }));
vi.mock("@/shared/lib/webPiiDatabase", () => ({
  webPiiDatabase: {
    inspectBeta: mocks.webInspect,
    importBeta: mocks.webImport,
  },
}));
vi.mock("@/shared/lib/webPiiStartup", () => ({
  refreshWebPiiStoresFromDatabase: mocks.refreshWebStores,
}));

import { BetaDataImportSection } from "../BetaDataImportSection";

const desktopPreview = {
  sources: [
    {
      type: "customers",
      candidateCount: 2,
      duplicateCount: 3,
      records: 2,
      rejected: 1,
      corrupt: false,
      destinationCorrupt: false,
    },
    {
      type: "quotes",
      candidateCount: 0,
      duplicateCount: 0,
      records: 0,
      rejected: 1,
      corrupt: true,
      destinationCorrupt: false,
    },
    {
      type: "history",
      candidateCount: 1,
      duplicateCount: 1,
      records: 1,
      rejected: 0,
      corrupt: false,
      destinationCorrupt: false,
    },
  ],
  total: 3,
  hasAny: true,
  rejected: 2,
  rejectedPerType: { customers: 1, quotes: 1, history: 0 },
  unmigratedTables: [],
  blocked: true,
  blockReasons: ["rejected_records"],
};

const cleanDesktopPreview = {
  sources: [
    {
      type: "customers",
      candidateCount: 1,
      duplicateCount: 0,
      records: 1,
      rejected: 0,
      corrupt: false,
      destinationCorrupt: false,
    },
    {
      type: "quotes",
      candidateCount: 0,
      duplicateCount: 0,
      records: 0,
      rejected: 0,
      corrupt: false,
      destinationCorrupt: false,
    },
    {
      type: "history",
      candidateCount: 1,
      duplicateCount: 0,
      records: 1,
      rejected: 0,
      corrupt: false,
      destinationCorrupt: false,
    },
  ],
  total: 2,
  hasAny: true,
  rejected: 0,
  rejectedPerType: { customers: 0, quotes: 0, history: 0 },
  unmigratedTables: [],
  blocked: false,
  blockReasons: [],
};

function installDesktopApi(): void {
  vi.stubGlobal("navigator", { userAgent: "Electron/43" });
  vi.stubGlobal("electronAPI", {
    piiLegacy: { detect: mocks.detect, apply: mocks.apply },
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  mocks.refreshWebStores.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe("BetaDataImportSection migration report", () => {
  it("keeps detection failures value-free and confirms no migration was started", async () => {
    installDesktopApi();
    mocks.detect.mockRejectedValue(
      new Error("private@example.test: unreadable database"),
    );

    render(<BetaDataImportSection />);
    fireEvent.click(screen.getByRole("button", { name: /betaImport.check/ }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("betaImport.error.detection");
    expect(alert).toHaveTextContent("noChangesWritten");
    expect(alert).not.toHaveTextContent("private@example.test");
    expect(mocks.apply).not.toHaveBeenCalled();
  });

  it("supports keyboard preview activation and moves focus into the preview", async () => {
    installDesktopApi();
    mocks.detect.mockResolvedValue(desktopPreview);
    const user = userEvent.setup();

    render(<BetaDataImportSection />);
    const checkButton = screen.getByRole("button", {
      name: /betaImport.check/,
    });
    await user.tab();
    expect(checkButton).toHaveFocus();
    await user.keyboard("{Enter}");

    const preview = await screen.findByRole("region", {
      name: /betaImport.preview/,
    });
    expect(preview).toHaveFocus();
    await user.tab();
    expect(
      screen.getByRole("button", { name: /betaImport.cancel/ }),
    ).toHaveFocus();
  });

  it("renders per-source candidate, duplicate and rejection counts from the desktop IPC contract", async () => {
    installDesktopApi();
    mocks.detect.mockResolvedValue(desktopPreview);

    render(<BetaDataImportSection />);
    fireEvent.click(screen.getByRole("button", { name: /betaImport.check/ }));

    const preview = await screen.findByRole("region", {
      name: /betaImport.preview/,
    });
    expect(preview).toHaveTextContent("previewNewCandidateTotal count=3");
    expect(preview).toHaveTextContent("previewDuplicateTotal count=4");
    expect(preview).toHaveTextContent("previewRejectedTotal count=2");
    expect(preview).toHaveTextContent("candidateCount count=2");
    expect(preview).toHaveTextContent("alreadyPresentCount count=3");
    expect(within(preview).getAllByText(/rejectedByType count=1/)).toHaveLength(
      2,
    );
    expect(preview).toHaveTextContent("error.rejectedRecords");
    expect(preview).toHaveTextContent("blockedUnsafe");
    expect(
      screen.getByRole("group", { name: /betaImport.byCategory/ }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: /betaImport.import/ }),
    ).toBeDisabled();
    expect(preview).not.toHaveTextContent("99");
    expect(preview).toHaveTextContent("zeroRecordsWritten");
  });

  it("keeps potential candidates blocked when the IPC preflight reports another blocker", async () => {
    installDesktopApi();
    mocks.detect.mockResolvedValue({
      sources: [
        {
          type: "customers",
          candidateCount: 1,
          duplicateCount: 0,
          records: 1,
          rejected: 0,
          corrupt: false,
          destinationCorrupt: false,
        },
        {
          type: "quotes",
          candidateCount: 0,
          duplicateCount: 0,
          records: 0,
          rejected: 0,
          corrupt: false,
          destinationCorrupt: false,
        },
        {
          type: "history",
          candidateCount: 0,
          duplicateCount: 0,
          records: 0,
          rejected: 0,
          corrupt: false,
          destinationCorrupt: false,
        },
      ],
      total: 1,
      hasAny: true,
      rejected: 0,
      rejectedPerType: { customers: 0, quotes: 0, history: 0 },
      unmigratedTables: [],
      blocked: true,
      blockReasons: ["deletion_lock_active"],
    });

    render(<BetaDataImportSection />);
    fireEvent.click(screen.getByRole("button", { name: /betaImport.check/ }));

    const preview = await screen.findByRole("region", {
      name: /betaImport.preview/,
    });
    expect(preview).toHaveTextContent("candidateCount count=1");
    expect(preview).toHaveTextContent("blockedNoWrite");
    expect(preview).toHaveTextContent("error.deletionLock");
    expect(preview).not.toHaveTextContent("eligible");
    expect(
      screen.getByRole("button", { name: /betaImport.import/ }),
    ).toBeDisabled();
    expect(mocks.apply).not.toHaveBeenCalled();
  });

  it("blocks a corrupt destination without announcing candidates as eligible", async () => {
    installDesktopApi();
    mocks.detect.mockResolvedValue({
      sources: [
        {
          type: "customers",
          candidateCount: 0,
          duplicateCount: 0,
          records: 0,
          rejected: 0,
          corrupt: false,
          destinationCorrupt: true,
        },
        {
          type: "quotes",
          candidateCount: 0,
          duplicateCount: 0,
          records: 0,
          rejected: 0,
          corrupt: false,
          destinationCorrupt: true,
        },
        {
          type: "history",
          candidateCount: 0,
          duplicateCount: 0,
          records: 0,
          rejected: 0,
          corrupt: false,
          destinationCorrupt: true,
        },
      ],
      total: 0,
      hasAny: false,
      rejected: 0,
      rejectedPerType: { customers: 0, quotes: 0, history: 0 },
      unmigratedTables: [],
      blocked: true,
      blockReasons: ["destination_corrupt"],
    });

    render(<BetaDataImportSection />);
    fireEvent.click(screen.getByRole("button", { name: /betaImport.check/ }));

    const preview = await screen.findByRole("region", {
      name: /betaImport.preview/,
    });
    expect(preview).toHaveTextContent("destinationCorruptCountsUnavailable");
    expect(preview).not.toHaveTextContent("candidateCount");
    expect(preview).not.toHaveTextContent("alreadyPresentCount");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "error.destinationCorrupt",
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "destinationCorruptBlocked",
    );
    expect(
      screen.getByRole("button", { name: /betaImport.import/ }),
    ).toBeDisabled();
    expect(mocks.apply).not.toHaveBeenCalled();
  });

  it("reports a transactional rejected_records refusal as a known zero-write block", async () => {
    installDesktopApi();
    mocks.detect.mockResolvedValue(cleanDesktopPreview);
    mocks.apply.mockRejectedValue(
      new Error(
        "[legacyMigration] refused (rejected_records:customers=1,quotes=0,history=2)",
      ),
    );

    render(<BetaDataImportSection />);
    fireEvent.click(screen.getByRole("button", { name: /betaImport.check/ }));
    await screen.findByRole("region", { name: /betaImport.preview/ });
    fireEvent.click(screen.getByRole("button", { name: /betaImport.import/ }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("error.rejectedRecords");
    expect(alert).toHaveTextContent("noChangesWritten");
    expect(alert).toHaveTextContent(/betaImport\.type\.customers\s*:\s*1/);
    expect(alert).toHaveTextContent(/betaImport\.type\.history\s*:\s*2/);
    expect(alert).not.toHaveTextContent("outcomeUnknown");
    expect(alert).not.toHaveTextContent("private@example.test");
  });

  it("shows preview rejections and residual-table blocks without exposing values", async () => {
    installDesktopApi();
    mocks.detect.mockResolvedValue({
      ...desktopPreview,
      unmigratedTables: [{ table: "customers", records: 4 }],
    });

    render(<BetaDataImportSection />);
    fireEvent.click(screen.getByRole("button", { name: /betaImport.check/ }));

    expect(
      await screen.findByRole("region", { name: /betaImport.preview/ }),
    ).toBeInTheDocument();
    expect(document.activeElement).toBe(
      screen.getByRole("region", { name: /betaImport.preview/ }),
    );
    expect(screen.getAllByText(/rejectedByType count=1/)).toHaveLength(2);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "betaImport.blockedUnsafe",
    );
    expect(screen.getByRole("alert")).not.toHaveTextContent("noChangesWritten");
    expect(screen.getByRole("alert")).toHaveTextContent(": 4");
    expect(
      screen.getByRole("button", { name: /betaImport.import/ }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: /betaImport.cancel/ }),
    ).toBeEnabled();
    expect(screen.queryByText(/synthetic|@/)).not.toBeInTheDocument();
    expect(mocks.apply).not.toHaveBeenCalled();
  });

  it("shows rejected counts even when no valid records are importable", async () => {
    installDesktopApi();
    mocks.detect.mockResolvedValue({
      sources: [
        {
          type: "customers",
          candidateCount: 0,
          duplicateCount: 0,
          records: 0,
          rejected: 2,
          corrupt: false,
          destinationCorrupt: false,
        },
        {
          type: "quotes",
          candidateCount: 0,
          duplicateCount: 0,
          records: 0,
          rejected: 0,
          corrupt: false,
          destinationCorrupt: false,
        },
        {
          type: "history",
          candidateCount: 0,
          duplicateCount: 0,
          records: 0,
          rejected: 0,
          corrupt: false,
          destinationCorrupt: false,
        },
      ],
      total: 0,
      hasAny: false,
      rejected: 2,
      rejectedPerType: { customers: 2, quotes: 0, history: 0 },
      unmigratedTables: [],
      blocked: true,
      blockReasons: ["rejected_records"],
    });

    render(<BetaDataImportSection />);
    fireEvent.click(screen.getByRole("button", { name: /betaImport.check/ }));

    const preview = await screen.findByRole("region", {
      name: /betaImport.preview/,
    });
    expect(preview).toHaveTextContent("rejectedByType count=2");
    expect(preview).toHaveTextContent("betaImport.blockedUnsafe");
    expect(preview).toHaveTextContent("zeroRecordsWritten");
    expect(
      screen.getByRole("button", { name: /betaImport.import/ }),
    ).toBeDisabled();
    expect(mocks.apply).not.toHaveBeenCalled();
  });

  it("shows Web candidates separately from rejected records and disables the batch", async () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0" });
    mocks.webInspect.mockResolvedValue({
      sources: [
        { type: "customers", records: 0, rejected: 0, corrupt: false },
        { type: "quotes", records: 1, rejected: 1, corrupt: false },
        { type: "history", records: 0, rejected: 0, corrupt: false },
      ],
      total: 1,
      rejected: 1,
      hasAny: true,
      blockedReason: "invalid_source",
      categories: { duplicate_quote_number: 1 },
    });

    render(<BetaDataImportSection />);
    fireEvent.click(screen.getByRole("button", { name: /betaImport.check/ }));

    const preview = await screen.findByRole("region", {
      name: /betaImport.preview/,
    });
    expect(preview).toHaveTextContent("candidateCount count=1");
    expect(preview).toHaveTextContent("rejectedByType count=1");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "betaImport.blockedUnsafe",
    );
    expect(
      screen.getByRole("button", { name: /betaImport.import/ }),
    ).toBeDisabled();
    expect(mocks.webImport).not.toHaveBeenCalled();
  });

  it("shows destination duplicates separately and states that a rejected batch writes zero", async () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0" });
    mocks.webInspect.mockResolvedValue({
      sources: [
        {
          type: "customers",
          storageKey: "",
          records: 1,
          duplicates: 1,
          rejected: 0,
          corrupt: false,
        },
        {
          type: "quotes",
          storageKey: "",
          records: 0,
          duplicates: 0,
          rejected: 1,
          corrupt: false,
        },
        {
          type: "history",
          storageKey: "",
          records: 0,
          duplicates: 0,
          rejected: 0,
          corrupt: false,
        },
      ],
      total: 1,
      duplicates: 1,
      rejected: 1,
      hasAny: true,
      blockedReason: "invalid_source",
      categories: { duplicate_quote_number: 1 },
    });

    render(<BetaDataImportSection />);
    fireEvent.click(screen.getByRole("button", { name: /betaImport.check/ }));

    const preview = await screen.findByRole("region", {
      name: /betaImport.preview/,
    });
    expect(preview).toHaveTextContent("previewNewCandidateTotal count=1");
    expect(preview).toHaveTextContent("previewDuplicateTotal count=1");
    expect(preview).toHaveTextContent("previewRejectedTotal count=1");
    expect(preview).toHaveTextContent("previewCountsDistinct");
    expect(preview).toHaveTextContent("alreadyPresentCount count=1");
    expect(screen.getByRole("alert")).toHaveTextContent("blockedUnsafe");
    expect(screen.getByRole("alert")).toHaveTextContent("zeroRecordsWritten");
    expect(
      screen.getByRole("button", { name: /betaImport.import/ }),
    ).toBeDisabled();
    expect(mocks.webImport).not.toHaveBeenCalled();
  });

  it("explains that a duplicates-only preview will write zero records", async () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0" });
    mocks.webInspect.mockResolvedValue({
      sources: [
        {
          type: "customers",
          storageKey: "",
          records: 0,
          duplicates: 2,
          rejected: 0,
          corrupt: false,
        },
        {
          type: "quotes",
          storageKey: "",
          records: 0,
          duplicates: 0,
          rejected: 0,
          corrupt: false,
        },
        {
          type: "history",
          storageKey: "",
          records: 0,
          duplicates: 0,
          rejected: 0,
          corrupt: false,
        },
      ],
      total: 0,
      duplicates: 2,
      rejected: 0,
      hasAny: false,
      categories: {},
    });

    render(<BetaDataImportSection />);
    fireEvent.click(screen.getByRole("button", { name: /betaImport.check/ }));

    const preview = await screen.findByRole("region", {
      name: /betaImport.preview/,
    });
    expect(preview).toHaveTextContent("previewNewCandidateTotal count=0");
    expect(preview).toHaveTextContent("previewDuplicateTotal count=2");
    expect(preview).toHaveTextContent("alreadyPresentCount count=2");
    expect(preview).toHaveTextContent("noImportableRecords");
    expect(preview).toHaveTextContent("zeroRecordsWritten");
    expect(
      screen.getByRole("button", { name: /betaImport.import/ }),
    ).toBeDisabled();
    expect(mocks.webImport).not.toHaveBeenCalled();
  });

  it("reports imported, duplicate and rejected records separately after Desktop apply", async () => {
    installDesktopApi();
    mocks.detect.mockResolvedValue(cleanDesktopPreview);
    mocks.apply.mockResolvedValue({
      imported: 2,
      skipped: 3,
      rejected: 1,
      perType: { customers: 1, quotes: 0, history: 1 },
      rejectedPerType: { customers: 1, quotes: 0, history: 0 },
    });

    render(<BetaDataImportSection />);
    fireEvent.click(screen.getByRole("button", { name: /betaImport.check/ }));
    await screen.findByRole("region", { name: /betaImport.preview/ });
    fireEvent.click(screen.getByRole("button", { name: /betaImport.import/ }));

    const result = await screen.findByRole("status");
    expect(document.activeElement).toBe(result);
    expect(result).toHaveTextContent("imported=2");
    expect(result).toHaveTextContent("duplicateCount count=2");
    expect(result).toHaveTextContent("rejectedCount count=1");
    expect(result).toHaveTextContent(
      "betaImport.typeResult category=betaImport.type.customers imported=1 rejected=1",
    );
    expect(result).toHaveTextContent("sourcePreserved");
    expect(result).toHaveTextContent("cleanupExplicit");
  });

  it.each([
    ["destination_corrupt", "error.destinationCorrupt"],
    ["deletion_lock_active", "error.deletionLock"],
    ["deletion_lock_unreadable", "error.deletionLock"],
    ["unmigrated_table_scan_failed", "error.tableScanFailed"],
    ["quote_number_overflow", "error.quoteNumberOverflow"],
    ["transactions_unavailable", "error.transactionUnavailable"],
    ["immediate_transaction_unavailable", "error.transactionUnavailable"],
  ])("explains %s as a pre-write block", async (reason, messageKey) => {
    installDesktopApi();
    mocks.detect.mockResolvedValue(cleanDesktopPreview);
    mocks.apply.mockRejectedValue(
      new Error(`[legacyMigration] refused (${reason})`),
    );

    render(<BetaDataImportSection />);
    fireEvent.click(screen.getByRole("button", { name: /betaImport.check/ }));
    await screen.findByRole("region", { name: /betaImport.preview/ });
    fireEvent.click(screen.getByRole("button", { name: /betaImport.import/ }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(`betaImport.${messageKey}`);
    expect(alert).toHaveTextContent("noChangesWritten");
    expect(alert).not.toHaveTextContent(reason);
  });

  it("does not treat an unrecognized refusal reason as a confirmed no-op", async () => {
    installDesktopApi();
    mocks.detect.mockResolvedValue(cleanDesktopPreview);
    mocks.apply.mockRejectedValue(
      new Error("[legacyMigration] refused (future_reason)"),
    );

    render(<BetaDataImportSection />);
    fireEvent.click(screen.getByRole("button", { name: /betaImport.check/ }));
    await screen.findByRole("region", { name: /betaImport.preview/ });
    fireEvent.click(screen.getByRole("button", { name: /betaImport.import/ }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("outcomeUnknown");
    expect(alert).not.toHaveTextContent("noChangesWritten");
  });

  it("reports residual categories and counts when the destination blocks apply after preview", async () => {
    installDesktopApi();
    mocks.detect.mockResolvedValue(cleanDesktopPreview);
    mocks.apply.mockRejectedValue(
      new Error(
        "[legacyMigration] refused (unmigrated_data_present:history_entries=3)",
      ),
    );

    render(<BetaDataImportSection />);
    fireEvent.click(screen.getByRole("button", { name: /betaImport.check/ }));
    await screen.findByRole("region", { name: /betaImport.preview/ });
    fireEvent.click(screen.getByRole("button", { name: /betaImport.import/ }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("betaImport.error.residual");
    expect(alert).toHaveTextContent("betaImport.table.history");
    expect(alert).toHaveTextContent(": 3");
    expect(alert).toHaveTextContent("noChangesWritten");
    expect(alert).not.toHaveTextContent("history_entries");
  });

  it("does not claim a write-free outcome for an unclassified apply failure", async () => {
    installDesktopApi();
    mocks.detect.mockResolvedValue(cleanDesktopPreview);
    mocks.apply.mockRejectedValue(new Error("transaction outcome unknown"));

    render(<BetaDataImportSection />);
    fireEvent.click(screen.getByRole("button", { name: /betaImport.check/ }));
    await screen.findByRole("region", { name: /betaImport.preview/ });
    fireEvent.click(screen.getByRole("button", { name: /betaImport.import/ }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("outcomeUnknown");
    expect(alert).not.toHaveTextContent("noChangesWritten");
  });

  it("aborts the complete Web batch when apply rejects one record", async () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0" });
    mocks.webInspect.mockResolvedValue({
      sources: [
        {
          type: "customers",
          storageKey: "",
          records: 1,
          rejected: 0,
          corrupt: false,
        },
        {
          type: "quotes",
          storageKey: "",
          records: 0,
          rejected: 0,
          corrupt: false,
        },
        {
          type: "history",
          storageKey: "",
          records: 0,
          rejected: 0,
          corrupt: false,
        },
      ],
      total: 1,
      rejected: 0,
      hasAny: true,
      categories: {},
    });
    mocks.webImport.mockResolvedValue({
      outcome: "aborted",
      reason: "invalid_source",
      sources: [
        {
          type: "customers",
          storageKey: "",
          records: 1,
          rejected: 1,
          corrupt: false,
        },
      ],
      total: 1,
      rejected: 1,
      hasAny: true,
      categories: { invalid_record: 1 },
      imported: 0,
      duplicates: 0,
      perType: { customers: 0, quotes: 0, history: 0 },
      rejectedPerType: { customers: 1, quotes: 0, history: 0 },
      nothingWritten: true,
    });
    window.localStorage.setItem(
      "open3dcalc_beta_test_customers_v1",
      JSON.stringify({
        state: {
          customers: [
            { id: "existing-customer", name: "Sensitive Name" },
            { id: "invalid", email: "private@example.test" },
          ],
        },
        version: 1,
      }),
    );

    render(<BetaDataImportSection />);
    fireEvent.click(screen.getByRole("button", { name: /betaImport.check/ }));
    await screen.findByRole("region", { name: /betaImport.preview/ });
    expect(screen.getByText(/candidateCount count=1/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /betaImport.import/ }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("error.invalidSource");
    expect(alert).toHaveTextContent("noChangesWritten");
    expect(alert).toHaveTextContent("betaImport.category.invalid_record : 1");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(alert).not.toHaveTextContent("Sensitive Name");
    expect(alert).not.toHaveTextContent("private@example.test");
    expect(
      window.localStorage.getItem("open3dcalc_beta_test_customers_v1"),
    ).toContain("Sensitive Name");
    expect(mocks.webImport).toHaveBeenCalledTimes(1);
    expect(mocks.refreshWebStores).not.toHaveBeenCalled();
  });

  it("keeps duplicate, rejection and uncertain-outcome wording distinct in PT-BR and EN-US", () => {
    for (const locale of [ptBR, enUS]) {
      expect(locale.privacy.betaImport.previewTotal).not.toMatch(
        /not yet written|ainda não gravado/i,
      );
      expect(locale.privacy.betaImport.previewNewCandidateTotal).toMatch(
        /candidat/i,
      );
      expect(locale.privacy.betaImport.previewCountsDistinct).toMatch(
        /do not overlap|sem sobreposição/i,
      );
      expect(locale.privacy.betaImport.zeroRecordsWritten).toMatch(/zero/i);
      expect(locale.privacy.betaImport.duplicateCount).toMatch(
        /duplicat|duplicate/i,
      );
      expect(locale.privacy.betaImport.rejectedCount).toMatch(
        /rejeitad|rejected/i,
      );
      expect(locale.privacy.betaImport.outcomeUnknown).toMatch(
        /confirm|confirmar/i,
      );
      expect(locale.privacy.betaImport.outcomeUnknown).not.toMatch(
        /no changes were written|nenhuma alteração foi gravada/i,
      );
      expect(locale.privacy.betaImport.cleanupExplicit).toMatch(
        /explicit|explícita/i,
      );
    }
  });
});

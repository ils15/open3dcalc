import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { render, screen } from "@testing-library/react";
import {
  installDesktopNewPiiErasureRenderer,
  NEW_PII_RENDERER_CLEAR_RESULT_EVENT,
} from "../newPiiErasureRenderer";

const state = vi.hoisted(() => ({
  clearOrder: [] as string[],
  memory: {
    demoSnapshot: "Synthetic demo customer PII",
    calculatorProductName: "Synthetic calculator PII",
    calculatorUndo: ["Synthetic undo PII"],
    wizardProductName: "Synthetic wizard PII",
  },
  teardown: vi.fn(() => {
    state.clearOrder.push("teardown");
  }),
  listener: null as
    ((request: { requestId: string; token: string }) => void) | null,
  ack: vi.fn(),
  customerSet: vi.fn(() => state.clearOrder.push("customers")),
  quoteSet: vi.fn(() => state.clearOrder.push("quotes")),
  historySet: vi.fn(() => state.clearOrder.push("history")),
  consentSet: vi.fn(() => state.clearOrder.push("consent")),
  demoSet: vi.fn((patch: { snapshot: unknown }) => {
    state.memory.demoSnapshot = patch.snapshot
      ? "Synthetic demo customer PII"
      : "";
    state.clearOrder.push("demo");
  }),
  calculatorSet: vi.fn(
    (patch: {
      productName: string;
      history: string[];
      lastHistoryKey: string | null;
    }) => {
      state.memory.calculatorProductName = patch.productName;
      state.memory.calculatorUndo = patch.history;
      state.clearOrder.push("calculator");
    },
  ),
  wizardSet: vi.fn((patch: { draft: { productName: string } }) => {
    state.memory.wizardProductName = patch.draft.productName;
    state.clearOrder.push("wizard");
  }),
  wizardGet: vi.fn(() => ({
    draft: { productName: state.memory.wizardProductName },
  })),
}));

const LEGACY_DESKTOP_PII_KEYS = [
  "open3dcalc_customers_v1",
  "open3dcalc_quotes_v1",
  "open3dcalc_history_v2",
] as const;

vi.mock("@/shared/stores/customerStore", () => ({
  useCustomerStore: { setState: state.customerSet },
}));
vi.mock("@/shared/stores/quoteStore", () => ({
  useQuoteStore: { setState: state.quoteSet },
}));
vi.mock("@/shared/stores/historyStore", () => ({
  useHistoryStore: { setState: state.historySet },
}));
vi.mock("@/shared/stores/consentStore", () => ({
  useConsentStore: { setState: state.consentSet },
}));
vi.mock("@/shared/stores/calculatorStore", () => ({
  useCalculatorStore: { setState: state.calculatorSet },
}));
vi.mock("@/shared/stores/demoModeStore", () => ({
  useDemoModeStore: { setState: state.demoSet },
}));
vi.mock("@/shared/stores/wizardStore", () => ({
  useWizardStore: { setState: state.wizardSet, getState: state.wizardGet },
}));

afterEach(() => {
  state.clearOrder.length = 0;
  state.memory.demoSnapshot = "Synthetic demo customer PII";
  state.memory.calculatorProductName = "Synthetic calculator PII";
  state.memory.calculatorUndo = ["Synthetic undo PII"];
  state.memory.wizardProductName = "Synthetic wizard PII";
  state.teardown.mockClear();
  state.ack.mockClear();
  state.listener = null;
  localStorage.clear();
  vi.restoreAllMocks();
  delete (window as unknown as { electronAPI?: unknown }).electronAPI;
});

describe("Desktop renderer new-PII erasure bridge", () => {
  it("clears every PII store synchronously before sending the authenticated ack", async () => {
    for (const key of LEGACY_DESKTOP_PII_KEYS) {
      localStorage.setItem(key, `synthetic-${key}`);
    }
    const unrelatedPreference = '{"theme":"dark","raw":"  exact bytes  "}';
    localStorage.setItem("open3dcalc_settings_v2", unrelatedPreference);
    const removeItem = vi.spyOn(Storage.prototype, "removeItem");
    const view = render(
      createElement(
        "form",
        { "aria-label": "synthetic customer form" },
        createElement("input", { defaultValue: "Synthetic PII" }),
      ),
    );
    state.teardown.mockImplementationOnce(() => {
      view.unmount();
      state.clearOrder.push("teardown");
    });
    state.ack.mockImplementation(async () => {
      expect(
        screen.queryByRole("form", { name: "synthetic customer form" }),
      ).toBeNull();
      expect(document.body.textContent).not.toContain("Synthetic PII");
      expect(state.memory).toEqual({
        demoSnapshot: "",
        calculatorProductName: "",
        calculatorUndo: [],
        wizardProductName: "",
      });
      expect(state.clearOrder).toEqual([
        "teardown",
        "demo",
        "calculator",
        "wizard",
        "customers",
        "quotes",
        "history",
        "consent",
      ]);
      for (const key of LEGACY_DESKTOP_PII_KEYS) {
        expect(localStorage.getItem(key)).toBeNull();
      }
      expect(removeItem.mock.calls.map(([key]) => key)).toEqual([
        ...LEGACY_DESKTOP_PII_KEYS,
      ]);
      expect(localStorage.getItem("open3dcalc_settings_v2")).toBe(
        unrelatedPreference,
      );
      return {
        state: "erase_pending_renderer_clear",
        request_id: "synthetic-request",
        waitingRenderers: 1,
      };
    });
    (window as unknown as { electronAPI?: unknown }).electronAPI = {
      erasure: {
        newPii: {
          ackRendererCleared: state.ack,
          onRendererClearRequested: (callback: typeof state.listener) => {
            state.listener = callback;
            return () => {
              state.listener = null;
            };
          },
        },
      },
    };
    const dispatch = vi.spyOn(window, "dispatchEvent");
    const uninstall = installDesktopNewPiiErasureRenderer({
      teardown: state.teardown,
    });

    state.listener?.({ requestId: "synthetic-request", token: "secret" });

    expect(state.clearOrder).toEqual([
      "teardown",
      "demo",
      "calculator",
      "wizard",
      "customers",
      "quotes",
      "history",
      "consent",
    ]);
    expect(state.ack).toHaveBeenCalledWith("secret", "synthetic-request");
    expect(state.memory).toEqual({
      demoSnapshot: "",
      calculatorProductName: "",
      calculatorUndo: [],
      wizardProductName: "",
    });
    await vi.waitFor(() => {
      const resultEvent = dispatch.mock.calls.find(
        ([event]) => event.type === NEW_PII_RENDERER_CLEAR_RESULT_EVENT,
      )?.[0] as CustomEvent | undefined;
      expect(resultEvent?.detail).toMatchObject({
        requestId: "synthetic-request",
        state: "erase_pending_renderer_clear",
      });
    });
    uninstall();
  });

  it("does not acknowledge when any in-memory clear fails", async () => {
    state.historySet.mockImplementationOnce(() => {
      throw new Error("synthetic clear failure");
    });
    (window as unknown as { electronAPI?: unknown }).electronAPI = {
      erasure: {
        newPii: {
          ackRendererCleared: state.ack,
          onRendererClearRequested: (callback: typeof state.listener) => {
            state.listener = callback;
            return () => undefined;
          },
        },
      },
    };
    installDesktopNewPiiErasureRenderer({ teardown: state.teardown });

    state.listener?.({ requestId: "synthetic-request", token: "secret" });
    await Promise.resolve();

    expect(state.ack).not.toHaveBeenCalled();
  });

  it("does not acknowledge when an exact legacy localStorage key cannot be removed", async () => {
    const blockedKey = LEGACY_DESKTOP_PII_KEYS[0];
    localStorage.setItem(blockedKey, "synthetic legacy payload");
    const removeItem = vi
      .spyOn(Storage.prototype, "removeItem")
      .mockImplementation((key: string) => {
        if (key === blockedKey) throw new Error("synthetic storage refusal");
      });
    (window as unknown as { electronAPI?: unknown }).electronAPI = {
      erasure: {
        newPii: {
          ackRendererCleared: state.ack,
          onRendererClearRequested: (callback: typeof state.listener) => {
            state.listener = callback;
            return () => undefined;
          },
        },
      },
    };
    installDesktopNewPiiErasureRenderer({ teardown: state.teardown });

    state.listener?.({ requestId: "synthetic-request", token: "secret" });
    await Promise.resolve();

    expect(removeItem).toHaveBeenCalledWith(blockedKey);
    expect(localStorage.getItem(blockedKey)).toBe("synthetic legacy payload");
    expect(state.ack).not.toHaveBeenCalled();
  });

  it("does not acknowledge if the complete React tree cannot be torn down", async () => {
    state.teardown.mockImplementationOnce(() => {
      throw new Error("synthetic teardown failure");
    });
    (window as unknown as { electronAPI?: unknown }).electronAPI = {
      erasure: {
        newPii: {
          ackRendererCleared: state.ack,
          onRendererClearRequested: (callback: typeof state.listener) => {
            state.listener = callback;
            return () => undefined;
          },
        },
      },
    };
    installDesktopNewPiiErasureRenderer({ teardown: state.teardown });

    state.listener?.({ requestId: "synthetic-request", token: "secret" });
    await Promise.resolve();

    expect(state.ack).not.toHaveBeenCalled();
    expect(state.clearOrder).toEqual([]);
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

import { LEGACY_PII_PLAINTEXT_KEYS } from "@/shared/lib/legacyPiiPlaintext";
import { guardedStorage } from "@/shared/lib/manifestStorage";
import { webPiiDatabase } from "@/shared/lib/webPiiDatabase";
import { useLegacyPiiDisclosure } from "@/shared/hooks/useLegacyPiiDisclosure";

const { channel } = vi.hoisted(() => ({ channel: { isBetaChannel: false } }));

vi.mock("@/shared/config/betaChannel", () => ({
  get isBetaChannel() {
    return channel.isBetaChannel;
  },
}));

function snapshotFor(key: string): string | null {
  const fields: Record<string, string> = {
    open3dcalc_customers_v1: "customers",
    open3dcalc_quotes_v1: "quotes",
    open3dcalc_history_v2: "entries",
  };
  const field = fields[key];
  if (!field) return null;
  return JSON.stringify({
    state: {
      [field]: [
        { id: "synthetic-1", name: "SYNTHETIC-PII-DO-NOT-RENDER" },
        { id: "synthetic-2", name: "SYNTHETIC-PII-DO-NOT-RENDER" },
      ],
    },
  });
}

afterEach(() => {
  channel.isBetaChannel = false;
  delete (window as unknown as { electronAPI?: unknown }).electronAPI;
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe("useLegacyPiiDisclosure on Stable Web", () => {
  it("uses exact IndexedDB migration snapshots and exposes counts only", async () => {
    const readSnapshot = vi
      .spyOn(webPiiDatabase, "readSnapshot")
      .mockImplementation(async (key) => snapshotFor(key));
    const guardedGetItem = vi.spyOn(guardedStorage, "getItem");
    const getItem = vi.spyOn(Storage.prototype, "getItem");

    const { result } = renderHook(() => useLegacyPiiDisclosure(true));
    await waitFor(() => expect(result.current.status).toBe("ready"));

    expect(readSnapshot.mock.calls.map(([key]) => key).sort()).toEqual(
      [...LEGACY_PII_PLAINTEXT_KEYS].sort(),
    );
    expect(result.current).toMatchObject({
      status: "ready",
      disclosure: {
        residue: { present: true, total: 6 },
      },
    });
    expect(JSON.stringify(result.current)).not.toContain(
      "SYNTHETIC-PII-DO-NOT-RENDER",
    );
    expect(getItem.mock.calls.map(([key]) => key)).not.toEqual(
      expect.arrayContaining([...LEGACY_PII_PLAINTEXT_KEYS]),
    );
    expect(guardedGetItem.mock.calls.map(([key]) => key)).not.toEqual(
      expect.arrayContaining([...LEGACY_PII_PLAINTEXT_KEYS]),
    );
  });

  it("reports unreadable snapshots as unavailable instead of empty residue", async () => {
    vi.spyOn(webPiiDatabase, "readSnapshot").mockRejectedValue(
      new Error("synthetic snapshot corruption"),
    );
    const guardedGetItem = vi.spyOn(guardedStorage, "getItem");
    const getItem = vi.spyOn(Storage.prototype, "getItem");

    const { result } = renderHook(() => useLegacyPiiDisclosure(true));
    await waitFor(() => expect(result.current.status).toBe("unavailable"));

    expect(result.current).toMatchObject({ status: "unavailable" });
    expect(getItem.mock.calls.map(([key]) => key)).not.toEqual(
      expect.arrayContaining([...LEGACY_PII_PLAINTEXT_KEYS]),
    );
    expect(guardedGetItem.mock.calls.map(([key]) => key)).not.toEqual(
      expect.arrayContaining([...LEGACY_PII_PLAINTEXT_KEYS]),
    );
  });
});

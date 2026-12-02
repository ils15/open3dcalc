import { useCallback, useEffect, useState } from "react";

export interface DesktopErasureStatus {
  active: boolean;
  available: boolean;
  blockerCodes: string[];
  state?: string;
}

export type DesktopErasureStatusState =
  | { status: "checking" }
  | { status: "unavailable" }
  | { status: "loaded"; value: DesktopErasureStatus };

function readStatus(value: {
  active: boolean;
  available: boolean;
  blockerCodes: string[];
  state?: string;
}): DesktopErasureStatus {
  return {
    active: value.active,
    available: value.available,
    blockerCodes: value.blockerCodes,
    ...(value.state ? { state: value.state } : {}),
  };
}

export function useDesktopErasureStatus(enabled: boolean): {
  state: DesktopErasureStatusState;
  refresh: () => Promise<void>;
} {
  const [state, setState] = useState<DesktopErasureStatusState>({
    status: enabled ? "checking" : "unavailable",
  });

  const refresh = useCallback(async (): Promise<void> => {
    if (!enabled) {
      setState({ status: "unavailable" });
      return;
    }
    const api = window.electronAPI?.erasure?.newPii;
    if (!api) {
      setState({ status: "unavailable" });
      return;
    }
    setState({ status: "checking" });
    try {
      setState({ status: "loaded", value: readStatus(await api.status()) });
    } catch {
      setState({ status: "unavailable" });
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    let mounted = true;
    const api = window.electronAPI?.erasure?.newPii;
    if (!api) {
      void Promise.resolve().then(() => {
        if (mounted) setState({ status: "unavailable" });
      });
      return () => {
        mounted = false;
      };
    }
    void api
      .status()
      .then((value) => {
        if (mounted) setState({ status: "loaded", value: readStatus(value) });
      })
      .catch(() => {
        if (mounted) setState({ status: "unavailable" });
      });
    return () => {
      mounted = false;
    };
  }, [enabled]);

  return { state, refresh };
}

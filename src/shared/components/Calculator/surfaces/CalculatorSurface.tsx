import { useLayoutStore } from "@/shared/stores/layoutStore";
import { BentoSurface } from "./BentoSurface";
import { ClassicSurface } from "./ClassicSurface";
import { FarmSurface } from "./FarmSurface";
import { GuidedSurface } from "./GuidedSurface";

/**
 * The single switch point between calculator layout surfaces (V2.0 Wave 1 + Phase 7e).
 *
 * Reads `layoutMode` from the layout store and renders the matching surface.
 * Classic, guided, bento, and farm each map to their dedicated surface.
 */
export interface CalculatorSurfaceProps {
  onManagePrinters?: () => void;
}

export function CalculatorSurface({
  onManagePrinters,
}: CalculatorSurfaceProps): React.ReactElement {
  const layoutMode = useLayoutStore((state) => state.layoutMode);

  switch (layoutMode) {
    case "guided":
      return <GuidedSurface onManagePrinters={onManagePrinters} />;
    case "bento":
      return <BentoSurface />;
    case "farm":
      return <FarmSurface onManagePrinters={onManagePrinters} />;
    case "classic":
    default:
      return <ClassicSurface />;
  }
}

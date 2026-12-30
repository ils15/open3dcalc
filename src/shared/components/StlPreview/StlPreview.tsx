import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Center, Bounds, useBounds } from "@react-three/drei";
import type { BoundsApi } from "@react-three/drei";
import {
  Upload,
  AlertCircle,
  Maximize2,
  X,
  Trash2,
  Crosshair,
  Layers,
  FileCode2,
  Box,
} from "lucide-react";
import * as THREE from "three";
import type { BufferGeometry } from "three";
import type { MeshAnalysis } from "@/shared/lib/stlParser";
import {
  recommendTechnology,
  type TechRecommendation,
} from "@/shared/lib/techRecommendation";
import type { FilamentFamily } from "@/shared/lib/filamentProfiles";
import {
  estimatePrintTime,
  estimatedHoursPrecise,
} from "@/shared/lib/printTimeEstimator";
import type { EstimationMode } from "@/shared/types/estimation";
import {
  EstimationModeSection,
  type GcodeAnchor,
} from "./EstimationModeSection";
// Single-source G-code upload cap (C1 — never duplicate the MB literal).
import { DEFAULT_MAX_CHARS } from "@/shared/lib/gcodeTotals";
import { useCalculatorStore } from "@/shared/stores/calculatorStore";
import { useModelComparison } from "@/shared/stores/modelComparison";

export interface FileParseResult {
  geometry: BufferGeometry | null;
  analysis: MeshAnalysis;
  volumeCm3: number;
  weight: number;
  printTimeHours: number;
  dimensions: { x: number; y: number; z: number } | null;
  triangleCount: number;
  /** Estimated support material volume in cm³ (only when estimateSupport is enabled). */
  supportVolumeCm3?: number;
  /** Estimated support material weight in grams (only when estimateSupport is enabled). */
  supportWeightGrams?: number;
}

import {
  resolveDisplayEstimate,
  type DisplayEstimate,
} from "./estimationDisplay";
import { AssumptionsPanel } from "./AssumptionsPanel";
import { MeshWarning } from "./MeshWarning";
import { isMeshSuspicious } from "@/shared/lib/meshValidation";
// D-CL5: lazy toolpath viewer. The whole chestnut stack stays out of the main
// route bundle — the chunk loads only when the user opens the preview, and only
// when the feature flag is on (see src/shared/config/featureFlags.ts).
import { LazyGcodePreviewPanel } from "@/shared/components/GcodePreview";
import { isToolpathPreviewEnabled } from "@/shared/config/featureFlags";

interface StlPreviewProps {
  onFileParsed?: (data: FileParseResult) => void;
  onError?: (message: string) => void;
  initialGeometry?: BufferGeometry | null;
  /** If true, manages own state (drag-drop, parse, display) */
  standalone?: boolean;
  /** Calculator material density (g/cm³). Default 1.24 (PLA). */
  materialDensity?: number;
  /** Calculator infill percentage. Default 20. */
  infillPercent?: number;
  /** Layer height in mm (from store fdmPrintParams). Default 0.2. */
  layerHeight?: number;
  /** Print speed in mm/s (from store fdmPrintParams). Default 60. */
  speed?: number;
  /** Number of perimeter walls (from store fdmSlicerProfile). Default 2. */
  wallCount?: number;
  /**
   * Extruded line width in mm (from store fdmSlicerProfile). Default 0,42.
   * Feeds the shell thickness derivation of the volume estimator.
   */
  lineWidthMm?: number;
  /** Solid top layers (from store fdmSlicerProfile). Default 4. */
  topLayers?: number;
  /** Solid bottom layers (from store fdmSlicerProfile). Default 4. */
  bottomLayers?: number;
  /**
   * Filament family for the MVS speed clamp (default PLA).
   * Accepts the store's free-form material name — the lookup in
   * `filamentProfiles` is case-INsensitive (D-EA4), so "PLA"/"PlA" match the
   * "pla" profile; unknown families fall back to the safe MVS ceiling.
   * Density still comes from `materialDensity` when provided. The MVS itself
   * may be overridden via `fdmFilament.maxVolumetricSpeedMm3PerS`.
   */
  material?: FilamentFamily | string;
  /** When true, estimates support material volume from overhang triangles. Default false. */
  estimateSupport?: boolean;
  /** Called when the user clears the loaded model from the viewer. */
  onClear?: () => void;
}

function Model({
  geometry,
  clipHeightMm,
}: {
  geometry: BufferGeometry;
  clipHeightMm?: number | null;
}) {
  const geo = useMemo(() => geometry.clone(), [geometry]);
  // Fase 2: layer visualization — a horizontal clipping plane at
  // clipHeightMm shows the part up to that Z height (slicing preview).
  const clippingPlanes = useMemo(() => {
    if (clipHeightMm == null) return undefined;
    return [new THREE.Plane(new THREE.Vector3(0, -1, 0), clipHeightMm)];
  }, [clipHeightMm]);
  return (
    <Center>
      <mesh geometry={geo} scale={0.01}>
        <meshStandardMaterial
          color={0x8b5cf6}
          metalness={0.3}
          roughness={0.6}
          wireframe={false}
          clippingPlanes={clippingPlanes}
        />
      </mesh>
      <mesh geometry={geo} scale={0.01}>
        <meshBasicMaterial
          color={0xa78bfa}
          wireframe
          opacity={0.15}
          transparent
          clippingPlanes={clippingPlanes}
        />
      </mesh>
    </Center>
  );
}

/**
 * Bridges the drei `Bounds` context API (exposed via `useBounds`) to an
 * external ref so toolbar buttons outside the Canvas can trigger `fit()`.
 * drei 10.x does not forward a `ref` on <Bounds>, hence the bridge.
 */
function BoundsBridge({
  apiRef,
}: {
  apiRef: React.MutableRefObject<BoundsApi | null>;
}) {
  const bounds = useBounds();
  useEffect(() => {
    apiRef.current = bounds;
    return () => {
      apiRef.current = null;
    };
  }, [bounds, apiRef]);
  return null;
}

const toolbarButtonClass =
  "min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg " +
  "bg-[var(--color-bg-elevated)]/85 backdrop-blur-sm border border-[var(--color-border)]/60 " +
  "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] " +
  "hover:bg-[var(--color-bg-elevated)] transition-colors " +
  "focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none";

// Embedded sample buttons (3DBenchy, CC0): secondary action under the drop
// zone. aria-label pins the accessible name so the loading spinner/text can
// swap inside without changing it (tests + screen readers rely on stability).
const sampleButtonClass =
  "flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 " +
  "rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-elevated)] " +
  "px-3 py-2 text-sm text-[var(--color-text-secondary)] " +
  "hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] " +
  "transition-colors disabled:opacity-60 disabled:cursor-not-allowed " +
  "focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none";

interface PreviewCanvasProps {
  geometry: BufferGeometry;
  /** Rendered inside the fullscreen portal overlay */
  isFullscreen?: boolean;
  /** Toggles fullscreen mode (null hides the button, e.g. inside fullscreen) */
  onToggleFullscreen?: () => void;
  /** Clears the loaded model (null hides the button) */
  onClear?: () => void;
}

function PreviewCanvas({
  geometry,
  isFullscreen = false,
  onToggleFullscreen,
  onClear,
}: PreviewCanvasProps) {
  const { t } = useTranslation();
  const boundsApi = useRef<BoundsApi | null>(null);
  // Fase 2: layer slider — 0 = off, else the Z height (mm) being previewed.
  const maxZ = Math.max(geometry.boundingBox?.max.z ?? 0, 1);
  const [layerZ, setLayerZ] = useState<number | null>(null);
  return (
    <div className="relative w-full h-full group">
      <Canvas
        camera={{ position: [5, 5, 5], fov: 45, near: 0.01, far: 2000 }}
        gl={{ localClippingEnabled: true }}
        // The previewed model is static: render only when something actually
        // changed (orbit drag, Bounds fit, clipping-plane slider) instead of
        // spinning a continuous loop. R3F invalidates on every scene-graph
        // commit, so prop updates still repaint; drei's OrbitControls/Bounds
        // call invalidate() on their own events.
        frameloop="demand"
        // Cap the pixel budget: the default [1,2] renders up to 4M+ pixels per
        // frame on retina/4K panels for a model that isn't moving.
        dpr={[1, 1.5]}
        key={geometry.uuid}
      >
        <ambientLight intensity={0.5} />
        <directionalLight position={[10, 10, 5]} intensity={0.8} />
        <directionalLight position={[-5, -5, -5]} intensity={0.3} />
        <Bounds fit clip margin={1.2}>
          <Model geometry={geometry} clipHeightMm={layerZ} />
        </Bounds>
        <BoundsBridge apiRef={boundsApi} />
        <OrbitControls
          makeDefault
          enablePan
          enableZoom
          minDistance={0.5}
          maxDistance={30}
          minPolarAngle={0}
          maxPolarAngle={Math.PI}
        />
      </Canvas>

      {/* Toolbar overlay */}
      <div className="absolute top-2 right-2 z-10 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => boundsApi.current?.fit()}
          aria-label={t("stl.fit")}
          title={t("stl.fit")}
          className={toolbarButtonClass}
        >
          <Crosshair className="w-4 h-4" />
        </button>
        {onClear && (
          <button
            type="button"
            onClick={onClear}
            aria-label={t("stl.clear")}
            title={t("stl.clear")}
            className={toolbarButtonClass}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
        {onToggleFullscreen && (
          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-label={
              isFullscreen ? t("stl.exitFullscreen") : t("stl.fullscreen")
            }
            title={isFullscreen ? t("stl.exitFullscreen") : t("stl.fullscreen")}
            className={toolbarButtonClass}
          >
            {isFullscreen ? (
              <X className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      {/* Fase 2: layer (slicing) preview slider */}
      <div className="absolute bottom-2 left-2 right-2 z-10 flex items-center gap-2 rounded-lg bg-[var(--color-bg-elevated)]/85 backdrop-blur-sm border border-[var(--color-border)]/60 px-2 py-1">
        <Layers className="w-3.5 h-3.5 shrink-0 text-[var(--color-text-muted)]" />
        <input
          type="range"
          min={0}
          max={Math.ceil(maxZ)}
          step={0.5}
          value={layerZ ?? Math.ceil(maxZ)}
          onChange={(e) => {
            const v = Number(e.target.value);
            setLayerZ(v >= Math.ceil(maxZ) ? null : v);
          }}
          aria-label={t("stl.layers.slider")}
          className="w-full accent-[var(--color-accent)]"
        />
        <span className="text-[10px] text-[var(--color-text-muted)] shrink-0 w-14 text-right">
          {layerZ == null
            ? t("stl.layers.full")
            : t("stl.layers.at", { z: layerZ.toFixed(1) })}
        </span>
      </div>
    </div>
  );
}

/**
 * Drag-and-drop 3D file preview with model info panel.
 *
 * Accepts STL, OBJ, 3MF and GCODE files. When a mesh file is parsed,
 * it estimates weight using the provided `materialDensity` and
 * `infillPercent` props (or sensible defaults for PLA at 20% infill).
 * The Canvas remounts automatically when geometry changes (via `key` prop),
 * and the camera auto-fits to the model bounds on mount. Toolbar buttons
 * offer fit-to-view, fullscreen and clear-model actions.
 */
export function StlPreview({
  onFileParsed,
  onError,
  initialGeometry = null,
  standalone = false,
  materialDensity,
  infillPercent,
  layerHeight,
  speed,
  wallCount,
  lineWidthMm,
  topLayers,
  bottomLayers,
  material,
  estimateSupport = false,
  onClear,
}: StlPreviewProps) {
  const { t } = useTranslation();
  const store = useCalculatorStore();
  // D-EA2 (GA-2): purge % e diâmetro saem da store — não são mais literais.
  // Defaults (10 / 1.75) = byte-identical ao comportamento anterior.
  const fdmFilament = store.fdmFilament;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastFileRef = useRef<File | null>(null);
  const [geometry, setGeometry] = useState<BufferGeometry | null>(
    initialGeometry,
  );
  const [modelInfo, setModelInfo] = useState<FileParseResult | null>(null);
  const [parsing, setParsing] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [supportEnabled, setSupportEnabled] = useState(estimateSupport);
  const [estimationMode, setEstimationMode] =
    useState<EstimationMode>("simple");
  const [calibrationK, setCalibrationK] = useState(1);
  const [gcodeAnchor, setGcodeAnchor] = useState<GcodeAnchor | null>(null);
  const [baseTimeMinutes, setBaseTimeMinutes] = useState<number | null>(null);
  // D-CL5: the toolpath viewer. `gcodeFile` holds the last parsed G-code (the
  // button is gated on it + the feature flag); `showToolpath` opens the overlay.
  const [gcodeFile, setGcodeFile] = useState<File | null>(null);
  const [showToolpath, setShowToolpath] = useState(false);
  const toolpathEnabled = useMemo(() => isToolpathPreviewEnabled(), []);
  const lastEmittedRef = useRef<{ weight: number; hours: number } | null>(null);
  const isTouchDevice = useMemo(
    () =>
      typeof window !== "undefined" &&
      ("ontouchstart" in window || navigator.maxTouchPoints > 0),
    [],
  );

  // initialGeometry is used as the initial state value above;
  // consumers that need to reset geometry should use a key prop on StlPreview

  // Close the fullscreen overlay with the Escape key.
  // Armed on EXACTLY the condition that puts the overlay in the DOM. The
  // portals below are `isFullscreen && geometry` and `showToolpath && gcodeFile`,
  // so arming on the flags alone left a window where the handler was live with
  // nothing on screen — and because it runs on `window`, it silently swallowed
  // an Escape that belonged to whatever layer actually was up.
  const fullscreenOpen = isFullscreen && geometry !== null;
  const toolpathOpen = showToolpath && gcodeFile !== null;
  useEffect(() => {
    if (!fullscreenOpen && !toolpathOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsFullscreen(false);
        setShowToolpath(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fullscreenOpen, toolpathOpen]);

  const handleClear = useCallback(() => {
    setGeometry(null);
    setModelInfo(null);
    setError(null);
    setParsing(false);
    setIsFullscreen(false);
    setEstimationMode("simple");
    setCalibrationK(1);
    setGcodeAnchor(null);
    setBaseTimeMinutes(null);
    setGcodeFile(null);
    setShowToolpath(false);
    lastEmittedRef.current = null;
    onClear?.();
  }, [onClear]);

  const showError = useCallback(
    (message: string) => {
      setError(message);
      onError?.(message);
      setTimeout(() => setError(null), 4000);
    },
    [onError],
  );

  const processFile = useCallback(
    async (file: File, supportFlag?: boolean) => {
      const estimateSupportFlag = supportFlag ?? supportEnabled;
      // Âncora G-code vale para a malha atual: arquivo novo invalida,
      // re-parse do mesmo arquivo (toggle de suporte) mantém.
      if (lastFileRef.current !== file) setGcodeAnchor(null);
      lastFileRef.current = file;
      lastFileNameRef.current = file.name;
      const ext = file.name.split(".").pop()?.toLowerCase();
      if (!ext || !["stl", "obj", "3mf", "gcode"].includes(ext)) {
        showError(t("stl.invalidFile"));
        return;
      }

      if (file.size > DEFAULT_MAX_CHARS) {
        showError(t("stl.tooLarge"));
        return;
      }

      setParsing(true);
      setError(null);
      // D-CL5: remember the G-code so the toolpath-preview button can open the
      // lazy viewer on it. Mesh files clear it (button is gcode-only).
      setGcodeFile(ext === "gcode" ? file : null);
      setShowToolpath(false);

      try {
        if (ext === "gcode") {
          const { parseGcode } = await import("@/shared/lib/gcodeParser");
          const text = await file.text();
          const gcode = parseGcode(text, {
            filamentDiameterMm: fdmFilament.filamentDiameterMm,
          });
          // 1-decimal hours, same as the estimator (H1).
          const hours = Math.round((gcode.printTimeMinutes / 60) * 10) / 10;
          // D-EA6 (P1): printSize only carries a real measurement when the
          // slicer reported part extents (`;MINX:`, Cura) or the parser found
          // a positioned-move bbox — otherwise it degrades to zeros, which
          // must render as "—" (never a fake 0.0×0.0×0.0). A part with any
          // real extent always has a non-zero printSize.
          const measurable =
            gcode.printSize.x > 0 ||
            gcode.printSize.y > 0 ||
            gcode.printSize.z > 0;
          const result: FileParseResult = {
            geometry: null,
            analysis: {
              triangleCount: 0,
              vertexCount: 0,
              dimensions: {
                x: gcode.printSize.x,
                y: gcode.printSize.y,
                z: gcode.printSize.z,
              },
              volume: 0,
              surfaceArea: 0,
              boundingBox: {
                min: { x: 0, y: 0, z: 0 },
                max: {
                  x: gcode.printSize.x,
                  y: gcode.printSize.y,
                  z: gcode.printSize.z,
                },
              },
              integrity: { valid: true, issues: [] },
            },
            volumeCm3: 0,
            // Same 2-decimal rounding as the STL branch (:507) — the raw
            // E→grams conversion can carry float noise to the display.
            weight: parseFloat(gcode.filamentUsedGrams.toFixed(2)),
            printTimeHours: hours,
            dimensions: measurable
              ? {
                  x: gcode.printSize.x,
                  y: gcode.printSize.y,
                  z: gcode.printSize.z,
                }
              : null,
            triangleCount: 0,
          };
          setGeometry(null);
          setModelInfo(result);
          setBaseTimeMinutes(gcode.printTimeMinutes);
          lastEmittedRef.current = {
            weight: result.weight,
            hours: result.printTimeHours,
          };
          onFileParsed?.(result);
        } else {
          const {
            analyzeMeshFile,
            volumeToCm3,
            estimateWeight,
            estimateMaterialVolumeCm3,
            estimateTriangleCount,
            MAX_PREVIEW_TRIANGLES,
          } = await import("@/shared/lib/stlParser");
          // Guard de complexidade ANTES do trabalho pesado: um STL binário
          // expõe a contagem exata nos 84 bytes do header, então uma malha de
          // 5M triângulos é recusada em O(1) em vez de só depois de normais,
          // volume, área e topologia. OBJ/3MF não têm contagem barata
          // pré-parse (estimateTriangleCount devolve null) e continuam no
          // guard pós-análise abaixo — mesma mensagem, mesma UX.
          const estimatedTriangles = await estimateTriangleCount(file);
          if (
            estimatedTriangles !== null &&
            estimatedTriangles > MAX_PREVIEW_TRIANGLES
          ) {
            showError(t("stl.tooComplex"));
            setParsing(false);
            return;
          }
          const { geometry: parsedGeometry, analysis } = await analyzeMeshFile(
            file,
            {
              estimateSupport: estimateSupportFlag,
              layerHeight,
              supportDensity: 0.15,
            },
          );
          if (analysis.triangleCount > MAX_PREVIEW_TRIANGLES) {
            showError(t("stl.tooComplex"));
            setParsing(false);
            return;
          }
          setGeometry(parsedGeometry);
          const volumeCm3 = volumeToCm3(analysis.volume);
          const density = materialDensity ?? 1.24;
          const infill = infillPercent ?? 20;
          // A área de superfície entra em mm² (unidade canônica da malha) —
          // a conversão para cm² acontece dentro do estimador.
          const weight = estimateWeight(volumeCm3, {
            densityGcm3: density,
            material,
            infillPercent: infill,
            purgePercent: fdmFilament.purgePercent,
            surfaceAreaMm2: analysis.surfaceArea,
            wallCount,
            lineWidthMm,
            topLayers,
            bottomLayers,
            layerHeightMm: layerHeight,
            supportVolumeCm3: analysis.supportVolumeCm3,
          });
          // O tempo tem que usar o plástico REALMENTE extrudado, não o volume
          // maciço do modelo — senão peça oca é cobrada como se fosse sólida.
          const materialVolumeCm3 = estimateMaterialVolumeCm3(volumeCm3, {
            infillPercent: infill,
            surfaceAreaMm2: analysis.surfaceArea,
            wallCount,
            lineWidthMm,
            topLayers,
            bottomLayers,
            layerHeightMm: layerHeight,
            supportVolumeCm3: analysis.supportVolumeCm3,
          });
          const timeEstimate = estimatePrintTime({
            volumeCm3,
            materialVolumeCm3,
            dimensions: analysis.dimensions,
            surfaceAreaMm2: analysis.surfaceArea,
            layerHeightMm: layerHeight,
            printSpeedMmPerS: speed,
            material,
            filamentDiameterMm: fdmFilament.filamentDiameterMm,
            // D-EA4: override manual do MVS (high-flow). Ausente/inválido na
            // slice → undefined → estimador usa a tabela do material.
            maxVolumetricSpeedMm3PerS: fdmFilament.maxVolumetricSpeedMm3PerS,
          });
          const result: FileParseResult = {
            geometry: parsedGeometry,
            analysis,
            volumeCm3,
            weight: parseFloat(weight.toFixed(2)),
            // 2-decimal hours keep the profit/hr denominator accurate (Fase 2 #70)
            printTimeHours: estimatedHoursPrecise(
              timeEstimate.estimatedMinutes,
            ),
            dimensions: analysis.dimensions,
            triangleCount: analysis.triangleCount,
            supportVolumeCm3: analysis.supportVolumeCm3,
            supportWeightGrams:
              analysis.supportVolumeCm3 != null
                ? parseFloat((analysis.supportVolumeCm3 * density).toFixed(2))
                : undefined,
          };
          setModelInfo(result);
          setBaseTimeMinutes(timeEstimate.estimatedMinutes);
          lastEmittedRef.current = {
            weight: result.weight,
            hours: result.printTimeHours,
          };
          onFileParsed?.(result);
        }
      } catch {
        showError(t("stl.error"));
      }
      setParsing(false);
    },
    [
      t,
      onFileParsed,
      showError,
      materialDensity,
      infillPercent,
      layerHeight,
      speed,
      wallCount,
      lineWidthMm,
      topLayers,
      bottomLayers,
      material,
      supportEnabled,
      fdmFilament,
    ],
  );

  const comparisonEntries = useModelComparison((s) => s.entries);
  const addComparison = useModelComparison((s) => s.add);
  const removeComparison = useModelComparison((s) => s.remove);
  const clearComparison = useModelComparison((s) => s.clear);
  const lastFileNameRef = useRef<string | null>(null);

  // Fase 2: per-model FDM vs Resin suggestion — informational only, the
  // user stays in control (no auto-switching). Pure arithmetic — no
  // memoization needed (react-compiler friendly).
  const techRecommendation: TechRecommendation | null = modelInfo?.analysis
    ? recommendTechnology(modelInfo.analysis)
    : null;

  const displayEstimate = useMemo<DisplayEstimate | null>(() => {
    if (!modelInfo) return null;
    return resolveDisplayEstimate({
      weight: modelInfo.weight,
      minutes: baseTimeMinutes,
      hours: modelInfo.printTimeHours,
      mode: estimationMode,
      calibrationK,
      anchor: gcodeAnchor,
    });
  }, [modelInfo, baseTimeMinutes, estimationMode, calibrationK, gcodeAnchor]);

  // Avançado ajusta peso/tempo exibidos: propaga para a calculadora.
  useEffect(() => {
    if (!modelInfo || !displayEstimate) return;
    const last = lastEmittedRef.current;
    if (
      last &&
      last.weight === displayEstimate.weight &&
      last.hours === displayEstimate.hours
    ) {
      return;
    }
    lastEmittedRef.current = {
      weight: displayEstimate.weight,
      hours: displayEstimate.hours,
    };
    onFileParsed?.({
      ...modelInfo,
      weight: displayEstimate.weight,
      printTimeHours: displayEstimate.hours,
    });
  }, [modelInfo, displayEstimate, onFileParsed]);

  const handleToggleSupport = useCallback(() => {
    const next = !supportEnabled;
    setSupportEnabled(next);
    // Re-parse the last loaded model with the new support estimation flag
    if (lastFileRef.current) {
      void processFile(lastFileRef.current, next);
    }
  }, [supportEnabled, processFile]);

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) processFile(file);
      // Reset input so same file can be re-selected
      e.target.value = "";
    },
    [processFile],
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragOver(false);
      const file = e.dataTransfer.files[0];
      if (file) processFile(file);
    },
    [processFile],
  );

  const handleClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  // Filename of the embedded sample currently downloading (null = idle).
  const [sampleLoading, setSampleLoading] = useState<string | null>(null);

  /**
   * Fetches an embedded sample from `public/samples/` and feeds it through the
   * same `processFile` pipeline as a drag-and-drop upload.
   *
   * URL resolution: the app has NO router and ships with a relative base
   * (`base: "./"`), deployed both at the repo root and under the `/beta/`
   * subpath. Resolving against `document.baseURI` (the index.html location)
   * yields `<deployRoot>/samples/...` in both cases — static hosts (incl.
   * GitHub Pages) canonicalize the deploy directory with a trailing slash.
   * Query/hash are stripped so they can't shift resolution off the root.
   */
  const loadSample = useCallback(
    async (filename: string) => {
      const base = new URL(document.baseURI);
      base.search = "";
      base.hash = "";
      const url = new URL(`samples/${filename}`, base).href;
      setSampleLoading(filename);
      setError(null);
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`sample fetch failed: ${res.status}`);
        const blob = await res.blob();
        const file = new File([blob], filename, {
          type: blob.type || "application/octet-stream",
        });
        await processFile(file);
      } catch {
        // Network failure / non-200 — friendly message, never a crash. The
        // user can still upload their own file (drop zone stays available).
        showError(t("stl.samples.error"));
      } finally {
        setSampleLoading(null);
      }
    },
    [processFile, showError, t],
  );

  const dropZoneText = parsing
    ? t("stl.processing")
    : isDragOver
      ? t("stl.dropActive")
      : isTouchDevice
        ? t("stl.tapToSelect")
        : t("stl.dropzone");

  return (
    <div className="space-y-3">
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".stl,.obj,.3mf,.gcode"
        onChange={handleFileSelect}
        className="hidden"
        aria-hidden="true"
      />

      {/* Drag-and-drop zone + embedded samples (empty state) */}
      {(!geometry || standalone) && !modelInfo?.geometry && (
        <>
          <button
            type="button"
            data-tutorial="stl-dropzone"
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={handleClick}
            className={`
            w-full min-h-[44px] border-2 border-dashed rounded-lg py-3.5 px-4
            text-center cursor-pointer transition-all duration-200
            focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none
            flex flex-col items-center gap-1.5
            ${
              isDragOver
                ? "border-[var(--color-accent)] bg-[var(--color-accent)]/10 scale-[1.02]"
                : "border-[var(--color-border)] hover:border-[var(--color-accent)] hover:bg-[var(--color-bg-hover)]"
            }
            ${parsing ? "pointer-events-none opacity-70" : ""}
          `}
            aria-label={dropZoneText}
          >
            {parsing ? (
              <div className="flex flex-col items-center gap-2">
                <div className="w-6 h-6 border-2 border-[var(--color-accent)] border-t-transparent rounded-full animate-spin" />
                <p className="text-sm text-[var(--color-accent)]">
                  {dropZoneText}
                </p>
              </div>
            ) : (
              <>
                <Upload
                  className={`w-6 h-6 transition-colors ${
                    isDragOver
                      ? "text-[var(--color-accent)]"
                      : "text-[var(--color-text-muted)]"
                  }`}
                />
                <p
                  className={`text-sm transition-colors ${
                    isDragOver
                      ? "text-[var(--color-accent)] font-medium"
                      : "text-[var(--color-text-secondary)]"
                  }`}
                >
                  {dropZoneText}
                </p>
                <p className="text-[10px] text-[var(--color-text-muted)]">
                  STL, OBJ, 3MF, GCODE &mdash; max 100 MB
                </p>
              </>
            )}
          </button>

          {/* Embedded 3DBenchy samples (CC0 / public domain — CreativeTools):
          try the viewer without having your own file. STL runs the mesh
          pipeline (volume/weight); G-code runs the toolpath preview. */}
          <div data-tutorial="stl-samples" className="space-y-1.5">
            <p className="text-xs text-[var(--color-text-muted)] text-center">
              {t("stl.samples.title")}
            </p>
            <div className="flex flex-col min-[400px]:flex-row gap-2">
              <button
                type="button"
                aria-label={t("stl.samples.stl")}
                onClick={() => void loadSample("3DBenchy.stl")}
                disabled={parsing || sampleLoading !== null}
                className={sampleButtonClass}
              >
                {sampleLoading === "3DBenchy.stl" ? (
                  <span className="w-4 h-4 border-2 border-[var(--color-accent)] border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Box className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {sampleLoading === "3DBenchy.stl"
                    ? t("stl.samples.loading")
                    : t("stl.samples.stl")}
                </span>
              </button>
              <button
                type="button"
                aria-label={t("stl.samples.gcode")}
                onClick={() => void loadSample("3DBenchy.gcode")}
                disabled={parsing || sampleLoading !== null}
                className={sampleButtonClass}
              >
                {sampleLoading === "3DBenchy.gcode" ? (
                  <span className="w-4 h-4 border-2 border-[var(--color-accent)] border-t-transparent rounded-full animate-spin" />
                ) : (
                  <FileCode2 className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {sampleLoading === "3DBenchy.gcode"
                    ? t("stl.samples.loading")
                    : t("stl.samples.gcode")}
                </span>
              </button>
            </div>
          </div>
        </>
      )}

      {/* Error toast */}
      {error && (
        /* contrast-site: stl-preview-error-banner */
        <div
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm bg-[var(--color-danger-fill)] text-[var(--color-danger-fill-fg)] border border-[var(--color-danger-fill-fg)]/20 shadow-lg"
          role="alert"
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-[var(--color-danger-fill-fg)]" />
          <span>{error}</span>
        </div>
      )}

      {/* 3D Preview */}
      {geometry && !isFullscreen && (
        <div
          data-tutorial="stl-viewport"
          className="surface rounded-xl overflow-hidden aspect-[4/3] min-h-[300px] sm:min-h-[400px] h-full"
        >
          <PreviewCanvas
            geometry={geometry}
            onToggleFullscreen={() => setIsFullscreen(true)}
            onClear={handleClear}
          />
        </div>
      )}

      {/* Fullscreen 3D Preview (portal overlay) */}
      {fullscreenOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            // --z-viewer: a full-bleed view of the surface the user is
            // already on, not a new task. It must sit under the Focus Mode
            // exit (--z-shell-chrome) so the way out is never obscured or
            // intercepted. It was z-[100], above everything, which broke the
            // stage-4 guarantee precisely because this component is reachable
            // inside the mode. See the scale in tokens.css.
            style={{ zIndex: "var(--z-viewer)" }}
            className="fixed inset-0 bg-[var(--color-overlay-scrim)] p-3 sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-label={t("stl.fullscreen")}
          >
            <PreviewCanvas
              geometry={geometry}
              isFullscreen
              onToggleFullscreen={() => setIsFullscreen(false)}
              onClear={handleClear}
            />
          </div>,
          document.body,
        )}

      {/* D-CL5: toolpath viewer overlay (portal). Separate from the mesh
          fullscreen portal above — a G-code has no R3F geometry, so this one
          hosts the lazy chestnut viewer instead. Suspense keeps the chunk
          download out of the main bundle; the fallback shows while it loads. */}
      {toolpathOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            style={{ zIndex: "var(--z-viewer)" }}
            className="fixed inset-0 bg-[var(--color-overlay-scrim)] p-3 sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-label={t("gcodePreview.containerLabel")}
          >
            <Suspense
              fallback={
                <div className="flex items-center justify-center h-full">
                  <div className="w-6 h-6 border-2 border-[var(--color-accent)] border-t-transparent rounded-full animate-spin" />
                </div>
              }
            >
              <LazyGcodePreviewPanel
                file={gcodeFile}
                onClose={() => setShowToolpath(false)}
              />
            </Suspense>
          </div>,
          document.body,
        )}

      {/* Model Info Panel */}
      {modelInfo && (
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
            <input
              type="checkbox"
              checked={supportEnabled}
              onChange={handleToggleSupport}
              className="w-4 h-4 accent-[var(--color-accent)]"
            />
            <span className="text-[var(--color-text-secondary)]">
              {t("stl.estimateSupport")}
            </span>
          </label>
          <EstimationModeSection
            mode={estimationMode}
            onModeChange={setEstimationMode}
            calibrationK={calibrationK}
            onCalibrationKChange={setCalibrationK}
            gcodeAnchor={gcodeAnchor}
            onGcodeAnchor={setGcodeAnchor}
            onClearGcodeAnchor={() => setGcodeAnchor(null)}
            filamentDiameterMm={fdmFilament.filamentDiameterMm}
            fdmSlicerProfile={store.fdmSlicerProfile}
            onSlicerProfileFill={store.setFdmSlicerProfile}
          />
          {/* D-EA7: guarda de malha — aviso âmbar NÃO-bloqueador. Malha íntegra
              renders null (sem ruído); malha doente só sinaliza, sem alterar a
              estimativa. */}
          {modelInfo.analysis.meshValidation &&
            isMeshSuspicious(modelInfo.analysis.meshValidation) && (
              <MeshWarning
                validation={modelInfo.analysis.meshValidation}
                t={t}
              />
            )}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
            {modelInfo.volumeCm3 > 0 && (
              <div className="surface rounded-lg p-2.5 text-center">
                <p className="text-[var(--color-text-muted)] mb-0.5">
                  {t("stl.volume")}
                </p>
                <p className="font-semibold text-[var(--color-accent)]">
                  {modelInfo.volumeCm3.toFixed(1)} cm³
                </p>
              </div>
            )}
            {modelInfo.weight > 0 && (
              <div className="surface rounded-lg p-2.5 text-center">
                <p className="text-[var(--color-text-muted)] mb-0.5">
                  {t("stl.weight")}
                </p>
                <p className="font-semibold text-[var(--color-text-primary)]">
                  {(displayEstimate?.weight ?? modelInfo.weight).toFixed(1)} g
                </p>
                {estimationMode === "advanced" && displayEstimate && (
                  <p className="mt-1 inline-flex items-center rounded-full border border-[var(--color-border)]/60 px-1.5 py-0.5 text-[10px] text-[var(--color-text-muted)]">
                    {t(
                      displayEstimate.weightFromGcode
                        ? "stl.gcodeBadge"
                        : "stl.estimatedBadge",
                    )}
                  </p>
                )}
                {supportEnabled && modelInfo.supportWeightGrams != null && (
                  <p className="text-[10px] text-[var(--color-text-muted)] mt-1">
                    {t("stl.supportWeight")}:{" "}
                    {modelInfo.supportWeightGrams.toFixed(1)} g
                  </p>
                )}
              </div>
            )}
            <div className="surface rounded-lg p-2.5 text-center">
              <p className="text-[var(--color-text-muted)] mb-0.5">
                {t("stl.dimensions")}
              </p>
              <p className="font-semibold text-[var(--color-text-primary)] text-[11px]">
                {modelInfo.dimensions
                  ? `${modelInfo.dimensions.x.toFixed(1)}×${modelInfo.dimensions.y.toFixed(1)}×${modelInfo.dimensions.z.toFixed(1)} mm`
                  : "—"}
              </p>
            </div>
            {modelInfo.triangleCount > 0 && (
              <div className="surface rounded-lg p-2.5 text-center">
                <p className="text-[var(--color-text-muted)] mb-0.5">
                  {t("stl.triangles")}
                </p>
                <p className="font-semibold text-[var(--color-text-primary)]">
                  {modelInfo.triangleCount.toLocaleString()}
                </p>
              </div>
            )}
            <div className="surface rounded-lg p-2.5 text-center">
              <p className="text-[var(--color-text-muted)] mb-0.5">
                {t("stl.printTime")}
              </p>
              <p
                className="font-semibold text-[var(--color-success)]"
                title={t("stl.printTimeProfitHint")}
                aria-label={`${t("stl.printTime")}: ${
                  (displayEstimate?.hours ?? modelInfo.printTimeHours) > 0
                    ? `${(displayEstimate?.hours ?? modelInfo.printTimeHours).toFixed(1)} h`
                    : "—"
                }`}
              >
                {(displayEstimate?.hours ?? modelInfo.printTimeHours) > 0
                  ? `${(displayEstimate?.hours ?? modelInfo.printTimeHours).toFixed(1)} h`
                  : "—"}
              </p>
              {estimationMode === "advanced" && displayEstimate && (
                <p className="mt-1 inline-flex items-center rounded-full border border-[var(--color-border)]/60 px-1.5 py-0.5 text-[10px] text-[var(--color-text-muted)]">
                  {t(
                    displayEstimate.timeFromGcode
                      ? "stl.gcodeBadge"
                      : "stl.estimatedBadge",
                  )}
                </p>
              )}
            </div>
          </div>

          {/* D-EA5 (GA-3): painel "Premissas usadas" — transparência total
              sobre os parâmetros que alimentaram o estimador. Read-only,
              valores 100% da store. */}
          <AssumptionsPanel
            store={store}
            mode={estimationMode}
            weightFromGcode={displayEstimate?.weightFromGcode ?? false}
            timeFromGcode={displayEstimate?.timeFromGcode ?? false}
            t={t}
            onSwitchToCustom={() => setEstimationMode("advanced")}
          />
          {/* D-CL5: G-code has no mesh, so the R3F canvas never mounts for it —
              this button is the ONLY 3D preview for a G-code. It opens the lazy
              chestnut viewer in the fullscreen overlay below. Gated on the flag:
              an OFF build renders nothing and never downloads the chunk. */}
          {gcodeFile && toolpathEnabled && (
            <button
              type="button"
              onClick={() => setShowToolpath(true)}
              /* Secondary action in a column of secondary controls, so it stays
                 a wash. Same ink rule as the QuoteSection button: accent ink
                 only clears 4.5:1 on the 12% wash, so the 15%/25% pair could
                 not be fixed by nudging alpha alone without collapsing the
                 hover step. Primary ink clears rest and hover in both themes
                 (14.36:1 / 12.24:1 dark, 13.12:1 / 9.93:1 light). */
              className="min-h-[44px] w-full px-3 py-2 rounded-lg text-xs font-semibold bg-[var(--color-accent-wash)] text-[var(--color-text-primary)] hover:bg-[var(--color-accent-wash-strong)] transition-colors flex items-center justify-center gap-2 focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none"
              aria-label={t("stl.previewToolpath")}
              title={t("stl.previewToolpathHint")}
            >
              <FileCode2 className="w-4 h-4" />
              {t("stl.previewToolpath")}
            </button>
          )}
        </div>
      )}

      {/* Fase 2: technology suggestion banner */}
      {modelInfo && techRecommendation && (
        <div
          data-testid="tech-recommendation"
          className="surface rounded-xl p-3 space-y-2 border border-[var(--color-accent)]/20"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[var(--color-text-primary)]">
              {t("stl.tech.title", {
                tech: t(
                  techRecommendation.recommended === "resin"
                    ? "stl.tech.resin"
                    : "stl.tech.fdm",
                ),
              })}
            </p>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded-full border ${
                techRecommendation.confidence === "high"
                  ? "border-[var(--color-success)]/40 text-[var(--color-success)]"
                  : techRecommendation.confidence === "medium"
                    ? "border-[var(--color-warning)]/40 text-[var(--color-warning)]"
                    : "border-[var(--color-border)] text-[var(--color-text-muted)]"
              }`}
            >
              {t(`stl.tech.confidence.${techRecommendation.confidence}`)}
            </span>
          </div>
          <ul className="text-[11px] text-[var(--color-text-secondary)] space-y-0.5">
            {techRecommendation.reasons.map((reason) => (
              <li key={reason.key}>• {t(reason.key, reason.params ?? {})}</li>
            ))}
          </ul>
          {store.activeTab !== techRecommendation.recommended && (
            <button
              type="button"
              onClick={() => store.setActiveTab(techRecommendation.recommended)}
              className="min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold bg-[var(--color-accent-fill)] text-[var(--color-accent-fill-fg)] hover:bg-[var(--color-accent-fill-hover)] transition-colors focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none font-display"
            >
              {t(
                techRecommendation.recommended === "resin"
                  ? "stl.tech.switchResin"
                  : "stl.tech.switchFdm",
              )}
            </button>
          )}
          {modelInfo && (
            <button
              type="button"
              onClick={() => {
                const info = modelInfo;
                addComparison({
                  fileName: lastFileNameRef.current ?? `model-${Date.now()}`,
                  dimensions: info.dimensions,
                  // G-code has no mesh: volume is unknown, never a fake 0.0.
                  volumeCm3: info.geometry ? info.volumeCm3 : null,
                  weight: displayEstimate?.weight ?? info.weight,
                  printTimeHours: displayEstimate?.hours ?? info.printTimeHours,
                  triangleCount: info.triangleCount,
                });
              }}
              className="min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold bg-[var(--color-bg-elevated)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] transition-colors focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none"
            >
              {t("stl.compare.add")}
            </button>
          )}
        </div>
      )}

      {/* Fase 2: model comparison panel */}
      {comparisonEntries.length > 0 && (
        <div
          data-testid="model-comparison"
          className="surface rounded-xl p-3 space-y-2"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[var(--color-text-primary)]">
              {t("stl.compare.title")}
            </p>
            <button
              type="button"
              onClick={clearComparison}
              className="text-[11px] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
            >
              {t("stl.compare.clear")}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[11px]">
              <thead>
                <tr className="text-[var(--color-text-muted)] text-left">
                  <th className="pr-2 pb-1">{t("stl.compare.model")}</th>
                  <th className="pr-2 pb-1">{t("stl.weight")}</th>
                  <th className="pr-2 pb-1">{t("stl.printTime")}</th>
                  <th className="pr-2 pb-1">{t("stl.volume")}</th>
                  <th className="pb-1" />
                </tr>
              </thead>
              <tbody>
                {comparisonEntries.map((entry) => {
                  const heaviest = Math.max(
                    ...comparisonEntries.map((e) => e.weight),
                  );
                  return (
                    <tr
                      key={entry.id}
                      className="border-t border-[var(--color-border)]/60"
                    >
                      <td className="pr-2 py-1 font-semibold text-[var(--color-text-primary)]">
                        {entry.fileName}
                      </td>
                      <td
                        className={`pr-2 py-1 ${
                          entry.weight === heaviest
                            ? "text-[var(--color-warning)] font-semibold"
                            : ""
                        }`}
                      >
                        {entry.weight.toFixed(1)} g
                      </td>
                      <td className="pr-2 py-1">
                        {entry.printTimeHours.toFixed(1)} h
                      </td>
                      <td className="pr-2 py-1">
                        {entry.volumeCm3 !== null
                          ? `${entry.volumeCm3.toFixed(1)} cm³`
                          : "—"}
                      </td>
                      <td className="py-1 text-right">
                        <button
                          type="button"
                          onClick={() => removeComparison(entry.id)}
                          aria-label={t("stl.compare.remove")}
                          className="text-[var(--color-text-muted)] hover:text-[var(--color-danger)] min-h-[36px] min-w-[36px]"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Clear button for GCODE (no geometry) — drop zone is also visible, but this gives an explicit clear action */}
      {modelInfo && !geometry && onClear && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleClear}
            aria-label={t("stl.clear")}
            title={t("stl.clear")}
            className={toolbarButtonClass}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

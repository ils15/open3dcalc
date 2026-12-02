import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  CALCULATOR_THREE_REGION_MIN_REM,
  hasCalculatorRailSpace,
} from "../Calculator.layout";

const readRelative = (p: string) =>
  readFileSync(resolve(__dirname, p), "utf-8");

const calculatorSource = readRelative("../Calculator.tsx");
const calculatorCssSource = readRelative("../Calculator.css");
const rendererSource = readRelative("../SectionRenderer.tsx");
const resultsPanelSource = readRelative("../../Results/ResultsPanel.tsx");
const resultsSidebarSource = readRelative("../../Results/ResultsSidebar.tsx");

describe("Calculator — effective-width results layout", () => {
  it("uses content minima rather than a viewport breakpoint", () => {
    expect(CALCULATOR_THREE_REGION_MIN_REM).toBe(60);
    expect(calculatorSource).toContain("new ResizeObserver");
    expect(calculatorSource).toContain("entry.contentRect.width");
    expect(calculatorCssSource).toContain("minmax(30rem, 3.8fr)");
    expect(calculatorCssSource).toMatch(
      /minmax\(\s*17\.5rem\s*,\s*1\.9fr\s*\)/,
    );
    expect(calculatorSource).not.toMatch(/2xl:grid-cols|w-\[336px\]/);
  });

  it("keeps the Calculator measurement area inside its container", () => {
    expect(calculatorSource).toContain('import "./Calculator.css"');
    expect(calculatorSource).toContain("calculator-viewport-measure");
    expect(calculatorCssSource).toContain("@media (min-width: 90rem)");
    // The retired Studio shell compensated a fixed dock with a negative
    // margin and a viewport-width breakout here; both shells now center
    // max-w-7xl views, so the measure must fill — and never escape — its
    // parent, keeping rail, form, results and the mode selector on one grid.
    expect(calculatorCssSource).toContain("width: 100%");
    expect(calculatorCssSource).toContain("margin-inline-start: 0");
    expect(calculatorCssSource).not.toContain("-4.375rem");
    expect(calculatorCssSource).toContain("minmax(30rem, 3.8fr)");
    expect(calculatorCssSource).toContain(
      "10.25rem minmax(32rem, 1fr) minmax(18rem, 20.5625rem)",
    );
  });

  it.each([
    { width: 959, rootFontSize: 16, expected: false },
    { width: 960, rootFontSize: 16, expected: true },
    { width: 1079, rootFontSize: 18, expected: false },
    { width: 1080, rootFontSize: 18, expected: true },
    { width: Number.NaN, rootFontSize: 16, expected: false },
  ])(
    "requires the region minimum for $width CSS px at $rootFontSize px/rem",
    ({ width, rootFontSize, expected }) => {
      expect(hasCalculatorRailSpace(width, rootFontSize)).toBe(expected);
    },
  );

  it("renders one results location and drops the hidden-chart media gate", () => {
    expect(calculatorSource.match(/<ResultsSidebar\b/g)).toHaveLength(1);
    expect(calculatorSource).toContain('id="section-results"');
    expect(resultsSidebarSource).toContain('presentation === "inline"');
    expect(rendererSource).not.toContain("ResultsPanel");
    expect(rendererSource).not.toContain("2xl:hidden");
    expect(resultsPanelSource).not.toContain("useMediaQuery");
    expect(resultsPanelSource).not.toContain("2xl:hidden");
  });

  it("preserves section anchors and printer selection wiring", () => {
    for (const id of [
      "section-material",
      "section-print",
      "section-failure",
      "section-machine",
      "section-fixedCost",
      "section-labor",
      "section-hardware",
      "section-ops",
      "section-sales",
    ]) {
      expect(rendererSource).toContain(`id="${id}"`);
    }
    expect(calculatorSource).toContain('id="section-results"');

    const handlerStart = calculatorSource.indexOf("handlePrinterSelect");
    const handlerEnd = calculatorSource.indexOf("handleInput", handlerStart);
    const handler = calculatorSource.slice(handlerStart, handlerEnd);
    expect(handler).toContain("setSelectedPrinter");
    expect(handler).not.toMatch(/setFdmPrintParams|setFdmMachine/);
  });
});

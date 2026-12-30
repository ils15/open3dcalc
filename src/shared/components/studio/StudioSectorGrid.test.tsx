import { describe, it, expect, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import App from "../../App";
import { useConsentStore } from "@/shared/stores/consentStore";
import { useLayoutStore } from "@/shared/stores/layoutStore";

/**
 * Sector-grid lock for the Studio (PR #280, final iteration).
 *
 * The owner spec centralises the sector content grid like the Example
 * (`Example/src/components/BentoLayout.tsx:63` — `max-w-7xl mx-auto`):
 * every Studio view root carries margin-auto + max-width instead of an
 * unbounded `max-w-full`, so 1440px centres the column and 390px stays
 * fluid with no overflow. `BentoSurface` and `GuidedWizard` already follow
 * this rhythm (their own `mx-auto` containers); the Studio views and the two
 * inline StudioLayout wrappers (catalog, infill) were the outliers. Classic
 * now uses the shared responsive calculator grid instead of the retired
 * Studio form, so it is verified through its live surface contract below.
 *
 * Source-text assertions (not snapshots): they pin the layout contract the
 * way `studioShellTheme.test.ts` pins the colour contract. Behaviour tests
 * only — no snapshots.
 */
const srcRoot = resolve(__dirname, "../../..");
const read = (p: string) => readFileSync(resolve(srcRoot, p), "utf-8");

/** Every Studio view whose root must follow the Example rhythm. */
const CENTERED_VIEWS: ReadonlyArray<string> = [
  "shared/components/studio/StudioDashboardView.tsx",
  "shared/components/SpoolShelf/SpoolManagerView.tsx",
  "shared/components/studio/StudioHistoryView.tsx",
  "shared/components/studio/StudioCustomerView.tsx",
  "shared/components/studio/StudioQuotesView.tsx",
  "shared/components/studio/StudioProductsView.tsx",
  "shared/components/studio/StudioPrinterView.tsx",
];

describe("Studio sector grid — centered like the Example", () => {
  it.each(CENTERED_VIEWS)(
    "%s centers its content grid (adaptive workspaceWidth or margin auto + max width)",
    (file) => {
      const source = read(file);
      const usesAdaptiveHelper = source.includes("useWorkspaceContainerClass");
      if (!usesAdaptiveHelper) {
        expect(source).toMatch(/mx-auto/);
        expect(source).toMatch(/max-w-(?:7xl|\[1920px\]|\[100rem\])/);
      } else {
        const helper = read("shared/components/studio/workspaceWidth.ts");
        expect(helper).toMatch(/max-w-7xl mx-auto/);
        expect(helper).toMatch(/max-w-none mx-auto/);
      }
    },
  );

  it.each(CENTERED_VIEWS)("%s carries no unbounded max-w-full root", (file) => {
    expect(read(file)).not.toMatch(/max-w-full/);
  });

  it("StudioLayout uses adaptive WORKSPACE_CONTAINER_CLASSES without max-w-full", () => {
    const layout = read("shared/components/studio/StudioLayout.tsx");
    expect(layout).toMatch(/WORKSPACE_CONTAINER_CLASSES/);
    expect(layout).not.toMatch(/max-w-full/);
  });

  it("GuidedWizard h1 unifies with the views (text-xl, not text-2xl)", () => {
    const wizard = read("shared/components/Wizard/GuidedWizard.tsx");
    expect(wizard).not.toMatch(/text-2xl/);
    expect(wizard).toMatch(/text-xl/);
  });

  it("fonts.css carries no dead type tokens", () => {
    const fonts = read("styles/fonts.css");
    expect(fonts).not.toMatch(/--type-card-title/);
    expect(fonts).not.toMatch(/--type-section-title/);
  });

  describe("rendered calculator layout", () => {
    beforeEach(async () => {
      localStorage.clear();
      useLayoutStore.setState({ layoutMode: "classic" });
      await useConsentStore.getState().giveConsent();
    });

    it.each([390, 1440])(
      "renders the shared responsive calculator surface at %i px",
      (width) => {
        Object.defineProperty(window, "innerWidth", {
          configurable: true,
          value: width,
        });
        render(<App />);

        const main = screen.getByRole("main");
        const measure = screen.getByTestId("calculator-measure");
        expect(main).toContainElement(measure);
        expect(measure).toHaveClass("calculator-viewport-measure", "min-w-0");
        // jsdom measures no width, so both viewports get the inline layout: a
        // column on phones, the rail + form grid from md.
        const layout = screen.getByTestId("calculator-layout");
        expect(layout).toHaveAttribute("data-layout-mode", "inline-results");
        expect(layout).toHaveClass("flex", "flex-col", "md:grid");
        expect(screen.getByTestId("calculator-inputs")).toBeInTheDocument();
      },
    );
  });
});

import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { WhatsNewBanner, LAST_SEEN_VERSION_KEY } from "../WhatsNewBanner";
import { APP_VERSION } from "@/shared/version";
import { enUS, ptBR } from "@/shared/test/ptBR";
import { NavigateToTabContext } from "@/shared/components/AppShell/NavigationContext";

let mockVersions: Array<{
  version: string;
  date: string;
  sections: Array<{ title: string; items: string[] }>;
}> = [];
let mockLanguage = "pt-BR";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) => {
      if (key === "changelog.versions") return mockVersions;
      return (mockLanguage === "en-US" ? enUS : ptBR)(key, options);
    },
    i18n: {
      language: mockLanguage,
      resolvedLanguage: mockLanguage,
    },
  }),
}));

describe("WhatsNewBanner", () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockLanguage = "pt-BR";
    mockVersions = [
      {
        version: APP_VERSION,
        date: "2026-12-11",
        sections: [
          {
            title: "✨ Novidades",
            items: [
              "**changelog:** Novo banner de novidades",
              "**ui:** Melhorias no layout",
            ],
          },
          {
            title: "❤️ Contribuidores",
            items: ["Contributor Name"],
          },
        ],
      },
    ];
  });

  it("does not render on first-ever install and silently stores APP_VERSION", () => {
    render(<WhatsNewBanner />);
    expect(screen.queryByTestId("whats-new-banner")).not.toBeInTheDocument();
    expect(window.localStorage.getItem(LAST_SEEN_VERSION_KEY)).toBe(
      APP_VERSION,
    );
  });

  it("does not render when last seen version matches APP_VERSION", () => {
    window.localStorage.setItem(LAST_SEEN_VERSION_KEY, APP_VERSION);
    render(<WhatsNewBanner />);
    expect(screen.queryByTestId("whats-new-banner")).not.toBeInTheDocument();
  });

  it("renders on version upgrade with version badge and highlights", () => {
    window.localStorage.setItem(LAST_SEEN_VERSION_KEY, "2.0.0");
    render(<WhatsNewBanner />);

    expect(screen.getByTestId("whats-new-banner")).toBeInTheDocument();
    expect(screen.getByText(`v${APP_VERSION}`)).toBeInTheDocument();
    expect(screen.getByText(/Novo banner de novidades/)).toBeInTheDocument();
    expect(screen.getByText(/Melhorias no layout/)).toBeInTheDocument();
    expect(screen.queryByText(/Contributor Name/)).not.toBeInTheDocument();
  });

  it("renders graceful fallback text when APP_VERSION is not in changelog.versions", () => {
    window.localStorage.setItem(LAST_SEEN_VERSION_KEY, "2.0.0");
    mockVersions = [];
    render(<WhatsNewBanner />);

    expect(screen.getByTestId("whats-new-banner")).toBeInTheDocument();
    expect(screen.getByText(`v${APP_VERSION}`)).toBeInTheDocument();
    expect(
      screen.getByText(new RegExp(`atualizado para a v${APP_VERSION}`, "i")),
    ).toBeInTheDocument();
  });

  it("navigates to changelog via NavigateToTabContext and persists version on CTA click", () => {
    window.localStorage.setItem(LAST_SEEN_VERSION_KEY, "2.0.0");
    const navigateToTab = vi.fn();
    const onViewChangelog = vi.fn();

    render(
      <NavigateToTabContext.Provider value={navigateToTab}>
        <WhatsNewBanner onViewChangelog={onViewChangelog} />
      </NavigateToTabContext.Provider>,
    );

    fireEvent.click(
      screen.getByRole("button", { name: /Ver changelog completo/i }),
    );

    expect(navigateToTab).toHaveBeenCalledWith("changelog");
    expect(onViewChangelog).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem(LAST_SEEN_VERSION_KEY)).toBe(
      APP_VERSION,
    );
    expect(screen.queryByTestId("whats-new-banner")).not.toBeInTheDocument();
  });

  it("dismisses banner and persists APP_VERSION when dismiss button is clicked", () => {
    window.localStorage.setItem(LAST_SEEN_VERSION_KEY, "2.0.0");
    render(<WhatsNewBanner />);

    fireEvent.click(
      screen.getByRole("button", { name: /Dispensar novidades/i }),
    );

    expect(window.localStorage.getItem(LAST_SEEN_VERSION_KEY)).toBe(
      APP_VERSION,
    );
    expect(screen.queryByTestId("whats-new-banner")).not.toBeInTheDocument();
  });
});

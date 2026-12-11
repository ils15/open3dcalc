import { useEffect } from "react";
import { PrivacyOnboarding } from "@/shared/components/Privacy/PrivacyOnboarding";
import { PasswordlessPiiStatus } from "./components/PasswordlessPiiStatus/PasswordlessPiiStatus";
import { Tutorial } from "@/shared/components/ui/Tutorial";
import { UpdateNotification } from "@/platform/desktop/components/UpdateNotification/UpdateNotification";
import { StudioLayout } from "@/shared/components/studio/StudioLayout";
import { useLayoutStore } from "@/shared/stores/layoutStore";
import { useTutorialStore } from "@/shared/stores/tutorialStore";
import { NavigationProvider } from "@/shared/components/AppShell/NavigationProvider";
import { PreferenceProvider } from "@/shared/contexts/PreferenceProvider";
import { useUpdaterAutoCheck } from "./hooks/useUpdaterAutoCheck";
import { rehydratePiiStores } from "@/shared/lib/localPiiPersistence";
import { isBetaChannel } from "@/shared/config/betaChannel";
import { installNewPiiStorageForDesktop } from "./overrides/newPiiStorage";
import { ConsentAccessGate } from "@/shared/components/Privacy/ConsentAccessGate";

// The TABS contract is re-exported here so tabsParity.test keeps locking the
// web/desktop/tutorial sets together.
export { TABS } from "@/shared/components/AppShell/tabs";

// The Desktop build uses the dedicated exact-key plaintext route for new PII.
// Legacy records in unsupported formats are not read or changed by this cutover.
installNewPiiStorageForDesktop();

function App(): React.ReactElement {
  return (
    <ConsentAccessGate>
      <PreferenceProvider>
        <NavigationProvider>
          <AppContent />
        </NavigationProvider>
      </PreferenceProvider>
    </ConsentAccessGate>
  );
}

function AppContent(): React.ReactElement {
  useEffect(() => {
    if (isBetaChannel) return;
    void rehydratePiiStores();
  }, []);

  const layoutMode = useLayoutStore((state) => state.layoutMode);

  // Classic is the only surface with these tour anchors. A tour pointing to a
  // missing control is worse than no tour; Guided is already its own experience.
  useEffect(() => {
    if (layoutMode !== "classic" && useTutorialStore.getState().isActive) {
      useTutorialStore.getState().skipTutorial();
    }
  }, [layoutMode]);

  // Auto-check for updates on desktop
  useUpdaterAutoCheck();

  return (
    <>
      <StudioLayout
        topBanners={
          <>
            <UpdateNotification className="max-w-[1440px] mx-auto w-full px-6 sm:px-8 lg:px-12 pt-4" />
            <PrivacyOnboarding />
            <PasswordlessPiiStatus />
          </>
        }
      />
      {layoutMode === "classic" && <Tutorial />}
    </>
  );
}

export default App;

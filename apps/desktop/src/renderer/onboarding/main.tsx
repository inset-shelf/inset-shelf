import "@/shared/zod-jitless";
import "@/styles.css";
import { CAPTURE_KEYS_STEP } from "@shared/contracts";
import type { SetupCaptureKeys, SetupView } from "@shared/contracts";
import type { OnboardingView } from "@shared/onboarding";
import { StrictMode, useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";

import { onboardingBridge } from "@/shared/bridge";
import { markPlatform } from "@/shared/platform";
import { followSystemTheme } from "@/shared/theme";
import { usePushedView } from "@/shared/use-pushed-view";
import { CaptureKeys } from "@/shelf-onboarding/capture-keys";
import { OpenAtLogin } from "@/shelf-onboarding/open-at-login";

import { OnboardingFlow } from "./onboarding-flow";
import type { OnboardingActions } from "./onboarding-flow";

followSystemTheme();

markPlatform();

const api = onboardingBridge();

/** Inset Shelf's contract as the flow's plain actions. */
const actions: OnboardingActions = {
  allow: (id) => {
    api.allow(id);
  },
  back: () => {
    api.back();
  },
  finish: (how) => {
    api.finish(how);
  },
  fitHeight: (height) => {
    api.fitHeight(height);
  },
  next: () => {
    api.next();
  },
  reopen: () => {
    api.reopen();
  },
  skip: () => {
    api.skip();
  },
  startDrag: () => {
    api.startDrag();
  },
};

const load = async (): Promise<OnboardingView> => await api.getView();

const subscribe = (listener: (view: OnboardingView | null) => void) =>
  api.on("view", listener);

/**
 * Inset Shelf's choices as the system has them. Open at Login can change
 * outside the app, in System Settings or Startup apps, so they are read
 * again on every page and whenever the window comes back to the front.
 */
const useSetup = (view: OnboardingView | null): SetupView | null => {
  const [setup, setSetup] = useState<SetupView | null>(null);

  const read = useCallback((): void => {
    void (async () => {
      setSetup(await api.getSetup());
    })();
  }, []);

  useEffect(() => api.on("setup", setSetup), []);

  useEffect(() => {
    if (view !== null) {
      read();
    }
  }, [read, view]);

  useEffect(() => {
    window.addEventListener("focus", read);

    return () => {
      window.removeEventListener("focus", read);
    };
  }, [read]);

  return setup;
};

const chooseCaptureKeys = async (keys: SetupCaptureKeys) =>
  await api.chooseCaptureKeys(keys);

const practice = (on: boolean): void => {
  api.practice(on);
};

const allowAccessibility = (): void => {
  api.allow("accessibility");
};

const App = () => {
  const view = usePushedView<OnboardingView | null>(load, subscribe, null);
  const setup = useSetup(view);

  return view === null ? null : (
    <OnboardingFlow
      actions={actions}
      appPages={{
        [CAPTURE_KEYS_STEP]:
          setup === null ? null : (
            <CaptureKeys
              allowAccessibility={allowAccessibility}
              choose={chooseCaptureKeys}
              practice={practice}
              setup={setup}
            />
          ),
      }}
      doneChoices={
        setup === null ? null : (
          <OpenAtLogin
            on={setup.openAtLogin}
            onChange={(on) => {
              api.setOpenAtLogin(on);
            }}
          />
        )
      }
      title="Inset Shelf Setup"
      view={view}
    />
  );
};

const root = document.querySelector("#root");

if (root !== null) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}

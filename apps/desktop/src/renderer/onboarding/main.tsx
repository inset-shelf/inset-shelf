import "@/shared/zod-jitless";
import "@/styles.css";
import type { SetupView } from "@shared/contracts";
import type { OnboardingView } from "@shared/onboarding";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { onboardingBridge } from "@/shared/bridge";
import { markPlatform } from "@/shared/platform";
import { followSystemTheme } from "@/shared/theme";
import { usePushedView } from "@/shared/use-pushed-view";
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

const loadSetup = async (): Promise<SetupView> => await api.getSetup();

const subscribeSetup = (listener: (setup: SetupView | null) => void) =>
  api.on("setup", listener);

const App = () => {
  const view = usePushedView<OnboardingView | null>(load, subscribe, null);

  const setup = usePushedView<SetupView | null>(
    loadSetup,
    subscribeSetup,
    null
  );

  return view === null ? null : (
    <OnboardingFlow
      actions={actions}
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

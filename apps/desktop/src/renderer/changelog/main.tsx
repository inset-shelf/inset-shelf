import "@/shared/zod-jitless";
import "@/styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { markPlatform } from "@/shared/platform";
import { followSystemTheme } from "@/shared/theme";

import { ChangelogApp } from "./changelog-app";

followSystemTheme();

markPlatform();

const root = document.querySelector("#root");

if (root !== null) {
  createRoot(root).render(
    <StrictMode>
      <ChangelogApp />
    </StrictMode>
  );
}

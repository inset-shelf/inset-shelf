export const SITE_URL = "https://inset-shelf.com";

// The Worker answers /download/:target with a redirect to the newest stable
// build (worker/download.ts). `vp run dev` has no Worker, so try these with
// `vp run preview`.
export const DOWNLOADS = {
  mac: "/download/mac-arm64",
  macIntel: "/download/mac-x64",
  windows: "/download/win-x64",
} as const;

export const CONTACT_EMAIL = "levin@baenninger.me";

export const NAV_LINKS = [
  { href: "/#quick-capture", label: "Quick Capture" },
  { href: "/#capture", label: "Capture" },
  { href: "/#sources", label: "Sources" },
  { href: "/#details", label: "Details" },
  { href: "/#faq", label: "FAQ" },
  { href: "/docs", label: "Docs" },
];

export const FIRST_OPEN =
  "The builds have no developer certificate. On a Mac, click Open Anyway in System Settings > Privacy & Security the first time.";

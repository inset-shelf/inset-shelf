export const SITE_URL = "https://inset-shelf.com";

// The Worker answers /download/:target with a redirect to the newest stable
// build (worker/download.ts). `vp run dev` has no Worker, so try these with
// `vp run preview`.
export const DOWNLOADS = {
  mac: "/download/mac-arm64",
  macIntel: "/download/mac-x64",
  windows: "/download/win-x64",
} as const;

// Every build of a release, for people who want a zip instead of an installer.
export const DOWNLOAD_VARIANTS = [
  {
    platform: "Mac, Apple silicon",
    files: [
      { href: DOWNLOADS.mac, label: "Disk image (.dmg)" },
      { href: "/download/mac-arm64-zip", label: "Zip" },
    ],
  },
  {
    platform: "Mac, Intel",
    files: [
      { href: DOWNLOADS.macIntel, label: "Disk image (.dmg)" },
      { href: "/download/mac-x64-zip", label: "Zip" },
    ],
  },
  {
    platform: "Windows x64",
    files: [
      { href: DOWNLOADS.windows, label: "Installer (.exe)" },
      { href: "/download/win-x64-zip", label: "Portable zip" },
    ],
  },
  {
    platform: "Windows on Arm",
    files: [{ href: "/download/win-arm64-zip", label: "Portable zip" }],
  },
] as const;

export const ALL_DOWNLOADS = "/#all-downloads";

export const CONTACT_EMAIL = "levin@baenninger.me";

export const NAV_LINKS = [
  { href: "/#quick-capture", label: "Quick Capture" },
  { href: "/#capture", label: "Capture" },
  { href: "/#sources", label: "Sources" },
  { href: "/#details", label: "Details" },
  { href: "/#faq", label: "FAQ" },
  { href: "/docs", label: "Docs" },
  { href: "/changelog", label: "Changelog" },
];

export const FIRST_OPEN =
  "The builds have no developer certificate. On a Mac, click Open Anyway in System Settings > Privacy & Security the first time.";

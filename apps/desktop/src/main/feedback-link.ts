import type { UpdateChannel } from "@shared/settings";

/**
 * The feedback page on the Inset Shelf site (apps/web/app/feedback). Send
 * Feedback opens it in the browser; Inset itself sends nothing, the person
 * presses Send there.
 */
export const FEEDBACK_PAGE = "https://inset-shelf.levexis.workers.dev/feedback";

export interface FeedbackContext {
  readonly version: string;
  readonly channel: UpdateChannel;
  readonly platform: NodeJS.Platform;
  /** process.getSystemVersion(): "15.2" on macOS, "10.0.26100" on Windows. */
  readonly systemVersion: string;
}

const osName = (platform: NodeJS.Platform): string => {
  if (platform === "darwin") {
    return "macOS";
  }

  return platform === "win32" ? "Windows" : platform;
};

/** The page's address with the app's version, OS and channel filled in, and nothing from the shelf. */
export const feedbackUrl = (context: FeedbackContext): string => {
  const url = new URL(FEEDBACK_PAGE);
  url.searchParams.set("v", context.version);
  url.searchParams.set(
    "os",
    `${osName(context.platform)} ${context.systemVersion}`
  );
  url.searchParams.set("channel", context.channel);

  return url.toString();
};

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
  /** The "#feedback" notes going with it, for the form's text field; empty for none. */
  readonly notes?: string;
  /** The notes' feedback codes, one for each note. */
  readonly codes?: readonly string[];
}

const osName = (platform: NodeJS.Platform): string => {
  if (platform === "darwin") {
    return "macOS";
  }

  return platform === "win32" ? "Windows" : platform;
};

/** The page's address with the app's version, OS, channel, feedback notes and their codes filled in, and nothing from the shelf. */
export const feedbackUrl = (context: FeedbackContext): string => {
  const url = new URL(FEEDBACK_PAGE);
  url.searchParams.set("v", context.version);
  url.searchParams.set(
    "os",
    `${osName(context.platform)} ${context.systemVersion}`
  );
  url.searchParams.set("channel", context.channel);

  // The notes and their codes go after "#": browsers never send that part to
  // a server, so they reach the Inset team only when the person presses Send
  // on the page. In the query, a code would sit in the server's logs beside
  // the person's IP address, and the public release notes list codes.
  if (context.notes !== undefined && context.notes !== "") {
    const fragment = new URLSearchParams({ notes: context.notes });
    const codes = context.codes ?? [];

    if (codes.length > 0) {
      fragment.set("codes", codes.join(","));
    }

    url.hash = fragment.toString();
  }

  return url.toString();
};

/**
 * The longest link Send Feedback… opens: Windows hands at most about 2,080
 * characters to the browser, so the notes that would go past this wait for
 * the next Send.
 */
export const FEEDBACK_URL_LIMIT = 2000;

/** Whether these notes and their codes still fit in the link with this context. */
export const fitsFeedbackUrl =
  (context: Omit<FeedbackContext, "notes" | "codes">) =>
  (notes: string, codes: readonly string[]): boolean =>
    feedbackUrl({ ...context, codes, notes }).length <= FEEDBACK_URL_LIMIT;

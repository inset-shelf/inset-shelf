import { z } from "zod";

import { AX_PRELUDE, runAutomation } from "./page-address";

/**
 * The app in front and its focused window's title, read through AppKit and the accessibility tree:
 * what get-windows gives, less the window's id and bounds. For when get-windows hangs or fails,
 * as it was seen to for half a minute with a Claude window in front. macOS only.
 */
const SCRIPT = `${AX_PRELUDE}
function run() {
  var front = $.NSWorkspace.sharedWorkspace.frontmostApplication;
  if (!front || front.isNil()) return "null";
  var pid = Number(front.processIdentifier);
  var name = front.localizedName.isNil() ? "" : String(ObjC.unwrap(front.localizedName));
  var path = front.bundleURL.isNil() ? "" : String(ObjC.unwrap(front.bundleURL.path));
  var window = attr($.AXUIElementCreateApplication(pid), "AXFocusedWindow");
  var title = window ? attr(window, "AXTitle") : null;
  return JSON.stringify({ name: name, path: path, pid: pid, title: title ? String(ObjC.unwrap(title)) : "" });
}
`;

const FrontAppSchema = z.object({
  name: z.string().max(500),
  path: z.string().max(2000),
  pid: z.number().int().positive(),
  title: z.string().max(2000),
});

export type FrontApp = z.output<typeof FrontAppSchema>;

export const parseFrontApp = (output: string): FrontApp | null => {
  try {
    const parsed = FrontAppSchema.safeParse(JSON.parse(output));

    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
};

/** The app in front, or null when it can't be read. */
export const readFrontApp = async (): Promise<FrontApp | null> => {
  const output = await runAutomation(SCRIPT, []);

  return output === null ? null : parseFrontApp(output);
};

import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

const source = readFileSync(
  new URL("fixtures/screens-bridge.js", import.meta.url),
  "utf-8"
);

const SettingsSchema = z.object({ updateChannel: z.string().nullable() });
const ViewSchema = z.object({ settings: SettingsSchema, version: z.string() });

const CallsSchema = z.array(
  z.object({
    arg: z.union([z.string(), SettingsSchema.partial(), z.null()]),
    call: z.string(),
  })
);

type View = z.infer<typeof ViewSchema>;

interface SettingsBridge {
  readonly close: () => void;
  readonly getView: () => Promise<View>;
  readonly on: (name: "view", listener: (view: View) => void) => void;
  readonly openPane: (pane: string) => void;
  readonly openPrivacyPolicy: () => void;
  readonly showDataFolder: () => void;
  readonly update: (change: Partial<View["settings"]>) => void;
}

/** What the fake bridge leaves on the page's global object. */
interface PageGlobals {
  __calls?: z.input<typeof CallsSchema>;
  insetSettings?: SettingsBridge;
}

interface SettingsPage {
  readonly bridge: SettingsBridge;
  /** The calls logged so far, parsed, so they are plain values of this realm. */
  readonly calls: () => z.infer<typeof CallsSchema>;
}

/** The page's pictures are not under test. */
const observesNothing = (): void => undefined;

/** The fake bridge as the Settings page of a scene gets it. */
const settingsPage = (view: View): SettingsPage => {
  const page: PageGlobals = {};

  runInNewContext(
    source,
    Object.assign(page, {
      MutationObserver: class {
        readonly observe = observesNothing;
      },
      __screens: { data: { view }, page: "settings" },
      document: {},
    })
  );

  const bridge = page.insetSettings;

  if (bridge === undefined) {
    throw new Error("The fake bridge gave the Settings page no bridge.");
  }

  return { bridge, calls: () => CallsSchema.parse(page.__calls) };
};

describe("the scenes' fake bridge, on the Settings page", () => {
  const view: View = { settings: { updateChannel: null }, version: "0.3.1" };

  it("logs each button's call to main, and Esc's close", () => {
    const { bridge, calls } = settingsPage(view);

    bridge.showDataFolder();
    bridge.openPrivacyPolicy();
    bridge.openPane("accessibility");
    bridge.close();

    expect(calls()).toStrictEqual([
      { arg: null, call: "showDataFolder" },
      { arg: null, call: "openPrivacyPolicy" },
      { arg: "accessibility", call: "openPane" },
      { arg: null, call: "close" },
    ]);
  });

  it("saves a change and pushes the view back, as main does", async () => {
    const { bridge, calls } = settingsPage(view);
    const pushed: View[] = [];

    bridge.on("view", (next) => {
      pushed.push(ViewSchema.parse(next));
    });
    bridge.update({ updateChannel: "nightly" });

    const changed: View = {
      settings: { updateChannel: "nightly" },
      version: "0.3.1",
    };

    expect(calls()).toStrictEqual([
      { arg: { updateChannel: "nightly" }, call: "update" },
    ]);
    expect(pushed).toStrictEqual([changed]);
    expect(ViewSchema.parse(await bridge.getView())).toStrictEqual(changed);
  });
});

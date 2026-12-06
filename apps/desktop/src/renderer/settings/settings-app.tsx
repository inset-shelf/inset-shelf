import { Button } from "@inset/ui/components/button";
import { cn } from "@inset/ui/lib/utils";
import {
  CAPTURE_STYLE_LABELS,
  CAPTURE_STYLES,
  isCaptureStyle,
} from "@shared/capture-style";
import { effectiveUpdateChannel } from "@shared/settings";
import type { PrivacyPane, SettingsView } from "@shared/settings";
import { useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";

import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { settingsBridge } from "@/shared/bridge";
import { useLocalKeys } from "@/shared/keys";
import { isMac, isWindows } from "@/shared/platform";
import { usePushedView } from "@/shared/use-pushed-view";
import { WindowHeader, WindowTitle } from "@/shared/window-header";

const api = settingsBridge();

/** The range the fitHeight message accepts (see the settings contract). */
const MIN_REPORTED_HEIGHT = 120;
const MAX_REPORTED_HEIGHT = 4000;

const load = async (): Promise<SettingsView> => await api.getView();

const subscribe = (listener: (view: SettingsView | null) => void) =>
  api.on("view", listener);

const ICON_LABELS = {
  dock: "Dock Only",
  dockAndMenuBar: "Dock and Menu Bar",
  menuBar: "Menu Bar Only",
} as const;

const isIconPlace = (value: string): value is keyof typeof ICON_LABELS =>
  Object.hasOwn(ICON_LABELS, value);

const CHANNEL_LABELS = { nightly: "Nightly", stable: "Stable" } as const;

const isUpdateChannel = (value: string): value is keyof typeof CHANNEL_LABELS =>
  Object.hasOwn(CHANNEL_LABELS, value);

/** A settings row, padded like an item on the shelf: the label on the left, its control on the right, an optional note below. */
const Row = ({
  children,
  label,
  labelFor,
  note,
}: {
  readonly label: string;
  readonly labelFor: string;
  readonly note?: string;
  readonly children: ReactNode;
}) => (
  <div className="flex min-h-12 flex-col justify-center gap-1 px-3 py-2.5">
    <div className="flex items-center justify-between gap-4">
      <Label htmlFor={labelFor}>{label}</Label>
      {children}
    </div>
    {note === undefined ? null : (
      <p className="text-muted-foreground pr-12 text-xs leading-snug">{note}</p>
    )}
  </div>
);

const Group = ({
  children,
  title,
}: {
  readonly title: string;
  readonly children: ReactNode;
}) => (
  <section className="flex flex-col gap-1">
    <h2 className="text-muted-foreground flex h-7 items-center px-1.5 text-xs font-medium">
      {title}
    </h2>
    <div className="bg-background/60 border-foreground/10 divide-foreground/10 flex flex-col divide-y rounded-lg border">
      {children}
    </div>
  </section>
);

/** A row with a button on the right: what it opens, and a status beside the button where there is one. */
const ActionRow = ({
  action,
  label,
  note,
  onAction,
  status,
}: {
  readonly label: string;
  readonly action: string;
  readonly onAction: () => void;
  readonly note?: string;
  readonly status?: string;
}) => (
  <div className="flex min-h-12 items-center justify-between gap-4 px-3 py-2.5">
    <div className="flex min-w-0 flex-col gap-0.5">
      <p className="text-sm font-medium">{label}</p>
      {note === undefined ? null : (
        <p className="text-muted-foreground text-xs leading-snug">{note}</p>
      )}
    </div>
    <div className="flex shrink-0 items-center gap-3">
      {status === undefined ? null : (
        <span className="text-muted-foreground text-xs">{status}</span>
      )}
      <Button onClick={onAction} size="sm" variant="outline">
        {action}
      </Button>
    </div>
  </div>
);

const PERMISSIONS: readonly {
  readonly pane: PrivacyPane;
  readonly label: string;
  readonly note: string;
}[] = [
  {
    label: "Accessibility",
    note: "Double Shift and page addresses.",
    pane: "accessibility",
  },
  {
    label: "Screen Recording",
    note: "Window titles and links.",
    pane: "screen",
  },
  {
    label: "Automation",
    note: "Page addresses from browsers.",
    pane: "automation",
  },
  {
    label: "Desktop & Documents",
    note: "Screenshot cards in those folders.",
    pane: "files",
  },
];

/** Only Accessibility and Screen Recording can be read without macOS asking the user. */
const permissionStatus = (
  view: SettingsView,
  pane: PrivacyPane
): string | undefined => {
  if (pane !== "accessibility" && pane !== "screen") {
    return undefined;
  }

  return view.permissions[pane] ? "Allowed" : "Not allowed";
};

const SHOW_FOLDER = isMac ? "Show in Finder" : "Show in Explorer";

const SettingsForm = ({ view }: { readonly view: SettingsView }) => {
  const loginId = useId();
  const iconId = useId();
  const copyId = useId();
  const shotId = useId();
  const tipsId = useId();
  const chatId = useId();
  const channelId = useId();
  const recallId = useId();
  const styleId = useId();
  const { settings } = view;
  const header = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);

  // The window takes the page's natural height, so it has no empty space below the last
  // group. The main process limits it to the screen; the groups then scroll under the header.
  useEffect(() => {
    const element = content.current;

    const observer = new ResizeObserver(() => {
      if (element !== null) {
        const natural =
          (header.current?.getBoundingClientRect().height ?? 0) +
          element.getBoundingClientRect().height;

        api.fitHeight(
          Math.min(
            MAX_REPORTED_HEIGHT,
            Math.max(MIN_REPORTED_HEIGHT, Math.ceil(natural))
          )
        );
      }
    });

    if (element !== null) {
      observer.observe(element);
    }

    return () => {
      observer.disconnect();
    };
  }, []);

  return (
    <main
      className={cn(
        "text-foreground flex h-screen flex-col",
        // On macOS the window's translucent material shows through, as in the shelf.
        !isMac && "bg-background"
      )}
    >
      {/* macOS and Windows draw no title bar: the header names and moves the window, as in the drawing window. */}
      {isMac || isWindows ? (
        <div className="shrink-0" ref={header}>
          <WindowHeader>
            <WindowTitle>Settings</WindowTitle>
          </WindowHeader>
        </div>
      ) : (
        <h1 className="sr-only">Settings</h1>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex flex-col gap-3 p-3" ref={content}>
          <Group title="General">
            <Row label="Open at Login" labelFor={loginId}>
              <Switch
                checked={view.openAtLogin}
                id={loginId}
                onCheckedChange={(checked) => {
                  api.setOpenAtLogin(checked);
                }}
              />
            </Row>
            {/* Elsewhere the notification-area icon is the app's only icon, so there is no choice. */}
            {isMac ? (
              <Row
                label="Show app icon in"
                labelFor={iconId}
                note={
                  settings.iconIn === "menuBar"
                    ? "Use the menu-bar icon for the app menu."
                    : undefined
                }
              >
                <Select
                  onValueChange={(value) => {
                    if (isIconPlace(value)) {
                      api.update({ iconIn: value });
                    }
                  }}
                  value={settings.iconIn}
                >
                  <SelectTrigger id={iconId} size="sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="dockAndMenuBar">
                      {ICON_LABELS.dockAndMenuBar}
                    </SelectItem>
                    <SelectItem value="dock">{ICON_LABELS.dock}</SelectItem>
                    <SelectItem value="menuBar">
                      {ICON_LABELS.menuBar}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </Row>
            ) : null}
            <Row label="Mark as done when copied" labelFor={copyId}>
              <Switch
                checked={settings.markDoneOnCopy}
                id={copyId}
                onCheckedChange={(checked) => {
                  api.update({ markDoneOnCopy: checked });
                }}
              />
            </Row>
          </Group>
          <Group title="Capture">
            {/* Screenshots are watched on macOS and Windows. */}
            {isMac || isWindows ? (
              <Row label="Show new screenshots" labelFor={shotId}>
                <Switch
                  checked={settings.screenshotCards}
                  id={shotId}
                  onCheckedChange={(checked) => {
                    api.update({ screenshotCards: checked });
                  }}
                />
              </Row>
            ) : null}
            <Row
              label="Look up chat titles and links"
              labelFor={chatId}
              note="From ChatGPT desktop and T3 Code on this computer."
            >
              <Switch
                checked={settings.chatLookups}
                id={chatId}
                onCheckedChange={(checked) => {
                  api.update({ chatLookups: checked });
                }}
              />
            </Row>
            <Row
              label="Quick Capture style"
              labelFor={styleId}
              note="Prototypes to try: A, B and C keep the keyboard in your app."
            >
              <Select
                onValueChange={(value) => {
                  if (isCaptureStyle(value)) {
                    api.update({ captureStyle: value });
                  }
                }}
                value={settings.captureStyle}
              >
                <SelectTrigger id={styleId} size="sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CAPTURE_STYLES.map((style) => (
                    <SelectItem key={style} value={style}>
                      {CAPTURE_STYLE_LABELS[style]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Row>
          </Group>
          <Group title="Recall">
            <Row
              label="Show items from the window in front"
              labelFor={recallId}
              note={`A small pill when you return to a window, page or repo that open items came from.${isMac ? " Needs Screen Recording or Accessibility." : ""}`}
            >
              <Switch
                checked={settings.recall}
                id={recallId}
                onCheckedChange={(checked) => {
                  api.update({ recall: checked });
                }}
              />
            </Row>
          </Group>
          {isMac ? (
            <Group title="Permissions">
              {PERMISSIONS.map(({ label, note, pane }) => (
                <ActionRow
                  action="Open"
                  key={pane}
                  label={label}
                  note={note}
                  onAction={() => {
                    api.openPane(pane);
                  }}
                  status={permissionStatus(view, pane)}
                />
              ))}
            </Group>
          ) : null}
          <Group title="Privacy & Data">
            <ActionRow
              action={SHOW_FOLDER}
              label="Data folder"
              onAction={() => {
                api.showDataFolder();
              }}
            />
            <ActionRow
              action="Open"
              label="Privacy Policy"
              onAction={() => {
                api.openPrivacyPolicy();
              }}
            />
          </Group>
          <Group title="Tips">
            <Row label="Show tips" labelFor={tipsId}>
              <Switch
                checked={view.tips}
                id={tipsId}
                onCheckedChange={(checked) => {
                  api.setTips(checked);
                }}
              />
            </Row>
            <ActionRow
              action="Reset"
              label="Reset Tutorial"
              note="Getting started and every tip, from the start."
              onAction={() => {
                api.resetTutorial();
              }}
            />
          </Group>
          <Group title="Updates">
            <Row
              label="Update channel"
              labelFor={channelId}
              note={
                view.channelCanChange
                  ? "New features first; may have bugs."
                  : "Available after the current update."
              }
            >
              <Select
                disabled={!view.channelCanChange}
                onValueChange={(value) => {
                  if (isUpdateChannel(value)) {
                    api.update({ updateChannel: value });
                  }
                }}
                value={effectiveUpdateChannel(settings, view.version)}
              >
                <SelectTrigger id={channelId} size="sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="stable">
                    {CHANNEL_LABELS.stable}
                  </SelectItem>
                  <SelectItem value="nightly">
                    {CHANNEL_LABELS.nightly}
                  </SelectItem>
                </SelectContent>
              </Select>
            </Row>
          </Group>
          {/* macOS has the app menu's About panel; elsewhere it is here. */}
          {isMac ? null : (
            <p className="text-muted-foreground px-1 text-xs">
              Inset Shelf {view.version}
            </p>
          )}
        </div>
      </div>
    </main>
  );
};

const close = (): void => {
  api.close();
};

export const SettingsApp = () => {
  const view = usePushedView<SettingsView | null>(load, subscribe, null);

  // Esc closes the window as its × does; an open menu in it closes first.
  useLocalKeys({ onEscape: close });

  return view === null ? null : <SettingsForm view={view} />;
};

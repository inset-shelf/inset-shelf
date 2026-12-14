import { Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import type {
  ActionResult,
  SetupCaptureKeys,
  SetupView,
} from "@shared/contracts";
import { bindingText, tapOf } from "@shared/keybindings";
import { SetupShelfKeysSchema } from "@shared/setup-presets";
import type { SetupShelfKeys } from "@shared/setup-presets";
import { cn } from "cn";
import { useEffect, useState } from "react";

import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { OnboardingHeading } from "@/onboarding/onboarding-flow";
import { isMac } from "@/shared/platform";

const CHOICES: readonly {
  readonly keys: SetupCaptureKeys;
  readonly name: string;
}[] = [
  { keys: "DoubleShift", name: "Double Shift" },
  { keys: "DoubleControl", name: isMac ? "Double Control" : "Double Ctrl" },
  { keys: "DoubleAlt", name: isMac ? "Double Option" : "Double Alt" },
];

/** What to do with the keys, written to follow "Click here, then". */
const howToPress = (keys: string): string => {
  const text = bindingText(keys, isMac);

  return tapOf(keys) === null
    ? `press ${text}`
    : `tap ${text.split(" ")[0] ?? text} twice`;
};

// On a Mac ⌃⌥S is free in JetBrains IDEs too, and ⌥⇧Q would type a character.
const SHELF_CHOICES: readonly SetupShelfKeys[] = isMac
  ? ["Control+Alt+S"]
  : SetupShelfKeysSchema.options;

const GROUP =
  "border-foreground/10 divide-foreground/10 bg-background/40 flex flex-col divide-y overflow-hidden rounded-lg border";

const LEGEND = "text-muted-foreground mb-1.5 px-1 text-xs font-medium";

const NOTE =
  "border-foreground/10 bg-background/40 flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-sm";

const ROW =
  "flex min-h-10 items-center gap-3 px-3 py-2 text-sm has-[input:focus-visible]:bg-foreground/5";

/** The keys the practice field caught, one entry for each shortcut that fired. */
const noticed = (setup: SetupView, keys: string): readonly string[] =>
  [
    setup.practiced > 0 ? bindingText(keys, isMac) : null,
    setup.practicedShelf > 0 && setup.shelfKeys !== null
      ? bindingText(setup.shelfKeys, isMac)
      : null,
  ].filter((line) => line !== null);

/**
 * Setup's shortcuts page: keep Double Shift or choose Double Ctrl or
 * Double Alt, choose the shelf's keys, and practice both in a field that
 * saves nothing and leaves the shelf as it is.
 */
export const CaptureKeys = ({
  allowAccessibility,
  choose,
  chooseShelf,
  practice,
  setup,
}: {
  readonly setup: SetupView;
  readonly choose: (keys: SetupCaptureKeys) => Promise<ActionResult>;
  readonly chooseShelf: (keys: SetupShelfKeys) => Promise<ActionResult>;
  /** The practice field gained (true) or lost focus. */
  readonly practice: (on: boolean) => void;
  readonly allowAccessibility: () => void;
}) => {
  const [refused, setRefused] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const keys = setup.captureKeys;
  const caught = keys === null ? [] : noticed(setup, keys);
  const { shelfKeys } = setup;

  const ownShelfKeys =
    shelfKeys === null || SHELF_CHOICES.some((choice) => choice === shelfKeys)
      ? null
      : shelfKeys;

  const pick = async (save: () => Promise<ActionResult>): Promise<void> => {
    const result = await save();

    setRefused(result.ok ? null : result.message);
  };

  // Keys set in Keyboard Shortcuts that setup doesn't offer: shown as chosen until others are.
  const ownKeys =
    keys === null || CHOICES.some((choice) => choice.keys === keys)
      ? null
      : keys;

  // Leaving the page, by Continue, Back or closing setup, ends practice.
  useEffect(
    () => () => {
      practice(false);
    },
    [practice]
  );

  return (
    <>
      <OnboardingHeading lead="Double Shift saves what you select, in any app. If an app you use already answers to it, such as Search Everywhere in IntelliJ IDEA, choose other keys.">
        Shortcuts
      </OnboardingHeading>
      <fieldset>
        <legend className={LEGEND}>Save what you select</legend>
        <div className={GROUP}>
          {ownKeys === null ? null : (
            <label className={ROW}>
              <input checked name="capture-keys" readOnly type="radio" />
              <span className="flex-1">Your own keys</span>
              <Kbd>{bindingText(ownKeys, isMac)}</Kbd>
            </label>
          )}
          {CHOICES.map((choice) => (
            <label className={ROW} key={choice.keys}>
              <input
                checked={keys === choice.keys}
                name="capture-keys"
                onChange={() => {
                  void pick(async () => await choose(choice.keys));
                }}
                type="radio"
              />
              <span className="flex-1">{choice.name}</span>
              <Kbd>{bindingText(choice.keys, isMac)}</Kbd>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className={LEGEND}>Show or hide the shelf</legend>
        <div className={GROUP}>
          {ownShelfKeys === null ? null : (
            <label className={ROW}>
              <input checked name="shelf-keys" readOnly type="radio" />
              <span className="flex-1">Your own keys</span>
              <Kbd>{bindingText(ownShelfKeys, isMac)}</Kbd>
            </label>
          )}
          {SHELF_CHOICES.map((choice) => (
            <label className={ROW} key={choice}>
              <input
                checked={shelfKeys === choice}
                name="shelf-keys"
                onChange={() => {
                  void pick(async () => await chooseShelf(choice));
                }}
                type="radio"
              />
              <span className="flex-1">
                {choice === "Alt+Shift+Q"
                  ? "Free in JetBrains IDEs"
                  : "Default"}
              </span>
              <Kbd>{bindingText(choice, isMac)}</Kbd>
            </label>
          ))}
        </div>
      </fieldset>
      {shelfKeys === null || setup.shelfReady ? null : (
        <output className={NOTE}>
          {bindingText(shelfKeys, isMac)} isn’t available right now: another app
          uses it. Choose other keys above.
        </output>
      )}
      {refused === null ? null : (
        <p className="text-destructive text-xs" role="alert">
          {refused}
        </p>
      )}
      {keys === null ? null : (
        <div className="flex flex-col gap-1.5">
          {setup.capture === "ready" ? (
            <>
              <div className="relative">
                <Input
                  aria-label="Practice field"
                  className={cn(
                    "h-14 border-dashed text-center transition-colors",
                    caught.length > 0 &&
                      "border-primary/50 bg-primary/10 dark:bg-primary/15 border-solid placeholder:text-transparent"
                  )}
                  onBlur={() => {
                    setFocused(false);
                    practice(false);
                  }}
                  onFocus={() => {
                    setFocused(true);
                    practice(true);
                  }}
                  placeholder={`${focused ? "Now" : "Click here, then"} ${howToPress(keys)}.`}
                  readOnly
                  value=""
                />
                <output
                  className={cn(
                    "pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-0.5 transition-opacity duration-150 motion-reduce:transition-none",
                    caught.length === 0 && "opacity-0"
                  )}
                >
                  {caught.length === 0 ? null : (
                    <>
                      <span className="flex items-center gap-1.5 text-sm font-medium">
                        <HugeiconsIcon
                          className="text-primary size-4"
                          icon={Tick02Icon}
                          strokeWidth={2.5}
                        />
                        Noticed
                        {caught.map((text) => (
                          <Kbd key={text}>{text}</Kbd>
                        ))}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        Nothing was saved.
                      </span>
                    </>
                  )}
                </output>
              </div>
              <p className="text-muted-foreground text-xs leading-snug">
                This checks that Inset Shelf notices the keys. It can’t tell
                whether another app answers to them too.
              </p>
            </>
          ) : null}
          {setup.capture === "needsAccessibility" ? (
            <div className={NOTE}>
              <p>
                {bindingText(keys, isMac)} works once Inset Shelf has
                Accessibility.
              </p>
              <Button onClick={allowAccessibility} size="sm" variant="outline">
                Allow Accessibility
              </Button>
            </div>
          ) : null}
          {setup.capture === "unavailable" ? (
            <output className={NOTE}>
              {bindingText(keys, isMac)} isn’t available right now. Choose other
              keys above, or set your own in Keyboard Shortcuts
              {setup.shortcutsKeys === null
                ? ""
                : ` (${bindingText(setup.shortcutsKeys, isMac)})`}
              .
            </output>
          ) : null}
        </div>
      )}
    </>
  );
};

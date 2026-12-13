import type { ActionResult, SetupView } from "@shared/contracts";
import { bindingText } from "@shared/keybindings";
import { idePreset } from "@shared/setup-presets";
import type { Ide, Work } from "@shared/setup-presets";
import { useState } from "react";

import { OnboardingHeading } from "@/onboarding/onboarding-flow";
import { isMac } from "@/shared/platform";

const WORKS: readonly { readonly work: Work; readonly name: string }[] = [
  { name: "Software development", work: "development" },
  { name: "Product or design", work: "product" },
  { name: "Something else", work: "other" },
];

const IDES: readonly {
  readonly ide: Ide;
  readonly name: string;
  readonly note: string | null;
}[] = [
  { ide: "vscode", name: "VS Code", note: "Also Cursor and Windsurf" },
  {
    ide: "jetbrains",
    name: "JetBrains",
    note: "IntelliJ IDEA, WebStorm, PyCharm, Android Studio",
  },
  { ide: "other", name: "Another IDE, or none", note: null },
];

const GROUP =
  "border-foreground/10 divide-foreground/10 bg-background/40 flex flex-col divide-y overflow-hidden rounded-lg border";

const ROW =
  "flex min-h-10 items-center gap-3 px-3 py-2 text-sm has-[input:focus-visible]:bg-foreground/5";

const LEGEND = "text-muted-foreground mb-1.5 px-1 text-xs font-medium";

/**
 * Setup's "Your work" page: what you mostly do, and for software
 * development, the IDE, whose own keys set both shortcuts' defaults.
 */
export const YourWork = ({
  chooseIde,
  chooseWork,
  setup,
}: {
  readonly setup: SetupView;
  readonly chooseWork: (work: Work) => void;
  readonly chooseIde: (ide: Ide) => Promise<ActionResult>;
}) => {
  const [refused, setRefused] = useState<string | null>(null);
  const preset = setup.ide === null ? null : idePreset(setup.ide, isMac);

  return (
    <>
      <OnboardingHeading lead="Inset Shelf picks shortcuts that suit how you work. Your answers stay on this computer.">
        Your work
      </OnboardingHeading>
      <fieldset>
        <legend className={LEGEND}>What do you mostly do?</legend>
        <div className={GROUP}>
          {WORKS.map((choice) => (
            <label className={ROW} key={choice.work}>
              <input
                checked={setup.work === choice.work}
                name="work"
                onChange={() => {
                  // A refused IDE belongs to the question below, which other work hides.
                  setRefused(null);
                  chooseWork(choice.work);
                }}
                type="radio"
              />
              <span className="flex-1">{choice.name}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {setup.work === "development" ? (
        <fieldset>
          <legend className={LEGEND}>Which IDE do you use?</legend>
          <div className={GROUP}>
            {IDES.map((choice) => (
              <label className={ROW} key={choice.ide}>
                <input
                  checked={setup.ide === choice.ide}
                  name="ide"
                  onChange={() => {
                    void (async () => {
                      const result = await chooseIde(choice.ide);

                      setRefused(result.ok ? null : result.message);
                    })();
                  }}
                  type="radio"
                />
                <span className="flex-1">{choice.name}</span>
                {choice.note === null ? null : (
                  <span className="text-muted-foreground text-xs">
                    {choice.note}
                  </span>
                )}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      {refused === null ? null : (
        <p className="text-destructive text-xs" role="alert">
          {refused}
        </p>
      )}
      {setup.work === "development" &&
      preset !== null &&
      refused === null &&
      setup.captureKeys === preset.captureSelection &&
      setup.shelfKeys === preset.toggleShelf ? (
        <output className="text-muted-foreground block text-xs leading-snug">
          {`Save with ${bindingText(preset.captureSelection, isMac)} and show the shelf with ${bindingText(preset.toggleShelf, isMac)}, keys your IDE leaves free. You can change both next.`}
        </output>
      ) : null}
    </>
  );
};

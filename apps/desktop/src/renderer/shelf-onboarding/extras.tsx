import type { SetupExtra, SetupView } from "@shared/contracts";
import { useId } from "react";

import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { OnboardingHeading } from "@/onboarding/onboarding-flow";

const Extra = ({
  label,
  note,
  on,
  onChange,
}: {
  readonly label: string;
  readonly note: string;
  readonly on: boolean;
  readonly onChange: (on: boolean) => void;
}) => {
  const id = useId();

  return (
    <div className="flex items-center justify-between gap-4 px-3 py-2.5">
      <div className="flex flex-col gap-1">
        <Label htmlFor={id}>{label}</Label>
        <p className="text-muted-foreground text-xs leading-snug">{note}</p>
      </div>
      <Switch checked={on} id={id} onCheckedChange={onChange} />
    </div>
  );
};

/**
 * Setup's extras: two settings that stay off until asked for, shown here
 * because they are easy to miss in Settings. Each takes effect as it is
 * switched, as in Settings.
 */
export const Extras = ({
  setExtra,
  setup,
}: {
  readonly setup: SetupView;
  readonly setExtra: (extra: SetupExtra) => void;
}) => (
  <>
    <OnboardingHeading lead="Both stay off unless you turn them on. You can change them later in Settings.">
      Extras
    </OnboardingHeading>
    <div className="border-foreground/10 divide-foreground/10 bg-background/40 flex flex-col divide-y overflow-hidden rounded-lg border">
      <Extra
        label="Show new screenshots"
        note="A card with each new screenshot appears beside the shelf, ready to save."
        on={setup.screenshotCards}
        onChange={(on) => {
          setExtra({ key: "screenshotCards", on });
        }}
      />
      <Extra
        label="Look up chat titles and links"
        note="Names chats from ChatGPT desktop and T3 Code by their title and links back to them. Read on this computer only."
        on={setup.chatLookups}
        onChange={(on) => {
          setExtra({ key: "chatLookups", on });
        }}
      />
    </div>
  </>
);

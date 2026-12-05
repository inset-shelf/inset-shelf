import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@inset/ui/components/command";
import { keyText } from "@shared/shortcut";
import { useState } from "react";

import { isMac } from "@/shared/platform";

import {
  matchActions,
  matchItems,
  paletteActions,
  paletteGroups,
} from "./palette";
import type { PaletteChoice, PaletteContext, PaletteGroup } from "./palette";
import { Excerpt } from "./toast-parts";

const SEARCH_LABEL = "Find an item or action";

/** Whether focus is going into the palette, which gives it back where it was: an edit there goes on. */
export const intoPalette = (next: EventTarget | null): boolean =>
  next instanceof Element && next.closest("[data-command-palette]") !== null;

interface PaletteResultsProps {
  readonly context: PaletteContext;
  readonly now: Date;
  readonly home: string | null;
  readonly onChoose: (choice: PaletteChoice) => void;
}

/** The field and its results. */
const PaletteResults = ({
  context,
  home,
  now,
  onChoose,
}: PaletteResultsProps) => {
  const [query, setQuery] = useState("");

  const groups = paletteGroups(paletteActions(context));
  const items = matchItems(context, query, now, home);

  const group = (found: PaletteGroup | null) =>
    found === null ? null : (
      <CommandGroup heading={found.heading} key={found.heading}>
        {found.actions.map((action) => (
          <CommandItem
            variant={action.destructive ? "destructive" : "default"}
            key={action.key}
            onSelect={() => {
              onChoose({ kind: "action", run: action.run });
            }}
            value={action.key}
          >
            {action.label}
            {action.accelerator === null ? null : (
              <CommandShortcut>
                {keyText(action.accelerator, isMac)}
              </CommandShortcut>
            )}
          </CommandItem>
        ))}
      </CommandGroup>
    );

  return (
    <>
      <CommandInput
        onValueChange={setQuery}
        placeholder={SEARCH_LABEL}
        value={query}
      />
      <CommandList className="max-h-[min(24rem,calc(100vh-6rem))]">
        <CommandEmpty>No items or actions match</CommandEmpty>
        {groups.map((found) => group(matchActions(found, query)))}
        {items.length === 0 ? null : (
          <CommandGroup heading="Items">
            {items.map(({ item, section }) => (
              <CommandItem
                key={item.id}
                onSelect={() => {
                  onChoose({ id: item.id, kind: "item" });
                }}
                value={`item:${item.id}`}
              >
                <span className="min-w-0 flex-1">
                  <Excerpt item={item} />
                </span>
                <span className="text-muted-foreground shrink-0 text-xs">
                  {section}
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
    </>
  );
};

/**
 * ⌘K: one search over the shelf's items and the actions that make sense
 * now. Mounted only while open, so a closed palette computes nothing and
 * opens empty. Choosing closes it at once, focus goes back where it was,
 * and the choice runs from there. It has no fade out: fading, it would
 * still take Escape from a sheet the choice opened.
 */
export const CommandPalette = ({
  onClose,
  ...results
}: PaletteResultsProps & { readonly onClose: () => void }) => (
  <CommandDialog
    className="top-3"
    description="Find an item on the shelf or an action to run."
    onOpenChange={(open) => {
      if (!open) {
        onClose();
      }
    }}
    open
    title="Command Palette"
  >
    <Command
      data-command-palette
      label={SEARCH_LABEL}
      loop
      shouldFilter={false}
    >
      <PaletteResults {...results} />
    </Command>
  </CommandDialog>
);

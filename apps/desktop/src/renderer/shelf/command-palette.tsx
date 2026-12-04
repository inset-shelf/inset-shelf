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

import { matchActions, matchItems, paletteActions } from "./palette";
import type { PaletteChoice, PaletteContext, PaletteGroup } from "./palette";
import { Excerpt } from "./toast-parts";

const SEARCH_LABEL = "Find an item or action";

/** Whether focus is going into the palette, which gives it back where it was: an edit there goes on. */
export const intoPalette = (next: EventTarget | null): boolean =>
  next instanceof Element && next.closest("[data-command-palette]") !== null;

/** The field and its results: mounted only while the palette shows, so a closed palette computes nothing and opens empty. */
const PaletteResults = ({
  context,
  home,
  now,
  onChoose,
}: {
  readonly context: PaletteContext;
  readonly now: Date;
  readonly home: string | null;
  readonly onChoose: (choice: PaletteChoice) => void;
}) => {
  const [query, setQuery] = useState("");

  const { draft, shelf, target } = paletteActions(context);
  const items = matchItems(context, query, now, home);

  const group = (found: PaletteGroup | null) =>
    found === null ? null : (
      <CommandGroup heading={found.heading}>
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
        {group(matchActions(target, query))}
        {group(matchActions(shelf, query))}
        {group(matchActions(draft, query))}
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
 * now. The shelf runs the choice once the palette has gone (`onClosed`), so
 * focus lands where the choice puts it, or back where it was.
 */
export const CommandPalette = ({
  onClosed,
  onOpenChange,
  open,
  ...results
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly context: PaletteContext;
  readonly now: Date;
  readonly home: string | null;
  readonly onChoose: (choice: PaletteChoice) => void;
  readonly onClosed: () => void;
}) => (
  <CommandDialog
    className="top-3"
    description="Find an item on the shelf or an action to run."
    onCloseAutoFocus={(event) => {
      event.preventDefault();
      onClosed();
    }}
    onOpenChange={onOpenChange}
    open={open}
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

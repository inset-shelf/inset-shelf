import {
  ArchiveIcon,
  Cancel01Icon,
  MoreHorizontalIcon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import { cn } from "@inset/ui/lib/utils";
import { CODE_EDITORS } from "@shared/code-editors";
import type { ArchiveCommand, ArchiveView } from "@shared/contracts";
import { entryName } from "@shared/entry";
import {
  archivedItems,
  archivedSectionName,
  archivedStates,
  filterArchivedItems,
  groupArchivedByDate,
  UNDO_MAX,
} from "@shared/shelf";
import type {
  ArchivedState,
  ArchiveWindowOp,
  ItemId,
  ShelfItem,
} from "@shared/shelf";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { RefObject } from "react";
import { toast } from "sonner";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Toaster } from "@/components/ui/sonner";
import { onMenusOpen } from "@/lib/menu-keys";
import { archiveBridge } from "@/shared/bridge";
import { isMac } from "@/shared/platform";
import { useExpiringState } from "@/shared/use-expiring-state";
import { useNow } from "@/shared/use-now";
import { usePushedView } from "@/shared/use-pushed-view";
import { WindowHeader, WindowTitle } from "@/shared/window-header";
import { ConfirmDialog } from "@/shelf/confirm-dialog";
import type { ConfirmRequest } from "@/shelf/confirm-dialog";
import { HomeFolder } from "@/shelf/item-row";
import { KnownEditors } from "@/shelf/known-editors";
import { NoMatches } from "@/shelf/search-bar";
import { Excerpt, UndoLine } from "@/shelf/toast-parts";
import { inTextContext, isTextField } from "@/shelf/use-shelf-keys";

import { ArchiveCard } from "./archive-card";
import type { MenuPoint } from "./archive-card";
import { archiveKeyAction } from "./archive-keys";

const api = archiveBridge();

onMenusOpen((open) => {
  api.menuOpen(open);
});

const COPIED_MS = 1400;
const NOTICE_MS = 1800;
const UNDO_VISIBLE_MS = 6000;

/** As on the shelf, the toasts sit inside the window's edge. */
const TOAST_OFFSET = { bottom: 8, left: 8, right: 8 };

let toastCounter = 0;

const nextToastId = (prefix: string): string => {
  toastCounter += 1;

  return `${prefix}-${toastCounter}`;
};

const load = async (): Promise<ArchiveView> => await api.getView();

const subscribe = (listener: (view: ArchiveView | null) => void) =>
  api.on("view", listener);

const apply = (op: ArchiveWindowOp): void => {
  api.apply(op);
};

const itemCount = (count: number): string =>
  count === 1 ? "1 item" : `${count} items`;

/** A card's words for a dialog: its first line, cut short. */
const quoted = (item: ShelfItem): string => {
  const [line = ""] = entryName(item).trim().split("\n");

  return line.length > 60 ? `${line.slice(0, 59).trimEnd()}…` : line;
};

const cardOf = (id: ItemId): HTMLElement | null =>
  document.querySelector<HTMLElement>(
    `[data-archive-item="${id}"] [data-archive-toggle]`
  );

/** Focuses a card once it has drawn, and scrolls it into view. */
const focusCard = (id: ItemId): void => {
  requestAnimationFrame(() => {
    const card = cardOf(id);

    card?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: "nearest" });
  });
};

/** The card that has the keyboard, if any. */
const focusedId = (ids: readonly ItemId[]): ItemId | null => {
  const card = document.activeElement?.closest<HTMLElement>(
    "[data-archive-item]"
  );

  return ids.find((id) => id === card?.dataset.archiveItem) ?? null;
};

type UndoEntry =
  | {
      readonly kind: "restore";
      /** What the item was in the archive, so Undo puts back its date and section. */
      readonly states: readonly ArchivedState[];
      readonly toastId: string;
    }
  | { readonly kind: "delete"; readonly id: ItemId; readonly toastId: string };

const undoEntry = (entry: UndoEntry): void => {
  if (entry.kind === "restore") {
    apply({ items: [...entry.states], type: "rearchive" });
  } else {
    apply({ id: entry.id, type: "undoRemove" });
  }

  toast.dismiss(entry.toastId);
};

interface OpenMenu extends MenuPoint {
  readonly id: ItemId;
  /** False while it fades out: it still knows its card, to hand the keyboard back. */
  readonly open: boolean;
}

const moreOf = (id: ItemId): HTMLElement | null =>
  document.querySelector<HTMLElement>(
    `[data-archive-item="${id}"] [data-archive-more]`
  );

const ItemMenu = ({
  menu,
  onClose,
  onCopy,
  onDelete,
  onRestore,
}: {
  readonly menu: OpenMenu | null;
  readonly onClose: () => void;
  readonly onRestore: (id: ItemId) => void;
  readonly onCopy: (id: ItemId) => void;
  readonly onDelete: (id: ItemId) => void;
}) => {
  const content = useRef<HTMLDivElement>(null);
  const shown = menu?.open === true;
  const id = menu?.id;

  // Opened again while it still fades out, the menu stays mounted, so Radix never moves the keyboard into it.
  useEffect(() => {
    const element = content.current;

    if (
      shown &&
      id !== undefined &&
      element !== null &&
      !element.contains(document.activeElement)
    ) {
      element.focus({ preventScroll: true });
    }
  }, [shown, id]);

  return (
    <DropdownMenu
      modal={false}
      onOpenChange={(open) => {
        if (!open) {
          // The keyboard is back on the card before main lets its shortcuts through again, unless Restore or Delete… has moved it on.
          const at = document.activeElement;

          if (
            menu !== null &&
            (at === document.body || at?.closest("[role=menu]") !== null)
          ) {
            moreOf(menu.id)?.focus({ preventScroll: true });
          }

          onClose();
        }
      }}
      open={shown}
    >
      <DropdownMenuTrigger asChild>
        <span
          aria-hidden="true"
          className="pointer-events-none fixed top-(--y) left-(--x) size-0"
          style={{ "--x": `${menu?.x ?? 0}px`, "--y": `${menu?.y ?? 0}px` }}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={menu?.align ?? "start"}
        ref={content}
        // Fading out, it takes no click or key.
        inert={!shown}
        onCloseAutoFocus={(event) => {
          event.preventDefault();

          // A click outside it may have left the keyboard nowhere.
          if (menu !== null && document.activeElement === document.body) {
            moreOf(menu.id)?.focus({ preventScroll: true });
          }
        }}
      >
        {menu === null ? null : (
          <>
            <DropdownMenuItem
              onSelect={() => {
                onRestore(menu.id);
              }}
            >
              Restore
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                onCopy(menu.id);
              }}
              shortcut="CommandOrControl+C"
            >
              Copy
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => {
                onDelete(menu.id);
              }}
              shortcut="Backspace"
              variant="destructive"
            >
              Delete…
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

const SearchField = ({
  inputRef,
  onChange,
  onLeave,
  query,
}: {
  readonly query: string;
  readonly onChange: (query: string) => void;
  /** ↓ moves from the field to the first card. */
  readonly onLeave: () => void;
  readonly inputRef: RefObject<HTMLInputElement | null>;
}) => (
  // On the light material the field's usual hairline vanishes, so it gets a page-white fill and an edge at 3:1.
  <InputGroup
    brand
    className="bg-background border-foreground/50 dark:border-foreground/35"
  >
    <InputGroupAddon>
      <HugeiconsIcon icon={Search01Icon} />
    </InputGroupAddon>
    <InputGroupInput
      aria-label="Search archive"
      onChange={(event) => {
        onChange(event.target.value);
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowDown") {
          event.preventDefault();
          onLeave();
        } else if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();

          if (query === "") {
            event.currentTarget.blur();
          } else {
            onChange("");
          }
        }
      }}
      placeholder="Search Archive"
      ref={inputRef}
      type="text"
      value={query}
    />
    {query === "" ? null : (
      <InputGroupAddon align="inline-end">
        <InputGroupButton
          aria-label="Clear Search"
          onClick={() => {
            onChange("");
            inputRef.current?.focus();
          }}
          size="icon-xs"
        >
          <HugeiconsIcon icon={Cancel01Icon} />
        </InputGroupButton>
      </InputGroupAddon>
    )}
  </InputGroup>
);

/** A day's heading, drawn like a section's on the shelf: a quiet name and a hairline. */
const DayHeader = ({ label }: { readonly label: string }) => (
  <h2 className="text-muted-foreground flex h-9 items-center gap-1.5 px-1.5 pt-1 text-xs font-medium">
    <span className="truncate">{label}</span>
    <span aria-hidden="true" className="bg-foreground/10 ml-1 h-px flex-1" />
  </h2>
);

const EmptyArchive = () => (
  <div className="flex flex-1 flex-col justify-center">
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <HugeiconsIcon icon={ArchiveIcon} />
        </EmptyMedia>
        <EmptyTitle>Nothing archived</EmptyTitle>
        <EmptyDescription>
          Archive an item on the shelf with{" "}
          <kbd className="font-sans font-medium">A</kbd>. It waits here.
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  </div>
);

const ArchiveWindow = ({ view }: { readonly view: ArchiveView }) => {
  const { doc, initialQuery } = view;
  const [query, setQuery] = useState("");
  const [handledQuerySeq, setHandledQuerySeq] = useState(0);
  const [openId, setOpenId] = useState<ItemId | null>(null);
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  const [copiedId, setCopiedId] = useExpiringState<ItemId>(COPIED_MS);
  const [confirming, setConfirming] = useState<ConfirmRequest | null>(null);
  const [undoStack, setUndoStack] = useState<readonly UndoEntry[]>([]);
  const searchRef = useRef<HTMLInputElement>(null);
  const now = useNow();

  if (initialQuery !== null && initialQuery.seq !== handledQuerySeq) {
    setHandledQuerySeq(initialQuery.seq);
    setQuery(initialQuery.query);
  }

  const total = archivedItems(doc).length;
  const shown = filterArchivedItems(doc, query, now, view.home ?? null);
  const groups = groupArchivedByDate(shown, now);
  const ids = shown.map((item) => item.id);

  const pushUndo = (entry: UndoEntry): void => {
    setUndoStack((current) => [...current, entry].slice(-UNDO_MAX));
  };

  const dropUndo = (toastId: string): void => {
    setUndoStack((current) =>
      current.filter((entry) => entry.toastId !== toastId)
    );
  };

  const runUndo = (entry: UndoEntry): void => {
    undoEntry(entry);
    dropUndo(entry.toastId);
  };

  /** The keyboard goes to the card after one that leaves, else the one before. */
  const focusAfterRemoval = (id: ItemId): void => {
    const at = ids.indexOf(id);
    const next = ids[at + 1] ?? ids[at - 1];

    if (openId === id) {
      setOpenId(null);
    }

    if (next !== undefined) {
      focusCard(next);
    }
  };

  const undoToast = (
    message: string,
    entry: UndoEntry,
    item: ShelfItem | undefined
  ): void => {
    pushUndo(entry);
    toast(
      item === undefined ? (
        message
      ) : (
        <UndoLine said={message}>
          <Excerpt item={item} />
        </UndoLine>
      ),
      {
        action: {
          label: "Undo",
          onClick: () => {
            runUndo(entry);
          },
        },
        duration: UNDO_VISIBLE_MS,
        id: entry.toastId,
        onAutoClose: () => {
          dropUndo(entry.toastId);
        },
      }
    );
  };

  const restore = (id: ItemId): void => {
    const states = archivedStates(doc, [id]);

    focusAfterRemoval(id);
    apply({ ids: [id], type: "unarchive" });
    undoToast(
      "Restored to shelf",
      { kind: "restore", states, toastId: nextToastId("archive-restore") },
      undefined
    );
  };

  const askToDelete = (id: ItemId): void => {
    const item = shown.find((each) => each.id === id);

    if (item === undefined) {
      return;
    }

    setConfirming({
      action: "Delete",
      description: `“${quoted(item)}” leaves the Archive, with any files it holds.`,
      run: () => {
        focusAfterRemoval(id);
        apply({ id, type: "remove" });
        undoToast(
          "Deleted",
          { id, kind: "delete", toastId: nextToastId("archive-delete") },
          item
        );
      },
      title: "Delete this item?",
    });
  };

  const copy = (id: ItemId): void => {
    void (async () => {
      const result = await api.copy(id);

      if (result.ok) {
        setCopiedId(id);
      } else if (!("superseded" in result)) {
        // A copy a newer one took the place of says nothing: the clipboard holds what was copied last.
        toast.error(result.message, { duration: NOTICE_MS });
      }
    })();
  };

  const emptyArchive = (): void => {
    setConfirming({
      action: "Empty Archive",
      description: `All ${itemCount(total)} in the archive and their files will be permanently deleted. This can’t be undone.`,
      run: () => {
        setOpenId(null);
        setUndoStack([]);
        apply({ type: "emptyArchive" });
        toast.success("Archive emptied", { duration: NOTICE_MS });
      },
      title: "Empty Archive?",
    });
  };

  /** The card ⌘C and ⌫ act on: the one with the keyboard, else the open one. */
  const target = (): ItemId | null =>
    focusedId(ids) ?? (openId !== null && ids.includes(openId) ? openId : null);

  const step = (offset: 1 | -1, from = target()): void => {
    const at = from === null ? -1 : ids.indexOf(from);

    const next =
      at === -1
        ? ids[offset === 1 ? 0 : ids.length - 1]
        : ids[Math.min(Math.max(at + offset, 0), ids.length - 1)];

    if (next === undefined) {
      return;
    }

    // While a card is open, the open card follows the keyboard.
    if (openId !== null) {
      setOpenId(next);
    }

    focusCard(next);
  };

  const onCommand = useEffectEvent((command: ArchiveCommand) => {
    switch (command.kind) {
      case "find": {
        searchRef.current?.focus();
        searchRef.current?.select();
        break;
      }

      case "copy": {
        const id = target();

        if (inTextContext()) {
          api.nativeEdit("copy");
        } else if (id !== null) {
          copy(id);
        }

        break;
      }

      case "undo": {
        const last = undoStack.at(-1);

        if (inTextContext()) {
          api.nativeEdit("undo");
        } else if (last !== undefined) {
          runUndo(last);
        }

        break;
      }

      default: {
        break;
      }
    }
  });

  useEffect(() => api.on("command", onCommand), []);

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const action = archiveKeyAction(
      {
        altGraph: event.getModifierState("AltGraph"),
        altKey: event.altKey,
        ctrlKey: event.ctrlKey,
        defaultPrevented: event.defaultPrevented,
        isComposing: event.isComposing,
        key: event.key,
        metaKey: event.metaKey,
        shiftKey: event.shiftKey,
      },
      {
        hasTarget: target() !== null,
        inOverlay:
          event.target instanceof Element &&
          event.target.closest("[role=menu], [role=alertdialog]") !== null,
        inTextContext: inTextContext(),
        inTextField: isTextField(event.target),
        isMac,
      }
    );

    if (action === null) {
      return;
    }

    // A letter is typed into the search field it moves focus to.
    if (action.kind === "search") {
      searchRef.current?.focus();

      return;
    }

    event.preventDefault();

    switch (action.kind) {
      case "command": {
        onCommand(action.command);
        break;
      }

      case "step": {
        step(action.offset);
        break;
      }

      case "delete": {
        const id = target();

        if (id !== null) {
          askToDelete(id);
        }

        break;
      }

      case "escape": {
        if (openId !== null) {
          focusCard(openId);
          setOpenId(null);
        } else if (query === "") {
          api.close();
        } else {
          setQuery("");
        }

        break;
      }

      default: {
        break;
      }
    }
  });

  useEffect(() => {
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const toggle = (id: ItemId): void => {
    setOpenId(openId === id ? null : id);
    focusCard(id);
  };

  return (
    <div
      className={cn(
        "archive-window text-foreground flex h-svh flex-col",
        !isMac && "bg-background"
      )}
    >
      <WindowHeader>
        <WindowTitle>Archive</WindowTitle>
        {total > 0 ? (
          <div className={cn("flex items-center", isMac && "ml-auto pr-3")}>
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button
                  aria-label="Archive options"
                  size="icon-sm"
                  variant="ghost"
                >
                  <HugeiconsIcon icon={MoreHorizontalIcon} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={emptyArchive} variant="destructive">
                  Empty Archive…
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ) : null}
      </WindowHeader>

      {total === 0 ? (
        <EmptyArchive />
      ) : (
        <>
          <div className="flex h-11 shrink-0 items-center px-2">
            <SearchField
              inputRef={searchRef}
              onChange={setQuery}
              onLeave={() => {
                step(1, null);
              }}
              query={query}
            />
          </div>
          <HomeFolder value={view.home ?? null}>
            <main className="shelf-list min-h-0 flex-1 overflow-x-hidden overflow-y-auto pb-2 pl-2">
              {groups.length === 0 ? (
                <NoMatches
                  onClear={() => {
                    setQuery("");
                    searchRef.current?.focus();
                  }}
                  query={query}
                />
              ) : null}
              {groups.map((group) => (
                <section
                  aria-label={group.label}
                  className="pb-1"
                  key={group.day ?? "unknown"}
                >
                  <DayHeader label={group.label} />
                  <ul className="flex flex-col gap-1.5">
                    {group.items.map((item) => (
                      <ArchiveCard
                        copied={copiedId === item.id}
                        item={item}
                        key={item.id}
                        now={now}
                        onMenu={(point) => {
                          setMenu({ ...point, id: item.id, open: true });
                        }}
                        onOpenLink={(url) => {
                          api.openLink({ id: item.id, url });
                        }}
                        onReopenWindow={(window) => {
                          api.reopenWindow({
                            id: item.id,
                            windowId: window.id,
                          });
                        }}
                        onRestore={() => {
                          restore(item.id);
                        }}
                        onToggle={() => {
                          toggle(item.id);
                        }}
                        open={openId === item.id}
                        sectionName={archivedSectionName(item, doc.sections)}
                      />
                    ))}
                  </ul>
                </section>
              ))}
            </main>
          </HomeFolder>
        </>
      )}

      <ItemMenu
        menu={menu}
        onClose={() => {
          setMenu((current) =>
            current === null ? null : { ...current, open: false }
          );
        }}
        onCopy={copy}
        onDelete={askToDelete}
        onRestore={restore}
      />
      <ConfirmDialog
        onClose={() => {
          setConfirming(null);
        }}
        request={confirming}
      />
      <Toaster
        mobileOffset={TOAST_OFFSET}
        offset={TOAST_OFFSET}
        position="bottom-center"
      />
    </div>
  );
};

export const ArchiveApp = () => {
  const view = usePushedView<ArchiveView | null>(load, subscribe, null);

  return view === null ? null : (
    <KnownEditors value={view.editors ?? CODE_EDITORS}>
      <ArchiveWindow view={view} />
    </KnownEditors>
  );
};

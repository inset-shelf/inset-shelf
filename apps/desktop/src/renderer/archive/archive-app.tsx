import {
  ArchiveIcon,
  ArrowDown01Icon,
  Cancel01Icon,
  File01Icon,
  MoreHorizontalIcon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import { cn } from "@inset/ui/lib/utils";
import type {
  ActionResult,
  ArchiveCommand,
  ArchiveView,
} from "@shared/contracts";
import { parseSearch } from "@shared/due";
import { insetUrl } from "@shared/inset-url";
import {
  archivedItems,
  archivedSectionName,
  archivedSectionNames,
  archivedStates,
  filterArchivedItems,
  groupArchivedByDate,
  idBatches,
  itemText,
  UNDO_MAX,
} from "@shared/shelf";
import type {
  ArchiveDateGroup,
  ArchivedState,
  ArchiveWindowOp,
  ItemId,
  ShelfItem,
} from "@shared/shelf";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { MouseEvent, ReactNode, RefObject } from "react";
import { toast } from "sonner";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { DueSuggestions, NoMatches, withDueFilter } from "@/shelf/search-bar";
import {
  rangePick,
  selectionAfterRemoval,
  stepSelection,
  togglePick,
} from "@/shelf/selection";
import { inTextContext, isTextField } from "@/shelf/use-shelf-keys";

import {
  ArchiveDetail,
  archiveExcerpt,
  ArchiveMultiSelect,
  TagDot,
} from "./archive-detail";
import {
  archiveKeyAction,
  resolveSelectedId,
  visiblePicks,
} from "./archive-keys";

const api = archiveBridge();

onMenusOpen((open) => {
  api.menuOpen(open);
});

const COPIED_MS = 1400;
const NOTICE_MS = 1800;
const UNDO_VISIBLE_MS = 6000;
const ALL_SECTIONS = "__all__";
const COLUMN = "mx-auto w-full max-w-[36rem] px-6 sm:px-8";

const ARCHIVE_TIME = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
});

let archiveUndoCounter = 0;

const nextArchiveToastId = (prefix: string): string => {
  archiveUndoCounter += 1;

  return `${prefix}-${archiveUndoCounter}`;
};

const load = async (): Promise<ArchiveView> => await api.getView();

const subscribe = (listener: (view: ArchiveView | null) => void) =>
  api.on("view", listener);

const apply = (op: ArchiveWindowOp): void => {
  api.apply(op);
};

const itemCount = (count: number): string =>
  count === 1 ? "1 item" : `${count} items`;

const revealItem = (id: ItemId, focus = false): void => {
  requestAnimationFrame(() => {
    const button = document.querySelector<HTMLButtonElement>(
      `[data-archive-item="${id}"] > button`
    );

    if (focus) {
      button?.focus({ preventScroll: true });
    }

    button?.scrollIntoView({ block: "nearest" });
  });
};

const runCopy = async (
  send: () => Promise<ActionResult>,
  onOk?: () => void
): Promise<void> => {
  const result = await send();

  if (result.ok) {
    onOk?.();
  } else {
    toast.error(result.message, { duration: NOTICE_MS });
  }
};

const copyArchiveList = (list: readonly ShelfItem[]): void => {
  if (list.length === 0) {
    return;
  }

  const listIds = list.map((item) => item.id);

  void runCopy(
    async () => await api.copyList(listIds),
    () => {
      toast.success(
        list.length === 1
          ? "Copied as a list"
          : `Copied ${list.length} items as a list`,
        { duration: NOTICE_MS }
      );
    }
  );
};

type ArchiveUndoEntry =
  | {
      readonly kind: "restore";
      /** What each item was in the archive, so Undo puts back its date and section. */
      readonly states: readonly ArchivedState[];
      readonly toastId: string;
    }
  | {
      readonly kind: "delete";
      readonly ids: readonly ItemId[];
      readonly toastId: string;
    };

/** Sends a restore's undo: in batches main accepts, with the items' archive details as they were. */
const rearchive = (states: readonly ArchivedState[]): void => {
  for (const batch of idBatches(states)) {
    apply({ items: batch, type: "rearchive" });
  }
};

interface ContextMenuState {
  readonly x: number;
  readonly y: number;
  readonly ids: readonly ItemId[];
}

const RowThumbnail = ({ item }: { readonly item: ShelfItem }) => {
  if (item.kind === "image") {
    return (
      <img
        alt=""
        className="bg-muted h-10 w-14 shrink-0 rounded-md object-cover"
        draggable={false}
        src={insetUrl.attachment(item.image.file)}
      />
    );
  }

  if (item.kind === "file") {
    return (
      <span className="bg-muted text-foreground/65 flex size-9 shrink-0 items-center justify-center rounded-md">
        <HugeiconsIcon icon={File01Icon} size={16} />
      </span>
    );
  }

  return null;
};

const ArchiveRow = ({
  detail,
  item,
  onContextMenu,
  onPick,
  onSelect,
  picked,
  sectionName,
}: {
  readonly detail: ReactNode;
  readonly item: ShelfItem;
  readonly sectionName: string;
  readonly picked: boolean;
  readonly onSelect: () => void;
  readonly onPick: (mode: "toggle" | "range") => void;
  readonly onContextMenu: (event: MouseEvent) => void;
}) => {
  const label = archiveExcerpt(item);
  const expanded = detail !== null;
  const date = new Date(item.archivedAt ?? "");
  const time = Number.isNaN(date.getTime()) ? null : ARCHIVE_TIME.format(date);

  return (
    <li
      className={cn(
        "relative rounded-lg border border-transparent",
        expanded &&
          "bg-muted/65 border-border grid grid-cols-[minmax(0,1fr)_auto]",
        picked &&
          !expanded &&
          "bg-primary/10 border-primary/25 dark:bg-primary/20"
      )}
      data-archive-item={item.id}
    >
      <button
        aria-controls={expanded ? `archive-detail-${item.id}` : undefined}
        aria-expanded={expanded}
        aria-label={item.done ? `${label} (checked)` : label}
        aria-pressed={picked || undefined}
        className={cn(
          "group focus-visible:ring-ring/60 relative flex w-full items-center gap-3 rounded-lg px-4 text-left outline-none select-none focus-visible:ring-2",
          expanded
            ? "col-start-1 row-start-1 h-11"
            : "hover:bg-foreground/[0.045] py-2.5"
        )}
        onClick={(event) => {
          const toggle = isMac ? event.metaKey : event.ctrlKey;

          if (event.shiftKey) {
            onPick("range");
          } else if (toggle) {
            onPick("toggle");
          } else {
            onSelect();
          }
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          onContextMenu(event);
        }}
        type="button"
      >
        <TagDot className="absolute top-3.5 left-0 h-4 w-0.5" item={item} />
        {expanded ? null : <RowThumbnail item={item} />}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          {expanded ? null : (
            <span
              className={cn(
                "line-clamp-2 text-sm leading-snug font-medium break-words",
                item.done && "text-foreground/70 line-through"
              )}
              data-archive-title
            >
              {label}
            </span>
          )}
          <span
            className="text-foreground/65 truncate text-xs"
            data-archive-section
          >
            {sectionName}
          </span>
        </span>
        {time === null ? null : (
          <time
            className="text-foreground/65 shrink-0 text-xs tabular-nums"
            dateTime={item.archivedAt}
          >
            {time}
          </time>
        )}
        <HugeiconsIcon
          aria-hidden="true"
          className={cn(
            "text-foreground/55 shrink-0",
            expanded
              ? "rotate-180"
              : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
          )}
          icon={ArrowDown01Icon}
          size={14}
        />
      </button>
      {detail}
    </li>
  );
};

const ArchiveSearchHeader = ({
  activeSectionFilter,
  onClearSection,
  onQueryChange,
  onSectionChange,
  query,
  searchRef,
  sections,
}: {
  readonly query: string;
  readonly onQueryChange: (value: string) => void;
  readonly searchRef: RefObject<HTMLInputElement | null>;
  readonly sections: readonly string[];
  readonly activeSectionFilter: string | null;
  readonly onSectionChange: (section: string | null) => void;
  readonly onClearSection: () => void;
}) => (
  <div className={cn(COLUMN, "flex items-center gap-2 pt-3 pb-3")}>
    <div className="min-w-0 flex-1">
      <InputGroup brand>
        <InputGroupAddon>
          <HugeiconsIcon icon={Search01Icon} />
        </InputGroupAddon>
        <InputGroupInput
          aria-label="Search archive"
          onChange={(event) => {
            onQueryChange(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();

              if (query === "") {
                event.currentTarget.blur();
              } else {
                onQueryChange("");
              }
            }
          }}
          placeholder="Search Archive"
          ref={searchRef}
          type="text"
          value={query}
        />
        {query === "" ? null : (
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              aria-label="Clear Search"
              onClick={() => {
                onQueryChange("");
                searchRef.current?.focus();
              }}
              size="icon-xs"
            >
              <HugeiconsIcon icon={Cancel01Icon} />
            </InputGroupButton>
          </InputGroupAddon>
        )}
      </InputGroup>
    </div>
    {sections.length > 1 ? (
      <Select
        onValueChange={(value) => {
          onSectionChange(value === ALL_SECTIONS ? null : value);
          onClearSection();
        }}
        value={activeSectionFilter ?? ALL_SECTIONS}
      >
        <SelectTrigger
          aria-label="Filter by section"
          className="h-8 max-w-[40%] shrink-0 text-xs"
        >
          <SelectValue placeholder="All sections" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL_SECTIONS}>All sections</SelectItem>
          {sections.map((name) => (
            <SelectItem key={name} value={name}>
              {name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    ) : null}
  </div>
);

const ArchiveLog = ({
  activeSectionFilter,
  groups,
  onClear,
  onDueChoose,
  query,
  renderRow,
}: {
  readonly activeSectionFilter: string | null;
  readonly groups: readonly ArchiveDateGroup[];
  readonly onClear: () => void;
  readonly onDueChoose: (filter: Parameters<typeof withDueFilter>[1]) => void;
  readonly query: string;
  readonly renderRow: (item: ShelfItem) => ReactNode;
}) => {
  const hasFilter = query.trim() !== "" || activeSectionFilter !== null;

  const noResults =
    groups.length === 0 && parseSearch(query).pendingDue === null && hasFilter;

  return (
    <main className="min-h-0 flex-1 [scrollbar-gutter:stable_both-edges] overflow-y-auto">
      <div className={cn(COLUMN, "flex flex-col gap-5 pt-5 pb-8")}>
        <DueSuggestions onChoose={onDueChoose} query={query} />
        {noResults ? (
          <NoMatches
            onClear={onClear}
            query={query.trim() === "" ? (activeSectionFilter ?? "") : query}
          />
        ) : null}
        {groups.map((group) => (
          <section aria-label={group.label} key={group.day ?? "unknown"}>
            <h2 className="text-foreground/70 border-b pb-2 pl-4 text-xs font-semibold">
              {group.label}
            </h2>
            <ul className="mt-1 flex flex-col gap-0.5">
              {group.items.map(renderRow)}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
};

interface ArchiveKeyContext {
  readonly onCommand: (command: ArchiveCommand) => void;
  readonly hasPicked: boolean;
  readonly clearPicked: () => void;
  readonly step: (offset: 1 | -1) => void;
  readonly activeTargets: () => readonly ItemId[];
  readonly restoreItems: (ids: readonly ItemId[]) => void;
  readonly deleteItems: (ids: readonly ItemId[]) => void;
}

const handleArchiveKeyDown = (
  event: KeyboardEvent,
  ctx: ArchiveKeyContext
): void => {
  const targets = ctx.activeTargets();

  const inOverlay =
    event.target instanceof Element &&
    event.target.closest("[role=menu], [role=alertdialog]") !== null;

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
      hasPicked: ctx.hasPicked,
      hasTargets: targets.length > 0,
      inOverlay,
      inTextContext: inTextContext(),
      inTextField: isTextField(event.target),
      isMac,
    }
  );

  if (action === null) {
    return;
  }

  event.preventDefault();

  switch (action.kind) {
    case "command": {
      ctx.onCommand(action.command);
      break;
    }

    case "clearPicked": {
      ctx.clearPicked();
      break;
    }

    case "close": {
      api.close();
      break;
    }

    case "step": {
      ctx.step(action.offset);
      break;
    }

    case "restore": {
      ctx.restoreItems(targets);
      break;
    }

    case "delete": {
      ctx.deleteItems(targets);
      break;
    }

    default: {
      break;
    }
  }
};

const EmptyArchiveState = () => (
  <main className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 pb-8 text-center">
    <span className="bg-muted text-foreground/65 flex size-12 items-center justify-center rounded-xl">
      <HugeiconsIcon aria-hidden="true" icon={ArchiveIcon} size={23} />
    </span>
    <h2 className="text-base font-semibold">No archived notes</h2>
    <p className="text-foreground/65 max-w-72 text-sm leading-relaxed">
      Press <kbd className="font-sans font-medium">A</kbd> on a shelf item to
      archive it.
    </p>
  </main>
);

const ArchiveContextMenu = ({
  contextMenu,
  menuItems,
  onClose,
  onCopy,
  onCopyList,
  onDelete,
  onRestore,
}: {
  readonly contextMenu: ContextMenuState | null;
  readonly menuItems: readonly ShelfItem[];
  readonly onClose: () => void;
  readonly onRestore: (ids: readonly ItemId[]) => void;
  readonly onCopy: (id: ItemId) => void;
  readonly onCopyList: (items: readonly ShelfItem[]) => void;
  readonly onDelete: (ids: readonly ItemId[]) => void;
}) => {
  const [single] = menuItems;
  const many = menuItems.length > 1;

  return (
    <DropdownMenu
      modal={false}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      open={contextMenu !== null && menuItems.length > 0}
    >
      <DropdownMenuTrigger asChild>
        <span
          aria-hidden="true"
          className="pointer-events-none fixed top-(--y) left-(--x) size-0"
          style={{
            "--x": `${contextMenu?.x ?? 0}px`,
            "--y": `${contextMenu?.y ?? 0}px`,
          }}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem
          onSelect={() => {
            if (contextMenu !== null) {
              onRestore(contextMenu.ids);
            }
          }}
          shortcut="A"
        >
          {many ? `Restore ${menuItems.length} Items` : "Restore"}
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => {
            if (!many && single !== undefined) {
              onCopy(single.id);
            } else {
              onCopyList(menuItems);
            }
          }}
          shortcut="CommandOrControl+C"
        >
          {many ? "Copy as List" : "Copy"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => {
            if (contextMenu !== null) {
              onDelete(contextMenu.ids);
            }
          }}
          shortcut="Backspace"
          variant="destructive"
        >
          {many ? `Delete ${menuItems.length} Items` : "Delete"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

const ArchiveWorkspace = ({ view }: { readonly view: ArchiveView }) => {
  const { doc, initialQuery } = view;
  const [query, setQuery] = useState("");
  const [sectionFilter, setSectionFilter] = useState<string | null>(null);
  const [handledQuerySeq, setHandledQuerySeq] = useState(0);

  const [selection, setSelection] = useState<{
    readonly id: ItemId;
    readonly expanded: boolean;
  } | null>(null);

  const [picked, setPicked] = useState<readonly ItemId[]>([]);
  const [anchorId, setAnchorId] = useState<ItemId | null>(null);
  const [copiedId, setCopiedId] = useExpiringState<ItemId>(COPIED_MS);
  const [confirming, setConfirming] = useState<ConfirmRequest | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [undoStack, setUndoStack] = useState<readonly ArchiveUndoEntry[]>([]);
  const searchRef = useRef<HTMLInputElement>(null);
  const now = useNow();

  if (initialQuery !== null && initialQuery.seq !== handledQuerySeq) {
    setHandledQuerySeq(initialQuery.seq);
    setQuery(initialQuery.query);
    setSectionFilter(null);
    setPicked([]);
  }

  const allArchived = archivedItems(doc);
  const sections = archivedSectionNames(doc);

  const activeSectionFilter =
    sectionFilter !== null && sections.includes(sectionFilter)
      ? sectionFilter
      : null;

  const filtered = filterArchivedItems(doc, query, activeSectionFilter, now);
  const groups = groupArchivedByDate(filtered, now);
  const ids = filtered.map((item) => item.id);
  // Only the picks the list shows: an action never reaches a note the search or section filter hides.
  const shownPicks = visiblePicks(picked, ids);

  const effectiveSelectedId = resolveSelectedId(
    shownPicks,
    selection?.id ?? null,
    ids
  );

  const targetId =
    shownPicks.length === 0 ? selection?.id : effectiveSelectedId;

  const selected = filtered.find((item) => item.id === targetId);
  const pickedItems = filtered.filter((item) => shownPicks.includes(item.id));

  const expanded =
    shownPicks.length === 1 || selection?.expanded === true
      ? selected
      : undefined;

  const copyItem = (id: ItemId): void => {
    void runCopy(
      async () => await api.copy(id),
      () => {
        setCopiedId(id);
      }
    );
  };

  const copyDetailsOf = (id: ItemId): void => {
    void runCopy(
      async () => await api.copyDetails(id),
      () => {
        setCopiedId(id);
        toast.success("Copied with details", { duration: NOTICE_MS });
      }
    );
  };

  const copyWithLinkOf = (id: ItemId): void => {
    void runCopy(
      async () => await api.copyWithLink(id),
      () => {
        setCopiedId(id);
      }
    );
  };

  const dropUndo = (toastId: string): void => {
    setUndoStack((current) =>
      current.filter((entry) => entry.toastId !== toastId)
    );
  };

  const selectAfterRemoval = (list: readonly ItemId[]): void => {
    const next = selectionAfterRemoval(ids, list);

    setPicked([]);
    setSelection(next === null ? null : { expanded: true, id: next });
    setAnchorId(next);

    if (next !== null) {
      revealItem(next, true);
    }
  };

  const restoreItems = (list: readonly ItemId[]): void => {
    if (list.length === 0) {
      return;
    }

    const states = archivedStates(doc, list);
    selectAfterRemoval(list);

    for (const batch of idBatches(list)) {
      apply({ ids: batch, type: "unarchive" });
    }

    const toastId = nextArchiveToastId("archive-restore");

    setUndoStack((current) =>
      [...current, { kind: "restore" as const, states, toastId }].slice(
        -UNDO_MAX
      )
    );

    toast(
      list.length === 1
        ? "Restored to shelf"
        : `Restored ${itemCount(list.length)}`,
      {
        action: {
          label: "Undo",
          onClick: () => {
            rearchive(states);
            dropUndo(toastId);
            toast.dismiss(toastId);
          },
        },
        duration: UNDO_VISIBLE_MS,
        id: toastId,
        onAutoClose: () => {
          dropUndo(toastId);
        },
      }
    );
  };

  const deleteItems = (list: readonly ItemId[]): void => {
    if (list.length === 0) {
      return;
    }

    const run = (): void => {
      selectAfterRemoval(list);

      for (const id of list) {
        apply({ id, type: "remove" });
      }

      if (list.length > UNDO_MAX) {
        toast.success(`Deleted ${itemCount(list.length)}`, {
          duration: NOTICE_MS,
        });

        return;
      }

      const toastId = nextArchiveToastId("archive-delete");

      setUndoStack((current) =>
        [...current, { ids: list, kind: "delete" as const, toastId }].slice(
          -UNDO_MAX
        )
      );

      const single =
        list.length === 1
          ? filtered.find((item) => item.id === list[0])
          : undefined;

      toast(
        list.length === 1 ? "Deleted" : `Deleted ${itemCount(list.length)}`,
        {
          action: {
            label: "Undo",
            onClick: () => {
              for (const id of list) {
                apply({ id, type: "undoRemove" });
              }

              dropUndo(toastId);
              toast.dismiss(toastId);
            },
          },
          description:
            single === undefined ? undefined : (
              <span className="line-clamp-1 break-words">
                {itemText(single)}
              </span>
            ),
          duration: UNDO_VISIBLE_MS,
          id: toastId,
          onAutoClose: () => {
            dropUndo(toastId);
          },
        }
      );
    };

    if (list.length <= UNDO_MAX) {
      run();

      return;
    }

    setConfirming({
      action: "Delete",
      description: `${itemCount(list.length)} will be permanently deleted. This can’t be undone.`,
      run,
      title: `Delete ${list.length} archived items?`,
    });
  };

  const emptyArchive = (): void => {
    if (allArchived.length === 0) {
      return;
    }

    setConfirming({
      action: "Empty Archive",
      description: `All ${itemCount(allArchived.length)} in the archive and their files will be permanently deleted. This can’t be undone.`,
      run: () => {
        setPicked([]);
        setSelection(null);
        setUndoStack([]);
        apply({ type: "emptyArchive" });
        toast.success("Archive emptied", { duration: NOTICE_MS });
      },
      title: "Empty Archive?",
    });
  };

  const undo = (): void => {
    const last = undoStack.at(-1);

    if (last === undefined) {
      return;
    }

    if (last.kind === "restore") {
      rearchive(last.states);
    } else {
      for (const id of last.ids) {
        apply({ id, type: "undoRemove" });
      }
    }

    dropUndo(last.toastId);
    toast.dismiss(last.toastId);
  };

  const pick = (id: ItemId, mode: "toggle" | "range"): void => {
    if (mode === "range") {
      setPicked(rangePick(ids, anchorId ?? effectiveSelectedId, id));
    } else {
      setPicked(togglePick(ids, shownPicks, selected?.id ?? null, id));
      setAnchorId(id);
    }
  };

  /** The Edit menu's copies, on the picked items or else the selected one. */
  const copyCommand = (
    kind: "copy" | "copyDetails" | "copyWithLink" | "copyList"
  ): void => {
    const several = pickedItems.length > 1;

    if (kind === "copy" && inTextContext()) {
      api.nativeEdit("copy");
    } else if (kind === "copyDetails" || kind === "copyWithLink") {
      // One note's details or link, as on the shelf: nothing with several picked.
      if (several || selected === undefined) {
        return;
      }

      if (kind === "copyDetails") {
        copyDetailsOf(selected.id);
      } else {
        copyWithLinkOf(selected.id);
      }
    } else if (several) {
      // Copy and Copy as List with several picked copy them as a list.
      copyArchiveList(pickedItems);
    } else if (selected === undefined) {
      // Nothing to copy.
    } else if (kind === "copyList") {
      copyArchiveList([selected]);
    } else {
      copyItem(selected.id);
    }
  };

  const onCommand = useEffectEvent((command: ArchiveCommand) => {
    switch (command.kind) {
      case "find": {
        searchRef.current?.focus();
        searchRef.current?.select();
        break;
      }

      case "copy":
      case "copyDetails":
      case "copyWithLink":
      case "copyList": {
        copyCommand(command.kind);
        break;
      }

      case "selectAll": {
        if (inTextContext()) {
          api.nativeEdit("selectAll");
        } else if (ids.length > 0) {
          setPicked(ids);
        }

        break;
      }

      case "undo": {
        if (inTextContext()) {
          api.nativeEdit("undo");
        } else {
          undo();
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
    handleArchiveKeyDown(event, {
      activeTargets: () => {
        if (pickedItems.length > 1) {
          return pickedItems.map((item) => item.id);
        }

        return selected === undefined ? [] : [selected.id];
      },
      clearPicked: () => {
        setPicked([]);
      },
      deleteItems,
      hasPicked: picked.length > 0,
      onCommand,
      restoreItems,
      step: (offset) => {
        setPicked([]);

        const next =
          expanded === undefined && effectiveSelectedId !== null
            ? effectiveSelectedId
            : stepSelection(ids, effectiveSelectedId, offset);

        if (next !== null) {
          setSelection({ expanded: true, id: next });
          setAnchorId(next);
          revealItem(next, true);
        }
      },
    });
  });

  useEffect(() => {
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const menuItems =
    contextMenu === null
      ? []
      : filtered.filter((item) => contextMenu.ids.includes(item.id));

  const detail =
    expanded === undefined ? null : (
      <ArchiveDetail
        copied={copiedId === expanded.id}
        item={expanded}
        now={now}
        onCopy={() => {
          copyItem(expanded.id);
        }}
        onCopyDetails={() => {
          copyDetailsOf(expanded.id);
        }}
        onCopySource={() => {
          void runCopy(
            async () => await api.copySource(expanded.id),
            () => {
              setCopiedId(expanded.id);
              toast.success("Copied source", { duration: NOTICE_MS });
            }
          );
        }}
        onCopyWithLink={() => {
          copyWithLinkOf(expanded.id);
        }}
        onDelete={() => {
          deleteItems([expanded.id]);
        }}
        onDragOut={() => {
          api.startDrag(expanded.id);
        }}
        onOpenLink={(url) => {
          api.openLink({ id: expanded.id, url });
        }}
        onReopenWindow={(window) => {
          api.reopenWindow({ id: expanded.id, windowId: window.id });
        }}
        onRestore={() => {
          restoreItems([expanded.id]);
        }}
      />
    );

  const renderRow = (item: ShelfItem) => (
    <ArchiveRow
      detail={expanded?.id === item.id ? detail : null}
      item={item}
      key={item.id}
      onContextMenu={(event) => {
        const several = shownPicks.length > 1 && shownPicks.includes(item.id);

        if (!several) {
          setPicked([]);
          setSelection({ expanded: true, id: item.id });
          setAnchorId(item.id);
        }

        setContextMenu({
          ids: several ? shownPicks : [item.id],
          x: event.clientX,
          y: event.clientY,
        });
      }}
      onPick={(mode) => {
        pick(item.id, mode);
      }}
      onSelect={() => {
        setPicked([]);
        setSelection({
          expanded: expanded?.id !== item.id,
          id: item.id,
        });
        setAnchorId(item.id);
        revealItem(item.id);
      }}
      picked={shownPicks.includes(item.id)}
      sectionName={archivedSectionName(item, doc.sections)}
    />
  );

  return (
    <div
      className={cn(
        "text-foreground flex h-svh flex-col",
        !isMac && "bg-background"
      )}
    >
      <WindowHeader>
        <WindowTitle>Archive</WindowTitle>
        {allArchived.length > 0 ? (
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
                  Empty Archive
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ) : null}
      </WindowHeader>

      <div className="bg-background flex min-h-0 flex-1 flex-col">
        {allArchived.length === 0 ? (
          <EmptyArchiveState />
        ) : (
          <>
            <div className="border-b">
              <ArchiveSearchHeader
                activeSectionFilter={activeSectionFilter}
                onClearSection={() => {
                  setPicked([]);
                }}
                onQueryChange={setQuery}
                onSectionChange={setSectionFilter}
                query={query}
                searchRef={searchRef}
                sections={sections}
              />
              {pickedItems.length > 1 ? (
                <div className={COLUMN}>
                  <ArchiveMultiSelect
                    count={pickedItems.length}
                    onCopyList={() => {
                      copyArchiveList(pickedItems);
                    }}
                    onDelete={() => {
                      deleteItems(shownPicks);
                    }}
                    onRestore={() => {
                      restoreItems(shownPicks);
                    }}
                  />
                </div>
              ) : null}
            </div>

            <ArchiveLog
              activeSectionFilter={activeSectionFilter}
              groups={groups}
              onClear={() => {
                setQuery("");
                setSectionFilter(null);
                setPicked([]);
                searchRef.current?.focus();
              }}
              onDueChoose={(filter) => {
                setQuery(withDueFilter(query, filter));
                searchRef.current?.focus();
              }}
              query={query}
              renderRow={renderRow}
            />
          </>
        )}
      </div>

      <ArchiveContextMenu
        contextMenu={contextMenu}
        menuItems={menuItems}
        onClose={() => {
          setContextMenu(null);
        }}
        onCopy={copyItem}
        onCopyList={copyArchiveList}
        onDelete={deleteItems}
        onRestore={restoreItems}
      />

      <ConfirmDialog
        onClose={() => {
          setConfirming(null);
        }}
        request={confirming}
      />
      <Toaster
        offset={{ bottom: 12, left: 12, right: 12 }}
        position="bottom-center"
      />
    </div>
  );
};

export const ArchiveApp = () => {
  const view = usePushedView<ArchiveView | null>(load, subscribe, null);

  return view === null ? null : <ArchiveWorkspace view={view} />;
};

import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Copy01Icon,
  Delete02Icon,
  File01Icon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@inset/ui/components/button";
import { cn } from "@inset/ui/lib/utils";
import { COLOR_HEX } from "@shared/colors";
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
  Section,
  ShelfItem,
} from "@shared/shelf";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { MouseEvent, RefObject } from "react";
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
import { whenText } from "@/shelf/format";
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

const revealItem = (id: ItemId): void => {
  requestAnimationFrame(() => {
    document
      .querySelector(`[data-archive-item="${id}"]`)
      ?.scrollIntoView({ block: "nearest" });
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

const RowThumbnail = ({
  item,
  label,
}: {
  readonly item: ShelfItem;
  readonly label: string;
}) => {
  if (item.kind === "image") {
    return (
      <img
        alt={label}
        className="bg-muted mt-0.5 size-9 shrink-0 rounded object-cover"
        draggable={false}
        src={insetUrl.attachment(item.image.file)}
      />
    );
  }

  if (item.kind === "file") {
    return (
      <span className="bg-muted text-muted-foreground mt-0.5 flex size-9 shrink-0 items-center justify-center rounded">
        <HugeiconsIcon icon={File01Icon} size={16} />
      </span>
    );
  }

  return null;
};

const ArchiveRow = ({
  item,
  onContextMenu,
  onPick,
  onSelect,
  picked,
  sectionName,
  selected,
}: {
  readonly item: ShelfItem;
  readonly sectionName: string;
  readonly selected: boolean;
  readonly picked: boolean;
  readonly onSelect: () => void;
  readonly onPick: (mode: "toggle" | "range") => void;
  readonly onContextMenu: (event: MouseEvent) => void;
}) => {
  const label = archiveExcerpt(item);

  return (
    <li data-archive-item={item.id}>
      <button
        aria-current={selected ? "true" : undefined}
        className={cn(
          "focus-visible:ring-ring/50 relative flex w-full items-start gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors outline-none focus-visible:ring-2",
          selected || picked
            ? "border-foreground/20 bg-foreground/[0.06]"
            : "hover:bg-foreground/[0.04] border-transparent"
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
        {item.color === null ? null : (
          <span
            aria-hidden="true"
            className="mt-1.5 size-2 shrink-0 rounded-full bg-(--swatch)"
            style={{ "--swatch": COLOR_HEX[item.color] }}
          />
        )}
        <RowThumbnail item={item} label={label} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span
            className={cn(
              "line-clamp-2 text-sm leading-snug break-words",
              item.done && "text-muted-foreground line-through"
            )}
          >
            {label}
          </span>
          <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
            <span className="bg-foreground/[0.06] max-w-28 truncate rounded px-1.5 py-0.5 text-xs font-medium">
              {sectionName}
            </span>
            {item.done ? (
              <HugeiconsIcon
                aria-label="Checked"
                className="shrink-0"
                icon={CheckmarkCircle02Icon}
                size={12}
              />
            ) : null}
            {item.archivedAt === undefined ? null : (
              <span className="ml-auto shrink-0 truncate">
                {whenText(item.archivedAt)}
              </span>
            )}
          </span>
        </div>
      </button>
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
  <div className="flex shrink-0 items-center gap-2 border-b px-3 py-2">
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
          placeholder="Search archive or due:today"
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
          className="h-8 w-40 shrink-0 text-xs"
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

const ArchiveListPane = ({
  activeSectionFilter,
  effectiveSelectedId,
  filtering,
  groups,
  onClearFilters,
  onContextMenu,
  onPick,
  onQueryChange,
  onSelect,
  picked,
  query,
  sections,
}: {
  readonly query: string;
  readonly activeSectionFilter: string | null;
  readonly filtering: boolean;
  readonly groups: readonly ArchiveDateGroup[];
  readonly sections: readonly Section[];
  readonly effectiveSelectedId: ItemId | null;
  readonly picked: readonly ItemId[];
  readonly onQueryChange: (next: string) => void;
  readonly onClearFilters: () => void;
  readonly onSelect: (id: ItemId) => void;
  readonly onPick: (id: ItemId, mode: "toggle" | "range") => void;
  readonly onContextMenu: (item: ShelfItem, event: MouseEvent) => void;
}) => {
  const showNoMatches =
    groups.length === 0 && parseSearch(query).pendingDue === null && filtering;

  return (
    <div className="shelf-list flex w-72 shrink-0 flex-col overflow-y-auto border-r px-2 py-2 sm:w-80">
      <DueSuggestions
        onChoose={(filter) => {
          onQueryChange(withDueFilter(query, filter));
        }}
        query={query}
      />
      {showNoMatches ? (
        <NoMatches
          onClear={onClearFilters}
          query={query.trim() === "" ? (activeSectionFilter ?? "") : query}
        />
      ) : (
        <div className="flex flex-col gap-3">
          {groups.map((group) => (
            <section aria-label={group.label} key={group.bucket}>
              <h2 className="text-muted-foreground px-2 pb-1 text-xs font-medium">
                {group.label}
              </h2>
              <ul className="flex flex-col gap-0.5">
                {group.items.map((item) => (
                  <ArchiveRow
                    item={item}
                    key={item.id}
                    onContextMenu={(event) => {
                      onContextMenu(item, event);
                    }}
                    onPick={(mode) => {
                      onPick(item.id, mode);
                    }}
                    onSelect={() => {
                      onSelect(item.id);
                    }}
                    picked={picked.includes(item.id)}
                    sectionName={archivedSectionName(item, sections)}
                    selected={effectiveSelectedId === item.id}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};

const ArchiveInspectorPane = ({
  copiedId,
  now,
  onCopy,
  onCopyDetails,
  onCopyList,
  onCopySource,
  onCopyWithLink,
  onDelete,
  onRestore,
  pickedItems,
  sections,
  selected,
}: {
  readonly pickedItems: readonly ShelfItem[];
  readonly selected: ShelfItem | undefined;
  readonly sections: readonly Section[];
  readonly copiedId: ItemId | null;
  readonly now: Date;
  readonly onCopy: (id: ItemId) => void;
  readonly onCopyDetails: (id: ItemId) => void;
  readonly onCopyWithLink: (id: ItemId) => void;
  readonly onCopySource: (id: ItemId) => void;
  readonly onCopyList: (items: readonly ShelfItem[]) => void;
  readonly onRestore: (ids: readonly ItemId[]) => void;
  readonly onDelete: (ids: readonly ItemId[]) => void;
}) => {
  if (pickedItems.length > 1) {
    return (
      <ArchiveMultiSelect
        count={pickedItems.length}
        onCopyList={() => {
          onCopyList(pickedItems);
        }}
        onDelete={() => {
          onDelete(pickedItems.map((item) => item.id));
        }}
        onRestore={() => {
          onRestore(pickedItems.map((item) => item.id));
        }}
      />
    );
  }

  if (selected === undefined) {
    return (
      <div className="text-muted-foreground flex flex-1 items-center justify-center p-6 text-xs">
        Select an archived item to inspect it
      </div>
    );
  }

  return (
    <ArchiveDetail
      copied={copiedId === selected.id}
      item={selected}
      key={selected.id}
      now={now}
      onCopy={() => {
        onCopy(selected.id);
      }}
      onCopyDetails={() => {
        onCopyDetails(selected.id);
      }}
      onCopySource={() => {
        onCopySource(selected.id);
      }}
      onCopyWithLink={() => {
        onCopyWithLink(selected.id);
      }}
      onDelete={() => {
        onDelete([selected.id]);
      }}
      onDragOut={() => {
        api.startDrag(selected.id);
      }}
      onOpenLink={(url) => {
        api.openLink({ id: selected.id, url });
      }}
      onReopenWindow={(window) => {
        api.reopenWindow({ id: selected.id, windowId: window.id });
      }}
      onRestore={() => {
        onRestore([selected.id]);
      }}
      sectionName={archivedSectionName(selected, sections)}
    />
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
  <div className="flex flex-1 flex-col items-center justify-center gap-2.5 px-6 text-center">
    <HugeiconsIcon
      className="text-muted-foreground/60"
      icon={ArchiveIcon}
      size={28}
    />
    <p className="text-sm font-medium">No archived notes</p>
    <p className="text-muted-foreground max-w-72 text-xs leading-relaxed">
      Press <kbd className="font-sans font-medium">A</kbd> on any note on the
      shelf, or archive checked items from a section menu to keep them here.
    </p>
  </div>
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
          <HugeiconsIcon icon={ArchiveRestoreIcon} />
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
          <HugeiconsIcon icon={Copy01Icon} />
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
          <HugeiconsIcon icon={Delete02Icon} />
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
  const [selectedId, setSelectedId] = useState<ItemId | null>(null);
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
  const effectiveSelectedId = resolveSelectedId(shownPicks, selectedId, ids);
  const selected = filtered.find((item) => item.id === effectiveSelectedId);
  const pickedItems = filtered.filter((item) => picked.includes(item.id));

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

  const restoreItems = (list: readonly ItemId[]): void => {
    if (list.length === 0) {
      return;
    }

    const states = archivedStates(doc, list);

    setPicked([]);
    setSelectedId(selectionAfterRemoval(ids, list));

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
      setPicked([]);
      setSelectedId(selectionAfterRemoval(ids, list));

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
        setSelectedId(null);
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
      setPicked(togglePick(ids, picked, effectiveSelectedId, id));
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
        const next = stepSelection(ids, effectiveSelectedId, offset);

        if (next !== null) {
          setSelectedId(next);
          setAnchorId(next);
          revealItem(next);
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

  return (
    <div
      className={cn(
        "text-foreground flex h-svh flex-col",
        !isMac && "bg-background"
      )}
    >
      <WindowHeader>
        <WindowTitle>
          Archive
          {allArchived.length > 0 ? (
            <span className="text-muted-foreground ml-1.5 font-normal tabular-nums">
              {allArchived.length}
            </span>
          ) : null}
        </WindowTitle>
        {allArchived.length > 0 ? (
          <div className={cn("flex items-center", isMac && "ml-auto pr-3")}>
            <Button onClick={emptyArchive} size="xs" variant="quiet">
              Empty Archive
            </Button>
          </div>
        ) : null}
      </WindowHeader>

      {allArchived.length === 0 ? (
        <EmptyArchiveState />
      ) : (
        <>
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
          <div className="flex min-h-0 flex-1">
            <ArchiveListPane
              activeSectionFilter={activeSectionFilter}
              effectiveSelectedId={effectiveSelectedId}
              filtering={query.trim() !== "" || activeSectionFilter !== null}
              groups={groups}
              onClearFilters={() => {
                setQuery("");
                setSectionFilter(null);
                searchRef.current?.focus();
              }}
              onContextMenu={(item, event) => {
                const several =
                  shownPicks.length > 1 && shownPicks.includes(item.id);

                if (!several) {
                  setPicked([]);
                  setSelectedId(item.id);
                  setAnchorId(item.id);
                }

                setContextMenu({
                  ids: several ? shownPicks : [item.id],
                  x: event.clientX,
                  y: event.clientY,
                });
              }}
              onPick={pick}
              onQueryChange={(next) => {
                setQuery(next);
                searchRef.current?.focus();
              }}
              onSelect={(id) => {
                setPicked([]);
                setSelectedId(id);
                setAnchorId(id);
              }}
              picked={picked}
              query={query}
              sections={doc.sections}
            />
            <main className="flex min-h-0 min-w-0 flex-1 flex-col">
              <ArchiveInspectorPane
                copiedId={copiedId}
                now={now}
                onCopy={copyItem}
                onCopyDetails={copyDetailsOf}
                onCopyList={copyArchiveList}
                onCopySource={(id) => {
                  void runCopy(
                    async () => await api.copySource(id),
                    () => {
                      setCopiedId(id);
                      toast.success("Copied source", { duration: NOTICE_MS });
                    }
                  );
                }}
                onCopyWithLink={copyWithLinkOf}
                onDelete={deleteItems}
                onRestore={restoreItems}
                pickedItems={pickedItems}
                sections={doc.sections}
                selected={selected}
              />
            </main>
          </div>
        </>
      )}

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

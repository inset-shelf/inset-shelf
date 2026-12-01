import { cn } from "@inset/ui/lib/utils";
import type {
  ActionResult,
  AddMenuShortcuts,
  AttachResult,
  ComposerAttachment,
  DetailField,
  SectionSummary,
} from "@shared/contracts";
import { ATTACHMENTS_MAX } from "@shared/contracts";
import type { SectionId } from "@shared/shelf";
import { useImperativeHandle, useRef, useState } from "react";
import type { Ref } from "react";

import { shelfBridge } from "@/shared/bridge";
import { ComposerDetails } from "@/shared/composer-details";
import { QuickCaptureComposer } from "@/shared/quick-capture-composer";
import { useComposerDetails } from "@/shared/use-composer-details";
import { coach } from "@/tutorial/anchors";

import type { MarkdownFieldHandle } from "./markdown-field";
import type { AddActions } from "./menus";
import { keysText, useShortcuts } from "./use-shortcuts";

const api = shelfBridge();

/** The picture, or why there is none; a page that lost main meanwhile says so too. */
const shootIntoField = async (): Promise<AttachResult> => {
  try {
    return await api.takeScreenshot();
  } catch {
    return { message: "The screenshot could not be taken.", ok: false };
  }
};

const saveNote = async (
  note: Parameters<typeof api.submitNote>[0]
): Promise<ActionResult> => {
  try {
    return await api.submitNote(note);
  } catch {
    return { message: "The note could not be added.", ok: false };
  }
};

/** The note field, and what the shelf can ask of it beyond focus. */
export interface ComposerHandle extends MarkdownFieldHandle {
  /** Whether focus is anywhere in the field, its menus or its details. */
  readonly hasFocus: () => boolean;
  /** Description, Next Steps or Due from their keys while the field has focus. */
  readonly addField: (field: DetailField) => void;
  /** Take Screenshot's keys while the field has focus: the picture waits beside the note. */
  readonly takeScreenshot: () => void;
}

export interface ComposerProps {
  readonly sectionName: string;
  readonly sections: readonly SectionSummary[];
  readonly activeSectionId: SectionId;
  /** Held by the shelf as Markdown, so it can clear the field once a note is added. */
  readonly text: string;
  readonly onTextChange: (text: string) => void;
  /** A note with words alone; `sectionId` is set when a trailing #tag named a section. */
  readonly onSubmit: (text: string, sectionId?: SectionId) => void;
  /** A note saved with details or pictures: the shelf opens the section it went to. */
  readonly onSaved: (sectionId?: SectionId) => void;
  readonly onSelectSection: (id: SectionId) => void;
  readonly onCreateSection: (name: string) => void;
  /** ↑ in an empty composer moves into the list. */
  readonly onLeaveUp: () => void;
  /** Escape in an empty composer hides the shelf. */
  readonly onEscape: () => void;
  /** A screenshot or save that failed, said in a toast. */
  readonly onProblem: (message: string) => void;
  readonly ref?: Ref<ComposerHandle>;
  /** The other ways to add, behind the "+": files, a drawing, a window link. */
  readonly addActions: Pick<
    AddActions,
    "attachFiles" | "newDrawing" | "newWindowLink"
  >;
  /** Kept mounted while details show, so a half-typed note survives. */
  readonly hidden?: boolean;
}

/**
 * The note field at the foot of the shelf: the same composer as Quick
 * Capture, inline. Return adds the note, ⇧↩ adds a line, "# Name" switches
 * to (or makes) a section and a "#" opens the sections to file the note in.
 * The "+" attaches files, takes a screenshot that waits beside the note, and
 * adds a Description, Next Steps or a Due date to save with it.
 */
export const Composer = ({
  activeSectionId,
  addActions,
  hidden = false,
  onCreateSection,
  onEscape,
  onLeaveUp,
  onProblem,
  onSaved,
  onSelectSection,
  onSubmit,
  onTextChange,
  ref,
  sectionName,
  sections,
  text,
}: ComposerProps) => {
  const field = useRef<MarkdownFieldHandle>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  const keys = useShortcuts();
  const fields = useComposerDetails();

  const [attachments, setAttachments] = useState<readonly ComposerAttachment[]>(
    []
  );

  const [submitting, setSubmitting] = useState(false);
  const [shooting, setShooting] = useState(false);

  const focusField = (): void => {
    requestAnimationFrame(() => {
      field.current?.focus();
    });
  };

  const addField = (detail: DetailField): void => {
    fields.addField(detail);
  };

  const takeScreenshot = (): void => {
    if (shooting) {
      return;
    }

    if (attachments.length >= ATTACHMENTS_MAX) {
      onProblem(`A note holds at most ${ATTACHMENTS_MAX} pictures.`);

      return;
    }

    setShooting(true);
    void (async () => {
      const result = await shootIntoField();

      setShooting(false);

      if (result.ok) {
        setAttachments((current) => [...current, result.attachment]);
      } else if (result.message !== "") {
        onProblem(result.message);
      }

      focusField();
    })();
  };

  useImperativeHandle(ref, () => ({
    addField,
    element: () => field.current?.element() ?? null,
    focus: () => {
      field.current?.focus();
    },
    hasFocus: () => wrapper.current?.contains(document.activeElement) === true,
    takeScreenshot,
  }));

  const clear = (): void => {
    onTextChange("");
    fields.clear();
    setAttachments([]);
  };

  const submit = (markdown: string, sectionId?: SectionId): void => {
    // Words alone go the quick way, as ever; details or pictures need main to save them together.
    if (!fields.filled && attachments.length === 0) {
      onSubmit(markdown, sectionId);
      onTextChange("");

      return;
    }

    if (submitting) {
      return;
    }

    setSubmitting(true);
    void (async () => {
      const result = await saveNote({
        ...fields.details,
        attachments: attachments.map((attachment) => attachment.id),
        sectionId,
        text: markdown,
      });

      setSubmitting(false);

      if (result.ok) {
        clear();
        onSaved(sectionId);
      } else if (result.message !== "") {
        onProblem(result.message);
      }

      focusField();
    })();
  };

  // Accelerators as the user set them: the details' own keys add a field here while the note has focus.
  const shortcuts: AddMenuShortcuts = {
    attachFiles: keys.attachFiles,
    description: keys.description,
    due: keys.due,
    newDrawing: keys.newDrawing,
    newWindowLink: keys.newWindowLink,
    steps: keys.steps,
    takeScreenshot: keys.takeScreenshot,
    toggleShelf: keys.toggleShelf,
  };

  const dueKeys = keysText(keys.due);

  return (
    <div
      className={cn("px-2 pt-1 pb-2", hidden && "hidden")}
      ref={wrapper}
      {...coach("composer")}
    >
      <QuickCaptureComposer
        activeSectionId={activeSectionId}
        addActions={{
          ...addActions,
          details: {
            description: () => {
              addField("description");
            },
            due: () => {
              addField("due");
            },
            steps: () => {
              addField("steps");
            },
          },
          takeScreenshot,
        }}
        addButtonProps={coach("add-button")}
        ariaLabel={`New note in ${sectionName}`}
        attachments={attachments}
        editorClassName="max-h-32 overflow-y-auto"
        fieldRef={field}
        layout="inline"
        onCreateSection={onCreateSection}
        // The note is empty here: details clear first, then Esc hides the shelf. Pictures stay: the
        // field keeps them while the shelf is hidden, so a stray Esc can't lose a screenshot.
        onEscape={() => {
          if (fields.shown) {
            fields.clear();
          } else {
            onEscape();
          }
        }}
        onLeaveUp={onLeaveUp}
        onRemoveAttachment={(id) => {
          api.discardAttachments([id]);
          setAttachments((current) =>
            current.filter((attachment) => attachment.id !== id)
          );
        }}
        onSelectSection={onSelectSection}
        onSubmit={submit}
        onTextChange={onTextChange}
        placeholder={
          attachments.length > 0
            ? "Add a note or press ↩ to save…"
            : "Jot down a thought, or #section…"
        }
        sections={sections}
        shortcuts={shortcuts}
        submitting={submitting || shooting}
        text={text}
      >
        {fields.shown ? (
          <div className="px-1">
            <ComposerDetails
              {...fields.fieldProps}
              dueKeys={dueKeys}
              onFocusNote={() => {
                field.current?.focus();
              }}
            />
          </div>
        ) : null}
      </QuickCaptureComposer>
    </div>
  );
};

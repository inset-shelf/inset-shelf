import { cn } from "@inset/ui/lib/utils";
import { noteStepRoom } from "@shared/capture-details";
import type {
  AddMenuShortcuts,
  ComposerAttachResult,
  ComposerAttachment,
  DetailField,
  NoteResult,
  NoteSection,
  SectionSummary,
  ShelfHere,
} from "@shared/contracts";
import { splitNoteSteps } from "@shared/note-steps";
import { ATTACHMENTS_MAX } from "@shared/shelf";
import type { ItemId, SectionId } from "@shared/shelf";
import { useEffect, useImperativeHandle, useRef, useState } from "react";
import type { Ref } from "react";

import { shelfBridge } from "@/shared/bridge";
import { ComposerDetails } from "@/shared/composer-details";
import { NoteStepsHint } from "@/shared/note-steps-hint";
import { QuickCaptureComposer } from "@/shared/quick-capture-composer";
import { useComposerDetails } from "@/shared/use-composer-details";
import { coach } from "@/tutorial/anchors";

import { HereNoteChip, noteHere } from "./from-here";
import type { MarkdownFieldHandle } from "./markdown-field";
import type { AddActions } from "./menus";
import { mergeDraft } from "./merge-draft";
import { settleNote } from "./settle-note";
import type { NoteState } from "./settle-note";
import { keysText, useShortcuts } from "./use-shortcuts";

const api = shelfBridge();

/** The picture, or why there is none; a page that lost main meanwhile says so too. */
const shootIntoField = async (): Promise<ComposerAttachResult> => {
  try {
    return await api.takeScreenshot();
  } catch {
    return { message: "The screenshot could not be taken.", ok: false };
  }
};

/** The name of the section a note goes to, for the field's label. */
const noteSectionLabel = (
  sections: readonly SectionSummary[],
  section: NoteSection | null,
  defaultName: string
): string => {
  if (section === null) {
    return defaultName;
  }

  if ("feedback" in section) {
    return "Feedback";
  }

  return "newSection" in section
    ? section.newSection
    : (sections.find((one) => one.id === section.sectionId)?.name ??
        defaultName);
};

const saveNote = async (
  note: Parameters<typeof api.submitNote>[0]
): Promise<NoteResult> => {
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
  /** A draft handed over to go after what the field holds (Quick Capture's Open Shelf). */
  readonly addDraft: (text: string) => void;
}

export interface ComposerProps {
  readonly sectionName: string;
  readonly sections: readonly SectionSummary[];
  readonly activeSectionId: SectionId;
  /**
   * A note with words alone, for the section new items go to. `here`: the opening the from-here
   * chip showed for, so the note goes with that window.
   */
  readonly onSubmit: (text: string, here: number | undefined) => void;
  /**
   * A note saved by main, with details, pictures or its own section. `revealed`: the shelf shows it;
   * otherwise it went to another section and the shelf stays where it is.
   */
  readonly onSaved: (saved: {
    readonly itemId: ItemId;
    readonly sectionId: SectionId;
    readonly sectionName: string;
    readonly revealed: boolean;
  }) => void;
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
  /** The window the shelf opened beside; its chip shows while the list is `filtering` to its items. */
  readonly here: ShelfHere | null | undefined;
  readonly filtering: boolean;
}

/**
 * The note field at the foot of the shelf: the same composer as Quick
 * Capture, inline. Return adds the note, ⇧↩ adds a line, and "#" picks the
 * section this note goes to, shown as a chip at the start of the field.
 * The "+" attaches files, takes a screenshot that waits beside the note, and
 * adds a Description, Next Steps or a Due date to save with it. The note
 * being typed is the composer's own: a keystroke renders the field, never
 * the list above it.
 */
export const Composer = ({
  activeSectionId,
  addActions,
  filtering,
  here,
  hidden = false,
  onEscape,
  onLeaveUp,
  onProblem,
  onSaved,
  onSubmit,
  ref,
  sectionName,
  sections,
}: ComposerProps) => {
  const field = useRef<MarkdownFieldHandle>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  const keys = useShortcuts();
  const fields = useComposerDetails();
  // Markdown, so the field can be cleared once a note is added.
  const [text, setText] = useState("");
  // The opening whose chip × took off; the list showing everything again brings it back.
  const [dismissed, setDismissed] = useState<number | null>(null);

  if (!filtering && dismissed !== null) {
    setDismissed(null);
  }

  const from = noteHere(here, filtering, dismissed);

  const [attachments, setAttachments] = useState<readonly ComposerAttachment[]>(
    []
  );

  const [submitting, setSubmitting] = useState(false);
  const [shooting, setShooting] = useState(false);
  // The section picked with "#" for this note only; null for where new items go.
  const [noteSection, setNoteSection] = useState<NoteSection | null>(null);

  // What the field holds now, for a save that finishes after more was typed.
  const live = useRef<NoteState>({
    attachments: attachments.map((attachment) => attachment.id),
    details: JSON.stringify(fields.details),
    noteSection: JSON.stringify(noteSection),
    text,
  });

  useEffect(() => {
    live.current = {
      attachments: attachments.map((attachment) => attachment.id),
      details: JSON.stringify(fields.details),
      noteSection: JSON.stringify(noteSection),
      text,
    };
  });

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
    addDraft: (incoming) => {
      setText((current) => mergeDraft(current, incoming));
    },
    addField,
    element: () => field.current?.element() ?? null,
    focus: () => {
      field.current?.focus();
    },
    hasFocus: () => wrapper.current?.contains(document.activeElement) === true,
    takeScreenshot,
  }));

  /** The note saved: what it held goes, and whatever was typed or added while it saved stays. */
  const settle = (sent: NoteState): void => {
    const settled = settleNote(sent, live.current);

    if (settled.text !== null) {
      setText(settled.text);
    }

    if (settled.clearDetails) {
      fields.clear();
    }

    if (settled.clearSection) {
      setNoteSection(null);
    }

    setAttachments((current) =>
      current.filter(
        (attachment) => !settled.savedAttachments.includes(attachment.id)
      )
    );
  };

  const submit = (markdown: string): void => {
    // Words alone go the quick way, as ever; details, checklist lines, pictures or a section of its
    // own need main, which turns the checklist lines into Next Steps.
    const checklist =
      splitNoteSteps(markdown, { bullets: !fields.keepBullets }).steps.length >
      0;

    if (
      !fields.filled &&
      !checklist &&
      attachments.length === 0 &&
      noteSection === null
    ) {
      onSubmit(markdown, from?.seq);
      setText("");
      // The next note starts afresh, its bullets becoming steps again.
      fields.handleKeepBulletsChange(false);

      return;
    }

    // Into the section new items go to, the shelf shows the note; elsewhere it stays put.
    const reveal = noteSection === null;

    if (submitting) {
      return;
    }

    const sent: NoteState = {
      attachments: attachments.map((attachment) => attachment.id),
      details: JSON.stringify(fields.details),
      noteSection: JSON.stringify(noteSection),
      text: markdown,
    };

    setSubmitting(true);
    void (async () => {
      const result = await saveNote({
        ...fields.details,
        attachments: sent.attachments,
        here: from?.seq,
        reveal,
        section: noteSection,
        text: markdown,
      });

      setSubmitting(false);

      if (result.ok && "feedback" in result) {
        // Kept for Send Feedback…; main's notice says so, and nothing lands on the shelf.
        settle(sent);
      } else if (result.ok) {
        settle(sent);
        onSaved({
          itemId: result.itemId,
          revealed: reveal,
          sectionId: result.sectionId,
          sectionName: result.sectionName,
        });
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
        ariaLabel={`New note in ${noteSectionLabel(sections, noteSection, sectionName)}`}
        attachments={attachments}
        editorClassName="max-h-32 overflow-y-auto"
        fieldEnd={
          from === null ? null : (
            <HereNoteChip
              here={from}
              onRemove={() => {
                setDismissed(from.seq);
                field.current?.focus();
              }}
            />
          )
        }
        fieldRef={field}
        defaultSectionId={activeSectionId}
        allowFeedback
        layout="inline"
        noteSection={noteSection}
        onNoteSectionChange={setNoteSection}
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
        onSubmit={submit}
        onTextChange={setText}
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
        <NoteStepsHint
          keepBullets={fields.keepBullets}
          note={text}
          onKeepBulletsChange={fields.handleKeepBulletsChange}
          room={noteStepRoom(fields.details.steps)}
        />
        {fields.shown ? (
          <div className="px-1">
            <ComposerDetails
              {...fields.fieldProps}
              dueKeys={dueKeys}
              onFocusNote={() => {
                field.current?.focus();
              }}
              onSubmit={() => {
                field.current?.submit?.();
              }}
            />
          </div>
        ) : null}
      </QuickCaptureComposer>
    </div>
  );
};
